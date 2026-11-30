import * as THREE from 'three';

interface Candidate {
  object: THREE.Object3D;
  bounds: THREE.Box3;
  localBounds: THREE.Box3;
  instance?: number;
  interior?: boolean;
  owner?: THREE.Object3D;
}
interface ProjectedBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const surfaces =
  /(?:boden|parkett|bodendiele|deckenteil|decke über|treppenstufe|treppenkante|ground|terrain|landscape|water|sea\b|wave|lane\b|pad\b|(?:^|\s)(?:road|street)$)/i;
const structure =
  /innenwand|außenwand|raumtrennwand|trennwand|deckenteil|decke über|treppenstufe|treppenkante/i;

/** Display-only cutaways for large objects between the camera and an open room. */
export class HouseOcclusion {
  private candidates: Candidate[] = [];
  private hidden: Array<() => void> = [];
  private ray = new THREE.Raycaster();
  private room: THREE.Object3D;

  constructor(
    scenery: THREE.Object3D,
    furniture: Iterable<THREE.Object3D>,
    room: THREE.Object3D,
  ) {
    this.room = room;
    scenery.updateWorldMatrix(true, true);
    room.updateWorldMatrix(true, true);
    // Furniture is an assembly: hiding just one cushion/leg would leave the
    // same large obstacle in the sightline. Structural room floors/walls are
    // handled by the maisonette itself, not by this generic pass.
    const assemblies = new Set(furniture);
    for (const object of assemblies) {
      const bounds = new THREE.Box3().setFromObject(object);
      if (this.large(bounds))
        this.candidates.push({
          object,
          bounds,
          interior: true,
          localBounds: bounds.clone().applyMatrix4(object.matrixWorld.clone().invert()),
        });
    }
    const center = room.getWorldPosition(new THREE.Vector3());
    const ownerBounds = new Map<THREE.Object3D, THREE.Box3>();
    const sceneryOwner = (object: THREE.Object3D): THREE.Object3D | undefined => {
      let owner: THREE.Object3D | undefined;
      for (let node = object.parent; node && node !== scenery; node = node.parent) {
        if (!(node instanceof THREE.Group)) break;
        let bounds = ownerBounds.get(node);
        if (!bounds) {
          bounds = new THREE.Box3().setFromObject(node);
          ownerBounds.set(node, bounds);
        }
        const size = bounds.getSize(new THREE.Vector3());
        if (Math.max(size.x, size.y, size.z) > 20) break;
        if (this.large(bounds)) owner = node;
      }
      return owner;
    };
    const collect = (object: THREE.Object3D, interior = false) => {
      if (!(object instanceof THREE.Mesh) || this.surface(object)) return;
      if (interior)
        for (let node: THREE.Object3D | null = object; node; node = node.parent)
          if (assemblies.has(node) || structure.test(node.name)) return;
      const material = Array.isArray(object.material)
        ? object.material
        : [object.material];
      if (material.every((m) => m.transparent && m.opacity < 0.3)) return;
      object.geometry.computeBoundingBox();
      const local = object.geometry.boundingBox!;
      if (object instanceof THREE.InstancedMesh) {
        const matrix = new THREE.Matrix4();
        for (let instance = 0; instance < object.count; instance++) {
          object.getMatrixAt(instance, matrix);
          const bounds = local
            .clone()
            .applyMatrix4(matrix)
            .applyMatrix4(object.matrixWorld);
          if (bounds.distanceToPoint(center) <= 50 && this.large(bounds))
            this.candidates.push({
              object,
              bounds,
              instance,
              interior,
              localBounds: local.clone().applyMatrix4(matrix),
            });
        }
      } else {
        const bounds = local.clone().applyMatrix4(object.matrixWorld);
        if (bounds.distanceToPoint(center) <= 50 && this.large(bounds))
          this.candidates.push({
            object,
            bounds,
            localBounds: local.clone(),
            interior,
            owner: interior ? undefined : sceneryOwner(object),
          });
      }
    };
    scenery.traverse((object) => collect(object));
    room.traverse((object) => collect(object, true));
  }

  private large(box: THREE.Box3): boolean {
    const size = box.getSize(new THREE.Vector3());
    return size.y >= 0.35 && Math.max(size.x, size.y, size.z) >= 0.75;
  }

  private surface(object: THREE.Object3D): boolean {
    for (let node: THREE.Object3D | null = object; node; node = node.parent)
      if (
        node.userData.worldZone === 'far' ||
        surfaces.test(node.name) ||
        /terrain|valley|sea|water|wave|landscape|mountain/i.test(
          String(node.userData.assetRole ?? ''),
        )
      )
        return true;
    return false;
  }

  /** Restore before scene owners update so original hidden states stay theirs. */
  restore(): void {
    for (const restore of this.hidden) restore();
    this.hidden = [];
  }

