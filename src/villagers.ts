// Dân làng: the people who live in the village houses. By day they walk out to work (the rice fields,
// the river bank, the square), at dusk they walk home, and at night they are shut in behind their
// doors. The drowned batter at a door they find; if it breaks, someone is taken.
// Each one has their own look and pace, works in bursts, wanders, stops to chat with a neighbour,
// turns to look at you and sometimes greets you as you pass.

import { bake, blit, footShadow, sh } from './sprite_kit';
import type { VillagerRole } from './types';

// NPC v12 (redraw-chars): sheet dan lang 64x64 ve moi — girl/roles v12 +
// 8 sheet ten rieng (12 hang x 8 cot). Load luoi, fallback ve code cu neu
// anh chua san sang (nhu fisher 3bd5d36).
let girlSheetImg: HTMLImageElement | undefined;
let rolesSheetImg: HTMLImageElement | undefined;
const namedSheetImgs = new Map<string, HTMLImageElement>();
function folkSheet(src: string, slot: 'girl' | 'roles'): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  let img = slot === 'girl' ? girlSheetImg : rolesSheetImg;
  if (!img) {
    img = new Image();
    img.src = src;
    if (slot === 'girl') girlSheetImg = img;
    else rolesSheetImg = img;
  }
  return img.complete && img.naturalWidth > 0 ? img : undefined;
}
/** Sheet ten rieng v12 theo folkId (folkName(id): 1 Anh Sau … 8 Di Ut). */
const NAMED_BY_FOLK_ID = ['', 'anh_sau', 'co_ba', 'bac_tam', 'chi_tu', 'ong_ba', 'ba_hai', 'chu_bay', 'di_ut'];
function namedSheet(key: string): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  let img = namedSheetImgs.get(key);
  if (!img) {
    img = new Image();
    img.src = `/assets/pixel/npc_${key}_v12.png`;
    namedSheetImgs.set(key, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : undefined;
}
/** Hang trong sheet ten rieng v12 (12 hang: idle/walk/talk/wave x S/E/N). */
const NAMED_ROWS = { idle_S: 0, walk_S: 1, talk_S: 2, wave_S: 3, idle_E: 4, walk_E: 5, talk_E: 6, wave_E: 7, idle_N: 8, walk_N: 9, talk_N: 10, wave_N: 11 } as const;
/** Thu tu hang trong npc_roles.png + npc_role_portraits.png (= VILLAGER_ROLES). */
const FOLK_ROLE_ORDER: VillagerRole[] = ['CANH_GAC', 'NONG_DAN', 'THO', 'BUON_BAN', 'DAN_THUONG'];
/** Cot khung trong npc_roles.png: idle0, idle1, di x4, lam viec x2, vay tay. */
const ROLE_COLS = { idle0: 0, idle1: 1, walk0: 2, walk1: 3, walk2: 4, walk3: 5, work0: 6, work1: 7, wave0: 8 } as const;
/** Cot khung trong npc_girl.png: idle0, idle1, di x4. */
const GIRL_COLS = { idle0: 0, idle1: 1, walk0: 2, walk1: 3, walk2: 4, walk3: 5 } as const;

// --- Dam dong + Nguoi la v10: sheet PNG bake san (public/assets/pixel/npc_crowd.png) ---
// Luoi 64x64 chat 5x4; chi blit, khong ship pxl live. GameAssets load anh (assets.ts),
// game.ts dua img vao day qua setCrowdSheet; chua load xong thi ve cu (fallback).
//   row0: ba-gia, nam-tre, nam-tron-rau, nam-trung-nien, nu-dai
//   row1: nu-tre, nu-trung-nien, ong-gia, nguoi-la, bui-nu-tram
//   row2: toc-bac, toc-mai-dai, toc-ngan-nam, kid-walk, kid-lost
//   row3: militia-stand, militia-fire, stranger-idle, stranger-walk0, stranger-walk1
type CrowdSheetImage = HTMLImageElement | HTMLCanvasElement;
let crowdImg: CrowdSheetImage | null = null;
export function setCrowdSheet(img: CrowdSheetImage | null) { crowdImg = img; }
export function crowdSheetImg(): CrowdSheetImage | null { return crowdImg; }
export function crowdSheetReady(): boolean {
  if (!crowdImg) return false;
  if (crowdImg instanceof HTMLImageElement) return crowdImg.complete && crowdImg.naturalWidth > 0;
  return crowdImg.width > 0;
}
/** faceId 0..7 -> goc khung mat trong sheet + hang toc tren (headTop, do tu art moi) */
export const CROWD_FACES = [
  { sx: 0, sy: 0, headTop: 10 }, // 0 ba-gia (bui toc tren dinh)
  { sx: 64, sy: 0, headTop: 11 }, // 1 nam-tre
  { sx: 128, sy: 0, headTop: 11 }, // 2 nam-tron-rau
  { sx: 192, sy: 0, headTop: 11 }, // 3 nam-trung-nien
  { sx: 256, sy: 0, headTop: 11 }, // 4 nu-dai
  { sx: 0, sy: 64, headTop: 11 }, // 5 nu-tre
  { sx: 64, sy: 64, headTop: 10 }, // 6 nu-trung-nien (khan ran xanh)
  { sx: 128, sy: 64, headTop: 13 }, // 7 ong-gia (gu, dau thap hon)
];
/** Kieu toc mac dinh cua moi mat (toc mac dinh da ve san trong khung mat) */
export const CROWD_FACE_HAIR = [0, 3, 3, 3, 2, 0, 0, 1];
/** hairId 0..3 -> goc khung toc roi (bui-nu-tram, toc-bac, toc-mai-dai, toc-ngan-nam) */
export const CROWD_HAIR = [
  { sx: 256, sy: 64 },
  { sx: 0, sy: 128 },
  { sx: 64, sy: 128 },
  { sx: 128, sy: 128 },
];
export const CROWD_KID = { walk: { sx: 192, sy: 128 }, lost: { sx: 256, sy: 128 }, feetY: 52 };
export const CROWD_MILITIA = { stand: { sx: 0, sy: 192 }, fire: { sx: 64, sy: 192 }, feetY: 61 };
export const CROWD_STRANGER = { idle: { sx: 128, sy: 192 }, walk0: { sx: 192, sy: 192 }, walk1: { sx: 256, sy: 192 }, feetY: 61 };

export type Job = 'FARM' | 'FISH' | 'SQUARE';
type Act = 'WALK' | 'WORK' | 'IDLE' | 'TALK' | 'WAVE' | 'FLEE';

export interface Villager {
  x: number;
  y: number;
  house: number;
  /** GĐ3: id ban ghi VillageFolk vinh vien ma dan nay dang dai dien (undefined neu khong co) */
  folkId?: number;
  /** NPC v10: vai tro VillageFolk ma dan nay dai dien (de ve sheet girl / vai tro) */
  folkRole?: VillagerRole;
  job: Job;
  jx: number;
  jy: number;
  /** O dung rieng quanh diem lam viec (slot): moi nguoi 1 o, khong dung chong len nhau */
  ox: number;
  oy: number;
  role: string;
  state: 'OUT' | 'HOME' | 'TAKEN';
  seed: number;
  /** what they are doing now and for how long more */
  act: Act;
  actT: number;
  /** a nearby point they idly stroll to */
  wx: number;
  wy: number;
  face: number;
  walkT: number;
  moving: boolean;
  /** -1/0/1: head turned away, ahead, toward the viewer */
  look: number;
  lookT: number;
  blinkT: number;
  greetT: number;
  speed: number;
  look_: Look;
  /** Roster 3: Kẻ Bẫy — giây còn lại bị kẹt trong hố bùn (không di chuyển). */
  trapT?: number;
}

interface Look {
  skin: string;
  shirt: string;
  shirtLit: string;
  pants: string;
  hat: 'NON' | 'KHAN_RAN' | 'KHAN_VAN' | 'NONE';
  hair: string;
  woman: boolean;
  old: boolean;
  tall: number;
  /** Mat rieng v10 (0..7: ba-gia, nam-tre, nam-tron-rau, nam-trung-nien, nu-dai, nu-tre, nu-trung-nien, ong-gia) */
  faceId: number;
  /** Kieu toc roi v10 (0 bui-nu-tram, 1 toc-bac, 2 toc-mai-dai, 3 toc-ngan-nam) */
  hairId: number;
}

export interface Door {
  x: number;
  y: number;
  /** Seconds of battering left before it gives */
  hp: number;
}

const ROLE: Record<Job, string> = { FARM: 'HEALER', FISH: 'FISHER', SQUARE: 'LAMPWRIGHT' };
// Ao ba ba mau ruc theo nghe (audit 3.6): FARM vang/xanh la/do gach, FISH xanh bien/
// xanh ngoc/cham, SQUARE do/tim/cam — nhin 1 cai la biet nghe, khong con "ai cung be/trang".
const SHIRTS = [
  ['#c8a020', '#e8c040'],
  ['#4a8a2a', '#6aaa3e'],
  ['#c8502e', '#e87048'],
  ['#2a7a9a', '#4a9aba'],
  ['#2fa89a', '#4fc8ba'],
  ['#3a5a9a', '#5a7aba'],
  ['#c83040', '#e85060'],
  ['#8a2a6a', '#aa4a8a'],
  ['#e86a20', '#ff8a40'],
];
const JOB_SHIRTS: Record<Job, number[]> = { FARM: [0, 1, 2], FISH: [3, 4, 5], SQUARE: [6, 7, 8] };
const SKINS = ['#d8a878', '#c89060', '#b87c50', '#e0b088'];
const GREET = [
  'Chào con!',
  'Nay nước ròng sớm ha.',
  'Tối nay coi chừng nghen.',
  'Ghé nhà uống miếng nước nè.',
  'Cá lên nhiều lắm đó.',
  'Trời nắng dữ thần.',
  'Con chó nhà ai mà khôn quá.',
  'Ráng giữ làng nghe con.',
];

function rand(seed: number, k: number) {
  const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** O dung rieng quanh diem lam viec: spiral goc vang no dan theo thu tu tao, ban kinh
 *  40 + chi so*4 (40-132 world, ellipse y x0.75). Vong tron cu (30-42, ban kinh lap
 *  lai theo %3) co cap slot chi cach nhau 3 world nen dan chung diem lam viec dung
 *  chong len nhau; spiral no dan thi cap gan nhat cung cach ~26 world. */
function slotOffset(slotIndex: number): { x: number; y: number } {
  const a = (slotIndex * 2.39996) % (Math.PI * 2);
  const r = 40 + slotIndex * 4;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.75 };
}

export function makeLook(seed: number, job: Job): Look {
  const woman = rand(seed, 1) < 0.5;
  const old = rand(seed, 2) < 0.3;
  const picks = JOB_SHIRTS[job];
  const sh = SHIRTS[picks[Math.floor(rand(seed, 3) * picks.length)]];
  const hats: Look['hat'][] = woman ? ['NON', 'KHAN_VAN', 'NONE', 'NON'] : ['NON', 'KHAN_RAN', 'NONE', 'NON'];
  // Mat rieng v10 theo gioi + tuoi (mat da 25px, mat 5px); toc roi doi kieu
  // 35% so voi toc mac dinh cua mat (nu: bui/mai-dai, nam: toc-bac/ngan)
  let faceId: number;
  if (woman && old) faceId = 0;
  else if (woman) faceId = [4, 5, 6][Math.floor(rand(seed, 9) * 3)];
  else if (old) faceId = 7;
  else faceId = [1, 2, 3][Math.floor(rand(seed, 9) * 3)];
  let hairId = CROWD_FACE_HAIR[faceId];
  // Chi doi toc khi mat tre/trung nien (toc den doi toc den, toc bac doi toc bac);
  // nguoi gia giu toc bac mac dinh (toc den chong len toc trang thanh 2 mau lech)
  if (faceId !== 0 && faceId !== 7 && rand(seed, 10) < 0.35) {
    const alt = woman ? [0, 2] : [1, 3];
    hairId = alt[Math.floor(rand(seed, 11) * alt.length)];
  }
  return {
    skin: SKINS[Math.floor(rand(seed, 4) * SKINS.length)],
    shirt: sh[0],
    shirtLit: sh[1],
    pants: rand(seed, 5) < 0.5 ? '#2a2420' : '#3a3438',
    hat: hats[Math.floor(rand(seed, 6) * hats.length)],
    hair: old ? '#a8a49c' : '#1a1210',
    woman,
    old,
    tall: rand(seed, 7) < 0.35 ? 2 : 0,
    faceId,
    hairId,
  };
}

/** One more villager moving into house `house` (a rescued family member) */
export function newVillager(house: number, door: Door, job: Job, spot: { x: number; y: number }): Villager {
  const seed = Math.random() * 100;
  const so = job === 'SQUARE' ? { x: 0, y: 0 } : slotOffset(Math.floor(seed * 10));
  return {
    x: door.x, y: door.y, house, job, jx: spot.x, jy: spot.y, ox: so.x, oy: so.y, role: ROLE[job], state: 'OUT', seed,
    act: 'WALK', actT: 0, wx: spot.x + so.x, wy: spot.y + so.y, face: 1, walkT: 0, moving: false, look: 0, lookT: 2, blinkT: 3, greetT: 0,
    speed: 36 + rand(seed, 8) * 18, look_: makeLook(seed, job),
  };
}

export function placeVillagers(
  houses: { x: number; y: number; w: number; h: number }[],
  jobSpot: (job: Job, i: number, house: { x: number; y: number; w: number; h: number }) => { x: number; y: number },
  village?: { x: number; y: number; r: number }
): { people: Villager[]; doors: Door[] } {
  const doors = houses.map((h) => ({ x: h.x + h.w / 2, y: h.y + h.h + 14, hp: 8 }));
  const people: Villager[] = [];
  // San lang chi chua toi da 4 nguoi quet don: thua thi ra dong, khoi dong 1 cho
  let squareN = 0;
  houses.forEach((_h, i) => {
    const n = 1 + (i % 3 === 0 ? 1 : 0);
    for (let k = 0; k < n && people.length < 24; k++) {
      // A house far from the square works the fields and the bank, not the square:
      // nobody walks halfway across the map to sweep the yard every morning
      const far = village !== undefined && Math.hypot(_h.x + _h.w / 2 - village.x, _h.y + _h.h / 2 - village.y) > village.r * 1.6;
      const jobs: Job[] = far ? ['FARM', 'FISH'] : ['FARM', 'FISH', 'SQUARE'];
      let job: Job = jobs[(i + k) % jobs.length];
      if (job === 'SQUARE' && squareN >= 4) job = 'FARM';
      if (job === 'SQUARE') squareN++;
      const s = jobSpot(job, people.length, _h);
      const seed = Math.random() * 100;
      // Dan san giu o luoi 96 thay cho slot tron: ox/oy = 0 de tam o cach nhau dung 96
      const so = job === 'SQUARE' ? { x: 0, y: 0 } : slotOffset(people.length);
      people.push({
        x: doors[i].x, y: doors[i].y, house: i, job, jx: s.x, jy: s.y, ox: so.x, oy: so.y, role: ROLE[job], state: 'OUT', seed,
        act: 'WALK', actT: 0, wx: s.x + so.x, wy: s.y + so.y, face: 1, walkT: 0, moving: false, look: 0, lookT: 2, blinkT: 3, greetT: 0,
        speed: 36 + rand(seed, 8) * 18, look_: makeLook(seed, job),
      });
    }
  });
  return { people, doors };
}

/** Work hours are 0.08..0.46 of the day; the rest of the time they are home */
export function updateVillagers(
  people: Villager[],
  doors: Door[],
  dt: number,
  t01: number,
  px: number,
  py: number,
  say: (v: Villager, text: string) => void,
  danger?: (x: number, y: number) => boolean,
  /** Can a villager step onto (x, y) from (fx, fy)? False = water too deep to wade */
  canStep?: (x: number, y: number, fx: number, fy: number) => boolean
) {
  const working = t01 > 0.08 && t01 < 0.46;
  // Dich dung ma nam trong nha (hoac vung nuoc sau) thi dan ket o tuong mai khong toi:
  // doi sang diem gan nhat di duoc quanh dich cu (vong 28/52, 8 huong). Chi chay khi
  // dich that su khong di duoc nen khong ton them chi phi moi khung.
  const nudgeTarget = (tx: number, ty: number, fx: number, fy: number): [number, number] => {
    if (!canStep || canStep(tx, ty, fx, fy)) return [tx, ty];
    for (const r of [28, 52]) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const nx = tx + Math.cos(a) * r;
        const ny = ty + Math.sin(a) * r;
        if (canStep(nx, ny, fx, fy)) return [nx, ny];
      }
    }
    return [tx, ty];
  };
  for (const v of people) {
    if (v.state === 'TAKEN') continue;
    // Roster 3: Kẻ Bẫy — đang kẹt hố bùn thì đứng yên 2s (không đi, không
    // làm việc), hết thì đi tiếp. Đếm ngược ở đây để kẹt cả ban ngày.
    if ((v.trapT ?? 0) > 0) {
      v.trapT = Math.max(0, (v.trapT ?? 0) - dt);
      v.moving = false;
      continue;
    }
    const door = doors[v.house];
    if (v.state === 'HOME') {
      if (working) {
        v.state = 'OUT';
        v.act = 'WALK';
      } else continue;
    }
    v.lookT -= dt;
    v.blinkT -= dt;
    v.greetT -= dt;
    if (v.blinkT < -0.15) v.blinkT = 2 + Math.random() * 4;
    if (v.lookT <= 0) {
      v.lookT = 1.5 + Math.random() * 3;
      v.look = Math.floor(Math.random() * 3) - 1;
    }
    let tx: number;
    let ty: number;
    // Chieu toi ve nha ma co Nguoi Chim gan ben: co gio chay thang ve cua, nhanh gap doi
    const fleeing = !working && danger !== undefined && danger(v.x, v.y);
    if (!working) {
      v.act = fleeing ? 'FLEE' : 'WALK';
      tx = door.x;
      ty = door.y;
    } else if (v.act === 'WALK') {
      const nt = nudgeTarget(v.jx + v.ox, v.jy + v.oy, v.x, v.y);
      tx = nt[0];
      ty = nt[1];
    } else {
      tx = v.wx;
      ty = v.wy;
    }
    const dx = tx - v.x;
    const dy = ty - v.y;
    const d = Math.hypot(dx, dy);
    const pd = Math.hypot(px - v.x, py - v.y);
    v.moving = false;
    if (d > 4 && v.act !== 'TALK' && v.act !== 'WAVE') {
      // slow down near the target, and a little weave so nobody walks on rails
      const sp = Math.min(d, v.speed * dt * (v.look_.old ? 0.8 : 1) * (v.act === 'FLEE' ? 1.8 : 1));
      const weave = Math.sin(v.walkT * 0.7 + v.seed) * 0.25;
      let mx = (dx / d) * sp - (dy / d) * sp * weave;
      let my = (dy / d) * sp + (dx / d) * sp * weave;
      // Never wade into water too deep to walk: at the bank, slide along the shore
      // toward the goal instead of cutting straight across the river; if no step
      // along the bank works, wait here — better than swimming
      let blocked = false;
      if (canStep && !canStep(v.x + mx, v.y + my, v.x, v.y)) {
        blocked = true;
        for (const ang of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
          const c = Math.cos(ang);
          const sn = Math.sin(ang);
          const ax = mx * c - my * sn;
          const ay = mx * sn + my * c;
          if (!canStep(v.x + ax, v.y + ay, v.x, v.y)) continue;
          if (Math.hypot(tx - (v.x + ax), ty - (v.y + ay)) > d + 6) continue;
          mx = ax;
          my = ay;
          blocked = false;
          break;
        }
      }
      if (!blocked) {
        v.x += mx;
        v.y += my;
        v.walkT += dt * v.speed * (v.act === 'FLEE' ? 0.3 : 0.16);
        v.moving = true;
        if (Math.abs(dx) > 2) v.face = dx > 0 ? 1 : -1;
      }
    } else if (!working) {
      v.state = 'HOME';
      continue;
    } else if (v.act === 'WALK') {
      v.act = 'WORK';
      v.actT = 6 + Math.random() * 10;
    }
    if (!working) continue;
    // someone you walk up to turns toward you, and now and then says something
    if (pd < 80 && !v.moving) {
      v.face = px > v.x ? 1 : -1;
      v.look = 1;
      if (v.greetT <= 0 && v.act !== 'TALK') {
        v.greetT = 25 + Math.random() * 30;
        v.act = 'WAVE';
        v.actT = 1.6;
        say(v, GREET[Math.floor(Math.random() * GREET.length)]);
      }
    }
    if (v.act === 'WALK') continue;
    v.actT -= dt;
    if (v.actT > 0) continue;
    // pick the next thing to do: back to work, a stroll, or a chat with whoever is near
    const r = Math.random();
    const mate = people.find((o) => o !== v && o.state === 'OUT' && !o.moving && o.act !== 'TALK' && Math.hypot(o.x - v.x, o.y - v.y) < 100);
    if (mate && r < 0.35) {
      v.act = mate.act = 'TALK';
      v.actT = mate.actT = 4 + Math.random() * 5;
      v.face = mate.x > v.x ? 1 : -1;
      mate.face = -v.face;
    } else if (r < 0.6) {
      v.act = 'IDLE';
      v.actT = 3 + Math.random() * 4;
      // Diem di dao cung khong duoc nam trong nha: thu 4 huong, khong duoc thi ve cho lam
      let placed = false;
      for (let k = 0; k < 4 && !placed; k++) {
        const a = Math.random() * Math.PI * 2;
        // Dan san chi dao quanh trong o luoi cua minh (96 world): ban kinh 28x20
        const rx = v.job === 'SQUARE' ? 28 : 30;
        const ry = v.job === 'SQUARE' ? 20 : 20;
        const nx = v.jx + v.ox + Math.cos(a) * rx;
        const ny = v.jy + v.oy + Math.sin(a) * ry;
        if (!canStep || canStep(nx, ny, v.x, v.y)) {
          v.wx = nx;
          v.wy = ny;
          placed = true;
        }
      }
      if (!placed) {
        const nt = nudgeTarget(v.jx + v.ox, v.jy + v.oy, v.x, v.y);
        v.wx = nt[0];
        v.wy = nt[1];
      }
    } else {
      v.act = 'WORK';
      v.actT = 6 + Math.random() * 10;
      const nt = nudgeTarget(v.jx + v.ox, v.jy + v.oy, v.x, v.y);
      v.wx = nt[0];
      v.wy = nt[1];
    }
  }
  // Tach nhau ra: dan lang dung gan nhau duoi 40 world thi day nhe ra, khong dung chong len nhau.
  // Chi day nguoi dang dung yen (khong day nguoi dang di, dang chay tron); luc day nhe
  // (36 world/s theo do chong lap) nen khong giat, va ton trong canStep nhu luc di bo:
  // day khong duoc thi truot doc bo, khong thi dung yen. Nguoi dang lam viec/di dao thi
  // dich ca diem dung theo (wx/wy) de khoi vua bi day ra da quay lai cho cu.
  const pushOne = (v: Villager, sx: number, sy: number): boolean => {
    const px = v.x + sx;
    const py = v.y + sy;
    if (canStep && !canStep(px, py, v.x, v.y)) return false;
    v.x = px;
    v.y = py;
    // Dan san khong doi diem dung theo luc day: bi day ra thi tu di ve tam o cua minh
    if ((v.act === 'WORK' || v.act === 'IDLE') && v.job !== 'SQUARE') {
      v.wx += sx;
      v.wy += sy;
    }
    return true;
  };
  for (let i = 0; i < people.length; i++) {
    const a = people[i];
    if (a.state !== 'OUT' || a.act === 'FLEE' || a.moving) continue;
    for (let j = i + 1; j < people.length; j++) {
      const b = people[j];
      if (b.state !== 'OUT' || b.act === 'FLEE' || b.moving) continue;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= 40 * 40) continue;
      let d = Math.sqrt(d2);
      if (d < 0.01) {
        const ang = rand(a.seed, 11) * Math.PI * 2;
        dx = Math.cos(ang);
        dy = Math.sin(ang);
        d = 1;
      }
      const step = ((36 * (40 - d)) / 40) * dt * 0.5;
      const nx = dx / d;
      const ny = dy / d;
      if (!pushOne(a, -nx * step, -ny * step)) pushOne(a, ny * step, -nx * step) || pushOne(a, -ny * step, nx * step);
      if (!pushOne(b, nx * step, ny * step)) pushOne(b, -ny * step, nx * step) || pushOne(b, ny * step, -nx * step);
    }
  }
}

