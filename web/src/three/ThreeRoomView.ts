import './three.css';
import './games3d.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { RoomSnapshot } from '../bridge/RoomClient';
import type { AssetManifest, DragPlacement } from '../room/RoomAssets';
import type {
  RoomRenderer,
  RoomCameraPort,
  ObjectPointer,
  TableScene,
} from '../room/RoomRenderer';
import type { RoomPoint } from '../room/RoomLayout';
import type { PetScreenBounds } from '../room/RoomAssets';
import type { TableGameFrame } from '../games/ConnectFourGeometry';
import { buildMaisonetteRoom } from './MaisonetteRoom';
import { MAISONETTE_PLAN } from './maisonette/MaisonettePlan';
import { stairPoint } from './maisonette/StairProjection';
import { visibleOnFloor } from './maisonette/DollhouseView';
import { buildWorld } from './vendor/v37/vendor/sakura-crossing/world/index.js';
import {
  placeAikoRoom,
  aikoSakuraResidence,
  setAikoApartmentView,
} from './vendor/v37/sakuraWorldAdapter.js';
import { AikoAvatar } from './AikoAvatar';
import { loadAvatarModel } from './AvatarModel';
import type { AvatarFacingTarget } from './AvatarMotionController';
import { legacyActorMetrics } from './ActorMetrics';
import { Pipeline } from './vendor/v37/vendor/sakura/post.js';
import { cameraNearForDistance } from './vendor/v37/zoomDepth.js';
import { visibleSceneHit, belongsTo } from './ScenePicking';
import { tableOverlayFrame } from './TableFraming';
import { sceneItemSize } from './ItemPresentation';
import { GameCamera } from './GameCamera';
import type { CameraPose } from './CameraJourney';
import { HouseOcclusion } from './HouseOcclusion';
import { HousePresentationPolicy } from './HousePresentationPolicy';
import { ConnectFourLayer } from './ConnectFourLayer';
import { WorldItems } from './WorldItems';
import type { SpeechPresentation } from '../room/SpeechPresentation';

/** Renderer only: no routines, pathfinding, rewards or Python tick scheduling. */
export class ThreeRoomView implements RoomRenderer {
  readonly camera: RoomCameraPort;
  draggingInstance?: string;
  dragging = false;
  onObjectDown: RoomRenderer['onObjectDown'] = () => {};
  onPetTap = () => {};
  onCameraObservation = (_point: {
    x: number;
    y: number;
    z: number;
    visible: boolean;
    look_id?: number;
    look_heading?: number;
  }) => {};
  onTurnComplete = (_identity: number) => {};
  private lastObservation = 0;
  get turnsAvailable(): boolean {
    return this.avatar?.turnsAvailable ?? false;
  }
  onGameCameraReady = (_identity: number) => {};
  private focusIdentity = 0;
  private focusNotified = 0;
  private focusReady = false;
  onFridgeTap = () => {};
  onAnimationError = (_error: Error) => {};
  private renderer?: THREE.WebGLRenderer;
  private pipeline?: Pipeline;
  private scene = new THREE.Scene();
  private eye = new THREE.PerspectiveCamera(39, 1, 0.055, 930);
  private controls?: OrbitControls;
  private apartment = buildMaisonetteRoom();
  private residence?: THREE.Object3D;
  private world?: ReturnType<typeof buildWorld>;
  private houseOcclusion?: HouseOcclusion;
  private housePresentation = new HousePresentationPolicy();
  private nearby = false;
  get houseNearby(): boolean {
    return this.nearby;
  }
  private avatar?: AikoAvatar;
  private get actorMetrics() {
    return this.avatar?.metrics ?? legacyActorMetrics;
  }
  private snapshot?: RoomSnapshot;
  private get current(): THREE.Vector3 {
    return this.avatar?.position ?? new THREE.Vector3();
  }
  private itemSprites: WorldItems;
  private ray = new THREE.Raycaster();
  private events = new AbortController();
  private followers = new Set<(bounds: PetScreenBounds) => void>();
  private resize?: ResizeObserver;
  private frame = 0;
  private lastTime = 0;
  private disposed = false;
  private contextLost = false;
  private following = true;
  private pointerStart?: { x: number; y: number };
  private selectedFloor = 0;
  private blockedUntil = 0;
  private tableLayer?: TableScene;
  private status = document.createElement('p');
  private activity = 'Aiko ist da';
  private toolbar = document.createElement('nav');
  private gameCamera?: GameCamera;
  private gameId = '';
  private gameReturn?: {
    pose: CameraPose;
    following: boolean;
    floor: number;
  };

