import type { Matrix4, Object3D, Vector3 } from 'three';
import type {
  SceneFaceRead,
  SceneGazeRead,
  SceneUserContactRead,
} from '../bridge/scene.ts';
import type { SpeechPresentation } from '../room/SpeechPresentation.ts';

/** The model owns the rig; controllers borrow these nodes only during update. */
export interface AvatarHeadRig {
  readonly independent?: boolean;
  readonly root: Object3D;
  readonly neck: Object3D | null;
  readonly head: Object3D | null;
  readonly presets: readonly string[];
  readonly features: readonly string[];
  applyFace(weights: FaceWeights): void;
  setLookTarget(target: Vector3 | null, weight: number): void;
}
export type FaceWeights = Readonly<Record<string, number>>;
export interface AvatarCameraInput {
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly visible: boolean;
}
export interface AvatarHeadFrame {
  readonly bodyOwnsHead?: boolean;
  readonly userContact?: SceneUserContactRead | null;
  readonly rig: AvatarHeadRig;
  readonly face: SceneFaceRead | null;
  readonly gaze: SceneGazeRead | null;
  readonly dt: number;
  readonly roomWorld: Matrix4;
  readonly camera: AvatarCameraInput | null;
  readonly moving: boolean;
  readonly sleeping: boolean;
  readonly idle: boolean;
  readonly speech?: SpeechPresentation;
}
/** Composes gaze and its face controller over the current body pose. */
export interface AvatarHeadController {
  restorePose(): void;
  update(frame: AvatarHeadFrame): void;
  reset(): void;
  dispose(): void;
}
export interface AvatarFaceController {
  update(frame: AvatarFaceFrame): void;
  reset(): void;
  dispose(): void;
}
export interface AvatarFaceFrame {
  readonly rig: AvatarHeadRig;
  readonly face: SceneFaceRead | null;
  readonly attention: number;
  readonly sleeping: boolean;
  readonly dt: number;
  readonly speech?: SpeechPresentation;
}
