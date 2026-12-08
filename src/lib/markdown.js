import { marked } from "marked";

const BLOG_PATH = /\/content\/blog\/([a-z0-9]+(?:[-_][a-z0-9]+)*)(?:\/(en-US|zh-CN))?\.md$/;

function parseScalar(value, path, lineNumber) {
  if (value.startsWith('"')) {
    try {
      return JSON.parse(value);
    } catch {
      throw new Error(`${path}:${lineNumber} contains an invalid quoted value`);
    }
  }
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  return value;
}

export function parseMarkdownDocument(source, path = "article.md", required = ["title", "date", "excerpt"]) {
  const normalized = source.replace(/\r\n?/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/);
  if (!match) throw new Error(`${path} must start with a --- frontmatter block`);

  const metadata = {};
  match[1].split("\n").forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const separator = trimmed.indexOf(":");
    if (separator < 1) throw new Error(`${path}:${index + 2} must use key: value syntax`);
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    if (!value) throw new Error(`${path}:${index + 2} is missing a value for ${key}`);
    metadata[key] = parseScalar(value, path, index + 2);
  });

  for (const field of required) {
    if (typeof metadata[field] !== "string" || !metadata[field].trim()) {
      throw new Error(`${path} is missing frontmatter field: ${field}`);
    }
  }

  return { metadata, body: match[2].trim() };
}

export function buildBlogPosts(files) {
  const posts = new Map();

  for (const [path, source] of Object.entries(files)) {
    const pathMatch = path.match(BLOG_PATH);
    if (!pathMatch) throw new Error(`Unexpected blog path: ${path}`);
    const [, slug, explicitLocale] = pathMatch;
    const locale = explicitLocale ?? "zh-CN";
    const { metadata, body } = parseMarkdownDocument(source, path);
    const post = posts.get(slug) ?? {
      slug,
      date: metadata.date,
      title: {},
      excerpt: {},
      markdown: {},
    };

    if (post.markdown[locale]) throw new Error(`Duplicate blog locale: ${slug}/${locale}`);
    if (post.date !== metadata.date) throw new Error(`All locales for ${slug} must use the same date`);
    post.title[locale] = metadata.title;
    post.excerpt[locale] = metadata.excerpt;
    post.markdown[locale] = body;
    posts.set(slug, post);
  }

  return [...posts.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function tokenizeMarkdown(source) {
  return marked.lexer(source, { gfm: true, breaks: false });
}
