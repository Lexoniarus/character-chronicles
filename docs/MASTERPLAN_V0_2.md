# Character Chronicles – Masterplan V0.2

Entwicklungsplanung: Autonomous Living, World Core und Supermarket Simulator.
Stand: **01.12.2026**. Vom Nutzer als gemeinsame Planungsgrundlage aufgenommen.

Character Chronicles soll eine zusammenhängende autonome Life-Simulation in
einer japanisch inspirierten Stadt werden. Figuren führen einen eigenen Alltag;
der Spieler handelt als Roboter, zunächst im Haushalt und im Supermarkt,
später auch als Dienstleister und Betriebsleitung. Die Simulatoren teilen
Welt, Gegenstände, Wirtschaft, Zeit und Charakterzustände.

Die Ziele und Entwicklungsgrundsätze dieser Fassung sind die Planungsrichtung.
Genannte Bibliotheken, Modelle, Tabellen und Package-Grenzen bleiben
Evaluierungsentscheidungen. [Milestone 0](MILESTONE_0_FOUNDATION_REUSE_AUDIT.md)
wurde am 01.12.2026 gesondert beauftragt und auditiert. Die
[Ergebnisse und der Implementierungsplan](audit/m0/README.md) konkretisieren
die Kandidatenbewertung und die noch offenen Gates. Die eigentliche
POC-/Produktimplementierung ist weiterhin nicht begonnen.

Der unveränderte gelieferte Text und sein Herkunftsnachweis bleiben lokal:
[Original](../../lokale-daten/planung/masterplan-v0.2-2026-12-01/Original.txt),
[SHA-256 und Quelle](../../lokale-daten/planung/masterplan-v0.2-2026-12-01/SOURCE.json).

## 1. Entwicklungsgrundsätze

- **Reuse First:** Vor Eigenentwicklung konkrete Bibliotheken, Quellmodule,
  Modelle, Animationen und Datenbestände auf Eignung prüfen. Übernahme braucht
  passende Rechte, technische Verträglichkeit und einen nachvollziehbaren Nutzen.
- **Eine World:** Gemeinsame Identitäten und Bestände für Wohnung, Stadt und
  Betriebe; keine unabhängigen Kopien derselben Ware oder Figur.
- **Autonome Charaktere:** Grundversorgung darf keine obligatorischen
  Spielerklicks oder die ständige Anwesenheit des Spielers voraussetzen.
- **Python autoritativ:** Python/Pyodide entscheidet fachliche Zustände.
  Three.js/TypeScript stellt dar, animiert und verarbeitet Eingaben.
- **Physische Handlungen:** Wege, Greifen, Tragen und Benutzen werden sichtbar
  ausgeführt und mit bestätigten fachlichen Übergängen verbunden.
- **Datengetrieben:** Produkte, Objektfähigkeiten, Bedürfnisse, Aktivitäten und
  Preisregeln möglichst über validierte Daten konfigurieren.
- **Gezieltes Refactoring:** Funktionierende Minispiele, Animationen, Dialoge
  und Haushaltsinteraktionen erhalten; Umbauten durch konkrete Abhängigkeiten begründen.
- **Local First:** Für beide POCs weder Cloud-Backend noch kostenpflichtiges
  LLM voraussetzen. SQLite bleibt die lokale Datenhaltungsgrundlage.

## 2. Ausgangsstand und Einordnung früherer Planung

Der Large-Konbini ist bereits als leere feste Einrichtung in Sakura eingebaut.
Die Marktposition wurde am 30.11.2026 akzeptiert. Parkplatz und sechs Stellplätze
bleiben erhalten; [Integration](room/KONBINI_INTEGRATION.md) und
[Prüfbericht](room/KONBINI_VISUAL_ACCEPTANCE.md) dokumentieren den visuellen Stand.
Die erneute Sichtung der Bewegungs-/Drag-Korrekturen und die Geräteabnahme
bleiben davon getrennt.

Das gekaufte Paket ist lokal als **Japanese Convenience Store 2.0.1** erfasst.
Der CSV-Katalog enthält **427 eindeutige Produkt-IDs und Prefabpfade** mit
Yen-Referenzpreisen. Diese Bestandsaufnahme beginnt nicht erneut bei null.
Importregeln, Liefergebinde, Einkaufspreise und verlässliche Betriebsanker
sind damit noch nicht festgelegt. Die vorhandenen Preisschilder sind Grafik.

