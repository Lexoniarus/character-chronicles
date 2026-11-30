import { sidewalkOuterEdge } from './neighborhoodPlan.js';
import { STREET_LAYOUT, overlapsStreet } from './streetLayout.js';
export const FRONT_VERGE = Object.freeze({
    vending: {
        x: -5.23,
        z: -10.83,
        halfX: 0.31,
        halfZ: 0.26
    },
    cycle: {
        x: 2.40,
        z: -10.83,
        halfX: 0.46,
        halfZ: 0.25
    },
    mailbox: {
        x: -11.65,
        z: -10.79,
        halfX: 0.27,
        halfZ: 0.18
    },
    mirror: {
        x: 1.46,
        z: -10.83,
        halfX: 0.36,
        halfZ: 0.31
    },
    planters: [
        {
            x: -23.1,
            z: -10.79,
            halfX: 0.36,
            halfZ: 0.24
        },
        {
            x: -17.1,
            z: -10.79,
            halfX: 0.36,
            halfZ: 0.24
        },
        {
            x: 14.2,
            z: -10.79,
            halfX: 0.36,
            halfZ: 0.24
        },
        {
            x: 22.3,
            z: -10.79,
            halfX: 0.36,
            halfZ: 0.24
        }
    ],
    planting: [
        {
            x: -24.0,
            z: -10.81,
            halfX: 0.31,
            halfZ: 0.30
        },
        {
            x: 12.9,
            z: -10.81,
            halfX: 0.31,
            halfZ: 0.30
        },
        {
            x: 25.9,
            z: -10.81,
            halfX: 0.31,
            halfZ: 0.30
        }
    ]
});
export const NEAR_STREET_TREES = Object.freeze([
    {
        x: -8.80,
        z: -3.57,
        size: 0.88,
        canopyRadius: 1.52
    },
    {
        x: 9.00,
        z: -3.55,
        size: 1.03,
        canopyRadius: 1.77
    },
    {
        x: 23.00,
        z: -3.60,
        size: 0.84,
        canopyRadius: 1.47
    }
]);
export function occupiesRoadway(footprint) {
    return overlapsStreet(footprint.x, footprint.z, footprint.halfX, footprint.halfZ, 0);
}
export function fullyOutsideFootway(footprint, side, road = STREET_LAYOUT.find((segment)=>segment.id === 'front')) {
    const edge = sidewalkOuterEdge(road, side);
    if (road.axis === 'x') {
        return side === -1 ? footprint.z + footprint.halfZ <= edge - 0.08 : footprint.z - footprint.halfZ >= edge + 0.08;
    }
    return side === -1 ? footprint.x + footprint.halfX <= edge - 0.08 : footprint.x - footprint.halfX >= edge + 0.08;
}
