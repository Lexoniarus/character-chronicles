"""Load the V37 shared navigation/renderer descriptor, not private artwork."""

from __future__ import annotations

import json
from functools import cache
from typing import Any

from ..asset_paths import ASSET_ROOT
from ..world.maisonette import (
    FloorArea,
    FurniturePlacement,
    MaisonetteGeometry,
    MaisonetteLayout,
    PosturePlacement,
)
from ..world.room import RoomPoint
from ..world.stair_connection import StairConnection, StairPoint


@cache
def maisonette_descriptor() -> dict[str, Any]:
    raw: dict[str, Any] = json.loads(
        (ASSET_ROOT / "room/maisonette/layout.json").read_text("utf8")
    )
    if raw["version"] != 2 or len(raw["floors"]) != 2:
        raise ValueError("Unsupported maisonette descriptor")
    return raw


@cache
def load_maisonette() -> MaisonetteGeometry:
    raw = maisonette_descriptor()
    areas = tuple(
        FloorArea(
            tuple(area["bounds"][key] for key in ("minX", "maxX", "minZ", "maxZ")),
            tuple(
                tuple(item[key] for key in ("minX", "maxX", "minZ", "maxZ"))
                for item in area["obstacles"]
            ),
        )
        for area in raw["floors"]
    )
    furniture = tuple(
        FurniturePlacement(
            item["logicalId"],
            item["id"],
            item["x"] * 100 + 400,
            item["z"] * 100 + 400 + item["floor"] * raw["floorOffset"],
            item["footprint"]["width"] * 100,
            item["footprint"]["depth"] * 100,
            item.get("physicalHeight", item.get("surfaceHeight", 0)) * 100,
            None,
            item["floor"] * raw["floorRise"] * 100,
            True,
            tuple((a[0] * 100 + 400,
                   a[1] * 100 + 400 + item["floor"] * raw["floorOffset"])
                  for a in item.get("approaches", [])),
            item.get("surfaceHeight", 0) * 100,
            PosturePlacement(
                item["posture"]["kind"],
                item["posture"]["position"]["x"],
                item["posture"]["position"]["z"],
                item["posture"]["position"]["elevation"],
                item["posture"]["heading"],
                item["posture"].get("enterSeconds", 0.7),
                item["posture"].get("exitSeconds", 0.9),
                item["posture"].get("eyeHeight"),
            ) if item.get("posture") else None,
        )
        for item in raw["furniture"]
    )
    stair = raw["stair"]
    connection = StairConnection(
        tuple(StairPoint(**point) for point in stair["path"]),
        stair["chart_x"],
        stair["chart_start"],
        stair["chart_end"],
    )
    if (
        connection.path[0].elevation != 0
        or connection.path[-1].elevation != raw["floorRise"]
    ):
        raise ValueError("Stair endpoints do not match the floor elevations")
    return MaisonetteGeometry(
        MaisonetteLayout(
            id=raw["id"],
            revision=raw["revision"],
            width=800,
            depth=1800,
            wall_height=200,
            cell_size=12.5,
            pet_height=114,
            pet_radius=21,
            furniture=furniture,
            areas=(areas[0], areas[1]),
            floor_offset=raw["floorOffset"],
            floor_rise=raw["floorRise"],
            walk_speed=raw["walkSpeed"],
            spawn=RoomPoint(**raw["spawn"]),
            stair=connection,
        )
    )
