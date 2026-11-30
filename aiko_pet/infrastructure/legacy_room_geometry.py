"""Read-only recovery geometry for historical Room saves; not a runtime scene."""

import math
from dataclasses import dataclass

from ..world.room import RoomAnchor, RoomPoint
from .legacy_room_layout import RoomLayout


@dataclass(frozen=True, slots=True)
class LegacyRoomGeometry:
    layout: RoomLayout
    ground_reach: float = 12

    @property
    def width(self) -> float:
        return self.layout.width

    @property
    def outer_distance(self) -> float:
        return math.hypot(self.layout.width / 2, self.layout.depth / 2)

    def polar(self, point: RoomPoint) -> tuple[float, float]:
        x = point.x - self.layout.width / 2
        z = self.layout.depth / 2 - point.depth
        return math.atan2(x, z), math.hypot(x, z)

    def polar_position(self, bearing: float, distance: float) -> tuple[float, float]:
        return (
            self.layout.width / 2 + distance * math.sin(bearing),
            self.layout.depth / 2 - distance * math.cos(bearing),
        )

    @property
    def anchors(self) -> tuple[RoomAnchor, ...]:
        return tuple(
            RoomAnchor(item.id, item.id, RoomPoint(*points[0]))
            for item in self.layout.furniture
            if item.id != "shelf"
            and (points := self.layout.interaction_points(item.id))
        )

    def anchor(self, key: str) -> RoomPoint:
        return next(anchor.position for anchor in self.anchors if anchor.id == key)

    @staticmethod
    def delta(start: float, end: float) -> float:
        return end - start

    @staticmethod
    def distance(start: RoomPoint, end: RoomPoint) -> float:
        return math.hypot(end.x - start.x, end.depth - start.depth)

    def accessible(self, point: RoomPoint, radius: float | None = None) -> RoomPoint:
        """Recover to free ground; ordinary drop validation never calls this."""
        radius = self.layout.pet_radius if radius is None else radius
        if self.layout.can_place(point.x, point.depth, radius):
            return point
        cell = self.layout.cell_size
        candidates = (
            RoomPoint((x + 0.5) * cell, (z + 0.5) * cell)
            for z in range(int(self.layout.depth / cell))
            for x in range(int(self.layout.width / cell))
            if self.layout.can_place((x + 0.5) * cell, (z + 0.5) * cell, radius)
        )
        return min(candidates, key=lambda p: self.distance(p, point))

    def food_placement(self, point: RoomPoint) -> RoomPoint:
        """Use the same inverse-depth interval as the room projection."""
        bearing, _ = self.polar(point)
        far = 1 / self.outer_distance
        near = 1 / (self.layout.camera_clearance + self.layout.pet_radius)
        distance = 1 / (far + (near - far) * self.layout.food_line)
        return RoomPoint(*self.polar_position(bearing, distance))
