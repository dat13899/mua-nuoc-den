// Self-check y tuong 9 — Mo rong meo Mun: 2 nang cap Hon moi + meo di theo
// ban ngay / ve kho canh dem + Tim Do + canh bao Bong Suong + HUD chip meo.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_cat.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  defaultRogueMeta,
  normalizeRogueMeta,
  ROGUE_CAT_IDS,
  ROGUE_CAT_DEFS,
  buyRogueCat,
  hasRogueCat,
} from '../src/bigupdate';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const game = read('src/game.ts');
const companion = read('src/companion.ts');
const ui = read('src/ui.ts');
const html = read('index.html');
const meta = read('src/meta.ts');
const plaza = read('src/plaza_figures.ts');

// 1. 2 nang cap meo, dung thu tu, dung gia, tong 150 Hon.
assert.deepEqual(
  ROGUE_CAT_IDS,
  ['MEO_TIM_DO', 'MEO_AN_UI'],
  '2 nang cap meo, Tim Do truoc, An Ui sau',
);
assert.equal(ROGUE_CAT_DEFS.MEO_TIM_DO.cost, 90, 'Tim Do 90 Hon');
assert.equal(ROGUE_CAT_DEFS.MEO_AN_UI.cost, 60, 'An Ui 60 Hon');
const total = ROGUE_CAT_IDS.reduce((s, id) => s + ROGUE_CAT_DEFS[id].cost, 0);
assert.equal(total, 150, 'tong meo Mun 150 Hon (nho hon cho 720 Hon)');
assert.equal(ROGUE_CAT_DEFS.MEO_TIM_DO.name, 'Mun Tìm Đồ', 'ten Tim Do');
assert.equal(ROGUE_CAT_DEFS.MEO_AN_UI.name, 'Mun An Ủi', 'ten An Ui');

// 2. Mua bang Hon: du tien thi mua duoc, thieu thi khong, mua trung thi khong.
const m = normalizeRogueMeta(defaultRogueMeta());
m.hon = 90;
assert.equal(buyRogueCat(m, 'MEO_TIM_DO'), true, 'du 90 Hon mua duoc Tim Do');
assert.equal(m.hon, 0, 'tru 90 Hon sau khi mua');
assert.equal(hasRogueCat(m, 'MEO_TIM_DO'), true, 'da so huu Tim Do');
assert.equal(buyRogueCat(m, 'MEO_TIM_DO'), false, 'mua trung thi khong');
m.hon = 59;
assert.equal(buyRogueCat(m, 'MEO_AN_UI'), false, 'thieu 1 Hon khong mua duoc An Ui');
m.hon = 60;
assert.equal(buyRogueCat(m, 'MEO_AN_UI'), true, 'du 60 Hon mua duoc An Ui');
// Save cu khong co cat -> normalize ve [] (khong throw, khong rot id la).
const old = normalizeRogueMeta({ hon: 10, dog: ['MUC_CAN_MANH'], cat: ['MEO_TIM_DO', 'LA', 'MEO_TIM_DO'] });
assert.deepEqual(old.cat, ['MEO_TIM_DO'], 'normalize loc id la + trung lap khoi cat');
assert.deepEqual(old.dog, ['MUC_CAN_MANH'], 'normalize khong dung dog khi them cat');

// 3. Cat co 3 trang thai + Tim Do + canh bao Bong Suong.
assert.ok(companion.includes("export type CatState = 'FOLLOW' | 'GUARD' | 'FIND'"), 'Cat co 3 trang thai FOLLOW/GUARD/FIND');
assert.ok(companion.includes('export class Cat'), 'companion co class Cat');
assert.ok(companion.includes('findSkill = false'), 'Cat co co findSkill');
assert.ok(companion.includes('findsToday = 0'), 'Cat dem so lan tim do trong ngay');
assert.ok(companion.includes('this.findsToday < 2'), 'tim do toi da 2 lan/ngay');
assert.ok(companion.includes('get waiting()'), 'Cat co getter waiting (ngoi cho o diem tim do)');
assert.ok(companion.includes('collectFind()'), 'Cat co collectFind (nhat qua xong quay ve)');
assert.ok(companion.includes('warned = false'), 'Cat co co warned (canh bao 1 khung nhu dog.barked)');
assert.ok(companion.includes('warnMarkT = 3'), 'Cat hien dau ! 3s sau khi canh bao');
assert.ok(companion.includes('findMistling'), 'Cat nhan callback tim Bong Suong (khong tu doc zombies)');
assert.ok(companion.includes('get face()'), 'Cat co face cho plaza figure ve dung huong');

