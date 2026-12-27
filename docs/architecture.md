# Architecture

## Components

1. **Chrome extension (Manifest V3):** popup and options UI, local preferences, profile metadata, and status presentation.
2. **Native companion (future):** optional locally installed process reached through Chrome Native Messaging. It owns interaction with an installed proxy engine or platform networking service.
3. **Mikan panel/API (future integration):** subscription and account data, subject to a separately documented API contract and explicit authentication design.

## Security boundary

The extension is not a VPN engine. Chrome extensions cannot create a general-purpose VLESS, VMess, or Trojan system tunnel. A native companion or an existing local client is required for tunnel operations.

The extension must not assume a particular local daemon API. Before implementation, agree on message schemas, authentication, lifecycle, supported platforms, and error semantics with the companion owner.

## Data flow

- UI requests extension state from the service worker.
- Service worker reads extension-owned configuration from `chrome.storage.local`.
- Future native messages pass through a single adapter with strict schema validation.
- UI renders only normalized status data; it does not parse arbitrary daemon output.

## Permissions

Initial manifest requests only `storage`. Add permissions and host access only when a specific feature requires them, with a documented justification.
