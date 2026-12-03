# Phase 3.5 · Praktische Validierung der Web-Aufzeichnung

**Stand der Evidenz.** Die automatisierten Tests prüfen definierte Eingaben, Rechenregeln, Replay und lokale Speicherung. Für die folgenden Feldversuche liegen in diesem Paket keine Geräteergebnisse vor. Ein Desktop-Browser mit mobilem Fenstermaß liefert keinen Nachweis für GPS-Empfang, Safari-Hintergrundbetrieb oder Akkulaufzeit. [Rechenvertrag](ANALYSIS_SPEC.md) · [Roadmap und frühere Paketberichte](PRODUCT_VISION.md)

## Ausgangspunkt aus dem Vergleich mit Aura Velo

| Gemeldeter Wert | VELOX | Aura Velo | Prüfbare Frage |
|---|---:|---:|---|
| Aufzeichnung / Bewegung | 1:23:33 / 50:28 | 1:14:25 / 50:16 | Die Aufzeichnungsdauern unterscheiden sich um 9:08. Start, Ende und gemeinsame Zeitfenster aus den Originalzeiten bestimmen. |
| Distanz | 9,18 km | 8,65 km | 530 m bzw. 6,13 % bezogen auf Aura. Drift, unterschiedlich lange Aufzeichnung und tatsächlich gefahrene Bögen getrennt auswerten. |
| Mittel / Median / Maximum | 10,9 / 10,5 / 43,9 km/h | 10,3 / 9,9 / 24,4 km/h | Rohmeldung, Positionsintervall, lokale Glättung, P95/P99 und Dauer der Spitze an derselben Stelle vergleichen. |
| Gewinn / Verlust | 123 / 124 m | 118 / 117 m | Verfügbare Höhenquellen, Segmentgrenzen, Abdeckung und Summierung prüfen. |
| Tiefster / höchster Punkt, größte Steigung | 128 / 169 m, 19,3 % | 138 / 171 m, 11,9 % | Höhenbezug, Unsicherheit, Messbasis und Startposition des Steigungsfensters erfassen. |
| Größte Startentfernung | 2,22 km | 2,22 km | Die Übereinstimmung eines gerundeten Einzelwerts lässt den Verlauf offen. |
| Stopps / längster Stopp | 29 / 4:51 | 13 / 8:21 | Zusammengehörige und fragmentierte Standzeiten gegen eine unabhängige Ereignisliste prüfen. |

Aus der VELOX-Gesamtdauer minus Bewegungszeit ergeben sich 33:05. Gegenüber den gemeldeten 23:05 für Stand und Lücken bleiben 10:00 ohne Zuordnung. Für eine Zuordnung braucht es Pausengrenzen oder die gespeicherte Pausensumme. 2.971 von 3.973 entsprächen 74,78 % Höhenabdeckung bei eindeutigem gemeinsamem Nenner. Die Differenz von 1.002 ist keine Zählung eines bekannten Verwerfungsgrundes. 1,26 Sekunden je Intervall, rund 433 Positionen je Kilometer und 2,31 Meter je Position sind abgeleitete Größen. Empfangsfolge, tatsächliche Zeitabstände, abweichende Zählweise und Stillstand können die Interpretation verändern. Der Originalexport der Vergleichsfahrt fehlt. Ein exakter Versatz, die zehn Minuten und die einzelne Tempospitze bleiben offen.

## Ablauf einer Messreihe

