"""Local content updates must not inherit a stale Git timestamp."""

import unittest
from unittest.mock import patch

from scripts.build_room_package import runtime_build_timestamp


class RoomBuildIdentityTests(unittest.TestCase):
    @patch("scripts.build_room_package.time.time", return_value=200)
    def test_local_rebuilds_use_their_build_time(self, _clock):
        self.assertEqual(runtime_build_timestamp(100, local_preview=True), 200)

    @patch("scripts.build_room_package.time.time", return_value=200)
    def test_published_builds_keep_their_reproducible_commit_time(self, _clock):
        self.assertEqual(runtime_build_timestamp(100, local_preview=False), 100)
