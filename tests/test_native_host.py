import json
import struct
import sys
import unittest
from io import BytesIO
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native-host"))
import host


class NativeHostTests(unittest.TestCase):
    def test_ping(self):
        result = host.handle_message({"version": 1, "requestId": "test-1", "type": "PING"})
        self.assertEqual(result["type"], "PONG")
        self.assertEqual(result["requestId"], "test-1")

    def test_status_is_explicitly_unsupported_without_engine(self):
        result = host.handle_message({"version": 1, "requestId": "test-2", "type": "GET_STATUS"})
        self.assertEqual(result["connection"]["status"], "unsupported")
        self.assertEqual([item["name"] for item in result["engines"]], ["sing-box", "mihomo"])
        self.assertTrue(all(item["versionVerified"] is False for item in result["engines"]))

    def test_unknown_command_rejected(self):
        result = host.handle_message({"version": 1, "requestId": "test-3", "type": "CONNECT"})
        self.assertEqual(result["error"], "unsupported_command")

    def test_extra_fields_rejected(self):
        result = host.handle_message({"version": 1, "requestId": "test-extra", "type": "PING", "secret": "ignored"})
        self.assertEqual(result["error"], "invalid_request")

    def test_version_mismatch_rejected(self):
        result = host.handle_message({"version": 2, "requestId": "test-4", "type": "PING"})
        self.assertEqual(result["error"], "unsupported_version")

    def test_framing_round_trip(self):
        source = BytesIO()
        host.write_message(source, {"version": 1, "type": "PONG"})
        source.seek(0)
        self.assertEqual(host.read_message(source), {"version": 1, "type": "PONG"})

    def test_oversized_frame_rejected(self):
        source = BytesIO(struct.pack("<I", host.MAX_MESSAGE_BYTES + 1))
        with self.assertRaises(ValueError):
            host.read_message(source)


if __name__ == "__main__":
    unittest.main()
