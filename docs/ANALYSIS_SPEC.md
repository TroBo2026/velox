# VELOX ANALYZE – Rechenvertrag

Die Grundregeln dokumentieren die historische Version 0.13.1. Die nachfolgenden Phasen beschreiben die versionierten Regeln bis Web 0.19.0. Native Abweichungen sind im Plattformabschnitt beschrieben.

## Zweck

Die Analyse muss dieselbe Fahrt nachvollziehbar beschreiben, ohne Rohdaten zu verändern oder Messwerte zu erfinden. Die Regeln gelten fachlich für alle Plattformen. Plattformen dürfen intern unterschiedliche Implementierungen verwenden, müssen aber dieselben Bedeutungen der Kennzahlen und dieselben Sicherheitsinvarianten einhalten.

## 1. Eingabedaten

- GPS-Punkte und Sensorbeobachtungen sind Quelldaten. Analysefunktionen lesen sie nur.
- Zeitstempel müssen endlich und chronologisch verwertbar sein.
- Ungültige Koordinaten, unplausible Sprünge, ungeeignete Genauigkeit und zu große Zeitlücken dürfen keine Strecke erzeugen.
- Fehlende Höhenwerte bleiben fehlend. Höhenprofile dürfen keine künstliche Verbindung über fehlende oder unbrauchbare Höhenwerte zeichnen.
- Abgeleitete Werte müssen von Rohmessungen unterscheidbar bleiben.

## 2. Intervallmodell

Jedes aufeinanderfolgende GPS-Paar wird genau einer fachlichen Kategorie zugeordnet:

| Kategorie | Bedeutung | Strecke | Bewegungszeit |
|---|---|---:|---:|
| Bewegung | plausibles Fahrintervall | zählt | zählt |
| Stillstand | gültiges Intervall ohne verwertbare Bewegung | zählt nicht | zählt nicht |
| Datenlücke | ungültige Messung, Zeitlücke, Sprung oder verworfener Abschnitt | zählt nicht | zählt nicht |

Eine manuelle Pause ist eine eigene Unterbrechung und darf nicht als Fahrintervall gewertet werden. Kurze technische MTB-Passagen bleiben erhalten, sofern die Messdaten plausibel sind. Filter dürfen nicht allein wegen niedriger Geschwindigkeit aggressiv Punkte verwerfen.

## 3. Kennzahlen und Bedeutungen

- **Distanz:** Summe ausschließlich akzeptierter Bewegungsintervalle.
- **Bewegungszeit:** Summe der Zeit akzeptierter Bewegungsintervalle.
- **Stand- und Lückenzeit:** Dauer ohne manuelle Pausen abzüglich Bewegungszeit. Sie ist ausdrücklich nicht gleichbedeutend mit reiner Standzeit.
- **Erkannte GPS-Standzeit:** Summe gültiger Stillstandsintervalle. Datenlücken gehören nicht dazu.
- **Durchschnitt während Bewegung:** Distanz geteilt durch Bewegungszeit.
- **Gesamtdurchschnitt:** Distanz geteilt durch Dauer ohne manuelle Pausen (historisches Feld overallAverage).
- **Tempozonen:** Ihre Zeitanteile müssen zusammen der Bewegungszeit entsprechen (bis auf Rundungsabweichungen).
- **Höhenmeter:** gefilterte, segmentbewusste Näherung. Keine Verbindung über Datenlücken, Pausen oder unbrauchbare Höhenwerte.
- **Steigung:** nur aus ausreichend langen, zusammenhängenden Profilabschnitten berechnen.
- **Strecken-Geradlinigkeit:** nur ausweisen, wenn eine zusammenhängende Route ohne relevante interne GPS-Lücke vorliegt.

## 4. Datenqualität und Transparenz

- Fehlende Genauigkeitsangaben dürfen nicht als gute Qualität ausgegeben werden.
- Eine verworfene Messung darf die Rohdaten nicht löschen oder überschreiben.
- Datenlücken, verworfene Punkte und Höhen-Ausreißer sollen in Diagnoseansichten nachvollziehbar sein.
- Nicht verfügbare Sensorwerte werden als nicht verfügbar dargestellt, nicht durch Schätzungen ersetzt.
- Kennzahlen mit unzureichender Datenbasis müssen als eingeschränkt oder nicht verfügbar gekennzeichnet werden.

## 5. MTB-Anforderungen

Die Analyse muss typische MTB-Bewegungen berücksichtigen: langsames technisches Klettern, kurze Balance- und Rollpassagen, häufige Richtungswechsel, kurze Stopps und schnelle Abfahrten. Ein einzelner fixer Distanz- oder Geschwindigkeitsfilter darf diese Abschnitte nicht pauschal entfernen. Unplausible GPS-Teleports und echte Messlücken müssen weiterhin ausgeschlossen werden.

## 6. Regressionen vor Änderungen

Jede Änderung am Analyse-Rechenkern muss mindestens prüfen:

1. Distanz und Bewegungszeit entstehen nur aus Bewegungsintervallen.
2. Stillstands- und Lückenzeit bleiben fachlich unterscheidbar.
3. Tempozonen summieren sich auf die Bewegungszeit.
4. GPS-Lücken werden nicht überbrückt.
5. Rohdaten bleiben byte-/wertseitig unverändert.
6. Langsame MTB-Bewegung und schnelle plausible Abfahrten bleiben erhalten.
7. Fehlende Höhenwerte teilen das Höhenprofil in getrennte Segmente.

## 7. Plattformstrategie

Der Web-Rechenkern (ride-core.js und elevation-core.js) und die native Swift-Auswertung (RideAnalysis.swift) sind derzeit getrennte Implementierungen. Diese Spezifikation definiert zunächst die gemeinsame fachliche Bedeutung. Eine vollständige numerische Gleichheit wird erst nach Aufbau gemeinsamer, plattformübergreifender Testfahrten und einer gezielten Paritätsprüfung zugesichert.

## 8. Web-Rechenvertrag ab 0.13.1

| Feld oder Anzeige | Berechnung und Gültigkeit |
|---|---|
| `totalSeconds`, `pauseSeconds` | Bruttozeit von Start bis Ende. Geschlossene Pausen werden auf diesen Zeitraum begrenzt und vereinigt. Eine offene Pause endet für die aktuelle Auswertung am Auswertungsende. Ein größerer gespeicherter Pausensaldo hat für Altformate Vorrang. `unlocatedPauseSeconds` ist der Anteil ohne genaue Pausenintervalle. |
| `elapsedSeconds`, `movingSeconds` | Aktivitätszeit ohne manuelle Pausen und Summe akzeptierter Bewegungsintervalle, jeweils in Sekunden. Ein Intervall über eine Pausengrenze liefert keine Fahrstrecke. Der Anteil außerhalb der Pause bleibt ohne Beobachtung ungeklärt. |
| `stoppedGpsSeconds`, `gapSeconds`, `unknownSeconds` | Beobachteter Stillstand, klassifizierte Zeitlücken über 30 s und übrige Zeit. Die Restkategorie umfasst beispielsweise Vorlauf, Nachlauf oder verworfene Sprünge. Bei einer konsistenten Fahrt ergeben Bewegung, Stillstand, Lücken, Rest und Pause zusammen die Bruttodauer. Widerspricht die Summe der Beobachtungen dem Zeitbudget, ist der Rest unbekannt (`null`). Die Aufteilung entfällt. Die Darstellung rundet erst bei der Ausgabe. |
| Stoppereignisse | Zusammenhängende Stillstandsintervalle ab 10 s. Lücke, Pause oder Bewegung beendet das Ereignis. Die Summe erkannter Stopps kann kleiner als die gesamte GPS-Standzeit sein. |
| Geschwindigkeiten | Intervalltempo = Haversine-Distanz / positive Sekunden × 3,6. Das Mittel in Bewegung gewichtet Zeit. Median und P90/P95/P99 gewichten jedes akzeptierte Bewegungsintervall einmal und interpolieren bei Rang (n−1) × q. Unregelmäßiges Sampling beeinflusst diese Verteilung. Das Maximum ist das höchste akzeptierte Einzelintervall. Gerätegeschwindigkeit und geglättete Profilanzeige sind andere Messgrößen. |
| Schnellster voller Kilometer | Minimale Bewegungszeit über genau 1.000 m zusammenhängender akzeptierter Fahrt. Zeitverlauf innerhalb jedes Fixpaares linear nach Distanz interpolieren. Sowohl Start als auch Ende eines optimalen Fensters können zwischen zwei Fixes liegen. Bei linearem Verlauf genügt es, Kandidaten mit einem Fix an mindestens einem Rand zu prüfen. |
| Kilometersplits | Separat vom gleitenden Kilometer ab Aktivitätsbeginn die kumulierte akzeptierte Strecke in feste Abschnitte zerlegen. Die Zeit eines Intervalls anteilig zuordnen. Die letzte Zeile darf ein Rest sein. |
| Höhe und Gelände | Nach Quellenprüfung, Spitzenfilter, Glättung und distanzbasierter Abtastung segmentweise Gewinn/Verlust mit adaptiver Hysterese aufsummieren. Netto = letzte minus erste verlässliche Profilhöhe. Höhenbereich = Maximum minus Minimum. Beide sind in Metern. Steigung = 100 × Höhendifferenz / horizontale Basis, ab 50 m im selben Profilsegment. Höhengewinn je Bewegungsstunde = Höhengewinn in Metern × 3.600 / Bewegungssekunden, bei positiver abgedeckter Höhenstrecke. VAM pro Anstieg benötigt dessen eigene Dauer. |
| Abdeckung | Profilabdeckung = horizontal abgedeckte Profilstrecke / gewertete Fahrstrecke. Anteil gemessener GPS-Höhen an allen Fixes und Profilabdeckung sind getrennte Größen. Der Profilzähler `validCount` enthält gescreente Eingangshöhen, bevor auf das Distanzraster umgerechnet wird. |
| Geografie | Die größte Entfernung bezieht sich auf den Beginn der akzeptierten Fahrt. Geradlinigkeit = Luftlinie / Fahrstrecke × 100, nur mit positiver Fahrstrecke und zusammenhängender auswertbarer Route. Eine Schleife kann 0 % ergeben. |

