import { SUPPORTED_LOCALES } from "./content.js";

export const CANONICAL_COMMANDS = [
  "about",
  "blog",
  "cat",
  "clear",
  "contact",
  "date",
  "echo",
  "exit",
  "help",
  "history",
  "lang",
  "ls",
  "open",
  "project",
  "projects",
  "pwd",
  "status",
  "theme",
  "whoami",
];

const COMMAND_ALIASES = {
  帮助: "help",
  项目: "project",
  博客: "blog",
  关于: "about",
  联系: "contact",
  清屏: "clear",
  历史: "history",
  语言: "lang",
  状态: "status",
  ヘルプ: "help",
  プロジェクト: "project",
  ブログ: "blog",
  自己紹介: "about",
  連絡先: "contact",
  クリア: "clear",
  履歴: "history",
  言語: "lang",
};

const PAGE_ALIASES = {
  home: "home",
  projects: "projects",
  project: "projects",
  blog: "blog",
  about: "about",
  contact: "contact",
  项目: "projects",
  博客: "blog",
  关于: "about",
  联系: "contact",
  プロジェクト: "projects",
  ブログ: "blog",
  自己紹介: "about",
  連絡先: "contact",
};

const LOCALE_ALIASES = {
  en: "en-US",
  english: "en-US",
  "en-us": "en-US",
  zh: "zh-CN",
  cn: "zh-CN",
  中文: "zh-CN",
  "zh-cn": "zh-CN",
  ja: "ja-JP",
  jp: "ja-JP",
  日本語: "ja-JP",
  "ja-jp": "ja-JP",
};

const HELP_COMMANDS = [
  "about",
  "project",
  "blog",
  "contact",
  "open",
  "ls",
  "cat",
  "lang",
  "theme",
  "history",
  "status",
  "pwd",
  "date",
  "clear",
  "help",
];

export function tokenize(input) {
  return (input.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((token) => {
    const first = token.at(0);
    const last = token.at(-1);
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return token.slice(1, -1);
    }
    return token;
  });
}

export function canonicalCommand(command = "") {
  const normalized = command.trim().toLowerCase();
  return COMMAND_ALIASES[command.trim()] ?? normalized;
}

export function canonicalPage(page = "") {
  const normalized = page.trim().replace(/\/$/, "").toLowerCase();
  return PAGE_ALIASES[page.trim()] ?? PAGE_ALIASES[normalized] ?? normalized;
}

export function canonicalLocale(locale = "") {
  if (SUPPORTED_LOCALES.includes(locale)) return locale;
  return LOCALE_ALIASES[locale.trim().toLowerCase()] ?? LOCALE_ALIASES[locale.trim()] ?? null;
}

function localizedValue(value, locale) {
  if (typeof value === "string" || typeof value === "number") return String(value);
  return value?.[locale] ?? value?.["en-US"] ?? value?.["zh-CN"] ?? value?.["ja-JP"] ?? "";
}

export function resolveContentItem(items = [], selector = "", locale = "en-US") {
  const value = selector.trim();
  if (!value) return null;
  if (/^\d+$/.test(value)) return items[Number(value) - 1] ?? null;

  const normalized = value.toLocaleLowerCase(locale).replace(/\s+/g, " ");
  return (
    items.find((item) => item.slug?.toLocaleLowerCase(locale) === normalized) ??
    items.find((item) =>
      localizedValue(item.title, locale).trim().toLocaleLowerCase(locale).replace(/\s+/g, " ") === normalized,
    ) ??
    null
  );
}

