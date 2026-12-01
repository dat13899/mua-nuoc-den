// Self-check: mua P5 SpriteCook — 3 lop + dap/nghi + vong gon noi + cong chat luong.
// - weather.ts: 3 lop (toc do/dai/mau/alpha), REST_TIME 0.55s, nhanh 1/3 bien mat
//   khi dap, vong gon noi tu giot lop gan, cong slantedRain (Thap 2 lop + thang).
// - lighting.ts (arena): WeatherDrop co layer, hat RAIN chia 3 lop, renderWeather
//   ve theo lop.
// - game.ts applySettings: noi slantedRain tu QUALITY_GATES.
// Chay: npx tsx scripts/check_sprite_cook_weather.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const weatherSrc = fs.readFileSync(root + 'src/weather.ts', 'utf8');
const lightingSrc = fs.readFileSync(root + 'src/lighting.ts', 'utf8');
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const qualitySrc = fs.readFileSync(root + 'src/graphics_quality.ts', 'utf8');

// --- 3 lop mua song (weather.ts) ---
assert.ok(weatherSrc.includes('layer: 0 | 1 | 2;'), 'Drop thieu layer 0|1|2');
assert.ok(weatherSrc.includes('restUntil: number;'), 'Drop thieu restUntil');
assert.ok(
  weatherSrc.includes('const LAYER_SPEED: [number, number][] = [[190, 230], [240, 280], [300, 360]];'),
  'LAYER_SPEED phai la [[190,230],[240,280],[300,360]]',
);
assert.ok(
  weatherSrc.includes('const LAYER_LEN: [number, number][] = [[3, 5], [6, 9], [11, 17]];'),
  'LAYER_LEN phai la [[3,5],[6,9],[11,17]] (Audit5 B#7: vet gan dai hon',
);
assert.ok(
  weatherSrc.includes("const LAYER_COLOR = ['#8ea4b8', '#b8d0e0', '#e8f2f8'];"),
  'LAYER_COLOR phai la [#8ea4b8, #b8d0e0, #e8f2f8] (Audit5 B#7)',
);
assert.ok(weatherSrc.includes('const LAYER_ALPHA = [0.45, 0.55, 0.8];'), 'LAYER_ALPHA phai la [0.45, 0.55, 0.8] (Audit5 B#7)');
// Ti le sinh 140:100:55 (bu cho lop gan roi nhanh, can bang on dinh ~54:32:14).
assert.ok(weatherSrc.includes('r < 140 / 295'), 'thieu ti le sinh lop 140/295');
assert.ok(weatherSrc.includes('r < 240 / 295'), 'thieu ti le sinh lop 240/295');

// --- Dap / nghi 0.55s / 1-3 bien mat / roi vao / dung han ---
assert.ok(weatherSrc.includes('const REST_TIME = 0.55;'), 'thieu REST_TIME = 0.55');
assert.ok(weatherSrc.includes('d.restUntil = this.clock + REST_TIME;'), 'thieu dap -> nghi REST_TIME');
assert.ok(weatherSrc.includes('Math.random() < 1 / 3'), 'thieu nhanh 1/3 bien mat khi dap');
assert.ok(weatherSrc.includes('y: -len - Math.random() * 60'), 'thieu roi vao tu tren man (y am)');
assert.ok(!weatherSrc.includes('if (this.drops.length > wanted) this.drops.length = wanted;'), 'con cat bot dot ngot khi het mua — phai de giot roi not');
assert.ok(weatherSrc.includes('d.restUntil = 0;'), 'thieu het nghi -> roi lai tu tren');

// --- Vong gon noi tu giot dap (chi lop gan, co cap 160) ---
assert.ok(
  weatherSrc.includes('if (d.layer === 2 && this.splashes.length < 160)'),
  'thieu vong gon noi tu giot lop gan (cap 160)',
);
assert.ok(weatherSrc.includes('this.splashes.push({'), 'thieu push splash tai diem dap');
// Ve cham nghi 1px o day man.
assert.ok(weatherSrc.includes('viewH - 1, 1, 1'), 'thieu cham nghi 1px o day man');

// --- Cong chat luong ---
assert.ok(weatherSrc.includes('slantedRain = true;'), 'thieu truong slantedRain mac dinh true');
assert.ok(weatherSrc.includes('this.slantedRain ? 3 : 2'), 'thieu cong 3 lop / 2 lop theo slantedRain');
assert.ok(
  gameSrc.includes('this.weather.slantedRain = qualityGates(s.graphicsQuality).slantedRain;'),
  'applySettings chua noi weather.slantedRain tu QUALITY_GATES',
);
assert.ok(qualitySrc.includes('slantedRain: false'), 'QUALITY_GATES THAP phai co slantedRain: false');
assert.ok(qualitySrc.includes('slantedRain: true'), 'QUALITY_GATES VUA/CAO phai co slantedRain: true');
// Ve vet 2px cho lop gan.
assert.ok(weatherSrc.includes('const wdt = layer === 2 ? 3 : layer === 1 ? 2 : 1;'), 'thieu vet 3px cho lop gan (Audit5 B#7: cu 2px)');

// --- Mua arena 3 lop (lighting.ts) ---
assert.ok(lightingSrc.includes('layer: number;'), 'WeatherDrop thieu layer');
assert.ok(
  lightingSrc.includes('const layer = r < 1 / 3 ? 0 : r < 2 / 3 ? 1 : 2;'),
  'hat RAIN arena chua chia 3 lop',
);
assert.ok(
  lightingSrc.includes('const len = p.layer === 2 ? 5 : p.layer === 1 ? 4 : 3;'),
  'renderWeather arena chua ve dai vet theo lop',
);
assert.ok(
  lightingSrc.includes('const wdt = p.layer === 2 ? 2 : 1;'),
  'renderWeather arena chua ve rong vet theo lop',
);

console.log('check_sprite_cook_weather: OK (3 lop 140:100:55, nghi 0.55s, 1/3 bien mat, vong gon noi, cong slantedRain, arena 3 lop)');
