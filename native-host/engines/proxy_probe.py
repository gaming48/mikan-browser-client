"""Conservative loopback proxy listener discovery and readiness probes."""
from __future__ import annotations

import json
import re
import socket
import ssl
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
    # Parse YAML structurally. Duplicate keys are rejected so a later value
    # cannot silently override the value inspected by this security gate.
    try:
        import yaml
    except ImportError:
        return None

    class UniqueKeyLoader(yaml.SafeLoader):
        pass

    def construct_mapping(loader, node, deep=False):
        mapping = {}
        for key_node, value_node in node.value:
            key = loader.construct_object(key_node, deep=deep)
            try:
                duplicate = key in mapping
            except TypeError:
                raise yaml.constructor.ConstructorError(
                    "while constructing a mapping", node.start_mark,
                    "unhashable mapping key is not allowed",
                    key_node.start_mark,
                )
            if key_node.tag == "tag:yaml.org,2002:merge":
                raise yaml.constructor.ConstructorError(
                    "while constructing a mapping", node.start_mark,
                    "YAML merge keys are not allowed in proxy settings",
                    key_node.start_mark,
                )
            if duplicate:
                raise yaml.constructor.ConstructorError(
                    "while constructing a mapping", node.start_mark,
                    "duplicate key is not allowed: %r" % (key,),
                    key_node.start_mark,
                )
            mapping[key] = loader.construct_object(value_node, deep=deep)
        return mapping

    UniqueKeyLoader.add_constructor(
        yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, construct_mapping
    )
    try:
        values = yaml.load(config_text, Loader=UniqueKeyLoader)
    except (yaml.YAMLError, ValueError, TypeError):
        return None
    if not isinstance(values, dict):
        return None
    if values.get("allow-lan") is not False:
        return None
    if values.get("bind-address") != "127.0.0.1":
        return None
    authentication = values.get("authentication", [])
    if authentication not in (None, []):
        return None
    for key, scheme in (("mixed-port", "socks5"), ("socks-port", "socks5"), ("port", "http")):
        port = values.get(key)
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


EGRESS_CHECK_HOST = "connectivitycheck.gstatic.com"
EGRESS_CHECK_PATH = "/generate_204"


def _read_headers(connection, limit=8192):
    data = bytearray()
    while b"\\r\\n\\r\\n" not in data and len(data) < limit:
        chunk = connection.recv(min(1024, limit - len(data)))
        if not chunk:
            break
        data.extend(chunk)
    if b"\\r\\n\\r\\n" not in data:
        return None
    return bytes(data).split(b"\\r\\n\\r\\n", 1)[0]


def _open_proxy_tunnel(endpoint, timeout):
    connection = socket.create_connection((endpoint.host, endpoint.port), timeout=timeout)
    connection.settimeout(timeout)
    try:
        if endpoint.scheme == "socks5":
            connection.sendall(b"\\x05\\x01\\x00")
            if connection.recv(2) != b"\\x05\\x00":
                raise OSError("SOCKS5 authentication method unavailable")
            host = EGRESS_CHECK_HOST.encode("ascii")
            connection.sendall(b"\\x05\\x01\\x00\\x03" + bytes([len(host)]) + host + (443).to_bytes(2, "big"))
            reply = connection.recv(4)
            if len(reply) != 4 or reply[:2] != b"\\x05\\x00":
                raise OSError("SOCKS5 CONNECT failed")
            address_type = reply[3]
            address_length = {1: 4, 4: 16}.get(address_type)
            if address_type == 3:
                size = connection.recv(1)
                if len(size) != 1:
                    raise OSError("Incomplete SOCKS5 address")
                address_length = size[0]
            if address_length is None:
                raise OSError("Invalid SOCKS5 address type")
            remaining = address_length + 2
            while remaining:
                chunk = connection.recv(remaining)
                if not chunk:
                    raise OSError("Incomplete SOCKS5 reply")
                remaining -= len(chunk)
        elif endpoint.scheme == "http":
            request = (
                "CONNECT " + EGRESS_CHECK_HOST + ":443 HTTP/1.1\\r\\n"
                "Host: " + EGRESS_CHECK_HOST + ":443\\r\\n"
                "Proxy-Connection: keep-alive\\r\\n\\r\\n"
            ).encode("ascii")
            connection.sendall(request)
            headers = _read_headers(connection)
            if not headers or not re.match(rb"^HTTP/1\\.[01] 200(?:\\s|$)", headers.split(b"\\r\\n", 1)[0]):
                raise OSError("HTTP CONNECT failed")
        else:
            raise OSError("Unsupported proxy scheme")
        return connection
    except Exception:
        connection.close()
        raise


def probe_proxy_egress(endpoint: ProxyEndpoint, timeout=5.0):
    """Verify TLS and a fixed 204 response through the local proxy; emit no remote data."""
    connection = None
    secure = None
    try:
        connection = _open_proxy_tunnel(endpoint, timeout)
        context = ssl.create_default_context()
        secure = context.wrap_socket(connection, server_hostname=EGRESS_CHECK_HOST)
        connection = None
        secure.settimeout(timeout)
        request = (
            "GET " + EGRESS_CHECK_PATH + " HTTP/1.1\\r\\n"
            "Host: " + EGRESS_CHECK_HOST + "\\r\\n"
            "Connection: close\\r\\n\\r\\n"
        ).encode("ascii")
        secure.sendall(request)
        headers = _read_headers(secure)
        if not headers:
            return False
        status = headers.split(b"\\r\\n", 1)[0]
        return bool(re.match(rb"^HTTP/1\\.[01] 204(?:\\s|$)", status))
    except (OSError, ssl.SSLError, TimeoutError, ValueError):
        return False
    finally:
        if secure is not None:
            secure.close()
        if connection is not None:
            connection.close()