Der heutige Core besitzt World-/Objektzustand, PetState/PetMind,
Wohnungsnavigation, Interaktionen und SQLite-Speicherung. Marktbestand,
Verkäufe, Mehrpersonal und stadtweite Actor-Navigation sind noch keine
vorhandenen fachlichen Funktionen. Die aktuellen Laufzeitverträge stehen in
[Development](room/DEVELOPMENT.md); dieser Plan ändert ihre Versionen nicht.

**Aiko als Angestellte bleibt Teil des Gesamtziels:** Kasse, Auffüllen und
Warenverräumen sind zuweisbare Arbeit. POC B weist zunächst den Warenkreislauf
mit dem Roboter nach; vollständige Mitarbeiterverwaltung und Aikos Arbeitsloop
folgen später. Ihre genaue Einordnung nach den POCs bleibt zu planen.
Eine Betreiberinnenrolle für Aiko ist dadurch nicht beschlossen.

Die neue Fassung konkretisiert zwei weitere Richtungen: Der Spieler erhält
einen physischen Roboter mit zwei Steuerungsarten; der Retail-POC enthält
Einkaufskosten, Erlöse und einen Geldbestand. Startbudget, Preisbildung,
laufende Kosten und spätere Managementbefugnisse bleiben offen.

## 3. Reuse-Kandidaten

Die folgende Liste hält die Kandidaten und Lizenzhinweise des gelieferten
Entwurfs fest. Maßgeblich für eine Aufnahme sind inzwischen die konkreten
Datei-/Commit-/Rechteentscheidungen im [M0-Audit](audit/m0/README.md), nicht
allein diese ursprünglichen Labels. Ein Kandidat ist keine bereits
installierte oder vollständig geeignete Runtime-Abhängigkeit.

| Kandidat | Lizenzhinweis im Entwurf | Zu untersuchender Nutzen |
| --- | --- | --- |
| `breineng/supermarket-simulator` | MIT | Primärkandidat Retail: Einkauf, Lieferung, Kartons, Bestand, Regale, Preise, Kunden und Kasse |
| `nasfadev/store-simulator-game` | MIT | Personal, Aufgaben, Reinigung und spätere Erweiterungen |
| `intellicia-public/parastore` | MIT | Kundenpräferenzen, Persönlichkeit und Ladenbewegung; LLM-Abhängigkeiten gesondert bewerten |
| `nowinoa/Supermarket-simulation` | MIT | Kundenaufkommen, Warteschlangen und Abfertigungszeiten |
| `lienowen/supermarket-restock-game` | Ungeklärt | Konzeptreferenz für Verräumen und Schichten; keine Codeübernahme ohne passende Rechte |
| Stockpyl | MIT | Spätere Bestandsoptimierung und Lieferketten; für POC B zunächst nicht erforderlich |
| Recast Navigation JS | MIT / Zlib | NavMesh, Hindernisse, mehrere Actors, WASM-/Three.js-Anbindung |
| PyTrees | BSD-3-Clause | Behaviour Trees und Aktionsabläufe |
| GOAPy | MIT | Zielorientierte Planung; genaue Projektidentität, Alter und Eignung prüfen |
| Three.js FPS Example / PointerLockControls | MIT-Code | First-Person-Eingabe und Kollision; Beispielassets separat prüfen |

Beim Retail-Primärkandidaten nennt der Entwurf ausdrücklich
`DeliveryService`, `BoxManagerService`, `InventoryService`,
`ShelfManagerService`, `ProductCatalogService`, `RetailPriceService`,
`PurchaseDecisionService`, `ShoppingListGeneratorService`,
`CustomerManagerService`, `CashDeskService` und `PlayerHandService`.
Milestone 0 untersucht diese Implementierungen statt nur deren README.
Eine mögliche Übernahme trennt fachliche Python-Portierung von geeigneter
TypeScript-Präsentation und entfernt Unity-Abhängigkeiten gezielt.

