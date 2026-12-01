# M0 – Assets, Herstellerdaten und Aktionsabdeckung

Stand: **01.12.2026**. Ausgeführtes Daten-/Bestandsaudit zu
[Masterplan V0.2](../../MASTERPLAN_V0_2.md); keine Produktimplementierung.
Repository: `E:/CharacterChronicles/CharacterChronicles`, HEAD
`98a93b086bcaf3dae40b7e4a82c01ab2f6eebb62` plus vorhandener lokaler Arbeitsstand.
Marktposition und akzeptierte Geometrie wurden nicht verändert.

## 1. Umfang, Rechte und Nachweiskette

Frisch geprüft wurden CSV, Inventar-/GUID-Verweise, Produkt-Prefab-Metadaten,
serialisierte Large-Komponenten, unser vorhandener Transformgraph und die
konfigurierten privaten Aktionsmanifeste. Das ist Datenprüfung ohne Unity,
Blender, erneuten Modellexport oder Ausführung gekaufter Skripte.

**Kein neuer Hersteller-C#-Quelltext wurde für dieses Audit eingelesen,
zitiert oder portiert.** Die Rechte zur KI-Verarbeitung bzw. Portierung sind
nicht geklärt; maßgeblich ist [Roboter und Rechte](ROBOT_AND_RIGHTS.md).
Semantische Aussagen über Herstellerhelfer unten sind ausdrücklich frühere
Prüfbefunde, keine frische Codefreigabe. Daraus folgt kein pauschales Verbot
der bestehenden Spiel-/Assetnutzung. Eigene Auditwerkzeuge und Schemaentwürfe
enthalten keine Herstellerimplementierung.

Private Bibliothek: `E:/CharacterChronicles/lokale-daten/asset-packs/Japanese-Convenience-Store/`.
Das unveränderte Kaufarchiv v2.0.1 hat laut Erwerbs-/Extraktions-/Kopierbelegen
775.436.022 Byte und SHA-256
`8db9bc1b3a2e34836bb3b6e6514891f8f652533881aa997f6b92c355a5c8e04f`.
Es wurde nicht erneut vollständig gehasht; die vorhandene unabhängige
Kopierprüfung wird übernommen. Neu berechnet: CSV, 427 Produktprefabs,
ausgewählte Belegdateien, 21 konfigurierte Aktionsdateien und fünf HBM-Clips.

| Beleg | Aussage / Einordnung |
| --- | --- |
| `Herkunft.json`; `Katalog-Quelle-v2.0.1/Inventar.json` | Erwerb, Originalhash, 3.327 Quelldateien, 938 Prefabs, 473 FBX, 829 PNG, 1.061 Materialien, 16 C#-Dateien |
| `lokale-daten/migration-2026-11-30/konbini/completion-receipt.json` | 16.929 Originaldateien unverändert; 16.923 Kopien bytegleich, sechs dokumentierte Werkzeug-/Indexänderungen und zwei neue Vorbereitungsdateien |
| `Katalog-v2.0.1/PRUEFUNG.md` | Historische Extraktions-/GUID-Prüfung; zwei Unity-interne Ressourcen, keine unbekannte fehlende GUID |
| `ASSETS.md:29`, `docs/room/KONBINI_INTEGRATION.md:18` | Proprietäre Rohdaten bleiben privat; Laufzeitprofil `fixtures-empty` |
| [Frische M0-Belege](../../../../lokale-daten/audit/m0-2026-12-01/assets/) | Hashes, Feldprofile, Closure, Large-Zuordnung und Clipinventar; keine öffentlichen Bulk-Produktdaten |

Im Inventar gibt es keine gesonderte Datei mit License/EULA-Dateinamen; das
ersetzt keine Rechteprüfung. Die Paketdokumentation liegt als README und PDF
vor. Inhaltliche Rechtsauswertung und gegebenenfalls zusätzliche Bedingungen
bleiben im separaten Rechtebericht.

## 2. Alle 427 CSV-Datensätze

