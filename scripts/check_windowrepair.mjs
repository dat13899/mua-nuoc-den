// GĐ73 window-repair self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (no window pane before
// GĐ73 — a smashed car window stayed smashed; the only window tool was
// a screwdriver already in the game for other jobs), the donor rule
// (wrecked / undrivable / body < 50 — a good car is refused), the B42
// gates (screwdriver + Mechanics 3 both ways, pane 3 kg), the scene
// wiring (Tháo kính / Lắp kính pills win over the car pill, timed
// actions re-validate + pay Mechanics XP, a full bag drops the pane
// at your feet), the HUD (install clears "Kính xe: VỠ") and the save
// round-trip (pane is a normal item, windowHp already persisted).
// Run: node scripts/check_windowrepair.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'windowrepair-bundle.mjs');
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

const {
  WINDOW_REMOVE_MECHANICS, WINDOW_INSTALL_MECHANICS, WINDOW_DONOR_BODY_MAX,
  WINDOW_WORK_TIME_SEC, isWindowDonor, canRemoveWindow, canInstallWindow,
  removeWindow, installWindow,
  CAR_WINDOW_HP, windowHpOf, windowBroken, breakCarWindow, migrateCarWindow,
  ITEM_DEFS, SKILL_XP, drivingLines, spawnCars, mulberry32,
  carWrecked, carCanDrive, makeItem,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const itemsSrc = readFileSync('src/items.ts', 'utf8');
const skillsSrc = readFileSync('src/skills.ts', 'utf8');

// --- audit: what the game had before GĐ73 -----------------------------------
// A full CarState (spawnCars fills the rest); only the fields the
// window rules read are varied here.
const mkCar = (o = {}) => ({
  x: 0, y: 0, angle: 0, speed: 0, type: 'sedan', engine: 80, body: 80,
  fuel: 20, locked: false, keyKind: 'none', hasKey: false, hotwired: false,
  started: false, lights: false, flatTires: 0, windowHp: 40, trunk: [],
  lowWarned: false, color: 0x888888, battery: 80, tireWear: 80, brakes: 80,
  ...o,
});
check('audit: screwdriver already exists as a tool (the B42 window tool)',
  ITEM_DEFS.screwdriver?.kind === 'tool', `${ITEM_DEFS.screwdriver?.kind}`);
check('audit: spawn body 40-100 / engine 30-100 (donor pool exists at spawn)',
  readFileSync('src/vehicles.ts', 'utf8').includes('probe.body = Math.round(40 + rng() * 60)') &&
  readFileSync('src/vehicles.ts', 'utf8').includes('probe.engine = Math.round(30 + rng() * 70)'),
  '');
check('audit: enterCar refuses wrecked cars (a wrecked donor has no usable car pill)',
  scene.includes("this.showNotice('Xe đã hỏng hoàn toàn — không lái được nữa')"),
  '');
check('audit: GĐ72 left the window unrepairable ("lắp kính mới để phase sau" is this phase)',
  readFileSync('src/carwindows.ts', 'utf8').includes('lắp kính mới cần'),
  '');

// --- constants --------------------------------------------------------------
check('constants: Mechanics 3 / 3, donor body < 50, work 15s, pane 3 kg',
  WINDOW_REMOVE_MECHANICS === 3 && WINDOW_INSTALL_MECHANICS === 3 &&
  WINDOW_DONOR_BODY_MAX === 50 && WINDOW_WORK_TIME_SEC === 15 &&
  ITEM_DEFS.car_window?.weight === 3 && ITEM_DEFS.car_window?.kind === 'misc',
  `${WINDOW_REMOVE_MECHANICS}/${WINDOW_INSTALL_MECHANICS}/${WINDOW_DONOR_BODY_MAX}/${WINDOW_WORK_TIME_SEC}/${ITEM_DEFS.car_window?.weight}`);
check('item def: car_window is "Kính xe", misc, 3 kg (B42 Front Window weight)',
  itemsSrc.includes("car_window: { id: 'car_window', name: 'Kính xe', kind: 'misc', weight: 3 }"),
  '');
check('XP: mechanicsWindow is 8 (a job like hotwiring)',
  SKILL_XP.mechanicsWindow === 8 && skillsSrc.includes('mechanicsWindow: 8,'),
  `${SKILL_XP.mechanicsWindow}`);

// --- donor rule -------------------------------------------------------------
check('donor: wrecked car (body 0) is a donor',
  isWindowDonor(mkCar({ body: 0 })), '');
check('donor: fuel-empty car is a donor (cannot drive)',
  isWindowDonor(mkCar({ fuel: 0 })), '');
check('donor: dead-engine car is a donor (cannot drive)',
  isWindowDonor(mkCar({ engine: 0 })), '');
check('donor: dead-battery car is a donor (cannot drive)',
  isWindowDonor(mkCar({ battery: 0 })), '');
check('donor: beaten-up car (body 49) is a donor',
  isWindowDonor(mkCar({ body: 49 })), '');
check('donor: body exactly 50 + drivable is NOT a donor (the line is < 50)',
  !isWindowDonor(mkCar({ body: 50 })), '');
check('donor: good car (body 90, fuel, engine, battery) is NOT a donor',
  !isWindowDonor(mkCar({ body: 90 })), '');
check('donor: mirror — isWindowDonor agrees with carWrecked/carCanDrive on spawned cars',
  (() => {
    const map = {
      buildings: [],
      roads: [{ type: 'residential', w: 6, pts: [[0, 0], [2000, 0]] }],
      water: [],
    };
    for (let seed = 1; seed <= 5; seed++) {
      for (const c of spawnCars(map, mulberry32(seed), 1000, 1000)) {
        const want = carWrecked(c) || !carCanDrive(c) || c.body < WINDOW_DONOR_BODY_MAX;
        if (isWindowDonor(c) !== want) return false;
      }
    }
    return true;
  })(), '');
check('donor pool: spawned cars include donors (body < 50 exists at spawn)',
  (() => {
    const map = {
      buildings: [],
      roads: [{ type: 'residential', w: 6, pts: [[0, 0], [2000, 0]] }],
      water: [],
    };
    let donors = 0;
    let totalCars = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const cars = spawnCars(map, mulberry32(seed), 1000, 1000);
      totalCars += cars.length;
      donors += cars.filter((c) => isWindowDonor(c)).length;
    }
    return totalCars > 0 && donors > 0;
  })(), '');

