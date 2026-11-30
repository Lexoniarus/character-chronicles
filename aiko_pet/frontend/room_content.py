"""Shared social admission and physical horoscope-book lifecycle in the room."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import replace
from typing import Literal

from ..application.commands import CareCommand
from ..application.horoscope_coordinator import HoroscopeCoordinator
from ..application.horoscope_models import HoroscopeDay, SkyCalculator
from ..application.room_time import RoomTimeSource
from ..application.social_content import PreparedSocialContent, SocialCategory
from ..application.social_coordinator import SocialContentCoordinator
from ..application.social_fetch import SocialContentWorker
from ..pet.horoscope import HoroscopeCatalogue, HoroscopeEntry
from ..pet.mind.catalog import Reaction
from ..pet.needs import NeedCondition
from ..pet.routine import context_at
from ..world.contracts import ObjectState
from .book import HoroscopePlayback
from .room_content_ports import RoomContentHost
from .social import SocialConversationRuntime, SocialRuntimePorts


class RoomContent:
    def __init__(
        self,
        session: RoomContentHost,
        worker: SocialContentWorker,
        local: tuple[PreparedSocialContent, ...],
        catalogue: HoroscopeCatalogue,
        calculator: SkyCalculator,
        *,
        time_source: RoomTimeSource | None = None,
    ) -> None:
        self.time_source = time_source or RoomTimeSource()
        self.session = session
        self.book_pose: Literal[
            "carry_closed", "half_open", "open_reading"
        ] = "carry_closed"
        self.social = SocialContentCoordinator(
            worker,
            history=session.social_history,
            local_content=local,
            persist_requests=self._persist_social,
            wall_time=self.time_source.wall,
        )
        self.runtime = SocialConversationRuntime(
            self.social,
            SocialRuntimePorts(
                can_start=lambda: not session.state.sleeping
                and session.games.sequence is None,
                defer=session.room.interaction.interrupt,
                start=self._start_social,
                show_wait=session.playback.speak,
                clear_wait=session.playback.player.cancel,
                persist_admission=self._persist_social,
                show_status=lambda text: session.playback.comment(text, 6000),
            ),
        )
        self.horoscope = HoroscopeCoordinator(
            catalogue,
            calculator,
            sign=lambda: session.settings.zodiac_sign,
            reactions=self._reactions,
            credit=self._credit,
            persist=self.persist,
            history=session.horoscope_history,
            expire_at=self._expire,
            wall_time=self.time_source.wall,
        )
        self.book = HoroscopePlayback(
            self.horoscope,
            session.playback.player,
            pose=self._book_pose,
            schedule=session.playback.schedule,
            cancel_timer=session.playback.cancel_timer,
            unavailable=lambda: session.playback.comment(
                "Das Horoskop ist gerade nicht verfügbar.", 6000
            ),
        )
        interaction = session.room.interaction
        interaction.can_read = lambda book, personal: (
            not session.state.sleeping
            and session.games.sequence is None
            and self.horoscope.availability(book)
            in (("ready", "resume", "replay") if personal else ("ready", "resume"))
        )
        session.room.awareness.readable = lambda book: interaction.can_read(book, False)
        interaction.read_book = self.book.start
        interaction.cancel_reading = self.book.stop
        interaction.book_put_down = self._put_down

    def _book_pose(self, pose: str) -> None:
        if pose == "half_open":
            self.book_pose = "half_open"
        elif pose == "open_reading":
            self.book_pose = "open_reading"
        elif pose == "carry_closed":
            self.book_pose = "carry_closed"
        else:
            raise ValueError("Unknown book presentation state")

    def _put_down(self, book: str) -> None:
        self.horoscope.put_down(book)

    def _persist_social(self) -> None:
        self.persist()

    def persist(self) -> bool:
        self.session.social_history = self.social.history
        self.session.horoscope_history = self.horoscope.history
        self.session.save()
        return True

    def _start_social(self, content: PreparedSocialContent) -> bool:
        outcome = self.session.router.dispatch(
            CareCommand.from_action("talk", conversation=content),
            inputs=self.session.inputs(),
        )
        self.session.playback.speak(outcome.reaction)
        return outcome.reaction is not None

    def _reactions(
        self, entry: HoroscopeEntry
    ) -> tuple[Reaction, Reaction | None, Reaction]:
        session = self.session
        context, now = context_at(self.time_source.wall()), self.time_source.monotonic()
        dialogue = session.mind.dialogue_context(session.state, context, now)
        dialogue = replace(
            dialogue,
            horoscope_comment_key=next(
                (
                    passage.comment_key
                    for passage in entry.passages
                    if passage.comment_key
                ),
                None,
            ),
        )
        opening = session.mind.select_reaction(
            "horoscope_opening", session.state, context, now, dialogue=dialogue
        )
        closing = session.mind.select_reaction(
            "horoscope_closing", session.state, context, now, dialogue=dialogue
        )
        if opening is None or closing is None:
            raise ValueError("Missing horoscope framing")
        comment = (
            session.mind.select_reaction(
                "horoscope_comment",
                session.state,
                context,
                now,
                dialogue=dialogue,
            )
            if NeedCondition.LOW_ENERGY not in dialogue.need_conditions
            else None
        )
        return opening, comment, closing

    def _credit(self, day: HoroscopeDay) -> Callable[[], None]:
        checkpoint = self.session.state.capture_checkpoint()
        self.session.router.dispatch(
            CareCommand.from_action("talk", book_reading=day.reading),
            inputs=self.session.inputs(),
        )
        return lambda: self.session.state.restore_checkpoint(checkpoint)

    def _expire(self, book: str, deadline: float) -> Callable[[], None]:
        world = self.session.room.world
        previous = world.snapshot()
        world.set_book_expiry(book, deadline)
        return lambda: world.restore_snapshot(previous)

    def update(self) -> None:
        self.runtime.poll()
        world = self.session.room.world
        for book in self.horoscope.obsolete_books():
            item = world.get(book)
            if item.expires_at is None and item.state not in (
                ObjectState.CONSUMED,
                ObjectState.REMOVED,
            ):
                world.set_book_expiry(book, self.time_source.wall())
        for book in world.expire_books(self.time_source.wall()):
            self.book.expire(book)
        self.session.room.awareness.reconcile_books(world.snapshot())

    def select(self, category: str) -> None:
        if category == "horoscope":
            existing = next(
                (
                    item
                    for item in self.session.room.world.snapshot().objects
                    if item.definition_id == "horoscope_book"
                    and item.state not in (ObjectState.CONSUMED, ObjectState.REMOVED)
                ),
                None,
            )
            if self.horoscope.availability(
                existing.instance_id if existing else None
            ) not in ("ready", "resume", "replay"):
                raise ValueError(
                    "Bitte wähle dein Sternzeichen oder benutze das vorhandene Buch."
                )
            if existing is None:
                self.session.room.offer("horoscope_book")
            elif existing.state == ObjectState.RESTING:
                self.session.room.offer_existing(
                    existing.instance_id, existing.revision
                )
            else:
                raise ValueError(
                    "Aiko beschäftigt sich gerade mit dem vorhandenen Buch."
                )
        else:
            self.runtime.select(SocialCategory(category))

    def suspend(self) -> None:
        self.runtime.cancel()
        self.book.stop()