Quelle: privat `Katalog-Quelle-v2.0.1/Dateien/Assets/JapaneseConvenienceStore/Data/JCS_ProductCatalog.csv:1`.
101.335 Byte, SHA-256
`c58140ee50b2a879d43bc1670f63afbdcb3daf79486c0c5a55fc17c038e9efd0`;
der frische Hash entspricht dem Extraktionsinventar. Genau 15 Spalten,
427 Datensätze, 427 eindeutige IDs und 427 eindeutige Prefabpfade.

Alle Zahlen sind im CSV zunächst Text. Die folgenden Typen sind die
**validierten Zieltypen**, keine Behauptung vorhandener SQLite-Tabellen.

| Originalspalte | Ziel / Regel | Tatsächlicher Befund |
| --- | --- | --- |
| `id` | Stabile UTF-8-Text-ID, binärer Vergleich; exakt erhalten | 427 eindeutig; sechs IDs enthalten Akzente |
| `name_jp` | Nichtleerer Text, kein Schlüssel | 427 vorhanden, 395 unterschiedliche Namen |
| `name_en` | Nichtleerer Text, kein Schlüssel | 427 vorhanden, 397 unterschiedliche Namen |
| `brand` | Optionaler Text; leere Quelle als NULL, keine erfundene Marke | 397 befüllt, 30 leer; 62 verschiedene nichtleere Werte |
| `category` | Quellenklassifikation | 13 Werte |
| `sub_category` | Quellenunterkategorie, zusammen mit Kategorie behandeln | 52 Werte |
| `shape` | Form-/Meshfamilie, kein Waren-/Produktzustand | 79 Werte |
| `price_yen` | Integer-Referenzpreis in JPY | Alle positiv/ganzzahlig, 80–16.800, 84 unterschiedliche Preise |
| `alcohol` | Bool, nur Quellwerte 0/1 | 40 wahr / 387 falsch |
| `width_m` | Endliche positive Meterzahl; Rohwert/Quelle erhalten | 0,032–0,260 m |
| `height_m` | Wie oben | 0,019–0,360 m |
| `depth_m` | Wie oben | 0,003–0,200 m |
| `hangable` | Bool, nur 0/1 | 39 wahr / 388 falsch |
| `has_opened_version` | Bool plus überprüfbare Variantenreferenz | Acht wahr; alle acht Verweise existieren |
| `prefab` | Sicherer relativer Quellpfad, GUID und Hash erforderlich | Alle 427 vorhanden, Metadaten-GUID und Inventarhash stimmen |

**Keine ASCII-Slugs erzeugen und IDs nicht automatisch normalisieren.**
Beispiele sind `Drink_CanCoffee_03_CaféAuLait` und `Drink_WineBottle_05_Rosé`.
NFC wurde nur geprüft, nicht angewendet; alle heutigen IDs bestehen die
Prüfung. Namensgleichheit ist ausdrücklich keine Produktgleichheit.

Die zehn direkt vergleichbaren Identitäts-/Text-/Flag-/Preisfelder stimmen
für alle 427 Produkte mit ihren serialisierten Prefabs überein. Alle drei
Größenachsen wurden ebenfalls verglichen: **223 von 1.281 Maßfeldern** sind im
CSV gerundet, mit höchstens **0,0005 m** Abweichung. Für knappe Regalpassungen
CSV-Maße daher nicht stillschweigend als exakte Geometrie verwenden;
`declared_csv`, `serialized_prefab` und später gemessene Meshhülle getrennt
kennzeichnen. Dies sind Metadatenmaße, keine neu gemessenen Meshbounds.

13 Kategorien: Drinks 108, Snacks 56, Frozen 43, Daily 38, Food 34,
Magazines 30, Chilled 25, HotFood 21, Cosmetics 20, Noodles 20,
Seasonal 14, GiftCards 12 und Desserts 6. 427 Produktdefinitionen bedeuten
keine 427 essbaren Lebensmittel. Gutschein-, Magazin-, Kosmetik- oder
Hot-Food-Regeln dürfen nicht aus einem universellen Food-Default entstehen.

