// Tín hiệu súng kẹt + dòng đạn riêng + tiến độ nạp đạn + độ bền súng
// trên HUD (đợt 17, việc 1/4 — jamsignal): toast kẹt hiện NGAY lúc kẹt
// xảy ra ở mức critical + tiếng "cạch-cạch" riêng; hậu tố KẸT tô đỏ
// riêng (.hud-jam); đạn/kẹt/nạp/độ bền tách sang dòng riêng #hud-ammo
// trong .tr-meta (màn ngắn hiện 3 dòng, không cắt); nạp đạn hiện %
// (1 − leftSec/totalSec); hủy nạp do đổi súng/lên xe thì toast 1 lần;
// độ bền súng hiện trong tooltip + hậu tố khi < 30. UI thuần — không
// đổi logic combat/reload (sát thương/XP/tỉ lệ kẹt giữ nguyên).
// Fail-on-old: FAILS on master ad0eef3b (no hud-ammo, no jam signal).
// Run: node scripts/check_jamsignal3d.mjs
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

const out = join(tmpdir(), 'check-jamsignal3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-jamsignal3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href + `?v=${Date.now()}`);

const logSrc = readFileSync('src/renderer3d/toastlog3d.ts', 'utf8');
const sfxSrc = readFileSync('src/renderer3d/sfx3d.ts', 'utf8');
const combat3d = readFileSync('src/renderer3d/combat3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const tipSrc = readFileSync('src/renderer3d/itemtip3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 1. Toast kẹt = critical, hiện ngay lúc kẹt ---------------------------
check('toast: pattern /súng bị kẹt/i trong CRITICAL_TOAST_PATTERNS',
  /\/súng bị kẹt\/i/.test(logSrc), '');
check('toast: classify kẹt = critical (runtime)',
  m.classifyToast('🔧 Súng bị kẹt! Bấm [R] để gỡ kẹt.') === 'critical', m.classifyToast('🔧 Súng bị kẹt! Bấm [R] để gỡ kẹt.'));
check('toast: pattern kẹt có trong list runtime',
  m.CRITICAL_TOAST_PATTERNS.some((p) => p.test('Súng bị kẹt')), '');
check('toast: "Đã gỡ kẹt súng!" vẫn normal (không khớp chung "kẹt")',
  m.classifyToast('🔧 Đã gỡ kẹt súng!') === 'normal', m.classifyToast('🔧 Đã gỡ kẹt súng!'));

// --- 2. Âm báo kẹt riêng ----------------------------------------------------
check('sfx: export playJamClick',
  sfxSrc.includes('export function playJamClick()'), '');
check('sfx: playJamClick 2 tiếng cạch kim loại (square 1800→1100Hz)',
  sfxSrc.includes('1800') && sfxSrc.includes('1100') && /playJamClick[\s\S]{0,600}square/.test(sfxSrc), '');
check('combat: CombatHost có playJamClick',
  combat3d.includes('playJamClick(): void;'), '');
check('combat: kẹt thì toast + tiếng NGAY lúc set jammed (không đợi lần bóp sau)',
  /if \(h\.rollJam\(jamChancePerShot\(w\.wearPerShot \?\? 0, mag\.condition\)\)\) \{\s+mag\.jammed = true;\s+h\.toast\('🔧 Súng bị kẹt! Bấm \[R\] để gỡ kẹt\.'\);\s+h\.playJamClick\(\);/.test(combat3d), '');
check('main: import playJamClick + nối vào combatHost',
  main3d.includes('playJamClick') && main3d.includes('playJamClick: () => { playJamClick(); }'), '');

// --- 3. Dòng đạn riêng #hud-ammo -------------------------------------------
check('html: #hud-ammo là div thứ 2 trong .tr-meta',
  indexHtml.includes('<div id="hud-ammo" style="display:none"></div>') && html3d.includes('<div id="hud-ammo" style="display:none"></div>'), '');
check('html: CSS .hud-jam đỏ riêng + .hud-reload xanh + .hud-worn vàng',
  indexHtml.includes('.hud-jam { color: #ff6b5e; font-weight: 700; }')
  && indexHtml.includes('.hud-reload { color: #7ec8ff; }')
  && indexHtml.includes('.hud-worn { color: #f7d117; }'), '');
check('html: màn ngắn hiện 3 dòng (nth-child(n+4) ẩn từ dòng 4)',
  indexHtml.includes('#hud-tr .tr-meta > div:nth-child(n+4)') && indexHtml.includes('3 dòng thay vì 2'), '');
check('main: hudAmmo const sau hudWeapon',
  main3d.includes("const hudAmmo = document.getElementById('hud-ammo')!;"), '');
check('main: dòng vũ khí chỉ tên (+ lén lút sau tên — đạn/kẹt đã sang dòng riêng nên không bị đẩy)',
  main3d.includes("hudWeapon.textContent = (wDef ? wDef.name : 'Tay không') + (sneaking ? ' · 🤫 Lén lút' : '');"), '');
check('main: dòng đạn riêng có KẸT đỏ (.hud-jam) + % nạp đạn + Độ bền',
  main3d.includes("hudAmmo.innerHTML = `🔫 ${mag.ammo}/${wDef!.magSize} · ${countItem(wDef!.ammoId!)} viên`")
  && main3d.includes("mag.jammed ? ' <span class=\"hud-jam\">🔧 KẸT</span>' : ''")
  && main3d.includes("pct !== null ? ` <span class=\"hud-reload\">🔄 Nạp đạn… ${pct}%</span>` : ''")
  && main3d.includes("mag.condition < 30 ? ` <span class=\"hud-worn\">⚠️ Độ bền ${Math.round(mag.condition)}%</span>` : ''"), '');
check('main: % nạp đạn tính từ 1 − leftSec/totalSec, kẹp 0–100',
  main3d.includes('Math.max(0, Math.min(100, Math.round((1 - reloadState.leftSec / reloadState.totalSec) * 100)))'), '');
check('main: không vũ khí/cận chiến thì ẩn dòng đạn',
  main3d.includes("hudAmmo.style.display = 'none';"), '');
check('main: hủy nạp do đổi súng/lên xe thì toast 1 lần',
  main3d.includes("showToast('⏹️ Đã hủy nạp đạn.');"), '');

// --- 4. Độ bền súng trong tooltip -------------------------------------------
check('itemtip: ItemTipWeapon có condition',
  tipSrc.includes('condition?: number;'), '');
check('itemtip: render "Độ bền: X%" cả 2 nhánh (so sánh + đơn)',
  tipSrc.includes('Đang cầm — độ bền: ${Math.round(cw.condition)}%') && tipSrc.includes('Độ bền: ${Math.round(w.condition)}%'), '');
check('main: itemTipContext truyền condition cho cả món xem + món cầm',
  main3d.includes('condition: d.magSize !== undefined ? gunMags[id]?.condition : undefined')
  && main3d.includes('condition: eq.magSize !== undefined ? gunMags[state.equippedId]?.condition : undefined'), '');
{
  const base = { id: 'pistol', name: '🔫 Súng lục 9mm', kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', weight: 1.2, qty: 1, weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: 'Đạn 9mm', pellets: 1, ammoInBag: 30, ammoInMag: 12, magSize: 15, condition: 25 } };
  const worn = m.buildItemTipHtml(base);
  check('itemtip runtime: condition 25 -> "Độ bền: 25%"',
    worn.includes('Độ bền: 25%'), worn.slice(0, 300));
  const fresh = m.buildItemTipHtml({ ...base, weapon: { ...base.weapon, condition: undefined } });
  check('itemtip runtime: không có condition -> không bịa dòng độ bền',
    !fresh.includes('Độ bền: '), fresh.slice(0, 300));
  const cmp = m.buildItemTipHtml({ ...base, compare: { name: '🔫 Súng lục 9mm', weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: 'Đạn 9mm', pellets: 1, ammoInMag: 10, magSize: 15, condition: 80 } } });
  check('itemtip runtime: so sánh -> "Đang cầm — độ bền: 80%"',
    cmp.includes('Đang cầm — độ bền: 80%'), cmp.slice(0, 400));
}

// --- 5. Autotest + wiring ---------------------------------------------------
check('autotest: có test jamsignal (NAMES + dispatch + method, test 99)',
  autoSrc.includes("'jamsignal'") && autoSrc.includes('jamsignal: () => this.autotestJamsignal()') && autoSrc.includes('async autotestJamsignal()'), '');
check('autotest: jamsignal kiểm toast critical + KẸT đỏ + % tăng + hủy nạp (đọc nhật ký toast, không đọc DOM sau await frames — tránh race 2,45s) + độ bền',
  autoSrc.includes("autotestLastToast") && autoSrc.includes("document.querySelector('.toast.toast-critical')")
  && autoSrc.includes("querySelector('.hud-jam')") && autoSrc.includes('Nạp đạn… (\\d+)%')
  && autoSrc.includes('toastLogEntries().some((e) => /hủy nạp/.test(e.msg))') && autoSrc.includes("Độ bền: 25%"), '');
check('autotest: trmeta cập nhật 5 dòng + dòng đạn riêng',
  autoSrc.includes("if (ls.length !== 5)") && autoSrc.includes("document.getElementById('hud-ammo')") && autoSrc.includes("'🔫 15/15 · 15 viên'"), '');
check('autotest: reload cập nhật dòng đạn riêng',
  autoSrc.includes("const ammo = (): string => document.getElementById('hud-ammo')?.textContent ?? '';"), '');
check('wiring: check_all đăng ký check_jamsignal3d.mjs',
  checkAll.includes('check_jamsignal3d.mjs'), 'not registered');
check('wiring: README ghi jamsignal là test thứ 99',
  readme.includes('jamsignal') && readme.includes('test thứ 99'), '');

console.log(fail === 0 ? `check_jamsignal3d: ALL OK (${total} checks)` : `check_jamsignal3d: ${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
