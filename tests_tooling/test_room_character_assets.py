"""Offline closure and independent body-channel validation for VRM packages."""

import json
import struct
import tempfile
import unittest
from pathlib import Path

from scripts.room_character_assets import character_assets


def glb(doc):
    body = json.dumps(doc).encode()
    body += b" " * (-len(body) % 4)
    return (
        struct.pack("<4sIII4s", b"glTF", 2, 20 + len(body), len(body), b"JSON") + body
    )


class CharacterAssetsTests(unittest.TestCase):
    def test_legacy_glb_remains_loadable(self):
        with tempfile.TemporaryDirectory() as folder:
            model = Path(folder) / "old.glb"
            model.write_bytes(glb({}))
            fields, files = character_assets(model)
            self.assertEqual(fields, {"model": "scene3d/aiko-animated.glb"})
            self.assertEqual(files[fields["model"]], model.read_bytes())

    def test_vrm_requires_complete_embedded_body_animation_pair(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            model, idle, walk = (
                root / name for name in ("model.vrm", "idle.vrma", "walk.vrma")
            )
            model.write_bytes(glb({"extensions": {"VRMC_vrm": {"specVersion": "1.0"}}}))
            doc = {
                "extensions": {
                    "VRMC_vrm_animation": {
                        "humanoid": {"humanBones": {"hips": {"node": 0}}}
                    }
                },
                "animations": [{"channels": []}],
            }
            idle.write_bytes(glb(doc))
            walk.write_bytes(glb(doc))
            with self.assertRaises(ValueError):
                character_assets(model, idle)
            with self.assertRaises(ValueError):
                character_assets(model, idle, walk, float("nan"))
            fields, files = character_assets(model, idle, walk, 1.06)
            self.assertEqual(fields["modelFormat"], "vrm1")
            self.assertEqual(
                set(files), {fields["model"], *fields["animations"].values()}
            )
            doc["extensions"]["VRMC_vrm_animation"]["expressions"] = {
                "preset": {"happy": {"node": 1}}
            }
            walk.write_bytes(glb(doc))
            with self.assertRaisesRegex(ValueError, "expressions"):
                character_assets(model, idle, walk, 1.06)
            doc.pop("extensions")
            doc["images"] = [{"uri": "https://example.com/skin.png"}]
            walk.write_bytes(glb(doc))
            with self.assertRaisesRegex(ValueError, "external resources"):
                character_assets(model, idle, walk, 1.06)
