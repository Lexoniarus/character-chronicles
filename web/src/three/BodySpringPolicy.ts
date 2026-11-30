import type { VRMSpringBoneManager } from '@pixiv/three-vrm';

/** Development baseline: body/outfit follow the rig without secondary motion. */
export function disableBodySprings(manager?: VRMSpringBoneManager): number {
  if (!manager) return 0;
  let removed = 0;
  for (const joint of [...manager.joints]) {
    if (!/^J_Sec_[LR]_(?:Bust\d|(?:Coat)?Skirt)/.test(joint.bone.name)) continue;
    joint.reset();
    manager.deleteJoint(joint);
    removed++;
  }
  return removed;
}
