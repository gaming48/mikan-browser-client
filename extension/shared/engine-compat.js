const ENGINE_PROTOCOLS = Object.freeze({
  "sing-box": new Set(["vless", "vmess", "trojan", "shadowsocks", "socks", "http"]),
  "mihomo": new Set(["vless", "vmess", "trojan", "ss", "shadowsocks", "socks", "http"])
});

const SUPPORTED_FORMATS = new Set(["sing-box", "xray", "clash-json", "clash-yaml", "uri", "uri-base64"]);

export function assessEngineCompatibility(format, servers) {
  if (!SUPPORTED_FORMATS.has(format) || !Array.isArray(servers) || servers.length === 0) {
    return {
      status: "unsupported",
      supportedServers: 0,
      unsupportedServers: Array.isArray(servers) ? servers.length : 0,
      engines: {
        "sing-box": { supported: false, unsupportedTypes: [] },
        "mihomo": { supported: false, unsupportedTypes: [] }
      },
      note: "The subscription format or server list is not recognized."
    };
  }

  const engines = {};
  for (const engine of Object.keys(ENGINE_PROTOCOLS)) {
    const unsupportedTypes = [...new Set(servers
      .map(server => String(server?.type ?? "").toLowerCase())
      .filter(type => !ENGINE_PROTOCOLS[engine].has(type)))].sort();
    engines[engine] = {
      supported: unsupportedTypes.length === 0,
      unsupportedTypes
    };
  }
  const supportedServers = servers.filter(server =>
    Object.values(ENGINE_PROTOCOLS).some(protocols => protocols.has(String(server?.type ?? "").toLowerCase()))
  ).length;
  const unsupportedServers = servers.length - supportedServers;
  const allSupported = Object.values(engines).every(engine => engine.supported);
  return {
    status: allSupported ? "candidate" : (supportedServers ? "partial" : "unsupported"),
    supportedServers,
    unsupportedServers,
    engines,
    note: "Preliminary protocol screening only; not an engine configuration validation."
  };
}
