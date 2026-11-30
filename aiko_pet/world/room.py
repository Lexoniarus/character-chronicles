"""Canonical room geometry; camera projection never changes these locations."""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class RoomPoint:
    x: float
    depth: float = 300

    def __post_init__(self) -> None:
        if any(
            type(v) not in (int, float) or not math.isfinite(v) or v < 0
            for v in (self.x, self.depth)
        ):
            raise ValueError("Invalid room location")

    @property
    def z(self) -> float:
        return self.depth


@dataclass(frozen=True, slots=True)
class RoomAnchor:
    id: str
    name: str
    position: RoomPoint


@dataclass(frozen=True, slots=True)
class RoomSpatialState:
    """World-owned avatar and separate depth, never reinterpret item height."""

    pet: RoomPoint = RoomPoint(400, 100)
    object_depths: tuple[tuple[str, float], ...] = ()
    environment: str = "aiko_room"
    geometry_version: int = 2
    layout_id: str = "aiko-home"
    layout_revision: int = 1

    def __post_init__(self) -> None:
        if self.environment != "aiko_room" or self.geometry_version not in (1, 2):
            raise ValueError("Unknown room environment")
        ids = [key for key, _depth in self.object_depths]
        if len(ids) != len(set(ids)) or len(ids) > 4096:
            raise ValueError("Invalid room object depth inventory")
        for key, depth in self.object_depths:
            if not key or not key.isidentifier():
                raise ValueError("Invalid room object identity")
            RoomPoint(0, depth)

    def depth_for(self, instance: str) -> float:
        return dict(self.object_depths).get(instance, 300)
