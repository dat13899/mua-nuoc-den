// Đợt 4 loop4-bicycle — Xe đạp 3D (phương tiện mới rất Hà Nội, CHƯA
// CÓ trong Zomboid vanilla lẫn game 2D/3D): im lặng (độ ồn 0, không
// kéo zombie), không tốn xăng, nhanh gấp đôi đi bộ, chậm hơn xe máy,
// tốn thể lực khi đạp, hết thể lực thì chỉ đạp được nhanh như đi bộ.
// Tình trạng chỉ có khung + lốp (không động cơ/ắc-quy), giỏ xe 5kg,
// cán zombie trừ 3 khung (nặng hơn xe máy vì khung nhẹ).
// Pure-logic self-check (node, no browser): bundles the pure logic
// in src/renderer3d/vehicles3d.ts with esbuild and asserts speed,
// stamina, noise, wear, repair and the scene wiring in main3d.ts.
// Run: node scripts/check_bicycle3d.mjs
// Fail-on-old: FAILS on master d886b9b (no 'bicycle' kind, no
// BICYCLE3D, no bicycle branch in main3d.ts at all).
// loop6-bicycle-speedo: the speedo section FAILS on master fc7100f
// (no bicycleMeasuredKmh, HUD reads instant speed, joystick can't drive).
import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
import { buildSyncCached } from './check-bundle-cache.mjs';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'bicycle3d-bundle.mjs');
buildSyncCached({
  entryPoints: ['src/renderer3d/vehicles3d.ts'],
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
  BICYCLE3D,
  rollBicycleCondition,
  bicycleMaxSpeed,
  bicycleMeasuredKmh,
  bicyclePedalDrainPerSec,
  bicycleRunOverZombie,
  trunkCapacityKg,
  repairPart,
  isVehicleDead,
  Vehicle3DManager,
} = M;
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const vehSrc = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8');
const checkAllSrc = readFileSync('scripts/check_all.mjs', 'utf8');

// Deterministic rand (LCG) for distribution checks.
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const mkBike = (over = {}) => ({
  body: 80, engine: 100, battery: 100, tires: 80,
  hasKey: true, hotwired: false, engineOff: false, ...over,
});

// --- Constants -----------------------------------------------------------
check('bicycle max speed 15 (2x walk 7.8, slower than motorbike 24)', BICYCLE3D.maxSpeed === 15, BICYCLE3D.maxSpeed);
check('bicycle pedals at 6 stamina/sec at full speed', BICYCLE3D.pedalStaminaPerSec === 6, BICYCLE3D.pedalStaminaPerSec);
check('exhausted bicycle caps at walk speed 7.8', BICYCLE3D.exhaustedMaxSpeed === 7.8, BICYCLE3D.exhaustedMaxSpeed);
check('bicycle noise radius is 0 (silent, pulls no zombies)', BICYCLE3D.noiseRadiusM === 0, BICYCLE3D.noiseRadiusM);
check('bicycle basket holds 5kg', BICYCLE3D.trunkKg === 5 && trunkCapacityKg('bicycle') === 5, `${BICYCLE3D.trunkKg}/${trunkCapacityKg('bicycle')}`);
check('bicycle run-over needs speed > 8 (slower kill than car/bike 5.5)', BICYCLE3D.runOverMinSpeed === 8, BICYCLE3D.runOverMinSpeed);
check('bicycle run-over costs 3 body (fragile frame)', BICYCLE3D.bodyDamagePerZombie === 3, BICYCLE3D.bodyDamagePerZombie);
check('bicycle reverse is slow (max 4)', BICYCLE3D.reverseMax === 4, BICYCLE3D.reverseMax);

// --- Spawn condition: frame + tires only, no engine/battery/key --------
{
  const rand = lcg(4242);
  let worn = 0, good = 0;
  for (let i = 0; i < 1000; i++) {
    const c = rollBicycleCondition(rand);
    check('bicycle spawn condition clamped 0-100', c.body >= 0 && c.body <= 100 && c.tires >= 0 && c.tires <= 100, JSON.stringify(c));
    if (i > 50) break;
    if (c.body < 60) worn++;
    if (c.body >= 80) good++;
    check('bicycle spawn has no engine/battery/key fields', c.engine === undefined && c.battery === undefined && c.hasKey === undefined, JSON.stringify(c));
  }
  const rand2 = lcg(777);
  worn = 0; good = 0;
  for (let i = 0; i < 1000; i++) {
    const c = rollBicycleCondition(rand2);
    if (c.body < 60) worn++;
    if (c.body >= 80) good++;
  }
  check('worn bicycles are common (>40% body < 60)', worn / 1000 > 0.4, worn / 1000);
  check('good bicycles are rare (<30% body >= 80)', good / 1000 < 0.3, good / 1000);
}

// --- Max speed -------------------------------------------------------------
check('perfect bicycle runs at 15', bicycleMaxSpeed(mkBike(), 100) === 15, bicycleMaxSpeed(mkBike(), 100));
check('bad tires (10) cut bicycle speed to 0.55x (8.25)', Math.abs(bicycleMaxSpeed(mkBike({ tires: 10 }), 100) - 8.25) < 1e-9, bicycleMaxSpeed(mkBike({ tires: 10 }), 100));
check('worn tires (40) cut bicycle speed to 0.85x (12.75)', Math.abs(bicycleMaxSpeed(mkBike({ tires: 40 }), 100) - 12.75) < 1e-9, bicycleMaxSpeed(mkBike({ tires: 40 }), 100));
check('heavy damage (body 20) cuts bicycle speed to 0.7x (10.5)', Math.abs(bicycleMaxSpeed(mkBike({ body: 20 }), 100) - 10.5) < 1e-9, bicycleMaxSpeed(mkBike({ body: 20 }), 100));
check('exhausted rider (stamina 0) caps at walk speed 7.8', bicycleMaxSpeed(mkBike(), 0) === 7.8, bicycleMaxSpeed(mkBike(), 0));
check('exhausted rider on a worn bike caps below walk speed', Math.abs(bicycleMaxSpeed(mkBike({ tires: 10 }), 0) - 7.8) < 1e-9, bicycleMaxSpeed(mkBike({ tires: 10 }), 0));
check('low stamina (4) still pedals at full speed', bicycleMaxSpeed(mkBike(), 4) === 15, bicycleMaxSpeed(mkBike(), 4));

// --- Pedal stamina drain -----------------------------------------------------
check('standing still on a bicycle drains no stamina', bicyclePedalDrainPerSec(0) === 0, bicyclePedalDrainPerSec(0));
check('pedaling at full speed drains 6/sec', bicyclePedalDrainPerSec(15) === 6, bicyclePedalDrainPerSec(15));
check('pedaling at half speed drains 3/sec', Math.abs(bicyclePedalDrainPerSec(7.5) - 3) < 1e-9, bicyclePedalDrainPerSec(7.5));
check('drain never exceeds 6/sec even past max speed', bicyclePedalDrainPerSec(99) === 6, bicyclePedalDrainPerSec(99));

// --- Speedometer (loop6-bicycle-speedo) --------------------------------------
// Đồng hồ đo quãng đường THỰC / thời gian thực, không phải tốc độ tức
// thời — tốc độ tức thời về 0 ngay khi nhả W (giảm tốc 3,2/s) nên đồng
// hồ cũ luôn hiện 0 với input kiểu tap dù xe vẫn đang lăn.
check('bicycleMeasuredKmh helper exists', typeof bicycleMeasuredKmh === 'function', typeof bicycleMeasuredKmh);
if (typeof bicycleMeasuredKmh === 'function') {
  check('full speed: 15 m/s over 0.3s shows 18 km/h', bicycleMeasuredKmh(4.5, 0.3) === 18, bicycleMeasuredKmh(4.5, 0.3));
  check('half speed: 7.5 m/s shows 9 km/h', bicycleMeasuredKmh(2.25, 0.3) === 9, bicycleMeasuredKmh(2.25, 0.3));
  check('coasting tap: 3 m/s shows 4 km/h (not 0)', bicycleMeasuredKmh(0.9, 0.3) === 4, bicycleMeasuredKmh(0.9, 0.3));
  check('standing still shows 0 km/h', bicycleMeasuredKmh(0, 0.3) === 0, bicycleMeasuredKmh(0, 0.3));
  check('zero/negative sample window shows 0, never NaN', bicycleMeasuredKmh(4.5, 0) === 0 && bicycleMeasuredKmh(4.5, -1) === 0 && bicycleMeasuredKmh(-1, 0.3) === 0, 'bad guard');
}

// --- Running over zombies ------------------------------------------------------
{
  const b = mkBike({ body: 50, tires: 50 });
  check('one zombie run over on a bicycle: body -3, tires -1.5', bicycleRunOverZombie(b) === 47 && Math.abs(b.tires - 48.5) < 1e-9, `${b.body}/${b.tires}`);
  const wreck = mkBike({ body: 2, tires: 10 });
  check('bicycle body clamps at 0, never negative', bicycleRunOverZombie(wreck) === 0, wreck.body);
  check('bicycle with body 0 is dead (frame snapped)', isVehicleDead(mkBike({ body: 0 })), 'not dead');
  check('healthy bicycle is not dead', !isVehicleDead(mkBike()), 'dead');
}

// --- Repair (shared with motor vehicles, frame + tires only) --------------------
check('bicycle frame repairs +10 per scrap', (() => { const v = mkBike({ body: 50 }); return repairPart(v, 'body', 1, 1).ok && v.body === 60; })(), 'frame repair failed');
check('bicycle tires repair +10 per scrap', (() => { const v = mkBike({ tires: 50 }); return repairPart(v, 'tires', 1, 1).ok && v.tires === 60; })(), 'tire repair failed');

// --- Manager serialize / applySave round-trip (bicycle appended after cars/bikes) ---
{
  const { Scene } = await import('three');
  const mgr = new Vehicle3DManager(new Scene());
  const fake = {
    id: 22, kind: 'bicycle', name: 'Xe đạp Phượng Hoàng', x: 0, z: 0, yaw: 0, speed: 0,
    fuel: 100, maxFuel: 100, group: null, headlight: null,
    body: 55, engine: 100, battery: 100, tires: 40, hasKey: true, hotwired: false,
    engineOff: false, trunk: [{ id: 'scrap', qty: 2 }], smoke: null,
  };
  mgr.vehicles.push(fake);
  const saved = mgr.serialize();
  check('serialize keeps bicycle frame/tires/basket', saved.length === 1 && saved[0].body === 55 && saved[0].tires === 40 && saved[0].trunk[0].qty === 2, JSON.stringify(saved[0]));
  fake.body = 90; fake.tires = 90; fake.trunk = [];
  mgr.applySave(saved);
  check('applySave restores the saved bicycle', fake.body === 55 && fake.tires === 40 && fake.trunk.length === 1, `${fake.body}/${fake.tires}`);
}

// --- Scene wiring (source greps) ---------------------------------------------------
check('vehicles3d: bicycle kind exists', /'bicycle'/.test(vehSrc) && /kind: 'car' \| 'motorbike' \| 'bicycle'/.test(vehSrc), 'no bicycle kind');
check('vehicles3d: bicycle mesh builder exists', /buildBicycleMesh/.test(vehSrc), 'no buildBicycleMesh');
check('vehicles3d: bicycles spawn on the map (appended after cars/bikes)', /tryAdd\(ax, az, yaw, 'bicycle'\)/.test(vehSrc), 'no bicycle spawn');
check('vehicles3d: bicycle trunk capacity is 5kg', /bicycle: 5/.test(vehSrc), 'no 5kg basket');
check('main3d: driving loop branches on bicycle', /drivingVehicle\.kind === 'bicycle'/.test(mainSrc), 'no bicycle driving branch');
check('main3d: bicycle uses its own max speed', /bicycleMaxSpeed\(drivingVehicle/.test(mainSrc), 'no bicycleMaxSpeed call');
check('main3d: pedaling drains stamina', /bicyclePedalDrainPerSec/.test(mainSrc) && /state\.stamina/.test(mainSrc), 'no pedal drain');
check('main3d: bicycle makes no engine noise', /NOISE_RADIUS_3D\.car/.test(mainSrc) && /kind !== 'bicycle'/.test(mainSrc), 'bicycle still makes car noise');
check('main3d: bicycle run-over needs higher speed + costs 3 frame', /bicycleRunOverZombie\(drivingVehicle\)/.test(mainSrc) && /runOverMinSpeed/.test(mainSrc), 'no bicycle run-over');
check('vehicles3d: prompt says "Lên xe đạp"', /Lên xe đạp/.test(vehSrc), 'no bicycle prompt');
check('main3d: bicycle modal shows frame/tires/basket only (no engine/battery/fuel)', /Xe đạp/.test(mainSrc) && /Giỏ xe/.test(mainSrc) && !/bicycle.*Động cơ/.test(mainSrc), 'bicycle modal shows engine');
check('main3d: bicycle needs no key and no engine start', /startEngine\(v\)/.test(mainSrc) && /kind === 'bicycle'/.test(mainSrc), 'bicycle still needs a key/start');
check('main3d: R refuel does nothing on a bicycle', mainSrc.includes("e.code === kb().fuel") && /v\.kind !== 'bicycle'/.test(mainSrc), 'R refuels a bicycle');
check('main3d: HUD shows bicycle speed + frame/tires while riding', /Xe đạp/.test(mainSrc) && /km\/h/.test(mainSrc), 'no bicycle HUD');
// loop6-bicycle-speedo: đồng hồ đo quãng đường thực (không đọc tốc độ
// tức thời nữa) + joystick cảm ứng lái được xe (trước đây nhánh lái chỉ
// đọc phím nên trên điện thoại không đạp được, tốc độ kẹt 0).
check('main3d: bicycle speedo measures real displacement', /bicycleDisplayKmh\(\)/.test(mainSrc) && /bicycleMeasuredKmh\(/.test(mainSrc) && !/Math\.abs\(drivingVehicle\.speed\) \* BICYCLE3D\.kmhFactor/.test(mainSrc), 'HUD still reads instant speed');
check('main3d: bicycle speedo sample resets off-bike', /bikeSpeedSample = null/.test(mainSrc) && /bikeSpeedSample/.test(mainSrc), 'no speedo sample reset');
check('main3d: touch joystick drives vehicles', /touchMoveZ < -0\.25/.test(mainSrc) && /touchMoveX < -0\.25/.test(mainSrc) && /const accel = keyAccel !== 0 \? keyAccel : touchAccel;/.test(mainSrc), 'joystick does not drive');
check('check_all: bicycle check is registered', /check_bicycle3d\.mjs/.test(checkAllSrc), 'check not registered in check_all');

console.log(`\n${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
