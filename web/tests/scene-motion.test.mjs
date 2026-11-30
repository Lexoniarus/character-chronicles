import test from 'node:test';
import assert from 'node:assert/strict';
import { SceneMotion } from '../src/three/SceneMotion.ts';

test('3D interpolation follows the confirmed corner and holds on late updates', () => {
  const motion = new SceneMotion();
  motion.receive({ x: 0, z: 0, elevation: 0 }, [], 0);
  motion.receive({ x: 1, z: 1, elevation: 0 }, [{ x: 1, z: 0, elevation: 0 }], 100);
  assert.deepEqual(motion.sample(150), {
    x: 1,
    z: 0,
    elevation: 0,
    heading: Math.PI / 2,
  });
  assert.deepEqual(motion.sample(10000), { x: 1, z: 1, elevation: 0 });
});

test('3D interpolation follows the actual stair height and rejects stale samples', () => {
  const motion = new SceneMotion();
  motion.receive({ x: -3.51, z: 3.24, elevation: 0 }, [], 0);
  motion.receive({ x: -3.51, z: -1.34, elevation: 2.295 }, [], 100);
  const sample = motion.sample(150);
  assert.equal(sample.elevation, 2.295 / 2);
  assert.ok(Math.abs(sample.z - 0.95) < 1e-8);
  motion.receive({ x: 999, z: 999, elevation: 999 }, [], 50);
  assert.equal(motion.sample(1000).elevation, 2.295);
});
