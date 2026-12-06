import Foundation

@main
struct RideStoreValidation {
    static func main() async throws {
        let fileManager = FileManager.default
        let directory = fileManager.temporaryDirectory
            .appendingPathComponent("VELOX-RideStore-\(UUID().uuidString)", isDirectory: true)
        let archiveURL = directory.appendingPathComponent("Rides-v1.json")
        defer { try? fileManager.removeItem(at: directory) }

        let store = RideStore(fileURL: archiveURL)
        let original = makeRide(id: "store-ride-1", startedAt: 1_795_000_000)
        try await store.insert(original)
        let afterInsert = try await store.loadAll()
        expect(afterInsert.count == 1, "insert persists one ride")

        var attemptedOverwrite = original
        attemptedOverwrite.name = "must-not-overwrite"
        var duplicateRejected = false
        do {
            try await store.insert(attemptedOverwrite)
        } catch {
            duplicateRejected = true
        }
        expect(duplicateRejected, "duplicate ride ID is rejected")
        let afterDuplicate = try await store.loadAll()
        expect(afterDuplicate.first?.name == nil, "duplicate insert leaves original ride unchanged")

        var edited = original
        edited.name = "updated ride"
        try await store.replace(edited)
        let afterReplace = try await store.loadAll()
        expect(afterReplace.first?.name == "updated ride", "replace updates exact existing ride")

        let watch = WatchSensorSample(payload: [
            "schemaVersion": 1, "id": "sample-1", "rideID": original.id, "kind": "heartRateBPM",
            "source": "healthKit", "timestampMs": Int64(original.startedAt * 1_000), "value": 93
        ])!
        try await store.appendWatchSample(watch)
        try await store.checkpoint(edited)
        let checkpoint = try await store.loadAll()
        expect(checkpoint.first?.watchSamples == [watch], "stale GPS snapshot retains saved Watch sample")
        try await store.checkpoint(checkpoint[0])
        let repeated = try await store.loadAll()
        expect(repeated.first?.watchSamples == [watch], "repeated checkpoint retains the sample exactly once")

        let missingRide = makeRide(id: "does-not-exist", startedAt: 1_795_200_000)
        var missingReplacementRejected = false
        do {
            try await store.replace(missingRide)
        } catch {
            missingReplacementRejected = true
        }
        expect(missingReplacementRejected, "replace cannot create a missing ride")

        var invalid = edited
        invalid.points = [RidePoint(
            lat: 91, lon: 13, t: 1_795_000_001,
            alt: nil, altAccuracy: nil, altSource: nil, pressureKPa: nil, accuracy: 5
        )]
        var invalidRejected = false
        do {
            try await store.replace(invalid)
        } catch {
            invalidRejected = true
        }
        expect(invalidRejected, "invalid replacement is rejected")
        let afterInvalidReplace = try await store.loadAll()
        expect(afterInvalidReplace.first?.name == "updated ride", "invalid replacement cannot damage stored ride")

        let incoming = makeRide(id: "store-ride-1", startedAt: 1_795_100_000)
        let backup = try RideBackupCodec.exportBackup(rides: [incoming])
        let imported = try await store.importBackup(from: backup)
        expect(imported.remappedIDCount == 1, "backup import remaps existing ID collision")
        expect(imported.rides.first?.id != "store-ride-1", "imported ride receives a distinct ID")
        expect(imported.rides.first?.importedFromId == "store-ride-1", "original imported ID is retained as provenance")
        let finalRides = try await store.loadAll()
        expect(finalRides.count == 2, "backup import retains both rides")
        expect(finalRides.first(where: { $0.id == "store-ride-1" })?.name == "updated ride", "collision import never overwrites original")
        try await store.delete(id: imported.rides[0].id)
        let afterDelete = try await store.loadAll()
        expect(afterDelete.count == 1, "delete removes only the requested ride")
        expect(afterDelete.first?.id == "store-ride-1", "delete preserves the unrelated original ride")

        let archiveBefore = try Data(contentsOf: archiveURL)
        var live = makeRide(id: "synthetic-draft", startedAt: original.startedAt)
        live.endedAt = nil
        live.status = "recording"
        live.points = []
        try await store.beginDraft(live)
        var part = live
        part.points = original.points
        var liveWatch = watch
        liveWatch.rideID = live.id
        try await store.appendWatchSample(liveWatch, now: Date(timeIntervalSince1970: live.startedAt + 2))
        try await store.appendWatchSample(liveWatch, now: Date(timeIntervalSince1970: live.startedAt + 2))
        part.watchSamples = []
        try await store.savePage(.init(savedAt: live.startedAt + 2, ride: part))
        let archiveDuring = try Data(contentsOf: archiveURL)
        expect(archiveDuring == archiveBefore, "recording pages never rewrite the archive")
        let restarted = RideStore(fileURL: archiveURL)
        let page = try await restarted.recoverableDraft()!
        let recovered = page.interruptedRide()
        expect(recovered.points == original.points && recovered.watchSamples == [liveWatch], "atomic page survives restart")
        expect(recovered.pauseStarted == live.startedAt + 2 && recovered.status == "paused", "restart waits for user decision")
        let snapshot = try await restarted.exportBackup()
        let exported = try RideBackupCodec.importBackup(from: snapshot, existingIDs: [])
        expect(exported.rides.count == 2, "backup includes active recording once")
        var finish = recovered
        finish.points = []
        finish.watchSamples = []
        finish.finishPause(at: live.startedAt + 12)
        finish.endedAt = live.startedAt + 12
        finish.status = "completed"
        // Simulate process death after the last page but before archive commit.
        try await restarted.appendPage(.init(savedAt: finish.endedAt!, ride: finish))
        let secondRestart = RideStore(fileURL: archiveURL)
        let afterCrash = try await secondRestart.loadAll()
        let completed = afterCrash.filter { $0.id == live.id }
        expect(completed.count == 1 && completed[0].pausedMs == 10_000, "finalization is replayable")
        expect(completed[0].watchSamples == [liveWatch] && completed[0].points == original.points, "no lost or doubled observations")
        let late = WatchSensorSample(payload: [
            "schemaVersion": 1, "id": "late-2", "rideID": live.id, "kind": "heartRateBPM",
            "source": "healthKit", "timestampMs": Int64(live.startedAt*1_000), "value": 90
        ])!
        try await secondRestart.appendWatchSample(late)
        try await secondRestart.appendWatchSample(late)
        let lateArchive = try await RideStore(fileURL: archiveURL).loadAll()
        expect(lateArchive.first { $0.id == live.id }?.watchSamples?.count == 2, "late delivery after finalization survives cold open once")

        let legacyStore = RideStore(fileURL: directory.appendingPathComponent("Legacy.json"))
        var legacy = live
        legacy.id = UUID().uuidString
        legacy.points = original.points
        let external = try RideBackupCodec.exportBackup(rides: [legacy])
        _ = try await legacyStore.importBackup(from: external)
        let importedDraft = try await legacyStore.restoreRecording()
        expect(importedDraft == nil, "unfinished imported UUID is not treated as a native recording")
        legacy.id = UUID().uuidString
        try await legacyStore.insert(legacy)
        let legacyDraft = try await legacyStore.restoreRecording()
        expect(legacyDraft?.interruptedRide().points == legacy.points, "old native recording can be recovered")
        let corruptURL = directory.appendingPathComponent("Corrupt-v1.json")
        let corruptData = Data("{not valid json".utf8)
        try fileManager.createDirectory(at: directory, withIntermediateDirectories: true)
        try corruptData.write(to: corruptURL)
        let corruptStore = RideStore(fileURL: corruptURL)
        var corruptRejected = false
        do {
            _ = try await corruptStore.loadAll()
        } catch {
            corruptRejected = true
        }
        expect(corruptRejected, "corrupt archive is reported")
        let preservedCorruptData = try Data(contentsOf: corruptURL)
        expect(preservedCorruptData == corruptData, "corrupt archive bytes remain untouched")

        print("VELOX local ride store validation: all checks passed")
    }

    private static func makeRide(id: String, startedAt: Double) -> Ride {
        Ride(
            id: id,
            name: nil,
            startedAt: startedAt,
            endedAt: startedAt + 60,
            pausedMs: 0,
            pauseStarted: nil,
            status: "completed",
            points: [RidePoint(
                lat: 51, lon: 13, t: startedAt,
                alt: nil, altAccuracy: nil, altSource: nil, pressureKPa: nil, accuracy: 5
            )],
            barometerSamples: [],
            importedFromId: nil
        )
    }

    private static func expect(_ condition: @autoclosure () -> Bool, _ message: String) {
        guard condition() else { fatalError("FAILED: " + message) }
    }
}