/** A villager with their own look, walking, working at their trade, chatting or waving.
 *  Baked qua sprite_kit theo (look, nghe, dang, frame) nhu trau/cho: 1 blit thay ~40 fillRect live.
 *  Audit-scene2x 1a: than bake 52 world ve 1:1 (truoc day x64/52 -> ~64 world, diem anh
 *  khong deu). Mat v10 von ve 1:1 nen gio khop than (co dat lai o co ao, xem drawCrowdFace). */
/** Ve mat v10 (crop dau 32px tu sheet) len tren than dan lang: co (khung y42) dat o co ao.
 *  Toc roi chi ve khi doi kieu so voi toc mac dinh cua mat (toc mac dinh da co trong khung mat). */
/** Audit-scene2x 1a: than dan thuong bake 52 -> render 52 world (1:1, = chieu cao than hero). */
const VILLAGER_BODY_SCALE = 1;
function drawCrowdFace(ctx: CanvasRenderingContext2D, x: number, y: number, faceId: number, hairId: number, flip: boolean, lean: number, top: number, bodyScale = 1) {
  const img = crowdImg;
  if (!img) return;
  const f = CROWD_FACES[faceId] ?? CROWD_FACES[0];
  const h = 42 - f.headTop;
  // Co (khung y42) dat sau vao co ao 4px: cam che het vien den than, co dat tren co ao.
  // Offset co = offset co ao (da x bodyScale, nay = 1); lean cua dau theo lean than
  // sau scale (lean*1.3 trong bake x bodyScale) de dau nam tren co.
  const neckY = y + Math.round(((-24 + top) * 1.3 + 4) * bodyScale);
  const dx = x - 16 + Math.round(lean * 1.3 * bodyScale);
  const dy = neckY - h;
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  if (flip) ctx.drawImage(img, f.sx + 16, f.sy + f.headTop, 32, h, dx + 32, dy, -32, h);
  else ctx.drawImage(img, f.sx + 16, f.sy + f.headTop, 32, h, dx, dy, 32, h);
  if (hairId !== CROWD_FACE_HAIR[faceId]) {
    const hr = CROWD_HAIR[hairId] ?? CROWD_HAIR[0];
    // Goc khung toc (sx,sy) anh xa ve (dx-16, dy-headTop) — cung goc voi khung mat
    if (flip) ctx.drawImage(img, hr.sx, hr.sy, 64, 64, dx + 48, dy - f.headTop, -64, 64);
    else ctx.drawImage(img, hr.sx, hr.sy, 64, 64, dx - 16, dy - f.headTop, 64, 64);
  }
  ctx.imageSmoothingEnabled = prevSmooth;
}

