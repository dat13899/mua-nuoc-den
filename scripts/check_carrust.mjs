// GĐ83 logic self-check (node, no browser): bundles src/carrust.ts
// (via scripts/check-entry.ts) with esbuild and asserts the
// erosion-paced car rust — per-stage daily rates, the 45% loss by
// day 240 / 10% body floor, driven-day exemption, lazy settle
// (idempotent, complete-days only), body-repair clearing rust,
// labels / patches / tint, save migration, and the MapScene +
// uilayout + vehicles wiring. Run: node scripts/check_carrust.mjs
import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'carrust-bundle.mjs');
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
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const {
  RUST_PER_DAY,
  RUST_BODY_FLOOR,
  RUST_HUD_SHOW_AT,
  RUST_TINT_COLOR,
  rustLabel,
  migrateCarRust,
  applyRustDays,
  applyBodyRepairRust,
  rustPatchCount,
  rustPatchAlpha,
  rustPatchSpots,
  rustTintFor,
  erosionStage,
} = M;

const mkCar = (body, rustDay = 1, rust = 0, lastDrivenDay = undefined) => ({
  body,
  rust,
  rustDay,
  lastDrivenDay,
});

// --- rates: the table in carrust.ts ------------------------------------
// stage 0 = 0 (world still new, no rust at all)
check('stage 0 rate is 0 (days 1-30 do not rust)', RUST_PER_DAY[0] === 0, RUST_PER_DAY[0]);
check('stage 1 rate 0.10/day', approx(RUST_PER_DAY[1], 0.1), RUST_PER_DAY[1]);
check('stage 2 rate 0.20/day', approx(RUST_PER_DAY[2], 0.2), RUST_PER_DAY[2]);
check('stage 3 rate 0.25/day', approx(RUST_PER_DAY[3], 0.25), RUST_PER_DAY[3]);
check('stage 4 rate 0.30/day', approx(RUST_PER_DAY[4], 0.3), RUST_PER_DAY[4]);
check('body floor is 10 (rust never wrecks a car)', RUST_BODY_FLOOR === 10, RUST_BODY_FLOOR);

// days 1-30 (stage 0): a parked car does not rust at all
{
  const car = mkCar(100);
  const lost = applyRustDays(car, 30);
  check('days 1-30: no rust lost', lost === 0 && car.body === 100 && car.rust === 0, lost);
  check('days 1-30: watermark advances to 30', car.rustDay === 30, car.rustDay);
}
// stage 1 (days 31-60): 30 days x 0.10 = 3.0 lost
{
  const car = mkCar(100, 30);
  const lost = applyRustDays(car, 60);
  check('stage 1: 30 days x 0.10 = 3.0 lost', approx(lost, 3) && approx(car.body, 97) && approx(car.rust, 3), lost);
}
// stage 2 (days 61-120): 60 days x 0.20 = 12.0 lost
{
  const car = mkCar(100, 60);
  const lost = applyRustDays(car, 120);
  check('stage 2: 60 days x 0.20 = 12.0 lost', approx(lost, 12) && approx(car.body, 88) && approx(car.rust, 12), lost);
}
// stage 3 (days 121-240): 120 days x 0.25 = 30.0 lost
{
  const car = mkCar(100, 120);
  const lost = applyRustDays(car, 240);
  check('stage 3: 120 days x 0.25 = 30.0 lost', approx(lost, 30) && approx(car.body, 70) && approx(car.rust, 30), lost);
}
// full run day 1 -> 240: 3 + 12 + 30 = 45 lost, body 100 -> 55
{
  const car = mkCar(100);
  const lost = applyRustDays(car, 240);
  check('day 1->240: 45 lost, body 55, rust 45', approx(lost, 45) && approx(car.body, 55) && approx(car.rust, 45), lost);
}
// one year parked (day 365): +125 days x 0.30 = 37.5 -> body 17.5
{
  const car = mkCar(55, 240, 45);
  const lost = applyRustDays(car, 365);
  check('day 241->365: 37.5 more lost, body 17.5', approx(lost, 37.5) && approx(car.body, 17.5) && approx(car.rust, 82.5), lost);
}
// floor: a 100-body car parked forever stops at body 10 / rust 90
{
  const car = mkCar(100);
  const lost = applyRustDays(car, 1000);
  check('floor: body stops at 10, rust caps at 90', approx(lost, 90) && car.body === 10 && approx(car.rust, 90), `${lost}/${car.body}`);
  check('floor: watermark still advances past the floor', car.rustDay === 1000, car.rustDay);
}
// partial clamp at the floor: body 10.2 loses only 0.2, then stops
{
  const car = mkCar(10.2, 120);
  const lost = applyRustDays(car, 121);
  check('floor clamp: body 10.2 -> 10.0, rust 0.2', approx(lost, 0.2) && car.body === 10 && approx(car.rust, 0.2), lost);
  const lost2 = applyRustDays(car, 122);
  check('floor clamp: no more rust once at the floor', lost2 === 0 && car.body === 10, lost2);
}

