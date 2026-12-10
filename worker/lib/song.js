// Song title and artist for a YouTube video, for display and for finding
// lyrics. The owner can set them on the listen entry; otherwise they are
// guessed from the video title and channel, which come in a few shapes:
//   "ヨルシカ - 春泥棒（OFFICIAL VIDEO）"   artist - track (noise)
//   "約束 / リリィさよなら。" by リリィさよなら。  track / artist
//   "春泥棒" by "ヨルシカ - Topic"           YouTube Music art track

// Brackets whose content is about the video, not the song.
const NOISE =
  /official|music\s*video|lyric|audio|visuali[sz]er|\bmv\b|\bpv\b|\bhd\b|\b4k\b|full\s*ver|live|remaster|歌词|歌詞|公式|字幕|中字|翻译/i;
const BRACKETS = [
  ["(", ")"],
  ["（", "）"],
  ["[", "]"],
  ["【", "】"],
  ["「", "」"],
  ["『", "』"],
];

function stripNoise(text) {
  let out = text;
  for (const [open, close] of BRACKETS) {
    const pattern = new RegExp(`\\s*${escape(open)}([^${escape(open)}${escape(close)}]*)${escape(close)}\\s*`, "g");
    out = out.replace(pattern, (whole, inner) => (open === "【" || NOISE.test(inner) ? " " : whole));
  }
  return out
    .replace(/\s+(?:official\s+)?(?:music\s+video|mv|pv|lyric\s+video|audio)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function escape(char) {
  return char.replace(/[[\]()\\^$.*+?{}|-]/g, "\\$&");
}

export function cleanChannel(channel) {
  return (channel ?? "")
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/VEVO$/i, "")
    .replace(/\s*(?:official(?:\s+(?:channel|youtube\s+channel))?|公式(?:チャンネル)?|channel)$/i, "")
    .trim();
}

const same = (a, b) => a && b && a.toLowerCase().replace(/\s+/g, "") === b.toLowerCase().replace(/\s+/g, "");

export function guessSong(title, channel) {
  const artistFromChannel = cleanChannel(channel);
  if (!title) return { track: null, artist: artistFromChannel || null };
  const clean = stripNoise(title);

  const dash = clean.split(/\s+[-–—]\s+/);
  if (dash.length === 2) {
    const [left, right] = dash.map((part) => part.trim());
    if (same(right, artistFromChannel)) return { track: left, artist: right };
    return { track: right, artist: left };
  }

  const slash = clean.split(/\s*[/／]\s*/);
  if (slash.length === 2) {
    const [left, right] = slash.map((part) => part.trim());
    if (same(left, artistFromChannel)) return { track: right, artist: left };
    return { track: left, artist: right };
  }

  return { track: clean, artist: artistFromChannel || null };
}

// The listen entry's song: what the owner set, else the guess.
export function songOf(payload) {
  const guess = guessSong(payload.title, payload.channel);
  return { track: payload.track || guess.track, artist: payload.artist || guess.artist };
}

const CREDIT = /^(?:作词|作詞|作曲|编曲|編曲)\s*[:：]/;

// "[01:02.50] line" → [{ time: 62.5, text: "line" }], sorted.
export function parseLrc(source) {
  const lines = [];
  for (const raw of (source ?? "").split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,2}):(\d{1,2}(?:\.\d{1,3})?)\]/g)];
    if (!stamps.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, "").trim();
    if (CREDIT.test(text)) continue;
    for (const [, min, sec] of stamps) lines.push({ time: Number(min) * 60 + Number(sec), text });
  }
  return lines.sort((a, b) => a.time - b.time);
}

// Picks the best LRCLIB record: synced lyrics of about the same length
// first. A record of another length (an MV with an intro, say) still gives
// its words, but its timings would not match, so `timed` is false.
export function pickRecord(records, duration) {
  const usable = records.filter((record) => record.syncedLyrics || record.plainLyrics);
  const gap = (record) => (duration ? Math.abs((record.duration ?? 0) - duration) : 0);
  const rank = (a, b) => Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics)) || gap(a) - gap(b);
  const close = usable.filter((record) => gap(record) <= 3).sort(rank);
  if (close.length) return { record: close[0], timed: Boolean(close[0].syncedLyrics) };
  const any = [...usable].sort(rank)[0];
  return any ? { record: any, timed: false } : null;
}

export function lyricsFromLrc(source) {
  const lines = parseLrc(source);
  if (!lines.length) return { timed: false, lines: null, plain: source };
  return { timed: true, lines, plain: lines.map((line) => line.text).join("\n") };
}

export function pickNeteaseSong(songs, { track, artist }, duration) {
  const byArtist = (song) => (song.ar ?? []).some((who) => same(who.name, artist));
  const gap = (song) => Math.abs((song.dt ?? 0) / 1000 - duration);
  const fits = songs
    .filter((song) => same(song.name, track))
    .filter((song) => (duration ? gap(song) <= 3 : byArtist(song)));
  const rank = (a, b) => Number(byArtist(b)) - Number(byArtist(a)) || (duration ? gap(a) - gap(b) : 0);
  return fits.sort(rank)[0] ?? null;
}
