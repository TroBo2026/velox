# RIDE BY VELOX

**One ride. One platform. VELOX.**

## Produktvision

RIDE BY VELOX verfolgt das Ziel, eine hochwertige, zusammenhängende Plattform für Radfahrer zu entwickeln. Sie verbindet zuverlässige Tourenaufzeichnung, verständliche Leistungsanalyse, Tourenplanung, Navigation, Sensoren, persönliche Statistiken und später Community-Funktionen.

VELOX soll nicht möglichst viele Menüs und Kennzahlen sammeln. Entscheidend ist, dass die Funktionen über den gesamten Ablauf einer Fahrt sauber zusammenspielen: vorbereiten, aufzeichnen, auswerten, wiederfinden und teilen.

Der erste Qualitätsmaßstab ist Mountainbiking. Die Architektur soll später auch Rennrad und Gravel unterstützen, ohne die Anforderungen des MTB zu verlieren.

## Produktbereiche

- **RIDE** – GPS-Aufzeichnung, Pausen, Wiederherstellung, Live-Daten und zuverlässige Speicherung.
- **ANALYZE** – Höhen- und Geschwindigkeitsprofile, Belastung, Vergleiche, persönliche Rekorde und nachvollziehbare Datenqualität.
- **EXPLORE** – Touren entdecken und planen, Karten, Routenführung und später Offline-Navigation.
- **PROFILE** – persönliche Aktivitäten, Fahrräder, Ziele, Statistiken und Datenexport.
- **CONNECT** – später Freunde, gemeinsame Aktivitäten, Clubs und Herausforderungen.
- **DEVICE ECOSYSTEM** – später Apple Watch, HealthKit, Bluetooth-Sensoren und weitere kompatible Geräte.

## Nicht verhandelbare Qualitätsprinzipien

1. **Messwerte statt Fantasiewerte.** Fehlende Sensorwerte bleiben fehlend. Abgeleitete Werte werden als solche gekennzeichnet.
2. **Datenintegrität.** Bestehende Touren, IDs, Zeitstempel, Rohdaten und JSON-v1-Kompatibilität dürfen nicht stillschweigend beschädigt werden.
3. **MTB-taugliche Analyse.** Kurze technische Passagen, langsame Balance- und Kletterabschnitte, kurze Stopps und schnelle Abfahrten dürfen nicht durch übermäßig aggressive Filter verschwinden.
4. **Local-first und Datenschutz.** Lokale Speicherung bleibt der Standard. Eine spätere Synchronisierung muss transparent, sicher und freiwillig sein.
5. **Einfach bedienbar.** Professionelle, ruhige Oberfläche, klare Sprache, konsistente Interaktionen und gute Lesbarkeit.
6. **Keine unnötigen Kosten.** Bevorzugt werden offene Standards, Open-Source-Komponenten und kostenlose Entwicklungswege. Kostenpflichtige Dienste sind keine Voraussetzung für die Kernfunktionen.
7. **Modulare Architektur.** Rechenkern, Datenmodell, Sensoren, Oberfläche und Plattformanbindungen bleiben möglichst unabhängig.
8. **Nachweisbare Qualität.** Jede wichtige Änderung erhält passende Tests. CI-Erfolg wird nicht mit einem echten Geräte- oder Praxistest verwechselt.

## Plattformstrategie

### Web/PWA – Entwicklungs- und Übergangsplattform

Die bestehende Web-App bleibt nutzbar und dient als schnelle Entwicklungs- und Testplattform. Sie kann bereits Touren lokal speichern, auswerten und exportieren. Browsergrenzen bei Hintergrund-GPS, HealthKit, Apple Watch und Bluetooth werden offen ausgewiesen.

### Native iOS- und watchOS-App – langfristiges Ziel

Die native App soll die Systemfunktionen direkt nutzen: Core Location, Core Motion, HealthKit, WatchConnectivity und Core Bluetooth, soweit Geräte und Berechtigungen es unterstützen. Eine native Ablösung erfolgt erst nach Datenmigrationstests, automatisierten Prüfungen und echten Fahrten auf kompatiblen Geräten.

Ein Mac und Xcode sind derzeit nicht verfügbar. Native Quellcodearbeit und Simulator-Builds können vorbereitet werden; Installation, Debugging und Praxistests auf Apple-Geräten bleiben bis dahin begrenzt.

## Plattformübergreifende Entwicklungsstränge

Diese bisherigen Produktziele laufen über mehrere Phasen der zentralen Roadmap hinweg. Die verbindliche Reihenfolge der Masterinitiative steht am Ende dieser Seite.

### 0 – Fundament und Bestandsaufnahme
- Code, Datenmodell, Tests, PWA-Cache und native Targets dokumentieren.
- Versions- und Testkonsistenz herstellen.
- Kritische Fehler und Datenverlustrisiken zuerst beheben.

### 1 – RIDE: zuverlässige Aufzeichnung
- Start, Pause, Fortsetzen, Beenden und Wiederherstellung robust machen.
- GPS-Lücken, Zeitstempel, Akku- und Speicherverhalten prüfen.
- MTB-Bewegungsprofile realistisch behandeln.
- GPX- und JSON-Sicherung langfristig stabil halten.

### 2 – ANALYZE: belastbare Auswertung
- Gemeinsame Rechenregeln für Live-Ansicht, Tourdetail und Archiv.
- Höhenprofil, Steigung, Tempo und Datenqualität verbessern.
- Tourenvergleiche und persönliche Entwicklung nachvollziehbar gestalten.

### 3 – DEVICE ECOSYSTEM
- Native Sensorarchitektur und Apple-Watch-Verbindung vervollständigen.
- Herzfrequenz, Leistung, Trittfrequenz, Geschwindigkeit und Höhenmessung nur aus echten Datenquellen übernehmen.
- Zeitstempel, Quellen, Berechtigungen und Datenlücken korrekt behandeln.

### 4 – EXPLORE
- Karten- und Routendatenquellen prüfen.
- Tourenplanung und Navigation aufbauen.
- Lizenzbedingungen, Datenschutz, Offline-Speicher und Kartenaktualisierung vor der Integration klären.

### 5 – PROFILE und CONNECT
- Fahrräder, Ziele, Statistiken und persönliche Einstellungen ausbauen.
- Freiwillige Synchronisierung und Teilen entwerfen.
- Community-Funktionen erst dann ergänzen, wenn Datenschutz, Moderation und Betrieb realistisch geklärt sind.

### 6 – Native Produktreife
- iPhone- und Watch-Tests auf echter Hardware.
- Datenmigration und Wiederherstellung ausgiebig testen.
- Barrierefreiheit, Energieverbrauch, Stabilität und Fehlerdiagnose prüfen.
- Erst danach die native App als primäre Plattform festlegen.

## Definition of Done

Eine Funktion gilt erst als fertig, wenn:
- sie einen klaren Nutzwert erfüllt,
- Fehler- und Grenzfälle berücksichtigt sind,
- vorhandene Daten erhalten bleiben,
- automatisierte Tests erfolgreich sind,
- die Oberfläche verständlich und konsistent ist,
- bekannte Plattformgrenzen korrekt angezeigt werden,
- und – wenn Hardware beteiligt ist – ein entsprechender Gerätetest dokumentiert wurde.

**Leitgedanke:** Erst ein verlässliches Fahrerlebnis. Dann ein vollständiges Ökosystem.

## Persönliche Fahrradkarte – umgesetzt in der Web-App

