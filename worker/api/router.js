import { CONTENT_VERSION } from "../generated/content.js";
import { authenticate, readCookie, SESSION_COOKIE } from "../lib/auth.js";
import { bump, dataVersion, EDGE_TTL } from "../lib/cachetags.js";
import { ApiError, errorResponse } from "../lib/http.js";
import * as auth from "./auth.js";
import * as entries from "./entries.js";
import * as feeds from "./feeds.js";
import { uploadImage } from "./images.js";
import * as misc from "./misc.js";

// [method, path, handler, options]. `public` routes need no auth and are
// cached at the edge; `open` routes need no auth and are never cached (the
// login flow); everything else needs the token or a console session.
// Keep in sync with skill/openapi.json (checked by worker/api/routes.test.js).
export const ROUTES = [
  ["GET", "/api/v1/timeline", feeds.timeline, { public: true }],
  ["GET", "/api/v1/notes", feeds.listNotes, { public: true }],
  ["GET", "/api/v1/notes/:id", entries.getNote, { public: true }],
  ["GET", "/api/v1/now", feeds.now, { public: true }],
  ["GET", "/api/v1/gallery", feeds.gallery, { public: true }],
  ["GET", "/api/v1/links", misc.listLinks, { public: true }],
  ["GET", "/api/v1/listen", feeds.listListens, { public: true }],
  ["GET", "/api/v1/listen/:id/lyrics", entries.getLyrics, { public: true }],

  ["POST", "/api/v1/notes", entries.createNote],
  ["PATCH", "/api/v1/notes/:id", entries.patchNote],
  ["DELETE", "/api/v1/notes/:id", entries.deleteNote],
  ["POST", "/api/v1/images", uploadImage],
  ["POST", "/api/v1/listen", entries.createListen],
  ["PATCH", "/api/v1/listen/:id", entries.patchListen],
  ["DELETE", "/api/v1/listen/:id", entries.deleteListen],
  ["POST", "/api/v1/watch", entries.createWatch],
  ["PATCH", "/api/v1/watch/:id", entries.patchWatch],
  ["PUT", "/api/v1/watch/:id/progress", entries.putWatchProgress],
  ["DELETE", "/api/v1/watch/:id", entries.deleteWatch],
  ["PUT", "/api/v1/status", misc.putStatus],
  ["PATCH", "/api/v1/status", misc.patchStatusTranslation],
  ["DELETE", "/api/v1/status", misc.deleteStatus],
  ["POST", "/api/v1/gallery", entries.createGalleryItem],
  ["PATCH", "/api/v1/gallery/:id", entries.patchGalleryItem],
  ["DELETE", "/api/v1/gallery/:id", entries.deleteGalleryItem],
  ["POST", "/api/v1/links", misc.createLink],
  ["PATCH", "/api/v1/links/:id", misc.patchLink],
  ["DELETE", "/api/v1/links/:id", misc.deleteLink],
  ["GET", "/api/v1/pending-translations", misc.pendingTranslations],
  ["GET", "/api/v1/export", misc.exportAll],

  ["POST", "/api/v1/auth/login-requests", auth.createLoginRequest, { open: true }],
  ["GET", "/api/v1/auth/login-requests/:code", auth.getLoginRequest],
  ["POST", "/api/v1/auth/login-requests/:code/approve", auth.approveLoginRequest],
  ["POST", "/api/v1/auth/login-requests/:code/deny", auth.denyLoginRequest],
  ["POST", "/api/v1/auth/claim", auth.claimLogin, { open: true }],
  ["GET", "/api/v1/auth/session", auth.currentSession, { open: true }],
  ["GET", "/api/v1/auth/sessions", auth.listSessions],
  ["DELETE", "/api/v1/auth/sessions", auth.deleteAllSessions],
  ["DELETE", "/api/v1/auth/sessions/:id", auth.deleteSession],
  ["POST", "/api/v1/auth/logout", auth.logout],
];

const compiled = ROUTES.map(([method, path, handler, options = {}]) => {
  const names = [];
  const source = path.replace(/:(\w+)/g, (_, name) => {
    names.push(name);
    return "([^/]+)";
  });
  return { method, path, handler, options, regex: new RegExp(`^${source}/?$`), names };
});

export function matchRoute(method, pathname) {
  let pathMatched = false;
  for (const route of compiled) {
    const match = route.regex.exec(pathname);
    if (!match) continue;
    pathMatched = true;
    if (route.method !== method) continue;
    const params = Object.fromEntries(route.names.map((name, i) => [name, decodeURIComponent(match[i + 1])]));
    return { route, params };
  }
  return pathMatched ? { methodNotAllowed: true } : null;
}

const lookupSession = (env) => (sessionId) =>
  env.DB.prepare("SELECT * FROM sessions WHERE id = ?").bind(sessionId).first();

const clientIp = (request) => request.headers.get("CF-Connecting-IP") ?? "local";

