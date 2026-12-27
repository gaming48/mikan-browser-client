# Local Engine Contract

Status: proposed interface; not an implementation or a claim of engine compatibility.

## Decision

The client targets two independently selectable local engines:

- **sing-box** through a dedicated adapter.
- **mihomo** through a dedicated adapter.

The Chrome extension talks only to the Native Messaging companion. It never talks directly to an engine controller, localhost HTTP port, or engine process.

## Component boundary

```text
Chrome UI
  -> extension service worker
    -> versioned Native Messaging protocol
      -> local companion
        -> EngineAdapter interface
          -> SingBoxAdapter | MihomoAdapter
            -> locally installed engine
```

The companion owns process lifecycle, configuration files, filesystem access, engine API credentials, and platform-specific privileges. The extension receives normalized, non-secret state only.

## EngineAdapter contract

Each adapter must expose the same conceptual operations:

| Operation | Purpose | Required behavior |
| --- | --- | --- |
| `detect()` | Identify availability and version | Read-only; no process launch |
| `capabilities()` | Report supported features | Explicit capability flags; no assumptions based on engine name |
| `validateConfig(input)` | Validate a candidate config | No activation or persistent write |
| `prepare(profile)` | Stage a validated configuration | Atomic write; preserve previous known-good config |
| `start()` | Start the selected engine | Idempotent or return a typed already-running result |
| `stop()` | Stop the selected engine | Bounded timeout and typed failure |
| `status()` | Return normalized runtime state | Must not expose secrets, raw config, or controller credentials |
| `diagnostics()` | Return safe diagnostic metadata | Redact tokens, URLs with credentials, keys, and private addresses where appropriate |

Adapters may implement additional engine-specific operations internally, but those must not leak into the shared extension protocol without a documented capability and version change.

## Normalized state

The companion should return a stable model independent of engine:

- `engineId`: `sing-box` or `mihomo`
- `availability`: `available`, `missing`, or `error`
- `runtimeState`: `stopped`, `starting`, `running`, `stopping`, or `error`
- `version`: detected engine version or null
- `capabilities`: explicit list/flags
- `activeProfileId`: local profile identifier or null
- `lastError`: sanitized, user-safe error code/message or null

Traffic counters and connection details are optional capabilities, not assumed baseline fields.

## Native Messaging requirements

- Keep protocol versioning and request IDs on every request/response.
- Validate message type, field allowlists, lengths, and value ranges on both sides.
- Reject unknown commands and unsupported protocol versions.
- Enforce message size limits and bounded execution time.
- Do not accept arbitrary executable paths, shell fragments, URLs, or raw engine commands from the extension.
- The extension must not be able to choose an arbitrary Native Messaging host.
- Return typed errors; never return stack traces or secrets to the extension.

## Engine-specific constraints

### sing-box

The adapter must use a pinned, tested compatibility range and a documented configuration schema. Configuration generation must be validated by the installed engine before activation. Do not assume CLI flags, service behavior, or config fields are stable across untested versions.

### mihomo

The adapter must use a pinned, tested compatibility range. If the controller API is used, bind it to loopback only, generate a high-entropy secret, keep that secret inside the companion, and never expose it to extension storage or UI. Do not expose the controller port to LAN interfaces.

## Security and lifecycle invariants

1. No engine process starts merely because the extension is installed or its popup opens.
2. Connect/disconnect actions require explicit user intent.
3. Only one selected engine is active for a given client instance unless a future, separately reviewed multi-engine mode is designed.
4. Configuration updates are staged, validated, and atomically activated; retain rollback to the last known-good config.
5. Never log subscription credentials, proxy passwords, private keys, controller secrets, or full credential-bearing URLs.
6. Stop and cleanup operations must be bounded and recoverable after companion restart.
7. The companion must not silently elevate privileges. Any privileged installation/service step needs a platform-specific, explicit installer flow.
8. The UI displays unavailable/unsupported states honestly; it must not imply a tunnel is active based only on a successful IPC ping.

## Decisions required before implementing real CONNECT/DISCONNECT

- Supported operating systems and CPU architectures.
- Engine versions and distribution/update strategy.
- User-level process versus privileged service model.
- Installation path and ownership of engine binaries.
- Platform-specific tunnel/TUN permissions and consent flow.
- Configuration ownership, backup, rollback, and profile import semantics.
- Whether Mikan subscription import is in scope and its exact authentication/data contract.
- Diagnostics and log-retention policy.

