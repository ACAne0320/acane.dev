// Repository content the site renders at build time. Personal data lives in
// content/portfolio.json, articles in content/blog. Notes, the timeline and
// everything else posted by bots live in D1 and come through the API.
import portfolio from "../../content/portfolio.json";
import { buildBlogPosts } from "./markdown.js";

const blogSources = import.meta.glob(
  ["/content/blog/*.md", "/content/blog/*/*.md", "!/content/blog/README.md", "!/content/blog/ARTICLE_TEMPLATE.md"],
  { eager: true, query: "?raw", import: "default" },
);

export const profile = portfolio.profile;
export const projects = portfolio.projects;
export const posts = buildBlogPosts(blogSources);

export function findPost(slug) {
  return posts.find((post) => post.slug === slug);
}

export function findProject(slug) {
  return projects.find((project) => project.slug === slug);
}

// Pick the requested locale, then zh-CN, then whatever exists.
export function pick(value, locale) {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return value;
  return value[locale] ?? value["zh-CN"] ?? value["en-US"] ?? Object.values(value)[0];
}
