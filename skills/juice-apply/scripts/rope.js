// harvestwright: bsky-verlet-rope https://bsky.app/profile/martijnfolmer.bsky.social/post/3mp2lcfr5ls2m tier - 2026-12-31
// Capes, scarves, tails, ropes, antennas for a 2D game: a chain of points that hangs from the character and swings by
// itself (P-08). It moves the same at 30 and at 240 frames a second, for the same path of the neck (wind is
// read once a frame). Copy this file into the game.
//
//   const cape = new Rope(player.x, player.y, { points: 8, length: 40 });
//   cape.update(dt, neck.x, neck.y, wind, 0);     // once a frame: seconds, where it hangs, sideways and upward push
//   ctx.fill(new Path2D(cape.ribbon(10, 18)));    // a cape 10 wide at the neck and 18 at the hem
//   cape.points(p => ...)                         // or draw it yourself: [x, y] from the neck to the tip
//
// How: Verlet points (each remembers where it was), links pulled back to their length. The usual sample code runs one
// step a frame, and then gravity, damping and stiffness all depend on the frame rate. Here time is cut into fixed steps,
// the neck is moved smoothly through them, and what is drawn lies between the last two steps.
// Written fresh; the prompt was a sample by @martijnfolmer (github.com/martijnfolmer/Folmer_godot_samples, MIT).

export class Rope {
  constructor(x, y, { points = 8, length = 40, gravity = 900, drag = 4, passes = 6, step = 1 / 120 } = {}) {
    if (!(points >= 2 && length > 0 && drag >= 0 && passes >= 1 && step > 0) || !Number.isFinite(x + y + points + length + gravity + drag + passes + step))
      throw new RangeError("Rope: bad position or option");
    this.n = Math.floor(points);
    this.link = length / (this.n - 1);
    Object.assign(this, { gravity, drag, passes: Math.floor(passes), step });
    this.p = new Float64Array(2 * this.n); // now
    this.q = new Float64Array(2 * this.n); // one step ago, for the speed
    this.o = new Float64Array(2 * this.n); // one step ago, for drawing
    this.reset(x, y);
  }

  // More points make it stiffer and shorter in its swing, unless `passes` grows with them (40 points: 60 passes).
  // Hang straight and still: at the start, after a teleport or a respawn.
  reset(x, y) {
    if (!Number.isFinite(x + y)) return;
    for (let i = 0; i < this.n; i++) {
      this.p[2 * i] = this.q[2 * i] = this.o[2 * i] = x;
      this.p[2 * i + 1] = this.q[2 * i + 1] = this.o[2 * i + 1] = y + i * this.link;
    }
    this.hx = x; this.hy = y; this.left = 0;
  }

  // dt in seconds; (x, y) is where it hangs now; pushX and pushY are extra pulls in pixels a second squared (wind; a
  // negative pushY lifts). A pause longer than a quarter of a second is cut short instead of being caught up.
  update(dt, x, y, pushX = 0, pushY = 0) {
    if (!(dt > 0) || !Number.isFinite(dt + x + y + pushX + pushY)) return;
    const h = this.step, had = this.left, all = had + Math.min(dt, 0.25), steps = Math.floor(all / h + 1e-9);
    const x0 = this.hx, y0 = this.hy, span = all - had;
    for (let k = 1; k <= steps; k++) {
      const u = Math.min(1, Math.max(0, (k * h - had) / span)); // where the neck was when this step ended
      this._step(x0 + (x - x0) * u, y0 + (y - y0) * u, pushX, this.gravity + pushY);
    }
    this.left = Math.max(0, all - steps * h);
    this.hx = x; this.hy = y;
  }

  _step(x, y, ax, ay) {
    const { p, q, n, link, step: h } = this, keep = Math.exp(-this.drag * h);
    this.o.set(p);
    q[0] = p[0]; q[1] = p[1]; p[0] = x; p[1] = y;
    for (let i = 1; i < n; i++) {
      const a = 2 * i, b = a + 1, vx = (p[a] - q[a]) * keep, vy = (p[b] - q[b]) * keep;
      q[a] = p[a]; q[b] = p[b];
      p[a] += vx + ax * h * h;
      p[b] += vy + ay * h * h;
    }
    for (let k = 0; k < this.passes; k++) for (let i = 1; i < n; i++) {
      const a = 2 * i - 2, dx = p[a + 2] - p[a], dy = p[a + 3] - p[a + 1], d = Math.hypot(dx, dy) || 1e-9;
      const f = (d - link) / d, near = i === 1 ? 0 : 0.5, far = 1 - near; // the neck does not give
      p[a] += dx * f * near; p[a + 1] += dy * f * near;
      p[a + 2] -= dx * f * far; p[a + 3] -= dy * f * far;
    }
    // A quick dash outruns the passes: what is still too long is pulled in from the neck down: no link gets more than 5 % too long.
    for (let i = 1; i < n; i++) {
      const a = 2 * i - 2, dx = p[a + 2] - p[a], dy = p[a + 3] - p[a + 1], d = Math.hypot(dx, dy);
      if (d > link * 1.05) {
        const f = link * 1.05 / d, nx = p[a] + dx * f, ny = p[a + 1] + dy * f;
        q[a + 2] += nx - p[a + 2]; q[a + 3] += ny - p[a + 3]; // moved, not thrown: the pull adds no speed
        p[a + 2] = nx; p[a + 3] = ny;
      }
    }
  }

  // The points to draw, neck first, as [x, y]; the first one is exactly where update() put it.
  points(each) {
    const { p, o, n } = this, u = this.left / this.step, out = [];
    const mx = this.hx - (o[0] + (p[0] - o[0]) * u), my = this.hy - (o[1] + (p[1] - o[1]) * u);
    for (let i = 0; i < n; i++) {
      const a = 2 * i, w = 1 - i / (n - 1);
      out.push([o[a] + (p[a] - o[a]) * u + mx * w, o[a + 1] + (p[a + 1] - o[a + 1]) * u + my * w]);
    }
    for (let i = 1; i < n; i++) { // fitting the neck may stretch it again, a teleport most of all
      const a = out[i - 1], b = out[i], dx = b[0] - a[0], dy = b[1] - a[1], f = this.link * 1.05 / Math.hypot(dx, dy);
      if (f < 1) { b[0] = a[0] + dx * f; b[1] = a[1] + dy * f; }
    }
    if (each) out.forEach(each);
    return out;
  }

  // An SVG path (for Path2D) around the chain, `top` wide at the neck and `hem` wide at the tip.
  ribbon(top, hem = top) {
    const c = this.points(), a = [], b = [];
    c.forEach(([x, y], i) => {
      const [x0, y0] = c[Math.max(0, i - 1)], [x1, y1] = c[Math.min(c.length - 1, i + 1)];
      const d = Math.hypot(x1 - x0, y1 - y0) || 1, w = (top + (hem - top) * i / (c.length - 1)) / 2;
      const nx = -(y1 - y0) / d * w, ny = (x1 - x0) / d * w;
      a.push((x + nx).toFixed(2) + " " + (y + ny).toFixed(2));
      b.push((x - nx).toFixed(2) + " " + (y - ny).toFixed(2));
    });
    return "M" + a.concat(b.reverse()).join("L") + "Z";
  }
}
