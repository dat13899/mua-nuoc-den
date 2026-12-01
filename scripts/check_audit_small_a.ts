// Self-check: cum 7 — diem nho phan A (audit 1.5, 2.4, 2.11, 2.12, 2.13, 2.14).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_audit_small_a.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickStructureToSacrifice } from '../src/bigupdate';
import type { VillageStructure } from '../src/types';

const root = new URL('..', import.meta.url).pathname;
const game = fs.readFileSync(root + 'src/game.ts', 'utf8');

function struct(id: number, hp: number): VillageStructure {
  return { id, kind: 'TUONG_DA', x: 0, y: 0, hp, maxHp: 100, level: 1 };
}

// Audit 1.5: chi chon cong trinh con HP; het cong trinh thi null (roi 25% tien)
assert.equal(pickStructureToSacrifice([]), null, '1.5: khong co cong trinh nao -> null');
assert.equal(
  pickStructureToSacrifice([struct(1, 0), struct(2, -5)]),
  null,
  '1.5: toan cong trinh het HP -> null',
);
for (let i = 0; i < 50; i++) {
  const picked = pickStructureToSacrifice([struct(1, 0), struct(2, 50), struct(3, 0)]);
  assert.ok(picked && picked.id === 2 && picked.hp > 0, '1.5: chi chon cong trinh con HP');
}
assert.ok(
  game.includes('pickStructureToSacrifice(this.meta.data.village.structures)'),
  '1.5: reviveAtDawn phai goi pickStructureToSacrifice tren save lang',
);
assert.ok(
  game.includes('this.destroyPersistentStructure(victim.id)'),
  '1.5: vet seo thu 2 phai pha cong trinh da chon',
);
assert.ok(
  game.includes('Lần ngã tới mà còn được kéo về, làng sẽ mất 1 công trình'),
  '1.5: phai bao truoc gia cua lan nga toi ngay sau vet seo 1',
);

console.log('check_audit_small_a: OK (1.5)');

// Audit 2.4: 3 su kien dem phai co hieu qua gameplay that (khong chi he so = 1)
assert.ok(
  game.includes('private stormStrikeT = 20;'),
  '2.4: phai co timer set giông 20s',
);
assert.ok(
  game.includes("this.nightOmens.event === 'GIONG'") && game.includes('this.lightningStrike({ x: z.x, y: z.y })'),
  '2.4: dem GIONG cu 20s phai set danh 1 quai ngau nhien',
);
assert.ok(
  game.includes('private lightningStrike(target?: { x: number; y: number })'),
  '2.4: lightningStrike phai nhan dich ep buoc',
);
assert.ok(
  game.includes("crossed(0.74) && this.nightOmens.event === 'KHONG_TRANG' && !this.wisps.guide"),
  '2.4: dem KHONG_TRANG phai moc them ma troi dan duong thu 2 (+1 ruong/dem)',
);
assert.ok(
  game.includes("this.nightOmens.event === 'TRANG_RAM'") && game.includes("t.kind === 'HOA_DANG'") && game.includes('? -10 : -5'),
  '2.4: dem TRANG_RAM dung gan hoa dang phai hoi so -10 thay vi -5',
);

console.log('check_audit_small_a: OK (1.5, 2.4)');

