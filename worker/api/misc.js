import { iso, json, notFound, readJson } from "../lib/http.js";
import { CLEAR_AFTER, MOODS, expiresAt, isActive } from "../lib/status.js";
import { ulid } from "../lib/ulid.js";
import { id, int, oneOf, requireEnglish, text, url, validate } from "../lib/validate.js";
import { statusView } from "./feeds.js";
import { deleteImagesIfUnused, imageView, loadImages, storeRemoteImage } from "./images.js";
import { syncSteam } from "./steam.js";

// Status --------------------------------------------------------------------

const STATUS = {
  emoji: text(16, { required: true }),
  text_zh: text(80, { required: true }),
  text_en: text(120),
  mood: oneOf(MOODS),
  clear_after: oneOf(CLEAR_AFTER),
};

export async function putStatus(c) {
  const input = validate(await readJson(c.request), STATUS);
  requireEnglish(c.caller, input);
  const now = Date.now();
  const row = {
    emoji: input.emoji,
    text_zh: input.text_zh,
    text_en: input.text_en ?? null,
    mood: input.mood ?? null,
    set_at: now,
    expires_at: expiresAt(input.clear_after ?? null, now),
  };
  await c.env.DB.prepare(
    `INSERT INTO status (id, emoji, text_zh, text_en, mood, set_at, expires_at) VALUES (1, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET emoji = excluded.emoji, text_zh = excluded.text_zh, text_en = excluded.text_en,
       mood = excluded.mood, set_at = excluded.set_at, expires_at = excluded.expires_at`,
  )
    .bind(row.emoji, row.text_zh, row.text_en, row.mood, row.set_at, row.expires_at)
    .run();
  await c.purge("status");
  return json({ status: statusView(row) });
}

export async function patchStatusTranslation(c) {
  const input = validate(await readJson(c.request), { text_en: text(120, { required: true }) });
  const result = await c.env.DB.prepare("UPDATE status SET text_en = ? WHERE id = 1").bind(input.text_en).run();
  if (!result.meta.changes) throw notFound("状态");
  await c.purge("status");
  return json({ status: statusView(await c.env.DB.prepare("SELECT * FROM status WHERE id = 1").first()) });
}

export async function deleteStatus(c) {
  await c.env.DB.prepare("DELETE FROM status WHERE id = 1").run();
  await c.purge("status");
  return json({ status: null });
}

// Links ---------------------------------------------------------------------

const LINK = {
  name: text(60, { required: true }),
  url: url({ required: true }),
  avatar_url: url(),
  desc_zh: text(200),
  desc_en: text(300),
  sort: int(-1000, 1000),
};

async function serializeLinks(db, rows, mediaOrigin) {
  const images = await loadImages(
    db,
    rows.map((r) => r.avatar_image_id),
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    url: r.url,
    avatar: imageView(images.get(r.avatar_image_id), mediaOrigin),
    desc_zh: r.desc_zh || null,
    desc_en: r.desc_en,
    sort: r.sort,
    created_at: iso(r.created_at),
    updated_at: iso(r.updated_at),
  }));
}

export async function listLinks(c) {
  const { results } = await c.env.DB.prepare("SELECT * FROM links ORDER BY sort ASC, created_at ASC").all();
  return json({ items: await serializeLinks(c.env.DB, results, c.mediaOrigin) });
}

async function linkResponse(c, linkId, status = 200) {
  const row = await c.env.DB.prepare("SELECT * FROM links WHERE id = ?").bind(linkId).first();
  const [link] = await serializeLinks(c.env.DB, [row], c.mediaOrigin);
  return json({ link }, { status });
}

export async function createLink(c) {
  const input = validate(await readJson(c.request), LINK);
  requireEnglish(c.caller, input);
  const avatar = input.avatar_url ? await storeRemoteImage(c.env, input.avatar_url) : null;
  const now = Date.now();
  const linkId = ulid(now);
  await c.env.DB.prepare(
    "INSERT INTO links (id, name, url, avatar_image_id, desc_zh, desc_en, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      linkId,
      input.name,
      input.url,
      avatar?.id ?? null,
      input.desc_zh ?? "",
      input.desc_en ?? null,
      input.sort ?? 0,
      now,
      now,
    )
    .run();
  await c.purge("link");
  return linkResponse(c, linkId, 201);
}

export async function patchLink(c) {
  const row = await c.env.DB.prepare("SELECT * FROM links WHERE id = ?").bind(c.params.id).first();
  if (!row) throw notFound("友链");
  const input = validate(await readJson(c.request), LINK, { partial: true });
  requireEnglish(c.caller, input);
  const next = { ...row };
  for (const key of ["name", "url", "desc_en", "sort"]) if (Object.hasOwn(input, key)) next[key] = input[key];
  if (Object.hasOwn(input, "desc_zh")) next.desc_zh = input.desc_zh ?? "";
  if (Object.hasOwn(input, "avatar_url"))
    next.avatar_image_id = input.avatar_url ? (await storeRemoteImage(c.env, input.avatar_url)).id : null;
  if (next.sort == null) next.sort = 0;
  await c.env.DB.prepare(
    "UPDATE links SET name = ?, url = ?, avatar_image_id = ?, desc_zh = ?, desc_en = ?, sort = ?, updated_at = ? WHERE id = ?",
  )
    .bind(next.name, next.url, next.avatar_image_id, next.desc_zh, next.desc_en, next.sort, Date.now(), row.id)
    .run();
  if (row.avatar_image_id !== next.avatar_image_id) await deleteImagesIfUnused(c.env, [row.avatar_image_id]);
  await c.purge("link");
  return linkResponse(c, row.id);
}

