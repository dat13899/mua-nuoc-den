// Đợt 43 dsmotorbike — xe máy 4 HƯỚNG billboard kiểu Don't Starve
// (xe máy LÁI ĐƯỢC; đợt 44 dsparkedbike dùng LẠI module này cho xe
// máy đỗ trang trí — prefix 'dsparkedbike', cùng art/cờ, không blob).
//
// Art đã duyệt (user duyệt hết 06:17 2026-12-13, xem
// ~/workspace/pilot-previews/dsmotorbike/REPORT.md): trước/sau/phải vẽ
// riêng, TRÁI = lật ngang ảnh phải (ống xả đổi bên, ở cự ly chơi
// không phân biệt được — như xe con đợt 42 và zombie đợt 38). Thân
// base trắng/xám nhạt (median min-channel 198) để tint instanceColor
// theo 5 màu xe máy sẵn có (BIKE_COLORS — không đổi bảng màu).
// whiteF / whiteVis / whiteT0 = 0 cả 4 file (đo bằng
// scripts/ds-texture-process.py --measure).
//
// Xe máy lái được CHUNG 1 hệ billboard 4 hướng với xe con
// (dscar3d.ts đợt 42), theo mẫu zombie 4 hướng (dsanimal3d.ts đợt
// 38): chọn texture theo góc giữa hướng đầu xe (yaw) và hướng tới
// camera (dsMotorbikeDirFor, ngưỡng ±45° — dùng lại
// dsZombieDirFor), 4 InstancedMesh (mỗi hướng 1 texture), slot giấu
// y = −50, alphaTest 0.5, tint đêm qua dsnight3d, blob shadow ellipse
// dưới xe. CHỈ thay render — không đổi logic sim / save / vị trí /
// va chạm (group vẫn giữ khói + position/rotation). Xe đạp GIỮ mesh
// 3D cũ (đợt này chỉ xe máy).
//
// MẶC ĐỊNH BẬT (opt-out `?dsmotorbike=0`), như xe con/thú/zombie DS.
// Node-safe: như dscar3d.ts — không chạm window/document/
// TextureLoader ở top-level; texture chỉ load trong
// createDsMotorbikeMeshes (chỉ chạy trong trình duyệt, khi cờ bật).

import * as THREE from 'three';
import { patchDsNightShader } from './dsnight3d';
import { dsZombieDirFor } from './dsanimal3d';

/** Xe máy DS MẶC ĐỊNH BẬT (opt-out `?dsmotorbike=0`, như xe con).
 *  Trong node (check) luôn false. */
export const DSMOTORBIKE_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dsmotorbike') !== '0';

export type DsMotorbikeDir = 'front' | 'back' | 'left' | 'right';

/** Kích thước plane (m) theo REPORT.md — khớp art, không méo:
 *  trước 0,69×1,27 / sau 0,69×1,24 / profile 1,91×1,28 (gương vẽ
 *  cao hơn thật ~18% nên plane cao 1,28m thay vì 1,08m thật). */
export const DS_MOTORBIKE_SIZE: Record<DsMotorbikeDir, { w: number; h: number }> = {
  front: { w: 0.69, h: 1.27 },
  back: { w: 0.69, h: 1.24 },
  left: { w: 1.91, h: 1.28 },
  right: { w: 1.91, h: 1.28 },
} as const;

const DS_MOTORBIKE_FILE: Record<DsMotorbikeDir, string> = {
  front: 'dsmotorbike-front.png',
  back: 'dsmotorbike-rear.png',
  left: 'dsmotorbike-left.png',
  right: 'dsmotorbike-right.png',
};

/**
 * Xe hiện texture nào = phía nào của xe hướng về camera. `yaw` = hướng
 * đầu xe (atan2(dx, dz) như mesh 3D cũ); (camX, camZ) = vị trí camera.
 * Y hệt zombie 4 hướng (dsZombieDirFor, ngưỡng ±45°). Pure (không chạm
 * window/THREE) nên check node test trực tiếp được.
 */
export function dsMotorbikeDirFor(
  yaw: number,
  x: number,
  z: number,
  camX: number,
  camZ: number,
): DsMotorbikeDir {
  return dsZombieDirFor(yaw, x, z, camX, camZ);
}

