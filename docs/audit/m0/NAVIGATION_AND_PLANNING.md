# Milestone 0 — Navigation und Aktionsplanung

Stand: **01.12.2026**. Ergänzender Quell-/Integrationsaudit für [Milestone 0](../../MILESTONE_0_FOUNDATION_REUSE_AUDIT.md) und [Masterplan V0.2](../../MASTERPLAN_V0_2.md). Kein Einbau neuer Abhängigkeiten oder Ersatz bestehender Laufzeitowner. [Retail-Reuse](RETAIL_REUSE.md) behandelt separat Waren- und Geldlogik.

## Entscheidung für den begrenzten POC-Umfang

1. **Recast Navigation JS als Bibliothekskandidat für NavMesh-Erzeugung und Routenvorschläge auswählen.** Der kleine Node/WASM-Probe bestätigt Grundfunktion, Import/Export und negative Koordinaten. **Keine Freigabe als alleinige Bewegungsautorität:** Zielerreichung, Orte/Floors, Hindernisversion und World-Revision müssen geprüft werden. Der notwendige Adapter ist benannt; tatsächliche Room-/Store-Integration bleibt Implementierungsarbeit.
2. **PetMind, ObjectIntentions und vorhandene Interaktionsphasen erhalten und gezielt erweitern.** Für POC A fehlen Fähigkeiten/Ressourcen-/Needs-Zuordnung und ein übergreifender Priorisierungsvertrag, nicht eine komplette weitere Charakter-Wahrheit. Für POC B genügen explizite Activities für Roboter und Kunde; kein allgemeiner Personalplaner als Voraussetzung.
3. **PyTrees als geeignete spätere Executor-/Diagnostikbibliothek zurückstellen.** Sein Lifecycle ist real und brauchbar, aber der aktuelle POC benötigt keinen parallelen Tree plus bestehende Phasenmaschine. Falls komplexere Unterbrechungsbäume eingeführt werden, als einen Executor hinter denselben Activity-Kommandos verwenden, nicht als Ersatz für PetState/PetMind/World.
4. **GOAPy am geprüften Commit nicht unverändert übernehmen.** Ein isoliertes Gegenbeispiel liefert einen teureren Plan als nötig. Preconditions/Effects sind als Konzept nützlich; dieses kleine Skript schafft keinen ausreichenden Vorteil gegenüber gezielter bestehender Logik.
5. **PointerLockControls aus der bereits vorhandenen Three.js-Version wiederverwenden, aber nur für Pointer-Lock/Look-Eingabe.** Seine Positionsmutatoren nicht direkt zum Roboter-Worldzustand machen. **Octree nur optional für lokale Kollisionsabfragen auswählen**; es ist weder ein Wegfinder noch ein autoritativer World-/Actor-Controller. Das komplette FPS-Demo nicht übernehmen.

## Quellen, Pins und Grenzen der Belege

Root hat die Primärdateien über GitHub an festen Commits gesichert. Hier wurden alle **18 Dateien** aus `platform-sources/sources.json` erneut gelesen bzw. ihrem Prüfzweck zugeordnet und per SHA-256 gegen die dortigen Receipts geprüft: **18/18 identisch**. Zusätzliche Primärlesung klärt die konkrete Recast-C++-Lizenzkette. Private Evidenz liegt unter:

