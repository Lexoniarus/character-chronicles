"""Compose Room activity and sensory facts for the one Core focus owner."""

from ..application.camera_contact import CameraContactCoordinator
from ..application.scene_attention import ObservedMotion, SceneAttentionCoordinator
from ..application.scene_contracts import SceneGazeRead
from ..pet.balance import BALANCE
from ..pet.mind.object_attention import ObjectAttention
from ..pet.mind.spatial_attention import AttentionTarget, SpatialAttentionInput
from ..world.room import RoomPoint
from .room_runtime import RoomRuntime


class RoomAttention:
    def __init__(
        self,
        room: RoomRuntime,
        contact: CameraContactCoordinator,
    ) -> None:
        self.room, self.contact = room, contact
        self.coordinator = SceneAttentionCoordinator()

    def _object_target(self, record: str) -> AttentionTarget | None:
        known = self.room.awareness.memory.get(record)
        if known is None:
            return None
        pose = self.room.geometry.layout.pose(
            RoomPoint(known.x, known.depth),
            known.height,
        )
        return AttentionTarget(
            record,
            "object",
            pose["x"],
            pose["elevation"],
            pose["z"],
        )

    def update(self) -> None:
        room, contact = self.room, self.contact
        awareness = room.awareness
        now = room.now
        user = contact.observation
        user_target = (
            AttentionTarget("user", "user", user.x, user.y, user.z)
            if (user is not None and contact.phase != "unnoticed")
            else None
        )
        committed = room.interaction.focus_record
        activity = self._object_target(committed) if committed else None
        task = room.activity_gaze()
        if activity is None and task is not None and task.z is not None:
            activity = AttentionTarget(
                "activity",
                "activity",
                task.x,
                task.y,
                task.z,
            )
        goal = awareness.intentions.goal
        ordinary = self._object_target(goal.token) if goal is not None else None
        known_goal = awareness.memory.get(goal.token) if goal is not None else None
        unknown = (
            ordinary
            if (
                goal is not None
                and goal.purpose == "investigate"
                and known_goal is not None
                and not known_goal.recognized
            )
            else None
        )
        offer = room.offer_gaze()
        offer_target = (
            AttentionTarget(
                "offer",
                "offer",
                offer.x,
                offer.y,
                offer.z,
            )
            if offer is not None and offer.z is not None
            else None
        )
        candidates = tuple(
            target
            for known in sorted(
                awareness.autonomous_records(),
                key=lambda item: (room.environment.distance_to_place(item), item.token),
            )
            if known.resting
            and known.recognized
            and known.place_status == "remembered"
            and room.geometry.layout.floor(RoomPoint(known.x, known.depth))
            == room.geometry.layout.floor(room.position)
            and room.environment.distance_to_place(known)
            <= BALANCE.number(
                "spatial_attention",
                "notice_metres",
            )
            * 100
            if (target := self._object_target(known.token)) is not None
        )
        coverage = ObjectAttention("survey", None, place=room.survey_record)
        survey = self.coordinator.survey_target(
            candidates,
            now=now,
            covered=frozenset(
                known.token
                for known in awareness.memory.snapshot()
                if room.environment.covers_place(known, coverage)
            ),
        )
        if survey is not None:
            survey = AttentionTarget(
                survey.key,
                "survey",
                survey.x,
                survey.y,
                survey.z,
            )
        interacting = (
            room.game_open()
            or room.explicit_route_active
            or (room.playback.player.active and not room.interaction.active)
            or room.playback.activity != "idle"
        )
        protected = room.interaction.active and not (
            room.interaction.approaching or room.interaction.searching
        )
        observed = frozenset(item.token for item in awareness.observations)
        motion = []
        for seen in awareness.observations:
            instance = awareness.instance_for_record(seen.token)
            target = self._object_target(seen.token)
            if instance is not None and target is not None:
                motion.append(
                    ObservedMotion(
                        target,
                        room.world.get(instance).state.value,
                    )
                )
        valid = observed | frozenset(item.key for item in candidates)
        valid |= frozenset(
            target.key
            for target in (user_target, activity, ordinary, offer_target)
            if target is not None
        )
        choice = self.coordinator.update(
            SpatialAttentionInput(
                unavailable=room.state.sleeping,
                protected=protected,
                interacting=interacting,
                urgent=room.urgent or room.night(),
                contact_holds=contact.holds_movement(room.time_source.monotonic()),
                can_turn=(
                    (
                        room.movement.leg is None
                        or contact.holds_movement(
                            room.time_source.monotonic(),
                        )
                    )
                    and not room.interaction.active
                    and not room.game_open()
                    and not room.explicit_route_active
                    and not room.posture_holds_route()
                    and room.playback.activity in ("idle", "talk")
                ),
                activity=activity,
                offer=offer_target,
                unknown=unknown,
                user=user_target,
                ordinary=ordinary,
                survey=survey,
            ),
            now=now,
            valid=valid,
            motion=tuple(motion),
        )
        gaze = self.coordinator.snapshot()
        previous = room.scene_gaze
        room.scene_gaze = gaze
        room.survey_record = (
            choice.target.key
            if choice.reason == "survey" and choice.target is not None
            else None
        )
        room.attention_holds_route = choice.hold_route
        if (previous.focus_id if previous else None) != (
            gaze.focus_id if gaze else None
        ):
            room.environment.look_heading = None
        pose = room.geometry.layout.pose(room.position)
        heading = self.coordinator.turn_heading(
            now=now,
            x=pose["x"],
            z=pose["z"],
            heading=room.environment.heading,
        )
        if heading is not None:
            room.orientation.request(
                heading,
                room.environment.heading,
                navigation=False,
            )

    def snapshot(self) -> SceneGazeRead | None:
        return self.coordinator.snapshot()
