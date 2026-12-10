import assert from "node:assert/strict";
import test from "node:test";
import { findLyrics, getLyrics, patchListen } from "./entries.js";

const LETTER_SONG = { track: "Letter Song", artist: "ヲタみん" };
const ROMAJI = { id: 29637654, duration: 338, plainLyrics: "suki na hitoto aruita basho mo", syncedLyrics: null };
const NETEASE_SONGS = { result: { songs: [{ id: 27571001, name: "Letter Song", ar: [{ name: "ヲタみん" }], dt: 335_046 }] } };
const NETEASE_LRC = { lrc: { lyric: "[00:00.000] 作词 : doriko\n[00:35.600]好きな人と歩いた場所も\n[00:43.110]その時見た景色も" } };

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });

function fakeFetch(routes) {
  const seen = [];
  const impl = async (target, init = {}) => {
    const url = new URL(target);
    seen.push({ url, init });
    const route = routes.find(([prefix]) => url.href.startsWith(prefix));
    if (!route) throw new Error(`unexpected ${url.href}`);
    return route[1](url, init);
  };
  return { impl, seen };
}

test("findLyrics: untimed LRCLIB lyrics fall back to timed NetEase lyrics", async () => {
  const { impl, seen } = fakeFetch([
    ["https://lrclib.net/", () => reply([ROMAJI])],
    ["https://music.163.com/api/cloudsearch/pc", () => reply(NETEASE_SONGS)],
    ["https://music.163.com/api/song/lyric", () => reply(NETEASE_LRC)],
  ]);
  const found = await findLyrics(LETTER_SONG, 335, impl);
  assert.equal(found.source, "netease");
  assert.equal(found.timed, true);
  assert.deepEqual(found.lines, [
    { time: 35.6, text: "好きな人と歩いた場所も" },
    { time: 43.11, text: "その時見た景色も" },
  ]);
  const search = seen.find(({ url }) => url.pathname === "/api/cloudsearch/pc");
  assert.equal(search.init.method, "POST");
  assert.equal(search.init.headers.Referer, "https://music.163.com/");
  assert.equal(new URLSearchParams(search.init.body).get("s"), "Letter Song ヲタみん");
  assert.equal(seen.find(({ url }) => url.pathname === "/api/song/lyric").url.searchParams.get("id"), "27571001");
});

test("findLyrics: timed LRCLIB lyrics win without asking NetEase", async () => {
  const synced = { duration: 335, plainLyrics: "a", syncedLyrics: "[00:01.00]a" };
  const { impl, seen } = fakeFetch([["https://lrclib.net/", () => reply([synced])]]);
  const found = await findLyrics(LETTER_SONG, 335, impl);
  assert.equal(found.source, "lrclib");
  assert.equal(found.timed, true);
  assert.ok(seen.every(({ url }) => url.hostname === "lrclib.net"));
});

test("findLyrics: NetEase failing or missing keeps what LRCLIB had", async () => {
  const down = fakeFetch([
    ["https://lrclib.net/", () => reply([ROMAJI])],
    ["https://music.163.com/", () => reply({}, 503)],
  ]);
  const found = await findLyrics(LETTER_SONG, 335, down.impl);
  assert.equal(found.source, "lrclib");
  assert.equal(found.timed, false);

  const otherLength = fakeFetch([
    ["https://lrclib.net/", () => reply([])],
    ["https://music.163.com/api/cloudsearch/pc", () => reply(NETEASE_SONGS)],
  ]);
  assert.equal(await findLyrics(LETTER_SONG, 280, otherLength.impl), null);
});

test("findLyrics: LRCLIB down is still an error when NetEase has nothing", async () => {
  const { impl } = fakeFetch([
    ["https://lrclib.net/", () => reply({}, 500)],
    ["https://music.163.com/api/cloudsearch/pc", () => reply({ result: { songs: [] } })],
  ]);
  await assert.rejects(findLyrics(LETTER_SONG, 335, impl), /lrclib 500/);
});

