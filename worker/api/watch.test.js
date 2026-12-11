import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, mock, test } from "node:test";
import { errorResponse } from "../lib/http.js";
import { createWatch, patchWatch, putWatchProgress } from "./entries.js";
import { now, timeline } from "./feeds.js";

const MIGRATIONS = new URL("../../migrations/", import.meta.url);
const DAY = 86_400_000;
const T0 = Date.parse("2026-12-10T12:00:00Z");

function sqliteD1() {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(MIGRATIONS).sort()) sqlite.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"));
  const prepare = (sql) => {
    let args = [];
    const statement = {
      bind(...values) {
        args = values;
        return statement;
      },
      first: async () => sqlite.prepare(sql).get(...args) ?? null,
      all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
      run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
    };
    return statement;
  };
  return { prepare, sqlite };
}

let db;

async function call(handler, { method = "GET", path = "/", body, params = {} } = {}) {
  const url = new URL(path, "https://acane.dev/api/v1/");
  const c = {
    request: new Request(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    }),
    env: { DB: db, MEDIA: { put: async () => {} }, MEDIA_ORIGIN: "https://r2.example" },
    ctx: { waitUntil() {} },
    url,
    params,
    mediaOrigin: "https://r2.example",
    caller: { kind: "token" },
    purge: async () => {},
  };
  let response;
  try {
    response = await handler(c);
  } catch (error) {
    response = errorResponse(error);
  }
  return { status: response.status, body: await response.json() };
}

const post = (body) => call(createWatch, { method: "POST", path: "watch", body });
const progress = (watchId, body) =>
  call(putWatchProgress, { method: "PUT", path: `watch/${watchId}/progress`, body, params: { id: watchId } });
const watching = async () => (await call(now, { path: "now" })).body.watching;
const timelineWatches = async () =>
  (await call(timeline, { path: "timeline?limit=50" })).body.items.filter((item) => item.kind === "watch");

const FRIEREN = {
  title_zh: "葬送的芙莉莲",
  title_en: "Frieren: Beyond Journey's End",
  season: 1,
  episode: 2,
  url: "https://example.com/frieren",
};
const DUNGEON = { title_zh: "迷宫饭", title_en: "Delicious in Dungeon", episode: 1, url: "https://example.com/dungeon" };

beforeEach(() => {
  db = sqliteD1();
  mock.timers.enable({ apis: ["Date"], now: T0 });
});

afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

const ONE_PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

const patch = (watchId, body) =>
  call(patchWatch, { method: "PATCH", path: `watch/${watchId}`, body, params: { id: watchId } });

test("progress moves the Now block but leaves the timeline card as written", async () => {
  const started = (await post(FRIEREN)).body.watch;
  assert.equal(started.status, "watching");

  mock.timers.tick(DAY);
  const updated = await progress(started.id, { episode: 4 });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.watching.episode, 4);
  assert.equal(updated.body.watching.season, 1);

  const live = await watching();
  assert.equal(live.id, started.id);
  assert.equal(live.episode, 4);

  const [card] = await timelineWatches();
  assert.equal(card.id, started.id);
  assert.equal(card.episode, 2);
  assert.equal(card.created_at, started.created_at);
  assert.equal(card.updated_at, started.updated_at);
});

test("a new show takes the Now block; progress on another show takes it back", async () => {
  const frieren = (await post(FRIEREN)).body.watch;
  mock.timers.tick(1000);
  const dungeon = (await post(DUNGEON)).body.watch;
  assert.equal((await watching()).id, dungeon.id);

  mock.timers.tick(1000);
  await progress(frieren.id, { episode: 3 });
  const live = await watching();
  assert.equal(live.id, frieren.id);
  assert.equal(live.episode, 3);
  assert.equal((await timelineWatches()).length, 2);
});

