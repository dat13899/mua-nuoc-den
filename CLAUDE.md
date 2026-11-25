# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"DEADLINE: SECTOR 04", a top-down pixel-art zombie horde survival shooter. Vanilla TypeScript + Vite, no game engine or UI framework, no runtime dependencies. All player-facing text (HTML, UI strings, upgrade/perk descriptions) is in **Vietnamese**; keep new UI text in Vietnamese.

## Commands

```powershell
npm run dev       # Vite dev server on http://localhost:3000
npm run build     # tsc (type-check only, noEmit) then vite build -> dist/
npm run preview   # serve dist/
```

There is no test runner and no linter. `npm run build` (or `npx tsc`) is the correctness check: `tsconfig.json` is `strict` with `noUnusedLocals` / `noUnusedParameters`, so unused variables fail the build.

`dist/` is build output, don't edit it. `pngjs` / `jpeg-js` are dev deps with no script in the repo using them (likely leftovers from asset generation).

## Architecture

Entry: `index.html` → `src/main.ts` → `new Game(canvas)`. `index.html` holds all the HUD, menus and `<dialog>` modals as static markup; `src/ui.ts` (`UIController`) binds to them by element id/selector and only updates them. Adding UI means editing both `index.html` (+ `src/style.css`) and `ui.ts`.

`src/game.ts` (`Game`) is the hub and owns everything: state machine (`GameState`), the `requestAnimationFrame` loop (dt clamped to 50 ms, hit-stop pauses updates), all entity arrays, and most gameplay interactions (bullets vs zombies, explosions, props, map hazards, pickups). Subsystems are plain classes it constructs and calls each frame, passing in whatever other subsystems they need (e.g. `lighting.ts` receives terrain/zombies/bullets); cross-subsystem behavior lives in Game rather than in the subsystems.

Key subsystems:
- `terrain.ts`: `MAP_CATALOG` and per-map layout (walls, barrels, pylons, map-specific hazards like subway trains, laser gates, cryo vats) plus floor rendering. Four maps: `MapId` in `types.ts`.
- `flow_field.ts`: grid pathfinding toward the player; zombies steer with it. `spatial_grid.ts`: generic `SpatialGrid<T>` for neighbor/collision queries (Game reuses scratch arrays to avoid allocation).
- `chemistry.ts`: `ChemistryGrid` of surface cells (water/oil/acid/ice) that interact with fire, shock, cryo; also drives water reflection clipping.
- `spawner.ts`: waves, mutators, drops, extraction beacon. `zombie.ts` / `player.ts` / `bullet.ts`: entities with their own update + render.
- Data catalogs (edit these to tune content): `weapons.ts` (`WEAPON_DEFINITIONS`), `zombie.ts` (`ZOMBIE_DEFINITIONS`), `operators.ts`, `perks.ts`, `achievements.ts`, `meta.ts` (`META_UPGRADE_DEFS`). Shared types/enums all live in `types.ts`.
- `meta.ts`: persistent progression + settings in `localStorage` (key `zombie_sector04_meta_v2`, migrates v1 and a legacy high-score key). Changing `MetaSaveData` shape needs migration handling in `MetaManager`.
- `audio.ts`: all sound and music is procedurally synthesized via Web Audio, no audio files.

### Rendering pipeline

- Low-res pixel art: `Camera` renders to a virtual resolution of 270 px tall (width from aspect), world-to-virtual scale is a fixed 0.5 (1 virtual px = 2 world units). Positions are snapped to integers and `imageSmoothingEnabled = false`; keep new drawing pixel-snapped.
- `Game.render()` draws in layers to the 2D context returned by `glCompositor.beginSceneRender()`: parallax backdrop → floor/flora/chemistry → water reflections (`water_renderer.ts`) → decals/drops → Y-sorted `DepthQueue` (`depth_renderer.ts`, sorted by foot Y, for walls, props, zombies, player) → lighting (`lighting.ts`) and effects → HUD-on-canvas (crosshair, offscreen indicators).
- `gl_compositor.ts`: optional WebGL2 post-process pass (fog, chromatic aberration, shockwaves, bullet-time) onto `#glCanvas`. Must degrade gracefully: when `isActive` is false (no WebGL2 or disabled in settings) the 2D canvas is presented directly.
- `palette.ts`: fixed color palette and pixel text/line helpers.

### Assets

Static files under `public/assets/` are served at `/assets/...` and loaded by `GameAssets` in `assets.ts` (`pixel/` sprites and tiles, `sheets/` animation sheets with frame metadata declared in `assets.ts`, `ui/` portraits/banner). Images load asynchronously; rendering code must tolerate not-yet-loaded images (floor cache is invalidated on load).
