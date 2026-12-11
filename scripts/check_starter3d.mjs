// check_starter3d.mjs — túi khởi đầu 3D khớp 2D GĐ82 (loop11-starter)
//
// VẤN ĐỀ (kiểm mắt đợt 6): túi khởi đầu 3D chỉ có đồ hộp + nước +
// băng (1,3 kg), không thấy katana/súng lục như 2D GĐ82.
// GỐC RỄ: bản 3D viết lại rút gọn KHÔNG port bộ đồ chung của 2D —
// startNewCharacterRun chỉ cấp kit theo nghề (occ.start), nghề mặc
// định 'unemployed' là canned_food 1 + water_bottle 1 + bandage 1
// = 0,6 + 0,5 + 0,15 = 1,25 kg (đúng 1,3 kg mắt thấy). Không có
// comment nào nói 3D cố tình bắt đầu tay không — animals3d.ts còn
// mặc định "a starting character can hold" Katana/Rìu — nên đây là
// thiếu sót port, không phải thiết kế cố tình.
//
// FIX (khớp 2D GĐ82, MapScene.ts create): MỌI nhân vật mới đều có
// bộ đồ chung UNIVERSAL_START trên cùng kit nghề:
//   katana ×1, pistol ×1, ammo9 ×30, canned_food ×1,
//   water_bottle ×1, flashlight ×1.
// Ánh xạ đạn: 2D là "súng nạp sẵn 15 viên + 15 viên rời" (cơ chế
// băng đạn: pistol.ammo = 15). Đợt 15 thêm cơ chế băng đạn cho 3D
// (freshGunMag: súng vào túi roll 50% rỗng — đúng luật súng LOOT
// vanilla) nhưng súng khởi đầu bị roll bừa theo, thành drift: 50%
// nhân vật mới mở game ra súng rỗng. Đợt 34 chốt: súng khởi đầu LUÔN
// đầy băng 15/15 (fullGunMag ghi đè sau grantStarterKit — xem §4),
// súng loot giữ random. Túi vẫn 30 viên ammo9 rời như 3D đã chốt
// từ loop11 (tổng 45 phát, hơn 2D gốc 30 — giữ nguyên, việc này
// chỉ sửa phần drift là băng đạn, không nerf túi).
// Trọng lượng bộ chung (theo ITEMS 3D): katana 1,4 + pistol 1,2 +
// ammo9 30×0,03 = 0,9 + canned 0,6 + water 0,5 + flashlight 0,4
// = 5,0 kg. Kit nghề nặng nhất sau fix là thợ cơ khí 4,4 kg
// (plank ×2 + fuel ×1 + scrap ×1 — đã cắt bat thừa vì katana
// chung đã gánh cận chiến, và cắt plank/scrap cho vừa trần) nên
// tổng nặng nhất 9,4 kg < 10 kg (trần yếu nhất: Weak −2 kg).
// Nghề công an bỏ súng/đạn khỏi kit nghề (bộ chung đã cấp —
// trùng súng sẽ thành 2 khẩu trong túi), giữ bat ×1 như 2D
// (police kit 2D: bat 1) + bandage ×1.
// Fail-on-old: FAILS on master ec6cb87 (no UNIVERSAL_START,
// startNewCharacterRun only grants occ.start).
// Run: node scripts/check_starter3d.mjs
import { readFileSync } from 'node:fs';

let fail = 0;
let pass = 0;
const check = (name, cond, got = '') => {
  if (cond) { pass++; }
  else { fail++; console.log(`FAIL: ${name}${got === '' ? '' : ` — got: ${got}`}`); }
};

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const auto = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: các test newgame/trader/dog sống ở đây
const invSrc = readFileSync('src/renderer3d/inventory3d.ts', 'utf8'); // S10a: UNIVERSAL_START lives here

// --- 1) UNIVERSAL_START: đúng món/số lượng 2D GĐ82 -----------------------
const uniMatch = invSrc.match(/const UNIVERSAL_START[^=]*=\s*\[([\s\S]*?)\n\];/);
check('UNIVERSAL_START is defined in inventory3d.ts (S10a)', uniMatch !== null);
const uniItems = [];
if (uniMatch) {
  for (const m of uniMatch[1].matchAll(/\{\s*id:\s*'(\w+)',\s*qty:\s*(\d+)\s*\}/g)) {
    uniItems.push([m[1], Number(m[2])]);
  }
}
const uni = Object.fromEntries(uniItems);
check('universal kit has katana x1', uni.katana === 1, String(uni.katana));
check('universal kit has pistol x1', uni.pistol === 1, String(uni.pistol));
check('universal kit has ammo9 x30 loose in bag (mag full 15 is set separately, see §4)', uni.ammo9 === 30, String(uni.ammo9));
check('universal kit has canned_food x1', uni.canned_food === 1, String(uni.canned_food));
check('universal kit has water_bottle x1', uni.water_bottle === 1, String(uni.water_bottle));
check('universal kit has flashlight x1', uni.flashlight === 1, String(uni.flashlight));
check('universal kit has exactly 6 entries', uniItems.length === 6, String(uniItems.length));
check('katana is first in UNIVERSAL_START (addItem auto-equips the first weapon)',
  uniItems.length > 0 && uniItems[0][0] === 'katana', uniItems[0]?.[0] ?? '');

