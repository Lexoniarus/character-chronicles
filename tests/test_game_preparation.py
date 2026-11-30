"""Game admission gates, real routes, acknowledged intro and stale cancellation."""

import tempfile
import unittest
from dataclasses import replace
from pathlib import Path
from unittest.mock import patch

from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.frontend.game_preparation import GamePreparation
from aiko_pet.games.contracts import GameId
from aiko_pet.pet.mind.game_intro import game_intro_event


class PreparationGatesTests(unittest.TestCase):
    def test_both_orders_start_once_and_old_callbacks_cannot_start_another_game(self):
        for arrival_first in (True, False):
            with self.subTest(arrival_first=arrival_first):
                started, stopped, speech = [], [], []
                flow = GamePreparation(
                    start=started.append, stop=lambda: stopped.append(True),
                    speak=lambda game, done: speech.append(done),
                )
                identity = flow.begin("quiz")
                self.assertEqual(flow.begin("quiz"), identity)
                flow.focus_ready(identity)
                self.assertEqual(speech, [])  # Safe old-action interruption first.
                flow.route_started(identity)
                flow.focus_ready(identity)
                self.assertEqual(len(speech), 1)
                if arrival_first:
                    flow.arrived(identity, True)
                speech[0](True)
                if not arrival_first:
                    self.assertEqual(started, [])
                    flow.arrived(identity, True)
                flow.arrived(identity, True)
                flow.focus_ready(identity)
                self.assertEqual(started, ["quiz"])
                current = flow.begin("blackjack")
                speech[0](True)
                self.assertTrue(flow.matches(current))
                self.assertEqual(started, ["quiz"])

    def test_cancel_and_failed_arrival_invalidate_focus_and_speech(self):
        started, speech = [], []
        flow = GamePreparation(
            start=started.append, stop=lambda: None,
            speak=lambda game, done: speech.append(done),
        )
        identity = flow.begin("quiz")
        flow.route_started(identity)
        flow.focus_ready(identity)
        flow.cancel()
        speech[0](True)
        flow.arrived(identity, True)
        self.assertEqual(started, [])
        identity = flow.begin("quiz")
        flow.arrived(identity, False)
        flow.focus_ready(identity)
        self.assertFalse(flow.active)


