import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CameraJourney } from '../src/three/CameraJourney.ts';
import { GameCamera } from '../src/three/GameCamera.ts';
import { legacyActorMetrics } from '../src/three/ActorMetrics.ts';

test('focus interpolation starts exactly at the live pose and reaches a moving target', () => {
  const from = {
    eye: new THREE.Vector3(8, 7, 9),
    target: new THREE.Vector3(),
    zoom: 1,
    offset: new THREE.Vector2(0.1, -0.1),
  };
  const to = {
    eye: new THREE.Vector3(1, 2, 3),
    target: new THREE.Vector3(0, 1, 0),
    zoom: 0.4,
    offset: new THREE.Vector2(-0.2, 0.2),
  };
  const journey = new CameraJourney(from, 1.2);
  assert.deepEqual(journey.sample(to, 0), from);
  const first = journey.sample(to, 0.3);
  assert.ok(first.eye.distanceTo(from.eye) > 0);
  assert.ok(first.eye.distanceTo(from.eye) < from.eye.distanceTo(to.eye) / 2);
  to.target.x = 2;
  const end = journey.sample(to, 0.9);
  assert.ok(journey.complete);
  assert.ok(end.eye.distanceTo(to.eye) < 1e-10);
  assert.ok(end.target.distanceTo(to.target) < 1e-10);
  assert.ok(end.offset.distanceTo(to.offset) < 1e-10);
  assert.equal(end.zoom, to.zoom);
  assert.deepEqual(from.eye.toArray(), [8, 7, 9]);
});

test('supported game cameras view a seated actor from its actual front at desktop and phone sizes', () => {
  for (const [width, height] of [
    [1440, 846],
    [412, 861],
    [915, 358],
  ]) {
    for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const eye = new THREE.PerspectiveCamera(39, width / height),
        controls = { target: new THREE.Vector3() };
      const host = {
        clientWidth: width,
        clientHeight: height,
        getBoundingClientRect: () => ({ left: 0, top: 0 }),
      };
      const room = new THREE.Group(),
        current = new THREE.Vector3(-1, 0.1, 2);
      const metrics = { ...legacyActorMetrics, gameCenter: 0.78, portraitHeight: 0.6 };
      const camera = new GameCamera(
        host,
        eye,
        controls,
        room,
        () => undefined,
        () => metrics,
      );
      camera.update('quiz', 0.5, current, false, 80, heading);
      const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(
        THREE.Object3D.DEFAULT_UP,
        Math.PI - heading,
      );
      const view = eye.position.clone().sub(current);
      view.y = 0;
      view.normalize();
      assert.ok(view.dot(forward) > 0.95, `${width}x${height} at ${heading}`);
      assert.ok(Math.abs(controls.target.y - 0.88) < 1e-8);
      assert.ok(eye.position.toArray().every(Number.isFinite));
      assert.ok(eye.zoom > 0 && eye.zoom <= 1);
    }
  }
});

test('game focus and return preserve eye, target, zoom and framing without a jump', () => {
  globalThis.matchMedia = () => ({ matches: false });
  const eye = new THREE.PerspectiveCamera(39, 1440 / 846, 0.05, 900);
  eye.position.set(12, 8, 10);
  const controls = { target: new THREE.Vector3(0, 0.8, 0) };
  const host = {
    clientWidth: 1440,
    clientHeight: 846,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    parentElement: {
      querySelector: () => ({
        getBoundingClientRect: () => ({ left: 800, right: 1428, top: 12, bottom: 400 }),
      }),
    },
  };
  const camera = new GameCamera(
    host,
    eye,
    controls,
    new THREE.Group(),
    () => undefined,
  );
  const before = camera.capture();
  camera.begin();
  assert.equal(camera.update('quiz', 0, new THREE.Vector3(), false, 80).ready, false);
  assert.deepEqual(eye.position, before.eye);
  assert.equal(camera.update('quiz', 1.2, new THREE.Vector3(), false, 80).ready, true);
  const request = camera.update('quiz', 0, new THREE.Vector3(), false, 80);
  assert.ok(Number.isFinite(request.facingTarget.x));
  assert.equal(
    camera.update('quiz', 0, new THREE.Vector3(), true, 80).facingTarget,
    undefined,
  );
  const focused = eye.position.clone();
  camera.returnTo(before);
  camera.updateReturn(0);
  assert.deepEqual(eye.position, focused);
  camera.updateReturn(1.2);
  assert.equal(camera.returning, false);
  assert.deepEqual(camera.capture(), before);
});
