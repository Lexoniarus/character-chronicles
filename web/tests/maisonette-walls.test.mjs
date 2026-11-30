import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fixtureRoom as buildMaisonetteRoom } from './helpers/cozy-fixture.mjs';
import {
  MAISONETTE_PLAN as plan,
  MAISONETTE_STAIR as stair,
} from '../src/three/maisonette/MaisonettePlan.ts';
import {
  CUTAWAY_HEIGHT,
  DollhouseView,
  visibleOnFloor,
} from '../src/three/maisonette/DollhouseView.ts';
import { stairPoint } from '../src/three/maisonette/StairProjection.ts';

const partition = (room, id) =>
  room.root
    .getObjectByName('Aiko · Raumtrennwand ' + id)
    .getObjectByName('Aiko · Trennwand volle Höhe');

test('upper-floor cutaways always keep the four lower outside walls closed', () => {
  const room = buildMaisonetteRoom();
  room.setFloorView(1);
  for (const [x, z] of [
    [9, 11],
    [-9, -11],
    [9, -11],
    [-9, 11],
  ]) {
    room.updateCameraWalls(
      new THREE.Vector3(x, 9, z),
      18,
      new THREE.Vector3(0, 3.1, 0),
    );
    for (const side of ['front', 'back', 'east', 'west'])
      assert.equal(
        room.root.getObjectByName('Aiko · Innenwand EG · ' + side).visible,
        true,
      );
  }
});

test('automatic dollhouse view lowers every inner wall on the selected floor independently of room focus', () => {
  const room = buildMaisonetteRoom();
  room.setFloorView(1);
  for (const focus of [new THREE.Vector3(0, 3.1, -3), new THREE.Vector3(0, 3.1, 0)]) {
    room.updateCameraWalls(new THREE.Vector3(9, 9, 11), 18, focus);
    for (const wall of plan.walls) {
      const group = room.root.getObjectByName('Aiko · Raumtrennwand ' + wall.id);
      assert.equal(
        group.getObjectByName('Aiko · Trennwand volle Höhe').visible,
        wall.floor !== 1,
        wall.id,
      );
      assert.equal(
        group.getObjectByName('Aiko · Trennwand abgesenkt').visible,
        wall.floor === 1,
        wall.id,
      );
    }
    const low = room.root
      .getObjectByName('Aiko · Raumtrennwand U-hall-office')
      .getObjectByName('Aiko · Trennwand abgesenkt');
    room.root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(low);
    assert.ok(Math.abs(bounds.max.y - (plan.floorRise + CUTAWAY_HEIGHT)) < 1e-6);
  }
});

test('the camera-facing exterior lowers with solid caps while the rear stays full height', () => {
  const room = buildMaisonetteRoom();
  room.updateCameraWalls(new THREE.Vector3(9, 9, 11), 18, new THREE.Vector3());
  for (const side of ['front', 'east', 'back', 'west']) {
    const lowered = ['front', 'east'].includes(side);
    assert.equal(
      room.root.getObjectByName('Aiko · Innenwand EG · ' + side).visible,
      !lowered,
    );
    const low = room.root.getObjectByName('Aiko · Abgesenkte Außenwand 0 · ' + side);
    assert.equal(low.visible, lowered);
    const bounds = new THREE.Box3().setFromObject(low);
    assert.ok(Math.abs(bounds.max.y - CUTAWAY_HEIGHT) < 1e-6);
  }
  room.setInteriorWallMode('full');
  room.updateCameraWalls(new THREE.Vector3(9, 9, 11), 18, new THREE.Vector3());
  for (const side of ['front', 'east', 'back', 'west'])
    assert.equal(
      room.root.getObjectByName('Aiko · Innenwand EG · ' + side).visible,
      true,
    );
});

test('bearing hysteresis prevents wall toggling near edge-on angles and is zoom-independent', () => {
  const view = new DollhouseView();
  view.update(0.3, 1);
  assert.equal(view.lowered('east'), true);
  view.update(0.18, 1);
  assert.equal(view.lowered('east'), true);
  view.update(18, 100);
  assert.equal(view.lowered('east'), true);
  view.update(0.1, 1);
  assert.equal(view.lowered('east'), false);
  view.update(-0.18, 1);
  assert.equal(view.lowered('west'), false);
  view.update(-0.3, 1);
  assert.equal(view.lowered('west'), true);
  assert.equal(view.lowered('front'), true);
  assert.equal(view.lowered('back'), false);
});

test('actor and item presentation can exclude the other floor without changing spatial data', () => {
  for (const [height, floor] of [
    [0, 0],
    [2.55, 1],
    [0.7, 0],
    [1.9, 1],
  ]) {
    assert.equal(visibleOnFloor(height, floor, 2.55), true);
    assert.equal(visibleOnFloor(height, 1 - floor, 2.55), false);
  }
});

test('the office has one hall door with free real chair bounds in front of the desk', () => {
  const room = buildMaisonetteRoom();
  room.root.updateMatrixWorld(true);
  const walls = plan.walls.filter((w) => w.id === 'U-hall-office');
  assert.equal(walls.length, 1);
  assert.equal(walls[0].openings.length, 1);
  const chair = new THREE.Box3().setFromObject(
    room.editableFurniture.get('desk_chair'),
  );
  assert.ok(-0.765 - chair.max.z > 0.9, 'chair clears the door and front wall');
  assert.ok(chair.min.x > -1.385 && chair.max.x < 1.385);
  const desk = room.editableFurniture.get('desk');
  assert.equal(
    desk.getObjectByName('Aiko · Schreibtischstuhl'),
    undefined,
    'no second baked-in chair',
  );
  assert.equal(plan.furniture.find((item) => item.id === 'desk').surfaceHeight, 0.75);
  assert.equal(desk.userData.source, 'cozy-interiors');
});

