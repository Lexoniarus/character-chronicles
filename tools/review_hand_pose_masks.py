"""Derive static finger-only VRMA masks; preserve all original skeleton nodes.

Original purchased assets remain outside Git and are never overwritten. These
are overlay poses, not standalone full-body animations or wrist orientations.
"""

from __future__ import annotations

import argparse
import copy
import hashlib
import json
import math
import struct
from pathlib import Path
from typing import Any

POSE_SIDES = {
    "Pose_HandsClosed01": ("left", "right"),
    "Pose_ObjectGripHands01": ("left", "right"),
    "Pose_ObjectHold01_L": ("left",),
    "Pose_ObjectHold01_R": ("right",),
}


def _finger_names(side: str) -> set[str]:
    return {
        side + finger + level
        for finger in ("Thumb", "Index", "Middle", "Ring", "Little")
        for level in (
            ("Metacarpal", "Proximal", "Distal")
            if finger == "Thumb"
            else ("Proximal", "Intermediate", "Distal")
        )
    }


def _document(content: bytes) -> tuple[dict[str, Any], bytes]:
    if (
        len(content) < 28
        or content[:4] != b"glTF"
        or struct.unpack_from("<I", content, 4)[0] != 2
        or struct.unpack_from("<I", content, 8)[0] != len(content)
        or content[16:20] != b"JSON"
    ):
        raise ValueError("Expected binary glTF 2.0")
    size = struct.unpack_from("<I", content, 12)[0]
    if content[24 + size : 28 + size] != b"BIN\0":
        raise ValueError("VRMA must contain an embedded binary chunk")
    doc = json.loads(content[20 : 20 + size])
    if doc.get("meshes") or doc.get("skins") or len(doc.get("animations", [])) != 1:
        raise ValueError("Expected a skeleton-only single-animation VRMA")
    return doc, content[28 + size :]


def _values(
    doc: dict[str, Any],
    binary: bytes,
    index: int,
) -> list[tuple[float, float, float, float]]:
    entry = doc["accessors"][index]
    view = doc["bufferViews"][entry["bufferView"]]
    if (
        entry["componentType"] != 5126
        or entry["type"] != "VEC4"
        or view.get("byteStride", 16) != 16
        or "sparse" in entry
    ):
        raise ValueError("Finger tracks require contiguous float quaternions")
    start = view.get("byteOffset", 0) + entry.get("byteOffset", 0)
    values = [
        struct.unpack_from("<4f", binary, start + frame * 16)
        for frame in range(entry["count"])
    ]
    if not values or any(
        not all(math.isfinite(value) for value in q)
        or abs(sum(value * value for value in q) - 1) > 0.0002
        for q in values
    ):
        raise ValueError("Finger track contains empty or invalid quaternions")
    return values


def _variation(values: list[tuple[float, float, float, float]]) -> float:
    def normalized(q: tuple[float, float, float, float]) -> tuple[float, ...]:
        length = math.sqrt(sum(value * value for value in q))
        return tuple(value / length for value in q)

    first = normalized(values[0])
    result = 0.0
    for value in values:
        q = normalized(value)
        distance = min(
            math.sqrt(sum((a - b) ** 2 for a, b in zip(first, q))),
            math.sqrt(sum((a + b) ** 2 for a, b in zip(first, q))),
        )
        result = max(result, math.degrees(4 * math.asin(min(1, distance / 2))))
    return result


