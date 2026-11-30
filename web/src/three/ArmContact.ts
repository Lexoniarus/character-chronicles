import * as THREE from 'three';

export interface ArmContactOptions {
  /** Default true. Set false only for a deliberately authored World constraint. */
  preserveWristLocal?: boolean;
}

/** A bounded two-joint correction of an authored pose, not a gameplay action. */
export function reachArm(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  hand: THREE.Object3D,
  target: THREE.Vector3,
  weight: number,
  options: ArmContactOptions = {},
): void {
  weight = THREE.MathUtils.clamp(weight, 0, 1);
  if (!weight) return;
  upper.updateWorldMatrix(true, true);
  const a = upper.getWorldPosition(new THREE.Vector3());
  const b = lower.getWorldPosition(new THREE.Vector3());
  const c = hand.getWorldPosition(new THREE.Vector3());
  const l1 = a.distanceTo(b),
    l2 = b.distanceTo(c);
  if (Math.min(l1, l2) < 1e-5 || !target.toArray().every(Number.isFinite)) return;
  const desired = target.clone().sub(a);
  const distance = THREE.MathUtils.clamp(
    desired.length(),
    Math.abs(l1 - l2) + 1e-5,
    l1 + l2 - 1e-5,
  );
  if (desired.lengthSq() < 1e-10) return;
  desired.normalize();
  const bend = b
    .clone()
    .sub(a)
    .addScaledVector(desired, -b.clone().sub(a).dot(desired));
  if (bend.lengthSq() < 1e-8) {
    bend.set(0, -1, 0).addScaledVector(desired, desired.y);
    if (bend.lengthSq() < 1e-8) bend.set(1, 0, 0).addScaledVector(desired, -desired.x);
  }
  bend.normalize();
  const cosine = THREE.MathUtils.clamp(
    (l1 * l1 + distance * distance - l2 * l2) / (2 * l1 * distance),
    -1,
    1,
  );
  const elbow = a
    .clone()
    .addScaledVector(desired, l1 * cosine)
    .addScaledVector(bend, l1 * Math.sqrt(1 - cosine * cosine));
  const handRotation = hand.getWorldQuaternion(new THREE.Quaternion());
  const localRotation = hand.quaternion.clone();
  rotateToward(upper, b.clone().sub(a), elbow.clone().sub(a), weight);
  upper.updateWorldMatrix(true, true);
  const nextElbow = lower.getWorldPosition(new THREE.Vector3());
  const nextHand = hand.getWorldPosition(new THREE.Vector3());
  rotateToward(
    lower,
    nextHand.sub(nextElbow),
    a.clone().addScaledVector(desired, distance).sub(nextElbow),
    weight,
  );
  lower.updateWorldMatrix(true, true);
  if (options.preserveWristLocal !== false) hand.quaternion.copy(localRotation);
  else {
    const parentRotation =
      hand.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
    hand.quaternion.copy(parentRotation.invert().multiply(handRotation));
  }
}

function rotateToward(
  bone: THREE.Object3D,
  before: THREE.Vector3,
  after: THREE.Vector3,
  weight: number,
): void {
  const fullDelta = new THREE.Quaternion().setFromUnitVectors(
    before.normalize(),
    after.normalize(),
  );
  const delta = new THREE.Quaternion().slerp(fullDelta, weight);
  const rotation = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(delta);
  const parent =
    bone.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
  bone.quaternion.copy(parent.invert().multiply(rotation));
}