/** 4 InstancedMesh billboard xe máy (mỗi hướng 1 texture), tiền tố tên
 *  do caller đặt (`dsmotorbike` cho xe lái được). */
export type DsMotorbikeMeshes = Record<DsMotorbikeDir, THREE.InstancedMesh>;

const texByFile = new Map<string, THREE.Texture>();

function loadDsMotorbikeTexture(dir: DsMotorbikeDir): THREE.Texture {
  const file = DS_MOTORBIKE_FILE[dir];
  let tex = texByFile.get(file);
  if (!tex) {
    tex = new THREE.TextureLoader().load(`/textures/${file}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    texByFile.set(file, tex);
  }
  return tex;
}

/**
 * Billboard trụ qua onBeforeCompile trên MeshBasicMaterial — cùng pattern
 * dscar3d.ts nhưng KHÔNG sway (xe không đung đưa như cây/thú).
 * Quad gốc PlaneGeometry(1,1) dời y∈[0,1] nên instance scale (w,h,1)
 * cho ra đúng kích thước mét; vị trí + scale lấy từ instanceMatrix
 * (yaw của instance BỊ BỎ QUA — hướng thể hiện bằng cách chọn texture).
 * alphaTest 0.5 (không dùng transparent → tránh lỗi sort),
 * frustumCulled = false (bài học đợt 21/22). Tint đêm qua dsnight3d.ts
 * (patchDsNightShader) — xe tối ban đêm như cây/thú, không sáng như
 * giấy dán. Màu thân xe qua instanceColor (nhân với base xám nhạt
 * 0,78 — màu tint hơi trầm ~20% so với màu gốc, đúng tông DS).
 */
function makeDsMotorbikeMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 });
  mat.customProgramCacheKey = () => 'dsmotorbike-billboard-v1';
  mat.onBeforeCompile = (shader) => {
    patchDsNightShader(shader);
    shader.vertexShader = shader.vertexShader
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
          // không cull — cùng dấu với dstree/dsanimal/dscar.
          'vec3 rightV = hLen > 0.001 ? vec3(toCam.z / hLen, 0.0, -toCam.x / hLen) : vec3(1.0, 0.0, 0.0);',
          'vec3 wp3 = ipos + rightV * (position.x * iscale.x) + vec3(0.0, 1.0, 0.0) * (position.y * iscale.y);',
          'vec4 mvPosition = viewMatrix * vec4(wp3, 1.0);',
          'gl_Position = projectionMatrix * mvPosition;',
        ].join('\n'),
      );
  };
  return mat;
}

const WHITE = new THREE.Color(1, 1, 1);
const dsDummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

/** Giấu 1 slot xe ở 1 mesh hướng (dưới đất, scale 0,01). */
function hideDsMotorbikeSlot(mesh: THREE.InstancedMesh, i: number): void {
  dsDummy.position.set(0, -50, 0);
  dsDummy.rotation.set(0, 0, 0);
  dsDummy.scale.setScalar(0.01);
  dsDummy.updateMatrix();
  mesh.setMatrixAt(i, dsDummy.matrix);
}

/**
 * 1 InstancedMesh billboard cho MỖI hướng xe (4 mesh, 4 draw call khi
 * cờ bật — InstancedMesh chỉ mang 1 map nên không gộp 4 texture vào
 * 1 mesh được). Trả null khi cờ tắt (caller giữ xe 3D cũ). Ghi sẵn
 * instanceColor trắng + giấu mọi slot để frame đầu không hiện xe rác.
 */
export function createDsMotorbikeMeshes(count: number, prefix: string): DsMotorbikeMeshes | null {
  if (!DSMOTORBIKE_ENABLED || count <= 0) return null;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0); // y ∈ [0,1]: gốc quad tại mặt đất
  const meshes = {} as DsMotorbikeMeshes;
  (Object.keys(DS_MOTORBIKE_FILE) as DsMotorbikeDir[]).forEach((dir) => {
    const mesh = new THREE.InstancedMesh(geo, makeDsMotorbikeMaterial(loadDsMotorbikeTexture(dir)), count);
    mesh.frustumCulled = false;
    mesh.name = `${prefix}-${dir}`;
    for (let i = 0; i < count; i++) {
      hideDsMotorbikeSlot(mesh, i);
      mesh.setColorAt(i, WHITE);
    }
    mesh.instanceColor!.needsUpdate = true;
    meshes[dir] = mesh;
  });
  return meshes;
}

/**
 * Ghi 1 instance xe theo hướng `dir` — chỉ mesh của hướng đó hiện, 3
 * mesh còn lại giấu slot này (mỗi xe chỉ vẽ 1 lần). Màu thân qua
 * `colorHex` (1 trong 5 màu xe máy sẵn có) ghi vào instanceColor cả 4
 * mesh để đổi hướng giữa chừng không lệch màu. Rộng/cao theo
 * DS_MOTORBIKE_SIZE của hướng đó (trước/sau hẹp hơn profile).
 */
export function setDsMotorbikeInstance(
  meshes: DsMotorbikeMeshes,
  i: number,
  dir: DsMotorbikeDir,
  x: number,
  z: number,
  colorHex: number,
): void {
  tmpColor.setHex(colorHex);
  (Object.keys(meshes) as DsMotorbikeDir[]).forEach((d) => {
    if (d === dir) {
      dsDummy.position.set(x, 0, z);
      dsDummy.rotation.set(0, 0, 0);
      dsDummy.scale.set(DS_MOTORBIKE_SIZE[d].w, DS_MOTORBIKE_SIZE[d].h, 1);
    } else {
      dsDummy.position.set(0, -50, 0);
      dsDummy.rotation.set(0, 0, 0);
      dsDummy.scale.setScalar(0.01);
    }
    dsDummy.updateMatrix();
    meshes[d].setMatrixAt(i, dsDummy.matrix);
    meshes[d].setColorAt(i, tmpColor);
  });
}

/** Giấu 1 slot xe ở cả 4 mesh hướng. */
export function hideDsMotorbikeInstance(meshes: DsMotorbikeMeshes, i: number): void {
  (Object.values(meshes) as THREE.InstancedMesh[]).forEach((m) => hideDsMotorbikeSlot(m, i));
}

// ---------- Blob shadow cho xe máy DS ----------

/** Texture bóng blob (radial gradient nâu-đen, tâm 0,5 → tan ở rìa) —
 *  cùng pattern dscar3d.ts. Node-safe: trả null khi không có
 *  document (check node không gọi tới vì DSMOTORBIKE_ENABLED false). */
function makeDsMotorbikeBlobTexture(): THREE.CanvasTexture | null {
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
 * 1 InstancedMesh đĩa bóng blob nằm phẳng dưới xe billboard (+1 draw
 * call khi cờ bật). Xe DS mất bóng thật vì mesh 3D (castShadow) bị bỏ
 * — blob này neo xe xuống đất. Trả null khi cờ tắt. Tên mesh do caller
 * đặt (`dsmotorbike-blob`) để autotest đếm.
 */
export function createDsMotorbikeBlobMesh(count: number, name: string): THREE.InstancedMesh | null {
  if (!DSMOTORBIKE_ENABLED || count <= 0) return null;
  const tex = makeDsMotorbikeBlobTexture();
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
  mesh.name = name;
  for (let i = 0; i < count; i++) hideDsMotorbikeBlobInstance(mesh, i);
  return mesh;
}

/** Ghi 1 bóng blob: ellipse nửa rộng `halfW` (ngang xe) × nửa dài
 *  `halfL` (dọc xe) tại (x, z), xoay theo yaw xe, y = 0,04 (như bóng
 *  cây DSTREE_BLOB_Y — đủ cao tránh z-fight với mặt đất). */
export function setDsMotorbikeBlobInstance(
  mesh: THREE.InstancedMesh,
  i: number,
  x: number,
  z: number,
  yaw: number,
  halfW: number,
  halfL: number,
): void {
  dsDummy.position.set(x, 0.04, z);
  dsDummy.rotation.set(0, yaw, 0);
  dsDummy.scale.set(halfW, 1, halfL);
  dsDummy.updateMatrix();
  mesh.setMatrixAt(i, dsDummy.matrix);
}

/** Giấu 1 bóng blob. */
export function hideDsMotorbikeBlobInstance(mesh: THREE.InstancedMesh, i: number): void {
  hideDsMotorbikeSlot(mesh, i);
}
