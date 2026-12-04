// Self-check idea-bridge: chuoi quest xay cau C0-C4 + loi ich cau xong.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_bridge.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BRIDGE_QUEST_DEFS, nextBridgeId, bridgeQuestReady } from '../src/requests.ts';
import { BRIDGE_DECK_COST, BRIDGE_FRAME_COST, BRIDGE_WOOD_GOAL } from '../src/bridge.ts';
import { normalizeVillageSave } from '../src/bigupdate.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const game = read('src/game.ts');
const requests = read('src/requests.ts');
const fishing = read('src/fishing.ts');
const market = read('src/market.ts');

// Chuoi: 5 buoc C0-C4, dung thu tu, dung loai/goal/dem mo.
assert.equal(BRIDGE_QUEST_DEFS.length, 5, 'chuoi cau co 5 buoc');
assert.deepEqual(BRIDGE_QUEST_DEFS.map((d) => d.id), ['C0', 'C1', 'C2', 'C3', 'C4'], 'thu tu C0-C4');
assert.equal(BRIDGE_QUEST_DEFS[0].kind, 'TALK', 'C0 nghe ke ben bep lua');
assert.equal(BRIDGE_QUEST_DEFS[0].minNight, 1, 'C0 mo dem 2 (khong chen U0/N0 ngay 1)');
assert.equal(BRIDGE_QUEST_DEFS[1].kind, 'GATHER', 'C1 gom go');
assert.equal(BRIDGE_QUEST_DEFS[1].goal, BRIDGE_WOOD_GOAL, 'C1 gom du 20 go');
assert.equal(BRIDGE_QUEST_DEFS[2].kind, 'ASSIGN', 'C2 nho tho sua');
assert.equal(BRIDGE_QUEST_DEFS[2].needs, 'tho', 'C2 doi mo vai tro Tho (U5)');
assert.equal(BRIDGE_QUEST_DEFS[3].kind, 'BUILD', 'C3 dung khung cau');
assert.equal(BRIDGE_QUEST_DEFS[4].kind, 'BUILD', 'C4 lop mat cau');
assert.ok(BRIDGE_QUEST_DEFS.every((d) => d.who === 'Ông Ba'), 'ca chuoi do Ong Ba nho');

// nextBridgeId / bridgeQuestReady.
assert.equal(nextBridgeId([]), 'C0', 'chua lam gi thi buoc tiep la C0');
assert.equal(nextBridgeId(['C0', 'C1']), 'C2', 'xong C1 thi toi C2');
assert.equal(nextBridgeId(['C0', 'C1', 'C2', 'C3', 'C4']), null, 'xong het thi null');
assert.equal(bridgeQuestReady(BRIDGE_QUEST_DEFS[2], 2, false), false, 'C2 chua mo Tho thi chua giao');
assert.equal(bridgeQuestReady(BRIDGE_QUEST_DEFS[2], 2, true), true, 'C2 mo Tho thi giao');
assert.equal(bridgeQuestReady(BRIDGE_QUEST_DEFS[2], 1, true), false, 'C2 dem 1 chua giao');
assert.equal(bridgeQuestReady(BRIDGE_QUEST_DEFS[0], 0, true), false, 'C0 dem 1 chua giao');

// Chi phi: khung $60+12 go, mat $40+8 go — tong $100+20 go (~1 ngay thu farm $141 + 3 bo go $30).
assert.deepEqual({ ...BRIDGE_FRAME_COST }, { cash: 60, wood: 12 }, 'khung cau $60+12 go');
assert.deepEqual({ ...BRIDGE_DECK_COST }, { cash: 40, wood: 8 }, 'mat cau $40+8 go');
assert.equal(BRIDGE_FRAME_COST.cash + BRIDGE_DECK_COST.cash, 100, 'tong tien xay $100');
assert.equal(BRIDGE_FRAME_COST.wood + BRIDGE_DECK_COST.wood, BRIDGE_WOOD_GOAL, 'tong go xay = go gom C1 (20)');

