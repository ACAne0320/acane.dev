// End-to-end check of the API against a running Worker (default: local
// `wrangler dev`). Publishes, reads, edits, deletes and exports, runs a
// console login, validates every JSON response against skill/openapi.json,
// then cleans up.
//
//   ACANE_TOKEN=... node scripts/api-smoke.mjs [base-url]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const BASE = (process.argv[2] ?? "http://localhost:8787").replace(/\/$/, "");
const TOKEN = process.env.ACANE_TOKEN ?? readDevVar("API_TOKEN");
const spec = JSON.parse(readFileSync(new URL("../skill/openapi.json", import.meta.url), "utf8"));

function readDevVar(name) {
  try {
    const line = readFileSync(new URL("../.dev.vars", import.meta.url), "utf8").split("\n").find((l) => l.startsWith(`${name}=`));
    return line?.slice(name.length + 1).replace(/^"|"$/g, "");
  } catch {
    return undefined;
  }
}
if (!TOKEN) throw new Error("Set ACANE_TOKEN or API_TOKEN in .dev.vars");

// --- a small JSON Schema checker for the subset openapi.json uses ----------

function resolve(schema) {
  while (schema?.$ref) schema = schema.$ref.slice(2).split("/").reduce((node, key) => node[key], spec);
  return schema;
}

function typeOf(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (Number.isInteger(value)) return "integer";
  return typeof value;
}

function check(value, schema, path = "$") {
  schema = resolve(schema);
  if (!schema) return [];
  const errors = [];
  if (schema.allOf) for (const part of schema.allOf) errors.push(...check(value, part, path));
  if (schema.oneOf) {
    const passing = schema.oneOf.filter((option) => check(value, option, path).length === 0).length;
    if (passing !== 1) errors.push(`${path}: matches ${passing} of oneOf`);
  }
  if ("const" in schema && value !== schema.const) errors.push(`${path}: expected ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: ${JSON.stringify(value)} not in enum`);
  if (schema.type) {
    const types = [schema.type].flat();
    const actual = typeOf(value);
    if (!types.includes(actual) && !(actual === "integer" && types.includes("number"))) errors.push(`${path}: is ${actual}, expected ${types.join("|")}`);
  }
  if (typeOf(value) === "object") {
    for (const key of schema.required ?? []) if (!(key in value)) errors.push(`${path}.${key}: missing`);
    for (const [key, sub] of Object.entries(schema.properties ?? {})) if (key in value) errors.push(...check(value[key], sub, `${path}.${key}`));
  }
  if (typeOf(value) === "array" && schema.items) value.forEach((item, i) => errors.push(...check(item, schema.items, `${path}[${i}]`)));
  return errors;
}

// --- request helper --------------------------------------------------------

