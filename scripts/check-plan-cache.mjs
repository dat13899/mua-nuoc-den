// Cache plan thành phố dùng chung cho các check node — BỀN QUA CÁC
// LẦN CHẠY (Tầng 2 tốc độ check_all).
//
// Đợt 2: cache plan trong /tmp, key theo hash nội dung (map + code) nên
// đã đúng về mặt key — nhưng /tmp mất khi reboot nên lần chạy đầu sau
// reboot vẫn plan lại hết. Tầng 1: share plan trong 1 lần chạy qua run
// cache /tmp (key theo RUN_ID, dọn cuối lần chạy) — cũng mất khi reboot.
// Tầng 2 gộp 2 cái thành 1 cache duy nhất: key theo nội dung (như đợt 2)
// + lưu ở thư mục BỀN ~/.cache/mua-nuoc-den-check (như tầng 1 đã chứng
// minh plan là plain data, JSON round-trip giữ nguyên giá trị).
//
// Đúng đắn (cache không đổi kết quả check):
// - Key = hash (nội dung 4 file map JSON + zones.json + hash mọi file
//   nguồn mà bundle plan entry phụ thuộc — lấy từ metafile của
//   bundle-cache). Đổi map hay đổi code plan -> key khác -> plan lại,
//   không đọc cũ. Key nhạy đã kiểm bằng negative test (xem
//   check_checkcache2.mjs + báo cáo tầng 2).
// - Chỉ cache plan KHÔNG có power opts (mọi call trực tiếp trong các
//   check đều không truyền power; các call có powerOut / poweredBuildings
//   ở check_nightwindows3d §3 KHÔNG qua cache — API không nhận opts).
// - Chỉ cache cho call plan TRỰC TIẾP (đọc số liệu) và cho plans đưa
//   vào buildCity3D (qua getPlansForBuild). Các check đo thời gian plan
//   (lane timing: check_3d_city / check_b2streets3d / check_lights3d)
//   và các check determinism (plan 2 lần so nhau) PHẢI gọi hàm live
//   như cũ — đọc cache sẽ làm thời gian đo = 0 / so sánh vô nghĩa.
//   Ngoại lệ: ở check determinism, call ĐẦU được migrate sang cache
//   thì phép so trở thành cache-vs-live — vẫn có ý nghĩa (vừa kiểm
//   determinism vừa kiểm cache đúng), và fail ầm ĩ nếu lệch.
// - Plan là plain data (xem CityDetails/StreetDetails/CityPuddle:
//   chỉ số/chuỗi/mảng) nên JSON round-trip giữ nguyên giá trị; hầu hết
//   các check chỉ đọc .bIdx/.x/.length, KHÔNG dựa vào identity object
//   giữa litWindows và windows. NGOẠI LỆ duy nhất: check_3d_city_assert
//   assert lit window là 1 window trong plan bằng Set identity — file
//   đó tự nối lại litWindows với windows theo key (bIdx|x|y|z) sau khi
//   đọc cache (xem ghi chú trong file), nên vẫn đúng.
//   buildCity3D KHÔNG cache MESH qua lần chạy (trả về THREE.Group +
//   closure — không serialize được mà không viết lại builder; xem báo
//   cáo tầng 2: 10 check đọc geometry live + gọi closure mutate
//   setNightFactor/setCutawayBuilding/setPuddleWetness... — mesh vẫn
//   build live mỗi lần từ code hiện tại, chỉ bỏ phần plan lại).
// - Tính theo từng file (kind, zone), lazy: check nào cần file nào thì
//   file đó mới được tính (solo 1 check không phải plan hết 4 quận như
//   buildAll cũ). Ghi file bằng tmp + rename nguyên tử; meta.json ghi
//   sau file (chỉ ghi nhận key, KHÔNG phải tín hiệu "xong hết" — từng
//   file tự đứng vững nhờ ghi nguyên tử: file có mặt là file hoàn
//   chỉnh). Lock RIÊNG từng file bằng mkdir nguyên tử; lock quá 300s
//   coi là stale (builder crash) thì dỡ. Hết thời gian chờ (120s) thì
//   tính live trong tiến trình, không ghi cache — chậm hơn 1 lần nhưng
//   luôn đúng. Cache hỏng/không ghi được (quyền, ổ đầy) -> tính live,
//   KHÔNG BAO GIỜ fail check chỉ vì cache (mọi lỗi đường cache đều
//   rơi về computeLive).
// - Dọn các key cũ: mỗi key ~70MB — giữ 2 key mới nhất (kể cả key vừa
//   build); key bị dọn thì lần chạy sau tự build lại (self-healing,
//   đúng theo key), không sai kết quả. Best-effort: không được làm
//   fail check.
//
// Đồng bộ hoàn toàn (các check gọi plan theo kiểu sync): bundle plan
// entry được build ra định dạng CJS để require() sync (không dùng
// import.meta trong chuỗi plan — đã kiểm tra).
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { buildSyncCached } from './check-bundle-cache.mjs';
import { getCheckCacheRoot } from './check-cache-dir.mjs';

