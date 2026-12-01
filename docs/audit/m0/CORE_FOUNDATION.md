# M0 – Core Foundation: Iststand, Reuse und Refactoring

Stand: 01.12.2026. **Audit ausgeführt; keine POC-/Produktimplementierung.**
Grundlage: [M0-Auftrag](../../MILESTONE_0_FOUNDATION_REUSE_AUDIT.md) und
[Masterplan V0.2](../../MASTERPLAN_V0_2.md). Das Audit bewertet beide POCs;
Aikos spätere Mitarbeit bleibt ein Anschlussfall, kein POC-B-Zusatzkriterium.

Repository: `E:/CharacterChronicles/CharacterChronicles`, HEAD
`98a93b086bcaf3dae40b7e4a82c01ab2f6eebb62` **plus vorhandener lokaler Arbeitsstand**.
Kurzpfade in den Core-Tabellen beginnen unter `aiko_pet/`, sofern kein anderes
Top-Level-Verzeichnis genannt ist. Alle folgenden Quellstellen beziehen sich auf diesen Arbeitsstand, nicht nur
auf HEAD. Alte Aiko-Worktree-Berichte liefern Geschichte, keine aktuelle
Implementierungszusage. Produktdateien wurden nicht geändert. Private
Prüfbelege: `E:/CharacterChronicles/lokale-daten/audit/m0-2026-12-01/core/`.

## 1. Entscheidungen aus dem Iststand

1. **WorldState bleibt der Ausgangspunkt für die objektive Welt.** Kein
   paralleles Retail-Inventar, das dieselben Einheiten unabhängig zählt.
2. **Nutzbare Charakterzustände und Autonomie erhalten und überführen.**
   PetState/PetMind sind heutige Implementierungsnamen, kein Pet-Zielmodell.
   Die vorhandene verteilte Autonomie wird in einer gemeinsamen NPC-/Character-
   Domäne koordiniert; weder zweiter Charakterzustand noch ungeprüfter Ersatz
   durch GOAP/Behaviour Trees.
3. **RoomSession entlasten, nicht zum Stadt-/Marktmonolithen ausbauen.**
   Gemeinsame Session-Komposition, Actors, Orte und Activities gehören in
   Application-/World-Grenzen; Room bleibt Adapter und Projektion.
4. **Save-Recovery ausdrücklich weiterentwickeln.** Der heutige World-Codec
   normalisiert gehaltene/fallende Gegenstände auf sicheren Boden. Er ist
   kein dauerhafter Karton-/Actor-Custody- oder Activity-Savevertrag.
5. **Desktop nicht pauschal löschen.** Aktive native Aufrufer existieren;
   nicht geladene Dateien werden heute teilweise trotzdem ausgeliefert.
6. **100 % Coverage ist noch kein vorhandenes Gate.** Messung und gezielte
   Headless-Domain-Testauswahl müssen vor neuen Core-Slices eingeführt werden.

**Konzeptpräzisierung vom 01.12.2026:** Actor ist die neutrale technische
Weltgrundlage und besitzt keine Needs. Das Ziel umfasst zwölf vollwertige
spielrelevante NPCs mit individuellen persistenten Charakterzuständen und
tiefer Simulation. Daneben stehen einfache Laden-/Straßen-NPCs mit begrenztem
Aufgabenzustand sowie der Spielerroboter. Character-Zustand ist eine separate
Zuordnung zur Actoridentität, keine Pflicht für jeden Actor. Kunden- und
Mitarbeiterrollen sind davon unabhängig. Die folgenden Pet-/Aiko-Quellnamen
belegen den Iststand; sie schreiben keine Aiko-Sonderarchitektur als Ziel vor.
POC A beginnt mit Aiko, ohne zwölf fertige Charaktere als Abnahme zu verlangen.

## 2. Bestehende Owner und konkrete Erweiterungsstellen

