import assert from "node:assert/strict";
import test from "node:test";
import { ago, episodeTag, fullDate, timelineParts, watchCardTag, watchLabel, watchTitle } from "./format.js";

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

test("episodeTag: 第 9 集 / E9, nothing for films", () => {
  assert.deepEqual(episodeTag(9), { zh: "第 9 集", en: "E9" });
  assert.deepEqual(episodeTag(0), { zh: "第 0 集", en: "E0" });
  assert.equal(episodeTag(null), null);
  assert.equal(episodeTag(undefined), null);
});
test("watchTitle: the season joins the show's name in both languages", () => {
  const show = { title_zh: "迷宫饭", title_en: "Delicious in Dungeon" };
  assert.deepEqual(watchTitle({ ...show, season: 2 }), { zh: "迷宫饭 第二季", en: "Delicious in Dungeon Season 2" });
  assert.deepEqual(watchTitle({ ...show, season: 10 }).zh, "迷宫饭 第十季");
  assert.deepEqual(watchTitle({ ...show, season: 23 }).zh, "迷宫饭 第二十三季");
  assert.deepEqual(watchTitle({ ...show, season: 0 }), { zh: "迷宫饭 特别篇", en: "Delicious in Dungeon Specials" });
  assert.deepEqual(watchTitle({ ...show, season: null }), { zh: "迷宫饭", en: "Delicious in Dungeon" });
  assert.deepEqual(watchTitle({ title_zh: "迷宫饭", title_en: null, season: 2 }), { zh: "迷宫饭 第二季", en: null });
});

test("watchLabel: finished, watching, and entries from before status existed", () => {
  assert.deepEqual(watchLabel("finished"), { zh: "看完了", en: "Finished" });
  assert.deepEqual(watchLabel("watching"), { zh: "在看", en: "Watching" });
  assert.deepEqual(watchLabel(undefined), { zh: "在看", en: "Watching" });
});

test("watchCardTag: the episode only on a thought while watching", () => {
  const show = { season: 2, episode: 7, comment_zh: null, comment_en: null };
  assert.equal(watchCardTag({ ...show, status: "watching" }), null);
  assert.deepEqual(watchCardTag({ ...show, status: "watching", comment_zh: "好看" }), { zh: "第 7 集", en: "E7" });
  assert.deepEqual(watchCardTag({ ...show, comment_zh: "好看" }), { zh: "第 7 集", en: "E7" });
  assert.equal(watchCardTag({ ...show, status: "finished", comment_zh: "好看" }), null);
  assert.equal(watchCardTag({ ...show, status: "watching", comment_en: "Nice" }), null);
});
