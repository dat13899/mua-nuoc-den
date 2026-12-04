// Self-check Huong C phase 2 — UI draft + UI len cap + ap dung hieu ung nhanh.
// - Data fix §1: Truong A Lv5 xuyen 5 + noFalloff; Set B Lv2 wetMult 1,75;
//   Tia A Lv4 oneShotWeak hpBelow 200; No B Lv5 dotSlow 0,3.
// - computeFrameStats gap dung ngu nghia header weapon_frames.ts:
//   mult* nhan don, set* ghi de (last-wins), dot cung element lay dps manh
//   nhat, execute lay nguong rong nhat, wetMult last-wins (he so tong).
// - frameXpProgress (nguong 20/50/100/180) + CROWD_BRANCHES theo sim0 §2.
// - Noi UI: dialog framePick (draft hoang hon + len cap), HUD chi hien sung
//   da co (toi da 6 o), phim 1-6, W3 No het rung kep.
// Chay: npx tsx scripts/check_weapon_c_p2.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const F = await import('../src/weapon_frames.ts');
const E = await import('../src/frame_effects.ts');

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');

// --- 1. Data fix §1 (3 diem mo ho da chot)
{
  const truongA5 = F.getPick('TRUONG', 'A', 5);
  assert.equal(truongA5.label, 'THỨC TỈNH Xuyên 5 con, không giảm sát thương', 'Truong A Lv5 label');
  assert.ok(truongA5.effects.some((e) => e.kind === 'pierce' && e.value === 1), 'Truong A Lv5 pierce +1');
  assert.ok(truongA5.effects.some((e) => e.kind === 'pierceNoFalloff'), 'Truong A Lv5 pierceNoFalloff');
  // Xuyen goc 1 +1 moi tier: Lv2/3/4 moi tier +1, Lv5 +1 nua.
  for (const t of [2, 3, 4] as const) {
    assert.ok(F.getPick('TRUONG', 'A', t).effects.some((e) => e.kind === 'pierce' && e.value === 1), `Truong A Lv${t} pierce +1`);
  }
  const setB2 = F.getPick('SET', 'B', 2);
  assert.equal(setB2.label, 'Sét ướt ×1,75', 'Set B Lv2 label');
  assert.ok(setB2.effects.some((e) => e.kind === 'wetMult' && e.value === 1.75), 'Set B Lv2 wetMult 1,75 (he so tong, thay goc x1,5)');
  assert.ok(F.getPick('SET', 'B', 3).effects.some((e) => e.kind === 'wetMult' && e.value === 2), 'Set B Lv3 wetMult 2,0');
  assert.ok(F.getPick('SET', 'B', 5).effects.some((e) => e.kind === 'wetMult' && e.value === 2.5), 'Set B Lv5 wetMult 2,5');
  const tiaA4 = F.getPick('TIA', 'A', 4);
  assert.equal(tiaA4.label, 'Hành quyết: 1 viên hạ quái thường còn dưới 200 HP', 'Tia A Lv4 label');
  const osw = tiaA4.effects.find((e) => e.kind === 'oneShotWeak');
  assert.ok(osw && osw.kind === 'oneShotWeak' && osw.hpBelow === 200, 'Tia A Lv4 oneShotWeak hpBelow 200');
  const noB5 = F.getPick('NO', 'B', 5);
  assert.equal(noB5.label, 'THỨC TỈNH Độc 25/s + làm chậm 30%', 'No B Lv5 label');
  assert.ok(noB5.effects.some((e) => e.kind === 'dot' && e.dps === 25 && e.element === 'poison'), 'No B Lv5 doc 25/s');
  const ds = noB5.effects.find((e) => e.kind === 'dotSlow');
  assert.ok(ds && ds.kind === 'dotSlow' && ds.value === 0.3, 'No B Lv5 dotSlow 0,3 (30% trong 4s)');
}