Until these decisions are confirmed and tested, the implementation remains a protocol and architecture skeleton. No real tunnel operation is claimed.


## Current implementation boundary

The first implementation milestone is deliberately read-only: the companion checks PATH for fixed executable names for sing-box and mihomo. It does not execute either binary to obtain a version, accept arbitrary executable paths, read engine configuration, or control a tunnel. Detection is not version verification. Before adding process launch or controller API access, define supported OS/version combinations, trusted install locations, privilege boundaries, configuration ownership, and secret handling.


## Preliminary subscription protocol screening

The extension now classifies parsed subscription entries against a conservative protocol allowlist for sing-box and mihomo. The result is stored as non-secret metadata and shown in the subscription profile UI:

- `candidate`: every parsed entry uses a protocol in both preliminary allowlists.
- `partial`: at least one entry is recognized by an allowlist, but one or more protocols are not.
- `unsupported`: the format is unknown, the list is empty, or no protocol is recognized.

This is deliberately **not** a configuration compiler or a validation result from either engine. The parser currently retains only display-safe server summaries and drops credentials and transport/security parameters. Therefore the screening cannot produce runnable engine configuration, prove that a node is usable, or verify engine-version compatibility. No raw subscription payload or credentials are persisted by this screening step.

Before generating runnable configurations, the next implementation must add a transient, size-bounded configuration handoff to the companion, explicit schema/format adapters, and validation using a pinned installed engine version. The companion must keep credential-bearing material out of logs and responses, stage files atomically, and preserve rollback. Until then, the UI labels this result as preliminary protocol screening only.


## Native config validation handoff

The Native Messaging protocol now accepts `VALIDATE_CONFIG` for exactly two allowlisted engines: `sing-box` and `mihomo`. The request carries the raw configuration only in the transient message body. The extension-side request validates the engine name and enforces a 2 MiB UTF-8 limit before sending.

The companion repeats the size and engine allowlist checks, writes the configuration to a uniquely named temporary file with owner-only permissions where supported, invokes a fixed argument vector (never a shell), suppresses stdout/stderr, applies a 10-second timeout, and removes the temporary file in a `finally` block. Responses contain only a boolean and a bounded status code; diagnostics and configuration contents are never returned.

Commands are fixed:
- sing-box: `sing-box check -c <temporary-file>`
- mihomo: `mihomo -t -f <temporary-file>`

This is a validation primitive, not a CONNECT operation. It does not install engines, fetch subscriptions, transform formats, persist configs, or start a tunnel. A format-specific adapter must produce the exact target engine configuration before calling this command. Version pinning and actual supported-version verification remain future work.


## Transient Mikan format fetch and engine validation

The extension now has an explicit per-subscription validation action for each engine. It requests the subscription with the documented `format=singbox` or `format=mihomo` URL parameter, retaining the subscription URL's existing query parameters. The mihomo path requires a YAML response content type; the sing-box path requires JSON with an `outbounds` array before invoking the local validator.

The response is read with a 2 MiB bound and a 15-second timeout. The raw configuration exists only in the options page's memory and in the transient extension-to-companion Native Messaging request. It is not written to extension storage, included in UI text, or returned by the companion. The companion validates with the installed engine's fixed check command and returns only a status code.

This request is read-only at the panel level and does not send an `X-Hwid`, bind a device, start a process other than the validator, stage a persistent config, or establish a tunnel. A successful result means only that the installed engine's current check command accepted that configuration; engine version compatibility is not yet pinned or verified. An administrator response rule may override the requested format; the client rejects an unexpected format rather than silently treating it as the requested one.


## Browser proxy readiness gate

For browser-only routing, the companion must find an explicit loopback proxy inbound before starting the process. sing-box accepts mixed/socks/http inbounds bound to 127.0.0.1; mihomo accepts explicit loopback-only allow-lan:false configurations with mixed-port, socks-port, or port. Authenticated, TLS-wrapped, ambiguous, and LAN-bound inbounds are rejected by the initial adapter.

After process start, the companion performs a local SOCKS5 method negotiation or HTTP parser probe. Only then does the extension apply Chrome's regular-profile fixed proxy setting. This verifies the local listener and browser setting, not remote egress. OS proxy settings, DNS, routes, and TUN remain untouched.
