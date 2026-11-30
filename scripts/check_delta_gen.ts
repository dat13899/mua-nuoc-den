// Self-check for the generated river worlds. Run: npm run check
// Every seed must keep the design promises the hand-made chapters kept.
import assert from 'node:assert/strict';
import { DeltaWorld } from '../src/delta_world.ts';
import { CHAPTERS, RIVER_MAPS } from '../src/delta_chapters.ts';
import { generateChapter } from '../src/delta_gen.ts';

const W = 4800;
const H = 3600;
let worlds = 0;
for (const id of RIVER_MAPS) {
  for (let seed = 1; seed <= 12; seed++) {
    const L = generateChapter(CHAPTERS[id], W, H, seed * 7919);
    // gen-time roads only: DeltaWorld adds house footpaths later, and a footpath may
    // legitimately pass beside a lantern
    const genPaths = L.paths.slice();
    const onGenPath = (x: number, y: number, m: number) => {
      for (const s of genPaths) {
        const dx = s.x1 - s.x0;
        const dy = s.y1 - s.y0;
        const t = Math.max(0, Math.min(1, ((x - s.x0) * dx + (y - s.y0) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(x - s.x0 - dx * t, y - s.y0 - dy * t) < m) return true;
      }
      return false;
    };
    const w = new DeltaWorld(W, H, L);
    const tag = `${id} seed ${seed}`;
    // every story point made it into the world
    assert.equal(L.pois.length, CHAPTERS[id].pois.length, `${tag}: all POIs placed`);
    // the village, its houses and lanterns stay dry on the worst night
    w.floodBoost = 0.06;
    w.setTime(0.75);
    assert.ok(!w.isWet(L.village.x, L.village.y), `${tag}: village dry at peak flood`);
    for (const h of w.houses) assert.ok(!w.isWet(h.x + h.w / 2, h.y + h.h + 10), `${tag}: house front dry`);
    for (const [x, y] of L.lanterns) assert.ok(!w.isWet(x, y), `${tag}: lantern spot dry`);
    // lanterns and drums stand beside the roads, never in them; fuel drums stay dry
    for (const [x, y] of L.lanterns) assert.ok(!onGenPath(x, y, 20), `${tag}: lantern off the paths`);
    for (const b of L.barrels.filter((q) => q.v === 'FUEL')) assert.ok(!w.isWet(b.x, b.y), `${tag}: fuel drum dry at flood`);
    for (const b of L.barrels) assert.ok(!onGenPath(b.x, b.y, 20), `${tag}: barrel off the paths`);
    // no story point ever lands in the middle of the village square (except the bench,
    // the gauge and the pier note, which belong there)
    for (const p of w.pois.filter((q) => q.kind !== 'BENCH' && q.kind !== 'GAUGE' && q.id !== 'note_pier'))
      assert.ok(Math.hypot(p.x - L.village.x, p.y - L.village.y) > L.village.r * 0.25, `${tag}: ${p.id} outside the village square`);
    for (const p of w.pois.filter((q) => q.kind === 'SURVIVOR' || q.kind === 'BENCH' || q.kind === 'SHRINE')) assert.ok(w.isExposed(p), `${tag}: ${p.id} above water at flood`);
    // every point can be reached at some time of day
    w.floodBoost = 0;
    for (const p of w.pois) {
      let ever = false;
      for (let t = 0; t < 1; t += 0.01) {
        w.setTime(t);
        if (w.isExposed(p)) ever = true;
      }
      assert.ok(ever, `${tag}: ${p.id} is exposed at some point`);
    }
    // the drowned have deep water to rise from
    let spawns = 0;
    for (let i = 0; i < 50; i++) if (w.pickNightSpawn(L.village.x, L.village.y)) spawns++;
    assert.ok(spawns >= 45, `${tag}: night spawns (${spawns}/50)`);
    // timed secrets
    const boat = w.pois.find((q) => q.kind === 'BOAT');
    if (boat) {
      w.setTime(0.25);
      assert.ok(w.isExposed(boat), `${tag}: boat visible at noon`);
      w.setTime(0.75);
      assert.ok(!w.isExposed(boat), `${tag}: boat hidden at night`);
    }
    const skiff = w.pois.find((q) => q.kind === 'SKIFF');
    if (skiff) {
      w.setTime(0.25);
      assert.ok(w.isExposed(skiff), `${tag}: skiff visible at ebb`);
      w.setTime(0.75);
      assert.ok(!w.isExposed(skiff), `${tag}: skiff hidden at flood`);
    }
    const gauge = w.pois.find((q) => q.kind === 'GAUGE');
    if (gauge) {
      let hit73 = false;
      for (let t = 0.5; t < 0.95; t += 0.001) {
        w.setTime(t);
        if (Math.abs(w.tide * 100 - 73) <= 1.5 && w.isExposed(gauge)) hit73 = true;
      }
      assert.ok(hit73, `${tag}: gauge 73 reachable`);
    }
    // walkable: from the village, wading no deeper than the player can (0.12), every place can be
    // reached at noon, and at dusk (tide up) everything not meant for low tide is still reached by bridge
    if (id === 'BEN_DAU_NGUON') {
      const reach = (time: number) => {
        w.setTime(time);
        const G = 16;
        const gc = Math.ceil(W / G);
        const gr = Math.ceil(H / G);
        const seen = new Uint8Array(gc * gr);
        const ok = (c: number, r: number) => c > 3 && r > 20 && c < gc - 4 && r < gr - 4 && w.depthAt(c * G, r * G) <= 0.12;
        const q = [Math.floor(L.village.y / G) * gc + Math.floor(L.village.x / G)];
        seen[q[0]] = 1;
        while (q.length) {
          const j = q.pop()!;
          const c = j % gc;
          const r = Math.floor(j / gc);
          for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const k = (r + dr) * gc + c + dc;
            if (!seen[k] && ok(c + dc, r + dr)) {
              seen[k] = 1;
              q.push(k);
            }
          }
        }
        return (x: number, y: number) => {
          for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (seen[(Math.floor(y / G) + dy) * gc + Math.floor(x / G) + dx]) return true;
          return false;
        };
      };
      const noon = reach(0.25);
      for (const p of w.pois) assert.ok(noon(p.x, p.y), `${tag}: ${p.id} reachable on foot at noon`);
      const dusk = reach(0.5);
      for (const p of w.pois.filter((q) => q.kind === 'NOTE' || q.kind === 'SURVIVOR' || q.kind === 'LANTERN' || q.kind === 'BENCH'))
        assert.ok(dusk(p.x, p.y), `${tag}: ${p.id} reachable on foot at dusk`);
    }
    // a real village
    assert.ok(w.houses.length >= (id === 'BEN_DAU_NGUON' ? 9 : 5), `${tag}: village has houses (${w.houses.length})`);
    // san choi chung bang be tong giua lang: co vua, khong de nha/cua, giu tam lang,
    // luoi o (64/96 tuy co san) du cho dan san dung rieng tung o
    const pz = w.plaza;
    assert.ok(pz.w >= 200 && pz.w <= 1500 && pz.h >= 140 && pz.h <= 1000, `${tag}: plaza ${pz.w}x${pz.h}`);
    assert.ok(w.inPlaza(L.village.x, L.village.y), `${tag}: plaza holds the village centre`);
    for (const h of w.houses) {
      assert.ok(!(pz.x0 < h.x + h.w + 24 && pz.x1 > h.x - 24 && pz.y0 < h.y + h.h + 24 && pz.y1 > h.y - 24), `${tag}: plaza clear of houses`);
      assert.ok(!w.inPlaza(h.x + h.w / 2, h.y + h.h + 14), `${tag}: plaza clear of doors`);
    }
    const cells: { x: number; y: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const c = w.plazaCell(i);
      if (!c) break;
      cells.push(c);
    }
    assert.ok(cells.length >= 8, `${tag}: plaza cells (${cells.length})`);
    for (let i = 0; i < cells.length; i++)
      for (let j = i + 1; j < cells.length; j++)
        assert.ok(Math.hypot(cells[i].x - cells[j].x, cells[i].y - cells[j].y) >= 64, `${tag}: plaza cells spaced`);
    // every house stands on the same piece of walkable ground as the village square,
    // so a villager can always walk home without crossing water
    const villageLand = w.landId(L.village.x, L.village.y);
    assert.ok(villageLand >= 0, `${tag}: village on walkable ground`);
    for (const h of w.houses)
      assert.ok(w.landId(h.x + h.w / 2, h.y + h.h / 2) === villageLand, `${tag}: house on the village land`);
    worlds++;
  }
}
console.log(`delta_gen OK (${worlds} worlds)`);
