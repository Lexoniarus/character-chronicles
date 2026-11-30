import * as THREE from 'three';
import type { SceneActionRead, ScenePostureRead } from '../bridge/scene.ts';
import type { BodyActionClip } from './BodyClips.ts';
import { SCENE_PRESENTATION_DELAY_MS } from './SceneMotion.ts';
import {
  PresentationClock,
  actionRole,
  postureRole,
  presentationTime,
} from './ActionPresentation.ts';

/** Displays Core clocks. It never emits object, consumption or game events. */
export class BodyAnimationController {
  private mixer: THREE.AnimationMixer;
  private idle: THREE.AnimationAction;
  private walk?: THREE.AnimationAction;
  private current: THREE.AnimationAction;
  private group: THREE.Group;
  private stride?: number;
  private walkDuration = 0;
  private turning: THREE.AnimationAction | undefined;
  private actions: Record<string, BodyActionClip>;
  private action?: SceneActionRead;
  private posture?: ScenePostureRead | null;
  private actionClock = new PresentationClock();
  private postureClock = new PresentationClock();
  private overlay?: THREE.AnimationAction;
  private override = false;
  private walking = false;
  private label = 'Idle';
  private ownsHead = false;
  private hand: 'right' | 'left' = 'right';
  private revealedHand?: string;
  private contextualRole?: string;

