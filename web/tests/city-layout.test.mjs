import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { cityConnectivity } from './helpers/city-walkability.mjs';
import { renderedPavingConnectivity } from './helpers/city-rendered-paving.mjs';
import { collectCityAccess } from '../src/three/vendor/v37/vendor/sakura-crossing/world/cityAccess.js';
import { cutRectangle } from '../src/three/vendor/v37/vendor/sakura-crossing/world/cityGeometry.js';
import * as THREE from 'three';
import {
  centerX,
  groundY,
} from '../src/three/vendor/v37/vendor/sakura-crossing/world/street.js';
import {
  MAIN_STREET,
  CITY_PARCELS,
  HILL_ACCESS,
  PIER,
  ROAD_TUNNEL,
  onCityPier,
} from '../src/three/vendor/v37/vendor/sakura-crossing/world/cityLayoutPlan.js';

// Canvas textures are authored on CPU; WebGL is covered by the separate visual
// check. Capture protected builders only in this test, without runtime hashing.
const context = new Proxy(
  {
    measureText: (text) => ({ width: String(text).length * 16 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (x, y, w, h) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
  },
  { get: (object, key) => (key in object ? object[key] : () => {}) },
);
globalThis.document = {
  createElement: () => ({
    width: 128,
    height: 128,
    style: {},
    getContext: () => context,
    toDataURL: () => '',
  }),
};
registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (url.endsWith('/sakura-crossing/world/index.js'))
      result.source =
        String(result.source)
          .replace(
            'buildSchool(ctx),',
            "capture(ctx, () => buildSchool(ctx), 'school'),",
          )
          .replace(
            'const crossing = buildRailway(ctx, { flatWorld });',
            "const crossing = capture(ctx, () => buildRailway(ctx, { flatWorld }), 'railway');",
          )
          .replace(
            'const train = buildTrain(ctx);',
            "const train = capture(ctx, () => buildTrain(ctx), 'train');",
          ) +
        `
function capture(ctx, build, id) {
  const n = ctx.root.children.length, c = ctx.colliders.length;
  const result = build();
  for (const o of ctx.root.children.slice(n)) o.userData.protected = id;
  (ctx.root.userData.protected ??= {})[id] = { colliders: ctx.colliders.slice(c).map(v => ({ ...v })) };
  return result;
}`;
    return result;
  },
});
const { buildWorld } =
  await import('../src/three/vendor/v37/vendor/sakura-crossing/world/index.js');
const world = buildWorld(new THREE.Scene(), { projection: 'flat' });
world.root.updateMatrixWorld(true);

test('the built city reserves full street/sidewalk corridors and all relocated entrances', () => {
  assert.deepEqual(world.root.userData.cityRelayout.conflicts, []);
  assert.deepEqual(world.root.userData.cityDecorationConflicts ?? [], []);
  assert.equal(world.residentialHomes.size, 24);
  assert.deepEqual(
    [22, 23, 24, 26, 27].map((id) => {
      const h = world.residentialHomes.get(id);
      return [id, h.x, h.z, h.face];
    }),
    [
      [22, -11, 23.2, 'x+'],
      [23, -12.2, 33.5, 'x+'],
      [24, -13.5, 43, 'x+'],
      [26, 8.9, 29.6, 'x-'],
      [27, 7.4, 38.5, 'x-'],
    ],
  );
  for (const id of [
    'uramachi-nagaya-8931',
    'nanachome-corp-7811',
    'nanachome-attic-7820',
  ]) {
    const p = world.root.userData.cityParcels.find((p) => p.id === id);
    assert.deepEqual([p.x, p.z], CITY_PARCELS[id].to);
    assert.ok(p.objects >= 3 && p.colliders >= 2, id);
    assert.ok(
      world.colliders.some((c) => c.cityParcel === id),
      id,
    );
  }
  const aiko = world.residentialHomes.get(36);
  assert.deepEqual([aiko.x, aiko.z, aiko.face], [-37, -13.6, 'z+']);
  assert.deepEqual(
    [world.residentialHomes.get(28).x, world.residentialHomes.get(45).x],
    [67.5, 81],
  );
});

