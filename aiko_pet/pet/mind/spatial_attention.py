"""Pure spatial focus priorities, independent of geometry and presentation."""

from dataclasses import dataclass
from typing import Literal

FocusSource = Literal["user", "object", "offer", "activity", "survey"]
FocusReason = Literal[
    "protected_action",
    "active_interaction",
    "urgent_need",
    "explicit_offer",
    "unknown_object",
    "user_contact",
    "ordinary_goal",
    "survey",
    "falling_object",
]


@dataclass(frozen=True, slots=True)
class AttentionTarget:
    key: str
    source: FocusSource
    x: float
    y: float
    z: float


@dataclass(frozen=True, slots=True)
class AttentionChoice:
    target: AttentionTarget | None = None
    reason: FocusReason = "survey"
    priority: int = 0
    hold_route: bool = False
    can_turn: bool = False


@dataclass(frozen=True, slots=True)
class SpatialAttentionInput:
    unavailable: bool = False
    protected: bool = False
    interacting: bool = False
    urgent: bool = False
    contact_holds: bool = False
    can_turn: bool = False
    activity: AttentionTarget | None = None
    offer: AttentionTarget | None = None
    unknown: AttentionTarget | None = None
    user: AttentionTarget | None = None
    ordinary: AttentionTarget | None = None
    survey: AttentionTarget | None = None


class SpatialAttentionPolicy:
    """Choose focus; never start an action or acquire knowledge through a target."""

    @staticmethod
    def choose(facts: SpatialAttentionInput) -> AttentionChoice:
        if facts.unavailable:
            return AttentionChoice()
        if facts.protected:
            return AttentionChoice(facts.activity, "protected_action", 70)
        if facts.interacting:
            return AttentionChoice(
                facts.activity or facts.user,
                "active_interaction",
                60,
                facts.contact_holds and facts.activity is None,
                facts.can_turn,
            )
        if facts.urgent:
            return AttentionChoice(
                facts.activity or facts.ordinary,
                "urgent_need",
                50,
                can_turn=facts.can_turn,
            )
        if facts.offer is not None:
            return AttentionChoice(facts.offer, "explicit_offer", 40)
        if facts.unknown is not None:
            return AttentionChoice(
                facts.unknown,
                "unknown_object",
                30,
                can_turn=facts.can_turn,
            )
        if facts.user is not None:
            return AttentionChoice(
                facts.user,
                "user_contact",
                20,
                facts.contact_holds,
                facts.can_turn,
            )
        return AttentionChoice(
            facts.ordinary or facts.survey,
            "ordinary_goal" if facts.ordinary else "survey",
            10,
            facts.contact_holds,
            facts.can_turn,
        )
