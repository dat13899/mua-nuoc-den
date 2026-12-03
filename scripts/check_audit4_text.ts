// Self-check sua loi chu audit 4 mang C: khoa cac chuoi da sua (khong hoi quy ve ban khong dau/
// tu cu). Chay: npx tsx scripts/check_audit4_text.ts (parent noi vao npm run check luc merge).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);

const srcFiles = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.ts'));
const srcAll = srcFiles.map((f) => read('src/' + f)).join('\n');
const game = read('src/game.ts');
const html = read('index.html');
const ach = read('src/achievements.ts');
const bigupdate = read('src/bigupdate.ts');
const folk = read('src/folk_roles.ts');
const village = read('src/village.ts');
const weapons = read('src/weapons.ts');
const requests = read('src/requests.ts');
const strings = read('src/strings.ts');
const operators = read('src/operators.ts');
const meta = read('src/meta.ts');
const ui = read('src/ui.ts');
const omens = read('src/night_omens.ts');
const character = read('src/character.ts');
const perks = read('src/perks.ts');

// Audit 5 D#8: quet "dot" tren toan src/ KE CA ui.ts — cat comment (// va /* */)
// truoc khi kiem, vi 1 comment giai thich can bang o game.ts van dung tu "dot".
const stripComments = (s: string): string =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
const srcNoComments = stripComments(srcAll);
const htmlNoComments = stripComments(html);

