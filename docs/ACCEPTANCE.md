# Character Chronicles extraction acceptance — 2026-11-30

## Candidate

- Source commit: `b87105d40da8cd63b4c511a822570748bfd76b2f`. Later documentation-only commits do not change this tested runtime.
- Local runtime: `0.1.0-b87105d40da8-dev-1c1690fc1ee3`; approximately 30.5 MiB.
- Runtime SHA-256: `d5446e45e9a42e717d590692f634158580089b0ce25317614b8ac09bbc9bfaa1`.
- Starter SHA-256: `bc2883eb2f455667563d8c64e03ff93ac169b956bbff9871e5a95ecc56b7102c`.
- All 743 packaged files match their size/hash manifest. Distribution format 2 identifies `character-chronicles`; Core protocol 9 and SQLite schema 9 are unchanged.
- Original avatar SHA-256 remains `0f77616c665ab3a59af16979ab7d3608e35d96453c43a182acb0ec1dbca0642d`. All 21 functional actions, furniture and item models are present.

## Automated checks

| Check | Result |
| --- | --- |
| Headless Python Core/Room, persistence, layout, launcher and boundary regression | 264 passed |
| Web tests with private model/action/home fixtures enabled | 163 passed, no skips |
| Public Web suite without private inputs | 160 passed, 3 explicitly skipped |
| Ruff | Passed |
| Strict Mypy, Python package and two new launch/build scripts | 438 source files passed |
| Pyright | 0 errors, 0 warnings |
| TypeScript and Vite starter/runtime/service-worker build | Passed |
| Package file closure and hashes | Passed |
| Independent staged source and private-file audit | Passed before first commit |
| Original 3D working-tree recovery inventory | All 2,879 source files unchanged |

## Rendered application verification

Browser plugin skill was unavailable. Headless installed Chrome used request interception with no listening HTTP server. The application loaded the actual packaged Three.js runtime and Python/Pyodide worker at a synthetic HTTPS origin. The verified installation record was seeded; Service Workers were blocked. Optional voice was disabled through the separate Character Chronicles preference.

Desktop 1440×1000 and mobile 390×844 checks passed for page identity, meaningful content, no framework error overlay, settings interaction, developer pause/resume, flushed settings, SQLite restore after reload and preservation of seeded legacy Aiko package/cache/voice data. No application errors, missing files or external requests occurred. Console warnings were limited to software-renderer ReadPixels stalls and the SDK creating its expected VRM look-at proxy. Five private screenshots and a structured receipt preserve the evidence outside this repository.

The actual MToon room renderer also produced 21 individual states and 28 captures across continuous apple, drink, book, bed and sofa sequences, without reported render errors. Current V1 hand, clothing and support presentation was retained; extraction is not a new blanket animation approval.

## Remaining acceptance and limitations

- The user must manually start START_LOCAL.bat to confirm the actual Chrome app window and visible local server lifecycle. Automated launcher tests mock processes/sockets and never start that server.
- Real Service Worker installation, update activation and offline shell caching were not exercised by request-interception QA. Unit tests cover the relevant selection/isolation contracts; real local installation remains manual acceptance.
- Physical devices and optional voice/model download were not tested.
- The inherited developer-only button overlaps the settings heading at 390 px; the settings controls remain usable. Further book-hand, cloth and motion refinement remains V1 follow-up.

## Publication boundary

Only independently reviewed source, permitted runtime UI/game resources and notices are published. Private originals, bought 3D binaries, generated runtime packages, saves, configuration and screenshots remain outside Git. GitHub Pages is not configured for Character Chronicles; CI has read-only permissions, standard runners and no artifact uploads. Existing Aiko Desktop Pet and Magical Handy Cats deployment/launcher settings are untouched.
