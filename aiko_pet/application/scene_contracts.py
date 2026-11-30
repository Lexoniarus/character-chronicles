"""Versioned renderer-neutral read data; no renderer or simulation ownership."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from ..pet.mind.spatial_attention import FocusReason, FocusSource


@dataclass(frozen=True, slots=True)
class GamePreparationRead:
    id: int
    game_id: str
    phase: str
    arrived: bool
    seated: bool = False


@dataclass(frozen=True, slots=True)
class ScenePoseRead:
    x: float
    z: float
    elevation: float
    floor: int | None


@dataclass(frozen=True, slots=True)
class SceneActionRead:
    id: int
    name: str
    elapsed: float
    duration: float | None
    placeholder: str = "idle"
    subject: SceneActionSubjectRead | None = None


@dataclass(frozen=True, slots=True)
class SceneActionSubjectRead:
    """Presentation identity survives a committed consumption, never stock."""

    instance_id: str | None
    definition_id: str
    kind: Literal["world", "game"]
    use: Literal["hold", "inspect", "eat", "drink", "game"]
    position: ScenePoseRead | None = None
    visual_state: Literal["carry_closed", "half_open", "open_reading"] | None = None


@dataclass(frozen=True, slots=True)
class ScenePostureRead:
    """Core-owned support phase and clock, independent of object actions."""

    id: int
    furniture_id: str
    kind: Literal["seat", "bed"]
    phase: Literal["enter", "active", "exit"]
    elapsed: float
    duration: float | None


@dataclass(frozen=True, slots=True)
class SceneFaceRead:
    """Authored reaction lifetime, independent of physical action identity."""

    id: int
    preset: str | None
    strength: float
    elapsed: float
    duration: float | None
    baseline_preset: str | None = None
    baseline_strength: float = 0.12


@dataclass(frozen=True, slots=True)
class SceneUserContactRead:
    id: int
    phase: Literal["unnoticed", "noticed", "engaged"]
    x: float
    y: float
    z: float
    available: bool


@dataclass(frozen=True, slots=True)
class SceneTurnRead:
    id: int
    heading: float
    navigation: bool


@dataclass(frozen=True, slots=True)
class SceneGazeRead:
    """Room-space target or a view-space direction with no invented depth."""

    kind: Literal["target", "direction"]
    space: Literal["room", "view"]
    mode: str
    x: float
    y: float
    z: float | None
    focus_id: int = 0
    source: FocusSource = "survey"
    reason: FocusReason = "survey"


@dataclass(frozen=True, slots=True)
class SceneRead:
    version: int
    layout_id: str
    layout_revision: int
    position: ScenePoseRead
    heading: float
    action: SceneActionRead
    face: SceneFaceRead | None = None
    gaze: SceneGazeRead | None = None
    user_contact: SceneUserContactRead | None = None
    turn: SceneTurnRead | None = None
    posture: ScenePostureRead | None = None
