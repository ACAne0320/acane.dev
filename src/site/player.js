// One YouTube player for the whole site (spec §2.2). It lives outside the
// routed page, so navigating never stops the music, and every play button
// for the same video shares its state. The IFrame API loads on the first
// click; if it cannot load (YouTube is blocked in some regions) the buttons
// fall back to opening the video on YouTube.
//
// The embed runs without YouTube's own controls; the site's mini player
// (components/Player.jsx) drives it through the IFrame API: play, seek,
// volume, a playlist of every song on the site, and lyrics. YouTube's
// policies require the embed to stay visible while it plays, so folding
// the mini player away pauses it.
import { useSyncExternalStore } from "react";

const API_URL = "https://www.youtube.com/iframe_api";
const LOAD_TIMEOUT = 8_000;
const PREFS_KEY = "acane.player";
const MODES = ["loop", "shuffle", "one"];

function readPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY));
    return {
      volume: Number.isFinite(saved?.volume) ? Math.min(100, Math.max(0, saved.volume)) : 80,
      muted: Boolean(saved?.muted),
      mode: MODES.includes(saved?.mode) ? saved.mode : "loop",
    };
  } catch {
    return { volume: 80, muted: false, mode: "loop" };
  }
}

function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ volume: state.volume, muted: state.muted, mode: state.mode }));
  } catch {
    // Remembering the volume is a convenience.
  }
}

let state = {
  // idle | loading | playing | paused | ended | blocked | error
  status: "idle",
  video: null, // see videoOf()
  time: 0,
  duration: 0,
  queue: [], // every song on the site, newest first
  volume: 80,
  muted: false,
  mode: "loop", // loop (the playlist) | shuffle | one
  folded: false,
  lyrics: { id: null, state: "idle", data: null }, // state: idle | loading | ready | none
};

const listeners = new Set();
function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function usePlayer() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}

// A listen entry from the API as the player sees it.
export function videoOf(listen) {
  return {
    id: listen.video_id,
    entryId: listen.id,
    title: listen.track || listen.title || "YouTube",
    artist: listen.artist || listen.channel || "",
    url: listen.url,
    cover: listen.cover_url,
  };
}

let apiPromise = null;
function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), LOAD_TIMEOUT);
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      clearTimeout(timer);
      resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = API_URL;
    script.async = true;
    script.onerror = () => {
      clearTimeout(timer);
      apiPromise = null;
      reject(new Error("blocked"));
    };
    document.head.append(script);
  });
  return apiPromise;
}

let player = null;
let mount = null; // the element the MiniPlayer provides
let ticker = 0;

export function setMount(element) {
  mount = element;
}

function tick() {
  clearInterval(ticker);
  ticker = setInterval(() => {
    if (!player?.getCurrentTime) return;
    set({ time: player.getCurrentTime() || 0, duration: player.getDuration() || state.duration });
  }, 250);
}

function applyVolume() {
  if (!player?.setVolume) return;
  player.setVolume(state.volume);
  if (state.muted) player.mute();
  else player.unMute();
}

function onStateChange({ data }) {
  const YT = window.YT;
  if (data === YT.PlayerState.PLAYING) {
    set({ status: "playing", duration: player.getDuration() || 0 });
    tick();
    loadLyrics();
  } else if (data === YT.PlayerState.PAUSED) {
    clearInterval(ticker);
    set({ status: "paused" });
  } else if (data === YT.PlayerState.ENDED) {
    clearInterval(ticker);
    set({ status: "ended", time: state.duration });
    if (!state.folded) advance();
  }
}

async function start(video) {
  set({ status: "loading", video, time: 0, duration: 0, code: undefined, folded: false });
  loadQueue();
  let YT;
  try {
    YT = await loadApi();
  } catch {
    set({ status: "blocked" }); // the mini player offers the YouTube link
    return;
  }
  if (state.video?.id !== video.id) return; // another video was picked meanwhile
  if (player) {
    player.loadVideoById(video.id);
    return;
  }
  const target = document.createElement("div");
  mount.replaceChildren(target);
  player = new YT.Player(target, {
    host: "https://www.youtube-nocookie.com",
    width: "100%",
    height: "100%",
    videoId: video.id,
    // No YouTube chrome on the embed: the mini player has the controls.
    playerVars: {
      autoplay: 1,
      controls: 0,
      disablekb: 1,
      fs: 0,
      iv_load_policy: 3,
      playsinline: 1,
      rel: 0,
      origin: location.origin,
    },
    events: {
      onReady: (event) => {
        applyVolume();
        event.target.playVideo();
      },
      onStateChange,
      onError: (event) => set({ status: "error", code: event.data }),
    },
  });
}

