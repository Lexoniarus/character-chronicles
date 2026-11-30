import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm';
import {
  VRMAnimationLoaderPlugin,
  createVRMAnimationClip,
  type VRMAnimation,
} from '@pixiv/three-vrm-animation';
import { legacyActorMetrics, type ActorMetrics } from './ActorMetrics.ts';
import { disableBodySprings } from './BodySpringPolicy.ts';
import { reachArm, type ArmContactOptions } from './ArmContact.ts';
import { AvatarSpringController } from './AvatarSpringController.ts';
import { AvatarMouthAnchor } from './AvatarMouthAnchor.ts';
import { applyAikoModesty } from './AikoModesty.ts';
import { OutfitPoseController } from './OutfitPoseController.ts';
import type { AvatarHeadRig } from './AvatarHead.ts';
import { AvatarFaceBindings } from './AvatarFaceBindings.ts';
import {
  inPlaceTurn,
  type BodyClips,
  type BodyAnimationAssets,
  type BodyActionClip,
  type TurnCurve,
  type TurnName,
} from './BodyClips.ts';

export interface AvatarModelOptions {
  modelFormat?: 'glb' | 'vrm1';
  animations?: BodyAnimationAssets;
  walkStride?: number;
}
export interface MouthContact {
  weight: number;
  hand: 'right' | 'left';
  resolve(
    mouth: THREE.Vector3,
    hand: { position: THREE.Vector3; quaternion: THREE.Quaternion },
  ): THREE.Vector3 | undefined;
}
export interface PalmContact {
  weight: number;
  hand: 'right' | 'left';
  target: THREE.Vector3;
}

/** Single owner of loaded resources, rig access and VRM component updates. */
export class AvatarModel {
  readonly group: THREE.Group;
  readonly metrics: ActorMetrics;
  readonly clips: BodyClips;
  readonly turns: Partial<Record<TurnName, TurnCurve>> = {};
  readonly stride?: number;
  readonly headRig: AvatarHeadRig;
  private vrm?: VRM;
  private disposed = false;
  private faceBindings: AvatarFaceBindings;
  private lookTarget: THREE.Vector3 | null = null;
  private lookWeight = 0;
  private eyeTarget = new THREE.Object3D();
  private springs: AvatarSpringController;
  private bodyOwnsHead = false;
  private restoreSpringUpdate?: () => void;
  private mouth: AvatarMouthAnchor;
  private outfit?: OutfitPoseController;
  private contactPose = new Map<THREE.Object3D, THREE.Quaternion>();