Die Zeit- und Prozentwerte sind flüchtige Analyseergebnisse. Für JSON-v1-Backups werden weiterhin die gespeicherten Aktivitäten exportiert.

## 9. Datenquellen und Versionen ab Web 0.14.0

**Versionswahl.** Eine abgeschlossene Aktivität ohne `analysisVersion` verwendet `web-0.13.1`. Neue Webfahrten starten mit `web-2.0`. Eine Vorschau übergibt die Zielversion ausdrücklich an `analyze`. Die Auswahl bestimmt Eingangsprojektion und Filterung für Tourdetail, Pro-Analyse, Wochenstatistik und Wrapped einschließlich Worker. Gezeichnete Rohstrecken und GPX verwenden weiterhin die bisherige Streckenrepräsentation. Ergebnisse werden aus den Eingangsdaten erzeugt. Ein zusätzlich gespeicherter Vorher-/Nachher-Bericht dient der Nachvollziehbarkeit. Künftige Änderungen an Zahlen oder Parametern benötigen eine neue Algorithmuskennung und Regressionstests für die bisherigen Kennungen.

**Rohbeobachtung.** `rawCapture.format = 1` und `observations` bilden die neue optionale Erweiterung des JSON-v1-Ride. `sequence` ist die Empfangsreihenfolge ab null innerhalb einer Aktivität. `timestamp` (Browser) und `receivedAt` (Systemuhr bei Empfang) sind Unix-ms. In `gps` stehen Breite/Länge in Grad, Höhe, horizontale und vertikale Genauigkeit in Metern, Tempo in m/s und Bewegungsrichtung in Grad. Null bezeichnet einen fehlenden numerischen Wert. Nichtendliche Zahlen sind für JSON verlustfrei als „NaN“, „Infinity“ oder „-Infinity“ gekennzeichnet. Ein negativer Sensorwert bleibt im Original erhalten. `state` dokumentiert den Aufnahmestatus beim Callback. Während einer Pause ist der Watcher beendet. Pausen, Fortsetzungen und Abschluss sind über die vorhandenen Pausenintervalle, Fahrtgrenzen und Statusfelder nachvollziehbar. Aktive native Altimeterbeobachtungen werden mit eigener Quelle, Zeit, Druck und Genauigkeit kopiert.

**Projektion.** Bei V2 ist ein fehlender oder nichtpositiver Sensorzeitstempel unbrauchbar. Der Empfangszeitpunkt bleibt ein eigener Wert. Die historische Punktliste kann wie bisher Empfangszeit als Ersatz enthalten. Ein Altbestand ohne Rohspur wird ausschließlich aus seinen gespeicherten Punkten ausgewertet. Beim Fortsetzen einer Altaktivität gibt `legacyPointCount` an, wie viele Anfangspunkte nur in der historischen Repräsentation vorliegen. V2 verarbeitet diesen Präfix gefolgt von allen neuen Rohbeobachtungen. Eine fehlende ursprüngliche GPS-Höhe lässt sich aus einem früher fusionierten Punkt nicht rekonstruieren.

**Position und Zeit.** Beide Versionen verwenden die in Abschnitt 8 beschriebenen Regeln und den Haversine-Abstand mit Erdradius 6.371.000 m. V2 erkennt direkt aufeinanderfolgende gleiche Positionen mit gleichem Sensorzeitpunkt als doppelte Fixes. Sie bleiben in der Rohspur und erzeugen keine zusätzliche Intervallgrenze. Eine gleiche Position zu einem späteren Zeitpunkt kann Stillstand belegen. Ungültige Koordinaten, ungeeignete Genauigkeit, Zeitrücksprünge, Pausen, mehr als 30 s, mehr als 150 m oder mehr als 100 km/h trennen die Messstrecke. Die Standardbewegungsgrenzen bleiben 0,8 m und 1,5 km/h.

**Adaptive Driftprüfung.** Der zusätzliche V2-Test gilt für ein Hin-und-zurück-Muster aus drei benachbarten Fixes. Das Gerät muss innerhalb der Fahrt mindestens einmal ≥ 1 m/s gemeldet haben. Für alle drei Fixes müssen gemeldete Tempi im Bereich [0; 0,3) m/s und positive horizontale Genauigkeiten vorliegen. Beide Seiten müssen ohne Gerätegeschwindigkeits-Veto plausible Bewegungsintervalle sein. Ihre Längen dürfen höchstens dem Minimum aus 20 m und den drei Genauigkeitsangaben entsprechen. Der Abstand vom ersten zum dritten Fix darf höchstens ein Drittel der kürzeren Seite betragen. Eine überlappende manuelle Pause schließt den Test aus. Unter diesen Bedingungen wird ein andernfalls als bewegt gewertetes Intervall als Stillstand mit Grund `stationary-drift` ausgewiesen. Fehlende oder dauerhaft null meldende Geschwindigkeit erlaubt diese Zusatzentscheidung nicht. Eine echte enge Kehre mit falsch gemeldeter Nullgeschwindigkeit kann ununterscheidbar bleiben.

**Höhe und Tempo.** Ein verfügbarer GPS-Höhenwert und eine frische native Höhe mit bekannten Unsicherheiten werden mit Gewichten 1/σ² fusioniert. GPS-Unsicherheiten unter 0,5 m werden für die Gewichtung auf 0,5 m begrenzt. Die Rohwerte bleiben erhalten. Das Höhenprofil verwendet die vorhandene adaptive Spitzenprüfung im lokalen Umfeld (Schwelle mindestens 8 m, sonst 1,8 × gemeldete Unsicherheit), eine distanz- und zeitbegrenzte Glättung, 25-m-Abtastung und segmentweise Hysterese. Der Tempoverlauf nutzt zentral einen Rangfilter über höchstens fünf benachbarte Bewegungsintervalle (bei gerader Fenstergröße oberer Zentralwert). In V2 trennen auch unterbrochene Bewegungsketten das Glättungsfenster. Statistik und Streckensumme verwenden die akzeptierten Intervalle vor dieser visuellen Glättung.