test("finishing from an earlier entry carries the show over and stays in Now until the next show", async () => {
  const started = (await post(FRIEREN)).body.watch;
  db.sqlite.exec(
    `INSERT INTO images (id, r2_key, mime, width, height, bytes, created_at)
     VALUES ('01JF0000000000000000000000', 'img/cover.webp', 'image/webp', 300, 450, 1, 0)`,
  );
  db.sqlite
    .prepare("UPDATE entries SET payload = json_set(payload, '$.cover_image_id', ?) WHERE id = ?")
    .run("01JF0000000000000000000000", started.id);
  mock.timers.tick(1000);
  await progress(started.id, { episode: 28 });

  mock.timers.tick(1000);
  const finished = await post({ from: started.id, status: "finished", comment_zh: "好看。", comment_en: "Loved it." });
  assert.equal(finished.status, 201);
  const entry = finished.body.watch;
  assert.equal(entry.status, "finished");
  assert.equal(entry.title_zh, FRIEREN.title_zh);
  assert.equal(entry.title_en, FRIEREN.title_en);
  assert.equal(entry.url, FRIEREN.url);
  assert.equal(entry.cover.url, "https://r2.example/img/cover.webp");
  assert.equal(entry.season, 1);
  assert.equal(entry.episode, 28);
  assert.equal(entry.comment_zh, "好看。");

  mock.timers.tick(DAY);
  const live = await watching();
  assert.equal(live.id, entry.id);
  assert.equal(live.status, "finished");

  const conflict = await progress(entry.id, { episode: 1 });
  assert.equal(conflict.status, 409);
  assert.equal((await watching()).id, entry.id);

  mock.timers.tick(1000);
  const next = (await post(DUNGEON)).body.watch;
  assert.equal((await watching()).id, next.id);

  const cards = await timelineWatches();
  assert.deepEqual(
    cards.map((card) => [card.status, card.episode]),
    [
      ["watching", 1],
      ["finished", 28],
      ["watching", 2],
    ],
  );
});

test("entries written before status existed read as watching", async () => {
  db.sqlite.exec(
    `INSERT INTO entries (id, kind, created_at, updated_at, payload) VALUES ('01JE0000000000000000000000', 'watch', 1, 1,
     '{"title_zh":"旧剧","title_en":"Old show","season":null,"episode":5,"url":"https://example.com/old","cover_image_id":null}')`,
  );
  const live = await watching();
  assert.equal(live.status, "watching");
  assert.equal(live.episode, 5);
  const [card] = await timelineWatches();
  assert.equal(card.status, "watching");

  const updated = await progress(card.id, { episode: 6 });
  assert.equal(updated.body.watching.episode, 6);
});

test("watch input: required fields, unknown from, bad status, progress needs an episode", async () => {
  assert.equal((await post({ title_zh: "x", title_en: "x" })).status, 400);
  assert.equal((await post({ ...FRIEREN, status: "dropped" })).status, 400);
  assert.equal((await post({ from: "01JE0000000000000000000000", status: "finished" })).status, 404);
  assert.equal((await post({ from: null, status: "finished" })).status, 400);

  const started = (await post(FRIEREN)).body.watch;
  assert.equal((await progress(started.id, { season: 2 })).status, 400);
  assert.equal((await progress(started.id, { episode: 3, comment_zh: "x" })).status, 400);
  assert.equal((await progress("01JE0000000000000000000000", { episode: 3 })).status, 404);
});

test("PATCH can correct a card's status without losing its progress", async () => {
  const started = (await post(FRIEREN)).body.watch;
  mock.timers.tick(1000);
  await progress(started.id, { episode: 5 });
  const patched = await call(patchWatch, {
    method: "PATCH",
    path: `watch/${started.id}`,
    body: { status: "finished" },
    params: { id: started.id },
  });
  assert.equal(patched.body.watch.status, "finished");
  assert.equal(patched.body.watch.episode, 2);
  const live = await watching();
  assert.equal(live.status, "finished");
  assert.equal(live.episode, 5);
});

test("PATCH season moves the live progress to that season too", async () => {
  const started = (await post(FRIEREN)).body.watch;
  mock.timers.tick(1000);
  await progress(started.id, { episode: 5 });
  const patched = await patch(started.id, { season: 2 });
  assert.equal(patched.body.watch.season, 2);
  const live = await watching();
  assert.equal(live.season, 2);
  assert.equal(live.episode, 5);
});

test("PATCH with a new cover keeps progress written while the cover downloads", async () => {
  const started = (await post(FRIEREN)).body.watch;
  mock.method(globalThis, "fetch", async () => {
    mock.timers.tick(1000);
    await progress(started.id, { episode: 7 });
    return new Response(ONE_PIXEL_PNG, { headers: { "Content-Type": "image/png" } });
  });
  const patched = await patch(started.id, { cover_url: "https://example.com/cover.png" });
  assert.equal(patched.status, 200);
  assert.ok(patched.body.watch.cover);
  assert.equal((await watching()).episode, 7);
});
