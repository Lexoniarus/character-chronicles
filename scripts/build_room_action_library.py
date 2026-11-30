"""Prepare private, Core-timed VRMA actions from an owned retarget library.

Offline tooling only: NumPy is not part of the shipped game runtime. Sources
remain unchanged; output contains derived animation data and its hash receipt.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import struct
from pathlib import Path

import numpy as np


def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    dot = float(np.dot(a, b))
    if dot < -0.999999:
        axis = np.cross(a, (1, 0, 0))
        if np.linalg.norm(axis) < 1e-6:
            axis = np.cross(a, (0, 1, 0))
        return np.r_[axis / np.linalg.norm(axis), 0.0]
    return normalize(np.r_[np.cross(a, b), 1 + dot])


def blend(a, b, weight):
    result = {}
    for key in a:
        x, y = a[key], b[key]
        if key == "_hips":
            result[key] = x * (1 - weight) + y * weight
        else:
            if np.dot(x, y) < 0:
                y = -y
            result[key] = normalize(x * (1 - weight) + y * weight)
    return result


class Clip:
    def __init__(self, path):
        self.path = Path(path)
        content = self.path.read_bytes()
        size = struct.unpack_from("<I", content, 12)[0]
        self.doc = json.loads(content[20 : 20 + size])
        self.binary = content[28 + size :]
        self.names = {
            b["node"]: name
            for name, b in self.doc["extensions"]["VRMC_vrm_animation"]["humanoid"][
                "humanBones"
            ].items()
        }
        self.node_ids = {name: node for node, name in self.names.items()}
        self.parents = {
            child: parent
            for parent, node in enumerate(self.doc["nodes"])
            for child in node.get("children", [])
        }
        self.tracks = {}
        for channel in self.doc["animations"][0]["channels"]:
            sampler = self.doc["animations"][0]["samplers"][channel["sampler"]]
            name = self.names[channel["target"]["node"]]
            key = "_hips" if channel["target"]["path"] == "translation" else name
            self.tracks[key] = (
                self.accessor(sampler["input"]),
                self.accessor(sampler["output"]),
            )
        self.duration = max(float(t[-1]) for t, _ in self.tracks.values())

    def accessor(self, index):
        accessor = self.doc["accessors"][index]
        view = self.doc["bufferViews"][accessor["bufferView"]]
        components = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[accessor["type"]]
        offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        values = np.frombuffer(
            self.binary, "<f4", accessor["count"] * components, offset
        )
        return values if components == 1 else values.reshape(-1, components)

    def sample(self, seconds):
        result = {}
        for key, (times, values) in self.tracks.items():
            index = min(len(times) - 1, max(1, int(np.searchsorted(times, seconds))))
            low = max(0, index - 1)
            weight = np.clip(
                (seconds - times[low]) / max(1e-9, times[index] - times[low]), 0, 1
            )
            x, y = values[low].astype(float), values[index].astype(float)
            if key != "_hips" and np.dot(x, y) < 0:
                y = -y
            result[key] = x * (1 - weight) + y * weight
            if key != "_hips":
                result[key] = normalize(result[key])
        return result

    def world(self, pose):
        positions, rotations = {}, {}
        for index, node in enumerate(self.doc["nodes"]):
            parent = self.parents.get(index)
            pq = rotations.get(parent, np.array((0.0, 0.0, 0.0, 1.0)))
            pp = positions.get(parent, np.zeros(3))
            name = self.names.get(index)
            q = pose.get(name, np.array(node.get("rotation", (0, 0, 0, 1))))
            t = pose.get("_hips") if name == "hips" else None
            if t is None:
                t = np.array(node.get("translation", (0, 0, 0)))
            positions[index] = pp + rotate(pq, t)
            rotations[index] = normalize(multiply(pq, q))
        return (
            {name: positions[index] for name, index in self.node_ids.items()},
            {name: rotations[index] for name, index in self.node_ids.items()},
        )

    def arm(self, pose, target, side="right", elbow_pole=None):
        pose = {k: v.copy() for k, v in pose.items()}
        upper, lower, hand = (side + s for s in ("UpperArm", "LowerArm", "Hand"))
        points, qs = self.world(pose)
        shoulder, elbow, wrist = (points[k] for k in (upper, lower, hand))
        l1, l2 = np.linalg.norm(elbow - shoulder), np.linalg.norm(wrist - elbow)
        delta = np.array(target) - shoulder
        distance = min(float(np.linalg.norm(delta)), l1 + l2 - 0.002)
        direction = delta / np.linalg.norm(delta)
        target = shoulder + direction * distance
        pole = np.array(
            elbow_pole
            if elbow_pole is not None
            else (-1.0 if side == "right" else 1.0, -0.25, 0.12)
        )
        pole -= direction * np.dot(pole, direction)
        pole /= np.linalg.norm(pole)
        along = (distance * distance + l1 * l1 - l2 * l2) / (2 * distance)
        desired_elbow = (
            shoulder
            + direction * along
            + pole * np.sqrt(max(0, l1 * l1 - along * along))
        )
        local_hand = pose[hand].copy()
        for key, end, wanted in [(upper, lower, desired_elbow), (lower, hand, target)]:
            points, qs = self.world(pose)
            delta_q = between(points[end] - points[key], wanted - points[key])
            parent = self.names[self.parents[self.node_ids[key]]]
            pose[key] = normalize(
                multiply(conjugate(qs[parent]), multiply(delta_q, qs[key]))
            )
        # Position correction must preserve the native wrist joint pose.
        pose[hand] = local_hand
        return pose

    def palm_up(self, pose, side, normal):
        """Pronate the forearm; never bend the wrist to orient an object."""
        pose = {key: value.copy() for key, value in pose.items()}
        points, qs = self.world(pose)
        hand, forearm = side + "Hand", side + "LowerArm"
        axis = points[hand] - points[forearm]
        axis /= np.linalg.norm(axis)
        palm = np.cross(
            points[side + "IndexProximal"] - points[hand],
            points[side + "LittleProximal"] - points[hand],
        ) * (1 if side == "right" else -1)
        palm -= axis * np.dot(palm, axis)
        wanted = np.asarray(normal, dtype=float)
        wanted -= axis * np.dot(wanted, axis)
        palm /= np.linalg.norm(palm)
        wanted /= np.linalg.norm(wanted)
        angle = np.arctan2(np.dot(axis, np.cross(palm, wanted)), np.dot(palm, wanted))
        angle = np.clip(angle, -np.pi / 2, np.pi / 2)
        delta = np.r_[axis * np.sin(angle / 2), np.cos(angle / 2)]
        parent = self.names[self.parents[self.node_ids[forearm]]]
        pose[forearm] = normalize(
            multiply(conjugate(qs[parent]), multiply(delta, qs[forearm]))
        )
        return pose

    def planted_leg(self, pose, side, target, foot_world):
        """Bend the existing leg while retaining its source foot contact."""
        pose = {key: value.copy() for key, value in pose.items()}
        upper, lower, foot = (side + part for part in ("UpperLeg", "LowerLeg", "Foot"))
        points, qs = self.world(pose)
        a, b, c = (points[key] for key in (upper, lower, foot))
        length_a, length_b = np.linalg.norm(b - a), np.linalg.norm(c - b)
        direction = target - a
        distance = np.clip(
            np.linalg.norm(direction),
            abs(length_a - length_b) + 0.001,
            length_a + length_b - 0.001,
        )
        direction /= np.linalg.norm(direction)
        pole = b - a
        pole -= direction * np.dot(pole, direction)
        pole /= np.linalg.norm(pole)
        along = (distance * distance + length_a * length_a - length_b * length_b) / (
            2 * distance
        )
        knee = (
            a
            + direction * along
            + pole * np.sqrt(max(0.0, length_a * length_a - along * along))
        )
        for key, end, wanted in ((upper, lower, knee), (lower, foot, target)):
            points, qs = self.world(pose)
            delta = between(points[end] - points[key], wanted - points[key])
            parent = self.names[self.parents[self.node_ids[key]]]
            pose[key] = normalize(
                multiply(conjugate(qs[parent]), multiply(delta, qs[key]))
            )
        _, qs = self.world(pose)
        parent = self.names[self.parents[self.node_ids[foot]]]
        pose[foot] = normalize(multiply(conjugate(qs[parent]), foot_world))
        return pose


def normalize(q):
    return np.asarray(q, dtype=float) / np.linalg.norm(q)


def conjugate(q):
    return np.array([-q[0], -q[1], -q[2], q[3]])


def multiply(a, b):
    xyz = a[3] * b[:3] + b[3] * a[:3] + np.cross(a[:3], b[:3])
    return np.r_[xyz, a[3] * b[3] - np.dot(a[:3], b[:3])]


def rotate(q, v):
    return np.asarray(v) + 2 * np.cross(
        q[:3], np.cross(q[:3], v) + q[3] * np.asarray(v)
    )


def smooth(value):
    value = max(0.0, min(1.0, value))
    return value * value * (3 - 2 * value)


def interpolate_pose(a, b, amount):
    return blend(a, b, smooth(amount))


def sample_waypoints(t, points):
    for (a, p), (b, q) in zip(points, points[1:]):
        if t <= b:
            amount = smooth((t - a) / (b - a))
            return np.asarray(p) * (1 - amount) + np.asarray(q) * amount
    return np.asarray(points[-1][1])


def encode_vrma(template, poses, times, name):
    doc = json.loads(json.dumps(template.doc))
    doc["asset"]["generator"] = "Aiko Core-timed action library"
    binary, views, accessors, samplers, channels = bytearray(), [], [], [], []

    def acc(values, kind):
        values = np.asarray(values, dtype="<f4")
        offset = len(binary)
        binary.extend(values.tobytes())
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": values.nbytes})
        shape = values.reshape(len(values), -1)
        accessors.append({
            "bufferView": len(views) - 1,
            "componentType": 5126,
            "count": len(values),
            "type": kind,
            "min": shape.min(axis=0).tolist(),
            "max": shape.max(axis=0).tolist(),
        })
        return len(accessors) - 1

    ti = acc(times, "SCALAR")
    for key in poses[0]:
        values = np.asarray([p[key] for p in poses])
        if key != "_hips":
            for i in range(1, len(values)):
                if np.dot(values[i], values[i - 1]) < 0:
                    values[i] *= -1
        oi = acc(values, "VEC3" if key == "_hips" else "VEC4")
        samplers.append({"input": ti, "output": oi, "interpolation": "LINEAR"})
        channels.append({
            "sampler": len(samplers) - 1,
            "target": {
                "node": template.node_ids["hips" if key == "_hips" else key],
                "path": "translation" if key == "_hips" else "rotation",
            },
        })
    doc.update({
        "buffers": [{"byteLength": len(binary)}],
        "bufferViews": views,
        "accessors": accessors,
        "animations": [{"name": name, "samplers": samplers, "channels": channels}],
    })
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    binary += b"\0" * ((-len(binary)) % 4)
    return (
        struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(binary))
        + struct.pack("<I4s", len(js), b"JSON")
        + js
        + struct.pack("<I4s", len(binary), b"BIN\0")
        + binary
    )


def build(source: Path, timelines: Path, output: Path, hand_masks: Path | None = None):
    cache = {}

    def clip(key):
        if key not in cache:
            path = (
                hand_masks / (key + ".vrma")
                if hand_masks and key.startswith("Pose_")
                else source / (key + ".vrma")
            )
            cache[key] = Clip(path)
        return cache[key]

    def wrist_seed(key):
        name = "native-wrist:" + key
        if name not in cache:
            cache[name] = Clip(source / (key + ".vrma"))
        return cache[name].sample(0)

    idle = clip("Idle01")
    neutral = idle.sample(0.0)
    grip = clip("Pose_ObjectGripHands01").sample(0.0)
    fist = clip("Pose_HandsClosed01").sample(0.0)
    holding = {key: value.copy() for key, value in neutral.items()}
    for side, suffix in (("right", "R"), ("left", "L")):
        holding[side + "Hand"] = wrist_seed("Pose_ObjectHold01_" + suffix)[
            side + "Hand"
        ]
    hold = idle.arm(holding, (-0.22, 1.02, 0.25), elbow_pole=(-0.6, -2.0, 0.4))
    inspect = idle.arm(holding, (-0.13, 1.23, 0.30), elbow_pole=(-0.6, -2.0, 0.4))

    def fingers(pose, style, amount=1.0, side="right"):
        result = {k: v.copy() for k, v in pose.items()}
        for key in result:
            if not key.startswith(side) or not any(
                n in key for n in ("Thumb", "Index", "Middle", "Ring", "Little")
            ):
                continue
            source_pose = (
                neutral
                if style == "paper"
                or style == "scissors"
                and ("Index" in key or "Middle" in key)
                else fist
                if style in ("rock", "scissors")
                else grip
            )
            if key in source_pose:
                q = source_pose[key]
                if np.dot(result[key], q) < 0:
                    q = -q
                result[key] = normalize(result[key] * (1 - amount) + q * amount)
        return result

    hold, inspect = fingers(hold, "grip"), fingers(inspect, "grip")
    timeline = json.loads(timelines.read_text(encoding="utf-8"))["actions"]

    def duration(key):
        return timeline[key]["duration_ms"] / 1000

    roles = {}

    def add(role, seconds, sample, *, loop=False, full=False, upper=True):
        times = np.linspace(0.0, seconds, max(2, round(seconds * 60) + 1))
        poses = [sample(float(t)) for t in times]
        data = encode_vrma(idle, poses, times, role)
        path = output / "actions" / (role + ".vrma")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        roles[role] = {
            "file": path.relative_to(output).as_posix(),
            "duration": seconds,
            "loop": loop,
            "fullBody": full,
            "upperBody": upper,
            "hand": "right",
            "sha256": hashlib.sha256(data).hexdigest(),
        }

    begin, stop = clip("Loot01_-_Begin"), clip("Loot01_-_Stop")
    attach = next(
        e["at_ms"] / 1000
        for e in timeline["pick_up"]["events"]
        if "attach_object" in e["names"]
    )
    detach = next(
        e["at_ms"] / 1000
        for e in timeline["put_down"]["events"]
        if "detach_object" in e["names"]
    )

    def floor_reach(pose, amount):
        points, rotations = idle.world(pose)
        pose = {key: value.copy() for key, value in pose.items()}
        pose["_hips"][1] -= 0.11 * smooth(amount)
        for side in ("left", "right"):
            pose = idle.planted_leg(
                pose, side, points[side + "Foot"], rotations[side + "Foot"]
            )
        return pose

    def pickup(t):
        if t <= attach:
            pose = begin.sample(t / attach * begin.duration)
        else:
            p = (t - attach) / (duration("pick_up") - attach)
            pose = stop.sample(p * stop.duration)
            pose = interpolate_pose(pose, hold, max(0.0, (p - 0.60) / 0.40))
        contact = (
            t / attach
            if t <= attach
            else (duration("pick_up") - t) / (duration("pick_up") - attach)
        )
        return fingers(
            floor_reach(pose, contact), "grip", smooth((t - attach + 0.18) / 0.18)
        )

    def putdown(t):
        if t <= detach:
            p = t / detach
            pose = stop.sample((1 - p) * stop.duration)
            pose = interpolate_pose(hold, pose, min(1.0, p / 0.25))
        else:
            p = (t - detach) / (duration("put_down") - detach)
            pose = begin.sample((1 - p) * begin.duration)
        contact = (
            t / detach
            if t <= detach
            else (duration("put_down") - t) / (duration("put_down") - detach)
        )
        return fingers(
            floor_reach(pose, contact), "grip", 1 - smooth((t - detach) / 0.18)
        )

    add("pick_up", duration("pick_up"), pickup, upper=False, full=True)
    add("put_down", duration("put_down"), putdown, upper=False, full=True)
    roles["pick_up"]["contactAt"] = attach
    roles["put_down"]["contactAt"] = detach
    add("hold_item", 1.0, lambda _: hold, loop=True)
    add(
        "inspect_item",
        duration("inspect_item"),
        lambda t: interpolate_pose(hold, inspect, t / 0.45),
    )
    add("inspect_hold", 1.0, lambda _: inspect, loop=True)
    add(
        "inspect_return",
        duration("inspect_return"),
        lambda t: interpolate_pose(inspect, hold, t / duration("inspect_return")),
    )

    food, drink = clip("Eat01_R"), clip("Drink01_R")
    bites = [
        e["at_ms"] / 1000 for e in timeline["eat"]["events"] if "bite" in e["names"]
    ]

    def consume(t, source_clip):
        points = [(0.0, 0.0)]
        for i, bite in enumerate(bites):
            points.append((bite, 0.5))
            if i + 1 < len(bites):
                points.append(((bite + bites[i + 1]) / 2, 0.0))
        points.append((duration("eat"), 1.0))
        phase = float(sample_waypoints(t, points))
        return source_clip.sample(phase * source_clip.duration)

    add("eat", duration("eat"), lambda t: consume(t, food), full=True)
    add("drink", duration("eat"), lambda t: consume(t, drink), full=True)
    roles["eat"]["mouthAt"] = bites
    roles["drink"]["mouthAt"] = bites
    lying = clip("SleepGround01_-_Loop").sample(0.0)
    for role, source_name in [
        ("sofa_enter", "SitMedium01_-_Begin"),
        ("sofa_loop", "SitMedium01_-_Loop"),
        ("sofa_exit", "SitMedium01_-_Stop"),
        ("bed_enter", "SleepGround01_-_Down"),
        ("bed_loop", "SleepGround01_-_Loop"),
        ("bed_exit", "SleepGround01_-_Up"),
    ]:
        c = clip(source_name)

        def support_sample(t, c=c, role=role):
            pose = c.sample(t)
            if role in ("bed_enter", "bed_exit"):
                # A bed uses a direct supported lie-down, not the purchased
                # ground-sleep clip's prolonged knees-up seated/crouched pose.
                progress = smooth(t / c.duration)
                amount = progress if role == "bed_enter" else 1 - progress
                pose = blend(neutral, lying, amount)
                # Clear the mattress while Core moves the support root.
                pose["_hips"][1] += 0.30 * np.sin(np.pi * progress) ** 2
            return pose

        add(
            role,
            c.duration,
            support_sample,
            loop=role.endswith("_loop"),
            full=True,
            upper=False,
        )

    def throwing(t):
        wrist = sample_waypoints(
            t,
            [
                (0.0, (-0.23, 0.97, 0.22)),
                (0.679, (-0.23, 0.88, 0.15)),
                (1.07, (-0.12, 1.14, 0.38)),
                (1.25, (-0.08, 1.17, 0.47)),
                (duration("throw_item"), (-0.23, 0.97, 0.22)),
            ],
        )
        pose = idle.arm(holding, wrist)
        return fingers(pose, "grip", 1 - smooth((t - 1.07) / 0.12))

    add("throw_item", duration("throw_item"), throwing)
    for style in ("rock", "paper", "scissors"):
        add(
            "rps-" + style,
            1.0,
            lambda _, style=style: fingers(inspect, style),
            loop=True,
        )
    add(
        "rps-cycle",
        duration("rps-cycle"),
        lambda t: fingers(
            idle.arm(
                neutral,
                (
                    -0.20,
                    1.06 + 0.04 * np.sin(t * 6 * np.pi / duration("rps-cycle")),
                    0.30,
                ),
            ),
            "rock",
        ),
    )
    book = {key: value.copy() for key, value in neutral.items()}
    for side, suffix in (("right", "R"), ("left", "L")):
        native = clip("Eat01_" + suffix).sample(0.15)
        for key in book:
            if key.startswith(side):
                book[key] = native[key].copy()
        points, _ = idle.world(book)
        pole = points[side + "LowerArm"] - points[side + "UpperArm"]
        book = idle.arm(
            book,
            (-0.20 if side == "right" else 0.20, 1.02, 0.25),
            side=side,
            elbow_pole=pole,
        )
        book = idle.palm_up(book, side, (0.0, 0.94, -0.342))
    book = fingers(fingers(book, "grip", 0.12), "grip", 0.12, side="left")
    add("read", 1.0, lambda _: book, loop=True)

    def shuffle_cards(t):
        pose = idle.arm(holding, (0.13, 1.03, 0.28), side="left")
        target = (
            -0.08 + 0.025 * np.sin(t * 8 * np.pi),
            1.05 + 0.015 * np.cos(t * 8 * np.pi),
            0.28,
        )
        return fingers(idle.arm(pose, target), "grip")

    add("shuffle_cards", 1.2, shuffle_cards)
    receipt = {
        "version": 1,
        "actions": roles,
        "fps": 60,
        "sourceFiles": {
            str(c.path): hashlib.sha256(c.path.read_bytes()).hexdigest()
            for c in cache.values()
        },
        "coreTimelinesSHA256": hashlib.sha256(timelines.read_bytes()).hexdigest(),
        "note": (
            "Core owns all effects. No facial tracks, asset changes or event emitters. "
            "Contacts need real rendered acceptance."
        ),
    }
    (output / "actions.json").write_text(
        json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    points, _ = idle.world(hold)
    print(
        json.dumps({
            "actions": len(roles),
            "output": str(output),
            "holdHand": points["rightHand"].tolist(),
            "head": points["head"].tolist(),
            "hips": points["hips"].tolist(),
        })
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--timelines", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--hand-masks", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    build(args.source, args.timelines, args.output, args.hand_masks)


if __name__ == "__main__":
    main()