**Qualität und Replay.** V2 liefert pro Eingang einen Verweis auf Rohbeobachtung oder Altpunkt, den Status Anker/Bewegung/Stillstand/verworfen und einen Entscheidungsgrund. Anker beginnen einen Abschnitt ohne messbares Vorgängerintervall. Ein verworfenes Intervall sagt nichts über die spätere Eignung seines Endpunkts als neuer Anker aus. Der Höhenstatus erklärt Nutzung, fehlende/ungeeignete Höhe, Stillstand, Positionsfehler, Duplikat oder Spitze. `rawHeight` beschreibt unabhängig davon die Verfügbarkeit der ursprünglichen GPS-Höhe. Aktivitätsqualität zählt Status und Gründe. `usableFraction` ist (Bewegung + Stillstand) / Anzahl aller Eingänge, bei leerer Fahrt null. Sie misst die Ausbeute klassifizierbarer Intervalle und ist keine kalibrierte Positionswahrscheinlichkeit. `points`, `scan.cls`, `intervals`, `speedProfile` und `elevationProfile` liefern zugehörige Projektionen für spätere Werkzeuge. Für laufende Zeitbilanzen ist der Auswertungszeitpunkt ein zusätzlicher expliziter Eingang.

**Speichern und Rückkehr.** Vorschau liest beide Versionen auf demselben lokalen Ride. Erst die Übernahme schreibt Versionswahl, Revisionsnummer und Vergleichswerte. Lesen, Vergleich mit dem Stand bei Vorschau und Schreiben erfolgen in einer IndexedDB-Transaktion. Zwischenzeitliche Änderungen, Löschung oder Transaktionsabbruch verhindern die Übernahme. Die letzte Übernahme lässt sich durch Rückkehr zur gespeicherten vorherigen Version widerrufen. Messpunkte, Rohspur, Pausen, Datum und ID bleiben erhalten. Bei knappem Speicher oder Verlust des Browserprofils dient der vorhandene manuelle JSON-Export als portable Sicherung. Das neue Rohformat ist optional. Importe mit unbekannter Berechnungsversion oder unlesbarer Rohstruktur werden als übersprungen gemeldet.

## 10. Diagnostics, Replay und Export ab Web 0.15.0

### Gemeinsame Versuchseingabe

Die Diagnose eines abgeschlossenen Rides verwendet einen historischen Punktpräfix und danach alle vorhandenen Rohbeobachtungen in Empfangsreihenfolge. Ein Rohpunkt wird mit der vorhandenen Sensorprojektion der Data Engine verarbeitet. Referenz und Versuch erhalten dieselbe Beobachtungsfolge. Die Referenz verwendet web-2.0 mit 30 s maximalem Abstand und 80 m maximaler horizontaler Ungenauigkeit. Der Versuch unterstützt web-0.13.1 und web-2.0, Zeitlücken von 1 bis 180 s und Genauigkeitsgrenzen von 1 bis 200 m. Ein Versuch erzeugt eine eigene Instanz des Rechenkerns. Die aktive Auswertung der Fahrt und die Datenbank werden weder vom Labor noch vom Replay geschrieben.

Die alte Version erhält im Labor auch dann die gemeinsame Eingangsfolge, wenn die historische Kompatibilitätsliste ursprünglich einzelne Callbacks ausgelassen hat. Daher kann die Laborspalte für web-0.13.1 von der regulären historischen Auswertung abweichen. Den Ausgangswert der regulären Auswertung zeigt weiterhin die vorhandene Neuberechnungsvorschau im Tourdetail.

### Messpunkt, Karte und Diagramme

- Jede Zeile entspricht einem Quelleintrag einschließlich verworfener Fixes und Duplikate. Der Inspektor zeigt die Nummer ab 1. Export und interne Verweise zählen ab 0. Der Zeitabstand in Sekunden ist die Differenz zum **unmittelbaren** Quelleintrag. Auch null und negative Differenzen sind diagnostisch relevant. Intervallstatistik und Histogramm verwenden ausschließlich positive endliche Differenzen.
- Die Distanz zum Vorpunkt ist die Haversine-Distanz zwischen zwei gültigen Koordinatenpaaren. Das Positionsintervalltempo beträgt Abstand × 3,6 / positive Sekunden. Gerätegeschwindigkeit, aus Position berechnetes Tempo und geglättetes Tempo haben unterschiedliche Quellen. Die kumulierte Fahrstrecke wächst ausschließlich in Bewegungsintervallen der gewählten Berechnung.
- Die gefilterte Geschwindigkeit stammt aus dem segmentierten Rangfilter des Kerns. Die gefilterte Punkthöhe stammt aus der strecken- und zeitbegrenzten Glättung nach der Spitzenprüfung, **vor** der 25-m-Abtastung. Für fehlende Werte gibt es weder eine Ersatzhöhe noch eine Ersatzgeschwindigkeit. Bei einem Altpunkt ist die gespeicherte Höhe möglicherweise bereits fusioniert. Der Quelleintrag bleibt einzeln einsehbar.
- Die Punktabdeckung zählt endliche Quellhöhen und verfügbare nichtnegative Gerätegeschwindigkeiten mit der Zahl aller Quelleinträge als Nenner. Das Abdeckungsdiagramm zeigt je Punkt 0, 1 oder 2 verfügbare Kanäle. Die Anzahl verwertbarer Profilhöhen folgt der Höhen-Engine. Mittel und Median der horizontalen Genauigkeit verwenden endliche nichtnegative Angaben. Der Anteil verworfener Punkte ist verworfen / alle Quelleinträge. Akzeptierte Eingänge beenden ein Bewegungs- oder Stillstandsintervall. Anker werden separat gezählt.
- Die Ortsansicht ist eine lokale Projektion mit Längenskalierung über den Kosinus der mittleren Breite. Entfernungen werden weiterhin geodätisch im Rechenkern bestimmt. Die Quellspur kann auch Positionsausreißer enthalten. Die gefilterte Linie verbindet ausschließlich akzeptierte Bewegung. Zeitlücken und Pausen erhalten Markierungen an den beobachteten Rändern. Es gibt keine geografischen Positionen für das unbeobachtete Innere eines Zeitraums. Punkte mit mehr als 20 m gemeldeter Ungenauigkeit erhalten eine eigene Ebene. Die Grenze dieser Anzeige ist unabhängig vom Ablehnungsfilter.
- Diagramme verwenden die Punktnummer als Abszisse. Verteilungen zeigen Kategorien oder Intervallklassen. Die Zeitverteilung folgt der Bilanz aus Abschnitt 8. Eine widersprüchliche Bilanz wird gekennzeichnet. Eine erfasste Pausensumme ohne Zeitgrenzen ist keiner bestimmten Stelle auf der Karte zuordenbar.

### Replay-Zeit

Die abspielbare Folge enthält positive, endliche, nicht rückläufige Sensorzeiten. Binäre Suche liefert die letzte Beobachtung mit Zeit ≤ Cursorzeit, bei Gleichstand die letzte in Empfangsreihenfolge. Beobachtungen ohne verwendbare Zeit bleiben per Punktnummer auswählbar. Der Cursor läuft von der frühesten bekannten Fahrt-/Beobachtungszeit bis zum letzten bekannten Ende. Bei normalen Zwischenzeiten bleibt der letzte Fix sichtbar. Lage und Geschwindigkeit werden dabei nicht interpoliert. Manuelle Pausen haben Vorrang; eine Zeitlücke wird anhand des folgenden verworfenen Intervalls angezeigt. Vor dem ersten Fix gibt es keinen beobachteten Ort. Änderungen des Wiedergabefaktors beeinflussen nur die Darstellung. Seitenwechsel, manuelle Punktwahl und verborgener Tab stoppen die Wiedergabe.

### Lokale Dateiformate

