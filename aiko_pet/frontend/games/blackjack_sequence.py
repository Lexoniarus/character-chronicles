"""One game owner; cancellable landing-based casino choreography."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import replace
from uuid import uuid4

from ...games.blackjack import Blackjack, Phase, Table, hand_total
from ...games.contracts import GameId, GameRoundEvent, SessionSummary
from ...games.playing_cards import Card
from ..view_models.game_models import HandView
from .blackjack_commentary import BlackjackCommentary
from .pacing import GAME_PACING
from .rock_paper_scissors_dialogue import GameDialogue

Motion = Callable[[str, Card | None, int, Callable[[], None]], None]


class BlackjackSequence:
    RESULT_PAUSE_MS = GAME_PACING.next_hand_ms

    def __init__(
        self,
        *,
        schedule: Callable[[int, Callable[[], None]], str],
        cancel: Callable[[str], None],
        present: Callable[[Table, SessionSummary], None],
        hand: Callable[[HandView, bool], None],
        say: Callable[[str, int], None],
        animate: Callable[[str], None],
        dialogue: Callable[[str], str] | None = None,
        round_event: Callable[[GameRoundEvent], None] = lambda _: None,
        express_event: Callable[[str], None] = lambda _: None,
        game: Blackjack | None = None,
        motion: Motion | None = None,
        emote: Callable[[str, int], None] = lambda _name, _ms: None,
        silence: Callable[[], None] = lambda: None,
        manual_next: bool = False,
        narrate: Callable[[str, Callable[[], None]], None] | None = None,
    ) -> None:
        self.game = game if game is not None else Blackjack()
        self._schedule, self._cancel = schedule, cancel
        self._present, self._hand = present, hand
        self._dialogue = dialogue or GameDialogue().choose
        self._round_event = round_event
        self._motion = motion
        self._manual_next, self._phase_speech = manual_next, narrate
        self.motion_hand = 0
        self._player_counts = [0]
        self._visible_active = 0
        self._reported = False
        self._session_id = uuid4().hex
        self._closed = self._started = False
        self._generation = 0
        self.pending_timer: str | None = None
        self._next: Callable[[], None] | None = None
        self.busy = True
        self._player_count = self._dealer_count = 0
        self._dealer_revealed = False
        self._comments = BlackjackCommentary(
            schedule=schedule,
            cancel=cancel,
            say=say,
            emote=emote,
            express=express_event,
            silence=silence,
        )

    def _later(self, ms: int, action: Callable[[], None]) -> None:
        generation = self._generation
        token = ""

        def run() -> None:
            if (
                self._closed
                or generation != self._generation
                or self.pending_timer != token
            ):
                return
            self.pending_timer = None
            self._next = None
            action()

        self._next = run
        token = self._schedule(ms, run)
        self.pending_timer = token

    def advance(self) -> None:
        """Advance the pending logical cue, useful for controlled adapters."""
        if self._manual_next:
            if not self.busy and self._reported:
                self.busy = True
                self._publish()
                self._move("gather", None, 0, self._restart)
            return
        if self.pending_timer is not None and self._next is not None:
            self._cancel(self.pending_timer)
            self._next()

    @property
    def dealer_revealed(self) -> bool:
        """Whether presentation adapters may expose the original hole-card face."""
        return self._dealer_revealed

    def _move(
        self,
        kind: str,
        card: Card | None,
        index: int,
        done: Callable[[], None],
    ) -> None:
        generation = self._generation

        def landed() -> None:
            if not self._closed and generation == self._generation:
                done()

        if self._motion is not None:
            self._motion(kind, card, index, landed)
        else:
            duration = (
                GAME_PACING.card_flight_ms
                if kind in ("player", "dealer")
                else GAME_PACING.card_gather_ms
                if kind == "gather"
                else GAME_PACING.card_shuffle_ms
            )
            self._later(duration, landed)

    def _narrate(self, event: str) -> None:
        self._comments.cue(event, self._dialogue(event))

    def _speak_then(self, event: str, done: Callable[[], None]) -> None:
        if self._phase_speech is None:
            done()
            return
        generation = self._generation
        consumed = False

        def complete() -> None:
            nonlocal consumed
            if not consumed and not self._closed and generation == self._generation:
                consumed = True
                done()

        self._phase_speech(event, complete)

    def greet(self, *, welcome: bool = True) -> None:
        if self._closed or self._started:
            return
        self._started = True
        self._begin(welcome=welcome)

    def _begin(self, *, welcome: bool = False) -> None:
        self._comments.clear_pending()
        self.busy = True
        self._player_count = self._dealer_count = 0
        self._player_counts = [0]
        self._visible_active = 0
        self._reported = False
        self._dealer_revealed = False
        self._round_event(
            GameRoundEvent(
                GameId.BLACKJACK,
                self._session_id,
                self.game.score.games + 1,
            )
        )
        self._publish()
        if welcome:
            self._narrate("game_bj_welcome")
        self._shuffle()

    def _shuffle(self) -> None:
        self._move("shuffle", None, 0, lambda: self._deal(0))

    def _publish(self, flip: bool = False) -> None:
        source = self.game.table
        dealer = source.dealer[: self._dealer_count]
        if not self._dealer_revealed:
            dealer = tuple(card if i == 0 else None for i, card in enumerate(dealer))
        hands = tuple(
            replace(
                hand,
                cards=hand.cards[: self._player_counts[i]],
                total=hand_total(hand.cards[: self._player_counts[i]]),
                busted=hand_total(hand.cards[: self._player_counts[i]]) > 21,
                done=hand.done and self._player_counts[i] == len(hand.cards),
            )
            for i, hand in enumerate(source.hands)
        )
        player = hands[self._visible_active].cards
        table = replace(
            source,
            phase=(Phase.DEALER if self._dealer_revealed else Phase.PLAYER)
            if source.phase is Phase.RESULT and not self._reported
            else source.phase,
            player=player,
            dealer=dealer,
            player_total=hand_total(player),
            hands=hands,
            active_hand=self._visible_active,
            can_split=source.can_split and not self.busy,
            dealer_total=hand_total(tuple(c for c in dealer if c))
            if self._dealer_revealed
            else None,
        )
        self._hand(HandView(dealer), flip)
        self._present(table, self.game.score)

    def _deal(self, position: int) -> None:
        if position == 4:
            self._continue()
            return
        kind = "player" if position % 2 == 0 else "dealer"
        index = position // 2
        card = (self.game.table.player if kind == "player" else self.game.table.dealer)[
            index
        ]

        def landed() -> None:
            if kind == "player":
                self._player_count += 1
                self._player_counts[0] += 1
            else:
                self._dealer_count += 1
            self._publish()
            self._deal(position + 1)

        self._move(kind, card, index, landed)

    def hit(self) -> None:
        if self._closed or self.busy or self.game.table.phase is not Phase.PLAYER:
            return
        self._comments.interrupt()
        self.busy = True
        previous = self.game.table.active_hand
        self.game.hit()
        self._publish()

        def landed() -> None:
            self._player_counts[previous] += 1
            self._publish()
            hand = self.game.table.hands[previous]
            event = (
                "game_bj_player_bust"
                if hand.busted
                else "game_bj_player_21"
                if hand.total == 21
                else "game_bj_hit"
            )
            self._speak_then(event, lambda: self._continue(previous=previous))

        self.motion_hand = previous
        self._move(
            "player",
            self.game.table.hands[previous].cards[-1],
            self._player_counts[previous],
            landed,
        )

    def split(self) -> None:
        if self._closed or self.busy or not self.game.can_split:
            return
        self._comments.interrupt()
        self.busy = True
        self.game.split()
        self._player_counts = [1, 1]
        self._visible_active = 0
        self._publish()

        def deal(hand: int) -> None:
            if hand == 2:
                self._continue(previous=0)
                return
            self.motion_hand = hand

            def landed() -> None:
                self._player_counts[hand] = 2
                self._publish()
                deal(hand + 1)

            self._move("player", self.game.table.hands[hand].cards[1], 1, landed)

        self._speak_then("game_bj_split", lambda: deal(0))

    def stand(self) -> None:
        if self._closed or self.busy or self.game.table.phase is not Phase.PLAYER:
            return
        self._comments.interrupt()
        self.busy = True
        previous = self.game.table.active_hand
        self.game.stand()
        self._publish()
        if self._phase_speech is None:
            self._narrate("game_bj_stand")
            self._continue(announce=False, previous=previous)
        else:
            self._speak_then("game_bj_stand", lambda: self._continue(previous=previous))

    def _continue(self, *, announce: bool = True, previous: int | None = None) -> None:
        def ready() -> None:
            self._visible_active = self.game.table.active_hand
            self.busy = False
            self._publish()

        if self.game.table.phase is Phase.PLAYER:
            if previous is not None and previous != self.game.table.active_hand:
                self._speak_then("game_bj_second_hand", ready)
            elif previous is None:
                self._speak_then("game_bj_player_ready", ready)
            else:
                ready()
        else:
            self.busy = True
            self._publish()
            if self._phase_speech is not None:
                self._speak_then("game_bj_reveal", self._reveal)
                return
            if announce:
                self._narrate("game_bj_reveal")
            self._reveal()

    def _reveal(self) -> None:
        self.game.reveal_dealer()
        self._dealer_revealed = True
        self._publish(flip=True)
        self._later(GAME_PACING.bank_reveal_ms, self._bank)

    def _bank(self) -> None:
        if self.game.table.phase is Phase.DEALER:
            before = len(self.game.table.dealer)
            self.game.dealer_step()
            if len(self.game.table.dealer) > before:

                def landed() -> None:
                    self._dealer_count += 1
                    self._publish()
                    self._speak_then(
                        "game_bj_dealer_draw",
                        lambda: self._later(
                            GAME_PACING.bank_pause_ms,
                            self._bank,
                        ),
                    )

                self._move("dealer", self.game.table.dealer[-1], before, landed)
                return
        if self.game.table.phase is Phase.RESULT:
            if self._reported:
                return
            self._reported = True
            self.game.settle()
            self._publish()
            result = self.game.table.result
            assert result is not None
            self._round_event(
                GameRoundEvent(
                    GameId.BLACKJACK,
                    self._session_id,
                    self.game.score.games,
                    result,
                    self.game.result_details,
                )
            )
            if self._closed:
                return
            event = "game_bj_" + result
            if self._manual_next:

                def ready() -> None:
                    self.busy = False
                    self._publish()

                if (self.game.table.dealer_total or 0) > 21:
                    self._speak_then(
                        "game_bj_dealer_bust",
                        lambda: self._speak_then(
                            event,
                            ready,
                        ),
                    )
                else:
                    self._speak_then(event, ready)
                return
            text, aside = self._dialogue(event), self._dialogue("game_bj_aside")
            self._comments.result(event, text, aside)
            # The table has its own result interval; commentary never extends it.
            self._later(
                self.RESULT_PAUSE_MS,
                lambda: self._move(
                    "gather",
                    None,
                    0,
                    self._restart,
                ),
            )
        else:
            self._later(GAME_PACING.bank_pause_ms, self._bank)

    def _restart(self) -> None:
        self.game.next_round()
        self._begin()

    def wait_comment(self) -> None:
        if not self._closed and not self.busy and not self._comments.active:
            self._narrate("game_bj_wait")

    def close(self) -> SessionSummary:
        if not self._closed:
            self._closed = True
            self._generation += 1
            self._comments.interrupt()
            if self.pending_timer is not None:
                self._cancel(self.pending_timer)
                self.pending_timer = None
            self._hand(HandView(), False)
            self.game.cancel()
        return self.game.score
