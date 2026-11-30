"""Supported poses integrate real room routes and existing consumption owners."""

import math
import tempfile
import unittest
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from aiko_pet.application.scene_contracts import ScenePoseRead
from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.frontend.game_preparation import GamePreparation
from aiko_pet.frontend.room_posture import RoomPosture
from aiko_pet.infrastructure.maisonette import load_maisonette
from aiko_pet.world.contracts import ObjectState
from aiko_pet.world.room import RoomPoint


class SeatedAdmissionTests(unittest.TestCase):
    def test_arrival_intro_and_actual_seating_are_all_required(self):
        started, speech = [], []
        preparation = GamePreparation(
            start=started.append,
            stop=lambda: None,
            speak=lambda _, done: speech.append(done),
            require_seat=True,
        )
        identity = preparation.begin("quiz")
        preparation.focus_ready(identity)
        preparation.route_started(identity)
        preparation.arrived(identity, True)
        speech[0](True)
        self.assertEqual(started, [])
        pending = preparation.snapshot()
        assert pending is not None
        self.assertEqual(pending.phase, "seating")
        preparation.seated(identity, True)
        preparation.seated(identity, True)
        self.assertEqual(started, ["quiz"])
        other = preparation.begin("blackjack")
        preparation.seated(identity, True)
        self.assertTrue(preparation.matches(other))

    def test_interrupted_entry_keeps_pose_continuous_and_exit_returns_to_approach(self):
        geometry = load_maisonette()
        posture = RoomPosture(geometry)
        approach = geometry.anchor("sofa")
        posture.enter("sofa", "seat", approach, 0)
        posture.advance(0.2)
        standing = ScenePoseRead(**geometry.layout.pose(approach))
        before = posture.pose(standing, 0)
        eye = posture.eye_height(1.3)
        finished = []
        posture.exit(lambda: finished.append(True))
        self.assertEqual(posture.pose(standing, 0), before)
        self.assertAlmostEqual(posture.eye_height(1.3), eye)
        posture.advance(10)
        self.assertEqual(posture.pose(standing, 0), (standing, 0))
        self.assertEqual(finished, [True])


