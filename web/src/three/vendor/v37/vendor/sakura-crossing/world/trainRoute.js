/** Pure scheduling and visibility rules for the V15 flat railway. */
export const TRAIN_WAIT_SECONDS = 14;
export const TUNNEL_CONCEAL_METRES = 5;

/**
 * The entire consist must be within the tunnel before a trip can restart.
 * `carriageHalfSpan` includes the offsets of the first and last cars.
 */
export function createFlatTrainRoute(tunnels, carriageHalfSpan, speed) {
  if (!Array.isArray(tunnels) || tunnels.length < 2 || carriageHalfSpan <= 0 || speed <= 0) {
    throw new RangeError('Two tunnel bores, positive train length and speed are required.');
  }
  const ordered = [...tunnels].sort((a, b) => a.x0 - b.x0);
  const westPortal = ordered[0].x1;
  const eastPortal = ordered[ordered.length - 1].x0;
  if (eastPortal <= westPortal) throw new RangeError('Train tunnel portals must not overlap.');
  const start = westPortal - carriageHalfSpan - TUNNEL_CONCEAL_METRES;
  const end = eastPortal + carriageHalfSpan + TUNNEL_CONCEAL_METRES;
  return Object.freeze({
    westPortal, eastPortal, start, end,
    travelSeconds: (end - start) / speed,
    waitSeconds: TRAIN_WAIT_SECONDS,
  });
}

/** A car appears only after its leading edge emerges from the portal. */
export function isCarOnVisibleTrack(carCenter, halfCarLength, route) {
  return carCenter + halfCarLength > route.westPortal
    && carCenter - halfCarLength < route.eastPortal;
}

/** A stationary, invisible interval stands in for the long, unseen circuit. */
export function flatTrainSchedule(elapsed, route) {
  const cycle = route.travelSeconds + route.waitSeconds;
  const phase = ((elapsed % cycle) + cycle) % cycle;
  if (phase >= route.travelSeconds) return { x: route.end, travelling: false };
  return {
    x: route.start + (route.end - route.start) * phase / route.travelSeconds,
    travelling: true,
  };
}