  constructor(
    group: THREE.Group,
    idle: THREE.AnimationClip,
    walk?: THREE.AnimationClip,
    stride?: number,
    actions: Record<string, BodyActionClip> = {},
  ) {
    if (stride !== undefined && (!Number.isFinite(stride) || stride <= 0))
      throw new Error('Die Schrittlänge des 3D-Modells ist ungültig.');
    this.group = group;
    this.stride = stride;
    this.actions = actions;
    this.mixer = new THREE.AnimationMixer(group);
    this.idle = this.mixer.clipAction(idle).setLoop(THREE.LoopRepeat, Infinity).play();
    this.walk = walk
      ? this.mixer.clipAction(walk).setLoop(THREE.LoopRepeat, Infinity)
      : undefined;
    this.walkDuration = walk?.duration ?? 0;
    this.current = this.idle;
    this.mixer.update(0);
  }
  get walkAvailable(): boolean {
    return !!this.walk;
  }
  get presentation(): string {
    return this.label;
  }
  get bodyOwnsHead(): boolean {
    return this.ownsHead;
  }
  get activeHand(): 'right' | 'left' {
    return this.hand;
  }
  get contactWeight(): number {
    const role = this.action ? actionRole(this.action) : undefined;
    const clip = role ? this.actions[role] : undefined;
    if (!this.action || !clip || clip.contactAt === undefined) return 0;
    const duration = this.action.duration ?? clip.clip.duration;
    const peak = clip.contactAt / clip.clip.duration;
    const phase = this.actionClock.elapsed / duration;
    const distance = Math.abs(phase - peak) / 0.22;
    if (distance >= 1) return 0;
    const value = 1 - distance;
    return value * value * (3 - 2 * value);
  }
  get consumeWeight(): number {
    const role = this.action ? actionRole(this.action) : undefined;
    const clip = role ? this.actions[role] : undefined;
    if (!this.action || !clip?.mouthAt?.length) return 0;
    const seconds = presentationTime(
      this.actionClock.elapsed,
      this.action.duration,
      clip.clip.duration,
      false,
    );
    const distance = Math.min(...clip.mouthAt.map((at) => Math.abs(seconds - at)));
    // Keep contact through a Core tick plus render interpolation around a bite.
    // The envelope changes presentation only; Core still owns all bite effects.
    const value = 1 - THREE.MathUtils.clamp((distance - 0.12) / 0.28, 0, 1);
    return value * value * (3 - 2 * value);
  }
  receive(
    action: SceneActionRead,
    posture?: ScenePostureRead | null,
    game?: Record<string, unknown> | null,
  ): void {
    this.action = action;
    this.posture = posture;
    this.revealedHand =
      game?.id === 'rock_paper_scissors' &&
      ['rock', 'paper', 'scissors'].includes(String(game.aiko))
        ? `rps-${game.aiko}`
        : undefined;
    const props = game?.props as { motion?: { kind?: string } } | undefined;
    this.contextualRole =
      action.name === 'attack' &&
      game?.id === 'blackjack' &&
      props?.motion?.kind === 'shuffle'
        ? 'shuffle_cards'
        : undefined;
    this.actionClock.receive(
      `${action.id}:${action.name}`,
      action.elapsed,
      action.duration,
    );
    if (posture)
      this.postureClock.receive(
        `${posture.id}:${posture.phase}`,
        Math.max(0, posture.elapsed - SCENE_PRESENTATION_DELAY_MS / 1000),
        posture.duration,
      );
  }
  private select(next: THREE.AnimationAction): void {
    if (next === this.current) return;
    next.reset().setEffectiveWeight(1).play();
    this.current.crossFadeTo(next, 0.12, false);
    this.current = next;
  }
  playTurn(clip: THREE.AnimationClip, duration: number): void {
    if (this.override) return;
    this.turning = this.mixer.clipAction(clip);
    this.turning.reset().setLoop(THREE.LoopOnce, 1);
    this.turning.clampWhenFinished = true;
    this.turning.setEffectiveTimeScale(clip.duration / duration).play();
    this.current.crossFadeTo(this.turning, 0.12, false);
    this.current = this.turning;
  }
  finishTurn(): void {
    if (!this.turning) return;
    this.idle.reset().play();
    this.turning.crossFadeTo(this.idle, 0.12, false);
    this.current = this.idle;
    this.turning = undefined;
  }
  setWalking(walking: boolean, speed = 0): void {
    this.walking = walking;
    this.walk?.setEffectiveTimeScale(
      this.stride ? (Math.max(0, speed) * this.walkDuration) / this.stride : 1.35,
    );
    if (this.turning || this.override) return;
    this.select(walking && this.walk ? this.walk : this.idle);
  }
  private sample(
    clip: THREE.AnimationClip,
    elapsed: number,
    duration: number | null,
    loop: boolean,
  ): THREE.AnimationAction {
    const result = this.mixer.clipAction(clip);
    result.setLoop(THREE.LoopOnce, 1);
    result.clampWhenFinished = true;
    result.paused = true;
    result.time = presentationTime(elapsed, duration, clip.duration, loop);
    return result;
  }
  update(dt: number): void {
    if (dt <= 0) return;
    this.actionClock.advance(dt);
    this.postureClock.advance(dt);
    const stanceRole = postureRole(this.posture);
    const stance = stanceRole ? this.actions[stanceRole] : undefined;
    const role =
      this.revealedHand ??
      this.contextualRole ??
      (this.action ? actionRole(this.action) : undefined);
    let foreground = role ? this.actions[role] : undefined;
    if (stance && foreground && !foreground.upperBody) foreground = undefined;
    this.override = !!(stance || foreground);
    this.ownsHead = !!(stance?.fullBody || foreground?.fullBody);
    this.hand = foreground?.hand ?? 'right';
    if (stance && this.posture) {
      const baseClip = foreground ? (stance.lowerClip ?? stance.clip) : stance.clip;
      const base = this.sample(
        baseClip,
        this.postureClock.elapsed,
        this.posture.duration,
        stance.loop ?? this.posture.phase === 'active',
      );
      this.select(base);
      // select() resets new actions, so restore the authoritative sample time.
      base.paused = true;
      base.time = presentationTime(
        this.postureClock.elapsed,
        this.posture.duration,
        baseClip.duration,
        stance.loop ?? this.posture.phase === 'active',
      );
      this.label = stanceRole!;
      if (role && !foreground) this.label += ` · Nicht verfügbar: ${role}`;
    } else if (foreground && this.action) {
      const base = this.sample(
        foreground.clip,
        this.actionClock.elapsed,
        this.action.duration,
        foreground.loop ?? false,
      );
      this.select(base);
      base.paused = true;
      base.time = presentationTime(
        this.actionClock.elapsed,
        this.action.duration,
        foreground.clip.duration,
        foreground.loop ?? false,
      );
      this.label = role!;
    } else if (!this.turning) {
      this.select(this.walking && this.walk ? this.walk : this.idle);
      this.current.paused = false;
      this.label =
        this.walking && this.walk ? 'Walk' : role ? `Nicht verfügbar: ${role}` : 'Idle';
    }
    if (stance && foreground && this.action) {
      const clip = foreground.upperClip ?? foreground.clip;
      const overlay = this.sample(
        clip,
        this.actionClock.elapsed,
        this.action.duration,
        foreground.loop ?? false,
      );
      if (overlay !== this.overlay) {
        this.overlay?.stop();
        overlay.reset().setEffectiveWeight(1).play();
        this.overlay = overlay;
      }
      overlay.paused = true;
      overlay.time = presentationTime(
        this.actionClock.elapsed,
        this.action.duration,
        clip.duration,
        foreground.loop ?? false,
      );
      this.label += ` + ${role}`;
    } else {
      this.overlay?.stop();
      this.overlay = undefined;
    }
    this.mixer.update(Math.min(dt, 0.1));
  }
  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.group);
  }
}
