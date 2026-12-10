// Run-scoped plan cache (Tầng 1 tốc độ check_all): plan thành phố tính
// 1 lần trong 1 lần chạy check_all, dùng chung cho mọi lần buildCity3D
// của các check — thay vì mỗi check tự plan lại ~3s/quận (25 lần build
// xấp xỉ 77s CPU chỉ để plan đi plan lại cùng một dữ liệu).
//
// KHÁC check-plan-cache.mjs (đợt 2): cache đó key theo hash nội dung
// (map + code) nên sống QUA các lần chạy. Cache này key theo RUN ID:
// check_all.mjs sinh 1 id mỗi lần chạy, truyền cho các check con qua
// env CHECK_ALL_RUN_ID; hết lần chạy thì check_all.mjs dọn thư mục.
// Lần chạy sau build lại tươi — không cache đĩa qua lần chạy (tầng 2
// mới làm cái đó, việc này KHÔNG).
//
// Đúng đắn (cache không đổi kết quả check):
// - Plan là hàm thuần của dữ liệu map (deterministic — các check
//   determinism đã pin). Trong 1 lần chạy, code + map không đổi nên
//   plan tính lần đầu = plan tính lần sau, y hệt gọi live.
// - Chỉ cache plan KHÔNG có power opts (như check-plan-cache: plan có
//   powerOut / poweredBuildings không qua cache; buildCity3D có power
//   opts thì tự plan live, không nhận plans).
// - Chỉ dùng cho plan ĐƯA VÀO buildCity3D (qua tham số plans). Các
//   check đo thời gian plan (lane timing) và check determinism (plan
//   2 lần so nhau) PHẢI gọi hàm live như cũ — không qua cache này.
// - Plan là plain data (chỉ số/chuỗi/mảng) nên JSON round-trip giữ
//   nguyên giá trị. getRunCachedPlan trả object mới mỗi lần gọi
//   (JSON.parse) nên caller mutate thoải mái.
// - Ghi file bằng tmp + rename nguyên tử; lock bằng mkdir nguyên tử;
//   lock quá 300s coi là stale (builder crash) thì dỡ. Hết thời gian
//   chờ (120s) thì tính live trong tiến trình, không ghi cache — chậm
//   hơn 1 lần nhưng luôn đúng.
// - Chạy lẻ 1 check (không có CHECK_ALL_RUN_ID): tính live trong tiến
//   trình như cũ, không ghi cache — hành vi y hệt trước đây.
//
// Đồng bộ hoàn toàn (các check gọi plan theo kiểu sync): bundle plan
// entry được build ra định dạng CJS để require() sync.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSyncCached } from './check-bundle-cache.mjs';

const require = createRequire(import.meta.url);

const CACHE_ROOT = join(tmpdir(), 'check-plan-cache-run');
const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
// Entry bundle ra cả 3 hàm plan (đã có sẵn cho check_lights3d).
const PLAN_ENTRY = 'scripts/check-lights3d-entry.ts';
const LOCK_STALE_MS = 300000;
const LOCK_WAIT_MS = 120000;

/** Run id của lần chạy check_all hiện tại ('' khi chạy lẻ 1 check). */
export function getCheckRunId() {
  return process.env.CHECK_ALL_RUN_ID ?? '';
}

const writeAtomic = (path, data) => {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, data);
  renameSync(tmp, path);
};

const sleepSync = (ms) => {
  // Ngủ sync không spawn process: Atomics.wait trên SharedArrayBuffer.
  const sab = new SharedArrayBuffer(4);
  const arr = new Int32Array(sab);
  Atomics.wait(arr, 0, 0, ms);
};

/** Tính live trong tiến trình (fallback khi không có run id / chờ lock timeout). */
function computeLive(kind, zone) {
  const tmpOut = join(tmpdir(), `check-plan-run-live-${process.pid}.cjs`);
  buildSyncCached({ entryPoints: [PLAN_ENTRY], bundle: true, format: 'cjs', outfile: tmpOut });
  const m = require(tmpOut);
  const map = JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
  const fn = kind === 'city' ? m.planCityDetails : kind === 'street' ? m.planStreetDetails : m.planPuddles;
  const out = fn(map);
  try { rmSync(tmpOut); } catch { /* bỏ qua */ }
  return out;
}

