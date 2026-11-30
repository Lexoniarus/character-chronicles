"""Real portable-session boundaries, using isolated saves and explicit time."""

import json
import tempfile
import unittest
from collections.abc import Callable
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from aiko_pet.application.room_contracts import PROTOCOL_VERSION
from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.frontend.games.room_effects import RoomGameEffects
from aiko_pet.world.maisonette import MaisonetteGeometry
from aiko_pet.world.room import RoomPoint


class RoomSessionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = self.enterContext(tempfile.TemporaryDirectory())
        self.wall = datetime(2026, 11, 5, 12).timestamp()
        self.enterContext(patch("time.time", side_effect=lambda: self.wall))
        self.enterContext(patch("time.monotonic", return_value=1000.0))
        self.path = Path(self.folder) / "state.sqlite3"
        self.endpoint = create_browser_session(str(self.path))
        self.endpoint.session.room.world.locate_in_room(
            replace(self.endpoint.session.room.spatial, pet=RoomPoint(500, 400))
        )
        self.sequence = 0

    def command(self, name: str, **args: object) -> dict:
        self.sequence += 1
        result = json.loads(
            self.endpoint.dispatch_json(
                json.dumps({
                    "protocol": PROTOCOL_VERSION,
                    "requestId": self.sequence,
                    "name": name,
                    "args": args,
                })
            )
        )
        self.assertTrue(result["ok"], result.get("error"))
        return result

    def advance_until(self, complete: Callable[[], bool]) -> None:
        shown = -1
        for _ in range(180):
            self.wall += 0.25
            reply = self.command("tick")["snapshot"]
            speech = reply["speech"]
            if speech["text"] and speech["id"] != shown:
                shown = speech["id"]
                self.command("speech_ack", id=shown)
            if complete():
                return
        self.fail("Room interaction did not reach its semantic boundary")

    def test_accepted_call_moves_the_world_and_persists_across_reopen(self) -> None:
        before = self.endpoint.session.room.position
        self.command("call", x=570, depth=400)
        snapshot = self.command("snapshot")["snapshot"]
        for _ in range(1):
            self.wall += 0.25
            snapshot = self.command("tick")["snapshot"]
        self.assertEqual(snapshot["scene"]["action"]["name"], "walk")
        position = self.endpoint.session.room.position
        self.assertLess(
            MaisonetteGeometry.distance(position, RoomPoint(570, 400)),
            MaisonetteGeometry.distance(before, RoomPoint(570, 400)),
        )
        self.command("suspend")
        reopened = create_browser_session(str(self.path))
        self.assertEqual(reopened.session.room.position, position)
        self.assertFalse(reopened.session.settings.learn_rhythm)
        self.assertFalse(reopened.session.settings.observe_computer)

    def test_rejected_call_does_not_arm_a_later_movement(self) -> None:
        room = self.endpoint.session.room
        nearby = RoomPoint(500, 400)
        with self.assertRaises(ValueError):
            room.call(RoomPoint(195, 595))
        room.world.locate_in_room(replace(room.spatial, pet=nearby))
        self.assertIsNone(self.command("snapshot")["snapshot"]["call_id"])

    def test_deferred_call_gets_an_identity_only_when_its_route_starts(self) -> None:
        room = self.endpoint.session.room
        deferred: list[Callable[[], None]] = []
        with patch.object(room.interaction, "interrupt", side_effect=deferred.append):
            reply = self.command("call", x=570, depth=400)
        self.assertIsNone(reply["snapshot"]["call_id"])
        deferred[0]()
        active = self.command("snapshot")["snapshot"]["call_id"]
        self.assertIsNotNone(active)

        cancelled = self.command("suspend")["snapshot"]
        self.assertIsNone(cancelled["call_id"])
        self.command("resume")
        second = self.command("call", x=570, depth=400)["snapshot"]["call_id"]
        self.assertNotEqual(second, active)

    def test_called_route_goes_around_table_on_free_floor(self) -> None:
        self.command(
            "settings", auto_walk=False, spontaneous_talk=False, auto_routine=False
        )
        room = self.endpoint.session.room
        start = RoomPoint(280, 520)
        goal = RoomPoint(140, 700)
        room.world.locate_in_room(replace(room.spatial, pet=start))
        self.command("call", x=goal.x, depth=goal.depth)
        self.advance_until(lambda: room.position == goal)
        route = (start, *room.movement.points)
        self.assertGreater(len(route), 2)
        for first, last in zip(route, route[1:]):
            self.assertTrue(room.movement.navigator.clear_segment(first, last))

    def test_table_game_walks_around_furniture_before_starting(self) -> None:
        self.command(
            "settings", auto_walk=False, spontaneous_talk=False, auto_routine=False
        )
        room = self.endpoint.session.room
        start = RoomPoint(500, 500)
        room.world.locate_in_room(replace(room.spatial, pet=start))
        self.command("place", definition="apple", x=570, depth=400)
        objects = room.world.snapshot().objects
        reply = self.command("game_open", id="connect_four")["snapshot"]
        self.assertTrue(reply["game"]["preparing"])
        self.assertEqual(room.position, start)
        self.assertIsNone(self.endpoint.session.games.sequence)
        self.command("game_camera_ready", id=reply["game"]["preparation"]["id"])
        for _ in range(180):
            self.wall += 0.25
            snapshot = self.command("tick")["snapshot"]
            if snapshot["speech"]["text"]:
                self.command("speech_ack", id=snapshot["speech"]["id"])
            self.assertTrue(
                room.geometry.layout.can_place(
                    room.position.x,
                    room.position.depth,
                    room.geometry.layout.pet_radius,
                )
            )
            if self.endpoint.session.games.sequence is not None:
                break
        self.assertTrue(
            room.geometry.layout.can_place(
                room.position.x, room.position.depth, room.geometry.layout.pet_radius
            )
        )
        table = next(f for f in room.geometry.layout.furniture if f.id == "table")
        self.assertLess(
            room.geometry.distance(room.position, RoomPoint(table.x, table.z)), 180
        )
        self.assertIsNotNone(self.endpoint.session.games.sequence)
        self.command("game_close")
        self.command("suspend")
        reopened = create_browser_session(str(self.path))
        self.assertEqual(reopened.session.room.position, room.position)
        self.assertEqual(reopened.session.room.world.snapshot().objects, objects)

    def test_cancelled_table_walk_never_starts_a_late_game(self) -> None:
        self.command(
            "settings", auto_walk=False, spontaneous_talk=False, auto_routine=False
        )
        room = self.endpoint.session.room
        self.command("game_open", id="connect_four")
        self.wall += 0.25
        self.command("tick")
        reply = self.command("game_close")["snapshot"]
        stopped = room.position
        for _ in range(12):
            self.wall += 0.25
            reply = self.command("tick")["snapshot"]
        self.assertIsNone(reply["game"])
        self.assertEqual(room.position, stopped)
        self.command("game_open", id="connect_four")
        self.command("suspend")
        reopened = create_browser_session(str(self.path))
        self.assertIsNone(reopened.session.snapshot()["game"])

    def test_duplicate_request_cannot_create_a_second_portion(self) -> None:
        message = json.dumps({
            "protocol": PROTOCOL_VERSION,
            "requestId": 900,
            "name": "place",
            "args": {"definition": "apple", "x": 560, "depth": 400},
        })
        first = self.endpoint.dispatch_json(message)
        self.assertTrue(json.loads(first)["ok"])
        self.assertEqual(self.endpoint.dispatch_json(message), first)
        self.assertEqual(len(self.endpoint.session.room.world.snapshot().objects), 1)

    def test_unknown_transport_command_is_rejected_without_changing_state(self) -> None:
        before = self.endpoint.session.state.capture_checkpoint()
        reply = self.endpoint.dispatch_json(
            json.dumps({
                "protocol": PROTOCOL_VERSION,
                "requestId": 12,
                "name": "eval",
                "args": {},
            })
        )
        self.assertFalse(json.loads(reply)["ok"])
        self.assertEqual(self.endpoint.session.state.capture_checkpoint(), before)

    def test_search_forecast_uses_copies_of_all_live_owners(self) -> None:
        session = self.endpoint.session
        self.command("place", definition="onigiri", x=560, depth=400)
        before = (
            session.state.capture_checkpoint(),
            session.room.world.snapshot(),
            session.room.awareness.memory.snapshot(),
        )
        result = session.forecast()
        self.assertLessEqual(len(result), 3)
        self.assertEqual(
            (
                session.state.capture_checkpoint(),
                session.room.world.snapshot(),
                session.room.awareness.memory.snapshot(),
            ),
            before,
        )

    def test_closing_unplayed_games_grants_no_completion_reward(self) -> None:
        for game in (
            "rock_paper_scissors",
            "tic_tac_toe",
            "blackjack",
            "connect_four",
            "mastermind",
            "quiz",
        ):
            with self.subTest(game=game):
                before = self.endpoint.session.state.fun
                self.command("game_open", id=game)
                self.assertEqual(
                    self.command("snapshot")["snapshot"]["game"]["id"], game
                )
                self.command("game_close")
                self.assertEqual(self.endpoint.session.state.fun, before)
                self.assertIsNone(self.command("snapshot")["snapshot"]["game"])

    def test_unshown_dialogue_cannot_complete_from_elapsed_time(self) -> None:
        self.command("care", action="talk")
        player = self.endpoint.session.playback
        first = player.snapshot()
        self.assertTrue(first.text)
        player.advance(1000)
        self.assertEqual(player.snapshot().id, first.id)
        self.assertTrue(player.player.active)
        player.suspend()
        self.assertFalse(player.player.active)

    def test_ground_food_requires_front_contact_before_pickup(self) -> None:
        self.command(
            "settings", auto_walk=False, spontaneous_talk=False, auto_routine=False
        )
        session = self.endpoint.session
        session.state.restore_checkpoint(
            replace(session.state.capture_checkpoint(), satiety=10)
        )
        room = session.room
        point = room.geometry.food_placement(RoomPoint(350, 400))
        room.world.locate_in_room(replace(room.spatial, pet=RoomPoint(339.2, 385.6)))
        instance = self.command(
            "place", definition="apple", x=point.x, depth=point.depth
        )["snapshot"]["objects"][0]["instance_id"]
        original = room.world.get(instance).position
        self.assertFalse(room.environment.at_pickup_contact(point))
        self.advance_until(lambda: room.interaction.phase == "pick_up")
        self.assertEqual(room.position, room.environment.approach_target(point))
        self.assertLess(
            room.geometry.distance(room.position, RoomPoint(400, 300)),
            room.geometry.distance(point, RoomPoint(400, 300)),
        )
        self.assertEqual(room.world.get(instance).state.value, "resting")
        self.assertEqual(room.world.get(instance).position, original)
        self.assertIsNone(room.held_item)
        self.advance_until(lambda: room.world.get(instance).state.value == "pet_held")
        self.assertEqual(room.held_item, "apple")
        self.advance_until(lambda: room.world.get(instance).state.value == "consumed")
        self.command("suspend")
        reopened = create_browser_session(str(self.path))
        self.assertEqual(reopened.session.room.world.snapshot().objects, ())
        self.assertGreater(reopened.session.state.satiety, 10)

    def test_pickup_stations_have_clearance_on_both_floors(self) -> None:
        environment = self.endpoint.session.room.environment
        for point in (
            RoomPoint(500, 400),
            RoomPoint(300, 600),
            RoomPoint(620, 600),
            RoomPoint(400, 1250),
            RoomPoint(400, 400),
        ):
            target = environment.approach_target(point)
            self.assertIsNotNone(target)
            assert target is not None
            self.assertTrue(
                environment.geometry.layout.can_place(
                    target.x, target.depth, environment.geometry.layout.pet_radius
                )
            )
            self.assertEqual(
                environment.geometry.layout.floor(target),
                environment.geometry.layout.floor(point),
            )
            self.assertAlmostEqual(environment.geometry.distance(target, point), 82.3)

    def test_offered_food_uses_real_handover_and_consumes_one_portion(self) -> None:
        session = self.endpoint.session
        session.state.restore_checkpoint(
            replace(session.state.capture_checkpoint(), satiety=30)
        )
        self.command("call", x=530, depth=400)
        self.command("offer", definition="onigiri")
        self.advance_until(
            lambda: any(
                item.state.value == "consumed"
                for item in session.room.world.snapshot().objects
            )
        )
        self.assertGreater(session.state.satiety, 30)
        self.assertEqual(
            sum(
                item.state.value == "consumed"
                for item in session.room.world.snapshot().objects
            ),
            1,
        )

    def test_offered_book_starts_local_reading_and_reuses_its_identity(self) -> None:
        self.command("settings", zodiac_sign="leo", auto_routine=False)
        self.command("call", x=530, depth=400)
        self.command("horoscope")
        session = self.endpoint.session
        self.advance_until(lambda: session.playback.snapshot().story)
        self.assertIsNotNone(session.content)
        assert session.content is not None
        day = session.content.horoscope.today()
        self.assertIsNotNone(day)
        self.command("suspend")
        self.command("resume")
        self.command("horoscope")
        self.assertEqual(
            len([
                item
                for item in session.room.world.snapshot().objects
                if item.definition_id == "horoscope_book"
            ]),
            1,
        )

    def test_existing_food_position_survives_reopen_and_drag_cancel(
        self,
    ) -> None:
        original = self.command("place", definition="apple", x=560, depth=400)[
            "snapshot"
        ]["objects"][0]
        room = self.endpoint.session.room
        room.world.move_in_room(
            original["instance_id"],
            RoomPoint(560, 390),
            0,
            expected_revision=original["revision"],
        )
        self.command("suspend")
        self.endpoint = create_browser_session(str(self.path))
        original = self.command("snapshot")["snapshot"]["objects"][0]
        self.assertEqual(original["position"]["x"], 560)
        self.assertEqual(
            self.endpoint.session.room.spatial.depth_for(original["instance_id"]), 390
        )
        self.command(
            "object_drag_start",
            instance=original["instance_id"],
            revision=original["revision"],
        )
        held = self.command("snapshot")["snapshot"]["objects"][0]
        self.assertEqual(held["state"], "user_held")
        restored = self.command("object_drag_cancel")["snapshot"]["objects"]
        self.assertEqual(len(restored), 1)
        self.assertEqual(restored[0]["instance_id"], original["instance_id"])
        self.assertEqual(restored[0]["position"], original["position"])
        self.assertEqual(restored[0]["state"], "resting")
        self.assertEqual(
            self.endpoint.session.room.spatial.depth_for(original["instance_id"]), 390
        )

    def test_drag_drop_and_suspension_keep_world_identity_and_depth(self) -> None:
        item = self.command("place", definition="apple", x=560, depth=400)["snapshot"][
            "objects"
        ][0]
        self.command(
            "object_drag_start", instance=item["instance_id"], revision=item["revision"]
        )
        moved = self.command("object_drag_drop", x=610, depth=410, offer=False)[
            "snapshot"
        ]["objects"][0]
        self.assertEqual(moved["instance_id"], item["instance_id"])
        expected = self.endpoint.session.room.geometry.food_placement(
            RoomPoint(610, 410),
        )
        self.assertAlmostEqual(moved["position"]["x"], expected.x)
        self.assertEqual(moved["state"], "falling")
        self.advance_until(
            lambda: self.endpoint.session.room.world.get(
                item["instance_id"]
            ).state.value
            == "resting"
        )
        moved = self.command("snapshot")["snapshot"]["objects"][0]
        self.command(
            "object_drag_start",
            instance=moved["instance_id"],
            revision=moved["revision"],
        )
        self.command("suspend")
        reopened = create_browser_session(str(self.path)).session.room
        self.assertEqual(reopened.world.get(item["instance_id"]).state.value, "resting")
        self.assertAlmostEqual(
            reopened.spatial.depth_for(item["instance_id"]), expected.depth
        )

    def test_air_release_uses_world_fall_and_cancel_creates_no_supply(self) -> None:
        self.command("object_drag_start", definition="apple")
        self.command("object_drag_move", x=570, depth=410, height=70, inside=True)
        released = self.command(
            "object_drag_drop", x=570, depth=410, height=70, offer=False
        )["snapshot"]["objects"][0]
        self.assertEqual(
            (released["state"], released["position"]["height"]), ("falling", 70)
        )
        self.wall += 0.1
        falling = self.command("tick")["snapshot"]["objects"][0]
        self.assertGreater(falling["position"]["height"], 0)
        self.assertLess(falling["position"]["height"], 70)
        self.advance_until(
            lambda: self.endpoint.session.room.world.get(
                released["instance_id"]
            ).state.value
            == "resting"
        )
        self.command("object_drag_start", definition="onigiri")
        self.command("object_drag_cancel")
        objects = self.command("snapshot")["snapshot"]["objects"]
        self.assertEqual(
            [
                o["instance_id"]
                for o in objects
                if o["state"] not in ("removed", "consumed")
            ],
            [released["instance_id"]],
        )

    def test_unaccepted_offers_use_food_line_on_timeout_and_suspend(self) -> None:
        room = self.endpoint.session.room
        expected = room.geometry.food_placement(room.position)
        with patch.object(room.interaction, "offer_on_release", return_value=False):
            self.command("offer", definition="apple")
            self.advance_until(
                lambda: room.world.snapshot().objects[0].state.value == "falling",
            )
        first = room.world.snapshot().objects[0]
        assert first.position is not None
        self.assertAlmostEqual(first.position.x, expected.x)
        self.assertAlmostEqual(
            room.spatial.depth_for(first.instance_id), expected.depth
        )
        self.command("offer", definition="cookie")
        self.command("suspend")
        reopened = create_browser_session(str(self.path)).session.room
        second = reopened.world.snapshot().objects[1]
        assert second.position is not None
        self.assertEqual(second.state.value, "resting")
        self.assertAlmostEqual(second.position.x, expected.x)
        self.assertAlmostEqual(
            reopened.spatial.depth_for(second.instance_id), expected.depth
        )

    def test_face_presentation_recognizes_before_release_and_eats_only_after_handover(
        self,
    ) -> None:
        session = self.endpoint.session
        session.state.restore_checkpoint(
            replace(session.state.capture_checkpoint(), satiety=30)
        )
        self.command("settings", spontaneous_talk=False, auto_walk=False)
        self.command("object_drag_start", definition="onigiri")
        token = session.room.drag_instance
        assert token is not None
        self.command(
            "object_drag_move",
            x=500,
            depth=400,
            height=60,
            inside=True,
            face_x=0,
            face_y=0,
        )
        self.advance_until(
            lambda: bool(
                (known := session.room.awareness.known_instance(token)) is not None
                and known.recognized
            )
        )
        self.assertEqual(session.room.world.get(token).state.value, "user_held")
        self.assertLess(session.state.satiety, 31)
        self.command(
            "object_drag_move",
            x=500,
            depth=400,
            height=25,
            inside=True,
            face_x=0,
            face_y=0.28,
        )
        self.wall += 0.1
        ready = self.command("tick")["snapshot"]
        self.assertTrue(ready["drag"]["ready"])
        self.assertEqual(
            (ready["scene"]["action"]["name"], ready["scene"]["action"]["placeholder"]),
            ("hold_item", "idle"),
        )
        self.command("object_drag_drop", x=500, depth=400, height=25, offer=True)
        self.assertEqual(session.room.world.get(token).state.value, "pet_held")
        self.advance_until(
            lambda: session.room.world.get(token).state.value == "consumed"
        )
        self.assertGreater(session.state.satiety, 30)

    def test_furniture_footprints_reject_drop_but_allow_free_ground_in_front(
        self,
    ) -> None:
        session = self.endpoint.session
        self.sequence = 500  # Protocol 6 IDs are monotonic across error probes too.
        before = session.room.world.snapshot()
        rejected = json.loads(
            self.endpoint.dispatch_json(
                json.dumps({
                    "protocol": PROTOCOL_VERSION,
                    "requestId": 500,
                    "name": "place",
                    "args": {"definition": "horoscope_book", "x": 195, "depth": 595},
                })
            )
        )
        self.assertFalse(rejected["ok"])
        self.assertEqual(session.room.world.snapshot().objects, before.objects)
        item = self.command("place", definition="horoscope_book", x=550, depth=400)[
            "snapshot"
        ]["objects"][0]
        self.assertEqual(item["position"]["x"], 550)
        self.assertEqual(session.room.spatial.depth_for(item["instance_id"]), 400)

    def test_room_effects_never_expose_a_dealt_hole_card(self) -> None:
        opening = self.command("game_open", id="blackjack")["snapshot"]
        self.command("game_camera_ready", id=opening["game"]["preparation"]["id"])

        def hole_in_flight() -> bool:
            game = self.endpoint.session.games.snapshot()
            motion = game["props"]["motion"] if game else None
            return bool(motion and motion["kind"] == "dealer" and motion["index"] == 1)

        self.advance_until(hole_in_flight)
        game = self.endpoint.session.games.snapshot()
        assert game is not None
        self.assertIsNone(game["props"]["motion"]["card"])

    def test_petting_finishes_its_pose_even_when_the_dialogue_was_not_seen(
        self,
    ) -> None:
        self.command(
            "settings", auto_walk=False, spontaneous_talk=False, auto_routine=False
        )
        first = self.command("care", action="pet")["snapshot"]
        self.assertEqual(first["scene"]["action"]["name"], "petting")
        self.assertTrue(first["speech"]["text"] or first["speech"]["emote"])
        current = first
        for _ in range(40):
            if current["speech"]["text"]:
                break
            self.wall += 0.25
            current = self.command("tick")["snapshot"]
        self.assertTrue(current["speech"]["text"])
        unseen = current["speech"]["id"]
        for _ in range(50):
            self.wall += 0.2
            current = self.command("tick")["snapshot"]
        self.assertNotEqual(current["scene"]["action"]["name"], "petting")
        self.assertEqual(self.endpoint.session.playback.activity, "idle")
        self.assertTrue(self.endpoint.session.playback.player.active)
        self.assertEqual(current["speech"]["id"], unseen)

    def test_petting_returns_to_a_visible_walk_and_the_finished_route_stays_put(
        self,
    ) -> None:
        self.command(
            "settings", auto_walk=False, spontaneous_talk=False, auto_routine=False
        )
        self.command("care", action="pet")
        self.advance_until(
            lambda: self.endpoint.session.playback.activity == "idle"
            and not self.endpoint.session.playback.player.active
        )
        current = self.command("call", x=550, depth=400)["snapshot"]
        saw_walk = False
        for _ in range(80):
            self.wall += 0.1
            current = self.command("tick")["snapshot"]
            if current["moving"]:
                saw_walk = True
                self.assertEqual(current["scene"]["action"]["name"], "walk")
        self.assertTrue(saw_walk)
        self.assertLess(
            MaisonetteGeometry.distance(
                self.endpoint.session.room.position, RoomPoint(550, 400)
            ),
            0.01,
        )
        self.assertFalse(current["moving"])
        current = self.command("call", x=550, depth=400)["snapshot"]
        self.wall += 0.2
        current = self.command("tick")["snapshot"]
        self.assertFalse(current["moving"])
        self.assertFalse(current["scene"]["action"]["name"].startswith("body-orient-"))

    def test_cosmetic_snack_has_no_food_effects_and_cancels_cleanly(
        self,
    ) -> None:
        session = self.endpoint.session
        before = session.state.capture_checkpoint()
        completed = []
        effects = RoomGameEffects(session.playback)
        effects.finale(False, lambda: completed.append(True))
        session.playback.advance(20)
        self.assertEqual(completed, [True])
        self.assertIsNone(effects.held_item)
        self.assertEqual(session.state.capture_checkpoint(), before)
        self.assertFalse(session.room.world.snapshot().objects)
        effects.finale(True, lambda: completed.append(False))
        effects.close()
        session.playback.advance(20)
        self.assertEqual(completed, [True])
