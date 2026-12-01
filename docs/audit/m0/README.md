# Milestone 0 Audit und Entscheidungen

Stand: **01.12.2026**. Audit zu [Masterplan V0.2](../../MASTERPLAN_V0_2.md)
und [Arbeitsauftrag](../../MILESTONE_0_FOUNDATION_REUSE_AUDIT.md).

**Das Foundation-/Reuse-Audit ist als Entscheidungsgrundlage abgeschlossen.**
Die Datenbasis und vorhandenen eigenen Core-Systeme sind gut weiterverwendbar.
Kein geprüftes fremdes Projekt liefert einen vollständigen, transaktionssicheren
Retail Core zum unveränderten Einbau. Es gibt konkrete positive Bausteine für
Navigation und Eingabe sowie gezielte Retailmuster. Der Implementierungsplan
führt beide POCs durch gemeinsame Grundlagen und getrennte Abnahmen.

Produktcode, Projektabhängigkeiten, Produktinputs, laufender Build und
Spielstand wurden durch M0 nicht verändert. Auditberichte, private
Quellnachweise, synthetische Schema-/Routingproben und isolierte Robotermodelle
sind neue Auditoutputs. Keine POC-Implementierung, kein Commit/Push und keine
Deployment-/Installationsfreigabe wird aus diesem Abschluss abgeleitet.

Ausgangsrevision: `98a93b086bcaf3dae40b7e4a82c01ab2f6eebb62` plus der vor dem
Audit vorhandene lokale Arbeitsstand. Die Berichte bewerten diese aktuellen
Dateien, nicht ausschließlich den committed HEAD. Historische Nachweise vom
30.11.2026 werden von den neu ausgeführten Prüfungen unterschieden.

## 1. Wichtigste Ergebnisse

**Produktdaten übernehmen, Betriebsregeln ausdrücklich ergänzen.**
427 eindeutige SKU, Prefabzuordnungen und der aufgelöste Referenzbestand sind
bestätigt. Sechs IDs enthalten Unicode-Zeichen, 30 Marken sind leer und Namen
sind nicht eindeutig. 223 Maßfelder sind gegenüber Prefabmetadaten um bis zu
0,5 mm gerundet. Einkaufspreise, Liefergebinde, Nachfrage und operative Rechte
kommen nicht automatisch aus diesen Produktzeilen.

**Originalbestückung ist eine Vorlage, noch kein fertiger Runtime-Slotplan.**
Large enthält 9.524 aktive Produktdarstellungen aus 315 SKU, 461 Regalebenen
und 84 Haken. 139 Produkte liegen außerhalb einer Surface-Hierarchie. Die
geometrische Punktprüfung ist nur eine Kandidatenzuordnung, keine geprüfte
Warenhülle, Kapazität oder dauerhaft gültige Slot-ID. Für POC B wird ein
konkretes Regal mit einer SKU vollständig abgeleitet und abgenommen; der
vollständige Katalog darf daneben bereits vorliegen.

**Reuse First bleibt konkret.** Die elf breineng-Services existieren, aber
CashDeskService ist nicht die Zahlung, Bestell-/Liefer-/Geldänderungen sind
nicht gemeinsam atomar, und Regale werden über Listenpositionen identifiziert.
nasfadev hat keinen fertigen Restocker. Parastore hat im geprüften Stand
keine LLM-freie Engine und keinen endlichen Mengenbestand. nowinoa ist keine
geeignete Runtimebibliothek. Lienowen bleibt mangels Lizenzgrant Konzeptreferenz;
Stockpyl ist ein positiver späterer Optimierungskandidat. Keine dieser Quellen
ersetzt unseren bereits vorhandenen World-/Interaktions-/SQLite-Unterbau.

**Bestehende Autorität und Recovery gezielt erweitern.** PET_HELD ist ein
globaler Slot; mehrere Actors und Container fehlen. Der heutige Save-Codec
setzt Live-Verwahrungen auf sicheren Boden zurück. Eine neue Actor-/Inventory-
und Activity-Speicherung ist daher erforderlich, damit ein getragener Karton
nach Reload weiterhin getragen wird. Nutzbare PetState-/PetMind-Zustände und
Regeln kontrolliert in eine gemeinsame NPC-/Character-Domäne überführen;
vorhandene Autonomie koordinieren, keine parallele Zustandskopie aufbauen.
Hygiene, Harndrang und gegenseitige autonome Sozialhandlungen fehlen.

