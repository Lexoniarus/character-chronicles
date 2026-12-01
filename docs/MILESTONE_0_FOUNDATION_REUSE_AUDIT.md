# Milestone 0 Foundation und Reuse Audit

Stand: **01.12.2026**. Audit zu
[Masterplan V0.2](MASTERPLAN_V0_2.md) durchgeführt und als Entscheidungsgrundlage
abgeschlossen. [Ergebnisse und offene Gates](audit/m0/README.md) sowie
[Implementierungsplan](audit/m0/IMPLEMENTATION_PLAN.md) liegen vor.
Keine POC-/Produktimplementierung wurde damit begonnen.

Das Audit klärt, welche vorhandenen Systeme und externen Komponenten die
beiden POCs tragen können. Ergebnis ist eine konkrete Entscheidungs- und
Entwicklungsgrundlage. Dieser Auftrag umfasst keine automatische Umsetzung
des World Core, der POCs oder der nachgelagerten Simulatoren.

Milestone 0 bereitet die Roadmap-Pakete übergreifend vor und enthält deren
Reuse-/Bestandsanalyse. Er ist keine zusätzliche Implementierungsphase und
kein Anlass, dieselbe Prüfung anschließend unverändert zu wiederholen.

## 1. Bekannten Stand übernehmen

Large ist visuell integriert; Paketversion 2.0.1 und 427 Produkt-IDs sind
bereits erfasst. Vorhandene private Kataloge, Exportbelege, Motion-Prüfungen,
Raum-/Core-Verträge und [Integrationsnachweise](room/KONBINI_VISUAL_ACCEPTANCE.md)
werden zuerst abgeglichen. Historische Berichte aus dem alten Aiko-Worktree
sind Quellen, aber keine ungeprüft aktuelle Beschreibung dieses Repositories.

Insbesondere neu zu prüfen sind Betriebsmetadaten und funktionale Anker,
CSV-Feldmapping und Importregeln, Verpackung/Kapazitäten, Roboter und fehlende
Animationen. Bereits akzeptierte Geometrie und funktionierende lokale Arbeit
werden nicht für eine Bestandsaufnahme zurückgesetzt oder neu aufgebaut.

## 2. Arbeitspakete und Ergebnisse

| Prüfung | Konkretes Ergebnis |
| --- | --- |
| Repository und Abhängigkeiten | Aktuelle Owner, Datenflüsse, Verträge und konkrete Erweiterungsstellen für mehrere Actors/Orte |
| Desktop-Altlasten | Klassifikation je Datei/Funktion: erhalten, anpassen, Desktop-spezifisch, später entfernbar; mit Aufrufern und Regressionen |
| Retail-Referenzen | Reuse-Matrix pro relevantem Service mit Commit, Dateipfad, Bedingungen, Engine-Abhängigkeiten und Portierungsaufwand |
| Assetrechte | Trennung von Code-, Daten-, Modell-/Texturrechten und etwaigen Extension-/KI-Verarbeitungsbedingungen je Quelle |
| Produktdaten | Exakte Spalten/IDs, Vollständigkeit, Varianten, Referenzpreise, fehlende Spielparameter und Validierungsregeln |
| SQLite-Katalog und Spielstand | Vorgeschlagenes Schema, Eigentümer, Katalogversionen, IDs, Migration und transaktionale Grenze |
| Marktmetadaten | Warenplätze, Kapazitäten, Pivots, Arbeits-/Kunden-/Kassenanker, Türen und Navigations-/Kollisionsbezug |
| Roboter | Konkretes Corebreaker-Paket, Rechte, Rig, Arme, GLB-Eignung, Kamerawechsel und Lücken gegenüber der benötigten Aktionsliste |
| Aiko-Aktionen | Bestehende Bibliothek gegenüber Kühlschrank, Dusche, Toilette, Freizeit und späterer Arbeit; vorhandene Modelle von fertigen Aktionen trennen |
| Navigation und Entscheidung | PetMind-Abdeckung, Recast/PyTrees/GOAPy-Eignung sowie klare Python-/JS-/WASM-Zuständigkeit |
| Gemeinsame Activities | Ein Ablauf für Intention, Reservierung, Weg, Ausführung, Commit, Abschluss und Abbruch bei verschiedenen Actors |
| Zeit und Wirtschaft | Gemeinsame Zeit-/Pause-/Offline-Regeln sowie offene Budget-, Preis-, Liefer- und Zahlungsentscheidungen |
| Qualität und Developer-Modus | Regression, Coverage-Messumfang/Gate, sichtbare Diagnosen und kontrollierte Testaktionen |

