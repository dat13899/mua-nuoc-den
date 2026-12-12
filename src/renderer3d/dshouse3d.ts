// PLACEHOLDER (đợt 30): toàn bộ texture tường/decal/nội thất dưới đây là ẢNH AI làm mẫu test tạm — art cuối vẽ lại bằng tay/Aseprite sau, KHÔNG dán art AI vào game làm bản cuối.
// PROTOTYPE — nhà 2D kiểu Don't Starve (mặc định BẬT từ đợt 35,
// user lệnh 2026-12-12: vào là thấy đồ họa mới; ?dshouse=0 mới tắt,
// về nhà 3D cũ), HƯỚNG MỚI (user
// chốt 2026-12-11, thay hướng facade cũ): tường là BỀ MẶT + chi tiết
// là sprite RIÊNG — KHÔNG dán cả ảnh 1 ngôi nhà khác lên tường.
//  - Tường: texture vữa vàng bong tróc NỔI KHỐI, SEAMLESS
//    (dswall-tile-xfade-relief.png + 2 biến thể -v2/-v3, blend chéo
//    ảnh gốc + ảnh roll nửa ô, 512px) lát lên
//    CÁC MẶT hộp nhà thật (cityMesh.ts: wallBuilder riêng, material
//    Lambert ăn sáng, UV phẳng có sẵn của GeomBuilder ~0,35/m, nhân
//    với vertexColors nên mỗi nhà giữ tông tường + AO chân tường).
//    Đợt 31: 3 tile xen kẽ theo hash vị trí nhà (dsWallTileVariant) —
//    nhà kề nhau không trùng tile nên họa tiết không lặp lộ mỗi
//    ~2,9m như khi chỉ có 1 tile; 3 tile cùng tông vàng đất (mean
//    RGB lệch < 6%) nên xen kẽ không lộ đường biên giữa các nhà.
//    Hướng cũ (d5c4d46f) dán ảnh nhà ống/biệt thự Pháp lên mặt trước:
//    ảnh có mái/tầng/tỉ lệ riêng không khớp hộp nhà thật → mặt trắng
//    dán lên hông vàng, 2 tông — user chê đúng, đã gỡ hẳn.
//  - Chi tiết: decal PHẲNG dán sát tường (KHÔNG billboard xoay như
//    cây/nội thất) — cửa sổ, cửa, lan can ban công, biển gỗ — đặt
//    đúng vị trí thật mà game đã tính cho chi tiết 3D cũ.
//    Vật liệu Lambert + alphaTest (ăn sáng như tường, không chói
//    như MeshBasicMaterial). Mái dốc/mái hiên 3D giữ nguyên (không
//    có sprite 2D thay thế); biển tên đường trên cột giữ nguyên.
//  - Nội thất: đồ nội thất đổi sang sprite billboard TRỤ (luôn xoay
//    quanh Y hướng về camera, như cây dstree) — TV, bàn, bếp ga, kệ.
//    Vỏ phòng (tường/sàn/trần 3D) giữ nguyên. Đồ nhỏ trên mặt đồ kê
//    (sách/bát/đèn/cây) trên đồ đã thành sprite thì bỏ, vì sprite đã
//    vẽ sẵn đồ trên mặt + đồ 3D sẽ lơ lửng trước mặt phẳng sprite.
// Mặc định BẬT từ đợt 35 — game luôn dùng tường/decal/nội thất 2D
// trừ khi boot có ?dshouse=0 (opt-out, về nhà 3D cũ).
//
// Sprite hiện tại là ẢNH AI làm MẪU test (xem ~/workspace/pilot-previews/
// dshouse/): tường crop 512px từ ảnh vữa, chi tiết tách nền bằng PIL
// (xem process-dshouse3.py). KHÔNG phải art cuối — nếu user chốt hướng
// này, art cuối phải vẽ lại bằng tay/Aseprite trước khi merge (xem quy
// tắc art đứng).
//
// Chưa test: ban đêm (decal Lambert ăn sáng nên theo cảnh, nhưng chưa
// kiểm mắt) và cây cháy. Việc còn mở.
//
// Node-safe: file này được import bởi cityMesh.ts / interior3d.ts mà
// các check node bundle + chạy bằng node — nên KHÔNG chạm window/
// document/TextureLoader ở top-level; texture chỉ load trong hàm tạo
// (chỉ chạy trong trình duyệt, khi cờ bật).

