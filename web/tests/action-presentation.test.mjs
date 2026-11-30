import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BodyAnimationController } from '../src/three/BodyAnimationController.ts';
import { SceneMotion, SCENE_PRESENTATION_DELAY_MS } from '../src/three/SceneMotion.ts';
import {
  PresentationClock,
  actionRole,
  postureRole,
} from '../src/three/ActionPresentation.ts';

const action = (name, elapsed = 0, duration = null, id = 1) => ({
  id,
  name,
  elapsed,
  duration,
  subject: null,
});
const posture = (phase = 'active') => ({
  id: 3,
  furniture_id: 'sofa',
  kind: 'seat',
  phase,
  elapsed: 0.4,
  duration: phase === 'active' ? null : 1,
});
function fixture() {
  const group = new THREE.Group();
  for (const name of ['hips', 'arm', 'head']) {
    const bone = new THREE.Bone();
    bone.name = name;
    group.add(bone);
  }
  const clip = (name, bone, from, to = from) =>
    new THREE.AnimationClip(name, 1, [
      new THREE.NumberKeyframeTrack(`${bone}.position[y]`, [0, 1], [from, to]),
    ]);
  const role = (name, lower, upper, options = {}) => ({
    clip: new THREE.AnimationClip(name, 1, [
      ...clip(name, 'hips', lower).tracks,
      ...clip(name, 'arm', upper).tracks,
    ]),
    lowerClip: clip(`${name}-lower`, 'hips', lower),
    upperClip: clip(`${name}-upper`, 'arm', upper),
    ...options,
  });
  const roles = {
    sofa_loop: role('sofa_loop', 0.1, 1, { loop: true }),
    throw_item: role('throw_item', 9, 4, { upperBody: true }),
    pick_up: {
      ...role('pick_up', 0, 0, { contactAt: 0.5 }),
      clip: clip('pick_up', 'arm', 0, 10),
    },
    bed_loop: role('bed_loop', 0.5, 2, { loop: true, fullBody: true }),
    'rps-paper': role('paper', 0, 6, { loop: true, upperBody: true }),
    shuffle_cards: role('shuffle', 0, 7, { upperBody: true }),
    eat: role('eat', 0, 3, { mouthAt: [0.2, 0.5, 0.8] }),
  };
  const controller = new BodyAnimationController(
    group,
    clip('idle', 'hips', 0),
    undefined,
    undefined,
    roles,
  );
  const settle = () => {
    for (let i = 0; i < 4; i++) controller.update(0.1);
  };
  return { group, controller, settle };
}

test('Core presentation time extrapolates only a quarter second and resynchronizes', () => {
  const clock = new PresentationClock();
  clock.receive('1:eat', 2, 7.42);
  clock.advance(10);
  assert.equal(clock.elapsed, 2.25);
  clock.receive('1:eat', 4.2, 7.42);
  assert.equal(clock.elapsed, 4.2);
  clock.receive('2:eat', 0, 7.42);
  assert.equal(clock.elapsed, 0);
  clock.receive('2:eat', 7.4, 7.42);
  clock.advance(1);
  assert.equal(clock.elapsed, 7.42);
  assert.equal(actionRole({ ...action('eat'), subject: { use: 'drink' } }), 'drink');
  assert.equal(postureRole(posture()), 'sofa_loop');
  assert.equal(
    actionRole({ ...action('hold_item'), subject: { visual_state: 'open_reading' } }),
    'read',
  );
  assert.equal(
    actionRole({ ...action('hold_item'), subject: { visual_state: 'half_open' } }),
    'hold_item',
  );
});

