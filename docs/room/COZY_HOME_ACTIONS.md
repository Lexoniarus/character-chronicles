# Cozy home and functional body actions

The maisonette now uses purchased furniture and real 3D item models. Layout
revision 6 retains the structural house and replaces 18 furniture assemblies,
the clock and small decorative props. The furniture has measured footprints and
support metadata; navigation remains at accessible approach points. Existing
layout revisions 1–5 migrate through their preserved descriptors.

Python remains authoritative for custody, investigation, consumption, sleep and
game admission. Scene contract 3 / protocol 9 adds a typed action subject and a
separate furniture posture clock. A held item is attached after the VRM update;
contact correction is visual and emits no gameplay events. Consumed items may
remain as an unpickable presentation mesh until their animation finishes.

Manual and automatic sleep route to the bed, including low-energy navigation.
Games start after arrival, dialogue and seating; the seated posture remains
through results and exits when the game closes. Transient entry/exit states are
not persisted. An existing sleep episode restores directly on the bed.

## Private source preparation

Owned source packs and all generated binary models/animations stay outside Git.
`tools/prepare_cozy_home_assets.py` runs with Blender and prepares a closed home
manifest: furniture, 14 item definitions (12 World items and two game props),
three book states, source hashes and runtime file hashes. Missing food models
are local geometry. Each item declares its local grip and held orientation.

`scripts/build_room_action_library.py` uses NumPy only in offline tooling:

```powershell
python scripts/build_room_action_library.py --source <owned-retargeted-vrma-directory> --timelines aiko_pet/data/room_actions.json --output <private-actions-directory>
```

It derives 21 body roles, including pickup, placement, holding, inspection,
eating, drinking, sofa/bed transitions, game gestures and reading. Event
landmarks come from the Core action profiles; clips never own facial or eye
tracks. The original VRM file, body geometry and textures are retained. A narrow
runtime material override covers the pelvis/upper thighs under the skirt with
opaque black and adds a black inner skirt surface, as requested for seated and
lying poses. Face, hair, exposed legs and the rest of the outfit keep their
original materials.

Eating/drinking contact uses the actual skinned and morphed mouth position and
each item's declared `usePoint`. This is a bounded visual correction around
Core bite times, with no duplicate gameplay events. The reading attachment uses
both palms; other object custody remains in one hand. Bed entry/exit uses a
direct supported lie-down instead of the ground clip's knees-up seated pose.
Hair secondary motion is held in its authored local pose during supported body
poses and resumes through bounded steps afterwards.

Build the Web runtime, then pass both manifests to the package builder as shown
in [development](DEVELOPMENT.md). Keep existing approved idle/walk/turn inputs
and voice engine where applicable; `--scene-3d-credits` includes supplied asset
notices. Admission rejects missing roles/models, changed hashes, external GLB
resources, escaped paths, invalid grips and facial tracks. Runtime scene format
3 is distinct from the geometry descriptor's format 2.

## Verification boundaries

Core tests cover route/admission/cancellation, restoration and exactly-once
consumption. Web tests cover VRMA parsing/binding, pose layering, book states,
hand attachment, contact correction, camera framing and support visibility.
The active supporting bed/sofa is excluded from camera furniture cutaway.

Real WebGL review must use the original MToon materials and alpha, including
sofa/bed contact and item-to-mouth alignment. Workbench previews cannot validate
Aiko's clothing or face. Physical iPhone/iPad acceptance and motion softness
remain separate from automated checks. Build a separate local candidate;
starting services, replacing an installed starter and publishing are separate
operations.
