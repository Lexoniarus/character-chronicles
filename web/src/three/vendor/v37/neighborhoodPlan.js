import { STREET_LAYOUT } from './streetLayout.js';
export const NEIGHBORHOOD_METRES = Object.freeze({
    sidewalkWidth: 0.76,
    plotFront: 2.52,
    plotWallThickness: 0.13,
    residentialScale: Object.freeze({
        width: 1.9,
        height: 1.3,
        depth: 2.1
    }),
    minFreeVerge: 0.55
});
export const NEAR_FRONTAGE = Object.freeze([
    {
        variant: 1,
        x: -25.4,
        z: -16.9,
        width: 3.55,
        facade: 'blue',
        roof: 'blue'
    },
    {
        variant: 2,
        x: -16.0,
        z: -16.6,
        width: 3.28,
        facade: 'sage',
        roof: 'tea'
    },
    {
        variant: 3,
        x: 4.7,
        z: -17.1,
        width: 3.38,
        facade: 'rose',
        roof: 'teal'
    },
    {
        variant: 4,
        x: 13.8,
        z: -16.5,
        width: 3.40,
        facade: 'cream',
        roof: 'blue'
    },
    {
        variant: 5,
        x: 23.1,
        z: -16.8,
        width: 3.42,
        facade: 'blue',
        roof: 'tea'
    }
]);
export function sidewalkOuterEdge(street, side) {
    return street.at + side * (street.width / 2 + NEIGHBORHOOD_METRES.sidewalkWidth);
}
export const AIKO_ACCESS = Object.freeze({
    gateX: -5.13,
    gateZ: -4.04,
    entryZ: 2.20,
    entryX: -4.43
});
export function frontageSetback(parcel, street = STREET_LAYOUT.find((road)=>road.id === 'front')) {
    if (street.axis !== 'x') throw new RangeError('Frontage road must run along X.');
    const sidewalkEdge = sidewalkOuterEdge(street, -1);
    const fenceFrontEdge = parcel.z + (NEIGHBORHOOD_METRES.plotFront + NEIGHBORHOOD_METRES.plotWallThickness / 2) * NEIGHBORHOOD_METRES.residentialScale.depth;
    return sidewalkEdge - fenceFrontEdge;
}
