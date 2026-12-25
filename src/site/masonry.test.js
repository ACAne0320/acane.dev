import assert from "node:assert/strict";
import test from "node:test";
import { masonry } from "./masonry.js";

const portrait = { width: 1024, height: 1536 };
const landscape = { width: 1920, height: 1080 };
const laneHeight = (sizes, lane) => lane.reduce((sum, index) => sum + sizes[index].height / sizes[index].width, 0);

test("every picture lands in exactly one lane", () => {
  const sizes = [portrait, landscape, portrait, portrait, landscape];
  const lanes = masonry(sizes, 3);
  assert.equal(lanes.length, 3);
  assert.deepEqual(lanes.flat().sort(), [0, 1, 2, 3, 4]);
});

test("wide pictures fill the lanes the tall ones leave short", () => {
  const sizes = [portrait, landscape, portrait, portrait, landscape];
  assert.deepEqual(masonry(sizes, 3), [[0, 1], [2, 4], [3]]);
  const twoLanes = masonry(sizes, 2);
  const [a, b] = twoLanes.map((lane) => laneHeight(sizes, lane));
  assert.ok(Math.abs(a - b) <= 0.5, `lanes ${a} and ${b} should be close`);
});

test("a lane keeps its pictures in their original order", () => {
  const sizes = [landscape, portrait, landscape, portrait, landscape, landscape];
  for (const lane of masonry(sizes, 2)) assert.deepEqual(lane, [...lane].sort((x, y) => x - y));
});

test("more lanes than pictures leaves the extra lanes empty", () => {
  assert.deepEqual(masonry([portrait], 3), [[0], [], []]);
  assert.deepEqual(masonry([], 2), [[], []]);
});
