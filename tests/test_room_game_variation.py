"""Public rules, private profiles and rejected mid-game edits in Room."""

import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.games.contracts import GameId
from aiko_pet.games.rock_paper_scissors import Move


class RoomGameVariationTests(unittest.TestCase):
    def setUp(self):
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.path = Path(folder) / "isolated.sqlite3"
        self.enterContext(
            patch("time.time", return_value=datetime(2026, 11, 23, 12).timestamp())
        )
        self.endpoint = create_browser_session(str(self.path))
        self.session = self.endpoint.session

    def test_preferences_validate_roundtrip_and_configure_real_game(self):
        self.session.execute(
            "game_settings",
            dict(
                id="mastermind",
                allow_duplicates=False,
                attempts=8,
            ),
        )
        self.session.execute("game_settings", dict(id="quiz", questions=5))
        reopened = create_browser_session(str(self.path)).session
        self.assertEqual(reopened.game_context.memory.preferences.quiz_questions, 5)
        rules = reopened.snapshot()["catalog"]["game_rules"]
        self.assertEqual(
            rules,
            dict(
                mastermind_duplicates=False,
                mastermind_attempts=8,
                quiz_questions=5,
            ),
        )
        reopened.games.open("mastermind", welcome=False)
        flow = reopened.games.sequence
        self.assertEqual(flow.game.rules.attempts, 8)
        self.assertEqual(len(set(flow.game._secret)), 4)
        with self.assertRaises(ValueError):
            reopened.execute("game_settings", dict(id="quiz", questions=20))
        reopened.games.close()
        reopened.games.open("quiz", welcome=False)
        snapshot = reopened.games.snapshot()
        assert snapshot is not None
        self.assertEqual(snapshot["question_count"], 5)
        for args in (
            dict(id="quiz", questions=True),
            dict(id="quiz", questions=7),
            dict(id="mastermind", allow_duplicates=1, attempts=8),
            dict(id="quiz", questions=5, difficulty="easy"),
        ):
            reopened.games.close()
            with self.assertRaises(ValueError):
                reopened.execute("game_settings", args)

    def test_every_game_reserves_once_and_never_projects_form_or_seed(self):
        for game in GameId:
            self.session.games.open(game.value, welcome=False)
            if game is GameId.ROCK_PAPER_SCISSORS:
                self.session.games.sequence.choose(Move.ROCK)
            memory = self.session.game_context.memory
            day = next(d for d in memory.days if d.game_id == game)
            self.assertEqual(day.counter, 1)
            for _ in range(3):
                snapshot = json.dumps(self.session.snapshot())
                self.assertNotIn(day.seed, snapshot)
                self.assertNotIn("last_form", snapshot)
                self.assertNotIn("profile", snapshot)
                self.assertNotIn("game_form", snapshot)
            self.assertEqual(self.session.game_context.memory, memory)
            self.session.games.close()
        restored = create_browser_session(str(self.path)).session
        self.assertEqual(restored.game_context.memory, self.session.game_context.memory)
        restored.games.open("connect_four", welcome=False)
        self.assertEqual(
            next(
                d.counter
                for d in restored.game_context.memory.days
                if d.game_id == GameId.CONNECT_FOUR
            ),
            2,
        )
