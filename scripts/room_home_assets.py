"""Admit the closed, private house/item/action assets into an offline game ZIP."""

from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path, PurePosixPath
from typing import Any

from scripts.room_character_assets import glb_document


def validate_grip_binding(home_manifest: Path, action_manifest: Path) -> None:
    """Reject offsets calibrated against a different set of hand poses."""
    binding = json.loads(home_manifest.read_text(encoding="utf-8")).get(
        "gripCalibration", {}
    )
    if binding.get("version") != 2:
        raise ValueError("Home assets require native-hand grip calibration version 2")
    digest = hashlib.sha256(action_manifest.read_bytes()).hexdigest()
    if binding.get("actionsSHA256") != digest:
        raise ValueError(
            "Item grips are stale: recalibrate against the current actions"
        )


def _file(root: Path, name: str) -> Path:
    relative = PurePosixPath(name)
    if (
        not name
        or "\\" in name
        or relative.is_absolute()
        or ".." in relative.parts
        or ":" in name
    ):
        raise ValueError(f"Unsafe private asset path: {name}")
    path = (root / name).resolve()
    if not path.is_relative_to(root.resolve()) or not path.is_file():
        raise ValueError(f"Missing or escaped private asset: {name}")
    return path


def _checked(root: Path, name: str, digest: str) -> bytes:
    content = _file(root, name).read_bytes()
    if hashlib.sha256(content).hexdigest() != digest:
        raise ValueError(f"Private asset hash mismatch: {name}")
    glb_document(content)
    return content


def _vector(value: Any) -> list[float]:
    if (
        not isinstance(value, list)
        or len(value) != 3
        or any(type(v) not in (float, int) or not math.isfinite(v) for v in value)
    ):
        raise ValueError("Item grip must be a finite three-component vector")
    return value


def _quaternion(value: Any) -> list[float]:
    if (
        not isinstance(value, list)
        or len(value) != 4
        or any(type(v) not in (float, int) or not math.isfinite(v) for v in value)
        or abs(sum(v * v for v in value) - 1) > 0.001
    ):
        raise ValueError("Item gripRotation must be a finite unit quaternion")
    return value


def home_assets(manifest: Path) -> tuple[dict[str, Any], dict[str, bytes]]:
    root = manifest.resolve().parent
    raw = json.loads(manifest.read_text(encoding="utf-8"))
    if raw.get("version") != 1 or not isinstance(raw.get("files"), dict):
        raise ValueError("Unsupported private house manifest")
    files = {
        "scene3d/cozy/" + name: _checked(root, name, digest)
        for name, digest in raw["files"].items()
    }

    def reference(name: str) -> str:
        target = "scene3d/cozy/" + name
        if target not in files:
            raise ValueError(f"Unrostered private house reference: {name}")
        return target

    items = {}
    for key, item in raw["items"].items():
        converted: dict[str, Any] = {"model": reference(item["model"])}
        if "grip" in item:
            converted["grip"] = _vector(item["grip"])
        if "gripRotation" in item:
            converted["gripRotation"] = _quaternion(item["gripRotation"])
        if "usePoint" in item:
            converted["usePoint"] = _vector(item["usePoint"])
        if "actionGrips" in item:
            converted["actionGrips"] = {}
            for role, fields in item["actionGrips"].items():
                if not role or any(
                    c not in "abcdefghijklmnopqrstuvwxyz_0123456789-" for c in role
                ):
                    raise ValueError(f"Invalid item grip role: {role}")
                grip: dict[str, Any] = {}
                if "hand" in fields:
                    if fields["hand"] not in ("left", "right", "both"):
                        raise ValueError(f"Invalid item grip hand: {role}")
                    grip["hand"] = fields["hand"]
                if "grip" in fields:
                    grip["grip"] = _vector(fields["grip"])
                if "gripRotation" in fields:
                    grip["gripRotation"] = _quaternion(fields["gripRotation"])
                converted["actionGrips"][role] = grip
        if "states" in item:
            converted["states"] = {
                state: reference(name) for state, name in item["states"].items()
            }
        items[key] = converted
    required = {
        "onigiri",
        "taiyaki",
        "apple",
        "dango",
        "sandwich",
        "energy_drink",
        "donut",
        "cookie",
        "melonpan",
        "cupcake",
        "dorayaki",
        "horoscope_book",
        "c4-red",
        "mm-donut",
    }
    if required - items.keys():
        raise ValueError(
            "Private house misses required item models: "
            + ", ".join(sorted(required - items.keys()))
        )
    return {"furniture": reference(raw["furniture"]), "items": items}, files


