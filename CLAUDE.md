# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"Mùa Nước Đen": a top-down (3/4 view) pixel-art survival shooter set in a flooded Mekong-delta village.

- **Loop:** explore and work the village by day at low tide, defend it by night against the Người Chìm (the drowned).
- **Mode:** the game is now **endless only** (Vô Tận), on one procedurally generated map.
  - `startNewRun(opId, difficulty, seed?)` always sets `this.endless = true`.
  - The terrain is always built from `CHAPTERS.BEN_DAU_NGUON` (terrain.ts).
  - The old three-chapter story and the four arena maps of its predecessor "DEADLINE: SECTOR 04" survive only as data and dead branches.
- **Stack:** vanilla TypeScript + Vite. No game engine, UI framework or runtime dependencies. All sound is synthesised (`audio.ts`).
- **Language:** all player-facing text is natural Southern Vietnamese, with no gamer jargon or English leftovers. Static UI text lives in `strings.ts` (`STRINGS`).
- **Progress:** current state and the unfinished art work are in [docs/PROGRESS.md](docs/PROGRESS.md). The art style rules are in [docs/STYLE_REF.md](docs/STYLE_REF.md); both docs lag the code by a few days.

## Commands

```powershell
npm run dev          # Vite dev server, http://localhost:3000 (window.game is exposed in dev)
npm run build        # tsc (strict, noEmit; unused locals/params fail) then vite build -> dist/
npm run check:fast   # all logic self-checks: Node + scripts/ts-resolve.mjs, npx tsx, one esbuild bundle
npm run check        # check:fast + 7 live .cjs browser checks (see below)
npm run sim:weapon-c # weapon-frame balance sim -> scripts/sim_weapon_roguelite.results.md
```

- **Deploy.** Every push to `master` of `dat13899/mua-nuoc-den` runs `.github/workflows/deploy.yml` (build + `wrangler deploy`), so https://game.btdat.io.vn/ follows `master`. After each change that builds, commit to `master` and push. `npm run deploy` is only a manual fallback.
- **No test runner, no linter.** `scripts/check_*.ts` are small assert scripts, mostly pure logic.
  - Run one with `node --import ./scripts/ts-resolve.mjs scripts/check_X.ts`, or `npx tsx scripts/check_X.ts` for the newer ones.
  - `ts-resolve.mjs` resolves the extensionless `src/` imports. Modules reached this way must use `import type` for types, since Node strips types without type info.
  - `tsx` is not a devDependency, so `npx` fetches it.
- **Live checks.** The `.cjs` checks in `npm run check` (`check_hud_layout_live`, `check_betaui_*`) start their own Vite server and drive `playwright-core` headless Chromium. Paths are hardcoded for Linux (`/home/hatch/...`), so on Windows use `check:fast` (which on Windows has been seen failing with a doubled path, `E:\E:\code\...`; cause not investigated, run single checks directly instead).
- **Palette lock.** `scripts/audit_palette.ts` (part of check) caps the number of distinct colours in the code. It fails on new ad-hoc colours, on `sh()` in the files it lists, and on `#ffffff` in its listed files.
- **Untouchables.** `dist/` is build output. Root `=` and `tmp/patch_gd7_*.cjs` are stray leftovers.

## Architecture

### Overview
- **Entry.** `index.html` → `src/main.ts` → `new Game(canvas)`.
- **Static UI.** `index.html` holds the whole HUD, menus and `<dialog>` modals as static markup. `ui.ts` (`UIController`) binds to them by id and only updates them. Styles: `style.css`, then `hud_style.css`, the reworked "BetaUI" HUD imported after it. Adding UI means editing `index.html` + CSS + `ui.ts`.
- **`game.ts` is the hub (~22.7k lines).** `Game` owns the state machine, the rAF loop (dt clamped to 50 ms, hit-stop), every entity array and most cross-system rules.
  - **Subsystems are plain classes** Game constructs and calls each frame, passing in what they need.
  - **Newer systems were split out** and take a small `*Ctx` object from Game: `critters`, `fishing`, `torches`, `wisps` (ma trơi), `sky_events`, `night_omens`, `diary`, `crops`, `cooking`, `yard_games`, `vendors`.
  - **`events.ts`** is a minimal `EventBus` with one event, `zombie-killed`.
  - **Extraction is partial.** `run_setup.ts` and `render_passes.ts` hold only a few functions. `startNewRun` is still one ~1500-line method in Game.