Für jede Komponente entsteht eine Reuse-Matrix: Quelle/Commit/Datei,
Lizenzbedingungen, erfüllte Anforderung, Python-/Pyodide-/TypeScript-Eignung,
Übernahmeart (Bibliothek, Portierung oder Referenz), Qualität/Testbarkeit,
Anpassungsaufwand und begründete Entscheidung. PetMind wird vor einem
zusätzlichen Entscheidungsframework auf vorhandene Fähigkeiten geprüft.

## 4. Asset- und Datenpipeline

Die vorhandene private Bibliothek bleibt Quelle der Modelle und Herstellerdaten.
Weitere Prüfung betrifft Produktvarianten, Unity-Kataloge/ScriptableObjects,
Regalpositionen, Kartons und Kapazitäten, Kassenteile, Türen/Kühlmöbel,
Animationen, Kollisionsdaten, Dokumentation und mitgelieferte Skripte.
Metadaten wie Maße, Pivots, Slot-Zuordnungen und Kontaktanker müssen zusammen
mit den visuellen Ressourcen erhalten bleiben.

Der Herstellerkatalog wird lokal aufbereitet. Die Runtime arbeitet mit dem
validierten Ergebnis. Vorgeschlagene Bereiche sind Produktstamm, Kategorien,
Marken, Asset-Zuordnung, Verpackungen, Lagerung/Haltbarkeit/Zubereitung,
Bedürfniseffekte, Lieferanten und deren Angebote. Das konkrete Schema folgt
aus dem Feld- und Quellenvergleich, nicht aus vorab erfundenen CSV-Spalten.

Bevorzugtes, im Audit zu validierendes Datenmodell:

| Datenbank | Verantwortung |
| --- | --- |
| `catalog.sqlite3` | Versionierte Stammdaten, Namen, Kategorien, Basispreise und Asset-/Produktdefinitionen; Runtime primär lesend |
| `state.sqlite3` | Charaktere, Orte, Aktivitäten, Bestände, aktuelle Verkaufspreise, Bestellungen, Verkäufe und Geld; gemeinsamer schreibbarer Spielstand |

Stabile Produkt-IDs, Katalogversionen und kontrollierte Migrationen müssen
Updates mit bestehenden Spielständen vereinbar machen. Ein geöffnetes
Onigiri-Modell erzeugt kein neues Produkt; visuelle Variante und Zustand
bleiben mit derselben fachlichen Produktidentität verbunden.

Die langfristigen Warenquellen sind externe Lieferanten, Farm,
eigene Verarbeitung und Gastronomie. POC B verwendet zunächst ein vorhandenes
industriell hergestelltes Produkt. Eine externe Preisdatenbank ist zunächst
nicht vorgesehen; fehlende Spielregeln wie Einkaufspreis oder Kartonmenge
werden als eigene Konfiguration von Herstellerdaten getrennt.

Proprietäre Rohdaten, Modelle und Skripte bleiben außerhalb des öffentlichen
Repositories. Importwerkzeuge werden lokal und deterministisch ausgeführt,
mit synthetischen Testdaten getestet. Die konkreten Rechte zur Verarbeitung,
Portierung und Veröffentlichung sind pro Quelle und Bestandteil zu prüfen,
einschließlich etwaiger Einschränkungen für KI-Werkzeuge und Extension Assets.
Der Plan trifft hierzu keine pauschale rechtliche Freigabe oder Verbotsfeststellung.
Open-Source-Lizenztexte und Herkunft übernommener Dateien werden dokumentiert;
die Code-Lizenz eines Fremdrepositories gilt nicht automatisch für dessen Assets.

## 5. Gemeinsamer World Core

Die folgenden Begriffe sind Verantwortlichkeiten; die Package-Grenzen werden
nach dem Bestands- und Reuse-Audit festgelegt.

| Bereich | Verantwortung |
| --- | --- |
| World, Actors und Locations | Gemeinsame Identitäten, Figuren/Roboter/NPCs, Gebäude, Räume und Zugänge; Actor selbst ohne Needs |
| Navigation | Routen und validierte Bewegung durch diese Orte |
| Objects und Inventory | Fähigkeiten, Position, Eigentum, Verwahrung, Behälter und Warenbewegungen |
| Activities und Tasks | Ausführung, Reservierung, Arbeitsaufträge und Zuständigkeit |
| Time und Economy | Gemeinsame Simulationszeit, Geld, Zahlungen und Geschäftsvorfälle |
| Character | Tiefe individuelle Simulation der zwölf spielrelevanten NPCs: Bedürfnisse, Persönlichkeit, Wahrnehmung und Entscheidungen |
| Retail | Sortiment, Einkauf, Lieferung, Regale, Kunden und Kassen |

