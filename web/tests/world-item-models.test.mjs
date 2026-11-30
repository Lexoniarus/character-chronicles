import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WorldItems } from '../src/three/WorldItems.ts';

const item = (id, state = 'resting') => ({
  instance_id: id,
  definition_id: 'apple',
  revision: 1,
  state,
  position: { x: 2, height: 0 },
});
const snapshot = (objects, extra = {}) => ({
  objects,
  room: { pet: { x: 0, depth: 0 } },
  scene: { action: { id: 1, name: 'idle', elapsed: 0, duration: null, subject: null } },
  ...extra,
});
function fixture(loader, states, gripRotation, modelOptions = {}) {
  const room = new THREE.Group();
  room.position.set(3, 0.2, -1);
  room.rotation.y = 0.5;
  const hand = {
    position: new THREE.Vector3(1, 1, 1),
    quaternion: new THREE.Quaternion(),
  };
  const leftHand = {
    position: new THREE.Vector3(-1, 1, 1),
    quaternion: new THREE.Quaternion(),
  };
  const source = new THREE.Group(),
    texture = new THREE.Texture();
  const geometry = new THREE.BoxGeometry(0.1, 0.1, 0.1),
    material = new THREE.MeshStandardMaterial({ map: texture });
  source.add(new THREE.Mesh(geometry, material));
  const calls = [],
    disposed = { geometry: 0, material: 0, texture: 0 };
  for (const [name, value] of Object.entries({ geometry, material, texture }))
    value.addEventListener('dispose', () => disposed[name]++);
  const drag = { active: false };
  const world = new WorldItems(
    room,
    {
      scene3d: {
        items: {
          apple: {
            model: 'apple.glb',
            grip: [0, 0.03, 0],
            states,
            gripRotation,
            ...modelOptions,
          },
        },
      },
    },
    'https://local.test/',
    (p, y = 0) => new THREE.Vector3(p.x, y, p.depth),
    () => 4,
    () => drag,
    (side) => (side === 'left' ? leftHand : hand),
    loader ??
      (async (url) => {
        calls.push(url);
        return source;
      }),
  );
  return { world, room, hand, leftHand, source, calls, drag, disposed };
}
test('actual model instances have independent identity, shared resources and floor/drag filtering', async () => {
  const { world, calls, room, drag, disposed } = fixture();
  await world.update(snapshot([item('one'), item('two')]));
  assert.equal(calls.length, 1);
  const one = world.getObject('one'),
    two = world.getObject('two');
  assert.notEqual(one, two);
  assert.equal(one.children[0].children[0].userData.instance, 'one');
  assert.equal(two.children[0].children[0].userData.instance, 'two');
  assert.deepEqual(one.position.toArray(), [2, 0, 4]);
  world.setFloorFilter(() => false);
  assert.equal(one.visible, false);
  world.setFloorFilter(() => true);
  drag.instance = 'one';
  world.refreshVisibility();
  assert.equal(one.visible, false);
  assert.equal(two.visible, true);
  await world.update(snapshot([item('two')]));
  assert.equal(world.getObject('one'), undefined);
  assert.equal(
    disposed.geometry,
    0,
    'removing a clone preserves cached shared geometry',
  );
  world.destroy();
  world.destroy();
  await Promise.resolve();
  assert.equal(room.children.length, 0);
  assert.deepEqual(disposed, { geometry: 1, material: 1, texture: 1 });
});
test('held model grip follows this frame raw hand pose without another Core snapshot', async () => {
  const { world, hand } = fixture();
  await world.update(snapshot([item('one', 'pet_held')]));
  const object = world.getObject('one'),
    grip = new THREE.Vector3(0, 0.03, 0);
  assert.ok(object.localToWorld(grip.clone()).distanceTo(hand.position) < 1e-8);
  hand.position.set(4, 2, -3);
  hand.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.8);
  world.refreshTransforms();
  assert.ok(object.localToWorld(grip.clone()).distanceTo(hand.position) < 1e-8);
  assert.ok(
    object.getWorldQuaternion(new THREE.Quaternion()).angleTo(hand.quaternion) < 1e-7,
  );
  world.destroy();
});
test('model-local grip rotation aligns a held prop without changing the ground pose or its contact point', async () => {
  const holdHand = new THREE.Quaternion(
    -0.075985626,
    0.159078755,
    0.785433962,
    0.593307381,
  ).normalize();
  const alignment = holdHand.clone().invert();
  const { world, hand } = fixture(undefined, undefined, alignment.toArray());
  hand.quaternion.copy(holdHand);
  await world.update(snapshot([item('held', 'pet_held'), item('floor')]));
  const held = world.getObject('held'),
    ground = world.getObject('floor');
  assert.ok(
    held.getWorldQuaternion(new THREE.Quaternion()).angleTo(new THREE.Quaternion()) <
      1e-7,
  );
  assert.ok(
    held.localToWorld(new THREE.Vector3(0, 0.03, 0)).distanceTo(hand.position) < 1e-8,
  );
  assert.ok(
    ground.quaternion.angleTo(new THREE.Quaternion()) < 1e-7,
    'floor item remains in its authored upright basis',
  );
  hand.quaternion.premultiply(
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7),
  );
  world.refreshTransforms();
  const expected = hand.quaternion.clone().multiply(alignment);
  assert.ok(held.getWorldQuaternion(new THREE.Quaternion()).angleTo(expected) < 1e-7);
  assert.ok(
    held.localToWorld(new THREE.Vector3(0, 0.03, 0)).distanceTo(hand.position) < 1e-8,
  );
  world.destroy();
});
test('consumed item retains only a cosmetic mesh with no stock or hit-test resurrection', async () => {
  const { world } = fixture();
  const data = snapshot([item('one', 'consumed')], {
    scene: {
      action: {
        id: 9,
        name: 'eat',
        elapsed: 3,
        duration: 7.42,
        subject: {
          instance_id: 'one',
          definition_id: 'apple',
          kind: 'world',
          use: 'eat',
          position: null,
        },
      },
    },
  });
  const before = JSON.stringify(data);
  await world.update(data);
  assert.equal(world.getObject('one'), undefined);
  const cosmetic = world.getObject('__consumption_visual');
  assert.ok(cosmetic);
  cosmetic.traverse((object) => {
    assert.equal(object.userData.instance, undefined);
    assert.equal(object.userData.cosmetic, true);
  });
  assert.equal(JSON.stringify(data), before);
  await world.update(snapshot([]));
  assert.equal(world.getObject('__consumption_visual'), undefined);
  world.destroy();
});

