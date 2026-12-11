import { useState } from "react";
import { T } from "../i18n.jsx";
import { Markdown } from "../Markdown.jsx";
import { watchCardTag, watchLabel, watchTitle } from "../format.js";
import { sized } from "../media.js";
import { Lightbox } from "./Lightbox.jsx";
import { PlayButton } from "./Player.jsx";
import { Stamp } from "./When.jsx";

const EXTERNAL = { rel: "noopener noreferrer", target: "_blank" };

// Bilingual user text: English is optional and falls back to Chinese.
export function Bi({ zh, en, as }) {
  return <T as={as} en={en || undefined} zh={zh} />;
}

export function NoteBody({ note }) {
  return (
    <Bi
      as="div"
      en={note.body_en && <Markdown className="text" source={note.body_en} />}
      zh={<Markdown className="text" source={note.body_zh} />}
    />
  );
}

// Social-style picture grids: one picture shows whole; two sit side by
// side; four make a 2×2; three, five to nine fill rows of three. More than
// nine shows the first nine with a "+N" on the last. Clicking a picture
// opens it in the lightbox, which steps through all of them. Items are
// lightbox-shaped (src/site/components/Lightbox.jsx).
const MAX_SHOTS = 9;

export function Shots({ items, label = ["图片", "Pictures"] }) {
  const [open, setOpen] = useState(null);
  if (!items.length) return null;
  const shown = items.slice(0, MAX_SHOTS);
  const extra = items.length - shown.length;
  const n = shown.length;
  const move = (step) =>
    setOpen((current) => (current == null ? current : (current + step + items.length) % items.length));
  return (
    <>
      <div className="shots" data-n={n}>
        {shown.map(({ id, image }, index) => (
          <a
            className="cell"
            href={image.url}
            key={id}
            onClick={(event) => {
              event.preventDefault();
              setOpen(index);
            }}
          >
            <img
              alt=""
              height={image.height}
              loading="lazy"
              {...sized(image.url, n === 1 ? 360 : n === 2 ? 240 : 160)}
              width={image.width}
            />
            {extra > 0 && index === n - 1 && <b className="more-n">+{extra}</b>}
          </a>
        ))}
      </div>
      <Lightbox index={open} items={items} label={label} onClose={() => setOpen(null)} onMove={move} />
    </>
  );
}

// A note's pictures, shaped for Shots.
export const notePictures = (note) => note.images.map((image) => ({ id: image.id, image }));

const CATEGORY = {
  illustration: {
    zh: (n) => (n > 1 ? `${n} 张新立绘` : "新立绘"),
    en: (n) => (n > 1 ? `${n} new illustrations` : "New illustration"),
  },
  reference: {
    zh: (n) => (n > 1 ? `${n} 张新设定图` : "新设定图"),
    en: (n) => (n > 1 ? `${n} new reference sheets` : "New reference sheet"),
  },
};

function permalink(item) {
  if (item.kind === "note") return { href: `/notes/${item.id}/` };
  if (item.kind === "post") return { href: item.path };
  if (item.kind === "images") return { href: "/shino/" };
  return { href: item.url, ...EXTERNAL };
}

function Content({ item }) {
  switch (item.kind) {
    case "note":
      return (
        <>
          <NoteBody note={item} />
          <Shots items={notePictures(item)} />
        </>
      );
    case "listen":
      return (
        <>
          <div className="k">
            <T en="Listening" zh="在听" />
          </div>
          <div className="card">
            <span className="cover">
              <img alt="" loading="lazy" src={item.cover_url} />
              <PlayButton listen={item} />
            </span>
            <a href={item.url} {...EXTERNAL}>
              <h3>{item.track || item.title || "YouTube"}</h3>
              {(item.artist || item.channel) && <span className="sub">{item.artist || item.channel}</span>}
            </a>
          </div>
          {item.comment_zh && (
            <p className="note">
              <Bi en={item.comment_en} zh={item.comment_zh} />
            </p>
          )}
        </>
      );
    case "watch":
      return (
        <>
          <div className="k">
            <T {...watchLabel(item.status)} />
          </div>
          <a className="card" href={item.url} {...EXTERNAL}>
            {item.cover && (
              <span className="poster">
                <img alt="" loading="lazy" src={item.cover.url} />
              </span>
            )}
            <span>
              <h3>
                <Bi {...watchTitle(item)} />
                {watchCardTag(item) && (
                  <span className="ep">
                    <T {...watchCardTag(item)} />
                  </span>
                )}
              </h3>
              {item.comment_zh && (
                <span className="sub">
                  <Bi en={item.comment_en} zh={item.comment_zh} />
                </span>
              )}
            </span>
          </a>
        </>
      );
    case "images": {
      const words = CATEGORY[item.category] ?? CATEGORY.illustration;
      const n = item.items.length;
      return (
        <>
          <div className="k">
            Shino{" "}
            <span className="gap">
              <T en={words.en(n)} zh={words.zh(n)} />
            </span>
          </div>
          <Shots items={item.items} label={["Shino", "Shino"]} />
        </>
      );
    }
    case "post":
      return (
        <>
          <div className="k">
            <T en="New article" zh="写了一篇文章" />
          </div>
          <a className="post-card" href={item.path}>
            <h3>
              <Bi en={item.title_en} zh={item.title_zh} /> <span aria-hidden="true">→</span>
            </h3>
            {item.excerpt_zh && (
              <p className="sub">
                <Bi en={item.excerpt_en} zh={item.excerpt_zh} />
              </p>
            )}
          </a>
        </>
      );
    default:
      return null;
  }
}

// `enter` is the item's position in a batch loaded by scrolling (it rises
// in, staggered); null for items rendered with the page.
export function Entry({ item, now, enter = null }) {
  return (
    <li
      className="it"
      data-enter={enter == null ? undefined : ""}
      style={enter == null ? undefined : { "--i": Math.min(enter, 8) }}
    >
      <a className="meta" {...permalink(item)}>
        <Stamp iso={item.created_at} now={now} />
      </a>
      <div className="body">
        <Content item={item} />
      </div>
    </li>
  );
}
