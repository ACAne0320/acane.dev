import { useState } from "react";
import { Bi } from "../components/Entry.jsx";
import { Icon } from "../components/Icon.jsx";
import { captionOf, Lightbox } from "../components/Lightbox.jsx";
import { T } from "../i18n.jsx";
import { useLocale } from "../prefs.js";
import { justify, rowHeight } from "../justify.js";
import { sized } from "../media.js";
import { STICKER_PACKS } from "../stickers.js";

const SWATCHES = ["#F4F5F6", "#C8B084", "#F7CED9", "#E2E1DF", "#4A4B50"];

const TRAITS = [
  ["头发", "Hair", "雪白长直，一根呆毛", "Long, straight and snow white, with one ahoge"],
  ["眼睛", "Eyes", "浅茶金，全身唯一的暖色", "Pale tea-gold, her only warm color"],
  ["标志", "Signature", "粉色小猫发夹，从不离身", "A pink cat hair clip she never takes off"],
  ["小习惯", "Habit", "发呆时绕卫衣抽绳玩", "Twirls her hoodie strings while spacing out"],
];

// The wardrobe at the top of the page: same pose, same backdrop, four
// outfits. The page shows a WebP made from each original; the viewer opens the original
// PNG.
const LOOKS = [
  ["hoodie", "居家 · 卫衣", "Home · Hoodie", "卫衣", "Hoodie"],
  ["tshirt", "居家 · T 恤", "Home · Tee", "T 恤", "Tee"],
  ["jk", "外出 · JK", "Out · JK", "JK", "JK"],
  ["twintails", "外出 · 双马尾", "Out · Twin tails", "双马尾", "Twin tails"],
].map(([id, zh, en, shortZh, shortEn]) => ({
  id,
  url: `/shino/looks/${id}.webp`,
  full: `/shino/looks/${id}.png`,
  width: 1024,
  height: 1536,
  zh,
  en,
  short: [shortZh, shortEn],
}));

function Outfits({ looks, current, setCurrent }) {
  const en = useLocale() === "en-US";
  return (
    <span aria-label={en ? "Outfits" : "衣橱"} className="looks-tabs" role="group">
      {looks.map((item, index) => (
        <button
          aria-label={en ? item.en : item.zh}
          aria-pressed={index === current}
          key={item.id}
          onClick={() => setCurrent(index)}
          type="button"
        >
          <T en={item.short[1]} zh={item.short[0]} />
        </button>
      ))}
    </span>
  );
}

// The picture on the left; the outfit buttons sit with the traits (Outfits).
function Wardrobe({ looks, current, setCurrent }) {
  const en = useLocale() === "en-US";
  const [viewing, setViewing] = useState(false);
  const look = looks[current];
  // The viewer pages through the outfits; closing it keeps the last one.
  const pictures = looks.map((item) => ({
    id: item.id,
    image: { url: item.full, width: item.width, height: item.height },
    caption_zh: item.zh,
    caption_en: item.en,
  }));
  const move = (step) => setCurrent((index) => (index + step + looks.length) % looks.length);
  return (
    <div className="looks">
      <a
        aria-label={en ? "View full size" : "看大图"}
        className="looks-stage"
        href={look.full}
        onClick={(event) => {
          event.preventDefault();
          setViewing(true);
        }}
      >
        {looks.map((item, index) => (
          <img
            alt={index === current ? `Shino · ${item.en}` : ""}
            aria-hidden={index === current ? undefined : true}
            data-on={index === current ? "" : undefined}
            height={item.height}
            key={item.id}
            {...sized(item.url, 300)}
            width={item.width}
          />
        ))}
      </a>
      <Lightbox
        index={viewing ? current : null}
        items={pictures}
        label={["衣橱", "Outfits"]}
        onClose={() => setViewing(false)}
        onMove={move}
      />
    </div>
  );
}

const megabytes = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;

// One tab per Telegram pack (src/site/stickers.js).
function Stickers() {
  const en = useLocale() === "en-US";
  const [tab, setTab] = useState(STICKER_PACKS[0].id);
  const [open, setOpen] = useState(null);
  const pack = STICKER_PACKS.find((item) => item.id === tab) ?? STICKER_PACKS[0];
  const pictures = pack.stickers.map((sticker) => ({
    id: sticker.id,
    image: { url: sticker.url, width: 512, height: 512 },
    caption_zh: sticker.zh,
    caption_en: sticker.en,
  }));
  const move = (step) =>
    setOpen((current) => (current == null ? current : (current + step + pictures.length) % pictures.length));
  return (
    <section className="sec">
      <div className="sec-h">
        <h2>
          <T en="Stickers" zh="表情" />
        </h2>
        <span>
          <T en={`${pack.stickers.length} stickers`} zh={`${pack.stickers.length} 张`} />
        </span>
        <span className="act tabs" role="tablist">
          {STICKER_PACKS.map((item) => (
            <button
              aria-selected={item.id === pack.id}
              key={item.id}
              onClick={() => setTab(item.id)}
              role="tab"
              type="button"
            >
              <T en={item.en} zh={item.zh} />
            </button>
          ))}
        </span>
      </div>
      <div className="pack-bar">
        <a className="tg" href={pack.telegram} rel="noopener noreferrer" target="_blank">
          <Icon name="telegram" />
          <T en="Add to Telegram" zh="添加到 Telegram" />
        </a>
        <a className="zip" download href={pack.zip.url}>
          <Icon name="download" />
          <T en="Download all" zh="下载整套" />
          <small>zip {megabytes(pack.zip.bytes)}</small>
        </a>
      </div>
      <ul className="stk" key={pack.id}>
        {pack.stickers.map((sticker, index) => (
          <li key={sticker.id}>
            <a
              className="face"
              href={sticker.url}
              onClick={(event) => {
                event.preventDefault();
                setOpen(index);
              }}
              title={en ? sticker.en : sticker.zh}
            >
              <img alt={en ? sticker.en : sticker.zh} loading="lazy" {...sized(sticker.url, 128)} />
            </a>
          </li>
        ))}
      </ul>
      <Lightbox
        index={open}
        items={pictures}
        label={["表情", "Stickers"]}
        onClose={() => setOpen(null)}
        onMove={move}
      />
    </section>
  );
}

