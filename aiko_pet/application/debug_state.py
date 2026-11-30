"""Validated setup changes selected checkpoint values, never earned effects."""

from dataclasses import replace
from typing import Any

from ..pet.moodlet_debug import force_moodlet
from ..pet.moodlet_types import MoodletId
from ..pet.state_values import PetValues
from .debug_commands import NEEDS, DebugOperation


def setup_values(
    values: PetValues,
    operation: DebugOperation,
    *,
    receipt: str,
) -> PetValues:
    action = operation.action
    if action == "needs.fill":
        changes: dict[str, Any] = dict.fromkeys(NEEDS, 100.0)
        return replace(values, **changes)
    if action in ("need.set", "mood.set", "friendship.set"):
        selected: dict[str, Any] = {operation.name: operation.value}
        return replace(values, **selected)
    moodlets = values.moodlets
    if action == "moodlet.set":
        moodlets = force_moodlet(
            moodlets,
            MoodletId(operation.name),
            elapsed=values.lived_seconds,
            level=operation.level,
            stage_seconds=operation.stage_seconds,
            receipt=receipt,
        )
    elif action in ("moodlet.remove", "moodlets.clear"):
        moodlets = replace(
            moodlets,
            active=tuple(
                e
                for e in moodlets.active
                if action != "moodlets.clear" and e.definition_id != operation.name
            ),
        )
    else:
        raise ValueError("Dieser Befehl verändert keine Testwerte.")
    return replace(values, moodlets=moodlets)
