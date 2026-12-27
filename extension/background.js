import { MESSAGE, NATIVE_PROTOCOL_VERSION } from "./shared/protocol.js";

const NATIVE_HOST = "com.mikan.browser_client";

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(["settings", "profiles", "activeProfileId"]);
  await chrome.storage.local.set({
    settings: existing.settings ?? { nativeHostEnabled: false },
    profiles: existing.profiles ?? [],
    activeProfileId: existing.activeProfileId ?? null
  });
});

function requestNative(type) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let port;
    const requestId = crypto.randomUUID();
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try { port?.disconnect(); } catch {}
      if (error) reject(error);
      else resolve(value);
    };
    const timeout = setTimeout(() => finish(new Error("Local companion timed out.")), 4000);
    try {
      port = chrome.runtime.connectNative(NATIVE_HOST);
      port.onMessage.addListener((response) => {
        if (response?.version !== NATIVE_PROTOCOL_VERSION || response?.requestId !== requestId) {
          finish(new Error("Local companion returned an invalid response."));
          return;
        }
        const expectedType = type === "PING" ? "PONG" : "STATUS";
        if (response.type !== expectedType) {
          finish(new Error("Local companion returned an unexpected response."));
          return;
        }
        finish(null, response);
      });
      port.onDisconnect.addListener(() => {
        const reason = chrome.runtime.lastError?.message;
        finish(new Error(reason ? "Local companion unavailable: " + reason : "Local companion disconnected."));
      });
      port.postMessage({ version: NATIVE_PROTOCOL_VERSION, requestId, type });
    } catch {
      finish(new Error("Local companion is not installed or could not be started."));
    }
  });
}


chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (message?.type === MESSAGE.GET_STATE) {
    chrome.storage.local.get(["settings", "profiles", "activeProfileId", "connectionState"])
      .then((config) => sendResponse({
        ok: true,
        settings: config.settings ?? { nativeHostEnabled: false },
        profiles: Array.isArray(config.profiles) ? config.profiles : [],
        activeProfileId: config.activeProfileId ?? null,
        connectionState: config.connectionState ?? { status: "unsupported" }
      }))
      .catch(() => sendResponse({ ok: false, error: "Unable to load extension state." }));
    return true;
  }
  if (message?.type === MESSAGE.NATIVE_PING) {
    requestNative("PING").then(
      (result) => sendResponse({ ok: true, hostVersion: result.hostVersion }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }
  if (message?.type === MESSAGE.NATIVE_STATUS) {
    requestNative("GET_STATUS").then(
      (result) => sendResponse({ ok: true, status: result.connection, engine: result.engine, engines: result.engines, hostVersion: result.hostVersion }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }
  return false;
});
