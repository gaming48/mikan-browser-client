# Development

## Load the extension

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose the repository's `extension/` directory.
5. Open the Mikan toolbar popup and then open **Settings**.

## Current profile-management checks

- Add a profile with a unique name and each available profile type.
- Confirm the new profile appears in the list and the profile count increments.
- Add a second profile and set it active.
- Reload the options page and confirm the selected profile remains active.
- Remove the active profile and confirm another remaining profile becomes active, or no profile is selected when the list is empty.
- Try adding a duplicate name with different letter casing; it should be rejected.
- Confirm profile names and notes are rendered as text, not interpreted as HTML.
- Open the toolbar popup and confirm it displays the active profile name.
- Confirm no subscription URL, token, or credential is required by this metadata-only form.

## Not implemented yet

- Mikan subscription import, refresh, and parsing.
- Authentication with a Mikan panel/API.
- Native companion is packaged for Windows, macOS, and Linux as a development build; see `native-host/README.md` for per-user installation.
- Real connect/disconnect operations, persistent runtime configuration, and live traffic statistics.
- Real connect/disconnect operations and live traffic statistics.

Do not treat the displayed connection state or profile metadata as proof of an active network tunnel.

## Native companion smoke test

The Native Messaging companion supports health checks, engine discovery, and transient config validation; it is not yet a tunnel implementation.

- Run `python -m unittest discover -s tests -v` from the repository root.
- Use the platform package and follow `native-host/README.md` to install/register the host for the current user.
- Reload the unpacked extension after adding the `nativeMessaging` permission.
- Open Settings and run **Test local companion**.
- A successful result confirms a valid PING/PONG exchange. Engine discovery is read-only; config validation does not start a tunnel.
- Verify that missing host registration produces a clear unavailable message and does not break the rest of the extension.
