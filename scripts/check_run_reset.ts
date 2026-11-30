// Self-check: cac field state theo run PHAI duoc reset trong startNewRun.
// Ro ri sang run moi la loi lang le (vd dikeNight: hoi dong dap de dem N
// giam lu dem N+1; khong reset thi run sau huong ke -0.05 dung dem do du
// khong chon dap de). Check nay khoa danh sach field bat buoc reset.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_run_reset.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
// Cat than startNewRun: tu dong "  startNewRun(" den dong dong ngoac cung muc.
const startIdx = gameSrc.indexOf('  startNewRun(');
assert.ok(startIdx >= 0, 'khong tim thay startNewRun');
let depth = 0;
let started = false;
let endIdx = -1;
for (let i = startIdx; i < gameSrc.length; i++) {
  const ch = gameSrc[i];
  if (ch === '{') { depth++; started = true; }
  if (ch === '}') { depth--; if (started && depth === 0) { endIdx = i; break; } }
}
assert.ok(endIdx > startIdx, 'khong cat duoc than startNewRun');
const body = gameSrc.slice(startIdx, endIdx);

// field -> cau lenh reset bat buoc co trong startNewRun
const REQUIRED: [string, string][] = [
  ['dikeNight', 'this.dikeNight = -1;'],
  ['talisman', 'this.talisman = null;'],
  ['talismanDay', 'this.talismanDay = -1;'],
  ['councilPending', 'this.councilPending = 0;'],
  ['hook', 'this.hook = null;'],
  ['hookCd', 'this.hookCd = 0;'],
  ['nightNumber', 'this.nightNumber = 0;'],
  ['season', "this.season = 'KHO';"],
  ['villageDike', 'this.villageDike = 0;'],
  ['villageDikeBuilt', 'this.villageDikeBuilt = false;'],
];
for (const [field, stmt] of REQUIRED) {
  assert.ok(body.includes(stmt), `startNewRun khong reset ${field} (${stmt})`);
}

console.log('run_reset OK');
