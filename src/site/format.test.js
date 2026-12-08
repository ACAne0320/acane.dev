import assert from "node:assert/strict";
import test from "node:test";
import { ago, episodeTag, fullDate, timelineParts } from "./format.js";

const tz = "Asia/Shanghai";
const now = new Date("2026-12-08T14:00:00Z"); // 22:00 in Shanghai

test("timeline dates: today, yesterday, this year, earlier years", () => {
  assert.deepEqual(timelineParts("2026-12-08T13:40:00Z", { now, timeZone: tz }), ["today", "21:40"]);
  assert.deepEqual(timelineParts("2026-12-07T15:59:00Z", { now, timeZone: tz }), ["yesterday"]);
  assert.deepEqual(timelineParts("2026-12-07T16:00:00Z", { now, timeZone: tz }), ["today", "00:00"]);
  assert.deepEqual(timelineParts("2026-12-06T10:00:00Z", { now, timeZone: tz }), ["12-06"]);
  assert.deepEqual(timelineParts("2025-12-24T10:00:00Z", { now, timeZone: tz }), ["2025", "12-24"]);
  // The cached server render never says today or yesterday.
  assert.deepEqual(timelineParts("2026-12-08T13:40:00Z", { now, timeZone: tz, relative: false }), ["12-08"]);
});

test("full dates and status ages", () => {
  assert.equal(fullDate("2026-12-08T13:40:00Z", tz), "2026-12-08 21:40");
  assert.deepEqual(ago("2026-12-08T12:00:00Z", now), { zh: "2 小时前", en: "2h ago" });
  assert.deepEqual(ago("2026-12-08T13:59:30Z", now), { zh: "刚刚", en: "just now" });
});

test("episodeTag: S2E9, a lone episode or season, nothing for films", () => {
  assert.equal(episodeTag(2, 9), "S2E9");
  assert.equal(episodeTag(null, 9), "E9");
  assert.equal(episodeTag(2, null), "S2");
  assert.equal(episodeTag(null, null), null);
  assert.equal(episodeTag(undefined, undefined), null);
});
