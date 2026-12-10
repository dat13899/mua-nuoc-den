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
// eye-fix11 check (loop11 — 3 leftover bugs from the đợt 6 eye-check:
// Bạch Mai gate preset, stale street label after teleport, 2nd
// character keeping the previous occupation)
console.log('\n=== check_eyefix11.mjs ===');
const eyefix11 = spawnSync(process.execPath, ['scripts/check_eyefix11.mjs'], { stdio: 'inherit' });
if (eyefix11.status !== 0) {
  failed = true;
  console.log(`!! check_eyefix11.mjs FAILED (exit ${eyefix11.status})`);
}
// 3D prompt freeze (readme-fixes-fingerprint): the interact prompt is
// only refreshed inside animate()'s playing gate, so dying next to an
// open door froze "🚪 [E] Đóng cửa · [B] Đóng ván" onto the game-over
// screen and the main menu. Fail-on-old: FAILS on master f691312.
console.log('\n=== check_prompt3d.mjs ===');
const prompt3d = spawnSync(process.execPath, ['scripts/check_prompt3d.mjs'], { stdio: 'inherit' });
if (prompt3d.status !== 0) {
  failed = true;
  console.log(`!! check_prompt3d.mjs FAILED (exit ${prompt3d.status})`);
}
// 3D container loot (readme-fixes-fingerprint): per-kind thematic
// minimum + lower gun rates (pistol 20% -> 10%, shotgun 10% -> 5%),
// so a first-open container never feels empty and kitchens always
// hold food/drink. Fail-on-old: FAILS on the old generic table.
console.log('\n=== check_loot3d.mjs ===');
const loot3d = spawnSync(process.execPath, ['scripts/check_loot3d.mjs'], { stdio: 'inherit' });
if (loot3d.status !== 0) {
  failed = true;
  console.log(`!! check_loot3d.mjs FAILED (exit ${loot3d.status})`);
}
// S4 interact registry (refactor): prompt + handler [E] share one
// resolve (interact3d.ts) — duplicate id/priority throws, the
// container/door band follows the doorFirst rule, fishing overrides
// the prompt. Fail-on-old: FAILS on master f13f6cc (no registry).
console.log('\n=== check_interact3d.mjs ===');
const interact3d = spawnSync(process.execPath, ['scripts/check_interact3d.mjs'], { stdio: 'inherit' });
if (interact3d.status !== 0) {
  failed = true;
  console.log(`!! check_interact3d.mjs FAILED (exit ${interact3d.status})`);
}
// loop5-lootrespawn: 3D loot respawns 7 game-days after looting
// (2D GĐ13 rule: looted = took >= 1 item, refill = same table at
// 60%, replaces leftovers, one refill per loot) + the dupe fix (a
// searched container re-rolled fresh loot on every load/zone change
// because the roll never read searchedFurn). Fail-on-old: FAILS on
// master b9c6aed (no respawn API in loot3d.ts).
console.log('\n=== check_lootrespawn3d.mjs ===');
const lootrespawn3d = spawnSync(process.execPath, ['scripts/check_lootrespawn3d.mjs'], { stdio: 'inherit' });
if (lootrespawn3d.status !== 0) {
  failed = true;
  console.log(`!! check_lootrespawn3d.mjs FAILED (exit ${lootrespawn3d.status})`);
}
// loop11-lootdupe: a looted container must not roll fresh loot after
// a save/load. Two root causes: (1) loadZone never re-activated the
// interior after Continue from an indoor save (animate() only rebuilds
// it when the containing building changes, but the save restores
// currentBuilding to that house — getActive() stayed null, no loot
// prompt, [E] did something else); (2) the looted stamp lived only in
// memory until the 20s autosave, so a reload/crash in that window
// re-rolled the container. Fix: re-activate the interior at the end of
// loadZone + saveGame(true) right after every take. Fail-on-old:
// FAILS on master ec6cb87 (no interior re-activation, no save after
// takes, autotest opens the container directly instead of via [E]).
console.log('\n=== check_lootdupe3d.mjs ===');
const lootdupe3d = spawnSync(process.execPath, ['scripts/check_lootdupe3d.mjs'], { stdio: 'inherit' });
if (lootdupe3d.status !== 0) {
  failed = true;
  console.log(`!! check_lootdupe3d.mjs FAILED (exit ${lootdupe3d.status})`);
}
// PILLAR A4 — nhà nhiều tầng 3D: tầng theo chiều cao OSM (tối đa
// 3, khác 2D tối đa 4), cầu thang computeStairwell 2D tái dùng
// (4.667 nhà có cầu thang: HC 817 / PC 1582 / GH 1503 / BM 765),
// [E] slot 5c + PgUp/PgDn, zombie tầng trệt không cắn được người
// tầng trên, tủ tầng trên +20% đồ hiếm/giáp mỗi tầng (key `:fN`),
// tầng lưu save (field optional `floor`, không bump v5).
// Fail-on-old: FAILS on master 580b6ea (không có multifloor3d.ts).
console.log('\n=== check_multifloor3d.mjs ===');
const multifloor3d = spawnSync(process.execPath, ['scripts/check_multifloor3d.mjs'], { stdio: 'inherit' });
if (multifloor3d.status !== 0) {
  failed = true;
  console.log(`!! check_multifloor3d.mjs FAILED (exit ${multifloor3d.status})`);
}
// Trụ cột 2 đợt 12 (loop12-pillar2): loot xác zombie theo nghề (thối
// theo ngày, hết hạn 3 ngày, mùi kéo zombie 25m) + báo động nhà theo
// quận (phố cổ 35% / hoàng cầu 20% / ga 25% / bạch mai 22%, nhà giàu
// +15pp, trần 50%, còi hú 90 phút game kéo zombie 60m, tắt bằng [E]
// ở bảng điều khiển) + leo cửa sổ kính vỡ ([E] đập kính ồn 28m / leo
// qua, 35% cứa tay nếu chưa dọn mảnh kính, Shift+[E] dọn 5 phút).
// Fail-on-old: FAILS on master 5990a20 (không có pillar2_3d.ts).
console.log('\n=== check_pillar2_3d.mjs ===');
const pillar2_3d = spawnSync(process.execPath, ['scripts/check_pillar2_3d.mjs'], { stdio: 'inherit' });
if (pillar2_3d.status !== 0) {
  failed = true;
  console.log(`!! check_pillar2_3d.mjs FAILED (exit ${pillar2_3d.status})`);
}
// Dây thừng ga (sheet rope B42): chế 1 Vải -> 1 dây (Chế tạo 1,
// 15 XP), gắn ở cửa sổ tầng trên đã vỡ kính (cần Búa + 1 Đinh),
// 1 dây/tầng (tầng 3 cần 2), [E] leo xuống đất an toàn / leo lên
// lại qua dây (priority 54, thắng cửa sổ 55), Shift+[E] thu dây,
// save field `sheetRopes` optional (không bump v5).
// Fail-on-old: FAILS on master 8fdb5ee (không có sheetrope3d.ts).
console.log('\n=== check_sheetrope3d.mjs ===');
const sheetrope3d = spawnSync(process.execPath, ['scripts/check_sheetrope3d.mjs'], { stdio: 'inherit' });
if (sheetrope3d.status !== 0) {
  failed = true;
  console.log(`!! check_sheetrope3d.mjs FAILED (exit ${sheetrope3d.status})`);
}
// Món ăn Hà Nội (feat-hanoifood): 5 món nấu [K] — phở gà (thịt +
// bánh phở + thảo mộc + nước), bún chả (thịt + bún + thảo mộc),
// bánh mì thịt nướng (bánh mì + thịt + thảo mộc), cơm rang (gạo +
// thịt + rau bất kỳ), canh chua cá (cá + cà chua + nước); món nào
// cũng hơn đồ hộp (+38/+6), món nước bù khát + ấm người (warm),
// món nào cũng đỡ mệt. Nguyên liệu: bánh phở/bún/bánh mì trong tủ
// bếp, hạt rau thơm trong gói hạt + trồng được (cây 5 ngày),
// bánh mì + bánh phở bán ở chợ (thương nhân).
// Fail-on-old: FAILS on master f33d673 (không có món Hà Nội).
console.log('\n=== check_hanoifood3d.mjs ===');
const hanoifood3d = spawnSync(process.execPath, ['scripts/check_hanoifood3d.mjs'], { stdio: 'inherit' });
if (hanoifood3d.status !== 0) {
  failed = true;
  console.log(`!! check_hanoifood3d.mjs FAILED (exit ${hanoifood3d.status})`);
}
// loop8-lootmodal (P0): openLootModal must call closeAllModals()
// BEFORE assigning activeLootTarget — closeAllModals() nulls the
// target (intended on real close), so the old order (assign then
// close) wiped the target, renderLootModal() early-returned, and
// the loot modal only ever showed its static empty HTML while
// "Lấy tất cả" took nothing, since the 3D launch commit 3ac8323.
// Fail-on-old: FAILS on master f6395bd (assignment before close).
console.log('\n=== check_lootmodal3d.mjs ===');
const lootmodal3d = spawnSync(process.execPath, ['scripts/check_lootmodal3d.mjs'], { stdio: 'inherit' });
if (lootmodal3d.status !== 0) {
  failed = true;
  console.log(`!! check_lootmodal3d.mjs FAILED (exit ${lootmodal3d.status})`);
}
// loop1-farming: 3D farm plots (dig/plant/water/harvest, rain waters
// partly, dry 3 days kills) + deep fishing (worm bait, visible wait,
// bite chance by hour + Survival level). Fail-on-old: FAILS on
// master 9f6dd75 (no farming3d.ts).
console.log('\n=== check_farming3d.mjs ===');
const farming3d = spawnSync(process.execPath, ['scripts/check_farming3d.mjs'], { stdio: 'inherit' });
if (farming3d.status !== 0) {
  failed = true;
  console.log(`!! check_farming3d.mjs FAILED (exit ${farming3d.status})`);
}
// loop2-cooking: campfire (4 planks + 1 can / 1 cloth, 1 can ~2h) +
// deep cooking at the fire (5 recipes, 10 min each — the 5th is the
// loop4-forage grilled mushroom, which makes toxic mushrooms safe)
// + food spoilage (meat/fish 2 days, veg 4 days, forage berries /
// mushroom 2 days, herbs/lemongrass 5 days; fresh -> stale -> rotten)
// + raw meat poisoning chance. Fail-on-old: FAILS on master e111c0e (no
// cooking3d.ts).
console.log('\n=== check_cooking3d.mjs ===');
const cooking3d = spawnSync(process.execPath, ['scripts/check_cooking3d.mjs'], { stdio: 'inherit' });
if (cooking3d.status !== 0) {
  failed = true;
  console.log(`!! check_cooking3d.mjs FAILED (exit ${cooking3d.status})`);
}
// loop4-forage: foraging on park/grass landuse (30 game-minutes per
// attempt, find chance by hour + Survival level + erosion stage) +
// trapping (2 craftable traps, daily catch check, bait matters,
// per-zone save like generators). Fail-on-old: FAILS on master
// d886b9b (no forage3d.ts).
console.log('\n=== check_forage3d.mjs ===');
const forage3d = spawnSync(process.execPath, ['scripts/check_forage3d.mjs'], { stdio: 'inherit' });
if (forage3d.status !== 0) {
  failed = true;
  console.log(`!! check_forage3d.mjs FAILED (exit ${forage3d.status})`);
}
// loop-autotest: bộ tự kiểm trong game (?debug=1&autotest=<tên|all>) +
// tua nhanh debug (1x/10x/60x, tới mốc phát sóng, đốt hết lửa, qua 1
// ngày). Fail-on-old: FAILS on master fc7100f (không có autotest3d.ts).
console.log('\n=== check_autotest3d.mjs ===');
const autotest3d = spawnSync(process.execPath, ['scripts/check_autotest3d.mjs'], { stdio: 'inherit' });
if (autotest3d.status !== 0) {
  failed = true;
  console.log(`!! check_autotest3d.mjs FAILED (exit ${autotest3d.status})`);
}
// Pillar A1 (phase 2): nhân vật có khớp + zombie 3 phần + lén lút
// [Ctrl] (tốc ×0.56, bước chân ồn 8m → 3m, tầm nhìn zombie ×0.55,
// đánh lén sau lưng ×1.6). Fail-on-old: FAILS on master 580b6ea (no
// stealth3d.ts, player vẫn capsule, zombie vẫn 1 InstancedMesh,
// phím Ctrl trống).
console.log('\n=== check_a1rig3d.mjs ===');
const a1rig3d = spawnSync(process.execPath, ['scripts/check_a1rig3d.mjs'], { stdio: 'inherit' });
if (a1rig3d.status !== 0) {
  failed = true;
  console.log(`!! check_a1rig3d.mjs FAILED (exit ${a1rig3d.status})`);
}
// loop12-eyefix: kiểm mắt + sửa visual phase 2 — mái/tường giữ màu
// gốc (xám nhợt → ngói đỏ/vàng đất), hemi ngày ấm, hoàng hôn bớt
// cam, đêm sáng hơn một chút, ACES exposure giữ 1.15, bó vỉa không
// còn nằm trên mặt đường khác. Fail-on-old: FAILS on master 5990a20
// (mix cũ + hemi/hoàng hôn/đêm cũ).
console.log('\n=== check_eyefix12.mjs ===');
const eyefix12 = spawnSync(process.execPath, ['scripts/check_eyefix12.mjs'], { stdio: 'inherit' });
if (eyefix12.status !== 0) {
  failed = true;
  console.log(`!! check_eyefix12.mjs FAILED (exit ${eyefix12.status})`);
}
// loop10-autosave: autosave định kỳ 20s + lưu khi ẩn/đóng tab +
// chỉ báo HUD giờ lưu gần nhất; không đổi key/version save, không
// hồi sinh save sau chết/thắng/chơi mới. Fail-on-old: FAILS on
// master 9a62ec7 (no AUTOSAVE3D / autosaveTick / autosaveOnTabHidden
// / hud-save / autotest autosave).
console.log('\n=== check_autosave3d.mjs ===');
const autosave3d = spawnSync(process.execPath, ['scripts/check_autosave3d.mjs'], { stdio: 'inherit' });
if (autosave3d.status !== 0) {
  failed = true;
  console.log(`!! check_autosave3d.mjs FAILED (exit ${autosave3d.status})`);
}
// loop5-trader: thương nhân lang thang (4 điểm đổi theo ngày bằng hash,
// stock giới hạn + restock hôm sau, huyết thanh đắt nhất tối đa 1 liều,
// đổi ngang giá ±20%, save/load giữ stock + vị trí). Fail-on-old:
// FAILS on master b9c6aed (no trader3d.ts).
console.log('\n=== check_trader3d.mjs ===');
const trader3d = spawnSync(process.execPath, ['scripts/check_trader3d.mjs'], { stdio: 'inherit' });
if (trader3d.status !== 0) {
  failed = true;
  console.log(`!! check_trader3d.mjs FAILED (exit ${trader3d.status})`);
}
// save-version-bump: old saves are discarded, never migrated. The 3D
// commit regenerated all map JSONs, so ~98% of stored building indices
// now point at different houses — a pre-regen save would load into
// silently corrupt world state. User decision 2026-12-07: wipe old
// saves (2D SAVE_VERSION 1 -> 2, LEGACY_WORLD_VERSION 1 -> 2, 3D save
// v3 -> v4, "from the 3D build, everyone starts fresh"). Fail-on-old:
// FAILS on master ae7c740 (versions 1/1/3, no 3D discard).
console.log('\n=== check_save_version.mjs ===');
const saveVersion = spawnSync(process.execPath, ['scripts/check_save_version.mjs'], { stdio: 'inherit' });
if (saveVersion.status !== 0) {
  failed = true;
  console.log(`!! check_save_version.mjs FAILED (exit ${saveVersion.status})`);
}
// Map anchors (Dec 2026 Overpass regen): named features the API map call
// silently lost (Ho Linh Quang, Red River ring, ferry terminal) must keep
// existing; the next regen fails loudly instead of losing a lake quietly.
console.log('\n=== check_map_anchors.mjs ===');
const mapAnchors = spawnSync(process.execPath, ['scripts/check_map_anchors.mjs'], { stdio: 'inherit' });
if (mapAnchors.status !== 0) {
  failed = true;
  console.log(`!! check_map_anchors.mjs FAILED (exit ${mapAnchors.status})`);
}
// 3D city beauty (beautify-3d-houses): windows on house walls (street-
// facing first, deterministic per building), static door recesses on the
// road-closest edge (same edge computeDoor picks for the hinged panel),
// grid-accelerated street-tree scatter (~180/zone on top of park trees),
// varied light muted roof colours. Map-agnostic: every bound is derived
// from the map data at runtime, so the check survives the Overpass regen.
// Fail-on-old: FAILS on master 01659c6 (no planCityDetails).
console.log('\n=== check_3d_city.mjs ===');
const city3d = spawnSync(process.execPath, ['scripts/check_3d_city.mjs'], { stdio: 'inherit' });
if (city3d.status !== 0) {
  failed = true;
  console.log(`!! check_3d_city.mjs FAILED (exit ${city3d.status})`);
}
// PILLAR B1 — Kiến trúc Hà Nội 2026: bảng màu F4map (tường 85% về
// trắng, mái 55% về trắng), texture stucco procedural, ban công, mái
// hiên di động, biển hiệu tầng 1, parapet, mái dốc, tum cầu thang,
// bồn nước inox, khối HVAC, đèn tuýp trắng xen vàng, ACES — tất cả
// batch vào bldBuilder/litBuilder, không thêm draw call (trần 21).
// Fail-on-old: FAILS on master 580b6ea (không có plan B1 nào).
console.log('\n=== check_b1city3d.mjs ===');
const b1city3d = spawnSync(process.execPath, ['scripts/check_b1city3d.mjs'], { stdio: 'inherit' });
if (b1city3d.status !== 0) {
  failed = true;
  console.log(`!! check_b1city3d.mjs FAILED (exit ${b1city3d.status})`);
}
// PILLAR B2 streets/lakeside: lòng đường thụt -0.045m + bó vỉa cao
// 17cm (thụt ở ngã rẽ), vạch sang đường ở ngã rẽ, lan can xanh ven hồ,
// hàng cây ven hồ (phượng đỏ), cột đèn / ghế đá / thùng rác / tủ điện /
// rào chắn, texture vỉa hè + nhựa đường procedural. Tối đa +1 draw
// call (trần 21). Fail-on-old: FAILS on master 580b6ea (no
// planStreetDetails).
console.log('\n=== check_b2streets3d.mjs ===');
const b2streets = spawnSync(process.execPath, ['scripts/check_b2streets3d.mjs'], { stdio: 'inherit' });
if (b2streets.status !== 0) {
  failed = true;
  console.log(`!! check_b2streets3d.mjs FAILED (exit ${b2streets.status})`);
}
// Đợt 15 streetprops: cây vỉa hè (900/quận, cap) + xe đỗ (450/quận,
// cap, chỉ trang trí — không loot/lái) + thùng rác đường phố (+150/
// quận), vị trí deterministic, không chắn đường/cửa nhà/spawn, +0
// draw call (cây gộp 2 InstancedMesh có sẵn, xe gộp mesh batched
// b2-streetprops). Fail-on-old: FAILS on master 94ef586 (no
// streetTrees/parkedCars).
console.log('\n=== check_streetprops3d.mjs ===');
const streetprops3d = spawnSync(process.execPath, ['scripts/check_streetprops3d.mjs'], { stdio: 'inherit' });
if (streetprops3d.status !== 0) {
  failed = true;
  console.log(`!! check_streetprops3d.mjs FAILED (exit ${streetprops3d.status})`);
}
// Đợt 16 interior: đồ nhỏ trang trí trong nhà (sách/bát/đèn/chậu/cốc
// trên mặt đồ kê, chỉ visual) + mesh ván chắn cửa sổ thật + nội thất
// tầng trên random riêng theo seed tầng (thưa/trống/tránh cầu thang),
// KHÔNG động gameplay/loot, KHÔNG đổi save, +0 draw call mesh quận.
// Fail-on-old: FAILS on master cd2a49aa (no planInteriorProps /
// no interiorSeedForFloor / no setCityWindows).
console.log('\n=== check_interior3d.mjs ===');
const interior3d = spawnSync(process.execPath, ['scripts/check_interior3d.mjs'], { stdio: 'inherit' });
if (interior3d.status !== 0) {
  failed = true;
  console.log(`!! check_interior3d.mjs FAILED (exit ${interior3d.status})`);
}
// Đợt 16 streetlife: đèn giao thông ở ngã tư lớn (19–24/quận, đổi
// màu theo phút game) + cột điện (712–900/quận) + dây điện (331–436
// nhịp/quận) + sao (400) + trăng ban đêm + NPC chưa chiêu mộ tuần tra
// quanh điểm hẹn (vòng 4m, tốc độ đi bộ). Vị trí deterministic,
// không chắn đường/cửa nhà. +2 draw call/quận (1 InstancedMesh bóng
// đèn + 1 LineSegments dây; cột/đầu đèn gộp vào mesh batched có sẵn;
// sao/trăng là 2 call toàn cảnh, không theo quận). Fail-on-old:
// FAILS on master cd2a49aa (no trafficLights/powerPoles).
console.log('\n=== check_streetlife3d.mjs ===');
const streetlife3d = spawnSync(process.execPath, ['scripts/check_streetlife3d.mjs'], { stdio: 'inherit' });
if (streetlife3d.status !== 0) {
  failed = true;
  console.log(`!! check_streetlife3d.mjs FAILED (exit ${streetlife3d.status})`);
}
// Đợt 17 moodleplus (UI thuần): chip "+N" khi moodle tràn khỏi
// #moodles (2 hàng desktop / 1 hàng màn ngắn, bấm chip thì #moodle-tip
// hiện danh sách đang ẩn) + icon theo mức cho panic (😨/😰/😱/🥵) và 3
// stat cảm xúc (😞/😟/😢/😭, 🥱/😑/😪/😴, 😬/😓/😰/🤯) + ô hotbar súng
// hiện đạn trong băng "(X/Y)" + sig-cache cho #moodles. Fail-on-old:
// FAILS on master ad0eef3b (no hud-more-chip / panicIconForLevel).
console.log('\n=== check_moodleplus3d.mjs ===');
const moodleplus3d = spawnSync(process.execPath, ['scripts/check_moodleplus3d.mjs'], { stdio: 'inherit' });
if (moodleplus3d.status !== 0) {
  failed = true;
  console.log(`!! check_moodleplus3d.mjs FAILED (exit ${moodleplus3d.status})`);
}
// Đợt 17 lootqty (UI thuần): popup chọn số lượng cho nút Lấy modal
// loot [E] + nút Gửi/Lấy modal chó (tái dùng div #drag-qty + CSS
// .dq-* của dragqty đợt 11) + sửa 1 dòng TV "Dạy nấu ăn Hà Nội" cho
// XP Nấu ăn (cooking) thay vì Chế tạo. Fail-on-old: FAILS on master
// ace0f303 (no lootQtyPending).
console.log('\n=== check_lootqty3d.mjs ===');
const lootqty3d = spawnSync(process.execPath, ['scripts/check_lootqty3d.mjs'], { stdio: 'inherit' });
if (lootqty3d.status !== 0) {
  failed = true;
  console.log(`!! check_lootqty3d.mjs FAILED (exit ${lootqty3d.status})`);
}
// loop12-lights: đèn đường phát sáng thật ban đêm (nón sáng + vệt sáng
// mặt đường + quầng đầu đèn, batch vào lit mesh — 0 draw call mới, chỉ
// sáng ban đêm) + vũng nước mưa (gộp vào mesh nước đầu tiên, shader
// nước clone với uWet/aPuddle, đầy sau 90 phút mưa, khô sau 6 giờ
// tạnh, chỉ visual — không trơn/trượt). Fail-on-old: FAILS on master
// 5990a20 (no planPuddles / updatePuddleWetness / setPuddleWetness).
console.log('\n=== check_lights3d.mjs ===');
const lights3d = spawnSync(process.execPath, ['scripts/check_lights3d.mjs'], { stdio: 'inherit' });
if (lights3d.status !== 0) {
  failed = true;
  console.log(`!! check_lights3d.mjs FAILED (exit ${lights3d.status})`);
}
// Debug mode (?debug=1): teleport / set-time / god mode / freeze zombies
// for fast eye-checks — no more 30+ minutes of walking and waiting for
// the clock. Gated by the URL param: without it no panel exists in the
// DOM and no debug path runs. Fail-on-old: FAILS on master d0f6cfd.
console.log('\n=== check_debug_mode.mjs ===');
const debugMode = spawnSync(process.execPath, ['scripts/check_debug_mode.mjs'], { stdio: 'inherit' });
if (debugMode.status !== 0) {
  failed = true;
  console.log(`!! check_debug_mode.mjs FAILED (exit ${debugMode.status})`);
}
// Map zombie dots (feat-map-zombie-dots): pressing M opens the map
// view, and every living zombie shows as a small red dot projected
// from its world position (same projection as the landmark labels),
// tracking it as it moves; closing the map hides every dot at once.
// Fail-on-old: FAILS on master d0f6cfd (no mapDots, no #zombie-dots).
console.log('\n=== check_map_zombies.mjs ===');
const mapZombies = spawnSync(process.execPath, ['scripts/check_map_zombies.mjs'], { stdio: 'inherit' });
if (mapZombies.status !== 0) {
  failed = true;
  console.log(`!! check_map_zombies.mjs FAILED (exit ${mapZombies.status})`);
}
// Generator fuel + siphon (loop1-generator): a placed generator burns
// 4 fuel / game-hour, switches off dry, growls every 30 game-minutes
// (alertZombies 40m), refuels with a Can xăng, and fuel can be
// siphoned from a parked vehicle (55 per can). Fail-on-old: FAILS on
// master 9f6dd75 (no generator3d.ts).
console.log('\n=== check_generator3d.mjs ===');
const generator3d = spawnSync(process.execPath, ['scripts/check_generator3d.mjs'], { stdio: 'inherit' });
if (generator3d.status !== 0) {
  failed = true;
  console.log(`!! check_generator3d.mjs FAILED (exit ${generator3d.status})`);
}
// Deep vehicles 3D (loop2-vehicles): per-vehicle body / engine /
// battery / tires (0-100), worn-spawn distribution, battery drain +
// recharge, weak-engine stall, tire wear, run-over body damage,
// scrap repair, battery swap, hotwire (60% have keys), trunk
// (car 30kg / bike 15kg) saved in the `vehicles` field.
// Fail-on-old: FAILS on master e111c0e (no condition fields, no
// hotwire, no trunk, no `vehicles` save field).
console.log('\n=== check_vehicles3d.mjs ===');
const vehicles3d = spawnSync(process.execPath, ['scripts/check_vehicles3d.mjs'], { stdio: 'inherit' });
if (vehicles3d.status !== 0) {
  failed = true;
  console.log(`!! check_vehicles3d.mjs FAILED (exit ${vehicles3d.status})`);
}
// Bicycle 3D (loop4-bicycle): xe đạp Phượng Hoàng — im lặng (ồn 0),
// không xăng, tốc độ tối đa 15 (≈18 km/h, gấp đôi đi bộ, chậm hơn
// xe máy 24), đạp tốn 6 thể lực/giây, hết thể lực chỉ đạp được như
// đi bộ (7,8), khung + lốp, giỏ xe 5kg, cán zombie trừ 3 khung.
// Fail-on-old: FAILS on master d886b9b (no 'bicycle' kind, no
// BICYCLE3D, no bicycle branch in main3d.ts at all).
console.log('\n=== check_bicycle3d.mjs ===');
const bicycle3d = spawnSync(process.execPath, ['scripts/check_bicycle3d.mjs'], { stdio: 'inherit' });
if (bicycle3d.status !== 0) {
  failed = true;
  console.log(`!! check_bicycle3d.mjs FAILED (exit ${bicycle3d.status})`);
}
// AI zombie 3D (loop1-zombieai): nghe tiếng động, điều tra, đập cửa /
// cửa sổ, bầy di cư, ngửi máu ban đêm — đưa 3D về gần Zomboid vanilla.
// Fail-on-old: FAILS on master 9f6dd75 (no zombieAi3d, no brokenDoors).
console.log('\n=== check_zombie_ai3d.mjs ===');
const zombieAi3d = spawnSync(process.execPath, ['scripts/check_zombie_ai3d.mjs'], { stdio: 'inherit' });
if (zombieAi3d.status !== 0) {
  failed = true;
  console.log(`!! check_zombie_ai3d.mjs FAILED (exit ${zombieAi3d.status})`);
}
// Radio cầm tay + phát sóng Knox + trực thăng sâu (loop2-radio):
// radio + pin AA, bản tin mỗi 6 giờ game (dự báo thời tiết, cảnh
// báo trực thăng 1 ngày trước, tin bầy di cư, cảnh báo cắt điện
// ngày 12-13, tin đồn khu an toàn), pin 1 viên / 12 giờ nghe,
// trực thăng sâu 30s / ồn 130m / kéo zombie 40m về người chơi +
// nhóm lảng vảng 6 giờ sau khi bay đi. Fail-on-old: FAILS on
// master e111c0e (no radio3d.ts).
console.log('\n=== check_radio3d.mjs ===');
const radio3d = spawnSync(process.execPath, ['scripts/check_radio3d.mjs'], { stdio: 'inherit' });
if (radio3d.status !== 0) {
  failed = true;
  console.log(`!! check_radio3d.mjs FAILED (exit ${radio3d.status})`);
}
// Radio dự báo thời tiết 24 giờ tới (bản tin 'forecast' slot
// 06:00/18:00): nhiệt độ cảm giác theo tháng Hà Nội, mưa có thể
// sai 15% kiểu Zomboid, bão/công thành báo chắc chắn, +10 XP Sinh
// tồn khi nghe lần đầu trong ngày, lưu forecastHeardDay qua save
// radio. Fail-on-old: FAILS on master 8fdb5ee (no forecast).
console.log('\n=== check_radioforecast3d.mjs ===');
const radioforecast3d = spawnSync(process.execPath, ['scripts/check_radioforecast3d.mjs'], { stdio: 'inherit' });
if (radioforecast3d.status !== 0) {
  failed = true;
  console.log(`!! check_radioforecast3d.mjs FAILED (exit ${radioforecast3d.status})`);
}
// Thả hàng tiếp tế bằng trực thăng (loop5-supplydrop): trực thăng
// ~50% thả 1 thùng tiếp tế (điểm trống, radio cảnh báo trước 1 ngày,
// dấu vàng map [M] + cột khói, mở [E] loot 1 lần, ồn kéo zombie tới
// điểm thả, lưu per-zone, đã mở không hồi). Fail-on-old: FAILS on
// master b9c6aed (no supplydrop3d.ts).
console.log('\n=== check_supplydrop3d.mjs ===');
const supplydrop3d = spawnSync(process.execPath, ['scripts/check_supplydrop3d.mjs'], { stdio: 'inherit' });
if (supplydrop3d.status !== 0) {
  failed = true;
  console.log(`!! check_supplydrop3d.mjs FAILED (exit ${supplydrop3d.status})`);
}
// Đêm công thành + Siêu bão Bắc Bộ (loop7-siege): công thành ~1 đêm /
// 10 ngày từ ngày 3 (22:00–05:00, 15 + 2×stage xói mòn, trần 40,
// spawn ngoài trời vòng 60–110m, không trùng đêm trực thăng thả
// hàng, tan sau 05:00), bão 8%/ngày trong mùa ngày 30–120 (mưa cả
// ngày, zombie nghe giảm một nửa, sét làm zombie hoảng loạn, thùng
// mưa hứng gấp đôi), đài cảnh báo trước 1 ngày (ưu tiên: thả hàng >
// trực thăng > công thành > bão > cắt điện > nhiệm vụ > xoay
// thường), save/load giữa sự kiện, chơi mới reset. Fail-on-old:
// FAILS on master 2fedc46 (no siege3d.ts).
console.log('\n=== check_siege3d.mjs ===');
const siege3d = spawnSync(process.execPath, ['scripts/check_siege3d.mjs'], { stdio: 'inherit' });
if (siege3d.status !== 0) {
  failed = true;
  console.log(`!! check_siege3d.mjs FAILED (exit ${siege3d.status})`);
}
// Hourly registry (refactor S7): runHourlyTick -> dispatcher, 8 block
// giờ đăng ký theo đúng thứ tự cũ (sky -> lightning -> siege ->
// helicopter -> escape -> dog -> radio -> zombiepop). Fail-on-old:
// FAILS on master d547236 (no clock3d.ts).
console.log('\n=== check_clock3d.mjs ===');
const clock3d = spawnSync(process.execPath, ['scripts/check_clock3d.mjs'], { stdio: 'inherit' });
if (clock3d.status !== 0) {
  failed = true;
  console.log(`!! check_clock3d.mjs FAILED (exit ${clock3d.status})`);
}
// Save registry (S8 refactor): mỗi feature đăng ký fragment save của
// nó; saveGame chỉ assemble, loadZone chỉ restore qua registry.
// Fail-on-old: FAILS on master ad01e26 (no save3d.ts).
console.log('\n=== check_save3d.mjs ===');
const save3d = spawnSync(process.execPath, ['scripts/check_save3d.mjs'], { stdio: 'inherit' });
if (save3d.status !== 0) {
  failed = true;
  console.log(`!! check_save3d.mjs FAILED (exit ${save3d.status})`);
}
// Thú hoang sống 3D (loop6-animals): thỏ + hươu (+ hươu con theo
// đàn) trên cỏ/công viên, gặm cỏ, bỏ chạy, ngủ đêm 22:00–05:00,
// xẻ thịt [E] cho thịt + da/gân/xương, bẫy dính theo thú sống
// thật, lưu per-zone. Fail-on-old: FAILS on master fc7100f (no
// animals3d.ts).
console.log('\n=== check_animals3d.mjs ===');
const animals3d = spawnSync(process.execPath, ['scripts/check_animals3d.mjs'], { stdio: 'inherit' });
if (animals3d.status !== 0) {
  failed = true;
  console.log(`!! check_animals3d.mjs FAILED (exit ${animals3d.status})`);
}
// Nhiệm vụ cứu trợ qua đài phát sóng (loop6-radioquest): người sống
// sót khác nhờ đồ qua đài Knox (lịch hash theo ngày, ~50% số ngày,
// tối đa 1 nhiệm vụ mở), tin 'quest' phát ở slot 6 giờ (sau cảnh
// báo trực thăng/thả hàng/cắt điện), giao đủ thì trừ đúng số +
// thưởng đúng bậc (không serum), giao thiếu bị từ chối, quá hạn thì
// hết (đài báo "đã quá hạn"), hoàn thành 3 nhiệm vụ thì nhiệm vụ sau
// thưởng +1 bậc, save/load giữ nhiệm vụ + số lần hoàn thành.
// Fail-on-old: FAILS on master fc7100f (no radioquest3d.ts).
console.log('\n=== check_radioquest3d.mjs ===');
const radioquest3d = spawnSync(process.execPath, ['scripts/check_radioquest3d.mjs'], { stdio: 'inherit' });
if (radioquest3d.status !== 0) {
  failed = true;
  console.log(`!! check_radioquest3d.mjs FAILED (exit ${radioquest3d.status})`);
}
// Chiến dịch thoát khỏi Hà Nội (loop9-escape): "Chuyến bay cuối
// cùng" — đài báo ngày 5, nghe radio để liên lạc, gom 4 xăng + 6 đồ
// hộp + 3 băng gạc + 2 kháng sinh, bàn giao ở Sân ga Hà Nội, lên
// trực thăng 14:00–15:00 ngày bay (8, 11, 14...), bầy cuối tràn tới
// lúc 14:00, lỡ chuyến chờ chuyến sau, thắng = màn hình chiến thắng
// + thống kê. Fail-on-old: FAILS on master a945238 (no escape3d.ts).
console.log('\n=== check_escape3d.mjs ===');
const escape3d = spawnSync(process.execPath, ['scripts/check_escape3d.mjs'], { stdio: 'inherit' });
if (escape3d.status !== 0) {
  failed = true;
  console.log(`!! check_escape3d.mjs FAILED (exit ${escape3d.status})`);
}
// Chó đồng hành 3D (loop10-dog): chó hoang 2/quận thuần bằng Thịt
// tươi [E] (30% lần đầu, +20%/lần, tối đa 4 lần), đi theo người chơi
// qua đổi quận, sủa báo zombie trong 18m (kéo zombie trong 30m tới),
// mang hộ 4 kg, HP 40, đói −8/giờ, đói 0 bỏ đi. Fail-on-old:
// FAILS on master 9a62ec7 (no dog3d.ts).
console.log('\n=== check_dog3d.mjs ===');
const dog3d = spawnSync(process.execPath, ['scripts/check_dog3d.mjs'], { stdio: 'inherit' });
if (dog3d.status !== 0) {
  failed = true;
  console.log(`!! check_dog3d.mjs FAILED (exit ${dog3d.status})`);
}
// Mèo hoang thuần hóa 3D (đợt 3): mèo hoang 2/quận thuần bằng Cá
// tươi (ưa thích) / Thịt tươi [E] (30% lần đầu, +20%/lần, tối đa
// 4 lần), lượn quanh người chơi ở ~3,2m, kêu meo meo báo zombie
// trong 15m (KHÔNG kéo zombie tới, khác chó sủa), bắt chuột mang
// về 1 Thịt tươi mỗi 1–3 giờ (60%), HP 20, đói −6/giờ, đói 0 bỏ
// đi, leo được tầng trên. Fail-on-old: FAILS on master 13ecfb8
// (no cat3d.ts).
console.log('\n=== check_cat3d.mjs ===');
const cat3d = spawnSync(process.execPath, ['scripts/check_cat3d.mjs'], { stdio: 'inherit' });
if (cat3d.status !== 0) {
  failed = true;
  console.log(`!! check_cat3d.mjs FAILED (exit ${cat3d.status})`);
}
// Nuôi gà lấy trứng 3D (đợt 5): gà hoang 3/quận thuần bằng Gạo [E]
// (40% lần đầu, +20%/lần, tối đa 4 lần), gà mái đã thuần cần chuồng
// mới đẻ trứng (90%/ngày, 1 trứng/ngày vào chuồng), chuồng chế [C]
// 6 Ván + 6 Đinh (Mộc 2, tối đa 6 gà/chuồng), gà ăn Gạo + uống
// nước từ máng, chuồng bẩn thì gà bệnh, đói/khát 24h thì gà chết,
// trống + mái sinh sản 15%/ngày, gà cục tác khi zombie trong 20m
// (KÉO zombie trong 10m — nhỏ hơn chó sủa 30m). Fail-on-old: FAILS
// on master 898a475 (no chicken3d.ts).
console.log('\n=== check_chicken3d.mjs ===');
const chicken3d = spawnSync(process.execPath, ['scripts/check_chicken3d.mjs'], { stdio: 'inherit' });
if (chicken3d.status !== 0) {
  failed = true;
  console.log(`!! check_chicken3d.mjs FAILED (exit ${chicken3d.status})`);
}
// Thuốc thảo dược 3D (đợt 6): 4 công thức [C] từ cây hái (giảm đau /
// băng Y tế 1, trà hạ sốt Y tế 2, thuốc độc Y tế 1), hiệu ứng bằng
// một nửa thuốc tây, trà chữa khỏi cảm lạnh (không chữa viêm phổi),
// thuốc độc uống vào +40 ngộ độc, save `remediesCrafted` qua S8.
// Fail-on-old: FAILS on master f91fbed (no herbal3d.ts).
console.log('\n=== check_herbal3d.mjs ===');
const herbal3d = spawnSync(process.execPath, ['scripts/check_herbal3d.mjs'], { stdio: 'inherit' });
if (herbal3d.status !== 0) {
  failed = true;
  console.log(`!! check_herbal3d.mjs FAILED (exit ${herbal3d.status})`);
}
// Đánh dấu bản đồ [M] (đợt 6): waypoint/marker do người chơi đặt
// (tối đa 8, 4 loại Nhà/Loot/Nguy hiểm/Gặp mặt), chấm hiện trên map +
// tên khi zoom gần, la bàn mini ở HUD chỉ hướng + khoảng cách tới
// marker đích (bấm để đổi đích), xóa/đổi tên được, lưu qua save
// (field optional mới, không bump save v5). Fail-on-old: FAILS on
// master f91fbed (no mapmark3d.ts).
console.log('\n=== check_mapmark3d.mjs ===');
const mapmark3d = spawnSync(process.execPath, ['scripts/check_mapmark3d.mjs'], { stdio: 'inherit' });
if (mapmark3d.status !== 0) {
  failed = true;
  console.log(`!! check_mapmark3d.mjs FAILED (exit ${mapmark3d.status})`);
}
// UI đợt 2 — map [M] lấy tâm người chơi (chuẩn Zomboid): mở map là
// người chơi ở giữa khung (không còn tâm hồ quận), pan/zoom tay vẫn
// như cũ, mở lại về người chơi, đổi quận mở map vẫn lấy tâm người
// chơi ở quận mới. Fail-on-old: FAILS on master c200b81 (tâm lakeCenter).
console.log('\n=== check_mapcenter3d.mjs ===');
const mapcenter3d = spawnSync(process.execPath, ['scripts/check_mapcenter3d.mjs'], { stdio: 'inherit' });
if (mapcenter3d.status !== 0) {
  failed = true;
  console.log(`!! check_mapcenter3d.mjs FAILED (exit ${mapcenter3d.status})`);
}
// UI đợt 3 — map legend + nút zoom kiểu Zomboid: panel chú thích đủ
// 14 loại dấu trên map [M] (thu gọn được), nút +/− zoom cùng giới
// hạn 20–540 với wheel/pinch. Fail-on-old: FAILS on master f7c9e2b
// (no map-legend).
console.log('\n=== check_maplegend3d.mjs ===');
const maplegend3d = spawnSync(process.execPath, ['scripts/check_maplegend3d.mjs'], { stdio: 'inherit' });
if (maplegend3d.status !== 0) {
  failed = true;
  console.log(`!! check_maplegend3d.mjs FAILED (exit ${maplegend3d.status})`);
}
// Ngủ trong xe 3D (đợt 6): ghế xe hồi ~70% giường (mệt −70 / +25
// Máu sau 8h), lạnh hơn trong nhà (trừ khi có chăn = 1 Vải trong
// túi), zombie sát xe (8m) đập cửa tỉnh giấc (25%/giờ/con, thân
// < 30% thì nhân đôi), gate: chỉ ô tô, xe đỗ hẳn + có chìa/kích
// điện, không đói/khát nặng (≤ 10), mưa to + thân < 30% thì xe dột.
// Nút "Ngủ trong xe" trong menu xe (chỉ ô tô). Save: carNights
// trong field `sleep` có sẵn. Fail-on-old: FAILS on master f91fbed
// (no carsleep3d.ts).
console.log('\n=== check_carsleep3d.mjs ===');
const carsleep3d = spawnSync(process.execPath, ['scripts/check_carsleep3d.mjs'], { stdio: 'inherit' });
if (carsleep3d.status !== 0) {
  failed = true;
  console.log(`!! check_carsleep3d.mjs FAILED (exit ${carsleep3d.status})`);
}
// Bẫy phòng thủ (đợt 6-traps2): hố gai [C] (4 ván + 4 đinh, Chế
// tạo 1) + hàng rào điện [C] (6 dây + 4 phế + 1 ắc-quy, Mộc 2
// + Cơ khí 1, chỉ giật khi có điện lưới/máy phát 22m); zombie
// dính hố mất 15 máu + 25% kẹt 1 giờ, hố mòn 20%/lần (5 lần vỡ);
// rào giật mất 25 máu + choáng 3 giây, tốn 1 xăng máy phát/lần;
// zombie né hố đã thấy 50% lần 2; bẫy chỉ hại zombie.
// Fail-on-old: FAILS on master f91fbed (no traps23d.ts).
console.log('\n=== check_traps23d.mjs ===');
const traps23d = spawnSync(process.execPath, ['scripts/check_traps23d.mjs'], { stdio: 'inherit' });
if (traps23d.status !== 0) {
  failed = true;
  console.log(`!! check_traps23d.mjs FAILED (exit ${traps23d.status})`);
}
// Health panel kiểu Zomboid (UI đợt 1): sơ đồ cơ thể 6 bộ phận (đầu/
// thân/tay/chân) tô màu theo mức thương, 7 thanh trạng thái có số +
// màu theo mức, dòng Knox khi nhiễm, vết thương map đúng bộ phận
// (part lạ -> Thân + ghi rõ), nút chữa dùng đúng logic medical3d cũ.
// Fail-on-old: FAILS on master 8758f67 (no healthpanel3d.ts).
console.log('\n=== check_healthpanel3d.mjs ===');
const healthpanel3d = spawnSync(process.execPath, ['scripts/check_healthpanel3d.mjs'], { stdio: 'inherit' });
if (healthpanel3d.status !== 0) {
  failed = true;
  console.log(`!! check_healthpanel3d.mjs FAILED (exit ${healthpanel3d.status})`);
}
// UI đợt 1 — HUD layout kiểu Zomboid: đồng hồ lên top-right, top-left
// chỉ giữ vị trí, theme tối (panel đen mờ, viền xám, accent vàng nhạt
// muted), nút bot nhỏ gọn, mobile có media query + safe-area. Chỉ đổi
// HTML structure/CSS trong index.html + 3d.html, không đổi logic JS.
// Fail-on-old: FAILS on master 8758f67 (đồng hồ còn ở top-left).
console.log('\n=== check_hudlayout3d.mjs ===');
const hudlayout3d = spawnSync(process.execPath, ['scripts/check_hudlayout3d.mjs'], { stdio: 'inherit' });
if (hudlayout3d.status !== 0) {
  failed = true;
  console.log(`!! check_hudlayout3d.mjs FAILED (exit ${hudlayout3d.status})`);
}
// UI đợt 2 — đồng hồ HUD chuẩn Zomboid: thứ trong tuần + ngày/tháng
// dương lịch + số ngày sinh tồn ("Thứ Năm, 1/1 · Ngày 1 | 09:00"),
// tuần Tết thêm "· 🧧 Tết". Chỉ đổi hiển thị, logic ngày/giờ không đổi.
// Fail-on-old: FAILS on master c200b81 (no weekdayVi).
console.log('\n=== check_hudclock3d.mjs ===');
const hudclock3d = spawnSync(process.execPath, ['scripts/check_hudclock3d.mjs'], { stdio: 'inherit' });
if (hudclock3d.status !== 0) {
  failed = true;
  console.log(`!! check_hudclock3d.mjs FAILED (exit ${hudclock3d.status})`);
}
// UI đợt 2 — mobile HUD polish kiểu Zomboid: panel "Chiến dịch thoát"
// ẩn khi viewport ≤900px (gate JS trong syncHud), joystick nghỉ nâng
// khỏi hàng nút bottom mobile (140px), nút "Cần huyết thanh" trong
// panel [H] giữ 1 dòng (nowrap). Chỉ sửa hiển thị, không đổi logic game.
// Fail-on-old: FAILS on master c200b81 (escape-panel luôn display:block).
console.log('\n=== check_hudmobile3d.mjs ===');
const hudmobile3d = spawnSync(process.execPath, ['scripts/check_hudmobile3d.mjs'], { stdio: 'inherit' });
if (hudmobile3d.status !== 0) {
  failed = true;
  console.log(`!! check_hudmobile3d.mjs FAILED (exit ${hudmobile3d.status})`);
}
// Inventory 2-pane kiểu Zomboid (UI đợt 1): modal [I] thành 2 pane
// (túi người chơi + container đang mở), tìm kiếm + tab lọc loại +
// weight bar, chuyển đồ bằng nút Lấy/Cất hoặc double-click; lấy/cất
// dùng đúng hàm loot hiện có, modal loot [E] giữ nguyên.
// Fail-on-old: FAILS on master 8758f67 (no inv2 panes).
console.log('\n=== check_inventory2pane3d.mjs ===');
const inventory2pane3d = spawnSync(process.execPath, ['scripts/check_inventory2pane3d.mjs'], { stdio: 'inherit' });
if (inventory2pane3d.status !== 0) {
  failed = true;
  console.log(`!! check_inventory2pane3d.mjs FAILED (exit ${inventory2pane3d.status})`);
}
// UI đợt 2 — dọn container khi lục hết bằng pane [I]: dọn dẹp khi
// rỗng (đánh dấu tủ đã lục / dọn xác / mở thùng) tách thành hàm chung
// cleanupEmptiedContainer, gọi từ cả 2 đường lấy (takeLootItemFrom /
// takeAllLootFrom) và từ renderLootModal; chỉ dọn khi thật sự rỗng,
// cất đồ vào không trigger dọn (guard xác đã dọn / thùng đã mở).
// Fail-on-old: FAILS on master c200b81 (no cleanupEmptiedContainer).
console.log('\n=== check_inv2cleanup3d.mjs ===');
const inv2cleanup3d = spawnSync(process.execPath, ['scripts/check_inv2cleanup3d.mjs'], { stdio: 'inherit' });
if (inv2cleanup3d.status !== 0) {
  failed = true;
  console.log(`!! check_inv2cleanup3d.mjs FAILED (exit ${inv2cleanup3d.status})`);
}
// UI đợt 3 — tooltip món đồ kiểu Zomboid: hover hàng trong modal [I]
// 2-pane, modal loot [E], modal xe, modal trader/barter thì hiện
// #item-tip đủ thông tin (vũ khí dmg/tầm/đạn, quần áo độ bền, sách
// tiến độ, món hỏng ngày hỏng, radio giờ pin); theo chuột hoặc neo
// vào hàng khi tap mobile, kẹp trong viewport.
// Fail-on-old: FAILS on master f7c9e2b (no itemtip3d.ts).
console.log('\n=== check_itemtip3d.mjs ===');
const itemtip3d = spawnSync(process.execPath, ['scripts/check_itemtip3d.mjs'], { stdio: 'inherit' });
if (itemtip3d.status !== 0) {
  failed = true;
  console.log(`!! check_itemtip3d.mjs FAILED (exit ${itemtip3d.status})`);
}
// UI đợt 4 — nhật ký nhiệm vụ [J] kiểu Zomboid: 1 modal gom nhiệm
// vụ radio + điểm hẹn người sống sót + nhiệm vụ chợ Bà Hai + chiến
// dịch thoát, đúng deadline + tiến độ, quá hạn tô đỏ, mở bằng [J]
// và nút HUD bottom (nút thứ 10 — lưới mobile thành 3×4 hàng nên
// vùng cảm ứng nâng đáy 140px -> 180px).
// Fail-on-old: FAILS on master c2ca3b0 (no questlog3d.ts).
console.log('\n=== check_questlog3d.mjs ===');
const questlog3d = spawnSync(process.execPath, ['scripts/check_questlog3d.mjs'], { stdio: 'inherit' });
if (questlog3d.status !== 0) {
  failed = true;
  console.log(`!! check_questlog3d.mjs FAILED (exit ${questlog3d.status})`);
}
// Toast giới hạn số lượng + nhật ký thông báo kiểu Zomboid (UI đợt 8):
// cap 5 toast (cũ nhất mờ dần rồi xóa), toast nghiêm trọng 7s + viền
// đỏ, nhật ký ~30 mục kèm ngày/giờ game trong tab Thông báo của [J].
// Fail-on-old: FAILS on master 2a38dba (no toastlog3d.ts).
console.log('\n=== check_toastlog3d.mjs ===');
const toastlog3d = spawnSync(process.execPath, ['scripts/check_toastlog3d.mjs'], { stdio: 'inherit' });
if (toastlog3d.status !== 0) {
  failed = true;
  console.log(`!! check_toastlog3d.mjs FAILED (exit ${toastlog3d.status})`);
}
// Menu Cài đặt kiểu Zomboid (UI đợt 4): nút "Cài đặt" trong modal
// pause mở #modal-settings — âm thanh (bật/tắt + âm lượng qua master
// gain sfx3d), độ nhạy xoay camera, tốc độ zoom con lăn, hiện/ẩn FPS
// + tên đường, bảng phím tắt thật; đổi là áp dụng ngay + lưu
// localStorage; Khôi phục mặc định; Esc trong cài đặt quay lại pause.
// Fail-on-old: FAILS on master c2ca3b0 (no settings3d.ts).
console.log('\n=== check_settings3d.mjs ===');
const settings3d = spawnSync(process.execPath, ['scripts/check_settings3d.mjs'], { stdio: 'inherit' });
if (settings3d.status !== 0) {
  failed = true;
  console.log(`!! check_settings3d.mjs FAILED (exit ${settings3d.status})`);
}
// UI đợt 4 — tìm kiếm + lọc trong modal Chế tạo [C] / Nấu ăn [K]:
// ô tìm kiếm lọc theo tên công thức/món + nguyên liệu + món thành
// phẩm (không phân biệt hoa thường / có dấu hay không), tab nhóm lọc
// theo loại, không có kết quả thì hiện dòng báo. Dùng lại class
// .inv2-search/.inv2-tabs của túi đồ [I]; logic thuần craftsearch3d.
// Fail-on-old: FAILS on master c2ca3b0 (no craftsearch3d.ts).
console.log('\n=== check_craftsearch3d.mjs ===');
const craftsearch3d = spawnSync(process.execPath, ['scripts/check_craftsearch3d.mjs'], { stdio: 'inherit' });
if (craftsearch3d.status !== 0) {
  failed = true;
  console.log(`!! check_craftsearch3d.mjs FAILED (exit ${craftsearch3d.status})`);
}
// UI đợt 8 — modal Chế tạo [C]: XP preview đúng kỹ năng từng công thức
// + toggle "chỉ hiện chế được" + favorite (☆/★) công thức lên đầu,
// kiểu Zomboid; favorite lưu save fragment `craftfilter` (key
// `favRecipes`, optional, không bump v5). Logic thuần craftfilter3d.
// Fail-on-old: FAILS on master 2a38dba (no craftfilter3d.ts).
console.log('\n=== check_craftfilter3d.mjs ===');
const craftfilter3d = spawnSync(process.execPath, ['scripts/check_craftfilter3d.mjs'], { stdio: 'inherit' });
if (craftfilter3d.status !== 0) {
  failed = true;
  console.log(`!! check_craftfilter3d.mjs FAILED (exit ${craftfilter3d.status})`);
}
// UI đợt 5 — panel nhân vật + màn chết thống kê + Cài đặt từ menu
// chính kiểu Zomboid: modal [K] thêm section nghề/trait + XP số +
// mô tả từng kỹ năng; modal-gameover thêm bảng thống kê cùng mẫu màn
// thắng; nút Cài đặt ở menu chính mở #modal-settings, Quay lại /
// Esc / Đóng về đúng menu (modal z-index 45 < menu 50 nên phải ẩn
// menu lúc mở, hiện lại lúc quay về).
// Fail-on-old: FAILS on master ded2534 (no #skills-char / #go-stats / #menu-settings).
console.log('\n=== check_panels3d.mjs ===');
const panels3d = spawnSync(process.execPath, ['scripts/check_panels3d.mjs'], { stdio: 'inherit' });
if (panels3d.status !== 0) {
  failed = true;
  console.log(`!! check_panels3d.mjs FAILED (exit ${panels3d.status})`);
}
// UI đợt 5 — hotbar [1–5] kiểu Zomboid: 5 ô nhanh vũ khí/đồ ăn/thuốc,
// gán qua menu chuột phải trong túi [I], phím 1–5 / bấm ô dùng ngay,
// món hết thì ô tự trống, slot lưu save qua fragment 'hotbar'.
// Fail-on-old: FAILS on master ded2534 (no hotbar3d.ts).
console.log('\n=== check_hotbar3d.mjs ===');
const hotbar3d = spawnSync(process.execPath, ['scripts/check_hotbar3d.mjs'], { stdio: 'inherit' });
if (hotbar3d.status !== 0) {
  failed = true;
  console.log(`!! check_hotbar3d.mjs FAILED (exit ${hotbar3d.status})`);
}
// UI đợt 5 — inventory polish kiểu Zomboid: sort 2 pane [I] (Tên /
// Nặng nhất / Loại, mặc định Thứ tự nhặt), lấy/cất theo số lượng
// qua menu chuột phải (Lấy 1 / một nửa, Cất một nửa / tất cả),
// favorite (star) chặn Vứt nhầm + "Lấy tất cả" bỏ qua (lưu save),
// modal loot [E] thống nhất với pane [I] (tìm kiếm + tab + cân).
// Fail-on-old: FAILS on master ded2534 (no invpolish3d.ts).
console.log('\n=== check_invpolish3d.mjs ===');
const invpolish3d = spawnSync(process.execPath, ['scripts/check_invpolish3d.mjs'], { stdio: 'inherit' });
if (invpolish3d.status !== 0) {
  failed = true;
  console.log(`!! check_invpolish3d.mjs FAILED (exit ${invpolish3d.status})`);
}
// UI đợt 5 — tốc độ thời gian kiểu Zomboid: chỉ Pause/Cài đặt mới
// dừng thế giới (mở túi/chế tạo/bản đồ thì đồng hồ + zombie vẫn
// chạy); nút ❚❚/1×/2×/3× cạnh đồng hồ + phím [T] xoay vòng.
// Fail-on-old: FAILS on master ded2534 (no timespeed3d.ts).
console.log('\n=== check_timespeed3d.mjs ===');
const timespeed3d = spawnSync(process.execPath, ['scripts/check_timespeed3d.mjs'], { stdio: 'inherit' });
if (timespeed3d.status !== 0) {
  failed = true;
  console.log(`!! check_timespeed3d.mjs FAILED (exit ${timespeed3d.status})`);
}
// UI đợt 6 — health panel bấm được theo bộ phận + khử trùng vết thương
// bằng bông cồn: bấm ô bộ phận lọc vết ở đó (bấm lại/Tất cả về đủ),
// nút Khử trùng chỉ hiện khi vết chưa khử + túi còn cồn, khử trùng
// bật cờ disinfected (lành nhanh ×1,5 nhờ medical3d đã có).
// Fail-on-old: FAILS on master f22c521 (no healthinteract3d.ts).
console.log('\n=== check_healthinteract3d.mjs ===');
const healthinteract3d = spawnSync(process.execPath, ['scripts/check_healthinteract3d.mjs'], { stdio: 'inherit' });
if (healthinteract3d.status !== 0) {
  failed = true;
  console.log(`!! check_healthinteract3d.mjs FAILED (exit ${healthinteract3d.status})`);
}
// UI đợt 6 — nhiều ô save + màn Load kiểu Zomboid: 3 slot (ô 1 =
// key save cũ), màn Load liệt kê tên/ngày/độ khó/giờ lưu thật,
// nút Tiếp tục theo ô gần nhất, xóa ô + chơi mới ghi đè hỏi xác
// nhận bằng modal theme game; chết/thắng xóa đúng ô đang chơi.
// Fail-on-old: FAILS on master f22c521 (no saveload3d.ts).
console.log('\n=== check_saveload3d.mjs ===');
const saveload3d = spawnSync(process.execPath, ['scripts/check_saveload3d.mjs'], { stdio: 'inherit' });
if (saveload3d.status !== 0) {
  failed = true;
  console.log(`!! check_saveload3d.mjs FAILED (exit ${saveload3d.status})`);}