// --- driven-day exemption ----------------------------------------------
// a car driven on day 45 does not rust that day (29 of 30 days rust)
{
  const car = mkCar(100, 30, 0, 45);
  const lost = applyRustDays(car, 60);
  check('driven day skipped: 29 x 0.10 = 2.9 lost', approx(lost, 2.9) && approx(car.body, 97.1), lost);
}
// a car driven on the only rust day loses nothing
{
  const car = mkCar(100, 30, 0, 31);
  const lost = applyRustDays(car, 31);
  check('only rust day driven: 0 lost', lost === 0 && car.body === 100, lost);
}
// lastDrivenDay on a stage-0 day changes nothing (no rust anyway)
{
  const car = mkCar(100, 1, 0, 15);
  const lost = applyRustDays(car, 30);
  check('driven day in stage 0: still 0 lost', lost === 0, lost);
}

// --- wrecked / already-broken cars --------------------------------------
{
  const car = mkCar(0, 1, 0);
  const lost = applyRustDays(car, 240);
  check('wrecked car (body 0): no rust', lost === 0 && car.rust === 0, lost);
  check('wrecked car: watermark still advances', car.rustDay === 240, car.rustDay);
}
{
  const car = mkCar(5, 1, 0);
  const lost = applyRustDays(car, 240);
  check('body 5 (below floor from crashes): no rust', lost === 0 && car.body === 5, lost);
}

// --- lazy settle: idempotent, complete-days only -------------------------
{
  const car = mkCar(100);
  applyRustDays(car, 240);
  const lost2 = applyRustDays(car, 240);
  check('idempotent: same throughDay settles nothing twice', lost2 === 0 && approx(car.body, 55), lost2);
}
{
  const car = mkCar(100, 60);
  const lost = applyRustDays(car, 30);
  check('throughDay <= rustDay: no-op, watermark unchanged', lost === 0 && car.rustDay === 60, lost);
}
{
  // two settles in a row equal one long settle (no double counting)
  const a = mkCar(100);
  applyRustDays(a, 120);
  applyRustDays(a, 240);
  const b = mkCar(100);
  applyRustDays(b, 240);
  check('split settle == one settle (3+12+30 = 45)', approx(a.body, b.body) && approx(a.rust, 45), `${a.body}/${b.body}`);
}

// --- labels ----------------------------------------------------------------
check('label: rust 0 = không', rustLabel(0) === 'không', rustLabel(0));
check('label: rust 4 = không (below HUD threshold)', rustLabel(4) === 'không', rustLabel(4));
check('label: rust 5 = nhẹ', rustLabel(5) === 'nhẹ', rustLabel(5));
check('label: rust 14 = nhẹ', rustLabel(14) === 'nhẹ', rustLabel(14));
check('label: rust 15 = vừa', rustLabel(15) === 'vừa', rustLabel(15));
check('label: rust 29 = vừa', rustLabel(29) === 'vừa', rustLabel(29));
check('label: rust 30 = nặng', rustLabel(30) === 'nặng', rustLabel(30));
check('label: rust 90 = nặng', rustLabel(90) === 'nặng', rustLabel(90));
check('HUD shows rust from 5', RUST_HUD_SHOW_AT === 5, RUST_HUD_SHOW_AT);