| Format | Inhalt und Interpretation |
|---|---|
| JSON | UTF-8, Kennung `format: "velox-diagnostics"`, numerisches `schema: 1`. `ride` enthält die einzelne gespeicherte Fahrt vollständig mit Status, Pausen, Kompatibilitätspunkten, verfügbarer Rohspur und eventuell vorhandener Berechnungshistorie. `version` und `parameters` beschreiben den exportierten Versuch. `rows`, `stats`, `summary` und `stops` enthalten Punktentscheidungen, aggregierte Qualität, Zusammenfassung und Stoppgrenzen. `fromIndex/toIndex` in Stoppereignissen verweisen auf die projizierten Punkte über `rows[].pointIndex`. |
| CSV | UTF-8, Kommatrennung, CRLF, Feldnamen in der Kopfzeile. Je Quelleintrag eine Zeile mit Versuchskennung, Parametern, Quellindex, Zeit, Koordinaten, Genauigkeiten, Richtung, Höhen, Geschwindigkeiten, Abstand, kumulierter Distanz, Entscheidungen sowie Stopp- und Lückenangaben. Fehlende Werte sind leere Felder. Numerische Werte verwenden den Dezimalpunkt. Ortsnamen und frei eingegebene Tourennamen sind keine CSV-Felder. |
| GPX | GPX 1.1, WGS84, UTC-Zeit pro Punkt soweit darstellbar. Eigene `trkseg` für zusammenhängende akzeptierte Bewegung. Stillstandsunterbrechungen, Pausen und Lücken begrenzen die Segmente. Ohne Bewegung bleibt der Track leer. GPX ist ein Geometrieexport und eignet sich nicht zur vollständigen Wiederherstellung einer Diagnose. |

In den Zeilen bezeichnet `i` den Index in der gemeinsamen Eingangsfolge und `pointIndex` den Index nach versionsabhängiger Duplikatbehandlung. Bei Quelle `gps` ist der Rohindex `i − legacyPointCount`. `time` und `receivedAt` sind Unix-ms, Koordinaten und Richtung Grad, Höhen/Abstände/Genauigkeiten Meter, Geschwindigkeiten km/h, Intervall- und Lückendauern Sekunden. JSON verwendet null für fehlende abgeleitete Werte. Unveränderte Sensorrepräsentationen stehen unter `ride.rawCapture`. Ein Diagnoseexport enthält genaue private Standorte und wird nur durch die betätigte Download-Schaltfläche erzeugt.

### Diagnose-JSON Revision 2

Im Archiv die Fahrt öffnen, im Diagnosezentrum bei Bedarf einen Laborversuch einstellen und **JSON** wählen. Die UTF-8-Datei enthält den gerade angezeigten Versuch. Die Datenbank-Sicherung verwendet weiterhin ihre eigene Kennung `app: "VELOX"` und das Array `rides`. Das maschinenlesbare Schema beschreibt alle Pflichtfelder der Diagnose-Revision 2, deren Typen, erlaubte Versionen und Parametergrenzen. Gespeicherte Originaldatensätze dürfen zusätzliche Felder enthalten. [JSON Schema 2020-12](diagnostics-export.schema.json) · [Synthetische Beispieldatei](../tests/fixtures/diagnostics-synthetic.json)

| Bereich | Wie ein Leser die Werte zuordnet |
|---|---|
| Identität | `format` ist `velox-diagnostics`, `schema` ist 1. Ein früher Phase-3-Export ohne `revision` entspricht Revision 1. Er enthält bereits Fahrt, Zeilen, Statistiken, Stoppindizes, Zusammenfassung und Versuchsparameter. Neue Ausgaben setzen `revision: 2`. Für unbekannte Hauptformate die Auswertung anhalten, für Erweiterungen zusätzliche Felder tolerieren. |
| Version | `activeVersion` bezeichnet die im Archiv aktive Berechnung, bei fehlender Versionskennung die historische Standardversion. `version` und `parameters` bestimmen ausschließlich die exportierte Rechnung. Referenz und Versuch können dieselbe Version mit verschiedenen Parametern verwenden. |
| Original | `ride` enthält alle gespeicherten JSON-Felder der einzelnen Fahrt einschließlich möglicher Metadaten und Versionshistorie. Bei Format 1 der Rohspur steht der historische Präfix in `ride.points.slice(0, legacyPointCount)`, danach folgen `ride.rawCapture.observations` in Empfangsreihenfolge. Die übrigen Kompatibilitätspunkte würden die Rohspur doppelt zählen. Ohne Rohspur steht nur `ride.points` zur Verfügung. |
| Rohbeobachtung | `sequence` zählt ab 0 innerhalb der Rohspur. `timestamp` ist die vom Gerät gemeldete Zeit, `receivedAt` die Empfangszeit in Unix-ms. `gps` enthält die sieben Geolocation-Felder. Latitude/Longitude und Heading sind Grad, Altitude und beide Accuracy-Felder Meter, Speed **m/s**. Fehlend ist `null`, nicht endliche Sensorzahlen sind die Zeichenfolgen `NaN`, `Infinity` oder `-Infinity`. Ein optionaler nativer Höhensample enthält Zeitpunkt, Höhe, Unsicherheit und Druck in kPa. |
| Entscheidung | `rows[i]` enthält genau einen Eingang. `status` ist Anker, Bewegung, Stillstand oder verworfen, kodiert als `anchor/moving/stopped/rejected`. `reason` liefert den maschinenlesbaren Grund, etwa `duplicate`, `accuracy`, `clock`, `pause` oder `gap`. Er betrifft meist das eingehende Intervall. Ein nach einer Lücke empfangener Fix kann Ausgangspunkt der nächsten Bewegung sein. `pointIndex` kann bei entferntem Duplikat fehlen (JSON-null). |
| Punktwerte | `heightM` und `rawKmh` beziehen sich auf die Quelle. `inputHeightM`, `inputHeightAccuracyM` und `inputHeightSource` beschreiben den Eingang des Höhenfilters einschließlich verfügbarer Barometerfusion. `rawHeightState` dokumentiert die GPS-Höhenmeldung, `heightStatus` die Entscheidung des Höhenfilters. Bei alten Versuchen kann beides null sein. `filteredHeightM` ist die geglättete Punkthöhe. `stepM/deltaS/positionKmh` verwenden benachbarte Quellzeilen. `filteredKmh` ist der lokale Median im Geschwindigkeitsprofil. |
| Gewertete Spur | `trackSegments` ist ein Array von Linien aus nullbasierten **Zeilenindizes**. Koordinaten stehen in `rows[i].lat/lon`. Jede Linie getrennt zeichnen. `fromPoint` verweist auf den projizierten Anfangsindex eines Bewegungsintervalls. `acceptedDistanceM/acceptedDurationS` geben dessen tatsächlichen Beitrag an, `cumulativeM` die Summe bis zur Zeile. Nur bewegte Intervalle tragen bei. |
| Ereignisse | `stops` und `gaps` geben Anfang/Ende als Zeilenindizes und Unix-ms sowie die Dauer in Sekunden an. `stopId` zählt ab 1 in `stops`; seine Zuordnung in den Zeilen beginnt beim ersten Intervallende. Zeitlich bekannte manuelle Pausen stehen in `ride.pauseIntervals` (historisch auch `ride.pauses`) mit `startedAt/endedAt` oder `start/end` in Unix-ms. Replay verwendet das halboffene Intervall vom Start einschließlich bis zum Ende ausschließlich. Ein offenes Ende reicht bis zum Auswertungshorizont. Eine alte reine Pausensumme hat keine rekonstruierbaren Orts- oder Zeitgrenzen. |
| Qualität | `stats` zählt Quellen, Anker, akzeptierte und verworfene Zeilen, Rohwertabdeckung, Gründe und lange GPS-Lücken. `coverage` je Zeile zählt vorhandene endliche Quellhöhe und endliches nichtnegatives Gerätetempo (0–2). Quellhöhenabdeckung ist `stats.heights / stats.total`, mit dem Nenner 0 undefiniert. Das Höhenprofil hat seinen eigenen Gültigkeitstest. `intervalBins` zählt nur positive Zeitabstände bis einschließlich 1, 2, 5, 30 Sekunden sowie darüber. `metrics.quality` beschreibt versionsabhängige Punktentscheidungen. `intervalQuality` und `intervalRejections` enthalten die Intervallbewertung der Analyse und ihre Zähler. |
| Zeit und Geschwindigkeit | `metrics.time` verwendet Sekunden, `movingRatio` den Anteil an der Zeit ohne manuelle Pause (0–1). `stoppedSeconds` ist die gesamte Restzeit ohne Bewegung innerhalb der Aktivzeit. Für eine disjunkte Bilanz Bewegung, GPS-Stillstand, manuelle Pause, GPS-Lücke und ungeklärte Zeit addieren. `unlocatedPauseSeconds` ist bereits in der Pause enthalten. Bei zeitlich widersprüchlichen Altbeständen bleibt `unknownSeconds` null. `speed` enthält km/h, ungewichtete Intervallperzentile, Sekunden je Geschwindigkeitszone und Sekunden für den schnellsten vollen Kilometer. Das obere Limit der offenen letzten Zone ist null. `maxSpeed` ist das höchste gewertete Intervalltempo. |
| Höhe, Gelände, Geografie | Höhen, Höhenänderung, Genauigkeiten und Distanzen in Metern, `climbPerHour` in m/h, Steigungen in Prozent. `elevation.samples` ist das segmentweise geglättete und neu abgetastete Profil mit interpolierter Zeit und Lage. Ein Segmentwechsel unterbricht die Linie. `terrain.gradeSeries` enthält die Messbasis über Distanzposition, Fensterende, Gewicht und Segment. `gradeBands[].distance` und `gradeTerrain` sind Meter, `gradeDistribution` und `geography.routeStraightness` Prozent. `stopStatistics` bezieht sich auf erkannte Stopps ab zehn Sekunden. `kilometers` enthält kumulative Kilometersplits einschließlich gekennzeichneter Teilstrecke. |

