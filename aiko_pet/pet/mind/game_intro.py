"""Select a Room intro event from existing, bounded personal game evidence."""

from typing import TYPE_CHECKING

from ...games.contracts import GameId
from ..care_evidence import CareActivity
from ..wishes import WishTargetKind

if TYPE_CHECKING:
    from ..state import PetState

GAME_INTRO_OUTCOMES = {
    game: ("neutral", "completed") if game is GameId.QUIZ
    else ("neutral", "win", "loss", "draw")
    for game in GameId
}
GAME_INTRO_EVENTS = frozenset(
    f"room_game_intro_{game.value}_{outcome}_{tone}"
    for game, outcomes in GAME_INTRO_OUTCOMES.items()
    for outcome in outcomes
    for tone in ("ready", "quiet")
)


def game_intro_event(state: "PetState", game: GameId) -> str:
    """Outcomes are already recorded from Aiko's perspective, not the player's."""
    evidence = state.moodlets.care_evidence
    events = [
        e for e in evidence.experiences
        if e.activity is CareActivity.PLAY and e.target_kind is WishTargetKind.GAME
        and e.target_id == game.value
        and e.outcome.value in GAME_INTRO_OUTCOMES[game]
    ] if evidence else []
    outcome = max(enumerate(events), key=lambda row: (row[1].occurred_at, row[0]))[
        1
    ].outcome.value if events else "neutral"
    tone = "quiet" if state.energy < 30 or state.mood < 40 else "ready"
    return f"room_game_intro_{game.value}_{outcome}_{tone}"
