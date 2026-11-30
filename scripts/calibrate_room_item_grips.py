"""Calibrate private props to native anatomical grips, without changing joints."""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import struct
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts.build_room_action_library import (  # noqa: E402
    Clip,
    between,
    conjugate,
    multiply,
)
from scripts.room_home_assets import home_assets  # noqa: E402


def document(path):
    content = path.read_bytes()
    size = struct.unpack_from("<I", content, 12)[0]
    return json.loads(content[20 : 20 + size])


def bounds(path):
    doc = document(path)
    parents = {
        child: i
        for i, node in enumerate(doc["nodes"])
        for child in node.get("children", [])
    }
    matrices = {}

    def world(i):
        if i in matrices:
            return matrices[i]
        node = doc["nodes"][i]
        if "matrix" in node:
            local = np.asarray(node["matrix"]).reshape(4, 4).T
        else:
            x, y, z, w = node.get("rotation", (0, 0, 0, 1))
            local = np.eye(4)
            local[:3, :3] = np.array([
                [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
            ]) @ np.diag(node.get("scale", (1, 1, 1)))
            local[:3, 3] = node.get("translation", (0, 0, 0))
        matrices[i] = world(parents[i]) @ local if i in parents else local
        return matrices[i]

    points = []
    for i, node in enumerate(doc["nodes"]):
        if "mesh" not in node:
            continue
        for primitive in doc["meshes"][node["mesh"]]["primitives"]:
            accessor = doc["accessors"][primitive["attributes"]["POSITION"]]
            low, high = accessor["min"], accessor["max"]
            for x in (low[0], high[0]):
                for y in (low[1], high[1]):
                    for z in (low[2], high[2]):
                        points.append((world(i) @ (x, y, z, 1))[:3])
    return np.min(points, axis=0), np.max(points, axis=0)


def rotation_matrix(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ])


def calibration(role, seconds):
    clip = Clip(role)
    points, rotations = clip.world(clip.sample(seconds))
    _, rest = clip.world({})
    # Native VRM1 raw hand rest axes are canonical. The VRMA carries the DCC
    # bone roll, which must be removed before interpreting its hand rotation.
    raw = multiply(rotations["rightHand"], conjugate(rest["rightHand"]))
    wrist = points["rightHand"]
    normal = np.cross(
        points["rightIndexProximal"] - wrist, points["rightLittleProximal"] - wrist
    )
    normal /= np.linalg.norm(normal)
    palm = wrist * 0.35 + points["rightMiddleProximal"] * 0.65
    return raw, normal, points, palm


def calibrate(home, actions, output, native_measurements):
    home_assets(home)
    if output.resolve() == home.resolve().parent:
        raise ValueError("Grip calibration requires a separate output directory")
    raw = json.loads(home.read_text(encoding="utf-8"))
    action_manifest = json.loads(actions.read_text(encoding="utf-8"))
    paths = {
        role: actions.parent / item["file"]
        for role, item in action_manifest["actions"].items()
    }
    hold_q, hold_normal, _, _ = calibration(paths["hold_item"], 0)
    eat_q, eat_normal, _, _ = calibration(paths["eat"], 1.26)
    drink_q, drink_normal, _, _ = calibration(paths["drink"], 1.26)
    read_q, _, read_points, _ = calibration(paths["read"], 0)
    book_angle = np.radians(-20)
    book_q = np.array((np.sin(book_angle / 2), 0, 0, np.cos(book_angle / 2)))
    # Source drinking brings the opening toward the face; preserve that tilt.
    # Approximate lip point is only for prop orientation calibration. Runtime
    # contact reads the actual morphed lip geometry and preserves local wrists.
    measurements = json.loads(native_measurements.read_text(encoding="utf-8"))
    native = next(
        row
        for row in measurements["rows"]
        if row["animation"] == "Drink01_R"
        and row["mode"] == "retarget-native-head"
        and row["phase"] == 0.5
    )
    can_up = np.asarray(native["mouth"]) - native["right"]["palm"]
    can_up /= np.linalg.norm(can_up)
    can_q = between(np.array((0.0, 1.0, 0.0)), can_up)

    for key, item in raw["items"].items():
        lo, hi = bounds(home.parent / item["model"])
        centre = (lo + hi) / 2
        radius = min((hi[2] - lo[2]) * 0.45, 0.045)
        item["grip"] = (centre - hold_normal * radius).round(8).tolist()
        item["gripRotation"] = conjugate(hold_q).round(10).tolist()
        if "usePoint" in item:
            grips = item.setdefault("actionGrips", {})
            if key == "energy_drink":
                side = drink_normal - can_up * np.dot(drink_normal, can_up)
                side /= np.linalg.norm(side)
                grip = centre - rotation_matrix(can_q).T @ (side * 0.025)
                grips["drink"] = {
                    "hand": "right",
                    "grip": grip.round(8).tolist(),
                    "gripRotation": multiply(conjugate(drink_q), can_q)
                    .round(10)
                    .tolist(),
                }
                item["usePoint"] = [0, float(hi[1]), 0]
            else:
                grips["eat"] = {
                    "hand": "right",
                    "grip": (centre - eat_normal * radius).round(8).tolist(),
                    "gripRotation": conjugate(eat_q).round(10).tolist(),
                }
        if key == "horoscope_book":
            low, high = bounds(home.parent / item["states"]["open_reading"])
            right_cover = np.array((low[0], high[1] - 0.003, 0.0))
            left_cover = np.array((high[0], low[1], 0.0))
            midpoint = (right_cover + left_cover) / 2
            palm_right = (
                read_points["rightHand"] * 0.35
                + read_points["rightMiddleProximal"] * 0.65
            )
            palm_left = (
                read_points["leftHand"] * 0.35
                + read_points["leftMiddleProximal"] * 0.65
            )
            hand_axis = palm_left - palm_right
            hand_axis /= np.linalg.norm(hand_axis)
            align = between(left_cover - right_cover, hand_axis)
            tilt = np.r_[hand_axis * np.sin(book_angle / 2), np.cos(book_angle / 2)]
            book_q = multiply(tilt, align)
            item["actionGrips"] = {
                "read": {
                    "hand": "both",
                    "grip": midpoint.round(8).tolist(),
                    "gripRotation": multiply(conjugate(read_q), book_q)
                    .round(10)
                    .tolist(),
                }
            }

    output.mkdir(parents=True, exist_ok=True)
    for name, digest in raw["files"].items():
        source = home.parent / name
        if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
            raise ValueError("Source model hash mismatch: " + name)
        target = output / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    raw["gripCalibration"] = {
        "version": 2,
        "basis": "native local wrists; prop offsets only",
        "actionsSHA256": hashlib.sha256(actions.read_bytes()).hexdigest(),
        "sourceManifestSHA256": hashlib.sha256(home.read_bytes()).hexdigest(),
        "nativeMeasurementsSHA256": hashlib.sha256(
            native_measurements.read_bytes()
        ).hexdigest(),
    }
    (output / "manifest.json").write_text(
        json.dumps(raw, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print("Calibrated", len(raw["items"]), "item definitions:", output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--home", type=Path, required=True)
    parser.add_argument("--actions", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--native-measurements", type=Path, required=True)
    args = parser.parse_args()
    calibrate(args.home, args.actions, args.output, args.native_measurements)
