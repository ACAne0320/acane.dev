import { useEffect, useMemo, useRef, useState } from "react";
import { getCopy, localize, SUPPORTED_LOCALES } from "./content.js";
import { ContentPager } from "./ContentPager.jsx";
import { MarkdownTerminal } from "./MarkdownTerminal.jsx";
import { loadPortfolioContent } from "./portfolio.js";
import {
  canonicalCommand,
  canonicalLocale,
  canonicalPage,
  commonPrefix,
  completeInput,
  getCompletions,
  resolveContentItem,
  suggestCommand,
  tokenize,
} from "./shell.js";

const HISTORY_KEY = "portfolio-shell.history";
const LOCALE_KEY = "portfolio-shell.locale";
const THEME_KEY = "portfolio-shell.theme";

const text = (value = "", tone = "normal") => ({ kind: "text", value, tone });
const pair = (label, value, tone = "normal", href = "", compact = false) => ({
  kind: "pair",
  label,
  value,
  tone,
  href,
  compact,
});
const blank = () => ({ kind: "blank" });
const markdown = (source = "") => ({ kind: "markdown", source });
const catArt = (greeting) => ({ kind: "cat-art", greeting });

function readStored(key, fallback) {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Persistence is an enhancement; the shell remains usable without it.
  }
}

function detectLocale() {
  const stored = readStored(LOCALE_KEY, "");
  if (SUPPORTED_LOCALES.includes(stored)) return stored;
  const language = navigator.language?.toLowerCase() ?? "en";
  if (language.startsWith("zh")) return "zh-CN";
  return "en-US";
}

function readHistory() {
  try {
    const parsed = JSON.parse(readStored(HISTORY_KEY, "[]"));
    return Array.isArray(parsed) ? parsed.slice(-60) : [];
  } catch {
    return [];
  }
}

function Prompt({ config }) {
  const user = config?.user ?? "user";
  const host = config?.host ?? "acane.dev";
  const path = config?.path ?? "~";
  return (
    <span className="prompt" aria-hidden="true">
      <span className="prompt-user">{user}</span>
      <span className="prompt-at">@</span>
      <span className="prompt-host">{host}</span>
      <span className="prompt-path">:{path}</span>
      <span className="prompt-dollar">$</span>
    </span>
  );
}

function asParagraphs(value) {
  if (Array.isArray(value)) return value.filter((line) => typeof line === "string" && line.length > 0);
  return typeof value === "string" && value.length > 0 ? [value] : [];
}

function createBootEntry(locale, state = "loading", detail = "") {
  const copy = getCopy(locale);
  const lines =
    state === "ready"
      ? [catArt(copy.catGreeting), blank(), text(copy.shellName, "accent"), ...copy.boot.map((line) => text(line, "muted"))]
      : state === "error"
        ? [
            catArt(copy.catGreeting),
            blank(),
            text(copy.shellName, "accent"),
            text(copy.contentLoadFailed, "error"),
            text(copy.contentFix, "muted"),
            ...(detail ? [text(detail, "muted")] : []),
          ]
        : [catArt(copy.catGreeting), blank(), text(copy.shellName, "accent"), text(copy.contentLoading, "muted")];
  return { id: "boot", command: null, lines };
}

function OutputLine({ line }) {
  if (line.kind === "blank") return <div className="terminal-line terminal-blank" aria-hidden="true" />;
  if (line.kind === "markdown") return <MarkdownTerminal source={line.source} />;
  if (line.kind === "cat-art") {
    return (
      <div className="terminal-cat" aria-hidden="true">
        <span>{" /\\_/\\"}</span>
        <span>{`( o.o )   ${line.greeting}`}</span>
        <span>{" > ^ <"}</span>
      </div>
    );
  }
  if (line.kind === "pair") {
    return (
      <div className={`terminal-line terminal-pair${line.compact ? " terminal-pair-compact" : ""} tone-${line.tone}`}>
        <span className="pair-label">{line.label}</span>
        {line.href ? (
          <a className="pair-value terminal-link" href={line.href} rel="noreferrer" target="_blank">
            {line.value}
          </a>
        ) : (
          <span className="pair-value">{line.value}</span>
        )}
      </div>
    );
  }
  return <div className={`terminal-line tone-${line.tone}`}>{line.value}</div>;
}

