// Self-check: nhat ky binh minh co cau bien the theo su kien dem + cau cam xuc
// Ba Ngoai khong lap trong 3 dem lien tiep (audit 11.3).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_diary.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  Diary,
  endingText,
  DIARY_BOSS_LINES,
  DIARY_FOLK_LINES,
  DIARY_CHAPTER_LINES,
  DIARY_EMOTION_LINES,
  type DawnPageSnapshot,
} from '../src/diary.ts';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const diarySrc = fs.readFileSync(root + 'src/diary.ts', 'utf8');

function snap(night = 1, over: Partial<DawnPageSnapshot> = {}): DawnPageSnapshot {
  return {
    nightNumber: night,
    festival: 'NONE',
    deeds: 0,
    peopleAlive: 5,
    totalHouses: 4,
    intactHouses: 4,
    someoneAlive: true,
    ...over,
  };
}
const noop = () => {};
const emotionOf = (page: string): string => {
  const hit = DIARY_EMOTION_LINES.find((e) => page.endsWith(e));
  assert.ok(hit, `trang khong ket bang cau cam xuc nao: ${page.slice(-60)}`);
  return hit as string;
};

// 1. Trang co ban (khong su kien) van giu cac dong cu + co cau cam xuc o cuoi.
{
  const d = new Diary();
  d.noteKill(); d.noteKill(); d.noteKill();
  d.writeDawnPage(snap(1), noop);
  const p = d.lastPage() as string;
  assert.ok(p.includes('Đêm 1, nó hạ 3 đứa Người Chìm.'), 'dong giet quai cu mat');
  assert.ok(p.includes('Sáng ra đếm lại: xóm còn 5 người'), 'dong tom tat cu mat');
  emotionOf(p);
}

// 2. Boss bi ha -> trang co 1 trong 3 cau boss (lap 10 trang, trang nao cung phai co).
{
  for (let i = 0; i < 10; i++) {
    const d = new Diary();
    d.noteBossKilled();
    d.writeDawnPage(snap(2), noop);
    const p = d.lastPage() as string;
    assert.ok(DIARY_BOSS_LINES.some((l) => p.includes(l)), `trang boss lan ${i} thieu cau boss: ${p}`);
  }
}

// 3. Lan dau qua chuong -> trang co cau chuong voi so chuong dung.
{
  for (let i = 0; i < 10; i++) {
    const d = new Diary();
    d.writeDawnPage(snap(3, { chapterCleared: 2 }), noop);
    const p = d.lastPage() as string;
    assert.ok(DIARY_CHAPTER_LINES.some((l) => p.includes(l.replace('{ch}', '2'))), `trang chuong lan ${i} thieu cau chuong 2: ${p}`);
  }
  // Khong phai lan dau (chapterCleared = 0) -> khong co cau chuong.
  const d = new Diary();
  d.writeDawnPage(snap(3, { chapterCleared: 0 }), noop);
  assert.ok(!DIARY_CHAPTER_LINES.some((l) => (d.lastPage() as string).includes(l.replace('{ch}', '2'))), 'chapterCleared=0 ma van co cau chuong');
}

// 4. Dan moi toi -> trang co 1 trong 3 cau dan moi voi so nguoi dung.
{
  for (let i = 0; i < 10; i++) {
    const d = new Diary();
    d.noteFolkJoined(2);
    d.writeDawnPage(snap(1), noop);
    const p = d.lastPage() as string;
    assert.ok(DIARY_FOLK_LINES.some((l) => p.includes(l.replace('{n}', '2'))), `trang dan moi lan ${i} thieu cau dan moi: ${p}`);
  }
}

// 5. Cau cam xuc khong lap trong 3 dem lien tiep (12 dem, cua so 3 trang lien tiep phai khac nhau).
{
  const d = new Diary();
  const emos: string[] = [];
  for (let n = 1; n <= 12; n++) {
    d.writeDawnPage(snap(n), noop);
    emos.push(emotionOf(d.lastPage() as string));
  }
  for (let i = 0; i + 2 < emos.length; i++) {
    assert.ok(emos[i] !== emos[i + 1] && emos[i] !== emos[i + 2] && emos[i + 1] !== emos[i + 2],
      `cam xuc lap trong 3 dem lien tiep o dem ${i + 1}: ${emos.slice(i, i + 3).join(' | ')}`);
  }
  assert.equal(d.recentEmotions.length, 3, 'recentEmotions phai giu dung 3 cau gan nhat');
}