#### Einen Export unabhängig lesen

Eine optionale lokale Lab-Seite kann eine ausgewählte Datei mit `JSON.parse(await file.text())` lesen und gegen das mitgelieferte Schema prüfen. Die folgenden Zeilen laufen auch ohne VELOX und ohne Bibliothek direkt als Node-Skript im Repository. Mit Revision 1 sind Quellzeilen und Zusammenfassung auswertbar, für die zusätzlichen Segment- und Zeitprüfungen wird Revision 2 benötigt.

```js
const { readFileSync } = require("node:fs");
const data = JSON.parse(readFileSync("tests/fixtures/diagnostics-synthetic.json", "utf8"));
if (data.format !== "velox-diagnostics" || data.schema !== 1 || data.revision !== 2)
  throw new Error("Dieses Beispiel liest VELOX Diagnostics 1, Revision 2.");

const meter = data.rows.reduce((sum, row) => sum + (row.acceptedDistanceM ?? 0), 0);
const lines = data.trackSegments.map(indices => indices.map(i => {
  if (!Number.isInteger(i) || i < 0 || i >= data.rows.length || data.rows[i].i !== i)
    throw new Error("Ungültiger Verweis auf eine Quellzeile.");
  return [data.rows[i].lon, data.rows[i].lat];
}));
console.log(meter.toFixed(1), lines.length, data.stats.rejected); // 196.0 3 3
```

Für einen Algorithmusvergleich zwei Exporte mit identischer Eingangsfolge und identischen Pausendaten verwenden, Versuchsparameter und Versionen mit ausgeben. Für eine eigene Neuberechnung bei der originalen Eingangsfolge beginnen. Bei großen Dateien die Größe vor dem Einlesen prüfen und die Oberfläche während des Parsens bedienbar halten. Daten im Arbeitsspeicher verarbeiten, frei eingegebene Felder als Text anzeigen. Schon Zeit, Koordinaten und Tourname können eine Person erkennen lassen. Das mitgelieferte Beispiel enthält ausschließlich konstruierte Punkte am Äquator. Die unabhängige Prüfung mit lokal installiertem `jsonschema` lautet `python tests/validate-diagnostics-export.py`.

## Phase 4 · Analytics

### Zeiträume und Nenner

Die Web-Analyse verwendet die im Archiv aktive Rechenversion jeder Fahrt. Der Dashboard-Einstieg übernimmt das bereits berechnete Fahrtergebnis. Laufaktivitäten sowie laufende und pausierte Aufzeichnungen erscheinen außerhalb der abgeschlossenen Fahrradstatistik. Historische Fahrradfahrten ohne Status bleiben lesbar. Darstellung, Filter und Vergleiche schreiben keine Aktivitätsdaten.

Das lokale Startdatum ordnet die **gesamte Fahrt** genau einem Kalendertag zu, auch bei einem Datumswechsel unterwegs. Wochen beginnen montags. Für Tages-, Wochen-, Monats- und Jahresgrenzen gilt die lokale Zeitzone des auswertenden Geräts. Ein individueller Zeitraum reicht von Mitternacht des ersten Tages bis ausschließlich Mitternacht nach dem letzten Tag. Dadurch sind auch Tage mit 23 oder 25 Stunden korrekt. Ungültige Grenzen ergeben eine Eingabemeldung. Das Diagramm zeigt belegte Kalendergruppen. Ein fehlender Balken steht für einen Zeitraum ohne gespeicherte Fahrt.

| Wert | Grundlage |
|---|---|
| Distanz, Bewegungszeit | Summe der gewerteten Bewegungsintervalle. Ein beobachteter Stillstand kann eine gemessene Null ergeben. Fahrten ohne einziges gültiges Intervall liefern keinen Beitrag zum Distanzmittel. |
| Ø Fahrtempo und Ø Fahrtdistanz | Summe Distanz in Metern × 3,6 / Summe Bewegungszeit in Sekunden bzw. Summe Distanz / Anzahl Fahrten mit gültigem Intervall. Bei Nenner null ist das Ergebnis unbekannt. |
| Höhengewinn und Höhenverlust | Summe über Fahrten mit positiver, innerhalb eines Profilsegments vermessener Höhenstrecke. Der Höhenzähler im Dashboard nennt den Anteil auswertbarer Fahrten. Eine ebene, auswertbare Strecke kann 0 m beitragen. |
| Zeitverteilung und Bewegungseffizienz | Disjunkte Teile sind Bewegung, GPS-Stillstand, manuelle Pause, GPS-Lücke und ungeklärte Zeit. Bewegungseffizienz ist die Bewegungszeit geteilt durch die Aktivzeit ohne manuelle Pause. Bei widersprüchlichen alten Pausenangaben entfällt das Verteilungsdiagramm. |

### Neue Kennzahlen pro Aktivität

| Kennzahl | Definition und Einschränkung |
|---|---|
| Über mehrere Intervalle bestätigtes Fahrtempo (km/h) | Für jedes zusammenhängende Fenster aus mindestens drei akzeptierten Bewegungsintervallen und mindestens fünf Sekunden das kleinste Intervalltempo bestimmen. Die größte dieser Untergrenzen ist das gestützte Tempo. Stillstand, Pause und Lücke trennen Fenster. Ein einzelner hoher Intervallwert kann die Zahl nicht festlegen. Ohne gültiges Fenster bleibt sie leer. Die Bestätigung beschreibt die Wiederholung innerhalb der GPS-Daten. Die physische Spitzengeschwindigkeit kann abweichen. |
| Mittel, Median, P90/P95/P99 | Bewegungsmittel aus Summen. Median und Perzentile beruhen auf den ungewichteten akzeptierten Intervallgeschwindigkeiten. Das Geschwindigkeitsprofil verwendet den vorhandenen lokalen Medianfilter. Die Verteilung der Geschwindigkeitszonen summiert die **Dauer** der Intervalle. |
| Pace, Kilometer und Gleichmäßigkeit | Durchschnittspace in min/km aus Bewegungssekunden × 1000 / Distanz in Metern. Splits teilen Randintervalle anteilig. Der schnellste durchgehende volle Kilometer folgt der gleitenden 1000-m-Regel des Kerns. Gleichmäßigkeit ist die relative Populationsstandardabweichung der Bewegungszeiten aller vollständigen, vom Start gezählten Kilometersplits in Prozent. Ab zwei vollen Kilometern berechenbar. Ein kleinerer Wert bedeutet gleichmäßigere Kilometerzeiten. |
| Stopps | Anzahl, längste und mittlere Dauer der zusammenhängenden erkannten Stillstände ab zehn Sekunden. Ø Dauer ist Summe ihrer Sekunden / Anzahl. Die Zeitleiste verwendet die Originalzeit der Intervallgrenzen, jeder Stopp ist auf der Karte anwählbar. |
| Anstiege, Abfahrten, mittlere Steigungen | Grundlage sind geglättete, segmentweise berechnete Steigungen über mindestens 50 m. Bergauf und bergab werden ab ±1,5 % getrennt nach gewerteten Metern gemittelt. Einzelerkennung nutzt die vorhandene Anstiegsregel, für Abfahrten mit umgekehrtem Vorzeichen. Mindestens 150 m und 8 Höhenmeter, bis 100 m Unterbrechung innerhalb des Profils, Gegengefälle über 3 % beendet den Anstieg. Profilbruch oder fehlende Steigungsfenster trennen Abschnitte. |
| Dauer und VAM | Für jeden Abschnitt liefert das resampelte Profil Anfang, Ende und verstrichene Dauer. Geschätzte Abschnittshöhenmeter sind die Summe aus Steigung × zugehöriger Schrittweite / 100. VAM = positive Abschnittshöhenmeter × 3600 / Abschnittssekunden, in m/h. Lokaler Stillstand kann in der Dauer enthalten sein. VAM und Höhengewinn je Bewegungsstunde einer ganzen Tour verwenden verschiedene Nenner. |
| Rundfahrt, Geradlinigkeit und Umwegfaktor | Ab 500 m durchgehend auswertbarer Fahrstrecke gilt eine Rückkehr auf höchstens 5 % der Fahrdistanz, maximal 100 m, als mögliche Rundfahrt. Eine Hin- und Rückfahrt kann das ebenfalls erfüllen. Geradlinigkeit = Luftlinie / Fahrstrecke × 100. Umwegfaktor = Fahrstrecke / Luftlinie. Bei null Luftlinie oder interner Lücke bleibt der Umwegfaktor unbekannt. Die maximale Entfernung vom Start bleibt eine separat beobachtbare Größe. |

