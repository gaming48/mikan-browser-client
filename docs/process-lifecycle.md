# Engine process lifecycle

## Implemented in this milestone

- The Native Messaging host now supports `CONNECT` and `DISCONNECT` commands in addition to status and validation.
- `CONNECT` accepts only a fixed engine allowlist, enforces the 2 MiB config limit, rejects TUN-mode configurations, validates the configuration with the installed engine, and then starts the foreground process under the session process manager.
- `DISCONNECT` is idempotent and asks the manager to terminate its owned process.
- The host reads multiple framed requests over one Native Messaging session. EOF invokes manager cleanup.
- The extension now keeps one `connectNative()` port and correlates requests by request ID. It does not create and immediately close a new host process for each command.
- Extension state calls a started process `engine_running`, never `connected`.

## Mode restrictions

This milestone deliberately rejects sing-box TUN inbounds and mihomo `tun:` sections. It does not install a system proxy, modify routes, change DNS, request elevation, or claim that traffic is flowing. Proxy listeners may be created by the engine, but no browser or OS proxy settings are automatically redirected to them yet.

## Lifecycle and failure semantics

A Native Messaging host owns its engine process for the lifetime of the port. Normal port closure produces EOF; the host's `finally` block calls `EngineProcessManager.close()`. Chrome documents that `connectNative()` keeps an MV3 service worker alive while connected and that the native host remains alive until the port is destroyed.

This does not yet prove cleanup after a forced host crash, OS shutdown, power loss, or process-tree termination failure. The manager retains its process handle/config if stop cannot be confirmed, but a cross-platform OS-level supervisor/Job Object and crash-recovery mechanism remain required before production release.

## What “running” means

`engine_running` means only that the engine process survived the startup grace interval. It does **not** mean that a proxy listener is ready, TUN is installed, routes or DNS are active, browser traffic is routed, or the remote server is reachable. The UI must not map this state to “Connected”.

## Remaining release gates

1. Engine version pinning and compatibility tests on Windows, macOS, and Linux.
2. Engine-specific readiness probes and a real traffic test before showing Connected.
3. Full proxy semantics and fail-closed behavior for Chrome routing, including proxy failure and unsupported protocols.
4. Cross-platform forced-termination handling, especially Windows Job Objects.
5. Tests for host EOF, abrupt host termination, engine crash, duplicate connect, stop timeout, and restart recovery.
6. Signed/notarized companion packages and real OS smoke tests.


## Chrome proxy ownership and rollback

- The extension records the previous Chrome proxy setting before applying its loopback endpoint.
- If the extension already owned a proxy setting, its exact previous value is restored. Otherwise the extension clears only its own override, returning control to the lower-priority browser setting.
- Cleanup checks both Chrome's current `levelOfControl` and the exact endpoint installed by this extension. It does not overwrite a setting after policy or another extension has taken control.
- Upgrade cleanup handles older state records without a rollback snapshot only when the current setting still exactly matches the endpoint recorded by that older extension version.
- These checks reduce accidental settings loss; real Chrome integration tests are still required across supported versions and policy configurations.
- Chrome's proxy API does not provide a complete system VPN. Unsupported traffic may bypass the browser proxy, and proxy failure behavior must be tested before describing the mode as fail-closed.
