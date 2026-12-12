// PLACEHOLDER (đợt 37): toàn bộ texture thú/zombie dưới đây là ẢNH AI
// làm mẫu test tạm — art cuối vẽ lại bằng tay/Aseprite sau, KHÔNG dán
// art AI vào game làm bản cuối (quy tắc art đứng; lệnh user 2026-12-12
// cho phép đưa ảnh đã duyệt vào game làm prototype).
// PROTOTYPE — thú hoang + zombie 2D billboard kiểu Don't Starve, sau cờ
// mới `?dsanimal=1`, MẶC ĐỊNH TẮT (game mặc định không đổi).
// Billboard TRỤ (xoay quanh Y, hướng về camera) như cây dstree3d.ts —
// CHƯA làm 8 hướng. Kết luận facing xem báo cáo đợt 37 việc 2.
//
// Art đã duyệt (đợt 36, user duyệt hết 09:35 2026-12-12), tách nền bằng
// PIL, xử lý ở ~/workspace/pilot-previews/dsanimal37/process-dsanimal37.py:
// - decontaminate/bleed màu mép (bug user báo 09:42, viền trắng quanh
//   sprite cây): RGB pixel chưa đủ đục lấy theo pixel đặc gần nhất,
//   khôi phục alpha vùng art trắng bị mờ trong thân, xóa quầng trắng mờ
//   xa thân — đo sau xử lý: pixel trắng-ria (alpha 1–254, RGB>200) còn
//   151–709/file, trong đó chỉ 67–109 pixel có alpha ≥128 (qua được
//   alphaTest 0,5), trung vị alpha ~24 — không còn viền trắng thấy được
//   (composite lên nền tối đã nhìn bằng mắt, xem dsanimal37-check-*.png).
// - dsanimal-rabbit.png (thỏ đứng, góc 3/4, đã duyệt), aspect 1,036
// - dsanimal-rabbit-sleep.png (thỏ ngủ cuộn tròn), aspect 1,147
// - dsanimal-deer.png (hươu đứng profile phải, sừng/mắt to, đã duyệt),
//   aspect 0,464
// - dsanimal-deer-graze.png (hươu gặm cỏ; cụm hoa thừa dưới mõm đã CẮT
//   khi xử lý texture — mõm mất ~2px mép dưới ở tỉ lệ game), aspect 1,374
// - dsanimal-zombie.png (zombie profile trái, tay vuốt + bàn chân vuốt,
//   đã duyệt), aspect 0,513
// Đợt 38 việc 1 — zombie 4 HƯỚNG (user duyệt 12:04 2026-12-12, KHÔNG
// làm 8 hướng): trước/sau/trái/phải, chọn texture theo góc giữa hướng
// zombie đối mặt và hướng tới camera (dsZombieDirFor). Profile PHẢI =
// lật ngang profile trái (PIL, miễn phí); TRƯỚC/SAU là ảnh mới cùng
// nhân vật/phong cách với profile đã duyệt, đã tách nền + bleed mép
// (xem process-dsanimal38.py): white-fringe sau bleed — trước 72,
// sau 56, phải 162 (trái cũ 151; whiteVis alpha≥128: 46/42/72/67 —
// cùng bậc với art đã duyệt đợt 37, không còn viền trắng thấy được).
// 4 InstancedMesh riêng (mỗi hướng 1 texture — InstancedMesh chỉ có
// 1 map) nên +3 draw call khi cờ bật (tổng zombie DS: 4); tên mesh
// `dsanimal-zombie-<hướng>`, autotest cộng gộp khi đếm.
// Flash trắng khi trúng đòn (đợt 37 thiếu): instanceColor 2,5× khi
// hitFlash>0 (ACES nén về gần trắng, tương phản rõ với màu thường 1×),
// trả về 1× khi hết flash — xem setDsZombieFlash.
// Blob shadow cho thú DS (thú DS đợt 37 chưa có — mesh 3D bị giấu nên
// mất cả bóng thật): 1 InstancedMesh đĩa tròn chung cho mọi thú billboard
// (xem createDsAnimalBlobMesh), caller ghi theo slot thú sống.
// Đợt 39 việc duy nhất — hươu NGỦ + XÁC thú/zombie 2D (user duyệt hết
// 14:25 2026-12-12, "Duyệt hết, đưa vào game luôn đi"): hươu ngủ thay
// nhánh 3D roll π/2 ở world3d.ts; xác thú theo c.kind ở vòng carcass
// (hươu con dùng texture hươu thu nhỏ 0,55× như hươu con đứng); xác
// zombie lục được thay hộp+cầu ở main3d.ts (refreshCorpseVisuals) +
// xác slot chưa chôn (ZSLOT_CORPSE) cũng vẽ billboard cho nhất quán DS.
// 4 texture mới đã tách nền PIL + bleed mép bằng
// scripts/ds-texture-process.py (chạy lại trên file repo: 0 pixel đổi —
// process-sleep.py đợt 38 đã solidify y hệt; số trắng-ria còn lại là
// màu art thật: răng trắng / mắt nhạt / lông bụng kem — composite nền
// tối đã nhìn bằng mắt, không quầng trắng): hươu ngủ whiteF 582 /
// whiteVis 197; xác hươu 275 / 116; xác thỏ 1210 / 314 (kém nhất,
// phần lớn là lông bụng kem + răng trắng); xác zombie 395 / 366
// (chủ yếu răng trắng trong art, chỉ 4 pixel ở ria ngoài).
// Blob shadow dưới xác/ngủ: dùng chung dsAnimalBlobMesh (world3d) +
// blob riêng cho xác zombie lục được (main3d) — khỏi "lơ lửng".
//
// Chiều cao (mét, khớp bounding box 3D cũ — xem world3d.ts):
// - thỏ đứng 0,55 (silhouette cũ: đỉnh tai ~0,58); thỏ ngủ 0,32 (nằm
//   cuộn, cao ~đường kính thân 0,34); hươu đứng 1,50 (silhouette cũ
//   1,27 — art vẽ sừng/cổ dài kiểu DS nên lấy 1,50 cho khỏi lùn, mắt
//   kiểm chứng); hươu gặm cỏ 1,05 (lưng ~1,0); hươu con 0,80;
//   zombie 1,80 (thân 3D cũ ~1,75).
// - Đợt 39: hươu ngủ 0,95 (nằm cuộn, art cao ~thân + sừng dựng — sừng
//   vẫn dựng trong khi đầu gác đất, đã duyệt, chỉ gượng nếu soi kỹ);
//   xác hươu 0,60 (thân nằm + vũng máu, hộp xác 3D cũ dài 1,7m thì
//   billboard rộng 0,60×1,913 ≈ 1,15m — hơi ngắn hơn hộp cũ nhưng
//   khớp art, mắt kiểm chứng); xác thỏ 0,25 (hộp xác 3D cũ ~0,3m);
//   xác zombie 0,65 (hộp xác lục được cũ 1,7×0,6m thì billboard rộng
//   0,65×2,322 ≈ 1,51m — hơi ngắn hơn hộp cũ nhưng khớp art).
//   Hươu con ngủ/xác dùng texture hươu thu nhỏ 0,55× (0,52m / 0,33m).
//
// Node-safe: như dstree3d.ts — không chạm window/document/TextureLoader
// ở top-level; texture chỉ load trong createDsAnimalMesh (chỉ chạy trong
// trình duyệt, khi cờ bật).

