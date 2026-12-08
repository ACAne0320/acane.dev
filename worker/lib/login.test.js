import assert from "node:assert/strict";
import { test } from "node:test";
import { describeDevice, deviceLabel, loginState, newCode, randomSecret } from "./login.js";

test("loginState: pending → approved → claimed, denied, expiry", () => {
  const now = 1_000_000;
  const row = (state, expires_at = now + 1) => ({ state, expires_at });
  assert.equal(loginState(row("pending"), now), "pending");
  assert.equal(loginState(row("approved"), now), "approved");
  assert.equal(loginState(row("denied"), now), "denied");
  // A code works once, and nothing outlives its expiry.
  assert.equal(loginState(row("claimed"), now), "expired");
  assert.equal(loginState(row("pending", now), now), "expired");
  assert.equal(loginState(row("approved", now - 1), now), "expired");
  assert.equal(loginState(null, now), "expired");
});

test("codes are 6 digits; secrets are long and unique", () => {
  for (let i = 0; i < 50; i++) assert.match(newCode(), /^\d{6}$/);
  const a = randomSecret();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, randomSecret());
});

test("describeDevice reads the browser, system and place", () => {
  const request = new Request("https://acane.dev/", {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
      "CF-Connecting-IP": "203.0.113.7",
    },
  });
  Object.defineProperty(request, "cf", { value: { city: "Tokyo", country: "JP" } });
  const device = describeDevice(request);
  assert.equal(device.os, "Mac");
  assert.equal(device.browser, "Safari");
  assert.equal(device.ip, "203.0.113.7");
  assert.equal(deviceLabel(device), "Mac · Safari · Tokyo, JP");

  const chrome = describeDevice(
    new Request("https://acane.dev/", {
      headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/131.0 Mobile Safari/604.1" },
    }),
  );
  assert.equal(deviceLabel(chrome), "iPhone · Chrome");
  assert.equal(deviceLabel({}), "未知设备");
});
