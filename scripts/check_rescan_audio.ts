// Self-check rescan am thanh round 2 (R-C#1..R-C#6, base master 888e176).
// Kiem tra source + chuan hoa. Chay: npx tsx scripts/check_rescan_audio.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);
const count = (hay: string, re: RegExp) => (hay.match(re) ?? []).length;

const audio = read('src/audio.ts');
const game = read('src/game.ts');
const crops = read('src/crops.ts');
const critters = read('src/critters.ts');
const cx = read('sounds/blessing.cx.js');

// R-C#1: sting phuoc/nguyen rieng, goi 1 lan moi dem.
must(audio, /playBlessingSting\(cursed: boolean\) \{/, 'SoundManager thieu playBlessingSting');
must(audio, /\[523\.25, 659\.25, 783\.99, 1046\.5\]/, 'sting phuoc phai la arpeggio len C5-E5-G5-C6');
must(audio, /\[220, 174\.61, 146\.83, 110\]/, 'sting nguyen phai di xuong A3-F3-D3-A2');
must(game, /this\.particles\.spawnBlessingFx\(this\.player\.x, this\.player\.y, cursed\);\n\s*\/\/ R-C#1[^\n]*\n\s*this\.sound\.playBlessingSting\(cursed\);/, 'applyNightBlessing phai phat sting ngay sau spawnBlessingFx');
must(cx, /sfx\("blessing"/, 'thieu thiet ke chirp blessing');
must(cx, /sfx\("curse"/, 'thieu thiet ke chirp curse');

// R-C#2: ha gain tieng to + soft limiter cuoi chuoi (thay cho comment sai).
must(audio, /g\.gain\.linearRampToValueAtTime\(0\.22, t \+ 0\.08\)/, 'bossRoar gain phai 0,22 (cu 0,32)');
must(audio, /playMinigun\(\) \{[\s\S]{0,400}vol: 0\.5 \}/, 'playMinigun vol phai 0,5 (cu 0,6)');
must(audio, /createWaveShaper\(\)/, 'bus phai co WaveShaper soft limiter cuoi chuoi');
must(audio, /curve\[i\] = 0\.5 \* Math\.tanh\(2 \* x\)/, 'soft limiter phai la 0,5*tanh(2x) — tiem can -6,02 dBFS');
must(audio, /softClip\.oversample = 'none'/, "soft limiter oversample phai 'none' ('2x' gay overshoot vuot dinh)");
mustNot(audio, /khong tieng don nao vuot -6 dBFS/, 'comment sai ve limiter -6 phai duoc sua theo so do that');

// R-C#3: thu tu sung — shotgun nang nhat.
must(audio, /playPistol\(\) \{[\s\S]{0,400}vol: 0\.55 \}/, 'playPistol vol phai 0,55 (cu 0,8)');
must(audio, /playRifle\(\) \{[\s\S]{0,400}vol: 0\.55 \}/, 'playRifle vol phai 0,55 (cu 0,8)');
must(audio, /playShotgun\(\) \{[\s\S]{0,400}vol: 0\.45 \}/, 'playShotgun giu vol 0,45');

// R-C#4: 3 tieng cue len nguong >= -15 dBFS (do full-chain).
must(audio, /this\.burst\(t, 0\.25, 0\.7, 'lowpass', 700, 1, 300\)/, 'playTrapOil burst phai 0,7 + LP 700 (cu 0,16/420)');
must(audio, /this\.burst\(t, 0\.22, 0\.65, 'bandpass', 1400, 2\.2, 500\)/, 'playTrapRip phai 0,65 (cu 0,2)');
must(audio, /this\.burst\(t, 0\.16, 0\.18, 'bandpass', 1000/, 'playPaddle burst phai 0,18 (cu 0,06)');
must(audio, /this\.thump\(t, 130, 70, 0\.07, 0\.18\)/, 'playPaddle thump phai 0,18 (cu 0,06)');

// R-C#5: dan lam viec co tieng.
must(audio, /playFolkRepair\(\) \{/, 'SoundManager thieu playFolkRepair');
must(audio, /if \(t - this\.lastFolkWorkAt < 0\.8\) return;/, 'playFolkRepair phai chan 0,8s');
must(game, /if \(Math\.hypot\(px - this\.player\.x, py - this\.player\.y\) < 550\) this\.sound\.playFolkRepair\(\);/, 'tho sua phai go khi nguoi choi trong 550px');
must(game, /if \(rau > 0 \|\| cu > 0\) this\.sound\.playHarvest\(\);/, 'sang nong dan thu hoach phai sot soat 1 tieng');

// R-C#6: tieng gat/bat rieng + no doc rieng.
must(audio, /playHarvest\(\) \{/, 'SoundManager thieu playHarvest');

// A6-C#2: 2 tieng moi round 2 len nguong cue >= -15 dBFS (do full-chain,
// mean 3 lan chay: harvest ~-12,9 / folkRepair ~-13,2 — khoa bang gain goc
// o day; assert peak that chay o scripts/check_audit6_audio_peaks.cjs).
must(audio, /this\.burst\(t, 0\.12, 0\.5, 'bandpass', 1800 \+ Math\.random\(\) \* 600, 1\.5, 600\)/, 'playHarvest burst phai 0,5 (cu 0,3) de peak >= -15 dBFS');
must(audio, /this\.burst\(t, 0\.05, 0\.24, 'bandpass', 900, 2\)/, 'playFolkRepair burst phai 0,24 (cu 0,12) de peak >= -15 dBFS');
must(audio, /this\.thump\(t, 240, 120, 0\.08, 0\.22\)/, 'playFolkRepair thump phai 0,22 (cu 0,12) de peak >= -15 dBFS');
must(audio, /playExplosionToxic\(\) \{/, 'SoundManager thieu playExplosionToxic');
must(game, /if \(isToxic\) this\.sound\.playExplosionToxic\(\);\n\s*else this\.sound\.playExplosion\(\);/, 'triggerExplosion phai re nhanh no doc/thuong');
assert.strictEqual(count(critters, /ctx\.sound\.playHarvest\(\);/g), 5, 'critters phai co dung 5 cho bat dung playHarvest');
assert.strictEqual(count(critters, /ctx\.sound\.playPickup\(\);/g), 0, 'critters khong con cho nao keu tieng tien');
assert.strictEqual(count(crops, /ctx\.sound\.playHarvest\(\);/g), 7, 'crops phai co dung 7 cho lay ve dung playHarvest');
assert.strictEqual(count(crops, /ctx\.sound\.playEat\(\);/g), 5, 'crops phai co dung 5 cho an dung playEat');
assert.strictEqual(count(crops, /ctx\.sound\.playPickup\(\);/g), 5, 'crops chi giu 5 cho ban/gieo dung playPickup');

// Polish P1: SFX nau an + nhat trung rieng (khong dung chung
// playAchievement / playPickup nua). Peak do full-chain that, mean 3 lan:
// cookSizzle -10,30 / eggPickup -11,57 dBFS (playCoin -12,79;
// playAchievement -9,91; playHarvest -12,06) — khoa bang gain goc o day.
const cxP1 = read('sounds/polish_p1.cx.js');
must(cxP1, /sfx\("cook_sizzle"/, 'thieu thiet ke chirp cook_sizzle');
must(cxP1, /sfx\("egg_pickup"/, 'thieu thiet ke chirp egg_pickup');
must(audio, /playCookSizzle\(\) \{/, 'SoundManager thieu playCookSizzle');
must(audio, /playEggPickup\(\) \{/, 'SoundManager thieu playEggPickup');
must(audio, /this\.burst\(t, 0\.9, 0\.28, 'lowpass', 5000, 0\.7, 1500\)/, 'playCookSizzle lop xeo phai 0,28 + LP 5000->1500 de peak ~-10 dBFS');
must(audio, /this\.thump\(t, 340, 150, 0\.08, 0\.22\)/, 'playEggPickup tieng cop phai 340->150Hz 0,22 de peak ~-11,6 dBFS');
must(game, /this\.sound\.playCookSizzle\(\);\n\s*this\.particles\.spawnSmokePuff\(p\.x, p\.y - 30\);/, 'cook() phai xeo + khoi bep thay cho playAchievement');
mustNot(game, /private cook\(\)[\s\S]{0,600}this\.sound\.playAchievement\(\);/, 'cook() khong duoc dung playAchievement nua');
assert.strictEqual(count(game, /this\.sound\.playEggPickup\(\);/g), 4, 'game phai co dung 4 cho nhat trung dung playEggPickup (chuong ga / trung rua / COLLECT / trung hoang)');

console.log('rescan_audio OK');
