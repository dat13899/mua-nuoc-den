// Run every phase check in order (GĐ1 -> GĐ2 -> GĐ3 ...). Each check
// script exits non-zero on failure; this one aggregates and exits
// non-zero if any phase fails. Run: node scripts/check_all.mjs
//
// Tốc độ (feat-checkspeed): chạy SONG SONG bằng worker pool thay vì nối
// đuôi từng script bằng spawnSync — 206 script, baseline nối đuôi ~365s
// (~6 phút), pool 2 worker còn ~250s (đo 254–261s trên VM này).
// Thứ tự ĐĂNG KÝ trong CHECKS giữ nguyên như bản nối đuôi (nhiều check
// khác soi check_all.mjs bằng indexOf để assert thứ tự đăng ký — không
// đổi thứ tự đó; thứ tự CHẠY trong pool cũng theo đăng ký). Output vẫn nhóm theo từng script:
// header `=== <script> ===` + toàn bộ output của script đó + dòng
// `!! <script> FAILED` khi fail; tổng kết cuối + exit contract y hệt
// bản cũ (`ALL PHASE CHECKS PASSED` / `SOME CHECKS FAILED`, exit 0/1).
//
// Lane timing riêng: 3 check đo thời gian planning (check_lights3d,
// check_b2streets3d, check_3d_city) hay đỏ oan theo tải nên chạy NỐI
// TIẾP, máy yên, TRƯỚC pool — không vào pool, không nâng ngưỡng,
// không sửa game để pass. Đợt 3 tốc độ: mỗi check lane chỉ còn phần
// bấm giờ plan live; phần assert (mesh buildCity3D, determinism, đếm)
// tách sang check_*_assert.mjs chạy trong pool (plan đọc cache) —
// lane ~97s còn ~29s (đo đợt 3, profile section). Pool giới hạn 2 worker (VM ~1,5 CPU;
// đợt 2 đo: 2 worker 253s/257s nhanh hơn 4 worker 269s/261s —
// 4 worker tranh CPU + bộ nhớ làm mỗi check chậm ~2x, tổng wall
// không nhanh hơn; đặt CHECK_ALL_WORKERS=1..16 để đổi trên máy khác).
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

// Tầng 2 check-cache: plan thành phố lấy từ cache BỀN qua lần chạy
// (scripts/check-plan-cache.mjs, key theo hash map + code, lưu dưới
// ~/.cache/mua-nuoc-den-check) thay vì mỗi check tự plan lại ~3s/quận.
// Không còn run id / run cache như tầng 1 (đã gộp vào cache bền).

const TIMING_LANE = new Set([
  'check_lights3d.mjs',
  'check_b2streets3d.mjs',
  'check_3d_city.mjs',
]);
const MAX_WORKERS = Math.max(1, Math.min(16, Number(process.env.CHECK_ALL_WORKERS ?? 2) || 2));

