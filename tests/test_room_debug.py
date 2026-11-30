"""Developer setup uses the real Room owners and isolated persisted saves."""

import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from aiko_pet.application.room_contracts import PROTOCOL_VERSION
from aiko_pet.application.room_time import RoomClockState, RoomTimeSource
from aiko_pet.browser.bootstrap import create_browser_session
from aiko_pet.infrastructure.sqlite.store import SqliteStateStore
from aiko_pet.pet.mind.conversation_topics import _cause_kind
from aiko_pet.pet.moodlet_catalog import MOODLET_CATALOG
from aiko_pet.pet.moodlet_debug import debug_stage_limit
from aiko_pet.pet.moodlet_models import MoodletCauseKind


class RoomClockTests(unittest.TestCase):
    def test_pause_restart_and_resume_preserve_both_axes(self):
        now = [1000.0, 50.0]
        clock = RoomTimeSource(wall=lambda: now[0], monotonic=lambda: now[1])
        clock.pause()
        saved = clock.capture()
        now[:] = [2000.0, 1050.0]
        loaded = RoomTimeSource(saved, wall=lambda: now[0], monotonic=lambda: now[1])
        self.assertEqual((loaded.wall(), loaded.monotonic()), (1000, 50))
        loaded.resume()
        now[:] = [2005.0, 1055.0]
        self.assertEqual((loaded.wall(), loaded.monotonic()), (1005, 55))
        running = loaded.capture()
        now[:] = [2010.0, 1060.0]
        restarted = RoomTimeSource(
            running, wall=lambda: now[0], monotonic=lambda: now[1]
        )
        self.assertEqual((restarted.wall(), restarted.monotonic()), (1010, 60))

    def test_invalid_checkpoints_reject_nan_and_negative_time(self):
        for value in (float("nan"), float("inf"), -1, True):
            with self.assertRaises(ValueError):
                RoomClockState(False, value, 0, 0)


