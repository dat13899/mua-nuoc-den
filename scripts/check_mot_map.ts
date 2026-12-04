// Self-check hop nhat 1 map (M11): khoa hoi quy cua pass mot-map — MapId 1 gia tri,
// catalog 1 map, khong con map/chuong cu, startNewRun/generateMap khong tham so map,
// JOURNAL_PAGES 13 trang, milestone dem 30 + boss moc dem 10, danger theo dem.
// Chay: npx tsx scripts/check_mot_map.ts (chua noi vao npm run check — parent noi luc merge).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);
const count = (hay: string, re: RegExp) => (hay.match(re) ?? []).length;

const srcFiles = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.ts'));
const srcAll = srcFiles.map((f) => read('src/' + f)).join('\n');
const types = read('src/types.ts');
const terrain = read('src/terrain.ts');
const game = read('src/game.ts');
const ui = read('src/ui.ts');
const html = read('index.html');
const meta = read('src/meta.ts');
const bigupdate = read('src/bigupdate.ts');
const deltaWorld = read('src/delta_world.ts');
const deltaChapters = read('src/delta_chapters.ts');

// (a) MapId chi con 1 gia tri.
must(types, /export type MapId = 'BEN_DAU_NGUON';/, 'MapId phai chi con BEN_DAU_NGUON');
must(deltaChapters, /export type RiverMapId = 'BEN_DAU_NGUON';/, 'RiverMapId phai chi con BEN_DAU_NGUON');
must(deltaChapters, /export const RIVER_MAPS: RiverMapId\[\] = \['BEN_DAU_NGUON'\];/, 'RIVER_MAPS phai chi con 1 map');

// (b) Khong con map cu trong src/ — DAU_NGUON chi duoc xuat hien trong BEN_DAU_NGUON.
mustNot(srcAll, /RUNG_DUOC|SECTOR_04|BIO_LAB|HIGHWAY|SUBWAY_RUINS/, 'src/ khong duoc con map cu (rung duoc/arena)');
assert.equal(
  srcAll.replaceAll('BEN_DAU_NGUON', '').includes('DAU_NGUON'),
  false,
  'DAU_NGUON chi duoc xuat hien trong BEN_DAU_NGUON'
);

