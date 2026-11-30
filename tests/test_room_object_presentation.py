"""Real drops survive presentation loss; custody and interruption keep one owner."""

import json
import tempfile
import unittest
from collections import Counter
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from aiko_pet.application.room_contracts import PROTOCOL_VERSION
from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.world.contracts import ObjectState
from aiko_pet.world.room import RoomPoint


class RoomObjectPresentationTests(unittest.TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.wall = datetime(2026, 11, 5, 12).timestamp()
        self.enterContext(patch("time.time", side_effect=lambda: self.wall))
        self.enterContext(patch("time.monotonic", return_value=1000.0))
        self.sequence = 0

    def command(self, endpoint, name, **args):
        self.sequence += 1
        result = json.loads(endpoint.dispatch_json(json.dumps({
            "protocol": PROTOCOL_VERSION, "requestId": self.sequence,
            "name": name, "args": args,
        })))
        self.assertTrue(result["ok"], result.get("error"))
        return result["snapshot"]

    def dropped_apple(self, filename, external):
        endpoint = create_browser_session(str(self.folder / filename))
        self.addCleanup(endpoint.session.playback.suspend)
        self.command(
            endpoint, "settings", auto_walk=False, auto_routine=False,
            spontaneous_talk=False,
        )
        self.command(endpoint, "speech_mode", external=external)
        session = endpoint.session
        session.state.restore_checkpoint(replace(
            session.state.capture_checkpoint(), satiety=10,
        ))
        room = session.room
        point = room.geometry.food_placement(RoomPoint(350, 400))
        room.world.locate_in_room(replace(
            room.spatial, pet=RoomPoint(339.2, 385.6),
        ))
        self.command(endpoint, "object_drag_start", definition="apple")
        self.command(
            endpoint, "object_drag_move", x=point.x, depth=point.depth,
            height=70, inside=True,
        )
        objects = self.command(
            endpoint, "object_drag_drop", x=point.x, depth=point.depth,
            height=70, offer=False,
        )["objects"]
        self.assertEqual(len(objects), 1)
        self.assertEqual(objects[0]["state"], "falling")
        return endpoint, objects[0]["instance_id"]

    def test_dismissed_drops_complete_once_with_voice_on_or_off(self):
        for external in (False, True):
            with self.subTest(external=external):
                self.drive_drop("dismissed", external)

    def test_audio_failure_and_long_utterances_keep_the_physical_sequence(self):
        for mode in ("failed", "slow", "normal"):
            with self.subTest(mode=mode):
                self.drive_drop(mode, True)

    def drive_drop(self, mode, external):
        endpoint, instance = self.dropped_apple(f"{mode}-{external}.sqlite3", external)
        session = endpoint.session
        room = session.room
        seen, utterance, previous = set(), None, None
        phases = Counter()
        with patch.object(
            room.consumption, "commit", wraps=room.consumption.commit,
        ) as consumed:
            for step in range(720):
                self.wall += 0.25
                snapshot = self.command(endpoint, "tick")
                speech = snapshot["speech"]
                subject = snapshot["scene"]["action"]["subject"]
                if room.interaction.phase in ("pick_up", "inspect", "eat"):
                    self.assertIsNotNone(subject)
                    self.assertEqual(subject["instance_id"], instance)
                    self.assertEqual(subject["kind"], "world")
                if room.interaction.phase != previous:
                    previous = room.interaction.phase
                    phases[previous] += 1
                if speech["text"] and speech["id"] not in seen:
                    seen.add(speech["id"])
                    if mode == "dismissed":
                        for phase in ("cancelled", "cancelled", "ended"):
                            self.command(
                                endpoint, "speech_playback", id=speech["id"],
                                phase=phase,
                            )
                    elif mode == "failed":
                        self.command(
                            endpoint, "speech_playback", id=speech["id"],
                            phase="failed",
                        )
                    else:
                        self.command(
                            endpoint, "speech_playback", id=speech["id"],
                            phase="started",
                        )
                        utterance = (speech["id"], step + (48 if mode == "slow" else 8))
                if utterance and step >= utterance[1]:
                    self.command(
                        endpoint, "speech_playback", id=utterance[0], phase="ended",
                    )
                    utterance = None
                if (room.world.get(instance).state is ObjectState.CONSUMED
                        and not room.interaction.active
                        and not session.playback.player.active):
                    break
            else:
                self.fail(f"Drop did not complete: {mode}, {room.interaction.phase}")
            self.assertEqual(consumed.call_count, 1)
        self.assertEqual(phases["notice"], 1)
        self.assertEqual(phases["pick_up"], 1)
        self.assertEqual(phases["inspect"], 1)
        self.assertEqual(len(room.world.snapshot().objects), 1)
        self.assertIs(room.world.get(instance).state, ObjectState.CONSUMED)
        self.assertIsNone(room.held_item)
        self.assertGreater(session.state.satiety, 10)

    def test_shutdown_still_puts_down_a_held_object_without_consumption(self):
        endpoint, instance = self.dropped_apple("shutdown.sqlite3", False)
        room = endpoint.session.room
        for _ in range(120):
            self.wall += 0.25
            snapshot = self.command(endpoint, "tick")
            if snapshot["speech"]["text"]:
                self.command(endpoint, "speech_ack", id=snapshot["speech"]["id"])
            if room.world.get(instance).state is ObjectState.PET_HELD:
                break
        else:
            self.fail("Aiko never picked up the dropped apple")
        self.command(endpoint, "suspend")
        room.playback.advance(120)
        self.assertIs(room.world.get(instance).state, ObjectState.RESTING)
        self.assertFalse(room.interaction.active)
        self.assertIsNone(room.held_item)
        self.assertLessEqual(endpoint.session.state.satiety, 10)
