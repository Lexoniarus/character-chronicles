import * as THREE from 'three';
import { ART, animeSurface } from './environmentStyle.js';
import { NEAR_STREET_TREES, occupiesRoadway } from './streetObjectPlan.js';
import { sidewalkOuterEdge } from './neighborhoodPlan.js';
import { STREET_LAYOUT, streetCrossings } from './streetLayout.js';
import { WORLD_SURFACE } from './worldSurface.js';
const POLE_X = Object.freeze([
    -117,
    -81,
    -63,
    -19,
    17,
    52,
    81,
    116
]);
const CORRIDORS = Object.freeze([
    {
        roadId: 'front',
        side: -1
    },
    {
        roadId: 'rear',
        side: 1
    },
    {
        roadId: 'north',
        side: 1
    },
    {
        roadId: 'upper',
        side: 1
    },
    {
        roadId: 'south',
        side: 1
    },
    {
        roadId: 'lower',
        side: 1
    }
]);
export function planUtilityRoutes(streets = STREET_LAYOUT) {
    const intersections = streetCrossings(streets);
    return CORRIDORS.map((corridor)=>{
        const road = streets.find((segment)=>segment.id === corridor.roadId);
        if (!road || road.axis !== 'x') throw new Error(`No horizontal utility road ${corridor.roadId}`);
        const z = sidewalkOuterEdge(road, corridor.side) + corridor.side * 0.46;
        const conflicts = intersections.filter((crossing)=>crossing.horizontalId === road.id).map((crossing)=>crossing.x);
        const poles = POLE_X.filter((x)=>x >= road.from + 2 && x <= road.to - 2 && conflicts.every((crossing)=>Math.abs(x - crossing) > 5.0)).map((x)=>({
                x,
                z
            }));
        return {
            roadId: road.id,
            poles,
            wires: [
                z - 0.38,
                z + 0.38
            ]
        };
    });
}
function cylinder(parent, name, x, y, z, radius, height, color) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 8), animeSurface(color, 'soft3'));
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
}
function beam(parent, name, x, y, z, w, h, d, color) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), animeSurface(color, 'soft3'));
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
}
function poleAssembly(point) {
    const pole = new THREE.Group();
    pole.name = 'Sakura · Strommast';
    pole.userData.assetRole = 'utilities.pole';
    pole.position.set(point.x, WORLD_SURFACE.ground, point.z);
    cylinder(pole, 'Strommast · Erdverbundener Mast', 0, 1.92, 0, 0.087, 3.84, 0x9098a0);
    for (const y of [
        3.34,
        3.56
    ]){
        beam(pole, 'Strommast · Querträger', 0, y, 0, 0.08, 0.09, 0.94, ART.woodDeep);
        for (const z of [
            -0.38,
            0.38
        ]){
            cylinder(pole, 'Strommast · Isolator', 0, y + 0.11, z, 0.047, 0.17, ART.paper);
        }
    }
    beam(pole, 'Strommast · Transformator', 0.13, 2.65, 0, 0.28, 0.39, 0.41, 0xb5b8bc);
    return pole;
}
function wireBetween(fromX, toX, y, z) {
    const sag = Math.min(0.38, (toX - fromX) * 0.010);
    const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fromX, y, z),
        new THREE.Vector3((fromX + toX) / 2, y - sag, z),
        new THREE.Vector3(toX, y, z)
    ]);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.011, 5, false), animeSurface(ART.ink, 'soft3'));
    wire.name = 'Strommast · Gespannte Leitung';
    wire.userData.assetRole = 'utilities.overhead-wire';
    wire.userData.ends = [
        fromX,
        toX
    ];
    wire.userData.height = y;
    wire.userData.z = z;
    wire.castShadow = false;
    return wire;
}
export function buildUtilityNetwork() {
    const root = new THREE.Group();
    root.name = 'Sakura · Straßengebundenes Leitungsnetz';
    root.userData.assetRole = 'utilities.network';
    for (const route of planUtilityRoutes()){
        const routeGroup = new THREE.Group();
        routeGroup.name = `Sakura · Leitungsroute ${route.roadId}`;
        routeGroup.userData.assetRole = 'utilities.route';
        routeGroup.userData.streetId = route.roadId;
        root.add(routeGroup);
        for (const pole of route.poles)routeGroup.add(poleAssembly(pole));
        for (const z of route.wires){
            for(let index = 1; index < route.poles.length; index += 1){
                routeGroup.add(wireBetween(route.poles[index - 1].x, route.poles[index].x, WORLD_SURFACE.ground + 3.34, z));
            }
        }
    }
    return root;
}
export function utilityClearanceWarnings(routes) {
    const warnings = [];
    for (const route of routes){
        if (route.poles.length < 2) continue;
        for (const pole of route.poles){
            if (occupiesRoadway({
                ...pole,
                halfX: 0.13,
                halfZ: 0.13
            })) {
                warnings.push(`${route.roadId}: pole in traffic at ${pole.x}`);
            }
        }
        for (const tree of NEAR_STREET_TREES){
            for (const lineZ of route.wires){
                if (tree.x > route.poles[0]?.x && tree.x < route.poles[route.poles.length - 1]?.x && Math.abs(tree.z - lineZ) < tree.canopyRadius + 0.15) {
                    warnings.push(`${route.roadId}: wire in tree crown near ${tree.x}`);
                }
            }
        }
    }
    return warnings;
}