test('read grip follows both actual palms while orientation comes from the authored right basis', async () => {
  const { world, hand, leftHand } = fixture(undefined, undefined, undefined, {
    actionGrips: {
      read: { hand: 'both', grip: [0, 0.05, 0], gripRotation: [0, 0, 0, 1] },
    },
  });
  hand.position.set(0.15, 1.09, 0.28);
  leftHand.position.set(-0.15, 1.09, 0.28);
  hand.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.4);
  leftHand.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.8);
  await world.update(
    snapshot([item('book', 'pet_held')], {
      scene: {
        action: {
          id: 1,
          name: 'hold_item',
          subject: {
            instance_id: 'book',
            definition_id: 'apple',
            use: 'hold',
            visual_state: 'open_reading',
          },
        },
      },
    }),
  );
  const book = world.getObject('book'),
    point = new THREE.Vector3(0, 0.05, 0);
  assert.ok(
    book.localToWorld(point.clone()).distanceTo(new THREE.Vector3(0, 1.09, 0.28)) <
      1e-8,
  );
  assert.ok(
    book.getWorldQuaternion(new THREE.Quaternion()).angleTo(hand.quaternion) < 1e-7,
  );
  hand.position.x += 0.05;
  leftHand.position.y += 0.02;
  world.refreshTransforms();
  assert.ok(
    book
      .localToWorld(point.clone())
      .distanceTo(hand.position.clone().add(leftHand.position).multiplyScalar(0.5)) <
      1e-8,
  );
  world.destroy();
});

