import { MESSAGE, NATIVE_PROTOCOL_VERSION } from "./shared/protocol.js";
import { parseSubscription } from "./shared/config-parser.js";
import { appEndpoint, assertAppResponseSize, normalizeAppState, parseChangesResponse } from "./shared/mikan-api.js";
import { sameProxyValue, createProxyRestoreState, shouldRestoreProxy, getProxyRestoreOperation } from "./shared/proxy-state.js";

const NATIVE_HOST = "com.mikan.browser_client";
const SYNC_ALARM = "mikan-subscription-sync";
const SYNC_PERIOD_MINUTES = 30;
const APP_NAME = "mikan/0.1.0";

chrome.runtime.onInstalled.addListener(async () => {
  await clearBrowserProxy().catch(() => {});
  const existing = await chrome.storage.local.get(["settings", "profiles", "activeProfileId", "subscriptions"]);
  await chrome.storage.local.set({
    settings: existing.settings ?? { nativeHostEnabled: false },
    profiles: existing.profiles ?? [],
    activeProfileId: existing.activeProfileId ?? null,
    subscriptions: existing.subscriptions ?? {}
  });
  await ensureSyncAlarm();
});

chrome.proxy.onProxyError.addListener((details) => {
  chrome.storage.local.get("connectionState").then((saved) => {
    if (saved.connectionState?.status === "browser_proxy_active") {
      return chrome.storage.local.set({ connectionState: { ...saved.connectionState, status: "proxy_error", proxyError: String(details?.error || "Chrome proxy error").slice(0, 160) } });
    }
  }).catch(() => {});
});

chrome.runtime.onStartup.addListener(async () => {
  await clearBrowserProxy().catch(() => {});
  await ensureSyncAlarm();
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SYNC_ALARM) runScheduledSync();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.subscriptions || changes.profiles)) ensureSyncAlarm();
});

async function ensureSyncAlarm() {
  const data = await chrome.storage.local.get(["subscriptions", "profiles"]);
  const subscriptions = data.subscriptions && typeof data.subscriptions === "object" ? data.subscriptions : {};
  const profiles = Array.isArray(data.profiles) ? data.profiles : [];
  const hasSubscriptions = profiles.some(profile => profile.type === "subscription" && subscriptions[profile.id]?.url);
  if (!hasSubscriptions) {
    await chrome.alarms.clear(SYNC_ALARM);
    return;
  }
  const existing = await chrome.alarms.get(SYNC_ALARM);
  if (!existing) chrome.alarms.create(SYNC_ALARM, { delayInMinutes: 1, periodInMinutes: SYNC_PERIOD_MINUTES });
}