const ray = new THREE.Raycaster();
function visibleFloor(x, z, from = 3) {
  ray.set(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObjects(world.root.children, true)[0];
}
function agrees(x, z, feet, tolerance = 0.014) {
  const physical = world.heightAt(x, z, feet),
    hit = visibleFloor(x, z, feet + 0.4),
    rendered = hit?.point.y;
  assert.ok(Number.isFinite(rendered), `no rendered floor at ${x},${z}`);
  assert.ok(
    Math.abs(physical - rendered) < tolerance,
    `${x},${z}: physical ${physical}, rendered ${rendered}, mesh ${hit?.object.name}`,
  );
}

test('both continuations retain 6.3 m asphalt and 1.55 m sidewalks with matching floors', () => {
  assert.equal(MAIN_STREET.width, 6.3);
  assert.equal(MAIN_STREET.sidewalkWidth, 1.55);
  for (const z of [59, 61, 68, 80, 84, 100, 110, 122, 124, 125.9])
    for (const dx of [-4.5, -3.3, -2.9, 0, 2.9, 3.3, 4.5]) agrees(-3.4 + dx, z, 0.6);
  for (const z of [-67, -76, -84, -94, -101, -105, -109, -112, -115])
    for (const dx of [-4.5, -3.3, -2.9, 0, 2.9, 3.3, 4.5]) agrees(3 + dx, z, 1.2);
});

test('junctions have no invisible old platforms or abrupt kerbs across their mouths', () => {
  for (const [x, z] of [
    [-3.4, 64.8],
    [-7.2, 64.8],
    [-3.4, 73.9],
    [0.5, 73.9],
    [-7.2, 91.6],
    [0.5, 91.6],
    [3, -90],
    [7, -90],
    [3, -98],
    [7, -98],
  ])
    agrees(x, z, z < 0 ? 1.2 : 0.6);
  for (const s of [-1, 1]) {
    let previous;
    for (let z = 88; z <= 95; z += 0.05) {
      const y = world.heightAt(-3.4 + s * 3.9, z, 0.6);
      if (previous !== undefined)
        assert.ok(Math.abs(y - previous) < 0.04, `kerb jump at ${z}`);
      previous = y;
    }
  }
});

test('the pier has a continuous grounded ramp, walking zone and terminal barriers', () => {
  let prior = PIER.plazaTop;
  for (let z = 130; z < 160.8; z += 0.13) {
    const height = world.heightAt(PIER.x, z, prior);
    assert.ok(Math.abs(height - prior) < 0.02, `pier step at ${z}`);
    agrees(PIER.x, z, prior);
    assert.ok(world.canWalkAt(PIER.x, z));
    prior = height;
  }
  assert.ok(!onCityPier(PIER.x + 5, 150));
  assert.equal(world.zoneAt(PIER.x, 150), 'near');
  assert.ok(
    world.colliders.some((c) => c.z0 >= 160.8 && c.x0 < PIER.x && c.x1 > PIER.x),
  );
});

test('the tunnel floor stays below its roof and its dark end has a real barrier', () => {
  const x = ROAD_TUNNEL.x;
  assert.ok(world.heightAt(x, -112, 1.05) < 1.1);
  assert.ok(world.heightAt(x, -112, 10) >= ROAD_TUNNEL.roofTop);
  agrees(x, -112, 10);
  for (const [sx, sz] of [
    [10, -110],
    [-5, -110],
    [10, -104],
    [-5, -104],
  ])
    agrees(sx, sz, 15);
  assert.ok(world.colliders.some((c) => c.z0 === -116 && c.x0 < x && c.x1 > x));
  assert.equal(world.root.userData.cityRelayout.tunnel.functionalExit, false);
  ray.set(new THREE.Vector3(3, 3, -105), new THREE.Vector3(0, 0, -1));
  assert.equal(
    ray.intersectObjects(world.root.children, true)[0]?.object.name,
    'city-tunnel-back',
  );
  ray.set(new THREE.Vector3(10, 3, -100), new THREE.Vector3(0, 0, -1));
  assert.ok(
    ray.intersectObjects(
      world.root.children.filter((o) => o.name === 'city-tunnel-wing'),
      true,
    ).length,
  );
});

test('terrain excavation also removes instanced moss and preserves surviving transforms and colours', () => {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    2,
  );
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 0));
  mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(5, 0, 0));
  mesh.setColorAt(0, new THREE.Color('green'));
  mesh.setColorAt(1, new THREE.Color('red'));
  const parent = new THREE.Group();
  parent.position.x = 10;
  parent.add(mesh);
  cutRectangle(mesh, { x0: 9, x1: 11, z0: -1, z1: 1 });
  assert.equal(mesh.count, 1);
  const transform = new THREE.Matrix4(),
    colour = new THREE.Color();
  mesh.getMatrixAt(0, transform);
  mesh.getColorAt(0, colour);
  assert.equal(transform.elements[12], 5);
  assert.equal(colour.getHex(), 0xff0000);
});

