// Commands of the ~ console (spec §5). Each command gets a context `ctx`
// (see Console.jsx) and prints lines; text is bilingual where it is the
// console's own words, and stays as written where it is content.
import { pick, posts, profile, projects } from "../../lib/content.js";
import { ago, episodeTag, fullDate, watchLabel, watchTitle } from "../format.js";
import { navigate, refresh } from "../navigation.js";
import { getPlayer, next, pause, resume, toggle, videoOf } from "../player.js";
import { setLocale, setTheme } from "../prefs.js";
import { parseOptions } from "./shell.js";

// ---------- output ----------

export const t = (zh, en) => (en == null ? zh : { zh, en });
// A segment of a line: text (a string or t(...)), a tone, an optional link.
export const s = (text, tone, href) => ({ text, tone, href });
export const line = (...segs) => ({ segs });
export const row = (label, ...segs) => ({ label, segs });
export const blank = () => ({ segs: [] });
const muted = (zh, en) => line(s(t(zh, en), "dim"));
const ok = (zh, en) => line(s(t(`✓ ${zh}`, en && `✓ ${en}`), "ok"));
const fail = (text) => line(s(text, "err"));
const heading = (text) => line(s(text, "b"));

const localized = (value) => ({ zh: pick(value, "zh-CN") ?? "", en: pick(value, "en-US") ?? "" });
const both = (zh, en) => t(zh ?? en ?? "", en || zh || "");
const clip = (text) => (text ?? "").replace(/\s+/g, " ").slice(0, 36);

// ---------- pages ----------

const PAGES = [
  { name: "blog", path: "/blog/", title: t("文章", "Writing") },
  { name: "projects", path: "/projects/", title: t("项目", "Projects") },
  { name: "notes", path: "/notes/", title: t("随笔", "Notes") },
  { name: "shino", path: "/shino/", title: t("Shino", "Shino") },
  { name: "links", path: "/links/", title: t("友链", "Links") },
  { name: "about", path: "/about/", title: t("关于", "About") },
];

const PAGE_ALIASES = {
  文章: "blog",
  博客: "blog",
  writing: "blog",
  项目: "projects",
  project: "projects",
  随笔: "notes",
  note: "notes",
  友链: "links",
  link: "links",
  关于: "about",
};

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

// `notes/3` (the third in `ls notes`), a unique id prefix, or a full id.
function noteId(selector, cache) {
  if (ULID.test(selector.toUpperCase())) return selector.toUpperCase();
  const list = cache.notes ?? [];
  if (/^\d+$/.test(selector)) return list[Number(selector) - 1]?.id ?? null;
  const matches = list.filter((note) => note.id.startsWith(selector.toUpperCase()));
  return matches.length === 1 ? matches[0].id : null;
}

function cleanPath(value) {
  return value
    .trim()
    .replace(/^~(?=\/|$)/, "")
    .replace(/^\/+|\/+$/g, "");
}

// Resolves what `cd`/`open` were given to a site path, or null.
export function resolvePage(argument, cwd, cache = {}) {
  const raw = argument.trim();
  if (["~", "/", "home", "首页"].includes(raw)) return "/";
  if (raw === "..") {
    const parts = cwd.split("/").filter(Boolean);
    return parts.length > 1 ? `/${parts.slice(0, -1).join("/")}/` : "/";
  }
  const [head, ...tail] = cleanPath(raw).split("/");
  const page = PAGES.find((item) => item.name === (PAGE_ALIASES[head] ?? head.toLowerCase()));
  if (!page) {
    // `cd <slug>` from inside /blog/ or /projects/.
    const dir = cwd.split("/").filter(Boolean)[0];
    return dir && tail.length === 0 && head ? resolvePage(`${dir}/${head}`, "/", cache) : null;
  }
  const rest = tail.join("/");
  if (!rest) return page.path;
  if (page.name === "blog") return posts.some((post) => post.slug === rest) ? `/blog/${rest}/` : null;
  if (page.name === "projects") return projects.some((project) => project.slug === rest) ? `/projects/${rest}/` : null;
  if (page.name === "notes") {
    const id = noteId(rest, cache);
    return id ? `/notes/${id}/` : null;
  }
  return null;
}

