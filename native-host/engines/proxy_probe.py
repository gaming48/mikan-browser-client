"""Conservative loopback proxy listener discovery and readiness probes."""
from __future__ import annotations

import json
import re
import socket
import time
from dataclasses import dataclass


@dataclass(frozen=True)
class ProxyEndpoint:
    host: str
    port: int
    scheme: str

    def as_dict(self):
        return {"host": self.host, "port": self.port, "scheme": self.scheme}


def _valid_port(value):
    return isinstance(value, int) and not isinstance(value, bool) and 1 <= value <= 65535


def _singbox_endpoint(config_text):
    try:
        config = json.loads(config_text)
    except (TypeError, json.JSONDecodeError):
        return None
    if not isinstance(config, dict) or not isinstance(config.get("inbounds"), list):
        return None
    for inbound in config["inbounds"]:
        if not isinstance(inbound, dict):
            continue
        kind = inbound.get("type")
        if kind not in ("mixed", "socks", "http"):
            continue
        if inbound.get("listen") != "127.0.0.1":
            continue
        if inbound.get("users") or inbound.get("tls"):
            continue
        port = inbound.get("listen_port")
        if _valid_port(port):
            return ProxyEndpoint("127.0.0.1", port, "http" if kind == "http" else "socks5")
    return None


def _mihomo_endpoint(config_text):
    # Read only unindented top-level scalar keys. Ambiguous or LAN-bound
    # profiles are intentionally rejected rather than guessed.
    if "\t" in config_text:
        return None
    values = {}
    for line in config_text.splitlines():
        if not line or line[0].isspace() or line.lstrip().startswith("#"):
            continue
        match = re.match(r"^([A-Za-z0-9_-]+)\s*:\s*(.*?)\s*(?:#.*)?$", line)
        if match:
            values[match.group(1)] = match.group(2).strip().strip('"').strip("'")
    if values.get("allow-lan", "").lower() != "false":
        return None
    if values.get("bind-address") != "127.0.0.1":
        return None
    if "authentication" in values and values.get("authentication") != "[]":
        return None
    for key, scheme in (("mixed-port", "socks5"), ("socks-port", "socks5"), ("port", "http")):
        raw = values.get(key)
        if raw and raw.isdecimal():
            port = int(raw)
            if _valid_port(port):
                return ProxyEndpoint("127.0.0.1", port, scheme)
    return None


def extract_proxy_endpoint(engine_name, config_text):
    if engine_name == "sing-box":
        return _singbox_endpoint(config_text)
    if engine_name == "mihomo":
        return _mihomo_endpoint(config_text)
    return None


def probe_proxy(endpoint: ProxyEndpoint, timeout=1.0):
    try:
        with socket.create_connection((endpoint.host, endpoint.port), timeout=timeout) as connection:
            connection.settimeout(timeout)
            if endpoint.scheme == "socks5":
                connection.sendall(b"\x05\x01\x00")
                reply = bytearray()
                while len(reply) < 2:
                    chunk = connection.recv(2 - len(reply))
                    if not chunk:
                        return False
                    reply.extend(chunk)
                return bytes(reply) == b"\x05\x00"
            if endpoint.scheme == "http":
                connection.sendall(
                    b"OPTIONS * HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
                )
                response = connection.recv(1024).split(b"\r\n", 1)[0]
                match = re.match(rb"^HTTP/1\.[01] ([0-9]{3})(?:\s|$)", response)
                return bool(match and 200 <= int(match.group(1)) < 500 and int(match.group(1)) != 407)
    except (OSError, TimeoutError):
        return False
    return False


def wait_for_proxy(endpoint, timeout=5.0, interval=0.1, probe=probe_proxy, clock=time.monotonic, sleep=time.sleep):
    deadline = clock() + timeout
    while True:
        if probe(endpoint):
            return True
        if clock() >= deadline:
            return False
        sleep(interval)
