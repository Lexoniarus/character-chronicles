import { DUPLEX_STAIR_X } from './duplexRoomGeometry.js';
export const FURNITURE_LAYOUT = [
    {
        id: 'kitchen',
        name: 'Aiko · Küchenzeile',
        floor: 0,
        x: 3.37,
        z: -1.94,
        rotation: -Math.PI / 2,
        sourceOrigin: {
            x: 2.53,
            z: -3.02
        },
        kind: 'kitchen',
        footprint: {
            width: 0.82,
            depth: 1.64
        }
    },
    {
        id: 'fridge',
        name: 'Aiko · Kühlschrankeinheit',
        floor: 0,
        x: 3.37,
        z: -3.04,
        rotation: -Math.PI / 2,
        sourceOrigin: {
            x: 3.74,
            z: -2.95
        },
        kind: 'fridge',
        footprint: {
            width: 0.74,
            depth: 0.68
        }
    },
    {
        id: 'dining',
        name: 'Aiko · Essplatz',
        floor: 0,
        x: 0.55,
        z: -1.62,
        sourceOrigin: {
            x: 0,
            z: 0
        },
        kind: 'dining',
        footprint: {
            width: 2.56,
            depth: 1.72
        }
    },
    {
        id: 'books',
        name: 'Aiko · Bücherregal',
        floor: 0,
        x: -3.46,
        z: -2.43,
        sourceOrigin: {
            x: -4.00,
            z: 0.66
        },
        footprint: {
            width: 0.74,
            depth: 1.38
        }
    },
    {
        id: 'cushions',
        name: 'Aiko · Sitzkissen',
        floor: 0,
        x: 0,
        z: 0,
        sourceOrigin: {
            x: 0,
            z: 0
        }
    },
    {
        id: 'coffee_book',
        name: 'Aiko · Buch auf Couchtisch',
        floor: 0,
        x: 0,
        z: 0,
        sourceOrigin: {
            x: 0,
            z: 0
        }
    },
    {
        id: 'teacup',
        name: 'Aiko · Teetasse',
        floor: 0,
        x: 0,
        z: 0,
        sourceOrigin: {
            x: 0,
            z: 0
        }
    },
    {
        id: 'plant',
        name: 'Aiko · Zimmerpflanze',
        floor: 0,
        x: -1.75,
        z: 2.70,
        sourceOrigin: {
            x: -1.75,
            z: 2.70
        },
        footprint: {
            width: 0.65,
            depth: 0.65
        }
    },
    {
        id: 'sofa',
        name: 'Aiko · Polstersofa',
        floor: 0,
        x: 2.27,
        z: 0.94,
        rotation: -Math.PI / 2,
        kind: 'sofa',
        footprint: {
            width: 0.93,
            depth: 1.92
        }
    },
    {
        id: 'armchair',
        name: 'Aiko · Lesesessel',
        floor: 0,
        x: -1.90,
        z: 0.47,
        rotation: Math.PI / 2,
        kind: 'armchair',
        footprint: {
            width: 0.84,
            depth: 0.79
        }
    },
    {
        id: 'coffee_table',
        name: 'Aiko · Couchtisch',
        floor: 0,
        x: -0.33,
        z: 0.87,
        footprint: {
            width: 1.50,
            depth: 0.84
        }
    },
    {
        id: 'stair_ground',
        name: 'Aiko · Treppenlauf EG',
        floor: 0,
        x: DUPLEX_STAIR_X,
        z: 0.96,
        footprint: {
            width: 0.95,
            depth: 3.84
        }
    },
    {
        id: 'bed',
        name: 'Aiko · Bettgruppe',
        floor: 1,
        x: -0.87,
        z: 2.57,
        rotation: Math.PI,
        sourceOrigin: {
            x: -3.13,
            z: -2.44
        },
        kind: 'bed',
        footprint: {
            width: 1.64,
            depth: 2.20
        }
    },
    {
        id: 'nightstand',
        name: 'Aiko · Nachttisch',
        floor: 1,
        x: 0.28,
        z: 3.12,
        sourceOrigin: {
            x: -3.92,
            z: -1.36
        },
        kind: 'nightstand',
        footprint: {
            width: 0.53,
            depth: 0.53
        }
    },
    {
        id: 'desk',
        name: 'Aiko · Schreibtischecke',
        floor: 1,
        x: 0.62,
        z: -3.10,
        rotation: Math.PI,
        sourceOrigin: {
            x: 2.38,
            z: 2.95
        },
        footprint: {
            width: 1.76,
            depth: 0.84
        }
    },
    {
        id: 'desk_chair',
        name: 'Aiko · Schreibtischstuhl',
        floor: 1,
        x: 0.62,
        z: -2.52,
        footprint: {
            width: 0.62,
            depth: 0.55
        }
    },
    {
        id: 'wardrobe',
        name: 'Aiko · Kleiderschrank',
        floor: 1,
        x: 3.23,
        z: 2.72,
        rotation: -Math.PI / 2,
        kind: 'wardrobe',
        footprint: {
            width: 0.71,
            depth: 1.34
        }
    },
    {
        id: 'bath_shower',
        name: 'Aiko · Bad Dusche',
        floor: 1,
        x: 3.42,
        z: -3.13,
        footprint: {
            width: 0.83,
            depth: 0.94
        }
    },
    {
        id: 'bath_sink',
        name: 'Aiko · Bad Waschbecken',
        floor: 1,
        x: 2.34,
        z: -2.84,
        footprint: {
            width: 0.46,
            depth: 0.43
        }
    },
    {
        id: 'bath_toilet',
        name: 'Aiko · Bad Toilette',
        floor: 1,
        x: 3.38,
        z: -2.09,
        footprint: {
            width: 0.45,
            depth: 0.56
        }
    },
    {
        id: 'stair_upper',
        name: 'Aiko · Treppenausschnitt OG',
        floor: 1,
        x: DUPLEX_STAIR_X,
        z: 1.02,
        footprint: {
            width: 0.99,
            depth: 4.12
        }
    }
];
export function furnitureObstacles(floor, overrides = {}) {
    return FURNITURE_LAYOUT.filter((p)=>p.floor === floor && p.footprint).map((p)=>{
        let pose = overrides[p.id] ?? {
            x: p.x,
            z: p.z,
            rotation: p.rotation ?? 0
        };
        if (p.id === 'desk_chair' && overrides.desk) {
            const desk = furniturePlacement('desk');
            const parent = overrides.desk;
            const delta = parent.rotation - (desk.rotation ?? 0);
            const dx = p.x - desk.x;
            const dz = p.z - desk.z;
            pose = {
                x: parent.x + dx * Math.cos(delta) + dz * Math.sin(delta),
                z: parent.z - dx * Math.sin(delta) + dz * Math.cos(delta),
                rotation: delta
            };
        }
        const angle = pose.rotation - (p.rotation ?? 0);
        const c = Math.abs(Math.cos(angle));
        const s = Math.abs(Math.sin(angle));
        const width = c * p.footprint.width + s * p.footprint.depth;
        const depth = s * p.footprint.width + c * p.footprint.depth;
        return {
            minX: pose.x - width / 2,
            maxX: pose.x + width / 2,
            minZ: pose.z - depth / 2,
            maxZ: pose.z + depth / 2
        };
    });
}
export function furniturePlacement(id) {
    const found = FURNITURE_LAYOUT.find((item)=>item.id === id);
    if (!found) throw new RangeError('Unbekanntes Möbelstück: ' + id);
    return found;
}