export function completionPool(command, argumentIndex, locale, portfolio = {}) {
  const projects = Array.isArray(portfolio.projects) ? portfolio.projects : [];
  const posts = Array.isArray(portfolio.posts) ? portfolio.posts : [];
  const localizedCommands =
    locale === "zh-CN"
      ? ["帮助", "项目", "博客", "关于", "联系", "清屏", "历史", "语言", "状态"]
      : locale === "ja-JP"
        ? ["ヘルプ", "プロジェクト", "ブログ", "自己紹介", "連絡先", "クリア", "履歴", "言語"]
        : [];

  if (argumentIndex === 0) return [...CANONICAL_COMMANDS, ...localizedCommands];

  const canonical = canonicalCommand(command);
  if (canonical === "open") {
    const localizedPages =
      locale === "zh-CN"
        ? ["项目", "博客", "关于", "联系"]
        : locale === "ja-JP"
          ? ["プロジェクト", "ブログ", "自己紹介", "連絡先"]
          : [];
    return ["projects", "blog", "about", "contact", ...localizedPages];
  }
  if (canonical === "ls") return ["projects", "blog", "."];
  if (canonical === "cat") {
    return [
      "about.txt",
      "contact.txt",
      ...projects.map((project) => `projects/${project.slug}`),
      ...posts.map((post) => `blog/${post.slug}`),
    ];
  }
  if (canonical === "blog") {
    return posts.flatMap((post, index) => [String(index + 1), post.slug]);
  }
  if (canonical === "project") {
    return projects.flatMap((project, index) => [String(index + 1), project.slug]);
  }
  if (canonical === "lang") return SUPPORTED_LOCALES;
  if (canonical === "theme") return ["dark", "light"];
  if (canonical === "help") return HELP_COMMANDS;
  return [];
}

export function getCompletions(input, locale = "en-US", portfolio = {}) {
  const hasTrailingSpace = /\s$/.test(input);
  const tokens = tokenize(input);
  const argumentIndex = tokens.length === 0 ? 0 : hasTrailingSpace ? tokens.length : tokens.length - 1;
  const current = tokens.length === 0 || hasTrailingSpace ? "" : tokens.at(-1);
  const pool = completionPool(tokens[0] ?? "", argumentIndex, locale, portfolio);
  const lowerCurrent = current.toLowerCase();
  const numericContentSelector = ["blog", "project"].includes(canonicalCommand(tokens[0] ?? "")) && /^\d+$/.test(current);
  const candidates = pool
    .filter((candidate) => candidate.toLowerCase().startsWith(lowerCurrent))
    .filter((candidate) => !numericContentSelector || /^\d+$/.test(candidate))
    .sort((a, b) => {
      const aIsNumber = /^\d+$/.test(a);
      const bIsNumber = /^\d+$/.test(b);
      if (aIsNumber && bIsNumber) return Number(a) - Number(b);
      if (aIsNumber) return -1;
      if (bIsNumber) return 1;
      return a.localeCompare(b);
    });

  return { candidates, current, argumentIndex };
}

export function completeInput(input, candidate) {
  const hasTrailingSpace = /\s$/.test(input);
  if (input.trim() === "" || hasTrailingSpace) return `${input}${candidate}`;
  const start = input.search(/\S+$/);
  return `${input.slice(0, start)}${candidate}`;
}

export function commonPrefix(values) {
  if (values.length === 0) return "";
  return values.reduce((prefix, value) => {
    let index = 0;
    while (index < prefix.length && index < value.length && prefix[index] === value[index]) index += 1;
    return prefix.slice(0, index);
  });
}

function levenshtein(a, b) {
  const matrix = Array.from({ length: b.length + 1 }, (_, row) => [row]);
  for (let column = 0; column <= a.length; column += 1) matrix[0][column] = column;
  for (let row = 1; row <= b.length; row += 1) {
    for (let column = 1; column <= a.length; column += 1) {
      matrix[row][column] =
        b[row - 1] === a[column - 1]
          ? matrix[row - 1][column - 1]
          : Math.min(
              matrix[row - 1][column - 1] + 1,
              matrix[row][column - 1] + 1,
              matrix[row - 1][column] + 1,
            );
    }
  }
  return matrix[b.length][a.length];
}

export function suggestCommand(input) {
  const normalized = input.toLowerCase();
  const ranked = CANONICAL_COMMANDS.map((command) => [command, levenshtein(normalized, command)]).sort(
    (a, b) => a[1] - b[1],
  );
  return ranked[0]?.[1] <= 3 ? ranked[0][0] : null;
}
