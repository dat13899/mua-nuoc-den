// Đợt 42 dscar — xe con 4 HƯỚNG billboard kiểu Don't Starve.
//
// Art đã duyệt (user duyệt hết 21:14 2026-12-12, xem
// ~/workspace/pilot-previews/dscar/REPORT.md): trước/sau/phải vẽ riêng,
// TRÁI = lật ngang ảnh phải (nắp bình xăng đổi bên, ở cự ly chơi
// ~2–5px không phân biệt được — như zombie đợt 38). Thân base trắng/
// xám nhạt (median min-channel 198) để tint instanceColor theo 6 màu
// xe sẵn có (CAR_COLORS / PARKED_CAR_COLORS — không đổi bảng màu).
// whiteF / whiteVis / whiteT0 = 0 cả 4 file (đo bằng
// scripts/ds-texture-process.py --measure).
//
// Xe lái được + xe đỗ CHUNG 1 hệ billboard 4 hướng, theo mẫu zombie 4
// hướng (dsanimal3d.ts đợt 38): chọn texture theo góc giữa hướng đầu
// xe (yaw) và hướng tới camera (dsCarDirFor, ngưỡng ±45° — dùng lại
// dsZombieDirFor), 4 InstancedMesh (mỗi hướng 1 texture), slot giấu
// y = −50, alphaTest 0.5, tint đêm qua dsnight3d, blob shadow ellipse
// dưới xe. CHỈ thay render — không đổi logic sim / save / vị trí /
// va chạm (xe đỗ vốn không va chạm; xe lái vẫn chặn bằng
// hitBuildingFast như cũ, group vẫn giữ khói + position/rotation).
// Xe máy / xe đạp GIỮ mesh 3D cũ (đợt này chỉ xe con).
//
// MẶC ĐỊNH BẬT (opt-out `?dscar=0`), như thú/zombie DS đợt 41.
// Node-safe: như dsanimal3d.ts — không chạm window/document/
// TextureLoader ở top-level; texture chỉ load trong
// createDsCarMeshes (chỉ chạy trong trình duyệt, khi cờ bật).

import * as THREE from 'three';
import { patchDsNightShader } from './dsnight3d';
import { dsZombieDirFor } from './dsanimal3d';

/** Xe con DS MẶC ĐỊNH BẬT (opt-out `?dscar=0`, như thú/zombie DS).
 *  Trong node (check) luôn false. */
export const DSCAR_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dscar') !== '0';

export type DsCarDir = 'front' | 'back' | 'left' | 'right';

/** Kích thước plane (m) theo REPORT.md — khớp art, không méo:
 *  trước 1,90×1,66 / sau 1,90×1,59 / profile 4,10×1,69 (cả ăng-ten;
 *  nóc xe 1,51m, ăng-ten +0,18m — đúng thật). */
export const DS_CAR_SIZE: Record<DsCarDir, { w: number; h: number }> = {
  front: { w: 1.9, h: 1.66 },
  back: { w: 1.9, h: 1.59 },
  left: { w: 4.1, h: 1.69 },
  right: { w: 4.1, h: 1.69 },
} as const;

const DS_CAR_FILE: Record<DsCarDir, string> = {
  front: 'dscar-front.png',
  back: 'dscar-rear.png',
  left: 'dscar-left.png',
  right: 'dscar-right.png',
};

/**
 * Xe hiện texture nào = phía nào của xe hướng về camera. `yaw` = hướng
 * đầu xe (atan2(dx, dz) như mesh 3D cũ); (camX, camZ) = vị trí camera.
 * Y hệt zombie 4 hướng (dsZombieDirFor, ngưỡng ±45°). Pure (không chạm
 * window/THREE) nên check node test trực tiếp được.
 */
export function dsCarDirFor(
  yaw: number,
  x: number,
  z: number,
  camX: number,
  camZ: number,
): DsCarDir {
  return dsZombieDirFor(yaw, x, z, camX, camZ);
}

/** 4 InstancedMesh billboard xe con (mỗi hướng 1 texture), tiền tố tên
 *  do caller đặt (`dscar` cho xe lái được, `dscar-parked` cho xe đỗ). */
export type DsCarMeshes = Record<DsCarDir, THREE.InstancedMesh>;

const texByFile = new Map<string, THREE.Texture>();

