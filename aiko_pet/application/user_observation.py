"""Finite geometric observations; the Core alone admits user contact."""

import math
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True, slots=True)
class UserObservation:
    x: float
    y: float
    z: float
    visible: bool
    look_id: int | None = None
    look_heading: float | None = None

    @classmethod
    def from_values(cls, values: dict[str, Any]) -> "UserObservation":
        def coordinate(key: str) -> float:
            value = values.get(key)
            if (not isinstance(value, (int, float)) or isinstance(value, bool)
                    or not math.isfinite(value) or abs(value) > 10000):
                raise ValueError("Ungültige Kamerakoordinate.")
            return float(value)

        if type(values.get("visible")) is not bool:
            raise ValueError("Ungültige Kamerabeobachtung.")
        identity = values.get("look_id")
        heading = values.get("look_heading")
        if identity is not None or heading is not None:
            if type(identity) is not int or identity <= 0:
                raise ValueError("Ungültige Blickbestätigung.")
            heading = coordinate("look_heading")
        return cls(
            coordinate("x"), coordinate("y"), coordinate("z"), values["visible"],
            identity, heading,
        )


@dataclass(frozen=True, slots=True)
class UserContactConfig:
    notice_distance: float = 6
    stop_distance: float = 3
    acquire_seconds: float = 0.08
    stop_seconds: float = 0.15
    house_margin: float = 5
    release_seconds: float = 0.75
    resume_seconds: float = 0.5
