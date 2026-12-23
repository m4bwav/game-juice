#!/usr/bin/env python3
"""Regression check for juice_scan.py against the sample games in tests/fixtures.

Each fixture must be detected as the right engine and must report named moments
in real files and functions. Run from the repository root:
    python tests/check_scan.py
"""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCAN = os.path.join(ROOT, "skills", "juice-scan", "scripts", "juice_scan.py")
FIX = os.path.join(ROOT, "tests", "fixtures")

EXPECT = {
    "godot-platformer": ("godot", [("jump", "scripts/player.gd", "jump"),
                                   ("hit", "scripts/player.gd", "take_damage"),
                                   ("pickup", "scripts/coin.gd", "collect"),
                                   ("score", "scripts/hud.gd", "add_score")],
                         ["no_coyote_time", "no_jump_buffer", "no_hit_stop"]),
    "roblox-obby": ("roblox", [("jump", "src/client/Controls.client.luau", "onJumpRequest"),
                               ("hit", "src/server/Lava.server.luau", "damageHumanoid"),
                               ("pickup", "src/server/Coins.server.luau", "collectCoin")],
                    ["no_coyote_time", "no_hit_stop"]),
    "phaser-shooter": ("phaser", [("hit", "src/GameScene.js", "hitEnemy"),
                                  ("attack", "src/GameScene.js", "shoot"),
                                  ("score", "src/GameScene.js", "addScore")],
                       ["no_hit_stop"]),
    "pygame-dodge": ("pygame", [("jump", "main.py", "jump"), ("hit", "main.py", "take_hit")],
                     ["no_coyote_time"]),
    "unity-brawler": ("unity", [("hit", "Assets/Scripts/Enemy.cs", "TakeDamage"),
                                ("death", "Assets/Scripts/Enemy.cs", "Die"),
                                ("attack", "Assets/Scripts/PlayerCombat.cs", "Attack")],
                      ["no_shake_toggle", "no_pitch_variation", "no_hit_stop"]),
    "web-platformer": ("phaser", [("jump", "src/Player.js", "jump")],
                       ["scattered_feel_constants", "launch_without_timer_reset"]),
    "unity-deckbuilder": ("unity", [("card_play", "Assets/Scripts/HandView.cs", "OnCardPlayed"),
                                    ("card_draw", "Assets/Scripts/HandView.cs", "AnimateSingleDraw"),
                                    ("turn", "Assets/Scripts/HandView.cs", "OnTurnEnded")],
                          []),
    "godot-wave-hero": ("godot", [("attack", "scripts/hero.gd", "attack")],
                        ["hit_stop_ignores_hit_rate", "anim_speed_not_tied_to_move_speed"]),
    "unity-wave-hero": ("unity", [("hit", "Assets/Scripts/Hero.cs", "OnSwordHit")], []),
    # Single-file web games: inline <script> blocks, line numbers as in the HTML file.
    "web-single-file": ("web", [("attack", "index.html", "shoot"), ("hit", "index.html", "hitPlayer"),
                                ("score", "index.html", "addScore")], ["no_hit_stop"]),
    "web-single-file-audio": ("web", [("hit", "index.html", "hitPlayer")], []),
    "web-streak-flat": ("web", [], ["streak_without_pitch_ladder"]),
    "web-streak-ladder": ("web", [], []),
    "web-runner-plain": ("web", [("hit", "index.html", "checkCollisions")], ["no_near_miss", "no_graze_margin"]),
    "web-runner-graze": ("web", [("hit", "index.html", "checkCollisions")], []),
    "web-vehicle-airtime": ("web", [("jump", "index.html", "beginJump")], []),
    "web-platformer-space": ("web", [("jump", "index.html", "jump")], ["no_coyote_time", "no_jump_buffer"]),
    "web-reduce-menu-only": ("web", [], ["reduce_motion_not_applied"]),
    "web-reduce-applied": ("web", [], []),
    "web-loop-glow": ("web", [], ["looping_animation_no_reduce"]),
    "web-loop-glow-still": ("web", [], []),
    "web-vibrate-only": ("web", [], ["vibrate_silent_on_ios"]),
    "web-vibrate-switch": ("web", [], []),
    "web-audio-arena": ("web", [("attack", "index.html", "enemyShoot")], []),
    "web-audio-tuned": ("web", [("attack", "index.html", "enemyShoot")], []),
    "godot-thruster": ("godot", [], []),
    "web-dice-flat": ("web", [], ["batch_resolve_without_stagger"]),
    "web-dice-stagger": ("web", [], []),
    "web-footsteps-flat": ("web", [], []),
    "web-footsteps-surface": ("web", [], []),
    "web-audio-context-each": ("web", [], []),
    "web-audio-context-shared": ("web", [], []),
    "godot-mount-steps": ("godot", [("movement", "mount.gd", "_physics_process")], []),
}
# (fixture, function) -> the line it starts on in the file.
EXPECT_LINES = {("web-single-file", "shoot"): 17, ("web-single-file", "hitPlayer"): 21,
                ("web-single-file", "addScore"): 26, ("web-single-file-audio", "hitPlayer"): 16}
