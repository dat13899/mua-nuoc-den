// check_deadcode3d.mjs — Đợt 18 việc 3/4: dọn code chết + cắt file
// 2D-era khỏi bundle 3D (items.ts / press.ts / npcs.ts).
// - Không file nào trong src/renderer3d/ import ../items, ../press
//   hay ../npcs (alarmWakeAt dời sang alarm3d.ts, barterValue dời
//   sang trader3d.ts — hàm cũ trong npcs.ts chỉ còn làm oracle cho
//   check này, không vào bundle game).
// - src/windows.ts + src/carwindows.ts đã xóa (0 importer).
// - Không còn comment nào khẳng định smoking.ts tồn tại (file không
//   có thật); các chỗ nhắc tới nó phải là câu đính chính ("no
//   smoking.ts" / "không có file smoking.ts").
// - src/skills.ts giữ lại nhưng ghi rõ 2D-only (không xóa vì
//   items.ts/press.ts còn trong repo và import type SkillId).
// - alarmWakeAt: hằng số + các mốc biên (giờ kẹp 04–10, ngủ tối
//   thiểu 3h, tối đa 16h) y nguyên press.ts GĐ62.
// - traderValue: bằng hàm cũ cho TOÀN BỘ catalog 3D (parse literal
//   ITEMS trong main3d.ts, đối chiếu với barterValue cũ trong
//   npcs.ts làm oracle) — không đổi luật giá, kể cả quirk
//   pistol/shotgun = 5 (lệch id 2D/3D, ghi chú trong trader3d.ts).
// Fail-on-old: FAILS on master c83a364e (renderer3d còn import
// ../press + ../npcs, windows.ts/carwindows.ts còn tồn tại,
// smoking.ts còn được nhắc như file thật).
// Run: node scripts/check_deadcode3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-deadcode3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-deadcode3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.alarmWakeAt !== 'function' || typeof m.traderValue !== 'function' || typeof m.oldBarterValue !== 'function') {
  console.log('FAIL: alarmWakeAt/traderValue/oldBarterValue missing from check-deadcode3d-entry (alarm3d/trader3d/npcs not implemented)');
  process.exit(1);
}
const { ALARM_HOUR_MAX, ALARM_HOUR_MIN, ALARM_MAX_SLEEP_MIN, ALARM_MIN_SLEEP_MIN, alarmWakeAt, oldBarterValue, traderValue, TRADER_VALUE } = m;

