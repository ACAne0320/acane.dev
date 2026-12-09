import { useCallback, useEffect, useRef, useState } from "react";
import { T } from "../i18n.jsx";
import {
  close,
  cycleMode,
  formatTime,
  lineAt,
  loadQueue,
  next,
  play,
  previous,
  seek,
  setFolded,
  setMount,
  setVolume,
  toggle,
  toggleMute,
  usePlayer,
  videoOf,
} from "../player.js";
import { titleIfClipped } from "../clipped.js";
import { useShowLoader } from "../loading.js";
import { useLocale } from "../prefs.js";
import { Icon } from "./Icon.jsx";

// Where the last play click came from: the mini player grows out of it.
let launchedFrom = null;

// A play button that is also a plain link to the video, so it works with no
// JavaScript and wherever the embedded player cannot load.
export function PlayButton({ listen, className = "play" }) {
  const player = usePlayer();
  const en = useLocale() === "en-US";
  const current = player.video?.id === listen.video_id;
  const playing = current && (player.status === "playing" || player.status === "loading");
  return (
    <a
      aria-label={playing ? (en ? "Pause" : "暂停") : en ? "Play" : "播放"}
      className={playing ? `${className} pause` : className}
      href={listen.url}
      onClick={(event) => {
        launchedFrom = event.currentTarget.getBoundingClientRect();
        if (toggle(videoOf(listen))) event.preventDefault();
      }}
      rel="noopener noreferrer"
      target="_blank"
    >
      <Icon name="play" trigger="parent" />
      <Icon name="pause" trigger="parent" />
    </a>
  );
}

// A ring around the play button while this video is the current one: it
// draws itself once round as the song starts, then fills with the play
// position; "1:42 / 4:58" once the length is known.
export function Progress({ listen }) {
  const player = usePlayer();
  if (player.video?.id !== listen.video_id) return null;
  const done = player.duration ? Math.min(100, (player.time / player.duration) * 100) : 0;
  return (
    <>
      {player.duration ? (
        <span className="t">
          {formatTime(player.time)} / {formatTime(player.duration)}
        </span>
      ) : null}
      <svg aria-hidden="true" className="ring" viewBox="0 0 28 28">
        <circle className="track" cx="14" cy="14" pathLength="100" r="13" />
        <circle className="done" cx="14" cy="14" pathLength="100" r="13" style={{ strokeDashoffset: 100 - done }} />
      </svg>
    </>
  );
}

// ---------- position: drag the picture or the title row; remembered; not on phones ----------

const POS_KEY = "acane.player.pos";
const MARGIN = 8;
const phone = () => window.matchMedia("(max-width: 560px)").matches;

function clampPos(pos, element) {
  if (!pos || !element) return pos;
  const { width, height } = element.getBoundingClientRect();
  return {
    x: Math.min(Math.max(pos.x, MARGIN), window.innerWidth - width - MARGIN),
    y: Math.min(Math.max(pos.y, MARGIN), window.innerHeight - height - MARGIN),
  };
}

function useDrag(ref) {
  const [pos, setPos] = useState(null); // null: the corner set in CSS
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(POS_KEY));
      if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) setPos(saved);
    } catch {
      // Start in the corner.
    }
    const onResize = () => setPos((current) => clampPos(current, ref.current));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [ref]);

  const start = useCallback(
    (event) => {
      if (event.button !== 0 || phone() || event.target.closest("button, a, input")) return;
      event.preventDefault();
      const element = ref.current;
      const box = element.getBoundingClientRect();
      const dx = event.clientX - box.left;
      const dy = event.clientY - box.top;
      const handle = event.currentTarget;
      handle.setPointerCapture(event.pointerId);
      element.dataset.dragging = "";
      let last = { x: box.left, y: box.top };
      const move = (e) => {
        last = clampPos({ x: e.clientX - dx, y: e.clientY - dy }, element);
        element.style.left = `${last.x}px`;
        element.style.top = `${last.y}px`;
        element.style.right = "auto";
        element.style.bottom = "auto";
      };
      const end = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", end);
        handle.removeEventListener("pointercancel", end);
        delete element.dataset.dragging;
        setPos(last);
        try {
          localStorage.setItem(POS_KEY, JSON.stringify(last));
        } catch {
          // Remembering the place is a convenience.
        }
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
    },
    [ref],
  );

  const style = pos ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" } : undefined;
  return { style, start };
}

// ---------- parts ----------

function Seek({ player }) {
  const [scrub, setScrub] = useState(null);
  const duration = player.duration || 0;
  const value = scrub ?? player.time;
  const commit = () => {
    if (scrub != null) seek(scrub);
    setScrub(null);
  };
  return (
    <div className="mp-seek">
      <span>{formatTime(value)}</span>
      <input
        aria-label="Seek"
        disabled={!duration}
        max={duration || 1}
        min="0"
        onBlur={commit}
        onChange={(event) => setScrub(Number(event.target.value))}
        onKeyUp={commit}
        onPointerUp={commit}
        step="0.5"
        style={{ "--p": `${duration ? Math.min(100, (value / duration) * 100) : 0}%` }}
        type="range"
        value={value}
      />
      <span>{formatTime(duration)}</span>
    </div>
  );
}

