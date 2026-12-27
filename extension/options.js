import { applyTranslations, getLanguage, setLanguagePreference } from "./shared/i18n.js";
import { parseSubscription } from "./shared/config-parser.js";
import { assessEngineCompatibility } from "./shared/engine-compat.js";
import { appEndpoint, assertAppResponseSize, normalizeAppState, parseChangesResponse } from "./shared/mikan-api.js";
const toggle = document.getElementById("nativeHostEnabled");
const message = document.getElementById("saveMessage");
const profileList = document.getElementById("profileList");
const profileCount = document.getElementById("profileCount");
const form = document.getElementById("profileForm");
const formMessage = document.getElementById("formMessage");
const subscriptionForm = document.getElementById("subscriptionForm");
const subscriptionMessage = document.getElementById("subscriptionMessage");
const subscriptionList = document.getElementById("subscriptionList");
const languagePreference = document.getElementById("languagePreference");

const readState = async () => {
  const data = await chrome.storage.local.get(["settings", "profiles", "activeProfileId", "subscriptions"]);
  return {
    settings: data.settings ?? { nativeHostEnabled: false },
    profiles: Array.isArray(data.profiles) ? data.profiles : [],
    activeProfileId: data.activeProfileId ?? null,
    subscriptions: data.subscriptions && typeof data.subscriptions === "object" ? data.subscriptions : {}
  };
};

const saveProfiles = async (profiles, activeProfileId) => {
  await chrome.storage.local.set({ profiles, activeProfileId });
  await renderProfiles();
};

const makeProfileRow = (profile, activeProfileId) => {
  const row = document.createElement("article");
  row.className = "profile-row";
  const details = document.createElement("div");
  details.className = "profile-details";
  const name = document.createElement("strong");
  name.textContent = profile.name;
  const meta = document.createElement("p");
  const typeLabel = profile.type === "subscription" ? "Mikan subscription" : "Manual profile";
  meta.textContent = profile.note ? typeLabel + " · " + profile.note : typeLabel;
  details.append(name, meta);

  const actions = document.createElement("div");
  actions.className = "profile-actions";
  if (profile.id === activeProfileId) {
    const active = document.createElement("span");
    active.className = "active-label";
    active.textContent = "Active";
    actions.append(active);
  } else {
    const activate = document.createElement("button");
    activate.type = "button";
    activate.className = "small-button";
    activate.textContent = "Set active";
    activate.addEventListener("click", async () => {
      const state = await readState();
      await saveProfiles(state.profiles, profile.id);
    });
    actions.append(activate);
  }
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "small-button danger";
  remove.textContent = "Remove";
  remove.setAttribute("aria-label", "Remove " + profile.name);
  remove.addEventListener("click", async () => {
    const state = await readState();
    const next = state.profiles.filter(item => item.id !== profile.id);
    const nextActive = state.activeProfileId === profile.id ? (next[0]?.id ?? null) : state.activeProfileId;
    const subscriptions = { ...state.subscriptions };
    delete subscriptions[profile.id];
    await chrome.storage.local.set({ subscriptions });
    await saveProfiles(next, nextActive);
    await renderSubscriptions();
  });
  actions.append(remove);
  row.append(details, actions);
  return row;
};

async function renderProfiles() {
  const state = await readState();
  profileList.replaceChildren();
  profileCount.textContent = String(state.profiles.length);
  if (!state.profiles.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No profiles yet. Add one below to get started.";
    profileList.append(empty);
  } else {
    state.profiles.forEach(profile => profileList.append(makeProfileRow(profile, state.activeProfileId)));
  }
}

function parseSubscriptionUserinfo(value) {
  if (!value) return null;
  const fields = Object.fromEntries(value.split(";").map(part => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0, index).trim().toLowerCase(), part.slice(index + 1).trim()];
  }).filter(([key, raw]) => ["upload", "download", "total", "expire"].includes(key) && /^\d+$/.test(raw)));
  const result = {};
  for (const key of ["upload", "download", "total", "expire"]) {
    if (fields[key] !== undefined) result[key] = Number(fields[key]);
  }
  return Object.keys(result).length ? result : null;
}

function validateSubscriptionUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("Enter a valid subscription URL."); }
  if (url.protocol !== "https:") throw new Error("Only HTTPS subscription URLs are allowed.");
  if (url.username || url.password || url.hash) throw new Error("The URL must not contain embedded credentials or a fragment.");
  const host = url.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[") || !host.includes(".")) {
    throw new Error("Use a public HTTPS hostname for the subscription.");
  }
  return url;
}

async function readLimitedBody(response, limit = 2 * 1024 * 1024) {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) throw new Error("Subscription response is larger than 2 MiB.");
  if (!response.body) throw new Error("The subscription response is empty.");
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
        throw new Error("Subscription response is larger than 2 MiB.");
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

async function fetchSubscription(rawUrl) {
  const url = rawUrl instanceof URL ? rawUrl : validateSubscriptionUrl(rawUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url.href, {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
      headers: { "Accept": "application/json, application/yaml, text/yaml, text/plain, */*", "X-Mikan-App": "mikan/0.1.0", "X-Mikan-Features": "conn" }
    });
    if (!response.ok) throw new Error("Subscription server returned HTTP " + response.status + ".");
    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    if (contentType.includes("text/html")) throw new Error("The server returned an HTML page, not a subscription.");
    const body = await readLimitedBody(response);
    if (!body.trim()) throw new Error("The subscription response is empty.");
    const parsed = parseSubscription(body);
    return {
      format: parsed.format,
      connVersion: response.headers.get("x-mikan-conn")?.slice(0, 64) || null,
      serverCount: parsed.count,
      servers: parsed.entries,
      engineCompatibility: assessEngineCompatibility(parsed.format, parsed.entries),
      title: response.headers.get("profile-title")?.slice(0, 120) || url.hostname,
      updateInterval: response.headers.get("profile-update-interval")?.slice(0, 40) || null,
      supportUrl: response.headers.get("support-url")?.slice(0, 500) || null,
      userinfo: parseSubscriptionUserinfo(response.headers.get("subscription-userinfo")),
      fetchedAt: new Date().toISOString(),
      responseBytes: new TextEncoder().encode(body).byteLength
    };
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Subscription request timed out.");
    if (error instanceof TypeError) throw new Error("Could not fetch the subscription. Check the URL, host permission, and server availability.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}


async function fetchMikanJson(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url.href, {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
      headers: { "Accept": "application/json", "X-Mikan-App": "mikan/0.1.0" }
    });
    if (response.status === 404) throw new Error("This Mikan panel does not expose the app API (404). Subscription refresh remains available.");
    if (response.status === 429) {
      const retry = response.headers.get("retry-after");
      throw new Error("Mikan API rate limit reached. Try again in " + (retry && /^\d+$/.test(retry) ? retry + " seconds." : "a little while."));
    }
    if (!response.ok) throw new Error("Mikan app API returned HTTP " + response.status + ".");
    const text = assertAppResponseSize(await readLimitedBody(response, 128 * 1024));
    try { return JSON.parse(text); } catch { throw new Error("Mikan returned invalid JSON."); }
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Mikan app API request timed out.");
    if (error instanceof TypeError) throw new Error("Could not reach the Mikan app API. Check the subscription host permission and server availability.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function syncMikanSubscription(profileId, button, statusNode) {
  button.disabled = true;
  statusNode.textContent = "Checking Mikan for changes…";
  try {
    let state = await readState();
    let saved = state.subscriptions[profileId];
    if (!saved?.url) throw new Error("Saved subscription URL is missing.");
    let changed = true;
    if (saved.connVersion) {
      const changesUrl = appEndpoint(saved.url, "changes");
      changesUrl.searchParams.set("since", saved.connVersion);
      changesUrl.searchParams.set("wait", "0");
      const requestedFormat = new URL(saved.url).searchParams.get("format");
      if (requestedFormat) changesUrl.searchParams.set("format", requestedFormat);
      const changeData = parseChangesResponse(await fetchMikanJson(changesUrl));
      changed = changeData.changed;
      saved = { ...saved, connVersion: changeData.version, nextCheckSeconds: changeData.next };
    }
    if (changed) {
      statusNode.textContent = "Servers changed. Updating subscription…";
      const metadata = await fetchSubscription(saved.url);
      saved = { ...saved, ...metadata };
    }
    const stateUrl = appEndpoint(saved.url, "state");
    const accountState = normalizeAppState(await fetchMikanJson(stateUrl));
    saved = { ...saved, appState: accountState, appStateFetchedAt: new Date().toISOString() };
    state = await readState();
    await chrome.storage.local.set({
      subscriptions: { ...state.subscriptions, [profileId]: saved }
    });
    statusNode.textContent = changed ? "Servers and account status synchronized." : "No server changes. Account status updated.";
    await renderSubscriptions();
  } catch (error) {
    statusNode.textContent = error.message || "Mikan sync failed.";
    button.disabled = false;
  }
}

async function fetchEngineConfig(saved, engine) {
  if (!saved?.url) throw new Error("Saved subscription URL is missing.");
  const subscriptionUrl = validateSubscriptionUrl(saved.url);
  const originPattern = "https://" + subscriptionUrl.hostname + "/*";
  const granted = await chrome.permissions.contains({ origins: [originPattern] });
  if (!granted) throw new Error("Subscription host permission is missing. Re-import the subscription to grant access.");

  const configUrl = new URL(subscriptionUrl.href);
  configUrl.searchParams.set("format", engine === "sing-box" ? "singbox" : "mihomo");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let configText;
  try {
    const response = await fetch(configUrl.href, {
      method: "GET", cache: "no-store", credentials: "omit", redirect: "error",
      referrerPolicy: "no-referrer", signal: controller.signal,
      headers: {
        "Accept": engine === "sing-box" ? "application/json" : "application/yaml, text/yaml, text/plain",
        "X-Mikan-App": "mikan/0.1.0", "X-Mikan-Features": "conn"
      }
    });
    if (!response.ok) throw new Error("Mikan returned HTTP " + response.status + " for the " + engine + " format.");
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html")) throw new Error("Mikan returned HTML instead of an engine configuration.");
    if (engine === "mihomo" && !contentType.includes("yaml")) throw new Error("Mikan did not return a YAML Clash profile for the mihomo format request.");
    configText = await readLimitedBody(response, 2 * 1024 * 1024);
  } finally {
    clearTimeout(timeout);
  }
  if (!configText.trim()) throw new Error("Mikan returned an empty engine configuration.");
  if (engine === "sing-box") {
    let parsed;
    try { parsed = JSON.parse(configText); } catch { throw new Error("The sing-box response is not valid JSON."); }
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.outbounds)) {
      throw new Error("The JSON response does not look like a complete sing-box configuration.");
    }
  }
  return configText;
}

