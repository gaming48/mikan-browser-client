import test from "node:test";
import assert from "node:assert/strict";
import { parseSubscription } from "../extension/shared/config-parser.js";

test("parses sing-box JSON and emits only non-secret server summaries", () => {
  const result = parseSubscription(JSON.stringify({ outbounds: [
    { type: "vless", tag: "Main", server: "edge.example.com", server_port: 443, uuid: "secret" },
    { type: "direct", tag: "DIRECT" }
  ] }));
  assert.equal(result.format, "sing-box");
  assert.equal(result.count, 1);
  assert.deepEqual(result.entries[0], { id: "0", name: "Main", type: "vless", server: "edge.example.com", port: 443 });
  assert.equal(JSON.stringify(result).includes("secret"), false);
});

test("parses Clash YAML proxy list", () => {
  const result = parseSubscription("proxies:\n  - name: Node A\n    type: trojan\n    server: node.example.com\n    port: 443\n");
  assert.equal(result.format, "clash-yaml");
  assert.equal(result.entries[0].name, "Node A");
  assert.equal(result.entries[0].server, "node.example.com");
});

test("parses Xray JSON array", () => {
  const result = parseSubscription(JSON.stringify([{ tag: "XR", protocol: "vmess", settings: { vnext: [{ address: "x.example.com", port: 8443, users: [{ id: "secret" }] }] } }]));
  assert.equal(result.format, "xray");
  assert.equal(result.entries[0].port, 8443);
  assert.equal(JSON.stringify(result).includes("secret"), false);
});

test("parses VLESS and Trojan URI links", () => {
  const result = parseSubscription("vless://uuid@v.example.com:443#VLESS%20Node\ntrojan://password@t.example.com:8443#Trojan");
  assert.equal(result.format, "uri");
  assert.equal(result.count, 2);
  assert.equal(result.entries[0].name, "VLESS Node");
  assert.equal(JSON.stringify(result).includes("password"), false);
});

test("parses base64-encoded URI subscriptions", () => {
  const encoded = Buffer.from("vless://uuid@edge.example.com:443#Edge").toString("base64");
  const result = parseSubscription(encoded);
  assert.equal(result.format, "uri-base64");
  assert.equal(result.entries[0].server, "edge.example.com");
});

test("rejects unknown and empty payloads", () => {
  assert.throws(() => parseSubscription("not a supported subscription"));
  assert.throws(() => parseSubscription(" "));
});
