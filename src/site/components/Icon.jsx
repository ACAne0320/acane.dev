// UI icons come from Kubai Icons (MIT, https://icons.kubai.design/): line icons that move
// when their button is hovered or focused. Brand marks stay ours (Simple Icons).
import ArrowLeft from "kubai-icons-react/line/icons/arrow-left";
import ArrowRight from "kubai-icons-react/line/icons/arrow-right";
import ChevronDown from "kubai-icons-react/line/icons/chevron-down";
import ChevronLeft from "kubai-icons-react/line/icons/chevron-left";
import ChevronRight from "kubai-icons-react/line/icons/chevron-right";
import ChevronUp from "kubai-icons-react/line/icons/chevron-up";
import Clapperboard from "kubai-icons-react/line/icons/clapperboard";
import Download from "kubai-icons-react/line/icons/download";
import Gamepad from "kubai-icons-react/line/icons/gamepad";
import ExternalLink from "kubai-icons-react/line/icons/external-link";
import Mail from "kubai-icons-react/line/icons/mail";
import Moon from "kubai-icons-react/line/icons/moon";
import Pause from "kubai-icons-react/line/icons/pause";
import Play from "kubai-icons-react/line/icons/play";
import Playlist from "kubai-icons-react/line/icons/playlist";
import Repeat from "kubai-icons-react/line/icons/repeat";
import RepeatOne from "kubai-icons-react/line/icons/repeat-1";
import Shuffle from "kubai-icons-react/line/icons/shuffle";
import SkipBack from "kubai-icons-react/line/icons/skip-back";
import SkipForward from "kubai-icons-react/line/icons/skip-forward";
import Sun from "kubai-icons-react/line/icons/sun";
import Terminal from "kubai-icons-react/line/icons/terminal";
import Volume from "kubai-icons-react/line/icons/volume";
import VolumeX from "kubai-icons-react/line/icons/volume-x";
import X from "kubai-icons-react/line/icons/x";

const LINE = {
  arrow: ArrowRight,
  back: ArrowLeft,
  "chevron-down": ChevronDown,
  "chevron-up": ChevronUp,
  clapperboard: Clapperboard,
  close: X,
  download: Download,
  external: ExternalLink,
  gamepad: Gamepad,
  mail: Mail,
  moon: Moon,
  next: ChevronRight,
  playlist: Playlist,
  prev: ChevronLeft,
  repeat: Repeat,
  "repeat-one": RepeatOne,
  shuffle: Shuffle,
  sun: Sun,
  terminal: Terminal,
  volume: Volume,
  "volume-off": VolumeX,
};

// Player transport: same icons, drawn solid.
const FILLED = {
  pause: Pause,
  play: Play,
  "skip-next": SkipForward,
  "skip-prev": SkipBack,
};

const MOVING_CHEVRONS = new Set(["chevron-down", "chevron-up", "next", "prev"]);

const BRAND = {
  github:
    "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
  x: "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z",
  bilibili:
    "M17.813 4.653h.854c1.51.054 2.769.578 3.773 1.574 1.004.995 1.524 2.249 1.56 3.76v7.36c-.036 1.51-.556 2.769-1.56 3.773s-2.262 1.524-3.773 1.56H5.333c-1.51-.036-2.769-.556-3.773-1.56S.036 18.858 0 17.347v-7.36c.036-1.511.556-2.765 1.56-3.76 1.004-.996 2.262-1.52 3.773-1.574h.774l-1.174-1.12a1.234 1.234 0 0 1-.373-.906c0-.356.124-.658.373-.907l.027-.027c.267-.249.573-.373.92-.373.347 0 .653.124.92.373L9.653 4.44c.071.071.134.142.187.213h4.267a.836.836 0 0 1 .16-.213l2.853-2.747c.267-.249.573-.373.92-.373.347 0 .662.151.929.4.267.249.391.551.391.907 0 .355-.124.657-.373.906zM5.333 7.24c-.746.018-1.373.276-1.88.773-.506.498-.769 1.13-.786 1.894v7.52c.017.764.28 1.395.786 1.893.507.498 1.134.756 1.88.773h13.334c.746-.017 1.373-.275 1.88-.773.506-.498.769-1.129.786-1.893v-7.52c-.017-.765-.28-1.396-.786-1.894-.507-.497-1.134-.755-1.88-.773zM8 11.107c.373 0 .684.124.933.373.25.249.383.569.4.96v1.173c-.017.391-.15.711-.4.96-.249.25-.56.374-.933.374s-.684-.125-.933-.374c-.25-.249-.383-.569-.4-.96V12.44c0-.373.129-.689.386-.947.258-.257.574-.386.947-.386zm8 0c.373 0 .684.124.933.373.25.249.383.569.4.96v1.173c-.017.391-.15.711-.4.96-.249.25-.56.374-.933.374s-.684-.125-.933-.374c-.25-.249-.383-.569-.4-.96V12.44c.017-.391.15-.711.4-.96.249-.249.56-.373.933-.373Z",
  steam:
    "M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z",
  rss: "M19.199 24C19.199 13.467 10.533 4.8 0 4.8V0c13.165 0 24 10.835 24 24h-4.801zM3.291 17.415c1.814 0 3.293 1.479 3.293 3.295 0 1.813-1.485 3.29-3.301 3.29C1.47 24 0 22.526 0 20.71s1.475-3.294 3.291-3.295zM15.909 24h-4.665c0-6.169-5.075-11.245-11.244-11.245V8.09c8.727 0 15.909 7.184 15.909 15.91z",
  telegram:
    "M21.4 4.2 2.9 11.3c-1.3.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.4.8.8.8s.6-.2.9-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.4-1.5ZM9.6 14.1l8.9-5.6c.4-.3.8-.1.5.2l-7.6 6.9-.3 3.2-1.5-4.7Z",
};

export function Icon({ name, className = "icon", trigger }) {
  if (BRAND[name]) {
    return (
      <svg aria-hidden="true" className={className} fill="currentColor" viewBox="0 0 24 24">
        <path d={BRAND[name]} />
      </svg>
    );
  }
  const Line = LINE[name] || FILLED[name];
  return (
    <Line
      className={className}
      trigger={trigger ?? (MOVING_CHEVRONS.has(name) ? "parent" : "auto")}
      variant={FILLED[name] ? "fill" : undefined}
    />
  );
}
