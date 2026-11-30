"""Persist the optional debug clock inside the session writer's transaction."""

import sqlite3

from ...application.room_time import RoomClockState
from .rows import read_rows, upsert_singleton


def read_debug_clock(connection: sqlite3.Connection) -> RoomClockState | None:
    rows = read_rows(connection, "SELECT * FROM room_debug_clock")
    if not rows:
        return None
    (row,) = rows
    if row["paused"] not in (0, 1):
        raise ValueError("Invalid debug pause")
    return RoomClockState(
        bool(row["paused"]),
        row["wall"],
        row["monotonic"],
        row["real_wall"],
    )


def write_debug_clock(
    connection: sqlite3.Connection,
    clock: RoomClockState | None,
) -> None:
    if clock is not None:
        upsert_singleton(
            connection,
            "room_debug_clock",
            {
                "paused": int(clock.paused),
                "wall": clock.wall,
                "monotonic": clock.monotonic,
                "real_wall": clock.real_wall,
            },
        )
