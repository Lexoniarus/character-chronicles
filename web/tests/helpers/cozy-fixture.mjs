import * as THREE from 'three';
import {
  MAISONETTE_PLAN as plan,
  FURNITURE_PHYSICAL_HEIGHTS as heights,
} from '../../src/three/maisonette/MaisonettePlan.ts';
import { buildMaisonetteRoom } from '../../src/three/MaisonetteRoom.ts';

/** Test-only resource closure; no purchased source is needed in public CI. */
export function furnitureFixture() {
  const source = new THREE.Group();
  for (const item of plan.furniture) {
    const swap = item.front === '+x' || item.front === '-x';
    const width = item.size[swap ? 1 : 0];
    const depth = item.size[swap ? 0 : 1];
    const height = heights[item.id];
    const group = new THREE.Group();
    group.name = item.id;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial(),
    );
    mesh.position.y = height / 2;
    group.add(mesh);
    if (item.id === 'bath_sink') {
      const mirror = new THREE.Group();
      mirror.name = 'test-mirror';
      mirror.userData.wallAttachment = 'east';
      group.add(mirror);
    }
    source.add(group);
  }
  const clock = new THREE.Group();
  clock.name = 'wall_clock';
  source.add(clock);
  return source;
}

export function fixtureRoom() {
  const room = buildMaisonetteRoom();
  room.installFurniture(furnitureFixture());
  return room;
}