// (c) MAP_CATALOG chi co 1 muc.
{
  const m = terrain.match(/export const MAP_CATALOG: MapMeta\[\] = \[([\s\S]*?)\];/);
  assert.ok(m, 'terrain.ts thieu MAP_CATALOG');
  assert.equal(count(m[1], /id: '/g), 1, 'MAP_CATALOG phai chi co 1 map');
  must(m[1], /id: 'BEN_DAU_NGUON'/, 'MAP_CATALOG phai la Ben Dau Nguon');
}

// (d) Khong con khai niem chuong / pha dao / bestWave trong src/.
mustNot(srcAll, /finishChapter|nextChapter|chapterUnlocked|chaptersDone|gameCompleted|bestWave/, 'src/ khong duoc con finishChapter/nextChapter/chapterUnlocked/chaptersDone/gameCompleted/bestWave');
mustNot(srcAll, /selectedMap/, 'src/ khong duoc con selectedMap');

// (e) startNewRun + generateMap khong tham so map.
// Audit5-fix-ui (F#9): ca hai duoc them seed TUY CHON (so user nhap o
// lobby de choi lai dung ban do) — seed khong phai map: van chi 1 map,
// khong chon map. Regex cu (signature khop khit 2 tham so + generateMap()
// khong tham so) duoc noi long dung cho seed, van cam mapId.
must(game, /startNewRun\(\s*opId: OperatorId = this\.selectedOperator,\s*difficulty: DifficultyMode = this\.difficulty,?[\s\S]*?(seed\?: number)?\s*\) \{/, 'startNewRun chi nhan (opId, difficulty) + seed tuy chon, khong map');
mustNot(game, /startNewRun\([^)]*mapId/i, 'startNewRun khong duoc co tham so map');
must(terrain, /generateMap\(seed: number = \(Math\.random\(\) \* 4294967296\) >>> 0\) \{/, 'generateMap nhan seed tuy chon (F#9), mac dinh ngau nhien');
mustNot(terrain, /generateMap\([^)]*mapId/i, 'generateMap khong duoc co tham so map');
must(game, /this\.endless = true;/, 'startNewRun phai bat endless = true (chi con vo tan)');
must(game, /showChapterCard\('MÙA NƯỚC ĐEN · VÔ TẬN'/, 'the mo dau phai la MUA NUOC DEN · VO TAN');

// (f) JOURNAL_PAGES = 14 trang (11 ch1 + healer + lampwright + bossnight;
// plan ghi 14 la dem thua 1 — gio dung 14 vi them trang Dem Boss, y tuong 5).
{
  const m = deltaWorld.match(/export const JOURNAL_PAGES: JournalPage\[\] = \[([\s\S]*?)\n\];/);
  assert.ok(m, 'delta_world.ts thieu JOURNAL_PAGES');
  assert.equal(count(m[1], /id: '/g), 14, 'JOURNAL_PAGES phai co 14 trang');
  mustNot(m[1], /id: 'mg_|id: 'src_|id: 'ending'/, 'JOURNAL_PAGES khong duoc con trang chuong 2/3/ending');
}

// (g) Milestone dem 30 + ha Me (M5/M6): dialog + co chi mo 1 lan/save.
must(ui, /openMilestoneDialog\(title: string, text: string, onContinue: \(\) => void, badge\?: string\)/, 'ui.ts thieu openMilestoneDialog');
must(game, /nightNumber >= 30 && !this\.meta\.data\.meta\.milestone30Shown/, 'game.ts thieu trigger milestone dem 30');
must(game, /z\.bossVariant === 'OVERLORD' && !this\.meta\.data\.meta\.milestone30Shown/, 'game.ts thieu trigger milestone ha Me Nuoc Den');
must(bigupdate, /milestone30Shown: false/, 'defaultRogueMeta phai co milestone30Shown: false');

// (h) Boss dem moi: TYRANT moi 3 dem, Me Nuoc Den (OVERLORD) moi 10 dem thay the.
must(game, /nightNumber % 10 === 0/, 'game.ts thieu luat boss moc dem 10');
must(game, /nightBossVariant = 'OVERLORD'/, 'boss moc dem 10 phai la OVERLORD');
must(game, /nightNumber % 3 === 0/, 'game.ts thieu luat boss dem thuong moi 3 dem');

// (i) Cap hiem theo dem (M6 runtime + M10 migration): floor(endlessBest/5), cap 10.
must(game, /Math\.min\(10, Math\.max\(this\.meta\.data\.meta\.danger, Math\.floor\(this\.meta\.data\.endlessBest \/ 5\)\)\)/, 'game.ts thieu cong thuc danger theo dem o binh minh');
must(meta, /meta\.danger = Math\.min\(10, Math\.max\(meta\.danger, Math\.floor\(endlessBest \/ 5\)\)\)/, 'meta.ts thieu cong thuc danger migrate v2 -> v3');
must(meta, /const endlessBest = Math\.max\(0, intOr\(parsed\.endlessBest, 0\)\);/, 'meta.ts phai kep endlessBest truoc khi tinh danger (A6-F#2: chuoi la khong duoc lam danger thanh NaN)');
must(meta, /export const SAVE_VERSION = 4;/, 'SAVE_VERSION phai la 4');

// (j) Menu chi con 1 the map hien thi (khung #mapCardsGrid M7 giu lai chi de chua
// the duy nhat + bang song sot), khong con chon map / cong tac che do.
mustNot(html, /id="mapSelect"|mode-switch|endlessToggle|arena-card/, 'index.html khong duoc con chon map / cong tac che do / the arena');
mustNot(html, /name="map"/, 'index.html khong duoc con radio chon map');
mustNot(ui, /mapSelect|thumbByMap|chapterOf/, 'ui.ts khong duoc con chon map cu');
must(ui, /M7: chi con 1 map — the duy nhat hien thi, khong chon/, 'ui.ts phai xay 1 the map duy nhat (M7)');
must(ui, /progEndlessBest.*\$\{meta\.data\.endlessBest\} đêm/, 'menu phai hien ky luc dem vo tan thay vi tien do chuong (1 span progEndlessBest, da xoa span progChapter trung o audit4 C#8)');

console.log('check_mot_map OK (MapId 1, catalog 1, khong map/chuong cu, JOURNAL 13, milestone + boss moc + danger theo dem)');