// --- body repair clears rust ----------------------------------------------
{
  const car = { rust: 20 };
  const r = applyBodyRepairRust(car, 12);
  check('repair +12 clears 12 rust (20 -> 8), not cleared', r.removed === 12 && car.rust === 8 && r.cleared === false, `${r.removed}/${car.rust}`);
}
{
  const car = { rust: 20 };
  const r = applyBodyRepairRust(car, 25);
  check('repair +25 clears all 20 rust, cleared=true', r.removed === 20 && car.rust === 0 && r.cleared === true, `${r.removed}/${car.rust}`);
}
{
  const car = { rust: 0 };
  const r = applyBodyRepairRust(car, 10);
  check('repair with no rust: removes 0, not cleared', r.removed === 0 && car.rust === 0 && r.cleared === false, `${r.removed}`);
}
{
  const car = {};
  const r = applyBodyRepairRust(car, 10);
  check('repair on car without rust field: 0 removed', r.removed === 0 && car.rust === 0, `${r.removed}`);
}

// --- migrate -----------------------------------------------------------------
{
  const car = migrateCarRust({});
  check('migrate: empty car -> rust 0, rustDay 1', car.rust === 0 && car.rustDay === 1, `${car.rust}/${car.rustDay}`);
}
{
  const car = migrateCarRust({ rust: 12, rustDay: 90, lastDrivenDay: 88 });
  check('migrate: existing rust fields untouched', car.rust === 12 && car.rustDay === 90 && car.lastDrivenDay === 88, `${car.rust}`);
}
{
  // save round-trip: JSON keeps the rust fields, old cars migrate to 0
  const saved = JSON.parse(JSON.stringify({ body: 55, rust: 45, rustDay: 240, lastDrivenDay: 200 }));
  const restored = migrateCarRust(saved);
  check('save round-trip: rust fields survive JSON', restored.rust === 45 && restored.rustDay === 240 && restored.lastDrivenDay === 200, '');
  const oldSaved = JSON.parse(JSON.stringify({ body: 80 }));
  const oldRestored = migrateCarRust(oldSaved);
  check('save round-trip: old car without rust migrates to 0/1', oldRestored.rust === 0 && oldRestored.rustDay === 1, '');
}

// --- patches + tint (visuals) -------------------------------------------------
check('patches: rust 0 -> 0 patches', rustPatchCount(0) === 0, rustPatchCount(0));
check('patches: rust 4 -> 0 patches', rustPatchCount(4) === 0, rustPatchCount(4));
check('patches: rust 5 -> 1 patch', rustPatchCount(5) === 1, rustPatchCount(5));
check('patches: rust 19 -> 2 patches', rustPatchCount(19) === 2, rustPatchCount(19));
check('patches: rust 34 -> 3 patches', rustPatchCount(34) === 3, rustPatchCount(34));
check('patches: rust 90 -> 6 patches (cap)', rustPatchCount(90) === 6, rustPatchCount(90));
check('patches: rust 100 -> still 6 (cap)', rustPatchCount(100) === 6, rustPatchCount(100));
check('patch alpha: 0.35 at rust 0', approx(rustPatchAlpha(0), 0.35), rustPatchAlpha(0));
check('patch alpha: 0.80 at rust 90', approx(rustPatchAlpha(90), 0.8), rustPatchAlpha(90));
check('patch alpha: capped at 0.85', approx(rustPatchAlpha(500), 0.85), rustPatchAlpha(500));
{
  const spots = rustPatchSpots({ x: 123.4, y: -56.7 });
  const spots2 = rustPatchSpots({ x: 123.4, y: -56.7 });
  check('patch spots: 6 spots per car', spots.length === 6, spots.length);
  check('patch spots: deterministic per car', JSON.stringify(spots) === JSON.stringify(spots2), '');
  check('patch spots: inside the car body (a -2.2..2.2, b -0.8..0.8, r 0.15..0.35)',
    spots.every((s) => s.a >= -2.2 && s.a <= 2.2 && s.b >= -0.8 && s.b <= 0.8 && s.r >= 0.15 && s.r <= 0.35), '');
  const other = rustPatchSpots({ x: 500, y: 300 });
  check('patch spots: different cars get different spots', JSON.stringify(spots) !== JSON.stringify(other), '');
}
{
  const color = 0xc0c0c0;
  check('tint: rust 0 keeps the original colour', rustTintFor(color, 0) === color, rustTintFor(color, 0).toString(16));
  const t45 = rustTintFor(color, 45);
  const t90 = rustTintFor(color, 90);
  const dist = (c) => {
    const r = ((c >> 16) & 0xff) - ((RUST_TINT_COLOR >> 16) & 0xff);
    const g = ((c >> 8) & 0xff) - ((RUST_TINT_COLOR >> 8) & 0xff);
    const b = (c & 0xff) - (RUST_TINT_COLOR & 0xff);
    return Math.sqrt(r * r + g * g + b * b);
  };
  check('tint: more rust = closer to rust brown', dist(t90) < dist(t45) && dist(t45) < dist(color), `${dist(t45).toFixed(1)}/${dist(t90).toFixed(1)}`);
  check('tint: rust 90 darkens and browns the colour', t90 < color, t90.toString(16));
}