export function drawPerson(ctx: CanvasRenderingContext2D, v: Villager, time: number) {
  const x = Math.round(v.x / 2) * 2;
  const y = Math.round(v.y / 2) * 2;
  const L = v.look_;
  // Mat v10 khi sheet da load xong; chua xong thi bake cu (co dau code-drawn) de khong trang
  const v10face = crowdSheetReady();
  const t = time + v.seed;
  const step = v.moving ? Math.floor(v.walkT) % 4 : 0;
  // NPC v12: dan co vai tro ve bang sheet 64x64 (neo (32,61) -> ve o -32,-61).
  // Dan co ten (folkId 1-8) dung sheet ten rieng: di -> walk_E (lat theo
  // face), vay chao/noi chuyen -> wave_S/talk_S (quay ve phia nguoi xem),
  // dung yen -> idle_S (quay di cho khac thi idle_N), lam viec -> idle_E.
  // Dan khong ten dung roles/girl v12 nhu cu (NONG_DAN nu -> girl).
  if (v.folkRole) {
    const role = v.folkRole;
    const idleCol = Math.floor(t * 0.7) % 2 === 0 ? 'idle0' : 'idle1';
    const idleIdx = idleCol === 'idle0' ? 0 : 1;
    const workCol = Math.floor(t * 1.2) % 2 === 0 ? 'work0' : 'work1';
    const namedKey = v.folkId !== undefined ? NAMED_BY_FOLK_ID[v.folkId] ?? '' : '';
    if (namedKey) {
      const nImg = namedSheet(namedKey);
      if (nImg) {
        const waveUp = Math.floor(t * 6) % 2;
        const talkG = Math.floor(t * 3) % 3;
        let nRow: number;
        let nCol: number;
        let nFlip = false;
        if (v.moving || v.act === 'FLEE') { nRow = NAMED_ROWS.walk_E; nCol = step; nFlip = v.face < 0; }
        else if (v.act === 'WAVE') { nRow = NAMED_ROWS.wave_S; nCol = waveUp; }
        else if (v.act === 'TALK') { nRow = NAMED_ROWS.talk_S; nCol = talkG % 2; }
        else if (v.act === 'WORK') { nRow = NAMED_ROWS.idle_E; nCol = idleIdx; nFlip = v.face < 0; }
        else if (v.look === -1) { nRow = NAMED_ROWS.idle_N; nCol = idleIdx; }
        else { nRow = NAMED_ROWS.idle_S; nCol = idleIdx; }
        footShadow(ctx, x, y, 26, 0.4);
        ctx.save();
        ctx.translate(x, y);
        if (nFlip) ctx.scale(-1, 1);
        ctx.drawImage(nImg, nCol * 64, nRow * 64, 64, 64, -32, -61, 64, 64);
        ctx.restore();
        return;
      }
    }
    let img: HTMLImageElement | undefined;
    let sx = 0;
    let sy = 0;
    if (role === 'NONG_DAN' && v.look_.woman) {
      img = folkSheet('/assets/pixel/npc_girl_v12.png', 'girl');
      const col = v.moving || v.act === 'FLEE' ? ('walk' + step) as keyof typeof GIRL_COLS : idleCol;
      sx = GIRL_COLS[col] * 64;
    } else {
      img = folkSheet('/assets/pixel/npc_roles_v12.png', 'roles');
      const row = FOLK_ROLE_ORDER.indexOf(role);
      const colName: keyof typeof ROLE_COLS =
        v.moving || v.act === 'FLEE' ? (('walk' + step) as keyof typeof ROLE_COLS)
        : v.act === 'WAVE' ? 'wave0'
        : v.act === 'WORK' ? workCol
        : idleCol;
      sx = ROLE_COLS[colName] * 64;
      sy = row * 64;
    }
    if (img) {
      footShadow(ctx, x, y, 26, 0.4);
      ctx.save();
      ctx.translate(x, y);
      if (v.face < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, sx, sy, 64, 64, -32, -61, 64, 64);
      ctx.restore();
      return;
    }
  }
  const bob = v.moving && step % 2 === 1 ? -2 : 0;
  const working = v.act === 'WORK' && !v.moving;
  const bend = working && v.job === 'FARM' ? (Math.floor(t * 0.8) % 3 === 0 ? 0 : 8) : 0;
  const stoop = L.old ? 2 : 0;
  const top = -L.tall + bob + bend;
  const flee = v.act === 'FLEE';
  const lean = flee ? 6 : bend ? 4 : stoop;
  // Cac gia tri dong da luong tu hoa truoc: key bake va hinh ve phai dung chung mot so
  const waveUp = Math.floor(t * 6) % 2;
  const talkG = Math.floor(t * 3) % 3;
  const talkDots = Math.floor(t * 2) % 3;
  const bubbleOn = Math.floor(t * 0.7 + v.seed) % 2 === 0;
  const tipQ = Math.sin(t * 2) > 0.85 ? 1 : 0;
  const flutQ = Math.round(Math.sin(t * 2.5)); // -1..1: gau ao + loc toc bay theo gio
  const sweepQ = Math.round(Math.sin(t * 4) * 1.5);
  const blink = v.blinkT < 0 ? 1 : 0;
  let pose: string;
  if (flee) pose = 'flee|' + step;
  else if (v.moving) pose = 'walk|' + step;
  else if (v.act === 'WAVE') pose = 'wave|' + waveUp;
  else if (v.act === 'TALK') pose = 'talk|' + talkG + '|' + talkDots + '|' + (bubbleOn ? 1 : 0);
  else if (working && v.job === 'FARM') pose = 'workF|' + (bend ? 1 : 0);
  else if (working && v.job === 'FISH') pose = 'workFi|' + tipQ;
  else if (working && v.job === 'SQUARE') pose = 'workS|' + sweepQ;
  else pose = 'idle';
  const lk = SKINS.indexOf(L.skin) + '' + SHIRTS.findIndex((s) => s[0] === L.shirt) + (L.pants === '#2a2420' ? 0 : 1) + L.hat + (L.woman ? 1 : 0) + (L.old ? 1 : 0) + L.tall + '|f' + L.faceId + 'h' + L.hairId;
  footShadow(ctx, x, y, 22, 0.4); // audit-scene2x 1a: bong theo than 52 (1:1)
  const b = bake('person|' + lk + '|' + v.job + '|' + pose + '|' + blink + '|' + v.look + '|f' + flutQ + '|c' + (v10face ? 1 : 0), 104, 72, 40, 68, (p) => {
    // Goc toa do Pix o mat do x2: chan o (40, 68), 1 px = 1 world; toa do goc 40 x1.3
    const OX = 40;
    const OY = 68;
    const R = (c: string | number, rx: number, ry: number, w: number, h: number) => {
      p.rect(OX + Math.round(rx * 1.3), OY + Math.round(ry * 1.3), Math.max(1, Math.round(w * 1.3)), Math.max(1, Math.round(h * 1.3)), c);
    };
    const out = '#14100c';
    // Legs: four-frame stride while walking, planted otherwise; flee thi buoc dai hon
    const legA = flee ? (step === 1 ? -4 : step === 3 ? 4 : 0) : step === 1 ? -3 : step === 3 ? 3 : 0;
    R(out, -6 + Math.min(0, legA), -12, 12 + Math.abs(legA), 12);
    R(L.pants, -4 + legA, -12, 4, 10);
    R(L.pants, 2 - legA, -12, 4, 10);
    R('#3a2a1a', -4 + legA, -2, 4, 2);
    R('#3a2a1a', 2 - legA, -2, 4, 2);
    R('#1a1008', -4 + legA, -1, 4, 1); // de dep
    R('#1a1008', 2 - legA, -1, 4, 1);
    R(sh(L.pants, 1.4), -3 + legA, -11, 1, 8); // nep gap ong quan
    R(sh(L.pants, 1.4), 3 - legA, -11, 1, 8);
    R('#6a4a2a', -3 + legA, -3, 2, 1); // quai dep
    R('#6a4a2a', 3 - legA, -3, 2, 1);
    // Body (ao ba ba) leaning forward a little when bent over, old, or fleeing
    R(out, -8 + lean, -26 + top, 16, 16 - bend / 2);
    R(L.shirt, -6 + lean, -24 + top, 12, 14 - bend / 2);
    R(L.shirtLit, -6 + lean, -24 + top, 4, 14 - bend / 2);
    R(L.shirtLit, -6 + lean + flutQ * 2, -12 + top, 12, 2); // gau ao bay theo gio
    R('#1a1010', 2 + lean, -22 + top, 2, 8);
    const shirtD = sh(L.shirt, 0.7);
    // Co ao tim, cuc tren nep, tui ao co nap nhu ao nguoi choi
    R(shirtD, -2 + lean, -24 + top, 2, 2);
    R(shirtD, 4 + lean, -24 + top, 2, 2);
    R('#e8dfc8', 2 + lean, -20 + top, 2, 1); // cuc
    R('#e8dfc8', 2 + lean, -16 + top, 2, 1);
    R(shirtD, -4 + lean, -16 + top, 4, 3); // tui ao
    R(L.shirtLit, -4 + lean, -16 + top, 4, 1);
    R(shirtD, -3 + lean, -22 + top, 1, 10); // nep gap ao ba ba
    R(shirtD, 3 + lean, -22 + top, 1, 10);
    R(shirtD, -6 + lean, -13 + top, 12, 1); // duong chi gau ao
    R(shirtD, -5 + lean, -20 + top, 1, 1); // tho vai ao ba ba
    R(shirtD, 5 + lean, -17 + top, 1, 1);
    if (L.old) R(sh(L.shirt, 0.85), -6 + lean, -14 + top, 12, 1); // nep nhan ao cu
    // Head (chi ve khi chua co mat v10 — co mat v10 thi drawCrowdFace ve sau blit)
    const hx = lean + (bend ? 2 : 0);
    const hy = -34 + top;
    if (!v10face) {
    R(out, -6 + hx, hy, 12, 10);
    R(L.skin, -4 + hx, hy + 2, 8, 8);
    // hair: a bun for the women, short for the men
    R(L.hair, -4 + hx, hy + 2, 8, 2);
    R(L.hair, -4 + hx, hy + 2, 2, 4);
    if (L.woman) R(L.hair, -8 + hx, hy + 2, 4, 4);
    if (L.woman) R(L.hair, -8 + hx - flutQ * 2, hy + 6, 2, 6); // loc toc bay theo gio
    if (L.woman) R('#e8c820', -8 + hx, hy + 2, 2, 1); // tram cai toc
    if (L.woman) R(L.hair, 6 + hx, hy + 4, 2, 4); // loc toc ben phai
    // eyes look where the head is turned, and blink
    if (!blink) {
      R('#1a1008', 2 + hx + (v.look === -1 ? -2 : 0), hy + 5, 2, 2);
      if (v.look === 1) R('#1a1008', -2 + hx, hy + 5, 2, 2);
      R('#fff6e0', 2 + hx + (v.look === -1 ? -2 : 0), hy + 5, 1, 1); // anh sang trong mat
      if (v.look === 1) R('#fff6e0', -2 + hx, hy + 5, 1, 1);
    }
    R(L.hair, -3 + hx, hy + 4, 3, 1); // long may
    R(L.hair, 1 + hx, hy + 4, 3, 1);
    R(L.skin, -6 + hx, hy + 4, 2, 3); // tai
    R(L.skin, 4 + hx, hy + 4, 2, 3);
    const skinD = sh(L.skin, 0.72);
    if (L.old) {
      R('#a8a49c', 0 + hx, hy + 8, 4, 2); // rau bac
      R('#a8a49c', -1 + hx, hy + 7, 6, 1); // ria mep bac
      R(sh(L.skin, 0.82), -3 + hx, hy + 7, 4, 1); // nep nhan duoi mat
      R(sh(L.skin, 0.8), -3 + hx, hy + 3, 6, 1); // nep nhan tran
    } else {
      // Mieng: cuoi khi vay chao, mim lai luc binh thuong
      const smiling = v.act === 'WAVE';
      R(smiling ? '#8a3a24' : '#7a2a20', smiling ? 0 + hx : 1 + hx, hy + 8, smiling ? 4 : 2, 1);
      if (smiling) {
        R('#8a3a24', -1 + hx, hy + 7, 1, 1); // khoe mieng cuoi
        R('#8a3a24', 4 + hx, hy + 7, 1, 1);
      }
    }
    R(skinD, 3 + hx, hy + 6, 2, 2); // mui
    R(sh(L.skin, 0.6), 3 + hx, hy + 7, 2, 1); // lo mui
    if (L.woman) {
      // Khan quang co caro do/trang nhu khan ran
      R('#b84a3a', -4 + hx, hy + 9, 8, 1);
      R('#e8d0a0', -2 + hx, hy + 9, 2, 1);
      R('#e8d0a0', 2 + hx, hy + 9, 2, 1);
    }
    // Headwear
    if (L.hat === 'NON') {
      R('#a88a52', -12 + hx, hy + 1, 24, 2);
      R('#c9b27a', -10 + hx, hy - 1, 20, 2);
      R('#e8d6a0', -6 + hx, hy - 3, 12, 2);
      R('#e8d6a0', -2 + hx, hy - 5, 4, 2);
      R('#8a6a34', -10 + hx, hy, 20, 1); // vong dan non la
      R('#8a6a34', -4 + hx, hy - 4, 8, 1);
      R('#5a4a2a', 5 + hx, hy + 2, 1, 6); // day deo non
      R('#a8884a', -7 + hx, hy - 2, 1, 2); // van la non toa ra
      R('#a8884a', 5 + hx, hy - 2, 1, 2);
      R('#5a4a2a', 5 + hx, hy + 8, 2, 1); // nut that day deo non
    } else if (L.hat === 'KHAN_RAN') {
      R('#b83028', -6 + hx, hy - 1, 12, 4);
      R('#f0e8d0', -4 + hx, hy - 1, 2, 2);
      R('#f0e8d0', 2 + hx, hy + 1, 2, 2);
      R('#b83028', -8 + hx, hy + 1, 2, 4);
    } else if (L.hat === 'KHAN_VAN') {
      R('#2a6a8a', -6 + hx, hy - 1, 12, 4);
      R('#4a9aba', -6 + hx, hy - 1, 12, 2);
    }
    } // het dau cu (v10face thi bo qua, ve mat PNG sau)
    // Arms and what is in the hands
    const armY = -24 + top;
    if (flee) {
      // Cui nguoi, hai tay om dau ma chay
      R(L.shirt, -8 + lean, -30 + top, 4, 10);
      R(L.shirt, 6 + lean, -30 + top, 4, 10);
      R(L.skin, -8 + lean, -34 + top, 4, 4);
      R(L.skin, 6 + lean, -34 + top, 4, 4);
      return;
    }
    if (v.moving) {
      const sw = step === 1 ? 2 : step === 3 ? -2 : 0;
      R(L.shirt, 4 + lean + sw, armY + 2, 4, 10);
      R(L.skin, 4 + lean + sw, armY + 12, 4, 2);
      if (v.job === 'FISH') {
        // carrying the rod over the shoulder
        for (let k = 0; k < 14; k++) R('#8a6a34', -2 - k * 2 + lean, armY - 2 - k, 2, 2);
      }
      return;
    }
    if (v.act === 'WAVE') {
      R(L.shirt, 6 + lean, armY - 10 + waveUp * 2, 4, 12);
      R(L.skin, 6 + lean + waveUp * 2, armY - 14 + waveUp * 2, 4, 4);
      return;
    }
    if (v.act === 'TALK') {
      // hands moving as they talk, and a little bubble of dots
      R(L.shirt, 6 + lean, armY + 2 - talkG * 2, 4, 8);
      R(L.skin, 8 + lean + talkG, armY - talkG * 2, 4, 4);
      if (bubbleOn) {
        R('#f4efe2', -6, hy - 16, 14, 8);
        R('#f4efe2', -2, hy - 8, 2, 2);
        for (let k = 0; k <= talkDots; k++) R('#3a3028', -4 + k * 4, hy - 14, 2, 2);
      }
      return;
    }
    if (working && v.job === 'FARM') {
      // planting rice: hand down to the water, seedlings in the other hand
      R(L.shirt, 4 + lean, armY + 4, 4, 10);
      R(L.skin, 6 + lean, armY + 14 + (bend ? 0 : -6), 4, 2);
      R('#6aa040', 8 + lean, armY + 10 + (bend ? 2 : -6), 2, 6);
      R('#8ac050', 10 + lean, armY + 8 + (bend ? 2 : -6), 2, 4);
      R('#a8d860', 9 + lean, armY + 9 + (bend ? 2 : -6), 2, 2); // la ma non
      return;
    }
    if (working && v.job === 'FISH') {
      // holding a rod out over the water, the line twitching
      R(L.shirt, 4 + lean, armY + 2, 6, 4);
      R(L.skin, 10 + lean, armY + 2, 2, 2);
      const tip = tipQ ? 3 : 0;
      for (let k = 0; k < 16; k++) R('#8a6a34', 12 + k * 2 + lean, armY - k + tip * (k / 16), 2, 2);
      for (let k = 0; k < 10; k++) R('#e6e6dc', 44 + lean, armY - 16 + tip + k * 3, 1, 2);
      R('#f0ead8', 43 + lean, armY + 8 + tip, 3, 2); // phao trang
      R('#e04030', 44 + lean, armY + 14 + tip, 2, 2);
      return;
    }
    if (working && v.job === 'SQUARE') {
      // sweeping the square with a choi
      R(L.shirt, 4 + lean, armY + 2, 4, 8);
      for (let k = 0; k < 10; k++) R('#8a6a34', 6 + lean + Math.round((sweepQ * k) / 10), armY + 6 + k * 2, 2, 2);
      R('#c8a050', 2 + lean + sweepQ, armY + 26, 10, 4);
      R('#8a6a34', 3 + lean + sweepQ, armY + 27, 1, 2); // rom choi
      R('#8a6a34', 6 + lean + sweepQ, armY + 27, 1, 2);
      R('#8a6a34', 9 + lean + sweepQ, armY + 27, 1, 2);
      return;
    }
    // idle: arms at the sides, now and then hands behind the back
    R(L.shirt, 4 + lean, armY + 2, 4, 10);
    R(L.shirtLit, 4 + lean, armY + 10, 4, 1); // bo tay ao
    R(L.skin, 4 + lean, armY + 12, 4, 2);
    // Dao cu nghe cam tay ca luc dung choi (audit 3.6): gio ma / can cau / choi
    if (v.job === 'FARM') {
      R('#8a6a34', 8 + lean, armY + 10, 6, 4); // gio tre
      R('#6aa040', 9 + lean, armY + 8, 2, 2); // ma non trong gio
      R('#8ac050', 11 + lean, armY + 9, 2, 2);
    } else if (v.job === 'FISH') {
      for (let k = 0; k < 9; k++) R('#8a6a34', 8 + lean + k, armY + 10 - k, 2, 2); // can cau cheo
      R('#f0ead8', 16 + lean, armY + 1, 2, 2); // phao
    } else {
      R('#8a6a34', 8 + lean, armY + 2, 2, 14); // choi: can
      R('#c8a050', 6 + lean, armY + 16, 6, 3); // rom choi
    }
  });
  blit(ctx, b, x, y, v.face < 0, VILLAGER_BODY_SCALE); // audit-scene2x 1a: than bake 52 -> 52 world (1:1)
  // Mat rieng v10 (mat da 25px, mat 5px) + toc roi, dat co o co ao
  if (v10face) drawCrowdFace(ctx, x, y, L.faceId, L.hairId, v.face < 0, lean, top, VILLAGER_BODY_SCALE);
}

