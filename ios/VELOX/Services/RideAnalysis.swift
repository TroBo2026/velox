import Foundation
import CoreLocation

/// A plotted point is derived data. Original GPS and barometer observations remain
/// untouched in Ride.points and Ride.barometerSamples.
struct RideElevationProfilePoint: Equatable, Identifiable {
    let id: Int
    let timestampMs: Int64
    let distanceM: Double
    let altitudeM: Double
    let segmentID: Int
}

struct RideSlopePoint: Equatable, Identifiable {
    let id: Int
    let distanceM: Double
    let gradePercent: Double
    let segmentID: Int
}

/// Shared GPS route-distance policy used by live recording, analysis and archive.
/// Invalid fixes break continuity; gaps and implausible jumps are never bridged.
enum RideRouteMetrics {
    static let maximumGapSeconds = 30.0
    static let maximumAcceptedAccuracyMeters = 50.0
    static let minimumSegmentMeters = 1.0
    struct RoutePoint {
        let coordinate: CLLocationCoordinate2D
        let timestampMs: Int64
        let distanceM: Double
        let segmentID: Int
    }

    /// Converts Unix seconds to positive Int64 milliseconds without trapping on
    /// malformed or extreme imported timestamps.
    static func timestampMilliseconds(from seconds: Double) -> Int64? {
        guard seconds.isFinite else { return nil }
        let milliseconds = (seconds * 1_000).rounded()
        // Double(Int64.max) rounds to 2^63, the first value outside Int64.
        guard milliseconds.isFinite,
              milliseconds > 0,
              milliseconds < Double(Int64.max) else { return nil }
        return Int64(milliseconds)
    }

    /// One-fix lookahead, shared by live capture and deterministic archive replay.
    struct Accumulator {
        private var anchor: RidePoint?
        private var pending: RidePoint?
        private var precedingAnchor: RidePoint?
        private var latestTime = -Double.infinity
        private(set) var distance = 0.0
        private var segment = 0

        private func speed(_ p: RidePoint) -> Double? {
            guard case let .number(s)? = p.additionalFields["speed"], s.isFinite, s >= 0 else { return nil }
            if case let .number(error)? = p.additionalFields["speedAccuracy"],
               !error.isFinite || error < 0 || error > max(1, 0.25*s) { return nil }
            return s
        }

        private func length(_ a: RidePoint, _ b: RidePoint) -> Double {
            CLLocation(latitude: a.lat, longitude: a.lon).distance(from: CLLocation(latitude: b.lat, longitude: b.lon))
        }

        private func usable(_ p: RidePoint) -> Bool {
            timestampMilliseconds(from: p.t) != nil && (-90...90).contains(p.lat) &&
                (-180...180).contains(p.lon) && p.accuracy.map { (0...maximumAcceptedAccuracyMeters).contains($0) } == true
        }

        private func connected(_ a: RidePoint, _ b: RidePoint, _ pauses: [Range<Double>]) -> Bool {
            usable(a) && usable(b) && b.t > a.t && b.t - a.t <= maximumGapSeconds &&
                !pauses.contains { a.t < $0.upperBound && b.t > $0.lowerBound }
        }

        private func consistent(_ a: RidePoint, _ b: RidePoint, _ c: RidePoint, _ pauses: [Range<Double>]) -> Bool {
            guard connected(a,b,pauses), connected(b,c,pauses) else { return false }
            let x = length(a,b), y = length(b,c)
            let v = x / (b.t-a.t), w = y / (c.t-b.t)
            return min(v,w) >= 0.65 * max(v,w) && length(a,c) >= 0.85 * (x+y)
        }

        mutating func append(_ point: RidePoint, pauses: [Range<Double>] = [], visit: (RoutePoint) -> Void = { _ in }) {
            if let p = pending { evaluate(p, next: point, pauses: pauses, visit: visit) }
            pending = point
        }

        mutating func finish(pauses: [Range<Double>] = [], visit: (RoutePoint) -> Void = { _ in }) {
            if let p = pending { evaluate(p, next: nil, pauses: pauses, visit: visit) }
            pending = nil
        }

