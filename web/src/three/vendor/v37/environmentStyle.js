import { cel } from './vendor/sakura/toon.js';
export const ART = Object.freeze({
    ink: 0x454358,
    shadow: 0x77718b,
    shadowPale: 0xaca6bb,
    cream: 0xf4ecdf,
    paper: 0xfaf5eb,
    wood: 0xc09b7a,
    woodLight: 0xd3b493,
    woodDeep: 0x80675f,
    navy: 0x506981,
    aqua: 0x9fc6c8,
    sage: 0xa6c2ad,
    pink: 0xe7c0bd,
    linen: 0xf0e4d3,
    facadeCream: 0xf1e9de,
    facadeBlue: 0xd4e3e8,
    facadeSage: 0xd6e1d4,
    facadeRose: 0xeddcd6,
    roofBlue: 0x536981,
    roofTea: 0x786773,
    roofTeal: 0x5c7b7d,
    asphalt: 0x8d8b9d,
    sidewalk: 0xd9d4d9,
    blossom: 0xf2cbd8,
    blossomLight: 0xf9e0e8,
    leaf: 0x80ad93,
    leafDeep: 0x608c79
});
export function animeSurface(color, bands = 3) {
    return cel({
        color,
        bands,
        tint: bands === 'soft3' ? ART.shadowPale : ART.shadow,
        flat: false
    });
}
