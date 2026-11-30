import * as THREE from 'three';
import { ART, animeSurface } from './environmentStyle.js';
import { DUPLEX_FLOOR_RISE } from './duplexRoomGeometry.js';
export const PARTITION_PLAN = [
    {
        id: 'EG · Wohnzimmer / Essküche',
        floor: 0,
        z: -0.39,
        fromX: -2.55,
        toX: 3.94,
        doorFromX: -1.98,
        doorToX: -0.60,
        height: DUPLEX_FLOOR_RISE,
        doorHeight: 1.91
    },
    {
        id: 'OG · Flur / Treppenpodest',
        floor: 1,
        z: -1.49,
        fromX: -3.95,
        toX: -2.33,
        doorFromX: -3.78,
        doorToX: -2.53,
        height: 2.62,
        doorHeight: 1.94
    },
    {
        id: 'OG · Flur / Arbeitszimmer',
        floor: 1,
        z: -1.49,
        fromX: -2.33,
        toX: 2.0,
        doorFromX: -0.73,
        doorToX: 0.54,
        height: 2.62,
        doorHeight: 1.94
    },
    {
        id: 'OG · Flur / Badezimmer',
        floor: 1,
        z: -1.49,
        fromX: 2.0,
        toX: 3.94,
        doorFromX: 2.46,
        doorToX: 3.48,
        height: 2.62,
        doorHeight: 1.94
    },
    {
        id: 'OG · Flur / Schlafzimmer',
        floor: 1,
        z: -0.22,
        fromX: -2.83,
        toX: 3.94,
        doorFromX: -1.26,
        doorToX: 0.08,
        height: 2.62,
        doorHeight: 1.94
    }
];
export const BATHROOM_SIDE = Object.freeze({
    x: 2.0,
    fromZ: -3.82,
    toZ: -1.49,
    height: 2.62
});
export function partitionSolidRuns(plan) {
    if (![
        plan.z,
        plan.fromX,
        plan.toX,
        plan.doorFromX,
        plan.doorToX,
        plan.height,
        plan.doorHeight
    ].every(Number.isFinite) || plan.toX <= plan.fromX || plan.doorFromX <= plan.fromX || plan.doorToX >= plan.toX || plan.doorToX - plan.doorFromX < 0.95 || plan.height <= plan.doorHeight || plan.doorHeight < 1.55) {
        throw new RangeError('Ungültiger Grundriss oder zu enger Durchgang: ' + plan.id);
    }
    return [
        {
            x: (plan.fromX + plan.doorFromX) / 2,
            width: plan.doorFromX - plan.fromX
        },
        {
            x: (plan.doorToX + plan.toX) / 2,
            width: plan.toX - plan.doorToX
        }
    ];
}
export function partitionObstacles(floor, plans = PARTITION_PLAN) {
    const walls = plans.filter((p)=>p.floor === floor).flatMap((plan)=>partitionSolidRuns(plan).map((run)=>({
                minX: run.x - run.width / 2,
                maxX: run.x + run.width / 2,
                minZ: plan.z - 0.065,
                maxZ: plan.z + 0.065
            })));
    if (floor === 1) walls.push({
        minX: BATHROOM_SIDE.x - 0.065,
        maxX: BATHROOM_SIDE.x + 0.065,
        minZ: BATHROOM_SIDE.fromZ,
        maxZ: BATHROOM_SIDE.toZ
    });
    return walls;
}
export function buildInteriorPartitions(plan) {
    const room = new THREE.Group();
    room.name = 'Aiko · Raumtrennwand ' + plan.id;
    room.position.y = plan.floor * DUPLEX_FLOOR_RISE;
    room.userData.roomBoundary = plan.id;
    const full = new THREE.Group();
    full.name = 'Aiko · Trennwand volle Höhe';
    const cutaway = new THREE.Group();
    cutaway.name = 'Aiko · Trennwand Bodenmarkierung';
    room.add(full, cutaway);
    full.visible = false;
    const plaster = animeSurface(ART.cream, 'soft3');
    const darkWood = animeSurface(ART.woodDeep);
    const lightWood = animeSurface(ART.woodLight, 'soft3');
    const paper = new THREE.MeshBasicMaterial({
        color: ART.paper,
        transparent: true,
        opacity: 0.67,
        side: THREE.DoubleSide,
        depthWrite: false
    });
    function block(name, x, y, z, width, height, depth, material, parent = full) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
        mesh.name = name;
        mesh.position.set(x, y, z);
        mesh.castShadow = material !== paper;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
    }
    for (const run of partitionSolidRuns(plan)){
        block('Aiko · Massive Raumtrennwand', run.x, plan.height / 2, plan.z, run.width, plan.height, 0.13, plaster);
        block('Aiko · Bodenmarkierung statt Halbwänden', run.x, 0.015, plan.z, run.width, 0.030, 0.13, lightWood, cutaway);
        for (const side of [
            -1,
            1
        ]){
            block('Aiko · Holzwandleiste unten', run.x, 0.077, plan.z + side * 0.077, run.width, 0.15, 0.034, lightWood);
            block('Aiko · Holzwandleiste oben', run.x, plan.height - 0.043, plan.z + side * 0.075, run.width, 0.085, 0.029, lightWood);
        }
    }
    const doorCenter = (plan.doorFromX + plan.doorToX) / 2;
    block('Aiko · Türsturz mit echtem Durchgang', doorCenter, (plan.height + plan.doorHeight) / 2, plan.z, plan.doorToX - plan.doorFromX, plan.height - plan.doorHeight, 0.15, plaster);
    for (const doorX of [
        plan.doorFromX,
        plan.doorToX
    ]){
        block('Aiko · Türzarge', doorX, plan.doorHeight / 2, plan.z, 0.075, plan.doorHeight, 0.18, darkWood);
    }
    block('Aiko · Türquerbalken', doorCenter, plan.doorHeight + 0.035, plan.z, plan.doorToX - plan.doorFromX + 0.09, 0.085, 0.21, darkWood);
    const pocketWidth = 0.81;
    const pocketX = plan.doorToX + 0.11 + pocketWidth / 2;
    const leafY = plan.doorHeight / 2;
    const leafZ = plan.z + 0.088;
    if (pocketX + pocketWidth / 2 < plan.toX - 0.03) {
        block('Aiko · Geöffnete Shoji-Schiebetür Papier', pocketX, leafY, leafZ, pocketWidth, plan.doorHeight - 0.12, 0.012, paper);
        for (const x of [
            pocketX - pocketWidth / 2,
            pocketX,
            pocketX + pocketWidth / 2
        ]){
            block('Aiko · Shoji-Strebe senkrecht', x, leafY, leafZ + 0.012, 0.022, plan.doorHeight - 0.08, 0.023, darkWood);
        }
        for(let i = 0; i <= 5; i++){
            block('Aiko · Shoji-Strebe waagerecht', pocketX, 0.045 + i * (plan.doorHeight - 0.09) / 5, leafZ + 0.014, pocketWidth, 0.017, 0.024, darkWood);
        }
    }
    return room;
}
export function buildBathroomSideWall() {
    const group = new THREE.Group();
    group.name = 'Aiko · Trennwand Arbeitszimmer / Bad';
    group.position.y = DUPLEX_FLOOR_RISE;
    const full = new THREE.Group();
    full.name = 'Aiko · Trennwand volle Höhe';
    const low = new THREE.Group();
    low.name = 'Aiko · Trennwand Bodenmarkierung';
    group.add(full, low);
    const z = (BATHROOM_SIDE.fromZ + BATHROOM_SIDE.toZ) / 2;
    const length = BATHROOM_SIDE.toZ - BATHROOM_SIDE.fromZ;
    for (const [parent, height, centerY, color] of [
        [
            full,
            BATHROOM_SIDE.height,
            BATHROOM_SIDE.height / 2,
            ART.cream
        ],
        [
            low,
            0.03,
            0.015,
            ART.woodLight
        ]
    ]){
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.13, height, length), animeSurface(color, 'soft3'));
        wall.name = height > 1 ? 'Aiko · Massive Badtrennwand' : 'Aiko · Badtrennwand Bodenmarkierung';
        wall.position.set(BATHROOM_SIDE.x, centerY, z);
        parent.add(wall);
    }
    return group;
}
export function setPartitionCutaway(group, cutaway) {
    const full = group.getObjectByName('Aiko · Trennwand volle Höhe');
    const low = group.getObjectByName('Aiko · Trennwand Bodenmarkierung');
    if (!full || !low) throw new Error('Raumtrennwand ohne Schnittansicht.');
    full.visible = !cutaway;
    low.visible = cutaway;
}