## 3. GUID-Closure und konkrete Zuordnung

Alle 427 expliziten CSV-Pfade wurden mit dem Inventar, der `.meta`-GUID und
dem aktuellen Prefabhash abgeglichen. Die 427 Referenzen im
`Data/JCS_ProductCatalog.asset` entsprechen genau diesen 427 Produktprefabs.
Die transitive inventarisierte Closure umfasst **1.125 Dateien**:
532 Prefabs, 417 Materialien, 116 FBX, 58 PNG und zwei C#-Referenzen.
Alle referenzierten Dateien existieren; keine unbekannte fehlende GUID.
Die zwei bekannten Unity-internen GUIDs werden nicht als Kaufdateien verlangt.
**Die Closure beweist Existenz, keine neue Rechtefreigabe, Meshqualität oder
427-SKU-Laufzeitabnahme.** FBX-/PNG-Originale wurden nicht erneut bulkgehasht.

Beispiel für den späteren Importvertrag, kein bereits laufender Importer:

- CSV-Zeile 2: `Drink_Can350_01_FizzUpCola` → exakter Soda-Prefabpfad →
  Inventar-GUID → Hersteller-Referenzpreis 140 Yen → eigene
  `product`-/`product_asset`-Zuordnung. Identitätsfelder im Produktprefab
  stehen ab Zeile 84, Preis ab Zeile 91 und Maße ab Zeile 93.
- Variantenreferenz wird als `product_asset.visual_state` derselben SKU
  gespeichert; geöffnetes Onigiri erzeugt weder neue Ware noch eine neue SKU.
- Die vorhandenen 14 Haushaltsmodelle haben andere Definitionen. Eine
  Brücke zu einem essbaren World-Objekt braucht explizite Fähigkeit und
  ausgewählte Food-ID, nicht bloß ähnliche Namen. Siehe
  `aiko_pet/world/contracts.py:86` und `:105`.

## 4. Original-Large: Belegung, Flächen und Zuordnungsgrenzen

Vorhandener Datenbeleg:
`Layoutvergleich-2026-11-30/Layout-Analyse/JCS_Store_Large.json` mit 13.076
Transformknoten; SHA-256 `5769964d67a4561040f03dc8efb97ac07976e0d8d304e0133ff0caf892fb3be6`.
Der originale Large-Prefabhash lautet
`e4a12215fc8780ace488479da11bf81de4310b335728ea02447409b19e48ea0a`.
Native Bounds stammen aus dem bereits vorhandenen Unity-Messlauf, nicht
aus einer neuen Simulation.

| Frisch abgeglichene Metadaten | Ergebnis |
| --- | ---: |
| Aktive getaggte Produktinstanzen / unterschiedliche IDs | 9.524 / 315 |
| ShelfSurface-Komponenten / einzelne Ebenen / Hakenpunkte | 109 / 461 / 84 |
| ShelfStocker-Komponenten | 70 |
| Produktinstanzen mit nächstem Surface-Vorfahren | 9.385 |
| Surface-Baugruppen mit solchen Produktinstanzen | 66 |
| Produktinstanzen ohne Surface-Vorfahren | 139 |
| Serialisierte Karton-/Openable-Komponenten | 102 / 148 |

Der historische Transformgraph lässt sechs Unicode-IDs noch als gequotete
YAML-Escapes stehen; betroffen sind **288 Instanzen**. Nur in der privaten
Auditprojektion wurden diese Escapeformen korrekt dekodiert. Danach gehören
alle 315 IDs zum CSV. Archiv, frühere Graphdatei und Produkt-IDs wurden nicht
verändert. Dieser Decoderfall muss Bestandteil späterer synthetischer
Importtests sein.

Die 139 ohne Surface-Vorfahren verteilen sich auf Outdoor 98, Shelves 18,
HotFood 17 und Stocking 6. Beispiele sind Automaten-Schauprodukte,
Eisbeutel, Oden und Waren in einer Kiste. **Ein Renderer mit JCS_Product
ist nicht automatisch eine kaufbare Bestandeinheit:** Ein Automatensample
kann nur Display sein. Das muss im authored Planogramm entschieden werden.

