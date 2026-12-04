// Self-check y tuong 8 — Suong mu buoi sang: lich suong, do day suong,
// Bong Suong phuc kich, cho Truy Dau xa hon, cau nhanh hon, HUD 'SUONG MU'.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_fog.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FOG_CHANCE,
  FOG_END_T,
  FOG_FISH_BITE_MULT,
  FOG_MISTLING_MIN_NIGHT,
  FOG_REVEAL_RANGE,
  FOG_SIGHT_RANGE,
  FOG_THICK,
  fogAmount,
  fogMistlingCount,
  rollMorningFog,
} from '../src/morning_fog';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const game = read('src/game.ts');
const fishing = read('src/fishing.ts');
const atmosphere = read('src/atmosphere.ts');
const omens = read('src/night_omens.ts');
const gl = read('src/gl_compositor.ts');

// 1. Hang so lich suong.
assert.equal(FOG_CHANCE, 0.4, '40% ngay co suong (bang ti le lich bao)');
assert.equal(FOG_END_T, 0.14, 'suong tan luc t=0.14 (~8:30)');
assert.equal(FOG_THICK, 0.3, 'nguong suong day 0.3');
assert.equal(FOG_SIGHT_RANGE, 300, 'tam quai trong suong 300 (nhu dem SUONG)');
assert.equal(FOG_REVEAL_RANGE, 450, 'cho Truy Dau hien hinh 450 trong suong');
assert.equal(FOG_FISH_BITE_MULT, 0.7, 'cau buoi suong nhanh x0,7');
assert.equal(FOG_MISTLING_MIN_NIGHT, 2, 'Bong Suong phuc kich tu dem 2');

// 2. Roll suong: dem SUONG thi chac chan, khong thi 40%.
assert.equal(rollMorningFog(true, () => 0.99), true, 'dem SUONG thi sang chac chan suong');
assert.equal(rollMorningFog(false, () => 0.39), true, 'rand 0.39 < 0.4 thi co suong');
assert.equal(rollMorningFog(false, () => 0.4), false, 'rand 0.4 thi khong suong');
assert.equal(rollMorningFog(false, () => 0.99), false, 'rand 0.99 thi khong suong');

// 3. Do day suong: 1 luc binh minh, giam dan, 0 khi het cua so.
assert.equal(fogAmount(0, true), 1, 'binh minh suong day nhat');
assert.ok(fogAmount(0.07, true) > 0.4 && fogAmount(0.07, true) < 0.6, 'giua cua so suong ~0.5');
assert.ok(fogAmount(0.13, true) > 0 && fogAmount(0.13, true) < 0.05, 'sap tan suong gan 0');
assert.equal(fogAmount(0.14, true), 0, 't=0.14 suong tan het');
assert.equal(fogAmount(0.5, true), 0, 'chieu toi khong suong');
assert.equal(fogAmount(0, false), 0, 'ngay khong suong thi 0');
assert.equal(fogAmount(0.95, true), 0, 'cuoi dem (truoc binh minh) khong suong');

// 4. So Bong Suong phuc kich: 0 truoc dem 2, 2 con, +1 moi 5 dem, toi da 4.
assert.equal(fogMistlingCount(1), 0, 'dem 1 khong co Bong Suong');
assert.equal(fogMistlingCount(2), 2, 'dem 2 co 2 con');
assert.equal(fogMistlingCount(4), 2, 'dem 4 van 2 con');
assert.equal(fogMistlingCount(5), 3, 'dem 5 co 3 con');
assert.equal(fogMistlingCount(10), 4, 'dem 10 co 4 con');
assert.equal(fogMistlingCount(30), 4, 'dem 30 van toi da 4 con');