### Diagramme, Austausch und Grenzen

Im Tourdetail stehen Tempo, Höhe, Steigung, akkumulierte Distanz, akkumulierte Höhenmeter, einzelne Bergabschnitte und horizontale GPS-Genauigkeit als Profile bereit. Zeit- bzw. Distanzachse, Ausschnitt, Zoom und Tastatur-/Touch-Auswahl wirken auf die Darstellung. Die Karte markiert die passende Koordinate. Zeit und Lage im resampelten Höhenprofil sind interpoliert. Punkte beiderseits einer Datenlücke werden getrennt gezeichnet. Der Höhengewinnverlauf verwendet dieselbe Hysterese wie die Endsumme und übernimmt den kumulierten Betrag am Beginn des nächsten Segments. Das Genauigkeitsprofil verwendet Sensorzeit und gemeldete Genauigkeit in Metern. Die Quellwertabdeckung zählt gemeldete Werte pro Quelleingang, die Messintervallverteilung positive Abstände in den fünf Bins des Diagnosevertrags. Für synthetische Wiederholungen stehen Tastaturauswahl, Zoom, Kartenmarker, Gruppierung, Tourvergleich, Offline-Reload und unveränderte Archivdaten im Browsertest.

Seit 0.16.0 ergänzt der JSON-Export optional `metrics.activity` mit den neuen Kennzahlen und einzelnen Bergabschnitten. Felder, Datentypen und Nullwerte stehen im Schema. Frühere Dokumente der Revision 2 behalten ihre Gültigkeit. Ein ungeeignetes oder fehlendes Höhenprofil liefert keine VAM. Die App leitet Leistung, Schräglage und Beschleunigung ohne geeignete Messgrundlage weiterhin nicht ab. [JSON-Schema](diagnostics-export.schema.json) · [Synthetischer Export](../tests/fixtures/diagnostics-synthetic.json) · [Gerätevalidierung](VALIDATION.md)

## Phase 5 · Persönliches Streckennetz

Explorer 2 (Web 0.17.1) beschreibt **beobachtete Fahrkorridore**. Die Referenzgeometrie stammt aus den eigenen Fahrten. Sie kann auch einen bislang unkartierten Weg abbilden. Regelmäßig nahezu deckungsgleiche Fahrspuren, höhengetrennte Überführungen und getrennte Fahrbahnen innerhalb der GPS-Streuung können ohne unabhängige Referenz mehrdeutig bleiben.

### Von der Fahrt zum Netz

1. Berücksichtigt werden archivierte Fahrradaktivitäten mit gültiger Startzeit, abgeschlossenem Status oder bei alten Datensätzen einem bekannten Ende. Jede Fahrt wird mit ihrer aktiven Version über `Core.scanRide` ausgewertet. Nur positive, akzeptierte Bewegungsintervalle liefern Länge. Ein unterbrochener Lauf beginnt eine neue Geometrie. Stillstand, Pause, verworfene Intervalle und Datenlücken erzeugen keine Verbindung.
2. Die Auswertung sortiert nach Fahrtbeginn und bei Zeitgleichheit deterministisch nach Importherkunft und ID. Ein lokaler SHA-256-Fingerabdruck erfasst den Fahrtbeginn und die geordneten gültigen Positionen mit streng steigender Zeit. Bei Rohbeobachtungen bildet der Explorer die Kompatibilitätsspur des Recorders nach, einschließlich Empfangszeit bei fehlender gültiger Sensorzeit. Alte und neue Importe derselben Folge erhalten denselben Schlüssel, auch wenn optionale Sensorfelder fehlen. Leere Spuren berücksichtigen zusätzlich die Herkunfts-ID. Andere Fahrtbeginne, gekürzte Exporte oder unabhängig aufnehmende Geräte können getrennte Einträge ergeben. Die gewählte repräsentative Kopie liefert Version und Pausendaten. Ein getrennter Rechenschlüssel umfasst Version, Ende, Pausen und die tatsächlich verwendete Quelle einschließlich Genauigkeit und Gerätetempo. Änderungen daran lösen die passende Neuberechnung aus. Unabhängige Wiederbefahrungen mit veränderten Zeitstempeln zählen erneut. Bei gleichzeitig überlappenden Aufzeichnungen verschiedener Geräte ist die Reihenfolge der Touren maßgeblich.
3. Innerhalb eines zusammenhängenden Laufs bündelt der Kern kurze Intervalle bis zum Erreichen von 32 m. Änderungen der Genauigkeitsklasse unterbrechen den Block. Ein lokaler Richtungswechsel über 90° trennt den Block vor der Vereinfachung. Die übrigen Messungen behalten einen Zwischenpunkt, wenn die Abweichung von der Sehne über 1,25 m oder die Abweichung der gemessenen Zeit von der linearen Zeit entlang der Fahrmeter über 250 ms liegt. Die Prüfung wird auf beiden Teilstücken wiederholt. Geometrie und Vergleich verwenden erdfeste kartesische Koordinaten auf einer Kugel mit Radius 6.371.000 m. Der metrische Suchraum bleibt auch am Datumswechselmeridian zusammenhängend. Die ursprüngliche Intervalllänge wird auf Teilstücke bis 10 m verteilt. Zeitpunkte auf den repräsentativen Teilstücken sind linear interpoliert.
4. Ein räumlicher Hash indexiert die Mittelpunkte der kurzen Referenzkanten in 24-m-Würfeln. Die Suche prüft die eigene Zelle und 26 Nachbarn. Für jeden Kandidaten werden Richtungsübereinstimmung in beiden Fahrtrichtungen, projizierte **Längsüberlappung** sowie seitlicher Abstand an beiden Enden der Überlappung berechnet. Zusätzlich löst der Kern für jede Toleranz den Schnitt einer geraden Beobachtung mit dem Zylinder um die Referenzachse. Die quadrierte Querentfernung ist entlang der Beobachtung eine quadratische Funktion. Deren Radiusdurchgänge und die Längsgrenzen teilen die Beobachtung. Dadurch kann derselbe GPS-Schritt auf bereits bekannte und neue Geometrie entfallen. Ein gemeinsamer Kreuzungspunkt ohne passenden Richtungsverlauf liefert keine Überlappung.
5. Die erste räumlich passende Beobachtung ohne Kandidaten verankert einen neuen Abschnitt. Für die sichere Wiederzuordnung gelten maximal 12° Richtungsabweichung und eine seitliche Toleranz von 65 % der kleineren Abschnittsgenauigkeit, begrenzt auf 2–3,5 m. Eine unbekannte Genauigkeit setzt 2 m. Bis 28° wird ein äußerer Suchkorridor geprüft. Sein Radius ist das Maximum aus sicherer Toleranz plus 3 m und der auf 20 m begrenzten Quadratwurzel der Summe beider quadrierter Genauigkeitsangaben. Fehlt eine Angabe, gilt sichere Toleranz plus 3 m. Nur der äußere Korridor wird bei größerer Messunsicherheit breiter. Er kennzeichnet plausible Wiederholungen als ungeklärt. Die Radiusregel ist eine synthetisch geprüfte Heuristik ohne statistische Konfidenzzusage. Zwei konkurrierende Kandidaten mit weniger als 1 m Abstandsunterschied, ein Sprung zwischen aufeinanderfolgenden Zuordnungen von über 3 m oder eine gemeldete Genauigkeit über 20 m führen ebenfalls zu ungeklärter Strecke. Solche Beobachtungen sind in der Qualitätsebene sichtbar. Der Algorithmus erweitert mit ihnen das gesicherte Netz nicht.
6. Das Netz speichert pro Referenzkante Lage beider Enden, Sehnenlänge, Eingangsgenauigkeit und Besuche. Ein Besuch enthält Fahrtverweis, Richtung, abgedecktes Teilintervall und interpolierte Zeitgrenzen. Aufeinanderfolgende Teile desselben Durchgangs werden zusammengeführt. Bei einem Wechsel des zeitlichen Verlaufs bleiben zusätzliche Stützstellen auf der Referenzkante erhalten. Ein bisheriger Endpunkt wird zur Stützstelle, wenn die neue gemeinsame lineare Interpolation dort um mehr als 1 ms abweicht. Angezeigte Teilzeiten sind interpoliert. Das Aufteilen an den tatsächlichen Besuchsgrenzen liefert für jeden sichtbaren Teilabschnitt seine Befahrungshäufigkeit, zugehörigen Touren und den ersten/letzten Zeitpunkt in der Auswahl. Eine Rückfahrt im selben Aktivitätsdatensatz kann so die Häufigkeit erhöhen.

