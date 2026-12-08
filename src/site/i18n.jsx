import { pick } from "../lib/content.js";

// Renders both locales; CSS hides the inactive one (see .l-zh / .l-en).
export function T({ zh, en, as: Tag = "span", className }) {
  if (en == null || en === zh) return Tag === "span" && !className ? zh : <Tag className={className}>{zh}</Tag>;
  return (
    <>
      <Tag className={className ? `${className} l-zh` : "l-zh"} lang="zh-CN">{zh}</Tag>
      <Tag className={className ? `${className} l-en` : "l-en"} lang="en-US">{en}</Tag>
    </>
  );
}

// Same as <T>, for localized content objects like { "zh-CN": "…", "en-US": "…" }.
export function L({ value, as, className }) {
  if (value == null || typeof value !== "object") return value ?? null;
  return <T zh={pick(value, "zh-CN")} en={pick(value, "en-US")} as={as} className={className} />;
}

export const text = (zh, en) => ({ "zh-CN": zh, "en-US": en });

export const COPY = {
  siteName: text("诗浓的小角落", "Shino's little corner"),
  nav: {
    blog: text("文章", "Writing"),
    projects: text("项目", "Projects"),
  },
};
