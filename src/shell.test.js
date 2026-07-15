import test from "node:test";
import assert from "node:assert/strict";
import {
  canonicalCommand,
  canonicalLocale,
  commonPrefix,
  completeInput,
  getCompletions,
  tokenize,
} from "./shell.js";

test("tokenize preserves quoted arguments", () => {
  assert.deepEqual(tokenize('echo "hello world"'), ["echo", "hello world"]);
});

test("localized command aliases map to canonical commands", () => {
  assert.equal(canonicalCommand("项目"), "projects");
  assert.equal(canonicalCommand("ヘルプ"), "help");
});

test("locale aliases resolve to supported locale ids", () => {
  assert.equal(canonicalLocale("中文"), "zh-CN");
  assert.equal(canonicalLocale("ja"), "ja-JP");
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

test("completion finds the shared prefix", () => {
  assert.equal(commonPrefix(["contact", "continue", "content"]), "cont");
});