// --- 2. computeFrameStats: gap dung ngu nghia
{
  // mult* nhan don: Luc C2 (x1,25) + C3 (x1,25) = x1,5625.
  const s1 = E.computeFrameStats('LUC', ['LUC-C2', 'LUC-C3']);
  assert.equal(s1.fireRateMult, 1.25 * 1.25, 'multFireRate nhan don 1,25 x 1,25');
  assert.equal(s1.magAdd, 4, 'addMagazine cong don (C3 +4)');
  // multDmg rieng: Luc C5 x1,1.
  assert.equal(E.computeFrameStats('LUC', ['LUC-C5']).dmgMult, 1.1, 'Luc C5 multDmg 1,1');
  // execute lay nguong rong nhat: A3 0,15 + A5 0,25 -> 0,25.
  assert.equal(E.computeFrameStats('LUC', ['LUC-A3', 'LUC-A5']).executeHpBelow, 0.25, 'execute lay nguong rong nhat 0,25');
  // bonusDmgBelowHp lay nguong rong nhat: A2 + A4 cung 0,5 / x1,5.
  const s2 = E.computeFrameStats('LUC', ['LUC-A2', 'LUC-A4']);
  assert.equal(s2.bonusDmgBelowHp?.hpBelow, 0.5, 'bonusDmgBelowHp nguong 0,5');
  assert.equal(s2.bonusDmgBelowHp?.value, 1.5, 'bonusDmgBelowHp x1,5');
  // dot cung element lay dps manh nhat: Hoa Cai B2 8/s, B4 16/s, B5 24/s.
  assert.equal(E.computeFrameStats('HOA_CAI', ['HOA_CAI-B2', 'HOA_CAI-B4']).dot.fire?.dps, 16, 'dot lua lay dps manh nhat 16/s');
  assert.equal(E.computeFrameStats('HOA_CAI', ['HOA_CAI-B2', 'HOA_CAI-B4', 'HOA_CAI-B5']).dot.fire?.dps, 24, 'dot lua lay dps manh nhat 24/s');
  assert.equal(E.computeFrameStats('HOA_CAI', ['HOA_CAI-B2', 'HOA_CAI-B4', 'HOA_CAI-B5']).dotSpread.fire, true, 'dot lan tu B5');
  // set* ghi de (last-wins): Hoa Cai C2 setMagazine 12, C5 setMagazine 24.
  assert.equal(E.computeFrameStats('HOA_CAI', ['HOA_CAI-C2']).magSet, 12, 'setMagazine 12');
  assert.equal(E.computeFrameStats('HOA_CAI', ['HOA_CAI-C2', 'HOA_CAI-C5']).magSet, 24, 'setMagazine last-wins 24');
  // wetMult last-wins (he so tong): Set B2 1,75 -> B3 2,0 -> B5 2,5.
  assert.equal(E.computeFrameStats('SET', ['SET-B2']).wetMult, 1.75, 'wetMult B2 = 1,75');
  assert.equal(E.computeFrameStats('SET', ['SET-B2', 'SET-B3']).wetMult, 2, 'wetMult last-wins 2,0');
  assert.equal(E.computeFrameStats('SET', ['SET-B2', 'SET-B3', 'SET-B5']).wetMult, 2.5, 'wetMult last-wins 2,5');
  assert.equal(E.computeFrameStats('SET', ['SET-B2', 'SET-B3', 'SET-B5']).wetChain, true, 'Set B5 wetChain');
  // Y tuong 3: wetDuration last-wins (Voi A: 10 -> 12 -> 15s), mac dinh null.
  assert.equal(E.computeFrameStats('VOI', []).wetDurationSec, null, 'Voi chua pick: wetDurationSec null (mac dinh 6s o game)');
  assert.equal(E.computeFrameStats('VOI', ['VOI-A2']).wetDurationSec, 10, 'Voi A2 uot 10s');
  assert.equal(E.computeFrameStats('VOI', ['VOI-A2', 'VOI-A4']).wetDurationSec, 12, 'Voi A4 uot 12s (last-wins)');
  assert.equal(E.computeFrameStats('VOI', ['VOI-A2', 'VOI-A4', 'VOI-A5']).wetDurationSec, 15, 'Voi A5 uot 15s (Thuc tinh)');
  // pierce cong don: Truong A 4 tier moi tier +1 = 4 (cong xuyen goc 1 o player).
  const s3 = E.computeFrameStats('TRUONG', ['TRUONG-A2', 'TRUONG-A3', 'TRUONG-A4', 'TRUONG-A5']);
  assert.equal(s3.pierce, 4, 'Truong A du 4 tier pierce +4 (tong 5 voi xuyen goc 1)');
  assert.equal(s3.pierceNoFalloff, true, 'Truong A5 pierceNoFalloff');
  // Khong pick = stat goc (mult 1, khong set, khong dot).
  const s0 = E.computeFrameStats('LUC', []);
  assert.equal(s0.dmgMult, 1, 'khong pick: dmgMult 1');
  assert.equal(s0.fireRateMult, 1, 'khong pick: fireRateMult 1');
  assert.equal(s0.dot.fire, undefined, 'khong pick: khong dot lua');
  assert.equal(s0.wetMult, null, 'khong pick: wetMult null (dung he so goc x1,5)');
  assert.equal(s0.pierce, 0, 'khong pick: pierce 0');
}

