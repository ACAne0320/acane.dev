// Geometry of the console window: drag by the title bar, resize from any
// edge or corner, double-click the bar to fill the page. Position and size
// are remembered. On phones (see console.css) the window is full screen and
// none of this applies.
import { useCallback, useEffect, useRef, useState } from "react";

const KEY = "acane.console.window";
const MIN_W = 360;
const MIN_H = 220;
const MARGIN = 8; // the window always stays this far inside the viewport

const phone = () => window.matchMedia("(max-width: 560px)").matches;

function defaults() {
  const w = Math.min(760, window.innerWidth - 32);
  const h = Math.min(460, Math.round(window.innerHeight * 0.6));
  return { x: Math.round((window.innerWidth - w) / 2), y: 72, w, h, max: false };
}

export function clamp(rect, viewport = { width: window.innerWidth, height: window.innerHeight }) {
  const w = Math.max(Math.min(rect.w, viewport.width - 2 * MARGIN), Math.min(MIN_W, viewport.width - 2 * MARGIN));
  const h = Math.max(Math.min(rect.h, viewport.height - 2 * MARGIN), Math.min(MIN_H, viewport.height - 2 * MARGIN));
  const x = Math.min(Math.max(rect.x, MARGIN), viewport.width - w - MARGIN);
  const y = Math.min(Math.max(rect.y, MARGIN), viewport.height - h - MARGIN);
  return { ...rect, x, y, w, h };
}

// New geometry for a drag of (dx, dy) from `start`. `dir` is "move" or a
// combination of n / s / e / w for the edge being dragged; the opposite
// edge stays put.
export function dragged(start, dir, dx, dy) {
  if (dir === "move") return { ...start, x: start.x + dx, y: start.y + dy };
  let { x, y, w, h } = start;
  if (dir.includes("e")) w = Math.max(MIN_W, w + dx);
  if (dir.includes("s")) h = Math.max(MIN_H, h + dy);
  if (dir.includes("w")) {
    w = Math.max(MIN_W, start.w - dx);
    x = start.x + start.w - w;
  }
  if (dir.includes("n")) {
    h = Math.max(MIN_H, start.h - dy);
    y = start.y + start.h - h;
  }
  return { ...start, x, y, w, h };
}

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && ["x", "y", "w", "h"].every((k) => Number.isFinite(saved[k])))
      return clamp({ ...saved, max: Boolean(saved.max) });
  } catch {
    // Fall back to the default place.
  }
  return clamp(defaults());
}

function save(rect) {
  try {
    localStorage.setItem(KEY, JSON.stringify(rect));
  } catch {
    // Remembering the place is a convenience.
  }
}

const place = (element, rect) => {
  element.style.left = `${rect.x}px`;
  element.style.top = `${rect.y}px`;
  element.style.width = `${rect.w}px`;
  element.style.height = `${rect.h}px`;
};

export function useWindow() {
  const ref = useRef(null);
  const [rect, setRect] = useState(read);
  const live = useRef(rect);
  live.current = rect;

  useEffect(() => {
    const onResize = () => setRect((current) => clamp(current));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => save(rect), [rect]);

  // While dragging, move the element directly and commit once at the end,
  // so a long log does not re-render on every pointer move.
  const start = useCallback(
    (dir) => (event) => {
      if (event.button !== 0 || phone() || live.current.max) return;
      if (dir === "move" && event.target.closest("button")) return;
      event.preventDefault();
      const handle = event.currentTarget;
      const from = live.current;
      const { clientX: sx, clientY: sy } = event;
      let next = from;
      handle.setPointerCapture(event.pointerId);
      ref.current.dataset.dragging = "true";
      const move = (e) => {
        next = clamp(dragged(from, dir, e.clientX - sx, e.clientY - sy));
        place(ref.current, next);
      };
      const end = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", end);
        handle.removeEventListener("pointercancel", end);
        delete ref.current.dataset.dragging;
        setRect(next);
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
    },
    [],
  );

  // Filling the page and back animates position and size (console.css,
  // [data-resizing]); dragging never does.
  const toggleMax = useCallback(() => {
    if (phone()) return;
    const element = ref.current;
    element.dataset.resizing = "";
    clearTimeout(element.resizeTimer);
    element.resizeTimer = setTimeout(() => delete element.dataset.resizing, 400);
    setRect((current) => ({ ...current, max: !current.max }));
  }, []);

  const shown = rect.max
    ? { x: MARGIN, y: MARGIN, w: window.innerWidth - 2 * MARGIN, h: window.innerHeight - 2 * MARGIN }
    : rect;
  const style = { left: shown.x, top: shown.y, width: shown.w, height: shown.h };
  return { ref, style, maximized: rect.max, start, toggleMax };
}