| Iststand / Quelle | Verantwortung heute | Bedeutung für POC A/B |
| --- | --- | --- |
| `aiko_pet/world/state.py:45`, `:69`, `:73`, `:82` | Ein Owner-Thread, immutable Snapshots, World-/Objekt-Revision, Room-Position | Erhalten; Actors/Locations/Inventory in derselben objektiven Welt erweitern |
| `world/contracts.py:19`, `:86`, `:110`, `:121`, `:135` | Positive logische X/Höhe; Definition mit Asset/Food/Capabilities; konkrete Instanzen | Keine Actor-ID, Eigentumsrechte, Container, Stück-/Chargenmengen oder Preise vorhanden |
| `world/state.py:304`, `:320`, `:492`, `:502` | Autorisierte Aufnahme, Revisions-/Statusprüfung, global freier `PET_HELD`/`USER_HELD`-Slot | Actorbezogene Verwahrung benötigt neuen Vertrag; nicht pro Actor eine World kopieren |
| `world/room.py:18`, `:43` | Positive RoomPoint-Charts; genau ein `RoomSpatialState.pet`, Objekt-Tiefen | Kein Stadt-Actor-Register; negative Sakura-Meter nicht in dieses Feld schreiben |
| `frontend/room_session.py:74`, `:91`, `:138`, `:382`, `:398`, `:608`, `:846` | Komposition, Uhr, Runtime, gemeinsamer Save, Tick, Commands/Snapshot | Runtime-unabhängige Komposition herauslösen; bestehende Views/Commands kompatibel halten |
| `frontend/room_runtime.py:67`, `:96`, `:417`, `:540`, `:711`, `:1017` | Maisonette-Navigation, Ruf, Objektgesten, Perception/Interaction/Movement-Verknüpfung | Room-Umgebungsannahmen extrahieren, keine fremde Stadtwahrheit in ThreeRoomView |
| `world/maisonette_navigation.py:95`, `frontend/room_movement.py:23` | Boden-/Treppenrouting und ein transienter Route-Executor | Wohnungsroute als Adapter erhalten; Stadt-/Store-Graph und Actor-Routen fehlen |
| `application/object_awareness.py:694`, `pet/mind/object_memory.py:18` | Subjektive Auswahl/Erinnerung getrennt von tatsächlichen Instanzen | Wissen bleibt Actor-/Mind-bezogen; keinen objektiven Lagerbestand als Erinnerung ausgeben |
| `application/object_custody.py:12`, `:17` | World-/Memory-Wechsel mit gemeinsamer Recovery | Wiederverwenden; um Besitz-/Actor-/Container-Prüfung erweitern |
| `application/object_consumption.py:36`, `:126`, `:195`, `:222` | Bestehende Food-/Drink-Wirkung, einmalige Effekte, bekannte Vorräte | Ernährungsregeln erhalten; nur erlaubte eigene Waren als Vorrat zulassen |
| `browser/bootstrap.py:37`, `:52`, `:68` | Lokale Python-Session mit SQLite, injizierter Mind, World | Kein Cloud-/HTTP-Backend für die POCs erforderlich |

**Live-Probe:** Zwei ruhende synthetische Objekte erzeugt, erstes aufgenommen,
zweite Aufnahme mit `pet_occupied` abgelehnt; kompletter World-Snapshot blieb
beim Fehler gleich. Die Einschränkung ist global, nicht nur ein UI-Limit.
`ObjectDefinition` hat tatsächlich nur `definition_id`, `asset_id`, `food_id`,
`interactions`; es gibt keine versteckte Preis-/Inventardomäne.

## 3. PetMind, sieben Bedürfnisse und POC A

`pet/state.py:103` besitzt als einziger mutabler Pet-Owner `PetValues`
(`pet/state_values.py:22`). `PetState.needs` (`state.py:193`) und
`pet/needs.py:10` enthalten fünf Werte. Stimmung, Freundschaft, Moodlets,
Wünsche und Erinnerungen sind eigenständige vorhandene Regeln und bleiben es.

| Zielbedürfnis | Vorhanden | POC-A-Lücke |
| --- | --- | --- |
| Sättigung | Decay in `pet/progression.py:135`; Objektwahrnehmung/-intention, Aufheben/Verzehr, bekannter Offline-Vorrat | Haushaltvorrat/Kühlschrank, Zugriffsrechte, Ressourcenreservierung und sichtbarer Zugriff |
| Energie | Schlaf-/Erholungsregeln, Bettweg und Posture in `frontend/room_session.py:281`, `:289`, `:269`; `pet/lifecycle.py:135` | In gemeinsame Activities/Arbitration aufnehmen; reale Ressource und Weg weiterhin prüfen |
| Spaß | Eigener Wert/Decay; bewertete Spielresultate (`pet/state.py:563`), vorhandenes Lesen/Content | Keine allgemeine autonome Auswahl von Freizeitobjekt/Schreibtisch mit garantiertem sichtbaren Effekt; `RoomLeisure` ist nur Ausflug/Idle |
| Soziales | Wert/Decay; Talk-/Content-/Spiel-Effekte (`pet/care_actions.py:221`, `state.py:448`) | Selbständig Partner wählen, anfragen, treffen und bestätigte gemeinsame soziale Activity ausführen |
| Zuneigung | Wert/Decay, Petting-/Grenzregeln (`care_actions.py:235`, `interaction_rules.py:162`) | Reaktionsfähiger Partner, Zustimmung/Abweisung und Actor-bezogene Beziehung; keine automatisch erfüllte Nähe durch bloße Kamera |
| Hygiene | Kein Feld in `NeedLevels` oder `PetValues` | Definition, Zeitverlauf, Dusche/Waschbecken-Ressource, Wirkung, Unterbrechung, Save/Debug/Dialog |
| Harndrang | Kein Feld in `NeedLevels` oder `PetValues` | Steigender Druck/Entlastung, Toilettenressource, Dringlichkeit, Activity, Save/Debug/Dialog |

