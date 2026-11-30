import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneItemSize } from '../src/three/ItemPresentation.ts';

test('a high-resolution chip retains its authored display size rather than becoming actor-sized', () => {
  const chip = sceneItemSize({ dimensions: [512, 512], size: 64 }, 400);
  assert.ok(Math.abs(chip[0] - 0.1824) < 1e-9);
  assert.equal(chip[0], chip[1]);
  assert.ok(chip[0] < 1.14 / 4);
});
test('book world zoom is shared by the 3D item and the drag preview size', () => {
  const item = { dimensions: [120, 180], worldZoom: 0.5 };
  const small = sceneItemSize(item, 400),
    normal = sceneItemSize({ ...item, worldZoom: 1 }, 400);
  assert.equal(small[0], normal[0] / 2);
  assert.equal(small[1], normal[1] / 2);
});
