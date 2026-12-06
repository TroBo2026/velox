import Combine
import CoreLocation
import Foundation
import UIKit

@MainActor
final class RideRecorder: NSObject, ObservableObject {
    enum State: String { case loading, idle, requestingPermission, preparing, recording, paused, interrupted, saving, failed }
    @Published private(set) var state: State = .loading
    @Published private(set) var authorization: CLAuthorizationStatus
    @Published private(set) var currentRide: Ride?
    @Published private(set) var distanceMeters = 0.0
    @Published private(set) var lastAccuracyMeters: Double?
    @Published private(set) var message = "Lokale Aufzeichnung wird geprüft."
    @Published private(set) var persistenceError: String?
    @Published private(set) var elevationAnalysis = RideElevationAnalysis(ride: nil)

    let barometer = BarometerService()
    private let manager = CLLocationManager()
    private let store: RideStore
    private var metric = RideRouteMetrics.Accumulator()
    private var pauses: [Range<Double>] = []
    private var segmentStartedAt = 0.0
    private var gpsCount = 0, barometerCount = 0
    private var watchIDs = Set<String>()
    private var waitingWatch: [WatchSensorSample] = []
    private var dirty = false
    private var writing = false
    private var timer: Task<Void, Never>?
    private var analysisTask: Task<Void, Never>?
    private var lastAnalysis = Date.distantPast
    private var subscription: AnyCancellable?

    init(store: RideStore = .shared) {
        self.store = store
        authorization = manager.authorizationStatus
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.distanceFilter = kCLDistanceFilterNone
        manager.activityType = .fitness
        manager.pausesLocationUpdatesAutomatically = false
        manager.showsBackgroundLocationIndicator = true
        subscription = barometer.$latestSample.compactMap { $0 }.sink { [weak self] sample in
            Task { @MainActor in self?.acceptBarometer(sample) }
        }
        Task { await restore() }
    }

    private func restore() async {
        do {
            if let page = try await store.restoreRecording() {
                let ride = page.interruptedRide()
                install(ride)
                gpsCount = ride.points.count
                barometerCount = ride.barometerSamples?.count ?? 0
                for p in ride.points { metric.append(p, pauses: pauses) }
                metric.finish(pauses: pauses)
                distanceMeters = metric.distance
                state = .interrupted
                message = "Unterbrochene Tour gefunden. Fortsetzen oder beenden?"
                updateElevation(force: true)
            } else {
                state = .idle
                message = "Bereit für eine Tour."
            }
            let samples = waitingWatch
            waitingWatch.removeAll()
            for sample in samples { acceptWatchSample(sample) }
        } catch { fail(error) }
    }

    private func install(_ ride: Ride) {
        currentRide = ride
        metric = .init()
        pauses = ride.routePauses
        watchIDs = Set((ride.watchSamples ?? []).map(\.id))
        distanceMeters = 0
        lastAccuracyMeters = nil
        gpsCount = 0
        barometerCount = 0
        dirty = false
        elevationAnalysis = RideElevationAnalysis(ride: nil)
        lastAnalysis = .distantPast
    }

