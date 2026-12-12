// PLACEHOLDER (đợt 30): toàn bộ texture cây dưới đây là ẢNH AI làm mẫu test tạm — art cuối vẽ lại bằng tay/Aseprite sau, KHÔNG dán art AI vào game làm bản cuối.
// PROTOTYPE — cây 2D billboard kiểu Don't Starve (mặc định BẬT từ
// đợt 35, user lệnh 2026-12-12: vào là thấy đồ họa mới; ?dstree=0
// mới tắt, về cây 3D cũ).
// Thành phố vẫn 3D; chỉ cây được thay bằng sprite 2D luôn xoay quanh
// trục Y để hướng về camera (billboard TRỤ, đúng kiểu Don't Starve).
//
// Sprite hiện tại là ẢNH AI làm MẪU test (xem ~/workspace/pilot-previews/
// dstree/): nền trắng đã tách thành alpha bằng PIL, KHÔNG phải art cuối.
// Nếu user chốt hướng này, art cuối phải vẽ lại bằng tay/Aseprite trước
// khi merge (xem quy tắc art đứng).
//
// Đợt 2: 5 mẫu — lá rộng v2 (đậm hơn, thay v1 nhạt), phượng, cau, thông,
// đa. Tỉ lệ rộng/cao đo từ PNG đã trim (xem process-dstree2.py).
//
// Đợt 3: bóng blob dưới gốc + chìm gốc 0,25m để cây "dán" vào mặt đất
// (đợt 2 user chê cây với đất không liên kết: không bóng tiếp xúc,
// sprite không ăn sáng, mép dưới quad cắt ngang). Bóng tái dùng pattern
// blob đợt 21 herostand (đĩa CircleGeometry + texture canvas vẽ 1 lần),
// +1 draw call. Địa hình phẳng nên chìm gốc an toàn.
//
// Đợt 4: công tắc chìm gốc — ?dstree=1&sink=1 bật chìm −0,25m (đáy quad
// dưới mặt đất). Mặc định KHÔNG chìm (user chốt 2026-12-11: không chìm
// đẹp ngang, thậm chí hơn ở cự ly gần vì thấy trọn rễ vẽ tay). Chỉ đổi
// offset y của quad; bóng blob giữ nguyên cả hai chế độ (bóng là thứ neo
// cây xuống đất, vẫn cần).
//
// Node-safe: file này được import bởi cityMesh.ts mà các check node
// (check_3d_city*.mjs) bundle + chạy bằng node — nên KHÔNG chạm window/
// document/TextureLoader ở top-level; texture chỉ load trong
// createDstreeBillboards (chỉ chạy trong trình duyệt, khi cờ bật).

import * as THREE from 'three';
import { patchDsNightShader } from './dsnight3d';

/** BẬT MẶC ĐỊNH (đợt 35): cây 2D luôn bật, chỉ tắt khi ?dstree=0
 *  (opt-out, về cây 3D cũ). Trong node (check) luôn false. */
export const DSTREE_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('dstree') !== '0';

/**
 * Chiều cao cây 3D hiện tại ở scale 1 (cityMesh.ts mục 7): thân cao 2,6m,
 * tán Dodecahedron r=2,1 tâm y=3,6, dẹt 0,85 → đỉnh 3,6 + 2,1*0,85 = 5,385m.
 * Billboard lấy đúng chiều cao này × scale của từng cây.
 */
export const DSTREE_TREE_HEIGHT = 5.4;

/** Đợt 2: nới rộng tất cả ~1,15× so với đợt 1 (sprite đợt 1 hẹp hơn tán
 *  3D: rộng 3,08m so với 4,2m). Width thực = h × aspect × WIDEN. */
const DSTREE_WIDEN = 1.15;

/** Đợt 3: chìm gốc — hạ quad xuống để thân "cắm" vào đất, mép dưới
 *  biến mất dưới mặt đất. Đỉnh quad vẫn đúng chiều cao cây (scale y
 *  cộng thêm DSTREE_SINK). */
