# Development

## Load in Chrome

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Select **Load unpacked**.
4. Choose the repository's `extension/` directory.

## Current scope

The initial UI and local settings scaffold are intentionally non-functional for tunnel control. Connection buttons remain disabled until a real companion integration is designed and tested.

## Contribution workflow

- Work in a feature branch.
- Keep commits focused and descriptive.
- Do not commit credentials, real subscription links, tokens, private keys, or user traffic data.
- Document new permissions and security implications in the same pull request.
- Add tests for parsers and message-boundary validation before enabling imports or native messaging.