import * as THREE from 'three';
import { patchDsNightShader } from './dsnight3d';

/** PROTOTYPE đợt 37: thú/zombie 2D chỉ bật khi `?dsanimal=1` (opt-in,
 *  mặc định TẮT — game mặc định không đổi). Trong node (check) luôn false. */
export const DSANIMAL_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dsanimal') === '1';

/** Chiều cao billboard (m) theo mẫu — xem header. */
export const DS_ANIMAL_HEIGHT = {
  rabbit: 0.55,
  rabbitSleep: 0.32,
  deer: 1.5,
  deerGraze: 1.05,
  deerSleep: 0.95,
  deerCorpse: 0.6,
  rabbitCorpse: 0.25,
  fawn: 0.8,
  zombie: 1.8,
  zombieCorpse: 0.65,
} as const;

/** Tỉ lệ rộng/cao đo từ PNG đã xử lý (bbox alpha>30, xem
 *  process-dsanimal37.py — sau bước bleed/khôi phục alpha đợt 37 việc
 *  2 bổ sung, bbox khớp art thật hơn bản tách nền gốc). */
export const DS_ANIMAL_ASPECT = {
  rabbit: 1.036,
  rabbitSleep: 1.147,
  deer: 0.464,
  deerGraze: 1.374,
  deerSleep: 1.14,
  deerCorpse: 1.913,
  rabbitCorpse: 1.279,
  fawn: 0.464, // hươu con dùng texture hươu đứng
  zombie: 0.513,
  zombieCorpse: 2.322,
} as const;

