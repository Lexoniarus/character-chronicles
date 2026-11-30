"""Explicit setup of an episode, without qualifying any natural experience."""

import math
from dataclasses import replace

from .balance import BALANCE
from .moodlet_catalog import MOODLET_CATALOG
from .moodlet_models import (
    CursorImpressionParameters,
    MoodletCause,
    MoodletCauseKind,
    MoodletEpisode,
    MoodletState,
)
from .moodlet_timing import initial_stage_seconds
from .moodlet_types import MoodletId
from .moodlets import MoodletDecay


def debug_stage_limit(name: MoodletId, level: int) -> float:
    definition = MOODLET_CATALOG.definitions[name]
    parameters = definition.parameters
    if isinstance(parameters, CursorImpressionParameters):
        return float(parameters.stage_seconds[level - 1])
    return float(
        max(
            definition.decay_stage_seconds,
            BALANCE.number("moodlets", "positive_stage_cap_seconds")
            if definition.uses_positive_stage_budgets
            else 0,
        )
    )


def force_moodlet(
    state: MoodletState,
    name: MoodletId,
    *,
    elapsed: float,
    level: int,
    stage_seconds: float | None,
    receipt: str,
) -> MoodletState:
    definition = MOODLET_CATALOG.definitions[name]
    if type(level) is not int or not 1 <= level <= len(definition.level_points):
        raise ValueError("Ungültige Moodlet-Stufe.")
    if stage_seconds is not None and (
        type(stage_seconds) not in (int, float)
        or not math.isfinite(stage_seconds)
        or not 1 <= stage_seconds <= debug_stage_limit(name, level)
    ):
        raise ValueError("Restzeit überschreitet das Kataloglimit dieser Stufe.")
    if state.next_instance_id >= 2**63 - 1:
        raise ValueError("Moodlet-Kennungen sind ausgeschöpft.")
    budgets = initial_stage_seconds(definition, level)
    episode = MoodletEpisode(
        state.next_instance_id,
        name,
        level,
        elapsed,
        elapsed,
        budgets[-1] if stage_seconds is None else stage_seconds,
        lower_stage_seconds=budgets[:-1]
        if definition.uses_explicit_stage_budgets
        else (),
        decay_paused=definition.decay != MoodletDecay.QUIET_TIME,
        causes=(MoodletCause(MoodletCauseKind.DEBUG, elapsed, receipt),),
    )
    replaced = {name}
    if name in (MoodletId.CURSOR_CURIOSITY, MoodletId.CURSOR_FEAR):
        replaced = {MoodletId.CURSOR_CURIOSITY, MoodletId.CURSOR_FEAR}
    return replace(
        state,
        next_instance_id=state.next_instance_id + 1,
        active=(*(e for e in state.active if e.definition_id not in replaced), episode),
    )