async function validateSubscriptionConfig(profileId, engine, button, statusNode) {
  button.disabled = true;
  statusNode.textContent = "Fetching " + engine + " configuration for temporary validation…";
  try {
    const state = await readState();
    const configText = await fetchEngineConfig(state.subscriptions[profileId], engine);
    statusNode.textContent = "Configuration fetched. Asking the local " + engine + " binary to validate it…";
    const result = await chrome.runtime.sendMessage({ type: "MIKAN_NATIVE_VALIDATE_CONFIG", engine, config: configText });
    if (!result?.ok) throw new Error(result?.error || "The local companion could not validate this configuration.");
    statusNode.textContent = result.validation?.ok
      ? engine + " accepted the configuration. No tunnel was started."
      : engine + " rejected the configuration (" + String(result.validation?.code || "validation_failed") + "). No tunnel was started.";
  } catch (error) {
    statusNode.textContent = error.name === "AbortError" ? "Configuration request timed out." : (error.message || "Configuration validation failed.");
  } finally {
    button.disabled = false;
  }
}

async function startSubscriptionEngine(profileId, engine, button, statusNode) {
  button.disabled = true;
  statusNode.textContent = "Fetching " + engine + " configuration…";
  try {
    const state = await readState();
    if (state.activeProfileId !== profileId) throw new Error("Select this subscription as the active profile before starting its engine.");
    const configText = await fetchEngineConfig(state.subscriptions[profileId], engine);
    statusNode.textContent = "Validating and starting " + engine + " locally…";
    const result = await chrome.runtime.sendMessage({ type: "MIKAN_NATIVE_CONNECT", engine, config: configText });
    if (!result?.ok) throw new Error(result?.error || "The engine could not be started (" + String(result?.result?.code || "unknown") + ").");
    statusNode.textContent = "Local proxy listener is ready. Chrome HTTP/HTTPS/FTP requests are routed through it; other protocols may go direct. Incognito windows may inherit this setting. Remote-server reachability is not verified. OS proxy and routes were not changed.";
  } catch (error) {
    statusNode.textContent = error.name === "AbortError" ? "Configuration request timed out." : (error.message || "Engine start failed.");
  } finally {
    button.disabled = false;
  }
}