## 3. Reuse-Matrix

Jede untersuchte Komponente braucht folgende Felder:

- Quelle, Repository, Commit, Datei und relevante Funktion/Klasse;
- tatsächlich geltende Lizenz und getrennte Bedingungen eingebundener Assets;
- erfüllte POC-Anforderung und vorhandene eigene Entsprechung;
- Python-/Pyodide-/TypeScript-Verträglichkeit und Engine-Abhängigkeiten;
- Übernahme als Bibliothek, Portierung oder reine Konzeptreferenz;
- Qualität, Fehlerfälle, Persistenz/Idempotenz und Testbarkeit;
- Anpassungsaufwand und begründete Entscheidung: übernehmen, zurückstellen oder verwerfen.

README-Beschreibungen, Beispielbilder und Lizenzlabels allein reichen nicht.
Die im Masterplan genannten Retail-Services sind konkrete Suchziele; deren
Funktion und behauptete Abdeckung sind im Quellcode zu prüfen.
Für ungeklärte Quellen kann das Ergebnis ausdrücklich „zurückstellen“ sein.

## 4. Technische Entscheidungen vor dem Implementierungsplan

Festzuhalten sind mindestens:

1. Wie World, Store und Actor-Verwahrung einen einzigen Warenbestand führen.
2. Wie Orte, Gebäude, Stockwerke und negative Sakura-Meterkoordinaten an den
   bisherigen Room-/World-Vertrag angeschlossen werden.
3. Wie Spieler, Aiko und Kunden dieselbe Activity-/Reservierungslogik verwenden,
   ohne Aikos Pet-/Mind-Zustand zu duplizieren.
4. Wie Routensuche und autoritative Bewegungsvalidierung zusammenarbeiten.
5. Wie Katalogupdates und Spielstand gemeinsam kompatibel bleiben.
6. Wann Waren-, Eigentums- und Geldübergänge verbindlich und dauerhaft werden.
7. Wie zwei Kameramodi dieselbe Roboterposition, Verwahrung und Activity erhalten.
8. Wie bestehende Care-/Offline-Regeln fremdes Ladeninventar respektieren.
9. Welche Ressourcen und sozialen Gegenüber POC A tatsächlich voraussetzt.
10. Wie Zeit, Pause und Wiederanlauf für Haushalt und Markt behandelt werden.

Die im gelieferten Entwurf genannten `catalog.sqlite3` und `state.sqlite3`
sind das bevorzugte Modell zur Bewertung. Konkrete Tabellen und neue
Protokoll-/Schemaversionen werden erst aus den Ergebnissen abgeleitet.

## 5. Abschlusskriterien

- [x] Iststand und relevante vorhandene Nachweise sind aktuell zugeordnet.
- [x] Desktop-Altlasten sind mit begründeter Behandlung klassifiziert.
- [x] Reuse-Kandidaten sind auf Datei-/Commit-Ebene bewertet.
- [x] Rechte und private/öffentliche Liefergrenzen sind pro Quelle festgehalten, ungeklärte Grants ausdrücklich zurückgestellt.
- [x] Produktmapping, Validierung und fehlende Wirtschaftsdaten sind erfasst.
- [x] Datenmodell und Katalog-/Save-Migrationsansatz sind konkret beschrieben.
- [x] Marktanker und Betriebsmetadaten sind zugeordnet oder als Lücke benannt.
- [x] Roboter- und Aiko-Animationsinventar weisen vorhandene und fehlende Aktionen aus.
- [x] Navigations- und Entscheidungsansatz sind begründet abgegrenzt.
- [x] Notwendige Refactorings nennen konkrete Dateien, Owner und betroffene Regressionen.
- [x] Der Implementierungsplan benennt Abhängigkeiten und Abnahmeszenarien für beide POCs.
- [x] Offene Produktentscheidungen und zurückgestellte Quellen sind sichtbar geblieben.

Der Abschluss des Audits dokumentiert Entscheidungen und Bereitschaft zur
Umsetzung. Er gilt nicht als Nachweis, dass die beiden POCs bereits laufen.
Die vollständigen fachlichen POC-Abnahmelisten stehen im Masterplan.
