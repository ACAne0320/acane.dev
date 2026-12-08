import { useEffect, useRef } from "react";
import { dayOf } from "../format.js";
import { T } from "../i18n.jsx";
import { useLocale } from "../prefs.js";
import { Icon } from "./Icon.jsx";

// Items are gallery-shaped: { id, image: { url, width, height }, caption_zh?,
// caption_en?, created_at? }.
export const captionOf = (item, en) => (en ? item.caption_en || item.caption_zh : item.caption_zh) ?? "";

export function Lightbox({ items, index, label, onClose, onMove }) {
  const en = useLocale() === "en-US";
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    if (index == null) {
      if (node.open) node.close();
      return;
    }
    if (!node.open) node.showModal();
  }, [index]);
  useEffect(() => {
    const onKey = (event) => {
      if (index == null) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      onMove(event.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onMove]);
  // Keep showing the last picture while the dialog fades out.
  const last = useRef(null);
  if (index != null) last.current = items[index];
  const item = last.current;
  return (
    <dialog aria-label={en ? label[1] : label[0]} className="lightbox" onClose={onClose} ref={dialog}>
      {item && (
        <div className="stage" onClick={(event) => event.target === event.currentTarget && onClose()}>
          <img
            alt={captionOf(item, en)}
            height={item.image.height}
            key={item.id}
            src={item.image.url}
            width={item.image.width}
          />
          <p>
            {item.caption_zh ? <T en={item.caption_en || undefined} zh={item.caption_zh} /> : null}{" "}
            {item.created_at ? dayOf(item.created_at) : null}
          </p>
          <button aria-label={en ? "Close" : "关闭"} className="x" onClick={onClose} type="button">
            <Icon name="close" />
          </button>
          {items.length > 1 && (
            <>
              <button aria-label={en ? "Previous" : "上一张"} className="p" onClick={() => onMove(-1)} type="button">
                <Icon name="prev" />
              </button>
              <button aria-label={en ? "Next" : "下一张"} className="n" onClick={() => onMove(1)} type="button">
                <Icon name="next" />
              </button>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
