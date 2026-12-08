import test from "node:test";
import assert from "node:assert/strict";
import { DYNAMIC_ROUTES, legacyRedirect, listPaths, matchRoute, normalizePath } from "./router.js";

const content = {
  posts: [{ slug: "hello", markdown: { "zh-CN": "x", "en-US": "y" } }, { slug: "zh_only", markdown: { "zh-CN": "x" } }],
  projects: [{ slug: "tomoru" }],
};

test("paths are normalized to a trailing slash", () => {
  assert.equal(normalizePath("/blog"), "/blog/");
  assert.equal(normalizePath("/blog/hello?x=1#top"), "/blog/hello/");
  assert.equal(normalizePath("/feed.xml"), "/feed.xml");
});

test("static routes resolve only when the content exists", () => {
  assert.deepEqual(matchRoute("/blog/hello/en-US", content).params, { slug: "hello", locale: "en-US" });
  assert.equal(matchRoute("/blog/zh_only/en-US/", content).name, "not-found");
  assert.equal(matchRoute("/projects/tomoru/", content).name, "project");
  assert.equal(matchRoute("/projects/nope/", content).name, "not-found");
  assert.equal(matchRoute("/work/tomoru/", content).name, "not-found");
  assert.equal(matchRoute("/terminal/", content).name, "not-found");
});

test("dynamic routes: notes take ULIDs, data decides existence", () => {
  const note = matchRoute("/notes/01JEX3W7Q9M3V2T8K4N6P0R5SA/", content);
  assert.equal(note.name, "note");
  assert.equal(note.params.id, "01JEX3W7Q9M3V2T8K4N6P0R5SA");
  assert.equal(note.dynamic, true);
  assert.equal(matchRoute("/notes/2026-12-05-first/", content).name, "not-found");
  for (const name of ["home", "notes", "note", "links", "shino"]) assert.ok(DYNAMIC_ROUTES.has(name), name);
  assert.equal(matchRoute("/", content).dynamic, true);
  assert.equal(matchRoute("/about/", content).dynamic, false);
});

test("only static pages are prerendered", () => {
  const paths = listPaths(content);
  assert.ok(paths.includes("/blog/hello/en-US/"));
  assert.ok(paths.includes("/projects/tomoru/"));
  assert.ok(!paths.includes("/"));
  assert.ok(!paths.some((path) => path.startsWith("/notes")));
  assert.equal(new Set(paths).size, paths.length);
});

test("terminal-era links redirect to real pages", () => {
  assert.equal(legacyRedirect("/post/hello/"), "/blog/hello/");
  assert.equal(legacyRedirect("/", "#blog/hello"), "/blog/hello/");
  assert.equal(legacyRedirect("/", "#projects/tomoru"), "/projects/tomoru/");
  assert.equal(legacyRedirect("/", "#contact"), "/about/");
  assert.equal(legacyRedirect("/blog/", "#blog/hello"), null);
});