**Kein vollständiger Planner in PetMind:** `pet/mind/mind.py:57` wählt
situationsbezogene Reaktionen, Gesprächston, Klick-/Kontaktantworten und
beobachteten Arbeitskontext. Die existierende Entscheidungsarbeit liegt zudem
in `pet/mind/object_intentions.py:77` (stabiler Objektwunsch, Retry, Bedarf/
Distanz/Verfügbarkeit), `application/object_behavior.py:136`,
`application/object_interaction.py:52`, `pet/wish_selection.py:97`,
`application/session_time.py:20` und `frontend/room_leisure.py:12`.
Wünsche sind keine bereits ausgeführten Aktivitäten; ein Idle-Ausflug ist
keine selbständige Versorgung der fünf heutigen Bedürfnisse.

**Empfehlung:** Ein kleiner datengetriebener Need-/Activity-Selector liest die
sieben Need-Werte, Ressourcen, Actor-Verfügbarkeit, Distanz, Charakterprofil,
Tageszeit und aktuelle Activity. Dringlichkeit, Mindestbindedauer und
Wechselhysterese verhindern Flattern. Er delegiert Food/Sleep/Read/Care an die
bestehenden Owner. PyTrees/GOAP bleibt bis zur externen Evaluation eine
Implementierungsoption; keine neue Bibliothek wurde hier ausgewählt.
PetMind liefert weiterhin Persönlichkeit, Reaktionen und Dialogauswahl.

**Sozialer Partner als echte Voraussetzung:** `SocialCompletion`
(`pet/interaction_events.py:76`) benennt Kategorie, Sequenz und Content,
keinen zweiten Actor. `frontend/room_content.py:42` lädt Content; es ist keine
NPC-Sozialsimulation. `application/contact.py:48` bedient Benutzerkontakt.
POC A braucht mindestens einen autonomen, lokal reagierenden Partner
(Roboter/Testfigur) mit stabiler Actor-ID, Ort, Verfügbarkeit, Antwortpolicy
und Beteiligung an derselben Activity. Ein rein manuell gesteuerter Roboter
oder ein Witzabruf erfüllt die klickfreie Abnahme nicht. Beziehungspaar und
Zustimmung sind zu planen; kein automatisch romantischer Spielerpartner.

## 4. Wiederverwendbare Interaktion und gemeinsamer Activity-Vertrag

`application/object_interaction_state.py:20` enthält eine transiente
`InteractionEpisode` mit Subjekt, Herkunft, Phase-/Effekt-Belegen und
Fortsetzung; `:115` enthält einen begrenzten SearchTask, keinen allgemeinen
Arbeitsauftrag. `object_interaction.py:414` startet eine Episode,
`:424` invalidiert alte Phasen vor Callbacks. Admission, Perception,
Mind-Intention, Ausführung, Custody, Consumption und Präsentation sind bereits
getrennt. `frontend/game_preparation.py:21` und `frontend/room_posture.py:30`
liefern brauchbare Vorbilder für Route → Intro → Sitzen → Ausführung sowie
sicheres Aufstehen/Abbrechen. Diese Funktionen erhalten, nicht neu kopieren.

Zielvertrag (Vorschlag, noch nicht implementiert):

`Intention → Validierung → Ressourcen-/Mengenclaim → Route/Ausrichtung → Ausführung → bestätigter Teilcommit → Abschluss/Abbruch`.

Eine Activity hat stabile ID, Actor, Ziel/Objekte, Phase, Claims und bereits
bestätigte Effekte. Mehrschrittige Tätigkeiten besitzen Aufnahme- und Ablage-
Commit getrennt. Nur fachlich zulässige Zeit-/Kontaktbelege erlauben den
Commit; ein spät eintreffender oder wiederholter GPU-/Animationscallback
nicht. Schichtende/Abbruch vor Aufnahme löst Claims; nach Aufnahme bleiben
Ware und Verwahrung real erhalten, bis sie sicher abgelegt/übergeben sind.
Gemeinsame Effects-/Resource-Claims koordinieren Aiko, Roboter und Kunde.

## 5. Ein Bestand, Actors, Orte, Preise

**Empfohlener Bestand:** World-/Inventory-Owner führt reale Einheiten bzw.
Mengenpositionen mit SKU, optional Charge, physischem Ort und Eigentümer.
Lieferung, Karton, Regal, Actor-Hand und Kundenkorb sind Orte/Verwahrung.
Reservierung ist orthogonal: zehn Einheiten im Regal, davon zwei reserviert,
bleiben zehn; verfügbar sind acht. Store-Restmengen und Regalfüllung werden
abgeleitet. Sichtbare Kopien sind keine zusätzliche Ware. Materialisierung
muss eine aggregierte Einheit atomar in eine konkrete Instanz überführen,
mit disjunkter Bilanz statt gleichzeitiger Doppelzählung.

`PET_HELD` darf nicht pauschal durch mehrere WorldState-Instanzen umgangen
werden. Actors erhalten eigene Hand-/Containerkapazitäten; Aikos bestehende
Pet-/Mind-Instanz wird referenziert. Roboter und POC-Kunde benötigen nicht
automatisch Aikos vollständigen PetState. Eigentum und Verwahrung bleiben
verschieden: ein Kunde kann noch unbezahlte Storeware im Korb tragen.

