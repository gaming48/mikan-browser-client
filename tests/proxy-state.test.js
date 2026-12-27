import test from "node:test";
import assert from "node:assert/strict";
import {
  sameProxyValue,
  createProxyRestoreState,
  shouldRestoreProxy,
  getProxyRestoreOperation
} from "../extension/shared/proxy-state.js";

const endpoint = { host: "127.0.0.1", port: 1080, scheme: "socks5" };
const appliedValue = {
  mode: "fixed_servers",
  rules: { singleProxy: { ...endpoint }, bypassList: ["<local>"] }
};

test("proxy value comparison requires exact loopback endpoint", () => {
  assert.equal(sameProxyValue(appliedValue, endpoint), true);
  assert.equal(sameProxyValue(appliedValue, { ...endpoint, port: 1081 }), false);
  assert.equal(sameProxyValue({ mode: "system" }, endpoint), false);
});

test("extension-owned previous setting is restored exactly", () => {
  const previous = { mode: "pac_script", pacScript: { url: "https://proxy.example/pac.js" } };
  const restore = createProxyRestoreState("controlled_by_this_extension", previous, endpoint);
  assert.equal(restore.restoreWithSet, true);
  assert.deepEqual(getProxyRestoreOperation(restore), { type: "set", value: previous });
  assert.equal(shouldRestoreProxy({ levelOfControl: "controlled_by_this_extension", value: appliedValue }, restore), true);
});

test("lower-priority settings are restored by clearing extension control", () => {
  const restore = createProxyRestoreState("controllable_by_this_extension", { mode: "system" }, endpoint);
  assert.equal(restore.previousValue, null);
  assert.deepEqual(getProxyRestoreOperation(restore), { type: "clear" });
});

test("cleanup does not overwrite a setting taken over by another controller", () => {
  const restore = createProxyRestoreState("controllable_by_this_extension", null, endpoint);
  assert.equal(shouldRestoreProxy({ levelOfControl: "controlled_by_policy", value: appliedValue }, restore), false);
  assert.equal(shouldRestoreProxy({ levelOfControl: "controlled_by_this_extension", value: { mode: "system" } }, restore), false);
});
