import assert from "node:assert/strict";
import { test } from "node:test";
import { authenticate, sha256Hex, SESSION_COOKIE } from "./auth.js";
import { tagsForKind, tagsForPath, TAGS_BY_KIND } from "./cachetags.js";
import { decodeCursor, encodeCursor, isBefore, parseLimit } from "./cursor.js";
import { ApiError } from "./http.js";
import { expiresAt, isActive } from "./status.js";
import { assemblePage, groupImages } from "./timeline.js";
import { ulid, ULID_PATTERN } from "./ulid.js";
import { idList, oneOf, requireEnglish, text, url, validate } from "./validate.js";
import { parseYouTubeUrl } from "./youtube.js";

test("validate: required, unknown keys, lengths, null clears", () => {
  const schema = { body_zh: text(5, { required: true }), body_en: text(5), mood: oneOf(["a", "b"]) };
  assert.deepEqual(validate({ body_zh: " hi ", body_en: null }, schema), { body_zh: "hi", body_en: null });
  assert.throws(
    () => validate({}, schema),
    (e) => e instanceof ApiError && e.details.body_zh === "必填",
  );
  assert.throws(
    () => validate({ body_zh: "x", typo: 1 }, schema),
    (e) => Boolean(e.details.typo),
  );
  assert.throws(
    () => validate({ body_zh: "123456" }, schema),
    (e) => /5/.test(e.details.body_zh),
  );
  assert.throws(
    () => validate({ body_zh: "x", mood: "c" }, schema),
    (e) => Boolean(e.details.mood),
  );
  assert.throws(
    () => validate({ body_zh: "   " }, schema),
    (e) => e.details.body_zh === "不能为空",
  );
  // Length counts characters, not UTF-16 units.
  assert.deepEqual(validate({ body_zh: "😀😀😀😀😀" }, schema), { body_zh: "😀😀😀😀😀" });
});

test("validate: partial updates need at least one field and cannot null a required one", () => {
  const schema = { body_zh: text(10, { required: true }), body_en: text(10) };
  assert.deepEqual(validate({ body_en: "x" }, schema, { partial: true }), { body_en: "x" });
  assert.throws(() => validate({}, schema, { partial: true }), ApiError);
  assert.throws(
    () => validate({ body_zh: null }, schema, { partial: true }),
    (e) => Boolean(e.details.body_zh),
  );
});

test("validate: urls must be https; id lists must be distinct ULIDs", () => {
  const schema = { link: url(), ids: idList(2) };
  assert.throws(
    () => validate({ link: "http://a.com" }, schema),
    (e) => Boolean(e.details.link),
  );
  assert.throws(
    () => validate({ link: "javascript:alert(1)" }, schema),
    (e) => Boolean(e.details.link),
  );
  const a = ulid();
  assert.deepEqual(validate({ ids: [a] }, schema), { ids: [a] });
  assert.throws(
    () => validate({ ids: [a, a] }, schema),
    (e) => Boolean(e.details.ids),
  );
  assert.throws(
    () => validate({ ids: ["nope"] }, schema),
    (e) => Boolean(e.details.ids),
  );
  assert.throws(
    () => validate({ ids: [ulid(), ulid(), ulid()] }, schema),
    (e) => Boolean(e.details.ids),
  );
});

test("ulid: format and time ordering", () => {
  const a = ulid(1000);
  const b = ulid(2000);
  assert.match(a, ULID_PATTERN);
  assert.ok(a < b);
});

test("cursor: round trip, strict ordering, bad input", () => {
  const cursor = decodeCursor(encodeCursor(1700, "01ABC"));
  assert.deepEqual(cursor, { createdAt: 1700, id: "01ABC" });
  assert.equal(isBefore({ created_at: 1699, id: "ZZZ" }, cursor), true);
  assert.equal(isBefore({ created_at: 1700, id: "01ABB" }, cursor), true);
  assert.equal(isBefore({ created_at: 1700, id: "01ABC" }, cursor), false);
  assert.equal(isBefore({ created_at: 1701, id: "0" }, cursor), false);
  assert.equal(decodeCursor(null), null);
  assert.throws(() => decodeCursor("x'; DROP TABLE"), ApiError);
  assert.equal(parseLimit(null), 20);
  assert.throws(() => parseLimit("0"), ApiError);
  assert.throws(() => parseLimit("51"), ApiError);
});

