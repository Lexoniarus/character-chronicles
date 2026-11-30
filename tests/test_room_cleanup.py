"""3D-only entry, semantic deadlines and the offline resource boundary."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from aiko_pet.application.room_contracts import PROTOCOL_VERSION
from aiko_pet.asset_paths import ASSET_ROOT
from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.frontend.room_playback import RoomPlayback
from aiko_pet.infrastructure.room_actions import load_room_actions
from aiko_pet.pet.action_events import ActionEvent
from scripts.build_room_package import needed_asset, runtime_assets


class RoomCleanupTests(unittest.TestCase):
    def test_room_starts_without_loading_any_character_sprite_catalogue(self) -> None:
        with (
            tempfile.TemporaryDirectory() as folder,
            patch(
                "aiko_pet.infrastructure.character_assets.load_character_catalog",
                side_effect=AssertionError("Room must not load sprite metadata"),
            ),
        ):
            endpoint = create_browser_session(str(Path(folder) / "isolated.sqlite3"))
            snapshot = endpoint.session.snapshot()
            self.assertEqual(snapshot["scene"]["layout_id"], "aiko-maisonette")
            self.assertNotIn("animation", snapshot)
            self.assertNotIn("animation_hold_frame", snapshot)
            rejected = json.loads(
                endpoint.dispatch_json(
                    json.dumps({
                        "protocol": 2,
                        "requestId": 1,
                        "name": "snapshot",
                        "args": {},
                    })
                )
            )
            self.assertEqual(PROTOCOL_VERSION, 9)
            self.assertFalse(rejected["ok"])
            endpoint.session.suspend()

    def test_pickup_release_and_eating_keep_their_effect_deadlines(self) -> None:
        actions = load_room_actions()
        self.assertEqual(actions["pick_up"].duration_ms, 1634)
        self.assertEqual(actions["put_down"].duration_ms, 2334)
        self.assertEqual(actions["eat"].duration_ms, 7420)
        player = RoomPlayback(
            actions, social_completed=lambda _: None, mark_spoken=lambda: None
        )
        events: list[ActionEvent] = []
        player.receive = events.append
        player.play_action("pick_up")
        player.advance(0.854)
        self.assertEqual(events, [])
        player.advance(0.002)
        self.assertEqual([e.events for e in events], [("attach_object",)])
        player.advance(2)
        self.assertEqual(sum(e.finished for e in events), 1)
        player.advance(20)
        self.assertEqual(sum("attach_object" in e.events for e in events), 1)
        events.clear()
        player.play_action("eat")
        player.advance(8)
        bites = [e for e in events if "bite" in e.events]
        self.assertEqual(len(bites), 3)
        self.assertEqual(len(set(bites)), 3)
        player.play_action("put_down")
        player.cancel_action()
        count = len(events)
        player.advance(20)
        self.assertEqual(len(events), count)

    def test_runtime_assets_keep_placeholders_but_exclude_character_images(
        self,
    ) -> None:
        for name in [
            "frames/idle/00.png",
            "frames_2x/idle/00.png",
            "actions/eat/00.png",
            "animations.json",
            "body_poses/00.png",
        ]:
            self.assertFalse(needed_asset(ASSET_ROOT / name), name)
        for name in [
            "items/items.json",
            "room/v1/layout.json",
            "room/maisonette/layout.json",
            "ui/catalog.json",
            "game_frontends/c4-board.png",
            "playing_cards/card_back.png",
        ]:
            self.assertTrue(needed_asset(ASSET_ROOT / name), name)
        manifest = runtime_assets("isolated", 0)
        self.assertNotIn("clips", manifest)
        self.assertNotIn("layout", manifest)
        self.assertTrue(manifest["items"])
