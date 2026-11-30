import type { StairConnection } from '../bridge/scene';
import type { BodyAnimationAssets } from '../three/BodyClips';

export interface ItemStateAsset {
  file: string;
  pivot: [number, number];
  dimensions: [number, number];
  offset?: [number, number];
}
export interface RoomItemAsset extends ItemStateAsset {
  label: string;
  food?: boolean;
  states?: Record<string, ItemStateAsset>;
  handOffset?: [number, number];
  worldZoom?: number;
  size?: number;
}
export interface SceneItemModelAsset {
  model: string;
  grip?: [number, number, number];
  /** Model-local alignment relative to the anatomical hand basis, xyzw. */
  gripRotation?: [number, number, number, number];
  usePoint?: [number, number, number];
  actionGrips?: Record<
    string,
    {
      hand?: 'right' | 'left' | 'both';
      grip?: [number, number, number];
      gripRotation?: [number, number, number, number];
    }
  >;
  states?: Record<string, string>;
}

export interface AssetManifest {
  voice?: { engine: string; models: string };
  developerTools?: boolean;
  packageVersion: string;
  buildTimestamp: number;
  referenceHeight: number;
  ui: {
    icons: Record<string, Record<string, string>>;
    surfaces: Record<string, string>;
  };
  items: Record<string, RoomItemAsset>;
  scene3d: {
    version: 3;
    id: string;
    revision: number;
    model: string;
    modelFormat?: 'glb' | 'vrm1';
    animations?: BodyAnimationAssets;
    furniture?: string;
    items?: Record<string, SceneItemModelAsset>;
    walkStride?: number;
    floorOffset: number;
    floorRise: number;
    stair: StairConnection;
  };
}
export interface DragPlacement {
  x: number;
  depth: number;
  height: number;
  inside: boolean;
  offer: boolean;
  face_x: number;
  face_y: number;
}

export interface PetScreenBounds {
  hand: { x: number; y: number };
  x: number;
  y: number;
  width: number;
  height: number;
  originX: number;
  originY: number;
  groundY: number;
  scale: number;
}