### Figurenmodell: Präzisierung vom 01.12.2026

Das Gesamtkonzept umfasst **zwölf vollwertige, spielrelevante NPCs**; Aiko
ist eine davon. Dazu kommen einfache Laden- und Straßen-NPCs. Die gemeinsame
technische Grundlage ist der Actor, der **selbst keine Needs besitzt**.

| Ebene / Gruppe | Fachliche Bedeutung |
| --- | --- |
| Actor | Identität und Teilnahme an der Welt: Ort/Pose, Bewegung, Interaktion, Verwahrung und Activity-Verweise. Keine automatische tiefe Charaktersimulation. |
| Zwölf vollwertige NPCs | Individuelle persistente Charakterzustände, Needs und autonome Alltagsentscheidungen; Persönlichkeit, Erinnerungen und Beziehungen gehören in diese Character-Domäne. Aiko ist ein konkreter Charakter dieses Modells. |
| Einfache Laden-/Straßen-NPCs | Begrenzter Zustand für ihre Aufgabe, etwa Route, Einkaufswunsch, Budget, Korb und Warteschlange. Kein vollständiger Need-/Persönlichkeits-/Erinnerungskern. |
| Spielerroboter | Actor mit Spielersteuerung und denselben Welt-/Interaktionsverträgen. Daraus entstehen keine menschlichen Needs. |

Die Tabellenzeilen beschreiben Verantwortlichkeiten, keine vorgeschriebene
Klassenvererbung. Charakterzustand wird einer Actoridentität zugeordnet und
nicht in jeden Actor eingebaut. Kunde, Passant und Angestellte sind Rollen:
Ein vollwertiger NPC verliert beim Einkaufen oder Arbeiten seine tiefe
Simulation nicht. Einfache Kunden verwenden dieselben autoritativen Waren-,
Reservierungs- und Zahlungsvorgänge; geringe Simulationstiefe erlaubt keinen
zweiten oder nur grafisch vorgetäuschten Marktbestand.

`PetState`, `PetMind` und `aiko_pet` bezeichnen die bestehende Implementierung,
nicht das Zielmodell eines Desktop-Pets. Ihre nutzbaren Zustände und Regeln
werden kontrolliert in eine gemeinsame NPC-/Character-Domäne überführt.
Pro Charakter gibt es einen eindeutigen Zustandsowner; keine zwölf Kopien
eines Aiko-Sonderfalls und kein paralleler alter/neuer Need-Zustand.
Die Zahl zwölf ist bereits Gesamtumfang des Konzepts. POC A weist die
Grundlagen zunächst an Aiko nach; die vollständige Ausgestaltung aller zwölf
ist keine zusätzliche Abnahmepflicht der ersten beiden POCs.

Es gibt einen verbindlichen Bestand. Lieferung, Karton, Mitarbeiterhand,
Regal und Kundenkorb sind Aufenthaltsorte; Reservierungen erzeugen keine Ware.
Objektbesitz und physische Verwahrung sind getrennt. Dieselben Grundlagen
sollen später auch Aikos Haushaltskühlschrank tragen. Ladenware ist nicht
automatisch Aikos frei verfügbarer Nahrungsvorrat.

Gezielter Refactoring-Prüfumfang: WorldState, RoomSpatialState,
actorbezogene Verwahrung statt ausschließlich USER_HELD/PET_HELD,
ObjectDefinition und ObjectInteractionCoordinator, gemeinsame Session statt
Aufblähen von RoomSession, Umgebungstrennung in RoomRuntime, PetState/PetMind,
mehrere Actors/Kameras in ThreeRoomView sowie Speicherverträge/Migrationen.
Vorhandene Owner werden erweitert oder sauber abgelöst, nicht parallel kopiert.

