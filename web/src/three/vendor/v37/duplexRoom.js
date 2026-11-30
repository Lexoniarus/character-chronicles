import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ART, animeSurface } from './environmentStyle.js';
import { buildDuplexBathroom } from './bathroom.js';
import { buildRoom } from './room.js';
import { createFurnitureModel } from './furnitureFactory.js';
import { FURNITURE_LAYOUT, furnitureObstacles, furniturePlacement } from './furnitureLayout.js';
import { buildBathroomSideWall, buildInteriorPartitions, PARTITION_PLAN, partitionObstacles, setPartitionCutaway } from './interiorPartitions.js';
import { DUPLEX_FLOOR_RISE, DUPLEX_INNER_HALF_WIDTH, DUPLEX_INNER_HALF_DEPTH, DUPLEX_STAIR_X } from './duplexRoomGeometry.js';
import { AIKO_RESIDENCE_OPENINGS } from './vendor/sakura-crossing/world/occupiedResidence.js';
export { DUPLEX_FLOOR_RISE, DUPLEX_INNER_HALF_WIDTH, DUPLEX_INNER_HALF_DEPTH } from './duplexRoomGeometry.js';
const w = DUPLEX_INNER_HALF_WIDTH;
const d = DUPLEX_INNER_HALF_DEPTH;
const upstairs = DUPLEX_FLOOR_RISE;
const walkBounds = {
    minX: -3.77,
    maxX: 3.77,
    minZ: -3.58,
    maxZ: 3.58
};
export function buildDuplexRoom({ partitionPlan = PARTITION_PLAN } = {}) {
    const donor = buildRoom({
        includeNeighborhood: false,
        includeHouseExterior: false
    }).root;
    const root = new THREE.Group();
    root.name = 'Aiko · Maisonette im Sakura-Haus';
    const ground = new THREE.Group();
    ground.name = 'Aiko · Erdgeschoss · Wohnen und Küche';
    const upper = new THREE.Group();
    upper.name = 'Aiko · Obergeschoss · Schlafen und Arbeiten';
    const stairs = new THREE.Group();
    stairs.name = 'Aiko · Treppe zwischen den Etagen';
    root.add(ground, upper, stairs);
    const wallMaterial = animeSurface(ART.cream, 'soft3');
    const timber = animeSurface(ART.woodLight, 'soft3');
    const edge = animeSurface(ART.woodDeep);
    const metal = animeSurface(ART.navy);
    const clearPane = new THREE.MeshBasicMaterial({
        color: 0xc3e6ec,
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
        side: THREE.DoubleSide
    });
    function part(parent, name, geometry, material, x, y, z) {
        const result = new THREE.Mesh(geometry, material);
        result.name = name;
        result.position.set(x, y, z);
        result.castShadow = material !== clearPane;
        result.receiveShadow = true;
        parent.add(result);
        return result;
    }
    function box(parent, name, x, y, z, bw, bh, bd, material) {
        return part(parent, name, new THREE.BoxGeometry(bw, bh, bd), material, x, y, z);
    }
    box(ground, 'Aiko · Parkett Erdgeschoss', 0, -0.09, 0, w * 2, 0.18, d * 2, timber);
    for(let x = -3.75; x <= 3.75; x += 0.34){
        box(ground, 'Aiko · Bodendiele', x, 0.008, 0, 0.018, 0.012, d * 2 - 0.14, edge);
    }
    const slitRight = -2.95;
    const slitLeft = -3.985;
    const holeFront = 3.14;
    const holeBack = -1.10;
    const slabThickness = 0.14;
    const slabY = upstairs - slabThickness / 2;
    box(upper, 'Aiko · Decke über Erdgeschoss · Hauptfläche', (slitRight + w) / 2, slabY, 0, w - slitRight, slabThickness, d * 2, timber);
    box(upper, 'Aiko · Decke über Erdgeschoss · Weststreifen', (-w + slitLeft) / 2, slabY, 0, slitLeft + w, slabThickness, d * 2, timber);
    box(upper, 'Aiko · Treppenpodest am Kanal', (slitLeft + slitRight) / 2, slabY, (-d + holeBack) / 2, slitRight - slitLeft, slabThickness, holeBack + d, timber);
    box(upper, 'Aiko · Deckenteil vor Straßenseite', (slitLeft + slitRight) / 2, slabY, (holeFront + d) / 2, slitRight - slitLeft, slabThickness, d - holeFront, timber);
    const lowerWalls = {};
    const upperWalls = {};
    for (const side of [
        'front',
        'back',
        'west',
        'east'
    ]){
        lowerWalls[side] = new THREE.Group();
        lowerWalls[side].name = `Aiko · Innenwand EG · ${side}`;
        ground.add(lowerWalls[side]);
        upperWalls[side] = new THREE.Group();
        upperWalls[side].name = `Aiko · Innenwand OG · ${side}`;
        upper.add(upperWalls[side]);
        const isZ = side === 'front' || side === 'back';
        const sign = side === 'front' || side === 'east' ? 1 : -1;
        const plane = sign * (isZ ? d : w);
        const span = isZ ? 2 * w : 2 * d;
        for (const [floor, bottom, top, holder] of [
            [
                0,
                0,
                upstairs,
                lowerWalls[side]
            ],
            [
                1,
                upstairs,
                5.015,
                upperWalls[side]
            ]
        ]){
            const open = AIKO_RESIDENCE_OPENINGS.filter((o)=>o.wall === side && (floor === 0 ? o.bottom < 2.72 : o.bottom >= 2.72));
            const levels = [
                ...new Set([
                    bottom,
                    top,
                    ...open.flatMap((o)=>[
                            o.bottom - 0.425,
                            o.top - 0.425
                        ])
                ])
            ].sort((a, b)=>a - b);
            function wallPiece(lateral, y, run, height) {
                if (run <= 0.0001 || height <= 0.0001) return;
                box(holder, 'Aiko · Massive Innenwand', isZ ? lateral : plane, y, isZ ? plane : lateral, isZ ? run : 0.11, height, isZ ? 0.11 : run, wallMaterial);
            }
            for(let i = 1; i < levels.length; i++){
                const low = levels[i - 1];
                const high = levels[i];
                const cuts = open.filter((o)=>o.bottom - 0.425 < high && o.top - 0.425 > low).sort((a, b)=>a.center - b.center);
                let cursor = -span / 2;
                for (const opening of cuts){
                    const left = opening.center - opening.width / 2;
                    wallPiece((cursor + left) / 2, (low + high) / 2, left - cursor, high - low);
                    cursor = opening.center + opening.width / 2;
                }
                wallPiece((cursor + span / 2) / 2, (low + high) / 2, span / 2 - cursor, high - low);
            }
            for (const opening of open){
                const low = opening.bottom - 0.425;
                const high = opening.top - 0.425;
                const midY = (low + high) / 2;
                for (const offset of [
                    -1,
                    1
                ]){
                    const offsetX = opening.center + offset * (opening.width / 2 - 0.035);
                    box(holder, 'Aiko · Fensterrahmen senkrecht', isZ ? offsetX : plane, midY, isZ ? plane : offsetX, isZ ? 0.065 : 0.13, high - low, isZ ? 0.13 : 0.065, metal);
                    box(holder, 'Aiko · Fensterrahmen waagerecht', isZ ? opening.center : plane, midY + offset * ((high - low) / 2 - 0.035), isZ ? plane : opening.center, isZ ? opening.width : 0.13, 0.065, isZ ? 0.13 : opening.width, metal);
                }
                if (opening.kind === 'door') {
                    box(holder, 'Aiko · Eingangstür', opening.center, midY, plane - 0.013, opening.width - 0.10, high - low - 0.08, 0.065, metal);
                    box(holder, 'Aiko · Türgriff', opening.center - 0.27, 0.88, plane - 0.09, 0.18, 0.045, 0.075, timber);
                } else {
                    const pane = part(holder, 'Aiko · Wirklich durchsichtiges Fenster', new THREE.PlaneGeometry(opening.width - 0.1, high - low - 0.1), clearPane, opening.center, midY, plane - sign * 0.035);
                    pane.castShadow = false;
                    box(holder, 'Aiko · Schiebefenster Mittelsteg', opening.center, midY, plane - sign * 0.08, 0.042, high - low, 0.085, metal);
                    box(holder, 'Aiko · Fensterbank', opening.center, low - 0.065, plane - sign * 0.15, opening.width + 0.13, 0.075, 0.29, timber);
                }
            }
        }
    }
    const partitions = partitionPlan.map((plan)=>{
        const part = buildInteriorPartitions(plan);
        (plan.floor === 0 ? ground : upper).add(part);
        return part;
    });
    const bathroomDivider = buildBathroomSideWall();
    upper.add(bathroomDivider);
    partitions.push(bathroomDivider);
    const bathroom = buildDuplexBathroom();
    upper.add(bathroom);
    const editableFurniture = new Map();
    function moveFurniture(name, parent, origin, target, rotate = 0, elevation = 0) {
        const furniture = donor.getObjectByName(name);
        if (!furniture) throw new Error(`Wohnungsinventar fehlt: ${name}`);
        furniture.parent?.remove(furniture);
        const carrier = new THREE.Group();
        carrier.name = `V18 · Standort ${name}`;
        carrier.position.set(target.x, elevation, target.z);
        carrier.rotation.y = rotate;
        furniture.position.x -= origin.x;
        furniture.position.z -= origin.z;
        carrier.add(furniture);
        parent.add(carrier);
        return carrier;
    }
    for (const placement of FURNITURE_LAYOUT){
        const floor = placement.floor === 0 ? ground : upper;
        if (placement.sourceOrigin) {
            const carrier = moveFurniture(placement.name, floor, placement.sourceOrigin, {
                x: placement.x,
                z: placement.z
            }, placement.rotation, placement.floor * upstairs);
            if (placement.id !== 'cushions' && placement.id !== 'coffee_book' && placement.id !== 'teacup') {
                carrier.userData.editorId = placement.id;
                editableFurniture.set(placement.id, carrier);
            }
            const original = carrier.getObjectByName(placement.name);
            if (!original) throw new Error('Möbelbaugruppe fehlt: ' + placement.name);
            if (placement.kind) {
                original.clear();
                original.position.set(0, 0, 0);
                original.scale.set(1, 1, 1);
                original.rotation.set(0, 0, 0);
                original.add(createFurnitureModel(placement.kind));
            } else if (placement.id === 'cushions') {
                original.visible = false;
            }
        } else if (placement.kind) {
            const model = new THREE.Group();
            model.name = placement.name;
            model.position.set(placement.x, placement.floor * upstairs, placement.z);
            model.rotation.y = placement.rotation ?? 0;
            model.add(createFurnitureModel(placement.kind));
            floor.add(model);
            model.userData.editorId = placement.id;
            editableFurniture.set(placement.id, model);
        }
    }
    const studyChair = upper.getObjectByName('Aiko · Schreibtischstuhl');
    if (studyChair instanceof THREE.Group) {
        studyChair.position.z += 0.30;
        const backrest = new THREE.Mesh(new RoundedBoxGeometry(0.50, 0.35, 0.11, 3, 0.047), animeSurface(ART.sage, 'soft3'));
        backrest.name = 'Aiko · Schreibtischstuhl hohe Polsterlehne';
        backrest.position.set(2.38, 0.545, 0.74);
        backrest.castShadow = true;
        studyChair.add(backrest);
    }
    const coffeeTablePlacement = furniturePlacement('coffee_table');
    const coffeeTable = new THREE.Group();
    coffeeTable.name = 'Aiko · Couchtisch mit Teppich';
    coffeeTable.position.set(coffeeTablePlacement.x, 0, coffeeTablePlacement.z);
    coffeeTable.userData.editorId = 'coffee_table';
    ground.add(coffeeTable);
    editableFurniture.set('coffee_table', coffeeTable);
    for (const child of [
        ...donor.children
    ]){
        if (!(child instanceof THREE.Mesh)) continue;
        const { x, y, z } = child.position;
        const coffee = child.name === 'Aiko · Couchtischplatte' || y > 0.09 && y < 0.20 && [
            -0.9,
            0.24
        ].some((v)=>Math.abs(x - v) < 0.04) && [
            0.61,
            1.13
        ].some((v)=>Math.abs(z - v) < 0.04);
        const rug = Math.abs(x + 0.35) < 0.01 && Math.abs(z - 0.83) < 0.01 && y < 0.04;
        if (coffee || rug) {
            donor.remove(child);
            child.position.x -= coffeeTablePlacement.x;
            child.position.z -= coffeeTablePlacement.z;
            coffeeTable.add(child);
        }
    }
    for (const accessoryId of [
        'coffee_book',
        'teacup'
    ]){
        const accessoryName = furniturePlacement(accessoryId).name;
        const carrier = ground.children.find((child)=>child.name === 'V18 · Standort ' + accessoryName);
        if (!carrier) throw new Error('Couchtisch-Accessoire fehlt: ' + accessoryId);
        ground.remove(carrier);
        carrier.position.x -= coffeeTablePlacement.x;
        carrier.position.z -= coffeeTablePlacement.z;
        coffeeTable.add(carrier);
    }
    for (const id of [
        'bath_shower',
        'bath_sink',
        'bath_toilet'
    ]){
        const placement = furniturePlacement(id);
        const fixture = bathroom.getObjectByName(placement.name);
        if (!fixture) throw new Error('Badausstattung fehlt: ' + id);
        const carrier = new THREE.Group();
        carrier.name = 'V21 · Verschiebbare ' + placement.name;
        carrier.position.set(placement.x, 0, placement.z);
        fixture.position.set(-placement.x, 0, -placement.z);
        bathroom.add(carrier);
        carrier.add(fixture);
        carrier.userData.editorId = id;
        editableFurniture.set(id, carrier);
    }
    const oldBack = donor.getObjectByName('Aiko · Rückwand');
    const tiles = new THREE.Group();
    tiles.name = 'Aiko · Wiederverwendete Küchenrückwand';
    tiles.position.set(3.78, 0, -1.95);
    tiles.rotation.y = -Math.PI / 2;
    ground.add(tiles);
    for (const child of [
        ...oldBack.children
    ]){
        if (child.position.x > 1.85 && child.position.x < 3.38 && child.position.z > -3.40 && child.position.z < -3.14 && child.position.y < 1.80) {
            oldBack.remove(child);
            child.position.x -= 2.53;
            child.position.z += 3.3;
            tiles.add(child);
        }
    }
    const utensils = oldBack.getObjectByName('Aiko · Küchenwerkzeug an der Wand');
    if (utensils) {
        utensils.parent?.remove(utensils);
        utensils.position.set(-2.53, 0, 3.3);
        tiles.add(utensils);
    }
    const oldWindow = donor.getObjectByName('Aiko · Schiebefenster');
    const rearRight = oldWindow.clone(true);
    for (const [group, center, label] of [
        [
            oldWindow,
            -1.6,
            'Aiko · Kanalfenster links'
        ],
        [
            rearRight,
            1.6,
            'Aiko · Kanalfenster rechts'
        ]
    ]){
        group.parent?.remove(group);
        group.name = label;
        group.scale.x = 0.74;
        group.position.set(center, 0, -0.50);
        lowerWalls.back.add(group);
    }
    moveFurniture('Aiko · Wanduhr mit Zeigern', upper, {
        x: 3.18,
        z: -3.26
    }, {
        x: 0,
        z: -3.73
    }, 0, 1.62);
    for (const child of [
        ...oldBack.children
    ]){
        if (!(child instanceof THREE.Mesh)) continue;
        if (Math.abs(child.position.x - 3.18) < 0.02 && Math.abs(child.position.y - 2.36) < 0.02 && Math.abs(child.position.z + 3.29) < 0.03) {
            oldBack.remove(child);
            child.position.set(child.position.x - 3.18, child.position.y + 1.62, child.position.z - 0.47);
            upper.add(child);
        }
    }
    const oldLeft = donor.getObjectByName('Aiko · Linke Wand');
    for (const child of [
        ...oldLeft.children
    ]){
        if (child.position.x > -4.34 && child.position.x < -4.19 && child.position.z > -1.50 && child.position.z < -1.0 && child.position.y > 1.5 && child.position.y < 2.1) {
            oldLeft.remove(child);
            child.position.x += 0.40;
            child.position.z -= 1.35;
            child.position.y += upstairs;
            upper.add(child);
        }
    }
    for (const child of [
        ...donor.children
    ]){
        if (!(child instanceof THREE.Mesh)) continue;
        if (Math.abs(child.position.x) < 0.02 && Math.abs(child.position.z - 0.10) < 0.02 && (Math.abs(child.position.y - 2.63) < 0.02 || Math.abs(child.position.y - 2.88) < 0.02)) {
            donor.remove(child);
            child.position.y -= 0.73;
            ground.add(child);
        }
    }
    const stairX = DUPLEX_STAIR_X;
    const startZ = 3.02;
    const endZ = -1.20;
    const steps = 13;
    const tread = (startZ - endZ) / steps;
    for(let i = 0; i < steps; i++){
        const height = (i + 1) / steps * upstairs;
        box(stairs, `Aiko · Treppenstufe ${i + 1}`, stairX, height / 2, startZ - (i + 0.5) * tread, 0.88, height, tread - 0.014, timber);
        box(stairs, 'Aiko · Treppenkante', stairX, height + 0.009, startZ - (i + 0.5) * tread, 0.90, 0.018, tread - 0.005, edge);
    }
    for(let i = 0; i <= steps; i += 2){
        const y = i / steps * upstairs;
        box(stairs, 'Aiko · Treppengeländer Pfosten', slitRight - 0.02, y + 0.30, startZ - i * tread, 0.048, 0.62, 0.048, metal);
    }
    const handrail = box(stairs, 'Aiko · Treppenhandlauf', slitRight - 0.02, upstairs / 2 + 0.62, (startZ + endZ) / 2, 0.066, 0.07, Math.hypot(upstairs, startZ - endZ), timber);
    handrail.rotation.x = Math.atan2(upstairs, startZ - endZ);
    for(let z = -0.8; z < 2.8; z += 0.72){
        box(upper, 'Aiko · Brüstung an der Treppe', slitRight + 0.05, upstairs + 0.39, z, 0.075, 0.78, 0.052, edge);
    }
    box(upper, 'Aiko · Brüstung Handlauf', slitRight + 0.05, upstairs + 0.80, 0.95, 0.09, 0.065, 3.72, timber);
    const floorAreas = [
        {
            bounds: walkBounds,
            radius: 0.21,
            obstacles: [
                ...furnitureObstacles(0),
                ...partitionObstacles(0, partitionPlan)
            ]
        },
        {
            bounds: walkBounds,
            radius: 0.21,
            obstacles: [
                ...furnitureObstacles(1),
                ...partitionObstacles(1, partitionPlan)
            ]
        }
    ];
    const furnitureOverrides = {};
    function furniturePose(id) {
        const object = editableFurniture.get(id);
        if (!object) throw new RangeError('Dieses Möbelstück ist nicht bearbeitbar: ' + id);
        return {
            x: object.position.x,
            z: object.position.z,
            rotation: object.rotation.y
        };
    }
    function setFurniturePose(id, pose) {
        const object = editableFurniture.get(id);
        if (!object) throw new RangeError('Dieses Möbelstück ist nicht bearbeitbar: ' + id);
        if (![
            pose.x,
            pose.z,
            pose.rotation
        ].every(Number.isFinite) || Math.abs(pose.x) > 100 || Math.abs(pose.z) > 100 || Math.abs(pose.rotation) > 1000) {
            throw new RangeError('Ungültige Möbelkoordinaten.');
        }
        object.position.x = pose.x;
        object.position.z = pose.z;
        object.rotation.y = pose.rotation;
        furnitureOverrides[id] = {
            ...pose
        };
        for (const floor of [
            0,
            1
        ]){
            floorAreas[floor].obstacles = [
                ...furnitureObstacles(floor, furnitureOverrides),
                ...partitionObstacles(floor, partitionPlan)
            ];
        }
    }
    let selectedFloor = 0;
    let wallMode = 'auto';
    return {
        root,
        area: floorAreas[0],
        floorAreas,
        editableFurniture,
        furniturePose,
        setFurniturePose,
        floorView: ()=>selectedFloor,
        setFloorView (floor) {
            if (floor !== 0 && floor !== 1) throw new RangeError('Unbekannte Etage.');
            selectedFloor = floor;
        },
        setInteriorWallMode (mode) {
            if (![
                'auto',
                'full',
                'hidden'
            ].includes(mode)) {
                throw new RangeError('Unbekannte Wandansicht.');
            }
            wallMode = mode;
        },
        setExteriorView (enabled) {
            root.userData.exteriorView = enabled;
        },
        updateCameraWalls (cameraPosition, distance) {
            const outside = root.userData.exteriorView === true;
            upper.visible = outside || selectedFloor === 1;
            const hidePartitions = wallMode === 'hidden' || wallMode === 'auto' && !outside && (distance > 5.8 || cameraPosition.y > selectedFloor * upstairs + 2.65);
            for (const partition of partitions)setPartitionCutaway(partition, hidePartitions);
            const walls = outside ? {
                front: true,
                back: true,
                east: true,
                west: true
            } : {
                front: cameraPosition.z < d,
                back: cameraPosition.z > -d,
                east: cameraPosition.x < w,
                west: cameraPosition.x > -w
            };
            for (const side of [
                'front',
                'back',
                'east',
                'west'
            ]){
                lowerWalls[side].visible = walls[side];
                upperWalls[side].visible = walls[side];
            }
        }
    };
}