// ---------- API ----------

const errorText = (response) =>
  response.body?.error?.message ??
  (response.status === 0
    ? t("连不上网站，稍后再试。", "Can't reach the site; try again later.")
    : t("出错了。", "Something went wrong."));

async function loadNotes(ctx) {
  const response = await ctx.api("GET", "/notes?limit=20");
  if (response.status === 200) ctx.cache.notes = response.body.items;
  return ctx.cache.notes ?? [];
}

// ---------- content views ----------

function aboutLines() {
  const { lead, building, contributing } = profile.about;
  const names = (slugs) =>
    slugs.map((slug) => projects.find((project) => project.slug === slug)?.title ?? slug).join(" · ");
  return [
    heading(localized(profile.name)),
    line(localized(lead)),
    blank(),
    row(t("在做", "building"), names(building)),
    row(t("参与", "contributing"), names(contributing)),
  ];
}

function contactLines() {
  return profile.contact.map((item) => row(item.label, s(pick(item.value, "zh-CN"), "link", item.href)));
}

function projectList() {
  return [
    ...projects.map((project, index) =>
      line(
        s(`${String(index + 1).padStart(2, "0")}  `, "dim"),
        s(localized(project.title), "b"),
        s(` · ${project.year}  `, "dim"),
        localized(project.summary),
      ),
    ),
    muted("project <名字或编号> 看详情", "project <name or number> for details"),
  ];
}

function findProject(selector) {
  const value = selector.trim().toLowerCase();
  if (/^\d+$/.test(value)) return projects[Number(value) - 1] ?? null;
  return (
    projects.find((project) => project.slug === value) ??
    projects.find((project) =>
      Object.values(localized(project.title)).some((title) => title.toLowerCase() === value),
    ) ??
    null
  );
}

function projectLines(project) {
  const detail = localized(project.detail);
  const zh = Array.isArray(detail.zh) ? detail.zh : [detail.zh];
  const en = Array.isArray(detail.en) ? detail.en : [detail.en];
  return [
    line(s(localized(project.title), "b"), s(` · ${project.year}`, "dim")),
    row(t("状态", "status"), localized(project.status)),
    row("stack", project.stack.join(" · ")),
    ...(project.url ? [row("repo", s(project.url, "link", project.url))] : []),
    blank(),
    ...zh.filter(Boolean).map((text, index) => line(t(text, en[index] ?? text))),
    blank(),
    line(s(`/projects/${project.slug}/`, "link", `/projects/${project.slug}/`)),
  ];
}

function postLines(post) {
  const zh = post.markdown["zh-CN"] ?? post.markdown["en-US"];
  const en = post.markdown["en-US"] ?? zh;
  return [
    line(s(localized(post.title), "b"), s(` · ${post.date}`, "dim")),
    blank(),
    { md: { zh, en } },
    blank(),
    muted("在页面上读：", "Read it on the page: "),
    line(s(`/blog/${post.slug}/`, "link", `/blog/${post.slug}/`)),
  ];
}

