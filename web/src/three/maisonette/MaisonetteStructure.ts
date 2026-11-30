import * as THREE from 'three';
import {
  MAISONETTE_PLAN as plan,
  MAISONETTE_STAIR as stair,
} from './MaisonettePlan.ts';
import { box } from './FurnitureModels.ts';
import { ART } from '../vendor/v37/environmentStyle.js';
import { wallRuns, type WallPlan } from './LayoutGeometry.ts';
import { CUTAWAY_HEIGHT } from './DollhouseView.ts';

export interface Partition {
  id: string;
  floor: number;
  group: THREE.Group;
  full: THREE.Group;
  low: THREE.Group;
  marker: THREE.Group;
}

function slab(
  parent: THREE.Group,
  name: string,
  bounds: readonly number[],
  y: number,
  thickness: number,
) {
  const [a, b, c, d] = bounds as [number, number, number, number];
  if (b <= a || d <= c) return;
  box(
    parent,
    name,
    [b - a, thickness, d - c],
    [(a + b) / 2, y - thickness / 2, (c + d) / 2],
    ART.woodLight,
  );
}

function wallPiece(
  parent: THREE.Group,
  name: string,
  axis: 'x' | 'z',
  at: number,
  a: number,
  b: number,
  low: number,
  high: number,
  thickness: number,
  color: number = ART.cream,
) {
  const mesh = box(
    parent,
    name,
    axis === 'z' ? [b - a, high - low, thickness] : [thickness, high - low, b - a],
    axis === 'z'
      ? [(a + b) / 2, (low + high) / 2, at]
      : [at, (low + high) / 2, (a + b) / 2],
    color,
  );
  return mesh;
}

export function buildPartition(wall: WallPlan): Partition {
  const group = new THREE.Group();
  group.name = 'Aiko · Raumtrennwand ' + wall.id;
  group.position.y = wall.floor * plan.floorRise;
  const height =
    wall.floor === 0
      ? plan.floorRise - plan.slabThickness
      : plan.shell.topY - plan.floorRise;
  const full = new THREE.Group(),
    low = new THREE.Group(),
    marker = new THREE.Group();
  full.name = 'Aiko · Trennwand volle Höhe';
  marker.name = 'Aiko · Trennwand Bodenmarkierung';
  low.name = 'Aiko · Trennwand abgesenkt';
  low.visible = false;
  group.add(full, low, marker);
  marker.visible = false;
  const add = (a: number, b: number, low: number, high: number) => {
    wallPiece(
      full,
      'Aiko · Massive Raumtrennwand',
      wall.axis,
      wall.at,
      a,
      b,
      low,
      high,
      0.13,
    );
  };
  for (const [a, b] of wallRuns(wall)) {
    add(a, b, 0, height);
    wallPiece(
      low,
      'Aiko · Niedrige Raumtrennwand',
      wall.axis,
      wall.at,
      a,
      b,
      0,
      CUTAWAY_HEIGHT,
      0.13,
    );
    wallPiece(
      marker,
      'Aiko · Bodenmarkierung',
      wall.axis,
      wall.at,
      a,
      b,
      0.001,
      0.018,
      0.13,
      ART.woodLight,
    );
    // Skirting stops before jambs and projects off the plaster, never on it.
    if (b - a > 0.08)
      for (const side of [-1, 1])
        wallPiece(
          full,
          'Aiko · Sockelleiste',
          wall.axis,
          wall.at + side * 0.078,
          a + 0.03,
          b - 0.03,
          0.012,
          0.105,
          0.02,
          ART.woodDeep,
        );
  }
  for (const [a, b] of wall.openings) {
    add(a, b, plan.doorHeight, height);
    if (wall.id.includes('stair')) continue;
    for (const edge of [a, b])
      wallPiece(
        full,
        'Aiko · Türzarge',
        wall.axis,
        wall.at,
        edge - 0.018,
        edge + 0.018,
        0.006,
        plan.doorHeight,
        0.17,
        ART.woodDeep,
      );
    wallPiece(
      full,
      'Aiko · Türquerbalken',
      wall.axis,
      wall.at,
      a,
      b,
      plan.doorHeight + 0.003,
      plan.doorHeight + 0.04,
      0.17,
      ART.woodDeep,
    );
    const paired = wall.id === 'U-hall-office' || wall.id === 'U-hall-bath';
    const width = paired ? (b - a) / 2 : b - a;
    const parks = paired
      ? [a - width - 0.04, b + 0.04]
      : [wall.id === 'G-hall-kitchen' ? a - width - 0.04 : b + 0.04];
    for (const start of parks) {
      // Open leaves stand parallel to the wall, beyond its face and jamb.
      wallPiece(
        full,
        'Aiko · Geparkte Schiebetür',
        wall.axis,
        wall.at + 0.092,
        start,
        start + width,
        0.06,
        plan.doorHeight - 0.04,
        0.018,
        ART.paper,
      );
      for (const edge of [start, start + width])
        wallPiece(
          full,
          'Aiko · Schiebetür Rahmen',
          wall.axis,
          wall.at + 0.105,
          edge - 0.012,
          edge + 0.012,
          0.045,
          plan.doorHeight - 0.025,
          0.018,
          ART.woodDeep,
        );
    }
  }
  return { id: wall.id, floor: wall.floor, group, full, low, marker };
}