// Thứ tự đăng ký (giữ nguyên bản nối đuôi — xem ghi chú đầu file).
const CHECKS = [
  'check_eyefix11.mjs',
  'check_prompt3d.mjs',
  'check_loot3d.mjs',
  'check_poiloot3d.mjs',
  'check_interact3d.mjs',
  'check_lootrespawn3d.mjs',
  'check_lootdupe3d.mjs',
  'check_multifloor3d.mjs',
  'check_pillar2_3d.mjs',
  'check_sheetrope3d.mjs',
  'check_hanoifood3d.mjs',
  'check_lootmodal3d.mjs',
  'check_farming3d.mjs',
  'check_cooking3d.mjs',
  'check_forage3d.mjs',
  'check_autotest3d.mjs',
  'check_a1rig3d.mjs',
  'check_eyefix12.mjs',
  'check_autosave3d.mjs',
  'check_trader3d.mjs',
  'check_save_version.mjs',
  'check_map_anchors.mjs',
  'check_3d_city.mjs',
  'check_3d_city_assert.mjs',
  'check_b1city3d.mjs',
  'check_b2streets3d.mjs',
  'check_b2streets_assert.mjs',
  'check_streetprops3d.mjs',
  'check_interior3d.mjs',
  'check_streetlife3d.mjs',
  'check_moodleplus3d.mjs',
  'check_lootqty3d.mjs',
  'check_deadcode3d.mjs',
  'check_hudoverlap3d.mjs',
  'check_mobilereload3d.mjs',
  'check_moodlefix3d.mjs',
  'check_safezone3d.mjs',
  'check_modalgrid3d.mjs',
  'check_charpanel3d.mjs',
  'check_toastfix3d.mjs',
  'check_warmhanoi3d.mjs',
  'check_herostand3d.mjs',
  'check_lights3d.mjs',
  'check_lights_assert.mjs',
  'check_debug_mode.mjs',
  'check_map_zombies.mjs',
  'check_generator3d.mjs',
  'check_vehicles3d.mjs',
  'check_bicycle3d.mjs',
  'check_zombie_ai3d.mjs',
  'check_radio3d.mjs',
  'check_radioforecast3d.mjs',
  'check_supplydrop3d.mjs',
  'check_siege3d.mjs',
  'check_clock3d.mjs',
  'check_save3d.mjs',
  'check_animals3d.mjs',
  'check_radioquest3d.mjs',
  'check_escape3d.mjs',
  'check_dog3d.mjs',
  'check_cat3d.mjs',
  'check_chicken3d.mjs',
  'check_herbal3d.mjs',
  'check_mapmark3d.mjs',
  'check_mapcenter3d.mjs',
  'check_maplegend3d.mjs',
  'check_poimap3d.mjs',
  'check_carsleep3d.mjs',
  'check_traps23d.mjs',
  'check_healthpanel3d.mjs',
  'check_hudlayout3d.mjs',
  'check_hudclock3d.mjs',
  'check_hudmobile3d.mjs',
  'check_inventory2pane3d.mjs',
  'check_inv2cleanup3d.mjs',
  'check_itemtip3d.mjs',
  'check_questlog3d.mjs',
  'check_toastlog3d.mjs',
  'check_settings3d.mjs',
  'check_craftsearch3d.mjs',
  'check_craftfilter3d.mjs',
  'check_panels3d.mjs',
  'check_hotbar3d.mjs',
  'check_invpolish3d.mjs',
  'check_timespeed3d.mjs',
  'check_healthinteract3d.mjs',
  'check_saveload3d.mjs',
  'check_mobilerun3d.mjs',
  'check_cardash3d.mjs',
  'check_itemcompare3d.mjs',
  'check_containercap3d.mjs',
  'check_keybind3d.mjs',
  'check_hudlayout23d.mjs',
  'check_replay3d.mjs',
  'check_moodles3d.mjs',
  'check_lowhp3d.mjs',
  'check_charlook3d.mjs',
  'check_petchips3d.mjs',
  'check_overload3d.mjs',
  'check_ambience3d.mjs',
  'check_dogfetch3d.mjs',
  'check_npcmarkers3d.mjs',
  'check_medical3d.mjs',
  'check_content3d.mjs',
  'check_hidecraft3d.mjs',
  'check_clothing3d.mjs',
  'check_seasonal3d.mjs',
  'check_barter3d.mjs',
  'check_newgame3d.mjs',
  'check_starter3d.mjs',
  'check_charcreate3d.mjs',
  'check_sleep3d.mjs',
  'check_build3d.mjs',
  'check_streetsigns3d.mjs',
  'check_shopsigns3d.mjs',
  'check_feedback10.mjs',
  'check_spatial3d.mjs',
  'check_inventory3d.mjs',
  'check_combat3d.mjs',
  'check_zombieindex3d.mjs',
  'check_zombiepop3d.mjs',
  'check_zombieSim3d.mjs',
  'check_worldsim3d.mjs',
  'check_power3d.mjs',
  'check_reputation3d.mjs',
  'check_cold3d.mjs',
  'check_fuel3d.mjs',
  'check_survivorradio3d.mjs',
  'check_exercise3d.mjs',
  'check_fire3d.mjs',
  'check_lightningfire3d.mjs',
  'check_skillbooks3d.mjs',
  'check_skillsplit3d.mjs',
  'check_market3d.mjs',
  'check_blackmarket3d.mjs',
  'check_boilwater3d.mjs',
  'check_preserve3d.mjs',
  'check_carparts3d.mjs',
  'check_pinch3d.mjs',
  'check_ctxmenu3d.mjs',
  'check_dragdrop3d.mjs',
  'check_dragqty3d.mjs',
  'check_lootsort3d.mjs',
  'check_xpfb3d.mjs',
  'check_onboard3d.mjs',
  'check_saveio3d.mjs',
  'check_barcolors3d.mjs',
  'check_graphics3d.mjs',
  'check_wornpanel3d.mjs',
  'check_pausesave3d.mjs',
  'check_mixer3d.mjs',
  'check_stambar3d.mjs',
  'check_tradesearch3d.mjs',
  'check_coopmodal3d.mjs',
  'check_questfilter3d.mjs',
  'check_modalfilter3d.mjs',
  'check_hudenv3d.mjs',
  'check_bartersearch3d.mjs',
  'check_dogsearch3d.mjs',
  'check_trmeta3d.mjs',
  'check_keybindsearch3d.mjs',
  'check_trunksearch3d.mjs',
  'check_panic3d.mjs',
  'check_reload3d.mjs',
  'check_moodstats3d.mjs',
  'check_calories3d.mjs',
  'check_playerrig3d.mjs',
  'check_nightwindows3d.mjs',
  'check_norain3d.mjs',
  'check_lampcone3d.mjs',
  'check_farmyield3d.mjs',
  'check_jamsignal3d.mjs',
  'check_checkcache2.mjs',
  'check_tutcombat3d.mjs',
  'check_trunkloot3d.mjs',
  'check_wildcull3d.mjs',
  'check_interiorloot3d.mjs',
  'check_hudbotfix3d.mjs',
  'check_botbtns3d.mjs',
  'check_propband3d.mjs',
  'check_smallfixes3d.mjs',
  'check_streetpolish3d.mjs',
  'check_trashloot3d.mjs',
  'check_stallloot3d.mjs',
  'check_signtypes3d.mjs',
  'check_narrowhud3d.mjs',
  'check_nightzombie3d.mjs',
  'check_playernight3d.mjs',
  'check_bandall3d.mjs',
  'check_promptbag3d.mjs',
  'check_hudwrap3d.mjs',
  'check_dishloot3d.mjs',
  'check_computedoor3d.mjs',
  'check_animalsil3d.mjs',
  'check_signbatch3d.mjs',
  'check_foragepitch3d.mjs',
  'check_dsgraphics3d.mjs',
  'check_treefire3d.mjs',
  'check_dsanimal3d.mjs',
  'check_dscar3d.mjs',
  'check_dsmotorbike3d.mjs',
  'check_dsparkedbike3d.mjs',
  'check_dstruck3d.mjs',
  'check_dstruckdrive3d.mjs',
  'check_dsbicycle3d.mjs',
  'check_dcchar3d.mjs',
];

