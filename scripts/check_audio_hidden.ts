// Self-check audit 8.2: an tab thi nhac/ambience dung + game tu tam dung.
// Khong the an tab that trong check -> kiem tra source + mo phong bang stub.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_audio_hidden.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);

const audio = read('src/audio.ts');
const game = read('src/game.ts');

// SoundManager co suspend/resume khi an/hien tab.
must(audio, /suspendForHidden\(\): void/, 'SoundManager thieu suspendForHidden');
must(audio, /resumeFromHidden\(\): void/, 'SoundManager thieu resumeFromHidden');
must(audio, /suspendForHidden[\s\S]*?this\.setMusicIntensity\('OFF'\)/, 'suspend phai tat nhac (OFF)');
must(audio, /suspendForHidden[\s\S]*?this\.ctx\.suspend\(\)/, 'suspend phai treo AudioContext');
must(audio, /resumeFromHidden[\s\S]*?this\.ctx\.resume\(\)/, 'resume phai mo lai AudioContext');
// Ambience tick khong phat tieng khi ctx khong chay.
must(audio, /tickAmbience[\s\S]*?this\.ctx\.state !== 'running'/, 'tickAmbience phai bo qua khi ctx khong running');
// Game lang nghe visibilitychange: an -> pause + suspend, hien -> resume.
must(game, /document\.addEventListener\('visibilitychange'/, 'game thieu listener visibilitychange');
must(game, /visibilitychange[\s\S]*?if \(document\.hidden\)/, 'listener phai kiem tra document.hidden');
must(game, /if \(this\.state === GameState\.PLAYING\) this\.openPauseMenu\(\);/, 'an tab phai tu tam dung khi dang choi');
must(game, /this\.sound\.suspendForHidden\(\);/, 'an tab phai goi suspendForHidden');
must(game, /this\.sound\.resumeFromHidden\(\);/, 'hien tab phai goi resumeFromHidden');
must(game, /if \(this\.state === GameState\.PLAYING\) this\.updateMusicState\(\);/, 'hien tab phai khoi dong lai nhac khi dang choi');
// Input van clear phim khi an tab (khong dinh phim).
must(read('src/input.ts'), /visibilitychange[\s\S]*?this\.clearAll\(\)/, 'input phai clear phim khi an tab');

console.log('audio_hidden OK');
