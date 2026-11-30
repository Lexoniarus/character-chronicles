"""Spatial focus priorities and timers do not own actions or contact."""

import math
import unittest
from dataclasses import replace

from aiko_pet.application.scene_attention import (
    ObservedMotion,
    SceneAttentionCoordinator,
)
from aiko_pet.pet.mind.spatial_attention import (
    AttentionTarget,
    SpatialAttentionInput,
    SpatialAttentionPolicy,
)

USER = AttentionTarget("user", "user", 1, 1.45, -2)
OBJECT = AttentionTarget("unknown", "object", 0, 0, -1)
OTHER = AttentionTarget("other", "object", 2, 0, -1)
VALID = frozenset(("user", "unknown", "other"))


class SpatialAttentionTests(unittest.TestCase):
    def test_unknown_wins_contact_but_not_conversation_offer_or_protected_action(self):
        facts = SpatialAttentionInput(
            user=USER,
            unknown=OBJECT,
            contact_holds=True,
        )
        chosen = SpatialAttentionPolicy.choose(facts)
        self.assertEqual(chosen.reason, "unknown_object")
        self.assertFalse(chosen.hold_route)
        self.assertEqual(
            SpatialAttentionPolicy.choose(
                replace(
                    facts,
                    interacting=True,
                )
            ).target,
            USER,
        )
        self.assertEqual(
            SpatialAttentionPolicy.choose(
                replace(
                    facts,
                    offer=OTHER,
                )
            ).reason,
            "explicit_offer",
        )
        self.assertEqual(
            SpatialAttentionPolicy.choose(
                replace(
                    facts,
                    activity=OTHER,
                    protected=True,
                    urgent=True,
                )
            ).target,
            OTHER,
        )
        self.assertIsNone(
            SpatialAttentionPolicy.choose(
                replace(
                    facts,
                    unavailable=True,
                )
            ).target
        )

    def test_known_goal_does_not_displace_contact_except_for_urgent_need(self):
        facts = SpatialAttentionInput(
            user=USER,
            ordinary=OBJECT,
            contact_holds=True,
        )
        self.assertTrue(SpatialAttentionPolicy.choose(facts).hold_route)
        self.assertEqual(SpatialAttentionPolicy.choose(facts).target, USER)
        urgent = SpatialAttentionPolicy.choose(replace(facts, urgent=True))
        self.assertEqual(urgent.target, OBJECT)
        self.assertFalse(urgent.hold_route)

    def test_equal_priority_is_stable_but_higher_priority_and_lost_target_release(self):
        owner = SceneAttentionCoordinator()
        facts = SpatialAttentionInput(ordinary=OBJECT)
        first = owner.update(facts, now=0, valid=VALID)
        identity = owner.identity
        self.assertEqual(
            owner.update(replace(facts, ordinary=OTHER), now=0.2, valid=VALID), first
        )
        self.assertEqual(owner.identity, identity)
        self.assertEqual(
            owner.update(replace(facts, user=USER), now=0.3, valid=VALID).target, USER
        )
        self.assertEqual(
            owner.update(facts, now=0.4, valid=frozenset(("unknown",))).target, OBJECT
        )

    def test_glance_returns_to_conversation_without_replaying_steady_motion(self):
        owner = SceneAttentionCoordinator()
        facts = SpatialAttentionInput(user=USER, interacting=True)
        sample = ObservedMotion(OBJECT, "falling")
        self.assertEqual(owner.update(facts, now=0, valid=VALID).target, USER)
        gaze = owner.update(facts, now=1, valid=VALID, motion=(sample,))
        self.assertEqual(gaze.reason, "falling_object")
        identity = owner.identity
        self.assertEqual(
            owner.update(facts, now=1.5, valid=VALID, motion=(sample,)).target, OBJECT
        )
        self.assertEqual(owner.identity, identity)
        self.assertEqual(
            owner.update(facts, now=1.81, valid=VALID, motion=(sample,)).target, USER
        )
        self.assertEqual(
            owner.update(facts, now=5, valid=VALID, motion=(sample,)).target, USER
        )
        self.assertEqual(
            owner.update(
                facts,
                now=5.1,
                valid=VALID,
                motion=(ObservedMotion(OBJECT, "bouncing"),),
            ).target,
            OBJECT,
        )

    def test_removed_glance_and_protected_hand_action_release_immediately(self):
        owner = SceneAttentionCoordinator()
        facts = SpatialAttentionInput(user=USER, interacting=True)
        owner.update(
            facts, now=0, valid=VALID, motion=(ObservedMotion(OBJECT, "falling"),)
        )
        self.assertEqual(
            owner.update(facts, now=0.1, valid=frozenset(("user",))).target, USER
        )
        self.assertEqual(
            owner.update(
                replace(facts, protected=True, activity=OTHER), now=0.2, valid=VALID
            ).target,
            OTHER,
        )

    def test_new_glance_is_not_consumed_by_minimum_conversation_focus(self):
        owner = SceneAttentionCoordinator()
        facts = SpatialAttentionInput(user=USER, interacting=True)
        owner.update(facts, now=0, valid=VALID)
        selected = owner.update(
            facts,
            now=0.1,
            valid=VALID,
            motion=(ObservedMotion(OBJECT, "falling"),),
        )
        self.assertEqual(selected.reason, "falling_object")
        moved = replace(OBJECT, y=0.5)
        selected = owner.update(
            facts,
            now=0.2,
            valid=VALID,
            motion=(ObservedMotion(moved, "falling"),),
        )
        self.assertEqual(selected.target, moved)

    def test_turn_waits_for_delay_and_does_not_restart_when_snapshot_is_read(self):
        owner = SceneAttentionCoordinator()
        facts = SpatialAttentionInput(user=USER, can_turn=True)
        owner.update(facts, now=0, valid=VALID)
        # Camera is far outside the head's range from this body direction.
        self.assertIsNone(owner.turn_heading(now=0, x=0, z=0, heading=math.pi))
        self.assertIsNone(owner.turn_heading(now=0.24, x=0, z=0, heading=math.pi))
        heading = owner.turn_heading(now=0.25, x=0, z=0, heading=math.pi)
        self.assertIsNotNone(heading)
        identity = owner.identity
        self.assertEqual(owner.snapshot(), owner.snapshot())
        self.assertEqual(owner.identity, identity)
        assert heading is not None
        self.assertIsNone(owner.turn_heading(now=0.3, x=0, z=0, heading=heading))

    def test_survey_requires_continuous_actual_coverage(self):
        owner = SceneAttentionCoordinator()
        target = replace(OBJECT, source="survey")
        owner.update(SpatialAttentionInput(survey=target), now=0, valid=VALID)
        for now in (0.5, 1):
            self.assertEqual(owner.survey_target((target,), now=now), target)
        owner.survey_target((target,), now=1.5, covered=frozenset((target.key,)))
        owner.survey_target((target,), now=1.7)
        self.assertEqual(
            owner.survey_target((target,), now=2, covered=frozenset((target.key,))),
            target,
        )
        self.assertIsNone(
            owner.survey_target((target,), now=2.51, covered=frozenset((target.key,)))
        )

    def test_hidden_survey_times_out_without_inventing_coverage(self):
        owner = SceneAttentionCoordinator()
        target = replace(OBJECT, source="survey")
        owner.update(SpatialAttentionInput(survey=target), now=0, valid=VALID)
        self.assertEqual(owner.survey_target((target,), now=3.9), target)
        self.assertIsNone(owner.survey_target((target,), now=4.1))
        owner.update(SpatialAttentionInput(), now=4.1, valid=VALID)
        self.assertIsNone(owner.survey_target((target,), now=5))
        self.assertEqual(owner.survey_target((target,), now=14.2), target)
