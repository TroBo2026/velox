/* Offline im App-Shell-Cache. Jeder Worker bearbeitet genau eine Jahresauswahl. */
importScripts("./gps-source.js","./elevation-core.js","./ride-core.js","./wrapped-core.js");
self.onmessage=({data})=>self.postMessage(self.VELOXWrapped.analyzeYear(data.rides,data.year));