const require = createRequire(import.meta.url);

// Bền qua reboot (tầng 2); /tmp chỉ còn là fallback trong
// check-cache-dir.mjs khi không tạo được thư mục bền.
const CACHE_ROOT = join(getCheckCacheRoot(), 'plan-cache');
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

// Repo root (thư mục chứa scripts/) — dùng để chuẩn hoá đường dẫn
// input trong key (xem normalizeInputPath).
const REPO_ROOT = resolve(join(dirname(fileURLToPath(import.meta.url)), '..'));

/**
 * Chuẩn hoá đường dẫn 1 file input trong metafile thành dạng ổn định
 * qua thư mục làm việc — key chỉ phụ thuộc NỘI DUNG + danh tính file,
 * không phụ thuộc clone/worktree nào đang chạy.
 * Vấn đề: metafile của esbuild ghi đường dẫn tương đối theo cwd, mà
 * node_modules trong worktree là symlink sang clone chính nên cùng 1
 * file hiện ra khác nhau: worktree -> '../mua-nuoc-den/node_modules/...',
 * clone chính -> 'node_modules/...' — key đổi oan giữa 2 thư mục, cache
 * bền không dùng chung được (lần chạy đầu ở mỗi thư mục đều lạnh).
 * Cách chuẩn hoá: realpath (dỡ symlink) rồi lấy tương đối so với repo
 * root; file ngoài repo (node_modules của clone chính khi chạy từ
 * worktree) thì lấy phần từ 'node_modules/' cuối cùng — layout trong
 * node_modules giống nhau ở mọi checkout nên ổn định. File không đọc
 * được (đã bị xóa) thì giữ nguyên chuỗi gốc — hashFile trả '' nên key
 * vẫn đổi (miss -> build lại), không bao giờ hit sai.
 */
const normalizeInputPath = (f) => {
  let abs;
  try { abs = realpathSync(resolve(f)); } catch { return f; }
  const rel = relative(REPO_ROOT, abs);
  if (rel !== '..' && !rel.startsWith(`..${sep}`)) return rel;
  const idx = abs.lastIndexOf(`${sep}node_modules${sep}`);
  if (idx >= 0) return abs.slice(idx + 1);
  return abs;
};

const writeAtomic = (path, data) => {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, data);
  renameSync(tmp, path);
};

