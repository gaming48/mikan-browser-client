# Chrome browser proxy routing

## Scope

The current connection flow is browser-only. After the native companion validates and starts an engine, it discovers one explicit loopback proxy listener and performs a protocol-level readiness probe. Only after that succeeds does the extension set Chrome's regular-profile proxy setting to 127.0.0.1:<port>.

No operating-system proxy, DNS, route table, TUN interface, or other application traffic is changed. Chrome's proxy setting affects browser traffic and is cleared on disconnect, unexpected Native Messaging session loss, or browser startup cleanup.

## Accepted configurations

- sing-box: explicit mixed, socks, or http inbound bound to 127.0.0.1; authentication and inbound TLS are not supported in this initial routing path.
- mihomo: explicit top-level allow-lan: false, bind-address: 127.0.0.1, and one of mixed-port, socks-port, or port; authentication is rejected.
- Other, ambiguous, non-loopback, or TUN configurations are rejected for browser routing.

The companion probes SOCKS5 method negotiation or an HTTP parser response on the selected loopback port. This proves that a local proxy listener is responsive; it does not prove that the remote proxy node is reachable or that arbitrary traffic can traverse it.

## Proxy ownership and rollback

Before changing Chrome settings, the extension checks levelOfControl. If policy or another extension controls the setting, connection setup is refused. The extension records that it owns the override and clears only its own regular-scope override on stop or session loss, allowing Chrome's lower-priority setting to resume.

Incognito-specific proxy settings are not separately configured. Enterprise policy may override the extension's setting. If applying the proxy setting fails, the extension stops the engine rather than leaving an unmanaged process running.

## Status semantics

browser_proxy_active means the local engine process is alive, a loopback proxy listener answered its protocol probe, and Chrome accepted the browser proxy setting. It does not mean end-to-end remote connectivity has been verified. The UI must not display the stronger Connected state until a separate egress/traffic verification succeeds.
