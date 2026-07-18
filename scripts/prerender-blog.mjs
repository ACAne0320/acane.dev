// Prerenders every blog post to a static HTML page at dist/blog/<slug>/
// (plus dist/blog/<slug>/<locale>/ for translations) and writes
// dist/sitemap.xml. Runs after `vite build` so crawlers and link previews
// see real article pages; the terminal app stays the primary experience.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import { buildBlogPosts } from "../src/markdown.js";

const SITE_URL = "https://acane.dev";
const SITE_NAME = "诗浓的小角落";
const DEFAULT_LOCALE = "zh-CN";
const ROOT = dirname(fileURLToPath(import.meta.url));
const BLOG_DIR = join(ROOT, "..", "content", "blog");
const DIST_DIR = join(ROOT, "..", "dist");
const EXCLUDED_FILES = new Set(["README.md", "ARTICLE_TEMPLATE.md"]);

function collectMarkdownFiles(dir = BLOG_DIR, prefix = "") {
  const entries = readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return collectMarkdownFiles(join(dir, entry.name), rel);
    if (!entry.name.endsWith(".md") || EXCLUDED_FILES.has(entry.name)) return [];
    return [rel];
  });
}

function loadPosts() {
  const files = {};
  for (const rel of collectMarkdownFiles()) {
    files[`/content/blog/${rel}`] = readFileSync(join(BLOG_DIR, rel), "utf8");
  }
  return buildBlogPosts(files);
}

function escapeHtml(value = "") {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function postUrl(slug, locale) {
  return locale === DEFAULT_LOCALE
    ? `${SITE_URL}/blog/${slug}/`
    : `${SITE_URL}/blog/${slug}/${locale}/`;
}

const LOCALE_LABELS = { "zh-CN": "中文版", "en-US": "English" };

function renderPage(post, locale, availableLocales) {
  const title = post.title[locale];
  const excerpt = post.excerpt[locale];
  const url = postUrl(post.slug, locale);
  const terminalUrl = `${SITE_URL}/#blog/${post.slug}`;
  const body = marked.parse(post.markdown[locale], { gfm: true, breaks: false });
  const localeLinks = availableLocales
    .filter((other) => other !== locale)
    .map((other) => ` · <a href="${postUrl(post.slug, other)}">${LOCALE_LABELS[other] ?? other}</a>`)
    .join("");
  const openInTerminal = locale === "zh-CN" ? "$ 在终端中打开 →" : "$ open in the terminal →";

  return `<!doctype html>
<html lang="${locale}" data-theme="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="description" content="${escapeHtml(excerpt)}" />
    <meta name="theme-color" content="#1e1e2e" />
    <script src="/init.js"></script>
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${escapeHtml(title)} — ${SITE_NAME}" />
    <meta property="og:description" content="${escapeHtml(excerpt)}" />
    <meta property="og:image" content="${SITE_URL}/apple-touch-icon.png" />
    <meta property="article:published_time" content="${post.date}" />
    <meta name="twitter:card" content="summary" />
    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link rel="icon" type="image/png" href="/favicon-32.png" sizes="32x32" />
    <link rel="stylesheet" href="/fonts/maple-mono-nf-cn/result.css" />
    <title>${escapeHtml(title)} — ${SITE_NAME}</title>
    <style>
      :root {
        --background: #1e1e2e;
        --foreground: #cdd6f4;
        --muted: #9399b2;
        --faint: #6c7086;
        --accent: #a6e3a1;
        --accent-secondary: #89b4fa;
        --heading: #f5e0dc;
        --section: #f9e2af;
        color-scheme: dark;
      }
      :root[data-theme="light"] {
        --background: #eff1f5;
        --foreground: #4c4f69;
        --muted: #6c6f85;
        --faint: #9ca0b0;
        --accent: #3f7f56;
        --accent-secondary: #1e66f5;
        --heading: #8839ef;
        --section: #9a5b13;
        color-scheme: light;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        background: var(--background);
        color: var(--foreground);
        font-family: "Maple Mono NF CN", "SFMono-Regular", Consolas, monospace;
        font-size: 14px;
        line-height: 1.7;
      }
      .page { max-width: 720px; margin: 0 auto; padding: 48px 24px 96px; }
      a { color: var(--accent-secondary); text-decoration: none; }
      a:hover { text-decoration: underline; }
      .breadcrumb { color: var(--faint); margin-bottom: 48px; }
      h1, h2, h3, h4, h5, h6 { color: var(--heading); line-height: 1.35; }
      .meta { color: var(--muted); }
      .excerpt { color: var(--muted); border-left: 3px solid var(--faint); padding-left: 1em; }
      img { max-width: 100%; height: auto; }
      pre { overflow-x: auto; padding: 12px 16px; background: rgba(127, 127, 127, 0.12); border-radius: 6px; }
      code { font-family: inherit; }
      blockquote { color: var(--muted); border-left: 3px solid var(--faint); margin-left: 0; padding-left: 1em; }
      table { border-collapse: collapse; }
      th, td { border: 1px solid var(--faint); padding: 4px 12px; }
      hr { border: 0; border-top: 1px solid var(--faint); margin: 2em 0; }
      .terminal-open { margin-top: 64px; padding-top: 16px; border-top: 1px solid var(--faint); }
      .terminal-open a { color: var(--accent); }
    </style>
  </head>
  <body>
    <main class="page">
      <nav class="breadcrumb"><a href="${SITE_URL}/">~</a> / <a href="${SITE_URL}/#blog">blog</a> / ${post.slug}${localeLinks}</nav>
      <article>
        <h1>${escapeHtml(title)}</h1>
        <p class="meta">${post.date}</p>
        <p class="excerpt">${escapeHtml(excerpt)}</p>
        ${body}
      </article>
      <p class="terminal-open"><a href="${terminalUrl}">${openInTerminal}</a></p>
    </main>
  </body>
</html>
`;
}

function writePage(slug, locale, html) {
  const dir = locale === DEFAULT_LOCALE
    ? join(DIST_DIR, "blog", slug)
    : join(DIST_DIR, "blog", slug, locale);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html);
  return postUrl(slug, locale);
}

function renderSitemap(entries) {
  const urls = entries
    .map(({ loc, lastmod }) => `  <url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

function main() {
  if (!existsSync(DIST_DIR)) throw new Error("dist/ does not exist; run `vite build` first");
  const posts = loadPosts();
  const entries = [{ loc: `${SITE_URL}/`, lastmod: posts[0]?.date }];
  for (const post of posts) {
    const locales = Object.keys(post.markdown).sort();
    for (const locale of locales) {
      const loc = writePage(post.slug, locale, renderPage(post, locale, locales));
      entries.push({ loc, lastmod: post.date });
    }
  }
  writeFileSync(join(DIST_DIR, "sitemap.xml"), renderSitemap(entries));
  console.log(`prerendered ${entries.length - 1} article page(s) from ${posts.length} post(s), wrote sitemap.xml`);
}

main();
