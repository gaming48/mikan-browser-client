# Mikan Browser Client

A Chrome Manifest V3 companion client for the Mikan platform.

> **Status:** early development. The extension includes local profile metadata management and a minimal Native Messaging health-check bridge. The native host is a protocol skeleton only; no VPN engine or tunnel control is included.

## Project goals

- Provide a browser-native Mikan experience with a consistent dark interface.
- Manage local profile metadata and, after validating the upstream contract, import subscription configurations.
- Show connection state and traffic information supplied by a supported local companion.
- Keep secrets out of source control and use least-privilege browser permissions.
- Keep the extension/native-host boundary versioned, validated, and documented.

## Repository layout

- `extension/` — Chrome Manifest V3 extension.
- `native-host/` — minimal Python Native Messaging host and installation notes.
- `shared/` — protocol schemas.
- `docs/` — architecture, subscription integration, security, and development documentation.
- `tests/` — automated native-host protocol tests.

## Development

Load the `extension/` directory as an unpacked extension from `chrome://extensions` with Developer mode enabled. The extension requests `storage` and `nativeMessaging`; the latter is used only by the explicit companion health-check action.

Run host tests from the repository root:

```sh
python -m unittest discover -s tests -v
```

See [docs/architecture.md](docs/architecture.md), [docs/development.md](docs/development.md), and [native-host/README.md](native-host/README.md).

## Important limitations

- The Native Messaging host currently supports only PING and GET_STATUS.
- GET_STATUS explicitly reports that no network engine is configured.
- Subscription import, authentication, traffic synchronization, and connect/disconnect are not implemented.
- Chrome Native Messaging host registration and OS-specific packaging are not included yet.

Chrome extensions cannot create a general-purpose VLESS/VMess/Trojan system tunnel by themselves. A separately installed local companion and a supported engine integration are required.

## Security

Never commit subscription URLs, access tokens, private keys, credentials, or personal connection data. Treat imported subscription content as untrusted input. Never claim traffic protection until a supported local engine confirms tunnel state.

## License

License selection is pending project-owner approval.
