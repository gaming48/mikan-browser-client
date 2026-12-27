# Architecture

## Components

1. **Chrome extension (Manifest V3):** popup and options UI, local preferences, profile metadata, and status presentation.
2. **Native companion:** per-user installed process reached through Chrome Native Messaging. It performs engine discovery, transient config validation, and session-scoped foreground process start/stop. TUN, OS proxy changes, route/DNS changes, and end-to-end traffic-readiness claims remain out of scope. Chrome browser proxy routing is applied only after a local loopback proxy protocol probe succeeds.
3. **Mikan panel/API:** subscription and account metadata through the documented read-only subscription and app API flows.

## Local profile model

The current client stores profile metadata in `chrome.storage.local`:

- `id`: locally generated UUID
- `name`: user-defined display name
- `type`: `subscription` or `manual`
- `note`: optional user-defined note
- `createdAt`: ISO timestamp
- `activeProfileId`: ID of the selected profile, stored separately

This is not yet a Mikan subscription parser or a connection configuration. No subscription URL, access token, credential, or server secret is collected by the current profile form. The exact Mikan subscription payload and authentication contract must be confirmed before implementing import or synchronization.

## Security boundary

The extension is not a VPN engine. Chrome extensions cannot create a general-purpose VLESS, VMess, or Trojan system tunnel. A native companion or an existing local client is required for tunnel operations.

The extension must not assume a particular local daemon API. Before implementation, agree on message schemas, authentication, lifecycle, supported platforms, and error semantics with the companion owner.

## Data flow

- UI requests extension state from the service worker.
- Service worker reads extension-owned configuration from `chrome.storage.local`.
- Profile metadata is managed locally by the options page.
- Native messages pass through a versioned, strict-schema adapter; validation and startup use fixed, non-shell engine commands and transient files. A persistent Native Messaging session owns the engine process and cleans it up on normal host shutdown.
- UI renders only normalized status data; it does not parse arbitrary daemon output.

## Permissions

The manifest requests `storage` and `nativeMessaging`. Native Messaging is used for explicit status, validation, and session-scoped process lifecycle requests to the fixed host name; no web-accessible localhost endpoint or broad host permissions are requested. Reassess permissions whenever a feature is added.

The optional remote egress check performs a TLS-verified request to the fixed connectivity-check endpoint through the local loopback proxy. It confirms one HTTPS destination, not universal reachability or leak prevention.
