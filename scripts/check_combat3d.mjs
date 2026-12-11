// Combat 3D check (refactor S10b): module thuần combat3d.ts —
// Combat3D (alert/damage/attack/throwMolotov/resolveBite) phải giữ
// y hệt hành vi cũ trong main3d.ts: tầm/cd/dmg theo vũ khí, đánh
// lén sau lưng ×1.6 (không áp cho xô đẩy), XP, tiếng động theo vũ
// khí (bão chia nửa), bite roll qua medical3d + giáp đỡ theo vùng
// (clothing3d) + áo da giảm 30% (hidecraft3d).
// Pure-module tests via esbuild bundle, như check_inventory3d.mjs.
// Fail-on-old: FAILS on master 1b2a4f3 (no combat3d.ts).
// Run: node scripts/check_combat3d.mjs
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

const src = readFileSync('src/renderer3d/combat3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');

// --- 0. Tĩnh: module thuần — không three, không DOM -------------------------
check('combat3d: no three import', !/from\s+['"]three['"]/.test(src) && !src.includes("require('three')"), 'imports three');
check('combat3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('combat3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('combat3d: exports Combat3D', src.includes('export class Combat3D'), 'missing export');
check('combat3d: exports CombatHost + CombatZombie + CombatWeaponDef',
  src.includes('export interface CombatHost') && src.includes('export interface CombatZombie')
  && src.includes('export interface CombatWeaponDef'), 'missing types');

// --- Bundle + import ---------------------------------------------------------
let C;
{
  const out = join(tmpdir(), 'combat3d-bundle.mjs');
  try {
    buildSync({ entryPoints: ['src/renderer3d/combat3d.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  } catch (e) {
    console.log(`FAIL  combat3d: bundle failed: ${e.message}`);
    process.exit(1);
  }
  C = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
}
check('combat3d: bundle exports Combat3D', typeof C.Combat3D === 'function');

// --- Mock host ---------------------------------------------------------------
function mockHost(over = {}) {
  const bag = new Map(Object.entries(over.bag ?? {}));
  const rec = {
    emitted: [], loud: [], blood: [], tracers: [], arcs: [], muzzles: [],
    noises: [], xps: [], toasts: [], kills: [], broke: [],
    gunshots: 0, swings: 0, thuds: 0, hurts: 0, jamClicks: 0, hud: 0, hpZero: 0,
  };
  let atkCd = over.atkCd ?? 0;
  let stamina = over.stamina ?? 100;
  let hp = over.hp ?? 100;
  let bleeding = false;
  // Đợt 15 — băng đạn: trạng thái băng của súng đang cầm (mock ghi
  // lại qua setEquippedMag để assert; jam roll bơm từ over.jam).
  let mag = over.mag ? { ...over.mag } : null;
  const med = over.med ?? { wounds: [], nextWoundId: 1, antibioticsUntilMin: 0, knox: null };
  const worn = over.worn ?? { head: null, torso: null, hands: null, feet: null };
  const host = {
    player: () => ({ x: 0, z: 0, yaw: 0 }),
    playerFloor: () => over.floor ?? 0,
    isDriving: () => over.driving ?? false,
    isDead: () => over.dead ?? false,
    getAtkCd: () => atkCd, setAtkCd: (v) => { atkCd = v; },
    getStamina: () => stamina, setStamina: (v) => { stamina = v; },
    getMeleeMult: () => over.meleeMult ?? 1,
    // Đợt 15 — panic: hệ số bắn theo hoảng loạn (mặc định 1 = bình tĩnh).
    getPanicAimMult: () => over.panicAimMult ?? 1,
    getHp: () => hp, setHp: (v) => { hp = v; },
    setBleeding: (v) => { bleeding = v; },
    setHurtTimer: () => {}, setSlashTimer: () => {}, setMuzzleTimer: () => {},
    getEquipped: () => over.weapon ?? null,
    itemName: (id) => ({ ammo9: 'Đạn 9mm', arrow: 'Tên gỗ', molotov: 'Chai xăng' })[id] ?? id,
    meleeLevel: () => over.meleeLevel ?? 1,
    aimingLevel: () => over.aimingLevel ?? 1,
    getEquippedMag: () => mag,
    setEquippedMag: (v) => { mag = v; },
    isReloading: () => over.reloading ?? false,
    rollJam: (_c) => over.jam ?? false,
    floorY: () => 0,
    zombies: () => over.zombies ?? [],
    countItem: (id) => bag.get(id) ?? 0,
    removeItem: (id, qty) => {
      const cur = bag.get(id) ?? 0;
      if (cur < qty) return false;
      bag.set(id, cur - qty);
      return true;
    },
    blockedAt: over.blockedAt ?? (() => false),
    hitAnimalNear: over.hitAnimalNear ?? (() => null),
    animalName: (k) => ({ deer: 'Hươu', rabbit: 'Thỏ' })[k] ?? k,
    day: () => 1,
    spawnFirePool: (...a) => { rec.fires = rec.fires ?? []; rec.fires.push(a); },
    emitNoise: (x, z, r) => { rec.emitted.push([x, z, r]); },
    stormToday: () => over.storm ?? false,
    loudNoiseCount: () => over.loudCount ?? 0,
    recordLoudNoise: (x, z, r) => { rec.loud.push([x, z, r]); },
    noiseEvent: (x, z, r) => { rec.noises.push([x, z, r]); },
    spawnBlood: (x, z, n) => { rec.blood.push([x, z, n]); },
    spawnTracer: (ax, az, bx, bz) => { rec.tracers.push([ax, az, bx, bz]); },
    showSlashArc: (x, y, z, yaw) => { rec.arcs.push([x, y, z, yaw]); },
    showMuzzle: (x, y, z, i) => { rec.muzzles.push([x, y, z, i]); },
    playSwing: () => { rec.swings++; },
    playGunshot: (s) => { rec.gunshots++; },
    playHitThud: () => { rec.thuds++; },
    playHurt: () => { rec.hurts++; },
    playJamClick: () => { rec.jamClicks++; },
    addXp: (k, n) => { rec.xps.push([k, n]); },
    toast: (m) => { rec.toasts.push(m); },
    syncHud: () => { rec.hud++; },
    onZombieKilled: (zb) => { rec.kills.push(zb); },
    med: () => med,
    worn: () => worn,
    nowAbsMin: () => 1000,
    onClothingBroke: (id) => { rec.broke.push(id); },
    onHpZero: () => { rec.hpZero++; },
    _rec: rec, _bag: bag,
    _getAtkCd: () => atkCd, _getStamina: () => stamina, _getHp: () => hp,
    _bleeding: () => bleeding, _med: med, _worn: worn,
    _mag: () => mag,
  };
  return host;
}

function zb(x, z, extra = {}) {
  return {
    x, z, vx: 0, vz: -1, hp: 100, alive: true, hitFlash: 0,
    scale: 1, kind: 'walker', atkCd: 0, ...extra,
  };
}

// --- 1. alert ----------------------------------------------------------------
{
  const h = mockHost();
  const c = new C.Combat3D(h);
  c.alert(10, 20, 50);
  check('alert: radius unchanged without storm', h._rec.emitted[0][2] === 50, JSON.stringify(h._rec.emitted));
  check('alert: loud noise <60 not recorded', h._rec.loud.length === 0, `${h._rec.loud.length}`);
  c.alert(0, 0, 72);
  check('alert: loud noise >=60 recorded', h._rec.loud.length === 1 && h._rec.loud[0][2] === 72, JSON.stringify(h._rec.loud));
}
{
  const h = mockHost({ storm: true });
  const c = new C.Combat3D(h);
  c.alert(0, 0, 50);
  check('alert: storm halves radius (×0.5)', h._rec.emitted[0][2] === 25, `${h._rec.emitted[0][2]}`);
  c.alert(0, 0, 50, true);
  check('alert: ignoreStorm bypasses storm', h._rec.emitted[1][2] === 50, `${h._rec.emitted[1][2]}`);
}
{
  const h = mockHost({ loudCount: 8 });
  const c = new C.Combat3D(h);
  c.alert(0, 0, 72);
  check('alert: loud noise not recorded when 8 already stored', h._rec.loud.length === 0, `${h._rec.loud.length}`);
}

// --- 2. damage ---------------------------------------------------------------
{
  const h = mockHost();
  const c = new C.Combat3D(h);
  const z = zb(1, 2);
  c.damage(z, 30, 0.5, 0.5);
  check('damage: hp down, hitFlash 0.14, knockback applied',
    z.hp === 70 && z.hitFlash === 0.14 && z.x === 1.5 && z.z === 2.5, `hp=${z.hp}`);
  check('damage: blood spawned (5)', h._rec.blood.length === 1 && h._rec.blood[0][2] === 5, JSON.stringify(h._rec.blood));
  check('damage: non-lethal does not kill', z.alive && h._rec.kills.length === 0, '');
  c.damage(z, 999, 0, 0);
  check('damage: lethal kills once via onZombieKilled', !z.alive && h._rec.kills.length === 1 && h._rec.kills[0] === z, `kills=${h._rec.kills.length}`);
}

// --- 3. attack: melee --------------------------------------------------------
{
  const z1 = zb(0, 2); // ahead, in arc, moving toward player
  const z2 = zb(0, -2); // behind player, out of arc
  const z3 = zb(0, 4); // ahead but out of range 2.4
  const h = mockHost({ zombies: [z1, z2, z3] });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('melee unarmed: in-arc zombie takes 16 dmg', z1.hp === 84, `hp=${z1.hp}`);
  check('melee unarmed: behind zombie untouched', z2.hp === 100, `hp=${z2.hp}`);
  check('melee unarmed: out-of-range zombie untouched', z3.hp === 100, `hp=${z3.hp}`);
  check('melee unarmed: atkCd 0.38 + stamina -8', h._getAtkCd() === 0.38 && h._getStamina() === 92, `cd=${h._getAtkCd()} st=${h._getStamina()}`);
  check('melee unarmed: melee XP +14', h._rec.xps.some(([k, n]) => k === 'melee' && n === 14), JSON.stringify(h._rec.xps));
  check('melee unarmed: slash arc shown + hit thud', h._rec.arcs.length === 1 && h._rec.thuds === 1, `arcs=${h._rec.arcs.length} thuds=${h._rec.thuds}`);
  check('melee unarmed: alert noise 6', h._rec.emitted.length === 1 && h._rec.emitted[0][2] === 6, JSON.stringify(h._rec.emitted));
}
{
  // backstab: zombie moving away from player (facing away) -> x1.6
  const z1 = zb(0, 2, { vx: 0, vz: 1 });
  const h = mockHost({ zombies: [z1] });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('melee backstab: 16 x1.6 = 26 dmg', z1.hp === 74, `hp=${z1.hp}`);
  check('melee backstab: toast x1.6', h._rec.toasts.some((t) => t.includes('×1.6')), JSON.stringify(h._rec.toasts));
}
{
  // shove: fixed 8 dmg, no backstab even from behind, melee XP +4
  const z1 = zb(0, 2, { vx: 0, vz: 1 });
  const h = mockHost({ zombies: [z1] });
  const c = new C.Combat3D(h);
  c.attack(true);
  check('shove: 8 dmg, atkCd 0.36, stamina -5', z1.hp === 92 && h._getAtkCd() === 0.36 && h._getStamina() === 95, `hp=${z1.hp} cd=${h._getAtkCd()}`);
  check('shove: no backstab toast, melee XP +4', !h._rec.toasts.some((t) => t.includes('×1.6')) && h._rec.xps.some(([k, n]) => k === 'melee' && n === 4), JSON.stringify(h._rec.xps));
}
{
  const z1 = zb(0, 2);
  const h = mockHost({ zombies: [z1], floor: 1 });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('melee: upper floor cannot hit ground-floor zombie', z1.hp === 100, `hp=${z1.hp}`);
}
{
  const h = mockHost({ stamina: 4 });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('melee: stamina <5 blocks attack', h._rec.toasts.includes('Hết thể lực!') && h._getAtkCd() === 0, JSON.stringify(h._rec.toasts));
}
{
  const h = mockHost({ atkCd: 0.2 });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('attack: atkCd >0 blocks attack', h._rec.emitted.length === 0 && h._rec.swings === 0, '');
}
{
  // animal hit by swing
  const h = mockHost({ hitAnimalNear: () => 'deer' });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('melee: animal kill grants survival XP + hint', h._rec.xps.some(([k, n]) => k === 'survival' && n === 25) && h._rec.toasts.some((t) => t.includes('Hươu')), JSON.stringify(h._rec.toasts));
}

// --- 4. attack: ranged -------------------------------------------------------
const PISTOL = { id: 'pistol', melee: false, cd: 0.3, range: 30, dmg: 40, noise: 48, ammoId: 'ammo9', pellets: 1, spread: 0 };
{
  const h = mockHost({ weapon: PISTOL, bag: { ammo9: 0 } });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('gun: no ammo blocks shot', h._rec.toasts.some((t) => t.includes('Hết Đạn 9mm')) && h._getAtkCd() === 0 && h._rec.tracers.length === 0, JSON.stringify(h._rec.toasts));
}
{
  const z1 = zb(0, 5);
  const h = mockHost({ weapon: PISTOL, bag: { ammo9: 10 }, zombies: [z1] });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('gun: ammo consumed (10->9)', h._bag.get('ammo9') === 9, `${h._bag.get('ammo9')}`);
  check('gun: zombie in line takes 40 dmg', z1.hp === 60, `hp=${z1.hp}`);
  check('gun: aiming XP +16, atkCd 0.3', h._rec.xps.some(([k, n]) => k === 'aiming' && n === 16) && h._getAtkCd() === 0.3, JSON.stringify(h._rec.xps));
  check('gun: tracer + gunshot + alert 48', h._rec.tracers.length === 1 && h._rec.gunshots === 1 && h._rec.emitted[0][2] === 48, `tracers=${h._rec.tracers.length}`);
  check('gun: loud noise event recorded', h._rec.noises.length === 1 && h._rec.noises[0][2] === 48, JSON.stringify(h._rec.noises));
}
{
  // Đợt 15 — panic: tay run, súng lục 40 dmg × 0,7 = 28 dmg khi
  // hoảng loạn cực độ (panicAimMult 0,7); bình tĩnh vẫn 40.
  const z1 = zb(0, 5);
  const h = mockHost({ weapon: PISTOL, bag: { ammo9: 10 }, zombies: [z1], panicAimMult: 0.7 });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('gun: panic ×0,7 -> 28 dmg (40 -> 72 hp)', z1.hp === 72, `hp=${z1.hp}`);
}
{
  // wall blocks the shot: blockedAt true at z>=3
  const z1 = zb(0, 5);
  const h = mockHost({ weapon: PISTOL, bag: { ammo9: 10 }, zombies: [z1], blockedAt: (x, z) => z >= 3 });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('gun: wall stops bullet (zombie untouched)', z1.hp === 100, `hp=${z1.hp}`);
  check('gun: tracer ends at wall (3.6)', h._rec.tracers.length === 1 && Math.abs(h._rec.tracers[0][3] - 3.6) < 1e-9, JSON.stringify(h._rec.tracers));
}
// --- 4b. attack: băng đạn (đợt 15) ------------------------------------------
const PISTOL_MAG = { ...PISTOL, magSize: 15, wearPerShot: 0.4 };
{
  const z1 = zb(0, 5);
  const h = mockHost({ weapon: PISTOL_MAG, bag: { ammo9: 10 }, zombies: [z1], mag: { ammo: 5, jammed: false, condition: 100 } });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('gun mag: bắn tiêu hao băng 5->4, túi không trừ (10->10)', h._mag().ammo === 4 && h._bag.get('ammo9') === 10, `mag=${h._mag().ammo} bag=${h._bag.get('ammo9')}`);
  check('gun mag: zombie trúng 40 dmg, aiming XP +16', z1.hp === 60 && h._rec.xps.some(([k, n]) => k === 'aiming' && n === 16), `hp=${z1.hp}`);
  check('gun mag: condition 100 -> 99.6 (wear 0,4), không kẹt khi roll false', Math.abs(h._mag().condition - 99.6) < 1e-9 && h._mag().jammed === false, JSON.stringify(h._mag()));
}
{
  const h = mockHost({ weapon: PISTOL_MAG, bag: { ammo9: 10 }, mag: { ammo: 0, jammed: false, condition: 100 } });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('gun mag: hết đạn trong băng -> chặn + toast [R] nạp đạn', h._rec.toasts.some((t) => t.includes('Hết đạn trong băng')) && h._getAtkCd() === 0 && h._rec.tracers.length === 0, JSON.stringify(h._rec.toasts));
}
{
  const h = mockHost({ weapon: PISTOL_MAG, bag: { ammo9: 10 }, mag: { ammo: 10, jammed: true, condition: 80 } });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('gun mag: súng kẹt -> chặn + toast gỡ kẹt [R]', h._rec.toasts.some((t) => t.includes('kẹt')) && h._getAtkCd() === 0 && h._rec.tracers.length === 0 && h._mag().ammo === 10, JSON.stringify(h._rec.toasts));
}
{
  const h = mockHost({ weapon: PISTOL_MAG, bag: { ammo9: 10 }, reloading: true, mag: { ammo: 10, jammed: false, condition: 100 } });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('gun mag: đang nạp đạn -> chặn, không bắn', h._rec.tracers.length === 0 && h._mag().ammo === 10 && h._getAtkCd() === 0, '');
}
{
  const z1 = zb(0, 5);
  const h = mockHost({ weapon: PISTOL_MAG, bag: { ammo9: 10 }, zombies: [z1], mag: { ammo: 5, jammed: false, condition: 100 }, jam: true });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('gun mag: roll kẹt true -> phát gây kẹt vẫn trúng 40 dmg, băng 5->4, kẹt từ phát sau',
    z1.hp === 60 && h._mag().ammo === 4 && h._mag().jammed === true && h._bag.get('ammo9') === 10, `hp=${z1.hp} mag=${JSON.stringify(h._mag())}`);
  // Đợt 17 — jamsignal: báo kẹt NGAY lúc kẹt xảy ra (toast + 2 tiếng
  // cạch-cạch), không đợi tới lần bóp cò sau.
  check('gun mag: kẹt xảy ra -> toast kẹt + tiếng cạch-cạch ngay (không đợi lần bóp sau)',
    h._rec.toasts.some((t) => /Súng bị kẹt/.test(t)) && h._rec.jamClicks === 1, JSON.stringify(h._rec.toasts));
}
{
  // bow: silent — swing, no gunshot, no muzzle
  const BOW = { id: 'bow', melee: false, cd: 0.9, range: 26, dmg: 30, noise: 6, ammoId: 'arrow', pellets: 1, spread: 0 };
  const h = mockHost({ weapon: BOW, bag: { arrow: 5 } });
  const c = new C.Combat3D(h);
  c.attack(false);
  check('bow: swing sound, no gunshot, no muzzle', h._rec.swings === 1 && h._rec.gunshots === 0 && h._rec.muzzles.length === 0, `swings=${h._rec.swings} gun=${h._rec.gunshots}`);
}

// --- 5. throwMolotov ---------------------------------------------------------
{
  const h = mockHost({ bag: {} });
  const c = new C.Combat3D(h);
  c.throwMolotov();
  check('molotov: none in bag = no-op', !h._rec.fires && h._rec.toasts.length === 0, '');
}
{
  const h = mockHost({ bag: { molotov: 2 } });
  const c = new C.Combat3D(h);
  c.throwMolotov();
  check('molotov: consumed (2->1), fire pool 9.5m ahead', h._bag.get('molotov') === 1 && h._rec.fires[0][0] === 0 && Math.abs(h._rec.fires[0][1] - 9.5) < 1e-9, JSON.stringify(h._rec.fires));
  check('molotov: alert 45 + noise event 45 + toast', h._rec.emitted[0][2] === 45 && h._rec.noises[0][2] === 45 && h._rec.toasts.some((t) => t.includes('Molotov')), JSON.stringify(h._rec.emitted));
}

// --- 6. resolveBite ----------------------------------------------------------
function seqRng(seq) {
  let i = 0;
  return () => seq[Math.min(i++, seq.length - 1)];
}
{
  // bite torso, knox infected, hide_armor (55%) blocks -> wound + knox removed, -20 durability
  const worn = { head: null, torso: { id: 'hide_armor', durability: 120 }, hands: null, feet: null };
  const h = mockHost({ worn });
  const c = new C.Combat3D(h);
  c.resolveBite(zb(0, 1), seqRng([0.5, 0.9, 0.1, 0.0, 0.0]));
  check('bite blocked: wound + knox removed', h._med.wounds.length === 0 && h._med.knox === null, `wounds=${h._med.wounds.length} knox=${JSON.stringify(h._med.knox)}`);
  check('bite blocked: durability 120 -> 100 (bite wear 20)', h._worn.torso.durability === 100, `${h._worn.torso?.durability}`);
  check('bite blocked: no hp loss, no bleeding', h._getHp() === 100 && !h._bleeding(), `hp=${h._getHp()}`);
  check('bite blocked: toast names the armor', h._rec.toasts.some((t) => t.includes('đỡ được')), JSON.stringify(h._rec.toasts));
}
{
  // same bite, armor at 20 durability -> breaks
  const worn = { head: null, torso: { id: 'hide_armor', durability: 20 }, hands: null, feet: null };
  const h = mockHost({ worn });
  const c = new C.Combat3D(h);
  c.resolveBite(zb(0, 1), seqRng([0.5, 0.9, 0.1, 0.0, 0.0]));
  check('bite broke armor: slot emptied + onClothingBroke', h._worn.torso === null && h._rec.broke[0] === 'hide_armor', JSON.stringify(h._rec.broke));
  check('bite broke armor: toast RÁCH HỎNG', h._rec.toasts.some((t) => t.includes('RÁCH HỎNG')), JSON.stringify(h._rec.toasts));
}
{
  // scratch, no clothing -> hp -10, bleeding, wound stays
  const h = mockHost();
  const c = new C.Combat3D(h);
  c.resolveBite(zb(0, 1), seqRng([0.5, 0.1, 0.1, 0.5]));
  check('bite unblocked: hp -10, bleeding, wound kept', h._getHp() === 90 && h._bleeding() && h._med.wounds.length === 1, `hp=${h._getHp()} wounds=${h._med.wounds.length}`);
  check('bite unblocked: toast 🩸 (no knox)', h._rec.toasts.some((t) => t.includes('🩸')), JSON.stringify(h._rec.toasts));
}
{
  // brute, no wound roll (0.1 < 0.15), leather vest in bag -> 20 -> 14
  const h = mockHost({ bag: { leather_vest: 1 } });
  const c = new C.Combat3D(h);
  c.resolveBite(zb(0, 1, { kind: 'brute' }), seqRng([0.1]));
  check('bite brute no wound + vest: hp -14, no bleeding', h._getHp() === 86 && !h._bleeding(), `hp=${h._getHp()}`);
}
{
  // lethal bite -> onHpZero
  const h = mockHost({ hp: 5 });
  const c = new C.Combat3D(h);
  c.resolveBite(zb(0, 1), seqRng([0.5, 0.1, 0.1, 0.5]));
  check('bite lethal: hp 0 + onHpZero', h._getHp() === 0 && h._rec.hpZero === 1, `hp=${h._getHp()}`);
}

// --- 7. Wiring: main3d dùng module, hàm cũ đã dời ---------------------------
check('wiring: main3d creates one Combat3D instance', main3d.includes('new Combat3D(combatHost)'), 'no combat instance');
check('wiring: main3d calls combat.attack', main3d.includes('combat.attack('), 'no combat.attack call');
check('wiring: main3d calls combat.damage', main3d.includes('combat.damage('), 'no combat.damage call');
check('wiring: main3d calls combat.alert', main3d.includes('combat.alert('), 'no combat.alert call');
check('wiring: main3d calls combat.throwMolotov', main3d.includes('combat.throwMolotov()'), 'no combat.throwMolotov call');
check('wiring: main3d bite gate calls combat.resolveBite', main3d.includes('combat.resolveBite(zb)'), 'no resolveBite call');
check('wiring: old performAttack gone from main3d', !main3d.includes('function performAttack'), 'performAttack still in main3d');
check('wiring: old damageZombie gone from main3d', !main3d.includes('function damageZombie'), 'damageZombie still in main3d');
check('wiring: old alertZombies gone from main3d', !main3d.includes('function alertZombies'), 'alertZombies still in main3d');
check('wiring: old throwMolotov gone from main3d', !main3d.includes('function throwMolotov'), 'throwMolotov still in main3d');

console.log(fail === 0 ? `check_combat3d: ALL OK (${total} checks)` : `check_combat3d: ${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