// #1 den long ma co dau (3 chuoi nguoi choi thay).
must(game, /Treo đèn lồng ma cần 1 dầu/, '#1 chu noi thieu dau phai co dau');
must(game, /Treo đèn lồng ma trước cửa · đêm nay Người Chìm né cửa này/, '#1 chu noi treo xong phai co dau');
must(game, /TREO ĐÈN LỒNG MA \(cần 1 dầu\)/, '#1 prompt E phai co dau');
mustNot(game, /Treo den long ma|TREO DEN LONG MA/, '#1 khong con chuoi den long ma khong dau');
// #11 FROZEN -> DONG BANG. (User 2026-12-03: xoa prop sci-fi — thung cryo +
// be cryo da xoa han nen text DONG BANG theo do cung mat; giu mustNot FROZEN.)
mustNot(game, /ĐÓNG BĂNG!/, '#11 khong con DONG BANG sau khi xoa thung/be cryo');
mustNot(srcAll, /FROZEN/, '#11 khong con FROZEN');
// #2 thanh tich chet Song Dai da xoa + save loc id la.
mustNot(ach, /UPLINK_HACKER|Bắt Được Sóng Đài/, '#2 khong con thanh tich UPLINK_HACKER');
must(meta, /ACHIEVEMENTS\.some\(\(a\) => a\.id === id\)/, '#2 save phai loc unlockedAchievements theo danh sach hien tai');
// #3 phim T con song: hang T mo ta dung viec, khong con "(chi dau truong)".
must(html, /<kbd>T<\/kbd> Dựng tháp súng/, '#3 hang T phai mo ta dung viec (dat thap sung)');
mustNot(html, /chỉ đấu trường/, '#3 khong con nhan dau truong');
// #4 "dot" -> "dem" o cac chuoi thuoc mang C.
// Audit 5 D#8: check cu bo qua ui.ts nen sot "Dot moi sau X giay" — nay khoa
// ca ui.ts: khong con "dot" ngoai comment o toan src/ + index.html.
must(ach, /Trụ vững qua đêm thứ 5\./, '#4 thanh tich WAVE_5 phai dung dem');
must(ach, /Trụ vững qua đêm thứ 10\./, '#4 thanh tich WAVE_10 phai dung dem');
must(game, /Đêm 1 ập tới/, '#4 announce phai dung dem');
must(game, /ĐÊM \$\{this\.spawner\.currentWave\} ẬP TỚI!/, '#4 banner dem phai dung dem');
must(html, /VÀO ĐÊM NGAY \[Enter\]/, '#4 nut nghi phai dung dem');
must(html, /ĐÊM ĐÃ QUA/, '#4 game over phai dung dem');
must(html, /trước khi đêm sau ập tới/, '#4 dialog ngon nghe phai dung dem');
mustNot(ach, /qua đợt thứ/, '#4 khong con "dot" trong thanh tich');
// #5 BONG TRANG khop co che that (Audit 5 F#7 — HOI QUY audit 4):
// bong trang untargetable + dmgTakenMult=0, vong dan bo qua MOI zombie
// untargetable nen dan bac cung khong cham duoc no; cach duy nhat la go mo lang du no ra khoi lang. Banner + diem TRANG_MAU phai noi dung co che nay
// va KHONG duoc hua "dan bac xuyen duoc".
must(game, /đạn không chạm được nó — gõ mõ làng dụ nó ra khỏi làng/, '#5/F#7 banner BONG TRANG phai noi dan khong cham duoc + go mo du');
must(omens, /đạn không chạm được nó — gõ mõ làng dụ nó ra khỏi làng/, '#5/F#7 diem TRANG_MAU phai noi dan khong cham duoc + go mo du');
mustNot(game, /đạn bạc mới xuyên được/, '#5/F#7 banner khong duoc hua dan bac xuyen duoc');
mustNot(omens, /đạn bạc mới xuyên được/, '#5/F#7 diem khong duoc hua dan bac xuyen duoc');
// #6 mo ta vai tro dan khong ro don vi code / so cap 1.
must(folk, /trong tầm xa/, '#6 canh gac khong duoc ghi don vi world');
must(folk, /càng lên cấp sửa càng nhanh/, '#6 tho khong duoc ghi so cap 1 co dinh');
mustNot(folk, /430 world|5 HP\/giây/, '#6 khong con don vi code/so cap 1');
// #7 Ong Nam/Ba Sau da doi ten.
mustNot(srcAll, /Ông Năm|Bà Sáu/, '#7 khong con ten Ong Nam/Ba Sau trong src/');
must(folk, /'Ông Ba'/, '#7 pool ten dan phai co Ong Ba thay Ong Nam');
must(village, /Lưỡi Câu Ông Ba/, '#7 bua phai doi ten thanh Luoi Cau Ong Ba');
// #9 gia vinh vien co don vi $.
must(game, /`\$\$\{this\.persistentBuildCash\(k\)\}`/, '#9 persistentCostText phai co $');
// #12 NƯỚC RÒNG.
must(html, /NƯỚC RÒNG/, '#12 do kho phai la NUOC RONG');
mustNot(html, /NƯỚC RONG/, '#12 khong con NUOC RONG');
// #13 hint nghi 18:00.
must(strings, /18:00 trời tối/, '#13 hint nghi phai ghi 18:00');
mustNot(strings, /18:30 trời tối/, '#13 khong con 18:30');
// #14 locSub mac dinh Vo Tan.
must(html, /Mùa Nước Đen · Vô Tận<\/div>/, '#14 locSub mac dinh phai la Vo Tan');
// #15/#16 mo ta sung.
must(weapons, /hai mươi mốt phát mỗi giây/, '#15 minigun phai ghi 21 phat');
mustNot(weapons, /hai mươi hai phát/, '#15 khong con 22 phat');
must(weapons, /Lựu đạn nổ trùm cả một khoảng rộng/, '#16 M79 khong duoc bat dau bang "Cau"');
mustNot(weapons, /Câu lựu đạn/, '#16 khong con "Cau luu dan"');
// #17/#18 mo ta cong trinh.
must(village, /giáng một đòn sấm sét/, '#17 tuong Ho Phap khong duoc lap tu "giang"');
mustNot(village, /giáng một đòn trời giáng/, '#17 khong con "gian mot don troi giang"');
must(village, /Tự bắn suốt đêm, chừng nào còn đứng/, '#18 thap sung phai ghi ro co che');
// #20 khai ha co 10%.
must(game, /Người Chìm kéo lên ít hơn 10%\. Chỉ làm được hôm nay thôi\./, '#20 banner khai ha phai co 10%');
// #21/#29 dau cham cuoi banner.
must(game, /chạy lẹ hơn\./, '#21 banner MAU NONG phai co dau cham');
must(game, /mưa sắp đổ xuống sông\./, '#29 banner mua giong phai co dau cham');
// #22 moc dem 15 doi ten tranh trung thanh tich WAVE_10.
must(bigupdate, /title: 'Người Canh Bến'/, '#22 moc dem 15 phai la Nguoi Canh Ben');
mustNot(bigupdate, /title: 'Người Giữ Bến'/, '#22 moc dem 15 khong duoc trung ten thanh tich');
// #24 "mon" -> "thu".
must(game, /1-8: 8 thứ đầu/, '#24 huong dan xay phai dung "thu"');
must(html, /Chọn thứ dựng/, '#24 howto phai dung "thu"');
mustNot(game, /8 món đầu/, '#24 khong con "8 mon dau"');
// #25 Ut Bong.
must(operators, /Núp được ở bất cứ chỗ tối nào/, '#25 passive Ut Bong phai gon');
mustNot(operators, /Núp được ở chỗ tối nào cũng được/, '#25 khong con cau thua chu');
// #26 phim O ghi ro chu O.
// Audit5-fix-ui (D#3): rut gon "(phím chữ O)" -> "(chữ O)" de het tran
// 42px khoi panel (giu nowrap theo audit 4.11) — van ghi ro day la chu
// cai O, khong phai so 0, nen y nghia C#26 giu nguyen.
must(html, /\(chữ O\)/, '#26 bang phim phai ghi ro phim chu O');
// #28 the do kho gon.
must(html, /thưởng \+35%/, '#28 the MUA LU phai gon thanh +35%');
must(html, /thưởng \+75%/, '#28 the NUOC DEN phai gon thanh +75%');