test('lower partitions stay full upstairs and wall-mounted clock follows its lowered wall', () => {
  const room = buildMaisonetteRoom();
  room.setFloorView(1);
  room.updateCameraWalls(
    new THREE.Vector3(-5, 3.4, -2),
    5,
    new THREE.Vector3(0, 3.4, -2),
  );
  assert.equal(partition(room, 'G-stair-kitchen').visible, true);
  const officeWall = partition(room, 'U-stair-office');
  assert.equal(officeWall.visible, false);
  assert.ok(officeWall.getObjectByName('Aiko · Wanduhr mit Zeigern'));
  room.setExteriorView(true);
  room.updateCameraWalls(new THREE.Vector3(-5, 3.4, -2), 5);
  assert.equal(officeWall.visible, true);
});

test('bought bathroom mirror hides with its mounting wall', () => {
  const room = buildMaisonetteRoom();
  const sink = room.editableFurniture.get('bath_sink');
  assert.equal(sink.userData.front, '-x');
  room.setFloorView(1);
  room.updateCameraWalls(new THREE.Vector3(9, 9, 11), 18, new THREE.Vector3(0, 3, 0));
  assert.equal(sink.getObjectByName('test-mirror').visible, false);
  room.updateCameraWalls(new THREE.Vector3(-9, 9, -11), 18, new THREE.Vector3(0, 3, 0));
  assert.equal(sink.getObjectByName('test-mirror').visible, true);
});

test('all reserved bought furniture bounds stay inside their authored room', () => {
  const room = buildMaisonetteRoom();
  room.root.updateMatrixWorld(true);
  for (const item of plan.furniture) {
    const b = new THREE.Box3().setFromObject(room.editableFurniture.get(item.id));
    const region = plan.rooms.find((r) => r.id === item.room).bounds;
    assert.ok(
      b.min.x >= region[0] - 1e-6 &&
        b.max.x <= region[1] + 1e-6 &&
        b.min.z >= region[2] - 1e-6 &&
        b.max.z <= region[3] + 1e-6,
      item.id,
    );
    assert.ok(Math.abs(b.max.x - b.min.x - item.size[0]) < 1e-6, item.id + ' width');
    assert.ok(Math.abs(b.max.z - b.min.z - item.size[1]) < 1e-6, item.id + ' depth');
    assert.ok(b.max.y < plan.shell.topY, item.id + ' headroom');
  }
  const sofa = new THREE.Box3().setFromObject(room.editableFurniture.get('sofa'));
  const table = new THREE.Box3().setFromObject(
    room.editableFurniture.get('coffee_table'),
  );
  assert.ok(table.min.x - sofa.max.x >= 0.7, 'sofa approach clears both furniture');
  for (const id of ['Aiko · Buch auf Couchtisch', 'Aiko · Teetasse'])
    assert.equal(room.root.getObjectByName(id), undefined);
});

test('every facade window belongs to its room rather than crossing a divider', () => {
  for (const opening of plan.openings) {
    for (const wall of plan.walls.filter(
      (w) => w.floor === opening.floor && w.axis === 'x',
    )) {
      const meets =
        (opening.wall === 'back' && wall.from <= plan.bounds[2]) ||
        (opening.wall === 'front' && wall.to >= plan.bounds[3]);
      if (meets)
        assert.ok(
          wall.at <= opening.center - opening.width / 2 - 0.065 ||
            wall.at >= opening.center + opening.width / 2 + 0.065,
          opening.id,
        );
    }
  }
});

test('the upper slab leaves both flights and the intermediate landing open', () => {
  const room = buildMaisonetteRoom();
  room.setFloorView(1);
  room.root.updateMatrixWorld(true);
  const slabs = [];
  room.root.traverse((o) => {
    if (o.name === 'Aiko · Decke über Erdgeschoss') slabs.push(o);
  });
  const ray = new THREE.Raycaster(
    new THREE.Vector3(-2.75, 4, -2),
    new THREE.Vector3(0, -1, 0),
  );
  assert.equal(ray.intersectObjects(slabs).length, 0);
  ray.ray.origin.set(0, 4, 0);
  assert.ok(ray.intersectObjects(slabs).length > 0);
});

test('presentation follows the exported U-stair corners without a straight shortcut', () => {
  const lengths = stair.path
    .slice(1)
    .map((p, i) =>
      Math.hypot(
        p.x - stair.path[i].x,
        p.z - stair.path[i].z,
        p.elevation - stair.path[i].elevation,
      ),
    );
  const total = lengths.reduce((a, b) => a + b, 0);
  let distance = 0;
  for (let i = 0; i < stair.path.length; i++) {
    const actual = stairPoint(stair, distance / total),
      expected = stair.path[i];
    for (const key of ['x', 'z', 'elevation'])
      assert.ok(Math.abs(actual[key] - expected[key]) < 1e-9);
    distance += lengths[i] ?? 0;
  }
});
