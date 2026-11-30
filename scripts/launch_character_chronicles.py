"""Manually serve the local Character Chronicles build in a Chrome app window."""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import BinaryIO
from urllib.parse import urlsplit

APPLICATION_ID = "character-chronicles"
HOST = "127.0.0.1"
PORT = 8942
ADDRESS = f"{HOST}:{PORT}"
URL = f"http://{ADDRESS}/?local-launch=1"
DEFAULT_STARTER = (
    Path(__file__).resolve().parents[2]
    / "lokale-daten"
    / "build"
    / "current"
    / "starter"
)


class LocalHTTPServer(ThreadingHTTPServer):
    """Own one fixed loopback listener; never reuse a live Windows listener."""

    allow_reuse_address = os.name != "nt"
    daemon_threads = True


class LocalRequestHandler(SimpleHTTPRequestHandler):
    """Serve only build files, with no directory browsing or foreign Host."""

    def send_head(self) -> BinaryIO | None:
        if self.headers.get("Host") != ADDRESS:
            self.send_error(HTTPStatus.FORBIDDEN)
            return None
        path = Path(self.translate_path(self.path)).resolve()
        if not path.is_relative_to(Path(self.directory).resolve()):
            self.send_error(HTTPStatus.FORBIDDEN)
            return None
        return super().send_head()

    def end_headers(self) -> None:
        parts = urlsplit(self.path)
        if parts.path == "/install.json" or (
            parts.path == "/" and parts.query == "local-launch=1"
        ):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def list_directory(self, path: str | os.PathLike[str]) -> None:
        self.send_error(HTTPStatus.NOT_FOUND)
        return None


def chrome_executable() -> Path:
    """Find installed Chrome without choosing or changing the user's browser."""
    found = shutil.which("chrome") or shutil.which("chrome.exe")
    candidates = [Path(found)] if found else []
    for variable in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        base = os.environ.get(variable)
        if base:
            candidates.append(Path(base) / "Google/Chrome/Application/chrome.exe")
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(
        "Google Chrome wurde nicht gefunden. Bitte Chrome installieren."
    )


def validate_starter(starter: Path) -> Path:
    starter = starter.resolve()
    if not all((starter / name).is_file() for name in ("index.html", "sw.js")):
        raise FileNotFoundError(
            f"Der lokale Character-Chronicles-Build fehlt:\n{starter}"
        )
    try:
        offer = json.loads((starter / "install.json").read_text("utf8"))
    except (OSError, ValueError) as error:
        raise ValueError(
            "Die lokale Installationsbeschreibung fehlt oder ist defekt."
        ) from error
    if (
        not isinstance(offer, dict)
        or offer.get("format") != 2
        or offer.get("applicationId") != APPLICATION_ID
    ):
        raise ValueError("Der Build gehört nicht zu Character Chronicles.")
    package = offer.get("package")
    if not isinstance(package, str) or not package.startswith("packages/"):
        raise ValueError("Die lokale Paketdatei ist ungültig.")
    package_path = (starter / package).resolve()
    if not package_path.is_relative_to(starter) or not package_path.is_file():
        raise FileNotFoundError("Die lokale Character-Chronicles-Paketdatei fehlt.")
    return starter


def launch(starter: Path) -> None:
    """Run in the user's console; Ctrl+C closes only this owned server."""
    starter = validate_starter(starter)
    chrome = chrome_executable()
    handler = partial(LocalRequestHandler, directory=str(starter))
    try:
        server = LocalHTTPServer((HOST, PORT), handler)
    except OSError as error:
        raise OSError(
            f"Port {PORT} ist belegt oder nicht verfügbar. "
            "Bitte die andere lokale Instanz selbst schließen."
        ) from error
    try:
        # Chrome may hand the window to an existing process. Never wait for,
        # terminate or kill that process when stopping this local server.
        subprocess.Popen([str(chrome), f"--app={URL}", "--no-first-run"])
        print(f"Character Chronicles: {URL}")
        print("Dieses Serverfenster offen lassen. Strg+C beendet den Server.")
        print("Das Schließen des Spielfensters beendet den Server nicht.")
        try:
            server.serve_forever(poll_interval=0.1)
        except KeyboardInterrupt:
            print("\nLokaler Server beendet.")
    finally:
        server.server_close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--starter", type=Path, default=DEFAULT_STARTER)
    args = parser.parse_args(argv)
    try:
        launch(args.starter)
    except (OSError, ValueError) as error:
        print(f"Start nicht möglich: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