async function stopLocalEngine(button, statusNode) {
  button.disabled = true;
  statusNode.textContent = "Stopping local engine…";
  try {
    const result = await chrome.runtime.sendMessage({ type: "MIKAN_NATIVE_DISCONNECT" });
    if (!result?.ok) throw new Error(result?.error || "Engine stop was not confirmed.");
    statusNode.textContent = "Engine stopped.";
  } catch (error) {
    statusNode.textContent = error.message || "Engine stop failed; process state is not confirmed.";
  } finally {
    button.disabled = false;
  }
}

function formatBytes(value) {
  if (!Number.isFinite(value) || value < 0) return null;
  if (value < 1024) return value + " B";
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let amount = value / 1024;
  let unit = units[0];
  for (let i = 1; amount >= 1024 && i < units.length; i++) {
    amount /= 1024;
    unit = units[i];
  }
  return amount.toFixed(1) + " " + unit;
}

async function refreshSubscription(profileId, button, statusNode) {
  button.disabled = true;
  statusNode.textContent = "Refreshing…";
  try {
    const state = await readState();
    const saved = state.subscriptions[profileId];
    if (!saved?.url) throw new Error("Saved subscription URL is missing.");
    const metadata = await fetchSubscription(saved.url);
    await chrome.storage.local.set({
      subscriptions: { ...state.subscriptions, [profileId]: { url: saved.url, ...metadata } }
    });
    statusNode.textContent = "Updated just now.";
    await renderSubscriptions();
  } catch (error) {
    statusNode.textContent = error.message || "Refresh failed.";
    button.disabled = false;
  }
}