# (fixture, function, channel, should the channel be a gap)
EXPECT_GAPS = [("web-single-file", "hitPlayer", "audio", True), ("web-single-file", "hitPlayer", "visual", True),
               ("web-single-file", "hitPlayer", "timing", True), ("web-single-file", "addScore", "audio", True),
               ("web-single-file", "shoot", "audio", True), ("web-single-file-audio", "hitPlayer", "audio", False)]
# --audio pass: the exact set of audio findings per fixture.
EXPECT_AUDIO = {"web-audio-arena": {"audio_no_falloff", "audio_no_headroom"},
                "godot-thruster": {"audio_loop_restart"},
                "web-audio-tuned": set(), "web-single-file": set(),
                "web-footsteps-flat": {"footsteps_no_surface"}, "web-footsteps-surface": set(),
                "web-audio-context-each": {"audio_context_per_sound"}, "web-audio-context-shared": set(),
                "godot-mount-steps": {"footsteps_no_surface"}}
# (fixture, audio finding) -> every place it names.
EXPECT_WHERE = {("web-audio-context-each", "audio_context_per_sound"):
                ["index.html:13 playCoin", "index.html:23 playDoor", "index.html:34 playChime"]}
EXPECT_RISKS = {"unity-brawler": ["shake_per_frame"]}
# Findings that must not fire: the tuned hero scales its freeze by time since the last hit and sets clip speed.
EXPECT_FINDING_ABSENT = {"unity-wave-hero": ["hit_stop_ignores_hit_rate", "anim_speed_not_tied_to_move_speed"],
                         "godot-platformer": ["anim_speed_not_tied_to_move_speed"],
                         "web-streak-ladder": ["streak_without_pitch_ladder"],
                         "web-runner-graze": ["no_near_miss", "no_graze_margin"],
                         "web-vehicle-airtime": ["no_coyote_time", "no_jump_buffer"],
                         "web-reduce-applied": ["reduce_motion_not_applied", "no_shake_toggle"],
                         "web-reduce-menu-only": ["no_shake_toggle"],
                         "web-dice-stagger": ["batch_resolve_without_stagger"],
                         "web-loop-glow-still": ["looping_animation_no_reduce"],
                         "web-vibrate-switch": ["vibrate_silent_on_ios"]}
# The fixtures from before 1.4.0 must not gain any of the newer findings.
for _old in ("godot-platformer", "roblox-obby", "phaser-shooter", "pygame-dodge", "unity-brawler", "web-platformer",
             "unity-deckbuilder", "godot-wave-hero", "unity-wave-hero"):
    EXPECT_FINDING_ABSENT.setdefault(_old, [])
    EXPECT_FINDING_ABSENT[_old] = EXPECT_FINDING_ABSENT[_old] + ["streak_without_pitch_ladder", "no_near_miss",
                                                                 "no_graze_margin", "reduce_motion_not_applied",
                                                                 "batch_resolve_without_stagger", "looping_animation_no_reduce",
                                                                 "vibrate_silent_on_ios"]
# The numbers behind a finding: (fixture, finding id, key, expected value).
EXPECT_NUMBERS = [("godot-wave-hero", "hit_stop_ignores_hit_rate", "freeze_s", 0.12),
                  ("godot-wave-hero", "hit_stop_ignores_hit_rate", "gap_s", 0.2),
                  ("godot-wave-hero", "hit_stop_ignores_hit_rate", "share", 0.6),
                  ("godot-wave-hero", "anim_speed_not_tied_to_move_speed", "max_move_speed", 9.5)]


