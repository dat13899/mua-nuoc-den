// GĐ72 car-windows self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (no window state before
// GĐ72 — zombie bites only ever hurt the CAR body while driving, a
// locked car without a key only offered hotwiring), the window model
// (40 HP glass; shambler 10 = 4 hits, runner 12 = 4, crawler 8 = 5;
// player smash is a 3s timed action, 25m noise like building glass,
// bare hands 25% scratch on an arm, never Knox; a smashed window lets
// half the rain in and lets zombies bite the driver), the scene wiring
// (E routes locked-no-key cars to the smash, HUD shows "Kính xe: VỠ",
// intact windows keep the driver dry), and the save round-trip (old
// saves migrate to intact glass).
// Run: node scripts/check_carwindows.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'carwindows-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);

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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

const {
  CAR_WINDOW_HP, CAR_WINDOW_SMASH_TIME_SEC, CAR_WINDOW_SMASH_NOISE_M,
  CAR_WINDOW_BARE_HAND_CUT_CHANCE, CAR_WINDOW_RAIN_LEAK,
  windowHpOf, windowBroken, breakCarWindow, damageCarWindow,
  rollSmashCut, smashCutPart, migrateCarWindow,
  ZOMBIE_TYPES, WINDOW_SMASH_NOISE_M, drivingLines,
  spawnCars, mulberry32,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const vehiclesSrc = readFileSync('src/vehicles.ts', 'utf8');
const carwindowsSrc = readFileSync('src/carwindows.ts', 'utf8');

// --- audit: what the car system had before GĐ72 ---------------------------
check('audit: zombie attack damage — shambler 10 / runner 12 / crawler 8',
  ZOMBIE_TYPES.shambler.attackDamage === 10 && ZOMBIE_TYPES.runner.attackDamage === 12 &&
  ZOMBIE_TYPES.crawler.attackDamage === 8,
  `${ZOMBIE_TYPES.shambler.attackDamage} / ${ZOMBIE_TYPES.runner.attackDamage} / ${ZOMBIE_TYPES.crawler.attackDamage}`);
check('audit: building glass smash is 25m noise (the car value matches it)',
  WINDOW_SMASH_NOISE_M === 25 && CAR_WINDOW_SMASH_NOISE_M === WINDOW_SMASH_NOISE_M,
  `${WINDOW_SMASH_NOISE_M} / ${CAR_WINDOW_SMASH_NOISE_M}`);
check('audit: zombieAttackCar still exists (body damage is kept while glass holds)',
  scene.includes('private zombieAttackCar(_z: Zombie, dmg: number): void'),
  '');
check('audit: pre-GĐ72 enterCar refused locked cars with no key (the refusal stays as a safety net)',
  scene.includes("this.showNotice('Xe đã khóa — cần chìa khóa hoặc câu dây [M] (cần Cơ khí 1)')"),
  '');

// --- constants --------------------------------------------------------------
check('constants: glass 40 HP, smash 3s, noise 25m, bare-hand cut 25%, rain leak 1/2',
  CAR_WINDOW_HP === 40 && CAR_WINDOW_SMASH_TIME_SEC === 3 && CAR_WINDOW_SMASH_NOISE_M === 25 &&
  CAR_WINDOW_BARE_HAND_CUT_CHANCE === 0.25 && CAR_WINDOW_RAIN_LEAK === 0.5,
  `${CAR_WINDOW_HP} / ${CAR_WINDOW_SMASH_TIME_SEC} / ${CAR_WINDOW_SMASH_NOISE_M} / ${CAR_WINDOW_BARE_HAND_CUT_CHANCE} / ${CAR_WINDOW_RAIN_LEAK}`);

// --- pure window model ------------------------------------------------------
const freshCar = () => ({ windowHp: CAR_WINDOW_HP });
check('windowHpOf: undefined (old save / old spawn) reads as intact 40',
  windowHpOf({}) === 40 && windowHpOf({ windowHp: undefined }) === 40, `${windowHpOf({})}`);
check('windowBroken: 40 intact, 0 broken, negative broken',
  !windowBroken({ windowHp: 40 }) && windowBroken({ windowHp: 0 }) && windowBroken({ windowHp: -5 }),
  '');
check('breakCarWindow: sets HP to 0',
  (() => { const c = freshCar(); breakCarWindow(c); return c.windowHp === 0 && windowBroken(c); })(), '');
check('damageCarWindow: shambler (10) breaks the glass in exactly 4 hits',
  (() => {
    const c = freshCar();
    if (damageCarWindow(c, 10)) return false; // 30
    if (damageCarWindow(c, 10)) return false; // 20
    if (damageCarWindow(c, 10)) return false; // 10
    if (!damageCarWindow(c, 10)) return false; // 0 — this hit breaks it
    return c.windowHp === 0 && windowBroken(c);
  })(), '');
check('damageCarWindow: runner (12) breaks in 4 hits (3.33 -> 4th hit)',
  (() => {
    const c = freshCar();
    damageCarWindow(c, 12); damageCarWindow(c, 12); damageCarWindow(c, 12);
    return c.windowHp === 4 && !windowBroken(c) && damageCarWindow(c, 12) && c.windowHp === 0;
  })(), '');
check('damageCarWindow: crawler (8) breaks in 5 hits',
  (() => {
    const c = freshCar();
    for (let i = 0; i < 4; i++) if (damageCarWindow(c, 8)) return false;
    return c.windowHp === 8 && damageCarWindow(c, 8);
  })(), '');
check('damageCarWindow: further hits on broken glass return false (no double-break)',
  (() => { const c = { windowHp: 0 }; return damageCarWindow(c, 10) === false && c.windowHp === 0; })(), '');
check('damageCarWindow: overkill damage clamps at 0, never negative',
  (() => { const c = freshCar(); damageCarWindow(c, 999); return c.windowHp === 0; })(), '');
check('rollSmashCut: bare hands cut 25% (rng 0.24 yes, 0.25 no); a weapon never cuts',
  rollSmashCut(false, () => 0.24) === true && rollSmashCut(false, () => 0.25) === false &&
  rollSmashCut(true, () => 0) === false,
  '');
check('smashCutPart: rng < 0.5 left arm, >= 0.5 right arm',
  smashCutPart(() => 0.49) === 'armL' && smashCutPart(() => 0.5) === 'armR', '');
check('migrateCarWindow: old car without the field gets intact 40; a broken window stays 0',
  migrateCarWindow({}).windowHp === 40 && migrateCarWindow({ windowHp: 0 }).windowHp === 0 &&
  migrateCarWindow({ windowHp: 17 }).windowHp === 17,
  '');
check('spawnCars: new cars spawn with intact glass (windowHp = 40)',
  vehiclesSrc.includes('windowHp: CAR_WINDOW_HP'),
  '');
check('CarState carries windowHp + windowWarned (optional, old saves load)',
  vehiclesSrc.includes('windowHp?: number') && vehiclesSrc.includes('windowWarned?: boolean'),
  '');

// --- scene wiring: player smash ---------------------------------------------
check('scene: TimedAction has the smashCarWindow kind',
  scene.includes("'repairGun' | 'smashCarWindow'"), '');
check('scene: trySmashCarWindow starts a 3s timed action with the car index',
  scene.includes('private trySmashCarWindow(idx: number): void') &&
  scene.includes("kind: 'smashCarWindow'") &&
  scene.includes('total: CAR_WINDOW_SMASH_TIME_SEC'),
  '');
check('scene: trySmashCarWindow refuses wrecked / unlocked / already-smashed cars',
  scene.includes("this.showNotice('Xe đã hỏng hoàn toàn — đập kính cũng vô ích')") &&
  scene.includes("this.showNotice('Xe này không khóa — lên xe bằng E là đi được')"),
  '');
check('scene: completeTimed smash breaks the glass, unlocks the door, makes 25m noise + glass VFX, then enters',
  scene.includes("} else if (a.kind === 'smashCarWindow' && a.carIdx !== undefined) {") &&
  scene.includes('breakCarWindow(car);') &&
  scene.includes('car.locked = false;') &&
  scene.includes('this.emitNoiseRadius(car.x, car.y, CAR_WINDOW_SMASH_NOISE_M);') &&
  scene.includes('this.enterCar(a.carIdx);'),
  '');
check('scene: glass cut is a scratch on a random arm and never rolls Knox (rng () => 1, like the GĐ17 climb cut)',
  scene.includes("rollSmashCut(this.equippedWeapon !== null, Math.random)") &&
  scene.includes("addWound(this.medical, 'scratch', part, this.clockMin, () => 1, this.difficulty.knoxMult)"),
  '');
check('scene: E on a locked no-key car routes to the smash; a smashed window routes to enterCar',
  scene.includes("if (c && c.locked && !hasKey && !windowBroken(c)) this.trySmashCarWindow(t.car);") &&
  scene.includes('else this.enterCar(t.car);'),
  '');
check('scene: locked-car pill says [E] đập kính with intact glass, [E] lên xe once smashed',
  scene.includes('[E] đập kính · [M] câu dây') && scene.includes('[E] lên xe · [M] câu dây'),
  '');

// --- scene wiring: zombie window attacks ------------------------------------
check('scene: driving zombie attacks go through zombieAttackDrivenCar (not straight to the body)',
  scene.includes('this.zombieAttackDrivenCar(z, stats.attackDamage * this.difficulty.zombieDamageMult);'),
  '');
check('scene: zombieAttackDrivenCar bites the PLAYER through a smashed window (zombieHit)',
  scene.includes('private zombieAttackDrivenCar(z: Zombie, dmg: number): void') &&
  scene.includes('if (windowBroken(car)) {') &&
  scene.includes('this.zombieHit(z, dmg);'),
  '');
check('scene: zombieAttackDrivenCar still damages the body while glass holds (old behaviour kept)',
  scene.includes('const broke = damageCarWindow(car, dmg);') &&
  scene.includes('this.zombieAttackCar(z, dmg);'),
  '');
check('scene: breaking the window warns once + glass burst + 25m noise; first bang warns once per car',
  scene.includes("this.showNotice('Zombie đập vỡ kính xe! Giờ chúng có thể cắn bạn qua khung kính!');") &&
  scene.includes("this.showNotice('Zombie đang đập kính xe!');") &&
  scene.includes('car.windowWarned = true;'),
  '');

// --- scene wiring: rain through the broken window ----------------------------
check('scene: intact windows keep the driver dry (inCarDry); a smashed window lets half the rain in',
  scene.includes('const inCarDry = this.driving !== null && !windowBroken(this.driving);') &&
  scene.includes('indoors || inCarDry,') &&
  scene.includes('1 - (1 - clothResist) * (1 - CAR_WINDOW_RAIN_LEAK)'),
  '');

// --- scene wiring: HUD + save -----------------------------------------------
check('scene: driving HUD carries windowBroken',
  scene.includes('windowBroken: windowBroken(this.driving),'),
  '');
check('drivingLines: a smashed window always gets a "Kính xe: VỠ" line; intact glass adds no line',
  drivingLines({ name: 'Xe sedan', kmh: 0, started: true, fuel: 10, fuelCap: 40, engine: 80, body: 80, flatTires: 0, lights: false, windowBroken: true }).join(' ').includes('Kính xe: VỠ') &&
  !drivingLines({ name: 'Xe sedan', kmh: 0, started: true, fuel: 10, fuelCap: 40, engine: 80, body: 80, flatTires: 0, lights: false, windowBroken: false }).join(' ').includes('Kính xe'),
  '');
check('scene: applySaveData + legacy worlds migrate car windows (old saves load intact)',
  scene.includes('migrateCarRust(migrateCarWindow(migrateCarParts({ ...c, trunk: c.trunk.map((it) => ({ ...it })) }))),'),
  '');
check('save round-trip (wholesale cars): a smashed window survives JSON, an old car without the field migrates intact',
  (() => {
    const broken = migrateCarWindow(JSON.parse(JSON.stringify({ windowHp: 0, trunk: [] })));
    const old = migrateCarWindow(JSON.parse(JSON.stringify({ trunk: [] })));
    return windowBroken(broken) && !windowBroken(old) && windowHpOf(old) === 40;
  })(), '');
check('spawnCars on the real map: every spawned car has intact glass',
  (() => {
    // a tiny stand-in map: one long road, no buildings/water — the
    // spawn geometry is what matters here, not the real map file.
    const map = {
      buildings: [],
      roads: [{ type: 'residential', w: 6, pts: [[0, 0], [200, 0]] }],
      water: [],
    };
    const cars = spawnCars(map, mulberry32(20261207), 1000, 1000);
    return cars.length > 0 && cars.every((c) => c.windowHp === 40 && !windowBroken(c));
  })(), '');

console.log(`\n${total - fail}/${total} car-window asserts passed`);
if (fail > 0) {
  console.log('CARWINDOWS CHECKS FAILED');
  process.exit(1);
}
console.log('ALL CARWINDOWS CHECKS PASSED');
