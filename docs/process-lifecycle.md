# Engine process lifecycle

## Scope of this milestone

The companion now has a separately tested process-supervision primitive. It is not yet exposed as a `CONNECT`/`DISCONNECT` command and does not start a tunnel from the extension. This separation is intentional: process ownership and cleanup must be proven before UI controls can claim to connect.

## Ownership model

- The Native Messaging host is the supervisor's parent session.
- At most one engine process may be owned by a companion instance.
- The engine receives a private, temporary configuration file (owner-only permissions where supported).
- The engine is started with a fixed adapter-provided argument vector, `shell=False`, closed file descriptors, and no inherited standard input/output/error.
- The process is not detached. On POSIX it receives its own process session so the supervisor can terminate the process group. On Windows it receives a new process group; current cleanup uses bounded process termination.
- The temporary configuration is removed after stop, startup failure, or process exit.
- EOF/host shutdown calls `close()`; a future Native Messaging command handler must wire this to the host's `finally` block.

## State semantics

`running` means only that the engine process survived the startup grace interval. It does **not** mean that a proxy listener is ready, a TUN interface is installed, routes are active, DNS is configured, or traffic is flowing. The UI must not map this state to “Connected”. A later readiness stage must probe an engine-specific health signal and verify the selected connection mode.

## Safety gates before exposing CONNECT

1. Add exact, tested `start_args` for pinned sing-box and mihomo versions.
2. Validate every config with the installed engine immediately before launch.
3. Reject or separately consent to TUN/system-route modes until per-OS privilege and rollback behavior is implemented. Never silently elevate.
4. Add a persistent Native Messaging port in the service worker and ensure the host shuts down the process on EOF, extension disable, browser exit, and host crash recovery.
5. Implement idempotent STOP, process-exit detection, stale-state recovery, and tests for termination escalation on Windows, macOS, and Linux.
6. Add engine-specific readiness checks. A successful process spawn is not connection success.
7. Keep credentials and full configs out of logs, extension storage, and IPC responses.

## Current status

The process manager is a tested foundation only. It is deliberately not called by `host.py`; no new command starts an engine, and the extension still reports tunnel control as unavailable.
