import { ApiError, badRequest, iso, json, notFound, readJson } from "../lib/http.js";
import { BODY_MAX, id, idList, int, oneOf, requireEnglish, text, url, validate } from "../lib/validate.js";
import { ulid } from "../lib/ulid.js";
import { lyricsFromLrc, parseLrc, pickNeteaseSong, pickRecord, songOf } from "../lib/song.js";
import { embedUrl, fetchOEmbed, parseYouTubeUrl, thumbnailUrl } from "../lib/youtube.js";
import {
  deleteImagesIfUnused,
  imageView,
  loadImages,
  readUpload,
  requireImages,
  storeImage,
  storeRemoteImage,
} from "./images.js";

export const CATEGORIES = ["illustration", "reference"];
const KIND_LABEL = { note: "随笔", listen: "在听", watch: "在看", image: "图片" };
const COMMENT_MAX = 500;

// --- reading ---------------------------------------------------------------

const parse = (row) => ({ ...row, payload: JSON.parse(row.payload) });

export function imageIdsOf(entry) {
  const p = entry.payload;
  if (entry.kind === "note") return p.image_ids ?? [];
  if (entry.kind === "image") return [p.image_id];
  if (entry.kind === "watch") return [p.cover_image_id];
  return [];
}

// Turns D1 rows into API objects, loading every referenced image in one query.
export async function serializeEntries(db, rows, mediaOrigin) {
  const entries = rows.map(parse);
  const images = await loadImages(db, entries.flatMap(imageIdsOf));
  const img = (imageId) => imageView(images.get(imageId), mediaOrigin);
  return entries.map((entry) => serializeEntry(entry, img));
}

function serializeEntry(entry, img) {
  const base = { id: entry.id, kind: entry.kind, created_at: iso(entry.created_at), updated_at: iso(entry.updated_at) };
  const p = entry.payload;
  switch (entry.kind) {
    case "note":
      return {
        ...base,
        body_zh: entry.body_zh,
        body_en: entry.body_en,
        images: (p.image_ids ?? []).map(img).filter(Boolean),
      };
    case "listen":
      return {
        ...base,
        video_id: p.video_id,
        url: `https://www.youtube.com/watch?v=${p.video_id}`,
        embed_url: embedUrl(p.video_id),
        title: p.title ?? null,
        channel: p.channel ?? null,
        ...songOf(p),
        cover_url: p.cover_url ?? thumbnailUrl(p.video_id),
        enriched: Boolean(p.enriched),
        comment_zh: entry.body_zh || null,
        comment_en: entry.body_en,
      };
    case "watch":
      return {
        ...base,
        title_zh: p.title_zh,
        title_en: p.title_en ?? null,
        season: p.season ?? null,
        episode: p.episode ?? null,
        status: p.status ?? "watching",
        url: p.url,
        cover: img(p.cover_image_id),
        comment_zh: entry.body_zh || null,
        comment_en: entry.body_en,
      };
    case "image":
      return {
        ...base,
        category: entry.category,
        image: img(p.image_id),
        caption_zh: entry.body_zh || null,
        caption_en: entry.body_en,
      };
    default:
      throw new Error(`Unknown kind ${entry.kind}`);
  }
}

async function loadEntry(db, kind, entryId) {
  const row = await db.prepare("SELECT * FROM entries WHERE id = ? AND kind = ?").bind(entryId, kind).first();
  if (!row) throw notFound(KIND_LABEL[kind]);
  return parse(row);
}

async function respondWith(c, entryId, status = 200) {
  const row = await c.env.DB.prepare("SELECT * FROM entries WHERE id = ?").bind(entryId).first();
  const [entry] = await serializeEntries(c.env.DB, [row], c.mediaOrigin);
  return json({ [entry.kind === "image" ? "item" : entry.kind]: entry }, { status });
}

