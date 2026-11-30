"""Optional developer facade bound to the existing mutable Room owners."""

from __future__ import annotations

from dataclasses import fields
from typing import Any
from uuid import uuid4

from ..application.debug_commands import COMMANDS, VALUE_LABELS, parse_debug
from ..application.debug_contracts import (
    DebugChange,
    DebugFactRead,
    DebugMoodletRead,
    DebugRead,
    DebugResult,
    DebugValueRead,
)
from ..application.debug_state import setup_values
from ..pet.content import GERMAN_TEXT
from ..pet.emotions import derive_emotional_state
from ..pet.moodlet_catalog import MOODLET_CATALOG
from ..pet.moodlet_debug import debug_stage_limit
from ..pet.moodlet_timing import stage_seconds
from .room_debug_ports import RoomDebugHost


class RoomDebug:
    def __init__(self, session: RoomDebugHost) -> None:
        self.session = session
        self.unsaved = False
        self.last_decision = "Noch kein beobachtetes Ergebnis."

    def observe(self, action: str, reason: str) -> None:
        self.last_decision = f"{action}: {reason}"[:500]

    def blocker(self) -> str:
        s = self.session
        if self.unsaved:
            return "Abbruch noch nicht gespeichert. Speichern erneut bestätigen."
        if not s.time_source.paused:
            return "Simulation zuerst pausieren."
        if s.preparation.active or s.games.sequence is not None:
            return "Spiel oder Vorbereitung aktiv. Ablauf zuerst beenden."
        if (
            s.room.interaction.active
            or s.room.moving
            or s.room.drag_ready
            or s.room.setup_pending
        ):
            return "Interaktion, Bewegung oder Übergabe aktiv. Ablauf zuerst beenden."
        if s.playback.activity != "idle" or s.playback.player.active:
            return "Aktion oder Gespräch aktiv. Ablauf zuerst beenden."
        return ""

    def inspect(self) -> DebugRead:
        s = self.session
        state, room = s.state, s.room
        values = [
            DebugValueRead(n, label, float(getattr(state, n)), 0, 100)
            for n, label in VALUE_LABELS.items()
        ]
        active = {e.definition_id: e for e in state.moodlets.active}
        moodlets = []
        for name, definition in MOODLET_CATALOG.definitions.items():
            episode = active.get(name)
            moodlets.append(
                DebugMoodletRead(
                    name.value,
                    GERMAN_TEXT.format(definition.label_key),
                    len(definition.level_points),
                    [
                        debug_stage_limit(name, level)
                        for level in range(1, len(definition.level_points) + 1)
                    ],
                    episode.level if episode else 0,
                    episode.remaining_seconds if episode else 0,
                    list(stage_seconds(episode, definition)[:-1]) if episode else [],
                    ", ".join(sorted({c.kind.value for c in episode.causes}))
                    if episode
                    else "",
                    episode.decay_paused if episode else False,
                )
            )
        emotional = derive_emotional_state(
            state.mood,
            state.moodlets.active,
            definitions=MOODLET_CATALOG.definitions,
        )
        facts = {
            "Emotion": emotional.primary.value,
            "Schlafend": str(state.sleeping),
            "Lebenszeit": f"{state.lived_seconds:.3f}",
            "Simulationszeit": f"{s.time_source.wall():.3f}",
            "Aktion": s.playback.activity,
            "Interaktion": str(room.interaction.phase),
            "Ziel": str(room.movement.goal),
            "Wegpunkte": str(room.movement.points),
            "Position": str(room.position),
            "Etage": str(room.geometry.layout.floor(room.position)),
            "Spiel": str(s.games.game_id),
            "Spielvorbereitung": str(s.preparation.snapshot()),
            "Letzte Entscheidung": self.last_decision,
            "Aufmerksamkeitsfokus": str(s.scene_attention.coordinator.choice.target),
            "Fokusgrund": s.scene_attention.coordinator.choice.reason,
            "Benutzerkontakt": s.scene_attention.contact.phase,
            "Fokus blockiert durch": (
                str(room.interaction.phase) if room.interaction.active
                else "Spiel" if room.game_open() else s.playback.activity
            ),
        }
        return DebugRead(
            s.time_source.paused,
            self.unsaved,
            self.blocker(),
            s.revision.value,
            values,
            moodlets,
            [DebugFactRead(k, v) for k, v in facts.items()],
            list(COMMANDS),
        )

    def execute(self, request: dict[str, Any]) -> DebugResult:
        operation = parse_debug(request)
        s, action = self.session, operation.action
        if action in ("help", "inspect"):
            return DebugResult(
                action,
                "\n".join(c.syntax for c in COMMANDS)
                if action == "help"
                else "Zustand gelesen.",
                [],
                s.revision.value,
            )
        before = s.state.capture_checkpoint()
        clock = s.time_source.capture()
        if self.unsaved and action != "state.save":
            raise ValueError("Zuerst den abgebrochenen Zustand speichern: state save")
        if action == "state.save":
            pass
        elif action == "simulation.pause":
            s.tick()
            before = s.state.capture_checkpoint()
            clock = s.time_source.capture()
            s.time_source.pause()
            s.state.anchor_live_session(s.time_source.wall())
        elif action == "simulation.resume":
            s.time_source.resume()
        elif action == "interaction.cancel":
            if not s.time_source.paused:
                raise ValueError("Simulation zuerst pausieren.")
            s.cancel_debug_action()
        else:
            blocker = self.blocker()
            if blocker:
                raise ValueError(blocker)
            candidate = setup_values(before, operation, receipt="debug:" + uuid4().hex)
            s.state.restore_checkpoint(candidate)
        try:
            s.save()
        except Exception:
            if action in ("interaction.cancel", "state.save"):
                # A genuine cancellation cannot resurrect retired callbacks.
                self.unsaved = True
            else:
                s.state.restore_checkpoint(before)
                s.time_source.restore(clock)
            raise
        self.unsaved = False
        after = s.state.capture_checkpoint()
        changes = [
            DebugChange(
                f.name,
                str(getattr(before, f.name))[:1500],
                str(getattr(after, f.name))[:1500],
            )
            for f in fields(before)
            if getattr(before, f.name) != getattr(after, f.name)
        ]
        if clock.paused != s.time_source.paused:
            changes.append(
                DebugChange("paused", str(clock.paused), str(s.time_source.paused))
            )
        return DebugResult(action, "Gespeichert.", changes, s.revision.value)
