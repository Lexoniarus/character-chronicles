"""Real Room owners share focus without contact suppressing perception."""

import math
import tempfile
import unittest
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from unittest.mock import PropertyMock, patch

from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.pet.mind.catalog import Reaction
from aiko_pet.pet.mind.object_attention import ObjectAttention
from aiko_pet.pet.mind.object_knowledge import ObjectKnowledge
from aiko_pet.pet.mind.object_perception import ObjectObservation
from aiko_pet.world.contracts import ObjectFootprint, ObjectState, WorldPosition
from aiko_pet.world.maisonette import FurniturePlacement
from aiko_pet.world.room import RoomPoint


class RoomAttentionTests(unittest.TestCase):
    def setUp(self):
        self.wall = datetime(2026, 11, 29, 12).timestamp()
        self.now = 1000.0
        self.enterContext(patch("time.time", side_effect=lambda: self.wall))
        self.enterContext(patch("time.monotonic", side_effect=lambda: self.now))
        folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.session = create_browser_session(
            str(folder / "test.db"), developer_tools=True
        ).session
        self.addCleanup(self.session.playback.suspend)
        self.addCleanup(self.session.games.close)
        self.session.settings.auto_walk = False
        self.session.settings.auto_routine = False
        self.session.settings.spontaneous_talk = False
        self.room = self.session.room
        self.room.world.locate_in_room(
            replace(
                self.room.spatial,
                pet=RoomPoint(339.2, 385.6),
            )
        )

    def step(self, seconds=0.25):
        self.wall += seconds
        self.now += seconds
        self.session.tick()
        speech = self.session.playback.snapshot()
        if speech.text:
            self.session.playback.acknowledge(speech.id)

    def approach(self):
        pose = self.room.geometry.layout.pose(self.room.position)
        self.session.execute(
            "camera_observation",
            {
                "x": pose["x"],
                "y": pose["elevation"] + 1.45,
                "z": pose["z"] - 2,
                "visible": True,
            },
        )
        self.step()
        self.step()
        self.assertEqual(self.session.camera_contact.phase, "engaged")

    def test_unknown_is_observed_despite_contact_then_returns_focus_to_user(self):
        self.approach()
        before = self.room.world.snapshot()
        item = self.room.world.place_resting("apple", 350, ObjectFootprint(6, 6))
        self.room._depth(item.instance_id, 400)
        phases = set()
        for _ in range(250):
            self.step()
            phases.add(self.room.interaction.phase)
            if "inspect" in phases and not self.room.interaction.active:
                break
        self.assertIn("inspect", phases)
        for _ in range(8):
            self.step()
        gaze = self.room.gaze_snapshot()
        self.assertIsNotNone(gaze)
        assert gaze is not None
        self.assertEqual(gaze.source, "user")
        self.assertEqual(self.session.camera_contact.phase, "engaged")
        self.assertEqual(
            len(self.room.world.snapshot().objects),
            len(before.objects) + 1,
        )

    def test_paused_and_stale_look_reports_cannot_change_sensor_or_focus(self):
        self.approach()
        gaze = self.room.gaze_snapshot()
        assert gaze is not None
        args = {
            "x": 0,
            "y": 1.45,
            "z": -2,
            "visible": True,
            "look_id": gaze.focus_id,
            "look_heading": 0.4,
        }
        self.session.execute("camera_observation", args)
        self.assertEqual(self.room.environment.look_heading, 0.4)
        self.session.execute(
            "camera_observation",
            {
                **args,
                "look_id": gaze.focus_id + 1,
                "look_heading": 2,
            },
        )
        self.assertEqual(self.room.environment.look_heading, 0.4)
        self.session.time_source.pause()
        identity = self.session.scene_attention.coordinator.identity
        self.step(20)
        self.session.execute("camera_observation", {**args, "look_heading": 1})
        self.assertEqual(self.room.environment.look_heading, 0.4)
        self.assertEqual(self.session.scene_attention.coordinator.identity, identity)
        self.session.time_source.resume()

    def test_falling_glance_keeps_conversation_and_audio_identity(self):
        self.approach()
        playback = self.session.playback
        playback.set_external_speech(True)
        playback.speak(
            Reaction.spoken(
                "test",
                "Ich bin noch mitten im Gespräch.",
                "idle",
                "talk",
            ),
            animate=False,
        )
        speech = playback.snapshot()
        playback.speech_event(speech.id, "started")
        item = self.room.world.create_held(
            "apple",
            WorldPosition(350, 180),
            ObjectFootprint(6, 6),
        )
        self.room._depth(item.instance_id, 400)
        self.room.world.release(item.instance_id, expected_revision=item.revision)
        reasons = set()
        for _ in range(16):
            self.step()
            reasons.add(self.session.scene_attention.coordinator.choice.reason)
            self.assertFalse(self.room.interaction.active)
            self.assertEqual(playback.snapshot().id, speech.id)
            self.assertTrue(playback.player.active)
        self.assertIn("falling_object", reasons)
        gaze = self.room.gaze_snapshot()
        assert gaze is not None
        self.assertEqual(gaze.source, "user")

    def test_sleep_prevents_new_object_knowledge(self):
        self.approach()
        item = self.room.world.place_resting("apple", 350, ObjectFootprint(6, 6))
        self.room._depth(item.instance_id, 400)
        before = self.room.awareness.memory.snapshot()
        with patch.object(
            type(self.session.state),
            "sleeping",
            return_value=True,
            new_callable=PropertyMock,
        ):
            for _ in range(5):
                self.step()
        self.assertEqual(self.room.awareness.memory.snapshot(), before)

    def test_table_activity_keeps_its_target_while_contact_remains(self):
        self.approach()
        with patch.object(self.room, "game_open", return_value=True):
            self.step()
            gaze = self.room.gaze_snapshot()
            assert gaze is not None
            self.assertEqual(gaze.source, "activity")
            self.assertEqual(gaze.reason, "active_interaction")
            self.assertEqual(self.session.camera_contact.phase, "engaged")
            self.assertFalse(self.room.attention_holds_route)

    def test_room_visibility_uses_depth_and_furniture_even_in_near_field(self):
        env = self.room.environment
        origin = RoomPoint(400, 400)
        self.room.world.locate_in_room(replace(self.room.spatial, pet=origin))
        attention = ObjectAttention("survey", (1, 0), (400, 60), 122.5)
        known = ObjectKnowledge("p", "apple", "food", 400, 0, True, 0, depth=300)
        # Remove unrelated real furniture for an exact geometric boundary test.
        env.geometry = replace(
            env.geometry,
            layout=replace(
                env.geometry.layout,
                furniture=(),
            ),
        )
        self.assertTrue(env.sees_place(known, attention))
        self.assertFalse(env.sees_place(replace(known, depth=800), attention))
        self.assertFalse(env.sees_place(replace(known, depth=1300), attention))
        wall = FurniturePlacement("wall", "test", 400, 350, 40, 10, 200, None, 0, True)
        env.geometry = replace(
            env.geometry,
            layout=replace(
                env.geometry.layout,
                furniture=(wall,),
            ),
        )
        self.assertFalse(env.sees_place(known, attention))
        env.geometry = replace(
            env.geometry,
            layout=replace(
                env.geometry.layout,
                furniture=(),
            ),
        )
        env.look_heading = math.pi
        self.assertFalse(env.sees_place(replace(known, depth=200), attention))

    def test_spatial_observation_is_not_filtered_again_by_sprite_direction(self):
        room = self.room
        room.world.locate_in_room(replace(room.spatial, pet=RoomPoint(400, 400)))
        room.environment.geometry = replace(
            room.geometry,
            layout=replace(
                room.geometry.layout,
                furniture=(),
            ),
        )
        item = room.world.place_resting("apple", 400, ObjectFootprint(6, 6))
        room._depth(item.instance_id, 250)
        attention = ObjectAttention("survey", (0, 1), (400, 145), 122.5)
        self.assertFalse(attention.sees(400, 0))
        for now in (0, 0.25):
            room.awareness.update(
                room.world.snapshot(),
                self.session.state,
                now=now,
                x=400,
                height=0,
                width=122.5,
                attention=attention,
                blocked=True,
            )
        self.assertEqual(len(room.awareness.observations), 1)
        seen = room.awareness.observations[0]
        self.assertIsNone(seen.identity)
        self.assertEqual(seen.depth, 250)

    def test_identical_screen_position_on_another_depth_is_not_target_evidence(self):
        known = ObjectKnowledge("p", None, None, 350, 0, True, 0, depth=300)
        self.room.awareness.memory.restore_snapshot((known,))
        self.room.awareness.observations = (
            ObjectObservation("other", None, None, 350, 0, True, 0, depth=500),
        )
        self.assertEqual(self.room.awareness.target_evidence("p", radius=30), "unseen")

    def test_presented_offer_has_a_physical_target_without_automatic_acquisition(self):
        self.approach()
        self.room.begin_drag(definition="apple")
        self.room.move_drag(RoomPoint(350, 400), 60, inside=True, face=(0, 0))
        self.step()
        gaze = self.room.gaze_snapshot()
        assert gaze is not None
        self.assertEqual((gaze.source, gaze.reason), ("offer", "explicit_offer"))
        self.assertAlmostEqual(gaze.y, 0.6)
        instance = self.room.drag_instance
        assert instance is not None
        self.assertIs(self.room.world.get(instance).state, ObjectState.USER_HELD)
        self.room.cancel_drag()
        self.step()
        gaze = self.room.gaze_snapshot()
        assert gaze is not None
        self.assertEqual(gaze.source, "user")

    def test_hand_focus_excludes_neighbours_and_place_coverage_is_deliberate(self):
        item = self.room.world.place_resting("apple", 350, ObjectFootprint(6, 6))
        self.room._depth(item.instance_id, 400)
        attention = ObjectAttention("object", None, place="selected")
        self.assertFalse(
            self.room.environment.sees_instance(
                item.instance_id,
                attention,
            )
        )
        known = ObjectKnowledge("selected", "apple", "food", 350, 0, True, 0, depth=400)
        self.assertFalse(self.room.environment.covers_place(known, attention))
        survey = ObjectAttention("survey", None)
        self.assertFalse(self.room.environment.covers_place(known, survey))
        self.assertTrue(
            self.room.environment.covers_place(
                known,
                replace(survey, place="selected"),
            )
        )
        self.assertIs(self.room.world.get(item.instance_id).state, ObjectState.RESTING)

    def test_debug_exposes_focus_without_writing_history(self):
        self.approach()
        assert self.session.debug is not None
        before = self.session.state.capture_checkpoint()
        facts = {item.name: item.value for item in self.session.debug.inspect().facts}
        self.assertEqual(facts["Fokusgrund"], "user_contact")
        self.assertEqual(facts["Benutzerkontakt"], "engaged")
        self.assertEqual(self.session.state.capture_checkpoint(), before)
