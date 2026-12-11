// Bỏ hẳn mưa (feat-norain) — chứng minh tĩnh: KHÔNG còn identifier
// mưa nào trong src 3D, index/3d.html, README hay bundle đã build.
// - Mưa chỉ còn trong comment lịch sử tiếng Việt ("bug zombie/mưa
//   đợt 21", "không còn mưa...") — check này KHÔNG quét từ "mưa"
//   chung, chỉ quét identifier code (không vỡ vì comment cũ).
// - Bão giữ nguyên dạng sự kiện sét + gió (stormWillHappen,
//   STORM3D.stormChance, setSky) — check pin cả phần còn lại để
//   chắc không xóa lố sang bão/trời.
// - Bundle: đọc dist/assets/main3d-*.js (chạy `npm run build`
//   trước; check FAIL rõ nếu chưa build).
// Run: node scripts/check_norain3d.mjs
import { readdirSync, readFileSync } from 'node:fs';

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

// Identifier chết của hệ mưa — phải vắng mặt tuyệt đối.
const DEAD = [
  'rainMesh', 'setRainFactor', 'rainWillFall', 'rain_barrel', 'raincoat',
  'planPuddles', 'updatePuddleWetness', 'setPuddleWetness', 'getPuddleWetness',
  'fillBarrelRain', 'tickRainBarrels', 'stormBarrelFillMult', 'stormRainsAllDay',
  'raincoatWetBlock', 'clothingWetBlock', 'unhappyRainPerMin', 'rainWaterPerDay',
  'rainIgniteMult', 'intensityGainRain', 'rewetPerHour', 'setBarrelWater',
  'rainBarrels', 'RainBarrel', 'RAINBARREL', 'setRaining', 'debugSetWeather',
  'forecastRainWillFall', 'forecastRainFlipped', 'rainLevel', 'rainGain',
  'stormRainGain', 'rainLoop', 'curRain', 'rainToday', 'rainTomorrow',
  'rainbarrel', 'fillBarrel', 'newRainBarrel3D', 'barrelFillMult',
  'barrelTaint', 'mixRainTaint', 'ageBarrelTaint', 'fillBottleFromBarrel',
  'tryFillBottleInteract3D', 'barrel-fill', 'rain-barrel', 'leakBodyMax',
  'wetness', 'wetSev', 'wetBlock', 'wet-cold', 'rainProtection',
  'registerRainBarrel', 'setStorm', 'stormMode', 'isStorm',
  'CityPuddle', 'PUDDLE', 'puddle', 'aPuddle', 'uWet',
];

// --- 1) Quét toàn bộ src 3D + entry HTML -------------------------------
const srcFiles = readdirSync('src/renderer3d')
  .filter((f) => f.endsWith('.ts'))
  .map((f) => `src/renderer3d/${f}`);
const htmlFiles = ['index.html', '3d.html'];
const allFiles = [...srcFiles, ...htmlFiles];
const sources = allFiles.map((f) => ({ file: f, src: readFileSync(f, 'utf8') }));
check('norain: rainbarrel3d.ts đã xóa', !srcFiles.includes('src/renderer3d/rainbarrel3d.ts'), '');
for (const id of DEAD) {
  const hit = sources.find(({ src }) => src.includes(id));
  check(`norain: không còn '${id}' trong src + html`, !hit, hit ? hit.file : '');
}

// --- 2) README không còn nhắc mưa/thùng mưa/áo mưa ----------------------
const readme = readFileSync('README.md', 'utf8');
for (const w of ['mưa', 'Mưa', 'MƯA', 'thùng mưa', 'áo mưa', 'rainbarrel']) {
  check(`norain: README không còn '${w}'`, !readme.includes(w), '');
}
check('norain: README đếm 205 món / 37 công thức',
  readme.includes('205 món') && readme.includes('37 công thức'), '');

// --- 3) Phần giữ lại: bão (sét + gió) + trời + múc nước hồ --------------
const siegeSrc = readFileSync('src/renderer3d/siege3d.ts', 'utf8');
check('norain: bão còn (stormWillHappen + mùa 30-120 + 8%/ngày)',
  siegeSrc.includes('export function stormWillHappen')
  && siegeSrc.includes('seasonStartDay: 30') && siegeSrc.includes('seasonEndDay: 120')
  && siegeSrc.includes('stormChance: 0.08'), '');
const weatherSrc = readFileSync('src/renderer3d/weather3d.ts', 'utf8');
check('norain: trời còn (setSky day/sunset/night + sấm sét)',
  weatherSrc.includes("h.setSky('day')") && weatherSrc.includes("h.setSky('sunset')")
  && weatherSrc.includes("h.setSky('night')") && weatherSrc.includes('registerLightningHourly'), '');
const ambSrc = readFileSync('src/renderer3d/ambience3d.ts', 'utf8');
check('norain: ambient còn gió (windLevel theo bão, không mưa)',
  ambSrc.includes('export function windLevel(storm: boolean)') && !ambSrc.includes('rain'), '');
const boilSrc = readFileSync('src/renderer3d/boilwater3d.ts', 'utf8');
check('norain: múc nước hồ còn ([E] scoop-water, đun sôi [K])',
  boilSrc.includes("id: 'scoop-water'") && boilSrc.includes('export function registerBoilWaterInteracts'), '');
const seasonalSrc = readFileSync('src/renderer3d/seasonal3d.ts', 'utf8');
check('norain: mùa mưa thành mùa nóng (SeasonKey hot/cold)',
  seasonalSrc.includes("'hot' | 'cold'") && !seasonalSrc.includes("'rainy'"), '');

// --- 4) Bundle đã build không còn identifier mưa -------------------------
const distFiles = readdirSync('dist/assets').filter((f) => f.startsWith('main3d-') && f.endsWith('.js'));
check('norain: có bundle main3d để quét (chạy npm run build trước)', distFiles.length === 1, distFiles.join(','));
if (distFiles.length === 1) {
  const bundle = readFileSync(`dist/assets/${distFiles[0]}`, 'utf8');
  for (const id of DEAD) {
    check(`norain: bundle không còn '${id}'`, !bundle.includes(id), distFiles[0]);
  }
  check('norain: bundle còn bão + trời (chuỗi SIÊU BÃO / Trời quang)',
    bundle.includes('SIÊU BÃO') && bundle.includes('Trời quang'), '');
}

console.log(`\n${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
