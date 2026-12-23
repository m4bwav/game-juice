# Engine reference: web (Phaser, PixiJS, GSAP, canvas)

Back to [SKILL.md](../../SKILL.md). Versions and sources: [RESEARCH.md](../../RESEARCH.md).

## Detect and locate

- Markers: `package.json` dependencies (`phaser`, `pixi.js`, `gsap`, `kaplay`/`kaboom`, `excalibur`, `three`), or `new Phaser.Game` / `PIXI.Application` in a script. Skip `node_modules/` and `dist/`.
- Phaser moments: `Scene` methods (`create`, `update`, and custom ones like `shoot` and `hitEnemy`), `this.physics.add.overlap/collider(a, b, callback)` (the callback is the hit or pickup), `this.input.keyboard`, `setInteractive().on('pointerdown')`, `this.scene.start/restart`.
- PixiJS moments: `app.ticker.add` (the loop), `sprite.on('pointerdown')`, and whatever hand-rolled collision function the game has.

## Settings hook

```js
export const Juice = {
  shakeScale: 1,
  reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  hitStop: true,
  flashes: true,
  haptics: true,
  shake() { return this.reduceMotion ? 0 : this.shakeScale; },
};
```
Honouring `prefers-reduced-motion` by default is WCAG 2.3.3's recommended technique (P-18).

## Phaser 3 sketches

**Camera shake** (built in): `this.cameras.main.shake(120, 0.008 * Juice.shake());`. Intensity is a fraction of the viewport: 0.005-0.01 is light, 0.02 is heavy. For trauma-style stacking, keep a `trauma` value and call `shake` with `trauma * trauma` scaling.

**Hit-stop** (P-04):
```js
hitStop(ms = 50) {
  if (!Juice.hitStop) return;
  this.physics.world.pause();
  this.tweens.pauseAll();
  setTimeout(() => { this.physics.world.resume(); this.tweens.resumeAll(); }, ms);
}
```
Use `setTimeout` rather than `this.time.delayedCall`, which follows the scene clock and may be affected by `time.timeScale` changes.

**Hit flash and knockback** (P-10): `enemy.setTintFill(0xffffff); this.time.delayedCall(60, () => enemy.clearTint());`. For knockback: `enemy.body.velocity.y -= 120`.

**Squash and stretch / punch** (P-03):
```js
this.tweens.add({ targets: sprite, scaleX: 1.25, scaleY: 0.8, duration: 60, yoyo: true, ease: 'Quad.easeOut' });
```

**Death burst** (P-11): Phaser 3.60+ `const fx = this.add.particles(x, y, 'spark', { speed: { min: 80, max: 220 }, lifespan: 300, quantity: 14, emitting: false }); fx.explode(14);`. Reuse one emitter and move it rather than creating one per death.

**Sound with variation** (P-09): `this.sound.play('shoot', { detune: Phaser.Math.Between(-120, 120), volume: 0.8 });` (detune is in cents).

**Score punch and count-up** (P-08):
```js
this.tweens.addCounter({ from: this.shown, to: this.score, duration: 250, onUpdate: t => this.scoreText.setText('Score: ' + Math.round(t.getValue())) });
this.tweens.add({ targets: this.scoreText, scale: 1.3, duration: 70, yoyo: true, ease: 'Back.easeOut' });
```

**Muzzle flash and camera kick** (Nijman): on `shoot`, show a flash sprite for 1-2 frames and nudge the camera with `this.cameras.main.setScroll(scrollX, scrollY + 3 * Juice.shake())`, recovering over 100 ms. Give bullets a little random spread and size.

**Restart beat** (signature): replace an immediate `this.scene.restart()` with slow-mo (`this.physics.world.timeScale = 3`, where higher is slower in Arcade physics), a flash, and a 400-600 ms fade: `this.cameras.main.fadeOut(400); this.cameras.main.once('camerafadeoutcomplete', () => this.scene.restart());`.

## PixiJS and GSAP sketches

- GSAP is free, commercial use included, with its former Club plugins (Standard License since 30 Apr 2025, verified on gsap.com; see RESEARCH.md). The licence bars only use in visual no-code animation builders that compete with Webflow, which a game is not.
- Squash: `gsap.to(sprite.scale, { x: 1.25, y: 0.8, duration: 0.06, yoyo: true, repeat: 1, ease: 'power2.out' });`
- Shake: offset `app.stage.position` by `max * trauma**2 * noise(t)` in the ticker, decaying the trauma.
- Hit-stop: `gsap.globalTimeline.pause()` plus skipping the ticker's update for N ms (keep rendering).
- Respect `gsap.matchMedia()` with `(prefers-reduced-motion: reduce)` to shorten or remove motion.

## Readability in 3D and wide worlds

