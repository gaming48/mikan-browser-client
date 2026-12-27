#!/usr/bin/env python3
"""Mikan Native Messaging host with bounded, secret-safe config validation."""
import json
import struct
import sys
import shutil

from engines.registry import ADAPTERS, detect_engines

PROTOCOL_VERSION = 1
MAX_MESSAGE_BYTES = 3 * 1024 * 1024
MAX_CONFIG_BYTES = 2 * 1024 * 1024
HOST_VERSION = "0.2.0"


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
    if len(payload) > MAX_MESSAGE_BYTES:
        raise ValueError("response too large")
    stream.write(struct.pack("<I", len(payload)))
    stream.write(payload)
    stream.flush()


def handle_message(message):
    if not isinstance(message, dict):
        return {"version": PROTOCOL_VERSION, "type": "error", "error": "invalid_request"}
    if set(message.keys()) not in (
        {"version", "requestId", "type"},
        {"version", "requestId", "type", "engine", "config"},
    ):
        return {"version": PROTOCOL_VERSION, "type": "error", "error": "invalid_request"}
    request_id = message.get("requestId")
    if not isinstance(request_id, str) or not (1 <= len(request_id) <= 64):
        return {"version": PROTOCOL_VERSION, "type": "error", "error": "invalid_request"}
    if not isinstance(message.get("type"), str):
        return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "error", "error": "invalid_request"}
    if message.get("version") != PROTOCOL_VERSION:
        return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "error", "error": "unsupported_version"}
    command = message["type"]
    if command == "PING":
        if len(message) != 3:
            return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "error", "error": "invalid_request"}
        return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "PONG", "hostVersion": HOST_VERSION}
    if command == "GET_STATUS":
        if len(message) != 3:
            return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "error", "error": "invalid_request"}
        detected = detect_engines()
        available = next((item for item in detected if item.available), None)
        return {
            "version": PROTOCOL_VERSION, "requestId": request_id, "type": "STATUS", "hostVersion": HOST_VERSION,
            "engine": {"available": available is not None, "name": available.name if available else None, "versionVerified": False},
            "engines": [{"name": item.name, "available": item.available, "versionVerified": False} for item in detected],
            "connection": {"status": "unsupported", "message": "Engine discovery is read-only; tunnel control is not implemented."}
        }
    if command == "VALIDATE_CONFIG":
        if set(message) != {"version", "requestId", "type", "engine", "config"}:
            return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "error", "error": "invalid_request"}
        engine_name, config_text = message.get("engine"), message.get("config")
        if engine_name not in ("sing-box", "mihomo") or not isinstance(config_text, str):
            return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "error", "error": "invalid_request"}
        try:
            config_size = len(config_text.encode("utf-8"))
        except UnicodeEncodeError:
            return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "VALIDATION", "ok": False, "code": "invalid_config_encoding"}
        if config_size > MAX_CONFIG_BYTES:
            return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "error", "error": "config_too_large"}
        adapter = next(item for item in ADAPTERS if item.name == engine_name)
        detection = adapter.detect(shutil.which)
        if not detection.executable:
            return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "VALIDATION", "ok": False, "code": "engine_unavailable"}
        result = adapter.validate(detection.executable, config_text)
        return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "VALIDATION", "ok": result.ok, "code": result.code}
    return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "error", "error": "unsupported_command"}


def main():
    source, sink = sys.stdin.buffer, sys.stdout.buffer
    while True:
        try:
            request = read_message(source)
            if request is None:
                return 0
            response = handle_message(request)
            write_message(sink, response)
        except (ValueError, UnicodeDecodeError, json.JSONDecodeError):
            try:
                write_message(sink, {"version": PROTOCOL_VERSION, "type": "error", "error": "invalid_message"})
            except Exception:
                return 1
        except Exception:
            return 1


if __name__ == "__main__":
    raise SystemExit(main())
