// Self-check: cum 8 — diem nho phan B (audit 10.9).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_audit_small_b.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const game = fs.readFileSync(root + 'src/game.ts', 'utf8');

// Audit 10.9: 1 ham addHon duy nhat cong Hon (ha quai + qua dem an toan).
assert.ok(
  game.includes("private addHon(n: number, _source: 'kill' | 'dawn'): void"),
  '10.9: game.ts thieu ham addHon(n, source)',
);
assert.ok(game.includes('this.addHon(honGot, \'kill\')'), '10.9: ha quai phai goi addHon(honGot, kill)');
assert.ok(
  game.includes('this.addHon(NIGHT_SURVIVAL_HON, \'dawn\')'),
  '10.9: qua dem phai goi addHon(NIGHT_SURVIVAL_HON, dawn)',
);
const honAdds = game.match(/\.meta\.hon \+=/g) ?? [];
assert.equal(honAdds.length, 1, '10.9: chi duoc 1 cho cong meta.hon (ben trong addHon), con ' + honAdds.length);
assert.ok(
  game.includes('this.meta.data.meta.hon += n;') && game.includes('this.honEarnedRun += n;'),
  '10.9: addHon phai cong ca meta.hon va honEarnedRun',
);

console.log('check_audit_small_b: OK (10.9)');
