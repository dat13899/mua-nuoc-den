import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ19 check (node, no browser): Hanoi 1993 two-wheelers (bicycle, Cub 81, Minsk),
// narrow alley fit, zero-fuel/silent bicycle, fall-off physics, authentic Hoàng Cầu
// landmarks & Hanoi 1993 items, and MapScene wiring.
// Run: node scripts/check_gd19_hanoi1993.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd19-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.BIKE_TYPES || !M.spawnHanoiBikes || !M.classifyHanoiLandmarks || !M.landmarkLootTable) {
  console.log('FAIL  GĐ19 modules missing (old code has no src/twowheel.ts or src/landmarks.ts)');
  console.log('\n1 GĐ19 CHECKS FAILED (of 1)');
  process.exit(1);
}
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const {
  BIKE_TYPES,
  BIKE_TYPE_IDS,
  CAR_TYPES,
  bikeCanFitAlley,
  bikeCanRide,
  bikeNoiseRadius,
  bikeFuelForDistance,
  bikeTopSpeed,
  bikeCorners,
  checkTwoWheelFall,
  spawnHanoiBikes,
  classifyHanoiLandmarks,
  landmarkLootTable,
  ITEM_DEFS,
  pointInPoly,
  insideAnyWater,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));

// --- 1. Two-wheeler types & alley fit ---
check('bikes: 3 Hanoi 1993 models (bicycle / cub50 / minsk)',
  BIKE_TYPE_IDS.length === 3 &&
  BIKE_TYPES.bicycle.name.includes('Phượng Hoàng') &&
  BIKE_TYPES.cub50.name.includes('Cub 81') &&
  BIKE_TYPES.minsk.name.includes('Minsk'),
);
check('alley clearance: all 3 bikes fit 1.2m Hanoi alley (sedan width 1.9m does not)',
  bikeCanFitAlley('bicycle', 1.2) &&
  bikeCanFitAlley('cub50', 1.2) &&
  bikeCanFitAlley('minsk', 1.2) &&
  CAR_TYPES.sedan.width > 1.2,
);

// --- 2. Bicycle vs Motorbike rules ---
const bikes = spawnHanoiBikes(map, 19930709, 32);
check('spawnHanoiBikes: spawns >= 20 two-wheelers on real Hoàng Cầu roads', bikes.length >= 20, bikes.length);
check('spawnHanoiBikes: no bike spawns inside water or buildings',
  bikes.every((bk) => !insideAnyWater(map, bk.x, bk.y) && !map.buildings.some((b) => pointInPoly(bk.x, bk.y, b.poly))),
);

const sampleBicycle = {
  id: 1, x: 0, y: 0, angle: 0, speed: 5, type: 'bicycle',
  engine: 100, body: 100, fuel: 0, started: true, lights: false, rack: [], color: 0x2d5e48,
};
const sampleCub = {
  id: 2, x: 0, y: 0, angle: 0, speed: 10, type: 'cub50',
  engine: 100, body: 100, fuel: 2, started: true, lights: false, rack: [], color: 0x3a6484,
};
const sampleMinsk = {
  id: 3, x: 0, y: 0, angle: 0, speed: 10, type: 'minsk',
  engine: 100, body: 100, fuel: 5, started: true, lights: false, rack: [], color: 0x7c3628,
};

check('bicycle: rides with 0 fuel, zero engine noise, zero fuel burn',
  bikeCanRide(sampleBicycle, 60) &&
  bikeNoiseRadius(sampleBicycle) === 0 &&
  bikeFuelForDistance('bicycle', 500) === 0,
);
check('motorbikes: Cub 81 quieter & more fuel-efficient than Minsk, Minsk carries more',
  bikeNoiseRadius(sampleCub) < bikeNoiseRadius(sampleMinsk) &&
  bikeFuelForDistance('cub50', 1000) < bikeFuelForDistance('minsk', 1000) &&
  BIKE_TYPES.minsk.rackKg > BIKE_TYPES.cub50.rackKg,
);
check('bike geometry: 4 corners returned cleanly', bikeCorners(sampleCub).length === 4);
check('bike speed: fatigue slows bicycle, engine scales motorbike',
  bikeTopSpeed(sampleBicycle, 100) > bikeTopSpeed(sampleBicycle, 20) &&
  bikeTopSpeed(sampleCub, 100) > bikeTopSpeed({ ...sampleCub, engine: 40 }, 100),
);
check('fall-off balance: high-speed crash throws rider off; slow zombie grab can pull rider off',
  checkTwoWheelFall(12, 'crash', () => 0.5).fell &&
  !checkTwoWheelFall(4, 'crash', () => 0.5).fell &&
  checkTwoWheelFall(2, 'zombie_grab', () => 0.1).fell &&
  !checkTwoWheelFall(10, 'zombie_grab', () => 0.1).fell,
);

// --- 3. Hanoi 1993 landmarks & cultural items ---
const landmarks = classifyHanoiLandmarks(map);
check('landmarks: classifies authentic Hoàng Cầu landmarks (>= 15 buildings)', landmarks.length >= 15, landmarks.length);
check('landmarks: includes multiple distinct landmark categories', new Set(landmarks.map((l) => l.kind)).size >= 3);
check('landmarks: market / clinic / bike_shop provide valid loot tables',
  landmarkLootTable('market') !== null &&
  landmarkLootTable('clinic') !== null &&
  landmarkLootTable('bike_shop') !== null,
);
const allLandmarkEntriesValid = ['market', 'clinic', 'bike_shop'].every((k) =>
  landmarkLootTable(k).entries.every((e) => Boolean(ITEM_DEFS[e.id])),
);
check('landmarks: every loot entry ID exists in ITEM_DEFS (no runtime undefined crash)', allLandmarkEntriesValid);
check('items: Hanoi 1993 cultural items exist (ao_mua / cao_sao_vang / phich_rang_dong / mi_miliket)',
  Boolean(ITEM_DEFS.ao_mua?.waterproof) &&
  Boolean(ITEM_DEFS.cao_sao_vang) &&
  Boolean(ITEM_DEFS.phich_rang_dong) &&
  Boolean(ITEM_DEFS.mi_miliket),
);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates Hanoi two-wheelers & landmarks',
  scene.includes("from '../twowheel'") &&
  scene.includes("from '../landmarks'") &&
  scene.includes('spawnHanoiBikes(') &&
  scene.includes('classifyHanoiLandmarks(') &&
  scene.includes('drawBike('),
);
check('wiring: Cao Sao Vàng handled in useMedical, motorbike refuel + zombie grab + joystick wired',
  scene.includes("inst.defId === 'cao_sao_vang'") &&
  scene.includes('tryRefuelNearestBike(') &&
  scene.includes("checkTwoWheelFall(this.ridingBike.speed, 'zombie_grab'") &&
  scene.includes('const mv = this.moveVector();'),
);

console.log(fail ? `\n${fail} GĐ19 CHECK(S) FAILED (of ${total})` : `\nALL GĐ19 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
