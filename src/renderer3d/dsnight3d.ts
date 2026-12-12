// ĐỢT 30 dsnight — tint theo giờ cho sprite 2D kiểu Don't Starve
// (cây billboard dstree + đồ nội thất billboard dshouse).
//
// Vấn đề: cả hai đều dùng MeshBasicMaterial — KHÔNG ăn sáng nên ban đêm
// vẫn sáng như ban ngày, tán cây thành mảng xanh phẳng nổi nhất khung
// hình, trông như giấy cắt dán lên ảnh đêm (xem pilot-previews/dshouse/
// night-low.png, zoom-night-trees.png). Tường/decal dùng Lambert nên đã
// theo sáng cảnh — KHÔNG động vào.
//
// Đợt 36 dspolish — gradient tối dần về gốc cây ban đêm: gốc tối hơn
// ngọn như bóng đổ tự nhiên + ánh sáng đêm (đề xuất từ đợt 30, chưa làm).
// patchDsNightShader truyền thêm vDsNightY = uv.y (0 ở chân, 1 ở ngọn —
// quad cây/nội thất đều PlaneGeometry translate y∈[0,1]) rồi nhân thêm
// mix(1, 0,55, nightAmt·(1−uv.y)): ban ngày nightAmt=0 → không đổi;
// đêm (f=0,95, k≈0,335) gốc còn ×0,70 so với ngọn, tức gốc ≈0,235 độ
// sáng ngày so với ngọn ≈0,335 — đọc được gốc tối hơn ngọn. Hoàng hôn
// f=0,45 thì gốc ×0,86, rất nhẹ. Áp chung cho cây + nội thất billboard
// (cùng cơ chế, không tốn thêm draw call); lửa/khói KHÔNG dùng patch này
// nên không đổi. Cache key của dstree/dshouse phải bump theo (v5/v2).
//
// Cơ chế (1 chỗ duy nhất, dùng chung cho cây + nội thất): uniform vec3
// uNightTint nhân vào diffuseColor trong fragment shader, giá trị nội
// suy theo hệ số đêm f mà game đã có — main3d.applySkyLighting đẩy qua
// cityMesh.setNightFactor: ngày f=0, hoàng hôn f=0,45, đêm f=0,95.
// Nhân màu k = 1 − 0,70·f → đêm k≈0,335 (đúng khoảng 0,25–0,35 xám mà
// việc yêu cầu), hoàng hôn k≈0,685; hơi ngả xanh theo ánh đêm của scene
// (nắng đêm 0x6b8ec2, hemi 0x2c4062) để sprite khỏi ấm lạc tông.
// Uniform của mọi material trỏ tới CÙNG 1 Vector3 nên setDsNightFactor
// chỉ cần đổi giá trị tại chỗ — material compile sau (vd nội thất build
// lúc vào nhà ban đêm) cũng nhận đúng hệ số hiện tại mà không cần gọi
// lại. Tint nhân SAU map (và giao hoán với mat.color) nên không xung
// đột với tint "đã lục" của nội thất (interior3d markFurnitureSearched
// vẫn set mat.color 0x8a8a8a như cũ).
//
// Node-safe: chỉ import three + state module, không chạm window/
// document — các check node bundle cityMesh/dstree/dshouse vẫn chạy.

import * as THREE from 'three';

/** Hệ số đêm hiện tại (0 = ngày … 0,95 = đêm). */
let currentNightF = 0;

/** Vector tint DÙNG CHUNG — xem header. */
const NIGHT_TINT = new THREE.Vector3(1, 1, 1);

function updateTint(): void {
  const k = 1 - 0.7 * currentNightF;
  NIGHT_TINT.set(k, Math.min(1, k * 1.03), Math.min(1, k * 1.12));
}

/** main3d → cityMesh.setNightFactor gọi tới đây mỗi lần đổi chế độ
 *  sáng (ngày/hoàng hôn/đêm). */
export function setDsNightFactor(f: number): void {
  currentNightF = Math.max(0, Math.min(1, f));
  updateTint();
}

/** Móc uniform tint vào shader của 1 material billboard DS
 *  (MeshBasicMaterial, đã có map). Gọi trong onBeforeCompile, sau các
 *  replace khác. `#include <map_fragment>` chỉ xuất hiện 1 lần trong
 *  meshbasic frag (three r187) nên replace không nhầm chỗ.
 *  Đợt 36: thêm varying vDsNightY = uv.y (0 chân → 1 ngọn) để nhân
 *  gradient tối dần về gốc theo độ đêm (xem header). */
export function patchDsNightShader(shader: {
  uniforms: Record<string, { value: unknown }>;
  vertexShader: string;
  fragmentShader: string;
}): void {
  shader.uniforms.uNightTint = { value: NIGHT_TINT };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying float vDsNightY;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDsNightY = uv.y;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uNightTint;\nvarying float vDsNightY;')
    .replace(
      '#include <map_fragment>',
      [
        '#include <map_fragment>',
        'diffuseColor.rgb *= uNightTint;',
        // Đợt 36 gradient gốc: nightAmt = 0 ban ngày → không đổi; đêm
        // ≈0,665 → gốc ×0,70 so với ngọn (gốc tối hơn như bóng đổ).
        'float nightAmt = 1.0 - uNightTint.x;',
        'diffuseColor.rgb *= mix(1.0, 0.55, nightAmt * (1.0 - vDsNightY));',
      ].join('\n'),
    );
}