// Audit 2.11: nhom roguelite doi ten hien thi thanh "An"; An May +15 diem %
import { ROGUE_CHARM_DEFS } from '../src/bigupdate';
import { readFileSync as readFileSync2 } from 'node:fs';
const rogueHtml = readFileSync2(root + 'index.html', 'utf8');
const spawner = fs.readFileSync(root + 'src/spawner.ts', 'utf8');
for (const [id, name] of [
  ['BUA_SAT', 'Ấn Sắt'],
  ['BUA_GIO', 'Ấn Gió'],
  ['BUA_DA', 'Ấn Đá'],
  ['BUA_LANG', 'Ấn Lặng'],
  ['BUA_MAY', 'Ấn May'],
  ['BUA_SANG', 'Ấn Sáng'],
] as const) {
  assert.equal(ROGUE_CHARM_DEFS[id].name, name, `2.11: ${id} phai hien thi la "${name}"`);
}
assert.ok(ROGUE_CHARM_DEFS.BUA_MAY.desc.includes('điểm phần trăm'), '2.11: Ấn May phai ghi +15 diem phan tram');
assert.equal(ROGUE_CHARM_DEFS.BUA_MAY.cost, 105, '2.11: gia Ấn May giu 105 Hon (buff thay vi giam gia)');
assert.ok(rogueHtml.includes('role="tab">ẤN</button>') && rogueHtml.includes('<h2 class="rogue-sec">ẤN '), '2.11: man mo khoa phai ghi tab/muc "ẤN"');
assert.ok(!rogueHtml.includes('BÙA</button>') && !rogueHtml.includes('>BÙA <span'), '2.11: man mo khoa khong con nhan "BÙA" cho nhom roguelite');
assert.ok(spawner.includes('roll > 0.23 * dropMult + dropBonus'), '2.11: rollDrop phai cong dropBonus tuyet doi');
assert.ok(game.includes('const mayBonus = isRogueCharmEquipped(this.meta.data.meta, \'BUA_MAY\') ? 0.15 : 0;'), '2.11: game phai truyen mayBonus 0.15');

console.log('check_audit_small_a: OK (1.5, 2.4, 2.11)');

// Audit 2.12: sua cong trinh da ton da — sink da lap lai
import { persistentRepairStone, PERSISTENT_BUILD_COSTS } from '../src/bigupdate';
assert.equal(persistentRepairStone('TUONG_DA'), 5, '2.12: sua tuong da ton 5 da (50% gia xay 10 da)');
assert.equal(persistentRepairStone('GIENG'), 5, '2.12: sua gieng ton 5 da (50% gia xay 10 da)');
assert.equal(persistentRepairStone('THAP'), 0, '2.12: sua thap khong ton da');
assert.equal(persistentRepairStone('NHA_DAN'), 0, '2.12: sua nha dan khong ton da');
assert.ok(PERSISTENT_BUILD_COSTS.TUONG_DA.stone === 10 && PERSISTENT_BUILD_COSTS.GIENG.stone === 10, '2.12: chi TUONG_DA/GIENG dung da');
assert.ok(game.includes('const stoneCost = barBuild ? persistentRepairStone(barBuild) : 0;'), '2.12: sua barricade phai tinh chi phi da');
assert.ok(game.includes('this.meta.data.village.stone -= stoneCost;'), '2.12: sua phai tru da kho lang');

console.log('check_audit_small_a: OK (1.5, 2.4, 2.11, 2.12)');

// Audit 2.13: Hon theo cap hiem dong bo +5%/cap voi mau/dmg quai
import { dangerHonMult, dangerHpMult, dangerDmgMult } from '../src/rogue_night';
assert.equal(dangerHonMult(0), 1, '2.13: cap hiem 0 khong doi');
assert.equal(dangerHonMult(2), 1.1, '2.13: cap hiem 2 Hon +10% (khong con +20%)');
assert.equal(dangerHonMult(4), dangerHpMult(4), '2.13: ti le Hon bang ti le mau quai o moi cap');
assert.equal(dangerHonMult(4), dangerDmgMult(4), '2.13: ti le Hon bang ti le sat thuong quai o moi cap');

console.log('check_audit_small_a: OK (1.5, 2.4, 2.11, 2.12, 2.13)');

// Audit 2.14 + H7 3.1: da do (sim_audit_214.ts, sim_hud_h7.ts) — 0.85 van thua
// +$332..+$2.326/run; H7 giam manh xuong 0.5 (moi +$177, gioi +$875/run).
assert.ok(game.includes('const NIGHT_CASH_MULT = 0.5;'), 'H7 3.1: he so giam tien roi dem phai la 0.5');
// V4-M6: thuong giet tach thanh 'const cashGain = Math.round(NIGHT_CASH_MULT *
// cashDropDecay(dem) * ...)' roi 'this.player.cash += cashGain' (de banner trum
// noi dung so tien thuc) — van nhan NIGHT_CASH_MULT + lam tron so nguyen nhu cu.
assert.ok(game.includes('Math.round(NIGHT_CASH_MULT * cashDropDecay(this.nightNumber) *'), '2.14: tien roi moi con quai ha phai nhan NIGHT_CASH_MULT (lam tron so nguyen — Fix verify3 cash: truoc day hien 74.6625)');
assert.ok(game.includes('this.player.cash += cashGain;'), '2.14: thuong giet phai cong cashGain da lam tron vao cash');