**Figurenmodell präzisiert:** Actor selbst hat keine Needs. Das Gesamtkonzept
umfasst zwölf vollwertige spielrelevante NPCs mit tiefer individueller Simulation;
Aiko ist eine davon. Einfache Laden-/Straßen-NPCs erhalten begrenzten
Aufgabenzustand, der Spielerroboter seine Steuerung. Rollen wie Kunde und
Angestellte sind unabhängig von dieser Tiefe. POC A beginnt mit Aiko; die
zwölf gehören bereits zum Zielmodell, nicht als zusätzliche POC-Abnahme.

**Navigation und Eingabe sind echte Reuse-Kandidaten.** Recast-Queries
funktionieren im isolierten WASM-Test, auch mit negativen Meterkoordinaten.
Eine erfolgreiche Query kann einen Teilweg liefern; Crowd führt eigene
Positionen. Beides verlangt eine klare Core-Grenze. PointerLockControls ist
ein Eingabebaustein, kein Player-/Inventory-Core. GOAPy liefert im bestätigten
Gegenbeispiel Kosten 3 statt möglicher 2 und wird unverändert verworfen;
PyTrees ist für beide POCs vorerst zurückgestellt.

**Roboter und Arbeitsaktionen sind getrennte Liefergegenstände.** Corebreaker
hat Körper und FPS-Arme, aber nur drei Reset-/Testactions. Beide Probe-GLBs
laden im aktuellen Three.js; Actionfilter, fehlende Bildschirmtextur und
Arbeitskontakte bleiben aufzubereiten. Die Quaternius-Alternative besitzt
tatsächlich 14 Clips einschließlich Idle/Walking. Kein Kandidat liefert den
kompletten Retail-Aktionssatz. Aikos vorhandenes VRM bleibt unverändert.

## 2. Ergebnisdokumente

| Bericht | Ergebnis |
| --- | --- |
| [Core Foundation](CORE_FOUNDATION.md) | Aktuelle Owner/Dateien, sieben Needs gegenüber Bestand, 27 Desktop-Dateien mit Aufrufern, Speicher-/Zeit-/Debuggrenzen und notwendige Refactorings |
| [Retail Reuse](RETAIL_REUSE.md) | Sechs Repository-SHAs, tatsächliche Lizenztexte, elf Primärservices mit Aufrufern und Einzelentscheidungen, Fehler-/Aufwandsvergleich |
| [Assets und Daten](ASSETS_AND_DATA.md) | CSV-/Prefab-/GUID-Closure, Maße, Belegungen, Ebenen/Haken/Kartons/Türen und vorhandene/fehlende Aktionen |
| [Datenmodell](DATA_MODEL.md) | Katalog-/State-Trennung, actorbezogene Verwahrung, Operationen/Preise/Geld, Restore und nach POC gestaffelte Tabellenfamilien |
| [Navigation und Planung](NAVIGATION_AND_PLANNING.md) | Gepinnte Recast-/Zlib-/Three-/PyTrees-/GOAPy-Dateien, Routingprobe, Controllergrenze und konkrete Auswahl |
| [Roboter und Rechte](ROBOT_AND_RIGHTS.md) | Zwei konkret heruntergeladene CC0-Quellen, Rig-/Clipinventar, GLB-/Rendererprobe und differenzierte Verarbeitungs-/Publikationsgrenzen |
| [Implementierungsplan](IMPLEMENTATION_PLAN.md) | Gemeinsame Foundation-Slices, POC A/B, genaue Schutzregressionen, Reihenfolge und noch zu bestätigende Produktregeln |

## 3. Durchgeführte Prüfungen und Grenzen