let checked = 0;
let lastResponse = null;
async function call(method, path, { body, form, auth = true, headers: extra = {}, expect, specPath = path.replace(/\?.*$/, "").replace(/\/[0-9A-Z]{26}(?=\/|$)/, "/{id}") } = {}) {
  const headers = { ...extra };
  if (auth) headers.Authorization = `Bearer ${TOKEN}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  let response = await fetch(`${BASE}/api/v1${path}`, { method, headers, body: payload });
  if (response.status === 429 && expect !== 429) {
    // The flow makes more than 30 writes; wait out the per-minute limit once.
    console.log("  (rate limited; waiting 61s)");
    await new Promise((resolve) => setTimeout(resolve, 61_000));
    response = await fetch(`${BASE}/api/v1${path}`, { method, headers, body: form ?? payload });
  }
  lastResponse = response;
  const data = await response.json();
  if (expect !== undefined) assert.equal(response.status, expect, `${method} ${path}: ${JSON.stringify(data)}`);

  const op = spec.paths[`/api/v1${specPath}`]?.[method.toLowerCase()];
  assert.ok(op, `no spec for ${method} ${specPath}`);
  const declared = op.responses[String(response.status)];
  assert.ok(declared, `${method} ${path} returned undeclared status ${response.status}`);
  const schema = resolve(declared).content["application/json"].schema;
  const problems = check(data, schema);
  assert.deepEqual(problems, [], `${method} ${path} response does not match openapi.json`);
  checked++;
  return data;
}

// A real 2x1 PNG with a tEXt chunk that must not survive the upload.
function pngWithText() {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const pixels = deflateSync(Buffer.from([0, 247, 206, 217, 134, 101, 54]));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("tEXt", Buffer.from("Location\0secret home address", "latin1")),
    chunk("IDAT", pixels),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const fileForm = (fields = {}) => {
  const form = new FormData();
  form.append("file", new Blob([pngWithText()], { type: "image/png" }), "smoke.png");
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return form;
};

// --- the flow --------------------------------------------------------------

const step = (name) => console.log(`- ${name}`);
// Images are served from the public bucket, not the Worker. Against local
// `wrangler dev` there is no public bucket, so read local R2 directly.
const IS_LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(BASE);
async function readImage(href) {
  if (!IS_LOCAL) {
    const response = await fetch(href);
    return response.ok ? Buffer.from(await response.arrayBuffer()) : null;
  }
  const key = new URL(href).pathname.replace(/^\/(api\/dev-media\/)?/, "");
  try {
    return execFileSync("npx", ["wrangler", "r2", "object", "get", `nyaashino/${key}`, "--local", "--pipe"], { stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

step("auth is required for writes");
await call("POST", "/notes", { body: { body_zh: "x" }, auth: false, expect: 401 });
const bad = await fetch(`${BASE}/api/v1/notes`, { method: "POST", headers: { Authorization: "Bearer wrong", "Content-Type": "application/json" }, body: "{}" });
assert.equal(bad.status, 401);

step("validation errors name the field");
const invalid = await call("POST", "/notes", { body: { body_zh: "", typo: 1 }, expect: 400 });
assert.ok(invalid.error.details.body_zh && invalid.error.details.typo);

step("image upload strips metadata");
const { image } = await call("POST", "/images", { form: fileForm(), expect: 201 });
assert.equal(image.width, 2);
assert.equal(image.height, 1);
// The origin is MEDIA_ORIGIN: r2.acane.dev, or /api/dev-media locally.
assert.match(image.url, /\/img\/[0-9a-z]{26}\.png$/);
const stored = await readImage(image.url);
assert.ok(stored, "uploaded image is missing from R2");
assert.ok(stored.subarray(1, 4).toString() === "PNG", "upload did not come back as a PNG");
assert.ok(!stored.includes("secret home address"), "tEXt chunk was not stripped");
const notImage = new FormData();
notImage.append("file", new Blob(["<svg onload=alert(1)>"], { type: "image/png" }), "x.png");
await call("POST", "/images", { form: notImage, expect: 415 });

step("notes: create, read, edit, list");
const { note } = await call("POST", "/notes", { body: { body_zh: "冒烟测试：随笔。", body_en: "Smoke test: a note.", image_ids: [image.id] }, expect: 201 });
assert.equal(note.images[0].id, image.id);
await call("GET", `/notes/${note.id}`, { auth: false, expect: 200 });
const edited = await call("PATCH", `/notes/${note.id}`, { body: { body_en: "Smoke test note." }, expect: 200 });
assert.equal(edited.note.body_en, "Smoke test note.");
const notes = await call("GET", "/notes?limit=5", { expect: 200 }); // with the token: never cached
assert.ok(notes.items.some((n) => n.id === note.id));
await call("POST", "/notes", { body: { body_zh: "x", body_en: "x", image_ids: ["01ARZ3NDEKTSV4RRFFQ69G5FAV"] }, expect: 400 });

step("listen: YouTube links only");
const { listen } = await call("POST", "/listen", { body: { url: "https://youtu.be/dQw4w9WgXcQ?si=x", comment_zh: "冒烟测试", comment_en: "Smoke test" }, expect: 201 });
assert.equal(listen.video_id, "dQw4w9WgXcQ");
await call("POST", "/listen", { body: { url: "https://open.spotify.com/track/1" }, expect: 400 });

step("watch: remote covers must be public https");
const { watch } = await call("POST", "/watch", { body: { title_zh: "冒烟测试剧", title_en: "Smoke Test Show", season: 1, episode: 3, url: "https://example.com/show" }, expect: 201 });
assert.equal(watch.season, 1);
assert.equal(watch.episode, 3);
// The bot must send English with Chinese, in the same request.
const noEnglish = await call("POST", "/watch", { body: { title_zh: "只有中文", url: "https://example.com/show" }, expect: 400 });
assert.ok(noEnglish.error.details.title_en);
await call("POST", "/watch", { body: { title_zh: "x", title_en: "x", url: "https://example.com", cover_url: "https://127.0.0.1/a.png" }, expect: 422 });

step("watch: progress moves Now, not the card; finishing carries the show over");
assert.equal(watch.status, "watching");
const progressed = await call("PUT", `/watch/${watch.id}/progress`, { body: { episode: 5 }, expect: 200 });
assert.equal(progressed.watching.episode, 5);
assert.equal(progressed.watching.season, 1);
let watchNow = await call("GET", "/now", { auth: false, expect: 200 });
assert.equal(watchNow.watching.id, watch.id);
assert.equal(watchNow.watching.episode, 5);
const watchCard = (await call("GET", "/timeline?limit=50", { auth: false, expect: 200 })).items.find((i) => i.id === watch.id);
assert.equal(watchCard.episode, 3);
assert.equal(watchCard.updated_at, watch.updated_at);
const { watch: finished } = await call("POST", "/watch", { body: { from: watch.id, status: "finished", comment_zh: "冒烟测试看完了", comment_en: "Smoke test finished" }, expect: 201 });
assert.equal(finished.title_en, "Smoke Test Show");
assert.equal(finished.episode, 5);
assert.equal(finished.status, "finished");
watchNow = await call("GET", "/now", { auth: false, expect: 200 });
assert.equal(watchNow.watching.id, finished.id);
assert.equal(watchNow.watching.status, "finished");
await call("PUT", `/watch/${finished.id}/progress`, { body: { episode: 6 }, expect: 409 });
await call("PUT", `/watch/${watch.id}/progress`, { body: { season: 1 }, expect: 400 });

step("status: set, read through /now, translate, clear (cache is purged)");
await call("PUT", "/status", { body: { emoji: "🍵", text_zh: "冒烟测试中", text_en: "Smoke testing", mood: "fidget", clear_after: "1h" }, expect: 200 });
let now = await call("GET", "/now", { auth: false, expect: 200 });
assert.equal(now.status.text_zh, "冒烟测试中");
assert.equal(now.listening.id, listen.id);
assert.equal(now.watching.id, finished.id);
await call("PATCH", "/status", { body: { text_en: "Smoke testing" }, expect: 200 });
now = await call("GET", "/now", { auth: false, expect: 200 });
assert.equal(now.status.text_en, "Smoke testing");
await call("PUT", "/status", { body: { emoji: "x", text_zh: "x", text_en: "x", mood: "angry" }, expect: 400 });

step("gallery: category required, only illustration or reference");
const missing = await call("POST", "/gallery", { form: fileForm(), expect: 400 });
assert.ok(missing.error.details.category);
const { item } = await call("POST", "/gallery", { form: fileForm({ category: "illustration", caption_zh: "冒烟测试立绘", caption_en: "Smoke test picture" }), expect: 201 });
await call("POST", "/gallery", { form: fileForm({ category: "sticker" }), expect: 400 });
await call("PATCH", `/gallery/${item.id}`, { body: { caption_en: "Smoke test illustration" }, expect: 200 });
const gallery = await call("GET", "/gallery?category=illustration", { auth: false, expect: 200 });
assert.ok(gallery.items.every((g) => g.category === "illustration"));

step("timeline: entries, grouped images, posts");
const timeline = await call("GET", "/timeline?limit=50", { auth: false, expect: 200 });
const kinds = new Set(timeline.items.map((i) => i.kind));
for (const kind of ["note", "listen", "watch", "images", "post"]) assert.ok(kinds.has(kind), `timeline lacks ${kind}`);

step("links");
const { link } = await call("POST", "/links", { body: { name: "冒烟测试", url: "https://example.com", desc_zh: "测试", desc_en: "Test", sort: 5 }, expect: 201 });
await call("PATCH", `/links/${link.id}`, { body: { sort: 1 }, expect: 200 });
assert.ok((await call("GET", "/links", { auth: false, expect: 200 })).items.some((l) => l.id === link.id));

step("pending translations and export");
// Console posts can lack English; clearing it here stands in for one.
await call("PATCH", `/listen/${listen.id}`, { body: { comment_en: null }, expect: 200 });
await call("PATCH", `/links/${link.id}`, { body: { desc_en: null }, expect: 200 });
const pending = await call("GET", "/pending-translations", { expect: 200 });
assert.ok(pending.items.some((p) => p.id === listen.id && p.fields.comment_en));
assert.ok(pending.items.some((p) => p.id === link.id));
assert.ok(!pending.items.some((p) => p.id === note.id), "translated note still pending");
const dump = await call("GET", "/export", { expect: 200 });
assert.ok(dump.tables.entries.some((e) => e.id === note.id));

step("console login: request, approve, claim once, session, logout");
{
  const login = await call("POST", "/auth/login-requests", { auth: false, expect: 201 });
  const byCode = (suffix = "") => ({ path: `/auth/login-requests/${login.code}${suffix}`, specPath: `/auth/login-requests/{code}${suffix}` });
  const claim = () => call("POST", "/auth/claim", { auth: false, body: { claim_secret: login.claim_secret }, expect: 200 });
  assert.equal((await claim()).state, "pending");
  await call("GET", byCode().path, { auth: false, expect: 401, specPath: byCode().specPath });
  assert.ok((await call("GET", byCode().path, { expect: 200, specPath: byCode().specPath })).device.label);
  await call("POST", byCode("/approve").path, { expect: 200, specPath: byCode("/approve").specPath });
  await call("POST", byCode("/approve").path, { expect: 409, specPath: byCode("/approve").specPath });
  assert.equal((await claim()).state, "approved");
  const cookie = lastResponse.headers.get("set-cookie").split(";")[0];
  assert.match(cookie, /^__Host-acane_session=.{40,}$/);
  assert.equal((await claim()).state, "expired", "a login can be claimed only once");

  const session = { Cookie: cookie, "X-Acane-Console": "1", Origin: BASE };
  const current = await call("GET", "/auth/session", { auth: false, headers: session, expect: 200 });
  assert.ok(current.session?.id);
  assert.ok((await call("GET", "/auth/sessions", { auth: false, headers: session, expect: 200 })).items.some((item) => item.current));
  await call("PUT", "/status", { auth: false, headers: { Cookie: cookie }, body: { emoji: "x", text_zh: "x" }, expect: 403 });
  await call("POST", "/auth/logout", { auth: false, headers: session, expect: 200 });
  assert.equal((await call("GET", "/auth/session", { auth: false, headers: session, expect: 200 })).session, null);

  const refused = await call("POST", "/auth/login-requests", { auth: false, expect: 201 });
  await call("POST", `/auth/login-requests/${refused.code}/deny`, { expect: 200, specPath: "/auth/login-requests/{code}/deny" });
  const denied = await call("POST", "/auth/claim", { auth: false, body: { claim_secret: refused.claim_secret }, expect: 200 });
  assert.equal(denied.state, "denied");
}

step("clean up");
await call("DELETE", "/status", { expect: 200 });
assert.equal((await call("GET", "/now", { auth: false, expect: 200 })).status, null);
await call("DELETE", `/notes/${note.id}`, { expect: 200 });
await call("GET", `/notes/${note.id}`, { auth: false, expect: 404 });
assert.equal(await readImage(image.url), null, "unused image was not deleted");
await call("DELETE", `/listen/${listen.id}`, { expect: 200 });
await call("DELETE", `/watch/${watch.id}`, { expect: 200 });
await call("DELETE", `/watch/${finished.id}`, { expect: 200 });
await call("DELETE", `/gallery/${item.id}`, { expect: 200 });
await call("DELETE", `/links/${link.id}`, { expect: 200 });
console.log(`\nok: ${checked} responses matched openapi.json`);
