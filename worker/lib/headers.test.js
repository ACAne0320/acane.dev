import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PAGE_HEADERS } from "./headers.js";

test("Worker-rendered pages send the same security headers as static pages", () => {
  const file = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");
  const block = file.split(/\n(?=\S)/).find((section) => section.startsWith("/*\n"));
  const fromFile = Object.fromEntries(
    block.split("\n").slice(1).filter(Boolean).map((line) => line.trim().split(/:\s(.+)/).slice(0, 2)),
  );
  assert.deepEqual(fromFile, PAGE_HEADERS);
});
