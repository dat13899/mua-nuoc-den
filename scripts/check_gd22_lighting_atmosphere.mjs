import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ22 check (node, no browser): graphics quality presets, WebGL lightmap atmosphere
// colors, directional sun shadows, flicker & vignette math, and MapScene/MenuScene wiring.
// Run: node scripts/check_gd22_lighting_atmosphere.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd22-bundle.mjs');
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
if (!M.ambientAtmosphere || !M.sunShadowOffset || !M.graphicsPreset) {
  console.log('FAIL  GĐ22 modules missing (old code has no src/graphicsSettings.ts or src/lighting.ts)');
  console.log('\n1 GĐ22 CHECKS FAILED (of 1)');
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
  graphicsPreset,
  graphicsQualityLabel,
  nextGraphicsQuality,
  defaultGraphicsSettings,
  ambientAtmosphere,
  sunShadowOffset,
  flickerFactor,
  vignetteParams,
} = M;

// --- 1. Graphics presets ---
check('presets: low disables lightmap/sunShadows, medium/high enable them',
  !graphicsPreset('low').lightmap &&
  !graphicsPreset('low').sunShadows &&
  graphicsPreset('medium').lightmap &&
  graphicsPreset('high').sunShadows &&
  graphicsPreset('high').particlesMax > graphicsPreset('low').particlesMax,
);
check('presets: quality cycle low -> medium -> high -> low',
  nextGraphicsQuality('low') === 'medium' &&
  nextGraphicsQuality('medium') === 'high' &&
  nextGraphicsQuality('high') === 'low' &&
  graphicsQualityLabel('high') === 'Cao',
);
check('presets: touch defaults to medium, desktop defaults to high',
  defaultGraphicsSettings(true).quality === 'medium' &&
  defaultGraphicsSettings(false).quality === 'high',
);

// --- 2. Atmosphere & Lightmap colors ---
const noon = ambientAtmosphere(12, 'clear', false);
const dusk = ambientAtmosphere(18.2, 'clear', false);
const night = ambientAtmosphere(23, 'clear', false);
const nightIndoor = ambientAtmosphere(23, 'clear', true);
const storm = ambientAtmosphere(12, 'rain_heavy', false);
check('atmosphere: noon is brightest, night is dark cool blue',
  noon.darkness === 0 && noon.r >= 250 && night.darkness >= 0.8 && night.b > night.r,
);
check('atmosphere: dusk shifts warm amber (r > b)', dusk.r > dusk.b && dusk.darkness > 0);
check('atmosphere: unpowered indoor night is darker than outdoor night', nightIndoor.r < night.r);
check('atmosphere: storm darkens midday light', storm.darkness > noon.darkness && storm.r < noon.r);

// --- 3. Directional sun shadows ---
const shDawn = sunShadowOffset(7, 8, 'clear');
const shNoon = sunShadowOffset(12.5, 8, 'clear');
const shDusk = sunShadowOffset(18, 8, 'clear');
const shNight = sunShadowOffset(23, 8, 'clear');
check('sun shadow: casts west at morning (dx < 0) and east at dusk (dx > 0)',
  shDawn.dx < -1 && shDusk.dx > 1 && Math.abs(shNoon.dx) < Math.abs(shDawn.dx),
);
check('sun shadow: invisible at night', shNight.alpha === 0);
check('sun shadow: softer in storm than clear day',
  sunShadowOffset(11, 8, 'rain_heavy').alpha < sunShadowOffset(11, 8, 'clear').alpha,
);

// --- 4. Flicker & Vignette ---
const f1 = flickerFactor(0.1, 1);
const f2 = flickerFactor(0.4, 1);
check('flicker: stays within 0.88..1.12 and varies over time',
  f1 >= 0.88 && f1 <= 1.12 && f2 >= 0.88 && f2 <= 1.12 && f1 !== f2,
);
const vSafe = vignetteParams(1, false, 0);
const vHurt = vignetteParams(0.2, true, 80);
check('vignette: increases darkness with panic and adds crimson danger when low HP/bleeding',
  vSafe.dangerAlpha === 0 && vHurt.dangerAlpha > 0.25 && vHurt.darkAlpha > vSafe.darkAlpha,
);

// --- 5. Scene wiring ---
const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const menuSrc = readFileSync('src/scenes/MenuScene.ts', 'utf8');
check('wiring: MapScene wires lightmap RT, sun shadows & vignette',
  mapSrc.includes("from '../graphicsSettings'") &&
  mapSrc.includes("from '../lighting'") &&
  mapSrc.includes('ambientAtmosphere(') &&
  mapSrc.includes('sunShadowOffset(') &&
  mapSrc.includes('vignetteParams(') &&
  mapSrc.includes('lightmapRt'),
);
check('wiring: MenuScene exposes graphics quality & player style toggles',
  menuSrc.includes("from '../graphicsSettings'") &&
  menuSrc.includes('saveGraphicsSettings(') &&
  menuSrc.includes('Đồ họa:'),
);

console.log(fail ? `\n${fail} GĐ22 CHECK(S) FAILED (of ${total})` : `\nALL GĐ22 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
