// loop6-newgame-reset — "Chơi mới" = thế giới + nhân vật hoàn toàn mới.
// Pure TypeScript (no DOM, no three.js) so node can unit-check it from
// scripts/check_newgame3d.mjs, like generator3d.ts / medical3d.ts.
//
// GỐC RỄ BUG (kiểm mắt đợt 3): bấm "Chơi mới" sau khi chết thì máy phát
// đã đặt CÒN NGUYÊN — nhân vật mới bắt đầu ngay cạnh máy phát của
// nhân vật cũ. startNewCharacterRun đã làm đúng một nửa: nó gán
// placedGenerators = [] rồi mới gọi loadZone('hoang-cau', null, false).
// Nhưng loadZone MỞ ĐẦU bằng snapshot của loop3-gen-vanish —
// snapshotGeneratorStore(placedGenerators, prevZone, liveGenerators())
// — để máy phát không biến mất khi đổi quận / teleport. Lúc đó các máy
// phát LIVE của nhân vật cũ vẫn còn trong fxMgr (clearAll chưa chạy),
// nên snapshot ghi chúng TRỞ LẠI vào store vừa dọn sạch, rồi cuối
// loadZone đặt lại chúng ra thế giới. Tức là "dọn store" bị chính
// snapshot rời-quận hoàn tác ngay sau đó. Lỗi chỉ lộ khi chơi mới ở
// CÙNG quận với máy đã đặt (khác quận thì máy nằm lại trong store theo
// zone cũ và hiện lại khi quay lại quận đó).
//
// FIX: loadZone nhận thêm cờ freshStart — nhân vật mới thì BỎ QUA
// snapshot rời-quận (không có gì của người chết được mang sang),
// còn đổi quận / teleport / continue thì snapshot như cũ (loop3).
// Quyết định nằm ở hàm pure này để check script bao phủ được: mọi
// state khác của lượt chơi mới (vết thương/Knox, radio, trader,
// barter, loot book, bẫy, lửa trại, thùng tiếp tế, serum) đã được
// startNewCharacterRun reset về fresh — xem check_newgame3d.mjs,
// phần "fresh-state contract" + wiring tĩnh trên main3d.ts.
//
// Zomboid logic: vanilla "new character" giữ nguyên thế giới, nhưng
// đề bài đợt 6 chốt "chơi mới = thế giới + nhân vật hoàn toàn mới"
// (ngày về 1, không còn save cũ), còn "Tiếp tục" giữ nguyên mọi thứ
// — nên cờ này CHỈ bật ở startNewCharacterRun, không bật ở
// debugTeleport / portal / continue / boot.
import { snapshotGeneratorStore, type PlacedGeneratorSave } from './generator3d';
import { snapshotBarricadeStore, snapshotWallStore, type BarricadeLive, type BarricadeSave, type PlacedWallSave } from './build3d';

/** Chuẩn bị store máy phát khi loadZone vào một quận.
 *  `freshStart` (nhân vật mới): trả về store RỖNG — máy phát của nhân
 *  vật cũ (cả quận đang rời lẫn các quận khác trong store) đều biến
 *  mất cùng nhân vật cũ, không snapshot lại từ fxMgr.
 *  `freshStart === false` (đổi quận / teleport / continue / boot):
 *  snapshot như loop3-gen-vanish — máy phát sống qua đổi quận.
 *  Input không bị mutate (snapshotGeneratorStore cũng không mutate). */
export function prepareGeneratorStoreForLoad(
  store: PlacedGeneratorSave[],
  prevZone: string,
  live: { x: number; z: number; fuel: number }[],
  freshStart: boolean,
): PlacedGeneratorSave[] {
  if (freshStart) return [];
  return snapshotGeneratorStore(store, prevZone, live);
}

/** Chuẩn bị store tường gỗ khi loadZone vào một quận — y hệt máy
 *  phát ở trên (loop7-build, cùng gốc bug loop3-gen-vanish):
 *  `freshStart` (nhân vật mới): trả về store RỖNG — tường của nhân
 *  vật cũ biến mất cùng nhân vật cũ, không snapshot lại từ fxMgr.
 *  `freshStart === false` (đổi quận / teleport / continue / boot):
 *  snapshot như tường/máy phát — tường sống qua đổi quận. */
export function prepareWallStoreForLoad(
  store: PlacedWallSave[],
  prevZone: string,
  live: { x: number; z: number; yaw: number }[],
  freshStart: boolean,
): PlacedWallSave[] {
  if (freshStart) return [];
  return snapshotWallStore(store, prevZone, live);
}

/** Chuẩn bị store ván chắn/cửa khi loadZone vào một quận — y hệt
 *  máy phát/tường ở trên (loop9-barricade-zone, cùng gốc bug
 *  loop3-gen-vanish): `freshStart` (nhân vật mới): trả về store
 *  RỖNG — ván chắn/cửa mở/cửa vỡ của nhân vật cũ biến mất cùng
 *  nhân vật cũ, không snapshot lại từ interiorMgr/zombieAi.
 *  `freshStart === false` (đổi quận / teleport / continue / boot):
 *  snapshot như máy phát/tường — ván chắn sống qua đổi quận. */
export function prepareBarricadeStoreForLoad(
  store: BarricadeSave[],
  prevZone: string,
  live: BarricadeLive[],
  freshStart: boolean,
): BarricadeSave[] {
  if (freshStart) return [];
  return snapshotBarricadeStore(store, prevZone, live);
}
