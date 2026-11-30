"""Run the headless Core/Room regression boundary, without desktop UI tests."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
PATTERNS = (
    "test_room*.py", "test_maisonette*.py", "test_sqlite*.py",
    "test_application_core.py", "test_application_assembly.py",
    "test_review_hand_pose_masks.py",
    "test_character_chronicles*.py",
)


def main() -> int:
    loader = unittest.TestLoader()
    suite = unittest.TestSuite()
    for pattern in PATTERNS:
        suite.addTests(loader.discover(str(ROOT / "tests"), pattern=pattern))
    for name in (
        "test_canonical_import_paths",
        "test_dependency_graph.PackageDependencyTests."
        "test_layers_only_import_allowed_dependencies",
        "test_dependency_graph.PackageDependencyTests."
        "test_all_internal_module_imports_form_an_acyclic_graph",
    ):
        suite.addTests(loader.loadTestsFromName(name))
    return 0 if unittest.TextTestRunner(verbosity=1).run(suite).wasSuccessful() else 1


if __name__ == "__main__":
    raise SystemExit(main())
