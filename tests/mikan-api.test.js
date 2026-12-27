import test from "node:test";
import assert from "node:assert/strict";
import { appEndpoint, assertAppResponseSize, normalizeAppState, parseChangesResponse } from "../extension/shared/mikan-api.js";

test("builds app API paths from token URL and strips query parameters", () => {
  const url = appEndpoint("https://sub.example.test/token?format=uri&x=1#fragment", "changes");
  assert.equal(url.href, "https://sub.example.test/token/app/changes");
});

test("validates changes response and keeps version as a string", () => {
  const result = parseChangesResponse({ changed: true, version: "1796256000123004.0f9e8d", next: 30 });
  assert.equal(result.version, "1796256000123004.0f9e8d");
  assert.equal(result.changed, true);
  assert.throws(() => parseChangesResponse({ changed: "yes", version: 42 }));
});

test("normalizes only safe account state fields", () => {
  const result = normalizeAppState({
    name: "Subscriber", state: "active", expires_at: "2027-01-01T00:00:00Z",
    traffic: { up: 100, down: 200, limit: 1000, left: 700 },
    plan: { id: 4, name: "Monthly", private_token: "do-not-copy" },
    devices: { binding: true, limit: 3, mode: "bound", list: [{ id: 99 }, { id: 100 }] },
    renew: { url: "https://sub.example.test/secret" }
  });
  assert.equal(result.state, "active");
  assert.equal(result.traffic.down, 200);
  assert.equal(result.devices.count, 2);
  assert.equal(JSON.stringify(result).includes("do-not-copy"), false);
  assert.equal(JSON.stringify(result).includes("secret"), false);
});

test("limits app API response size", () => {
  assert.throws(() => assertAppResponseSize("x".repeat(128 * 1024 + 1)));
});