// --- wiring: MapScene / vehicles / uilayout ------------------------------------
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const vehiclesSrc = readFileSync('src/vehicles.ts', 'utf8');
const uilayoutSrc = readFileSync('src/uilayout.ts', 'utf8');
const carrustSrc = readFileSync('src/carrust.ts', 'utf8');
check('vehicles.ts: CarState carries rust / rustDay / lastDrivenDay',
  vehiclesSrc.includes('rust?: number') && vehiclesSrc.includes('rustDay?: number') && vehiclesSrc.includes('lastDrivenDay?: number'), '');
check('vehicles.ts: spawn probe starts rust-free (rust 0, rustDay 1)',
  vehiclesSrc.includes('rust: 0,') && vehiclesSrc.includes('rustDay: 1,'), '');
check('MapScene: enterCar settles rust for complete days (dayNow - 1)',
  mapSceneSrc.includes('applyRustDays(car, dayNow - 1)'), '');
check('MapScene: daily tick settles rust for parked cars (day - 1)',
  mapSceneSrc.includes('applyRustDays(c, day - 1)'), '');
check('MapScene: driving stamps lastDrivenDay every frame',
  mapSceneSrc.includes('car.lastDrivenDay = clockParts(this.clockMin).day;'), '');
check('MapScene: sprite cars tint toward rust brown',
  mapSceneSrc.includes('rustTintFor(car.color, car.rust ?? 0)'), '');
check('MapScene: code-drawn cars get rust patches',
  mapSceneSrc.includes('rustPatchCount(car.rust ?? 0)') && mapSceneSrc.includes('rustPatchSpots(car)'), '');
check('MapScene: both body repairs clear rust (weld + scrap)',
  (mapSceneSrc.match(/applyBodyRepairRust\(car, gain\)/g) || []).length === 2, '');
check('MapScene: repair notice says "đã hết rỉ" when rust clears',
  mapSceneSrc.includes('đã hết rỉ'), '');
check('MapScene: driving HUD carries the rust level',
  mapSceneSrc.includes('rust: Math.round(this.driving.rust ?? 0),'), '');
check('MapScene: old cars migrate rust on load (applySaveData + legacy)',
  (mapSceneSrc.match(/migrateCarRust\(migrateCarWindow\(migrateCarParts/g) || []).length === 2, '');
check('uilayout: DrivingHudData carries rust',
  uilayoutSrc.includes('rust?: number;'), '');
check('uilayout: driving lines show "Rỉ: <nhãn> (%)" from rust 5',
  uilayoutSrc.includes('Rỉ: ${rustLabel(d.rust ?? 0)} (${Math.round(d.rust ?? 0)}%)'), '');
check('carrust.ts: documents the deliberate vanilla extension (no time-based rust in B42)',
  carrustSrc.includes('KHÔNG phải cơ chế vanilla') && carrustSrc.includes('MỞ RỘNG'), '');
check('carrust.ts: rust touches body only — no other car-part field is read or written',
  !/\.battery|\.tireWear|\.brakes|\.engine/.test(carrustSrc) && carrustSrc.includes('KHÔNG động vào'), '');

unlinkSync(out);
console.log(`\n${total - fail}/${total} carrust asserts passed`);
if (fail > 0) {
  console.log('ALL CARRUST CHECKS FAILED');
  process.exit(1);
}
console.log('ALL CARRUST CHECKS PASSED');
