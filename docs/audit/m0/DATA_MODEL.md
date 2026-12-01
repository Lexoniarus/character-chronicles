# M0 – Datenmodell, Bestände und Speichergrenzen

Stand: **01.12.2026**. Auditentwurf zu [Masterplan V0.2](../../MASTERPLAN_V0_2.md),
keine Runtime-Datenbank, Migration oder Importerimplementierung. Die Tabellen
unten beschreiben Zielverantwortlichkeiten; ihre Namen und Einführung sind
noch keine veröffentlichten API-/Save-Verträge. Bestehende Versionen bleiben
unverändert. Tatsächliche Produkt-/Assetbefunde: [Assets and Data](ASSETS_AND_DATA.md).

## 1. Entscheidung: zwei Dateien, ein schreibender World-Owner

Das bevorzugte Modell **`catalog.sqlite3` + `state.sqlite3` ist geeignet**, wenn
der Katalog unveränderlich/versioniert bereitgestellt wird und alle
veränderlichen Waren-, Besitz-, Reservierungs- und Geldübergänge in derselben
Zustandsdatenbank transaktional liegen. Es soll keine zweite unabhängige
Retail-Warenwelt neben `WorldState` entstehen.

Heute besitzt `WorldState` Instanzen/Revisionen und immutable Snapshots auf
einem Owner-Thread (`aiko_pet/world/state.py:45`, `:69`, `:73`).
`ObjectDefinition` referenziert bestehende Food-/Assetfähigkeiten, enthält
aber keinen Produktpreis oder zweite Ernährungsdatenkopie
(`world/contracts.py:86`). `USER_HELD`/`PET_HELD` sind globale Verwahrungen,
keine Mehr-Actor-Verträge (`:110`).

Der bestehende SQLite-Owner schreibt einen konsistenten Session-Snapshot
mit erwarteter Revision und validiert ihn vor Commit
(`infrastructure/sqlite/store.py:139`, `:147`, `:178`, `:192`, `:195`).
Diese Grenze erhalten und durch neue World-/Activity-/Economy-Mapper
erweitern. Nicht einzelne Store-Services unabhängig committen lassen.
Die bestehende Recovery gehalten-/fallender Gegenstände ist noch kein
dauerhafter Container-/Activity-Vertrag; siehe [Core Foundation](CORE_FOUNDATION.md).

## 2. Kleinere Slices statt 32 Tabellen als Startpflicht

Die privaten synthetischen DDLs enthalten **acht Katalog- und 24 Zustandstabellen**.
Das ist ein getesteter Entwurfsraum. Nicht alle Tabellen müssen gleichzeitig
eingeführt werden, und die vorhandenen Pet-/Mind-/Game-/Social-Tabellen werden
darin nicht neu erfunden. Der Implementierungsplan soll kleine kompatible
Slices mit eigenen Abnahmen liefern.

**Actor-/Character-Grenze, präzisiert am 01.12.2026:** Ein Actor hat selbst
keine Needs. Für die zwölf vollwertigen spielrelevanten NPCs wird ein jeweils
eigener persistenter Charakterzustand einer stabilen Actoridentität zugeordnet.
Die heutigen Pet-/Mind-Zustände sind dafür kontrolliert zu verallgemeinern;
sie bleiben während der Überführung eindeutig autoritativ. Einfache Laden-/
Straßen-NPCs und der Spielerroboter benötigen keinen vollständigen solchen
Charakterkern. Ein Kunde benötigt dennoch gültigen Warenkorb, Budget und
Geschäftsbelege. Kunden-/Mitarbeiterrolle ist unabhängig von Simulationstiefe.
Die synthetisch geprüften 32 Tabellen belegen diese Character-Migration noch
nicht; deren konkrete Zustands-, Zuordnungs- und Saveverträge sind vor dem
betroffenen Foundation-Slice festzulegen. Keine pauschale Need-Tabelle pro Actor.

