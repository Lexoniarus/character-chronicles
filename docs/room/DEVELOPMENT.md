# Character Chronicles development

Python owns care rules, action occurrences, navigation, conversations, sleep, save state and game admission. The browser worker hosts one RoomSession; rendering and contact IK do not grant gameplay effects. Internal `aiko_pet` names remain implementation details.

Current contracts: Room protocol **9**, SQLite schema **9**, scene descriptor **3**, maisonette layout **6**. Extraction does not change these contracts. Runtime packages and local installation descriptors use distribution **format 2** with `applicationId: character-chronicles`; foreign and legacy packages are rejected.

Browser identity, package stores, package URLs, voice preferences, Service Worker caches and writer/install locks are isolated. The save lives in the `/character-chronicles-save` IDBFS mount as `state.sqlite3`. Never copy an old browser save into this mount implicitly.

The local launcher serves only the generated starter on loopback port8942. Local launch and install metadata bypass stale caching. Updates are offered from the local starter's relative install.json; there is no public Aiko fallback URL. The user starts the visible launcher; automated checks must not start it or terminate existing applications.

Run the checks documented in the root README. Public CI intentionally exercises the headless Core/Room boundary rather than native desktop sprite/Tk tests. Private model integration tests accept explicit local inputs; public CI reports them as skipped when those inputs are absent. Keep generated resources reproducible and all private inputs and evidence outside Git.

Existing furniture, pickup/inspect/put-down/eat/drink, bed sleep, sofa games, original avatar, clothing corrections and hand contacts are carried forward as V1. Repository extraction is not a new visual or physical-device acceptance. See ../MIGRATION.md for recorded results and open acceptance.

## Deferred cloth correction

On 2026-11-30 the owner requested a return to the original rigged skirt for V1 after rejecting the experimental seated drape. AvatarModel no longer constructs or updates OutfitPoseController or SkirtPoseCorrective. Existing material-only black coverage remains; body and garment geometry are not repositioned by that coverage. See [known presentation issues](../KNOWN_ISSUES.md). Further cloth and pillow/head contact work is deferred.
