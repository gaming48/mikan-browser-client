# Architecture

## Components

1. **Chrome extension (Manifest V3):** popup and options UI, local preferences, profile metadata, and status presentation.
2. **Native companion:** per-user installed process reached through Chrome Native Messaging. It performs read-only engine discovery and transient config validation. Tunnel lifecycle operations remain out of scope.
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
- Native messages pass through a versioned, strict-schema adapter; config validation uses fixed, non-shell engine commands and transient files.
- UI renders only normalized status data; it does not parse arbitrary daemon output.

## Permissions

The manifest requests `storage` and `nativeMessaging`. Native Messaging is used only for explicit health/status requests to the fixed host name; no web-accessible localhost endpoint or broad host permissions are requested. Reassess permissions whenever a feature is added.