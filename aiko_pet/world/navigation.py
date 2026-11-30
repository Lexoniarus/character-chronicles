"""Neutral route contracts for authoritative indoor movement."""

from dataclasses import dataclass
from typing import Protocol

from .maisonette import MaisonetteGeometry
from .room import RoomPoint


class NavigationLeg(Protocol):
    @property
    def end(self) -> RoomPoint: ...
    @property
    def length(self) -> float: ...
    def point(self, fraction: float) -> RoomPoint: ...
    def heading(self, fraction: float = 0) -> float: ...
    def checkpoints(self, start: float, end: float) -> tuple[RoomPoint, ...]: ...


@dataclass(frozen=True, slots=True)
class RoomRoute:
    points: tuple[RoomPoint, ...]


class Navigator(Protocol):
    geometry: MaisonetteGeometry

    def find_route(self, start: RoomPoint, goal: RoomPoint) -> RoomRoute | None: ...
    def leg_between(self, start: RoomPoint, end: RoomPoint) -> NavigationLeg | None: ...
    def clear_segment(self, start: RoomPoint, end: RoomPoint) -> bool: ...