// 6. reset() xoa trang + lich su cam xuc.
{
  const d = new Diary();
  d.noteBossKilled();
  d.writeDawnPage(snap(1), noop);
  d.reset();
  assert.equal(d.pages.length, 0, 'reset phai xoa pages');
  assert.equal(d.recentEmotions.length, 0, 'reset phai xoa recentEmotions');
  assert.equal(d.nightLog.bossKills, 0, 'reset phai xoa bossKills');
  assert.equal(d.nightLog.folkJoined, 0, 'reset phai xoa folkJoined');
}

// 7. Wiring trong game.ts (source-assert).
assert.ok(gameSrc.includes('if (z.type === ZombieType.BOSS) this.diary.noteBossKilled();'), 'onZombieKilled phai noteBossKilled khi ha boss');
assert.ok(gameSrc.includes('this.diary.noteFolkJoined(add);'), 'recruitFolk phai noteFolkJoined');
assert.ok(gameSrc.includes('chapterCleared: !this.endless && this.nightNumber >= 3'), 'writeDawnPage phai truyen chapterCleared (lan dau qua chuong)');
assert.ok(diarySrc.includes('DIARY_EMOTION_LINES.filter((e) => !this.recentEmotions.includes(e))'), 'cam xuc phai loai 3 cau gan nhat');
assert.equal(DIARY_EMOTION_LINES.length, 8, 'can >= 6 cau cam xuc de xoay vong khong lap (hien 8)');
assert.ok(DIARY_BOSS_LINES.length >= 2 && DIARY_FOLK_LINES.length >= 2 && DIARY_CHAPTER_LINES.length >= 2, 'moi su kien can >= 2 cau bien the');

// 8. Audit 11.4: ket game ghep tu runLog — 3 bien the theo nhung gi da xay ra.
{
  const base = 'Mẹ Nước Đen chìm xuống lần cuối.';
  const clean = { taken: 0, flooded: 0, kidsSaved: 0, kills: 0, bossKills: 0, folkJoined: 0 };
  const t1 = endingText(clean, base);
  assert.ok(t1.startsWith(base), '11.4: ket phai giu doan goc mo dau');
  assert.ok(t1.includes('không một ai bị kéo xuống nước'), '11.4: run khong mat ai phai co cau khong mat ai');
  assert.ok(!t1.includes('Bà Tư thắp nhang'), '11.4: run khong mat ai khong duoc co cau thap nhang');
  assert.ok(!t1.includes('đứa nhỏ'), '11.4: run khong cuu tre khong duoc co cau tre');
  const bloody = { taken: 3, flooded: 2, kidsSaved: 2, kills: 150, bossKills: 1, folkJoined: 4 };
  const t2 = endingText(bloody, base);
  assert.ok(t2.includes('3 người không về'), '11.4: run mat 3 nguoi phai ke 3 nguoi');
  assert.ok(t2.includes('2 đứa nhỏ'), '11.4: run cuu 2 tre phai ke 2 dua');
  assert.ok(t2.includes('1 con quái đầu đàn'), '11.4: run ha 1 boss phai ke boss');
  assert.ok(t2.includes('2 căn nhà'), '11.4: run ngap 2 nha phai ke nha ngap');
  assert.ok(t2.includes('đông thêm 4 người mới'), '11.4: run them 4 dan phai ke dan moi');
  assert.ok(!t2.includes('không một ai bị kéo xuống nước'), '11.4: run mat nguoi khong duoc co cau khong mat ai');
  const noBoss = { ...clean, kills: 40 };
  assert.ok(endingText(noBoss, base).includes('hạ 40 đứa Người Chìm'), '11.4: run khong ha boss phai ke tong quai ha');
  assert.ok(t1 !== t2, '11.4: 2 run khac nhau phai cho 2 ket khac nhau');
}
// 9. Audit 11.4: writeDawnPage gom kills/bossKills/folkJoined vao runLog.
{
  const d = new Diary();
  d.noteKill(); d.noteKill();
  d.noteBossKilled();
  d.noteFolkJoined(2);
  d.writeDawnPage(snap(1), noop);
  assert.equal(d.runLog.kills, 2, '11.4: runLog phai gom 2 kill cua dem');
  assert.equal(d.runLog.bossKills, 1, '11.4: runLog phai gom 1 boss cua dem');
  assert.equal(d.runLog.folkJoined, 2, '11.4: runLog phai gom 2 dan moi cua dem');
  d.reset();
  assert.equal(d.runLog.kills, 0, '11.4: reset phai xoa kills');
  assert.equal(d.runLog.folkJoined, 0, '11.4: reset phai xoa folkJoined');
}
assert.ok(gameSrc.includes('endingText(this.diary.runLog, ending?.text ??'), '11.4: finishChapter phai ghep ket bang endingText(runLog)');

console.log('diary OK (boss/chuong/dan moi co cau bien the; cam xuc Ba Ngoai xoay 8 cau, khong lap trong 3 dem; ket game ghep tu runLog 11.4)');