// ------------------------------------------------------------------ kids and the militia (art pass 11)

/** Trẻ con: a small child playing tag, about half a villager tall, with a firefly jar when lost */
/** Phan chieu dan lang lat doc tren mat nuoc, neo o chan (v.x, v.y). */
export function drawPersonReflection(ctx: CanvasRenderingContext2D, v: Villager, time: number) {
  const footY = Math.round(v.y / 2) * 2;
  ctx.save();
  ctx.translate(0, footY * 2 + 4);
  ctx.scale(1, -1);
  drawPerson(ctx, v, time);
  ctx.restore();
}

export function drawKidSprite(ctx: CanvasRenderingContext2D, x: number, y: number, step: number, lost: boolean) {
  // Tre con v10: khung 64 chan o y52 (cao ~50 world, thap hon nguoi lon ro ret), cam lo dom dom
  if (crowdSheetReady() && crowdImg) {
    const f = lost ? CROWD_KID.lost : CROWD_KID.walk;
    const bob = step ? -2 : 0;
    footShadow(ctx, x, y, 18, 0.3);
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(crowdImg, f.sx, f.sy, 64, 64, x - 32, y - CROWD_KID.feetY + bob, 64, 64);
    ctx.imageSmoothingEnabled = prevSmooth;
    if (lost) {
      // Dom dom trong lo: cham sang nhap nhay o mieng lo (khung x45..49, y37..45)
      ctx.fillStyle = '#e8ff8a';
      ctx.fillRect(x + 14, y - 13 + step * 2, 2, 2);
    }
    return;
  }
  // Tre con cao ~36 world: nhan 1.3 nhu dan lang, van nho hon nguoi lon 52
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.3, 1.3);
  footShadow(ctx, 0, 0, 14, 0.3);
  const b = bake(`kid|${step}|${lost ? 1 : 0}`, 16, 30, 8, 28, (p) => {
    p.zoom(2);
    // legs mid-stride, a bright shirt, skin head and dark hair
    p.rect(2, 11, 1, 3 - step, '#2a2420');
    p.rect(5, 11, 1, 2 + step, '#2a2420');
    p.ball(4, 8, 3, 2.6, lost ? '#c84a3a' : '#e8d8a8');
    p.rect(3, 7, 2, 1, '#f0e0b8');
    p.rect(1, 7, 1, 3, lost ? '#c84a3a' : '#e8d8a8'); // tay tre con
    p.rect(6, 7, 1, 3, lost ? '#c84a3a' : '#e8d8a8');
    p.px(1, 10, '#d8a878'); // ban tay
    p.px(6, 10, '#d8a878');
    p.px(4, 8, '#fff8ec'); // cuc ao
    p.ball(4, 4, 2.4, 2.2, '#d8a878');
    p.rect(2, 1, 4, 2, '#1a1410'); // hair
    p.px(3, 3, '#1a1410'); // toc mai ru tran
    p.px(5, 3, '#1a1410');
    p.px(5, 5, '#a87a4a'); // mui
    p.rect(3, 6, 2, 1, '#7a2a20'); // mieng
    p.px(3, 4, '#1a1008'); // mat
    p.px(5, 4, '#1a1008');
    p.px(3.5, 4, '#fff6e0'); // anh sang trong mat
    p.px(2, 4, '#1a1410'); // toc mai hai ben
    p.px(6, 4, '#1a1410');
    p.px(4, 9, '#fff8ec'); // cuc ao thu hai
    p.rect(1, 14, 3, 1, '#3a2a1a'); // de dep
    p.px(2, 14, '#6a4a2a'); // quai dep
    p.rect(4, 14, 3, 1, '#3a2a1a');
    p.px(5, 14, '#6a4a2a'); // quai dep
    p.fx(4, 4, 1, 1, '#141008');
    if (lost) p.fx(7, 7 + step, 1, 1, '#e8ff8a'); // firefly jar in hand
  });
  blit(ctx, b, 0, 0, false, 1);
  ctx.restore();
}

