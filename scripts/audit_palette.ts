// Audit palette P0 SpriteCook — chay trong `npm run check` (noi tu Audit 5
// pass 7, B#3). Dem hex literal (#rrggbb / #rgb / #rrggbbaa) + so 0xRRGGBB
// trong src/, liet ke mau dung >20 lan, mau chi dung 1 lan (orphan), mau gan
// trung nhau (chenh toi da < 8 moi kenh RGB), va phan nhom ~12 ramp theo
// hue/do sang de gom trong P1/P6.
// Chay: npx tsx scripts/audit_palette.ts
// Luu y: dem ca literal trong comment/chuoi (hiem); chi quet src/ (.ts), khong quet
// index.html/CSS. Mau 8 so bi cat alpha ve 6 so truoc khi dem.
import fs from 'node:fs';
import path from 'node:path';

const SRC = new URL('../src/', import.meta.url).pathname;
const HEX_RE = /#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const NUM_RE = /\b0x([0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const NEAR_DUP_DELTA = 8;
const TOP_N = 20;

interface ColorInfo {
  count: number;
  files: Set<string>;
}

function normalize(raw: string): string {
  let h = raw.toLowerCase();
  if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  if (h.length === 9) h = h.slice(0, 7); // cat alpha #rrggbbaa -> #rrggbb
  return h;
}

function rgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function listTs(dir: string, out: string[]): void {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listTs(p, out);
    else if (e.name.endsWith('.ts')) out.push(p);
  }
}

const files: string[] = [];
listTs(SRC, files);
files.sort();

const globalCount = new Map<string, ColorInfo>();
const perFile = new Map<string, Map<string, number>>();
let totalHash = 0;
let totalNum = 0;
let filesWithColors = 0;

for (const f of files) {
  const rel = path.relative(new URL('..', import.meta.url).pathname, f);
  const text = fs.readFileSync(f, 'utf8');
  const fileMap = new Map<string, number>();
  for (const m of text.matchAll(HEX_RE)) {
    const hex = normalize(m[0]);
    totalHash++;
    fileMap.set(hex, (fileMap.get(hex) ?? 0) + 1);
    const info = globalCount.get(hex);
    if (info) {
      info.count++;
      info.files.add(rel);
    } else {
      globalCount.set(hex, { count: 1, files: new Set([rel]) });
    }
  }
  for (const m of text.matchAll(NUM_RE)) {
    const hex = normalize('#' + m[1]);
    totalNum++;
    fileMap.set(hex, (fileMap.get(hex) ?? 0) + 1);
    const info = globalCount.get(hex);
    if (info) {
      info.count++;
      info.files.add(rel);
    } else {
      globalCount.set(hex, { count: 1, files: new Set([rel]) });
    }
  }
  if (fileMap.size > 0) {
    filesWithColors++;
    perFile.set(rel, fileMap);
  }
}

// --- Top mau lap ---
const sorted = [...globalCount.entries()].sort((a, b) => b[1].count - a[1].count);
const orphans = sorted.filter(([, info]) => info.count === 1);
const frequent = sorted.filter(([, info]) => info.count > TOP_N);

// --- Mau gan trung (union-find, chenh toi da < 8 moi kenh) ---
const distinct = [...globalCount.keys()];
const parent = new Map<string, string>(distinct.map((h) => [h, h]));
function find(x: string): string {
  const p = parent.get(x) as string;
  if (p === x) return x;
  const r = find(p);
  parent.set(x, r);
  return r;
}
function union(a: string, b: string): void {
  const ra = find(a);
  const rb = find(b);
  if (ra !== rb) parent.set(ra, rb);
}
const rgbs = new Map<string, [number, number, number]>(distinct.map((h) => [h, rgb(h)]));
for (let i = 0; i < distinct.length; i++) {
  const [r1, g1, b1] = rgbs.get(distinct[i]) as [number, number, number];
  for (let j = i + 1; j < distinct.length; j++) {
    const [r2, g2, b2] = rgbs.get(distinct[j]) as [number, number, number];
    if (Math.abs(r1 - r2) < NEAR_DUP_DELTA && Math.abs(g1 - g2) < NEAR_DUP_DELTA && Math.abs(b1 - b2) < NEAR_DUP_DELTA) {
      union(distinct[i], distinct[j]);
    }
  }
}
const dupGroups = new Map<string, string[]>();
for (const h of distinct) {
  const root = find(h);
  const g = dupGroups.get(root);
  if (g) g.push(h);
  else dupGroups.set(root, [h]);
}
const dupList = [...dupGroups.values()]
  .filter((g) => g.length > 1)
  .map((g) => ({
    colors: g.sort((a, b) => (globalCount.get(b)?.count ?? 0) - (globalCount.get(a)?.count ?? 0)),
    uses: g.reduce((s, h) => s + (globalCount.get(h)?.count ?? 0), 0),
  }))
  .sort((a, b) => b.uses - a.uses);