class SupportedRoomTests(unittest.TestCase):
    def setUp(self):
        self.folder = self.enterContext(tempfile.TemporaryDirectory())
        self.path = Path(self.folder) / "isolated.sqlite3"
        self.wall = datetime(2026, 11, 30, 12).timestamp()
        self.enterContext(patch("time.time", side_effect=lambda: self.wall))
        self.enterContext(patch("time.monotonic", return_value=1000.0))
        self.session = create_browser_session(str(self.path)).session
        self.session.execute(
            "settings",
            {
                "auto_walk": False,
                "auto_routine": False,
                "spontaneous_talk": False,
            },
        )

    def preparing(self):
        pending = self.session.preparation.snapshot()
        assert pending is not None
        return pending

    def supported(self):
        pose = self.session.posture.snapshot()
        assert pose is not None
        return pose

    def step(self, *, acknowledge=True):
        self.wall += 0.25
        self.session.tick()
        snapshot = self.session.snapshot()
        if acknowledge and snapshot["speech"]["text"]:
            self.session.playback.acknowledge(snapshot["speech"]["id"])
        return snapshot

    def test_manual_daytime_sleep_routes_to_bed_and_restores_without_entry(self):
        session = self.session
        initial = session.room.position
        session.care("sleep")
        self.assertFalse(session.state.sleeping)
        self.assertEqual(session.room.position, initial)
        snapshot = session.snapshot()
        for _ in range(600):
            snapshot = self.step()
            if session.state.sleeping:
                break
        self.assertTrue(session.state.sleeping)
        self.assertEqual(session.room.position, session.room.geometry.anchor("bed"))
        self.assertEqual(snapshot["scene"]["posture"]["phase"], "active")
        self.assertEqual(snapshot["scene"]["position"]["floor"], 1)
        before = session.state.sleep_episode
        session.suspend()
        restored = create_browser_session(str(self.path)).session
        self.assertTrue(restored.state.sleeping)
        self.assertEqual(restored.state.sleep_episode.started, before.started)
        restored_pose = restored.posture.snapshot()
        assert restored_pose is not None
        self.assertEqual(restored_pose.phase, "active")
        self.assertEqual(restored.room.position, restored.room.geometry.anchor("bed"))

    def test_exhausted_automatic_bed_route_is_not_blocked_by_low_energy(self):
        session = self.session
        self.wall = datetime(2026, 11, 30, 23, 30).timestamp()
        session._last_tick = self.wall
        session.state.anchor_live_session(self.wall)
        session.clock.consume(wall_time=self.wall)
        session.settings.auto_routine = True
        session.state.restore_checkpoint(
            replace(
                session.state.capture_checkpoint(),
                energy=3,
                satiety=80,
            )
        )
        saw_route = False
        for _ in range(600):
            self.step()
            saw_route |= session.room.moving
            if session.state.sleeping:
                break
        self.assertTrue(saw_route)
        self.assertTrue(session.state.sleeping)
        self.assertTrue(session.posture.is_active("bed"))

    def test_game_remains_seated_until_close_then_returns_to_safe_approach(self):
        session = self.session
        session.execute("game_open", {"id": "quiz"})
        identity = self.preparing().id
        session.execute("game_camera_ready", {"id": identity})
        saw_enter = False
        for _ in range(600):
            self.step()
            pose = session.posture.snapshot()
            if pose and pose.phase == "enter":
                saw_enter = True
                self.assertIsNone(session.games.sequence)
            if session.games.sequence is not None:
                break
        self.assertTrue(saw_enter)
        self.assertIsNotNone(session.games.sequence)
        self.assertTrue(session.posture.is_active("seat"))
        position = session.room.position
        self.assertTrue(
            session.room.geometry.layout.can_place(
                position.x,
                position.depth,
                session.room.geometry.layout.pet_radius,
            )
        )
        session.execute("game_close", {})
        self.assertEqual(self.supported().phase, "exit")
        for _ in range(8):
            self.step()
        self.assertFalse(session.posture.active)
        self.assertEqual(session.room.position, position)

    def test_consumption_subject_keeps_exact_instance_after_commit_and_reload(self):
        session = self.session
        far = session.room.geometry.accessible(RoomPoint(300, 1400))
        other = session.room.place("onigiri", far)
        session.state.restore_checkpoint(
            replace(
                session.state.capture_checkpoint(),
                satiety=30,
            )
        )
        session.execute("offer", {"definition": "onigiri"})
        snapshot = session.snapshot()
        subject = None
        for _ in range(600):
            snapshot = self.step()
            subject = snapshot["scene"]["action"]["subject"]
            if subject and subject["use"] == "eat":
                break
        assert subject is not None
        self.assertEqual(subject["definition_id"], "onigiri")
        self.assertEqual(subject["kind"], "world")
        self.assertNotEqual(subject["instance_id"], other)
        items = {item["instance_id"]: item for item in snapshot["objects"]}
        self.assertEqual(items[subject["instance_id"]]["state"], "consumed")
        session.suspend()
        next_id = session.room.world.snapshot().next_instance_id
        satiety = session.state.satiety
        restored = create_browser_session(str(self.path)).session
        objects = restored.room.world.snapshot().objects
        self.assertNotIn(subject["instance_id"], {item.instance_id for item in objects})
        self.assertEqual(restored.room.world.snapshot().next_instance_id, next_id)
        self.assertEqual(restored.state.satiety, satiety)
        self.assertEqual(restored.snapshot()["scene"]["action"]["subject"], None)

    def test_pause_and_cancel_do_not_replay_pending_seating(self):
        session = self.session
        session.execute("game_open", {"id": "quiz"})
        identity = self.preparing().id
        session.execute("game_camera_ready", {"id": identity})
        for _ in range(600):
            self.step()
            pose = session.posture.snapshot()
            if pose and pose.phase == "enter":
                break
        session.suspend()
        session.resume()
        session.preparation.seated(identity, True)
        self.assertFalse(session.posture.active)
        self.assertIsNone(session.games.sequence)

    def test_switching_games_exits_old_seat_and_admits_new_sequence(self):
        session = self.session
        for game in ("quiz", "blackjack"):
            session.execute("game_open", {"id": game})
            identity = self.preparing().id
            session.execute("game_camera_ready", {"id": identity})
            for _ in range(600):
                self.step()
                if session.games.sequence is not None:
                    break
            self.assertIsNotNone(session.games.sequence)
            self.assertTrue(session.posture.is_active("seat"))

    def test_wake_returns_to_approach_before_a_new_walk(self):
        session = self.session
        session.care("sleep")
        for _ in range(600):
            self.step()
            if session.state.sleeping:
                break
        session.care("sleep")
        self.assertFalse(session.state.sleeping)
        target = session.room.geometry.layout.spawn
        approach = session.room.position
        session.execute("call", {"x": target.x, "depth": target.depth})
        self.assertEqual(self.supported().phase, "exit")
        self.assertEqual(session.room.position, approach)
        for _ in range(600):
            self.step()
            if session.room.position == target:
                break
        self.assertEqual(session.room.position, target)
        self.assertFalse(session.posture.active)

    def test_drink_uses_shared_consumption_once_with_typed_drinking_presentation(self):
        session = self.session
        session.state.restore_checkpoint(
            replace(
                session.state.capture_checkpoint(),
                energy=30,
                satiety=80,
            )
        )
        with patch.object(
            session.room.consumption, "commit", wraps=session.room.consumption.commit
        ) as consumed:
            session.execute("offer", {"definition": "energy_drink"})
            seen = None
            for _ in range(600):
                snapshot = self.step()
                subject = snapshot["scene"]["action"]["subject"]
                if subject and subject["use"] == "drink":
                    seen = subject
                if seen and not session.room.interaction.active:
                    break
            assert seen is not None
            self.assertEqual(seen["definition_id"], "energy_drink")
            self.assertEqual(consumed.call_count, 1)

    def test_sleep_settles_held_food_before_bed_route_without_consuming_it(self):
        session = self.session
        session.state.restore_checkpoint(
            replace(
                session.state.capture_checkpoint(),
                satiety=10,
            )
        )
        instance = session.room.place("apple", RoomPoint(600, 400))
        for _ in range(200):
            self.step()
            if session.room.world.get(instance).state == ObjectState.PET_HELD:
                break
        self.assertEqual(session.room.world.get(instance).state, ObjectState.PET_HELD)
        session.care("sleep")
        for _ in range(600):
            self.step()
            if session.state.sleeping:
                break
        self.assertTrue(session.state.sleeping)
        self.assertEqual(session.room.world.get(instance).state, ObjectState.RESTING)
        self.assertLess(session.state.satiety, 11)

    def test_existing_book_callback_exposes_open_and_cancelled_closed_states(self):
        session = self.session
        session.execute("settings", {"zodiac_sign": "leo"})
        session.execute("horoscope", {})
        observed = set()
        instance = None
        for _ in range(600):
            snapshot = self.step()
            subject = snapshot["scene"]["action"]["subject"]
            if subject and subject["definition_id"] == "horoscope_book":
                instance = subject["instance_id"]
                observed.add(subject["visual_state"])
                if subject["visual_state"] == "open_reading":
                    break
        self.assertTrue({"half_open", "open_reading"} <= observed)
        assert session.content is not None
        before = session.content.horoscope.history
        session.care("talk")
        self.assertEqual(session.content.book_pose, "carry_closed")
        snapshot = session.snapshot()
        subject = snapshot["scene"]["action"]["subject"]
        assert subject is not None
        self.assertEqual(subject["visual_state"], "carry_closed")
        self.assertEqual(subject["instance_id"], instance)
        self.assertEqual(session.content.horoscope.history, before)

    def test_put_down_subject_identifies_exact_future_floor_origin(self):
        session = self.session
        session.state.restore_checkpoint(
            replace(
                session.state.capture_checkpoint(),
                satiety=10,
            )
        )
        point = session.room.geometry.accessible(RoomPoint(620, 1400))
        session.room.world.locate_in_room(replace(session.room.spatial, pet=point))
        instance = session.room.place("apple", RoomPoint(600, 1400))
        original_floor = session.room.environment.object_point(instance)
        assert original_floor is not None
        for _ in range(200):
            self.step()
            if session.room.world.get(instance).state == ObjectState.PET_HELD:
                break
        self.assertEqual(session.room.world.get(instance).state, ObjectState.PET_HELD)
        session.care("talk")
        target = None
        for _ in range(100):
            snapshot = self.step()
            action = snapshot["scene"]["action"]
            if action["name"] == "put_down":
                target = action["subject"]["position"]
                self.assertIsNotNone(target)
                root = snapshot["scene"]["position"]
                self.assertAlmostEqual(
                    math.hypot(target["x"] - root["x"], target["z"] - root["z"]),
                    0.823,
                )
            item = session.room.world.get(instance)
            if target is not None and item.state == ObjectState.RESTING:
                assert item.position is not None
                actual = session.room.geometry.layout.pose(
                    RoomPoint(
                        item.position.x, session.room.spatial.depth_for(instance)
                    ),
                    item.position.height,
                )
                self.assertEqual(target, actual)
                self.assertEqual(target["floor"], 1)
                self.assertEqual(
                    target, session.room.geometry.layout.pose(original_floor),
                )
                return
        self.fail("No exact floor target was retained through put-down")

    def test_ground_pickup_turns_toward_item_before_start_and_waits_for_turn_ack(self):
        session = self.session
        session.execute("avatar_ready", {"turns": True})
        instance = session.room.place("apple", RoomPoint(600, 400))
        contact_turn = None
        for _ in range(300):
            snapshot = self.step()
            turn = snapshot["scene"]["turn"]
            point = session.room.environment.object_point(instance)
            assert point is not None
            if turn and session.room.environment.at_pickup_contact(point):
                contact_turn = turn
                break
            if turn:
                session.execute("orientation_ready", {"id": turn["id"]})
        assert contact_turn is not None
        for _ in range(4):
            snapshot = self.step()
            self.assertEqual(snapshot["scene"]["turn"]["id"], contact_turn["id"])
            self.assertNotEqual(snapshot["scene"]["action"]["name"], "pick_up")
            self.assertEqual(
                session.room.world.get(instance).state, ObjectState.RESTING
            )
        session.execute("orientation_ready", {"id": contact_turn["id"] + 100})
        self.assertIsNotNone(session.room.orientation.current)
        session.execute("orientation_ready", {"id": contact_turn["id"]})
        for _ in range(10):
            snapshot = self.step()
            if snapshot["scene"]["action"]["name"] == "pick_up":
                scene = snapshot["scene"]
                target = scene["action"]["subject"]["position"]
                dx, dz = (
                    target["x"] - scene["position"]["x"],
                    target["z"] - scene["position"]["z"],
                )
                forward = math.sin(scene["heading"]), -math.cos(scene["heading"])
                self.assertAlmostEqual(
                    (forward[0] * dx + forward[1] * dz) / math.hypot(dx, dz), 1
                )
                return
        self.fail("Pickup did not begin after its matching facing acknowledgement")

    def test_blocked_put_down_retains_custody_until_floor_contact_is_available(self):
        session = self.session
        session.state.restore_checkpoint(
            replace(
                session.state.capture_checkpoint(),
                satiety=10,
            )
        )
        instance = session.room.place("apple", RoomPoint(600, 400))
        for _ in range(200):
            self.step()
            if session.room.world.get(instance).state == ObjectState.PET_HELD:
                break
        self.assertEqual(session.room.world.get(instance).state, ObjectState.PET_HELD)
        with patch.object(
            session.room.environment, "put_down_target", return_value=None
        ):
            session.care("talk")
            for _ in range(20):
                self.step()
            self.assertEqual(
                session.room.world.get(instance).state, ObjectState.PET_HELD
            )
            self.assertLess(session.state.satiety, 11)
        for _ in range(100):
            self.step()
            if session.room.world.get(instance).state == ObjectState.RESTING:
                break
        self.assertEqual(session.room.world.get(instance).state, ObjectState.RESTING)
        self.assertEqual(len(session.room.world.snapshot().objects), 1)
