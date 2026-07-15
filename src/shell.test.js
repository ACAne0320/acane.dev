import test from "node:test";
import assert from "node:assert/strict";
import {
  canonicalCommand,
  canonicalLocale,
  commonPrefix,
  completeInput,
  getCompletions,
  resolveContentItem,
  tokenize,
} from "./shell.js";

test("tokenize preserves quoted arguments", () => {
  assert.deepEqual(tokenize('echo "hello world"'), ["echo", "hello world"]);
});

test("localized command aliases map to canonical commands", () => {
  assert.equal(canonicalCommand("项目"), "project");
  assert.equal(canonicalCommand("帮助"), "help");
});

test("locale aliases resolve to supported locale ids", () => {
  assert.equal(canonicalLocale("中文"), "zh-CN");
  assert.equal(canonicalLocale("en"), "en-US");
  assert.equal(canonicalLocale("ja"), null);
});

test("Tab completion includes command arguments", () => {
  assert.deepEqual(getCompletions("open pro", "en-US").candidates, ["projects"]);
  assert.equal(completeInput("open pro", "projects"), "open projects");
});

test("content-backed paths are available to Tab completion", () => {
  const portfolio = {
    projects: [{ slug: "openbbq" }],
    posts: [{ slug: "agent-harnesses" }],
  };
  assert.deepEqual(getCompletions("cat projects/op", "en-US", portfolio).candidates, ["projects/openbbq"]);
  assert.deepEqual(getCompletions("cat blog/agent", "en-US", portfolio).candidates, ["blog/agent-harnesses"]);
});

test("direct content commands complete indexes and slugs", () => {
  const portfolio = {
    projects: [{ slug: "openbbq" }, { slug: "ncmp" }],
    posts: [{ slug: "try_open_source" }, { slug: "2024_review" }],
  };
  assert.deepEqual(getCompletions("project op", "en-US", portfolio).candidates, ["openbbq"]);
  assert.deepEqual(getCompletions("blog 2", "en-US", portfolio).candidates, ["2"]);
  assert.deepEqual(getCompletions("blog ", "en-US", portfolio).candidates, [
    "1",
    "2",
    "2024_review",
    "try_open_source",
  ]);
});

test("content selectors resolve by number, slug, or localized title", () => {
  const items = [
    { slug: "try_open_source", title: { "en-US": "Try Open Source", "zh-CN": "尝试开源" } },
    { slug: "2024_review", title: { "en-US": "2024 Review", "zh-CN": "2024 年终总结" } },
  ];
  assert.equal(resolveContentItem(items, "1", "zh-CN")?.slug, "try_open_source");
  assert.equal(resolveContentItem(items, "2024_review", "en-US")?.slug, "2024_review");
  assert.equal(resolveContentItem(items, "尝试开源", "zh-CN")?.slug, "try_open_source");
  assert.equal(resolveContentItem(items, "Try Open Source", "en-US")?.slug, "try_open_source");
});

test("completion finds the shared prefix", () => {
  assert.equal(commonPrefix(["contact", "continue", "content"]), "cont");
});
