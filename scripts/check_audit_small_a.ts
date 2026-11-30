// Self-check: cum 7 — diem nho phan A (audit 1.5, 2.4, 2.11, 2.12, 2.13, 2.14).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_audit_small_a.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickStructureToSacrifice } from '../src/bigupdate';
import type { VillageStructure } from '../src/types';

const root = new URL('..', import.meta.url).pathname;
const game = fs.readFileSync(root + 'src/game.ts', 'utf8');

function struct(id: number, hp: number): VillageStructure {
  return { id, kind: 'TUONG_DA', x: 0, y: 0, hp, maxHp: 100, level: 1 };
}

// Audit 1.5: chi chon cong trinh con HP; het cong trinh thi null (roi 25% tien)
assert.equal(pickStructureToSacrifice([]), null, '1.5: khong co cong trinh nao -> null');
assert.equal(
  pickStructureToSacrifice([struct(1, 0), struct(2, -5)]),
  null,
  '1.5: toan cong trinh het HP -> null',
);
for (let i = 0; i < 50; i++) {
  const picked = pickStructureToSacrifice([struct(1, 0), struct(2, 50), struct(3, 0)]);
  assert.ok(picked && picked.id === 2 && picked.hp > 0, '1.5: chi chon cong trinh con HP');
}
assert.ok(
  game.includes('pickStructureToSacrifice(this.meta.data.village.structures)'),
  '1.5: reviveAtDawn phai goi pickStructureToSacrifice tren save lang',
);
assert.ok(
  game.includes('this.destroyPersistentStructure(victim.id)'),
  '1.5: vet seo thu 2 phai pha cong trinh da chon',
);
assert.ok(
  game.includes('Lần ngã tới mà còn được kéo về, làng sẽ mất 1 công trình'),
  '1.5: phai bao truoc gia cua lan nga toi ngay sau vet seo 1',
);

console.log('check_audit_small_a: OK (1.5)');

// Audit 2.4: 3 su kien dem phai co hieu qua gameplay that (khong chi he so = 1)
assert.ok(
  game.includes('private stormStrikeT = 20;'),
  '2.4: phai co timer set giông 20s',
);
assert.ok(
  game.includes("this.nightOmens.event === 'GIONG'") && game.includes('this.lightningStrike({ x: z.x, y: z.y })'),
  '2.4: dem GIONG cu 20s phai set danh 1 quai ngau nhien',
);
assert.ok(
  game.includes('private lightningStrike(target?: { x: number; y: number })'),
  '2.4: lightningStrike phai nhan dich ep buoc',
);
assert.ok(
  game.includes("crossed(0.74) && this.nightOmens.event === 'KHONG_TRANG' && !this.wisps.guide"),
  '2.4: dem KHONG_TRANG phai moc them ma troi dan duong thu 2 (+1 ruong/dem)',
);
assert.ok(
  game.includes("this.nightOmens.event === 'TRANG_RAM'") && game.includes("t.kind === 'HOA_DANG'") && game.includes('? -10 : -5'),
  '2.4: dem TRANG_RAM dung gan hoa dang phai hoi so -10 thay vi -5',
);

console.log('check_audit_small_a: OK (1.5, 2.4)');