export type DsAnimalKey = keyof typeof DS_ANIMAL_HEIGHT;

/** Đợt 38: 4 hướng zombie — 'left' là profile trái đã duyệt đợt 36,
 *  'right' = lật ngang ảnh đó, 'front'/'back' là ảnh mới đợt 38. */
export type DsZombieDir = 'front' | 'back' | 'left' | 'right';

/** Tỉ lệ rộng/cao đo từ PNG đã xử lý (bbox alpha>30, xem
 *  process-dsanimal38.py): trước 0,467 / sau 0,369 / trái = phải 0,513. */
export const DS_ZOMBIE_ASPECT: Record<DsZombieDir, number> = {
  front: 0.467,
  back: 0.369,
  left: 0.513,
  right: 0.513,
} as const;

const DS_ZOMBIE_FILE: Record<DsZombieDir, string> = {
  front: 'dsanimal-zombie-front.png',
  back: 'dsanimal-zombie-back.png',
  left: 'dsanimal-zombie.png',
  right: 'dsanimal-zombie-right.png',
};

/**
 * Đợt 38: zombie hiện texture nào = phía nào của zombie hướng về
 * camera. `yaw` = hướng zombie đối mặt (atan2(vx, vz) như mesh 3D cũ);
 * (camX, camZ) = vị trí camera. Góc tới camera trong ±45° của hướng
 * đối mặt → 'front'; quá 135° → 'back'; còn lại là bên trái/phải
 * (dấu cross F×C: >0 → camera ở bên trái zombie → texture 'left').
 * Pure (không chạm window/THREE) nên check node test trực tiếp được.
 */
export function dsZombieDirFor(
  yaw: number,
  zx: number,
  zz: number,
  camX: number,
  camZ: number,
): DsZombieDir {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let cx = camX - zx, cz = camZ - zz;
  const len = Math.hypot(cx, cz) || 1;
  cx /= len; cz /= len;
  const dot = fx * cx + fz * cz;
  const COS45 = Math.SQRT1_2; // cos(π/4) ≈ 0,707
  if (dot > COS45) return 'front';
  if (dot < -COS45) return 'back';
  // Camera ở bên hông: cross_y(F×C) = fz*cx − fx*cz > 0 → bên trái.
  return fz * cx - fx * cz > 0 ? 'left' : 'right';
}

/** 4 InstancedMesh billboard zombie (mỗi hướng 1 texture), null khi cờ tắt. */
export type DsZombieMeshes = Record<DsZombieDir, THREE.InstancedMesh>;

const DS_ANIMAL_FILE: Record<DsAnimalKey, string> = {
  rabbit: 'dsanimal-rabbit.png',
  rabbitSleep: 'dsanimal-rabbit-sleep.png',
  deer: 'dsanimal-deer.png',
  deerGraze: 'dsanimal-deer-graze.png',
  deerSleep: 'dsanimal-deer-sleep.png',
  deerCorpse: 'dsanimal-deer-corpse.png',
  rabbitCorpse: 'dsanimal-rabbit-corpse.png',
  fawn: 'dsanimal-deer.png',
  zombie: 'dsanimal-zombie.png',
  zombieCorpse: 'dsanimal-zombie-corpse.png',
};

const texByKey = new Map<string, THREE.Texture>();