  constructor(
    group: THREE.Group,
    metrics: ActorMetrics,
    clips: BodyClips,
    vrm?: VRM,
    stride?: number,
  ) {
    this.group = group;
    this.metrics = metrics;
    this.clips = clips;
    this.vrm = vrm;
    const hips = vrm?.humanoid.getNormalizedBoneNode('hips');
    if (hips)
      for (const [name, clip] of Object.entries(clips.turns ?? {}))
        this.turns[name as TurnName] = inPlaceTurn(clip, hips);
    this.stride = stride;
    const features = new Set<string>();
    group.traverse((object) => {
      if (object instanceof THREE.Mesh)
        for (const name of Object.keys(object.morphTargetDictionary ?? {}))
          features.add(name);
    });
    const presets =
      vrm?.expressionManager?.expressions.map(
        (expression) => expression.expressionName,
      ) ?? [];
    this.faceBindings = new AvatarFaceBindings(group, vrm?.expressionManager);
    this.headRig = {
      independent: !!vrm,
      root: group,
      neck: vrm?.humanoid.getNormalizedBoneNode('neck') ?? null,
      head: vrm?.humanoid.getNormalizedBoneNode('head') ?? null,
      presets,
      features: [...features].sort(),
      applyFace: (weights) => this.faceBindings.apply(weights),
      setLookTarget: (target, weight) => {
        this.lookTarget = target?.clone() ?? null;
        this.lookWeight = Math.max(0, Math.min(1, weight));
      },
    };
    this.springs = new AvatarSpringController(
      vrm?.springBoneManager,
      vrm?.humanoid.getRawBoneNode?.('head') ?? this.headRig.head ?? undefined,
    );
    this.mouth = new AvatarMouthAnchor(group);
    if (vrm) this.outfit = new OutfitPoseController(group);
    const manager = vrm?.springBoneManager;
    if (manager) {
      const advance = manager.update;
      manager.update = (dt) => this.springs.update(dt, this.bodyOwnsHead);
      this.restoreSpringUpdate = () => {
        manager.update = advance;
      };
    }
  }
  update(
    dt: number,
    bodyOwnsHead = false,
    contact?: MouthContact,
    palmContact?: PalmContact,
  ): void {
    if (this.disposed) return;
    this.bodyOwnsHead = bodyOwnsHead;
    this.group.updateWorldMatrix(true, true);
    const lookAt = this.vrm?.lookAt;
    const head = this.headRig.head;
    if (lookAt) {
      if (this.lookTarget && head && this.lookWeight > 0) {
        const point = head.getWorldPosition(new THREE.Vector3());
        const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(
          head.getWorldQuaternion(new THREE.Quaternion()),
        );
        const straight = point
          .clone()
          .addScaledVector(forward, Math.max(1, point.distanceTo(this.lookTarget)));
        this.eyeTarget.position.copy(straight.lerp(this.lookTarget, this.lookWeight));
        this.eyeTarget.updateMatrixWorld(true);
        lookAt.autoUpdate = true;
        lookAt.target = this.eyeTarget;
      } else {
        lookAt.target = null;
        lookAt.reset();
      }
    }
    this.vrm?.update(dt);
    this.outfit?.update();
    this.group.updateWorldMatrix(true, true);
    const mouthContact = contact && contact.weight > 0 ? contact : undefined;
    const activeContact =
      mouthContact ?? (palmContact && palmContact.weight > 0 ? palmContact : undefined);
    if (activeContact && this.vrm) {
      for (const suffix of ['UpperArm', 'LowerArm', 'Hand'] as const) {
        const bone = this.vrm.humanoid.getNormalizedBoneNode(
          `${activeContact.hand}${suffix}`,
        );
        if (bone) this.contactPose.set(bone, bone.quaternion.clone());
      }
      const weight = 1 - Math.pow(1 - activeContact.weight, 1 / 3);
      for (let pass = 0; pass < 3; pass++) {
        const mouth = mouthContact ? this.mouth.position() : undefined,
          hand = this.handPose(activeContact.hand);
        const target = mouthContact
          ? mouth && hand
            ? mouthContact.resolve(mouth, hand)
            : undefined
          : palmContact?.target;
        if (!target) break;
        this.reachHand(target, weight, activeContact.hand);
        // Re-project only the corrected skeleton; never run springs twice.
        this.vrm.humanoid.update();
        this.vrm.nodeConstraintManager?.update();
        this.vrm.lookAt?.update(0);
        this.group.updateWorldMatrix(true, true);
      }
    }
  }
  /** Restore procedural arm writes before the mixer (also for cached samples). */
  restoreContactPose(): void {
    for (const [bone, rotation] of this.contactPose) bone.quaternion.copy(rotation);
    this.contactPose.clear();
  }
  mouthPosition(): THREE.Vector3 | undefined {
    return this.mouth.position();
  }
  /** Anatomical palm in world space; item grip is a separate model-local point. */
  handPose(
    side: 'left' | 'right' = 'right',
  ): { position: THREE.Vector3; quaternion: THREE.Quaternion } | undefined {
    const humanoid = this.vrm?.humanoid;
    const hand = humanoid?.getRawBoneNode?.(`${side}Hand`);
    if (!hand) return;
    const fingers = humanoid?.getRawBoneNode?.(`${side}MiddleProximal`);
    const position = hand.getWorldPosition(new THREE.Vector3());
    if (fingers) position.lerp(fingers.getWorldPosition(new THREE.Vector3()), 0.65);
    return { position, quaternion: hand.getWorldQuaternion(new THREE.Quaternion()) };
  }
  posedMetrics(): ActorMetrics {
    const humanoid = this.vrm?.humanoid;
    const head = humanoid?.getRawBoneNode?.('head');
    const chest = humanoid?.getRawBoneNode?.('chest');
    if (!head || !chest) return this.metrics;
    const localY = (node: THREE.Object3D) =>
      this.group.worldToLocal(node.getWorldPosition(new THREE.Vector3())).y;
    const top = localY(head) + 0.16;
    const bottom = localY(chest) - 0.08;
    return {
      ...this.metrics,
      height: top,
      focus: (top + bottom) / 2,
      gameBottom: bottom,
      gameCenter: (top + bottom) / 2,
      portraitHeight: Math.max(0.35, top - bottom + 0.06),
    };
  }
  reachHand(
    target: THREE.Vector3,
    weight: number,
    side: 'left' | 'right' = 'right',
    options: ArmContactOptions = {},
  ): void {
    const human = this.vrm?.humanoid;
    const upper = human?.getNormalizedBoneNode(`${side}UpperArm`);
    const lower = human?.getNormalizedBoneNode(`${side}LowerArm`);
    const hand = human?.getNormalizedBoneNode(`${side}Hand`);
    if (!upper || !lower || !hand || weight <= 0) return;
    // The target is the model's grasp point. Correct to the wrist while retaining
    // the authored palm offset and wrist orientation from the current pose.
    hand.updateWorldMatrix(true, false);
    const finger = human?.getNormalizedBoneNode(`${side}MiddleProximal`);
    const wristTarget = target.clone();
    if (finger)
      wristTarget.sub(
        finger
          .getWorldPosition(new THREE.Vector3())
          .sub(hand.getWorldPosition(new THREE.Vector3()))
          .multiplyScalar(0.65),
      );
    reachArm(upper, lower, hand, wristTarget, weight, options);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.restoreSpringUpdate?.();
    if (this.vrm?.lookAt) this.vrm.lookAt.target = null;
    this.faceBindings.dispose();
    VRMUtils.deepDispose(this.group);
    this.group.removeFromParent();
  }
}

