"""Core-owned floor routing and explicit stair transitions for the shared scene."""

from __future__ import annotations

import heapq
import math
from dataclasses import dataclass

from .maisonette import MaisonetteGeometry, MaisonetteLayout
from .navigation import NavigationLeg, RoomRoute
from .room import RoomPoint


def _progress(layout: MaisonetteLayout, point: RoomPoint) -> float:
    if layout.in_stair(point):
        return (point.depth - layout.stair.chart_start) / (
            layout.stair.chart_end - layout.stair.chart_start
        )
    return float(layout.floor(point))


@dataclass(frozen=True, slots=True)
class MaisonetteLeg:
    layout: MaisonetteLayout
    start: RoomPoint
    end: RoomPoint
    stairs: bool = False

    def checkpoints(self, start: float, end: float) -> tuple[RoomPoint, ...]:
        if not self.stairs:
            return ()
        stair = self.layout.stair
        first, last = (
            _progress(self.layout, self.start),
            _progress(self.layout, self.end),
        )
        low, high = first + (last - first) * start, first + (last - first) * end
        distance = 0.0
        points = []
        for a, b in zip(stair.path, stair.path[1:]):
            distance += a.distance(b)
            progress = distance / stair.length
            if min(low, high) + 1e-9 < progress < max(low, high) - 1e-9:
                points.append(
                    RoomPoint(
                        stair.chart_x,
                        stair.chart_start
                        + progress * (stair.chart_end - stair.chart_start),
                    )
                )
        return tuple(points if high > low else reversed(points))

    @property
    def length(self) -> float:
        if self.stairs:
            return (
                self.layout.stair.length
                * 100
                * abs(
                    _progress(self.layout, self.end)
                    - _progress(self.layout, self.start)
                )
            )
        return math.hypot(self.end.x - self.start.x, self.end.depth - self.start.depth)

    def point(self, fraction: float) -> RoomPoint:
        if fraction <= 0:
            return self.start
        if fraction >= 1:
            return self.end
        if self.stairs:
            first = _progress(self.layout, self.start)
            progress = first + (_progress(self.layout, self.end) - first) * fraction
            return RoomPoint(
                self.layout.stair.chart_x,
                self.layout.stair.chart_start
                + progress
                * (self.layout.stair.chart_end - self.layout.stair.chart_start),
            )
        return RoomPoint(
            self.start.x + (self.end.x - self.start.x) * fraction,
            self.start.depth + (self.end.depth - self.start.depth) * fraction,
        )

    def heading(self, fraction: float = 0) -> float:
        if self.stairs:
            first = _progress(self.layout, self.start)
            last = _progress(self.layout, self.end)
            return self.layout.stair.heading(
                first + (last - first) * fraction, ascending=last > first
            )
        return math.atan2(self.end.x - self.start.x, self.start.depth - self.end.depth)


