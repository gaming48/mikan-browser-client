import json
import struct
import sys
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native-host"))
import host
from engines.base import EngineAdapter


class FakeAdapter(EngineAdapter):
    name = "fake"
    executable_names = ()

    def validation_args(self, executable, config_path):
        return [executable, "check", config_path]


class NativeHostTests(unittest.TestCase):
    def test_ping(self):
        result = host.handle_message({"version": 1, "requestId": "test-1", "type": "PING"})
        self.assertEqual(result["type"], "PONG")
        self.assertEqual(result["requestId"], "test-1")

    def test_status_is_explicitly_unsupported_without_engine(self):
        result = host.handle_message({"version": 1, "requestId": "test-2", "type": "GET_STATUS"})
        self.assertEqual(result["connection"]["status"], "stopped")
        self.assertEqual([item["name"] for item in result["engines"]], ["sing-box", "mihomo"])
        self.assertTrue(all(item["versionVerified"] is False for item in result["engines"]))

    def test_unknown_command_rejected(self):
        result = host.handle_message({"version": 1, "requestId": "test-3", "type": "CONNECT"})
        self.assertEqual(result["error"], "invalid_request")

    def test_extra_fields_rejected(self):
        result = host.handle_message({"version": 1, "requestId": "test-extra", "type": "PING", "secret": "ignored"})
        self.assertEqual(result["error"], "invalid_request")

    def test_version_mismatch_rejected(self):
        result = host.handle_message({"version": 2, "requestId": "test-4", "type": "PING"})
        self.assertEqual(result["error"], "unsupported_version")

    def test_validation_rejects_unknown_engine(self):
        result = host.handle_message({"version": 1, "requestId": "test-v", "type": "VALIDATE_CONFIG", "engine": "arbitrary", "config": "{}"})
        self.assertEqual(result["error"], "invalid_request")

    def test_validation_rejects_oversized_config(self):
        result = host.handle_message({"version": 1, "requestId": "test-big", "type": "VALIDATE_CONFIG", "engine": "sing-box", "config": "x" * (host.MAX_CONFIG_BYTES + 1)})
        self.assertEqual(result["error"], "config_too_large")

    def test_validation_rejects_invalid_unicode_safely(self):
        result = host.handle_message({"version": 1, "requestId": "test-unicode", "type": "VALIDATE_CONFIG", "engine": "sing-box", "config": "\ud800"})
        self.assertEqual(result["type"], "error")
        self.assertEqual(result["error"], "invalid_config_encoding")

    def test_framing_round_trip(self):
        source = BytesIO()
        host.write_message(source, {"version": 1, "type": "PONG"})
        source.seek(0)
        self.assertEqual(host.read_message(source), {"version": 1, "type": "PONG"})

    def test_oversized_frame_rejected(self):
        source = BytesIO(struct.pack("<I", host.MAX_MESSAGE_BYTES + 1))
        with self.assertRaises(ValueError):
            host.read_message(source)

    def test_tun_configuration_is_rejected_before_launch(self):
        message = {"version": 1, "requestId": "tun-1", "type": "CONNECT", "engine": "sing-box",
                   "config": '{"inbounds":[{"type":"tun"}]}'}
        with patch.object(host.shutil, "which", return_value="/usr/bin/sing-box"):
            result = host.handle_message(message)
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "tun_mode_not_supported")

    def test_connect_validates_then_starts_managed_process(self):
        class FakeManager:
            def start(self, adapter, executable, config):
                self.started = (adapter.name, executable, config)
                from engines.process_manager import ProcessState
                return ProcessState("running", engine=adapter.name, pid=1234)
            def status(self):
                from engines.process_manager import ProcessState
                return ProcessState("stopped")
            def stop(self):
                from engines.process_manager import ProcessState
                return ProcessState("stopped")
        manager = FakeManager()
        message = {"version": 1, "requestId": "connect-1", "type": "CONNECT", "engine": "sing-box",
                   "config": '{"inbounds":[{"type":"socks","tag":"local","listen":"127.0.0.1","listen_port":1080}],"outbounds":[{"type":"direct"}]}'}
        adapter = host.ENGINE_BY_NAME["sing-box"]
        with (patch.object(host.shutil, "which", return_value="/usr/bin/sing-box"),
              patch.object(adapter, "validate", return_value=type("V", (), {"ok": True, "code": "valid"})()),
              patch.object(host, "wait_for_proxy", return_value=True)):
            result = host.handle_message(message, manager)
        self.assertTrue(result["ok"])
        self.assertEqual(result["type"], "CONNECT_RESULT")
        self.assertEqual(manager.started[0], "sing-box")
        self.assertEqual(result["status"], "proxy_ready")
        self.assertEqual(result["proxyEndpoint"]["port"], 1080)

    def test_connect_rejects_missing_local_proxy_inbound(self):
        message = {"version": 1, "requestId": "no-proxy", "type": "CONNECT", "engine": "sing-box",
                   "config": '{"inbounds":[],"outbounds":[{"type":"direct"}]}'}
        with patch.object(host.shutil, "which", return_value="/usr/bin/sing-box"):
            result = host.handle_message(message)
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "proxy_inbound_unsupported")

    def test_connect_requires_proxy_readiness(self):
        class FakeManager:
            proxy_endpoint = None
            def start(self, adapter, executable, config):
                from engines.process_manager import ProcessState
                return ProcessState("running", engine=adapter.name, pid=1234)
            def stop(self):
                self.stopped = True
                from engines.process_manager import ProcessState
                return ProcessState("stopped")
        manager = FakeManager()
        config = '{"inbounds":[{"type":"mixed","listen":"127.0.0.1","listen_port":1080}],"outbounds":[{"type":"direct"}]}'
        adapter = host.ENGINE_BY_NAME["sing-box"]
        with (patch.object(host.shutil, "which", return_value="/usr/bin/sing-box"),
              patch.object(adapter, "validate", return_value=type("V", (), {"ok": True, "code": "valid"})()),
              patch.object(host, "wait_for_proxy", return_value=False)):
            result = host.handle_message({"version": 1, "requestId": "probe-fail", "type": "CONNECT",
                                          "engine": "sing-box", "config": config}, manager)
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "proxy_not_ready")
        self.assertTrue(manager.stopped)

    def test_verify_egress_requires_running_engine(self):
        class FakeManager:
            proxy_endpoint = None
            def status(self):
                from engines.process_manager import ProcessState
                return ProcessState("stopped")
        result = host.handle_message({"version": 1, "requestId": "egress-stop", "type": "VERIFY_EGRESS"}, FakeManager())
        self.assertFalse(result["verified"])
        self.assertEqual(result["code"], "engine_not_running")

    def test_verify_egress_reports_boolean_without_remote_data(self):
        class FakeManager:
            proxy_endpoint = {"host": "127.0.0.1", "port": 1080, "scheme": "socks5"}
            def status(self):
                from engines.process_manager import ProcessState
                return ProcessState("running", engine="sing-box", pid=42)
        with patch.object(host, "probe_proxy_egress", return_value=True):
            result = host.handle_message({"version": 1, "requestId": "egress-ok", "type": "VERIFY_EGRESS"}, FakeManager())
        self.assertTrue(result["verified"])
        self.assertEqual(result["code"], "egress_verified")
        self.assertNotIn("body", result)

    def test_disconnect_is_idempotent(self):
        class FakeManager:
            def stop(self):
                from engines.process_manager import ProcessState
                return ProcessState("stopped")
        result = host.handle_message({"version": 1, "requestId": "stop-1", "type": "DISCONNECT"}, FakeManager())
        self.assertTrue(result["ok"])
        self.assertEqual(result["status"], "stopped")


if __name__ == "__main__":
    unittest.main()
