"""Finite-deck Blackjack with explicit reveal and completed-hand accounting."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, replace
from enum import Enum
from random import shuffle

from .contracts import (
    BlackjackDecisionReason,
    BlackjackDetails,
    BlackjackSplitDetails,
    GameId,
    RoundOutcome,
    SessionSummary,
)
from .playing_cards import STANDARD_DECK, Card


def hand_total(cards: tuple[Card, ...]) -> int:
    total = sum(
        11 if c.rank == "A" else (10 if c.rank in ("J", "Q", "K") else int(c.rank))
        for c in cards
    )
    aces = sum(c.rank == "A" for c in cards)
    while total > 21 and aces:
        total -= 10
        aces -= 1
    return total


class Phase(str, Enum):
    PLAYER = "player"
    DEALER = "dealer"
    RESULT = "result"


@dataclass(frozen=True, slots=True)
class PlayerHand:
    cards: tuple[Card, ...]
    total: int
    done: bool
    busted: bool
    result: RoundOutcome | None = None


@dataclass(frozen=True, slots=True)
class Table:
    player: tuple[Card, ...]
    dealer: tuple[Card | None, ...]
    player_total: int
    phase: Phase
    result: RoundOutcome | None
    hands: tuple[PlayerHand, ...] = ()
    active_hand: int = 0
    can_split: bool = False
    dealer_total: int | None = None


def _card_value(card: Card) -> int:
    return (
        11
        if card.rank == "A"
        else 10
        if card.rank in ("J", "Q", "K")
        else int(card.rank)
    )


class Blackjack:
    def __init__(self, *, shuffle_deck: Callable[[list[Card]], None] = shuffle) -> None:
        self._shuffle = shuffle_deck
        self._score = SessionSummary(GameId.BLACKJACK)
        self._closed = False
        self._begin()

    @property
    def score(self) -> SessionSummary:
        return self._score

    @property
    def result_details(self) -> BlackjackDetails | BlackjackSplitDetails | None:
        return self._result_details if self._settled else None

    @property
    def table(self) -> Table:
        outcomes: tuple[RoundOutcome, ...] = ()
        if self._settled and self._outcome:
            outcomes = (
                self._result_details.hand_outcomes
                if isinstance(self._result_details, BlackjackSplitDetails)
                else (self._outcome,)
            )
        hands = tuple(
            PlayerHand(
                cards,
                hand_total(cards),
                self._done[i],
                hand_total(cards) > 21,
                outcomes[i] if outcomes else None,
            )
            for i, cards in enumerate(self._hands)
        )
        player = self._hands[self._active]
        return Table(
            player,
            self._dealer if self._revealed else (self._dealer[0], None),
            hand_total(player),
            self._phase,
            self._outcome if self._settled else None,
            hands,
            self._active,
            self.can_split,
            hand_total(self._dealer) if self._revealed else None,
        )

    @property
    def can_split(self) -> bool:
        cards = self._hands[0]
        return (
            not self._closed
            and self._phase is Phase.PLAYER
            and len(self._hands) == 1
            and len(cards) == 2
            and _card_value(cards[0]) == _card_value(cards[1])
        )

    def _begin(self) -> None:
        self._deck = list(STANDARD_DECK)
        self._shuffle(self._deck)
        if len(self._deck) != 52 or set(self._deck) != set(STANDARD_DECK):
            raise ValueError("Shuffling must preserve the deck")
        first_player, first_dealer = self._draw(), self._draw()
        self._hands: tuple[tuple[Card, ...], ...] = ((first_player, self._draw()),)
        self._dealer: tuple[Card, ...] = (first_dealer, self._draw())
        self._done: tuple[bool, ...] = (False,)
        self._active = 0
        self._revealed = self._settled = False
        self._outcome: RoundOutcome | None = None
        self._result_details: BlackjackDetails | BlackjackSplitDetails | None = None
        self._phase = Phase.PLAYER
        player_natural = hand_total(self._hands[0]) == 21
        dealer_natural = hand_total(self._dealer) == 21
        if player_natural or dealer_natural:
            reason = (
                BlackjackDecisionReason.BOTH_BLACKJACK
                if player_natural and dealer_natural
                else BlackjackDecisionReason.PLAYER_BLACKJACK
                if player_natural
                else BlackjackDecisionReason.AIKO_BLACKJACK
            )
            self._finish(
                "draw"
                if player_natural and dealer_natural
                else "win"
                if player_natural
                else "loss",
                reason,
            )

    def _draw(self) -> Card:
        return self._deck.pop()

    def split(self) -> None:
        if not self.can_split:
            raise ValueError("This hand cannot be split")
        first, second = self._hands[0]
        self._hands = ((first, self._draw()), (second, self._draw()))
        aces = first.rank == second.rank == "A"
        self._done = tuple(aces or hand_total(h) == 21 for h in self._hands)
        self._active = next((i for i, done in enumerate(self._done) if not done), 0)
        if all(self._done):
            self._phase = Phase.DEALER

    def hit(self) -> None:
        self._require(Phase.PLAYER)
        cards = (*self._hands[self._active], self._draw())
        self._hands = tuple(
            cards if i == self._active else h for i, h in enumerate(self._hands)
        )
        value = hand_total(cards)
        if len(self._hands) == 1 and value > 21:
            self._finish("loss", BlackjackDecisionReason.PLAYER_BUST)
        elif value >= 21:
            self._finish_player_hand()

    def stand(self) -> None:
        self._require(Phase.PLAYER)
        self._finish_player_hand()

    def _finish_player_hand(self) -> None:
        self._done = tuple(
            True if i == self._active else done for i, done in enumerate(self._done)
        )
        next_hand = next((i for i, done in enumerate(self._done) if not done), None)
        if next_hand is not None:
            self._active = next_hand
        elif len(self._hands) == 2 and all(hand_total(h) > 21 for h in self._hands):
            self._finish_split()
        else:
            self._phase = Phase.DEALER

    def reveal_dealer(self) -> None:
        if self._closed or self._phase is Phase.PLAYER:
            raise ValueError("Cannot reveal before the player's turn ends")
        self._revealed = True

    def dealer_step(self) -> None:
        self._require(Phase.DEALER)
        if not self._revealed:
            raise ValueError("Reveal before dealing")
        if hand_total(self._dealer) < 17:
            self._dealer += (self._draw(),)
        value = hand_total(self._dealer)
        if value >= 17:
            if len(self._hands) == 2:
                self._finish_split()
            else:
                player = hand_total(self._hands[0])
                reason = (
                    BlackjackDecisionReason.AIKO_BUST
                    if value > 21
                    else BlackjackDecisionReason.EQUAL_TOTAL
                    if player == value
                    else BlackjackDecisionReason.HIGHER_TOTAL
                )
                self._finish(
                    "win"
                    if value > 21 or player > value
                    else "loss"
                    if player < value
                    else "draw",
                    reason,
                )

    def _finish(self, outcome: RoundOutcome, reason: BlackjackDecisionReason) -> None:
        details = BlackjackDetails(
            hand_total(self._hands[0]), hand_total(self._dealer), reason
        )
        if details.player_outcome != outcome:
            raise ValueError("Blackjack decision does not match its result")
        self._outcome, self._result_details, self._phase = (
            outcome,
            details,
            Phase.RESULT,
        )

    def _finish_split(self) -> None:
        details = BlackjackSplitDetails(
            tuple(hand_total(h) for h in self._hands), hand_total(self._dealer)
        )
        self._outcome, self._result_details, self._phase = (
            details.player_outcome,
            details,
            Phase.RESULT,
        )

    def settle(self) -> None:
        self._require(Phase.RESULT)
        if not self._revealed or self._settled:
            raise ValueError("No newly revealed result")
        self._score = replace(
            self._score,
            wins=self._score.wins + (self._outcome == "win"),
            losses=self._score.losses + (self._outcome == "loss"),
            draws=self._score.draws + (self._outcome == "draw"),
        )
        self._settled = True

    def next_round(self) -> None:
        if self._closed or not self._settled:
            raise ValueError("Finish the current hand first")
        self._begin()

    def _require(self, phase: Phase) -> None:
        if self._closed or self._phase is not phase:
            raise ValueError("Action is not legal in this phase")

    def cancel(self) -> None:
        self._closed = True