**Wichtige Berechtigungslücke:** `ObjectConsumption.remembered_stock()`
(`application/object_consumption.py:195`) prüft bekannte ruhende Ware, aber
keinen rechtlichen Eigentümer. `SessionTimeProgression:130` kann bekannten
Vorrat offline verbrauchen. Neue Store-/Containerwaren müssen schon bei
Auswahl und Consumption auf Zugriffsrechte geprüft werden. Keine Übernahme
von Ladenregalen als kostenloses Aiko-Futter; eine Arbeitsplatz-Handübergabe
ist zudem nicht automatisch ein persönliches Nahrungsgeschenk.

**Orte:** `RoomSpatialState` und die zwei Wohnungs-Charts bleiben ein
Location-Adapter. Neue stabile Gebäude-/Raum-/Floor-/Portal-IDs, lokale Meter-
Frames und Actor-Positionen verbinden Wohnung/Markt. POC A/B dürfen zunächst
in getrennten Orten laufen, aber nicht mit duplizierter Figur/Inventar/Clock.
NavMesh-WASM darf Routenvorschläge liefern; der Python-Owner prüft Ziel,
Actor-Fähigkeit, Portal/Ort, Geometrieversion und gültige Wegabschnitte.
JS-/Renderkoordinaten sind keine unabhängig autorisierte Ortsbuchung.

**Preise sind Vorschlag, nicht Bestandscode:** Kein Retail-/Geld-/Preismodul
ist vorhanden. Die Hersteller-CSV mit Yen-Referenzpreisen ersetzt weder
Einkaufskosten noch aktuelle Verkaufspreise/Spielbudget. Vorschlag: versionierte
Basisdaten im lesenden `catalog.sqlite3`; veränderliche Angebote/Preise,
Geld, Bestellungen und Verkäufe in `state.sqlite3`. Storepreis und Lieferpreis
in ganzzahligen kleinsten Währungseinheiten; Bestell-/Kaufbeleg hält den
angewandten Preis fest. Exakte Preisformel, Marge, Budget, Retouren und
Kartonmenge sind zu entscheiden. Ein geöffneter Artikel ist keine neue SKU.
Katalogversion und stabile Hersteller-/Spiel-IDs müssen im Save referenziert
und gegen die geladene Katalogversion geprüft werden. Kein zweiter Writer
im Katalog, keine offene SQLite-Schreibtransaktion über externe Awaits.

## 6. Zeit, Persistenz und Idempotenz

| Quelle | Tatsächlicher Vertrag / Konsequenz |
| --- | --- |
| `application/active_time.py:35`, `:66`, `:88` | Verbraucht ein Intervall einmal; Uptime bevorzugt, kontrollierter Wall-Fallback, Recovery bei Fehler |
| `application/room_time.py:26`, `:59`, `:69` | Injizierte Wall-/Monotonic-Uhr; Pause friert beide, Restore berücksichtigt unpausierte Abwesenheit |
| `pet/lifecycle.py:93`, `:176`; `application/session_time.py:20` | Ganze Pet-Zeit wird geplant, nicht auf den Renderstep gekappt; offline keine erfundene PC-Beobachtung |
| `frontend/room_session.py:227`, `:530` | Startup/Resume rekonstruieren Pet-/World-Zeit; `RoomRoutine` nutzt festes 23–8-Uhr-Profil (`application/room_routine.py:9`) |
| `frontend/room_session.py:398` | Animation/Bewegung werden zeitlich gekappt; Wirtschaft darf dadurch keine verstrichene Zeit verlieren |
| `infrastructure/sqlite/store.py:82`, `:131`, `:159`, `:194` | Gemeinsamer Save, erwartete SaveRevision, vollständige Reads/FK-Prüfung vor Commit |
| `infrastructure/sqlite/session_rows.py:43` | Alle bestehenden Owner in derselben Transaktion; Mapper committen nicht selbst |
| `infrastructure/world_codec.py:22`, `:128`; `sqlite/world_rows.py:79` | Terminale Objekte fehlen im durable Stock; übrige transiente Zustände werden sicher zu RESTING normalisiert. Kein Save laufender Kartonverwahrung! |
| `browser/endpoint.py:34`, `:90` | Request-ID-Dedupe: 64 Antworten im RAM, kein dauerhafter Geschäftsvorfallschutz |
| `application/object_interaction.py:96`, `:414`; `object_consumption.py:135`, `:162` | Episode `interaction_N`/Phasencounter transient; Consumption-Receiptcache bis 4096 im RAM |
| `pet/care_evidence.py:19`; `infrastructure/sqlite/care_evidence_schema.py:13` | Bereits persistente, begrenzte Care-Belege vorhanden; diese nicht mit einem vollständigen Verkaufsjournal verwechseln |
| `web/src/platforms/browser/python.worker.ts:60`, `:88` | Serielle Commandqueue und IDBFS-Flush vor erfolgreicher Worker-Antwort; fehlgeschlagener Flush wird vor weiteren Commands erneut bearbeitet |

Aktuell sind Protokoll und SQLite-Schema beide **9**. World besitzt persistenten
`next_instance_id`; bestehende IDs bei Migration nicht neu nummerieren.
Save-Atomizität heute bedeutet nicht, dass alle Live-Activities/Custodyphasen
unverändert wiederaufgenommen werden. Suspend beendet bewusst Vorbereitung,
Drag/Offers, Spiele und Posture (`frontend/room_session.py:500`).

