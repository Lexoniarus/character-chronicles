import * as THREE from 'three';
import { ART, animeSurface } from './environmentStyle.js';
import { groundedRamp } from './groundedPath.js';
import { AIKO_ACCESS, sidewalkOuterEdge } from './neighborhoodPlan.js';
import { STREET_LAYOUT } from './streetLayout.js';
import { supportedSlab, WORLD_SURFACE } from './worldSurface.js';
function block(parent, name, x, y, z, width, height, depth, color) {
    const object = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), animeSurface(color, 'soft3'));
    object.name = name;
    object.position.set(x, y, z);
    object.receiveShadow = true;
    object.castShadow = true;
    parent.add(object);
    return object;
}
function groundedBlock(parent, name, x, z, width, depth, topY, color) {
    const support = supportedSlab(topY, WORLD_SURFACE.ground - 0.004);
    return block(parent, name, x, support.centerY, z, width, support.height, depth, color);
}
function bush(parent, x, z, height, color = ART.leaf) {
    const planted = new THREE.Group();
    planted.name = 'Aiko · Pflanzgruppe';
    planted.userData.assetRole = 'plot.flora.bush';
    planted.userData.footprint = {
        x,
        z,
        halfX: 0.47,
        halfZ: 0.30
    };
    parent.add(planted);
    block(planted, 'Aiko · Pflanzenbeet Erde', x, -0.355, z, 0.54, 0.12, 0.45, ART.woodDeep);
    for (const sign of [
        -1,
        0,
        1
    ]){
        const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(0.52, 1), animeSurface(sign === 0 ? ART.leafDeep : color, 'soft3'));
        foliage.name = 'Aiko · Geschnittene Gartenpflanze';
        foliage.position.set(x + sign * 0.21, -0.19 + height * 0.55, z);
        foliage.scale.set(0.46, height, 0.52);
        foliage.castShadow = true;
        planted.add(foliage);
    }
    return planted;
}
export function buildAikoExterior() {
    const facade = new THREE.Group();
    facade.name = 'Aiko · Außenfassade';
    facade.userData.assetRole = 'aiko.house.exterior';
    const garden = new THREE.Group();
    garden.name = 'Aiko · Hausgarten und Grundstück';
    garden.userData.assetRole = 'aiko.plot';
    const roofDetails = new THREE.Group();
    roofDetails.name = 'Aiko · Dachdetails';
    roofDetails.userData.assetRole = 'aiko.house.roof.details';
    groundedBlock(facade, 'Aiko · Durchgehendes Hausfundament', 0, 0, 9.14, 7.20, WORLD_SURFACE.interiorFloor, 0xbab2ab);
    for (const panel of [
        [
            -2.73,
            1.48,
            -3.555,
            3.44,
            2.96,
            0.045
        ],
        [
            2.73,
            1.48,
            -3.555,
            3.44,
            2.96,
            0.045
        ],
        [
            0,
            0.33,
            -3.555,
            2.02,
            0.66,
            0.045
        ],
        [
            0,
            2.43,
            -3.555,
            2.02,
            1.06,
            0.045
        ],
        [
            -2.82,
            1.475,
            3.555,
            3.26,
            2.95,
            0.045
        ],
        [
            2.82,
            1.475,
            3.555,
            3.26,
            2.95,
            0.045
        ],
        [
            0,
            0.36,
            3.555,
            2.38,
            0.72,
            0.045
        ],
        [
            0,
            2.41,
            3.555,
            2.38,
            1.08,
            0.045
        ]
    ]){
        const [x, y, z, width, height, depth] = panel;
        block(facade, 'Aiko · Japanische Putz-Außenfassade', x, y, z, width, height, depth, ART.facadeCream);
    }
    for (const panel of [
        [
            -4.545,
            1.475,
            -0.885,
            0.045,
            2.95,
            5.21
        ],
        [
            -4.545,
            1.475,
            3.085,
            0.045,
            2.95,
            0.81
        ],
        [
            -4.545,
            2.275,
            2.20,
            0.045,
            1.35,
            0.96
        ],
        [
            4.545,
            1.475,
            -2.015,
            0.045,
            2.95,
            2.87
        ],
        [
            4.545,
            1.475,
            2.015,
            0.045,
            2.95,
            2.87
        ],
        [
            4.545,
            0.45,
            0,
            0.045,
            0.90,
            1.30
        ],
        [
            4.545,
            2.50,
            0,
            0.045,
            0.90,
            1.30
        ]
    ]){
        const [x, y, z, width, height, depth] = panel;
        block(facade, 'Aiko · Japanische Putz-Außenfassade', x, y, z, width, height, depth, ART.facadeCream);
    }
    for (const side of [
        -1,
        1
    ]){
        block(facade, 'Aiko · Japanische Holzsockel-Verkleidung', 0, 0.28, side * 3.605, 8.90, 0.43, 0.055, ART.woodLight);
        block(facade, 'Aiko · Schmale Fassadengesimsleiste', 0, 2.82, side * 3.605, 9.10, 0.095, 0.060, ART.woodDeep);
    }
    for (const side of [
        -1,
        1
    ]){
        block(facade, 'Aiko · Sockel Stirnseite', 0, -0.27, side * 3.53, 9.05, 0.25, 0.15, 0xbab2ab);
        block(facade, 'Aiko · Sockel Längsseite', side * 4.49, -0.27, 0, 0.15, 0.25, 6.97, 0xbab2ab);
        block(facade, 'Aiko · Horizontaler Holzabschluss', 0, 2.85, side * 3.54, 8.96, 0.13, 0.14, ART.woodDeep);
        for (const x of [
            -4.25,
            -1.24,
            1.24,
            4.25
        ]){
            block(facade, 'Aiko · Fassadenständer', x, 1.46, side * 3.56, 0.105, 2.80, 0.11, ART.woodLight);
        }
        const windowWidth = side < 0 ? 2.08 : 2.49;
        const revealX = side < 0 ? 1.045 : 1.21;
        block(facade, 'Aiko · Außenfenster Sturz', 0, 1.93, side * 3.57, windowWidth, 0.13, 0.13, ART.woodDeep);
        block(facade, 'Aiko · Außenfenster Sims', 0, 0.67, side * 3.62, windowWidth + 0.07, 0.11, 0.22, ART.woodLight);
        block(facade, 'Aiko · Fenster-Sonnenblende', 0, 2.09, side * 3.82, windowWidth + 0.18, 0.10, 0.54, ART.roofBlue);
        for (const x of [
            -revealX,
            revealX
        ]){
            block(facade, 'Aiko · Außenfenster Laibung', x, 1.28, side * 3.57, 0.10, 1.27, 0.13, ART.woodDeep);
        }
    }
    for (const x of [
        -4.51,
        4.51
    ]){
        block(facade, 'Aiko · Dachrinne und Seitenrahmen', x, 2.88, 0, 0.11, 0.16, 7.25, ART.woodDeep);
        for (const z of [
            -3.22,
            3.22
        ]){
            block(facade, 'Aiko · Eckständer', x, 1.41, z, 0.12, 2.82, 0.14, ART.woodLight);
        }
    }
    for (const z of [
        -0.65,
        0.65
    ]){
        block(facade, 'Aiko · Echtes Seitenfenster Laibung', 4.54, 1.48, z, 0.13, 1.23, 0.10, ART.woodDeep);
    }
    for (const y of [
        0.89,
        2.09
    ]){
        block(facade, 'Aiko · Seitenfenster Sims', 4.57, y, 0, 0.23, 0.10, 1.38, ART.woodLight);
    }
    block(facade, 'Aiko · Seitenfenster Regendach', 4.72, 2.19, 0, 0.49, 0.09, 1.51, ART.roofBlue);
    const porch = new THREE.Group();
    porch.name = 'Aiko · Seitlicher Hauseingang';
    porch.userData.assetRole = 'aiko.house.entry.side';
    facade.add(porch);
    block(porch, 'Aiko · Eingangs-Vordach', -4.88, 1.77, AIKO_ACCESS.entryZ, 0.94, 0.12, 1.48, ART.roofBlue);
    groundedBlock(porch, 'Aiko · Eingangsstufe', -4.85, AIKO_ACCESS.entryZ, 1.04, 1.35, WORLD_SURFACE.doorwayStep, ART.sidewalk);
    const canopyUndersideY = 1.77 - 0.12 / 2;
    for (const z of [
        1.62,
        2.78
    ]){
        const footingY = WORLD_SURFACE.doorwayStep;
        const height = canopyUndersideY - footingY;
        block(porch, 'Aiko · Vordachstütze', -5.23, footingY + height / 2, z, 0.105, height, 0.105, ART.woodDeep);
    }
    block(facade, 'Aiko · Klimaanlage', 4.92, 0.35, 2.25, 0.50, 0.60, 0.76, ART.paper);
    for (const y of [
        0.22,
        0.37,
        0.52
    ]){
        block(facade, 'Aiko · Klimagerät Lamellen', 5.187, y, 2.25, 0.015, 0.037, 0.53, ART.navy);
    }
    block(facade, 'Aiko · Regenfallrohr', 4.60, 1.43, -2.95, 0.075, 2.86, 0.075, ART.woodLight);
    for (const z of [
        -3.67,
        3.67
    ]){
        block(roofDetails, 'Aiko · Giebel-Lüftung', 0, 3.33, z, 0.66, 0.40, 0.045, ART.woodDeep);
        for (const y of [
            3.22,
            3.32,
            3.42
        ]){
            block(roofDetails, 'Aiko · Giebel-Lamellen', 0, y, z * 1.006, 0.54, 0.025, 0.023, ART.paper);
        }
        block(roofDetails, 'Aiko · Dachrinnenhalter', 0, 2.94, z, 9.45, 0.075, 0.11, ART.woodLight);
    }
    const xmin = -6.25;
    const xmax = 6.25;
    const front = AIKO_ACCESS.gateZ;
    const rear = 6.09;
    const parcelZ = (front + rear) / 2;
    const top = WORLD_SURFACE.ground - 0.012;
    const skirtBottom = WORLD_SURFACE.ground - 0.65;
    block(garden, 'Aiko · Erdunterbau für die Kugelwelt', 0, (top + skirtBottom) / 2, parcelZ, xmax - xmin - 0.13, top - skirtBottom, rear - front - 0.13, 0x948f82);
    block(garden, 'Aiko · Durchgehende Gartenerde', 0, top - 0.011, parcelZ, xmax - xmin - 0.14, 0.022, rear - front - 0.14, 0xaebd9f);
    const boundary = new THREE.Group();
    boundary.name = 'Aiko · Grundstücksgrenzen und Gartentor';
    boundary.userData.assetRole = 'aiko.plot.boundary';
    garden.add(boundary);
    for (const [start, end] of [
        [
            xmin,
            -5.76
        ],
        [
            -4.50,
            xmax
        ]
    ]){
        block(boundary, 'Aiko · Grundstücksgrenze vorne', (start + end) / 2, -0.225, front, end - start, 0.41, 0.16, 0xbcb6ae);
    }
    block(boundary, 'Aiko · Grundstücksgrenze hinten', 0, -0.225, rear, xmax - xmin, 0.41, 0.16, 0xbcb6ae);
    for (const x of [
        xmin,
        xmax
    ]){
        block(boundary, 'Aiko · Grundstücksgrenze seitlich', x, -0.225, (front + rear) / 2, 0.16, 0.41, rear - front, 0xbcb6ae);
    }
    for (const [x, z] of [
        [
            -5.73,
            front
        ],
        [
            -4.51,
            front
        ],
        [
            xmin,
            front
        ],
        [
            xmax,
            front
        ],
        [
            xmin,
            rear
        ],
        [
            xmax,
            rear
        ]
    ]){
        block(boundary, 'Aiko · Zaunpfosten', x, -0.105, z, 0.23, 0.65, 0.23, ART.woodDeep);
    }
    const plants = new THREE.Group();
    plants.name = 'Aiko · Bepflanzung und Töpfe';
    plants.userData.assetRole = 'aiko.plot.flora';
    garden.add(plants);
    for (const z of [
        -2.48,
        -1.20,
        0.08,
        1.43,
        2.80,
        4.62
    ]){
        bush(plants, 5.57, z, 0.44, ART.sage);
    }
    for (const x of [
        -3.55,
        -2.18,
        0.20,
        1.80,
        3.30
    ]){
        bush(plants, x, 5.45, 0.47, ART.leaf);
    }
    const access = new THREE.Group();
    access.name = 'Aiko · Weg zur Straße';
    access.userData.assetRole = 'aiko.plot.access';
    garden.add(access);
    const pathEndZ = -3.55;
    const frontStreet = STREET_LAYOUT.find((segment)=>segment.id === 'front');
    const sidewalkEdgeZ = sidewalkOuterEdge(frontStreet, 1);
    const pathNorthEnd = 2.70;
    groundedBlock(access, 'Aiko · Durchgehender Gartenweg', AIKO_ACCESS.gateX, (pathEndZ + pathNorthEnd) / 2, 1.10, pathNorthEnd - pathEndZ, WORLD_SURFACE.gardenPath, ART.sidewalk);
    access.add(groundedRamp({
        name: 'Aiko · Gestützter Übergang zum Gehweg',
        x: AIKO_ACCESS.gateX,
        zFrom: sidewalkEdgeZ,
        zTo: pathEndZ,
        topFrom: WORLD_SURFACE.sidewalk,
        topTo: WORLD_SURFACE.gardenPath,
        width: 1.10,
        color: ART.sidewalk
    }));
    groundedBlock(access, 'Aiko · Untere Haustürstufe', -5.35, AIKO_ACCESS.entryZ, 0.60, 1.35, -0.265, ART.woodLight);
    block(garden, 'Aiko · Briefkasten', -5.83, 0.40, -3.56, 0.42, 0.44, 0.23, ART.navy);
    block(garden, 'Aiko · Briefkasten Schlitz', -5.83, 0.51, -3.425, 0.28, 0.028, 0.018, ART.paper);
    block(garden, 'Aiko · Briefkastenpfahl', -5.83, -0.02, -3.56, 0.08, 0.69, 0.08, ART.woodDeep);
    for (const [x, z, tint] of [
        [
            5.12,
            -1.80,
            ART.pink
        ],
        [
            5.20,
            0.55,
            ART.aqua
        ],
        [
            5.02,
            3.80,
            ART.linen
        ]
    ]){
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.42, 10), animeSurface(tint, 'soft3'));
        pot.name = 'Aiko · Garten Blumentopf';
        pot.position.set(x, -0.22, z);
        plants.add(pot);
    }
    return {
        facade,
        garden,
        roofDetails
    };
}
