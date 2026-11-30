"""Semantic action timing works without any rendered character frames."""

import unittest

from aiko_pet.frontend.room_playback import RoomPlayback
from aiko_pet.infrastructure.room_actions import load_room_actions


class ScenePlaybackTests(unittest.TestCase):
    def playback(self) -> RoomPlayback:
        return RoomPlayback(
            load_room_actions(),
            social_completed=lambda _event: None,
            mark_spoken=lambda: None,
        )

    def test_idle_renderer_does_not_prevent_semantic_pickup_and_completion(
        self,
    ) -> None:
        playback = self.playback()
        events = []
        playback.receive = events.append
        action = playback.play_action("pick_up")
        read = playback.action_snapshot()
        self.assertEqual(read.id, action)
        self.assertEqual(read.placeholder, "idle")
        playback.advance(100)
        self.assertEqual(sum("attach_object" in event.events for event in events), 1)
        self.assertEqual(sum(event.finished for event in events), 1)
        count = len(events)
        playback.advance(100)
        self.assertEqual(len(events), count)

    def test_cancelled_action_cannot_emit_late_detach_or_completion(self) -> None:
        playback = self.playback()
        events = []
        playback.receive = events.append
        action = playback.play_action("put_down")
        playback.cancel_action()
        playback.advance(100)
        self.assertEqual(events, [])
        self.assertGreater(playback.action_snapshot().id, action)
