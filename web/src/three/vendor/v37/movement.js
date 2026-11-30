export function isWalkable(point, area) {
    const { bounds, radius } = area;
    if (point.x < bounds.minX + radius || point.x > bounds.maxX - radius || point.z < bounds.minZ + radius || point.z > bounds.maxZ - radius) return false;
    return !area.obstacles.some((box)=>point.x > box.minX - radius && point.x < box.maxX + radius && point.z > box.minZ - radius && point.z < box.maxZ + radius);
}
export function moveWithCollisions(position, distance, area) {
    const steps = Math.max(1, Math.ceil(Math.hypot(distance.x, distance.z) / 0.085));
    const deltaX = distance.x / steps;
    const deltaZ = distance.z / steps;
    const result = {
        ...position
    };
    for(let step = 0; step < steps; step += 1){
        if (isWalkable({
            x: result.x + deltaX,
            z: result.z
        }, area)) result.x += deltaX;
        if (isWalkable({
            x: result.x,
            z: result.z + deltaZ
        }, area)) result.z += deltaZ;
    }
    return result;
}
export function segmentWalkable(from, to, area) {
    const dist = Math.hypot(to.x - from.x, to.z - from.z);
    const samples = Math.max(1, Math.ceil(dist / 0.12));
    for(let i = 0; i <= samples; i += 1){
        const t = i / samples;
        if (!isWalkable({
            x: from.x + (to.x - from.x) * t,
            z: from.z + (to.z - from.z) * t
        }, area)) return false;
    }
    return true;
}
export function findRoomPath(start, target, area, cell = 0.23) {
    if (!isWalkable(start, area) || !isWalkable(target, area)) return [];
    if (segmentWalkable(start, target, area)) return [
        target
    ];
    const cols = Math.floor((area.bounds.maxX - area.bounds.minX) / cell) + 1;
    const rows = Math.floor((area.bounds.maxZ - area.bounds.minZ) / cell) + 1;
    const cellAt = (i, j)=>({
            x: area.bounds.minX + i * cell,
            z: area.bounds.minZ + j * cell
        });
    const indexAt = (point)=>[
            Math.max(0, Math.min(cols - 1, Math.round((point.x - area.bounds.minX) / cell))),
            Math.max(0, Math.min(rows - 1, Math.round((point.z - area.bounds.minZ) / cell)))
        ];
    const index = (i, j)=>j * cols + i;
    const startCell = indexAt(start);
    const goalCell = indexAt(target);
    const startIndex = index(...startCell);
    const goalIndex = index(...goalCell);
    const open = [
        startIndex
    ];
    const seen = new Set([
        startIndex
    ]);
    const g = new Map([
        [
            startIndex,
            0
        ]
    ]);
    const cameFrom = new Map();
    const heuristic = (i, j)=>Math.hypot(i - goalCell[0], j - goalCell[1]);
    const dirs = [
        -1,
        0,
        1
    ];
    while(open.length){
        open.sort((a, b)=>{
            const ai = a % cols;
            const aj = Math.floor(a / cols);
            const bi = b % cols;
            const bj = Math.floor(b / cols);
            return (g.get(a) ?? Infinity) + heuristic(ai, aj) - (g.get(b) ?? Infinity) - heuristic(bi, bj);
        });
        const current = open.shift();
        seen.delete(current);
        if (current === goalIndex || segmentWalkable(cellAt(current % cols, Math.floor(current / cols)), target, area)) {
            const reverse = [
                current
            ];
            while(cameFrom.has(reverse[reverse.length - 1]))reverse.push(cameFrom.get(reverse[reverse.length - 1]));
            reverse.reverse();
            const raw = [
                start,
                ...reverse.slice(1).map((at)=>cellAt(at % cols, Math.floor(at / cols))),
                target
            ];
            const smooth = [];
            let anchor = 0;
            while(anchor < raw.length - 1){
                let farthest = anchor + 1;
                for(let probe = raw.length - 1; probe > farthest; probe -= 1){
                    if (segmentWalkable(raw[anchor], raw[probe], area)) {
                        farthest = probe;
                        break;
                    }
                }
                smooth.push(raw[farthest]);
                anchor = farthest;
            }
            return smooth;
        }
        const i = current % cols;
        const j = Math.floor(current / cols);
        for (const dx of dirs)for (const dz of dirs){
            if (!dx && !dz) continue;
            const ni = i + dx;
            const nj = j + dz;
            if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
            const neighbor = cellAt(ni, nj);
            if (!isWalkable(neighbor, area)) continue;
            if (dx && dz && (!isWalkable(cellAt(i + dx, j), area) || !isWalkable(cellAt(i, j + dz), area))) continue;
            const cost = (g.get(current) ?? Infinity) + Math.hypot(dx, dz);
            const next = index(ni, nj);
            if (cost >= (g.get(next) ?? Infinity)) continue;
            cameFrom.set(next, current);
            g.set(next, cost);
            if (!seen.has(next)) {
                open.push(next);
                seen.add(next);
            }
        }
    }
    return [];
}
