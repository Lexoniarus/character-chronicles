"""Detached developer reads/results. These are never normal Room snapshots."""

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class DebugValueRead:
    name: str
    label: str
    value: float
    minimum: float
    maximum: float


@dataclass(frozen=True, slots=True)
class DebugMoodletRead:
    name: str
    label: str
    maximum_level: int
    stage_limits: list[float]
    level: int
    stage_seconds: float
    lower_seconds: list[float]
    origin: str
    decay_paused: bool


@dataclass(frozen=True, slots=True)
class DebugFactRead:
    name: str
    value: str


@dataclass(frozen=True, slots=True)
class DebugCommandRead:
    action: str
    syntax: str


@dataclass(frozen=True, slots=True)
class DebugRead:
    paused: bool
    unsaved: bool
    blocker: str
    revision: int
    values: list[DebugValueRead]
    moodlets: list[DebugMoodletRead]
    facts: list[DebugFactRead]
    commands: list[DebugCommandRead]


@dataclass(frozen=True, slots=True)
class DebugChange:
    name: str
    before: str
    after: str


@dataclass(frozen=True, slots=True)
class DebugResult:
    action: str
    summary: str
    changes: list[DebugChange]
    revision: int
