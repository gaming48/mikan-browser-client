import { MESSAGE } from "./shared/protocol.js";

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(["settings", "profiles", "activeProfileId"]);
  await chrome.storage.local.set({
    settings: existing.settings ?? { nativeHostEnabled: false },
    profiles: existing.profiles ?? []
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === MESSAGE.GET_STATE) {
    Promise.all([
      chrome.storage.local.get(["settings", "profiles"]),
      chrome.storage.local.get("connectionState")
    ]).then(([config, state]) => {
      sendResponse({
        ok: true,
        settings: config.settings ?? { nativeHostEnabled: false },
        profiles: config.profiles ?? [],
        activeProfileId: config.activeProfileId ?? null,
        connectionState: state.connectionState ?? { status: "disconnected" }
      });
    }).catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  return false;
});