Die private `large-fixture-assignment.csv` führt je Baugruppe Quell-ID,
Geschwisterpfad, Produktmenge, unterschiedliche SKU und Stockerzuordnung.
Ein Beispiel ist `JCS_Gondola_Cosmetic_1m`, Transform-ID
`3237319119719177648`, mit 183 getaggten Darstellungen aus 18 SKU.
Ein weiteres ist EndCap `10456995609336913` mit 78 Darstellungen aus sechs SKU.
Die Quell-IDs dienen dem Nachweis; fachliche Fixture-/Slot-IDs werden später
kontrolliert vergeben und mit einer Layoutrevision gebunden.

Zusätzlich wurden die Produktursprünge in den lokalen Fixture-Raum
zurückgerechnet: 9.147 der 9.385 Vorfahrenzuordnungen liegen innerhalb genau
einer serialisierten Ebenenfläche, 238 innerhalb keiner. Dabei galt eine
**offengelegte Prüftoleranz von 5 mm**, und nur Ursprung/Punktebene, nicht
vollständige Warenhülle oder Hängekontakt, wurde verglichen. Das ist eine
begrenzte geometrische Plausibilitätsprüfung und ausdrücklich **kein
kanonisches Slotmapping, Kapazitäts- oder Erreichbarkeitsnachweis**.

## 5. Kapazität, Zufall, Kartons und bewegliche Teile

Frisch aus Prefabdaten belegte Stockerwerte: alle 70 mit 4 mm Abstand und
0,35 m oberem Freiraum; `maxRows` liegt je Fixture zwischen 1 und 8,
`perHook` bei 3 oder 4. 64 enthalten eine Ausverkauft-Chance von 0,05,
sechs den Wert 0; zehn eine Unordnungs-Chance von 0,04 und drei eine
Discount-Chance von 0,15. Produktschatten und Produktcollider stehen bei
allen 70 auf 0. Kategorien-/Unterkategorien-/Familienfilter sowie Seeds sind
serialisiert. Die kommerzielle Füllmenge ist deshalb keine einzige globale
Konstante und die vorhandene Szene kein Vollkapazitätsbeweis.

Frühere, jetzt **nicht erneut codegeprüfte** Aussagen aus
`Layout-Analyse/IMPORT-UND-ASSETPLAN.md`, Abschnitte 3 und 5:
Stocker wählen Formfamilien/Varianten und erzeugen eine neue Stock-Gruppe;
Flächen-/Hookhelfer berechnen Plätze aus Produktmaßen und Abstand;
Karton-Restock prüft geometrische Belegung. Diese Helfer ersetzen keine
persistenten Reservierungen, keinen Inventory-Ledger und kein festes
Planogramm. Kein Herstellerhelfer wird aufgrund dieses M0-Berichts portiert.

Serialisierte Kartonfelder umfassen Innenmaß, Bodenhöhe, Produktreferenz,
`count`, Zustandswert sowie geschlossenes/offenes/flaches Modell. Unter den
102 Large-Komponenten besitzen 101 `count=0`, eine `count=20`; nur eine
enthält eine Produktreferenz. Die numerischen Zustandswerte sind 0/1/2.
Ohne freigegebene aktuelle Helfersemantik wird aus diesen Werten weder eine
Leerkartonregel noch ein Liefergebinde abgeleitet. Insbesondere belegt das
Paket **keinen allgemeinen Zwölferkarton**. Die zwölf Einheiten aus POC B
sind ausdrücklich eine eigene Szenariokonfiguration.

148 Openables enthalten geschlossene Pose, Achsen, Bewegungsbeträge/-dauer
und Startzustand. Diese Daten und vorhandene bewegliche Meshunterteile sind
ein Ansatzpunkt, aber keine fertigen Mitarbeitergriffe, Bedienfreigaben,
Durchgangsbedingungen oder Arbeitsanimationen. Eigene Filterung entfernt
beim aktuellen Empty-Profil Waren, Kartons, Lkw, Saison-/Regenrequisiten:
`tools/konbini/prepare_assets.py:19`, `:51`, `:152`.

