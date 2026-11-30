import { MAISONETTE_PLAN } from "../../../../../maisonette/MaisonettePlan.ts";
import * as THREE from 'three';
import { trs } from '../core/util.js';

/**
 * True two-floor Sakura home: all openings face the street (+Z) or canal (-Z).
 * Inner and outer walls consume this one source of truth for matching panes.
 */
export const AIKO_RESIDENCE_OPENINGS = Object.freeze(MAISONETTE_PLAN.openings.map((opening) => ({
  wall: opening.wall, kind: opening.kind === "door" ? "door" : "window",
  frosted: opening.kind === 'frosted-window',
  center: opening.center, width: opening.width,
  bottom: 0.425 + opening.floor * MAISONETTE_PLAN.floorRise + opening.bottomAboveFloor,
  top: 0.425 + opening.floor * MAISONETTE_PLAN.floorRise + opening.bottomAboveFloor + opening.height,
})));

const WALL_THICKNESS = 0.18;
const FRAME_DEPTH = 0.21;
const FRAME_WIDTH = 0.065;

/** Original streetscape's compact two-storey envelope, clear of the canal green. */
export const AIKO_SAKURA_HOUSE_DEPTH = 8.0;
export const AIKO_SAKURA_HOUSE_Z = -13.6;

/** Remove only shrub batches whose possible crown spread crosses Aiko's walls. */
export function shrubClipsOccupiedResidence(spot) {
  if (![spot?.x, spot?.z].every(Number.isFinite)) {
    throw new RangeError('A shrub position needs finite coordinates.');
  }
  const foliage = (spot.r ?? 0.55) * 1.2 + (spot.spread ?? 1) / 2;
  return Math.abs(spot.x + 37) < 4.2 + foliage
    && Math.abs(spot.z - AIKO_SAKURA_HOUSE_Z) < AIKO_SAKURA_HOUSE_DEPTH / 2 + foliage;
}

/**
 * Bakeable, genuinely hollow external walls: strip partitioning removes the
 * physical wall in every window and door, instead of using opaque decals.
 * Only house seed 36 calls this; the other Sakura houses retain their geometry.
 */
export function addOccupiedResidenceWalls(push, { w, d, height }) {
  if (typeof push !== 'function' || ![w, d, height].every(Number.isFinite)
    || w < 7.6 || d < AIKO_SAKURA_HOUSE_DEPTH || height < 5.1) {
    throw new RangeError('The furnished Sakura house requires its full exterior envelope.');
  }

  const faces = [
    { key: 'front', axis: 'z', plane: d / 2, span: w, facing: 1 },
    { key: 'back', axis: 'z', plane: -d / 2, span: w, facing: -1 },
    { key: 'west', axis: 'x', plane: -w / 2, span: d, facing: -1 },
    { key: 'east', axis: 'x', plane: w / 2, span: d, facing: 1 },
  ];

  function piece(face, kind, lateral, y, horizontal, vertical, thickness = WALL_THICKNESS) {
    if (horizontal <= 0.0001 || vertical <= 0.0001) return;
    const alongX = face.axis === 'z';
    const geo = new THREE.BoxGeometry(alongX ? horizontal : thickness,
      vertical, alongX ? thickness : horizontal);
    push(kind, geo, trs(alongX ? lateral : face.plane, y,
      alongX ? face.plane : lateral));
  }

  for (const face of faces) {
    const windows = AIKO_RESIDENCE_OPENINGS.filter((opening) => opening.wall === face.key);
    const levels = [...new Set([0, height,
      ...windows.flatMap((window) => [window.bottom, window.top])])].sort((a, b) => a - b);
    for (let index = 1; index < levels.length; index++) {
      const bottom = levels[index - 1];
      const top = levels[index];
      const covered = windows.filter((window) => window.bottom < top && window.top > bottom)
        .sort((a, b) => a.center - b.center);
      let cursor = -face.span / 2;
      for (const aperture of covered) {
        const left = aperture.center - aperture.width / 2;
        piece(face, 'wall', (cursor + left) / 2, (bottom + top) / 2,
          left - cursor, top - bottom);
        cursor = Math.max(cursor, aperture.center + aperture.width / 2);
      }
      piece(face, 'wall', (cursor + face.span / 2) / 2, (bottom + top) / 2,
        face.span / 2 - cursor, top - bottom);
    }

    for (const aperture of windows) {
      const centerY = (aperture.bottom + aperture.top) / 2;
      const openHeight = aperture.top - aperture.bottom;
      // The frame belongs inside the opening, never across it as a solid panel.
      for (const side of [-1, 1]) {
        piece(face, 'trim', aperture.center + side * (aperture.width / 2 - FRAME_WIDTH / 2),
          centerY, FRAME_WIDTH, openHeight, FRAME_DEPTH);
      }
      for (const side of [-1, 1]) {
        piece(face, 'trim', aperture.center,
          centerY + side * (openHeight / 2 - FRAME_WIDTH / 2),
          aperture.width, FRAME_WIDTH, FRAME_DEPTH);
      }
      if (aperture.kind === 'door') {
        piece(face, 'door', aperture.center, centerY,
          aperture.width - 2 * FRAME_WIDTH, openHeight - 2 * FRAME_WIDTH, 0.09);
        continue;
      }

      // An ultra-thin, semi-transparent sheet with no depth writing lets the
      // real furnishings show through. The interior owns reveals only; there is no duplicate inner pane.
      const outward = face.plane + face.facing * 0.105;
      const alongX = face.axis === 'z';
      const glass = new THREE.PlaneGeometry(aperture.width - 2 * FRAME_WIDTH,
        openHeight - 2 * FRAME_WIDTH);
      push(aperture.frosted ? 'frostedGlass' : 'clearGlass', glass, trs(alongX ? aperture.center : outward,
        centerY, alongX ? outward : aperture.center,
        0, face.axis === 'x' ? Math.PI / 2 : 0));

      // One thin sliding sash divides the two panes without sealing them.
      piece(face, 'metal', aperture.center, centerY, 0.043,
        openHeight - 2 * FRAME_WIDTH, 0.065);
      piece(face, 'trim', aperture.center, aperture.bottom - 0.055,
        aperture.width + 0.15, 0.085, 0.25);
    }
  }

  // The occupied apartment owns an actual second-floor slab with a stairwell.
  // No solid Sakura slab may seal the stairs or fill the upstairs rooms.

  // The house's real front door is recessed into the apartment by 47 cm.
  // Provide a short two-step entrance, clear of the street and garden beds.
  for (let index = 0; index < 2; index++) {
    const stepHeight = 0.42 - index * 0.21;
    push('concrete', new THREE.BoxGeometry(1.20 + index * 0.12,
      stepHeight, 0.30), trs(2.2, stepHeight / 2, d / 2 + 0.16 + index * 0.29));
  }
}
