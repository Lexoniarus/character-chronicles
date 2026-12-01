# M0 Implementierungsplan für beide POCs

Stand: **01.12.2026**. Aus dem [Audit](README.md) abgeleiteter Arbeitsplan,
keine durch diesen Bericht gestartete Implementierung. Die Abnahmelisten des
[Masterplans](../../MASTERPLAN_V0_2.md) bleiben maßgeblich: elf Kriterien für
POC A, fünfzehn für POC B. Vollständiges Personal-/Managementsystem und
Aikos spätere Marktschichten erweitern diese POC-Abnahme nicht.

## 1. Verbindliche technische Richtung aus dem Audit

1. **Bestehende World und Charakterlogik kontrolliert weiterentwickeln.**
   World führt objektive Gegenstände, Verwahrung und künftigen Bestand.
   PetState/PetMind sind heutige Implementierungsnamen; ihre nutzbaren
   Zustände und Regeln werden in die gemeinsame NPC-/Character-Domäne
   überführt. ObjectIntentions, Interaktionen und Ernährungsregeln bleiben
   Ausgangspunkt. Keine zweite Zustandskopie während der Migration.
2. **Kein fremdes vollständiges Retailpaket importieren.** Die geprüften
   Services liefern nützliche Muster und Testszenarien, aber keine passende
   atomare Waren-/Geld-/Eigentumsgrenze. Konkrete Entscheidungen stehen in
   [Retail Reuse](RETAIL_REUSE.md); bei späterem Port Umfang, SHA und Notices erfassen.
3. **Gemeinsame Session statt neuer Logik im Renderer.** Eine World-Session
   komponiert Actors, Orte, Zeit, Activities und Unit of Work. RoomSession
   bleibt zunächst kompatibler Wohnungs-/API-Adapter. Views führen keine
   zweite Inventory-, Need- oder Cash-Wahrheit.
4. **Eine Actoridentität mit zwei Kameramodi.** Der Roboter besitzt dieselbe
   Position, Activity und Verwahrung in First Person und Top-down. Kamera-
   oder Handmodellwechsel erzeugt weder neuen Actor noch neue Ware.
5. **Katalog und Save trennen, Integrität ausdrücklich lösen.** Bevorzugt
   read-only versionierter `catalog.sqlite3` und ein gemeinsamer schreibbarer
   `state.sqlite3`. SQLite kann keine FK-Grenze zwischen beiden Dateien
   erzwingen; Katalogzulassung und zustandslokale Referenzen sind notwendig.
6. **Physische Teilcommits dauerhaft speichern.** Der jetzige Room-Codec
   normalisiert transiente Verwahrung. Der neue Vertrag muss Karton in Hand,
   Teilauffüllung, Kundenkorb und Geschäftsbeleg tatsächlich wiederherstellen.
   Bestehende Legacy-Recovery wird dabei ausdrücklich kompatibel gehalten.
7. **Recast als begrenzter Routingbaustein.** Query-/Worker-Anbindung ist die
   positive Bibliotheksrichtung, kein zweiter Positionsowner. Zielpolygon,
   Endlage, Route-/Geometriestand und Actorprofil validieren. Crowd-Positionen
   nicht parallel zur Core-Bewegung fortschreiben. GOAPy unverändert verwerfen;
   PyTrees für beide ersten POCs vorerst zurückstellen.

## 2. Gemeinsame fachliche Verträge

Diese Felder beschreiben den benötigten Vertrag, keine neu angelegten Klassen.
Konkrete Erweiterungsdateien und bestehende Schutztests stehen in
[Core Foundation, Abschnitt 8](CORE_FOUNDATION.md).

