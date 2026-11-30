"""Check the user-owned local lifecycle without starting sockets or browsers."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from scripts import launch_character_chronicles as launcher


class CharacterChroniclesLauncherTests(unittest.TestCase):
    def setUp(self) -> None:
        self.starter = Path(self.enterContext(tempfile.TemporaryDirectory()))
        for name in ("index.html", "sw.js"):
            (self.starter / name).write_text("", encoding="utf8")
        (self.starter / "packages").mkdir()
        (self.starter / "packages/runtime.zip").write_bytes(b"fixture")
        self.offer = {
            "format": 2,
            "applicationId": "character-chronicles",
            "package": "packages/runtime.zip",
        }
        self.write_offer()
        self.server = self.enterContext(patch.object(launcher, "LocalHTTPServer"))
        self.chrome = self.enterContext(patch.object(launcher, "chrome_executable"))
        self.chrome.return_value = Path("chrome.exe")
        self.process = self.enterContext(patch.object(launcher.subprocess, "Popen"))

    def write_offer(self) -> None:
        (self.starter / "install.json").write_text(
            json.dumps(self.offer), encoding="utf8"
        )

    def test_fixed_loopback_app_window_and_only_own_listener_closes(self) -> None:
        self.server.return_value.serve_forever.side_effect = KeyboardInterrupt
        launcher.launch(self.starter)
        self.assertEqual(self.server.call_args.args[0], ("127.0.0.1", 8942))
        self.process.assert_called_once_with([
            "chrome.exe",
            "--app=http://127.0.0.1:8942/?local-launch=1",
            "--no-first-run",
        ])
        self.server.return_value.server_close.assert_called_once_with()
        self.process.return_value.wait.assert_not_called()
        self.process.return_value.kill.assert_not_called()
        self.process.return_value.terminate.assert_not_called()

    def test_occupied_port_does_not_open_or_kill_a_browser(self) -> None:
        self.server.side_effect = OSError("occupied port")
        with self.assertRaisesRegex(OSError, "Port 8942"):
            launcher.launch(self.starter)
        self.process.assert_not_called()

    def test_chrome_open_failure_releases_own_listener(self) -> None:
        self.process.side_effect = OSError("Chrome could not start")
        with self.assertRaisesRegex(OSError, "Chrome"):
            launcher.launch(self.starter)
        self.server.return_value.server_close.assert_called_once_with()

    def test_missing_chrome_fails_before_socket_binding(self) -> None:
        self.chrome.side_effect = FileNotFoundError("Chrome fehlt")
        with self.assertRaisesRegex(FileNotFoundError, "Chrome"):
            launcher.launch(self.starter)
        self.server.assert_not_called()
        self.process.assert_not_called()

    def test_missing_build_fails_before_socket_binding(self) -> None:
        (self.starter / "index.html").unlink()
        with self.assertRaises(FileNotFoundError):
            launcher.launch(self.starter)
        self.server.assert_not_called()

    def test_foreign_or_legacy_offer_is_not_served(self) -> None:
        for field, value in (("format", 1), ("applicationId", "aiko")):
            with self.subTest(field=field):
                original = self.offer[field]
                self.offer[field] = value
                self.write_offer()
                with self.assertRaisesRegex(ValueError, "nicht zu Character"):
                    launcher.launch(self.starter)
                self.offer[field] = original
        self.server.assert_not_called()
        self.process.assert_not_called()

    def test_package_cannot_escape_served_build(self) -> None:
        self.offer["package"] = "packages/../../other.zip"
        self.write_offer()
        with self.assertRaises(FileNotFoundError):
            launcher.validate_starter(self.starter)

    def test_handler_rejects_foreign_host_without_reading_files(self) -> None:
        handler = object.__new__(launcher.LocalRequestHandler)
        handler.headers = {"Host": "unrelated.example"}
        handler.send_error = Mock()
        self.assertIsNone(handler.send_head())
        handler.send_error.assert_called_once_with(403)

    def test_handler_disables_directory_listing_and_marks_offer_no_store(self) -> None:
        handler = object.__new__(launcher.LocalRequestHandler)
        handler.send_error = Mock()
        self.assertIsNone(handler.list_directory("unused"))
        handler.send_error.assert_called_once_with(404)
        handler.path = "/install.json"
        handler.send_header = Mock()
        with patch.object(launcher.SimpleHTTPRequestHandler, "end_headers"):
            handler.end_headers()
        handler.send_header.assert_called_once_with("Cache-Control", "no-store")


if __name__ == "__main__":
    unittest.main()