test('edible use point reaches the supplied actual mouth without moving World stock or emitting an event', async () => {
  const { world, hand } = fixture(undefined, undefined, undefined, {
    usePoint: [0, 0.1, 0.02],
  });
  const data = snapshot([item('food', 'pet_held')], {
    scene: {
      action: {
        id: 4,
        name: 'eat',
        subject: {
          instance_id: 'food',
          definition_id: 'apple',
          kind: 'world',
          use: 'eat',
        },
      },
    },
  });
  const before = JSON.stringify(data);
  await world.update(data);
  hand.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.6);
  const mouth = new THREE.Vector3(0.03, 1.27, 0.16),
    target = world.mouthContactTarget(mouth, hand);
  hand.position.copy(target);
  world.refreshTransforms();
  assert.ok(world.usePosition().distanceTo(mouth) < 1e-8);
  assert.equal(JSON.stringify(data), before);
  assert.equal(world.getObject('food').userData.instance, 'food');
  world.destroy();
});
test('contact uses actual ground grip and remains stable across attachment', async () => {
  const { world } = fixture();
  const action = {
    id: 2,
    name: 'pick_up',
    subject: {
      instance_id: 'one',
      definition_id: 'apple',
      position: { x: 2, elevation: 0, z: 4 },
    },
  };
  await world.update(snapshot([item('one')], { scene: { action } }));
  const target = world.contactTarget();
  assert.ok(
    target.distanceTo(
      world.getObject('one').localToWorld(new THREE.Vector3(0, 0.03, 0)),
    ) < 1e-8,
  );
  await world.update(snapshot([item('one', 'pet_held')], { scene: { action } }));
  assert.ok(world.contactTarget().distanceTo(target) < 1e-8);
  world.destroy();
});
test('destroy while model is loading releases source once and never installs it', async () => {
  let resolve;
  const deferred = new Promise((done) => {
    resolve = done;
  });
  const { world, source, disposed, room } = fixture(() => deferred);
  const updating = world.update(snapshot([item('one')]));
  world.destroy();
  resolve(source);
  await updating;
  await Promise.resolve();
  assert.equal(room.children.length, 0);
  assert.deepEqual(disposed, { geometry: 1, material: 1, texture: 1 });
});

test('Core book visual state swaps only its held mesh and reuses cached variants on closing', async () => {
  const calls = [];
  const { world } = fixture(
    async (url) => {
      calls.push(url);
      const group = new THREE.Group();
      group.name = url;
      return group;
    },
    { half_open: 'half.glb', open_reading: 'open.glb', carry_closed: 'apple.glb' },
  );
  const state = (visual_state) =>
    snapshot([item('book', 'pet_held'), item('other')], {
      scene: {
        action: {
          id: 3,
          name: 'hold_item',
          elapsed: 1,
          duration: null,
          subject: {
            instance_id: 'book',
            definition_id: 'apple',
            kind: 'world',
            use: 'hold',
            visual_state,
          },
        },
      },
    });
  await world.update(state('carry_closed'));
  assert.match(world.getObject('book').children[0].name, /apple.glb$/);
  await world.update(state('half_open'));
  assert.match(world.getObject('book').children[0].name, /half.glb$/);
  await world.update(state('open_reading'));
  assert.match(world.getObject('book').children[0].name, /open.glb$/);
  assert.match(world.getObject('other').children[0].name, /apple.glb$/);
  await world.update(state('half_open'));
  await world.update(state('carry_closed'));
  assert.equal(calls.length, 3);
  assert.equal(world.getObject('book').children[0].userData.instance, 'book');
  world.destroy();
});
