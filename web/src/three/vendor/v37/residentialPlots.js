import * as THREE from 'three';
import { ART, animeSurface } from './environmentStyle.js';
import { groundedRamp } from './groundedPath.js';
import { NEIGHBORHOOD_METRES } from './neighborhoodPlan.js';
function brick(parent, name, x, y, z, width, height, depth, color) {
    const item = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), animeSurface(color, 'soft3'));
    item.name = name;
    item.position.set(x, y, z);
    item.castShadow = false;
    item.receiveShadow = true;
    parent.add(item);
    return item;
}
export function attachResidentialPlot(home, width, variant, spec) {
    const plot = new THREE.Group();
    plot.name = `Sakura · Grundstück ${variant}`;
    plot.userData.assetRole = 'residential.plot';
    const edge = width / 2 + 0.82;
    const front = NEIGHBORHOOD_METRES.plotFront * NEIGHBORHOOD_METRES.residentialScale.depth;
    const back = -2.31 * NEIGHBORHOOD_METRES.residentialScale.depth;
    const gateX = spec.gateX;
    home.add(plot);
    const boundaries = new THREE.Group();
    boundaries.name = 'Grundstücksmodul · Einfriedung';
    boundaries.userData.assetRole = 'plot.boundary';
    plot.add(boundaries);
    const gateLeft = gateX - 0.68;
    const gateRight = gateX + 0.68;
    for (const [from, to] of [
        [
            -edge,
            gateLeft
        ],
        [
            gateRight,
            edge
        ]
    ]){
        brick(boundaries, 'Sakura · Gartenmauer mit Toröffnung', (from + to) / 2, 0.24, front, to - from, 0.48, 0.14, 0xbdb6af);
    }
    for (const x of [
        -edge,
        edge
    ]){
        brick(boundaries, 'Sakura · Grundstück-Seitenmauer', x, 0.24, (front + back) / 2, 0.14, 0.48, front - back, 0xbdb6af);
        for (const z of [
            back,
            0.1,
            front
        ]){
            brick(boundaries, 'Sakura · Grundstück-Zaunpfosten', x, 0.37, z, 0.20, 0.74, 0.20, ART.woodDeep);
        }
    }
    brick(boundaries, 'Sakura · Grundstück Rückgrenze', 0, 0.24, back, edge * 2, 0.48, 0.14, 0xbdb6af);
    for (const x of [
        gateLeft,
        gateRight
    ]){
        brick(boundaries, 'Sakura · Gartentorpfosten', x, 0.37, front, 0.20, 0.74, 0.20, ART.woodDeep);
    }
    const entry = new THREE.Group();
    entry.name = 'Grundstücksmodul · Weg und Anschluss';
    entry.userData.assetRole = 'plot.access';
    plot.add(entry);
    const pathStartZ = spec.houseDepth / 2 + 1.10;
    const pathEndZ = front + 0.07;
    if (pathStartZ >= front) throw new RangeError('The plot has no route to its gate.');
    brick(entry, 'Sakura · Durchgehender, beschriftungsfreier Gartenweg', gateX, 0.06, (pathStartZ + pathEndZ) / 2, 0.96, 0.12, pathEndZ - pathStartZ, ART.sidewalk);
    if (spec.streetConnectionMetres > 0.001) {
        const ramp = groundedRamp({
            name: 'Sakura · Grundstücksanschluss an Gehweg',
            x: gateX,
            zFrom: front,
            zTo: front + spec.streetConnectionMetres,
            topFrom: 0.12,
            topTo: 0.22,
            groundY: -0.004,
            width: 0.96,
            color: ART.sidewalk
        });
        entry.add(ramp);
    }
    const planting = new THREE.Group();
    planting.name = 'Grundstücksmodul · Bepflanzung und Alltagsobjekte';
    planting.userData.assetRole = 'plot.props';
    plot.add(planting);
    for (const x of [
        -edge + 0.57,
        -edge + 1.02,
        -0.55
    ]){
        for (const z of [
            spec.houseDepth / 2 + 0.74,
            spec.houseDepth / 2 + 1.15
        ]){
            const greenery = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), animeSurface(variant % 2 ? ART.leafDeep : ART.leaf, 'soft3'));
            greenery.name = 'Sakura · Heckenpflanze';
            greenery.position.set(x, 0.26, z);
            greenery.scale.set(1, 0.70, 0.68);
            planting.add(greenery);
        }
    }
    brick(planting, 'Sakura · Briefkastensäule', -edge + 0.38, 0.52, front - 0.30, 0.10, 1.04, 0.10, ART.woodDeep);
    brick(planting, 'Sakura · Hausbriefkasten', -edge + 0.38, 1.00, front - 0.30, 0.41, 0.26, 0.27, variant % 2 ? ART.navy : ART.roofTeal);
    brick(planting, 'Sakura · Briefschlitz', -edge + 0.38, 1.06, front - 0.15, 0.26, 0.016, 0.016, ART.paper);
    if (variant % 3 === 0) {
        for (const x of [
            -0.53,
            0.53
        ]){
            brick(planting, 'Sakura · Wäschegestell', x, 1.13, back + 0.58, 0.06, 2.26, 0.06, ART.woodLight);
        }
        brick(planting, 'Sakura · Wäscheleine', 0, 2.08, back + 0.58, 1.12, 0.022, 0.04, ART.woodDeep);
        for (const x of [
            -0.30,
            0.21
        ]){
            brick(planting, 'Sakura · Wäschestück', x, 1.77, back + 0.60, 0.31, 0.49, 0.018, x < 0 ? ART.linen : ART.aqua);
        }
    } else if (variant % 3 === 1) {
        brick(planting, 'Sakura · Kräuterhochbeet', -edge + 0.52, 0.24, -2.4, 0.66, 0.48, 1.21, ART.woodLight);
        for (const z of [
            -2.80,
            -2.40,
            -2.02
        ]){
            const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.30, 0), animeSurface(ART.leaf, 'soft3'));
            leaf.name = 'Sakura · Hochbeetblätter';
            leaf.position.set(-edge + 0.52, 0.58, z);
            planting.add(leaf);
        }
    } else {
        for (const z of [
            -2.6,
            -1.83
        ]){
            brick(planting, 'Sakura · Mülltrennung', -edge + 0.53, 0.37, z, 0.49, 0.74, 0.47, z < -2 ? ART.navy : ART.sage);
            brick(planting, 'Sakura · Müllcontainer Deckel', -edge + 0.53, 0.76, z, 0.54, 0.065, 0.50, ART.woodDeep);
        }
    }
    plot.userData.gateX = gateX;
    plot.userData.frontZ = front;
    plot.userData.streetConnectionMetres = spec.streetConnectionMetres;
    plot.userData.walkable = false;
    return plot;
}
