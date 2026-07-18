import { useEffect, useRef, useState } from "react";
import { localize } from "./content.js";
import { MarkdownTerminal } from "./MarkdownTerminal.jsx";

export function ContentPager({ copy, locale, onExit, post }) {
  const viewportRef = useRef(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;

    const updateProgress = () => {
      const distance = viewport.scrollHeight - viewport.clientHeight;
      setProgress(distance <= 0 ? 100 : Math.round((viewport.scrollTop / distance) * 100));
    };

    viewport.scrollTo({ top: 0 });
    viewport.focus({ preventScroll: true });
    updateProgress();
    viewport.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
    return () => {
      viewport.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, [post.slug]);

  useEffect(() => {
    const handleReaderKeys = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const interactive = event.target instanceof Element && event.target.closest("a, button, input, textarea, select");
      if (interactive && event.key !== "Escape") return;

      const viewport = viewportRef.current;
      if (!viewport) return;
      const page = Math.max(160, viewport.clientHeight * 0.82);
      const behavior = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      const key = event.key.toLowerCase();

      if (key === "q" || event.key === "Escape") {
        event.preventDefault();
        onExit();
      } else if (key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        viewport.scrollBy({ top: 56, behavior });
      } else if (key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        viewport.scrollBy({ top: -56, behavior });
      } else if (event.key === "PageDown" || event.key === " ") {
        event.preventDefault();
        viewport.scrollBy({ top: page, behavior });
      } else if (event.key === "PageUp") {
        event.preventDefault();
        viewport.scrollBy({ top: -page, behavior });
      } else if (event.key === "Home") {
        event.preventDefault();
        viewport.scrollTo({ top: 0, behavior });
      } else if (event.key === "End") {
        event.preventDefault();
        viewport.scrollTo({ top: viewport.scrollHeight, behavior });
      }
    };

    window.addEventListener("keydown", handleReaderKeys);
    return () => window.removeEventListener("keydown", handleReaderKeys);
  }, [onExit]);

  function refocusReader(event) {
    if (event.target instanceof Element && event.target.closest("a, button, input, textarea, select")) return;
    requestAnimationFrame(() => {
      if (!window.getSelection()?.toString()) viewportRef.current?.focus({ preventScroll: true });
    });
  }

  return (
    <section
      aria-label={`${copy.readerLabel}: ${localize(post.title, locale)}`}
      className="content-pager"
      onPointerUp={refocusReader}
      ref={viewportRef}
      tabIndex={-1}
    >
      <header className="pager-toolbar">
        <span className="pager-title">{copy.blogTitle.toLowerCase()} · {localize(post.title, locale)}</span>
        <span className="pager-progress" aria-label={`${copy.readerProgress}: ${progress}%`}>{progress}%</span>
      </header>

      <article className="pager-document">
        <h1 className="pager-heading">{localize(post.title, locale)}</h1>
        <div className="pager-meta">
          <span>{post.date}</span>
          <span>{copy.readerKeys}</span>
        </div>
        <p className="pager-excerpt">{localize(post.excerpt, locale)}</p>
        <MarkdownTerminal source={localize(post.markdown, locale)} />
        <p className="pager-end">{copy.readerEnd}</p>
      </article>

      <footer className="pager-footer">
        <span>{copy.readerKeys}</span>
        <button className="pager-exit" onClick={onExit} type="button">[q] {copy.readerExit}</button>
      </footer>
    </section>
  );
}
