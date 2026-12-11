// Danh tiếng với NPC 3D (đợt 2 vòng lặp): trust (0-100) chính là
// điểm danh tiếng — bậc Thù địch <10 / Xa lạ 10-39 / Quen 40-59 /
// Tin cậy 60-79 / Thân thiết 80+. Giá barter: trả thiếu được nới
// dung sai 20% -> 25% / 30% / 35% theo bậc (trả thừa vẫn 20%).
// Thù địch thì NPC từ chối đổi đồ. Đổi hào phóng (đưa hơn nhận
// >=10%) +3 trust thêm. Nhiệm vụ radio: xong +5, quá hạn -5 cho
// mọi NPC. NPC Thân thiết đã chiêu mộ: nhiệm vụ có thêm quà cảm
// ơn + xả đạn cứu khi người chơi bị >=3 zombie vây trong 10m
// (cooldown 1 giờ game, lưu save ở key `repRescueAt`).
// Runtime test qua esbuild bundle (pattern check_power3d.mjs) +
// static wiring asserts trên main3d.ts / save3d.
// Fail-on-old: FAILS on master f33d673 (no REP3D / repTierForTrust).
// Run: node scripts/check_reputation3d.mjs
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

const out = join(tmpdir(), 'check-reputation3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-reputation3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const {
  BARTER3D, REP3D, REP_TIERS, repTierForTrust, repPriceFactor, isNpcHostile,
  isNpcRefusing, barterVerdict, executeBarter3D, freshNpcBarter3D,
  noteQuestCompleted, noteQuestExpired, repQuestBonusEligible, REP_QUEST_BONUS,
  shouldRepRescue, serializeNpcBarter3D, deserializeNpcBarter3D,
  registerNpcBarterSave, tryNpcInteract3D,
  assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys,
} = m;