// --- remove gate ------------------------------------------------------------
const donor = () => mkCar({ body: 45 });
check('canRemoveWindow: donor + intact + tool + Mechanics 3 is OK',
  canRemoveWindow(donor(), 3, true).ok === true, '');
check('canRemoveWindow: broken glass refuses with reason broken',
  canRemoveWindow(mkCar({ body: 45, windowHp: 0 }), 3, true).reason === 'broken', '');
check('canRemoveWindow: good car refuses with reason notDonor',
  canRemoveWindow(mkCar({ body: 90 }), 3, true).reason === 'notDonor', '');
check('canRemoveWindow: Mechanics 2 refuses with reason skill',
  canRemoveWindow(donor(), 2, true).reason === 'skill', '');
check('canRemoveWindow: no screwdriver refuses with reason tool',
  canRemoveWindow(donor(), 3, false).reason === 'tool', '');
check('removeWindow: donor glass goes to HP 0 (broken)',
  (() => { const c = donor(); removeWindow(c); return c.windowHp === 0 && windowBroken(c); })(), '');

// --- install gate -----------------------------------------------------------
const smashed = () => mkCar({ body: 80, windowHp: 0 });
check('canInstallWindow: smashed + pane + tool + Mechanics 3 is OK',
  canInstallWindow(smashed(), 3, true, true).ok === true, '');
check('canInstallWindow: intact glass refuses with reason intact',
  canInstallWindow(mkCar({ body: 80 }), 3, true, true).reason === 'intact', '');
check('canInstallWindow: no pane refuses with reason pane',
  canInstallWindow(smashed(), 3, true, false).reason === 'pane', '');
check('canInstallWindow: Mechanics 2 refuses with reason skill',
  canInstallWindow(smashed(), 2, true, true).reason === 'skill', '');
check('canInstallWindow: no screwdriver refuses with reason tool',
  canInstallWindow(smashed(), 3, false, true).reason === 'tool', '');
check('installWindow: smashed glass returns to full 40 HP',
  (() => { const c = smashed(); installWindow(c); return c.windowHp === CAR_WINDOW_HP && !windowBroken(c); })(), '');

// --- scene wiring: pills ----------------------------------------------------
check('scene: InteractKind has removeWindow / installWindow pill kinds',
  scene.includes("| 'removeWindow'") && scene.includes("| 'installWindow'"),
  '');
check('scene: window pills win over the car pill (dist - 0.5, like the GĐ60 wash pill)',
  scene.includes("kind: 'removeWindow',") && scene.includes('dist: carBestD - 0.5,') &&
  scene.includes("kind: 'installWindow',"),
  '');
