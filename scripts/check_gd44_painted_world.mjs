// GĐ44 check (node, no browser) — fix-notextures (2026-12-07): ALL painted
// Project Zomboid material textures are REMOVED; ground + buildings are FLAT old
// colors again — EXCEPT water, which keeps the new #367494 + ripples per the
// user decision 2026-12-07 (overrides the flat-colour rule for water ONLY).
// This check asserts: the 8 texture files are gone, the loader is
// empty, no pattern/glaze code remains, ground + buildings use the exact flat
// colors from before GĐ44, sprite atlases are untouched, and the chunk/cache
// wiring in MapScene still works.
import { readFileSync, existsSync } from 'node:fs';
import { PNG } from 'pngjs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

// fix-notextures: ALL 8 painted material PNGs are gone (grass in fix-nograss + 7 here).
const mats = [
  'tex-grass.png',
  'tex-asphalt.png',
  'tex-sidewalk.png',
  'tex-water.png',
  'tex-roof-tile.png',
  'tex-roof-concrete.png',
  'tex-wall-plaster.png',
  'tex-floor-bong.png',
];
let anyExists = false;
for (const m of mats) {
  if (existsSync(`public/assets/textures/${m}`)) anyExists = true;
}
check('fix-notextures: all 8 painted material PNGs deleted from public/assets/textures', !anyExists);

const terrainSrc = readFileSync('src/terrainChunks.ts', 'utf8');
const buildingSrc = readFileSync('src/buildingCache.ts', 'utf8');

// Loader is empty — no entries, no keys, no texture paths.
check('fix-notextures: ZOMBOID_MAT_TEXTURES loader is empty (typed empty record)',
  terrainSrc.includes('export const ZOMBOID_MAT_TEXTURES: Record<string, { key: string; path: string }> = {};'));
check('fix-notextures: no zmat_ texture keys or tex- paths in terrainChunks.ts',
  !terrainSrc.includes('zmat_') && !terrainSrc.includes('tex-'));
check('fix-notextures: no zmat_ texture keys or tex- paths in buildingCache.ts',
  !buildingSrc.includes('zmat_') && !buildingSrc.includes('tex-'));

// No pattern/glaze code remains for the removed textures.
check('fix-notextures: no getPattern / pattern vars in terrainChunks.ts (no sidewalkPat/asphaltPat/waterPat)',
  !terrainSrc.includes('getPattern') &&
  !terrainSrc.includes('sidewalkPat') &&
  !terrainSrc.includes('asphaltPat') &&
  !terrainSrc.includes('waterPat'));
check('fix-notextures: no getPattern / pattern vars in buildingCache.ts (no wallPat/tilePat/concPat/rPat/useTile)',
  !buildingSrc.includes('getPattern') &&
  !buildingSrc.includes('wallPat') &&
  !buildingSrc.includes('tilePat') &&
  !buildingSrc.includes('concPat') &&
  !buildingSrc.includes('rPat') &&
  !buildingSrc.includes('useTile'));
check('fix-notextures: isReady() no longer waits on textures (always true)',
  terrainSrc.includes('isReady(): boolean') && buildingSrc.includes('isReady(): boolean') &&
  !terrainSrc.includes('patternsReady') && !buildingSrc.includes("textures.exists(ZOMBOID_MAT_TEXTURES"));

// Flat old colors — ground (literals match COVER_COLORS in worldcover.ts + MapScene C.*).
check('fix-notextures: base ground is flat old grass #6a8f4f',
  terrainSrc.includes("ctx.fillStyle = '#6a8f4f'"));
check('fix-notextures: flat cover colors sidewalk #9a9484 / alley #7a7568 / yard #9a6a48 / park #3a6030 / market #b59a68 / site #7a6a4e',
  terrainSrc.includes("sidewalk: '#9a9484'") &&
  terrainSrc.includes("alley: '#7a7568'") &&
  terrainSrc.includes("yard: '#9a6a48'") &&
  terrainSrc.includes("park: '#3a6030'") &&
  terrainSrc.includes("market: '#b59a68'") &&
  terrainSrc.includes("site: '#7a6a4e'"));
check('fix-notextures: water keeps the new #367494 + ripples (user decision 2026-12-07, overrides the flat-colour rule for water ONLY)',
  terrainSrc.includes("ctx.fillStyle = '#367494'") &&
  terrainSrc.includes("ctx.strokeStyle = 'rgba(190,224,238,0.16)'") &&
  !terrainSrc.includes("ctx.fillStyle = '#2f6a8a'"));
