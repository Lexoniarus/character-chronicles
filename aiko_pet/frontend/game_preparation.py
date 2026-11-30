"""One cancellable preparation; no game sequence exists before all gates pass."""

from collections.abc import Callable
from dataclasses import dataclass

from ..application.scene_contracts import GamePreparationRead


@dataclass(slots=True)
class _Preparation:
    id: int
    game_id: str
    phase: str = "focus"
    arrived: bool = False
    intro_done: bool = False
    focused: bool = False
    route_started: bool = False
    seated: bool = False


class GamePreparation:
    def __init__(
        self, *, start: Callable[[str], None], stop: Callable[[], None],
        speak: Callable[[str, Callable[[bool], None]], None],
        require_seat: bool = False,
    ) -> None:
        self._start, self._stop, self._speak = start, stop, speak
        self._serial = 0
        self._require_seat = require_seat
        self._current: _Preparation | None = None

    @property
    def active(self) -> bool:
        return self._current is not None

    @property
    def speaking(self) -> bool:
        return self._current is not None and self._current.phase == "intro"

    def matches(self, identity: int) -> bool:
        return self._current is not None and self._current.id == identity

    def begin(self, game_id: str) -> int:
        if self._current and self._current.game_id == game_id:
            return self._current.id
        self.cancel()
        self._serial += 1
        self._current = _Preparation(self._serial, game_id)
        return self._serial

    def cancel(self) -> None:
        if self._current is not None:
            self._current = None  # Invalidate callbacks before stopping their owners.
            self._stop()

    def focus_ready(self, identity: int) -> None:
        current = self._current
        if current is None or current.id != identity or current.phase != "focus":
            return
        current.focused = True
        self._begin_intro()

    def route_started(self, identity: int) -> None:
        if self.matches(identity):
            assert self._current is not None
            self._current.route_started = True
            self._begin_intro()

    def _begin_intro(self) -> None:
        current = self._current
        if (current and current.phase == "focus" and current.focused
                and current.route_started):
            current.phase = "intro"
            identity = current.id
            self._speak(current.game_id, lambda ok: self._intro_finished(identity, ok))

    def arrived(self, identity: int, success: bool) -> None:
        if not self.matches(identity):
            return
        if not success:
            self.cancel()
            return
        assert self._current is not None
        self._current.arrived = True
        self._ready()

    def _intro_finished(self, identity: int, success: bool) -> None:
        if not self.matches(identity):
            return
        if not success:
            self.cancel()
            return
        assert self._current is not None
        self._current.intro_done = True
        self._current.phase = "walking"
        self._ready()

    def seated(self, identity: int, success: bool) -> None:
        if not self.matches(identity):
            return
        if not success:
            self.cancel()
            return
        assert self._current is not None
        self._current.seated = True
        self._ready()

    def _ready(self) -> None:
        current = self._current
        if (current and current.arrived and current.intro_done
                and (current.seated or not self._require_seat)):
            self._current = None
            self._start(current.game_id)

    def snapshot(self) -> GamePreparationRead | None:
        current = self._current
        return GamePreparationRead(
            current.id, current.game_id,
            "seating" if current.arrived and not current.seated
            and self._require_seat and current.intro_done else current.phase,
            current.arrived, current.seated,
        ) if current else None