- **Pure-data modules**, importable by the Node checks:
  - `bigupdate.ts`: village structures, folk roles, rogue guns, charms, dogs, unlock quests and the `normalize*` save sanitisers.
  - `folk_roles.ts`, `tower_stats.ts`, `plaza_grid.ts` (NPC/POI cells on the square).
  - `rogue_night.ts`: night events, blessings/curses, danger level, per-night multipliers.
  - `sectors.ts`: zones that open on nights 5/10/15/20/30.
  - `cash_decay.ts`.
  - `weapon_frames.ts` + `frame_effects.ts`: the roguelite gun frames and `computeFrameStats`.
  - Data catalogs: `weapons.ts`, `zombie.ts` (`ZOMBIE_DEFINITIONS`), `operators.ts`, `perks.ts`, `achievements.ts`, `meta.ts`.
  - Shared types live in `types.ts`.

### World and the day loop
- **Terrain.** `delta_gen.ts` (`generateChapter`) grows a fresh 4800×3600 world per run: meandering river, canals and ponds, the village on high ground, a pier, POIs placed by kind, bridges, a Dijkstra road network, then houses along the roads. `scripts/check_delta_gen.ts` guards its promises over 12 seeds.
- **`delta_world.ts` (`DeltaWorld`, `terrain.delta`).** It owns:
  - the elevation field;
  - the tide (`setTime` → `waterLine`: low at noon, high at midnight) and `depthAt`;
  - `paintFloor` and `renderWater`;
  - the POIs, usable only while `isExposed`;
  - `placeHouses`. Use `delta.houses`, not `layout.houses`.
- **Water rules.** `Game.keepOutOfDeepWater` blocks steps deeper than 0.12 unless you are in the skiff. `riverCurrent` pushes waders east.
- **Day cycle.** `day_cycle.ts` (`DayCycle`, `time01`) drives the sky grade, `lighting.ambientDarkness` and `shadows.ts`.
  - `Game.updateDeltaCycle` fires timed events with `crossed(t)`. Marks: dusk 0.52 (night wave starts, `nightNumber++`), noon 0.27, dawn 0.95 (horde sinks, `dawnRebuild`, diary, council).
  - `isNight` begins a little after dusk.
