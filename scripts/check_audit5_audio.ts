// Self-check Audit 5 pass C (am thanh): C#1-C#16, C#18-C#22 (C#17 thuoc pass 7).
// Kiem tra source + chuan hoa. Chay: npx tsx scripts/check_audit5_audio.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);
const count = (hay: string, re: RegExp) => (hay.match(re) ?? []).length;

const audio = read('src/audio.ts');
const game = read('src/game.ts');
const ui = read('src/ui.ts');
const html = read('index.html');
const types = read('src/types.ts');
const meta = read('src/meta.ts');
const vendors = read('src/vendors.ts');
const fishing = read('src/fishing.ts');

// C#1: no lien thanh co tieng rieng + nhanh trong dispatch.
must(audio, /playCrossbow\(\) \{/, 'SoundManager thieu playCrossbow');
must(game, /wType === WeaponType\.ROGUE_CROSSBOW\) \{\s*\n\s*\/\/ C#1/, 'dispatch ban thieu nhanh ROGUE_CROSSBOW');
must(game, /ROGUE_CROSSBOW\) \{\s*\n[\s\S]{0,200}this\.sound\.playCrossbow\(\)/, 'nhanh ROGUE_CROSSBOW phai goi playCrossbow');

// C#2: ha gain goc + limiter cuoi chuoi.
must(audio, /playShotgun\(\) \{[\s\S]{0,200}vol: 0\.45 \}/, 'playShotgun vol phai 0,45 (cu 1,0)');
must(audio, /this\.burst\(t, 0\.03, 0\.25, 'highpass', 2500/, 'playExplosion lop crack phai 0,25 (cu 0,7)');
must(audio, /this\.thump\(t, 90, 22, 0\.7, 0\.25\)/, 'playExplosion thump phai 0,25 (R-C#2: cu 0,3 — giam de stack dem <= -6 dBFS)');
must(audio, /this\.burst\(t, 0\.9, 0\.22, 'lowpass', 1400/, 'playExplosion lop body phai 0,22 (R-C#2: cu 0,25)');
must(audio, /gain\.gain\.exponentialRampToValueAtTime\(0\.35, t \+ 0\.04\)/, 'playThunder peak phai 0,35 (cu 0,55)');
must(audio, /limiter\.threshold\.value = -6/, 'bus phai co limiter -6 dBFS sau compressor');
must(audio, /limiter\.ratio\.value = 20/, 'limiter phai ratio 20');
mustNot(audio, /master\.gain\.value = 0\.85/, 'khong con gain co dinh 0.85');

// C#3: 4 tieng rieng + tach dung cho.
for (const fn of ['playCoin', 'playEat', 'playBuy', 'playQuestReward']) {
  assert.ok(audio.includes(fn + '() {'), 'SoundManager thieu ' + fn);
}
must(game, /this\.sound\.playEat\(\);/, 'an sung phai dung playEat');
// A6-C#1: siet assert C#3 — dem, khong chi kiem tra ton tai 1 playEat
// (1 cho dung che 20 cho sai o audit 6). Khong con diem eat() nao co
// playPickup ke ben (+-3 dong) ma khong co playEat ke ben.
{
  const gl = game.split('\n');
  let badEatPickup = 0;
  gl.forEach((line, i) => {
    if (!/this\.eat\(/.test(line) || /eat: \(n\) =>/.test(line)) return; // delegate wrapper, khong phai diem an
    const win = gl.slice(Math.max(0, i - 3), i + 4).join('\n');
    if (/playPickup\(\)/.test(win) && !/playEat\(\)/.test(win)) badEatPickup++;
  });
  assert.strictEqual(badEatPickup, 0, 'eat() kem playPickup ma khong kem playEat phai = 0 (A6-C#1)');
}
must(vendors, /ctx\.sound\.playBuy\(\);/, 'mua hang rong phai dung playBuy');
must(vendors, /ctx\.sound\.playQuestReward\(\);/, 'trung doc dac phai dung playQuestReward');
must(fishing, /ctx\.sound\.playQuestReward\(\);/, 'ca hiem khung lo phai dung playQuestReward');

// C#4: jingle len cap rieng + stinger moc lon.
must(audio, /playLevelUp\(\) \{/, 'SoundManager thieu playLevelUp');
must(audio, /playVictorySting\(\) \{/, 'SoundManager thieu playVictorySting');
must(game, /this\.sound\.playLevelUp\(\);/, 'gainXp phai dung playLevelUp');
assert.ok(count(game, /this\.sound\.playVictorySting\(\);/g) >= 2, '2 moc lon (dem 30 + ha Me) phai phat playVictorySting');

// C#5: click UI.
for (const fn of ['playUIClick', 'playUIConfirm', 'playUIError']) {
  assert.ok(audio.includes(fn + '() {'), 'SoundManager thieu ' + fn);
}
must(ui, /uiSfx\?: \{ click\(\): void; confirm\(\): void; error\(\): void \}/, 'UIController thieu hook uiSfx');
must(ui, /this\.uiSfx\?\.click\(\);/, 'openDialog/closeDialog phai goi uiSfx.click');
must(game, /this\.ui\.uiSfx = \{/, 'game phai gan uiSfx sau khi tao UI');
must(vendors, /ctx\.sound\.playUIError\(\);/, 'thieu tien mua hang phai phat playUIError');

// C#6: gam boss khong con o chap toi; van con khi boss that troi len.
must(game, /\/\/ C#6: chap toi khong gam boss nua[\s\S]{0,200}this\.sound\.playDrum\(\);/, 'chap toi phai thay gam boss bang trong tram');
must(game, /if \(newZombie\.type === ZombieType\.BOSS\) \{\s*\n\s*this\.sound\.playBossRoar\(\);/, 'boss that troi len van phai gam');

// C#7: startNewRun dung updateMusicState (khong set COMBAT cung).
must(game, /\/\/ C#7: ngay 1 phai la nhac CALM[\s\S]{0,120}this\.updateMusicState\(\);/, 'cuoi startNewRun phai goi updateMusicState');
assert.ok(!/this\.sound\.setMusicIntensity\('COMBAT'\);\s*\n\s*this\.ui\.showEventBanner\(`🚀/.test(game), 'startNewRun khong duoc set COMBAT cung nua');

// C#8: moc lon co stinger (da kiem o C#4) + chuong.
assert.ok(count(game, /this\.sound\.playBell\(\);/g) >= 2, 'moc lon phai kem playBell');

// C#9: loop lua trai + tieng bung khi nha ben lua.
must(audio, /updateCampfire\(dt: number, nearestDist: number\)/, 'SoundManager thieu updateCampfire');
must(audio, /playFireWhoosh\(\) \{/, 'SoundManager thieu playFireWhoosh');
must(game, /this\.sound\.updateCampfire\(dt, nearestFire\);/, 'game phai goi updateCampfire moi frame');
must(game, /this\.sound\.playFireWhoosh\(\);/, 'nha ben lua phai phat playFireWhoosh');

// C#10: quai troi len co tieng nuoc + quai loi nuoc gan.
must(game, /this\.sound\.playSplashBig\(0\.5\);/, 'quai troi len phai phat playSplashBig(0.5)');
must(game, /this\.sound\.playStep\(true, 0\.6\);/, 'quai loi nuoc gan phai phat playStep(true, 0.6)');

// C#11: ren/chet theo loai + whoosh Ke Nem.
must(audio, /playZombieGroan\(type\?: ZombieType\)/, 'playZombieGroan phai nhan type');
must(audio, /playZombieDie\(type\?: ZombieType\)/, 'playZombieDie phai nhan type');
must(game, /this\.sound\.playZombieGroan\(newZombie\.type\);/, 'spawn phai ren theo loai');
must(game, /this\.sound\.playZombieDie\(z\.type\);/, 'chet phai phat tieng chet theo loai');
must(audio, /playThrowWhoosh\(\) \{/, 'SoundManager thieu playThrowWhoosh');
must(game, /if \(action\.throwTargets\) this\.sound\.playThrowWhoosh\(\);/, 'Ke Nem phai whoosh truoc khi nem');

// C#12: crossfade + dim khi tam dung + nhac menu.
must(audio, /linearRampToValueAtTime\(0\.05, t \+ 0\.15\)/, 'doi intensity phai crossfade (dip 0,05 trong 0,15s)');
must(audio, /setPausedDuck\(ducked: boolean\)/, 'SoundManager thieu setPausedDuck');
must(game, /this\.sound\.setPausedDuck\(this\.state === GameState\.PAUSED\);/, 'updateMusicState phai dim nhac khi tam dung');
must(game, /this\.sound\.setMusicIntensity\('CALM'\);\s*\n\s*this\.ui\.openStartDialog/, 'menu chinh phai phat CALM thay vi OFF');

// C#13: can bang mix — pluck/pad ngay to len, quai chet to len.
must(audio, /this\.playSynthNote\(t, 146\.83, 2\.2, 0\.02, 'sine'/, 'pad ngay phai 0,02 (cu 0,012)');
must(audio, /this\.playGlide\(t, f, f \* \(Math\.random\(\) < 0\.5 \? 1\.06 : 0\.94\), 1\.1, 0\.06, 'sine', 'music'\)/, 'pluck ngay phai 0,06 (cu 0,03)');
must(audio, /this\.thump\(t, variant \? 150 : 120, 45, 0\.3, 0\.25, 'sawtooth'\)/, 'playZombieDie thump phai 0,25 (cu 0,16)');

// C#14: mau thap dap tim.
must(game, /this\.player\.health < this\.player\.maxHealth \* 0\.3/, 'mau <30% phai dap tim canh bao');

// C#15: 3 bay cam co tieng.
for (const fn of ['playTrapSalt', 'playTrapOil', 'playTrapRip']) {
  assert.ok(audio.includes(fn + '() {'), 'SoundManager thieu ' + fn);
}
must(game, /this\.sound\.playTrapSalt\(\);/, 'bay muoi phai xeo');
must(game, /this\.sound\.playTrapOil\(\);/, 'vung dau phai sen set');
must(game, /this\.sound\.playTrapRip\(\);/, 'bu nhin bi xe phai co tieng rach');

// C#16: cho Muc can.
must(audio, /playDogBite\(\) \{/, 'SoundManager thieu playDogBite');
must(game, /this\.sound\.playDogBite\(\);/, 'cho can phai phat playDogBite');

// C#18: nuoc rut khong dung sam.
must(audio, /playDrainSting\(\) \{/, 'SoundManager thieu playDrainSting');
must(game, /this\.sound\.playDrainSting\(\);/, 'nuoc rut phai dung playDrainSting');
mustNot(game, /this\.sound\.playThunder\(\);\s*\n\s*this\.ui\.showEventBanner\('🌊 Nước sông rút/, 'nuoc rut khong duoc dung playThunder nua');

// C#19: 2 bus + 2 slider.
must(audio, /private sfxBus: GainNode \| null = null;/, 'thieu sfxBus');
must(audio, /private musicVol: GainNode \| null = null;/, 'thieu musicVol');
must(audio, /setMusicVolume\(v: number\): void/, 'thieu setMusicVolume');
must(audio, /setSfxVolume\(v: number\): void/, 'thieu setSfxVolume');
must(types, /musicVolume: number;/, 'GameSettings thieu musicVolume');
must(types, /sfxVolume: number;/, 'GameSettings thieu sfxVolume');
must(meta, /musicVolume: 1,/, 'DEFAULT_SETTINGS thieu musicVolume 1');
must(meta, /sfxVolume: 1,/, 'DEFAULT_SETTINGS thieu sfxVolume 1');
must(meta, /parsed\.settings\?\.musicVolume/, 'normalize thieu musicVolume');
must(meta, /parsed\.settings\?\.sfxVolume/, 'normalize thieu sfxVolume');
must(game, /this\.sound\.setMusicVolume\(s\.musicVolume/, 'applySettings phai ap musicVolume');
must(game, /this\.sound\.setSfxVolume\(s\.sfxVolume/, 'applySettings phai ap sfxVolume');
must(html, /id="setMusicVolume"[^>]*type="range"|type="range" id="setMusicVolume"/, 'settings thieu slider setMusicVolume');
must(html, /id="setSfxVolume"[^>]*type="range"|type="range" id="setSfxVolume"/, 'settings thieu slider setSfxVolume');
must(ui, /musVol\.oninput/, 'slider nhac phai doi ngay khi keo (oninput)');
must(ui, /sfxVol\.oninput/, 'slider hieu ung phai doi ngay khi keo (oninput)');

// C#20: cheo ghe.
must(audio, /playPaddle\(\) \{/, 'SoundManager thieu playPaddle');
must(game, /this\.sound\.playPaddle\(\);/, 'di ghe phai co tieng mai cheo');

// C#21: bien the that cho tieng lap.
must(audio, /const variant = Math\.random\(\) < 0\.5 \? 1 : 0;/, 'gunshot phai co 2 bien the');
must(audio, /const variants: \[number, number\]\[\] = \[\[700, 0\.3\], \[900, 0\.26\], \[1100, 0\.32\]\];/, 'playZombieHit phai co 3 bien the');
must(audio, /\[900, 1200, 1500\]\[variant\]/, 'playStep uot phai co 3 bien the');

// C#22: theme dem rieng.
must(audio, /'NIGHT'/, 'MusicIntensity thieu NIGHT');
must(audio, /if \(this\.musicIntensity === 'NIGHT'\) \{/, 'tickMusic thieu nhanh NIGHT');
must(game, /this\.sound\.setMusicIntensity\(this\.dayCycle\.isNight \? 'NIGHT' : 'CALM'\);/, 'intermission dem phai dung theme NIGHT');

// C#17 (pass 7): tieng cu rieng, khong dung nham tieng ga gay.
must(audio, /playOwlHoot\(\) \{/, 'SoundManager thieu playOwlHoot');
must(audio, /playOwlHoot\(\) \{[\s\S]{0,600}0\.25/, 'playOwlHoot phai co 3 tieng cach nhau 0.25s');
must(game, /this\.sound\.playOwlHoot\(\);[\s\S]{0,200}Cú kêu ba tiếng/, 'cho cua sap be phai goi playOwlHoot');
must(game, /this\.sound\.playCrow\(\);[\s\S]{0,300}Gà gáy, trời sắp sáng rồi/, 'ga gay bao sang van phai dung playCrow');
mustNot(game, /this\.sound\.playCrow\(\);[\s\S]{0,200}Cú kêu ba tiếng/, 'cho cua sap be khong duoc goi playCrow nua');

console.log('audit5_audio OK');
