import test from "node:test";
import assert from "node:assert/strict";
import { assessEngineCompatibility } from "../extension/shared/engine-compat.js";

test("marks common parsed protocols as preliminary candidates", () => {
  const result = assessEngineCompatibility("uri", [
    { type: "vless" }, { type: "trojan" }, { type: "shadowsocks" }
  ]);
  assert.equal(result.status, "candidate");
  assert.equal(result.supportedServers, 3);
  assert.equal(result.engines["sing-box"].supported, true);
  assert.equal(result.engines.mihomo.supported, true);
});

test("reports unsupported protocols per engine without hiding partial support", () => {
  const result = assessEngineCompatibility("clash-yaml", [
    { type: "vless" }, { type: "hysteria2" }
  ]);
  assert.equal(result.status, "partial");
  assert.deepEqual(result.engines["sing-box"].unsupportedTypes, ["hysteria2"]);
  assert.deepEqual(result.engines.mihomo.unsupportedTypes, ["hysteria2"]);
});

test("rejects unknown formats and empty server lists", () => {
  assert.equal(assessEngineCompatibility("unknown", [{ type: "vless" }]).status, "unsupported");
  assert.equal(assessEngineCompatibility("uri", []).status, "unsupported");
});
