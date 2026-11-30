"""One portable Tamagotchi session composed from the existing rule owners."""

from __future__ import annotations

from collections.abc import Callable, Mapping
from dataclasses import replace
from typing import Any

from ..application.active_time import ActiveSessionClock, SessionInputs
from ..application.camera_contact import CameraContactCoordinator
from ..application.commands import CareCommand
from ..application.contact import (
    ContactCoordinator,
    ContactPorts,
    acknowledge_interaction_text,
)
from ..application.controller import CareController
from ..application.game_context import GameContext
from ..application.game_experience import GameExperienceCoordinator
from ..application.read_snapshot import snapshot_pet
from ..application.room_contracts import GameRulesRead, json_value
from ..application.room_routine import RoomRoutine
from ..application.room_time import RoomTimeSource
from ..application.router import ApplicationRouter
from ..application.scene_contracts import (
    SceneActionRead,
    SceneActionSubjectRead,
    ScenePoseRead,
    SceneRead,
)
from ..application.session import LoadedPetData, SavedPetStore
from ..application.session_time import SessionTimeProgression
from ..application.settings import PetSettings
from ..application.user_observation import UserObservation
from ..application.wish_context import wish_context_for
from ..application.wish_forecast import RoomTimeProgression, WishForecastService
from ..games.contracts import GameId
from ..games.preferences import GameMemory, MastermindRules
from ..pet.action_events import ActionTimeline
from ..pet.animation.item_assets import ItemCatalog
from ..pet.care_result import CareEffect
from ..pet.food_catalog import DEFAULT_CATALOG
from ..pet.interaction_events import SocialCompletion
from ..pet.mind import PetMind
from ..pet.mind.catalog import Reaction
from ..pet.moodlet_catalog import MOODLET_CATALOG
from ..pet.routine import context_at
from ..pet.sleep import sleep_transition
from ..pet.wish_catalog import WISH_CATALOG
from ..pet.wishes import wish_to_express
from ..telemetry import ComputerSnapshot
from ..world.contracts import WorldSurface
from ..world.maisonette import MaisonetteGeometry
from ..world.room import RoomPoint
from ..world.state import WorldState
from .game_preparation import GamePreparation
from .games.session import GameSessionCoordinator
from .playback import PlaybackOutcome
from .room_attention import RoomAttention
from .room_content import RoomContent
from .room_debug import RoomDebug
from .room_playback import RoomPlayback
from .room_posture import RoomPosture
from .room_runtime import RoomRuntime
from .view_models.care_text import care_animation, format_care_response
from .view_models.emotional_text import (
    MOODLET_ICONS,
    moodlet_description,
    wish_description,
)
from .view_models.projections import project_status