// Thuong nhan: chua cau thi 3 dem/lan, cau xong thi 2 dem/lan.
// market.ts keo boat_sprites -> sprite_kit nen khong import truc tiep
// duoc (strip-only, nhu check_fishing.ts) — assert tren source + tinh lai
// cong thuc bang ham mo phong.
assert.ok(market.includes('export const MERCHANT_NIGHT_EVERY = 3;'), 'mac dinh thuong nhan 3 dem/lan');
assert.ok(market.includes('export const MERCHANT_NIGHT_EVERY_BRIDGE = 2;'), 'cau xong thuong nhan 2 dem/lan');
assert.ok(market.includes('export function isMerchantNight(nightNumber: number, bridgeDone = false): boolean {'), 'isMerchantNight nhan co cau xong');
assert.ok(market.includes('if (bridgeDone) return nightNumber >= MERCHANT_NIGHT_EVERY_BRIDGE && nightNumber % MERCHANT_NIGHT_EVERY_BRIDGE === 0;'), 'cau xong thi 2 dem/lan');
assert.ok(market.includes('return nightNumber >= MERCHANT_NIGHT_EVERY && nightNumber % MERCHANT_NIGHT_EVERY === 0;'), 'chua cau thi 3 dem/lan');
const isMerchantNight = (n: number, bridgeDone = false): boolean => {
  if (bridgeDone) return n >= 2 && n % 2 === 0;
  return n >= 3 && n % 3 === 0;
};
assert.equal(isMerchantNight(3), true, 'dem 3 co thuong nhan');
assert.equal(isMerchantNight(4), false, 'dem 4 khong co thuong nhan khi chua cau');
assert.equal(isMerchantNight(6), true, 'dem 6 co thuong nhan');
assert.equal(isMerchantNight(2, true), true, 'cau xong dem 2 co thuong nhan');
assert.equal(isMerchantNight(4, true), true, 'cau xong dem 4 co thuong nhan');
assert.equal(isMerchantNight(5, true), false, 'cau xong dem 5 khong co thuong nhan');
assert.equal(isMerchantNight(1, true), false, 'dem 1 chua co thuong nhan du cau xong');

// Save: save cu khong co key cau -> stage mac dinh (khong grant); save co key thi loc id hop le.
const oldSave = normalizeVillageSave({ level: 2, wood: 30, structures: [], folk: [], stored: [], nextId: 1 });
assert.equal(oldSave.bridgeStage, undefined, 'save cu khong co bridgeStage');
assert.equal(oldSave.bridgeUnlocks, undefined, 'save cu khong co bridgeUnlocks');
const newSave = normalizeVillageSave({ level: 2, wood: 30, structures: [], folk: [], stored: [], nextId: 1, bridgeUnlocks: ['C0', 'C1', 'XX'], bridgeStage: 2 });
assert.deepEqual(newSave.bridgeUnlocks, ['C0', 'C1'], 'chi giu id cau hop le');
assert.equal(newSave.bridgeStage, 2, 'giai doan cau 2 duoc giu');
const badStage = normalizeVillageSave({ level: 1, wood: 0, structures: [], folk: [], stored: [], nextId: 1, bridgeStage: 9 });
assert.equal(badStage.bridgeStage, 2, 'stage vuot qua thi kep ve 2');

// Game noi chuoi: issue/complete/bump/refresh + E xay + prompt + render + loi ich.
assert.ok(game.includes('this.issueBridgeQuest();'), 'game giao quest cau');
assert.ok(game.includes('private issueBridgeQuest()'), 'game co ham issueBridgeQuest');
assert.ok(game.includes('private completeBridgeQuest('), 'game co ham completeBridgeQuest');
assert.ok(game.includes('private refreshBridgeWoodProgress()'), 'game co ham refresh C1 theo kho go');
assert.ok(game.includes("this.bumpRequest('TALK', 1, undefined, undefined, 'C0')"), 'bep lua bump rieng C0');
assert.ok(game.includes("this.bumpRequest('ASSIGN', 1, undefined, undefined, 'C2')"), 'giao Tho sua bump rieng C2');
assert.ok(game.includes("this.bumpRequest('BUILD', 1, undefined, undefined, cq.bridgeUnlockId)"), 'E xay cau bump BUILD theo buoc');
assert.ok(game.includes('drawBridgeOverlay(ctx, pier, dBridge.village'), 'game ve overlay cau tren boardwalk');
assert.ok(game.includes('isMerchantNight(this.nightNumber, this.bridgeDone())'), 'thuong nhan doc trang thai cau');
assert.ok(game.includes('isMerchantNight(this.nightNumber + 1, this.bridgeDone())'), 'bao truoc thuong nhan doc trang thai cau');
assert.ok(game.includes('this.bridgeDone(), this.morningFogAmount() > FOG_THICK);'), 'cau ca doc trang thai cau (tham so cuoi la suong)');
assert.ok(game.includes('DỰNG KHUNG CẦU'), 'co prompt E dung khung cau');
assert.ok(game.includes('LỢP MẶT CẦU'), 'co prompt E lop mat cau');
assert.ok(game.includes("r.bridgeUnlockId"), 'bumpRequest xu ly bridgeUnlockId');
assert.ok(requests.includes('bridgeUnlockId?: BridgeQuestId'), 'VillageRequest co bridgeUnlockId');

// Cau ca: cau xong thi can nhanh hon + de dinh do la hon o diem cau dem.
assert.ok(fishing.includes('bridgeDone'), 'fishing nhan co cau xong');
assert.ok(fishing.includes('bridgeDone && atPier ? 0.7 : 1'), 'cau o ben can nhanh x0.7 khi cau xong');
assert.ok(fishing.includes('this.bridgeSpot ? 0.25 : 0.15'), 'cau dem o ben dinh do la 15% -> 25% khi cau xong');