// --- 3. frameXpProgress + crowd-branch + map khung
{
  assert.deepEqual(E.frameXpProgress(1, 0), { cur: 0, need: 20, pct: 0, maxed: false }, 'Lv.1 0 kill: 0/20');
  assert.deepEqual(E.frameXpProgress(1, 10), { cur: 10, need: 20, pct: 50, maxed: false }, 'Lv.1 10 kill: 10/20 = 50%');
  assert.deepEqual(E.frameXpProgress(2, 20), { cur: 0, need: 30, pct: 0, maxed: false }, 'Lv.2 20 kill: 0/30 (nguong ke 50)');
  assert.deepEqual(E.frameXpProgress(5, 180), { cur: 180, need: 180, pct: 100, maxed: true }, 'Lv.5: TOI DA');
  assert.deepEqual([...E.CROWD_BRANCHES].sort(), ['COI-A', 'COI-B', 'LUOI-A', 'LUOI-B', 'NO-C', 'SET-A', 'TRUONG-A'], 'crowd-branch theo sim0 §2: Truong A, Set A, No C + Y tuong 3: Coi A/B (AoE/chum) + Y tuong 7: Luoi A/B (giu bay)');
  assert.equal(E.WEAPON_ORDER.length, 15, 'WEAPON_ORDER du 15 sung');
  assert.equal(E.WEAPON_TO_FRAME['PISTOL'], 'LUC', 'map PISTOL -> LUC');
  assert.equal(E.WEAPON_TO_FRAME['ROGUE_CROSSBOW'], 'NO', 'map NO_LIEN_THANH -> NO');
  assert.equal(E.weaponIndexForFrame('NO'), 11, 'NO o vi tri 11 (sung Hon cuoi cu — giu nguyen khi them sung moi CUOI mang)');
  assert.equal(E.weaponIndexForFrame('COI'), 12, 'COI o vi tri 12 (them cuoi mang)');
  assert.equal(E.weaponIndexForFrame('VOI'), 13, 'VOI o vi tri 13 (them cuoi mang)');
  assert.equal(E.weaponIndexForFrame('LUOI'), 14, 'LUOI o vi tri 14 (them cuoi mang)');
  assert.ok(E.frameBaseLine('LUC').includes('dmg'), 'frameBaseLine co chi so dmg');
  assert.equal(F.MAX_FRAMES_CARRIED, 6, 'MAX 6 sung mang theo');
}

