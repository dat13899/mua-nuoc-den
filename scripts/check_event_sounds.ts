// Self-check audit 8.3: am rieng cho bi thuong / quai chet / thang / thua / xay.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_event_sounds.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);
const count = (hay: string, re: RegExp) => (hay.match(re) ?? []).length;

const audio = read('src/audio.ts');
const game = read('src/game.ts');

// 4 am moi ton tai, co chan chong spam o hurt/die.
// M9: playWinSting da xoa cung duong thang extraction (song khong co man thang).
// Audit 5 C#11: playZombieDie nhan them type tuy chon (tieng chet theo loai).
for (const fn of ['playPlayerHurt', 'playLoseSting', 'playBuildPlace']) {
  must(audio, new RegExp(`${fn}\\(\\) \\{`), `SoundManager thieu ${fn}`);
}
must(audio, /playZombieDie\(type\?: ZombieType\) \{/, 'SoundManager thieu playZombieDie(type?)');
must(audio, /lastHurtAt/, 'playPlayerHurt phai co chan 0,25s');
must(audio, /lastDieAt/, 'playZombieDie phai co chan 0,12s');
// Thua khong dung am cu (duong thang extraction da xoa o M9 nen khong con playWinSting).
mustNot(game, /playWinSting/, 'M9: khong con duong thang nao goi playWinSting');
must(game, /this\.sound\.playLoseSting\(\);/, 'thua phai phat playLoseSting');
assert.ok(!/addShake\(16, 0\.55\);\s*\n\s*this\.sound\.playExplosion/.test(game), 'duong thua (chet) khong duoc dung playExplosion nua');
assert.ok(count(game, /this\.sound\.playExplosion\(\);/g) >= 1, 'no that (barrel/liu dan) van giu playExplosion');
must(game, /this\.sound\.playZombieDie\(z\.type\);/, 'onZombieKilled phai phat playZombieDie(z.type)');
// Bi thuong: quai can dung am hurt (khong dung am danh quai), axit/ran/ong co am hurt.
must(game, /takeDamage\(this\.zombieHitDamage[\s\S]{0,120}playPlayerHurt/, 'quai can trung phai phat playPlayerHurt');
must(game, /lastHitBy = 'axit phun';\s*\n\s*this\.sound\.playPlayerHurt/, 'axit phun trung phai phat playPlayerHurt');
must(game, /Rắn nước trong lục bình đớp chân/, 'ran can phai co am hurt');
must(game, /ong đốt cho mấy phát/, 'ong dot phai co am hurt');
assert.ok(count(game, /playPlayerHurt\(\)/g) >= 4, 'playPlayerHurt phai duoc goi o it nhat 4 diem (can/axit/ran/ong)');
// Xay dung dung am go, khong dung am dat min; dat min that van giu am cu.
assert.ok(count(game, /playBuildPlace\(\)/g) >= 2, 'tryBuild phai goi playBuildPlace (cau khi + dung chung)');
assert.ok(count(game, /playMinePlace\(\)/g) >= 1, 'dat min that van phai dung playMinePlace');

console.log('event_sounds OK');