// (User decision 2026-12-07: KEEP the new water #367494 + F4map-style
// ripples from the 3D commit, overriding the flat-colour decision —
// for WATER ONLY. Every other surface (grass/roads/sidewalk/walls/
// roofs) stays flat old colours, asserted above/below. The old
// #2f6a8a must be gone from the chunk water, so a revert is caught.
// Note: MapScene C.water (0x2f6a8a) is still the old shade — it is
// only the !chunksReady fallback fill, and the drink/water-bottle
// item icons reuse the same hex; unifying the fallback is a game
// decision, not part of this check.)
check('fix-notextures: roads are flat old colors asphalt #3a3a3e / service #44443e / footway #8a8578 / steps #848278 / dirt #7a6850',
  terrainSrc.includes(": '#3a3a3e'") &&
  terrainSrc.includes("? '#44443e'") &&
  terrainSrc.includes("? '#8a8578'") &&
  terrainSrc.includes("? '#848278'") &&
  terrainSrc.includes("? '#7a6850'"));
check('fix-notextures: curb is flat per-type curbColor (no pattern + no light glaze)',
  terrainSrc.includes("ctx.fillStyle = '#' + curb.curbColor.toString(16).padStart(6, '0')") &&
  !terrainSrc.includes("rgba(136,134,122,0.22)"));
check('fix-notextures: no dark texture glazes left in terrainChunks.ts',
  !terrainSrc.includes('rgba(130,126,114,0.14)') &&
  !terrainSrc.includes('rgba(54,54,50,0.36)') &&
  !terrainSrc.includes('rgba(136,102,72,0.28)') &&
  !terrainSrc.includes('rgba(134,114,80,0.30)') &&
  !terrainSrc.includes('rgba(128,108,74,0.36)') &&
  !terrainSrc.includes('rgba(116,92,62,0.45)') &&
  !terrainSrc.includes('rgba(26,28,32,0.18)'));

// Flat old colors — buildings (wallColorFor / roofColorFor from render.ts, pre-GĐ44).
check('fix-notextures: walls use flat wallColorFor (no pattern, no same-color glaze)',
  buildingSrc.includes('ctx.fillStyle = hexToRgba(wallColorFor(b.cat, bIdx, w.dir), 1)') &&
  !buildingSrc.includes("w.dir === 'S' ? 0.52 : 0.36"));
check('fix-notextures: roofs use flat roofColorFor (no pattern, no same-color glaze)',
  buildingSrc.includes('ctx.fillStyle = hexToRgba(roofCol, 1)') &&
  !buildingSrc.includes('useTile ? 0.22 : 0.32'));

// Pipeline must not regenerate the deleted files.
const artSrc = readFileSync('scripts/process-zomboid-art.mjs', 'utf8');
check('fix-notextures: process-zomboid-art.mjs TEX_FILES is empty (pipeline regenerates nothing)',
  artSrc.includes('const TEX_FILES = [];'));
check('fix-notextures: process-zomboid-art.mjs has no tex- file references',
  !artSrc.includes('tex-'));

// Sprite atlases are untouched (they are art, not flat-color textures).
const spritePaths = [
  'public/assets/sprites/trees-iso.png',
  'public/assets/sprites/props-iso.png',
  'public/assets/sprites/furniture-iso.png',
];
let magentaLeaks = 0;
for (const sp of spritePaths) {
  const png = PNG.sync.read(readFileSync(sp));
  for (let i = 0; i < png.data.length; i += 4) {
    const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2], a = png.data[i + 3];
    if (a > 128 && r > 220 && b > 220 && g < 50) magentaLeaks++;
  }
}
check('chroma-key: zero opaque pure-magenta leak pixels across painted trees/props/furniture',
  magentaLeaks === 0, `leaks=${magentaLeaks}`);

const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates TerrainChunkManager & BuildingTextureCache with ZOMBOID_MAT_TEXTURES',
  mapSrc.includes('TerrainChunkManager') &&
  mapSrc.includes('BuildingTextureCache') &&
  mapSrc.includes('ZOMBOID_MAT_TEXTURES'));

console.log(fail ? `\n${fail} GĐ44 CHECK(S) FAILED (of ${total})` : `\nALL GĐ44 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
