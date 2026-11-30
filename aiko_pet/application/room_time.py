"""One injectable Room clock; debug pause never changes the host clock."""

from __future__ import annotations

import math
import time
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class RoomClockState:
    paused: bool
    wall: float
    monotonic: float
    real_wall: float

    def __post_init__(self) -> None:
        if type(self.paused) is not bool or any(
            type(n) not in (int, float) or not math.isfinite(n) or n < 0
            for n in (self.wall, self.monotonic, self.real_wall)
        ):
            raise ValueError("Invalid Room clock checkpoint")


class RoomTimeSource:
    def __init__(
        self,
        saved: RoomClockState | None = None,
        *,
        wall: Callable[[], float] = lambda: time.time(),
        monotonic: Callable[[], float] = lambda: time.monotonic(),
    ) -> None:
        self._real_wall, self._real_mono = wall, monotonic
        self.paused = False
        self._wall_offset = self._mono_offset = 0.0
        self._frozen_wall = self._frozen_mono = 0.0
        if saved is not None:
            self.restore(saved)

    def wall(self) -> float:
        return (
            self._frozen_wall if self.paused else self._real_wall() + self._wall_offset
        )

    def monotonic(self) -> float:
        return (
            self._frozen_mono if self.paused else self._real_mono() + self._mono_offset
        )

    def capture(self) -> RoomClockState:
        return RoomClockState(
            self.paused,
            self.wall(),
            self.monotonic(),
            self._real_wall(),
        )

    def restore(self, saved: RoomClockState) -> None:
        real_wall, real_mono = self._real_wall(), self._real_mono()
        elapsed = 0.0 if saved.paused else max(0, real_wall - saved.real_wall)
        self._frozen_wall, self._frozen_mono = saved.wall, saved.monotonic
        self._wall_offset = saved.wall + elapsed - real_wall
        self._mono_offset = saved.monotonic + elapsed - real_mono
        self.paused = saved.paused

    def pause(self) -> None:
        if not self.paused:
            self._frozen_wall, self._frozen_mono = self.wall(), self.monotonic()
            self.paused = True

    def resume(self) -> None:
        if self.paused:
            self._wall_offset = self._frozen_wall - self._real_wall()
            self._mono_offset = self._frozen_mono - self._real_mono()
            self.paused = False
