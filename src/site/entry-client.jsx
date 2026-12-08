import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App, resolve, view } from "./App.jsx";
import { legacyRedirect } from "./router.js";
import "./site.css";

async function start() {
  const root = document.getElementById("root");
  const embedded = document.getElementById("app-data");
  if (root.firstElementChild) {
    // Server-rendered: hydrate with the exact data the HTML was made from.
    const payload = embedded ? JSON.parse(embedded.textContent) : { data: null, status: 200 };
    const initial = view(location.pathname, location.search, payload.data, payload.status);
    hydrateRoot(root, <StrictMode><App initial={initial} /></StrictMode>);
  } else {
    // The Vite dev server serves an empty shell; fetch what the page needs.
    const initial = await resolve(new URL(location.href));
    createRoot(root).render(<StrictMode><App initial={initial} /></StrictMode>);
  }
}

const redirect = legacyRedirect(location.pathname, location.hash);
if (redirect) location.replace(redirect);
else start();