`E:\CharacterChronicles\lokale-daten\audit\m0-2026-12-01\`

- `platform-sources/sources.json`: Repository, Commit, Pfad, Git-Blob-SHA, URL und Dateihash.
- `recast-probe.json` und `platform-probe/package-lock.json`: vom Root ausgeführter isolierter Node/WASM-Probe, installierte NPM-Versionen/Integritäten. Hier Receipt und Implementierung abgeglichen; kein weiterer Recast-Lauf.
- `goapy-probe.py` / `goapy-probe.json`: hier ausgeführter, kleiner synthetischer Library-Probe unter **CPython 3.11.9** nach Lesen des vollständigen Moduls und SHA-Prüfung; keine Demo/Projekt-Entrypoints gestartet.
- `navigation-syntax-probe.json`: CPython-3.11-AST-Parsing der drei gelesenen PyTrees-Module und GOAPy; **nur Syntax**, kein Import-/Dependency-/Pyodide-Nachweis.
- `navigation-extra/`: ergänzende gelesene Recast-Build-/README-/Upstream-Lizenztexte.

Es wurden keine Character-Chronicles-Abhängigkeiten installiert, keine Projektdateien außer diesem Bericht verändert und keine Room-/Store-/Geräte-/Browserabnahme behauptet. Ein kleiner synthetischer Erfolg beweist keine begehbare Wohnung oder Marktintegration.

| Kandidat | Geprüfter Commit / Version | Tatsächlich gelesene Lizenz | Verträglichkeit / Entscheidung |
| --- | --- | --- | --- |
| [Recast Navigation JS](https://github.com/isaac-mason/recast-navigation-js/tree/8a2ece9f8b4947fcb328e17c7ac76c41744021b3) | `8a2ece9f8b4947fcb328e17c7ac76c41744021b3`; core/generators/wasm **0.44.0** im privaten Probe | [MIT-Wrapper](https://github.com/isaac-mason/recast-navigation-js/blob/8a2ece9f8b4947fcb328e17c7ac76c41744021b3/LICENSE); tatsächlicher C++-Buildpin und Zlib unten | JS/TS + WASM; **Bibliothek auswählen für Routen**, nicht nach Python portieren. Browser-Vite-/Worker-Einbau noch offen. |
| [PyTrees](https://github.com/splintered-reality/py_trees/tree/c8ab5df32b6b2a6df63c8bc7a45518f2775b1237) | `c8ab5df32b6b2a6df63c8bc7a45518f2775b1237`; Metadaten **2.6.0** | [BSD-3-Clause, © Daniel Stonier](https://github.com/splintered-reality/py_trees/blob/c8ab5df32b6b2a6df63c8bc7a45518f2775b1237/LICENSE) | Python-Quellen auf 3.11 parsebar; Paketmetadaten zielen auf ≥3.10, erfordern pydot. **Executor später zurückstellen**, keine Pyodide-Kompatibilität aus Parse-Erfolg ableiten. |
| [flags/GOAPy](https://github.com/flags/GOAPy/tree/7edec910039444f8e8a7f7e70b81c13babd833d1) | `7edec910039444f8e8a7f7e70b81c13babd833d1`; keine Paketversion für die Auswahl nötig | [MIT direkt im Modul, © 2014 Luke Martin](https://github.com/flags/GOAPy/blob/7edec910039444f8e8a7f7e70b81c13babd833d1/goapy.py#L5) | Single-file, keine Imports im gelesenen Modul, synthetisch auf CPython 3.11 ausgeführt. **Unverändert verwerfen**, Problem unten. |
| [Three.js r180](https://github.com/mrdoob/three.js/tree/0af9729d0c143a86a1d725d6e2c3ad83301f3f34) | `0af9729d0c143a86a1d725d6e2c3ad83301f3f34`; vorhandenes Projekt `three@0.180.0` | [MIT](https://github.com/mrdoob/three.js/blob/0af9729d0c143a86a1d725d6e2c3ad83301f3f34/LICENSE) | Gleiches Three.js wie Runtime: **PointerLock-Input gezielt wiederverwenden**, Octree optionaler Query-Helfer. Kein neues Engine-Framework. |

Lizenzhinweise bei tatsächlicher Lieferung erhalten. PyTrees-BSD verlangt außerdem Erhalt der Bedingungen/Disclaimer bei Quell-/Binärweitergabe und kein unautorisiertes Endorsement. Geprüfte Code-Lizenzen sind keine Rechtefreigabe für alle Demoassets.

**Recast-Lizenzkette konkret:** [build.sh L18–19](https://github.com/isaac-mason/recast-navigation-js/blob/8a2ece9f8b4947fcb328e17c7ac76c41744021b3/packages/recast-navigation-wasm/build.sh#L18) verwendet `isaac-mason/recastnavigation@599fd0f023181c0a484df2a18cf1d75a3553852e`. Dessen gelesenes [License.txt](https://github.com/isaac-mason/recastnavigation/blob/599fd0f023181c0a484df2a18cf1d75a3553852e/License.txt), Git-Blob `c259ddf6cd36f4745ca71bff1092d3c9d2af900d`, enthält den Zlib-Grant von Mikko Mononen: Herkunft nicht falsch darstellen, geänderten Source markieren, Notice bei Source-Weitergabe erhalten. Wrapper-MIT plus C++-Zlib getrennt im späteren Release-Receipt führen; nicht pauschal nur „Recast MIT“ angeben.

## 1. Recast: tatsächliche Funktionen und kritischer Partial-Path-Fall

| Quelle / Methode | Tatsächlich vorhanden | Fit, Grenze und Aufwand gegenüber eigener Lösung |
| --- | --- | --- |
| [generateSoloNavMesh](https://github.com/isaac-mason/recast-navigation-js/blob/8a2ece9f8b4947fcb328e17c7ac76c41744021b3/packages/recast-navigation-generators/src/generators/generate-solo-nav-mesh.ts) | NavMesh aus Positionen/Indizes und Recast-Konfiguration | **Auswählen.** Eigene NavMesh-Erzeugung wäre erheblich mehr Arbeit. Adapter für gemeinsame begehbare Geometrie, Maße, Radius/Höhe/Step/Slope, Türen/Portale nötig; POC-A/B-Geometrie noch nicht nachgewiesen. |
| [NavMeshQuery.computePath / findPath](https://github.com/isaac-mason/recast-navigation-js/blob/8a2ece9f8b4947fcb328e17c7ac76c41744021b3/packages/recast-navigation-core/src/nav-mesh-query.ts#L605) | Nearest-Poly, Polygonpfad, geglättete Geradeauspunkte; Filter und Pfadlimits | **Auswählen mit vollständigem Ergebnisvertrag.** `success=true` bedeutet hier nicht zwingend Ziel erreicht. Low-Level-Status/letzte Poly und Endpunkt prüfen, keine „angekommen“-Transition allein aus dem Flag. |
| [CrowdAgent.requestMoveTarget / Crowd.update](https://github.com/isaac-mason/recast-navigation-js/blob/8a2ece9f8b4947fcb328e17c7ac76c41744021b3/packages/recast-navigation-core/src/crowd.ts#L204) | Eigenständige Detour-Agenten mit Position, Geschwindigkeit/Steering, fixed/variable stepping | **Nicht als zweiten World-Simulator einbauen.** Update bewegt eigene Positionen; vorhandene Python-Bewegungsentscheidung darf nicht unabhängig weiterlaufen. Für POCs zunächst Queries/World-Steps; später Crowd höchstens deklarierte Bewegungsberatung mit Rückkopplung, keine Kamera als Positionsquelle. |
| [TileCache.update/addCylinderObstacle/addBoxObstacle](https://github.com/isaac-mason/recast-navigation-js/blob/8a2ece9f8b4947fcb328e17c7ac76c41744021b3/packages/recast-navigation-core/src/tile-cache.ts#L125) | Temporäre Zylinder/gedrehte Boxen, Rebuild-Status/upToDate und Entfernen | **Für veränderliche Hindernisse geeignet, bei Bedarf.** Kein automatisches Folgen beliebiger sichtbarer Meshes; Updates/Obstacle-IDs/Versionswechsel und ungültige laufende Routen selbst koordinieren. Dynamic-Obstacle-Pfad hier nicht ausgeführt. |
| [navmesh-worker.ts](https://github.com/isaac-mason/recast-navigation-js/blob/8a2ece9f8b4947fcb328e17c7ac76c41744021b3/examples-integrations/three-vite-worker-example/src/navmesh-worker.ts) | Init, Generate, Export/Transfer, anschließend destroy | **Integrationsmuster übernehmen**, keine Demo als fertiger Projektadapter. Eigener Worker/Fehler-/Lebenszyklusvertrag nötig; Bibliothek erzeugt nicht automatisch einen Worker. Vorberechnetes/gehashtes Mesh kann POC zunächst vereinfachen. |

### Belegter Partial-Path-Fall

Der vom Root ausgeführte private Node/WASM-Probe mit **0.44.0** ergibt:

| Synthetischer Fall | Ergebnis |
| --- | --- |
| Verbundene Fläche, Ziel (9,0,9) | success=true, letzter Punkt am gewünschten Ziel; Import/Export-Roundtrip vorhanden |
| Negative Sakura-ähnliche Koordinaten von (-28,0,-57) nach (-16,0,-45) | success=true, gewünschtes Ziel erreicht |
| Getrennte Flächen, gewünschtes Ziel x=9 | **success=true**, letzter Punkt nur x≈**3.60000014**; `reachesRequestedEnd=false` |
| Crowd-Agent vor/nach Update | Position von (1,≈0.1,1) auf (≈1.74317,≈0.1,≈1.74317) verändert |

Das Verhalten stimmt mit [computePath L727–745](https://github.com/isaac-mason/recast-navigation-js/blob/8a2ece9f8b4947fcb328e17c7ac76c41744021b3/packages/recast-navigation-core/src/nav-mesh-query.ts#L727) überein: Wenn die letzte erreichte Polygon-ID nicht der Zielpolygon-ID entspricht, wird das Ende auf einen Punkt der letzten erreichbaren Poly geklemmt; anschließend kann die Funktion **success=true** liefern. Das abschließend korrigierte Receipt vergleicht auch nach Export/Import den tatsächlichen Endpunkt: im getrennten Fall `roundTripHasPath=true`, aber `roundTripReachesEnd=false`. Ein nach dem Roundtrip vorhandener Pfad beweist somit weiterhin keine vollständige Zielerreichung.

Für uns müssen **complete / partial / unreachable / stale** (Bezeichner Vorschlag, kein bereits eingeführtes Protokoll) unterscheidbar sein. Ein partieller Weg darf helfen, sich anzunähern, darf aber nicht Greifen, Kassieren, Stocken oder eine Zielankunft freischalten. Budget-/Routenlängenlimits können ebenfalls ein unvollständiges Resultat erzeugen; ihre Grenzen dokumentieren.

### Vorgeschlagene Autoritätsgrenze

- **JS/WASM-Navigationsdienst:** Route aus versionierter, normalisierter Kollisions-/Walkability-Geometrie berechnen. Ergebnisse mit Actor-/Location-/Floor-Bezug, Startzustand, Zielanker, Geometry-Revision und Request-ID zurückgeben. Exakte Typnamen im Implementierungsplan festlegen.
- **Python World/Activity:** besitzt akzeptierte Actorposition, Actorradius/Tragzustand, Zeit, Zielberechtigung, Reservierungen und Activitystatus. Prüft Ergebnis auf passende Start-/World-/Geometrieversion, vollständiges Ziel, begehbare Verbindung/Portal-/Floor-Regeln und zulässige Bewegung; veraltete oder partielle Ergebnisse werden nicht als Abschluss akzeptiert. Der aktuelle Room-Validator ist hierfür zu erweitern, nicht als bereits stadtweit ausreichend zu behaupten.
- **Frontend:** rendert bestätigte Position und Kontaktphasen; FPS und Top-down senden Absichten an denselben Actor. Interpolation ist Darstellung, kein Waren-/Ziel-Commit. Routenplanung bestätigt keine tatsächliche Ankunft.
- **Gemeinsame Geometriequelle:** dieselben stabilen Floor-/Tür-/Hindernis-/Ankerdaten für Core-Validierung und NavMesh benutzen, mit Versions-/Hashbezug. Kein separater handgepflegter Grundriss pro Engine. GLB-Details/Schilder sind nicht automatisch begehbare oder kollidierende Flächen.
- **Lebenszyklus:** Agenten/Queries/Meshes/Worker bei Austausch und Sessionende freigeben, offene Requests ablehnen; Hindernisänderungen lösen Revalidierung aus. Nach Save/Reload aus den kanonischen Zuständen rekonstruieren, keine unabhängigen JS-Crowdpositionen als zweiten Spielstand laden.

Ein überprüfter Radius für Aiko beweist keinen tragenden Roboter/Karton/Kundenkorridor. Ebenfalls nicht geprüft: tatsächliche Wohnungstreppen, Floor-Snapping, Marktregalgänge, Türen, dynamischer Cart, Gerätebudget, Browser-WASM-Start und Offline-Caching.

## 2. PetMind-Iststand vor zusätzlichem Framework

„PetMind vorhanden“ bedeutet ein System aus vorhandenen Owners, nicht eine einzige Klasse, die bereits alle autonomen Tätigkeiten plant:

| Aktuelle Quelle | Tatsächliche Leistung | Konsequenz für POC A/B |
| --- | --- | --- |
| [pet/needs.py](../../../aiko_pet/pet/needs.py) und [PetMind](../../../aiko_pet/pet/mind/mind.py) | Fünf aktuelle NeedLevels; gleichzeitige Low-Need-Fakten. PetMind interpretiert Situation, Care, Persönlichkeit/soziale Reaktionen mit RNG und kurzlebigem Gedächtnis. | Hygiene/Harndrang und passende Versorgungsaktionen kommen hinzu. Kein Grund, Stimmung/Beziehung/Wünsche durch einen Tree zu ersetzen. |
| [ObjectIntentions.choose](../../../aiko_pet/pet/mind/object_intentions.py) | Subjektive Knowledge statt omniscient World; behält committed goal, Retry-/Reevaluation-/Konsumpause; priorisiert beobachtete verfügbare Kandidaten, Bedarf, Wiederholungsessen und Distanz. | Vorhandene Stabilität und Wahrnehmungsgrenze erhalten. Neue Tätigkeits-/Ressourcenadapter statt zweitem unabhängigen Need-Selector. Noch keine allgemeine Sieben-Needs-/Schichtplanung. |
| [decide_object_use](../../../aiko_pet/pet/mind/object_decisions.py) | Sleep-/Carebreak-/Wunsch-/Essen-/Drink-Regeln lesen PetState ohne Effekte | Passende Fähigkeiten und Ownership-Checks erweitern. Ladenware ist keine automatisch nutzbare Nahrung, nur weil ein Planner sie sieht. |
| [ObjectInteractionCoordinator](../../../aiko_pet/application/object_interaction.py) und [InteractionEpisode](../../../aiko_pet/application/object_interaction_state.py) | Konkrete Phasen, Episode-ID, beobachtete Kontakte, seen/effects-Mengen und Abbruchpfade | Allgemeine Activity-Kommandos daraus ableiten/sauber ergänzen. Ein weiterer Executor muss diese Grenzen verwenden, nicht parallel Greifen/Need-Effekte buchen. Vorhandene in-memory Effektsicherung ist noch keine vollständige Retail-Transaktion über Reload. |
| [Navigator / RoomRoute](../../../aiko_pet/world/navigation.py) und [MaisonetteNavigator](../../../aiko_pet/world/maisonette_navigation.py) | Python-Routenvertrag, clear_segment, konkrete geometrische Leg-/Treppenprüfung für Maisonette | Adaptergrenze behalten und für mehrere Orte/negative Stadtmeter/Akteure erweitern. Recastquery ist kein unüberprüfter Drop-in für den bestehenden Maisonette-Treppenvertrag. |

**Begrenzte Empfehlung:** Einen gemeinsamen Activity-Ausführungsvertrag und datengetriebene Bedürfnis-/Fähigkeitsziele definieren, dann vorhandene Selector-/Coordinator-Bausteine daran anschließen. Für POC A feste passende Versorgungssequenzen mit Ressourcenauswahl; für POC B konkrete Bestellen/Tragen/Stocken/Kaufen/Kassieren-Sequenzen. Erst ein nachgewiesener Bedarf an umfangreichen alternativen Planungen rechtfertigt GOAP; erst umfangreiche verzweigte Ablaufbäume rechtfertigen zusätzlich PyTrees. Das ist keine Begrenzung des langfristigen Gesamtziels.

## 3. PyTrees: realer Lifecycle, kein fertiger World-Core

Die gelesenen [Metadaten](https://github.com/splintered-reality/py_trees/blob/c8ab5df32b6b2a6df63c8bc7a45518f2775b1237/pyproject.toml) nennen 2.6.0, BSD-3-Clause und **pydot>=1.4**. Die Python-Untergrenze ≥3.10 ist im pyproject als Kommentar dokumentiert und wegen ROS-Metadaten bewusst nicht als aktives requires-python gesetzt; Ruff und Typprüfung zielen auf 3.10. Die drei gelesenen Core-Module parsen unter CPython 3.11.9. Das beweist weder das vollständige Paket mit Dependencies noch dessen Ausführung in unserer Pyodide-Runtime.

Der eigene Core hält 3.11-Syntax als Ziel im [pyproject](../../../pyproject.toml). [web/package.json](../../../web/package.json) pinnt `pyodide@314.0.7`; das ist nicht durch einen CPython-3.11-Parsecheck getestet. Keine ROS-Laufzeit erforderlich aus den gelesenen Verhaltensklassen ableiten; die Packaging-/pydot-/Browserprobe bleibt bei späterer Bibliotheksauswahl explizit.

| Quelle / API | Tatsächliche Semantik | Integrationsrisiko / Entscheidung |
| --- | --- | --- |
| [Behaviour.tick](https://github.com/splintered-reality/py_trees/blob/c8ab5df32b6b2a6df63c8bc7a45518f2775b1237/py_trees/behaviour.py#L264) | Wenn nicht RUNNING: initialise; update gibt Status; bei Nicht-RUNNING stop/terminate; jedes weitere Tick nach SUCCESS kann neu initialisieren | **Wiederverwendbarer Executor**, aber Leaf muss dieselbe Activity-/Command-ID respektieren. Ein SUCCESS-Node darf beim nächsten Tick nicht nochmal abbuchen/essen/bezahlen. update nicht blockierend halten. |
| [Behaviour.terminate/stop](https://github.com/splintered-reality/py_trees/blob/c8ab5df32b6b2a6df63c8bc7a45518f2775b1237/py_trees/behaviour.py#L162) | terminate bei Ende bzw. INVALID-Unterbrechung; Hook zum Aufräumen, keine fachliche Rollback-Implementierung | Einmalig Cancellation an Activity senden, Reservierungen freigeben/übergeben. Bereits bestätigte Teiltransfers nicht durch generisches Tree-Reset zurückdrehen. |
| [Selector.tick](https://github.com/splintered-reality/py_trees/blob/c8ab5df32b6b2a6df63c8bc7a45518f2775b1237/py_trees/composites.py#L372) | Ohne memory jedes Tick ab Priorität 0; Wechsel zu höherem Zweig invalidiert niedrigere. Mit memory wird direkt beim laufenden Kind weitergemacht | Ohne Hysterese können kleine Bedarfsschwankungen Aktionen abbrechen; mit memory können dringende vorherige Guards übersprungen werden. Dringlichkeit/Abbruchregeln ausdrücklich im fachlichen Owner halten. |
| [Sequence.tick](https://github.com/splintered-reality/py_trees/blob/c8ab5df32b6b2a6df63c8bc7a45518f2775b1237/py_trees/composites.py#L509) | memory=True setzt bei laufendem Kind fort; memory=False prüft vorherige Schritte erneut und invalidiert Nachfolger | Gut für mehrstufige Aktionen, aber dynamische Voraussetzungen (Ware noch da, Tür erreichbar, Hand frei) müssen vor jedem fachlichen Commit erneut gelten; erfolgreiches altes Check-Kind ist keine Reservation. |
| [Blackboard.storage/Client](https://github.com/splintered-reality/py_trees/blob/c8ab5df32b6b2a6df63c8bc7a45518f2775b1237/py_trees/blackboard.py#L186) | Klassenweiter gemeinsamer Speicher, Namespaces, Read/Write-/Exclusive-Zugriffsregistrierung und Activity-Log | **Keine World-Wahrheit darin spiegeln.** Exclusive bedeutet API-Schreibzugriff auf Keys, nicht persistente Actor-/Artikelreservation oder SQLite-Transaktion. Bei mehreren Actors/Sessions Namespaces und Cleanup nötig. |

Falls später ausgewählt: Blackboard nur für Actorlokale Planreferenzen/abgeleitete Readmodels; World/PetState bleiben führend. Leaf initialisiert/liest einen existierenden Activityhandle, update pollt dessen Status, terminate fragt Abbruch/Übergabe an. Für Neustart Activity/Commitbelege persistieren und Executor rekonstruieren; Tree-Status allein nicht als fachlichen Save behandeln.

**Aufwand:** Eigene Behavior-Tree-Semantik nachbauen wäre unnötig, falls Bäume wirklich gebraucht werden; dann ist PyTrees ein plausibler Reusegewinn. Für wenige vorhandene POC-Phasen wäre parallel dazu Lifecycle-/Blackboard-/Dependency-/Save-Integration mehr Arbeit als die vorhandenen Coordinator gezielt zu erweitern. **Deshalb zurückstellen, nicht grundsätzlich ablehnen.** Keine neue Dependency in diesem Audit.

## 4. GOAPy: identifizierte Quelle und bestätigtes Kostenproblem

Die Projektidentität ist **flags/GOAPy**, nicht ein nur gleichnamiges PyPI-Paket. [goapy.py](https://github.com/flags/GOAPy/blob/7edec910039444f8e8a7f7e70b81c13babd833d1/goapy.py) ist ein 320-Zeilen-Modul mit MIT-Text im Header und ohne weitere Imports. Es definiert World, Planner, Action_List und A*-ähnliche Suche über Vorbedingungen/Effekte. Das Original wurde vollständig gelesen; nur dessen Librarydefinitionen im isolierten Probe importiert, keine Demos/Entrypoints.

### Ausgeführtes Gegenbeispiel

Vier Ziele a,b,c,d beginnen false und sollen true werden:

| Aktion | Voraussetzungen | Effekte | Kosten |
| --- | --- | --- | --- |
| direct | a=b=c=d=false | alle true | 3 |
| cheap_step | alle false | nur a=true | 1 |
| cheap_finish | a=true; b=c=d=false | alle true | 1 |

**Original GOAPy:** `[direct]`, Kosten **3**.

**Unabhängige kleine Dijkstra-Referenz auf denselben Tupeln:** `[cheap_step, cheap_finish]`, Kosten **2**.

Beleg: private `goapy-probe.py` / `goapy-probe.json`, Python 3.11.9; geprüfter Quell-SHA256 `ff6de8d284d0d40486d5f6d161fc1076bf6f506314c848820f2c8b0dc86e1bd4`. Der zurückgegebene Plan ist gültig, aber hier **nicht minimal**.

Ursache ist die [distance_to_state-Hammingheuristik](https://github.com/flags/GOAPy/blob/7edec910039444f8e8a7f7e70b81c13babd833d1/goapy.py#L145): Nach cheap_step zählt sie drei offene Zielbits, obwohl cheap_finish sie gemeinsam für Kosten 1 erfüllt. Dadurch hat dieser Kandidat f=1+3=4, der direkte Zielkandidat f=3. [walk_path](https://github.com/flags/GOAPy/blob/7edec910039444f8e8a7f7e70b81c13babd833d1/goapy.py#L235) wählt niedrigstes f und kehrt beim ersten gefundenen Ziel zurück. Die Heuristik ist für solche Mehrfach-Effekte kein zulässiger Kosten-Untergrenzenwert.

Weitere statische Grenzen, hier nicht als zusätzliche ausgeführte Fehlerfälle ausgegeben:

- [World.get_plan](https://github.com/flags/GOAPy/blob/7edec910039444f8e8a7f7e70b81c13babd833d1/goapy.py#L42) summiert die zurückgegebenen kumulativen g-Werte statt individueller Aktionsgewichte. Eine mehrstufige Alternative kann so in einer anderen Kostenmetrik verglichen werden.
- [node_in_list](https://github.com/flags/GOAPy/blob/7edec910039444f8e8a7f7e70b81c13babd833d1/goapy.py#L187) identifiziert nach state **und** action-name. [Reopen-Code](https://github.com/flags/GOAPy/blob/7edec910039444f8e8a7f7e70b81c13babd833d1/goapy.py#L302) enthält `del _olist[next_node]`, obwohl next_node ein Dict ist und olist numerische IDs führt. Dieser Zweig ist durch den einen Gegenbeispiel-Probe nicht abgedeckt.
- Gewichte/Conditions/Effects haben keine strikte Typ-/Nichtnegativ-/Schema-Grenze; rohe symbolische Effekte verändern keine echten Worldobjekte und garantieren keine kollisionsfreie Activity.
- Planergebnis besitzt keine Activityreservation, Navigations-/Animationsbestätigung, Save-/Migration-/Command-ID oder atomare fachliche Effekte. Eine erfolgreiche Symbolsuche ersetzt diese Arbeit nicht.
- Kein Ziel bereits erreicht vs. kein Plan erreichbar als ausreichend reichhaltiger fachlicher Ergebnisvertrag vorhanden; Callers müssen dieses Verhalten separat klären.

**Entscheidung:** Den geprüften Suchcode **nicht unverändert übernehmen**. Korrektur von Heuristik, Zustands-/Closed-/Reopen-Verwaltung, Kostenvergleichen, Typen und Tests plus tatsächlicher Worldanbindung kostet mehr als die begrenzten POC-A/B-Sequenzen auf unseren vorhandenen Owners zu bauen. Vorbedingungen/Effekte/mehrere alternative Aktionsketten bleiben ein späteres Fachkonzept, aber keine jetzt einzuführende zweite Entscheidungsarchitektur.

## 5. Three.js: gezielte Eingabe-/Kollisionsbausteine

Unsere [package.json](../../../web/package.json) pinnt bereits `three@0.180.0` und passende Types. Der r180-Pin verhindert die Integration einer inkompatiblen neueren Beispielversion. Module bei Umsetzung aus der vorhandenen Version importieren, kein zweites Three.js bündeln.

### PointerLockControls

[connect/disconnect](https://github.com/mrdoob/three.js/blob/0af9729d0c143a86a1d725d6e2c3ad83301f3f34/examples/jsm/controls/PointerLockControls.js#L120) verwalten Maus-/Pointerlock-Events; [lock/unlock](https://github.com/mrdoob/three.js/blob/0af9729d0c143a86a1d725d6e2c3ad83301f3f34/examples/jsm/controls/PointerLockControls.js#L201) kapseln die Browser-API; onMouseMove passt Blickquaternion mit Pitchgrenze an. **Auswählen für First-Person-Look und Lock-Lifecycle.**

[moveForward/moveRight](https://github.com/mrdoob/three.js/blob/0af9729d0c143a86a1d725d6e2c3ad83301f3f34/examples/jsm/controls/PointerLockControls.js#L161) addieren dagegen direkt auf `camera.position`. Sie behandeln keine Collider, Actor-ID, Worldrevision, Treppen oder getragenen Karton. Daher nicht als autoritativen Roboter-Controller verwenden. WASD wird Bewegungsabsicht; akzeptierter Actorzustand setzt danach Körper-/Kameraanker. Pitch bleibt Blickdarstellung; die Beziehung zwischen Blickyaw, Bewegungsrichtung und Körperausrichtung explizit behandeln, damit kein doppelter Turn entsteht.

Beim Kamerawechsel bleibt derselbe Actor mit derselben Activity/Hand/Verwahrung bestehen. Pointerlock sauber lösen, Eingabetasten zurücksetzen, Listener bei Dispose entfernen; fehlender/abgelehnter Lock als Eingabezustand behandeln. Usergesture/Escape/Fokuswechsel/Touch sind Browser-/Gerätegates, hier nicht getestet. Top-down braucht keinen Pointerlock und darf keinen zweiten Player erzeugen.

### Octree und FPS-Demo

[Octree.fromGraphNode](https://github.com/mrdoob/three.js/blob/0af9729d0c143a86a1d725d6e2c3ad83301f3f34/examples/jsm/math/Octree.js#L616) kopiert Meshdreiecke mit matrixWorld in einen aufgebauten Baum; [capsuleIntersect](https://github.com/mrdoob/three.js/blob/0af9729d0c143a86a1d725d6e2c3ad83301f3f34/examples/jsm/math/Octree.js#L538) liefert Kontakt-Normal/Tiefe oder false. Das ist ein **Kollisionsquery**, kein NavMesh, Navigator, Constraint-/Reservation- oder Save-System.

Die beim Aufbau kopierten Dreiecke folgen späterer Meshbewegung nicht automatisch. Dedizierte Kollisions-Layer/Geometrie verwenden: Labels, Deko, versteckte Dachvarianten oder Charaktermeshes nicht ungeprüft als feste Hindernisse aufnehmen. Bewegliche Türen/Carts benötigen einen separaten aktuellen Hindernisvertrag; kein Vollszenen-Rebuild pro Frame unterstellen. Recast und Octree müssen dieselben begehbaren/gesperrten Flächen beschreiben, sonst entsteht sichtbares Steckenbleiben trotz gültigem Pfad.

[games_fps.html](https://github.com/mrdoob/three.js/blob/0af9729d0c143a86a1d725d6e2c3ad83301f3f34/examples/games_fps.html) ist eine integrierte Demo mit eigenem Collider/Velocity-/Physics-/Playerloop und externen Modellen. **Nicht als Gesamtcontroller übernehmen**: deren Actor-/Kamerabewegung würde neben unseren Core treten. Der MIT-Code der Query-/Control-Module ist getrennt von Demo-Level-/Assetrechten zu führen; kein Demoasset für POC A/B ausgewählt.

**Aufwand:** Pointer-Lock und bewährte Capsule-/Triangle-Queries wiederzuverwenden ist weniger Aufwand als Browser-/Geometriealgorithmen selbst zu entwickeln. Der notwendige Actor-/Activity-/Authorityadapter bleibt unsere Aufgabe. Ohne konkreten zusätzlichen Collisionbedarf zusätzlich zu bestehenden Colliders/Platforms Octree nicht vorsorglich einführen.

## 6. Implementierungsreihenfolge und konkrete Gates

Diese Reihenfolge gehört in den späteren Implementierungsauftrag, nicht in eine neue Vorphase mit denselben unveränderten Repositorychecks:

1. **Verträge vor Bibliotheksverdrahtung:** Actor-/Ort-/Floor-ID, Meter-/Höhenkonvention, Fußpunkt, Radius/Tragprofil, Türen/Portale, Geometry-Revision und verbindliche Position festlegen. Bestehende Maisonette-/ObjectInteraction-Regressionen als Ausgangspunkt behalten.
2. **Recast-Adapter begrenzt einbauen:** Ein geprüfter statischer Room-/Markt-Ausschnitt, ein Robot/Customer-Profil, vollständige versus partielle Route, Core-Revalidierung. Tatsächliche Start-/Zielanker statt beliebiger Meshmitten. Performance-/Speicher-/WASM-Loading im realen Browser messen.
3. **Zwei Ansichten, ein Actor:** First-Person-Look/Bewegungsintention und Top-down-Zielauftrag auf denselben kanonischen Actor/Activityvertrag. Kamerawechsel im Laufen und mit gehaltenem Karton prüfen.
4. **Autonome POC-Sequenzen:** Vorhandene Absichten/Need-Zustände verwenden und um die fehlenden Ressourcen/Fähigkeiten erweitern. Reservation → Weg → Ausrichtung → Aktion → einmaliger fachlicher Commit → Abschluss/Abbruch. PyTrees/GOAPy sind keine Voraussetzung dafür.
5. **Nur bei nachgewiesenem Zusatznutzen erweitern:** TileCache für echte dynamische Hindernisse; Crowd bei notwendiger Multi-Actor-Ausweichberatung; PyTrees bei deutlich komplexeren Ablaufbäumen. Jede Auswahl bleibt hinter demselben World-/Activityvertrag.

| Gate | Erforderlicher Nachweis; heutiger Stand |
| --- | --- |
| Vollständiger Weg | Verbunden, getrennt/partial, Endpunkt abseits Mesh, ungültiges/snap-fremdes Floor, Pfadlimit; **nur drei einfache synthetische Recast-Geometriefälle vorhanden** |
| Tatsächliche POC-A/B-Geometrie | Zimmer/Treppen/Türpassage und Markt-Annahme/Regal/Kasse, mit tatsächlichem Actorradius und getragenem Karton; **offen** |
| Veraltete Route / blockierte Ressource | Tür geschlossen, Regal verschoben, Zielobjekt weg, alter Workerresponse nach neuem Auftrag; keine falsche Ankunft oder Effekte; **offen** |
| World-Autorität | Ein akzeptierter Bewegungsschritt, kein JS-Crowd-/Camera-Save als zweiter Owner; deterministische Pause/Zeitskalierung, Speichern/Reload; **offen** |
| Aktionsstabilität | Kleine Bedarfsschwankung kein Flattern; wirklich dringende Unterbrechung; blockierte Ziele/Retry; keine doppelte Aufnahme/Need-/Geldwirkung beim Retick/Resume; **bestehende Objektmechanismen vorhanden, neue sieben-Needs-/Retailfälle offen** |
| Multi-Actor | Zwei Actors um Engstelle/letzten Arbeitsanker, verschiedene Radien, reservierter Platz, keine Durchdringung/Starvation; **offen** |
| Pyodide/Browser | Tatsächliche Runtime-/Dependency-Versionen, Offline-WASM/Worker-Assets/CSP, Fokus/Pointerlock/Escape und beide Kameras auf Zielgerät; **offen** |
| GOAPy unverändert | Isolierter Kosten-Gegenbeispiel-Probe **bestätigt Nichtoptimalität**; deshalb kein unkritischer Reuse |
| PyTrees | Syntax der drei Module unter 3.11 **PASS**; Lifecycle statisch geprüft; vollständiges Package/Pyodide/Activityadapter **nicht ausgeführt** |

Die noch offenen Gates sind klar begrenzte Implementierungs-/Abnahmenachweise. Sie widersprechen weder der gewählten Recast-Bibliotheksrichtung noch der bereits akzeptierten Marktgeometrie; sie verhindern lediglich die Gleichsetzung von Quellenprüfung mit laufender Simulation.
