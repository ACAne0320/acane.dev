import assert from "node:assert/strict";
import { test } from "node:test";
import { commonPrefix, completeInput, getCompletions, parseOptions, restOf, suggest, tokenize } from "./shell.js";

test("tokenize keeps quoted arguments together", () => {
  assert.deepEqual(tokenize('status 🍵 "在赶 deadline" --for today'), ["status", "🍵", "在赶 deadline", "--for", "today"]);
  assert.deepEqual(tokenize("echo 'a b'  c"), ["echo", "a b", "c"]);
  assert.deepEqual(tokenize('echo "'), ["echo", '"']);
});

test("restOf keeps the text as typed", () => {
  assert.equal(restOf("  note  把 Tomoru 的断句   重写了  "), "把 Tomoru 的断句   重写了");
  assert.equal(restOf("note"), "");
});

test("parseOptions pulls out known --options only", () => {
  const { options, rest } = parseOptions(["🍵", "在赶", "--for", "today", "--x", "y"], ["for", "mood"]);
  assert.deepEqual(options, { for: "today" });
  assert.deepEqual(rest, ["🍵", "在赶", "--x", "y"]);
});

test("Tab completion at each position", () => {
  const pool = (command, index) => (index === 0 ? ["play", "pause", "projects"] : command === "cd" ? ["projects", "blog"] : []);
  assert.deepEqual(getCompletions("pla", pool).candidates, ["play"]);
  assert.deepEqual(getCompletions("p", pool).candidates, ["pause", "play", "projects"]);
  assert.deepEqual(getCompletions("cd ", pool), { candidates: ["blog", "projects"], current: "", argumentIndex: 1 });
  assert.equal(completeInput("cd pro", "projects"), "cd projects");
  assert.equal(commonPrefix(["pause", "play"]), "p");
});

test("typos suggest the nearest command", () => {
  const names = ["help", "login", "logout", "now", "play"];
  assert.equal(suggest("hlep", names), "help");
  assert.equal(suggest("lgoin", names), "login");
  assert.equal(suggest("xyzzy", names), null);
});
