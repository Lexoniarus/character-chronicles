"""Daily/round form and game metadata never replace needs, results or rewards."""

import sqlite3
import tempfile
import unittest
from contextlib import closing
from dataclasses import replace
from pathlib import Path

from aiko_pet.application.game_context import GameContext
from aiko_pet.games.contracts import GameId
from aiko_pet.games.preferences import GameMemory, GamePreferences, MastermindRules
from aiko_pet.infrastructure.sqlite.store import SqliteStateStore
from aiko_pet.pet.state import PetState


class GameContextTests(unittest.TestCase):
    def test_daily_memory_survives_restart_backward_clock_and_other_games(self):
        state = PetState()
        context = GameContext(GameMemory(), lambda: None)
        first = context.reserve(GameId.CONNECT_FOUR, state, "2026-11-23")
        remembered = context.memory.days[0]
        restored = GameContext(context.memory, lambda: None)
        next_round = restored.reserve(GameId.CONNECT_FOUR, state, "2026-11-22")
        day = restored.memory.days[0]
        self.assertEqual((day.day, day.seed), (remembered.day, remembered.seed))
        self.assertEqual(day.counter, 2)
        self.assertLessEqual(abs(day.last_form - remembered.last_form), 0.080001)
        self.assertNotEqual(first.seed, next_round.seed)
        restored.reserve(GameId.QUIZ, state, "2026-11-23")
        self.assertEqual(len(restored.memory.days), 2)
        restored.reserve(GameId.CONNECT_FOUR, state, "2026-11-24")
        newer = next(
            d for d in restored.memory.days if d.game_id is GameId.CONNECT_FOUR
        )
        self.assertEqual(newer.day, "2026-11-24")
        self.assertNotEqual(newer.seed, remembered.seed)

    def test_state_changes_are_bounded_and_failed_save_rolls_back_memory(self):
        state = PetState()
        context = GameContext(GameMemory(), lambda: None)
        context.reserve(GameId.MASTERMIND, state, "2026-11-23")
        previous = context.memory
        state.restore_checkpoint(
            replace(state.capture_checkpoint(), energy=100, mood=100)
        )
        profile = context.reserve(GameId.MASTERMIND, state, "2026-11-23")
        self.assertLessEqual(
            abs(context.memory.days[0].last_form - previous.days[0].last_form), 0.080001
        )
        self.assertTrue(0.15 <= profile.quality <= 0.85)
        failed = GameContext(
            context.memory, lambda: (_ for _ in ()).throw(RuntimeError("save failed"))
        )
        with self.assertRaises(RuntimeError):
            failed.configure(GamePreferences(MastermindRules(False, 8), 20))
        self.assertEqual(failed.memory, context.memory)

    def test_round_randomness_is_reproducible_and_detached_from_global_random(self):
        import random

        from aiko_pet.application.game_context import profile_for

        before = random.getstate()
        first = profile_for(0.4, 123)
        self.assertEqual(first.rng("board").random(), first.rng("board").random())
        self.assertNotEqual(first.rng("board").random(), first.rng("other").random())
        self.assertEqual(before, random.getstate())


class GameStorageTests(unittest.TestCase):
    def test_atomic_game_roundtrip_and_host_omission_preserve_memory(self):
        with tempfile.TemporaryDirectory() as directory:
            store = SqliteStateStore(Path(directory) / "save.sqlite3")
            loaded = store.load_session()
            context = GameContext(
                GameMemory(GamePreferences(MastermindRules(False, 8), 20)), lambda: None
            )
            context.reserve(GameId.CONNECT_FOUR, loaded.state, "2026-11-23")

            def save(snapshot, **extra):
                return store.save(
                    snapshot.state,
                    snapshot.settings,
                    expected_revision=snapshot.revision,
                    adaptive=snapshot.adaptive_memory,
                    social_history=snapshot.social_history,
                    **extra,
                )

            save(loaded, game_state=context.memory)
            restored = store.load_session()
            self.assertEqual(restored.game_state, context.memory)
            save(restored)  # Native/default caller does not supply this owner.
            self.assertEqual(store.load_session().game_state, context.memory)

    def test_v7_migration_preserves_pet_and_starts_with_empty_form_memory(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "save.sqlite3"
            store = SqliteStateStore(path)
            loaded = store.load_session()
            store.save(
                loaded.state,
                loaded.settings,
                expected_revision=loaded.revision,
                adaptive=loaded.adaptive_memory,
                social_history=loaded.social_history,
            )
            before = store.load_session().state.capture_checkpoint()
            with closing(sqlite3.connect(path)) as connection, connection:
                connection.execute("DROP TABLE room_debug_clock")
                connection.execute("DELETE FROM schema_migrations WHERE version=9")
                connection.execute("DROP TABLE game_form_days")
                connection.execute("DROP TABLE game_preferences")
                connection.execute("DELETE FROM schema_migrations WHERE version=8")
                connection.execute("PRAGMA user_version=7")
            restored = store.load_session()
            self.assertEqual(restored.state.capture_checkpoint(), before)
            self.assertEqual(restored.game_state, GameMemory())
            with closing(sqlite3.connect(path)) as connection, connection:
                self.assertEqual(
                    connection.execute("PRAGMA user_version").fetchone()[0], 9
                )
