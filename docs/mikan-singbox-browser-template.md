# Mikan sing-box browser template

This is the supported server-side way to provide a browser-proxy profile to Mikan Browser Client. The browser client does **not** rewrite a TUN configuration: removing a TUN inbound locally can silently change DNS, route matching, and leak-prevention behavior.

## Why the current profile is rejected

The current subscription response contains a sing-box `tun` inbound. The Native Companion deliberately rejects it with `tun_mode_not_supported`. A Chrome extension can configure Chrome's proxy for supported browser traffic, but it cannot provide a system TUN interface. The correct fix is to have Mikan generate a profile with a loopback proxy inbound.

## Panel-side configuration

An administrator of the Mikan panel can create or select a **sing-box own-config subscription template** under Settings → Subscription → Templates. Use the panel's sing-box example as the starting point, but choose a local proxy inbound instead of TUN.

The essential inbound is:

```json
{
  "type": "mixed",
  "tag": "mikan-browser-in",
  "listen": "127.0.0.1",
  "listen_port": 20808
}
```

Keep the panel-generated `outbounds`, selector/urltest groups, `route`, and `dns` sections from the existing sing-box template. In particular, keep the `mikan: {}` placeholders in selector/urltest groups so Mikan can inject the user's subscription servers. Do not copy a sample that omits the panel's routing/group configuration if those features are required.

The template should contain no `tun` inbound, no wildcard/LAN listener, and no credentials for the local inbound. The loopback listener must remain bound to `127.0.0.1`, not `0.0.0.0`.

Assign this template to the relevant client group or response rule, then inspect the panel's **What the client gets** preview for the test user. Confirm that the resulting `?format=singbox` response contains the mixed inbound and no TUN inbound before testing the browser client.

## Client-side validation gates

1. Fetch the user's sing-box profile using the normal Mikan subscription URL with `format=singbox`.
2. Run the installed sing-box binary's `check` command.
3. Confirm the companion recognizes a loopback-only `mixed`, `socks`, or `http` inbound.
4. Only then allow the user to start the engine and route Chrome through that local proxy.
5. Test proxy egress separately. A successful local listener does not prove that the selected remote server works or that every browser protocol is proxied.

## Important limitations

- This is a browser proxy, not a system VPN. It does not configure Windows routes, DNS, or a TUN adapter.
- Chrome's proxy API does not cover every protocol or every failure path; direct fallback may occur.
- Do not silently strip TUN from an arbitrary subscription config. Route rules and DNS behavior may depend on the TUN inbound.
- The panel administrator may need to make this template available to the user's client group. A browser client cannot change a server-side Mikan template itself.