function nowLines(now) {
  const lines = [];
  const at = (iso) => s(ago(iso, new Date()), "dim");
  if (now.status) {
    const status = now.status;
    lines.push(
      row(t("状态", "status"), `${status.emoji} `, both(status.text_zh, status.text_en), " · ", at(status.set_at)),
    );
  }
  if (now.listening) {
    const listen = now.listening;
    const current = getPlayer();
    const playing = current.video?.id === listen.video_id && current.status === "playing";
    lines.push(
      row(
        t("在听", "listening"),
        s(videoOf(listen).title, "b"),
        videoOf(listen).artist ? ` · ${videoOf(listen).artist}` : "",
        playing ? s(t("  ▶ 正在放", "  ▶ playing"), "accent") : "",
      ),
    );
  }
  if (now.watching) {
    const episode = now.watching.status === "finished" ? null : episodeTag(now.watching.episode);
    const title = watchTitle(now.watching);
    const label = watchLabel(now.watching.status);
    lines.push(
      row(
        t(label.zh, label.en.toLowerCase()),
        s(both(title.zh, title.en), "b"),
        ...(episode ? [s(t(` ${episode.zh}`, ` ${episode.en}`), "dim")] : []),
      ),
    );
  }
  const game = now.playing?.now_playing;
  const recent = now.playing?.recent?.[0];
  if (game) lines.push(row(t("在玩", "playing"), s(game.name, "b"), s(t("  ● 正在玩", "  ● playing now"), "accent")));
  else if (recent) {
    const hours = (recent.playtime_2weeks_minutes / 60).toFixed(1);
    lines.push(
      row(t("在玩", "playing"), s(recent.name, "b"), s(t(` · 两周 ${hours} h`, ` · ${hours} h in 2 weeks`), "dim")),
    );
  }
  return lines.length ? lines : [muted("最近什么都没有。", "Nothing going on lately.")];
}

function startVideo(ctx, listen) {
  if (!toggle(videoOf(listen))) {
    ctx.print(fail(t("这里打不开 YouTube。", "YouTube can't load here.")), line(s(listen.url, "link", listen.url)));
    return;
  }
  const video = videoOf(listen);
  ctx.print(line(s("▶ ", "accent"), s(video.title, "b"), video.artist ? ` · ${video.artist}` : ""));
}

function expiryText(iso) {
  if (!iso) return t("不会自动清除", "stays until replaced");
  const when = fullDate(iso, undefined).slice(5);
  return t(`${when} 自动清除`, `clears at ${when}`);
}

// ---------- commands ----------

const PAGE_HELP = "cd <blog|projects|notes|shino|links|about>";

