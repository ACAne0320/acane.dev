import assert from "node:assert/strict";
import test from "node:test";
import { nowPlaying, syncSteam } from "./steam.js";

function fakeDb() {
  const runs = [];
  const statement = (sql) => ({
    sql,
    args: [],
    bind(...args) {
      this.args = args;
      return this;
    },
    async run() {
      runs.push({ sql: this.sql, args: this.args });
    },
  });
  return {
    runs,
    prepare: statement,
    async batch(list) {
      list.forEach((item) => runs.push({ sql: item.sql, args: item.args }));
    },
  };
}

function withFetch(handler, body) {
  const original = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url) => {
    seen.push(new URL(url));
    return handler(new URL(url));
  };
  return body(seen).finally(() => {
    globalThis.fetch = original;
  });
}

const env = (db) => ({ DB: db, STEAM_API_KEY: "k", STEAM_ID: "7656" });

test("steam: daily sync replaces the recent list and bumps the cache", async () => {
  const db = fakeDb();
  await withFetch(
    () =>
      Response.json({
        response: {
          total_count: 1,
          games: [
            {
              appid: 646570,
              name: "Slay the Spire",
              playtime_2weeks: 744,
              playtime_forever: 9000,
              img_icon_url: "abc",
            },
          ],
        },
      }),
    async (seen) => {
      assert.equal(await syncSteam(env(db), 1), true);
      assert.equal(seen[0].searchParams.get("steamid"), "7656");
    },
  );
  assert.match(db.runs[0].sql, /DELETE FROM steam_recent/);
  assert.deepEqual(db.runs[1].args, [
    646570,
    "Slay the Spire",
    744,
    9000,
    "https://media.steampowered.com/steamcommunity/public/images/apps/646570/abc.jpg",
    1,
  ]);
  assert.match(db.runs.at(-1).sql, /UPDATE cache_versions/);
});

test("steam: a private profile or missing config keeps the last list", async () => {
  const db = fakeDb();
  await withFetch(
    () => Response.json({ response: {} }),
    async () => {
      await assert.rejects(syncSteam(env(db)));
    },
  );
  assert.equal(db.runs.length, 0);
  assert.equal(await syncSteam({ DB: db }), false);
});

test("steam: now playing reads the running game, errors read as not playing", async () => {
  await withFetch(
    () => Response.json({ response: { players: [{ gameid: "646570", gameextrainfo: "Slay the Spire" }] } }),
    async (seen) => {
      assert.deepEqual(await nowPlaying(env(fakeDb())), {
        appid: 646570,
        name: "Slay the Spire",
        url: "https://store.steampowered.com/app/646570/",
      });
      assert.equal(seen[0].searchParams.get("steamids"), "7656");
    },
  );
  await withFetch(
    () => new Response("", { status: 500 }),
    async () => {
      assert.equal(await nowPlaying(env(fakeDb())), null);
    },
  );
});
