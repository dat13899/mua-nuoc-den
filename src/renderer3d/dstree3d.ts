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
// Đợt 2: 5 mẫu — lá rộng v2 (đậm hơn, thay v1 nhạt), phượng, cau, thông,
// đa. Tỉ lệ rộng/cao đo từ PNG đã trim (xem process-dstree2.py).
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

/** Đợt 2: nới rộng tất cả ~1,15× so với đợt 1 (sprite đợt 1 hẹp hơn tán
 *  3D: rộng 3,08m so với 4,2m). Width thực = h × aspect × WIDEN. */
const DSTREE_WIDEN = 1.15;

interface DstreeVariant {
  key: string;
  file: string;
  /** Tỉ lệ rộng/cao đo từ PNG đã trim (512px rộng). */
  aspect: number;
  /** Nhân chiều cao cơ bản: đa to hơn, cau cao hơn. */
  heightMul: number;
  /** Tỉ lệ phân bổ; tổng = 1. Đa là cây lớn hiếm nên chỉ 10%. */
  share: number;
}

const VARIANTS: DstreeVariant[] = [
  { key: 'broad', file: 'dstree-broadleaf.png', aspect: 512 / 898, heightMul: 1.0, share: 0.4 },
  { key: 'phuong', file: 'dstree-phuong.png', aspect: 512 / 882, heightMul: 1.0, share: 0.2 },
  { key: 'cau', file: 'dstree-cau.png', aspect: 512 / 1118, heightMul: 1.15, share: 0.15 },
  { key: 'ever', file: 'dstree-evergreen.png', aspect: 512 / 1616, heightMul: 1.0, share: 0.15 },
  { key: 'da', file: 'dstree-da.png', aspect: 512 / 575, heightMul: 1.25, share: 0.1 },
];

export interface DstreeSpot {
  x: number;
  z: number;
  scale: number;
}

/** Hash vị trí ổn định, chia cây theo share của từng mẫu. */
function spotHash(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function variantFor(x: number, z: number): DstreeVariant {
  const h = spotHash(x, z);
  let acc = 0;
  for (const v of VARIANTS) {
    acc += v.share;
    if (h < acc) return v;
  }
  return VARIANTS[VARIANTS.length - 1];
}

const texByKey = new Map<string, THREE.Texture>();

function loadDstreeTextures(): void {
  for (const v of VARIANTS) {
    if (!texByKey.has(v.key)) {
      const tex = new THREE.TextureLoader().load(`/textures/${v.file}`);
      tex.colorSpace = THREE.SRGBColorSpace;
      texByKey.set(v.key, tex);
    }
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
  variant: DstreeVariant,
  map: THREE.Texture,
  geo: THREE.PlaneGeometry,
): THREE.InstancedMesh | null {
  if (spots.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geo, makeBillboardMaterial(map), spots.length);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  spots.forEach((t, i) => {
    const h = DSTREE_TREE_HEIGHT * variant.heightMul * t.scale;
    dummy.position.set(t.x, 0, t.z);
    dummy.scale.set(h * variant.aspect * DSTREE_WIDEN, h, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/**
 * Tạo 1 InstancedMesh billboard cho mỗi mẫu (5 mẫu đợt 2) cho toàn bộ
 * cây của quận. Trả null khi cờ tắt (caller giữ cây 3D). Group trả về
 * được add vào group thành phố nên vòng đời/dispose theo quận như mesh
 * cây 3D.
 */
export function createDstreeBillboards(trees: ReadonlyArray<DstreeSpot>): THREE.Group | null {
  if (!DSTREE_ENABLED || trees.length === 0) return null;
  loadDstreeTextures();
  const buckets = new Map<string, DstreeSpot[]>();
  for (const t of trees) {
    const v = variantFor(t.x, t.z);
    const list = buckets.get(v.key);
    if (list) list.push(t);
    else buckets.set(v.key, [t]);
  }
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0); // y ∈ [0,1]: gốc quad tại mặt đất
  const group = new THREE.Group();
  group.name = 'dstree-billboards';
  for (const v of VARIANTS) {
    const mesh = makeOneMesh(buckets.get(v.key) ?? [], v, texByKey.get(v.key)!, geo);
    if (mesh) group.add(mesh);
  }
  return group;
}
