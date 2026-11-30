"""Drive the existing reaction/animation contracts without Tk or browser APIs."""

from __future__ import annotations

from collections import deque
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from functools import partial

from ..application.scene_contracts import (
    SceneActionRead,
    SceneActionSubjectRead,
    SceneFaceRead,
)
from ..pet.action_events import ActionEvent, ActionTimeline
from ..pet.animation.expression import EXPRESSION_CLIPS, Expression
from ..pet.interaction_events import SocialCompletion
from ..pet.mind.catalog import Reaction
from .playback import PlaybackOutcome, ReactionPlayer
from .room_communication import COMMUNICATION_ACTIONS, communication_reaction


@dataclass(frozen=True, slots=True)
class SpeechSnapshot:
    text: str
    emote: str
    id: int
    active: bool
    story: bool
    accent: str = ""
    external: bool = False


@dataclass(frozen=True, slots=True)
class _Comment:
    text: str
    milliseconds: int


class RoomPlayback:
    """One serial timer queue; unread/unshown dialogue cannot earn completion."""

    def __init__(
        self,
        actions: Mapping[str, ActionTimeline],
        *,
        social_completed: Callable[[SocialCompletion], None],
        mark_spoken: Callable[[], None],
        text_presented: Callable[[str], None] = lambda _event: None,
        wish_presented: Callable[[int], None] = lambda _wish: None,
    ) -> None:
        self._actions = actions
        self._timers: dict[str, tuple[float, Callable[[], None]]] = {}
        self._speech_timers: dict[str, tuple[float, Callable[[], None]]] = {}
        self._sequence = 0
        self._now = 0.0
        self._speech_now = 0.0
        self._text = self._emote = ""
        self._text_id = 0
        self._unshown = False
        self._require_text_ack = True
        self._external_speech = False
        self._external_text = False
        self._comments: deque[_Comment] = deque(maxlen=3)
        self._comment_id: int | None = None
        self._comment_duration = 0
        self._comment_timer: str | None = None
        self._pending_event: str | None = None
        self._pending_wish: int | None = None
        self._text_presented, self._wish_presented = text_presented, wish_presented
        self.activity = "idle"
        self.expression: Expression | None = None
        self._expression_id = 0
        self._expression_started = 0.0
        self._expression_duration: float | None = None
        self._emote_id = 0
        self._accent = ""
        self._accent_id = 0
        self.can_express: Callable[[], bool] = lambda: False
        self.action_id = 0
        self._action_timers: list[str] = []
        self._action_started = 0.0
        self._action_duration: float | None = None
        self.action_subject: SceneActionSubjectRead | None = None
        self.receive: Callable[[ActionEvent], None] = lambda _event: None
        self.player = ReactionPlayer(
            schedule=self.schedule_speech,
            cancel_timer=self.cancel_timer,
            display_emote=self._display_emote,
            display_text=self._display_text,
            start_action=self.start_action,
            mark_spoken=mark_spoken,
            is_closed=lambda: False,
            hide_speech=self._hide,
            social_completed=social_completed,
            on_text=lambda event: setattr(self, "_pending_event", event),
            on_wish_text=lambda wish: setattr(self, "_pending_wish", wish),
            express=self.express,
        )

    def schedule(self, milliseconds: int, callback: Callable[[], None]) -> str:
        self._sequence += 1
        token = str(self._sequence)
        self._timers[token] = self._now + milliseconds / 1000, callback
        return token

    def cancel_timer(self, token: str) -> None:
        self._timers.pop(token, None)
        self._speech_timers.pop(token, None)

    def schedule_speech(self, milliseconds: int, callback: Callable[[], None]) -> str:
        self._sequence += 1
        token = str(self._sequence)
        self._speech_timers[token] = self._speech_now + milliseconds / 1000, callback
        return token

    def advance(self, seconds: float) -> None:
        end = self._now + max(0, seconds)
        for _ in range(512):
            due = [
                (token, value)
                for token, value in self._timers.items()
                if value[0] <= end
            ]
            if not due:
                break
            token, (deadline, callback) = min(due, key=lambda item: item[1][0])
            self._timers.pop(token, None)
            self._now = deadline
            callback()
        self._now = end
        # A hidden text must not earn completion, but it must not freeze a
        # physical one-shot pose, object markers or game effects either.
        if self._unshown or self._external_text:
            return
        speech_end = self._speech_now + max(0, seconds)
        for _ in range(512):
            due = [
                (token, value)
                for token, value in self._speech_timers.items()
                if value[0] <= speech_end
            ]
            if not due:
                break
            token, (deadline, callback) = min(due, key=lambda item: item[1][0])
            self._speech_timers.pop(token, None)
            self._speech_now = deadline
            callback()
            if self._unshown:
                return
        self._speech_now = speech_end

    def _display_text(self, text: str, _milliseconds: int) -> None:
        self._emote_id += 1
        self._text, self._emote = text, ""
        self._text_id += 1
        self._external_text = self._external_speech
        self._unshown = self._require_text_ack

    def _display_emote(self, emote: str, milliseconds: int) -> None:
        if not self._external_text:
            self._text_id += 1
            self._unshown = False
            self._text = ""
        self._emote = emote
        self._emote_id += 1
        current = self._emote_id

        def clear() -> None:
            if current == self._emote_id:
                self._emote = ""

        self.schedule(milliseconds, clear)

    def express(self, value: Expression | None) -> None:
        value = value if self.can_express() else None
        if value is None and self.expression is None:
            return
        self._expression_id += 1
        self.expression = value
        self._expression_started = self._now
        self._expression_duration = None
        if self.expression is None:
            return
        current = self._expression_id
        duration = self._actions[EXPRESSION_CLIPS[self.expression]].duration_ms
        self._expression_duration = duration / 1000

        def clear() -> None:
            if current == self._expression_id:
                self.express(None)

        self.schedule(duration, clear)

    def face_snapshot(self) -> SceneFaceRead:
        return SceneFaceRead(
            self._expression_id,
            self.expression.value if self.expression is not None else None,
            1.0 if self.expression is not None else 0.0,
            max(0.0, self._now - self._expression_started)
            if self.expression is not None
            else 0.0,
            self._expression_duration,
        )

    def _hide(self) -> None:
        if self._comment_timer is not None:
            self.cancel_timer(self._comment_timer)
        self._comment_timer = None
        self._comment_id = None
        self._comments.clear()
        self._external_text = False
        self._text = self._emote = ""
        self._unshown = False
        self._pending_event = None
        self._pending_wish = None

    def inspection_hint(self) -> None:
        """A short concurrent accent never replaces readable dialogue."""
        self._accent_id += 1
        current = self._accent_id
        self._accent = "🔎"

        def clear() -> None:
            if current == self._accent_id:
                self._accent = ""

        self.schedule(650, clear)

    def supports_action(self, name: str) -> bool:
        return name in self._actions

    def acknowledge(self, text_id: int) -> None:
        if text_id == self._text_id:
            self._unshown = False
            if self._pending_event is not None:
                self._text_presented(self._pending_event)
                self._pending_event = None
            if self._pending_wish is not None:
                self._wish_presented(self._pending_wish)
                self._pending_wish = None

    def next_text(self) -> None:
        if not self._unshown:
            self.player.advance_story()

    def advance_story(self) -> bool:
        return False if self._unshown else self.player.advance_story()

    def comment(self, text: str, milliseconds: int) -> None:
        """Audio owns spoken commentary lifetime; gameplay keeps its own clock."""
        if not text.strip():
            return
        comment = _Comment(text, milliseconds)
        if self._external_text and self._comment_id == self._text_id:
            # Only waiting optional comments may expire from this bounded queue.
            # Never cut the utterance currently being heard.
            self._comments.append(comment)
            return
        self._comments.clear()
        self._start_comment(comment)

    def _start_comment(self, comment: _Comment) -> None:
        if self._comment_timer is not None:
            self.cancel_timer(self._comment_timer)
        self._comment_timer = None
        self._pending_event = None
        self._pending_wish = None
        self._display_text(comment.text, comment.milliseconds)
        self._comment_id = self._text_id
        self._comment_duration = comment.milliseconds
        # Optional game commentary must not freeze movement, dealing, drops or
        # input while Aiko is outside the independently controlled camera.
        self._unshown = False
        if not self._external_text:
            self._expire_comment()

    def _expire_comment(self) -> None:
        current = self._comment_id
        self._comment_timer = self.schedule(
            self._comment_duration,
            lambda: self._finish_comment() if self._text_id == current else None,
        )

    def _finish_comment(self) -> None:
        self._comment_timer = None
        self._external_text = False
        self._comment_id = None
        if self._comments:
            self._start_comment(self._comments.popleft())
        else:
            self._hide()

    def emote(self, name: str, milliseconds: int) -> None:
        self._display_emote(name, milliseconds)

    def silence(self) -> None:
        self._hide()

    def snapshot(self) -> SpeechSnapshot:
        return SpeechSnapshot(
            self._text,
            self._emote,
            self._text_id,
            self.player.active,
            self.player.story_active,
            self._accent,
            self._external_text,
        )

    def set_external_speech(self, enabled: bool) -> None:
        self._external_speech = enabled
        if enabled and self._text:
            self._external_text = True
            if self._comment_timer is not None:
                self.cancel_timer(self._comment_timer)
                self._comment_timer = None
        elif not enabled:
            self._external_text = False
            if self._comment_id == self._text_id and self._comment_timer is None:
                self._expire_comment()

    @property
    def external_speech(self) -> bool:
        return self._external_speech

    def speech_event(self, identity: int, phase: str) -> None:
        if identity != self._text_id:
            return
        if phase == "cancelled":
            if self._comment_id == identity:
                # Optional commentary has no authority over a game or its reaction.
                self._hide()
            elif self._require_text_ack:
                self.player.cancel()
            else:
                self.player.dismiss()
            return
        if not self._external_text:
            return
        if phase == "started":
            self.acknowledge(identity)
        if phase == "ended":
            self._external_text = False
            if self._comment_id == identity:
                self._finish_comment()
            else:
                self.player.finish_text()
        elif phase == "failed":
            self._external_text = False
            if self._comment_id == identity:
                self._expire_comment()

    def speak(
        self,
        reaction: Reaction | None,
        *,
        completed: Callable[[PlaybackOutcome], None] | None = None,
        subject: str | None = None,
        progress: Callable[[int], bool] | None = None,
        animate: bool = True,
        require_presentation: bool = True,
    ) -> None:
        reaction = communication_reaction(reaction)
        if reaction is not None and self.activity in COMMUNICATION_ACTIONS:
            self.cancel_action()
        self._require_text_ack = require_presentation
        self.player.play(
            reaction,
            on_complete=completed,
            subject=subject,
            on_progress=progress,
            animate=animate,
        )

    def cancel_action(self) -> None:
        self.action_id += 1
        self._accent_id += 1
        self._accent = ""
        for token in self._action_timers:
            self.cancel_timer(token)
        self._action_timers.clear()
        self.activity = "idle"
        self._action_started = self._now
        self._action_duration = None
        self.action_subject = None

    def action_snapshot(self, name: str | None = None) -> SceneActionRead:
        elapsed = max(0, self._now - self._action_started)
        return SceneActionRead(
            self.action_id,
            name or self.activity,
            min(elapsed, self._action_duration) if self._action_duration else elapsed,
            self._action_duration,
            subject=self.action_subject,
        )

    @property
    def now(self) -> float:
        return self._now

    @property
    def rest_cycle(self) -> float:
        return self._actions["rest-neutral"].duration_ms / 1000

    def run_action(
        self,
        name: str,
        marker: Callable[[str], None],
        done: Callable[[], None],
        *,
        duration: int | None = None,
    ) -> int:
        self.cancel_action()
        self.activity = name
        timeline = self._actions[name]
        total = timeline.duration_ms if duration is None else duration
        if total <= 0:
            raise ValueError("Invalid action duration")
        self._action_started = self._now
        self._action_duration = total / 1000
        action_id = self.action_id

        def emit(
            events: tuple[str, ...], finished: bool = False, occurrence: int = 0
        ) -> None:
            if self.action_id != action_id:
                return
            self.receive(ActionEvent(action_id, name, events, finished, occurrence))
            if self.action_id != action_id:
                return
            for event in events:
                marker(event)
            if finished and self.action_id == action_id:
                done()

        for occurrence, moment in enumerate(timeline.moments):
            self._action_timers.append(
                self.schedule(
                    round(moment.at_ms * total / timeline.duration_ms),
                    partial(emit, moment.events, False, occurrence),
                )
            )
        self._action_timers.append(
            self.schedule(total, partial(emit, (), True, len(timeline.moments)))
        )
        return action_id

    def start_action(self, name: str, _duration: float) -> None:
        self.run_action(name, lambda _: None, self.cancel_action)

    def play_action(self, name: str) -> int:
        return self.run_action(name, lambda _: None, lambda: None)

    def suspend(self) -> None:
        self.player.cancel()
        self.cancel_action()
        self._timers.clear()
        self._speech_timers.clear()
        self._hide()