/** Dân quân đi tuần: a militia guard in a pith helmet, rifle levelled when firing or on night watch */
export function drawMilitiaSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  face: number,
  firing: boolean,
  hp: number,
) {
  // Dan quan v10: mu coi + quan phuc o-liu + sung, khung 64 chan o y63 (cao ~57px)
  if (crowdSheetReady() && crowdImg) {
    const f = firing ? CROWD_MILITIA.fire : CROWD_MILITIA.stand;
    footShadow(ctx, x, y, 22, 0.3);
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    if (face < 0) ctx.drawImage(crowdImg, f.sx, f.sy, 64, 64, x + 32, y - CROWD_MILITIA.feetY, -64, 64);
    else ctx.drawImage(crowdImg, f.sx, f.sy, 64, 64, x - 32, y - CROWD_MILITIA.feetY, 64, 64);
    ctx.imageSmoothingEnabled = prevSmooth;
    if (firing) {
      // Lua nong sung o dau nong (khung x53, y41) — doi theo huong quay
      ctx.fillStyle = '#ffe080';
      ctx.fillRect(face > 0 ? x + 21 : x - 25, y - 22, 4, 2);
    }
    if (hp < 100) {
      const X = Math.round(x / 2) * 2;
      const Y = Math.round(y / 2) * 2;
      ctx.fillStyle = '#060606';
      ctx.fillRect(X - 10, Y - 62, 20, 3);
      ctx.fillStyle = '#d94a38';
      ctx.fillRect(X - 10, Y - 62, Math.round((20 * hp) / 100 / 2) * 2, 3);
    }
    return;
  }
  // Dan quan cao 52 world nhu nguoi lon: sprite goc cao 44 world nen nhan 52/44
  const S = 52 / 44;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(S, S);
  footShadow(ctx, 0, 0, 22, 0.3);
  const b = bake(`militia|${firing ? 1 : 0}`, 52, 44, 26, 42, (p) => {
    p.zoom(2);
    // legs, olive uniform, belt, head and pith helmet, drawn facing right
    p.rect(9, 16, 2, 5, '#14100c');
    p.px(10, 17, '#3a3438'); // nep gap ong quan
    p.px(15, 17, '#3a3438');
    p.rect(14, 16, 2, 5, '#14100c');
    p.rect(8, 20, 4, 1, '#2a2018'); // mui giay
    p.rect(8, 21, 4, 1, '#0a0806'); // de giay
    p.rect(13, 20, 4, 1, '#2a2018');
    p.rect(13, 21, 4, 1, '#0a0806'); // de giay
    p.rect(7, 8, 12, 8, '#6a6a3a');
    p.rect(11, 7, 4, 1, '#8a8a4a'); // co ao
    p.rect(7, 8, 2, 8, '#8a8a4a');
    p.rect(7, 13, 12, 1, '#3a2a1a');
    p.rect(12, 13, 2, 1, '#c8a040'); // khoa that lung
    p.rect(7, 9, 2, 6, '#6a6a3a'); // tay trai
    p.rect(7, 13, 2, 1, '#8a8a4a'); // bo tay ao
    p.px(7, 15, '#d8a878'); // ban tay
    p.rect(8, 10, 3, 2, '#5a5a30'); // tui nguc
    p.px(9, 10, '#8a8a4a');
    p.rect(14, 10, 3, 2, '#5a5a30'); // tui nguc thu hai
    p.px(15, 10, '#8a8a4a'); // cuc tui
    p.rect(15, 13, 3, 2, '#4a3a22'); // tui dan o that lung
    p.ball(13, 4, 3.4, 3, '#d8a878');
    p.fx(15, 4, 1, 1, '#1a1008');
    p.px(15, 3, '#3a2a1a'); // long may
    p.px(16, 5, '#a87a4a'); // mui
    p.rect(14, 6, 2, 1, '#7a2a20'); // mieng
    p.rect(10, 3, 1, 4, '#3a2a1a'); // day deo mu coi
    p.rect(16, 3, 1, 4, '#3a2a1a');
    p.rect(5, 0, 16, 3, '#5a6a3a'); // mũ cối
    p.rect(7, 0, 12, 1, '#7a8a4a');
    p.rect(5, 2, 16, 1, '#4a5a30'); // dai mu coi
    p.px(13, 1, '#e8c820'); // sao tren mu
    if (firing) {
      p.rect(14, 9, 11, 1, '#3a2a1a'); // rifle levelled
      p.rect(24, 8, 2, 1, '#5a5a60');
      p.fx(25, 8, 1, 1, '#ffe080');
    } else {
      // rifle slung diagonally across the back
      for (let k = 0; k < 6; k++) p.rect(7 + k, 2 + k, 1, 1, '#3a2a1a');
    }
  });
  blit(ctx, b, 0, 0, face < 0, 1);
  ctx.restore();
  if (hp < 100) {
    const X = Math.round(x / 2) * 2;
    const Y = Math.round(y / 2) * 2;
    ctx.fillStyle = '#060606';
    ctx.fillRect(X - 10, Y - 58, 20, 3);
    ctx.fillStyle = '#d94a38';
    ctx.fillRect(X - 10, Y - 58, Math.round((20 * hp) / 100 / 2) * 2, 3);
  }
}