export async function deleteLink(c) {
  const row = await c.env.DB.prepare("SELECT * FROM links WHERE id = ?").bind(c.params.id).first();
  if (!row) throw notFound("友链");
  await c.env.DB.prepare("DELETE FROM links WHERE id = ?").bind(row.id).run();
  await deleteImagesIfUnused(c.env, [row.avatar_image_id]);
  await c.purge("link");
  return json({ deleted: row.id });
}

// Translations --------------------------------------------------------------

// Everything with Chinese text but no English yet, with the endpoint that
// fills it in. The bot can poll this instead of (or as well as) webhooks.
export async function pendingTranslations(c) {
  const db = c.env.DB;
  const [entries, statusRow, links] = await Promise.all([
    db
      .prepare(
        `SELECT id, kind, created_at, body_zh, payload FROM entries
         WHERE (body_zh != '' AND body_en IS NULL)
            OR (kind = 'watch' AND json_extract(payload, '$.title_en') IS NULL)
         ORDER BY created_at DESC LIMIT 100`,
      )
      .all(),
    db.prepare("SELECT * FROM status WHERE id = 1 AND text_en IS NULL").first(),
    db.prepare("SELECT id, name, desc_zh FROM links WHERE desc_zh != '' AND desc_en IS NULL").all(),
  ]);
  const ENDPOINT = { note: "notes", listen: "listen", watch: "watch", image: "gallery" };
  const FIELD = {
    note: ["body_zh", "body_en"],
    listen: ["comment_zh", "comment_en"],
    watch: ["comment_zh", "comment_en"],
    image: ["caption_zh", "caption_en"],
  };
  const items = [];
  for (const row of entries.results) {
    const path = `/api/v1/${ENDPOINT[row.kind]}/${row.id}`;
    const fields = {};
    if (row.body_zh) fields[FIELD[row.kind][1]] = { zh: row.body_zh };
    const payload = JSON.parse(row.payload);
    if (row.kind === "watch" && payload.title_en == null) fields.title_en = { zh: payload.title_zh };
    if (Object.keys(fields).length)
      items.push({ type: row.kind, id: row.id, created_at: iso(row.created_at), patch: `PATCH ${path}`, fields });
  }
  if (isActive(statusRow)) {
    items.push({
      type: "status",
      id: "status",
      patch: "PATCH /api/v1/status",
      fields: { text_en: { zh: statusRow.text_zh } },
    });
  }
  for (const link of links.results)
    items.push({
      type: "link",
      id: link.id,
      patch: `PATCH /api/v1/links/${link.id}`,
      fields: { desc_en: { zh: link.desc_zh } },
    });
  return json({ items });
}

// Export and backup ---------------------------------------------------------

const EXPORT_TABLES = ["entries", "images", "status", "steam_recent", "links", "settings"];
const PRIVATE_SETTINGS = new Set(["webhook"]);

export async function buildExport(env) {
  const data = { exported_at: new Date().toISOString(), version: 1, tables: {} };
  for (const table of EXPORT_TABLES) {
    const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all();
    data.tables[table] = table === "settings" ? results.filter((row) => !PRIVATE_SETTINGS.has(row.key)) : results;
  }
  for (const image of data.tables.images) image.url = `${env.MEDIA_ORIGIN}/${image.r2_key}`;
  return data;
}

export const exportAll = async (c) => json(await buildExport(c.env));

const BACKUP_DAYS = 30;

// Daily cron: snapshot to the private BACKUPS bucket (never the public media
// bucket), prune old snapshots, drop stale auth rows.
export async function dailyMaintenance(env, now = Date.now()) {
  // Steam first and on its own: a Steam outage must not skip the backup.
  await syncSteam(env, now).catch((error) => console.error("steam sync failed", error.message));

  const data = await buildExport(env);
  const day = new Date(now).toISOString().slice(0, 10);
  await env.BACKUPS.put(`backup/${day}.json`, JSON.stringify(data), {
    httpMetadata: { contentType: "application/json" },
  });

  const cutoff = new Date(now - BACKUP_DAYS * 86_400_000).toISOString().slice(0, 10);
  let cursor;
  do {
    const page = await env.BACKUPS.list({ prefix: "backup/", cursor });
    const stale = page.objects.map((o) => o.key).filter((key) => key.slice(7, 17) < cutoff);
    if (stale.length) await env.BACKUPS.delete(stale);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  await env.DB.batch([
    env.DB.prepare("DELETE FROM login_requests WHERE expires_at < ?").bind(now - 86_400_000),
    env.DB.prepare("DELETE FROM sessions WHERE created_at < ?").bind(now - 30 * 86_400_000),
    env.DB.prepare("DELETE FROM webhook_deliveries WHERE created_at < ?").bind(now - 30 * 86_400_000),
  ]);
}
