import assert from "node:assert/strict";
import { test } from "node:test";
import { clamp, dragged } from "./useWindow.js";

const viewport = { width: 1200, height: 800 };
const start = { x: 100, y: 100, w: 600, h: 400, max: false };

test("dragging the bar moves; edges resize and keep the opposite edge", () => {
  assert.deepEqual(dragged(start, "move", 50, -20), { ...start, x: 150, y: 80 });
  assert.deepEqual(dragged(start, "se", 40, 30), { ...start, w: 640, h: 430 });
  // Dragging the left edge right shrinks the window; its right edge stays at 700.
  const west = dragged(start, "w", 100, 0);
  assert.equal(west.x + west.w, 700);
  assert.equal(west.w, 500);
});

test("windows never shrink below the minimum or leave the viewport", () => {
  const tiny = dragged(start, "nw", 500, 500);
  assert.deepEqual([tiny.w, tiny.h], [360, 220]);
  assert.equal(tiny.x + tiny.w, 700);
  assert.deepEqual(clamp({ ...start, x: -300, y: 900 }, viewport), { ...start, x: 8, y: 392 });
  assert.deepEqual(clamp({ ...start, w: 5000, h: 5000 }, viewport), { ...start, x: 8, y: 8, w: 1184, h: 784 });
});