| Vertrag | Erforderliche Bedeutung |
| --- | --- |
| Actor | Stabile Actor-ID, Art, Verfügbarkeit, Ort/Pose und aktuelle Hand-/Activityreferenz; selbst ohne Needs |
| Vollwertiger NPC / Character | Einer der zwölf spielrelevanten NPCs mit eigenem persistentem Charakterzustand und tiefer Simulation, getrennt von Actor; bestehende PetState-/PetMind-Regeln kontrolliert überführen |
| Einfacher NPC | Aufgabenbezogener Zustand für Straße oder Laden, ohne vollständigen Need-/Persönlichkeits-/Erinnerungskern; Einkäufe nutzen trotzdem dieselbe autoritative Marktlogik |
| Ort/Pose | Stabile Location-ID, lokale Meterpose/Heading und versionierte Transformation zu Sakura; RoomChart bleibt Legacyadapter, keine negativen Werte in bisheriges WorldPosition-Feld schreiben |
| Ressource | Gebäude-/Raum-/Regal-/Scanner-/Kassen-/Toilettenkennung, erlaubte Benutzung, Körper-/Handanker und Kapazität |
| Ware/Behälter | SKU/Katalogversion, Einheit/Charge, Eigentümer und genau eine physische Verwahrung; Karton, Regal und Korb sind echte Orte/Container |
| Reservierung | Claim auf Einheit, Menge oder exklusiven Arbeitsplatz; kein zusätzlicher Warenort und kein weiterer Bestand |
| Activity | Actor, Intention, Ziel, Phase, Claims, Weg-/Kontaktbedingungen, Zeit und bestätigte Teiloperationen |
| Geschäftsvorgang | Dauerhafte Operation-ID, Eingabefingerprint, erwartete Revisionen, Status und Ergebnisbeleg; Preis und Geldbetrag als Integer |
| Navigation | Anfrage mit Actorprofil, Start/Ziel, Location-/Geometrieversion; Ergebnis ist prüfbarer Routenvorschlag, nicht eigenmächtige Positionsänderung |
| Darstellung | Immutable Reads und referenzierte Modelle/Anker; Input äußert Absicht, verspätete Animation meldet nur passende Activity-/Phasenidentität |

Eine Aufnahme verschiebt dieselbe Ware in Actor-/Behälterverwahrung. Eine
spätere Ablage ist ein eigener bestätigter Transfer. Abbruch nach Aufnahme
verlangt tatsächliches Abstellen/Übergeben oder erhaltene Verwahrung; keine
unsichtbare Rückbuchung ins Lager. Bezahlte Kundenware wechselt Eigentümer;
ein vor der Zahlung gefüllter Kundenkorb gehört weiterhin zum Betriebsbestand.

Wahrnehmung und Erinnerung bleiben subjektiv. Dass der World-Owner einen
Bestand kennt, macht diesen nicht automatisch Aiko bekannt oder für sie essbar.
Autonome Haushaltsversorgung nutzt erlaubte eigene Ware und vorhandene
Food-/Drink-Regeln. Ladenware, Mitarbeitertransport und Kundeneigentum dürfen
keine bisherigen Fütterungs-/Geschenk- oder Offline-Verbrauchseffekte auslösen.

## 3. Gemeinsame Grundlage in prüfbaren Slices

Jeder Slice liefert Code, Tests, Migration/Recovery soweit betroffen und
einen begrenzten Renderer-/Assetnachweis. Neue Dateinamen sind Vorschläge;
ein Slice ist kein Auftrag, alle im Datenmodell beschriebenen Tabellen
vorab gleichzeitig anzulegen.

| Slice | Konkreter Umfang / betroffene Grenzen | Abschlussnachweis |
| --- | --- | --- |
| F0 Regression und Messgate | `scripts/run_character_checks.py`, CI, Testgruppen, Coverage-Tooling; aktuelle Object-/Need-/Mind-/Zeit-/Save-Tests ausdrücklich aufnehmen | Alte Room-/Spiele-/Dialog-/Motion-/Launcherfälle grün; neue/ausgelagerte Core-Module mit 100 % Statement-/Branch-Abdeckung im vereinbarten Messumfang. Unberührter Desktopcode nicht durch pauschale Excludes als neue Core-Abdeckung ausgeben |
| F1 World-Session, Actors und Orte | `browser/bootstrap.py`, `frontend/room_session.py`, `world/state.py`, `world/contracts.py`, `world/room.py`; vorgeschlagene `application/world_session.py`, `world/actors.py`, `world/locations.py`; Zuordnung zur eigenständigen Character-Domäne festlegen | Bestehende Aiko/Room-IDs und Schema-9-Save laden; Aiko, Roboter und Testkunde besitzen unabhängige Posen; Actor ohne Needs, Roboter/einfacher Kunde ohne vollständigen Character-Zustand; Modell erlaubt zwölf individuelle vollwertige NPCs; Location-/Floor-Wechsel eindeutig |
| F2 Inventory und dauerhafte Operationen | `world/state.py`, ObjectCustody/-Consumption, neue Inventorygrenze und Infrastructure-Mapper; gemeinsame State-Transaktion | Zwei Actors können verschiedene Objekte halten; letzte Einheit nur einmal beanspruchbar; Zwölfermenge über alle Orte erhalten; Verbot fremder Nahrung; Retry/Crash ohne halbe Buchung |
| F3 Activity-Runner und Präsentationsvertrag | `object_interaction.py`, `object_interaction_state.py`, `room_runtime.py`, `room_movement.py`, `room_posture.py`, `game_preparation.py`; gemeinsame Activity-/Environmentports | Intention bis Abschluss mit Claims, Weg, Ausrichtung, Kontakt und Teilcommit; Pause/Cancel/Reload in jeder Phase; bestehende Sofa-/Bett-/Verzehr-/Spieleabläufe erhalten |
| F4 Navigation und Actor-Eingabe | Bestehende Maisonette als Adapter behalten, Store-/Portalgraph, Recast-Queryadapter und Actorprofil; PointerLockControls nur Eingabe/Kamera | Wohnung und Store mit realen Körper-/Kartonmaßen und Türen prüfen; Teilweg darf nicht als Ankunft gelten; stale Route ablehnen; FPS und Click-Auftrag führen durch denselben Core |
| F5 Datenpipeline und Katalogzulassung | Private deterministische Import-/Layoutwerkzeuge, `infrastructure`-Katalogadapter, Save-Katalogzulassung | 427 IDs inkl. Unicode exakt und ohne Namensschlüssel; Prefab-/Materialclosure; Nullmarken und Maßrundung korrekt; fehlende/retired SKU führen zu definierter Migration statt Warenverlust |
| F6 Gezielte Ressourcen-/Modellaufbereitung | Versioniertes Anker-/Layoutmanifest; Roboter-Body/FPS, Haushalts- und POC-B-Aktionen | Sauber gefilterte Rig-/Clipzuordnung; benötigte Kontakte und sichtbare Phasen am echten Modell; kein blindes Laden aller Herstellerbestückungen oder nicht benötigter Actionsets |

