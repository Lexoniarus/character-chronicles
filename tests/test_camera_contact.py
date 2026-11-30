"""Camera greetings use Core emotions and never masquerade as petting/clicks."""

import tempfile
import unittest
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from unittest.mock import PropertyMock, patch

from aiko_pet.application.camera_contact import CameraContactCoordinator
from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.pet.animation.expression import Expression
from aiko_pet.pet.emotions import EmotionalComposition, EmotionalState
from aiko_pet.pet.mind.dialogue_context import FriendshipStage
from aiko_pet.pet.routine import context_at


class CameraAdmissionTests(unittest.TestCase):
    def test_approach_rearms_only_after_five_seconds_away_and_cooldown(self) -> None:
        contact = CameraContactCoordinator()
        self.assertTrue(contact.admit(True, now=0, available=True))
        self.assertFalse(contact.admit(True, now=130, available=True))
        self.assertFalse(contact.admit(False, now=131, available=True))
        self.assertFalse(contact.admit(True, now=135, available=True))
        self.assertFalse(contact.admit(False, now=136, available=True))
        self.assertTrue(contact.admit(True, now=141, available=True))
        contact.admit(False, now=142, available=True)
        self.assertFalse(contact.admit(True, now=150, available=True))

    def test_busy_entry_is_consumed_and_not_queued(self) -> None:
        contact = CameraContactCoordinator()
        self.assertFalse(contact.admit(True, now=0, available=False))
        self.assertFalse(contact.admit(True, now=10, available=True))
        contact.admit(False, now=11, available=True)
        self.assertTrue(contact.admit(True, now=16, available=True))


class CameraGreetingTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = 1000.0
        self.wall = datetime(2026, 11, 24, 12).timestamp()
        self.enterContext(patch("time.time", side_effect=lambda: self.wall))
        self.enterContext(patch("time.monotonic", side_effect=lambda: self.now))
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.session = create_browser_session(
            str(Path(folder) / "test.sqlite3")
        ).session
        self.session.settings.auto_walk = False
        self.session.settings.auto_routine = False
        self.session.settings.spontaneous_talk = True
        self.session.room.locomotion.rest(0)
        self.addCleanup(self.session.playback.suspend)
        self.addCleanup(self.session.games.close)

    def test_greeting_uses_real_speech_and_has_no_care_or_click_effects(self) -> None:
        self.session.tick()
        state = self.session.state.capture_checkpoint()
        revision = self.session.revision.value
        self.session.execute("camera_attention", {"near": True})
        speech = self.session.playback.snapshot()
        self.assertTrue(speech.text)
        self.assertEqual(self.session.playback.player.event, "camera_approach")
        self.assertEqual(self.session.playback.activity, "idle")
        self.assertEqual(self.session.state.capture_checkpoint(), state)
        self.assertEqual(self.session.revision.value, revision)
        self.assertFalse(self.session.mind.clicks)
        self.session.execute("camera_attention", {"near": True})
        self.assertEqual(self.session.playback.snapshot().id, speech.id)

    def test_every_emotion_and_friendship_stage_has_matching_copy_and_expression(
        self,
    ) -> None:
        mind = self.session.mind
        context = context_at(self.wall)
        expected = {
            EmotionalState.IRRITATED: Expression.FIRM,
            EmotionalState.CROWDED: Expression.FIRM,
            EmotionalState.FRUSTRATED: Expression.FIRM,
            EmotionalState.DOWNCAST: Expression.DOWNCAST,
            EmotionalState.LONELY: Expression.DOWNCAST,
            EmotionalState.SUBDUED: Expression.DOWNCAST,
            EmotionalState.TENSE: Expression.WORRIED,
            EmotionalState.CALM: Expression.NEUTRAL,
            EmotionalState.RESERVED: Expression.NEUTRAL,
            EmotionalState.AMBIVALENT: Expression.NEUTRAL,
        }
        for level in (1, 3, 6, 9):
            base = mind.dialogue_context(self.session.state, context, self.now)
            for feeling in EmotionalState:
                with self.subTest(level=level, feeling=feeling):
                    dialogue = replace(
                        base,
                        emotions=EmotionalComposition(feeling),
                        stage=FriendshipStage.from_level(level),
                    )
                    with patch.object(mind, "dialogue_context", return_value=dialogue):
                        reaction = mind.select_camera_contact(
                            self.session.state, context, self.now
                        )
                    self.assertIsNotNone(reaction)
                    assert reaction is not None
                    self.assertEqual(reaction.event, "camera_approach")
                    self.assertEqual(
                        reaction.expression, expected.get(feeling, Expression.POSITIVE)
                    )

    def test_suppressed_entries_do_not_interrupt_or_replay(self) -> None:
        self.session.playback.start_action("petting", 2)
        action = self.session.playback.action_id
        self.session.execute("camera_attention", {"near": True})
        self.assertEqual(self.session.playback.action_id, action)
        self.assertFalse(self.session.playback.snapshot().text)
        self.session.playback.cancel_action()
        self.session.execute("camera_attention", {"near": True})
        self.assertFalse(self.session.playback.snapshot().text)

    def test_pause_and_disabled_comments_suppress_greeting_and_validate_input(
        self,
    ) -> None:
        self.session.time_source.pause()
        self.session.execute("camera_attention", {"near": True})
        self.assertFalse(self.session.playback.snapshot().text)
        self.session.time_source.resume()
        self.session.execute("camera_attention", {"near": False})
        self.now += 6
        self.session.settings.spontaneous_talk = False
        self.session.execute("camera_attention", {"near": True})
        self.assertFalse(self.session.playback.snapshot().text)
        with self.assertRaises(ValueError):
            self.session.execute("camera_attention", {"near": "yes"})

    def test_busy_world_game_sleep_and_speech_do_not_select_a_greeting(self) -> None:
        session = self.session
        blockers = [
            patch.object(session.room, "moving", True),
            patch.object(session, "game_snapshot", {"id": "quiz"}),
            patch.object(session, "_suspended", True),
            patch.object(
                type(session.state),
                "sleeping",
                new_callable=PropertyMock,
                return_value=True,
            ),
            patch.object(
                type(session.preparation),
                "active",
                new_callable=PropertyMock,
                return_value=True,
            ),
            patch.object(
                type(session.room.interaction),
                "active",
                new_callable=PropertyMock,
                return_value=True,
            ),
            patch.object(
                type(session.playback.player),
                "active",
                new_callable=PropertyMock,
                return_value=True,
            ),
        ]
        for blocker in blockers:
            session.camera_contact = CameraContactCoordinator()
            with blocker, patch.object(session.mind, "select_camera_contact") as select:
                session._camera_attention(True)
                select.assert_not_called()
