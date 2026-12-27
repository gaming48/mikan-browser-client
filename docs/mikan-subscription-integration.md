# Mikan subscription integration

This document records the upstream contract found in the Mikan source documentation. It is a design reference, not an implementation of subscription fetching.

Upstream references:
- [Subscription specification](https://github.com/Miroshka000/mikan/blob/main/site/src/content/docs/en/subscriptions/spec.mdx)
- [Mikan apps and their API](https://github.com/Miroshka000/mikan/blob/main/site/src/content/docs/en/subscriptions/mikan-apps.mdx)

## Subscription profile request

A subscription is fetched from the user's subscription URL with HTTP `GET`. The response format can be selected with the `format` query parameter:

- `format=clash` (also `mihomo` or `yaml`): Clash YAML profile.
- `format=singbox`: whole sing-box JSON configuration.
- `format=xray`: Xray JSON configuration array.
- `format=uri`: protocol links.

The format must match the engine installed by the native companion. Do not assume the browser extension itself can consume or execute these configurations.

Useful response headers include `Subscription-Userinfo`, `Profile-Title`, `Profile-Update-Interval`, `Support-Url`, and `X-Mikan-Conn`. Responses carry `Cache-Control: no-store`; subscription content must not be cached by an intermediary or written to application logs.

## Mikan app API

The API is rooted at the subscription URL:

```text
<subscription-url>/app/<name>
```

The documented endpoints include:

| Method | Path | Purpose |
|---|---|---|
| GET | `/app/state` | Subscription state, traffic, plan, devices, renewal information |
| GET | `/app/changes` | Long-poll/check whether connection servers changed |
| POST | `/app/devices/<id>/unbind` | Unbind a device |
| POST | `/app/report` | Send a problem report |
| POST | `/app/reach` | Report reachable servers |

The app API requires a valid `X-Mikan-App` header, for example `mikan/1.0.0`, and also uses the documented app/device headers. Without the required header, an unsupported endpoint or an older panel may return `404`.

For the change loop, the app first fetches the subscription and retains `X-Mikan-Conn`, then calls `GET /app/changes?since=<version>&wait=20`. When `changed` is true, it fetches the subscription again. A client must retain the version as a string.

## Implementation constraints

1. Never place a real subscription URL, token, UUID, password, or server key in source control, test fixtures, screenshots, telemetry, or logs.
2. Do not send subscription URLs or response bodies to the extension's service worker console.
3. Treat subscription URLs as credentials. Store them only after the user explicitly imports them; provide a clear remove action.
4. Parse responses defensively. Enforce response-size limits, timeouts, supported content types, and strict URL schemes.
5. Keep subscription refresh and parsing behind a dedicated adapter. The UI should receive normalized, non-secret metadata only.
6. Do not implement device unbinding or problem-report submission until the user-facing consent and authorization flows are designed.
7. Confirm the native engine, supported platforms, and exact core version before selecting a default response format or advertising connect/disconnect functionality.

## Subscription import implementation

The options page can import an HTTPS subscription URL after a user-initiated optional host permission grant for that origin. The request uses `cache: no-store`, omits credentials and referrer, rejects redirects, and has a 15-second timeout and 2 MiB response-body limit. HTML responses are rejected. The response body is read only to validate that a non-empty bounded response exists, then discarded; configuration parsing is not implemented here.

The extension stores the subscription URL and a small set of response metadata in `chrome.storage.local`. Chrome local extension storage is not encrypted by this extension. The UI explicitly warns that the URL is a credential and offers removal. No URL, response body, or credential is logged or sent to a Mikan server by the extension itself.

The import records `Profile-Title`, `Profile-Update-Interval`, `Support-Url`, and parsed numeric `Subscription-Userinfo` fields when present. It also parses bounded configuration payloads into a minimal server summary for sing-box JSON, Xray JSON arrays, Clash/Mihomo YAML proxy lists, and VLESS, VMess, Trojan, and Shadowsocks URI lines. The normalized summary contains only display name, protocol, hostname, and port; credentials, UUIDs, passwords, transport settings, and other configuration secrets are not retained in the summary. The raw payload is discarded after parsing. The YAML reader intentionally supports the common flat `proxies` list only; it is not a general-purpose YAML implementation. Unsupported or structurally different payloads fail closed. Mikan app API polling, automatic refresh, and tunnel control are not implemented.

## Current implementation status

Local profile metadata and the initial HTTPS subscription import flow are implemented. Configuration parsing, Mikan app API polling, automatic refresh, and tunnel control remain out of scope for this stage.
