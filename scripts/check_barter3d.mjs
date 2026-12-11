// Đợt 5 loop5-barter — Trao đổi đồ với NPC đồng hành 3D: NPC đã
// chiêu mộ có túi đồ riêng theo nghề, [E] gần NPC mở modal 2 cột,
// định giá đạn > thuốc > đồ ăn > phế liệu, nút Trao đổi chỉ đổi
// được khi chênh lệch <= 20%, đổi xong trust +5, trust >= 60 mở
// khóa đồ hiếm, ép giá đủ 3 lần thì NPC từ chối đổi tới hết ngày
// game hôm sau, trust + túi NPC lưu vào save (save cũ mặc định).
// NPC chưa chiêu mộ vẫn [E] chiêu mộ như cũ.
// Pure-logic self-check (node, no browser): bundles the pure logic
// in src/renderer3d/barter3d.ts with esbuild and asserts pricing,
// fairness, trust, refusal, stock, save/load and the scene wiring
// in main3d.ts.
// Run: node scripts/check_barter3d.mjs
// Fail-on-old: FAILS on master b9c6aed (no barter3d.ts, no barter
// branch in main3d.ts at all).
import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'barter3d-bundle.mjs');
buildSync({
  entryPoints: ['src/renderer3d/barter3d.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const {
  BARTER3D,
  barterUnitValue,
  barterVerdict,
  executeBarter3D,
  freshNpcBarter3D,
  isNpcRefusing,
  maybeUnlockRare3D,
  npcBarterRoleForIndex,
  noteUnfairAttempt,
  rollNpcStock3D,
  serializeNpcBarter3D,
  deserializeNpcBarter3D,
  tryNpcInteract3D,
} = M;
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const barterSrc = readFileSync('src/renderer3d/barter3d.ts', 'utf8');
const indexSrc = readFileSync('index.html', 'utf8');
const checkAllSrc = readFileSync('scripts/check_all.mjs', 'utf8');

// Kind/weight lấy đúng ITEMS trong main3d.ts (đạn 9mm 0.03kg,
// kháng sinh 0.1kg, đồ hộp 0.6kg, phế liệu 0.6kg).
const valueOf = (id) => {
  const kw = {
    ammo9: ['ammo', 0.03], shells: ['ammo', 0.06],
    antibiotic: ['med', 0.1], painkillers: ['med', 0.1], bandage: ['med', 0.15],
    canned_food: ['food', 0.6], cooked_food: ['food', 0.5],
    water_bottle: ['water', 0.5], scrap: ['mat', 0.6], fuel: ['mat', 1.8],
    pistol: ['weapon', 1.2], skill_book: ['book', 0.5],
  }[id] ?? ['mat', 0.2];
  return barterUnitValue(id, kw[0], kw[1]);
};

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// --- Định giá: đạn > thuốc > đồ ăn > phế liệu ------------------------
check('pricing: ammo9 (20) > antibiotic (16)', valueOf('ammo9') > valueOf('antibiotic'), `${valueOf('ammo9')} vs ${valueOf('antibiotic')}`);
check('pricing: shells (30) > ammo9 (20)', valueOf('shells') > valueOf('ammo9'), `${valueOf('shells')} vs ${valueOf('ammo9')}`);
check('pricing: antibiotic (16) > canned_food (14)', valueOf('antibiotic') > valueOf('canned_food'), `${valueOf('antibiotic')} vs ${valueOf('canned_food')}`);
check('pricing: canned_food (14) > scrap (5)', valueOf('canned_food') > valueOf('scrap'), `${valueOf('canned_food')} vs ${valueOf('scrap')}`);
check('pricing: fuel (29) is pricey but scrap stays cheap', valueOf('fuel') > valueOf('canned_food') && valueOf('scrap') < 10, `${valueOf('fuel')}/${valueOf('scrap')}`);
check('pricing: pistol (92) is the most expensive common item', valueOf('pistol') > valueOf('shells') && valueOf('pistol') > valueOf('skill_book'), valueOf('pistol'));

// --- Ngang giá ±20% ------------------------------------------------------
check('fair: 100 vs 120 passes (16.7% diff)', barterVerdict([{ id: 'scrap', qty: 20 }], [{ id: 'ammo9', qty: 6 }], valueOf).ok === true
  || (() => {
    // 20 scrap = 100, 6 ammo9 = 120 -> diff 16.7% -> fair
    const v = barterVerdict([{ id: 'scrap', qty: 20 }], [{ id: 'ammo9', qty: 6 }], valueOf);
    return v.ok && Math.abs(v.diffRatio - 20 / 120) < 1e-9;
  })(), JSON.stringify(barterVerdict([{ id: 'scrap', qty: 20 }], [{ id: 'ammo9', qty: 6 }], valueOf)));
{
  const vExact = barterVerdict([{ id: 'scrap', qty: 25 }], [{ id: 'ammo9', qty: 6 }, { id: 'bandage', qty: 1 }], valueOf);
  // 25 scrap = 125, 6 ammo9 (120) + 1 bandage (9) = 129 -> diff 3.1% -> fair
  check('fair: near-equal values pass', vExact.ok, JSON.stringify(vExact));
  const vEdge = barterVerdict([{ id: 'canned_food', qty: 10 }], [{ id: 'ammo9', qty: 7 }], valueOf);
  // 10 canned = 140, 7 ammo9 = 140 -> 0% -> fair
  check('fair: exactly equal values pass', vEdge.ok && vEdge.diffRatio === 0, JSON.stringify(vEdge));
  const vBad = barterVerdict([{ id: 'scrap', qty: 10 }], [{ id: 'ammo9', qty: 6 }], valueOf);
  // 50 vs 120 -> 58% diff -> blocked
  check('unfair: 50 vs 120 blocked (>20%)', !vBad.ok && vBad.reason === 'unfair', JSON.stringify(vBad));
  const vEmpty = barterVerdict([], [{ id: 'ammo9', qty: 1 }], valueOf);
  check('empty player offer blocked', !vEmpty.ok && vEmpty.reason === 'empty', JSON.stringify(vEmpty));
  const vEmpty2 = barterVerdict([{ id: 'scrap', qty: 1 }], [], valueOf);
  check('empty npc offer blocked', !vEmpty2.ok && vEmpty2.reason === 'empty', JSON.stringify(vEmpty2));
}

// --- Túi NPC theo nghề ------------------------------------------------------
{
  const vet = rollNpcStock3D('veteran', lcg(11));
  check('veteran stock has ammo9 + shells', vet.some((s) => s.id === 'ammo9' && s.qty >= 6) && vet.some((s) => s.id === 'shells'), JSON.stringify(vet));
  const med = rollNpcStock3D('medic', lcg(22));
  check('medic stock has antibiotic + bandage', med.some((s) => s.id === 'antibiotic') && med.some((s) => s.id === 'bandage'), JSON.stringify(med));
  const mech = rollNpcStock3D('mechanic', lcg(33));
  check('mechanic stock has fuel + scrap', mech.some((s) => s.id === 'fuel') && mech.some((s) => s.id === 'scrap' && s.qty >= 4), JSON.stringify(mech));
  check('role mapping: 0 veteran / 1 medic / 2 mechanic',
    npcBarterRoleForIndex(0) === 'veteran' && npcBarterRoleForIndex(1) === 'medic' && npcBarterRoleForIndex(2) === 'mechanic',
    `${npcBarterRoleForIndex(0)}/${npcBarterRoleForIndex(1)}/${npcBarterRoleForIndex(2)}`);
}

// --- Đổi thành công: chuyển đồ + trust +5 -----------------------------------
{
  const npc = freshNpcBarter3D('veteran', lcg(44));
  const inv = [{ id: 'canned_food', qty: 10 }];
  // NPC stock cố định để tính toán chắc chắn: 6 ammo9 = 120.
  npc.stock = [{ id: 'ammo9', qty: 6 }, { id: 'scrap', qty: 2 }];
  // Người chơi đưa 9 đồ hộp = 126 vs 6 đạn = 120 -> chênh 4.8% -> fair.
  const r = executeBarter3D(inv, npc, [{ id: 'canned_food', qty: 9 }], [{ id: 'ammo9', qty: 6 }], 5, valueOf);
  check('fair trade succeeds', r.ok && r.reason === 'fair', JSON.stringify(r));
  check('fair trade moves items both ways',
    inv.some((s) => s.id === 'ammo9' && s.qty === 6) && inv.find((s) => s.id === 'canned_food')?.qty === 1
    && npc.stock.some((s) => s.id === 'canned_food' && s.qty === 9) && !npc.stock.some((s) => s.id === 'ammo9'),
    JSON.stringify({ inv, stock: npc.stock }));
  check('fair trade raises trust 20 -> 25', npc.trust === BARTER3D.startTrust + BARTER3D.trustGainPerTrade, npc.trust);
  check('trust caps at 100', (() => { const n2 = freshNpcBarter3D('medic', lcg(1)); n2.trust = 98; n2.stock = [{ id: 'bandage', qty: 5 }]; const iv = [{ id: 'canned_food', qty: 2 }]; executeBarter3D(iv, n2, [{ id: 'canned_food', qty: 2 }], [{ id: 'bandage', qty: 3 }], 5, valueOf); return n2.trust === 100; })(), 'trust over 100');
  const rMissing = executeBarter3D([{ id: 'scrap', qty: 1 }], (() => { const n3 = freshNpcBarter3D('medic', lcg(2)); n3.stock = [{ id: 'bandage', qty: 7 }]; return n3; })(), [{ id: 'canned_food', qty: 5 }], [{ id: 'bandage', qty: 7 }], 5, valueOf);
  check('trade fails when player lacks the offered item', !rMissing.ok && rMissing.reason === 'missing-player-item', JSON.stringify(rMissing));
}

// --- Ép giá: 3 lần -> từ chối tới hết ngày mai, trust -10 ------------------
{
  const npc = freshNpcBarter3D('medic', lcg(55));
  npc.stock = [{ id: 'ammo9', qty: 6 }];
  const inv = [{ id: 'scrap', qty: 30 }];
  // 1 scrap (5) vs 6 ammo9 (120): chênh 95% -> unfair, 3 lần.
  for (let i = 0; i < 2; i++) {
    const r = executeBarter3D(inv, npc, [{ id: 'scrap', qty: 1 }], [{ id: 'ammo9', qty: 6 }], 5, valueOf);
    check(`unfair attempt ${i + 1} recorded, not yet refused`, !r.ok && r.reason === 'unfair' && !isNpcRefusing(npc, 5) && npc.unfairAttempts === i + 1, JSON.stringify({ r, attempts: npc.unfairAttempts }));
  }
  const r3 = executeBarter3D(inv, npc, [{ id: 'scrap', qty: 1 }], [{ id: 'ammo9', qty: 6 }], 5, valueOf);
  check('3rd unfair attempt triggers refusal', !r3.ok && isNpcRefusing(npc, 5), JSON.stringify(r3));
  check('refusal costs 10 trust (20 -> 10)', npc.trust === 10, npc.trust);
  check('refused through the whole next day (day 6)', isNpcRefusing(npc, 6), `refusedUntilDay=${npc.refusedUntilDay}`);
  check('allowed again on day 7', !isNpcRefusing(npc, 7), `refusedUntilDay=${npc.refusedUntilDay}`);
  check('fair trade blocked while refused', !executeBarter3D(inv, npc, [{ id: 'scrap', qty: 20 }], [{ id: 'ammo9', qty: 1 }], 6, valueOf).ok, 'trade went through while refused');
  check('noteUnfairAttempt alone counts toward refusal', (() => {
    const n2 = freshNpcBarter3D('veteran', lcg(9));
    noteUnfairAttempt(n2, 3); noteUnfairAttempt(n2, 3);
    return n2.unfairAttempts === 2 && !isNpcRefusing(n2, 3) && noteUnfairAttempt(n2, 3) && isNpcRefusing(n2, 4);
  })(), 'direct noteUnfairAttempt failed');
}

// --- Đồ hiếm: trust >= 60 mở khóa 1 lần --------------------------------------
{
  const low = freshNpcBarter3D('veteran', lcg(66));
  low.trust = 59;
  check('no rare unlock below trust 60', !maybeUnlockRare3D(low, 'veteran', lcg(1)) && !low.stock.some((s) => s.id === 'skill_book'), JSON.stringify(low.stock));
  const high = freshNpcBarter3D('medic', lcg(77));
  high.trust = 60;
  check('rare unlock at trust 60 adds skill_book', maybeUnlockRare3D(high, 'medic', lcg(1)) && high.stock.some((s) => s.id === 'skill_book' && s.qty === 1), JSON.stringify(high.stock));
  check('rare unlock only once', !maybeUnlockRare3D(high, 'medic', lcg(1)), 'unlocked twice');
}

// --- Save / load ---------------------------------------------------------------
{
  const states = [freshNpcBarter3D('veteran', lcg(88)), freshNpcBarter3D('medic', lcg(89)), freshNpcBarter3D('mechanic', lcg(90))];
  states[0].trust = 73; states[0].refusedUntilDay = 9; states[1].stock = [{ id: 'antibiotic', qty: 3 }];
  const saved = serializeNpcBarter3D(states);
  const loaded = deserializeNpcBarter3D(saved, 3, lcg(1));
  check('save/load keeps trust + refused day', loaded[0].trust === 73 && loaded[0].refusedUntilDay === 9, JSON.stringify(loaded[0]));
  check('save/load keeps npc stock', loaded[1].stock.some((s) => s.id === 'antibiotic' && s.qty === 3), JSON.stringify(loaded[1].stock));
  const oldSave = deserializeNpcBarter3D(undefined, 3, lcg(2));
  check('old save (no field) defaults to trust 20 + fresh stock',
    oldSave.every((s) => s.trust === BARTER3D.startTrust && s.stock.length > 0), JSON.stringify(oldSave.map((s) => s.trust)));
  const broken = deserializeNpcBarter3D([{ trust: 50, stock: [{ id: 'not_a_real_item', qty: 5 }, { id: 'ammo9', qty: 4 }] }], 3, lcg(3));
  check('corrupt stock entry filtered, valid entry kept',
    broken[0].stock.some((s) => s.id === 'ammo9' && s.qty === 4) && !broken[0].stock.some((s) => s.id === 'not_a_real_item'),
    JSON.stringify(broken[0].stock));
  check('short save is padded to npc count', deserializeNpcBarter3D([], 3, lcg(4)).length === 3, 'not padded');
}

// --- Scene wiring (source greps) ----------------------------------------------
check('main3d: imports barter3d module', /from '\.\/barter3d'/.test(mainSrc), 'no barter3d import');
check('main3d: barter modal is in ALL_MODALS', /modalBarter/.test(mainSrc) && /ALL_MODALS = \[.*modalBarter/.test(mainSrc), 'modalBarter not registered');
check('main3d: [E] on recruited NPC opens barter modal', /openBarterModal\(ni\)/.test(mainSrc), 'no openBarterModal call in tryInteractE');
check('main3d: unrecruited NPC still recruits on [E]', /Đã chiêu mộ/.test(barterSrc) && /n\.recruited = true/.test(barterSrc), 'recruit path changed');
check('main3d: prompt shows barter for recruited NPC', /Trao đổi với/.test(barterSrc), 'no barter prompt');
check('main3d: prompt still shows recruit for unrecruited NPC', /Chiêu mộ/.test(barterSrc), 'no recruit prompt');
check('main3d: refused NPC shows refusal toast, no modal', /vẫn giận vụ ép giá/.test(barterSrc), 'no refusal toast');
check('S6b: npc entry lives in barter3d.ts (registerNpcInteracts), called at boot in main3d.ts',
  barterSrc.includes('export function registerNpcInteracts()') &&
  barterSrc.includes("id: 'npc', priority: 10") &&
  mainSrc.includes('registerNpcInteracts();') &&
  !mainSrc.includes('function tryNpcInteract('), '');
// --- S6b: tryNpcInteract3D with a mock host ---------------------------------
// The moved [E] action runs in node against a fake world: one NPC,
// one barter state, toast sink. No browser, no main3d.
{
  const makeWorld = (over = {}) => {
    const toasts = [];
    const state = { opened: null, chimed: 0, hud: 0 };
    const npc = { name: 'Anh Minh', x: 1, z: 0, yaw: 0, recruited: over.recruited ?? false, shootCd: 0, mesh: null };
    const bs = { trust: over.trust ?? 20, refusedUntilDay: over.refusedUntilDay ?? 0, unfairAttempts: 0, rareGiven: false, stock: [] };
    const host = {
      npcInReach: (_x, _z) => ('npc' in over ? over.npc : { npc, index: 0 }),
      barterState: (_i) => bs,
      openBarter: (i) => { state.opened = i; },
      chime: () => { state.chimed++; },
      toast: (m) => { toasts.push(m); },
      syncHud: () => { state.hud++; },
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: over.day ?? 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false,
      countItem: () => 0,
      npc: host,
    };
    return { toasts, npc, bs, host, ctx, state };
  };
  // Unrecruited NPC: recruits, chimes, toasts, syncs HUD.
  const w1 = makeWorld();
  check('S6b tryNpcInteract3D: unrecruited NPC recruits on [E]',
    tryNpcInteract3D(w1.ctx) === true && w1.npc.recruited === true &&
    w1.state.chimed === 1 && w1.state.hud === 1 &&
    w1.toasts.some((m) => m.includes('Đã chiêu mộ Anh Minh')), '');
  // Recruited NPC, not refusing: opens the barter modal.
  const w2 = makeWorld({ recruited: true });
  check('S6b tryNpcInteract3D: recruited NPC opens the barter modal',
    tryNpcInteract3D(w2.ctx) === true && w2.state.opened === 0, '');
  // Recruited NPC refusing until day 3 (today is day 2): refusal toast, no modal.
  const w3 = makeWorld({ recruited: true, refusedUntilDay: 3, day: 2 });
  check('S6b tryNpcInteract3D: refusing NPC shows the refusal toast, no modal',
    tryNpcInteract3D(w3.ctx) === true && w3.state.opened === null &&
    w3.toasts.some((m) => m.includes('vẫn giận vụ ép giá') && m.includes('ngày 4')), '');
  // Refusal expired (today is day 4): modal opens again.
  const w4 = makeWorld({ recruited: true, refusedUntilDay: 3, day: 4 });
  check('S6b tryNpcInteract3D: refusal expired -> barter modal opens',
    tryNpcInteract3D(w4.ctx) === true && w4.state.opened === 0, '');
  // No NPC near: nothing to do.
  const w5 = makeWorld({ npc: null });
  check('S6b tryNpcInteract3D: no NPC near -> false',
    tryNpcInteract3D(w5.ctx) === false, '');
  // No host (entry without ctx.npc): nothing to do.
  const w6 = makeWorld();
  check('S6b tryNpcInteract3D: no host -> false',
    tryNpcInteract3D({ ...w6.ctx, npc: undefined }) === false, '');
}
check('main3d: barter saved in saveGame', /npcBarter: serializeNpcBarter3D\(ctx\.npcBarter!\.states\(\)\)/.test(barterSrc), 'barter not saved');
check('main3d: barter restored on load', /deserializeNpcBarter3D\(data\.npcBarter/.test(barterSrc), 'barter not restored');
check('main3d: trade button wired to doBarterTrade', /btn-barter-trade.*doBarterTrade/.test(mainSrc), 'trade button not wired');
check('main3d: overweight trade is blocked', /Đổi xong túi sẽ quá nặng/.test(mainSrc), 'no weight guard on trade');
check('main3d: trade button disabled when one side is empty', /tradeBtn\.disabled = playerOffer\.length === 0/.test(mainSrc), 'trade button not gated');
check('index.html: barter modal exists with both columns', /id="modal-barter"/.test(indexSrc) && /barter-player-list/.test(indexSrc) && /barter-npc-list/.test(indexSrc) && /btn-barter-trade/.test(indexSrc), 'no barter modal in index.html');
check('check_all: barter check is registered', /check_barter3d\.mjs/.test(checkAllSrc), 'check not registered in check_all');

console.log(`\n${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