Desktopbezogener Code wird als weiterhin nötig, anzupassen, nur für Desktop
oder nach Regression entfernbar klassifiziert. Hardwarebeobachtung und
Benutzeraktivitätskopplung sind Prüfkandidaten, kein pauschaler Löschauftrag.

Eine gemeinsame Activity führt durch **Intention → Validierung → Reservierung
→ Navigation/Ausrichtung → Ausführung → fachlichen Commit → Abschluss**.
Initiator kann Aiko, Kunde, Spieler oder ein späteres Managementsystem sein.
Abbruch, blockierte Wege, fehlende Objekte, Animationsunterbrechung und
Reservierungskonflikte benötigen definierte Ergebnisse. Ein Commit erfolgt
genau einmal; eine neu geladene oder wiederholte Animation wiederholt ihn nicht.
Längere Tätigkeiten können bestätigte Teilschritte statt eines einzigen
abschließenden Effekts besitzen, etwa Aufnahme und spätere Ablage.

## 6. Roboter und Steuerung

**Corebreaker Robot von Donitz** ist der vorläufige Primärkandidat,
**Quaternius Animated Robot** die Alternative. Beide sind im Entwurf als CC0
benannt; genaue Pakete, Rechte, Rig und Laufzeitexport bleiben zu prüfen.
WRAD ARMS ist nur eine mögliche technische Rigging-/IK-Referenz, kein
ausgewähltes finales Modell. Aiko behält das vorhandene VRM und ihre Bibliothek.

Benötigt werden Idle, Bewegung, Drehen, Erreichen, Aufnehmen, Tragen,
Abstellen, Kartonöffnen, Regaleinräumen, Scannen und allgemeines Interagieren.
Ein Rig oder separate First-Person-Arme beweisen diese Animationsabdeckung nicht.

- **First Person:** WASD, Maus, sichtbare Roboterarme und direkte Interaktion.
- **Top-down:** Point-and-Click-Navigation, Objektauswahl und Aktionsaufträge.

Beide Ansichten steuern denselben Actor. Ein Wechsel erhält Ort, Inventar,
gehaltenen Karton und laufende Activity. Recast wird an Wohnung und Markt,
später an der Stadt evaluiert. JS/WASM darf Routen berechnen, aber keine
konkurrierende World-Wahrheit führen; die Grenze zur autoritativen fachlichen
Bewegungsvalidierung wird vor einer Runtime-Auswahl festgelegt.

## 7. POC A Autonomous Living

Aiko bewältigt ihre Grundversorgung ohne erforderliche Spielerklicks.
Die bisherigen Bedürfnisse Sättigung, Energie, Spaß, Soziales und Zuneigung
werden als Zielmodell beibehalten; Hygiene und Harndrang kommen hinzu.
Stimmung, Freundschaft, Erinnerungen, Wünsche und Persönlichkeit bleiben
eigenständige Systeme. Harndrang steigt bis zur Entlastung; die meisten
Versorgungswerte sinken bei unbefriedigtem Bedarf. Prozentwerte im gelieferten
Entwurf sind illustrative Anzeigen, keine initialen Spielstandswerte.

Nahrung kommt aus einem zugänglichen Vorrat, Schlaf aus dem Bett,
Beschäftigung aus Buch/Schreibtisch/Freizeitobjekten, Körperpflege aus
Dusche/Waschbecken und der Toilettengang aus der Toilette. Die Badezimmermöbel
sind bereits vorhanden; funktionale Anbindung und passende Aktionen sind zu prüfen.
Soziales/Zuneigung brauchen mindestens einen reaktionsfähigen weiteren Actor,
etwa einen autonom reagierenden Roboter oder Testcharakter.

Entscheidungen berücksichtigen Bedarf, Dringlichkeit, Ressourcen, Entfernung,
Persönlichkeit, Tageszeit und laufende Tätigkeiten. Kleine Prioritätsänderungen
dürfen keinen dauernden Aktionswechsel erzeugen. Das Zusammenspiel mit
bestehendem PetMind wird vor zusätzlichen Planern untersucht.

Abnahme POC A:

