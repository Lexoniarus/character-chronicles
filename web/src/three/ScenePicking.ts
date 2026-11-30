import * as THREE from 'three';

/** Match the visible scene: hidden walls do not pick; opaque walls occlude. */
export function visibleSceneHit(
  scene: THREE.Object3D,
  ray: THREE.Raycaster,
): THREE.Intersection | undefined {
  const targets: THREE.Object3D[] = [];
  scene.traverseVisible((object) => {
    if (object instanceof THREE.Mesh || object instanceof THREE.Sprite)
      targets.push(object);
  });
  return ray.intersectObjects(targets, false)[0];
}

export function belongsTo(object: THREE.Object3D, owner: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = object; node; node = node.parent)
    if (node === owner) return true;
  return false;
}
