// Self-check idea-missing: chuoi quest tim nguoi mat tich M0-M3 + can bang.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_missing.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  MISSING_QUEST_DEFS, MISSING_CHANCE, MISSING_COOLDOWN_NIGHTS,
  MISSING_MIN_FOLK_ALIVE, MISSING_DIST_MIN, MISSING_DIST_MAX,
  MISSING_CLUE_RADIUS, MISSING_CLUE_USE_RADIUS, MISSING_FOLLOW_RADIUS,
  MISSING_DEATH_RADIUS, missingAmbushCount, MISSING_REWARD_CASH,
  MISSING_REWARD_HON, MISSING_REWARD_XP, MISSING_REWARD_DEEDS,
  MISSING_REWARD_FOLK_XP, missingQuestReady,
} from '../src/requests.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const game = read('src/game.ts');
const requests = read('src/requests.ts');

// Chuoi: 4 buoc M0-M3, dung thu tu, dung loai/dem mo.
assert.equal(MISSING_QUEST_DEFS.length, 4, 'chuoi mat tich co 4 buoc');
assert.deepEqual(MISSING_QUEST_DEFS.map((d) => d.id), ['M0', 'M1', 'M2', 'M3'], 'thu tu M0-M3');
assert.equal(MISSING_QUEST_DEFS[0].kind, 'USE', 'M0 tin bao xong khi toi dau vet (USE)');
assert.equal(MISSING_QUEST_DEFS[1].kind, 'USE', 'M1 xem dau vet bang E (USE)');
assert.equal(MISSING_QUEST_DEFS[2].kind, 'KILLS', 'M2 giai cuu bang giet quai vay (KILLS)');
assert.equal(MISSING_QUEST_DEFS[3].kind, 'USE', 'M3 dan ve lang (USE)');
assert.ok(MISSING_QUEST_DEFS.every((d) => d.minNight === 2), 'ca chuoi mo tu dem 2 (ngay 3, giua game)');
assert.ok(missingQuestReady(MISSING_QUEST_DEFS[0], 2), 'M0 giao duoc dem 2');
assert.ok(!missingQuestReady(MISSING_QUEST_DEFS[0], 1), 'M0 dem 1 chua giao');

// Tan suat + dieu kien: 35%/binh minh, >=3 dan song, cooldown 3 dem.
assert.equal(MISSING_CHANCE, 0.35, 'su kien 35% moi binh minh (nhu lostKid 40%)');
assert.equal(MISSING_COOLDOWN_NIGHTS, 3, 'cach su kien truoc it nhat 3 dem');
assert.equal(MISSING_MIN_FOLK_ALIVE, 3, 'can >=3 dan con song moi co su kien');
assert.ok(MISSING_DIST_MIN >= 600 && MISSING_DIST_MAX <= 1100, 'nguoi mat tich 600-1100 tu lang (xa lang, phai di tim)');

// Khoang cach tuong tac: M0 gan dau vet 150, E xem trong 60, theo ve trong 40, chet trong 30.
assert.equal(MISSING_CLUE_RADIUS, 150, 'M0 xong khi toi trong 150 cua dau vet');
assert.equal(MISSING_CLUE_USE_RADIUS, 60, 'E xem dau vet trong 60');
assert.equal(MISSING_FOLLOW_RADIUS, 40, 'nguoi mat tich theo ve khi trong 40 (nhu lostKid)');
assert.equal(MISSING_DEATH_RADIUS, 30, 'quai cham vao trong 30 thi mat (nhu lostKid)');

// Bay quai vay: 4 con co ban, +1 tu dem 5, +1 tu dem 10 (toi da 6).
assert.equal(missingAmbushCount(2), 4, 'dem 2 bay vay 4 con');
assert.equal(missingAmbushCount(4), 4, 'dem 4 bay vay 4 con');
assert.equal(missingAmbushCount(5), 5, 'dem 5 bay vay 5 con');
assert.equal(missingAmbushCount(9), 5, 'dem 9 bay vay 5 con');
assert.equal(missingAmbushCount(10), 6, 'dem 10 bay vay 6 con');
assert.equal(missingAmbushCount(20), 6, 'dem 20 bay vay toi da 6 con');
assert.equal(MISSING_QUEST_DEFS[2].goal, 4, 'goal M2 mac dinh 4 (set dong theo dem luc giao)');

// Thuong: $60 + 20 Hon + 25 EXP + 2 viec tot + dan +6 XP — ~nua dem
// thuong (40 Hon), khong pha nhip dem; dan cap 1 len cap 2 ngay (nguong 6).
assert.equal(MISSING_REWARD_CASH, 60, 'thuong $60 (gap doi tre lac $30 — chuoi dai hon)');
assert.equal(MISSING_REWARD_HON, 20, 'thuong 20 Hon (~nua dem thuong 40 Hon)');
assert.equal(MISSING_REWARD_XP, 25, 'thuong 25 EXP');
assert.equal(MISSING_REWARD_DEEDS, 2, 'thuong 2 viec tot (nhu tre lac)');
assert.equal(MISSING_REWARD_FOLK_XP, 6, 'dan duoc cuu +6 XP (len cap 2 neu cap 1)');
assert.ok(MISSING_REWARD_HON < 40, 'thuong Hon < 1 dem thuong — khong farm Hon vo han');