async function renderSubscriptions() {
  const state = await readState();
  subscriptionList.replaceChildren();
  const entries = state.profiles.filter(profile => profile.type === "subscription" && state.subscriptions[profile.id]);
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No imported subscriptions yet.";
    subscriptionList.append(empty);
    return;
  }
  for (const profile of entries) {
    const subscription = state.subscriptions[profile.id];
    const row = document.createElement("article");
    row.className = "profile-row";
    const details = document.createElement("div");
    details.className = "profile-details";
    const title = document.createElement("strong");
    title.textContent = subscription.title || profile.name;
    const meta = document.createElement("p");
    const fetched = subscription.fetchedAt ? new Date(subscription.fetchedAt).toLocaleString() : "Not checked";
    const usage = subscription.userinfo;
    const usageText = usage?.total && usage.download !== undefined
      ? " · " + formatBytes(usage.download) + " / " + formatBytes(usage.total)
      : "";
    const configText = subscription.format ? " · " + subscription.format + " · " + (subscription.serverCount ?? 0) + " servers" : "";
    const compatibility = subscription.engineCompatibility;
    const compatibilityText = compatibility
      ? " · Engine screening: " + compatibility.status + " (" + compatibility.supportedServers + "/" + (subscription.serverCount ?? 0) + " protocols recognized)"
      : "";
    const account = subscription.appState;
    const accountText = account ? " · " + account.state + (account.plan?.name ? " · " + account.plan.name : "") : "";
    const backgroundText = subscription.lastBackgroundSyncError ? " · Background sync: " + subscription.lastBackgroundSyncError : (subscription.lastBackgroundSyncAt ? " · Background sync: " + new Date(subscription.lastBackgroundSyncAt).toLocaleString() : "");
    meta.textContent = "Last checked: " + fetched + configText + compatibilityText + usageText + accountText + backgroundText;
    details.append(title, meta);
    if (account) {
      const accountMeta = document.createElement("p");
      const used = account.traffic.up !== null && account.traffic.down !== null ? account.traffic.up + account.traffic.down : null;
      const trafficText = used !== null ? "Traffic: " + formatBytes(used) + (account.traffic.limit !== null ? " / " + formatBytes(account.traffic.limit) : "") : null;
      const expiryText = account.expiresAt ? "Expires: " + new Date(account.expiresAt).toLocaleString() : null;
      const devicesText = account.devices ? "Devices: " + (account.devices.count ?? "—") + (account.devices.limit !== null ? " / " + account.devices.limit : "") : null;
      accountMeta.textContent = [trafficText, expiryText, devicesText].filter(Boolean).join(" · ");
      details.append(accountMeta);
    }
    if (Array.isArray(subscription.servers) && subscription.servers.length) {
      const serverDetails = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "View servers (" + subscription.servers.length + ")";
      const serverList = document.createElement("ul");
      for (const server of subscription.servers) {
        const item = document.createElement("li");
        item.textContent = server.name + " — " + server.type + " · " + server.server + ":" + server.port;
        serverList.append(item);
      }
      serverDetails.append(summary, serverList);
      details.append(serverDetails);
    }
    const actions = document.createElement("div");
    actions.className = "profile-actions";
    const refresh = document.createElement("button");
    refresh.type = "button";
    refresh.className = "small-button";
    refresh.textContent = "Refresh";
    refresh.addEventListener("click", () => refreshSubscription(profile.id, refresh, meta));
    actions.append(refresh);
    const sync = document.createElement("button");
    sync.type = "button";
    sync.className = "small-button";
    sync.textContent = "Sync Mikan";
    sync.addEventListener("click", () => syncMikanSubscription(profile.id, sync, meta));
    actions.append(sync);
    for (const engine of ["sing-box", "mihomo"]) {
      const validate = document.createElement("button");
      validate.type = "button";
      validate.className = "small-button";
      validate.textContent = "Validate " + engine;
      validate.addEventListener("click", () => validateSubscriptionConfig(profile.id, engine, validate, meta));
      actions.append(validate);
      const start = document.createElement("button");
      start.type = "button";
      start.className = "small-button";
      start.textContent = "Start & route browser (" + engine + ")";
      start.addEventListener("click", () => startSubscriptionEngine(profile.id, engine, start, meta));
      actions.append(start);
    }
    const verify = document.createElement("button");
    verify.type = "button";
    verify.className = "small-button";
    verify.textContent = "Verify proxy egress";
    verify.addEventListener("click", async () => {
      verify.disabled = true;
      meta.textContent = "Testing TLS and HTTP egress through the local proxy…";
      try {
        const result = await chrome.runtime.sendMessage({ type: "MIKAN_NATIVE_VERIFY_EGRESS" });
        if (!result?.ok || !result.verified) throw new Error(result?.code || result?.error || "egress_failed");
        meta.textContent = "Fixed HTTPS destination responded through the local proxy. This does not identify the selected upstream outbound or prove all browser traffic is tunnelled.";
      } catch (error) {
        meta.textContent = "Proxy egress not verified: " + (error.message || "check failed");
      } finally {
        verify.disabled = false;
      }
    });
    actions.append(verify);
    const stop = document.createElement("button");
    stop.type = "button";
    stop.className = "small-button danger";
    stop.textContent = "Stop engine";
    stop.addEventListener("click", () => stopLocalEngine(stop, meta));
    actions.append(stop);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "small-button danger";
    remove.textContent = "Remove";
    remove.addEventListener("click", async () => {
      const latest = await readState();
      const profiles = latest.profiles.filter(item => item.id !== profile.id);
      const subscriptions = { ...latest.subscriptions };
      delete subscriptions[profile.id];
      const activeProfileId = latest.activeProfileId === profile.id ? (profiles[0]?.id ?? null) : latest.activeProfileId;
      await chrome.storage.local.set({ profiles, subscriptions, activeProfileId });
      await renderProfiles();
      await renderSubscriptions();
    });
    actions.append(remove);
    row.append(details, actions);
    subscriptionList.append(row);
  }
}

