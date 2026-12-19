# Changelog

## 0.20.1 – Klarere Zoomansicht

Die Tourenprofile zeigen die sichtbaren Grenzen direkt bei den Zoomtasten. Unter dem Diagramm markiert ein verschiebbares Fenster den Ausschnitt in der Messwertfarbe. Kleine Ausschnitte verwenden Meter oder Sekunden. Das Tempodetail nutzt wieder seine ursprüngliche Geschwindigkeitsfarbskala.

## 0.20.0 – Interaktive Tourenanalyse

Zoombare Profile, gekoppelte Messquellen, Segmentauswertung und Ereignisauswahl in den Tourendetails.

## 0.19.3

- Web-2.3 prüft isolierte GPS-Rücksprünge anhand dreier Tempomeldungen und verwendet ein kleineres Medianfenster bei dichter, präziser Höhenabdeckung.

## 0.19.2 – Adaptive Sensorfusion

Neue Fahrten verwenden web-2.2. Die Auswertung kennzeichnet unsichere Rückkehrbewegungen und widersprüchliche Höhenbewegungen. Ein einzelner Tempoaussetzer kann durch einen fortlaufenden GPS-Verlauf und benachbarte Tempomeldungen bestätigt überbrückt werden.

## 0.19.1 – Offline-Aufzeichnung und unsichere GPS-Spitzen

Neue Fahrten verwenden web-2.1. Die Auswertung prüft schwach lokalisierte Positionssprünge anhand von Gerätemeldungen und Nachbarintervallen. Ausstehende Beobachtungen werden auch bei ausbleibendem Folgefix, Verbindungsverlust und vor einer laufenden JSON-Sicherung gespeichert.

## 0.19.0 – Navigation und Aufzeichnungssicherheit

Home, Touren, Tracken, Explorer und Mehr erschließen die vorhandenen Werkzeuge. Home und Analytics verwenden dieselben Archivkennzahlen. Die Darstellung gilt appweit. Web Locks schützen aktive Aufzeichnungen zwischen Fenstern. Die Offline-Shell wird als vollständiges Paket installiert.

## 0.18.0 – Wrapped Live und Annual

Wrapped Live verbindet frei wählbare Zeiträume, Tourendetails und die lokale Explorer-Karte. Annual führt ab Dezember freiwillig durch eine Vorschau und archiviert ab Januar vollständige Kalenderjahre. Jahresgrafiken und Sammelkarten entstehen auf dem Gerät.

## 0.17.1 – Explorer-Präzision

Kurze Kehrtwenden behalten ihre Befahrungen. Der Explorer schneidet Teilstrecken an seitlichen Toleranzgrenzen und kennzeichnet plausible GPS-Versätze als ungeklärt. Teilstrecken berücksichtigen gemessene Tempowechsel. Alte und neue Sicherungen mit derselben Positions- und Zeitfolge zählen auch bei unterschiedlichen optionalen Sensorfeldern einmal. Netzversion 2 baut den lokalen Ableitungsstand beim Öffnen neu auf.

## 0.17.0 – Persönliches Streckennetz

Explorer baut aus archivierten Bewegungsintervallen ein lokales, richtungsunabhängiges Wegenetz. Eine Offlinekarte zeigt neue, bekannte und unklare Wege, Befahrungen und Entdeckungszeitpunkte. Der zeitliche Kartenaufbau und die Zeitraumstatistik verwenden denselben Netzstand. Das IndexedDB-Upgrade ergänzt einen Speicher für abgeleitete Daten.

## 0.16.0 – VELOX Analytics

Das Archiv gruppiert abgeschlossene Fahrten nach lokalen Kalendertagen, Wochen, Monaten oder Jahren und vergleicht Aktivitäten in einem frei wählbaren Zeitraum. Im Tourdetail lassen sich Messverläufe zoomen und mit der lokalen Streckenkarte untersuchen. Neu sind unter anderem gestütztes Höchsttempo, Streuung der Kilometerzeiten, getrennte Anstiege und Abfahrten, VAM je Anstieg und die Stopp-Zeitachse. Die Auswertung benötigt keine zusätzliche Laufzeitbibliothek.

## 0.15.1 – Diagnoseexport und Validierung