| Bereich / Tabellenfamilie | Gemeinsame Grundlage | POC A | POC B | Später / Einordnung |
| --- | --- | --- | --- | --- |
| `catalog_release`, `product`, `product_asset` | Versionierte Definitionen/Assets | Kleine benötigte Ressourcen-/Itemmenge; nicht alle 427 SKU nötig | Gewählte industrielle SKU aus dem vollständigen validierten Katalog | Vollständiges Sortiment und weitere Herkunftsarten |
| `product_capability` | Definition ↔ vorhandene Fähigkeit/Config | Nahrung, Trinken und Ressourcenverbrauch explizit | Nur benötigte Fähigkeiten | Zubereitung, Verarbeitung und Landwirtschaft |
| `packaging_definition` | Kein Startzwang für bloße Haushaltsnavigation | Nur wenn ein konkreter Haushaltsbehälter es braucht | Szenario-Zwölferkarton, explizite Gebindemenge | Mehrere Gebinde, Mischkartons, Paletten |
| `layout_definition`, `fixture_definition`, `surface_definition` | Versionierte Raum-/Assetbindung | Vorhandene Wohnung und benötigte Kontaktanker adaptieren | Ein ausgewähltes Regal/Arbeitsplatzmapping plus Storeumgebung | Alle 461 Ebenen/84 Haken, vollständige Logistik |
| `state_meta`, `catalog_product_ref` | Katalogpin, Revision und validierte Identitäten | Ja | Ja | Bleibt gemeinsame Grundlage |
| `party`, `actor`, `location`, `world_entity`, `inventory_unit` | Einheiten, Orte, Besitz und Verwahrung | Aiko, Roboter und benötigte Ressourcen; aktuelle World erweitern | Zusätzlich Kunde, Laden, Karton, Regal und Korb | Mehrere Betriebe/Actors, stadtweite Erweiterung |
| `activity`, `reservation`, `command_receipt` | Derselbe Ablauf und Konfliktschutz | Autonome Selbstversorgung | Bestellung, Auffüllen und Checkout | Personal-/Schichtenverwaltung baut darauf auf |
| `inventory_event`, `inventory_move` | Ein nachvollziehbarer Warenübergang | Benötigte Aufnahmen/Verbräuche | Lieferung/Karton/Regal/Korb/Verkauf | Chargenoptimierung und umfangreiche Inventur |
| `shelf_slot`, `shelf_occupancy`, `current_price` | Keine POC-A-Pflicht | — | Ein nachgewiesenes Facing-/Slotset und geltender Preis | Gesamtes Planogramm, Preisaktionen |
| `purchase_order`, `purchase_line`, `delivery` | Retail-Slice | — | Einkaufskosten, richtige Liefermenge und Wiederanlauf | Mehrere Lieferanten und variable Lieferketten |
| `sale`, `sale_line`, `sale_unit` | Retail-Slice | — | Zahlung, Beleg, Einheiten-/Besitzübergang | Retouren/Erstattungen gesondert |
| `money_account`, `money_event`, `money_entry` | Wirtschaftsslice | Kein Budgetzwang für den isolierten Selbstversorgungsnachweis | Einkaufskosten, Erlös und Geldbestand bereits erforderlich | Löhne, Miete, Marketing und weitergehende Finanzen |

Marktmitarbeiter, vollständiges Sortiment und Betriebsleitung werden nicht
nachträglich zum POC-B-Abnahmekriterium gemacht. Aikos spätere Arbeit nutzt
dieselben Actor-/Activity-/Reservation-Grundlagen.

## 3. Exaktes Quellenmapping für den Katalog

