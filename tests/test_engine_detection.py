import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native-host"))
from engines.registry import detect_engines


class EngineDetectionTests(unittest.TestCase):
    def test_reports_both_engines_missing(self):
        results = detect_engines(which=lambda _name: None)
        self.assertEqual([item.name for item in results], ["sing-box", "mihomo"])
        self.assertTrue(all(not item.available for item in results))

    def test_detects_only_allowlisted_names(self):
        calls = []
        def lookup(name):
            calls.append(name)
            return "/opt/bin/mihomo" if name == "mihomo" else None
        results = detect_engines(which=lookup)
        self.assertFalse(results[0].available)
        self.assertTrue(results[1].available)
        self.assertEqual(results[1].executable, "/opt/bin/mihomo")
        self.assertIn("sing-box", calls)
        self.assertIn("mihomo", calls)

    def test_stops_after_first_match_per_engine(self):
        calls = []
        def lookup(name):
            calls.append(name)
            return "/usr/bin/sing-box" if name == "sing-box" else None
        detect_engines(which=lookup)
        self.assertNotIn("sing-box.exe", calls)


if __name__ == "__main__":
    unittest.main()
