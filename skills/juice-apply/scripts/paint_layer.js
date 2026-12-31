// harvestwright: bsky-paint-layer https://bsky.app/profile/badpantssituation.bsky.social/post/3mc3boln6xc2d tier - 2026-12-31
// Marks that never fade (blood, paint, scorch, snow tracks) for a 2D canvas game: one pixel map as large as the level,
// painted once, instead of a list of marks drawn again every frame. The picture costs the same after ten marks as after
// a hundred thousand. Paint can be sucked up again, and every pixel is counted. Copy this file into the game.
//
//   const paint = new PaintLayer(levelWidth, levelHeight);
//   paint.stamp(x, y, 3, 0xb01020);                    // a drop lands: returns the pixels newly covered
//   paint.draw(ctx, camera.x, camera.y, viewW, viewH);  // once a frame, after the floor and before the actors
//   const got = paint.soak(player.x, player.y, 24, 200); // suck up at most 200 pixels: returns how many
//   paint.covered                                      // pixels covered now, always exact
//
// Written fresh from a description in words by @badpantssituation (Hematic), who does this on the GPU for a whole map.
// Memory: 4 bytes a pixel for each touched chunk, twice when drawn. A 4096 x 4096 level painted all over takes 128 MB,
// so give a large level a `scale` (2 = one paint pixel for 2 x 2 level pixels, a quarter of the memory).

export class PaintLayer {
  constructor(width, height, { scale = 1, chunk = 256, makeCanvas } = {}) {
    if (!(width > 0 && height > 0 && scale > 0 && chunk >= 8 && Number.isFinite(width + height + scale + chunk))) throw new RangeError("PaintLayer: bad size, scale or chunk");
    this.scale = scale;
    this.w = Math.ceil(width / scale);
    this.h = Math.ceil(height / scale);
    this.chunk = Math.floor(chunk);
    this.cols = Math.ceil(this.w / this.chunk);
    this.chunks = new Map(); // key -> { px: Uint32Array, canvas, ctx, image, x0, y0, x1, y1 } (the dirty box)
    this.covered = 0;
    this.makeCanvas = makeCanvas || ((n) => (typeof OffscreenCanvas === "function" ? new OffscreenCanvas(n, n)
      : Object.assign(document.createElement("canvas"), { width: n, height: n })));
  }

  // Calls visit(chunk, index) for each paint pixel whose middle lies in the disc; true means the pixel changed.
  // Returns how many pixels of the level the disc holds. Without `make`, untouched chunks are stepped over.
  _disc(x, y, r, make, visit) {
    x /= this.scale; y /= this.scale; r /= this.scale;
    if (!(r > 0) || !Number.isFinite(x + y + r)) return 0;
    const n = this.chunk, y0 = Math.max(0, Math.ceil(y - r - 0.5)), y1 = Math.min(this.h - 1, Math.floor(y + r - 0.5));
    let all = 0;
    for (let py = y0; py <= y1; py++) {
      const dy = py + 0.5 - y, half = Math.sqrt(Math.max(0, r * r - dy * dy));
      const x0 = Math.max(0, Math.ceil(x - half - 0.5)), x1 = Math.min(this.w - 1, Math.floor(x + half - 0.5));
      all += Math.max(0, x1 - x0 + 1);
      for (let px = x0; px <= x1; px++) {
        const key = Math.floor(py / n) * this.cols + Math.floor(px / n);
        let c = this.chunks.get(key);
        if (!c) {
          if (!make) { px = (Math.floor(px / n) + 1) * n - 1; continue; }
          c = { px: new Uint32Array(n * n), canvas: null, x0: n, y0: n, x1: -1, y1: -1 };
          this.chunks.set(key, c);
        }
        const cx = px % n, cy = py % n;
        if (visit(c, cy * n + cx)) this._dirty(c, cx, cy);
      }
    }
    return all;
  }

  _dirty(c, cx, cy) {
    if (cx < c.x0) c.x0 = cx;
    if (cx > c.x1) c.x1 = cx;
    if (cy < c.y0) c.y0 = cy;
    if (cy > c.y1) c.y1 = cy;
  }