| Quelle | Vorgeschlagenes Ziel | Regel |
| --- | --- | --- |
| Paketversion, Archiv-/CSV-Hash, Parser-/Konfigversion | `catalog_release` und privates Provenienzmanifest | Reproduzierbaren Release eindeutig identifizieren; Hash über Kataloginhalt ergänzen |
| `id` | `product.sku_id` | Originaltext unverändert und mit binärem Vergleich; sechs Unicode-IDs zulassen |
| `name_jp`, `name_en` | Gleichnamige Textfelder | Nicht eindeutig, keine Identitäts- oder Import-Merge-Schlüssel |
| `brand` | Nullable `product.brand` | 30 leere Marken als unbekannt; 62 nichtleere Werte, keine künstliche Defaultmarke |
| `category`, `sub_category`, `shape` | Quellenklassifikation / `shape_family` | Nicht automatisch Konsumfähigkeit, Kühlpflicht oder Verkaufsregel daraus erfinden |
| `price_yen` | `reference_price_yen` | Integer-JPY-Referenzpreis; nicht der aktuelle Ladenpreis, Einkaufspreis oder eine verbindliche Marge |
| `alcohol`, `hangable` | Boolfelder | Nur 0/1 zulassen; nicht bloß beliebige nichtleere Texte in wahr umwandeln |
| `width_m`, `height_m`, `depth_m` | Deklarierte Metermaße | Endlich/positiv, Quelle/Rohpräzision erhalten; keine implizite Skalierung |
| `prefab` | `product_asset.source_prefab_guid` plus privater Quellpfad/-hash | GUID-/Hash-Closure, sichere relative Pfade, keine Dateinamensähnlichkeit als Mapping |
| `has_opened_version` + vorhandene Prefabreferenz | Weitere `product_asset.visual_state` derselben SKU | Acht überprüfte Varianten; keine zusätzliche verkäufliche Einheit erzeugen |
| Eigene freigegebene Spielkonfiguration | `product_capability`, Gebinde-/Lieferanten-/Lagerprofile | Eigene Herkunft/versionierte Regeln, fehlende Werte zunächst unbekannt |

Beispiel: Original-ID `Drink_Can350_01_FizzUpCola`, Quellenzeile 2,
Referenzpreis 140 Yen. Für POC B geeignet als **Auswahlvorschlag**, nicht schon
ausgewählte Spielökonomie. Eine Bestellmenge 12 stammt aus POC-Konfiguration;
der Einkaufspreis bleibt offen. Der synthetische Schema-Test verwendet
bewusst eine erfundene SKU und erfundene Kosten, keine abgeleiteten Margen.

**Maßkonflikte nicht verstecken:** 223 Maßfelder unterscheiden sich zwischen
CSV und Produktprefab um maximal 0,5 mm. Layoutpassung verwendet eine
ausgewählte dokumentierte Geometriegrundlage. `product_asset.dimension_basis`
unterscheidet deklarierte und serialisierte Maße; gemessene Bounds erhalten
einen weiteren Nachweis. Kapazität hängt zusätzlich von Fläche, Freiraum,
Abstand, Form/Orientierung, Facings, Tiefe und Haken ab.

## 4. Stabile Layout-, Slot- und Labelidentitäten

Der Quellgraph belegt 109 Surface-Baugruppen, 461 Ebenen und 84 Haken.
9.385 der 9.524 aktiven Produktdarstellungen lassen sich über die Hierarchie
einer solchen Baugruppe zuordnen. 139 besitzen keinen Surface-Vorfahren;
Automaten-Schauprodukte sind darunter. Die zusätzliche 5-mm-Punktprüfung
liefert 9.147 einfache Ebenenkandidaten und 238 offene Fälle. **Keines dieser
Ergebnisse ist bereits ein dauerhaftes SKU-/Slot-/Kapazitätsmapping.**

Vorgeschlagene Zuordnung:

- `layout_id + layout_revision` bindet die akzeptierte Geometrie und deren Hash.
- Dauerhafte `fixture_id`, darunter `surface_id` oder `hook_id`; eigener
  Assetbinding-Eintrag nennt den erhaltenen Exportknoten. Unity-fileID und
  Geschwisterpfad sind Provenienz, keine vom Renderer neu nummerierten IDs.
