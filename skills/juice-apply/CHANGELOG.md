# Changelog: juice-apply

Every change to [SKILL.md](SKILL.md) and its companions, newest first, each with the reason. Reasons cite findings in [RESEARCH.md](RESEARCH.md) (`R-`), lessons in [LEARNINGS.md](LEARNINGS.md) (`L-`), and test runs in [TESTS.md](TESTS.md) (`T-`). State in `evergreen.json`. Protocol: MAINTENANCE.md.

Entry shape: `### C-YYYYMMDD-n · date · one-line summary`, then `because:` (IDs or "user request"), `files:` (file and section), and a sentence on what changed. Cite section headings, not line numbers.

### C-20261231-2 · 2026-12-31 · `rope.js`: capes and ropes that swing the same at every frame rate (1.11.0)
- because: P-08 names the swinging cape, and there was no code for one. Sample code found on the way adds gravity x dt to the position and damps per frame, so the swing depends on the frame rate. Five movements (run, stop, jump, turn, dash) at 30, 60, 144 and uneven frame times against 240 fps: looked at in six moments, the tip of a 40 px cape is up to 73.5 px off with that code, 4.3 with this (frame by frame: median 0, up to 11 just after a sudden start at 24 fps). 2.3 microseconds an update. Prompt: a sample by @martijnfolmer (MIT); written fresh.
- files: scripts/rope.js, SKILL.md (Step 2), ../../tests/check_rope.mjs, juice-principles references/principles.md (P-08)

### C-20261231-1 · 2026-12-31 · `paint_layer.js`: marks that never fade, sucked up and counted (1.10.0)
- because: the only advice for lasting marks was a cap of 16 to 32. Measured in Chrome 159 at 1280 x 720 on a 2048 x 2048 level, frame time without vsync, culled list of pre-rendered marks against the layer (which also took 30 new drops and one soak a frame): 32 marks 0.3 and 0.7 ms, 1,000 marks 0.6 and 0.4, 10,000 marks 4.4 and 0.3, 50,000 marks 22.6 and 0.4. Method: https://bsky.app/profile/badpantssituation.bsky.social/post/3mc3boln6xc2d, described in words; written fresh.
- files: scripts/paint_layer.js, SKILL.md (Step 2), ../../tests/check_paint_layer.mjs, juice-principles references/principles.md (one row)
- What counts is the marks in view: a second benchmark on three level sizes put the crossing at about 300 to 700 of them, so below that the text keeps the list.
- Chunk edges land on whole screen pixels under any zoom; the first version showed seams at `ctx.scale(1.25, 1.25)`.

### C-20261225-1 · 2026-12-25 · Godot's `--check-only` calls good scripts broken (1.9.1)
- because: measured on Godot 4.7.2 with eight of its official demo projects: 17 of 54 good scripts failed `--check-only` with "Identifier not found", every one through an autoload. The editor import named as the other route printed nothing about broken scripts and exited 0.
- files: SKILL.md (Step 4), version fields
- The step says what to make of that message and how to check such a script. <!-- harvestwright: laaielichter-godotwright https://github.com/laaielichter/Godotwright tier - 2026-12-25 -->

### C-20261218-1 · 2026-12-18 · Phaser 4.3 trap and pointer to Phaser's bundled skills
- because: R-20261218-1
- files: ../juice-scan/references/engines/web.md (Web traps)
- One trap line: the TweenChain rename, framerate-independent follow lerp, and reading Phaser's own `skills/` docs before writing Phaser 4 code. Shared by juice-apply.

### C-20261211-1 · 2026-12-11 · Level UI sounds as a set (1.7.8)
- because: technique harvest m1ckc3s-procedural-sounds (procedural-sounds by Mick Cesanek, MIT): UI sounds levelled by their loudest 50 ms window with hovers 6 dB under; sfxwright 0.9.0 added `sfx.py level` for it
- files: SKILL.md (sfxwright paragraph)
- Adds one sentence: level side-by-side UI sounds as a set, hovers quieter. Triggers unchanged, so evals were not re-run.

### C-20261202-1 · 2026-12-02 · Pitch range and no-repeat defaults in the sfxwright fallback (1.7.7)
- because: technique harvest leftovers (RimWorld sound defs, local study, ideas only; deferred as not edited in the first run)
- files: SKILL.md (sfxwright paragraph)
- Without sfxwright, the audio step now gives 0.9-1.1 pitch for impacts, 0.95-1.05 for UI and voices, and no same-take-twice. Triggers unchanged, so evals were not re-run.