const MODE_LABEL = {
  loop: ["列表循环", "Repeat all"],
  shuffle: ["随机播放", "Shuffle"],
  one: ["单曲循环", "Repeat one"],
};
const MODE_ICON = { loop: "repeat", shuffle: "shuffle", one: "repeat-one" };

function Lyrics({ player }) {
  const { lyrics, video } = player;
  const mine = lyrics.id === video?.id;
  const waiting = !mine || lyrics.state === "loading" || lyrics.state === "idle";
  const showWaiting = useShowLoader(waiting);
  if (waiting || showWaiting) {
    return <p className="mp-lyrics-msg">{showWaiting && <T en="Finding lyrics…" zh="正在找歌词…" />}</p>;
  }
  if (lyrics.state === "none") {
    return (
      <p className="mp-lyrics-msg">
        <T en="No lyrics for this one." zh="这首暂时没有歌词。" />
      </p>
    );
  }
  const { data } = lyrics;
  if (!data.timed) {
    return <div className="mp-lyrics-plain">{data.plain}</div>;
  }
  return <TimedLyrics lines={data.lines} time={player.time} />;
}

// How long the view stays where the listener scrolled it before it goes
// back to following the song.
const HOLD_MS = 4000;

// Timed lyrics: a scrolling list that keeps the sung line about 40% down,
// unless the listener has just scrolled it themselves. Every line is a
// button that jumps the song to it.
function TimedLyrics({ lines, time }) {
  const index = lineAt(lines, time);
  const box = useRef(null);
  const [following, setFollowing] = useState(true);
  const timer = useRef(0);

  const hold = useCallback(() => {
    setFollowing(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFollowing(true), HOLD_MS);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    const element = box.current;
    const line = element?.querySelectorAll("li")[index];
    if (!following || !line) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollTo({
      top: line.offsetTop + line.offsetHeight / 2 - element.clientHeight * 0.4,
      behavior: reduced ? "auto" : "smooth",
    });
  }, [index, following]);

  const jump = (seconds) => {
    clearTimeout(timer.current);
    setFollowing(true);
    seek(seconds);
  };

  return (
    <div className="mp-lyrics" onKeyDown={hold} onTouchMove={hold} onWheel={hold} ref={box}>
      <ol>
        {lines.map((line, i) => (
          <li data-on={i === index ? "" : undefined} key={`${line.time}-${i}`}>
            <button onClick={() => jump(line.time)} type="button">
              <span>{line.text || "♪"}</span>
              <time>{formatTime(line.time)}</time>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Playlist({ player }) {
  const list = useRef(null);
  useEffect(() => {
    list.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [player.video?.id]);
  if (!player.queue.length) {
    return (
      <p className="mp-lyrics-msg">
        <T en="Loading the playlist…" zh="正在载入歌单…" />
      </p>
    );
  }
  return (
    <ol className="mp-list" ref={list}>
      {player.queue.map((song) => {
        const current = song.id === player.video?.id;
        return (
          <li key={song.id}>
            <button aria-current={current ? "true" : undefined} onClick={() => play(song)} type="button">
              <img alt="" height="28" loading="lazy" src={song.cover} width="28" />
              <span>
                <b onPointerEnter={titleIfClipped}>{song.title}</b>
                {song.artist && <small onPointerEnter={titleIfClipped}>{song.artist}</small>}
              </span>
              {current && player.status === "playing" && <i aria-hidden="true" className="eq" />}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

// Opening: the player grows out of the play button that started it (the
// transform origin sits on that button, wherever the player is), instead
// of rising from its corner.
function useGrowFrom(ref, open) {
  const wasOpen = useRef(open);
  useEffect(() => {
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    const from = launchedFrom;
    launchedFrom = null;
    const element = ref.current;
    if (!opening || !from || !element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const x = from.left + from.width / 2 - element.offsetLeft;
    const y = from.top + from.height / 2 - element.offsetTop;
    element.animate(
      [
        { transform: "scale(0.86)", transformOrigin: `${x}px ${y}px` },
        { transform: "none", transformOrigin: `${x}px ${y}px` },
      ],
      { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 190, easing: "linear" });
  }, [open, ref]);
}

// ---------- the mini player ----------

// YouTube requires the embed to stay visible (at least 200×200) while it
// plays, so it shows above the controls; folding the player pauses it.
export function MiniPlayer() {
  const player = usePlayer();
  const en = useLocale() === "en-US";
  const say = (zh, english) => (en ? english : zh);
  const frame = useRef(null);
  const box = useRef(null);
  const [listOpen, setListOpen] = useState(false);
  const drag = useDrag(box);
  useEffect(() => setMount(frame.current), []);
  useEffect(() => {
    if (!listOpen) return undefined;
    loadQueue();
    const onKey = (event) => event.key === "Escape" && setListOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [listOpen]);

  const open = player.status !== "idle";
  useGrowFrom(box, open);
  const playing = player.status === "playing" || player.status === "loading";
  const broken = player.status === "blocked" || player.status === "error";
  const muted = player.muted || player.volume === 0;
  const video = player.video;

  return (
    <aside
      aria-label={say("播放器", "Player")}
      className={open ? "mp" : "mp hidden"}
      data-folded={player.folded ? "" : undefined}
      ref={box}
      style={drag.style}
    >
      <div className={broken ? "mp-frame hidden" : "mp-frame"} onPointerDown={drag.start} ref={frame} />
      {player.status === "blocked" && (
        <p className="mp-msg">
          <T en="YouTube can't load here." zh="这里打不开 YouTube。" />{" "}
          <a href={video?.url} rel="noopener noreferrer" target="_blank">
            <T en="Listen on YouTube ↗" zh="去 YouTube 听 ↗" />
          </a>
        </p>
      )}
      {player.status === "error" && (
        <p className="mp-msg">
          <T en="This one can't play here." zh="这首不能在站内播放。" />{" "}
          <a href={video?.url} rel="noopener noreferrer" target="_blank">
            <T en="Open on YouTube ↗" zh="去 YouTube 听 ↗" />
          </a>
        </p>
      )}

      <div className="mp-head" onPointerDown={drag.start}>
        {player.folded && video?.cover && <img alt="" className="mp-cover" height="30" src={video.cover} width="30" />}
        <span className="mp-title">
          <b onPointerEnter={titleIfClipped}>{video?.title}</b>
          {video?.artist && <small onPointerEnter={titleIfClipped}>{video.artist}</small>}
        </span>
        <button
          aria-label={player.folded ? say("展开", "Expand") : say("收起（会暂停）", "Fold (pauses)")}
          onClick={() => setFolded(!player.folded)}
          title={player.folded ? say("展开", "Expand") : say("收起（会暂停）", "Fold (pauses)")}
          type="button"
        >
          <Icon name={player.folded ? "chevron-up" : "chevron-down"} />
        </button>
        <button aria-label={say("关闭", "Close")} onClick={close} title={say("关闭", "Close")} type="button">
          <Icon name="close" />
        </button>
      </div>

      {!player.folded && (
        <div className="mp-body">
          <Seek player={player} />
          <div className="mp-ctl">
            <button
              aria-label={say(MODE_LABEL[player.mode][0], MODE_LABEL[player.mode][1])}
              className="mode"
              data-on={player.mode !== "loop" ? "" : undefined}
              onClick={cycleMode}
              title={say(MODE_LABEL[player.mode][0], MODE_LABEL[player.mode][1])}
              type="button"
            >
              <Icon name={MODE_ICON[player.mode]} />
            </button>
            <button aria-label={say("上一首", "Previous")} onClick={previous} type="button">
              <Icon name="skip-prev" />
            </button>
            <button
              aria-label={playing ? say("暂停", "Pause") : say("播放", "Play")}
              className="main"
              onClick={() => video && toggle(video)}
              type="button"
            >
              <Icon name={playing ? "pause" : "play"} />
            </button>
            <button aria-label={say("下一首", "Next")} onClick={next} type="button">
              <Icon name="skip-next" />
            </button>
            <span className="mp-vol">
              <button
                aria-label={muted ? say("取消静音", "Unmute") : say("静音", "Mute")}
                onClick={toggleMute}
                type="button"
              >
                <Icon name={muted ? "volume-off" : "volume"} />
              </button>
              <input
                aria-label={say("音量", "Volume")}
                max="100"
                min="0"
                onChange={(event) => setVolume(Number(event.target.value))}
                style={{ "--p": `${muted ? 0 : player.volume}%` }}
                type="range"
                value={muted ? 0 : player.volume}
              />
              <button
                aria-expanded={listOpen}
                aria-label={say("歌单", "Playlist")}
                className="list"
                onClick={() => setListOpen(!listOpen)}
                title={say("歌单", "Playlist")}
                type="button"
              >
                <Icon name="playlist" />
              </button>
            </span>
          </div>
          <div className="mp-panel">
            <Lyrics player={player} />
          </div>
          {/* The playlist slides up over the controls and lyrics, never over
              the YouTube embed. */}
          <div className="mp-sheet" data-open={listOpen ? "" : undefined} inert={!listOpen}>
            <div className="mp-sheet-h">
              <b>
                <T en="Playlist" zh="歌单" />
              </b>
              {player.queue.length > 0 && (
                <small>
                  <T en={`${player.queue.length} songs`} zh={`${player.queue.length} 首`} />
                </small>
              )}
              <button aria-label={say("收起歌单", "Hide playlist")} onClick={() => setListOpen(false)} type="button">
                <Icon name="chevron-down" />
              </button>
            </div>
            <Playlist player={player} />
          </div>
        </div>
      )}
    </aside>
  );
}
