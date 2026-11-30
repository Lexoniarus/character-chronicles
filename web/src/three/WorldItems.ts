import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { RoomSnapshot } from '../bridge/RoomClient.ts';
import type { AssetManifest, SceneItemModelAsset } from '../room/RoomAssets.ts';
import type { RoomPoint } from '../room/RoomLayout.ts';
import { actionRole } from './ActionPresentation.ts';

export interface HandPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}
type ModelLoader = (url: string) => Promise<THREE.Group>;
interface Location {
  point: RoomPoint;
  height: number;
  held: boolean;
  state: string;
  definition: string;
  modelPath: string;
  cosmetic: boolean;
  grip: THREE.Vector3;
  gripRotation: THREE.Quaternion;
  gripHand: 'right' | 'left' | 'both';
  usePoint?: THREE.Vector3;
}

/** Mesh presentation only. World stock, custody and consumption remain in Core. */
export class WorldItems {
  private items = new Map<string, THREE.Group>();
  private sources = new Map<string, Promise<THREE.Group>>();
  private snapshot?: RoomSnapshot;
  private locations = new Map<string, Location>();
  private disposed = false;
  private visibleAt: (point: RoomPoint, held: boolean) => boolean = () => true;
  private load: ModelLoader;
  private contactKey = '';
  private contact?: THREE.Vector3;
  private room: THREE.Object3D;
  private assets: AssetManifest;
  private root: string;
  private position: (p: RoomPoint, height?: number) => THREE.Vector3;
  private objectDepth: (id: string) => number;
  private dragState: () => { instance?: string; active: boolean };
  private handPose: (side?: 'right' | 'left') => HandPose | undefined;
  constructor(
    room: THREE.Object3D,
    assets: AssetManifest,
    root: string,
    position: (p: RoomPoint, height?: number) => THREE.Vector3,
    objectDepth: (id: string) => number,
    dragState: () => { instance?: string; active: boolean },
    handPose: (side?: 'right' | 'left') => HandPose | undefined = () => undefined,
    load?: ModelLoader,
  ) {
    this.room = room;
    this.assets = assets;
    this.root = root;
    this.position = position;
    this.objectDepth = objectDepth;
    this.dragState = dragState;
    this.handPose = handPose;
    this.load = load ?? (async (url) => (await new GLTFLoader().loadAsync(url)).scene);
  }
  private source(
    definition: string,
    visualState?: string | null,
  ): {
    asset: SceneItemModelAsset;
    source: Promise<THREE.Group>;
    modelPath: string;
  } {
    const asset = this.assets.scene3d.items?.[definition];
    if (!asset) throw new Error('Missing 3D item model: ' + definition);
    const modelPath = (visualState && asset.states?.[visualState]) || asset.model;
    const url = new URL(modelPath, this.root).href;
    let source = this.sources.get(url);
    if (!source) {
      source = this.load(url).then((group) => {
        group.traverse((object) => {
          if (object instanceof THREE.Mesh)
            object.castShadow = object.receiveShadow = true;
        });
        return group;
      });
      this.sources.set(url, source);
    }
    return { asset, source, modelPath };
  }
  async update(snapshot: RoomSnapshot): Promise<void> {
    if (this.disposed) return;
    this.snapshot = snapshot;
    const retained = new Set<string>();
    const displayItems = snapshot.objects.map((item) => ({ ...item, cosmetic: false }));
    const subject = snapshot.scene.action.subject;
    const consumedSubject =
      subject &&
      ['eat', 'drink'].includes(subject.use) &&
      snapshot.scene.action.name === 'eat';
    if (consumedSubject && !displayItems.some((item) => item.state === 'pet_held')) {
      // A retained visual is not resurrected stock and never has a hit-test ID.
      displayItems.push({
        instance_id: '__consumption_visual',
        definition_id: subject.definition_id,
        revision: 0,
        state: 'pet_held',
        position: null,
        cosmetic: true,
      });
    } else if (
      snapshot.held_item &&
      !displayItems.some((item) => item.state === 'pet_held')
    ) {
      displayItems.push({
        instance_id: '__game_prop',
        definition_id: snapshot.held_item,
        revision: 0,
        state: 'pet_held',
        position: null,
        cosmetic: true,
      });
    }
    for (const item of displayItems) {
      const held = item.state === 'pet_held';
      if (['consumed', 'removed'].includes(item.state) || (!item.position && !held))
        continue;
      retained.add(item.instance_id);
      const visualState =
        held && subject?.instance_id === item.instance_id
          ? subject.visual_state
          : undefined;
      const { asset, source, modelPath } = this.source(item.definition_id, visualState);
      const role = actionRole(snapshot.scene.action);
      const actionGrip = held && role ? asset.actionGrips?.[role] : undefined;
      let model = this.items.get(item.instance_id);
      if (model && this.locations.get(item.instance_id)?.modelPath !== modelPath) {
        model.removeFromParent();
        this.items.delete(item.instance_id);
        model = undefined;
      }
      if (!model) {
        const original = await source;
        if (this.snapshot !== snapshot || this.disposed) return;
        model = new THREE.Group();
        model.name = 'World item: ' + item.definition_id;
        const geometry = original.clone(true);
        model.add(geometry);
        model.traverse((object) => {
          delete object.userData.instance;
          if (!item.cosmetic) object.userData.instance = item.instance_id;
          object.userData.cosmetic = item.cosmetic;
        });
        this.items.set(item.instance_id, model);
        this.room.add(model);
      }
      const objectPosition = item.position ?? { x: snapshot.room.pet.x, height: 0 };
      const point = held
        ? snapshot.room.pet
        : { x: objectPosition.x, depth: this.objectDepth(item.instance_id) };
      this.locations.set(item.instance_id, {
        point,
        height: objectPosition.height,
        held,
        state: item.state,
        definition: item.definition_id,
        modelPath,
        cosmetic: item.cosmetic,
        grip: new THREE.Vector3(...(actionGrip?.grip ?? asset.grip ?? [0, 0, 0])),
        gripRotation: new THREE.Quaternion(
          ...(actionGrip?.gripRotation ?? asset.gripRotation ?? [0, 0, 0, 1]),
        ).normalize(),
        gripHand: actionGrip?.hand ?? 'right',
        usePoint: asset.usePoint ? new THREE.Vector3(...asset.usePoint) : undefined,
      });
    }
    for (const [id, model] of this.items)
      if (!retained.has(id)) {
        model.removeFromParent();
        this.items.delete(id);
        this.locations.delete(id);
      }
    this.refreshTransforms();
    this.refreshVisibility();
  }
  /** Called after the body and VRM update, every rendered frame. */
  refreshTransforms(): void {
    this.room.updateWorldMatrix(true, false);
    const inverseRoom = this.room.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const [id, model] of this.items) {
      const location = this.locations.get(id);
      if (!location) continue;
      const hand = location.held ? this.presentationHand(location) : undefined;
      if (location.held && hand) {
        model.quaternion
          .copy(inverseRoom)
          .multiply(hand.quaternion)
          .multiply(location.gripRotation);
        model.position.copy(this.room.worldToLocal(hand.position.clone()));
        model.position.sub(location.grip.clone().applyQuaternion(model.quaternion));
      } else {
        model.quaternion.identity();
        model.position.copy(this.position(location.point, location.height));
      }
      model.updateMatrixWorld(true);
    }
  }
  private presentationHand(location: Location): HandPose | undefined {
    const hand = this.handPose(location.gripHand === 'left' ? 'left' : 'right');
    if (!hand || location.gripHand !== 'both') return hand;
    const left = this.handPose('left');
    if (!left) return;
    return {
      position: hand.position.clone().add(left.position).multiplyScalar(0.5),
      quaternion: hand.quaternion.clone(),
    };
  }
  private consumedLocation(): { model: THREE.Group; location: Location } | undefined {
    const subject = this.snapshot?.scene.action.subject;
    if (!subject || !['eat', 'drink'].includes(subject.use)) return;
    const id =
      subject.instance_id && this.locations.has(subject.instance_id)
        ? subject.instance_id
        : '__consumption_visual';
    const model = this.items.get(id),
      location = this.locations.get(id);
    return model && location?.held && location.usePoint
      ? { model, location }
      : undefined;
  }
  mouthContactTarget(mouth: THREE.Vector3, hand: HandPose): THREE.Vector3 | undefined {
    const display = this.consumedLocation();
    if (!display) return;
    const { location } = display;
    const rotation = hand.quaternion.clone().multiply(location.gripRotation);
    return mouth
      .clone()
      .sub(location.usePoint!.clone().sub(location.grip).applyQuaternion(rotation));
  }
  usePosition(): THREE.Vector3 | undefined {
    const display = this.consumedLocation();
    return display
      ? display.model.localToWorld(display.location.usePoint!.clone())
      : undefined;
  }
  getObject(instance: string): THREE.Object3D | undefined {
    return this.items.get(instance);
  }
  contactTarget(): THREE.Vector3 | undefined {
    const action = this.snapshot?.scene.action;
    const subject = action?.subject;
    if (!action || !subject || !['pick_up', 'put_down'].includes(action.name)) {
      this.contactKey = '';
      this.contact = undefined;
      return;
    }
    const key = `${action.id}:${action.name}`;
    if (key !== this.contactKey) {
      this.contactKey = key;
      this.contact = undefined;
    }
    const location = subject.instance_id
      ? this.locations.get(subject.instance_id)
      : undefined;
    const object = subject.instance_id
      ? this.items.get(subject.instance_id)
      : undefined;
    if (action.name === 'pick_up' && object && location?.state === 'resting')
      this.contact = object.localToWorld(location.grip.clone());
    if (!this.contact && subject.position) {
      const grip = this.assets.scene3d.items?.[subject.definition_id]?.grip ?? [
        0, 0, 0,
      ];
      this.contact = this.room.localToWorld(
        new THREE.Vector3(
          subject.position.x,
          subject.position.elevation,
          subject.position.z,
        ).add(new THREE.Vector3(...grip)),
      );
    }
    return this.contact?.clone();
  }
  setFloorFilter(filter: (point: RoomPoint, held: boolean) => boolean): void {
    this.visibleAt = filter;
    this.refreshVisibility();
  }
  refreshVisibility(): void {
    const drag = this.dragState();
    for (const [id, model] of this.items) {
      const location = this.locations.get(id);
      model.visible =
        !!location &&
        this.visibleAt(location.point, location.held) &&
        id !== drag.instance &&
        !(drag.active && location.state === 'user_held');
    }
  }
  private disposeSource(source: THREE.Group): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    source.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material]) {
        materials.add(material);
        for (const value of Object.values(material))
          if (value instanceof THREE.Texture) textures.add(value);
      }
    });
    for (const texture of textures) texture.dispose();
    for (const material of materials) material.dispose();
    for (const geometry of geometries) geometry.dispose();
  }
  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const item of this.items.values()) item.removeFromParent();
    this.items.clear();
    this.locations.clear();
    for (const source of this.sources.values())
      void source.then((group) => this.disposeSource(group)).catch(() => {});
    this.sources.clear();
  }
}