function loadDsAnimalTexture(key: DsAnimalKey): THREE.Texture {
  let tex = texByKey.get(key);
  if (!tex) {
    tex = new THREE.TextureLoader().load(`/textures/${DS_ANIMAL_FILE[key]}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    texByKey.set(key, tex);
  }
  return tex;
}

/** Đợt 38: texture zombie theo hướng (cache riêng theo tên file). */
function loadDsZombieTexture(dir: DsZombieDir): THREE.Texture {
  const file = DS_ZOMBIE_FILE[dir];
  let tex = texByKey.get(file);
  if (!tex) {
    tex = new THREE.TextureLoader().load(`/textures/${file}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    texByKey.set(file, tex);
  }
  return tex;
}

/**
 * Billboard trụ qua onBeforeCompile trên MeshBasicMaterial — cùng pattern
 * dstree3d.ts (bỏ cổng nằm phẳng flatF của cây: thú/zombie luôn đứng
 * thẳng; ở góc dốc chúng xẹp như cây đợt 32 — chấp nhận ở prototype,
 * xem kết luận facing). Quad gốc PlaneGeometry(1,1) dời y∈[0,1] nên
 * instance scale (w,h,1) cho ra đúng kích thước mét; vị trí + scale lấy
 * từ instanceMatrix (yaw/pitch/roll của instance BỊ BỎ QUA — pose thể
 * hiện bằng cách chọn texture: gặm cỏ / ngủ, không xoay quad).
 * Sway nhẹ ±0,03 rad (nhỏ hơn cây ±0,05: thú không đung đưa như cây).
 * alphaTest 0.5 (không dùng transparent → tránh lỗi sort),
 * frustumCulled = false (bài học đợt 21/22: boundingSphere của
 * InstancedMesh bị cache rồi cull sai). Tint đêm qua dsnight3d.ts
 * (patchDsNightShader) — thú/zombie tối ban đêm như cây, không sáng
 * như giấy dán.
 */
function makeDsAnimalMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 });
  mat.customProgramCacheKey = () => 'dsanimal-billboard-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    patchDsNightShader(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <project_vertex>',
        [
          'vec3 ipos = vec3(0.0);',
          'vec3 iscale = vec3(1.0);',
          '#ifdef USE_INSTANCING',
          '  ipos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);',
          '  iscale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));',
          '#endif',
          'vec3 toCamFull = cameraPosition - ipos;',
          'vec3 toCam = vec3(toCamFull.x, 0.0, toCamFull.z);',
          'float hLen = length(toCam);',
          // Mặt trước quad (+Z local) hướng VỀ camera thì FrontSide mới
          // không cull — cùng dấu với dstree (rightV = (tz, 0, -tx)).
          'vec3 rightV = hLen > 0.001 ? vec3(toCam.z / hLen, 0.0, -toCam.x / hLen) : vec3(1.0, 0.0, 0.0);',
          // Sway: nghiêng ~±0,03 rad, biên độ tăng theo chiều cao, pha
          // lệch theo vị trí để thú không đung đưa đồng bộ.
          'float sway = sin(uTime * 0.9 + ipos.x * 0.35 + ipos.z * 0.27) * 0.03 * (position.y * iscale.y);',
          'vec3 wp3 = ipos + rightV * (position.x * iscale.x + sway) + vec3(0.0, 1.0, 0.0) * (position.y * iscale.y);',
          'vec4 mvPosition = viewMatrix * vec4(wp3, 1.0);',
          'gl_Position = projectionMatrix * mvPosition;',
        ].join('\n'),
      );
    (mat.userData as { shader?: typeof shader }).shader = shader;
  };
  mat.onBeforeRender = () => {
    const sh = (mat.userData as { shader?: { uniforms: { uTime: { value: number } } } }).shader;
    if (sh) sh.uniforms.uTime.value = performance.now() / 1000;
  };
  return mat;
}

/**
 * 1 InstancedMesh billboard cho 1 mẫu (caller giữ + ghi matrix mỗi
 * frame như mesh thú 3D cũ). Tên mesh `dsanimal-<key>` để autotest đếm.
 * Trả null khi cờ tắt (caller giữ mesh 3D cũ).
 */