// 4. Game noi meo: update + nhat qua + vuot An Ui + HUD chip + ve kho dem.
assert.ok(game.includes('private catMun: Cat | null'), 'game dung class Cat cho catMun');
assert.ok(game.includes('this.catMun = new Cat();'), 'spawn tao Cat moi');
assert.ok(game.includes("this.catMun.findSkill = hasRogueCat(this.meta.data.meta, 'MEO_TIM_DO')"), 'dau run gan findSkill tu meta');
assert.ok(game.includes('cm.update('), 'game goi catMun.update moi khung');
assert.ok(game.includes("hasRogueCat(this.meta.data.meta, 'MEO_AN_UI')"), 'game doc An Ui khi vuot');
assert.ok(game.includes('bớt 10 sợ + 5 máu'), 'An Ui vuot manh hon: -10 so + 5 mau');
assert.ok(game.includes('Mun tìm được cái bóp cũ'), 'nhat qua tim do +$');
assert.ok(game.includes('Mun tìm được hộp đạn cũ · +5 đạn'), 'nhat qua tim do +5 dan');
assert.ok(game.includes('Mun tìm được trái dừa'), 'nhat qua tim do +1 dua');
assert.ok(game.includes('Meo! Có bóng sương lẩn quanh!'), 'meo canh bao Bong Suong bang chu noi');
assert.ok(game.includes('private renderCatChip'), 'game co ham ve HUD chip meo');
assert.ok(game.includes('this.renderCatChip(o);'), 'renderVillageHud ve chip meo duoi chip cho');
assert.ok(game.includes('this.catMun.resetDay();'), 'binh minh reset so lan tim do');
assert.ok(plaza.includes('ref.face ?? 1'), 'plaza figure meo ve dung huong mat');
assert.ok(game.includes("state === 'GUARD'") || companion.includes("this.state = 'GUARD'"), 'meo ve kho canh dem (GUARD)');
// Y tuong 9 — E uu tien: meo het viec hom nay (da cho an + da vuot) thi
// KHONG nuot E nua — E roi xuong cho Muc (tryVillageInteract chay sau
// tryDeltaInteract). Truoc day meo ngoi yen o kho nen khong sao; gio meo
// di theo nguoi choi ca ngay, neu van nuot E thi cho khong bao gio duoc
// vuot nua. Prompt cung chi hien meo khi con viec.
assert.ok(!game.includes('Mèo Mun no rồi'), 'meo het viec khong nuot E (bo text no roi)');
assert.ok(!game.includes('Mèo Mun đang lim dim ngủ cạnh kho lúa'), 'meo het viec khong nuot E (bo text lim dim)');
assert.ok(game.includes('|| this.catPetDay !== this.nightNumber))'), 'prompt meo chi hien khi con viec (cho an hoac vuot)');

// 5. Shop: muc MEO MUN trong tab CHO MUC, co nut mua bang Hon.
assert.ok(html.includes('<h2 class="rogue-sec">MÈO MUN</h2>'), 'dialog mo khoa co muc MEO MUN');
assert.ok(html.includes('id="rogueCats"'), 'dialog co list rogueCats');
assert.ok(ui.includes('ROGUE_CAT_IDS'), 'ui render danh sach meo');
assert.ok(ui.includes('onBuyCat'), 'ui co callback mua meo');
assert.ok(ui.includes("meta.cat.includes(id)"), 'ui doc quyen so huu meo tu meta.cat');
assert.ok(meta.includes('droppedCats'), 'migrate save dem ca nang cap meo bi loai');

console.log('cat OK');
