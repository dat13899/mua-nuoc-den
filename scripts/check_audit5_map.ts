// Audit 5 pass 1 (sinh map: F#1, F#2, F#3, F#4) — khoa lai bang sweep seed.
// Chay: npx tsx scripts/check_audit5_map.ts
// Moi seed (0-199): generateChapter chay 2 lan so determinism; dung
// DeltaWorld that + placeSectors dung nhu game.ts (isDry/isReachable/
// rectBlocked) + ensureWalkableToRect nhu game.ts sau khi dat vung; roi
// flood-fill tu lang (luoi 40u, di duoc neu elev >= 0 hoac tren boardwalk
// — cung luat voi sweep audit 5 + keepOutOfDeepWater) de kiem:
//  - F#1: du 5 vung tren moi seed (sectorCount == 5)
//  - F#2: moi vung co it nhat 1 diem kho di bo toi duoc tu lang
//  - F#3: khong rect nao 0% kho (dryMin >= 0,25 o placeOne)
//  - F#4: POI bat buoc (tru loai chi toi luc nuoc rong + BENCH) toi duoc
//  - determinism: chay lai cung seed 2 lan giong nhau
// R-F#1 (rescan 2026-12-02): checkSectorUnlocks phai bo qua vung da mo,
// neu khong moi chap toi spawn lai noi dung vung + spam blurb (duoc
// 23->33->43, mieu x3, moi ban sao Ho Den loot rieng +$250).
import fs from 'node:fs';
import { generateChapter } from '../src/delta_gen';
import { CHAPTERS } from '../src/delta_chapters';
import { DeltaWorld } from '../src/delta_world';
import { placeSectors, SECTOR_DEFS, type PlacedSector } from '../src/sectors';

const W = 4800;
const H = 3600;
const N = 200;
const LOW_TIDE_ONLY = new Set(['BOAT', 'CACHE', 'SKIFF', 'GAUGE', 'SHRINE']);

const fails: string[] = [];
function ok(cond: boolean, msg: string): void {
  if (!cond) fails.push(msg);
}

function digest(o: unknown): string {
  return JSON.stringify(o);
}

function sectorInfo(d: DeltaWorld) {
  return placeSectors({
    worldW: d.worldW,
    worldH: d.worldH,
    village: d.village,
    isDry: (x: number, y: number) => d.elevationAt(x, y) >= 0.15,
    isReachable: (x: number, y: number) => d.sameLand(d.village.x, d.village.y, x, y),
    rectBlocked: (r) => {
      const cx = Math.max(r.x, Math.min(d.village.x, r.x + r.w));
      const cy = Math.max(r.y, Math.min(d.village.y, r.y + r.h));
      if (Math.hypot(cx - d.village.x, cy - d.village.y) < d.village.r + 120) return true;
      if (d.pois.some((q) => (q.kind === 'SHRINE' || q.kind === 'GAUGE' || q.kind === 'BOAT' || q.kind === 'SKIFF' || q.kind === 'BENCH' || q.kind === 'SURVIVOR') && q.x > r.x - 80 && q.x < r.x + r.w + 80 && q.y > r.y - 80 && q.y < r.y + r.h + 80)) return true;
      if (d.houses.some((hs) => hs.x < r.x + r.w + 40 && hs.x + hs.w > r.x - 40 && hs.y < r.y + r.h + 40 && hs.y + hs.h > r.y - 40)) return true;
      const b0 = d.layout.boardwalks[0];
      if (b0 && b0.x < r.x + r.w + 120 && b0.x + b0.w > r.x - 120 && b0.y < r.y + r.h + 120 && b0.y + b0.h > r.y - 120) return true;
      return false;
    },
  });
}

// Flood-fill tren luoi 40u (giong sweep audit 5): di duoc neu elevation
// >= 0 hoac nam tren boardwalk (dat duoi cau duoc nang len 0.95).
function floodFrom(d: DeltaWorld) {
  const G = 40;
  const gc = Math.ceil(W / G);
  const gr = Math.ceil(H / G);
  const walk = new Uint8Array(gc * gr);
  for (let r = 0; r < gr; r++) {
    for (let c = 0; c < gc; c++) {
      const x = c * G + G / 2;
      const y = r * G + G / 2;
      const onWalk = d.layout.boardwalks.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
      walk[r * gc + c] = d.elevationAt(x, y) >= 0 || onWalk ? 1 : 0;
    }
  }
  const seen = new Uint8Array(gc * gr);
  const sx = Math.floor(d.village.x / G);
  const sy = Math.floor(d.village.y / G);
  const stack = [sy * gc + sx];
  seen[sy * gc + sx] = 1;
  while (stack.length) {
    const j = stack.pop()!;
    const c = j % gc;
    for (const k of [j - gc, j + gc, c > 0 ? j - 1 : -1, c < gc - 1 ? j + 1 : -1]) {
      if (k < 0 || k >= gc * gr || !walk[k] || seen[k]) continue;
      seen[k] = 1;
      stack.push(k);
    }
  }
  const reach = (x: number, y: number) => {
    for (let dy = -60; dy <= 60; dy += 30) {
      for (let dx = -60; dx <= 60; dx += 30) {
        const cx = Math.floor((x + dx) / G);
        const cy = Math.floor((y + dy) / G);
        if (cx >= 0 && cy >= 0 && cx < gc && cy < gr && seen[cy * gc + cx]) return true;
      }
    }
    return false;
  };
  return { reach };
}

let determinismMismatch = 0;
let seedsWith5 = 0;
let dryZero = 0;
const sectorUnreachable: { seed: number; sector: string }[] = [];
const poiUnreachable: { seed: number; poi: string; kind: string }[] = [];
const missing: { seed: number; sector: string }[] = [];