        private mutating func evaluate(_ p: RidePoint, next: RidePoint?, pauses: [Range<Double>], visit: (RoutePoint) -> Void) {
            guard usable(p), p.t > latestTime, !pauses.contains(where: { $0.contains(p.t) }) else {
                if anchor != nil { segment += 1 }
                anchor = nil
                precedingAnchor = nil
                return
            }
            latestTime = p.t

            if let a = anchor, connected(a,p,pauses) {
                let step = length(a,p), v = step / (p.t-a.t)
                let uncertainty = max(a.accuracy ?? 0, p.accuracy ?? 0)
                let speeds = [speed(a), speed(p)].compactMap { $0 }
                let supported = speeds.count == 2 && speeds.allSatisfy { abs($0-v) <= max(1, v*0.25) }
                let continuing = next.map { consistent(a,p,$0,pauses) } == true ||
                    precedingAnchor.map { $0.t < a.t && consistent($0,a,p,pauses) } == true
                let stationary = speeds.count == 2 && speeds.allSatisfy { $0 < 0.3 }
                let dz = abs((p.alt ?? 0) - (a.alt ?? 0))
                let vertical = a.alt != nil && p.alt != nil && uncertainty >= 20 &&
                    [a.altAccuracy,p.altAccuracy].allSatisfy { $0.map { (0.1...15).contains($0) } == true } &&
                    dz > (a.altAccuracy ?? 0) + (p.altAccuracy ?? 0) && dz > max(3, step*2) &&
                    step <= uncertainty && speeds.allSatisfy { $0 < 0.3 }
                if vertical {
                    segment += 1
                } else if stationary && step <= max(3,uncertainty) && !continuing {
                    return
                } else if let n = next, connected(p,n,pauses), !supported,
                          step > max(3, uncertainty*0.5), length(a,n) < step/3,
                          (v > 15 || uncertainty >= 20 || stationary) {
                    // Ignore a single excursion and keep the last reliable anchor.
                    return
                } else if (v > 40 || (stationary && v > 3)) && !supported && !continuing {
                    segment += 1
                } else {
                    guard step >= minimumSegmentMeters else { return }
                    distance += step
                }
            } else if anchor != nil {
                segment += 1
            }
            precedingAnchor = anchor
            anchor = p
            visit(RoutePoint(coordinate: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon),
                             timestampMs: timestampMilliseconds(from: p.t)!, distanceM: distance, segmentID: segment))
        }
    }

    @discardableResult
    static func scan(_ points: [RidePoint], pauses: [Range<Double>] = [],
                     visit: (RoutePoint) -> Void = { _ in }) -> Double {
        var metric = Accumulator()
        for p in points { metric.append(p, pauses: pauses, visit: visit) }
        metric.finish(pauses: pauses, visit: visit)
        return metric.distance
    }

    static func distanceMeters(for points: [RidePoint]) -> Double { scan(points) }

    static func route(for ride: Ride) -> [RoutePoint] {
        var result: [RoutePoint] = []
        scan(ride.points, pauses: ride.routePauses) { result.append($0) }
        return result
    }

}
struct RideElevationAnalysis: Equatable {
    enum Reference: String, Equatable {
        case gpsCalibrated = "GPS-kalibriert"
        case partiallyGPSCalibrated = "Teilweise GPS-kalibriert"
        case barometerRelative = "Nur relative Barometerhöhe"
        case gpsOnly = "Nur GPS-Höhe"
        case unavailable = "Keine ausreichenden Höhendaten"
    }

    let profile: [RideElevationProfilePoint]
    let slopeProfile: [RideSlopePoint]
    let maxUphillGradePercent: Double?
    let maxDownhillGradePercent: Double?
    let ascentM: Double
    let descentM: Double
    let netChangeM: Double
    let reference: Reference
    let gpsAnchorCount: Int
    let calibrationOffsetM: Double?
    let calibrationSpreadM: Double?
    let rawBarometerCount: Int
    let usableGPSAltitudeCount: Int

    var isGPSCalibrated: Bool { reference == .gpsCalibrated }