export function createDsAnimalMesh(key: DsAnimalKey, count: number): THREE.InstancedMesh | null {
  if (!DSANIMAL_ENABLED || count <= 0) return null;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0); // y ∈ [0,1]: gốc quad tại mặt đất
  const mesh = new THREE.InstancedMesh(geo, makeDsAnimalMaterial(loadDsAnimalTexture(key)), count);
  mesh.frustumCulled = false;
  mesh.name = `dsanimal-${key}`;
  return mesh;
}

/** Đợt 38: 1 InstancedMesh billboard cho MỖI hướng zombie (4 mesh, 4
 *  draw call khi cờ bật — InstancedMesh chỉ mang 1 map nên không gộp
 *  4 texture vào 1 mesh được). Trả null khi cờ tắt (caller giữ zombie
 *  3D cũ). Ghi sẵn instanceColor trắng cho mọi slot để flash đổi màu
 *  được ngay từ frame đầu (buffer instanceColor phải tồn tại trước
 *  lần render đầu, kẻo program biên dịch thiếu USE_INSTANCING_COLOR). */
export function createDsZombieMeshes(count: number): DsZombieMeshes | null {
  if (!DSANIMAL_ENABLED || count <= 0) return null;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0); // y ∈ [0,1]: gốc quad tại mặt đất
  const meshes = {} as DsZombieMeshes;
  (Object.keys(DS_ZOMBIE_FILE) as DsZombieDir[]).forEach((dir) => {
    const mesh = new THREE.InstancedMesh(geo, makeDsAnimalMaterial(loadDsZombieTexture(dir)), count);
    mesh.frustumCulled = false;
    mesh.name = `dsanimal-zombie-${dir}`;
    for (let i = 0; i < count; i++) mesh.setColorAt(i, WHITE);
    mesh.instanceColor!.needsUpdate = true;
    meshes[dir] = mesh;
  });
  return meshes;
}

const WHITE = new THREE.Color(1, 1, 1);
/** Đợt 38: màu flash — 2,5× trắng, ACES nén về gần trắng (tương phản
 *  rõ với màu thường 1× trên cùng texture). */
const FLASH = new THREE.Color(2.5, 2.5, 2.5);

/**
 * Đợt 38: ghi 1 instance zombie theo hướng `dir` — chỉ mesh của hướng
 * đó hiện, 3 mesh còn lại giấu slot này (mỗi zombie chỉ vẽ 1 lần).
 * Rộng = cao × aspect của hướng đó (trước/sau hẹp hơn profile).
 */
export function setDsZombieInstance(
  meshes: DsZombieMeshes,
  i: number,
  dir: DsZombieDir,
  x: number,
  z: number,
  yOff = 0,
  heightOverride?: number,
): void {
  const h = heightOverride ?? DS_ANIMAL_HEIGHT.zombie;
  (Object.keys(meshes) as DsZombieDir[]).forEach((d) => {
    if (d === dir) {
      dsDummy.position.set(x, yOff, z);
      dsDummy.rotation.set(0, 0, 0);
      dsDummy.scale.set(h * DS_ZOMBIE_ASPECT[d], h, 1);
    } else {
      dsDummy.position.set(0, -50, 0);
      dsDummy.rotation.set(0, 0, 0);
      dsDummy.scale.setScalar(0.01);
    }
    dsDummy.updateMatrix();
    meshes[d].setMatrixAt(i, dsDummy.matrix);
  });
}

/** Đợt 38: giấu 1 slot zombie ở cả 4 mesh hướng. */
export function hideDsZombieInstance(meshes: DsZombieMeshes, i: number): void {
  (Object.values(meshes) as THREE.InstancedMesh[]).forEach((m) => hideDsAnimalInstance(m, i));
}

/**
 * Đợt 38: flash trắng khi zombie trúng đòn — đổi instanceColor của slot
 * này ở cả 4 mesh (slot chỉ hiện ở 1 mesh nhưng màu ghi ở cả 4 cho
 * khỏi lệch khi zombie đổi hướng giữa lúc flash). Caller chỉ gọi khi
 * trạng thái flash đổi (hitFlash qua 0) để khỏi upload color mỗi frame.
 */
