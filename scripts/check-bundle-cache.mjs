// Cache bundle esbuild dùng chung cho các check node.
//
// Nhiều check bundle lại cùng entry (vd check-invpolish3d-entry.ts
// được 6 check bundle, check-3d-loot-entry.ts 3 check, vehicles3d /
// loot3d / hidecraft3d mỗi cái 2 check) — mỗi lần ~0,5–1,5s CPU.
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
//
// Cache nằm ở /tmp (check-bundle-cache/) — mất khi reboot, chỉ tốn
// thêm 1 lần build lại; không commit gì thêm.
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CACHE_DIR = join(tmpdir(), 'check-bundle-cache');
mkdirSync(CACHE_DIR, { recursive: true });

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
 * buildSync có cache. opts y hệt buildSync:
 * { entryPoints, bundle, format, outfile, logLevel }.
 * Trả về BuildResult như buildSync (hit trả stub { errors: [], warnings: [] }).
 */
export function buildSyncCached(opts) {
  const { entryPoints, bundle = true, format = 'esm', outfile, logLevel = 'silent' } = opts;
  const key = createHash('sha256')
    .update(JSON.stringify({ entryPoints, bundle, format }))
    .digest('hex')
    .slice(0, 16);
  const dir = join(CACHE_DIR, key);
  const bundlePath = join(dir, 'bundle.mjs');
  const metaPath = join(dir, 'meta.json');
  // Hit: meta còn + bundle còn + mọi input đúng hash.
  try {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
    if (Array.isArray(meta.inputs) && meta.inputs.length > 0 && existsSync(bundlePath)) {
      let ok = true;
      for (const [f, h] of meta.inputs) {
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
  // Miss: build thật với metafile, lưu cache, copy ra outfile.
  mkdirSync(dir, { recursive: true });
  const tmpOut = join(dir, `bundle-${process.pid}.tmp.mjs`);
  const res = buildSync({ entryPoints, bundle, format, outfile: tmpOut, logLevel, metafile: true });
  const inputs = Object.keys(res.metafile.inputs).map((f) => [f, hashFile(f)]);
  renameSync(tmpOut, bundlePath);
  writeAtomic(metaPath, JSON.stringify({ inputs }));
  writeFileSync(outfile, readFileSync(bundlePath));
  return { ...res, cached: false };
}
