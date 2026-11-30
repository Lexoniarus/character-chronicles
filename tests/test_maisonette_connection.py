"""Physical U-stair behavior and independent, lossless historical relocation."""

import math
import unittest
from dataclasses import replace

from aiko_pet.application.session import LoadedPetData
from aiko_pet.application.settings import PetSettings
from aiko_pet.frontend.room_movement import RoomMovement
from aiko_pet.infrastructure.maisonette import load_maisonette
from aiko_pet.infrastructure.maisonette_history import historical_layout
from aiko_pet.infrastructure.maisonette_migration import migrate_maisonette
from aiko_pet.pet.mind.adaptive_models import AdaptiveMemory
from aiko_pet.pet.mind.object_knowledge import (
    ObjectMemorySnapshot,
    SavedObjectKnowledge,
)
from aiko_pet.pet.state import PetState
from aiko_pet.world.contracts import (
    ObjectFootprint,
    ObjectState,
    WorldObjectSnapshot,
    WorldPosition,
    WorldSurface,
)
from aiko_pet.world.maisonette_navigation import MaisonetteNavigator
from aiko_pet.world.room import RoomPoint, RoomSpatialState
from aiko_pet.world.stair_connection import StairConnection, StairPoint
from aiko_pet.world.state import WorldState


class MaisonetteConnectionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.geometry = load_maisonette()
        self.layout = self.geometry.layout
        self.navigator = MaisonetteNavigator(self.geometry)

    def test_one_large_tick_retains_every_landing_corner_for_rendering(self) -> None:
        movement = RoomMovement(self.navigator)
        bottom, top = self.layout.portals
        self.assertTrue(movement.start(bottom, top))
        step = movement.advance(bottom, 60, 123)
        self.assertTrue(step.arrived)
        self.assertEqual(step.point, top)
        self.assertEqual(len(step.travelled), len(self.layout.stair.path))
        for chart, expected in zip(step.travelled, self.layout.stair.path):
            actual = self.layout.pose(chart)
            for key, value in (
                ("x", expected.x),
                ("z", expected.z),
                ("elevation", expected.elevation),
            ):
                self.assertAlmostEqual(actual[key], value)

    def test_return_trip_corners_and_middle_landing_are_at_constant_height(
        self,
    ) -> None:
        bottom, top = self.layout.portals
        forward = self.navigator.leg_between(bottom, top)
        backward = self.navigator.leg_between(top, bottom)
        assert forward is not None and backward is not None
        points = (top, *backward.checkpoints(0, 1), bottom)
        self.assertEqual(len(points), len(self.layout.stair.path))
        expected = tuple(reversed(self.layout.stair.path))
        for chart, point in zip(points, expected):
            self.assertAlmostEqual(
                self.layout.pose(chart)["elevation"], point.elevation
            )
        self.assertAlmostEqual(
            self.layout.stair.path[3].elevation, self.layout.stair.path[4].elevation
        )
        self.assertGreater(
            forward.length,
            math.dist(
                (expected[0].x, expected[0].elevation, expected[0].z),
                (expected[-1].x, expected[-1].elevation, expected[-1].z),
            )
            * 100,
        )
        for progress in (0.1, 0.35, 0.5, 0.65, 0.9):
            delta = self.layout.stair.heading(
                progress, ascending=True
            ) - self.layout.stair.heading(progress, ascending=False)
            self.assertAlmostEqual(
                abs(math.atan2(math.sin(delta), math.cos(delta))), math.pi
            )

    def test_all_authored_approaches_are_reachable_from_spawn(self) -> None:
        for furniture in self.layout.furniture:
            with self.subTest(furniture=furniture.id):
                goal = self.geometry.anchor(furniture.id)
                self.assertTrue(
                    self.layout.can_place(goal.x, goal.depth, self.layout.pet_radius)
                )
                self.assertIsNotNone(self.navigator.find_route(self.layout.spawn, goal))

    def test_invalid_connections_are_rejected(self) -> None:
        for path in (
            (StairPoint(0, 0, 0),),
            (StairPoint(0, 0, 0), StairPoint(0, 0, 0)),
            (StairPoint(0, 1, 0), StairPoint(0, 0, 1)),
            (StairPoint(0, 0, 0), StairPoint(math.nan, 1, 0)),
        ):
            with self.subTest(path=path), self.assertRaises(ValueError):
                StairConnection(path)

    def test_historical_midstair_progress_and_all_nonspatial_owners_survive(
        self,
    ) -> None:
        for revision in (1, 2, 3, 4, 5):
            world = WorldState(WorldSurface(800, 225, 6), {})
            world.locate_in_room(
                RoomSpatialState(
                    pet=RoomPoint(49, 900),
                    layout_id="aiko-maisonette",
                    layout_revision=revision,
                )
            )
            loaded = LoadedPetData(
                PetState(),
                PetSettings(),
                AdaptiveMemory(),
                True,
                world=world.snapshot(),
            )
            migrated = migrate_maisonette(loaded)
            assert migrated.world is not None and migrated.world.room is not None
            self.assertTrue(self.layout.in_stair(migrated.world.room.pet))
            self.assertAlmostEqual(
                self.layout.pose(migrated.world.room.pet)["elevation"], 1.275
            )
            self.assertIs(migrated.state, loaded.state)
            self.assertIs(migrated.settings, loaded.settings)
            self.assertEqual(
                replace(
                    migrated, world=loaded.world, object_memory=loaded.object_memory
                ),
                loaded,
            )
            self.assertIs(migrate_maisonette(migrated), migrated)

    def test_table_support_and_subjective_place_are_transformed_independently(
        self,
    ) -> None:
        for revision in (4, 5):
            with self.subTest(revision=revision):
                self.check_table_support_and_subjective_place(revision)

    def check_table_support_and_subjective_place(self, revision: int) -> None:
        old_table = next(f for f in historical_layout(revision).furniture
                         if f.id == "table")
        world = WorldState(WorldSurface(800, 225, 6), {})
        world.locate_in_room(
            RoomSpatialState(
                pet=RoomPoint(600, 400),
                layout_id="aiko-maisonette",
                layout_revision=revision,
            )
        )
        item = WorldObjectSnapshot(
            "portion_1",
            "apple",
            7,
            ObjectState.RESTING,
            WorldPosition(400 + old_table.x * 100, old_table.surface_height * 100),
            ObjectFootprint(6, 6),
        )
        original = world.snapshot()
        assert original.room is not None
        snapshot = replace(
            original,
            objects=(item,),
            room=replace(original.room, object_depths=(
                ("portion_1", 400 + old_table.z * 100),
            )),
        )
        remembered = SavedObjectKnowledge(
            "record_1",
            "apple",
            None,
            600,
            0,
            True,
            42,
            False,
            None,
            place_status="missing",
            instance_id="portion_1",
            depth=600,
        )
        loaded = LoadedPetData(
            PetState(),
            PetSettings(),
            AdaptiveMemory(),
            True,
            world=snapshot,
            object_memory=ObjectMemorySnapshot((remembered,), 2),
        )
        result = migrate_maisonette(loaded)
        assert (
            result.world is not None
            and result.world.room is not None
            and result.object_memory is not None
        )
        changed = result.world.objects[0]
        assert changed.position is not None
        table = next(f for f in self.layout.furniture if f.id == "table")
        self.assertAlmostEqual(changed.position.x, table.x)
        self.assertAlmostEqual(changed.position.height, 48)
        self.assertAlmostEqual(result.world.room.depth_for("portion_1"), table.z)
        self.assertEqual(replace(changed, position=item.position), item)
        knowledge = result.object_memory.entries[0]
        self.assertEqual(knowledge.place_status, "missing")
        self.assertEqual(knowledge.age_seconds, 42)
        self.assertNotEqual(
            (knowledge.x, knowledge.depth), (changed.position.x, table.z)
        )
        self.assertEqual(result.object_memory.next_record_id, 2)
