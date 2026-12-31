// Tests for juice-apply's paint_layer.js. Run: node tests/check_paint_layer.mjs
// harvestwright: bsky-paint-layer https://bsky.app/profile/badpantssituation.bsky.social/post/3mc3boln6xc2d tier - 2026-12-31
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../skills/juice-apply/scripts/paint_layer.js", import.meta.url), "utf8");
const { PaintLayer } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const count = (p) => { let n = 0; for (const c of p.chunks.values()) for (const v of c.px) if (v) n++; return n; };
let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return (seed / 2147483648) * n; };

// the ledger equals the pixels after any mix of painting and soaking, over chunk borders and level edges
for (const scale of [1, 2, 3]) {
  const p = new PaintLayer(700, 500, { scale, chunk: 64 });
  let sum = 0;
  for (let k = 0; k < 600; k++) {
    const x = rnd(760) - 30, y = rnd(560) - 30;
    sum += k % 3 ? p.stamp(x, y, rnd(14), rnd(0xffffff) | 0) : -p.soak(x, y, rnd(40), k % 2 ? rnd(50) : Infinity);
  }
  assert.equal(p.covered, sum);
  assert.equal(p.covered, count(p));
}

// a brute force disc agrees
const q = new PaintLayer(100, 100, { chunk: 32 });
let want = 0;
for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) want += (x + 0.5 - 33.3) ** 2 + (y + 0.5 - 60.1) ** 2 <= 17.2 ** 2;
assert.equal(q.stamp(33.3, 60.1, 17.2, 0xff0000), want);
assert.equal(q.stamp(33.3, 60.1, 17.2, 0x00ff00), 0); // painting over is not new
assert.equal(q.share(33.3, 60.1, 10), 1);
assert.equal(q.share(90, 10, 5), 0);

// soaking: capped, spread over the disc, whole at the end, nothing from an untouched chunk
assert.equal(q.soak(33.3, 60.1, 17.2, 100), 100);
const rows = new Set();
for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) {
  const c = q.chunks.get(Math.floor(y / 32) * q.cols + Math.floor(x / 32));
  if ((x + 0.5 - 33.3) ** 2 + (y + 0.5 - 60.1) ** 2 <= 17.2 ** 2 && !c.px[(y % 32) * 32 + (x % 32)]) rows.add(y);
}
assert.ok(rows.size > 25, "a capped soak thins the whole disc, not its first rows: " + rows.size);
assert.equal(q.soak(33.3, 60.1, 17.2), want - 100);
assert.equal(q.covered, 0);
const before = q.chunks.size;
assert.equal(q.soak(95, 5, 3) + q.share(95, 5, 3), 0);
assert.equal(q.chunks.size, before);

// odd input does nothing; a drop smaller than a pixel still lands
for (const bad of [[NaN, 5, 3], [5, Infinity, 3], [-50, -50, 3]]) assert.equal(q.stamp(...bad, 1), 0);
assert.equal(q.soak(5, 5, 3, 0) + q.soak(5, 5, 3, -4) + q.soak(5, 5, 3, NaN) + q.soak(5, 5, NaN), 0);
assert.ok(q.stamp(5.5, 5.5, 0, 0x000000) >= 1); // black is paint too
for (const bad of [[0, 10], [Infinity, 5], [100, 100, { scale: Infinity }], [100, 100, { chunk: 4 }]]) assert.throws(() => new PaintLayer(...bad), RangeError);
assert.throws(() => q.stamp(50, 50, 3, "#b01020"), TypeError);
const tiny = new PaintLayer(50, 50);
for (let k = 0; k < 200; k++) { const x = rnd(50), y = rnd(50); tiny.stamp(x, y, 0.2, 0xff); tiny.soak(x, y, 0.2); assert.equal(tiny.covered, 0); }

// draw: only chunks on screen, only the changed box, and nothing uploaded twice
const ups = [], put = [];
globalThis.ImageData = class { constructor(data, w, h) { Object.assign(this, { data, width: w, height: h }); } };
const makeCanvas = () => ({ getContext: () => ({ putImageData: (...a) => ups.push(a.slice(3)) }) });
const d = new PaintLayer(1000, 1000, { chunk: 100, makeCanvas });
d.stamp(50.5, 50.5, 2, 0xb01020); d.stamp(950, 950, 2, 0xb01020);
const ctx = { drawImage: (...a) => put.push(a.slice(1)) };
assert.equal(d.draw(ctx, 0, 0, 320, 200), 1);
assert.deepEqual(ups, [[48, 48, 5, 5]]);
assert.equal(d.draw(ctx, 10.4, 0, 320, 200), 1);
assert.equal(ups.length, 1);
assert.deepEqual(put[1], [-10, 0, 100, 100]);
assert.equal(d.chunks.get(0).px[50 * 100 + 50], 0xff2010b0); // RGBA bytes b0 10 20 ff
assert.equal(d.draw(ctx, -500, -500, 100, 100) + d.draw(ctx, 5000, 5000, 100, 100), 0);
// a tiny disc is asked about where it was painted
{
  const t = new PaintLayer(100, 100, { makeCanvas });
  assert.ok(t.stamp(50, 50, 0.3, 1) >= 1);
  assert.ok(t.share(50, 50, 0.3) > 0);
}
// mirrored: the picture must be mirrored too, so the context's own transform does the work
{
  const t = new PaintLayer(100, 100, { makeCanvas }), seen = [];
  t.stamp(50, 50, 4, 1);
  t.draw({ getTransform: () => ({ a: -1, b: 0, c: 0, d: 1, e: 100, f: 0 }), setTransform: () => assert.fail("transform replaced"),
    save() {}, restore() {}, drawImage: (...a) => seen.push(a.slice(1)) }, 0, 0, 100, 100);
  assert.deepEqual(seen, [[0, 0, 256, 256]]);
}
// zoomed: neighbours share their edge on whole screen pixels, and the transform is put back
for (const zoom of [1.25, 1.5, 0.7]) for (const scale of [1, 1.3]) {
  const z = new PaintLayer(1000, 1000, { chunk: 100, scale, makeCanvas }), at = [], calls = [];
  for (let x = 50; x < 600; x += 50) z.stamp(x, 50, 3, 1);
  z.draw({ getTransform: () => ({ a: zoom, b: 0, c: 0, d: zoom, e: 3.3, f: 0 }), save: () => calls.push("save"), restore: () => calls.push("restore"),
    setTransform: (...a) => calls.push(a.join()), drawImage: (_, x, y, w, h) => at.push([x, x + w, y, h]) }, 7.7, 0, 500, 100);
  assert.ok(at.length > 2 && at.flat().every(Number.isInteger));
  for (let i = 1; i < at.length; i++) assert.equal(at[i][0], at[i - 1][1]);
  assert.deepEqual(calls, ["save", "1,0,0,1,0,0", "restore"]);
}
d.clear();
assert.equal(d.covered + d.chunks.size, 0);
console.log("paint_layer: all checks passed");
