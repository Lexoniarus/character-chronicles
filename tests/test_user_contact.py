"""Contact keeps route intent and does not confuse sight with ongoing presence."""

import math
import tempfile
import unittest
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from aiko_pet.application.camera_contact import CameraContactCoordinator
from aiko_pet.application.user_observation import UserObservation
from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.frontend.room_orientation import RoomOrientation
from aiko_pet.world.room import RoomPoint


class UserContactTests(unittest.TestCase):
    def setUp(self) -> None:
        self.contact = CameraContactCoordinator()

    def observe(self, now: float, distance: float, *, visible: bool = True) -> None:
        self.contact.observation = UserObservation(0, 1.45, -distance, visible)
        self.contact.update(
            now=now, position=(0, 0, 0), heading=0,
            house=(-4, 4, -4, 4, 5.1), awake=True,
        )

    def test_notice_and_stop_have_independent_distances_and_delays(self) -> None:
        self.observe(0, 5)
        self.observe(0.1, 5)
        self.assertEqual(self.contact.phase, "noticed")
        self.assertFalse(self.contact.holds_movement(0.1))
        self.observe(0.2, 2)
        self.assertEqual(self.contact.phase, "noticed")
        self.observe(0.36, 2)
        self.assertEqual(self.contact.phase, "engaged")
        self.assertTrue(self.contact.holds_movement(0.36))

    def test_contact_survives_looking_away_and_releases_outside_house(self) -> None:
        self.observe(0, 2)
        self.observe(0.1, 2)
        self.observe(0.3, 2)
        self.observe(1, -8, visible=False)
        self.assertEqual(self.contact.phase, "engaged")
        self.observe(2, 12, visible=False)
        self.observe(2.7, 12, visible=False)
        self.assertTrue(self.contact.holds_movement(2.7))
        self.observe(2.8, 12, visible=False)
        self.assertEqual(self.contact.phase, "unnoticed")
        self.assertTrue(self.contact.holds_movement(3.2))
        self.assertFalse(self.contact.holds_movement(3.31))

    def test_invalid_coordinates_cannot_cross_the_bridge(self) -> None:
        for value in (True, float("nan"), float("inf"), "2", None):
            with self.subTest(value=value), self.assertRaises(ValueError):
                UserObservation.from_values({"x": value, "y": 1, "z": 2,
                                             "visible": True})

    def test_turn_completion_is_bound_to_the_current_identity(self) -> None:
        orientation = RoomOrientation()
        orientation.enabled = True
        self.assertTrue(orientation.request(math.pi / 2, 0, navigation=True))
        assert orientation.current is not None
        identity = orientation.current.id
        self.assertIsNone(orientation.complete(identity + 1))
        self.assertEqual(orientation.complete(identity), math.pi / 2)
        self.assertIsNone(orientation.complete(identity))
        orientation.request(math.pi, 0, navigation=False)
        orientation.cancel()
        self.assertIsNone(orientation.complete(identity))

    def test_contact_has_no_implicit_care_or_greeting_reward(self) -> None:
        self.observe(0, 2)
        self.observe(0.1, 2)
        self.observe(0.3, 2)
        snapshot = self.contact.snapshot(available=False)
        assert snapshot is not None
        self.assertEqual(snapshot.phase, "engaged")
        self.assertFalse(snapshot.available)
        self.assertFalse(self.contact.admit(True, now=0.3, available=False))


class UserContactSessionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = 1000.0
        self.wall = datetime(2026, 11, 26, 12).timestamp()
        self.enterContext(patch("time.time", side_effect=lambda: self.wall))
        self.enterContext(patch("time.monotonic", side_effect=lambda: self.now))
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.session = create_browser_session(str(Path(folder) / "test.db")).session
        self.session.settings.auto_walk = False
        self.session.settings.auto_routine = False
        self.session.settings.spontaneous_talk = False
        self.addCleanup(self.session.playback.suspend)

    def step(self, seconds: float) -> None:
        self.now += seconds
        self.wall += seconds
        self.session.tick()

    def approach(self) -> None:
        room = self.session.room
        pose = room.geometry.layout.pose(room.position)
        yaw = math.pi - room.environment.heading
        self.session.execute("camera_observation", {
            "x": pose["x"] + 2 * math.sin(yaw), "y": pose["elevation"] + 1.45,
            "z": pose["z"] + 2 * math.cos(yaw), "visible": True,
        })
        self.step(0.1)
        self.step(0.2)

    def test_near_user_holds_and_then_resumes_the_same_ordinary_route(self) -> None:
        room = self.session.room
        room.call(room.geometry.accessible(RoomPoint(700, 700)))
        self.step(0.1)
        goal = room.movement.goal
        self.assertIsNotNone(goal)
        self.approach()
        self.assertEqual(self.session.camera_contact.phase, "engaged")
        stopped = room.position
        self.step(0.4)
        self.assertEqual(room.position, stopped)
        self.assertEqual(room.movement.goal, goal)
        self.assertFalse(room.moving)
        self.session.execute("camera_observation", {
            "x": 50, "y": 1.45, "z": 50, "visible": False,
        })
        self.step(0.8)
        self.step(0.6)
        self.assertNotEqual(room.position, stopped)
        self.assertEqual(room.movement.goal, goal)

    def test_disabling_comments_does_not_disable_contact(self) -> None:
        self.approach()
        self.assertEqual(self.session.camera_contact.phase, "engaged")
        self.assertEqual(self.session.playback.snapshot().text, "")
        with patch.object(self.session.room, "game_open", return_value=True):
            self.assertFalse(self.session.room.contact_interruptible)

    def test_new_urgent_need_is_assessed_while_an_ordinary_route_is_held(self) -> None:
        room = self.session.room
        room.call(room.geometry.accessible(RoomPoint(700, 700)))
        self.step(0.1)
        self.approach()
        self.assertTrue(room.contact_interruptible)
        self.assertIsNone(room.awareness.intentions.goal)
        state = self.session.state
        state.restore_checkpoint(replace(state.capture_checkpoint(), satiety=10))
        with patch.object(
            room.behavior, "observe", wraps=room.behavior.observe
        ) as read:
            self.step(0.1)
        self.assertFalse(room.contact_interruptible)
        read.assert_called_once()
        facts = read.call_args.kwargs["facts"]
        self.assertFalse(facts.character_action_busy)
        self.assertFalse(facts.user_action_pending)

    def test_audio_end_advances_only_its_own_current_text(self) -> None:
        from aiko_pet.pet.mind.catalog import Reaction

        playback = self.session.playback
        playback.set_external_speech(True)
        playback.speak(Reaction.spoken("test", "Hallo Welt.", "idle", "talk"))
        current = playback.snapshot()
        playback.acknowledge(current.id)
        playback.advance(10)
        self.assertEqual(playback.snapshot().id, current.id)
        playback.speech_event(current.id - 1, "ended")
        self.assertEqual(playback.snapshot().text, current.text)
        playback.speech_event(current.id, "ended")
        self.assertEqual(playback.snapshot().text, "")
