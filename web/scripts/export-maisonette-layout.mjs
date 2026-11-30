import { writeFileSync } from 'node:fs';
import { maisonetteDescriptor } from '../src/three/maisonette/LayoutGeometry.ts';

// Authoring export: complete data, no scene construction or previous-file input.
writeFileSync(
  new URL('../../aiko_pet/assets/room/maisonette/layout.json', import.meta.url),
  JSON.stringify(maisonetteDescriptor(), null, 2) + '\n',
);
