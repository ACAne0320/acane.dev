import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { posts, projects } from "../lib/content.js";
import { Footer } from "./components/Footer.jsx";
import { Header } from "./components/Header.jsx";
import { MiniPlayer } from "./components/Player.jsx";
import { closeConsole, consoleOpen, openConsole, toggleConsole, useConsole } from "./console/state.js";
import { browserGetJson, loadRouteData, PageError } from "./data.js";
import { documentTitle, getHead } from "./head.js";
import { T } from "./i18n.jsx";
import { useLocale } from "./prefs.js";
import { About } from "./pages/About.jsx";
import { ErrorPage, NotFound } from "./pages/Errors.jsx";
import { Home } from "./pages/Home.jsx";
import { Links } from "./pages/Links.jsx";
import { Note, NotesIndex } from "./pages/Notes.jsx";
import { Project, ProjectsIndex } from "./pages/Projects.jsx";
import { Shino } from "./pages/Shino.jsx";
import { BlogIndex, Post } from "./pages/Writing.jsx";
import { setNavigator } from "./navigation.js";
import { matchRoute } from "./router.js";

// The console loads on first open; most visitors never press ~.
const Console = lazy(() => import("./console/Console.jsx"));

export const CONTENT = { posts, projects };

// What a URL renders: the route, the API data for dynamic routes, and an
// HTTP-like status (404 when the data says the thing does not exist).
export function view(path, search = "", data = null, status = 200) {
  const route = matchRoute(path, CONTENT);
  if (route.name === "not-found") return { route, search, data: null, status: 404 };
  return { route, search, data, status };
}

function Page({ state }) {
  const { route, data, status } = state;
  if (status === 404) return <NotFound />;
  if (status !== 200) return <ErrorPage status={status} />;
  const { slug, locale } = route.params;
  switch (route.name) {
    case "home":
      return <Home data={data} />;
    case "notes":
      return <NotesIndex data={data} />;
    case "note":
      return <Note data={data} />;
    case "links":
      return <Links data={data} />;
    case "shino":
      return <Shino data={data} />;
    case "blog":
      return <BlogIndex />;
    case "post":
      return <Post locale={locale} slug={slug} />;
    case "projects":
      return <ProjectsIndex />;
    case "project":
      return <Project slug={slug} />;
    case "about":
      return <About />;
    default:
      return <NotFound />;
  }
}

function isTyping(target) {
  return (
    target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

export async function resolve(url) {
  const next = view(url.pathname, url.search);
  if (!next.route.dynamic || next.status !== 200) return next;
  try {
    return { ...next, data: await loadRouteData(next.route, url.search, browserGetJson) };
  } catch (error) {
    return { ...next, status: error instanceof PageError ? error.status : 500 };
  }
}

// Same-origin links render in place, wrapped in a view transition; dynamic
// pages fetch their data first. Files (feed, images) and links marked
// data-reload still load as full pages.
function useClientNavigation(setState) {
  const scrollPositions = useRef(new Map());

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let key = history.state?.key ?? Math.random().toString(36).slice(2);
    // Position in this tab's history, so Back can play the reverse motion.
    let depth = history.state?.depth ?? 0;
    let latest = 0;
    history.replaceState({ key, depth }, "");

    // `motion`: "forward" | "back" (the page slides) or "none" (a refresh
    // after a console write swaps in place).
    async function render(url, scrollTop, motion = "forward") {
      const ticket = ++latest;
      const next = await resolve(url);
      if (ticket !== latest) return; // a newer navigation won
      const update = () => {
        flushSync(() => setState(next));
        const anchor = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
        if (anchor) anchor.scrollIntoView();
        else window.scrollTo(0, scrollTop);
      };
      if (motion === "none" || !document.startViewTransition || reduced.matches) {
        update();
        return;
      }
      const root = document.documentElement;
      root.dataset.vt = motion;
      document.startViewTransition(update).finished.finally(() => {
        if (root.dataset.vt === motion) delete root.dataset.vt;
      });
    }

    function go(url) {
      if (url.href === location.href) {
        window.scrollTo({ top: 0, behavior: reduced.matches ? "auto" : "smooth" });
        return;
      }
      scrollPositions.current.set(key, window.scrollY);
      key = Math.random().toString(36).slice(2);
      depth += 1;
      history.pushState({ key, depth }, "", url.pathname + url.search + url.hash);
      render(url, 0);
    }

    function onClick(event) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = event.target.closest?.("a[href]");
      if (
        !link ||
        (link.target && link.target !== "_self") ||
        link.hasAttribute("download") ||
        link.hasAttribute("data-reload")
      )
        return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || /\.[a-z0-9]+$/i.test(url.pathname)) return;
      if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
      event.preventDefault();
      go(url);
    }

    function onPopState(event) {
      scrollPositions.current.set(key, window.scrollY);
      key = event.state?.key ?? key;
      const to = event.state?.depth ?? 0;
      const motion = to < depth ? "back" : "forward";
      depth = to;
      render(new URL(location.href), scrollPositions.current.get(key) ?? 0, motion);
    }

    // ~ (or the backtick under it) opens and closes the console; Esc closes.
    // Inside the console's own input the console handles the keys itself.
    function onKeyDown(event) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      // A picture viewer on top keeps the keyboard.
      if (document.querySelector("dialog[open]")) return;
      if (event.key === "~" || event.key === "`") {
        event.preventDefault();
        toggleConsole();
      } else if (event.key === "Escape" && consoleOpen()) {
        closeConsole();
      }
    }

    // /?console=1 (where the old /terminal/ now points) opens the console.
    const params = new URLSearchParams(location.search);
    if (params.has("console")) {
      params.delete("console");
      const query = params.toString();
      history.replaceState(history.state, "", location.pathname + (query ? `?${query}` : "") + location.hash);
      openConsole();
    }

    setNavigator({
      go: (href) => go(new URL(href, location.href)),
      refresh: () => render(new URL(location.href), window.scrollY, "none"),
    });

    document.addEventListener("click", onClick);
    window.addEventListener("popstate", onPopState);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("keydown", onKeyDown);
      setNavigator(null);
    };
  }, [setState]);
}

export function App({ initial }) {
  const [state, setState] = useState(initial);
  useClientNavigation(setState);
  const { route } = state;
  const locale = useLocale();

  useEffect(() => {
    const head = getHead(
      state.status === 200 ? route : { ...route, name: state.status === 404 ? "not-found" : "error" },
      state.data,
    );
    document.title = documentTitle(head, locale);
  }, [state, route, locale]);

  return (
    <div className={route.name === "shino" ? "col wide" : "col"}>
      <a className="skip-link" href="#main">
        <T en="Skip to content" zh="跳到正文" />
      </a>
      <Header route={route} />
      <main id="main" key={route.path + state.search}>
        <Page state={state} />
      </main>
      <Footer route={route} />
      <MiniPlayer />
      <ConsoleHost />
    </div>
  );
}

function ConsoleHost() {
  const { open, loaded } = useConsole();
  if (!loaded) return null;
  return (
    <Suspense fallback={null}>
      <Console open={open} />
    </Suspense>
  );
}
