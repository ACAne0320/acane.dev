// Dynamic pages (home, notes, links, shino) and /feed.xml. The page data
// comes from in-process API calls, the markup from the same SSR bundle the
// build uses for static pages, and the result is kept in the edge cache
// keyed on the data version of the tags it shows (lib/cachetags.js).
import { Marked } from "marked";
import { cacheKey, handleApi } from "./api/router.js";
import { ERROR_PAGE, TEMPLATE } from "./generated/shell.js";
import * as ssr from "./generated/ssr/entry-server.js";
import { EDGE_TTL } from "./lib/cachetags.js";
import { PAGE_HEADERS } from "./lib/headers.js";

// Only `before` changes what a page shows; other query strings (tracking
// parameters and the like) share the canonical entry.
function pageKey(url) {
  const key = new URL(url.pathname, url.origin);
  const before = url.searchParams.get("before");
  if (before) key.searchParams.set("before", before);
  return key;
}

function internalGetJson(origin, env, ctx, hints) {
  return async (path) => {
    const response = await handleApi(new Request(new URL(path, origin)), env, ctx, { internal: true });
    const ttl = response.headers.get("X-Edge-Ttl");
    if (ttl) hints.push(Number(ttl));
    return { status: response.status, body: response.status === 200 ? await response.json() : null };
  };
}

function respond(body, { status = 200, type = "text/html; charset=utf-8", head = false } = {}) {
  return new Response(head ? null : body, {
    status,
    headers: { ...PAGE_HEADERS, "Content-Type": type, "Cache-Control": "no-cache" },
  });
}

// Serves from the edge cache, or renders with `produce` and stores the
// result for `ttl` seconds when it is cacheable.
async function cachedPage(request, key, env, ctx, produce) {
  const cache = globalThis.caches?.default;
  const head = request.method === "HEAD";
  const cacheUrl = cache ? await cacheKey(key.href, env.DB).catch(() => null) : null;
  if (cacheUrl) {
    const hit = await cache.match(cacheUrl);
    if (hit) return respond(await hit.text(), { status: hit.status, type: hit.headers.get("Content-Type"), head });
  }
  const { body, status, type, ttl } = await produce();
  if (cacheUrl && ttl > 0) {
    const stored = new Response(body, { status, headers: { "Content-Type": type, "Cache-Control": `public, s-maxage=${Math.floor(ttl)}` } });
    ctx.waitUntil(cache.put(cacheUrl, stored));
  }
  return respond(body, { status, type, head });
}

async function renderPage(url, route, env, ctx) {
  const hints = [];
  const getJson = internalGetJson(url.origin, env, ctx, hints);
  let data = null;
  let status = 200;
  try {
    data = await ssr.loadRouteData(route, url.search, getJson);
  } catch (error) {
    status = error instanceof ssr.PageError ? error.status : 500;
    if (status === 500) console.error("page data failed", url.pathname, error);
  }
  const rendered = ssr.render(url.pathname, { search: url.search, data, status });
  const paged = url.searchParams.has("before");
  const body = ssr.fillTemplate(TEMPLATE, { ...rendered, index: rendered.status === 200 && !paged });

  const ttl = rendered.status >= 500 ? 0 : Math.min(EDGE_TTL, ...hints);
  return { body, status: rendered.status, type: "text/html; charset=utf-8", ttl };
}

export async function handlePage(request, env, ctx) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  if (url.pathname === "/feed.xml") {
    try {
      return await cachedPage(request, new URL("/feed.xml", url.origin), env, ctx, () => renderFeed(url, env, ctx));
    } catch (error) {
      console.error("feed failed", error);
      return new Response("Feed temporarily unavailable", { status: 503, headers: { "Retry-After": "60" } });
    }
  }

  const state = ssr.view(url.pathname, url.search);
  // Static routes and files are prerendered into assets.
  if (!state.route.dynamic) return env.ASSETS.fetch(request);
  if (!url.pathname.endsWith("/")) {
    const target = new URL(url);
    target.pathname = `${url.pathname}/`;
    return Response.redirect(target.href, 301);
  }

  try {
    return await cachedPage(request, pageKey(url), env, ctx, () => renderPage(url, state.route, env, ctx));
  } catch (error) {
    console.error("page render failed", url.pathname, error);
    return respond(ERROR_PAGE, { status: 500, head: request.method === "HEAD" });
  }
}

// --- feed ------------------------------------------------------------------

const xml = (value = "") =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cdata = (value = "") => `<![CDATA[${String(value).replaceAll("]]>", "]]]]><![CDATA[>")}]]>`;

// Raw HTML in Markdown is dropped, as on the site.
const markdown = new Marked({ gfm: true, renderer: { html: () => "" } });

async function renderFeed(url, env, ctx) {
  const getJson = internalGetJson(url.origin, env, ctx, []);
  const { status, body } = await getJson("/api/v1/notes?limit=50");
  if (status !== 200) throw new Error(`notes for feed: ${status}`);
  const site = ssr.SITE_URL;

  const notes = body.items.map((note) => {
    const images = note.images.map((image) => `<p><img src="${xml(image.url)}" alt="" /></p>`).join("");
    return {
      title: `随笔 · ${ssr.plainText(note.body_zh, 24)}`,
      url: `${site}/notes/${note.id}/`,
      date: note.created_at,
      summary: ssr.plainText(note.body_zh, 200),
      html: markdown.parse(note.body_zh) + images,
    };
  });
  const posts = ssr.content.posts.map((post) => {
    const locale = post.markdown["zh-CN"] ? "zh-CN" : Object.keys(post.markdown)[0];
    return {
      title: post.title[locale],
      url: `${site}/blog/${post.slug}/`,
      date: `${post.date}T00:00:00+08:00`,
      summary: post.excerpt[locale],
      html: markdown.parse(post.markdown[locale]),
    };
  });
  const entries = [...notes, ...posts].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 50);

  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${xml(ssr.SITE_NAME)}</title>
    <link>${site}/</link>
    <description>诗浓的文章与随笔</description>
    <language>zh-CN</language>
    <image><url>${site}/shino/avatar.jpg</url><title>${xml(ssr.SITE_NAME)}</title><link>${site}/</link></image>
    <atom:link href="${site}/feed.xml" rel="self" type="application/rss+xml" />
${entries
  .map(
    (entry) => `    <item>
      <title>${xml(entry.title)}</title>
      <link>${entry.url}</link>
      <guid>${entry.url}</guid>
      <pubDate>${new Date(entry.date).toUTCString()}</pubDate>
      <description>${xml(entry.summary)}</description>
      <content:encoded>${cdata(entry.html)}</content:encoded>
    </item>`,
  )
  .join("\n")}
  </channel>
</rss>
`;
  return { body: feed, status: 200, type: "application/rss+xml; charset=utf-8", ttl: EDGE_TTL };
}
