"""Finite browser/native room transport. No Python evaluation command exists."""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass, is_dataclass
from enum import Enum
from typing import Any

PROTOCOL_VERSION = 9


@dataclass(frozen=True, slots=True)
class GameRulesRead:
    """Player choices only. Private daily form never crosses this boundary."""

    mastermind_duplicates: bool
    mastermind_attempts: int
    quiz_questions: int


ROOM_COMMANDS = frozenset({
    "debug_inspect",
    "debug_execute",
    "snapshot",
    "tick",
    "suspend",
    "resume",
    "care",
    "call",
    "place",
    "move",
    "object_drag_start",
    "object_drag_move",
    "object_drag_drop",
    "object_drag_cancel",
    "offer",
    "speech_next",
    "speech_ack",
    "game_open",
    "game_settings",
    "game_camera_ready",
    "game_action",
    "game_close",
    "wish_pin",
    "wish_dismiss",
    "settings",
    "social",
    "horoscope",
    "forecast",
    "contact",
    "camera_attention",
    "camera_observation",
    "avatar_ready",
    "orientation_ready",
    "speech_mode",
    "speech_playback",
})


def json_value(value: Any) -> Any:
    """Only detached public values cross the bridge; no live owners or paths."""
    if isinstance(value, Enum):
        return value.value
    if is_dataclass(value) and not isinstance(value, type):
        return json_value(asdict(value))
    if isinstance(value, dict):
        return {str(key): json_value(item) for key, item in value.items()}
    if isinstance(value, (tuple, list, set, frozenset)):
        return [json_value(item) for item in value]
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    raise TypeError("Unsupported room transport value")