Bedienung, Messregeln und synthetischer Gerätetest stehen im [Web-Handbuch](../README.md#wrapped-und-abgeleitete-kennzahlen).

1. **Messqualität im Tourdetail.** Aus Position und Zeit lassen sich Bewegung, Tempo je Abschnitt und erkannte Stopps ableiten. Eine Zeitgrafik kann Bewegung, beobachteten Stillstand, manuelle Pausen und ungeklärte Zeit getrennt ausweisen. Beim vorhandenen Höhenprofil den Anteil der Strecke mit zusammenhängenden, brauchbaren Höhenwerten anzeigen. Gemeldete vertikale Unsicherheit über 35 m, Höhensprünge und fehlende Höhen trennen das Profil. Fehlende Genauigkeit als unbekannt kennzeichnen. Eine einzelne Höhe reicht für eine Punktangabe, für Höhengewinn braucht es einen zusammenhängenden Verlauf. Puls, Leistung und Trittfrequenz benötigen eigene Sensorwerte.
2. **Wrapped nach Kalenderjahr.** Das gewählte Jahr nach lokalem Startdatum aus abgeschlossenen Fahrradtouren bilden. Gewertete Kilometer summieren, die längste Fahrt anhand ihrer gewerteten Distanz bestimmen und als aktivsten Monat den Monat mit den meisten Kilometern anzeigen. Bei Gleichstand alle führenden Monate nennen. Fahrten ohne verwertbare Strecke separat zählen. Leere Jahre und den Jahreswechsel mit synthetischen Fahrten prüfen.
3. **„Deine neu entdeckten Wege“.** Seit Phase 6 übernimmt Wrapped die Zuordnung und Besuchsgrenzen aus Explorer 2. Die Historie vor dem Zeitraum zählt mit. Die Karte trennt erstmals befahrene, wiederholt befahrene und ungeklärte Wege. Die älteren Jahresalgorithmen sind über ihre historischen Tests nachvollziehbar.
4. **Teilbare Jahresgrafik.** Lokal ein neues PNG aus einer festen Auswahl erzeugen: Jahr, Gesamtkilometer, Länge der längsten Fahrt und aktivster Monat. Die persönliche Karte bleibt in VELOX. Tourennamen, Koordinaten, Start-/Zielorte, Linien, Kacheln und GPS-Metadaten sind im Standardexport ausgeschlossen. Vorschau vor dem bewussten Teilen über das Systemmenü oder Speichern als Datei. Export offline prüfen und Grafik sowie Metadaten auf Standortangaben kontrollieren.

## Zentrale Roadmap der Masterinitiative

Aus allen eigenen Aktivitäten soll ein über Jahre wachsendes persönliches Streckennetz entstehen. Es macht bekannte Wege, neu erkundete Kilometer und häufig besuchte Gebiete sichtbar. Voraussetzung sind nachvollziehbare Messungen und eine kostenlose, lokal nutzbare App. Die gemeinsame Fahrradkarte folgt frühestens nach zuverlässiger persönlicher Auswertung.

| Phase und Stand | Vorhanden | Nächstes überprüfbares Ergebnis |
|---|---|---|
| 0 · Audit, Web 0.13.1 | PWA, native Entwicklungsprojekte, zwei Rechenimplementierungen, JSON-v1 und synthetische Fahrten | Bestandsaufnahme und Vergleichsbericht unten. Neue Belege für die Praxisfahrt separat ergänzen. |
| 1 · Core Stability, Web 0.13.1 | Gemeinsame Web-Analyse, Filter für Intervalle, segmentierte Höhen und Stopps | Paketbericht unten. Gerätevalidierung und Vergleich mit zeitgleichen Referenzdaten bleiben offen. |
| 2 · Data Engine, Web 0.14.0 | Versionierte Rohbeobachtungen und Filterentscheidungen, lokale Neuberechnung, Vorschau und Rücknahme. Details im Paketbericht 2. | Langfristiges Prüfprogramm: Originalbeobachtungen neben abgeleiteten Daten erhalten. Quellen, optionale Punkt-ID, Sensorzeit, Empfangszeit, Richtung, Genauigkeit, Zeit- und Distanzdifferenzen dokumentieren. Fehlend, ungültig, verworfen und geschätzt unterscheiden. Drift, Ausreißer, Lücken, Kurven und kurze MTB-Bewegungen mit Punkt- und Aktivitätsqualität erklären. Median-, gleitende, adaptive und gegebenenfalls Kalman-Filter auf identischen Fahrten vergleichen. |
| 3 · Diagnostics, Web 0.15.0 | Punktinspektor, lokale Kartenebenen, technische Diagramme, isoliertes Algorithmuslabor, zeitbasiertes Replay und drei lokale Exportformate. Siehe Paketbericht 3. | Funktionsumfang: Privater Punktinspektor mit Zeitpunkt, Position, Roh- und Positionsgeschwindigkeit, Höhe, Genauigkeiten, Abstand, Qualitätsstatus und Filtergrund. Kartenebenen für Rohspur, gefilterte Spur, ungültige Punkte, Ausreißer, Lücken, Stillstand und geringe Genauigkeit. |
| 3.1 · Kleines VELOX Lab, Grundlage veröffentlicht mit 0.15.1 | Diagnose-JSON, maschinenlesbares Schema, synthetischer Referenzexport und unabhängiges Lesebeispiel im Rechenvertrag | Optional nach der Feldprüfung eine kleine lokale Dateiansicht erproben. |
| 3.5 · Praktische Validierung, Messplan vorhanden | [Versuchsplan, Referenzen, Geräte- und Akkumatrix](VALIDATION.md), synthetische Browser- und Offline-Prüfungen | Safari auf iPhone und iPad, installierte PWA und native Aufzeichnung getrennt prüfen. Geräte, Systemversion, Dauer, Displayzustand, Berechtigungen, Akkustand vor/nach der Fahrt und GPS-Lücken dokumentieren. Wiederherstellung, wenig Speicher, Flugmodus, Hintergrund und Wechsel zwischen Apps einbeziehen. Reale Vergleichsdaten ausschließlich freiwillig, lokal und bereinigt verwenden. |
| 4 · Analytics, Web 0.16.0 | Kalender-Dashboard, Tourenauswahl und Vergleich, interaktive Messprofile, einzelne Bergabschnitte, Zeitverteilung und erweiterte Statistiken. Definitionen und Einschränkungen im [Rechenvertrag](ANALYSIS_SPEC.md#phase-4--analytics). | Reale Geräte- und Messdaten in Phase 3.5 prüfen. |
| 5 · Explorer, Web 0.17.0 | Lokales, inkrementelles Streckennetz mit überlappungsgenauen Besuchsgrenzen, Unsicherheitskategorie, Kartenaufbau, sieben Kartenebenen und vier Erkundungsdiagrammen. | Geräte- und Feldvalidierung des persönlichen Netzes mit unabhängigen Wegreferenzen gemäß Phase 3.5. |
| 5.1 · Explorer Precision & Validation, Web 0.17.1 | Formatübergreifende Kopienerkennung, Kehrtwenden, geometrische Toleranzgrenzen und zeitliche Stützstellen. Synthetischer Vergleich und Lastprüfung im Paketbericht 5.1. | Feldmessungen mit unabhängigen Referenzwegen und praktischer iPhone-/iPad-Bedienung. |
| 6 · Wrapped Live & Annual, Web 0.18.0 | Freie Zeiträume, Monats-, Jahres- und Archivauswertung, Vergleich, interaktive Privatkarte und Diagramme. Separate Jahrespräsentation mit Dezembervorschau, lokalem Archiv, Time Machine und zwei PNG-Formaten. | Geräteprüfung von Karte, Bedienung und Export sowie Feldvalidierung der verwendeten Explorer-Zuordnungen. |
| 7 · Community, verschoben | Persönliche Daten liegen lokal | Freiwillige Beiträge für eine detaillierte Fahrradkarte, häufig befahrene und schlecht erfasste Wege, aggregierte Heatmaps und Qualitätsbewertung erforschen. Vor einem Pilotbetrieb Widerruf, Löschung, Schutz von Start, Ziel, Wohnort, Schule und regelmäßigen Aufenthaltsorten sowie besonderen Schutz Minderjähriger nachweisen. Persönliche Karten bleiben privat. Individuelle Bewegungsprofile und öffentliche Live-Ortung sind ausgeschlossen. |
| 8 · Refinement & Quality Assurance, Web 0.19.0 | Home, Touren, Tracken, Explorer und Mehr. Gemeinsame Darstellung, konsistente Archivübersicht, abgesicherter Aufnahmeablauf und Offline-Shell 55. | Feldvalidierung auf iPhone und iPad sowie Bedienprüfung mit VoiceOver stehen aus. Siehe Paketbericht 8. |

**Neuberechnung und Labor.** Phase 2 führt Algorithmusversion und Parameter pro Ergebnis ein. Eine lokale Sicherung muss wiederherstellbar sein. Ergebnisse parallel berechnen, vergleichen, bewusst übernehmen und rückgängig machen. Unterbrechung, Speicherfehler, konkurrierende Schreibvorgänge und Altimporte testen. Das Labor in Phase 3 nutzt dieselben Rohdaten und vergleicht Distanz, Spitzen, Stopps, Höhenfilter, Steigung und akzeptierte Punkte. Testparameter gelten nur im Labor. Lokale CSV-/JSON-Exporte und segmentiertes GPX erhalten einen ausdrücklichen Exportbefehl.

**Diagnosekennzahlen.** Gespeicherte, akzeptierte und verworfene Punkte sowie Gründe zählen. Intervallzähler separat führen. Für Höhe und Tempo je Quelle den Anteil verwertbarer Messungen mit Nenner ausweisen. Minimum, Mittel, Maximum und Verteilung der Messintervalle, mittlere und mediane Positionsgenauigkeit, Anzahl und Dauer der Lücken sowie Anteil unzuverlässiger Daten ausgeben.

**Analyseumfang.** Neben Distanz und allen Zeitkategorien gehören Bewegungseffizienz, Bewegungs- und Gesamtmittel mit benanntem Nenner, Median, bestätigte Spitze, Perzentile, Verteilung, Pace, schnellster zusammenhängender Kilometer, Kilometersplits, Tempogleichmäßigkeit, Stoppzahl, mittlere und längste Stoppdauer zum Katalog. Für Höhe und Gelände sind Gewinn, Verlust, Nettoänderung, Extremwerte, Bereich, mittlere und maximale verlässliche Bergauf-/Bergabsteigung, Flachanteil, Anzahl, Länge, Dauer und Gewinn einzelner Anstiege sowie Anstiegs-VAM vorgesehen. Geografisch kommen Entfernung vom Start, Start-Ziel-Luftlinie, Umwegfaktor, Geradlinigkeit, Rundstrecken und Streckenwiederholungen hinzu. Bei null Luftlinie bleibt der Umwegfaktor undefiniert. Beschleunigung und Verzögerung brauchen belastbare Zeitreihen. Leistung und Schräglage nur mit validiertem Modell, ausreichenden Eingaben und sichtbar begrenzter Genauigkeit ausweisen.

**Diagramm-Backlog und Bestand.**

| Darstellung | Bestand und Ausbau |
|---|---|
| 1–4 Tempo, Höhe, Tempoverteilung, Steigung | Profile und Zonen mit Lücken, Achsenauswahl, Zoom, Tooltip und Kartenmarkierung im Tourdetail. |
| 5–7 Stopp-Zeitachse, Kilometervergleich, GPS-Genauigkeit | Splits, Zeitanteile, zeitlich positionierte Stopps und horizontales Genauigkeitsprofil im Tourdetail. |
| 8–10 Wochen-/Monats-/Jahresdiagramme, Heatmap, Erkundungsfortschritt | Kalendergruppen und Zeitraumwahl im Dashboard, bestehende Streckendichte und Wrapped. Das lokale Netz besitzt eine Kartenzeitleiste sowie Diagramme für Wachstum und Häufigkeit. |
| 11–14 Messwertabdeckung, Roh- und Filtervergleich, Zeitverteilung, Höhengewinnentwicklung | Quellhöhen-/Tempoabdeckung, Zeitverteilung und Höhengewinnentwicklung vorhanden. Diagnosezentrum und Labor zeigen Rohwerte und gefilterte Strecke. |
| 15–18 Mehrtourenvergleich, einzelne Anstiege, Messintervalle, Streckendistanzentwicklung | Freier Tourenvergleich, Anstiegs- und Abfahrtsdetails, Intervallverteilung sowie Distanzkurve und Kalenderentwicklung vorhanden. |

Diagramme brauchen konsistente Einheiten und Farben, verständliche Erklärungen, Tastatur-/Touchbedienung, textliche Alternativen, Kartenkopplung und flüssige Interaktion mit langen Fahrten. Rekorde sachlich darstellen. Jede abhängige Phase beginnt nach dokumentierter Abnahme ihrer Datengrundlage.

### Paketbericht 0 · Repository und Vergleichsfahrt

**Basis und Dateien.** Untersucht wurde der Bestand auf `f5337bd` mit 67 versionierten Dateien. `index.html`, Styles, Manifest, Icons und `sw.js` bilden die statische Hülle. `app.js` steuert GPS, Wiederherstellung, Ansicht, Karten, Wetter und IndexedDB. `sensor-core.js` übernimmt verfügbare Sensordaten. `ride-core.js` klassifiziert Intervalle, `elevation-core.js` prüft und glättet Höhen. `charts.js`, `analysis-pro.js` und `velox-plus.js` stellen Diagramme, Detailauswertung und Wochenstatistik bereit. Wrapped trennt Berechnung, Worker und Ansicht. Das Swift-Projekt umfasst Models, Recorder, lokalen Store, Backup-Codec, Analyse, Barometer, WatchConnectivity, Watch-Workout und SwiftUI-Ansichten. Xcode-Schemes, vier native Validierungsprogramme und zwei Workflows ergänzen die Webtests. Patchskript, Patchanleitung und verschachteltes 0.9.8-ZIP sind historische Updatehilfen. Die PWA lädt sie nicht.

**Datengrenzen.** Browser-Geolocation liefert, soweit verfügbar, Position, Sensorzeit, Gerätegeschwindigkeit, Richtung, Höhe und Genauigkeiten. Der Web-Recorder speichert `lat/lon/t` (Zeit in Unix-ms), `accuracy/speed` und `alt/altAccuracy/altSource/pressureKPa`. Bei unbrauchbarer Sensorzeit setzt er die Empfangszeit ein. Richtung, separate GPS-Rohhöhe vor Sensorfusion, Punkt-ID sowie Intervallabstand/-dauer sind keine gespeicherten Standardfelder. Ungültige Koordinaten und nicht aufsteigende Zeiten erreichen den Speicher beim normalen Recording nicht. Verwerfungen vor der Speicherung sind im Nachhinein nicht vollständig rekonstruierbar. Ein Ride enthält ID, Zeitgrenzen, Status, Typ, Punkte, optionale Pausen und Wetter. Der Web-Export sichert JSON-v1, der Import bewahrt Altbestände bei ID-Kollision; GPX ist ein Streckenexport. Native Zeitstempel in Sekunden werden am Backup-Codec übersetzt. Native Analyse und Webanalyse müssen separat geprüft werden.

**Vergleich anhand der übermittelten Summen.** Keine identifizierbare Fahrt mit den 3.973 Originalpositionen in den Testdaten oder im Updatearchiv gefunden. Die folgende Tabelle ist eine Plausibilitätsrechnung. Aura dient als Vergleichsanwendung.

| Messgröße | VELOX / Aura | Aussage |
|---|---|---|
| Aufzeichnungsdauer und Bewegung | 1:23:33 / 1:14:25 und 50:28 / 50:16 | 9:08 längere Beobachtung bei 12 s mehr Bewegung. Schnittmenge der Zeitfenster fehlt. |
| Distanz, Ø und Median | 9,18 / 8,65 km, 10,9 / 10,3 km/h, 10,5 / 9,9 km/h | +530 m bzw. +6,13 % relativ zu Aura. Beide Mittel passen gerundet zu Strecke und Bewegung. Driftanteil und Median lassen sich aus Summen nicht bestimmen. |
| Spitze | 43,9 / 24,4 km/h | Ein einziges akzeptiertes Intervall reicht im Web-Kern aus. Eine reale Abfahrt und ein Positionsfehler lassen sich hier ohne Fixpaare und Gerätegeschwindigkeit nicht unterscheiden. |
| Höhengewinn/-verlust | +123/−124 m und +118/−117 m | Summen über gefilterte Segmente. Die signierte Nettohöhe wird separat aus den Profilendpunkten bestimmt. |
| Hoch, tief, Bereich und maximale Steigung | 169/171 m, 128/138 m, 41/33 m und 19,3/11,9 % | Beide Bereiche stimmen mit ihren Extremwerten überein. Einfluss von Höhenqualität, Glättung und Basislänge auf die reale Fahrt ist offen. |
| Entfernung vom Start, Stopps, längster Stopp | 2,22/2,22 km, 29/13, 4:51/8:21 | Gleicher Radius belegt keine identischen Strecken. Ein Bewegungsintervall beendet im Web-Kern einen Stopp. Fragmentierung durch Rauschen bleibt eine zu prüfende Erklärung. |
| Restzeit VELOX | 1:23:33 − 50:28 = 33:05 | Nach Abzug der angegebenen 23:05 verbleiben genau 10:00. Gespeicherte manuelle Pausen dieser Länge erklären die Zahlen rechnerisch. Ein konkretes Pausenereignis ist unbelegt. |

2.971 / 3.973 ergeben 74,78 %, die Differenz beträgt 1.002. Das gilt als Punktabdeckung nur bei eindeutiger Zuordnung und vergleichbarer Zählstufe. Stillstand, fehlende Höhe, Sensorfusion, unbrauchbare Genauigkeit und Spitzenfilter verändern den Profilzähler. 9.180 m / 3.973 ergeben rund 2,31 m pro Punkt bzw. 433 Punkte/km. 5.013 s / 3.972 Punktpaare ergeben rund 1,26 s, sofern die Fixes den gesamten Zeitraum begrenzen. Für das reale Sampling werden die einzelnen Zeitdifferenzen benötigt.

**Kosten und Datenschutz.** Der Kern läuft ohne Konto, Paketinstallation, API-Schlüssel oder Backend. Leaflet 1.9.4 (BSD-2-Clause) wird für Onlinekarten über unpkg geladen. Lizenzhinweise bei lokaler Auslieferung erhalten. OSM-Standardkacheln setzen sichtbare Attribution und angemessenes Caching voraus; keine Massendownloads oder Offline-Vorratsabfragen. Kartenausschnitte und IP können dem Kacheldienst bekannt werden. Open-Meteo erhält nur nach Wahl des automatischen Wetters Datum/Zeitbezug und eine gerundete Position. Kostenfreie Nutzung setzt Einhaltung der nichtkommerziellen Bedingungen und Abruflimits voraus. Keine neuen Dienste eingeführt. Verfügbarkeit externer Dienste ist ungarantiert, lokale Auswertung und Offline-Streckenansicht funktionieren eigenständig. [Leaflet-Lizenz](https://github.com/Leaflet/Leaflet/blob/v1.9.4/LICENSE) · [OSM-Kachelrichtlinie](https://operations.osmfoundation.org/policies/tiles/) · [Open-Meteo-Bedingungen](https://open-meteo.com/en/terms)

**Abnahme und Grenzen.** Alle sechs vorhandenen Web-Testdateien bestanden am Ausgangsstand. Sicherer Kontext und Geolocation-Berechtigung sind Browser-Voraussetzungen. Tab-Suspendierung, Displaysperre, widerrufene Berechtigung und Energiesparen können Fixes unterbrechen. Wake Lock, Speicherpersistenzanfrage und lokale Checkpoints können diese Grenzen abmildern. Akkulaufzeit, Safari-Hintergrundbetrieb und Watch-Sensoren erfordern dokumentierte Gerätefahrten. Bereinigte reale Vergleichsdaten wurden nicht bereitgestellt.

### Paketbericht 1 · Core Stability

| Nachweis | Ursache und Änderung | Reproduzierbarer Vergleich |
|---|---|---|
| Schnellster voller Kilometer | Bisher wurden ganze Randintervalle gezählt. Beide Fenstergrenzen werden nun über anteilige Intervallzeiten erfasst. Der Durchlauf ist linear. | 9 × 120 m bei 10 m/s ergaben 108 s. Jetzt 100 s. Über Stillstand, Uhrfehler, Lücke und Pause beginnt die Suche neu. |
| Kilometerabschnitte | Ein Meter Toleranz markierte einen Rest zu früh als vollständig. Nur numerische Rundungstoleranz bleibt. | 999,5 m werden als Rest ausgewiesen. |
| Steigung und Höhengewinn je Stunde | Der Code akzeptierte 60 % seiner dokumentierten Mindestbasis und koppelte m/h an die Zahl der Steigungsproben. | 30 m mit +3 m ergaben vorher 10 %. Unter 50 m entfällt die Angabe. Ein flacher kurzer Höhenverlauf kann unabhängig davon 0 m/h liefern. |
| Rückläufige Uhr | Ein steigendes Zeitpaar nach einem Rücksprung konnte einen schon beobachteten Zeitraum nochmals zählen. Der Kern trennt die Spur bis zu einer neuen chronologischen Basis. | Synthetische Sekunden 0, 10, 5, 15, 16 bei konstantem Tempo ergaben 21 s Bewegung in 16 s. Danach 11 s Bewegung und 5 s ungeklärt. |
| Zeitverteilung | Ein Diagramm bündelte auch bekannte lange GPS-Lücken unter „Nicht zugeordnet“. Bei Konflikten wurden Anteile optisch gekürzt. | Belegte Lücken über 30 s erscheinen separat. Unauflösbare Zeitbilanzen erhalten einen Hinweis. Ein Test bildet die gemeldeten Zeitbeträge mit synthetischer Pause nach. |
| Tempobezeichnung und Abdeckung | Der frühere Maximalwert beruhte auf Positionspaaren. Die Pro-Ansicht erklärt das Intervallmaximum und ergänzt P90/P99 zum vorhandenen P95. | Eine einzelne synthetische Spitze ergibt 43,2 km/h bei 18 km/h Median. Keine Aussage über die reale Spitze. |
| Standort beim Wetterabruf | Der Dialog kündigte eine ungefähre Position an, die Anfrage übermittelte volle Koordinatengenauigkeit. | Ein lokaler Fetch-Stub prüft zwei Nachkommastellen je Koordinate nach bewusster Auswahl. Die Punkte im lokalen Archiv behalten ihre Genauigkeit. |

**Review und Kompatibilität.** Prüfumfang waren Rechenkern, seine Aufrufer in Detail/Pro/Rückblick, Wetteranfrage, Cache, Releasekennzeichnung, Tests und Dokumentation. Darstellung und Messung nutzen teilweise unterschiedliche Schwellen, insbesondere beim GPX-Export. GPS-Drift ohne verlässliche Gerätegeschwindigkeit und Übergänge zwischen Stillstand und langsamer Fahrt bleiben offen. Keine Änderung der Bewegungs- oder Stoppschwellen aus dem App-Vergleich. Keine Datenmigration. Beim Öffnen alter Touren können sich abgeleitete Kilometerzeiten, Steigungen und Summen bei Uhrfehlern ändern. JSON-v1 bleibt lesbar, importierte IDs kollidieren nicht mit vorhandenen Fahrten.

**Prüfstand.** Deterministische Kern- und Vertragstests, Anwendungs-Smoke-Test, Wochen-, Wrapped- und Cache-/Versionskonsistenztests. Der statische Web-Release benötigt keinen Compiler. Zusätzlich wurde die aus den Shell-Assets bereitgestellte PWA in Chromium bei 390 × 844 Pixeln geprüft. Die Kilometerberechnung stimmte außerdem bei 1.000 deterministisch erzeugten Strecken mit einer unabhängigen vollständigen Prüfung aller Fenstergrenzen überein. 20 URLs lagen im Cache. Eine synthetische JSON-v1-Sicherung ließ sich über die Oberfläche importieren und nach Offline-Neustart in der Detailansicht auswerten. Der plattformspezifische Simulator-Build liegt im iOS-Workflow. Das Webpaket ändert keine nativen Quellen. Geräteprüfungen sind offen.

**Übergabe.** Entwicklung auf `dev/core-audit-stability`, Basis `f5337bd`. Der zugehörige Pull Request und der Web-CI-Lauf dokumentieren Reviewstand und Veröffentlichung. Nächstes Paket ist Phase 2 mit einem rückwärtskompatiblen Vertrag für Quellen, Algorithmusversion und überprüfbare lokale Neuberechnung.

### Paketbericht 2 · Web Data Engine

**Ausgangsstand und Änderungen.** Basis war Main auf `cde1358`, mit sechs erfolgreichen Web-Testdateien. `gps-source.js` kapselt unveränderte Beobachtungen und Sensorprojektion. `sensor-core.js` verwendet dieselbe Höhenfusion. `ride-core.js` ordnet Versionen, Eingänge, Entscheidungen, Zeit, Strecke, Qualität und Tempo-/Höhenserien zu. `elevation-core.js` meldet erkannte Höhenspitzen bis zum Ursprungspunkt zurück. `app.js` erfasst GPS, sichert Checkpoints und bietet den lokalen Versionsvergleich an. Pro-Analyse, Wochenstatistik und Wrapped-Worker berücksichtigen dieselbe Versionswahl. Die Wochenansicht beachtet dabei auch manuelle Pausen. Service Worker, statische Shell, CI und Releasehinweise wurden angepasst.

**Belegte Verbesserung.** Vier synthetische 8-m-Intervalle mit kleinem Rückkehrabstand und vom Gerät gemeldetem Stillstand trugen bisher 32 m zur Strecke bei. V2 erkennt diese Intervalle als Drift. Eine 42-m-Gegenprobe mit gerader Bewegung, Richtungswechsel und kurzen langsamen Schritten blieb erhalten. Das verbessert die getestete Fehlerklasse. Verallgemeinerungen auf Geräte ohne verwertbares Geschwindigkeitssignal oder unbekannte Straßengeometrie erfordern reale Fahrten. Ein Kalman-Modell wurde mangels belegten Zusatznutzens nicht eingeführt.

**Prüfungen.** Alle bisherigen Regressionen sowie Tests für Rohwert-/JSON-Erhalt, Duplikate, ungültige Zeiten, Genauigkeit, Sprünge, Lücken, fehlende Höhe, Roh-/Profilspitzen, Versionen, gemischte Altfahrten, wiederholte Berechnung und Übernahme/Rücknahme. Ein Chromium-Test mit echtem IndexedDB, Service Worker und zwei Tabs prüft Import, Offline-Neustart, unveränderte Vorschau, erzwungenen Transaktionsabbruch, Schutz vor veralteter Übernahme und Rücknahme nach erneutem Laden. Ausführbar mit `node --test tests/*.test.js` sowie optional `python tests/offline-recalculation.py` mit lokalem Playwright und Chromium. Die Web-App wird als statische Shell ausgeliefert.

**Performance und Speicher.** In einem lokalen Linux/Node-24-Lauf mit 10.000 synthetischen Fixes, periodisch fehlenden Höhen und fünf vollständigen Auswertungen wurden 180, 179, 66, 167 und 145 ms gemessen. Der serialisierte Test-Ride einschließlich Rohspur und bisheriger Punkte belegte 4.232.266 Byte. Das ist die JSON-Größe, kein Messwert für IndexedDB, RAM, Akku oder Endgeräte. Live-Checkpoints enthalten weiterhin den ganzen Ride. Auf langen Fahrten sind Speicherbedarf und Schreibaufwand deshalb ausdrücklich Teil der praktischen Abnahme.

**Nutzerdaten und offene Evidenz.** Es gibt keine Datenbankmigration und keinen neuen Netzwerkdienst. Vorschau, Vergleich, Übernahme, Rücknahme und Qualitätsbewertung laufen lokal. Die ältere Berechnung bleibt auswählbar über die Rücknahme einer Übernahme. Aufzeichnungen vor der Rohdatenerweiterung behalten ihren begrenzten Informationsgehalt. Die konkrete Vergleichsfahrt mit 3.973 Positionen und 2.971 Höhenpunkten lag weiterhin nicht vor. Ursachen für 530 m Distanzdifferenz und 43,9 km/h Höchstwert bleiben offen. Zehn Minuten Pause erklären die Zeitdifferenz rechnerisch. Die Aura-Zahlen wurden nicht zur Filterkalibrierung verwendet.

**Veröffentlichung und nächster Schritt.** Entwicklungsbranch `dev/data-engine-v2`, getrennte Änderungen für Engine, PWA und Dokumentation. PR und Main-CI protokollieren den veröffentlichten Stand. Die native Swift-Auswertung bleibt ein separater Implementierungsstand. Für Replay, Algorithmuslabor, Explorer, Heatmaps, Analytics und Wrapped stehen versionsbezogene Eingänge und Ergebnisse zur Verfügung. Das nächste Entwicklungspaket ist Phase 3; die praktischen Prüfungen aus Phase 3.5 stehen aus. Community-Freigaben sind weiterhin eine spätere Produktentscheidung.

### Paketbericht 3 · Diagnostics, Algorithmuslabor und Replay

**Ausgangspunkt.** Geprüft wurden Web 0.14.0, der Merge von PR #20 auf `bdf8532` und alle sieben bestehenden Web-Testdateien. Der Auftrag erweitert die technische Untersuchung abgeschlossener Aktivitäten. Die regulären Versionen der GPS-Berechnung und die vorhandene Neuberechnungsvorschau bleiben die Grundlage.

**Umsetzung.** Die Dateien `diagnostics-core.js` und `diagnostics-view.js` trennen Auswertung und Bedienung. Die Karte zeigt Quellspur, gewertete Strecke, akzeptierte und verworfene Punkte, erkannte Stopps, Pausen- und Lückengrenzen, Sprünge sowie ungenaue Positionen. Punktwahl, Karte, Diagramme und zeitbasierte Wiedergabe teilen die Auswahl. Das Labor variiert Version, zulässigen Messabstand und horizontale Ungenauigkeit. Parameterwechsel gelten für die laufende Diagnose. Die Höhen- und Fahrtkerne geben Zwischenwerte und Stoppgrenzen für diesen Versuch aus. App-Einstieg, statische Shell, Releasekennzeichnung, CI und Regressionstests wurden angepasst. Das Paket führt keine neuen Dienste oder Laufzeitabhängigkeiten ein.

**Abnahme.** Fünf neue deterministische Diagnosetests decken Quelle und Projektion, Duplikate, Altbestände, fehlende Höhe, Parameterisolation, Replay über Stand-/Pausen-/Lückenzeiten und drei Exportformate ab. Im Benchmark brauchte die Vorbereitung von 10.000 synthetischen Punkten in einem Linux/Node-24-Lauf 186 ms. 10.000 zeitliche Suchen dauerten zusammen 3 ms. Das sind Messungen des Modells ohne Kartenzeichnung. Im 390 × 844 Pixel großen Chromium-Fenster wurde eine synthetische Fahrt mit 5.000 Rohbeobachtungen nach Offline-Neustart importiert. Punktwahl, Diagrammwechsel, Kartenzoom, Wiedergabe, Parameterversuch und heruntergeladene JSON-, CSV- und GPX-Dateien wurden über die Oberfläche geprüft. Der IndexedDB-Eintrag war anschließend identisch. Die Diagnosesitzung löste keine HTTP(S)-Anfrage aus. Die statische PWA benötigt keinen Compiler. Reproduktion mit `node --test tests/*.test.js` und `python tests/offline-recalculation.py` bei installiertem lokalem Chromium/Playwright.

**Grenzen und Übergabe.** Ein altes Archiv kann frühere, vor der Speicherung verworfene Messungen nicht rekonstruieren. Die Offlinekarte hat keine Straßenkacheln. Reale Fahrten, Safari-/iPhone-/iPad-Bedienung, Hintergrundverhalten und Akkuverbrauch sind die nächste praktische Validierung in **Phase 3.5**. Die private Vergleichsfahrt wurde nicht veröffentlicht und liegt weiterhin nicht als nachprüfbare Rohspur vor. Webentwicklung auf `dev/diagnostics-replay`. Der zugehörige PR und die Main-Prüfungen protokollieren die Veröffentlichung.

**Optionaler Nebenschritt VELOX Lab.** Nach der praktischen Validierung kann ein kleines separates Offline-Werkzeug das dokumentierte Diagnoseschema 1 einlesen und freigegebene oder synthetische Exporte lokal vergleichen. Die Voraussetzungen sind Importvalidierung, Versionsanzeige und ein reproduzierbarer Testexport. Der Stand der Vorbereitung ist im nachfolgenden Paketbericht dokumentiert. Eine eigene Website oder ein öffentlicher Upload sind kein Bestandteil von Phase 3. Die späteren Pakete für Analytics, persönliches Streckennetz, Heatmaps, Wrapped und freiwillige Community-Karten bleiben in der zentralen Roadmap erhalten.

### Paketbericht 3.1 und Vorbereitung 3.5 · Web 0.15.1

**Ausgangsstand und Review.** Geprüft wurde Phase 3 auf Main bei `d79ef64` einschließlich Diagnoseeinstieg und lokaler Sicherung in `app.js`, Quellprojektion in `gps-source.js`, Fahrt- und Höhenkern, Punktinspektor, Karten- und Diagrammwahl, Labor, Replay und Export in `diagnostics-core.js` und `diagnostics-view.js`. Der lokale Export bewahrte die Originalfahrt, gab jedoch nur wenige der bereits berechneten Kennzahlen aus. Stoppgrenzen verwiesen ausschließlich auf projizierte Indizes. Eine unabhängige Auswertung musste die Kontinuität der Strecke selbst rekonstruieren.

**Änderungen und Ursachen.** Revision 2 ergänzt Verweise auf Quellzeilen, gewertete Bewegung je Intervall, Herkunft der Höhenwerte, Ereignisgrenzen und die Kennzahlen des gewählten Rechenversuchs. Steigungsklassen und Intervallqualität verwenden dieselben Funktionen wie die Pro-Analyse. Der Replay-Cursor prüfte eine volle Millisekunde ab Cursorzeit auf Überschneidung. Eine halbe Millisekunde vor Pausenbeginn erschien dadurch bereits „Manuelle Pause“. Die neue Prüfung verwendet den exakten Zeitpunkt. Beim manuellen Auswählen einer zeitlosen Beobachtung blieb zuvor die Zeit des vorherigen Punktes im Anzeigetext stehen. Der Inspektor kennzeichnet die fehlende Sensorzeit.

**Abnahme und Altbestände.** Die JavaScript-Suiten, Schema und synthetische Exportdatei wurden lokal geprüft. Acht gezielte Diagnosetests decken u. a. unveränderte Quellen, gemischte und alte Fahrten, Laborparameter, Ereignisgrenzen und reproduzierbare Exporte ab. Im mobilen Offline-Chromium-Test wurden 5.000 konstruierte Beobachtungen über den normalen Archivweg geladen, Labor und Replay bedient sowie alle drei Dateien heruntergeladen. Die gespeicherte Fahrt war vor und nach der Sitzung identisch, während der Diagnose trat keine HTTP(S)-Anfrage auf. Der eigenständige Leser ermittelt im kleineren veröffentlichten Beispiel 196 m, drei getrennte Linien und drei verworfene Beobachtungen. Die Zeitbilanz schließt bei 115 s. Gespeicherte Touren benötigen keine Migration. Historische Exporte und Altfahrten können Felder oder Rohquellen entbehren. Der Offline-Cache der statischen PWA trägt die Version 50.

**Lieferumfang und Übergabe.** Der Rechenvertrag verlinkt Schema, Beispiel und unabhängigen Lesecode. Phase 3.1 ist damit vorbereitet. Für Phase 3.5 steht der praktische Plan bereit. Die Originalfahrt des Aura-Vergleichs sowie unabhängige Geräte-, Hintergrund- und Akkumessungen fehlen. Als nächstes Paket ist eine protokollierte Messreihe auf iPhone und iPad vorgesehen. Entwicklungsbranch `dev/diagnostics-export-validation`; Pull Request und Main-Checks dokumentieren Prüfung und Veröffentlichung. [Rechenvertrag](ANALYSIS_SPEC.md#diagnose-json-revision-2) · [Validierungsplan](VALIDATION.md)

### Paketbericht 4 · VELOX Analytics für Web 0.16.0

**Ausgangsstand.** Der Audit auf Main bei `f2dcdce` umfasste Data Engine, Rechenvertrag, Diagnoseexport, Replay, Diagramme, Archivansicht und die bestehenden Tests. Im bisherigen Pro-Modul führte jeder Wechsel der Splitlänge zur erneuten Berechnung aller Fahrten. Das Modul las das Archiv außerdem separat ein. Die neue Ansicht übernimmt die berechneten Ergebnisse der bestehenden Archivabfrage. Bei einer Splitänderung verarbeitet sie nur die ausgewählte Fahrt.

**Umsetzung.** `analytics-core.js` berechnet Kalendergruppen und zusätzliche Kennzahlen aus dem versionierten Fahrtkern. Bergabschnitte verwenden die Steigungsregeln in `ride-core.js`. Der Verlauf des kumulierten Aufstiegs nutzt die Hysterese in `elevation-core.js`. `analysis-pro.js`, `analytics-view.js`, `charts.js`, `app.js`, die statische Seite und die bestehende CSS-Schicht stellen Zeitraumübersicht, frei wählbaren Tourenvergleich, Profile, Abschnittswahl und Detailwerte bereit. `diagnostics-core.js` ergänzt das dokumentierte JSON um die berechneten Aktivitätswerte des gewählten Versuchs. Datenablage und Versionswahl bestehender Fahrten bleiben kompatibel. Die neue Web-Shell verwendet Cache 51. Die Quellen stammen aus lokalen Fahrtdaten. Es wurde keine Laufzeitabhängigkeit hinzugefügt.

**Fachliche Abnahme.** Sieben neue Rechentests prüfen unter anderem eine isolierte Tempospitze, Mindestdauer, unterbrochene Messreihen, eine geschlossene Route mit Luftlinie null, beide Bergrichtungen, VAM, Kalendergrenzen, Zeitumstellungen und gewichtete Archivmittel. Die synthetische gleichmäßige Fahrt mit 2,4 km ergibt 200 s/km und praktisch 0 % Streuung der vollständigen Kilometer. Der letzte Wert der Höhengewinnkurve stimmt bei beiden unterstützten Rechenversionen mit dem Höhengewinn des Kerns überein. Bei fehlender Höhenstrecke bleibt der Beitrag unbekannt.

**Oberfläche und Aufwand.** Die Profilkurven erlauben Auswahl per Tastatur oder Zeiger, Zoom und Achsenwechsel. In einer Offline-Chromium-Sitzung wurden einer synthetischen Tour mit 5.000 Beobachtungen alle 13 Diagrammtypen zugeordnet und Kalendergruppen, Tourenvergleich und Kartenmarker bedient. Das Archiv blieb identisch. Die Übersicht wurde bei 390 und 820 Pixel Breite kontrolliert. Ein einzelner Node-Lauf mit 20.000 konstruierten Punkten benötigte 310 ms für die Fahrtberechnung und weitere 81 ms für die zusätzlichen Aktivitätswerte samt Geschwindigkeitsprofil. Diese Zeiten betreffen die Berechnung auf dem Testrechner. Gerätegeschwindigkeit, Hintergrundaufzeichnung und GPS-Genauigkeit bleiben Gegenstand der Feldprüfung.

**Grenzen und Übergabe.** Die Rundfahrterkennung prüft die Nähe der Endpunkte. Das gestützte Tempo und die Höhenmeter je Anstieg sind GPS-basierte Auswertungen. Der Geräteplan aus Phase 3.5 bleibt offen, ebenso die unabhängige Referenz für die Aura-Fahrt. Explorer, einzigartige Wege, Heatmap, Wrapped, optionale Lab-Auswertung und die spätere freiwillige Community-Karte bleiben in der Roadmap. Entwicklungsbranch `dev/phase4-analytics`. Für die Veröffentlichung gelten die Web-CI- und Pages-Ergebnisse des zugehörigen Main-Commits. [Rechenvertrag](ANALYSIS_SPEC.md#phase-4--analytics) · [Praktische Validierung](VALIDATION.md)

### Paketbericht 5 · Explorer für Web 0.17.0

**Ausgangsstand und Umsetzung.** Audit auf Main `9333724` mit erfolgreicher Web-CI und Pages-Veröffentlichung. Die persönliche Karte zeigte Einzelverläufe und GPS-Punktdichte. Wrapped besaß bereits einen jährlichen räumlichen Vergleich. `explorer-core.js` nutzt dessen erdfeste Koordinaten und die akzeptierten Bewegungsintervalle der Data Engine. Neu sind repräsentative Weggeometrie, Besuchsgrenzen, bidirektionaler Vergleich und ein reproduzierbarer, fortschreibbarer Netzstand. `explorer-worker.js` und `explorer-storage.js` verbinden Hintergrundberechnung und Speicherung. `explorer-view.js`, die App-Einstiege, Styles und die Offline-Shell integrieren das Netz in die bestehende Web-App. Die bisherige persönliche Routenkarte bleibt über die optionale Straßenkarte zugänglich. Es wurde keine kostenpflichtige oder zusätzliche externe Laufzeitabhängigkeit eingeführt.

**Geometrieprüfung.** Neun synthetische Regressionstests prüfen Referenzwege, Rückfahrt, Rauschen, benachbarte Wege, Kreuzung, Abzweig, Teilüberdeckung, Schleife, GPS-Lücke, Genauigkeit, Zeitgrenzen, Datumswechselmeridian und Archivoperationen. Bei einer 400-m-Gerade mit sinusförmigem seitlichen Versatz bis 1,3 m ergaben sich 0,000 m falsch neue Weglänge. Der 10 m parallele Weg und die rechtwinklige Kreuzung ergaben je 0,00 m falsch wiederholte Strecke. 235 m Teilüberdeckung wurden mit einer Fehlertoleranz von 0,2 m geprüft. Die synthetische Kalibrierreihe mit gemeldeten 4 m Genauigkeit trennt 2,3 m Versatz (bekannt), 4 m (ungeklärt) und 7 m (separater Weg). Ein schräger Abzweig um etwa 22° wird im Nahbereich ungeklärt behandelt. Bei diesem Abzweig ergab die 28°-Variante 1,35 m falsch bekannte und 9,42 m unklare Strecke. Mit 12° waren es 0,00 m falsch bekannte und 10,77 m unklare Strecke. Baugleiche oder näher beieinanderliegende reale Wege können eine andere Evidenzlage haben.

**Aufwand und Kompatibilität.** Ein lokaler Node-Lauf mit 32.080 konstruierten Punkten, 80 Fahrten und 40 km Soll-Netzlänge benötigte 560 ms für den Aufbau und weitere 26 ms zur Ermittlung der sichtbaren Teilabschnitte. Er enthielt 4.580 Referenzkanten und rund 4,78 Millionen Zeichen als unkomprimiertes JSON. IndexedDB verwendet strukturierte Kopien, die Belegung auf einem bestimmten Gerät kann abweichen. Der Browser zeichnet nach Kartenebene gebündelte Pfade und verwendet sie beim Verschieben und Zoomen erneut. Das lokale Upgrade eines v1-Archivs erhält die Fahrten. Synthetische Browserprüfungen decken Offline-Neustart, Smartphone-/Tablet-Breiten, Ebenen, Zeitleiste, Auswahl und Diagramme, doppelte Importe, Neuberechnung und tabübergreifendes Löschen ab.

**Übergabe.** Web-Shell 52, Entwicklungsbranch `dev/explorer-network`. Der PR und die Main-Prüfungen protokollieren die Veröffentlichung. Der nächste unabhängige Qualitätsnachweis sind freiwillige Geräte- und Referenzwegtests nach Phase 3.5. Monats-/Jahres-Wrapped, Community und das optionale lokale Lab bleiben in der Roadmap. [Explorer-Rechenvertrag](ANALYSIS_SPEC.md#phase-5--persönliches-streckennetz) · [Validierungsplan](VALIDATION.md)

### Paketbericht 5.1 · Explorer Precision & Validation, Web 0.17.1

Ausgangspunkt war der über PR #24 veröffentlichte Main-Stand `848b144` mit erfolgreicher Web-CI und Pages-Bereitstellung. Geprüft wurden Geometrie, Worker, IndexedDB und Kartenansicht des Explorers sowie die Übergänge zu Recorder, Sicherungsimport, Data Engine, Analytics und Diagnostics. Die Korrekturen betreffen den Explorer-Rechenkern. Die Sicherung und die gespeicherten Fahrtquellen behalten ihr Format. Bei der ersten Nutzung ersetzt Netzversion 2 die abgeleiteten Daten. Die Offline-Shell trägt Version 53.

| Synthetische Messaufgabe | Web 0.17.0 | Web 0.17.1 |
|---|---:|---:|
| Dieselbe 9.430-m-Strecke mit seitlicher GPS-Streuung wiederholen, fälschlich zusätzlich verankert | 3.466,31 m | 0,00 m |
| Dabei sicher als wiederholt / ungeklärt gewertete Fahrmeter | 2.369,74 / 3.591,84 m | 2.437,01 / 6.990,89 m |
| 400 m langer separater Parallelweg mit 10 m Abstand und rechtwinklige Kreuzung, falsch zusammengeführt | je 0,00 m | je 0,00 m |
| Kurze Kehrtwende auf einer Geraden, wiederholte Meter bei 10 m Soll | 0,00 m | 10,00 m |
| Alte und neue Importkopie derselben Zeit-/Positionsfolge, Anzahl Befahrungen | 2 | 1 |
| Entdeckungszeit bei 8 m, gemessener Zeitpunkt 2,00 s nach Beginn | 4,67 s | 2,00 s |
| Schräger Austritt aus der seitlichen Toleranz, Soll 3,37 m innerhalb | 0,76 m | 3,37 m |

Die frühere Vereinfachung verlor Rückwärtsbewegungen innerhalb einer Sehne und verteilte die Zeit gleichmäßig über Tempowechsel. Der Vergleich prüfte eine Querabweichung am Ende der jeweiligen Überdeckung für das ganze Stück. Die neue Berechnung erhält Umkehrpunkte und zeitliche Stützstellen und schneidet Geometrien an den Toleranzgrenzen. Ein größerer plausibler Positionsfehler erweitert die Zone ungeklärter Zuordnung. Optionale Sensorfelder flossen bisher auch in die Identität einer Aufnahme ein. Getrennte Schlüssel für Identität und Berechnung halten Kopien und nachträgliche Änderungen auseinander.

Die 15 Explorer-Tests decken auch Gegenrichtungen, Schleifen, Teilüberdeckung, fehlende Genauigkeit, Stillstand, Lücken, frühere Importe, Löschung und Neuaufbau ab. Auf der verrauschten Wiederholung stimmen die gewerteten 9.427,90 m in Explorer, Analytics, Data Engine und Diagnostics überein. Das Verhältnis von ungeklärten zu gewerteten Metern ist hier rund 74 %. Bei realen Wegen können nahe parallele Fahrbahnen und systematische Versätze weiterhin mehrdeutig sein. Angaben zur privaten v1-Sicherung und die offene Feldprüfung stehen im [Validierungsplan](VALIDATION.md).

Bei 80 Fahrten mit 32.080 Messpunkten, 40 km einzigartigem Netz und 160 km Fahrstrecke blieben 4.580 Referenzkanten und 5.075.172 JSON-Zeichen erhalten. Drei abwechselnde Läufe je Fassung unter Linux und Node 24 ergaben im Median 462 → 513 ms Aufbau, 20 → 21 ms Abschnittsbildung und 100,9 → 113,3 MiB maximalen residenten Speicher des gesamten Testprozesses. Diese Speichermessung umfasst Node und Testdaten. Die höhere Rechenzeit und der zusätzliche Speicherbedarf gehören zu den Kosten der genaueren Auswertung.

In lokalem Chromium blieben beim Wechsel eines v1-Archivs und beim Ersatz eines veralteten Netzstands die archivierten Touren identisch. Der Offline-Test umfasst sieben Kartenebenen, Zeitfilter, Auswahl, Diagramme, doppelte Importe, Änderungen aus einem zweiten Tab und das Löschen des letzten Datensatzes. Auf der Heatmap mit 32.080 Messpunkten vergingen vom Zoombefehl bis zum nächsten Animationsframe über zwölf Wechsel im Median 16,7 ms bei 390 Pixeln Breite und 16,9 ms bei 820 Pixeln (Maxima 34,2 und 19,9 ms). Das misst die Browserreaktion im Testsystem. Displayausgabe, Akkuverbrauch und Verhalten auf echter Mobilhardware bleiben offen.

Die zehn JavaScript-Testdateien, die Syntaxprüfung, das Diagnoseschema und die Browserregression für lokale Neuberechnung, Rollback, Analyse und Diagnose wurden geprüft. CI, Build und Bereitstellung sind am Merge-Commit im zugehörigen Pull Request nachvollziehbar. Nächstes Prüfpaket sind freiwillige Referenzfahrten und Gerätevalidierung. Die Roadmap führt Wrapped, Community und die spätere Neugestaltung als getrennte Phasen.

### Paketbericht 6 · Wrapped Live und Annual, Web 0.18.0

**Ausgangsstand.** Phase 5.1 auf Main bei `e957241` stellte das persönliche Wegenetz bereit. Die frühere Jahresansicht verwendete noch einen eigenen räumlichen Vergleich. Beide neuen Rückblicke übernehmen jetzt die Zuordnungen aus Explorer 2 und die Fahrtkennzahlen aus Data Engine und Analytics. Die Archivstatistik erkennt identische Importkopien mit derselben Auswahlregel wie der Explorer. Die Startseite und Mehr führen zu Wrapped. Bestehende Tourdetails, persönliche Rekorde, Jahresgrafik und optionale Straßenansicht bleiben zugänglich.

**Abnahme.** Alle elf JavaScript-Testdateien, die Syntaxprüfung, das Diagnoseschema und die lokalen Browserprüfungen für Wrapped, Explorer und Neuberechnung wurden ausgeführt. Die Kalendertests liefen unter Europe/Berlin und America/New_York. Bei synthetischen 80 Touren mit 32.080 Messpunkten stimmten 160 km Fahrstrecke, 40 km einzigartige Wege und 120 km Wiederholungen mit den Referenzwerten überein. Ein lokaler Lauf unter Node 24 benötigte 725 ms für die Datenaufbereitung einschließlich kaltem Netzaufbau und 17 ms für den Jahresbericht. Das serialisierte Berichtsdokument umfasste rund 0,93 MB. Andere Geräte, Aufnahmegeometrien und Archive können deutlich andere Werte ergeben.

**Bedienung und Datenschutz.** Im Offline-Chromium-Test wurden die Ansichten bei 390, 820 und 1.280 Pixeln Breite, Tastaturnavigation, Abspielen, Pause, Kapitelwahl, reduzierte Bewegung und beide PNG-Downloads geprüft. Die Kontrolle umfasste den tatsächlich gezeichneten Exporttext, die PNG-Metadaten und ausgehende Netzanforderungen. Import, erneutes Öffnen, explizite Neuberechnung und Löschung wurden über die normale Oberfläche geprüft. Die gespeicherten Testtouren blieben durch Auswertung und Export unverändert. Browser-Speicher kann vom System freigegeben werden. Für die Wiederherstellung dienen die vorhandenen lokalen Fahrten-Backups.

**Übergabe.** Web-Shell 54. Reale Safari-, iPhone- und iPad-Tests, Bedienung mit assistiven Technologien auf Geräten und die Feldvalidierung der Explorer-Zuordnungen stehen aus. Community und die Neuordnung der Hauptnavigation bleiben eigene Roadmap-Phasen. Der Pull Request und die Main-Läufe dokumentieren Review, Build und Bereitstellung. [Rechenvertrag](ANALYSIS_SPEC.md#phase-6--wrapped-live-und-annual)

## Paketbericht 8 · Web 0.19.0

**Ausgangslage und Bedienwege.** Grundlage war Web 0.18.0 auf Main bei `0a8960d`. Home führt zur Archivübersicht, zu Analytics und Wrapped Live/Annual. Touren bündelt Archiv, Detail, Vergleich und Replay. Der blaue runde Einstieg Tracken öffnet den Aufnahmestatus. Pause und Beenden stehen vor den Detailwerten und der Karte. Explorer enthält das persönliche Netz, die Heatmap und die optionale Straßenkarte. Unter Mehr sind Darstellung, Datenschutz, Sicherung, Import, Datenverwaltung, Hilfe und die tourbezogenen Diagnose- und Laborwerkzeuge erreichbar.

| Befund im Ausgangsstand | Änderung und Prüfung |
|---|---|
| Home summierte auch Importkopien, laufende Touren und fehlende Höhenwerte als Null. | Der gemeinsame Archivbestand und die Aggregation von Analytics liefern Tourenzahl, Distanz, Bewegungszeit und Aufstieg. Zwei Kopien derselben Testfahrt ergeben eine gewertete Tour. Ohne Höhendeckung erscheint „–“. |
| Ein weiteres Fenster konnte eine laufende Fahrt als unterbrochen wiederherstellen. Der Löschdialog berücksichtigte nur die Aufnahme im eigenen Fenster. | Ein Web Lock schützt Start und Wiederherstellung. Eine Schreibtransaktion prüft den gespeicherten Fahrtstatus vor dem Löschen. Im Zwei-Fenster-Test blieb die Fahrt nach beiden Versuchen erhalten. |
| Der Sicherungsexport nutzte dieselbe sportartspezifisch gefilterte Liste wie die Fahrradansicht. | Die Sicherung liest den gesamten Aktivitätsspeicher. Die Liste im Fahrradarchiv behält ihren Filter. Importkopien bleiben einzeln erhalten. |
| Die PWA war auf Hochformat festgelegt. Eine unvollständig geladene Shell konnte die vorherige ersetzen. | Freie Ausrichtung, seitliche Sicherheitsabstände und zwei appweite Farbmodi. Der Worker installiert alle erforderlichen Assets zusammen. In einem Updateversuch mit absichtlich fehlender Datei startete die bisherige Version weiterhin offline. Ein vollständiges Update wartete auf das Schließen des offenen Fensters. |

**Technische Prüfung.** Untersucht wurden Aufnahme und IndexedDB in `app.js`, Datenquellen und Rechenkerne, Analytics-, Diagnostics-, Explorer- und Wrapped-Ansichten samt Workern, die UI- und Diagrammdateien, Manifest, Service Worker, Sicherungsformate, CI und bestehende Dokumentation. Geändert wurden vor allem Navigation, Darstellung, Archivzugriff und Aufnahmeabschluss. Die aktive Berechnungsversion jeder Tour, die DB-Version und die Rohmessungen bleiben erhalten. Die Versionsnummer des Webpakets steigt von 0.18.0 auf 0.19.0. Es gibt keine zusätzliche Laufzeitbibliothek. Die Lucide-Pfade werden lokal mitgeliefert.

**Regression und Performance.** Alle elf JavaScript-Testdateien, die Syntaxprüfung, das Diagnoseschema und die Wrapped-Kalenderprüfungen in Berlin und New York gehören zur Abnahme. Die Chromium-Prüfungen verwenden lokale synthetische Fahrten. Abgedeckt sind Aufnahme, manuelle Pause, Wiederaufnahme, Offline-Neustart, Sicherung, Import, Migration, Neuberechnung und Rücknahme, Replay, Diagrammauswahl, sieben Explorer-Ebenen, Wrapped Annual und beide privaten PNG-Formate. Die Navigationsprüfung umfasst 320 × 640, 390 × 844, 844 × 390, 820 × 1180 und 1280 × 800 CSS-Pixel in beiden Farbmodi. Tastaturfokus, aktiver Bereich und Seitenbreite werden per Browser geprüft. Die separate Updateprüfung simuliert eine fehlgeschlagene und eine vollständige Installation.

Das Archiv zeichnet zunächst bis zu 40 Tourenkarten und lädt auf Wunsch je 40 weitere. Tourendetails lesen den einzelnen Datensatz über seinen Schlüssel. Bei der Heatmap mit 32.080 synthetischen Positionen lagen die Mediane vom Zoom bis zum nächsten Bild in einem lokalen Chromium-Lauf bei 16,6 ms auf 390 px und 16,4 ms auf 820 px Breite. Die gemessenen Maxima waren 20,3 bzw. 17,4 ms. Die Diagnoseprüfung verwendete 5.000 Punkte. Speicherverbrauch und Akkulaufzeit auf iOS wurden nicht gemessen. Die Gesamtauswertung liest weiterhin das lokale Archiv.

**Freigabe und verbleibende Risiken.** Entwicklungsbranch `dev/phase8-refinement`, Offline-Shell 55. CI- und Pages-Läufe gehören zum veröffentlichten Commit. Die automatische Prüfung kann die tatsächliche GPS-Qualität, Unterbrechungen durch iOS, VoiceOver und den Energieverbrauch auf einer Testfahrt nicht nachweisen. Ohne Web Locks eine Aufzeichnung nur in einem VELOX-Fenster öffnen. Ein harter Prozessabbruch kann Beobachtungen seit dem letzten bestätigten Checkpoint kosten. Der nächste Nachweis ist eine Vergleichsfahrt im Vordergrund mit Sicherung vor und nach dem Test. Phase 7 ist verschoben. [Rechenvertrag](ANALYSIS_SPEC.md#phase-8--gemeinsame-anzeige-in-web-0190) · [Geräte- und Messplan](VALIDATION.md)

## Paketbericht · Adaptive Sensorfusion, Web 0.19.2

Ausgangsstand ist der veröffentlichte Patch 0.19.1 mit web-2.1. Die zentrale Data Engine nutzt weiterhin die vorhandenen Regeln für Intervallqualität, Richtungs- und Tempokonsistenz, Rückkehrmuster und Höhenhysterese. Drei gezielte Ergänzungen betreffen ungenaue Rückkehrbewegungen ohne Tempomessung, widersprüchliche vertikale Bewegung und einen isolierten Tempoaussetzer. Die Änderung benötigt weder eine Datenmigration noch eine zusätzliche Bibliothek.

| Synthetischer Fall | Web 0.19.0 | Web 0.19.1 | Web 0.19.2 |
|---|---:|---:|---:|
| Stillstand mit pendelnder Ortung, Tempo fehlt · gewertete Distanz | 32 m | 24 m | 0 m, vier Intervalle ungeklärt |
| Vertikale Bewegung mit 6 m kumulierter horizontaler Versetzung · gewertete Distanz | 6 m | 6 m | 0 m, vier Intervalle ungeklärt |
| Gleichmäßige Fahrt mit einer falschen Tempo-Nullmeldung · Distanz / Bewegungszeit | 15 m / 3 s | 15 m / 3 s | 20 m / 4 s |
| Echte 16-m-Kehrtwende bei gleicher Mehrdeutigkeit · gewertete Distanz | 16 m | 8 m | 0 m |
| 600-m-Strecke mit 30 m Soll-Aufstieg und -Abstieg · gefilterter Gewinn / Verlust | 24,94 / 24,69 m | 24,94 / 24,69 m | 24,94 / 24,69 m |

Eine 24-m-Route mit rechtwinkligen Kurven und eine 32-m-Gerade ohne Gerätetempo bleiben vollständig erhalten. In der vorhandenen synthetischen 3.973-Punkte-Prüfung liefern web-2.1 und web-2.2 jeweils 9.427,90 m und 3.769 s Bewegung. Ein eigener Abgleich prüft die gewertete Strecke zwischen Data Engine, Analytics, Explorer und beiden Wrapped-Rückblicken. Die Fehlerszenarien verwenden ausschließlich künstliche Beobachtungen. Die reale Fahrt vom 24.11. liegt nicht zur Wiederauswertung vor. Die gemeldeten 43,86 und 24,44 km/h dienen als Vergleichshinweise. Die Klassifikation verwendet weder den Zeitpunkt der gemeldeten Spitze noch deren Betrag als Filtergrenze.

**Freigabeprüfung.** Alle elf JavaScript-Testdateien, die Syntaxprüfung, das Diagnose-Exportschema und die Wrapped-Zeitzonenprüfungen in Berlin und New York waren erfolgreich. Fünf lokale Chromium-Prüfungen deckten Offline-Aufzeichnung, Wiederherstellung, JSON-Sicherung, Neuberechnung und Rücknahme, Explorer, Wrapped sowie ein unterbrochenes App-Update ab. Ein physischer iPhone-Test mit GPS-Empfang steht aus.

**Grenzen.** Eine echte kurze Rückfahrt ohne Tempodaten kann dieselben Beobachtungen liefern wie GPS-Drift. Die Tabelle zeigt den daraus entstehenden Distanzverlust. Der Höhenfilter dämpft auch reale Gipfel und Profilenden. Eine zuverlässige Aussage zur Genauigkeit auf der realen Fahrt erfordert die Originalzeitreihe und eine unabhängige Referenz. [Rechenvertrag](ANALYSIS_SPEC.md#web-0192--adaptive-sensorfusion-web-22)

## Paketbericht · Adaptive Web-Auswertung 0.19.3

Ausgangspunkt war Main bei `d1da12c` mit web-2.2. Die Änderung erweitert die gemeinsame Intervallprüfung und den bestehenden Höhenmedian. Distanz bleibt die Summe angenommener Positionsintervalle. Die Auswertung aller drei Produktbereiche stammt aus derselben Engine. Die Versionsangabe im vorhandenen Auswahlfeld und das Diagnose-Exportschema kennen auch web-2.3.

| Synthetische Fahrt oder Gegenprobe | Web 0.19.2 | Web 0.19.3 |
|---|---:|---:|
| 20 m Sollstrecke, ein widersprüchlicher GPS-Sprung von 25 m hin und zurück | 70 m, Spitze 90 km/h | 20 m, Spitze 18 km/h, 2 s ungeklärt |
| Gleiche Geometrie, Kehrtwende durch Gerätetempo gestützt | 70 m, 90 km/h | 70 m, 90 km/h |
| Gleiche Geometrie, am Wendepunkt fehlt das Tempo | 70 m, 90 km/h | 70 m, 90 km/h |
| Synthetisches 3.973-Punkte-Archiv mit Stillstand und Empfangslücke | 9.427,90 m, 3.769 s Bewegung | 9.427,90 m, 3.769 s Bewegung |
| 300 m Fahrt, kurzer Hügel mit je 12 m Auf- und Abstieg | je 5,29 m | je 6,15 m |
| Derselbe Hügel mit zusätzlichem Höhenrauschen | je 5,39 m | je 6,34 m |
| Flache Strecke mit wechselndem Höhenrauschen | 0 m Auf- und Abstieg | 0 m Auf- und Abstieg |
| Derselbe Hügel mit 18 m Höhengenauigkeit | je 0 m | je 0 m |

Die Tests in `tests/data-engine.test.js` erzeugen die Messungen lokal. Pausen, Sensorlücken, schnelle reale Bewegungen, Kurven und unveränderte Rohdaten sind abgedeckt. Bei einem verworfenen Rücksprung mit 1 m verbleibender Ortsänderung fehlen dieser Meter und seine Bewegungszeit in der Auswertung. Eine echte Kehrtwende mit drei fälschlich langsamen Meldungen kann wie der künstliche Sprung aussehen. Das Höhenprofil unterschätzt weiterhin den kurzen Gipfel. Räumlich zusammenhängende GPS-Höhenfehler können wie Gelände aussehen.

**Filtervergleich.** Auf einem exakten 5-m-Distanzraster mit flachem Sollprofil und einem künstlichen Höhenfehler von `3 m × sin(i/9)` für Messindex `i` ergab das bisherige Verfahren 0 m Aufstieg und 4,63 m Abstieg. Ein überall auf ±25 m verkleinerter Median erzeugte 2,78 / 4,97 m. Eine pauschal auf 1,5 m gesenkte Hysterese ergab 1,74 / 4,63 m. Die gewählte adaptive Variante ergab 0 / 4,63 m. Beim 12-m-Hügel auf demselben exakten Raster stieg die erfasste Höhe von 5,25 auf 6,15 m. Die leicht abweichenden Werte der Tabelle entstehen auf den aus Koordinaten berechneten Distanzen an den Fenstergrenzen.

**Referenzwerte aus dem Fahrtenbericht.** Für den 24.11. liegen 3.973 Punkte, 9,18 km VELOX gegenüber 8,65 km Aura (+0,53 km), 43,86 km/h GPS-Rohspitze, 24,44 km/h Gerätetempo und 24,4 km/h Aura sowie 118 m Aura-Aufstieg vor. Die früher berichteten Aufzeichnungsdauern unterscheiden sich um 9:08 Minuten. Für den 12.12. liegen 5.155 Punkte, 23,16 km VELOX gegenüber 23,08 km Aura (+0,08 km), 23,557 km GPS-Rohstrecke, 82,42 km/h GPS-Rohspitze, 40,24 km/h Gerätetempo, 40,2 km/h Aura sowie 230 / 231 m Aura-Auf-/Abstieg vor. Laut Bericht fehlte am 12.12. das Barometer. Bereits die bisherige VELOX-Distanz liegt 397 m unter der GPS-Rohstrecke dieser Fahrt. Für beide Fahrten fehlten lokal die Originalzeitreihen. Eine Neuberechnung, punktgenaue Ursachen und eine Aussage zur Höhenabdeckung dieser Fahrten sind daher offen. Die Vergleichswerte gehen nicht als Parameter in die Auswertung ein. [Rechenvertrag](ANALYSIS_SPEC.md#web-0193--positionssprünge-und-kurze-anstiege-web-23)

**Abnahme.** Alle elf JavaScript-Testdateien, die Syntaxprüfung, das Diagnose-Exportschema und die Wrapped-Prüfung in den Zeitzonen Berlin und New York waren erfolgreich. Für jede der vier früheren Rechenversionen wurde die vollständige Ausgabe auf einer synthetischen 501-Punkte-Fahrt mit dem veröffentlichten Quellstand verglichen. Alle vier Ausgaben waren identisch. Die neuen Konsistenztests prüfen auch die gewertete Distanz der Sprungfahrt in Analytics, Explorer und Wrapped Live/Annual.

## Paketbericht · Interaktive Tourenanalyse 0.20.0

In den Tourendetails lassen sich Geschwindigkeit, Höhe, Steigung und GPS-Qualität mit derselben Zeit- oder Distanzachse untersuchen. Für Tempo stehen außerdem Geräte- und Positionsmessung zur Wahl, für Höhe die gespeicherte Quellmessung. Wiederholte Gesten laden Detailwerte aus der vollständigen Messreihe. Die Miniatur und der zugängliche Pan-Regler verschieben das Sichtfenster. Weitere Bedienelemente erlauben Entkopplung, Vollbild, Abschnittsauswahl, Ereignissprünge, zeitbasiertes Replay und farbige Kartenabschnitte. Das Archiv bietet Kalendernavigation einschließlich eigener Intervalle und Profile zweier Touren mit gemeinsamer Skalierung.

**Architektur.** Der vorhandene SVG-Renderer in `charts.js` reduziert pro zusammenhängendem Block unter Erhalt der Extremwerte. `chart-window.js` verwaltet Pointer-Capture, Anker und begrenzte Fenster. `interactive-analysis.js` verbindet die Darstellung mit dem vorhandenen Tourdetail, der Diagnose-Zeitachse und dem lokalen Kartenmarker. Das Segmentmodell in `analytics-core.js` liest aus der aktiven Tourberechnung. Bei Altberechnungen erhält der Inspektor dieselben gespeicherten Punkte wie die Engine. Die Produktauswertung öffnet keinen Laborversuch. Die Archiv- und Exportformate sowie die Erfassungsalgorithmen behalten ihre Version.

**Explorer.** Der vorhandene historische Regler filtert Befahrungen und ungeklärte Wege nach gewähltem Tourstichtag. Die bestehenden Tests vergleichen Neuaufbau, Import, Löschung und Zeitfilter. Der Stichtag bezeichnet die Auswahl aus dem heute gespeicherten Archiv. Die Rekonstruktion einer inzwischen gelöschten Tour würde eine zusätzliche Archivhistorie erfordern.

**Übertragung auf Native N4–N6.** N4 kann die Trennung von Messreihe, Achsenprojektion und begrenztem Gestenfenster einschließlich Mittelpunkt-Tests übernehmen. Für N5 eignen sich der zeitbasierte Cursor, die expliziten Datenlücken und die abschnittsweise Zurechnung zentral bewerteter Intervalle. Für N6 lassen sich wiederholbare Replay-Ereignisse und gemeinsame Vergleichsachsen anhand derselben synthetischen Testfälle abnehmen. Die Zuordnung ist ein Vorschlag für die Planung. [Rechenvertrag](ANALYSIS_SPEC.md#interaktive-tourenprofile--web-0200)

**Abnahme und Grenzen.** Die automatisierten Tests prüfen den Zoomanker, erhaltene Spitzen und Unterbrechungen, Teilintervalle mit Zeit- und Distanzgrenzen, Legacy-Pausen und Quellzuordnung. Chromium prüft echte Zwei-Finger-Eingabe im Browserprotokoll, unabhängige und gekoppelte Fenster, die verschiebbare Übersicht, vertikales Seitenscrollen, Replay, Kartenmarkierung und den Offline-Neustart. Zusätzlich laufen die bisherigen Browserprüfungen für Navigation, Recovery, Updates, Neuberechnung, Explorer und Wrapped. Linux-WebKit prüft Touch-Schaltflächen, Tastatur, Abschnitte und Layouts von 414 bis 1280 Pixeln in beiden Farbschemata.

Auf Linux-x86-64 mit Chromium 156, einer synthetischen Tour mit 10.000 Messpunkten und drei sichtbaren Profilen benötigte die SVG-Erzeugung bei 24 Zoomschritten im Median 3,9 ms und beim 95. Perzentil 24,8 ms. Vom Mausradereignis bis zum aktualisierten Animationsframe waren es 16,5 bzw. 31,1 ms. Der JS-Heap belegte bei der Stichprobe 48,7 MiB, der größte Rendererprozess 269,3 MiB RSS einschließlich Browseranteilen. Diese Stichproben messen weder Spitzenverbrauch noch die Zeit bis zur physischen Displayausgabe. Die Archivregression umfasst zusätzlich 32.080 synthetische Fixes. Lokale Originalfahrten standen nicht zur Verfügung. Geräteprüfungen mit Safari auf iPhone XR und iPad bleiben offen.

## Paketbericht · Zoomdarstellung 0.20.1

Die Zeit- oder Distanzgrenzen stehen neben der Zoomstufe. Direkt unter dem Hauptdiagramm zeigt die farbige Miniatur das vollständige Profil. Ihr verschiebbarer Rahmen entspricht dem sichtbaren Abschnitt. Die Tastatur verschiebt dasselbe Fenster über einen benannten Regler. Farbige Legenden kennzeichnen vorhandene GPS-Lücken, Pausen, ungeklärte Intervalle und eine aktive Auswahl. In den separaten Tourendetails bleibt die vorhandene Farbskala für Geschwindigkeit und Gelände beim Zoomen sichtbar.

Die Chromium-Prüfung mit 10.000 synthetischen Messpunkten vergleicht die Profilfarben und prüft beim Zwei-Finger-Zoom, ob angezeigte Grenzen und zugänglicher Regler übereinstimmen. Bei drei sichtbaren Profilen lag die Zeit vom Zoomereignis bis zum aktualisierten Animationsframe lokal im Median bei 17,2 ms und beim 95. Perzentil bei 30,8 ms. Linux-WebKit prüft den mobilen Bedienablauf. Ein Praxistest auf physischen Apple-Geräten steht aus. [Rechenvertrag](ANALYSIS_SPEC.md#interaktive-tourenprofile--web-0200)