import * as THREE from 'three';
import { patchDsNightShader } from './dsnight3d';

/** BẬT MẶC ĐỊNH (đợt 35): tường/decal/nội thất 2D luôn bật, chỉ tắt
 *  khi ?dshouse=0 (opt-out, về nhà 3D cũ). Trong node (check) luôn false. */
export const DSHOUSE_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dshouse') !== '0';

/** Chỉ nhà cao <= 15m mới dùng tường 2D (98% nhà Hoàng Cầu; tòa cao giữ 3D). */
export const DSHOUSE_MAX_H = 15;

/** Decal dán cách mặt tường 0,05m — ngoài kính cửa sổ 3D (0,045m) để
 *  khỏi z-fight; cửa sổ 3D đã bỏ nên mặt decal là mặt ngoài cùng. */
export const DSHOUSE_DECAL_OFF = 0.05;

/** Decal cửa: panel cửa đóng nhô tới 0,15m ngoài tường (panel dày
 *  0,14m, tâm 0,08m — interior3d.ts refreshNearbyDoors) nên decal cửa
 *  phải ở 0,16m mới che được panel khi đóng. Khi cửa mở, panel xoay
 *  vào trong còn decal vẫn ở đó — lệch prototype, chấp nhận (facade
 *  cũ cũng vậy); ván chắn (0,22m) vẫn hiện trước decal. */
export const DSHOUSE_DOOR_DECAL_OFF = 0.16;

// ---------------------------------------------------------------- tường

/** 3 tile tường xen kẽ (đợt 31): gốc + 2 biến thể, cùng phong cách
 *  vữa vàng bong tróc nổi khối + cùng phương pháp seamless xfade
 *  (xem ~/workspace/make-xfade-tile.py). Mỗi tile khác rõ 2 tile kia
 *  ở vị trí mảng bong/nứt, cùng tông vàng đất để xen kẽ không lộ. */
export const DS_WALL_TILE_FILES = [
  'dswall-tile-xfade-relief.png',
  'dswall-tile-xfade-relief-v2.png',
  'dswall-tile-xfade-relief-v3.png',
] as const;

/** Biến thể tile của 1 nhà — hash giả-ngẫu nhiên deterministic theo
 *  bIdx (cùng công thức sin-hash như hash01 trong cityMesh.ts, để
 *  check node tính lại được mà không import cityMesh): 3 giá trị
 *  phân bổ gần đều, nhà kề nhau (bIdx liên tiếp) gần như không bao
 *  giờ trùng tile — xem check_dsgraphics3d.mjs pin tỉ lệ phân bổ +
 *  tỉ lệ nhà kề khác tile. */
export function dsWallTileVariant(bIdx: number): number {
  const x = Math.sin(bIdx * 127.1 + 311.7) * 43758.5453123;
  const f = x - Math.floor(x);
  return Math.min(DS_WALL_TILE_FILES.length - 1, Math.floor(f * DS_WALL_TILE_FILES.length));
}

/** Texture vữa tường lát lên các mặt hộp nhà (xem cityMesh wallBuilder).
 *  RepeatWrapping để UV phẳng ~0,35/m của GeomBuilder lát lại mỗi
 *  ~2,9m; SRGB như texture khác. Node-safe: trả null khi không có
 *  window (check node). */
