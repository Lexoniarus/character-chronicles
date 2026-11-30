export const WORLD_SURFACE = Object.freeze({
    ground: -0.425,
    asphalt: -0.318,
    sidewalk: -0.205,
    gardenPath: -0.375,
    doorwayStep: -0.125,
    interiorFloor: 0
});
export function supportedSlab(topY, bottomY = WORLD_SURFACE.ground) {
    if (!Number.isFinite(topY) || !Number.isFinite(bottomY) || topY <= bottomY) {
        throw new RangeError('A supported slab needs finite heights and a top above its base.');
    }
    return {
        centerY: (topY + bottomY) / 2,
        height: topY - bottomY,
        topY,
        bottomY
    };
}
export function surfaceGradient(fromY, toY, run) {
    if (!Number.isFinite(run) || run <= 0 || !Number.isFinite(fromY) || !Number.isFinite(toY)) throw new RangeError('Invalid grade run/heights.');
    return Math.abs(fromY - toY) / run;
}