test("youtube: accepts shared link shapes, rejects others", () => {
  const id = "dQw4w9WgXcQ";
  for (const link of [
    `https://www.youtube.com/watch?v=${id}&t=10`,
    `https://youtu.be/${id}?si=abc`,
    `https://music.youtube.com/watch?v=${id}&list=RD`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube.com/embed/${id}`,
    `https://youtube.com/live/${id}`,
  ]) {
    assert.equal(parseYouTubeUrl(link)?.videoId, id, link);
  }
  for (const link of [
    "https://vimeo.com/1",
    `https://evil.com/watch?v=${id}`,
    "https://youtu.be/short",
    "not a url",
    `ftp://youtu.be/${id}`,
  ]) {
    assert.equal(parseYouTubeUrl(link), null, link);
  }
});

test("status: expiry options and activity", () => {
  const now = Date.parse("2026-12-08T13:40:00Z"); // 21:40 in Shanghai
  assert.equal(expiresAt(null, now), null);
  assert.equal(expiresAt("1h", now), now + 3600_000);
  assert.equal(expiresAt("today", now), Date.parse("2026-12-08T16:00:00Z")); // Shanghai midnight
  assert.equal(expiresAt("today", Date.parse("2026-12-08T17:00:00Z")), Date.parse("2026-12-09T16:00:00Z"));
  assert.equal(expiresAt("week", now), now + 7 * 86_400_000);
  assert.equal(isActive({ expires_at: null }, now), true);
  assert.equal(isActive({ expires_at: now + 1 }, now), true);
  assert.equal(isActive({ expires_at: now }, now), false);
  assert.equal(isActive(null, now), false);
});

test("cache tags: every write kind invalidates the pages it changes", () => {
  const affected = (kind, path) => tagsForKind(kind).some((tag) => tagsForPath(path).includes(tag));
  assert.deepEqual(TAGS_BY_KIND.note, ["home", "notes", "feed"]);
  assert.ok(affected("note", "/feed.xml"));
  assert.ok(affected("note", "/notes/01ARZ3NDEKTSV4RRFFQ69G5FAV/"));
  assert.ok(affected("note", "/api/v1/notes/01ARZ3NDEKTSV4RRFFQ69G5FAV"));
  assert.ok(affected("status", "/api/v1/now"));
  assert.ok(affected("steam", "/"));
  assert.ok(affected("image", "/shino/"));
  assert.ok(!affected("link", "/"));
  assert.deepEqual(tagsForPath("/api/v1/export"), []);
  assert.throws(() => tagsForKind("unknown"));
});

test("auth: token, session cookie, and CSRF checks for cookie writes", async () => {
  const env = { API_TOKEN: "secret-token" };
  const sessions = new Map([[await sha256Hex("cookie-value"), { created_at: Date.now() }]]);
  const lookup = async (id) => sessions.get(id) ?? null;
  const req = (headers, method = "POST") => new Request("https://acane.dev/api/v1/notes", { method, headers });

  assert.deepEqual(await authenticate(req({ Authorization: "Bearer secret-token" }), env, lookup), { kind: "token" });
  await assert.rejects(authenticate(req({ Authorization: "Bearer wrong" }), env, lookup), (e) => e.status === 401);
  await assert.rejects(authenticate(req({}), env, lookup), (e) => e.status === 401);
  await assert.rejects(authenticate(req({ Authorization: "Bearer x" }), {}, lookup), (e) => e.status === 401);

  const cookie = { Cookie: `${SESSION_COOKIE}=cookie-value` };
  await assert.rejects(authenticate(req(cookie), env, lookup), (e) => e.status === 403);
  await assert.rejects(
    authenticate(req({ ...cookie, "X-Acane-Console": "1", Origin: "https://evil.com" }), env, lookup),
    (e) => e.status === 403,
  );
  const ok = await authenticate(req({ ...cookie, "X-Acane-Console": "1", Origin: "https://acane.dev" }), env, lookup);
  assert.equal(ok.kind, "session");
  assert.equal((await authenticate(req(cookie, "GET"), env, lookup)).kind, "session");
  await assert.rejects(
    authenticate(req({ Cookie: `${SESSION_COOKIE}=other` }, "GET"), env, lookup),
    (e) => e.status === 401,
  );

  sessions.set(await sha256Hex("old"), { created_at: Date.now() - 31 * 86_400_000 });
  await assert.rejects(
    authenticate(req({ Cookie: `${SESSION_COOKIE}=old` }, "GET"), env, lookup),
    (e) => e.status === 401,
  );
});

