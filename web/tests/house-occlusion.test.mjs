import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HouseOcclusion } from '../src/three/HouseOcclusion.ts';

const camera = new THREE.Vector3(0, 1, 6),
  focus = new THREE.Vector3(0, 1, 0);
function box(name, size, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    new THREE.MeshBasicMaterial(),
  );
  mesh.name = name;
  mesh.position.set(x, y, z);
  return mesh;
}

test('large blockers hide only in the open-house sightline and restore on camera/city changes', () => {
  const world = new THREE.Group(),
    room = new THREE.Group();
  const blocker = box('Large cupboard', [2, 2, 1], 0, 1, 3);
  const behind = box('Behind Aiko', [2, 2, 1], 0, 1, -3);
  const small = box('Cup', [0.15, 0.2, 0.15], 0, 1, 4);
  const floor = box('Ground floor', [10, 0.5, 10], 0, 0.1, 0);
  const hidden = box('Already hidden', [2, 2, 1], 0, 1, 2);
  hidden.visible = false;
  world.add(blocker, behind, small, floor, hidden);
  const cut = new HouseOcclusion(world, [], room);
  cut.update(camera, focus, true);
  assert.equal(blocker.visible, false);
  for (const node of [behind, small, floor])
    assert.equal(node.visible, true, node.name);
  assert.equal(hidden.visible, false);
  cut.restore();
  cut.update(new THREE.Vector3(5, 1, 1), focus, true);
  assert.equal(blocker.visible, true);
  cut.restore();
  cut.update(camera, focus, false);
  assert.equal(blocker.visible, true);
  assert.equal(hidden.visible, false);
});

test('furniture hides as an assembly while structural room floors stay untouched', () => {
  const world = new THREE.Group(),
    room = new THREE.Group(),
    furniture = new THREE.Group();
  furniture.add(
    box('Seat', [1.5, 0.1, 1], 0, 1, 3),
    box('Leg', [0.1, 1, 0.1], 0, 0.5, 3),
  );
  const rug = box('Rug', [3, 0.03, 3], 0, 0, 3);
  furniture.add(rug);
  const floor = box('Parkett', [8, 0.2, 8], 0, 0, 0);
  room.add(furniture, floor);
  const cut = new HouseOcclusion(world, [furniture], room);
  cut.update(camera, focus, true);
  assert.equal(furniture.children[0].visible, false);
  assert.equal(furniture.children[1].visible, false);
  assert.equal(rug.visible, true);
  assert.equal(floor.visible, true);
  cut.restore();
  furniture.position.x = 5;
  cut.update(camera, focus, true);
  assert.equal(furniture.visible, true, 'moving the assembly clears the sightline');
});

for (const id of ['bed', 'sofa']) {
  test(`active ${id} support remains visible while other foreground furniture cuts away`, () => {
    const world = new THREE.Group(), room = new THREE.Group();
    const support = new THREE.Group();
    support.name = id;
    const contactSurface = box('Contact surface', [2, 0.45, 1], 0, 1, 3);
    support.add(contactSurface);
    const other = new THREE.Group();
    const blocker = box('Other furniture', [2, 2, 0.5], 0, 1, 4.5);
    other.add(blocker);
    room.add(support, other);
    const eye = new THREE.PerspectiveCamera(39, 1.5, 0.05, 100);
    eye.position.copy(camera);
    eye.lookAt(focus);
    const cut = new HouseOcclusion(world, [support, other], room);
    // Without a posture the existing generic cutaway still applies.
    cut.update(camera, focus, true);
    assert.equal(contactSurface.visible, false);
    cut.restore();
    // Enter, active and exit all pass the posture's current furniture object.
    cut.update(camera, focus, true, {
      camera: eye, floorElevation: 0, portrait: true,
      supportingFurniture: support,
    });
    assert.equal(contactSurface.visible, true);
    assert.equal(blocker.visible, false);
    cut.restore();
    // Once exit completes, normal camera obstruction behavior returns.
    cut.update(camera, focus, true);
    assert.equal(contactSurface.visible, false);
    cut.restore();
  });
}

test('only the obstructing instance hides and all authored instance transforms return', () => {
  const world = new THREE.Group(),
    room = new THREE.Group();
  const instances = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 2, 1),
    new THREE.MeshBasicMaterial(),
    2,
  );
  const a = new THREE.Matrix4().makeTranslation(0, 1, 3),
    b = new THREE.Matrix4().makeTranslation(4, 1, 3);
  instances.setMatrixAt(0, a);
  instances.setMatrixAt(1, b);
  world.add(instances);
  const cut = new HouseOcclusion(world, [], room),
    m = new THREE.Matrix4();
  cut.update(camera, focus, true);
  instances.getMatrixAt(0, m);
  assert.equal(m.determinant(), 0);
  instances.getMatrixAt(1, m);
  assert.deepEqual(m.elements, b.elements);
  cut.restore();
  instances.getMatrixAt(0, m);
  assert.deepEqual(m.elements, a.elements);
  instances.setMatrixAt(0, new THREE.Matrix4().makeTranslation(5, 1, 3));
  cut.update(camera, focus, true);
  instances.getMatrixAt(0, m);
  assert.equal(m.determinant(), 1);
});

