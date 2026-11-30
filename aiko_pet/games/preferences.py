"""Immutable public rules and private bounded game memory; no game results."""

import math
from dataclasses import dataclass
from datetime import date

from .contracts import GameId


@dataclass(frozen=True, slots=True)
class MastermindRules:
    allow_duplicates: bool = True
    attempts: int = 12

    def __post_init__(self) -> None:
        if type(self.allow_duplicates) is not bool or type(self.attempts) is not int:
            raise ValueError("Invalid Mastermind rules")
        if self.attempts not in (8, 10, 12):
            raise ValueError("Invalid Mastermind attempt limit")


@dataclass(frozen=True, slots=True)
class GamePreferences:
    mastermind: MastermindRules = MastermindRules()
    quiz_questions: int = 10

    def __post_init__(self) -> None:
        if not isinstance(self.mastermind, MastermindRules):
            raise ValueError("Invalid Mastermind rules")
        if type(self.quiz_questions) is not int or self.quiz_questions not in (
            5,
            10,
            20,
        ):
            raise ValueError("Invalid quiz length")


@dataclass(frozen=True, slots=True)
class GameFormDay:
    game_id: GameId
    day: str
    seed: str
    counter: int
    last_form: float

    def __post_init__(self) -> None:
        if (
            not isinstance(self.game_id, GameId)
            or date.fromisoformat(self.day).isoformat() != self.day
        ):
            raise ValueError("Invalid game day")
        if len(self.seed) != 32 or any(c not in "0123456789abcdef" for c in self.seed):
            raise ValueError("Invalid game seed")
        if type(self.counter) is not int or not 0 <= self.counter < 2**63:
            raise ValueError("Invalid game draw counter")
        if not math.isfinite(self.last_form) or not 0.15 <= self.last_form <= 0.85:
            raise ValueError("Invalid game form")


@dataclass(frozen=True, slots=True)
class GameMemory:
    preferences: GamePreferences = GamePreferences()
    days: tuple[GameFormDay, ...] = ()

    def __post_init__(self) -> None:
        if not isinstance(self.preferences, GamePreferences):
            raise ValueError("Invalid game preferences")
        if any(not isinstance(d, GameFormDay) for d in self.days):
            raise ValueError("Invalid game memory")
        if len({d.game_id for d in self.days}) != len(self.days):
            raise ValueError("Duplicate game memory")
        object.__setattr__(
            self,
            "days",
            tuple(
                sorted(
                    self.days,
                    key=lambda day: day.game_id.value,
                )
            ),
        )
