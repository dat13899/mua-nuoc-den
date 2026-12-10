// Cache plan thành phố dùng chung cho các check node (đợt 2 tốc độ).
//
// Vấn đề: 8 file check đều tự gọi planCityDetails / planStreetDetails /
// planPuddles trên cả 4 quận — mỗi lần planStreetDetails một quận tốn
// ~2,7–3,7s, planCityDetails ~0,2–0,7s (đo trên VM này). Cộng lại ~40s
// CPU chỉ để plan đi plan lại cùng một dữ liệu, trong khi plan là hàm
// thuần của dữ liệu map (deterministic — các check determinism đã pin).
// Cache này plan 1 lần, lưu JSON vào /tmp, các check đọc lại.
//
// Đúng đắn (cache không đổi kết quả check):
// - Key = hash (nội dung 4 file map JSON + hash mọi file nguồn mà
//   bundle plan entry phụ thuộc — lấy từ metafile của bundle-cache).
//   Đổi map hay đổi code plan -> key khác -> plan lại, không đọc cũ.
// - Chỉ cache plan KHÔNG có power opts (mọi call trực tiếp trong các
//   check đều không truyền power; các call có powerOut / poweredBuildings
//   ở check_nightwindows3d §3 KHÔNG qua cache — API không nhận opts).
// - Chỉ cache cho call plan TRỰC TIẾP (đọc số liệu). Các check đo thời
//   gian plan (lane timing: check_3d_city / check_b2streets3d /
//   check_lights3d) và các check determinism (plan 2 lần so nhau) PHẢI
//   gọi hàm live như cũ — đọc cache sẽ làm thời gian đo = 0 / so sánh
//   vô nghĩa. Ngoại lệ: ở check determinism, call ĐẦU được migrate
//   sang cache thì phép so trở thành cache-vs-live — vẫn có ý nghĩa
//   (vừa kiểm determinism vừa kiểm cache đúng), và fail ầm ĩ nếu lệch.
// - Plan là plain data (xem CityDetails/StreetDetails/CityPuddle:
//   chỉ số/chuỗi/mảng) nên JSON round-trip giữ nguyên giá trị; hầu hết
//   các check chỉ đọc .bIdx/.x/.length, KHÔNG dựa vào identity object
//   giữa litWindows và windows. NGOẠI LỆ duy nhất: check_3d_city_assert
//   assert lit window là 1 window trong plan bằng Set identity — file
//   đó tự nối lại litWindows với windows theo key (bIdx|x|y|z) sau khi
//   đọc cache (xem ghi chú trong file), nên vẫn đúng.
//   buildCity3D KHÔNG cache MESH qua lần chạy (trả về THREE.Group +
//   closure — không serialize được). Tầng 1 (check-plan-cache-run.mjs):
//   buildCity3D nhận plan đã tính trong cùng lần chạy qua tham số plans
//   (plan là plain data) — mesh vẫn build live mỗi lần từ code hiện tại,
//   chỉ bỏ phần plan lại.
// - Ghi file bằng tmp + rename nguyên tử; meta.json ghi CUỐI CÙNG
//   (chỉ khi meta có thì cache mới được coi là xong). Lock bằng mkdir
//   nguyên tử; lock quá 300s coi là stale (builder crash) thì dỡ.
//   Hết thời gian chờ (120s) thì tính live trong tiến trình, không ghi
//   cache — chậm hơn 1 lần nhưng luôn đúng.
// - Cache nằm ở /tmp (check-plan-cache/) — mất khi reboot, chỉ tốn
//   thêm 1 lần plan lại; không commit gì thêm.
//
// Đồng bộ hoàn toàn (các check gọi plan theo kiểu sync): bundle plan
// entry được build ra định dạng CJS để require() sync (không dùng
// import.meta trong chuỗi plan — đã kiểm tra).
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSyncCached } from './check-bundle-cache.mjs';

const require = createRequire(import.meta.url);

const CACHE_ROOT = join(tmpdir(), 'check-plan-cache');
const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
// Entry bundle ra cả 3 hàm plan (đã có sẵn cho check_lights3d).
const PLAN_ENTRY = 'scripts/check-lights3d-entry.ts';
const LOCK_STALE_MS = 300000;
const LOCK_WAIT_MS = 120000;

