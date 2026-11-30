"""Build a private offline runtime ZIP from pinned dependencies and source IDs.

Never reads personal saves. Includes the required 3D model, canonical Python
resources and allowed item/game/UI placeholders, without character sprites.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import time
import urllib.request
from functools import cache
from pathlib import Path
from typing import Any
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


from aiko_pet.application.room_contracts import PROTOCOL_VERSION  # noqa: E402
from aiko_pet.asset_paths import ASSET_ROOT  # noqa: E402
from aiko_pet.infrastructure.item_assets import load_item_catalog  # noqa: E402
from aiko_pet.infrastructure.maisonette import maisonette_descriptor  # noqa: E402
from aiko_pet.infrastructure.sqlite.schema import SCHEMA_VERSION  # noqa: E402
from scripts.room_character_assets import character_assets  # noqa: E402
from scripts.room_home_assets import (  # noqa: E402
    action_assets,
    home_assets,
    validate_grip_binding,
)

# Retained item/UI calibration from the reviewed 3D candidate; no sprite load.
APPLICATION_ID = "character-chronicles"
DISTRIBUTION_FORMAT = 2
LOCAL_OUTPUT = ROOT.parent / "lokale-daten" / "build" / "current"

ITEM_REFERENCE_HEIGHT = 312


def runtime_build_timestamp(commit_timestamp: int, *, local_preview: bool) -> int:
    """Local rebuilds advance independently of Git; published builds stay pinned."""
    return (
        max(commit_timestamp, int(time.time())) if local_preview else commit_timestamp
    )


@cache
def referenced_readable_assets() -> frozenset[Path]:
    """Readable manifests may live outside the ordinary items directory."""
    items = load_item_catalog()
    raw = json.loads((ASSET_ROOT / "items/items.json").read_text("utf8"))
    paths = {ASSET_ROOT / row["state_manifest"] for row in raw["readables"]}
    for item in items.readables.values():
        paths.add(item.icon)
        for variants in item.states.values():
            for sprite in variants.values():
                paths.add(sprite.path)
                paths.add(sprite.render_path)
    return frozenset(path.resolve() for path in paths)


def needed_asset(path: Path) -> bool:
    """Explicit 3D/resource closure, including read-only save migration data."""
    relative = path.relative_to(ASSET_ROOT)
    if path.resolve() in referenced_readable_assets():
        return True
    if path.suffix == ".json":
        return relative.parts[0] in {"items", "room", "ui"}
    if path.suffix != ".png":
        return False
    if relative == Path("mastermind/black.png"):
        return True
    if relative.parts[0] == "game_frontends" and "mm-safe" in relative.parts:
        return path.name == "00.png"
    return relative.parts[0] in {
        "items",
        "ui",
        "emotes",
        "game_frontends",
        "playing_cards",
    }


def encoded(value: Any) -> bytes:
    return json.dumps(
        value, ensure_ascii=False, sort_keys=True, separators=(",", ":")
    ).encode("utf8")


def image_size(path: Path) -> tuple[int, int]:
    with Image.open(path) as image:
        return int(image.width), int(image.height)


def archive(path: Path, files: dict[str, bytes]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(path, "w", compression=ZIP_DEFLATED, compresslevel=6) as output:
        for name, contents in files.items():
            info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            output.writestr(info, contents)


def download(url: str, target: Path, digest: str) -> bytes:
    if target.is_file():
        content = target.read_bytes()
        if hashlib.sha256(content).hexdigest() == digest:
            return content
    request = urllib.request.Request(url, headers={"User-Agent": "AikoRoomBuilder/1"})
    with urllib.request.urlopen(request, timeout=60) as response:
        content = bytes(response.read(40 * 1024 * 1024))
    if hashlib.sha256(content).hexdigest() != digest:
        raise ValueError(f"Dependency digest mismatch: {target.name}")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return content


def python_wheel(project: str, version: str, cache: Path) -> tuple[str, bytes]:
    with urllib.request.urlopen(
        f"https://pypi.org/pypi/{project}/{version}/json", timeout=30
    ) as response:
        metadata = json.load(response)
    wheel = next(
        item
        for item in metadata["urls"]
        if item["filename"].endswith("-py3-none-any.whl")
    )
    return wheel["filename"], download(
        wheel["url"], cache / wheel["filename"], wheel["digests"]["sha256"]
    )


@cache
def image_bounds(path: Path) -> tuple[int, int, int, int] | None:
    with Image.open(path) as image:
        bounds = image.convert("RGBA").getbbox()
        return (
            (int(bounds[0]), int(bounds[1]), int(bounds[2]), int(bounds[3]))
            if bounds is not None
            else None
        )


def runtime_assets(version: str, build_timestamp: int) -> dict[str, Any]:
    """Renderer-neutral item/UI data; GLB scene is required by the packager."""
    items = load_item_catalog()
    item_files: dict[str, dict[str, Any]] = {
        key: {
            "food": True,
            "file": "assets/"
            + item.sprites[2].render_path.relative_to(ASSET_ROOT).as_posix(),
            "label": item.label,
            "pivot": item.sprites[2].pivot,
        }
        for key, item in items.foods.items()
    }
    for key, item in items.readables.items():
        item_files[key] = {
            "file": "assets/"
            + item.sprites[2].render_path.relative_to(ASSET_ROOT).as_posix(),
            "label": item.label,
            "pivot": item.sprites[2].pivot,
            "handOffset": item.hand_offset,
            "worldZoom": item.world_zoom,
            "states": {
                name: {
                    "file": "assets/"
                    + variants[2].render_path.relative_to(ASSET_ROOT).as_posix(),
                    "pivot": variants[2].pivot,
                    "dimensions": image_size(variants[2].render_path),
                    "offset": item.state_offsets.get(name, (0, 0)),
                }
                for name, variants in item.states.items()
            },
        }
    for key, size in (("mm-donut", 36), ("c4-red", 64)):
        with Image.open(ASSET_ROOT / "game_frontends" / f"{key}.png") as image:
            item_files[key] = dict(
                file=f"assets/game_frontends/{key}.png",
                label="",
                pivot=(image.width // 2, image.height // 2),
                size=size,
            )
    ui = json.loads((ASSET_ROOT / "ui/catalog.json").read_text("utf8"))
    for definition in item_files.values():
        with Image.open(ROOT / "aiko_pet" / definition["file"]) as image:
            definition["dimensions"] = (image.width, image.height)
    return {
        "applicationId": APPLICATION_ID,
        "packageVersion": version,
        "buildTimestamp": build_timestamp,
        "items": item_files,
        "referenceHeight": ITEM_REFERENCE_HEIGHT,
        "ui": ui,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=LOCAL_OUTPUT)
    parser.add_argument(
        "--local-preview",
        action="store_true",
        default=True,
        help="build the loopback-only Character Chronicles starter (default)",
    )
    parser.add_argument(
        "--scene-3d-model",
        type=Path,
        required=True,
        help="private GLB or VRM1 for a local maisonette candidate",
    )
    parser.add_argument("--developer-tools", action="store_true")
    parser.add_argument("--scene-3d-idle", type=Path)
    parser.add_argument("--scene-3d-walk", type=Path)
    parser.add_argument("--scene-3d-walk-stride", type=float)
    parser.add_argument("--scene-3d-turns", type=Path)
    parser.add_argument("--scene-3d-home-assets", type=Path, required=True)
    parser.add_argument("--scene-3d-actions", type=Path, required=True)
    parser.add_argument("--voice-engine", type=Path)
    parser.add_argument("--scene-3d-credits", type=Path)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(ROOT):
        parser.error("Private runtime output must be outside the source repository")
    validate_grip_binding(args.scene_3d_home_assets, args.scene_3d_actions)
    character, character_files = character_assets(
        args.scene_3d_model,
        args.scene_3d_idle,
        args.scene_3d_walk,
        args.scene_3d_walk_stride,
        args.scene_3d_turns,
    )
    home_fields: dict[str, Any] = {}
    home_files: dict[str, bytes] = {}
    if args.scene_3d_home_assets is not None:
        home_fields, home_files = home_assets(args.scene_3d_home_assets)
    if args.scene_3d_actions is not None:
        if character.get("modelFormat") != "vrm1":
            raise ValueError("Body actions require the original VRM1 avatar")
        actions, action_files = action_assets(args.scene_3d_actions)
        character["animations"]["actions"] = actions
        home_files.update(action_files)
    web, output = ROOT / "web", args.output.resolve()
    artwork_metadata: dict[str, Any] = {}
    output.mkdir(parents=True, exist_ok=True)
    cache = web / ".runtime"
    package = json.loads((web / "package.json").read_text("utf8"))
    sha = subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True
    ).strip()
    version = f"{package['version']}-{sha[:12]}" + (
        "-dev" if args.developer_tools else ""
    )
    build_timestamp = int(
        subprocess.check_output(
            ["git", "show", "-s", "--format=%ct", sha],
            cwd=ROOT,
            text=True,
        ).strip()
    )
    build_timestamp = runtime_build_timestamp(
        build_timestamp, local_preview=args.local_preview
    )
    files = {
        "app/" + path.relative_to(web / "dist-runtime").as_posix(): path.read_bytes()
        for path in sorted((web / "dist-runtime").rglob("*"))
        if path.is_file()
    }
    if "app/app.js" not in files:
        raise ValueError("Build the web runtime first")
    runtime = web / "node_modules/pyodide"
    for name in (
        "pyodide.mjs",
        "pyodide.asm.mjs",
        "pyodide.asm.wasm",
        "python_stdlib.zip",
        "pyodide-lock.json",
        "package.json",
    ):
        files["runtime/" + name] = (runtime / name).read_bytes()
    lock = json.loads((runtime / "pyodide-lock.json").read_text("utf8"))
    pending = ["sqlite3"] if "sqlite3" in lock["packages"] else []
    fetched = set()
    while pending:
        name = pending.pop()
        if name in fetched:
            continue
        fetched.add(name)
        record = lock["packages"][name]
        pending.extend(record["depends"])
        filename = record["file_name"]
        url = f"https://cdn.jsdelivr.net/pyodide/v{package['dependencies']['pyodide']}/full/{filename}"
        files["runtime/" + filename] = download(url, cache / filename, record["sha256"])
    wheels = []
    for name, pinned in (
        ("astronomy-engine", "2.1.19"),
        ("pyjokes", "0.8.3"),
    ):
        filename, contents = python_wheel(name, pinned, cache)
        files["python/" + filename] = contents
        wheels.append(filename)
    files["python/wheels.json"] = encoded(wheels)
    # Keep packaged sources/resources canonical. No database, local log, font,
    # authoring originals or bytecode is selected from the checkout.
    python_files = {}
    for path in sorted((ROOT / "aiko_pet").rglob("*")):
        if not path.is_file() or "__pycache__" in path.parts:
            continue
        relative = path.relative_to(ROOT)
        if path.suffix == ".py" or "data" in relative.parts:
            python_files[relative.as_posix()] = path.read_bytes()
        elif "assets" in relative.parts and needed_asset(path):
            python_files[relative.as_posix()] = path.read_bytes()
        if "assets" in relative.parts and path.suffix == ".png" and needed_asset(path):
            files["assets/" + path.relative_to(ASSET_ROOT).as_posix()] = (
                path.read_bytes()
            )
    python_files["aiko_pet/data/room_build.json"] = encoded({
        "developerTools": args.developer_tools
    })
    code_archive = cache / "aiko.zip"
    archive(code_archive, python_files)
    files["python/aiko.zip"] = code_archive.read_bytes()
    runtime_manifest = runtime_assets(version, build_timestamp)
    runtime_manifest["developerTools"] = args.developer_tools
    if args.voice_engine is not None:
        for asset in sorted(args.voice_engine.iterdir()):
            if asset.is_file() and asset.suffix in {".js", ".md", ".json"}:
                files["voice/" + asset.name] = asset.read_bytes()
        if "voice/engine.js" not in files:
            raise ValueError("Voice engine build is missing engine.js")
        runtime_manifest["voice"] = {
            "engine": "voice/engine.js",
            "models": "https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/"
            "2921b8821772b0bd10a04456863d21abf9d2f283/web/",
        }
    if args.scene_3d_model is not None:
        runtime_manifest["scene3d"] = {
            **maisonette_descriptor(),
            "version": 3,
            **character,
            **home_fields,
        }
        files.update(character_files)
        files.update(home_files)
        if args.scene_3d_credits:
            files["licenses/CHARACTER_MOTIONS.md"] = args.scene_3d_credits.read_bytes()
        vendor = web / "src/three/vendor/v37"
        for notice in sorted(vendor.rglob("*")):
            if notice.is_file() and (
                "LICENSE" in notice.name or notice.name == "THIRD_PARTY_NOTICES.md"
            ):
                files["licenses/v37/" + notice.relative_to(vendor).as_posix()] = (
                    notice.read_bytes()
                )
    files["runtime-assets.json"] = encoded(runtime_manifest)
    for path in sorted((ROOT / "LICENSES").iterdir()):
        if path.suffix in (".txt", ".md"):
            files["licenses/" + path.name] = path.read_bytes()
    for dependency in (
        "gl-matrix",
        "pixi.js",
        "three",
        "fflate",
        "workbox-core",
        "workbox-precaching",
        "workbox-routing",
        "workbox-strategies",
        "earcut",
        "eventemitter3",
        "@pixi/colord",
        "@pixiv/three-vrm",
        "@pixiv/three-vrm-animation",
        "@pixiv/three-vrm-core",
        "@pixiv/three-vrm-materials-mtoon",
        "@pixiv/three-vrm-materials-hdr-emissive-multiplier",
        "@pixiv/three-vrm-materials-v0compat",
        "@pixiv/three-vrm-node-constraint",
        "@pixiv/three-vrm-springbone",
    ):
        for path in (web / "node_modules" / dependency).glob("LICENSE*"):
            if path.is_file():
                notice_name = dependency.replace("/", "-").replace("@", "")
                files[f"licenses/{notice_name}-{path.name}"] = path.read_bytes()
    files["licenses/ASSETS.md"] = (ROOT / "ASSETS.md").read_bytes()
    # Uncommitted local candidates at the same HEAD still need distinct cache IDs.
    identity = hashlib.sha256()
    for name, content in sorted(files.items()):
        identity.update(name.encode("utf8") + b"\0" + content)
    version += "-" + identity.hexdigest()[:12]
    runtime_manifest["packageVersion"] = version
    files["runtime-assets.json"] = encoded(runtime_manifest)
    manifest = dict(
        format=DISTRIBUTION_FORMAT,
        applicationId=APPLICATION_ID,
        developerTools=args.developer_tools,
        protocol=PROTOCOL_VERSION,
        saveSchema=SCHEMA_VERSION,
        version=version,
        entry="app/app.js",
        sourceCommit=sha,
        pyodide=package["dependencies"]["pyodide"],
        **artwork_metadata,
        files={
            name: dict(size=len(content), sha256=hashlib.sha256(content).hexdigest())
            for name, content in sorted(files.items())
        },
    )
    zip_path = output / f"character-chronicles-{version}.zip"
    archive(
        zip_path, {"manifest.json": encoded(manifest), **dict(sorted(files.items()))}
    )
    starter = output / "starter"
    shutil.copytree(web / "dist-starter", starter, dirs_exist_ok=True)
    manifest_hash = hashlib.sha256(encoded(manifest)).hexdigest()
    (starter / "install.json").write_bytes(
        encoded({
            "format": DISTRIBUTION_FORMAT,
            "applicationId": APPLICATION_ID,
            "version": version,
            "buildTimestamp": build_timestamp,
            "package": "packages/" + zip_path.name,
            "size": zip_path.stat().st_size,
            "manifestSHA256": manifest_hash,
        })
    )
    packages = starter / "packages"
    packages.mkdir(exist_ok=True)
    shutil.copyfile(zip_path, packages / zip_path.name)
    shutil.copyfile(
        ROOT / "scripts/launch_character_chronicles.py",
        output / "launch_character_chronicles.py",
    )
    (output / "START_LOCAL.bat").write_text(
        "@echo off\n"
        f'"{sys.executable}" "%~dp0launch_character_chronicles.py" '
        '--starter "%~dp0starter"\n'
        "if errorlevel 1 pause\n",
        encoding="utf8",
    )
    (output / "START_LOCAL.md").write_text(
        "# Character Chronicles lokal starten\n\n"
        "START_LOCAL.bat per Doppelklick starten. Chrome öffnet das Spiel "
        "in einem eigenen Fenster. Das Serverfenster bleibt geöffnet.\n\n"
        "Mit Strg+C oder durch Schließen des Serverfensters endet der lokale "
        "Server. Andere Browserfenster und Prozesse werden nicht beendet.\n\n"
        "Adresse: http://127.0.0.1:8942/?local-launch=1\n"
        "Character Chronicles verwendet einen eigenen Spielstand.\n",
        encoding="utf8",
    )
    starter_zip = output / f"character-chronicles-starter-{version}.zip"
    archive(
        starter_zip,
        {
            path.relative_to(starter).as_posix(): path.read_bytes()
            for path in sorted(starter.rglob("*"))
            if path.is_file()
        },
    )
    (output / "BUILD.json").write_bytes(
        encoded(
            dict(
                version=version,
                sourceCommit=sha,
                package=zip_path.name,
                starter=starter_zip.name,
                starterSHA256=hashlib.sha256(starter_zip.read_bytes()).hexdigest(),
                sha256=hashlib.sha256(zip_path.read_bytes()).hexdigest(),
                applicationId=APPLICATION_ID,
                format=DISTRIBUTION_FORMAT,
                device="Windows Chrome app window; manual launch acceptance pending",
                localURL="http://127.0.0.1:8942/?local-launch=1",
            )
        )
    )
    print(f"Built {zip_path.name}: {zip_path.stat().st_size / 1024 / 1024:.1f} MiB")


if __name__ == "__main__":
    main()
