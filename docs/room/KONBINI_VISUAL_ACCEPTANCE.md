# Large Konbini visual acceptance

Status: **local correction candidate delivered; user review pending**, 2026-11-30.
This record covers `japanese-convenience-store-large` / `fixtures-empty` /
`konbini-large-v3`. Technical checks and actual packaged-renderer review
passed. Physical-device performance, the manual Chrome app-window launch
and the user's visual approval remain open.

The agreed scope is in [integration](KONBINI_INTEGRATION.md); provenance and
tool versions are in [ASSETS.md](../../ASSETS.md). Purchased sources, binaries,
screenshots and detailed receipts remain outside Git.

The user approved the market placement on 2026-11-30. Its transform,
viewpoints, support floors and roof cutaway are unchanged in this correction.
The remaining visual/movement corrections await user review.

## Delivered candidate

| Field | Final record |
| --- | --- |
| Source | JapaneseConvenienceStore v2.0.1; archive hash in ASSETS.md |
| Profile | Empty fixed furniture, static exterior, six native parking spaces |
| Source commit | `98a93b086bcaf3dae40b7e4a82c01ab2f6eebb62` plus local integration changes |
| Build version | `0.1.0-98a93b086bca-dev-e36db6200e8d` |
| Private input manifest SHA-256 | `b9a76a354d4fb99101d18f6456e8f45dbd3d63947191198f644302890c4e720a` |
| GLB SHA-256 | `65bee2a9b3c0c38711f3e83d8a33417c3743a8373d0f72cdc975032ea331c429` |
| Runtime ZIP SHA-256 | `a031bdb1e269069a6d82c7d35c518b27be753127a5822966c282cb5ebd972196` |
| Starter ZIP SHA-256 | `52c36304e29651034ab897e5367fdc590a079487e17060a8b7882e145fc74314` |
| Local current | `E:/CharacterChronicles/lokale-daten/build/current` |
| Preserved previous build | `E:/CharacterChronicles/lokale-daten/build/backups/before-corrections-20261130-5bd3f60988e7` |
| Entry point | [START_LOCAL.bat](../../START_LOCAL.bat) |
| User visual approval | Pending; business logic remains stopped |

The [publication receipt](../../../lokale-daten/qa/corrections-local-publish-20261130.json)
confirms that all 15 copied delivery files match the final candidate by hash.
No deployment, commit or push is part of this delivery.

## Automated and structural evidence

- Python: **279 passed**, Ruff passed, strict Mypy over 436 Core files passed,
  Pyright reported zero errors/warnings. The separate 20-test environment,
  home, cleanup and boundary selection also passed.
- Frontend: **181 passed, zero failed or skipped**, with private asset fixtures;
  TypeScript and runtime/starter/service-worker builds passed. See the private
  [test log](../../../lokale-daten/qa/corrections-web-tests-20261130.log).
- Package: all **746 files** and their hashes/sizes were verified, totaling
  **106,213,201 unpacked bytes**. Existing admission budgets remain unchanged.
  See [package verification](../../../lokale-daten/qa/corrections-package-verification-20261130.json).
- Compatibility: an omitted optional environment retains the legacy city;
  an invalid supplied environment fails explicitly. No Core business state,
  save-schema or protocol migration was added (save/protocol remain 9).
- City tests cover removed legacy store surfaces, parcel/access continuity,
  native parking, terrain cuts and physical/visible paving heights. The
  inherited school, railway and Aiko residence remain protected.

The final [export receipt](../../../lokale-daten/inputs/environments/jcs-large-empty-corrected-20261130/export-receipt.json)
records **837 retained renderers**, **1,578 node-position checks** (maximum
error **8.784163600924185e-7 m**) and **837 renderer-bound checks** (maximum
error **1.4965595696025957e-6 m**). The self-contained GLB is **50,461,072 bytes**.
Its source placement uses the glTFast coordinate conversion once, preserving
the original facade order and readable signs rather than mirroring them.

The environment includes **576 colliders**, **84 platforms**, no separately
named roof nodes and **190 ceiling nodes** used by the cutaway. The exported
fixed layout retains shelves, chillers, counters, POS/self-checkout, support
rooms and exterior furniture. Products, unmarked food/tobacco merchandise,
stock/cargo, truck and seasonal/rain contents are filtered. The original
private-library files and textures remain unchanged.

Estimated texture RGBA storage with mipmaps is **265,989,021 bytes**. This is
an export estimate, not measured GPU allocation.

## Movement and input corrections

The new build selects the verified Human Basic Motions transfers: a 0.8-second
walk cycle with measured stride **1.3912235498428345 m**, 1-second left/right
90-degree turns and explicitly composed 2-second 180-degree turns. The actual
Three-VRM loader verified all five files, zero horizontal hip travel and
single extraction of turn yaw. Native avatar, idle and contact-action inputs
remain unchanged. Package verification matches all five output hashes.

