# Mikan Browser Client

A Chrome Manifest V3 companion client for the Mikan platform.

> **Status:** early development. The extension UI and configuration layer are being built first. Protocol tunneling requires a separately installed local networking component or integration with an existing client; a Chrome extension cannot implement a system-wide VLESS/VMess/Trojan tunnel by itself.

## Project goals

- Provide a browser-native Mikan experience with a consistent dark interface.
- Import and manage connection profiles and subscription metadata.
- Show connection state and traffic information supplied by a local companion.
- Keep secrets out of source control and use least-privilege browser permissions.
- Document the native messaging boundary and integration contract.

## Repository layout

- `extension/` — Chrome Manifest V3 extension.
- `native-host/` — design and integration contract for the optional local companion.
- `shared/` — shared schemas and message contracts.
- `docs/` — architecture, security, and development documentation.
- `tests/` — automated tests.

## Development

Load the `extension/` directory as an unpacked extension from `chrome://extensions` with Developer mode enabled.

See [docs/architecture.md](docs/architecture.md) and [docs/development.md](docs/development.md).

## Security

Never commit subscription URLs, access tokens, private keys, credentials, or personal connection data. Treat imported subscription content as untrusted input.

## License

License selection is pending project-owner approval.
