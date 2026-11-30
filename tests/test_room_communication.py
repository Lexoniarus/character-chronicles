"""Real room speech/game selections, expression lifetimes and action isolation."""

import tempfile
import unittest
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from unittest.mock import PropertyMock, patch

from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.frontend.playback import PlaybackOutcome
from aiko_pet.frontend.room_communication import communication_reaction
from aiko_pet.games.contracts import GameId
from aiko_pet.games.rock_paper_scissors import Move
from aiko_pet.pet.animation.expression import Expression
from aiko_pet.pet.interaction_events import SocialCompletion
from aiko_pet.pet.mind.catalog import Reaction
from aiko_pet.pet.mind.object_intentions import ObjectGoal
from aiko_pet.pet.mind.object_knowledge import ObjectKnowledge
from aiko_pet.pet.mind.reaction_sequence import Cue
from aiko_pet.world.room import RoomPoint


class RoomCommunicationTests(unittest.TestCase):
    def test_optional_dismissal_never_earns_presentation_or_social_credit(self):
        player = self.session.playback
        outcomes = []
        reaction = replace(
            Reaction.spoken("test", "Nicht gehört.", "idle", "talk"),
            completed_social=SocialCompletion("chat"),
        )
        player.set_external_speech(True)
        with (
            patch.object(player.player, "_social_completed") as social,
            patch.object(player, "_text_presented") as presented,
        ):
            player.speak(
                reaction, completed=outcomes.append, require_presentation=False,
            )
            identity = player.snapshot().id
            player.speech_event(identity, "cancelled")
            player.speech_event(identity, "ended")
            player.speech_event(identity, "cancelled")
            player.advance(20)
            social.assert_not_called()
            presented.assert_not_called()
        self.assertEqual(outcomes, [PlaybackOutcome.DISMISSED])
        self.assertEqual(player.snapshot().text, "")

    def test_dismissing_comments_clears_the_queue_without_cancelling_other_work(self):
        player = self.session.playback
        outcomes = []
        player.set_external_speech(True)
        player.speak(
            Reaction("test", (Cue("emote", "question", 1000),), "idle", "talk"),
            completed=outcomes.append, require_presentation=False,
        )
        player.comment("Alt.", 1000)
        identity = player.snapshot().id
        player.comment("Nicht nachholen.", 1000)
        player.speech_event(identity, "cancelled")
        self.assertTrue(player.player.active)
        self.assertEqual(player.snapshot().text, "")
        player.advance(2)
        self.assertEqual(outcomes, [PlaybackOutcome.COMPLETED])
        self.assertEqual(player.snapshot().text, "")

    def setUp(self) -> None:
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(
            patch(
                "time.time",
                return_value=datetime(
                    2026,
                    11,
                    10,
                    12,
                ).timestamp(),
            )
        )
        self.enterContext(patch("time.monotonic", return_value=1000.0))
        endpoint = create_browser_session(str(Path(folder) / "test.sqlite3"))
        self.session = endpoint.session
        self.session.settings.auto_walk = False
        self.session.settings.auto_routine = False
        self.session.settings.spontaneous_talk = False
        self.session.room.locomotion.rest(0)
        self.addCleanup(self.session.playback.suspend)
        self.addCleanup(self.session.games.close)

    def test_spoken_comments_and_emotes_do_not_cut_each_other_or_stop_game_time(
        self,
    ) -> None:
        player = self.session.playback
        player.set_external_speech(True)
        player.comment("Guten Tag!", 450)
        first = player.snapshot()
        marker = []
        player.schedule(900, lambda: marker.append("round revealed"))
        player.comment("Eine weitere Runde?", 450)
        player.emote("star", 600)
        player.advance(12)
        self.assertEqual(marker, ["round revealed"])
        self.assertEqual(player.snapshot().id, first.id)
        self.assertEqual(player.snapshot().text, first.text)
        player.speech_event(first.id - 1, "ended")
        self.assertEqual(player.snapshot().id, first.id)
        player.speech_event(first.id, "ended")
        second = player.snapshot()
        self.assertEqual(second.text, "Eine weitere Runde?")
        player.speech_event(first.id, "ended")
        self.assertEqual(player.snapshot().id, second.id)
        player.speech_event(second.id, "ended")
        self.assertEqual(player.snapshot().text, "")

    def test_audio_failure_returns_game_comment_to_readable_text_expiry(self) -> None:
        player = self.session.playback
        player.set_external_speech(True)
        player.comment("Eine weitere Runde?", 1200)
        current = player.snapshot()
        player.advance(10)
        player.speech_event(current.id, "failed")
        player.advance(0.8)
        self.assertEqual(player.snapshot().text, current.text)
        player.advance(0.5)
        self.assertEqual(player.snapshot().text, "")

    def test_enabling_voice_holds_existing_text_until_the_audio_finishes(self) -> None:
        player = self.session.playback
        player.comment("Hallo Welt.", 450)
        current = player.snapshot()
        player.set_external_speech(True)
        player.advance(10)
        self.assertEqual(player.snapshot().text, current.text)
        self.assertTrue(player.snapshot().external)
        player.speech_event(current.id, "ended")
        self.assertEqual(player.snapshot().text, "")

    def test_leaving_range_discards_current_speech_without_successful_completion(
        self,
    ) -> None:
        player = self.session.playback
        completed = []
        player.set_external_speech(True)
        player.speak(Reaction.spoken("test", "Hallo Welt.", "idle", "talk"),
                     completed=completed.append)
        identity = player.snapshot().id
        player.speech_event(identity, "started")
        self.assertFalse(player._unshown)
        player.speech_event(identity, "cancelled")
        player.speech_event(identity, "ended")
        self.assertEqual(completed, [PlaybackOutcome.CANCELLED])
        self.assertEqual(player.snapshot().text, "")

    def test_dismissing_a_text_only_comment_does_not_cancel_the_game_round(
        self,
    ) -> None:
        player = self.session.playback
        self.session.games.open(GameId.ROCK_PAPER_SCISSORS, welcome=False)
        flow = self.session.games.sequence
        flow.choose(Move.ROCK)
        player.advance(0.6)
        identity = player.snapshot().id
        player.speech_event(identity, "cancelled")
        self.assertEqual(player.snapshot().text, "")
        player.advance(8)
        self.assertEqual(flow.score.games, 1)
        self.assertFalse(flow.busy)

    def test_rps_speaks_one_countdown_and_reveals_without_waiting_for_its_audio(
        self,
    ) -> None:
        self.session.playback.set_external_speech(True)
        self.session.games.open(GameId.ROCK_PAPER_SCISSORS, welcome=False)
        flow = self.session.games.sequence
        flow.choose(Move.ROCK)
        self.session.playback.advance(0.6)
        countdown = self.session.playback.snapshot()
        self.assertEqual(countdown.text, "Schere … Stein … Papier!")
        self.session.playback.advance(8)
        self.assertFalse(flow.busy)
        self.assertEqual(flow.score.games, 1)
        self.assertEqual(self.session.playback.snapshot().id, countdown.id)
        self.session.playback.speech_event(countdown.id, "ended")
        result = self.session.playback.snapshot()
        self.assertTrue(result.text)
        self.assertNotEqual(result.text, countdown.text)
        self.session.games.close()
        self.session.playback.speech_event(result.id, "ended")
        self.assertEqual(self.session.playback.snapshot().text, "")

    def test_old_speech_gestures_keep_the_selected_v3_emotion_and_return_to_idle(
        self,
    ) -> None:
        player = self.session.playback
        for animation, expression in (
            ("waiting", Expression.WORRIED),
            ("waving", Expression.DOWNCAST),
            ("waving-greeting", Expression.POSITIVE),
            ("jumping", Expression.POSITIVE),
            ("failed", Expression.FIRM),
            ("review", Expression.QUESTIONING),
        ):
            with self.subTest(animation=animation):
                reaction = Reaction(
                    "test",
                    (Cue.text("Ich sehe mich ein wenig um."),),
                    animation,
                    "quiet_alone",
                    expression=expression,
                )
                player.speak(reaction, require_presentation=False)
                self.assertEqual(player.activity, "idle")
                self.assertEqual(
                    self.session.snapshot()["scene"]["face"]["preset"],
                    expression.value,
                )
                self.assertEqual(reaction.animation, animation)
                player.advance(30)
                self.assertEqual(
                    self.session.snapshot()["scene"]["action"]["name"], "rest-neutral"
                )
                self.assertIsNone(player.expression)

    def test_missing_waiting_intent_stays_neutral_and_text_is_not_lost(self) -> None:
        player = self.session.playback
        player.speak(
            Reaction.spoken(
                "quiet",
                "Ich habe Zeit für eine kleine Runde über meinen Platz.",
                "waiting",
                "quiet_alone",
            ),
            require_presentation=False,
        )
        self.assertEqual(player.expression, Expression.NEUTRAL)
        self.assertEqual(player.activity, "idle")
        self.assertIn("kleine Runde", player.snapshot().text)

    def test_expression_starts_at_its_authored_beat_and_cancel_clears_it(self) -> None:
        player = self.session.playback
        player.speak(
            Reaction(
                "timed",
                (Cue("emote", "question", 500), Cue.text("Was ist da los?")),
                "waiting",
                "quiet_alone",
                expression=Expression.QUESTIONING,
                expression_at=1,
            ),
            require_presentation=False,
        )
        self.assertIsNone(player.expression)
        self.assertEqual(player.activity, "idle")
        player.advance(0.5)
        self.assertEqual(player.expression, Expression.QUESTIONING)
        player.player.cancel()
        self.assertIsNone(player.expression)
        player.advance(30)
        self.assertEqual(
            self.session.snapshot()["scene"]["action"]["name"], "rest-neutral"
        )

    def test_real_petting_is_not_cancelled_by_a_communication_reaction(self) -> None:
        player = self.session.playback
        player.start_action("petting", 1.0)
        action = player.action_id
        player.speak(
            Reaction(
                "contact",
                (Cue.text("Ganz sanft, bitte."),),
                "waiting",
                "pet",
                expression=Expression.WORRIED,
            ),
            require_presentation=False,
        )
        self.assertEqual(player.activity, "petting")
        self.assertEqual(player.action_id, action)
        self.assertEqual(player.expression, Expression.WORRIED)
        self.assertEqual(self.session.snapshot()["scene"]["action"]["name"], "petting")
        player.advance(30)
        self.assertEqual(
            self.session.snapshot()["scene"]["action"]["name"], "rest-neutral"
        )

    def test_rps_greeting_has_v3_expression_and_no_stuck_v2_end_pose(self) -> None:
        self.session.games.open(GameId.ROCK_PAPER_SCISSORS)
        self.assertEqual(self.session.snapshot()["scene"]["face"]["preset"], "positive")
        self.assertEqual(self.session.playback.activity, "idle")
        self.session.playback.advance(10)
        self.assertEqual(
            self.session.snapshot()["scene"]["action"]["name"], "rest-neutral"
        )

    def test_rps_outcomes_preserve_hand_action_then_show_the_matching_v3_face(
        self,
    ) -> None:
        for move, expression in (
            (Move.SCISSORS, Expression.POSITIVE),
            (Move.PAPER, Expression.DOWNCAST),
            (Move.ROCK, Expression.QUESTIONING),
        ):
            with self.subTest(move=move):
                self.session.games.open(GameId.ROCK_PAPER_SCISSORS)
                flow = self.session.games.sequence
                flow._game._random_index = lambda _size: 0
                flow.choose(move)
                seen = set()
                faces = set()
                for _ in range(240):
                    self.session.playback.advance(0.05)
                    scene = self.session.snapshot()["scene"]
                    seen.add(scene["action"]["name"])
                    faces.add(scene["face"]["preset"])
                self.assertIn("rps-cycle", seen)
                self.assertIn(expression.value, faces)
                self.assertFalse(seen & {"jumping", "waving", "waiting"})
                self.assertEqual(self.session.playback.activity, "idle")
                self.assertEqual(
                    self.session.snapshot()["scene"]["action"]["name"], "rest-neutral"
                )
                self.assertEqual(flow.score.games, 1)
                self.session.games.close()

    def test_close_game_clears_its_expression_and_old_timer_cannot_clear_new_one(
        self,
    ) -> None:
        player = self.session.playback
        self.session.games.open(GameId.ROCK_PAPER_SCISSORS)
        stale = [callback for _, callback in player._timers.values()]
        self.session.games.close()
        self.assertEqual(
            self.session.snapshot()["scene"]["action"]["name"], "rest-neutral"
        )
        player.express(Expression.WORRIED)
        for callback in stale:
            callback()
        self.assertEqual(player.expression, Expression.WORRIED)

    def test_tic_tac_toe_aiko_win_uses_the_positive_face_instead_of_v2_jumping(
        self,
    ) -> None:
        self.session.games.open(GameId.TIC_TAC_TOE)
        flow = self.session.games.sequence
        # This test proves expression delivery for a win, not opponent strength.
        # The variable/lapse policy is covered separately with seeded profiles.
        flow.game.profile = None
        for cell, mark in ((0, "X"), (3, "O"), (1, "X"), (4, "O")):
            flow.game.play(cell, mark)
        flow.choose(8)
        flow.advance()
        self.assertEqual(flow.game.board.winner, "O")
        self.assertEqual(self.session.playback.activity, "idle")
        self.assertEqual(self.session.snapshot()["scene"]["face"]["preset"], "positive")
        self.session.playback.advance(30)
        self.assertEqual(
            self.session.snapshot()["scene"]["action"]["name"], "rest-neutral"
        )
        self.assertEqual(flow.game.score.games, 1)

    def test_connect_four_win_keeps_the_throw_then_returns_through_v3_to_idle(
        self,
    ) -> None:
        self.session.games.open(GameId.CONNECT_FOUR)
        flow = self.session.games.sequence
        # Exercise the win presentation, independently of deliberate AI lapses.
        flow.game.profile = None
        for column in (0, 2, 0, 3, 1, 4):
            flow.game.play(column, flow.game.board.turn)
        flow.choose(0)
        seen = set()
        faces = set()
        for _ in range(400):
            self.session.playback.advance(0.05)
            scene = self.session.snapshot()["scene"]
            seen.add(scene["action"]["name"])
            faces.add(scene["face"]["preset"])
        self.assertEqual(flow.game.board.winner, 2)
        self.assertIn("throw_item", seen)
        self.assertIn("positive", faces)
        self.assertNotIn("jumping", seen)
        self.assertEqual(
            self.session.snapshot()["scene"]["action"]["name"], "rest-neutral"
        )
        self.assertEqual(flow.game.score.games, 1)

    def test_repeated_expression_does_not_replace_a_physical_action_identity(
        self,
    ) -> None:
        player = self.session.playback
        action = player.action_id
        player.express(Expression.POSITIVE)
        player.advance(0.2)
        player.express(Expression.POSITIVE)
        self.assertEqual(player.expression, Expression.POSITIVE)
        self.assertEqual(player.action_id, action)

    def test_physical_reactions_and_none_are_not_rewritten(self) -> None:
        self.assertIsNone(communication_reaction(None))
        for name in ("eat", "petting", "pick_up", "put_down", "attack", "idle"):
            with self.subTest(name=name):
                reaction = Reaction.spoken("physical", "Okay.", name, "pet")
                self.assertIs(communication_reaction(reaction), reaction)

    def test_face_lifetime_is_independent_of_walk_and_physical_action(self) -> None:
        room, player = self.session.room, self.session.playback
        room.moving = True
        player.express(Expression.POSITIVE)
        scene = self.session.snapshot()["scene"]
        face = scene["face"]
        self.assertEqual(scene["action"]["name"], "walk")
        self.assertEqual(face["preset"], "positive")
        self.assertEqual(face["strength"], 1.0)
        self.assertEqual(self.session.snapshot()["scene"]["face"], face)
        player.advance(0.25)
        room.moving = False
        player.start_action("petting", 1.0)
        scene = self.session.snapshot()["scene"]
        self.assertEqual(scene["action"]["name"], "petting")
        self.assertEqual(scene["face"]["id"], face["id"])
        self.assertEqual(scene["face"]["elapsed"], 0.25)
        self.assertEqual(scene["action"]["elapsed"], 0.0)
        action = scene["action"]["id"]
        player.express(None)
        cleared = player.face_snapshot()
        self.assertGreater(cleared.id, face["id"])
        self.assertIsNone(cleared.preset)
        self.assertEqual(cleared.strength, 0.0)
        player.express(None)
        self.assertEqual(player.face_snapshot(), cleared)
        self.assertEqual(player.action_id, action)

    def test_replaced_face_has_its_own_deadline_and_old_timer_cannot_clear_it(
        self,
    ) -> None:
        player = self.session.playback
        player.express(Expression.POSITIVE)
        first = player.face_snapshot()
        stale = [callback for _, callback in player._timers.values()]
        player.advance(0.1)
        player.express(Expression.WORRIED)
        second = player.face_snapshot()
        self.assertGreater(second.id, first.id)
        self.assertEqual(second.elapsed, 0.0)
        for callback in stale:
            callback()
        self.assertEqual(player.face_snapshot(), second)
        assert second.duration is not None
        player.advance(second.duration)
        self.assertIsNone(player.face_snapshot().preset)

    def test_sleep_suppresses_face_and_gaze_without_repeated_clear_events(self) -> None:
        player = self.session.playback
        player.express(Expression.POSITIVE)
        with patch.object(
            type(self.session.state),
            "sleeping",
            new_callable=PropertyMock,
            return_value=True,
        ):
            player.express(Expression.POSITIVE)
            cleared = player.face_snapshot()
            self.assertIsNone(cleared.preset)
            player.express(None)
            self.assertEqual(player.face_snapshot(), cleared)
            self.assertIsNone(self.session.room.gaze_snapshot())

    def test_gaze_projects_remembered_room_position_without_changing_memory(
        self,
    ) -> None:
        room = self.session.room
        known = ObjectKnowledge("memory_1", None, None, 480, 24, True, 0, depth=400)
        room.awareness.memory.restore_snapshot((known,))
        room.awareness.intentions.adopt(
            ObjectGoal(known.token, None, None, known.x, known.height, 0)
        )
        with patch.object(
            type(room.behavior),
            "orientation_side",
            new_callable=PropertyMock,
            return_value=None,
        ):
            self.session.scene_attention.update()
            gaze = room.gaze_snapshot()
            assert gaze is not None
            expected = room.geometry.layout.pose(
                RoomPoint(known.x, known.depth), known.height
            )
            self.assertEqual(
                (gaze.x, gaze.y, gaze.z),
                (expected["x"], expected["elevation"], expected["z"]),
            )
            self.assertEqual((gaze.kind, gaze.space), ("target", "room"))
            self.assertEqual(room.awareness.memory.snapshot(), (known,))
            room.scene_gaze = None
            self.assertIsNone(room.gaze_snapshot())
