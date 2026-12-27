import json
import socket
import sys
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native-host"))
from engines.proxy_probe import extract_proxy_endpoint, probe_proxy


class ProxyProbeTests(unittest.TestCase):
    def test_singbox_mixed_loopback_inbound(self):
        config = json.dumps({"inbounds": [{"type": "mixed", "listen": "127.0.0.1", "listen_port": 1080}]})
        endpoint = extract_proxy_endpoint("sing-box", config)
        self.assertEqual(endpoint.as_dict(), {"host": "127.0.0.1", "port": 1080, "scheme": "socks5"})

    def test_singbox_rejects_lan_and_authenticated_inbounds(self):
        config = json.dumps({"inbounds": [
            {"type": "socks", "listen": "0.0.0.0", "listen_port": 1080},
            {"type": "http", "listen": "127.0.0.1", "listen_port": 8080, "users": [{"username": "u"}]}
        ]})
        self.assertIsNone(extract_proxy_endpoint("sing-box", config))

    def test_mihomo_requires_loopback_only(self):
        config = "allow-lan: false\nbind-address: 127.0.0.1\nmixed-port: 7890\n"
        endpoint = extract_proxy_endpoint("mihomo", config)
        self.assertEqual(endpoint.as_dict(), {"host": "127.0.0.1", "port": 7890, "scheme": "socks5"})
        self.assertIsNone(extract_proxy_endpoint("mihomo", "allow-lan: true\nbind-address: 127.0.0.1\nmixed-port: 7890\n"))

    def test_mihomo_rejects_ambiguous_bind_and_auth(self):
        self.assertIsNone(extract_proxy_endpoint("mihomo", "allow-lan: false\nmixed-port: 7890\n"))
        self.assertIsNone(extract_proxy_endpoint("mihomo", "allow-lan: false\nbind-address: 127.0.0.1\nmixed-port: 7890\nauthentication:\n  - user:pass\n"))

    def test_mihomo_rejects_duplicate_security_keys(self):
        config = "allow-lan: false\nallow-lan: true\nbind-address: 127.0.0.1\nmixed-port: 7890\n"
        self.assertIsNone(extract_proxy_endpoint("mihomo", config))

    def test_mihomo_requires_boolean_false_and_integer_port(self):
        self.assertIsNone(extract_proxy_endpoint("mihomo", "allow-lan: \"false\"\nbind-address: 127.0.0.1\nmixed-port: 7890\n"))
        self.assertIsNone(extract_proxy_endpoint("mihomo", "allow-lan: false\nbind-address: 127.0.0.1\nmixed-port: 7890.5\n"))

    def test_egress_probe_uses_fixed_public_check_target(self):
        from engines import proxy_probe
        self.assertEqual(proxy_probe.EGRESS_CHECK_HOST, "connectivitycheck.gstatic.com")
        self.assertEqual(proxy_probe.EGRESS_CHECK_PATH, "/generate_204")
        self.assertEqual(
            proxy_probe.EGRESS_CHECK_TARGETS,
            (
                ("connectivitycheck.gstatic.com", "/generate_204", 204),
                ("www.cloudflare.com", "/cdn-cgi/trace", 200),
                ("www.msftconnecttest.com", "/connecttest.txt", 200),
            ),
        )

    def test_socks5_probe_handshake(self):
        listener = socket.socket()
        listener.bind(("127.0.0.1", 0))
        listener.listen(1)
        port = listener.getsockname()[1]
        def serve():
            conn, _ = listener.accept()
            with conn:
                self.assertEqual(conn.recv(3), b"\x05\x01\x00")
                conn.sendall(b"\x05\x00")
            listener.close()
        thread = threading.Thread(target=serve)
        thread.start()
        from engines.proxy_probe import ProxyEndpoint
        self.assertTrue(probe_proxy(ProxyEndpoint("127.0.0.1", port, "socks5")))
        thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