### Kennzahlen, Filter und Zeitleiste

| Anzeige | Definition |
|---|---|
| Gewertete Fahrtstrecke | Summe der akzeptierten Bewegungsintervalle aller ausgewählten, deduplizierten Fahrten. Sie zerfällt bis auf Rundung in neu befahrene, wiederholt befahrene und ungeklärte Meter. |
| Einzigartige Wege | Summe der geometrischen Längen der von der Auswahl abgedeckten Referenzteile. Mehrere Besuche desselben Teils erhöhen seine Häufigkeit. |
| Neu und wiederholt befahren | Fahrmeter, die erstmals einen Abschnitt verankern bzw. einem bereits vorhandenen Abschnitt zugeordnet sind. Für die Einstufung zählt die ganze vorausgehende Archivgeschichte, auch vor dem Filterbeginn. Die gefahrenen Meter und die Länge der vereinfachten Referenzgeometrie können leicht voneinander abweichen. |
| Befahrungshäufigkeit und Heatmap | Anzahl zusammenhängender Durchgänge pro Teilabschnitt innerhalb der Auswahl. Die Heatmap kodiert diese Anzahl über Linienfarbe und -breite. Das Diagramm summiert **Weglänge** je Häufigkeitsklasse. |
| Netzwachstum und Entdeckungen | Kumulierte neue Referenzlänge seit Beginn der Auswahl, gefahrene Neumeter oder Anzahl erstmalig verankerter Teilstücke je Tour, Monat oder Jahr. Die Stückzahl hängt von der geometrischen Aufteilung ab. Sie zählt keine amtlichen Straßen. |
| Räumliche Abdeckung | Anzahl unterschiedlicher erdfester 250-m-Würfel, die von der ausgewählten Referenzgeometrie auf positiver Länge durchquert werden. Jede Kante wird an Zellgrenzen geschnitten. Das Maß beschreibt besuchte Rasterzellen. Es liefert weder eine Flächengröße in km² noch einen Prozentsatz aller existierenden Wege. |

Kalenderfilter arbeiten mit dem lokalen Startdatum der Fahrt und schließen den letzten ausgewählten Tag ein. Die Zeitleiste begrenzt zusätzlich das chronologische Archiv bis einschließlich der gewählten Tour. Eine Einzelaktivität kann unabhängig davon gefiltert werden. Die Offlinekarte verwendet eine lokale Projektion mit korrigierter Ost-West-Skalierung und Längengradumbruch. Metrische Berechnungen erfolgen im erdfesten Raum. Bei weit auseinanderliegenden Regionen ist die Bildschirmdarstellung verzerrt. Kartenfarbe, Legende, textliche Abschnittsauswahl und Diagramme beziehen sich auf denselben Filterstand.

### Speicherung, Datenschutz und Wiederherstellung

IndexedDB `velox-local` Version 2 ergänzt den Store `explorer`. Der vorhandene Store `rides` behält Inhalt und Schlüssel. Der zweite Store enthält die Archivrevision und einen vollständig ersetzbaren Netzstand. Der Worker liest Fahrten und Revision aus einer gemeinsamen Momentaufnahme. Beim Speichern vergleicht er die Revision innerhalb der Schreibtransaktion. Ein konkurrierender Archivwechsel löst einen neuen Versuch aus. Bei ausgeschöpftem Speicher kann der berechnete Stand für die laufende Sitzung angezeigt werden.

Eine unveränderte Revision mit aktueller Netzversion lädt direkt den gespeicherten Stand. Beim Wechsel von Netzversion 1 auf 2 ersetzt der Explorer ausschließlich den abgeleiteten Netzstand. Bilden die bisherigen Fahrten weiterhin einen identischen chronologischen Präfix, werden nur neue Touren abgeglichen. Änderungen innerhalb des Präfixes, frühere Importe und eine andere Netzversion führen zur vollständigen Neuberechnung. Löschen und Bearbeiten entfernen den alten Netzstand in derselben Transaktion wie die Fahrtänderung. Andere offene Explorer-Tabs werden über einen lokalen Broadcast benachrichtigt. Die Schaltfläche **Neu berechnen** erzwingt den Aufbau aus dem Archiv. Der Fahrten-Backup enthält die Quellen, aus denen sich das Netz wiederherstellen lässt.

Der Explorer zeichnet lokal mit Canvas und verwendet weder Online-Routing noch Straßenkacheln. Der Einstieg von der Startseite und die aus einem Netzabschnitt geöffnete Tour benötigen keine Übermittlung des Kartenausschnitts. Die zusätzliche Straßenkarte lässt sich ausdrücklich laden und zeigt die OpenStreetMap-Attribution. Die bestehenden Bedingungen für Leaflet, CDN und öffentliche Kartenkacheln gelten bei Nutzung dieser Option. Öffentliche Bewegungsspuren und private GPS-Testdateien werden durch dieses Paket nicht erzeugt.

## Phase 6 · Wrapped Live und Annual

Seit Web 0.18.0 verwenden beide Ansichten denselben Berichtskern `wrapped-report.js` (Berichtsversion 1). Eine lokale Sitzung liest Fahrten, Archivrevision und Explorer-Stand in einer IndexedDB-Transaktion. Sie verwendet einen zur Revision passenden Stand von Explorer 2 oder baut ihn mit dessen regulärer Implementierung aus den Quellen auf. Für jede vom Explorer gewählte repräsentative Fahrt liefert die gespeicherte Version der Data Engine einmal die Eingangskennzahlen. Die Sitzung hält anschließend kompakte Fahrtsummen und das Netz für weitere Zeitfilter bereit. Ein Worker übernimmt die Auswertung. Browser ohne Worker verwenden dieselbe Sitzung im Hauptthread. Der frühere Jahresvergleich bleibt für historische Rechentests verfügbar.