const DSTREE_SINK = 0.25;

/** Đợt 4: công tắc chìm gốc — `sink=1` bật chìm (đáy quad dưới mặt đất
 *  0,25m như đợt 3). Mặc định TẮT (user chốt 2026-12-11: không chìm làm
 *  mặc định). Node-safe như DSTREE_ENABLED. */
export const DSTREE_SINK_ENABLED: boolean =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('sink') === '1';

/** Đợt 3: bóng blob nằm sát đất — đủ cao để tránh z-fight với mặt đất
 *  phẳng, kèm polygonOffset chống nhấp nháy ở zoom xa. */
const DSTREE_BLOB_Y = 0.04;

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
 * cho ra đúng kích thước mét; đợt 3 gốc quad chìm DSTREE_SINK dưới mặt
 * đất (position.y = -DSTREE_SINK, scale.y = h + DSTREE_SINK) nên đỉnh
 * vẫn đúng chiều cao cây mà mép dưới không lộ — đợt 4 thêm công tắc
 * ?sink=1 để bật chìm, mặc định TẮT (xem DSTREE_SINK_ENABLED). Sway
 * gốc đứng yên
 * (biên độ × position.y nên y=0 không đung đưa).
 * alphaTest 0.5 (không dùng transparent → tránh lỗi sort), frustumCulled
 * = false (bài học đợt 21: boundingSphere của InstancedMesh bị cache rồi
 * cull sai). Sway nhẹ ±0,05 rad theo thời gian (uTime cập nhật ở
 * onBeforeRender, không cần chạm vòng animate của main3d).
 *
 * Đợt 32 treemap — nằm phẳng khi camera dốc: billboard đứng nhìn từ
 * trên cao (map mode kéo phi xuống 0.24, góc nâng ~76°) xẹp thành vệt
 * mỏng (chiều cao chiếu chỉ còn cos(góc nâng) ≈ 0,24). Shader tính
 * sinElev = sin(góc nâng camera) = toCamFull.y / |toCamFull| rồi
 * flatF = smoothstep(0.85, 0.95, sinElev): trục dọc quad xoay dần từ
 * Y sang -fwdV (ngược hướng ngang tới camera) để sprite nằm phẳng
 * trên mặt đất như tán nhìn từ trên xuống, nâng 0,15m chống z-fight
 * với đất/bóng blob, sway tắt dần theo (1 - flatF). Chiều dài khi
 * phẳng co từ chiều cao sprite về đúng chiều rộng tán (iscale.x) để
 * mọi mẫu đều thành blob gần tròn như tán 3D nhìn từ trên (không thì
 * cau/thông hẹp vẫn thành vệt dài). Góc chơi thường phi 0.66
 * (sinElev ≈ 0,79) và map mặc định phi 0.64 (≈ 0,80) nằm dưới ngưỡng
 * 0,85 nên KHÔNG đổi; chỉ góc dốc phi ≲ 0,55 mới phẳng dần. Pháp
 * tuyến khi phẳng là rightV × (-fwdV) = +Y nên FrontSide không bị
 * cull khi nhìn từ trên xuống.
 *
 * Đợt 34 treemapnear — cổng flatF theo khoảng cách: mắt xác nhận
 * (pilot-previews/treemapnear34) cây GẦN (dist 20m, phi 0,24–0,4)
 * nằm bẹp đọc như cây đổ — thân/cành nâu nằm dài trên cỏ, khác hẳn
 * tán 3D cũ cùng góc; còn ở xa (map/overview dist ≥ 100m) blob
 * phẳng đọc đúng như tán nhìn từ trên. Nên flatF nhân thêm
 * smoothstep(40, 50, |toCamFull|): chỉ phẳng khi cây đủ xa camera
 * (đang xem map/overview), zoom gần giữ billboard đứng. Ngưỡng
 * 40–50m (không phải 25m): ở dist 20m cây ở rìa khung đã cách
 * camera 30–40m nên cổng 25–35m vẫn để cây rìa nằm bẹp (đã thử,
 * xem fixed/); cổng theo chiều cao camera cũng đã thử nhưng render
 * không đổi so với bản 25–35m nên giữ cơ chế theo khoảng cách từng
 * cây đã chứng minh chạy được. Đồng thời loại luôn trường hợp gần
 * gây chườm chân tường (billboard đứng không vươn ngang nên không
 * chạm tường); ở xa blob nhỏ, mắt không thấy chườm tường ở
 * dist 100–300.
 */
function makeBillboardMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 });
  mat.customProgramCacheKey = () => 'dstree-billboard-v5'; // đợt 36: gradient tối về gốc ban đêm qua dsnight (vDsNightY) — xem dsnight3d.ts
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    // Đợt 30 dsnight: tint theo giờ (đêm về ~0,335 xám) — xem dsnight3d.ts.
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
          // Mặt trước của quad (+Z local) phải hướng VỀ camera thì
          // FrontSide mới không cull: với X→rightV, Y→up thì pháp tuyến
          // = rightV × up = (-rz, 0, rx); muốn bằng hướng tới camera
          // (tx, 0, tz) thì rightV = (tz, 0, -tx). (Dấu ngược lại làm
          // toàn bộ billboard bị backface-cull → cây biến mất.)
          'vec3 rightV = hLen > 0.001 ? vec3(toCam.z / hLen, 0.0, -toCam.x / hLen) : vec3(1.0, 0.0, 0.0);',
          // Đợt 32 treemap — nằm phẳng khi camera dốc (xem comment trên
          // makeBillboardMaterial): sinElev = sin góc nâng của camera;
          // flatF 0→1 khi sinElev 0.85→0.95. Trục dọc quad xoay từ Y
          // sang -fwdV (ngược hướng ngang tới camera) để pháp tuyến
          // khi phẳng là +Y (nhìn từ trên xuống vẫn thấy mặt trước).
          'float sinElev = clamp(toCamFull.y / max(length(toCamFull), 0.001), 0.0, 1.0);',
          'float flatF = smoothstep(0.85, 0.95, sinElev);',
          // Đợt 34 treemapnear — cổng theo khoảng cách từng cây (xem
          // comment trên makeBillboardMaterial): chỉ phẳng khi cây
          // cách camera 40→50m (đang xem map/overview); zoom gần giữ
          // billboard đứng, cây gần khỏi nằm bẹp thành cây đổ.
          // Ngưỡng 40–50 (không phải 25–35): ở dist 20m cây rìa
          // khung đã cách camera 30–40m.
          'flatF *= smoothstep(40.0, 50.0, length(toCamFull));',
          'vec3 fwdV = hLen > 0.001 ? vec3(toCam.x / hLen, 0.0, toCam.z / hLen) : vec3(0.0, 0.0, 1.0);',
          'vec3 vertV = mix(vec3(0.0, 1.0, 0.0), -fwdV, flatF);',
          // Sway: nghiêng ~±0,05 rad, biên độ tăng theo chiều cao, pha lệch
          // theo vị trí để cây không đung đưa đồng bộ. Tắt dần khi nằm
          // phẳng (sway ngang vô nghĩa trên quad nằm đất).
          'float sway = sin(uTime * 0.9 + ipos.x * 0.35 + ipos.z * 0.27) * 0.05 * (position.y * iscale.y) * (1.0 - flatF);',
          // Nâng quad khi phẳng: world y = ipos.y + flatF*(0.15-ipos.y)
          // = 0,15m khi phẳng hẳn (trừ sink −0,25 thì nâng bù), chống
          // z-fight với mặt đất (y=0) và bóng blob (y=0,04). Chiều dài
          // khi phẳng co về chiều rộng tán (iscale.x) để blob gần tròn
          // như tán 3D nhìn từ trên xuống (cau/thông hẹp khỏi vệt dài).
          'vec3 wp3 = ipos + rightV * (position.x * iscale.x + sway) + vertV * (position.y * mix(iscale.y, iscale.x, flatF)) + vec3(0.0, flatF * (0.15 - ipos.y), 0.0);',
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
  // Đợt 4: mặc định không chìm (đáy quad đúng mặt đất, scale.y = h);
  // sink=1 → chìm DSTREE_SINK (scale.y = h + sink, đỉnh không đổi).
  const sink = DSTREE_SINK_ENABLED ? DSTREE_SINK : 0;
  spots.forEach((t, i) => {
    const h = DSTREE_TREE_HEIGHT * variant.heightMul * t.scale;
    dummy.position.set(t.x, -sink, t.z);
    dummy.scale.set(h * variant.aspect * DSTREE_WIDEN, h + sink, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/**
 * Đợt 3 — texture bóng blob cho cây: radial gradient nâu-đen ấm, tâm mờ
 * 0,5 → tan hết ở rìa (theo pattern blob đợt 21 herostand, nhưng KHÔNG
 * vòng vàng, chỉ bóng + chút nâu đất). Canvas vẽ 1 lần, dùng chung cho
 * mọi cây. Node-safe: trả null khi không có document (check node không
 * gọi tới vì DSTREE_ENABLED false).
 */
function makeDstreeBlobTexture(): THREE.CanvasTexture | null {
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
 * Đợt 3 — 1 InstancedMesh đĩa bóng dưới gốc mọi cây (+1 draw call).
 * Đĩa CircleGeometry nằm phẳng (rotateX -90°), y = DSTREE_BLOB_Y,
 * bán kính = 0,5 × chiều rộng tán (w = h × aspect × WIDEN) → đa rộng
 * nhất thì bóng to nhất. Bóng tĩnh tại gốc (sway chỉ ±0,05 rad nên
 * không cần bóng đung đưa theo ngọn). transparent + depthWrite false
 * (như marker người chơi đợt 21) + polygonOffset chống z-fight ở
 * zoom xa. frustumCulled=false như billboard.
 */
function makeBlobMesh(trees: ReadonlyArray<DstreeSpot>): THREE.InstancedMesh | null {
  if (trees.length === 0) return null;
  const tex = makeDstreeBlobTexture();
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
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, mat, trees.length);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  trees.forEach((t, i) => {
    const v = variantFor(t.x, t.z);
    const h = DSTREE_TREE_HEIGHT * v.heightMul * t.scale;
    const r = 0.5 * h * v.aspect * DSTREE_WIDEN;
    dummy.position.set(t.x, DSTREE_BLOB_Y, t.z);
    dummy.scale.set(r, 1, r);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/**
 * Tạo 1 InstancedMesh billboard cho mỗi mẫu (5 mẫu đợt 2) + 1 InstancedMesh
 * đĩa bóng blob dưới gốc mọi cây (đợt 3, +1 draw call) cho toàn bộ cây
 * của quận. Trả null khi cờ tắt (caller giữ cây 3D). Group trả về được
 * add vào group thành phố nên vòng đời/dispose theo quận như mesh cây 3D.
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
  geo.translate(0, 0.5, 0); // y ∈ [0,1]: gốc quad tại mặt đất (trừ DSTREE_SINK khi đặt instance)
  const group = new THREE.Group();
  group.name = 'dstree-billboards';
  for (const v of VARIANTS) {
    const mesh = makeOneMesh(buckets.get(v.key) ?? [], v, texByKey.get(v.key)!, geo);
    if (mesh) group.add(mesh);
  }
  const blob = makeBlobMesh(trees);
  if (blob) group.add(blob);
  return group;
}
