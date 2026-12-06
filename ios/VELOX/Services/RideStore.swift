import Foundation

/// Local, device-only ride archive.
///
/// Safety properties:
/// - A new ride is never allowed to replace an existing ID.
/// - Updating requires an existing ID.
/// - A corrupt archive is reported, never silently reset.
/// - Writes use Data.write(.atomic) to avoid partially written JSON.
actor RideStore {
    static let shared = RideStore()

    enum StoreError: LocalizedError {
        case duplicateID(String)
        case rideNotFound(String)
        case unsupportedVersion(Int)
        case activeRecording
        case invalidJournal(String)
        case invalidArchive

        var errorDescription: String? {
            switch self {
            case .duplicateID(let id):
                return "Eine Tour mit der ID \(id) existiert bereits."
            case .rideNotFound(let id):
                return "Die Tour \(id) wurde im Archiv nicht gefunden."
            case .unsupportedVersion(let version):
                return "Das Archivformat Version \(version) wird nicht unterstützt."
            case .activeRecording: return "Bitte die laufende Tour zuerst beenden."
            case .invalidJournal(let reason): return "Aufzeichnungsjournal: " + reason
            case .invalidArchive:
                return "Das Tourenarchiv ist ungültig. Die vorhandene Datei wurde nicht verändert."
            }
        }
    }

    private struct Archive: Codable {
        let formatVersion: Int
        var rides: [Ride]
        var importedIDs: Set<String>?
    }

    private let fileURL: URL
    private let fileManager: FileManager
    private let encoder: JSONEncoder
    private let decoder: JSONDecoder
    private var importedIDs = Set<String>()
    private let currentFormatVersion = 1

    init(
        fileURL: URL? = nil,
        fileManager: FileManager = .default
    ) {
        self.fileManager = fileManager
        if let fileURL {
            self.fileURL = fileURL
        } else {
            let base = fileManager.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
            self.fileURL = base
                .appendingPathComponent("VELOX", isDirectory: true)
                .appendingPathComponent("Rides-v1.json", isDirectory: false)
        }

        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        self.encoder = encoder
        self.decoder = JSONDecoder()
    }

    // Delayed Watch deliveries can arrive individually, including after finalization.
    // Store each once on disk without re-encoding the ride archive.
    private var watchDirectory: URL { fileURL.appendingPathExtension("watch") }
    private var watchCache: [String: [String: WatchSensorSample]]?
    private var watchBounds: [String: ClosedRange<Double>] = [:]

    private func bounds(for ride: Ride) throws -> ClosedRange<Double> {
        let start = (ride.startedAt-10)*1_000
        let end = ride.endedAt.map { ($0+10)*1_000 } ?? .infinity
        guard start.isFinite, start <= end else { throw StoreError.invalidArchive }
        return start...end
    }

    private func pendingWatch() throws -> [String: [String: WatchSensorSample]] {
        if let watchCache { return watchCache }
        var records: [String: [String: WatchSensorSample]] = [:]
        if fileManager.fileExists(atPath: watchDirectory.path) {
            for url in try fileManager.contentsOfDirectory(at: watchDirectory, includingPropertiesForKeys: nil)
                where url.pathExtension == "json" {
                let sample = try decoder.decode(WatchSensorSample.self, from: Data(contentsOf: url))
                guard sample.isValidObservation() else { throw StoreError.invalidArchive }
                records[sample.rideID, default: [:]][sample.id] = sample
            }
        }
        watchCache = records
        return records
    }

    private func withWatch(_ original: Ride) throws -> Ride {
        guard let extra = try pendingWatch()[original.id], !extra.isEmpty else { return original }
        var ride = original
        let existing = Set((ride.watchSamples ?? []).map(\.id))
        ride.watchSamples = ((ride.watchSamples ?? []) + extra.values.filter { !existing.contains($0.id) })
            .sorted { $0.timestampMs < $1.timestampMs }
        return ride
    }

    private func removeWatchFiles(for ids: Set<String>) throws {
        guard !ids.isEmpty, fileManager.fileExists(atPath: watchDirectory.path) else { return }
        watchCache = nil
        for url in try fileManager.contentsOfDirectory(at: watchDirectory, includingPropertiesForKeys: nil)
            where url.pathExtension == "json" {
            let sample = try decoder.decode(WatchSensorSample.self, from: Data(contentsOf: url))
            if ids.contains(sample.rideID) { try fileManager.removeItem(at: url) }
        }
    }

    /// Returns an empty list only when no archive exists yet.
    /// Existing unreadable/corrupt archives throw and are never overwritten.
    private func archived() throws -> [Ride] {
        guard fileManager.fileExists(atPath: fileURL.path) else { return [] }
        let data = try Data(contentsOf: fileURL)
        let archive: Archive
        do {
            archive = try decoder.decode(Archive.self, from: data)
        } catch {
            throw StoreError.invalidArchive
        }
        guard archive.formatVersion == currentFormatVersion else {
            throw StoreError.unsupportedVersion(archive.formatVersion)
        }
        guard Set(archive.rides.map(\.id)).count == archive.rides.count else {
            throw StoreError.invalidArchive
        }
        importedIDs = archive.importedIDs ?? []
        return try archive.rides.map(withWatch).sorted { $0.startedAt > $1.startedAt }
    }

    // One active recording, independent of the completed archive. Each atomic page
    // contains only newly received observations and the current lifecycle metadata.
    struct DraftPage: Codable {
        let savedAt: Double
        var ride: Ride

        func interruptedRide() -> Ride {
            var recovered = ride
            if recovered.pauseStarted == nil {
                let lastGPS = recovered.points.last?.t ?? recovered.startedAt
                // Keep the last confirmed fix outside the half-open interruption.
                recovered.beginPause(at: max(savedAt, lastGPS.nextUp))
            }
            recovered.status = "paused"
            return recovered
        }
    }
    private var draftDirectory: URL { fileURL.appendingPathExtension("active") }
    private var draftID: String?
    private var nextPage = 0

    private func pageURL(_ index: Int) -> URL {
        draftDirectory.appendingPathComponent(String(format: "%012ld.json", index))
    }

    private func clearDraft() throws {
        if fileManager.fileExists(atPath: draftDirectory.path) {
            try fileManager.removeItem(at: draftDirectory)
        }
        draftID = nil
        nextPage = 0
    }

    func readDraft() throws -> DraftPage? {
        guard fileManager.fileExists(atPath: draftDirectory.path) else { return nil }
        let files = try fileManager.contentsOfDirectory(at: draftDirectory, includingPropertiesForKeys: nil)
            .filter { $0.pathExtension == "json" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
        guard !files.isEmpty else { return nil } // Interrupted directory creation.
        var assembled: Ride?
        var savedAt = 0.0
        var points: [RidePoint] = [], barometer: [BarometerSample] = [], watch: [WatchSensorSample] = []
        for (index,url) in files.enumerated() {
            guard url.lastPathComponent == pageURL(index).lastPathComponent else {
                throw StoreError.invalidJournal("Eine gespeicherte Blocknummer fehlt.")
            }
            let page = try decoder.decode(DraftPage.self, from: Data(contentsOf: url))
            guard assembled == nil || assembled?.id == page.ride.id else { throw StoreError.invalidJournal("Block gehört zu einer anderen Tour.") }
            points.append(contentsOf: page.ride.points)
            barometer.append(contentsOf: page.ride.barometerSamples ?? [])
            watch.append(contentsOf: page.ride.watchSamples ?? [])
            assembled = page.ride
            savedAt = page.savedAt
        }
        guard var ride = assembled else { return nil }
        ride.points = points
        ride.barometerSamples = barometer
        ride.watchSamples = watch.sorted { $0.timestampMs < $1.timestampMs }
        ride = try withWatch(ride)
        try RideBackupCodec.validate(ride, index: 0)
        draftID = ride.id
        nextPage = files.count
        return DraftPage(savedAt: savedAt, ride: ride)
    }

    func beginDraft(_ ride: Ride) throws {
        guard try recoverableDraft() == nil else { throw StoreError.activeRecording }
        guard try !archived().contains(where: { $0.id == ride.id }) else { throw StoreError.duplicateID(ride.id) }
        try fileManager.createDirectory(at: draftDirectory, withIntermediateDirectories: true)
        draftID = ride.id
        nextPage = 0
        try appendPage(DraftPage(savedAt: ride.startedAt, ride: ride))
    }

    func appendPage(_ page: DraftPage) throws {
        guard draftID == page.ride.id, page.savedAt.isFinite else { throw StoreError.invalidJournal("Tour oder Sicherungszeit ungültig.") }
        try RideBackupCodec.validate(page.ride, index: 0)
        let url = pageURL(nextPage)
        guard !fileManager.fileExists(atPath: url.path) else { throw StoreError.invalidJournal("Blocknummer bereits gespeichert.") }
        try encoder.encode(page).write(to: url, options: .atomic)
        watchBounds[page.ride.id] = try bounds(for: page.ride)
        nextPage += 1
    }

    func recoverableDraft() throws -> DraftPage? {
        guard let page = try readDraft() else { return nil }
        // After a crash between archive commit and journal removal, the archive wins.
        var existing = try archived()
        if let old = existing.first(where: { $0.id == page.ride.id }) {
            if old.status == "completed" {
                try clearDraft()
                return nil
            }
            // Interrupted conversion of a legacy active recording. The first page
            // was committed in full before removing the old copy.
            guard old.startedAt == page.ride.startedAt, page.ride.points.starts(with: old.points),
                  ["recording","paused"].contains(old.status) else { throw StoreError.invalidJournal("Abweichende Archivkopie gefunden.") }
            existing.removeAll { $0.id == old.id }
            try persist(existing)
        }
        if page.ride.status == "completed" {
            try finishDraft()
            return nil
        }
        return page
    }

    func restoreRecording() throws -> DraftPage? {
        if let page = try recoverableDraft() { return page }
        let existing = try archived()
        // Previous native recorders assigned UUIDs. Web ride IDs normally use "ride-".
        guard let old = existing.first(where: {
            UUID(uuidString: $0.id) != nil && !importedIDs.contains($0.id) && $0.importedFromId == nil && $0.endedAt == nil &&
            ["recording","paused"].contains($0.status)
        }) else { return nil }
        try RideBackupCodec.validate(old, index: 0)
        let savedAt = max(old.startedAt, old.points.last?.t ?? 0, old.pauseStarted ?? 0,
                          Double(old.barometerSamples?.last?.timestampMs ?? 0)/1_000)
        try fileManager.createDirectory(at: draftDirectory, withIntermediateDirectories: true)
        draftID = old.id
        nextPage = 0
        try appendPage(.init(savedAt: savedAt, ride: old))
        return try recoverableDraft()
    }

    func savePage(_ page: DraftPage) throws {
        try appendPage(page)
        if page.ride.status == "completed" { try finishDraft() }
    }

    func finishDraft() throws {
        guard let page = try readDraft(), page.ride.status == "completed" else { throw StoreError.invalidJournal("Abschlussblock fehlt.") }
        var rides = try archived()
        if !rides.contains(where: { $0.id == page.ride.id }) {
            rides.append(page.ride)
            try persist(rides)
        }
        try clearDraft()
    }

    func loadAll() throws -> [Ride] {
        let active = try recoverableDraft()
        var rides = try archived()
        if let active { rides.append(active.ride) }
        return rides.sorted { $0.startedAt > $1.startedAt }
    }

    /// Exports the complete local archive using the Web/PWA JSON-v1 envelope.
    func exportBackup() throws -> Data {
        try RideBackupCodec.exportBackup(rides: loadAll())
    }

    /// Imports a validated JSON-v1 backup as one atomic archive write.
    /// Existing rides are retained and colliding imported IDs are remapped.
    func importBackup(from data: Data) throws -> RideImportResult {
        let activeID = try recoverableDraft()?.ride.id
        let existing = try archived()
        let result = try RideBackupCodec.importBackup(
            from: data,
            existingIDs: Set(existing.map(\.id) + [activeID].compactMap { $0 })
        )
        guard !result.rides.isEmpty else { return result }
        importedIDs.formUnion(result.rides.map(\.id))
        try persist(existing + result.rides)
        return result
    }

    /// Inserts a new ride. Duplicate IDs are rejected, never overwritten.
    func insert(_ ride: Ride) throws {
        try RideBackupCodec.validate(ride, index: 0)
        let activeID = try recoverableDraft()?.ride.id
        var rides = try archived()
        guard activeID != ride.id, !rides.contains(where: { $0.id == ride.id }) else {
            throw StoreError.duplicateID(ride.id)
        }
        rides.append(ride)
        try persist(rides)
    }

    /// Replaces an existing ride only. This cannot create a new ID.
    func replace(_ ride: Ride) throws {
        try RideBackupCodec.validate(ride, index: 0)
        var rides = try archived()
        guard let index = rides.firstIndex(where: { $0.id == ride.id }) else {
            throw StoreError.rideNotFound(ride.id)
        }
        rides[index] = ride
        try persist(rides)
    }

    /// A recorder snapshot may predate Watch samples that have already reached disk.
    func checkpoint(_ snapshot: Ride) throws {
        var rides = try archived()
        guard let index = rides.firstIndex(where: { $0.id == snapshot.id }) else {
            throw StoreError.rideNotFound(snapshot.id)
        }
        var ride = snapshot
        let known = Set((ride.watchSamples ?? []).map(\.id))
        let pending = (rides[index].watchSamples ?? []).filter { !known.contains($0.id) }
        if !pending.isEmpty {
            ride.watchSamples = ((ride.watchSamples ?? []) + pending).sorted { $0.timestampMs < $1.timestampMs }
        }
        try RideBackupCodec.validate(ride, index: index)
        rides[index] = ride
        try persist(rides)
    }

    /// Appends a validated Watch sample to the exact ride. Duplicate sample IDs are ignored.
    /// Delayed Watch deliveries can therefore be attached after a ride has ended.
    func appendWatchSample(_ sample: WatchSensorSample, now: Date = Date()) throws {
        guard sample.isValidObservation() else { throw StoreError.invalidArchive }
        if watchBounds[sample.rideID] == nil {
            let target: Ride?
            if let active = try recoverableDraft(), active.ride.id == sample.rideID { target = active.ride }
            else { target = try archived().first { $0.id == sample.rideID } }
            guard let target else { throw StoreError.rideNotFound(sample.rideID) }
            watchBounds[sample.rideID] = try bounds(for: target)
        }
        let time = Double(sample.timestampMs)
        guard let window = watchBounds[sample.rideID], window.contains(time),
              window.upperBound.isFinite || time <= (now.timeIntervalSince1970+10)*1_000 else {
            throw StoreError.invalidJournal("Watch-Messzeit außerhalb der Tour.")
        }
        guard try pendingWatch()[sample.rideID]?[sample.id] == nil else { return }
        try fileManager.createDirectory(at: watchDirectory, withIntermediateDirectories: true)
        let url = watchDirectory.appendingPathComponent(UUID().uuidString + ".json")
        try encoder.encode(sample).write(to: url, options: .atomic)
        watchCache?[sample.rideID, default: [:]][sample.id] = sample
    }

    /// Deletes only the exact requested ID.
    func delete(id: String) throws {
        guard try recoverableDraft()?.ride.id != id else { throw StoreError.activeRecording }
        var rides = try archived()
        guard rides.contains(where: { $0.id == id }) else {
            throw StoreError.rideNotFound(id)
        }
        // Materialize other rides first. Clearing this ride’s sidecars before deletion
        // is safe because its complete data is now in the base archive.
        try persist(rides)
        try removeWatchFiles(for: [id])
        watchBounds.removeValue(forKey: id)
        rides.removeAll { $0.id == id }
        try persist(rides)
    }

    private func persist(_ rides: [Ride]) throws {
        let directory = fileURL.deletingLastPathComponent()
        try fileManager.createDirectory(
            at: directory,
            withIntermediateDirectories: true,
            attributes: nil
        )
        let archive = try Archive(formatVersion: currentFormatVersion, rides: rides.map(withWatch),
                                  importedIDs: importedIDs.intersection(rides.map(\.id)))
        let data = try encoder.encode(archive)
        try data.write(to: fileURL, options: .atomic)
        watchBounds.removeAll()
        if let pending = watchCache, !pending.isEmpty {
            try removeWatchFiles(for: Set(rides.map(\.id)).intersection(pending.keys))
        }
    }
}