- `planogram_revision + slot_id` bindet SKU, Facing und Tiefenindex an einen
  konkreten Ort. Änderung eines belegten Planogramms braucht eine explizite
  Warenumsetzung, keine stille Umnummerierung oder Löschung.
- Ein Label gehört zu einer SKU-belegten Facing-Gruppe und Preisrevision.
  Es bleibt bei leeren Slots sichtbar. Fester PrintAtlas-Text ist kein
  aktueller Backendpreis.
- Mitarbeiter-/Kunden-/Scanner-/Übergabe-/Greifanker erhalten eigene Rollen,
  Bezugssysteme und Geometrie-/Erreichbarkeitsabnahme. Surface-Metadaten
  ersetzen diese Anker nicht.

Kartons benötigen getrennte **geometrische Kapazität** und **kommerzielles
Gebinde**. 102 serialisierte Kartonkomponenten haben überwiegend count=0;
eine hat count=20 und eine Produktreferenz. Daraus kein universelles
Liefergebinde und keine fachliche Leerkartonregel ableiten. Die Hersteller-
Helfersemantik wurde wegen des offenen Rechtegates nicht neu codegeprüft.

## 5. Ein Warenbestand; Eigentum und Verwahrung getrennt

Für POC B ist **eine bestellbare Einheit eine eindeutige `unit_id`**, nicht
eine lose Mengenzahl zusätzlich zu zwölf anderen Weltobjekten. `inventory_unit`
referenziert die gemeinsame `world_entity`; die physische Position/Verwahrung
steht nur am World-Objekt. Ggf. vorhandene World-IDs behalten und adaptieren,
nicht für Store und Wohnung doppelte Instanzen anlegen.

`owner_party_id` beschreibt Eigentum; `location_id` beschreibt Aufenthalt.
Ein Roboter kann einen Ladenkarton tragen, während der Laden Eigentümer
des Kartons und der Einheiten bleibt. Inhalte liegen im Karton-Innenort;
der Karton selbst liegt beispielsweise im Actor-Handort. Bewegen des Kartons
erzeugt keine zwölf zusätzlichen Handobjekte. Containerhierarchien müssen
azyklisch, kapazitätsgerecht und nach derselben World-Regel geprüft werden.

Reservierung bleibt ein exklusiver Anspruch auf eine Ressource einer
Activity, kein zusätzliches Inventar und kein Eigentumsübergang. Die
physische Ware bleibt bis bestätigter Entnahme sichtbar. Ausschließende
Ressourcenschlüssel können Einheit, Slot und Arbeitsplatz adressieren;
Zeit-/Lease-Policy folgt der gemeinsamen Simulationszeitentscheidung.

Ein Bewegungsledger protokolliert je Operation die betroffenen Einheiten,
vorherige/nachherige Orte und Eigentümer sowie Grund und Simulationszeit.
Aktueller Bestand wird aus denselben aktuellen Entity-Zeilen projiziert;
Ledger und aktueller Zustand ändern sich in einer Transaktion. Aggregierte
Zähler sind Views oder kontrolliert aktualisierte Caches, keine neue Wahrheit.

Beispiel für zwölf Einheiten: Lieferung → Karton mit zwölf IDs → elf im
Karton/eine auf dem Regal → Kunde nimmt dieselbe ID in den Korb → Zahlung
überträgt Eigentum. Verkaufte Ware bleibt über den Beleg nachvollziehbar und
existiert zunächst weiter beim Käufer; erst späterer Verbrauch/Ausschuss
ist ein eigener terminaler Übergang.

Sakura-Weltkoordinaten brauchen Meter und explizite Orte/Frames, einschließlich
negativem X/Z. Die heutigen positiven RoomPoint-Charts und
`WorldPosition.x/height` werden durch einen Adapter weiter unterstützt;
negative Stadtmeter nicht in bestehende positive Chartfelder schreiben
(`world/contracts.py:19`, `world/room.py:18`). Stockwerk/Ort nicht dauerhaft
durch eine versteckte Depth-Addition als globale Actorposition kodieren.

