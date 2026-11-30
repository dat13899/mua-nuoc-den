// Self-check audit 8.1: chinh duoc am luong (slider 0-100) thay vi chi bat/tat.
// SoundManager can AudioContext nen chi kiem tra source + chuan hoa.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_volume.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);

const types = read('src/types.ts');
const meta = read('src/meta.ts');
const audio = read('src/audio.ts');
const game = read('src/game.ts');
const ui = read('src/ui.ts');
const html = read('index.html');

// GameSettings co volume 0..1.
must(types, /Am luong tong 0\.\.1[\s\S]*?volume: number;/, 'GameSettings thieu volume 0..1');
// Mac dinh 0.85 (= gain cu), normalize co clamp 0..1.
must(meta, /volume: 0\.85,/, 'DEFAULT_SETTINGS volume phai 0.85');
must(meta, /Math\.min\(1, Math\.max\(0, parsed\.settings\.volume\)\)/, 'normalize volume phai clamp 0..1');
// SoundManager: setter + bus dung this.volume, khong con gain co dinh 0.85.
must(audio, /setVolume\(v: number\): void/, 'SoundManager thieu setVolume');
must(audio, /this\.master\.gain\.value = this\.volume;/, 'setVolume phai ap vao master gain');
must(audio, /master\.gain\.value = this\.volume;/, 'bus() phai dung this.volume thay vi 0.85');
assert.ok(!audio.includes('master.gain.value = 0.85'), 'khong con gain co dinh 0.85');
// Game ap volume khi applySettings.
must(game, /this\.sound\.setVolume\(s\.volume\);/, 'applySettings phai goi setVolume');
// Settings dialog co slider range 0-100 + nhan %.
must(html, /id="setVolume"[^>]*type="range"|type="range" id="setVolume"/, 'settings thieu slider setVolume');
must(html, /id="setVolume" min="0" max="100"/, 'slider volume phai 0-100');
must(html, /id="setVolumeValue"/, 'settings thieu nhan % am luong');
must(ui, /vol\.value = String\(Math\.round\(\(settings\.volume/, 'dialog phai nap volume tu settings');
must(ui, /volume: vol \? parseInt\(vol\.value, 10\) \/ 100 : settings\.volume/, 'emit phai ghi volume vao settings');
must(ui, /vol\.oninput/, 'slider phai doi am luong ngay khi keo (oninput)');

console.log('volume OK');
