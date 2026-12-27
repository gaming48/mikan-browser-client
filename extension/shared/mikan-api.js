const MAX_STATE_BYTES = 128 * 1024;

export function appEndpoint(subscriptionUrl, endpoint) {
  const url = new URL(subscriptionUrl);
  url.search = "";
  url.hash = "";
  url.pathname = url.pathname.replace(/\/+$/, "") + "/app/" + endpoint.replace(/^\/+/, "");
  return url;
}

export function parseChangesResponse(value) {
  if (!value || typeof value !== "object" || typeof value.changed !== "boolean" ||
      typeof value.version !== "string" || value.version.length > 64 ||
      !/^[\x20-\x7e]+$/.test(value.version)) {
    throw new Error("Mikan returned an invalid changes response.");
  }
  const next = Number(value.next);
  return { changed: value.changed, version: value.version, next: Number.isInteger(next) ? Math.max(0, Math.min(3600, next)) : 30 };
}

function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function safeText(value, max = 120) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max) : null;
}

export function normalizeAppState(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Mikan returned an invalid account state.");
  }
  const states = ["active", "expiring", "limited", "expired", "disabled"];
  const traffic = value.traffic && typeof value.traffic === "object" ? value.traffic : {};
  const plan = value.plan && typeof value.plan === "object" ? value.plan : null;
  const devices = value.devices && typeof value.devices === "object" ? value.devices : null;
  return {
    state: states.includes(value.state) ? value.state : "unknown",
    expiresAt: safeText(value.expires_at, 40),
    traffic: {
      up: finiteNumber(traffic.up),
      down: finiteNumber(traffic.down),
      limit: finiteNumber(traffic.limit),
      left: finiteNumber(traffic.left),
      extra: finiteNumber(traffic.extra)
    },
    plan: plan ? { name: safeText(plan.name) } : null,
    devices: devices ? {
      limit: finiteNumber(devices.limit),
      count: Array.isArray(devices.list) ? devices.list.length : null
    } : null
  };
}

export function assertAppResponseSize(text) {
  if (new TextEncoder().encode(text).byteLength > MAX_STATE_BYTES) {
    throw new Error("Mikan app API response exceeds 128 KiB.");
  }
  return text;
}