def action_assets(manifest: Path) -> tuple[dict[str, Any], dict[str, bytes]]:
    root = manifest.resolve().parent
    raw = json.loads(manifest.read_text(encoding="utf-8"))
    if raw.get("version") != 1 or not isinstance(raw.get("actions"), dict):
        raise ValueError("Unsupported private action manifest")
    required = {
        "pick_up",
        "put_down",
        "hold_item",
        "inspect_item",
        "inspect_hold",
        "inspect_return",
        "eat",
        "drink",
        "sofa_enter",
        "sofa_loop",
        "sofa_exit",
        "bed_enter",
        "bed_loop",
        "bed_exit",
        "throw_item",
        "rps-cycle",
        "rps-rock",
        "rps-paper",
        "rps-scissors",
        "read",
        "shuffle_cards",
        "shuffle_cards",
    }
    if required - raw["actions"].keys():
        raise ValueError("Private action library misses required roles")
    fields, files = {}, {}
    for role, item in raw["actions"].items():
        if not role or any(
            c not in "abcdefghijklmnopqrstuvwxyz_0123456789-" for c in role
        ):
            raise ValueError(f"Invalid action role: {role}")
        content = _checked(root, item["file"], item["sha256"])
        doc = glb_document(content)
        ext = doc.get("extensions", {}).get("VRMC_vrm_animation", {})
        human = ext.get("humanoid", {}).get("humanBones", {})
        expressions = ext.get("expressions", {})
        if (
            not human.get("hips")
            or not doc.get("animations")
            or expressions.get("preset")
            or expressions.get("custom")
            or ext.get("lookAt")
        ):
            raise ValueError(f"{role}: invalid body-only action")
        eyes = {v["node"] for k, v in human.items() if k in {"leftEye", "rightEye"}}
        if any(
            channel["target"]["node"] in eyes
            for clip in doc["animations"]
            for channel in clip["channels"]
        ):
            raise ValueError(f"{role}: body action animates eyes")
        target = f"scene3d/actions/{role}.vrma"
        duration = item.get("duration")
        if (
            type(duration) not in (float, int)
            or not math.isfinite(duration)
            or duration <= 0
        ):
            raise ValueError(f"{role}: invalid duration")
        fields[role] = {"file": target}
        for key in ("loop", "fullBody", "upperBody"):
            if key in item:
                if type(item[key]) is not bool:
                    raise ValueError(f"{role}: invalid {key}")
                fields[role][key] = item[key]
        if "hand" in item:
            if item["hand"] not in ("left", "right"):
                raise ValueError(f"{role}: invalid hand")
            fields[role]["hand"] = item["hand"]
        if "contactAt" in item:
            contact = item["contactAt"]
            if (
                type(contact) not in (float, int)
                or not math.isfinite(contact)
                or not 0 < contact < duration
            ):
                raise ValueError(f"{role}: invalid contact landmark")
            fields[role]["contactAt"] = contact
        if "mouthAt" in item:
            landmarks = item["mouthAt"]
            if (
                not isinstance(landmarks, list)
                or not landmarks
                or any(
                    type(t) not in (float, int)
                    or not math.isfinite(t)
                    or not 0 < t < duration
                    for t in landmarks
                )
                or landmarks != sorted(set(landmarks))
            ):
                raise ValueError(f"{role}: invalid mouth landmarks")
            fields[role]["mouthAt"] = landmarks
        files[target] = content
    return fields, files