class MaisonetteNavigator:
    geometry: MaisonetteGeometry

    def __init__(self, geometry: MaisonetteGeometry) -> None:
        self.geometry = geometry

    def leg_between(self, start: RoomPoint, end: RoomPoint) -> NavigationLeg | None:
        layout = self.geometry.layout
        stairs = (
            layout.in_stair(start)
            or layout.in_stair(end)
            or layout.floor(start) != layout.floor(end)
        )
        if stairs:
            allowed = (
                *layout.portals,
                start if layout.in_stair(start) else None,
                end if layout.in_stair(end) else None,
            )
            if start not in allowed or end not in allowed:
                return None
        return MaisonetteLeg(layout, start, end, stairs)

    def clear_segment(
        self,
        start: RoomPoint,
        end: RoomPoint,
    ) -> bool:
        layout = self.geometry.layout
        if layout.in_stair(start) or layout.in_stair(end):
            return False
        if layout.floor(start) != layout.floor(end):
            return False
        if not all(
            layout.can_place(p.x, p.depth, layout.pet_radius) for p in (start, end)
        ):
            return False
        floor = layout.floor(start)
        first = (
            (start.x - 400) / 100,
            (start.depth - floor * layout.floor_offset - 400) / 100,
        )
        last = (
            (end.x - 400) / 100,
            (end.depth - floor * layout.floor_offset - 400) / 100,
        )
        margin = layout.pet_radius / 100
        for a, b, c, d in layout.areas[floor].obstacles:
            entry, exit_ = 0.0, 1.0
            for axis, low, high in (
                (0, a - margin, b + margin),
                (1, c - margin, d + margin),
            ):
                delta = last[axis] - first[axis]
                if abs(delta) < 1e-12:
                    if not low <= first[axis] <= high:
                        break
                else:
                    first_hit = (low - first[axis]) / delta
                    last_hit = (high - first[axis]) / delta
                    entry = max(entry, min(first_hit, last_hit))
                    exit_ = min(exit_, max(first_hit, last_hit))
                    if entry > exit_:
                        break
            else:
                return False
        return True

    def _floor_route(
        self, start: RoomPoint, goal: RoomPoint
    ) -> tuple[RoomPoint, ...] | None:
        if self.clear_segment(start, goal):
            return (start, goal)
        layout = self.geometry.layout
        if not all(
            layout.can_place(p.x, p.depth, layout.pet_radius) for p in (start, goal)
        ):
            return None
        cell = layout.cell_size
        floor = layout.floor(start)

        def point(node: tuple[int, int]) -> RoomPoint:
            return RoomPoint(
                node[0] * cell, node[1] * cell + floor * layout.floor_offset
            )

        def nearest(p: RoomPoint) -> tuple[int, int] | None:
            x = round(p.x / cell)
            z = round((p.depth - floor * layout.floor_offset) / cell)
            choices = sorted(
                ((x + dx, z + dz) for dx in range(-2, 3) for dz in range(-2, 3)),
                key=lambda node: self.geometry.distance(p, point(node)),
            )
            return next(
                (node for node in choices if self.clear_segment(p, point(node))), None
            )

        first, last = nearest(start), nearest(goal)
        if first is None or last is None:
            return None
        queue = [(0.0, first)]
        cost = {first: 0.0}
        previous: dict[tuple[int, int], tuple[int, int]] = {}
        while queue:
            _, current = heapq.heappop(queue)
            if current == last:
                nodes = [last]
                while nodes[-1] != first:
                    nodes.append(previous[nodes[-1]])
                points = [start, *(point(node) for node in reversed(nodes)), goal]
                result = [points[0]]
                i = 1
                while i < len(points):
                    j = len(points) - 1
                    while j > i and not self.clear_segment(result[-1], points[j]):
                        j -= 1
                    result.append(points[j])
                    i = j + 1
                return tuple(result)
            for dx, dz in (
                (1, 0),
                (-1, 0),
                (0, 1),
                (0, -1),
                (1, 1),
                (1, -1),
                (-1, 1),
                (-1, -1),
            ):
                neighbor = current[0] + dx, current[1] + dz
                distance = cost[current] + math.hypot(dx, dz) * cell
                if distance >= cost.get(neighbor, float("inf")):
                    continue
                if not self.clear_segment(point(current), point(neighbor)):
                    continue
                cost[neighbor] = distance
                previous[neighbor] = current
                heapq.heappush(
                    queue,
                    (
                        distance + self.geometry.distance(point(neighbor), goal),
                        neighbor,
                    ),
                )
        return None

    def find_route(self, start: RoomPoint, goal: RoomPoint) -> RoomRoute | None:
        layout = self.geometry.layout
        if layout.in_stair(goal):
            return None  # Only the route executor enters a stair chart.
        floor = layout.floor(goal)
        if layout.in_stair(start):
            tail = self._floor_route(layout.portals[floor], goal)
            return RoomRoute((start, *tail)) if tail else None
        if layout.floor(start) == floor:
            points = self._floor_route(start, goal)
            return RoomRoute(points) if points else None
        first = self._floor_route(start, layout.portals[layout.floor(start)])
        last = self._floor_route(layout.portals[floor], goal)
        return RoomRoute((*first, *last)) if first and last else None
