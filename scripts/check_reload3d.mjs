// Băng đạn + nạp đạn súng kiểu Zomboid (đợt 15): module thuần
// reload3d.ts — luật nạp/kẹt, trạng thái băng theo loại súng, save
// fragment 'reload' (gunMags, không bump v5) + wiring vào main3d /
// combat3d / itemtip3d / autotest + kỹ năng Nạp đạn thứ 9.
// Pure-module tests via esbuild bundle, như check_combat3d.mjs.
// Fail-on-old: FAILS on master 94ef586 (no reload3d.ts).
// Run: node scripts/check_reload3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const src = readFileSync('src/renderer3d/reload3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const combat3d = readFileSync('src/renderer3d/combat3d.ts', 'utf8');
const itemtip = readFileSync('src/renderer3d/itemtip3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const survival = readFileSync('src/renderer3d/survival3d.ts', 'utf8');
const skillbooks = readFileSync('src/renderer3d/skillbooks3d.ts', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần — không three, không DOM -------------------------
check('reload3d: no three import', !/from\s+['"]three['"]/.test(src) && !src.includes("require('three')"), 'imports three');
check('reload3d: no document/window usage', !/\bdocument\./.test(src) && !/\bwindow\./.test(src), 'touches DOM');
check('reload3d: exports pure fns + save', src.includes('export function freshGunMag')
  && src.includes('export function fullGunMag')
  && src.includes('export function reloadTimeFor') && src.includes('export function jamChancePerShot')
  && src.includes('export function ammoToLoad') && src.includes('export function startReload')
  && src.includes('export function tickReload') && src.includes('export function sanitizeGunMags')
  && src.includes('export function registerReloadSave') && src.includes('export interface GunMagState')
  && src.includes('export interface ReloadState'), 'missing exports');
check('reload3d: XP constants 12/6', src.includes('export const RELOAD_XP = 12') && src.includes('export const UNJAM_XP = 6'), '');

// --- Bundle + import ---------------------------------------------------------
let m;
{
  const out = join(tmpdir(), 'reload3d-bundle.mjs');
  try {
    buildSync({ entryPoints: ['src/renderer3d/reload3d.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  } catch (e) {
    console.log(`FAIL  reload3d: bundle failed: ${e.message}`);
    process.exit(1);
  }
  m = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
}
check('reload3d: bundle exports', typeof m.freshGunMag === 'function' && typeof m.fullGunMag === 'function' && typeof m.registerReloadSave === 'function', '');

// --- 1. freshGunMag: roll 50% rỗng / 50% nạp sẵn 1..magSize ---------------
{
  const seq = (arr) => { let i = 0; return () => arr[Math.min(i++, arr.length - 1)]; };
  const empty = m.freshGunMag(15, seq([0.6]));
  check('freshGunMag: rng >= 0.5 -> rỗng, condition 100, không kẹt',
    empty.ammo === 0 && empty.jammed === false && empty.condition === 100, JSON.stringify(empty));
  const one = m.freshGunMag(15, seq([0.1, 0.0]));
  check('freshGunMag: rng < 0.5 + 0.0 -> nạp sẵn 1 viên', one.ammo === 1, JSON.stringify(one));
  const full = m.freshGunMag(15, seq([0.1, 0.999]));
  check('freshGunMag: rng < 0.5 + 0.999 -> nạp sẵn đủ 15 viên', full.ammo === 15, JSON.stringify(full));
  const sg = m.freshGunMag(6, seq([0.2, 0.5]));
  check('freshGunMag: shotgun 6 viên, roll giữa -> 4 viên', sg.ammo === 4, JSON.stringify(sg));
}

// --- 1b. fullGunMag (đợt 34): súng khởi đầu LUÔN đầy băng ------------------
// Súng LOOT roll random qua freshGunMag (đúng vanilla — súng nhặt được
// có thể rỗng). Nhưng súng khởi đầu là đồ CHO SẴN, không phải loot:
// 2D GĐ82 gốc đã là "nạp sẵn 15 viên + 15 viên rời", nên nhân vật mới
// luôn có băng đầy 15/15 (xem check_starter3d §4).
{
  if (typeof m.fullGunMag !== 'function') {
    check('fullGunMag: lục khởi đầu đầy 15/15, condition 100, không kẹt', false, 'fullGunMag not exported');
    check('fullGunMag: cỡ băng khác cũng đầy (săn 6/6)', false, 'fullGunMag not exported');
  } else {
    const p = m.fullGunMag(15);
    check('fullGunMag: lục khởi đầu đầy 15/15, condition 100, không kẹt',
      p.ammo === 15 && p.jammed === false && p.condition === 100, JSON.stringify(p));
    const sg = m.fullGunMag(6);
    check('fullGunMag: cỡ băng khác cũng đầy (săn 6/6)', sg.ammo === 6, JSON.stringify(sg));
  }
}

// --- 2. reloadTimeFor: −5%/cấp Nạp đạn, sàn 50% ---------------------------
{
  check('reloadTimeFor: Lv.1 = đúng reloadTime (2,0s)', m.reloadTimeFor(2.0, 1) === 2.0, String(m.reloadTimeFor(2.0, 1)));
  check('reloadTimeFor: Lv.2 = −5% (1,9s)', Math.abs(m.reloadTimeFor(2.0, 2) - 1.9) < 1e-9, String(m.reloadTimeFor(2.0, 2)));
  check('reloadTimeFor: Lv.10 = ×0,55 (1,1s)', Math.abs(m.reloadTimeFor(2.0, 10) - 1.1) < 1e-9, String(m.reloadTimeFor(2.0, 10)));
  check('reloadTimeFor: Lv.20 kẹp sàn 50% (1,0s)', m.reloadTimeFor(2.0, 20) === 1.0, String(m.reloadTimeFor(2.0, 20)));
  check('reloadTimeFor: shotgun Lv.1 = 2,8s', m.reloadTimeFor(2.8, 1) === 2.8, String(m.reloadTimeFor(2.8, 1)));
}

// --- 3. jamChancePerShot: wear × 2% × (1 + mòn/50) ------------------------
{
  check('jam: lục mới (wear 0,4, cond 100) = 0,8%', Math.abs(m.jamChancePerShot(0.4, 100) - 0.008) < 1e-12, String(m.jamChancePerShot(0.4, 100)));
  check('jam: lục mòn hẳn (cond 0) = 2,4%', Math.abs(m.jamChancePerShot(0.4, 0) - 0.024) < 1e-12, String(m.jamChancePerShot(0.4, 0)));
  check('jam: lục nửa mòn (cond 50) = 1,6%', Math.abs(m.jamChancePerShot(0.4, 50) - 0.016) < 1e-12, String(m.jamChancePerShot(0.4, 50)));
  check('jam: săn mới (wear 0,6) = 1,2%', Math.abs(m.jamChancePerShot(0.6, 100) - 0.012) < 1e-12, String(m.jamChancePerShot(0.6, 100)));
  check('jam: condition kẹp 0..100', Math.abs(m.jamChancePerShot(0.4, 150) - 0.008) < 1e-12 && Math.abs(m.jamChancePerShot(0.4, -20) - 0.024) < 1e-12, '');
}

// --- 4. ammoToLoad: nạp bù = min(chỗ trống, đạn túi) ----------------------
{
  check('ammoToLoad: băng 3/15, túi 20 -> nạp 12', m.ammoToLoad(3, 15, 20) === 12, String(m.ammoToLoad(3, 15, 20)));
  check('ammoToLoad: băng rỗng, túi 5 -> nạp 5', m.ammoToLoad(0, 15, 5) === 5, String(m.ammoToLoad(0, 15, 5)));
  check('ammoToLoad: băng đầy -> nạp 0', m.ammoToLoad(15, 15, 30) === 0, String(m.ammoToLoad(15, 15, 30)));
  check('ammoToLoad: túi rỗng -> nạp 0', m.ammoToLoad(14, 15, 0) === 0, String(m.ammoToLoad(14, 15, 0)));
  check('ammoToLoad: shotgun 2/6, túi 10 -> nạp 4', m.ammoToLoad(2, 6, 10) === 4, String(m.ammoToLoad(2, 6, 10)));
}

// --- 5. startReload / tickReload -------------------------------------------
{
  const r = m.startReload('pistol', 2.0, 1);
  check('startReload: total 2,0s, left 2,0s', r.gunId === 'pistol' && r.totalSec === 2.0 && r.leftSec === 2.0, JSON.stringify(r));
  check('tickReload: 0,5s chưa xong, còn 1,5s', m.tickReload(r, 0.5) === false && Math.abs(r.leftSec - 1.5) < 1e-9, JSON.stringify(r));
  check('tickReload: đủ 2,0s thì xong', m.tickReload(r, 1.5) === true && r.leftSec <= 0, JSON.stringify(r));
  const fast = m.startReload('pistol', 2.0, 10);
  check('startReload: Lv.10 nạp nhanh hơn (1,1s)', Math.abs(fast.totalSec - 1.1) < 1e-9, String(fast.totalSec));
}

// --- 6. sanitizeGunMags ------------------------------------------------------
{
  const magSizeOf = (id) => ({ pistol: 15, shotgun: 6 })[id];
  const clean = m.sanitizeGunMags({
    pistol: { ammo: 12, jammed: false, condition: 90 },
    shotgun: { ammo: 99, jammed: 1, condition: 250 },
    bow: { ammo: 5, jammed: false, condition: 100 },
    rifle: { ammo: 3, jammed: false, condition: 100 },
  }, magSizeOf);
  check('sanitize: giữ súng có magSize, kẹp ammo/condition, jammed ép boolean',
    clean.pistol.ammo === 12 && clean.pistol.condition === 90 && clean.pistol.jammed === false
    && clean.shotgun.ammo === 6 && clean.shotgun.condition === 100 && clean.shotgun.jammed === false
    && clean.bow === undefined && clean.rifle === undefined, JSON.stringify(clean));
  check('sanitize: raw không phải object -> {}', JSON.stringify(m.sanitizeGunMags(null, magSizeOf)) === '{}'
    && JSON.stringify(m.sanitizeGunMags('x', magSizeOf)) === '{}', '');
  check('sanitize: ammo âm / thiếu field -> 0', m.sanitizeGunMags({ pistol: { ammo: -3 } }, magSizeOf).pistol.ammo === 0
    && m.sanitizeGunMags({ pistol: {} }, magSizeOf).pistol.condition === 0, '');
}

// --- 7. Save fragment 'reload' qua registry ---------------------------------
{
  let stored = { pistol: { ammo: 7, jammed: true, condition: 55 } };
  const host = {
    getGunMags: () => stored,
    setGunMags: (v) => { stored = v; },
    magSizeOf: (id) => ({ pistol: 15, shotgun: 6 })[id],
  };
  m.registerReloadSave();
  check('save: fragment reload đăng ký (id + key gunMags)',
    m.saveFragmentIds().includes('reload') && m.saveFragmentKeys().includes('gunMags'), `${m.saveFragmentIds()} / ${m.saveFragmentKeys()}`);
  const ctx = { zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 1, nowAbsMin: 1000, reload: host };
  const payload = m.assembleSave(ctx);
  check('save: assemble ghi đúng gunMags', JSON.stringify(payload.gunMags) === JSON.stringify(stored), JSON.stringify(payload.gunMags));
  m.restoreSave({ gunMags: { pistol: { ammo: 99, jammed: false, condition: -5 }, shotgun: { ammo: 2, jammed: false, condition: 80 } } }, ctx, 'main');
  check('save: restore sanitize (ammo kẹp 15, condition kẹp 0)',
    stored.pistol.ammo === 15 && stored.pistol.condition === 0 && stored.shotgun.ammo === 2, JSON.stringify(stored));
  m.restoreSave({}, ctx, 'main');
  check('save: restore thiếu gunMags -> {} (save cũ)', JSON.stringify(stored) === '{}', JSON.stringify(stored));
  let threw = false;
  try { m.registerReloadSave(); } catch { threw = true; }
  check('save: đăng ký lần 2 phải throw (trùng id)', threw, 'no throw');
}

// --- 8. Wiring: kỹ năng Nạp đạn thứ 9 ---------------------------------------
check('skills: SkillKey có reloading',
  survival.includes("'reloading'") && survival.includes("reloading: { key: 'reloading', name: 'Nạp đạn', level: 1, xp: 0 }"), '');
check('skills: SKILLBOOK_SKILL_NAMES + SKILL_ORDER có reloading',
  skillbooks.includes("reloading: 'Nạp đạn'") && skillbooks.includes("'fitness', 'reloading'"), '');
check('skills: main3d SKILL_DESCS có reloading',
  main3d.includes("reloading: 'Nạp đạn nhanh hơn: −5% thời gian nạp mỗi cấp.'"), '');
check('skills: main3d có 5 sách book_reloading_1..5',
  [1, 2, 3, 4, 5].every((t) => main3d.includes(`book_reloading_${t}: { id: 'book_reloading_${t}'`)), '');
check('skills: README 205 món / 17 kỹ năng',
  readme.includes('205 món') && readme.includes('17 kỹ năng') && readme.includes('85 sách kỹ năng'), '');

// --- 9. Wiring: catalog súng có băng đạn ------------------------------------
check('catalog: ItemDef có magSize/reloadTime/wearPerShot',
  main3d.includes('magSize?: number;') && main3d.includes('reloadTime?: number;') && main3d.includes('wearPerShot?: number;'), '');
check('catalog: lục 15 viên/2,0s/wear 0,4 (port items.ts 2D)',
  main3d.includes('magSize: 15, reloadTime: 2.0, wearPerShot: 0.4'), '');
check('catalog: săn 6 viên/2,8s/wear 0,6 (port items.ts 2D)',
  main3d.includes('magSize: 6, reloadTime: 2.8, wearPerShot: 0.6'), '');

// --- 10. Wiring: state + lifecycle băng đạn trong main3d --------------------
check('state: gunMags + reloadState khai báo',
  main3d.includes('let gunMags: Record<string, GunMagState> = {};') && main3d.includes('let reloadState: ReloadState | null = null;'), '');
check('state: onAcquire roll băng đạn súng mới vào túi',
  main3d.includes('gunMags[id] = freshGunMag(ITEMS[id].magSize!)'), '');
check('state: onLastRemoved xóa băng đạn + hủy nạp',
  main3d.includes('delete gunMags[id];') && main3d.includes('if (reloadState?.gunId === id) reloadState = null;'), '');
check('state: combatHost nối getEquippedMag/setEquippedMag/isReloading/rollJam',
  main3d.includes('getEquippedMag:') && main3d.includes('setEquippedMag:') && main3d.includes('isReloading: () => reloadState !== null') && main3d.includes('rollJam: (chance) => Math.random() < chance'), '');
check('state: registerReloadSave trong registerAllSaveFragments + reload trong buildSaveCtx',
  main3d.includes('registerReloadSave();') && main3d.includes('reload: reloadSaveHost,') && main3d.includes('magSizeOf: (id: string) => ITEMS[id]?.magSize'), '');
check('state: autotestHost có setGunMag/getGunMag',
  main3d.includes('setGunMag: (gunId: string, ammo: number, jammed: boolean, condition?: number): boolean => {') && main3d.includes('getGunMag: (gunId: string): GunMagState | null =>'), '');

// --- 11. Wiring: HUD + phím R + tick nạp ------------------------------------
// Đợt 17 — jamsignal: đạn/kẹt/nạp/độ bền tách sang dòng riêng #hud-ammo
// (dòng vũ khí chỉ còn tên); pin chi tiết ở check_jamsignal3d.mjs.
check('hud: dòng đạn riêng #hud-ammo có (X/Y · N viên) + KẸT đỏ + % nạp đạn',
  main3d.includes("hudAmmo.innerHTML = `🔫 ${mag.ammo}/${wDef!.magSize} · ${countItem(wDef!.ammoId!)} viên`")
  && main3d.includes("mag.jammed ? ' <span class=\"hud-jam\">🔧 KẸT</span>' : ''")
  && main3d.includes("pct !== null ? ` <span class=\"hud-reload\">🔄 Nạp đạn… ${pct}%</span>` : ''"), '');
check('key R: đi bộ cầm súng thì nạp đạn/gỡ kẹt, còn lại đổ xăng như cũ',
  main3d.includes('if (!drivingVehicle && equippedGunDef()) { tryReloadOrUnjam(); }'), '');
check('key R: tryReloadOrUnjam gỡ kẹt trước (+6 XP) rồi mới nạp',
  main3d.includes("addXp('reloading', UNJAM_XP)") && main3d.includes("reloadState = startReload(def.id, def.reloadTime ?? 2.0, deep.skills.reloading.level)"), '');
check('tick: animate tick nạp đạn, hủy khi đổi súng/lên xe, xong thì nạp đầy + XP',
  main3d.includes('tickReload(reloadState, dt)') && main3d.includes("addXp('reloading', RELOAD_XP)") && main3d.includes('ammoToLoad(mag.ammo, def.magSize, countItem(def.ammoId))'), '');
check('tooltip: itemTipContext truyền ammoInMag/magSize/jammed',
  main3d.includes('ammoInMag: d.magSize !== undefined ? gunMags[id]?.ammo : undefined'), '');
check('tooltip: itemtip3d render "Đạn trong băng: X/Y" + cảnh báo kẹt',
  itemtip.includes('Đạn trong băng: ${w.ammoInMag}/${w.magSize}') && itemtip.includes('Đang kẹt, bấm [R] để gỡ kẹt'), '');
check('hint: ONBOARD_HINTS.gun nhắc [R] nạp đạn',
  readFileSync('src/renderer3d/onboard3d.ts', 'utf8').includes('hết đạn/kẹt thì bấm [R]'), '');

// --- 12. Wiring: combat3d dùng băng đạn -------------------------------------
check('combat: import jamChancePerShot từ reload3d',
  combat3d.includes("import { jamChancePerShot } from './reload3d';"), '');
check('combat: súng có băng thì chặn khi đang nạp/kẹt/hết băng',
  combat3d.includes('if (h.isReloading()) return;') && combat3d.includes("if (mag.jammed) return h.toast('🔧 Súng bị kẹt! Bấm [R] để gỡ kẹt.');")
  && combat3d.includes("if (mag.ammo <= 0) return h.toast('Hết đạn trong băng — [R] nạp đạn');"), '');
check('combat: phát súng trừ đạn trong băng + trừ condition + roll kẹt',
  combat3d.includes('mag.ammo -= 1;') && combat3d.includes('mag.condition = Math.max(0, mag.condition - (w.wearPerShot ?? 0));')
  && /if \(h\.rollJam\(jamChancePerShot\(w\.wearPerShot \?\? 0, mag\.condition\)\)\) \{\s+mag\.jammed = true;\s+h\.toast\('🔧 Súng bị kẹt! Bấm \[R\] để gỡ kẹt\.'\);\s+h\.playJamClick\(\);/.test(combat3d)
  && combat3d.includes('h.setEquippedMag(mag);'), '');
check('combat: cung gỗ (không magSize) giữ hành vi trừ tên trực tiếp',
  combat3d.includes("const mag = w.magSize !== undefined ? h.getEquippedMag() : null;"), '');
check('combat: CombatHost có getEquippedMag/setEquippedMag/isReloading/rollJam',
  combat3d.includes('getEquippedMag(): CombatGunMag | null;') && combat3d.includes('setEquippedMag(m: CombatGunMag): void;')
  && combat3d.includes('isReloading(): boolean;') && combat3d.includes('rollJam(chance: number): boolean;'), '');

// --- 13. Wiring: autotest + save + check_all --------------------------------
check('autotest: có test reload (NAMES + dispatch + method)',
  autoSrc.includes("'reload'") && autoSrc.includes('reload: () => this.autotestReload()') && autoSrc.includes('async autotestReload()'), '');
check('autotest: reload kiểm hết băng + [R] nạp + kẹt + HUD/tooltip',
  autoSrc.includes('Hết đạn trong băng') && autoSrc.includes("h.setGunMag('pistol', 10, true)") && autoSrc.includes('Đạn trong băng: 9/15'), '');
check('autotest: xpfb đặt băng đầy trước khi bắn 2 phát',
  autoSrc.includes("h.setGunMag('pistol', 15, false)"), '');
check('save: check_save3d đăng ký reload cuối EXPECTED_IDS/KEYS',
  checkSave.includes("registerReloadSave") && checkSave.includes("'appearance', 'onboard', 'panic', 'reload'") && checkSave.includes("'appearance', 'hintsShown', 'panic', 'gunMags'"), '');
check('wiring: check_all đăng ký check_reload3d.mjs',
  checkAll.includes('check_reload3d.mjs'), 'not registered');

console.log(fail === 0 ? `check_reload3d: ALL OK (${total} checks)` : `check_reload3d: ${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
