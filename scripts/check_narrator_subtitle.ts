// Self-check: cau thoai Ba Ngoai khong bao gio bi cat giua chung.
// Ngay 2026-11-30 anh live thay khung thoai hien
// 'Mặt trời vừa khuất là con nước bắt đầu lên. Ai' roi cut — cau day du
// trong src/narrator.ts (DUSK[0]) dai 64 ky tu:
// 'Mặt trời vừa khuất là con nước bắt đầu lên. Ai cũng lo đóng cửa.'
// Ket luan: KHONG phai loi cat/xuong dong. Duong ve subtitle
// (game.ts renderVillageHud -> TextOverlay.text) khong co ellipsis,
// clamp hay slice nao: text() chi co chu (toi da xuong 12px) roi tach
// thanh toi da 2 dong, ca 2 dong deu duoc ve. Anh live chup dung luc
// hieu ung go chu (typewriter) dang chay: 0.035 s/ky tu, 46 ky tu dau
// ('...len. Ai') hien o t = 1,61 s, cau day du o t = 2,24 s, hien den
// t = 6,74 s. Check nay khoa ca 2 phia: (1) mo phong dung class Narrator
// that — tien to trong anh xuat hien dung t = 1,61 s va cau luon go xong
// day du, ke ca khi dialog Loi khan mo ngay cung tick chieu toi lam
// game PAUSED (update dung, go chu dong bang, khong mat chu); (2) do
// rong cau day du bang font VT323 that (xem chu thich duoi) tren cac
// co man hinh x muc Tam nhin — cau luon vua, khong tran.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_narrator_subtitle.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Narrator } from '../src/narrator.ts';

const root = new URL('..', import.meta.url).pathname;
const narratorSrc = fs.readFileSync(root + 'src/narrator.ts', 'utf8');
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const overlaySrc = fs.readFileSync(root + 'src/text_overlay.ts', 'utf8');

// --- 0. Hang so go chu lay tu chinh src/narrator.ts (doi so la check rot) ---
const typeM = narratorSrc.match(/Math\.floor\(this\.t \/ ([\d.]+)\)/);
const clearM = narratorSrc.match(/this\.line\.length \* ([\d.]+) \+ ([\d.]+)\)/);
assert.ok(typeM && clearM, 'khong doc duoc hang so go chu 0.035 / 4.5 trong narrator.ts');
const TYPE_S = Number(typeM[1]);
const HOLD_S = Number(clearM[2]);
assert.ok(TYPE_S === 0.035 && HOLD_S === 4.5, `hang so go chu doi: ${TYPE_S} / ${HOLD_S}`);

// --- 1. Lay toan bo cau thoai tu LINES trong narrator.ts ---
const linesBlock = narratorSrc.slice(narratorSrc.indexOf('const LINES'), narratorSrc.indexOf('};', narratorSrc.indexOf('const LINES')));
const allLines = [...linesBlock.matchAll(/'([^']*)'/g)].map((m) => m[1]).filter((s) => s.includes(' '));
assert.ok(allLines.length >= 40, `LINES can >= 40 cau, thay ${allLines.length}`);
const duskBlock = linesBlock.slice(linesBlock.indexOf('DUSK: ['), linesBlock.indexOf('],', linesBlock.indexOf('DUSK: [')));
const duskPool = [...duskBlock.matchAll(/'([^']*)'/g)].map((m) => m[1]);
assert.ok(duskPool.length === 5, `DUSK can 5 cau (3 cu + 2 moi audit 11.2), thay ${duskPool.length}`);
const FULL_DUSK0 = 'Mặt trời vừa khuất là con nước bắt đầu lên. Ai cũng lo đóng cửa.';
const SHOT_PREFIX = 'Mặt trời vừa khuất là con nước bắt đầu lên. Ai';
assert.ok(duskPool[0] === FULL_DUSK0, 'DUSK[0] khong phai cau trong anh live');
assert.ok(FULL_DUSK0.startsWith(SHOT_PREFIX) && FULL_DUSK0.length === 64 && SHOT_PREFIX.length === 46, 'do dai cau/anh live sai');

