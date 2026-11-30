"""Finger-only overlays keep source keys and never animate the body or wrists."""

import hashlib
import json
import math
import struct
import tempfile
import unittest
from pathlib import Path

from tools.review_hand_pose_masks import POSE_SIDES, review_masks, static_finger_mask


def fixture() -> bytes:
    names = ["hips", "leftUpperArm", "rightUpperArm", "leftHand", "rightHand"]
    names += [
        side + finger + level
        for side in ("left", "right")
        for finger in ("Thumb", "Index", "Middle", "Ring", "Little")
        for level in (
            ("Metacarpal", "Proximal", "Distal")
            if finger == "Thumb"
            else ("Proximal", "Intermediate", "Distal")
        )
    ]
    data = bytearray(struct.pack("<2f", 0, 1))
    views = [{"buffer": 0, "byteOffset": 0, "byteLength": 8}]
    accessors = [{"bufferView": 0, "componentType": 5126, "count": 2, "type": "SCALAR"}]
    channels, samplers = [], []
    for index, name in enumerate(names):
        q = (math.sin(0.1), 0, 0, math.cos(0.1))
        end = (0, 0, math.sin(0.5), math.cos(0.5)) if name.endswith("Hand") else q
        offset = len(data)
        data.extend(struct.pack("<8f", *q, *end))
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": 32})
        accessors.append({
            "bufferView": len(views) - 1,
            "componentType": 5126,
            "count": 2,
            "type": "VEC4",
        })
        samplers.append({
            "input": 0,
            "output": len(accessors) - 1,
            "interpolation": "LINEAR",
        })
        channels.append({
            "sampler": index,
            "target": {"node": index, "path": "rotation"},
        })
    doc = {
        "asset": {"version": "2.0"},
        "nodes": [{"name": name, "translation": [0, 0.1, 0]} for name in names],
        "scenes": [{"nodes": list(range(len(names)))}],
        "scene": 0,
        "extensionsUsed": ["VRMC_vrm_animation"],
        "extensions": {
            "VRMC_vrm_animation": {
                "specVersion": "1.0",
                "humanoid": {
                    "humanBones": {
                        name: {"node": index} for index, name in enumerate(names)
                    }
                },
            }
        },
        "buffers": [{"byteLength": len(data)}],
        "bufferViews": views,
        "accessors": accessors,
        "animations": [
            {"name": "original", "samplers": samplers, "channels": channels}
        ],
    }
    serialized = json.dumps(doc).encode()
    serialized += b" " * ((-len(serialized)) % 4)
    return (
        struct.pack("<4sII", b"glTF", 2, 28 + len(serialized) + len(data))
        + struct.pack("<I4s", len(serialized), b"JSON")
        + serialized
        + struct.pack("<I4s", len(data), b"BIN\0")
        + data
    )


def parse(content):
    size = struct.unpack_from("<I", content, 12)[0]
    return json.loads(content[20 : 20 + size]), content[28 + size :]


class ReviewedHandMaskTests(unittest.TestCase):
    def test_fingers_are_static_key_zero_and_all_original_nodes_survive(self):
        original = fixture()
        source, _ = parse(original)
        result, receipt = static_finger_mask(original, sides=("left",), name="left")
        doc, data = parse(result)
        self.assertEqual(doc["nodes"], source["nodes"])
        self.assertEqual(doc["extensions"], source["extensions"])
        animation = doc["animations"][0]
        self.assertEqual(len(animation["channels"]), 15)
        for channel in animation["channels"]:
            name = doc["nodes"][channel["target"]["node"]]["name"]
            self.assertTrue(name.startswith("left"))
            self.assertNotEqual(name, "leftHand")
            self.assertEqual(channel["target"]["path"], "rotation")
            accessor = doc["accessors"][
                animation["samplers"][channel["sampler"]]["output"]
            ]
            view = doc["bufferViews"][accessor["bufferView"]]
            samples = struct.unpack_from("<8f", data, view["byteOffset"])
            self.assertEqual(samples[:4], samples[4:])
            self.assertAlmostEqual(samples[0], math.sin(0.1), places=7)
            self.assertAlmostEqual(samples[3], math.cos(0.1), places=7)
        self.assertFalse(receipt["wristArmHipsTracks"])
        self.assertEqual(receipt["maxSourceFingerVariationFromKey0Degrees"], 0)

    def catalog(self, folder):
        original = fixture()
        rows = []
        for identity in POSE_SIDES:
            path = folder / (identity + ".vrma")
            path.write_bytes(original)
            rows.append({
                "id": identity,
                "finalVRMA": str(path),
                "sha256": hashlib.sha256(original).hexdigest(),
            })
        path = folder / "catalog.json"
        path.write_text(json.dumps(rows))
        return path, rows, original

    def test_all_four_outputs_have_correct_side_masks_and_hash_receipts(self):
        with tempfile.TemporaryDirectory() as temporary:
            folder = Path(temporary)
            catalog, rows, original = self.catalog(folder)
            output = folder / "reviewed"
            receipt = review_masks(catalog, output)
            for row in rows:
                self.assertEqual(Path(row["finalVRMA"]).read_bytes(), original)
            self.assertEqual(len(receipt["masks"]), 4)
            for mask in receipt["masks"]:
                content = (output / mask["file"]).read_bytes()
                self.assertEqual(hashlib.sha256(content).hexdigest(), mask["sha256"])
                self.assertEqual(
                    len(mask["channels"]), 15 * len(POSE_SIDES[mask["id"]])
                )

    def test_mismatched_source_receipt_fails_before_any_output_is_written(self):
        with tempfile.TemporaryDirectory() as temporary:
            folder = Path(temporary)
            catalog, rows, _ = self.catalog(folder)
            rows[-1]["sha256"] = "0" * 64
            catalog.write_text(json.dumps(rows))
            output = folder / "reviewed"
            with self.assertRaisesRegex(ValueError, "hash differs"):
                review_masks(catalog, output)
            self.assertFalse(output.exists())

    def test_original_paths_cannot_be_used_as_the_output_directory(self):
        with tempfile.TemporaryDirectory() as temporary:
            folder = Path(temporary)
            catalog, rows, original = self.catalog(folder)
            with self.assertRaisesRegex(ValueError, "must not overwrite"):
                review_masks(catalog, folder)
            self.assertEqual(Path(rows[0]["finalVRMA"]).read_bytes(), original)
