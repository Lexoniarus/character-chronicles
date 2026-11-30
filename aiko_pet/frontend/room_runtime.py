"""Room environment adapter for existing object perception and interaction."""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import replace
from typing import Literal

from ..application.active_time import ActiveSessionClock, SessionInputs, TimeProgression
from ..application.object_awareness import (
    ObjectAwareness,
    held_type_conflicts_with_memory,
)
from ..application.object_behavior import (
    Approach,
    BehaviorFacts,
    ObjectBehaviorCoordinator,
    SearchMotion,
)
from ..application.object_consumption import ObjectConsumption
from ..application.object_feedback import FeedbackReceipt, ObjectFeedback
from ..application.object_interaction import ObjectInteractionCoordinator
from ..application.object_interaction_state import SearchPosition
from ..application.room_time import RoomTimeSource
from ..application.scene_contracts import (
    SceneActionSubjectRead,
    SceneGazeRead,
    ScenePoseRead,
)
from ..application.session_time import SessionTimeProgression
from ..pet.animation.item_assets import ItemCatalog
from ..pet.balance import BALANCE
from ..pet.consumption import ConsumptionOrigin
from ..pet.mind import PetMind
from ..pet.mind.adaptive import AdaptiveRoutine
from ..pet.mind.object_attention import AttentionMode, ObjectAttention
from ..pet.mind.object_decisions import ObjectUseContext, ObjectUseDecision
from ..pet.mind.object_knowledge import ObjectMemorySnapshot
from ..pet.mind.object_perception import ItemPresentation
from ..pet.routine import context_at
from ..pet.state import PetState
from ..world.contracts import (
    ObjectFootprint,
    ObjectState,
    WorldObjectSnapshot,
    WorldPosition,
)
from ..world.maisonette import MaisonetteGeometry
from ..world.maisonette_navigation import MaisonetteNavigator
from ..world.room import RoomPoint, RoomSpatialState
from ..world.state import WorldState
from .playback import PlaybackOutcome
from .room_drag import RoomDrag
from .room_environment import RoomEnvironment
from .room_leisure import RoomLeisure
from .room_locomotion import RoomLocomotion
from .room_movement import RoomMovement
from .room_orientation import RoomOrientation
from .room_playback import RoomPlayback
from .view_models.object_reactions import format_object_reaction

_HANDOVER_HEIGHT = 25
# The bottom of the close framing crops the normal handover height.