Der lokale JSON-Export enthält jetzt die Zeitbilanz, Geschwindigkeits- und Höhenstatistik, Streckensegmente, Lückengrenzen, Qualitätskennzahlen und Kilometerabschnitte des ausgewählten Versuchs. Das Schema und ein synthetischer Export liegen im Repository. Im Replay beginnt eine Pause exakt am gespeicherten Zeitpunkt. Bei einem manuell gewählten Fix ohne Sensorzeit kennzeichnet die Anzeige den fehlenden Zeitpunkt. Der praktische Geräte- und Vergleichsplan steht in [docs/VALIDATION.md](docs/VALIDATION.md).

## 0.15.0 – Diagnostics, Algorithmuslabor und Replay

Abgeschlossene Fahrten öffnen ein eigenes lokales Diagnosezentrum. Messpunkt, Karte, Diagramm und Replay sind verknüpft. Das Labor vergleicht Versionen und Filtergrenzen auf derselben Beobachtungsfolge. JSON, CSV und GPX werden nur auf Anforderung lokal erzeugt.

## 0.14.0 – Lokale Data Engine

Neue GPS-Aufzeichnungen bewahren jede Beobachtung samt Sensorzeit, Empfangszeit, Richtung, gemeldeter Genauigkeit und optionalem Barometer-Beleg. Bestehende Aktivitäten behalten die Berechnung aus 0.13.1. In der Fahrtansicht kann man web-2.0 lokal vergleichen, übernehmen und zur vorherigen Auswertung zurückkehren. Jahres- und Wochenstatistik berücksichtigen die gewählte Version.

## 0.13.1 – Messqualität im Web-Rechenkern

- Gleitender Kilometer mit exakter Distanz und interpolierten Randzeiten. GPS-Unterbrechungen und Stillstand begrenzen die Suche.
- Steigung ab 50 m zusammenhängendem Profil. Höhengewinn je Bewegungsstunde setzt einen verwertbaren Höhenverlauf voraus.
- Rückläufige Zeitstempel zählen bereits beobachtete Zeit kein zweites Mal. Die Zeitverteilung trennt manuelle Pausen, GPS-Lücken über 30 s und übrige Zeit. Widersprüchliche Altangaben werden gekennzeichnet.
- Das höchste akzeptierte Intervalltempo und P90/P95/P99 sind als solche ausgewiesen. Freiwillige Wetteranfragen runden die Position auf zwei Dezimalstellen.
- Alle Änderungen betreffen die Auswertung oder Darstellung. IndexedDB und JSON-v1 benötigen keine Migration.

## 0.13.0 – Jahresrückblick

Lokaler Jahresvergleich mit Entdeckungskarte, Jahreskennzahlen und PNG-Vorschau. Die Fahrtanalyse zeigt die Abdeckung des Höhenprofils und manuelle Pausen in der Zeitverteilung.

## 0.12.1 – Fehlerbehebungen, Feinschliff und Wochenziel

Geprüft per Code-Durchsicht und automatischen Tests (`node tests/plus.test.js`, `node tests/consistency.test.js`, bestehende Tests). Auf einem echten iPhone ist 0.12.1 **noch nicht** getestet.

### Behobene Fehler
- **Kopfzeile unter der iOS-Statusleiste:** Im installierten Modus (`black-translucent`, `viewport-fit=cover`) fehlte der Abstand für den oberen Sicherheitsbereich. Logo und Hinweis lagen unter Uhrzeit/Notch.
- **Service Worker verwarf frische Antworten:** Scheiterte das Speichern einer Datei im Cache (z. B. Speicher voll), fiel `networkFirst` auf die alte Cache-Version zurück, obwohl die Netzwerkantwort schon da war. Das Speichern darf jetzt scheitern; nur Antworten mit Status 200 werden gespeichert. Serverfehler (5xx) werden wie „offline“ behandelt.
- **Geisterstrecke auf der Live-Karte:** Beim Start einer neuen Aktivität ohne Neuladen blieben Linie und Positionsmarke der vorigen Aktivität sichtbar, weil die Listen geleert wurden, ohne die Ebenen von der Karte zu entfernen.
- **Stillstand zerschnitt die Route:** Zwei identische aufeinanderfolgende GPS-Positionen (Abstand unter 0,1 m) beendeten einen Streckenabschnitt. Das erhöhte die Zahl der „GPS-Abschnitte“ und erzeugte zusätzliche GPX-Tracksegmente. Nur echte Lücken trennen jetzt.
- **Pro-Analyse kannte keine Läufe:** Laufaktivitäten hießen „Fahrradtour“. Außerdem wurden bei Auswahl einer einzelnen Tour trotzdem alle Touren neu berechnet.
- **Höhenquelle „GPS“ ohne Höhenwert:** Lieferte das Gerät keine verwertbare Höhe, stand bei „Höhenquelle“ trotzdem „GPS“. Jetzt „Keine verwertbare Höhe“.
- **Uneinheitliche Versionsnummern** (0.10.0 / 0.11.0 / 0.12.0 in Code, Oberfläche und Dokumentation). Alles steht jetzt auf 0.12.1, und ein Test hält das ab sofort zusammen.

