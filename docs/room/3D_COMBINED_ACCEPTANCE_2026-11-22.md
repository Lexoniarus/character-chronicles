# Combined city and 3D UI candidate — 2026-11-22

Historical Aiko integration baseline, copied as provenance into Character
Chronicles on 2026-11-30 from
`E:/aiko-desktop-pet/aiko-room-3d-ui/docs/room/3D_COMBINED_ACCEPTANCE_2026-11-22.md`.
All results, versions, commands, ports, installation instructions and artifact
paths below describe that historical candidate. They are not current launch
instructions or a new verification of Character Chronicles or Large.
See [Character Chronicles acceptance](../ACCEPTANCE.md) for the extraction record
and [Konbini integration planning](KONBINI_INTEGRATION.md) for the current proposal.

The old checkout later superseded this baseline with
`3D_CLEANUP_ACCEPTANCE_2026-11-23.md`. That historical follow-up remains in its
original `docs/room/` directory and was not imported here.

Publication is not authorized. This is the local combined candidate requested
by the user after city work was finished. User visual review and physical-device
acceptance remain separate from automated checks.

## Reproducible source and package

- UI input: `6fc03e49004444b8bfa6fccac00a61e38d1b24bc` on
  `feature/room-3d-game-layout` (code `e9addde01721`).
- City input: `98b2526b17dfc39f2ee14c93c1ffd39a262fc32b` on
  `feature/room-3d-integration`, preserving the completed, previously uncommitted
  city work: 37 changed/new files. Exact original bytes and a hash receipt are
  preserved outside Git in `combined-city-source/`.
- Conflict-free merge: `abd348b520ef83ef4720aa51be9595fec6f52275` on
  `integration/room-3d-city-ui`, in `E:/aiko-desktop-pet/aiko-room-3d-ui`.
  Both inputs remain ancestors of the combined source. No reset, dropped
  changes, push, remote merge, upload or deployment was performed.
- Version: `0.1.0-abd348b520ef`.
- Runtime ZIP: `aiko-room-0.1.0-abd348b520ef.zip`.
- Runtime ZIP SHA-256: `b032111e8081f27cb9f0840398aa10339c89850018620705fc9c64734728505d`.
- Starter ZIP SHA-256: `54e2f9d45a1b480472472b07b8cef3d70ff3d6d583ff2ec01ee11b7a0fabc608`.
- Maisonette layout revision 4; city layout revision 2. SQL schema 7 and Room
  protocol 2 remain unchanged. Python/Core sources are unchanged from the
  verified UI input; city movement remains scenery, not a second pet simulation.
- Private artifacts: `E:/aiko-desktop-pet/lokale-daten/3d-integration/2026-11-22/`.
  Packages are in `combined-candidate/`; logs/results use the `combined-` prefix.

The earlier UI-only candidate, `3D_RESPONSIVE_REVIEW_2026-11-22.md`, remains
historical input evidence in the original checkout's `docs/room/` directory.
The [city source record](3D_CITY_LAYOUT.md) is retained here.

## Historical local entry and safety

Use the existing desktop checkout's `main.py` and select **Raum-Version**:
`http://127.0.0.1:8940/?local-launch=1`. The user starts and owns that server;
the agent did not start, restart or stop application servers or user processes.
The verified starter/runtime is installed in the ignored `dist/room/starter/`.
Previous contents are backed up outside Git before a staged directory swap.
All manifest file sizes/hashes, the offer digest and copied runtime bytes are
checked before installation; the installation receipt pins the exact package.

Close older Aiko tabs at this origin before reopening the marked entry. The
unmarked offline root can continue using an older already installed runtime.
The local candidate uses `state-3d-preview.sqlite3`; no native/2D personal save
is read or migrated by tests. Browser contexts and Python tests use isolated
storage. Packages, saves, screenshots and test scripts remain outside Git.

## Combined behavior

- The city revision 2 includes the beach/pier and mountain/tunnel extensions,
  connected cross streets, bus turning area, relocated complete parcels,
  continuous exterior pedestrian approaches and protected school/rail/train.
- The maisonette retains its closed kitchen/stair side, smaller single-entry
  office and shared renderer/Core layout. The occupied residence remains at
  its authored location. The game table's decorative book/cup stay hidden.
- Foreground cutaways remain display-only, restore outside room mode and keep
  floors/small objects visible. Lower exterior walls stay closed upstairs.
- Games frame camera-facing head/torso in the free space while retaining the
  full 3D world background. Panels fit the tested viewports without scrolling;
  Blackjack uses larger existing cards without its decorative mat. Mastermind
  history is paginated and the tic-tac-toe board remains square after rotation.
