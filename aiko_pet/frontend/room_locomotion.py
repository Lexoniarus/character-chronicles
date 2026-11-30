"""Authoritative movement speed and logical gaze; no sprite playback."""

import math


class RoomLocomotion:
    def __init__(self, *, speed: float = 123.0) -> None:
        if not math.isfinite(speed) or speed <= 0:
            raise ValueError("Invalid locomotion speed")
        self.speed = speed
        self.gaze: tuple[float, float] | None = None

    def stop_walk(self) -> None:
        self.gaze = None

    def rest(self, _now: float, look: tuple[float, float] | None = None) -> None:
        self.gaze = look
