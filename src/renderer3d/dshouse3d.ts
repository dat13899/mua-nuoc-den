// PROTOTYPE — nhà + nội thất 2D billboard kiểu Don't Starve (?dshouse=1).
// Thành phố vẫn 3D; chỉ MẶT TIỀN nhà và ĐỒ NỘI THẤT được thay bằng ảnh 2D:
//  - Mặt tiền: texture phẳng dán lên mặt trước hộp nhà (nhà vẫn giữ
//    khối 3D, chỉ bỏ chi tiết procedural trên mặt tiền: dải tầng trệt,
//    cửa sổ/cửa 3D mặt phố, biển gắn nhà, ban công, mái hiên). Mái dốc
//    cũng bỏ (dùng mái bằng) để khỏi đè lên mái vẽ trong texture.
//    Ảnh facade là hình chữ nhật đầy, KHÔNG tách nền, kéo giãn theo
//    chiều cao hộp nhà (chấp nhận méo ở prototype).
//  - Nội thất: đồ nội thất đổi sang sprite billboard TRỤ (luôn xoay
//    quanh Y hướng về camera, như cây dstree) — TV, bàn, bếp ga, kệ.
//    Vỏ phòng (tường/sàn/trần 3D) giữ nguyên. Đồ nhỏ trên mặt đồ kê
//    (sách/bát/đèn/cây) trên đồ đã thành sprite thì bỏ, vì sprite đã
//    vẽ sẵn đồ trên mặt + đồ 3D sẽ lơ lửng trước mặt phẳng sprite.
// Mặc định TẮT — game không đổi gì khi không có ?dshouse=1.
//
// Sprite hiện tại là ẢNH AI làm MẪU test (xem ~/workspace/pilot-previews/
// dshouse/): facade downscale 512px, đồ nội thất crop từ 2 ảnh nguyên
// cảnh rồi tách nền bằng PIL (xem process-dshouse2.py). KHÔNG phải art
// cuối — nếu user chốt hướng này, art cuối phải vẽ lại bằng tay/Aseprite
// trước khi merge (xem quy tắc art đứng).
//
// Quy tắc gán mẫu facade (theo tỉ lệ mặt tiền edgeLen/h):
//  - aspect < 0,75 → nhà ống (hẹp/cao, ảnh 512×768, aspect 0,667)
//  - aspect >= 0,75 → biệt thự Pháp (rộng/thấp, ảnh 512×341, aspect 1,501)
// Chỉ áp cho nhà h <= 15m (tòa cao giữ chi tiết 3D để tránh giãn quá đà).
//
// Chưa test: ban đêm (facade/sprite dùng MeshBasicMaterial không ăn
// sáng — ban đêm sẽ phẳng/sáng hơn cảnh) và cây cháy. Việc còn mở.
//
// Node-safe: file này được import bởi cityMesh.ts / interior3d.ts mà
// các check node bundle + chạy bằng node — nên KHÔNG chạm window/
// document/TextureLoader ở top-level; texture chỉ load trong hàm tạo
// (chỉ chạy trong trình duyệt, khi cờ bật).

import * as THREE from 'three';

/** Bật bằng ?dshouse=1 lúc boot. Trong node (check) luôn false. */
export const DSHOUSE_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dshouse') === '1';

/** Chỉ nhà cao <= 15m mới dán facade (98% nhà Hoàng Cầu; tòa cao giữ 3D). */
export const DSHOUSE_MAX_H = 15;

/** Facade dán cách mặt tường 0,08m — ngoài cửa 3D (±0,07m) nên che
 *  được panel cửa khi đóng; cửa mở vào trong nên không va. */
export const DSHOUSE_FACADE_OFF = 0.08;

// ---------------------------------------------------------------- facade

interface DshouseFacadeVariant {
  key: string;
  file: string;
  /** Tỉ lệ rộng/cao của ảnh facade (512px rộng). */
  aspect: number;
}

const FACADE_VARIANTS: DshouseFacadeVariant[] = [
  { key: 'ong', file: 'dshouse-ong.png', aspect: 512 / 768 },
  { key: 'phap', file: 'dshouse-phap.png', aspect: 512 / 341 },
];

/** Ngưỡng aspect mặt tiền: < 0,75 → nhà ống, >= 0,75 → biệt thự Pháp. */
export const DSHOUSE_ASPECT_SPLIT = 0.75;

