# Konbini visual integration

Local visual candidate delivered, 2026-11-30. The implementation integrates the purchased
**Large** layout for the existing Sakura world. It replaces the old Konbini
in its enlarged general area and retains the native **six parking spaces**.
Surrounding parcels, streets, paths and visible access belong to the same
visual change. Packaged-renderer checks passed; user approval and real-device
acceptance remain pending. See
[the separate acceptance record](KONBINI_VISUAL_ACCEPTANCE.md).

## Approved scope

The profile is **`fixtures-empty`**: building, fixed furniture, backroom and
restroom fittings, empty shelves and refrigerated display furniture,
materials, signs and retained static exterior. Doors and equipment remain
in their exported static pose. This step adds no selling, stocking,
deliveries, customers, employee behavior or door/equipment interactions.

The filter removes catalog products, including product-ID and product-prefab
contents; unmarked bread/baguette/croissant displays, tobacco packs and ice
cups; stock/cargo groups, cartons and delivery contents; the truck; seasonal
and rain-prop groups and seasonal prefabs/decorations. See
[prepare_assets.py](../../tools/konbini/prepare_assets.py). A private filter
receipt and visual inspection must establish what survived. Removing only
the 427 catalog entries would leave unmarked merchandise behind.

This empty-store scope supersedes the stocked-starting-pose allowance in the
older private optical plan. Keep that plan as provenance. Spatial draft v2
remains the layout reference; the runtime variant is **`konbini-large-v3`**.
Streets, parcels, exterior props, ground and collision surfaces must move
together. See [city layout documentation](3D_CITY_LAYOUT.md) for geometry.

## Private sources and preparation

The private library is the sibling directory
`../../../lokale-daten/asset-packs/Japanese-Convenience-Store/` relative to
this document. These local links require that library; purchased sources,
catalog imagery and review captures remain outside Git.

- [Library preparation record and migrated audit commands](../../../lokale-daten/asset-packs/Japanese-Convenience-Store/PREPARATION.md).
- [Earlier visual integration plan](../../../lokale-daten/asset-packs/Japanese-Convenience-Store/Layoutvergleich-2026-11-30/OPTISCHER-INTEGRATIONSPLAN.md).
- [Spatial concept v2](../../../lokale-daten/asset-packs/Japanese-Convenience-Store/Layoutvergleich-2026-11-30/Konzept-Gesamtflaeche-v2.png),
  [coordinates/check notes](../../../lokale-daten/asset-packs/Japanese-Convenience-Store/Layoutvergleich-2026-11-30/Sakura-Analyse/Flaechenverteilung-v2.md)
  and [machine-readable geometry](../../../lokale-daten/asset-packs/Japanese-Convenience-Store/Layoutvergleich-2026-11-30/Sakura-Analyse/Flaechenverteilung-v2.json).
- [Private catalog guide](../../../lokale-daten/asset-packs/Japanese-Convenience-Store/START_HIER.md),
  [illustrated catalog](../../../lokale-daten/asset-packs/Japanese-Convenience-Store/Katalog-v2.0.1/Assetkatalog.html)
  and [source package verification](../../../lokale-daten/asset-packs/Japanese-Convenience-Store/Katalog-v2.0.1/PRUEFUNG.md).

Source version, recorded archive hash and notices are in [ASSETS.md](../../ASSETS.md).
The original private library is preserved. New project-authored
[preparation/export helpers](../../tools/konbini) use a separate private Unity
work project. The pinned chain is Unity **6000.6.11f1**, Unity glTFast
**6.19.0** (Apache-2.0), then glTF Transform **4.5.1** and sharp **0.35.6** in
a private tools workspace. The purchased Unity scripts do not become
Character Chronicles gameplay. The editor helper exports meshes and embedded
resources without running a store simulation.

