// Self-check audit 1.1: tro san lang khong con la may farm tien.
// EV theo code (src/yard_games.ts tryInteract): thang thi cash += win (khong tru bet),
// thua thi cash -= bet => EV = winP*win - (1-winP)*bet, phai <= 0 voi moi tro.
// Thua phai TANG so (addFear(+loseFear)), khong duoc bot so; moi tro deu phai co cuoc (> 0).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_yard_games.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { YARD_GAMES } from '../src/yard_games.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const yard = read('src/yard_games.ts');

assert.equal(YARD_GAMES.length, 20, 'YARD_GAMES phai co 20 tro');
for (const def of YARD_GAMES) {
  assert.ok(def.bet > 0, `${def.id}: bet phai > 0 (choi khong cuoc ma thang tien la EV duong vo han)`);
  assert.ok(def.winP > 0 && def.winP < 1, `${def.id}: winP phai trong (0,1)`);
  const ev = def.winP * def.win - (1 - def.winP) * def.bet;
  assert.ok(ev <= 0, `${def.id}: EV ${ev.toFixed(2)} (bet ${def.bet}, win ${def.win}, winP ${def.winP}) phai <= 0`);
  assert.ok(!def.loseMsg.includes('bớt 5 sợ'), `${def.id}: loseMsg khong duoc ghi bot so khi thua`);
  assert.ok(def.loseMsg.includes('thêm 5 sợ'), `${def.id}: loseMsg phai ghi ro thua them 5 so`);
  assert.ok(def.needMsg, `${def.id}: co cuoc thi phai co needMsg khi thieu tien`);
}

// Ngu nghia so: thua TANG so.
assert.ok(yard.includes('ctx.addFear(def.loseFear);'), 'tryInteract thua phai addFear(+loseFear)');
assert.ok(!yard.includes('ctx.addFear(-def.loseFear);'), 'tryInteract khong duoc addFear(-loseFear) khi thua');

console.log('yard_games OK');
