import { applyTranslations } from "./shared/i18n.js";
const $ = (id) => document.getElementById(id);

function renderEngines(engines = []) {
  const list = $("engineList");
  list.replaceChildren();
  if (!engines.length) {
    const item = document.createElement("li");
    item.textContent = "No engine information available.";
    list.append(item);
    return;
  }
  for (const engine of engines) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = engine.name;
    const state = document.createElement("span");
    state.className = engine.available ? "engine-found" : "engine-missing";
    state.textContent = engine.available ? "Detected · version not verified" : "Not found";
    item.append(name, state);
    list.append(item);
  }
}

async function loadState() {
  const response = await chrome.runtime.sendMessage({ type: "MIKAN_GET_STATE" });
  if (!response?.ok) throw new Error(response?.error ?? "Unable to load extension state");
  const state = response.connectionState;
  const activeProfile = response.profiles.find(profile => profile.id === response.activeProfileId);
  const labels = { connected: "Connected", connecting: "Connecting", disconnected: "Disconnected", error: "Connection error", unsupported: "Tunnel control unavailable", engine_running: "Engine process running · browser proxy not active", browser_proxy_active: "Chrome HTTP(S) proxy active · upstream unverified", proxy_error: "Chrome proxy error · direct fallback possible" };
  $("statusText").textContent = labels[state.status] ?? "Status unavailable";
  $("statusDot").classList.toggle("connected", state.status === "connected");
  $("statusDot").classList.toggle("proxy-active", state.status === "browser_proxy_active");
  $("statusDot").classList.toggle("proxy-error", state.status === "proxy_error");
  $("profileName").textContent = activeProfile?.name ?? "No active profile selected";
  $("trafficUsed").textContent = state.trafficUsed ?? "—";
  $("subscriptionState").textContent = state.subscriptionState ?? "Not linked";

  try {
    const native = await chrome.runtime.sendMessage({ type: "MIKAN_NATIVE_STATUS" });
    if (!native?.ok) {
      $("companionState").textContent = "Unavailable";
      $("statusText").textContent = "Companion unavailable · proxy state unverified";
      $("statusDot").classList.remove("connected");
      $("engineList").replaceChildren();
      const item = document.createElement("li");
      item.textContent = "Install and register the local companion to detect engines.";
      $("engineList").append(item);
      $("notice").textContent = native?.error ?? "Local companion could not be reached. No tunnel is active.";
      return;
    }
    $("companionState").textContent = "Reachable";
    renderEngines(native.engines);
    if (state.status === "proxy_error") {
      $("statusText").textContent = "Chrome proxy error · direct fallback possible";
      $("statusDot").classList.remove("connected", "proxy-active");
      $("statusDot").classList.add("proxy-error");
    } else if (native.status?.status === "engine_running" && native.proxyActive === true) {
      $("statusText").textContent = "Chrome HTTP(S) proxy active · upstream unverified";
      $("statusDot").classList.remove("connected");
      $("statusDot").classList.add("proxy-active");
    } else if (native.status?.status === "engine_running") {
      $("statusText").textContent = "Engine process running · browser proxy not active";
      $("statusDot").classList.remove("connected", "proxy-active");
    } else if (native.status?.status === "stopped") {
      $("statusText").textContent = "Disconnected";
      $("statusDot").classList.remove("connected", "proxy-active");
    }
    $("notice").textContent = native.status?.message ?? "Local companion status is unavailable.";
  } catch {
    $("companionState").textContent = "Unavailable";
    $("notice").textContent = "Could not query the local companion. Tunnel state is not verified.";
  }
}

await applyTranslations();
loadState().catch((error) => {
  $("statusText").textContent = "Status unavailable";
  $("notice").textContent = error.message;
});
$("connectButton").addEventListener("click", () => chrome.runtime.openOptionsPage());
$("settingsButton").addEventListener("click", () => chrome.runtime.openOptionsPage());