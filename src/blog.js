import { buildBlogPosts } from "./markdown.js";

const sources = import.meta.glob([
  "/content/blog/*.md",
  "/content/blog/*/*.md",
  "!/content/blog/README.md",
  "!/content/blog/ARTICLE_TEMPLATE.md",
], {
  eager: true,
  query: "?raw",
  import: "default",
});

let posts = [];
let loadError = null;

try {
  posts = buildBlogPosts(sources);
} catch (error) {
  loadError = error;
}

export function getBlogPosts() {
  if (loadError) throw loadError;
  return posts;
}
