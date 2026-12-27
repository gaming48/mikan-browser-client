# Interface localization

The extension uses the browser locale (which normally follows the operating-system language) when the preference is set to `system`. Supported base locales are English (`en`), Russian (`ru`), and Dutch (`nl`). Unsupported system locales fall back to English.

A manual language preference is stored in `chrome.storage.local` and takes precedence until the user selects **System default** again. Only extension UI is localized; subscription content, server names, and websites are not translated.

When adding UI strings, add all three translations to `extension/shared/i18n.js` and use translation keys rather than hard-coded display strings. Dynamic messages should use `translate(key, language, variables)`. Avoid translating server-provided names, tags, URLs, protocol identifiers, or diagnostic codes.