def check_rate_rules() -> list:
    """Unit checks on the hit-rate and locomotion rules, on inputs written here."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("juice_scan", SCAN)
    js = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(js)
    problems = []
    if abs(js._seconds("HIT_STOP_FRAMES", 6) - 0.1) > 1e-9:
        problems.append("6 hit-stop frames should be 0.1 s")
    if abs(js._seconds("hitStopMs", 80) - 0.08) > 1e-9:
        problems.append("80 ms should be 0.08 s")
    if abs(js._interval_seconds("fire_rate", 10) - 0.1) > 1e-9:
        problems.append("fire_rate 10 should be a 0.1 s gap")
    if abs(js._interval_seconds("fireRate", 0.15) - 0.15) > 1e-9:
        problems.append("fireRate 0.15 should stay 0.15 s")
    ids = lambda fs: {f["id"] for f in fs}
    slow = js.rate_and_locomotion_findings(["a.gd:1"], [(0.08, "a.gd:1")], [(0.8, "a.gd:2")], [], [], [], [])
    if "hit_stop_ignores_hit_rate" in ids(slow):
        problems.append("an 80 ms freeze on 0.8 s swings (10%) should pass")
    fast = js.rate_and_locomotion_findings(["a.gd:1"], [(0.03, "a.gd:1")], [(0.1, "a.gd:2")], [], [], [], [])
    if not any(f["id"] == "hit_stop_ignores_hit_rate" and f["severity"] == "medium" for f in fast):
        problems.append("a fixed 30 ms freeze at 10 hits/s should be flagged medium")
    scaled = js.rate_and_locomotion_findings(["a.gd:1"], [(0.12, "a.gd:1")], [(0.1, "a.gd:2")], ["a.gd:5 f"], [], [], [])
    if scaled:
        problems.append("a freeze that scales with the hit rate should pass")
    synced = js.rate_and_locomotion_findings([], [], [], [], ["a.gd:9"], ["a.gd:10"], [])
    if synced:
        problems.append("a run clip with speed_scale set should pass")
    if not js.hitstop_scales_with_rate("float f = sinceLastHit < 0.3f ? hitStopDuration * 0.25f : hitStopDuration;"):
        problems.append("camelCase since-last-hit scaling not seen")
    if js.hitstop_scales_with_rate("await get_tree().create_timer(hit_stop_time).timeout"):
        problems.append("create_timer must not count as a rate")
    return problems


def check_vibrate_rules() -> list:
    """vibrate_silent_on_ios on small projects written here: what must fire, what must not, and that odd input stays fast."""
    import importlib.util
    import tempfile
    import time
    spec = importlib.util.spec_from_file_location("juice_scan", SCAN)
    js = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(js)
    call = "\nfunction h(){navigator.vibrate(5)}\n"
    cases = [  # name, files, should fire
        ("i<input is a comparison", {"a.js": "for(i=0;i<input.length;i++){\n  switch (k){case 1:}\n}" + call}, True),
        ("i <input with spaces", {"a.js": "if (i <input && ok) switch (k) {}\nx=a>b" + call}, True),
        ("switch tag in a line comment", {"a.js": "// TODO: <input type=checkbox switch> for iOS" + call}, True),
        ("switch tag in an HTML comment", {"index.html": "<!-- <input type=checkbox switch> --><script>" + call + "</script>"}, True),
        ("switch inside a quoted value", {"index.html": "<input class='a switch b'><script>" + call + "</script>"}, True),
        ("call after a URL", {"a.js": "const u='https://x.y/z', f=()=>navigator.vibrate(5)"}, True),
        ("call after a glob string", {"a.js": "const g='src/**/a';" + call + "const e='b*/'"}, True),
        ("call after a regex ending in /*", {"a.js": "const t=s=>s.replace(/\\/*$/,'');" + call + "/* end */"}, True),
        ("call after accept=image/*", {"index.html": "<input type=file accept=image/*><script>" + call + "/* end */</script>"}, True),
        ("call after url(//)", {"a.js": "const c=`url(//cdn.x/a.png)`; navigator.vibrate(5)"}, True),
        ("call after a nested template", {"a.js": "const a=`x${b?`// ${c}`:''}`; navigator.vibrate(5)"}, True),
        ("call after a quote in a regex", {"a.js": "s.replace(/'/g,'//cdn.x/y'); navigator.vibrate(5)"}, True),
        ("call after a block comment", {"a.js": "/* tap */ navigator.vibrate(5)"}, True),
        ("inline handler", {"index.html": '<button onclick="navigator.vibrate(5)">Go</button>'}, True),
        ("switch tag", {"index.html": "<INPUT type=checkbox SWITCH><script>" + call + "</script>"}, False),
        ("switch tag touching text", {"index.html": "<label>Sound<input type=\"checkbox\" switch></label><script>" + call + "</script>"}, False),
        ("switch tag after a bracket", {"index.html": "Sound (on)<input type=checkbox switch><script>" + call + "</script>"}, False),
        ("JSX switch tag touching text", {"B.jsx": "const B=()=><label>Sound<input type='checkbox' switch/></label>;" + call}, False),
        ("JSX arrow before the attribute", {"B.jsx": "const B=()=><input type='checkbox' onChange={()=>go()} switch/>;" + call}, False),
        ("JSX quoted brace", {"B.jsx": "const B=()=><input title={'{'} type='checkbox' switch/>;" + call}, False),
        ("doc comment line", {"a.js": "/**\n * navigator.vibrate(5)\n */\nlet x;"}, False),
        ("commented line", {"a.js": "  // navigator.vibrate(5)\nlet x;"}, False),
        ("React Native library", {"package.json": '{"dependencies":{"react-native-haptic-feedback":"2"}}', "a.js": call}, False),
        ("nested package.json", {"app/package.json": '{"dependencies":{"@capacitor/haptics":"7"}}', "app/src/a.js": call}, False),
        ("native bridge", {"a.js": "window.webkit.messageHandlers.haptic.postMessage('light');" + call}, False),
    ]
    problems = []
    with tempfile.TemporaryDirectory() as tmp:
        for n, (name, sources, want) in enumerate(cases):
            files = []
            for rel, text in sources.items():
                path = os.path.join(tmp, str(n), *rel.split("/"))
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, "w", encoding="utf-8", newline="\n") as f:
                    f.write(text)
                if not rel.endswith(".json"):
                    files.append(path)
            if bool(js.vibrate_findings(os.path.join(tmp, str(n)), files)) != want:
                problems.append(f"{name}: should {'fire' if want else 'stay quiet'}")
    for name, text in (("unclosed tags", "<input " * 20000), ("comparisons", "for(i=0;i<input.length;i++)x+=i;" * 20000),
                       ("odd quotes", "<input a='x " * 20000), ("open braces", "<input {" * 20000),
                       ("open comments", "/* <!-- " * 20000),
                       ("quoted attributes", "<input " + 'data-a="switch" ' * 100000 + ">"),
                       ("commented tags", "<!-- <input type=checkbox switch> " * 20000)):
        start = time.perf_counter()
        js._has_switch_tag(text)
        took = time.perf_counter() - start
        if took > 5:
            problems.append(f"{name}: {took:.1f} s")
    return problems


# Functions and folders that must never be reported: predicates, tests, editor-only tools.
EXPECT_ABSENT = {"unity-deckbuilder": ["HasPendingDamageReveal", "TakeDamage_ReducesHp", "OnImportButtonPressed"]}


def check_context_rules() -> list:
    """audio_context_per_sound on one-liners: S starts a sound on the context c."""
    import time
    sys.path.insert(0, os.path.dirname(SCAN))
    import juice_scan as js
    s = "const o = c.createOscillator(); o.connect(c.destination); o.start(); o.stop(1);"
    leaks = ["function hit() { const c = new AudioContext(); S }",
             "class A { play(n) { if (this.muted) return; const c = new AudioContext(); S } }",
             "export async function hit(f: number = 440): Promise<void> { const c: AudioContext = new AudioContext(); S }",
             "const hit = useCallback(() => { const c = new AudioContext(); S }, []);",
             "const AC = typeof window !== 'undefined' ? window.AudioContext : null;\nfunction hit() { const c = new AC(); S }",
             "let c; function hit() { c = new AudioContext(); S }",
             "function hit() { let c; try { c = new AudioContext(); } catch (e) { return; } S }",
             "const get = () => { return new AudioContext(); };\nfunction hit() { const c = get(); S }",
             "function hit() { const c = new AudioContext(); setTimeout(() => { S }, 5); }",
             "btn.addEventListener('click', () => { const c = new AudioContext(); S });",
             "function down() { addEventListener('pointerup', up); }\naddEventListener('pointerdown', down);\n"
             "function up() { removeEventListener('pointerup', up); const c = new AudioContext(); S }"]
    named = ["function hit(k, o = {}) { const c = new AudioContext(); S }",  # braces in the head: found, and under its own name
             "const hit = ({ freq }) => { const c = new AudioContext(); S };",
             "class A { hit({ freq = 440, env: { a } = {} } = {}) { const c = new AudioContext(); S } }",
             "function hit(): {ok: boolean} { const c = new AudioContext(); S }",
             "const hit = async (o: { f?: number }): Promise<{ ok: boolean }> => { const c = new AudioContext(); S };",
             "function hit(): Promise<void> { const c = new AudioContext(); S }\ninterface B { n: number }",
             "function hit(o) { if (ok({ o })) { const c = new AudioContext(); S } }",
             "function hit() { (async () => { const c = new AudioContext(); S })(); }"]
    fine = ["const c = new AudioContext(); function hit() { S }",
            "function hit() { S }\nconst c = new AudioContext();",
            "let c; function hit() { c = c || new AudioContext(); S }",
            "let c, on; function hum() { if (on) return; on = true; c = new AudioContext(); S }",
            "let k; function get() { if (k) return k; const c = new AudioContext(); k = c; return c; }\nfunction hit() { const c = get(); S }",
            "function hit() { const c = new AudioContext(); S setTimeout(() => c.close(), 900); }",
            "function initAudio() { const c = new AudioContext(); S }",
            "class Engine { constructor() { const c = new AudioContext(); S } }",
            "function render() { const c = new OfflineAudioContext(1, 1, 44100); S }",
            "function hit() { const t = 'new AudioContext()'; S }",
            "addEventListener('click', () => { const c = new AudioContext(); S }, { once: true });",
            "const initAudio = ({ freq }) => { const c = new AudioContext(); S };",
            "function hit() { if (!m.has(1)) m.set(1, new AudioContext()); const c = m.get(1); S }",
            "function hit() { let c = m.get(1); if (!c) { c = new AudioContext(); m.set(1, c); } S }",
            "function tap() { removeEventListener('click', tap); const c = new AudioContext(); S }\naddEventListener('click', tap);",
            "(() => { const tap = () => { off.removeEventListener('click', tap); const c = new AudioContext(); S };\n"
            "off.addEventListener('click', tap); })();",
            "", "}}}", "`", "=>{new AudioContext()"]
    bad = [f"should be flagged: {x}" for x in leaks if not js.context_findings([("a.ts", x.replace("S", s, 1))])]
    bad += [f"should not be flagged: {x}" for x in fine if js.context_findings([("a.ts", x.replace("S", s, 1))])]
    bad += [f"should be flagged as hit: {x}" for x in named
            if [f["where"] for f in js.context_findings([("a.ts", x.replace("S", s, 1))])] != [["a.ts:1 hit"]]]
    for label, code in (("a large bundle", ("function f(){if(!k)k=new AudioContext();" + s + "}") * 5000),
                        ("quotes and comments that never end", "`'\"/* {" * 32000 + "new AudioContext(")):
        t0 = time.process_time()
        js.context_findings([("a.js", code)])
        if time.process_time() - t0 > 10:
            bad.append(label + " takes over 10 s")
    return bad


def main() -> int:
    failures = 0
    for name, (engine, moments, findings) in EXPECT.items():
        out = subprocess.run([sys.executable, SCAN, os.path.join(FIX, name)], capture_output=True, text=True)
        try:
            r = json.loads(out.stdout)
        except json.JSONDecodeError:
            print(f"FAIL {name}: output is not JSON: {out.stdout[:200]}")
            failures += 1
            continue
        problems = []
        if "error" in r:
            problems.append(r["error"])
        elif r["engine"]["engine"] != engine:
            problems.append(f"engine {r['engine']['engine']} != {engine}")
        got = {(m["moment"], m["file"], m["function"]) for m in r.get("moments", [])}
        for exp in moments:
            if exp not in got:
                problems.append(f"missing moment {exp}")
        got_f = {f["id"] for f in r.get("findings", [])}
        problems += [f"missing finding {f}" for f in findings if f not in got_f]
        problems += [f"unexpected finding {f}" for f in EXPECT_FINDING_ABSENT.get(name, []) if f in got_f]
        for fx, fid, key, val in EXPECT_NUMBERS:
            if fx == name:
                nums = next((f.get("numbers", {}) for f in r.get("findings", []) if f["id"] == fid), {})
                if nums.get(key) != val:
                    problems.append(f"{fid}.{key} = {nums.get(key)}, expected {val}")
        got_r = {x["id"] for x in r.get("risks", [])}
        problems += [f"missing risk {x}" for x in EXPECT_RISKS.get(name, []) if x not in got_r]
        by_fn = {m["function"]: m for m in r.get("moments", [])}
        for (fx, fn), line in EXPECT_LINES.items():
            if fx == name and by_fn.get(fn, {}).get("line") != line:
                problems.append(f"{fn} line {by_fn.get(fn, {}).get('line')}, expected {line}")
        for fx, fn, ch, gap in EXPECT_GAPS:
            if fx == name and (ch in by_fn.get(fn, {}).get("gaps", [])) != gap:
                problems.append(f"{fn} gap {ch} should be {'present' if gap else 'absent'}")
        if name in EXPECT_AUDIO:
            out_a = subprocess.run([sys.executable, SCAN, os.path.join(FIX, name), "--audio"], capture_output=True, text=True)
            got_a = {f["id"] for f in json.loads(out_a.stdout).get("audio", {}).get("findings", [])}
            if got_a != EXPECT_AUDIO[name]:
                problems.append(f"audio findings {sorted(got_a)}, expected {sorted(EXPECT_AUDIO[name])}")
            for f in json.loads(out_a.stdout).get("audio", {}).get("findings", []):
                want = EXPECT_WHERE.get((name, f["id"]), f["where"])
                if f["where"] != want:
                    problems.append(f"{f['id']} at {f['where']}, expected {want}")
        got_fn = {m["function"] for m in r.get("moments", [])}
        problems += [f"reported excluded function {fn}" for fn in EXPECT_ABSENT.get(name, []) if fn in got_fn]
        for m in r.get("moments", []):
            if not os.path.isfile(os.path.join(FIX, name, m["file"])):
                problems.append(f"reported file does not exist: {m['file']}")
        if problems:
            failures += 1
            print(f"FAIL {name}: " + "; ".join(problems))
        else:
            print(f"ok   {name}: {engine}, {len(r['moments'])} moments, findings {sorted(got_f)}")
    # fail-soft contract
    out = subprocess.run([sys.executable, SCAN, os.path.join(FIX, "does-not-exist")], capture_output=True, text=True)
    if out.returncode != 0 or '"error"' not in out.stdout:
        failures += 1
        print("FAIL fail-soft: missing directory should print an error object and exit 0")
    else:
        print("ok   fail-soft")
    rule_problems = check_rate_rules()
    if rule_problems:
        failures += 1
        print("FAIL rate rules: " + "; ".join(rule_problems))
    else:
        print("ok   rate rules: hit-stop share and gap, clip speed sync, unit conversion")
    vibrate_problems = check_vibrate_rules()
    if vibrate_problems:
        failures += 1
        print("FAIL vibrate rules: " + "; ".join(vibrate_problems))
    else:
        print("ok   vibrate rules: comparisons, comments, tags, bridges, odd input stays fast")
    context_problems = check_context_rules()
    if context_problems:
        failures += 1
        print("FAIL audio context rules: " + "; ".join(context_problems))
    else:
        print("ok   audio context rules: methods, aliases, makers, guards, closed, set-up code, odd input stays fast")
    print("PASS" if not failures else f"{failures} FAILED")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