export function buildFloorStructure(ground: THREE.Group, upper: THREE.Group) {
  const w = plan.shell.halfWidth,
    d = plan.shell.halfDepth;
  slab(ground, 'Aiko · Parkett Erdgeschoss', [-w, w, -d, d], 0, 0.18);
  const voidRoom = plan.rooms.find((r) => r.id === 'stairs-upper')!.bounds;
  const [a, b, c, e] = voidRoom;
  for (const region of [
    [-w, a, -d, d],
    [b, w, -d, d],
    [a, b, -d, c],
    [a, b, e, d],
  ])
    slab(
      upper,
      'Aiko · Decke über Erdgeschoss',
      region,
      plan.floorRise,
      plan.slabThickness,
    );
  slab(
    upper,
    'Aiko · Treppenpodest OG',
    [
      stair.path[6]!.x - plan.stairDesign.flightWidth / 2,
      stair.path[6]!.x + plan.stairDesign.flightWidth / 2,
      stair.path[6]!.z,
      e,
    ],
    plan.floorRise,
    plan.slabThickness,
  );
}

/** Interior reveals only: the occupied residence owns the single glass pane. */
export function buildExteriorWalls(
  parent: THREE.Group,
  floor: number,
): Map<string, { full: THREE.Group; low: THREE.Group }> {
  const result = new Map<string, { full: THREE.Group; low: THREE.Group }>();
  const bottom = floor * plan.floorRise;
  const height =
    floor === 0
      ? plan.floorRise - plan.slabThickness
      : plan.shell.topY - plan.floorRise;
  for (const side of ['front', 'back', 'east', 'west']) {
    const holder = new THREE.Group();
    const lowered = new THREE.Group();
    lowered.name = `Aiko · Abgesenkte Außenwand ${floor} · ${side}`;
    lowered.visible = false;
    holder.name = `Aiko · Innenwand ${floor === 0 ? 'EG' : 'OG'} · ${side}`;
    const axis = side === 'front' || side === 'back' ? 'z' : 'x';
    const sign = side === 'front' || side === 'east' ? 1 : -1;
    const at = sign * (axis === 'z' ? plan.shell.halfDepth : plan.shell.halfWidth);
    const half = axis === 'z' ? plan.shell.halfWidth : plan.shell.halfDepth;
    const openings = plan.openings
      .filter((o) => o.floor === floor && o.wall === side)
      .sort((a, b) => a.center - b.center);
    const levels = [
      ...new Set([
        0,
        height,
        ...openings.flatMap((o) => [o.bottomAboveFloor, o.bottomAboveFloor + o.height]),
      ]),
    ].sort((a, b) => a - b);
    for (let i = 1; i < levels.length; i++) {
      const low = levels[i - 1]!,
        high = levels[i]!;
      let cursor = -half;
      const piece = (a: number, b: number) => {
        wallPiece(
          holder,
          'Aiko · Massive Innenwand',
          axis,
          at,
          a,
          b,
          low + bottom,
          high + bottom,
          0.11,
        );
        if (low < CUTAWAY_HEIGHT)
          wallPiece(
            lowered,
            'Aiko · Niedrige Außenwand',
            axis,
            at,
            a,
            b,
            low + bottom,
            Math.min(high, CUTAWAY_HEIGHT) + bottom,
            0.11,
          );
      };
      for (const o of openings.filter(
        (o) => o.bottomAboveFloor < high && o.bottomAboveFloor + o.height > low,
      )) {
        const left = o.center - o.width / 2;
        if (left > cursor) piece(cursor, left);
        cursor = o.center + o.width / 2;
      }
      if (cursor < half) piece(cursor, half);
    }
    for (const o of openings) {
      const a = o.center - o.width / 2,
        b = o.center + o.width / 2,
        low = bottom + o.bottomAboveFloor,
        high = low + o.height;
      for (const edge of [a, b])
        wallPiece(
          holder,
          'Aiko · Fensterlaibung',
          axis,
          at - sign * 0.07,
          edge - 0.022,
          edge + 0.022,
          low,
          high,
          0.04,
          ART.woodDeep,
        );
      for (const y of [low, high])
        wallPiece(
          holder,
          'Aiko · Fensterlaibung Quer',
          axis,
          at - sign * 0.07,
          a,
          b,
          y - 0.022,
          y + 0.022,
          0.04,
          ART.woodDeep,
        );
    }
    parent.add(holder, lowered);
    result.set(side, { full: holder, low: lowered });
  }
  return result;
}

