const toggle = document.getElementById("nativeHostEnabled");
const message = document.getElementById("saveMessage");
const profileList = document.getElementById("profileList");
const profileCount = document.getElementById("profileCount");
const form = document.getElementById("profileForm");
const formMessage = document.getElementById("formMessage");

const readState = async () => {
  const data = await chrome.storage.local.get(["settings", "profiles", "activeProfileId"]);
  return {
    settings: data.settings ?? { nativeHostEnabled: false },
    profiles: Array.isArray(data.profiles) ? data.profiles : [],
    activeProfileId: data.activeProfileId ?? null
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
    await saveProfiles(next, nextActive);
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

const initial = await readState();
toggle.checked = Boolean(initial.settings.nativeHostEnabled);
await renderProfiles();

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
