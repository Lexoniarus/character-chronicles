"""Read-only historical geometry used solely by layout migration."""

from __future__ import annotations

import json
from dataclasses import dataclass

from ..asset_paths import ASSET_ROOT

Bounds = tuple[float, float, float, float]


@dataclass(frozen=True, slots=True)
class HistoricalRoom:
    id: str
    floor: int
    bounds: Bounds


@dataclass(frozen=True, slots=True)
class HistoricalFurniture:
    id: str
    floor: int
    x: float
    z: float
    width: float
    depth: float
    surface_height: float


@dataclass(frozen=True, slots=True)
class HistoricalLayout:
    rooms: tuple[HistoricalRoom, ...]
    furniture: tuple[HistoricalFurniture, ...]
    stair_x: float
    chart_start: float
    chart_end: float


def historical_layout(revision: int) -> HistoricalLayout:
    if revision not in (1, 2, 3, 4, 5):
        raise ValueError("Unsupported historical maisonette revision")
    raw = json.loads(
        (ASSET_ROOT / f"room/maisonette/history/revision-{revision}.json").read_text(
            encoding="utf8"
        )
    )
    if revision == 5:
        return HistoricalLayout(
            tuple(HistoricalRoom(r["id"], r["floor"], tuple(r["bounds"]))
                  for r in raw["rooms"]),
            tuple(HistoricalFurniture(
                f["logicalId"], f["floor"], f["x"], f["z"],
                f["footprint"]["width"], f["footprint"]["depth"],
                f.get("surfaceHeight", 0),
            ) for f in raw["furniture"] if f["logicalId"] is not None),
            (raw["stair"]["chart_x"] - 400) / 100, raw["stair"]["chart_start"],
            raw["stair"]["chart_end"],
        )
    partitions = raw.get("partitions", [])
    office = next(
        (float(p["z"]) for p in partitions if "Arbeitszimmer" in p["id"]),
        -1.49,
    )
    kitchen = next(
        (float(p["z"]) for p in partitions if "Essküche" in p["id"]),
        -0.39,
    )
    bedroom = next(
        (float(p["z"]) for p in partitions if "Schlafzimmer" in p["id"]),
        -0.22,
    )
    rooms = (
        HistoricalRoom("kitchen-dining", 0, (-2.55, 3.77, -3.58, kitchen)),
        HistoricalRoom("living", 0, (-2.83, 3.77, kitchen, 3.58)),
        HistoricalRoom("office", 1, (-2.83, 2, -3.58, office)),
        HistoricalRoom("bathroom", 1, (2, 3.77, -3.58, -1.49)),
        HistoricalRoom("bedroom", 1, (-2.83, 3.77, bedroom, 3.58)),
    )
    # Heights refer to the retained pre-redesign procedural support meshes.
    surfaces = {"table": 0.36, "desk": 0.55, "kitchen": 0.602, "bed": 0.505}
    furniture = tuple(
        HistoricalFurniture(
            item["logicalId"],
            item["floor"],
            item["x"],
            item["z"],
            item["footprint"]["width"],
            item["footprint"]["depth"],
            surfaces[item["logicalId"]],
        )
        for item in raw["furniture"]
        if item["logicalId"] in surfaces
    )
    stair = raw["stair"]
    return HistoricalLayout(
        rooms, furniture, stair["x"], stair["chartStart"], stair["chartEnd"]
    )
