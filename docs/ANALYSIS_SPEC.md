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
