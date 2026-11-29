# VELOX ANALYZE – Rechenvertrag

Stand der Webregeln ist 0.13.1. Native Abweichungen sind im Plattformabschnitt beschrieben.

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
