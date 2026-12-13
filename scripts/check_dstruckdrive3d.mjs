// check_dstruckdrive3d.mjs — đợt 46: xe tải LÁI ĐƯỢC thành billboard
// DS 4 hướng (DÙNG LẠI hệ dstruck3d.ts + art 4 hướng K250 đã duyệt
// đợt 45, cờ CHUNG ?dstruck=0 với xe tải đỗ — không art mới, không
// cờ riêng, không động xe tải đỗ).
// - Thiết kế đã chốt: 4 xe tải/quận (đường w ≥ 8), ngủ được như xe
//   con (cùng mọi số carsleep), cốp 80kg (bảng 2D CAR_TYPES truck),
//   tốc độ tối đa 16 (20 × 22/28), gia tốc 16 (24 × 4/6), xăng roll
//   25–75 như xe con, màu CAR_COLORS (khớp art base nhạt đã duyệt).
// - Xe tải KHÔNG có mesh 3D cũ (chưa từng tồn tại trong game 3D) nên
//   `?dstruck=0` nghĩa là xe tải lái vẫn lái được nhưng VÔ HÌNH
//   (không fallback hộp 3D). Prefix 'dstruckdrive-*' (không phải
//   'dstruck-*') để bộ đếm autotest dstruck (startsWith('dstruck-'))
//   không đếm nhầm xe lái vào xe đỗ.
// - drawCallsEst là stat của city mesh (cityResult.stats) — billboard
//   xe lái thêm vào scene nên cap CITY_DRAW_CALLS_CAP 26 không đổi.
// Pure-logic self-check (node, no browser).
// Run: node scripts/check_dstruckdrive3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master fae1a7ba
// (vehicles3d.ts chỉ có car | motorbike | bicycle, không có xe tải).
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-dstruckdrive3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dstruckdrive3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (vehicles3d/carsleep3d missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { VEHICLES3D, rollVehicleFuel, trunkAdd, trunkCapacityKg, carSleepBlocker } = m;

const vehiclesSrc = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8');
const carsleepSrc = readFileSync('src/renderer3d/carsleep3d.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// ---------- 1) Cốp 80kg + xăng 25–75 (pure) ----------
// Bảng 2D src/vehicles.ts CAR_TYPES truck trunkKg 80 / topSpeed 22 /
// accel 4 — 3D theo đúng bảng này (xe con 30kg, xăng 25–75).
assert(VEHICLES3D.trunkCapacityKg.truck === 80, `trunkCapacityKg.truck must be 80 (got ${VEHICLES3D.trunkCapacityKg.truck})`);
assert(trunkCapacityKg('truck') === 80, 'trunkCapacityKg(truck) must be 80');
assert(trunkCapacityKg('car') === 30 && trunkCapacityKg('motorbike') === 15 && trunkCapacityKg('bicycle') === 5, 'trunk caps for car/motorbike/bicycle must stay 30/15/5');
assert(rollVehicleFuel('truck', false, () => 0) === 25 && rollVehicleFuel('truck', false, () => 0.999) === 75, 'rollVehicleFuel(truck) scattered must be 25–75 like a car');
assert(rollVehicleFuel('truck', true) === 70, 'rollVehicleFuel(truck, starter) must be 70 like a car');
assert(rollVehicleFuel('car', true) === 70 && rollVehicleFuel('motorbike', true) === 80, 'rollVehicleFuel starter car/bike must stay 70/80');
// Cốp 80kg nhận 80kg, chặn ở 81kg (không quá tải).
assert(trunkAdd([], 'truck', 'x', 80, () => 1) === true, 'truck trunk must accept exactly 80kg');
assert(trunkAdd([], 'truck', 'x', 81, () => 1) === false, 'truck trunk must reject 81kg');

// ---------- 2) Ngủ trong xe tải như xe con (pure, không đổi số) ----------
const truck = (over = {}) => ({ kind: 'truck', body: 100, engine: 100, tires: 100, speed: 0, hasKey: true, hotwired: false, ...over });
const env = (over = {}) => ({ driving: false, food: 50, water: 50, zombieNear: false, ...over });
assert(carSleepBlocker(truck(), env()) === null, 'truck with key must sleep fine (same as car)');
assert(carSleepBlocker(truck({ hasKey: false, hotwired: true }), env()) === null, 'hotwired truck must sleep fine');
assert(/chìa/.test(carSleepBlocker(truck({ hasKey: false }), env()) ?? ''), 'truck without key must be blocked by the key gate');
assert(/xe máy\/xe đạp/.test(carSleepBlocker({ ...truck(), kind: 'motorbike' }, env()) ?? ''), 'motorbike must still not sleep');
assert(carsleepSrc.includes("kind: 'car' | 'motorbike' | 'bicycle' | 'truck'"), 'CarSleepVehicle.kind must include truck');

// ---------- 3) Wiring: vehicles3d (kind + spawn + prompt) ----------
assert(vehiclesSrc.includes("kind: 'car' | 'motorbike' | 'bicycle' | 'truck'"), 'Vehicle3D.kind must include truck');
assert(vehiclesSrc.includes("'Xe tải Kia K250'"), 'truck name must be Xe tải Kia K250');
assert(vehiclesSrc.includes('truckCount < 4'), 'must spawn 4 drivable trucks per district');
assert(vehiclesSrc.includes('r.w < 8'), 'trucks must only spawn on wide roads (w >= 8, truck is 6.5m long)');
assert(vehiclesSrc.includes("'truck'"), 'tryAdd must accept kind truck');
assert(vehiclesSrc.includes('🚚'), 'the [E] prompt must have a truck branch (🚚, not the motorbike 🏍️ fallback)');

// ---------- 4) Wiring: main3d (mesh + refresh + lái + ngủ + modal) ----------
// Prefix 'dstruckdrive-*' riêng — 'dstruckdrive-front' KHÔNG khớp
// startsWith('dstruck-') nên autotest dstruck không đếm nhầm.
assert(!'dstruckdrive-front'.startsWith('dstruck-'), "prefix guard: 'dstruckdrive-front' must NOT match startsWith('dstruck-')");
assert(mainSrc.includes('const DS_TRUCK_MAX = 40'), 'DS_TRUCK_MAX must be 40 (max 35 vehicles/district: 1 + 21 + 9 + 4)');
assert(mainSrc.includes("createDsTruckMeshes(DS_TRUCK_MAX, 'dstruckdrive')"), "main3d.ts must create the drivable-truck billboards via createDsTruckMeshes(DS_TRUCK_MAX, 'dstruckdrive')");
assert(mainSrc.includes("createDsTruckBlobMesh(DS_TRUCK_MAX, 'dstruckdrive-blob')"), "main3d.ts must create the drivable-truck blob via createDsTruckBlobMesh(DS_TRUCK_MAX, 'dstruckdrive-blob')");
assert(mainSrc.includes('refreshDsTrucks'), 'main3d.ts must refresh the drivable-truck billboards every frame via refreshDsTrucks');
assert(mainSrc.includes("v.kind !== 'truck'"), 'refreshDsTrucks must filter kind truck');
// Tốc độ/gia tốc xe tải: 16/16 (20 × 22/28, 24 × 4/6 theo bảng 2D).
assert(mainSrc.includes("drivingVehicle.kind === 'truck' ? 16 : 20"), 'truck baseMax must be 16 (20 x 22/28 from the 2D table)');
assert(mainSrc.includes("drivingVehicle.kind === 'truck' ? 16 : 24"), 'truck accel must be 16 (24 x 4/6 from the 2D table)');
assert(mainSrc.includes('accel * driveAccel * dt'), 'driving tick must use driveAccel (not the hardcoded 24)');
// Ngủ: nearestSleepVehicle + nút ngủ modal chấp nhận truck.
assert(mainSrc.includes("v.kind !== 'car' && v.kind !== 'truck'"), 'sleep gates must accept truck alongside car');
// Modal xe tải có emoji 🚚 (giữ chữ "cốp" như cũ để ít diff).
assert(mainSrc.includes("v.kind === 'truck' ? '🚚'"), 'vehicle modal title must use 🚚 for trucks');
// Cờ CHUNG ?dstruck=0 — không cờ riêng ?dstruckdrive, không fallback 3D.
assert(!mainSrc.includes("get('dstruckdrive')"), 'must NOT read a separate ?dstruckdrive flag (shared ?dstruck=0 with parked trucks)');
assert(!citySrc.includes('dstruckdrive'), 'cityMesh must not bake drivable trucks (they live in the vehicle system, drawCallsEst cap 26 unchanged)');

// ---------- 5) Autotest dstruckdrive đăng ký ----------
// (đăng ký tên trong AUTOTEST_NAMES + EXPECTED_AUTOTESTS do
// check_autotest3d.mjs pin; ở đây chỉ pin hàm test tồn tại.)
assert(autotestSrc.includes('autotestDstruckdrive'), 'autotest3d.ts must define autotestDstruckdrive');
assert(autotestSrc.includes('dstruckdrive: () => this.autotestDstruckdrive()'), 'autotest registry must map dstruckdrive to autotestDstruckdrive');
assert(autotestSrc.includes('dstruckdrive-front'), 'autotest must count the front drivable-truck billboards (dstruckdrive-front)');
assert(autotestSrc.includes("'dstruckdrive'"), "AUTOTEST_NAMES must list 'dstruckdrive'");

// ---------- 6) Đăng ký check vào check_all ----------
assert(checkAll.includes('check_dstruckdrive3d.mjs'), 'check_all.mjs must register check_dstruckdrive3d.mjs');

console.log(`dstruckdrive checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
