// Self-check y tuong 6 — Mo rong cho Muc: 3 nang cap Hon moi + lenh Shift+Y
// tan cong + Can Giu / Dao Boi / Truy Dau + HUD chip cho.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_dog.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  defaultRogueMeta,
  normalizeRogueMeta,
  ROGUE_DOG_IDS,
  ROGUE_DOG_DEFS,
  buyRogueDog,
  hasRogueDog,
} from '../src/bigupdate';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const game = read('src/game.ts');
const companion = read('src/companion.ts');
const input = read('src/input.ts');
const html = read('index.html');

// 1. 8 nang cap cho (5 cu + 3 moi), dung thu tu, dung gia.
assert.deepEqual(
  ROGUE_DOG_IDS,
  ['MUC_CAN_MANH', 'MUC_CHAY_NHANH', 'MUC_DANH_HOI', 'MUC_CANH_GIOI', 'MUC_GIU_NHA', 'MUC_CAN_GIU', 'MUC_DAO_BOI', 'MUC_TRUY_DAU'],
  '8 nang cap cho, 3 moi o cuoi',
);
assert.equal(ROGUE_DOG_DEFS.MUC_CAN_GIU.cost, 90, 'Can Giu 90 Hon');
assert.equal(ROGUE_DOG_DEFS.MUC_DAO_BOI.cost, 90, 'Dao Boi 90 Hon');
assert.equal(ROGUE_DOG_DEFS.MUC_TRUY_DAU.cost, 120, 'Truy Dau 120 Hon');
const total = ROGUE_DOG_IDS.reduce((s, id) => s + ROGUE_DOG_DEFS[id].cost, 0);
assert.equal(total, 720, 'tong cho Muc 720 Hon (420 cu + 300 moi)');
assert.equal(ROGUE_DOG_DEFS.MUC_CAN_GIU.name, 'Mực Cắn Giữ', 'ten Can Giu');
assert.equal(ROGUE_DOG_DEFS.MUC_DAO_BOI.name, 'Mực Đào Bới', 'ten Dao Boi');
assert.equal(ROGUE_DOG_DEFS.MUC_TRUY_DAU.name, 'Mực Truy Dấu', 'ten Truy Dau');

// 2. Mua bang Hon: du tien thi mua duoc, thieu thi khong, mua trung thi khong.
const meta = normalizeRogueMeta(defaultRogueMeta());
meta.hon = 90;
assert.equal(buyRogueDog(meta, 'MUC_CAN_GIU'), true, 'du 90 Hon mua duoc Can Giu');
assert.equal(meta.hon, 0, 'tru 90 Hon sau khi mua');
assert.equal(hasRogueDog(meta, 'MUC_CAN_GIU'), true, 'da so huu Can Giu');
assert.equal(buyRogueDog(meta, 'MUC_CAN_GIU'), false, 'mua trung thi khong');
meta.hon = 119;
assert.equal(buyRogueDog(meta, 'MUC_TRUY_DAU'), false, 'thieu 1 Hon khong mua duoc Truy Dau');
meta.hon = 120;
assert.equal(buyRogueDog(meta, 'MUC_TRUY_DAU'), true, 'du 120 Hon mua duoc Truy Dau');

// 3. Phim: Shift+Y tan cong, Y thuong van o lai/ve day (ca 26 phim chu
// deu co chuc nang nen khong them phim tran moi).
assert.ok(input.includes('dogAttackRequested'), 'input co co dogAttackRequested');
assert.ok(input.includes('consumeDogAttack'), 'input co consumeDogAttack');
assert.ok(input.includes("if (e.shiftKey) this.dogAttackRequested = true;"), 'Shift+Y dat co tan cong');
assert.ok(input.includes('else this.dogRequested = true;'), 'Y thuong van la co goi Muc');
assert.ok(game.includes('this.input.consumeDogAttack()'), 'game doc lenh tan cong');
assert.ok(game.includes('this.dog.commandAttack(best)'), 'game sai cho tan cong muc tieu gan nhat');
assert.ok(html.includes('<kbd>Shift</kbd> + <kbd>Y</kbd> Sai Mực tấn công'), 'bang phim tat ghi Shift+Y');

// 4. Dog co trang thai ATTACK + lenh tan cong + dao boi.
assert.ok(companion.includes("'ATTACK'"), 'Dog co trang thai ATTACK');
assert.ok(companion.includes('commandAttack(target: DogTarget)'), 'Dog co commandAttack');
assert.ok(companion.includes('speed = 380;'), 'cho lao tan cong nhanh 380');
assert.ok(companion.includes('digSkill = false'), 'Dog co co digSkill');
assert.ok(companion.includes('digsToday = 0'), 'Dog dem so lan dao trong ngay');
assert.ok(companion.includes('this.digsToday < 2'), 'dao toi da 2 lan/ngay');
assert.ok(companion.includes('giftWasDig'), 'Dog nho mon qua co phai do dao khong');
assert.ok(companion.includes("r('#ffd24a', 2, -52, 3, 9);"), 'dau ! vang khi tan cong');

// 5. Game noi 3 ky nang + HUD chip.
assert.ok(game.includes("hasRogueDog(this.meta.data.meta, 'MUC_CAN_GIU')"), 'game doc Can Giu');
assert.ok(game.includes('z.applyStun(2.5);'), 'Can Giu giu quai 2,5s');
assert.ok(game.includes('this.dogHoldCd = 8;'), 'Can Giu hoi 8s');
assert.ok(game.includes("hasRogueDog(this.meta.data.meta, 'MUC_DAO_BOI')") || game.includes('this.dog.digSkill = dogUp.includes'), 'game gan co Dao Boi o dau run');
assert.ok(game.includes('this.dog.digSkill = dogUp.includes(\'MUC_DAO_BOI\');'), 'dau run gan digSkill tu meta');
assert.ok(game.includes('giftWasDig'), 'game doc qua dao de cho do tot hon');
assert.ok(game.includes('spawnDirtBurst(this.dog.digFx'), 'game bung dat o cho dao');
assert.ok(game.includes('addCommonAmmo(10)'), 'dao duoc +10 dan');
assert.ok(game.includes("hasRogueDog(this.meta.data.meta, 'MUC_TRUY_DAU')"), 'game doc Truy Dau');
assert.ok(game.includes('mist.mistRevealedT = 3;'), 'Truy Dau hien hinh Bong Suong 3s');
assert.ok(game.includes("this.dog.barked = 'Gâu! Có bóng sương!';"), 'Truy Dau cho sua bao');
assert.ok(game.includes('private renderDogChip'), 'game co ham ve HUD chip cho');
assert.ok(game.includes('this.renderDogChip(o);'), 'renderVillageHud ve chip cho');
assert.ok(game.includes('this.dog.digsToday = 0;'), 'binh minh reset so lan dao');

console.log('dog OK');