### Neu
- **Wochenziel:** Ring auf der Startseite (Kilometer seit Montag, Serie aufeinanderfolgender aktiver Wochen), Ziel einstellbar (5–1000 km). Nur lokal gespeichert.
- **Wochenüberblick:** Balkendiagramm der letzten 8 Wochen in der Analyse, mit Ziellinie.
- **Aufnahme-Puls:** Der Statuspunkt pulsiert, solange aufgezeichnet wird (bei reduzierter Bewegung abgeschaltet).
- **`velox-polish.css`:** ruhigere Profil-Grafiken (weicheres Raster, Aufdeck-Animation, Fadenkreuz, Tooltip), Markierung des aktiven Reiters, Berührungsreaktion.
- **CI:** Neue Prüfung `tests/consistency.test.js` (Offline-Cache vollständig? Versionsnummern gleich?) und `tests/plus.test.js` (Wochenlogik).

### Bekannte Grenzen
- Nicht auf einem echten iPhone getestet.
- Wochenziel und Wochenüberblick zählen Laufen und Radfahren zusammen.

## 0.10.0 – Berechnung, Grafiken und Zuverlässigkeit

Alle Änderungen sind automatisch getestet (`node tests/core.test.js`, `node tests/app.smoke.test.js`). Auf einem echten iPhone ist 0.10.0 **noch nicht** getestet.

### Behobene Fehler
- **Tour starten konnte scheitern:** `startRide()` setzte die nicht deklarierte Variable `liveLine`. Im Strict Mode wirft das einen Fehler *vor* dem Start der GPS-Aufzeichnung.
- **Steigungsanalyse lieferte kaum Werte:** Punktpaare unter 8 m Abstand wurden verworfen. Bei 1 Hz GPS ist das unter etwa 29 km/h fast jedes Paar. Ø/Max-Steigung, Gelände-Verteilung und „Längster Anstieg“ beruhten nur auf den schnellsten Abschnitten. Steigung wird jetzt über mindestens 50 m Strecke aus dem gleichmäßig abgetasteten Profil berechnet (gleiche Logik im Tourdetail, in Wrapped und in der Pro-Analyse).
- **Höhenprofil brach bei jedem Stopp ab:** Intervalle unter 0,8 m starteten ein neues Höhensegment (Lücken in der Grafik, Neustart der Höhenmeter-Zählung). Stopps unterbrechen das Profil nicht mehr; nur echte GPS-Lücken tun das.
- **Tourdetail und Pro-Analyse rechneten verschieden** (unterschiedliche Segmentierung). Beide nutzen jetzt denselben Kern (`ride-core.js`) und liefern identische Zahlen.
- **Tempo-Einfärbung im Höhenprofil war immer einfarbig:** Die Grafik las `.t`, die Profilpunkte heißen `.time`, dadurch war jedes Tempo `NaN`.
- **„Strecken-Geradlinigkeit“ und „Luftlinie“ waren fast immer „–“:** Schon ein einziger Stopp galt als Unterbrechung.
- **Höhenmeter-Zählung (Hysterese)** unterschätzte bei jeder Richtungsumkehr um bis zu eine Schwelle. Ersetzt durch einen Zickzack-Filter. Die Höhenglättung läuft über die Strecke (±50 m) statt über 5 Sekunden und wird danach leicht nachgeglättet.
- **Höhengenauigkeit über 100 m oder −1** galt in `sensor-core.js` als „unbekannt“ und wurde akzeptiert. Jetzt bleibt der Wert erhalten und wird vom Filter verworfen.
- **Stopp-Erkennung und Fahrzeit waren uneinheitlich** (Intervalle zwischen 0,4 und 0,8 m zählten weder als Fahrt noch als Stopp). Jedes Intervall ist jetzt genau „Fahrt“, „Stillstand“ oder „Lücke“.
- **Wetter für heutige Fahrten:** Das Open-Meteo-Archiv hat für aktuelle Tage keine Daten, deshalb endete fast jeder Abruf im manuellen Dialog. Jetzt Forecast-API mit `past_days`, Archiv nur für ältere Fahrten.
- **Dokumentation korrigiert:** Die Info-Texte versprachen eine nachträgliche Wetterabfrage nach Offline-Fahrten. Das war nie umgesetzt.