## 6. Preise, Einkauf, Verkauf und Geld

`current_price(store_id, sku_id, price_yen, revision)` ist veränderlicher
Ladenzustand. Katalog-Referenzpreis bleibt unverändert. Eine Kauf-/Verkaufszeile
friert die tatsächlich akzeptierten Preise/Mengen und Preisrevisionen ein;
spätere Preisänderungen schreiben keine alten Belege um.

POC B benötigt bereits Bestellung mit Einkaufskosten, Lieferung, Verkauf und
Geldbestand. Nicht automatisch aus dem Referenzpreis ableiten:
Einkaufskosten, Marge, Startbudget, Lieferzeit, laufende Kosten,
Zahlungsverfahren, Kundenbudget/-nachfrage, Preisaktionen oder
Verpackungseinheiten. Quellenbezeichnung „Yen inklusive Steuer“ beschreibt
Hersteller-Referenzdaten, keine bereits implementierte Steuer-/Wirtschaftslogik.

Geldbeträge: Integer in kleinster Währungseinheit; für JPY ganzzahlige Yen.
Einkaufs-/Verkaufsbeleg, Eigentumswechsel, Warenbewegung, ausgeglichene
Geldeinträge und Commandbeleg bilden eine gemeinsame Zustands-Transaktion.
Eine aktuelle Saldenanzeige wird aus demselben Ledger gelesen oder als
atomarer Cache geführt. Bestehender PetState erhält keine zweite Geld-/Warenkopie.

**Dauerhafte Business-Idempotenz:** jede fachliche Operation erhält eine
persistierte `command_id`/Operations-ID mit kanonischem Inputhash und Ergebnis.
Gleiche ID + gleicher Input liefert denselben Beleg; gleiche ID + anderer
Input wird abgelehnt. Nach Crash darf ein erneuter Animationskontakt weder
zweites Geld noch zweite Ware erzeugen. Das ist verschieden von der heutigen
Browser-Request-ID mit 64 Antworten im RAM (`aiko_pet/browser/endpoint.py:20`,
`:38`, `:89`). Request-Cache und aktuelle Consumption-Episoden allein erfüllen
keine dauerhafte Retail-Idempotenz.

## 7. Transaktion, Katalogbindung und Wiederherstellung

1. Command/Revision, Rechte, Ressourcen, Katalog-/Layoutbindung und Preise
   prüfen. Unveränderlichen Katalog laden, bevor eine Schreibtransaktion startet.
2. `BEGIN IMMEDIATE` auf **state**; erwartete World-/Entity-/Preisrevisionen,
   Reservierungen und Operations-ID nochmals prüfen. Alle zusammengehörigen
   Änderungen samt Beleg atomar schreiben und gegen Invarianten validieren.
3. SQLite committen und Transaktion schließen. **Kein externer Await bei
   offener Schreibtransaktion.**
4. Im Browser anschließend IDBFS dauerhaft flushen; erst danach Erfolg
   bestätigen. Vorhandenes Verhalten bewahren:
   `web/src/platforms/browser/python.worker.ts:60`, `:85` und `:88`.
   Fehlgeschlagener Flush blockiert neue Commands; Retry derselben Operation
   darf nur den schon bestätigten Zustand/Beleg dauerhaft machen.

**SQLite-Fremdschlüssel gelten nicht über zwei Datenbankdateien.** Ein
synthetischer Versuch mit qualifiziertem externem FK wird abgelehnt. Deshalb
enthält state eine kleine `catalog_product_ref`-Menge zugelassener IDs,
keine zweite Kopie von Produktnamen, Preisen oder Assetdaten. Ihre Zulassung
erfolgt durch den Application-Owner gegen den **gepinnten Katalogrelease und
dessen Inhaltshash**, vor der fachlichen Transaktion. Ein FK auf diese Menge
prüft nur eine bereits zugelassene ID; er beweist selbst keine Katalogprüfung.

