#!/usr/bin/env python3
"""Mikan Native Messaging host with session-scoped engine supervision."""
import json
import re
import shutil
import struct
import sys

from engines.registry import ADAPTERS, detect_engines
from engines.process_manager import EngineProcessManager
from engines.proxy_probe import extract_proxy_endpoint, probe_proxy_egress, wait_for_proxy

PROTOCOL_VERSION = 1
MAX_MESSAGE_BYTES = 3 * 1024 * 1024
MAX_CONFIG_BYTES = 2 * 1024 * 1024
HOST_VERSION = "0.4.0"
ENGINE_BY_NAME = {adapter.name: adapter for adapter in ADAPTERS}
PROCESS_MANAGER = EngineProcessManager()


def read_message(stream):
    header = stream.read(4)
    if not header:
        return None
    if len(header) != 4:
        raise ValueError("incomplete message header")
    size = struct.unpack("<I", header)[0]
    if size == 0 or size > MAX_MESSAGE_BYTES:
        raise ValueError("invalid message size")
    payload = stream.read(size)
    if len(payload) != size:
        raise ValueError("incomplete message body")
    return json.loads(payload.decode("utf-8"))


def write_message(stream, message):
    payload = json.dumps(message, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
    if len(payload) > 1024 * 1024:
        raise ValueError("response too large")
    stream.write(struct.pack("<I", len(payload)))
    stream.write(payload)
    stream.flush()


def _base_response(request_id, kind):
    return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": kind}


def _is_tun_config(engine_name, config_text):
    if engine_name == "sing-box":
        try:
            config = json.loads(config_text)
        except (TypeError, json.JSONDecodeError):
            return True
        inbounds = config.get("inbounds", []) if isinstance(config, dict) else []
        if not isinstance(inbounds, list):
            return True
        return any(isinstance(item, dict) and item.get("type") == "tun" for item in inbounds)
    return bool(re.search(r"(?m)^\s*tun\s*:", config_text))


def _status_response(request_id, manager):
    state = manager.status()
    detected = detect_engines()
    available = next((item for item in detected if item.available), None)
    if state.status == "running":
        connection = {"status": "engine_running", "engine": state.engine, "message": "Engine process is running; network readiness and traffic routing are not verified."}
    elif state.status == "error":
        connection = {"status": "error", "engine": state.engine, "message": "Engine process exited or requires attention.", "code": state.code}
    else:
        connection = {"status": "stopped", "message": "No engine process is managed by this companion session."}
    return {
        **_base_response(request_id, "STATUS"),
        "hostVersion": HOST_VERSION,
        "engine": {"available": available is not None, "name": available.name if available else None, "versionVerified": False},
        "engines": [{"name": item.name, "available": item.available, "versionVerified": False} for item in detected],
        "connection": connection,
        "proxyEndpoint": getattr(manager, "proxy_endpoint", None)
    }


def handle_message(message, manager=None):
    manager = manager or PROCESS_MANAGER
    if not isinstance(message, dict):
        return {"version": PROTOCOL_VERSION, "type": "error", "error": "invalid_request"}
    command = message.get("type")
    allowed = {
        "PING": {"version", "requestId", "type"},
        "GET_STATUS": {"version", "requestId", "type"},
        "VALIDATE_CONFIG": {"version", "requestId", "type", "engine", "config"},
        "CONNECT": {"version", "requestId", "type", "engine", "config"},
        "DISCONNECT": {"version", "requestId", "type"},
        "VERIFY_EGRESS": {"version", "requestId", "type"},
    }
    if not isinstance(command, str) or command not in allowed or set(message) != allowed[command]:
        request_id = message.get("requestId") if isinstance(message.get("requestId"), str) else None
        return {**_base_response(request_id, "error"), "error": "invalid_request"}
    request_id = message.get("requestId")
    if not isinstance(request_id, str) or not (1 <= len(request_id) <= 64):
        return {"version": PROTOCOL_VERSION, "type": "error", "error": "invalid_request"}
    if message.get("version") != PROTOCOL_VERSION:
        return {**_base_response(request_id, "error"), "error": "unsupported_version"}
    if command == "PING":
        return {**_base_response(request_id, "PONG"), "hostVersion": HOST_VERSION}
    if command == "GET_STATUS":
        return _status_response(request_id, manager)
    if command == "DISCONNECT":
        state = manager.stop()
        return {**_base_response(request_id, "DISCONNECT_RESULT"), "ok": state.status == "stopped", "status": state.status, "code": state.code}
    if command == "VERIFY_EGRESS":
        state = manager.status()
        endpoint_data = getattr(manager, "proxy_endpoint", None)
        if state.status != "running" or not isinstance(endpoint_data, dict):
            return {**_base_response(request_id, "EGRESS_RESULT"), "ok": False, "verified": False, "code": "engine_not_running"}
        from engines.proxy_probe import ProxyEndpoint
        endpoint = ProxyEndpoint(endpoint_data.get("host"), endpoint_data.get("port"), endpoint_data.get("scheme"))
        verified = probe_proxy_egress(endpoint)
        return {**_base_response(request_id, "EGRESS_RESULT"), "ok": True, "verified": verified, "code": "egress_verified" if verified else "egress_failed"}

    engine_name, config_text = message.get("engine"), message.get("config")
    if engine_name not in ENGINE_BY_NAME or not isinstance(config_text, str):
        return {**_base_response(request_id, "error"), "error": "invalid_request"}
    try:
        config_size = len(config_text.encode("utf-8"))
    except UnicodeEncodeError:
        return {**_base_response(request_id, "error"), "error": "invalid_config_encoding"}
    if config_size > MAX_CONFIG_BYTES:
        return {**_base_response(request_id, "error"), "error": "config_too_large"}

    adapter = ENGINE_BY_NAME[engine_name]
    detection = adapter.detect(shutil.which)
    if not detection.executable:
        return {**_base_response(request_id, "CONNECT_RESULT" if command == "CONNECT" else "VALIDATION"), "ok": False, "code": "engine_unavailable"}
    if command == "VALIDATE_CONFIG":
        result = adapter.validate(detection.executable, config_text)
        return {**_base_response(request_id, "VALIDATION"), "ok": result.ok, "code": result.code}
    if _is_tun_config(engine_name, config_text):
        return {**_base_response(request_id, "CONNECT_RESULT"), "ok": False, "code": "tun_mode_not_supported"}
    endpoint = extract_proxy_endpoint(engine_name, config_text)
    if endpoint is None:
        return {**_base_response(request_id, "CONNECT_RESULT"), "ok": False, "code": "proxy_inbound_unsupported"}
    validation = adapter.validate(detection.executable, config_text)
    if not validation.ok:
        return {**_base_response(request_id, "CONNECT_RESULT"), "ok": False, "code": validation.code}
    state = manager.start(adapter, detection.executable, config_text)
    if state.status != "running":
        return {**_base_response(request_id, "CONNECT_RESULT"), "ok": False, "status": state.status, "engine": state.engine, "code": state.code}
    if not wait_for_proxy(endpoint):
        manager.stop()
        return {**_base_response(request_id, "CONNECT_RESULT"), "ok": False, "status": "stopped", "engine": engine_name, "code": "proxy_not_ready"}
    manager.proxy_endpoint = endpoint.as_dict()
    return {**_base_response(request_id, "CONNECT_RESULT"), "ok": True, "status": "proxy_ready", "engine": engine_name, "pid": state.pid, "proxyEndpoint": endpoint.as_dict()}


def main():
    source, sink = sys.stdin.buffer, sys.stdout.buffer
    try:
        while True:
            try:
                request = read_message(source)
                if request is None:
                    return 0
                write_message(sink, handle_message(request))
            except (ValueError, UnicodeDecodeError, json.JSONDecodeError):
                try:
                    write_message(sink, {"version": PROTOCOL_VERSION, "type": "error", "error": "invalid_message"})
                except Exception:
                    return 1
            except Exception:
                return 1
    finally:
        PROCESS_MANAGER.close()


if __name__ == "__main__":
    raise SystemExit(main())
