"""Build the pinned optional browser engine outside Git and keep its provenance."""

import argparse
import hashlib
import json
import os
import shutil
import subprocess
from pathlib import Path

COMMIT = "a50e14117d99181ba7f28047b451ba03ba1a09a9"
ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    source = args.source.resolve()
    revision = subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=source, text=True,
    ).strip()
    if revision != COMMIT:
        raise ValueError("The engine source must use the reviewed pinned commit")
    patch = ROOT / "scripts/patches/zonos-browser-lifecycle.patch"
    reversed_check = subprocess.run(
        ["git", "apply", "--reverse", "--check", str(patch)], cwd=source,
        capture_output=True, check=False,
    )
    if reversed_check.returncode:
        subprocess.run(["git", "apply", "--check", str(patch)], cwd=source, check=True)
        subprocess.run(["git", "apply", str(patch)], cwd=source, check=True)
    web = source / "servers/web"
    suffix = ".cmd" if os.name == "nt" else ""
    binaries = web / "node_modules/.bin"
    subprocess.run([
        str(binaries / ("openapi-typescript" + suffix)), "../api/openapi.json",
        "-o", "src/api/schema.ts", "--default-non-nullable", "false",
        "--empty-objects-unknown", "--array-length",
    ], cwd=web, check=True)
    subprocess.run([str(binaries / ("vite" + suffix)), "build"], cwd=web, check=True)
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    hashes = {}
    for asset in (web / "dist").glob("*.js"):
        shutil.copy2(asset, output / asset.name)
        hashes[asset.name] = hashlib.sha256(asset.read_bytes()).hexdigest()
    shutil.copy2(source / "LICENSE", output / "LICENSE.md")
    (output / "provenance.json").write_text(json.dumps({
        "repository": "Lexoniarus/ZONOS3-Mini", "commit": COMMIT,
        "patchSHA256": hashlib.sha256(patch.read_bytes()).hexdigest(),
        "modelsRevision": "2921b8821772b0bd10a04456863d21abf9d2f283", "files": hashes,
    }, indent=2), encoding="utf8")


if __name__ == "__main__":
    main()
