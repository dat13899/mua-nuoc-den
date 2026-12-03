// Structural QA for a character sprite sheet (hero / NPC / zombie) before it goes into the game.
//
//   node scripts/check_sheet.cjs <sheet.json> [expectedBodyH]
//
// Reads the PNG named in the JSON (same folder). Exit code 0 = no FAIL, 1 = at least one FAIL.
// FAIL  : the game will show a visible defect.   WARN : probably a defect, a human must look.
// It cannot judge beauty. It only proves the sheet is safe to wire in (see README, "Tích hợp và QA").
const fs = require('fs');
const path = require('path');
const { PNG } = require(path.join(__dirname, '..', 'node_modules', 'pngjs'));

const jsonPath = process.argv[2];
const expectedH = process.argv[3] ? +process.argv[3] : 0;
if (!jsonPath) { console.log('usage: node scripts/check_sheet.cjs <sheet.json> [expectedBodyH]'); process.exit(2); }
const meta = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const img = PNG.sync.read(fs.readFileSync(path.join(path.dirname(jsonPath), meta.image)));
const FW = meta.frameW, FH = meta.frameH, AX = meta.anchor.x, AY = meta.anchor.y;
let fails = 0, warns = 0;
const fail = (m) => { fails++; console.log('FAIL ' + m); };
const warn = (m) => { warns++; console.log('WARN ' + m); };

const px = (col, row, x, y) => { const i = ((row * FH + y) * img.width + col * FW + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]; };
const colors = new Set();
let semi = 0, black = 0, white = 0, orphan = 0, frames = 0;
const rowsNeeded = Math.max(...Object.values(meta.anims).map((a) => a.row)) + 1;
if (img.width % FW || img.height % FH) fail(`image ${img.width}x${img.height} is not a multiple of the frame ${FW}x${FH}`);
if (img.height / FH < rowsNeeded) fail(`JSON uses row ${rowsNeeded - 1} but the image has only ${img.height / FH} rows`);

for (const [name, a] of Object.entries(meta.anims)) {
  const cols = img.width / FW;
  if (a.frames > cols) fail(`${name}: ${a.frames} frames but the sheet is ${cols} columns wide`);
  let firstFeetY = null;
  for (let f = 0; f < a.frames; f++) {
    frames++;
    let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1, n = 0, feetXs = [];
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const p = px(f, a.row, x, y);
      if (p[3] === 0) continue;
      n++;
      if (p[3] < 255) semi++;
      colors.add(p.slice(0, 3).join(','));
      if (p[0] === 0 && p[1] === 0 && p[2] === 0) black++;
      if (p[0] === 255 && p[1] === 255 && p[2] === 255) white++;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < FW && yy < FH && px(f, a.row, xx, yy)[3] > 0; });
      if (!nb) orphan++;
    }
    if (!n) { fail(`${name} frame ${f}: empty`); continue; }
    if (minX === 0 || minY === 0 || maxX === FW - 1 || maxY === FH - 1) (/^die/.test(name) ? warn : fail)(`${name} frame ${f}: art touches the cell edge (clipped when drawn)`);
    for (let x = minX; x <= maxX; x++) if (px(f, a.row, x, maxY)[3] > 0) feetXs.push(x);
    const cx = feetXs.reduce((s, v) => s + v, 0) / feetXs.length;
    const isGround = !/^(die|dash|wade)/.test(name); // wade: legs hidden by the water mask, so the feet are not at the anchor
    if (f === 0 && isGround) {
      firstFeetY = maxY;
      if (Math.abs(maxY - AY) > 3) fail(`${name} frame 0: feet at y=${maxY}, anchor y=${AY} (the figure floats or sinks by ${maxY - AY}px)`);
      if (Math.abs(cx - AX) > 8) warn(`${name} frame 0: feet centred at x=${cx.toFixed(1)}, anchor x=${AX}`);
      if (expectedH && /^idle_S/.test(name)) { const h = maxY - minY + 1; if (Math.abs(h - expectedH) > 4) fail(`${name}: body ${h}px tall, expected ~${expectedH}`); else console.log(`ok   ${name}: body ${h}px tall`); }
    } else if (isGround && firstFeetY !== null && Math.abs(maxY - firstFeetY) > 4) {
      warn(`${name} frame ${f}: lowest pixel moved ${maxY - firstFeetY}px from frame 0 (foot slide / bounce too big)`);
    }
  }
}
console.log(`frames ${frames}, colours ${colors.size}`);
if (semi) fail(`${semi} semi-transparent pixels (pixel art must be alpha 0 or 255; they blur on scaling)`);
if (black) fail(`${black} pure black #000000 pixels (use the darkest tone of the material)`);
if (white) warn(`${white} pure white #ffffff pixels (allowed only for tiny highlights; prefer #ece6d6-like off-white)`);
if (colors.size > 64) fail(`${colors.size} colours: palette too wide (target 24-40, hard cap 64)`);
else if (colors.size > 40) warn(`${colors.size} colours: above the 40 target`);
if (orphan > frames * 3) warn(`${orphan} isolated single pixels over ${frames} frames: clean the noise (intended sparkles are fine)`);
console.log(fails ? `RESULT: ${fails} FAIL, ${warns} WARN` : `RESULT: PASS (${warns} WARN)`);
process.exit(fails ? 1 : 0);
