"""Renderer-independent, hashable action signals shared by coordinators."""

from dataclasses import dataclass
from typing import Protocol


class ActionNotice(Protocol):
    @property
    def action_id(self) -> int: ...
    @property
    def clip_id(self) -> str: ...
    @property
    def events(self) -> tuple[str, ...]: ...
    @property
    def finished(self) -> bool: ...
    def __hash__(self) -> int: ...


@dataclass(frozen=True, slots=True)
class ActionEvent:
    action_id: int
    clip_id: str
    events: tuple[str, ...] = ()
    finished: bool = False
    occurrence: int = 0


@dataclass(frozen=True, slots=True)
class ActionMoment:
    at_ms: int
    events: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class ActionTimeline:
    duration_ms: int
    moments: tuple[ActionMoment, ...] = ()