// Returns true when the click was handled in place; false means "follow the
// link" (no JavaScript player available).
export function toggle(video) {
  if (state.status === "blocked" || !mount) return false;
  if (state.video?.id === video.id && player) {
    if (state.status === "playing") player.pauseVideo();
    else resume();
    return true;
  }
  start(video);
  return true;
}

// ---------- playlist ----------

let queuePromise = null;
export function loadQueue() {
  queuePromise ??= (async () => {
    const songs = [];
    let cursor = null;
    for (let page = 0; page < 6; page += 1) {
      const query = new URLSearchParams({ limit: "50", ...(cursor ? { before: cursor } : {}) });
      const response = await fetch(`/api/v1/listen?${query}`, { headers: { Accept: "application/json" } });
      if (!response.ok) break;
      const body = await response.json();
      songs.push(...body.items.map(videoOf));
      cursor = body.next_cursor;
      if (!cursor) break;
    }
    set({ queue: songs });
    return songs;
  })().catch(() => {
    queuePromise = null;
    return [];
  });
  return queuePromise;
}

function queueWithCurrent() {
  const { queue, video } = state;
  if (!video || queue.some((item) => item.id === video.id)) return queue;
  return [video, ...queue];
}

function step(direction) {
  const list = queueWithCurrent();
  if (!list.length) return null;
  const index = list.findIndex((item) => item.id === state.video?.id);
  if (state.mode === "shuffle" && list.length > 1) {
    let pick = index;
    while (pick === index) pick = Math.floor(Math.random() * list.length);
    return list[pick];
  }
  return list[(index + direction + list.length) % list.length];
}

// The song after this one ends: the same one again in "one" mode.
function advance() {
  if (state.mode === "one") {
    player?.seekTo(0, true);
    player?.playVideo();
    return;
  }
  const following = step(1);
  if (following) start(following);
}

export async function next() {
  await loadQueue();
  const following = step(1);
  if (following) start(following);
  return following;
}

export async function previous() {
  if (state.time > 3) return seek(0);
  await loadQueue();
  const before = step(-1);
  if (before) start(before);
}

export function play(video) {
  start(video);
}

// ---------- controls ----------

export const getPlayer = () => state;

export function pause() {
  if (state.status === "playing") player?.pauseVideo();
}

export function resume() {
  if (!player || !["paused", "ended"].includes(state.status)) return;
  if (state.folded) set({ folded: false }); // it only plays where it can be seen
  player.playVideo();
}

export function seek(seconds) {
  if (!player?.seekTo) return;
  const to = Math.max(0, Math.min(seconds, state.duration || seconds));
  player.seekTo(to, true);
  set({ time: to });
}

export function setVolume(volume) {
  set({ volume: Math.round(Math.min(100, Math.max(0, volume))), muted: volume <= 0 });
  applyVolume();
  savePrefs();
}

export function toggleMute() {
  set({ muted: !state.muted, volume: state.muted && state.volume === 0 ? 50 : state.volume });
  applyVolume();
  savePrefs();
}

export function cycleMode() {
  set({ mode: MODES[(MODES.indexOf(state.mode) + 1) % MODES.length] });
  savePrefs();
}

// Folding the player hides the embed, so it pauses first.
export function setFolded(folded) {
  if (folded) pause();
  set({ folded });
}

export function close() {
  clearInterval(ticker);
  player?.stopVideo?.();
  set({ status: "idle", video: null, time: 0, duration: 0, folded: false });
}

// ---------- lyrics ----------

async function loadLyrics() {
  const video = state.video;
  if (!video?.entryId || state.lyrics.id === video.id) return;
  set({ lyrics: { id: video.id, state: "loading", data: null } });
  let data = null;
  try {
    const duration = Math.round(player?.getDuration?.() || 0);
    const response = await fetch(
      `/api/v1/listen/${encodeURIComponent(video.entryId)}/lyrics${duration ? `?duration=${duration}` : ""}`,
      { headers: { Accept: "application/json" } },
    );
    if (response.ok) data = (await response.json()).lyrics;
  } catch {
    // No lyrics is fine.
  }
  if (state.video?.id !== video.id) return;
  set({ lyrics: { id: video.id, state: data ? "ready" : "none", data } });
}

// Index of the line being sung at `time`, or -1 before the first one.
export function lineAt(lines, time) {
  let low = 0;
  let high = lines.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= time + 0.2) {
      found = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  return found;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}
