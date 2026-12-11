// PROTOTYPE — cây 2D billboard kiểu Don't Starve (?dstree=1).
// Thành phố vẫn 3D; chỉ cây được thay bằng sprite 2D luôn xoay quanh
// trục Y để hướng về camera (billboard TRỤ, đúng kiểu Don't Starve).
// Mặc định TẮT — game không đổi gì khi không có ?dstree=1.
//
// Sprite hiện tại là ẢNH AI làm MẪU test (xem ~/workspace/pilot-previews/
// dstree/): nền trắng đã tách thành alpha bằng PIL, KHÔNG phải art cuối.
// Nếu user chốt hướng này, art cuối phải vẽ lại bằng tay/Aseprite trước
// khi merge (xem quy tắc art đứng).
//
// Node-safe: file này được import bởi cityMesh.ts mà các check node
// (check_3d_city*.mjs) bundle + chạy bằng node — nên KHÔNG chạm window/
// document/TextureLoader ở top-level; texture chỉ load trong
// createDstreeBillboards (chỉ chạy trong trình duyệt, khi cờ bật).

import * as THREE from 'three';

/** Bật bằng ?dstree=1 lúc boot. Trong node (check) luôn false. */
export const DSTREE_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dstree') === '1';

/**
 * Chiều cao cây 3D hiện tại ở scale 1 (cityMesh.ts mục 7): thân cao 2,6m,
 * tán Dodecahedron r=2,1 tâm y=3,6, dẹt 0,85 → đỉnh 3,6 + 2,1*0,85 = 5,385m.
 * Billboard lấy đúng chiều cao này × scale của từng cây.
 */
export const DSTREE_TREE_HEIGHT = 5.4;

/** Tỉ lệ rộng/cao đo từ PNG đã crop (512×897 lá rộng, 512×1616 thông). */
const BROAD_ASPECT = 512 / 897;
const EVER_ASPECT = 512 / 1616;

export interface DstreeSpot {
  x: number;
  z: number;
  scale: number;
}

/** Hash vị trí ổn định: ~70% lá rộng, ~30% thông. */
function spotHash(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

let texBroad: THREE.Texture | null = null;
let texEver: THREE.Texture | null = null;

function loadDstreeTextures(): void {
  if (!texBroad) {
    texBroad = new THREE.TextureLoader().load('/textures/dstree-broadleaf.png');
    texBroad.colorSpace = THREE.SRGBColorSpace;
  }
  if (!texEver) {
    texEver = new THREE.TextureLoader().load('/textures/dstree-evergreen.png');
    texEver.colorSpace = THREE.SRGBColorSpace;
  }
}

/**
 * Billboard trụ qua onBeforeCompile trên MeshBasicMaterial: thay
 * #include <project_vertex> bằng code tự tính vị trí world — lấy vị trí
 * instance từ cột dịch chuyển của instanceMatrix, xoay quad quanh Y để
 * mặt phẳng chứa trục Y và vuông góc với hướng nhìn ngang tới camera.
 * Quad gốc PlaneGeometry(1,1) dời y∈[0,1] nên instance scale (w,h,1)
 * cho ra đúng kích thước mét, gốc đặt tại mặt đất.
 * alphaTest 0.5 (không dùng transparent → tránh lỗi sort), frustumCulled
 * = false (bài học đợt 21: boundingSphere của InstancedMesh bị cache rồi
 * cull sai). Sway nhẹ ±0,05 rad theo thời gian (uTime cập nhật ở
 * onBeforeRender, không cần chạm vòng animate của main3d).
 */
function makeBillboardMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 });
  mat.customProgramCacheKey = () => 'dstree-billboard-v1';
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
          '#endif',
          'vec3 toCam = cameraPosition - ipos;',
          'toCam.y = 0.0;',
          'float hLen = length(toCam);',
          // Mặt trước của quad (+Z local) phải hướng VỀ camera thì
          // FrontSide mới không cull: với X→rightV, Y→up thì pháp tuyến
          // = rightV × up = (-rz, 0, rx); muốn bằng hướng tới camera
          // (tx, 0, tz) thì rightV = (tz, 0, -tx). (Dấu ngược lại làm
          // toàn bộ billboard bị backface-cull → cây biến mất.)
          'vec3 rightV = hLen > 0.001 ? vec3(toCam.z / hLen, 0.0, -toCam.x / hLen) : vec3(1.0, 0.0, 0.0);',
          // Sway: nghiêng ~±0,05 rad, biên độ tăng theo chiều cao, pha lệch
          // theo vị trí để cây không đung đưa đồng bộ.
          'float sway = sin(uTime * 0.9 + ipos.x * 0.35 + ipos.z * 0.27) * 0.05 * (position.y * iscale.y);',
          'vec3 wp3 = ipos + rightV * (position.x * iscale.x + sway) + vec3(0.0, position.y * iscale.y, 0.0);',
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

function makeOneMesh(
  spots: DstreeSpot[],
  aspect: number,
  map: THREE.Texture,
  geo: THREE.PlaneGeometry,
): THREE.InstancedMesh | null {
  if (spots.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geo, makeBillboardMaterial(map), spots.length);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  spots.forEach((t, i) => {
    const h = DSTREE_TREE_HEIGHT * t.scale;
    dummy.position.set(t.x, 0, t.z);
    dummy.scale.set(h * aspect, h, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/**
 * Tạo 2 InstancedMesh billboard (lá rộng + thông) cho toàn bộ cây của
 * quận. Trả null khi cờ tắt (caller giữ cây 3D). Group trả về được add
 * vào group thành phố nên vòng đời/dispose theo quận như mesh cây 3D.
 */
export function createDstreeBillboards(trees: ReadonlyArray<DstreeSpot>): THREE.Group | null {
  if (!DSTREE_ENABLED || trees.length === 0) return null;
  loadDstreeTextures();
  const broad: DstreeSpot[] = [];
  const ever: DstreeSpot[] = [];
  for (const t of trees) (spotHash(t.x, t.z) < 0.7 ? broad : ever).push(t);
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0); // y ∈ [0,1]: gốc quad tại mặt đất
  const group = new THREE.Group();
  group.name = 'dstree-billboards';
  const broadMesh = makeOneMesh(broad, BROAD_ASPECT, texBroad!, geo);
  const everMesh = makeOneMesh(ever, EVER_ASPECT, texEver!, geo);
  if (broadMesh) group.add(broadMesh);
  if (everMesh) group.add(everMesh);
  return group;
}
