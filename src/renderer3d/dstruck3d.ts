// Đợt 45 dstruck — xe tải ĐỖ 4 HƯỚNG billboard kiểu Don't Starve.
//
// Art đã duyệt (user duyệt hết 10:12 2026-12-13, xem
// ~/workspace/pilot-previews/dstruck/REPORT.md): trước/sau/phải vẽ riêng,
// TRÁI = lật ngang ảnh phải (ống xả/bình nhiên liệu đổi bên, ở cự ly
// chơi không phân biệt được — như xe con đợt 42). Thân base trắng/
// xám nhạt (median min-channel 198) để tint instanceColor theo 6 màu
// xe đỗ sẵn có (PARKED_TRUCK_COLORS — y hệt PARKED_CAR_COLORS).
// whiteF / whiteVis / whiteT0 = 0 cả 4 file (đo bằng
// scripts/ds-texture-process.py --measure).
//
// Đợt BIẾN THỂ THÙNG (user duyệt hết 13:04 2026-12-13, xem
// ~/workspace/pilot-previews/dstruckbox/REPORT.md): xe tải ĐỖ thêm 2
// biến thể thùng (CHỈ xe đỗ — xe lái giữ 1 bộ thùng kín xám gốc):
//  - 'closed' = thùng kín xám gốc (tint 6 màu PARKED_TRUCK_COLORS),
//  - 'tarp' = thùng bạt xanh (median RGB (87,120,156); whiteF/
//    whiteVis/whiteT0 = 0 cả 4 file) — tint TRẮNG trung tính,
//  - 'white' = thùng kín trắng có logo xanh (median (248,241,221);
//    whiteT0 = 0 cả 4 file nhưng whiteVis = 28/142/235 (trước/sau/
//    phải) — rim AA 1px của CHÍNH mép thùng ivory, KHÔNG phải nhiễm
//    nền; user đã duyệt như hiện tại, KHÔNG sửa art để ép về 0) —
//    tint TRẮNG trung tính (tint màu cũ sẽ làm bạt lệch màu, thùng
//    trắng ngả màu).
// Phân bổ theo vị trí (dsTruckBoxFor, hash số nguyên cục bộ —
// deterministic, không sửa plan struct/save): closed 50% / tarp 30%
// / white 20%. 3 bộ mesh đỗ riêng (12 mesh + 1 blob chung); xe lái
// vẫn 1 bộ 'closed' mặc định (createDsTruckMeshes không truyền
// variant). Draw call thật xe đỗ 5 → 13 (+8); billboard không nằm
// trong group thành phố nên KHÔNG đụng CITY_DRAW_CALLS_CAP 26.
//
// CHỈ XE TẢI ĐỖ (không lái được): xe tải KHÔNG tồn tại trong game 3D
// (vehicles3d.ts chỉ có car | motorbike | bicycle; xe tải chỉ còn
// trong logic 2D cũ) nên KHÔNG có mesh 3D cũ để về — `?dstruck=0`
// nghĩa là xe tải đỗ BIẾN MẤT HẲN (không fallback). Xe đỗ mặc định
// không loot (như xe máy đỗ đợt 44), không va chạm. Xe tải lái được
// tách đợt sau.
//
// Billboard 4 hướng theo mẫu zombie 4 hướng (dsanimal3d.ts đợt 38):
// chọn texture theo góc giữa hướng đầu xe (yaw) và hướng tới camera
// (dsTruckDirFor, ngưỡng ±45° — dùng lại dsZombieDirFor),
// 4 InstancedMesh (mỗi hướng 1 texture), slot giấu y = −50,
// alphaTest 0.5, tint đêm qua dsnight3d, blob shadow ellipse dưới xe.
// MẶC ĐỊNH BẬT (opt-out `?dstruck=0`), như thú/zombie DS đợt 41.
// Node-safe: như dsanimal3d.ts — không chạm window/document/
// TextureLoader ở top-level; texture chỉ load trong
// createDsTruckMeshes (chỉ chạy trong trình duyệt, khi cờ bật).

import * as THREE from 'three';
import { patchDsNightShader } from './dsnight3d';
import { dsZombieDirFor } from './dsanimal3d';

