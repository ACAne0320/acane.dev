import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { buildBlogPosts, parseMarkdownDocument, tokenizeMarkdown } from "./markdown.js";

test("Markdown frontmatter preserves quoted values containing colons", () => {
  const document = parseMarkdownDocument(`---\ntitle: "CLI: one job"\ndate: "2026-07-15"\nexcerpt: "A focused tool."\n---\n\n## Body`);
  assert.equal(document.metadata.title, "CLI: one job");
  assert.equal(document.body, "## Body");
});

test("Markdown lexer exposes terminal-renderable block tokens", () => {
  const tokens = tokenizeMarkdown("## Heading\n\n- **item**\n\n> quote\n\n```js\nconst ok = true;\n```\n");
  assert.deepEqual(tokens.map((token) => token.type), ["heading", "space", "list", "space", "blockquote", "space", "code"]);
});

test("the blog directory builds an index from single-language or translated posts", async () => {
  const root = new URL("../../content/blog/", import.meta.url);
  const rootFiles = (await readdir(root, { withFileTypes: true })).filter(
    (entry) => entry.isFile() && entry.name.endsWith(".md") && !["README.md", "ARTICLE_TEMPLATE.md"].includes(entry.name),
  );
  const directories = (await readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory());
  const sources = {};

  for (const file of rootFiles) {
    sources[`/content/blog/${file.name}`] = await readFile(new URL(file.name, root), "utf8");
  }

  for (const directory of directories) {
    const articleRoot = new URL(`${directory.name}/`, root);
    const files = (await readdir(articleRoot, { withFileTypes: true })).filter(
      (entry) => entry.isFile() && entry.name.endsWith(".md"),
    );
    for (const file of files) {
      sources[`/content/blog/${directory.name}/${file.name}`] = await readFile(new URL(file.name, articleRoot), "utf8");
    }
  }

  const posts = buildBlogPosts(sources);
  assert.equal(posts.length, 4);
  assert.equal(posts[0].slug, "try_open_source");
  assert.ok(posts.every((post) => Object.keys(post.markdown).length >= 1));
  assert.ok(posts.every((post) => post.markdown["zh-CN"]));
});

test("a post does not require an English translation", () => {
  const posts = buildBlogPosts({
    "/content/blog/zh_only.md": `---\ntitle: "中文文章"\ndate: "2026-07-15"\nexcerpt: "仅提供中文也可以发布。"\n---\n\n正文`,
  });
  assert.equal(posts[0].slug, "zh_only");
  assert.equal(posts[0].markdown["zh-CN"], "正文");
});