  // Paint a disc in the colour 0xRRGGBB; a tiny radius still lands on the pixel under it. Returns the pixels newly covered.
  stamp(x, y, r, rgb) {
    if (!Number.isInteger(rgb)) throw new TypeError("PaintLayer: the colour is a number like 0xb01020, not " + rgb);
    const v = (0xff000000 | ((rgb & 255) << 16) | (rgb & 0xff00) | ((rgb >> 16) & 255)) >>> 0; // little endian RGBA
    let fresh = 0;
    this._disc(x, y, Math.max(r, this.scale * 0.71), true, (c, i) => {
      if (c.px[i] === v) return false;
      if (!c.px[i]) fresh++;
      c.px[i] = v;
      return true;
    });
    this.covered += fresh;
    return fresh;
  }

  // Take paint away in a disc, at most `most` pixels, spread evenly over what is there. Returns how many went,
  // for score, ammo or healing.
  soak(x, y, r, most = Infinity) {
    const found = [];
    if (!(most >= 1)) return 0;
    if (r > 0) r = Math.max(r, this.scale * 0.71); // reaches every pixel a stamp of the same radius lands on
    this._disc(x, y, r, false, (c, i) => { if (c.px[i]) found.push(c, i); return false; });
    const have = found.length / 2, take = Math.min(have, Math.floor(most));
    for (let k = 0; k < take; k++) {
      const j = 2 * Math.floor((k * have) / take), c = found[j], i = found[j + 1];
      c.px[i] = 0;
      this._dirty(c, i % this.chunk, Math.floor(i / this.chunk));
    }
    this.covered -= take;
    return take;
  }

  // Covered share (0 to 1) of a disc, to slow a wheel in mud or make steps squelch.
  share(x, y, r) {
    let on = 0;
    if (r > 0) r = Math.max(r, this.scale * 0.71);
    const all = this._disc(x, y, r, false, (c, i) => { if (c.px[i]) on++; return false; });
    return all ? on / all : 0;
  }

  // Draw what the camera sees; returns the chunks drawn. Only those are touched, and only their changed box is uploaded.
  // Chunk edges go to whole pixels of the screen, also under ctx.scale or a camera zoom, so that no seam shows between
  // chunks. Under a rotated, skewed or mirrored context that is not done: draw to a canvas of the view first. With scale > 1 set ctx.imageSmoothingEnabled = false for hard edges.
  draw(ctx, camX, camY, viewW, viewH) {
    const n = this.chunk, side = n * this.scale;
    const c0 = Math.max(0, Math.floor(camX / side)), c1 = Math.min(this.cols - 1, Math.floor((camX + viewW) / side));
    const r0 = Math.max(0, Math.floor(camY / side)), r1 = Math.floor((Math.min(camY + viewH, this.h * this.scale)) / side);
    const m = ctx.getTransform ? ctx.getTransform() : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, straight = !m.b && !m.c && m.a > 0 && m.d > 0;
    const X = (q) => Math.round((q * side - camX) * m.a + m.e), Y = (r) => Math.round((r * side - camY) * m.d + m.f);
    if (straight && ctx.setTransform) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); }
    let drawn = 0;
    for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) {
      const c = this.chunks.get(r * this.cols + q);
      if (!c) continue;
      if (!c.canvas) {
        c.canvas = this.makeCanvas(n);
        c.ctx = c.canvas.getContext("2d");
        c.image = new ImageData(new Uint8ClampedArray(c.px.buffer), n, n);
      }
      if (c.x1 >= c.x0) {
        c.ctx.putImageData(c.image, 0, 0, c.x0, c.y0, c.x1 - c.x0 + 1, c.y1 - c.y0 + 1);
        c.x0 = c.y0 = n; c.x1 = c.y1 = -1;
      }
      if (straight) ctx.drawImage(c.canvas, X(q), Y(r), X(q + 1) - X(q), Y(r + 1) - Y(r));
      else ctx.drawImage(c.canvas, q * side - camX, r * side - camY, side, side);
      drawn++;
    }
    if (straight && ctx.setTransform) ctx.restore();
    return drawn;
  }

  clear() { this.chunks.clear(); this.covered = 0; }
}