// --- 4. Noi UI + game (kiem tra source)
{
  const gameSrc = read('src/game.ts');
  assert.ok(gameSrc.includes('maybeOpenDuskDraft'), 'game.ts phai co maybeOpenDuskDraft (draft hoang hon)');
  assert.ok(gameSrc.includes('openNightBlessing'), 'game.ts phai co openNightBlessing (dau chuoi hoang hon)');
  assert.ok(gameSrc.includes('openFramePickDialog'), 'game.ts phai mo dialog qua ui.openFramePickDialog');
  // Chuoi hoang hon (fix loi co tu truoc phase 2: offerVow goi truc tiep
  // trong khoi crossed(0.52) mo chung #perkDialog trong cung tick voi dialog
  // phuoc, xoa the + callback phuoc — phuoc khong bao gio ap, draft khong
  // bao gio mo). Chuoi dung: phuoc -> khan -> draft.
  {
    const blessFn = gameSrc.slice(gameSrc.indexOf('private openNightBlessing'), gameSrc.indexOf('private applyNightBlessing'));
    assert.ok(blessFn.includes('this.offerVow();'), 'chon phuoc xong phai goi offerVow (chuoi phuoc -> khan)');
    const vowFn = gameSrc.slice(gameSrc.indexOf('private offerVow'), gameSrc.indexOf('private applyVow'));
    assert.ok(vowFn.includes('this.maybeOpenDuskDraft();'), 'khan xong phai goi maybeOpenDuskDraft (chuoi khan -> draft)');
    assert.ok(!gameSrc.includes('this.bellRung = false;\n      this.offerVow();'), 'khong goi offerVow truc tiep trong khoi crossed(0.52) nua');
  }
  assert.ok(gameSrc.includes('frameLevelQueue'), 'game.ts phai co frameLevelQueue (hang cho len cap)');
  assert.ok(gameSrc.includes('processFrameLevelQueue'), 'game.ts phai co processFrameLevelQueue');
  assert.ok(gameSrc.includes('Đã mang đủ 6 súng'), 'toast khi du 6 sung');
  assert.ok(gameSrc.includes('spawnWallFire'), 'game.ts phai co spawnWallFire (Phun Dau A)');
  assert.ok(gameSrc.includes('updateWallFires'), 'game.ts phai cap nhat tuong lua moi frame');
  assert.ok(!gameSrc.includes('addShake(3.2)'), 'W3: No khong con addShake(3.2) (het rung kep)');
  assert.ok(gameSrc.includes('applyFrameStatsToWeapons'), 'game.ts phai ap frameStats sau grant/pick');
  assert.ok(gameSrc.includes('creditFrameKill'), 'game.ts phai co creditFrameKill (kill XP)');

  const uiSrc = read('src/ui.ts');
  assert.ok(uiSrc.includes('openFramePickDialog'), 'ui.ts phai co openFramePickDialog');
  assert.ok(uiSrc.includes('framePickDialog'), 'ui.ts phai noi framePickDialog');
  assert.ok(uiSrc.includes('ownedFrames'), 'syncHUD phai doc ownedFrames (chi hien sung da co)');
  assert.ok(uiSrc.includes('frameXpFill'), 'syncHUD phai cap nhat thanh XP khung');

  const html = read('index.html');
  assert.ok(html.includes('id="framePickDialog"'), 'index.html phai co dialog framePickDialog');
  assert.ok(html.includes('id="framePickGrid"'), 'index.html phai co framePickGrid');
  assert.ok(html.includes('id="frameXpFill"'), 'index.html phai co frameXpFill');
  assert.ok(html.includes('id="frameXpText"'), 'index.html phai co frameXpText');
  assert.ok(html.includes('id="slotXp0"'), 'index.html phai co strip XP o sung');
  assert.ok(!html.includes('id="slotXp12"'), 'chi 12 o sung (0-11), khong them o');
  assert.ok(html.includes('id="slotLv0"'), 'index.html phai co huy hieu Lv o sung (slot-name bi river-hud an)');

  const inputSrc = read('src/input.ts');
  assert.ok(!inputSrc.includes("code === 'Digit7'"), 'input.ts: bo map Digit7 (phim 1-6 doi sung da co)');
  assert.ok(!inputSrc.includes("code === 'Digit8'"), 'input.ts: bo map Digit8');
  assert.ok(inputSrc.includes("Digit6"), 'input.ts: giu Digit6 (phim 6)');

  const css = read('src/hud_style.css');
  assert.ok(css.includes('.frame-xp'), 'hud_style.css phai co style .frame-xp');
  assert.ok(css.includes('.slot-xp'), 'hud_style.css phai co style .slot-xp');
  assert.ok(css.includes('.slot-lv'), 'hud_style.css phai co style .slot-lv (huy hieu Lv o sung)');
  assert.ok(css.includes('text-overflow: ellipsis'), 'hud_style.css: ten o kim cuong dai phai cat bang ellipsis (khong chong len nhau)');

  const playerSrc = read('src/player.ts');
  assert.ok(playerSrc.includes('switchToFrame'), 'player.ts phai co switchToFrame');
  assert.ok(playerSrc.includes('applyFrameStatsToWeapons'), 'player.ts phai co applyFrameStatsToWeapons');
  assert.ok(playerSrc.includes('frameStatsCache'), 'player.ts phai cache frameStats theo picks');

  const weaponsSrc = read('src/weapons.ts');
  assert.ok(weaponsSrc.includes('frameStats'), 'weapons.ts: WeaponInstance phai co frameStats');
}

console.log('weapon_c_p2 OK');