// --- 2) Đạn đúng loại: pistol 3D dùng ammo9 ------------------------------
const pistolEntry = main3d.match(/pistol:\s*\{[^}]*ammoId:\s*'(\w+)'/);
check("pistol ammoId is 'ammo9'", pistolEntry?.[1] === 'ammo9', pistolEntry?.[1] ?? '');
check('ammo9 exists in ITEMS', main3d.includes("ammo9: { id: 'ammo9'"));

// --- 3) Trọng lượng: mọi nghề + bộ chung đều vừa trần yếu nhất ---------
// Parse ITEMS weights from the literal (single-line entries).
const weights = {};
for (const m of main3d.matchAll(/^  (\w+): \{ id: '(\w+)'[^}]*weight: ([\d.]+)/gm)) {
  weights[m[2]] = Number(m[3]);
}
const uniWeight = uniItems.reduce((s, [id, q]) => s + (weights[id] ?? NaN) * q, 0);
check('universal kit weighs 5.0 kg (1.4 + 1.2 + 0.9 + 0.6 + 0.5 + 0.4)',
  Math.abs(uniWeight - 5.0) < 0.001, String(uniWeight));
// Parse each occupation start list from the OCCUPATIONS literal.
const occBlock = main3d.slice(main3d.indexOf('const OCCUPATIONS = ['), main3d.indexOf('\n];', main3d.indexOf('const OCCUPATIONS = [')));
const occStarts = {};
for (const m of occBlock.matchAll(/\{\s*id:\s*'(\w+)',\s*name:[^}]*?start:\s*\[([\s\S]*?)\]\s*\}/g)) {
  const items = [...m[2].matchAll(/\{\s*id:\s*'(\w+)',\s*qty:\s*(\d+)\s*\}/g)].map((x) => [x[1], Number(x[2])]);
  occStarts[m[1]] = items;
}
check('OCCUPATIONS has 10 entries with a start list', Object.keys(occStarts).length === 10, String(Object.keys(occStarts).length));
for (const [occId, items] of Object.entries(occStarts)) {
  const missing = items.filter(([id]) => weights[id] === undefined).map(([id]) => id);
  check(`occ '${occId}': every start item exists in ITEMS`, missing.length === 0, missing.join(','));
  const occW = items.reduce((s, [id, q]) => s + (weights[id] ?? 0) * q, 0);
  const total = uniWeight + occW;
  // Trần yếu nhất: base 12 kg − Weak 2 kg = 10 kg (recalcMaxWeight /
  // effMaxWeightKg; addItem chặn > cap + 0.01 nên vượt là mất đồ).
  check(`occ '${occId}': universal + occ kit = ${total.toFixed(1)} kg fits the 10 kg Weak-trait cap`,
    total <= 10.0 + 0.001, `${total.toFixed(2)} kg`);
}
// Không nghề nào cấp trùng súng/đạn của bộ chung (trùng là 2 khẩu).
for (const [occId, items] of Object.entries(occStarts)) {
  check(`occ '${occId}': start list has no pistol/ammo9 (universal kit covers them)`,
    !items.some(([id]) => id === 'pistol' || id === 'ammo9'));
}
// Police giữ bat như 2D (police kit 2D: bat 1), không còn súng riêng.
check("police start is bat x1 + bandage x1 (2D police kit, pistol now universal)",
  JSON.stringify(occStarts.police) === JSON.stringify([['bat', 1], ['bandage', 1]]),
  JSON.stringify(occStarts.police));
// Mechanic đã gọn lại cho vừa trần (không còn bat thừa / plank ×4).
check("mechanic start is plank x2 + fuel x1 + scrap x1 (fits the cap, bat dropped — universal katana covers melee)",
  JSON.stringify(occStarts.mechanic) === JSON.stringify([['plank', 2], ['fuel', 1], ['scrap', 1]]),
  JSON.stringify(occStarts.mechanic));