class RoomRuntime:
    """Map spatial reach and movement onto the one existing interaction owner."""

    def __init__(
        self,
        world: WorldState,
        state: PetState,
        mind: PetMind,
        routine: AdaptiveRoutine,
        clock: ActiveSessionClock,
        playback: RoomPlayback,
        *,
        memory: ObjectMemorySnapshot | None,
        inputs: Callable[[], SessionInputs],
        game_open: Callable[[], bool],
        items: ItemCatalog,
        night: Callable[[], bool],
        wandering: Callable[[], bool],
        time_progression: Callable[[SessionTimeProgression], TimeProgression],
        geometry: MaisonetteGeometry,
        time_source: RoomTimeSource | None = None,
    ) -> None:
        self.time_source = time_source or RoomTimeSource()
        self.observe_decision: Callable[[str, str], None] = lambda _a, _r: None
        self.world, self.state, self.mind = world, state, mind
        self.playback, self.inputs, self.game_open = playback, inputs, game_open
        self.items, self.night = items, night
        self.wandering = wandering
        self.geometry = geometry
        self.movement = RoomMovement(MaisonetteNavigator(self.geometry))
        self.environment = RoomEnvironment(world, self.geometry)
        self.awareness = ObjectAwareness(memory)
        self.awareness.spatial = self.environment
        self.awareness.reconcile_books(world.snapshot())
        self.progression = SessionTimeProgression(world, self.awareness.memory)
        admitted_time = time_progression(self.progression)
        self.consumption = ObjectConsumption(
            state,
            mind,
            routine,
            clock=clock,
            progression=admitted_time,
            memory=self.awareness.memory,
        )
        self.now = 0.0
        self.moving = False
        self.orientation = RoomOrientation()
        self.user_holds_route: Callable[[], bool] = lambda: False
        self.attention_ready: Callable[[], None] = lambda: None
        self.attention_holds_route = False
        self.scene_gaze: SceneGazeRead | None = None
        self.survey_record: str | None = None
        self.route_speech: Callable[[], bool] = lambda: False
        self.locomotion = RoomLocomotion(speed=self.geometry.layout.walk_speed * 100)
        self.leisure = RoomLeisure(
            mind.rng,
            self.geometry,
            rest_cycle=playback.rest_cycle,
        )
        self.facing = 1
        self.held_item: str | None = None
        self._held_instance: str | None = None
        self._put_down_point: RoomPoint | None = None
        self._called: RoomPoint | None = None
        self._call_arrival: RoomPoint | None = None
        self._call_serial = 0
        self._activity_arrived: Callable[[bool], None] | None = None
        self._activity_purpose: str | None = None
        self.posture_holds_route: Callable[[], bool] = lambda: False
        self._wander: RoomPoint | None = None
        self._offered: tuple[str, float, str] | None = None
        self._dragged: RoomDrag | None = None
        self._gesture_serial = 0
        self._motion_parameters = self.environment.motion_parameters()
        self.interaction = ObjectInteractionCoordinator(
            world,
            play=self._play_object_action,
            stop=playback.cancel_action,
            select_item=self._select_item,
            consume=self._consume,
            resolve_instance=self.awareness.instance_for_record,
            record_for_instance=self.awareness.record_for_instance,
            can_acquire=self._can_acquire,
            ground_x=lambda _item: (
                self._put_down_point.x if self._put_down_point else self.position.x
            ),
            hand_type_conflicts=lambda record, instance: (
                held_type_conflicts_with_memory(
                    self.awareness.memory.get(record),
                    instance,
                    world.snapshot(),
                )
            ),
            completed=self._completed,
            memory=self.awareness.memory,
            decide=self._decide,
            feedback=self._feedback,
            cancel_feedback=playback.player.cancel,
            now=lambda: self.now,
            inspection_seconds=BALANCE.number("object_behavior", "inspection_seconds"),
            animated_inspection=playback.supports_action("inspect_item"),
            inspection_hint=playback.inspection_hint,
            experience=state.experience_interaction,
            begin_handover=lambda item, record: self.consumption.begin_handover(
                world,
                item,
                inputs(),
                memory_id=record,
            ),
            acknowledge_handover=lambda item, record: (
                self.consumption.acknowledge_handover(
                    world,
                    item,
                    inputs(),
                    memory_id=record,
                )
            ),
            finish_handover=lambda item: self.consumption.finish_handover(world, item),
        )
        self.behavior = ObjectBehaviorCoordinator(
            state, self.awareness, self.interaction, world
        )
        self.interaction.prepare_put_down = self._prepare_put_down
        self.behavior.request_orientation()
        playback.receive = self.interaction.receive
        if world.snapshot().room is None:
            world.locate_in_room(
                RoomSpatialState(
                    pet=(self.geometry.layout.spawn),
                    layout_id=self.geometry.layout.id,
                    layout_revision=self.geometry.layout.revision,
                )
            )
        if (
            self.spatial.geometry_version != 2
            or self.spatial.layout_id != self.geometry.layout.id
            or self.spatial.layout_revision != self.geometry.layout.revision
        ):
            raise ValueError("Der gespeicherte Raum benötigt eine passende Migration.")
        safe_position = self.movement.recover_position(self.position)
        world.locate_in_room(replace(self.spatial, pet=safe_position))

    @property
    def spatial(self) -> RoomSpatialState:
        room = self.world.snapshot().room
        assert room is not None
        return room

    @property
    def position(self) -> RoomPoint:
        return self.spatial.pet

    @property
    def call_id(self) -> int | None:
        return self._call_serial if self._call_arrival is not None else None

    def _select_item(self, item: str | None) -> None:
        if item is not None:
            held = next(
                (
                    obj
                    for obj in self.world.snapshot().objects
                    if obj.state == ObjectState.PET_HELD and obj.definition_id == item
                ),
                None,
            )
            if held is not None:
                self._put_down_point = None
                self._held_instance = held.instance_id
                self._depth(held.instance_id, self.position.depth)
        elif self._held_instance is not None:
            released = self.world.get(self._held_instance)
            if released.state == ObjectState.RESTING:
                depth = (self._put_down_point.depth if self._put_down_point
                         else self.position.depth)
                self._depth(released.instance_id, depth)
                record = self.awareness.record_for_instance(released.instance_id)
                if record is not None:
                    self.awareness.memory.observe_depth(record, depth)
            self._held_instance = None
            self._put_down_point = None
        self.held_item = item

    def _play_object_action(self, name: str) -> int:
        instance = self.interaction.instance_id or self._held_instance
        subject = None
        if instance is not None:
            item = self.world.get(instance)
            use: Literal["hold", "inspect", "eat", "drink", "game"]
            use = (
                ("drink" if item.definition_id == "energy_drink" else "eat")
                if name == "eat"
                else "inspect"
                if name.startswith("inspect")
                else "hold"
            )
            point = self.environment.object_point(instance)
            if name == "put_down":
                point = self._put_down_point
            target = (
                ScenePoseRead(
                    **self.geometry.layout.pose(
                        point,
                        0
                        if name == "put_down"
                        else item.position.height
                        if item.position
                        else 0,
                    )
                )
                if point
                else None
            )
            subject = SceneActionSubjectRead(
                instance,
                item.definition_id,
                "world",
                use,
                target,
            )
        identity = self.playback.play_action(name)
        self.playback.action_subject = subject
        return identity

    def _prepare_put_down(self) -> bool:
        point = self.environment.put_down_target(self.environment.heading)
        self._put_down_point = point
        if point is None:
            if self.playback.activity != "hold_item":
                self.playback.play_action("hold_item")
            self.observe_decision("put_down", "no_free_floor_contact")
            return False
        self.environment.heading = math.atan2(
            point.x - self.position.x, self.position.depth - point.depth,
        )
        self.orientation.cancel()
        return True

    def held_subject(self) -> SceneActionSubjectRead | None:
        if self._held_instance is None:
            return None
        item = self.world.get(self._held_instance)
        return (
            SceneActionSubjectRead(
                item.instance_id,
                item.definition_id,
                "world",
                "hold",
            )
            if item.state == ObjectState.PET_HELD
            else None
        )

    @property
    def drag_ready(self) -> bool:
        return bool(self._dragged and self._dragged.ready)

    @property
    def drag_instance(self) -> str | None:
        return self._dragged.instance if self._dragged else None

    def _completed(self, record: str, consumed: bool) -> None:
        self.awareness.intentions.complete(record, self.now, consumed=consumed)
        self.behavior.request_orientation()
        self.playback.cancel_action()

    def _consume(
        self, key: str, item: str, record: str, origin: ConsumptionOrigin
    ) -> bool:
        return self.consumption.commit(
            self.world,
            key,
            item,
            origin,
            self.inputs(),
            memory_id=record,
        ).accepted

    def _feedback(self, cue: ObjectFeedback) -> None:
        reaction = self.mind.select_reaction(
            cue.event, self.state, context_at(self.time_source.wall()), self.now
        )
        if reaction is None:
            self.interaction.receive_feedback(FeedbackReceipt(cue.key, True))
            return
        self.playback.speak(
            format_object_reaction(reaction, cue.identity, self.items)
            if reaction
            else None,
            subject=cue.record_id,
            animate=False,
            require_presentation=False,
            completed=lambda outcome: self.interaction.receive_feedback(
                FeedbackReceipt(
                    cue.key,
                    outcome in (PlaybackOutcome.COMPLETED, PlaybackOutcome.DISMISSED),
                ),
            ),
        )

    def _can_acquire(self, instance: str) -> bool:
        if self.posture_holds_route():
            return False
        item = self.world.get(instance)
        if item.position is None:
            return False
        point = RoomPoint(item.position.x, self.spatial.depth_for(instance))
        resting_contact = (
            item.state == ObjectState.RESTING
            and self.environment.at_pickup_contact(point)
        )
        return self.behavior.can_acquire(
            instance,
            object_state=item.state,
            reachable=(
                (
                    resting_contact
                    or (
                        item.state == ObjectState.USER_HELD
                        and self.geometry.distance(self.position, point) <= 100
                    )
                )
                and (
                    item.state != ObjectState.USER_HELD
                    or 4 <= item.position.height <= 100
                )
            ),
            offer_ready=self._dragged.ready if self._dragged else True,
            now=self.now,
            facts=BehaviorFacts(game_open=self.game_open()),
        )

    def _face_pickup_target(self, point: RoomPoint) -> bool:
        """Finish the visible turn before the existing pickup timeline begins."""
        dx, dz = point.x - self.position.x, self.position.depth - point.depth
        desired = math.atan2(dx, dz)
        if self.orientation.request(
            desired,
            self.environment.heading,
            navigation=True,
        ):
            return False
        self.environment.heading = desired
        if dx:
            self.facing = 1 if dx > 0 else -1
        return True

    def call(self, point: RoomPoint) -> None:
        if self.state.sleeping:
            raise ValueError("Aiko schläft gerade.")
        if not self.geometry.layout.can_place(
            point.x, point.depth, self.geometry.layout.pet_radius
        ):
            raise ValueError("Dort kann Aiko nicht stehen.")
        target = self.geometry.accessible(point)

        def start() -> None:
            self.pause_route()
            self._called = self._call_arrival = target
            self._call_serial += 1

        self.interaction.interrupt(start)
        self.awareness.intentions.cancel(self.now)

    def pause_route(self) -> None:
        self.orientation.cancel()
        self._finish_activity(False)
        self._called = self._wander = None
        self._call_arrival = None
        self.moving = False
        self.movement.cancel()
        self.locomotion.stop_walk()
        self.leisure.suspend(self.now, cancel_outing=True)

    def prepare_table_game(self, arrived: Callable[[bool], None]) -> None:
        """Walk to a room activity using the normal route, never teleport."""
        self.prepare_activity("sofa", arrived, purpose="game")

    def prepare_activity(
        self,
        key: str,
        arrived: Callable[[bool], None],
        *,
        purpose: str,
    ) -> None:
        self.cancel_drag()
        self._release_offer()
        self.pause_route()
        try:
            target = self.geometry.anchor(key)
        except StopIteration:
            if key != "sofa":
                raise ValueError("Unbekannter Möbelkontakt.") from None
            target = self.geometry.anchor("table")
        if self.movement.plan(self.position, target) is None:
            raise ValueError("Aiko kann den Spielplatz gerade nicht erreichen.")
        self._called = target
        self._activity_arrived = arrived
        self._activity_purpose = purpose

    def _finish_activity(self, success: bool) -> None:
        callback, self._activity_arrived = self._activity_arrived, None
        self._activity_purpose = None
        if callback is not None:
            callback(success)

    def place(self, definition: str, point: RoomPoint) -> str:
        point = self._item_placement(definition, point)
        footprint = ObjectFootprint(6, 6)
        x = self.world.snapshot().surface.ground_x(point.x, footprint)
        item = self.world.place_resting(definition, x, footprint)
        self._depth(item.instance_id, point.depth)
        self.behavior.refresh_after_placement()
        return item.instance_id

    def _depth(self, instance: str, depth: float) -> None:
        depths = dict(self.spatial.object_depths)
        depths[instance] = depth
        self.world.locate_in_room(
            replace(self.spatial, object_depths=tuple(depths.items()))
        )

    def relocate(self, instance: str, revision: int, point: RoomPoint) -> None:
        item = self.world.get(instance)
        point = self._item_placement(item.definition_id, point)
        if item.state != ObjectState.RESTING:
            raise ValueError("Dieser Gegenstand wird gerade benutzt.")
        self.world.move_in_room(instance, point, 0, expected_revision=revision)
        self.behavior.refresh_after_placement()

    def offer(self, definition: str) -> None:
        if (
            self._offered is not None
            or self._dragged is not None
            or self.game_open()
            or self.state.sleeping
        ):
            raise ValueError("Aiko kann gerade nichts entgegennehmen.")
        self.pause_route()
        x = self.world.snapshot().surface.ground_x(
            self.position.x, ObjectFootprint(6, 6)
        )
        position = WorldPosition(x, 60)
        item = self.world.create_held(definition, position, ObjectFootprint(6, 6))
        self._depth(item.instance_id, self.position.depth)
        self._offered = item.instance_id, self.now, f"offer_{item.instance_id}"

    def offer_existing(self, instance: str, revision: int) -> None:
        if (
            self._offered is not None
            or self._dragged is not None
            or self.game_open()
            or self.state.sleeping
        ):
            raise ValueError("Aiko kann gerade nichts entgegennehmen.")
        self.pause_route()
        item = self.world.take_resting(instance, expected_revision=revision)
        x = self.world.snapshot().surface.ground_x(self.position.x, item.footprint)
        item = self.world.move_held(
            instance, WorldPosition(x, 60), expected_revision=item.revision
        )
        self._depth(instance, self.position.depth)
        self._offered = instance, self.now, f"offer_{instance}_{item.revision}"

    def begin_drag(
        self,
        instance: str | None = None,
        revision: int = 0,
        *,
        definition: str | None = None,
    ) -> None:
        if self._dragged is not None or self._offered is not None:
            raise ValueError("Ein Gegenstand wird bereits gehalten.")
        self.pause_route()

        if instance is None:
            if definition is None:
                raise ValueError("Kein Gegenstand ausgewählt.")
            item = self.world.create_held(
                definition,
                WorldPosition(self.position.x, 0),
                ObjectFootprint(6, 6),
            )
            original, depth = None, self.position.depth
            self._depth(item.instance_id, depth)
        else:
            item = self.world.get(instance)
            if item.position is None:
                raise ValueError("Dieser Gegenstand liegt nicht im Zimmer.")
            original, depth = item.position, self.spatial.depth_for(instance)
            take_attention = ObjectAttention(
                "survey",
                (self.facing, 0),
                (self.position.x, 60),
                122.5,
            )
            witnessed = self.environment.sees_instance(instance, take_attention)
            self.world.take_resting(instance, expected_revision=revision)
            record = (
                self.awareness.witness_take(
                    instance,
                    position=(original.x, original.height),
                    now=self.now,
                    attention=take_attention,
                    committed=self.interaction.focus_record,
                    depth=depth,
                )
                if witnessed
                else None
            )
            if record is not None:
                self.interaction.target_taken(record)
        self._gesture_serial += 1
        self._dragged = RoomDrag(
            item.instance_id, original, depth, f"room_drag_{self._gesture_serial}"
        )
        self.behavior.refresh_after_placement()

    def move_drag(
        self,
        point: RoomPoint,
        height: float,
        *,
        inside: bool,
        face: tuple[float, float] | None = None,
    ) -> None:
        drag = self._dragged
        if drag is None:
            raise ValueError("Kein Gegenstand wird gezogen.")
        item = self.world.get(drag.instance)
        if not inside:
            drag.inside = False
            drag.ready = False
            drag.presentation = None
            return
        point = self._placement(point)
        self.world.move_in_room(
            drag.instance, point, height, expected_revision=item.revision
        )
        drag.inside = True
        drag.presentation = ItemPresentation(drag.gesture, *face) if face else None

    def cancel_drag(self) -> None:
        if self._dragged is None:
            return
        drag = self._dragged
        item = self.world.get(drag.instance)
        if drag.original is None:
            self.world.remove(drag.instance, expected_revision=item.revision)
        else:
            self.world.return_user_held(
                drag.instance, drag.original.x, expected_revision=item.revision
            )
            self._depth(drag.instance, drag.depth)
        self._dragged = None
        self.behavior.refresh_after_placement()

    def drop_drag(
        self,
        point: RoomPoint,
        *,
        offer: bool,
        height: float = 0,
    ) -> None:
        drag = self._dragged
        if drag is None:
            raise ValueError("Kein Gegenstand wird gezogen.")
        instance = drag.instance
        item = self.world.get(instance)
        point = (
            self._placement(point)
            if offer
            else self._item_placement(item.definition_id, point)
        )
        self.world.move_in_room(
            instance, point, height, expected_revision=item.revision
        )
        if not (offer and self.interaction.offer_on_release(instance)):
            self._release_to_floor(instance)
        self._dragged = None
        self.behavior.refresh_after_placement()

    @property
    def explicit_route_active(self) -> bool:
        return self._activity_arrived is not None

    def gaze_snapshot(self) -> SceneGazeRead | None:
        return None if self.state.sleeping else self.scene_gaze

    def offer_gaze(self) -> SceneGazeRead | None:
        instance = (
            self._dragged.instance
            if self._dragged is not None and self._dragged.presentation is not None
            else self._offered[0]
            if self._offered is not None
            else None
        )
        if instance is None:
            return None
        item = self.world.get(instance)
        point = self.environment.object_point(instance)
        if point is None or item.position is None:
            return None
        pose = self.geometry.layout.pose(point, item.position.height)
        return SceneGazeRead(
            "target",
            "room",
            "cursor",
            pose["x"],
            pose["elevation"],
            pose["z"],
        )

    def activity_gaze(self) -> SceneGazeRead | None:
        point = (
            self.geometry.anchor("table")
            if self.game_open()
            else self._called
            if self.explicit_route_active
            else self.geometry.anchor("bed")
            if self.night()
            else None
        )
        if point is None:
            return None
        pose = self.geometry.layout.pose(point, 65)
        return SceneGazeRead(
            "target",
            "room",
            "survey",
            pose["x"],
            pose["elevation"],
            pose["z"],
        )

    def update(self, seconds: float) -> None:
        self.now += seconds
        self.moving = False
        self.world.advance_motion(
            seconds,
            self._motion_parameters,
            bounds_for=self.environment.ground_interval,
        )
        self.interaction.update()
        if self.state.sleeping or (
            self.interaction.active
            and not (self.interaction.approaching or self.interaction.searching)
        ):
            self.orientation.cancel()
        target = self.awareness.intentions.goal
        focused = self.awareness.memory.get(self.interaction.focus_record or "")
        point = focused or target
        side = self.behavior.orientation_side if not self.interaction.active else None
        direction = (
            (side, 0.0)
            if side is not None
            else (
                ((point.x - self.position.x) / 122.5, (point.height - 60) / 122.5)
                if point is not None
                else self.locomotion.gaze or (self.facing, -0.1)
            )
        )
        mode: AttentionMode = (
            "unavailable"
            if self.state.sleeping
            else "object"
            if self.interaction.active and not self.interaction.searching
            else "survey"
        )
        if side is not None and not self.interaction.active:
            mode = "survey"
        attention = ObjectAttention(
            mode,
            direction,
            (self.position.x, 60),
            122.5,
            focused_place=point is not None,
            place=point.token if point is not None else None,
            instance=self.awareness.instance_for_record(
                self.interaction.focus_record or (target.token if target else ""),
            ),
        )
        # The focus key is an internal record; presentation IDs are not knowledge.
        if self.survey_record is not None and mode == "survey":
            attention = replace(attention, place=self.survey_record)
        presentation = None
        if self._offered is not None and self.behavior.orientation_side is None:
            instance, started, gesture = self._offered
            presentation = instance, ItemPresentation(gesture, 0, 0)
            attention = ObjectAttention("cursor", (0, 0), (self.position.x, 60), 122.5)
        drag = self._dragged
        if drag is not None and drag.presentation is not None and side is None:
            presentation = drag.instance, drag.presentation
            direction = (drag.presentation.x, -drag.presentation.y)
            attention = ObjectAttention(
                "cursor", direction, (self.position.x, 60), 122.5
            )
        if self.state.sleeping:
            attention = replace(attention, mode="unavailable")
            presentation = None
        previewing = drag is not None and self.playback.player.subject == drag.gesture
        ordinary_call_held = self.user_holds_route() and self._activity_arrived is None
        called = self._called is not None and not ordinary_call_held
        facts = BehaviorFacts(
            game_open=self.game_open(),
            character_action_busy=called or self.posture_holds_route(),
            carrying=drag is not None,
            playback_busy=self.playback.player.active and not previewing,
            user_action_pending=called,
        )
        observation = self.behavior.observe(
            self.world.snapshot(),
            now=self.now,
            x=self.position.x,
            width=122.5,
            presentation=presentation,
            attention=attention,
            facts=facts,
        )
        self.attention_ready()
        if (
            self.attention_holds_route
            and self.contact_interruptible
            and not self.explicit_route_active
        ):
            if self.orientation.current and self.orientation.current.navigation:
                self.orientation.cancel()
            self.locomotion.stop_walk()
            return
        if drag is not None:
            decision = (
                self.behavior.assess_offer(drag.instance, facts=facts)
                if observation.observe_offer and drag.inside
                else None
            )
            item = self.world.get(drag.instance)
            near = (
                item.position is not None
                and self.geometry.distance(
                    self.position,
                    RoomPoint(item.position.x, self.spatial.depth_for(drag.instance)),
                )
                < 110
                and abs(item.position.height - _HANDOVER_HEIGHT) < 16.25
            )
            drag.ready = bool(decision and decision.use and near)
            record = self.awareness.record_for_instance(drag.instance)
            if decision is not None and record is not None:
                cue = record, decision.use
                if drag.feedback != cue and not self.interaction.active:
                    drag.feedback = cue
                    known = self.awareness.memory.get(record)
                    reaction = self.mind.select_reaction(
                        "object_offer" if decision.use else "object_refuse",
                        self.state,
                        context_at(self.time_source.wall()),
                        self.now,
                    )
                    self.playback.speak(
                        format_object_reaction(
                            reaction, known.identity if known else None, self.items
                        )
                        if reaction
                        else None,
                        subject=drag.gesture,
                        animate=False,
                        require_presentation=False,
                    )
        if self._offered is not None:
            instance, started, _gesture = self._offered
            if self.now - started >= 1.5:
                if self.interaction.offer_on_release(instance):
                    self._offered = None
                elif self.now - started > 8:
                    self._release_to_floor(instance)
                    self._offered = None
        motion = self.behavior.advance(
            observation.goal,
            blocked=observation.blocked,
            search_position=SearchPosition(6, 794, self.position.x),
        )
        destination = None
        if (
            self.night()
            and not self.state.sleeping
            and not self.interaction.active
            and self.state.lived_seconds >= self.state.sleep_episode.protect_until
        ):
            self._wander = self.geometry.accessible(self.geometry.anchor("bed"))
        if isinstance(motion, SearchMotion):
            destination = RoomPoint(
                max(6, min(794, motion.center)),
                focused.depth if focused else self.position.depth,
            )
        elif isinstance(motion, Approach):
            focused_instance = self.awareness.instance_for_record(motion.target.token)
            known = self.awareness.memory.get(motion.target.token)
            remembered_place = RoomPoint(
                motion.target.x, known.depth if known else self.position.depth
            )
            destination = self.environment.approach_target(remembered_place)
            if destination is None:
                self.behavior.unreachable(now=self.now)
                self.pause_route()
            if focused_instance is not None and self._can_acquire(focused_instance):
                contact = self.environment.object_point(focused_instance)
                if contact is not None and self._face_pickup_target(contact):
                    self.interaction.arrive()
                destination = None
        if (
            not self.interaction.active
            and (not self.playback.player.active or self.route_speech())
            and self.playback.activity == "idle"
        ):
            if not ordinary_call_held:
                destination = self._called or destination
            if (
                destination is None
                and self.wandering()
                and self._wander is None
                and self._called is None
            ):
                self._wander = self.leisure.destination(self.now, self.position)
            destination = destination or (
                self._wander if self.wandering() or self.night() else None
            )
        if (
            destination is None
            or self._offered is not None
            or self._dragged is not None
            or (self.game_open() and self._activity_arrived is None)
            or self.state.sleeping
            or (self.state.energy < 15 and self._activity_purpose != "bed")
            or self.posture_holds_route()
            or self.playback.activity != "idle"
        ):
            has_focus = bool(drag or side is not None or point is not None)
            face_player = drag is None and self.position == self._call_arrival
            if (
                (not has_focus or face_player)
                and not self.interaction.active
                and not self.playback.player.active
                and self.playback.activity == "idle"
                and not self.game_open()
                and not self.state.sleeping
            ):
                self.locomotion.rest(self.now)
            else:
                self.leisure.suspend(self.now)
                self.locomotion.rest(
                    self.now,
                    (direction[0], -direction[1]) if has_focus else None,
                )
            return
        self.leisure.suspend(self.now)
        previous = self.position
        if destination != self._call_arrival:
            destination = self.geometry.accessible(destination)
        if self.geometry.distance(previous, destination) < 1e-6:
            if self._wander is not None and not self.night():
                self.leisure.arrived(self.now, self.facing)
            self._called = self._wander = None
            self.locomotion.rest(self.now)
            self._finish_activity(True)
            return
        if not self.movement.start(previous, destination):
            self.behavior.unreachable(now=self.now)
            self.pause_route()
            return
        leg = self.movement.leg
        if leg is None:
            return
        desired = self.movement.heading(self.environment.heading)
        if self.orientation.request(
            desired,
            self.environment.heading,
            navigation=True,
        ):
            return
        self.locomotion.gaze = None
        step = self.movement.advance(
            previous,
            min(seconds, 0.5),
            self.locomotion.speed,
            stop_at_corner=self.orientation.enabled,
        )
        current = step.point
        self.moving = current != previous
        if self.moving:
            if self._called is None:
                self._call_arrival = None
            last_start = step.travelled[-2] if len(step.travelled) > 1 else previous
            physical = self.geometry.layout.pose(current)
            last_physical = self.geometry.layout.pose(last_start)
            self.environment.heading = math.atan2(
                physical["x"] - last_physical["x"],
                last_physical["z"] - physical["z"],
            )
            if physical["x"] != last_physical["x"]:
                self.facing = 1 if physical["x"] > last_physical["x"] else -1
            self.world.locate_in_room(replace(self.spatial, pet=current))
        if step.arrived:
            if self._wander is not None and not self.night():
                self.leisure.arrived(self.now, self.facing)
            self._called = self._wander = None
            self._finish_activity(True)

    @property
    def urgent(self) -> bool:
        return self.state.satiety <= BALANCE.number(
            "animation_needs", "low_satiety"
        ) or self.state.energy <= BALANCE.number("animation_needs", "low_energy")

    @property
    def contact_interruptible(self) -> bool:
        return (
            not self.state.sleeping
            and not self.night()
            and not self.urgent
            and not self.game_open()
            and not self.interaction.active
            and self._dragged is None
            and self._offered is None
            and self.playback.activity == "idle"
        )

    def _item_placement(self, definition: str, point: RoomPoint) -> RoomPoint:
        if definition in self.items.foods:
            point = self.geometry.food_placement(point)
        return self._placement(point)

    def _release_to_floor(self, instance: str) -> WorldObjectSnapshot:
        item = self.world.get(instance)
        point = self.environment.object_point(instance)
        assert point is not None and item.position is not None
        floor = self._item_placement(item.definition_id, point)
        if self.geometry.distance(floor, point) > 1e-8:
            item = self.world.move_in_room(
                instance,
                floor,
                item.position.height,
                expected_revision=item.revision,
            )
        return self.world.release(instance, expected_revision=item.revision)

    def _placement(self, point: RoomPoint) -> RoomPoint:
        if not self.geometry.layout.can_place(point.x, point.depth, 6):
            raise ValueError("Dort ist kein freier Boden für den Gegenstand.")
        return point

    @property
    def setup_pending(self) -> bool:
        return self._offered is not None or self._dragged is not None

    def _decide(self, record: str, context: ObjectUseContext) -> ObjectUseDecision:
        result = self.behavior.decide(record, context)
        self.observe_decision("object:" + record, result.reason)
        return result

    def suspend(self) -> None:
        self.cancel_drag()
        self.interaction.suspend()
        self._release_offer()
        self.pause_route()

    def _release_offer(self) -> None:
        if self._offered is not None:
            item = self.world.get(self._offered[0])
            if item.state == ObjectState.USER_HELD:
                item = self._release_to_floor(item.instance_id)
                self.world.land(item.instance_id, expected_revision=item.revision)
            self._offered = None
