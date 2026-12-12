// PLACEHOLDER (đợt 31): texture lửa dưới đây là ẢNH AI làm mẫu test tạm — art cuối vẽ lại bằng tay/Aseprite sau, KHÔNG dán art AI vào game làm bản cuối.
// Cây cháy 2D kiểu Don't Starve (mặc định BẬT từ đợt 35, cùng cờ
// dstree: ?dstree=0 mới tắt) — thay visual lửa cây 3D cũ (cone cam +
// cột khói trụ trong main3d.ts) bằng sprite 2D khi cờ cây 2D bật, để
// cây cháy khớp cây billboard (không còn mesh 3D lạc lõng giữa rừng
// billboard). Opt-out thì game y như cũ.
//
// Đợt 35 firegate — cổng flatF theo khoảng cách (copy treemapnear
// đợt 34 của dstree3d.ts): lửa GẦN ở góc dốc không còn nằm bẹp
// (giữ billboard đứng), chỉ lửa XA mới phẳng thành blob khi xem
// map/overview. Xem shader dưới (flatF *= smoothstep(40, 50, ...)).
//
// Đợt 33 fireflat — nằm phẳng khi camera dốc (copy cơ chế treemap
// đợt 32 của dstree3d.ts): sinElev = sin(góc nâng camera),
// flatF = smoothstep(0.85, 0.95, sinElev) — trục dọc quad xoay dần
// từ Y sang -fwdV để lửa/khói nằm phẳng trên mặt đất thành blob
// (lửa: blob cam ~1,6m; khói: blob xám ~3m) thay vì xẹp thành vệt
// mỏng khi nhìn từ trên cao. Góc chơi thường phi 0,64 / sinElev
// ~0,80 nằm dưới ngưỡng nên KHÔNG đổi. Nâng về y=0,15 khi phẳng
// hẳn (chống z-fight với đất/bóng blob); sway tắt dần theo
// (1 - flatF); flicker giữ nguyên (blob vẫn nhấp nháy theo thời
// gian). depthTest: false + renderOrder (lửa 10, khói 9) giữ nguyên
// — blob phẳng vẫn vẽ đè lên billboard cây như lửa đứng.
//
// Đợt 37 smokegrow — khói xa TO HƠN chứ không chỉ đậm hơn: đợt 36
// đã đẩy alpha tới ×2,8 + tối RGB ở dist ≥150m nhưng ở d200 sprite
// 3×7m chỉ còn vài pixel — alpha đã bão hòa nên tăng alpha nữa là
// vô ích (giới hạn pixel). Thêm growF = 1 + 0,7·smoothstep(60, 150,
// dist) nhân vào 2 offset billboard trong vertex shader: khói xa
// (≥150m) to ×1,7 (3×7m → 5,1×11,9m đứng; blob phẳng 3m → 5,1m),
// diện tích ×~2,9 nên đọc được bằng mắt ở d200. Khói gần (<60m)
// growF=1 KHÔNG đổi; lửa giữ nguyên (growF=1.0) — chỉ khói.

// Đợt 36 smokefar — khói xa đọc hơn: đợt 35 đã đậm ×2,6 khi phẳng
// nhưng ở dist 100+ khói vẫn mờ (sprite 3×7m chỉ còn vài pixel, lõi
// gradient 0,55 tan nhanh vào nền). Thêm vDistF = smoothstep(60, 150,
// dist) truyền sang fragment: alpha ×(1 + 1,8·vDistF) và RGB tối thêm
// ×(1 − 0,25·vDistF) để tăng contrast với nền sáng. Mắt đợt 36 vòng 1:
// hệ số 1,2/0,15 cải thiện rõ ban đêm + blob phẳng nhưng ban ngày
// dist 100 đứng vẫn mờ — tăng lên 1,8/0,25 để cột khói xa ban ngày
// cũng đọc được. Khói gần (<60m, đứng hay phẳng) KHÔNG đổi — không
// quá đậm/chói; lửa không chạm (alphaTest + là nguồn sáng, không ăn
// tint đêm — đúng thiết kế).
//
// Đợt 35 smokeflat — khói phẳng đậm hơn: flatF truyền sang fragment
// qua varying vFlatF để nhân alpha khói khi phẳng (x2.6 ở flatF=1,
// lõi gradient 0,55 -> gần đặc) mà không đổi khói đứng ở góc thường
// (flatF=0). Chỉ khói, không chạm lửa (alphaTest).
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

/** BẬT MẶC ĐỊNH (đợt 35, cùng cờ với cây billboard): lửa cây 2D luôn
 *  bật, chỉ tắt khi ?dstree=0 (về cone + cột khói 3D cũ). Trong node
 *  (check) luôn false. */