// --- 2. Do rong bang font VT323 that ---
// VT323-Regular.ttf (google/fonts, 2026-11-30): parse cmap fmt4 + hmtx thay
// moi glyph trong cac cau thoai deu advance 400/1000 upm, tuc font don cach
// 0.4em/ky tu, khong co bang kern (khong co 'kern', GPOS khong anh huong
// advance). Do do rong px = so ky tu * 0.4 * co chu. Tap ky tu da do nam
// trong VERIFIED_CHARS; cau nao dung ky tu ngoai tap nay thi check rot
// chu khong doan mo.
const VERIFIED_CHARS = ' ,.:ABCDGHKLMNQRSTXabcdeghiklmnopqrstuvxyÔàáâãèéêìíòóôùúăĐđũơưạảấầẩẫậắặẹẻếềểệịọỏốồổỗộớờỞởợụủứừửữự“”';
const measureVt323Px = (str: string, px: number): number => {
  for (const ch of str) assert.ok(VERIFIED_CHARS.includes(ch), `ky tu chua do VT323: ${JSON.stringify(ch)}`);
  return [...str].length * 0.4 * px;
};
// Truong hop xau nhat neu VT323 chua tai ve: monospace du phong 0.6em/ky tu.
const measureFallbackPx = (str: string, px: number): number => [...str].length * 0.6 * px;

