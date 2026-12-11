// PLACEHOLDER (đợt 31): texture lửa dưới đây là ẢNH AI làm mẫu test tạm — art cuối vẽ lại bằng tay/Aseprite sau, KHÔNG dán art AI vào game làm bản cuối.
// Cây cháy 2D kiểu Don't Starve (?dstree=1) — thay visual lửa cây 3D
// cũ (cone cam + cột khói trụ trong main3d.ts) bằng sprite 2D khi cờ
// cây 2D bật, để cây cháy khớp cây billboard (không còn mesh 3D lạc
// lõng giữa rừng billboard). Mặc định TẮT — cờ tắt thì game y như cũ.
//
// Phương án đã chốt (theo mắt nhìn): flame billboard TRỤ như cây
// (cùng shader billboard quanh Y của dstree3d.ts, xoay theo camera,
// sway + nhấp nháy trong shader, không tốn JS mỗi frame) + khói là
// billboard xám vẽ bằng canvas (không cần art) + đèn cam PointLight
// cũ giữ nguyên. Lửa KHÔNG ăn tint đêm của dsnight3d.ts: lửa là nguồn
// sáng nên ban đêm vẫn sáng hết cỡ (k=1) mới đọc được — chỉ cây và
// nội thất mới tối theo đêm (k≈0,335).
//
// Kích thước theo lửa 3D cũ: cone cao 3,2m, đáy y≈0,6, đỉnh ≈3,8m —
// sprite cao 3,6m, gốc y=0,2, đỉnh 3,8m; rộng = cao × aspect đo từ
// PNG đã trim (512×1124 → 512/1124). Khói cũ: trụ cao 10m tâm y=6,5
// (1,5–11,5m) — billboard khói cao 7m, gốc y=2,5, đỉnh 9,5m, rộng 3m.
//
// Node-safe: không chạm window/document/TextureLoader ở top-level;
// texture chỉ load trong createDstreeTreeFireGroup (chỉ chạy trong
// trình duyệt, khi cờ bật).

import * as THREE from 'three';

/** Bật bằng ?dstree=1 lúc boot (cùng cờ với cây billboard). Trong node (check) luôn false. */
export const DSTREE_FIRE_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dstree') === '1';

/** Chiều cao sprite lửa (m) — khớp cone lửa 3D cũ (đỉnh ≈3,8m). */
export const DSTREE_FIRE_FLAME_H = 3.6;

/** Gốc sprite lửa (m) — lửa liếm từ sát mặt đất lên thân cây. */
export const DSTREE_FIRE_FLAME_Y = 0.2;

/** Tỉ lệ rộng/cao đo từ PNG đã trim (512×1124). */
export const DSTREE_FIRE_ASPECT = 512 / 1124;

/** Rộng sprite lửa (m) = cao × aspect. */
export const DSTREE_FIRE_FLAME_W = DSTREE_FIRE_FLAME_H * DSTREE_FIRE_ASPECT;

/** Chiều cao / rộng / gốc billboard khói (m) — theo cột khói 3D cũ. */
export const DSTREE_FIRE_SMOKE_H = 7;
export const DSTREE_FIRE_SMOKE_W = 3;
export const DSTREE_FIRE_SMOKE_Y = 2.5;

/** File texture lửa (public/textures). */
export const DSTREE_FIRE_FILE = 'dstree-fire.png';

/** Kích thước sprite lửa theo chiều cao cho trước (m). */
export function dsFlameSize(h: number): { w: number; h: number } {
  return { w: h * DSTREE_FIRE_ASPECT, h };
}

let flameTex: THREE.Texture | null = null;

function loadFlameTexture(): THREE.Texture {
  if (!flameTex) {
    flameTex = new THREE.TextureLoader().load(`/textures/${DSTREE_FIRE_FILE}`);
    flameTex.colorSpace = THREE.SRGBColorSpace;
  }
  return flameTex;
}

/**
 * Texture khói: gradient xám mềm vẽ bằng canvas 1 lần (không cần art
 * AI — khói chỉ là mảng mờ). Node-safe: trả null khi không có document.
 */
function makeSmokeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(107,111,117,0.55)');
  g.addColorStop(0.55, 'rgba(107,111,117,0.25)');
  g.addColorStop(1, 'rgba(107,111,117,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Billboard trụ (copy pattern dstree3d.ts: onBeforeCompile thay
 * project_vertex, xoay quad quanh Y hướng về camera) + nhấp nháy:
 * flicker ±~11% theo thời gian (2 sóng sin lệch pha theo vị trí để
 * các cây cháy không nhấp nháy đồng bộ) và sway nhẹ ±0,05 rad như cây.
 * KHÔNG patch dsnight (xem header: lửa ban đêm vẫn sáng hết cỡ).
 * `flicker` tắt cho khói (khói chỉ sway chậm, không nhấp nháy).
 */