    func start() {
        guard state == .idle || (state == .failed && persistenceError == nil) else { return }
        guard UIApplication.shared.applicationState == .active else { return }
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways:
            let now = Date().timeIntervalSince1970
            let ride = Ride(id: UUID().uuidString, startedAt: now, pausedMs: 0,
                            status: "recording", points: [], barometerSamples: [], watchSamples: [])
            state = .preparing
            message = "Tour wird lokal angelegt."
            install(ride)
            Task {
                do {
                    try await store.beginDraft(ride)
                    activate()
                    let samples = waitingWatch
                    waitingWatch.removeAll()
                    for sample in samples { acceptWatchSample(sample) }
                } catch { fail(error) }
            }
        case .notDetermined:
            state = .requestingPermission
            manager.requestWhenInUseAuthorization()
        default:
            state = .failed
            message = "Bitte den Standortzugriff in den iOS-Einstellungen erlauben."
        }
    }

    private func activate() {
        guard UIApplication.shared.applicationState == .active,
              [.authorizedAlways,.authorizedWhenInUse].contains(manager.authorizationStatus) else {
            currentRide?.beginPause(at: Date().timeIntervalSince1970)
            currentRide?.status = "paused"
            pauses = currentRide?.routePauses ?? []
            state = .paused
            message = "Zum Fortsetzen VELOX öffnen und Standortzugriff erlauben."
            saveNow()
            return
        }
        segmentStartedAt = Date().timeIntervalSince1970
        state = .recording
        manager.allowsBackgroundLocationUpdates = true
        manager.startUpdatingLocation()
        if barometer.isAvailable { barometer.start() }
        message = "Tour aktiv · GPS auch bei gesperrtem Bildschirm angefordert."
    }

    private func stopSensors() {
        manager.stopUpdatingLocation()
        manager.allowsBackgroundLocationUpdates = false
        barometer.stop()
    }

    func pause() {
        guard state == .recording else { return }
        stopSensors()
        metric.finish(pauses: pauses)
        distanceMeters = metric.distance
        currentRide?.beginPause(at: Date().timeIntervalSince1970)
        currentRide?.status = "paused"
        pauses = currentRide?.routePauses ?? []
        state = .paused
        message = "Pausiert · Standortaufnahme aus."
        saveNow()
    }

    func resume() {
        guard state == .paused || state == .interrupted else { return }
        guard UIApplication.shared.applicationState == .active,
              [.authorizedAlways,.authorizedWhenInUse].contains(manager.authorizationStatus) else {
            message = "Zum Fortsetzen VELOX öffnen und Standortzugriff erlauben."
            return
        }
        currentRide?.finishPause(at: Date().timeIntervalSince1970)
        currentRide?.status = "recording"
        pauses = currentRide?.routePauses ?? []
        activate()
        saveNow()
    }

    func stop() {
        guard [.recording,.paused,.interrupted].contains(state) else { return }
        stopSensors()
        metric.finish(pauses: pauses)
        distanceMeters = metric.distance
        let now = Date().timeIntervalSince1970
        currentRide?.finishPause(at: now)
        currentRide?.endedAt = now
        currentRide?.status = "completed"
        state = .saving
        message = "Tour wird im Archiv gesichert."
        saveNow()
    }

    func handleWatchCommand(_ command: WatchRideCommand) {
        guard currentRide?.id == command.rideID, state != .interrupted else { return }
        switch command.action {
        case .pause: pause()
        case .resume: resume()
        case .stop: stop()
        }
    }

    func acceptWatchSample(_ sample: WatchSensorSample) {
        guard sample.isValidObservation() else { return }
        if state == .preparing {
            waitingWatch.append(sample)
            return
        }
        Task {
            do {
                try await store.appendWatchSample(sample)
                if currentRide?.id == sample.rideID, watchIDs.insert(sample.id).inserted {
                    currentRide?.watchSamples?.append(sample)
                }
            } catch {
                message = "Watch-Probe konnte nicht gespeichert werden: " + error.localizedDescription
            }
        }
    }

    private func accept(_ location: CLLocation) {
        guard state == .recording, location.horizontalAccuracy.isFinite,
              location.timestamp.timeIntervalSince1970 >= segmentStartedAt,
              location.timestamp.timeIntervalSinceNow <= 10,
              CLLocationCoordinate2DIsValid(location.coordinate) else { return }
        let hasAltitude = location.verticalAccuracy.isFinite && location.verticalAccuracy >= 0 && location.altitude.isFinite
        var p = RidePoint(lat: location.coordinate.latitude, lon: location.coordinate.longitude,
                          t: location.timestamp.timeIntervalSince1970, alt: hasAltitude ? location.altitude : nil,
                          altAccuracy: hasAltitude ? location.verticalAccuracy : nil, altSource: hasAltitude ? "coreLocation" : nil,
                          pressureKPa: nil, accuracy: location.horizontalAccuracy)
        // Preserve unavailable altitude reports separately from usable heights.
        if !hasAltitude, location.altitude.isFinite { p.additionalFields["reportedAltitude"] = .number(location.altitude) }
        if !hasAltitude, location.verticalAccuracy.isFinite { p.additionalFields["reportedVerticalAccuracy"] = .number(location.verticalAccuracy) }
        if location.speed.isFinite, location.speed >= 0 { p.additionalFields["speed"] = .number(location.speed) }
        if location.speedAccuracy.isFinite, location.speedAccuracy >= 0 { p.additionalFields["speedAccuracy"] = .number(location.speedAccuracy) }
        if location.course.isFinite, location.course >= 0 { p.additionalFields["heading"] = .number(location.course) }
        currentRide?.points.append(p)
        metric.append(p, pauses: pauses)
        distanceMeters = metric.distance
        lastAccuracyMeters = location.horizontalAccuracy >= 0 ? location.horizontalAccuracy : nil
        changed()
    }

    private func acceptBarometer(_ sample: BarometerSample) {
        guard state == .recording, sample.sessionID == barometer.activeSessionID,
              sample.timestampMs > (currentRide?.barometerSamples?.last?.timestampMs ?? 0),
              sample.pressureKPa.isFinite, sample.pressureKPa > 0, sample.relativeAltitudeM.isFinite else { return }
        currentRide?.barometerSamples?.append(sample)
        changed()
    }

    private func updateElevation(force: Bool = false) {
        guard analysisTask == nil, let ride = currentRide,
              force || Date().timeIntervalSince(lastAnalysis) >= 30 else { return }
        lastAnalysis = Date()
        analysisTask = Task {
            let result = await Task.detached(priority: .utility) { RideElevationAnalysis(ride: ride) }.value
            if currentRide?.id == ride.id { elevationAnalysis = result }
            analysisTask = nil
        }
    }

    private func changed() {
        dirty = true
        guard timer == nil else { return }
        timer = Task {
            try? await Task.sleep(nanoseconds: 5_000_000_000)
            guard !Task.isCancelled else { return }
            timer = nil
            flush()
        }
    }

    func flush() {
        guard dirty, !writing, let ride = currentRide,
              [.recording,.paused,.interrupted,.saving].contains(state) else { return }
        timer?.cancel()
        timer = nil
        writing = true
        dirty = false
        // A page is proportional to the new data since the last durable commit.
        var delta = ride
        delta.points = Array(ride.points.dropFirst(gpsCount))
        delta.barometerSamples = Array((ride.barometerSamples ?? []).dropFirst(barometerCount))
        delta.watchSamples = [] // Watch deliveries have their own durable receipts.
        let counts = (ride.points.count, ride.barometerSamples?.count ?? 0)
        let page = RideStore.DraftPage(savedAt: Date().timeIntervalSince1970, ride: delta)
        Task {
            do {
                try await store.savePage(page)
                (gpsCount, barometerCount) = counts
                writing = false
                if page.ride.status == "completed" {
                    state = .idle
                    message = "Tour beendet und lokal gespeichert."
                    let samples = waitingWatch
                    waitingWatch.removeAll()
                    for sample in samples { acceptWatchSample(sample) }
                }
                updateElevation()
                if dirty && timer == nil { flush() }
            } catch {
                writing = false
                dirty = true
                fail(error)
            }
        }
    }

    private func saveNow() {
        dirty = true
        timer?.cancel()
        timer = nil
        flush()
    }

    private func fail(_ error: Error) {
        stopSensors()
        timer?.cancel()
        timer = nil
        state = .failed
        persistenceError = error.localizedDescription
        message = "Speicherung unterbrochen. Der letzte gesicherte Stand bleibt lokal erhalten."
    }
}

// This manager is created on the main actor. Core Location delivers callbacks on its creating run loop.
extension RideRecorder: @preconcurrency CLLocationManagerDelegate {
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        authorization = manager.authorizationStatus
        if state == .recording && ![.authorizedWhenInUse,.authorizedAlways].contains(authorization) { pause() }
        if state == .requestingPermission && authorization != .notDetermined {
            state = .idle
            start()
        }
    }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        for location in locations { accept(location) }
    }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        message = "GPS-Meldung: " + error.localizedDescription
    }
}
