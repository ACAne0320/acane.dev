import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

// content/portfolio.json is edited by hand; project slugs become URLs.
test("content/portfolio.json has what the site reads", async () => {
  const data = JSON.parse(await readFile(new URL("../../content/portfolio.json", import.meta.url), "utf8"));
  const { profile, projects } = data;
  for (const key of ["name", "headline", "about", "contact"]) assert.ok(profile[key], `profile.${key}`);
  assert.ok(projects.length > 0);
  const slugs = new Set();
  for (const project of projects) {
    assert.match(project.slug, /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, `slug ${project.slug}`);
    assert.ok(!slugs.has(project.slug), `duplicate slug ${project.slug}`);
    slugs.add(project.slug);
    assert.ok(["creator", "contributor"].includes(project.relation), `${project.slug}.relation`);
  }
  assert.ok(profile.about.lead?.["zh-CN"], "profile.about.lead");
  for (const slug of [...profile.about.building, ...profile.about.contributing])
    assert.ok(slugs.has(slug), `about lists unknown project ${slug}`);
});
