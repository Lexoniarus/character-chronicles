"""One transient supported-body pose; navigation and durable sleep stay separate."""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from ..application.scene_contracts import ScenePoseRead, ScenePostureRead
from ..world.maisonette import MaisonetteGeometry, PosturePlacement
from ..world.room import RoomPoint


@dataclass(slots=True)
class _Support:
    id: int
    furniture_id: str
    kind: Literal["seat", "bed"]
    phase: Literal["enter", "active", "exit"]
    elapsed: float
    approach: ScenePoseRead
    heading: float
    placement: PosturePlacement
    entered: Callable[[], None]
    exit_origin: tuple[ScenePoseRead, float] | None = None
    exit_eye_blend: float = 1


class RoomPosture:
    """No World mutation, effects, animation callbacks or persisted timers."""

    def __init__(self, geometry: MaisonetteGeometry) -> None:
        self.geometry = geometry
        self._serial = 0
        self._current: _Support | None = None
        self._after_exit: Callable[[], None] = lambda: None

    @property
    def active(self) -> bool:
        return self._current is not None

    def is_active(self, kind: str) -> bool:
        current = self._current
        return bool(current and current.kind == kind and current.phase == "active")

    def enter(
        self, key: str, kind: Literal["seat", "bed"], point: RoomPoint,
        heading: float, entered: Callable[[], None] = lambda: None,
        *, restore: bool = False,
    ) -> None:
        self._serial += 1
        layout = self.geometry.layout
        approach = ScenePoseRead(**layout.pose(point))
        furniture = next((f for f in layout.furniture if f.id == key), None)
        placement = furniture.posture if furniture else None
        if placement is None:
            # Legacy descriptors remain readable; revision 6 exports measured roots.
            placement = PosturePlacement(
                kind,
                (furniture.x - 400) / 100 if furniture else approach.x,
                (furniture.z - 400 - layout.floor(point) * layout.floor_offset) / 100
                if furniture else approach.z,
                approach.elevation + (0.5 if kind == "bed" else 0),
                heading, 2.4 if kind == "bed" else 0.7,
                2.4 if kind == "bed" else 0.9,
            )
        self._after_exit = lambda: None
        self._current = _Support(
            self._serial, key, kind, "active" if restore else "enter", 0,
            approach, heading, placement, entered,
        )

    def exit(self, done: Callable[[], None] = lambda: None) -> None:
        current = self._current
        if current is None:
            done()
            return
        self._after_exit = done
        if current.phase != "exit":
            current.exit_origin = self.pose(current.approach, current.heading)
            current.exit_eye_blend = self._blend(current)
            current.phase, current.elapsed = "exit", 0
            current.entered = lambda: None

    def cancel(self) -> None:
        self._serial += 1
        self._current = None
        self._after_exit = lambda: None

    def advance(self, seconds: float) -> None:
        current = self._current
        if current is None:
            return
        current.elapsed += max(0, seconds)
        duration = self._duration(current)
        if duration is None or current.elapsed < duration:
            return
        if current.phase == "enter":
            current.phase, current.elapsed = "active", 0
            callback, current.entered = current.entered, lambda: None
            callback()
        elif current.phase == "exit":
            callback = self._after_exit
            self.cancel()
            callback()

    @staticmethod
    def _duration(current: _Support) -> float | None:
        if current.phase == "active":
            return None
        return (current.placement.enter_seconds if current.phase == "enter"
                else current.placement.exit_seconds)

    def snapshot(self) -> ScenePostureRead | None:
        current = self._current
        return ScenePostureRead(
            current.id, current.furniture_id, current.kind, current.phase,
            current.elapsed, self._duration(current),
        ) if current else None

    @classmethod
    def _blend(cls, current: _Support) -> float:
        duration = cls._duration(current)
        progress = min(1.0, current.elapsed / max(0.001, duration or 1))
        blend = 1.0 if current.phase == "active" else (
            progress if current.phase == "enter" else 1 - progress
        )
        return blend * blend * (3 - 2 * blend)

    def eye_height(self, standing: float) -> float:
        current = self._current
        if current is None or current.placement.eye_height is None:
            return standing
        blend = self._blend(current)
        if current.phase == "exit":
            blend *= current.exit_eye_blend
        return standing + (current.placement.eye_height - standing) * blend

    def pose(
        self, standing: ScenePoseRead, heading: float,
    ) -> tuple[ScenePoseRead, float]:
        current = self._current
        if current is None:
            return standing, heading
        blend = self._blend(current)
        target = current.placement
        start = current.approach
        target_x, target_z, target_y = target.x, target.z, target.elevation
        target_heading = target.heading
        if current.phase == "exit" and current.exit_origin is not None:
            origin, target_heading = current.exit_origin
            target_x, target_z, target_y = origin.x, origin.z, origin.elevation
        angle = math.atan2(math.sin(target_heading - current.heading),
                           math.cos(target_heading - current.heading))
        return ScenePoseRead(
            start.x + (target_x - start.x) * blend,
            start.z + (target_z - start.z) * blend,
            start.elevation + (target_y - start.elevation) * blend,
            start.floor,
        ), current.heading + angle * blend