    init(ride: Ride?) {
        guard let ride else {
            profile = []
            slopeProfile = []
            maxUphillGradePercent = nil
            maxDownhillGradePercent = nil
            ascentM = 0
            descentM = 0
            netChangeM = 0
            reference = .unavailable
            gpsAnchorCount = 0
            calibrationOffsetM = nil
            calibrationSpreadM = nil
            rawBarometerCount = 0
            usableGPSAltitudeCount = 0
            return
        }

        let gps = ride.points
            .filter {
                guard RideRouteMetrics.timestampMilliseconds(from: $0.t) != nil,
                      $0.lat.isFinite, (-90.0...90.0).contains($0.lat),
                      $0.lon.isFinite, (-180.0...180.0).contains($0.lon) else {
                    return false
                }
                return $0.accuracy.map { $0 >= 0 && $0 <= 35 } == true
            }
            .sorted { $0.t < $1.t }

        let barometer = (ride.barometerSamples ?? [])
            .filter {
                $0.timestampMs > 0 && $0.pressureKPa.isFinite && $0.pressureKPa > 0 &&
                $0.relativeAltitudeM.isFinite
            }
            .sorted { $0.timestampMs < $1.timestampMs }

        let trustedGPS = gps.filter {
            guard $0.altSource == "coreLocation", let altitude = $0.alt, let accuracy = $0.altAccuracy else { return false }
            return altitude.isFinite && accuracy.isFinite && accuracy >= 0 && accuracy <= 15
        }

        // Calibrate each independent Core Motion session separately. A pause
        // restarts the sensor session, so its relative-altitude zero is never
        // incorrectly joined to the previous session.
        var calibrationBySession: [String: (offset: Double?, spread: Double?, anchorCount: Int, calibrated: Bool)] = [:]
        let barometerSessions = Dictionary(grouping: barometer) {
            $0.sessionID?.uuidString ?? "legacy"
        }

        for (sessionKey, sessionSamples) in barometerSessions {
            var usedBarometerTimestamps = Set<Int64>()
            let offsets: [Double] = trustedGPS.compactMap { point in
                guard let timestamp = RideRouteMetrics.timestampMilliseconds(from: point.t),
                      let sample = Self.nearestBarometer(
                    to: timestamp,
                    in: sessionSamples,
                    maxDifferenceMs: 10_000
                ), usedBarometerTimestamps.insert(sample.timestampMs).inserted,
                   let gpsAltitude = point.alt else { return nil }
                let value = gpsAltitude - sample.relativeAltitudeM
                return value.isFinite ? value : nil
            }

            let sortedOffsets = offsets.sorted()
            let sessionOffset = Self.median(sortedOffsets)
            let sessionSpread = sessionOffset.flatMap { value in
                Self.median(sortedOffsets.map { abs($0 - value) }.sorted())
            }
            let isCalibrated = sortedOffsets.count >= 3 && (sessionSpread ?? .infinity) <= 10
            calibrationBySession[sessionKey] = (
                sessionOffset,
                sessionSpread,
                sortedOffsets.count,
                isCalibrated
            )
        }

        let calibratedSessionCount = calibrationBySession.values.filter { $0.calibrated }.count
        let hasCalibratedSession = calibratedSessionCount > 0
        let allSessionsCalibrated = !barometerSessions.isEmpty &&
            calibratedSessionCount == barometerSessions.count
        let calibrationOffset = Self.median(
            calibrationBySession.values
                .filter { $0.calibrated }
                .compactMap { $0.offset }
                .sorted()
        )
        // Expose the worst measurable session MAD even when calibration is
        // rejected. This makes poor reference quality visible instead of hiding it.
        let calibrationSpread = calibrationBySession.values
            .filter { $0.anchorCount >= 2 }
            .compactMap { $0.spread }
            .max()
        let totalAnchorCount = calibrationBySession.values.reduce(0) { $0 + $1.anchorCount }

        // Keep invalid observations in the route input so they explicitly break continuity.
        // The calibration set above remains filtered to trusted GPS fixes.
        let route = RideRouteMetrics.route(for: ride)
        var plotted: [RideElevationProfilePoint] = []
        var profileSegmentIDs: [String: Int] = [:]

        if !barometer.isEmpty {
            var previousSample: BarometerSample?
            var barometerGapSegment = 0
            for sample in barometer {
                if let previous = previousSample {
                    let elapsedMs = sample.timestampMs - previous.timestampMs
                    if sample.sessionID != previous.sessionID || elapsedMs <= 0 || elapsedMs > 15_000 {
                        barometerGapSegment += 1
                    }
                }
                previousSample = sample
                guard let position = Self.distance(at: sample.timestampMs, on: route) else { continue }
                let sessionKey = sample.sessionID?.uuidString ?? "legacy"
                let calibration = calibrationBySession[sessionKey]
                let altitude = sample.relativeAltitudeM +
                    ((calibration?.calibrated == true) ? (calibration?.offset ?? 0) : 0)
                guard altitude.isFinite else { continue }
                let segmentKey = "\(sessionKey)|\(position.segmentID)|\(barometerGapSegment)"
                if profileSegmentIDs[segmentKey] == nil {
                    profileSegmentIDs[segmentKey] = profileSegmentIDs.count
                }
                plotted.append(RideElevationProfilePoint(
                    id: plotted.count,
                    timestampMs: sample.timestampMs,
                    distanceM: position.distanceM,
                    altitudeM: altitude,
                    segmentID: profileSegmentIDs[segmentKey] ?? position.segmentID
                ))
            }
        } else {
            // Explicit GPS-only fallback; never label this as barometer fusion.
            for point in trustedGPS {
                guard let altitude = point.alt,
                      let timestamp = RideRouteMetrics.timestampMilliseconds(from: point.t),
                      let position = Self.distance(at: timestamp, on: route) else { continue }
                plotted.append(RideElevationProfilePoint(
                    id: plotted.count,
                    timestampMs: timestamp,
                    distanceM: position.distanceM,
                    altitudeM: altitude,
                    segmentID: position.segmentID
                ))
            }
        }

        let computedProfile = plotted
        let computedSlopeProfile = Self.makeSlopeProfile(computedProfile)
        let computedMaxUphillGrade = computedSlopeProfile.map { $0.gradePercent }.filter { $0 > 0 }.max()
        let computedMaxDownhillGrade = computedSlopeProfile.map { $0.gradePercent }.filter { $0 < 0 }.min()
        let computedReference: Reference
        let computedCalibrationOffset: Double?
        let computedCalibrationSpread: Double?
        let computedAnchorCount: Int

        if allSessionsCalibrated {
            computedReference = .gpsCalibrated
            computedCalibrationOffset = calibrationOffset
            computedCalibrationSpread = calibrationSpread
            computedAnchorCount = totalAnchorCount
        } else if hasCalibratedSession {
            computedReference = .partiallyGPSCalibrated
            computedCalibrationOffset = calibrationOffset
            computedCalibrationSpread = calibrationSpread
            computedAnchorCount = totalAnchorCount
        } else if !barometer.isEmpty {
            computedReference = .barometerRelative
            computedCalibrationOffset = nil
            computedCalibrationSpread = calibrationSpread
            computedAnchorCount = totalAnchorCount
        } else if !plotted.isEmpty {
            computedReference = .gpsOnly
            computedCalibrationOffset = nil
            computedCalibrationSpread = nil
            computedAnchorCount = 0
        } else {
            computedReference = .unavailable
            computedCalibrationOffset = nil
            computedCalibrationSpread = nil
            computedAnchorCount = 0
        }

        let totals = Self.elevationTotals(computedProfile)
        let computedNetChange: Double
        if let first = computedProfile.first, let last = computedProfile.last,
           first.segmentID == last.segmentID {
            computedNetChange = last.altitudeM - first.altitudeM
        } else {
            computedNetChange = 0
        }

        // Initialize every stored property exactly once, after all calculations.
        profile = computedProfile
        slopeProfile = computedSlopeProfile
        maxUphillGradePercent = computedMaxUphillGrade
        maxDownhillGradePercent = computedMaxDownhillGrade
        ascentM = totals.ascent
        descentM = totals.descent
        netChangeM = computedNetChange
        reference = computedReference
        gpsAnchorCount = computedAnchorCount
        calibrationOffsetM = computedCalibrationOffset
        calibrationSpreadM = computedCalibrationSpread
        rawBarometerCount = ride.barometerSamples?.count ?? 0
        usableGPSAltitudeCount = trustedGPS.count
    }

