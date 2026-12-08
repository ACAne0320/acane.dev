// The ~ console (spec §5): a floating window over whatever page is open
// (drag, resize, double-click to fill the page), keeps its output while you
// move between pages, and lets the owner post once logged in. Loaded on
// first open; see ConsoleHost in App.jsx.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { T } from "../i18n.jsx";
import { Markdown } from "../Markdown.jsx";
import { useLocale } from "../prefs.js";
import { canonical, commandNames, COMMANDS, completionPool, line, s, t } from "./commands.js";
import { commonPrefix, completeInput, getCompletions, restOf, suggest, tokenize } from "./shell.js";
import { closeConsole } from "./state.js";
import { useWindow } from "./useWindow.js";
import "./console.css";

const HISTORY_KEY = "acane.console.history";

function readHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.slice(-100) : [];
  } catch {
    return [];
  }
}

async function api(method, path, body) {
  const init = {
    method,
    headers: { Accept: "application/json", "X-Acane-Console": "1" },
  };
  if (body !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  try {
    const response = await fetch(`/api/v1${path}`, init);
    return {
      status: response.status,
      body: await response.json().catch(() => null),
    };
  } catch {
    return { status: 0, body: null };
  }
}

const BOOT = [
  line(
    s(
      t("acane.dev console · 输入 help 查看命令 · ~ 或 Esc 收起", "acane.dev console · type help · ~ or Esc to close"),
      "dim",
    ),
  ),
  line(t("……找我有事？", "…you need something?")),
];

let nextKey = 1;
const keyed = (lines) => lines.map((item) => ({ ...item, key: nextKey++ }));

function Text({ value }) {
  if (value == null || value === "") return null;
  if (typeof value === "object" && "zh" in value)
    return value.zh === value.en ? value.zh : <T en={value.en} zh={value.zh} />;
  return value;
}

function Segment({ seg }) {
  if (typeof seg === "string" || (seg && "zh" in seg)) return <Text value={seg} />;
  const className = seg.tone ? `c-${seg.tone}` : undefined;
  if (seg.href) {
    const external = !seg.href.startsWith("/");
    return (
      <a className={className} href={seg.href} {...(external ? { rel: "noopener noreferrer", target: "_blank" } : {})}>
        <Text value={seg.text} />
      </a>
    );
  }
  return (
    <span className={className}>
      <Text value={seg.text} />
    </span>
  );
}

function Line({ item }) {
  if (item.md) {
    if (item.md.zh === item.md.en) return <Markdown className="prose c-prose" source={item.md.zh} />;
    return (
      <T
        as="div"
        en={<Markdown className="prose c-prose" source={item.md.en} />}
        zh={<Markdown className="prose c-prose" source={item.md.zh} />}
      />
    );
  }
  const segs = item.segs.map((seg, index) => <Segment key={index} seg={seg} />);
  if (item.label != null) {
    return (
      <p className="c-row">
        <span className="c-label">
          <Text value={item.label} />
        </span>
        <span>{segs}</span>
      </p>
    );
  }
  return <p>{segs.length ? segs : " "}</p>;
}

function promptOf(session) {
  const parts = location.pathname.split("/").filter(Boolean);
  const where = parts.length ? `~/${parts.join("/")}` : "~";
  return session ? `shino@acane.dev:${where}#` : `guest@acane.dev:${where}$`;
}

export default function Console({ open }) {
  const [entries, setEntries] = useState(() => [{ id: 0, prompt: null, lines: keyed(BOOT) }]);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState(readHistory);
  const [cursor, setCursor] = useState(-1); // position while walking history
  const [draft, setDraft] = useState("");
  const [choices, setChoices] = useState([]); // shown after an ambiguous Tab
  const [session, setSession] = useState(undefined); // undefined: not checked yet
  const [shown, setShown] = useState(false);
  const cache = useRef({ notes: null, sessions: null });
  const running = useRef(new Set());
  const nextId = useRef(1);
  const inputRef = useRef(null);
  const logRef = useRef(null);
  const returnFocus = useRef(null);
  const frame = useWindow();

  useEffect(() => {
    api("GET", "/auth/session").then((response) => setSession(response.body?.session ?? null));
  }, []);

  // Mount closed, then open on the next frame so the window animates in.
  useEffect(() => {
    if (open) returnFocus.current = document.activeElement;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setShown(open));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [open]);

  useEffect(() => {
    if (shown) inputRef.current?.focus({ preventScroll: true });
    else if (returnFocus.current instanceof HTMLElement && document.activeElement === inputRef.current) {
      returnFocus.current.focus({ preventScroll: true });
    }
  }, [shown]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [entries, choices]);

  const pool = useMemo(() => completionPool(session, cache.current), [session, entries]);
  const hint = useMemo(() => {
    if (!input.trim() || /\s$/.test(input)) return null;
    const { candidates, current } = getCompletions(input, pool);
    const match = candidates.find((candidate) => candidate.toLowerCase() !== current.toLowerCase());
    return match && candidates.length === 1 ? match : null;
  }, [input, pool]);

  const append = useCallback((entryId, lines) => {
    const added = keyed(lines);
    setEntries((all) =>
      all.map((entry) => (entry.id === entryId ? { ...entry, lines: [...entry.lines, ...added] } : entry)),
    );
    return added.map(({ key }) => ({
      set: (next) =>
        setEntries((all) =>
          all.map((entry) =>
            entry.id === entryId
              ? {
                  ...entry,
                  lines: entry.lines.map((item) => (item.key === key ? { ...next, key } : item)),
                }
              : entry,
          ),
        ),
    }));
  }, []);

  function remember(command) {
    const next = [...history.filter((item) => item !== command), command].slice(-100);
    setHistory(next);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // History is a convenience.
    }
  }

  async function execute(raw) {
    const trimmed = raw.trim();
    const id = nextId.current++;
    const prompt = promptOf(session);
    setEntries((all) => [...all, { id, prompt, command: raw, lines: [] }]);
    setInput("");
    setChoices([]);
    setCursor(-1);
    if (!trimmed) return;
    remember(trimmed);

    const tokens = tokenize(trimmed);
    const name = canonical(tokens[0]);
    const command = COMMANDS[name];
    const print = (...lines) => append(id, lines);
    if (!command) {
      const guess = suggest(tokens[0], commandNames());
      print(
        line(s(`command not found: ${tokens[0]}`, "err")),
        guess
          ? line(s(t(`是想输入 ${guess} 吗？`, `Did you mean ${guess}?`), "dim"))
          : line(s(t("输入 help 看看有什么。", "Type help to see what's here."), "dim")),
      );
      return;
    }
    if (command.owner && !session) {
      print(line(s(t("这个命令需要登录。输入 login。", "This needs you to log in. Type login."), "dim")));
      return;
    }

    const controller = new AbortController();
    running.current.add(controller);
    const ctx = {
      args: tokens.slice(1),
      rest: restOf(trimmed),
      session,
      history: [...history, trimmed],
      cache: cache.current,
      signal: controller.signal,
      api,
      print,
      setSession,
      clear: () => setEntries([]),
      close: closeConsole,
      fail(response) {
        if (response.status === 401) {
          setSession(null);
          return print(
            line(s(t("登录已失效，输入 login 重新登录。", "Your login has ended. Type login again."), "err")),
          );
        }
        print(
          line(
            s(
              response.body?.error?.message ?? t("连不上网站，稍后再试。", "Can't reach the site; try again later."),
              "err",
            ),
          ),
        );
      },
    };
    try {
      await command.run(ctx);
    } catch (error) {
      print(line(s(t(`出错了：${error.message}`, `Something broke: ${error.message}`), "err")));
    } finally {
      running.current.delete(controller);
    }
  }

  function cancel() {
    const busy = running.current.size > 0;
    running.current.forEach((controller) => controller.abort());
    if (input || !busy) {
      const entry = {
        id: nextId.current++,
        prompt: promptOf(session),
        command: `${input}^C`,
        lines: [],
      };
      setEntries((all) => [...all, entry]);
    }
    setInput("");
    setChoices([]);
  }

  function onKeyDown(event) {
    const key = event.key;
    if (key === "Enter") {
      event.preventDefault();
      execute(input);
    } else if (key === "Tab") {
      event.preventDefault();
      const { candidates, current, argumentIndex } = getCompletions(input, pool);
      if (!candidates.length) return;
      if (candidates.length === 1) {
        const completed = completeInput(input, candidates[0]);
        setInput(argumentIndex === 0 || !candidates[0].endsWith("/") ? `${completed} ` : completed);
        setChoices([]);
        return;
      }
      const prefix = commonPrefix(candidates);
      if (prefix.length > current.length) setInput(completeInput(input, prefix));
      setChoices(candidates);
    } else if (key === "ArrowUp" || key === "ArrowDown") {
      event.preventDefault();
      if (!history.length) return;
      const next = key === "ArrowUp" ? Math.min(cursor + 1, history.length - 1) : cursor - 1;
      if (cursor === -1 && key === "ArrowUp") setDraft(input);
      if (next < -1) return;
      setCursor(next);
      setInput(next === -1 ? draft : history[history.length - 1 - next]);
      setChoices([]);
    } else if (key === "Escape") {
      event.preventDefault();
      if (choices.length) setChoices([]);
      else closeConsole();
    } else if ((key === "~" || key === "`") && input === "") {
      event.preventDefault();
      closeConsole();
    } else if (event.ctrlKey && key.toLowerCase() === "l") {
      event.preventDefault();
      setEntries([]);
    } else if (event.ctrlKey && key.toLowerCase() === "c" && !window.getSelection()?.toString()) {
      event.preventDefault();
      cancel();
    }
  }

  function focusInput(event) {
    if (event.target.closest("a, button")) return;
    if (!window.getSelection()?.toString()) inputRef.current?.focus({ preventScroll: true });
  }

  const prompt = promptOf(session);
  const en = useLocale() === "en-US";
  return (
    <section
      aria-label={en ? "Console" : "控制台"}
      className={frame.maximized ? "con max" : "con"}
      data-open={shown}
      inert={!shown}
      ref={frame.ref}
      role="dialog"
      style={frame.style}
    >
      {["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((dir) => (
        <div aria-hidden="true" className={`con-grip con-grip-${dir}`} key={dir} onPointerDown={frame.start(dir)} />
      ))}
      <div className="con-bar" onDoubleClick={frame.toggleMax} onPointerDown={frame.start("move")}>
        <img alt="" height="14" src="/shino/cat-64.png" width="14" />
        <span>console</span>
        <span className="con-who">
          {session ? <T en="logged in · shino" zh="已登录 · shino" /> : <T en="guest" zh="访客" />}
        </span>
        <button aria-label={en ? "Close" : "关闭"} className="con-close" onClick={closeConsole} type="button">
          ×
        </button>
      </div>
      <div aria-live="polite" className="con-log" onMouseUp={focusInput} ref={logRef} role="log">
        {entries.map((entry) => (
          <div className="con-entry" key={entry.id}>
            {entry.prompt && (
              <p>
                <span className="c-prompt">{entry.prompt}</span> {entry.command}
              </p>
            )}
            {entry.lines.map((item) => (
              <Line item={item} key={item.key} />
            ))}
          </div>
        ))}
        {choices.length > 0 && <p className="c-dim con-choices">{choices.join("   ")}</p>}
      </div>
      <form
        className="con-in"
        onSubmit={(event) => {
          event.preventDefault();
          execute(input);
        }}
      >
        <label className="c-prompt" htmlFor="con-input">
          {prompt}
        </label>
        <input
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="send"
          id="con-input"
          onChange={(event) => {
            setInput(event.target.value);
            setChoices([]);
            setCursor(-1);
          }}
          onKeyDown={onKeyDown}
          ref={inputRef}
          spellCheck="false"
          value={input}
        />
        {hint && <span className="con-hint">tab → {hint}</span>}
      </form>
    </section>
  );
}
