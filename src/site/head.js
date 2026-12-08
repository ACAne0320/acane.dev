import { findPost, findProject, pick, profile } from "../lib/content.js";
import { plainText } from "./format.js";

export const SITE_URL = "https://acane.dev";
export const SITE_NAME = "诗浓的小角落";
const SITE_NAME_EN = "Shino's little corner";

const PAGES = {
  blog: { title: "文章", titleEn: "Writing", description: "诗浓的文章：复盘、教程，和一些想清楚了的事。" },
  projects: {
    title: "项目",
    titleEn: "Projects",
    description: "诗浓做的项目与参与贡献的开源：Tomoru、OpenBBQ、MyGo、Penguin Harness 等。",
  },
  about: { title: "关于", titleEn: "About", description: pick(profile.description, "zh-CN") },
  notes: { title: "随笔", titleEn: "Notes", description: "诗浓的随笔：零碎的想法和收获。" },
  links: { title: "友链", titleEn: "Links", description: "诗浓的朋友们。" },
  shino: { title: "Shino", description: "Shino（诗浓）：一只清冷又懒懒的小白猫。" },
  "not-found": { title: "404", description: "这一页走丢了。" },
  error: { title: "出错了", titleEn: "Something went wrong", description: "刚才出了点问题。" },
};

// Head metadata for a matched route, in the zh-CN default locale. Dynamic
// routes pass the data they rendered with.
export function getHead(route, data) {
  const base = {
    path: route.path,
    type: "website",
    description: pick(profile.description, "zh-CN"),
    image: "/shino/avatar.jpg",
  };
  const { slug, locale } = route.params;

  if (route.name === "home") return { ...base, title: `${SITE_NAME} · Shino's little corner` };
  if (route.name === "post") {
    const post = findPost(slug);
    const lang = locale ?? (post.markdown["zh-CN"] ? "zh-CN" : Object.keys(post.markdown)[0]);
    return {
      ...base,
      type: "article",
      title: post.title[lang],
      titleEn: post.title["en-US"],
      description: post.excerpt[lang],
      published: post.date,
      locale: lang,
    };
  }
  if (route.name === "project") {
    const project = findProject(slug);
    return { ...base, title: project.title, description: pick(project.summary, "zh-CN") };
  }
  if (route.name === "note" && data?.note) {
    const { note } = data;
    const text = plainText(note.body_zh, 120);
    return {
      ...base,
      type: "article",
      title: `随笔 · ${plainText(note.body_zh, 24)}`,
      titleEn: `Note · ${plainText(note.body_en || note.body_zh, 24)}`,
      description: text,
      published: note.created_at,
      image: note.images[0]?.url ?? base.image,
    };
  }
  return { ...base, ...(PAGES[route.name] ?? PAGES.error) };
}

// The server renders zh-CN; the client retitles the tab for English readers.
export function documentTitle(head, locale = "zh-CN") {
  if (head.title.startsWith(SITE_NAME)) return locale === "en-US" ? SITE_NAME_EN : head.title;
  if (locale === "en-US") return `${head.titleEn ?? head.title} — ${SITE_NAME_EN}`;
  return `${head.title} — ${SITE_NAME}`;
}
