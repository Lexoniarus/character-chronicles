import type { roomProtocol, RoomCommandName } from './commands';
import type { DebugRead, DebugResult, GamePreparationRead, SceneRead } from './scene';
export interface RoomReply {
  protocol: typeof roomProtocol;
  requestId: number;
  ok: boolean;
  snapshot?: RoomSnapshot;
  debug?: DebugRead;
  debugResult?: DebugResult;
  error?: string;
  saved?: boolean;
  runtime?: Record<string, string>;
}
export interface RoomSnapshot {
  scene: SceneRead;
  developer?: { paused: boolean; blocker: string };
  revision: number;
  pet: Record<string, unknown>;
  room: {
    pet: { x: number; depth: number };
    object_depths: [string, number][];
    geometry_version: 2;
    layout_id: string;
    layout_revision: number;
  };
  call_id: number | null;
  objects: Array<{
    instance_id: string;
    definition_id: string;
    revision: number;
    state: string;
    position: { x: number; height: number } | null;
  }>;
  speech: {
    text: string;
    emote: string;
    id: number;
    active: boolean;
    story: boolean;
    accent?: string;
    external?: boolean;
  };
  drag?: { instance_id: string | null; ready: boolean };
  held_item?: string | null;
  moving: boolean;
  motion?: {
    serial: number;
    time: number;
    distance: number;
    travelled: Array<{ x: number; z: number; elevation: number; floor: number | null }>;
  };
  game: (Record<string, unknown> & { preparation?: GamePreparationRead }) | null;
  catalog: Record<string, unknown>;
  social?: unknown;
  error: string | null;
}
export interface RoomClient {
  command(name: RoomCommandName, args?: Record<string, unknown>): Promise<RoomReply>;
  retry?(requestId: number): Promise<RoomReply>;
  close(): Promise<void>;
}

/** The effect may exist in memory; retry the same ID after a durability failure. */
export class RoomCommandError extends Error {
  readonly requestId: number;
  readonly saved: boolean;
  constructor(message: string, requestId: number, saved: boolean) {
    super(message);
    this.requestId = requestId;
    this.saved = saved;
  }
}