Das jetzige Laufzeitmanifest stellt Modell/Hash, Transformation, Kamera,
Dach-/Deckenknoten und Welt-Boxen bereit, jedoch keine fachlichen
Regal-/SKU-/Kassen-/Mitarbeiteranker:
`web/src/room/RoomAssets.ts:42` und `:64`. Seine 148 ursprünglichen
Openable-Komponenten laufen nicht automatisch im Browser.

## 6. Preisschilder und Warenvisualisierung

Der bereits gesichtete PreisTag ist ein Grafik-/Modellasset, kein dynamischer
Preisdatensatz; vorhandene Vorschau zeigt einen festen Beispielpreis.
Sein Modell verweist auf den gemeinsamen PrintAtlas. Keine frische
Hersteller-Skriptbehauptung: das vorhandene Prefab-/GUID-Inventar weist
keinen Preis-/SKU-Controller am PriceTag aus.

Späterer Vertrag: Preislabel an `fixtureId/surfaceId/facingRange` mit SKU,
geltender Preisrevision und eigener beschriftbarer Frontfläche. Geteilten
PrintAtlas nicht global überschreiben. Ein leeres Facing behält sein Schild.
Bestätigte physische Menge steuert sichtbare Instanzen; Reservierung allein
entfernt keine Ware. Getragene Ware wechselt Darstellung, nicht Identität.
Original-Large-Darstellungen werden nicht als eigener Anfangsbestand gezählt.
Die endgültige Koordinatenumsetzung aus dem akzeptierten Export verwenden;
ältere Lagepläne hatten eine inzwischen korrigierte Spiegelung.

## 7. Aikos vorhandene Clips und konkrete Lücken

Aktuelle private `build-config.json` wurde geprüft; keine Datei wurde
ausgetauscht. Konfiguriert sind Aiko-VRM, Idle, Human-Basic-Walk und vier
Turns, das Haushaltsmanifest sowie **21 funktionale Home-/Game-Clips**.
Alle 21 Datei-Hashes stimmen mit `inputs/actions/actions.json` überein;
alle fünf HBM-Dateien mit ihrer `provenance.json`. Diese Hash-/Manifestprüfung
ist keine neue visuelle Kontaktabnahme.

| Bereich | Vorhanden | Was für POC A / spätere Arbeit fehlt |
| --- | --- | --- |
| Gehen/Drehen | Walk 0,8 s, gemessener Stride 1,39122355 m; 90° links/rechts 1 s; 180° je 2 s aus zwei 90°-Schritten. Fünf ältere native Loader-/Root-/Yaw-Prüfungen vorhanden | Neue Endgeräte-/Gangbildabnahme bleibt getrennt; kein Beweis einer Carton-Tragepose |
| Aufnehmen/Ablegen/Tragen | `pick_up` 1,634 s, `put_down` 2,334 s; Kontaktmarker 0,855/1,184 s; `hold_item` als rechter Oberkörperloop | Größen-/Höhenabhängige Griffe, Zweihandkarton, Regalhöhen, Kartonöffnung, Scanner-/Übergabekontakte |
| Betrachten/Essen/Trinken | Drei Inspect-Clips, Eat/Drink je 7,42 s mit drei Mundkontaktzeiten | Keine generelle Eignung für alle 427 Produktformen; keine automatisch erzeugten Nährwerte |
| Sitzen/Schlafen | Sofa- und Bett-Enter/Loop/Exit, jeweils drei Clips; kalibrierte Root-Presets | Andere Sitzmöbel nicht automatisch kalibriert; Toilette ist kein Sofa-Reskin |
| Freizeit/Spiel | `throw_item`, vier RPS-Clips, `read`, `shuffle_cards` | Keine vollständig belegte soziale Zwei-Actor-Interaktion oder zusätzlicher sozialer Charakter |
| Kühlschrank | Möbel, generischer Anlaufpunkt und aktuelle UI-/Foodversorgung | Tür-/Griff-/Innenfach-/Greifanker, Türzustand und tatsächlicher Vorrats-/Entnahmeloop fehlen |
| Dusche/Toilette | Statische gekaufte Möbel `bath_shower`, `bath_toilet`, `bath_sink` | Keine konfigurierten Dusch-/Toilettenclips, Bedienelement-/Körperkontakte oder vollständigen Benutzungssequenzen |
| Retail-Arbeit | Humanoidrig und allgemeine Hand-/Bodengriffe existieren | Keine konfigurierten Restock-/Scannen-/Kartonöffnen-/Kasse-Arbeitsclips; keine validierten Arbeitsplatz-/Kunden-/Warteschlangenanker |