const hashFile = (f) => {
  try {
    return createHash('sha256').update(readFileSync(f)).digest('hex');
  } catch {
    return '';
  }
};

const writeAtomic = (path, data) => {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, data);
  renameSync(tmp, path);
};

/**
 * Dọn các key cũ: mỗi key ~70MB, /tmp chỉ 512MB tmpfs — không dọn thì
 * vài lần đổi code là đầy ổ (đã đầy thật, ENOSPC làm đỏ full run).
 * Giữ 2 key mới nhất (kể cả key vừa build); key bị dọn thì lần chạy
 * sau tự build lại (self-healing, đúng theo key), không sai kết quả.
 * Best-effort: không được làm fail check.
 */
function pruneOldKeys(currentKey) {
  try {
    const entries = readdirSync(CACHE_ROOT)
      .filter((name) => /^[0-9a-f]{16}$/.test(name) && name !== currentKey)
      .map((name) => {
        try { return { name, mtime: statSync(join(CACHE_ROOT, name)).mtimeMs }; } catch { return null; }
      })
      .filter(Boolean)
      .sort((a, b) => b.mtime - a.mtime);
    for (const { name } of entries.slice(1)) {
      try { rmSync(join(CACHE_ROOT, name), { recursive: true, force: true }); } catch { /* bỏ qua */ }
    }
  } catch { /* bỏ qua */ }
}

const sleepSync = (ms) => {
  // Ngủ sync không spawn process: Atomics.wait trên SharedArrayBuffer.
  const sab = new SharedArrayBuffer(4);
  const arr = new Int32Array(sab);
  Atomics.wait(arr, 0, 0, ms);
};

/**
 * Key cache: hash (4 file map JSON + mọi file nguồn mà bundle plan
 * entry phụ thuộc). Danh sách file nguồn lấy từ meta.json của
 * bundle-cache: gọi buildSyncCached cho entry trước (miss thì nó build
 * + ghi meta, hit thì meta đã có sẵn), rồi đọc meta.inputs. Công thức
 * key thư mục bundle-cache phải khớp đúng buildSyncCached
 * (sha256 của {entryPoints, bundle, format}).
 */
function computeKey() {
  const bundleCacheDir = join(tmpdir(), 'check-bundle-cache');
  const entryKey = createHash('sha256')
    .update(JSON.stringify({ entryPoints: [PLAN_ENTRY], bundle: true, format: 'esm' }))
    .digest('hex')
    .slice(0, 16);
  const tmpOut = join(tmpdir(), `check-plan-key-${process.pid}.mjs`);
  try {
    buildSyncCached({ entryPoints: [PLAN_ENTRY], bundle: true, format: 'esm', outfile: tmpOut });
  } finally {
    try { rmSync(tmpOut); } catch { /* bỏ qua */ }
  }
  let inputs = null;
  try {
    const meta = JSON.parse(readFileSync(join(bundleCacheDir, entryKey, 'meta.json'), 'utf8'));
    if (Array.isArray(meta.inputs) && meta.inputs.length > 0) inputs = meta.inputs.map(([f]) => f);
  } catch {
    inputs = null;
  }
  if (!inputs) {
    // Dự phòng khi meta vẫn không đọc được: build trực tiếp lấy metafile.
    const tmpOut2 = join(tmpdir(), `check-plan-key2-${process.pid}.mjs`);
    const res = buildSync({ entryPoints: [PLAN_ENTRY], bundle: true, format: 'esm', outfile: tmpOut2, logLevel: 'silent', metafile: true });
    inputs = Object.keys(res.metafile.inputs);
    try { rmSync(tmpOut2); } catch { /* bỏ qua */ }
  }
  const inputHashes = (inputs ?? []).map((f) => [f, hashFile(f)]);
  const mapHashes = ZONES.map((z) => [`public/maps/${z}.json`, hashFile(`public/maps/${z}.json`)]);
  return createHash('sha256')
    .update(JSON.stringify({ entry: PLAN_ENTRY, inputs: inputHashes, maps: mapHashes }))
    .digest('hex')
    .slice(0, 16);
}