### Verbesserungen
- **Neue interaktive Grafiken** (`charts.js`): Antippen/Ziehen zeigt Distanz, Höhe, Steigung, Tempo. Die Position wird auf der Tourkarte mitgeführt. Pfeiltasten werden unterstützt. Höhenprofil nach Steigung eingefärbt, längster Anstieg markiert, höchster/tiefster Punkt beschriftet, runde Achsenwerte.
- **Performance bei langen Touren:** Speichern gebündelt (alle 5 Punkte bzw. 5 s statt bei jedem Fix), Live-Kennzahlen höchstens alle 2,5 s neu berechnet, Berechnungen pro Tour zwischengespeichert.
- **Display bleibt an** während der Aufzeichnung (Screen Wake Lock, iOS 16.4+).
- **GPS-Geschwindigkeit (Doppler)** wird mit aufgezeichnet und für Live-Tempo und Stillstandserkennung genutzt (GPS-Rauschen an der Ampel erzeugt keine Strecke mehr). Mit Schutz, falls ein Gerät unbrauchbare Werte liefert.
- **Datensicherheit:** Anfrage auf dauerhaften Speicher (`storage.persist`), Sicherungs-Erinnerung nach 14 Tagen, Bestätigungsdialoge für „Tour beenden“, „Löschen“, „Alle löschen“.
- **Eigene Dialoge** statt `prompt()`/`confirm()`/`alert()`; Touren lassen sich umbenennen.
- **Live-Karte** mit „Folgen“-Schalter (Karte lässt sich während der Fahrt verschieben).
- **Splits** zählen über die gesamte gültige Strecke statt je GPS-Abschnitt neu.
- **Service Worker:** Netzwerk zuerst mit 4-s-Limit, sonst Cache. Nach Updates läuft nie eine Mischung aus alter und neuer Version.
- **PNG-Icons** für iOS (`apple-touch-icon`) und Manifest.
- „VAM“ heißt jetzt ehrlich „Höhengewinn je Fahrstunde“ (klassisches VAM zählt nur Anstiege).
- CI-Workflow für Syntax, Rechenkern und App-Rauchtest.

### Bekannte Grenzen (ehrlich)
- Nicht auf einem echten iPhone getestet; Wake Lock, Doppler-Geschwindigkeit und Speicherschutz hängen vom iOS-Verhalten ab.
- „Max. GPS-Tempo“ ist weiterhin der größte ungeglättete 1-Hz-Einzelwert und kann durch GPS-Rauschen zu hoch ausfallen (die Grafik zeigt die geglättete Spitze).
- Leaflet wird von unpkg.com geladen (auf 1.9.4 festgelegt, ohne Integritätsprüfung). Für volle Offline-Karten und Supply-Chain-Sicherheit besser ins Repo legen.
- Höhenwerte bleiben GPS-Näherungen. Ohne Barometer sind ±5–10 % Abweichung bei den Höhenmetern normal.
- Bestehende Touren werden **neu berechnet**; ihre Kennzahlen ändern sich dadurch (Steigungen, Aufstieg/Abstieg, Stopps). Die gespeicherten GPS-Rohdaten bleiben unverändert.
