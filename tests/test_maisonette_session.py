"""Real Python/PWA session parity in the two-storey scene; no browser or saves."""

import json
import tempfile
import unittest
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from aiko_pet.application.room_contracts import PROTOCOL_VERSION
from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.world.room import RoomPoint


class MaisonetteSessionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = self.enterContext(tempfile.TemporaryDirectory())
        self.path = Path(self.folder) / "test.sqlite3"
        self.wall = datetime(2026, 11, 21, 12).timestamp()
        self.enterContext(patch("time.time", side_effect=lambda: self.wall))
        self.enterContext(patch("time.monotonic", return_value=1000.0))
        self.endpoint = create_browser_session(str(self.path))
        self.serial = 0
        self.shown = -1
        self.command(
            "settings", auto_walk=False, auto_routine=False, spontaneous_talk=False
        )

    def command(self, name: str, **args: object) -> dict:
        self.serial += 1
        reply = json.loads(
            self.endpoint.dispatch_json(
                json.dumps({
                    "protocol": PROTOCOL_VERSION,
                    "requestId": self.serial,
                    "name": name,
                    "args": args,
                })
            )
        )
        self.assertTrue(reply["ok"], reply.get("error"))
        return reply["snapshot"]

    def step(self) -> dict:
        self.wall += 0.25
        snapshot = self.command("tick")
        speech = snapshot["speech"]
        if speech["text"] and speech["id"] != self.shown:
            self.shown = speech["id"]
            self.command("speech_ack", id=self.shown)
        return snapshot

    def test_scene_snapshot_is_authoritative_and_floor_survives_reopen(self) -> None:
        session = self.endpoint.session
        goal = session.room.geometry.anchor("bed")
        self.command("call", x=goal.x, depth=goal.depth)
        snapshot = self.command("snapshot")
        saw_stairs = False
        for _ in range(600):
            snapshot = self.step()
            saw_stairs |= snapshot["scene"]["position"]["floor"] is None
            if session.room.position == goal:
                break
        self.assertEqual(session.room.position, goal)
        self.assertTrue(saw_stairs)
        self.assertEqual(snapshot["scene"]["position"]["floor"], 1)
        before = session.state.capture_checkpoint()
        self.command("suspend")
        reopened = create_browser_session(str(self.path))
        self.assertEqual(reopened.session.room.position, goal)
        self.assertEqual(reopened.session.state.friendship, before.friendship)

    def test_upper_floor_food_uses_real_intake_once(self) -> None:
        session = self.endpoint.session
        position = session.room.geometry.accessible(RoomPoint(300, 1400))
        session.room.world.locate_in_room(replace(session.room.spatial, pet=position))
        session.state.restore_checkpoint(
            replace(
                session.state.capture_checkpoint(),
                satiety=30,
            )
        )
        self.command("offer", definition="onigiri")
        snapshot = self.command("snapshot")
        for _ in range(400):
            snapshot = self.step()
            if any(item["state"] == "consumed" for item in snapshot["objects"]):
                break
        self.assertEqual(
            sum(item["state"] == "consumed" for item in snapshot["objects"]), 1
        )
        self.assertGreater(session.state.satiety, 30)
        self.assertEqual(snapshot["scene"]["position"]["floor"], 1)

    def test_unshown_conversation_does_not_complete_with_idle(self) -> None:
        self.command("care", action="talk")
        playback = self.endpoint.session.playback
        text = playback.snapshot()
        self.assertTrue(text.text)
        playback.advance(1000)
        self.assertEqual(playback.snapshot().id, text.id)
        self.assertTrue(playback.player.active)
        self.command("contact")
        self.assertEqual(
            self.command("snapshot")["scene"]["action"]["placeholder"], "idle"
        )

    def test_three_dimensional_speed_matches_the_existing_prototype(self) -> None:
        session = self.endpoint.session
        self.assertAlmostEqual(session.room.locomotion.speed, 123)
        position = RoomPoint(620, 500)
        session.room.world.locate_in_room(replace(session.room.spatial, pet=position))
        self.command("call", x=620, depth=600)
        self.step()
        self.step()
        self.assertAlmostEqual(session.room.position.depth - position.depth, 61.5)

    def test_old_room_save_is_backed_up_before_layout_migration(self) -> None:
        old_path = Path(self.folder) / "old-room.sqlite3"
        old = create_browser_session(str(old_path))
        room = old.session.room
        room.world.locate_in_room(
            replace(
                room.spatial,
                layout_id="aiko-home",
                layout_revision=1,
                pet=RoomPoint(400, 100),
            )
        )
        old.session.save()
        migrated = create_browser_session(str(old_path))
        backups = list(Path(self.folder).glob(".old-room.sqlite3.schema-v9-*.sqlite3"))
        self.assertEqual(len(backups), 1)
        self.assertEqual(migrated.session.room.spatial.layout_id, "aiko-maisonette")
        create_browser_session(str(old_path))
        self.assertEqual(
            len(
                list(
                    Path(self.folder).glob(
                        ".old-room.sqlite3.schema-v9-*.sqlite3",
                    )
                )
            ),
            1,
        )
        self.assertEqual(
            create_browser_session(str(old_path)).session.room.spatial.layout_id,
            "aiko-maisonette",
        )

    def play_round(self, game: str) -> None:
        opening = self.command("game_open", id=game)
        self.command("game_camera_ready", id=opening["game"]["preparation"]["id"])
        completed = False
        data: dict = {}
        for _ in range(6000):
            snapshot = self.step()
            data = snapshot["game"]
            self.assertIsNotNone(data)
            self.assertEqual(snapshot["scene"]["action"]["placeholder"], "idle")
            if data.get("preparing"):
                continue
            score = data.get("score", {})
            if isinstance(score, dict) and sum(
                score.get(key, 0)
                for key in (
                    "wins",
                    "losses",
                    "draws",
                )
            ):
                completed = True
                break
            if game == "quiz" and data.get("revealed"):
                completed = True
                break
            if data.get("busy"):
                continue
            if game == "rock_paper_scissors":
                self.command("game_action", action="choose", value="rock")
            elif game == "tic_tac_toe":
                board = data.get("board", {})
                cells = board.get("cells", [])
                if board.get("turn") == "X" and "" in cells:
                    self.command("game_action", action="choose", value=cells.index(""))
            elif game == "blackjack":
                self.command("game_action", action="stand")
            elif game == "connect_four":
                board = data.get("board", {})
                cells = board.get("cells", [])
                if board.get("turn") == 1 and len(cells) == 42:
                    column = next((i for i in range(7) if cells[i] == 0), None)
                    if column is not None:
                        self.command("game_action", action="choose", value=column)
            elif game == "mastermind":
                self.command(
                    "game_action", action="submit", value=[data["colors"][0]] * 4
                )
            elif game == "quiz" and data.get("answers"):
                self.command(
                    "game_action", action="answer", value=data["answers"][0]["id"]
                )
        self.assertTrue(completed, f"No completed round for {game}: {data}")
        if game not in ("rock_paper_scissors", "quiz"):
            self.command("game_action", action="next")
        self.command("game_close")
        self.assertIsNone(self.command("snapshot")["game"])
        self.endpoint.session.playback.advance(1000)
        self.assertIsNone(self.command("snapshot")["game"])

    def test_rock_paper_scissors_round(self) -> None:
        self.play_round("rock_paper_scissors")

    def test_tic_tac_toe_round(self) -> None:
        self.play_round("tic_tac_toe")

    def test_blackjack_round(self) -> None:
        self.play_round("blackjack")

    def test_connect_four_round(self) -> None:
        self.play_round("connect_four")

    def test_mastermind_round(self) -> None:
        self.play_round("mastermind")

    def test_quiz_question(self) -> None:
        self.play_round("quiz")