class RoomSession:
    """No duplicate pet values, clock, inventory, dialogue or reward rules."""

    def __init__(
        self,
        store: SavedPetStore,
        loaded: LoadedPetData,
        mind: PetMind,
        world: WorldState,
        actions: Mapping[str, ActionTimeline],
        items: ItemCatalog,
        *,
        geometry: MaisonetteGeometry,
        developer_tools: bool = False,
        time_source: RoomTimeSource | None = None,
    ) -> None:
        self.store, self.state, self.settings = store, loaded.state, loaded.settings
        self.time_source = time_source or RoomTimeSource(
            loaded.debug_clock if developer_tools else None
        )
        self.debug: RoomDebug | None = None
        self.mind = mind
        self.settings.observe_computer = self.settings.learn_rhythm = False
        self.settings.follow_cursor = False
        self.routine = RoomRoutine(loaded.adaptive_memory)
        self.clock = ActiveSessionClock(lambda: None, wall_time=self.time_source.wall)
        self.revision = loaded.revision
        self.social_history = loaded.social_history
        self.horoscope_history = loaded.horoscope
        self.error: str | None = None
        self.content: RoomContent | None = None
        self.game_snapshot: dict[str, Any] | None = None
        self.preparation = GamePreparation(
            start=self._start_prepared_game,
            stop=self._stop_preparation,
            speak=self._speak_game_intro,
            require_seat=True,
        )
        self._suspended = False
        self._last_tick = self.time_source.wall()
        self._last_saved = self._last_tick
        self._next_comment = self.time_source.monotonic() + 35
        self.posture = RoomPosture(geometry)
        self._sleep_preparing = False
        self._sleep_request = 0
        self.camera_contact = CameraContactCoordinator()
        self.playback = RoomPlayback(
            actions,
            social_completed=self._social_completed,
            mark_spoken=lambda: self.mind.record_care_contact(
                self.time_source.monotonic()
            ),
            text_presented=lambda event: acknowledge_interaction_text(
                self.state, event
            ),
            wish_presented=self.state.note_wish_expression,
        )
        if loaded.world is not None:
            world.restore_snapshot(loaded.world)
        layout = geometry.layout
        world.change_surface(
            WorldSurface(layout.width, layout.wall_height + 25, 6),
            recovering=True,
        )
        self.room = RoomRuntime(
            world,
            self.state,
            mind,
            self.routine,
            self.clock,
            self.playback,
            memory=loaded.object_memory,
            inputs=self.inputs,
            game_open=lambda: self.game_snapshot is not None or self.preparation.active,
            items=items,
            night=lambda: (
                self.settings.auto_routine
                and self.routine.sleep_context().window(self.time_source.wall())[0]
            ),
            wandering=lambda: self.settings.auto_walk,
            time_progression=self._make_progression,
            geometry=geometry,
            time_source=self.time_source,
        )
        self.scene_attention = RoomAttention(self.room, self.camera_contact)
        self.room.attention_ready = self.scene_attention.update
        self.room.posture_holds_route = lambda: self.posture.active
        self.room.environment.effective_pose = lambda: (
            self._effective_scene_pose()[0] if self.posture.active else None
        )
        self.room.environment.effective_heading = lambda: (
            self._effective_scene_pose()[1] if self.posture.active else None
        )
        self.room.environment.eye_height = self.posture.eye_height
        self.room.route_speech = lambda: self.preparation.speaking
        self.room.user_holds_route = lambda: self.camera_contact.holds_movement(
            self.time_source.monotonic(),
        )
        self.playback.can_express = lambda: not self.state.sleeping
        self.router = ApplicationRouter(
            CareController(
                self.state,
                mind,
                self.routine,
                clock=self.clock,
                progression=self.progression,
            ),
            game_experience=GameExperienceCoordinator(
                self.state,
                mind,
                self.routine,
                clock=self.clock,
                progression=self.progression,
                arrangement_ready=lambda: not self.room.interaction.search_active,
            ),
        )
        self.game_context = GameContext(loaded.game_state or GameMemory(), self.save)
        self.games = GameSessionCoordinator(
            self.router,
            self.state,
            mind,
            self.playback,
            self.inputs,
            context=self.game_context,
            time_source=self.time_source,
        )
        self.contact = ContactCoordinator(
            state=self.state,
            mind=mind,
            adaptive=self.routine,
            ports=ContactPorts(
                context=lambda: context_at(self.time_source.wall()),
                mark_hover=lambda _now: None,
                interrupt_walk=self.room.pause_route,
                show_toolbar=lambda: None,
                game_open=lambda: self.games.sequence is not None,
                cancel_followup=self.playback.player.cancel,
                hide_speech=self.playback.player.cancel,
                react=lambda reaction, _duration: self.playback.speak(reaction),
                should_greet=lambda _now: True,
                story_active=lambda: self.playback.player.story_active,
                advance_story=self.playback.advance_story,
                foreground_active=lambda: self.room.interaction.active,
                playback_active=lambda: self.playback.player.active,
                interruptible_playback=lambda: self.playback.player.interruptible,
                reaction_event=lambda: self.playback.player.event,
                advance_time=lambda: self.router.advance_time(self.inputs()),
                wake_from_clicks=self._wake_from_clicks,
            ),
        )
        self.debug = RoomDebug(self) if developer_tools else None
        if self.debug is not None:
            self.room.observe_decision = self.debug.observe
        if loaded.restored_from_save and not self.time_source.paused:
            self.progression.advance(
                self.state,
                self.inputs(),
                max(0, self.time_source.wall() - self.state.updated_at),
                reconstruct=True,
            )
        self.state.anchor_live_session(self.time_source.wall())
        self.clock.consume(wall_time=self.time_source.wall())
        self._restore_supported_sleep()

    def _effective_scene_pose(self) -> tuple[ScenePoseRead, float]:
        room = self.room
        return self.posture.pose(
            ScenePoseRead(**room.geometry.layout.pose(room.position)),
            room.environment.heading if room.orientation.enabled
            else room.movement.heading(room.environment.heading),
        )

    def _scene_action(self, activity: str) -> SceneActionRead:
        action = self.playback.action_snapshot(activity)
        if action.subject is not None:
            return self._subject_visual(action)
        held = self.room.held_subject()
        if held is not None:
            return self._subject_visual(replace(action, subject=held))
        prop = self.games.effects.held_item if self.games.effects else None
        if prop is not None:
            return replace(action, subject=SceneActionSubjectRead(
                None, prop, "game", "eat" if activity == "eat" else "game",
            ))
        return action

    def _subject_visual(self, action: SceneActionRead) -> SceneActionRead:
        subject = action.subject
        if (subject is not None and subject.kind == "world"
                and subject.definition_id == "horoscope_book" and self.content):
            return replace(action, subject=replace(
                subject, visual_state=self.content.book_pose,
            ))
        return action

    def _restore_supported_sleep(self) -> None:
        if self.state.sleeping:
            point = self.room.geometry.anchor("bed")
            self.room.world.locate_in_room(replace(self.room.spatial, pet=point))
            self.posture.enter("bed", "bed", point,
                               self.room.environment.heading, restore=True)

    def _after_standing(self, done: Callable[[], None]) -> None:
        self._sleep_request += 1
        self._sleep_preparing = False
        self.posture.exit(done)

    def _wants_sleep(self) -> bool:
        return sleep_transition(
            self.state.sleep_episode, sleeping=self.state.sleeping,
            energy=self.state.energy, elapsed=self.state.lived_seconds,
            wall=self.time_source.wall(), context=self.routine.sleep_context(),
            automatic=self.settings.auto_routine,
        ).sleeping

    def _request_bed(self, *, manual: bool) -> None:
        if self._sleep_preparing or self.posture.is_active("bed"):
            return
        self._cancel_game_preparation()
        self.games.close()
        self.game_snapshot = None
        self._sleep_request += 1
        identity = self._sleep_request
        self._sleep_preparing = True

        def entered() -> None:
            if identity != self._sleep_request:
                return
            self._sleep_preparing = False
            if manual:
                self._perform_care("sleep")

        def arrived(success: bool) -> None:
            if identity != self._sleep_request:
                return
            if not success:
                self._sleep_preparing = False
                return
            self.posture.enter("bed", "bed", self.room.position,
                               self.room.environment.heading, entered)

        def route() -> None:
            if identity != self._sleep_request:
                return
            self.playback.cancel_action()
            self.playback.player.cancel()
            try:
                self.room.prepare_activity("bed", arrived, purpose="bed")
            except ValueError:
                self._sleep_preparing = False
                raise

        self.posture.exit(lambda: self.room.interaction.interrupt(route))

    def wish_context(self, state: Any = None) -> Any:
        return wish_context_for(
            self.state if state is None else state,
            online_social=self.settings.online_social,
            prepared_social=self.content.runtime.prepared_categories
            if self.content
            else frozenset(),
        )

    def _make_progression(self, base: SessionTimeProgression) -> RoomTimeProgression:
        self.progression = RoomTimeProgression(base, self.wish_context)
        return self.progression

    def forecast(self) -> Any:
        return WishForecastService().plan(
            self.state,
            self.room.world,
            self.room.awareness.memory,
            self.inputs(),
            self.wish_context,
        )

    def inputs(self) -> SessionInputs:
        sleep = self.routine.sleep_context()
        if self.preparation.active:
            sleep = replace(sleep, blocked=True)
        if not self.state.sleeping and not self.posture.is_active("bed"):
            sleep = replace(sleep, blocked=True)
        return SessionInputs(
            self.time_source.wall(),
            self.time_source.monotonic(),
            self.settings.auto_routine,
            None,
            False,
            False,
            None,
            sleep_context=sleep,
        )

    def _wake_from_clicks(self) -> None:
        outcome = self.router.dispatch(
            CareCommand("sleep", wake_from_clicks=True), inputs=self.inputs()
        )
        self.playback.speak(outcome.reaction)
        if not self.state.sleeping:
            self._after_standing(lambda: None)

    def _social_completed(self, completion: SocialCompletion) -> None:
        self.router.complete_social(
            completion,
            inputs=self.inputs(),
            arrangement_ready=not self.room.interaction.search_active,
        )

    def save(self) -> None:
        self.revision = self.store.save(
            self.state,
            self.settings,
            expected_revision=self.revision,
            adaptive=self.routine.memory,
            social_history=self.social_history,
            horoscope=self.horoscope_history,
            world=self.room.world.snapshot(),
            world_recovery_x=self.room.position.x,
            object_memory=self.room.awareness.memory.export(now=self.room.now),
            game_state=self.game_context.memory,
            debug_clock=self.time_source.capture() if self.debug else None,
        )
        self._last_saved = self.time_source.wall()

    def tick(self) -> None:
        now = self.time_source.wall()
        if self._suspended or self.time_source.paused:
            return
        self.router.advance_time(self.inputs())
        elapsed = max(0, now - self._last_tick)
        self._last_tick = now
        self.posture.advance(min(elapsed, 0.5))
        if self.state.sleeping and not self.posture.active:
            self._restore_supported_sleep()
        elif (not self.state.sleeping and self.posture.is_active("bed")
              and not self._sleep_preparing and not self._wants_sleep()):
            self.posture.exit()
        if (not self.state.sleeping and not self._sleep_preparing
                and not self.posture.active and not self.preparation.active
                and self.games.sequence is None and not self.playback.player.active
                and self.room.drag_instance is None and self._wants_sleep()):
            self._request_bed(manual=False)
        self.playback.advance(min(elapsed, 1))
        self._update_user_contact()
        self.room.update(min(elapsed, 0.5))
        if self.camera_contact.observation is not None:
            engaged = self.camera_contact.phase == "engaged"
            self._camera_attention(engaged)
        if not self.playback.can_express():
            self.playback.express(None)
        if self.content is not None:
            self.content.update()
        if (
            self.settings.spontaneous_talk
            and not self.state.sleeping
            and self.games.sequence is None
            and not self.preparation.active
            and not self.room.interaction.active
            and not self.playback.player.active
            and self.time_source.monotonic() >= self._next_comment
        ):
            wish = wish_to_express(
                self.state.wishes,
                elapsed=self.state.lived_seconds,
                sleeping=False,
                friendship_level=self.state.friendship_level,
                mood=self.state.mood,
                context=self.wish_context(),
                definitions=WISH_CATALOG.definitions,
            )
            reaction = (
                self.mind.wish_reaction(wish)
                if wish
                else self.mind.select_spontaneous_reaction(
                    self.state,
                    context_at(now),
                    self.time_source.monotonic(),
                )
            )
            self.playback.speak(reaction, require_presentation=False)
            self._next_comment = self.time_source.monotonic() + self.mind.rng.uniform(
                60, 140
            )
        if now - self._last_saved >= 5:
            self.save()

    def _stop_preparation(self) -> None:
        self.room.pause_route()
        self.playback.player.cancel()
        self.game_snapshot = None
        self.posture.exit()

    def _cancel_game_preparation(self) -> None:
        self.preparation.cancel()

    def _start_prepared_game(self, game_id: str) -> None:
        self.games.open(game_id, welcome=False)
        self.game_snapshot = self.games.snapshot()

    def _game_arrived(self, identity: int, success: bool) -> None:
        if not self.preparation.matches(identity):
            return
        if success:
            self.posture.enter(
                "sofa", "seat", self.room.position, self.room.environment.heading,
                lambda: self.preparation.seated(identity, True),
            )
        self.preparation.arrived(identity, success)

    def _speak_game_intro(self, game_id: str, done: Callable[[bool], None]) -> None:
        reaction = self.mind.select_game_intro(
            GameId(game_id),
            self.state,
            context_at(self.time_source.wall()),
            self.time_source.monotonic(),
        )
        if reaction is None:
            self.preparation.cancel()
            raise ValueError("Der Spieleinstieg ist gerade nicht verfügbar.")
        self.playback.speak(
            replace(reaction, presentation="story"),
            completed=lambda outcome: done(outcome is PlaybackOutcome.COMPLETED),
            animate=False,
        )

    def suspend(self) -> None:
        self.tick()
        self._cancel_game_preparation()
        if self.content is not None:
            self.content.suspend()
        self.games.close()
        self.game_snapshot = None
        self.room.suspend()
        self.playback.suspend()
        self._sleep_request += 1
        self._sleep_preparing = False
        self.posture.cancel()
        self._suspended = True
        self.save()

    def cancel_debug_action(self) -> None:
        """Retire pending effects through their existing cancellation owners."""
        self._cancel_game_preparation()
        self.games.close()
        if self.content is not None:
            self.content.suspend()
        self.room.suspend()
        self.playback.suspend()
        self.game_snapshot = None
        self._sleep_request += 1
        self._sleep_preparing = False
        self.posture.cancel()

    def resume(self) -> None:
        if not self._suspended:
            return
        now = self.time_source.wall()
        if not self.time_source.paused:
            self.progression.advance(
                self.state,
                self.inputs(),
                max(0, now - self.state.updated_at),
                reconstruct=True,
            )
        self.clock.consume(wall_time=now)
        self._last_tick = now
        self._suspended = False
        self._restore_supported_sleep()
        self.save()

    def care(self, action: str) -> None:
        if self.state.sleeping:
            self._perform_care(action)
            if not self.state.sleeping:
                self._after_standing(lambda: None)
            return
        if action == "sleep":
            self._request_bed(manual=True)
            return
        self._after_standing(
            lambda: self.room.interaction.interrupt(lambda: self._perform_care(action))
        )

    def _perform_care(self, action: str) -> None:
        self.room.pause_route()
        self.playback.cancel_action()
        self.room.awareness.intentions.cancel(self.room.now)
        outcome = self.router.dispatch(
            CareCommand.from_action(action), inputs=self.inputs()
        )
        if self.debug is not None:
            self.debug.observe(action, outcome.result.effect.value)
        visual = care_animation(outcome.result, sleeping=self.state.sleeping)
        reaction = outcome.reaction
        if reaction is not None and visual is not None:
            reaction = replace(reaction, animation=visual)
        elif reaction is None:
            reaction = Reaction.spoken(
                "care_fallback",
                format_care_response(outcome.result),
                visual or "idle",
                "pet_refused" if outcome.result.affection_refused else action,
            )
        self.playback.speak(reaction)

    def _camera_attention(self, near: bool) -> None:
        available = (
            not self.time_source.paused and not self._suspended
            and self.settings.spontaneous_talk and not self.state.sleeping
            and not self.room.moving and self.playback.activity == "idle"
            and not self.room.interaction.active and self.room.drag_instance is None
            and not self.preparation.active and self.games.sequence is None
            and self.game_snapshot is None
            and not self.playback.player.active
        )
        now = self.time_source.monotonic()
        if self.camera_contact.admit(near, now=now, available=available):
            reaction = self.mind.select_camera_contact(
                self.state, context_at(self.time_source.wall()), now,
            )
            self.playback.speak(reaction)

    def _update_user_contact(self) -> None:
        layout = self.room.geometry.layout
        pose, heading = self._effective_scene_pose()
        bounds = layout.areas[0].bounds
        self.camera_contact.update(
            now=self.time_source.monotonic(),
            position=(pose.x, pose.elevation, pose.z),
            heading=heading,
            house=(*bounds, layout.floor_rise * 2),
            awake=not self.state.sleeping,
        )

    def execute(self, name: str, args: dict[str, Any]) -> None:
        if name.startswith("debug_"):
            raise ValueError("Entwicklerbefehle benötigen den Debug-Endpunkt.")
        if self.time_source.paused and name not in {
            "camera_observation", "avatar_ready", "orientation_ready",
            "speech_mode", "speech_playback",
            "camera_attention",
            "snapshot",
            "tick",
            "speech_ack",
            "game_camera_ready",
            "game_close",
            "object_drag_cancel",
            "suspend",
            "resume",
        }:
            raise ValueError("Die Simulation ist pausiert. Bitte zuerst fortsetzen.")
        if name not in ("resume", "suspend"):
            self.tick()
        if self.preparation.active and name not in {
            "camera_observation", "avatar_ready", "orientation_ready",
            "speech_mode", "speech_playback",
            "camera_attention",
            "snapshot",
            "tick",
            "forecast",
            "suspend",
            "resume",
            "speech_ack",
            "speech_next",
            "game_open",
            "game_close",
            "game_camera_ready",
            "object_drag_cancel",
        }:
            raise ValueError("Aiko bereitet das Spiel vor. Bitte zuerst abbrechen.")

        if name == "care":
            self.care(str(args["action"]))
        elif name == "contact":
            self.contact.click("left")
        elif name == "camera_attention":
            near = args.get("near")
            if type(near) is not bool:
                raise ValueError("Ungültiger Kameraaufmerksamkeitsimpuls.")
            self._camera_attention(near)
        elif name == "camera_observation":
            if not self.time_source.paused and not self._suspended:
                self.camera_contact.observation = UserObservation.from_values(args)
                observation = self.camera_contact.observation
                gaze = self.room.scene_gaze
                if gaze is not None and observation.look_id == gaze.focus_id:
                    self.room.environment.look_heading = observation.look_heading
                self._update_user_contact()
        elif name == "avatar_ready":
            if type(args.get("turns")) is not bool:
                raise ValueError("Ungültige Animationsfähigkeit.")
            self.room.orientation.enabled = args["turns"]
        elif name == "orientation_ready":
            identity = args.get("id")
            if type(identity) is not int or identity <= 0:
                raise ValueError("Ungültiger Drehabschluss.")
            heading = self.room.orientation.complete(identity)
            if heading is not None:
                self.room.environment.heading = heading
        elif name == "speech_mode":
            if type(args.get("external")) is not bool:
                raise ValueError("Ungültiger Sprachmodus.")
            self.playback.set_external_speech(args["external"])
        elif name == "speech_playback":
            identity, phase = args.get("id"), args.get("phase")
            if type(identity) is not int or phase not in {
                "started", "paused", "resumed", "ended", "failed", "cancelled",
            }:
                raise ValueError("Ungültiger Sprachfortschritt.")
            self.playback.speech_event(identity, phase)
        elif name == "call":
            if "wall" in args or "bearing" in args:
                raise ValueError("Der 3D-Ruf benötigt ein räumliches Ziel.")
            point = RoomPoint(float(args["x"]), float(args["depth"]))
            if self.state.sleeping:
                raise ValueError("Aiko schläft gerade.")
            if not self.room.geometry.layout.can_place(
                point.x, point.depth, self.room.geometry.layout.pet_radius,
            ):
                raise ValueError("Dort kann Aiko nicht stehen.")
            self._after_standing(lambda: self.room.call(point))
        elif name == "place":
            self.room.place(
                str(args["definition"]),
                RoomPoint(float(args["x"]), float(args.get("depth", 300))),
            )
        elif name == "move":
            self.room.relocate(
                str(args["instance"]),
                int(args["revision"]),
                RoomPoint(float(args["x"]), float(args.get("depth", 300))),
            )
        elif name == "offer":
            if "instance" in args:
                self.room.offer_existing(str(args["instance"]), int(args["revision"]))
            else:
                self.room.offer(str(args["definition"]))
        elif name == "object_drag_start":
            self.room.begin_drag(
                str(args["instance"]) if "instance" in args else None,
                int(args.get("revision", 0)),
                definition=str(args["definition"]) if "definition" in args else None,
            )
        elif name == "object_drag_move":
            self.room.move_drag(
                RoomPoint(float(args["x"]), float(args["depth"])),
                float(args["height"]),
                inside=args.get("inside") is True,
                face=(float(args["face_x"]), float(args["face_y"]))
                if "face_x" in args and "face_y" in args
                else None,
            )
        elif name == "object_drag_drop":
            self.room.drop_drag(
                RoomPoint(float(args["x"]), float(args["depth"])),
                offer=args.get("offer") is True,
                height=float(args.get("height", 0)),
            )
        elif name == "object_drag_cancel":
            self.room.cancel_drag()
        elif name == "speech_next":
            self.playback.next_text()
        elif name == "speech_ack":
            self.playback.acknowledge(int(args["id"]))
        elif name == "game_camera_ready":
            identity = args.get("id")
            if type(identity) is not int or identity <= 0:
                raise ValueError("Ungültige Spielvorbereitung.")
            self.preparation.focus_ready(identity)
        elif name == "game_open":
            game_id = GameId(str(args["id"])).value
            pending = self.preparation.snapshot()
            if pending is not None and pending.game_id == game_id:
                return
            result = self.router.dispatch(CareCommand("play"), inputs=self.inputs())
            if self.debug is not None:
                self.debug.observe("game_open", result.result.effect.value)
            if result.result.effect == CareEffect.PLAY_TIRED:
                self.playback.speak(result.reaction)
            else:
                self._cancel_game_preparation()
                self.games.close()
                identity = self.preparation.begin(game_id)

                def prepare() -> None:
                    if not self.preparation.matches(identity):
                        return
                    self.playback.player.cancel()
                    try:
                        self.room.prepare_table_game(
                            lambda success: self._game_arrived(identity, success)
                        )
                        self.preparation.route_started(identity)
                    except ValueError:
                        self.preparation.cancel()
                        raise

                self._after_standing(lambda: self.room.interaction.interrupt(prepare))
        elif name == "game_settings":
            if self.games.sequence is not None:
                raise ValueError(
                    "Spielregeln können nur vor dem Spiel geändert werden."
                )
            preferences = self.game_context.memory.preferences
            if args.get("id") == "mastermind" and set(args) == {
                "id",
                "allow_duplicates",
                "attempts",
            }:
                preferences = replace(
                    preferences,
                    mastermind=MastermindRules(
                        args["allow_duplicates"], args["attempts"]
                    ),
                )
            elif args.get("id") == "quiz" and set(args) == {"id", "questions"}:
                preferences = replace(preferences, quiz_questions=args["questions"])
            else:
                raise ValueError("Ungültige Spielregeln.")
            self.game_context.configure(preferences)
        elif name == "game_action":
            self.games.action(str(args["action"]), args.get("value"))
        elif name == "game_close":
            self._cancel_game_preparation()
            self.games.close()
            self.game_snapshot = None
            self._after_standing(lambda: None)
        elif name == "wish_pin":
            self.router.set_wish_pinned(
                int(args["id"]), bool(args["pinned"]), inputs=self.inputs()
            )
        elif name in ("social", "horoscope"):
            if self.content is not None:
                self.content.select(
                    "horoscope" if name == "horoscope" else str(args["category"])
                )
        elif name == "wish_dismiss":
            self.router.dismiss_wish(int(args["id"]), inputs=self.inputs())
        elif name == "settings":
            raw = dict(self.settings.to_dict())
            allowed = {
                "zodiac_sign",
                "online_social",
                "auto_routine",
                "spontaneous_talk",
                "auto_walk",
                "scale",
                "ui_scale_percent",
            }
            if set(args) - allowed:
                raise ValueError("Unbekannte Zimmereinstellung.")
            raw.update(args)
            self.settings = PetSettings.from_dict(raw)
            if self.content is not None:
                self.content.runtime.set_enabled(self.settings.online_social)
        elif name == "suspend":
            self.suspend()
        elif name == "resume":
            self.resume()
        elif name not in ("tick", "snapshot", "forecast"):
            raise ValueError("Diese Zimmeraktion ist nicht verfügbar.")
        if name not in (
            "camera_observation", "avatar_ready", "orientation_ready",
            "speech_mode", "speech_playback",
            "camera_attention",
            "tick",
            "snapshot",
            "speech_ack",
            "game_camera_ready",
            "game_settings",
            "suspend",
            "resume",
            "forecast",
            "object_drag_move",
        ):
            self.save()

    def snapshot(self) -> dict[str, Any]:
        world = self.room.world.snapshot()
        pending = self.preparation.snapshot()
        self.game_snapshot = (
            {
                "id": pending.game_id,
                "preparing": True,
                "preparation": json_value(pending),
            }
            if pending
            else self.games.snapshot()
        )
        status = project_status(
            snapshot_pet(self.state, wish_context=self.wish_context()),
            context_at(self.time_source.wall()),
            None,
            ComputerSnapshot(),
            observe_computer=False,
        )
        result = {
            "revision": self.revision.value,
            "pet": json_value(self.state.capture_checkpoint()),
            "room": json_value(world.room),
            "call_id": self.room.call_id,
            "objects": json_value(world.objects),
            "speech": json_value(self.playback.snapshot()),
            "drag": {
                "instance_id": self.room.drag_instance,
                "ready": self.room.drag_ready,
            },
            "moving": self.room.moving,
            "motion": {
                "serial": self.room.movement.serial,
                "time": self.room.now,
                "distance": self.room.movement.distance_walked,
                "travelled": [
                    self.room.geometry.layout.pose(point)
                    for point in self.room.movement.travelled
                ]
                if self.room.moving
                else [],
            },
            "held_item": (
                self.games.effects.held_item
                if self.games.effects and self.games.effects.held_item
                else self.room.held_item
            ),
            "game": self.game_snapshot,
            "social": json_value(self.content.runtime.snapshot())
            if self.content
            else None,
            "horoscope": self.content.horoscope.availability()
            if self.content
            else None,
            "catalog": {
                "game_rules": json_value(
                    GameRulesRead(
                        self.game_context.memory.preferences.mastermind.allow_duplicates,
                        self.game_context.memory.preferences.mastermind.attempts,
                        self.game_context.memory.preferences.quiz_questions,
                    )
                ),
                "moodlet_icons": MOODLET_ICONS,
                "moodlet_descriptions": {
                    str(view.value.instance_id): moodlet_description(view)
                    for view in status.emotional.moodlets
                },
                "wish_descriptions": {
                    str(view.value.instance_id): wish_description(view)
                    for view in status.emotional.wishes
                },
                "foods": [
                    json_value(DEFAULT_CATALOG.foods[key])
                    for key in DEFAULT_CATALOG.menu_order
                    if key in DEFAULT_CATALOG.foods
                ],
                "wishes": [
                    json_value(item) for item in WISH_CATALOG.definitions.values()
                ],
                "moodlets": [
                    json_value(item) for item in MOODLET_CATALOG.definitions.values()
                ],
                "settings": self.settings.to_dict(),
                "status": json_value(status),
            },
            "error": self.error,
        }
        layout = self.room.geometry.layout
        activity = (
            "sleep"
            if self.state.sleeping
            else "walk"
            if self.room.moving
            else "hold_item"
            if self.room.drag_ready and self.playback.activity == "idle"
            else "rest-neutral"
            if self.playback.activity == "idle"
            else self.playback.activity
        )
        result["scene"] = json_value(
            SceneRead(
                3,
                layout.id,
                layout.revision,
                self._effective_scene_pose()[0],
                self._effective_scene_pose()[1],
                self._scene_action(activity),
                replace(
                    self.playback.face_snapshot(),
                    baseline_preset=self.mind.expression_for_emotions(
                        self.mind.emotional_state(self.state),
                    ).value,
                ),
                self.room.gaze_snapshot(),
                self.camera_contact.snapshot(self.room.contact_interruptible),
                self.room.orientation.current,
                self.posture.snapshot(),
            )
        )
        if self.debug is not None:
            result["developer"] = {
                "paused": self.time_source.paused,
                "blocker": self.debug.blocker(),
            }
        return result