/**
 * Dọn run dir cũ hơn 24h (thường do lần chạy crash/kill trước khi
 * check_all.mjs dọn — mỗi run ~70MB, /tmp chỉ 512MB). Run đang chạy
 * thì mtime còn mới nên không bị dọn. Best-effort, không fail check.
 */
function pruneStaleRunDirs(currentRunId) {
  try {
    for (const name of readdirSync(CACHE_ROOT)) {
      if (name === currentRunId) continue;
      const p = join(CACHE_ROOT, name);
      try {
        if (Date.now() - statSync(p).mtimeMs > 24 * 3600 * 1000) rmSync(p, { recursive: true, force: true });
      } catch { /* bỏ qua */ }
    }
  } catch { /* bỏ qua */ }
}

/**
 * Lấy plan đã tính trong lần chạy này cho (kind, zone).
 * kind: 'city' | 'street' | 'puddles'. Chỉ dùng cho plan KHÔNG power
 * opts. Trả về object mới mỗi lần gọi (JSON.parse) nên caller mutate
 * thoải mái.
 */
export function getRunCachedPlan(kind, zone) {
  if (!['city', 'street', 'puddles'].includes(kind)) throw new Error(`getRunCachedPlan: kind lạ ${kind}`);
  if (!ZONES.includes(zone)) throw new Error(`getRunCachedPlan: zone lạ ${zone}`);
  const runId = getCheckRunId();
  // Không có run id (chạy lẻ): tính live như cũ, không ghi cache.
  if (!runId) return computeLive(kind, zone);
  const dir = join(CACHE_ROOT, runId);
  const file = join(dir, `${kind}-${zone}.json`);
  mkdirSync(CACHE_ROOT, { recursive: true });
  // Run mới: dọn các run dir cũ trước khi ghi ~70MB plan vào.
  if (!existsSync(dir)) pruneStaleRunDirs(runId);
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    // Miss -> build bên dưới.
  }
  // Giành lock để tính, không giành được thì chờ builder khác.
  const lockDir = join(dir, '.lock');
  mkdirSync(dir, { recursive: true });
  let haveLock = false;
  try {
    mkdirSync(lockDir);
    haveLock = true;
    writeFileSync(join(lockDir, 'owner.json'), JSON.stringify({ pid: process.pid, at: Date.now() }));
  } catch {
    haveLock = false;
  }
  if (!haveLock) {
    // Coi lock quá 300s là stale (builder crash) -> dỡ rồi giành lại.
    try {
      const owner = JSON.parse(readFileSync(join(lockDir, 'owner.json'), 'utf8'));
      if (Date.now() - (owner.at ?? 0) > LOCK_STALE_MS) {
        rmSync(lockDir, { recursive: true, force: true });
        mkdirSync(lockDir);
        haveLock = true;
        writeFileSync(join(lockDir, 'owner.json'), JSON.stringify({ pid: process.pid, at: Date.now() }));
      }
    } catch {
      // Không đọc được owner: lock đang được tạo dở -> chờ như thường.
    }
  }
  if (haveLock) {
    try {
      const out = computeLive(kind, zone);
      writeAtomic(file, JSON.stringify(out));
    } finally {
      try { rmSync(lockDir, { recursive: true, force: true }); } catch { /* bỏ qua */ }
    }
    return JSON.parse(readFileSync(file, 'utf8'));
  }
  // Chờ builder khác xong (poll file), hết hạn thì tính live.
  const t0 = Date.now();
  while (Date.now() - t0 < LOCK_WAIT_MS) {
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      // Chưa có -> chờ tiếp.
    }
    sleepSync(250);
  }
  return computeLive(kind, zone);
}

/**
 * Bộ 3 plan cho buildCity3D(map, power?, plans) — dùng trong các check
 * mesh-level: buildCity3D(map, undefined, getRunPlansForBuild(zone)).
 * Có power opts thì buildCity3D tự bỏ qua plans và plan live như cũ.
 */
export function getRunPlansForBuild(zone) {
  return {
    city: getRunCachedPlan('city', zone),
    street: getRunCachedPlan('street', zone),
    puddles: getRunCachedPlan('puddles', zone),
  };
}