// --- 1) không import 2D-era từ renderer3d -----------------------------------
function tsFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...tsFiles(p));
    else if (e.endsWith('.ts')) out.push(p);
  }
  return out;
}
const r3d = tsFiles('src/renderer3d');
assert(r3d.length > 50, `src/renderer3d must hold the 3D modules (found ${r3d.length} .ts files)`);
for (const f of r3d) {
  const src = readFileSync(f, 'utf8');
  assert(!/from\s+['"]\.\.\/(items|press|npcs)['"]/.test(src), `${f} must not import ../items, ../press or ../npcs (2D-era cut from the 3D bundle)`);
  assert(!/from\s+['"]\.\.\/skills['"]/.test(src), `${f} must not import ../skills (2D-era SkillId, not 3D SkillKey)`);
}
// alarmWakeAt phải đi qua module 3D mới, không còn qua ../press.
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
assert(main3d.includes("} from './alarm3d'"), 'main3d.ts must import ALARM_HOUR_* from ./alarm3d (not ../press)');
const sleep3d = readFileSync('src/renderer3d/sleep3d.ts', 'utf8');
assert(sleep3d.includes("import { alarmWakeAt } from './alarm3d'"), 'sleep3d.ts must import alarmWakeAt from ./alarm3d (not ../press)');
assert(existsSync('src/renderer3d/alarm3d.ts'), 'src/renderer3d/alarm3d.ts must exist (moved alarm helpers)');
assert(!main3d.includes("from '../press'") && !sleep3d.includes("from '../press'"), 'main3d.ts/sleep3d.ts must not import ../press at all');

// --- 2) file chết đã xóa ------------------------------------------------------
assert(!existsSync('src/windows.ts'), 'src/windows.ts must be deleted (dead file, 0 importers)');
assert(!existsSync('src/carwindows.ts'), 'src/carwindows.ts must be deleted (dead file, 0 importers)');
const srcFiles = tsFiles('src');
for (const f of srcFiles) {
  const src = readFileSync(f, 'utf8');
  assert(!/from\s+['"]\.\.?\/(car)?windows['"]/.test(src), `${f} must not import windows/carwindows (deleted files)`);
}

// --- 3) smoking.ts: không còn khẳng định sai ---------------------------------
// File smoking.ts không tồn tại; mọi lần nhắc tới nó trong src/ phải là
// câu đính chính ("no smoking.ts" / "không có file smoking.ts"), kiểm
// trên cửa sổ 2 dòng (dòng nhắc + dòng trước) đã chuẩn hóa.
for (const f of srcFiles) {
  const lines = readFileSync(f, 'utf8').split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes('smoking.ts')) continue;
    const window = ((lines[i - 1] ?? '') + ' ' + lines[i]).replace(/\/\//g, '').replace(/\s+/g, ' ');
    assert(/no smoking\.ts|không có (file )?smoking\.ts/i.test(window), `${f}:${i + 1} mentions smoking.ts without a correction ("no smoking.ts" / "không có file smoking.ts") — the file does not exist`);
  }
}

// --- 4) skills.ts giữ lại, ghi rõ 2D-only ------------------------------------
const skills = readFileSync('src/skills.ts', 'utf8');
assert(/2D-ERA|2D-only/i.test(skills.slice(0, 800)), 'src/skills.ts must state in its header that it is 2D-only (kept, not deleted, because items.ts/press.ts still import type SkillId)');
assert(!/from\s+['"]\.\.\/skills['"]/.test(main3d) && !/from\s+['"]\.\.\/skills['"]/.test(sleep3d), '3D modules must not import ../skills');

// --- 5) alarmWakeAt: hằng số + mốc biên y nguyên press.ts GĐ62 ---------------
assert(ALARM_HOUR_MIN === 4 && ALARM_HOUR_MAX === 10, `ALARM_HOUR_MIN/MAX must be 4/10 (got ${ALARM_HOUR_MIN}/${ALARM_HOUR_MAX})`);
assert(ALARM_MIN_SLEEP_MIN === 180 && ALARM_MAX_SLEEP_MIN === 960, `ALARM_MIN/MAX_SLEEP_MIN must be 180/960 (got ${ALARM_MIN_SLEEP_MIN}/${ALARM_MAX_SLEEP_MIN})`);
assert(alarmWakeAt(1380, 7) === 1860, '23:00 + alarm 07:00 -> next day 07:00 (1860)');
assert(alarmWakeAt(120, 4) === 1080, '02:00 + alarm 04:00 -> next 04:00 is only 2h away (<3h min), pushed a day (26h) then clamped to the 16h max (1080 = 18:00)');
assert(alarmWakeAt(120, 10) === 600, '02:00 + alarm 10:00 -> same day 10:00 (600)');
assert(alarmWakeAt(0, 4) === 240, '00:00 + alarm 04:00 -> 240');
assert(alarmWakeAt(600, 4) === 1560, '10:00 + alarm 04:00 -> next day 04:00 is 18h away, clamped to 16h (1560)');
assert(alarmWakeAt(120, 2) === 1080, 'alarm hour 2 clamps to 04:00 -> same as (120, 4), 1080');
assert(alarmWakeAt(120, 12) === 600, 'alarm hour 12 clamps to 10:00 -> 600');
assert(alarmWakeAt(600, 10) === 1560, '10:00 + alarm 10:00 -> same hour next day is 24h away, clamped to 16h (1560)');

// --- 6) traderValue: bằng hàm cũ cho toàn bộ catalog 3D -----------------------
// Parse literal ITEMS trong main3d.ts (khối const ITEMS: Record<...> =
// { ... }; — mỗi entry 1 dòng "key: { id: '...', ... kind: '...' }",
// key === id đã verify). id nào có trong TRADER_VALUE hoặc book_
// thì traderValue không đi qua barterValue nên không đối chiếu oracle.
const itemsStart = main3d.indexOf('const ITEMS: Record<string, ItemDef> = {');
assert(itemsStart >= 0, 'main3d.ts must contain the ITEMS literal');
const itemsEnd = main3d.indexOf('\n};', itemsStart);
assert(itemsEnd > itemsStart, 'ITEMS literal must close with "};"');
const itemsBlock = main3d.slice(itemsStart, itemsEnd);
const entryRe = /^\s{2}([a-z0-9_]+): \{ id: '([a-z0-9_]+)'/gm;
const catalogIds = [];
let em;
while ((em = entryRe.exec(itemsBlock)) !== null) {
  assert(em[1] === em[2], `ITEMS entry key '${em[1]}' must equal its id '${em[2]}'`);
  catalogIds.push(em[2]);
}
assert(catalogIds.length >= 150, `ITEMS catalog parse must find the full catalog (found ${catalogIds.length} ids, expected ~199)`);
assert(new Set(catalogIds).size === catalogIds.length, 'ITEMS catalog must not contain duplicate ids');
// Spot checks đọc được (thang giá neo: xăng 30, kháng sinh 28...).
assert(traderValue('gasoline') === 30, "traderValue('gasoline') must be 30 (BARTER_TABLE)");
assert(traderValue('pistol') === 5, "traderValue('pistol') must stay 5 — quirk do lệch id 2D/3D, KHÔNG tự sửa thành 80 (xem BARTER_LEGACY trong trader3d.ts)");
assert(traderValue('flashlight') === 25, "traderValue('flashlight') must stay 25 (2D kind 'weapon', not 3D kind 'mat')");
assert(traderValue('antibiotic') === 45, "traderValue('antibiotic') must be 45 (TRADER_VALUE, not BARTER_LEGACY 5)");
assert(traderValue('katana') === 25, "traderValue('katana') must be 25 (kind 'weapon' fallback)");
let oracleChecked = 0;
for (const id of catalogIds) {
  if (TRADER_VALUE[id] !== undefined || id.startsWith('book_')) continue;
  const old = oldBarterValue(id);
  const now = traderValue(id);
  assert(now === old, `traderValue('${id}') must equal old npcs.barterValue (${old}), got ${now} — barter pricing changed`);
  oracleChecked++;
}
// 199 catalog − 80 book_ (giá theo tier riêng) − 28 trong
// TRADER_VALUE = 91 id đi qua barterValue; ngưỡng 80 là guard
// chống parse rỗng, không phải số pin cứng.
assert(oracleChecked >= 80, `oracle comparison must cover most of the catalog (checked ${oracleChecked} ids)`);

console.log(`check_deadcode3d: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