| Prüfung | Nachweis / Grenze |
| --- | --- |
| Eigener Core | 50 gezielte aktuelle Tests erfolgreich; globale PET_HELD- und Browserimport-Proben; keine neue vollständige POC- oder Coverageabnahme |
| Quellschutz | Abschließender Abgleich gegen `product-source-baseline.json`; nur Dokumentation und private Auditoutputs dürfen hinzukommen |
| Retailquellen | Sechs unveränderliche Commits, 104 tatsächlich gelesene Textdateien; statische Prüfung, keine fremden Projekt-/Installationsscripts oder Retailtests ausgeführt |
| Plattformquellen | 18 Root-Quelldateien mit Blob-/SHA-Nachweis plus zusätzliche Lizenz-/Integrationsdateien im Navigationsbericht |
| Produktdaten | 427 CSV-/Prefabzuordnungen geprüft; inventarisierte Closure 1.125 Dateien, keine fehlende Paketdatei; keine neue 427-SKU-GPU-Abnahme |
| Schema | Acht synthetische In-Memory-Checks unter SQLite 3.50.4; acht Katalog-/24 Zustandstabellen als Entwurfsraum, kein produktiver Importer oder migrierter Save |
| Recast | Drei synthetische Geometriefälle, Export/Import und getrennte Crowd-Bewegungsprobe; kein integriertes Maisonette-/Store-/Stadt-Navmesh |
| GOAPy | Unveränderter gepinnter Pythoncode gegen unabhängige kleine Dijkstra-Referenz; bestätigtes Kosten-Gegenbeispiel, keine POC-KI eingeführt |
| Roboter | Blender 5.3.0 mit deaktivierter Skriptausführung; zwei Corebreaker-GLBs mit Three.js 0.180.0/Chrome/SwiftShader geladen, keine Appfehler; keine kontinuierliche Aktions-/Geräte-/Nutzerabnahme |
| Coverage | Aktuelle CI startet keine Coverage-Messung; 100-%-Gate und Messumfang sind explizite erste Implementierungsarbeit, kein behaupteter heutiger Messwert |

Private reproduzierbare Belege:
[Auditverzeichnis](../../../../lokale-daten/audit/m0-2026-12-01),
[abschließender Integritätsbeleg](../../../../lokale-daten/audit/m0-2026-12-01/audit-verification.json).
Skripte, Rohquellen, DDL-Versuche, Downloads und Screenshots bleiben außerhalb Git.

## 4. Offene Gates vor den betroffenen Umsetzungsschritten

Das Audit trennt untersuchte Lücken von nicht getroffenen Produktentscheidungen:

- Rechte/autorisierter Verarbeitungsweg für neue modellgestützte Analyse oder
  Portierung proprietärer Herstellerquellen; aktuelle Bedingungen und dokumentierte
  Coding-Agent-CLI sind im Rechtebericht differenziert, keine pauschale Freigabe.
- Endgültiger Roboter und zielgerichtet benötigte Actions/Kontakte; keine Annahme,
  dass Rig, Resetclip oder statisches Badezimmer bereits eine fertige Activity ist.
- Gemeinsame Zeit-/Pause-/Offline-Policy und autonomer sozialer Gegenüber.
- Neue Need-Balance/Migrationsdefaults und qualifizierende Sozial-/Zuneigungsereignisse.
- POC-SKU, Einkaufspreis, Gebinde, Start-/Kundenbudget, Lieferzeit und Preisbindung.
- Integrierte Weg-/Tür-/Ankerprüfung und Katalogzulassung an den tatsächlichen
  Core-/Pyodide-/Save-Verträgen; synthetische Schema-/WASMproben ersetzen sie nicht.

Diese Gates sind im Implementierungsplan den jeweiligen Slices zugeordnet.
Sie rechtfertigen weder eine Wiederholung der kompletten Bestandsaufnahme noch
das vorzeitige Implementieren sämtlicher zukünftiger Simulatoren.

**Nächster sinnvoll begrenzter Coding-Auftrag:** F0/F1 aus dem Implementierungsplan:
Regression-/Coveragegrenze und minimale gemeinsame Actor-/Location-/Sessiongrundlage,
mit bestehenden Haushalt-/Saveverträgen. Er wird erst nach gesonderter
Beauftragung begonnen. Der leere Markt und der aktuelle lokale Build bleiben
bis dahin erhalten.
