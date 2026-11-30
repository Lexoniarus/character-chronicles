"""Deterministic spatial mapping; subjective places never read objective stock."""

from __future__ import annotations

from dataclasses import dataclass

from ..world.maisonette import MaisonetteGeometry
from ..world.room import RoomPoint
from .maisonette_history import Bounds, HistoricalLayout, HistoricalRoom


@dataclass(frozen=True, slots=True)
class RoomRelocation:
    source: HistoricalLayout
    target: MaisonetteGeometry
    rooms: tuple[HistoricalRoom, ...]
    legacy: bool = False

    @staticmethod
    def _fraction(value: float, low: float, high: float) -> float:
        return max(0, min(1, (value - low) / (high - low)))

    def _free(
        self, x: float, z: float, floor: int, radius: float, bounds: Bounds
    ) -> RoomPoint | None:
        cell = self.target.layout.cell_size
        a, b, c, d = bounds
        candidates = (
            RoomPoint(ix * cell, floor * 1000 + iz * cell)
            for ix in range(1, 64)
            for iz in range(1, 64)
            if a + radius / 100 <= (ix * cell - 400) / 100 <= b - radius / 100
            and c + radius / 100 <= (iz * cell - 400) / 100 <= d - radius / 100
            and self.target.layout.can_place(
                ix * cell, floor * 1000 + iz * cell, radius
            )
        )
        return min(
            candidates,
            key=lambda p: ((p.x - x) ** 2 + (p.depth - z) ** 2, p.x, p.depth),
            default=None,
        )

    def place(
        self,
        x: float,
        depth: float,
        height: float,
        radius: float,
        *,
        resting: bool = False,
        stairs: bool = False,
    ) -> tuple[RoomPoint, float]:
        layout = self.target.layout
        if self.legacy:
            depth *= 800 / 600
        elif (
            stairs
            and abs(x - (400 + self.source.stair_x * 100)) < 1e-6
            and self.source.chart_start < depth < self.source.chart_end
        ):
            progress = (depth - self.source.chart_start) / (
                self.source.chart_end - self.source.chart_start
            )
            return RoomPoint(
                layout.stair.chart_x,
                layout.stair.chart_start
                + progress * (layout.stair.chart_end - layout.stair.chart_start),
            ), height
        floor = int(depth >= layout.floor_offset)
        px, pz = (x - 400) / 100, (depth - floor * 1000 - 400) / 100
        if resting:
            supports = [
                s
                for s in self.source.furniture
                if s.floor == floor
                and abs(height / 100 - s.surface_height) <= 0.02
                and abs(px - s.x) <= s.width / 2
                and abs(pz - s.z) <= s.depth / 2
            ]
            if len(supports) == 1:
                old = supports[0]
                new = next(s for s in layout.furniture if s.id == old.id)
                u = self._fraction(px, old.x - old.width / 2, old.x + old.width / 2)
                v = self._fraction(pz, old.z - old.depth / 2, old.z + old.depth / 2)
                if new.width > 2 * radius and new.depth > 2 * radius:
                    return RoomPoint(
                        new.x + (u - 0.5) * (new.width - 2 * radius),
                        new.z + (v - 0.5) * (new.depth - 2 * radius),
                    ), (new.height if new.surface_height is None
                        else new.surface_height)
        old_room = next(
            (
                r
                for r in self.source.rooms
                if r.floor == floor
                and r.bounds[0] <= px <= r.bounds[1]
                and r.bounds[2] <= pz <= r.bounds[3]
            ),
            None,
        )
        hall = next(
            r
            for r in self.rooms
            if r.id == ("hall-ground" if floor == 0 else "hall-upper")
        )
        target = next((r for r in self.rooms if old_room and r.id == old_room.id), hall)
        if old_room:
            a, b, c, d = old_room.bounds
            u, v = self._fraction(px, a, b), self._fraction(pz, c, d)
        else:
            u = v = 0.5
        a, b, c, d = target.bounds
        desired_x = 400 + (a + (b - a) * u) * 100
        desired_z = floor * 1000 + 400 + (c + (d - c) * v) * 100
        point = self._free(desired_x, desired_z, floor, radius, target.bounds)
        if point is None:
            point = self._free(desired_x, desired_z, floor, radius, hall.bounds)
        if point is None:
            raise ValueError("No safe place in migrated maisonette")
        return point, 0 if resting else height