let keyMemo = null;
const cacheKey = () => {
  if (!keyMemo) keyMemo = computeKey();
  return keyMemo;
};

/** Meta còn hiệu lực không: meta.key đúng + mọi file data còn đủ. */
function readValidMeta(dir, key) {
  try {
    const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
    if (meta.key !== key) return null;
    for (const kind of ['city', 'street', 'puddles']) {
      for (const z of ZONES) if (!existsSync(join(dir, `${kind}-${z}.json`))) return null;
    }
    return meta;
  } catch {
    return null;
  }
}

/** Build toàn bộ cache cho key này (chỉ builder nắm lock mới gọi). */
function buildAll(dir, key) {
  const tmpOut = join(tmpdir(), `check-plan-bundle-${process.pid}.cjs`);
  buildSyncCached({ entryPoints: [PLAN_ENTRY], bundle: true, format: 'cjs', outfile: tmpOut });
  const m = require(tmpOut);
  mkdirSync(dir, { recursive: true });
  for (const zone of ZONES) {
    const map = JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
    const city = m.planCityDetails(map);
    const street = m.planStreetDetails(map);
    const puddles = m.planPuddles(map);
    writeAtomic(join(dir, `city-${zone}.json`), JSON.stringify(city));
    writeAtomic(join(dir, `street-${zone}.json`), JSON.stringify(street));
    writeAtomic(join(dir, `puddles-${zone}.json`), JSON.stringify(puddles));
  }
  // Meta ghi cuối: chỉ khi meta có thì cache mới được coi là xong.
  writeAtomic(join(dir, 'meta.json'), JSON.stringify({ key, builtAt: Date.now() }));
  pruneOldKeys(key);
  try { rmSync(tmpOut); } catch { /* bỏ qua */ }
}

/** Tính live trong tiến trình (fallback khi chờ lock timeout). */
function computeLive(kind, zone) {
  const tmpOut = join(tmpdir(), `check-plan-live-${process.pid}.cjs`);
  buildSyncCached({ entryPoints: [PLAN_ENTRY], bundle: true, format: 'cjs', outfile: tmpOut });
  const m = require(tmpOut);
  const map = JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
  const fn = kind === 'city' ? m.planCityDetails : kind === 'street' ? m.planStreetDetails : m.planPuddles;
  const out = fn(map);
  try { rmSync(tmpOut); } catch { /* bỏ qua */ }
  return out;
}

/**
 * Lấy plan đã cache cho (kind, zone). kind: 'city' | 'street' | 'puddles'.
 * Chỉ dùng cho plan KHÔNG power opts (xem ghi chú đầu file). Trả về
 * object mới mỗi lần gọi (JSON.parse) nên caller mutate thoải mái.
 */
export function getCachedPlan(kind, zone) {
  if (!['city', 'street', 'puddles'].includes(kind)) throw new Error(`getCachedPlan: kind lạ ${kind}`);
  if (!ZONES.includes(zone)) throw new Error(`getCachedPlan: zone lạ ${zone}`);
  const key = cacheKey();
  const dir = join(CACHE_ROOT, key);
  const file = join(dir, `${kind}-${zone}.json`);
  mkdirSync(CACHE_ROOT, { recursive: true });
  if (readValidMeta(dir, key)) {
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      // File hỏng -> build lại bên dưới.
    }
  }
  // Miss: giành lock để build, không giành được thì chờ builder khác.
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
      buildAll(dir, key);
    } finally {
      try { rmSync(lockDir, { recursive: true, force: true }); } catch { /* bỏ qua */ }
    }
    return JSON.parse(readFileSync(file, 'utf8'));
  }
  // Chờ builder khác xong (poll meta), hết hạn thì tính live.
  const t0 = Date.now();
  while (Date.now() - t0 < LOCK_WAIT_MS) {
    if (readValidMeta(dir, key)) {
      try {
        return JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        break;
      }
    }
    sleepSync(250);
  }
  return computeLive(kind, zone);
}
