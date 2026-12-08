import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { matchRoute, ROUTES } from "./router.js";

const spec = JSON.parse(readFileSync(new URL("../../skill/openapi.json", import.meta.url), "utf8"));

test("router and openapi.json describe the same endpoints", () => {
  const fromRouter = ROUTES.map(([method, path]) => `${method} ${path.replace(/:(\w+)/g, "{$1}")}`).sort();
  const fromSpec = Object.entries(spec.paths)
    .flatMap(([path, item]) =>
      Object.keys(item)
        .filter((key) => key !== "parameters")
        .map((method) => `${method.toUpperCase()} ${path}`),
    )
    .sort();
  assert.deepEqual(fromRouter, fromSpec);
});

test("public routes are exactly the ones openapi marks as needing no auth", () => {
  for (const [method, path, , options = {}] of ROUTES) {
    const op = spec.paths[path.replace(/:(\w+)/g, "{$1}")][method.toLowerCase()];
    assert.equal(
      Boolean(options.public || options.open),
      Array.isArray(op.security) && op.security.length === 0,
      `${method} ${path}`,
    );
  }
});

test("every $ref in openapi.json resolves", () => {
  const refs = JSON.stringify(spec).match(/"\$ref":"[^"]+"/g) ?? [];
  for (const raw of refs) {
    const pointer = raw.slice(8, -1).replace(/^#\//, "").split("/");
    let node = spec;
    for (const part of pointer) node = node?.[part];
    assert.ok(node, raw);
  }
});

test("matchRoute: params, trailing slash, wrong method", () => {
  const found = matchRoute("PATCH", "/api/v1/notes/01ABC/");
  assert.equal(found.params.id, "01ABC");
  assert.equal(matchRoute("PUT", "/api/v1/notes/01ABC").methodNotAllowed, true);
  assert.equal(matchRoute("GET", "/api/v1/nope"), null);
});
