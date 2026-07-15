import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validatePortfolioContent } from "./portfolio.js";

test("the editable portfolio JSON matches the runtime schema", async () => {
  const source = await readFile(new URL("../public/content/portfolio.json", import.meta.url), "utf8");
  const data = JSON.parse(source);
  assert.equal(validatePortfolioContent(data), data);
  assert.ok(data.projects.length > 0);
});

test("portfolio validation rejects duplicate slugs", () => {
  const data = {
    profile: { prompt: {}, about: {}, contact: [] },
    projects: [
      { slug: "same", relation: "creator" },
      { slug: "same", relation: "creator" },
    ],
  };
  assert.throws(() => validatePortfolioContent(data), /duplicate slug/);
});

test("portfolio validation requires an explicit project relation", () => {
  const data = {
    profile: { prompt: {}, about: {}, contact: [] },
    projects: [{ slug: "project", relation: "viewer" }],
  };
  assert.throws(() => validatePortfolioContent(data), /creator or contributor/);
});
