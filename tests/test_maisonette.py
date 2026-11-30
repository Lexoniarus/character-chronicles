"""Two-floor routes and migration on synthetic, isolated owner snapshots."""

import unittest
from dataclasses import replace

from aiko_pet.application.session import LoadedPetData
from aiko_pet.application.settings import PetSettings
from aiko_pet.frontend.room_movement import RoomMovement
from aiko_pet.infrastructure.maisonette import load_maisonette
from aiko_pet.infrastructure.maisonette_migration import migrate_maisonette
from aiko_pet.pet.mind.adaptive_models import AdaptiveMemory
from aiko_pet.pet.state import PetState
from aiko_pet.world.contracts import WorldSurface
from aiko_pet.world.maisonette import FloorArea
from aiko_pet.world.maisonette_navigation import MaisonetteNavigator
from aiko_pet.world.room import RoomPoint, RoomSpatialState
from aiko_pet.world.state import WorldState


class MaisonetteTests(unittest.TestCase):
    def setUp(self) -> None:
        self.geometry = load_maisonette()
        self.navigator = MaisonetteNavigator(self.geometry)

    def test_bed_and_desk_require_the_stair_link(self) -> None:
        start = self.geometry.layout.spawn
        for name in ("bed", "desk"):
            goal = self.geometry.anchor(name)
            route = self.navigator.find_route(start, goal)
            self.assertIsNotNone(route)
            assert route is not None
            bottom, top = self.geometry.layout.portals
            self.assertIn((bottom, top), tuple(zip(route.points, route.points[1:])))
            for a, b in zip(route.points, route.points[1:]):
                if (a, b) != (bottom, top):
                    self.assertTrue(self.navigator.clear_segment(a, b), (a, b))

    def test_stair_projection_is_continuous_and_saved_midpoints_can_resume(
        self,
    ) -> None:
        layout = self.geometry.layout
        bottom, top = layout.portals
        leg = self.navigator.leg_between(bottom, top)
        assert leg is not None
        first = layout.pose(leg.point(0.000001))
        last = layout.pose(leg.point(0.999999))
        self.assertAlmostEqual(first["z"], layout.pose(bottom)["z"], places=4)
        self.assertAlmostEqual(last["elevation"], layout.floor_rise, places=4)
        midpoint = leg.point(0.5)
        self.assertTrue(layout.in_stair(midpoint))
        for goal in (self.geometry.anchor("bed"), self.geometry.layout.spawn):
            self.assertIsNotNone(self.navigator.find_route(midpoint, goal))

    def test_unreachable_goals_and_cross_floor_shortcuts_are_rejected(self) -> None:
        start = self.geometry.layout.spawn
        self.assertIsNone(self.navigator.find_route(start, RoomPoint(400, 900)))
        self.assertFalse(self.navigator.clear_segment(start, RoomPoint(226, 1578)))
        self.assertIsNone(self.navigator.find_route(start, RoomPoint(400, 50)))

    def test_bedroom_route_uses_the_hall_without_entering_the_office(self) -> None:
        top = self.geometry.layout.portals[1]
        route = self.navigator.find_route(top, self.geometry.anchor("bed"))
        self.assertIsNotNone(route)
        assert route is not None
        for point in route.points:
            self.assertGreaterEqual(self.geometry.layout.pose(point)["z"], -1.39)

    def test_tiny_corner_crossings_are_rejected_even_between_free_endpoints(
        self,
    ) -> None:
        layout = replace(self.geometry.layout, furniture=(), areas=(
            FloorArea((-3, 3, -3, 3), ((0, 1, 0, 1),)),
            self.geometry.layout.areas[1],
        ))
        geometry = replace(self.geometry, layout=layout)
        navigator = MaisonetteNavigator(geometry)
        first, last = RoomPoint(378.5, 381), RoomPoint(381, 378.5)
        for point in (first, last):
            self.assertTrue(layout.can_place(point.x, point.depth, 21))
        self.assertFalse(navigator.clear_segment(first, last))

    def test_office_route_enters_its_single_door_from_the_hall(self) -> None:
        route = self.navigator.find_route(
            self.geometry.layout.portals[1], self.geometry.anchor("desk")
        )
        self.assertIsNotNone(route)
        assert route is not None
        crossings = []
        for start, end in zip(route.points, route.points[1:]):
            a, b = (self.geometry.layout.pose(p) for p in (start, end))
            if a["z"] > -0.70 >= b["z"]:
                t = (-0.70 - a["z"]) / (b["z"] - a["z"])
                crossings.append(a["x"] + t * (b["x"] - a["x"]))
        self.assertEqual(len(crossings), 1)
        self.assertGreaterEqual(crossings[0], -0.55 + 0.21)
        self.assertLessEqual(crossings[0], 0.55 - 0.21)

    def test_revision_two_recovers_a_position_on_the_new_bedroom_wall(self) -> None:
        world = WorldState(WorldSurface(800, 225, 6), {})
        old = RoomPoint(117, 1500)  # x=-2.83 m, z=1 m on floor 1.
        world.locate_in_room(
            RoomSpatialState(pet=old, layout_id="aiko-maisonette", layout_revision=2)
        )
        loaded = LoadedPetData(
            PetState(), PetSettings(), AdaptiveMemory(), True, world=world.snapshot()
        )
        migrated = migrate_maisonette(loaded)
        assert migrated.world is not None and migrated.world.room is not None
        point = migrated.world.room.pet
        self.assertEqual(self.geometry.layout.floor(point), 1)
        self.assertTrue(self.geometry.layout.can_place(point.x, point.depth, 21))
        self.assertIs(migrated.state, loaded.state)
        self.assertIs(migrated.settings, loaded.settings)
        self.assertEqual(
            migrated.world.room.layout_revision, self.geometry.layout.revision,
        )
        self.assertIs(migrate_maisonette(migrated), migrated)

    def test_layout_revision_one_recovers_positions_without_changing_floor(
        self,
    ) -> None:
        world = WorldState(WorldSurface(800, 225, 6), {})
        world.locate_in_room(
            RoomSpatialState(
                pet=RoomPoint(250, 1195),
                layout_id="aiko-maisonette",
                layout_revision=1,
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
        point = migrated.world.room.pet
        self.assertEqual(self.geometry.layout.floor(point), 1)
        self.assertTrue(self.geometry.layout.can_place(point.x, point.depth, 21))
        self.assertEqual(
            migrated.world.room.layout_revision, self.geometry.layout.revision,
        )
        self.assertIs(migrate_maisonette(migrated), migrated)

    def test_kitchen_targets_remain_reachable_through_the_door(self) -> None:
        for target in ("kitchen", "fridge"):
            route = self.navigator.find_route(
                self.geometry.layout.spawn, self.geometry.anchor(target)
            )
            self.assertIsNotNone(route, target)
            assert route is not None
            for a, b in zip(route.points, route.points[1:]):
                self.assertTrue(self.navigator.clear_segment(a, b), (target, a, b))

    def test_revision_three_recovers_a_position_on_the_new_kitchen_wall(self) -> None:
        world = WorldState(WorldSurface(800, 225, 6), {})
        old = RoomPoint(145, 200)
        world.locate_in_room(
            RoomSpatialState(pet=old, layout_id="aiko-maisonette", layout_revision=3)
        )
        loaded = LoadedPetData(
            PetState(), PetSettings(), AdaptiveMemory(), True, world=world.snapshot()
        )
        migrated = migrate_maisonette(loaded)
        assert migrated.world is not None and migrated.world.room is not None
        point = migrated.world.room.pet
        self.assertEqual(self.geometry.layout.floor(point), 0)
        self.assertTrue(self.geometry.layout.can_place(point.x, point.depth, 21))
        self.assertIs(migrated.state, loaded.state)
        self.assertIs(migrate_maisonette(migrated), migrated)

    def test_route_executor_uses_the_stair_length_and_arrives_once(self) -> None:
        movement = RoomMovement(self.navigator)
        start, goal = self.geometry.layout.spawn, self.geometry.anchor("bed")
        self.assertTrue(movement.start(start, goal))
        point = start
        saw_stairs = False
        for _ in range(200):
            step = movement.advance(point, 0.25, 120)
            point = step.point
            saw_stairs |= self.geometry.layout.in_stair(point)
            if step.arrived:
                break
        self.assertTrue(saw_stairs)
        self.assertEqual(point, goal)
        self.assertEqual(movement.advance(point, 1, 120).point, goal)

    def test_layout_migration_is_idempotent_and_preserves_other_owners(self) -> None:
        state = PetState()
        world = WorldState(WorldSurface(800, 225, 6), {})
        world.locate_in_room(RoomSpatialState())
        loaded = LoadedPetData(
            state, PetSettings(), AdaptiveMemory(), True, world=world.snapshot()
        )
        migrated = migrate_maisonette(loaded)
        self.assertIs(migrated.state, loaded.state)
        self.assertIs(migrated.settings, loaded.settings)
        self.assertEqual(migrated.revision, loaded.revision)
        self.assertIs(migrate_maisonette(migrated), migrated)
        assert migrated.world is not None and migrated.world.room is not None
        point = migrated.world.room.pet
        self.assertTrue(self.geometry.layout.can_place(point.x, point.depth, 21))
        bad = replace(migrated.world.room, layout_revision=999)
        with self.assertRaises(ValueError):
            migrate_maisonette(
                replace(migrated, world=replace(migrated.world, room=bad))
            )
