"""Immutable physical connection; chart encoding never decides its geometry."""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class StairPoint:
    x: float
    elevation: float
    z: float

    def distance(self, other: StairPoint) -> float:
        return math.dist(
            (self.x, self.elevation, self.z),
            (other.x, other.elevation, other.z),
        )


@dataclass(frozen=True, slots=True)
class StairConnection:
    path: tuple[StairPoint, ...]
    chart_x: float = 49
    chart_start: float = 800
    chart_end: float = 1000

    def __post_init__(self) -> None:
        values = (self.chart_x, self.chart_start, self.chart_end)
        if len(self.path) < 2 or not self.chart_end > self.chart_start:
            raise ValueError("Invalid stair connection")
        if not all(
            math.isfinite(v) and not isinstance(v, bool)
            for v in (*values, *(n for p in self.path for n in (p.x, p.elevation, p.z)))
        ):
            raise ValueError("Non-finite stair geometry")
        for first, last in zip(self.path, self.path[1:]):
            if first.distance(last) <= 0 or last.elevation < first.elevation:
                raise ValueError("Invalid stair segment")

    @property
    def length(self) -> float:
        return sum(a.distance(b) for a, b in zip(self.path, self.path[1:]))

    def segment(self, progress: float) -> tuple[StairPoint, StairPoint, float]:
        if not math.isfinite(progress):
            raise ValueError("Invalid stair progress")
        remaining = min(1, max(0, progress)) * self.length
        for first, last in zip(self.path, self.path[1:]):
            length = first.distance(last)
            if remaining < length:
                return first, last, remaining / length
            remaining -= length
        return self.path[-2], self.path[-1], 1

    def point(self, progress: float) -> StairPoint:
        first, last, fraction = self.segment(progress)
        return StairPoint(
            first.x + (last.x - first.x) * fraction,
            first.elevation + (last.elevation - first.elevation) * fraction,
            first.z + (last.z - first.z) * fraction,
        )

    def heading(self, progress: float, *, ascending: bool) -> float:
        first, last, _ = self.segment(progress)
        sign = 1 if ascending else -1
        return math.atan2((last.x - first.x) * sign, (first.z - last.z) * sign)