// --- Phan nhom ramp (uu tien: trang/den/xam truoc, roi theo hue) ---
function hsl(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return [h, s, l];
}
function bucket(hex: string): string {
  const [h, s, l] = hsl(hex);
  if (l >= 0.92) return 'trang';
  if (l <= 0.08) return 'den';
  if (s <= 0.1) return 'xam';
  if (h >= 15 && h < 40 && s >= 0.35 && s <= 0.7 && l >= 0.4 && l <= 0.78) return 'da-nguoi';
  if (h < 15 || h >= 345) return 'do-gach';
  if (h < 40) return 'cam';
  if (h < 65) return 'vang';
  if (h < 165) return 'la';
  if (h < 200) return 'nuoc';
  if (h < 250) return 'xanh-duong';
  if (h < 290) return 'tim';
  return 'hong';
}
const BUCKETS = ['trang', 'den', 'xam', 'da-nguoi', 'do-gach', 'cam', 'vang', 'la', 'nuoc', 'xanh-duong', 'tim', 'hong'];
const bucketStat = new Map<string, { distinct: number; uses: number; top: [string, number][] }>();
for (const b of BUCKETS) bucketStat.set(b, { distinct: 0, uses: 0, top: [] });
for (const [hex, info] of globalCount) {
  const st = bucketStat.get(bucket(hex)) as { distinct: number; uses: number; top: [string, number][] };
  st.distinct++;
  st.uses += info.count;
  st.top.push([hex, info.count]);
}
for (const st of bucketStat.values()) st.top.sort((a, b) => b[1] - a[1]);

// --- In bao cao ---
const line = (s: string): void => console.log(s);
line('=== AUDIT PALETTE P0 (src/*.ts) ===');
line(`file .ts quet: ${files.length} (co mau: ${filesWithColors})`);
line(`tong literal #hex: ${totalHash} | tong literal 0xRRGGBB: ${totalNum}`);
line(`mau rieng biet (sau chuan hoa): ${distinct.length}`);
line(`mau dung >${TOP_N} lan: ${frequent.length} | mau chi dung 1 lan (orphan): ${orphans.length}`);
line(`nhom gan trung (ΔRGB < ${NEAR_DUP_DELTA} moi kenh): ${dupList.length} nhom, ${dupList.reduce((s, g) => s + g.colors.length, 0)} mau trong nhom`);
line('');
line('--- Top 20 mau lap ---');
for (const [hex, info] of sorted.slice(0, TOP_N)) {
  line(`${hex} x${info.count} (${info.files.size} file)`);
}
line('');
line('--- Top 10 file nhieu mau nhat (literal) ---');
const fileTotals = [...perFile.entries()]
  .map(([f, m]) => [f, [...m.values()].reduce((a, b) => a + b, 0), m.size] as [string, number, number])
  .sort((a, b) => b[1] - a[1]);