export const DSTREE_FIRE_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dstree') !== '0';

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
 * Đợt 33: nằm phẳng khi camera dốc như cây (treemap đợt 32) — xem
 * shader dưới: flatF smoothstep(0.85, 0.95, sinElev).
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
  // Đợt 35 smokeflat — khói phẳng đậm hơn: flatF (độ phẳng khi camera
  // dốc, tính ở vertex) truyền sang fragment qua varying để nhân alpha
  // khi phẳng (x2.6 ở flatF=1: lõi gradient 0,55 -> gần đặc) mà KHÔNG
  // đổi khói đứng ở góc thường (flatF=0). Chỉ áp cho khói (lửa dùng
  // alphaTest, không nhân alpha); màu RGB giữ nguyên để ban đêm blob
  // xám vẫn sáng hơn nền đất tối (MeshBasicMaterial không ăn tint đêm).
  mat.customProgramCacheKey = () => (flicker ? 'dstree-fire-flame-v3' : 'dstree-fire-smoke-v5'); // đợt 37: khói to dần theo khoảng cách (growF) — lửa giữ v3
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    if (!flicker) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        '#include <common>\nvarying float vFlatF;\nvarying float vDistF;',
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        '#include <common>\nvarying float vFlatF;\nvarying float vDistF;',
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        [
          '#include <map_fragment>',
          'diffuseColor.a *= (1.0 + 1.6 * vFlatF) * (1.0 + 1.8 * vDistF);',
          'diffuseColor.rgb *= (1.0 - 0.25 * vDistF);',
        ].join('\n'),
      );
    }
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
          'vec3 toCamFull = cameraPosition - ipos;',
          'vec3 toCam = vec3(toCamFull.x, 0.0, toCamFull.z);',
          'float hLen = length(toCam);',
          'vec3 rightV = hLen > 0.001 ? vec3(toCam.z / hLen, 0.0, -toCam.x / hLen) : vec3(1.0, 0.0, 0.0);',
          flicker
            ? 'float flick = 1.0 + 0.07 * sin(uTime * 11.0 + ipos.x * 1.7 + ipos.z * 2.3) + 0.04 * sin(uTime * 23.0 + ipos.z);'
            : 'float flick = 1.0;',
          // Đợt 33 fireflat — nằm phẳng khi camera dốc (copy treemap
          // đợt 32): sinElev = sin góc nâng camera; flatF 0→1 khi
          // sinElev 0.85→0.95. Trục dọc quad xoay từ Y sang -fwdV để
          // pháp tuyến khi phẳng là +Y (nhìn từ trên xuống vẫn thấy
          // mặt trước — lửa dùng FrontSide mặc định, khói DoubleSide).
          // Chiều dài khi phẳng co về chiều rộng sprite (iscale.x):
          // lửa 3,6m → 1,64m, khói 7m → 3m, thành blob gần tròn.
          // Nâng quad khi phẳng về y=0,15 (trừ ipos.y của từng mesh:
          // lửa gốc 0,2 nâng −0,05; khói gốc 2,5 hạ −2,35) chống
          // z-fight với đất/bóng blob; khói vẽ trước (renderOrder 9)
          // nên blob xám 3m làm nền cho blob lửa cam 1,64m ở trên.
          // Sway tắt dần theo (1 - flatF); flicker giữ nguyên nên
          // blob phẳng vẫn nhấp nháy (lửa) theo thời gian.
// Đợt 35 firegate — cổng flatF theo khoảng cách (copy treemapnear
// đợt 34 của dstree3d.ts): lửa/khói gần ở góc dốc (dist 20m, phi
// 0,24) nằm bẹp đọc như lửa đổ trên cỏ, khác hẳn lửa đứng; ở xa
// (map/overview dist ≥ 100m) blob phẳng đọc đúng như lửa nhìn từ
// trên. Nên flatF nhân thêm smoothstep(40, 50, |toCamFull|): chỉ
// phẳng khi lửa đủ xa camera, zoom gần giữ billboard đứng.
          'float sinElev = clamp(toCamFull.y / max(length(toCamFull), 0.001), 0.0, 1.0);',
          'float flatF = smoothstep(0.85, 0.95, sinElev);',
          'flatF *= smoothstep(40.0, 50.0, length(toCamFull));',
          'vec3 fwdV = hLen > 0.001 ? vec3(toCam.x / hLen, 0.0, toCam.z / hLen) : vec3(0.0, 0.0, 1.0);',
          'vec3 vertV = mix(vec3(0.0, 1.0, 0.0), -fwdV, flatF);',
          'float sway = sin(uTime * 0.9 + ipos.x * 0.35 + ipos.z * 0.27) * 0.05 * (position.y * iscale.y) * (1.0 - flatF);',
          // Đợt 37 smokegrow — khói xa to dần (chỉ khói, lửa giữ 1.0):
          // alpha đã bão hòa ×2,8 ở dist ≥150m nên ở d200 sprite
          // 3×7m chỉ còn vài pixel — tăng alpha nữa vô ích, phải tăng
          // diện tích phủ: growF 1→1,7 khi dist 60→150m, nhân vào cả
          // 2 offset billboard (rộng + cao, neo ở gốc sprite vì
          // geo y ∈ [0,1] nên khói mọc lên từ gốc cây, không trôi).
          // Blob phẳng xa cũng to theo (3m → 5,1m). Lửa không chạm.
          flicker
            ? 'float growF = 1.0;'
            : 'float growF = 1.0 + 0.7 * smoothstep(60.0, 150.0, length(toCamFull));',
          'vec3 wp3 = ipos + rightV * (position.x * iscale.x * flick + sway) * growF + vertV * (position.y * mix(iscale.y, iscale.x, flatF) * flick) * growF + vec3(0.0, flatF * (0.15 - ipos.y), 0.0);',
          'vec4 mvPosition = viewMatrix * vec4(wp3, 1.0);',
          'gl_Position = projectionMatrix * mvPosition;',
          // Đợt 35: chỉ khói mới khai varying vFlatF (lửa không có).
          // Đợt 36: khói thêm vDistF = 0 gần (<60m) → 1 xa (≥150m) để
          // đậm/tối dần theo khoảng cách (xem header smoke far).
          // Đợt 37: growF dùng cùng smoothstep(60, 150, dist) — xem
          // trên (wp3), không cần varying riêng.
          ...(flicker ? [] : ['vFlatF = flatF;', 'vDistF = smoothstep(60.0, 150.0, length(toCamFull));']),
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
