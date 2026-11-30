"""Construct one local Python room without importing Tk or hardware observers."""

from __future__ import annotations

import json
from pathlib import Path

from ..application.room_time import RoomTimeSource
from ..frontend.room_content import RoomContent
from ..frontend.room_session import RoomSession
from ..infrastructure.astronomy import AstronomyEngineCalculator
from ..infrastructure.browser.persistence import publish_browser_database
from ..infrastructure.browser.social_fetch import BrowserSocialWorker
from ..infrastructure.character_mind import make_aiko_mind
from ..infrastructure.horoscope_catalogue import load_horoscope_catalogue
from ..infrastructure.item_assets import load_item_catalog
from ..infrastructure.local_jokes import load_local_jokes
from ..infrastructure.maisonette import load_maisonette
from ..infrastructure.maisonette_migration import migrate_maisonette
from ..infrastructure.room_actions import load_room_actions
from ..infrastructure.sqlite.backups import backup_database
from ..infrastructure.sqlite.schema import SCHEMA_VERSION
from ..infrastructure.sqlite.store import SqliteStateStore
from ..infrastructure.world_catalog import build_world_definitions
from ..pet.food_catalog import DEFAULT_CATALOG
from ..world.contracts import WorldSurface
from ..world.state import WorldState
from .endpoint import BrowserEndpoint


def _packaged_developer_tools() -> bool:
    metadata = Path(__file__).resolve().parents[1] / "data/room_build.json"
    if not metadata.is_file():
        return False
    return json.loads(metadata.read_text(encoding="utf8")).get("developerTools") is True


def create_browser_session(
    path: str,
    *,
    developer_tools: bool | None = None,
) -> BrowserEndpoint:
    enabled = (
        _packaged_developer_tools() if developer_tools is None else developer_tools
    )
    items = load_item_catalog()
    definitions = build_world_definitions(DEFAULT_CATALOG, items)
    store = SqliteStateStore(
        Path(path), definitions=definitions, publish=publish_browser_database
    )
    loaded = store.load_session()
    if (
        loaded.restored_from_save
        and loaded.world is not None
        and loaded.world.room is not None
        and (
            loaded.world.room.layout_id != "aiko-maisonette"
            or loaded.world.room.layout_revision != load_maisonette().layout.revision
        )
    ):
        backup_database(Path(path), SCHEMA_VERSION)
    loaded = migrate_maisonette(loaded)
    time_source = RoomTimeSource(loaded.debug_clock if enabled else None)
    session = RoomSession(
        store,
        loaded,
        make_aiko_mind(started_at=time_source.monotonic()),
        WorldState(WorldSurface(5100, 900, 24), definitions),
        load_room_actions(),
        items,
        geometry=load_maisonette(),
        developer_tools=enabled,
        time_source=time_source,
    )
    session.content = RoomContent(
        session,
        BrowserSocialWorker(),
        load_local_jokes(),
        load_horoscope_catalogue(),
        AstronomyEngineCalculator(),
        time_source=time_source,
    )
    session.content.runtime.set_enabled(session.settings.online_social)
    session.save()
    return BrowserEndpoint(session)
