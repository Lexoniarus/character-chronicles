import test from 'node:test';
import assert from 'node:assert/strict';
import { cardHandFrame } from '../src/games/CardHandLayout.ts';
test('large card hands keep every rank in the available width without scrolling', () => {
  for (const width of [96, 180, 320, 520])
    for (let count = 1; count <= 12; count++) {
      const f = cardHandFrame(width, count);
      assert.ok(f.card <= 112 && f.card <= width && f.step >= 0 && f.inset >= 0);
      assert.ok(f.inset + f.card + (count - 1) * f.step <= width + 1e-6);
    }
  const pair = cardHandFrame(240, 2);
  assert.equal(pair.card, 112);
  assert.ok(pair.step >= 112);
});