// Audit 5 D#8: chuoi "Dot moi" cuoi cung trong ui.ts phai la "Dem moi".
must(ui, /Đêm mới sau \$\{Math\.ceil\(spawner\.intermissionTimer\)\} giây/, 'D#8 ui.ts phai ghi "Dem moi sau X giay"');
mustNot(ui, /Đợt mới sau/, 'D#8 ui.ts khong con "Dot moi sau"');
mustNot(srcNoComments, /[Đđ]ợt|ĐỢT/, 'D#8 khong con "dot" ngoai comment trong src/');
mustNot(htmlNoComments, /[Đđ]ợt|ĐỢT/, 'D#8 khong con "dot" ngoai comment trong index.html');
// Audit 5 D#9: nhan chi so da la GIAP thi chu noi + mo ta thuoc tinh cung la GIAP.
must(game, /\+20 GIÁP/, 'D#9 chu noi ket lieu phai ghi +20 GIAP');
must(game, /\+35 GIÁP/, 'D#9 chu noi nhat giap phai ghi +35 GIAP');
must(character, /\+10 giáp tối đa/, 'D#9 mo ta Suc ben phai ghi "+10 giap toi da"');
mustNot(game, /ÁO TƠI/, 'D#9 game.ts khong con "AO TOI" (chu noi da doi thanh GIAP)');
for (const f of srcFiles) {
  if (f === 'perks.ts') continue;
  mustNot(read('src/' + f), /ÁO TƠI/, `D#9 "AO TOI" chi duoc con o perks.ts (ten perk vat pham), khong duoc o ${f}`);
}
must(perks, /tag: 'ÁO TƠI'/, 'D#9 ten perk "Va Ao Toi" + tag AO TOI la ten vat pham, giu nguyen');

console.log('check_audit4_text: OK (khoa 30 loi mang C + F#7/D#8/D#9 audit 5)');