`state_meta` bindet Katalogrelease/-hash und eigenen Schemafortschritt.
Laden verwendet den passenden unveränderlichen Katalog oder eine explizite
kompatibilitätsgeprüfte Migration. Fehlender/unpassender Katalog erzeugt
einen klaren Fehler, keinen leeren Laden oder heimlichen Neuimport.

Updatevertrag:

- Neue Definitionen sind additiv; gleiche ID nicht stillschweigend für ein
  anderes Produkt wiederverwenden. Aliase/Retirement sind explizite Migrationsdaten.
- Retired SKU bleiben für vorhandene Einheiten, offene Bestellungen und
  historische Belege auflösbar. Kein Löschen unbekannter/alter Ware beim Restore.
- Catalog-Release und State-Migration werden zusammen vorgeprüft; vorheriger
  Save/Katalog bleiben als Rollback-/Recoverygrundlage erhalten. Nicht zwei
  unabhängig schreibende DBs als vermeintlich gemeinsame Transaktion verwenden.
- Neue Actor-/Custody-/Activity-Felder brauchen neue validierte Snapshot- und
  Save-Verträge. Dieser Auditentwurf vergibt dafür keine Protokollnummer.
- Renderer erhält unveränderliche Projektionen mit Identität/Revision und
  bestätigt Absichten; er bucht keine Bestände aus Meshinstanznummern.

## 8. Synthetischer Nachweis und bewusst verbleibende Lücken

Private DDLs und Prüfer:
[Auditordner](../../../../lokale-daten/audit/m0-2026-12-01/assets/),
`catalog-draft.sql`, `state-draft.sql`, `validate_schema.py` und
`schema-validation.json`. Beide Datenbanken liefen ausschließlich in RAM
mit **SQLite 3.50.4**. Es entstand keine Runtime-DB und kein produktiver Importer.

Acht synthetische Checks bestanden: Unicode/NULL-Marke, exklusive
Reservierung ohne Bestandsänderung, ungültige Geld-/SKU-Werte, Slotexklusivität,
Zwölfer-Einheitenfluss mit Eigentumswechsel und ausgeglichenen Geldeinträgen,
vollständiger Rollback bei doppelter Commit-ID, historischer Verkaufspreis
trotz Preiswechsel sowie die Cross-DB-FK-Grenze. Die Beispielkosten/-preise
sind ausdrücklich erfunden, keine ökonomische Festlegung.

**Das beweist Schema-/Constraint-/Transaktionsmechanik, nicht vollständige
fachliche Services, UI, Pyodide/IDBFS, Wiederanlauf oder beide POCs.** Noch
zu implementieren/abzunehmen sind insbesondere:

- Katalogzulassung an den gepinnten Release und kontrollierte Save-Migration;
- zyklenfreie Verwahrung und erlaubte Besitzer-/Actor-/Behälterübergänge;
- Mengen-/Belegabgleich, ausgeglichene Geldeinträge vor jedem Commit,
  zulässige Budgets und genau passende Preis-/Einheitenbindungen;
- geometrische Slotpassung, Kapazität und Konsistenz zwischen Slotbelegung
  und tatsächlichem Unit-Ort;
- fachliche Lieferung, Entnahme, Abbruch, Defekt/Verderb und Kontaktbestätigung;
- vollständiger gemeinsamer Save mit existierendem Pet/Mind/Game/Social-Zustand,
  Retry nach fehlgeschlagenem Commit/Flush und Restart mitten in einer Activity.

Verträge und Abnahmen werden sliceweise aus den vorhandenen Ownern aufgebaut;
die synthetischen DDLs sind weder freigegebenes Migrations-SQL noch eine
Anweisung, alle heutigen World-/Save-Tabellen auf einmal zu ersetzen.