function rail(parent: THREE.Group, a: THREE.Vector3, b: THREE.Vector3) {
  const delta = b.clone().sub(a);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, delta.length(), 10),
    new THREE.MeshStandardMaterial({ color: ART.woodDeep, roughness: 1 }),
  );
  mesh.name = 'Aiko · Treppenhandlauf';
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  parent.add(mesh);
}

export function buildStair(root: THREE.Group) {
  const width = plan.stairDesign.flightWidth;
  const steps = plan.stairDesign.riserCount / 2 - 1;
  const rise = plan.floorRise / plan.stairDesign.riserCount;
  for (const [flight, start, end] of [
    [0, stair.path[1]!, stair.path[2]!],
    [1, stair.path[5]!, stair.path[6]!],
  ] as const) {
    const tread = Math.abs(end.z - start.z) / steps;
    for (let i = 0; i < steps; i++) {
      const y = start.elevation + (i + 1) * rise;
      const z = start.z + ((end.z - start.z) * (i + 0.5)) / steps;
      box(
        root,
        'Aiko · Treppenstufe',
        [width, y, tread],
        [start.x, y / 2, z],
        ART.woodLight,
      );
    }
    const edge = start.x + (flight === 0 ? -1 : 1) * (width / 2 + 0.02);
    rail(
      root,
      new THREE.Vector3(edge, start.elevation + 0.9, start.z),
      new THREE.Vector3(edge, end.elevation + 0.9, end.z),
    );
    for (let i = 0; i < 4; i++) {
      const t = i / 3,
        y = start.elevation + (end.elevation - start.elevation) * t,
        z = start.z + (end.z - start.z) * t;
      box(
        root,
        'Aiko · Treppengeländer Pfosten',
        [0.035, 0.9, 0.035],
        [edge, y + 0.45, z],
        ART.woodDeep,
      );
    }
  }
  const a = stair.path[3]!,
    b = stair.path[4]!,
    depth = plan.stairDesign.middleLandingDepth;
  box(
    root,
    'Aiko · Treppenpodest Mitte',
    [Math.abs(b.x - a.x) + width, a.elevation, depth],
    [(a.x + b.x) / 2, a.elevation / 2, a.z],
    ART.woodLight,
  );
  rail(
    root,
    new THREE.Vector3(
      a.x - width / 2 - 0.02,
      a.elevation + 0.9,
      a.z - depth / 2 - 0.02,
    ),
    new THREE.Vector3(
      b.x + width / 2 + 0.02,
      b.elevation + 0.9,
      b.z - depth / 2 - 0.02,
    ),
  );
}
