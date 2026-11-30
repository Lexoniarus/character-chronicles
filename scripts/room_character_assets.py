"""Validate the offline character closure before adding it to a runtime package."""

from __future__ import annotations

import json
import math
import struct
from pathlib import Path
from typing import Any


def glb_document(content: bytes) -> dict[str, Any]:
    if len(content) < 20 or content[:4] != b"glTF":
        raise ValueError("Character assets must be binary glTF")
    version, length, chunk_size = struct.unpack_from("<III", content, 4)
    if version != 2 or length != len(content) or content[16:20] != b"JSON":
        raise ValueError("Invalid binary glTF header")
    doc: dict[str, Any] = json.loads(content[20 : 20 + chunk_size])
    for resource in (*doc.get("buffers", []), *doc.get("images", [])):
        if resource.get("uri") and not resource["uri"].startswith("data:"):
            raise ValueError("Character assets must embed all external resources")
    return doc


def character_assets(
    model: Path,
    idle: Path | None = None,
    walk: Path | None = None,
    stride: float | None = None,
    turns: Path | None = None,
) -> tuple[dict[str, Any], dict[str, bytes]]:
    """Old GLB needs no new fields; VRM1 requires two independent body clips."""
    content = model.read_bytes()
    doc = glb_document(content)
    vrm = doc.get("extensions", {}).get("VRMC_vrm")
    if not vrm:
        if idle or walk or stride is not None:
            raise ValueError("Separate animations require a VRM1 model")
        return {"model": "scene3d/aiko-animated.glb"}, {
            "scene3d/aiko-animated.glb": content
        }
    if vrm.get("specVersion") != "1.0" or not idle or not walk:
        raise ValueError("VRM1 requires both --scene-3d-idle and --scene-3d-walk")
    if stride is None or not math.isfinite(stride) or stride <= 0:
        raise ValueError("VRM1 requires a measured positive --scene-3d-walk-stride")
    fields: dict[str, Any] = {
        "model": "scene3d/aiko.vrm",
        "modelFormat": "vrm1",
        "animations": {},
        "walkStride": stride,
    }
    files = {fields["model"]: content}
    sources = [("idle", idle), ("walk", walk)]
    turn_names = {
        "left90": "Drehen_90_Links", "right90": "Drehen_90_Rechts",
        "left180": "Drehen_180_Links", "right180": "Drehen_180_Rechts",
    }
    if turns is not None:
        fields["animations"]["turns"] = {}
        sources.extend((key, turns / (name + ".vrma"))
                       for key, name in turn_names.items())
    for name, path in sources:
        body = path.read_bytes()
        animation = glb_document(body)
        ext = animation.get("extensions", {}).get("VRMC_vrm_animation", {})
        bones = ext.get("humanoid", {}).get("humanBones", {})
        if not bones.get("hips") or not animation.get("animations"):
            raise ValueError(f"{name}: missing humanoid animation")
        expressions = ext.get("expressions", {})
        if expressions.get("preset") or expressions.get("custom") or ext.get("lookAt"):
            raise ValueError(f"{name}: body clips must not own expressions or gaze")
        eye_nodes = {
            node["node"]
            for key, node in bones.items()
            if key in {"leftEye", "rightEye"}
        }
        for clip in animation["animations"]:
            for channel in clip["channels"]:
                if channel["target"]["node"] in eye_nodes:
                    raise ValueError(f"{name}: body clips must not animate eyes")
        target = f"scene3d/{name}.vrma"
        if name in turn_names:
            fields["animations"]["turns"][name] = target
        else:
            fields["animations"][name] = target
        files[target] = body
    return fields, files