/** Xe tải đỗ DS MẶC ĐỊNH BẬT (opt-out `?dstruck=0`, như thú/zombie DS).
 *  Trong node (check) luôn false. */
export const DSTRUCK_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dstruck') !== '0';

export type DsTruckDir = 'front' | 'back' | 'left' | 'right';

/** Đợt BIẾN THỂ THÙNG — loại thùng xe tải ĐỖ: 'closed' thùng kín xám
 *  gốc (tint 6 màu đỗ), 'tarp' thùng bạt xanh, 'white' thùng kín
 *  trắng có logo xanh (2 loại sau tint trắng trung tính 0xffffff). */
export type DsTruckBox = 'closed' | 'tarp' | 'white';

/**
 * Biến thể thùng của xe tải đỗ tại (x, z) — hash số nguyên cục bộ
 * (KHÔNG import cityMesh, không random mỗi lần load): hash % 10 →
 * 0–4 thùng kín xám (50%), 5–7 bạt xanh (30%), 8–9 trắng logo (20%).
 * Pure (không chạm window/THREE) nên check node + autotest dùng
 * chung hàm này để đối chiếu plan/billboard.
 */
export function dsTruckBoxFor(x: number, z: number): DsTruckBox {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  const r = ((h % 10) + 10) % 10;
  if (r < 5) return 'closed';
  if (r < 8) return 'tarp';
  return 'white';
}

/** Kích thước plane (m) theo REPORT.md — khớp art, không méo:
 *  trước 2,30×2,55 / sau 1,96×2,55 / profile 6,50×2,98 (giữ đúng
 *  aspect art K250 2,182 + khớp chiều dài code 6,5m; cao hơn thật
 *  0,42m — đánh đổi đã ghi trong REPORT.md, ở cự ly chơi khó nhận
 *  ra, còn lệch chiều dài thì lộ ngay). */
export const DS_TRUCK_SIZE: Record<DsTruckDir, { w: number; h: number }> = {
  front: { w: 2.3, h: 2.55 },
  back: { w: 1.96, h: 2.55 },
  left: { w: 6.5, h: 2.98 },
  right: { w: 6.5, h: 2.98 },
} as const;

const DS_TRUCK_FILE: Record<DsTruckBox, Record<DsTruckDir, string>> = {
  closed: {
    front: 'dstruck-front.png',
    back: 'dstruck-rear.png',
    left: 'dstruck-left.png',
    right: 'dstruck-right.png',
  },
  tarp: {
    front: 'dstruck-tarp-front.png',
    back: 'dstruck-tarp-rear.png',
    left: 'dstruck-tarp-left.png',
    right: 'dstruck-tarp-right.png',
  },
  white: {
    front: 'dstruck-white-front.png',
    back: 'dstruck-white-rear.png',
    left: 'dstruck-white-left.png',
    right: 'dstruck-white-right.png',
  },
};

/**
 * Xe hiện texture nào = phía nào của xe hướng về camera. `yaw` = hướng
 * đầu xe (atan2(dx, dz) như mesh 3D cũ); (camX, camZ) = vị trí camera.
 * Y hệt zombie 4 hướng (dsZombieDirFor, ngưỡng ±45°). Pure (không chạm
 * window/THREE) nên check node test trực tiếp được.
 */
export function dsTruckDirFor(
  yaw: number,
  x: number,
  z: number,
  camX: number,
  camZ: number,
): DsTruckDir {
  return dsZombieDirFor(yaw, x, z, camX, camZ);
}

/** 4 InstancedMesh billboard xe tải đỗ (mỗi hướng 1 texture), tiền tố
 *  tên do caller đặt (`dstruck-parked` cho xe tải đỗ — chỉ có xe đỗ). */
export type DsTruckMeshes = Record<DsTruckDir, THREE.InstancedMesh>;

const texByFile = new Map<string, THREE.Texture>();

function loadDsTruckTexture(dir: DsTruckDir, variant: DsTruckBox): THREE.Texture {
  const file = DS_TRUCK_FILE[variant][dir];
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
function makeDsTruckMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 });
  mat.customProgramCacheKey = () => 'dstruck-billboard-v1';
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
function hideDsTruckSlot(mesh: THREE.InstancedMesh, i: number): void {
  dsDummy.position.set(0, -50, 0);
  dsDummy.rotation.set(0, 0, 0);
  dsDummy.scale.setScalar(0.01);
  dsDummy.updateMatrix();
  mesh.setMatrixAt(i, dsDummy.matrix);
}