F4/F5/F6 können nach den Verträgen teilweise parallel laufen. Ein vollständiger
neuer Stadtsimulator ist keine Voraussetzung, um die beiden lokalen POCs zu
prüfen. Die Grenzen müssen spätere Stadt-/Gebäudeübergänge jedoch zulassen.

## 4. POC A Autonomous Living

| Slice | Umfang | Abnahme |
| --- | --- | --- |
| A1 Zwei neue Needs | Hygiene und Harndrang in `pet/needs.py`, `state_values.py`, `state.py`, `progression.py`, Balance/Validierung, SQLite-/Debug-/Readmapping ergänzen | Alte fünf Needkurven bleiben stabil; neue Richtung, Grenzwerte, Pause/Offline und Migration geprüft. Illustrative Prozente aus dem Masterplan sind keine Save-Defaults |
| A2 Tatsächliche Haushaltsressourcen | Kühlschrank/Vorrat, Dusche/Waschbecken, Toilette und Buch/Freizeit mit gemeinsamer Inventory-/Activitygrenze, Zuständen, Claims und Hand-/Körperankern anbinden | Gerät/Objekt auswählen, erreichbar anlaufen, sichtbare passende Handlung, genau ein qualifizierter Effekt. Statisches Möbel oder generischer Fußpunkt gilt nicht als fertige Benutzung |
| A3 Autonome Auswahl | Vorhandene ObjectIntentions/-Behavior, Sleep/Leisure und PetMind in der NPC-/Character-Domäne koordinieren; vorgeschlagener `needs_activities.py` ohne parallelen Charakterzustand | Mehrere Needs gewichten, laufende sichere Tätigkeit schützen, Dringlichkeit und Ressourcen beachten, erfolglose Ziele sinnvoll neu bewerten; kein Flattern zwischen zwei Aktionen; Aiko als erster Nachweis des gemeinsamen Modells |
| A4 Sozialer Gegenüber | Zweiter Actor mit autonomer Antwort; actorbezogene gemeinsame Gesprächs-/positive Interaktionsactivity | Beide Seiten können annehmen/ablehnen; eigener Actor-Paar-/Phasenbeleg; kein vorgetäuschter Benutzerkontakt und keine wiederholte Zuneigung allein durch Anwesenheit |
| A5 Natürliches Szenario | Alle sieben Needs über echte Fortschreibung und Resources durchlaufen lassen, anschließend Save/Restore | Elf Masterplan-Kriterien vollständig; keine erforderlichen Versorgungs- oder Debugklicks; fehlende Ressource/anderer Actor beschäftigt werden ebenfalls geprüft |