// --- 3. Mo phong dung thuat toan TextOverlay.text() (src/text_overlay.ts) ---
// maxW = 90% rong man hinh; co chu tung nac 2px xuong toi 12px; neu van
// tran thi tach 2 dong o khoang trang gan giua nhat; ca 2 dong deu ve.
const splitTwoReplica = (str: string): [string, string] | null => {
  const mid = str.length / 2;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < str.length; i++) {
    if (str[i] === ' ') {
      const d = Math.abs(i - mid);
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  if (best < 0) return null;
  return [str.slice(0, best), str.slice(best + 1)];
};
const layoutSubtitle = (str: string, cssW: number, px0: number, measure: (s: string, px: number) => number) => {
  const maxW = Math.round(cssW * 0.9);
  let px = px0;
  let tw = measure(str, px);
  while (tw > maxW && px > 12) { px -= 2; tw = measure(str, px); }
  let lines = [str];
  if (tw > maxW) {
    const two = splitTwoReplica(str);
    if (two) {
      lines = two;
      while (px > 12) {
        if (Math.max(measure(two[0], px), measure(two[1], px)) <= maxW) break;
        px -= 2;
      }
    }
  }
  return { lines, px };
};

const VIEWPORTS = [
  { w: 1920, h: 1080 }, { w: 1366, h: 768 }, { w: 1280, h: 720 }, { w: 800, h: 600 },
  { w: 390, h: 844 }, { w: 820, h: 1180 },
];
const VIRTUAL_H = [216, 270, 324, 405];
for (const line of allLines) {
  const str = `“${line}”`;
  for (const vp of VIEWPORTS) {
    for (const vh of VIRTUAL_H) {
      const u = vp.h / vh;
      const px0 = Math.max(15, Math.round(8 * u));
      for (const [name, measure] of [['VT323', measureVt323Px], ['fallback', measureFallbackPx]] as const) {
        const { lines, px } = layoutSubtitle(str, vp.w, px0, measure);
        assert.ok(lines.length <= 2, `${name} ${vp.w}x${vp.h} vh${vh}: cau tach qua 2 dong: ${JSON.stringify(line)}`);
        assert.ok(lines.join(' ') === str, `${name} ${vp.w}x${vp.h} vh${vh}: tach lam mat chu: ${JSON.stringify(lines)}`);
        for (const ln of lines) {
          assert.ok(measure(ln, px) <= Math.round(vp.w * 0.9), `${name} ${vp.w}x${vp.h} vh${vh}: dong tran man hinh: ${JSON.stringify(ln)}`);
        }
      }
      // Tam nen khung thoai (game.ts renderVillageHud) om theo layout that
      // cua chu: rong = min(90% man hinh, rong dong dai nhat + 24u), cao
      // om het so dong. Truoc day cap 80% nen man cao-hep/zoom xa (vd
      // 820x1180 vh216: u = 5,46) chu cho ra ngoai tam nen toi 80px.
      {
        const drawn = layoutSubtitle(str, vp.w, px0, measureVt323Px);
        const widest = Math.max(...drawn.lines.map((l) => measureVt323Px(l, drawn.px)));
        const plaque = Math.min(vp.w * 0.9, widest + u * 24);
        const over = widest - plaque;
        assert.ok(over <= 0, `chu cho tam nen ${over.toFixed(0)}px o ${vp.w}x${vp.h} vh${vh}: ${JSON.stringify(str.slice(0, 24))}…`);
        const step = Math.round(drawn.px * 1.1);
        const textH = (drawn.lines.length - 1) * step + drawn.px;
        const plaqueH = textH + u * 8;
        assert.ok(plaqueH >= textH, 'tam nen thap hon khoi chu');
      }
    }
  }
}

// --- 4. Duong ve subtitle khong co cho cat chu ---
assert.ok(!overlaySrc.includes('…') && !overlaySrc.includes('line-clamp') && !overlaySrc.includes('ellipsis'), 'text_overlay.ts co dau cat chu');
assert.ok(overlaySrc.includes('for (let i = 0; i < lines.length; i++)'), 'text_overlay.ts khong ve het cac dong');
const sayAt = gameSrc.indexOf('const say = this.narrator.current();');
assert.ok(sayAt >= 0, 'khong tim thay khoi ve subtitle Ba Ngoai trong game.ts');
const sayBlock = gameSrc.slice(sayAt, gameSrc.indexOf('// Cum sinh ton', sayAt));
assert.ok(sayBlock.includes('say.text'), 'khoi subtitle khong dung say.text');
assert.ok(!sayBlock.includes('slice(') && !sayBlock.includes('substring(') && !sayBlock.includes('…'), 'khoi subtitle co cat chuoi');
assert.ok(gameSrc.includes('o.layoutText(full, 8)'), 'tam nen khong dung layoutText cua chu');
assert.ok(gameSrc.includes('sayLay.width'), 'tam nen khong om theo rong dong dai nhat');
assert.ok(gameSrc.includes('sayLay.lines.length'), 'tam nen khong om theo so dong');
assert.ok(!gameSrc.includes('Math.min(this.viewWidth * 0.8, tw + u * 24)'), 'cong thuc tam nen cu cap 80% van con');

// --- 5. Mo phong logic go chu bang dung class Narrator that ---
const stepNarrator = (pick: number): { tPrefix: number; tDone: number; tClear: number; doneText: string } => {
  const realRandom = Math.random;
  Math.random = () => pick;
  const n = new Narrator();
  n.say('DUSK', true);
  Math.random = realRandom;
  let t = 0;
  let tPrefix = -1;
  let tDone = -1;
  let tClear = -1;
  let doneText = '';
  const dt = 1 / 60;
  while (t < 12) {
    n.update(dt);
    t += dt;
    const cur = n.current();
    if (!cur) { tClear = t; break; }
    if (tPrefix < 0 && cur.text === SHOT_PREFIX) tPrefix = t;
    if (cur.done && tDone < 0) { tDone = t; doneText = cur.text; }
  }
  return { tPrefix, tDone, tClear, doneText };
};
const sim = stepNarrator(0);
assert.ok(sim.tPrefix > 1.55 && sim.tPrefix < 1.7, `tien to trong anh phai hien o t ~1,61 s, thay ${sim.tPrefix.toFixed(2)} s`);
assert.ok(sim.tDone > 2.2 && sim.tDone < 2.32, `cau day du phai go xong o t ~2,24 s, thay ${sim.tDone.toFixed(2)} s`);
assert.ok(sim.doneText === FULL_DUSK0, `cau go xong khong du: ${JSON.stringify(sim.doneText)}`);
assert.ok(sim.tClear > 6.7 && sim.tClear < 6.85, `cau phai hien den t ~6,74 s, thay ${sim.tClear.toFixed(2)} s`);
// Ca 3 cau DUSK deu go xong day du.
for (let i = 0; i < 3; i++) {
  const s = stepNarrator((i + 0.5) / 3);
  assert.ok(duskPool.includes(s.doneText), `DUSK[${i}] go xong khong khop cau goc: ${JSON.stringify(s.doneText)}`);
}
// Chieu toi: say('DUSK') chay cung tick voi offerVow() mo dialog Loi khan,
// game PAUSED nen update() khong duoc goi — go chu dong bang chu khong mat,
// mo dialog xong van go du cau.
{
  const realRandom = Math.random;
  Math.random = () => 0;
  const n = new Narrator();
  n.say('DUSK', true);
  Math.random = realRandom;
  for (let i = 0; i < 300; i++) {
    const cur = n.current();
    assert.ok(cur && cur.text === '', 'trong luc PAUSED cau thoai phai dung o 0 ky tu');
  }
  let t = 0;
  let doneText = '';
  while (t < 12 && !doneText) {
    n.update(1 / 60);
    t += 1 / 60;
    const cur = n.current();
    if (cur?.done) doneText = cur.text;
  }
  assert.ok(doneText === FULL_DUSK0, `sau PAUSED cau phai go du, thay ${JSON.stringify(doneText)}`);
  assert.ok(t > 2.2 && t < 2.32, `sau PAUSED cau phai go xong sau ~2,24 s update, thay ${t.toFixed(2)} s`);
}

// Audit 11.2: moi key >= 4 cau + bo cau rieng CH2/CH3 + cooldown mac dinh 90s.
// Dem cau theo key trong tung khoi (LINES / CHAPTER_LINES) bang parser don gian.
function countLines(block: string): Record<string, number> {
  // Dem so chuoi '...' trong tung key (nhieu cau co the nam chung 1 dong).
  const out: Record<string, number> = {};
  for (const m of block.matchAll(/  ([A-Z_]+): \[([\s\S]*?)\],/g)) {
    out[m[1]] = [...m[2].matchAll(/'[^']*'/g)].length;
  }
  return out;
}
const linesBlock112 = narratorSrc.split('const LINES')[1].split('\n};')[0]; // LINES ket thuc bang }; (khong phai ];)
const chBlock112 = narratorSrc.split('const CHAPTER_LINES')[1].split('};')[0];
const base112 = countLines(linesBlock112);
assert.equal(Object.keys(base112).length, 26, `LINES phai co 26 key, duoc ${Object.keys(base112).length}`);
for (const [k, n] of Object.entries(base112)) assert.ok(n >= 4, `key ${k} chi co ${n} cau (< 4)`);
assert.equal(base112.DUSK, 5, 'DUSK co 3 cau cu + 2 moi = 5');
const ch2c = countLines(chBlock112.split('  2: {')[1].split('  },')[0]);
const ch3c = countLines(chBlock112.split('  3: {')[1].split('  },')[0]);
for (const k of ['START', 'DUSK', 'DAWN', 'WADE', 'FEAR', 'KILLS']) {
  assert.equal(ch2c[k], 2, `CH2 thieu 2 cau rieng cho ${k}`);
  assert.equal(ch3c[k], 2, `CH3 thieu 2 cau rieng cho ${k}`);
}
assert.ok(narratorSrc.includes('COOLDOWN[key] ?? 90'), 'cooldown mac dinh phai 90s (truoc 40s)');
assert.ok(narratorSrc.includes('setChapter(ch: number)'), 'Narrator thieu setChapter');
assert.ok(gameSrc.includes('this.narrator.setChapter(this.terrain.delta?.layout.chapter ?? 1)'), 'startNewRun phai gan chuong cho narrator');
// Hanh vi that: cau noi ra thuoc dung pool theo chuong.
function spoken(chapter: number, key: 'DUSK' | 'START' | 'WADE'): string {
  const n = new Narrator();
  n.setChapter(chapter);
  n.say(key, true);
  n.update(5); // go xong cau (5/0.035 = 142 ky tu) ma chua toi luc xoa (cau > 14 ky tu thi len*0.035+4.5 > 5); current() chi tra phan da go
  const t = n.current()?.text ?? '';
  assert.ok(t.length > 0, `chuong ${chapter} ${key} khong noi cau nao`);
  return t;
}
const ch2Dusk = ['Chạng vạng trong rừng đước tối gấp đôi, lá che kín trăng.', 'Tiếng chim rừng im bặt, còn tiếng nước nhỏ giọt.'];
const ch3Start = ['Hồ Đen lặng như tờ, nước không gợn sóng, nhìn mà lạnh sống lưng.', 'Đây là đầu nguồn, nơi Nước Đen bắt đầu, ngoại nghe kể vậy.'];
assert.ok(ch2Dusk.includes(spoken(2, 'DUSK')), 'CH2 DUSK phai noi cau rung duoc');
assert.ok(ch3Start.includes(spoken(3, 'START')), 'CH3 START phai noi cau ho Den');
const ch1Dusk = spoken(1, 'DUSK');
assert.ok(!ch2Dusk.includes(ch1Dusk), 'CH1 DUSK khong duoc noi cau rung duoc');

console.log(`narrator_subtitle OK (anh live = go chu o t=${sim.tPrefix.toFixed(2)}s, du cau o t=${sim.tDone.toFixed(2)}s, hien den t=${sim.tClear.toFixed(2)}s; tam nen bao du chu moi co man hinh/zoom)`);
