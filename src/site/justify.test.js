import assert from "node:assert/strict";
import test from "node:test";
import { justify, rowHeight } from "./justify.js";

const WIDE = { width: 600, gap: 10, height: 220, minWidth: 110 };
const NARROW = { width: 358, gap: 10, height: 200, minWidth: 100 };
const size = (width, height) => ({ width, height });
const portrait = size(1024, 1536);
const landscape = size(1920, 1080);
const MIXES = [
  [portrait, landscape, portrait, portrait, landscape],
  [portrait, portrait, portrait, portrait],
  [portrait, size(1, 1), landscape, size(21, 9), size(4, 1), portrait, size(2, 5), portrait, size(9, 16), size(4, 3), landscape],
  [size(3, 4), size(3, 1), size(1, 1), size(1, 3), size(3, 2)],
  [portrait],
  [size(2, 5), size(4, 1)],
];

test("every picture is placed exactly once", () => {
  for (const sizes of MIXES)
    for (const fit of [WIDE, NARROW])
      assert.deepEqual(justify(sizes, fit).flat().sort((a, b) => a - b), sizes.map((_, index) => index));
});

test("a row of pictures at its own height fills the width exactly", () => {
  const ratios = [2 / 3, 16 / 9, 1];
  const height = rowHeight(ratios, 600, 10);
  assert.equal(Math.round(ratios.reduce((sum, ratio) => sum + ratio * height, 0) + 2 * 10), 600);
});

test("rows stay near the wanted height for the real gallery", () => {
  for (const sizes of MIXES.slice(0, 2))
    for (const fit of [WIDE, NARROW])
      for (const row of justify(sizes, fit)) {
        const height = rowHeight(row.map((index) => sizes[index].width / sizes[index].height), fit.width, fit.gap);
        assert.ok(height > fit.height * 0.6 && height < fit.height * 1.4, `row height ${height}`);
      }
});

test("phones get the reference sheets two to a row", () => {
  assert.deepEqual(justify(MIXES[1], NARROW), [[0, 1], [2, 3]]);
  assert.deepEqual(justify(MIXES[1], WIDE), [[0, 1, 2, 3]]);
});

test("a picture alone in its row takes the whole row", () => {
  assert.deepEqual(justify([portrait], WIDE), [[0]]);
  assert.equal(rowHeight([2 / 3], 600, 10), 900);
});
