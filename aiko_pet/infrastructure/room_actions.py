"""Load semantic Room deadlines without opening character artwork."""

from collections.abc import Mapping
from functools import cache
from types import MappingProxyType

from ..asset_paths import ASSET_ROOT
from ..pet.action_events import ActionMoment, ActionTimeline
from ..pet.catalog_validation import load_json, object_fields


@cache
def load_room_actions() -> Mapping[str, ActionTimeline]:
    raw = object_fields(
        load_json(ASSET_ROOT.parent / "data/room_actions.json"),
        ("version", "actions"),
        context="room actions",
    )
    if raw["version"] != 1 or not isinstance(raw["actions"], dict):
        raise ValueError("Unsupported Room actions")
    actions = {}
    for name, data in raw["actions"].items():
        data = object_fields(data, ("duration_ms", "events"), context=name)
        duration = data["duration_ms"]
        if type(duration) is not int or duration <= 0:
            raise ValueError("Invalid Room duration")
        moments = []
        for value in data["events"]:
            value = object_fields(value, ("at_ms", "names"), context=name)
            at = value["at_ms"]
            names = value["names"]
            if (
                type(at) is not int
                or not 0 <= at <= duration
                or not isinstance(names, list)
                or not names
                or not all(isinstance(n, str) and n for n in names)
            ):
                raise ValueError("Invalid Room action event")
            moments.append(ActionMoment(at, tuple(names)))
        if moments != sorted(moments, key=lambda m: m.at_ms):
            raise ValueError("Unordered Room action events")
        actions[name] = ActionTimeline(duration, tuple(moments))
    return MappingProxyType(actions)
