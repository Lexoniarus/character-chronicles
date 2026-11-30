"""Backed-up, idempotent layout relocation without changing domain history."""

from __future__ import annotations

from dataclasses import replace

from ..application.session import LoadedPetData
from ..world.contracts import ObjectState
from .maisonette import load_maisonette, maisonette_descriptor
from .maisonette_history import HistoricalRoom, historical_layout
from .maisonette_relocation import RoomRelocation


def migrate_maisonette(loaded: LoadedPetData) -> LoadedPetData:
    world = loaded.world
    geometry = load_maisonette()
    if world is None or world.room is None:
        return loaded
    room = world.room
    legacy = room.layout_id == "aiko-home" and room.geometry_version == 2
    if room.layout_id == geometry.layout.id:
        if room.layout_revision == geometry.layout.revision:
            return loaded
        source = historical_layout(room.layout_revision)
    elif legacy:
        source = historical_layout(1)
    else:
        raise ValueError("Unsupported source layout for maisonette migration")
    regions = []
    for region in maisonette_descriptor()["rooms"]:
        a, b, c, d = region["bounds"]
        regions.append(HistoricalRoom(region["id"], region["floor"], (a, b, c, d)))
    mapper = RoomRelocation(source, geometry, tuple(regions), legacy)
    pet, _ = mapper.place(
        room.pet.x, room.pet.depth, 0, geometry.layout.pet_radius, stairs=True
    )
    if loaded.state.sleeping:
        pet = geometry.anchor("bed")
    depths = dict(room.object_depths)
    objects = []
    for item in world.objects:
        if item.position is not None and item.state not in (
            ObjectState.CONSUMED,
            ObjectState.REMOVED,
        ):
            if item.state == ObjectState.PET_HELD:
                target, height = pet, item.position.height
            else:
                target, height = mapper.place(
                    item.position.x,
                    room.depth_for(item.instance_id),
                    item.position.height,
                    max(6, item.footprint.left, item.footprint.right),
                    resting=item.state == ObjectState.RESTING,
                )
            item = replace(
                item, position=replace(item.position, x=target.x, height=height)
            )
            depths[item.instance_id] = target.depth
        objects.append(item)
    memory = loaded.object_memory
    if memory is not None:
        remembered = []
        for entry in memory.entries:
            point, height = mapper.place(
                entry.x,
                entry.depth,
                entry.height,
                6,
                resting=entry.resting,
                stairs=True,
            )
            remembered.append(
                replace(entry, x=point.x, depth=point.depth, height=height)
            )
        memory = replace(memory, entries=tuple(remembered))
    spatial = replace(
        room,
        pet=pet,
        object_depths=tuple(depths.items()),
        geometry_version=2,
        layout_id=geometry.layout.id,
        layout_revision=geometry.layout.revision,
    )
    return replace(
        loaded,
        world=replace(world, objects=tuple(objects), room=spatial),
        object_memory=memory,
    )
