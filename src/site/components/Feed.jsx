import { useEffect, useRef, useState } from "react";
import { browserGetJson } from "../data.js";
import { T } from "../i18n.jsx";
import { useShowLoader } from "../loading.js";
import { Entry } from "./Entry.jsx";
import { useNow } from "./When.jsx";

// A list page from the API that keeps loading older items as the reader
// nears the bottom. Without JavaScript the "older" link pages through
// ?before= instead.
export function Feed({ page, source, basePath, before }) {
  const now = useNow();
  const [items, setItems] = useState(page.items);
  const [cursor, setCursor] = useState(page.next_cursor);
  const [state, setState] = useState("idle");
  const sentinel = useRef(null);
  // Items loaded by scrolling rise in; the first page is already there.
  const initial = useRef(page.items.length);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !cursor || state !== "idle" || !("IntersectionObserver" in window)) return undefined;
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setState("loading");
        const { status, body } = await browserGetJson(`${source}?before=${encodeURIComponent(cursor)}`).catch(() => ({
          status: 0,
        }));
        if (status !== 200) {
          setState("failed");
          return;
        }
        setItems((current) => {
          const seen = new Set(current.map((item) => item.id));
          return [...current, ...body.items.filter((item) => !seen.has(item.id))];
        });
        setCursor(body.next_cursor);
        setState("idle");
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, source, state]);

  const showLoading = useShowLoader(state === "loading");

  if (!items.length) {
    return (
      <div className="empty">
        <img alt="" height="48" src="/shino/avatar.webp" width="48" />
        <T en="Nothing jotted down yet. Check back in a bit." zh="还没记下什么，过几天再来翻翻。" />
      </div>
    );
  }

  return (
    <>
      <ul className="tl">
        {items.map((item, index) => (
          <Entry
            enter={index >= initial.current ? index - initial.current : null}
            item={item}
            key={item.id}
            now={now}
          />
        ))}
      </ul>
      <p className="more" ref={sentinel}>
        {cursor ? (
          <a
            href={`${basePath}?before=${encodeURIComponent(cursor)}`}
            onClick={(event) => {
              if (state !== "failed") return;
              event.preventDefault();
              setState("idle");
            }}
          >
            {showLoading ? (
              <T en="Loading…" zh="加载中…" />
            ) : state === "failed" ? (
              <T en="Couldn't load. Try again" zh="没加载出来，点这里重试" />
            ) : (
              <T en="Older →" zh="更早的 →" />
            )}
          </a>
        ) : (
          <T en="That's everything." zh="就这些了。" />
        )}
        {before && (
          <>
            {" "}
            <a className="gap" href={basePath}>
              <T en="Back to latest" zh="回到最新" />
            </a>
          </>
        )}
      </p>
    </>
  );
}