  constructor(
    private host: HTMLElement,
    readonly root: string,
    readonly assets: AssetManifest,
  ) {
    this.itemSprites = new WorldItems(
      this.apartment.root,
      assets,
      root,
      (point, height) => this.position(point, height),
      (id) => this.objectDepth(id),
      () => ({ instance: this.draggingInstance, active: this.dragging }),
      (side) => this.avatar?.handPose(side),
    );
    this.itemSprites.setFloorFilter((point, held) =>
      this.visibleAt(held ? this.current.y : this.position(point).y),
    );
    const view = this;
    this.camera = {
      get panning() {
        return false;
      },
      get following() {
        return view.following;
      },
      get sceneHeight() {
        return view.host.clientHeight;
      },
      lookAt: (point) => this.focus(point),
      followPet: () => {
        this.following = true;
        if (this.petPosition) this.focus(this.petPosition);
      },
      releaseFollow: () => {
        this.following = false;
      },
      hold: (held) => {
        if (this.controls)
          this.controls.enabled = !held && !this.gameId && !this.gameCamera?.returning;
      },
      setGame: (open, table) => {
        if (open && table) this.frameForGame('connect_four');
        if (!open) this.endGameCamera();
      },
    };
  }

  async initialize(): Promise<void> {
    if (!this.assets.scene3d)
      throw new Error('Diesem Paket fehlt die 3D-Szenenbeschreibung.');
    if (!this.assets.scene3d.furniture || !this.assets.scene3d.items)
      throw new Error('Diesem Paket fehlen die neuen 3D-Möbel oder Gegenstände.');
    await this.apartment.loadFurniture(
      new URL(this.assets.scene3d.furniture, this.root).href,
    );
    if (this.disposed) return;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.pipeline = new Pipeline(this.renderer, this.scene, this.eye, {
      pixelBudget: 1.75e6,
    });
    this.pipeline.ink.mat.uniforms.uStrength!.value = 0.84;
    this.pipeline.ink.mat.uniforms.uSens!.value = 0.0057;
    this.pipeline.grade.mat.uniforms.uSaturation!.value = 1.035;
    this.scene.background = new THREE.Color(0xd5e6ef);
    this.scene.fog = new THREE.Fog(0xe3eaf0, 270, 690);
    this.host.dataset.renderer = 'three';
    this.host.parentElement?.classList.add('three-room');
    this.renderer.domElement.style.touchAction = 'none';
    this.host.append(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight(0xe8f0ff, 0x786453, 2));
    const sun = new THREE.DirectionalLight(0xfff1d9, 2.1);
    sun.position.set(-40, 20, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -13;
    sun.shadow.camera.right = sun.shadow.camera.top = 13;
    sun.shadow.normalBias = 0.022;
    sun.shadow.bias = -0.00025;
    this.scene.add(sun);
    this.world = buildWorld(this.scene, { projection: 'flat' });
    const residence = aikoSakuraResidence(this.world.residentialHomes);
    this.residence = residence.group;
    placeAikoRoom(this.apartment.root, residence.groundY);
    this.scene.add(this.apartment.root);
    this.houseOcclusion = new HouseOcclusion(
      this.world.root,
      this.apartment.editableFurniture.values(),
      this.apartment.root,
    );
    sun.target.position.copy(this.apartment.root.position);
    this.scene.add(sun.target);
    this.controls = new OrbitControls(this.eye, this.renderer.domElement);
    this.gameCamera = new GameCamera(
      this.host,
      this.eye,
      this.controls,
      this.apartment.root,
      () => this.tableGameFrame(),
      () => this.actorMetrics,
    );
    this.controls.enableDamping = true;
    this.controls.minDistance = 1.1;
    this.controls.maxDistance = 680;
    this.controls.maxPolarAngle = 1.48;
    this.focus({ x: 400, depth: 400 });
    this.following = true;
    this.status.className = 'three-placeholder-status';
    this.status.textContent =
      '3D-Testfassung · Gehen: vorhandenes Walk · Fehlende Aktionen: Idle-Platzhalter';
    this.status.setAttribute('role', 'status');
    this.toolbar.className = 'three-view-controls';
    for (const [label, action] of [
      ['Erdgeschoss', () => this.showFloor(0)],
      ['Obergeschoss', () => this.showFloor(1)],
      ['Stadt ansehen', () => this.cityView()],
    ] as const) {
      const button = document.createElement('button');
      button.textContent = label;
      button.addEventListener('click', action, { signal: this.events.signal });
      this.toolbar.append(button);
    }
    this.host.append(this.status, this.toolbar);
    const canvas = this.renderer.domElement;
    canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        this.contextLost = true;
        this.status.textContent =
          '3D-Anzeige unterbrochen. Aikos Spielstand bleibt erhalten.';
      },
      { signal: this.events.signal },
    );
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        this.contextLost = false;
        this.status.textContent = '3D-Anzeige wiederhergestellt';
      },
      { signal: this.events.signal },
    );
    canvas.addEventListener('pointerdown', (event) => this.pick(event), {
      signal: this.events.signal,
    });
    canvas.addEventListener('pointerup', (event) => this.tap(event), {
      signal: this.events.signal,
    });
    this.resize = new ResizeObserver(() => {
      const width = Math.max(2, this.host.clientWidth),
        height = Math.max(2, this.host.clientHeight);
      this.eye.aspect = width / height;
      this.eye.updateProjectionMatrix();
      this.pipeline?.setSize(width, height);
    });
    this.resize.observe(this.host);
    const model = await loadAvatarModel(
      new URL(this.assets.scene3d.model, this.root).href,
      {
        modelFormat: this.assets.scene3d.modelFormat,
        walkStride: this.assets.scene3d.walkStride,
        animations: this.assets.scene3d.animations
          ? {
              idle: new URL(this.assets.scene3d.animations.idle, this.root).href,
              walk: new URL(this.assets.scene3d.animations.walk, this.root).href,
              turns: Object.fromEntries(
                Object.entries(this.assets.scene3d.animations.turns ?? {}).map(
                  ([name, path]) => [name, new URL(path, this.root).href],
                ),
              ),
              actions: Object.fromEntries(
                Object.entries(this.assets.scene3d.animations.actions ?? {}).map(
                  ([role, value]) => [
                    role,
                    { ...value, file: new URL(value.file, this.root).href },
                  ],
                ),
              ),
            }
          : undefined,
      },
    );
    if (this.disposed) {
      model.dispose();
      return;
    }
    this.avatar = new AikoAvatar(model);
    this.avatar.setMouthContactResolver((mouth, hand) =>
      this.itemSprites.mouthContactTarget(mouth, hand),
    );
    this.avatar.onTurnComplete = (identity) => this.onTurnComplete(identity);
    this.apartment.root.add(this.avatar.object);
    this.frame = requestAnimationFrame((time) => this.draw(time));
  }

  private position(point: RoomPoint, height = 0): THREE.Vector3 {
    const scene = this.assets.scene3d!;
    const offset = point.depth >= scene.floorOffset ? scene.floorOffset : 0;
    if (
      point.x === scene.stair.chart_x &&
      point.depth > scene.stair.chart_start &&
      point.depth < scene.stair.chart_end
    ) {
      const progress =
        (point.depth - scene.stair.chart_start) /
        (scene.stair.chart_end - scene.stair.chart_start);
      const pose = stairPoint(scene.stair, progress);
      return new THREE.Vector3(pose.x, pose.elevation + height / 100, pose.z);
    }
    return new THREE.Vector3(
      (point.x - 400) / 100,
      (offset ? scene.floorRise : 0) + height / 100,
      (point.depth - offset - 400) / 100,
    );
  }

  async update(snapshot: RoomSnapshot): Promise<void> {
    if (this.disposed) return;
    if (
      snapshot.scene?.version !== 3 ||
      snapshot.scene.layout_id !== this.assets.scene3d!.id ||
      snapshot.scene.layout_revision !== this.assets.scene3d!.revision
    )
      throw new Error('Die 3D-Szene passt nicht zum Spielstand.');
    const initial = !this.snapshot;
    this.snapshot = snapshot;
    this.focusIdentity = snapshot.game?.preparation?.id ?? 0;
    this.activity = snapshot.moving
      ? 'Aiko geht'
      : ((
          {
            sleep: 'Aiko schläft',
            eat:
              snapshot.scene.action.subject?.use === 'drink'
                ? 'Aiko trinkt'
                : 'Aiko isst',
            petting: 'Aiko wird gestreichelt',
            pick_up: 'Aiko hebt etwas auf',
            put_down: 'Aiko legt etwas ab',
            inspect_item: 'Aiko betrachtet einen Gegenstand',
          } as Record<string, string>
        )[snapshot.scene.action.name] ??
        (snapshot.speech.active ? 'Aiko spricht' : 'Aiko ist da'));
    this.avatar?.receive(snapshot);
    const posture = snapshot.scene.posture;
    if (posture)
      this.activity =
        posture.phase === 'exit'
          ? 'Aiko steht auf'
          : posture.kind === 'seat'
            ? posture.phase === 'enter'
              ? 'Aiko setzt sich'
              : 'Aiko sitzt auf dem Sofa'
            : posture.phase === 'enter'
              ? 'Aiko legt sich hin'
              : this.activity;
    this.updateStatus();
    if (initial) this.focus(snapshot.room.pet);
    await this.itemSprites.update(snapshot);
  }

  private updateStatus(): void {
    const presentation = this.avatar?.presentation ?? '';
    this.status.dataset.animation = presentation;
    this.status.textContent =
      this.activity +
      (presentation.includes('Nicht verfügbar:')
        ? ' · Diese Bewegung fehlt noch.'
        : '');
  }

  private draw(time: number): void {
    if (this.disposed) return;
    this.frame = requestAnimationFrame((next) => this.draw(next));
    const dt = Math.min(0.06, Math.max(0, (time - (this.lastTime || time)) / 1000));
    this.lastTime = time;
    if (this.contextLost) return;
    this.houseOcclusion?.restore();
    const paused = !!this.snapshot?.developer?.paused;
    this.avatar?.advanceMotion(time, dt);
    this.world?.update(paused ? 0 : dt);
    if (
      this.following &&
      this.snapshot &&
      !this.gameId &&
      !this.gameCamera?.returning
    ) {
      const world = this.apartment.root.localToWorld(
        this.current.clone().add(new THREE.Vector3(0, this.actorMetrics.focus, 0)),
      );
      const delta = world.sub(this.controls!.target);
      this.eye.position.add(delta);
      this.controls!.target.add(delta);
      this.selectedFloor = this.current.y >= this.assets.scene3d!.floorRise / 2 ? 1 : 0;
      this.apartment.setFloorView(this.selectedFloor);
    }
    if (this.controls) {
      this.controls.enabled =
        !this.gameId && !this.gameCamera?.returning && !this.dragging;
      this.controls.enablePan = !this.following && !this.gameId;
      this.controls.zoomToCursor = !this.following && !this.gameId;
      this.controls.enableRotate = this.controls.enableZoom = !this.gameId;
    }
    this.toolbar.inert = !!this.gameId || !!this.gameCamera?.returning;
    let facingTarget: AvatarFacingTarget | undefined;
    if (this.gameId) facingTarget = this.updateGameCamera(dt);
    else if (this.gameCamera?.returning) this.gameCamera.updateReturn(dt);
    else this.controls?.update();
    this.updateHousePresentation();
    if (this.avatar) this.avatar.object.visible = this.visibleAt(this.current.y);
    this.itemSprites.refreshVisibility();
    this.avatar?.setContactTarget(this.itemSprites.contactTarget());
    this.avatar?.update(dt, facingTarget, {
      position: this.apartment.root.worldToLocal(
        this.eye.getWorldPosition(new THREE.Vector3()),
      ),
      visible: this.petVisible,
    });
    this.itemSprites.refreshTransforms();
    this.updateStatus();
    if (!paused && time - this.lastObservation >= 100) {
      this.lastObservation = time;
      const point = this.apartment.root.worldToLocal(
        this.eye.getWorldPosition(new THREE.Vector3()),
      );
      this.onCameraObservation({
        x: point.x,
        y: point.y,
        z: point.z,
        visible: this.petVisible,
        ...this.avatar?.lookObservation(),
      });
    }
    this.apartment.updateCameraWalls(
      this.apartment.root.worldToLocal(this.eye.position.clone()),
      this.eye.position.distanceTo(this.controls!.target),
      this.apartment.root.worldToLocal(this.controls!.target.clone()),
    );
    if (this.houseNearby)
      this.houseOcclusion?.update(
        this.eye.position,
        this.controls!.target,
        this.apartment.root.userData.exteriorView !== true,
        {
          camera: this.eye,
          floorElevation: this.selectedFloor * this.assets.scene3d!.floorRise,
          portrait: !!this.gameId,
          supportingFurniture: this.apartment.editableFurniture.get(
            this.snapshot?.scene.posture?.furniture_id ?? '',
          ),
        },
      );
    const near = cameraNearForDistance(
      this.eye.position.distanceTo(this.controls!.target),
    );
    if (this.eye.near !== near) {
      this.eye.near = near;
      this.eye.updateProjectionMatrix();
    }
    this.pipeline!.render();
    if (
      this.gameId &&
      this.focusIdentity &&
      this.focusReady &&
      this.focusIdentity !== this.focusNotified &&
      document.visibilityState === 'visible'
    ) {
      this.focusNotified = this.focusIdentity;
      this.onGameCameraReady(this.focusIdentity);
    }
    const bounds = this.petBounds();
    for (const follow of this.followers) follow(bounds);
  }

  private screen(point: THREE.Vector3): THREE.Vector3 {
    return this.apartment.root.localToWorld(point.clone()).project(this.eye);
  }
  private petBounds(): PetScreenBounds {
    const feet = this.screen(
        this.current
          .clone()
          .add(new THREE.Vector3(0, this.gameId ? this.actorMetrics.gameBottom : 0, 0)),
      ),
      head = this.screen(
        this.current.clone().add(new THREE.Vector3(0, this.actorMetrics.height, 0)),
      );
    const height = (Math.abs(feet.y - head.y) * this.host.clientHeight) / 2;
    const x = ((feet.x + 1) * this.host.clientWidth) / 2,
      groundY = ((1 - feet.y) * this.host.clientHeight) / 2;
    const palm = this.avatar?.handPose();
    const hand = palm
      ? palm.position.clone().project(this.eye)
      : this.screen(this.current.clone().add(this.actorMetrics.hand));
    return {
      hand: {
        x: ((hand.x + 1) * this.host.clientWidth) / 2,
        y: ((1 - hand.y) * this.host.clientHeight) / 2,
      },
      x: x - height * (this.gameId ? 0.45 : 0.35),
      y: groundY - height,
      width: height * (this.gameId ? 0.9 : 0.7),
      height,
      originX: x - height * (this.gameId ? 0.45 : 0.35),
      originY: groundY - height,
      groundY,
      scale: height / this.assets.referenceHeight,
    };
  }
  private setRay(x: number, y: number): void {
    const rect = this.renderer!.domElement.getBoundingClientRect();
    this.ray.setFromCamera(
      new THREE.Vector2(
        ((x - rect.left) / rect.width) * 2 - 1,
        1 - ((y - rect.top) / rect.height) * 2,
      ),
      this.eye,
    );
  }
  private pick(event: PointerEvent): void {
    if (this.gameId || this.gameCamera?.returning) return;
    this.pointerStart = { x: event.clientX, y: event.clientY };
    this.setRay(event.clientX, event.clientY);
    const hit = visibleSceneHit(this.scene, this.ray);
    if (!hit) return;
    const item = this.snapshot?.objects.find(
      (item) => item.instance_id === hit.object.userData.instance,
    );
    if (item?.state === 'resting') this.onObjectDown(item, event as ObjectPointer);
  }
  private tap(event: PointerEvent): void {
    if (
      this.gameId ||
      this.gameCamera?.returning ||
      !this.pointerStart ||
      this.dragging ||
      performance.now() < this.blockedUntil ||
      Math.hypot(
        event.clientX - this.pointerStart.x,
        event.clientY - this.pointerStart.y,
      ) > 6
    )
      return;
    this.setRay(event.clientX, event.clientY);
    if (this.residence?.visible) return;
    const hit = visibleSceneHit(this.scene, this.ray);
    if (!hit) return;
    if (this.petVisible && this.avatar && belongsTo(hit.object, this.avatar.object)) {
      this.onPetTap();
      return;
    }
    const fridge = this.apartment.editableFurniture.get('fridge');
    if (this.selectedFloor === 0 && fridge && belongsTo(hit.object, fridge))
      this.onFridgeTap();
  }
  private focus(point: RoomPoint): void {
    const local = this.position(point);
    this.selectedFloor = local.y >= this.assets.scene3d!.floorRise / 2 ? 1 : 0;
    this.apartment.setFloorView(this.selectedFloor);
    const target = this.apartment.root.localToWorld(
      local.add(new THREE.Vector3(0, this.actorMetrics.focus, 0)),
    );
    this.controls?.target.copy(target);
    this.eye.position.copy(target).add(new THREE.Vector3(9, 7, 11.1).setLength(6.8));
    // Explicit focus controls must land inside the opening range, including
    // when Aiko stands near a corner of either floor.
    for (
      let attempt = 0;
      attempt < 64 &&
      this.housePresentation.distance(
        this.apartment.root.worldToLocal(this.eye.position.clone()),
      ) > 4.5;
      attempt++
    )
      this.eye.position.lerp(target, 0.1);
    this.controls?.update();
  }
  private showFloor(floor: number): void {
    this.following = false;
    this.selectedFloor = floor;
    this.apartment.setFloorView(floor);
    this.focus({ x: 400, depth: 400 + floor * this.assets.scene3d!.floorOffset });
  }
  private cityView(): void {
    this.following = false;
    this.eye.position.copy(this.controls!.target).add(new THREE.Vector3(55, 65, 75));
    this.controls!.update();
  }
  private updateHousePresentation(): void {
    const value = this.housePresentation.update(
      this.apartment.root.worldToLocal(this.eye.getWorldPosition(new THREE.Vector3())),
    );
    if (value === this.houseNearby && this.apartment.root.visible === value) return;
    this.nearby = value;
    if (this.residence)
      setAikoApartmentView(this.residence, this.apartment.root, value);
    this.apartment.setExteriorView(!value);
    this.apartment.root.visible = value;
  }
  callArguments(): Record<string, unknown> {
    return {
      x: 300,
      depth: 400 + this.selectedFloor * this.assets.scene3d!.floorOffset,
    };
  }
  objectDepth(instance: string): number {
    return new Map(this.snapshot?.room.object_depths).get(instance) ?? 400;
  }
  suppressPetTap(): void {
    this.blockedUntil = performance.now() + 350;
  }
  followPet(callback: (bounds: PetScreenBounds) => void): () => void {
    this.followers.add(callback);
    return () => this.followers.delete(callback);
  }
  get petPosition(): RoomPoint | undefined {
    return this.snapshot?.room.pet;
  }
  setSpeechPresentation(speech: SpeechPresentation): void {
    this.avatar?.setSpeechPresentation(speech);
  }
  get heldGameChip(): boolean {
    return this.snapshot?.held_item === 'c4-red';
  }
  private visibleAt(elevation: number): boolean {
    return (
      this.houseNearby &&
      visibleOnFloor(elevation, this.selectedFloor, this.assets.scene3d!.floorRise)
    );
  }
  get petVisible(): boolean {
    if (!this.snapshot) return false;
    if (!this.houseNearby || !this.visibleAt(this.current.y)) return false;
    const p = this.screen(this.current),
      b = this.petBounds();
    return (
      p.z >= -1 &&
      p.z <= 1 &&
      b.x + b.width > 0 &&
      b.x < this.host.clientWidth &&
      b.y + b.height > 0 &&
      b.y < this.host.clientHeight
    );
  }
  portionSizeAt(definition: string, depth: number, x = 400): [number, number] {
    const point = this.position({ x, depth }),
      base = this.screen(point),
      top = this.screen(
        point.clone().add(new THREE.Vector3(0, this.actorMetrics.height, 0)),
      );
    const factor =
      (Math.abs(base.y - top.y) * this.host.clientHeight) /
      2 /
      this.actorMetrics.height;
    const asset = this.assets.items[definition];
    const [width, height] = asset
      ? sceneItemSize(asset, this.assets.referenceHeight)
      : [0.2, 0.2];
    return [width * factor, height * factor];
  }
  dragPoint(
    x: number,
    y: number,
    ground: RoomPoint,
    _definition: string,
  ): DragPlacement {
    this.setRay(x, y);
    const scene = this.assets.scene3d!,
      offset = this.selectedFloor * scene.floorOffset;
    const localRay = this.ray.ray
      .clone()
      .applyMatrix4(this.apartment.root.matrixWorld.clone().invert());
    const hit = localRay.intersectPlane(
      new THREE.Plane(
        new THREE.Vector3(0, 1, 0),
        -this.selectedFloor * scene.floorRise,
      ),
      new THREE.Vector3(),
    );
    const rect = this.renderer!.domElement.getBoundingClientRect();
    const bounds = this.petBounds(),
      px = x - rect.left,
      py = y - rect.top;
    const overPet =
      this.petVisible &&
      px >= bounds.x &&
      px <= bounds.x + bounds.width &&
      py >= bounds.y &&
      py <= bounds.y + bounds.height;
    const point =
      overPet && this.petPosition
        ? this.petPosition
        : hit
          ? { x: hit.x * 100 + 400, depth: hit.z * 100 + 400 + offset }
          : ground;
    return {
      ...point,
      height: overPet ? 25 : 0,
      inside: !!hit && px >= 0 && px <= rect.width && py >= 0 && py <= rect.height,
      offer: overPet,
      face_x: 0,
      face_y: 0,
    };
  }
  frameFridge(): number {
    this.following = false;
    this.showFloor(0);
    return this.host.clientWidth / 2;
  }
  framePetForFeeding(): void {
    if (this.petPosition) {
      this.focus(this.petPosition);
      this.following = true;
    }
  }
  frameForGame(id: string): void {
    if (!this.gameReturn && this.controls)
      this.gameReturn = {
        pose: this.gameCamera!.capture(),
        following: this.following,
        floor: this.selectedFloor,
      };
    this.gameCamera?.begin();
    this.focusReady = false;
    this.gameId = id;
    this.host.parentElement?.classList.add('three-game-active');
    this.following = false;
  }
  private endGameCamera(): void {
    if (!this.gameId) return;
    this.gameId = '';
    if (this.renderer) this.renderer.domElement.style.clipPath = '';
    this.host.parentElement?.classList.remove('three-game-active');
    const previous = this.gameReturn;
    this.gameReturn = undefined;
    if (!previous || !this.controls) return;
    if (previous.following) {
      const target = this.apartment.root.localToWorld(
        this.current.clone().add(new THREE.Vector3(0, this.actorMetrics.focus, 0)),
      );
      previous.pose.eye.add(target.clone().sub(previous.pose.target));
      previous.pose.target.copy(target);
      previous.floor = this.current.y >= this.assets.scene3d.floorRise / 2 ? 1 : 0;
    }
    this.gameCamera?.returnTo(previous.pose);
    this.following = previous.following;
    this.selectedFloor = previous.floor;
    this.apartment.setFloorView(previous.floor);
  }
  private updateGameCamera(dt: number): AvatarFacingTarget | undefined {
    const frame = this.gameCamera?.update(
      this.gameId,
      dt,
      this.current,
      this.snapshot?.moving ?? false,
      this.toolbar.getBoundingClientRect().bottom,
      this.snapshot?.scene.posture ? this.snapshot.scene.heading : undefined,
    );
    this.focusReady = frame?.ready ?? false;
    this.selectedFloor = this.current.y >= this.assets.scene3d.floorRise / 2 ? 1 : 0;
    this.apartment.setFloorView(this.selectedFloor);
    return frame?.facingTarget;
  }
  tableGameFrame(): TableGameFrame | undefined {
    const pose = this.apartment.furniturePose('coffee_table');
    const surface = MAISONETTE_PLAN.furniture.find(
      (item) => item.id === 'coffee_table',
    )!.surfaceHeight;
    const table = this.screen(new THREE.Vector3(pose.x, surface, pose.z));
    const root = this.host.parentElement;
    const panel = root
      ?.querySelector<HTMLDialogElement>('.table-game-panel[open]')
      ?.getBoundingClientRect();
    const rect = this.host.getBoundingClientRect();
    const speech = root?.querySelector<HTMLElement>('.room-speech:not([hidden])');
    return tableOverlayFrame(
      this.host.clientWidth,
      this.host.clientHeight,
      {
        x: ((table.x + 1) * this.host.clientWidth) / 2,
        y: ((1 - table.y) * this.host.clientHeight) / 2,
      },
      panel
        ? {
            left: panel.left - rect.left,
            right: panel.right - rect.left,
            top: panel.top - rect.top,
            bottom: panel.bottom - rect.top,
          }
        : undefined,
      speech?.getBoundingClientRect().height ?? 0,
    );
  }
  createConnectFourScene(): TableScene {
    const layer = new ConnectFourLayer(this.host, this.root);
    this.tableLayer = layer;
    return layer;
  }
  destroy(): void {
    this.disposed = true;
    this.houseOcclusion?.restore();
    this.itemSprites.destroy();
    this.apartment.dispose();
    cancelAnimationFrame(this.frame);
    this.events.abort();
    this.resize?.disconnect();
    this.controls?.dispose();
    this.avatar?.dispose();
    this.followers.clear();
    this.tableLayer?.destroy();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const material of mesh.material
        ? Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material]
        : [])
        material.dispose();
    });
    this.renderer?.dispose();
    this.pipeline?.dispose();
    this.renderer?.domElement.remove();
    this.status.remove();
    this.toolbar.remove();
    this.host.parentElement?.classList.remove('three-room', 'three-game-active');
  }
}