Ziel: neue Operation-/Activity-/Transfer-/Verkaufs-IDs mit erwartetem Zustand
und Eingabefingerprint dauerhaft in derselben State-Transaktion buchen.
Identischer Retry liefert denselben Beleg, gleiche ID mit anderen Daten wird
abgelehnt. Aufnehmen, Abstellen, Auffüllen und Zahlung sind unabhängig
idempotente Teilcommits. Geschäftliche Bestätigung erst nach Commit und im
Browser nach durable Flush. Legacy-Room-Recovery bei der Migration erhalten;
neue Actor-/Containercustody nicht als Bodenobjekte normalisieren. Die
schreibbare State-Datenbank enthält alle mutablen Owner; der separate Katalog
ist versionierter Input, keine zweite Teilsave-Datenbank.

Vor Implementierung festlegen: reale oder beschleunigte Spielzeit, Pause,
Kalender/Zeitzone, maximale/gewünschte Offline-Simulation, Ressourcenverbrauch
und Regeln für nicht sichtbare Actors. Gleiche gewählte Policy für Haushalt
und Markt. Kein ungefragtes Offline-Umsatzmodell aus Pet-Catch-up ableiten.

## 7. Desktop-Altlasten mit tatsächlichen Aufrufern

Die Browser-Live-Probe importierte weder `tkinter`, `aiko_pet.desktop`,
`aiko_pet.ui` noch `infrastructure.hardware`. Aber
`scripts/build_room_package.py:327` packt derzeit **alle** `aiko_pet/*.py`
rekursiv. Laufzeit-Importgrenze und Lieferumfang sind verschiedene Fragen.
Ein geplanter schlankerer Browser-Packager benötigt eine explizite Closure
und Import-/Ressourcen-/Save-Regressionsprüfungen, keine Ordnerlöschung.

Die vollständige **27-Dateien-Klassifikation** mit produktiven und Test-
Importen/Symbolverwendungen liegt privat in `desktop-file-classification.json`.
Die Datei unterscheidet direkte Symbolimporte und `from package import module`;
solche Paketimporte sind insbesondere bei `game_assembly` relevant.

| Datei(en), Präfix `aiko_pet/` | Aktuelle Aufrufer / Behandlung |
| --- | --- |
| `__main__.py:1`, `gui.py:59` | `python -m aiko_pet` → gui.main → DesktopPet. **Desktop-only erhalten**, keine POC-Komposition daraus ableiten |
| `desktop/animation_assembly.py`, `animation_runtime.py` | `gui.py:161`, `animation_assembly.py:145`. **Desktop-only**, Room/VRM-Aktionen gesondert erhalten |
| `desktop/attention_runtime.py`, `care_runtime.py`, `farewell.py` | `gui.py:353`, `:456`, `:425`. **Desktop-only**, Care-/Mind-Domäne nicht mitlöschen |
| `desktop/cursor_item_gesture.py`, `geometry.py`, `global_input.py` | `world_runtime.py:221`, `cursor_item_gesture.py:39`; `gui.py:145`, `:152`. **Desktop-only**, Browser-Pointer getrennt |
| `desktop/game_assembly.py`, `object_windows.py` | `gui.py:225`, `:287`, `:488`; `ui/world_view.py:134`. **Desktop-only aktive Präsentation**, keine Entfernung der gemeinsamen Spiele |
| `desktop/input.py`, `lifecycle.py`, `maintenance.py` | `gui.py:326`, `:414`, `:229`. **Desktop-only** |
| `desktop/persistence.py`, `session_runtime.py`, `runtime.py` | `gui.py:128`, `:381`, `:91`. **Desktop-only Adapter**; gemeinsame Store-/Time-Verträge behalten |
| `desktop/pointer_runtime.py`, `visual_observation.py`, `walk_runtime.py` | `animation_assembly.py:49`, `:129`, `:114`; `world_runtime.py:101`. **Desktop-only**, keine stadtweite Navigation daraus vortäuschen |
| `desktop/preferences.py`, `startup.py`, `window_stack.py`, `world_access.py`, `world_runtime.py` | `gui.py:396`, `:633`, `:223`, `:90`, `:437`. **Desktop-only**, aktive native Komposition |
| `desktop/taskbar.py`, `work_area.py` | `ui/pet_view/desktop_window.py:75`, `:129`, `:83`. **Desktop-only**, Windows-Geometrie gehört nicht in Stadtorte |
| `desktop/version_launcher.py:19`, `:86` | Keine aktuelle Produktreferenz in AST+rg; nur `tests/test_entrypoints_env.py:38`/`:93`, `test_local_room_server.py:8`. **Nach Regression entfernbarer Kandidat**, nicht M0-Löschung. Alter Port 8940; echter CC-Launcher `scripts/launch_character_chronicles.py:20` nutzt 8942 |
| `infrastructure/hardware/monitor.py:17`, `sampler.py:22`, `os_sensors.py`, `nvidia.py` | `gui.py:135` → Monitor → Sampler; Sampler `:11`/`:12` → Sensoren. **Desktop-only**, ohne Browser-Import; ggf. später aus Browser-Lieferclosure entfernen |
| `infrastructure/active_time.py:12`, `:29` | `gui.py:78`, `desktop/session_runtime.py:48`, `world_runtime.py:166`. **Desktop-only Uptime-Reader**; generisches `application/active_time.py` bleibt erhalten |
| `application/activity.py:52`, `cursor_observation.py:32`, `cursor_behaviour.py:39` | `application/assembly.py:48`, `:61`, `:77` → native Aufrufer. **Desktop-spezifische Use-Cases erhalten/isolieren**; `ActivityCoordinator` ist PC-/Rhythmuskoordination, kein generischer Activity-Executor |
| `telemetry.py`, `application/ports.py:15` | Auch `frontend/room_session.py:862`, `frontend/view_models/read_models.py:65`. **Anpassen**, nicht pauschal löschen: Room nutzt leeren ComputerSnapshot, Statusprojektionen entkoppeln |
| `pet/mind/adaptive.py:28`, `application/room_routine.py:9` | RoomRoutine erbt AdaptiveRoutine; Contact/Controller/Consumption/GameExperience nutzen sie ebenfalls. **Erhalten/gezielt zerlegen**: Interaktionshistorie/SleepContext-Port von PC-Rhythmuslernen trennen |
| `pet/mind/cursor_attention.py`, `pet/mind/mind.py:85` | PetMind konstruiert CursorAttention auch ohne native Browser-Sampler. **Anpassen**: optionaler Stimulusadapter; nicht Emotion/ClickPolicy entfernen |
| `application/session.py:41`, `:61`, `:101`; `infrastructure/persistence.py` | Room/SQLite nutzen SavedPetStore/LoadedPetData, native GUI nutzt Restorer; JSON-Importpfade existieren. **Gemeinsame Verträge erhalten/adaptieren**, Legacy-Import nicht als unbenutzt löschen |