**Occluder silhouette.** Flag it in a 3D third-person game where the player can walk behind trees, walls or hills and vanish. Fix: draw the player mesh a second time with a flat, dark, half-transparent material whose depth test passes only where something already sits in front (three.js `depthFunc = THREE.GreaterDepth`) and that writes no depth (`depthWrite = false`), so the shape shows through the occluder and nothing else changes.
- Unity URP: a Render Objects renderer feature on the player's layer with an override material, depth test Greater, depth write off.
- Godot 4: a next-pass material on the player's mesh, unshaded flat colour, depth test set to inverted (Greater), depth draw never.

**Off-screen pointers.** Flag it when targets, allies or pickups can leave the view with nothing pointing at them.
- Project each target to the screen; if it falls outside, clamp the marker to the screen edge (minus a margin) and rotate an arrow toward it.
- Treat a target behind the camera (negative depth: flip the direction before clamping) or over the horizon of a curved world as hidden, not merely off-frame.
- Merge targets of one kind that land close together on the edge into one marker with a count.
- Cap how many markers each kind may show, nearest first, so the edge never fills up; let a map or list hold the full set.
- Idea credit: robinduckett/boo-mas (described in our own words, no code copied).

## Haptics

`navigator.vibrate?.(30)` on Android Chrome, or a gamepad: `navigator.getGamepads()[0]?.vibrationActuator?.playEffect('dual-rumble', { duration: 80, strongMagnitude: 0.6, weakMagnitude: 0.3 })`. Feature-detect both.

<!-- harvestwright: m1ckc3s-project-fathom https://github.com/m1ckc3s/project-fathom tier - 2026-12-22 -->
**iPhone and iPad have no vibrate call.** Safari never shipped it, and every browser there is WebKit by default, so `navigator.vibrate?.()` is silent. Firefox for Android returns `true` and does nothing. What iOS 18 and later does have: a finger tap on a native `<input type="checkbox" switch>` makes the system play one tick. Since iOS 26.5 a scripted `click()` no longer does (R-20261222-1). So lay a real, invisible switch over the button and let the finger hit it:

```js
// wrap: position: relative, exactly the button's size, holding only the button
export function tapHaptic(wrap, button) {
  const iosTap = !('vibrate' in navigator) && 'switch' in HTMLInputElement.prototype
    && matchMedia('(pointer: coarse)').matches;
  if (!iosTap) {
    button.addEventListener('click', () => { if (Juice.haptics) navigator.vibrate?.(12); });
    return;
  }
  const tick = document.createElement('input');
  tick.type = 'checkbox';
  tick.setAttribute('switch', '');
  tick.className = 'tap-haptic';
  tick.tabIndex = -1;                        // keyboard and VoiceOver keep the real button
  tick.setAttribute('aria-hidden', 'true');
  tick.addEventListener('click', () => button.click());
  wrap.append(tick);
}
```
```css
.tap-haptic { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; clip-path: inset(0 round 999px); }
.haptics-off .tap-haptic, button:disabled ~ .tap-haptic { display: none; }
```
- Match the `clip-path` radius to the button. It is the only rounding that cut the hit area exactly in Chromium, Firefox and WebKit; `overflow: hidden` with `border-radius` on the parent left every corner tappable in Chromium and WebKit.
- The finger is on the switch, so `button:active` no longer matches. Start the press squash on the wrapper's `pointerdown` (it bubbles up from the switch) and end it on `pointerup`, `pointercancel` and `pointerleave`.
- Listen for `click`, not `change`: a slide across the switch can skip `change`.
- Taps only, on release. Hold-to-fire, drag and joystick controls need `pointerdown`, which the overlay swallows; leave those alone.
- One fixed tick, no patterns. A hit, a death or a combo cannot buzz an iPhone from a web page, so never suggest that; put the weight in sound and motion there (P-06, P-18). A game wrapped as a native app can call the wrapper's haptics plugin instead.

## Web traps

- **One AudioContext for the whole game** (`audio_context_per_sound`). A play function that makes its own `new AudioContext()` works in a short test and then goes quiet: desktop Chrome and Edge ran 50 at once, and sound 51 was silent with no error (R-20261223-1). Each new context also starts late, so the hit is heard after it is seen. Closing it when the sound ends cures the silence, not the lateness. Keep one, first asked for in a tap or key handler:

```js
let ac;
export function audio() {
  ac ??= new AudioContext();
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
```
- Many short tweens on a busy scene: use `this.tweens.killTweensOf(target)` before adding a new punch, or punches stack into a wobble.
- `cameras.main.flash` is full-screen. Cap it at 3 per second and route it through `Juice.flashes`.
- Phaser 4.3+ (2026-12-10): `TweenChain.remove(tween)` became `removeTween(tween)`; `remove()` now drops the whole chain from the Tween Manager. Camera follow lerp is now framerate independent, so a tuned follow-lag kick may feel different after an upgrade. Phaser 4 npm packages also ship their own agent skills (`node_modules/phaser/skills/tweens/SKILL.md`, `skills/particles/SKILL.md`): read the matching one for the installed version before writing Phaser 4 code.
