import * as THREE from 'three';

const skirtName = 'N00_001_03_Bottoms_01_CLOTH';

/** A pose-space corrective of the owned skirt primitive, never the shared body
 * buffer. The original UVs, weights and source asset remain untouched. */
export class SkirtPoseCorrective {
  private mesh?: THREE.SkinnedMesh;
  private position?: THREE.BufferAttribute;
  private normal?: THREE.BufferAttribute;
  private original?: Float32Array;
  private originalNormals?: Float32Array;
  private vertices: { id: number; local: THREE.Vector3 }[] = [];
  private bounds: THREE.Vector3[] = [];
  private top = 0;
  private changed = false;
  private hips: THREE.Object3D;

  constructor(root: THREE.Object3D, hips: THREE.Object3D) {
    this.hips = hips;
    root.updateMatrixWorld(true);
    root.traverse(object => {
      if (!(object instanceof THREE.SkinnedMesh) || object.userData.aikoModestyLiner) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      if (materials.some(m => m.name === skirtName)) this.mesh = object;
    });
    const mesh = this.mesh;
    if (!mesh?.geometry.index) return;
    const geometry = mesh.geometry.clone();
    mesh.geometry = geometry;
    this.position = geometry.getAttribute('position') as THREE.BufferAttribute;
    this.normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
    this.original = new Float32Array(this.position.array);
    this.originalNormals = new Float32Array(this.normal.array);
    const inverse = hips.matrixWorld.clone().invert();
    for (const id of new Set(Array.from(geometry.index!.array))) {
      const local = new THREE.Vector3().fromBufferAttribute(this.position, id)
        .applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
      this.vertices.push({ id, local });
      this.bounds.push(new THREE.Vector3());
      this.top = Math.max(this.top, local.y);
    }
    // The exclusive BackSide liner uses exactly the same corrected positions
    // and normals. Its independent groups/materials stay intact.
    root.traverse(object => {
      if (object instanceof THREE.SkinnedMesh && object.userData.aikoModestyLiner) {
        object.geometry.setAttribute('position', this.position!);
        object.geometry.setAttribute('normal', this.normal!);
      }
    });
  }

  update(weight: number): void {
    const mesh = this.mesh, position = this.position;
    if (!mesh || !position || !this.original || !this.originalNormals) return;
    if (!this.changed && weight < 1e-6) return;
    position.array.set(this.original);
    this.normal!.array.set(this.originalNormals);
    this.changed = weight >= 1e-6;
    // updateWorldMatrix alone bypasses SkinnedMesh's attached-bind inverse
    // refresh. The room places the avatar below translated/rotated parents.
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update();
    if (this.changed) {
      const skinIndex = mesh.geometry.getAttribute('skinIndex');
      const skinWeight = mesh.geometry.getAttribute('skinWeight');
      const bone = new THREE.Matrix4(), skin = new THREE.Matrix4();
      const desired = new THREE.Vector3(), posed = new THREE.Vector3();
      const inverseMesh = mesh.matrixWorld.clone().invert();
      for (const { id, local } of this.vertices) {
        // A continuous bend of the original pleated cone. The waist remains
        // at its authored height; the front length unfolds over the lap,
        // while the sides and back hang around the seated pelvis.
        const front = THREE.MathUtils.smoothstep(local.z, -.095, .075);
        const length = Math.max(0, this.top - local.y);
        const t = THREE.MathUtils.clamp(length / .296, 0, 1);
        const lap = this.top - .12 * THREE.MathUtils.smoothstep(t, 0, .5) - .012 * t;
        desired.set(local.x, THREE.MathUtils.lerp(local.y, lap, front),
          local.z + length * .86 * front);
        // Round the lap over both thighs, including the bridge between them.
        // This smooth envelope avoids independent per-triangle collision spikes.
        const width = Math.min(1, Math.abs(local.x) / .205);
        desired.y += .014 * Math.sin(Math.PI * width) * front;
        desired.applyMatrix4(this.hips.matrixWorld).applyMatrix4(inverseMesh);
        skin.elements.fill(0);
        for (let j = 0; j < 4; j++) {
          const w = skinWeight.getComponent(id, j);
          if (!w) continue;
          bone.fromArray(mesh.skeleton.boneMatrices, skinIndex.getComponent(id, j) * 16);
          for (let k = 0; k < 16; k++) skin.elements[k] = skin.elements[k]! + bone.elements[k]! * w;
        }
        skin.premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix);
        posed.fromArray(this.original, id * 3).applyMatrix4(skin);
        // Interpolate in posed space, then invert the actual weighted skin
        // matrix, including torso weights at the waistband.
        desired.lerpVectors(posed, desired, weight);
        const offset = desired.clone().sub(posed);
        if (offset.length() > .34) desired.copy(posed).add(offset.setLength(.34));
        if (Math.abs(skin.determinant()) > 1e-8) {
          desired.applyMatrix4(skin.invert());
          position.setXYZ(id, desired.x, desired.y, desired.z);
        }
      }
      mesh.geometry.computeVertexNormals();
    }
    position.needsUpdate = true;
    this.normal!.needsUpdate = true;
    // Dynamic skin bounds must not keep the standing skirt's culling box.
    // The primitive inherits the entire shared Body POSITION accessor. Bound
    // only the 723 indexed skirt vertices, rather than skinning that full body
    // twice on every frame merely to refresh culling bounds.
    for (const [i, vertex] of this.vertices.entries()) mesh.getVertexPosition(vertex.id, this.bounds[i]!);
    mesh.boundingBox = (mesh.boundingBox ?? new THREE.Box3()).setFromPoints(this.bounds);
    mesh.boundingSphere = (mesh.boundingSphere ?? new THREE.Sphere()).setFromPoints(this.bounds);
  }
}