Vor Entfernung eines Kandidaten: Produktions- und dynamische Entry-/Tool-
Aufrufer prüfen, native unterstützte Einstiegspunkte ausdrücklich abgrenzen,
Headless-Browser-/Packaged-Import-/Legacy-Load-/Launcher-/Spiele-Regression.
Eine vorhandene Legacy-Testdatei ist kein Beweis einer aktuellen Produktnutzung,
aber auch kein Auftrag, Test und Datei ungeprüft zu löschen.

## 8. Konkrete Zielgrenzen und Dateien (Vorschlag, nicht erstellt)

| Änderung | Betroffene vorhandene Dateien / vorgeschlagene neue Grenze | Schutzregression |
| --- | --- | --- |
| Gemeinsame Session | `frontend/room_session.py`, `browser/bootstrap.py`, `application/session.py` → neue `application/world_session.py` als Kompositions-/Tick-/UoW-Owner; RoomSession bleibt API-/Read-Adapter | Alte Commands/Saves, Debug, GamePreparation, natürliche Tick-/Care-/Resume-Läufe |
| Actors und Orte | `world/contracts.py`, `world/state.py`, `world/room.py` → `world/actors.py`, `world/locations.py`; RoomSpatialState als Legacy-/Wohnungsadapter | Gleiche Aiko-ID, mehrere unabhängige Hände, negative Meter/Frames, Portal-/Floor-Wechsel, beide Roboterkameras |
| Inventory/Custody | `world/state.py`, `application/object_custody.py`, `object_consumption.py` → `world/inventory.py` mit Unit-/Container-/Ownership-Claims; bestehende Instanzen referenzieren | Bestandserhaltung, doppelte Claims, Teilmenge/Restkarton, unerlaubte Fremdware, Offline-Verbrauch, Fehlerrollback |
| Activities | `object_interaction.py`, `object_interaction_state.py`, `frontend/room_runtime.py`, `room_movement.py`, `room_posture.py`, `game_preparation.py` → `application/activities.py`, Environment-/Navigation-Ports | Bestehende Objektphasen/kurze Hinweise/Schlaf-/Sitz-/Spiele-Reihenfolge; doppelte/veraltete ACKs, Cancel nach Teilcommit |
| Sieben Bedürfnisse | `pet/needs.py`, `state_values.py`, `state.py`, `progression.py`, `pet/mood.py`, `pet/need_exposure.py` und `pet/mind/dialogue_context.py`, `data/balance.json` und Validierung → `application/needs_activities.py` (Selector) | Fünf alte Need-Kurven bleiben stabil; Hygiene/Bladder Richtung/Grenzen; konkurrierende Ziele, Ressourcen fehlen, Resume |
| Sozialer Gegenüber | `application/contact.py`, `scene_attention.py`, `pet/interaction_events.py`, `friendship_history.py`, `care_actions.py` → `application/actor_social.py` | Actor-Paar, Antwort/Ablehnung, beide Ressourcenclaims, kein doppelter Care-Gewinn und kein erfundener Benutzerkontakt |
| Retail/Preis | Neue reine `retail/catalog.py`, `retail/orders.py`, `retail/store.py`; `application/retail_commands.py` orchestriert World/Inventory/Economy statt zweite Bestandsführung | POC-B-Mengen-/Geldloop, Preise am Beleg, Fehler/Retry/Schließen, budgetloser Kunde, letzte Einheit |
| Persistence | `application/session.py`, `infrastructure/world_codec.py`, `sqlite/session_rows.py`, `world_rows.py`, `room_rows.py`, `pet_rows.py`, `schema.py`; neue Mapper/Migrationen für Actors/Inventory/Activities/Businessbelege | Schema-9-Altstand, IDs/Memory unverändert, Restore mitten im Transfer, fehlgeschlagener Commit/Flush, Katalogversion |
| Diagnose/Gates | `room_debug.py`, `room_debug_ports.py`, `debug_commands.py`, `debug_contracts.py`, `web/src/debug/*`, `scripts/run_character_checks.py`, `.github/workflows/checks.yml` | Gleiches Regelwerk im Debug/natürlich; Offline/Pause nicht nur Debugzeit; Coverage siehe unten |

