"""Capabilities consumed by tools without a dependency on RoomSession."""

from typing import Protocol

from ..application.room_time import RoomTimeSource
from ..application.storage_contracts import SaveRevision
from ..pet.state import PetState
from .game_preparation import GamePreparation
from .games.session import GameSessionCoordinator
from .room_attention import RoomAttention
from .room_playback import RoomPlayback
from .room_runtime import RoomRuntime


class RoomDebugHost(Protocol):
    state: PetState
    revision: SaveRevision
    time_source: RoomTimeSource
    room: RoomRuntime
    playback: RoomPlayback
    games: GameSessionCoordinator
    preparation: GamePreparation
    scene_attention: RoomAttention

    def tick(self) -> None: ...

    def save(self) -> None: ...

    def cancel_debug_action(self) -> None: ...
