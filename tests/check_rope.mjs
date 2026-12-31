// Tests for juice-apply's rope.js. Run: node tests/check_rope.mjs
// harvestwright: bsky-verlet-rope https://bsky.app/profile/martijnfolmer.bsky.social/post/3mp2lcfr5ls2m tier - 2026-12-31
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../skills/juice-apply/scripts/rope.js", import.meta.url), "utf8");
const { Rope } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const paths = [(t) => [220 * Math.min(t, 1), 0], (t) => [90 * Math.sin(2.4 * t), -60 * Math.abs(Math.sin(3 * t))], (t) => [t < 0.3 ? 0 : Math.min(300, 2000 * (t - 0.3)), 0]];
const longest = (r) => { const c = r.points(); let m = 0; for (let i = 1; i < c.length; i++) m = Math.max(m, Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1])); return m; };

// the same swing at every frame rate, even or uneven
function tips(path, fps, uneven) {
  const r = new Rope(...path(0)), out = [];
  let t = 0, k = 0;
  for (const goal of [0.4, 0.8, 1.2, 1.6, 2]) {
    while (t < goal - 1e-9) {
      const dt = Math.min(goal - t, (uneven ? 0.5 + ((k++ * 0.618) % 1) : 1) / fps);
      t += dt;
      r.update(dt, ...path(t));
    }
    // 5 % of give, and what a neck at 2,000 px a second covers in one step, shared by the links
    assert.ok(longest(r) < r.link * 1.05 + 2000 / 120 / (r.n - 1) + 0.01, "a link of " + longest(r));
    out.push(r.points().at(-1));
  }
  return out;
}
for (const path of paths) {
  const want = tips(path, 240);
  for (const [fps, uneven] of [[30], [60], [75], [144], [60, true]])
    tips(path, fps, uneven).forEach(([x, y], i) => assert.ok(Math.hypot(x - want[i][0], y - want[i][1]) < 5, fps + " fps: " + Math.hypot(x - want[i][0], y - want[i][1])));
}

// hangs from exactly where it is held, comes to rest hanging down at its length
const r = new Rope(10, 20, { points: 6, length: 50 });
for (let k = 0; k < 7; k++) { r.update(1 / 77, 10 + 9 * k, 20 - 4 * k); assert.deepEqual(r.points()[0].map((v) => +v.toFixed(9)), [10 + 9 * k, 20 - 4 * k]); }
for (let k = 0; k < 600; k++) r.update(1 / 60, 0, 0);
const tip = r.points().at(-1);
assert.ok(Math.abs(tip[0]) < 0.5 && tip[1] > 49 && tip[1] < 54, "rest at " + tip);
for (let k = 0; k < 600; k++) r.update(1 / 60, 0, 0, 900, 0);
assert.ok(r.points().at(-1)[0] > 25, "wind pushes it aside");

// what is drawn keeps its length too, in a dash and in a teleport without reset; a bad reset changes nothing
{
  const s = new Rope(0, 0, { points: 8, length: 40 });
  const worst = () => { const c = s.points(); let m = 0; for (let i = 1; i < 8; i++) m = Math.max(m, Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]) / (40 / 7)); return m; };
  for (let k = 1; k < 40; k++) { s.update(1 / 144, k * 2000 / 144, 0); assert.ok(worst() < 1.0501); }
  s.update(1 / 144, 5000, 300);
  assert.ok(worst() < 1.0501);
  assert.deepEqual(s.points()[0], [5000, 300]);
  s.reset(NaN, 0); s.reset();
  assert.deepEqual(s.points()[0], [5000, 300]);
}
// a long pause is not caught up, a teleport is a reset, odd input changes nothing
const before = JSON.stringify(r.points());
for (const bad of [[0, 1, 1], [-1, 1, 1], [NaN, 1, 1], [0.01, NaN, 1], [0.01, 1, 1, Infinity]]) r.update(...bad);
assert.equal(JSON.stringify(r.points()), before);
r.update(1e6, 5, 5);
assert.ok(r.points().flat().every(Number.isFinite));
r.reset(1000, 1000);
assert.deepEqual(r.points()[5], [1000, 1050]);
for (const bad of [[NaN, 0], [0, 0, { points: 1 }], [0, 0, { length: 0 }], [0, 0, { step: 0 }], [0, 0, { gravity: Infinity }]]) assert.throws(() => new Rope(...bad), RangeError);

// the ribbon is one closed outline with the asked widths
const path = new Rope(0, 0, { points: 3, length: 20 }).ribbon(10, 18);
assert.equal(path, "M-5.00 0.00L-7.00 10.00L-9.00 20.00L9.00 20.00L7.00 10.00L5.00 0.00Z");
console.log("rope: all checks passed");