// Phase checks (GĐ1...) chạy đầu tiên như trước — lấy động theo tên.
const phaseScripts = readdirSync('scripts')
  .filter((f) => /^check_phase\d+\.mjs$/.test(f))
  .sort();
// Tùy chọn CLI cho nhánh dev (mặc định không cờ = chạy full y hệt CI):
//   --filter hud,loot   chỉ chạy các check có tên chứa ít nhất 1 từ khóa
//   --skip-lane         bỏ qua 3 check TIMING_LANE (29s) khi dev trên máy bận
const cliArgs = process.argv.slice(2);
const skipLane = cliArgs.includes('--skip-lane');
const filterIdx = cliArgs.indexOf('--filter');
const filterTerms = filterIdx >= 0 && cliArgs[filterIdx + 1]
  ? cliArgs[filterIdx + 1].split(',').map((t) => t.trim().toLowerCase()).filter(Boolean)
  : [];
const scripts = [...phaseScripts, ...CHECKS].filter((s) => {
  if (skipLane && TIMING_LANE.has(s)) return false;
  if (filterTerms.length > 0 && !filterTerms.some((t) => s.toLowerCase().includes(t))) return false;
  return true;
});

// Đo thời gian từng script (đợt 2 tốc độ): bảng slowest in cuối để
// tối ưu có số liệu; không đổi exit contract, thứ tự đăng ký hay
// output của từng script. timings chỉ ghi tên script qua biến, không
// hardcode tên file nào (nhiều check soi check_all.mjs bằng indexOf).
const timings = [];
const tAll0 = Date.now();

