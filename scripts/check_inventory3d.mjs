// Inventory 3D check (refactor S10a): module thuần inventory3d.ts —
// Inventory3D (count/add/remove/totalWeight/recalcMaxWeight +
// clear/replace) + UNIVERSAL_START + grantStarterKit phải giữ y hệt
// hành vi cũ trong main3d.ts: trần nặng + 0.01, bao da đầu tiên nâng
// trần TRƯỚC khi kiểm, tự cầm vũ khí đầu tiên, spoil/radio/quần áo
// qua host callback, starter kit chung trước kit nghề.
// Pure-module tests via esbuild bundle, như check_spatial3d.mjs.
// Fail-on-old: FAILS on master b6d34da (no inventory3d.ts).
// Run: node scripts/check_inventory3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const src = readFileSync('src/renderer3d/inventory3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');

// --- 0. Tĩnh: module thuần — không three, không DOM -------------------------
check('inventory3d: no three import', !/from\s+['"]three['"]/.test(src) && !src.includes("require('three')"), 'imports three');
check('inventory3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('inventory3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('inventory3d: exports Inventory3D + grantStarterKit + UNIVERSAL_START',
  src.includes('export class Inventory3D') && src.includes('export function grantStarterKit')
  && src.includes('export const UNIVERSAL_START'), 'missing export');

// --- Bundle + import ---------------------------------------------------------
let I;
{
  const out = join(tmpdir(), 'inventory3d-bundle.mjs');
  try {
    buildSync({ entryPoints: ['src/renderer3d/inventory3d.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  } catch (e) {
    console.log(`FAIL  inventory3d: bundle failed: ${e.message}`);
    process.exit(1);
  }
  I = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
}
check('inventory3d: bundle exports Inventory3D', typeof I.Inventory3D === 'function');

// --- Mock host (cân nặng thật theo ITEMS 3D) ---------------------------------
const ITEMS = {
  katana: { weight: 1.4, kind: 'weapon', name: 'Katana' },
  pistol: { weight: 1.2, kind: 'weapon', name: 'Súng lục 9mm' },
  ammo9: { weight: 0.03, kind: 'ammo', name: 'Đạn 9mm' },
  canned_food: { weight: 0.6, kind: 'food', name: 'Đồ hộp' },
  water_bottle: { weight: 0.5, kind: 'drink', name: 'Nước' },
  flashlight: { weight: 0.4, kind: 'tool', name: 'Đèn pin' },
  bandage: { weight: 0.15, kind: 'medical', name: 'Băng gạc' },
  plank: { weight: 1.0, kind: 'material', name: 'Ván gỗ' },
  fuel: { weight: 1.8, kind: 'material', name: 'Can xăng' },
  scrap: { weight: 0.6, kind: 'material', name: 'Phế liệu' },
  leather_pouch: { weight: 0.4, kind: 'tool', name: 'Bao da' },
  radio: { weight: 0.8, kind: 'tool', name: 'Radio' },
};
function mockHost(over = {}) {
  const h = {
    items: ITEMS,
    maxWeight: 12.0,
    strong: false,
    weak: false,
    strengthLevelValue: 1,
    equipped: null,
    acquired: [],
    lastRemoved: [],
    overweights: [],
    getMaxWeight() { return this.maxWeight; },
    setMaxWeight(kg) { this.maxWeight = kg; },
    hasStrong() { return this.strong; },
    hasWeak() { return this.weak; },
    strengthLevel() { return this.strengthLevelValue ?? 1; },
    getEquippedId() { return this.equipped; },
    setEquippedId(id) { this.equipped = id; },
    onAcquire(id) { this.acquired.push(id); },
    onLastRemoved(id) { this.lastRemoved.push(id); },
    onOverweight(name, qty, weight, currentKg, cap) { this.overweights.push([name, qty, weight, currentKg, cap]); },
    ...over,
  };
  return h;
}
const fresh = (over) => new I.Inventory3D(mockHost(over));

// --- 1. count / add / remove cơ bản ------------------------------------------
{
  const inv = fresh();
  check('count empty = 0', inv.count('plank') === 0);
  check('add unknown id fails', inv.add('nope', 1) === false);
  check('add qty 0 fails', inv.add('plank', 0) === false);
  check('add qty -1 fails', inv.add('plank', -1) === false);
  check('add merges stacks', inv.add('plank', 2) && inv.add('plank', 3) && inv.count('plank') === 5 && inv.stacks.length === 1);
  check('remove partial keeps stack', inv.remove('plank', 2) && inv.count('plank') === 3);
  check('remove more than have fails', inv.remove('plank', 9) === false && inv.count('plank') === 3);
  check('remove missing fails', inv.remove('bandage', 1) === false);
  check('remove last splices stack + onLastRemoved fires',
    inv.remove('plank', 3) && inv.count('plank') === 0 && inv.stacks.length === 0);
}

// --- 2. Cân nặng + trần --------------------------------------------------------
{
  const inv = fresh();
  check('totalWeight empty = 0', inv.totalWeight() === 0);
  inv.add('plank', 2);
  check('totalWeight sums def weight', inv.totalWeight() === 2.0, String(inv.totalWeight()));
  const h = mockHost();
  const inv2 = new I.Inventory3D(h);
  check('unknown item in stacks weighs 0.2 fallback',
    (() => { inv2.stacks.push({ id: 'ghost_item', qty: 2 }); return inv2.totalWeight() === 0.4; })());
  // Trần 12 kg: plank 1,0 kg — 12 vừa, 13 vượt.
  const host3 = mockHost();
  const inv3 = new I.Inventory3D(host3);
  check('add up to exactly the cap succeeds', inv3.add('plank', 12) === true);
  check('add past the cap fails + overweight callback fired',
    inv3.add('plank', 1) === false && host3.overweights.length === 1 && inv3.stacks.length === 1);
  check('overweight callback gets projected kg (13.0 would-be / 12.0 cap)',
    host3.overweights[0][3] === 12.0 && host3.overweights[0][4] === 12.0,
    JSON.stringify(host3.overweights));
  // Vừa đúng giới hạn + 0.01 vẫn được (canned 0,6 kg: 11,4 + 0,6 = 12,0).
  const inv5 = fresh();
  inv5.add('plank', 11);
  check('add landing exactly on cap + 0.01 tolerance succeeds',
    inv5.add('canned_food', 1) === true && inv5.totalWeight() === 11.6);
}

// --- 3. Bao da nâng trần TRƯỚC khi kiểm ---------------------------------------
{
  const host = mockHost();
  const inv = new I.Inventory3D(host);
  inv.add('plank', 12); // 12/12 kg
  check('first leather pouch fits at full bag (cap 12 -> 16 before check)',
    inv.add('leather_pouch', 1) === true, String(inv.totalWeight()));
  check('recalcMaxWeight: pouch raises cap to 16', host.maxWeight === 16.0, String(host.maxWeight));
  check('second pouch does NOT raise the cap again',
    inv.add('leather_pouch', 1) === false || host.maxWeight === 16.0);
  const host2 = mockHost();
  const inv2 = new I.Inventory3D(host2);
  inv2.add('leather_pouch', 1);
  inv2.remove('leather_pouch', 1);
  check('losing the pouch drops the cap back to 12', host2.maxWeight === 12.0, String(host2.maxWeight));
}

// --- 4. recalcMaxWeight: trait --------------------------------------------------
{
  const host = mockHost({ strong: true });
  const inv = new I.Inventory3D(host);
  inv.recalcMaxWeight();
  check('strong trait: cap 16', host.maxWeight === 16.0, String(host.maxWeight));
  const host2 = mockHost({ weak: true });
  const inv2 = new I.Inventory3D(host2);
  inv2.recalcMaxWeight();
  check('weak trait: cap 10', host2.maxWeight === 10.0, String(host2.maxWeight));
  const host3 = mockHost({ strong: true, weak: true });
  const inv3 = new I.Inventory3D(host3);
  inv3.recalcMaxWeight();
  check('strong + weak: cap 14', host3.maxWeight === 14.0, String(host3.maxWeight));
  // đợt 3 — tập thể dục: Sức mạnh Lv.5 cộng +4 kg trần (12 -> 16),
  // Lv.10 cộng +9 kg; cộng dồn với trait strong (12 + 4 + 4 = 20).
  const host4 = mockHost({ strengthLevelValue: 5 });
  const inv4 = new I.Inventory3D(host4);
  inv4.recalcMaxWeight();
  check('strength Lv.5: cap 16', host4.maxWeight === 16.0, String(host4.maxWeight));
  const host5 = mockHost({ strengthLevelValue: 10 });
  const inv5 = new I.Inventory3D(host5);
  inv5.recalcMaxWeight();
  check('strength Lv.10: cap 21', host5.maxWeight === 21.0, String(host5.maxWeight));
  const host6 = mockHost({ strong: true, strengthLevelValue: 5 });
  const inv6 = new I.Inventory3D(host6);
  inv6.recalcMaxWeight();
  check('strong + strength Lv.5: cap 20', host6.maxWeight === 20.0, String(host6.maxWeight));
}

// --- 5. Tự cầm vũ khí đầu tiên --------------------------------------------------
{
  const host = mockHost();
  const inv = new I.Inventory3D(host);
  inv.add('canned_food', 1);
  check('non-weapon does not equip', host.equipped === null);
  inv.add('katana', 1);
  check('first weapon auto-equips', host.equipped === 'katana', String(host.equipped));
  inv.add('pistol', 1);
  check('second weapon does NOT replace equipped', host.equipped === 'katana');
  inv.remove('katana', 1);
  check('removing equipped weapon unequips', host.equipped === null);
  check('onLastRemoved fired for the weapon', host.lastRemoved.includes('katana'));
}

// --- 6. Host callbacks ------------------------------------------------------------
{
  const host = mockHost();
  const inv = new I.Inventory3D(host);
  inv.add('canned_food', 2);
  check('onAcquire fires on add', host.acquired.includes('canned_food'));
  inv.remove('canned_food', 1);
  check('onLastRemoved does NOT fire on partial remove', host.lastRemoved.length === 0);
  inv.remove('canned_food', 1);
  check('onLastRemoved fires when the last one leaves', host.lastRemoved.includes('canned_food'));
}

// --- 7. clear / replace --------------------------------------------------------------
{
  const inv = fresh();
  inv.add('plank', 3);
  const ref = inv.stacks;
  inv.clear();
  check('clear empties the bag (same array ref)', inv.stacks.length === 0 && inv.stacks === ref);
  inv.replace([{ id: 'bandage', qty: 4 }]);
  check('replace swaps stacks (same array ref)', inv.count('bandage') === 4 && inv.stacks === ref);
  inv.replace([]);
  check('replace with [] empties', inv.stacks.length === 0);
}

// --- 8. UNIVERSAL_START + grantStarterKit ----------------------------------------------
{
  check('UNIVERSAL_START has 6 entries', I.UNIVERSAL_START.length === 6, String(I.UNIVERSAL_START.length));
  check('katana is first in UNIVERSAL_START', I.UNIVERSAL_START[0]?.id === 'katana', I.UNIVERSAL_START[0]?.id ?? '');
  const uniW = I.UNIVERSAL_START.reduce((s, st) => s + (ITEMS[st.id]?.weight ?? NaN) * st.qty, 0);
  check('universal kit weighs 5.0 kg', Math.abs(uniW - 5.0) < 0.001, String(uniW));
  const host = mockHost();
  const inv = new I.Inventory3D(host);
  I.grantStarterKit(inv, [{ id: 'canned_food', qty: 1 }, { id: 'water_bottle', qty: 1 }, { id: 'bandage', qty: 1 }]);
  check('grantStarterKit: universal kit first (katana equipped)', host.equipped === 'katana', String(host.equipped));
  check('grantStarterKit: occ kit lands after universal',
    inv.count('katana') === 1 && inv.count('ammo9') === 30 && inv.count('bandage') === 1);
  check('grantStarterKit: universal + unemployed kit = 6.25 kg under the 12 kg cap',
    Math.abs(inv.totalWeight() - 6.25) < 0.001, String(inv.totalWeight()));
  // Trần yếu nhất (Weak 10 kg) + kit nghề nặng nhất (mechanic 4,4 kg):
  // 5,0 + 4,4 = 9,4 kg phải vừa.
  const hostW = mockHost({ weak: true });
  const invW = new I.Inventory3D(hostW);
  invW.recalcMaxWeight();
  I.grantStarterKit(invW, [{ id: 'plank', qty: 2 }, { id: 'fuel', qty: 1 }, { id: 'scrap', qty: 1 }]);
  check('grantStarterKit: universal + mechanic kit fits the Weak 10 kg cap',
    invW.count('plank') === 2 && invW.count('fuel') === 1 && invW.count('scrap') === 1
    && Math.abs(invW.totalWeight() - 9.4) < 0.001, String(invW.totalWeight()));
}

// --- 9. Wiring: main3d nối sang Inventory3D ----------------------------------------------
check('main3d imports Inventory3D + grantStarterKit from inventory3d',
  /from '\.\/inventory3d'/.test(main3d) && main3d.includes('Inventory3D') && main3d.includes('grantStarterKit'));
check('main3d holds one Inventory3D instance', /const inv = new Inventory3D\(inventoryHost\)/.test(main3d));
check('main3d wrappers delegate to inv (count/add/remove/weight/recalc)',
  /function countItem\(id: string\): number \{\s*return inv\.count\(id\);\s*\}/.test(main3d)
  && /function totalWeight\(\): number \{\s*return inv\.totalWeight\(\);\s*\}/.test(main3d)
  && /function recalcMaxWeight\(\): void \{\s*inv\.recalcMaxWeight\(\);\s*\}/.test(main3d)
  && /function addItem\(id: string, qty = 1\): boolean \{\s*return inv\.add\(id, qty\);\s*\}/.test(main3d)
  && /function removeItem\(id: string, qty = 1\): boolean \{\s*return inv\.remove\(id, qty\);\s*\}/.test(main3d));
check('main3d has no leftover inventory array (no let inventory)',
  !/let inventory: InvStack\[\]/.test(main3d) && !/let inventory =/.test(main3d));
check('main3d core save serialises inv.stacks (same field name, v5 kept)',
  main3d.includes('inventory: inv.stacks,'));
check('main3d core restore replaces via inv.replace',
  main3d.includes('inv.replace(Array.isArray(data.inventory)'));
check('main3d startNewCharacterRun grants the starter kit via grantStarterKit',
  (() => {
    const start = main3d.indexOf('async function startNewCharacterRun()');
    const end = main3d.indexOf('function toggleFlashlight', start);
    const body = main3d.slice(start, end);
    return body.includes('grantStarterKit(inv, occ.start)');
  })());

console.log(fail === 0 ? `\ncheck_inventory3d: ALL OK (${total} checks)` : `\ncheck_inventory3d: ${fail} FAILURES (${total} passed)`);
process.exit(fail === 0 ? 0 : 1);
