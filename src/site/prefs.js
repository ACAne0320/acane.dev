// Locale and theme live on <html> (set before first paint by
// public/site-init.js). Text for both locales is rendered and CSS shows the
// active one, so switching never re-renders content and hydration always
// matches the zh-CN server markup. React only subscribes for attributes.
import { useSyncExternalStore } from "react";

const LOCALE_KEY = "acane.locale";
const THEME_KEY = "acane.theme";
export const LOCALES = ["zh-CN", "en-US"];

const listeners = new Set();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function store(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Preferences are a convenience; the page works without storage.
  }
}

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Theme and language switches repaint the page as one picture and reveal
// the new one over the old (CSS: html[data-vt], motion section of
// site.css). Without View Transitions, or with reduced motion, the page
// switches in one step, with element fades held off for that frame.
// Returns the transition, if there is one.
function repaint(kind, change, reveal) {
  const root = document.documentElement;
  root.dataset.vt = kind;
  const done = () => {
    if (root.dataset.vt === kind) delete root.dataset.vt;
  };
  if (!document.startViewTransition || reducedMotion()) {
    change();
    requestAnimationFrame(() => requestAnimationFrame(done));
    return null;
  }
  const transition = document.startViewTransition(change);
  if (reveal) transition.ready.then(reveal).catch(() => {});
  transition.finished.finally(done);
  return transition;
}

const readLocale = () => (document.documentElement.lang === "en-US" ? "en-US" : "zh-CN");

export function useLocale() {
  return useSyncExternalStore(subscribe, readLocale, () => "zh-CN");
}

// The new language sweeps down the page behind a faint gold line, which
// exists only for the length of the switch.
export function setLocale(locale) {
  let line = null;
  const transition = repaint("lang", () => {
    document.documentElement.lang = locale;
    store(LOCALE_KEY, locale);
    emit();
    if (document.startViewTransition && !reducedMotion()) {
      document.querySelector(".vt-scan")?.remove(); // one name, one element
      line = document.createElement("div");
      line.className = "vt-scan";
      line.setAttribute("aria-hidden", "true");
      document.body.append(line);
    }
  });
  transition?.finished.finally(() => line?.remove());
}

function systemTheme() {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

const readTheme = () => document.documentElement.dataset.theme || systemTheme();

export function useTheme() {
  return useSyncExternalStore(subscribe, readTheme, () => "light");
}

// A theme switch is one surface: the new theme spreads as a circle from
// where it was asked for (the toggle, or the screen centre from the
// console) over the old one, which holds still underneath.
// The new theme spreads as a circle from where it was asked for (the
// toggle, or the screen centre from the console).
export function setTheme(theme, from) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const x = from?.x ?? width / 2;
  const y = from?.y ?? height / 2;
  const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  repaint(
    "theme",
    () => {
      document.documentElement.dataset.theme = theme;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", theme === "dark" ? "#1C1D21" : "#F7F7F6");
      store(THEME_KEY, theme);
      emit();
    },
    () =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 560, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: "::view-transition-new(root)" },
      ),
  );
}

if (typeof window !== "undefined") {
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", emit);
}
