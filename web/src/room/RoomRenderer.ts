import type { RoomSnapshot } from '../bridge/RoomClient';
import type { DragPointer } from '../input/PointerDrag';
import type { PetScreenBounds } from './RoomAssets';
import type { RoomPoint } from './RoomLayout';
import type { AssetManifest, DragPlacement } from './RoomAssets';
import type { TableGameFrame } from '../games/ConnectFourGeometry';
import type { SpeechPresentation } from './SpeechPresentation';

/** Display-only ports. Commands and simulation time remain with the host. */
export interface RoomCameraPort {
  readonly panning: boolean;
  readonly following: boolean;
  readonly sceneHeight: number;
  lookAt(point: RoomPoint): void;
  followPet(): void;
  releaseFollow(): void;
  hold(value: boolean): void;
  setGame(value: boolean, table?: boolean): void;
}
export type ObjectPointer = DragPointer & { stopPropagation(): void };
export interface TableScene {
  readonly ready: Promise<void>;
  update(data: Record<string, unknown>): void;
  draw(
    frame: TableGameFrame,
    bounds: PetScreenBounds,
    heldChip: boolean,
    previewCell?: number,
    drag?: { x: number; y: number },
  ): void;
  destroy(): void;
}

export interface RoomRenderer {
  readonly root: string;
  readonly assets: AssetManifest;
  readonly camera: RoomCameraPort;
  readonly petPosition: RoomPoint | undefined;
  readonly petVisible: boolean;
  readonly houseNearby: boolean;
  readonly heldGameChip: boolean;
  draggingInstance?: string;
  dragging: boolean;
  onObjectDown: (item: RoomSnapshot['objects'][number], event: ObjectPointer) => void;
  onPetTap: () => void;
  onGameCameraReady: (identity: number) => void;
  onCameraObservation: (point: {
    x: number;
    y: number;
    z: number;
    visible: boolean;
    look_id?: number;
    look_heading?: number;
  }) => void;
  onTurnComplete: (identity: number) => void;
  readonly turnsAvailable: boolean;
  onFridgeTap: () => void;
  onAnimationError: (error: Error) => void;
  initialize(): Promise<void>;
  update(snapshot: RoomSnapshot): Promise<void>;
  setSpeechPresentation(speech: SpeechPresentation): void;
  callArguments(): Record<string, unknown>;
  objectDepth(instance: string): number;
  dragPoint(x: number, y: number, ground: RoomPoint, definition: string): DragPlacement;
  portionSizeAt(definition: string, depth: number, x?: number): [number, number];
  suppressPetTap(): void;
  followPet(callback: (bounds: PetScreenBounds) => void): () => void;
  frameFridge(): number;
  framePetForFeeding(): void;
  frameForGame(id: string): void;
  tableGameFrame(): TableGameFrame | undefined;
  createConnectFourScene(): TableScene;
  destroy(): void;
}
