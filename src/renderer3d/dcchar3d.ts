// Nhân vật Dead Cells thành billboard 8 hướng (dcchar, opt-in
// `?dcchar=1` — MẶC ĐỊNH TẮT, rig 3D giữ nguyên).
//
// Art: 64 sprite nền trong suốt render từ model 3D low-poly Blender
// (8 hướng × 8 frame đi bộ, xem
// ~/workspace/pilot-previews/deadcells-char/REPORT.md), downscale
// 512→256 bằng PIL LANCZOS (tổng 12.629 KiB → 1.516 KiB, nhỏ 8,3×;
// ở cỡ chơi ~30px không phân biệt được 512/256 — đã xem bằng mắt
// 3 cặp so sánh phóng 6×). File `public/textures/dcchar-d{d}-f{f}.png`
// (d=0..7, f=1..8).
//
// whiteF/whiteVis/whiteT0 đo bằng scripts/ds-texture-process.py
// --measure trên cả 64 file 256: TỔNG 3997/128/0, whiteT0 = 0 mọi
// file, max/file 108 (dir2_f6) — xem ngoại lệ dưới (check assert
// whiteT0=0 + whiteF/whiteVis ≤ 110 mỗi file, KHÔNG assert 0).
// (Số 657/657/0 trong PLAN.md là đo trên bản 512 gốc — downscale
// LANCZOS trộn mép lưỡi katana với nền trong suốt nên whiteF tăng;
// whiteT0 vẫn 0, whiteVis chỉ ≤ 5/file nên vệt trắng nhìn thấy
// gần như không có.)
//
// Chỉ có 1 người chơi nên KHÔNG dùng InstancedMesh — 1 THREE.Mesh
// thường + đổi `.map` theo hướng/frame (1 draw call + 1 blob).
// Shader billboard trụ copy dsbicycle3d.ts (KHÔNG sway, có
// patchDsNightShader, alphaTest 0.5). Plane nguyên khung 2,1×2,1m,
// y = −0,15 (chân chạm đất đúng — khung ortho 2,1m, tâm z=0,9).
// Hướng dir = mod(round(atan2(cross,dot)/(π/4)), 8), y hệt
// dsZombieDirFor: dir0=trước, dir2=profile trái, dir4=sau.
//
// NGOẠI LỆ ART ĐÃ BIẾT (không sửa art cho prototype, ghi trong check):
// - Mũi katana chạm/cắt mép trên khung ở hướng trước (bbox alpha>30:
//   top=0, w=298, h=489) — cần ortho_scale 2,1→2,3 nếu kiểm mắt
//   chứng minh lộ rõ trong game.
// - Mắt ở góc profile lòi như mảng trắng trên má (2 cầu mắt trắng
//   đặt hơi nhô về trước).
// - Vạt áo (hem) thò ra như cái tab ở hông (hem rộng 0,44 so với
//   torso 0,42 + vỏ outline phóng 1,05×).
// - Đứng yên dùng frame 1 (không có frame đứng yên riêng; f1 ở
//   profile là tư thế sải chân — nhìn từ trước thì như đứng thẳng).
//
// Node-safe: như dsbicycle3d.ts — không chạm window/document/
// TextureLoader ở top-level; texture chỉ load trong
// createDcCharMesh (chỉ chạy trong trình duyệt, khi cờ bật).

import * as THREE from 'three';
import { patchDsNightShader } from './dsnight3d';

/** Nhân vật DC MẶC ĐỊNH TẮT (opt-in `?dcchar=1`, ngược với
 *  dsbicycle/dscar opt-out). Trong node (check) luôn false. */
export const DCCHAR_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dcchar') === '1';

/** Kích thước plane (m): nguyên khung ortho 2,1×2,1m, không crop
 *  theo bbox (bbox lệch tâm theo frame sẽ làm nhân vật lệch khỏi
 *  vị trí người chơi; khung nguyên giữ nhân vật luôn ở giữa khung,
 *  chân luôn đúng y=0). */