const MIN = 60_000;
const row = (id, created_at, kind = "note", category = null) => ({ id, created_at, kind, category });

test("timeline: images within 30 minutes of each other group by category", () => {
  const items = [
    row("I5", 100 * MIN, "image", "illustration"),
    row("I4", 80 * MIN, "image", "illustration"),
    row("I3", 55 * MIN, "image", "illustration"),
    row("I2", 50 * MIN, "image", "reference"),
    row("N1", 40 * MIN),
    row("I1", 39 * MIN, "image", "reference"),
  ];
  const grouped = groupImages(items);
  assert.deepEqual(
    grouped.map((g) => (g.kind === "images" ? g.members.map((m) => m.id).join("+") : g.id)),
    ["I5+I4+I3", "I2", "N1", "I1"],
  );
});

test("timeline: posts merge by date and pages never skip rows", () => {
  const posts = [{ slug: "old", date: "2026-01-01" }];
  const postAt = Date.parse("2026-01-01T00:00:00+08:00");
  const rows = [row("B", postAt + 2 * MIN), row("A", postAt + MIN)];

  // All rows fetched: the post joins and there is no next page.
  const all = assemblePage({ rows, fetched: 10, posts, cursor: null, limit: 10 });
  assert.deepEqual(
    all.items.map((i) => i.id),
    ["B", "A", "post:old"],
  );
  assert.equal(all.next, null);

  // Full batch: older rows may exist, so the older post must wait.
  const partial = assemblePage({ rows, fetched: 2, posts, cursor: null, limit: 10 });
  assert.deepEqual(
    partial.items.map((i) => i.id),
    ["B", "A"],
  );
  assert.equal(partial.next, encodeCursor(postAt + MIN, "A"));

  // Limit cuts the page; the cursor points at the last item shown.
  const cut = assemblePage({ rows, fetched: 10, posts, cursor: null, limit: 1 });
  assert.deepEqual(
    cut.items.map((i) => i.id),
    ["B"],
  );
  assert.equal(cut.next, encodeCursor(postAt + 2 * MIN, "B"));

  // Next page from that cursor.
  const page2 = assemblePage({ rows: [rows[1]], fetched: 10, posts, cursor: decodeCursor(cut.next), limit: 10 });
  assert.deepEqual(
    page2.items.map((i) => i.id),
    ["A", "post:old"],
  );
});

test("timeline: a trailing image group that may continue moves to the next page", () => {
  const rows = [
    row("N", 100 * MIN),
    row("I2", 50 * MIN, "image", "illustration"),
    row("I1", 45 * MIN, "image", "illustration"),
  ];
  const page = assemblePage({ rows, fetched: 3, posts: [], cursor: null, limit: 5 });
  assert.deepEqual(
    page.items.map((i) => i.id),
    ["N"],
  );
  assert.equal(page.next, encodeCursor(100 * MIN, "N"));
});

test("requireEnglish: the bot sends English with every Chinese text; the console need not", () => {
  const bot = { kind: "token" };
  assert.doesNotThrow(() => requireEnglish(bot, { comment_zh: "好看", comment_en: "So good" }));
  assert.doesNotThrow(() => requireEnglish(bot, { season: 2, episode: 9 }));
  assert.doesNotThrow(() => requireEnglish(bot, { comment_zh: null }));
  assert.throws(
    () => requireEnglish(bot, { title_zh: "赛博朋克：边缘行者", title_en: "x", comment_zh: "好看" }),
    (error) => error.status === 400 && Object.keys(error.details).join() === "comment_en",
  );
  assert.throws(() => requireEnglish(bot, { body_zh: "随笔", body_en: "" }), (error) => error.status === 400);
  assert.doesNotThrow(() => requireEnglish({ kind: "session", id: "s" }, { body_zh: "随笔" }));
});
