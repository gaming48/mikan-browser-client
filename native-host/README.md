# Native Messaging host

## Current scope

This repository now contains a minimal Python Native Messaging host at `host.py` and an example host manifest. It supports only:

- `PING` → `PONG` with the host version.
- `GET_STATUS` → an explicit `unsupported` connection state until an engine adapter exists.

It deliberately does **not** implement `CONNECT`, `DISCONNECT`, subscription fetching, configuration parsing, process launching, privilege elevation, or system route changes. Unknown commands are rejected.

## Protocol framing

Chrome Native Messaging uses a 4-byte little-endian unsigned payload length followed by UTF-8 JSON. This host rejects empty or oversized frames (over 1 MiB), incomplete frames, invalid JSON, and unsupported protocol versions. Standard output is reserved exclusively for framed protocol responses; diagnostics must go to standard error and must never include secrets.

Requests use protocol version 1 and a request ID:

```json
{"version":1,"requestId":"unique-id","type":"PING"}
```

The supported request schema is in `../shared/native-protocol.json`.

## Local development

1. Use Python 3.10+.
2. Run the protocol tests from the repository root:

   ```sh
   python -m unittest discover -s tests -v
   ```

3. Copy `host-manifest.example.json` to a local manifest file (do not commit machine-specific paths).
4. Replace `path` with the absolute path to an executable launcher/wrapper that invokes `host.py` (or a packaged native executable), and replace the extension ID in `allowed_origins` with the actual installed extension ID.
5. Register the manifest using the Chrome Native Messaging host registration mechanism for your operating system.

The example manifest is intentionally not install-ready. A production installer must generate the correct absolute executable path and registry/plist/desktop registration for each supported OS. Never use a wildcard origin.

## Extension-side test

Open the extension Options page and choose **Test local companion**. A successful ping confirms only that Chrome launched the host and received a valid protocol response. It does not indicate that a network engine exists or that traffic is tunneled.

## Before production

- Choose supported operating systems and a supported engine.
- Package and sign the host; do not rely on a user's ambient Python installation.
- Generate and register a host manifest with the published extension ID.
- Add a documented engine adapter and capability negotiation.
- Define explicit user consent and safe rollback for any network configuration changes.
- Add integration tests on each supported OS.


## Engine discovery (read-only)

The host checks the system PATH for a fixed allowlist of executable names for sing-box and mihomo. It does not execute discovered binaries, inspect arbitrary user-supplied paths, or expose local executable paths to the extension. A discovered executable is not a verified version and does not imply that a tunnel is configured or running. CONNECT/DISCONNECT remain unsupported.
