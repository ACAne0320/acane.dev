import { POSTS } from "../generated/content.js";
import { decodeCursor, encodeCursor, parseLimit } from "../lib/cursor.js";
import { badRequest, iso, json } from "../lib/http.js";
import { isActive } from "../lib/status.js";
import { assemblePage } from "../lib/timeline.js";
import { CATEGORIES, LATEST_WATCH_SQL, retryEnrichment, serializeEntries, withProgress } from "./entries.js";
import { nowPlaying, NOW_PLAYING_TTL, steamConfigured } from "./steam.js";

const CURSOR_SQL = "(?1 IS NULL OR created_at < ?1 OR (created_at = ?1 AND id < ?2))";

function postView(post, createdAt) {
  return {
    kind: "post",
    id: `post:${post.slug}`,
    slug: post.slug,
    path: `/blog/${post.slug}/`,
    created_at: iso(createdAt),
    title_zh: post.title["zh-CN"] ?? null,
    title_en: post.title["en-US"] ?? null,
    excerpt_zh: post.excerpt["zh-CN"] ?? null,
    excerpt_en: post.excerpt["en-US"] ?? null,
  };
}

// GET /timeline — notes, posts, listen, watch and grouped gallery images,
// newest first.
export async function timeline(c) {
  const cursor = decodeCursor(c.url.searchParams.get("before"));
  const limit = parseLimit(c.url.searchParams.get("limit"));
  const fetched = Math.min(limit * 3, 150);
  const { results: rows } = await c.env.DB.prepare(
    `SELECT * FROM entries WHERE ${CURSOR_SQL}
     ORDER BY created_at DESC, id DESC LIMIT ?3`,
  )
    .bind(cursor?.createdAt ?? null, cursor?.id ?? "", fetched)
    .all();

  const page = assemblePage({ rows, fetched, posts: POSTS, cursor, limit });
  const usedRows = page.items.flatMap((item) =>
    item.kind === "images" ? item.members : item.kind === "post" ? [] : [item],
  );
  const serialized = new Map(
    (await serializeEntries(c.env.DB, usedRows, c.mediaOrigin)).map((entry) => [entry.id, entry]),
  );

  const items = page.items.map((item) => {
    if (item.kind === "post") return postView(item.post, item.created_at);
    if (item.kind === "images") {
      return {
        kind: "images",
        id: item.id,
        category: item.category,
        created_at: iso(item.created_at),
        items: item.members.map((m) => serialized.get(m.id)),
      };
    }
    return serialized.get(item.id);
  });
  c.ctx.waitUntil(retryEnrichment(c.env).then((changed) => changed && c.purge("listen")));
  return json({ items, next_cursor: page.next });
}

async function pageOf(c, whereSql, binds) {
  const cursor = decodeCursor(c.url.searchParams.get("before"));
  const limit = parseLimit(c.url.searchParams.get("limit"));
  const { results } = await c.env.DB.prepare(
    `SELECT * FROM entries WHERE ${whereSql} AND ${CURSOR_SQL} ORDER BY created_at DESC, id DESC LIMIT ?3`,
  )
    .bind(cursor?.createdAt ?? null, cursor?.id ?? "", limit + 1, ...binds)
    .all();
  const rows = results.slice(0, limit);
  const next = results.length > limit ? encodeCursor(rows.at(-1).created_at, rows.at(-1).id) : null;
  return { items: await serializeEntries(c.env.DB, rows, c.mediaOrigin), next_cursor: next };
}

export const listNotes = async (c) => json(await pageOf(c, "kind = 'note'", []));

// GET /listen — every song (the player's playlist), newest first.
export const listListens = async (c) => json(await pageOf(c, "kind = 'listen'", []));

export async function gallery(c) {
  const category = c.url.searchParams.get("category");
  if (category && !CATEGORIES.includes(category)) throw badRequest(`category 只能是 ${CATEGORIES.join(" / ")}。`);
  const page = category
    ? await pageOf(c, "kind = 'image' AND category = ?4", [category])
    : await pageOf(c, "kind = 'image'", []);
  return json(page);
}

export function statusView(row) {
  if (!isActive(row)) return null;
  return {
    emoji: row.emoji,
    text_zh: row.text_zh,
    text_en: row.text_en,
    mood: row.mood ?? "default",
    set_at: iso(row.set_at),
    expires_at: iso(row.expires_at),
  };
}

// GET /now — the home page's Now block plus the status.
export async function now(c) {
  const db = c.env.DB;
  const [statusRow, latest, steam] = await Promise.all([
    db.prepare("SELECT * FROM status WHERE id = 1").first(),
    db
      .prepare(
        `SELECT * FROM (SELECT * FROM entries WHERE kind = 'listen' ORDER BY created_at DESC, id DESC LIMIT 1)
         UNION ALL SELECT * FROM (${LATEST_WATCH_SQL})`,
      )
      .all(),
    db.prepare("SELECT * FROM steam_recent ORDER BY playtime_2weeks DESC LIMIT 5").all(),
  ]);
  const rows = latest.results.map((row) => (row.kind === "watch" ? withProgress(row) : row));
  const entries = await serializeEntries(db, rows, c.mediaOrigin);
  const status = statusView(statusRow);
  const playing = await nowPlaying(c.env);

  // Cached copies must not outlive an expiring status or a stale "playing".
  const ttls = [];
  if (status?.expires_at) ttls.push(Math.max(1, Math.ceil((statusRow.expires_at - Date.now()) / 1000)));
  if (steamConfigured(c.env)) ttls.push(NOW_PLAYING_TTL);
  const headers = ttls.length ? { "X-Edge-Ttl": String(Math.min(...ttls)) } : {};
  c.ctx.waitUntil(retryEnrichment(c.env).then((changed) => changed && c.purge("listen")));
  return json(
    {
      status,
      listening: entries.find((e) => e.kind === "listen") ?? null,
      watching: entries.find((e) => e.kind === "watch") ?? null,
      playing: {
        now_playing: playing,
        recent: steam.results.map((g) => ({
          appid: g.appid,
          name: g.name,
          playtime_2weeks_minutes: g.playtime_2weeks,
          icon_url: g.icon_url,
          url: `https://store.steampowered.com/app/${g.appid}/`,
        })),
      },
    },
    { headers },
  );
}
