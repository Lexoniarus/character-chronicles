"""Narrow visual effects granted to a game; never rules or pet movement."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING, Protocol

if TYPE_CHECKING:
    import tkinter as tk

FrameMarker = Callable[[int], None]
Completed = Callable[[], None]


@dataclass(frozen=True, slots=True)
class GamePresentation:
    action: Callable[[str, int | tuple[int, ...] | None, FrameMarker, Completed], None]
    cancel: Callable[[], None]
    look: Callable[[tuple[float, float] | None], None]
    origin: Callable[[], tuple[float, float, int]] = lambda: (0, 0, 1)
    configure: Callable[[tk.Toplevel], None] = lambda _: None
    configure_control: Callable[[tk.Toplevel], None] = lambda _: None
    food_anchor: Callable[[str, int], tuple[float, float] | None] = lambda _c, _i: None
    has_animation: Callable[[str], bool] = lambda _name: False

    def cycle(self, duration: int, beat: Completed, done: Completed) -> None:
        self.action(
            "attack", duration, lambda index: beat() if index == 4 else None, done
        )

    frame_events: Callable[[str, int], tuple[str, ...]] = lambda _c, _i: ()


class RhythmPresentation(Protocol):
    def cycle(self, duration: int, beat: Completed, done: Completed) -> None: ...
    @property
    def cancel(self) -> Callable[[], None]: ...
    @property
    def look(self) -> Callable[[tuple[float, float] | None], None]: ...