console.log('check_audit_small_a: OK (1.5, 2.4, 2.11, 2.12, 2.13, 2.14)');

// Audit 3.7: nuoc sau co lap lanh rieng + bong may + beo day hon
const deltaWorld = fs.readFileSync(root + 'src/delta_world.ts', 'utf8');
assert.ok(deltaWorld.includes('lap lanh rieng cho vung nuoc sau'), '3.7: phai co luot lap lanh rieng cho nuoc sau');
// P4: luoi 96x28 cu (gate cellDepth <= 0.13) gop vao bang GLINT — nuoc sau
// van rieng: tone WATER_RAMP[2] + loi sang chi o depth > 0.13.
assert.ok(deltaWorld.includes('GLINT_CYCLE_S'), '3.7 (P4): lap lanh phai theo bang GLINT');
assert.ok(deltaWorld.includes('depth > 0.13'), '3.7 (P4): GLINT phan biet nuoc sau/nong theo depth > 0.13');
assert.ok(deltaWorld.includes('Loi sang chi o nuoc sau'), '3.7 (P4): loi sang GLINT chi o nuoc sau');
assert.ok(deltaWorld.includes('bong may troi tren vung nuoc sau'), '3.7: phai co bong may troi');
assert.ok(deltaWorld.includes('this.hyacinths.length < 64'), '3.7: luc binh tang 46 -> 64 cum');
assert.ok(deltaWorld.includes('for (let i = 0; i < 26; i++)'), '3.7: beo tam tang 14 -> 26 cum');

// Audit 3.8: DA DUOC SUA BOI 3.5 — bong do khong con dung den thuan (#000);
// shadows.ts dung '#1a120a' (nau sam hue-shifted); 2 cho '#000000' con lai
// khong phai bong (vien toi hat + thanh den letterbox). Chi khoa hoi quy.
const shadows = fs.readFileSync(root + 'src/shadows.ts', 'utf8');
assert.ok(!shadows.includes('#000'), '3.8: shadows.ts khong duoc dung den thuan #000');
assert.ok(shadows.includes("fillStyle = '#1a120a'"), '3.8: bong do phai dung nau sam hue-shifted #1a120a');

// Audit 4.10: 4 khan moi khan 1 icon rieng; the phuoc/khan dung icon that,
// the khac (hoi dong/cho den) rong thi fallback ve tia set trong ui.ts.
const ui = fs.readFileSync(root + 'src/ui.ts', 'utf8');
const vowBlock = game.slice(game.indexOf('const VOWS'), game.indexOf('import { NightOmens'));
const vowIconNames = [...vowBlock.matchAll(/icon: TACTICAL_ICONS\.(\w+)/g)].map((m) => m[1]);
assert.equal(vowIconNames.length, 4, '4.10: phai co du 4 icon khan');
assert.equal(new Set(vowIconNames).size, 4, '4.10: 4 khan phai co 4 icon khac nhau');
assert.ok(game.includes('icon: d.icon'), '4.10: the phuoc phai dung icon cua phuoc');
assert.ok(game.includes('icon: VOWS[id].icon'), '4.10: the khan phai dung icon cua khan');
assert.ok(ui.includes('perk.icon || TACTICAL_ICONS.ult'), '4.10: dialog the phai dung perk.icon, rong thi fallback ve tia set');

console.log('check_audit_small_a: OK (1.5, 2.4, 2.11, 2.12, 2.13, 2.14, 3.7, 3.8-khoa, 4.10)');