function makeFireBillboardMaterial(map: THREE.Texture, flicker: boolean): THREE.MeshBasicMaterial {
  // Lửa: alphaTest 0.5 (không transparent, tránh lỗi sort — như cây).
  // Khói: transparent mềm, KHÔNG alphaTest (gradient mờ mà cắt 0,5
  // thì chỉ còn lõi cứng + mất hẳn phần mờ ngoài).
  // Cả hai đều depthTest: false + renderOrder cao (xem create...):
  // billboard lửa/khói ĐỒNG PHẲNG với billboard cây (cùng đi qua tâm
  // cây, cùng xoay về camera) nên depth test sẽ cho cây che mất lửa
  // ở nửa thân — kiểm mắt đợt 31: lửa 2D "biến mất" sau tán cây trong
  // khi cone 3D cũ (khối có chiều sâu) vẫn ló ra ngoài tán. Lửa vẽ
  // đè lên cây là đúng cảm giác "lửa liếm quanh thân/tán" kiểu DS.
  const mat = flicker
    ? new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, depthTest: false })
    : new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  mat.customProgramCacheKey = () => (flicker ? 'dstree-fire-flame-v1' : 'dstree-fire-smoke-v1');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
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
          '#else',
          // Lửa cây là Mesh thường (1 cây cháy = 1 mesh, không phải
          // InstancedMesh như rừng cây) — lấy vị trí/scale từ
          // modelMatrix của chính mesh (group đã đặt tại (x, z) của
          // cây, mesh scale theo kích thước lửa). Không có nhánh này
          // thì ipos = (0,0,0): shader thay project_vertex bỏ qua
          // modelMatrix nên lửa vẽ ở gốc thế giới, xa cây đang cháy
          // — kiểm mắt đợt 31 vòng 2: không thấy lửa đâu cả.
          '  ipos = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);',
          '  iscale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));',
          '#endif',
          'vec3 toCam = cameraPosition - ipos;',
          'toCam.y = 0.0;',
          'float hLen = length(toCam);',
          'vec3 rightV = hLen > 0.001 ? vec3(toCam.z / hLen, 0.0, -toCam.x / hLen) : vec3(1.0, 0.0, 0.0);',
          flicker
            ? 'float flick = 1.0 + 0.07 * sin(uTime * 11.0 + ipos.x * 1.7 + ipos.z * 2.3) + 0.04 * sin(uTime * 23.0 + ipos.z);'
            : 'float flick = 1.0;',
          'float sway = sin(uTime * 0.9 + ipos.x * 0.35 + ipos.z * 0.27) * 0.05 * (position.y * iscale.y);',
          'vec3 wp3 = ipos + rightV * (position.x * iscale.x * flick + sway) + vec3(0.0, position.y * iscale.y * flick, 0.0);',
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
 * Visual 2D cho 1 cây đang cháy: sprite lửa billboard + billboard
 * khói + đèn cam (thông số đèn y hệt lửa 3D cũ). Group đặt tại (x, z)
 * của cây cháy, userData.dsTreeFire = true để autotest đếm.
 * Chỉ gọi khi DSTREE_ENABLED (caller giữ lửa 3D khi cờ tắt).
 */
export function createDstreeTreeFireGroup(fire: { x: number; z: number }): THREE.Group {
  const group = new THREE.Group();
  group.name = 'dstree-treefire';
  group.userData.dsTreeFire = true;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0); // y ∈ [0,1]: gốc quad tại y đặt instance
  const flame = new THREE.Mesh(geo, makeFireBillboardMaterial(loadFlameTexture(), true));
  flame.userData.dsFlame = true;
  flame.frustumCulled = false;
  flame.renderOrder = 10; // vẽ đè lên billboard cây (đồng phẳng — xem makeFireBillboardMaterial)
  flame.scale.set(DSTREE_FIRE_FLAME_W, DSTREE_FIRE_FLAME_H, 1);
  flame.position.set(0, DSTREE_FIRE_FLAME_Y, 0);
  group.add(flame);
  const smokeTex = makeSmokeTexture();
  if (smokeTex) {
    const smoke = new THREE.Mesh(geo, makeFireBillboardMaterial(smokeTex, false));
    smoke.userData.dsSmoke = true;
    smoke.frustumCulled = false;
    smoke.renderOrder = 9; // dưới lửa, trên billboard cây
    smoke.scale.set(DSTREE_FIRE_SMOKE_W, DSTREE_FIRE_SMOKE_H, 1);
    smoke.position.set(0, DSTREE_FIRE_SMOKE_Y, 0);
    group.add(smoke);
  }
  const light = new THREE.PointLight(0xff7b24, 1.2, 18, 1.5);
  light.position.y = 2.5;
  group.add(light);
  group.position.set(fire.x, 0, fire.z);
  return group;
}