    private init(empty: Void) {
        profile = []
        slopeProfile = []
        maxUphillGradePercent = nil
        maxDownhillGradePercent = nil
        ascentM = 0
        descentM = 0
        netChangeM = 0
        reference = .unavailable
        gpsAnchorCount = 0
        calibrationOffsetM = nil
        calibrationSpreadM = nil
        rawBarometerCount = 0
        usableGPSAltitudeCount = 0
    }

    private static func distance(at timestamp: Int64, on route: [RideRouteMetrics.RoutePoint]) -> (distanceM: Double, segmentID: Int)? {
        guard route.count >= 2 else { return nil }
        let rightIndex = lowerBound(route, timestamp: timestamp) { $0.timestampMs }
        // At a segment boundary the exact fix can belong to the pair on either side.
        for index in [rightIndex, rightIndex + 1] where index > 0 && index < route.count {
            let left = route[index - 1]
            let right = route[index]
            let duration = right.timestampMs - left.timestampMs
            guard duration > 0, duration <= 30_000,
                  left.segmentID == right.segmentID,
                  timestamp >= left.timestampMs, timestamp <= right.timestampMs else { continue }
            let fraction = Double(timestamp - left.timestampMs) / Double(duration)
            return (left.distanceM + (right.distanceM - left.distanceM) * fraction, left.segmentID)
        }
        return nil
    }