for (const [f, total, dcount] of fileTotals.slice(0, 10)) {
  line(`${f}: ${total} literal, ${dcount} mau rieng`);
}
line('');
line('--- Orphan theo file (top 10) ---');
const orphanByFile = new Map<string, number>();
for (const [, info] of orphans) {
  const f = [...info.files][0] as string;
  orphanByFile.set(f, (orphanByFile.get(f) ?? 0) + 1);
}
for (const [f, n] of [...orphanByFile.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
  line(`${f}: ${n} orphan`);
}
line(`(50 orphan dau: ${orphans.slice(0, 50).map(([h]) => h).join(' ')})`);
line('');
line('--- Nhom gan trung (top 15 theo tong luot dung) ---');
for (const g of dupList.slice(0, 15)) {
  const shown = g.colors.slice(0, 8).map((h) => `${h}x${globalCount.get(h)?.count ?? 0}`).join(' | ');
  const rest = g.colors.length > 8 ? ` | ... +${g.colors.length - 8} mau nua` : '';
  line(`[${shown}${rest}] ${g.colors.length} mau, tong ${g.uses} luot`);
}
line('');
line('--- Ramp (12 nhom theo hue/do sang) ---');
for (const b of BUCKETS) {
  const st = bucketStat.get(b) as { distinct: number; uses: number; top: [string, number][] };
  line(`${b}: ${st.distinct} mau rieng, ${st.uses} luot | top: ${st.top.slice(0, 5).map(([h, n]) => `${h}x${n}`).join(' ')}`);
}
line('');
line('--- Co trang/den thuan ---');
for (const hex of ['#ffffff', '#000000', '#fff', '#000']) {
  const info = globalCount.get(hex);
  if (info) line(`${hex} x${info.count}`);
}
line('=== HET ===');

// --- Audit 5 B#3: khoa ky luat mau (fail check neu vi pham) ---
// Nguong mau rieng = so do sau pass 7 (2026-12-01): 2358, giam tu 2388 dau pass.
// Moi pass sau chi duoc giu nguyen hoac giam, khong tang.
const MAX_DISTINCT = 2358;
const failures: string[] = [];
if (distinct.length > MAX_DISTINCT) {
  failures.push(`mau rieng ${distinct.length} > nguong ${MAX_DISTINCT} (Audit 5 B#3: moi pass khong duoc tang)`);
}
// 3 file da chuyen het sh() -> shade(): khong con diem goi sh() nao.
const SH_FILES = ['src/sprite_gen.ts', 'src/delta_render.ts', 'src/village_props.ts'];
for (const rel of SH_FILES) {
  const t = fs.readFileSync(new URL('../' + rel, import.meta.url).pathname, 'utf8');
  const n = (t.match(/\bsh\(/g) ?? []).length;
  if (n > 0) failures.push(`${rel} con ${n} diem goi sh() (Audit 5 B#3: phai dung shade() theo SHADE_TABLE)`);
  const w = (t.match(/#ffffff\b/gi) ?? []).length;
  if (w > 0) failures.push(`${rel} con ${w} #ffffff (Audit 5 B#3: dung trang am theo ngu canh)`);
}
// R-B#5 (rescan-fix-graphics): 5 file da gom het #ffffff ve trang am #ece4d2
// (mau da co san trong palette, tong mau rieng khong tang).
// A6-G#3: noi them 3 file (trap_sprites, villagers, matroi) — 10 literal da gom
// ve #ece4d2 / #fff6e0 theo ngu canh (muoi -> #ece4d2, anh mat / diem nong / loi lua -> #fff6e0).
const WARM_FILES = ['src/critter_sprites.ts', 'src/spirit_sprites.ts', 'src/folk_bosses.ts', 'src/game.ts', 'src/particles.ts', 'src/trap_sprites.ts', 'src/villagers.ts', 'src/matroi.ts'];
for (const rel of WARM_FILES) {
  const t = fs.readFileSync(new URL('../' + rel, import.meta.url).pathname, 'utf8');
  const w = (t.match(/#ffffff\b/gi) ?? []).length;
  if (w > 0) failures.push(`${rel} con ${w} #ffffff (R-B#5: dung trang am #ece4d2 theo ngu canh)`);
}
if (failures.length > 0) {
  for (const f of failures) console.error('PALETTE LOCK FAIL: ' + f);
  process.exit(1);
}
console.log(`palette lock OK: ${distinct.length} mau rieng (nguong ${MAX_DISTINCT}), 0 sh() / 0 #ffffff trong 3 file B#3 + 8 file R-B#5/A6-G#3`);
