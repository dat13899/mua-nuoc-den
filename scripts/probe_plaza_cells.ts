// P0 probe — NPC/POI unlock: do kich thuoc san + so o plazaCell dung duoc + o vong ngoai.
// Giai quyet mau thuan trong plan: san code-derived ~287x188 (layout tay r=330)
// vs comment ~840x555 — game that dung generateChapter (r~1056, world 4800x3600).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/probe_plaza_cells.ts
import { DeltaWorld } from '../src/delta_world.ts';
import { CHAPTERS } from '../src/delta_chapters.ts';
import { generateChapter } from '../src/delta_gen.ts';

const W = 4800;
const H = 3600;
const N = 20;

type Row = {
  seed: number;
  villageR: number;
  plazaW: number;
  plazaH: number;
  cell: number;
  rawCells: number;
  usableCells: number;
  outerCells: number;
  total: number;
};

const rows: Row[] = [];
for (let seed = 1; seed <= N; seed++) {
  const L = generateChapter(CHAPTERS.BEN_DAU_NGUON, W, H, seed * 7919);
  const w = new DeltaWorld(W, H, L);
  const pz = w.plaza;
  const CELL = pz.w >= 480 && pz.h >= 300 ? 96 : 64;
  const cols = Math.floor(pz.w / CELL);
  const rowsN = Math.floor(pz.h / CELL);
  let usable = 0;
  for (let i = 0; ; i++) {
    if (!w.plazaCell(i)) break;
    usable++;
    if (i > 500) break; // phong thu
  }
  // Vong ngoai: 1 lop o ke san (cung CELL), tam o keo dai luoi plaza ra ngoai 1 o
  // moi phia; chi dem o dat duoc: kho, khong trong nha, khong tren duong/boardwalk,
  // nam trong go lang (cach tam lang < village.r), cach tam o plaza >= CELL/2.
  let outer = 0;
  const c0 = Math.floor((pz.x0 - CELL) / CELL);
  const c1 = Math.floor((pz.x1 + CELL) / CELL);
  const r0 = Math.floor((pz.y0 - CELL) / CELL);
  const r1 = Math.floor((pz.y1 + CELL) / CELL);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const x = c * CELL + CELL / 2;
      const y = r * CELL + CELL / 2;
      // chi lop ngoai (tam nam ngoai rect san, ke san trong 1 o)
      if (x >= pz.x0 - 1 && x < pz.x1 + 1 && y >= pz.y0 - 1 && y < pz.y1 + 1) continue;
      if (x < pz.x0 - CELL - 1 || x > pz.x1 + CELL + 1 || y < pz.y0 - CELL - 1 || y > pz.y1 + CELL + 1) continue;
      if (w.elevationAt(x, y) <= 0.4) continue;
      if (w.inHouseFootprint(x, y)) continue;
      if (w.onPath(x, y, 20)) continue;
      if (Math.hypot(x - L.village.x, y - L.village.y) >= L.village.r) continue;
      outer++;
    }
  }
  rows.push({ seed, villageR: L.village.r, plazaW: pz.w, plazaH: pz.h, cell: CELL, rawCells: cols * rowsN, usableCells: usable, outerCells: outer, total: usable + outer });
}

const nums = (f: (r: Row) => number) => rows.map(f);
const min = (a: number[]) => Math.min(...a);
const max = (a: number[]) => Math.max(...a);
const avg = (a: number[]) => (a.reduce((s, v) => s + v, 0) / a.length).toFixed(1);
console.log('seed | villageR | plaza WxH | cell | raw | usable | outer | total');
for (const r of rows) {
  console.log(
    `${String(r.seed).padStart(4)} | ${String(r.villageR).padStart(8)} | ${String(r.plazaW).padStart(4)}x${String(r.plazaH).padStart(4)} | ${String(r.cell).padStart(4)} | ${String(r.rawCells).padStart(3)} | ${String(r.usableCells).padStart(6)} | ${String(r.outerCells).padStart(5)} | ${String(r.total).padStart(5)}`,
  );
}
console.log('---');
console.log(`plaza W: min ${min(nums((r) => r.plazaW))} max ${max(nums((r) => r.plazaW))} avg ${avg(nums((r) => r.plazaW))}`);
console.log(`plaza H: min ${min(nums((r) => r.plazaH))} max ${max(nums((r) => r.plazaH))} avg ${avg(nums((r) => r.plazaH))}`);
console.log(`cell sizes: ${[...new Set(rows.map((r) => r.cell))].join(', ')}`);
console.log(`usable cells (trong san): min ${min(nums((r) => r.usableCells))} max ${max(nums((r) => r.usableCells))} avg ${avg(nums((r) => r.usableCells))}`);
console.log(`outer cells (vong ngoai): min ${min(nums((r) => r.outerCells))} max ${max(nums((r) => r.outerCells))} avg ${avg(nums((r) => r.outerCells))}`);
console.log(`total: min ${min(nums((r) => r.total))} max ${max(nums((r) => r.total))} avg ${avg(nums((r) => r.total))}`);
const worst = min(nums((r) => r.total));
const need = 11;
console.log(`KET LUAN: seed xau nhat tong ${worst} o (can ${need} thuc the) -> ${worst >= need ? 'DU, khong can vong ngoai' : worst >= need - 3 ? 'DU NEU CO VONG NGOAI' : 'THIEU, can vong ngoai + giam muc tieu'}`);
console.log(`Trong san khong vong ngoai: min ${min(nums((r) => r.usableCells))} o -> ${min(nums((r) => r.usableCells)) >= need ? 'DU' : 'KHONG DU, BAT BUOC VONG NGOAI'}`);