/** Preserve legacy GLB packages; new avatars use native VRM1 and external VRMA. */
export async function loadAvatarModel(url: string, options: AvatarModelOptions = {}) {
  const loader = new GLTFLoader();
  if (options.modelFormat === 'vrm1')
    loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await loader.loadAsync(url);
  const vrm = gltf.userData.vrm as VRM | undefined;
  const group = vrm?.scene ?? gltf.scene;
  try {
    if (options.modelFormat === 'vrm1' && (!vrm || vrm.meta.metaVersion !== '1'))
      throw new Error('Das Paket enthält kein gültiges VRM-1-Modell.');
    group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = object.receiveShadow = true;
      if (vrm) return; // Keep native MToon shading, outlines and transparency.
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material]) {
        if (material instanceof THREE.MeshStandardMaterial) {
          material.roughness = 0.94;
          material.metalness = 0;
          material.side = THREE.DoubleSide;
        }
      }
    });
    if (vrm) applyAikoModesty(group);
    group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(group);
    const height = bounds.max.y - bounds.min.y;
    if (!Number.isFinite(height) || height < 0.1 || height > 20)
      throw new Error('Das 3D-Modell hat ungültige Maße.');
    let metrics = legacyActorMetrics;
    let clips = gltf.animations;
    const actions: Record<string, BodyActionClip> = {};
    if (vrm) {
      disableBodySprings(vrm.springBoneManager);
      if (!options.animations || !options.walkStride)
        throw new Error('Dem VRM-Paket fehlen Idle, Walk oder die Schrittlänge.');
      // VRoid already calibrates body height (~158 cm). Hair/shoes do not rescale it.
      group.position.y -= bounds.min.y;
      group.updateMatrixWorld(true);
      const boneY = (name: 'chest' | 'hips', fallback: number) =>
        vrm.humanoid.getRawBoneNode(name)?.getWorldPosition(new THREE.Vector3()).y ??
        fallback;
      const top = bounds.max.y - bounds.min.y;
      const bottom = boneY('chest', top * 0.65) - 0.08;
      metrics = {
        height: top,
        focus: boneY('chest', top * 0.7),
        gameBottom: bottom,
        gameCenter: (top + bottom) / 2,
        portraitHeight: top - bottom + 0.06,
        hand: new THREE.Vector3((0.18 * top) / 1.14, boneY('hips', top * 0.55), 0.08),
        heldHeight: (62 * top) / 1.14,
      };
      const animationLoader = new GLTFLoader().register(
        (parser) => new VRMAnimationLoaderPlugin(parser),
      );
      const paths = [
        options.animations.idle,
        options.animations.walk,
        ...Object.values(options.animations.turns ?? {}),
        ...Object.values(options.animations.actions ?? {}).map((value) => value.file),
      ];
      const actionEntries = Object.entries(options.animations.actions ?? {});
      const names = [
        'Idle',
        'Walk',
        ...Object.keys(options.animations.turns ?? {}),
        ...actionEntries.map(([key]) => `action:${key}`),
      ];
      const loaded = await Promise.all(
        paths.map((path) => animationLoader.loadAsync(path)),
      );
      clips = loaded.map((item, index) => {
        const animation = item.userData.vrmAnimations?.[0] as VRMAnimation | undefined;
        if (!animation || animation.duration <= 0)
          throw new Error('Eine Körperanimation fehlt oder ist leer.');
        if (
          animation.expressionTracks.preset.size ||
          animation.expressionTracks.custom.size ||
          animation.lookAtTrack ||
          animation.humanoidTracks.rotation.has('leftEye') ||
          animation.humanoidTracks.rotation.has('rightEye')
        )
          throw new Error(
            'Die Körperanimation enthält unerwartete Mimik- oder Blickspuren.',
          );
        const clip = createVRMAnimationClip(animation, vrm);
        clip.name = names[index]!;
        const independent = ['neck', 'head'].flatMap((name) => {
          const bone = vrm.humanoid.getNormalizedBoneNode(name as 'head' | 'neck');
          return bone ? [bone.name + '.quaternion', bone.uuid + '.quaternion'] : [];
        });
        const role = clip.name.startsWith('action:') ? clip.name.slice(7) : undefined;
        const definition = role ? options.animations!.actions?.[role] : undefined;
        if (!definition?.fullBody)
          clip.tracks = clip.tracks.filter(
            (track) => !independent.includes(track.name),
          );
        if (role && definition) {
          const lower = new Set<string>();
          for (const key of [
            'hips',
            'leftUpperLeg',
            'leftLowerLeg',
            'leftFoot',
            'leftToes',
            'rightUpperLeg',
            'rightLowerLeg',
            'rightFoot',
            'rightToes',
          ] as const) {
            const node = vrm.humanoid.getNormalizedBoneNode(key);
            if (node) {
              lower.add(node.name);
              lower.add(node.uuid);
            }
          }
          const lowerClip = clip.clone();
          lowerClip.name = `${clip.name}:lower`;
          lowerClip.tracks = lowerClip.tracks.filter((track) =>
            lower.has(track.name.split('.')[0]!),
          );
          const upperClip = clip.clone();
          upperClip.name = `${clip.name}:upper`;
          upperClip.tracks = upperClip.tracks.filter(
            (track) => !lower.has(track.name.split('.')[0]!),
          );
          actions[role] = { ...definition, clip, upperClip, lowerClip };
        }
        return clip;
      });
    } else {
      group.scale.multiplyScalar(1.14 / height);
      group.position.y -= (bounds.min.y * 1.14) / height;
    }
    const idle =
      clips.find((item) => /idle.*stand/i.test(item.name)) ??
      clips.find((item) => /idle/i.test(item.name));
    if (!idle) throw new Error('Dem 3D-Modell fehlt das normale Idle.');
    return new AvatarModel(
      group,
      metrics,
      {
        idle,
        walk: clips.find((item) => /walk/i.test(item.name)),
        turns: Object.fromEntries(
          clips
            .filter((item) => /^(left|right)/.test(item.name))
            .map((item) => [item.name, item]),
        ),
        actions,
      },
      vrm,
      options.walkStride,
    );
  } catch (error) {
    VRMUtils.deepDispose(group);
    throw error;
  }
}
