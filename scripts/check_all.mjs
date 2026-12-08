// Run every phase check in order (GĐ1 -> GĐ2 -> GĐ3 ...). Each check
// script exits non-zero on failure; this one aggregates and exits
// non-zero if any phase fails. Run: node scripts/check_all.mjs
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const scripts = readdirSync('scripts')
  .filter((f) => /^check_phase\d+\.mjs$/.test(f))
  .sort();
if (scripts.length === 0) {
  console.log('no phase check scripts found');
  process.exit(1);
}
let failed = false;
for (const s of scripts) {
  console.log(`\n=== ${s} ===`);
  const r = spawnSync(process.execPath, [`scripts/${s}`], { stdio: 'inherit' });
  if (r.status !== 0) {
    failed = true;
    console.log(`!! ${s} FAILED (exit ${r.status})`);
  }
}
// UI/HUD readability check (not a numbered phase)
console.log('\n=== check_ui.mjs ===');
const ui = spawnSync(process.execPath, ['scripts/check_ui.mjs'], { stdio: 'inherit' });
if (ui.status !== 0) {
  failed = true;
  console.log(`!! check_ui.mjs FAILED (exit ${ui.status})`);
}
// Mobile touch controls check (not a numbered phase)
console.log('\n=== check_mobile.mjs ===');
const mobile = spawnSync(process.execPath, ['scripts/check_mobile.mjs'], { stdio: 'inherit' });
if (mobile.status !== 0) {
  failed = true;
  console.log(`!! check_mobile.mjs FAILED (exit ${mobile.status})`);
}
// Shove (Space) surfaced: key table + hint bar + touch button (fix-shove)
console.log('\n=== check_shove.mjs ===');
const shove = spawnSync(process.execPath, ['scripts/check_shove.mjs'], { stdio: 'inherit' });
if (shove.status !== 0) {
  failed = true;
  console.log(`!! check_shove.mjs FAILED (exit ${shove.status})`);
}
// Post-UI-polish corner-anchor fix check (not a numbered phase)
console.log('\n=== check_anchor.mjs ===');
const anchor = spawnSync(process.execPath, ['scripts/check_anchor.mjs'], { stdio: 'inherit' });
if (anchor.status !== 0) {
  failed = true;
  console.log(`!! check_anchor.mjs FAILED (exit ${anchor.status})`);
}
// HiDPI display scaling check (not a numbered phase)
console.log('\n=== check_display.mjs ===');
const display = spawnSync(process.execPath, ['scripts/check_display.mjs'], { stdio: 'inherit' });
if (display.status !== 0) {
  failed = true;
  console.log(`!! check_display.mjs FAILED (exit ${display.status})`);
}
// World-variety check (not a numbered phase)
console.log('\n=== check_world.mjs ===');
const world = spawnSync(process.execPath, ['scripts/check_world.mjs'], { stdio: 'inherit' });
if (world.status !== 0) {
  failed = true;
  console.log(`!! check_world.mjs FAILED (exit ${world.status})`);
}
// Firearms check (GĐ11 — not a numbered phase)
console.log('\n=== check_firearms.mjs ===');
const firearms = spawnSync(process.execPath, ['scripts/check_firearms.mjs'], { stdio: 'inherit' });
if (firearms.status !== 0) {
  failed = true;
  console.log(`!! check_firearms.mjs FAILED (exit ${firearms.status})`);
}
// eye-fix2 check (not a numbered phase)
console.log('\n=== check_eyefix2.mjs ===');
const eyefix2 = spawnSync(process.execPath, ['scripts/check_eyefix2.mjs'], { stdio: 'inherit' });
if (eyefix2.status !== 0) {
  failed = true;
  console.log(`!! check_eyefix2.mjs FAILED (exit ${eyefix2.status})`);
}
// Helicopter event check (GĐ12 — not a numbered phase)
console.log('\n=== check_helicopter.mjs ===');
const heli = spawnSync(process.execPath, ['scripts/check_helicopter.mjs'], { stdio: 'inherit' });
if (heli.status !== 0) {
  failed = true;
  console.log(`!! check_helicopter.mjs FAILED (exit ${heli.status})`);
}
// Helicopter end-to-end verification (GĐ12 full-run simulation)
console.log('\n=== check_heli_verify.mjs ===');
const heliVerify = spawnSync(process.execPath, ['scripts/check_heli_verify.mjs'], { stdio: 'inherit' });
if (heliVerify.status !== 0) {
  failed = true;
  console.log(`!! check_heli_verify.mjs FAILED (exit ${heliVerify.status})`);
}
// eye-fix3 check (not a numbered phase)
console.log('\n=== check_eyefix3.mjs ===');
const eyefix3 = spawnSync(process.execPath, ['scripts/check_eyefix3.mjs'], { stdio: 'inherit' });
if (eyefix3.status !== 0) {
  failed = true;
  console.log(`!! check_eyefix3.mjs FAILED (exit ${eyefix3.status})`);
}
// eye-fix4 check (not a numbered phase)
console.log('\n=== check_eyefix4.mjs ===');
const eyefix4 = spawnSync(process.execPath, ['scripts/check_eyefix4.mjs'], { stdio: 'inherit' });
if (eyefix4.status !== 0) {
  failed = true;
  console.log(`!! check_eyefix4.mjs FAILED (exit ${eyefix4.status})`);
}
// e2e audit (GĐ10 flows: pause/continue/permadeath/autosave/corrupt saves)
console.log('\n=== check_e2e.mjs ===');
const e2e = spawnSync(process.execPath, ['scripts/check_e2e.mjs'], { stdio: 'inherit' });
if (e2e.status !== 0) {
  failed = true;
  console.log(`!! check_e2e.mjs FAILED (exit ${e2e.status})`);
}
// eye-fix5 check (not a numbered phase)
console.log('\n=== check_eyefix5.mjs ===');
const eyefix5 = spawnSync(process.execPath, ['scripts/check_eyefix5.mjs'], { stdio: 'inherit' });
if (eyefix5.status !== 0) {
  failed = true;
  console.log(`!! check_eyefix5.mjs FAILED (exit ${eyefix5.status})`);
}
// zombie-density check (Zomboid town density: 200 start / cap 400 Normal)
console.log('\n=== check_zombie_density.mjs ===');
const zombieDensity = spawnSync(process.execPath, ['scripts/check_zombie_density.mjs'], { stdio: 'inherit' });
if (zombieDensity.status !== 0) {
  failed = true;
  console.log(`!! check_zombie_density.mjs FAILED (exit ${zombieDensity.status})`);
}
// eye-fix6 check (not a numbered phase)
console.log('\n=== check_eyefix6.mjs ===');
const eyefix6 = spawnSync(process.execPath, ['scripts/check_eyefix6.mjs'], { stdio: 'inherit' });
if (eyefix6.status !== 0) {
  failed = true;
  console.log(`!! check_eyefix6.mjs FAILED (exit ${eyefix6.status})`);
}
// eye-fix11 check (loop11 — 3 leftover bugs from the đợt 6 eye-check:
// Bạch Mai gate preset, stale street label after teleport, 2nd
// character keeping the previous occupation)
console.log('\n=== check_eyefix11.mjs ===');
const eyefix11 = spawnSync(process.execPath, ['scripts/check_eyefix11.mjs'], { stdio: 'inherit' });
if (eyefix11.status !== 0) {
  failed = true;
  console.log(`!! check_eyefix11.mjs FAILED (exit ${eyefix11.status})`);
}
// House alarms check (GĐ13 — not a numbered phase)
console.log('\n=== check_alarms.mjs ===');
const alarms = spawnSync(process.execPath, ['scripts/check_alarms.mjs'], { stdio: 'inherit' });
if (alarms.status !== 0) {
  failed = true;
  console.log(`!! check_alarms.mjs FAILED (exit ${alarms.status})`);
}
// loot-respawn check (GĐ13 — world containers refill 7 game-days after being looted)
console.log('\n=== check_loot_respawn.mjs ===');
const lootRespawn = spawnSync(process.execPath, ['scripts/check_loot_respawn.mjs'], { stdio: 'inherit' });
if (lootRespawn.status !== 0) {
  failed = true;
  console.log(`!! check_loot_respawn.mjs FAILED (exit ${lootRespawn.status})`);
}
// GĐ13 corpse-loot check (dead zombies leave lootable corpses)
console.log('\n=== check_corpse_loot.mjs ===');
const corpseLoot = spawnSync(process.execPath, ['scripts/check_corpse_loot.mjs'], { stdio: 'inherit' });
if (corpseLoot.status !== 0) {
  failed = true;
  console.log(`!! check_corpse_loot.mjs FAILED (exit ${corpseLoot.status})`);
}
// GĐ13 skill books check (5 volumes per learnable skill, x3 XP in range)
console.log('\n=== check_books.mjs ===');
const books = spawnSync(process.execPath, ['scripts/check_books.mjs'], { stdio: 'inherit' });
if (books.status !== 0) {
  failed = true;
  console.log(`!! check_books.mjs FAILED (exit ${books.status})`);
}
// GĐ45 VHS skill tapes check (1 tape per learnable skill, flat XP once, powered TV)
console.log('\n=== check_vhs.mjs ===');
const vhs = spawnSync(process.execPath, ['scripts/check_vhs.mjs'], { stdio: 'inherit' });
if (vhs.status !== 0) {
  failed = true;
  console.log(`!! check_vhs.mjs FAILED (exit ${vhs.status})`);
}
// portrait-fix check (portrait = playable in MapScene, blocking prompt
// only in Creation/Menu — see check_portrait.mjs header)
console.log('\n=== check_portrait.mjs ===');
const portrait = spawnSync(process.execPath, ['scripts/check_portrait.mjs'], { stdio: 'inherit' });
if (portrait.status !== 0) {
  failed = true;
  console.log(`!! check_portrait.mjs FAILED (exit ${portrait.status})`);
}
// fix-touch-portrait check (A6 floating joystick + tap-no-longer-attacks
// + A7 playable portrait)
console.log('\n=== check_touch2.mjs ===');
const touch2 = spawnSync(process.execPath, ['scripts/check_touch2.mjs'], { stdio: 'inherit' });
if (touch2.status !== 0) {
  failed = true;
  console.log(`!! check_touch2.mjs FAILED (exit ${touch2.status})`);
}
// GĐ14 electrical check (14th skill: hotwire by either skill, flashlight /
// handheld radio / motion sensor crafts, generator wear + repair)
console.log('\n=== check_electrical.mjs ===');
const electrical = spawnSync(process.execPath, ['scripts/check_electrical.mjs'], { stdio: 'inherit' });
if (electrical.status !== 0) {
  failed = true;
  console.log(`!! check_electrical.mjs FAILED (exit ${electrical.status})`);
}
// GĐ14 metalworking check (welding: steel plates, body welds, forged weapons)
console.log('\n=== check_metalworking.mjs ===');
const metalworking = spawnSync(process.execPath, ['scripts/check_metalworking.mjs'], { stdio: 'inherit' });
if (metalworking.status !== 0) {
  failed = true;
  console.log(`!! check_metalworking.mjs FAILED (exit ${metalworking.status})`);
}
// GĐ14 fire check (campfires / molotovs / burning corpses — fire never spreads)
console.log('\n=== check_fire.mjs ===');
const fire = spawnSync(process.execPath, ['scripts/check_fire.mjs'], { stdio: 'inherit' });
if (fire.status !== 0) {
  failed = true;
  console.log(`!! check_fire.mjs FAILED (exit ${fire.status})`);
}
// GĐ14 tailoring check (may vá: rách đồ, vá, lót, túi vải, save/load)
console.log('\n=== check_tailoring.mjs ===');
const tailoring = spawnSync(process.execPath, ['scripts/check_tailoring.mjs'], { stdio: 'inherit' });
if (tailoring.status !== 0) {
  failed = true;
  console.log(`!! check_tailoring.mjs FAILED (exit ${tailoring.status})`);
}
// GĐ15 traits check (9 new traits: points, opposites, skin/heal/forage/cold/groan hooks, creation layout)
console.log('\n=== check_traits.mjs ===');
const traits = spawnSync(process.execPath, ['scripts/check_traits.mjs'], { stdio: 'inherit' });
if (traits.status !== 0) {
  failed = true;
  console.log(`!! check_traits.mjs FAILED (exit ${traits.status})`);
}
// GĐ15 trapping check (bẫy thú: snare / cage, bait, catch rolls, raw meat, save/load)
console.log('\n=== check_trapping.mjs ===');
const trapping = spawnSync(process.execPath, ['scripts/check_trapping.mjs'], { stdio: 'inherit' });
if (trapping.status !== 0) {
  failed = true;
  console.log(`!! check_trapping.mjs FAILED (exit ${trapping.status})`);
}
// PIXELLAB TRIAL check (sprite swap: sheets, direction map, frame timing, scene wiring, rollback)
console.log('\n=== check_ninjapix.mjs ===');
const ninjapix = spawnSync(process.execPath, ['scripts/check_ninjapix.mjs'], { stdio: 'inherit' });
if (ninjapix.status !== 0) {
  failed = true;
  console.log(`!! check_ninjapix.mjs FAILED (exit ${ninjapix.status})`);
}
// Controls rework check (Zomboid-standard key bindings, Controls screen, touch best practice)
console.log('\n=== check_controls.mjs ===');
const controls = spawnSync(process.execPath, ['scripts/check_controls.mjs'], { stdio: 'inherit' });
if (controls.status !== 0) {
  failed = true;
  console.log(`!! check_controls.mjs FAILED (exit ${controls.status})`);
}
// Aim + camera check (A1/A3 fix-aim-camera: PC mouse aim for melee,
// iso-correct gun aim, left-click attack only, right-drag camera pan
// with ~1s return — not a numbered phase)
console.log('\n=== check_aimcam.mjs ===');
const aimcam = spawnSync(process.execPath, ['scripts/check_aimcam.mjs'], { stdio: 'inherit' });
if (aimcam.status !== 0) {
  failed = true;
  console.log(`!! check_aimcam.mjs FAILED (exit ${aimcam.status})`);
}
// fix-tutorial-rebind check (B5 5-step new-player tutorial + A9 key
// rebind + health panel at 390px — not a numbered phase)
console.log('\n=== check_tutorial.mjs ===');
const tutorial = spawnSync(process.execPath, ['scripts/check_tutorial.mjs'], { stdio: 'inherit' });
if (tutorial.status !== 0) {
  failed = true;
  console.log(`!! check_tutorial.mjs FAILED (exit ${tutorial.status})`);
}
// uiux-hud check (unified screen-space UI layout: scale, clusters,
// panels, zoom independence — not a numbered phase)
console.log('\n=== check_uiux.mjs ===');
const uiux = spawnSync(process.execPath, ['scripts/check_uiux.mjs'], { stdio: 'inherit' });
if (uiux.status !== 0) {
  failed = true;
  console.log(`!! check_uiux.mjs FAILED (exit ${uiux.status})`);
}
// GĐ16 (3/3) surface-detail check (seeded ground + wall dressing:
// litter / cracks / puddles / grime / poles / laundry / AC / signs)
console.log('\n=== check_surfacedetail.mjs ===');
const surfacedetail = spawnSync(process.execPath, ['scripts/check_surfacedetail.mjs'], { stdio: 'inherit' });
if (surfacedetail.status !== 0) {
  failed = true;
  console.log(`!! check_surfacedetail.mjs FAILED (exit ${surfacedetail.status})`);
}
// GĐ16 (2/3) world-cover check (ground types cover the whole map:
// sidewalk / alley / yard / park / market / site / grass)
console.log('\n=== check_worldcover.mjs ===');
const worldcover = spawnSync(process.execPath, ['scripts/check_worldcover.mjs'], { stdio: 'inherit' });
if (worldcover.status !== 0) {
  failed = true;
  console.log(`!! check_worldcover.mjs FAILED (exit ${worldcover.status})`);
}
// GĐ16 (1/3) blocks check (real-street blocks + population: coverage,
// allocation, loot simulation, scene wiring)
console.log('\n=== check_blocks.mjs ===');
const blocks = spawnSync(process.execPath, ['scripts/check_blocks.mjs'], { stdio: 'inherit' });
if (blocks.status !== 0) {
  failed = true;
  console.log(`!! check_blocks.mjs FAILED (exit ${blocks.status})`);
}
// GĐ17 windows, curtains & multi-story floors check
console.log('\n=== check_gd17_windows_floors.mjs ===');
const gd17 = spawnSync(process.execPath, ['scripts/check_gd17_windows_floors.mjs'], { stdio: 'inherit' });
if (gd17.status !== 0) {
  failed = true;
  console.log(`!! check_gd17_windows_floors.mjs FAILED (exit ${gd17.status})`);
}
// GĐ18 vision cone occlusion & dynamic night lighting check
console.log('\n=== check_gd18_vision_light.mjs ===');
const gd18 = spawnSync(process.execPath, ['scripts/check_gd18_vision_light.mjs'], { stdio: 'inherit' });
if (gd18.status !== 0) {
  failed = true;
  console.log(`!! check_gd18_vision_light.mjs FAILED (exit ${gd18.status})`);
}
// GĐ19 Hanoi 1993 two-wheelers & landmarks check
console.log('\n=== check_gd19_hanoi1993.mjs ===');
const gd19 = spawnSync(process.execPath, ['scripts/check_gd19_hanoi1993.mjs'], { stdio: 'inherit' });
if (gd19.status !== 0) {
  failed = true;
  console.log(`!! check_gd19_hanoi1993.mjs FAILED (exit ${gd19.status})`);
}
// GĐ20 paper map notes, survivor safehouses & shared-world legacy check
console.log('\n=== check_gd20_meta_world.mjs ===');
const gd20 = spawnSync(process.execPath, ['scripts/check_gd20_meta_world.mjs'], { stdio: 'inherit' });
if (gd20.status !== 0) {
  failed = true;
  console.log(`!! check_gd20_meta_world.mjs FAILED (exit ${gd20.status})`);
}
// GĐ21 8-dir pixel sprites & sprite pooling perf check
console.log('\n=== check_gd21_sprites_perf.mjs ===');
const gd21 = spawnSync(process.execPath, ['scripts/check_gd21_sprites_perf.mjs'], { stdio: 'inherit' });
if (gd21.status !== 0) {
  failed = true;
  console.log(`!! check_gd21_sprites_perf.mjs FAILED (exit ${gd21.status})`);
}
// GĐ22 WebGL lightmap, sun shadows, vignette & graphics presets check
console.log('\n=== check_gd22_lighting_atmosphere.mjs ===');
const gd22 = spawnSync(process.execPath, ['scripts/check_gd22_lighting_atmosphere.mjs'], { stdio: 'inherit' });
if (gd22.status !== 0) {
  failed = true;
  console.log(`!! check_gd22_lighting_atmosphere.mjs FAILED (exit ${gd22.status})`);
}
// GĐ23 procedural surface grain, lake ripples & Hanoi 1993 architecture check
console.log('\n=== check_gd23_textures_architecture.mjs ===');
const gd23 = spawnSync(process.execPath, ['scripts/check_gd23_textures_architecture.mjs'], { stdio: 'inherit' });
if (gd23.status !== 0) {
  failed = true;
  console.log(`!! check_gd23_textures_architecture.mjs FAILED (exit ${gd23.status})`);
}
// GĐ24 Hanoi 1993 survivor, 4 car types, 4 Hanoi trees & corpses sprites check
console.log('\n=== check_gd24_world_sprites.mjs ===');
const gd24 = spawnSync(process.execPath, ['scripts/check_gd24_world_sprites.mjs'], { stdio: 'inherit' });
if (gd24.status !== 0) {
  failed = true;
  console.log(`!! check_gd24_world_sprites.mjs FAILED (exit ${gd24.status})`);
}
// GĐ25 combat blood decals, gun/glass VFX & ambient particles check
console.log('\n=== check_gd25_vfx_particles.mjs ===');
const gd25 = spawnSync(process.execPath, ['scripts/check_gd25_vfx_particles.mjs'], { stdio: 'inherit' });
if (gd25.status !== 0) {
  failed = true;
  console.log(`!! check_gd25_vfx_particles.mjs FAILED (exit ${gd25.status})`);
}
// GĐ26 item icons, Zomboid Moodles & desktop quick hotbar check
console.log('\n=== check_gd26_ui_icons_moodles.mjs ===');
const gd26 = spawnSync(process.execPath, ['scripts/check_gd26_ui_icons_moodles.mjs'], { stdio: 'inherit' });
if (gd26.status !== 0) {
  failed = true;
  console.log(`!! check_gd26_ui_icons_moodles.mjs FAILED (exit ${gd26.status})`);
}
// GĐ27 map details, clipped river, bridges, crosswalks, streetscape & rich Paper Map check
console.log('\n=== check_gd27_map_details.mjs ===');
const gd27 = spawnSync(process.execPath, ['scripts/check_gd27_map_details.mjs'], { stdio: 'inherit' });
if (gd27.status !== 0) {
  failed = true;
  console.log(`!! check_gd27_map_details.mjs FAILED (exit ${gd27.status})`);
}
// GĐ28 PWA fullscreen, mobile soft auto-aim & phone zoom check
console.log('\n=== check_gd28_mobile_pwa.mjs ===');
const gd28 = spawnSync(process.execPath, ['scripts/check_gd28_mobile_pwa.mjs'], { stdio: 'inherit' });
if (gd28.status !== 0) {
  failed = true;
  console.log(`!! check_gd28_mobile_pwa.mjs FAILED (exit ${gd28.status})`);
}
// GĐ29 Zomboid shove knockdown, ground stomp, multi-hit & zombie window climbing check
console.log('\n=== check_gd29_combat_windows.mjs ===');
const gd29 = spawnSync(process.execPath, ['scripts/check_gd29_combat_windows.mjs'], { stdio: 'inherit' });
if (gd29.status !== 0) {
  failed = true;
  console.log(`!! check_gd29_combat_windows.mjs FAILED (exit ${gd29.status})`);
}
// GĐ30 Hanoi 1993 meta events & survival milestones check
console.log('\n=== check_gd30_meta_milestones.mjs ===');
const gd30 = spawnSync(process.execPath, ['scripts/check_gd30_meta_milestones.mjs'], { stdio: 'inherit' });
if (gd30.status !== 0) {
  failed = true;
  console.log(`!! check_gd30_meta_milestones.mjs FAILED (exit ${gd30.status})`);
}
// GĐ31 extracted sceneHelpers modularity check
console.log('\n=== check_gd31_helpers_arch.mjs ===');
const gd31 = spawnSync(process.execPath, ['scripts/check_gd31_helpers_arch.mjs'], { stdio: 'inherit' });
if (gd31.status !== 0) {
  failed = true;
  console.log(`!! check_gd31_helpers_arch.mjs FAILED (exit ${gd31.status})`);
}
// GĐ32 Hanoi 1993 NPC survivors, barter & AI check
console.log('\n=== check_gd32_npcs_barter.mjs ===');
const gd32 = spawnSync(process.execPath, ['scripts/check_gd32_npcs_barter.mjs'], { stdio: 'inherit' });
if (gd32.status !== 0) {
  failed = true;
  console.log(`!! check_gd32_npcs_barter.mjs FAILED (exit ${gd32.status})`);
}
// GĐ33 Escape from Hanoi extraction campaign & challenge modes check
console.log('\n=== check_gd33_campaign_challenges.mjs ===');
const gd33 = spawnSync(process.execPath, ['scripts/check_gd33_campaign_challenges.mjs'], { stdio: 'inherit' });
if (gd33.status !== 0) {
  failed = true;
  console.log(`!! check_gd33_campaign_challenges.mjs FAILED (exit ${gd33.status})`);
}
// GĐ34 Paper-Doll clothing/backpacks, zombie professions & Stereo 3D spatial audio check
console.log('\n=== check_gd34_paperdoll_spatial_audio.mjs ===');
const gd34 = spawnSync(process.execPath, ['scripts/check_gd34_paperdoll_spatial_audio.mjs'], { stdio: 'inherit' });
if (gd34.status !== 0) {
  failed = true;
  console.log(`!! check_gd34_paperdoll_spatial_audio.mjs FAILED (exit ${gd34.status})`);
}
// GĐ35 Multi-zone Hanoi registry, manifest gating & real border portals check
console.log('\n=== check_gd35_multi_zone.mjs ===');
const gd35 = spawnSync(process.execPath, ['scripts/check_gd35_multi_zone.mjs'], { stdio: 'inherit' });
if (gd35.status !== 0) {
  failed = true;
  console.log(`!! check_gd35_multi_zone.mjs FAILED (exit ${gd35.status})`);
}
// GĐ36 Co-op 2–4p protocol, CoopRoom authority/anti-teleport, CoopClient & isolated Worker check
console.log('\n=== check_gd36_coop_protocol.mjs ===');
const gd36 = spawnSync(process.execPath, ['scripts/check_gd36_coop_protocol.mjs'], { stdio: 'inherit' });
if (gd36.status !== 0) {
  failed = true;
  console.log(`!! check_gd36_coop_protocol.mjs FAILED (exit ${gd36.status})`);
}
// GĐ37 Living Colony safehouse claiming, NPC jobs & perimeter defense traps check
console.log('\n=== check_gd37_colony.mjs ===');
const gd37 = spawnSync(process.execPath, ['scripts/check_gd37_colony.mjs'], { stdio: 'inherit' });
if (gd37.status !== 0) {
  failed = true;
  console.log(`!! check_gd37_colony.mjs FAILED (exit ${gd37.status})`);
}
// GĐ38 Hanoi Typhoon, lightning & urban floodwaters / motorbike stall check
console.log('\n=== check_gd38_typhoon_flood.mjs ===');
const gd38 = spawnSync(process.execPath, ['scripts/check_gd38_typhoon_flood.mjs'], { stdio: 'inherit' });
if (gd38.status !== 0) {
  failed = true;
  console.log(`!! check_gd38_typhoon_flood.mjs FAILED (exit ${gd38.status})`);
}
// GĐ39 1972 B52 wartime bunkers, sewer escape hatches & Knox suppressant serum check
console.log('\n=== check_gd39_bunkers_bachmai.mjs ===');
const gd39 = spawnSync(process.execPath, ['scripts/check_gd39_bunkers_bachmai.mjs'], { stdio: 'inherit' });
if (gd39.status !== 0) {
  failed = true;
  console.log(`!! check_gd39_bunkers_bachmai.mjs FAILED (exit ${gd39.status})`);
}
// GĐ40 Red Alert Siege Nights & 3 Hanoi special infected mutations check
console.log('\n=== check_gd40_siege_specials.mjs ===');
const gd40 = spawnSync(process.execPath, ['scripts/check_gd40_siege_specials.mjs'], { stdio: 'inherit' });
if (gd40.status !== 0) {
  failed = true;
  console.log(`!! check_gd40_siege_specials.mjs FAILED (exit ${gd40.status})`);
}
// GĐ41 Zomboid 2.5D architecture AO, damp plinths, roofs, road curbs & 1993 tile floors check
console.log('\n=== check_gd41_zomboid_arch.mjs ===');
const gd41 = spawnSync(process.execPath, ['scripts/check_gd41_zomboid_arch.mjs'], { stdio: 'inherit' });
if (gd41.status !== 0) {
  failed = true;
  console.log(`!! check_gd41_zomboid_arch.mjs FAILED (exit ${gd41.status})`);
}
// GĐ42 Zomboid raycasted FOV shadow shroud, wall-clipped flashlight beam & wet rain sheen check
console.log('\n=== check_gd42_zomboid_fov.mjs ===');
const gd42 = spawnSync(process.execPath, ['scripts/check_gd42_zomboid_fov.mjs'], { stdio: 'inherit' });
if (gd42.status !== 0) {
  failed = true;
  console.log(`!! check_gd42_zomboid_fov.mjs FAILED (exit ${gd42.status})`);
}
// GĐ43 Zomboid 2:1 isometric furniture & street/base props PNG sprite atlases check
console.log('\n=== check_gd43_zomboid_atlas.mjs ===');
const gd43 = spawnSync(process.execPath, ['scripts/check_gd43_zomboid_atlas.mjs'], { stdio: 'inherit' });
if (gd43.status !== 0) {
  failed = true;
  console.log(`!! check_gd43_zomboid_atlas.mjs FAILED (exit ${gd43.status})`);
}
// GĐ44 Real painted Zomboid material textures, chunked terrain & building texture cache check
console.log('\n=== check_gd44_painted_world.mjs ===');
const gd44 = spawnSync(process.execPath, ['scripts/check_gd44_painted_world.mjs'], { stdio: 'inherit' });
if (gd44.status !== 0) {
  failed = true;
  console.log(`!! check_gd44_painted_world.mjs FAILED (exit ${gd44.status})`);
}
// GĐ45a Bạch Mai zone: real OSM data, manifest, south portal & return portals, hospital medical loot check
console.log('\n=== check_bachmai.mjs ===');
const bachmai = spawnSync(process.execPath, ['scripts/check_bachmai.mjs'], { stdio: 'inherit' });
if (bachmai.status !== 0) {
  failed = true;
  console.log(`!! check_bachmai.mjs FAILED (exit ${bachmai.status})`);
}
// GĐ46 Erosion: world overgrows with days survived (stage table,
// stage-gated cracks/grime, weeds, forage bonus, save round-trip)
console.log('\n=== check_erosion.mjs ===');
const erosion = spawnSync(process.execPath, ['scripts/check_erosion.mjs'], { stdio: 'inherit' });
if (erosion.status !== 0) {
  failed = true;
  console.log(`!! check_erosion.mjs FAILED (exit ${erosion.status})`);
}
// GĐ47 Exercise: push-ups / sit-ups / burpees / squats train Strength
// & Fitness (XP per set, fatigue cost, muscle strain + soreness,
// block conditions, interrupted-set progress, save round-trip)
console.log('\n=== check_exercise.mjs ===');
const exercise = spawnSync(process.execPath, ['scripts/check_exercise.mjs'], { stdio: 'inherit' });
if (exercise.status !== 0) {
  failed = true;
  console.log(`!! check_exercise.mjs FAILED (exit ${exercise.status})`);
}
// GĐ48 Car-exit: exit spots must be outside buildings (findExitSpot),
// the car-vs-zombie knockback is substepped (no jump through walls),
// and the driving buttons are reachable on narrow landscape screens
console.log('\n=== check_carexit.mjs ===');
const carexit = spawnSync(process.execPath, ['scripts/check_carexit.mjs'], { stdio: 'inherit' });
if (carexit.status !== 0) {
  failed = true;
  console.log(`!! check_carexit.mjs FAILED (exit ${carexit.status})`);
}
// GĐ50 Wall slide: diagonal walls no longer deadlock movement — on an
// exact dead stop the move slides along the wall tangent (probe-estimated
// normal -> perpendicular), substepped <=0.2m, never through a wall.
console.log('\n=== check_wallslide.mjs ===');
const wallslide = spawnSync(process.execPath, ['scripts/check_wallslide.mjs'], { stdio: 'inherit' });
if (wallslide.status !== 0) {
  failed = true;
  console.log(`!! check_wallslide.mjs FAILED (exit ${wallslide.status})`);
}
// GĐ49 UI fixes: paper-map Close button padded hit area, narrow
// landscape walking layout (500-844x390, never swept before), and the
// P/M key table (P = paper map, M = hotwire — no "M: Bản đồ" anywhere)
console.log('\n=== check_uifix49.mjs ===');
const uifix49 = spawnSync(process.execPath, ['scripts/check_uifix49.mjs'], { stdio: 'inherit' });
if (uifix49.status !== 0) {
  failed = true;
  console.log(`!! check_uifix49.mjs FAILED (exit ${uifix49.status})`);
}
// GĐ51 Weight: body weight follows daily calories (80 kg start,
// 35–140 clamp); under/overweight cut effective Strength/Fitness,
// speed, fatigue and healing; settled once per game-day; saved.
console.log('\n=== check_weight.mjs ===');
const weight = spawnSync(process.execPath, ['scripts/check_weight.mjs'], { stdio: 'inherit' });
if (weight.status !== 0) {
  failed = true;
  console.log(`!! check_weight.mjs FAILED (exit ${weight.status})`);
}
// GĐ52 Compost: rotten food + dry leaves in a composter bin become
// compost in 7 days (Zomboid: 14 — halved, see compost.ts); compost
// fertilizes a plot (+30% growth, +1 yield, one per crop cycle);
// leaves gathered 1-2 near trees; bin state rides in the save.
console.log('\n=== check_compost.mjs ===');
const compost = spawnSync(process.execPath, ['scripts/check_compost.mjs'], { stdio: 'inherit' });
if (compost.status !== 0) {
  failed = true;
  console.log(`!! check_compost.mjs FAILED (exit ${compost.status})`);
}
// GĐ54 Moodles 2: Boredom & Unhappiness (B42 mental moodles) — boredom
// thresholds 25/50/75 feed unhappiness from level 2 (no direct
// penalty); unhappiness thresholds 20/45/60/80 slow timed actions
// 1.25x/1.5x/1.75x/2x; reliefs from books/TV/VHS, exercise, varied
// work, cooked food; rotten food raises unhappiness; saved.
console.log('\n=== check_moodles2.mjs ===');
const moodles2 = spawnSync(process.execPath, ['scripts/check_moodles2.mjs'], { stdio: 'inherit' });
if (moodles2.status !== 0) {
  failed = true;
  console.log(`!! check_moodles2.mjs FAILED (exit ${moodles2.status})`);
}
// GĐ55 Moodles 3: Stress & Discomfort (the last two B42 mental
// moodles — the set is now complete) — stress thresholds 25/50/75/90
// weaken melee ~10%/level from Agitated, worsen gun accuracy 5%/
// level from Agitated, feed unhappiness from level 2; discomfort
// thresholds 20/40/60/80 have no direct penalty, feed stress +
// unhappiness from level 2; both decay when the cause is gone;
// entertainment calms stress; saved (GĐ54-era 2-field saves load).
console.log('\n=== check_moodles3.mjs ===');
const moodles3 = spawnSync(process.execPath, ['scripts/check_moodles3.mjs'], { stdio: 'inherit' });
if (moodles3.status !== 0) {
  failed = true;
  console.log(`!! check_moodles3.mjs FAILED (exit ${moodles3.status})`);
}
// GĐ53 Invest: the three eye-check failures — (1) paper-map Close
// button: scrollFactor is NOT inherited through a Phaser Container,
// so every interactive child of a scrollFactor(0) panel needs its
// own setScrollFactor(0) (verified by a verbatim hitTest replay);
// (2) wall slide through the JOYSTICK path at building corners
// (lookahead-validated corner fallback); (3) exercise reachable by
// key 3 (the pill loses to foraging on grass by design).
console.log('\n=== check_invest53.mjs ===');
const invest53 = spawnSync(process.execPath, ['scripts/check_invest53.mjs'], { stdio: 'inherit' });
if (invest53.status !== 0) {
  failed = true;
  console.log(`!! check_invest53.mjs FAILED (exit ${invest53.status})`);
}
// GĐ56 Smoking: cigarettes (stackable, 20/pack) + lighter (reused
// from GĐ14) — loot on shelves/counters/desks/trunks/police stations/
// corpses; a 2-game-minute timed smoke calms a Smoker's stress -5 and
// unhappiness -5 (B42) and does nothing for a non-smoker (no
// addiction); a Smoker's stress climbs after 2h smoke-free, ramping
// 0.1 -> 0.3/min to a ~13h peak; Smoker trait +3 points, exclusive
// with Athletic, starts with a pack + a lighter; blocked while
// driving / in water / chased; saved (old saves load fresh).
console.log('\n=== check_smoking.mjs ===');
const smoking = spawnSync(process.execPath, ['scripts/check_smoking.mjs'], { stdio: 'inherit' });
if (smoking.status !== 0) {
  failed = true;
  console.log(`!! check_smoking.mjs FAILED (exit ${smoking.status})`);
}
// GĐ57 car parts (battery / tire tread / brakes per car — Zomboid
// B41): battery 25-90% on spawn (start fails (1-charge/100)*0.5,
// 1% per crank, -0.3%/parked day, +3%/game-hour driving), tread
// 40-100% (top speed (1-0.15*flats)*(0.75+0.25*tread/100), grip
// 0.7+0.3*tread/100, -0.05%/100m, -1%/run-over), brakes 30-100%
// (decel 4+6*brakes/100 m/s², -0.03%/s braking, -0.06%/s hard
// braking above 15 m/s), engine -0.02%/100m + -1%/run-over above
// 15 m/s; repair order engine -> battery (Mech 1 + Elec 1, below
// 50%) -> brakes (Mech 2) -> tire -> body; old saves load at
// battery 60 / tread 70 / brakes 70.
console.log('\n=== check_carparts.mjs ===');
const carparts = spawnSync(process.execPath, ['scripts/check_carparts.mjs'], { stdio: 'inherit' });
if (carparts.status !== 0) {
  failed = true;
  console.log(`!! check_carparts.mjs FAILED (exit ${carparts.status})`);
}
// GĐ58 sleep quality (Zomboid B42: good bed −1h, average ±0, bad bed
// +1h, floor/ground ×0.7; poor surfaces reduce recovery and can leave
// you sore in the neck): hotel beds are the good ones, ordinary beds
// are Average, floor indoors / ground outdoors restore ×0.7 and heal
// ×0.7/×0.6; sore chance 25%/35% (+5% per consecutive rough night,
// cap +15%), sore pain 15 for 6 game-hours (painkillers suppress it);
// rough-night counter in the save (old saves load at 0).
console.log('\n=== check_sleep.mjs ===');
const sleep = spawnSync(process.execPath, ['scripts/check_sleep.mjs'], { stdio: 'inherit' });
if (sleep.status !== 0) {
  failed = true;
  console.log(`!! check_sleep.mjs FAILED (exit ${sleep.status})`);
}
// GĐ59 weight traits (Zomboid B41 selectable form — B42 made these
// dynamic states, but this game's trait system is point-based):
// Underweight +6 / Overweight +6 / Obese +10, mutually exclusive as
// one group; starting weights 55 / 105 / 110 kg (B41 starts 70/90/
// 105 would sit in this game's normal 60–100 band and be free
// points, so the starts are the smallest band-correct values inside
// Zomboid's documented presence ranges); Obese does NOT exclude
// Athletic (B42.18 game-files table); fresh run starts at the trait
// weight, old saves load at 80 kg.
console.log('\n=== check_weighttraits.mjs ===');
const weighttraits = spawnSync(process.execPath, ['scripts/check_weighttraits.mjs'], { stdio: 'inherit' });
if (weighttraits.status !== 0) {
  failed = true;
  console.log(`!! check_weighttraits.mjs FAILED (exit ${weighttraits.status})`);
}
// GĐ60 Blood: blood on the body from close kills + own wounds, the
// Hemophobic stress feed (threshold 25, 0.1 -> 0.4/min), washing it
// off at a sink / rain collector / river (3 game-minutes, −2
// unhappiness, 1 collector unit); Hemophobic corrected to +5 (B42
// game files); rain does NOT wash blood off (no source confirms it).
console.log('\n=== check_blood.mjs ===');
const blood = spawnSync(process.execPath, ['scripts/check_blood.mjs'], { stdio: 'inherit' });
if (blood.status !== 0) {
  failed = true;
  console.log(`!! check_blood.mjs FAILED (exit ${blood.status})`);
}
// GĐ61 Food poisoning: the binary 12h/8h status is now a 0..100 Sick
// ladder (B42: Queasy > 25, Nauseous > 50, Sick > 75, Fever > 90;
// only Fever drains HP; Sick+ can vomit; Well Fed doubles recovery;
// lemongrass −12/use with a 6h cooldown; antibiotics do NOT cure it).
// Rotten food asks first ("Ăn thật?"); a non-smoker's cigarette adds
// +14 sickness (GĐ56 deferred item); old saves migrate at load.
console.log('\n=== check_foodpoison.mjs ===');
const foodpoison = spawnSync(process.execPath, ['scripts/check_foodpoison.mjs'], { stdio: 'inherit' });
if (foodpoison.status !== 0) {
  failed = true;
  console.log(`!! check_foodpoison.mjs FAILED (exit ${foodpoison.status})`);
}
// GĐ62 Press: newspapers (boredom relief, no XP), skill magazines
// (flat 25 XP once, cap level 3, NO book x3) and the alarm clock
// (wake at a picked hour, 04:00-10:00, 3h/16h sleep bounds, 15m ring
// noise); loot on shelves/desks/schools; save/load of the read flags
// + progress + alarm hour.
console.log('\n=== check_press.mjs ===');
const press = spawnSync(process.execPath, ['scripts/check_press.mjs'], { stdio: 'inherit' });
if (press.status !== 0) {
  failed = true;
  console.log(`!! check_press.mjs FAILED (exit ${press.status})`);
}
// GĐ63 Meds: beta blockers (panic drain −4,050/h + new-panic cut 30%/
// dose, max 4, ~1h, sleeping ends it), sleeping pills (drowsiness
// 0.3 fatigue/min for 4h + ×1.5 sleep restore, re-dose refreshes,
// no overdose death), antidepressants (~2h delay, then −5
// unhappiness/hour for 12h; re-dose while active extends with no new
// delay); loot in cupboards/shelves/counters/desks/clinics; save/load.
console.log('\n=== check_meds.mjs ===');
const meds = spawnSync(process.execPath, ['scripts/check_meds.mjs'], { stdio: 'inherit' });
if (meds.status !== 0) {
  failed = true;
  console.log(`!! check_meds.mjs FAILED (exit ${meds.status})`);
}
// GĐ64 Zone transfer: a district hop used to reset the whole
// character to fresh (create() re-runs on scene.restart() and only
// runSeed/clock/vitals/medical/skills/inventory/kills/booksRead/
// vhsWatched/milestones/extraction/challengeMode rode along) —
// mood, smoking withdrawal, blood, weight, meds, muscle strain,
// rough nights, press, interrupted-read progress, panic, body temp,
// wetness, radio and the helicopter schedule + flight are now
// carried in a `character` slice (pure collect/restore in
// zonetransfer.ts, sanitized through the save validators); the
// per-district world state still stays behind by design.
console.log('\n=== check_zonetransfer.mjs ===');
const zonetransfer = spawnSync(process.execPath, ['scripts/check_zonetransfer.mjs'], { stdio: 'inherit' });
if (zonetransfer.status !== 0) {
  failed = true;
  console.log(`!! check_zonetransfer.mjs FAILED (exit ${zonetransfer.status})`);
}
// GĐ65 Alcohol: drinking cuts stress / unhappiness / boredom / panic
// (B42 — pzfans −10/−20 unhappiness, projectzom "cut stress and
// boredom", thegamer "panic reduced by drinking alcohol") and raises
// the 0..100 drunk meter (beer +15, strong spirits +35; empty
// stomach ×1.5; decays ~4/h); drunk slows movement, weakens melee
// swings, worsens gun accuracy, tires faster, cools the body, and
// at level 3+ can vomit; level 4 passes out on the floor. Strong
// spirits (rượu nếp / rượu thuốc) also disinfect wounds at 80% of a
// medical wipe (B42: spirits sterilize); beer cannot. Save/load +
// zone transfer carry the meter.
console.log('\n=== check_alcohol.mjs ===');
const alcohol = spawnSync(process.execPath, ['scripts/check_alcohol.mjs'], { stdio: 'inherit' });
if (alcohol.status !== 0) {
  failed = true;
  console.log(`!! check_alcohol.mjs FAILED (exit ${alcohol.status})`);
}
// GĐ66 Clothing: warmth already kept you warm in the cold (GĐ8) and
// waterproof was a boolean (raincoat / áo mưa blocked rain 100%).
// Now water resistance is graded (raincoat 100%, áo mưa cánh dơi
// 80%, torn layers leak more), warmth traps heat above 30°C ambient
// (a sweater in a 32°C midday makes you 'Nóng', a t-shirt does
// not — B42: "wear less clothing"), and the Health panel shows the
// totals line "Giữ ấm: X — Chống nước: Y%". No new save field — the
// worn outer layer was already serialized.
console.log('\n=== check_clothing.mjs ===');
const clothing = spawnSync(process.execPath, ['scripts/check_clothing.mjs'], { stdio: 'inherit' });
if (clothing.status !== 0) {
  failed = true;
  console.log(`!! check_clothing.mjs FAILED (exit ${clothing.status})`);
}
// GĐ67 Heavy load: Strength XP did not exist for carrying — melee
// (4/hit, 8/kill) and exercise sets (10 XP / 25 s) were the only
// sources. Now moving on foot at over 50% of the carry limit builds
// Strength (B42: "carrying more than 50% of the carry capacity" —
// pzwiki / pzfans / eso-ui; no published rate, so 0.15 / 0.30 /
// 0.40 XP per real second by load tier, calibrated to the game's
// other movement XP), through gainSkillXp like exercise. Standing
// still, driving and cycling earn nothing; a one-time hint shows
// per carrying session. No new save field — XP lives in SkillsState.
console.log('\n=== check_heavyload.mjs ===');
const heavyload = spawnSync(process.execPath, ['scripts/check_heavyload.mjs'], { stdio: 'inherit' });
if (heavyload.status !== 0) {
  failed = true;
  console.log(`!! check_heavyload.mjs FAILED (exit ${heavyload.status})`);
}
// GĐ68 Burns: fire used to be a flat HP tax (molotov pools dealt
// FIRE_DPS 15/s, campfires and burning corpses hurt nobody, and no
// burn wound existed at all). Now standing in fire opens / worsens
// a burn wound (B42: severity 50–100, bandaged 1.9–3.9 days, no
// Knox, no bleeding, cannot be stitched, bandaging stops the HP
// drain). A lit campfire only burns within 0.6 m of its centre and
// a burning corpse within 0.7 m, at half the pool's severity rate;
// driving / cycling protects the player. Burns ride in MedicalState,
// so no new save field and zone transfer carries them for free.
console.log('\n=== check_burns.mjs ===');
const burns = spawnSync(process.execPath, ['scripts/check_burns.mjs'], { stdio: 'inherit' });
if (burns.status !== 0) {
  failed = true;
  console.log(`!! check_burns.mjs FAILED (exit ${burns.status})`);
}
// GĐ82 Donor-gun repair (vanilla B42): the GĐ69 cleaning kit was a
// mod mechanic, so it is gone — a worn gun is repaired by combining
// it with a second gun of the same family (donor consumed, 1st
// repair 50% / 2nd 20% / later 10% of the missing condition, gated
// by Aiming 2/3/4). A 5s timed action spent only on completion,
// done from the bag panel ("Gộp súng") — deliberately NOT on the R
// chain (bandage > car repair > reload / clear jam). Old saves load
// with their cleaning kits dropped (see save.ts). New characters
// start with a 9mm pistol (loaded + 15 loose rounds) on top of the
// katana.
console.log('\n=== check_gunrepair.mjs ===');
const gunrepair = spawnSync(process.execPath, ['scripts/check_gunrepair.mjs'], { stdio: 'inherit' });
if (gunrepair.status !== 0) {
  failed = true;
  console.log(`!! check_gunrepair.mjs FAILED (exit ${gunrepair.status})`);
}
// GĐ70 Fishing: full fishing — rod wears -5 condition per caught
// fish and snaps at 0; Cá diếc joins as the 4th fish; species are
// gated by Fishing level via the B42 weight cap (roach/dace at 0,
// carp at 2, catfish at 4) with size small/medium/big by level
// (XP 12/18/24); catfish bite at night, carp at midday; winter
// months cut the bite chance x0.8. Vanilla B42 wears the LINE in
// the fight, not the rod per catch — the difference is documented
// in fishing.ts (line+rod abstracted into one rod condition).
console.log('\n=== check_fishing.mjs ===');
const fishing = spawnSync(process.execPath, ['scripts/check_fishing.mjs'], { stdio: 'inherit' });
if (fishing.status !== 0) {
  failed = true;
  console.log(`!! check_fishing.mjs FAILED (exit ${fishing.status})`);
}
// GĐ72 Car windows: smash a locked car's window to get in (3s timed
// action, 25m noise like building glass, 25% bare-hand scratch, never
// Knox, door unlocks); zombies bang the 40 HP glass first (shambler 4
// hits, runner 4, crawler 5), then bite the driver through the open
// frame; intact glass keeps the driver dry in the rain, a smashed one
// lets half the rain in; a broken window cannot be repaired in this
// phase (a new pane needs Mechanics + a spare — see GĐ73).
console.log('\n=== check_carwindows.mjs ===');
const carwindows = spawnSync(process.execPath, ['scripts/check_carwindows.mjs'], { stdio: 'inherit' });
if (carwindows.status !== 0) {
  failed = true;
  console.log(`!! check_carwindows.mjs FAILED (exit ${carwindows.status})`);
}
// GĐ73 Window repair: fit a new pane — strip the intact glass off a
// wrecked / undrivable / beaten-up car (donor: body 0, fuel 0, engine
// 0, battery 0, or body < 50; a good car is refused) and install it
// into a smashed window. Both jobs need a screwdriver + Mechanics 3
// (B42 wiki Front Window), take 15s x Mechanics time mult, pay 8
// Mechanics XP; the pane (3 kg) is not container loot — it only comes
// off a donor car. Removing is quiet (unlike smashing); a full bag
// drops the stripped pane at your feet instead of losing it.
console.log('\n=== check_windowrepair.mjs ===');
const windowrepair = spawnSync(process.execPath, ['scripts/check_windowrepair.mjs'], { stdio: 'inherit' });
if (windowrepair.status !== 0) {
  failed = true;
  console.log(`!! check_windowrepair.mjs FAILED (exit ${windowrepair.status})`);
}
// GĐ74 Animals: live rabbits (B42) — spawn on grass, flee people /
// zombies at 5.5 m/s, 10 HP, butcher with a knife for 2 meat + 1 hide
// (the hide sews into a +4 kg pouch); traps stay abstract, rabbits
// are ambient wildlife and are never saved.
console.log('\n=== check_animals.mjs ===');
const animals = spawnSync(process.execPath, ['scripts/check_animals.mjs'], { stdio: 'inherit' });
if (animals.status !== 0) {
  failed = true;
  console.log(`!! check_animals.mjs FAILED (exit ${animals.status})`);
}
// GĐ75 Deer: live deer (B42) — 2 per zone on open grass, flee people /
// zombies at 7.0 m/s (faster than a sprinting player), 40 HP (rifle
// 1 shot, pistol 2), butcher with a knife for 6 meat + 1 large hide
// (the hide sews into a warmth-4 leather coat); bucks are drawn with
// antlers (no antler item); deer are ambient wildlife, never saved.
console.log('\n=== check_deer.mjs ===');
const deer = spawnSync(process.execPath, ['scripts/check_deer.mjs'], { stdio: 'inherit' });
if (deer.status !== 0) {
  failed = true;
  console.log(`!! check_deer.mjs FAILED (exit ${deer.status})`);
}
// GĐ76 Blood trail: a wounded rabbit/deer flees leaving blood drops
// on the ground (1 per 2m light / 1 per 1m severe, 30 game-minutes
// then dry, severe wounds bleed out 1 HP per game-minute); follow
// the drops to the carcass. Zombie-corpse pools and player blood
// are untouched; the trail is ambient wildlife state, never saved.
console.log('\n=== check_bloodtrail.mjs ===');
const bloodtrail = spawnSync(process.execPath, ['scripts/check_bloodtrail.mjs'], { stdio: 'inherit' });
if (bloodtrail.status !== 0) {
  failed = true;
  console.log(`!! check_bloodtrail.mjs FAILED (exit ${bloodtrail.status})`);
}
// GĐ77: sinew + bones from butchering — a deer gives 6 meat + 1 hide
// + 2 sinew + 5 bones, a rabbit 2 meat + 1 hide + 1 sinew; sinew is
// hammered into sinew thread (a thread substitute for the sew recipes
// and the rod line), bones become a bone knife or bone meal fertiliser.
console.log('\n=== check_sinew.mjs ===');
const sinew = spawnSync(process.execPath, ['scripts/check_sinew.mjs'], { stdio: 'inherit' });
if (sinew.status !== 0) {
  failed = true;
  console.log(`!! check_sinew.mjs FAILED (exit ${sinew.status})`);
}
// GĐ78 Fawn: a live fawn (B42 — buck/doe/fawn, deer travel in family
// groups) — 1 per zone next to a doe, wanders around its mother
// (8m follow radius), flees at 4.5 m/s (slower than a sprinting
// player, so you CAN run one down on foot), 15 HP (knife 2 hits,
// pistol 1), butcher with a knife for 2 meat + 1 small hide (the
// rabbit_hide item) + 1 sinew, no bones; ambient wildlife, never saved.
console.log('\n=== check_fawn.mjs ===');
const fawn = spawnSync(process.execPath, ['scripts/check_fawn.mjs'], { stdio: 'inherit' });
if (fawn.status !== 0) {
  failed = true;
  console.log(`!! check_fawn.mjs FAILED (exit ${fawn.status})`);
}
// GĐ79 Herd: deer travel in family groups (B42 — "2-5 does plus at
// most 1 buck and the fawns") — 1 herd per zone (1 buck + 2-3 does
// + 1-2 fawns) around one meadow, adults anchored to the meadow,
// a fleeing member alarms herd-mates within 25m, and a fawn bolts
// with its mother; the old scattered 2-deer / 1-fawn counts are
// gone. Ambient wildlife, never saved.
console.log('\n=== check_herd.mjs ===');
const herd = spawnSync(process.execPath, ['scripts/check_herd.mjs'], { stdio: 'inherit' });
if (herd.status !== 0) {
  failed = true;
  console.log(`!! check_herd.mjs FAILED (exit ${herd.status})`);
}
// GĐ80 Grazing: a calm deer/fawn on grass stops to eat (B42 —
// animals have three actions: walk, eat, sleep; eating leaves
// "Grazed herbs" tracks) — head down for 10-30s, 2m less alert
// while it eats, then it moves on. Rabbits never graze. Ambient
// wildlife, never saved.
console.log('\n=== check_graze.mjs ===');
const graze = spawnSync(process.execPath, ['scripts/check_graze.mjs'], { stdio: 'inherit' });
if (graze.status !== 0) {
  failed = true;
  console.log(`!! check_graze.mjs FAILED (exit ${graze.status})`);
}
// GĐ81 Animal sleep: a calm deer / fawn / rabbit at night (22:00-05:00)
// lies down to sleep (B42 — animals have three actions: walk, eat,
// sleep; sleeping leaves "Flattened herbs" + "Tuft of fur" tracks) —
// head on the ground for 1-3 game-hours, 4m less alert while asleep,
// and a loud noise within earshot startles it awake the same frame.
// ⚠️ TWO deviations from vanilla by the brief's design (see
// animals.ts): vanilla has NO fixed sleep window (herds sleep 60
// game-min on a 1500-1900 min timer) and NO noise sense at all
// ("Neither does a gunshot"). Ambient wildlife, never saved.
console.log('\n=== check_animalsleep.mjs ===');
const animalsleep = spawnSync(process.execPath, ['scripts/check_animalsleep.mjs'], { stdio: 'inherit' });
if (animalsleep.status !== 0) {
  failed = true;
  console.log(`!! check_animalsleep.mjs FAILED (exit ${animalsleep.status})`);
}
// GĐ83 Car rust (Erosion-paced): parked cars rust — body loses
// 0.10/0.20/0.25/0.30% per day by erosion stage 1/2/3/4 (stage 0 =
// 0), 45% lost by day 240 for a car parked since day 1, floored at
// 10% body so rust never wrecks a car. A driven car does not rust
// on the day it is driven (lastDrivenDay); rust settles lazily for
// complete days only (daily tick + enterCar catch-up, idempotent
// via the rustDay watermark). ⚠️ Deliberate extension, NOT vanilla:
// vanilla B42 has no time-based vehicle rust (parts wear from use /
// collisions only; erosion "does not currently reduce the structural
// integrity of a building or surface" — see carrust.ts). Body repair
// (weld / scrap patch via R) clears rust by the same amount. Rust
// shows as brown patches on code-drawn cars, a brown tint on sprite
// cars, and a "Rỉ: nhẹ/vừa/nặng (%)" HUD line from rust 5.
console.log('\n=== check_carrust.mjs ===');
const carrust = spawnSync(process.execPath, ['scripts/check_carrust.mjs'], { stdio: 'inherit' });
if (carrust.status !== 0) {
  failed = true;
  console.log(`!! check_carrust.mjs FAILED (exit ${carrust.status})`);
}
// fix-vision-night (A8 + B4): player 110-degree vision cone REMOVED
// (vanilla sees 360°; darkness only fades with distance — graded
// shroud rings, no cone edge), player night sight 12 -> 19m, zombie
// night sight 30 -> 20m (runner 35 -> 23m, crawler 20 unchanged),
// day sight unchanged for both. Zombie hearing / smell / sight cone
// unchanged; flashlight beam still its own directional cone; fog of
// war now reveals 360° (walls still block). Fail-on-old: FAILS on
// master 63694bf (cone still there, night ranges 12m / 30m).
console.log('\n=== check_vision.mjs ===');
const vision = spawnSync(process.execPath, ['scripts/check_vision.mjs'], { stdio: 'inherit' });
if (vision.status !== 0) {
  failed = true;
  console.log(`!! check_vision.mjs FAILED (exit ${vision.status})`);
}
console.log('\n=== check_balance.mjs ===');
const balance = spawnSync(process.execPath, ['scripts/check_balance.mjs'], { stdio: 'inherit' });
if (balance.status !== 0) {
  failed = true;
  console.log(`!! check_balance.mjs FAILED (exit ${balance.status})`);
}
// fix-interact-loot (A4 + A5 + B6): right-click context menu listing all
// nearby interactions, R reload-only (car repair in the menu / 'Sửa xe'
// pill), touch shows 2-3 nearest interactions as pills, "Lấy tất cả"
// loot-all respecting carry capacity, Shift-click quick transfer.
console.log('\n=== check_interactloot.mjs ===');
const interactloot = spawnSync(process.execPath, ['scripts/check_interactloot.mjs'], { stdio: 'inherit' });
if (interactloot.status !== 0) {
  failed = true;
  console.log(`!! check_interactloot.mjs FAILED (exit ${interactloot.status})`);
}
// FLOAT PROMPT: gợi ý tương tác nổi ngay cạnh vật (bỏ nút Tương tác
// cố định + pill interact2/3), menu chuột phải hiện đủ hành động của
// cửa + khử trùng lặp, tap nhãn nổi làm luôn việc đó.
console.log('\n=== check_floatprompt.mjs ===');
const floatprompt = spawnSync(process.execPath, ['scripts/check_floatprompt.mjs'], { stdio: 'inherit' });
if (floatprompt.status !== 0) {
  failed = true;
  console.log(`!! check_floatprompt.mjs FAILED (exit ${floatprompt.status})`);
}
// fix-interior-orientation: divider walls + furniture follow the
// house's orientation (local-frame generation + rot), not the world
// axes — the 3D cutaway showed crooked walls and sideways furniture
// in rotated houses. Fail-on-old: FAILS on master 0d58258.
console.log('\n=== check_interior_orientation.mjs ===');
const interiorOrientation = spawnSync(process.execPath, ['scripts/check_interior_orientation.mjs'], { stdio: 'inherit' });
if (interiorOrientation.status !== 0) {
  failed = true;
  console.log(`!! check_interior_orientation.mjs FAILED (exit ${interiorOrientation.status})`);
}
// 3D prompt freeze (readme-fixes-fingerprint): the interact prompt is
// only refreshed inside animate()'s playing gate, so dying next to an
// open door froze "🚪 [E] Đóng cửa · [B] Đóng ván" onto the game-over
// screen and the main menu. Fail-on-old: FAILS on master f691312.
console.log('\n=== check_prompt3d.mjs ===');
const prompt3d = spawnSync(process.execPath, ['scripts/check_prompt3d.mjs'], { stdio: 'inherit' });
if (prompt3d.status !== 0) {
  failed = true;
  console.log(`!! check_prompt3d.mjs FAILED (exit ${prompt3d.status})`);
}
// 3D container loot (readme-fixes-fingerprint): per-kind thematic
// minimum + lower gun rates (pistol 20% -> 10%, shotgun 10% -> 5%),
// so a first-open container never feels empty and kitchens always
// hold food/drink. Fail-on-old: FAILS on the old generic table.
console.log('\n=== check_loot3d.mjs ===');
const loot3d = spawnSync(process.execPath, ['scripts/check_loot3d.mjs'], { stdio: 'inherit' });
if (loot3d.status !== 0) {
  failed = true;
  console.log(`!! check_loot3d.mjs FAILED (exit ${loot3d.status})`);
}
// S4 interact registry (refactor): prompt + handler [E] share one
// resolve (interact3d.ts) — duplicate id/priority throws, the
// container/door band follows the doorFirst rule, fishing overrides
// the prompt. Fail-on-old: FAILS on master f13f6cc (no registry).
console.log('\n=== check_interact3d.mjs ===');
const interact3d = spawnSync(process.execPath, ['scripts/check_interact3d.mjs'], { stdio: 'inherit' });
if (interact3d.status !== 0) {
  failed = true;
  console.log(`!! check_interact3d.mjs FAILED (exit ${interact3d.status})`);
}
// loop5-lootrespawn: 3D loot respawns 7 game-days after looting
// (2D GĐ13 rule: looted = took >= 1 item, refill = same table at
// 60%, replaces leftovers, one refill per loot) + the dupe fix (a
// searched container re-rolled fresh loot on every load/zone change
// because the roll never read searchedFurn). Fail-on-old: FAILS on
// master b9c6aed (no respawn API in loot3d.ts).
console.log('\n=== check_lootrespawn3d.mjs ===');
const lootrespawn3d = spawnSync(process.execPath, ['scripts/check_lootrespawn3d.mjs'], { stdio: 'inherit' });
if (lootrespawn3d.status !== 0) {
  failed = true;
  console.log(`!! check_lootrespawn3d.mjs FAILED (exit ${lootrespawn3d.status})`);
}
// loop11-lootdupe: a looted container must not roll fresh loot after
// a save/load. Two root causes: (1) loadZone never re-activated the
// interior after Continue from an indoor save (animate() only rebuilds
// it when the containing building changes, but the save restores
// currentBuilding to that house — getActive() stayed null, no loot
// prompt, [E] did something else); (2) the looted stamp lived only in
// memory until the 20s autosave, so a reload/crash in that window
// re-rolled the container. Fix: re-activate the interior at the end of
// loadZone + saveGame(true) right after every take. Fail-on-old:
// FAILS on master ec6cb87 (no interior re-activation, no save after
// takes, autotest opens the container directly instead of via [E]).
console.log('\n=== check_lootdupe3d.mjs ===');
const lootdupe3d = spawnSync(process.execPath, ['scripts/check_lootdupe3d.mjs'], { stdio: 'inherit' });
if (lootdupe3d.status !== 0) {
  failed = true;
  console.log(`!! check_lootdupe3d.mjs FAILED (exit ${lootdupe3d.status})`);
}
// PILLAR A4 — nhà nhiều tầng 3D: tầng theo chiều cao OSM (tối đa
// 3, khác 2D tối đa 4), cầu thang computeStairwell 2D tái dùng
// (4.667 nhà có cầu thang: HC 817 / PC 1582 / GH 1503 / BM 765),
// [E] slot 5c + PgUp/PgDn, zombie tầng trệt không cắn được người
// tầng trên, tủ tầng trên +20% đồ hiếm/giáp mỗi tầng (key `:fN`),
// tầng lưu save (field optional `floor`, không bump v5).
// Fail-on-old: FAILS on master 580b6ea (không có multifloor3d.ts).
console.log('\n=== check_multifloor3d.mjs ===');
const multifloor3d = spawnSync(process.execPath, ['scripts/check_multifloor3d.mjs'], { stdio: 'inherit' });
if (multifloor3d.status !== 0) {
  failed = true;
  console.log(`!! check_multifloor3d.mjs FAILED (exit ${multifloor3d.status})`);
}
// Trụ cột 2 đợt 12 (loop12-pillar2): loot xác zombie theo nghề (thối
// theo ngày, hết hạn 3 ngày, mùi kéo zombie 25m) + báo động nhà theo
// quận (phố cổ 35% / hoàng cầu 20% / ga 25% / bạch mai 22%, nhà giàu
// +15pp, trần 50%, còi hú 90 phút game kéo zombie 60m, tắt bằng [E]
// ở bảng điều khiển) + leo cửa sổ kính vỡ ([E] đập kính ồn 28m / leo
// qua, 35% cứa tay nếu chưa dọn mảnh kính, Shift+[E] dọn 5 phút).
// Fail-on-old: FAILS on master 5990a20 (không có pillar2_3d.ts).
console.log('\n=== check_pillar2_3d.mjs ===');
const pillar2_3d = spawnSync(process.execPath, ['scripts/check_pillar2_3d.mjs'], { stdio: 'inherit' });
if (pillar2_3d.status !== 0) {
  failed = true;
  console.log(`!! check_pillar2_3d.mjs FAILED (exit ${pillar2_3d.status})`);
}
// loop8-lootmodal (P0): openLootModal must call closeAllModals()
// BEFORE assigning activeLootTarget — closeAllModals() nulls the
// target (intended on real close), so the old order (assign then
// close) wiped the target, renderLootModal() early-returned, and
// the loot modal only ever showed its static empty HTML while
// "Lấy tất cả" took nothing, since the 3D launch commit 3ac8323.
// Fail-on-old: FAILS on master f6395bd (assignment before close).
console.log('\n=== check_lootmodal3d.mjs ===');
const lootmodal3d = spawnSync(process.execPath, ['scripts/check_lootmodal3d.mjs'], { stdio: 'inherit' });
if (lootmodal3d.status !== 0) {
  failed = true;
  console.log(`!! check_lootmodal3d.mjs FAILED (exit ${lootmodal3d.status})`);
}
// loop1-farming: 3D farm plots (dig/plant/water/harvest, rain waters
// partly, dry 3 days kills) + deep fishing (worm bait, visible wait,
// bite chance by hour + Survival level). Fail-on-old: FAILS on
// master 9f6dd75 (no farming3d.ts).
console.log('\n=== check_farming3d.mjs ===');
const farming3d = spawnSync(process.execPath, ['scripts/check_farming3d.mjs'], { stdio: 'inherit' });
if (farming3d.status !== 0) {
  failed = true;
  console.log(`!! check_farming3d.mjs FAILED (exit ${farming3d.status})`);
}
// loop2-cooking: campfire (4 planks + 1 can / 1 cloth, 1 can ~2h) +
// deep cooking at the fire (5 recipes, 10 min each — the 5th is the
// loop4-forage grilled mushroom, which makes toxic mushrooms safe)
// + food spoilage (meat/fish 2 days, veg 4 days, forage berries /
// mushroom 2 days, herbs/lemongrass 5 days; fresh -> stale -> rotten)
// + raw meat poisoning chance. Fail-on-old: FAILS on master e111c0e (no
// cooking3d.ts).
console.log('\n=== check_cooking3d.mjs ===');
const cooking3d = spawnSync(process.execPath, ['scripts/check_cooking3d.mjs'], { stdio: 'inherit' });
if (cooking3d.status !== 0) {
  failed = true;
  console.log(`!! check_cooking3d.mjs FAILED (exit ${cooking3d.status})`);
}
// loop4-forage: foraging on park/grass landuse (30 game-minutes per
// attempt, find chance by hour + Survival level + erosion stage) +
// trapping (2 craftable traps, daily catch check, bait matters,
// per-zone save like generators). Fail-on-old: FAILS on master
// d886b9b (no forage3d.ts).
console.log('\n=== check_forage3d.mjs ===');
const forage3d = spawnSync(process.execPath, ['scripts/check_forage3d.mjs'], { stdio: 'inherit' });
if (forage3d.status !== 0) {
  failed = true;
  console.log(`!! check_forage3d.mjs FAILED (exit ${forage3d.status})`);
}
// loop-autotest: bộ tự kiểm trong game (?debug=1&autotest=<tên|all>) +
// tua nhanh debug (1x/10x/60x, tới mốc phát sóng, đốt hết lửa, qua 1
// ngày). Fail-on-old: FAILS on master fc7100f (không có autotest3d.ts).
console.log('\n=== check_autotest3d.mjs ===');
const autotest3d = spawnSync(process.execPath, ['scripts/check_autotest3d.mjs'], { stdio: 'inherit' });
if (autotest3d.status !== 0) {
  failed = true;
  console.log(`!! check_autotest3d.mjs FAILED (exit ${autotest3d.status})`);
}
// Pillar A1 (phase 2): nhân vật có khớp + zombie 3 phần + lén lút
// [Ctrl] (tốc ×0.56, bước chân ồn 8m → 3m, tầm nhìn zombie ×0.55,
// đánh lén sau lưng ×1.6). Fail-on-old: FAILS on master 580b6ea (no
// stealth3d.ts, player vẫn capsule, zombie vẫn 1 InstancedMesh,
// phím Ctrl trống).
console.log('\n=== check_a1rig3d.mjs ===');
const a1rig3d = spawnSync(process.execPath, ['scripts/check_a1rig3d.mjs'], { stdio: 'inherit' });
if (a1rig3d.status !== 0) {
  failed = true;
  console.log(`!! check_a1rig3d.mjs FAILED (exit ${a1rig3d.status})`);
}
// loop12-eyefix: kiểm mắt + sửa visual phase 2 — mái/tường giữ màu
// gốc (xám nhợt → ngói đỏ/vàng đất), hemi ngày ấm, hoàng hôn bớt
// cam, đêm sáng hơn một chút, ACES exposure giữ 1.15, bó vỉa không
// còn nằm trên mặt đường khác. Fail-on-old: FAILS on master 5990a20
// (mix cũ + hemi/hoàng hôn/đêm cũ).
console.log('\n=== check_eyefix12.mjs ===');
const eyefix12 = spawnSync(process.execPath, ['scripts/check_eyefix12.mjs'], { stdio: 'inherit' });
if (eyefix12.status !== 0) {
  failed = true;
  console.log(`!! check_eyefix12.mjs FAILED (exit ${eyefix12.status})`);
}
// loop10-autosave: autosave định kỳ 20s + lưu khi ẩn/đóng tab +
// chỉ báo HUD giờ lưu gần nhất; không đổi key/version save, không
// hồi sinh save sau chết/thắng/chơi mới. Fail-on-old: FAILS on
// master 9a62ec7 (no AUTOSAVE3D / autosaveTick / autosaveOnTabHidden
// / hud-save / autotest autosave).
console.log('\n=== check_autosave3d.mjs ===');
const autosave3d = spawnSync(process.execPath, ['scripts/check_autosave3d.mjs'], { stdio: 'inherit' });
if (autosave3d.status !== 0) {
  failed = true;
  console.log(`!! check_autosave3d.mjs FAILED (exit ${autosave3d.status})`);
}
// loop5-trader: thương nhân lang thang (4 điểm đổi theo ngày bằng hash,
// stock giới hạn + restock hôm sau, huyết thanh đắt nhất tối đa 1 liều,
// đổi ngang giá ±20%, save/load giữ stock + vị trí). Fail-on-old:
// FAILS on master b9c6aed (no trader3d.ts).
console.log('\n=== check_trader3d.mjs ===');
const trader3d = spawnSync(process.execPath, ['scripts/check_trader3d.mjs'], { stdio: 'inherit' });
if (trader3d.status !== 0) {
  failed = true;
  console.log(`!! check_trader3d.mjs FAILED (exit ${trader3d.status})`);
}
// save-version-bump: old saves are discarded, never migrated. The 3D
// commit regenerated all map JSONs, so ~98% of stored building indices
// now point at different houses — a pre-regen save would load into
// silently corrupt world state. User decision 2026-12-07: wipe old
// saves (2D SAVE_VERSION 1 -> 2, LEGACY_WORLD_VERSION 1 -> 2, 3D save
// v3 -> v4, "from the 3D build, everyone starts fresh"). Fail-on-old:
// FAILS on master ae7c740 (versions 1/1/3, no 3D discard).
console.log('\n=== check_save_version.mjs ===');
const saveVersion = spawnSync(process.execPath, ['scripts/check_save_version.mjs'], { stdio: 'inherit' });
if (saveVersion.status !== 0) {
  failed = true;
  console.log(`!! check_save_version.mjs FAILED (exit ${saveVersion.status})`);
}
// Map anchors (Dec 2026 Overpass regen): named features the API map call
// silently lost (Ho Linh Quang, Red River ring, ferry terminal) must keep
// existing; the next regen fails loudly instead of losing a lake quietly.
console.log('\n=== check_map_anchors.mjs ===');
const mapAnchors = spawnSync(process.execPath, ['scripts/check_map_anchors.mjs'], { stdio: 'inherit' });
if (mapAnchors.status !== 0) {
  failed = true;
  console.log(`!! check_map_anchors.mjs FAILED (exit ${mapAnchors.status})`);
}
// 3D city beauty (beautify-3d-houses): windows on house walls (street-
// facing first, deterministic per building), static door recesses on the
// road-closest edge (same edge computeDoor picks for the hinged panel),
// grid-accelerated street-tree scatter (~180/zone on top of park trees),
// varied light muted roof colours. Map-agnostic: every bound is derived
// from the map data at runtime, so the check survives the Overpass regen.
// Fail-on-old: FAILS on master 01659c6 (no planCityDetails).
console.log('\n=== check_3d_city.mjs ===');
const city3d = spawnSync(process.execPath, ['scripts/check_3d_city.mjs'], { stdio: 'inherit' });
if (city3d.status !== 0) {
  failed = true;
  console.log(`!! check_3d_city.mjs FAILED (exit ${city3d.status})`);
}
// PILLAR B1 — Kiến trúc Hà Nội 2026: bảng màu F4map (tường 85% về
// trắng, mái 55% về trắng), texture stucco procedural, ban công, mái
// hiên di động, biển hiệu tầng 1, parapet, mái dốc, tum cầu thang,
// bồn nước inox, khối HVAC, đèn tuýp trắng xen vàng, ACES — tất cả
// batch vào bldBuilder/litBuilder, không thêm draw call (trần 21).
// Fail-on-old: FAILS on master 580b6ea (không có plan B1 nào).
console.log('\n=== check_b1city3d.mjs ===');
const b1city3d = spawnSync(process.execPath, ['scripts/check_b1city3d.mjs'], { stdio: 'inherit' });
if (b1city3d.status !== 0) {
  failed = true;
  console.log(`!! check_b1city3d.mjs FAILED (exit ${b1city3d.status})`);
}
// PILLAR B2 streets/lakeside: lòng đường thụt -0.045m + bó vỉa cao
// 17cm (thụt ở ngã rẽ), vạch sang đường ở ngã rẽ, lan can xanh ven hồ,
// hàng cây ven hồ (phượng đỏ), cột đèn / ghế đá / thùng rác / tủ điện /
// rào chắn, texture vỉa hè + nhựa đường procedural. Tối đa +1 draw
// call (trần 21). Fail-on-old: FAILS on master 580b6ea (no
// planStreetDetails).
console.log('\n=== check_b2streets3d.mjs ===');
const b2streets = spawnSync(process.execPath, ['scripts/check_b2streets3d.mjs'], { stdio: 'inherit' });
if (b2streets.status !== 0) {
  failed = true;
  console.log(`!! check_b2streets3d.mjs FAILED (exit ${b2streets.status})`);
}
// loop12-lights: đèn đường phát sáng thật ban đêm (nón sáng + vệt sáng
// mặt đường + quầng đầu đèn, batch vào lit mesh — 0 draw call mới, chỉ
// sáng ban đêm) + vũng nước mưa (gộp vào mesh nước đầu tiên, shader
// nước clone với uWet/aPuddle, đầy sau 90 phút mưa, khô sau 6 giờ
// tạnh, chỉ visual — không trơn/trượt). Fail-on-old: FAILS on master
// 5990a20 (no planPuddles / updatePuddleWetness / setPuddleWetness).
console.log('\n=== check_lights3d.mjs ===');
const lights3d = spawnSync(process.execPath, ['scripts/check_lights3d.mjs'], { stdio: 'inherit' });
if (lights3d.status !== 0) {
  failed = true;
  console.log(`!! check_lights3d.mjs FAILED (exit ${lights3d.status})`);
}
// Debug mode (?debug=1): teleport / set-time / god mode / freeze zombies
// for fast eye-checks — no more 30+ minutes of walking and waiting for
// the clock. Gated by the URL param: without it no panel exists in the
// DOM and no debug path runs. Fail-on-old: FAILS on master d0f6cfd.
console.log('\n=== check_debug_mode.mjs ===');
const debugMode = spawnSync(process.execPath, ['scripts/check_debug_mode.mjs'], { stdio: 'inherit' });
if (debugMode.status !== 0) {
  failed = true;
  console.log(`!! check_debug_mode.mjs FAILED (exit ${debugMode.status})`);
}
// Map zombie dots (feat-map-zombie-dots): pressing M opens the map
// view, and every living zombie shows as a small red dot projected
// from its world position (same projection as the landmark labels),
// tracking it as it moves; closing the map hides every dot at once.
// Fail-on-old: FAILS on master d0f6cfd (no mapDots, no #zombie-dots).
console.log('\n=== check_map_zombies.mjs ===');
const mapZombies = spawnSync(process.execPath, ['scripts/check_map_zombies.mjs'], { stdio: 'inherit' });
if (mapZombies.status !== 0) {
  failed = true;
  console.log(`!! check_map_zombies.mjs FAILED (exit ${mapZombies.status})`);
}
// Generator fuel + siphon (loop1-generator): a placed generator burns
// 4 fuel / game-hour, switches off dry, growls every 30 game-minutes
// (alertZombies 40m), refuels with a Can xăng, and fuel can be
// siphoned from a parked vehicle (55 per can). Fail-on-old: FAILS on
// master 9f6dd75 (no generator3d.ts).
console.log('\n=== check_generator3d.mjs ===');
const generator3d = spawnSync(process.execPath, ['scripts/check_generator3d.mjs'], { stdio: 'inherit' });
if (generator3d.status !== 0) {
  failed = true;
  console.log(`!! check_generator3d.mjs FAILED (exit ${generator3d.status})`);
}
// Deep vehicles 3D (loop2-vehicles): per-vehicle body / engine /
// battery / tires (0-100), worn-spawn distribution, battery drain +
// recharge, weak-engine stall, tire wear, run-over body damage,
// scrap repair, battery swap, hotwire (60% have keys), trunk
// (car 30kg / bike 15kg) saved in the `vehicles` field.
// Fail-on-old: FAILS on master e111c0e (no condition fields, no
// hotwire, no trunk, no `vehicles` save field).
console.log('\n=== check_vehicles3d.mjs ===');
const vehicles3d = spawnSync(process.execPath, ['scripts/check_vehicles3d.mjs'], { stdio: 'inherit' });
if (vehicles3d.status !== 0) {
  failed = true;
  console.log(`!! check_vehicles3d.mjs FAILED (exit ${vehicles3d.status})`);
}
// Bicycle 3D (loop4-bicycle): xe đạp Phượng Hoàng — im lặng (ồn 0),
// không xăng, tốc độ tối đa 15 (≈18 km/h, gấp đôi đi bộ, chậm hơn
// xe máy 24), đạp tốn 6 thể lực/giây, hết thể lực chỉ đạp được như
// đi bộ (7,8), khung + lốp, giỏ xe 5kg, cán zombie trừ 3 khung.
// Fail-on-old: FAILS on master d886b9b (no 'bicycle' kind, no
// BICYCLE3D, no bicycle branch in main3d.ts at all).
console.log('\n=== check_bicycle3d.mjs ===');
const bicycle3d = spawnSync(process.execPath, ['scripts/check_bicycle3d.mjs'], { stdio: 'inherit' });
if (bicycle3d.status !== 0) {
  failed = true;
  console.log(`!! check_bicycle3d.mjs FAILED (exit ${bicycle3d.status})`);
}
// AI zombie 3D (loop1-zombieai): nghe tiếng động, điều tra, đập cửa /
// cửa sổ, bầy di cư, ngửi máu ban đêm — đưa 3D về gần Zomboid vanilla.
// Fail-on-old: FAILS on master 9f6dd75 (no zombieAi3d, no brokenDoors).
console.log('\n=== check_zombie_ai3d.mjs ===');
const zombieAi3d = spawnSync(process.execPath, ['scripts/check_zombie_ai3d.mjs'], { stdio: 'inherit' });
if (zombieAi3d.status !== 0) {
  failed = true;
  console.log(`!! check_zombie_ai3d.mjs FAILED (exit ${zombieAi3d.status})`);
}
// Radio cầm tay + phát sóng Knox + trực thăng sâu (loop2-radio):
// radio + pin AA, bản tin mỗi 6 giờ game (dự báo thời tiết, cảnh
// báo trực thăng 1 ngày trước, tin bầy di cư, cảnh báo cắt điện
// ngày 12-13, tin đồn khu an toàn), pin 1 viên / 12 giờ nghe,
// trực thăng sâu 30s / ồn 130m / kéo zombie 40m về người chơi +
// nhóm lảng vảng 6 giờ sau khi bay đi. Fail-on-old: FAILS on
// master e111c0e (no radio3d.ts).
console.log('\n=== check_radio3d.mjs ===');
const radio3d = spawnSync(process.execPath, ['scripts/check_radio3d.mjs'], { stdio: 'inherit' });
if (radio3d.status !== 0) {
  failed = true;
  console.log(`!! check_radio3d.mjs FAILED (exit ${radio3d.status})`);
}
// Thả hàng tiếp tế bằng trực thăng (loop5-supplydrop): trực thăng
// ~50% thả 1 thùng tiếp tế (điểm trống, radio cảnh báo trước 1 ngày,
// dấu vàng map [M] + cột khói, mở [E] loot 1 lần, ồn kéo zombie tới
// điểm thả, lưu per-zone, đã mở không hồi). Fail-on-old: FAILS on
// master b9c6aed (no supplydrop3d.ts).
console.log('\n=== check_supplydrop3d.mjs ===');
const supplydrop3d = spawnSync(process.execPath, ['scripts/check_supplydrop3d.mjs'], { stdio: 'inherit' });
if (supplydrop3d.status !== 0) {
  failed = true;
  console.log(`!! check_supplydrop3d.mjs FAILED (exit ${supplydrop3d.status})`);
}
// Đêm công thành + Siêu bão Bắc Bộ (loop7-siege): công thành ~1 đêm /
// 10 ngày từ ngày 3 (22:00–05:00, 15 + 2×stage xói mòn, trần 40,
// spawn ngoài trời vòng 60–110m, không trùng đêm trực thăng thả
// hàng, tan sau 05:00), bão 8%/ngày trong mùa ngày 30–120 (mưa cả
// ngày, zombie nghe giảm một nửa, sét làm zombie hoảng loạn, thùng
// mưa hứng gấp đôi), đài cảnh báo trước 1 ngày (ưu tiên: thả hàng >
// trực thăng > công thành > bão > cắt điện > nhiệm vụ > xoay
// thường), save/load giữa sự kiện, chơi mới reset. Fail-on-old:
// FAILS on master 2fedc46 (no siege3d.ts).
console.log('\n=== check_siege3d.mjs ===');
const siege3d = spawnSync(process.execPath, ['scripts/check_siege3d.mjs'], { stdio: 'inherit' });
if (siege3d.status !== 0) {
  failed = true;
  console.log(`!! check_siege3d.mjs FAILED (exit ${siege3d.status})`);
}
// Thú hoang sống 3D (loop6-animals): thỏ + hươu (+ hươu con theo
// đàn) trên cỏ/công viên, gặm cỏ, bỏ chạy, ngủ đêm 22:00–05:00,
// xẻ thịt [E] cho thịt + da/gân/xương, bẫy dính theo thú sống
// thật, lưu per-zone. Fail-on-old: FAILS on master fc7100f (no
// animals3d.ts).
console.log('\n=== check_animals3d.mjs ===');
const animals3d = spawnSync(process.execPath, ['scripts/check_animals3d.mjs'], { stdio: 'inherit' });
if (animals3d.status !== 0) {
  failed = true;
  console.log(`!! check_animals3d.mjs FAILED (exit ${animals3d.status})`);
}
// Nhiệm vụ cứu trợ qua đài phát sóng (loop6-radioquest): người sống
// sót khác nhờ đồ qua đài Knox (lịch hash theo ngày, ~50% số ngày,
// tối đa 1 nhiệm vụ mở), tin 'quest' phát ở slot 6 giờ (sau cảnh
// báo trực thăng/thả hàng/cắt điện), giao đủ thì trừ đúng số +
// thưởng đúng bậc (không serum), giao thiếu bị từ chối, quá hạn thì
// hết (đài báo "đã quá hạn"), hoàn thành 3 nhiệm vụ thì nhiệm vụ sau
// thưởng +1 bậc, save/load giữ nhiệm vụ + số lần hoàn thành.
// Fail-on-old: FAILS on master fc7100f (no radioquest3d.ts).
console.log('\n=== check_radioquest3d.mjs ===');
const radioquest3d = spawnSync(process.execPath, ['scripts/check_radioquest3d.mjs'], { stdio: 'inherit' });
if (radioquest3d.status !== 0) {
  failed = true;
  console.log(`!! check_radioquest3d.mjs FAILED (exit ${radioquest3d.status})`);
}
// Chiến dịch thoát khỏi Hà Nội (loop9-escape): "Chuyến bay cuối
// cùng" — đài báo ngày 5, nghe radio để liên lạc, gom 4 xăng + 6 đồ
// hộp + 3 băng gạc + 2 kháng sinh, bàn giao ở Sân ga Hà Nội, lên
// trực thăng 14:00–15:00 ngày bay (8, 11, 14...), bầy cuối tràn tới
// lúc 14:00, lỡ chuyến chờ chuyến sau, thắng = màn hình chiến thắng
// + thống kê. Fail-on-old: FAILS on master a945238 (no escape3d.ts).
console.log('\n=== check_escape3d.mjs ===');
const escape3d = spawnSync(process.execPath, ['scripts/check_escape3d.mjs'], { stdio: 'inherit' });
if (escape3d.status !== 0) {
  failed = true;
  console.log(`!! check_escape3d.mjs FAILED (exit ${escape3d.status})`);
}
// Chó đồng hành 3D (loop10-dog): chó hoang 2/quận thuần bằng Thịt
// tươi [E] (30% lần đầu, +20%/lần, tối đa 4 lần), đi theo người chơi
// qua đổi quận, sủa báo zombie trong 18m (kéo zombie trong 30m tới),
// mang hộ 4 kg, HP 40, đói −8/giờ, đói 0 bỏ đi. Fail-on-old:
// FAILS on master 9a62ec7 (no dog3d.ts).
console.log('\n=== check_dog3d.mjs ===');
const dog3d = spawnSync(process.execPath, ['scripts/check_dog3d.mjs'], { stdio: 'inherit' });
if (dog3d.status !== 0) {
  failed = true;
  console.log(`!! check_dog3d.mjs FAILED (exit ${dog3d.status})`);
}
// Dấu map cho NPC đã chiêu mộ + thương nhân (loop11-npcmarkers):
// NPC chiêu mộ = chấm xanh lá #2ecc71 hình thoi, thương nhân = chấm
// cam #ff8c1a hình vuông trên map [M] (phân biệt với chấm đỏ zombie
// + chấm vàng thùng cả màu lẫn hình), chỉ hiện ở quận hiện tại (NPC
// spawn theo quận, traderAnchor null khi thương nhân ở quận khác),
// tính lại mỗi frame khi map mở, không cache kết quả null, chỉ là
// dấu hiển thị (không teleport, không đổi lịch spot / trade / NPC
// logic). Fail-on-old: FAILS on master ec6cb87 (no npc-dots /
// trader-dots).
console.log('\n=== check_npcmarkers3d.mjs ===');
const npcmarkers3d = spawnSync(process.execPath, ['scripts/check_npcmarkers3d.mjs'], { stdio: 'inherit' });
if (npcmarkers3d.status !== 0) {
  failed = true;
  console.log(`!! check_npcmarkers3d.mjs FAILED (exit ${npcmarkers3d.status})`);
}
// Deep medical 3D (loop1-medical): Knox infection + wounds (scratch /
// laceration / bite), dirty bandages, antibiotics slowing Knox, serum
// curing Knox at the cost of 1 serum count. Fail-on-old: FAILS on
// master 9f6dd75 (no medical3d.ts, single boolean bleeding flag).
console.log('\n=== check_medical3d.mjs ===');
const medical3d = spawnSync(process.execPath, ['scripts/check_medical3d.mjs'], { stdio: 'inherit' });
if (medical3d.status !== 0) {
  failed = true;
  console.log(`!! check_medical3d.mjs FAILED (exit ${medical3d.status})`);
}
// Content catalog 3D (loop2-content): 48 items / 9 occupations /
// 12 traits / 15 recipes, each new trait/occupation with a real
// effect, loot gains the new items, gun rates unchanged (pistol 10%,
// shotgun 5%). Fail-on-old: FAILS on master e111c0e (28 items /
// 5 occupations / 6 traits / 5 recipes, no loop2-content ids).
console.log('\n=== check_content3d.mjs ===');
const content3d = spawnSync(process.execPath, ['scripts/check_content3d.mjs'], { stdio: 'inherit' });
if (content3d.status !== 0) {
  failed = true;
  console.log(`!! check_content3d.mjs FAILED (exit ${content3d.status})`);
}
// Chế tạo từ da/gân/xương thú 3D (loop9-hidecraft): 7 công thức /
// 7 món mới dùng vật liệu xẻ thịt đợt 6 (da hươu, gân, xương, da
// thỏ) — cung tên bắn được, bao da +4 kg, dao xương xẻ thịt được,
// áo da giảm 30% sát thương cắn. Fail-on-old: FAILS on master
// a945238 (no hidecraft3d.ts, no bow/arrow/bone_knife/leather_*).
console.log('\n=== check_hidecraft3d.mjs ===');
const hidecraft3d = spawnSync(process.execPath, ['scripts/check_hidecraft3d.mjs'], { stdio: 'inherit' });
if (hidecraft3d.status !== 0) {
  failed = true;
  console.log(`!! check_hidecraft3d.mjs FAILED (exit ${hidecraft3d.status})`);
}
// Quần áo & giáp chống cắn 3D (loop12-A3): 4 slot Đầu/Thân/Tay/Chân,
// 7 món (giáp da thú chế được, 6 món lục tủ quần áo), roll đỡ cắn
// theo vùng, độ bền + vá (+35, 1 Vải + 1 Chỉ), giữ ấm +°C / chống
// ướt %, save field `clothing` (không bump v5). Fail-on-old: FAILS
// on master 5990a20 (no clothing3d.ts, no 7 món, no hide_armor).
console.log('\n=== check_clothing3d.mjs ===');
const clothing3d = spawnSync(process.execPath, ['scripts/check_clothing3d.mjs'], { stdio: 'inherit' });
if (clothing3d.status !== 0) {
  failed = true;
  console.log(`!! check_clothing3d.mjs FAILED (exit ${clothing3d.status})`);
}
// Loot theo mùa + Tết Hà Nội 3D (loop7-seasonal): lịch game thật
// (ngày 1 = 1/1/2026, Tết Mùng 1 = 17/2 = ngày 48), trọng số loot
// đổi theo mùa Hà Nội (mưa 5–10 / lạnh 11–4 / nồm 2–4), loot Tết
// chỉ trong tuần Tết (ngày 45–55: bánh chưng 40% / mứt 35% / lì xì
// 25%), 4 món mới có hiệu ứng thật, loot hồi 7 ngày roll theo mùa
// hiện tại, radio nhắc mùa/Tết. Fail-on-old: FAILS on master
// 2fedc46 (no seasonal3d.ts, no Tet loot, no seasonal weights).
console.log('\n=== check_seasonal3d.mjs ===');
const seasonal3d = spawnSync(process.execPath, ['scripts/check_seasonal3d.mjs'], { stdio: 'inherit' });
if (seasonal3d.status !== 0) {
  failed = true;
  console.log(`!! check_seasonal3d.mjs FAILED (exit ${seasonal3d.status})`);
}
// NPC barter 3D (loop5-barter): recruited NPCs trade from their own
// role-based stock at fair (±20%) prices, trust +5 per trade, rare
// stock at trust >= 60, 3 unfair attempts -> refused until end of
// next game day, trust + stock saved. Fail-on-old: FAILS on master
// b9c6aed (no barter3d.ts).
console.log('\n=== check_barter3d.mjs ===');
const barter3d = spawnSync(process.execPath, ['scripts/check_barter3d.mjs'], { stdio: 'inherit' });
if (barter3d.status !== 0) {
  failed = true;
  console.log(`!! check_barter3d.mjs FAILED (exit ${barter3d.status})`);
}
// "Chơi mới" reset save 3D (loop6-newgame-reset): chơi mới = thế giới +
// nhân vật hoàn toàn mới (máy phát/bẫy/lửa trại/vết thương/Knox/radio/
// trader/barter/loot book/thùng tiếp tế/serum về 0, ngày về 1, không
// còn save cũ) — gốc rễ là loadZone snapshot rời-quận hồi sinh máy
// phát của nhân vật cũ; "Tiếp tục" giữ nguyên mọi thứ. Fail-on-old:
// FAILS on master fc7100f (no newgame3d.ts, no freshStart flag).
console.log('\n=== check_newgame3d.mjs ===');
const newgame3d = spawnSync(process.execPath, ['scripts/check_newgame3d.mjs'], { stdio: 'inherit' });
if (newgame3d.status !== 0) {
  failed = true;
  console.log(`!! check_newgame3d.mjs FAILED (exit ${newgame3d.status})`);
}
// Túi khởi đầu 3D khớp 2D GĐ82 (loop11-starter): mọi nhân vật
// mới đều có bộ chung UNIVERSAL_START (katana + súng lục 9mm +
// 30 viên đạn 9mm + đồ hộp + nước + đèn pin, 5,0 kg) trên cùng kit
// nghề; kit công an bỏ súng riêng (bộ chung đã cấp), kit thợ cơ
// khí gọn lại (plank ×2 + fuel ×1 + scrap ×1) để tổng nặng nhất
// 9,4 kg < 10 kg (trần Weak). Fail-on-old: FAILS on master
// ec6cb87 (no UNIVERSAL_START, chỉ cấp occ.start).
console.log('\n=== check_starter3d.mjs ===');
const starter3d = spawnSync(process.execPath, ['scripts/check_starter3d.mjs'], { stdio: 'inherit' });
if (starter3d.status !== 0) {
  failed = true;
  console.log(`!! check_starter3d.mjs FAILED (exit ${starter3d.status})`);
}
// Thùng chứa nước mưa 3D (loop6-rainbarrel): chế 4 ván + 4 đinh +
// 1 vải (Chế tạo 3, +50 XP), đặt ngoài trời bằng [E], hứng +4 đơn
// vị/giờ mưa (đầy 100 = 10 chai sau ~1 ngày mưa), uống 10 đơn vị =
// +45 Khát / tưới luống 10 đơn vị = +50 ẩm, lưu per-zone, save cũ
// tương thích. Fail-on-old: FAILS on master fc7100f (no
// rainbarrel3d.ts).
console.log('\n=== check_rainbarrel3d.mjs ===');
const rainbarrel3d = spawnSync(process.execPath, ['scripts/check_rainbarrel3d.mjs'], { stdio: 'inherit' });
if (rainbarrel3d.status !== 0) {
  failed = true;
  console.log(`!! check_rainbarrel3d.mjs FAILED (exit ${rainbarrel3d.status})`);
}
// Ngủ sâu 3D (loop7-sleep): giường/sàn/ghế xe hồi khác nhau (đêm 8h:
// giường −100 mệt/+35 Máu, sàn −60/+15, xe −50/+12, giường khách sạn
// −100/+40), chọn 4/6/8 tiếng, mệt ≥80 ngủ sâu ×1.15, rượu ×0.75,
// ác mộng (Knox/vết thương/mệt ≥90/đập cửa, trần 40% — dậy nửa
// giấc, mệt hồi một nửa), bị đánh thức bởi tiếng đập cửa (zombie
// trong 30m, 12%/giờ/zombie — zombie gây ra đứng ngay ngoài cửa),
// ngủ trong xe đỗ có chìa/kích điện (gate zombie 8m), báo thức
// 04:00–10:00 từ đồng hồ loot ở kệ/bàn (chuông 15m), save field
// `sleep` (save cũ không có thì fresh, không bump version).
// Fail-on-old: FAILS on master 2fedc46 (no sleep3d.ts, trySleep is
// a flat +4h / -75 fatigue / +25 HP with no spot, nightmare, woken,
// vehicle or alarm logic at all).
console.log('\n=== check_sleep3d.mjs ===');
const sleep3d = spawnSync(process.execPath, ['scripts/check_sleep3d.mjs'], { stdio: 'inherit' });
if (sleep3d.status !== 0) {
  failed = true;
  console.log(`!! check_sleep3d.mjs FAILED (exit ${sleep3d.status})`);
}
// Xây dựng bền vững (loop7-build): tường gỗ đặt sống qua teleport /
// đổi quận (per-zone, mẫu loop3-gen-vanish; chơi mới dọn sạch), chắn
// cửa sâu theo vanilla B41 (1 ván = 1 Ván gỗ + 2 Đinh + Búa, +10 XP
// Mộc/ván, ván 30 HP), chắn cửa sổ (2 ván/nhà, zombie đập vỡ từng
// ván rồi mới tới kính), prompt cửa hiện số ván + thứ còn thiếu,
// cửa thắng tủ khi đứng gần hơn (prompt + handler [E] cùng công
// thức nearest-wins). Fail-on-old: FAILS on master 2fedc46 (no
// build3d.ts).
console.log('\n=== check_build3d.mjs ===');
const build3d = spawnSync(process.execPath, ['scripts/check_build3d.mjs'], { stdio: 'inherit' });
if (build3d.status !== 0) {
  failed = true;
  console.log(`!! check_build3d.mjs FAILED (exit ${build3d.status})`);
}
// Biển tên đường Hà Nội 3D (loop8-streetsigns): cột đỏ-trắng ở ngã
// rẽ, 2 biển xanh chữ trắng + logo Hà Nội (mẫu ảnh user gửi: "ĐƯỜNG
// THANH NIÊN" + "PHỐ NGUYỄN ĐÌNH THI", "ĐƯỜNG PHẠM HÙNG" + "PHỐ MẠC
// THÁI TÔNG"), tên thật từ dữ liệu đường OSM, tối đa 48 cột/quận,
// ưu tiên đường lớn, cách nhau ≥ 40m, chỉ trang trí (không [E],
// không va chạm, không save). Fail-on-old: FAILS on master f6395bd
// (no streetsigns3d.ts).
console.log('\n=== check_streetsigns3d.mjs ===');
const streetsigns3d = spawnSync(process.execPath, ['scripts/check_streetsigns3d.mjs'], { stdio: 'inherit' });
if (streetsigns3d.status !== 0) {
  failed = true;
  console.log(`!! check_streetsigns3d.mjs FAILED (exit ${streetsigns3d.status})`);
}
// Loạt thông báo / feedback sai (loop10-feedback): nút chế + toast
// chế đồ nói ĐÚNG lý do kẹt (thiếu món nào kèm số còn thiếu, hay
// thiếu cấp Chế tạo nào kèm cấp hiện tại — bug gốc: thùng mưa đủ đồ
// mà thiếu cấp vẫn báo "Thiếu đồ"); modal loot hiện TÊN TỦ THẬT
// theo loại container, tủ trống báo rõ bằng tên tủ, "Lấy tất cả"
// trên tủ trống có toast; cảnh báo nặng túi hiện SỐ KG SẼ CÓ sau
// khi nhặt (vừa đúng giới hạn vẫn được, bao da +4 kg → trần 16 kg);
// debug "Cho đồ" quá nặng toast rõ món + nặng bao nhiêu + túi còn
// trống bao nhiêu. Chỉ sửa text / điều kiện hiển thị, không đụng
// logic gameplay hay logic loot (P0 modal loot xem
// check_lootmodal3d.mjs). Fail-on-old: FAILS on master 9a62ec7 (no
// craftFeedback3d.ts, nút chế vẫn 'Thiếu đồ', tiêu đề modal vẫn
// tĩnh "Lục tủ đồ").
console.log('\n=== check_feedback10.mjs ===');
const feedback10 = spawnSync(process.execPath, ['scripts/check_feedback10.mjs'], { stdio: 'inherit' });
if (feedback10.status !== 0) {
  failed = true;
  console.log(`!! check_feedback10.mjs FAILED (exit ${feedback10.status})`);
}
// Spatial index 3D (refactor S1): module thuần spatial3d.ts —
// insert/update/remove/clear/queryRadius/queryCell/forEachNear khớp
// brute force trên fixture cố định + stress xác định. Dead code có
// chủ ý: chưa nối vào game, instance tạo ở S2/S3. Fail-on-old:
// FAILS on master f13f6cc (no spatial3d.ts).
console.log('\n=== check_spatial3d.mjs ===');
const spatial3d = spawnSync(process.execPath, ['scripts/check_spatial3d.mjs'], { stdio: 'inherit' });
if (spatial3d.status !== 0) {
  failed = true;
  console.log(`!! check_spatial3d.mjs FAILED (exit ${spatial3d.status})`);
}
console.log(failed ? '\nSOME CHECKS FAILED' : '\nALL PHASE CHECKS PASSED');
process.exit(failed ? 1 : 0);
