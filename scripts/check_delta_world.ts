// Self-check for the Bến Đầu Nguồn tide and secrets. Run: node scripts/check_delta_world.ts
// Guards the design promises: the boat only shows around noon, the sandbar only at low tide,
// the village never floods, and Người Chìm always spawn in deep water away from the player.
import assert from 'node:assert/strict';
import { DeltaWorld, VILLAGE, HOUSES } from '../src/delta_world.ts';

const w = new DeltaWorld(2400, 1800);
const poi = (id: string) => {
  const p = w.pois.find((q) => q.id === id);
  assert.ok(p, `missing POI ${id}`);
  return p;
};

// Noon = lowest ebb, midnight = highest flood
w.setTime(0.25);
assert.ok(Math.abs(w.tide) < 1e-9);
w.setTime(0.75);
assert.ok(Math.abs(w.tide - 1) < 1e-9);

// The sunken boat: exposed only around noon, hidden again by mid-afternoon.
w.setTime(0.25);
assert.ok(w.isExposed(poi('boat')), 'boat visible at noon');
w.setTime(0.35);
assert.ok(!w.isExposed(poi('boat')), 'boat hidden by mid-afternoon');

// Sandbar to the shrine islet: walkable at low tide, flooded at night
w.setTime(0.25);
assert.ok(!w.isWet(560, 1350), 'sandbar dry at low tide');
w.setTime(0.75);
assert.ok(w.isWet(560, 1350), 'sandbar flooded at high tide');
assert.ok(w.isExposed(poi('shrine')), 'shrine islet itself stays above water');

// Mud-flat caches only at lowish tide
w.setTime(0.25);
assert.ok(w.isExposed(poi('cache_west')));
w.setTime(0.75);
assert.ok(!w.isExposed(poi('cache_west')));

// Village, houses and the pier never flood, even on the third night
w.floodBoost = 0.06;
w.setTime(0.75);
assert.ok(!w.isWet(VILLAGE.x, VILLAGE.y), 'village yard dry');
for (const h of HOUSES) assert.ok(!w.isWet(h.x + h.w / 2, h.y + h.h + 10), 'house front dry');
assert.ok(!w.isWet(1204, 1150), 'pier dry');
for (const p of w.pois.filter((q) => q.kind === 'LANTERN' || q.kind === 'SURVIVOR' || q.kind === 'NOTE')) {
  if (p.id === 'note_bottle') continue; // sits on the pond edge on purpose
  assert.ok(w.isExposed(p), `${p.id} reachable at high tide`);
}

// Night spawns come out of deep water, far from the player
for (let i = 0; i < 200; i++) {
  const s = w.pickNightSpawn(VILLAGE.x, VILLAGE.y);
  assert.ok(s, 'found a spawn');
  assert.ok(w.depthAt(s.x, s.y) >= 0.05);
  assert.ok(Math.hypot(s.x - VILLAGE.x, s.y - VILLAGE.y) >= 520);
}

// Interaction respects exposure: nothing to dig at the cache while it is under water
w.setTime(0.75);
assert.equal(w.findInteractable(900, 1215), null);
w.setTime(0.25);
assert.equal(w.findInteractable(900, 1215)?.id, 'cache_west');

// Second layer: the 73 mark on the tide gauge is reachable (tide passes 73% during the night, gauge stays dry)
let hit73 = false;
for (let t = 0.5; t < 0.95; t += 0.001) {
  w.setTime(t);
  if (Math.abs(w.tide * 100 - 73) <= 1.5 && w.isExposed(poi('gauge'))) hit73 = true;
}
assert.ok(hit73, 'gauge 73 reachable at night');

console.log('delta_world OK');

// ---------------------------------------------------------------- all chapters
import { CHAPTERS, RIVER_MAPS } from '../src/delta_chapters.ts';
for (const id of RIVER_MAPS) {
  const L = CHAPTERS[id];
  const cw = new DeltaWorld(2400, 1800, L);
  cw.floodBoost = 0.06;
  cw.setTime(0.75);
  assert.ok(!cw.isWet(L.village.x, L.village.y), `${id}: village dry at peak flood`);
  for (const h of L.houses) assert.ok(!cw.isWet(h.x + h.w / 2, h.y + h.h + 10), `${id}: house front dry`);
  for (const [x, y] of L.lanterns) assert.ok(!cw.isWet(x, y), `${id}: lantern spot dry`);
  for (const p of cw.pois.filter((q) => q.kind === 'SURVIVOR' || q.kind === 'BENCH' || q.kind === 'SHRINE'))
    assert.ok(cw.isExposed(p), `${id}: ${p.id} above water at flood`);
  let spawns = 0;
  for (let i = 0; i < 50; i++) if (cw.pickNightSpawn(L.village.x, L.village.y)) spawns++;
  assert.ok(spawns >= 45, `${id}: night spawns available (${spawns}/50)`);
  // Every POI can be reached at some time of day
  for (const p of cw.pois) {
    let ever = false;
    for (let t = 0; t < 1; t += 0.01) {
      cw.setTime(t);
      if (cw.isExposed(p)) ever = true;
    }
    assert.ok(ever, `${id}: ${p.id} is exposed at some point`);
  }
}
// Chapter 2's skiff only shows at low water; chapter 3's altar causeway only at the lowest ebb
const c2 = new DeltaWorld(2400, 1800, CHAPTERS.RUNG_DUOC);
const skiff = c2.pois.find((q) => q.kind === 'SKIFF')!;
c2.setTime(0.25);
assert.ok(c2.isExposed(skiff), 'skiff visible at ebb');
c2.setTime(0.75);
assert.ok(!c2.isExposed(skiff), 'skiff hidden at flood');
const c3 = new DeltaWorld(2400, 1800, CHAPTERS.DAU_NGUON);
c3.setTime(0.25);
assert.ok(!c3.isWet(1200, 850), 'altar causeway dry at noon');
c3.setTime(0.5);
assert.ok(c3.isWet(1200, 850), 'altar causeway flooded by dusk');
console.log('chapters OK');