// UI đợt 6 — nút CHẠY / LÉN / XÔ trên mobile kiểu Zomboid: mobile
// không có Shift/Ctrl/Space nên chạy/lén/xô không bấm được — thêm 3
// nút cảm ứng vào cụm #mobile-touch, nối vào đúng hàm thật của PC
// (sprint như Shift, toggleSneak, combat.attack(true)).
// Fail-on-old: FAILS on master f22c521 (no tbtn-run/tbtn-sneak/tbtn-shove).
console.log('\n=== check_mobilerun3d.mjs ===');
const mobilerun3d = spawnSync(process.execPath, ['scripts/check_mobilerun3d.mjs'], { stdio: 'inherit' });
if (mobilerun3d.status !== 0) {
  failed = true;
  console.log(`!! check_mobilerun3d.mjs FAILED (exit ${mobilerun3d.status})`);}
// UI đợt 6 — đồng hồ xe khi lái kiểu Zomboid: bảng cố định trong #hud-tr
// khi đang lái (tốc độ km/h số thật + thanh xăng + cảnh báo bộ phận),
// xuống xe thì ẩn. Trước đây tốc độ xe máy/ô tô không hiện ở đâu cả.
// Fail-on-old: FAILS on master f22c521 (no cardash3d.ts).
console.log('\n=== check_cardash3d.mjs ===');
const cardash3d = spawnSync(process.execPath, ['scripts/check_cardash3d.mjs'], { stdio: 'inherit' });
if (cardash3d.status !== 0) {
  failed = true;
  console.log(`!! check_cardash3d.mjs FAILED (exit ${cardash3d.status})`);
}
// UI đợt 7 — tooltip so sánh vũ khí/quần áo kiểu Zomboid: hover món
// vũ khí thì so với vũ khí đang cầm, quần áo thì so với món cùng
// slot đang mặc (2 cột, số tốt hơn tô xanh); tooltip súng + hàng
// vũ khí trong [I] hiện số đạn tương thích còn trong túi.
// Fail-on-old: FAILS on master 08632ac (no compare in itemtip3d.ts).
console.log('\n=== check_itemcompare3d.mjs ===');
const itemcompare3d = spawnSync(process.execPath, ['scripts/check_itemcompare3d.mjs'], { stdio: 'inherit' });
if (itemcompare3d.status !== 0) {
  failed = true;
  console.log(`!! check_itemcompare3d.mjs FAILED (exit ${itemcompare3d.status})`);
}
// UI đợt 7 — container có giới hạn cân kiểu Zomboid: tủ/thùng/xác có
// sức chứa theo loại (tủ lạnh 60 / tủ quần áo 50 / tủ bếp 40 / thùng
// tiếp tế 40 / kệ 30 / rương 30 / quầy 25 / bàn 20 / xác 20 kg, loại
// lạ fallback 30); cất quá chỉ cất vừa chỗ còn trống, hết chỗ chặn +
// toast báo; pane [I] + modal loot hiện dùng/tổng kg; đồ quá tải từ
// save cũ vẫn đọc được, chỉ chặn cất thêm.
// Fail-on-old: FAILS on master 08632ac (no containercap3d.ts).
console.log('\n=== check_containercap3d.mjs ===');
const containercap3d = spawnSync(process.execPath, ['scripts/check_containercap3d.mjs'], { stdio: 'inherit' });
if (containercap3d.status !== 0) {
  failed = true;
  console.log(`!! check_containercap3d.mjs FAILED (exit ${containercap3d.status})`);
}
// UI đợt 7 — đổi phím tắt kiểu Zomboid: 28 hành động gán được trong
// Cài đặt (mặc định = phím cũ), trùng phím thì hoán đổi 2 hành động,
// Esc/Enter/Tab cố định không gán được, keymap lưu cùng cài đặt.
// Fail-on-old: FAILS on master 08632ac (no keybind3d.ts).
console.log('\n=== check_keybind3d.mjs ===');
const keybind3d = spawnSync(process.execPath, ['scripts/check_keybind3d.mjs'], { stdio: 'inherit' });
if (keybind3d.status !== 0) {
  failed = true;
  console.log(`!! check_keybind3d.mjs FAILED (exit ${keybind3d.status})`);
}
// UI đợt 7 — HUD layout 2 kiểu Zomboid: prompt [E] dời lên trên #hud-bot
// (desktop 152px / mobile 240px / màn ngắn 166px) thay vì 96px che
// hotbar/nút; màn ngắn gọn #hud-tr (max-height + cuộn, ẩn tr-meta/env,
// moodle 1 hàng) + đáy cảm ứng 148px; mobile nút 48px để cụm không đè
// moodle; 3 moodle xe bỏ hẳn (trùng car-dash); số zombie chỉ hiện debug.
// Fail-on-old: FAILS on master 08632ac (no hudlayout2, prompt còn 96px).
console.log('\n=== check_hudlayout23d.mjs ===');
const hudlayout23d = spawnSync(process.execPath, ['scripts/check_hudlayout23d.mjs'], { stdio: 'inherit' });
if (hudlayout23d.status !== 0) {
  failed = true;
  console.log(`!! check_hudlayout23d.mjs FAILED (exit ${hudlayout23d.status})`);
}
// UI đợt 8 — màn chết/thắng: nút "Chơi lại ngay" + thời gian chơi thực
// (wall-clock, cộng dồn khi chơi, dừng khi Pause); lưu save field
// optional `playtimeSec` (không bump v5); màn Load hiện thêm thời gian
// chơi mỗi ô, save cũ thiếu field hiện "—".
// Fail-on-old: FAILS on master 2a38dba (no playtime3d.ts).
console.log('\n=== check_replay3d.mjs ===');
const replay3d = spawnSync(process.execPath, ['scripts/check_replay3d.mjs'], { stdio: 'inherit' });
if (replay3d.status !== 0) {
  failed = true;
  console.log(`!! check_replay3d.mjs FAILED (exit ${replay3d.status})`);
}// Moodles kiểu Zomboid (UI đợt 1): ô vuông icon-only 32px, màu theo
// mức độ (xanh lá tốt / xanh dương thông tin / vàng cảnh báo / đỏ
// nguy hiểm), ô nặng xếp trước, tooltip title (hover) + #moodle-tip
// (tap mobile). Chỉ đổi hiển thị, trigger giữ nguyên.
// Fail-on-old: FAILS on master 8758f67 (no moodles3d.ts).
console.log('\n=== check_moodles3d.mjs ===');
const moodles3d = spawnSync(process.execPath, ['scripts/check_moodles3d.mjs'], { stdio: 'inherit' });
if (moodles3d.status !== 0) {
  failed = true;
  console.log(`!! check_moodles3d.mjs FAILED (exit ${moodles3d.status})`);
}
// Cảnh báo HP thấp kéo dài kiểu Zomboid (UI đợt 8): HP < 25 thì moodle
// 'low-hp' (bad, critical: nhấp nháy) + thanh Máu đỏ đậm nhấp nháy +
// vignette đỏ duy trì mờ theo độ thấp; HP hồi >= 25 thì tắt hết.
// Flash 0,35s khi trúng đòn giữ nguyên (vignette lấy max 2 mức).
// Chỉ đổi hiển thị, không đổi sát thương/hồi máu/save.
// Fail-on-old: FAILS on master 2a38dba (no lowhp3d.ts).
console.log('\n=== check_lowhp3d.mjs ===');
const lowhp3d = spawnSync(process.execPath, ['scripts/check_lowhp3d.mjs'], { stdio: 'inherit' });
if (lowhp3d.status !== 0) {
  failed = true;
  console.log(`!! check_lowhp3d.mjs FAILED (exit ${lowhp3d.status})`);
}
// Ngoại hình nhân vật chính kiểu Zomboid (charlook): chọn màu
// da/tóc/áo/quần ở màn tạo nhân vật (nút swatch, mặc định giữ đúng
// màu rig cũ), lưu save fragment 'appearance' (optional, không bump
// v5); vũ khí cận chiến đeo sau lưng khi không cầm (ưu tiên katana).
// Quần áo mặc ngoài giữ nguyên refreshPlayerClothing().
// Fail-on-old: FAILS on master f78d4d0 (no charlook3d.ts).
console.log('\n=== check_charlook3d.mjs ===');
const charlook3d = spawnSync(process.execPath, ['scripts/check_charlook3d.mjs'], { stdio: 'inherit' });
if (charlook3d.status !== 0) {
  failed = true;
  console.log(`!! check_charlook3d.mjs FAILED (exit ${charlook3d.status})`);
}
// Chip thú đồng hành trên HUD kiểu Zomboid (UI đợt 9 — petchips):
// mỗi thú đã thuần 1 chip nhỏ (icon + tên + số Đói/Khát thấp nhất),
// vàng khi đói < 30, đỏ nhấp nháy khi đói < 15 / bệnh / thương nặng;
// chó/mèo mỗi con 1 chip, gà gộp theo chuồng (1 chip/chuồng), gà lẻ
// 1 chip/con; bấm chip mở đúng modal thú. Chỉ đổi hiển thị, không
// đổi logic đói/bỏ đi/chết của thú, không thêm field save.
// Fail-on-old: FAILS on master 0db536d (no petchips3d.ts).
console.log('\n=== check_petchips3d.mjs ===');
const petchips3d = spawnSync(process.execPath, ['scripts/check_petchips3d.mjs'], { stdio: 'inherit' });
if (petchips3d.status !== 0) {
  failed = true;
  console.log(`!! check_petchips3d.mjs FAILED (exit ${petchips3d.status})`);
}
// Moodle Quá tải + phạt tốc độ khi mang nặng (UI đợt 9): túi >= 80%
// trần hiệu dụng thì moodle 'Nặng' (vàng) + chậm 10%, >= 100% thì
// 'Quá tải' (đỏ) + chậm 25% + không nhặt thêm được (addItem chặn như
// cũ); cân HUD + thanh cân túi đổi màu theo ngưỡng, modal túi có nhãn
// quá tải nhất quán với nhãn tủ. Không đổi trần, không đổi save.
// Fail-on-old: FAILS on master 0db536d (no overload3d.ts).
console.log('\n=== check_overload3d.mjs ===');
const overload3d = spawnSync(process.execPath, ['scripts/check_overload3d.mjs'], { stdio: 'inherit' });
if (overload3d.status !== 0) {
  failed = true;
  console.log(`!! check_overload3d.mjs FAILED (exit ${overload3d.status})`);
}
// Nhạc nền + ambient procedural bằng Web Audio (UI đợt 9 — ambience):
// pad hợp âm chậm Am–F–Dm–E, noise mưa/gió loop + zombie rên xa theo
// khoảng cách; 2 gain riêng (music/ambient) dưới master gain chung;
// 2 mục bật/tắt trong Cài đặt (mặc định bật, lưu localStorage).
// Fail-on-old: FAILS on master 0db536d (no ambience3d.ts).
console.log('\n=== check_ambience3d.mjs ===');
const ambience3d = spawnSync(process.execPath, ['scripts/check_ambience3d.mjs'], { stdio: 'inherit' });
if (ambience3d.status !== 0) {
  failed = true;
  console.log(`!! check_ambience3d.mjs FAILED (exit ${ambience3d.status})`);
}
// Chó thuần tha đồ (loop13-dogfetch): Shift+[E] sai chó đi lượm xác
// chưa lục / thùng chưa mở trong 30m, lấy 1 món nhẹ vừa túi 4 kg,
// mang về cho người chơi (vào túi nếu vừa, không thì ở lại túi
// chó); đang lượm vẫn sủa/đói/chết được, save/load hủy lượm dở.
// Fail-on-old: FAILS on master 8fdb5ee (no fetch in dog3d.ts).
console.log('\n=== check_dogfetch3d.mjs ===');
const dogfetch3d = spawnSync(process.execPath, ['scripts/check_dogfetch3d.mjs'], { stdio: 'inherit' });
if (dogfetch3d.status !== 0) {
  failed = true;
  console.log(`!! check_dogfetch3d.mjs FAILED (exit ${dogfetch3d.status})`);
}
// Dấu map cho NPC đã chiêu mộ + thương nhân (loop11-npcmarkers):
// NPC chiêu mộ = chấm xanh lá #2ecc71 hình thoi, thương nhân = chấm
// cam #ff8c1a hình vuông trên map [M] (phân biệt với chấm đỏ zombie
// + chấm vàng thùng cả màu lẫn hình), chỉ hiện ở quận hiện tại (NPC
// spawn theo quận, traderAnchor null khi thương nhân ở quận khác),
// tính lại mỗi frame khi map mở, không cache kết quả null, chỉ là
// dấu hiển thị (không teleport, không đổi lịch spot / trade / NPC
// logic). Fail-on-old: FAILS on master ec6cb87 (no npc-dots /
// trader-dots).
console.log('\n=== check_npcmarkers3d.mjs ===');
const npcmarkers3d = spawnSync(process.execPath, ['scripts/check_npcmarkers3d.mjs'], { stdio: 'inherit' });
if (npcmarkers3d.status !== 0) {
  failed = true;
  console.log(`!! check_npcmarkers3d.mjs FAILED (exit ${npcmarkers3d.status})`);
}
// Deep medical 3D (loop1-medical): Knox infection + wounds (scratch /
// laceration / bite), dirty bandages, antibiotics slowing Knox, serum
// curing Knox at the cost of 1 serum count. Fail-on-old: FAILS on
// master 9f6dd75 (no medical3d.ts, single boolean bleeding flag).
console.log('\n=== check_medical3d.mjs ===');
const medical3d = spawnSync(process.execPath, ['scripts/check_medical3d.mjs'], { stdio: 'inherit' });
if (medical3d.status !== 0) {
  failed = true;
  console.log(`!! check_medical3d.mjs FAILED (exit ${medical3d.status})`);
}
// Content catalog 3D (loop2-content): 48 items / 9 occupations /
// 15 traits / 15 recipes, each new trait/occupation with a real
// effect, loot gains the new items, gun rates unchanged (pistol 10%,
// shotgun 5%). Fail-on-old: FAILS on master e111c0e (28 items /
// 5 occupations / 6 traits / 5 recipes, no loop2-content ids).
console.log('\n=== check_content3d.mjs ===');
const content3d = spawnSync(process.execPath, ['scripts/check_content3d.mjs'], { stdio: 'inherit' });
if (content3d.status !== 0) {
  failed = true;
  console.log(`!! check_content3d.mjs FAILED (exit ${content3d.status})`);
}
// Chế tạo từ da/gân/xương thú 3D (loop9-hidecraft): 7 công thức /
// 7 món mới dùng vật liệu xẻ thịt đợt 6 (da hươu, gân, xương, da
// thỏ) — cung tên bắn được, bao da +4 kg, dao xương xẻ thịt được,
// áo da giảm 30% sát thương cắn. Fail-on-old: FAILS on master
// a945238 (no hidecraft3d.ts, no bow/arrow/bone_knife/leather_*).
console.log('\n=== check_hidecraft3d.mjs ===');
const hidecraft3d = spawnSync(process.execPath, ['scripts/check_hidecraft3d.mjs'], { stdio: 'inherit' });
if (hidecraft3d.status !== 0) {
  failed = true;
  console.log(`!! check_hidecraft3d.mjs FAILED (exit ${hidecraft3d.status})`);
}
// Quần áo & giáp chống cắn 3D (loop12-A3): 4 slot Đầu/Thân/Tay/Chân,
// 7 món (giáp da thú chế được, 6 món lục tủ quần áo), roll đỡ cắn
// theo vùng, độ bền + vá (+35, 1 Vải + 1 Chỉ), giữ ấm +°C / chống
// ướt %, save field `clothing` (không bump v5). Fail-on-old: FAILS
// on master 5990a20 (no clothing3d.ts, no 7 món, no hide_armor).
console.log('\n=== check_clothing3d.mjs ===');
const clothing3d = spawnSync(process.execPath, ['scripts/check_clothing3d.mjs'], { stdio: 'inherit' });
if (clothing3d.status !== 0) {
  failed = true;
  console.log(`!! check_clothing3d.mjs FAILED (exit ${clothing3d.status})`);
}
// Loot theo mùa + Tết Hà Nội 3D (loop7-seasonal): lịch game thật
// (ngày 1 = 1/1/2026, Tết Mùng 1 = 17/2 = ngày 48), trọng số loot
// đổi theo mùa Hà Nội (mưa 5–10 / lạnh 11–4 / nồm 2–4), loot Tết
// chỉ trong tuần Tết (ngày 45–55: bánh chưng 40% / mứt 35% / lì xì
// 25%), 4 món mới có hiệu ứng thật, loot hồi 7 ngày roll theo mùa
// hiện tại, radio nhắc mùa/Tết. Fail-on-old: FAILS on master
// 2fedc46 (no seasonal3d.ts, no Tet loot, no seasonal weights).
console.log('\n=== check_seasonal3d.mjs ===');
const seasonal3d = spawnSync(process.execPath, ['scripts/check_seasonal3d.mjs'], { stdio: 'inherit' });
if (seasonal3d.status !== 0) {
  failed = true;
  console.log(`!! check_seasonal3d.mjs FAILED (exit ${seasonal3d.status})`);
}
// NPC barter 3D (loop5-barter): recruited NPCs trade from their own
// role-based stock at fair (±20%) prices, trust +5 per trade, rare
// stock at trust >= 60, 3 unfair attempts -> refused until end of
// next game day, trust + stock saved. Fail-on-old: FAILS on master
// b9c6aed (no barter3d.ts).
console.log('\n=== check_barter3d.mjs ===');
const barter3d = spawnSync(process.execPath, ['scripts/check_barter3d.mjs'], { stdio: 'inherit' });
if (barter3d.status !== 0) {
  failed = true;
  console.log(`!! check_barter3d.mjs FAILED (exit ${barter3d.status})`);
}
// "Chơi mới" reset save 3D (loop6-newgame-reset): chơi mới = thế giới +
// nhân vật hoàn toàn mới (máy phát/bẫy/lửa trại/vết thương/Knox/radio/
// trader/barter/loot book/thùng tiếp tế/serum về 0, ngày về 1, không
// còn save cũ) — gốc rễ là loadZone snapshot rời-quận hồi sinh máy
// phát của nhân vật cũ; "Tiếp tục" giữ nguyên mọi thứ. Fail-on-old:
// FAILS on master fc7100f (no newgame3d.ts, no freshStart flag).
console.log('\n=== check_newgame3d.mjs ===');
const newgame3d = spawnSync(process.execPath, ['scripts/check_newgame3d.mjs'], { stdio: 'inherit' });
if (newgame3d.status !== 0) {
  failed = true;
  console.log(`!! check_newgame3d.mjs FAILED (exit ${newgame3d.status})`);
}
// Túi khởi đầu 3D khớp 2D GĐ82 (loop11-starter): mọi nhân vật
// mới đều có bộ chung UNIVERSAL_START (katana + súng lục 9mm +
// 30 viên đạn 9mm + đồ hộp + nước + đèn pin, 5,0 kg) trên cùng kit
// nghề; kit công an bỏ súng riêng (bộ chung đã cấp), kit thợ cơ
// khí gọn lại (plank ×2 + fuel ×1 + scrap ×1) để tổng nặng nhất
// 9,4 kg < 10 kg (trần Weak). Fail-on-old: FAILS on master
// ec6cb87 (no UNIVERSAL_START, chỉ cấp occ.start).
console.log('\n=== check_starter3d.mjs ===');
const starter3d = spawnSync(process.execPath, ['scripts/check_starter3d.mjs'], { stdio: 'inherit' });
if (starter3d.status !== 0) {
  failed = true;
  console.log(`!! check_starter3d.mjs FAILED (exit ${starter3d.status})`);
}
// Polish màn Tạo nhân vật kiểu Zomboid (UI đợt 4): ô chi tiết nghề/
// trait khi hover-chạm, dải đồ khởi đầu theo nghề (bộ chung +
// đồ riêng), điểm cân bằng to rõ + khóa nút Bắt đầu khi điểm âm.
// Không đổi logic cân bằng điểm, nghề/trait, đồ khởi đầu.
// Fail-on-old: FAILS on master c2ca3b0 (no #create-detail/#create-kit/
// #create-pts-status, nút Bắt đầu không disable khi điểm âm).
console.log('\n=== check_charcreate3d.mjs ===');
const charcreate3d = spawnSync(process.execPath, ['scripts/check_charcreate3d.mjs'], { stdio: 'inherit' });
if (charcreate3d.status !== 0) {
  failed = true;
  console.log(`!! check_charcreate3d.mjs FAILED (exit ${charcreate3d.status})`);
}
// Thùng chứa nước mưa 3D (loop6-rainbarrel): chế 4 ván + 4 đinh +
// 1 vải (Mộc 3, +50 XP), đặt ngoài trời bằng [E], hứng +4 đơn
// vị/giờ mưa (đầy 100 = 10 chai sau ~1 ngày mưa), uống 10 đơn vị =
// +45 Khát / tưới luống 10 đơn vị = +50 ẩm, lưu per-zone, save cũ
// tương thích. Fail-on-old: FAILS on master fc7100f (no
// rainbarrel3d.ts).
console.log('\n=== check_rainbarrel3d.mjs ===');
const rainbarrel3d = spawnSync(process.execPath, ['scripts/check_rainbarrel3d.mjs'], { stdio: 'inherit' });
if (rainbarrel3d.status !== 0) {
  failed = true;
  console.log(`!! check_rainbarrel3d.mjs FAILED (exit ${rainbarrel3d.status})`);
}
// Ngủ sâu 3D (loop7-sleep): giường/sàn/ghế xe hồi khác nhau (đêm 8h:
// giường −100 mệt/+35 Máu, sàn −60/+15, xe −50/+12, giường khách sạn
// −100/+40), chọn 4/6/8 tiếng, mệt ≥80 ngủ sâu ×1.15, rượu ×0.75,
// ác mộng (Knox/vết thương/mệt ≥90/đập cửa, trần 40% — dậy nửa
// giấc, mệt hồi một nửa), bị đánh thức bởi tiếng đập cửa (zombie
// trong 30m, 12%/giờ/zombie — zombie gây ra đứng ngay ngoài cửa),
// ngủ trong xe đỗ có chìa/kích điện (gate zombie 8m), báo thức
// 04:00–10:00 từ đồng hồ loot ở kệ/bàn (chuông 15m), save field
// `sleep` (save cũ không có thì fresh, không bump version).
// Fail-on-old: FAILS on master 2fedc46 (no sleep3d.ts, trySleep is
// a flat +4h / -75 fatigue / +25 HP with no spot, nightmare, woken,
// vehicle or alarm logic at all).
console.log('\n=== check_sleep3d.mjs ===');
const sleep3d = spawnSync(process.execPath, ['scripts/check_sleep3d.mjs'], { stdio: 'inherit' });
if (sleep3d.status !== 0) {
  failed = true;
  console.log(`!! check_sleep3d.mjs FAILED (exit ${sleep3d.status})`);
}
// Xây dựng bền vững (loop7-build): tường gỗ đặt sống qua teleport /
// đổi quận (per-zone, mẫu loop3-gen-vanish; chơi mới dọn sạch), chắn
// cửa sâu theo vanilla B41 (1 ván = 1 Ván gỗ + 2 Đinh + Búa, +10 XP
// Mộc/ván, ván 30 HP), chắn cửa sổ (2 ván/nhà, zombie đập vỡ từng
// ván rồi mới tới kính), prompt cửa hiện số ván + thứ còn thiếu,
// cửa thắng tủ khi đứng gần hơn (prompt + handler [E] cùng công
// thức nearest-wins). Fail-on-old: FAILS on master 2fedc46 (no
// build3d.ts).
console.log('\n=== check_build3d.mjs ===');
const build3d = spawnSync(process.execPath, ['scripts/check_build3d.mjs'], { stdio: 'inherit' });
if (build3d.status !== 0) {
  failed = true;
  console.log(`!! check_build3d.mjs FAILED (exit ${build3d.status})`);
}
// Biển tên đường Hà Nội 3D (loop8-streetsigns): cột đỏ-trắng ở ngã
// rẽ, 2 biển xanh chữ trắng + logo Hà Nội (mẫu ảnh user gửi: "ĐƯỜNG
// THANH NIÊN" + "PHỐ NGUYỄN ĐÌNH THI", "ĐƯỜNG PHẠM HÙNG" + "PHỐ MẠC
// THÁI TÔNG"), tên thật từ dữ liệu đường OSM, tối đa 48 cột/quận,
// ưu tiên đường lớn, cách nhau ≥ 40m, chỉ trang trí (không [E],
// không va chạm, không save). Fail-on-old: FAILS on master f6395bd
// (no streetsigns3d.ts).
console.log('\n=== check_streetsigns3d.mjs ===');
const streetsigns3d = spawnSync(process.execPath, ['scripts/check_streetsigns3d.mjs'], { stdio: 'inherit' });
if (streetsigns3d.status !== 0) {
  failed = true;
  console.log(`!! check_streetsigns3d.mjs FAILED (exit ${streetsigns3d.status})`);
}
// Loạt thông báo / feedback sai (loop10-feedback): nút chế + toast
// chế đồ nói ĐÚNG lý do kẹt (thiếu món nào kèm số còn thiếu, hay
// thiếu cấp Chế tạo nào kèm cấp hiện tại — bug gốc: thùng mưa đủ đồ
// mà thiếu cấp vẫn báo "Thiếu đồ"); modal loot hiện TÊN TỦ THẬT
// theo loại container, tủ trống báo rõ bằng tên tủ, "Lấy tất cả"
// trên tủ trống có toast; cảnh báo nặng túi hiện SỐ KG SẼ CÓ sau
// khi nhặt (vừa đúng giới hạn vẫn được, bao da +4 kg → trần 16 kg);
// debug "Cho đồ" quá nặng toast rõ món + nặng bao nhiêu + túi còn
// trống bao nhiêu. Chỉ sửa text / điều kiện hiển thị, không đụng
// logic gameplay hay logic loot (P0 modal loot xem
// check_lootmodal3d.mjs). Fail-on-old: FAILS on master 9a62ec7 (no
// craftFeedback3d.ts, nút chế vẫn 'Thiếu đồ', tiêu đề modal vẫn
// tĩnh "Lục tủ đồ").
console.log('\n=== check_feedback10.mjs ===');
const feedback10 = spawnSync(process.execPath, ['scripts/check_feedback10.mjs'], { stdio: 'inherit' });
if (feedback10.status !== 0) {
  failed = true;
  console.log(`!! check_feedback10.mjs FAILED (exit ${feedback10.status})`);
}
// Spatial index 3D (refactor S1): module thuần spatial3d.ts —
// insert/update/remove/clear/queryRadius/queryCell/forEachNear khớp
// brute force trên fixture cố định + stress xác định. Dead code có
// chủ ý: chưa nối vào game, instance tạo ở S2/S3. Fail-on-old:
// FAILS on master f13f6cc (no spatial3d.ts).
console.log('\n=== check_spatial3d.mjs ===');
const spatial3d = spawnSync(process.execPath, ['scripts/check_spatial3d.mjs'], { stdio: 'inherit' });
if (spatial3d.status !== 0) {
  failed = true;
  console.log(`!! check_spatial3d.mjs FAILED (exit ${spatial3d.status})`);
}
// Inventory 3D (refactor S10a): túi đồ dời khỏi main3d.ts sang module
// thuần inventory3d.ts — Inventory3D + UNIVERSAL_START + grantStarterKit
// giữ y hệt hành vi (trần nặng + 0.01, bao da nâng trần trước, tự cầm
// vũ khí đầu tiên, spoil/radio/quần áo qua host). Fail-on-old:
// FAILS on master b6d34da (no inventory3d.ts).
console.log('\n=== check_inventory3d.mjs ===');
const inventory3d = spawnSync(process.execPath, ['scripts/check_inventory3d.mjs'], { stdio: 'inherit' });
if (inventory3d.status !== 0) {
  failed = true;
  console.log(`!! check_inventory3d.mjs FAILED (exit ${inventory3d.status})`);
}
// Combat 3D (refactor S10b): performAttack / damageZombie /
// alertZombies / throwMolotov + bite roll dời khỏi main3d.ts sang
// module thuần combat3d.ts — giữ y hệt hành vi (cd/tầm/dmg, đánh
// lén ×1.6, XP, tiếng động, bite qua medical + giáp đỡ theo vùng).
// Fail-on-old: FAILS on master 1b2a4f3 (no combat3d.ts).
console.log('\n=== check_combat3d.mjs ===');
const combat3d = spawnSync(process.execPath, ['scripts/check_combat3d.mjs'], { stdio: 'inherit' });
if (combat3d.status !== 0) {
  failed = true;
  console.log(`!! check_combat3d.mjs FAILED (exit ${combat3d.status})`);
}
// Zombie index 3D (refactor S3): zombie sống tra theo ô spatial thay
// vì quét toàn mảng — emitNoise qua index khớp brute force trên fixture
// cố định (di chuyển qua biên ô, chết, đúng biên bán kính) + step()
// luồn index xuống emitNoise. Fail-on-old: FAILS on master 05b877f
// (no zombieIndex in main3d).
console.log('\n=== check_zombieindex3d.mjs ===');
const zombieindex3d = spawnSync(process.execPath, ['scripts/check_zombieindex3d.mjs'], { stdio: 'inherit' });
if (zombieindex3d.status !== 0) {
  failed = true;
  console.log(`!! check_zombieindex3d.mjs FAILED (exit ${zombieindex3d.status})`);
}