test('linear enter/exit clips and confirmed roots display the same delayed Core instant between snapshots', () => {
  for (const furniture of ['sofa', 'bed'])
    for (const phase of ['enter', 'exit']) {
      const group = new THREE.Group(),
        bone = new THREE.Bone();
      bone.name = 'hips';
      group.add(bone);
      const reverse = phase === 'exit',
        value = (elapsed) => (reverse ? 1 - elapsed : elapsed);
      const clip = new THREE.AnimationClip(`${furniture}_${phase}`, 1, [
        new THREE.NumberKeyframeTrack('hips.position[y]', [0, 1], [value(0), value(1)]),
      ]);
      const controller = new BodyAnimationController(
        group,
        new THREE.AnimationClip('Idle', 1, []),
        undefined,
        undefined,
        {
          [clip.name]: {
            clip,
            upperClip: clip,
            lowerClip: clip,
            fullBody: furniture === 'bed',
          },
        },
      );
      const root = new SceneMotion();
      for (const elapsed of [0.2, 0.3, 0.4]) {
        root.receive(
          { x: 0, z: 0, elevation: value(elapsed) },
          [],
          1000 + elapsed * 1000,
        );
        controller.receive(action('idle'), {
          id: 1,
          furniture_id: furniture,
          kind: furniture === 'bed' ? 'bed' : 'seat',
          phase,
          elapsed,
          duration: 1,
        });
        if (elapsed < 0.4) controller.update(0.1);
      }
      const frameTime = 1450,
        frameDelta = 0.05;
      controller.update(frameDelta);
      const displayed = root.sample(frameTime);
      const expectedCoreElapsed = 0.4 + frameDelta - SCENE_PRESENTATION_DELAY_MS / 1000;
      assert.ok(Math.abs(displayed.elevation - value(expectedCoreElapsed)) < 1e-8);
      assert.ok(
        Math.abs(bone.position.y - displayed.elevation) < 1e-6,
        `${furniture}_${phase}: body ${bone.position.y} vs root ${displayed.elevation}`,
      );
      controller.dispose();
    }
});

test('Core elapsed time samples the real action and a new identity restarts it', () => {
  const { group, controller, settle } = fixture();
  controller.receive(action('pick_up', 1, 2));
  settle();
  assert.ok(Math.abs(group.getObjectByName('arm').position.y - 6.25) < 1e-5);
  assert.equal(controller.presentation, 'pick_up');
  assert.ok(controller.contactWeight > 0);
  controller.receive(action('pick_up', 0, 2, 2));
  controller.update(0.01);
  assert.ok(group.getObjectByName('arm').position.y < 0.1);
  controller.receive(action('idle', 0, null, 3));
  settle();
  assert.equal(controller.presentation, 'Idle');
  assert.equal(controller.contactWeight, 0);
  controller.dispose();
});

test('mouth contact envelope samples Core bite presentation time and is inert outside consumption', () => {
  const { controller } = fixture();
  controller.receive(action('eat', 1, 2));
  assert.equal(
    controller.consumeWeight,
    1,
    'Core midpoint maps to actual clip bite at .5s',
  );
  controller.receive(action('eat', 0, 2));
  assert.ok(controller.consumeWeight < 1);
  controller.receive(action('hold_item', 1, 2));
  assert.equal(controller.consumeWeight, 0);
  controller.dispose();
});

test('game gestures keep the calibrated seated lower body through result and interruption', () => {
  const { group, controller, settle } = fixture();
  controller.receive(action('throw_item', 0.3, 2.5), posture());
  settle();
  assert.ok(Math.abs(group.getObjectByName('hips').position.y - 0.1) < 1e-6);
  assert.ok(Math.abs(group.getObjectByName('arm').position.y - 4) < 1e-6);
  assert.equal(controller.presentation, 'sofa_loop + throw_item');
  controller.receive(action('idle'), posture(), {
    id: 'rock_paper_scissors',
    aiko: 'paper',
  });
  settle();
  assert.equal(controller.presentation, 'sofa_loop + rps-paper');
  assert.ok(Math.abs(group.getObjectByName('arm').position.y - 6) < 1e-6);
  controller.receive(action('idle'), posture());
  settle();
  assert.ok(
    Math.abs(group.getObjectByName('arm').position.y - 1) < 1e-6,
    'overlay does not survive a cancelled game',
  );
  controller.receive(action('idle'), {
    ...posture(),
    furniture_id: 'bed',
    kind: 'bed',
  });
  settle();
  assert.equal(controller.bodyOwnsHead, true);
  controller.receive(action('idle'));
  settle();
  assert.equal(controller.bodyOwnsHead, false);
  controller.dispose();
});

test('only blackjack shuffle contextualizes attack and missing roles are explicit', () => {
  const { controller, settle } = fixture();
  controller.receive(action('attack'), posture(), {
    id: 'blackjack',
    props: { motion: { kind: 'shuffle' } },
  });
  settle();
  assert.equal(controller.presentation, 'sofa_loop + shuffle_cards');
  controller.receive(action('attack'), posture(), { id: 'quiz' });
  settle();
  assert.match(controller.presentation, /Nicht verfügbar: attack/);
  controller.dispose();
});
