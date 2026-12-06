import Combine
import CoreLocation
import Foundation

/// Foreground-first GPS recorder. It only requests location after the user taps Start.
/// GPS and barometer observations are persisted locally with their original timestamps.
@MainActor
final class RideRecorder: NSObject, ObservableObject {
    enum State: String {
        case idle
        case requestingPermission
        case recording
        case paused
        case failed
    }

    @Published private(set) var state: State = .idle
    @Published private(set) var authorization: CLAuthorizationStatus
    @Published private(set) var currentRide: Ride?
    @Published private(set) var distanceMeters: Double = 0
    @Published private(set) var lastAccuracyMeters: Double?
    @Published private(set) var message = "Noch keine Tour gestartet."
    @Published private(set) var persistenceError: String?

    let barometer = BarometerService()

    private let manager = CLLocationManager()
    private let store: RideStore
    private var segmentStartedAt: Double = 0
    private var persistenceTask: Task<Void, Never>?
    private var barometerSubscription: AnyCancellable?

    init(store: RideStore = .shared) {
        self.store = store
        authorization = manager.authorizationStatus
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.distanceFilter = kCLDistanceFilterNone
        manager.activityType = .fitness
        manager.pausesLocationUpdatesAutomatically = false
        // Deliberately no background updates or Always permission in this first stage.
        manager.allowsBackgroundLocationUpdates = false

        barometerSubscription = barometer.$latestSample
            .compactMap { $0 }
            .sink { [weak self] sample in
                Task { @MainActor in
                    self?.acceptBarometer(sample)
                }
            }
    }

    var elevationSummary: RideElevationSummary {
        RideElevationSummary(samples: currentRide?.barometerSamples ?? [])
    }

    var elevationAnalysis: RideElevationAnalysis {
        RideElevationAnalysis(ride: currentRide)
    }

