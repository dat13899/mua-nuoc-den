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
// Hươu con KHÔNG có art riêng: dùng texture hươu đứng thu nhỏ 0,55×.
// Hươu/hươu con NGỦ không có art riêng: giữ mesh 3D cũ (roll π/2) cho
// pose ngủ — xem world3d.ts. Xác thú giữ mesh 3D cũ. Xác zombie giữ
// mesh 3D cũ (nằm ngang) — xem main3d.ts.
//
// Chiều cao (mét, khớp bounding box 3D cũ — xem world3d.ts):
// - thỏ đứng 0,55 (silhouette cũ: đỉnh tai ~0,58); thỏ ngủ 0,32 (nằm
//   cuộn, cao ~đường kính thân 0,34); hươu đứng 1,50 (silhouette cũ
//   1,27 — art vẽ sừng/cổ dài kiểu DS nên lấy 1,50 cho khỏi lùn, mắt
//   kiểm chứng); hươu gặm cỏ 1,05 (lưng ~1,0); hươu con 0,80;
//   zombie 1,80 (thân 3D cũ ~1,75).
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
  fawn: 0.8,
  zombie: 1.8,
} as const;

/** Tỉ lệ rộng/cao đo từ PNG đã xử lý (bbox alpha>30, xem
 *  process-dsanimal37.py — sau bước bleed/khôi phục alpha đợt 37 việc
 *  2 bổ sung, bbox khớp art thật hơn bản tách nền gốc). */
export const DS_ANIMAL_ASPECT = {
  rabbit: 1.036,
  rabbitSleep: 1.147,
  deer: 0.464,
  deerGraze: 1.374,
  fawn: 0.464, // hươu con dùng texture hươu đứng
  zombie: 0.513,
} as const;

export type DsAnimalKey = keyof typeof DS_ANIMAL_HEIGHT;

const DS_ANIMAL_FILE: Record<DsAnimalKey, string> = {
  rabbit: 'dsanimal-rabbit.png',
  rabbitSleep: 'dsanimal-rabbit-sleep.png',
  deer: 'dsanimal-deer.png',
  deerGraze: 'dsanimal-deer-graze.png',
  fawn: 'dsanimal-deer.png',
  zombie: 'dsanimal-zombie.png',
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
