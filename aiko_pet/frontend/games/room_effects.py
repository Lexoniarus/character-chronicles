"""Cancellable room presentation for the existing game timelines and artwork.

Only public cards/code and cosmetic props are projected. No game rules, World
objects, food consumption or pet rewards are owned by this adapter.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from ...application.room_contracts import json_value
from ...games.connect_four import Move
from ...games.playing_cards import Card
from ..room_playback import RoomPlayback
from .pacing import GAME_PACING


class RoomGameEffects:
    def __init__(self, playback: RoomPlayback) -> None:
        self.playback = playback
        self._timers: set[str] = set()
        self._closed = False
        self._sequence = 0
        self._motion: dict[str, Any] | None = None
        self._started = 0.0
        self.held_item: str | None = None
        self.snack = False

    def cycle(
        self, duration: int, beat: Callable[[], None], done: Callable[[], None]
    ) -> None:
        self.playback.run_action(
            "rps-cycle",
            lambda event: beat() if event == "beat" else None,
            done,
            duration=duration,
        )

    def cancel(self) -> None:
        self.playback.cancel_action()

    def look(self, _point: tuple[float, float] | None) -> None:
        pass

    def later(self, milliseconds: int, done: Callable[[], None]) -> None:
        token = ""

        def run() -> None:
            self._timers.discard(token)
            if not self._closed:
                done()

        token = self.playback.schedule(milliseconds, run)
        self._timers.add(token)

    def motion(self, kind: str, duration: int, **data: Any) -> None:
        self._sequence += 1
        self._started = self.playback.now
        self._motion = dict(id=self._sequence, kind=kind, duration=duration, **data)

    def card(
        self,
        kind: str,
        card: Card | None,
        index: int,
        done: Callable[[], None],
        *,
        hand_index: int = 0,
    ) -> None:
        duration = (
            GAME_PACING.card_flight_ms
            if kind in ("player", "dealer")
            else GAME_PACING.card_gather_ms
            if kind == "gather"
            else GAME_PACING.card_shuffle_ms
        )
        self.motion(
            kind,
            duration,
            card=json_value(card),
            index=index,
            hand_index=hand_index,
        )
        if kind == "shuffle":
            self.playback.run_action(
                "attack", lambda _: None, lambda: None, duration=duration
            )

        def landed() -> None:
            self._motion = None
            done()

        self.later(duration, landed)

    def throw(self, move: Move, done: Callable[[], None]) -> None:
        def release() -> None:
            self.held_item = None
            self.motion(
                "chip", 1490, cell=move.cell, flight_duration=1240, origin="actor"
            )

            def landed() -> None:
                self._motion = None
                done()

            self.later(1490, landed)

        def marker(event: str) -> None:
            if event == "attach_object":
                self.held_item = "c4-red"
            elif event == "release_object":
                release()

        self.playback.run_action("throw_item", marker, lambda: None)

    def finale(self, _won: bool, done: Callable[[], None]) -> None:
        def eat() -> None:
            self.snack = False
            self.held_item = "mm-donut"

            def complete() -> None:
                self.held_item = None
                done()

            self.playback.run_action("eat", lambda _: None, complete)

        def opened() -> None:
            self.snack = True
            self.later(500, eat)

        self.later(1560, opened)

    def snapshot(self) -> dict[str, Any]:
        motion = None
        if self._motion is not None:
            motion = {
                **self._motion,
                "fraction": min(
                    1.0,
                    (self.playback.now - self._started)
                    * 1000
                    / self._motion["duration"],
                ),
            }
        return dict(motion=motion, snack=self.snack)

    def close(self) -> None:
        self._closed = True
        for token in self._timers:
            self.playback.cancel_timer(token)
        self._timers.clear()
        self._motion = None
        self.held_item = None
        self.playback.cancel_action()
