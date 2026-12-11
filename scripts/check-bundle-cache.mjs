// Cache bundle esbuild dùng chung cho các check node.
//
// Nhiều check bundle lại cùng entry (vd check-invpolish3d-entry.ts
// được 6 check bundle, check-3d-loot-entry.ts 3 check, vehicles3d /
// loot3d / hidecraft3d mỗi cái 2 check) — mỗi lần ~0,5–1,5s CPU
// (đo thật entry lights: ~0,4s; 111 entry khác nhau).
// buildSyncCached bundle 1 lần rồi các lần sau copy lại bundle đã
// build, key theo hash nội dung entry + mọi file input transitively.
//
// Đúng đắn (cache không đổi kết quả check):
// - Hit chỉ khi MỌI file trong metafile.inputs (gồm cả entry) vẫn
//   đúng hash đã lưu. Bất kỳ thay đổi import nào cũng đổi nội dung
//   entry hoặc 1 file trung gian trong danh sách -> miss -> build lại
//   và lưu metafile mới. File input bị xóa -> đọc lỗi -> hash '' ->
//   miss.
// - Bundle ghi bằng tmp + rename nguyên tử nên worker khác không bao
//   giờ đọc phải file đang ghi dở; 2 worker build cùng key cùng lúc
//   thì rename sau thắng, nội dung y hệt nhau.
// - Chỉ dùng cho bundle trung gian (outfile của từng check vẫn riêng
//   như cũ); bundle bytes copy y hệt bản build trực tiếp.
// - Cache hỏng/không ghi được (quyền, ổ đầy) -> build trực tiếp ra
//   outfile, không lưu cache, KHÔNG fail check chỉ vì cache.
//
// Cache nằm ở thư mục BỀN ~/.cache/mua-nuoc-den-check (tầng 2) thay
// vì /tmp như trước — /tmp mất khi reboot nên lần chạy đầu sau reboot
// phải bundle lại hết (~111 entry). Số thư mục cache bị chặn trên bởi
// số entry khác nhau (mỗi entry 1 thư mục, cập nhật tại chỗ khi code
// đổi) nên không cần eviction; file tmp dở do crash được dọn
// best-effort (quá 24h).
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getCheckCacheRoot } from './check-cache-dir.mjs';

const CACHE_DIR = join(getCheckCacheRoot(), 'bundle-cache');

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

/** Dọn file tmp dở do crash (quá 24h) — best-effort, không fail check. */
function pruneStaleTmp(dir) {
  try {
    for (const name of readdirSync(dir)) {
      if (!name.startsWith('bundle-') || !name.endsWith('.tmp.mjs')) continue;
      try {
        if (Date.now() - statSync(join(dir, name)).mtimeMs > 24 * 3600 * 1000) rmSync(join(dir, name), { force: true });
      } catch { /* bỏ qua */ }
    }
  } catch { /* bỏ qua */ }
}

/**
 * buildSync có cache. opts y hệt buildSync:
 * { entryPoints, bundle, format, outfile, logLevel }.
 * Trả về BuildResult như buildSync (hit trả stub { errors: [], warnings: [] }).
 */
export function buildSyncCached(opts) {
  const { entryPoints, bundle = true, format = 'esm', outfile, logLevel = 'silent', write, ...extra } = opts;
  // Pass-through for in-memory / non-outfile builds (never break callers).
  if (!outfile || write === false) return buildSync(opts);
  const key = createHash('sha256')
    .update(JSON.stringify({ entryPoints, bundle, format, extra }))
    .digest('hex')
    .slice(0, 16);
  const dir = join(CACHE_DIR, key);
  const bundlePath = join(dir, 'bundle.mjs');
  const metaPath = join(dir, 'meta.json');
  // Hit: meta còn + bundle còn + mọi input đúng mtime/size (fast-path) hoặc hash.
  try {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
    if (Array.isArray(meta.inputs) && meta.inputs.length > 0 && existsSync(bundlePath)) {
      let ok = true;
      for (const entry of meta.inputs) {
        const [f, h, sz, mt] = entry;
        if (sz !== undefined && mt !== undefined) {
          try {
            const st = statSync(f);
            if (st.size === sz && st.mtimeMs === mt) continue;
          } catch {
            ok = false; break;
          }
        }
        if (hashFile(f) !== h) { ok = false; break; }
      }
      if (ok) {
        writeFileSync(outfile, readFileSync(bundlePath));
        return { errors: [], warnings: [], cached: true };
      }
    }
  } catch {
    // miss -> build lại bên dưới
  }
  // Miss: build thật thẳng ra outfile (luôn đúng dù cache có ghi được
  // hay không), rồi best-effort lưu vào cache để lần sau hit.
  const res = buildSync({ ...opts, bundle, format, logLevel, metafile: true });
  try {
    mkdirSync(dir, { recursive: true });
    pruneStaleTmp(dir);
    const inputs = Object.keys(res.metafile.inputs).map((f) => {
      try {
        const st = statSync(f);
        return [f, hashFile(f), st.size, st.mtimeMs];
      } catch {
        return [f, hashFile(f)];
      }
    });
    const tmpOut = join(dir, `bundle-${process.pid}.tmp.mjs`);
    writeFileSync(tmpOut, readFileSync(outfile));
    renameSync(tmpOut, bundlePath);
    writeAtomic(metaPath, JSON.stringify({ inputs }));
  } catch {
    // Cache không ghi được -> lần sau build lại, không fail check.
  }
  return { ...res, cached: false };
}
