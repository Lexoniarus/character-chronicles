import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MAISONETTE_PLAN as plan } from './maisonette/MaisonettePlan.ts';
import { maisonetteDescriptor } from './maisonette/LayoutGeometry.ts';
import { FurnitureModels } from './maisonette/FurnitureModels.ts';
import { DollhouseView } from './maisonette/DollhouseView.ts';
import {
  buildExteriorWalls,
  buildFloorStructure,
  buildPartition,
  buildStair,
} from './maisonette/MaisonetteStructure.ts';

/** Owns scene resources and view state only; all geometry comes from the plan. */
class MaisonetteRoom {
  readonly root = new THREE.Group();
  readonly floorAreas = maisonetteDescriptor().floors;
  readonly area = this.floorAreas[0]!;
  readonly editableFurniture = new Map<string, THREE.Object3D>();
  private ground = new THREE.Group();
  private upper = new THREE.Group();
  private partitions = plan.walls.map(buildPartition);
  private exterior: ReturnType<typeof buildExteriorWalls>[];
  private dollhouse = new DollhouseView();
  private selectedFloor = 0;
  private wallMode: 'auto' | 'full' | 'hidden' = 'auto';
  private models?: FurnitureModels;
  private clock?: THREE.Object3D;
  private disposed = false;

  constructor() {
    this.root.name = 'Aiko · Maisonette';
    this.ground.name = 'Aiko · Erdgeschoss · Wohnen und Küche';
    this.upper.name = 'Aiko · Obergeschoss · Schlafen und Arbeiten';
    this.root.add(this.ground, this.upper);
    buildFloorStructure(this.ground, this.upper);
    for (const p of this.partitions)
      (p.floor === 0 ? this.ground : this.upper).add(p.group);
    this.exterior = [
      buildExteriorWalls(this.ground, 0),
      buildExteriorWalls(this.upper, 1),
    ];
    const stairs = new THREE.Group();
    stairs.name = 'Aiko · Treppe zwischen den Etagen';
    buildStair(stairs);
    this.root.add(stairs);
    this.upper.visible = false;
  }

  async loadFurniture(url: string): Promise<void> {
    const gltf = await new GLTFLoader().loadAsync(url);
    if (this.disposed) {
      new FurnitureModels(gltf.scene).dispose();
      return;
    }
    this.installFurniture(gltf.scene);
  }

  /** Separate installation seam also permits geometry tests without network I/O. */
  installFurniture(source: THREE.Object3D): void {
    const models = new FurnitureModels(source);
    if (this.disposed) {
      models.dispose();
      return;
    }
    let staged: (readonly [(typeof plan.furniture)[number], THREE.Group])[];
    let clock: THREE.Group;
    try {
      staged = plan.furniture.map((item) => [item, models.create(item)] as const);
      clock = models.clock();
    } catch (error) {
      models.dispose();
      throw error;
    }
    for (const previous of this.editableFurniture.values()) previous.removeFromParent();
    this.clock?.removeFromParent();
    this.models?.dispose();
    this.models = models;
    this.editableFurniture.clear();
    for (const [item, model] of staged) {
      model.position.set(item.x, item.floor * plan.floorRise, item.z);
      (item.floor === 0 ? this.ground : this.upper).add(model);
      this.editableFurniture.set(item.id, model);
    }
    clock.rotation.y = Math.PI / 2;
    clock.position.set(-1.375, 1.64, -1.6);
    this.partitions.find((p) => p.id === 'U-stair-office')!.full.add(clock);
    this.clock = clock;
  }

  dispose(): void {
    this.disposed = true;
    for (const model of this.editableFurniture.values()) model.removeFromParent();
    this.clock?.removeFromParent();
    this.models?.dispose();
    this.models = undefined;
    this.editableFurniture.clear();
  }

  floorView(): number {
    return this.selectedFloor;
  }
  setFloorView(floor: number): void {
    if (floor !== 0 && floor !== 1) throw new RangeError('Unknown floor');
    this.selectedFloor = floor;
    this.upper.visible = this.root.userData.exteriorView === true || floor === 1;
  }
  setExteriorView(enabled: boolean): void {
    this.root.userData.exteriorView = enabled;
    this.upper.visible = enabled || this.selectedFloor === 1;
  }
  setInteriorWallMode(mode: 'auto' | 'full' | 'hidden'): void {
    this.wallMode = mode;
  }
  furniturePose(id: string) {
    const furniture = this.editableFurniture.get(id);
    if (!furniture) throw new RangeError('Unknown furniture');
    return {
      x: furniture.position.x,
      z: furniture.position.z,
      rotation: furniture.rotation.y,
    };
  }
  updateCameraWalls(
    camera: THREE.Vector3,
    _distance: number,
    focus?: THREE.Vector3,
  ): void {
    const outside = this.root.userData.exteriorView === true;
    const target =
      focus ?? new THREE.Vector3(0, this.selectedFloor * plan.floorRise + 0.8, 0);
    this.upper.visible = outside || this.selectedFloor === 1;
    this.dollhouse.update(camera.x - target.x, camera.z - target.z);
    for (const p of this.partitions) {
      const cut =
        !outside && p.floor === this.selectedFloor && this.wallMode !== 'full';
      p.full.visible = !cut;
      p.low.visible = cut && this.wallMode === 'auto';
      p.marker.visible = cut && this.wallMode === 'hidden';
    }
    for (let floor = 0; floor < 2; floor++)
      for (const [side, holder] of this.exterior[floor]!) {
        const lowerKept = this.selectedFloor === 1 && floor === 0;
        const cut =
          !outside &&
          !lowerKept &&
          this.wallMode !== 'full' &&
          this.dollhouse.lowered(side as 'front' | 'back' | 'east' | 'west');
        holder.full.visible = !cut;
        holder.low.visible = cut;
      }
    this.editableFurniture.get('bath_sink')?.traverse((object) => {
      if (object.userData.wallAttachment === 'east')
        object.visible = this.exterior[1]!.get('east')!.full.visible;
    });
  }
}

export function buildMaisonetteRoom() {
  return new MaisonetteRoom();
}