test('sampled routes connect Aiko to six frontage approaches and nine selected destinations', () => {
  const targets = world.root.userData.cityEntrances.map((e) => [
    e.id,
    (e.curbX + e.facadeX) / 2,
    e.z,
  ]);
  targets.push(
    ['nagaya', 16, 96.5],
    ['corp', 23.1, 101.5],
    ['attic', 42, 96],
    ['park', 40, 87.2],
    ['pier', -3.4, 157],
    ['tunnel', 3, -112],
    ['school', 6.8, -54],
    ['canal', 40, -29.2],
    ['station', 16.5, -4.3],
  );
  const result = cityConnectivity(world, targets);
  assert.ok(result.visited > 1000);
  for (const t of result.targets) {
    assert.ok(t.distance < 0.36, `${t.id}: missing paved target`);
    assert.ok(t.connected, `${t.id}: disconnected`);
  }
});

test('the tunnel-side junction has matching asphalt across the entire excavated seam', () => {
  // The excavation reaches x=7.92; testing only x=7 missed the grass strip.
  const paving = world.root.children.filter((o) =>
    /^city-mountain|^susomichi$/.test(o.name),
  );
  for (const z of [-91.8, -91, -90, -89, -88.2]) {
    let previous;
    for (let x = 6.2; x <= 9; x += 0.04) {
      ray.set(new THREE.Vector3(x, 1.5, z), new THREE.Vector3(0, -1, 0));
      const hit = ray
        .intersectObjects(paving, true)
        .find((h) => h.object.material.color?.getHex() === 0x8e8a9c);
      assert.ok(hit, `${x},${z}: missing asphalt at seam`);
      const h = world.heightAt(x, z, 1.2);
      assert.ok(Math.abs(hit.point.y - h) < 0.012, `${x},${z}: mismatched floor`);
      if (previous !== undefined) assert.ok(Math.abs(h - previous) < 0.012);
      previous = h;
    }
  }
});

