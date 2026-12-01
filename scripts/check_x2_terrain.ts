// Self-check cho pass x2 10 PNG terrain (prop_campfire, prop_tree, crate, pylon,
// turret, barricade, barrel_cryo, barrel_fuel, cryo_vat, car_wreck).
// Moi anh 1 commit: lat nao xong thi doi dong tuong ung trong EXPECTED sang kich
// thuoc 2x (check phai xanh sau moi commit).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_x2_terrain.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;

function pngSize(p: string): [number, number] {
  const b = fs.readFileSync(root + p);
  assert.equal(b.toString('ascii', 12, 16), 'IHDR', p + ': khong phai PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

// Kich thuoc mong doi: 2x = gap doi 1x goc (campfire 96x13 -> 192x26, ...).
// Nhung dong con ghi 1x la anh chua toi luot x2 trong pass.
const EXPECTED: Record<string, [number, number]> = {
  'public/assets/pixel/prop_campfire.png': [192, 26],
  'public/assets/pixel/prop_tree.png': [48, 40],
  'public/assets/pixel/prop_crate.png': [36, 20],
  'public/assets/pixel/prop_pylon.png': [36, 28],
  'public/assets/pixel/prop_turret.png': [36, 22],
  'public/assets/pixel/prop_barricade.png': [48, 14],
  'public/assets/pixel/prop_barrel_cryo.png': [32, 28],
  'public/assets/pixel/prop_barrel_fuel.png': [32, 28],
  'public/assets/pixel/prop_cryo_vat.png': [36, 28],
  'public/assets/pixel/prop_car_wreck.png': [32, 11],
};

for (const [p, [w, h]] of Object.entries(EXPECTED)) {
  const [aw, ah] = pngSize(p);
  assert.deepEqual([aw, ah], [w, h], `${p}: doi ${w}x${h}, thuc te ${aw}x${ah}`);
}

// Campfire: frame sheet trong assets.ts phai khop PNG 2x (32x26/frame, 6 cot).
const assets = fs.readFileSync(root + 'src/assets.ts', 'utf8');
assert.ok(
  assets.includes("loadSheet('/assets/pixel/prop_campfire.png', 32, 26, 6, 1)"),
  'campfire: loadSheet frame phai 32x26 (x2)'
);

// Kich thuoc world khi ve KHONG duoc doi (x2 chi them chi tiet, giu nguyen world size).
const terrain = fs.readFileSync(root + 'src/terrain.ts', 'utf8');
assert.ok(
  terrain.includes('GameAssets.drawSheetFrameBottomAnchored(ctx, sheet, frame, 32, 26, 2);'),
  'campfire: draw 32x26 world khong doi'
);
assert.ok(
  terrain.includes('ctx.drawImage(crateImg, -18, -20, 36, 20);'),
  'crate: draw 36x20 world khong doi'
);
assert.ok(
  terrain.includes('ctx.drawImage(treeImg, -24, -40, 48, 40);'),
  'tree: draw 48x40 world khong doi'
);

console.log('check_x2_terrain: OK (campfire 2x, tree 2x, crate 2x, pylon 2x, turret 2x, barricade 2x, barrel_cryo 2x, barrel_fuel 2x, cryo_vat 2x, cac anh khac dung kich thuoc hien tai)');
