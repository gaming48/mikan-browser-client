# Security considerations

- Treat subscription URLs and imported profile payloads as credentials.
- Never log tokens, full subscription URLs, private keys, or raw authentication payloads.
- Validate and size-limit all imported data.
- Validate every native message against a versioned schema.
- Do not expose a localhost control API to arbitrary web origins.
- Prefer Chrome Native Messaging over an unauthenticated localhost HTTP endpoint.
- Request the minimum Chrome permissions needed for each feature.
- Store only data required for the feature; document retention and deletion behavior.
- Do not claim traffic protection until the local engine confirms tunnel state.

- Native Messaging host requests must use a versioned, strict allowlist; reject unknown commands and oversized frames.
- Reserve host standard output exclusively for protocol frames. Never log subscription payloads, tokens, private keys, or full URLs.
- The host manifest must restrict `allowed_origins` to the published extension ID; never use wildcard origins.
- The current host supports only health checks and an explicit unsupported status. Do not add process execution or network configuration commands without a reviewed threat model and explicit user consent.

- Mikan app API synchronization is read-only. Do not send device identifiers, unbind requests, problem reports, or reachability reports without an explicit user-facing consent flow.
- Persist only allowlisted account status, plan name, traffic counters, expiry, and device count/limit. Do not retain device IDs, renewal URLs, balances, or arbitrary API response fields.


## Transient engine configuration handling

Credential-bearing engine configuration may be sent only through a direct Native Messaging request to the local companion. Do not persist the raw payload in `chrome.storage`, include it in diagnostics, echo it in protocol errors, or log subprocess output. The current validation path uses a 2 MiB limit, a temporary file with restrictive permissions where supported, fixed non-shell command arguments, a 10-second process timeout, suppressed stdout/stderr, and unconditional temporary-file cleanup. This does not yet constitute a complete sandbox: the local engine executable and host installation are trusted components and must be packaged and version-verified before production use.