const src = readFileSync('src/renderer3d/barter3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// Định giá mock (khớp barterUnitValue thật với cân nặng chuẩn:
// scrap 4 + 0.5kg*2 = 5, ammo9 20, canned_food 13, bandage 9).
const valueOf = (id) => ({ scrap: 5, ammo9: 20, canned_food: 13, bandage: 9 }[id] ?? 10);
const lcg = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('barter3d: no three import', !/from\s+['"]three['"]/.test(src), 'imports three');
check('barter3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('barter3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('barter3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');

// --- 1. Bậc danh tiếng theo trust ----------------------------------------
check('tiers: 5 tiers in order', REP_TIERS.map((t) => t.id).join(',') === 'hostile,stranger,acquaintance,trusted,close', JSON.stringify(REP_TIERS.map((t) => t.id)));
check('tier: trust 0 -> hostile', repTierForTrust(0).id === 'hostile', repTierForTrust(0).id);
check('tier: trust 9 -> hostile', repTierForTrust(9).id === 'hostile', repTierForTrust(9).id);
check('tier: trust 10 -> stranger', repTierForTrust(10).id === 'stranger', repTierForTrust(10).id);
check('tier: trust 20 (start) -> stranger', repTierForTrust(BARTER3D.startTrust).id === 'stranger', repTierForTrust(20).id);
check('tier: trust 39 -> stranger', repTierForTrust(39).id === 'stranger', repTierForTrust(39).id);
check('tier: trust 40 -> acquaintance', repTierForTrust(40).id === 'acquaintance', repTierForTrust(40).id);
check('tier: trust 59 -> acquaintance', repTierForTrust(59).id === 'acquaintance', repTierForTrust(59).id);
check('tier: trust 60 (rare unlock) -> trusted', repTierForTrust(60).id === 'trusted', repTierForTrust(60).id);
check('tier: trust 79 -> trusted', repTierForTrust(79).id === 'trusted', repTierForTrust(79).id);
check('tier: trust 80 -> close', repTierForTrust(80).id === 'close', repTierForTrust(80).id);
check('tier: trust 100 -> close', repTierForTrust(100).id === 'close', repTierForTrust(100).id);
check('tier: clamp below 0 -> hostile', repTierForTrust(-5).id === 'hostile', repTierForTrust(-5).id);
check('tier: clamp above 100 -> close', repTierForTrust(150).id === 'close', repTierForTrust(150).id);
check('tier: labels VN', REP_TIERS.map((t) => t.label).join(',') === 'Thù địch,Xa lạ,Quen,Tin cậy,Thân thiết', JSON.stringify(REP_TIERS.map((t) => t.label)));
check('price factors: 1 / 1 / 1.05 / 1.1 / 1.15', REP_TIERS.map((t) => t.priceFactor).join(',') === '1,1,1.05,1.1,1.15', JSON.stringify(REP_TIERS.map((t) => t.priceFactor)));
check('repPriceFactor: 20->1, 40->1.05, 60->1.1, 80->1.15',
  repPriceFactor(20) === 1 && repPriceFactor(40) === 1.05 && repPriceFactor(60) === 1.1 && repPriceFactor(80) === 1.15,
  `${repPriceFactor(20)}/${repPriceFactor(40)}/${repPriceFactor(60)}/${repPriceFactor(80)}`);
check('isNpcHostile: 9 true / 10 false',
  isNpcHostile({ trust: 9 }) === true && isNpcHostile({ trust: 10 }) === false,
  `${isNpcHostile({ trust: 9 })}/${isNpcHostile({ trust: 10 })}`);

// --- 2. Giá barter theo bậc (dung sai trả thiếu) --------------------------
{
  // 75 vs 100: chênh 25% — factor 1 chặn, factor 1.05 (Quen) cho qua.
  const v0 = barterVerdict([{ id: 'scrap', qty: 15 }], [{ id: 'ammo9', qty: 5 }], valueOf, 1);
  check('verdict: 75 vs 100, factor 1 -> unfair (25% > 20%)', !v0.ok && v0.reason === 'unfair' && v0.allowedDiff === 0.2, JSON.stringify(v0));
  const v1 = barterVerdict([{ id: 'scrap', qty: 15 }], [{ id: 'ammo9', qty: 5 }], valueOf, 1.05);
  check('verdict: 75 vs 100, factor 1.05 -> fair (allowed 25%)', v1.ok && v1.allowedDiff === 0.25, JSON.stringify(v1));
  // 65 vs 100: chênh 35% — Tin cậy (1.1, allowed 30%) vẫn chặn.
  const v2 = barterVerdict([{ id: 'scrap', qty: 13 }], [{ id: 'ammo9', qty: 5 }], valueOf, 1.1);
  check('verdict: 65 vs 100, factor 1.1 -> unfair (35% > 30%)', !v2.ok && v2.allowedDiff === 0.3, JSON.stringify(v2));
  // 70 vs 100: chênh 30% — Tin cậy cho qua đúng biên.
  const v3 = barterVerdict([{ id: 'scrap', qty: 14 }], [{ id: 'ammo9', qty: 5 }], valueOf, 1.1);
  check('verdict: 70 vs 100, factor 1.1 -> fair (30% <= 30%)', v3.ok && v3.allowedDiff === 0.3, JSON.stringify(v3));
  // 60 vs 100: chênh 40% — Thân thiết (1.15, allowed 35%) vẫn chặn.
  const v4 = barterVerdict([{ id: 'scrap', qty: 12 }], [{ id: 'ammo9', qty: 5 }], valueOf, 1.15);
  check('verdict: 60 vs 100, factor 1.15 -> unfair (40% > 35%)', !v4.ok && v4.allowedDiff === 0.35, JSON.stringify(v4));
  // 65 vs 100: chênh 35% — Thân thiết cho qua đúng biên.
  const v5 = barterVerdict([{ id: 'scrap', qty: 13 }], [{ id: 'ammo9', qty: 5 }], valueOf, 1.15);
  check('verdict: 65 vs 100, factor 1.15 -> fair (35% <= 35%)', v5.ok && v5.allowedDiff === 0.35, JSON.stringify(v5));
  // Trả thừa: dung sai vẫn 20% dù factor cao.
  const v6 = barterVerdict([{ id: 'ammo9', qty: 6 }], [{ id: 'scrap', qty: 20 }], valueOf, 1.15);
  // 120 vs 100 -> diff 16.7% -> fair, allowed vẫn 0.2
  check('verdict: overpay 120 vs 100, factor 1.15 -> fair, allowed stays 0.2', v6.ok && v6.allowedDiff === 0.2, JSON.stringify(v6));
  const v7 = barterVerdict([{ id: 'ammo9', qty: 7 }], [{ id: 'scrap', qty: 20 }], valueOf, 1.15);
  // 140 vs 100 -> diff 28.6% > 20% -> chặn dù Thân thiết
  check('verdict: overpay 140 vs 100, factor 1.15 -> unfair (28.6% > 20%)', !v7.ok && v7.allowedDiff === 0.2, JSON.stringify(v7));
  // Mặc định repFactor = 1: hành vi cũ giữ nguyên.
  const v8 = barterVerdict([{ id: 'scrap', qty: 20 }], [{ id: 'ammo9', qty: 6 }], valueOf);
  check('verdict: default factor 1, 100 vs 120 fair (16.7%)', v8.ok && Math.abs(v8.diffRatio - 20 / 120) < 1e-9, JSON.stringify(v8));
}

// --- 3. Đổi hào phóng + thù địch ------------------------------------------
{
  const npc = freshNpcBarter3D('veteran', lcg(44));
  npc.stock = [{ id: 'ammo9', qty: 6 }];
  const inv = [{ id: 'canned_food', qty: 10 }];
  // Đổi ngang giá: 10 canned (130) vs 6 ammo9 (120) — trả thừa 8.3%, không hào phóng.
  const r1 = executeBarter3D(inv, npc, [{ id: 'canned_food', qty: 10 }], [{ id: 'ammo9', qty: 6 }], 1, valueOf, 1);
  check('trade: fair swap ok, trust +5, not generous', r1.ok && r1.generous === false && npc.trust === 25, JSON.stringify({ ok: r1.ok, generous: r1.generous, trust: npc.trust }));
  // Hào phóng: đưa 130 lấy 100 (trả thừa 30%... vượt dung sai 20% -> bị chặn!). Dùng 110 vs 100:
  // 10 canned (130) vs 5 ammo9 (100): diff 23% -> chặn. Lấy combo khác:
  // đưa 11 scrap... dùng canned 9 (117) vs ammo9 5 (100): diff 14.5% fair, thừa 17% -> hào phóng.
  npc.stock = [{ id: 'ammo9', qty: 5 }];
  const inv2 = [{ id: 'canned_food', qty: 9 }];
  const trustBefore = npc.trust;
  const r2 = executeBarter3D(inv2, npc, [{ id: 'canned_food', qty: 9 }], [{ id: 'ammo9', qty: 5 }], 1, valueOf, 1);
  check('trade: generous overpay +3 extra (trust +8)', r2.ok && r2.generous === true && npc.trust === trustBefore + 8, JSON.stringify({ ok: r2.ok, generous: r2.generous, trust: npc.trust }));
  // Hào phóng vẫn chạm được ở bậc Thân thiết (dung sai trả thừa không đổi).
  npc.trust = 85;
  npc.stock = [{ id: 'ammo9', qty: 5 }];
  const inv3 = [{ id: 'canned_food', qty: 9 }];
  const r3 = executeBarter3D(inv3, npc, [{ id: 'canned_food', qty: 9 }], [{ id: 'ammo9', qty: 5 }], 1, valueOf, 1.15);
  check('trade: generous still reachable at close tier', r3.ok && r3.generous === true && npc.trust === 93, JSON.stringify({ ok: r3.ok, generous: r3.generous, trust: npc.trust }));
  // Thù địch: từ chối thẳng, không trừ đồ, không ghi ép giá.
  npc.trust = 5;
  npc.stock = [{ id: 'ammo9', qty: 6 }];
  const inv4 = [{ id: 'canned_food', qty: 10 }];
  const unfairBefore = npc.unfairAttempts;
  const r4 = executeBarter3D(inv4, npc, [{ id: 'canned_food', qty: 10 }], [{ id: 'ammo9', qty: 6 }], 1, valueOf, 1);
  check('trade: hostile NPC refuses (reason hostile)', !r4.ok && r4.reason === 'hostile', JSON.stringify(r4));
  check('trade: hostile refusal does not count unfair attempt', npc.unfairAttempts === unfairBefore && inv4[0].qty === 10, `${npc.unfairAttempts}/${inv4[0].qty}`);
  // Thù địch vẫn chặn cả khi đang bị từ chối vì ép giá? refused thắng trước (thứ tự guard).
  npc.refusedUntilDay = 3;
  const r5 = executeBarter3D(inv4, npc, [{ id: 'canned_food', qty: 10 }], [{ id: 'ammo9', qty: 6 }], 2, valueOf, 1);
  check('trade: refused guard runs before hostile', !r5.ok && r5.reason === 'refused', JSON.stringify(r5));
}

// --- 4. Nhiệm vụ radio: +5 xong / -5 quá hạn ----------------------------
{
  const a = freshNpcBarter3D('veteran', lcg(1));
  const b = freshNpcBarter3D('medic', lcg(2));
  a.trust = 20; b.trust = 97;
  noteQuestCompleted(a); noteQuestCompleted(b);
  check('quest done: +5 each, cap 100', a.trust === 25 && b.trust === 100, `${a.trust}/${b.trust}`);
  noteQuestExpired(a); noteQuestExpired(b);
  check('quest expired: -5 each', a.trust === 20 && b.trust === 95, `${a.trust}/${b.trust}`);
  a.trust = 3;
  noteQuestExpired(a);
  check('quest expired: floor 0', a.trust === 0, `${a.trust}`);
}

// --- 5. Quà nhiệm vụ theo danh tiếng --------------------------------------
check('quest bonus: 2 ammo9 + 1 canned_food', JSON.stringify(REP_QUEST_BONUS) === JSON.stringify([{ id: 'ammo9', qty: 2 }, { id: 'canned_food', qty: 1 }]), JSON.stringify(REP_QUEST_BONUS));
check('quest bonus eligible: close+recruited only',
  repQuestBonusEligible([{ trust: 85, recruited: true }]) === true
  && repQuestBonusEligible([{ trust: 85, recruited: false }]) === false
  && repQuestBonusEligible([{ trust: 79, recruited: true }]) === false
  && repQuestBonusEligible([{ trust: 20, recruited: true }, { trust: 90, recruited: true }]) === true
  && repQuestBonusEligible([]) === false,
  'eligibility mismatch');

// --- 6. Cứu viện -----------------------------------------------------------
{
  const close = [{ trust: 85, recruited: true }, { trust: 20, recruited: true }];
  check('rescue: picks first close recruited NPC', shouldRepRescue(close, 5, 1000, 0) === 0, `${shouldRepRescue(close, 5, 1000, 0)}`);
  check('rescue: skips unrecruited close NPC, picks next',
    shouldRepRescue([{ trust: 90, recruited: false }, { trust: 82, recruited: true }], 5, 1000, 0) === 1,
    `${shouldRepRescue([{ trust: 90, recruited: false }, { trust: 82, recruited: true }], 5, 1000, 0)}`);
  check('rescue: <3 zombies -> -1', shouldRepRescue(close, 2, 1000, 0) === -1, `${shouldRepRescue(close, 2, 1000, 0)}`);
  check('rescue: exactly 3 zombies -> fires', shouldRepRescue(close, 3, 1000, 0) === 0, `${shouldRepRescue(close, 3, 1000, 0)}`);
  check('rescue: no close NPC -> -1', shouldRepRescue([{ trust: 79, recruited: true }], 9, 1000, 0) === -1, `${shouldRepRescue([{ trust: 79, recruited: true }], 9, 1000, 0)}`);
  check('rescue: cooldown 60min blocks (59min later)', shouldRepRescue(close, 9, 1059, 1000) === -1, `${shouldRepRescue(close, 9, 1059, 1000)}`);
  check('rescue: cooldown passes at exactly 60min', shouldRepRescue(close, 9, 1060, 1000) === 0, `${shouldRepRescue(close, 9, 1060, 1000)}`);
  check('rescue: constants sane', REP3D.rescueMinZombies === 3 && REP3D.rescueRadius === 10 && REP3D.rescueCooldownMin === 60 && REP3D.rescueDamage === 32,
    `${REP3D.rescueMinZombies}/${REP3D.rescueRadius}/${REP3D.rescueCooldownMin}/${REP3D.rescueDamage}`);
}

// --- 7. [E] NPC: thù địch không mở modal ----------------------------------
{
  const toasts = [];
  const opened = [];
  const mkCtx = (trust, recruited) => ({
    px: 0, pz: 0, day: 1,
    npc: {
      npcInReach: () => ({ npc: { name: 'Anh Minh', x: 1, z: 0, recruited }, index: 0 }),
      barterState: () => ({ trust, refusedUntilDay: 0, unfairAttempts: 0, rareGiven: false, stock: [] }),
      openBarter: (ni) => { opened.push(ni); },
      chime: () => {},
      toast: (msg) => toasts.push(msg),
      syncHud: () => {},
    },
  });
  const hostile = tryNpcInteract3D(mkCtx(5, true));
  check('interact: hostile NPC -> handled, no modal', hostile === true && opened.length === 0 && toasts.some((t) => /kẻ thù/.test(t)), JSON.stringify({ opened, toasts }));
  const friendly = tryNpcInteract3D(mkCtx(50, true));
  check('interact: friendly NPC -> opens barter', friendly === true && opened.length === 1 && opened[0] === 0, JSON.stringify({ opened }));
}

// --- 8. Save: trust đã lưu sẵn + repRescueAt ------------------------------
{
  registerNpcBarterSave();
  check('save: fragment npcBarter registered', saveFragmentIds().includes('npcBarter'), JSON.stringify(saveFragmentIds()));
  check('save: key repRescueAt registered after npcBarter',
    saveFragmentKeys().includes('repRescueAt')
    && saveFragmentKeys().indexOf('repRescueAt') === saveFragmentKeys().indexOf('npcBarter') + 1,
    JSON.stringify(saveFragmentKeys()));
  // Round-trip qua assemble/restore với mock host.
  let barter = [freshNpcBarter3D('veteran', lcg(7)), freshNpcBarter3D('medic', lcg(8)), freshNpcBarter3D('mechanic', lcg(9))];
  barter[0].trust = 85; barter[1].trust = 5;
  let rescueAt = 4320;
  const host = {
    npcBarter: {
      states: () => barter,
      setStates: (s) => { barter = s; },
      npcCount: () => 3,
      rescueAt: () => rescueAt,
      setRescueAt: (v) => { rescueAt = v; },
    },
  };
  const payload = assembleSave(host);
  check('save: payload has npcBarter + repRescueAt', Array.isArray(payload.npcBarter) && payload.repRescueAt === 4320, JSON.stringify({ n: payload.npcBarter?.length, r: payload.repRescueAt }));
  check('save: trust 85/5 survives serialize', payload.npcBarter[0].trust === 85 && payload.npcBarter[1].trust === 5, JSON.stringify(payload.npcBarter.map((s) => s.trust)));
  barter = [freshNpcBarter3D('veteran', lcg(7)), freshNpcBarter3D('medic', lcg(8)), freshNpcBarter3D('mechanic', lcg(9))];
  rescueAt = 0;
  restoreSave(payload, host, 'main');
  check('save: restore brings back trust 85/5', barter[0].trust === 85 && barter[1].trust === 5, JSON.stringify(barter.map((s) => s.trust)));
  check('save: restore brings back repRescueAt 4320', rescueAt === 4320, `${rescueAt}`);
  // Save cũ thiếu repRescueAt -> mặc định 0, không crash.
  const oldPayload = { npcBarter: serializeNpcBarter3D(barter) };
  rescueAt = 999;
  restoreSave(oldPayload, host, 'main');
  check('save: old save without repRescueAt keeps current value (no crash)', rescueAt === 999, `${rescueAt}`);
}

// --- 9. Wiring tĩnh trong main3d.ts ---------------------------------------
check('wiring: main3d imports rep helpers',
  /repTierForTrust/.test(main3d) && /repPriceFactor/.test(main3d) && /shouldRepRescue/.test(main3d)
  && /noteQuestCompleted/.test(main3d) && /noteQuestExpired/.test(main3d) && /repQuestBonusEligible/.test(main3d),
  'missing rep import');
check('wiring: modal shows rep tier label', main3d.includes('Danh tiếng: ${rep.label}'), 'no rep tier in modal');
check('wiring: modal verdict passes repFactor', main3d.includes('barterVerdict(playerOffer, npcOffer, barterValueOf, repFactor)'), 'verdict without repFactor');
check('wiring: doBarterTrade passes repFactor', main3d.includes('executeBarter3D(inv.stacks, bs, playerOffer, npcOffer, state.day, barterValueOf, repPriceFactor(bs.trust))'), 'trade without repFactor');
check('wiring: doBarterTrade handles hostile reason', main3d.includes("r.reason === 'hostile'"), 'no hostile branch');
check('wiring: quest delivery grants rep + bonus', main3d.includes('noteQuestCompleted(bs)') && main3d.includes('REP_QUEST_BONUS'), 'no quest rep gain');
check('wiring: quest expiry costs rep', main3d.includes('noteQuestExpired(bs)'), 'no quest rep loss');
check('wiring: rescue tick after worldSim.tickFrame', (() => {
  const i = main3d.indexOf('worldSim.tickFrame(dt, elapsed);');
  const j = main3d.indexOf('shouldRepRescue(', i);
  return i >= 0 && j > i && j - i < 2000;
})(), 'rescue tick not after tickFrame');
check('wiring: rescue uses combat.damage 32', main3d.includes('combat.damage(zb, REP3D.rescueDamage, 0, 0)'), 'no rescue damage');
check('wiring: rescue cooldown persisted via save host', main3d.includes('rescueAt: () => lastRepRescueAbsMin') && main3d.includes('setRescueAt: (v) => { lastRepRescueAbsMin = v; }'), 'no rescueAt host');
check('wiring: [E] prompt shows rep tier', src.includes("(${repTierForTrust(bs.trust).label} · Tin cậy ${bs.trust})"), 'no tier in prompt');
check('wiring: hostile NPC blocked in tryNpcInteract3D', src.includes('isNpcHostile(bs)'), 'no hostile check in interact');
check('check_all: registers check_reputation3d', checkAll.includes('check_reputation3d.mjs'), 'not registered in check_all');

console.log(`\nreputation3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
