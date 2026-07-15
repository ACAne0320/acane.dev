import { access, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "cheerio";
import TurndownService from "turndown";
import turndownPluginGfm from "turndown-plugin-gfm";

const { gfm } = turndownPluginGfm;
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contentRoot = path.join(projectRoot, "content", "blog");
const assetRoot = path.join(projectRoot, "public", "blog-assets");
const legacyRoot = process.argv[2] ? path.resolve(process.argv[2]) : null;
const force = process.argv.includes("--force");

if (!legacyRoot) {
  console.error("Usage: npm run content:import-legacy -- /path/to/generated-hugo-site [--force]");
  process.exitCode = 1;
} else {
  await importLegacyBlog(legacyRoot);
}

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function normalizedText(value = "") {
  return value.replace(/\s+/g, " ").trim();
}

function excerptFrom(value = "") {
  const text = normalizedText(value);
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
}

function jsonScalar(value) {
  return JSON.stringify(String(value));
}

function localAssetPath(src, sourceRoot) {
  try {
    const url = new URL(src, "https://blog.nyaashino.com/");
    if (url.hostname !== "blog.nyaashino.com") return null;
    return path.join(sourceRoot, decodeURIComponent(url.pathname).replace(/^\/+/, ""));
  } catch {
    return null;
  }
}

function legacyPostSlug(href = "") {
  try {
    const url = new URL(href, "https://blog.nyaashino.com/");
    const match = url.pathname.match(/^\/post\/([a-z0-9]+(?:[-_][a-z0-9]+)*)\/?$/i);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

async function importLegacyBlog(sourceRoot) {
  const feedPath = path.join(sourceRoot, "index.xml");
  if (!(await exists(feedPath))) throw new Error(`Legacy feed not found: ${feedPath}`);

  const feed = load(await readFile(feedPath, "utf8"), { xmlMode: true });
  const items = feed("channel > item").toArray();
  let imported = 0;

  for (const item of items) {
    const node = feed(item);
    const sourceUrl = node.find("link").first().text().trim();
    const slug = legacyPostSlug(sourceUrl);
    if (!slug) continue;

    const pagePath = path.join(sourceRoot, "post", slug, "index.html");
    if (!(await exists(pagePath))) {
      console.warn(`Skipping ${slug}: ${pagePath} does not exist`);
      continue;
    }

    const outputDirectory = path.join(contentRoot, slug);
    const outputPath = path.join(outputDirectory, "zh-CN.md");
    if (!force && (await exists(outputPath))) {
      console.warn(`Skipping ${slug}: ${outputPath} already exists (pass --force to replace it)`);
      continue;
    }

    const page = load(await readFile(pagePath, "utf8"));
    const article = page(".post-content").first();
    if (!article.length) {
      console.warn(`Skipping ${slug}: .post-content was not found`);
      continue;
    }

    article.find("script, style, .anchor, [hidden]").remove();
    article.find("pre").each((_, element) => {
      const pre = page(element);
      const code = pre.find("code").first();
      if (!code.length) return;
      const language = (code.attr("data-lang") || code.attr("class")?.match(/language-([\w+-]+)/)?.[1] || "")
        .replace(/[^\w+-]/g, "");
      const source = code.text();
      pre.empty();
      const replacement = page("<code></code>").text(source);
      if (language) replacement.attr("class", `language-${language}`);
      pre.append(replacement);
    });

    for (const element of article.find("img").toArray()) {
      const image = page(element);
      const src = image.attr("src");
      if (!src) continue;
      const sourcePath = localAssetPath(src, sourceRoot);
      let fileName = "";
      let remoteBytes = null;
      if (sourcePath && (await exists(sourcePath))) {
        fileName = path.basename(sourcePath).replace(/\s+/g, "-");
      } else {
        try {
          const remoteUrl = new URL(src);
          if (!remoteUrl.protocol.startsWith("http")) continue;
          fileName = path.basename(decodeURIComponent(remoteUrl.pathname)).replace(/\s+/g, "-");
          const response = await fetch(remoteUrl);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          remoteBytes = new Uint8Array(await response.arrayBuffer());
        } catch (error) {
          console.warn(`Keeping remote image for ${slug}: ${src} (${error.message})`);
          continue;
        }
      }

      if (!fileName) continue;
      const outputAssetDirectory = path.join(assetRoot, slug);
      await mkdir(outputAssetDirectory, { recursive: true });
      const outputAssetPath = path.join(outputAssetDirectory, fileName);
      if (remoteBytes) await writeFile(outputAssetPath, remoteBytes);
      else await copyFile(sourcePath, outputAssetPath);
      image.attr("src", `/blog-assets/${slug}/${encodeURIComponent(fileName)}`);
    }

    article.find("a[href]").each((_, element) => {
      const anchor = page(element);
      const linkedPost = legacyPostSlug(anchor.attr("href"));
      if (linkedPost) anchor.attr("href", `/#blog/${linkedPost}`);
    });

    const turndown = new TurndownService({
      bulletListMarker: "-",
      codeBlockStyle: "fenced",
      emDelimiter: "*",
      headingStyle: "atx",
    });
    turndown.use(gfm);

    const title = node.find("title").first().text().trim() || page(".post-title").first().text().trim();
    const date = new Date(node.find("pubDate").first().text().trim()).toISOString().slice(0, 10);
    const excerpt = excerptFrom(article.find("p").first().text() || page('meta[name="description"]').attr("content"));
    const body = turndown.turndown(article.html() || "").trim();
    const document = [
      "---",
      `title: ${jsonScalar(title)}`,
      `date: ${jsonScalar(date)}`,
      `excerpt: ${jsonScalar(excerpt)}`,
      `source: ${jsonScalar(sourceUrl)}`,
      "---",
      "",
      body,
      "",
    ].join("\n");

    await mkdir(outputDirectory, { recursive: true });
    await writeFile(outputPath, document, "utf8");
    imported += 1;
    console.log(`Imported ${slug} -> ${path.relative(projectRoot, outputPath)}`);
  }

  console.log(`Imported ${imported} published post${imported === 1 ? "" : "s"}.`);
}