    private static func nearestBarometer(to timestamp: Int64, in samples: [BarometerSample], maxDifferenceMs: Int64) -> BarometerSample? {
        let i = lowerBound(samples, timestamp: timestamp) { $0.timestampMs }
        var nearest: BarometerSample?
        var best = maxDifferenceMs
        for index in [i-1, i] where samples.indices.contains(index) {
            let candidate = samples[index]
            let delta = abs(candidate.timestampMs - timestamp)
            if delta <= best && (nearest == nil || delta < best) {
                best = delta
                nearest = candidate
            }
        }
        return nearest
    }

    private static func lowerBound<T>(_ values: [T], timestamp: Int64, time: (T) -> Int64) -> Int {
        var low = 0, high = values.count
        while low < high {
            let mid = low + (high-low)/2
            if time(values[mid]) < timestamp { low = mid+1 } else { high = mid }
        }
        return low
    }

    private static func median(_ values: [Double]) -> Double? {
        guard !values.isEmpty else { return nil }
        let middle = values.count / 2
        if values.count.isMultiple(of: 2) {
            return (values[middle - 1] + values[middle]) / 2
        }
        return values[middle]
    }

    /// Computes distance-based grade over non-overlapping windows of at least 20 m.
    /// Windows never cross a GPS/session segment or a 30-second sample gap. A
    /// vertical jump over 8 m is ignored for grade calculation without altering
    /// the plotted observation or advancing the last trusted anchor.
    private static func makeSlopeProfile(_ points: [RideElevationProfilePoint]) -> [RideSlopePoint] {
        let minimumWindowDistanceM = 20.0
        let maximumWindowDurationMs: Int64 = 30_000
        let maximumTrustedElevationStepM = 8.0

        var result: [RideSlopePoint] = []
        var anchor: RideElevationProfilePoint?

        for point in points {
            guard let previous = anchor else {
                anchor = point
                continue
            }

            guard point.segmentID == previous.segmentID else {
                anchor = point
                continue
            }

            let elapsedMs = point.timestampMs - previous.timestampMs
            guard elapsedMs > 0 else { continue }
            guard elapsedMs <= maximumWindowDurationMs else {
                anchor = point
                continue
            }

            let distanceDelta = point.distanceM - previous.distanceM
            guard distanceDelta.isFinite, distanceDelta > 0 else { continue }
            guard distanceDelta >= minimumWindowDistanceM else { continue }

            let altitudeDelta = point.altitudeM - previous.altitudeM
            guard altitudeDelta.isFinite else {
                anchor = point
                continue
            }
            // Treat isolated spikes consistently with the ascent/descent totals.
            // Keep the previous anchor so the recovery sample is not discarded too.
            guard abs(altitudeDelta) <= maximumTrustedElevationStepM else { continue }

            let grade = altitudeDelta / distanceDelta * 100
            guard grade.isFinite else {
                anchor = point
                continue
            }
            result.append(RideSlopePoint(
                id: result.count,
                distanceM: point.distanceM,
                gradePercent: grade,
                segmentID: point.segmentID
            ))
            anchor = point
        }

        return result
    }