// Chuyen bep lua (U0/C0) uu tien hon vat hoang: meo Mun cach bep lua 40
// nuot E trong tryDeltaInteract (probe bridge) — tach tryCampfireStory
// goi som truoc tryDeltaInteract o tryContextInteract.
assert.ok(game.includes('private tryCampfireStory(): boolean'), 'game co ham tryCampfireStory tach rieng');
assert.ok(game.includes("if (this.tryCampfireStory()) return;"), 'tryContextInteract goi chuyen bep lua truoc tryDeltaInteract');
assert.ok(game.includes('if (this.tryCampfireStory()) return true;'), 'tryVillageInteract van goi chuyen bep lua');
assert.ok(game.indexOf('tryCampfireStory()) return;') < game.indexOf('tryDeltaInteract()) return;'), 'chuyen bep lua chay truoc tryDeltaInteract');

// Xay cau (C3/C4) uu tien hon POI NOTE gan dau cau + ghe giong neo gan ben:
// NOTE nuot E trong tryDeltaInteract + render case 15 ghi de prompt thanh
// "DOC"; ghe GA/VIT neo trong 190 cua dau cau nen tryBuyLivestock tra true
// truoc (probe bridge).
assert.ok(game.includes('private tryBridgeBuild(): boolean'), 'game co ham tryBridgeBuild tach rieng');
assert.ok(game.includes("if (this.tryBridgeBuild()) return;"), 'tryContextInteract goi xay cau som');
assert.ok(game.indexOf('tryBridgeBuild()) return;') < game.indexOf('tryBuyLivestock()) return;'), 'xay cau chay truoc mua gia suc');
assert.ok(game.indexOf('tryBridgeBuild()) return;') < game.indexOf('tryDeltaInteract()) return;'), 'xay cau chay truoc tryDeltaInteract');
assert.ok(game.includes('private bridgeBuildPrompt(): string | null'), 'game co ham bridgeBuildPrompt');
assert.ok(game.includes('const promptBridge = this.bridgeBuildPrompt();'), 'chuoi prompt tinh promptBridge som');
assert.ok(game.includes('} else if (promptBridge) {'), 'chuoi prompt co nhanh cau som');
assert.ok(game.indexOf('} else if (promptBridge) {') < game.indexOf('} else if (promptLivestock) {'), 'prompt cau thang prompt ghe giong');
assert.ok(game.includes('if (!this.bridgeBuildPrompt() && !this.pierFishPrompt()) {'), 'render POI khong ghi de prompt cau/ca ben');

// Cau ca o dau cau (loi ich cau xong) phai toi duoc bang E: ghe giong neo
// gan ben (trong 190) + POI GAUGE o dau cau (cach 40) nuot E trong game
// goc — tach tryPierFish goi som o dau cau (co xuong + co diem cau +
// khong phai luot do).
assert.ok(game.includes('private tryFishingCast(): boolean'), 'game co ham tryFishingCast tach rieng');
assert.ok(game.includes('private pierFishReady(): boolean'), 'game co ham pierFishReady');
assert.ok(game.includes('private pierFishPrompt(): string | null'), 'game co ham pierFishPrompt');
assert.ok(game.includes('private tryPierFish(): boolean'), 'game co ham tryPierFish tach rieng');
assert.ok(game.includes("if (this.tryPierFish()) return;"), 'tryContextInteract goi cau ben som');
assert.ok(game.indexOf('tryPierFish()) return;') < game.indexOf('tryBuyLivestock()) return;'), 'cau ben chay truoc mua gia suc');
assert.ok(game.indexOf('tryPierFish()) return;') < game.indexOf('tryDeltaInteract()) return;'), 'cau ben chay truoc tryDeltaInteract');
assert.ok(game.includes('if (this.tryFishingCast()) return true;'), 'tryVillageInteract dung tryFishingCast chung');
assert.ok(game.includes('const promptPierFish = this.pierFishPrompt();'), 'chuoi prompt tinh promptPierFish som');
assert.ok(game.includes('} else if (promptPierFish) {'), 'chuoi prompt co nhanh cau ben som');
assert.ok(game.indexOf('} else if (promptPierFish) {') < game.indexOf('} else if (promptLivestock) {'), 'prompt cau ben thang prompt ghe giong');

// Man test: 3 muc cau ben.
const testScreen = read('src/test_screen.ts');
assert.ok(testScreen.includes("item('obj_cau_gay'"), 'man test co cau gay');
assert.ok(testScreen.includes("item('obj_cau_khung'"), 'man test co cau khung');
assert.ok(testScreen.includes("item('obj_cau_xong'"), 'man test co cau xong');

console.log('bridge OK');