/**
 * 1 InstancedMesh billboard cho MỖI hướng xe (4 mesh, 4 draw call khi
 * cờ bật — InstancedMesh chỉ mang 1 map nên không gộp 4 texture vào
 * 1 mesh được). `variant` chọn bộ texture thùng ('closed' mặc định —
 * xe lái gọi không truyền variant nên giữ thùng xám gốc; xe đỗ tạo
 * 3 bộ riêng closed/tarp/white). Trả null khi cờ tắt (không có xe 3D
 * cũ để về — xe tải đỗ biến mất hẳn). Ghi sẵn instanceColor trắng +
 * giấu mọi slot để frame đầu không hiện xe rác.
 */
export function createDsTruckMeshes(count: number, prefix: string, variant: DsTruckBox = 'closed'): DsTruckMeshes | null {
  if (!DSTRUCK_ENABLED || count <= 0) return null;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0); // y ∈ [0,1]: gốc quad tại mặt đất
  const meshes = {} as DsTruckMeshes;
  (Object.keys(DS_TRUCK_FILE[variant]) as DsTruckDir[]).forEach((dir) => {
    const mesh = new THREE.InstancedMesh(geo, makeDsTruckMaterial(loadDsTruckTexture(dir, variant)), count);
    mesh.frustumCulled = false;
    mesh.name = `${prefix}-${dir}`;
    for (let i = 0; i < count; i++) {
      hideDsTruckSlot(mesh, i);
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
 * để đổi hướng giữa chừng không lệch màu. Rộng/cao theo DS_TRUCK_SIZE
 * của hướng đó (trước/sau hẹp hơn profile).
 */
export function setDsTruckInstance(
  meshes: DsTruckMeshes,
  i: number,
  dir: DsTruckDir,
  x: number,
  z: number,
  colorHex: number,
): void {
  tmpColor.setHex(colorHex);
  (Object.keys(meshes) as DsTruckDir[]).forEach((d) => {
    if (d === dir) {
      dsDummy.position.set(x, 0, z);
      dsDummy.rotation.set(0, 0, 0);
      dsDummy.scale.set(DS_TRUCK_SIZE[d].w, DS_TRUCK_SIZE[d].h, 1);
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
export function hideDsTruckInstance(meshes: DsTruckMeshes, i: number): void {
  (Object.values(meshes) as THREE.InstancedMesh[]).forEach((m) => hideDsTruckSlot(m, i));
}

// ---------- Blob shadow cho xe DS ----------

/** Texture bóng blob (radial gradient nâu-đen, tâm 0,5 → tan ở rìa) —
 *  cùng pattern dsanimal3d.ts. Node-safe: trả null khi không có
 *  document (check node không gọi tới vì DSTRUCK_ENABLED false). */
function makeDsTruckBlobTexture(): THREE.CanvasTexture | null {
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
 * call khi cờ bật). Xe tải đỗ không có mesh 3D (castShadow) nên không
 * có bóng thật — blob này neo xe xuống đất. Trả null khi cờ tắt. Tên
 * mesh do caller đặt (`dstruck-parked-blob`) để autotest đếm.
 */
export function createDsTruckBlobMesh(count: number, name: string): THREE.InstancedMesh | null {
  if (!DSTRUCK_ENABLED || count <= 0) return null;
  const tex = makeDsTruckBlobTexture();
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
  for (let i = 0; i < count; i++) hideDsTruckBlobInstance(mesh, i);
  return mesh;
}

/** Ghi 1 bóng blob: ellipse nửa rộng `halfW` (ngang xe) × nửa dài
 *  `halfL` (dọc xe) tại (x, z), xoay theo yaw xe, y = 0,04 (như bóng
 *  cây DSTREE_BLOB_Y — đủ cao tránh z-fight với mặt đất). */
export function setDsTruckBlobInstance(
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
export function hideDsTruckBlobInstance(mesh: THREE.InstancedMesh, i: number): void {
  hideDsTruckSlot(mesh, i);
}
