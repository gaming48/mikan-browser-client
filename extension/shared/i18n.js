const messages = {
  en: {
    "app.browserClient": "BROWSER CLIENT", "app.localEngines": "Local engines", "app.trafficUsed": "Traffic used", "app.manageConnection": "Manage connection", "app.settings": "Settings", "app.profiles": "Profiles & settings", "app.yourClient": "YOUR CLIENT",
    "app.connectionProfiles": "Connection profiles", "app.manageProfiles": "Manage local profiles and choose which one is active.",
    "app.profileName": "Profile name", "app.profileType": "Profile type", "app.manualProfile": "Manual profile",
    "app.note": "Note", "app.addProfile": "Add profile", "app.subscription": "Mikan subscription",
    "app.importDescription": "Import an HTTPS subscription URL and read the metadata provided by your panel.",
    "app.displayName": "Display name", "app.subscriptionUrl": "Subscription URL", "app.import": "Import subscription",
    "app.companion": "Local companion connection", "app.companionDescription": "Test whether the separately installed Native Messaging host can be reached. This does not start a VPN connection.",
    "app.testCompanion": "Test local companion", "app.language": "Language", "app.languageSystem": "System default",
    "app.languageHelp": "Automatically follows your browser or operating-system language unless you choose a language here.",
    "app.save": "Save settings", "app.saved": "Settings saved.", "app.companionChecking": "Checking local companion…",
    "app.companionReachable": "Companion reachable (version {version}).", "app.companionUnavailable": "Companion unavailable."
  },
  ru: {
    "app.browserClient": "КЛИЕНТ ДЛЯ БРАУЗЕРА", "app.localEngines": "Локальные движки", "app.trafficUsed": "Использовано трафика", "app.manageConnection": "Управление подключением", "app.settings": "Настройки", "app.profiles": "Профили и настройки", "app.yourClient": "ВАШ КЛИЕНТ",
    "app.connectionProfiles": "Профили подключений", "app.manageProfiles": "Управляйте локальными профилями и выбирайте активный.",
    "app.profileName": "Название профиля", "app.profileType": "Тип профиля", "app.manualProfile": "Ручной профиль",
    "app.note": "Заметка", "app.addProfile": "Добавить профиль", "app.subscription": "Подписка Mikan",
    "app.importDescription": "Импортируйте HTTPS-ссылку подписки и просматривайте данные панели.",
    "app.displayName": "Отображаемое имя", "app.subscriptionUrl": "Ссылка подписки", "app.import": "Импортировать подписку",
    "app.companion": "Подключение локального компонента", "app.companionDescription": "Проверка связи с отдельно установленным Native Messaging host. VPN-подключение не запускается.",
    "app.testCompanion": "Проверить локальный компонент", "app.language": "Язык", "app.languageSystem": "Как в системе",
    "app.languageHelp": "Автоматически использует язык браузера или системы, пока вы не выберете язык вручную.",
    "app.save": "Сохранить настройки", "app.saved": "Настройки сохранены.", "app.companionChecking": "Проверка локального компонента…",
    "app.companionReachable": "Локальный компонент доступен (версия {version}).", "app.companionUnavailable": "Локальный компонент недоступен."
  },
  nl: {
    "app.browserClient": "BROWSERCLIENT", "app.localEngines": "Lokale engines", "app.trafficUsed": "Gebruikt verkeer", "app.manageConnection": "Verbinding beheren", "app.settings": "Instellingen", "app.profiles": "Profielen en instellingen", "app.yourClient": "UW CLIENT",
    "app.connectionProfiles": "Verbindingsprofielen", "app.manageProfiles": "Beheer lokale profielen en kies het actieve profiel.",
    "app.profileName": "Profielnaam", "app.profileType": "Profieltype", "app.manualProfile": "Handmatig profiel",
    "app.note": "Notitie", "app.addProfile": "Profiel toevoegen", "app.subscription": "Mikan-abonnement",
    "app.importDescription": "Importeer een HTTPS-abonnementslink en bekijk de gegevens van uw paneel.",
    "app.displayName": "Weergavenaam", "app.subscriptionUrl": "Abonnementslink", "app.import": "Abonnement importeren",
    "app.companion": "Lokale companion-verbinding", "app.companionDescription": "Test of de afzonderlijk geïnstalleerde Native Messaging-host bereikbaar is. Er wordt geen VPN-verbinding gestart.",
    "app.testCompanion": "Lokale companion testen", "app.language": "Taal", "app.languageSystem": "Systeemstandaard",
    "app.languageHelp": "Volgt automatisch de browser- of systeemtaal, tenzij u hier een taal kiest.",
    "app.save": "Instellingen opslaan", "app.saved": "Instellingen opgeslagen.", "app.companionChecking": "Lokale companion controleren…",
    "app.companionReachable": "Companion bereikbaar (versie {version}).", "app.companionUnavailable": "Companion niet bereikbaar."
  }
};
const supported = new Set(Object.keys(messages));
export function detectSystemLanguage() {
  const candidates = Array.isArray(navigator.languages) ? navigator.languages : [navigator.language];
  for (const candidate of candidates) {
    const base = String(candidate || "").toLowerCase().split("-")[0];
    if (supported.has(base)) return base;
  }
  return "en";
}
export async function getLanguage() {
  const { settings = {} } = await chrome.storage.local.get("settings");
  return settings.language === "system" || !supported.has(settings.language) ? detectSystemLanguage() : settings.language;
}
export async function setLanguagePreference(language) {
  if (language !== "system" && !supported.has(language)) throw new Error("Unsupported language");
  const { settings = {} } = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({ settings: { ...settings, language } });
}
export async function applyTranslations(root = document) {
  const language = await getLanguage();
  const dictionary = messages[language] || messages.en;
  root.querySelectorAll("[data-i18n]").forEach(node => {
    const value = dictionary[node.dataset.i18n] || messages.en[node.dataset.i18n];
    if (value) node.textContent = value;
  });
  root.querySelectorAll("[data-i18n-placeholder]").forEach(node => {
    const value = dictionary[node.dataset.i18nPlaceholder] || messages.en[node.dataset.i18nPlaceholder];
    if (value) node.setAttribute("placeholder", value);
  });
  root.documentElement?.setAttribute("lang", language);
  return language;
}
export function translate(key, language, variables = {}) {
  let value = messages[language]?.[key] || messages.en[key] || key;
  for (const [name, replacement] of Object.entries(variables)) value = value.replaceAll("{" + name + "}", String(replacement));
  return value;
}
