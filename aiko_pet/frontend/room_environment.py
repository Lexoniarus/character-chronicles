"""Room distances and sensory coverage for the shared object coordinators."""

from __future__ import annotations

import math
from collections.abc import Callable, Iterator
from dataclasses import replace

from ..application.scene_contracts import ScenePoseRead
from ..infrastructure.world_motion import motion_parameters
from ..pet.balance import BALANCE
from ..pet.mind.object_attention import ObjectAttention
from ..pet.mind.object_knowledge import ObjectKnowledge
from ..pet.mind.object_perception import ObjectObservation
from ..world.contracts import ObjectState, WorldObjectSnapshot
from ..world.maisonette import MaisonetteGeometry, MaisonetteLayout
from ..world.maisonette_navigation import MaisonetteNavigator
from ..world.motion import MotionParameters
from ..world.room import RoomPoint
from ..world.state import WorldState

# Measured native Aiko Loot palm contact, shared by pickup and put-down.
GROUND_CONTACT_DISTANCE = 82.3


class RoomEnvironment:
    def __init__(self, world: WorldState, geometry: MaisonetteGeometry) -> None:
        self.world, self.geometry = world, geometry
        self.heading = 0.0
        self.look_heading: float | None = None
        self.effective_pose: Callable[[], ScenePoseRead | None] = lambda: None
        self.effective_heading: Callable[[], float | None] = lambda: None
        self.eye_height: Callable[[float], float] = lambda standing: standing

    @property
    def position(self) -> RoomPoint:
        room = self.world.snapshot().room
        assert room is not None
        return room.pet

    def object_point(self, instance: str) -> RoomPoint | None:
        item, room = self.world.get(instance), self.world.snapshot().room
        return (
            RoomPoint(item.position.x, room.depth_for(instance))
            if item.position is not None and room is not None
            else None
        )

    def distance_to_place(self, known: ObjectKnowledge) -> float:
        layout = self.geometry.layout
        effective = self.effective_pose()
        origin = ({"x": effective.x, "z": effective.z,
                   "elevation": effective.elevation}
                  if effective else layout.pose(self.position))
        target = layout.pose(RoomPoint(known.x, known.depth), known.height)
        return (
            math.dist(
                (origin["x"], origin["elevation"], origin["z"]),
                (target["x"], target["elevation"], target["z"]),
            )
            * 100
        )

    def covers_place(
        self,
        known: ObjectKnowledge,
        attention: ObjectAttention,
    ) -> bool:
        return (
            attention.mode == "survey"
            and attention.place == known.token
            and self.sees_place(known, attention)
        )

    @staticmethod
    def observation_distance(
        seen: ObjectObservation,
        known: ObjectKnowledge,
    ) -> float:
        return math.hypot(
            seen.x - known.x,
            seen.height - known.height,
            (seen.depth - known.depth) if seen.depth is not None else 0,
        )

    def distance_to_object(self, instance: str) -> float:
        point = self.object_point(instance)
        return self.geometry.distance(self.position, point) if point else math.inf

    def _sees(
        self, point: RoomPoint, height: float, attention: ObjectAttention
    ) -> bool:
        original = self.position
        layout = self.geometry.layout
        effective = self.effective_pose()
        origin = RoomPoint(
            effective.x * 100 + 400,
            effective.z * 100 + 400 + (effective.floor or 0) * layout.floor_offset,
        ) if effective is not None else original
        if isinstance(layout, MaisonetteLayout) and (
            layout.in_stair(origin)
            or layout.in_stair(point)
            or layout.floor(origin) != layout.floor(point)
        ):
            return False
        dx, dz = point.x - origin.x, point.depth - origin.depth
        distance = math.hypot(dx, dz)
        if attention.mode == "unavailable" or distance / 100 > BALANCE.number(
            "spatial_attention", "notice_metres"
        ):
            return False
        effective_heading = self.effective_heading()
        heading = self.heading if effective_heading is None else effective_heading
        if self.look_heading is not None:
            heading = self.look_heading
        if (
            distance / 100 > BALANCE.number("spatial_attention", "near_metres")
            and dx * math.sin(heading) - dz * math.cos(heading) < 0
        ):
            return False
        floor_y = layout.floor(origin) * layout.floor_rise * 100
        eye = (self.eye_height(BALANCE.number(
            "spatial_attention", "eye_height_metres")) * 100
               + (effective.elevation * 100 if effective else floor_y))
        height += layout.floor(point) * layout.floor_rise * 100
        for item in self.geometry.layout.furniture:
            if not item.blocking:
                continue
            lower, upper = 0.0, 1.0 - 1e-9
            for start, delta, left, right in (
                (origin.x, dx, item.x - item.width / 2, item.x + item.width / 2),
                (origin.depth, dz, item.z - item.depth / 2, item.z + item.depth / 2),
                (eye, height - eye, item.elevation, item.elevation + item.height),
            ):
                if abs(delta) < 1e-12:
                    if not left <= start <= right:
                        upper = -1
                        break
                else:
                    first, last = sorted((
                        (left - start) / delta,
                        (right - start) / delta,
                    ))
                    lower, upper = max(lower, first), min(upper, last)
            if lower <= upper:
                return False
        return True

    def sees_instance(self, instance: str, attention: ObjectAttention) -> bool:
        if attention.mode == "unavailable":
            return False
        item = self.world.get(instance)
        if item.state == ObjectState.PET_HELD:
            return True
        if attention.mode == "object" and attention.instance != instance:
            return False
        point = self.object_point(instance)
        return bool(
            point is not None
            and item.position is not None
            and self._sees(point, item.position.height, attention)
        )

    def sees_place(self, known: ObjectKnowledge, attention: ObjectAttention) -> bool:
        return (
            attention.mode != "object" or attention.place == known.token
        ) and self._sees(RoomPoint(known.x, known.depth), known.height, attention)

    def same_place(self, instance: str, known: ObjectKnowledge) -> bool:
        point = self.object_point(instance)
        return point is not None and abs(point.depth - known.depth) < 1

    def approach_target(self, point: RoomPoint) -> RoomPoint | None:
        """Find a full-size body station for the measured native floor contact."""
        layout = self.geometry.layout
        centre_depth = (
            400 + layout.floor(point) * layout.floor_offset
            if isinstance(layout, MaisonetteLayout)
            else layout.depth / 2
        )
        dx, dz = layout.width / 2 - point.x, centre_depth - point.depth
        for candidate in self._contact_circle(point, dx, dz):
            if (layout.can_place(candidate.x, candidate.depth, layout.pet_radius)
                    and self._clear_contact(candidate, point)):
                return candidate
        return None

    @staticmethod
    def _contact_circle(
        point: RoomPoint, dx: float, dz: float,
    ) -> Iterator[RoomPoint]:
        direction = math.atan2(dz, dx) if math.hypot(dx, dz) > 1e-9 else math.pi / 2
        angles = [0.0]
        for step in range(1, 8):
            angles.extend((step * math.pi / 8, -step * math.pi / 8))
        angles.append(math.pi)
        for angle in angles:
            x = point.x + math.cos(direction + angle) * GROUND_CONTACT_DISTANCE
            z = point.depth + math.sin(direction + angle) * GROUND_CONTACT_DISTANCE
            if x >= 0 and z >= 0:
                yield RoomPoint(x, z)

    def _clear_contact(self, origin: RoomPoint, target: RoomPoint) -> bool:
        layout = self.geometry.layout
        if (layout.floor(origin) != layout.floor(target)
                or layout.in_stair(origin) or layout.in_stair(target)):
            return False
        clearance = MaisonetteNavigator(replace(
            self.geometry, layout=replace(layout, pet_radius=6),
        ))
        return clearance.clear_segment(origin, target)

    def put_down_target(self, heading: float) -> RoomPoint | None:
        """Choose a free forward floor origin; never shorten to under the root."""
        layout = self.geometry.layout
        for candidate in self._contact_circle(
            self.position, math.sin(heading), -math.cos(heading),
        ):
            if (layout.can_place(candidate.x, candidate.depth, 6)
                    and self._clear_contact(self.position, candidate)):
                return candidate
        return None

    def at_pickup_contact(self, point: RoomPoint) -> bool:
        target = self.approach_target(point)
        return (
            target is not None and self.geometry.distance(self.position, target) <= 0.5
        )

    def ground_interval(self, item: WorldObjectSnapshot) -> tuple[float, float]:
        assert item.position is not None
        point = self.object_point(item.instance_id)
        assert point is not None
        layout = self.geometry.layout
        radius = max(item.footprint.left, item.footprint.right)
        left, right = self.world.snapshot().surface.ground_interval(item.footprint)
        blocked = [
            (entry.x - entry.width / 2 - radius, entry.x + entry.width / 2 + radius)
            for entry in layout.furniture
            if entry.blocking and abs(point.depth - entry.z) <= entry.depth / 2 + radius
        ]
        for lower, upper in blocked:
            if point.x < lower:
                right = min(right, lower - 0.01)
            elif point.x > upper:
                left = max(left, upper + 0.01)
            else:
                return point.x, point.x
        return left, right

    @staticmethod
    def motion_parameters() -> MotionParameters:
        native = motion_parameters()
        return replace(
            native,
            gravity=native.gravity / 4,
            minimum_bounce_speed=native.minimum_bounce_speed / 4,
            settling_speed=native.settling_speed / 4,
            inward_factor=native.inward_factor,
        )