    private static func elevationTotals(_ points: [RideElevationProfilePoint]) -> (ascent: Double, descent: Double) {
        guard let first = points.first else { return (0, 0) }
        var ascent = 0.0
        var descent = 0.0
        var previous = first.altitudeM
        var previousTimestampMs = points[0].timestampMs
        var previousSegment = points[0].segmentID
        for point in points.dropFirst() {
            if point.segmentID != previousSegment {
                previous = point.altitudeM
                previousTimestampMs = point.timestampMs
                previousSegment = point.segmentID
                continue
            }
            let elapsedMs = point.timestampMs - previousTimestampMs
            previousTimestampMs = point.timestampMs
            guard elapsedMs > 0, elapsedMs <= 15_000 else {
                previous = point.altitudeM
                continue
            }
            let delta = point.altitudeM - previous
            // Reject isolated jumps; keep the raw observation in the ride archive.
            // Do not advance the trusted baseline on a rejected spike, otherwise
            // the following recovery sample would be rejected as a second spike.
            guard delta.isFinite, abs(delta) <= 8 else { continue }
            if delta >= 1 { ascent += delta }
            else if delta <= -1 { descent += abs(delta) }
            previous = point.altitudeM
        }
        return (ascent, descent)
    }
}

/// Compatibility summary for the existing dashboard.
struct RideElevationSummary: Equatable {
    static let maximumSampleGapMs: Int64 = 15_000
    let ascentM: Double
    let descentM: Double
    let netChangeM: Double
    let sampleCount: Int

    init(samples: [BarometerSample]) {
        let ordered = samples
            .filter { $0.timestampMs > 0 && $0.relativeAltitudeM.isFinite }
            .sorted { $0.timestampMs < $1.timestampMs }
        sampleCount = ordered.count
        guard let first = ordered.first else {
            ascentM = 0
            descentM = 0
            netChangeM = 0
            return
        }
        let totals = RideElevationAnalysis.elevationTotalsForSummary(ordered)
        ascentM = totals.ascent
        descentM = totals.descent
        let sessionKeys = Set(ordered.map { $0.sessionID?.uuidString ?? "legacy" })
        netChangeM = sessionKeys.count == 1
            ? ordered.last!.relativeAltitudeM - first.relativeAltitudeM
            : 0
    }
}

extension RideElevationAnalysis {
    fileprivate static func elevationTotalsForSummary(_ samples: [BarometerSample]) -> (ascent: Double, descent: Double) {
        guard let first = samples.first else { return (0, 0) }
        var ascent = 0.0
        var descent = 0.0
        // Keep the last trusted altitude separate from the last observed timestamp.
        // This lets the summary recover after one rejected spike without treating
        // the following, otherwise continuous sensor sample as a long data gap.
        var trustedBaseline = first
        var lastObservedTimestampMs = first.timestampMs

        for sample in samples.dropFirst() {
            guard sample.sessionID == trustedBaseline.sessionID else {
                trustedBaseline = sample
                lastObservedTimestampMs = sample.timestampMs
                continue
            }

            let observedInterval = sample.timestampMs - lastObservedTimestampMs
            lastObservedTimestampMs = sample.timestampMs
            guard observedInterval > 0, observedInterval <= RideElevationSummary.maximumSampleGapMs else {
                trustedBaseline = sample
                continue
            }

            let delta = sample.relativeAltitudeM - trustedBaseline.relativeAltitudeM
            // Reject isolated spikes without advancing the trusted altitude.
            // The observation timestamp still advances, so the next normal
            // sample can be compared with the last trusted altitude.
            guard delta.isFinite, abs(delta) <= 8 else { continue }
            if delta >= 1 { ascent += delta }
            else if delta <= -1 { descent += abs(delta) }
            trustedBaseline = sample
        }
        return (ascent, descent)
    }
}