def static_finger_mask(
    content: bytes,
    *,
    sides: tuple[str, ...],
    name: str,
) -> tuple[bytes, dict[str, Any]]:
    original, binary = _document(content)
    doc = copy.deepcopy(original)
    human = doc["extensions"]["VRMC_vrm_animation"]["humanoid"]["humanBones"]
    names = {value["node"]: key for key, value in human.items()}
    selected = set().union(*(_finger_names(side) for side in sides))
    source: dict[str, tuple[int, list[tuple[float, float, float, float]]]] = {}
    animation = original["animations"][0]
    for channel in animation["channels"]:
        target = channel["target"]
        key = names.get(target["node"])
        if (
            not isinstance(key, str)
            or key not in selected
            or target["path"] != "rotation"
        ):
            continue
        if key in source:
            raise ValueError(f"Duplicate finger track: {key}")
        sampler = animation["samplers"][channel["sampler"]]
        source[key] = target["node"], _values(original, binary, sampler["output"])
    if selected != source.keys():
        raise ValueError(
            "Missing finger tracks: " + ", ".join(sorted(selected - source.keys()))
        )
    # Two identical samples retain a positive duration for standard VRMA loaders.
    data = bytearray(struct.pack("<2f", 0, 1))
    views = [{"buffer": 0, "byteOffset": 0, "byteLength": 8}]
    accessors: list[dict[str, Any]] = [
        {
            "bufferView": 0,
            "componentType": 5126,
            "count": 2,
            "type": "SCALAR",
            "min": [0],
            "max": [1],
        }
    ]
    samplers, channels, variations = [], [], {}
    for key in sorted(source):
        node, values = source[key]
        value = values[0]  # Deliberately retain the reviewed source key byte values.
        offset = len(data)
        data.extend(struct.pack("<8f", *value, *value))
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": 32})
        accessors.append({
            "bufferView": len(views) - 1,
            "componentType": 5126,
            "count": 2,
            "type": "VEC4",
            "min": list(value),
            "max": list(value),
        })
        samplers.append({
            "input": 0,
            "output": len(accessors) - 1,
            "interpolation": "LINEAR",
        })
        channels.append({
            "sampler": len(samplers) - 1,
            "target": {"node": node, "path": "rotation"},
        })
        variations[key] = _variation(values)
    doc["asset"]["generator"] = "Aiko reviewed static finger-only mask"
    doc.update({
        "buffers": [{"byteLength": len(data)}],
        "bufferViews": views,
        "accessors": accessors,
        "animations": [{"name": name, "samplers": samplers, "channels": channels}],
    })
    serialized = json.dumps(doc, separators=(",", ":")).encode("utf8")
    serialized += b" " * ((-len(serialized)) % 4)
    data += b"\0" * ((-len(data)) % 4)
    result = (
        struct.pack("<4sII", b"glTF", 2, 28 + len(serialized) + len(data))
        + struct.pack("<I4s", len(serialized), b"JSON")
        + serialized
        + struct.pack("<I4s", len(data), b"BIN\0")
        + data
    )
    return result, {
        "sides": list(sides),
        "sourceKeyframeIndex": 0,
        "durationSeconds": 1,
        "outputFrames": 2,
        "channels": sorted(source),
        "sourceFingerVariationFromKey0Degrees": variations,
        "maxSourceFingerVariationFromKey0Degrees": max(variations.values()),
        "allOutputFingerSamplesEqualSourceKey0": True,
        "skeletonNodesAndHumanoidMappingPreserved": (
            doc["nodes"] == original["nodes"]
            and doc["extensions"] == original["extensions"]
        ),
        "wristArmHipsTracks": False,
    }


def review_masks(catalog: Path, output: Path) -> dict[str, Any]:
    raw = json.loads(catalog.read_text(encoding="utf8"))
    entries = raw["clips"] if isinstance(raw, dict) else raw
    clips = {entry["id"]: entry for entry in entries}
    staged = []
    for identity, sides in POSE_SIDES.items():
        source = Path(clips[identity]["finalVRMA"]).resolve()
        destination = (output / (identity + ".vrma")).resolve()
        if source == destination:
            raise ValueError("Reviewed masks must not overwrite original VRMA files")
        original = source.read_bytes()
        digest = hashlib.sha256(original).hexdigest()
        if digest != clips[identity]["sha256"]:
            raise ValueError("Original VRMA hash differs from its receipt: " + identity)
        derived, metadata = static_finger_mask(original, sides=sides, name=identity)
        staged.append((
            source,
            destination,
            original,
            derived,
            {
                "id": identity,
                "input": str(source),
                "inputSHA256": digest,
                "file": destination.name,
                "sha256": hashlib.sha256(derived).hexdigest(),
                **metadata,
            },
        ))
    output.mkdir(parents=True, exist_ok=True)
    for source, destination, original, derived, _ in staged:
        if source.read_bytes() != original:
            raise ValueError("Original changed while preparing reviewed masks")
        destination.write_bytes(derived)
    receipt = {
        "version": 1,
        "kind": "static-finger-only-vrma-overlays",
        "catalog": str(catalog.resolve()),
        "originalsModified": False,
        "note": (
            "Source key 0 fingers only. No wrist, arm, body, head or hips tracks. "
            "Apply to an independently chosen body pose."
        ),
        "masks": [entry[-1] for entry in staged],
    }
    (output / "reviewed-hand-masks.json").write_text(
        json.dumps(receipt, indent=2),
        encoding="utf8",
    )
    return receipt


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    receipt = review_masks(args.catalog, args.output)
    print(json.dumps({"output": str(args.output), "masks": len(receipt["masks"])}))


if __name__ == "__main__":
    main()
