// SSR bundle used by scripts/prerender.mjs (static pages at build time) and
// by the Worker (dynamic pages per request).
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { posts, profile, projects } from "../lib/content.js";
import { App, view } from "./App.jsx";
import { getHead } from "./head.js";
import { listPaths } from "./router.js";

export { loadRouteData, PageError } from "./data.js";
export { fillTemplate } from "./document.js";
export { documentTitle, SITE_NAME, SITE_URL } from "./head.js";
export { plainText } from "./format.js";
export { view };

export const content = { posts, profile, projects };

export function paths() {
  return listPaths(content);
}

// `data` and `status` come from the API for dynamic routes; static routes
// need neither. Returns the markup, head metadata and the payload the client
// hydrates from.
export function render(path, { search = "", data = null, status } = {}) {
  const state = view(path, search, data, status);
  const html = renderToString(
    <StrictMode>
      <App initial={state} />
    </StrictMode>,
  );
  const headRoute = state.status === 200 ? state.route : { ...state.route, name: state.status === 404 ? "not-found" : "error" };
  const payload = state.route.dynamic || state.status !== 200 ? { data: state.data, status: state.status } : null;
  return { html, head: getHead(headRoute, state.data), status: state.status, route: state.route, payload };
}
