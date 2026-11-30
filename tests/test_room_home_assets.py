"""Private asset admission rejects broken closures before shipping a game ZIP."""

from __future__ import annotations

import hashlib
import json
import struct
import tempfile
import unittest
from pathlib import Path

from scripts.room_home_assets import action_assets, home_assets, validate_grip_binding


def glb(document):
    data = json.dumps(document).encode()
    data += b" " * (-len(data) % 4)
    return (
        struct.pack("<III", 0x46546C67, 2, 20 + len(data))
        + struct.pack("<II", len(data), 0x4E4F534A)
        + data
    )


class PrivateAssetAdmissionTests(unittest.TestCase):
    def setUp(self):
        self.directory = self.enterContext(tempfile.TemporaryDirectory())
        self.root = Path(self.directory)
        self.body = {
            "asset": {"version": "2.0"},
            "extensions": {
                "VRMC_vrm_animation": {
                    "humanoid": {"humanBones": {"hips": {"node": 0}}}
                }
            },
            "animations": [{"channels": []}],
        }

    def write(self, name, value):
        path = self.root / name
        path.write_text(json.dumps(value), encoding="utf8")
        return path

    def file(self, document):
        content = glb(document)
        (self.root / "model.glb").write_bytes(content)
        return hashlib.sha256(content).hexdigest()

    def actions(self):
        digest = self.file(self.body)
        roles = (
            "pick_up put_down hold_item inspect_item inspect_hold inspect_return "
            "eat drink sofa_enter sofa_loop sofa_exit bed_enter bed_loop bed_exit "
            "throw_item rps-cycle rps-rock rps-paper rps-scissors read shuffle_cards"
        ).split()
        return {
            "version": 1,
            "actions": {
                role: {
                    "file": "model.glb",
                    "sha256": digest,
                    "duration": 2,
                    "loop": False,
                    "contactAt": 0.8,
                }
                for role in roles
            },
        }

    def home(self):
        digest = self.file({"asset": {"version": "2.0"}})
        items = (
            "onigiri taiyaki apple dango sandwich energy_drink donut cookie melonpan "
            "cupcake dorayaki horoscope_book c4-red mm-donut"
        ).split()
        return {
            "version": 1,
            "furniture": "model.glb",
            "files": {"model.glb": digest},
            "items": {
                key: {"model": "model.glb", "grip": [0, 0.03, 0]} for key in items
            },
        }

    def test_closed_home_and_action_rosters_use_only_package_paths(self):
        fields, files = home_assets(self.write("home.json", self.home()))
        self.assertEqual(len(fields["items"]), 14)
        self.assertEqual(set(files), {"scene3d/cozy/model.glb"})
        fields, files = action_assets(self.write("actions.json", self.actions()))
        self.assertEqual(fields["pick_up"]["contactAt"], 0.8)
        self.assertEqual(len(files), 21)
        self.assertTrue(all(value["file"] in files for value in fields.values()))

    def test_tampered_file_and_missing_state_are_rejected(self):
        raw = self.home()
        path = self.write("home.json", raw)
        (self.root / "model.glb").write_bytes(b"damaged")
        with self.assertRaisesRegex(ValueError, "hash mismatch"):
            home_assets(path)
        raw = self.home()
        raw["items"]["horoscope_book"]["states"] = {"open": "missing.glb"}
        with self.assertRaisesRegex(ValueError, "Unrostered"):
            home_assets(self.write("home.json", raw))

    def test_escaped_path_external_resource_and_missing_item_are_rejected(self):
        raw = self.home()
        raw["files"] = {"../outside.glb": "unused"}
        with self.assertRaisesRegex(ValueError, "Unsafe"):
            home_assets(self.write("home.json", raw))
        raw = self.home()
        del raw["items"]["apple"]
        with self.assertRaisesRegex(ValueError, "apple"):
            home_assets(self.write("home.json", raw))
        raw = self.home()
        raw["files"]["model.glb"] = self.file({"images": [{"uri": "texture.png"}]})
        with self.assertRaisesRegex(ValueError, "embed"):
            home_assets(self.write("home.json", raw))

    def test_body_actions_cannot_take_ownership_of_face_or_eyes(self):
        for ownership in ("face", "eyes"):
            raw = self.actions()
            extension = self.body["extensions"]["VRMC_vrm_animation"]
            if ownership == "face":
                extension["expressions"] = {"preset": {"happy": {"node": 2}}}
            else:
                extension.pop("expressions", None)
                extension["humanoid"]["humanBones"]["rightEye"] = {"node": 1}
                self.body["animations"][0]["channels"] = [{"target": {"node": 1}}]
            digest = self.file(self.body)
            for item in raw["actions"].values():
                item["sha256"] = digest
            with self.assertRaisesRegex(ValueError, "body-only|eyes"):
                action_assets(self.write("actions.json", raw))

    def test_grip_rotation_is_preserved_and_must_be_a_unit_quaternion(self):
        raw = self.home()
        raw["items"]["apple"]["gripRotation"] = [0, 0, 0, 1]
        fields, _ = home_assets(self.write("home.json", raw))
        self.assertEqual(fields["items"]["apple"]["gripRotation"], [0, 0, 0, 1])
        raw["items"]["apple"]["gripRotation"] = [0, 0, 0, 0]
        with self.assertRaisesRegex(ValueError, "unit quaternion"):
            home_assets(self.write("home.json", raw))

    def test_functional_item_contacts_and_two_hand_grips_are_preserved(self):
        raw = self.home()
        raw["items"]["apple"]["usePoint"] = [0, 0.07, -0.03]
        raw["items"]["horoscope_book"]["actionGrips"] = {
            "read": {"hand": "both", "grip": [0, 0.02, 0]}
        }
        fields, _ = home_assets(self.write("home.json", raw))
        self.assertEqual(fields["items"]["apple"]["usePoint"], [0, 0.07, -0.03])
        self.assertEqual(
            fields["items"]["horoscope_book"]["actionGrips"]["read"]["hand"],
            "both",
        )
        raw["items"]["horoscope_book"]["actionGrips"]["read"]["hand"] = "unknown"
        with self.assertRaisesRegex(ValueError, "grip hand"):
            home_assets(self.write("home.json", raw))

    def test_rebuilding_actions_invalidates_previous_grip_calibration(self):
        actions = self.write("actions.json", self.actions())
        raw = self.home()
        raw["gripCalibration"] = {
            "version": 2,
            "actionsSHA256": hashlib.sha256(actions.read_bytes()).hexdigest(),
        }
        home = self.write("home.json", raw)
        validate_grip_binding(home, actions)
        actions.write_text(actions.read_text() + " ", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "stale"):
            validate_grip_binding(home, actions)
        del raw["gripCalibration"]
        with self.assertRaisesRegex(ValueError, "calibration"):
            validate_grip_binding(self.write("home.json", raw), actions)

    def test_invalid_contact_timing_and_incomplete_roles_are_rejected(self):
        for contact in (-1, float("nan"), 2, True):
            raw = self.actions()
            raw["actions"]["pick_up"]["contactAt"] = contact
            with self.assertRaisesRegex(ValueError, "landmark"):
                action_assets(self.write("actions.json", raw))
        for landmarks in ([1.3, 0.5], [0.5, 0.5], [float("nan")], [2], [True]):
            raw = self.actions()
            raw["actions"]["eat"]["mouthAt"] = landmarks
            with self.assertRaisesRegex(ValueError, "mouth landmarks"):
                action_assets(self.write("actions.json", raw))
        raw = self.actions()
        raw["actions"]["eat"]["mouthAt"] = [0.5, 1.3]
        fields, _ = action_assets(self.write("actions.json", raw))
        self.assertEqual(fields["eat"]["mouthAt"], [0.5, 1.3])
        del raw["actions"]["rps-scissors"]
        with self.assertRaisesRegex(ValueError, "required roles"):
            action_assets(self.write("actions.json", raw))


if __name__ == "__main__":
    unittest.main()
