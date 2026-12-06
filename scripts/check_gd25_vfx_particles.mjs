import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ25 check (node, no browser): blood decals, combat hit/gun/glass VFX, ambient
// smoke/embers, FIFO caps, physics ticking, and MapScene wiring.
// Run: node scripts/check_gd25_vfx_particles.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd25-bundle.mjs');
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
if (!M.spawnBloodBurst || !M.spawnGunVfx || !M.tickVfxParticles) {
  console.log('FAIL  GĐ25 module missing (old code has no src/vfx.ts)');
  console.log('\n1 GĐ25 CHECKS FAILED (of 1)');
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

const {
  spawnBloodBurst,
  spawnGlassBurst,
  spawnGunVfx,
  spawnAmbientParticle,
  tickVfxParticles,
} = M;

const particles = [];
const decals = [];
spawnBloodBurst(particles, decals, 10, 20, 1, 0, 6, 30, 10, () => 0.5);
check('vfx: blood burst creates blood particles & persistent decal',
  particles.length === 6 && decals.length === 1 && particles[0].kind === 'blood',
);

for (let i = 0; i < 25; i++) spawnBloodBurst(particles, decals, i, i, 1, 0, 3, 20, 10, () => 0.4);
check('vfx: FIFO caps strictly enforce maxParticles & maxDecals',
  particles.length <= 20 && decals.length <= 10,
  `p=${particles.length}, d=${decals.length}`,
);

const gunP = [];
spawnGunVfx(gunP, 0, 0, 1, 0, 30, () => 0.5);
check('vfx: gun burst emits sparks, brass shell & smoke',
  gunP.some((p) => p.kind === 'spark') &&
  gunP.some((p) => p.kind === 'shell') &&
  gunP.some((p) => p.kind === 'smoke'),
);

const glassP = [];
spawnGlassBurst(glassP, 5, 5, 5, 20, () => 0.5);
check('vfx: glass burst emits glass shards', glassP.length === 5 && glassP[0].kind === 'glass');

const ambP = [];
spawnAmbientParticle(ambP, 'ember', 0, 0, 20, () => 0.5);
spawnAmbientParticle(ambP, 'smoke', 0, 0, 20, () => 0.5);
const z0 = ambP[0].z;
tickVfxParticles(ambP, 0.2);
check('vfx: embers & smoke rise over time', ambP[0].z > z0);
tickVfxParticles(ambP, 3.0);
check('vfx: expired particles are garbage-collected cleanly', ambP.length === 0);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates blood decals, combat/gun/glass VFX & restart reset',
  scene.includes("from '../vfx'") &&
  scene.includes('this.bloodDecals = [];') &&
  scene.includes('this.vfxParticles = [];') &&
  scene.includes('spawnBloodBurst(') &&
  scene.includes('spawnGunVfx(') &&
  scene.includes('spawnGlassBurst(') &&
  scene.includes('tickVfxParticles('),
);

console.log(fail ? `\n${fail} GĐ25 CHECK(S) FAILED (of ${total})` : `\nALL GĐ25 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