- Existing Python/session ownership, dialogue, care, inventory, rule effects,
  reward timing and persistence remain intact. Existing Walk is used during
  locomotion; unapproved action clips remain Idle. Existing 2D game/item assets
  remain explicit placeholders. No new character art or animations were made.

## Automated verification

| Check | Result |
| --- | --- |
| Web tests | 92 passed, zero failures/skips; city geometry/access/protected-facility checks plus the prior responsive/occlusion/game regressions |
| City access audit | 58 residential buildings, 77 exterior entrances; all 77 reachable; zero missing/blocked approaches, disconnected targets or reported relocation conflicts |
| TypeScript / regular build | Passed: starter, runtime, Worker and Service Worker |
| Ruff | Passed |
| Strict Mypy | Passed: 444 source files; existing unused `pathfinding.*` config-section warning |
| Pyright | Zero errors/warnings |
| Complete Python suite | 2,387 run, zero failures/errors; 195 explicit native/UI-dependent skips |
| Exact offline package integrity | 1,294 manifest files verified; 108,053,010 bytes; offer, starter and freshly built runtime byte agreement verified before staged installation |

The city audit uses actual rendered upward-facing paving triangles on a 25 cm
grid, 34 cm body radius and 20 cm maximum grid step. It covers exterior ground
approaches, not continuous mathematical certification, upstairs circulation or
interior navigation. See the city document for full limitations.

## Browser and lifecycle verification

Browser plugin not available; regular Playwright uses installed Chrome with
headless software WebGL and isolated touch-enabled contexts against the
user-started 8940 server. No application server is created by tests.

Flow: local marked entry -> actual 3D room -> both floors/stairs/conversation ->
six games and rotation -> city view/return -> offline reload/context restoration.

| CSS viewport | Coverage |
| --- | --- |
| 1440×900 | Desktop |
| 820×1180 / 1180×820 | Tablet portrait/landscape |
| 412×915 / 915×412 | Android-sized phone portrait/landscape |
| 360×800 / 800×360 | Additional narrow/short phones |

| Check | Result |
| --- | --- |
| Page identity / meaningful scene / error overlay | Passed: exact combined version, Aiko Room title, actual 3D room/city and game controls; no blank/error shell |
| Six games × seven viewports | All 42 combinations pass; no panel/content overflow or clipped canvas; close controls and temporary Connect Four board stay on screen |
| City runtime / screenshots | City revision 2, 58 homes, 77 door anchors and new beach/mountain road meshes verified in the actual rendered scene; seven-size screenshots plus desktop orbit/zoom and return indoors |
| Console health | Responsive run has zero browser errors; lifecycle run has only the known missing `/favicon.ico` (HTTP 404), no scenario failures |
| Interaction proof | Real touch-event Connect Four input changes Core board; close restores room camera/controls; conversation acknowledgement and actual Walk to upper floor pass |
| Persistence / context recovery | Offline reopen retains exact saved position/floor; WebGL loss/restoration succeeds |
| Actual game results and next round | All 14 checks pass: Blackjack hit/stand/result/automatic next hand, tic-tac-toe input/rotation, four Mastermind attempts/history paging, quiz reveal/next question; RPS result checked at three phone sizes |

Final verification receipt: `combined-final-verification.json`; the installed
package hash was checked again after browser verification.

Screenshots and JSON evidence are in `combined-responsive/`,
`combined-gameplay/`, `combined-rps/` and `combined-lifecycle/` outside Git.
Key commands: `npm --prefix web test`, `npm --prefix web run build`,
`node scripts/audit-city-access.mjs <private-report>`,
`python tools/local_test_suite.py --group all --report <private-report>`,
Ruff/strict Mypy/Pyright, `scripts/build_room_package.py --local-preview`, and
private Playwright scripts against the user-started marked local entry.
The scene inspector uses Three.js's existing DevTools observation event to read
rendered scene metadata without modifying candidate code or Core state. It
confirmed city revision 2, 58 homes, 77 door anchors and the new beach road
inside the loaded combined runtime, alongside its exact version.

## Outstanding acceptance and release gate

Physical iPad/Android touch precision, Safari/WebKit, browser chrome/safe areas
and hardware performance remain unverified by headless Chrome viewport checks.
The user must review the new combined city/room composition and game framing.
No automated pass is publication approval. Release, upload, deployment and
replacement of the production update offer require explicit user approval of
this exact version and runtime ZIP hash. Any further code/package change
requires renewed verification and approval.
