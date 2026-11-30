"""Own user contact separately from occasional, effect-free greetings."""

import math
from typing import Literal

from .scene_contracts import SceneUserContactRead
from .user_observation import UserContactConfig, UserObservation


class CameraContactCoordinator:
    """Own transient approach episodes and cooldown, with an injected active clock."""

    def __init__(self) -> None:
        self._near = False
        self._entered = False
        self._away_since: float | None = None
        self._last_greeting = float("-inf")
        self.config = UserContactConfig()
        self.observation: UserObservation | None = None
        self.phase: Literal["unnoticed", "noticed", "engaged"] = "unnoticed"
        self.episode = 0
        self._candidate: float | None = None
        self._close_since: float | None = None
        self._outside_since: float | None = None
        self._resume_at = 0.0

    def update(
        self, *, now: float, position: tuple[float, float, float], heading: float,
        house: tuple[float, float, float, float, float], awake: bool,
    ) -> None:
        observed = self.observation
        if observed is None:
            return
        c = self.config
        left, right, front, back, top = house
        outside = math.sqrt(
            max(left - observed.x, 0, observed.x - right) ** 2
            + max(front - observed.z, 0, observed.z - back) ** 2
            + max(-observed.y, 0, observed.y - top) ** 2
        ) > c.house_margin
        self._outside_since = (
            now if self._outside_since is None else self._outside_since
        ) if outside else None
        if (self._outside_since is not None
                and now - self._outside_since >= c.release_seconds):
            if self.phase != "unnoticed":
                self._resume_at = now + c.resume_seconds
            self.phase = "unnoticed"
            self._candidate = self._close_since = None
            return
        dx, dy, dz = (observed.x - position[0], observed.y - position[1] - 1.45,
                      observed.z - position[2])
        distance = math.sqrt(dx * dx + dy * dy + dz * dz)
        yaw = math.atan2(dx, dz) - (math.pi - heading)
        yaw = math.atan2(math.sin(yaw), math.cos(yaw))
        eligible = (awake and not outside and observed.visible
                    and distance <= c.notice_distance and abs(yaw) <= math.pi / 3
                    and abs(math.atan2(dy, math.hypot(dx, dz))) <= math.pi / 4)
        if self.phase == "unnoticed":
            self._candidate = (
                now if self._candidate is None else self._candidate
            ) if eligible else None
            if (self._candidate is not None
                    and now - self._candidate >= c.acquire_seconds):
                self.phase = "noticed"
                self.episode += 1
        if self.phase != "unnoticed" and awake:
            self._close_since = (
                now if self._close_since is None else self._close_since
            ) if distance <= c.stop_distance else None
            if (self._close_since is not None
                    and now - self._close_since >= c.stop_seconds):
                self.phase = "engaged"

    def holds_movement(self, now: float) -> bool:
        return self.phase == "engaged" or now < self._resume_at

    def snapshot(self, available: bool) -> SceneUserContactRead | None:
        point = self.observation
        if point is None:
            return None
        return SceneUserContactRead(
            self.episode, self.phase, point.x, point.y, point.z, available,
        )

    def admit(self, near: bool, *, now: float, available: bool) -> bool:
        if near == self._near:
            return False
        self._near = near
        if not near:
            self._away_since = now
            return False
        rearmed = not self._entered or (
            self._away_since is not None and now - self._away_since >= 5
        )
        self._entered = True
        self._away_since = None
        if not available or not rearmed or now - self._last_greeting < 120:
            return False
        self._last_greeting = now
        return True
