const toggle = document.getElementById("nativeHostEnabled");
const message = document.getElementById("saveMessage");
const response = await chrome.runtime.sendMessage({ type: "MIKAN_GET_STATE" });
if (response?.ok) {
  toggle.checked = Boolean(response.settings.nativeHostEnabled);
  document.getElementById("profileCount").textContent = `${response.profiles.length} profiles`;
}
document.getElementById("saveButton").addEventListener("click", async () => {
  const current = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({
    settings: { ...(current.settings ?? {}), nativeHostEnabled: toggle.checked }
  });
  message.textContent = "Settings saved.";
});