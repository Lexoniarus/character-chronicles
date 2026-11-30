"""Own game preferences and private form; Pet remains the needs/emotion owner."""

import hashlib
import secrets
from collections.abc import Callable
from dataclasses import replace

from ..games.contracts import GameId
from ..games.form import RoundProfile
from ..games.preferences import GameFormDay, GameMemory, GamePreferences
from ..pet.balance import BALANCE
from ..pet.moodlet_types import MoodletId
from ..pet.state import PetState

_POSITIVE = {MoodletId.PRIDE, MoodletId.RELIEF, MoodletId.SECURE, MoodletId.OPTIMISTIC}
_NEGATIVE = {
    MoodletId.DISRUPTED,
    MoodletId.CROWDED,
    MoodletId.EXHAUSTION_IRRITATED,
    MoodletId.UNCERTAIN,
}


def _b(key: str) -> float:
    return BALANCE.number("game_form", key)


def _bound(value: float, lower: float = 0.15, upper: float = 0.85) -> float:
    return max(lower, min(upper, value))


def profile_for(quality: float, seed: int) -> RoundProfile:
    """One place translates form to rule-neutral opponent/content parameters."""
    q = _bound(quality)
    return RoundProfile(
        q,
        seed,
        _b("lapse_base") + _b("lapse_weight") * (1 - q),
        min(4, 1 + int(q * 4)),
        (
            _b("secret_simple_weight") * (1 - q),
            _b("secret_other_weight"),
            _b("secret_mixed_base") + _b("secret_mixed_weight") * q,
        ),
        (
            _b("quiz_easy_base") - _b("quiz_easy_weight") * q,
            _b("quiz_medium_base") + _b("quiz_medium_weight") * q,
            _b("quiz_tricky_base") + _b("quiz_tricky_weight") * q,
        ),
    )


def _draw(seed: str, purpose: str) -> float:
    digest = hashlib.sha256(f"{seed}:{purpose}".encode()).digest()
    return int.from_bytes(digest[:8], "big") / (2**64 - 1)


class GameContext:
    def __init__(self, memory: GameMemory, persist: Callable[[], object]) -> None:
        self.memory = memory
        self._persist = persist

    def _commit(self, memory: GameMemory) -> None:
        previous, self.memory = self.memory, memory
        try:
            self._persist()
        except Exception:
            self.memory = previous
            raise

    def configure(self, preferences: GamePreferences) -> None:
        self._commit(replace(self.memory, preferences=preferences))

    def reserve(self, game_id: GameId, state: PetState, day: str) -> RoundProfile:
        previous = next((d for d in self.memory.days if d.game_id is game_id), None)
        if previous is None or day > previous.day:
            seed, counter, stamp, last = secrets.token_hex(16), 0, day, None
        else:
            seed, counter, stamp, last = (
                previous.seed,
                previous.counter,
                previous.day,
                previous.last_form,
            )
        modifier = sum(
            episode.level * (1 if episode.definition_id in _POSITIVE else -1)
            for episode in state.moodlets.active
            if episode.definition_id in _POSITIVE | _NEGATIVE
        ) * _b("moodlet_weight")
        target = _bound(
            _b("baseline")
            + (2 * _draw(seed, "day") - 1) * _b("daily_spread")
            + _b("energy_weight") * (state.energy - 50) / 50
            + _b("mood_weight") * (state.mood - 50) / 50
            + _bound(modifier, -_b("negative_cap"), _b("positive_cap"))
        )
        base = (
            target
            if last is None
            else _bound(
                target, last - _b("smoothing_step"), last + _b("smoothing_step")
            )
        )
        quality = _bound(
            base + (2 * _draw(seed, f"round:{counter}") - 1) * _b("round_spread")
        )
        updated = GameFormDay(game_id, stamp, seed, counter + 1, base)
        self._commit(
            replace(
                self.memory,
                days=(
                    *(d for d in self.memory.days if d.game_id is not game_id),
                    updated,
                ),
            )
        )
        profile_seed = int.from_bytes(
            hashlib.sha256(f"{seed}:profile:{counter}".encode()).digest()[:8], "big"
        )
        return profile_for(quality, profile_seed)
