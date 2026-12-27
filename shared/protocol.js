export const MESSAGE = Object.freeze({
  GET_STATE: "MIKAN_GET_STATE",
  NATIVE_STATUS: "MIKAN_NATIVE_STATUS",
  NATIVE_CONNECT: "MIKAN_NATIVE_CONNECT",
  NATIVE_DISCONNECT: "MIKAN_NATIVE_DISCONNECT"
});

export const CONNECTION_STATUS = Object.freeze({
  DISCONNECTED: "disconnected",
  CONNECTING: "connecting",
  CONNECTED: "connected",
  ERROR: "error"
});

/**
 * Native companion messages are versioned. Validate all incoming data at the
 * boundary; never trust profile names, traffic counters, or status strings.
 */
export const NATIVE_PROTOCOL_VERSION = 1;