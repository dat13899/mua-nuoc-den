// Self-check audit 5.1: cac he big update phai duoc giai thich trong game.
// - updateTips: 4 meo moi (hon / blessing / persistent / gameover) voi dieu kien
//   kich hoat dung (lan dau co Hon / lan dau chap toi / lan dau xay cong trinh
//   vinh vien / sau lan choi dau tien ket thuc).
// - Dialog huong dan (index.html): 1 doan giai thich Hon, phuoc, giu tien 50%,
//   cong trinh giu lai (◆), vai tro dan (phim I).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_onboarding.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const game = read('src/game.ts');
const html = read('index.html');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);

// 4 meo moi trong updateTips.
must(game, /\['hon', this\.meta\.data\.meta\.hon > 0, 'Hồn để mở khóa'/, 'thieu meo Hon (lan dau co Hon)');
must(game, /\['blessing', night && this\.nightNumber >= 1, 'Phước đầu đêm'/, 'thieu meo phuoc (lan dau chap toi)');
must(game, /\['persistent', this\.meta\.data\.village\.structures\.length > 0, 'Công trình giữ lại \(◆\)'/, 'thieu meo cong trinh vinh vien');
must(game, /\['gameover', this\.meta\.data\.totalKillsAllTime > 0, 'Tiền giữ lại một nửa'/, 'thieu meo giu tien sau lan choi dau');
// Noi dung meo phai nhac dung luat: Hon giu 100%, phuoc 1 loi + 1 hai chi dem do,
// cong trinh ◆ giu vinh vien, tien giu mot nua.
must(game, /Hồn giữ 100% qua các lần chơi/, 'meo Hon phai ghi Hon giu 100%');
must(game, /1 lợi \+ 1 hại, chỉ có tác dụng đêm đó/, 'meo phuoc phai ghi 1 loi + 1 hai, chi dem do');
must(game, /giữ lại vĩnh viễn qua các lần chơi/, 'meo cong trinh phai ghi giu vinh vien');
must(game, /tiền mang theo giữ lại một nửa cho lần sau/, 'meo gameover phai ghi tien giu mot nua');

// Dialog huong dan: doan Hon & phuoc & giu lai.
const howto = html.split('id="howtoDialog"')[1].split('</dialog>')[0];
for (const phrase of ['Hồn', 'phước', 'giữ lại một nửa', '◆', 'phím I']) {
  assert.ok(howto.includes(phrase), `howto thieu "${phrase}"`);
}
assert.ok(howto.includes('qua đêm an toàn +20 Hồn'), 'howto phai ghi Hon san +20/ dem');
assert.ok(howto.includes('MỞ KHÓA'), 'howto phai ghi man MO KHOA');

console.log('onboarding OK');
