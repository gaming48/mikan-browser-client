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
- The host supports only fixed engine allowlists and fixed non-shell start/validation arguments. It rejects TUN configurations and only accepts explicit loopback proxy inbounds. It does not elevate privileges or change system routes, DNS, or OS proxy settings.
- Chrome proxy routing is applied only after the local SOCKS5/HTTP listener responds. The extension checks `levelOfControl`, records ownership, and clears its own regular-scope override on stop/session loss/startup. Browser policy or another extension can prevent application.
- The extension keeps a Native Messaging port open only for a managed engine session. Normal port closure reaches EOF and invokes host cleanup. Forced host crashes, OS shutdown, and cross-platform process-tree termination still require further hardening before production.

- Mikan app API synchronization is read-only. Do not send device identifiers, unbind requests, problem reports, or reachability reports without an explicit user-facing consent flow.
- Persist only allowlisted account status, plan name, traffic counters, expiry, and device count/limit. Do not retain device IDs, renewal URLs, balances, or arbitrary API response fields.


## Transient engine configuration handling

Credential-bearing engine configuration may be sent only through a direct Native Messaging request to the local companion. Do not persist the raw payload in `chrome.storage`, include it in diagnostics, echo it in protocol errors, or log subprocess output. The validation/start path uses a 2 MiB limit, a temporary file with restrictive permissions where supported, fixed non-shell command arguments, a bounded validation timeout, suppressed stdout/stderr, and temporary-file cleanup after confirmed stop or process exit. This does not yet constitute a complete sandbox: the local engine executable and host installation are trusted components and must be packaged and version-verified before production use.


- The explicit egress check contacts only the fixed host `connectivitycheck.gstatic.com:443` through the local proxy, performs normal TLS certificate/hostname verification, and checks for HTTP 204. It does not send subscription credentials or node configuration to the check host. It returns only a boolean and a bounded status code; response bodies and remote headers are not persisted.
