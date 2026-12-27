# Native Messaging host

## Current scope

This repository now contains a minimal Python Native Messaging host at `host.py` and an example host manifest. It supports:

- `PING` → `PONG` with the host version.
- `GET_STATUS` → read-only engine discovery and the process state owned by the current Native Messaging session.
- `VALIDATE_CONFIG` → transient validation using an installed sing-box or mihomo executable.
- `CONNECT` → validates and starts one foreground engine process in the current Native Messaging session.
- `DISCONNECT` → stops the managed process and confirms the stop result.
- Before `CONNECT` succeeds, the host requires an explicit loopback proxy inbound and probes its SOCKS5/HTTP listener. TUN and ambiguous/LAN-bound configurations are rejected.

It does **not** fetch subscriptions itself, persist raw engine configurations, elevate privileges, install a system proxy, or change system routes. TUN-mode configurations are rejected. A `proxy_ready` result confirms only a local proxy listener response. The extension then routes Chrome browser traffic to that listener; remote-server reachability and end-to-end traffic are not yet verified. Unknown commands are rejected.

## Protocol framing

Chrome Native Messaging uses a 4-byte little-endian unsigned payload length followed by UTF-8 JSON. This host rejects empty or oversized frames (over 3 MiB), incomplete frames, invalid JSON, and unsupported protocol versions. Standard output is reserved exclusively for framed protocol responses; diagnostics must go to standard error and must never include secrets.

Requests use protocol version 1 and a request ID:

```json
{"version":1,"requestId":"unique-id","type":"PING"}
```

The supported request schema is in `../shared/native-protocol.json`. Raw engine config is limited to 2 MiB and is never logged or returned.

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

The host checks the system PATH for a fixed allowlist of executable names for sing-box and mihomo. It does not inspect arbitrary user-supplied paths or expose local executable paths to the extension. A discovered executable is not a verified version.


## Install a packaged companion (development build)

The `Native companion packages` workflow builds separate host and installer executables for Windows x64, macOS (the architecture provided by the selected GitHub runner), and Linux x64. Workflow artifacts are development builds; macOS binaries are not signed or notarized, and the project does not yet publish a production release.

1. Download the artifact matching your operating system and extract it to a temporary directory.
2. Keep the two executables together: `mikan-native-host` (or `.exe`) and `mikan-native-host-installer` (or `.exe`).
3. Find the ID of the installed Mikan extension in `chrome://extensions`. It must be the exact 32-character ID; unpacked extensions may receive a different ID on another machine/profile.
4. Run the installer from a terminal:

   Linux/macOS:
   ```sh
   ./mikan-native-host-installer install --extension-id YOUR_32_CHARACTER_EXTENSION_ID
   ```

   Windows PowerShell:
   ```powershell
   .\mikan-native-host-installer.exe install --extension-id YOUR_32_CHARACTER_EXTENSION_ID
   ```

5. Restart Chrome, open the extension Options page, and select **Test local companion**.

The installer copies the host into a stable per-user application-data directory, writes a Native Messaging manifest containing only the supplied extension origin, and registers it for the current user (Windows: HKCU; macOS/Linux: the Chrome per-user manifest directory). No administrator privileges are requested. Uninstall with `mikan-native-host-installer uninstall`; this removes the registration, manifest, and installed host binary.

Do not use a package from an untrusted source. These artifacts are not code-signed, notarized, or auto-updated. The extension's native host ID must match the extension ID exactly. This installer does not install sing-box or mihomo. The current session-scoped process commands are a development milestone and are not a production VPN connection.


## Remote egress verification

While a managed engine session is active, the extension offers **Verify remote route**. The companion opens a connection through the selected loopback proxy to `connectivitycheck.gstatic.com:443`, validates the TLS certificate and hostname, and requests `/generate_204`. Only the HTTP 204 status is evaluated; response bodies, subscription URLs, node addresses, and configuration data are not returned or logged.

A successful check proves that this one fixed HTTPS destination was reachable through the local proxy at the time of the check. It does not identify which upstream outbound the engine selected, and does not prove that every destination, browser protocol, or Chrome request uses the proxy. The check requires outbound access to the fixed connectivity-check host and can fail if that host is blocked.