    func start() {
        guard state == .idle || (state == .failed && persistenceError == nil) else { return }
        persistenceError = nil
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways:
            beginNewRide()
        case .notDetermined:
            state = .requestingPermission
            message = "Standortfreigabe wird angefragt."
            manager.requestWhenInUseAuthorization()
        case .denied, .restricted:
            state = .failed
            message = "Standortzugriff ist gesperrt. Bitte in iOS-Einstellungen prüfen."
        @unknown default:
            state = .failed
            message = "Standortfreigabe konnte nicht geprüft werden."
        }
    }

    func pause() {
        guard state == .recording, var ride = currentRide else { return }
        manager.stopUpdatingLocation()
        // A resumed ride starts a fresh GPS segment. Never compare its first
        // fix with the pre-pause location or count movement made while paused.
        barometer.stop()
        let now = Date().timeIntervalSince1970
        ride.status = "paused"
        ride.beginPause(at: now)
        currentRide = ride
        state = .paused
        message = "Tour pausiert. GPS und Barometer sind gestoppt; beim Fortsetzen beginnt eine neue Barometersitzung."
        persist(ride)
    }

    func resume() {
        guard state == .paused, var ride = currentRide else { return }
        let now = Date().timeIntervalSince1970
        segmentStartedAt = now
        ride.finishPause(at: now)
        ride.status = "recording"
        currentRide = ride
        state = .recording
        message = "Tour läuft. GPS- und Barometerdaten werden lokal gespeichert."
        if barometer.isAvailable { barometer.start() }
        manager.startUpdatingLocation()
        persist(ride)
    }

    func stop() {
        guard state == .recording || state == .paused, var ride = currentRide else { return }
        manager.stopUpdatingLocation()
        barometer.stop()
        let end = Date().timeIntervalSince1970
        ride.finishPause(at: end)
        ride.endedAt = end
        ride.status = "completed"
        currentRide = ride
        state = .idle
        message = "Tour beendet. Wird gespeichert …"
        persist(ride)
    }

    /// Applies a Watch control only when it references the currently active ride.
    func handleWatchCommand(_ command: WatchRideCommand) {
        guard currentRide?.id == command.rideID else { return }
        switch command.action {
        case .pause:
            if state == .recording { pause() }
        case .resume:
            if state == .paused { resume() }
        case .stop:
            if state == .recording || state == .paused { stop() }
        }
    }

    /// Persists a real Watch observation to its exact tour ID. Delayed Watch
    /// deliveries can still be attached after the ride has ended.
    func acceptWatchSample(_ sample: WatchSensorSample) {
        let previousWrite = persistenceTask
        persistenceTask = Task { [weak self] in
            await previousWrite?.value
            guard let self else { return }
            do {
                try await store.appendWatchSample(sample)
                if var ride = currentRide, ride.id == sample.rideID {
                    var samples = ride.watchSamples ?? []
                    if !samples.contains(where: { $0.id == sample.id }) {
                        samples.append(sample)
                        samples.sort { $0.timestampMs < $1.timestampMs }
                        ride.watchSamples = samples
                        currentRide = ride
                    }
                }
                persistenceError = nil
            } catch {
                persistenceError = "Watch-Messwert konnte nicht gespeichert werden: \(error.localizedDescription)"
            }
        }
    }

    private func beginNewRide() {
        let now = Date().timeIntervalSince1970
        segmentStartedAt = now
        let ride = Ride(
            id: UUID().uuidString,
            name: nil,
            startedAt: now,
            endedAt: nil,
            pausedMs: 0,
            pauseStarted: nil,
            status: "recording",
            points: [],
            barometerSamples: [],
            importedFromId: nil
        )
        currentRide = ride
        distanceMeters = 0
        lastAccuracyMeters = nil
        state = .recording
        message = "Tour wird lokal angelegt. Sensoren starten nach erfolgreicher Speicherung."
        persist(ride, inserting: true, startGPSAfterInsert: true)
    }

    private func accept(_ location: CLLocation) {
        guard state == .recording, var ride = currentRide else { return }
        let now = Date()
        guard location.horizontalAccuracy.isFinite, location.horizontalAccuracy >= 0,
              location.timestamp.timeIntervalSince1970 >= segmentStartedAt,
              abs(location.timestamp.timeIntervalSince(now)) <= 10,
              location.coordinate.latitude.isFinite,
              location.coordinate.longitude.isFinite,
              (-90...90).contains(location.coordinate.latitude),
              (-180...180).contains(location.coordinate.longitude) else {
            return
        }

        // Retain every valid raw location observation. Movement quality and
        // distance filtering happen later in the shared MTB-aware metrics layer.

        let altitudeIsValid = location.verticalAccuracy >= 0 && location.altitude.isFinite
        var point = RidePoint(
            lat: location.coordinate.latitude,
            lon: location.coordinate.longitude,
            t: location.timestamp.timeIntervalSince1970,
            alt: altitudeIsValid ? location.altitude : nil,
            altAccuracy: altitudeIsValid ? location.verticalAccuracy : nil,
            altSource: altitudeIsValid ? "coreLocation" : nil,
            pressureKPa: nil,
            accuracy: location.horizontalAccuracy
        )
        if location.speed.isFinite, location.speed >= 0 { point.additionalFields["speed"] = .number(location.speed) }
        if location.course.isFinite, location.course >= 0 { point.additionalFields["heading"] = .number(location.course) }
        ride.points.append(point)
        currentRide = ride
        distanceMeters = RideRouteMetrics.scan(ride.points, pauses: ride.routePauses)
        lastAccuracyMeters = location.horizontalAccuracy
        message = "Aufzeichnung aktiv · GPS ±\(String(format: "%.0f", location.horizontalAccuracy)) m"
        persist(ride)
    }

    private func acceptBarometer(_ sample: BarometerSample) {
        guard state == .recording, var ride = currentRide,
              sample.sessionID == barometer.activeSessionID,
              sample.timestampMs > 0,
              sample.pressureKPa.isFinite, sample.pressureKPa > 0,
              sample.relativeAltitudeM.isFinite else { return }
        if let last = ride.barometerSamples?.last,
           sample.timestampMs <= last.timestampMs { return }
        ride.barometerSamples = (ride.barometerSamples ?? []) + [sample]
        currentRide = ride
        persist(ride)
    }

    private func persist(_ ride: Ride, inserting: Bool = false, startGPSAfterInsert: Bool = false) {
        // Chain writes so rapid GPS/barometer callbacks cannot overtake one another.
        let previousWrite = persistenceTask
        persistenceTask = Task { [weak self] in
            await previousWrite?.value
            guard let self else { return }
            do {
                if inserting {
                    try await store.insert(ride)
                } else {
                    try await store.checkpoint(ride)
                }
                persistenceError = nil
                if ride.status == "completed", state == .idle, currentRide?.id == ride.id {
                    message = "Tour beendet und lokal gespeichert."
                }
                if startGPSAfterInsert, state == .recording, currentRide?.id == ride.id {
                    if barometer.isAvailable { barometer.start() }
                    manager.startUpdatingLocation()
                    message = barometer.isAvailable
                        ? "GPS- und Barometeraufzeichnung aktiv. Daten werden lokal gespeichert."
                        : "GPS-Aufzeichnung aktiv. Auf diesem iPhone ist kein Barometer verfügbar."
                }
            } catch {
                persistenceError = error.localizedDescription
                message = "Speicherfehler – Aufzeichnung aus Sicherheitsgründen gestoppt: \(error.localizedDescription)"
                manager.stopUpdatingLocation()
                barometer.stop()
                state = .failed
                // Keep currentRide in memory; never discard the last recoverable state.
            }
        }
    }
}

extension RideRecorder: CLLocationManagerDelegate {
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        authorization = manager.authorizationStatus
        guard state == .requestingPermission else { return }
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways:
            beginNewRide()
        case .denied, .restricted:
            state = .failed
            message = "Standortzugriff wurde nicht erteilt."
        case .notDetermined:
            break
        @unknown default:
            state = .failed
            message = "Unbekannter Standortstatus."
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        for location in locations { accept(location) }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        message = "GPS-Fehler: \(error.localizedDescription)"
    }
}