test('unregistered large room props cut away but structural walls keep their own cutaway owner', () => {
  const world = new THREE.Group(),
    room = new THREE.Group();
  const prop = box('Large decorative screen', [2, 2, 0.2], 0, 1, 3);
  const wall = box('Aiko · Innenwand EG · front', [6, 2, 0.2], 0, 1, 4);
  room.add(prop, wall);
  const cut = new HouseOcclusion(world, [], room);
  cut.update(camera, focus, true);
  assert.equal(prop.visible, false);
  assert.equal(wall.visible, true);
  cut.restore();
  assert.equal(prop.visible, true);
});

test('a foreground streetlight clears the open house even when it misses Aiko and the focus ray', () => {
  const world = new THREE.Group(),
    room = new THREE.Group();
  const pole = box('Streetlight', [0.3, 5, 0.3], -2, 2.5, 7);
  const behind = box('Behind the house', [0.3, 5, 0.3], -2, 2.5, -7);
  const ground = box('Ground floor', [20, 0.2, 20], 0, -0.1, 0);
  world.add(pole, behind, ground);
  const eye = new THREE.PerspectiveCamera(39, 1.5, 0.05, 100);
  eye.position.set(0, 4, 12);
  eye.lookAt(0, 1, 0);
  eye.updateMatrixWorld(true);
  const cut = new HouseOcclusion(world, [], room);
  cut.update(eye.position, new THREE.Vector3(0, 1, 0), true);
  assert.equal(pole.visible, true, 'the central focus ray misses the pole');
  cut.restore();
  cut.update(eye.position, new THREE.Vector3(0, 1, 0), true, {
    camera: eye,
    floorElevation: 0,
  });
  assert.equal(pole.visible, false, 'the pole overlaps the open interior');
  assert.equal(behind.visible, true, 'background scenery is preserved');
  assert.equal(ground.visible, true);
  cut.restore();
  assert.equal(pole.visible, true);
});

test('the parts of a large scenery prop disappear together without a floating crossarm', () => {
  const world = new THREE.Group(),
    room = new THREE.Group(),
    pole = new THREE.Group();
  const mast = box('Mast', [0.3, 5, 0.3], -2, 2.5, 7);
  const arm = box('Crossarm', [3, 0.1, 0.1], -2, 4.5, 7);
  pole.add(mast, arm);
  world.add(pole);
  const eye = new THREE.PerspectiveCamera(39, 1.5, 0.05, 100);
  eye.position.set(0, 4, 12);
  eye.lookAt(0, 1, 0);
  eye.updateMatrixWorld(true);
  const cut = new HouseOcclusion(world, [], room);
  cut.update(eye.position, new THREE.Vector3(0, 1, 0), true, {
    camera: eye,
    floorElevation: 0,
  });
  assert.equal(mast.visible, false);
  assert.equal(arm.visible, false);
  cut.restore();
  assert.equal(mast.visible, true);
  assert.equal(arm.visible, true);
});

test('the game portrait protects the whole head/torso even from a leaf between focus rays', () => {
  const world = new THREE.Group(),
    room = new THREE.Group(),
    plant = new THREE.Group();
  const leaf = box('Leaf', [0.05, 0.07, 0.1], 0.16, 1.06, 3);
  plant.add(leaf, box('Plant stem', [0.1, 1, 0.1], 1, 0.5, 3));
  room.add(plant);
  const eye = new THREE.PerspectiveCamera(39, 1.5, 0.05, 100);
  eye.position.copy(camera);
  eye.lookAt(focus);
  eye.updateMatrixWorld(true);
  const cut = new HouseOcclusion(world, [plant], room);
  cut.update(camera, focus, true);
  assert.equal(leaf.visible, true, 'the five focus rays miss the leaf');
  cut.restore();
  cut.update(camera, focus, true, { camera: eye, floorElevation: 0, portrait: true });
  assert.equal(leaf.visible, false, 'the complete portrait volume stays clear');
  cut.restore();
  assert.equal(leaf.visible, true);
});

test('foreground occlusion does not override the floor-wide lowered exterior wall', () => {
  const world = new THREE.Group(),
    room = new THREE.Group(),
    wall = new THREE.Group();
  wall.name = 'Aiko · Abgesenkte Außenwand 0 · front';
  const cap = box('Aiko · Niedrige Außenwand', [3, 0.65, 0.11], 0, 0.325, 3);
  wall.add(cap);
  room.add(wall);
  const cut = new HouseOcclusion(world, [], room);
  cut.update(new THREE.Vector3(0, 0.5, 6), new THREE.Vector3(0, 0.5, 0), true);
  assert.equal(cap.visible, true);
  cut.restore();
  assert.equal(cap.visible, true);
});
