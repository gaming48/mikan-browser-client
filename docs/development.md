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
- Native Messaging host installation/registration and OS-specific packaging.
- Any VPN engine adapter or real connect/disconnect operations.
- Real connect/disconnect operations and live traffic statistics.

Do not treat the displayed connection state or profile metadata as proof of an active network tunnel.

## Native companion smoke test

The Native Messaging host is a protocol skeleton, not a tunnel implementation.

- Run `python -m unittest discover -s tests -v` from the repository root.
- Follow `native-host/README.md` to create a machine-local host manifest and register it with Chrome. The example manifest is not install-ready.
- Reload the unpacked extension after adding the `nativeMessaging` permission.
- Open Settings and run **Test local companion**.
- A successful result confirms only a valid PING/PONG exchange. The status response intentionally reports that no network engine is configured.
- Verify that missing host registration produces a clear unavailable message and does not break the rest of the extension.