### C-20261123-1 · 2026-11-23 · countup_plan.py --triggers and --tally-rows (1.7.2)
- because: harvest: Balatro notes, local game harvest 2026-11-23 (written fresh from notes)
- files: scripts/countup_plan.py, SKILL.md (Step 3), tests/check_countup.py
- Emits a per-trigger pitch ramp (base 0.86, +1.6% each, jiggle decay 5/s, reset per call, under the cap) and tally row pitches (0.95 + 0.06 per row). Triggers unchanged, so evals were not re-run.

### C-20261121-2 · 2026-11-21 · Impact burst bullet (1.7.0)
- because: harvest: RimWorld local harvest 2026-11-21 (technique observed in RimWorld's shipped defs, 2026-11-21)
- files: SKILL.md (Step 3)
- One bullet pointing impact bursts at the new "Impact composite" row in juice-principles. Triggers unchanged, so evals were not re-run.

### C-20261121-1 · 2026-11-21 · Count-up timeline planner (1.6.0)
- because: user request (itch.io technique harvest; values measured in play and read from a closed web game's page scripts with the user's yes)
- files: scripts/countup_plan.py, SKILL.md (Step 3), tests/check_countup.py, CI workflows
- New stdlib script: staged score reveal timeline as JSON. Count-up 300 ms plus 300 ms per size tier (150, 2,500, 40,000; overkill of 3x the target adds a tier), quartic ease-out, component stagger 240 ms x 0.93^i with a 90 ms floor, 260 ms gather, hit-stop 40/90/160/320 ms, log-scaled shake trauma, 500 ms health readout with the ghost bar at 380 ms, staggers compressed to a 6 s cap. Replaces the fixed 0.3 s count-up advice for reveals. Triggers unchanged, so evals were not re-run.

### C-20261119-2 · 2026-11-19 · Frozen feel table and launch timer resets (1.3.11)
- because: user request (technique-harvest: a commercial web platformer, idea only, nothing copied)
- files: SKILL.md (constants rule)
- The constants rule now asks for one frozen feel table and timer resets on every new launch path. Triggers unchanged, so evals were not re-run.

### C-20261118-1 · 2026-11-18 · Damage-through-controls toggle (1.3.9)
- because: user request (technique-harvest batch G, idea from GPU-Bandits)
- files: references/accessibility.md (settings table)
- Adds a default-on toggle for the low-health handling effect. Triggers unchanged, so evals were not re-run.

### C-20261106-1 · 2026-11-06 · Sfxwright, when installed
- because: user request
- files: SKILL.md (sfxwright note)
- Hand sound effects to sfxwright when present and read its sounds.json; this plugin's own steps stay as the fallback.

### C-20261026-4 · 2026-10-26 · Published as part of the public game-juice repository
- because: user request
- files: RESEARCH.md (R-20261026-1 wording), TESTS.md (T-20261026-2 wording)
- Generalized two phrases for the public repository (sources written "from general engine knowledge"; "no Unity Editor on the test machine") and removed a duplicated `led to:` line. No change to what the skill does.

### C-20261026-3 · 2026-10-26 · AGENTS.md snippet for game repos; accessibility table and API notes verified
- because: L-001, T-20261026-3, R-20261026-4
- files: references/AGENTS-snippet.md (new), references/accessibility.md (table, rules), RESEARCH.md (current understanding, open questions)
- Added a paste-in AGENTS.md block that routes feel edits to juice-apply, ideas to juice-scan and feel questions to juice-principles. The accessibility table now names Roblox `GuiService.ReducedMotionEnabled`, says XAG 117 requires an off option (sliders are its examples), applies the 3-per-second flash limit to flashes over about 20% of the screen (XAG 118), and calls the analyser the Harding FPA test.

### C-20261026-2 · 2026-10-26 · Description asks to be used first, even for one-line feel edits
- because: T-20261026-2, L-001
- files: SKILL.md (frontmatter description)
- Added "use it first, before opening or editing game code and even for a one-line change", and shortened the technique list to stay under 1,024 characters. trigger-2 is still failing after this change (0/4); see TESTS.md.

### C-20261026-1 · 2026-10-26 · Created as an evergreen unit
- because: user request
- files: SKILL.md, RESEARCH.md, LEARNINGS.md, evergreen.json (skills: also TESTS.md and evals/evals.json)
- Initial version. Tier `moderate`, interval 30d. See R-20261026-1 for the research basis; the first test run, for a skill, is logged in TESTS.md.