/**
 * Dọn các key cũ: mỗi key ~70MB — giữ 2 key mới nhất (kể cả key vừa
 * build); key bị dọn thì lần chạy sau tự build lại (self-healing,
 * đúng theo key), không sai kết quả. Best-effort: không được làm
 * fail check.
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
 * Key cache: hash (4 file map JSON + zones.json + mọi file nguồn mà
 * bundle plan entry phụ thuộc). Danh sách file nguồn lấy từ meta.json
 * của bundle-cache: gọi buildSyncCached cho entry trước (miss thì nó
 * build + ghi meta, hit thì meta đã có sẵn), rồi đọc meta.inputs.
 * Công thức key thư mục bundle-cache phải khớp đúng buildSyncCached
 * (sha256 của {entryPoints, bundle, format}).
 */
function computeKey() {
  const bundleCacheDir = join(getCheckCacheRoot(), 'bundle-cache');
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
  // Chuẩn hoá đường dẫn trước khi đưa vào key (xem normalizeInputPath):
  // cùng nội dung + cùng file thì key phải giống nhau ở mọi thư mục.
  const inputHashes = (inputs ?? []).map((f) => [normalizeInputPath(f), hashFile(f)]);
  const mapHashes = [...ZONES.map((z) => [`public/maps/${z}.json`, hashFile(`public/maps/${z}.json`)]),
    ['public/maps/zones.json', hashFile('public/maps/zones.json')]];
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

/** Key cache hiện tại (export cho check_checkcache2.mjs pin vị trí file). */
export function getPlanCacheKey() {
  return cacheKey();
}

/** Tính live trong tiến trình (fallback khi chờ lock timeout / cache lỗi). */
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
 * Đọc/tính 1 file plan trong cache bền. Tính lazy theo từng file:
 * file nào cần mới tính (không build hết 12 file như buildAll cũ).
 * File ghi nguyên tử nên file có mặt là file hoàn chỉnh; meta.json
 * chỉ ghi nhận key (ghi sau file, idempotent).
 */
function getCachedPlanInner(kind, zone) {
  const key = cacheKey();
  const dir = join(CACHE_ROOT, key);
  const file = join(dir, `${kind}-${zone}.json`);
  mkdirSync(CACHE_ROOT, { recursive: true });
  // Hit: meta đúng key + file còn.
  try {
    const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
    if (meta.key === key) return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    // Miss -> build bên dưới.
  }
  // Miss: giành lock RIÊNG file này (không khóa cả thư mục key).
  const lockDir = join(dir, `.lock-${kind}-${zone}`);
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
      writeAtomic(join(dir, 'meta.json'), JSON.stringify({ key, builtAt: Date.now() }));
      pruneOldKeys(key);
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
 * Lấy plan đã cache cho (kind, zone). kind: 'city' | 'street' | 'puddles'.
 * Chỉ dùng cho plan KHÔNG power opts (xem ghi chú đầu file). Trả về
 * object mới mỗi lần gọi (JSON.parse) nên caller mutate thoải mái.
 * Mọi lỗi đường cache đều rơi về tính live — không bao giờ fail check
 * chỉ vì cache.
 */
export function getCachedPlan(kind, zone) {
  if (!['city', 'street', 'puddles'].includes(kind)) throw new Error(`getCachedPlan: kind lạ ${kind}`);
  if (!ZONES.includes(zone)) throw new Error(`getCachedPlan: zone lạ ${zone}`);
  try {
    return getCachedPlanInner(kind, zone);
  } catch {
    return computeLive(kind, zone);
  }
}

/**
 * Bộ 3 plan cho buildCity3D(map, power?, plans) — dùng trong các check
 * mesh-level: buildCity3D(map, undefined, getPlansForBuild(zone)).
 * Có power opts thì buildCity3D tự bỏ qua plans và plan live như cũ.
 * (Tầng 2: thay getRunPlansForBuild của tầng 1 — cùng hình dạng, nhưng
 * plan lấy từ cache bền qua lần chạy thay vì run cache /tmp.)
 */
export function getPlansForBuild(zone) {
  return {
    city: getCachedPlan('city', zone),
    street: getCachedPlan('street', zone),
    puddles: getCachedPlan('puddles', zone),
  };
}