export function loadDshouseWallTexture(variant = 0): THREE.Texture | null {
  if (typeof window === 'undefined') return null;
  const file = DS_WALL_TILE_FILES[
    Math.min(Math.max(0, Math.floor(variant)), DS_WALL_TILE_FILES.length - 1)
  ];
  const tex = new THREE.TextureLoader().load(`/textures/${file}`);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// ------------------------------------------------------- decal chi tiết

export type DshouseDecalKind = 'win' | 'door' | 'railing' | 'sign';

interface DsDecalDef {
  file: string;
  /** Tỉ lệ rộng/cao đo từ PNG đã trim (xem process-dshouse3.py). */
  aspect: number;
}

/** Sprite chi tiết tường (đo từ PNG đã trim): cửa sổ 499×512,
 *  cửa 433×512, lan can 640×168, biển 422×325.
 *  Đợt 31: cửa sổ là bản v2 tương phản cao (chớp xanh teal đậm +
 *  khung gỗ sáng hơn, xử lý từ dswall-win.png bằng PIL — xem
 *  ~/workspace/make-win-v2.py) để đọc được ở 40m; cùng canvas
 *  499×512 nên aspect không đổi.
 *  Đợt 35: đã thử v3 (chớp đậm hơn + khung sáng hơn + kính tối
 *  hơn + viền kem 3px — xem ~/workspace/make-win-v3.py) nhưng
 *  mắt nhìn ở 40m không khác v2: cửa sổ chỉ ~18px cao, viền
 *  <1px nên mọi cách tăng tương phản đều chìm trong downsample
 *  — KẾT LUẬN giới hạn pixel, giữ v2, không đổi art.
 *  Đợt 37 việc 1: lan can + biển là bản ai-v2 đã duyệt (nền trong
 *  thật, hết dải vàng đục của bản cũ); biển cao gấp đôi (422×325,
 *  thêm giá treo dây thừng trên tấm gỗ) nên aspect 422/325 và
 *  khung biển trong cityMesh nâng 0,75m -> 1,0m cho đủ chỗ —
 *  giữ nguyên ảnh, không cắt giá treo (ít phá tỉ lệ nhất).
 *  Lan can mới rộng hơn (640×168) nhưng dsRailingDecalSize vẫn
 *  kéo theo rộng ban công + cao 0,9m nên aspect chỉ để ghi chú. */
export const DS_DECAL_DEFS: Record<DshouseDecalKind, DsDecalDef> = {
  win: { file: 'dswall-win-v2.png', aspect: 499 / 512 },
  door: { file: 'dswall-door.png', aspect: 433 / 512 },
  railing: { file: 'dswall-railing.png', aspect: 640 / 168 },
  sign: { file: 'dswall-sign.png', aspect: 422 / 325 },
};

/** Cửa sổ: cao = cao cửa thật (1,25m), rộng = cao × aspect — cánh
 *  chớp mở xòe ra 2 bên khung cửa, đúng như chớp thật trên tường. */
export function dsWinDecalSize(winH: number): { w: number; h: number } {
  return { w: winH * DS_DECAL_DEFS.win.aspect, h: winH };
}

/** Cửa: cao = cao cửa thật (2,5m, chân đúng mặt đất nên bậc đá trong
 *  sprite chạm đất), rộng = cao × aspect — khung vữa xòe 2 bên cửa. */
export function dsDoorDecalSize(doorH: number): { w: number; h: number } {
  return { w: doorH * DS_DECAL_DEFS.door.aspect, h: doorH };
}

/** Lan can: rộng = rộng ban công, cao 0,9m (kích thước lan can 3D cũ)
 *  — sprite dải cuộn bị kéo ngang theo rộng ban công, chấp nhận ở
 *  prototype (chi tiết cuộn nhỏ, ở cự ly chơi chỉ đọc ra dải lan can). */
export function dsRailingDecalSize(balconyW: number): { w: number; h: number } {
  return { w: balconyW, h: 0.9 };
}

/** Biển: vừa khít trong khung biển 3D cũ (w×h), giữ đúng tỉ lệ ảnh. */
export function dsSignDecalSize(sgW: number, sgH: number): { w: number; h: number } {
  const h = Math.min(sgH, sgW / DS_DECAL_DEFS.sign.aspect);
  return { w: h * DS_DECAL_DEFS.sign.aspect, h };
}

/** Biển ai-v2 (đợt 37): giá treo dây thừng chiếm ~28% chiều cao trên
 *  của ảnh (đo từ alpha: hàng 0..~90/325 chỉ có thanh treo + dây,
 *  tấm gỗ bắt đầu ~y=90), tấm gỗ chiếm ~72% dưới. Chữ biển trong
 *  DS mode chỉ đặt trên tấm gỗ để không đè lên dây treo. */
export const DS_SIGN_BOARD_TOP_FRAC = 90 / 325;

/** Khung chữ biển DS: rộng = khung biển cũ (giữ cỡ chữ như cũ —
 *  tên dài nhất "CƠM BÌNH DÂN" ~45% mặt biển nên vẫn nằm gọn trên
 *  tấm gỗ 1,30m), cao = 72% decal (phần tấm gỗ), tâm hạ xuống giữa
 *  tấm gỗ (dy âm). */
export function dsSignTextRect(sgW: number, sgH: number): { w: number; h: number; dy: number } {
  const d = dsSignDecalSize(sgW, sgH);
  return { w: sgW, h: d.h * (1 - DS_SIGN_BOARD_TOP_FRAC), dy: (-d.h * DS_SIGN_BOARD_TOP_FRAC) / 2 };
}

export interface DshouseDecalSpot {
  bIdx: number;
  kind: DshouseDecalKind;
  /** Tâm quad (mặt tường + offset dọc pháp tuyến — xem off). */
  x: number; y: number; z: number;
  /** Unit dọc tường / pháp tuyến ngoài. */
  ux: number; uz: number;
  nx: number; nz: number;
  /** Kích thước quad (m). */
  w: number; h: number;
  /** Khoảng cách từ mặt tường (m). */
  off: number;
}

export interface DshouseDecalIndex {
  mesh: THREE.InstancedMesh;
  index: number;
  /** Matrix gốc — cutaway restore lại khi ra khỏi nhà. */
  matrix: THREE.Matrix4;
}

const decalTexByKind = new Map<string, THREE.Texture>();

function loadDecalTextures(): void {
  for (const k of Object.keys(DS_DECAL_DEFS) as DshouseDecalKind[]) {
    if (!decalTexByKind.has(k)) {
      const tex = new THREE.TextureLoader().load(`/textures/${DS_DECAL_DEFS[k].file}`);
      tex.colorSpace = THREE.SRGBColorSpace;
      decalTexByKind.set(k, tex);
    }
  }
}

/**
 * Decal phẳng dán sát tường: 1 InstancedMesh/loại sprite, quad 1×1
 * scale theo (w, h), đứng yên trên tường (KHÔNG billboard — chi tiết
 * phải dính tường). Vật liệu Lambert + alphaTest (ăn sáng như tường,
 * không chói như MeshBasicMaterial). Trả về group + map bIdx ->
 * [(mesh, index, matrix)] để cityMesh cắt khi vào nhà (cutaway).
 */
export function createDshouseDecals(
  spots: DshouseDecalSpot[],
  byBIdx: Map<number, DshouseDecalIndex[]>,
): THREE.Group | null {
  if (spots.length === 0) return null;
  loadDecalTextures();
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1);
  const dummy = new THREE.Object3D();
  for (const k of Object.keys(DS_DECAL_DEFS) as DshouseDecalKind[]) {
    const mine = spots.filter((s) => s.kind === k);
    if (mine.length === 0) continue;
    const tex = decalTexByKind.get(k);
    if (!tex) continue;
    // Decal có alpha (nền đã tách) — alphaTest 0.5, không transparent.
    // DoubleSide để khỏi lo winding khi flip scale.x.
    const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, mine.length);
    mesh.frustumCulled = false;
    mine.forEach((s, i) => {
      // PlaneGeometry mặt +Z; rotation.y = atan2(nx, nz) đưa +Z về
      // pháp tuyến ngoài. Local X sau xoay là (nz, 0, -nx): nếu nó
      // ngược hướng (ux, uz) thì flip scale.x cho texture khỏi mirror.
      const flip = s.nz * s.ux - s.nx * s.uz < 0;
      dummy.position.set(s.x + s.nx * s.off, s.y, s.z + s.nz * s.off);
      dummy.rotation.set(0, Math.atan2(s.nx, s.nz), 0);
      dummy.scale.set(flip ? -s.w : s.w, s.h, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const entry: DshouseDecalIndex = { mesh, index: i, matrix: dummy.matrix.clone() };
      const list = byBIdx.get(s.bIdx);
      if (list) list.push(entry);
      else byBIdx.set(s.bIdx, [entry]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  return group;
}

// ------------------------------------------------------- nội thất (sprite)

interface DsFurnSprite {
  file: string;
  /** Tỉ lệ rộng/cao đo từ PNG đã trim (xem process-dshouse2.py). */
  aspect: number;
}

/** Đồ nội thất đã có sprite 2D (map từ Furniture kind). Đợt 40: đủ
 *  11/11 kind (tv/table/stove/shelf đợt 38 + bed/fridge/cupboard/
 *  wardrobe/counter/desk/sink đợt 40) — không còn kind nào giữ hộp 3D.
 *  Sofa không có kind trong game nên crop sẵn mà chưa map. */
export const DS_FURN_SPRITES: Record<string, DsFurnSprite> = {
  tv: { file: 'dsfurn-tv.png', aspect: 384 / 512 },
  table: { file: 'dsfurn-table-dining.png', aspect: 512 / 333 },
  stove: { file: 'dsfurn-stove.png', aspect: 399 / 512 },
  shelf: { file: 'dsfurn-shelf.png', aspect: 512 / 285 },
  // Đợt 40 — 7 món đã duyệt 2026-12-12 17:35 (aspect đo từ PNG đã trim).
  bed: { file: 'dsfurn-bed-ai-v2.png', aspect: 512 / 312 },
  fridge: { file: 'dsfurn-fridge-ai-v2.png', aspect: 208 / 512 },
  cupboard: { file: 'dsfurn-cupboard-ai-v2.png', aspect: 203 / 512 },
  wardrobe: { file: 'dsfurn-wardrobe-ai-v2.png', aspect: 270 / 512 },
  counter: { file: 'dsfurn-counter-ai-v2.png', aspect: 512 / 271 },
  desk: { file: 'dsfurn-desk-ai-v2.png', aspect: 512 / 367 },
  sink: { file: 'dsfurn-sink-ai-v2.png', aspect: 277 / 512 },
};

export const DS_FURN_SPRITE_KINDS = new Set(Object.keys(DS_FURN_SPRITES));

/**
 * Kích thước sprite (m) theo đồ thật:
 *  - tv/table/stove: cao = chiều cao đồ thật (FURN_HEIGHT), rộng =
 *    cao × aspect — gần đúng bề rộng thật (TV 0,86m so với 1,2m).
 *  - shelf: sprite là kệ treo tường (rộng >> cao) nên scale theo
 *    BỀ RỘNG đồ thật (f.w), cao = rộng / aspect — scale theo cao
 *    sẽ thành kệ rộng ~3m, đè lên đồ bên cạnh.
 */
export function dsFurnSpriteSize(
  kind: string,
  f: { w: number; h: number },
  furnHeight: number,
): { w: number; h: number } {
  const s = DS_FURN_SPRITES[kind];
  if (!s) return { w: f.w, h: furnHeight };
  if (kind === 'shelf') {
    // Bề rộng = cạnh DÀI của đồ (generator xoay kệ theo tường nên
    // f.w/f.h hoán đổi: kệ 1,5m có thể là w=0,5/h=1,5 — dùng f.w sẽ
    // thành sprite 0,5×0,28m gần như tàng hình).
    const w = Math.max(f.w, f.h, 0.6);
    return { w, h: w / s.aspect };
  }
  const h = furnHeight;
  return { w: h * s.aspect, h };
}

const furnTexByKind = new Map<string, THREE.Texture>();

function loadFurnTexture(kind: string): THREE.Texture | null {
  const s = DS_FURN_SPRITES[kind];
  if (!s) return null;
  let tex = furnTexByKind.get(kind);
  if (!tex) {
    tex = new THREE.TextureLoader().load(`/textures/${s.file}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    furnTexByKind.set(kind, tex);
  }
  return tex;
}

/**
 * Billboard trụ qua onBeforeCompile trên MeshBasicMaterial — giống hệ
 * dstree (dstree3d.ts) nhưng đọc vị trí từ modelMatrix của Mesh thường
 * (đồ nội thất nằm trong group nội thất, không phải InstancedMesh) và
 * KHÔNG sway (đồ đạc đứng yên). Quad gốc PlaneGeometry(1,1) dời
 * y∈[0,1] nên mesh position = chân đồ (mặt sàn), scale (w,h,1) cho ra
 * đúng kích thước mét. alphaTest 0.5 (không dùng transparent).
 * Material tạo mới mỗi sprite (texture share) để màu "đã lục" của từng
 * món không lan sang món khác cùng loại.
 */
function makeFurnBillboardMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 });
  mat.customProgramCacheKey = () => 'dshouse-furn-billboard-v2'; // đợt 36: gradient tối về gốc ban đêm qua dsnight (vDsNightY)
  mat.onBeforeCompile = (shader) => {
    // Đợt 30 dsnight: tint theo giờ (đêm về ~0,335 xám) — xem dsnight3d.ts.
    patchDsNightShader(shader);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      [
        'vec3 ipos = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);',
        'vec3 iscale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));',
        'vec3 toCam = cameraPosition - ipos;',
        'toCam.y = 0.0;',
        'float hLen = length(toCam);',
        // Như dstree: mặt trước (+Z local) phải hướng VỀ camera thì
        // FrontSide mới không cull — rightV = (tz, 0, -tx).
        'vec3 rightV = hLen > 0.001 ? vec3(toCam.z / hLen, 0.0, -toCam.x / hLen) : vec3(1.0, 0.0, 0.0);',
        'vec3 wp3 = ipos + rightV * (position.x * iscale.x) + vec3(0.0, position.y * iscale.y, 0.0);',
        'vec4 mvPosition = viewMatrix * vec4(wp3, 1.0);',
        'gl_Position = projectionMatrix * mvPosition;',
      ].join('\n'),
    );
  };
  return mat;
}

const furnGeo: THREE.PlaneGeometry | null =
  typeof window === 'undefined' ? null : new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

/** Sprite billboard cho 1 món đồ nội thất. Caller đặt position = chân đồ. */
export function createDsFurnSprite(kind: string, w: number, h: number): THREE.Mesh | null {
  const tex = loadFurnTexture(kind);
  if (!tex || !furnGeo) return null;
  const mesh = new THREE.Mesh(furnGeo, makeFurnBillboardMaterial(tex));
  mesh.scale.set(w, h, 1);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // Đánh dấu để markFurnitureSearched/Unsearched tint đúng kiểu
  // (sprite: trắng/xám, không có emissive như MeshLambertMaterial).
  mesh.userData.dsSprite = true;
  return mesh;
}
