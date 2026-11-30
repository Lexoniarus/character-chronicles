"""One finite registry and parser for touch setup controls and console input."""

from __future__ import annotations

import math
import shlex
from dataclasses import dataclass
from typing import Any

from ..pet.moodlet_catalog import MOODLET_CATALOG
from ..pet.moodlet_debug import debug_stage_limit
from ..pet.moodlet_types import MoodletId
from .debug_contracts import DebugCommandRead

VALUE_LABELS = {
    "satiety": "Sättigung",
    "energy": "Energie",
    "fun": "Spaß",
    "social": "Sozialkontakt",
    "affection": "Zuneigung",
    "mood": "Grundstimmung",
    "friendship": "Freundschaft",
}
NEEDS = tuple(VALUE_LABELS)[:5]
COMMANDS = (
    DebugCommandRead("help", "help"),
    DebugCommandRead("inspect", "inspect"),
    DebugCommandRead("state.save", "state save"),
    DebugCommandRead("needs.fill", "needs fill"),
    DebugCommandRead("need.set", "need <name> <0..100>"),
    DebugCommandRead("mood.set", "mood <0..100>"),
    DebugCommandRead("friendship.set", "friendship <0..100>"),
    DebugCommandRead(
        "moodlet.set", "moodlet set <name> --level <n> [--stage-seconds <seconds>]"
    ),
    DebugCommandRead("moodlet.remove", "moodlet remove <name>"),
    DebugCommandRead("moodlets.clear", "moodlets clear"),
    DebugCommandRead("simulation.pause", "simulation pause"),
    DebugCommandRead("simulation.resume", "simulation resume"),
    DebugCommandRead("interaction.cancel", "interaction cancel"),
)


@dataclass(frozen=True, slots=True)
class DebugOperation:
    action: str
    name: str = ""
    value: float = 0
    level: int = 1
    stage_seconds: float | None = None


def number(raw: Any, *, minimum: float = 0, maximum: float = 100) -> float:
    if type(raw) not in (int, float) or not math.isfinite(raw):
        raise ValueError("Ein endlicher Zahlenwert wird benötigt.")
    value = float(raw)
    if not minimum <= value <= maximum:
        raise ValueError(f"Erlaubter Wertebereich: {minimum:g} bis {maximum:g}.")
    return value


def _line(line: Any) -> tuple[str, dict[str, Any]]:
    if not isinstance(line, str) or not 1 <= len(line) <= 1024:
        raise ValueError("Konsolenbefehl muss 1 bis 1024 Zeichen enthalten.")
    parts = shlex.split(line)
    if len(parts) == 1 and parts[0] in ("help", "inspect"):
        return parts[0], {}
    if len(parts) == 2 and parts[0] in ("mood", "friendship"):
        return parts[0] + ".set", {"value": float(parts[1])}
    if len(parts) == 3 and parts[0] == "need":
        return "need.set", {"name": parts[1], "value": float(parts[2])}
    if len(parts) >= 3 and parts[:2] == ["moodlet", "set"]:
        args: dict[str, Any] = {"name": parts[2]}
        for i in range(3, len(parts), 2):
            key = {"--level": "level", "--stage-seconds": "stage_seconds"}.get(parts[i])
            if key is None or key in args or i + 1 >= len(parts):
                raise ValueError("Ungültige oder doppelte Moodlet-Option.")
            args[key] = int(parts[i + 1]) if key == "level" else float(parts[i + 1])
        return "moodlet.set", args
    if len(parts) == 3 and parts[:2] == ["moodlet", "remove"]:
        return "moodlet.remove", {"name": parts[2]}
    if len(parts) == 2:
        return ".".join(parts), {}
    raise ValueError("Unbekannter Befehl. Hilfe: help")


def parse_debug(request: dict[str, Any]) -> DebugOperation:
    if set(request) == {"line"}:
        action, args = _line(request["line"])
    elif set(request) == {"action", "arguments"}:
        action, args = request["action"], request["arguments"]
    else:
        raise ValueError("Ungültiger Entwicklerbefehl.")
    if action not in {c.action for c in COMMANDS} or not isinstance(args, dict):
        raise ValueError("Unbekannter Entwicklerbefehl.")
    allowed = {
        "need.set": {"name", "value"},
        "mood.set": {"value"},
        "friendship.set": {"value"},
        "moodlet.set": {"name", "level", "stage_seconds"},
        "moodlet.remove": {"name"},
    }.get(action, set())
    if set(args) - allowed:
        raise ValueError("Unbekanntes Befehlsargument.")
    if action == "need.set":
        if args.get("name") not in NEEDS:
            raise ValueError("Unbekanntes Bedürfnis.")
        return DebugOperation(action, args["name"], number(args.get("value")))
    if action in ("mood.set", "friendship.set"):
        return DebugOperation(action, action.split(".")[0], number(args.get("value")))
    if action.startswith("moodlet."):
        raw_name = args.get("name")
        if not isinstance(raw_name, str):
            raise ValueError("Moodlet-Name fehlt.")
        name = MoodletId(raw_name)
        level = args.get("level", 1)
        if type(level) is not int or not 1 <= level <= len(
            MOODLET_CATALOG.definitions[name].level_points
        ):
            raise ValueError("Ungültige Moodlet-Stufe.")
        duration = args.get("stage_seconds")
        return DebugOperation(
            action,
            name.value,
            level=level,
            stage_seconds=number(
                duration, minimum=1, maximum=debug_stage_limit(name, level)
            )
            if duration is not None
            else None,
        )
    return DebugOperation(action)
