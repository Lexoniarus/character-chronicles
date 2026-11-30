# Known presentation issues

## Original skirt pose

On 2026-11-30 the owner deferred further cloth correction after rejecting the seated appearance. Automatic OutfitPoseController and SkirtPoseCorrective deformation is disconnected from the avatar runtime. The original rig and skirt skinning remain in use, including known seated skirt artifacts. The existing black material-only coverage remains; it does not move body or clothing geometry. Garment experiments and their evidence are retained outside the active runtime for a later review.

## Bed pillow contact

During bed sleep, the head can intersect a pillow. This was reported separately from the seated-skirt defect on 2026-11-30. Pillow/head support requires a separate placement/contact review.

## Developer controls on narrow viewports

The developer-only button can overlap the settings heading at 390px. Ordinary settings remain usable.

## V1 hand polish

Book finger support retains V1 limitations. Existing geometry tests do not establish visual acceptance of all animations.