function helpLines(copy, command) {
  const usage = {
    about: ["about", "whoami"],
    project: ["project [number|slug|title]", "project openbbq"],
    projects: ["projects", "project openbbq"],
    blog: ["blog [number|slug|title]", "blog 1"],
    contact: ["contact", "cat contact.txt"],
    open: ["open <projects|blog|about|contact>", "open projects"],
    ls: ["ls [projects|blog]", "ls projects"],
    cat: ["cat <path>", "cat projects/openbbq"],
    lang: ["lang <en-US|zh-CN>", "lang zh-CN"],
    theme: ["theme <dark|light>", "theme dark"],
    history: ["history"],
    status: ["status"],
    pwd: ["pwd"],
    date: ["date"],
    clear: ["clear", "Ctrl+L"],
    help: ["help [command]", "help open"],
  };

  if (command && usage[command]) {
    return [
      text(command.toUpperCase(), "heading"),
      pair(copy.usage, usage[command][0], "accent"),
      pair(copy.examples, usage[command][1] ?? usage[command][0], "muted"),
      blank(),
      text(copy.helpDescriptions[command] ?? "", "normal"),
    ];
  }

  const portfolioCommands = ["about", "project", "blog", "contact", "open"];
  const shellCommands = ["ls", "cat", "lang", "theme", "history", "status", "pwd", "date", "clear", "help"];
  return [
    text(copy.commands, "heading"),
    blank(),
    text(copy.portfolio, "section"),
    ...portfolioCommands.map((name) => pair(name, copy.helpDescriptions[name])),
    blank(),
    text(copy.shell, "section"),
    ...shellCommands.map((name) => pair(name, copy.helpDescriptions[name])),
    blank(),
    text(`${copy.tips}: ${copy.helpTip}`, "muted"),
  ];
}

function aboutLines(copy, portfolio, locale) {
  const paragraphs = asParagraphs(localize(portfolio.profile.about, locale));
  return [
    text(copy.aboutTitle, "heading"),
    blank(),
    ...paragraphs.flatMap((line, index) => [text(line), ...(index < paragraphs.length - 1 ? [blank()] : [])]),
  ];
}

function projectListLines(copy, projects, locale) {
  const groups = [
    ["creator", copy.createdProjects],
    ["contributor", copy.contributedProjects],
  ];
  return [
    text(copy.projectsTitle, "heading"),
    blank(),
    ...groups.flatMap(([relation, label], groupIndex) => {
      const entries = projects
        .map((project, index) => ({ project, index }))
        .filter(({ project }) => (project.relation ?? "creator") === relation);
      if (entries.length === 0) return [];
      return [
        text(label, "section"),
        ...entries.map(({ project, index }) =>
          pair(
            `[${String(index + 1).padStart(2, "0")}]`,
            `${localize(project.title, locale)} · ${project.year} — ${localize(project.summary, locale)}`,
            "normal",
            "",
            true,
          ),
        ),
        ...(groupIndex < groups.length - 1 ? [blank()] : []),
      ];
    }),
    blank(),
    text(copy.projectTip, "muted"),
  ];
}

function projectDetailLines(copy, project, locale) {
  const paragraphs = asParagraphs(localize(project.detail, locale));
  const relation = project.relation ?? "creator";
  return [
    text(`${localize(project.title, locale)} · ${project.year}`, "heading"),
    pair(copy.projectRole, copy.projectRoles[relation], "muted"),
    pair("status", localize(project.status, locale), "accent"),
    pair("stack", project.stack.join(" · ")),
    ...(project.license ? [pair("license", project.license)] : []),
    ...(project.url ? [pair("repo", project.url, "normal", project.url)] : []),
    blank(),
    ...paragraphs.flatMap((line, index, values) => [
      text(line),
      ...(index < values.length - 1 ? [blank()] : []),
    ]),
  ];
}

function blogListLines(copy, posts, locale) {
  return [
    text(copy.blogTitle, "heading"),
    blank(),
    ...posts.map((post, index) =>
      pair(`[${String(index + 1).padStart(2, "0")}]`, `${localize(post.title, locale)} · ${post.date}`, "normal", "", true),
    ),
    blank(),
    text(copy.blogTip, "muted"),
  ];
}

function contactLines(copy, portfolio, locale) {
  return [
    text(copy.contactTitle, "heading"),
    blank(),
    ...portfolio.profile.contact.map((item) =>
      pair(localize(item.label, locale), localize(item.value, locale), item.tone ?? "normal", item.href ?? ""),
    ),
  ];
}

