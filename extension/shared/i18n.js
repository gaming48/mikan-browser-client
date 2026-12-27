const messages = {
  en: {
    "app.noProfiles":"No profiles yet. Add one below to get started.",
    "app.active":"Active",
    "app.setActive":"Set active",
    "app.remove":"Remove",
    "app.noSubscriptions":"No imported subscriptions yet.",
    "app.syncChecking":"Checking Mikan for changes…",
    "app.syncUpdating":"Servers changed. Updating subscription…",
    "app.syncDone":"Servers and account status synchronized.",
    "app.syncNoChanges":"No server changes. Account status updated.",
    "app.validatingFetch":"Fetching {engine} configuration for temporary validation…",
    "app.validatingLocal":"Configuration fetched. Asking the local {engine} binary to validate it…",
    "app.fetchingEngine":"Fetching {engine} configuration…",
    "app.startingEngine":"Validating and starting {engine} locally…",
    "app.engineStopped":"Engine stopped.",
    "app.stoppingEngine":"Stopping local engine…",
    "app.refreshing":"Refreshing…",
    "app.updatedNow":"Updated just now.",
    "app.refresh":"Refresh",
    "app.syncMikan":"Sync Mikan",
    "app.validateEngine":"Validate {engine}",
    "app.startBrowser":"Start & route browser ({engine})",
    "app.stopEngine":"Stop engine",
    "app.viewServers":"View servers ({count})",
    "app.enterProfileName":"Enter a profile name.",
    "app.profileAdded":"Profile added on this device.",
    "app.enterSubscriptionDetails":"Enter a display name and subscription URL.",
    "app.importChecking":"Requesting host permission and checking subscription…",
    "app.browserClient":"BROWSER CLIENT","app.localEngines":"Local engines","app.trafficUsed":"Traffic used","app.manageConnection":"Manage connection","app.settings":"Settings","app.profiles":"Profiles & settings","app.yourClient":"YOUR CLIENT",
    "app.connectionProfiles":"Connection profiles","app.manageProfiles":"Manage local profiles and choose which one is active.","app.profileName":"Profile name","app.profileType":"Profile type","app.manualProfile":"Manual profile","app.note":"Note","app.addProfile":"Add profile","app.subscription":"Subscription","app.importDescription":"Import an HTTPS subscription URL and read the metadata provided by your panel.","app.displayName":"Display name","app.subscriptionUrl":"Subscription URL","app.import":"Import subscription",
    "app.companion":"Local companion connection","app.companionDescription":"Test whether the separately installed Native Messaging host can be reached. This does not start a VPN connection.","app.testCompanion":"Test local companion","app.language":"Language","app.languageSystem":"System default","app.languageHelp":"Automatically follows your browser or operating-system language unless you choose a language here.","app.save":"Save settings","app.saved":"Settings saved.","app.companionChecking":"Checking local companion…","app.companionReachable":"Companion reachable (version {version}).","app.companionUnavailable":"Companion unavailable.",
    "popup.checking":"Checking status…","popup.noProfile":"No active profile","popup.noProfileSelected":"No active profile selected","popup.noEngineInfo":"No engine information available.","popup.detected":"Detected · version not verified","popup.notFound":"Not found","popup.connected":"Connected","popup.connecting":"Connecting","popup.disconnected":"Disconnected","popup.connectionError":"Connection error","popup.unsupported":"Tunnel control unavailable","popup.engineRunning":"Engine process running · browser proxy not active","popup.proxyActive":"Chrome HTTP(S) proxy active · upstream unverified","popup.proxyError":"Chrome proxy error · direct fallback possible","popup.statusUnavailable":"Status unavailable","popup.companionUnavailable":"Companion unavailable · proxy state unverified","popup.installCompanion":"Install and register the local companion to detect engines.","popup.companionUnreachable":"Local companion could not be reached. No tunnel is active.","popup.companionQueryFailed":"Could not query the local companion. Tunnel state is not verified.",
    "app.heroTitle":"Your connection,",
    "app.heroSubtitle":"under control.",
    "popup.reachable":"Reachable",
    "popup.engineChecking":"Checking…",
    "popup.engineAvailability":"Checking availability…",
    "popup.engineFootnote":"Detection does not verify engine versions or mean a tunnel is active.",
    "popup.notLinked":"Not linked",
    "app.manageProfilesHelp":"Manage local profiles and choose which one is active.",
    "app.profileNamePlaceholder":"e.g. Personal",
    "app.noteOptional":"(optional)",
    "app.notePlaceholder":"Short description",
    "app.addProfile":"Add profile",
    "app.subscriptionTitle":"Mikan subscription",
    "app.displayName":"Display name",
    "app.displayNamePlaceholder":"e.g. My Mikan",
    "app.import":"Import subscription",
    "app.companionIntegration":"Local companion integration",
    "app.companionIntegrationHelp":"Enable the bridge to a separately installed local companion.",
    "app.companionTestHelp":"Test whether the separately installed Native Messaging host can be reached. This does not start a VPN connection.",
    "app.testCompanion":"Test local companion",
    "app.save":"Save settings",
    "app.errorTimeout":"Configuration request timed out.",
    "app.errorValidation":"Configuration validation failed.",
    "app.errorStart":"Engine start failed.",
    "app.errorStop":"Engine stop failed; process state is not confirmed.",
    "app.proxyReady":"Local proxy listener is ready. Chrome HTTP/HTTPS/FTP requests are routed through it; other protocols may go direct. Incognito windows may inherit this setting. Remote-server reachability is not verified. OS proxy and routes were not changed.",
    "app.verifyButton":"Verify proxy egress",
    "app.verifyTesting":"Testing TLS and HTTP egress through the local proxy…",
    "app.verifySuccess":"Fixed HTTPS destination responded through the local proxy. This does not identify the selected upstream outbound or prove all browser traffic is tunnelled.",
    "app.verifyFailed":"Proxy egress not verified: {error}",
    "app.companionChecking":"Checking local companion…",
    "app.companionReachable":"Companion reachable (version {version}).",
    "app.companionUnavailable":"Companion unavailable.",
    "app.serviceWorkerError":"Could not contact the extension service worker.",
    "app.importSuccess":"Subscription imported and parsed ({format}, {count} servers). Connection is not enabled yet.",
    "app.profileExists":"A profile with this name already exists.",
    "app.lastChecked":"Last checked:",
    "app.notChecked":"Not checked",
    "app.traffic":"Traffic:",
    "app.expires":"Expires:",
    "app.devices":"Devices:",
    "app.engineScreening":"Engine screening:",
    "app.protocolsRecognized":"protocols recognized",
    "app.backgroundSync":"Background sync:",
  },
  ru: {
    "app.noProfiles":"Профилей пока нет. Добавьте первый ниже.",
    "app.active":"Активен",
    "app.setActive":"Сделать активным",
    "app.remove":"Удалить",
    "app.noSubscriptions":"Импортированных подписок пока нет.",
    "app.syncChecking":"Проверка обновлений Mikan…",
    "app.syncUpdating":"Серверы изменились. Обновление подписки…",
    "app.syncDone":"Серверы и состояние аккаунта синхронизированы.",
    "app.syncNoChanges":"Изменений серверов нет. Состояние аккаунта обновлено.",
    "app.validatingFetch":"Загрузка конфигурации {engine} для предварительной проверки…",
    "app.validatingLocal":"Конфигурация загружена. Локальный движок {engine} проверяет её…",
    "app.fetchingEngine":"Загрузка конфигурации {engine}…",
    "app.startingEngine":"Проверка и локальный запуск {engine}…",
    "app.engineStopped":"Движок остановлен.",
    "app.stoppingEngine":"Остановка локального движка…",
    "app.refreshing":"Обновление…",
    "app.updatedNow":"Только что обновлено.",
    "app.refresh":"Обновить",
    "app.syncMikan":"Синхронизировать Mikan",
    "app.validateEngine":"Проверить {engine}",
    "app.startBrowser":"Запустить и направить браузер ({engine})",
    "app.stopEngine":"Остановить движок",
    "app.viewServers":"Показать серверы ({count})",
    "app.enterProfileName":"Введите название профиля.",
    "app.profileAdded":"Профиль добавлен на этом устройстве.",
    "app.enterSubscriptionDetails":"Введите отображаемое имя и ссылку подписки.",
    "app.importChecking":"Запрос разрешения для узла и проверка подписки…",
    "app.browserClient":"КЛИЕНТ ДЛЯ БРАУЗЕРА","app.localEngines":"Локальные движки","app.trafficUsed":"Использовано трафика","app.manageConnection":"Управление подключением","app.settings":"Настройки","app.profiles":"Профили и настройки","app.yourClient":"ВАШ КЛИЕНТ",
    "app.connectionProfiles":"Профили подключений","app.manageProfiles":"Управляйте локальными профилями и выбирайте активный.","app.profileName":"Название профиля","app.profileType":"Тип профиля","app.manualProfile":"Ручной профиль","app.note":"Заметка","app.addProfile":"Добавить профиль","app.subscription":"Подписка","app.importDescription":"Импортируйте HTTPS-ссылку подписки и просматривайте данные панели.","app.displayName":"Отображаемое имя","app.subscriptionUrl":"Ссылка подписки","app.import":"Импортировать подписку",
    "app.companion":"Подключение локального компонента","app.companionDescription":"Проверка связи с отдельно установленным Native Messaging host. VPN-подключение не запускается.","app.testCompanion":"Проверить локальный компонент","app.language":"Язык","app.languageSystem":"Как в системе","app.languageHelp":"Автоматически использует язык браузера или системы, пока вы не выберете язык вручную.","app.save":"Сохранить настройки","app.saved":"Настройки сохранены.","app.companionChecking":"Проверка локального компонента…","app.companionReachable":"Локальный компонент доступен (версия {version}).","app.companionUnavailable":"Локальный компонент недоступен.",
    "popup.checking":"Проверка состояния…","popup.noProfile":"Нет активного профиля","popup.noProfileSelected":"Активный профиль не выбран","popup.noEngineInfo":"Нет данных о движках.","popup.detected":"Обнаружен · версия не проверена","popup.notFound":"Не найден","popup.connected":"Подключено","popup.connecting":"Подключение","popup.disconnected":"Отключено","popup.connectionError":"Ошибка подключения","popup.unsupported":"Управление туннелем недоступно","popup.engineRunning":"Процесс движка запущен · прокси браузера не активен","popup.proxyActive":"Прокси Chrome HTTP(S) активен · удалённый узел не проверен","popup.proxyError":"Ошибка прокси Chrome · возможен прямой доступ","popup.statusUnavailable":"Состояние недоступно","popup.companionUnavailable":"Локальный компонент недоступен · состояние прокси не проверено","popup.installCompanion":"Установите и зарегистрируйте локальный компонент для обнаружения движков.","popup.companionUnreachable":"Не удалось связаться с локальным компонентом. Туннель не активен.","popup.companionQueryFailed":"Не удалось запросить состояние локального компонента. Состояние туннеля не проверено.",
    "app.heroTitle":"Ваше подключение —",
    "app.heroSubtitle":"под контролем.",
    "popup.reachable":"Доступен",
    "popup.engineChecking":"Проверка…",
    "popup.engineAvailability":"Проверка доступности…",
    "popup.engineFootnote":"Обнаружение не проверяет версии движков и не означает, что туннель активен.",
    "popup.notLinked":"Не подключено",
    "app.manageProfilesHelp":"Управляйте локальными профилями и выбирайте активный.",
    "app.profileNamePlaceholder":"Например, личный",
    "app.noteOptional":"(необязательно)",
    "app.notePlaceholder":"Краткое описание",
    "app.addProfile":"Добавить профиль",
    "app.subscriptionTitle":"Подписка Mikan",
    "app.displayName":"Отображаемое имя",
    "app.displayNamePlaceholder":"Например, Мой Mikan",
    "app.import":"Импортировать подписку",
    "app.companionIntegration":"Интеграция локального компонента",
    "app.companionIntegrationHelp":"Включить взаимодействие с отдельно установленным локальным компонентом.",
    "app.companionTestHelp":"Проверка связи с отдельно установленным Native Messaging host. VPN-подключение не запускается.",
    "app.testCompanion":"Проверить локальный компонент",
    "app.save":"Сохранить настройки",
    "app.errorTimeout":"Время ожидания ответа конфигурации истекло.",
    "app.errorValidation":"Не удалось проверить конфигурацию.",
    "app.errorStart":"Не удалось запустить движок.",
    "app.errorStop":"Не удалось подтвердить остановку движка.",
    "app.proxyReady":"Локальный прокси запущен. HTTP/HTTPS/FTP-запросы Chrome направляются через него; другие протоколы могут идти напрямую. Режим инкогнито может использовать эти настройки. Доступность удалённого сервера не проверена. Системный прокси и маршруты Windows не изменялись.",
    "app.verifyButton":"Проверить выход через прокси",
    "app.verifyTesting":"Проверка TLS и HTTP через локальный прокси…",
    "app.verifySuccess":"HTTPS-узел ответил через локальный прокси. Это не определяет выбранный удалённый узел и не доказывает, что весь трафик браузера проходит через туннель.",
    "app.verifyFailed":"Выход через прокси не подтверждён: {error}",
    "app.companionChecking":"Проверка локального компонента…",
    "app.companionReachable":"Локальный компонент доступен (версия {version}).",
    "app.companionUnavailable":"Локальный компонент недоступен.",
    "app.serviceWorkerError":"Не удалось связаться с фоновым процессом расширения.",
    "app.importSuccess":"Подписка импортирована и обработана ({format}, серверов: {count}). Подключение ещё не включено.",
    "app.profileExists":"Профиль с таким названием уже существует.",
    "app.lastChecked":"Последняя проверка:",
    "app.notChecked":"Не проверено",
    "app.traffic":"Трафик:",
    "app.expires":"Истекает:",
    "app.devices":"Устройства:",
    "app.engineScreening":"Проверка совместимости движка:",
    "app.protocolsRecognized":"распознанных протоколов",
    "app.backgroundSync":"Фоновая синхронизация:",
  },
};;
const supported = new Set(Object.keys(messages));
export function detectSystemLanguage() {
  const candidates = Array.isArray(navigator.languages) && navigator.languages.length ? navigator.languages : [navigator.language];
  for (const candidate of candidates) {
    const base = String(candidate || "").toLowerCase().replace(/_/g, "-").split("-")[0];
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