1. Eine freiwillige, unkritische Teststrecke verwenden, etwa eine vermessene Runde auf zugänglichem Gelände. Als Referenzen eignen sich markierte Distanz, ein vorhandenes kalibriertes Messrad, bekannte Höhenpunkte und eine unabhängige Stoppuhr. Referenz, Kalibrierung, Höhenbezug und Ableseunsicherheit festhalten. Ein zweiter Tracker liefert einen zusätzlichen Vergleich.
2. Vor dem Start Prüffrage, Referenz, erwartete Ereignisse, Zeitfenster und zulässige Abweichung festlegen. Für eine erste Serie pro Bedingung möglichst drei Wiederholungen mit derselben Halterung durchführen. Datum/Uhrzeit lokal protokollieren, veröffentlichte Berichte mit anonymen Laufkennungen versehen.
3. Uhren abgleichen, die Restabweichung notieren. Beginn, Ende, Stand, manuelle Pause und Bedienwechsel über eine zweite Person oder eine Zeitmarke im Stillstand protokollieren. Geräte vor der Bewegung befestigen, Einstellungen nur im Stand ändern. Tests funktionieren bei gewöhnlichem Tempo, kurze Abschnitte auch zu Fuß.
4. Parallelfahrten auf dasselbe Zeitfenster beschränken. Ganze Aufzeichnungen zusätzlich getrennt berichten. Fehlende Randintervalle und Fenstergrenzen markieren. Bei zwei Geräten Positionen in einem zweiten Durchlauf tauschen. Bei zwei Apps auf einem Gerät dokumentieren, welche im Vordergrund war.
5. Lokal exportieren, Ausgangsdatei unverändert aufbewahren, bei Bedarf Prüfsumme bilden. Vergleichsrechnungen ausschließlich mit Kopien ausführen. Ein Bericht kann Abweichungen, Dauer und Gerätezustand ohne Ortsdaten enthalten. Private Start-/Zielorte, Wohn- und Schulwege sowie genaue Zeitprofile gehören weder ins Repository noch in öffentliche Fehlerberichte.

## Messaufgaben und Auswertung

| Aufgabe | Aufbau | Auswertung und Entscheidung |
|---|---|---|
| Lage und Drift | Gerät für fünf Minuten an einem bekannten Punkt ruhen lassen, einmal bei freier Sicht, einmal bei Abschattung. Optional einen langsamen Rundgang direkt anschließen. | Radialfehler gegen Bezugspunkt, Median/P95, gemeldete horizontale Genauigkeit, gewertete Stillstandsmeter und falsche Bewegungszeit berichten. Ohne bekannte Referenz nur Streuung und Drift ausweisen. |
| Distanz und Richtungswechsel | Markierte Runde in beiden Richtungen, zusätzlich kurze Kurve, Kehrtwende und langsames Rollen. Rundenzählung und Referenzlänge festhalten. | Differenz in Metern und Prozent pro Runde und gesamt. Trace lokal gegen Referenz und Auslassungen prüfen. Filteränderungen dürfen echte kurze Bewegungen nicht systematisch entfernen. |
| Geschwindigkeit | Gleichmäßige Abschnitte zwischen zwei Marken, Dauer mit unabhängiger Uhr. Kurze Beschleunigung und Halt bei normalem Tempo. | Referenzmittel aus Distanz/Zeit mit dem Mittel desselben Abschnitts vergleichen. Quellenabdeckung, Rohmaximum, Intervallmaximum, Median und P95/P99 ausweisen. Für die Bestätigung einer einzelnen Spitze ist eine zeitlich aufgelöste Referenz nötig. |
| Höhe und Steigung | Wiederholte Auf-/Abstiege zwischen bekannten Höhenpunkten, zusätzlich eine ebene Runde. Höhenbezug und Barometerverfügbarkeit erfassen. | Nettoänderung, Gewinn/Verlust, Referenzdifferenz und Streuung. Unterschiedliche Höhenbezüge nur für relative Änderungen nutzen. `coveredM`, gültige Höhen, Lücken, Fensterbasis und ungeeignete Extremwerte mitberichten. |
| Stopps und Pausen | Geplante Halte von 5, 10, 30 und 120 Sekunden, sehr langsame Bewegung und separate manuelle Pause. | Beobachtete und erkannte Ereignisse je einmal zuordnen, z. B. vorab ±3 s Grenztoleranz. Treffer, verpasst, zusätzlich, Fragmentierung und Dauerfehler berichten. Kurze Halte unterhalb der 10-s-Regel separat aufführen. |
| Qualität und Rechenversion | Identischer Export für gespeicherte Version, Standardversuch und genau eine geänderte Filtergrenze. Zusätzlich Altfahrt ohne Rohspur prüfen. | Summen, Quellen, akzeptierte Punkte, Lücken, Höhenabdeckung und Rollen der Nenner vergleichen. Vorher/nachher mit Referenz und wiederholten Läufen vergleichen. Jede Änderung an den Rohdaten, Überbrückung eines Segmentbruchs oder Doppelzählung ist ein Fehler. |