Preparation writes new work/output directories and preserves filter, native
node/bounds, optimization and final export receipts. glTFast may embed an
original PNG even when its Unity texture importer has a size cap, so importer
settings alone do not prove runtime texture sizes. The final glTF Transform
pass bounds embedded images by texture slot and preserves named semantic
nodes. The original private-library PNGs remain unchanged. Export admission
checks coordinate conversion, closed resources, hashes and size budgets;
rendered materials, transparency, signs and texture quality were inspected in
the packaged software renderer; the user's device review remains pending.

## Optional environment contract

The private input is
`../../../lokale-daten/inputs/environments/jcs-large-empty-corrected-20261130/manifest.json`.
Build configuration may supply optional **`environment`**, forwarded as
**`--scene-3d-environment`**. Without it, packages retain the previous city
path. An invalid supplied environment must fail explicitly rather than
silently produce the old city.

The manifest has `version: 1`, `revision: 1`,
`id: "japanese-convenience-store-large"`, `profile: "fixtures-empty"` and
`cityPlan: "konbini-large-v3"`. Its `model: "store.glb"` and SHA-256 `files`
roster are **relative to the environment manifest**. The package stores them
under `scene3d/environment/`; the outer asset manifest points
`scene3d.environment` to `scene3d/environment/manifest.json`. Only admitted
files are packaged; GLB buffers and images must be embedded.

The column-major 16-number `transform` places the GLB root. `colliders` and
`platforms` are already in **world metres** and must not receive that transform
again. `roofNodeIds` and `ceilingNodeIds` reference unique named GLB nodes.
The `overview`, `exterior` and `interior` viewpoints supply camera `eye` and
`target` triples. The environment adds no mutable business state and requires
no save-schema change.

Admission and browser import share limits of 64 MiB per file, 512 MiB
uncompressed content, 300 MiB ZIP and 12,000 files. Preparation also bounds
estimated texture memory; real device performance remains an acceptance item.

## Review in the normal simulation

The user selected **camera review**, without moving Aiko into the city.
The implemented controls are **Markt ansehen**, **Übersicht / Außen / Innen**,
a roof/ceiling toggle and return to Aiko. They use the existing camera and
normal simulation session.

Entering review restores existing house occlusion and pauses its
Aiko-centered updates. Review owns the explicit store roof/ceiling visibility
and restores it on exit. Active game cameras take precedence; dragging and
game-camera transitions block review changes. Return to Aiko, reload,
renderer teardown and failed environment loads must leave normal camera and
world behavior usable. Record the actual checks in the acceptance document.

Automated checks and packaged-renderer review passed. The previous local
runtime is backed up and the candidate is available through the normal
**START_LOCAL.bat** entry point as local `current`. No deployment is part of
this work. The acceptance record identifies the final package, evidence and
remaining checks. Further work stops at the user's visual review boundary.

## Later functional discussion

The current cross-project planning direction is [Masterplan V0.2](../MASTERPLAN_V0_2.md)
of 2026-12-01. It separates the robot-operated retail POC from the later full
employee/management system while retaining Aiko's intended employee role.
[Milestone 0](../MILESTONE_0_FOUNDATION_REUSE_AUDIT.md) has now been audited;
its [results and implementation plan](../audit/m0/README.md) do not start
implementation through this visual integration record. The older private
overall notes below remain background for the full business target.

Stocking, inventory, receiving/deliveries, cooling, customers, checkout,
employees, shifts and opening/closing remain later discussion. **Aiko may
be an employee** (cashier, shelf stocking, receiving); an owner system has not
been agreed. The store is an independent business and actor roles remain
assignable. The [broader planning notes](../../../lokale-daten/asset-packs/Japanese-Convenience-Store/Layoutvergleich-2026-11-30/GESAMTPLAN-ARBEITSFASSUNG.md)
preserve those end-state topics. Python/Core remains authoritative for future
business state; Three.js presents it. Add no such logic before the user has
reviewed and approved the visual candidate.

The [2026-11-22 combined report](3D_COMBINED_ACCEPTANCE_2026-11-22.md) records
the inherited Aiko baseline; [extraction acceptance](../ACCEPTANCE.md) records
the earlier Character Chronicles extraction. Neither approves this integration.