class RoomGamePreparationTests(unittest.TestCase):
    def setUp(self):
        self.folder = self.enterContext(tempfile.TemporaryDirectory())
        self.wall = 1795258800.0
        self.enterContext(patch("time.time", side_effect=lambda: self.wall))
        self.enterContext(patch("time.monotonic", return_value=1000.0))
        self.session = create_browser_session(
            str(Path(self.folder) / "isolated.sqlite3")
        ).session
        self.session.execute("settings", {
            "auto_walk": False, "auto_routine": False, "spontaneous_talk": False,
        })

    def pending(self):
        pending = self.session.preparation.snapshot()
        assert pending is not None
        return pending

    def step(self, *, acknowledge=True):
        self.wall += 0.25
        self.session.tick()
        snapshot = self.session.snapshot()
        if acknowledge and snapshot["speech"]["text"]:
            self.session.playback.acknowledge(snapshot["speech"]["id"])
        return snapshot

    def test_all_games_walk_and_wait_for_focus_and_a_presented_intro(self):
        for game in GameId:
            with self.subTest(game=game):
                self.session.execute("game_open", {"id": game.value})
                identity = self.pending().id
                for _ in range(160):
                    self.step()
                    if self.pending().arrived:
                        break
                self.assertTrue(self.pending().arrived)
                self.assertIsNone(self.session.games.sequence)
                self.assertFalse(self.session.playback.snapshot().text)
                self.session.execute("game_camera_ready", {"id": identity})
                for _ in range(30):
                    self.step(acknowledge=False)
                self.assertIsNone(self.session.games.sequence)
                for _ in range(160):
                    self.step()
                    if self.session.games.sequence is not None:
                        break
                self.assertEqual(self.session.games.game_id, game)
                self.assertFalse(self.session.preparation.active)
                self.session.execute("game_close", {})

    def test_intro_does_not_stop_the_upstairs_route_and_cancel_has_no_round(self):
        room = self.session.room
        upstairs = room.geometry.anchor("bed")
        room.world.locate_in_room(replace(room.spatial, pet=upstairs))
        self.session.execute("game_open", {"id": "connect_four"})
        identity = self.pending().id
        self.session.execute("game_camera_ready", {"id": identity})
        before = room.position
        self.step()
        self.assertNotEqual(room.position, before)
        self.assertTrue(self.session.playback.player.active)
        self.assertIsNone(self.session.games.sequence)
        self.session.execute("game_close", {})
        stopped = room.position
        self.session.execute("game_camera_ready", {"id": identity})
        for _ in range(30):
            self.step()
        self.assertEqual(room.position, stopped)
        self.assertIsNone(self.session.games.sequence)

    def test_intro_selects_only_real_same_game_results_from_aikos_perspective(self):
        state = self.session.state
        self.assertIn("_neutral_", game_intro_event(state, GameId.BLACKJACK))
        state.record_completed_game_round(
            game_id="blackjack", round_id="old", outcome="win"
        )
        state.record_completed_game_round(
            game_id="tic_tac_toe", round_id="other", outcome="loss"
        )
        self.assertIn("_win_", game_intro_event(state, GameId.BLACKJACK))
        state.record_completed_game_round(
            game_id="blackjack", round_id="new", outcome="loss"
        )
        self.assertIn("_loss_", game_intro_event(state, GameId.BLACKJACK))
        state.record_completed_game_round(
            game_id="quiz", round_id="answer", outcome="completed"
        )
        self.assertIn("_completed_", game_intro_event(state, GameId.QUIZ))

    def test_suspend_and_unreachable_route_cancel_preparation(self):
        self.session.execute("game_open", {"id": "quiz"})
        identity = self.pending().id
        self.session.suspend()
        self.session.resume()
        self.session.execute("game_camera_ready", {"id": identity})
        self.assertIsNone(self.session.snapshot()["game"])
        with patch.object(
            self.session.room, "prepare_table_game", side_effect=ValueError("blocked")
        ):
            with self.assertRaises(ValueError):
                self.session.execute("game_open", {"id": "quiz"})
        self.assertFalse(self.session.preparation.active)

    def test_focus_waits_for_safe_interruption_and_cancel_invalidates_it(self):
        deferred = []
        with patch.object(self.session.room.interaction, "interrupt",
                          side_effect=deferred.append):
            self.session.execute("game_open", {"id": "quiz"})
        identity = self.pending().id
        self.session.execute("game_camera_ready", {"id": identity})
        self.assertFalse(self.session.playback.player.active)
        with self.assertRaises(ValueError):
            self.session.execute("call", {"x": 300, "depth": 400})
        self.session.execute("game_close", {})
        deferred[0]()
        self.assertIsNone(self.session.room.movement.goal)
        self.assertIsNone(self.session.games.sequence)

    def test_cancelled_intro_never_creates_a_round_or_awards_game_experience(self):
        with patch.object(self.session.router, "observe_game_round") as rounds:
            self.session.execute("game_open", {"id": "blackjack"})
            identity = self.pending().id
            self.session.execute("game_camera_ready", {"id": identity})
            for _ in range(8):
                self.step()
            self.session.execute("game_close", {})
            for _ in range(40):
                self.step()
            rounds.assert_not_called()

    def test_user_held_offer_and_drag_do_not_block_the_table_route(self):
        self.session.execute("offer", {"definition": "apple"})
        portion = self.session.room.world.snapshot().objects[-1].instance_id
        self.session.execute("game_open", {"id": "quiz"})
        self.assertEqual(self.session.room.world.get(portion).state.value, "resting")
        self.session.execute("game_close", {})
        self.session.execute("object_drag_start", {"definition": "apple"})
        self.session.execute("game_open", {"id": "quiz"})
        self.assertIsNone(self.session.room.drag_instance)
        before = self.session.room.position
        self.step()
        self.assertNotEqual(self.session.room.position, before)