**Bewertung.** Abweichungen mit Vorzeichen und Betrag, je Wiederholung und als Median/Spanne berichten. Referenzunsicherheit und Auflösung begrenzen die Aussage. Ein Feldlauf mit fehlender Referenz, unbekanntem Zeitversatz oder zu kleiner Stichprobe bleibt beschreibend. Eine Filteränderung braucht reproduzierbar geringere Fehler in der vorab festgelegten Messaufgabe und bestandene Gegenproben für Kurven, langsame Bewegung und Lücken. Die Aura-Werte sind keine Sollwerte für die Filter.

## Geräte-, Hintergrund- und Akkumatrix

Jede Zeile ist eine **offene Geräteprüfung**. Mindestens Safari-Tab und installierte PWA auf iPhone und iPad getrennt protokollieren. Beim iPad das konkrete Modell und seine GPS-Fähigkeit festhalten. Eine später getestete native App erhält eine eigene Zeile mit eigener Versionskennung.

| Zustand | Handlung und Beobachtung |
|---|---|
| Vordergrund und Berechtigung | Genauen bzw. eingeschränkten Standort, Ablehnen und späteres Erteilen ausprobieren. Zeit bis zum ersten Fix, Genauigkeit, UI-Erklärung und Wiederaufnahme prüfen. |
| App-Wechsel / Sperre | Definierte Reihenfolge, z. B. fünf Minuten Vordergrund, fünf Minuten anderer Tab bzw. andere App, fünf Minuten Sperrbildschirm, fünf Minuten nach Rückkehr. Wechselzeit markieren. Empfangsintervalle, letzte/erste Beobachtung und ausgewiesene Lücke prüfen. Wake Lock und Energiesparmodus getrennt festhalten. |
| Offline und Wiederherstellung | Nach initialer Installation Netz trennen, weiter aufzeichnen, pausieren, neu öffnen, abschließen und lokal exportieren. Kontrollierter Neustart und verringertes Speicherbudget mit ausschließlich synthetischer Testfahrt. Dauerhafte Quelle, Versionskennung, sichtbare Fehler und Lücken nach Wiederanlauf kontrollieren. |
| Energie | Gleiche Dauer (z. B. 60 Minuten), Temperatur, Displayhelligkeit, Montage, Netz-/Stromsparzustand und Ladezustandsbereich. Je Zustand mit/ohne Aufzeichnung wiederholen, Reihenfolge wechseln, kein Laden während des Laufs. Differenz in **Akkuprozentpunkten je Stunde** sowie Streuung angeben. Kurze Läufe und grobe Prozentanzeige erlauben keine belastbare Verbrauchsschätzung. |

**Protokoll je Lauf.** Laufkennung, Gerät und Funk-/GPS-Ausstattung, OS/Safari-/PWA-Version, App- und Algorithmusversion, Filterparameter, Berechtigungen, Display-/App-Zustand, Dauer, Wetter/Abschattung, Referenz und Unsicherheit, Akkustand vorher/nachher, Anzahl Quellen/Intervalle, Abdeckung, Lücken, gemessene Abweichung, Ergebnis und offene Frage. Statuswerte sind „geplant“, „gemessen“, „nicht auswertbar“ und „wiederholen“. Solange die Geräteprüfung fehlt, bleibt die jeweilige Plattformzusage offen.

## Automatisierter Kontrolllauf

