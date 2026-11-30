import { Vector3 } from 'three';

/** Stable rest-pose framing; animated hair must not make the camera breathe. */
export interface ActorMetrics {
  height: number;
  focus: number;
  gameBottom: number;
  gameCenter: number;
  portraitHeight: number;
  hand: Vector3;
  heldHeight: number;
}
export const legacyActorMetrics: ActorMetrics = {
  height: 1.14,
  focus: 0.8,
  gameBottom: 0.56,
  gameCenter: 0.88,
  portraitHeight: 0.64,
  hand: new Vector3(0.18, 0.72, 0.08),
  heldHeight: 62,
};
