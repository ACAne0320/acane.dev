import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchPublic, isPublicHttpsUrl } from "./netguard.js";

test("netguard: blocks private, reserved and local targets", () => {
  for (const target of [
    "http://example.com/a.png",
    "https://localhost/a.png",
    "https://127.0.0.1/a.png",
    "https://0x7f000001/a.png",
    "https://2130706433/a.png",
    "https://10.1.2.3/",
    "https://172.20.0.1/",
    "https://192.168.1.10/",
    "https://169.254.169.254/latest/meta-data",
    "https://100.64.0.1/",
    "https://0.0.0.0/",
    "https://[::1]/",
    "https://[fd00::1]/",
    "https://[fe80::1]/",
    "https://[::ffff:127.0.0.1]/",
    "https://nas.local/",
    "https://router.lan/",
    "https://intranet/",
    "https://user:pass@example.com/",
    "https://example.com:8443/",
  ]) {
    assert.equal(isPublicHttpsUrl(target), false, target);
  }
  for (const target of ["https://example.com/a.png", "https://1.1.1.1/x", "https://[2606:4700::1111]/", "https://img.example.com:443/a"]) {
    assert.equal(isPublicHttpsUrl(target), true, target);
  }
});

test("netguard: redirects are re-checked and size is capped", async () => {
  const responses = {
    "https://example.com/redirect": new Response(null, { status: 302, headers: { Location: "https://127.0.0.1/secret" } }),
    "https://example.com/big": new Response(new Uint8Array(20)),
    "https://example.com/ok": new Response(new Uint8Array([1, 2, 3])),
  };
  const fetchImpl = async (target) => responses[target] ?? new Response(null, { status: 404 });
  await assert.rejects(fetchPublic("https://example.com/redirect", { maxBytes: 10, fetchImpl }), /blocked_url/);
  await assert.rejects(fetchPublic("https://example.com/big", { maxBytes: 10, fetchImpl }), /too_large/);
  assert.deepEqual([...(await fetchPublic("https://example.com/ok", { maxBytes: 10, fetchImpl }))], [1, 2, 3]);
  await assert.rejects(fetchPublic("https://example.com/missing", { maxBytes: 10, fetchImpl }), /upstream_404/);
});
