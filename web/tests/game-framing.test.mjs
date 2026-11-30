import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  gameActorRegion,
  gameCameraDistance,
  gameCloseupRegion,
  gameFacingYaw,
} from '../src/three/GameFraming.ts';
import { tableOverlayFrame } from '../src/three/TableFraming.ts';

for (const [width, height] of [
  [1440, 846],
  [820, 1126],
  [1180, 766],
  [412, 861],
  [915, 358],
  [360, 746],
  [800, 306],
]) {
  test(`Aiko and the board stay apart and inside ${width}x${height}`, () => {
    const portrait = height > width;
    const panel = portrait
      ? {
          left: Math.max(12, width - 312),
          right: width - 12,
          top: height - 190,
          bottom: height - 10,
        }
      : { left: 8, right: Math.min(308, width * 0.3), top: 88, bottom: 240 };
    const board = tableOverlayFrame(width, height, { x: 0, y: 0 }, panel, 100);
    const blocked = [
      panel,
      {
        left: board.x,
        top: board.y,
        right: board.x + 480 * board.scale,
        bottom: board.playerY + 24,
      },
    ];
    assert.ok(board.x >= 0 && board.y >= 0);
    assert.ok(board.x + 480 * board.scale <= width && board.playerY + 24 <= height);
    const area = gameCloseupRegion(gameActorRegion(width, height, blocked));
    assert.ok(area.right - area.left >= 70 && area.bottom - area.top >= 90);
    for (const block of blocked)
      assert.ok(
        area.right <= block.left ||
          area.left >= block.right ||
          area.bottom <= block.top ||
          area.top >= block.bottom,
      );
    const camera = new THREE.PerspectiveCamera(39, width / height, 0.055, 930);
    const center = new THREE.Vector3(0, 0.88, 0);
    const distance = gameCameraDistance(height, area, camera.fov);
    assert.ok(distance < 16, 'closer than the inherited room overview');
    const physicalDistance = Math.min(3.5, distance);
    camera.zoom = physicalDistance / distance;
    camera.position
      .copy(center)
      .add(
        new THREE.Vector3(0.3, 0.18, 1).normalize().multiplyScalar(physicalDistance),
      );
    camera.setViewOffset(
      width,
      height,
      width / 2 - (area.left + area.right) / 2,
      height / 2 - (area.top + area.bottom) / 2,
      width,
      height,
    );
    camera.lookAt(center);
    camera.updateMatrixWorld(true);
    const project = (p) => {
      const s = p.project(camera);
      return { x: ((s.x + 1) * width) / 2, y: ((1 - s.y) * height) / 2 };
    };
    const feet = project(new THREE.Vector3(0, 0.56, 0)),
      head = project(new THREE.Vector3(0, 1.14, 0));
    assert.ok(
      head.y >= area.top && feet.y <= area.bottom,
      JSON.stringify({ area, head, feet }),
    );
    assert.ok(feet.y - head.y >= 65, 'actor remains readable');
    assert.ok(
      project(new THREE.Vector3(0, 0, 0)).y > area.bottom,
      'the closeup crops the legs',
    );
  });
}

test('game presentation turns the model front towards the camera for every Core heading', () => {
  for (const eye of [
    { x: 3, z: 4 },
    { x: -3, z: 4 },
    { x: 3, z: -4 },
    { x: -3, z: -4 },
  ]) {
    const actor = { x: 0, z: 0 },
      yaw = gameFacingYaw(actor, eye);
    assert.ok(Math.abs(Math.sin(yaw) - eye.x / 5) < 1e-10);
    assert.ok(Math.abs(Math.cos(yaw) - eye.z / 5) < 1e-10);
  }
});
