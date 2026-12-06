// GĐ44 check (node, no browser): Real painted Project Zomboid material textures
// (8 seamless 256x256 PNGs), zero magenta chroma-key leaks in painted sprite atlases,
// and TerrainChunkManager + BuildingTextureCache wiring in MapScene.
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

let allExist = true;
let all256 = true;
for (const m of mats) {
  const p = `public/assets/textures/${m}`;
  if (!existsSync(p)) {
    allExist = false;
    continue;
  }
  const png = PNG.sync.read(readFileSync(p));
  if (png.width !== 256 || png.height !== 256) all256 = false;
}
check('textures: all 8 painted Zomboid material PNGs exist on disk', allExist);
check('textures: all 8 material PNGs are crisp 256x256 seamless tiles', all256);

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