let failed = false;
const runSequential = (s) => {
  console.log(`\n=== ${s} ===`);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [`scripts/${s}`], { stdio: 'inherit', env: process.env });
  timings.push({ s, ms: Date.now() - t0, lane: true });
  if (r.status !== 0) {
    failed = true;
    console.log(`!! ${s} FAILED (exit ${r.status})`);
  }
};
// Lane timing: nối tiếp, máy yên, trước pool.
for (const s of scripts) if (TIMING_LANE.has(s)) runSequential(s);

// Pool song song cho phần còn lại (output nhóm theo từng script: header
// + toàn bộ output của script đó in một lần khi nó xong).
// LPT scheduling: xếp các check build-mesh nặng chạy đầu tiên để 2–4
// worker kết thúc đồng đều, không bị đuôi lẻ (không đổi thứ tự mảng CHECKS
// và không lặp lại tên file .mjs để không ảnh hưởng check soi check_all.mjs).
const HEAVY_TAGS = new Set([
  '3d_city_assert', 'checkcache2', 'streetlife3d', 'interior3d',
  'streetprops3d', 'nightwindows3d', 'b2streets_assert', 'multifloor3d',
  'signtypes3d', 'streetpolish3d', 'lampcone3d',
]);
const isHeavy = (s) => HEAVY_TAGS.has(s.replace(/^check_|\.mjs$/g, ''));
const poolRaw = scripts.filter((s) => !TIMING_LANE.has(s));
const pool = [
  ...poolRaw.filter(isHeavy),
  ...poolRaw.filter((s) => !isHeavy(s)),
];
const runOne = (s) => new Promise((resolve) => {
  const t0 = Date.now();
  const child = spawn(process.execPath, [`scripts/${s}`], { stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
  let out = '';
  let err = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { err += d; });
  child.on('error', (e) => resolve({ s, status: -1, ms: Date.now() - t0, out, err: err + `\nspawn error: ${e.message}\n` }));
  child.on('close', (status) => resolve({ s, status, ms: Date.now() - t0, out, err }));
});
let next = 0;
const workers = Array.from({ length: Math.min(MAX_WORKERS, pool.length) }, async () => {
  while (next < pool.length) {
    const s = pool[next++];
    const r = await runOne(s);
    timings.push({ s, ms: r.ms, lane: false });
    console.log(`\n=== ${r.s} ===`);
    if (r.out) process.stdout.write(r.out);
    if (r.err) process.stderr.write(r.err);
    if (r.status !== 0) {
      failed = true;
      console.log(`!! ${r.s} FAILED (exit ${r.status})`);
    }
  }
});
await Promise.all(workers);

const totalMs = Date.now() - tAll0;
const laneMs = timings.filter((t) => t.lane).reduce((a, t) => a + t.ms, 0);
const sorted = [...timings].sort((a, b) => b.ms - a.ms).slice(0, 15);
console.log(`\n--- slowest checks (wall, tổng ${(totalMs / 1000).toFixed(1)}s, lane timing ${(laneMs / 1000).toFixed(1)}s) ---`);
for (const t of sorted) console.log(`  ${(t.ms / 1000).toFixed(1).padStart(6)}s  ${t.s}${t.lane ? ' (lane)' : ''}`);

console.log(failed ? '\nSOME CHECKS FAILED' : '\nALL PHASE CHECKS PASSED');
process.exit(failed ? 1 : 0);
