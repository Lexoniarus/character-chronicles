"""One transient route executor; WorldState remains the position writer."""

from __future__ import annotations

from dataclasses import dataclass

from ..world.navigation import NavigationLeg, Navigator, RoomRoute
from ..world.room import RoomPoint

CALL_DISTANCE = 70.0
_DISTANCE_TOLERANCE = 1e-8


@dataclass(frozen=True, slots=True)
class RoomMotionStep:
    point: RoomPoint
    travelled: tuple[RoomPoint, ...]
    arrived: bool


class RoomMovement:
    def __init__(self, navigator: Navigator) -> None:
        self.navigator = navigator
        self.goal: RoomPoint | None = None
        self.points: tuple[RoomPoint, ...] = ()
        self._legs: tuple[NavigationLeg, ...] = ()
        self.index = 0
        self._leg_progress = 0.0
        self.distance_walked = 0.0
        self.serial = 0
        self.travelled: tuple[RoomPoint, ...] = ()

    def start(self, start: RoomPoint, goal: RoomPoint) -> bool:
        if self.goal == goal and self.index < len(self.points):
            return True
        route = self.plan(start, goal)
        legs: list[NavigationLeg] = []
        if route is not None:
            for first, second in zip(route.points, route.points[1:]):
                leg = self.navigator.leg_between(first, second)
                assert leg is not None
                if leg.length:
                    legs.append(leg)
        self.serial += 1
        self.goal = goal
        self._legs = tuple(legs)
        self.points = tuple(leg.end for leg in legs)
        self.index = 0
        self._leg_progress = 0.0
        return route is not None

    def recover_position(self, point: RoomPoint) -> RoomPoint:
        return self.navigator.geometry.accessible(point)

    def plan(self, start: RoomPoint, goal: RoomPoint) -> RoomRoute | None:
        return self.navigator.find_route(start, goal)

    def advance(
        self, point: RoomPoint, seconds: float, speed: float, *,
        stop_at_corner: bool = False,
    ) -> RoomMotionStep:
        budget = seconds * speed
        travelled = [point]
        while (leg := self.leg) is not None and budget > 0:
            remaining = leg.length - self._leg_progress
            travelled_now = min(remaining, budget)
            first_fraction = self._leg_progress / leg.length
            self._leg_progress += travelled_now
            travelled.extend(
                leg.checkpoints(first_fraction, self._leg_progress / leg.length)
            )
            self.distance_walked += travelled_now
            budget -= travelled_now
            if travelled_now == remaining:
                point = leg.end
                self.index += 1
                self._leg_progress = 0.0
            else:
                point = leg.point(self._leg_progress / leg.length)
            travelled.append(point)
            if stop_at_corner and travelled_now == remaining:
                break
        self.travelled = tuple(travelled)
        return RoomMotionStep(point, self.travelled, self.index == len(self.points))

    @property
    def leg(self) -> NavigationLeg | None:
        return self._legs[self.index] if self.index < len(self._legs) else None

    def heading(self, fallback: float) -> float:
        leg = self.leg
        return leg.heading(self._leg_progress / leg.length) if leg else fallback

    def cancel(self) -> None:
        self.goal = None
        self.points = ()
        self._legs = ()
        self.index = 0
        self._leg_progress = 0.0
        self.travelled = ()
        self.serial += 1
