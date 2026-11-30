import * as THREE from 'three';
import { writeFile } from 'node:fs/promises';
import { collectCityAccess } from '../src/three/vendor/v37/vendor/sakura-crossing/world/cityAccess.js';
import { renderedPavingConnectivity } from '../tests/helpers/city-rendered-paving.mjs';

// CPU-only scene construction. No app server or WebGL process is started.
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
  { get: (o, k) => (k in o ? o[k] : () => {}) },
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
const { buildWorld } =
  await import('../src/three/vendor/v37/vendor/sakura-crossing/world/index.js');
const world = buildWorld(new THREE.Scene(), { projection: 'flat' });
const inventory = collectCityAccess(world.root);
const { grid, ...connectivity } = renderedPavingConnectivity(
  world,
  inventory.entrances,
);
const report = {
  scope:
    'Ground-level pedestrian network and exterior approaches of 58 residential buildings',
  limitations: [
    'Conservative 25 cm raster, 34 cm body radius; narrow seams require local inspection.',
    'Recognized visible paving materials only; missing paving does not mean impassable grass.',
    'Asphalt is traversable only inside explicitly registered crossings; grass is excluded.',
    'Upper-floor circulation, interiors and public-building interiors are outside this ground-level audit.',
    'Instanced and textured floor meshes are not classified by this audit.',
  ],
  buildings: inventory.buildings.length,
  approaches: inventory.entrances.length,
  uncatalogued: [],
  networkDiagnostics: world.root.userData.cityAccess,
  counts: Object.fromEntries(
    ['reachable', 'missing-or-blocked-approach', 'disconnected-paving'].map((s) => [
      s,
      connectivity.targets.filter((t) => t.status === s).length,
    ]),
  ),
  ...connectivity,
};
const output = JSON.stringify(report, null, 2) + '\n';
if (process.argv[2]) await writeFile(process.argv[2], output);
else process.stdout.write(output);
export { world, grid, report };
