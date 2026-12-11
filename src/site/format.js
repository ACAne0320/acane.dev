export function formatDate(iso) {
  return iso.replaceAll("-", ".");
}

export function shortDate(iso) {
  return iso.slice(5).replace("-", ".");
}

export function readingMinutes(markdown = "") {
  const cjk = (markdown.match(/[㐀-鿿]/g) ?? []).length;
  const words = markdown
    .replace(/[㐀-鿿]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(cjk / 450 + words / 220));
}

// A plain-text preview of a Markdown body for cards and feeds.
export function plainText(markdown = "", limit = 140) {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_~`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > limit ? `${text.slice(0, limit).trimEnd()}…` : text;
}

// Dates on dynamic pages. The server (and the cached HTML) uses absolute
// dates in the site's time zone; after mount the browser switches to the
// viewer's zone and relative words ("今天 21:40", "昨天"), so a page cached
// yesterday never says "today".
export const SITE_TIME_ZONE = "Asia/Shanghai";

function partsOf(date, timeZone) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const out = {};
  for (const { type, value } of fmt.formatToParts(date)) out[type] = value;
  return {
    year: out.year,
    md: `${out.month}-${out.day}`,
    day: `${out.year}-${out.month}-${out.day}`,
    hm: `${out.hour}:${out.minute}`,
  };
}

// Timeline label as parts: ["today", "21:40"], ["yesterday"], ["12-08"] or
// ["2025", "12-24"]. `relative: false` never uses today / yesterday.
export function timelineParts(iso, { now = new Date(), timeZone = SITE_TIME_ZONE, relative = true } = {}) {
  const at = partsOf(new Date(iso), timeZone);
  const today = partsOf(now, timeZone);
  if (relative) {
    if (at.day === today.day) return ["today", at.hm];
    if (at.day === partsOf(new Date(now.getTime() - 86_400_000), timeZone).day) return ["yesterday"];
  }
  return at.year === today.year ? [at.md] : [at.year, at.md];
}

export function fullDate(iso, timeZone = SITE_TIME_ZONE) {
  const at = partsOf(new Date(iso), timeZone);
  return `${at.day} ${at.hm}`;
}

export function dayOf(iso, timeZone = SITE_TIME_ZONE) {
  return partsOf(new Date(iso), timeZone).day;
}

// "2 小时前" / "2h ago" for the status line.
export function ago(iso, now = new Date()) {
  const minutes = Math.max(0, Math.floor((now - new Date(iso)) / 60_000));
  if (minutes < 1) return { zh: "刚刚", en: "just now" };
  if (minutes < 60) return { zh: `${minutes} 分钟前`, en: `${minutes}m ago` };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { zh: `${hours} 小时前`, en: `${hours}h ago` };
  const days = Math.floor(hours / 24);
  return { zh: `${days} 天前`, en: `${days}d ago` };
}

export const episodeTag = (episode) => (episode == null ? null : { zh: `第 ${episode} 集`, en: `E${episode}` });

const ZH_DIGITS = "零一二三四五六七八九";

function zhNumber(n) {
  if (n < 10) return ZH_DIGITS[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${tens > 1 ? ZH_DIGITS[tens] : ""}十${ones ? ZH_DIGITS[ones] : ""}`;
}

function seasonName(season) {
  if (season == null) return null;
  if (season === 0) return { zh: "特别篇", en: "Specials" };
  return { zh: `第${zhNumber(season)}季`, en: `Season ${season}` };
}

export function watchTitle({ title_zh, title_en, season }) {
  const name = seasonName(season);
  if (!name) return { zh: title_zh, en: title_en };
  return { zh: `${title_zh} ${name.zh}`, en: title_en ? `${title_en} ${name.en}` : null };
}

const WATCH_LABELS = {
  watching: { zh: "在看", en: "Watching" },
  finished: { zh: "看完了", en: "Finished" },
};

export const watchLabel = (status) => WATCH_LABELS[status] ?? WATCH_LABELS.watching;

export function watchCardTag({ status, episode, comment_zh }) {
  const thoughtWhileWatching = status !== "finished" && Boolean(comment_zh);
  return thoughtWhileWatching ? episodeTag(episode) : null;
}