Die 21 Home-Clips sind 2 Pick/Put, 1 Hold, 3 Inspect, 2 Eat/Drink,
3 Sofa, 3 Bett, 1 Throw, 4 RPS, 1 Read und 1 Shuffle. Die Timeline-Namen in
`aiko_pet/data/room_actions.json` sind zusätzliche Ereignis-/Verhaltensdaten,
nicht der Nachweis gleich vieler vorhandener 3D-Clips.

Das Haushaltsmanifest besitzt **14 Itemdefinitionen** mit Modell/Griff/
Griffrotation; dreizehn davon besitzen einen benutzungsspezifischen Griff.
Das Buch besitzt zusätzlich Zustandsmodelle. Diese Kontakte gelten nur für
die tatsächlich kalibrierten Modelle. Native HBM-Berichte belegen einen
angebundenen bestehenden Humanoid; es wird kein neuer Aiko-Rig benötigt,
wohl aber Aufgaben-/Objektkontaktkalibrierung.

Quellstellen: `web/src/room/RoomAssets.ts:20` (Itemgriffe),
`web/src/three/maisonette/MaisonettePlan.ts:464` (Badmöbel), `:532`
(Anlaufpunkte), `:625` (Sofa/Bett-Kontakte),
`aiko_pet/world/maisonette.py:179` (generische Interaktionsanker).
Ein generischer Fußpunkt ist kein nachgewiesener Hand-/Dusch-/Toilettenkontakt.

## 8. Entscheidungen und nächste Abnahme

1. Vorhandene Bibliothek/Belege weiterverwenden; kein erneuter Komplettimport.
2. Katalogspalten exakt übernehmen, Nullable-Brand/Unicode und gerundete
   Maße in Importregeln aufnehmen. Slotkapazität getrennt validieren.
3. Für POC B eine vorhandene industrielle SKU auswählen. Zwölfergebinde,
   Einkaufspreis, Startbudget, Preis-/Nachfrageregeln und Lieferzeit als
   eigene versionierte Konfiguration beschließen, nicht aus Assets erraten.
4. Fachliche Layoutbeilage mit dauerhaftem Fixture-/Surface-/Slot-/Label- und
   Arbeitsankermapping erarbeiten; verbliebene Zuordnungsfälle sichtbar halten.
5. Für POC A Kühlschrank-/Dusche-/Toilette-/Social-Ressourcen samt Kontakt-
   und Aktionslücken gezielt schließen. Vorhandene Geometrie allein erfüllt
   die sieben Bedürfnisabläufe nicht.
6. Asset-/Animationsabnahme mit den echten Modellen und Übergängen bleibt
   erforderlich. M0 hat keinen neuen Storebetrieb oder POC implementiert.

Private reproduzierbare Belege unter dem oben verlinkten Auditordner:
`audit_assets.py`, `catalog-audit.json`, `csv-prefab-dimension-differences.json`,
`large-placement-audit.json`, `large-fixture-assignment.csv`,
`large-serialized-component-metadata.json`, `large-geometric-association.json`,
`action-and-anchor-audit.json` und `source-hashes.json`.