for (let seed = 0; seed < N; seed++) {
  const l1 = generateChapter(CHAPTERS.BEN_DAU_NGUON, W, H, seed);
  const l2 = generateChapter(CHAPTERS.BEN_DAU_NGUON, W, H, seed);
  const d1 = digest({ v: l1.village, pois: l1.pois, paths: l1.paths, bw: l1.boardwalks, stamps: l1.stamps, barrels: l1.barrels, lanterns: l1.lanterns });
  const d2 = digest({ v: l2.village, pois: l2.pois, paths: l2.paths, bw: l2.boardwalks, stamps: l2.stamps, barrels: l2.barrels, lanterns: l2.lanterns });
  if (d1 !== d2) determinismMismatch++;
  const world = new DeltaWorld(W, H, l1);
  if (seed < 5) {
    const w2 = new DeltaWorld(W, H, l2);
    if (digest(world.houses) !== digest(w2.houses) || digest(world.palms) !== digest(w2.palms)) determinismMismatch++;
  }

  const placed = sectorInfo(world);
  if (placed.length === 5) seedsWith5++;
  for (const def of SECTOR_DEFS) {
    if (!placed.some((p) => p.def.id === def.id)) missing.push({ seed, sector: def.id });
  }
  // Giong game.ts: bac cau toi vung nao chua toi duoc, truoc khi do.
  for (const p of placed) {
    const others = placed.filter((o) => o !== p).map((o) => o.rect);
    world.ensureWalkableToRect(p.rect, others);
  }
  const { reach } = floodFrom(world);
  for (const p of placed) {
    let dry = 0;
    let n = 0;
    for (let y = p.rect.y + 60; y < p.rect.y + p.rect.h; y += 120) {
      for (let x = p.rect.x + 60; x < p.rect.x + p.rect.w; x += 120) {
        n++;
        if (world.elevationAt(x, y) >= 0.15) dry++;
      }
    }
    if (n > 0 && dry === 0) dryZero++;
    let okReach = false;
    outer: for (let y = p.rect.y + 40; y < p.rect.y + p.rect.h; y += 80) {
      for (let x = p.rect.x + 40; x < p.rect.x + p.rect.w; x += 80) {
        if (world.elevationAt(x, y) >= 0.15 && reach(x, y)) {
          okReach = true;
          break outer;
        }
      }
    }
    if (!okReach) sectorUnreachable.push({ seed, sector: p.def.id });
  }
  for (const poi of world.pois) {
    if (!LOW_TIDE_ONLY.has(poi.kind) && poi.kind !== 'BENCH' && !reach(poi.x, poi.y)) {
      poiUnreachable.push({ seed, poi: poi.id, kind: poi.kind });
    }
  }
}

ok(determinismMismatch === 0, `determinism mismatch ${determinismMismatch}/${N} seed`);
ok(seedsWith5 === N, `du 5 vung: ${seedsWith5}/${N} seed (thieu: ${JSON.stringify(missing.slice(0, 10))})`);
ok(dryZero === 0, `rect 0% kho: ${dryZero}`);
ok(sectorUnreachable.length === 0, `vung khong toi duoc: ${sectorUnreachable.length} ${JSON.stringify(sectorUnreachable.slice(0, 10))}`);
ok(poiUnreachable.length === 0, `POI bat buoc khong toi duoc: ${poiUnreachable.length} ${JSON.stringify(poiUnreachable.slice(0, 10))}`);

// R-F#1: khoa o muc source (checkSectorUnlocks/spawnSectorContents la
// private tren Game, khong khoi tao headless duoc — hanh vi that duoc
// kiem bang probe live: goi checkSectorUnlocks 3 lan, duoc/mieu khong doi).
// Co "da mo" la sectorZones: chi set luc sinh map, delete duy nhat luc mo.
{
  const root = new URL('..', import.meta.url).pathname;
  const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
  const unlockStart = gameSrc.indexOf('private checkSectorUnlocks');
  const unlockEnd = gameSrc.indexOf('private spawnSectorContents', unlockStart);
  const unlockFn = unlockStart >= 0 && unlockEnd > unlockStart ? gameSrc.slice(unlockStart, unlockEnd) : '';
  ok(unlockFn.includes('if (!this.sectorZones.has(sc.def.id)) continue;'), 'R-F#1: checkSectorUnlocks thieu co bo qua vung da mo (sectorZones)');
  const spawnStart = gameSrc.indexOf('private spawnSectorContents');
  const spawnEnd = gameSrc.indexOf('/** Audit 5 F#3', spawnStart);
  const spawnFn = spawnStart >= 0 && spawnEnd > spawnStart ? gameSrc.slice(spawnStart, spawnEnd) : '';
  ok(spawnFn.includes('pushPoiOnce'), 'R-F#1: spawnSectorContents thieu chong trung POI theo id (pushPoiOnce)');
  for (const poiId of ['rungduoc-shrine', 'baican-wreck', 'hoden-cache', 'mieuhoang-shrine']) {
    ok(spawnFn.includes(`pushPoiOnce({ id: '${poiId}'`), `R-F#1: POI ${poiId} khong qua pushPoiOnce`);
  }
}

console.log(`check_audit5_map: seeds=${N} determinismMismatch=${determinismMismatch} seedsWith5=${seedsWith5} dryZero=${dryZero} sectorUnreachable=${sectorUnreachable.length} poiUnreachable=${poiUnreachable.length}`);
if (fails.length) {
  for (const f of fails) console.log(`FAIL: ${f}`);
  process.exit(1);
} else {
  console.log('check_audit5_map: OK');
}