function fakeDb(row) {
  const state = { row, writes: [] };
  const statement = (sql) => ({
    bind(...args) {
      this.args = args;
      return this;
    },
    async first() {
      return state.row && sql.startsWith("SELECT * FROM entries") ? { ...state.row } : null;
    },
    async all() {
      return { results: [] };
    },
    async run() {
      state.writes.push({ sql, args: this.args });
      if (sql.startsWith("UPDATE entries SET category")) state.row = { ...state.row, payload: this.args[3] };
    },
  });
  return { state, prepare: statement };
}

const listenRow = (payload) => ({
  id: "01M9DX5TBQYSQKXVCBRSXTZXE2",
  kind: "listen",
  category: null,
  created_at: 0,
  updated_at: 0,
  body_zh: "",
  body_en: null,
  payload: JSON.stringify({ video_id: "EnHC00hUPtA", title: "letter song", channel: "x", ...LETTER_SONG, ...payload }),
});

const context = (db, { body, query = "" } = {}) => ({
  env: { DB: db },
  params: { id: "01M9DX5TBQYSQKXVCBRSXTZXE2" },
  url: new URL(`https://acane.dev/api/v1/listen/01M9DX5TBQYSQKXVCBRSXTZXE2/lyrics${query}`),
  request: new Request("https://acane.dev/", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  }),
  caller: { kind: "token" },
  purge: async () => {},
});

const storedPayload = (db) => JSON.parse(db.state.row.payload);

test("PATCH /listen: lyrics sets owner LRC; null clears it for a new lookup", async () => {
  const db = fakeDb(listenRow({ lyrics: { found: true, source: "lrclib", timed: false, lines: null, plain: "romaji", checked_at: 1 } }));
  await patchListen(context(db, { body: { lyrics: "[00:35.600]好きな人と歩いた場所も" } }));
  assert.deepEqual(
    { ...storedPayload(db).lyrics, checked_at: 0 },
    {
      found: true,
      source: "custom",
      timed: true,
      lines: [{ time: 35.6, text: "好きな人と歩いた場所も" }],
      plain: "好きな人と歩いた場所も",
      checked_at: 0,
    },
  );
  await patchListen(context(db, { body: { lyrics: null } }));
  assert.equal("lyrics" in storedPayload(db), false);
});

test("GET lyrics: owner lyrics are kept; old untimed lyrics are looked up again", async () => {
  const custom = { found: true, source: "custom", timed: false, lines: null, plain: "mine", checked_at: 0 };
  const ownerDb = fakeDb(listenRow({ lyrics: custom }));
  const ownerBody = await (await getLyrics(context(ownerDb, { query: "?duration=335" }))).json();
  assert.deepEqual(ownerBody.lyrics, { timed: false, lines: null, plain: "mine" });

  const stale = { found: true, source: "lrclib", timed: false, lines: null, plain: "romaji", checked_at: 0 };
  const staleDb = fakeDb(listenRow({ lyrics: stale }));
  const { impl } = fakeFetch([
    ["https://lrclib.net/", () => reply([ROMAJI])],
    ["https://music.163.com/api/cloudsearch/pc", () => reply(NETEASE_SONGS)],
    ["https://music.163.com/api/song/lyric", () => reply(NETEASE_LRC)],
  ]);
  const original = globalThis.fetch;
  globalThis.fetch = impl;
  try {
    const body = await (await getLyrics(context(staleDb, { query: "?duration=335" }))).json();
    assert.equal(body.lyrics.timed, true);
    assert.equal(body.lyrics.lines[0].text, "好きな人と歩いた場所も");
  } finally {
    globalThis.fetch = original;
  }
  const saved = staleDb.state.writes.find((write) => write.sql.includes("json_set"));
  assert.equal(JSON.parse(saved.args[0]).source, "netease");
});
