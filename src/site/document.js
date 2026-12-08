// Fills the built index.html with a rendered page. Shared by the prerender
// script (static pages) and the Worker (dynamic pages) through the SSR
// bundle, so both produce the same <head>.
import { documentTitle, SITE_NAME, SITE_URL } from "./head.js";

const escape = (value = "") =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const absolute = (url) => (url.startsWith("/") ? `${SITE_URL}${url}` : url);

export function headTags(head, { index = true } = {}) {
  const url = `${SITE_URL}${head.path}`;
  const title = documentTitle(head);
  return [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(head.description)}" />`,
    index ? `<link rel="canonical" href="${escape(url)}" />` : `<meta name="robots" content="noindex" />`,
    `<meta property="og:type" content="${head.type}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:url" content="${escape(url)}" />`,
    `<meta property="og:title" content="${escape(title)}" />`,
    `<meta property="og:description" content="${escape(head.description)}" />`,
    `<meta property="og:image" content="${escape(absolute(head.image))}" />`,
    `<meta property="og:locale" content="${(head.locale ?? "zh-CN").replace("-", "_")}" />`,
    head.published ? `<meta property="article:published_time" content="${escape(head.published)}" />` : "",
    `<meta name="twitter:card" content="summary" />`,
  ]
    .filter(Boolean)
    .join("\n    ");
}

// The data a dynamic page was rendered with, for hydration. `<` is escaped
// so user text can never close the script element.
export function payloadScript(payload) {
  const json = JSON.stringify(payload).replace(/</g, "\\u003c");
  return `<script id="app-data" type="application/json">${json}</script>`;
}

export function fillTemplate(template, { html, head, payload, index = true }) {
  return template
    .replace("<!--app-head-->", () => headTags(head, { index }))
    .replace("<!--app-html-->", () => html)
    .replace("<!--app-data-->", () => (payload ? payloadScript(payload) : ""));
}