test('both main-street sidewalks have visible upward-facing triangles', () => {
  const walks = world.root.children.filter((o) => /^walk_[lr]$/.test(o.name));
  for (const z of [-60, -45, -20, 12, 22, 32, 42, 50])
    for (const side of [-1, 1]) {
      // Use the actual street curve, not a bounding rectangle around it.
      const x = centerX(z) + side * 4.3;
      ray.set(new THREE.Vector3(x, groundY(z) + 1, z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(walks, true)[0];
      assert.ok(hit, `${x},${z}: invisible sidewalk`);
      assert.ok(hit.face.normal.y > 0.95);
      assert.ok(
        Math.abs(hit.point.y - world.heightAt(x, z, groundY(z) + 0.135)) < 0.025,
      );
    }
});

test('the displaced kei uses an existing marked supermarket parking bay', () => {
  const cars = world.root.children.filter((o) => o.userData.vehicle);
  const car = cars.find(
    (o) =>
      Math.abs(o.position.x + 39.75) < 0.001 && Math.abs(o.position.z - 98.2) < 0.001,
  );
  assert.ok(car, 'coin parking bay 3 must contain the displaced kei');
  assert.equal(car.userData.vehicle.kind, 'kei');
  assert.ok(!world.root.children.some((o) => o.name === 'city-uramachi-parking'));
  assert.ok(
    !cars.some(
      (o) =>
        Math.abs(o.position.x + 10.7) < 0.01 && Math.abs(o.position.z - 82.6) < 0.01,
    ),
  );
});

test('the new hillside staircase has physical treads of at most 20 cm', () => {
  const from = HILL_ACCESS.from,
    to = HILL_ACCESS.to;
  let previous = 1.05;
  for (let t = 0.001; t < 1; t += 0.015) {
    const x = from[0] + (to[0] - from[0]) * t,
      z = from[1] + (to[1] - from[1]) * t;
    const h = world.heightAt(x, z, previous);
    assert.ok(h >= previous - 0.001 && h - previous <= 0.201, `invalid tread ${t}`);
    agrees(x, z, previous, 0.015);
    previous = h;
  }
});

test('school, railway and train geometry match the pre-city-change snapshot', () => {
  const expected = {
    school: '18051ca84fa047617df793cedea308f191a1d25af744e1453a69617c7405d1bd',
    railway: '032a4324fd0c9f2f5d3e54a437a7d516cfcaa89ff2db338aee2e343fd3038634',
    train: '6e179fd12ee0d3248807806cde6be8106ecba1d3319be3d3c0d81229091de6d6',
  };
  for (const [id, digest] of Object.entries(expected)) {
    const hash = createHash('sha256');
    const objects = world.root.children.filter((o) => o.userData.protected === id);
    assert.ok(objects.length);
    for (const root of objects)
      root.traverse((o) => {
        hash.update(
          JSON.stringify([
            o.type,
            o.name,
            o.position.toArray(),
            o.rotation.toArray(),
            o.scale.toArray(),
          ]),
        );
        for (const [key, a] of Object.entries(o.geometry?.attributes ?? {})) {
          hash.update(key);
          hash.update(
            Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength),
          );
        }
        if (o.geometry?.index) hash.update(Buffer.from(o.geometry.index.array.buffer));
        if (o.instanceMatrix) hash.update(Buffer.from(o.instanceMatrix.array.buffer));
      });
    hash.update(JSON.stringify(world.root.userData.protected[id].colliders));
    assert.equal(hash.digest('hex'), digest, id);
  }
});

test('all 58 residential buildings and 77 exterior entrances share rendered pedestrian paving', () => {
  const inventory = collectCityAccess(world.root);
  assert.equal(inventory.buildings.length, 58);
  assert.equal(inventory.entrances.length, 77);
  assert.deepEqual(world.root.userData.cityAccess.conflicts, []);
  const result = renderedPavingConnectivity(world, inventory.entrances);
  assert.deepEqual(
    result.targets.filter((t) => t.status !== 'reachable').map((t) => [t.id, t.status]),
    [],
  );
  assert.deepEqual(
    result.publicSegments.filter((s) => s.disconnected > 0),
    [],
  );
});

test('the main street, two cross streets and bus turning area have joined asphalt and matching floors', () => {
  const roads = world.root.children.filter(
    (o) =>
      o.name.startsWith('city-asphalt-') ||
      o.name === 'rokuchomePaving' ||
      o.name === 'city-core-junction-north-return',
  );
  const points = [];
  for (let x = -0.2; x < 52.8; x += 0.35)
    for (const dz of [-1.4, 0, 1.4]) {
      if (x < 52.55) points.push([x, 45.2 + dz]);
      points.push([x, 73.9 + dz]);
    }
  for (let z = 45.2; z < 73.85; z += 0.3)
    for (const dx of [-1.3, 0, 1.3]) points.push([51.15 + dx, z]);
  for (let x = 52.7; x < 72; x += 0.35)
    for (const dz of [-2, 0, 2]) points.push([x, 52.2 + dz]);
  for (const [x, z] of points) {
    ray.set(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects(roads, true).find((h) => h.face.normal.y > 0.9);
    assert.ok(hit, `missing road at ${x},${z}`);
    assert.ok(
      Math.abs(hit.point.y - world.heightAt(x, z, 1)) < 0.025,
      `road height at ${x},${z}`,
    );
    assert.ok(
      (x > 65.9 && z > 53.2) ||
        !world.colliders.some(
          (c) =>
            x > c.x0 &&
            x < c.x1 &&
            z > c.z0 &&
            z < c.z1 &&
            c.top > hit.point.y + 0.3 &&
            (c.bottom === undefined || c.bottom < hit.point.y + 2.4),
        ),
      `obstruction in road at ${x},${z}`,
    );
  }
});

test('new pedestrian paving never overlays the main carriageway', () => {
  const walks = world.root.children.filter((o) => o.userData.cityTraversal === 'foot');
  for (let z = -104; z < 123; z += 0.65)
    for (const dx of [-2.5, 0, 2.5]) {
      const x = centerX(z) + dx;
      ray.set(new THREE.Vector3(x, groundY(z) + 0.4, z), new THREE.Vector3(0, -1, 0));
      assert.ok(
        !ray
          .intersectObjects(walks, true)
          .some((h) => h.face.normal.y > 0.9 && h.point.y > groundY(z) + 0.025),
        `sidewalk covers asphalt at ${x},${z}`,
      );
    }
});

test('adjacent rectangle cuts discard degenerate triangles and preserve geometry below a height limit', () => {
  const geometry = new THREE.PlaneGeometry(10, 10);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  for (let z = -5; z < 5; z += 0.1)
    cutRectangle(mesh, { x0: -1, x1: 1, z0: z, z1: z + 0.1001 });
  assert.ok(mesh.geometry.attributes.position.count < 10000);
  const bed = new THREE.Mesh(
    new THREE.BoxGeometry(4, 1, 4),
    new THREE.MeshBasicMaterial(),
  );
  cutRectangle(bed, { x0: -3, x1: 3, z0: -3, z1: 3, minY: 0 });
  const ys = bed.geometry.attributes.position;
  assert.ok(ys.count > 0);
  for (let i = 0; i < ys.count; i++) assert.ok(ys.getY(i) <= 0.00001);
});