async function withinLimit(limiter, key) {
  if (!limiter) return true;
  const { success } = await limiter.limit({ key });
  return success;
}

const RATE_LIMITED = (what) => new ApiError(429, "rate_limited", `${what}太频繁了，过一分钟再试。`);

// Cache key for a public read or a page: the URL plus the build version
// (a deploy never serves output of the previous build) and the data version
// of the tags it depends on (a write anywhere invalidates it everywhere).
export async function cacheKey(href, db) {
  const key = new URL(href);
  key.searchParams.set("_v", CONTENT_VERSION);
  key.searchParams.set("_d", await dataVersion(db, key.pathname));
  return key.href;
}

// `internal` calls come from the Worker rendering a page. The page request
// was already counted and the page itself is cached, so they skip the read
// limit and the API cache (a stale ?query variant must never end up inside
// a freshly purged page).
export async function handleApi(request, env, ctx, { internal = false } = {}) {
  const url = new URL(request.url);
  try {
    const found = matchRoute(request.method, url.pathname);
    if (!found) throw new ApiError(404, "not_found", "没有这个接口。");
    if (found.methodNotAllowed) throw new ApiError(405, "method_not_allowed", "这个接口不支持该请求方法。");
    const { route, params } = found;
    const ip = clientIp(request);

    const c = {
      request,
      env,
      ctx,
      url,
      params,
      // Images live in the public R2 bucket, not on the site origin.
      mediaOrigin: env.MEDIA_ORIGIN,
      purge: (kind) => bump(env.DB, kind),
      lookupSession: lookupSession(env),
    };

    if (route.options.open) {
      if (!internal && !(await withinLimit(env.READ_LIMIT, ip))) throw RATE_LIMITED("请求");
      return await route.handler(c);
    }

    if (route.options.public) {
      if (internal) return await route.handler(c);
      if (!(await withinLimit(env.READ_LIMIT, ip))) throw RATE_LIMITED("请求");
      // The owner (token or console session) always reads fresh data, so a
      // bot listing right after a write sees it even on ?before= pages.
      // Credentials must be valid; a fake header just gets the cached copy.
      const claimsOwner = request.headers.has("Authorization") || readCookie(request, SESSION_COOKIE);
      if (claimsOwner && (await authenticate(request, env, lookupSession(env)).catch(() => null))) {
        return withNoCache(await route.handler(c));
      }
      return await cached(url, env, ctx, () => route.handler(c));
    }

    let caller;
    try {
      caller = await authenticate(request, env, lookupSession(env));
    } catch (error) {
      if (error.status === 401 && !(await withinLimit(env.AUTH_FAIL_LIMIT, ip))) throw RATE_LIMITED("鉴权失败");
      throw error;
    }
    if (caller.kind === "session") {
      ctx.waitUntil(
        env.DB.prepare("UPDATE sessions SET last_used_at = ? WHERE id = ?").bind(Date.now(), caller.id).run(),
      );
    }
    if (
      request.method !== "GET" &&
      !(await withinLimit(env.WRITE_LIMIT, caller.kind === "token" ? "token" : caller.id))
    ) {
      throw RATE_LIMITED("写入");
    }
    c.caller = caller;
    return await route.handler(c);
  } catch (error) {
    return errorResponse(error);
  }
}

function withNoCache(response) {
  const headers = new Headers(response.headers);
  headers.delete("X-Edge-Ttl");
  headers.set("Cache-Control", "no-cache");
  return new Response(response.body, { status: response.status, headers });
}

// Public reads are served from the edge cache (see cacheKey). A handler can
// shorten the lifetime with `X-Edge-Ttl` (e.g. a status that expires
// sooner). Browsers always revalidate.
async function cached(url, env, ctx, produce) {
  const cache = globalThis.caches?.default;
  // If the versions cannot be read, serve uncached rather than fail.
  const key = cache ? await cacheKey(url.href, env.DB).catch(() => null) : null;
  if (key) {
    const hit = await cache.match(key);
    if (hit) {
      const headers = new Headers(hit.headers);
      headers.set("Cache-Control", "no-cache");
      return new Response(hit.body, { status: hit.status, headers });
    }
  }
  const response = await produce();
  const ttl = Math.min(EDGE_TTL, Number(response.headers.get("X-Edge-Ttl") ?? Infinity));
  const headers = new Headers(response.headers);
  headers.delete("X-Edge-Ttl");
  headers.set("Cache-Control", "no-cache");
  const out = new Response(response.body, { status: response.status, headers });
  if (key && response.status === 200) {
    const stored = out.clone();
    const storedHeaders = new Headers(stored.headers);
    storedHeaders.set("Cache-Control", `public, s-maxage=${ttl}`);
    ctx.waitUntil(cache.put(key, new Response(stored.body, { status: 200, headers: storedHeaders })));
  }
  return out;
}
