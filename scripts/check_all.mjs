// Run every phase check in order (GĐ1 -> GĐ2 -> GĐ3 ...). Each check
// script exits non-zero on failure; this one aggregates and exits
// non-zero if any phase fails. Run: node scripts/check_all.mjs
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const scripts = readdirSync('scripts')
  .filter((f) => /^check_phase\d+\.mjs$/.test(f))
  .sort();
if (scripts.length === 0) {
  console.log('no phase check scripts found');
  process.exit(1);
}
let failed = false;
for (const s of scripts) {
  console.log(`\n=== ${s} ===`);
  const r = spawnSync(process.execPath, [`scripts/${s}`], { stdio: 'inherit' });
  if (r.status !== 0) {
    failed = true;
    console.log(`!! ${s} FAILED (exit ${r.status})`);
  }
}
console.log(failed ? '\nSOME CHECKS FAILED' : '\nALL PHASE CHECKS PASSED');
process.exit(failed ? 1 : 0);
