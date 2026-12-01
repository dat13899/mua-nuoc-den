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
const ui = read('src/ui.ts');
const css = read('src/style.css');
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

// Audit 5.2 (Fix text quest menu): muc tieu thuong truc duoi dai ngay/dem o map
// song thanh menu nhiem vu an mo rong (tom tat nhom CHINH + checklist ngay 1).
must(html, /id="questMenuPanel"/, 'index.html thieu menu nhiem vu song');
must(html, /id="questMainSummary"/, 'index.html thieu dong muc tieu song (tom tat nhom CHINH)');
must(html, /id="questMainList"/, 'index.html thieu danh sach nhiem vu chinh dau game');
must(css, /\.river-objective/, 'style.css thieu style panel muc tieu song');
must(css, /\.quest-item/, 'style.css thieu style muc nhiem vu (checklist cu)');
must(ui, /riverObjective\?: \{ text: string; checklist\?:/, 'syncHUD phai nhan riverObjective');
must(ui, /this\.questMenuPanel\.removeAttribute\('hidden'\)/, 'syncHUD phai hien menu nhiem vu song');
must(game, /private riverObjective\(\)/, 'game phai co ham tinh muc tieu song');
must(game, /Ngày 1: gom tre và dầu, dựng rào trước chập tối/, 'muc tieu ngay 1 phai dung noi dung goi y');
must(game, /Đêm \$\{n\}: giữ làng tới sáng/, 'muc tieu dem phai co dang giu lang toi sang');
must(game, /Gom 6 tre/, 'checklist phai co gom tre');
must(game, /Dựng 1 rào tre \[C\]/, 'checklist phai co dung rao tre');
must(game, /Giữ làng tới sáng/, 'checklist phai co giu lang toi sang');
must(game, /s\.kind === 'TUONG_GO' && s\.build === 'RAO'/, 'checklist rao phai dem cong trinh RAO con HP');
must(game, /if \(this\.nightNumber === 0 \|\| \(this\.nightNumber === 1 && isNight\)\)/, 'checklist chi hien ngay 1 + dem 1');
must(game, /this\.riverObjective\(\)/, 'syncHUD phai duoc noi riverObjective()');
must(game, /if \(!delta\) return null;/, 'arena (khong co delta) thi khong co muc tieu song');

console.log('onboarding OK');