// Game noi chuoi: issue/complete/trigger/fail/update/E + prompt + hien thi.
assert.ok(game.includes('private issueMissingQuest()'), 'game co ham issueMissingQuest');
assert.ok(game.includes('private completeMissingQuest('), 'game co ham completeMissingQuest');
assert.ok(game.includes('private maybeStartMissing('), 'game co ham maybeStartMissing');
assert.ok(game.includes('private failMissingAtDawn()'), 'game co ham failMissingAtDawn');
assert.ok(game.includes('private updateMissing(dt: number)'), 'game co ham updateMissing');
assert.ok(game.includes('private tryMissingClue()'), 'game co ham tryMissingClue');
assert.ok(game.includes('private missingCluePrompt()'), 'game co ham missingCluePrompt');
assert.ok(game.includes('private spawnMissingAmbush()'), 'game co ham spawnMissingAmbush');
assert.ok(game.includes('private finishMissingRescue()'), 'game co ham finishMissingRescue');
assert.ok(game.includes('debugStartMissing()'), 'game co hook debugStartMissing (DEV-only)');
assert.ok(game.includes('this.updateMissing(dt);'), 'updateMissing goi moi khung (sau updateKids)');
assert.ok(game.includes('if (this.tryMissingClue()) return;'), 'E xem dau vet trong tryContextInteract');
assert.ok(game.includes('const promptMissingClue = this.missingCluePrompt();'), 'prompt xem dau vet trong chuoi prompt');
assert.ok(game.includes('this.maybeStartMissing();'), 'binh minh roll su kien mat tich moi');
assert.ok(game.includes('this.failMissingAtDawn();'), 'binh minh ket thuc su kien dang do');
assert.ok(game.includes('this.missing = null;'), 'reset su kien mat tich khi bat dau run moi');
assert.ok(game.includes("this.bumpRequest('USE', 1, undefined, undefined, undefined, 'M0')"), 'M0 dem rieng theo id');
assert.ok(game.includes("this.bumpRequest('USE', 1, undefined, undefined, undefined, 'M1')"), 'M1 dem rieng theo id');
assert.ok(game.includes("this.bumpRequest('KILLS', 1, undefined, undefined, undefined, 'M2')"), 'M2 chi dem quai vay');
assert.ok(game.includes("this.bumpRequest('USE', 1, undefined, undefined, undefined, 'M3')"), 'M3 dem rieng theo id');
assert.ok(game.includes('onlyMissing?: MissingQuestId'), 'bumpRequest co tham so onlyMissing');
assert.ok(game.includes("if (r.missingUnlockId) {\n        this.completeMissingQuest(r);"), 'bumpRequest dispatch sang completeMissingQuest');
assert.ok(game.includes("this.missing.ambush.includes(z)"), 'chi quai vay moi dem vao M2');
assert.ok(game.includes('if (m.ambush.includes(z)) continue;'), 'quai vay khong giet duoc nguoi mat tich (chi quai lac moi giet)');
assert.ok(game.includes('không về! Lần cuối thấy ở ${this.missing.place} — ra đó tìm dấu vết (chấm vàng trên bản đồ).`, 6500, true);'), 'tin bao mat tich mo chat 1 lan (openChat — chat thu gon + chu noi bi panel binh minh che)');
assert.ok(game.includes("this.addHon(MISSING_REWARD_HON, 'rescue')"), 'thuong Hon qua addHon source rescue');
assert.ok(game.includes("applyFolkXp(f, MISSING_REWARD_FOLK_XP)"), 'dan duoc cuu +XP qua applyFolkXp');

// Hien thi: minimap + mui ten mep man hinh + dau '?'/'!' tren dau.
assert.ok(game.includes("dot(this.missing.clueX, this.missing.clueY, '#ffd040'"), 'minimap cham vang dau vet');
assert.ok(game.includes("dot(this.missing.x, this.missing.y, '#ff5040'"), 'minimap cham do nguoi mat tich');
assert.ok(game.includes("drawMarker(this.missing.clueX, this.missing.clueY, '#ffd040')"), 'mui ten mep man hinh dau vet');
assert.ok(game.includes("drawMarker(this.missing.x, this.missing.y, '#ff5040')"), 'mui ten mep man hinh nguoi mat tich');
assert.ok(game.includes('private renderMissingMarkers('), 'game co ham renderMissingMarkers');
assert.ok(game.includes('this.renderMissingMarkers(o);'), 'renderMissingMarkers goi tu renderTextOverlay');

// requests.ts: truong missingUnlockId + defs.
assert.ok(requests.includes('missingUnlockId?: MissingQuestId;'), 'VillageRequest co truong missingUnlockId');
assert.ok(requests.includes('export const MISSING_QUEST_DEFS'), 'requests.ts co MISSING_QUEST_DEFS');
assert.ok(requests.includes('export function missingQuestReady'), 'requests.ts co missingQuestReady');

console.log('check_missing OK (chuoi M0-M3 + can bang + noi game)');
