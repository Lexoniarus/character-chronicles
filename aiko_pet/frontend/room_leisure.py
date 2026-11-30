"""Quiet room outings and native idle poses, without care or object ownership."""

from __future__ import annotations

import math
import random

from ..world.maisonette import MaisonetteGeometry
from ..world.room import RoomPoint


class RoomLeisure:
    def __init__(
        self, rng: random.Random, geometry: MaisonetteGeometry, *, rest_cycle: float
    ) -> None:
        self.geometry = geometry
        self.rng, self.rest_cycle = rng, rest_cycle
        self.next_outing = 10.0

    def destination(self, now: float, position: RoomPoint) -> RoomPoint | None:
        if now < self.next_outing:
            return None
        candidates = [
            anchor.position
            for anchor in self.geometry.anchors
            if self.geometry.distance(position, anchor.position) >= 40
        ]
        if not candidates:
            return None
        nearby = sorted(
            candidates, key=lambda point: self.geometry.distance(position, point)
        )[:3]
        target = self.geometry.accessible(self.rng.choice(nearby))
        distance = self.geometry.delta(position.x, target.x)
        if abs(distance) > 162.5:
            distance = math.copysign(self.rng.uniform(100, 162.5), distance)
            target = RoomPoint(
                max(0, min(self.geometry.width, position.x + distance)), target.depth
            )
        self.next_outing = float("inf")
        return target

    def arrived(self, now: float, side: int) -> None:
        self.next_outing = now + self.rng.uniform(25, 50)

    def suspend(self, now: float, *, cancel_outing: bool = False) -> None:
        if cancel_outing:
            self.next_outing = now + self.rng.uniform(20, 45)