- **Village kit.**
  - `village.ts` (`Village`): materials `res` (TRE/DAU/SAT/DUA), gatherable `nodes`, build mode (key C, `BLUEPRINTS`/`BUILD_ORDER`, trap update branches in Game's trap loop) and charms.
  - `villagers.ts`: people and doors, with day jobs and door sieges at night.
  - `companion.ts`: Mực the dog.
- **Interaction (E).** `tryDeltaInteract` handles E, and its order decides priority. Labels come from the `promptScreen` chain in render.
- **Saves.** `meta.ts` stores progression and settings in `localStorage` key `zombie_sector04_meta_v2`, plus a `_backup` key.
  - `SAVE_VERSION` is 4, with migration and a report.
  - The `village`/`meta` blocks go through bigupdate's `normalize*`.
  - Changing the save shape needs migration handling.
- **Debugging.** In dev, `window.game` exposes everything. You can simulate nights by stepping `game.updatePlaying(1/60)` in a loop.

### Rendering
- **Camera.** `Camera` renders a low-res scene `baseVirtualHeight` px tall (540 by default; 432–810 via the Tầm nhìn setting 216–405 × 2). The camera scale is `0.5 * SCENE_MUL` (= 1): 1 virtual px = 1 world unit; `baseVirtualHeight` is the setting × `SCENE_MUL`.
  - Positions are pixel-snapped and smoothing is off.
  - The leftover sub-pixel camera offset is slid by the compositor, so the world glides.
- **Layer order in `Game.render()`:** backdrop (`river_backdrop.ts`) → floor/flora/chemistry → water reflections → decals → Y-sorted `DepthQueue` (`depth_renderer.ts`; `plaza_figures.ts` maps kinds 50–96) → lighting (`lighting.ts`) and glows (`render_passes.renderNightGlows`) → HUD on canvas (`TextOverlay`).
- **Compositor.** `gl_compositor.ts` is an optional WebGL2 post pass. It must degrade to the plain 2D canvas when `isActive` is false.
- **Quality.** `graphics_quality.ts` provides the THAP/VUA/CAO knobs.
- **Wind.** `wind.ts` is the single sway/wind source for grass, trees, plants and water.

### Art: two pipelines
1. **PNG sheets** in `public/assets/pixel`, loaded by `assets.ts` (`loadSheet`):
   - the hero `hero_v11` (64×64 frames, 30 rows = animations × S/E/N, flipped for W);
   - 21 zombie sheets, the bosses and the `affix_*` overlays;
   - the NPC sheets (`npc_crowd`, `npc_grandma`, `npc_fisherman`, `npc_poi`, `npc_roles`);
   - the `sheets/` FX with `fx_manifest.json`.
   - `hero_v11.json` is **not** read at runtime: its anchor and hand points are hardcoded in `finishHeroV11Sheet` (assets.ts). Keep them in sync.
2. **Code-drawn baked sprites** through `sprite_kit.ts`:
   - `Pix` buffer → `bake(key, w, h, ax, ay, draw, outline)` → `blit(ctx, b, x, y, flip, scale = 2)`.
   - `finish()` adds the outline, rim light and underside shade; `fx` pixels skip it.
   - Files: `village_props`, `critter_sprites`, `plant_sprites`, `spirit_sprites`, `trap_sprites`, `poi_sprites`, `boat_sprites`, `building_sprites`.
   - `sprite_gen.ts` builds the older procedural character sheets and the held guns.

## Working rules

### Drawing
- **Pixel density: 1 scene px = 1 world unit (decision B, 4 Dec 2026).** `SCENE_MUL = 2` in `camera.ts` makes the scene 960×540 (720×540 on 4:3), `pixelScale` 1. Sprites authored at 1 art px = 1 world unit (the 64×64 hero/zombie/NPC sheets) now show exactly as drawn; `zoom(2)` + `blit(..., 1)` bakes also show at the right size but their detail is 2×2 blocks (chunkier; new work uses zoom 1, see [§15.1b](docs/huong-dan-do-hoa/15-ve-map-va-vat-lon.md)); 1080p is an exact ×2. Before this the scene was 360×270 and such art lost 3 of 4 pixels. The rule underneath is unchanged: **drawing density = display density**. If `SCENE_MUL` or `pixelScale` ever changes, recompute every size.
  - **Characters are drawn 64×64 for real**, ~52 px tall (head 22–24), anchor (32, 61). No 32×32-doubled art (the old plan A is dropped; `docs/art_tests/hero_native.cjs` is only a reference for ASCII faces and outlines).
  - **Quality thresholds in virtual px must be multiplied by `SCENE_MUL`** (done in atmosphere, river_backdrop, water_renderer, lighting). Low-res buffers (lighting 288×162, shadows capped at 324 rows, water reflections) are intentionally softer than sprites.
  - **World art still at 2 units/px** (tiles, paddies, grass, trees, houses, water) looks chunkier than characters. Keep characters high-contrast so they stand out; redraw the world at 1 unit/px over time.
  - **Odd ratios to fix:** villagers (64/52 ≈ 1.23), tower guards (52 from 64), `fx_campfire` (40 from 64), `ctx.scale` squash on hero/zombie, rotated held guns. See [§3](docs/huong-dan-do-hoa/03-co-chuan.md) and [§11](docs/huong-dan-do-hoa/11-cac-loi-do-hoa-con-lai.md).
  - **Before a new character sheet goes in:** `node scripts/check_sheet.cjs <json> 52`, `node scripts/art_as_shown.cjs <png> 64 64 64`, sync `finishHeroV11Sheet` and `player.ts`, gate the old overlays, then the in-game matrix of [§14.3](docs/huong-dan-do-hoa/14-tich-hop-vao-game.md) (time, weather, ground, directions, animations, guns, resolutions). The user approves the screenshots before the old sheet is replaced. Full design and QA guide: [§13](docs/huong-dan-do-hoa/13-thiet-ke-nhan-vat-co-gu.md)–[§14](docs/huong-dan-do-hoa/14-tich-hop-vao-game.md) of the art guide.
  - Scale reference: a villager is about 52 units tall and a door is 28×60.
- **Frame size ([R15](docs/huong-dan-do-hoa/02-quy-tac-vang.md) and [section 15](docs/huong-dan-do-hoa/15-ve-map-va-vat-lon.md)).** Authoring frame is at least 64×64; larger objects get larger frames (96/128/192/256), always 1 art px = 1 world unit. The art guide (character design, map and large-object rules, QA matrix, `scripts/check_sheet.cjs`) is [docs/huong-dan-do-hoa/](docs/huong-dan-do-hoa/), sections [13](docs/huong-dan-do-hoa/13-thiet-ke-nhan-vat-co-gu.md)–[15](docs/huong-dan-do-hoa/15-ve-map-va-vat-lon.md); read it before drawing.
- **Colours.** Take them from the `style_ref.ts` ramps and shade with `shade(c, f)` from `sprite_kit.ts`, which only returns `SHADE_TABLE` colours. A new material needs a new `SHADE_TABLE` entry, or `audit_palette` fails. Follow docs/STYLE_REF.md: light from the top-left, no pure black or white, dither instead of gradients.
- **Animation.** Put the quantised frame or sway value in the bake key, never raw time. Draw smoke, flames, drips and ripples live on top of the baked sprite.
- **Shadows.** Use `footShadow` / `drawContactShadow` for ground contact; never bake a foot shadow into a sprite.
- **Old overlays.** Code-drawn extras on the character (`Player.gear`, the scarf ribbon) were sized for the old sheets. Gate them with `heroV11` checks, like player.ts does.

### Gameplay changes
- **New E-interactable.** It needs four parts:
  - state, plus its reset in `startNewRun`;
  - an E branch in `tryDeltaInteract`;
  - a `promptScreen` label;
  - a draw call.
- **New village fixtures** go after the teller in `startNewRun`, using the shared `taken` list. Keep them at least 100 from `delta.pois` and clear of roofs (`inHouse(x, y, 130)` and `inHouse(x, y + 120, 60)`). Give the search loop 250+ tries.
- **Reset anchors.** Lines such as `this.crows = []` and `this.turtleNest = null` occur both in `updateDeltaCycle` and in `startNewRun`.
  - When patching, anchor run-start resets on a line found only in `startNewRun`, e.g. `this.bigMap = false;`.
  - `scripts/check_run_reset.ts` asserts that a list of resets is present in that body; add new ones there.

### Editing workflow
- **Patch scripts.** Edit the big files (`game.ts`, `village.ts`, `player.ts`) with Node `.cjs` patch scripts.
  - Normalise CRLF to LF first.
  - Require each anchor to occur exactly once.
  - Pass replacements as functions, so `$$` survives.
  - Don't put backticks or `${}` inside `node -e`; write a file instead. Python is unavailable.
- **Browser testing.** Use the app's preview with `window.game`:
  - start a run with `g.startNewRun(...)`, close the open dialogs and set `g.state = 'PLAYING'`;
  - jump time by setting both `g.dayCycle.time01` and `g.prevDayTime` just before a mark.
  - The title splash covers the canvas for 10–20 s after a new run, so wait with the browser's wait action before screenshotting.
- **Performance.** Time `g.render()` in a loop and aim for about 7 ms. The first frames spike while sprites bake.
