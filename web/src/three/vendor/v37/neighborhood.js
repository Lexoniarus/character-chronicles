import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { flat } from './vendor/sakura/toon.js';
import { animeSurface, ART } from './environmentStyle.js';
import { buildDistrictScenery } from './districtScenery.js';
import { buildStreetNetwork } from './streetNetwork.js';
import { FRONT_VERGE, NEAR_STREET_TREES } from './streetObjectPlan.js';
import { buildUtilityNetwork } from './utilityNetwork.js';
import { createResidentialHouse } from './residentialHouseKit.js';
import { buildNeighborhoodMarket, buildPocketPark } from './neighborhoodLandmarks.js';
import { NEAR_FRONTAGE, NEIGHBORHOOD_METRES, frontageSetback, sidewalkOuterEdge } from './neighborhoodPlan.js';
import { STREET_LAYOUT } from './streetLayout.js';
export const STREET = Object.freeze({
    centerZ: -7.55,
    buildingLineZ: -16.70,
    groundY: -0.25
});
export const RESIDENTIAL_SCALE = NEIGHBORHOOD_METRES.residentialScale;
function addMesh(parent, geometry, color, light = false) {
    const mesh = new THREE.Mesh(geometry, light ? animeSurface(color, 'soft3') : animeSurface(color));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
}
function box(parent, x, y, z, width, height, depth, color, soft = false) {
    const object = addMesh(parent, new THREE.BoxGeometry(width, height, depth), color, soft);
    object.position.set(x, y, z);
    return object;
}
function rounded(parent, x, y, z, width, height, depth, color, radius = 0.035) {
    const safeRadius = Math.min(radius, width * 0.45, height * 0.45, depth * 0.45);
    const object = addMesh(parent, new RoundedBoxGeometry(width, height, depth, 2, safeRadius), color, true);
    object.position.set(x, y, z);
    return object;
}
function cylinder(parent, x, y, z, radius, height, color, sides = 9) {
    const object = addMesh(parent, new THREE.CylinderGeometry(radius * 0.84, radius, height, sides), color);
    object.position.set(x, y, z);
    return object;
}
function foliage(parent, x, y, z, width, height, depth, color) {
    const object = addMesh(parent, new THREE.IcosahedronGeometry(1, 1), color, true);
    object.position.set(x, y, z);
    object.scale.set(width, height, depth);
    return object;
}
function shop() {
    const g = new THREE.Group();
    g.name = 'Sakura · Kleiner Laden';
    g.position.set(-6.0, STREET.groundY, STREET.buildingLineZ);
    const front = 1.58;
    box(g, 0, -0.07, 0, 3.30, 0.16, 3.26, 0xcac1bb);
    box(g, 0, 1.36, 0, 3.10, 2.72, 3.07, ART.facadeCream, true);
    box(g, 0, 0.11, 0, 3.25, 0.22, 3.20, 0xcac1bb);
    box(g, 0, 2.77, 0, 3.52, 0.23, 3.55, ART.roofTea);
    box(g, 0, 1.87, front + 0.20, 3.25, 0.14, 0.70, ART.roofTeal);
    box(g, 0, 2.05, front + 0.075, 2.44, 0.31, 0.08, ART.paper);
    box(g, -0.77, 1.03, front + 0.03, 1.28, 1.50, 0.08, ART.woodDeep);
    box(g, -0.77, 1.03, front + 0.085, 1.08, 1.33, 0.035, 0x83b0b4);
    box(g, 0.83, 0.92, front + 0.02, 0.95, 1.70, 0.10, ART.woodDeep);
    box(g, 0.83, 1.03, front + 0.083, 0.76, 1.34, 0.025, 0x99bec1);
    box(g, 0.83, 0.77, front + 0.101, 0.044, 1.12, 0.026, ART.paper);
    rounded(g, 1.15, 0.83, front + 0.119, 0.04, 0.09, 0.032, ART.woodLight, 0.01);
    for(let i = 0; i < 4; i += 1){
        const x = -0.46 + i * 0.33;
        rounded(g, x, 1.73, front + 0.28, 0.29, 0.33, 0.04, i % 2 ? ART.navy : ART.aqua, 0.012);
    }
    for (const x of [
        -1.38,
        1.38
    ]){
        box(g, x, 1.51, front + 0.30, 0.095, 1.0, 0.12, ART.woodDeep);
    }
    box(g, -0.71, 0.23, front + 0.20, 0.64, 0.22, 0.34, ART.woodLight);
    for (const x of [
        -0.97,
        -0.58
    ])rounded(g, x, 0.37, front + 0.35, 0.18, 0.22, 0.14, x < -0.8 ? ART.sage : ART.pink, 0.02);
    return g;
}
function sakuraTree(x, z, size) {
    const g = new THREE.Group();
    g.name = 'Sakura · Kirschbaum';
    g.position.set(x, -0.425, z);
    cylinder(g, 0, 1.22 * size, 0, 0.115 * size, 2.44 * size, ART.woodDeep);
    const clusters = [
        [
            -0.62,
            2.41,
            0.07,
            0.65
        ],
        [
            0.55,
            2.61,
            -0.28,
            0.76
        ],
        [
            0.02,
            3.01,
            0.30,
            0.84
        ],
        [
            0.58,
            2.17,
            0.27,
            0.51
        ],
        [
            -0.32,
            2.74,
            -0.37,
            0.57
        ]
    ];
    for(let i = 0; i < clusters.length; i += 1){
        const [dx, dy, dz, radius] = clusters[i];
        foliage(g, dx * size, dy * size, dz * size, radius * size, radius * 0.72 * size, radius * 0.89 * size, i % 2 ? ART.blossomLight : ART.blossom);
    }
    return g;
}
function vendingMachine(parent) {
    const g = new THREE.Group();
    g.name = 'Sakura · Getränkeautomat';
    g.userData.assetRole = 'street.furniture.vending';
    g.position.set(FRONT_VERGE.vending.x, -0.445, FRONT_VERGE.vending.z);
    rounded(g, 0, 0.70, 0, 0.58, 1.35, 0.47, ART.paper, 0.033);
    box(g, 0, 0.93, 0.249, 0.43, 0.58, 0.018, 0x5e7b90);
    for(let row = 0; row < 2; row += 1)for(let col = 0; col < 4; col += 1){
        rounded(g, -0.14 + col * 0.092, 1.08 - row * 0.19, 0.261, 0.068, 0.125, 0.015, [
            ART.aqua,
            ART.pink,
            ART.sage,
            ART.linen
        ][(row + col) % 4], 0.008);
    }
    box(g, -0.025, 0.33, 0.26, 0.37, 0.095, 0.02, 0x56677b);
    box(g, 0.18, 0.62, 0.254, 0.065, 0.17, 0.02, ART.navy);
    rounded(g, -0.02, 0.16, 0.265, 0.39, 0.065, 0.03, ART.roofBlue, 0.012);
    parent.add(g);
}
function cycle(parent, x, z) {
    const g = new THREE.Group();
    g.name = 'Sakura · Fahrrad';
    g.userData.assetRole = 'street.furniture.bicycle';
    g.position.set(x, -0.425, z);
    for (const offset of [
        -0.29,
        0.29
    ]){
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.025, 5, 18), animeSurface(ART.ink, 2));
        wheel.position.set(offset, 0.255, 0);
        g.add(wheel);
        cylinder(g, offset, 0.255, 0, 0.033, 0.025, ART.woodLight);
    }
    function rod(a, b, radius = 0.023) {
        const dir = b.clone().sub(a);
        const stick = addMesh(g, new THREE.CylinderGeometry(radius, radius, dir.length(), 6), ART.navy);
        stick.position.copy(a).add(b).multiplyScalar(0.5);
        stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    }
    const left = new THREE.Vector3(-0.29, 0.25, 0);
    const right = new THREE.Vector3(0.29, 0.25, 0);
    const top = new THREE.Vector3(-0.04, 0.55, 0);
    rod(left, top);
    rod(top, right);
    rod(left, right);
    rod(top, new THREE.Vector3(-0.13, 0.64, 0));
    rod(right, new THREE.Vector3(0.24, 0.78, 0));
    box(g, -0.16, 0.66, 0, 0.25, 0.03, 0.09, ART.woodDeep);
    box(g, 0.27, 0.79, 0, 0.28, 0.025, 0.05, ART.woodDeep);
    parent.add(g);
}
function residentialStreetDetails(parent) {
    const furniture = new THREE.Group();
    furniture.name = 'Sakura · Modulares Straßenmobiliar';
    furniture.userData.assetRole = 'street.furniture';
    parent.add(furniture);
    const mailbox = new THREE.Group();
    mailbox.name = 'Sakura · Japanischer Briefkasten';
    mailbox.userData.assetRole = 'street.furniture.mailbox';
    mailbox.position.set(FRONT_VERGE.mailbox.x, -0.205, FRONT_VERGE.mailbox.z);
    furniture.add(mailbox);
    box(mailbox, 0, 0.43, 0, 0.075, 0.86, 0.075, ART.woodDeep);
    rounded(mailbox, 0, 0.99, 0, 0.48, 0.43, 0.27, ART.navy, 0.035);
    rounded(mailbox, 0, 1.075, 0.143, 0.30, 0.031, 0.018, ART.paper, 0.010);
    box(mailbox, 0, 0.905, 0.145, 0.37, 0.065, 0.017, ART.woodLight);
    rounded(mailbox, 0, 1.20, 0, 0.52, 0.035, 0.31, ART.woodDeep, 0.010);
    const mirror = new THREE.Group();
    mirror.name = 'Sakura · Verkehrsspiegel an der Kreuzung';
    mirror.userData.assetRole = 'street.furniture.traffic-mirror';
    mirror.position.set(FRONT_VERGE.mirror.x, -0.205, FRONT_VERGE.mirror.z);
    furniture.add(mirror);
    cylinder(mirror, 0, 1.18, 0, 0.045, 2.36, 0x858d94);
    const orange = addMesh(mirror, new THREE.TorusGeometry(0.31, 0.043, 9, 24), 0xdd9c6d);
    orange.position.set(0, 2.12, 0.05);
    const glass = addMesh(mirror, new THREE.CircleGeometry(0.27, 24), 0x9ebbc6, true);
    glass.position.set(0, 2.12, 0.071);
    glass.castShadow = false;
    const drains = new THREE.Group();
    drains.name = 'Sakura · Gullys und Straßenabläufe';
    drains.userData.assetRole = 'road.drains';
    furniture.add(drains);
    for (const x of [
        -23.0,
        -19.0,
        11.0,
        20.0,
        26.0
    ]){
        rounded(drains, x, -0.314, -8.49, 0.51, 0.025, 0.26, ART.woodDeep, 0.012);
        for(let slit = -2; slit <= 2; slit += 1){
            box(drains, x + slit * 0.088, -0.295, -8.49, 0.019, 0.009, 0.207, ART.navy);
        }
    }
    const planters = new THREE.Group();
    planters.name = 'Sakura · Vorgartenkübel';
    planters.userData.assetRole = 'street.furniture.planters';
    furniture.add(planters);
    const colors = [
        ART.sage,
        ART.pink,
        ART.facadeBlue,
        ART.linen
    ];
    FRONT_VERGE.planters.forEach(({ x, z }, index)=>{
        const color = colors[index];
        rounded(planters, x, -0.235, z, 0.69, 0.39, 0.38, color, 0.028);
        box(planters, x, -0.051, z, 0.58, 0.038, 0.30, ART.woodDeep);
        for (const offset of [
            -0.20,
            0.02,
            0.19
        ]){
            foliage(planters, x + offset, 0.17, z, 0.13, 0.23 + Math.abs(offset) * 0.25, 0.14, offset < 0 ? ART.leafDeep : ART.leaf);
        }
    });
}
export function buildNeighborhood() {
    const world = new THREE.Group();
    world.name = 'Sakura · Kleine Nachbarschaft';
    world.userData.worldLayout = 'flat-local-XZ';
    world.userData.futureProjection = 'separate Sakura-like spherical projection';
    world.userData.buildingShells = 'metre-scale 360 house kits; interiors and entry deferred';
    world.userData.localWalkability = 'Aiko stays inside; street routes are future-only';
    world.add(buildStreetNetwork());
    world.userData.streetTopology = 'shared graph: road positions, curbs, markings and lots';
    const facadeColors = {
        blue: ART.facadeBlue,
        sage: ART.facadeSage,
        rose: ART.facadeRose,
        cream: ART.facadeCream
    };
    const roofColors = {
        blue: ART.roofBlue,
        tea: ART.roofTea,
        teal: ART.roofTeal
    };
    for (const home of NEAR_FRONTAGE){
        const homeGroup = createResidentialHouse({
            x: home.x,
            z: home.z,
            width: home.width,
            wall: facadeColors[home.facade],
            roof: roofColors[home.roof],
            variant: home.variant,
            connectionMetres: frontageSetback(home) + NEIGHBORHOOD_METRES.plotWallThickness * RESIDENTIAL_SCALE.depth / 2
        });
        world.add(homeGroup);
    }
    const shopGroup = shop();
    shopGroup.position.x = -7.5;
    shopGroup.scale.set(RESIDENTIAL_SCALE.width, RESIDENTIAL_SCALE.height, RESIDENTIAL_SCALE.depth);
    world.add(shopGroup);
    const frontRoad = STREET_LAYOUT.find((road)=>road.id === 'front');
    const rearRoad = STREET_LAYOUT.find((road)=>road.id === 'rear');
    const lane = STREET_LAYOUT.find((road)=>road.id === 'lane');
    const gateDistance = NEIGHBORHOOD_METRES.plotFront * RESIDENTIAL_SCALE.depth;
    const rearConnection = 18.0 - gateDistance - sidewalkOuterEdge(rearRoad, 1);
    const adjacentConnection = 1.30 - gateDistance - sidewalkOuterEdge(frontRoad, 1);
    for (const extra of [
        {
            variant: 6,
            x: -10.5,
            z: -28.5,
            angle: Math.PI / 2,
            connectionMetres: sidewalkOuterEdge(lane, -1) - (-10.5 + gateDistance),
            wall: ART.facadeSage,
            roof: ART.roofTeal
        },
        {
            variant: 7,
            x: 26.0,
            z: 18.0,
            angle: Math.PI,
            connectionMetres: rearConnection,
            wall: ART.facadeBlue,
            roof: ART.roofTea
        },
        {
            variant: 8,
            x: -15.2,
            z: 1.30,
            angle: Math.PI,
            connectionMetres: adjacentConnection,
            wall: ART.facadeCream,
            roof: ART.roofBlue
        },
        {
            variant: 9,
            x: 15.2,
            z: 1.30,
            angle: Math.PI,
            connectionMetres: adjacentConnection,
            wall: ART.facadeRose,
            roof: ART.roofTeal
        },
        {
            variant: 10,
            x: -12.0,
            z: 18.0,
            angle: Math.PI,
            connectionMetres: rearConnection,
            wall: ART.facadeBlue,
            roof: ART.roofBlue
        },
        {
            variant: 11,
            x: 12.0,
            z: 18.0,
            angle: Math.PI,
            connectionMetres: rearConnection,
            wall: ART.facadeSage,
            roof: ART.roofTea
        },
        {
            variant: 12,
            x: 0,
            z: 18.0,
            angle: Math.PI,
            connectionMetres: rearConnection,
            wall: ART.facadeCream,
            roof: ART.roofBlue
        },
        {
            variant: 13,
            x: -27.0,
            z: 18.0,
            angle: Math.PI,
            connectionMetres: rearConnection,
            wall: ART.facadeRose,
            roof: ART.roofTeal
        }
    ]){
        const sideHome = createResidentialHouse({
            x: extra.x,
            z: extra.z,
            width: 3.42,
            wall: extra.wall,
            roof: extra.roof,
            variant: extra.variant,
            connectionMetres: extra.connectionMetres
        });
        sideHome.rotation.y = extra.angle;
        world.add(sideHome);
    }
    const trees = new THREE.Group();
    trees.name = 'Sakura · Freistehende Straßenbäume';
    trees.userData.assetRole = 'street.flora.trees';
    world.add(trees);
    for (const tree of NEAR_STREET_TREES){
        trees.add(sakuraTree(tree.x, tree.z, tree.size));
    }
    world.add(buildUtilityNetwork());
    vendingMachine(world);
    cycle(world, FRONT_VERGE.cycle.x, FRONT_VERGE.cycle.z);
    const grass = new THREE.Group();
    grass.name = 'Sakura · Pflanzinseln im Grünstreifen';
    grass.userData.assetRole = 'street.flora.verge';
    world.add(grass);
    for (const { x, z } of FRONT_VERGE.planting){
        cylinder(grass, x, -0.25, z, 0.18, 0.34, ART.woodDeep);
        foliage(grass, x, 0.25, z, 0.29, 0.35, 0.27, x < 0 ? ART.leaf : ART.leafDeep);
    }
    residentialStreetDetails(world);
    world.add(buildNeighborhoodMarket(), buildPocketPark());
    world.add(buildDistrictScenery());
    return world;
}