export const COMMANDS = {
  help: {
    summary: t("查看命令", "list commands"),
    run(ctx) {
      const list = (names) => names.map((name) => row(name, COMMANDS[name].summary));
      ctx.print(
        heading(t("看看", "Look around")),
        ...list(["ls", "cd", "cat", "now", "whoami", "about", "contact", "projects", "project", "links"]),
        blank(),
        heading(t("控制", "Control")),
        ...list(["play", "pause", "next", "lang", "theme", "history", "clear", "date", "echo", "exit"]),
        blank(),
        heading(t("站长", "Owner")),
        ...(ctx.session
          ? list(["note", "status", "listen", "rm", "sessions", "logout"])
          : [
              row("login", COMMANDS.login.summary),
              muted("登录之后可以发随笔、改状态。", "After login: post notes, set the status."),
            ]),
        blank(),
        muted(
          "Tab 补全 · ↑↓ 历史 · Ctrl+C 取消 · Ctrl+L 清屏",
          "Tab completes · ↑↓ history · Ctrl+C cancels · Ctrl+L clears",
        ),
      );
    },
  },

  clear: { summary: t("清屏", "clear the screen"), run: (ctx) => ctx.clear() },

  history: {
    summary: t("历史命令", "command history"),
    run(ctx) {
      if (!ctx.history.length) return ctx.print(muted("还没有历史。", "No history yet."));
      ctx.print(...ctx.history.map((item, index) => line(s(String(index + 1).padStart(3), "dim"), `  ${item}`)));
    },
  },

  date: {
    summary: t("现在的时间", "the date and time"),
    run(ctx) {
      const at = new Date();
      const format = (locale) => new Intl.DateTimeFormat(locale, { dateStyle: "full", timeStyle: "medium" }).format(at);
      ctx.print(line(t(format("zh-CN"), format("en-US"))));
    },
  },

  echo: { summary: t("原样打印", "print the text"), run: (ctx) => ctx.print(line(ctx.rest)) },

  exit: { summary: t("收起控制台", "close the console"), run: (ctx) => ctx.close() },

  ls: {
    summary: t("列出页面", "list pages"),
    async run(ctx) {
      const target = cleanPath(ctx.args[0] ?? "");
      const dir = PAGE_ALIASES[target] ?? target;
      if (!dir) {
        ctx.print(
          ...PAGES.map((page) => line(s(`${page.name}/`.padEnd(11), "accent"), s(page.title, "dim"))),
          muted(`${PAGE_HELP} 跳过去`, `${PAGE_HELP} to go there`),
        );
      } else if (dir === "blog") {
        ctx.print(...posts.map((post) => line(s(post.slug, "accent"), "  ", s(localized(post.title), "dim"))));
      } else if (dir === "projects") {
        ctx.print(
          ...projects.map((project) => line(s(project.slug, "accent"), "  ", s(localized(project.title), "dim"))),
        );
      } else if (dir === "notes") {
        const notes = await loadNotes(ctx);
        if (!notes.length) return ctx.print(muted("还没有随笔。", "No notes yet."));
        ctx.print(
          ...notes.map((note, index) =>
            line(
              s(String(index + 1).padStart(2), "dim"),
              "  ",
              s(note.id.slice(0, 10).toLowerCase(), "accent"),
              "  ",
              s(fullDate(note.created_at, undefined).slice(5), "dim"),
              "  ",
              t(clip(note.body_zh), clip(note.body_en || note.body_zh)),
            ),
          ),
          muted("cat notes/<编号> 读一条", "cat notes/<number> to read one"),
        );
      } else if (PAGES.some((page) => page.name === dir)) {
        ctx.print(muted(`这一页没有子目录。cd ${dir} 过去看看。`, `Nothing to list here. Try cd ${dir}.`));
      } else {
        ctx.print(fail(`ls: ${ctx.args[0]}: no such directory`));
      }
    },
  },

  cd: {
    summary: t("跳到某一页", "go to a page"),
    async run(ctx) {
      const argument = ctx.args[0] ?? "~";
      if (cleanPath(argument).startsWith("notes/") && !ctx.cache.notes) await loadNotes(ctx);
      const path = resolvePage(argument, location.pathname, ctx.cache);
      if (!path) return ctx.print(fail(`cd: ${argument}: no such page`), muted(PAGE_HELP));
      navigate(path);
      ctx.print(line(s(`→ ${path}`, "dim")));
    },
  },

  cat: {
    summary: t("读文章或随笔", "read a post or note"),
    async run(ctx) {
      const argument = ctx.args[0];
      if (!argument) return ctx.print(fail("cat: missing file"), muted("cat blog/<slug> · cat notes/1 · cat about"));
      const path = cleanPath(argument).replace(/\.txt$/, "");
      if (path === "about") return ctx.print(...aboutLines());
      if (path === "contact") return ctx.print(...contactLines());

      const slug = path.replace(/^(blog|projects)\//, "");
      const post = !path.startsWith("projects/") && posts.find((item) => item.slug === slug);
      if (post) return ctx.print(...postLines(post));
      const project = !path.startsWith("blog/") && projects.find((item) => item.slug === slug);
      if (project) return ctx.print(...projectLines(project));

      const selector = path.replace(/^notes\//, "");
      if (!ctx.cache.notes) await loadNotes(ctx);
      const id = noteId(selector, ctx.cache);
      if (!id) return ctx.print(fail(`cat: ${argument}: no such file`), muted("ls blog · ls notes"));
      const response = await ctx.api("GET", `/notes/${id}`);
      if (response.status !== 200) return ctx.print(fail(errorText(response)));
      const { note } = response.body;
      ctx.print(
        line(s(fullDate(note.created_at, undefined), "dim")),
        blank(),
        { md: { zh: note.body_zh, en: note.body_en || note.body_zh } },
        ...(note.images?.length
          ? [muted(`（${note.images.length} 张图，去页面上看）`, `(${note.images.length} pictures, see the page)`)]
          : []),
        line(s(`/notes/${note.id}/`, "link", `/notes/${note.id}/`)),
      );
    },
  },

  whoami: {
    summary: t("我是谁", "who's who"),
    run(ctx) {
      ctx.print(
        line(s(localized(profile.name), "b"), s(` · ${profile.handle}`, "dim")),
        line(localized(profile.headline)),
        blank(),
        ctx.session
          ? muted("你是站长本人（已登录）。", "You're the owner (logged in).")
          : muted("你是访客。", "You're a guest."),
      );
    },
  },

  about: { summary: t("关于我", "about me"), run: (ctx) => ctx.print(...aboutLines()) },
  contact: { summary: t("联系方式", "how to reach me"), run: (ctx) => ctx.print(...contactLines()) },
  projects: { summary: t("项目列表", "projects"), run: (ctx) => ctx.print(...projectList()) },

  project: {
    summary: t("项目详情", "one project"),
    run(ctx) {
      if (!ctx.args.length) return ctx.print(...projectList());
      const project = findProject(ctx.args.join(" "));
      if (!project) return ctx.print(fail(`project: ${ctx.args.join(" ")}: not found`), muted("projects"));
      ctx.print(...projectLines(project));
    },
  },

  now: {
    summary: t("状态、在听、在看、在玩", "status, listening, watching, playing"),
    async run(ctx) {
      const response = await ctx.api("GET", "/now");
      if (response.status !== 200) return ctx.print(fail(errorText(response)));
      ctx.print(...nowLines(response.body));
    },
  },

  links: {
    summary: t("友链", "friends' sites"),
    async run(ctx) {
      const response = await ctx.api("GET", "/links");
      if (response.status !== 200) return ctx.print(fail(errorText(response)));
      const { items } = response.body;
      if (!items.length) return ctx.print(muted("还没有友链。", "No links yet."));
      ctx.print(
        ...items.flatMap((link) => [
          line(s(link.name, "b"), "  ", s(link.url, "link", link.url)),
          ...(link.desc_zh ? [line(s(both(link.desc_zh, link.desc_en), "dim"))] : []),
        ]),
      );
    },
  },

  play: {
    summary: t("放在听的歌", "play the current song"),
    async run(ctx) {
      const current = getPlayer();
      if (current.status === "playing") {
        return ctx.print(muted(`已经在放了：${current.video.title}`, `Already playing: ${current.video.title}`));
      }
      if (current.video && (current.status === "paused" || current.status === "ended")) {
        resume();
        return ctx.print(line(s("▶ ", "accent"), s(current.video.title, "b")));
      }
      const response = await ctx.api("GET", "/now");
      if (response.status !== 200) return ctx.print(fail(errorText(response)));
      if (!response.body.listening) return ctx.print(muted("最近没有在听的歌。", "Nothing on the playlist lately."));
      startVideo(ctx, response.body.listening);
    },
  },

  pause: {
    summary: t("暂停", "pause"),
    run(ctx) {
      const current = getPlayer();
      if (current.status !== "playing") return ctx.print(muted("现在没有在放。", "Nothing is playing."));
      pause();
      ctx.print(line(s("⏸ ", "accent"), s(current.video.title, "b")));
    },
  },

  next: {
    summary: t("下一首（按播放器的模式）", "next song (in the player's mode)"),
    async run(ctx) {
      const song = await next();
      if (!song) return ctx.print(muted("还没有歌。", "No songs yet."));
      ctx.print(line(s("▶ ", "accent"), s(song.title, "b"), song.artist ? ` · ${song.artist}` : ""));
    },
  },

  lang: {
    summary: t("切换语言", "switch language"),
    run(ctx) {
      const value = (ctx.args[0] ?? "").toLowerCase();
      const current = document.documentElement.lang === "en-US" ? "en-US" : "zh-CN";
      const next = ["zh", "cn", "zh-cn", "中文"].includes(value)
        ? "zh-CN"
        : ["en", "en-us", "english"].includes(value)
          ? "en-US"
          : value
            ? null
            : current === "en-US"
              ? "zh-CN"
              : "en-US";
      if (!next) return ctx.print(fail(`lang: ${ctx.args[0]}: zh | en`));
      setLocale(next);
      ctx.print(line(s(next === "en-US" ? "→ English" : "→ 中文", "dim")));
    },
  },

  theme: {
    summary: t("切换深浅色", "switch theme"),
    run(ctx) {
      const value = (ctx.args[0] ?? "").toLowerCase();
      const dark =
        document.documentElement.dataset.theme === "dark" ||
        (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
      const next = value === "dark" || value === "light" ? value : value ? null : dark ? "light" : "dark";
      if (!next) return ctx.print(fail(`theme: ${ctx.args[0]}: dark | light`));
      setTheme(next);
      ctx.print(line(s(`→ ${next}`, "dim")));
    },
  },

  login: {
    summary: t("登录（需要 bot 批准）", "log in (your bot approves)"),
    async run(ctx) {
      if (ctx.session) return ctx.print(muted("已经登录了。", "Already logged in."));
      const created = await ctx.api("POST", "/auth/login-requests");
      if (created.status !== 201) return ctx.print(fail(errorText(created)));
      const { code, claim_secret: secret, expires_at: expiresAt } = created.body;
      const expires = new Date(expiresAt).getTime();
      const countdown = () => {
        const left = Math.max(0, Math.round((expires - Date.now()) / 1000));
        const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
        return line(
          t("登录码 ", "Login code "),
          s(code, "code"),
          s(t(`  ${text} 内有效`, `  valid for ${text}`), "dim"),
        );
      };
      const [codeLine] = ctx.print(
        countdown(),
        muted(
          "把登录码告诉你的 bot，它会先让你核对设备和位置。",
          "Tell your bot this code; it will ask you to check the device and place.",
        ),
      );
      const [waiting] = ctx.print(muted("等待批准…", "Waiting for approval…"));

      let tick = 0;
      while (!ctx.signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        if (ctx.signal.aborted) break;
        codeLine.set(countdown());
        if (++tick % 2 !== 0) continue;
        const claim = await ctx.api("POST", "/auth/claim", { claim_secret: secret });
        const state = claim.status === 200 ? claim.body.state : Date.now() > expires ? "expired" : "pending";
        if (state === "pending") continue;
        if (state === "approved") {
          waiting.set(ok(`已批准（${claim.body.device.label}）`, `Approved (${claim.body.device.label})`));
          const session = await ctx.api("GET", "/auth/session");
          ctx.setSession(session.body?.session ?? { id: null });
          ctx.print(line(t("欢迎回来。……今天也要好好吃饭。", "Welcome back. …remember to eat properly today.")));
        } else if (state === "denied") {
          waiting.set(fail(t("✗ 登录被拒绝了。", "✗ Login was refused.")));
        } else {
          waiting.set(muted("登录码过期了。重新输入 login。", "The code expired. Run login again."));
        }
        return;
      }
      waiting.set(muted("已取消。", "Cancelled."));
    },
  },

  // ----- owner -----

  note: {
    owner: true,
    summary: t("发一条随笔", "post a note"),
    async run(ctx) {
      if (!ctx.rest) return ctx.print(fail("note: missing text"), muted("note <内容>", "note <text>"));
      const response = await ctx.api("POST", "/notes", { body_zh: ctx.rest });
      if (response.status !== 201) return ctx.fail(response);
      const { note } = response.body;
      ctx.cache.notes = null;
      ctx.print(ok("已发布", "Posted"), line(s(`/notes/${note.id}/`, "link", `/notes/${note.id}/`)));
      refresh();
    },
  },

  status: {
    summary: t("看状态；登录后可以设置", "show the status; set it when logged in"),
    async run(ctx) {
      if (!ctx.args.length || !ctx.session) {
        if (ctx.args.length) ctx.print(muted("设置状态需要先登录。", "Log in to set the status."));
        const response = await ctx.api("GET", "/now");
        if (response.status !== 200) return ctx.print(fail(errorText(response)));
        const status = response.body.status;
        if (!status) return ctx.print(muted("现在没有状态。", "No status right now."));
        return ctx.print(
          line(
            `${status.emoji} `,
            both(status.text_zh, status.text_en),
            " · ",
            s(ago(status.set_at, new Date()), "dim"),
          ),
          ...(status.expires_at ? [line(s(expiryText(status.expires_at), "dim"))] : []),
        );
      }
      if (ctx.args[0] === "clear") {
        const response = await ctx.api("DELETE", "/status");
        if (response.status !== 200) return ctx.fail(response);
        ctx.print(ok("状态已清除", "Status cleared"));
        return refresh();
      }
      const { options, rest } = parseOptions(ctx.args, ["for", "mood"]);
      if (rest.length < 2) {
        return ctx.print(
          fail("status: missing text"),
          muted(
            "status <emoji> <一句话> [--for 1h|today|week] [--mood smile|shy|fidget]",
            "status <emoji> <text> [--for 1h|today|week] [--mood smile|shy|fidget]",
          ),
        );
      }
      const body = { emoji: rest[0], text_zh: rest.slice(1).join(" ") };
      if (options.for) body.clear_after = options.for;
      if (options.mood) body.mood = options.mood;
      const response = await ctx.api("PUT", "/status", body);
      if (response.status !== 200) return ctx.fail(response);
      const expiry = expiryText(response.body.status?.expires_at);
      ctx.print(line(s(t(`✓ 状态已更新 · ${expiry.zh}`, `✓ Status updated · ${expiry.en}`), "ok")));
      refresh();
    },
  },

  listen: {
    owner: true,
    summary: t("添加在听", "share a song"),
    async run(ctx) {
      const [url, ...comment] = ctx.args;
      if (!url)
        return ctx.print(
          fail("listen: missing link"),
          muted("listen <YouTube 链接> [短评]", "listen <YouTube link> [comment]"),
        );
      const body = { url };
      if (comment.length) body.comment_zh = comment.join(" ");
      const response = await ctx.api("POST", "/listen", body);
      if (response.status !== 201) return ctx.fail(response);
      const { listen } = response.body;
      ctx.print(
        listen.title
          ? line(
              s(t("✓ 已添加：", "✓ Added: "), "ok"),
              s(listen.title, "b"),
              listen.channel ? ` · ${listen.channel}` : "",
            )
          : ok("已添加（标题稍后补全）", "Added (title comes later)"),
      );
      refresh();
    },
  },

  rm: {
    owner: true,
    summary: t("删除条目", "delete an item"),
    async run(ctx) {
      const TYPES = {
        note: "notes",
        listen: "listen",
        watch: "watch",
        image: "gallery",
        gallery: "gallery",
        link: "links",
      };
      const [type, selector] = ctx.args;
      const path = TYPES[type?.replace(/s$/, "")];
      if (!path || !selector) {
        return ctx.print(fail("rm: missing type or id"), muted("rm <note|listen|watch|image|link> <id>"));
      }
      let id = selector;
      if (path === "notes") {
        if (!ctx.cache.notes) await loadNotes(ctx);
        id = noteId(selector, ctx.cache);
        if (!id) return ctx.print(fail(`rm: ${selector}: no such note`), muted("ls notes"));
      }
      const response = await ctx.api("DELETE", `/${path}/${encodeURIComponent(id)}`);
      if (response.status !== 200) return ctx.fail(response);
      if (path === "notes") ctx.cache.notes = null;
      ctx.print(ok(`已删除 ${type} ${response.body.deleted}`, `Deleted ${type} ${response.body.deleted}`));
      refresh();
    },
  },

  sessions: {
    owner: true,
    summary: t("登录中的设备", "logged-in devices"),
    async run(ctx) {
      const response = await ctx.api("GET", "/auth/sessions");
      if (response.status !== 200) return ctx.fail(response);
      const { items } = response.body;
      ctx.cache.sessions = items;
      ctx.print(
        ...items.map((item) =>
          line(
            s(item.current ? "* " : "  ", "accent"),
            s(item.id.slice(0, 8), "dim"),
            "  ",
            item.device.label,
            "  ",
            s(
              t(`最近 ${ago(item.last_used_at, new Date()).zh}`, `last ${ago(item.last_used_at, new Date()).en}`),
              "dim",
            ),
          ),
        ),
        muted("logout <id> 让某台设备退出 · logout --all 全部退出", "logout <id> ends one · logout --all ends all"),
      );
    },
  },

  logout: {
    owner: true,
    summary: t("退出登录（--all 全部设备）", "log out (--all for every device)"),
    async run(ctx) {
      const [argument] = ctx.args;
      if (!argument) {
        const response = await ctx.api("POST", "/auth/logout");
        if (response.status !== 200) return ctx.fail(response);
        ctx.setSession(null);
        return ctx.print(line(t("……嗯，回头见。", "…see you.")));
      }
      if (argument === "--all") {
        const response = await ctx.api("DELETE", "/auth/sessions");
        if (response.status !== 200) return ctx.fail(response);
        ctx.setSession(null);
        return ctx.print(
          ok(`已退出全部 ${response.body.deleted} 个会话`, `Ended all ${response.body.deleted} sessions`),
        );
      }
      if (!ctx.cache.sessions) {
        const response = await ctx.api("GET", "/auth/sessions");
        if (response.status !== 200) return ctx.fail(response);
        ctx.cache.sessions = response.body.items;
      }
      const matches = ctx.cache.sessions.filter((item) => item.id.startsWith(argument.toLowerCase()));
      if (matches.length !== 1) return ctx.print(fail(`logout: ${argument}: no such session`), muted("sessions"));
      const [target] = matches;
      const response = await ctx.api("DELETE", `/auth/sessions/${target.id}`);
      if (response.status !== 200) return ctx.fail(response);
      ctx.cache.sessions = null;
      if (target.current) ctx.setSession(null);
      ctx.print(ok(`已退出：${target.device.label}`, `Ended: ${target.device.label}`));
    },
  },
};

const ALIASES = {
  帮助: "help",
  清屏: "clear",
  历史: "history",
  关于: "about",
  联系: "contact",
  项目: "projects",
  友链: "links",
  登录: "login",
  open: "cd",
  "?": "help",
};

export const canonical = (word = "") => ALIASES[word] ?? word.toLowerCase();

// What Tab offers at each position.
export function completionPool(session, cache) {
  const names = Object.keys(COMMANDS).filter((name) => session || !COMMANDS[name].owner);
  const pages = ["~", "..", ...PAGES.map((page) => page.name)];
  const postPaths = posts.map((post) => `blog/${post.slug}`);
  const projectPaths = projects.map((project) => `projects/${project.slug}`);
  const notePaths = (cache.notes ?? []).map((_, index) => `notes/${index + 1}`);
  return (command, index) => {
    if (index === 0) return names;
    const name = canonical(command);
    if (index === 1) {
      if (name === "cd") return [...pages, ...postPaths, ...projectPaths, ...notePaths];
      if (name === "ls") return ["blog", "projects", "notes"];
      if (name === "cat") return ["about", "contact", ...postPaths, ...projectPaths, ...notePaths];
      if (name === "project") return projects.map((project) => project.slug);
      if (name === "lang") return ["zh", "en"];
      if (name === "theme") return ["dark", "light"];
      if (name === "help") return names;
      if (name === "rm" && session) return ["note", "listen", "watch", "image", "link"];
      if (name === "status" && session) return ["clear"];
      if (name === "logout" && session) return ["--all", ...(cache.sessions ?? []).map((item) => item.id.slice(0, 8))];
    }
    if (name === "rm" && command && index === 2) return (cache.notes ?? []).map((_, i) => String(i + 1));
    if (name === "status" && session) return ["--for", "--mood", "1h", "today", "week", "smile", "shy", "fidget"];
    return [];
  };
}

export const commandNames = () => Object.keys(COMMANDS);