export async function getNote(c) {
  const row = await c.env.DB.prepare("SELECT * FROM entries WHERE id = ? AND kind = 'note'").bind(c.params.id).first();
  if (!row) throw notFound("随笔");
  const [note] = await serializeEntries(c.env.DB, [row], c.mediaOrigin);
  const neighbour = (sql) => c.env.DB.prepare(sql).bind(row.created_at, row.id).first();
  const [older, newer] = await Promise.all([
    neighbour(
      `SELECT id, body_zh, body_en FROM entries WHERE kind = 'note' AND (created_at < ?1 OR (created_at = ?1 AND id < ?2))
       ORDER BY created_at DESC, id DESC LIMIT 1`,
    ),
    neighbour(
      `SELECT id, body_zh, body_en FROM entries WHERE kind = 'note' AND (created_at > ?1 OR (created_at = ?1 AND id > ?2))
       ORDER BY created_at ASC, id ASC LIMIT 1`,
    ),
  ]);
  const brief = (n) =>
    n && { id: n.id, excerpt_zh: excerpt(n.body_zh), excerpt_en: n.body_en ? excerpt(n.body_en) : null };
  return json({ note, older: brief(older), newer: brief(newer) });
}

// First line of a note as plain text, for "older / newer" links.
export function excerpt(markdown, limit = 60) {
  const line =
    markdown
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[#>*_`~]/g, "")
      .split("\n")
      .map((part) => part.trim())
      .find(Boolean) ?? "";
  return [...line].length > limit ? `${[...line].slice(0, limit).join("")}…` : line;
}

// --- writing ---------------------------------------------------------------

async function insertEntry(db, { kind, category = null, bodyZh = "", bodyEn = null, payload }) {
  const now = Date.now();
  const entryId = ulid(now);
  await db
    .prepare(
      "INSERT INTO entries (id, kind, category, created_at, updated_at, body_zh, body_en, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(entryId, kind, category, now, now, bodyZh, bodyEn, JSON.stringify(payload))
    .run();
  return entryId;
}

async function updateEntry(
  db,
  entry,
  { category = entry.category, bodyZh = entry.body_zh, bodyEn = entry.body_en, payload = entry.payload },
) {
  await db
    .prepare("UPDATE entries SET category = ?, body_zh = ?, body_en = ?, payload = ?, updated_at = ? WHERE id = ?")
    .bind(category, bodyZh, bodyEn, JSON.stringify(payload), Date.now(), entry.id)
    .run();
}

const pick = (input, key, fallback) => (Object.hasOwn(input, key) ? input[key] : fallback);

async function removeEntry(c, kind) {
  const entry = await loadEntry(c.env.DB, kind, c.params.id);
  await c.env.DB.prepare("DELETE FROM entries WHERE id = ?").bind(entry.id).run();
  await deleteImagesIfUnused(c.env, imageIdsOf(entry));
  await c.purge(kind);
  return json({ deleted: entry.id });
}

// Notes ---------------------------------------------------------------------

const NOTE = { body_zh: text(BODY_MAX, { required: true }), body_en: text(BODY_MAX), image_ids: idList(9) };

export async function createNote(c) {
  const input = validate(await readJson(c.request), NOTE);
  requireEnglish(c.caller, input);
  const imageIds = input.image_ids ?? [];
  await requireImages(c.env.DB, imageIds);
  const entryId = await insertEntry(c.env.DB, {
    kind: "note",
    bodyZh: input.body_zh,
    bodyEn: input.body_en ?? null,
    payload: { image_ids: imageIds },
  });
  await c.purge("note");
  return respondWith(c, entryId, 201);
}

export async function patchNote(c) {
  const entry = await loadEntry(c.env.DB, "note", c.params.id);
  const input = validate(await readJson(c.request), NOTE, { partial: true });
  requireEnglish(c.caller, input);
  const imageIds = pick(input, "image_ids", entry.payload.image_ids) ?? [];
  await requireImages(c.env.DB, imageIds);
  await updateEntry(c.env.DB, entry, {
    bodyZh: pick(input, "body_zh", entry.body_zh),
    bodyEn: pick(input, "body_en", entry.body_en),
    payload: { ...entry.payload, image_ids: imageIds },
  });
  await deleteImagesIfUnused(
    c.env,
    (entry.payload.image_ids ?? []).filter((x) => !imageIds.includes(x)),
  );
  await c.purge("note");
  return respondWith(c, entry.id);
}

export const deleteNote = (c) => removeEntry(c, "note");

// Listen --------------------------------------------------------------------

const LYRICS_MAX = 20_000;

const LISTEN = {
  url: text(2048, { required: true }),
  track: text(200),
  artist: text(200),
  comment_zh: text(COMMENT_MAX),
  comment_en: text(COMMENT_MAX),
  lyrics: text(LYRICS_MAX),
};

const customLyrics = (source) => ({ found: true, source: "custom", ...lyricsFromLrc(source), checked_at: Date.now() });

async function enrich(videoId) {
  try {
    const meta = await fetchOEmbed(videoId, (target, init) =>
      fetch(target, { ...init, signal: AbortSignal.timeout(3000) }),
    );
    return { ...meta, cover_url: meta.cover, enriched: true };
  } catch {
    return { enriched: false, enrich_attempted_at: Date.now() };
  }
}

function parseListenUrl(value) {
  const parsed = parseYouTubeUrl(value);
  if (!parsed) throw badRequest("url 需要是 YouTube 或 YouTube Music 的视频链接。");
  return parsed.videoId;
}

export async function createListen(c) {
  const input = validate(await readJson(c.request), LISTEN);
  requireEnglish(c.caller, input);
  const videoId = parseListenUrl(input.url);
  const { cover, ...meta } = await enrich(videoId);
  const entryId = await insertEntry(c.env.DB, {
    kind: "listen",
    bodyZh: input.comment_zh ?? "",
    bodyEn: input.comment_en ?? null,
    payload: {
      video_id: videoId,
      ...meta,
      track: input.track ?? null,
      artist: input.artist ?? null,
      ...(input.lyrics ? { lyrics: customLyrics(input.lyrics) } : {}),
    },
  });
  await c.purge("listen");
  return respondWith(c, entryId, 201);
}

export async function patchListen(c) {
  const entry = await loadEntry(c.env.DB, "listen", c.params.id);
  const input = validate(await readJson(c.request), LISTEN, { partial: true });
  requireEnglish(c.caller, input);
  let payload = entry.payload;
  if (input.url) {
    const videoId = parseListenUrl(input.url);
    if (videoId !== payload.video_id) {
      const { cover, ...meta } = await enrich(videoId);
      payload = { video_id: videoId, ...meta, track: payload.track ?? null, artist: payload.artist ?? null };
    }
  }
  payload = {
    ...payload,
    track: pick(input, "track", payload.track ?? null),
    artist: pick(input, "artist", payload.artist ?? null),
  };
  // Another video or song means the stored lyrics may be wrong.
  if (input.url || "track" in input || "artist" in input) delete payload.lyrics;
  if (input.lyrics) payload.lyrics = customLyrics(input.lyrics);
  else if ("lyrics" in input) delete payload.lyrics;
  await updateEntry(c.env.DB, entry, {
    bodyZh: pick(input, "comment_zh", entry.body_zh) ?? "",
    bodyEn: pick(input, "comment_en", entry.body_en),
    payload,
  });
  await c.purge("listen");
  return respondWith(c, entry.id);
}

export const deleteListen = (c) => removeEntry(c, "listen");

// Lyrics -------------------------------------------------------------------
//
// Set by the owner as LRC, or looked up by song title and artist on LRCLIB
// (lrclib.net: free, open, no key), then on NetEase Cloud Music when LRCLIB
// has no timed lyrics, and kept in the entry's payload. A miss or untimed
// lyrics are kept too and retried after a week; a failed request is not kept.

const LRCLIB = "https://lrclib.net/api/search";
const LRCLIB_CLIENT = "personal-site-player/1.0";
const NETEASE = "https://music.163.com/api";
const RETRY_AFTER = 7 * 86_400_000;

async function searchLrclib(params, fetchImpl) {
  const target = `${LRCLIB}?${new URLSearchParams(params)}`;
  const response = await fetchImpl(target, {
    headers: { Accept: "application/json", "User-Agent": LRCLIB_CLIENT },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`lrclib ${response.status}`);
  const records = await response.json();
  return Array.isArray(records) ? records : [];
}

async function findLrclibLyrics({ track, artist }, duration, fetchImpl) {
  const queries = [];
  if (artist) queries.push({ track_name: track, artist_name: artist });
  queries.push({ q: artist ? `${track} ${artist}` : track });
  if (artist) queries.push({ track_name: track });
  for (const params of queries) {
    const found = pickRecord(await searchLrclib(params, fetchImpl), duration);
    if (found) {
      const { record, timed } = found;
      return {
        source: "lrclib",
        timed,
        lines: timed ? parseLrc(record.syncedLyrics) : null,
        plain:
          record.plainLyrics ??
          (record.syncedLyrics
            ? parseLrc(record.syncedLyrics)
                .map((l) => l.text)
                .join("\n")
            : null),
      };
    }
  }
  return null;
}

async function netease(path, init, fetchImpl) {
  const response = await fetchImpl(`${NETEASE}${path}`, {
    ...init,
    headers: { Accept: "application/json", Referer: "https://music.163.com/", ...init.headers },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`netease ${response.status}`);
  return response.json();
}

async function findNeteaseLyrics(song, duration, fetchImpl) {
  const search = await netease(
    "/cloudsearch/pc",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ s: [song.track, song.artist].filter(Boolean).join(" "), type: "1", limit: "10" }),
    },
    fetchImpl,
  );
  const match = pickNeteaseSong(search.result?.songs ?? [], song, duration);
  if (!match) return null;
  const lyric = await netease(`/song/lyric?${new URLSearchParams({ id: match.id, lv: "1" })}`, {}, fetchImpl);
  const found = lyricsFromLrc(lyric.lrc?.lyric);
  return found.timed ? { source: "netease", ...found } : null;
}

export async function findLyrics(song, duration, fetchImpl = fetch) {
  if (!song.track) return null;
  let fromLrclib = null;
  let failure = null;
  try {
    fromLrclib = await findLrclibLyrics(song, duration, fetchImpl);
  } catch (error) {
    failure = error;
  }
  if (fromLrclib?.timed) return fromLrclib;
  const fromNetease = await findNeteaseLyrics(song, duration, fetchImpl).catch(() => null);
  if (fromNetease) return fromNetease;
  if (failure) throw failure;
  return fromLrclib;
}

const lyricsView = (stored) =>
  stored?.found ? { timed: stored.timed, lines: stored.lines, plain: stored.plain } : null;

// GET /listen/:id/lyrics?duration=<seconds>
export async function getLyrics(c) {
  const entry = await loadEntry(c.env.DB, "listen", c.params.id);
  const stored = entry.payload.lyrics;
  const settled = stored?.source === "custom" || (stored?.found && stored.timed);
  if (stored && (settled || Date.now() - stored.checked_at < RETRY_AFTER)) {
    return json({ lyrics: lyricsView(stored) });
  }
  const duration = Number(c.url.searchParams.get("duration")) || null;
  let found;
  try {
    found = await findLyrics(songOf(entry.payload), duration);
  } catch {
    // LRCLIB is down or slow: answer what was kept without remembering this.
    return json({ lyrics: lyricsView(stored) }, { headers: { "X-Edge-Ttl": "300" } });
  }
  const lyrics = found ? { found: true, ...found, checked_at: Date.now() } : { found: false, checked_at: Date.now() };
  // Only a lookup that knew the video's length (the player's) is kept:
  // without it the timings cannot be checked.
  if (!duration) return json({ lyrics: lyricsView(lyrics) }, { headers: { "X-Edge-Ttl": "300" } });
  await c.env.DB.prepare("UPDATE entries SET payload = json_set(payload, '$.lyrics', json(?)) WHERE id = ?")
    .bind(JSON.stringify(lyrics), entry.id)
    .run();
  return json({ lyrics: lyricsView(lyrics) });
}

// Retries oEmbed for a few entries that failed earlier. Runs after reads.
export async function retryEnrichment(env) {
  const cutoff = Date.now() - 10 * 60_000;
  const { results } = await env.DB.prepare(
    `SELECT * FROM entries WHERE kind = 'listen' AND json_extract(payload, '$.enriched') = 0
       AND coalesce(json_extract(payload, '$.enrich_attempted_at'), 0) < ? ORDER BY created_at DESC LIMIT 3`,
  )
    .bind(cutoff)
    .all();
  let changed = false;
  for (const row of results.map(parse)) {
    const { cover, ...meta } = await enrich(row.payload.video_id);
    const { track = null, artist = null } = row.payload;
    await updateEntry(env.DB, row, { payload: { video_id: row.payload.video_id, ...meta, track, artist } });
    changed ||= meta.enriched;
  }
  return changed;
}

// Watch ---------------------------------------------------------------------

export const WATCH_STATUSES = ["watching", "finished"];

// The title is the show's name only; where the owner is in it is season
// and episode; the site adds the season to the title and shows the episode as "第 9 集" / "E9".
const WATCH = {
  title_zh: text(200, { required: true }),
  title_en: text(200),
  season: int(0, 99),
  episode: int(0, 9999),
  status: oneOf(WATCH_STATUSES),
  url: url({ required: true }),
  cover_url: url(),
  comment_zh: text(COMMENT_MAX),
  comment_en: text(COMMENT_MAX),
};

const WATCH_FROM = { ...WATCH, from: id({ required: true }) };
const PROGRESS = { season: int(0, 99), episode: int(0, 9999, { required: true }) };

function progressOf(payload) {
  return payload.progress ?? { season: payload.season ?? null, episode: payload.episode ?? null };
}

export function withProgress(row) {
  const payload = JSON.parse(row.payload);
  if (!payload.progress) return row;
  const { season, episode } = payload.progress;
  return { ...row, payload: JSON.stringify({ ...payload, season, episode }) };
}

export const LATEST_WATCH_SQL = `SELECT * FROM entries WHERE kind = 'watch'
  ORDER BY max(created_at, coalesce(json_extract(payload, '$.progress.at'), 0)) DESC, id DESC LIMIT 1`;

async function sourceOf(db, input) {
  if (!input.from) return {};
  const source = (await loadEntry(db, "watch", input.from)).payload;
  return {
    title_zh: source.title_zh,
    title_en: source.title_en ?? null,
    url: source.url,
    cover_image_id: source.cover_image_id ?? null,
    ...progressOf(source),
  };
}

export async function createWatch(c) {
  const body = await readJson(c.request);
  const input = Object.hasOwn(body, "from")
    ? validate(body, WATCH_FROM, { partial: true })
    : validate(body, WATCH);
  requireEnglish(c.caller, input);
  const base = await sourceOf(c.env.DB, input);
  const cover = input.cover_url ? await storeRemoteImage(c.env, input.cover_url) : null;
  const entryId = await insertEntry(c.env.DB, {
    kind: "watch",
    bodyZh: input.comment_zh ?? "",
    bodyEn: input.comment_en ?? null,
    payload: {
      title_zh: pick(input, "title_zh", base.title_zh),
      title_en: pick(input, "title_en", base.title_en ?? null),
      season: pick(input, "season", base.season ?? null),
      episode: pick(input, "episode", base.episode ?? null),
      status: input.status ?? "watching",
      url: pick(input, "url", base.url),
      cover_image_id: Object.hasOwn(input, "cover_url") ? (cover?.id ?? null) : (base.cover_image_id ?? null),
    },
  });
  await c.purge("watch");
  return respondWith(c, entryId, 201);
}

export async function patchWatch(c) {
  await loadEntry(c.env.DB, "watch", c.params.id);
  const input = validate(await readJson(c.request), WATCH, { partial: true });
  requireEnglish(c.caller, input);
  const newCover = input.cover_url ? await storeRemoteImage(c.env, input.cover_url) : null;
  const entry = await loadEntry(c.env.DB, "watch", c.params.id);
  const payload = { ...entry.payload };
  for (const key of ["title_zh", "title_en", "season", "episode", "url"])
    if (Object.hasOwn(input, key)) payload[key] = input[key];
  if (Object.hasOwn(input, "status")) payload.status = input.status ?? "watching";
  if (payload.progress && Object.hasOwn(input, "season")) payload.progress = { ...payload.progress, season: input.season };
  const oldCover = payload.cover_image_id;
  if (Object.hasOwn(input, "cover_url")) payload.cover_image_id = newCover?.id ?? null;
  await updateEntry(c.env.DB, entry, {
    bodyZh: pick(input, "comment_zh", entry.body_zh) ?? "",
    bodyEn: pick(input, "comment_en", entry.body_en),
    payload,
  });
  if (oldCover !== payload.cover_image_id) await deleteImagesIfUnused(c.env, [oldCover]);
  await c.purge("watch");
  return respondWith(c, entry.id);
}

export async function putWatchProgress(c) {
  const entry = await loadEntry(c.env.DB, "watch", c.params.id);
  const input = validate(await readJson(c.request), PROGRESS);
  const progress = {
    season: pick(input, "season", progressOf(entry.payload).season),
    episode: input.episode,
    at: Date.now(),
  };
  const result = await c.env.DB.prepare(
    `UPDATE entries SET payload = json_set(payload, '$.progress', json(?))
     WHERE id = ? AND coalesce(json_extract(payload, '$.status'), 'watching') != 'finished'`,
  )
    .bind(JSON.stringify(progress), entry.id)
    .run();
  if (!result.meta.changes) {
    throw new ApiError(
      409,
      "watch_finished",
      "这一条已经标记看完了。重看或开始新的一季，请 POST /watch 记一条新的。",
    );
  }
  await c.purge("watch");
  const row = await c.env.DB.prepare("SELECT * FROM entries WHERE id = ?").bind(entry.id).first();
  const [watching] = await serializeEntries(c.env.DB, [withProgress(row)], c.mediaOrigin);
  return json({ watching });
}

export const deleteWatch = (c) => removeEntry(c, "watch");

// Gallery -------------------------------------------------------------------

const CAPTION_MAX = 500;
const GALLERY_PATCH = { category: oneOf(CATEGORIES), caption_zh: text(CAPTION_MAX), caption_en: text(CAPTION_MAX) };

export async function createGalleryItem(c) {
  const { form, bytes } = await readUpload(c.request);
  const fields = {};
  for (const [key, value] of form.entries()) if (key !== "file") fields[key] = value;
  const input = validate(fields, { ...GALLERY_PATCH, category: oneOf(CATEGORIES, { required: true }) });
  requireEnglish(c.caller, input);
  const image = await storeImage(c.env, bytes);
  const entryId = await insertEntry(c.env.DB, {
    kind: "image",
    category: input.category,
    bodyZh: input.caption_zh ?? "",
    bodyEn: input.caption_en ?? null,
    payload: { image_id: image.id },
  });
  await c.purge("image");
  return respondWith(c, entryId, 201);
}

export async function patchGalleryItem(c) {
  const entry = await loadEntry(c.env.DB, "image", c.params.id);
  const input = validate(await readJson(c.request), GALLERY_PATCH, { partial: true });
  requireEnglish(c.caller, input);
  if (input.category === null) throw badRequest("category 不能为空。");
  await updateEntry(c.env.DB, entry, {
    category: input.category ?? entry.category,
    bodyZh: pick(input, "caption_zh", entry.body_zh) ?? "",
    bodyEn: pick(input, "caption_en", entry.body_en),
  });
  await c.purge("image");
  return respondWith(c, entry.id);
}

export const deleteGalleryItem = (c) => removeEntry(c, "image");
