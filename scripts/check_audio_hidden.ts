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

// Audit 8.4: nhac CALM ban ngay (co ambience) phai day hon + co lop pad.
{
  const calmStart = audio.indexOf("this.musicIntensity === 'CALM'");
  assert.ok(calmStart >= 0, '8.4: khong tim thay nhanh CALM co ambience');
  const calmBody = audio.slice(calmStart, calmStart + 900);
  assert.ok(calmBody.includes('step % 4 === 0'), '8.4: pluck CALM phai danh moi 4 buoc (cu la 8 buoc)');
  assert.ok(calmBody.includes('Math.random() < 0.8'), '8.4: pluck CALM phai xac suat 0.8 (cu la 0.6)');
  assert.ok(!calmBody.includes('step % 8 === 0'), '8.4: nhanh CALM khong duoc con step % 8 cu');
  // Audit 5 C#13: pad ngay 0.012 -> 0.02 (nhac ngay chim hon sung ~25 dB).
  assert.ok(calmBody.includes('playSynthNote(t, 146.83, 2.2, 0.02'), '8.4: CALM phai co lop pad tram D3 moi vong');
}

console.log('audio_hidden OK');