async function readLimited(response, limit) {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) throw new Error("Response exceeds the configured size limit.");
  if (!response.body) throw new Error("Empty response body.");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new Error("Response exceeds the configured size limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

async function fetchWithTimeout(url, headers, timeoutMs, limit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url.href, {
      method: "GET", cache: "no-store", credentials: "omit", redirect: "error",
      referrerPolicy: "no-referrer", signal: controller.signal, headers
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html")) throw new Error("Server returned HTML instead of a subscription/API response.");
    return { body: await readLimited(response, limit), headers: response.headers };
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Request timed out.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function refreshSubscriptionMetadata(subscription) {
  const url = new URL(subscription.url);
  const response = await fetchWithTimeout(url, {
    "Accept": "application/json, application/yaml, text/yaml, text/plain, */*",
    "X-Mikan-App": APP_NAME,
    "X-Mikan-Features": "conn"
  }, 15000, 2 * 1024 * 1024);
  const parsed = parseSubscription(response.body);
  return {
    ...subscription,
    format: parsed.format,
    connVersion: response.headers.get("x-mikan-conn")?.slice(0, 64) || subscription.connVersion || null,
    serverCount: parsed.count,
    servers: parsed.entries,
    title: response.headers.get("profile-title")?.slice(0, 120) || subscription.title || url.hostname,
    updateInterval: response.headers.get("profile-update-interval")?.slice(0, 40) || subscription.updateInterval || null,
    supportUrl: response.headers.get("support-url")?.slice(0, 500) || subscription.supportUrl || null,
    fetchedAt: new Date().toISOString()
  };
}

async function fetchAppJson(url) {
  const response = await fetchWithTimeout(url, {
    "Accept": "application/json",
    "X-Mikan-App": APP_NAME
  }, 12000, 128 * 1024);
  const text = assertAppResponseSize(response.body);
  try { return JSON.parse(text); } catch { throw new Error("Mikan returned invalid JSON."); }
}

async function syncOneSubscription(subscription) {
  const originPattern = "https://" + new URL(subscription.url).hostname + "/*";
  const granted = await chrome.permissions.contains({ origins: [originPattern] });
  if (!granted) throw new Error("Host permission is not available; open settings and re-authorize this subscription.");
  let next = { ...subscription };
  let changed = true;
  if (next.connVersion) {
    const changesUrl = appEndpoint(next.url, "changes");
    changesUrl.searchParams.set("since", next.connVersion);
    changesUrl.searchParams.set("wait", "0");
    const result = parseChangesResponse(await fetchAppJson(changesUrl));
    changed = result.changed;
    next.connVersion = result.version;
    next.nextCheckSeconds = result.next;
  }
  if (changed) next = await refreshSubscriptionMetadata(next);
  const stateUrl = appEndpoint(next.url, "state");
  next.appState = normalizeAppState(await fetchAppJson(stateUrl));
  next.appStateFetchedAt = new Date().toISOString();
  next.lastBackgroundSyncAt = new Date().toISOString();
  next.lastBackgroundSyncError = null;
  return next;
}

let syncInProgress = false;
async function runScheduledSync() {
  if (syncInProgress) return;
  syncInProgress = true;
  try {
    const data = await chrome.storage.local.get(["subscriptions", "profiles"]);
    const subscriptions = data.subscriptions && typeof data.subscriptions === "object" ? { ...data.subscriptions } : {};
    const profiles = Array.isArray(data.profiles) ? data.profiles : [];
    let changed = false;
    for (const profile of profiles) {
      if (profile.type !== "subscription" || !subscriptions[profile.id]?.url) continue;
      try {
        subscriptions[profile.id] = await syncOneSubscription(subscriptions[profile.id]);
      } catch (error) {
        subscriptions[profile.id] = {
          ...subscriptions[profile.id],
          lastBackgroundSyncAt: new Date().toISOString(),
          lastBackgroundSyncError: String(error?.message || "Background sync failed.").slice(0, 240)
        };
      }
      changed = true;
    }
    if (changed) await chrome.storage.local.set({ subscriptions });
  } finally {
    syncInProgress = false;
  }
}

let nativePort = null;
let nativeDisconnectRequested = false;
const nativePending = new Map();

async function applyBrowserProxy(endpoint) {
  if (!endpoint || endpoint.host !== "127.0.0.1" || !Number.isInteger(endpoint.port) || endpoint.port < 1 || endpoint.port > 65535 || !["http", "socks5"].includes(endpoint.scheme)) {
    throw new Error("The companion returned an unsupported local proxy endpoint.");
  }
  let saved = await chrome.storage.local.get(["proxyRoutingActive", "proxyEndpoint", "proxyRestoreState"]);
  let current = await chrome.proxy.settings.get({ incognito: false });
  if (saved.proxyRoutingActive && sameProxyValue(current.value, saved.proxyEndpoint) &&
      current.levelOfControl === "controlled_by_this_extension") {
    if (saved.proxyEndpoint.host === endpoint.host && saved.proxyEndpoint.port === endpoint.port && saved.proxyEndpoint.scheme === endpoint.scheme) return;
    await clearBrowserProxy();
    saved = {};
    current = await chrome.proxy.settings.get({ incognito: false });
  }
  if (!["controllable_by_this_extension", "controlled_by_this_extension"].includes(current.levelOfControl)) {
    throw new Error("Chrome proxy settings are controlled by browser policy or another extension.");
  }
  const restoreState = createProxyRestoreState(current.levelOfControl, current.value, endpoint);
  // Persist the rollback record before changing Chrome's global proxy setting.
  await chrome.storage.local.set({ proxyRoutingActive: true, proxyEndpoint: endpoint, proxyRestoreState: restoreState });
  try {
    await chrome.proxy.settings.set({
      scope: "regular",
      value: { mode: "fixed_servers", rules: { singleProxy: { scheme: endpoint.scheme, host: endpoint.host, port: endpoint.port }, bypassList: ["<local>"] } }
    });
    const applied = await chrome.proxy.settings.get({ incognito: false });
    if (applied.levelOfControl !== "controlled_by_this_extension" || !sameProxyValue(applied.value, endpoint)) {
      throw new Error("Chrome did not accept the requested browser proxy settings.");
    }
  } catch (error) {
    await clearBrowserProxy().catch(() => {});
    throw error;
  }
}

async function clearBrowserProxy() {
  const saved = await chrome.storage.local.get(["proxyRoutingActive", "proxyEndpoint", "proxyRestoreState"]);
  if (!saved.proxyRoutingActive) return;
  const current = await chrome.proxy.settings.get({ incognito: false });
  // Never clear a setting that Chrome policy or another extension has taken over.
  if (saved.proxyRestoreState && shouldRestoreProxy(current, saved.proxyRestoreState)) {
    const operation = getProxyRestoreOperation(saved.proxyRestoreState);
    if (operation.type === "set") {
      await chrome.proxy.settings.set({ scope: "regular", value: operation.value });
    } else {
      await chrome.proxy.settings.clear({ scope: "regular" });
    }
  } else if (!saved.proxyRestoreState && current.levelOfControl === "controlled_by_this_extension" &&
             sameProxyValue(current.value, saved.proxyEndpoint)) {
    // Upgrade cleanup for versions that did not persist a rollback snapshot.
    await chrome.proxy.settings.clear({ scope: "regular" });
  }
  await chrome.storage.local.set({ proxyRoutingActive: false, proxyEndpoint: null, proxyRestoreState: null });
}


function ensureNativePort() {
  if (nativePort) return nativePort;
  const port = chrome.runtime.connectNative(NATIVE_HOST);
  nativePort = port;
  port.onMessage.addListener((response) => {
    const pending = nativePending.get(response?.requestId);
    if (!pending) return;
    if (response?.version !== NATIVE_PROTOCOL_VERSION) {
      nativePending.delete(response.requestId);
      clearTimeout(pending.timeout);
      pending.reject(new Error("Local companion returned an invalid protocol version."));
      return;
    }
    const expected = {
      PING: "PONG", GET_STATUS: "STATUS", VALIDATE_CONFIG: "VALIDATION",
      CONNECT: "CONNECT_RESULT", DISCONNECT: "DISCONNECT_RESULT", VERIFY_EGRESS: "EGRESS_RESULT"
    }[pending.type];
    if (response.type === "error") {
      nativePending.delete(response.requestId);
      clearTimeout(pending.timeout);
      const code = typeof response.error === "string" && /^[a-z0-9_]{1,64}$/.test(response.error)
        ? response.error : "companion_error";
      pending.reject(new Error("Local companion rejected the request (" + code + ")."));
      return;
    }
    if (response.type !== expected) {
      nativePending.delete(response.requestId);
      clearTimeout(pending.timeout);
      pending.reject(new Error("Local companion returned an unexpected response."));
      return;
    }
    nativePending.delete(response.requestId);
    clearTimeout(pending.timeout);
    pending.resolve(response);
    if (pending.type === "DISCONNECT" && response.ok === true) {
      // Retire the old port before disconnecting it. A user may start the
      // engine again immediately after Stop; ensureNativePort must create a
      // fresh Native Messaging session instead of reusing this closing port.
      if (nativePort === port) nativePort = null;
      try { port.disconnect(); } catch {}
    }
  });
  port.onDisconnect.addListener(() => {
    const reason = chrome.runtime.lastError?.message;
    if (nativePort === port) nativePort = null;
    if (nativeDisconnectRequested) {
      nativeDisconnectRequested = false;
    } else {
      chrome.storage.local.get("connectionState").then(async (stored) => {
        if (stored.connectionState?.status === "engine_running" || stored.connectionState?.status === "browser_proxy_active") {
          await clearBrowserProxy().catch(() => {});
          return chrome.storage.local.set({ connectionState: { status: "error", code: "native_session_lost" } });
        }
      }).catch(() => {});
    }
    for (const [requestId, pending] of nativePending) {
      clearTimeout(pending.timeout);
      pending.reject(new Error(reason ? "Local companion unavailable: " + reason : "Local companion disconnected."));
      nativePending.delete(requestId);
    }
  });
  return port;
}

function requestNative(type, payload = {}) {
  const requestId = crypto.randomUUID();
  const expected = {
    PING: "PONG", GET_STATUS: "STATUS", VALIDATE_CONFIG: "VALIDATION",
    CONNECT: "CONNECT_RESULT", DISCONNECT: "DISCONNECT_RESULT", VERIFY_EGRESS: "EGRESS_RESULT"
  }[type];

  const validateResponse = (response) => {
    if (response?.version !== NATIVE_PROTOCOL_VERSION || response?.requestId !== requestId) {
      throw new Error("Local companion returned an invalid response.");
    }
    if (response.type === "error") {
      const code = typeof response.error === "string" && /^[a-z0-9_]{1,64}$/.test(response.error)
        ? response.error : "companion_error";
      throw new Error("Local companion rejected the request (" + code + ").");
    }
    if (response.type !== expected) throw new Error("Local companion returned an unexpected response.");
    return response;
  };

  // Stateless requests use a one-shot host unless a managed session is already open.
  if (!nativePort && !["CONNECT", "DISCONNECT"].includes(type)) {
    return chrome.runtime.sendNativeMessage(NATIVE_HOST, {
      version: NATIVE_PROTOCOL_VERSION, requestId, type, ...payload
    }).then(validateResponse).catch((error) => {
      throw new Error(error?.message || "Local companion is unavailable.");
    });
  }

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      nativePending.delete(requestId);
      reject(new Error("Local companion timed out."));
    }, type === "VALIDATE_CONFIG" || type === "CONNECT" ? 20000 : type === "VERIFY_EGRESS" ? 12000 : 5000);
    nativePending.set(requestId, { resolve, reject, timeout, type });
    try {
      ensureNativePort().postMessage({ version: NATIVE_PROTOCOL_VERSION, requestId, type, ...payload });
    } catch {
      nativePending.delete(requestId);
      clearTimeout(timeout);
      reject(new Error("Local companion is not installed or could not be started."));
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
  if (message?.type === MESSAGE.NATIVE_VALIDATE_CONFIG) {
    if (!["sing-box", "mihomo"].includes(message.engine) || typeof message.config !== "string" || new TextEncoder().encode(message.config).byteLength > 2 * 1024 * 1024) {
      sendResponse({ ok: false, error: "Invalid or oversized engine configuration." });
      return false;
    }
    requestNative("VALIDATE_CONFIG", { engine: message.engine, config: message.config }).then(
      (result) => sendResponse({ ok: true, validation: { ok: result.ok === true, code: result.code } }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }
  if (message?.type === MESSAGE.NATIVE_CONNECT) {
    if (!["sing-box", "mihomo"].includes(message.engine) || typeof message.config !== "string" || new TextEncoder().encode(message.config).byteLength > 2 * 1024 * 1024) {
      sendResponse({ ok: false, error: "Invalid or oversized engine configuration." });
      return false;
    }
    requestNative("CONNECT", { engine: message.engine, config: message.config }).then(async (result) => {
      if (result.ok === true) {
        try {
          await applyBrowserProxy(result.proxyEndpoint);
          const connectionState = { status: "browser_proxy_active", engine: result.engine, proxyEndpoint: result.proxyEndpoint };
          await chrome.storage.local.set({ connectionState });
          sendResponse({ ok: true, result: { status: result.status, engine: result.engine, proxyEndpoint: result.proxyEndpoint } });
        } catch (proxyError) {
          nativeDisconnectRequested = true;
          const stopResult = await requestNative("DISCONNECT").catch(() => null);
          if (stopResult?.ok !== true) nativeDisconnectRequested = false;
          await clearBrowserProxy().catch(() => {});
          await chrome.storage.local.set({ connectionState: { status: "error", code: "browser_proxy_apply_failed" } });
          sendResponse({ ok: false, error: proxyError.message });
        }
        return;
      }
      const saved = await chrome.storage.local.get(["proxyRoutingActive", "connectionState"]);
      const connectionState = result.code === "another_engine_running"
        ? saved.proxyRoutingActive && saved.connectionState?.status === "browser_proxy_active"
          ? { ...saved.connectionState, note: "A different engine configuration is already running; it was left unchanged." }
          : { status: "engine_running", engine: result.engine, note: "A different engine configuration is already running; it was left unchanged." }
        : { status: "error", code: result.code || "connect_failed" };
      await chrome.storage.local.set({ connectionState });
      sendResponse({ ok: false, result: { status: result.status, engine: result.engine, code: result.code } });
    }, (error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === MESSAGE.NATIVE_VERIFY_EGRESS) {
    requestNative("VERIFY_EGRESS").then(async (result) => {
      const checkedAt = new Date().toISOString();
      const stored = await chrome.storage.local.get("connectionState");
      if (stored.connectionState?.status === "browser_proxy_active") {
        await chrome.storage.local.set({ connectionState: { ...stored.connectionState, egressVerified: result.verified === true, egressCheckedAt: checkedAt, egressCode: result.code } });
      }
      sendResponse({ ok: result.ok === true, verified: result.verified === true, code: result.code });
    }, (error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === MESSAGE.NATIVE_DISCONNECT) {
    (async () => {
      try {
        await clearBrowserProxy();
        nativeDisconnectRequested = true;
        const result = await requestNative("DISCONNECT");
        const connectionState = result.ok
          ? { status: "disconnected" }
          : { status: "error", code: result.code || "disconnect_failed" };
        await chrome.storage.local.set({ connectionState });
        if (result.ok !== true) nativeDisconnectRequested = false;
        sendResponse({ ok: result.ok === true, result: { status: result.status, code: result.code } });
      } catch (error) {
        nativeDisconnectRequested = false;
        sendResponse({ ok: false, error: error.message });
      }
    })();
    return true;
  }
  if (message?.type === MESSAGE.NATIVE_STATUS) {
    requestNative("GET_STATUS").then(async (result) => {
      const connectionState = result.connection?.status === "engine_running"
        ? { status: "engine_running", engine: result.connection.engine || result.engine?.name || null }
        : result.connection?.status === "stopped"
          ? { status: "disconnected" }
          : { status: result.connection?.status || "error", code: result.connection?.code || null };
      if (result.connection?.status === "stopped") await clearBrowserProxy();
      let proxyActive = false;
      const savedState = await chrome.storage.local.get("connectionState");
      if (result.connection?.status === "engine_running" && result.proxyEndpoint && savedState.connectionState?.status === "proxy_error") {
        Object.assign(connectionState, savedState.connectionState);
      } else if (result.connection?.status === "engine_running" && result.proxyEndpoint) {
        try {
          await applyBrowserProxy(result.proxyEndpoint);
          connectionState.status = "browser_proxy_active";
          connectionState.proxyEndpoint = result.proxyEndpoint;
          proxyActive = true;
        } catch {
          await clearBrowserProxy().catch(() => {});
          connectionState.status = "error";
          connectionState.code = "browser_proxy_apply_failed";
        }
      } else if (result.connection?.status === "engine_running") {
        await clearBrowserProxy();
      }
      await chrome.storage.local.set({ connectionState });
      sendResponse({ ok: true, status: result.connection, proxyEndpoint: result.proxyEndpoint, proxyActive, engine: result.engine, engines: result.engines, hostVersion: result.hostVersion });
    }, (error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  return false;
});