class RoomDebugTests(unittest.TestCase):
    def setUp(self):
        self.folder = self.enterContext(tempfile.TemporaryDirectory())
        self.path = Path(self.folder) / "debug.sqlite3"
        self.now = datetime(2026, 11, 23, 12).timestamp()
        self.mono = 1000.0
        self.enterContext(patch("time.time", side_effect=lambda: self.now))
        self.enterContext(patch("time.monotonic", side_effect=lambda: self.mono))
        self.endpoint = create_browser_session(str(self.path), developer_tools=True)
        self.session = self.endpoint.session
        self.session.settings.auto_walk = False
        self.session.settings.auto_routine = False
        self.session.settings.spontaneous_talk = False
        self.serial = 0

    def request(self, name, args=None):
        self.serial += 1
        return {
            "protocol": PROTOCOL_VERSION,
            "requestId": self.serial,
            "name": name,
            "args": args or {},
        }

    def dispatch(self, request):
        return json.loads(self.endpoint.dispatch_json(json.dumps(request)))

    def command(self, action, arguments=None, *, ok=True):
        result = self.dispatch(
            self.request(
                "debug_execute",
                {
                    "action": action,
                    "arguments": arguments or {},
                },
            )
        )
        self.assertEqual(result["ok"], ok, result.get("error"))
        return result

    def inspect(self):
        result = self.dispatch(self.request("debug_inspect"))
        self.assertTrue(result["ok"], result.get("error"))
        return result["debug"]

    def pause(self):
        self.command("simulation.pause")

    def test_disabled_host_cannot_inspect_or_mutate(self):
        endpoint = create_browser_session(str(Path(self.folder) / "ordinary.sqlite3"))
        before = endpoint.session.state.capture_checkpoint()
        revision = endpoint.session.revision
        for name in ("debug_inspect", "debug_execute"):
            reply = json.loads(endpoint.dispatch_json(json.dumps(self.request(name))))
            self.assertFalse(reply["ok"])
        self.assertEqual(endpoint.session.state.capture_checkpoint(), before)
        self.assertEqual(endpoint.session.revision, revision)
        self.assertNotIn("developer", endpoint.session.snapshot())

    def test_inspection_does_not_tick_draw_save_or_change_owned_values(self):
        s = self.session
        before = s.state.capture_checkpoint(), s.room.world.snapshot(), s.revision
        rng, games = s.mind.rng.getstate(), s.game_context.memory
        self.now += 20
        for _ in range(70):
            data = self.inspect()
            self.assertEqual(len(data["values"]), 7)
        self.assertEqual(
            (s.state.capture_checkpoint(), s.room.world.snapshot(), s.revision), before
        )
        self.assertEqual((s.mind.rng.getstate(), s.game_context.memory), (rng, games))

    def test_setup_requires_pause_and_changes_only_selected_values(self):
        self.command("need.set", {"name": "energy", "value": 0}, ok=False)
        self.pause()
        before = self.session.state.capture_checkpoint()
        self.command("need.set", {"name": "energy", "value": 0})
        self.assertEqual(
            self.session.state.capture_checkpoint(), replace(before, energy=0)
        )
        revision = self.session.revision.value
        self.command("needs.fill")
        self.assertEqual(self.session.revision.value, revision + 1)
        self.assertEqual(
            self.session.state.capture_checkpoint(),
            replace(
                before,
                satiety=100,
                energy=100,
                fun=100,
                social=100,
                affection=100,
            ),
        )
        self.command("mood.set", {"value": 25})
        self.command("friendship.set", {"value": 65})
        reloaded = SqliteStateStore(self.path).load_session()
        self.assertEqual((reloaded.state.mood, reloaded.state.friendship), (25, 65))
        self.assertEqual(reloaded.state.friendship_history, before.relationship)

    def test_paused_tick_background_reload_and_timers_do_not_catch_up(self):
        fired = []
        self.session.playback.schedule(1000, lambda: fired.append(True))
        self.pause()
        before = self.session.state.capture_checkpoint()
        self.now += 3600
        self.mono += 3600
        for _ in range(3):
            self.session.tick()
        self.assertEqual(self.session.state.capture_checkpoint(), before)
        self.assertFalse(fired)
        self.session.suspend()
        self.session.resume()
        self.assertTrue(self.session.time_source.paused)
        self.endpoint = create_browser_session(str(self.path), developer_tools=True)
        self.session = self.endpoint.session
        self.assertEqual(self.session.state.capture_checkpoint(), before)
        self.assertTrue(self.inspect()["paused"])
        self.command("simulation.resume")
        self.now += 2
        self.mono += 2
        self.session.tick()
        self.assertAlmostEqual(
            self.session.state.lived_seconds - before.lived_seconds, 2
        )

    def test_every_moodlet_family_and_level_roundtrips_as_explicit_debug_evidence(self):
        self.pause()
        for name, definition in MOODLET_CATALOG.definitions.items():
            for level in range(1, len(definition.level_points) + 1):
                with self.subTest(name=name, level=level):
                    self.command(
                        "moodlet.set",
                        {
                            "name": name.value,
                            "level": level,
                            "stage_seconds": min(120, debug_stage_limit(name, level)),
                        },
                    )
                    episode = next(
                        e
                        for e in self.session.state.moodlets.active
                        if e.definition_id == name
                    )
                    self.assertEqual(
                        (episode.level, episode.remaining_seconds),
                        (level, min(120, debug_stage_limit(name, level))),
                    )
                    self.assertEqual(episode.causes[0].kind, MoodletCauseKind.DEBUG)
                    self.assertIsNone(_cause_kind(name, episode.causes[0]))
                    loaded = SqliteStateStore(self.path).load_session()
                    self.assertEqual(loaded.state.moodlets, self.session.state.moodlets)

    def test_removing_active_moodlets_keeps_evidence_and_monotonic_ids(self):
        self.pause()
        self.command("moodlet.set", {"name": "pride", "level": 1})
        before = self.session.state.moodlets
        self.command("moodlets.clear")
        self.assertEqual(self.session.state.moodlets, replace(before, active=()))
        self.command("moodlet.set", {"name": "pride", "level": 1})
        self.assertGreater(
            self.session.state.moodlets.active[0].instance_id,
            before.active[0].instance_id,
        )
        self.command("moodlet.remove", {"name": "pride"})
        self.assertFalse(self.session.state.moodlets.active)

    def test_console_and_structured_commands_agree_and_bad_input_is_atomic(self):
        self.pause()
        self.command("need.set", {"name": "energy", "value": 20})
        expected = self.session.state.capture_checkpoint()
        reply = self.dispatch(self.request("debug_execute", {"line": "need energy 20"}))
        self.assertTrue(reply["ok"], reply.get("error"))
        self.assertEqual(self.session.state.capture_checkpoint(), expected)
        invalid = [
            {"line": "need energy nan"},
            {"line": "need energy 101"},
            {"line": "moodlet set pride --level 99"},
            {"line": '__import__("os")'},
            {"line": "moodlet set pride --level 1 --level 2"},
            {"action": "need.set", "arguments": {"name": "energy", "value": True}},
            {
                "action": "moodlet.set",
                "arguments": {"name": "pride", "level": 1, "fake": "x"},
            },
        ]
        revision = self.session.revision
        for args in invalid:
            self.assertFalse(self.dispatch(self.request("debug_execute", args))["ok"])
            self.assertEqual(
                (self.session.state.capture_checkpoint(), self.session.revision),
                (expected, revision),
            )

    def test_duplicate_and_evicted_request_never_repeat_a_moodlet_effect(self):
        self.pause()
        request = self.request("debug_execute", {"line": "moodlet set pride --level 1"})
        first = self.dispatch(request)
        self.assertTrue(first["ok"], first.get("error"))
        state, revision = self.session.state.capture_checkpoint(), self.session.revision
        self.assertEqual(self.dispatch(request), first)
        for _ in range(70):
            self.inspect()
        self.assertFalse(self.dispatch(request)["ok"])
        self.assertEqual(
            (self.session.state.capture_checkpoint(), self.session.revision),
            (state, revision),
        )

    def test_failed_save_rolls_back_setup_and_pause(self):
        self.pause()
        before = self.session.state.capture_checkpoint(), self.session.revision
        with patch.object(
            self.session.store, "save", side_effect=RuntimeError("write failed")
        ):
            self.command("need.set", {"name": "energy", "value": 0}, ok=False)
            self.command("simulation.resume", ok=False)
        self.assertEqual(
            (self.session.state.capture_checkpoint(), self.session.revision), before
        )
        self.assertTrue(self.session.time_source.paused)

    def test_pending_action_blocks_setup_and_abort_cancels_future_effects(self):
        effects = []
        self.session.playback.run_action(
            "eat", lambda event: effects.append(event), lambda: effects.append("done")
        )
        self.pause()
        self.command("need.set", {"name": "energy", "value": 0}, ok=False)
        self.command("interaction.cancel")
        self.command("need.set", {"name": "energy", "value": 0})
        self.command("simulation.resume")
        self.now += 20
        self.mono += 20
        self.session.tick()
        self.assertFalse(effects)

    def test_sql8_upgrade_and_omitted_clock_owner_preserve_saved_values(self):
        self.pause()
        store = SqliteStateStore(self.path)
        loaded = store.load_session()
        clock = loaded.debug_clock
        store.save(
            loaded.state,
            loaded.settings,
            expected_revision=loaded.revision,
            adaptive=loaded.adaptive_memory,
            social_history=loaded.social_history,
        )
        self.assertEqual(store.load_session().debug_clock, clock)
        before = store.load_session().state.capture_checkpoint()
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("DROP TABLE room_debug_clock")
            db.execute("DELETE FROM schema_migrations WHERE version=9")
            db.execute("PRAGMA user_version=8")
        migrated = store.load_session()
        self.assertEqual(migrated.state.capture_checkpoint(), before)
        self.assertIsNone(migrated.debug_clock)
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 9)

    def test_failed_cancellation_save_can_retry_without_resurrecting_an_action(self):
        effects = []
        self.session.playback.run_action(
            "eat", lambda e: effects.append(e), lambda: None
        )
        self.pause()
        with patch.object(
            self.session.store, "save", side_effect=RuntimeError("disk full")
        ):
            self.command("interaction.cancel", ok=False)
        self.assertTrue(self.inspect()["unsaved"])
        self.command("needs.fill", ok=False)
        self.command("state.save")
        self.assertFalse(self.inspect()["unsaved"])
        self.command("simulation.resume")
        self.now += 10
        self.mono += 10
        self.session.tick()
        self.assertFalse(effects)

    def test_paused_preparation_accepts_camera_ack_and_explicit_close(self):
        self.session.execute("game_open", {"id": "tic_tac_toe"})
        pending = self.session.preparation.snapshot()
        self.assertIsNotNone(pending)
        assert pending is not None
        self.pause()
        before = self.session.state.lived_seconds
        reply = self.dispatch(self.request("game_camera_ready", {"id": pending.id}))
        self.assertTrue(reply["ok"], reply.get("error"))
        focused = self.session.preparation.snapshot()
        assert focused is not None
        self.assertEqual(focused.phase, "intro")
        self.assertEqual(self.session.state.lived_seconds, before)
        reply = self.dispatch(self.request("game_close"))
        self.assertTrue(reply["ok"], reply.get("error"))
        self.assertFalse(self.session.preparation.active)
        self.assertTrue(self.session.time_source.paused)