function locationRoute() {
  const legacyMatch = window.location.pathname.match(/^\/post\/([a-z0-9]+(?:[-_][a-z0-9]+)*)\/?$/i);
  if (legacyMatch) return `blog/${legacyMatch[1]}`;
  try {
    return decodeURIComponent(window.location.hash.replace(/^#\/?/, "").replace(/\/$/, ""));
  } catch {
    return "";
  }
}

function routeEntry(portfolio, locale) {
  const route = locationRoute();
  if (!route) return null;
  const copy = getCopy(locale);
  const handlers = {
    about: () => aboutLines(copy, portfolio, locale),
    projects: () => projectListLines(copy, portfolio.projects, locale),
    blog: () => blogListLines(copy, portfolio.posts, locale),
    contact: () => contactLines(copy, portfolio, locale),
  };
  if (handlers[route]) return { id: `route-${route}`, command: `open ${route}`, lines: handlers[route]() };

  const project = portfolio.projects.find((item) => `projects/${item.slug}` === route);
  if (project) return { id: `route-${route}`, command: `project ${project.slug}`, lines: projectDetailLines(copy, project, locale) };
  return null;
}

function postSlugFromRoute(portfolio) {
  const route = locationRoute();
  return portfolio.posts.find((item) => `blog/${item.slug}` === route)?.slug ?? null;
}

export function App() {
  const [locale, setLocale] = useState(detectLocale);
  const [theme, setTheme] = useState(() => readStored(THEME_KEY, "dark"));
  const [portfolio, setPortfolio] = useState(null);
  const copy = useMemo(() => getCopy(locale), [locale]);
  const [entries, setEntries] = useState(() => [createBootEntry(detectLocale())]);
  const [input, setInput] = useState("");
  const [commandHistory, setCommandHistory] = useState(readHistory);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [historyDraft, setHistoryDraft] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [readerSlug, setReaderSlug] = useState(null);
  const [visited, setVisited] = useState(() => new Set(["home"]));
  const inputRef = useRef(null);
  const scrollRef = useRef(null);
  const endRef = useRef(null);
  const liveSuggestions = useMemo(() => {
    if (!input.trim()) return [];
    const { candidates, current } = getCompletions(input, locale, portfolio ?? {});
    return candidates.filter((candidate) => candidate.toLowerCase() !== current.toLowerCase()).slice(0, 8);
  }, [input, locale, portfolio]);
  const visibleSuggestions = suggestions.length > 0 ? suggestions : liveSuggestions;
  const readerPost = useMemo(
    () => portfolio?.posts.find((post) => post.slug === readerSlug) ?? null,
    [portfolio, readerSlug],
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    writeStored(LOCALE_KEY, locale);
  }, [locale]);

  useEffect(() => {
    let active = true;
    loadPortfolioContent()
      .then((data) => {
        if (!active) return;
        setPortfolio(data);
        const nextReaderSlug = postSlugFromRoute(data);
        const entry = routeEntry(data, locale);
        setReaderSlug(nextReaderSlug);
        setEntries([createBootEntry(locale, "ready"), ...(entry ? [entry] : [])]);
      })
      .catch((error) => {
        if (!active) return;
        setEntries([createBootEntry(locale, "error", error.message)]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!portfolio) return undefined;
    const syncRoute = () => {
      const nextReaderSlug = postSlugFromRoute(portfolio);
      const entry = routeEntry(portfolio, locale);
      setReaderSlug(nextReaderSlug);
      if (entry) setEntries([createBootEntry(locale, "ready"), entry]);
    };
    window.addEventListener("hashchange", syncRoute);
    return () => window.removeEventListener("hashchange", syncRoute);
  }, [portfolio, locale]);

  useEffect(() => {
    writeStored(THEME_KEY, theme);
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#1e1e2e" : "#eff1f5");
  }, [theme]);

  useEffect(() => {
    if (!readerSlug) endRef.current?.scrollIntoView({ block: "end" });
  }, [entries, visibleSuggestions, readerSlug]);

  useEffect(() => {
    if (!readerSlug) inputRef.current?.focus({ preventScroll: true });
  }, [readerSlug]);

  function rememberCommand(raw) {
    const next = [...commandHistory, raw].slice(-60);
    setCommandHistory(next);
    writeStored(HISTORY_KEY, JSON.stringify(next));
    setHistoryIndex(-1);
    setHistoryDraft("");
  }

  function markVisited(section) {
    if (!section) return;
    setVisited((current) => new Set([...current, section]));
  }

  function appendEntry(raw, lines) {
    setEntries((current) => [...current, { id: `${Date.now()}-${current.length}`, command: raw, lines }]);
  }

  function openPost(post, raw) {
    markVisited("blog");
    window.history.replaceState(null, "", `#blog/${post.slug}`);
    appendEntry(raw, [text(`${copy.readerOpened}: ${localize(post.title, locale)}`, "muted")]);
    setReaderSlug(post.slug);
  }

  function closeReader() {
    const post = readerPost;
    setReaderSlug(null);
    window.history.replaceState(null, "", "#blog");
    appendEntry(null, [
      text(`${copy.readerClosed}${post ? `: ${localize(post.title, locale)}` : ""}`, "muted"),
      blank(),
      ...blogListLines(copy, portfolio.posts, locale),
    ]);
  }

  function executeCommand(raw) {
    const trimmed = raw.trim();
    if (!portfolio) return;
    if (!trimmed) {
      appendEntry(raw, []);
      setInput("");
      setSuggestions([]);
      setHistoryIndex(-1);
      setHistoryDraft("");
      return;
    }
    const projects = portfolio.projects;
    const posts = portfolio.posts;

    const tokens = tokenize(trimmed);
    const command = canonicalCommand(tokens[0]);
    const args = tokens.slice(1);
    rememberCommand(trimmed);
    setSuggestions([]);
    setInput("");

    if (command === "clear") {
      setEntries([]);
      return;
    }

    if (command === "help") {
      appendEntry(trimmed, helpLines(copy, canonicalCommand(args[0] ?? "")));
      return;
    }

    if (command === "about" || command === "whoami") {
      markVisited("about");
      window.history.replaceState(null, "", "#about");
      appendEntry(trimmed, aboutLines(copy, portfolio, locale));
      return;
    }

    if (command === "projects") {
      markVisited("projects");
      window.history.replaceState(null, "", "#projects");
      appendEntry(trimmed, projectListLines(copy, projects, locale));
      return;
    }

    if (command === "project") {
      markVisited("projects");
      if (args.length === 0) {
        window.history.replaceState(null, "", "#projects");
        appendEntry(trimmed, projectListLines(copy, projects, locale));
        return;
      }
      const selector = args.join(" ");
      const project = resolveContentItem(projects, selector, locale);
      if (!project) {
        appendEntry(trimmed, [
          text(`project: ${copy.noSuchFile}: ${selector}`, "error"),
          text(copy.projectTip, "muted"),
        ]);
        return;
      }
      window.history.replaceState(null, "", `#projects/${project.slug}`);
      appendEntry(trimmed, projectDetailLines(copy, project, locale));
      return;
    }

    if (command === "blog") {
      markVisited("blog");
      if (args.length === 0) {
        window.history.replaceState(null, "", "#blog");
        appendEntry(trimmed, blogListLines(copy, posts, locale));
        return;
      }
      const selector = args.join(" ");
      const post = resolveContentItem(posts, selector, locale);
      if (!post) {
        appendEntry(trimmed, [
          text(`blog: ${copy.noSuchFile}: ${selector}`, "error"),
          text(copy.blogTip, "muted"),
        ]);
        return;
      }
      openPost(post, trimmed);
      return;
    }

    if (command === "contact") {
      markVisited("contact");
      window.history.replaceState(null, "", "#contact");
      appendEntry(trimmed, contactLines(copy, portfolio, locale));
      return;
    }

    if (command === "open") {
      if (!args[0]) {
        appendEntry(trimmed, [text(`open: ${copy.missingArgument}`, "error"), text("open <projects|blog|about|contact>", "muted")]);
        return;
      }
      const page = canonicalPage(args[0]);
      const handlers = {
        projects: () => projectListLines(copy, projects, locale),
        blog: () => blogListLines(copy, posts, locale),
        about: () => aboutLines(copy, portfolio, locale),
        contact: () => contactLines(copy, portfolio, locale),
      };
      if (!handlers[page]) {
        appendEntry(trimmed, [text(`open: ${copy.noSuchFile}: ${args[0]}`, "error")]);
        return;
      }
      markVisited(page);
      window.history.replaceState(null, "", `#${page}`);
      appendEntry(trimmed, handlers[page]());
      return;
    }

    if (command === "ls") {
      const target = canonicalPage(args[0] ?? ".");
      if (target === "." || target === "home") {
        appendEntry(trimmed, [text("about.txt"), text("projects/", "accent"), text("blog/", "accent"), text("contact.txt")]);
      } else if (target === "projects") {
        appendEntry(trimmed, projects.map((project) => text(project.slug, "accent")));
      } else if (target === "blog") {
        appendEntry(trimmed, posts.map((post) => text(post.slug, "accent")));
      } else {
        appendEntry(trimmed, [text(`ls: ${copy.noSuchFile}: ${args[0]}`, "error")]);
      }
      return;
    }

    if (command === "cat") {
      if (!args[0]) {
        appendEntry(trimmed, [text(`cat: ${copy.missingArgument}`, "error"), text("cat <path>", "muted")]);
        return;
      }
      const path = args[0].replace(/^\.\//, "").replace(/\/$/, "");
      if (path === "about.txt" || path === "about") {
        markVisited("about");
        window.history.replaceState(null, "", "#about");
        appendEntry(trimmed, aboutLines(copy, portfolio, locale));
        return;
      }
      if (path === "contact.txt" || path === "contact") {
        markVisited("contact");
        window.history.replaceState(null, "", "#contact");
        appendEntry(trimmed, contactLines(copy, portfolio, locale));
        return;
      }
      const project = projects.find((item) => `projects/${item.slug}` === path);
      if (project) {
        markVisited("projects");
        window.history.replaceState(null, "", `#projects/${project.slug}`);
        appendEntry(trimmed, projectDetailLines(copy, project, locale));
        return;
      }
      const post = posts.find((item) => `blog/${item.slug}` === path);
      if (post) {
        openPost(post, trimmed);
        return;
      }
      appendEntry(trimmed, [text(`cat: ${copy.noSuchFile}: ${args[0]}`, "error")]);
      return;
    }

    if (command === "lang") {
      if (!args[0]) {
        appendEntry(trimmed, [text(`${copy.available}: ${SUPPORTED_LOCALES.join(" · ")}`, "muted")]);
        return;
      }
      const nextLocale = canonicalLocale(args[0]);
      if (!nextLocale) {
        appendEntry(trimmed, [text(`lang: ${copy.noSuchFile}: ${args[0]}`, "error"), text(SUPPORTED_LOCALES.join(" · "), "muted")]);
        return;
      }
      const nextCopy = getCopy(nextLocale);
      setLocale(nextLocale);
      appendEntry(trimmed, [text(`${nextCopy.localeChanged}: ${nextLocale}`, "accent")]);
      return;
    }

    if (command === "theme") {
      if (!args[0]) {
        appendEntry(trimmed, [text(`${copy.available}: dark · light`, "muted")]);
        return;
      }
      const nextTheme = args[0].toLowerCase();
      if (!["dark", "light"].includes(nextTheme)) {
        appendEntry(trimmed, [text(`theme: ${copy.noSuchFile}: ${args[0]}`, "error"), text("dark · light", "muted")]);
        return;
      }
      setTheme(nextTheme);
      appendEntry(trimmed, [text(`${copy.themeChanged}: ${nextTheme}`, "accent")]);
      return;
    }

    if (command === "history") {
      const previous = [...commandHistory, trimmed];
      appendEntry(
        trimmed,
        previous.length ? previous.map((item, index) => pair(String(index + 1).padStart(3, " "), item)) : [text(copy.historyEmpty, "muted")],
      );
      return;
    }

    if (command === "status") {
      appendEntry(trimmed, [
        text(copy.statusTitle, "heading"),
        pair(copy.explored, `${visited.size} / 5`, "accent"),
        pair("locale", locale),
        pair("theme", theme),
      ]);
      return;
    }

    if (command === "pwd") {
      appendEntry(trimmed, [text(`/home/${portfolio.profile.prompt.user}`)]);
      return;
    }

    if (command === "date") {
      appendEntry(trimmed, [text(new Intl.DateTimeFormat(locale, { dateStyle: "full", timeStyle: "medium" }).format(new Date()))]);
      return;
    }

    if (command === "echo") {
      appendEntry(trimmed, [text(args.join(" "))]);
      return;
    }

    if (command === "exit") {
      appendEntry(trimmed, [text(copy.exit, "muted")]);
      return;
    }

    const suggestion = suggestCommand(tokens[0]);
    appendEntry(trimmed, [
      text(`${copy.commandNotFound}: ${tokens[0]}`, "error"),
      ...(suggestion ? [text(`${copy.didYouMean} '${suggestion}'?`, "muted")] : [text("help", "muted")]),
    ]);
  }

  function handleSubmit(event) {
    event.preventDefault();
    executeCommand(input);
  }

  function handleKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      executeCommand(input);
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      const { candidates, current, argumentIndex } = getCompletions(input, locale, portfolio ?? {});
      if (candidates.length === 0) return;
      if (candidates.length === 1) {
        const completed = completeInput(input, candidates[0]);
        setInput(argumentIndex === 0 ? `${completed} ` : completed);
        setSuggestions([]);
        return;
      }
      const prefix = commonPrefix(candidates);
      if (prefix.length > current.length) setInput(completeInput(input, prefix));
      setSuggestions(candidates);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (commandHistory.length === 0) return;
      if (historyIndex === -1) setHistoryDraft(input);
      const nextIndex = Math.min(historyIndex + 1, commandHistory.length - 1);
      setHistoryIndex(nextIndex);
      setInput(commandHistory[commandHistory.length - 1 - nextIndex]);
      setSuggestions([]);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (historyIndex === -1) return;
      const nextIndex = historyIndex - 1;
      setHistoryIndex(nextIndex);
      setInput(nextIndex === -1 ? historyDraft : commandHistory[commandHistory.length - 1 - nextIndex]);
      setSuggestions([]);
      return;
    }

    if (event.key === "Escape") {
      setSuggestions([]);
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === "l") {
      event.preventDefault();
      setEntries([]);
      setSuggestions([]);
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === "c") {
      event.preventDefault();
      if (input) appendEntry(`${input} ^C`, [text(copy.cancelled, "muted")]);
      setInput("");
      setSuggestions([]);
    }
  }

  function refocusTerminal(event) {
    if (readerSlug) return;
    if (event.target instanceof Element && event.target.closest("a, button, input, textarea, select")) return;
    requestAnimationFrame(() => {
      if (!window.getSelection()?.toString()) inputRef.current?.focus({ preventScroll: true });
    });
  }

  return (
    <main
      className={`terminal${readerPost ? " terminal-reader-mode" : ""}`}
      onPointerUp={refocusTerminal}
      ref={scrollRef}
      aria-busy={!portfolio}
    >
      {readerPost ? (
        <ContentPager copy={copy} locale={locale} onExit={closeReader} post={readerPost} />
      ) : (
      <div className="terminal-content">
        <section className="terminal-history" role="log" aria-live="polite" aria-relevant="additions text">
          {entries.map((entry) => (
            <div
              className={`terminal-entry${entry.command !== null && !entry.command.trim() && entry.lines.length === 0 ? " terminal-entry-empty" : ""}`}
              key={entry.id}
            >
              {entry.command !== null && (
                <div className="command-row">
                  <Prompt config={portfolio?.profile.prompt} />
                  <span className="executed-command">{entry.command}</span>
                </div>
              )}
              <div className="entry-output">
                {entry.lines.map((line, index) => (
                  <OutputLine line={line} key={`${entry.id}-${index}`} />
                ))}
              </div>
            </div>
          ))}
        </section>

        <form className="active-command" onSubmit={handleSubmit}>
          <Prompt config={portfolio?.profile.prompt} />
          <label className="sr-only" htmlFor="terminal-input">
            {copy.inputLabel}
          </label>
          <input
            ref={inputRef}
            id="terminal-input"
            className="command-input"
            disabled={!portfolio}
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setSuggestions([]);
              setHistoryIndex(-1);
            }}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck="false"
            aria-describedby="terminal-shortcuts"
          />
        </form>

        {visibleSuggestions.length > 0 && (
          <div className="completion-output" aria-label={copy.completionLabel}>
            <span className="completion-label">tab</span>
            <span className="completion-values">{visibleSuggestions.join("   ")}</span>
          </div>
        )}

        <p className="sr-only" id="terminal-shortcuts">
          Tab completes commands and arguments. Up and down arrows navigate history. Control L clears the terminal.
        </p>
        <div ref={endRef} />
      </div>
      )}
    </main>
  );
}
