"""One transient spatial focus owner, driven by the injected active clock."""

import math
from dataclasses import dataclass, replace

from ..pet.balance import BALANCE
from ..pet.mind.spatial_attention import (
    AttentionChoice,
    AttentionTarget,
    SpatialAttentionInput,
    SpatialAttentionPolicy,
)
from .scene_contracts import SceneGazeRead


@dataclass(frozen=True, slots=True)
class ObservedMotion:
    target: AttentionTarget
    state: str


class SceneAttentionCoordinator:
    """Own focus timing, not contact, intentions, custody or route execution."""

    def __init__(self) -> None:
        self.choice = AttentionChoice()
        self.identity = 0
        self._since = 0.0
        self._glance_until = 0.0
        self._motion: dict[str, str] = {}
        self._last_glance: dict[str, float] = {}
        self._turn_since: float | None = None
        self._turn_key = ""
        self._survey_done: set[str] = set()
        self._survey_next = 0.0
        self._survey_covered_since: float | None = None

    def survey_target(
        self,
        candidates: tuple[AttentionTarget, ...],
        *,
        now: float,
        covered: frozenset[str] = frozenset(),
    ) -> AttentionTarget | None:
        if self._survey_next > 0 and now >= self._survey_next:
            self._survey_done.clear()
            self._survey_next = 0
        current = self.choice.target
        if (
            current is not None
            and self.choice.reason == "survey"
            and current.key in covered
        ):
            if self._survey_covered_since is None:
                self._survey_covered_since = now
            if now - self._survey_covered_since >= BALANCE.number(
                "object_behavior", "absence_seconds"
            ):
                self._survey_done.add(current.key)
                self._survey_covered_since = None
        else:
            self._survey_covered_since = None
        if (
            current is not None
            and self.choice.reason == "survey"
            and now - self._since
            >= BALANCE.number(
                "spatial_attention",
                "survey_attempt_seconds",
            )
        ):
            # Give up a hidden look, without manufacturing negative evidence.
            self._survey_done.add(current.key)
        self._survey_done.intersection_update(item.key for item in candidates)
        remaining = [item for item in candidates if item.key not in self._survey_done]
        if remaining:
            return remaining[0]
        if self._survey_done and self._survey_next == 0:
            self._survey_next = now + BALANCE.number(
                "spatial_attention",
                "survey_interval_seconds",
            )
        return None

    def update(
        self,
        facts: SpatialAttentionInput,
        *,
        now: float,
        valid: frozenset[str],
        motion: tuple[ObservedMotion, ...] = (),
    ) -> AttentionChoice:
        desired = SpatialAttentionPolicy.choose(facts)
        old = self.choice
        falling = tuple(
            sample
            for sample in motion
            if sample.state in ("falling", "bouncing")
            and self._motion.get(sample.target.key) != sample.state
            and now - self._last_glance.get(sample.target.key, -math.inf)
            >= BALANCE.number("spatial_attention", "glance_cooldown_seconds")
        )
        self._motion = {sample.target.key: sample.state for sample in motion}
        # Bound event history to current sightings, not the lifetime of the app.
        self._last_glance = {
            key: value for key, value in self._last_glance.items() if key in valid
        }
        if facts.interacting and not facts.protected and not facts.unavailable:
            if (
                old.reason == "falling_object"
                and old.target is not None
                and any(item.target.key == old.target.key for item in motion)
                and now < self._glance_until
            ):
                desired = replace(
                    old,
                    target=next(
                        item.target
                        for item in motion
                        if item.target.key == old.target.key
                    ),
                )
            elif falling:
                sample = min(falling, key=lambda item: item.target.key)
                self._last_glance[sample.target.key] = now
                self._glance_until = now + BALANCE.number(
                    "spatial_attention",
                    "glance_seconds",
                )
                desired = AttentionChoice(sample.target, "falling_object", 60)
        current_valid = old.target is not None and old.target.key in valid
        if (
            current_valid
            and old.target is not None
            and not facts.unavailable
            and old.reason not in ("falling_object", "protected_action")
            and desired.priority <= old.priority
            and desired.reason != "falling_object"
            and (desired.target is None or desired.target.key != old.target.key)
            and now - self._since
            < BALANCE.number(
                "spatial_attention",
                "minimum_focus_seconds",
            )
        ):
            desired = replace(
                old,
                hold_route=desired.hold_route,
                can_turn=desired.can_turn,
            )
        if (desired.target.key if desired.target else None, desired.reason) != (
            old.target.key if old.target else None,
            old.reason,
        ):
            self.identity += 1
            self._since = now
            self._turn_since = None
        self.choice = desired
        return desired

    def turn_heading(
        self,
        *,
        now: float,
        x: float,
        z: float,
        heading: float,
    ) -> float | None:
        target = self.choice.target
        if not self.choice.can_turn or target is None:
            self._turn_since = None
            return None
        desired = math.pi - math.atan2(target.x - x, target.z - z)
        angle = math.atan2(math.sin(desired - heading), math.cos(desired - heading))
        if abs(angle) <= math.radians(
            BALANCE.number("spatial_attention", "body_turn_degrees")
        ):
            self._turn_since = None
            return None
        if self._turn_since is None or self._turn_key != target.key:
            self._turn_since, self._turn_key = now, target.key
        if now - self._turn_since < BALANCE.number(
            "spatial_attention", "body_turn_seconds"
        ):
            return None
        return desired

    def snapshot(self) -> SceneGazeRead | None:
        target = self.choice.target
        if target is None:
            return None
        return SceneGazeRead(
            "target",
            "room",
            "cursor"
            if target.source == "offer"
            else "object"
            if target.source == "object"
            else "survey",
            target.x,
            target.y,
            target.z,
            self.identity,
            target.source,
            self.choice.reason,
        )
