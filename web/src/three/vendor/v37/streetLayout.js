export const STREET_LAYOUT = Object.freeze([
    {
        id: 'front',
        name: 'Sakura · Wohnstraße vor Aikos Haus',
        axis: 'x',
        at: -7.55,
        from: -128,
        to: 128,
        width: 3.57
    },
    {
        id: 'rear',
        name: 'Sakura · Rückwärtige Wohnstraße',
        axis: 'x',
        at: 8.80,
        from: -128,
        to: 128,
        width: 3.50
    },
    {
        id: 'north',
        name: 'Sakura · Nördliche Querstraße',
        axis: 'x',
        at: -42,
        from: -128,
        to: 128,
        width: 3.50
    },
    {
        id: 'upper',
        name: 'Sakura · Straße am Berghang',
        axis: 'x',
        at: -80,
        from: -128,
        to: 128,
        width: 3.50
    },
    {
        id: 'south',
        name: 'Sakura · Südliche Querstraße',
        axis: 'x',
        at: 36,
        from: -128,
        to: 128,
        width: 3.50
    },
    {
        id: 'lower',
        name: 'Sakura · Kleine Ladenstraße',
        axis: 'x',
        at: 72,
        from: -128,
        to: 128,
        width: 3.50
    },
    {
        id: 'lane',
        name: 'Sakura · Seitenstraße',
        axis: 'z',
        at: -1.70,
        from: -80,
        to: -7.55,
        width: 3.30
    },
    {
        id: 'west',
        name: 'Sakura · Westverbindung',
        axis: 'z',
        at: -35,
        from: -80,
        to: 72,
        width: 3.50
    },
    {
        id: 'east',
        name: 'Sakura · Ostverbindung',
        axis: 'z',
        at: 35,
        from: -80,
        to: 72,
        width: 3.50
    },
    {
        id: 'farwest',
        name: 'Sakura · Äußere Weststraße',
        axis: 'z',
        at: -95,
        from: -80,
        to: 72,
        width: 3.50
    },
    {
        id: 'fareast',
        name: 'Sakura · Äußere Oststraße',
        axis: 'z',
        at: 95,
        from: -80,
        to: 72,
        width: 3.50
    }
]);
export const CURVED_STREETS = Object.freeze([
    {
        id: 'garden-lane',
        name: 'Sakura · Gewundene Gartengasse',
        width: 2.90,
        points: [
            {
                x: -50,
                z: -7.55
            },
            {
                x: -52,
                z: -14.0
            },
            {
                x: -60.6,
                z: -23.0
            },
            {
                x: -55.2,
                z: -31.0
            },
            {
                x: -50,
                z: -42.0
            }
        ]
    },
    {
        id: 'slope-lane',
        name: 'Sakura · Verwinkelte Siedlungsgasse',
        width: 2.85,
        points: [
            {
                x: 59,
                z: 8.80
            },
            {
                x: 61,
                z: 15.5
            },
            {
                x: 67,
                z: 23.0
            },
            {
                x: 60,
                z: 30.5
            },
            {
                x: 59,
                z: 36.0
            }
        ]
    }
]);
export function roadPathEndpointConnections(path, roads = STREET_LAYOUT) {
    if (path.points.length < 2) return false;
    return [
        path.points[0],
        path.points[path.points.length - 1]
    ].every((point)=>roads.some((road)=>road.axis === 'x' ? Math.abs(point.z - road.at) < 0.001 && point.x >= road.from && point.x <= road.to : Math.abs(point.x - road.at) < 0.001 && point.z >= road.from && point.z <= road.to));
}
export function roadApproachesSide(road, at, sign) {
    if (road.from >= at - 0.001) return sign === 1;
    if (road.to <= at + 0.001) return sign === -1;
    return true;
}
export function distanceToRoadPath(x, z, path) {
    let best = Infinity;
    for(let i = 1; i < path.points.length; i += 1){
        const a = path.points[i - 1];
        const b = path.points[i];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
        best = Math.min(best, Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz)));
    }
    return best;
}
export function streetCrossings(streets = STREET_LAYOUT) {
    const horizontals = streets.filter((street)=>street.axis === 'x');
    const verticals = streets.filter((street)=>street.axis === 'z');
    const crossings = [];
    for (const horizontal of horizontals){
        for (const vertical of verticals){
            if (vertical.at < horizontal.from || vertical.at > horizontal.to || horizontal.at < vertical.from || horizontal.at > vertical.to) continue;
            crossings.push({
                x: vertical.at,
                z: horizontal.at,
                horizontalId: horizontal.id,
                verticalId: vertical.id
            });
        }
    }
    return crossings;
}
export function spansExcept(from, to, exclusions) {
    if (from >= to) return [];
    const ordered = exclusions.map((cut)=>({
            from: Math.max(from, cut.from),
            to: Math.min(to, cut.to)
        })).filter((cut)=>cut.from < cut.to).sort((a, b)=>a.from - b.from);
    const spans = [];
    let cursor = from;
    for (const cut of ordered){
        if (cut.from > cursor + 0.001) spans.push({
            from: cursor,
            to: cut.from
        });
        cursor = Math.max(cursor, cut.to);
    }
    if (cursor < to - 0.001) spans.push({
        from: cursor,
        to
    });
    return spans;
}
export function overlapsStreet(x, z, halfX, halfZ, clearance = 0.75, streets = STREET_LAYOUT) {
    const overlapsStraight = streets.some((street)=>street.axis === 'x' ? x + halfX >= street.from && x - halfX <= street.to && Math.abs(z - street.at) <= halfZ + street.width / 2 + clearance : z + halfZ >= street.from && z - halfZ <= street.to && Math.abs(x - street.at) <= halfX + street.width / 2 + clearance);
    const lotRadius = Math.hypot(halfX, halfZ);
    return overlapsStraight || CURVED_STREETS.some((path)=>distanceToRoadPath(x, z, path) <= lotRadius + path.width / 2 + clearance);
}
