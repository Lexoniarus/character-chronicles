import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { HousePresentationPolicy } from '../src/three/HousePresentationPolicy.ts';
import { MAISONETTE_PLAN as plan } from '../src/three/maisonette/MaisonettePlan.ts';
import { HouseOcclusion } from '../src/three/HouseOcclusion.ts';
import { buildDistantLandscape } from '../src/three/vendor/v37/vendor/sakura-crossing/world/distantLandscape.js';

test('house distance uses physical sides and height with 5/7 m hysteresis', () => {
  const policy = new HousePresentationPolicy();
  const at = (distance) => new Vector3(plan.shell.halfWidth + distance, 1, 0);
  assert.equal(policy.update(at(6)), false);
  assert.equal(policy.update(at(5)), true);
  assert.equal(policy.update(at(7)), true);
  assert.equal(policy.update(at(7.01)), false);
  assert.equal(policy.update(at(6)), false);
  assert.equal(policy.update(new Vector3(0, plan.shell.topY + 5, 0)), true);
  assert.equal(policy.update(new Vector3(0, plan.shell.topY + 7.1, 0)), false);
  assert.equal(policy.update(new Vector3(0, 2.55, 0)), true);
});

test('original mountain panorama remains visible in the formerly failing distant sightline', () => {
  const scenery = new Scene(),
    mountain = buildDistantLandscape(scenery),
    room = new Group();
  room.position.set(-37, 0, -13.6);
  room.updateMatrixWorld(true);
  const cut = new HouseOcclusion(scenery, [], room);
  const eye = new PerspectiveCamera(39, 1.6, 0.055, 930);
  const focus = room.position.clone().add(new Vector3(0, 1.4, 0));
  for (const distance of [10, 30, 80, 200])
    for (const angle of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
      eye.position
        .copy(focus)
        .add(
          new Vector3(
            Math.sin(angle) * distance,
            distance * 0.4,
            Math.cos(angle) * distance,
          ),
        );
      eye.lookAt(focus);
      eye.updateMatrixWorld(true);
      cut.update(eye.position, focus, true, { camera: eye, floorElevation: 0 });
      assert.equal(mountain.children[0].visible, true);
      cut.restore();
    }
});
