"""Validate and serialise the finite RoomClient protocol on its single owner."""

from __future__ import annotations

import json
import sqlite3
import sys
from collections import OrderedDict
from importlib.metadata import version
from typing import Any

from ..application.room_contracts import PROTOCOL_VERSION, ROOM_COMMANDS, json_value
from ..application.storage_contracts import StorageError
from ..frontend.room_session import RoomSession


class BrowserEndpoint:
    def __init__(self, session: RoomSession) -> None:
        self.session = session
        self._replies: OrderedDict[int, str] = OrderedDict()
        self._highest_id = 0

    def dispatch_json(self, message: str) -> str:
        request_id = 0
        try:
            if len(message) > 65536:
                raise ValueError("Zimmernachricht ist zu groß.")
            request = json.loads(message)
            if (
                not isinstance(request, dict)
                or request.get("protocol") != PROTOCOL_VERSION
            ):
                raise ValueError("Unpassendes Zimmerprotokoll.")
            incoming_id = request.get("requestId")
            if type(incoming_id) is not int or not 0 < incoming_id < 2**53:
                raise ValueError("Ungültige Aktionskennung.")
            request_id = incoming_id
            if request_id in self._replies:
                return self._replies[request_id]
            if request_id <= self._highest_id:
                raise ValueError("Veraltete Aktionskennung.")
            self._highest_id = request_id
            name, args = request.get("name"), request.get("args", {})
            if name not in ROOM_COMMANDS or not isinstance(args, dict):
                raise ValueError("Unbekannte Zimmeraktion.")
            developer: dict[str, Any] = {}
            if name in ("debug_inspect", "debug_execute"):
                if self.session.debug is None:
                    raise ValueError(
                        "Entwicklerwerkzeuge sind in diesem Paket deaktiviert."
                    )
                if name == "debug_inspect" and args:
                    raise ValueError("Inspektion akzeptiert keine Argumente.")
                if name == "debug_execute":
                    developer["debugResult"] = json_value(
                        self.session.debug.execute(args)
                    )
                developer["debug"] = json_value(self.session.debug.inspect())
            else:
                self.session.execute(name, args)
            reply: dict[str, Any] = {
                "protocol": PROTOCOL_VERSION,
                "requestId": request_id,
                "ok": True,
                **developer,
            }
            if name != "debug_inspect":
                reply["snapshot"] = self.session.snapshot()
            if name == "forecast":
                reply["forecast"] = json_value(self.session.forecast())
            if name == "snapshot":
                reply["runtime"] = {
                    "python": sys.version.split()[0],
                    "sqlite": sqlite3.sqlite_version,
                    "astronomy-engine": version("astronomy-engine"),
                    "pyjokes": version("pyjokes"),
                }
        except (ValueError, KeyError, TypeError, RuntimeError, StorageError) as error:
            reply = {
                "protocol": PROTOCOL_VERSION,
                "requestId": request_id,
                "ok": False,
                "error": (
                    error.message if isinstance(error, StorageError) else str(error)
                )[:300],
            }
        encoded = json.dumps(reply, ensure_ascii=False, allow_nan=False)
        if request_id:
            self._replies[request_id] = encoded
            while len(self._replies) > 64:
                self._replies.popitem(last=False)
        return encoded
