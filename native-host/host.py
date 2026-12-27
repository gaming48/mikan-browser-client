#!/usr/bin/env python3
"""Minimal Mikan Native Messaging host. No tunnel control is implemented."""
import json
import struct
import sys

from engines.registry import detect_engines

PROTOCOL_VERSION = 1
MAX_MESSAGE_BYTES = 1024 * 1024
HOST_VERSION = "0.1.0"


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
    if set(message.keys()) != {"version", "requestId", "type"}:
        return {"version": PROTOCOL_VERSION, "type": "error", "error": "invalid_request"}
    request_id = message.get("requestId")
    if not isinstance(request_id, str) or not (1 <= len(request_id) <= 64):
        return {"version": PROTOCOL_VERSION, "type": "error", "error": "invalid_request"}
    if not isinstance(message.get("type"), str):
        return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "error", "error": "invalid_request"}
    if message.get("version") != PROTOCOL_VERSION:
        return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "error", "error": "unsupported_version"}
    command = message.get("type")
    if command == "PING":
        return {"version": PROTOCOL_VERSION, "requestId": request_id, "type": "PONG", "hostVersion": HOST_VERSION}
    if command == "GET_STATUS":
        detected = detect_engines()
        available = next((item for item in detected if item.available), None)
        return {
            "version": PROTOCOL_VERSION,
            "requestId": request_id,
            "type": "STATUS",
            "hostVersion": HOST_VERSION,
            "engine": {
                "available": available is not None,
                "name": available.name if available else None,
                "versionVerified": False,
            },
            "engines": [
                {"name": item.name, "available": item.available, "versionVerified": False}
                for item in detected
            ],
            "connection": {
                "status": "unsupported",
                "message": "Engine discovery is read-only; tunnel control is not implemented."
            }
        }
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
            # Keep stdout reserved for framed protocol responses; never echo input.
            try:
                write_message(sink, {"version": PROTOCOL_VERSION, "type": "error", "error": "invalid_message"})
            except Exception:
                return 1
        except Exception:
            return 1


if __name__ == "__main__":
    raise SystemExit(main())