Die zwölf vollwertigen NPCs gehören zum Gesamtziel. POC A verwendet Aiko als
ersten Nachweis; alle zwölf vollständig auszugestalten ist kein POC-Gate.
Ein autonom reagierender Roboter ist der naheliegende soziale POC-Partner.
Ein einfacher ausdrücklich benannter Testactor ist alternativ möglich. Es
wird kein weiterer Hauptcharakter mit ungeklärter Persönlichkeit vorausgesetzt.
Welche positive Interaktion den Zuneigungsbedarf qualifiziert, ist eine noch
zu beschließende fachliche Regel; vorhandene Benutzer-Care-Ereignisse werden
dafür nicht einfach stellvertretend aufgerufen.

Die 21 Home-Clips und fünf HBM-Dateien bleiben Ausgangspunkt. Die im Audit
fehlenden vollständigen Kühlschrank-/Dusch-/Toiletten-/Partnerabläufe müssen
gezielt geschlossen werden. Der POC ist nicht abgeschlossen, wenn nur ein
Needwert nach einer Wartezeit geändert wird.

## 5. POC B Supermarket

Kleinster vollständiger Nachweis ist eine vorhandene industrielle SKU, ein
passender Karton, ein Lager-/Regalziel, ein Scanner/Kassenplatz, ein Roboter
und ein autonomer Kunde. Die Zwölfermenge ist ein Masterplan-Abnahmeszenario,
keine aus dem Herstellerpaket abgeleitete allgemeine Liefergebindegröße.

| Slice | Umfang | Abnahme |
| --- | --- | --- |
| B1 Sortiment und Preise | Vollständigen Katalog lesbar halten, eine SKU fürs Szenario aktivieren; Preislabel und Backendpreis derselben Zuordnung/Revision | Original-Referenzpreis von aktuellem Angebot getrennt; leeres Regal behält Label; kein globales Überschreiben des PrintAtlas |
| B2 Bestellung und Lieferung | Bestellung, Storekonto, konfiguriertes Liefergebinde/-zeit, einmalige Ankunft und Annahme | Geldbelastung und Auftrag atomar; fehlendes Modell verursacht keinen Lieferverlust; Retry/Reload erzeugt keinen zweiten Karton |
| B3 Physische Warenarbeit | Karton greifen/tragen/abstellen/öffnen, passende Menge reservieren und ins Regal übertragen | Ware bleibt über Hand/Karton/Regal nachvollziehbar; Restmenge korrekt; falsches/volles Regal und Abbruch nach Aufnahme sicher |
| B4 Kunden und Öffnungszustand | Öffnen/Schließen, Testkunde mit endlichem Budget und Einkaufsvorhaben, Route/Regal/Queue/Exit | Kunde nimmt nur verfügbare zugängliche bezahlbare Ware; zwei Kunden erhalten nicht dieselbe letzte Einheit; kein Mindest-RNG trotz fehlendem Geld |
| B5 Scannen und Verkauf | Spieler scannt; geprüfte Zahlung, Preisbeleg, Eigentums-/Geld-/Bestandsübergang in einer State-Transaktion | Doppelter/veralteter Scan oder Pay bucht nicht doppelt; gleicher Geschäftsschlüssel mit anderen Eingaben wird abgelehnt; Save vor/nach Zahlung korrekt |
| B6 Kameras und natürlicher Gesamtloop | First Person und Top-down auf demselben Actor, Wiederholung mit weiteren Kunden und Restore mitten im Ablauf | Fünfzehn Masterplan-Kriterien, gleiche Hand und Activity nach Kamerawechsel; keine obligatorischen Debugkunden/Bestandsänderungen für den normalen Ablauf |

Geeigneter Datenkandidat ist zum Beispiel die vorhandene Cola-SKU
`Drink_Can350_01_FizzUpCola`; sie besitzt Maße und einen Referenzpreis von
140 Yen. Diese Nennung aktiviert sie nicht im aktuellen Spiel. Einkaufspreis,
Startbudget, Gebinde, Lieferdauer und Nachfrageparameter bleiben bewusst
versionierte Spielkonfiguration. Ein vom Roboter bedienter Markt-Testaccount
braucht Bestell-/Öffnungs-/Kassenrechte, aber noch keine Karriere-/Lohnsimulation.

## 6. Speicher- und Datengrenze

Das [Datenmodell](DATA_MODEL.md) ist ein in Memory geprüftes Schemaangebot.
Seine acht Katalog- und 24 Zustandstabellen sind nach POC/Später klassifiziert,
keine Anweisung zu einem gleichzeitigen Komplettumbau.