export function facadeVariantFor(edgeLen: number, h: number): DshouseFacadeVariant {
  return edgeLen / Math.max(h, 0.01) < DSHOUSE_ASPECT_SPLIT
    ? FACADE_VARIANTS[0]
    : FACADE_VARIANTS[1];
}

export interface DshouseFacadeSpot {
  bIdx: number;
  /** Giữa cạnh mặt tiền (mốc cửa — xem CityBand). */
  x: number;
  z: number;
  /** Unit dọc tường / pháp tuyến ngoài của cạnh mặt tiền. */
  ux: number;
  uz: number;
  nx: number;
  nz: number;
  /** Độ dài cạnh mặt tiền (m) — cũng là rộng quad facade. */
  edgeLen: number;
  /** Chiều cao nhà (m) — cũng là cao quad facade. */
  h: number;
}

const facadeTexByKey = new Map<string, THREE.Texture>();

function loadFacadeTextures(): void {
  for (const v of FACADE_VARIANTS) {
    if (!facadeTexByKey.has(v.key)) {
      const tex = new THREE.TextureLoader().load(`/textures/${v.file}`);
      tex.colorSpace = THREE.SRGBColorSpace;
      facadeTexByKey.set(v.key, tex);
    }
  }
}

export interface DshouseFacadeIndex {
  mesh: THREE.InstancedMesh;
  index: number;
  /** Matrix gốc — cutaway restore lại khi ra khỏi nhà. */
  matrix: THREE.Matrix4;
}

/**
 * 2 InstancedMesh (1/mẫu facade), quad 1×1 scale theo (edgeLen, h).
 * Quad đứng yên trên tường (KHÔNG billboard — mặt tiền phải dính tường).
 * Trả về group + map bIdx -> (mesh, index, matrix) để cityMesh cắt
 * facade khi vào nhà (cutaway) giống bldRanges/litRanges.
 */
export function createDshouseFacades(
  spots: DshouseFacadeSpot[],
  byBIdx: Map<number, DshouseFacadeIndex>,
): THREE.Group | null {
  if (spots.length === 0) return null;
  loadFacadeTextures();
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1);
  const dummy = new THREE.Object3D();
  for (const v of FACADE_VARIANTS) {
    const mine = spots.filter((s) => facadeVariantFor(s.edgeLen, s.h).key === v.key);
    if (mine.length === 0) continue;
    const tex = facadeTexByKey.get(v.key);
    if (!tex) continue;
    // Facade là hình chữ nhật đầy (không alpha) — opaque, DoubleSide
    // để khỏi lo winding khi flip scale.x.
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, mine.length);
    mesh.frustumCulled = false;
    mine.forEach((s, i) => {
      // PlaneGeometry mặt +Z; rotation.y = atan2(nx, nz) đưa +Z về
      // pháp tuyến ngoài. Local X sau xoay là (nz, 0, -nx): nếu nó
      // ngược hướng (ux, uz) thì flip scale.x cho texture khỏi mirror.
      const flip = s.nz * s.ux - s.nx * s.uz < 0;
      dummy.position.set(
        s.x + s.nx * DSHOUSE_FACADE_OFF,
        s.h / 2,
        s.z + s.nz * DSHOUSE_FACADE_OFF,
      );
      dummy.rotation.set(0, Math.atan2(s.nx, s.nz), 0);
      dummy.scale.set(flip ? -s.edgeLen : s.edgeLen, s.h, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      byBIdx.set(s.bIdx, { mesh, index: i, matrix: dummy.matrix.clone() });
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

/** Đồ nội thất đã có sprite 2D (map từ Furniture kind). Loại chưa có
 *  sprite thì giữ 3D cũ: bed, fridge, cupboard, wardrobe, counter,
 *  desk, sink. Sofa không có kind trong game nên crop sẵn mà chưa map. */
export const DS_FURN_SPRITES: Record<string, DsFurnSprite> = {
  tv: { file: 'dsfurn-tv.png', aspect: 384 / 512 },
  table: { file: 'dsfurn-table-dining.png', aspect: 512 / 333 },
  stove: { file: 'dsfurn-stove.png', aspect: 399 / 512 },
  shelf: { file: 'dsfurn-shelf.png', aspect: 512 / 285 },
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
  mat.customProgramCacheKey = () => 'dshouse-furn-billboard-v1';
  mat.onBeforeCompile = (shader) => {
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
