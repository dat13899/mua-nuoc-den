// Self-check Asset Sweep G2 (cay / nha / thuyen / prop): khoa cac fix P0+P1.
// Kiem tra source + chuan hoa. Chay: npx tsx scripts/check_assetsweep_g2.ts
// Pixel-diff (do khac biet ghe cho, so mau render) KHONG o day — khong co
// DOM canvas trong Node; do o harness render ~/workspace/assetsweep-scripts/g2/
// (render_g2_fix2.cjs + measure_fix2.py, so voi lint-report-fix2-baseline.json).
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);
const count = (hay: string, re: RegExp) => (hay.match(re) ?? []).length;
const distinctHex = (hay: string) => new Set([...hay.matchAll(/#([0-9a-fA-F]{6})\b/g)].map((m) => '#' + m[1].toLowerCase())).size;

const vp = read('src/village_props.ts');
const pl = read('src/plant_sprites.ts');
const dr = read('src/delta_render.ts');
const bt = read('src/boat_sprites.ts');
const bd = read('src/building_sprites.ts');
const poi = read('src/poi_sprites.ts');
const dw = read('src/delta_world.ts');
const tr = read('src/terrain.ts');

const G2 = [vp, pl, dr, bt, bd, poi];

// 1. A285 sung: tan bake dung kich thuoc ve (scale 2 -> 108x60, drawImage 1:1),
//    khong con scale khong deu 54x30 -> 108x60 sinh mau AA gia.
must(vp, /canopySprite\(40 \+ \(seed % 3\), 54, 30, FIG_LEAVES, 2\)/, 'drawFigTree phai bake tan scale 2');
must(vp, /ctx\.drawImage\(crown, [^,]+, [^,]+, 108, 60\)/, 'drawFigTree phai ve tan 1:1 (108x60)');

// 2. A206 cay ban: co trai ban xanh + dai sao (mau trai + dai sao trong renderTree34).
must(tr, /'#5a7a34'/, 'renderTree34 thieu mau trai ban xanh #5a7a34');
must(tr, /'#3a5a2a'/, 'renderTree34 thieu mau dai sao #3a5a2a');
must(tr, /canopySprite\([^)]*76, 30, MANGROVE_LEAVES, 2, 'round'\)/, 'tan ban phai rong/xoe (76x30) chong len than');

// 3. A348-A359 ghe cho: 12 loai, 12 mau co khac nhau + 12 mui khac nhau.
const styleBlock = bt.match(/const MARKET_STYLE[^=]*=\s*\{([\s\S]*?)\n\};/);
assert.ok(styleBlock, 'khong tim thay MARKET_STYLE');
const flags = [...styleBlock[1].matchAll(/flag: '(#[0-9a-f]{6})'/g)].map((m) => m[1]);
const muis = [...styleBlock[1].matchAll(/mui: '(#[0-9a-f]{6})'/g)].map((m) => m[1]);
assert.equal(flags.length, 12, `MARKET_STYLE phai co 12 loai, thay ${flags.length}`);
assert.equal(new Set(flags).size, 12, '12 loai ghe cho phai co 12 mau co khac nhau');
assert.equal(new Set(muis).size, 12, '12 loai ghe cho phai co 12 mui khac nhau');

// 4. S6 + S3: 36 u dat bareMound, khong con dither luong trong, khong con
//    dither() fill mat do cao kieu caro (w*h >= 100 && step 2) trong plant_sprites.
assert.ok(count(pl, /bareMound\(p,/g) >= 36, 'phai co >= 36 u dat bareMound');
mustNot(pl, /dither\([^)]*'#8a6a3a', 2\)/, 'khong con dither luong trong #8a6a3a step 2');
for (const m of pl.matchAll(/\.dither\((\d+), (\d+), (\d+), (\d+), '[^']+', (\d+)\)/g)) {
  const [w, h, step] = [+m[3], +m[4], +m[5]];
  assert.ok(!(w * h >= 100 && step === 2), `dither fill day dac con sot: ${w}x${h} step ${step}`);
}

// 5. S4: 17 cay an trai co dang tan rieng (danh dau G2 S4 trong plant_sprites).
assert.ok(count(pl, /G2 S4/g) >= 17, 'phai co >= 17 danh dau G2 S4 (3 dang tan)');

// 6. Ky luat mau: cam sh() va #ffffff trong cac file G2 (chi tinh code,
//    khong tinh chu trong comment — header plant_sprites co ghi chu "sh()").
for (const [name, src] of [['village_props', vp], ['plant_sprites', pl], ['delta_render', dr], ['boat_sprites', bt], ['building_sprites', bd], ['poi_sprites', poi]]) {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  mustNot(code, /\bsh\(/, `${name} khong duoc dung sh()`);
  mustNot(code, /#ffffff\b/i, `${name} khong duoc dung #ffffff`);
}

// 7. Nha: key blitCached phai chua houseStyle.
must(dr, /`h\$\{wall\.id\}\|[^`]*s\$\{wall\.houseStyle/, 'key blitCached nha phai chua houseStyle');

// 8. Recolor batch: so mau rieng moi file khong tang so voi sau G2 (khoa muc da gom).
const caps: [string, string, number][] = [
  ['village_props', vp, 410], ['plant_sprites', pl, 312], ['delta_render', dr, 271],
  ['boat_sprites', bt, 110], ['building_sprites', bd, 44], ['poi_sprites', poi, 57],
];
for (const [name, src, cap] of caps) {
  const n = distinctHex(src);
  assert.ok(n <= cap, `${name} co ${n} mau rieng, vuot khoa ${cap}`);
}

// 9. A393 san lang: het be tong xam CONC, san dat nen (tint YARD) + vet banh xe.
mustNot(dw, /const CONC =/, 'san lang khong con be tong xam CONC');
must(dw, /tint\(YARD\[ciConc\], 1\.12\)/, 'san lang phai la dat nen tint(YARD)');
must(dw, /vet banh xe/, 'san lang phai co vet banh xe');

// 10. A391 nuoc: bot dac theo do sau + LAP dac o bo doc + giam cham troi.
// R-B#6: FOAM rong hon (0.008 -> 0.015) de dai bot khong dut o bo doc;
// cham troi thua hon nua (0.25 -> 0.12) + theo khoi 2x2, khong doc nhu mua.
must(dw, /if \(d < 0\.015\) c = FOAM;/, 'dai bot phai dac (d < 0.015 -> FOAM)');
must(dw, /if \(sc <= 1\) c = LAP;/, 'bo doc phai LAP dac');
must(dw, /skyP \* 0\.12/, 'cham troi phai giam ve 0.12');
must(dw, /bSky = BAYER4/, 'cham troi phai theo khoi 2x2');

// 11. A327 lu nuoc: long sao doi sat lu + ong tre dan noi cum.
must(vp, /blit\(ctx, c, x \+ 15, y, false, 1\)/, 'long sao phai doi sat lu (x+15)');
must(vp, /ong tre dan/, 'lu nuoc phai co ong tre dan noi cum');

// 12. Dinh lv5: rong noc co dau + vay vang (khong con 5 hinh chu nhat deu nhau).
must(bd, /\/\/ dau/, 'rong dinh lv5 phai co dau');
must(bd, /vay lung vang/, 'rong dinh lv5 phai co vay lung vang');
mustNot(bd, /for \(let k = 0; k < 5; k\+\+\) r\('#3a7a5a'/, 'rong dinh khong con 5 hinh deu nhau');

console.log('check_assetsweep_g2 OK: 12 nhom khoa (sung 1:1, ban co trai, 12 ghe cho phan biet, u dat, S4, ky luat mau, key nha, recolor, san dat nen, nuoc, lu, rong dinh)');