Neue Dateinamen sind konkrete Vorschläge zur Umsetzungsvorbereitung, keine
zusätzlich eingeführten Packages. Schicht-/Beschäftigungsplanung ist der
spätere Kunde des Activity-/Actor-Vertrags; kein Management-MVP in POC B.
Layerregel erhalten: World importiert nicht Pet/Frontend/Infrastructure,
Pet importiert nicht World/Application, SQL ausschließlich Infrastructure.
Adapter/Komposition injizieren die Zusammenarbeit.

## 9. Debug und Coverage: Bestand gegen Ziel

Vorhanden: `frontend/room_debug.py:30` mit Pause-/Idle-Blocker, immutable
Inspection, fünf Needs plus Stimmung/Freundschaft, Moodlets, Route/Ziel/
Wegpunkte, Interaktionsphase, letzte Entscheidung und Aufmerksamkeit.
`application/debug_commands.py:16`/`:26` registriert begrenzte Commands für
Need-/Mood-/Friendship-Setup, Moodlets, Pause/Resume/Cancel/Save.
`RoomDebug.execute:122` speichert und behandelt Savefehler. Sichtbare Drawer/
Konsole existieren (`web/src/debug/DebugDrawer.ts:10`, `DebugConsole.ts:5`),
mit Wiederholpfad für fehlgeschlagenen durable Save. Kein beliebiges Eval.

Fehlend: Hygiene/Harndrang, Actorwahl, transparente Activity-Prioritäten und
Wechselgründe, Claims/Custody/Container, Katalog-/Livepreis, Lieferung/Beleg,
Navmesh-/Portal-/Blocker-/Actorroute-Overlay, kontrollierter Zeitfaktor und
POC-Testkunden. Erweiterte Debug-Aktionen benutzen dieselben Use-Cases und
liefern Trace-/Operation-IDs. Debugsetup allein ersetzt keine natürliche
POC-Abnahme und kein autonom reagierendes Gegenüber.

**Aktuelle CI:** `.github/workflows/checks.yml:22` führt Headless-Unittest,
Ruff, strict Mypy, Pyright, Web-Build und Web-Tests aus. Keine Coverage-Messung
oder Prozentgrenze. `requirements-dev.txt:1` enthält Ruff/Mypy/Pyright, kein
Coverage-Werkzeug. `scripts/run_character_checks.py:12` wählt Room/Maisonette/
SQLite plus wenige benannte Module aus; reine `test_object_*`, Need-/Mind-/
Offline-/Time-Module sind nicht automatisch alle Teil dieser CI-Auswahl.
`test_object_windows.py`/GUI-Tests verhindern ein blindes Hinzufügen jedes
`test_object_*` in eine headless CI.

**Vorgeschlagenes Gate vor Core-Implementierung:** gepinntes coverage.py mit
Branch-Messung, explizite Headless-Domain-Tests und versionierte Messliste für
alle neuen/refaktorierten Core-Module. 100 % Statements **und** Branches dieser
Liste; fehlende Module oder absichtlich ausgelassene Fehlerzweige dürfen das
Gate nicht verkleinern. Bestehenden Gesamtbaselinewert zuerst messen und
getrennt berichten. Bei Refactoring eines bestehenden Core-Moduls dessen
Messumfang vor dem Slice festlegen, nicht nach roten Ergebnissen herausfiltern.
Neue Corebereiche: Actors/Locations/Inventory/Activities, Need-Selector,
Hygiene/Bladder, Social-Admission, Orders/Checkout/Economy/Commit-Recovery;
betroffene vorhandene World-/Pet-/Save-Owner einbeziehen. TypeScript-/Browser-
Abnahme bleibt daneben erforderlich; Python-Coverage beweist keine Grafik.

## 10. Regressions- und POC-Abnahmeplan

