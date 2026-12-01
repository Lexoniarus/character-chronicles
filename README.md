# Character Chronicles

Character Chronicles is the local 3D game derived from Aiko Desktop Pet's reviewed Room prototype. The current build includes Aiko, the Sakura city, the furnished maisonette, object interactions, sleep and sofa games. Farming, convenience-store management and cafe simulation remain future work.

The Python/Pyodide simulation remains authoritative; Three.js renders its state. The internal `aiko_pet` package name is retained to preserve behavior. This repository has independent Git history, browser storage and distribution identity. Existing Aiko Desktop Pet and Magical Handy Cats installations are separate projects.

The [planning checkpoint](docs/PLANNING_STATUS.md) is the entry point for continuing the unfinished plan from another computer. The [Masterplan V0.2](docs/MASTERPLAN_V0_2.md) records the development direction for autonomous living, a shared World Core and a robot-operated supermarket proof of concept. The [completed Foundation and Reuse Audit](docs/audit/m0/README.md) identifies concrete reuse decisions, remaining gates and the implementation plan. POC implementation has not started.

## Local development

Requires Python 3.11+ (tested locally with 3.14), Node 22.12+ and installed Google Chrome on Windows. No server is started during setup.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm --prefix web ci
$env:AIKO_PYTHON = (Resolve-Path .venv/Scripts/python.exe).Path
npm --prefix web run build
.\.venv\Scripts\python.exe scripts/run_character_checks.py
```

Private model, animation and home-asset inputs are required to build a playable package. Copy `build-config.example.json` to the sibling `../lokale-daten/build-config.json` and supply your own asset paths. Do not add these inputs or resulting packages to Git.

```powershell
.\.venv\Scripts\python.exe scripts/build_character_chronicles.py
```

After building, double-click **START_LOCAL.bat**. It opens Character Chronicles in a Chrome app window and keeps its local server visible in the console. Close the console or press Ctrl+C to stop that server. The application uses `http://127.0.0.1:8942/?local-launch=1`; a port conflict is reported without stopping other applications.

A fresh, separate game save is created. Existing Aiko saves are neither imported nor modified. First-time dependency installation and optional local voice-model download need internet access; the packaged core simulation runs locally.

## Repository and delivery

GitHub contains source code, authored data, required permitted UI/game resources and third-party notices. Purchased packs, private avatars/animations, generated runtime bundles, personal saves, local configuration and review captures are excluded. CI runs source checks with standard runners and uploads no runtime or test artifacts. This project does not deploy a GitHub Pages site or use the old Aiko update feed.

See [development](docs/room/DEVELOPMENT.md), [migration and acceptance](docs/MIGRATION.md), [source provenance](docs/IMPORT_PROVENANCE.json), [asset notices](ASSETS.md) and [license](LICENSE).
