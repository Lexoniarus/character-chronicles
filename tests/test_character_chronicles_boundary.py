"""The browser entry runs without importing native desktop or Tk adapters."""

import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class CharacterChroniclesBoundaryTests(unittest.TestCase):
    def test_browser_session_does_not_load_native_desktop(self) -> None:
        code = """
import sys
import tempfile
from pathlib import Path
from aiko_pet.browser.bootstrap import create_browser_session
with tempfile.TemporaryDirectory() as directory:
    endpoint = create_browser_session(str(Path(directory) / 'isolated.sqlite3'))
    assert endpoint.session.snapshot()['scene']['layout_id'] == 'aiko-maisonette'
    endpoint.session.suspend()
for prefix in ('tkinter', 'aiko_pet.desktop', 'aiko_pet.ui', 'aiko_pet.gui'):
    native = any(m == prefix or m.startswith(prefix + '.') for m in sys.modules)
    assert not native, prefix
"""
        result = subprocess.run(
            [sys.executable, "-B", "-c", code], cwd=ROOT,
            text=True, capture_output=True, check=False,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