- [ ] Alle sieben Bedürfnisse entwickeln sich selbstständig über die Zeit.
- [ ] Aiko erkennt selbstständig Handlungsbedarf.
- [ ] Sie wählt ein verfügbares geeignetes Ziel.
- [ ] Sie navigiert ohne Spielereingriff dorthin.
- [ ] Eine passende Animation macht die Handlung sichtbar.
- [ ] Die fachlich richtige Bedürfnisänderung tritt ein.
- [ ] Aiko setzt ihren Alltag anschließend selbstständig fort.
- [ ] Konkurrierende Bedürfnisse werden sinnvoll priorisiert.
- [ ] Fehlende oder blockierte Ressourcen werden behandelt.
- [ ] Neustart erhält Spielstand und Bedürfnisse.
- [ ] Ein vollständiger Lauf benötigt keine Versorgungsklicks des Spielers.

## 8. POC B Supermarket Simulator

Ein vorhandenes Produkt durchläuft einen vollständigen wiederholbaren
Warenkreislauf: Auswahl aus SQLite, Bestellung mit Einkaufskosten, Lieferung
in den Annahmebereich, Karton aufnehmen/tragen/abstellen, sichtbares Auffüllen,
Öffnen, autonomer Kunde mit Einkaufsabsicht/Budget, Entnahme, Warteschlange,
Scannen/Zahlung durch den Spieler und Verlassen mit gekaufter Ware.

Benötigt werden Product Catalog, Purchasing, Delivery, Packaging,
Stock/Shelf Management, Store Operations, Customer AI, Checkout, Economy
und Retail Presentation. Vollständige Personal-, Marketing- und
Managementsysteme sowie weiterführende Finanzfunktionen sind kein
Abnahmekriterium dieses begrenzten Nachweises. Einkaufskosten, Erlöse und
Geldbestand gehören bereits zum POC; der spätere Ausbau bleibt Teil des Gesamtziels.

Beim Zwölferkarton wechseln die zwölf Einheiten zwischen Karton, Regal und
Kundenkorb. Erst erfolgreiche Zahlung bucht einen Verkauf; die verkauften
Einheiten bleiben im Geschäftsvorgang nachvollziehbar. Waren- und Geldänderung,
Eigentumsübergang und Beleg sind konsistent und dauerhaft gegen doppelte
Ausführung zu sichern. Geld wird in ganzzahligen kleinsten Währungseinheiten
geführt. Abbruch, Schließen und Wiederanlauf dürfen weder Ware noch Geld
duplizieren oder verlieren.

Abnahme POC B:

- [ ] Ein vorhandenes Produkt ist aus der SQLite-Produktdatenbank bestellbar.
- [ ] Die Bestellung verbucht korrekte Einkaufskosten.
- [ ] Ein Lieferkarton erscheint mit der richtigen Warenmenge.
- [ ] Der Roboter kann ihn aufnehmen, tragen und abstellen.
- [ ] Ware wird sichtbar in Regalplätze eingeräumt.
- [ ] Der Spieler kann den Markt öffnen.
- [ ] Ein autonomer Kunde betritt das Geschäft.
- [ ] Er findet und entnimmt tatsächlich vorhandene Ware.
- [ ] Er navigiert selbstständig zur Kasse.
- [ ] Der Spieler kassiert ihn korrekt ab.
- [ ] Bestände, Eigentum, Verwahrung und Geld werden konsistent aktualisiert.
- [ ] Der Kunde verlässt das Geschäft mit gekaufter Ware.
- [ ] Der Loop ist mit weiteren Kunden wiederholbar.
- [ ] Neustart erhält Bestände, Bestellungen und Geld.
- [ ] Beide Steuerungsarten funktionieren mit demselben Roboter.

## 9. Verbindung und spätere Entwicklung

POC A und B werden getrennt geprüft, verwenden aber bereits dieselben
World-Verträge. Danach verbindet ein gemeinsamer Life-Loop stadtweite Wege,
Gebäudeübergänge, Einkaufsentscheidungen anhand des Haushaltsvorrats,
Charakterbudget und Einlagerung zu Hause. Unabhängige POC-Abnahme bedeutet
keine dauerhaft getrennten Simulationskerne.

