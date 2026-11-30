"""A two-floor navigation atlas with an explicit, continuous stair chart.

The existing World owns positive X/depth coordinates. Distinct floor charts
preserve learned places and object custody without a second spatial store.
Only the scene projection converts chart coordinates into renderer metres.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

from .room import RoomAnchor, RoomPoint
from .stair_connection import StairConnection


@dataclass(frozen=True, slots=True)
class FurniturePlacement:
    id: str
    asset: str
    x: float
    z: float
    width: float
    depth: float
    height: float
    wall: str | None
    elevation: float
    blocking: bool
    approaches: tuple[tuple[float, float], ...] = ()
    surface_height: float | None = None
    posture: PosturePlacement | None = None

    def contains(self, x: float, z: float, radius: float = 0) -> bool:
        return self.blocking and (
            abs(x - self.x) <= self.width / 2 + radius
            and abs(z - self.z) <= self.depth / 2 + radius
        )


@dataclass(frozen=True, slots=True)
class PosturePlacement:
    """Measured actor-root preset, independent from the furniture surface."""

    kind: str
    x: float
    z: float
    elevation: float
    heading: float
    enter_seconds: float = 0.7
    exit_seconds: float = 0.9
    eye_height: float | None = None


@dataclass(frozen=True, slots=True)
class FloorArea:
    bounds: tuple[float, float, float, float]
    obstacles: tuple[tuple[float, float, float, float], ...]

    def contains(self, x: float, z: float, radius: float) -> bool:
        left, right, front, back = self.bounds
        return (
            left + radius <= x <= right - radius
            and front + radius <= z <= back - radius
            and not any(
                a - radius <= x <= b + radius and c - radius <= z <= d + radius
                for a, b, c, d in self.obstacles
            )
        )


@dataclass(frozen=True, slots=True)
class MaisonetteLayout:
    id: str
    revision: int
    width: float
    depth: float
    wall_height: float
    cell_size: float
    pet_height: float
    pet_radius: float
    furniture: tuple[FurniturePlacement, ...]
    stair: StairConnection
    areas: tuple[FloorArea, ...] = ()
    floor_offset: float = 1000
    floor_rise: float = 2.55
    walk_speed: float = 1.23
    spawn: RoomPoint = RoomPoint(620, 400)

    def interaction_points(self, key: str) -> tuple[tuple[float, float], ...]:
        item = next(item for item in self.furniture if item.id == key)
        if item.approaches:
            return item.approaches
        margin = self.pet_radius + self.cell_size
        return tuple(
            (x, z)
            for x, z in (
                (item.x, item.z + item.depth / 2 + margin),
                (item.x, item.z - item.depth / 2 - margin),
                (item.x + item.width / 2 + margin, item.z),
                (item.x - item.width / 2 - margin, item.z),
            )
            if self.can_place(x, z, self.pet_radius)
        )

    def floor(self, point: RoomPoint) -> int:
        return int(point.depth >= self.floor_offset)

    def in_stair(self, point: RoomPoint) -> bool:
        return (
            abs(point.x - self.stair.chart_x) < 1e-6
            and self.stair.chart_start < point.depth < self.stair.chart_end
        )

    @property
    def portals(self) -> tuple[RoomPoint, RoomPoint]:
        bottom, top = self.stair.path[0], self.stair.path[-1]
        return (
            RoomPoint(400 + bottom.x * 100, 400 + bottom.z * 100),
            RoomPoint(400 + top.x * 100, self.floor_offset + 400 + top.z * 100),
        )

    def can_place(
        self,
        x: float,
        z: float,
        radius: float = 0,
        *,
        minimum_distance: float | None = None,
    ) -> bool:
        if not all(math.isfinite(v) for v in (x, z, radius)) or radius < 0:
            return False
        floor = int(z >= self.floor_offset)
        return self.areas[floor].contains(
            (x - 400) / 100,
            (z - floor * self.floor_offset - 400) / 100,
            radius / 100,
        )

    def pose(self, point: RoomPoint, height: float = 0) -> dict[str, Any]:
        floor = self.floor(point)
        if self.in_stair(point):
            progress = (point.depth - self.stair.chart_start) / (
                self.stair.chart_end - self.stair.chart_start
            )
            physical = self.stair.point(progress)
            return {
                "x": physical.x,
                "z": physical.z,
                "elevation": physical.elevation + height / 100,
                "floor": None,
            }
        return {
            "x": (point.x - 400) / 100,
            "z": (point.depth - floor * self.floor_offset - 400) / 100,
            "elevation": floor * self.floor_rise + height / 100,
            "floor": floor,
        }


@dataclass(frozen=True, slots=True)
class MaisonetteGeometry:
    layout: MaisonetteLayout
    ground_reach: float = 12

    @property
    def width(self) -> float:
        return self.layout.width

    @staticmethod
    def distance(start: RoomPoint, end: RoomPoint) -> float:
        return math.hypot(end.x - start.x, end.depth - start.depth)

    @staticmethod
    def delta(start: float, end: float) -> float:
        return end - start

    @property
    def anchors(self) -> tuple[RoomAnchor, ...]:
        return tuple(
            RoomAnchor(item.id, item.id, RoomPoint(*points[0]))
            for item in self.layout.furniture
            if item.id != "shelf"
            and (points := self.layout.interaction_points(item.id))
        )

    def anchor(self, key: str) -> RoomPoint:
        return next(a.position for a in self.anchors if a.id == key)

    def accessible(self, point: RoomPoint, radius: float | None = None) -> RoomPoint:
        layout = self.layout
        radius = layout.pet_radius if radius is None else radius
        if layout.in_stair(point) or layout.can_place(point.x, point.depth, radius):
            return point
        floor = layout.floor(point)
        cell = layout.cell_size
        candidates = (
            RoomPoint((x + 0.5) * cell, floor * layout.floor_offset + (z + 0.5) * cell)
            for x in range(int(layout.width / cell))
            for z in range(int(800 / cell))
            if layout.can_place(
                (x + 0.5) * cell,
                floor * layout.floor_offset + (z + 0.5) * cell,
                radius,
            )
        )
        return min(candidates, key=lambda p: self.distance(p, point))

    def food_placement(self, point: RoomPoint) -> RoomPoint:
        return point
