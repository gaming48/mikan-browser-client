import { applyTranslations, getLanguage, translate } from "./shared/i18n.js";
const $ = (id) => document.getElementById(id);
let language = "en";
const t = (key, vars) => translate(key, language, vars);

function renderEngines(engines = []) {
  const list = $("engineList");
  list.replaceChildren();
  if (!engines.length) {
    const item = document.createElement("li");
    item.textContent = t("popup.noEngineInfo");
    list.append(item);
    return;
  }
  for (const engine of engines) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = engine.name;
    const state = document.createElement("span");
    state.className = engine.available ? "engine-found" : "engine-missing";
    state.textContent = engine.available ? t("popup.detected") : t("popup.notFound");
    item.append(name, state);
    list.append(item);
  }
}

async function loadState() {
  const response = await chrome.runtime.sendMessage({ type: "MIKAN_GET_STATE" });
  if (!response?.ok) throw new Error(response?.error ?? t("popup.statusUnavailable"));
  const state = response.connectionState;
  const activeProfile = response.profiles.find(profile => profile.id === response.activeProfileId);
  const labels = {
    connected: t("popup.connected"), connecting: t("popup.connecting"),
    disconnected: t("popup.disconnected"), error: t("popup.connectionError"),
    unsupported: t("popup.unsupported"), engine_running: t("popup.engineRunning"),
    browser_proxy_active: t("popup.proxyActive"), proxy_error: t("popup.proxyError")
  };
  $("statusText").textContent = labels[state.status] ?? t("popup.statusUnavailable");
  $("statusDot").classList.toggle("connected", state.status === "connected");
  $("statusDot").classList.toggle("proxy-active", state.status === "browser_proxy_active");
  $("statusDot").classList.toggle("proxy-error", state.status === "proxy_error");
  $("profileName").textContent = activeProfile?.name ?? t("popup.noProfileSelected");
  $("trafficUsed").textContent = state.trafficUsed ?? "—";
  $("subscriptionState").textContent = state.subscriptionState ?? t("popup.noProfile");
  try {
    const native = await chrome.runtime.sendMessage({ type: "MIKAN_NATIVE_STATUS" });
    if (!native?.ok) {
      $("companionState").textContent = t("popup.companionUnavailable");
      $("statusText").textContent = t("popup.companionUnavailable");
      $("statusDot").classList.remove("connected");
      $("engineList").replaceChildren();
      const item = document.createElement("li");
      item.textContent = t("popup.installCompanion");
      $("engineList").append(item);
      $("notice").textContent = native?.error ?? t("popup.companionUnreachable");
      return;
    }
    $("companionState").textContent = t("popup.reachable");
    renderEngines(native.engines);
    if (state.status === "proxy_error") {
      $("statusText").textContent = t("popup.proxyError");
      $("statusDot").classList.remove("connected", "proxy-active");
      $("statusDot").classList.add("proxy-error");
    } else if (native.status?.status === "engine_running" && native.proxyActive === true) {
      $("statusText").textContent = t("popup.proxyActive");
      $("statusDot").classList.remove("connected");
      $("statusDot").classList.add("proxy-active");
    } else if (native.status?.status === "engine_running") {
      $("statusText").textContent = t("popup.engineRunning");
      $("statusDot").classList.remove("connected", "proxy-active");
    } else if (native.status?.status === "stopped") {
      $("statusText").textContent = t("popup.disconnected");
      $("statusDot").classList.remove("connected", "proxy-active");
    }
    $("notice").textContent = native.status?.message ?? t("popup.statusUnavailable");
  } catch {
    $("companionState").textContent = t("popup.companionUnavailable");
    $("notice").textContent = t("popup.companionQueryFailed");
  }
}

language = await applyTranslations();
await loadState().catch((error) => {
  $("statusText").textContent = t("popup.statusUnavailable");
  $("notice").textContent = error.message;
});
$("connectButton").addEventListener("click", () => chrome.runtime.openOptionsPage());
$("settingsButton").addEventListener("click", () => chrome.runtime.openOptionsPage());
