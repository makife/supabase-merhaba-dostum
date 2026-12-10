"""Regression check for the AndroidX Browser release build requirement."""
from pathlib import Path
import re
import unittest


ANDROID = Path(__file__).resolve().parents[1]


class AndroidBuildToolchainTests(unittest.TestCase):
    def test_plugin_meets_androidx_browser_1_9_0_minimum(self):
        config = (ANDROID / "build.gradle").read_text()
        match = re.search(r"com\.android\.tools\.build:gradle:(\d+)\.(\d+)\.(\d+)", config)
        self.assertIsNotNone(match, "Android Gradle plugin version must be explicit")
        if match is None:
            return
        self.assertGreaterEqual(tuple(map(int, match.groups())), (8, 9, 1))


if __name__ == "__main__":
    unittest.main()