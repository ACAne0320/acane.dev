import { ApiError, badRequest, json } from "../lib/http.js";
import { MAX_IMAGE_BYTES, extensionFor, processImage } from "../lib/image.js";
import { fetchPublic } from "../lib/netguard.js";
import { ulid } from "../lib/ulid.js";

export const REMOTE_IMAGE_MAX = 5 * 1024 * 1024;

export function imageView(row, mediaOrigin) {
  if (!row) return null;
  return { id: row.id, url: `${mediaOrigin}/${row.r2_key}`, width: row.width, height: row.height };
}

export async function loadImages(db, ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const { results } = await db
    .prepare(`SELECT * FROM images WHERE id IN (${unique.map(() => "?").join(",")})`)
    .bind(...unique)
    .all();
  return new Map(results.map((row) => [row.id, row]));
}

export async function requireImages(db, ids) {
  const found = await loadImages(db, ids);
  const missing = ids.filter((imageId) => !found.has(imageId));
  if (missing.length) throw badRequest(`找不到这些图片：${missing.join("、")}。先用 POST /api/v1/images 上传。`);
  return found;
}

// Validates, strips metadata, writes to R2 and records the row. Returns the row.
export async function storeImage(env, input, sourceUrl = null) {
  if (input.byteLength > MAX_IMAGE_BYTES) throw new ApiError(413, "payload_too_large", "图片不能超过 10MB。");
  let processed;
  try {
    processed = processImage(new Uint8Array(input));
  } catch {
    throw new ApiError(415, "unsupported_media_type", "只接受 PNG、JPEG、WebP 或 GIF 图片，这个文件读不出来。");
  }
  const id = ulid();
  const row = {
    id,
    r2_key: `img/${id.toLowerCase()}.${extensionFor(processed.mime)}`,
    mime: processed.mime,
    width: processed.width,
    height: processed.height,
    bytes: processed.bytes.byteLength,
    source_url: sourceUrl,
    created_at: Date.now(),
  };
  await env.MEDIA.put(row.r2_key, processed.bytes, {
    httpMetadata: { contentType: row.mime, cacheControl: "public, max-age=31536000, immutable" },
  });
  await env.DB.prepare(
    "INSERT INTO images (id, r2_key, mime, width, height, bytes, source_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(row.id, row.r2_key, row.mime, row.width, row.height, row.bytes, row.source_url, row.created_at)
    .run();
  return row;
}

export async function storeRemoteImage(env, url) {
  let bytes;
  try {
    bytes = await fetchPublic(url, { maxBytes: REMOTE_IMAGE_MAX });
  } catch (error) {
    const reason =
      error.message === "blocked_url"
        ? "这个地址不允许下载（只接受公网 https 地址）"
        : error.message === "too_large"
          ? "文件超过 5MB"
          : "下载失败";
    throw new ApiError(422, "remote_image_failed", `图片 ${url} ${reason}。`);
  }
  return storeImage(env, bytes, url);
}

// Reads the `file` field of a multipart request.
export async function readUpload(request) {
  const length = Number(request.headers.get("Content-Length") ?? 0);
  if (length > MAX_IMAGE_BYTES + 64 * 1024) throw new ApiError(413, "payload_too_large", "图片不能超过 10MB。");
  const type = request.headers.get("Content-Type") ?? "";
  if (!type.toLowerCase().startsWith("multipart/form-data")) {
    throw new ApiError(415, "unsupported_media_type", "上传图片需要用 multipart/form-data，文件字段名为 file。");
  }
  const form = await request.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") throw badRequest("缺少 file 字段。");
  return { form, bytes: await file.arrayBuffer() };
}

// An image may be shared by a note, a gallery entry, a watch cover, a link
// or avatar. Only delete it once nothing points at it.
export async function isImageReferenced(db, imageId) {
  const row = await db
    .prepare(
      `SELECT
         EXISTS (SELECT 1 FROM entries, json_each(entries.payload, '$.image_ids') AS j WHERE entries.kind = 'note' AND j.value = ?1)
      OR EXISTS (SELECT 1 FROM entries WHERE kind = 'image' AND json_extract(payload, '$.image_id') = ?1)
      OR EXISTS (SELECT 1 FROM entries WHERE kind = 'watch' AND json_extract(payload, '$.cover_image_id') = ?1)
      OR EXISTS (SELECT 1 FROM links WHERE avatar_image_id = ?1)
      AS used`,
    )
    .bind(imageId)
    .first();
  return Boolean(row?.used);
}

// Objects are served from the bucket's public domain, so a deleted image can
// linger in Cloudflare's cache until it expires.
export async function deleteImagesIfUnused(env, imageIds) {
  for (const imageId of new Set(imageIds.filter(Boolean))) {
    if (await isImageReferenced(env.DB, imageId)) continue;
    const row = await env.DB.prepare("SELECT r2_key FROM images WHERE id = ?").bind(imageId).first();
    if (!row) continue;
    await env.DB.prepare("DELETE FROM images WHERE id = ?").bind(imageId).run();
    await env.MEDIA.delete(row.r2_key);
  }
}

// POST /api/v1/images — attachment upload for notes.
export async function uploadImage({ request, env, mediaOrigin }) {
  const { bytes } = await readUpload(request);
  const row = await storeImage(env, bytes);
  return json({ image: imageView(row, mediaOrigin) }, { status: 201 });
}