Die zwölf vollwertigen NPCs sind bereits konzeptioneller Gesamtumfang;
ihre inhaltliche Ausgestaltung und Einbindung erfolgt schrittweise.
Weitere Ausbauschritte umfassen Beziehungen zwischen diesen Charakteren, Farm,
Café/Restaurant, Aikos Beschäftigung und Personal-/Schichtverwaltung,
Roboterkarriere bis Betriebsleitung, mehrere Lieferanten und Lieferketten,
Stadtwirtschaft, Haushaltsmanagement und Geschichten aus tatsächlichen Ereignissen.

## 10. Qualität und Developer-Modus

Bestehende Qualitätsregeln bleiben Grundlage: PEP 8/Ruff, klare Zustandsowner,
SRP und Dependency Injection, Strict Mypy/Pyright und striktes TypeScript,
SQL im Infrastructure-/Repository-Layer, keine offenen Schreibtransaktionen
über externe Await-Aufrufe, strukturierte Logs/Trace-IDs sowie Core-, Web-,
Playwright-, Asset- und Regressionstests.

**100 Prozent Coverage für neue oder refaktorierte Core-Logik** ist das
geplante Ziel und zukünftige CI-Gate. Messumfang und Gate-Einführung werden
im Audit/Implementierungsplan bestimmt; die bestehende CI wird durch diesen
Dokumentationsschritt nicht geändert und kein erreichter Coveragewert behauptet.

Der Developer-Modus soll kontrollierte Bedürfnisänderungen, Zeitbeschleunigung,
Entscheidungsprioritäten, Navigationsdarstellung, Activities, Bestände,
Lieferstatus, Geldvorgänge und Testkunden unterstützen. Debug-Aktionen gehen
durch dieselben fachlichen Regeln. Die finale Abnahme umfasst auch natürlich
fortschreitende Simulation statt ausschließlich ausgelöster Debug-Szenarien.

## 11. Roadmap und offene Entscheidungen

Die Pakete beschreiben die Entwicklungsfolge, nicht bereits erteilte
Implementierungsaufträge. POC A/B können nach den gemeinsamen Grundlagen
teilweise parallel entstehen; Qualitätssicherung begleitet alle Pakete.

| Paket | Ziel | Abhängigkeit |
| --- | --- | --- |
| 01 Reuse und Rechte | Bestehenden Code, Quellen, Bibliotheken und Assetrechte bewerten | Keine; Audit-Einstieg in Milestone 0 |
| 02 Asset- und Datenpipeline | CSV, SQLite-Katalog, Modelle, Warenplätze, Roboter | Rechte-/Quellenprüfung |
| 03 World Core | Actors, Orte, Objekte, Inventare und Activities | Reuse- und Abhängigkeitsanalyse |
| 04 Robot Controller | First Person, Top-down, Navigation und Arme | World-Verträge und Robotermodell |
| 05 POC A | Sieben Bedürfnisse und sichtbare autonome Selbstversorgung | World Core und passende Ressourcen/Aktionen |
| 06 POC B | Bestellung bis vollständiger Verkauf | World Core, Produktpipeline und Controller |
| 07 World Integration | Aiko kauft ein und versorgt ihren Haushalt | Beide POCs abgenommen |
| 08 Abnahme und Stabilisierung | Regression, Persistenz, Darstellung und Leistung | Begleitend, anschließend gemeinsame Abnahme |

Offen sind insbesondere konkrete Reuse-Übernahmen, Asset-/Skriptrechte,
vollständiges Import- und Datenbankschema, Liefergebinde und Wirtschaftswerte,
Robotereignung/Animationen, fehlende Aiko-Aktionen, Character-/Planner-Aufteilung
einschließlich der Überführung von PetState/PetMind,
Recast/Core-Grenze, zusätzlicher sozialer Actor, Zeit-/Pause-/Offline-Policy
und genaue Refactoring-Grenzen. Die spätere Mitarbeiterphase benötigt
zuweisbare Aufgaben, Arbeitszeiten und Übergaben für Aiko und weitere Actors.

Milestone 0 hat die technische Entscheidungsgrundlage, Reuse-Matrix,
Datenmodell, Animationsinventar und den konkreten
[Implementierungsplan für beide POCs](audit/m0/IMPLEMENTATION_PLAN.md) geliefert.
Die eigentliche Umsetzung wird als eigener Auftrag festgelegt; offene
Produkt-/Rechteentscheidungen bleiben den betroffenen Slices zugeordnet.