check('scene: remove pill needs donor + intact glass + screwdriver + Mechanics 3',
  scene.includes('isWindowDonor(c)') && scene.includes('mechLv >= WINDOW_REMOVE_MECHANICS'),
  '');
check('scene: install pill needs smashed glass + a pane in the bag + screwdriver + Mechanics 3',
  scene.includes("countOfDef(this.inventory, 'car_window') >= 1") &&
  scene.includes('mechLv >= WINDOW_INSTALL_MECHANICS'),
  '');
check('scene: E dispatches the window pills to tryRemoveCarWindow / tryInstallCarWindow',
  scene.includes("} else if (t.kind === 'removeWindow' && t.car !== undefined) {") &&
  scene.includes('this.tryRemoveCarWindow(t.car);') &&
  scene.includes("} else if (t.kind === 'installWindow' && t.car !== undefined) {") &&
  scene.includes('this.tryInstallCarWindow(t.car);'),
  '');
check('scene: tryRemoveCarWindow / tryInstallCarWindow start 15s timed actions (x Mechanics time mult)',
  scene.includes('private tryRemoveCarWindow(idx: number): void') &&
  scene.includes('private tryInstallCarWindow(idx: number): void') &&
  scene.includes("kind: 'removeWindow',") && scene.includes("kind: 'installWindow',") &&
  scene.includes('WINDOW_WORK_TIME_SEC * mechanicsTimeMult('),
  '');
check('scene: TimedAction has the removeWindow / installWindow kinds',
  scene.includes("'smashCarWindow' | 'removeWindow' | 'installWindow'"),
  '');

// --- scene wiring: completion -----------------------------------------------
check('scene: completeTimed removeWindow re-validates, strips the glass, pays Mechanics XP, bags the pane',
  scene.includes("} else if (a.kind === 'removeWindow' && a.carIdx !== undefined) {") &&
  scene.includes('removeWindow(car);') &&
  scene.includes("this.gainSkillXp('mechanics', SKILL_XP.mechanicsWindow);") &&
  scene.includes("makeItem('car_window')"),
  '');
check('scene: a full bag drops the stripped pane at your feet instead of losing it (GĐ57 rule)',
  scene.includes("this.groundItems.push({ x: this.player.x, y: this.player.y, item: pane });"),
  '');
check('scene: completeTimed installWindow re-validates, consumes one pane, restores full HP, pays XP',
  scene.includes("} else if (a.kind === 'installWindow' && a.carIdx !== undefined) {") &&
  scene.includes('installWindow(car);') &&
  scene.includes('this.inventory.removeItem(pane!);'),
  '');
check('scene: refusal notices cover every gate reason (broken / notDonor / skill / tool / intact / pane)',
  scene.includes("this.showNotice(this.windowGateNotice(gate.reason, 'remove'))") &&
  scene.includes("this.showNotice(this.windowGateNotice(gate.reason, 'install'))") &&
  scene.includes("if (reason === 'notDonor') return 'Chỉ tháo kính ở xe hỏng thôi"),
  '');

// --- HUD + save ---------------------------------------------------------------
check('HUD: installing the pane clears "Kính xe: VỠ" (drivingLines, windowBroken false)',
  !drivingLines({ name: 'Xe sedan', kmh: 0, started: true, fuel: 10, fuelCap: 40, engine: 80, body: 80, flatTires: 0, lights: false, windowBroken: false }).join(' ').includes('Kính xe'),
  '');
check('save round-trip: a pane survives JSON as a normal item; a fitted window stays 40 HP',
  (() => {
    const pane = makeItem('car_window');
    const back = JSON.parse(JSON.stringify(pane));
    const car = JSON.parse(JSON.stringify({ windowHp: 0, trunk: [] }));
    installWindow(car);
    return back.defId === 'car_window' && car.windowHp === 40 && !windowBroken(car);
  })(), '');
check('save: old car without windowHp still migrates intact (GĐ72 migrate kept)',
  migrateCarWindow(JSON.parse(JSON.stringify({ trunk: [] }))).windowHp === 40 &&
  windowHpOf(JSON.parse(JSON.stringify({}))) === 40,
  '');

console.log(`\n${total - fail}/${total} window-repair asserts passed`);
if (fail > 0) {
  console.log('WINDOWREPAIR CHECKS FAILED');
  process.exit(1);
}
console.log('ALL WINDOWREPAIR CHECKS PASSED');