export const DC_CHAR_SIZE = { w: 2.1, h: 2.1 } as const;

/** Y đặt plane = −0,15 (khung ortho tâm z=0,9 → z −0,15..1,95;
 *  chân z=0 ↔ y=0 trong game). */
export const DC_CHAR_GROUND_Y = -0.15;

export function dcCharFileFor(dir: number, frame: number): string {
  return `dcchar-d${dir}-f${frame}.png`;
}

/**
 * Nhân vật hiện texture nào = phía nào của nhân vật hướng về camera.
 * `yaw` = hướng nhân vật đối mặt (atan2(dx, dz) như mesh 3D cũ);
 * (camX, camZ) = vị trí camera. 8 hướng, ngưỡng ±22,5°:
 * dir0=trước, dir2=profile trái, dir4=sau, dir6=profile phải.
 * Công thức y hệt dsZombieDirFor (dot/cross), chỉ chia 8 thay vì 4.
 * Pure (không chạm window/THREE) nên check node test trực tiếp được.
 */
export function dcCharDirFor(
  yaw: number,
  x: number,
  z: number,
  camX: number,
  camZ: number,
): number {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let cx = camX - x, cz = camZ - z;
  const len = Math.hypot(cx, cz) || 1;
  cx /= len; cz /= len;
  const dot = fx * cx + fz * cz;
  // cross_y(F×C) = fz*cx − fx*cz > 0 → camera ở bên trái nhân vật.
  const cross = fz * cx - fx * cz;
  return ((Math.round(Math.atan2(cross, dot) / (Math.PI / 4)) % 8) + 8) % 8;
}

/**
 * Frame đi bộ theo walkPhase của rig game (1 vòng sin = 1 loop
 * 8 frame Blender, f1↔f5 đối pha = 2 bước). Đứng yên → frame 1
 * (caller giữ frame 1 khi walkPhase không đổi).
 */
export function dcCharFrameFor(walkPhase: number): number {
  return ((Math.floor((walkPhase / (2 * Math.PI)) * 8) % 8) + 8) % 8 + 1;
}

const texByFile = new Map<string, THREE.Texture>();