Bestehende pure Regression gezielt in die künftige Headless-CI aufnehmen:
`test_pet_checkpoints`, `test_need_mood_balance`, `test_pet_lifecycle`,
`test_object_intentions`, `test_object_behavior`, `test_object_consumption`,
`test_object_memory*`, `test_object_withholding`, `test_sleep_resources`,
`test_sleep_priorities`, `test_offline_progress`, `test_active_time`,
`test_time_contract`, `test_time_persistence`, `test_affection`,
`test_wish_social`, `test_wish_affection` plus heutige Room/Maisonette/SQLite/
Boundary-Suite. GUI-abhängige Module separat charakterisieren statt importieren.

Neue konkrete Tests/Abnahmen:

1. Zwei Actors beanspruchen dieselbe Hand/Einheit/Zielkapazität: genau ein
   erfolgreicher Claim, andere Actors bleiben handlungsfähig; Besitz ≠ Custody.
2. Zwölferkarton durch Aufnahme/Ablage/Teilauffüllung/Kundenkorb/Zahlung:
   Summe über reale Orte korrekt, Reservierungen nicht doppelt addiert,
   Geld und Eigentum nur bei erfolgreichem Geschäftsvorfall.
3. Jeder Teilcommit doppelt/veraltet/nach Reload; gleiche ID mit anderen
   Eingaben; DB-/IDBFS-Fehler: kein Doppelbestand, Doppelpreis oder halber Save.
4. Save vor/nach Aufnahme, mitten im Tragen/Auffüllen, vor/nach Zahlung:
   tatsächlicher Actor-/Containerort erhalten; Legacy-Room-Saves weiter sicher.
5. POC A alle sieben Needs natürlich fortschreiten lassen; Wahl, Ressource,
   Weg, sichtbare Aktion, Effekt und autonome Fortsetzung ohne Versorgungsklick.
6. Konflikte Hunger/Schlaf/Hygiene/Bladder, volle Toilette, fehlende Nahrung,
   blockierte Tür, nicht verfügbarer sozialer Partner: definierter sinnvoller
   Folgeplan, keine schnelle Wechselschleife/erfundenen Effekte.
7. Aikos soziale Einladung wird vom zweiten autonomen Actor angenommen oder
   abgelehnt; Wirkung erst bei qualifiziertem Ergebnis, je Paar genau einmal.
8. Ladenware sichtbar/bekannt, aber nicht eigene Nahrung: kein autonomer
   Diebstahl/Offline-Verbrauch; bezahltes/autorisiertes Essen nutzt bestehende
   Foodregeln genau einmal. Mitarbeitertransport erfüllt keine Geschenkwünsche.
9. Beide Roboterkameras erhalten dieselbe Actor-ID/Position/Hand und laufende
   Activity. Kamerafokus ist keine fachliche Ankunft und kein Commit.
10. Natürlicher POC-B-Lauf mit Kunde, Einkaufsabsicht/Budget, tatsächlicher
    Entnahme, Queue, Scan/Zahlung und Austritt; Wiederholung/Schließen/Abbruch.
    POC A/B gemeinsam pausieren, speichern, reloaden und weiterlaufen lassen.

**Reife:** Owner-/Refactoring-Vorschlag und nötige POC-Regressionsgrenzen sind
konkret. Auswahl sozialer Actor, Zeit-/Offlinepolicy, Actor-/Locationvertrag,
Katalog-/Save-ID-Strategie, Einkaufspreis/Gebinde/Budget und erforderliche
Aktions-/Ankerabdeckung müssen in den gemeinsamen M0-Entscheidungsstand
übernommen werden. Diese Datei gibt keine Implementierungsfreigabe und
behauptet keine bereits laufenden POCs.

## 11. Durchgeführte Auditprüfungen und Erhaltung

- 1.814 vorhandene Produkt-/Tool-/Test-/Gate-Dateien vor dem Audit per SHA-256
  erfasst (`source-baseline.json`); Abschlussvergleich `source-comparison.json`:
  **1.814 verglichen, 0 geändert, 0 fehlend**.
- AST-Import-/Symbolverwendungsnachweise (`import-callers.json`,
  `desktop-file-classification.json`) plus gezielte `rg`-Prüfung dynamischer
  Entry-/Modulnamen. Statische Referenzen sind Indizien, keine pauschale
  Garantie, dass beliebige Laufzeitplugins nicht existieren.
- Isolierte synthetische Probe (`core-probes.json`): fünf Needs, keine
  Hygiene/Bladder-Felder, globaler PET_HELD-Slot mit atomarer Ablehnung,
  Schema/Protokoll 9, Browser-Importgrenze, 13 vorhandene Developer-Commands.
- **50 Tests erfolgreich**, 0 Fehler/Failures/Skips, 8,732 s: aktuelle Module
  `test_character_chronicles_boundary`, `test_object_consumption`,
  `test_object_intentions`, `test_room_debug`, `test_offline_progress`,
  `test_active_time`. Nachweis `targeted-tests.txt`/`targeted-test-result.json`.
  Keine Coverage gemessen, keine POC- oder physische Geräteabnahme abgeleitet.
- Nur dieser Bericht und private Auditbelege geschrieben. Keine Produktcode-,
  Konfigurations-, Laufzeit-/Spielstandänderung, kein Build/Commit/Serverstart.