const TABS = [
  ["illustration", "立绘", "Illustrations"],
  ["reference", "设定图", "Reference"],
];

const GALLERY_FITS = {
  wide: { width: 600, gap: 10, height: 220, minWidth: 110 },
  narrow: { width: 358, gap: 10, height: 200, minWidth: 100 },
};

const imageWidth = (cssWidth) => Math.min(960, Math.ceil(cssWidth / 160) * 160);

function Picture({ item, en, share, width, onOpen }) {
  return (
    <figure style={{ flexGrow: share }}>
      <a
        href={item.image.url}
        onClick={(event) => {
          event.preventDefault();
          onOpen();
        }}
      >
        <img
          alt={captionOf(item, en)}
          height={item.image.height}
          loading="lazy"
          {...sized(item.image.url, imageWidth(width))}
          width={item.image.width}
        />
      </a>
      {item.caption_zh ? (
        <figcaption>
          <Bi en={item.caption_en} zh={item.caption_zh} />
        </figcaption>
      ) : null}
    </figure>
  );
}

function GalleryRows({ items, fitName, en, onOpen }) {
  const fit = GALLERY_FITS[fitName];
  const sizes = items.map((item) => item.image);
  return (
    <div className="gal-rows" data-fit={fitName}>
      {justify(sizes, fit).map((row) => {
        const ratios = row.map((index) => sizes[index].width / sizes[index].height);
        const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
        const height = rowHeight(ratios, fit.width, fit.gap);
        return (
          <div className="gal-row" key={items[row[0]].id}>
            {row.map((index, place) => (
              <Picture
                en={en}
                item={items[index]}
                key={items[index].id}
                onOpen={() => onOpen(index)}
                share={ratios[place] / total}
                width={height * ratios[place]}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function Gallery({ pages }) {
  const en = useLocale() === "en-US";
  // Open on the first tab that has pictures.
  const [tab, setTab] = useState(() => TABS.find(([key]) => pages[key].items.length)?.[0] ?? TABS[0][0]);
  const [open, setOpen] = useState(null);
  const items = pages[tab].items;
  const move = (step) =>
    setOpen((current) => (current == null ? current : (current + step + items.length) % items.length));
  return (
    <section className="sec">
      <div className="sec-h">
        <h2>
          <T en="Gallery" zh="图集" />
        </h2>
        <span>
          <T en={items.length === 1 ? "1 image" : `${items.length} images`} zh={`${items.length} 张`} />
        </span>
        <span className="act tabs" role="tablist">
          {TABS.map(([key, zh, en]) => (
            <button aria-selected={tab === key} key={key} onClick={() => setTab(key)} role="tab" type="button">
              <T en={en} zh={zh} />
            </button>
          ))}
        </span>
      </div>
      {items.length ? (
        <div className="gal">
          {Object.keys(GALLERY_FITS).map((fitName) => (
            <GalleryRows en={en} fitName={fitName} items={items} key={fitName} onOpen={setOpen} />
          ))}
        </div>
      ) : (
        <p className="terms">
          <T en="Nothing here yet." zh="这里还没有图。" />
        </p>
      )}
      <Lightbox index={open} items={items} label={["图集", "Gallery"]} onClose={() => setOpen(null)} onMove={move} />
    </section>
  );
}

export function Shino({ data }) {
  const en = useLocale() === "en-US";
  const [look, setLook] = useState(0);
  return (
    <>
      <section className="hero">
        <Wardrobe current={look} looks={LOOKS} setCurrent={setLook} />
        <div>
          <h1>
            Shino<small>诗浓</small>
          </h1>
          <p className="intro">
            <T
              en="A cool, lazy little white cat — quiet and not great with words at first, surprisingly warm once you know her."
              zh="一只清冷又懒懒的小白猫：表面安静、不太会表达，熟了以后其实很热乎。"
            />
          </p>
          <dl>
            {TRAITS.map(([zhKey, enKey, zh, en]) => (
              <div key={zhKey} style={{ display: "contents" }}>
                <dt>
                  <T en={enKey} zh={zhKey} />
                </dt>
                <dd>
                  <T en={en} zh={zh} />
                </dd>
              </div>
            ))}
            <dt>
              <T en="Outfits" zh="衣橱" />
            </dt>
            <dd>
              <Outfits current={look} looks={LOOKS} setCurrent={setLook} />
            </dd>
          </dl>
          <div aria-label={en ? "Palette" : "色卡"} className="sw" role="img">
            {SWATCHES.map((color) => (
              <i key={color} style={{ background: color }} title={color} />
            ))}
          </div>
        </div>
      </section>
      <Stickers />
      <Gallery pages={data} />
    </>
  );
}
