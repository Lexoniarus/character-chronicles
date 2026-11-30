# 3D repository extraction

## Decisions

- Preserve all original Aiko worktrees, the published 2D Room PWA, its deployment workflow and local launchers, and Magical Handy Cats unchanged.
- Import the current 3D working state into fresh Character Chronicles history. Preserve a private recovery snapshot, input hashes, original branch/commit and imported-file inventory; the public receipt exposes no personal local paths.
- Retain the existing simulation and renderer architecture. Keep native Python modules dormant initially; only the new local browser entry is exposed.
- Store private model, action and home inputs, build config, runtime packages and evidence in a sibling local-data directory outside Git. Original purchased/source files are retained.
- Use a new local save, distribution format2/applicationId and browser namespaces. No automatic old-save import.
- Publish only the independently reviewed source tree. No Pages deployment, old update feed, public runtime asset, hosted backend, paid runner or CI artifact upload is configured.

## Agent responsibilities

The coordinator owns the recovery snapshot, source import, documentation, CI and final integration. Runtime and launcher agents own disjoint code areas. An independent reviewer checks the staged public tree, resource closure, identity isolation and unchanged original projects before publication.

## Acceptance

Automated validation and final build details are recorded in `ACCEPTANCE.md`. Tests use isolated temporary state. Browser checks are headless; the Browser plugin skill is unavailable, so Playwright request interception supplies package bytes without starting a listening server. The user's Chrome app-window start remains a separate manual acceptance.

Native mobile-device acceptance and further animation polishing are not part of this extraction.
