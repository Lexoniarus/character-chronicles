"""Build the private local application from explicitly configured asset inputs."""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT.parent / "lokale-daten"
DEFAULT_CONFIG = PRIVATE / "build-config.json"
DEFAULT_OUTPUT = PRIVATE / "build/current"
ASSET_FLAGS = {
    "model": "--scene-3d-model",
    "idle": "--scene-3d-idle",
    "walk": "--scene-3d-walk",
    "turns": "--scene-3d-turns",
    "homeAssets": "--scene-3d-home-assets",
    "actions": "--scene-3d-actions",
    "voiceEngine": "--voice-engine",
    "credits": "--scene-3d-credits",
}
REQUIRED = {"model", "homeAssets", "actions"}


def build_command(config_path: Path, output: Path) -> list[str]:
    """Resolve private paths relative to the config, never the source checkout."""
    config_path = config_path.resolve()
    config = json.loads(config_path.read_text("utf8"))
    allowed = {*ASSET_FLAGS, "walkStride", "developerTools"}
    if not isinstance(config, dict) or set(config) - allowed:
        raise ValueError("Build configuration contains unsupported fields")
    if REQUIRED - set(config):
        raise ValueError("Build configuration requires model, homeAssets and actions")
    if output.resolve().is_relative_to(ROOT):
        raise ValueError("Private runtime output must be outside the source repository")
    command = [
        sys.executable,
        str(ROOT / "scripts/build_room_package.py"),
        "--local-preview",
        "--output",
        str(output.resolve()),
    ]
    for key, flag in ASSET_FLAGS.items():
        if key not in config:
            continue
        value = config[key]
        if not isinstance(value, str) or not value:
            raise ValueError(f"Invalid asset path: {key}")
        path = (config_path.parent / value).resolve()
        if not path.exists():
            raise FileNotFoundError(f"Asset input missing: {key}: {path}")
        command.extend([flag, str(path)])
    if "walkStride" in config:
        stride = config["walkStride"]
        if (
            isinstance(stride, bool)
            or not isinstance(stride, (int, float))
            or not math.isfinite(stride)
            or stride <= 0
        ):
            raise ValueError("walkStride must be positive")
        command.extend(["--scene-3d-walk-stride", str(stride)])
    developer_tools = config.get("developerTools", False)
    if not isinstance(developer_tools, bool):
        raise ValueError("developerTools must be boolean")
    if developer_tools:
        command.append("--developer-tools")
    return command


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--skip-web-build", action="store_true")
    args = parser.parse_args(argv)
    try:
        command = build_command(args.config, args.output)
        if not args.skip_web_build:
            npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
            if npm is None:
                raise FileNotFoundError(
                    "npm is missing; install the documented Node version"
                )
            environment = dict(os.environ, AIKO_PYTHON=sys.executable)
            subprocess.run(
                [npm, "run", "build"],
                cwd=ROOT / "web",
                env=environment,
                check=True,
            )
        subprocess.run(command, cwd=ROOT, check=True)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        print(f"Build failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