| Anzeige | Rechenregel |
|---|---|
| Tourenzahl und Zeiträume | Eine abgeschlossene, deduplizierte Fahrradaktivität zählt auch ohne verwertbares Intervall. Das lokale Startdatum bestimmt die Kalenderzuordnung. Die gesamte Tour zählt zum Starttag. |
| Distanz, Bewegung, Durchschnitt | Analytics aggregiert gewertete Meter und Sekunden. Die mittlere Tourenlänge verwendet die Zahl der Touren mit auswertbaren Intervallen. Das Bewegungstempo entspricht der summierten Distanz geteilt durch die summierte Bewegungszeit. Gemessener Stillstand kann null ergeben. Fehlende Messgrundlage erscheint als Strich. |
| Höhengewinn und -verlust | Beide Summen kommen aus den berechneten Höhenprofilen der Touren mit positiv abgedeckter Höhenstrecke. Die Abdeckung wird als Zahl der geeigneten Touren ausgewiesen. |
| Neu, wiederholt, ungeklärt | Fahrmeter aus den drei Zuordnungskategorien des Explorers. Die Vorgeschichte außerhalb des Berichtszeitraums zählt zur Entscheidung. Netzwachstum ist die hinzugekommene geometrische Referenzlänge. Die Kurve kumuliert das Wachstum seit Beginn der Auswahl. |
| Häufigste Wege und Karte | Die Häufigkeit zählt bestätigte Durchgänge im Zeitraum pro überdecktem Referenzteil. Die hervorgehobene Länge summiert alle Stücke mit der größten Häufigkeit ab zwei Durchgängen. Der Leser kann zu den beteiligten Touren wechseln. Die Annual-Zeitleiste zeigt in diesem Jahr hinzugekommene Stücke bis einschließlich des gewählten Monats. |
| Aktivität und Meilensteine | Diagramme zeigen Fahrmeter, Tourenzahl und Netzwachstum je aktivem Tag (kurze Auswahl) oder Monat sowie die Tourenzahl an allen sieben Wochentagen. Der aktivste Monat hat die größte positive Distanz, Gleichstände innerhalb eines Mikrometers erscheinen gemeinsam. Die längste Tour benötigt positive Distanz, bei Gleichstand erscheint die erste. Der Zählmeilenstein ist die höchste erreichte Tourennummer aus 1, 5, 10, 25, 50, 100 innerhalb der Auswahl. |
| Live-Vergleich | Monats-, Jahres- und benutzerdefinierte Bereiche beginnen um lokale Mitternacht und enden spätestens mit dem aktuellen Kalendertag. Der vorherige Bereich umfasst unmittelbar davor dieselbe Zahl lokaler Kalendertage. Zeitumstellungen können die Dauer in Stunden ändern. Für das gesamte Archiv entfällt der Vorperiodenvergleich. |
| Annual und Time Machine | Die aktuelle Jahresvorschau ist ab 1. Dezember freiwillig zugänglich und bleibt auch im Export gekennzeichnet. Am 1. Januar ist das Vorjahr vollständig verfügbar. Time Machine vergleicht auf Wunsch einzelne frühere Jahre mit messbarer Distanz. In der Vorschau umfasst jedes Vergleichsjahr denselben Kalenderabschnitt bis einschließlich desselben Monats und Tages. |

**Typ und Jahrestitel.** Gezählt wird der Anteil neuer Fahrmeter an allen eindeutig neuen oder wiederholten Metern. Voraussetzung sind mindestens zwei Touren, positive zugeordnete Distanz und höchstens ebenso viele ungeklärte wie zugeordnete Meter. Ab 60 % lautet der Typ „Spurensuche“ mit „Das Jahr der neuen Wege“, bis einschließlich 40 % „Wiedersehen“ mit „Das Jahr der vertrauten Wege“. Dazwischen stehen „Wechselspiel“ und „Das Jahr der Abwechslung“. Fehlt die Grundlage, entfällt das Typkapitel und die Schlusskarte heißt „Mein Tourenjahr“. Die Farben und Höhenlinienmuster sind grafische Gestaltung. Sie enthalten keine Vergleichswerte anderer Personen. Tempo-, Leistungs- oder Rangziele fließen nicht in die Regeln ein.

**Archiv und Exporte.** Beim Öffnen eines abgeschlossenen Jahres mit Touren speichert die App den Jahresbericht im bestehenden lokalen Explorer-Store unter einem separaten Jahresschlüssel. Er enthält die lokale Karte und Tourenverweise, Erstellungszeit, Zeitzone, Berechnungsversionen und Archivrevision. Beim erneuten Öffnen bleibt die gespeicherte Fassung lesbar. Ein geänderter Archivstand ist sichtbar. Eine bewusst ausgelöste Neuberechnung prüft die Revision in der Schreibtransaktion und erhält die vorherigen Vergleichssummen. Bei Speichermangel kann der Bericht nur in der Sitzung verfügbar sein. Vorschauen bleiben flüchtig. Das Löschen einer Fahrt entfernt potenziell betroffene Jahresberichte und spätere davon abhängige Entdeckungen in derselben Transaktion. Das vollständige Löschen entfernt sämtliche Berichte. Das Fahrten-Backup sichert die Quellen zur Neuberechnung. Lokale Jahresstände gehören nicht zum JSON-v1-Backup.

Für PNGs zeichnet die App eine neue Fläche aus einer begrenzten Liste von Jahreskennzahlen. Die Jahresgrafik zeigt Jahr, Distanz, längste Fahrt und aktivste Monate. Die Sammelkarte zeigt Jahr, Typ bzw. neutralen Titel, Tourenzahl und Netzwachstum. Beide kennzeichnen die Vorschau. Die lokale Präsentation kann Namen, Zeitpunkte und Karten zeigen. Diese Felder erreichen die Exportfläche nicht. Speichern und Systemfreigabe sind getrennte, freiwillige Aktionen. Die Wrapped-Karte arbeitet offline. Wer den Jahrgang auf einer Straßenkarte sehen möchte, wechselt zur bestehenden persönlichen Routenkarte und kann dort die externe Grundkarte ausdrücklich laden.

## Phase 8 · Gemeinsame Anzeige in Web 0.19.0

Home und das ungefilterte Analytics-Dashboard verwenden dieselben abgeschlossenen Fahrradtouren und dieselbe Aggregation. Die Quellidentität des Explorers enthält den Startzeitpunkt. Für die Übersicht genügt daher der aufwendige Quellvergleich bei übereinstimmenden Startzeiten. Unterschiedliche Wege mit identischer Startzeit bleiben unterscheidbar. Original und Importkopie zählen für die Übersicht einmal, im Archiv bleiben beide Datensätze zugänglich. Die Tourenzahl umfasst auch abgeschlossene Touren ohne auswertbares Intervall. Distanz und Bewegungszeit setzen ein akzeptiertes Intervall voraus, der Aufstieg einen auswertbaren Höhenverlauf. Ein Gedankenstrich kennzeichnet fehlende Abdeckung.

Während der Aufnahme umfasst **Zeit ohne Pause** die seit dem Start verstrichene Zeit abzüglich manueller Pausen. Sie kann GPS-Stillstand und Empfangslücken enthalten. **Ø Geschwindigkeit** verwendet ausschließlich die Bewegungszeit der zentralen Data Engine. Das aktuelle Tempo verwendet eine plausible frische GPS-Geschwindigkeit oder das letzte klassifizierbare Positionsintervall. Im Pausenzustand, vor dem ersten Fix oder nach Ablauf der Lückengrenze bleibt das Feld offen. **Letzte gemessene Höhe** bezeichnet die gemeldete Höhe des letzten Streckenpunkts.

Die Versionen der gespeicherten Fahrtanalyse, des Explorer-Netzes, des Diagnoseexports und der Sicherungsdatei gelten weiter. Ein Abschluss sichert die Fahrt vor der optionalen Wetterangabe. Diese Ergänzung prüft den gespeicherten Stand in derselben Schreibtransaktion, damit eine zwischenzeitliche Bearbeitung oder Löschung wirksam bleibt. Ein Web Lock schützt die Aufnahme einschließlich Pause und Wiederherstellung zwischen Fenstern derselben Herkunft. Browser ohne Web Locks benötigen für die Aufnahme ein einzelnes geöffnetes VELOX-Fenster. Der lokale JSON-Export umfasst auch im Fahrradarchiv ausgeblendete Altaktivitäten.