Identical physical movement frames no longer replay old travelled segments.
The freshness check includes route, time, distance and position, so later
steps within one route still advance. Drag input now acquires the pointer
before OrbitControls and holds the camera through the confirmed drop. The
private [real Chrome pointer reproduction](../../../lokale-daten/qa/drag-capture/receipt.json)
records the stale pointer before the fix and clean subsequent orbit after it.

Core checks cover **36 directed routes** among spawn, five seating approaches
and the bed across both floors, plus three object-consumption sequences near
the armchair with native turn acknowledgements. Existing sofa/bed postures
retain their safe egress. Other chair anchors are reachable approaches, not
newly implemented sitting animations. Unreachable calls and ordinary floor
placements fail before mutating custody or interrupting an activity. Failed
drag acquisition preserves the existing route. Saved objects in inaccessible
niches wait for changed observed placement/actor position instead of retrying
continuously. There is no character-carry drag or save/protocol addition.

The corrected filter removes **432 renamed tobacco-pack instances**. All
retained native positions and bounds match the previous export, and the
three empty tobacco rack frames remain. See the private
[correction proof](../../../lokale-daten/qa/konbini-tobacco-correction.json).

## Packaged runtime review

The [final browser receipt](../../../lokale-daten/qa/corrections-visual-20261130/receipt.json)
identifies the exact delivered package above. Testing used installed Chrome
headless with SwiftShader, desktop **1440 × 1000** and narrow **390 × 844**
viewports. It exercised the actual packaged bootstrap, Three.js renderer and
Python/Pyodide worker with isolated test storage. Request interception supplied
the package at a synthetic HTTPS origin; no listening server was created.

| Check | Result |
| --- | --- |
| Natural call, turn acknowledgement and walk to confirmed target | Passed in the actual packaged app |
| Overview, exterior and interior | Passed on both viewport sizes; source orientation and empty fixtures inspected |
| Roof/ceiling toggle and return to Aiko | Passed; normal room view restored |
| Neighborhood and native parking | Inspected in the overview; six stalls retained, disabled bay left free |
| Settings, developer pause/resume, save/reload | Passed; SQLite setting restored after reload |
| Existing Aiko browser storage | Preserved |
| App errors, missing files, external requests | None |
| Resource/camera lifecycle and camera priority | Automated coverage passed |
| Manual local app-window launch and Service Worker installation/update | Pending; Service Worker blocked in this isolated test |
| Optional voice and physical-device performance | Not tested |
| User visual approval | Pending |

Known console warnings are the software renderer's ReadPixels stalls and the
inherited VRM look-at proxy auto-creation. A separate [30-pose motion review](../../../lokale-daten/qa/human-basic-motions-20261130/VISUAL_REVIEW.md)
checks the walk cycle and both turn directions on the unchanged avatar with
original materials. These sampled poses do not establish continuous garment
or device acceptance. Headless SwiftShader is used for
functional/rendered evidence, not target-device frame rate or hardware
acceptance. Its capped frame delta also stretches visual turn acknowledgements
under slow software rendering; this is not a measurement of normal device
latency. The earlier candidate's performance timings remain historical.

Candidate screenshots remain private:
[overview](../../../lokale-daten/qa/corrections-visual-20261130/desktop-market-overview.png),
[exterior](../../../lokale-daten/qa/corrections-visual-20261130/desktop-market-exterior.png),
[interior](../../../lokale-daten/qa/corrections-visual-20261130/desktop-market-interior.png),
[roof](../../../lokale-daten/qa/corrections-visual-20261130/desktop-market-roof.png),
[narrow exterior](../../../lokale-daten/qa/corrections-visual-20261130/mobile-market-exterior.png),
[new walk](../../../lokale-daten/qa/corrections-visual-20261130/desktop-walk-new-pack.png),
[new turn](../../../lokale-daten/qa/corrections-visual-20261130/desktop-turn-new-pack.png)
and [returned room](../../../lokale-daten/qa/corrections-visual-20261130/desktop-room.png).
Older candidate captures and spatial concepts are historical references,
not evidence for this final build.

## User review boundary

Open the ordinary **START_LOCAL.bat**, then choose **Markt ansehen** and
**Übersicht / Außen / Innen**. Use the roof toggle to inspect the interior;
**Zu Aiko** restores the ordinary view. Aiko remains in the apartment and
the simulation continues normally.

The user now reviews the visual candidate and may request corrections.
Stocking, employees/Aiko jobs, deliveries, opening hours, customers, checkout
and equipment/door interactions remain outside this implementation. Discuss
and implement those only after visual approval.