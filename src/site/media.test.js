import assert from "node:assert/strict";
import test from "node:test";
import { resized, sized } from "./media.js";

const R2 = "https://r2.acane.dev/img/01abc.png";

test("pictures in the R2 bucket are resized at the edge", () => {
  assert.equal(resized(R2, 320), `/cdn-cgi/image/width=320,fit=scale-down,format=auto,onerror=redirect/${R2}`);
  assert.deepEqual(sized(R2, 320), {
    src: resized(R2, 320),
    srcSet: `${resized(R2, 320)} 1x, ${resized(R2, 640)} 2x`,
  });
});

test("other pictures are used as they are", () => {
  for (const url of [
    "/shino/looks/jk.webp",
    "http://localhost:8787/api/dev-media/img/01abc.png",
    "https://i.ytimg.com/vi/x/hqdefault.jpg",
    undefined,
  ]) {
    assert.equal(resized(url, 320), url);
    assert.deepEqual(sized(url, 320), { src: url });
  }
});