  update(
    camera: THREE.Vector3,
    focus: THREE.Vector3,
    inside: boolean,
    view?: {
      camera: THREE.PerspectiveCamera;
      floorElevation: number;
      portrait?: boolean;
      /** The active posture owns this visible contact surface through exit. */
      supportingFurniture?: THREE.Object3D;
    },
  ): void {
    if (!inside) return;
    const house = view
      ? new THREE.Box3(
          new THREE.Vector3(-4.035, view.floorElevation + 0.02, -3.845),
          new THREE.Vector3(4.035, view.floorElevation + 2.62, 3.845),
        ).applyMatrix4(this.room.matrixWorld)
      : undefined;
    if (view) view.camera.updateMatrixWorld(true);
    const mask = house && view ? this.projectedBox(house, view.camera) : undefined;
    const portrait = view?.portrait
      ? new THREE.Box3().setFromCenterAndSize(
          focus,
          new THREE.Vector3(0.76, 0.76, 0.76),
        )
      : undefined;
    const portraitMask =
      portrait && view ? this.projectedBox(portrait, view.camera) : undefined;
    const targets = [
      focus,
      focus.clone().add(new THREE.Vector3(0, 0.28, 0)),
      focus.clone().add(new THREE.Vector3(0, -0.3, 0)),
      focus.clone().add(new THREE.Vector3(0.24, 0, 0)),
      focus.clone().add(new THREE.Vector3(-0.24, 0, 0)),
    ];
    for (const candidate of this.candidates) {
      const { object, instance } = candidate;
      // The camera may intersect the support volume while Aiko is seated or
      // lying down. Removing the whole assembly would leave her floating.
      if (candidate.interior && object === view?.supportingFurniture) continue;
      let visible = true;
      for (let node: THREE.Object3D | null = object; node; node = node.parent)
        if (!node.visible) {
          visible = false;
          break;
        }
      if (!visible) continue;
      object.updateWorldMatrix(true, true);
      if (object instanceof THREE.InstancedMesh && instance !== undefined) {
        const matrix = new THREE.Matrix4();
        object.getMatrixAt(instance, matrix);
        candidate.localBounds.copy(object.geometry.boundingBox!).applyMatrix4(matrix);
      }
      candidate.bounds.copy(candidate.localBounds).applyMatrix4(object.matrixWorld);
      const blocked =
        (!candidate.interior &&
          view &&
          house &&
          mask &&
          this.coversVolume(candidate, house, view.camera, mask)) ||
        (candidate.interior &&
          portrait &&
          portraitMask &&
          view &&
          this.coversVolume(candidate, portrait, view.camera, portraitMask)) ||
        targets.some((target) => {
          const delta = target.clone().sub(camera),
            distance = delta.length();
          this.ray.set(camera, delta.normalize());
          this.ray.far = Math.max(0, distance - 0.2);
          const hit = this.ray.ray.intersectBox(candidate.bounds, new THREE.Vector3());
          if (!hit || hit.distanceTo(camera) >= this.ray.far) return false;
          if (instance !== undefined) return true;
          const meshes: THREE.Object3D[] = [];
          object.traverseVisible((node) => {
            if (node instanceof THREE.Mesh) meshes.push(node);
          });
          return this.ray.intersectObjects(meshes, false).length > 0;
        });
      if (!blocked) continue;
      if (object instanceof THREE.InstancedMesh && instance !== undefined) {
        const matrix = new THREE.Matrix4();
        object.getMatrixAt(instance, matrix);
        object.setMatrixAt(instance, new THREE.Matrix4().makeScale(0, 0, 0));
        object.instanceMatrix.needsUpdate = true;
        this.hidden.push(() => {
          object.setMatrixAt(instance, matrix);
          object.instanceMatrix.needsUpdate = true;
        });
      } else {
        const parts: THREE.Mesh[] = [];
        (candidate.owner ?? object).traverseVisible((node) => {
          if (node instanceof THREE.Mesh) parts.push(node);
        });
        for (const part of parts) {
          const box = new THREE.Box3().setFromObject(part);
          const size = box.getSize(new THREE.Vector3());
          // The imported coffee table also owns its rug. A flat ground-level
          // surface remains, even when the furniture above it cuts away.
          const floor =
            size.y <= 0.12 &&
            box.min.y <= candidate.bounds.min.y + 0.1 &&
            Math.max(size.x, size.z) >= 0.75;
          if (this.surface(part) || floor) continue;
          part.visible = false;
          this.hidden.push(() => {
            part.visible = true;
          });
        }
      }
    }
  }

  private projectedBox(box: THREE.Box3, eye: THREE.PerspectiveCamera): ProjectedBox {
    const points: THREE.Vector3[] = [];
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z])
          points.push(new THREE.Vector3(x, y, z).project(eye));
    return {
      left: Math.min(...points.map((p) => p.x)),
      right: Math.max(...points.map((p) => p.x)),
      top: Math.max(...points.map((p) => p.y)),
      bottom: Math.min(...points.map((p) => p.y)),
    };
  }

  /** Exterior props must clear the whole open interior, not only Aiko's face. */
  private coversVolume(
    candidate: Candidate,
    house: THREE.Box3,
    eye: THREE.PerspectiveCamera,
    a: ProjectedBox,
  ): boolean {
    const b = this.projectedBox(candidate.bounds, eye);
    const left = Math.max(-1, a.left, b.left),
      right = Math.min(1, a.right, b.right),
      bottom = Math.max(-1, a.bottom, b.bottom),
      top = Math.min(1, a.top, b.top);
    if (left > right || bottom > top) return false;
    for (const x of [
      (left + right) / 2,
      left + (right - left) * 0.15,
      right - (right - left) * 0.15,
    ])
      for (const y of [
        (bottom + top) / 2,
        bottom + (top - bottom) * 0.15,
        top - (top - bottom) * 0.15,
      ]) {
        this.ray.setFromCamera(new THREE.Vector2(x, y), eye);
        const entry = this.ray.ray.intersectBox(house, new THREE.Vector3());
        const hit = this.ray.ray.intersectBox(candidate.bounds, new THREE.Vector3());
        if (
          !entry ||
          !hit ||
          hit.distanceTo(this.ray.ray.origin) >=
            entry.distanceTo(this.ray.ray.origin) - 0.03
        )
          continue;
        // Clear the exterior object as a whole, including open/merged pieces
        // such as roofs and pole crossarms, rather than leaving fragments.
        return true;
      }
    return false;
  }
}