const initial = await readState();
languagePreference.value = ["system", "en", "ru", "nl"].includes(initial.settings.language) ? initial.settings.language : "system";
await applyTranslations();
languagePreference.addEventListener("change", async () => {
  await setLanguagePreference(languagePreference.value);
  await applyTranslations();
});
toggle.checked = Boolean(initial.settings.nativeHostEnabled);
await renderProfiles();
await renderSubscriptions();

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = document.getElementById("profileName").value.trim();
  const note = document.getElementById("profileNote").value.trim();
  const type = document.getElementById("profileType").value;
  if (!name) {
    formMessage.textContent = "Enter a profile name.";
    return;
  }
  const state = await readState();
  if (state.profiles.some(profile => profile.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    formMessage.textContent = "A profile with this name already exists.";
    return;
  }
  const profile = { id: crypto.randomUUID(), name, type, note, createdAt: new Date().toISOString() };
  const profiles = [...state.profiles, profile];
  await saveProfiles(profiles, state.activeProfileId ?? profile.id);
  form.reset();
  formMessage.textContent = "Profile added on this device.";
  await renderSubscriptions();
});

subscriptionForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = document.getElementById("importSubscriptionButton");
  const name = document.getElementById("subscriptionName").value.trim();
  const rawUrl = document.getElementById("subscriptionUrl").value.trim();
  if (!name || !rawUrl) {
    subscriptionMessage.textContent = "Enter a display name and subscription URL.";
    return;
  }
  button.disabled = true;
  subscriptionMessage.textContent = "Requesting host permission and checking subscription…";
  try {
    const url = validateSubscriptionUrl(rawUrl);
    const originPattern = "https://" + url.hostname + "/*";
    const granted = await chrome.permissions.request({ origins: [originPattern] });
    if (!granted) throw new Error("Permission to access this subscription host was not granted.");
    const state = await readState();
    if (state.profiles.some(profile => profile.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      throw new Error("A profile with this name already exists.");
    }
    const metadata = await fetchSubscription(url);
    const profile = { id: crypto.randomUUID(), name, type: "subscription", note: "", createdAt: new Date().toISOString() };
    await chrome.storage.local.set({
      profiles: [...state.profiles, profile],
      activeProfileId: state.activeProfileId ?? profile.id,
      subscriptions: { ...state.subscriptions, [profile.id]: { url: rawUrl, ...metadata } }
    });
    subscriptionForm.reset();
    subscriptionMessage.textContent = "Subscription imported and parsed (" + metadata.format + ", " + metadata.serverCount + " servers). Connection is not enabled yet.";
    await renderProfiles();
    await renderSubscriptions();
  } catch (error) {
    subscriptionMessage.textContent = error.message || "Subscription import failed.";
  } finally {
    button.disabled = false;
  }
});

document.getElementById("saveButton").addEventListener("click", async () => {
  const current = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({
    settings: { ...(current.settings ?? {}), nativeHostEnabled: toggle.checked }
  });
  message.textContent = "Settings saved.";
});

document.getElementById("testCompanionButton").addEventListener("click", async () => {
  const button = document.getElementById("testCompanionButton");
  const status = document.getElementById("companionMessage");
  button.disabled = true;
  status.textContent = "Checking local companion…";
  try {
    const result = await chrome.runtime.sendMessage({ type: "MIKAN_NATIVE_PING" });
    status.textContent = result?.ok
      ? "Companion reachable (version " + String(result.hostVersion ?? "unknown") + ")."
      : (result?.error ?? "Companion unavailable.");
  } catch {
    status.textContent = "Could not contact the extension service worker.";
  } finally {
    button.disabled = false;
  }
});
