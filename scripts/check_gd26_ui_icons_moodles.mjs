import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ26 check (node, no browser): item icon specs, Project Zomboid-style Moodles
// computation & severity ordering, and MapScene UI wiring (fontSize >= 14px preserved).
// Run: node scripts/check_gd26_ui_icons_moodles.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd26-bundle.mjs');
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
if (!M.itemIconSpec || !M.computeMoodles) {
  console.log('FAIL  GĐ26 modules missing (old code has no src/itemIcons.ts or src/moodles.ts)');
  console.log('\n1 GĐ26 CHECKS FAILED (of 1)');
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

const { ITEM_DEFS, itemIconSpec, computeMoodles, MOODLE_MAX_SHOWN } = M;

// --- 1. Every item in ITEM_DEFS resolves to a non-empty icon badge ---
const allDefs = Object.values(ITEM_DEFS);
check('icons: every ITEM_DEF resolves to a non-empty badge & hex color',
  allDefs.every((d) => {
    const ic = itemIconSpec(d.id, d.kind);
    return ic.badge.length > 0 && /^#[0-9a-f]{6}$/i.test(ic.color);
  }),
);
check('icons: Hanoi 1993 items have dedicated distinct icons',
  itemIconSpec('cao_sao_vang', 'medical').badge !== itemIconSpec('bandage', 'medical').badge &&
  itemIconSpec('annotated_map', 'misc').badge !== itemIconSpec('nails', 'misc').badge,
);

// --- 2. Moodles computation & cap ---
const healthy = computeMoodles({
  hunger: 90, thirst: 90, fatigue: 90, panic: 0, pain: 0,
  bleeding: false, wetness: 0, bodyTemp: 37, loadRatio: 0.4,
});
check('moodles: healthy survivor has 0 moodles', healthy.length === 0, healthy.length);

const critical = computeMoodles({
  hunger: 10, thirst: 10, fatigue: 10, panic: 80, pain: 70,
  bleeding: true, wetness: 80, bodyTemp: 35.0, loadRatio: 1.0,
});
check(`moodles: capped at ${MOODLE_MAX_SHOWN} & sorted by severity descending`,
  critical.length === MOODLE_MAX_SHOWN &&
  critical[0].severity === 3 &&
  critical.every((m, i) => i === 0 || critical[i - 1].severity >= m.severity),
);

// --- 3. MapScene wiring & >= 14px font floor ---
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates itemIconSpec, computeMoodles & quick hotbar',
  scene.includes("from '../itemIcons'") &&
  scene.includes("from '../moodles'") &&
  scene.includes('updateMoodlesAndHotbar(') &&
  scene.includes('moodleContainer') &&
  scene.includes('hotbarContainer'),
);
const sizes = [...scene.matchAll(/fontSize:\s*'(\d+)px'/g)].map((m) => Number(m[1]));
check('readability: every fontSize in MapScene.ts remains >= 14px',
  sizes.length > 0 && sizes.every((s) => s >= 14),
  `min=${Math.min(...sizes)}`,
);

console.log(fail ? `\n${fail} GĐ26 CHECK(S) FAILED (of ${total})` : `\nALL GĐ26 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
