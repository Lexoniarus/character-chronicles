"""Validate private build inputs independently from any purchased assets."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

from scripts import build_character_chronicles as builder


class CharacterChroniclesBuildTests(unittest.TestCase):
    def setUp(self) -> None:
        self.directory = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.config_path = self.directory / "build-config.json"
        self.config = {
            "model": "input/model.vrm",
            "homeAssets": "input/home.json",
            "actions": "input/actions.json",
            "developerTools": True,
            "walkStride": 0.8,
        }
        (self.directory / "input").mkdir()
        for name in ("model.vrm", "home.json", "actions.json"):
            (self.directory / "input" / name).write_text("fixture", encoding="utf8")
        self.write_config()

    def write_config(self) -> None:
        self.config_path.write_text(json.dumps(self.config), encoding="utf8")

    def test_relative_inputs_resolve_beside_private_config(self) -> None:
        command = builder.build_command(self.config_path, self.directory / "output")
        self.assertEqual(command[0], sys.executable)
        model = command[command.index("--scene-3d-model") + 1]
        self.assertEqual(Path(model), self.directory / "input/model.vrm")
        self.assertIn("--developer-tools", command)
        self.assertNotIn("--starter-url", command)

    def test_unknown_publication_field_is_rejected(self) -> None:
        self.config["starterURL"] = "https://example.invalid/"
        self.write_config()
        with self.assertRaisesRegex(ValueError, "unsupported"):
            builder.build_command(self.config_path, self.directory / "output")

    def test_missing_asset_and_nonpositive_stride_fail_before_build(self) -> None:
        (self.directory / "input/model.vrm").unlink()
        with self.assertRaisesRegex(FileNotFoundError, "model"):
            builder.build_command(self.config_path, self.directory / "output")
        (self.directory / "input/model.vrm").touch()
        self.config["walkStride"] = -0.1
        self.write_config()
        with self.assertRaisesRegex(ValueError, "positive"):
            builder.build_command(self.config_path, self.directory / "output")

    def test_runtime_output_cannot_enter_public_source(self) -> None:
        with self.assertRaisesRegex(ValueError, "outside"):
            builder.build_command(self.config_path, builder.ROOT / "dist")


if __name__ == "__main__":
    unittest.main()
