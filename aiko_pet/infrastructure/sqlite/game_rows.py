"""Map game-only memory inside the caller's revision-guarded transaction."""

import sqlite3

from ...games.contracts import GameId
from ...games.preferences import (
    GameFormDay,
    GameMemory,
    GamePreferences,
    MastermindRules,
)
from .rows import read_rows, upsert_singleton


def read_games(connection: sqlite3.Connection) -> GameMemory:
    rows = read_rows(connection, "SELECT * FROM game_preferences")
    preferences = GamePreferences()
    if rows:
        (row,) = rows
        if row["mastermind_duplicates"] not in (0, 1):
            raise ValueError("Invalid saved game rules")
        preferences = GamePreferences(
            MastermindRules(
                bool(row["mastermind_duplicates"]), row["mastermind_attempts"]
            ),
            row["quiz_questions"],
        )
    days = tuple(
        GameFormDay(
            GameId(r["game_id"]), r["day"], r["seed"], r["counter"], r["last_form"]
        )
        for r in read_rows(connection, "SELECT * FROM game_form_days ORDER BY game_id")
    )
    return GameMemory(preferences, days)


def write_games(connection: sqlite3.Connection, memory: GameMemory | None) -> None:
    if memory is None:
        return  # A host omitting this owner must preserve its previous rows.
    prefs = memory.preferences
    upsert_singleton(
        connection,
        "game_preferences",
        {
            "mastermind_duplicates": int(prefs.mastermind.allow_duplicates),
            "mastermind_attempts": prefs.mastermind.attempts,
            "quiz_questions": prefs.quiz_questions,
        },
    )
    connection.execute("DELETE FROM game_form_days")
    connection.executemany(
        "INSERT INTO game_form_days VALUES (?,1,?,?,?,?)",
        ((d.game_id.value, d.day, d.seed, d.counter, d.last_form) for d in memory.days),
    )
