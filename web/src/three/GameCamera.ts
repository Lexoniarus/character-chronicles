import * as THREE from 'three';
import { CameraJourney, type CameraPose } from './CameraJourney.ts';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { AvatarFacingTarget } from './AvatarMotionController.ts';
import type { TableGameFrame } from '../games/ConnectFourGeometry';
import { legacyActorMetrics, type ActorMetrics } from './ActorMetrics.ts';
import {
  gameActorRegion,
  gameCameraDistance,
  gameCloseupRegion,
} from './GameFraming.ts';

export interface GameCameraFrame {
  readonly ready: boolean;
  readonly facingTarget?: AvatarFacingTarget;
}

/** Owns eased focus/follow/return; never game admission or dialogue time. */
export class GameCamera {
  private journey?: CameraJourney;
  private returnPose?: CameraPose;
  private supported = false;
  get returning(): boolean {
    return !!this.returnPose;
  }
  capture(): CameraPose {
    const v = this.eye.view;
    return {
      eye: this.eye.position.clone(),
      target: this.controls.target.clone(),
      zoom: this.eye.zoom,
      offset: new THREE.Vector2(
        v?.enabled ? v.offsetX / v.fullWidth : 0,
        v?.enabled ? v.offsetY / v.fullHeight : 0,
      ),
    };
  }
  begin(): void {
    this.supported = false;
    this.returnPose = undefined;
    this.journey = new CameraJourney(
      this.capture(),
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.3 : 1.2,
    );
  }
  returnTo(pose: CameraPose): void {
    this.begin();
    this.returnPose = pose;
  }
  updateReturn(dt: number): void {
    if (!this.returnPose) return;
    this.apply(this.journey!.sample(this.returnPose, dt));
    if (this.journey!.complete) {
      this.returnPose = undefined;
      this.journey = undefined;
      this.eye.clearViewOffset();
      this.eye.updateProjectionMatrix();
    }
  }
  private apply(pose: CameraPose): void {
    this.eye.position.copy(pose.eye);
    this.controls.target.copy(pose.target);
    this.eye.zoom = pose.zoom;
    const width = Math.max(2, this.host.clientWidth),
      height = Math.max(2, this.host.clientHeight);
    this.eye.setViewOffset(
      width,
      height,
      pose.offset.x * width,
      pose.offset.y * height,
      width,
      height,
    );
    this.eye.lookAt(pose.target);
  }

  private host: HTMLElement;
  private eye: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private room: THREE.Object3D;
  private tableFrame: () => TableGameFrame | undefined;
  private metrics: () => ActorMetrics;
  constructor(
    host: HTMLElement,
    eye: THREE.PerspectiveCamera,
    controls: OrbitControls,
    room: THREE.Object3D,
    tableFrame: () => TableGameFrame | undefined,
    metrics: () => ActorMetrics = () => legacyActorMetrics,
  ) {
    this.host = host;
    this.eye = eye;
    this.controls = controls;
    this.room = room;
    this.tableFrame = tableFrame;
    this.metrics = metrics;
  }
  update(
    gameId: string,
    dt: number,
    current: THREE.Vector3,
    moving: boolean,
    toolbarBottom: number,
    supportedHeading?: number,
  ): GameCameraFrame {
    if (supportedHeading !== undefined && !this.supported)
      this.journey = new CameraJourney(this.capture(), 0.5);
    this.supported = supportedHeading !== undefined;
    const width = this.host.clientWidth,
      height = this.host.clientHeight;
    const rect = this.host.getBoundingClientRect();
    const panel = this.host.parentElement
      ?.querySelector('.room-panel[open]')
      ?.getBoundingClientRect();
    const blocks = panel
      ? [
          {
            left: panel.left - rect.left,
            right: panel.right - rect.left,
            top: panel.top - rect.top,
            bottom: panel.bottom - rect.top,
          },
        ]
      : [];
    const table = gameId === 'connect_four' ? this.tableFrame() : undefined;
    if (table)
      blocks.push({
        left: table.x,
        right: table.x + 480 * table.scale,
        top: table.y,
        bottom: table.playerY + 24,
      });

    const region = gameCloseupRegion(
      gameActorRegion(
        width,
        height,
        blocks,
        Math.max(88, toolbarBottom - rect.top + 12),
      ),
    );
    const metrics = this.metrics();
    const distance = gameCameraDistance(
      height,
      region,
      this.eye.fov,
      metrics.portraitHeight,
    );
    // Keep the eye near Aiko: fitting a tall phone must not move it behind
    // neighbouring city buildings. Lens scaling preserves the requested crop.
    const physicalDistance = Math.min(3.5, distance);

    const center = this.room.localToWorld(
      current.clone().add(new THREE.Vector3(0, metrics.gameCenter, 0)),
    );
    const desired: CameraPose = {
      eye: center.clone().add(
        new THREE.Vector3(0.3, 0.18, 1)
          .applyAxisAngle(
            THREE.Object3D.DEFAULT_UP,
            supportedHeading === undefined ? 0 : Math.PI - supportedHeading,
          )
          .normalize()
          .multiplyScalar(physicalDistance),
      ),
      target: center,
      zoom: physicalDistance / distance,
      offset: new THREE.Vector2(
        0.5 - (region.left + region.right) / (2 * width),
        0.5 - (region.top + region.bottom) / (2 * height),
      ),
    };
    this.apply(this.journey ? this.journey.sample(desired, dt) : desired);
    const facingTarget = moving
      ? undefined
      : this.room.worldToLocal(this.eye.position.clone());
    return { ready: !this.journey || this.journey.complete, facingTarget };
  }
}
