// Quần áo & giáp chống cắn 3D check (loop12-A3): 4 slot Đầu/Thân/
// Tay/Chân, 7 món, roll đỡ theo vùng, độ bền + vá, giữ ấm / chống
// ướt, save field `clothing` (không bump v5). Pure-module tests via
// esbuild bundle (clothing3d.ts) + loot3d.ts wardrobe rolls + static
// wiring asserts trên main3d.ts / survival3d.ts / hidecraft3d.ts.
// Fail-on-old: FAILS on master 5990a20 (no clothing3d.ts, no 7 món,
// no hide_armor recipe, no `clothing` save field, no autotest clothing).
// Run: node scripts/check_clothing3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
const check = (name, cond, got = '') => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const combatSrc = readFileSync('src/renderer3d/combat3d.ts', 'utf8'); // S10b: bite roll sống ở đây
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const survSrc = readFileSync('src/renderer3d/survival3d.ts', 'utf8');
const hideSrc = readFileSync('src/renderer3d/hidecraft3d.ts', 'utf8');
const clothingSrc = readFileSync('src/renderer3d/clothing3d.ts', 'utf8');

async function bundle(entry, tag) {
  const out = join(tmpdir(), `${tag}-bundle.mjs`);
  try {
    buildSync({ entryPoints: [entry], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  } catch (e) {
    console.log(`FAIL  ${tag}: bundle failed: ${e.message}`);
    process.exit(1);
  }
  return import(pathToFileURL(out).href + `?v=${Date.now()}`);
}

const C = await bundle('src/renderer3d/clothing3d.ts', 'clothing3d');
const L = await bundle('src/renderer3d/loot3d.ts', 'loot3d-clothing');
const { rollContainerLoot } = L;

// --- 1. Bảng món: 7 món, đúng slot + số liệu brief -------------------------
const EXPECTED = {
  moto_helmet: { slot: 'head', block: 0.15, warmC: 1, wetBlock: 0.1, durabilityMax: 100, lootRate: 0.12 },
  winter_beanie: { slot: 'head', block: 0, warmC: 2, wetBlock: 0, durabilityMax: 60, lootRate: 0.15 },
  winter_jacket: { slot: 'torso', block: 0.25, warmC: 4, wetBlock: 0.2, durabilityMax: 80, lootRate: 0.15 },
  leather_jacket: { slot: 'torso', block: 0.35, warmC: 2, wetBlock: 0.3, durabilityMax: 100, lootRate: 0.12 },
  hide_armor: { slot: 'torso', block: 0.55, warmC: 2, wetBlock: 0.1, durabilityMax: 120, lootRate: 0 },
  work_gloves: { slot: 'hands', block: 0.2, warmC: 1, wetBlock: 0.1, durabilityMax: 60, lootRate: 0.1 },
  military_boots: { slot: 'feet', block: 0.3, warmC: 1, wetBlock: 0.3, durabilityMax: 100, lootRate: 0.1 },
};
check('CLOTHING3D has 7 items', Object.keys(C.CLOTHING3D).length === 7, String(Object.keys(C.CLOTHING3D).length));
for (const [id, e] of Object.entries(EXPECTED)) {
  const d = C.CLOTHING3D[id];
  check(`'${id}' exists`, !!d);
  if (!d) continue;
  check(`'${id}' slot ${e.slot}`, d.slot === e.slot, d.slot);
  check(`'${id}' block ${e.block}`, d.block === e.block, String(d.block));
  check(`'${id}' warm +${e.warmC}°C`, d.warmC === e.warmC, String(d.warmC));
  check(`'${id}' wetBlock ${e.wetBlock}`, d.wetBlock === e.wetBlock, String(d.wetBlock));
  check(`'${id}' durabilityMax ${e.durabilityMax}`, d.durabilityMax === e.durabilityMax, String(d.durabilityMax));
  check(`'${id}' lootRate ${e.lootRate}`, d.lootRate === e.lootRate, String(d.lootRate));
}
check('block wear: bite 20 / laceration 12 / scratch 6',
  C.CLOTHING_BLOCK_WEAR.bite === 20 && C.CLOTHING_BLOCK_WEAR.laceration === 12 && C.CLOTHING_BLOCK_WEAR.scratch === 6,
  JSON.stringify(C.CLOTHING_BLOCK_WEAR));
check('repair: +35 durability', C.CLOTHING_REPAIR_AMOUNT === 35, String(C.CLOTHING_REPAIR_AMOUNT));
check('repair costs 1 cloth + 1 thread', C.CLOTHING_REPAIR_CLOTH === 1 && C.CLOTHING_REPAIR_THREAD === 1);
check('helmet flat block 15%', C.HELMET_FLAT_BLOCK === 0.15, String(C.HELMET_FLAT_BLOCK));

// --- 2. Mặc / tháo ----------------------------------------------------------
{
  const w = C.freshClothing();
  check('fresh clothing: all slots empty', !w.head && !w.torso && !w.hands && !w.feet);
  check('wear helmet: no previous', C.wearClothing(w, 'moto_helmet') === null);
  check('helmet worn at max durability', w.head?.id === 'moto_helmet' && w.head?.durability === 100, JSON.stringify(w.head));
  check('wear beanie over helmet: returns old id', C.wearClothing(w, 'winter_beanie') === 'moto_helmet');
  check('beanie replaces helmet in slot', w.head?.id === 'winter_beanie' && w.head?.durability === 60);
  check('unwear returns the item', C.unwearClothing(w, 'head')?.id === 'winter_beanie' && w.head === null);
  check('wear unknown id: no-op', C.wearClothing(w, 'katana') === null && w.head === null);
  check('slotOf: hide_armor -> torso', C.clothingSlotOf('hide_armor') === 'torso');
  check('slotOf: unknown -> null', C.clothingSlotOf('katana') === null);
}

// --- 3. Roll đỡ theo vùng ----------------------------------------------------
{
  const w = C.freshClothing();
  C.wearClothing(w, 'hide_armor'); // torso 55%
  C.wearClothing(w, 'work_gloves'); // hands 20%
  C.wearClothing(w, 'military_boots'); // feet 30%
  // Torso dùng áo Thân, rng 0 đỡ, rng 0.99 trượt.
  check('torso blocked at rng 0', C.resolveClothingBlock(w, 'torso', 'bite', () => 0).blocked);
  check('torso not blocked at rng 0.99', !C.resolveClothingBlock(w, 'torso', 'bite', () => 0.99).blocked);
  check('torso block reports slot+item', (() => { const r = C.resolveClothingBlock(w, 'torso', 'bite', () => 0); return r.slot === 'torso' && r.itemId === 'hide_armor' && r.chance === 0.55; })());
  // Tay: có áo Thân thì dùng áo (55%), không dùng găng.
  check('arm uses torso item when worn', C.resolveClothingBlock(w, 'armL', 'bite', () => 0.5).blocked
    && C.resolveClothingBlock(w, 'armL', 'bite', () => 0).itemId === 'hide_armor');
  // Tay: tháo áo thì găng đỡ 20% (rng 0.1 đỡ, rng 0.5 trượt).
  C.unwearClothing(w, 'torso');
  check('arm falls back to gloves (rng 0.1 blocks 20%)', C.resolveClothingBlock(w, 'armR', 'bite', () => 0.1).blocked);
  check('arm gloves miss at rng 0.5', !C.resolveClothingBlock(w, 'armR', 'bite', () => 0.5).blocked);
  check('arm fallback reports hands slot', C.resolveClothingBlock(w, 'armR', 'bite', () => 0).slot === 'hands');
  // Chân: ủng 30%.
  check('leg uses boots 30%', C.resolveClothingBlock(w, 'legL', 'bite', () => 0.29).blocked
    && !C.resolveClothingBlock(w, 'legL', 'bite', () => 0.31).blocked);
  // Không có món che vùng đó: chance 0, không đỡ.
  const bare = C.freshClothing();
  const r = C.resolveClothingBlock(bare, 'torso', 'bite', () => 0);
  check('bare torso: chance 0, no block', !r.blocked && r.chance === 0, JSON.stringify(r));
  // Mũ len (block 0) không đỡ; mũ bảo hiểm roll phụ 15% mọi vùng.
  C.wearClothing(bare, 'winter_beanie');
  check('beanie (block 0) never blocks', !C.resolveClothingBlock(bare, 'torso', 'bite', () => 0).blocked);
  C.wearClothing(bare, 'moto_helmet');
  check('helmet flat roll blocks any part at rng 0.1', C.resolveClothingBlock(bare, 'legR', 'bite', () => 0.1).blocked);
  check('helmet flat roll misses at rng 0.2', !C.resolveClothingBlock(bare, 'legR', 'bite', () => 0.2).blocked);
}

// --- 4. Độ bền + vá ----------------------------------------------------------
{
  const w = C.freshClothing();
  C.wearClothing(w, 'hide_armor'); // 120
  check('bite wear -20', C.damageClothingItem(w, 'torso', 'bite') === 'ok' && w.torso.durability === 100, String(w.torso?.durability));
  check('laceration wear -12', C.damageClothingItem(w, 'torso', 'laceration') === 'ok' && w.torso.durability === 88, String(w.torso?.durability));
  check('scratch wear -6', C.damageClothingItem(w, 'torso', 'scratch') === 'ok' && w.torso.durability === 82, String(w.torso?.durability));
  const repaired = C.repairClothingItem(w, 'torso');
  check('repair +35 (82 -> 117)', repaired === 117, String(repaired));
  check('repair caps at max 120', C.repairClothingItem(w, 'torso') === 120, String(w.torso?.durability));
  check('repair at full durability: null (no waste)', C.repairClothingItem(w, 'torso') === null);
  check('repair empty slot: null', C.repairClothingItem(w, 'head') === null);
  // Món mỏng rách hỏng khi độ bền về 0.
  const thin = C.freshClothing();
  C.wearClothing(thin, 'winter_beanie'); // 60
  for (let i = 0; i < 9; i++) C.damageClothingItem(thin, 'head', 'scratch'); // 60 - 54 = 6
  check('beanie at 6 durability after 9 scratches', thin.head?.durability === 6, String(thin.head?.durability));
  check('10th scratch breaks it (broke + slot cleared)', C.damageClothingItem(thin, 'head', 'scratch') === 'broke' && thin.head === null);
}

// --- 5. Ấm / ướt -------------------------------------------------------------
{
  const w = C.freshClothing();
  check('bare: warm 0, wet 0', C.clothingWarmBonusC(w) === 0 && C.clothingWetBlock(w) === 0);
  C.wearClothing(w, 'moto_helmet');
  C.wearClothing(w, 'winter_jacket');
  C.wearClothing(w, 'work_gloves');
  C.wearClothing(w, 'military_boots');
  check('warm sums: 1+4+1+1 = 7°C', C.clothingWarmBonusC(w) === 7, String(C.clothingWarmBonusC(w)));
  check('wet takes max: 0.3 (boots)', C.clothingWetBlock(w) === 0.3, String(C.clothingWetBlock(w)));
  C.wearClothing(w, 'hide_armor');
  check('swap to hide_armor: warm 1+2+1+1 = 5°C', C.clothingWarmBonusC(w) === 5, String(C.clothingWarmBonusC(w)));
}

// --- 6. Save parse / serialise (không bump v5) -------------------------------
{
  const w = C.freshClothing();
  C.wearClothing(w, 'hide_armor');
  w.torso.durability = 100;
  C.wearClothing(w, 'military_boots');
  const saved = C.serializeClothingSave(w);
  check('serialize keeps id + durability', saved.torso?.id === 'hide_armor' && saved.torso?.durability === 100 && saved.feet?.id === 'military_boots');
  const back = C.parseClothingSave(saved);
  check('parse round-trips', back.torso?.id === 'hide_armor' && back.torso?.durability === 100 && back.feet?.id === 'military_boots');
  check('old save (no field): empty', (() => { const p = C.parseClothingSave(undefined); return !p.head && !p.torso && !p.hands && !p.feet; })());
  check('old save (null): empty', (() => { const p = C.parseClothingSave(null); return !p.head && !p.torso; })());
  check('junk id dropped', C.parseClothingSave({ torso: { id: 'katana', durability: 50 } }).torso === null);
  check('wrong slot dropped (boots in head)', C.parseClothingSave({ head: { id: 'military_boots', durability: 50 } }).head === null);
  check('durability clamped to max', C.parseClothingSave({ torso: { id: 'hide_armor', durability: 999 } }).torso?.durability === 120);
  check('durability clamped to min 1', C.parseClothingSave({ torso: { id: 'hide_armor', durability: 0 } }).torso?.durability === 1);
  check('non-number durability dropped', C.parseClothingSave({ torso: { id: 'hide_armor', durability: 'x' } }).torso === null);
  check('array save dropped', (() => { const p = C.parseClothingSave([]); return !p.torso; })());
}

// --- 7. Loot: tủ quần áo roll quần áo, giáp da chỉ chế -----------------------
{
  const rng32 = (seed) => {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const N = 20000;
  const counts = {};
  const rng = rng32(20261208);
  for (let i = 0; i < N; i++) {
    for (const st of rollContainerLoot('wardrobe', false, rng)) counts[st.id] = (counts[st.id] ?? 0) + st.qty;
  }
  for (const id of ['moto_helmet', 'winter_beanie', 'winter_jacket', 'leather_jacket', 'work_gloves', 'military_boots']) {
    check(`loot: wardrobe rolls '${id}'`, (counts[id] ?? 0) > 0, String(counts[id] ?? 0));
  }
  check('loot: hide_armor is craft-only (never looted)', (counts.hide_armor ?? 0) === 0, String(counts.hide_armor ?? 0));
  // Tủ khác (kệ) vẫn có thể roll đồ chung nhưng KHÔNG có roll tủ
  // quần áo — kiểm bằng tỉ lệ: wardrobe phải ra quần áo thường xuyên hơn.
  const countsShelf = {};
  const rng2 = rng32(99);
  for (let i = 0; i < N; i++) {
    for (const st of rollContainerLoot('shelf', false, rng2)) countsShelf[st.id] = (countsShelf[st.id] ?? 0) + st.qty;
  }
  check('loot: wardrobe yields clothing more often than shelf',
    (counts.winter_jacket ?? 0) > (countsShelf.winter_jacket ?? 0) * 5,
    `${counts.winter_jacket ?? 0} vs ${countsShelf.winter_jacket ?? 0}`);
}

// --- 8. Wiring tĩnh -----------------------------------------------------------
check('main3d imports clothing3d', main3d.includes("from './clothing3d'"));
check('main3d: clothingWorn state exists', main3d.includes('let clothingWorn: ClothingWorn = freshClothing()'));
check('main3d: 7 clothing ITEMS entries', ['moto_helmet', 'winter_beanie', 'winter_jacket', 'leather_jacket', 'hide_armor', 'work_gloves', 'military_boots'].every((id) => main3d.includes(`id: '${id}'`)));
check('main3d: toggleClothing + repairClothing exist', main3d.includes('function toggleClothing') && main3d.includes('function repairClothing'));
check('main3d: inventory use branches to clothing', main3d.includes('isClothingId(id)') && main3d.includes('toggleClothing(id)'));
check('main3d: modal has Mặc/Tháo + Vá buttons', main3d.includes("data-repair=") && main3d.includes("Vá (+35)"));
check('combat3d: bite path rolls clothing block before damage (S10b)', combatSrc.includes('resolveClothingBlock(h.worn(), hit.wound.part, hit.wound.type'));
check('combat3d: blocked bite removes wound + clears knox (S10b)', combatSrc.includes('med.wounds = med.wounds.filter') && combatSrc.includes('if (hit.knoxInfected) med.knox = null'));
check('combat3d: blocked bite damages durability (S10b)', combatSrc.includes('damageClothingItem(h.worn(), block.slot, hit.wound.type)'));
check('combat3d: broken item removed from bag + model refreshed (S10b)', combatSrc.includes('h.onClothingBroke(block.itemId!)') && main3d.includes('removeItem(itemId, 1)') && main3d.includes('refreshPlayerClothing()'));
check('main3d: bite conditions kept (!debugFlags.god, floor 0) (S11: debugFlags)', main3d.includes('!debugFlags.god && !drivingVehicle && playerFloor === 0'));
check('combat3d: leather_vest passive 30% untouched (S10b)', combatSrc.includes("biteDamageWithVest(zb.kind === 'brute' ? 20 : 10, h.countItem('leather_vest') > 0)"));
check('main3d: warm/wet wired into survival tick', main3d.includes('clothingWetBlock(clothingWorn)') && main3d.includes('clothingWarmBonusC(clothingWorn)'));
check('main3d: raincoat still caps wet block (max, not sum)', main3d.includes('Math.max(countItem(\'raincoat\')'));
check('main3d: save has optional clothing field, v stays 5', clothingSrc.includes('clothing: serializeClothingSave(ctx.clothing!.worn())') && main3d.includes('v: 5,'));
check('main3d: load restores clothing + refreshes model', clothingSrc.includes('parseClothingSave(data.clothing)') && clothingSrc.includes('refreshClothing()'));
check('main3d: new character resets clothing', main3d.includes('clothingWorn = freshClothing()'));
check('main3d: dropping a worn item unwears it', main3d.includes('if (clothingWorn[slot]?.id === id)'));
check('main3d: refreshPlayerClothing draws on the A1 rig', main3d.includes('function refreshPlayerClothing') && main3d.includes('playerRig.hips'));
// UI đợt 1: đồ đang mặc không còn là dòng chữ HUD mà là ô moodle 'worn'
// (icon 👕 + tên từng món + độ bền trong mô tả).
check('main3d: moodle badge shows worn clothing + durability',
  main3d.includes("'worn', '👕', 'Đang mặc'") && main3d.includes('durability}/${CLOTHING3D[w.id].durabilityMax}'));
check('main3d: [H] still opens the medical modal (not touched)', main3d.includes("if (e.code === kb().health && !typingInField) { openHealthModal(); return; }") && main3d.includes('function openHealthModal(): void') && main3d.includes('toggleModal(modalHealth, renderHealthModal)'));
check('survival3d: warmBonusC param added to targetTemp', survSrc.includes('warmBonusC = 0') && survSrc.includes('+ warmBonusC'));
check('hidecraft: hide_armor recipe 2 deer_hide + 2 sinew + 1 thread', hideSrc.includes("id: 'hide_armor'") && hideSrc.includes("{ id: 'deer_hide', qty: 2 }], [{ id: 'sinew', qty: 2 }], [{ id: 'thread', qty: 1 }]"));
check('hidecraft: hide_armor needs Crafting 3', hideSrc.includes("id: 'hide_armor'") && /id: 'hide_armor',[\s\S]{0,400}?skillLevel: 3/.test(hideSrc));
check('loot3d: wardrobe rolls the 6 lootable clothing items', lootSrc.includes("push('moto_helmet', 1)") && lootSrc.includes("push('military_boots', 1)"));
check('loot3d: no hide_armor in the loot table', !lootSrc.includes("push('hide_armor'"));
check('check_all registers this check', readFileSync('scripts/check_all.mjs', 'utf8').includes('check_clothing3d.mjs'));

console.log(fail === 0 ? '\ncheck_clothing3d: ALL OK' : `\ncheck_clothing3d: ${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
