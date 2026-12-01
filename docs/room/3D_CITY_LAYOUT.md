# Local city layout revision 2

Flat Sakura metres are authoritative; positive Z points towards the beach.
`cityLayoutPlan.js` owns the layout and complete parcel moves. The central main
street retains its curve, 6.3 m asphalt and two 1.55 m sidewalks. School,
railway, train and occupied Aiko residence retain their authored placement.

This document describes the inherited city revision 2. The proposed Large
replacement, its six parking spaces and the current spatial draft are indexed
in [Konbini integration planning](KONBINI_INTEGRATION.md); they are not implemented
by this city revision.

## Streets and endpoints

- The beach continuation runs at X=-3.4 to Z=126. A shared plaza leads to a
  3.6 m pedestrian pier ending at Z=161. The mountain continuation runs at X=3
  to the dark tunnel mouth at Z=-108, with a closed end at Z=-116.
- The road behind the school joins the tunnel-side street with matching
  asphalt and height. All added school-side walks remain outside the campus.
- A 3.4 m cross street at Z=45.2 connects the main road to the eastern spine.
  The 3.2 m connector at X=51 joins it to the 5 m street and bus turning area
  at Z=52.2. The 3.5 m residential street at X=51.15 continues to Z=73.9.
- The lower 3.6 m cross street at Z=73.9 connects the existing main-road mouth
  directly to that residential street. Both sides have continuous sidewalks.
  The two houses behind it move back five metres with their gardens and carport;
  their entrances already face the new street, so they do not need rotation.
- The existing western 6 m supermarket street and eastern 4.6 m quarter street
  meet at Z=91.6. The displaced kei occupies existing coin-parking bay 3.
- Narrow neighbourhood lanes remain pedestrian streets. Explicit crossings
  connect sidewalks across driveable asphalt. Paving is cut at carriageways;
  sidewalks never form grey bars across a road.
- Houses 31 and 32 move back to clear a 1.65 m station approach between the
  fixed railway fence and the homes. House 41 moves 10 cm to clear a fixed pier.

## Complete parcel moves

| Parcel / home | Final position or translation |
| --- | --- |
| Homes 22, 23, 24 | (-11,23.2), (-12.2,33.5), (-13.5,43) |
| Homes 26, 27 | (8.9,29.6), (7.4,38.5) |
| Homes 31, 32 | Z=-8.3, Z=-15.6 |
| Nichome road | +1.5 m X |
| Nichome eastern buildings, gardens and parking | +3.8 m X |
| Attic 7711 / terrace 7731 / home 7741 | +1.0 / +1.2 / +0.9 m Z |
| Rokuchome shops | +1.1 m X, -1.1 m Z |
| Rokuchome detached home | -1.1 m Z |
| Rokuchome northern housing row | +0.8 m X, +0.7 m Z |
| Nagaya 9711 | (48,83.2), including frontage fittings |
| Walkup 8330 / attic 8333 | (14.6,81.5) / (24,81.7), including carport |
| Pocket park | X=35.4..43.8, Z=79.5..87.3, including equipment and plants |
| Nagaya 8931 / walkup 7811 / attic 7820 | (16,100) / (29,101.5) / (42,100) |

`buildCityParcel` translates meshes, stairs, props, colliders, platforms, cuts
and deferred plants together. Builder-generated door anchors retain each unit's
actual entrance location; multi-unit terraces and nagaya have separate targets.
The 58-building inventory includes both bespoke district homes.

## Geometry and access contracts

- Public sidewalks reserve 1.55 m; the station approach reserves 1.65 m.
  Wider pedestrian streets retain a clear central band for circulation.
- New roads and sidewalks share their visible height function with `heightAt`.
  Adjacent physical slabs overlap by 0.1 mm because height queries use exclusive
  bounds; an exact seam coordinate must never fall through to lowered terrain.
- Cut obsolete visible paving and its physical platforms together. Preserve
  asphalt at junctions and grade the adjoining sidewalks into existing drops.
- Open fences in geometry and collision data together. Tag complete boundary
  groups explicitly so a large fence cannot survive as a visual barrier after
  its collision rectangle is opened.
- Move road poles with their cable anchors, and relocate bicycles, shelters,
  bins and other furniture into actual courts or marked parking. Relocation
  failures remain explicit in `root.userData.cityAccess.conflicts`.
- Vegetation is filtered before batching against building and walking corridors;
  school-owned planting bypasses the added city clearances.
- The canal crossing's overlapping concrete cap is opened only above Y=0.1
  within the existing main-road corridor. Its lower channel/bed remains intact.
- Entrance treads and the hillside stair have rises of at most 20 cm. Exterior
  approaches are distinct from upper-floor galleries and interior navigation.

## Validation

`web/tests/city-layout.test.mjs` builds the actual flat scene without WebGL and
checks the full residential inventory, rendered pedestrian connectivity,
road-width samples, visible/physical floor agreement, unbroken main asphalt,
pier/tunnel layers, bounded clipping, and the protected school/rail/train
geometry and collider snapshots. Sampled destination tests remain separate.

Run `node scripts/audit-city-access.mjs output.json` from `web/` for the detailed
access report. It rasterizes real upward-facing paving triangles on a 25 cm
grid, uses a 34 cm body radius and 20 cm maximum grid step, checks floors within
3.5 cm, and rejects paving covered by the rendered terrain. Asphalt is allowed
only at registered crossings. It reports individual entrance failures and
isolated walkable samples in public pedestrian segments.

This is a ground-level raster audit, not continuous mathematical certification
of every point. Textured/instanced floors, upper-floor circulation and interiors
are outside its coverage. Real WebGL screenshots and camera-control checks are
performed separately at desktop and mobile sizes; browser fixtures, screenshots
and the standalone preview were kept outside Git under the historical Aiko
capture location `E:/aiko-desktop-pet/lokale-daten/city-layout-2026-11-22/`.
This is a provenance path, not a Character Chronicles capture directory or
evidence of the proposed Large integration. No running server or installed
package was replaced by those source changes.

The source stage above is preserved in city commit `98b2526b`. Its later local
integration with the responsive game UI is recorded in the
[combined acceptance report](3D_COMBINED_ACCEPTANCE_2026-11-22.md).
