export function cameraNearForDistance(distance) {
    if (!Number.isFinite(distance) || distance < 0) {
        throw new RangeError('Camera distance must be finite and nonnegative.');
    }
    const blend = Math.min(1, Math.max(0, (distance - 12) / 40));
    const overviewNear = Math.min(13, Math.max(0.055, distance * 0.020));
    return 0.055 * (1 - blend) + overviewNear * blend;
}