`node --test tests/*.test.js` prüft die deterministischen Rechen- und Anwendungsregeln. `python tests/validate-diagnostics-export.py` prüft lokal das JSON-Schema und die Beispieldatei. `python tests/offline-recalculation.py` verwendet lokales Chromium und Playwright für Offline-Neustart, Import, Vorschau/Rücknahme, Indexwahl, Karten- und Diagrammbedienung, Laborparameter, Replay und Downloads. Das Programm vergleicht die gespeicherte Fahrt vor und nach der Diagnose und beobachtet Netzanforderungen. Die Übergabe an eine Geräteprüfung benötigt einen anonymisierten Ergebnisbericht und eine nachvollziehbare Laufkennung.

## Offene Feldreihe für das persönliche Streckennetz

Eine freiwillige Messreihe kann einen kurzen Rundkurs mit unabhängig bekannter Weglänge, Gegenrichtung, Abzweig, Querung und zwei tatsächlich getrennten Parallelwegen verwenden. Die relevanten Teilstrecken vorab kennzeichnen, die Bedienung im Stand durchführen und keine privaten Start-/Zielorte ins Repository übernehmen. Varianten mit freier Sicht und Abschattung getrennt protokollieren. Mindestens drei Durchläufe je Richtung mit dokumentiertem Gerät, Gerätemontage, Explorer-Version und Genauigkeitsabdeckung vorsehen.

Pro Referenzabschnitt bekannte, neue und ungeklärte Meter ausweisen. Falsch zusammengeführte Meter auf getrennten Wegen, falsch getrennte Meter auf derselben Strecke, Abweichung der einzigartigen Weglänge und Fehler der Befahrungszählung getrennt berichten. Ein hoher Anteil ungeklärter Meter kann eine geringe Fehlzuordnung vortäuschen. Die synthetischen Schwellen sind Ausgangswerte. Erst Messungen auf echten Geräten können zeigen, welche Trennschärfe am jeweiligen Ort erreichbar ist.

## Befund zur älteren JSON-v1-Sicherung und synthetische Gegenprobe

Die unabhängige Untersuchung meldet 3.973 Positionen, 9,658 km ungefilterte Positionsdistanz und ein typisches Messintervall von einer Sekunde. Für die horizontale Genauigkeit wurden 11,90 m Median, 26,22 m P95 und 111,52 m Maximum angegeben. Die maximale Sensorgeschwindigkeit lag laut Untersuchung bei 24,44 km/h. Im Export waren dem Bericht zufolge keine manuellen Pausen gespeichert. Im verfügbaren Arbeitsbereich lag das Original für Phase 5.1 nicht vor. Die Werte sind Angaben aus dem Untersuchungsbericht.

Die gemeldete Rohdistanz übersteigt die frühere VELOX-Anzeige von 9,18 km um 478 m. Die frühere Spitze von 43,9 km/h liegt um 19,46 km/h über dem gemeldeten Sensormaximum. Die Datenquellen für Gerätetempo und Tempo aus Positionsabstand und Zeit sind verschieden. Eine Zuordnung der Spitze zu einem bestimmten Intervall, eine Ursache für die Distanzdifferenz und eine Erklärung der offenen zehn Minuten setzen die Originalzeitreihe und die genaue Berechnungsversion voraus.

Der reproduzierbare Test in `tests/explorer.test.js` erzeugt 3.973 künstliche Positionen auf einem ebenen Referenzweg mit 9.430 m Soll-Länge. Eine zweite Beobachtung erhält seitliche sinusförmige Abweichungen bis 8 m, kontrollierte Genauigkeitsklassen, Stillstand mit Drift und eine Empfangslücke. Die Fahrtfolge ist frei konstruiert. Geprüft werden Fehler der Netzlänge, ungeklärte Meter, Häufigkeit und der Abgleich der akzeptierten Meter zwischen Explorer, Data Engine, Analytics und Diagnostics. Für die unabhängige Feldprüfung gelten weiterhin die oben beschriebenen Referenz- und Geräteprotokolle.