function loadDcCharTexture(dir: number, frame: number): THREE.Texture {
  const file = dcCharFileFor(dir, frame);
  let tex = texByFile.get(file);
  if (!tex) {
    tex = new THREE.TextureLoader().load(`/textures/${file}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    texByFile.set(file, tex);
  }
  return tex;
}

/**
 * Billboard trụ qua onBeforeCompile trên MeshBasicMaterial — cùng
 * pattern dsbicycle3d.ts nhưng cho Mesh THƯỜNG (không instancing):
 * vị trí + scale lấy từ modelMatrix (mesh.position/scale do caller
 * set mỗi frame), mặt trước quad (+Z local) hướng VỀ camera.
 * alphaTest 0.5 (không dùng transparent → tránh lỗi sort),
 * frustumCulled = false (bài học đợt 21/22). Tint đêm qua dsnight3d
 * (patchDsNightShader) — nhân vật tối ban đêm như cây/thú/xe,
 * không sáng như giấy dán. KHÔNG sway (không uniform thời gian).
 */
function makeDcCharMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 });
  mat.customProgramCacheKey = () => 'dcchar-billboard-v1';
  mat.onBeforeCompile = (shader) => {
    patchDsNightShader(shader);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <project_vertex>',
        [
          'vec3 ipos = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);',
          'vec3 iscale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));',
          'vec3 toCamFull = cameraPosition - ipos;',
          'vec3 toCam = vec3(toCamFull.x, 0.0, toCamFull.z);',
          'float hLen = length(toCam);',
          // Mặt trước quad (+Z local) hướng VỀ camera thì FrontSide mới
          // không cull — cùng dấu với dstree/dsanimal/dscar/dsbicycle.
          'vec3 rightV = hLen > 0.001 ? vec3(toCam.z / hLen, 0.0, -toCam.x / hLen) : vec3(1.0, 0.0, 0.0);',
          'vec3 wp3 = ipos + rightV * (position.x * iscale.x) + vec3(0.0, 1.0, 0.0) * (position.y * iscale.y);',
          'vec4 mvPosition = viewMatrix * vec4(wp3, 1.0);',
          'gl_Position = projectionMatrix * mvPosition;',
        ].join('\n'),
      );
  };
  return mat;
}

/**
 * 1 Mesh billboard nhân vật DC (dir0_f1 mặc định), tên 'dcchar'.
 * Trả null khi cờ tắt (caller giữ rig 3D cũ). userData.dcCharDir /
 * dcCharFrame ghi hướng/frame hiện tại để autotest đọc.
 */
export function createDcCharMesh(): THREE.Mesh | null {
  if (!DCCHAR_ENABLED) return null;
  // Preload CẢ 64 texture ngay lúc tạo mesh (không load lười theo
  // frame): nếu đổi .map sang texture chưa tải xong thì sprite CHỚP
  // TẮT 1 lúc (WebGL sample texture chưa sẵn ra alpha 0, alphaTest
  // loại hết) — đã thấy bằng mắt ở probe đi bộ (walk0 mất nhân vật,
  // walk2+ hiện lại). Preload lúc vào game (~30s load map) nên khi
  // chơi tất cả đã sẵn.
  for (let d = 0; d < 8; d++) for (let f = 1; f <= 8; f++) loadDcCharTexture(d, f);
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0); // y ∈ [0,1]: gốc quad tại mặt đất
  const mesh = new THREE.Mesh(geo, makeDcCharMaterial(loadDcCharTexture(0, 1)));
  mesh.frustumCulled = false;
  mesh.name = 'dcchar';
  mesh.scale.set(DC_CHAR_SIZE.w, DC_CHAR_SIZE.h, 1);
  mesh.userData.dcCharDir = 0;
  mesh.userData.dcCharFrame = 1;
  return mesh;
}

/** Đổi texture nhân vật theo hướng/frame — chỉ đổi khi khác map
 *  hiện tại (tránh needsUpdate mỗi frame) VÀ ảnh mới đã tải xong
 *  (giữ map cũ thay vì chớp tắt nếu texture còn đang về — xem
 *  preload ở createDcCharMesh). */
export function setDcCharFrame(mesh: THREE.Mesh, dir: number, frame: number): void {
  if (mesh.userData.dcCharDir === dir && mesh.userData.dcCharFrame === frame) return;
  const tex = loadDcCharTexture(dir, frame);
  const img = tex.image as unknown as { complete?: boolean } | undefined;
  if (!img || img.complete !== true) return; // ảnh chưa về: giữ frame cũ, đổi ở frame sau
  const mat = mesh.material as THREE.MeshBasicMaterial;
  mat.map = tex;
  mat.needsUpdate = true;
  mesh.userData.dcCharDir = dir;
  mesh.userData.dcCharFrame = frame;
}

// ---------- Blob shadow cho nhân vật DC ----------

/** Texture bóng blob (radial gradient nâu-đen, tâm 0,5 → tan ở rìa) —
 *  cùng pattern dscar3d.ts / dsbicycle3d.ts. Node-safe: trả null khi
 *  không có document (check node không gọi tới vì DCCHAR_ENABLED false). */
function makeDcCharBlobTexture(): THREE.CanvasTexture | null {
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
 * 1 Mesh đĩa bóng blob nằm phẳng dưới billboard nhân vật (+1 draw
 * call khi cờ bật). Nhân vật DS mất bóng thật vì rig 3D (castShadow)
 * bị ẩn — blob này neo nhân vật xuống đất. Trả null khi cờ tắt.
 * Tên 'dcchar-blob' để autotest đếm.
 */
export function createDcCharBlobMesh(): THREE.Mesh | null {
  if (!DCCHAR_ENABLED) return null;
  const tex = makeDcCharBlobTexture();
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
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = 'dcchar-blob';
  mesh.scale.set(0.35, 1, 0.35);
  return mesh;
}