// S9 (refactor): zombie x5 — meta-population 900 con (normal), chỉ
// ~250 con gần là entity thật chạy AI (tier 0/1/2 theo khoảng cách);
// giết trừ meta, đi xa dematerialize, quay lại materialize lại,
// respawn 10%/72h + di cư theo tiếng động (Zomboid B42).
// Fail-on-old: FAILS on master 73b3114 (no zombiePop3d.ts).
console.log('\n=== check_zombiepop3d.mjs ===');
const zombiepop3d = spawnSync(process.execPath, ['scripts/check_zombiepop3d.mjs'], { stdio: 'inherit' });
if (zombiepop3d.status !== 0) {
  failed = true;
  console.log(`!! check_zombiepop3d.mjs FAILED (exit ${zombiepop3d.status})`);
}
// S10c: sim zombie (tier AI + separation + tick meta + spawn) dời khỏi
// main3d.ts sang module thuần zombieSim3d.ts — giữ y hệt hành vi
// (ngưỡng tier, nhịp step theo frame, dematerialize/materialize,
// spawn từ meta, bầy công thành/bầy cuối). Fail-on-old: FAILS on
// master a338801 (no zombieSim3d.ts).
console.log('\n=== check_zombieSim3d.mjs ===');
const zombieSim3d = spawnSync(process.execPath, ['scripts/check_zombieSim3d.mjs'], { stdio: 'inherit' });
if (zombieSim3d.status !== 0) {
  failed = true;
  console.log(`!! check_zombieSim3d.mjs FAILED (exit ${zombieSim3d.status})`);
}
console.log('\n=== check_worldsim3d.mjs ===');
const worldsim3d = spawnSync(process.execPath, ['scripts/check_worldsim3d.mjs'], { stdio: 'inherit' });
if (worldsim3d.status !== 0) {
  failed = true;
  console.log(`!! check_worldsim3d.mjs FAILED (exit ${worldsim3d.status})`);
}
console.log('\n=== check_power3d.mjs ===');
const power3d = spawnSync(process.execPath, ['scripts/check_power3d.mjs'], { stdio: 'inherit' });
if (power3d.status !== 0) {
  failed = true;
  console.log(`!! check_power3d.mjs FAILED (exit ${power3d.status})`);
}
console.log('\n=== check_reputation3d.mjs ===');
const reputation3d = spawnSync(process.execPath, ['scripts/check_reputation3d.mjs'], { stdio: 'inherit' });
if (reputation3d.status !== 0) {
  failed = true;
  console.log(`!! check_reputation3d.mjs FAILED (exit ${reputation3d.status})`);
}
// Cảm lạnh vì ướt + lạnh (cold3d): phơi nhiễm, ho kéo zombie,
// sốt, viêm phổi, kháng sinh chữa, ngủ ấm/khô khỏi hẳn.
console.log('\n=== check_cold3d.mjs ===');
const cold3d = spawnSync(process.execPath, ['scripts/check_cold3d.mjs'], { stdio: 'inherit' });
if (cold3d.status !== 0) {
  failed = true;
  console.log(`!! check_cold3d.mjs FAILED (exit ${cold3d.status})`);
}
// Trạm xăng + hút xăng (bơm Can xăng ở cây xăng POI kind 'fuel',
// bể hữu hạn 20–50 can, bơm cần điện, save `fuelStations`, xăng xe
// spawn roll theo loại). Fail-on-old: FAILS on master f33d673
// (no fuel stations, no rollVehicleFuel).
console.log('\n=== check_fuel3d.mjs ===');
const fuel3d = spawnSync(process.execPath, ['scripts/check_fuel3d.mjs'], { stdio: 'inherit' });
if (fuel3d.status !== 0) {
  failed = true;
  console.log(`!! check_fuel3d.mjs FAILED (exit ${fuel3d.status})`);
}
// Đài người sống sót "Nhóm Cầu Giấy" (phát 09:00/15:00/21:00, sóng
// theo ngày 60/25/15, rao đổi đồ + điểm hẹn trong ngày, nghe lần
// đầu/ngày +5 XP Sinh tồn, đổi đồ xong danh tiếng NPC +5, save
// `survivor`). Fail-on-old: FAILS on master 13ecfb8 (no survivor radio).
console.log('\n=== check_survivorradio3d.mjs ===');
const survivorradio3d = spawnSync(process.execPath, ['scripts/check_survivorradio3d.mjs'], { stdio: 'inherit' });
if (survivorradio3d.status !== 0) {
  failed = true;
  console.log(`!! check_survivorradio3d.mjs FAILED (exit ${survivorradio3d.status})`);
}
console.log('\n=== check_exercise3d.mjs ===');
const exercise3d = spawnSync(process.execPath, ['scripts/check_exercise3d.mjs'], { stdio: 'inherit' });
if (exercise3d.status !== 0) {
  failed = true;
  console.log(`!! check_exercise3d.mjs FAILED (exit ${exercise3d.status})`);
}
// Lửa lan + cháy nhà (đợt 3): lửa trại/molotov bén nhà, lan nhà→nhà,
// cháy rụi sau 6h+2h/tầng, khói ngạt, lửa kéo zombie 40m, nổ máy phát
// trong 6m, dập bằng chai nước ([E] 87), save `houseFires`.
// Fail-on-old: FAILS on master 13ecfb8 (no fire3d.ts).
console.log('\n=== check_fire3d.mjs ===');
const fire3d = spawnSync(process.execPath, ['scripts/check_fire3d.mjs'], { stdio: 'inherit' });
if (fire3d.status !== 0) {
  failed = true;
  console.log(`!! check_fire3d.mjs FAILED (exit ${fire3d.status})`);
}
// Sét đánh bén lửa (đợt 4): sét gần 8% giết zombie/giật người chơi,
// bén nhà (độ cháy 100) / bén cây 3 giờ lan cây gần, save `treeFires`,
// block giờ 'treefire' sau 'fire' trước 'zombiepop'.
// Fail-on-old: FAILS on master 113dd81 (no lightningfire3d.ts).
console.log('\n=== check_lightningfire3d.mjs ===');
const lightningfire3d = spawnSync(process.execPath, ['scripts/check_lightningfire3d.mjs'], { stdio: 'inherit' });
if (lightningfire3d.status !== 0) {
  failed = true;
  console.log(`!! check_lightningfire3d.mjs FAILED (exit ${lightningfire3d.status})`);
}
// Sách kỹ năng (đợt 4): 9 kỹ năng × 5 cấp sách, đọc theo buổi cho
// XP lớn đúng kỹ năng, gate zombie/cấp, loot kệ + trường học,
// thương nhân 1–2 quyển/ngày, save `skillbooks`.
// Fail-on-old: FAILS on master 113dd81 (no skillbooks3d.ts).
console.log('\n=== check_skillbooks3d.mjs ===');
const skillbooks3d = spawnSync(process.execPath, ['scripts/check_skillbooks3d.mjs'], { stdio: 'inherit' });
if (skillbooks3d.status !== 0) {
  failed = true;
  console.log(`!! check_skillbooks3d.mjs FAILED (exit ${skillbooks3d.status})`);
}
// Tách kỹ năng theo vanilla B41 (đợt 16): 9 → 17 kỹ năng, XP di
// chuyển sống thật (Lén lút/Chạy nhanh/Bước nhẹ), nghề cho cấp kỹ
// năng khởi đầu, sách 85 quyển, công thức chuyển skill mới.
// Fail-on-old: FAILS on master cd2a49aa (9 kỹ năng, không có
// movexp3d.ts / OCC_START_SKILLS / carpentry).
console.log('\n=== check_skillsplit3d.mjs ===');
const skillsplit3d = spawnSync(process.execPath, ['scripts/check_skillsplit3d.mjs'], { stdio: 'inherit' });
if (skillsplit3d.status !== 0) {
  failed = true;
  console.log(`!! check_skillsplit3d.mjs FAILED (exit ${skillsplit3d.status})`);
}
// Chợ phiên cuối tuần ở Hồ Gươm (đợt 4): thứ Bảy + Chủ nhật
// 07:00–17:00 ở Chợ Đêm Hàng Đào – Đồng Xuân (Phố Cổ), kho hàng
// theo tuần, giá mua −10%, nhiệm vụ chợ 1 lần/tuần, bản tin dự
// báo nhắc chợ, [E] priority 1, save `market`.
// Fail-on-old: FAILS on master 113dd81 (no market3d.ts).
console.log('\n=== check_market3d.mjs ===');
const market3d = spawnSync(process.execPath, ['scripts/check_market3d.mjs'], { stdio: 'inherit' });
if (market3d.status !== 0) {
  failed = true;
  console.log(`!! check_market3d.mjs FAILED (exit ${market3d.status})`);
}
// Chợ đen ban đêm ở Ga Hà Nội (đợt 5): mọi đêm 22:00–04:00 ở bãi
// xe sau Ga Hà Nội, bán đồ hiếm/cấm giá đắt gấp rưỡi thương nhân
// thường, có súng lục/súng shotgun nguyên khẩu độc quyền, ~40%
// đêm có kẻ chặn đường đòi đồ, mỗi giờ chợ mở phát nhịp ồn kéo
// zombie tới, [E] priority 2, save `blackmarket`.
// Fail-on-old: FAILS on master 898a475 (no blackmarket3d.ts).
console.log('\n=== check_blackmarket3d.mjs ===');
const blackmarket3d = spawnSync(process.execPath, ['scripts/check_blackmarket3d.mjs'], { stdio: 'inherit' });
if (blackmarket3d.status !== 0) {
  failed = true;
  console.log(`!! check_blackmarket3d.mjs FAILED (exit ${blackmarket3d.status})`);
}
// Đun sôi nước bẩn (đợt 4): thùng mưa nhiễm bẩn theo nguồn + bẩn dần
// theo ngày, uống sống lăn ngộ độc, Shift+[E] múc chai, [E] múc nước
// hồ, đun sôi [K] thành nước sạch, save `rainBarrels` giữ taint.
// Fail-on-old: FAILS on master 113dd81 (no boilwater3d.ts).
console.log('\n=== check_boilwater3d.mjs ===');
const boilwater3d = spawnSync(process.execPath, ['scripts/check_boilwater3d.mjs'], { stdio: 'inherit' });
if (boilwater3d.status !== 0) {
  failed = true;
  console.log(`!! check_boilwater3d.mjs FAILED (exit ${boilwater3d.status})`);
}
// Phơi khô / muối thực phẩm (đợt 5): giá phơi [C] + ướp muối [C],
// phơi theo giờ nắng, mưa ướt lại, 03:00 thú/zombie phá giá, đồ khô
// không hỏng + ăn sống an toàn, save `dryingRacks`.
// Fail-on-old: FAILS on master 898a475 (no preserve3d.ts).
console.log('\n=== check_preserve3d.mjs ===');
const preserve3d = spawnSync(process.execPath, ['scripts/check_preserve3d.mjs'], { stdio: 'inherit' });
if (preserve3d.status !== 0) {
  failed = true;
  console.log(`!! check_preserve3d.mjs FAILED (exit ${preserve3d.status})`);
}
// Sửa xe bằng phụ tùng thật (đợt 5): xe hỏng từng bộ phận (lốp,
// ắc-quy, bình xăng, động cơ, phanh, đèn), sửa bằng phụ tùng thật
// lục được + dụng cụ + Cơ khí; tháo/lắp theo kỹ năng, tháo kém thì
// phụ tùng mẻ; bình nứt rò xăng theo giờ, phanh kém khó dừng, đèn
// hỏng tắt/mờ cụm đèn pha; sổ tình trạng phụ tùng lưu save `carParts`.
// Fail-on-old: FAILS on master 898a475 (no carparts3d.ts).
console.log('\n=== check_carparts3d.mjs ===');
const carparts3d = spawnSync(process.execPath, ['scripts/check_carparts3d.mjs'], { stdio: 'inherit' });
if (carparts3d.status !== 0) {
  failed = true;
  console.log(`!! check_carparts3d.mjs FAILED (exit ${carparts3d.status})`);
}
console.log('\n=== check_pinch3d.mjs ===');
const pinch3d = spawnSync(process.execPath, ['scripts/check_pinch3d.mjs'], { stdio: 'inherit' });
if (pinch3d.status !== 0) {
  failed = true;
  console.log(`!! check_pinch3d.mjs FAILED (exit ${pinch3d.status})`);
}
// Menu chuột phải kiểu Zomboid (UI đợt 3): 1 div #ctx-menu chung cho
// world + hàng túi/loot; mục chính world = hành động [E] của target
// thắng resolve (đúng label từ prompt), thêm mục "Nhìn"; menu hàng đồ
// = đúng nút của hàng đó (click giả nút cũ); mở tại vị trí chuột, kẹp
// trong viewport, đóng khi bấm ra ngoài / Esc; long-press 500ms trên
// hàng đồ (mobile). Chỉ đổi cách mở hành động, handler giữ nguyên.
// Fail-on-old: FAILS on master f7c9e2b (no ctxmenu3d.ts).
console.log('\n=== check_ctxmenu3d.mjs ===');
const ctxmenu3d = spawnSync(process.execPath, ['scripts/check_ctxmenu3d.mjs'], { stdio: 'inherit' });
if (ctxmenu3d.status !== 0) {
  failed = true;
  console.log(`!! check_ctxmenu3d.mjs FAILED (exit ${ctxmenu3d.status})`);
}
// Kéo-thả đồ giữa 2 pane inventory [I] kiểu Zomboid (UI đợt 9):
// kéo cả stack túi ↔ tủ (ghost + highlight pane đích), cùng pane /
// ngoài 2 pane thì hủy; thả gọi đúng store/take cũ nên cap tủ +
// trần túi + toast chặn y hệt; cảm ứng kéo ngang + fallback "cầm
// trên tay" qua menu chuột phải rồi chạm pane đích.
// Fail-on-old: FAILS on master 0db536d (no dragdrop3d.ts).
console.log('\n=== check_dragdrop3d.mjs ===');
const dragdrop3d = spawnSync(process.execPath, ['scripts/check_dragdrop3d.mjs'], { stdio: 'inherit' });
if (dragdrop3d.status !== 0) {
  failed = true;
  console.log(`!! check_dragdrop3d.mjs FAILED (exit ${dragdrop3d.status})`);
}
// Kéo-thả chọn số lượng kiểu Zomboid (UI đợt 11): thả kéo stack >= 2
// thì popup 1 / Một nửa / Tất cả tại điểm thả rồi mới chuyển đúng
// số đó; stack 1 cái chuyển luôn không hỏi; cả kéo chuột/cảm ứng
// lẫn fallback "cầm trên tay" đều hỏi; Hủy/Esc/bấm ngoài/đóng modal
// thì không chuyển đồ.
// Fail-on-old: FAILS on master 2132f23 (no dragQtyOptions).
console.log('\n=== check_dragqty3d.mjs ===');
const dragqty3d = spawnSync(process.execPath, ['scripts/check_dragqty3d.mjs'], { stdio: 'inherit' });
if (dragqty3d.status !== 0) {
  failed = true;
  console.log(`!! check_dragqty3d.mjs FAILED (exit ${dragqty3d.status})`);
}
// Sort trong modal loot [E] kiểu Zomboid (UI đợt 10): dropdown Sắp xếp
// cùng 4 lựa chọn như 2 pane [I], dùng chung lựa chọn sort của pane
// loot; sort chỉ đổi cách hiển thị, không đổi thứ tự cache tủ.
// Fail-on-old: FAILS on master 767fb47 (no #loot-sort).
console.log('\n=== check_lootsort3d.mjs ===');
const lootsort3d = spawnSync(process.execPath, ['scripts/check_lootsort3d.mjs'], { stdio: 'inherit' });
if (lootsort3d.status !== 0) {
  failed = true;
  console.log(`!! check_lootsort3d.mjs FAILED (exit ${lootsort3d.status})`);
}
// Floating +XP khi đánh nhau kiểu Zomboid (UI đợt 10): hạ zombie /
// bắn trúng thì floating text `+14 XP Cận chiến` / `+16 XP Bắn súng`
// bay lên + mờ sau 1,5s; nhiều lần hạ cùng kỹ năng trong 1 giây thì
// gộp dồn thành 1 dòng hiện tổng (không qua toast để khỏi spam).
// Fail-on-old: FAILS on master 767fb47 (no xpfb3d.ts).
console.log('\n=== check_xpfb3d.mjs ===');
const xpfb3d = spawnSync(process.execPath, ['scripts/check_xpfb3d.mjs'], { stdio: 'inherit' });
if (xpfb3d.status !== 0) {
  failed = true;
  console.log(`!! check_xpfb3d.mjs FAILED (exit ${xpfb3d.status})`);
}
// Onboarding theo ngữ cảnh kiểu Zomboid (UI đợt 10): 10 gợi ý 1 câu
// lần đầu gặp tính năng, qua toast mức 'hint' (5s, viền vàng) +
// nhật ký [J]; mỗi hint chỉ hiện 1 lần mỗi nhân vật (cờ lưu save
// qua fragment 'onboard', không bump v5).
// Fail-on-old: FAILS on master 767fb47 (no onboard3d.ts).
console.log('\n=== check_onboard3d.mjs ===');
const onboard3d = spawnSync(process.execPath, ['scripts/check_onboard3d.mjs'], { stdio: 'inherit' });
if (onboard3d.status !== 0) {
  failed = true;
  console.log(`!! check_onboard3d.mjs FAILED (exit ${onboard3d.status})`);
}
// Xuất/nhập save + báo lỗi khi ghi save kiểu Zomboid (UI đợt 10):
// màn Load có nút ⬇ Xuất từng ô (file JSON v5, tên có tên nhân vật
// + ngày game) + nút ⬆ Nhập save từ file (validate v5 + mapFp rồi
// ghi ô trống đầu tiên, file rác/sai version bị từ chối + toast);
// ghi save lỗi thì HUD báo "Lỗi lưu" + toast, không catch im lặng.
// Fail-on-old: FAILS on master 767fb47 (no saveio3d.ts).
console.log('\n=== check_saveio3d.mjs ===');
const saveio3d = spawnSync(process.execPath, ['scripts/check_saveio3d.mjs'], { stdio: 'inherit' });
if (saveio3d.status !== 0) {
  failed = true;
  console.log(`!! check_saveio3d.mjs FAILED (exit ${saveio3d.status})`);
}
// Màu thanh Đói/Khát/Mệt đổi theo ngưỡng kiểu Zomboid (UI đợt 11 —
// barcolors, follow-up cảnh báo HP thấp đợt 8): khớp đúng ngưỡng
// moodle đã có — Đói/Khát < 30 vàng, < 10 đỏ đậm nhấp nháy; Mệt
// (deep.fatigue) > 70 vàng, >= 90 đỏ đậm nhấp nháy; ở mức bình
// thường giữ màu nền gốc từng thanh. Chỉ đổi hiển thị, không đổi
// logic game/ngưỡng moodle, không thêm field save, không bump v5.
// Fail-on-old: FAILS on master 2132f23 (no barcolors3d.ts).
console.log('\n=== check_barcolors3d.mjs ===');
const barcolors3d = spawnSync(process.execPath, ['scripts/check_barcolors3d.mjs'], { stdio: 'inherit' });
if (barcolors3d.status !== 0) {
  failed = true;
  console.log(`!! check_barcolors3d.mjs FAILED (exit ${barcolors3d.status})`);
}
// Tùy chọn đồ họa / fullscreen trong Cài đặt kiểu Zomboid (UI đợt
// 11): 3 mức đồ họa (Cao cap 1.25 + shadow bật / Trung bình cap 1.0
// + shadow bật / Thấp cap 0.75 + shadow tắt) áp ngay + lưu
// GameSettings, không động save game; nút toàn màn hình
// (requestFullscreen/exitFullscreen, từ chối thì toast).
// Fail-on-old: FAILS on master 2132f23 (no graphics3d.ts).
console.log('\n=== check_graphics3d.mjs ===');
const graphics3d = spawnSync(process.execPath, ['scripts/check_graphics3d.mjs'], { stdio: 'inherit' });
if (graphics3d.status !== 0) {
  failed = true;
  console.log(`!! check_graphics3d.mjs FAILED (exit ${graphics3d.status})`);
}
// UI đợt 11 — bảng "Đồ đang mặc" trong panel nhân vật [K] (4 slot,
// tên + độ bền + nút Tháo/Vá gọi đúng hàm đã có; không đổi logic
// quần áo, không bump save v5).
// Fail-on-old: FAILS on master 2132f23 (no #skills-worn).
console.log('\n=== check_wornpanel3d.mjs ===');
const wornpanel3d = spawnSync(process.execPath, ['scripts/check_wornpanel3d.mjs'], { stdio: 'inherit' });
if (wornpanel3d.status !== 0) {
  failed = true;
  console.log(`!! check_wornpanel3d.mjs FAILED (exit ${wornpanel3d.status})`);
}
// Xuất/nhập save ở menu Tạm dừng kiểu Zomboid (UI đợt 12): nút
// ⬇ Xuất / ⬆ Nhập trong pause tái dùng đúng exportSaveSlot +
// importSaveFileText của màn Load (đợt 10); xuất lưu tay trước rồi
// xuất đúng ô đang chơi, nhập ghi ô trống đầu tiên, không ghi đè ô
// đang chơi; 3 ô đầy / file rác thì từ chối + toast; không bump v5.
// Fail-on-old: FAILS on master 870c62d (no #pause-export).
console.log('\n=== check_pausesave3d.mjs ===');
const pausesave3d = spawnSync(process.execPath, ['scripts/check_pausesave3d.mjs'], { stdio: 'inherit' });
if (pausesave3d.status !== 0) {
  failed = true;
  console.log(`!! check_pausesave3d.mjs FAILED (exit ${pausesave3d.status})`);
}
// Mixer âm thanh kiểu Zomboid (UI đợt 12): thanh trượt riêng cho
// nhạc nền (0,06 × musicVolume) + ambient (mưa/gió/rên nhân chung
// qua gain node ambient) trong Cài đặt, áp ngay + lưu GameSettings,
// không động save game; hàng trượt mờ 0,45 khi checkbox tắt.
// Fail-on-old: FAILS on master 870c62d (no musicVolume).
console.log('\n=== check_mixer3d.mjs ===');
const mixer3d = spawnSync(process.execPath, ['scripts/check_mixer3d.mjs'], { stdio: 'inherit' });
if (mixer3d.status !== 0) {
  failed = true;
  console.log(`!! check_mixer3d.mjs FAILED (exit ${mixer3d.status})`);
}
// Tách thanh Thể lực / Mệt mỏi kiểu Zomboid (UI đợt 12): trước đây 1
// thanh "Mệt" fill theo stamina nhưng màu theo fatigue nên lúc
// fatigue 95 + stamina 100 thanh trông ĐẦY mà đỏ đậm — giờ 2 thanh
// riêng (Mệt mỏi fill/số theo deep.fatigue, Thể lực fill/số theo
// stamina, màu theo tỉ lệ stamina/staminaMax < 30% vàng, < 10% đỏ),
// thứ tự Máu/Đói/Khát/Mệt mỏi/Thể lực khớp panel [H].
// Fail-on-old: FAILS on master 870c62d (no stambar3d.ts).
console.log('\n=== check_stambar3d.mjs ===');
const stambar3d = spawnSync(process.execPath, ['scripts/check_stambar3d.mjs'], { stdio: 'inherit' });
if (stambar3d.status !== 0) {
  failed = true;
  console.log(`!! check_stambar3d.mjs FAILED (exit ${stambar3d.status})`);
}
// Tìm kiếm + sắp xếp modal trader/chợ/chợ đen kiểu Zomboid (UI đợt
// 12): mỗi phía (kho hàng / đồ bạn trả) có ô tìm kiếm + dropdown
// Sắp xếp riêng, tái dùng INV_SORTS + comparator của loot đợt 10 và
// inv2Match; cùng modal cho cả 3 mode nên làm 1 lần được cả 3; sort
// chỉ đổi hiển thị, kho gốc giữ nguyên; nhớ theo phiên, không lưu
// save, không bump v5.
// Fail-on-old: FAILS on master 870c62d (no #trader-search-stock).
// Sửa bẫy `}` đợt 11: block graphics trên đây từng thiếu dấu `}`
// đóng nên block wornpanel bị lồng trong `if (graphics3d...)` và chỉ
// chạy khi graphics fail — đã đóng đúng `}` cho từng block.
console.log('\n=== check_tradesearch3d.mjs ===');
const tradesearch3d = spawnSync(process.execPath, ['scripts/check_tradesearch3d.mjs'], { stdio: 'inherit' });
if (tradesearch3d.status !== 0) {
  failed = true;
  console.log(`!! check_tradesearch3d.mjs FAILED (exit ${tradesearch3d.status})`);
}
// Co-op prompt native → modal theme game kiểu Zomboid (UI đợt 13):
// nút Co-op ở menu chính mở #modal-confirm với ô nhập mã phòng (mặc
// định HN2026) thay cho window.prompt — hộp thoại native cuối cùng
// trong game. showConfirm mở rộng opts.input + onOk nhận giá trị ô
// nhập; OK thì coopMgr.connect đúng mã đã trim, mã rỗng/Hủy/Esc thì
// không gọi; Enter trong ô nhập = Xác nhận. Không động logic co-op.
// Fail-on-old: FAILS on master c0f0d84 (no #confirm-input).
console.log('\n=== check_coopmodal3d.mjs ===');
const coopmodal3d = spawnSync(process.execPath, ['scripts/check_coopmodal3d.mjs'], { stdio: 'inherit' });
if (coopmodal3d.status !== 0) {
  failed = true;
  console.log(`!! check_coopmodal3d.mjs FAILED (exit ${coopmodal3d.status})`);
}
// Lọc nhật ký nhiệm vụ [J] theo trạng thái kiểu Zomboid (UI đợt
// 13): hàng chip "Tất cả" + 6 trạng thái kèm số lượng trong tab Nhiệm
// vụ của modal [J]; bấm chip chỉ hiện mục có status đó, chip 0 mục
// thì hiện dòng báo trống; hàng chip ẩn cùng tab Nhiệm vụ khi sang
// tab Thông báo. Nhớ theo phiên, không lưu save, không bump v5.
// Fail-on-old: FAILS on master c0f0d84 (no filterQuestLogEntries).
console.log('\n=== check_questfilter3d.mjs ===');
const questfilter3d = spawnSync(process.execPath, ['scripts/check_questfilter3d.mjs'], { stdio: 'inherit' });
if (questfilter3d.status !== 0) {
  failed = true;
  console.log(`!! check_questfilter3d.mjs FAILED (exit ${questfilter3d.status})`);
}
// Chip môi trường trên màn hẹp kiểu Zomboid (UI đợt 13): dòng #hud-env
// đầy đủ bị ẩn ở màn hẹp nên trên màn hẹp chỉ hiện chip gọn KHI BẤT
// THƯỜNG (Ướt ≥ 1% / thân nhiệt < 36.0 hoặc > 37.8 / Điện CẮT /
// Nước CẮT / cảm lạnh / đau cơ / cháy / giá phơi), bình thường không
// chiếm chỗ; desktop ẩn hẳn vì đã có dòng env đầy đủ.
// Fail-on-old: FAILS on master c0f0d84 (no hudenv3d.ts).
console.log('\n=== check_hudenv3d.mjs ===');
const hudenv3d = spawnSync(process.execPath, ['scripts/check_hudenv3d.mjs'], { stdio: 'inherit' });
if (hudenv3d.status !== 0) {
  failed = true;
  console.log(`!! check_hudenv3d.mjs FAILED (exit ${hudenv3d.status})`);
}
// Tìm kiếm + sắp xếp modal barter NPC kiểu Zomboid (UI đợt 13):
// mỗi phía (túi của bạn / đồ NPC) có ô tìm kiếm + dropdown Sắp xếp
// riêng, tái dùng INV_SORTS + comparator của loot đợt 10 và
// inv2Match — cùng mẫu trader đợt 12; sort chỉ đổi hiển thị,
// inv.stacks / bs.stock gốc giữ nguyên; nhớ theo phiên, không lưu
// save, không bump v5.
// Fail-on-old: FAILS on master c0f0d84 (no #barter-search-player).
console.log('\n=== check_bartersearch3d.mjs ===');
const bartersearch3d = spawnSync(process.execPath, ['scripts/check_bartersearch3d.mjs'], { stdio: 'inherit' });
if (bartersearch3d.status !== 0) {
  failed = true;
  console.log(`!! check_bartersearch3d.mjs FAILED (exit ${bartersearch3d.status})`);
}
// Tìm kiếm + sắp xếp modal chó kiểu Zomboid (UI đợt 14): mỗi phía
// (túi của bạn / túi chó) có ô tìm kiếm + dropdown Sắp xếp riêng,
// tái dùng INV_SORTS + comparator của loot đợt 10 và inv2Match —
// cùng mẫu barter đợt 13; sort chỉ đổi hiển thị, inv.stacks /
// d.bag gốc giữ nguyên; nhớ theo phiên, không lưu save, không bump
// v5. Không đổi logic túi chó (cap 4 kg, "Gửi" 1 cái mỗi lần).
// Fail-on-old: FAILS on master 75f444a (no #dog-search-player).
console.log('\n=== check_dogsearch3d.mjs ===');
const dogsearch3d = spawnSync(process.execPath, ['scripts/check_dogsearch3d.mjs'], { stdio: 'inherit' });
if (dogsearch3d.status !== 0) {
  failed = true;
  console.log(`!! check_dogsearch3d.mjs FAILED (exit ${dogsearch3d.status})`);
}
// Dòng meta gọn trên màn ngắn kiểu Zomboid (UI đợt 14): màn ngắn
// (cao ≤ 500px: landscape 844×390 + cửa sổ desktop lùn) KHÔNG ẩn hẳn
// .tr-meta nữa — chỉ hiện 2 dòng quan trọng nhất (Đang cầm + đạn trong
// túi / Túi + Huyết thanh), ẩn dòng Zombie/Đã hạ + dòng FPS; dòng vũ
// khí cắt "…" khi tên dài. Thuần CSS, syncHud đã viết sẵn các dòng.
// Fail-on-old: FAILS on master 75f444a (rule ẩn hẳn .tr-meta còn).
console.log('\n=== check_trmeta3d.mjs ===');
const trmeta3d = spawnSync(process.execPath, ['scripts/check_trmeta3d.mjs'], { stdio: 'inherit' });
if (trmeta3d.status !== 0) {
  failed = true;
  console.log(`!! check_trmeta3d.mjs FAILED (exit ${trmeta3d.status})`);
}
// Tìm kiếm trong bảng đổi phím (Cài đặt) kiểu Zomboid (UI đợt 14):
// ô tìm kiếm trên bảng 28 hành động, lọc theo tên hành động + tên
// nhóm + id, không phân biệt hoa thường / có dấu hay không (tái dùng
// normSearchVi của craftsearch đợt 4); nhóm nào không còn hành động
// khớp thì ẩn cả nhóm; không khớp gì thì báo trống; nhớ theo phiên,
// không lưu save, không bump v5. Kèm guard: đang gõ trong ô nhập thì
// phím chữ không mở modal / không "Lấy tất cả".
// Fail-on-old: FAILS on master 75f444a (no #set-keybind-search).
console.log('\n=== check_keybindsearch3d.mjs ===');
const keybindsearch3d = spawnSync(process.execPath, ['scripts/check_keybindsearch3d.mjs'], { stdio: 'inherit' });
if (keybindsearch3d.status !== 0) {
  failed = true;
  console.log(`!! check_keybindsearch3d.mjs FAILED (exit ${keybindsearch3d.status})`);
}
// Tìm kiếm + sort + chọn số lượng modal cốp xe kiểu Zomboid (UI đợt
// 14): mỗi phía (trong cốp / túi của bạn) có ô tìm kiếm + dropdown
// Sắp xếp riêng, tái dùng INV_SORTS + comparator của loot đợt 10 và
// inv2Match — cùng mẫu trader đợt 12 / barter đợt 13; Cất/Lấy stack
// >= 2 thì hỏi 1 / một nửa / tất cả qua popup dragqty, stack 1 cái
// thì chuyển luôn như cũ; sort chỉ đổi hiển thị, v.trunk /
// inv.stacks gốc giữ nguyên; nhớ theo phiên, không lưu save, không
// bump v5.
// Fail-on-old: FAILS on master 75f444a (no #trunk-search-player).
console.log('\n=== check_trunksearch3d.mjs ===');
const trunksearch3d = spawnSync(process.execPath, ['scripts/check_trunksearch3d.mjs'], { stdio: 'inherit' });
if (trunksearch3d.status !== 0) {
  failed = true;
  console.log(`!! check_trunksearch3d.mjs FAILED (exit ${trunksearch3d.status})`);
}
// Hoảng loạn kiểu Project Zomboid (đợt 15): state panic 0–100, tăng
// khi zombie gần / máu thấp / đêm / bị vây, xả khi an toàn, thuốc
// chẹn beta −20 ngay + xả 4 giờ, rượu −8, ngủ xả một nửa, moodle 4
// mức, phạt cận chiến −40% / bắn −30% ở panic 100, Brave ×0,5 /
// Cowardly ×1,5, Hemophobic +30 tự chữa / +15 bị thương mới, ác
// mộng dùng panic thật (trần 50%). Lưu fragment 'panic', không bump v5.
// Fail-on-old: FAILS on master 94ef586 (no panic3d.ts, no 'panic' moodle).
console.log('\n=== check_panic3d.mjs ===');
const panic3d = spawnSync(process.execPath, ['scripts/check_panic3d.mjs'], { stdio: 'inherit' });
if (panic3d.status !== 0) {
  failed = true;
  console.log(`!! check_panic3d.mjs FAILED (exit ${panic3d.status})`);
}
// Băng đạn + nạp đạn súng kiểu Zomboid (đợt 15): bắn tiêu hao đạn
// trong băng (không trừ thẳng túi), hết băng / kẹt thì không bắn
// được, [R] theo ngữ cảnh (lái xe/gần xe thì đổ xăng như cũ, đi bộ
// cầm súng thì nạp đạn/gỡ kẹt), kỹ năng Nạp đạn thứ 9 (−5%/cấp),
// save fragment 'reload' (gunMags, không bump v5), autotest `reload`.
// Fail-on-old: FAILS on master 94ef586 (no reload3d.ts).
console.log('\n=== check_reload3d.mjs ===');
const reload3d = spawnSync(process.execPath, ['scripts/check_reload3d.mjs'], { stdio: 'inherit' });
if (reload3d.status !== 0) {
  failed = true;
  console.log(`!! check_reload3d.mjs FAILED (exit ${reload3d.status})`);
}
// Chỉ số cảm xúc kiểu Zomboid (đợt 16): Buồn bã / Chán / Stress 0–100,
// moodle 4 mức mỗi stat, phạt XP ×0,75 / hồi máu ×0,5 ở buồn 100,
// bắn ×0,70 ở stress 100; chán tăng khi đứng yên, buồn tăng khi đứng
// yên trong nhà / mưa dài / đói-khát kéo dài / chán ≥ 50; stress tăng
// khi zombie gần / máu thấp / đêm; đọc sách/báo, nghe radio, xem TV
// giảm chán/buồn; rượu, thuốc lá, chống trầm cảm (−25 buồn, không còn
// ánh xạ sang panic), ngủ xả stress một nửa; [E] xem TV (priority 94)
// khi có điện, 30 phút 1 chương trình, xong +15 XP. Lưu fragment
// 'moodstats', không bump v5.
// Fail-on-old: FAILS on master cd2a49aa (no moodstats3d.ts, no 'unhappy'/'bored'/'stressed' moodle).
console.log('\n=== check_moodstats3d.mjs ===');
const moodstats3d = spawnSync(process.execPath, ['scripts/check_moodstats3d.mjs'], { stdio: 'inherit' });
if (moodstats3d.status !== 0) {
  failed = true;
  console.log(`!! check_moodstats3d.mjs FAILED (exit ${moodstats3d.status})`);
}
// Calo / cân nặng kiểu Zomboid (đợt 17): calo từng món, cân nặng
// khởi đầu theo trait, đốt theo phút game + chốt sổ cuối ngày, phạt
// chạy/thể lực (quá cân) và cận chiến/hồi máu (quá gầy), moodle
// Thừa cân/Gầy, trait Béo/Gầy. Lưu fragment 'calories', không bump v5.
// Fail-on-old: FAILS on master ad0eef3b (no calories3d.ts, no 'overweight'/'underweight' moodle).
console.log('\n=== check_calories3d.mjs ===');
const calories3d = spawnSync(process.execPath, ['scripts/check_calories3d.mjs'], { stdio: 'inherit' });
if (calories3d.status !== 0) {
  failed = true;
  console.log(`!! check_calories3d.mjs FAILED (exit ${calories3d.status})`);
}
// Nâng cấp rig nhân vật chính (playerrig): tóc bo tròn ôm đầu (bỏ
// hộp nắp cũ), mắt, cổ, ba lô có quai/nắp/túi, tay da + giày tách
// màu, katana có đốc kiếm tsuba + lưỡi dày hơn; ngoại hình charlook
// + animation giữ nguyên.
// Fail-on-old: FAILS on master d10c4573 (tóc hộp nắp hairTop/hairBack, đầu r 0.26, không mắt/cổ, katana không tsuba).
console.log('\n=== check_playerrig3d.mjs ===');
const playerrig3d = spawnSync(process.execPath, ['scripts/check_playerrig3d.mjs'], { stdio: 'inherit' });
if (playerrig3d.status !== 0) {
  failed = true;
  console.log(`!! check_playerrig3d.mjs FAILED (exit ${playerrig3d.status})`);
}
// Đèn cửa sổ sáng ban đêm kiểu Zomboid (đồ họa đợt 15): mỗi cửa sáng
// = ô sáng vàng ấm + quầng mờ tràn tường (12 đỉnh/cửa, gộp chung lit
// mesh duy nhất — 0 draw call mới), tỉ lệ 0.35 deterministic theo seed
// nhà, đa số vàng ấm (3 ấm + 1 trắng tuýp); nối lưới điện đã có — quận
// cắt điện thì cửa tắt trừ nhà trong bán kính máy phát 22m; chỉ sáng
// ban đêm (opacity theo setNightFactor).
// Fail-on-old: FAILS on master 94ef586 (CITY_LIT_FRAC 0.28, palette
// 2 trắng + 2 ấm, cửa sáng chỉ 6 đỉnh/không quầng).
console.log('\n=== check_nightwindows3d.mjs ===');
const nightwindows3d = spawnSync(process.execPath, ['scripts/check_nightwindows3d.mjs'], { stdio: 'inherit' });
if (nightwindows3d.status !== 0) {
  failed = true;
  console.log(`!! check_nightwindows3d.mjs FAILED (exit ${nightwindows3d.status})`);
}
// Tín hiệu súng kẹt + dòng đạn riêng + tiến độ nạp đạn + độ bền súng
// trên HUD (đợt 17, việc 1/4 — jamsignal): toast kẹt hiện NGAY lúc
// kẹt ở mức critical + tiếng "cạch-cạch" riêng; hậu tố KẸT tô đỏ
// riêng (.hud-jam); đạn/kẹt/nạp/độ bền tách sang dòng riêng #hud-ammo
// trong .tr-meta (màn ngắn hiện 3 dòng, không cắt); nạp đạn hiện %
// (1 − leftSec/totalSec); hủy nạp do đổi súng/lên xe thì toast 1 lần;
// độ bền súng hiện trong tooltip + hậu tố khi < 30. UI thuần — không
// đổi logic combat/reload.
// Fail-on-old: FAILS on master ad0eef3b (no hud-ammo, no jam signal).
console.log('\n=== check_jamsignal3d.mjs ===');
const jamsignal3d = spawnSync(process.execPath, ['scripts/check_jamsignal3d.mjs'], { stdio: 'inherit' });
if (jamsignal3d.status !== 0) {
  failed = true;
  console.log(`!! check_jamsignal3d.mjs FAILED (exit ${jamsignal3d.status})`);
}
console.log(failed ? '\nSOME CHECKS FAILED' : '\nALL PHASE CHECKS PASSED');
process.exit(failed ? 1 : 0);
