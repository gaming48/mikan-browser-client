const MAX_INPUT = 2 * 1024 * 1024;
const MAX_ENTRIES = 500;

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function safeName(value, fallback) {
  return String(value ?? fallback).replace(/[\u0000-\u001f]/g, "").slice(0, 120);
}

function normalizeEntry(entry, index, fallbackType) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const server = entry.server ?? entry.address ?? entry.host;
  const port = Number(entry.server_port ?? entry.port);
  const type = String(entry.type ?? fallbackType ?? "").toLowerCase();
  if (typeof server !== "string" || !server.trim() || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return {
    id: String(index),
    name: safeName(entry.tag ?? entry.name ?? entry.remarks, type + " " + (index + 1)),
    type: safeName(type || "unknown", "unknown").toLowerCase(),
    server: server.trim().slice(0, 253),
    port
  };
}

function parseJsonConfig(text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  let format;
  let candidates = [];
  if (data && !Array.isArray(data) && Array.isArray(data.outbounds)) {
    format = "sing-box";
    candidates = data.outbounds.filter(item => !["direct", "block", "dns", "selector", "urltest"].includes(String(item?.type).toLowerCase()));
  } else if (Array.isArray(data)) {
    format = "xray";
    candidates = data.flatMap(item => Array.isArray(item?.outbounds) ? item.outbounds : [item]).filter(item => item?.settings || item?.protocol || item?.type);
  } else if (data && Array.isArray(data.proxies)) {
    format = "clash-json";
    candidates = data.proxies;
  } else {
    return null;
  }
  const entries = candidates.slice(0, MAX_ENTRIES).map((item, index) => {
    if (format === "xray") {
      const protocol = item.protocol ?? item.type ?? "unknown";
      const server = item.settings?.vnext?.[0] ?? item.settings?.servers?.[0] ?? item.settings?.address;
      return normalizeEntry({ name: item.tag, type: protocol, server: server?.address ?? server?.host, port: server?.port }, index, protocol);
    }
    return normalizeEntry(item, index);
  }).filter(Boolean);
  return { format, entries, count: entries.length };
}

function parseScalar(raw) {
  const value = raw.trim();
  if (!value) return "";
  if (value.startsWith('"') && value.endsWith('"')) {
    try { return JSON.parse(value); } catch { return value.slice(1, -1); }
  }
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  if (/^(true|false)$/i.test(value)) return value.toLowerCase() === "true";
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return value.replace(/\s+#.*$/, "").trim();
}

function parseClashYaml(text) {
  const lines = text.split(/\r?\n/);
  const marker = lines.findIndex(line => /^proxies\s*:\s*(?:#.*)?$/.test(line));
  if (marker < 0) return null;
  const items = [];
  let current = null;
  for (let i = marker + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;
    if (/^\S/.test(line)) break;
    const item = line.match(/^\s+-\s+([^:]+):\s*(.*)$/);
    if (item) {
      if (current) items.push(current);
      current = { [item[1].trim()]: parseScalar(item[2]) };
      continue;
    }
    const field = line.match(/^\s{4,}([A-Za-z0-9_-]+):\s*(.*)$/);
    if (field && current) current[field[1]] = parseScalar(field[2]);
  }
  if (current) items.push(current);
  const entries = items.slice(0, MAX_ENTRIES).map((item, index) => normalizeEntry(item, index)).filter(Boolean);
  return { format: "clash-yaml", entries, count: entries.length };
}

function parseUriLines(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!lines.length || lines.length > MAX_ENTRIES) return null;
  const entries = [];
  for (const [index, line] of lines.entries()) {
    if (/^vless:\/\//i.test(line) || /^trojan:\/\//i.test(line)) {
      try {
        const url = new URL(line);
        const type = url.protocol.slice(0, -1).toLowerCase();
        if (!url.hostname || !url.port) continue;
        entries.push({ id: String(index), name: safeName(decodeURIComponent(url.hash.slice(1)) || type + " " + (index + 1), type), type, server: url.hostname, port: Number(url.port) });
      } catch { continue; }
    } else if (/^vmess:\/\//i.test(line)) {
      try {
        const payload = JSON.parse(decodeBase64Url(line.slice(8)));
        const port = Number(payload.port);
        if (payload.add && Number.isInteger(port) && port > 0 && port <= 65535) {
          entries.push({ id: String(index), name: safeName(payload.ps, "vmess " + (index + 1)), type: "vmess", server: String(payload.add).slice(0,253), port });
        }
      } catch { continue; }
    } else if (/^ss:\/\//i.test(line)) {
      try {
        const url = new URL(line);
        let host = url.hostname, port = Number(url.port);
        if (!host) {
          const decoded = decodeBase64Url(url.pathname.slice(1));
          const match = decoded.match(/@([^:]+):(\d+)$/);
          if (match) { host = match[1]; port = Number(match[2]); }
        }
        if (host && Number.isInteger(port) && port > 0 && port <= 65535) {
          entries.push({ id: String(index), name: safeName(decodeURIComponent(url.hash.slice(1)), "ss " + (index + 1)), type: "shadowsocks", server: host, port });
        }
      } catch { continue; }
    }
  }
  return entries.length ? { format: "uri", entries, count: entries.length } : null;
}

export function parseSubscription(text) {
  if (typeof text !== "string" || !text.trim()) throw new Error("Subscription payload is empty.");
  if (new TextEncoder().encode(text).byteLength > MAX_INPUT) throw new Error("Subscription payload exceeds 2 MiB.");
  const source = text.replace(/^\uFEFF/, "").trim();
  const json = parseJsonConfig(source);
  if (json) return json;
  const yaml = parseClashYaml(source);
  if (yaml) return yaml;
  const uri = parseUriLines(source);
  if (uri) return uri;
  try {
    const decoded = decodeBase64Url(source);
    const decodedJson = parseJsonConfig(decoded);
    if (decodedJson) return decodedJson;
    const decodedUri = parseUriLines(decoded);
    if (decodedUri) return { ...decodedUri, format: "uri-base64" };
  } catch { /* Not a base64-encoded URI subscription. */ }
  throw new Error("Unsupported or unrecognized subscription format, or no valid server entries were found.");
}