// 5. Game noi day: truong fogDay, roll luc binh minh, tick moi khung.
assert.ok(game.includes('private fogDay = -1;'), 'game co truong fogDay');
assert.ok(game.includes('private fogSpawned = false;'), 'game co co fogSpawned');
assert.ok(game.includes('private fogMistlings: Zombie[] = [];'), 'game theo doi Bong Suong suong');
assert.ok(game.includes('morningFogAmount()'), 'game co morningFogAmount()');
assert.ok(game.includes('this.rollMorningFogAtDawn();'), 'binh minh roll suong');
assert.ok(game.includes('this.updateMorningFog();'), 'tick suong moi khung');
assert.ok(game.includes('debugForceFog()'), 'co debugForceFog cho probe');
assert.ok(game.includes('fogMistlingCount(this.nightNumber)'), 'spawn theo fogMistlingCount');
assert.ok(game.includes('spawnZombieNear(x, y, ZombieType.MISTLING, 0.9)'), 'spawn Bong Suong qua spawner');
assert.ok(game.includes("Bóng sương tan theo nắng sớm"), 'suong tan thi Bong Suong tan theo');

// 6. Gameplay noi: sight 300, cho 450, cau x0,7.
assert.ok(game.includes('if (this.morningFogAmount() > FOG_THICK) return FOG_SIGHT_RANGE;'), 'sight 300 khi suong day');
assert.ok(game.includes('const revealRange = this.morningFogAmount() > FOG_THICK ? FOG_REVEAL_RANGE : 300;'), 'cho Truy Dau 450 trong suong');
assert.ok(game.includes('this.morningFogAmount() > FOG_THICK);'), 'cau truyen co suong vao startCast');
assert.ok(fishing.includes('foggy = false'), 'startCast co tham so foggy');
assert.ok(fishing.includes('(foggy ? 0.7 : 1)'), 'biteMul nhan x0,7 khi suong');
assert.ok(fishing.includes('FOG_FISH_BITE_MULT') || fishing.includes('0.7 : 1'), 'biteMul suong dung he so 0,7');

// 7. Hien thi: veil day, wash suong, HUD 'SUONG MU', the chuong, compositor.
assert.ok(game.includes('const fog = this.morningFogAmount();'), 'render doc do day suong');
assert.ok(game.includes('Math.max(t < 0.12 ? (1 - t / 0.12)'), 'dawnVeil giu cong thuc cu');
assert.ok(game.includes('fog * 1.2'), 'mist nen cong them suong som');
assert.ok(game.includes("hours < 8 ? (this.morningFogAmount() > FOG_THICK ? 'SƯƠNG MÙ' : 'SÁNG SỚM')"), 'dayPill SƯƠNG MÙ khi < 8h');
assert.ok(game.includes("const fogLabel = !night && this.morningFogAmount() > FOG_THICK ? ' · SƯƠNG MÙ' : '';"), 'clockLabel co SƯƠNG MÙ');
assert.ok(game.includes('${fogLabel}'), 'clockLabel noi fogLabel vao chuoi ngay');
assert.ok(game.includes('dawnCardLine(this.morningFairDay, this.nightNumber, this.fogDay === this.nightNumber)'), 'the chuong truyen co suong');
assert.ok(omens.includes('dawnCardLine(morningFairDay: number, nightNumber: number, foggy = false)'), 'dawnCardLine co tham so foggy');
assert.ok(omens.includes('Sáng nay sương mù dày đặc'), 'the chuong co cau suong');
assert.ok(atmosphere.includes('veil >= 0.9'), 'man suong day thi phu them wash + dai');
assert.ok(atmosphere.includes("rgb(206, 220, 228)"), 'wash dung dung RGB sprite suong (khong mau moi)');
assert.ok(gl.includes('fogBoost = 0;'), 'compositor co fogBoost');
assert.ok(gl.includes('this.fogBoost * 0.35'), 'mat do suong compositor cong fogBoost');
assert.ok(game.includes('this.glCompositor.fogBoost = this.morningFogAmount();'), 'game cap fogBoost moi khung');

// 8. Khong doi luat cu: diem SUONG dem, su kien nguoi lac duong giu nguyen.
assert.ok(game.includes("const foggy = this.nightOmens.event === 'SUONG' || Math.random() < 0.25;"), 'nguoi lac duong giu roll suong rieng');
assert.ok(game.includes("if (this.nightOmens.event === 'SUONG') m *= NIGHT_EVENT_EFFECTS.SUONG.visionMult;"), 'tam nhin dem SUONG giu nguyen');

console.log('check_fog: OK');