function loadDsCarTexture(dir: DsCarDir): THREE.Texture {
  const file = DS_CAR_FILE[dir];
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
 * dsanimal3d.ts nhưng KHÔNG sway (xe không đung đưa như cây/thú).
 * Quad gốc PlaneGeometry(1,1) dời y∈[0,1] nên instance scale (w,h,1)
 * cho ra đúng kích thước mét; vị trí + scale lấy từ instanceMatrix
 * (yaw của instance BỊ BỎ QUA — hướng thể hiện bằng cách chọn texture).
 * alphaTest 0.5 (không dùng transparent → tránh lỗi sort),
 * frustumCulled = false (bài học đợt 21/22). Tint đêm qua dsnight3d.ts
 * (patchDsNightShader) — xe tối ban đêm như cây/thú, không sáng như
 * giấy dán. Màu thân xe qua instanceColor (nhân với base xám nhạt
 * 0,78 — màu tint hơi trầm ~20% so với màu gốc, đúng tông DS).
 */
function makeDsCarMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 });
  mat.customProgramCacheKey = () => 'dscar-billboard-v1';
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
          // không cull — cùng dấu với dstree/dsanimal.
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
function hideDsCarSlot(mesh: THREE.InstancedMesh, i: number): void {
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
export function createDsCarMeshes(count: number, prefix: string): DsCarMeshes | null {
  if (!DSCAR_ENABLED || count <= 0) return null;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0); // y ∈ [0,1]: gốc quad tại mặt đất
  const meshes = {} as DsCarMeshes;
  (Object.keys(DS_CAR_FILE) as DsCarDir[]).forEach((dir) => {
    const mesh = new THREE.InstancedMesh(geo, makeDsCarMaterial(loadDsCarTexture(dir)), count);
    mesh.frustumCulled = false;
    mesh.name = `${prefix}-${dir}`;
    for (let i = 0; i < count; i++) {
      hideDsCarSlot(mesh, i);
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
 * `colorHex` (1 trong 6 màu xe sẵn có) ghi vào instanceColor cả 4 mesh
 * để đổi hướng giữa chừng không lệch màu. Rộng/cao theo DS_CAR_SIZE
 * của hướng đó (trước/sau hẹp hơn profile).
 */
export function setDsCarInstance(
  meshes: DsCarMeshes,
  i: number,
  dir: DsCarDir,
  x: number,
  z: number,
  colorHex: number,
): void {
  tmpColor.setHex(colorHex);
  (Object.keys(meshes) as DsCarDir[]).forEach((d) => {
    if (d === dir) {
      dsDummy.position.set(x, 0, z);
      dsDummy.rotation.set(0, 0, 0);
      dsDummy.scale.set(DS_CAR_SIZE[d].w, DS_CAR_SIZE[d].h, 1);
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
export function hideDsCarInstance(meshes: DsCarMeshes, i: number): void {
  (Object.values(meshes) as THREE.InstancedMesh[]).forEach((m) => hideDsCarSlot(m, i));
}

// ---------- Blob shadow cho xe DS ----------

/** Texture bóng blob (radial gradient nâu-đen, tâm 0,5 → tan ở rìa) —
 *  cùng pattern dsanimal3d.ts. Node-safe: trả null khi không có
 *  document (check node không gọi tới vì DSCAR_ENABLED false). */
function makeDsCarBlobTexture(): THREE.CanvasTexture | null {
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
 * đặt (`dscar-blob` / `dscar-parked-blob`) để autotest đếm.
 */
export function createDsCarBlobMesh(count: number, name: string): THREE.InstancedMesh | null {
  if (!DSCAR_ENABLED || count <= 0) return null;
  const tex = makeDsCarBlobTexture();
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
  for (let i = 0; i < count; i++) hideDsCarBlobInstance(mesh, i);
  return mesh;
}

/** Ghi 1 bóng blob: ellipse nửa rộng `halfW` (ngang xe) × nửa dài
 *  `halfL` (dọc xe) tại (x, z), xoay theo yaw xe, y = 0,04 (như bóng
 *  cây DSTREE_BLOB_Y — đủ cao tránh z-fight với mặt đất). */
export function setDsCarBlobInstance(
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
export function hideDsCarBlobInstance(mesh: THREE.InstancedMesh, i: number): void {
  hideDsCarSlot(mesh, i);
}