export function setDsZombieFlash(meshes: DsZombieMeshes, i: number, flashing: boolean): void {
  const col = flashing ? FLASH : WHITE;
  (Object.values(meshes) as THREE.InstancedMesh[]).forEach((m) => {
    m.setColorAt(i, col);
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
}

const dsDummy = new THREE.Object3D();

/** Ghi 1 instance billboard: gốc quad tại (x, yOff, z), cao = height,
 *  rộng = height × aspect của mẫu. yOff = bob khi di chuyển (0 khi
 *  đứng yên/gặm cỏ/ngủ). `heightOverride` cho hươu con dùng texture
 *  hươu lớn (gặm cỏ: 0,6m thay vì 1,05m của hươu trưởng thành). */
export function setDsAnimalInstance(
  mesh: THREE.InstancedMesh,
  i: number,
  key: DsAnimalKey,
  x: number,
  z: number,
  yOff = 0,
  heightOverride?: number,
): void {
  const h = heightOverride ?? DS_ANIMAL_HEIGHT[key];
  dsDummy.position.set(x, yOff, z);
  dsDummy.rotation.set(0, 0, 0);
  dsDummy.scale.set(h * DS_ANIMAL_ASPECT[key], h, 1);
  dsDummy.updateMatrix();
  mesh.setMatrixAt(i, dsDummy.matrix);
}

/** Giấu 1 instance billboard (dưới đất, scale 0,01) — như vòng fill
 *  của mesh thú/zombie 3D cũ. */
export function hideDsAnimalInstance(mesh: THREE.InstancedMesh, i: number): void {
  dsDummy.position.set(0, -50, 0);
  dsDummy.rotation.set(0, 0, 0);
  dsDummy.scale.setScalar(0.01);
  dsDummy.updateMatrix();
  mesh.setMatrixAt(i, dsDummy.matrix);
}

// ---------- Đợt 38: blob shadow cho thú DS ----------

/** Texture bóng blob (radial gradient nâu-đen, tâm 0,5 → tan ở rìa) —
 *  cùng pattern dstree3d.ts (đợt 3). Node-safe: trả null khi không có
 *  document (check node không gọi tới vì DSANIMAL_ENABLED false). */
function makeDsAnimalBlobTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(24,16,8,0.50)');
  g.addColorStop(0.45, 'rgba(24,16,8,0.26)');
  g.addColorStop(0.8, 'rgba(24,16,8,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Đợt 38: 1 InstancedMesh đĩa bóng blob nằm phẳng dưới chân mọi thú
 * billboard (+1 draw call khi cờ bật). Thú DS đợt 37 mất bóng hẳn vì
 * mesh 3D (castShadow) bị giấu slot — blob này neo lại thú xuống đất.
 * Trả null khi cờ tắt. Tên mesh `dsanimal-blob` để autotest đếm.
 */
export function createDsAnimalBlobMesh(count: number): THREE.InstancedMesh | null {
  if (!DSANIMAL_ENABLED || count <= 0) return null;
  const tex = makeDsAnimalBlobTexture();
  if (!tex) return null;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const geo = new THREE.CircleGeometry(1, 24);
  geo.rotateX(-Math.PI / 2); // nằm phẳng trên đất
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.name = 'dsanimal-blob';
  return mesh;
}

/** Ghi 1 bóng blob: đĩa tròn bán kính `radius` (m) tại (x, z), y = 0,04
 *  (như bóng cây DSTREE_BLOB_Y — đủ cao tránh z-fight với mặt đất). */
export function setDsAnimalBlobInstance(
  mesh: THREE.InstancedMesh,
  i: number,
  x: number,
  z: number,
  radius: number,
): void {
  dsDummy.position.set(x, 0.04, z);
  dsDummy.rotation.set(0, 0, 0);
  dsDummy.scale.set(radius, 1, radius);
  dsDummy.updateMatrix();
  mesh.setMatrixAt(i, dsDummy.matrix);
}

/** Giấu 1 bóng blob (dùng chung helper giấu billboard). */
export function hideDsAnimalBlobInstance(mesh: THREE.InstancedMesh, i: number): void {
  hideDsAnimalInstance(mesh, i);
}
