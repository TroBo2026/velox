
# RIDE BY VELOX
**YOUR RIDE. YOUR WORLD.**

[![Web Check](https://github.com/TroBo2026/Velox/actions/workflows/ci.yml/badge.svg)](https://github.com/TroBo2026/Velox/actions/workflows/ci.yml)
[![iOS Build](https://github.com/TroBo2026/Velox/actions/workflows/ios-build.yml/badge.svg)](https://github.com/TroBo2026/Velox/actions/workflows/ios-build.yml)

VELOX ist ein local-first Fahrrad-Tracker. Die Produktvision steht in [`docs/PRODUCT_VISION.md`](docs/PRODUCT_VISION.md). Dieses Repository enthält einen testbaren **Web-App-Prototyp (PWA) für iPhone und iPad** sowie ein vorbereitetes **natives SwiftUI-Projekt** (`ios/`).

**Inhalt:** [Aktueller Stand](#aktueller-stand--version-0201) · [Datenschutz](#datenschutz-und-datenspeicherung) · [Sensoren](#sensoren-und-messgenauigkeit) · [Grenzen](#grenzen-des-web-prototyps) · [Dateien](#dateien) · [Bereitstellung](#kostenlos-testen-und-bereitstellen) · [Entwicklung und Tests](#entwicklung-und-tests) · [Erster iPhone-Test](#erster-test-am-iphone-xr-webpwa) · [Kennzahlen](#wrapped-und-abgeleitete-kennzahlen) · [Native iOS App](#native-ios-app) · [Roadmap](#geplante-entwicklung) · [Versionsverlauf](#versionsverlauf)

---

## Aktueller Stand – Version 0.20.1

In **Touren → Tour öffnen → Aktivitätsanalyse** lassen sich Tempo, Gelände und GPS-Qualität gemeinsam untersuchen. Zwei Finger zoomen um den Berührungsmittelpunkt. Unter „Abschnitt analysieren“ gelten Meter oder Sekunden ab Tourstart. Die Messquellen und ihre Reihenfolge lassen sich lokal merken.

Der Diagnoseexport einer einzelnen Tour enthält die gespeicherte Quelle und den ausgewählten Rechenversuch. Das Beispiel ist vollständig synthetisch. [Rechenvertrag und lokales Lesen](docs/ANALYSIS_SPEC.md#diagnose-json-revision-2) · [JSON-Schema](docs/diagnostics-export.schema.json) · [Beispieldatei](tests/fixtures/diagnostics-synthetic.json) · [Geräte- und Messplan](docs/VALIDATION.md)

### Explorer

Der Hauptbereich **Explorer** öffnet das persönliche Streckennetz und die lokale Offline-Auswertung. Eine zeitlich und räumlich überlappende Importkopie derselben Beobachtungen zählt einmal. Die Karte zeigt die Entwicklung der erkannten Wege, Befahrungen und mehrdeutigen Abschnitte. [Rechenvertrag und Grenzen](docs/ANALYSIS_SPEC.md#phase-5--persönliches-streckennetz)

### Aufzeichnung
- GPS-Aufzeichnung mit Pause, Fortsetzen und Tourabschluss; Start auf der Startseite oder direkt auf der Track-Seite. Eine laufende Tour kann nicht versehentlich ein zweites Mal gestartet werden.
- Der Bildschirm bleibt während der Aufzeichnung an, sofern iOS die Screen-Wake-Lock-API bereitstellt (wird bei Pause und Ende wieder freigegeben).
- Offline-Aufzeichnung: GPS-Punkte werden fortlaufend lokal in IndexedDB gespeichert. Ohne Verbindung zeigt VELOX eine schematische Offline-Strecke; nach Wiederverbindung können Kartendaten nachgeladen werden.
- Unterbrochene Touren (App beendet, Seite neu geladen) werden beim nächsten Start pausiert wiederhergestellt.
- Live-Daten: Distanz, Geschwindigkeit, sekundengenau an der Systemuhr ausgerichtete Fahrzeit, Aufstieg, Durchschnittstempo, aktuelle GPS-Höhe und Steigung, Fahrzeitanteil und Höhen-Datenqualität. Die aufwendige Auswertung läuft höchstens alle 2 s und nicht bei jedem Sekundentick, die Kartenlinie höchstens alle 2,5 s.
- Sensorstatus in der Live-Ansicht: GPS-Höhe, Barometerverfügbarkeit und tatsächlich verwendete Höhenquelle.

### Auswertung

Unter **Home → Analytics** lassen sich Zeiträume und Kalendergruppen wählen. Ein Balken zeigt die Einzelwerte des Zeitraums, der Tourenvergleich öffnet die gewünschte Aktivität. Im Tourdetail verbindet die Aktivitätsanalyse Messkurven, Zeit-/Distanzachse und Karte. Die erweiterten Kennzahlen erklären unter anderem gestütztes Tempo, Kilometerstreuung und VAM. [Rechenvertrag für Analytics](docs/ANALYSIS_SPEC.md#phase-4--analytics)
- Tourenanalyse: Distanz, Fahrzeit, Standzeit, Durchschnitts- und Maximaltempo, Auf- und Abstieg, höchster/tiefster Punkt, durchschnittliche und steilste Steigung, steilste Abfahrt.
- Nach dem Speichern öffnet sich die Tour mit Strecke, Fahrtdauer von Start bis Ende (einschließlich Pausen) und Ø-Tempo während der Bewegung. Ein Tipp ins Tempoprofil markiert den zugehörigen GPS-Punkt auf der Online- oder Offline-Karte.
- Geglättetes Geschwindigkeitsprofil, Höhenprofil und Steigungsprofil in jeder Tour-Detailansicht; GPS-Lücken werden nicht überbrückt.
- Erweiterte Tourendetails: Steigungsverteilung, Zeit in Geschwindigkeitszonen, längster Anstieg, Höhengewinn je Bewegungsstunde, Median-Tempo, maximale Entfernung vom Start, Strecken-Geradlinigkeit sowie GPS-erkannte Stopps (ab 10 s unter 1,5 km/h; manuelle Pausen und GPS-Lücken zählen nicht).
- Automatischer Vergleich der letzten drei gespeicherten Touren in den Statistiken.
- **Wrapped Live und Annual** sind über Home erreichbar. Live wertet beliebige Zeiträume aus. Annual bietet ab Dezember eine optionale Vorschau und ab Januar den lokal archivierten Jahresrückblick.
- **VELOX Pro Analyse:** optionale Einzeltour- und Archiv-Auswertung mit 1/5/10-km-Splits, Tempozonen, Steigungsverteilung, GPS-Qualitätsbericht, Höhen-Ausreißerbericht und Archiv-Rekorden. Sie liest nur vorhandene IndexedDB-Daten.
- **Persönliche VELOX MAP:** mehrere gespeicherte Touren mit individuellen Farben, Ein-/Ausblenden einzelner Touren, Zeitfiltern und lokaler Streckendichte-Ansicht.

### Einheitliche Messregeln
- **Bewegungsfilter** in Tourendetails, Live-Kennzahlen und Pro-Analyse: gültige GPS-Koordinaten, Zeitabstand bis 30 s, Distanz von 0,8 bis 150 m, gemeldete horizontale Genauigkeit höchstens 80 m, Tempo von 1,5 bis 100 km/h. Distanz, Bewegungszeit, Durchschnitts- und Maximaltempo stammen aus denselben akzeptierten Fahrintervallen.
- **Gemeinsame Höhen-Engine** (`elevation-core.js`) für Live-Ansicht, Tourendetails und Pro-Analyse: robuste lokale Median-/Ausreißerprüfung, segmentbewusste Glättung und eine adaptive Mindestschwelle für kumulierte Höhenmeter. Fehlende oder unbrauchbare Höhenwerte trennen Auswertungssegmente und werden nicht überbrückt.
- Höhenwerte mit gemeldeter vertikaler Ungenauigkeit über 35 m werden ausgelassen; Änderungen unter der adaptiven Schwelle (mindestens 2,5 m, höchstens 6 m) werden nicht aufsummiert. Fehlende Genauigkeitsangaben werden nicht als gute Messqualität eingestuft.
- Steigungswerte stammen aus demselben geglätteten Höhenprofil; große Zeit-/Distanzlücken werden ausgelassen.
- Die Kartenansicht ist bewusst toleranter als die Messwerte: Stillstand trennt eine Route nicht, echte GPS-Lücken (über 180 s) schon.

### Lokale Neuberechnung

In der Detailansicht einer abgeschlossenen Fahrt öffnet **Neuberechnung vergleichen** eine Vorschau mit Distanz, Bewegungszeit, Intervallspitze, Stopps und Höhengewinn. **Diese Auswertung übernehmen** aktiviert die neue Version für die Fahrt. **Letzte Übernahme rückgängig machen** stellt die vorige Berechnung auch nach einem Neustart wieder her. Wer nur die Vorschau öffnet, verändert die Fahrt nicht.

Neue Aufnahmen verwenden web-2.3 und speichern die Browserbeobachtungen zusätzlich zu den bisherigen Streckenpunkten. Bei Altaktivitäten zeigt die App, welche Datengrundlage verfügbar ist. JSON-Sicherungen enthalten genaue private Positionen einschließlich verworfener Beobachtungen. Sicherungen lokal aufbewahren und nur bewusst weitergeben.

### Diagnosezentrum, Labor und Replay

In einer abgeschlossenen Fahrt unter **Lokale Auswertung → Diagnosezentrum öffnen** wechseln. Eine Punktnummer, ein Tipp auf die Karte oder ein Diagramm wählt dieselbe Beobachtung in allen Ansichten. Unter dem Inspektor lässt sich der genaue Quelleintrag aufklappen. Die Karte zeichnet die Koordinaten lokal. Sie funktioniert auch offline.

Die Zeitachse folgt der aufgezeichneten Zeit einschließlich Unterbrechungen. Zwischen Fixes bleibt die letzte Beobachtung sichtbar. Für einen Vergleich im Algorithmuslabor Version, maximale Zeitlücke und zulässige Positionsungenauigkeit wählen und **Versuch berechnen** drücken. Der Versuch gilt für die geöffnete Diagnose. Die reguläre Übernahme einer Rechenversion erfolgt separat im Tourdetail.

JSON enthält die genaue Fahrt einschließlich verworfener Positionen. CSV dient der tabellarischen Punktanalyse. GPX enthält die zusammenhängenden gewerteten Bewegungsabschnitte. Alle drei Downloads werden lokal erzeugt. Das Format ist im [Rechenvertrag](docs/ANALYSIS_SPEC.md#10-diagnostics-replay-und-export-ab-web-0150) beschrieben.

### Daten und Export
- GPX-Export einzelner Touren; GPS-Lücken werden als getrennte GPX-Tracksegmente exportiert.
- JSON-Export und -Import aller Tourdaten. Nur JSON-v1 (`app: "VELOX", version: 1`) wird angenommen, vorhandene Touren werden nie überschrieben, doppelte IDs erhalten eine neue Import-ID.
- Lokale Speicherung im Browser über IndexedDB (Schema-Version 1). VELOX fordert persistenten Speicher an, damit Safari lokale Touren seltener automatisch räumt.

### Wetter pro Tour
Beim Beenden fragt VELOX zuerst nach Zustimmung, ob Wetterdaten von Open-Meteo mit Fahrtdatum und einer repräsentativen GPS-Position abgefragt werden dürfen. Das Archiv liegt einige Tage zurück; für Fahrten der letzten 10 Tage nutzt VELOX deshalb ersatzweise die Wetteranalyse desselben Anbieters. Wird abgelehnt, offline gefahren oder kommen keine Daten, können Wetterlage und ungefähre Temperatur manuell eingetragen werden. Das Wetter wird als optionales Feld am jeweiligen Tourobjekt gespeichert. Die Werte sind stündliche Näherungen, keine Messung am Fahrrad.

### PWA und Offline
- Die installierbare PWA lädt ihre Oberfläche aus einem vollständigen lokalen Versionspaket. Ein Update wird nach dem Schließen aller offenen VELOX-Fenster aktiv.
- Leaflet wird nur bei einer tatsächlich benötigten Online-Kartenansicht nachgeladen. Ohne Netz bleibt die schematische lokale Streckenansicht verfügbar.
- Kopfzeile und Navigation berücksichtigen die iOS-Sicherheitsbereiche (Notch, Home-Indikator).

---

## Datenschutz und Datenspeicherung

- Kein VELOX-Konto und kein Login erforderlich.
- Tourdaten werden im Browser auf dem verwendeten Gerät gespeichert. Es gibt keinen VELOX-Server, der Tourdaten entgegennimmt.
- Vor dem Löschen von Browserdaten oder einer Neuinstallation eine JSON-Sicherung exportieren.
- Die Kartenansicht lädt Kartenausschnitte von OpenStreetMap und die Kartenbibliothek Leaflet bei Bedarf von `unpkg.com`. Dabei werden Netzwerkanfragen an diese Dienste gesendet; die aufgezeichnete Tour wird nicht an VELOX-Server hochgeladen. Es werden keine externen Schriftarten geladen.
- Wetterdaten werden nur nach ausdrücklicher Zustimmung bei Open-Meteo abgefragt (Fahrtdatum und eine ungefähre Position).
- Offline sind Kartenkacheln nicht verfügbar. Karten bleiben onlineabhängig.

## Sensoren und Messgenauigkeit

- Die Web-App verwendet GPS-Höhenwerte des Geräts. Ein Medianfilter dämpft einzelne Ausreißer; die Qualitätsanzeige macht sichtbar, wenn nur wenige oder ungenaue Höhenmessungen vorhanden sind.
- Das iPhone besitzt Hardware für einen Drucksensor, aber Safari bietet Webseiten keine verlässliche standardisierte Schnittstelle dafür. VELOX behauptet deshalb nicht, barometrische Höhen zu messen. Die Barometerfusion bleibt in der normalen Web-Version inaktiv.
- **Modulare Sensor-Schnittstelle** (`sensor-core.js`): akzeptiert native Altimeter-Werte nur mit plausibler Höhe, Druck, Zeitstempel und expliziter Genauigkeit. Frische GPS- und Barometerwerte werden anhand ihrer gemeldeten Unsicherheit gewichtet; veraltete oder ungültige Werte werden ignoriert.
- **Native Bridge-Vertrag:** Ereignis `velox:native-altimeter` mit `altitudeM` (−1000 bis 10000 m), `accuracyM` (0,5 bis 100 m), `pressureKPa` (30 bis 120) und `timestamp` (Millisekunden seit 1970, **erforderlich**). Werte sind bis 15 s alt gültig; eine Abweichung der Uhren von bis zu 2 s wird toleriert. Ohne native Quelle bleibt VELOX bei GPS.
- Für eine spätere native iOS-App ist die Barometer-Anbindung über Core Motion vorgesehen. Eine Kalibrierung gegen bekannte Höhen/GPS bleibt sinnvoll.
- Herzfrequenz, Leistung und Trittfrequenz werden erst eingebunden, wenn echte kompatible Sensordaten verfügbar sind. Werte werden nicht erfunden oder simuliert.
- Apple Watch, HealthKit und Bluetooth-Sensoren sind im Web-Prototyp nicht implementiert (Safari auf iOS unterstützt Web Bluetooth nicht).

## Grenzen des Web-Prototyps

- iOS kann Browser-Tabs und Web-Apps im Hintergrund anhalten. Der Wake Lock hält nur den Bildschirm an, solange VELOX im Vordergrund ist. GPS-Aufzeichnung bei gesperrtem Bildschirm ist **nicht zuverlässig garantiert**. Für Tests VELOX geöffnet lassen.
- Offline-Karten sind noch nicht enthalten.
- Für GPS wird eine sichere HTTPS-Adresse und eine erteilte Standortberechtigung benötigt.
- Die Höhenmeter-Summe ist eine gefilterte GPS-Näherung, keine zertifizierte barometrische Messung.
- Kein `apple-touch-icon` als PNG vorhanden: Das Home-Bildschirm-Icon auf iOS kann deshalb vom SVG-Icon abweichen.

---

## Dateien

| Datei | Aufgabe |
|---|---|
| `index.html` | App-Struktur und Ansichten |
| `styles.css` | Basis der responsiven VELOX-Oberfläche |
| `velox-extras.css` | Ergänzende Oberflächenstile |
| `velox-polish.css` | Feinschliff für Safe-Area, Grafiken und Touch-Bedienung; nach den übrigen Styles geladen |
| `app.js` | GPS, Berechnungen, IndexedDB, Touren, Wrapped, Export/Import |
| `elevation-core.js` | Gemeinsame Höhen-Engine (Ausreißerprüfung, Glättung, Höhenmeter) |
| `analysis-pro.js` | Zusätzliche lesende Tourenanalyse, Splits, Tempo-/Steigungszonen, GPS-Datenqualität |
| `sensor-core.js` | Validierung und Fusion von GPS- und nativen Barometerdaten |
| `sw.js` | Service Worker: Cache der App-Shell, Offline-Start |
| `manifest.webmanifest` | PWA-Metadaten und App-Icon |
| `icon.svg` | VELOX-App-/Browser-Icon |
| `tests/` | Rechenkern-, App-Rauch-, Wochenlogik- und Repository-Konsistenztests |
| `ios/` | Native iOS- und watchOS-Projekte (siehe [`ios/README.md`](ios/README.md)) |
| `docs/PRODUCT_VISION.md` | Langfristige Produktvision und Entwicklungsreihenfolge |
| `.github/workflows/` | CI: `ci.yml` (Web), `ios-build.yml` (iOS-Simulator) |
| `CHANGELOG.md` | Versionsverlauf und dokumentierte Änderungen |

## Kostenlos testen und bereitstellen

Die App ist als statische Web-App angelegt. Es werden keine kostenpflichtigen APIs, Abonnements oder Cloud-Datenbanken benötigt.

Empfohlene Cloudflare-Pages-Einstellungen:

- Framework preset: **None**
- Production branch: **main**
- Build command: **leer lassen**
- Build output directory: **.**
- Root directory: **/**

Nach erfolgreichem Deployment die HTTPS-Adresse auf dem iPhone in Safari öffnen und den Standortzugriff erlauben. Optional über Safari → Teilen → Zum Home-Bildschirm hinzufügen.

**Wichtig bei jeder Änderung an App-Dateien:** In `sw.js` die Konstante `CACHE` hochzählen (zuletzt `velox-shell-v60`) und neue Dateien in die Liste `SHELL` aufnehmen. Der CI-Check meldet Dateien, die `index.html` lädt, aber im Offline-Cache fehlen.

## Entwicklung und Tests

Voraussetzung: Node.js 20 oder neuer. Es gibt keinen Build-Schritt.

```bash
node --check app.js              # Syntax prüfen (analog für die übrigen .js-Dateien)
node tests/core.test.js   # Rechenkern und Höhenprofil
node --test tests/data-engine.test.js   # Versionen, Rohspur, Drift und 10.000 Punkte
node tests/app.smoke.test.js     # App lädt ohne Fehler; Distanz, Stillstand, Cache, Robustheit
node tests/wrapped.test.js       # Jahresauswertung, Wegvergleich und Profilabdeckung
node tests/plus.test.js          # Wochenziele und Wochenstatistiken
node tests/consistency.test.js   # Offline-Cache und Versionskonsistenz
```

Der Workflow `ci.yml` führt JavaScript-Syntaxprüfung, Rechenkern-, App-Rauch-, Wochenlogik- und Konsistenztests bei jedem Push und Pull Request aus. Der Workflow `ios-build.yml` baut die iOS- und watchOS-Simulator-Targets und führt zusätzliche Swift-Validierungen aus.

---

## Erster Test am iPhone XR (Web/PWA)

Für einen Test ohne Standortfreigabe die [synthetische Testsicherung](tests/fixtures/fahrtuebersicht.json) in „Dateien“ sichern. In VELOX unter **Mehr → Daten importieren → Import** einlesen. Unter **Aktivitäten** „Testfahrt · Tempowechsel“ öffnen. Erwartet werden 0,06 km, 00:01:06 Fahrtdauer und rund 14,4 km/h in Bewegung. Die Route hat drei Abschnitte. Die langsamere Stelle in der Kurve antippen, dann ihr Ende. Die Markierung muss wandern. Im Flugmodus die Tour erneut öffnen und wiederholen. Bei „Testfahrt · Einzelpunkt“ fehlen Strecke, Dauer und Tempo. Die beiden Testfahrten lassen sich danach einzeln löschen.


1. Vor dem Test in VELOX unter „Mehr“ eine JSON-Sicherung exportieren und an einem sicheren Ort behalten.
2. VELOX über eine HTTPS-Adresse in Safari öffnen. Bei der Standortabfrage „Beim Verwenden“ wählen und „Genauer Standort“ aktivieren.
3. Optional über „Teilen“ → „Zum Home-Bildschirm“ hinzufügen. Für den ersten Funktionstest kann Safari selbst verwendet werden.
4. Eine kurze Fahrt im Freien mit freier Sicht zum Himmel aufzeichnen. VELOX im Vordergrund lassen. Der Energiesparmodus kann Hintergrund- und Messverhalten zusätzlich einschränken.
5. Eine Standortfreigabe nur nach einer klaren VELOX-Aktion erteilen. Die PWA verwendet GPS; Barometer, Kompass, Gyroskop und Beschleunigungssensor werden nicht über native Core-Motion-Schnittstellen gelesen.
6. Nach dem Speichern Tourdetails und GPS-Lücken prüfen. Dann Wrapped öffnen und kontrollieren, dass die neue Tour in Tourenzahl, Distanz und Rekorden auftaucht. Eine JSON-Sicherung erneut exportieren und prüfen, dass die Tour enthalten ist.
7. Zusätzlich prüfen: Bleibt der Bildschirm während der Aufzeichnung an? Läuft die Aufzeichnung nach Pause und Fortsetzen weiter? Erscheint nach „Tour beenden“ ein Wetterdialog?
8. Sensorstatus nur als verfügbar werten, wenn VELOX echte Messwerte in dieser Tour gespeichert hat. Fehlende Sensoren müssen als „nicht verfügbar“ bzw. „nicht aufgezeichnet“ erscheinen.

**Grenze:** iOS kann Safari/PWAs im Hintergrund anhalten. VELOX verspricht keine zuverlässige GPS-Aufzeichnung bei gesperrtem Bildschirm.

## Wrapped und abgeleitete Kennzahlen

Unter **Startseite → Wrapped → Live** lassen sich Monat, Jahr, gesamtes Archiv oder ein eigener Zeitraum auswählen. Diagramme und Karte führen zu den zugrunde liegenden Touren. Mehrdeutige GPS-Abschnitte werden als ungeklärt ausgewiesen. Die Auswahl „Annual“ öffnet den Rückblick mit manueller Kapitelauswahl, freiwilligem Abspielen, Pause und Wiederholung. Eine Vorschau für das aktuelle Jahr ist ab Dezember verfügbar. Ein abgeschlossenes Jahr lässt sich archiviert lesen und ausdrücklich neu berechnen. Jahresgrafik und Sammelkarte werden privat auf dem Gerät erzeugt. [Definitionen und Jahresregeln](docs/ANALYSIS_SPEC.md#phase-6--wrapped-live-und-annual)

Für den manuellen Offline-Test die synthetische Sicherung in ein leeres Testarchiv importieren, VELOX nach dem ersten Laden offline neu öffnen und unter Live das Jahr 2026 wählen. Die zwei Touren ergeben zusammen **0,44 km**, die längste Fahrt **0,24 km**. Mit Explorer 2 ergeben sich rund **0,12 km neu**, **0,12 km wiederholt** und **0,20 km ungeklärt**. Mai führt nach Distanz. [Synthetische Sicherung](tests/fixtures/wrapped.json)

Die persönlichen Rekorde des gesamten Archivs bleiben aufklappbar. Die Steigungsverteilung nutzt auswertbare geglättete GPS-Höhenabschnitte (Anstieg über +1,5 %, Gefälle unter −1,5 %). Tempo-Zonen verwenden akzeptierte Bewegungsintervalle (<15, 15–25 und >25 km/h). Der längste Anstieg wird aus zusammenhängenden Höhenabschnitten ab +1,5 % ermittelt. Die Netto-Höhenänderung wird zwischen erstem und letztem verlässlichem geglättetem Höhenpunkt derselben Tour bestimmt; der Höhenbereich ist Maximum minus Minimum der verlässlichen Höhenpunkte. Höhengewinn je Bewegungsstunde wird in m/h angegeben. Eine VAM für einzelne Anstiege erfordert zusätzlich die Dauer des jeweiligen Anstiegs. Die Strecken-Geradlinigkeit ist Luftlinie Start–Ziel geteilt durch die gefilterte GPS-Strecke und wird bei GPS-Unterbrechungen nicht angegeben.

Schräglage, Beschleunigung/Bremsung, Herzfrequenz, Leistung, Trittfrequenz und Kalorien werden nicht angezeigt, solange dafür keine geeignete echte Sensor- oder Leistungsdatenquelle vorhanden ist.

## Native iOS App

Das Repository enthält ein eigenständiges SwiftUI-Projekt unter `ios/VELOX.xcodeproj` mit getrennten Targets für iPhone (`VELOX`) und Apple Watch (`VELOXWatch`). Die Watch-Oberfläche, HealthKit-Workout-Erfassung, Core-Motion-Höhenmessung und WatchConnectivity-Übertragung sind im Quellcode angelegt. Das ist noch kein Nachweis einer zuverlässigen Nutzung auf echter Hardware.

GitHub Actions kann die Simulator-Targets auf macOS/Xcode bauen und die Rechen- und Paketvalidierungen ausführen. Ein erfolgreicher Simulator-Build ersetzt aber keinen Start im Simulator und keinen Test auf einem echten iPhone oder einer Apple Watch. Die Web-/PWA-Version bleibt deshalb die nutzbare Version, bis Aufzeichnung, Datenmigration, Sensoren und Watch-Verbindung auf Geräten geprüft wurden. Für lokale Installation und Debugging ist später ein Mac mit Xcode erforderlich.

Der native JSON-v1-Codec konvertiert Zeiten, behandelt ID-Kollisionen und bewahrt zusätzliche Modellfelder. Ein Rundlauftest mit PWA-Fixture gehört zur nativen CI. Die Freigabe einer produktiven Migration erfordert Tests mit realen Geräten und gesicherten Altarchiven. Der native GPS-Recorder ist in dieser Entwicklungsstufe vordergrundorientiert; zuverlässige Hintergrundaufzeichnung ist noch nicht implementiert. Die `BarometerService.swift` nutzt den Core-Motion-Sample-Zeitstempel (monotone Geräte-Uptime, auf Unix-Zeit abgebildet) statt der verzögerten Callback-Empfangszeit. Das iOS-Barometer liefert zunächst relative Höhenänderungen; die Swift-Kalibrierung kann diese mit einem zeitnahen, ausreichend genauen GPS-Höhenreferenzpunkt verankern. Details und offene Gerätetests stehen in [`ios/README.md`](ios/README.md).

## Geplante Entwicklung

Die zentrale Roadmap führt die Phasen 0–8, bestehende Funktionen, offene Aufgaben, Abnahmebedingungen und die Paketberichte zusammen. [Produktvision und Roadmap](docs/PRODUCT_VISION.md#zentrale-roadmap-der-masterinitiative) · [Rechenvertrag](docs/ANALYSIS_SPEC.md)

**Grundprinzipien:** echte Messwerte statt erfundener Daten, jede Tour einzeln zugänglich, Gesamtstatistiken getrennt, lokale Speicherung zuerst und keine verpflichtenden Abos.

---

## Versionsverlauf

**0.20.1** – Die Zoomansicht zeigt die Abschnittsgrenzen und die Lage im farbigen Gesamtprofil.

**0.20.0** – Die Tourenanalyse verbindet zoombare Profile, Kartenposition, Messquellen, Replay und frei wählbare Abschnitte.

**0.19.3** – Isolierte GPS-Rücksprünge und kurze, gut belegte Höhenprofile werden adaptiv geprüft.

**0.19.2** – Unsichere horizontale Bewegung und einzelne Tempoaussetzer werden mit Nachbarmessungen geprüft.

**0.19.1** – Lokale Sicherung bei Empfangsunterbrechung und Prüfung widersprüchlicher GPS-Geschwindigkeiten.

**0.19.0** – Fünf Hauptbereiche, gemeinsame Darstellung, konsistente Archivübersicht und Schutz paralleler Aufzeichnungen.

**0.18.0** – Wrapped Live, Annual, lokale Jahresstände und private PNG-Sammelkarten.

**0.17.1** – Präzisere Teilstrecken, Kehrtwenden und formatübergreifende Erkennung von Importkopien.

**0.17.0** – Lokales persönliches Streckennetz mit Explorer-Karte, Zeitfilter und Befahrungshäufigkeit.

**0.16.0** – Kalenderanalyse, Tourenvergleich, interaktive Profile und getrennte Auswertung von Anstiegen und Abfahrten.

**0.15.1** – Dokumentiertes Diagnose-JSON mit nachvollziehbaren Segmenten und Kennzahlen, präzisere Replay-Pausengrenzen und Validierungsplan.

**0.15.0** – Lokales Diagnosezentrum mit interaktiver Streckenkarte, Messverläufen, Algorithmuslabor, Replay und Export.

**0.14.0** – Versionierte Data Engine, Rohbeobachtungen, lokale Vorschau, Übernahme und Rücknahme.

**0.13.1** – Exakter gleitender Kilometer, abgesicherte Steigungsbasis, Zeitbilanz und Intervallperzentile.

**0.13.0** – Lokaler Jahresrückblick, Entdeckungskarte, teilbare Grafik und Profilabdeckung.

**0.12.1** – Wochenziel und Wochenüberblick, Aufzeichnungs-Puls, UI-Feinschliff sowie Konsistenzprüfungen; siehe `CHANGELOG.md`.

**0.10.0** – Zwischenstand der Web-App; siehe Git-Verlauf.

**0.9.8** – Fehlerbehebungen und Feinschliff (Details in [`CHANGELOG.md`](CHANGELOG.md)): behobener Startfehler der GPS-Aufzeichnung, kein Doppelstart, keine Geisterstrecken auf der Live-Karte, Stillstand trennt Routen nicht mehr, sicheres Speichern beim Pausieren/Beenden, funktionierendes Wetter für frische Fahrten, Wake Lock, geringere Rechenlast bei langen Touren, echtes Stale-While-Revalidate im Service Worker, iOS-Sicherheitsbereiche, Barometer-Zeitstempel-Toleranz, CI und Tests.

**0.9.4 bis 0.9.7** – Zwischenstände (u. a. Wrapped-Überarbeitung, Tourendetails, Abschlussprüfung vom 12.11.2026: segmentbewusste Höhenanalyse, GPX-Tracksegmente, strikter JSON-v1-Import). Nicht einzeln dokumentiert; siehe Git-Verlauf.

**0.9.3** – Höhen-Engine und Pro-Analyse: gemeinsame Datei `elevation-core.js`, robuste Ausreißerprüfung und Median-Glättung, adaptive Höhenmeter-Schwelle, abgestufte Höhenqualität und Anzahl verworfener Ausreißer, keine erfundene Genauigkeit ohne Messwert.

**0.9.2** – Offline- und Performance-Überarbeitung: App-Shell ohne externe Schrift- oder Kartenbibliothek, Leaflet erst bei Bedarf, versionierter Service-Worker-Cache, überarbeitete mobile Oberfläche (Kontrast, Touch-Ziele, Zahlenlesbarkeit, Kartenhöhe, Systemschrift).

**0.9.1** – Fahrtzeit und Wetter pro Tour: Datum sowie Start- und Enduhrzeit getrennt, Wetter mit Zustimmung von Open-Meteo oder manuell, Wrapped-Einstieg unter „Mehr“, Core-Motion-Zeitstempel in `BarometerService.swift`.

**0.9** – Tourendetails: Route zuerst, danach getrennte Abschnitte für Übersicht, Höhenprofil, Tempo, Gelände, Route, Zeit und Datenquellen; Sensoren, die nicht gespeichert wurden, werden als nicht aufgezeichnet ausgewiesen.