// --- 4) Wiring: startNewCharacterRun cấp bộ chung + kit nghề ------------
// S10a: bộ chung sống trong inventory3d.ts (grantStarterKit cấp
// UNIVERSAL_START trước kit nghề) — startNewCharacterRun chỉ gọi
// grantStarterKit(inv, occ.start).
const startFn = main3d.slice(main3d.indexOf('async function startNewCharacterRun()'));
const startBody = startFn.slice(0, startFn.indexOf('\n}\n'));
check('startNewCharacterRun grants the starter kit via grantStarterKit',
  startBody.includes('grantStarterKit(inv, occ.start)'));
check('grantStarterKit grants the universal kit BEFORE the occupation kit (katana equips first)',
  (() => {
    const g = invSrc.slice(invSrc.indexOf('export function grantStarterKit'));
    const uniLoop = g.indexOf('for (const s of UNIVERSAL_START)');
    const occLoop = g.indexOf('for (const s of occStart)');
    return uniLoop >= 0 && occLoop > uniLoop;
  })());
// Đợt 34 — súng lục khởi đầu LUÔN đầy băng 15/15: grantStarterKit add
// pistol qua onAcquire nên bị freshGunMag roll bừa (50% rỗng) như súng
// loot — startNewCharacterRun phải ghi đè bằng fullGunMag ngay sau
// khi cấp kit (súng loot nhặt sau vẫn roll random, đúng vanilla).
check('startNewCharacterRun: starter pistol mag is full 15/15 after grantStarterKit (not the loot roll)',
  startBody.includes("gunMags['pistol'] = fullGunMag(ITEMS['pistol'].magSize!)")
  && startBody.indexOf("gunMags['pistol'] = fullGunMag") > startBody.indexOf('grantStarterKit(inv, occ.start)'));

// --- 5) Màn tạo nhân vật nói rõ bộ chung ----------------------------------
for (const html of ['index.html', '3d.html']) {
  const src = readFileSync(html, 'utf8');
  check(`${html}: create screen lists the universal starter kit`,
    src.includes('Bộ đồ khởi đầu chung') && src.includes('Katana') && src.includes('30 viên'));
}

// --- 6) Autotest newgame: làm bẩn state phải chừa chỗ cho vật liệu -----
// Túi khởi đầu unemployed 6,25 kg + ván ×4 + xăng ×1 (5,8 kg) =
// 12,05 kg > trần 12 kg nên addItem chặn mất xăng rồi chế lửa trại
// thiếu xăng — test phải ăn/uống bớt trước khi lấy vật liệu.
{
  const ngBody = auto.slice(auto.indexOf('async autotestNewGame'), auto.indexOf('async autotestDoor'));
  const plankAt = ngBody.indexOf("addItem('plank', 4)");
  check('autotestNewGame frees bag room before adding campfire mats (6.25 kg starter + 5.8 kg mats > 12 kg cap)',
    plankAt > 0 && ngBody.slice(0, plankAt).includes("removeItem('canned_food', 1)")
    && ngBody.slice(0, plankAt).includes("removeItem('water_bottle', 1)"));
}
// Trader: 10 đồ hộp (+6,0 kg) cũng vượt trần khi cộng túi 6,25 kg.
{
  const trBody = auto.slice(auto.indexOf('async autotestTrader'), auto.indexOf('async autotestSupplyDrop'));
  const cansAt = trBody.indexOf("addItem('canned_food', 10)");
  check('autotestTrader frees bag room before adding 10 canned food (6.25 kg starter + 6.0 kg cans > 12 kg cap)',
    cansAt > 0 && trBody.slice(0, cansAt).includes("removeItem('water_bottle', 1)"));
}
// Dog: 20 Thịt tươi 1 lần (+10,0 kg) không bao giờ vừa túi 6,25 kg.
{
  const dgBody = auto.slice(auto.indexOf('async autotestDog'), auto.indexOf('async autotestStealth'));
  check('autotestDog takes raw meat in small batches, never 20 at once (6.25 kg starter + 10.0 kg meat > 12 kg cap)',
    !dgBody.includes("addItem('raw_meat', 20)") && !dgBody.includes("addItem('raw_meat', 10)")
    && dgBody.includes("addItem('raw_meat', 5)"));
}

console.log(fail === 0 ? `\ncheck_starter3d: ALL OK (${pass} checks)` : `\ncheck_starter3d: ${fail} FAILURES (${pass} passed)`);
process.exit(fail === 0 ? 0 : 1);
