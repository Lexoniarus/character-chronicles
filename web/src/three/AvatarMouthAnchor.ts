import * as THREE from 'three';

/** Read the existing lip geometry; no new expressions or facial writes. */
export class AvatarMouthAnchor {
  private vertices: Array<{ mesh: THREE.SkinnedMesh; index: number; weight: number }> =
    [];
  private total = 0;
  private meshes = new Set<THREE.SkinnedMesh>();

  constructor(root: THREE.Object3D) {
    root.traverse((mesh) => {
      if (!(mesh instanceof THREE.SkinnedMesh)) return;
      const index = mesh.morphTargetDictionary?.Fcl_MTH_O;
      const base = mesh.geometry.attributes.position;
      const mouth =
        index === undefined
          ? undefined
          : mesh.geometry.morphAttributes.position?.[index];
      if (!base || !mouth) return;
      for (let i = 0; i < base.count; i++) {
        const delta = new THREE.Vector3().fromBufferAttribute(mouth, i);
        if (!mesh.geometry.morphTargetsRelative)
          delta.sub(new THREE.Vector3().fromBufferAttribute(base, i));
        const weight = delta.lengthSq();
        if (weight < 1e-6) continue;
        this.vertices.push({ mesh, index: i, weight });
        this.meshes.add(mesh);
        this.total += weight;
      }
    });
  }

  /** Includes the current skeletal pose and current speech/emotion morph weights. */
  position(): THREE.Vector3 | undefined {
    if (!this.total) return;
    // Object3D.updateWorldMatrix does not run SkinnedMesh's binding override.
    // Match the renderer's current inverse bind before reading posed vertices,
    // including after moving/rotating the actor's enclosing room/World frame.
    for (const mesh of this.meshes) mesh.updateMatrixWorld(true);
    const result = new THREE.Vector3(),
      point = new THREE.Vector3();
    for (const { mesh, index, weight } of this.vertices) {
      mesh.getVertexPosition(index, point).applyMatrix4(mesh.matrixWorld);
      result.addScaledVector(point, weight);
    }
    return result.divideScalar(this.total);
  }
}
