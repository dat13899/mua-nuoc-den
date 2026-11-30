// Self-check audit 1.3: cau ca cho CA vao bep + minigame giu can.
// fishing.ts keo theo enum o types.ts nen khong import truc tiep duoc
// (strip-only); check nay assert tren source + tinh lai cong thuc kim.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_fishing.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const fishing = read('src/fishing.ts');
const game = read('src/game.ts');

// Hang so minigame.
assert.ok(fishing.includes('export const REEL_GREEN: [number, number] = [0.3, 0.7];'), 'vung xanh 0,3..0,7');
assert.ok(fishing.includes('export const REEL_HITS_TO_LAND = 2;'), 'can 2 nhip dung de dinh ca');
assert.ok(fishing.includes('export const REEL_TIMEOUT = 5;'), 'qua 5s giu can thi ca song');
assert.ok(fishing.includes('return 0.5 + 0.45 * Math.sin(reelT * 3.5);'), 'kim dao 0,5 + 0,45*sin(reelT*3,5)');
// Tinh lai cong thuc kim: t=0 kim 0,5 (trong xanh); t=0,45 kim ~0,95 (ngoai xanh).
const tension = (t: number) => 0.5 + 0.45 * Math.sin(t * 3.5);
assert.ok(tension(0) >= 0.3 && tension(0) <= 0.7, 't=0 kim trong vung xanh');
assert.ok(tension(0.45) > 0.7, 't=0,45 kim ngoai vung xanh');
assert.ok(tension(1.35) < 0.3, 't=1,35 kim ngoai vung xanh');
// Minigame: bam E lan 1 vao reel, sai nhip thi song, du 2 nhip thi dinh.
assert.ok(fishing.includes('if (!f.reel) {'), 'bam E lan 1 chuyen sang giu can');
assert.ok(fishing.includes('if (!reelTensionInGreen(f.reelT)) {'), 'bam sai nhip thi ca song');
assert.ok(fishing.includes('if (f.reelHits < REEL_HITS_TO_LAND) {'), 'chua du nhip thi giu can tiep');
assert.ok(fishing.includes('if (f.reelT > REEL_TIMEOUT) {'), 'qua thoi gian giu can thi ca song');
assert.ok(fishing.includes('get reeling()'), 'co getter reeling cho prompt');
// Ca vao bep: ca ngay 1-2 CA, ca hiem dem 3 CA; khong con ban thang $15.
assert.ok(fishing.includes('const n = 1 + (Math.random() < 0.5 ? 1 : 0);'), 'ca ngay cho 1-2 con');
assert.ok(fishing.includes('ctx.addFish(n);'), 'ca ngay vao bep qua addFish');
assert.ok(!fishing.includes('Bán được $15'), 'ca ngay khong con ban thang $15');
assert.equal((fishing.match(/ctx\.addFish\(3\);/g) ?? []).length, 3, 'ca hiem dem (ben/$45/khong lo) deu cho 3 CA');
assert.ok(fishing.includes('addFish: (n: number) => void;'), 'FishingCtx co addFish');
assert.ok(fishing.includes('onCatch: () => void;'), 'FishingCtx co onCatch');
// Game noi: pantry.CA nhan ca, dinh ca tinh nho viec FISH, prompt giu can.
assert.ok(game.includes('addFish: (n) => {\n        this.pantry.CA += n;'), 'game noi addFish vao pantry.CA');
assert.ok(game.includes("onCatch: () => this.bumpRequest('FISH'),"), 'dinh ca tinh tien do nho viec FISH');
assert.ok(game.includes("this.fishing.reeling ? 'GIỮ CẦN! Bấm E khi kim vào vùng xanh'"), 'prompt hien huong dan giu can');

console.log('fishing OK');
