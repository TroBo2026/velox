/* Browser observations and deterministic projections. No storage, clock or network access. */
(function(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.VELOXSource = api;
})(typeof self !== "undefined" ? self : this, function() {
  "use strict";
  const fields = ["latitude","longitude","altitude","accuracy","altitudeAccuracy","speed","heading"];
  function sensorValue(value) {
    if (typeof value !== "number") return null;
    return Number.isFinite(value) ? value : String(value);
  }
  function capture(position, sequence, receivedAt, nativeSample) {
    const gps = {};
    for (const key of fields) gps[key] = sensorValue(position.coords[key]);
    return {sequence, receivedAt, state:"recording", timestamp:sensorValue(position.timestamp),
      gps, nativeSample:nativeSample ? {...nativeSample} : null};
  }
  function altitude(gpsAltitude, gpsAccuracy, native) {
    const reported = Number.isFinite(gpsAccuracy);
    const valid = Number.isFinite(gpsAltitude) && gpsAltitude >= -1000 && gpsAltitude <= 10000 &&
      !(reported && gpsAccuracy < 0);
    const sigma = reported && gpsAccuracy >= 0 ? Math.max(0.5, gpsAccuracy) : null;
    if (!native) return {altitudeM:valid ? gpsAltitude : null, accuracyM:valid ? sigma : null,
      source:valid ? "gps" : "unavailable", pressureKPa:null};
    if (!valid || sigma === null || sigma > 100) return {altitudeM:native.altitudeM,
      accuracyM:native.accuracyM, source:"barometer", pressureKPa:native.pressureKPa};
    const gpsWeight = 1 / sigma ** 2, nativeWeight = 1 / native.accuracyM ** 2;
    return {altitudeM:(gpsAltitude * gpsWeight + native.altitudeM * nativeWeight) / (gpsWeight + nativeWeight),
      accuracyM:Math.sqrt(1 / (gpsWeight + nativeWeight)), source:"gps+barometer", pressureKPa:native.pressureKPa};
  }
  function project(observation) {
    const gps = observation.gps;
    const accuracy = typeof gps.altitudeAccuracy === "string" ? -1 : gps.altitudeAccuracy;
    const height = altitude(gps.altitude, accuracy, observation.nativeSample);
    return {lat:gps.latitude, lon:gps.longitude, t:Number.isFinite(observation.timestamp) && observation.timestamp > 0 ? observation.timestamp : null,
      alt:height.altitudeM, altAccuracy:height.accuracyM, altSource:height.source, pressureKPa:height.pressureKPa,
      accuracy:gps.accuracy, speed:gps.speed, heading:gps.heading};
  }
  function validCapture(raw, pointCount) {
    if (!raw) return raw === undefined || raw === null;
    const encoded = v => v === null || Number.isFinite(v) || ["NaN","Infinity","-Infinity"].includes(v);
    return raw.format === 1 && Number.isSafeInteger(raw.legacyPointCount) &&
      raw.legacyPointCount >= 0 && raw.legacyPointCount <= pointCount && Array.isArray(raw.observations) &&
      raw.observations.every((o,i) => o && o.sequence === i && o.state === "recording" &&
        Number.isFinite(o.receivedAt) && encoded(o.timestamp) && o.gps && fields.every(k => encoded(o.gps[k])) &&
        (o.nativeSample === null || (o.nativeSample && Number.isFinite(o.nativeSample.altitudeM) &&
          Number.isFinite(o.nativeSample.pressureKPa) && Number.isFinite(o.nativeSample.timestamp) &&
          Number.isFinite(o.nativeSample.accuracyM) && o.nativeSample.accuracyM > 0)));
  }
  return {capture, altitude, project, validCapture};
});