- Roh-SKU und Source-ID exakt erhalten, nicht aus Namen oder ASCII-Slugs ableiten.
- Katalogversion/-hash im Save zulassen; State-FKs zeigen auf zugelassene lokale
  Referenzen. Aktueller Katalog und gespeicherte Ware müssen kompatibel sein.
- Retired/geänderte Produkte ausdrücklich migrieren oder erhalten; nie beim
  Katalogupdate sämtliche betroffenen Einheiten löschen.
- Alle mutablen Actor-/Ware-/Activity-/Geldowner gemeinsam speichern.
  Kein Mapper führt unabhängig seinen eigenen Commit aus.
- Erst Transaktion beenden, dann auf externen IDBFS-Flush warten. Erfolgreicher
  Browserabschluss setzt auch dessen Bestätigung voraus. Der 64-Antworten-RAMcache
  bleibt Transporthilfe, kein dauerhafter Geschäftsbeleg.
- Migration und Neustart von Schema 9 erhalten bestehende IDs, Memory,
  Ernährungseffekte, Minispiele und Haushaltzustände. Neue Custodyphasen werden
  nicht unbemerkt durch den Legacy-Room-Codec normalisiert.

## 7. Noch zu bestätigende Produktentscheidungen

Diese Punkte brauchen keine erneute Grundprüfung der sechs Retailrepos. Sie
sind konkrete Konfigurations-/Verhaltensentscheidungen vor den betroffenen Slices.

| Entscheidung | Vorschlag für die POCs | Vor welchem Schritt festlegen? |
| --- | --- | --- |
| Roboter | Corebreaker als Modellkandidat weiterführen; Quaternius als tatsächlich animierte Alternative; kein ungeprüfter Aiko-Rigtausch | Finale Modell-/Clipaufbereitung und Controllerabnahme |
| Zeit und Offline | Eine injizierte Zeitbasis; Pause konsistent; bestehende Pet-Recovery schützen, kein stillschweigender Offline-Umsatz | F3 und A1/B2-Zeitregeln |
| Sozialer Partner und Zuneigung | Autonom reagierender Roboter oder ausdrücklich gewählter Testactor; qualifizierte gegenseitige Interaktion | A4 |
| Spielwirtschaft | Yen beibehalten; eine aktivierte industrielle SKU, konfigurierter Testlieferant und endliches Store-/Kundenbudget | B1/B2 |
| Preisänderung während Einkauf | Vorschlag: Preis bei Entnahme im Korb festhalten und auf Beleg übernehmen | B1/B5 |
| Neue Need-Startwerte / Effekte | Balancewerte und Migrationsdefaults ausdrücklich wählen, alte fünf Werte erhalten | A1/A2 |
| Proprietäre Quellen | Rechte und autorisierten Verarbeitungsweg pro Paket klären; vorhandene eigene/zulässige Quellen und synthetische Fixtures weiterverwenden | Neue modellgestützte Herstellerquellportierung bzw. Aufnahme betroffener Derivate |

## 8. Spätere Verbindung und Umfangsschutz

Nach getrennter POC-Abnahme verbindet der Life-Loop Haushaltvorrat,
Einkaufsentscheidung, Charakterbudget, Stadt-/Gebäudewege und Einlagerung zu Hause.
Anschließend kann Aiko dieselben Activities als Angestellte verwenden.
Employment, Arbeitszeiten, Schichten, Pausen, Aufgabenprioritäten, Übergaben
und weiterer Personalbestand sind ein eigener geplanter Ausbau.
Arbeit und Einkauf sind Rollen unabhängig von der Simulationstiefe: Aiko
behält dabei ihren Charakterzustand. Einfache Kunden und Passanten erhalten
nur die für ihren Ablauf nötigen Zustände. Der gemeinsame Unterbau ist von
Beginn an für die zwölf individuellen vollwertigen NPCs auszulegen.

Für die ersten POCs werden keine Farm, Café/Restaurant, Marketing,
Konkurrenzwirtschaft, Lieferkettenoptimierung mit Stockpyl, komplette
Personalverwaltung oder Robotermanagementkarriere vorausgesetzt. Schnittstellen
dürfen diese Ziele ermöglichen, ohne sie vorab vollständig zu implementieren.

**Nächster konkreter Coding-Auftrag nach gesonderter Beauftragung:** F0 und
F1 als begrenzter erster Foundation-Slice mit bestehenden Save-/Roomregressionen.
Parallel können die erlaubten Daten-/Modellvorbereitungen F5/F6 konkretisiert
werden. Keine automatische Runtime-Abhängigkeit, Migration oder Spielstandsänderung
folgt aus dem Abschluss dieses Audits.
