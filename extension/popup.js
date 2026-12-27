const $ = (id) => document.getElementById(id);

async function loadState() {
  const response = await chrome.runtime.sendMessage({ type: "MIKAN_GET_STATE" });
  if (!response?.ok) throw new Error(response?.error ?? "Unable to load extension state");
  const state = response.connectionState;
  const activeProfile = response.profiles.find(profile => profile.id === response.activeProfileId);
  const labels = { connected: "Connected", connecting: "Connecting", disconnected: "Disconnected", error: "Connection error", unsupported: "Engine not configured" };
  $("statusText").textContent = labels[state.status] ?? "Status unavailable";
  $("statusDot").classList.toggle("connected", state.status === "connected");
  $("profileName").textContent = activeProfile?.name ?? "No active profile selected";
  $("trafficUsed").textContent = state.trafficUsed ?? "—";
  $("subscriptionState").textContent = state.subscriptionState ?? "Not linked";
  $("notice").textContent = response.settings.nativeHostEnabled
    ? "Companion preference is enabled; tunnel control is not implemented yet."
    : "A separately installed local companion is required for tunnel control.";
}
loadState().catch((error) => {
  $("statusText").textContent = "Status unavailable";
  $("notice").textContent = error.message;
});
$("settingsButton").addEventListener("click", () => chrome.runtime.openOptionsPage());