# M0 Robotermodelle und Rechte

Stand: **01.12.2026**. Audit zu [Milestone 0](../../MILESTONE_0_FOUNDATION_REUSE_AUDIT.md).
Downloads und Probeexporte liegen ausschließlich im privaten Auditverzeichnis.
Kein Modell wurde in Produktinputs oder den laufenden Build übernommen.

## 1. Ergebnis für den Spielerroboter

**Corebreaker bleibt ein technisch geeigneter Modellkandidat, ist aber kein
fertiges Controller-/Animationspaket.** Körper und separate First-Person-Arme
sind tatsächlich enthalten. Die Quaternius-Alternative bietet dagegen bereits
Idle/Walking und weitere Körperanimationen, aber keine separate FPS-Armbaugruppe
und ebenfalls keinen vollständigen Retail-Aktionssatz.

Die Entscheidung für das endgültige Modell bleibt beim Nutzer. Für beide
Kandidaten ist ein kleiner kontrollierter Modell-/Aktionsschritt vor dem
kompletten POC-B-Controller notwendig. Eine fehlende Greif-/Scananimation wird
nicht durch Umbenennen einer beliebigen Test-/Punchanimation behoben.

| Geprüfter Bestandteil | Corebreaker von Donitz | Animated Robot von Quaternius |
| --- | --- | --- |
| Primärquelle | [Publisherseite](https://donitz.itch.io/corebreaker-robot-model) | [Publisherseite](https://quaternius.itch.io/lowpoly-robot), [Packseite](https://quaternius.com/packs/animatedrobot) |
| Rechtebeleg | Publisher erklärt dieses Paket als CC0 | CC0 auf Publisherseite und im tatsächlich geladenen `License.txt` |
| Archiv | `corebreaker.zip`, 476.593 Bytes | `Animated Robot by Quaternius.zip`, 7.015.268 Bytes |
| Archiv-SHA-256 | `5c70fe10f37fdfcfb1213ce3be532f034f681b9002e6b01e391be4088d858262` | `0a218d73611872a070d57916a543625a5f5d916a0006c417ea343018797f66d2` |
| Quelldateien | Blender-Datei, eine Lens-PNG; zusätzlich Schiff und Tools in der Szene | Blender, FBX, OBJ/MTL, Vorschau und Lizenz |
| Tatsächliche Rigs | `Player`: 57 Bones; `FirstPersonPlayer`: 32 Bones | `RobotArmature`: 43 Bones |
| Tatsächliche Actions | `PlayerReset`, `FirstPersonPlayerReset`, `FirstPersonPlayerTest` | 14 Actions, unter anderem `Robot_Idle`, `Robot_Walking`, `Robot_Running`, `Robot_Sitting`, `Robot_Wave` |
| Arbeitsaktionen | Kein nachgewiesener Walk-/Carry-/Stock-/Scan-Zyklus | Kein ausdrücklich vorhandener Carry-/Stock-/Scan-/Open-box-Zyklus |
| GLB/Three-Probe | Körper und Arme exportiert und separat mit aktuellem Three.js geladen | Blender-/Clip-Inventar geprüft; kein entsprechender GLB-/Renderer-Nachweis in diesem Audit |

Die Artikelbeschreibung der Alternative nennt 14 Animationen; die tatsächlich
geladene Datei bestätigt zusätzlich konkret den für uns wichtigen Walking-Clip.
Einzelne dort vorhandene Gesten oder Sitzübergänge sind keine bereits
abgenommenen sozialen Activities oder Arbeitsbewegungen.

## 2. Corebreaker GLB-Probe

Blender **5.3.0**, `--background --factory-startup --disable-autoexec`, öffnete
die unveränderte heruntergeladene Datei ohne freigegebene eingebettete Skripte.
Nur die jeweilige Armature samt Kindern wurde in einen privaten GLB exportiert;
Schiff und Werkzeuge wurden nicht Bestandteil des Roboter-Probeexports.

| Probe | Körper | Arme |
| --- | --- | --- |
| GLB-Größe | 429.576 Bytes | 164.644 Bytes |
| glTF Meshdefinitionen / Skins | 4 / 1 | 1 / 1 |
| Skin-Joints | 58 einschließlich exportiertem Hilfsroot | 32 |
| Meshobjekte im Three-Loader | 11 | 3 |
| Eingebettete Bilder | 1 | 0 |
| Externe Buffer-/Bild-URIs | 0 | 0 |
| Geladene Animationnamen | Alle drei Reset-/Testnamen | Alle drei Reset-/Testnamen |

Die Three.js-**0.180.0**-Probe verwendete GLTFLoader, installierten Chrome und
SwiftShader an einem abgefangenen Test-Origin. Beide Modelle wurden dargestellt;
keine Anwendungsfehler oder fehlenden Testdateien. Es gab nur ReadPixels-Warnungen
des Software-Renderers. Die Körperhülle misst in dieser exportierten Pose etwa
**0,871 × 1,933 × 0,708 m**. Das ist keine bereits ausgewählte Actor-Kapsel.

Nachweise: [Blender-Inventar](../../../../lokale-daten/audit/m0-2026-12-01/robot/blender-inspection.json),
[Exportbeleg](../../../../lokale-daten/audit/m0-2026-12-01/robot/gltf-probe/export-receipt.json),
[GLB-Struktur](../../../../lokale-daten/audit/m0-2026-12-01/robot/gltf-probe/binary-inspection.json),
[Rendererbeleg](../../../../lokale-daten/audit/m0-2026-12-01/robot/gpu-probe/receipt.json),
[Körperansicht](../../../../lokale-daten/audit/m0-2026-12-01/robot/gpu-probe/body.png),
[Armansicht](../../../../lokale-daten/audit/m0-2026-12-01/robot/gpu-probe/arms.png).

Die Probe hat konkrete offene Punkte aufgedeckt:

- Die Quelle referenziert `textures/screen_test.png`, die im Archiv fehlt.
  Die sichtbare Test-Brustfläche ist deshalb kein vollständiger Textur-/UI-Nachweis.
  Vor Aufnahme braucht sie eine bewusst festgelegte eigene oder vorhandene Anzeige.
- Der Standardexport versucht alle drei Actions auf beiden Rigs und meldet
  nicht vorhandene Zielbones des jeweils anderen Rigs. Die erzeugten Dateien
  sind lesbar, aber kein sauber gefiltertes Runtime-Animationspaket.
- Blender-IK und Gelenkgrenzen sind Authoringdaten. Nötige Bewegung muss korrekt
  gebacken oder ausdrücklich im Runtime-Rig behandelt werden; ein glTF-Skin
  führt Blender-Constraints nicht automatisch aus.
- Source-Objekte liegen an Authoringpositionen. Die Probe zentrierte die
  Darstellung nur im Test; daraus folgt keine abgenommene Spawn-/Pivotnormalisierung.
- Kein kontinuierlicher Walk, kein physischer Kartongriff, keine Umschaltung
  im Spiel und keine Hardware-/Performance- oder künstlerische Nutzerfreigabe
  wurden aus dem erfolgreichen Laden abgeleitet.

## 3. Konsequenz für zwei Steuerungsarten

Zwei visuelle Rigs können dieselbe logische Roboteridentität darstellen.
Der Controller darf beim Ansichtswechsel weder Actor noch Inventar duplizieren.
Actorposition und physische Verwahrung bleiben im Core. Der Renderer bindet
denselben gehaltenen Gegenstand an den jeweiligen Body-/FPS-Handanker.

Vor Controllerimplementierung festzulegen: Actor-Radius/Höhe, Boden-/Kamerahöhe,
skalierte Hand-/Itemanker, kompatible Rig-/Clipauswahl und erlaubte Rotation
der mechanischen Gelenke. Retargeting bestehender Aiko-VRMA auf einen generischen
Roboter ist kein unveränderter Dateikopiervorgang. Die Aiko-Animationen und
ihre bestehenden Rechte/Prüfbelege bleiben eigenständig.

Minimale Modellabnahme vor POC B: korrektes Body-/FPS-Rig, Idle/Bewegung/Drehen,
Greifen/Tragen/Abstellen, Kartonöffnung, Regal- und Scannerkontakt sowie
Ansichtswechsel mit unveränderter Actor-/Handidentität. Zusätzliche Gesten,
Schiff, Tools und sämtliche 14 Alternativclips sind keine Pflichtlieferung.

## 4. Rechteentscheidung je Quellklasse

| Quelle | Auditentscheidung | Vor tatsächlicher Aufnahme |
| --- | --- | --- |
| Corebreaker / konkrete Quaternius-2018-Datei | CC0 für diese konkreten Quellen belegt; private Prüfung zulässig eingeordnet | Originalbelege/Hashes erhalten; Export, Auswahl und Darstellung abnehmen |
| MIT-/BSD-/Zlib-Referenzcode | Auf konkrete Dateien und Abhängigkeiten begrenzen; siehe Retail-/Navigationsaudit | Lizenztexte und Copyright bei substantieller Übernahme/Portierung mitführen; fremde Assets separat prüfen |
| Lienowen-Referenz | Fehlender belegter Lizenzgrant | Keine Code-/Assetübernahme bis geklärt; Ideenreferenz bleibt getrennt |
| Gekauftes JCS-/Motion-/Interior-Material | Keine MIT-/CC0-Annahme aus Kauf, Dateiendung oder benachbartem Code ableiten | Kauf-/Quellbedingungen, Sonderbedingungen und Verarbeitungsweg je Paket dokumentieren |
| Eigener Bestand | Bestehende Projekt-/Abhängigkeitslizenzen erhalten | Keine Rechte von Aiko Desktop Pet, Avatar oder Artwork pauschal durch Repository-MIT ersetzen |

Die [Unity-Standardbedingungen](https://unity.com/legal/as-terms), Abschnitte
2.2.1/2.2.1.1, unterscheiden eingebettete Produktnutzung von eigenständiger
Weitergabe; Absatz (g) nennt auch KI-Eingaben. Eine passende zusätzliche
Providerfreigabe für neue modellgestützte Analyse/Portierung gekaufter
Herstellerquellen ist in den Auditbelegen nicht nachgewiesen. Neue C#-Inhalte
wurden deshalb hier nicht in den Modellkontext übernommen. Bereits vorhandene
eigene Prüfberichte sind als historische Quellen gekennzeichnet, keine neue
Herstellercodeprüfung.

Unity dokumentiert zugleich ausdrücklich [automatisierte Nutzung der Asset
Library CLI](https://docs.unity.com/en-us/asset-store/asset-library/cli-introduction)
durch Coding Agents für verfügbare und berechtigte Assets. Das Audit behauptet
kein allgemeines KI-Automatisierungsverbot. Verfügbarkeit dieses Packs und ein
entsprechend autorisierter Zugriffspfad wurden nicht eingerichtet oder
nachgewiesen. Laut [Unity-FAQ](https://assetstore.unity.com/browse/eula-faq)
sind auch Sonder-/Restricted-Bedingungen zu unterscheiden. Die Produktseite
war über den Web-Leser nicht abrufbar; paketbezogene Freigaben bleiben offen.

Die operative Entscheidung lautet deshalb: deterministische lokale
Struktur-/Metadatenprüfung und synthetische Import-/Schemaversuche fortführen;
proprietären Code nicht öffentlich kopieren und neue modellgestützte
Quellportierung bis zur konkreten Rechteklärung zurückstellen. Das ist eine
Arbeitsgrenze dieses Audits, keine abschließende Rechtsberatung oder Aussage,
dass der bereits erworbene Laden generell nicht im Spiel verwendet werden dürfe.

Es wurden keine Anbieter kontaktiert, keine Einwilligungen stellvertretend
erklärt, keine bezahlten Dienste genutzt und keine neuen Unity-Zugänge eingerichtet.
