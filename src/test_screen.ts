// Màn hình test (debug screen) — đặt bất kỳ NPC/POI/vật thể/zombie nào ra
// sân test để xem hiển thị cho dễ. Mở bằng F9 hoặc ?test=1[&spawn=id1,id2].
// Không lưu vào save, không đổi luật chơi, không chạm updateFolk/vũ khí.
// Mọi màu dùng trong file này là rgba() (không hex literal) để palette
// audit 0 màu mới; art vẽ qua đúng hàm vẽ thật của game.
import { GameAssets } from './assets';
import { Zombie, isMiniBossType } from './zombie';
import {
  drawPerson, makeLook, drawKidSprite, drawMilitiaSprite,
  type Villager,
} from './villagers';
import { ZombieType } from './types';
import type { VillagerRole, EliteAffix, BossVariant, SentryTurret } from './types';
import type { CampfireProp } from './depth_renderer';
import { blit, footShadow } from './sprite_kit';
import { bakeBepNau, bakeCropBi, bakeCropKhoai, bakeCropOt, bakeCropRau, bakeCropRice, bakeFieldEmpty, bakeIconAlert, bakeIconEgg, bakeIconFeed, bakeIconSmoke, bakeIconWater, bakePenGa, bakePenTrau, bakePenVit, bakeFishCaLoc, bakeFishCaRo, bakeFishCaTra, bakeFishCaTre, bakePond, pondFishOffset } from './farm_sprites';
import type { FarmFishId } from './types';
import * as VP from './village_props';
import * as PS from './plant_sprites';
import * as BS from './boat_sprites';
import { renderBanyan, type Banyan } from './banyan';
import { Village } from './village';
import { drawBridgeOverlay } from './bridge';

export type TestGroup = 'npc' | 'poi' | 'vat' | 'zom' | 'farm';
export interface TestDrawApi {
  assets: GameAssets;
  terrain: TestTerrain;
  night: boolean;
}
/** Phần terrain tối thiểu mà màn test cần (tránh import terrain.ts). */
export interface TestTerrain {
  renderCampfire34(ctx: CanvasRenderingContext2D, c: CampfireProp, assets?: GameAssets): void;
  renderTurret34(ctx: CanvasRenderingContext2D, t: SentryTurret, assets?: GameAssets): void;
}
export interface TestItem {
  id: string;
  group: TestGroup;
  name: string;
  size: string;
  w: number;
  h: number;
  frames: string[];
  zom?: { type: ZombieType; variant: BossVariant };
  draw: (api: TestDrawApi, ctx: CanvasRenderingContext2D, x: number, y: number, frame: number, t: number, placed?: Placed) => void;
}
export interface Placed {
  item: TestItem;
  x: number;
  y: number;
  frame: number;
  affix: EliteAffix;
  zombie?: Zombie;
  villager?: Villager;
}

// ---------------------------------------------------------------- sheet cache
const sheetCache = new Map<string, HTMLImageElement>();
function sheetImg(path: string): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  let img = sheetCache.get(path);
  if (!img) {
    img = new Image();
    img.src = path;
    sheetCache.set(path, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : undefined;
}
function blit64(ctx: CanvasRenderingContext2D, img: HTMLImageElement | undefined, col: number, row: number, x: number, y: number): boolean {
  if (!img) return false;
  footShadow(ctx, x, y, 24, 0.35);
  ctx.drawImage(img, col * 64, row * 64, 64, 64, x - 32, y - 64, 64, 64);
  return true;
}
function sheetPending(ctx: CanvasRenderingContext2D, x: number, y: number, label: string): void {
  footShadow(ctx, x, y, 24, 0.35);
  ctx.fillStyle = 'rgba(255,232,176,0.9)';
  ctx.font = '11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('đang tải…', x, y - 30);
  ctx.fillText(label, x, y - 16);
  ctx.textAlign = 'left';
}

// ------------------------------------------------------- NPC vai trò (sheet)
// npc_roles.png: 9 cột (idle0:0, idle1:1, walk0:2, walk1:3, walk2:4, walk3:5,
// work0:6, work1:7, wave0:8) × 5 hàng (CANH_GAC:0, NONG_DAN:1, THO:2,
// BUON_BAN:3, DAN_THUONG:4). npc_girl.png: 6 cột (idle0, idle1, walk0-3).
const ROLE_ROWS: VillagerRole[] = ['CANH_GAC', 'NONG_DAN', 'THO', 'BUON_BAN', 'DAN_THUONG'];
const ROLE_COLS: Record<string, number> = { idle0: 0, idle1: 1, walk0: 2, walk1: 3, walk2: 4, walk3: 5, work0: 6, work1: 7, wave: 8 };
const GIRL_COLS: Record<string, number> = { idle0: 0, idle1: 1, walk0: 2, walk1: 3, walk2: 4, walk3: 5 };
export const ROLE_FRAMES = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'work0', 'work1', 'wave'];
export const GIRL_FRAMES = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3'];
const FRAME_LABEL: Record<string, string> = {
  idle0: 'đứng 0', idle1: 'đứng 1', walk0: 'đi 0', walk1: 'đi 1', walk2: 'đi 2', walk3: 'đi 3',
  work0: 'làm 0', work1: 'làm 1', wave: 'vẫy', sit0: 'ngồi 0', sit1: 'ngồi 1',
  portrait: 'chân dung', idle: 'đứng', work: 'làm', fire: 'bắn', attack: 'tấn công',
};
const frameName = (f: string): string => FRAME_LABEL[f] ?? f;

function roleDraw(role: VillagerRole, woman: boolean): TestItem['draw'] {
  return (_api, ctx, x, y, frame) => {
    const f = ROLE_FRAMES[frame] ?? 'idle0';
    // Nông dân nữ: idle/đi dùng sheet girl, làm/vẫy dùng sheet vai trò.
    if (woman && role === 'NONG_DAN' && GIRL_COLS[f] !== undefined) {
      const img = sheetImg('/assets/pixel/npc_girl.png');
      if (blit64(ctx, img, GIRL_COLS[f], 0, x, y)) return;
    } else {
      const img = sheetImg('/assets/pixel/npc_roles.png');
      if (blit64(ctx, img, ROLE_COLS[f], ROLE_ROWS.indexOf(role), x, y)) return;
    }
    sheetPending(ctx, x, y, role);
  };
}

// ------------------------------------------------------------ dân thường
// Dùng đúng drawPerson của game với Villager giả (seed cố định).
function timeForParity(seed: number, rate: number, parity: number): number {
  for (let t = 0; t < 20; t += 0.1) {
    if (Math.floor((t + seed) * rate) % 2 === parity) return t;
  }
  return 0;
}
function seedForGender(start: number, wantWoman: boolean, job: Villager['job']): number {
  for (let s = start; s < start + 200; s++) {
    if (makeLook(s, job).woman === wantWoman) return s;
  }
  return start;
}
function fakeVillager(x: number, y: number, seed: number, job: Villager['job']): Villager {
  return {
    x, y, house: 0, job, jx: x, jy: y, ox: 0, oy: 0, role: '', state: 'OUT',
    seed, act: 'IDLE', actT: 0, wx: x, wy: y, face: 1, walkT: 0, moving: false,
    look: seed % 8, lookT: 0, blinkT: 1, greetT: 0, speed: 0,
    look_: makeLook(seed, job),
  };
}
const CROWD_FRAMES = ['idle', 'work', 'walk0', 'walk1', 'walk2', 'walk3', 'wave'];
function crowdDraw(seed: number, job: Villager['job']): TestItem['draw'] {
  return (_api, ctx, x, y, frame) => {
    const f = CROWD_FRAMES[frame] ?? 'idle';
    const v = fakeVillager(x, y, seed, job);
    if (f === 'work') { v.act = 'WORK'; v.job = 'FARM'; drawPerson(ctx, v, 0); return; }
    if (f === 'wave') { v.act = 'WAVE'; drawPerson(ctx, v, 0); return; }
    if (f.startsWith('walk')) { v.moving = true; v.walkT = Number(f.slice(4)); drawPerson(ctx, v, 0); return; }
    drawPerson(ctx, v, timeForParity(seed, 0.7, 0));
  };
}

// ------------------------------------------------------------------ Bà Ngoại
function grandmaDraw(): TestItem['draw'] {
  return (_api, ctx, x, y, frame) => {
    const img = sheetImg('/assets/pixel/npc_grandma.png');
    const col = frame === 2 ? 2 : frame; // 0: ngồi 0, 1: ngồi 1, 2: chân dung
    if (!blit64(ctx, img, col, 0, x, y)) sheetPending(ctx, x, y, 'Bà Ngoại');
  };
}

// ------------------------------------------------------- POI 6 vai (sheet)
// npc_poi.png: 4 cột (sit/idle:0, work0:1, work1:2, wave:3) × 6 hàng
// (HEALER:0, FISHER:1, COOK:2, WASH:3, LAMPWRIGHT:4, VENDOR:5).
const POI_ROWS: Record<string, number> = { HEALER: 0, FISHER: 1, COOK: 2, WASH: 3, LAMPWRIGHT: 4, VENDOR: 5 };
const POI_FRAMES = ['sit0', 'work0', 'work1', 'wave'];
function poiRowDraw(rowKey: string): TestItem['draw'] {
  return (_api, ctx, x, y, frame) => {
    const img = sheetImg('/assets/pixel/npc_poi.png');
    const col = frame === 0 ? 0 : frame; // sit0:0, work0:1, work1:2, wave:3
    if (!blit64(ctx, img, col, POI_ROWS[rowKey] ?? 0, x, y)) sheetPending(ctx, x, y, rowKey);
  };
}
function fishermanDraw(): TestItem['draw'] {
  return (_api, ctx, x, y, frame) => {
    const img = sheetImg('/assets/pixel/npc_fisherman.png');
    const col = frame <= 1 ? frame : 2 + (frame - 2); // đứng 0/1, đi 0-3
    if (!blit64(ctx, img, col, 0, x, y)) sheetPending(ctx, x, y, 'Ngư dân');
  };
}
function girlDraw(): TestItem['draw'] {
  return (_api, ctx, x, y, frame) => {
    const img = sheetImg('/assets/pixel/npc_girl.png');
    const f = GIRL_FRAMES[frame] ?? 'idle0';
    if (!blit64(ctx, img, GIRL_COLS[f], 0, x, y)) sheetPending(ctx, x, y, 'Cô gái');
  };
}

// ------------------------------------------------------------------ FARM P4: ao ca
// Ve dung ham bake that cua game (bakePond + bakeFish*): ho ao 96x96 neo
// chan (48,90), 5 bong ca alpha 0.7 boi quanh tam ao. Frame 0/1/2 = 3 giai
// doan lon, frame 3 = ca hoang (boi loan + lan sau + icon "!").
function farmPondDraw(fish: FarmFishId | null): TestItem['draw'] {
  return (_api, ctx, x, y, frame, t) => {
    if (typeof document === 'undefined') return;
    blit(ctx, bakePond(), x, y, false, 1);
    if (!fish) return;
    const stage = Math.min(2, frame) as 0 | 1 | 2;
    const scared = frame >= 3;
    const bakeFish = fish === 'RO' ? bakeFishCaRo : fish === 'TRA' ? bakeFishCaTra : fish === 'TRE' ? bakeFishCaTre : bakeFishCaLoc;
    for (let i = 0; i < 5; i++) {
      // Cung vi tri nhu trong game (pondFishOffset — tam nuoc y-38).
      const off = pondFishOffset(i, t, scared);
      const fx = x + off.dx;
      const fy = y + off.dy;
      ctx.save();
      ctx.globalAlpha = scared ? 0.45 : 0.7;
      blit(ctx, bakeFish(stage), fx, fy, Math.sin(t * (scared ? 3.2 : 0.8) + i * 2.1) < 0, 1);
      ctx.restore();
    }
    if (scared) blit(ctx, bakeIconAlert(), x, y - 58, false, 1);
  };
}

// --------------------------------------------------------------------- Hero
function heroDraw(): TestItem['draw'] {
  return (api, ctx, x, y, frame) => {
    const sheet = api.assets.pixelHeroV10;
    if (!sheet || !GameAssets.isReady(sheet.img)) { sheetPending(ctx, x, y, 'Hero'); return; }
    // Sheet 8 cột × 2 hàng: hàng 0 = đi 0-7, hàng 1: idle 8-11, bắn 13.
    const frameIdx = [8, 9, 0, 1, 13][frame] ?? 8;
    const scale = sheet.tints ? 1 : 2;
    const sprW = sheet.frameW * scale;
    const sprH = sheet.frameH * scale;
    footShadow(ctx, x, y, 26, 0.4);
    ctx.save();
    ctx.translate(x, y);
    GameAssets.drawSheetFrameBottomAnchored(ctx, sheet, frameIdx, sprW, sprH, 2);
    ctx.restore();
  };
}

// ------------------------------------------------------------------- Zombie
const ZOM_FRAMES = ['idle0', 'idle1', 'walk0', 'walk1', 'attack'];
// Zombie được tạo lúc đặt (new Zombie với đúng type/affix/variant);
// hàm vẽ chỉ ép khung qua các field public của Zombie.
function zombieDraw(): TestItem['draw'] {
  return (api, ctx, x, y, frame, _t, placed) => {
    const z = placed?.zombie;
    if (!z) return;
    z.x = x; z.y = y;
    const f = ZOM_FRAMES[frame] ?? 'idle0';
    if (f === 'idle0') { z.freezeTimer = 1; z.animClock = 0.6; z.walkCycle = 0; z.attackAnimTimer = 0; }
    else if (f === 'idle1') { z.freezeTimer = 1; z.animClock = 0; z.walkCycle = 0; z.attackAnimTimer = 0; }
    else if (f === 'walk0') { z.freezeTimer = 0; z.walkCycle = 0; z.attackAnimTimer = 0; }
    else if (f === 'walk1') { z.freezeTimer = 0; z.walkCycle = 1; z.attackAnimTimer = 0; }
    else { z.freezeTimer = 0; z.attackAnimTimer = 1; }
    z.render(ctx, undefined, api.assets, false, { dark: api.night });
  };
}

// ------------------------------------------------------------------ catalog
function item(
  id: string, group: TestGroup, name: string, w: number, h: number,
  frames: string[], draw: TestItem['draw'], zom?: { type: ZombieType; variant: BossVariant },
): TestItem {
  return { id, group, name, size: `${w}×${h}`, w, h, frames: frames.map(frameName), draw, zom };
}

const FOLK_NAMES: { id: string; label: string; woman: boolean }[] = [
  { id: 'anh_sau', label: 'Anh Sáu', woman: false },
  { id: 'co_ba', label: 'Cô Ba', woman: true },
  { id: 'bac_tam', label: 'Bác Tám', woman: false },
  { id: 'chi_tu', label: 'Chị Tư', woman: true },
  { id: 'ong_ba', label: 'Ông Ba', woman: false },
  { id: 'ba_hai', label: 'Bà Hai', woman: true },
  { id: 'chu_bay', label: 'Chú Bảy', woman: false },
  { id: 'di_ut', label: 'Dì Út', woman: true },
];
const ROLE_LABEL: Record<VillagerRole, string> = {
  CANH_GAC: 'Canh gác', NONG_DAN: 'Nông dân', THO: 'Thợ sửa', BUON_BAN: 'Buôn bán', DAN_THUONG: 'Dân thường',
};
const ROLE_ID: Record<VillagerRole, string> = {
  CANH_GAC: 'canh_gac', NONG_DAN: 'nong_dan', THO: 'tho', BUON_BAN: 'buon_ban', DAN_THUONG: 'dan_thuong',
};

function buildCatalog(): TestItem[] {
  const out: TestItem[] = [];
  // NPC: 8 dân có tên × 5 vai trò.
  for (const n of FOLK_NAMES) {
    for (const role of ROLE_ROWS) {
      out.push(item(
        `npc_${n.id}_${ROLE_ID[role]}`, 'npc', `${n.label} — ${ROLE_LABEL[role]}`,
        64, 64, ROLE_FRAMES, roleDraw(role, n.woman),
      ));
    }
  }
  // NPC: vai trò chung (nam/nữ).
  for (const role of ROLE_ROWS) {
    for (const woman of [false, true]) {
      out.push(item(
        `npc_${ROLE_ID[role]}_${woman ? 'nu' : 'nam'}`, 'npc',
        `${ROLE_LABEL[role]} — ${woman ? 'nữ' : 'nam'}`,
        64, 64, ROLE_FRAMES, roleDraw(role, woman),
      ));
    }
  }
  // NPC: dân thường (vẽ bằng drawPerson thật, seed cố định).
  const crowdSeed = (start: number, woman: boolean) => seedForGender(start, woman, 'SQUARE');
  out.push(item('npc_dan_thuong_nam_tre', 'npc', 'Dân thường — nam trẻ', 64, 64, CROWD_FRAMES, crowdDraw(crowdSeed(11, false), 'SQUARE')));
  out.push(item('npc_dan_thuong_nu_toc_dai', 'npc', 'Dân thường — nữ tóc dài', 64, 64, CROWD_FRAMES, crowdDraw(crowdSeed(23, true), 'SQUARE')));
  out.push(item('npc_dan_thuong_nam_gia', 'npc', 'Dân thường — nam già', 64, 64, CROWD_FRAMES, crowdDraw(crowdSeed(37, false), 'SQUARE')));
  out.push(item('npc_dan_thuong_nu_bui_toc', 'npc', 'Dân thường — nữ búi tóc', 64, 64, CROWD_FRAMES, crowdDraw(crowdSeed(53, true), 'SQUARE')));
  // NPC đặc biệt.
  out.push(item('npc_hero', 'npc', 'Nhân vật chính (Hero v10)', 64, 64, ['idle0', 'idle1', 'walk0', 'walk1', 'fire'], heroDraw()));
  out.push(item('npc_ba_ngoai', 'npc', 'Bà Ngoại (ngồi bếp lửa)', 64, 64, ['sit0', 'sit1', 'portrait'], grandmaDraw()));
  out.push(item('npc_ba_tu', 'npc', 'Bà Tư (thầy thuốc)', 64, 64, POI_FRAMES, poiRowDraw('HEALER')));
  out.push(item('npc_chu_sau', 'npc', 'Chú Sáu (thợ đèn)', 64, 64, POI_FRAMES, poiRowDraw('LAMPWRIGHT')));
  out.push(item('npc_ngu_dan', 'npc', 'Ngư dân (lang thang)', 64, 64, GIRL_FRAMES, fishermanDraw()));
  out.push(item('npc_co_gai', 'npc', 'Cô gái', 64, 64, GIRL_FRAMES, girlDraw()));
  out.push(item('npc_dan_quan', 'npc', 'Dân quân', 64, 64, ['idle', 'fire'], (_a, ctx, x, y, frame) => {
    drawMilitiaSprite(ctx, x, y, 1, frame === 1, 100);
  }));
  out.push(item('npc_tre_con', 'npc', 'Trẻ con', 64, 64, ['walk0', 'walk1', 'walk2', 'walk3'], (_a, ctx, x, y, frame) => {
    drawKidSprite(ctx, x, y, frame, false);
  }));
  // POI: công trình + 6 vai tại chỗ + đồ dùng làng.
  out.push(item('poi_bep_lua', 'poi', 'Bếp lửa', 40, 40, ['fire'], (api, ctx, x, y) => {
    api.terrain.renderCampfire34(ctx, { id: 1, x, y }, api.assets);
  }));
  out.push(item('poi_gieng', 'poi', 'Giếng', 64, 80, ['idle'], (_a, ctx, x, y) => { VP.drawWell(ctx, x, y, false, false); }));
  out.push(item('poi_lu_nuoc', 'poi', 'Lu nước', 48, 64, ['idle'], (_a, ctx, x, y) => { VP.drawRainJar(ctx, x, y, 1, false, 0); }));
  // FARM P4 — ao ca nuoi (AO_NUOI): ho ao + 4 loai x 3 giai doan + hoang.
  // Khac lu ca (poi_lu_nuoc o tren): ao nuoi thit de nau, lu nuoi song de ban.
  out.push(item('poi_ao_ca_trong', 'poi', 'Ao cá (trống)', 96, 96, ['trống'], farmPondDraw(null)));
  const FARM_FISH: { id: string; label: string; fish: FarmFishId }[] = [
    { id: 'ro', label: 'Cá rô', fish: 'RO' },
    { id: 'tra', label: 'Cá tra', fish: 'TRA' },
    { id: 'tre', label: 'Cá trê', fish: 'TRE' },
    { id: 'loc', label: 'Cá lóc', fish: 'LOC' },
  ];
  for (const f of FARM_FISH) {
    out.push(item(`poi_ao_ca_${f.id}`, 'poi', `Ao cá — ${f.label}`, 96, 96, ['cá con', 'cá vừa', 'cá lớn', 'hoảng'], farmPondDraw(f.fish)));
  }
  out.push(item('poi_da_mai', 'poi', 'Đá mài', 48, 32, ['idle'], (_a, ctx, x, y) => { VP.drawWhetstone(ctx, x, y, true); }));
  out.push(item('poi_den_me', 'poi', 'Đền Mẹ', 64, 80, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawWaterTemple(ctx, x, y, false, t); }));
  out.push(item('poi_ban_tho', 'poi', 'Bàn thờ', 48, 64, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawAltar(ctx, x, y, true, t); }));
  out.push(item('poi_ong_dia', 'poi', 'Ông Địa', 40, 56, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawOngDia(ctx, x, y, false, t); }));
  out.push(item('poi_thay_thuoc', 'poi', 'Thầy thuốc (tại chỗ)', 64, 64, POI_FRAMES, poiRowDraw('HEALER')));
  out.push(item('poi_ngu_dan', 'poi', 'Ngư dân (tại bến)', 64, 64, GIRL_FRAMES, fishermanDraw()));
  out.push(item('poi_nau_an', 'poi', 'Nấu ăn', 64, 64, POI_FRAMES, poiRowDraw('COOK')));
  out.push(item('poi_giat', 'poi', 'Giặt giũ', 64, 64, POI_FRAMES, poiRowDraw('WASH')));
  out.push(item('poi_tho_den', 'poi', 'Thợ đèn (tại chỗ)', 64, 64, POI_FRAMES, poiRowDraw('LAMPWRIGHT')));
  out.push(item('poi_buon_ban', 'poi', 'Buôn bán (tại sạp)', 64, 64, POI_FRAMES, poiRowDraw('VENDOR')));
  // P3 farm chan nuoi: 3 chuong farm (sprite da bake, 96x96 = 1 o grid).
  out.push(item('poi_chuong_ga', 'poi', 'Chuồng gà (farm)', 96, 96, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakePenGa(), x, y, false, 1); }));
  out.push(item('poi_chuong_vit', 'poi', 'Chuồng vịt (farm)', 96, 96, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakePenVit(), x, y, false, 1); }));
  out.push(item('poi_chuong_trau', 'poi', 'Chuồng trâu (farm)', 96, 96, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakePenTrau(), x, y, false, 1); }));
  out.push(item('poi_lo_gom', 'poi', 'Lò gốm', 64, 64, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawKiln(ctx, x, y, true, t); }));
  out.push(item('poi_vuon_thuoc', 'poi', 'Vườn thuốc', 64, 48, ['idle'], (_a, ctx, x, y) => { VP.drawHerbGarden(ctx, x, y, true, false); }));
  out.push(item('poi_ruong_muoi', 'poi', 'Ruộng muối', 96, 48, ['idle'], (_a, ctx, x, y) => { VP.drawSaltField(ctx, x, y, 3); }));
  out.push(item('poi_xich_du', 'poi', 'Xích đu', 64, 80, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawSwing(ctx, x, y, t, false); }));
  out.push(item('poi_vong', 'poi', 'Võng', 80, 40, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawHammock(ctx, x, y, t, false); }));
  // Farm P2 — trong trot: o ruong trong + 4 cay x 3 giai doan + giot nuoc.
  // (P3/P4 them chuong/ao/ca vao cung nhom 'farm'.) Ve qua ham bake that.
  const CROP_FRAMES = ['mầm', 'non', 'chín'];
  const cropStage = (f: number): 0 | 1 | 2 => (f <= 0 ? 0 : f >= 2 ? 2 : 1);
  out.push(item('farm_ruong_trong', 'farm', 'Ô ruộng trống', 64, 64, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakeFieldEmpty(), x, y, false, 1); }));
  out.push(item('farm_lua', 'farm', 'Lúa (3 ngày, không cần tưới)', 64, 64, CROP_FRAMES, (_a, ctx, x, y, f) => { blit(ctx, bakeCropRice(cropStage(f)), x, y, false, 1); }));
  out.push(item('farm_rau', 'farm', 'Rau muống (2 ngày, cần tưới)', 64, 64, CROP_FRAMES, (_a, ctx, x, y, f) => { blit(ctx, bakeCropRau(cropStage(f)), x, y, false, 1); }));
  out.push(item('farm_cu', 'farm', 'Khoai lang (3 ngày, cần tưới)', 64, 64, CROP_FRAMES, (_a, ctx, x, y, f) => { blit(ctx, bakeCropKhoai(cropStage(f)), x, y, false, 1); }));
  out.push(item('farm_ot', 'farm', 'Ớt hiểm (4 ngày, cần tưới)', 64, 64, CROP_FRAMES, (_a, ctx, x, y, f) => { blit(ctx, bakeCropOt(cropStage(f)), x, y, false, 1); }));
  // IDEA-MERCHANT — Bi do (5 ngay, can tuoi): hat giong hiem chi mua o thuong nhan lang thang.
  out.push(item('farm_bi', 'farm', 'Bí đỏ (5 ngày, cần tưới — hạt giống hiếm)', 64, 64, CROP_FRAMES, (_a, ctx, x, y, f) => { blit(ctx, bakeCropBi(cropStage(f)), x, y, false, 1); }));
  out.push(item('farm_icon_nuoc', 'farm', 'Giọt nước (ô đã tưới)', 24, 24, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakeIconWater(), x, y, false, 1); }));
  // P6 farm: bep nau + 4 icon trang thai con lai (trung/bao dong/cho an/khoi)
  // + o lua chin (giai doan 2, co vong vang nhap nhay trong game).
  out.push(item('farm_bep_nau', 'farm', 'Bếp nấu (farm)', 96, 96, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakeBepNau(), x, y, false, 1); }));
  out.push(item('farm_icon_trung', 'farm', 'Trứng (chuồng có trứng chờ thu)', 24, 24, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakeIconEgg(), x, y, false, 1); }));
  out.push(item('farm_icon_bao_dong', 'farm', 'Báo động ! (vịt kêu / chuồng hỏng / ao hoảng)', 24, 24, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakeIconAlert(), x, y, false, 1); }));
  out.push(item('farm_icon_cam', 'farm', 'Hạt cám (ao đói, cần cho ăn)', 24, 24, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakeIconFeed(), x, y, false, 1); }));
  out.push(item('farm_icon_khoi', 'farm', 'Khói bếp (có món nấu được)', 24, 24, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakeIconSmoke(), x, y, false, 1); }));
  out.push(item('farm_lua_chin', 'farm', 'Lúa chín (giai đoạn 2 — gặt được)', 64, 64, ['idle'], (_a, ctx, x, y) => { blit(ctx, bakeCropRice(2), x, y, false, 1); }));
  // Vật thể: nhà, cây, ghe.
  out.push(item('obj_nha_san', 'vat', 'Nhà sàn', 160, 184, ['idle'], (_a, ctx, x, y) => { Village.renderHouse(ctx, x - 78, y, 156, 64, 1); }));
  out.push(item('obj_kho', 'vat', 'Kho', 124, 118, ['idle'], (_a, ctx, x, y) => { Village.renderShed(ctx, x - 60, y, 120, 48, 1); }));
  // Y tuong 10 — Thap trong 3 cap (cap 1 nhu cu; cap 2 them co do; cap 3 them trong dong + vien vang).
  out.push(item('obj_thap_trong_1', 'vat', 'Tháp trống cấp 1', 64, 120, ['idle'], (api, ctx, x, y) => {
    api.terrain.renderTurret34(ctx, {
      id: 1, x, y, radius: 24, angle: 0, range: 200, fireRate: 1, fireCooldown: 0,
      damage: 10, lifeTime: 45, maxLifeTime: 45, muzzleFlashTimer: 0, towerLevel: 1,
    }, api.assets);
  }));
  out.push(item('obj_thap_trong_2', 'vat', 'Tháp trống cấp 2 (cờ đỏ)', 64, 120, ['idle'], (api, ctx, x, y) => {
    api.terrain.renderTurret34(ctx, {
      id: 2, x, y, radius: 24, angle: 0, range: 200, fireRate: 1, fireCooldown: 0,
      damage: 10, lifeTime: 45, maxLifeTime: 45, muzzleFlashTimer: 0, towerLevel: 2,
    }, api.assets);
  }));
  out.push(item('obj_thap_trong_3', 'vat', 'Tháp trống cấp 3 (cờ + trống đồng)', 64, 120, ['idle'], (api, ctx, x, y) => {
    api.terrain.renderTurret34(ctx, {
      id: 3, x, y, radius: 24, angle: 0, range: 200, fireRate: 1, fireCooldown: 0,
      damage: 10, lifeTime: 45, maxLifeTime: 45, muzzleFlashTimer: 0, towerLevel: 3,
    }, api.assets);
  }));
  out.push(item('obj_rao', 'vat', 'Hàng rào', 80, 16, ['idle'], (_a, ctx, x, y) => { Village.renderFence(ctx, x - 40, y, 80, 16, 1); }));
  out.push(item('obj_tre', 'vat', 'Tre', 120, 256, ['idle'], (_a, ctx, x, y) => { PS.drawBambooGrove(ctx, x, y, 3); }));
  out.push(item('obj_dua', 'vat', 'Dừa', 200, 230, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawCoconutPalm(ctx, x, y, false, t); }));
  out.push(item('obj_duoc', 'vat', 'Đước', 200, 224, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawMangroveClump(ctx, x, y, t); }));
  out.push(item('obj_ban', 'vat', 'Cây bần', 160, 192, ['idle'], (_a, ctx, x, y) => { PS.drawBanTree(ctx, x, y, true, true, 7); }));
  out.push(item('obj_chuoi', 'vat', 'Chuối', 120, 120, ['idle'], (_a, ctx, x, y) => { PS.drawBananaBush(ctx, x, y, false); }));
  out.push(item('obj_da', 'vat', 'Cây đa', 300, 300, ['idle'], (_a, ctx, x, y) => {
    const b: Banyan = { x, y, seed: 7, cutDay: 0 };
    renderBanyan(ctx, b, 0, false);
  }));
  out.push(item('obj_xoai', 'vat', 'Xoài', 200, 224, ['idle'], (_a, ctx, x, y) => { PS.drawMango(ctx, x, y, true, false); }));
  out.push(item('obj_sau_rieng', 'vat', 'Sầu riêng', 200, 246, ['idle'], (_a, ctx, x, y) => { PS.drawDurian(ctx, x, y, false, 3); }));
  out.push(item('obj_vu_sua', 'vat', 'Vú sữa', 200, 224, ['idle'], (_a, ctx, x, y) => { PS.drawStarApple(ctx, x, y, 3); }));
  out.push(item('obj_chuong_lon', 'vat', 'Chuồng lợn', 120, 80, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawSty(ctx, x, y, 1, t); }));
  out.push(item('obj_quan_ca_phe', 'vat', 'Quán cà phê', 96, 86, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawCafe(ctx, x, y, true, t); }));
  out.push(item('obj_xe_hang', 'vat', 'Xe hàng', 96, 64, ['idle'], (_a, ctx, x, y) => { VP.drawRiceCart(ctx, x, y); }));
  out.push(item('obj_cay_sung', 'vat', 'Cây sung', 160, 180, ['idle'], (_a, ctx, x, y) => { VP.drawFigTree(ctx, x, y, true, 5); }));
  out.push(item('obj_ao_sen', 'vat', 'Ao sen', 120, 80, ['idle'], (_a, ctx, x, y, _f, t) => { VP.drawLotusPond(ctx, x, y, true, false, t); }));
  out.push(item('obj_xuong_ba_la', 'vat', 'Xuồng ba lá', 126, 40, ['idle'], (_a, ctx, x, y) => { BS.drawRowBoatSprite(ctx, x, y, 1, false, 0); }));
  // IDEA-BRIDGE — Cau go ra ben 3 giai doan (ve tren cau gia 200x34 + nen van go goc).
  const bridgeDraw = (stage: 0 | 1 | 2): TestItem['draw'] => (api, ctx, x, y, _f, t) => {
    const pier = { x: x - 100, y: y - 44, w: 200, h: 34 };
    // Khong dung hex literal trong file nay (check_test_screen bat buoc rgba).
    ctx.fillStyle = 'rgba(59,42,28,1)';
    ctx.fillRect(pier.x - 2, pier.y + 2, pier.w + 4, pier.h + 4);
    for (let xx = pier.x; xx < pier.x + pier.w; xx += 8) {
      ctx.fillStyle = ((xx / 8) | 0) % 3 === 0 ? 'rgba(154,117,80,1)' : 'rgba(169,132,92,1)';
      ctx.fillRect(xx, pier.y, 6, pier.h);
    }
    ctx.fillStyle = 'rgba(201,167,122,1)';
    ctx.fillRect(pier.x, pier.y, pier.w, 2);
    drawBridgeOverlay(ctx, pier, { x: x - 100, y: y - 44 }, stage, t, api.night);
  };
  out.push(item('obj_cau_gay', 'vat', 'Cầu bến — gãy', 220, 60, ['idle'], bridgeDraw(0)));
  out.push(item('obj_cau_khung', 'vat', 'Cầu bến — khung', 220, 60, ['idle'], bridgeDraw(1)));
  out.push(item('obj_cau_xong', 'vat', 'Cầu bến — xong', 220, 60, ['idle'], bridgeDraw(2)));
  out.push(item('obj_ghe_cho', 'vat', 'Ghe chợ', 130, 48, ['idle'], (_a, ctx, x, y) => { BS.drawMarketBoatSprite(ctx, x, y, 'FOOD', false, 0); }));
  // IDEA-MERCHANT — Ghe thuong nhan lang thang (co vang + tui vang tren cay beo).
  out.push(item('obj_ghe_thuong_nhan', 'vat', 'Ghe thương nhân', 130, 48, ['idle'], (_a, ctx, x, y) => { BS.drawMarketBoatSprite(ctx, x, y, 'THUONG_NHAN', false, 0); }));
  out.push(item('obj_ghe_ngo', 'vat', 'Ghe đua', 160, 48, ['idle'], (_a, ctx, x, y) => { BS.drawRaceBoatSprite(ctx, x, y, true, 0); }));
  out.push(item('obj_ghe_den', 'vat', 'Ghe đen', 130, 48, ['idle'], (_a, ctx, x, y) => { BS.drawBlackBoatSprite(ctx, x, y, 0); }));
  out.push(item('obj_ghe_don_ca', 'vat', 'Ghe đờn ca', 130, 48, ['idle'], (_a, ctx, x, y, _f, t) => { BS.drawSongBoatSprite(ctx, x, y, 0, t); }));
  out.push(item('obj_ghe_ma', 'vat', 'Ghe ma', 150, 56, ['idle'], (_a, ctx, x, y) => { BS.drawGhostBoatSprite(ctx, x, y, 1, false, 0, 0); }));
  // Zombie: 35 loại + 2 boss (affix chọn ở panel, hoặc hậu tố _shock/_blazing/… trong URL).
  // Mech 17-26: 10 loại mới có cơ chế riêng (xem docs/zombie-mechanics-17-26.md).
  // Mech 27-36: 10 loại mới có cơ chế riêng (xem docs/zombie-mechanics-27-36.md).
  const zomTypes: { id: string; label: string; type: ZombieType; variant: BossVariant }[] = [
    { id: 'walker', label: 'Walker', type: ZombieType.WALKER, variant: 'TYRANT' },
    { id: 'runner', label: 'Runner', type: ZombieType.RUNNER, variant: 'TYRANT' },
    { id: 'tank', label: 'Tank', type: ZombieType.TANK, variant: 'TYRANT' },
    { id: 'exploder', label: 'Exploder', type: ZombieType.EXPLODER, variant: 'TYRANT' },
    { id: 'spitter', label: 'Spitter', type: ZombieType.SPITTER, variant: 'TYRANT' },
    { id: 'stalker', label: 'Stalker', type: ZombieType.STALKER, variant: 'TYRANT' },
    { id: 'summoner', label: 'Summoner', type: ZombieType.SUMMONER, variant: 'TYRANT' },
    { id: 'swimmer', label: 'Swimmer', type: ZombieType.SWIMMER, variant: 'TYRANT' },
    { id: 'grabber', label: 'Grabber', type: ZombieType.GRABBER, variant: 'TYRANT' },
    { id: 'diver', label: 'Diver', type: ZombieType.DIVER, variant: 'TYRANT' },
    { id: 'climber', label: 'Climber', type: ZombieType.CLIMBER, variant: 'TYRANT' },
    { id: 'burrower', label: 'Burrower', type: ZombieType.BURROWER, variant: 'TYRANT' },
    { id: 'wisp', label: 'Wisp', type: ZombieType.WISP, variant: 'TYRANT' },
    { id: 'charger', label: 'Charger', type: ZombieType.CHARGER, variant: 'TYRANT' },
    { id: 'thrower', label: 'Thrower', type: ZombieType.THROWER, variant: 'TYRANT' },
    { id: 'leecher', label: 'Leecher (bám hút máu)', type: ZombieType.LEECHER, variant: 'TYRANT' },
    { id: 'slammer', label: 'Slammer (sóng xung kích)', type: ZombieType.SLAMMER, variant: 'TYRANT' },
    { id: 'blinder', label: 'Blinder (bùn mờ mắt)', type: ZombieType.BLINDER, variant: 'TYRANT' },
    { id: 'screamer', label: 'Screamer (gào choáng)', type: ZombieType.SCREAMER, variant: 'TYRANT' },
    { id: 'mender', label: 'Mender (hồi máu bầy)', type: ZombieType.MENDER, variant: 'TYRANT' },
    { id: 'bloater', label: 'Bloater (vỡ ra Kẻ Lết)', type: ZombieType.BLOATER, variant: 'TYRANT' },
    { id: 'shielder', label: 'Shielder (khiên trước)', type: ZombieType.SHIELDER, variant: 'TYRANT' },
    { id: 'drummer', label: 'Drummer (tăng tốc bầy)', type: ZombieType.DRUMMER, variant: 'TYRANT' },
    { id: 'shellback', label: 'Shellback (yếu sau lưng)', type: ZombieType.SHELLBACK, variant: 'TYRANT' },
    { id: 'mimic', label: 'Mimic (giả thùng)', type: ZombieType.MIMIC, variant: 'TYRANT' },
    // Roster 3 (27-30): loai thuong moi.
    { id: 'regrower', label: 'Regrower (tái thịt)', type: ZombieType.REGROWER, variant: 'TYRANT' },
    { id: 'mistling', label: 'Mistling (né đạn 50%)', type: ZombieType.MISTLING, variant: 'TYRANT' },
    { id: 'muddy', label: 'Muddy (đạn 50%, sợ lửa)', type: ZombieType.MUDDY, variant: 'TYRANT' },
    { id: 'trapper', label: 'Trapper (đào hố bẫy)', type: ZombieType.TRAPPER, variant: 'TYRANT' },
    // Roster 3 (31-36): trum mini, sheet boss 128x128.
    { id: 'mud_tyrant', label: 'Trùm Bùn (sóng xung kích 340)', type: ZombieType.MUD_TYRANT, variant: 'TYRANT' },
    { id: 'river_witch', label: 'Bà Đồng Sông (sương mù + gọi bầy)', type: ZombieType.RIVER_WITCH, variant: 'TYRANT' },
    { id: 'drowned_croc', label: 'Cá Sấu Chìm (bụng ×2 lúc đớp)', type: ZombieType.DROWNED_CROC, variant: 'TYRANT' },
    { id: 'giant', label: 'Kẻ Khổng Lồ (rung màn hình)', type: ZombieType.GIANT, variant: 'TYRANT' },
    { id: 'wailing_maiden', label: 'Ma Nữ Sông (khóc tăng SỢ)', type: ZombieType.WAILING_MAIDEN, variant: 'TYRANT' },
    { id: 'blackwater_king', label: 'Vua Nước Đen (trùm cuối vô tận)', type: ZombieType.BLACKWATER_KING, variant: 'TYRANT' },
    { id: 'boss', label: 'Boss Thủy Quái (TYRANT)', type: ZombieType.BOSS, variant: 'TYRANT' },
    { id: 'boss_overlord', label: 'Boss OVERLORD', type: ZombieType.BOSS, variant: 'OVERLORD' },
  ];
  for (const z of zomTypes) {
    const boss = z.type === ZombieType.BOSS || isMiniBossType(z.type);
    out.push(item(
      `zom_${z.id}`, 'zom', z.label, boss ? 128 : 64, boss ? 128 : 64,
      ZOM_FRAMES, zombieDraw(), { type: z.type, variant: z.variant },
    ));
  }
  return out;
}

export const TEST_CATALOG: TestItem[] = buildCatalog();
export const TEST_CATALOG_BY_ID = new Map<string, TestItem>(TEST_CATALOG.map((i) => [i.id, i]));
export const TEST_GROUPS: { id: TestGroup; label: string }[] = [
  { id: 'npc', label: 'NPC' },
  { id: 'poi', label: 'POI' },
  { id: 'vat', label: 'Vật thể' },
  { id: 'zom', label: 'Zombie' },
  { id: 'farm', label: 'Nông trại' },
];
const AFFIX_BY_SUFFIX: Record<string, EliteAffix> = {
  shock: 'SHOCK', blazing: 'BLAZING', armored: 'ARMORED', vampiric: 'VAMPIRIC',
};

/** Parse 1 spawn id: `zom_tank_shock` → {zom_tank, SHOCK}; id không khớp → undefined. */
export function parseSpawnId(raw: string): { item: TestItem; affix: EliteAffix } | undefined {
  const id = raw.trim().toLowerCase();
  if (!id) return undefined;
  let item = TEST_CATALOG_BY_ID.get(id);
  let affix: EliteAffix = 'NONE';
  if (!item) {
    const parts = id.split('_');
    const last = parts[parts.length - 1];
    if (AFFIX_BY_SUFFIX[last] !== undefined) {
      const base = parts.slice(0, -1).join('_');
      item = TEST_CATALOG_BY_ID.get(base);
      if (item) affix = AFFIX_BY_SUFFIX[last];
    }
  }
  if (!item) return undefined;
  // WISP/THROWER/MISTLING + 6 trum mini không nhận affix (luật game) — bỏ qua hậu tố.
  if (item.group === 'zom' && item.zom && (item.zom.type === ZombieType.WISP || item.zom.type === ZombieType.THROWER || item.zom.type === ZombieType.MISTLING || isMiniBossType(item.zom.type))) affix = 'NONE';
  return { item, affix };
}

/** Parse `?spawn=id1,id2` — bỏ qua id lạ, giữ thứ tự. */
export function parseSpawnList(param: string | null): { item: TestItem; affix: EliteAffix }[] {
  if (!param) return [];
  const out: { item: TestItem; affix: EliteAffix }[] = [];
  for (const raw of param.split(',')) {
    const parsed = parseSpawnId(raw);
    if (parsed) out.push(parsed);
  }
  return out;
}

// ------------------------------------------------------------------- class
export interface TestScreenDeps {
  assets: GameAssets;
  terrain: TestTerrain;
  canvas: HTMLCanvasElement;
  input: { clearPendingRequests(): void };
}

const SAND: [number, number, number] = [200, 160, 90];
const INK = 'rgba(255,232,176,1)';
const INK_DIM = 'rgba(255,232,176,0.65)';
const PANEL_BG = 'rgba(16,12,6,0.93)';
const BTN_BG = 'rgba(255,232,176,0.14)';
const BTN_ACTIVE = 'rgba(255,232,176,0.35)';
const BTN_BORDER = 'rgba(255,232,176,0.4)';

export class TestScreen {
  isOpen = false;
  isNight = false;
  zoom = 1;
  gridOn = true;
  placed: Placed[] = [];
  selectedCatalog: TestItem | undefined;
  selectedPlaced: Placed | undefined;
  frame = 0;
  affix: EliteAffix = 'NONE';

  private time = 0;
  private nextZombieId = 1;
  private group: TestGroup = 'npc';
  private readonly assets: GameAssets;
  private readonly terrain: TestTerrain;
  private readonly canvas: HTMLCanvasElement;
  private readonly input: { clearPendingRequests(): void };
  private panel!: HTMLDivElement;
  private listEl!: HTMLDivElement;
  private infoEl!: HTMLDivElement;
  private frameLabel!: HTMLSpanElement;
  private affixRow!: HTMLDivElement;
  private affixSelect!: HTMLSelectElement;
  private nightBtn!: HTMLButtonElement;
  private zoomBtn!: HTMLButtonElement;
  private gridBtn!: HTMLButtonElement;
  private copyBtn!: HTMLButtonElement;
  private copyFeedback!: HTMLSpanElement;
  private panelToggle!: HTMLButtonElement;
  private lastVirt = { w: 480, h: 270 };
  private mouseVirt: { x: number; y: number } | undefined;
  private ghostZombies = new Map<string, Zombie>();
  /** Dialog modal nao dang mo luc bat man test (de dong tam + mo lai sau). */
  private closedDialogs: string[] = [];

  constructor(deps: TestScreenDeps) {
    this.assets = deps.assets;
    this.terrain = deps.terrain;
    this.canvas = deps.canvas;
    this.input = deps.input;
    this.buildPanel();
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
    this.canvas.addEventListener('contextmenu', (e) => { if (this.isOpen) e.preventDefault(); });
  }

  // ------------------------------------------------------------ mở / đóng
  open(spawnParam?: string | null): void {
    this.isOpen = true;
    this.panel.style.display = 'block';
    document.body.classList.add('test-screen-open');
    // Dialog modal dang mo (vd menu chinh) lam ca trang inert -> nuot het
    // click chuot. Dong tam tat ca (go onclose tam de khong chay side-effect
    // nhu pauseDialog.onclose -> resume game), mo lai khi dong man test.
    this.suspendDialogs();
    this.input.clearPendingRequests();
    if (spawnParam !== undefined) {
      const list = parseSpawnList(spawnParam);
      if (list.length > 0) this.placeAuto(list);
    }
    this.refreshPanel();
  }
  /** Mở từ URL: ?test=1[&spawn=id1,id2]. Trả về true nếu đã mở. */
  openFromUrl(): boolean {
    if (typeof location === 'undefined') return false;
    const params = new URLSearchParams(location.search);
    if (!params.has('test')) return false;
    this.open(params.get('spawn'));
    return true;
  }
  collapsePanel(): void {
    this.panel.style.display = 'none';
    this.panelToggle.style.display = 'block';
  }
  expandPanel(): void {
    this.panel.style.display = 'block';
    this.panelToggle.style.display = 'none';
  }
  close(): void {
    this.isOpen = false;
    this.panel.style.display = 'none';
    this.panelToggle.style.display = 'none';
    document.body.classList.remove('test-screen-open');
    this.restoreDialogs();
    this.selectedPlaced = undefined;
    this.input.clearPendingRequests();
  }
  private suspendDialogs(): void {
    this.closedDialogs = [];
    for (const d of [...document.querySelectorAll('dialog')]) {
      if (!d.open || !d.id) continue;
      const handler = d.onclose;
      d.onclose = null;
      try { d.close(); } catch { /* bo qua */ }
      d.onclose = handler;
      this.closedDialogs.push(d.id);
    }
  }
  private restoreDialogs(): void {
    for (const id of this.closedDialogs) {
      const d = document.getElementById(id) as HTMLDialogElement | null;
      if (d && !d.open) {
        try { d.showModal(); } catch { /* bo qua */ }
      }
    }
    this.closedDialogs = [];
  }
  toggle(): void {
    if (this.isOpen) this.close(); else this.open();
  }

  // ------------------------------------------------------------ đặt / xóa
  place(item: TestItem, x: number, y: number, affix: EliteAffix = this.affix): Placed {
    const p: Placed = { item, x, y, frame: this.frame, affix };
    if (item.group === 'zom' && item.zom) {
      p.zombie = new Zombie(this.nextZombieId++, x, y, item.zom.type, 1, affix, item.zom.variant);
    }
    this.placed.push(p);
    this.selectedPlaced = p;
    this.refreshPanel();
    return p;
  }
  placeAtCenter(item: TestItem): void {
    this.place(item, 0, 0);
  }
  /** Xếp các vật từ URL thành lưới ngay ngắn giữa màn hình, không chồng nhau.
   *  - Vật cao xếp chung hàng (sắp theo chiều cao giảm dần) để lưới gọn.
   *  - Mỗi ô đệm 48 world; mỗi vật căn giữa theo chiều dọc ô (chân ở tâm ô + h/2).
   *  - Chọn số cột sao cho lưới vừa khung nhìn; nếu zoom 1x không vừa thì
   *    tự hạ xuống 0.5x. Lưới dịch sang phải nửa panel để căn giữa vùng thấy. */
  placeAuto(list: { item: TestItem; affix: EliteAffix }[]): void {
    this.placed = [];
    if (list.length === 0) { this.refreshPanel(); return; }
    const sorted = [...list].sort((a, b) => b.item.h - a.item.h || b.item.w - a.item.w);
    for (const z of [1, 0.5]) {
      this.zoom = z;
      const layout = this.computeLayout(sorted, z);
      if (layout.fits || z === 0.5) {
        this.applyLayout(sorted, layout);
        break;
      }
    }
    this.selectedPlaced = undefined;
    this.refreshPanel();
  }
  private computeLayout(sorted: { item: TestItem; affix: EliteAffix }[], zoom: number): {
    cols: number; totalW: number; totalH: number; colW: number[]; rowH: number[]; fits: boolean;
  } {
    const s = 0.5 * zoom;
    const rect = this.canvas.getBoundingClientRect();
    const panelVirt = rect.width > 0 ? (264 / rect.width) * this.lastVirt.w : 0;
    const availW = (this.lastVirt.w - panelVirt) / s;
    const availH = this.lastVirt.h / s;
    const pad = 48;
    let best: { cols: number; totalW: number; totalH: number; colW: number[]; rowH: number[]; fits: boolean; overflow: number } | undefined;
    for (let cols = 1; cols <= sorted.length; cols++) {
      const rows = Math.ceil(sorted.length / cols);
      const colW: number[] = [];
      const rowH: number[] = [];
      for (let c = 0; c < cols; c++) {
        let w = 0;
        for (let r = 0; r < rows; r++) {
          const it = sorted[r * cols + c];
          if (it) w = Math.max(w, it.item.w);
        }
        colW.push(w + pad);
      }
      for (let r = 0; r < rows; r++) {
        let h = 0;
        for (let c = 0; c < cols; c++) {
          const it = sorted[r * cols + c];
          if (it) h = Math.max(h, it.item.h);
        }
        rowH.push(h + pad);
      }
      const totalW = colW.reduce((a, b) => a + b, 0);
      const totalH = rowH.reduce((a, b) => a + b, 0);
      const fits = totalW <= availW && totalH <= availH;
      const overflow = Math.max(totalW / availW, totalH / availH);
      if (!best || (fits && !best.fits) || (fits === best.fits && overflow < best.overflow)) {
        best = { cols, totalW, totalH, colW, rowH, fits, overflow };
      }
      if (fits && cols >= Math.ceil(Math.sqrt(sorted.length))) break;
    }
    const b = best as { cols: number; totalW: number; totalH: number; colW: number[]; rowH: number[]; fits: boolean; overflow: number };
    return { cols: b.cols, totalW: b.totalW, totalH: b.totalH, colW: b.colW, rowH: b.rowH, fits: b.fits };
  }
  private applyLayout(sorted: { item: TestItem; affix: EliteAffix }[], layout: {
    cols: number; totalW: number; totalH: number; colW: number[]; rowH: number[];
  }): void {
    const s = 0.5 * this.zoom;
    const rect = this.canvas.getBoundingClientRect();
    const panelVirt = rect.width > 0 ? (264 / rect.width) * this.lastVirt.w : 0;
    const shiftX = (panelVirt / s) / 2;
    const colX: number[] = [];
    let acc = -layout.totalW / 2;
    for (let c = 0; c < layout.cols; c++) { colX.push(acc + layout.colW[c] / 2); acc += layout.colW[c]; }
    const rowY: number[] = [];
    acc = -layout.totalH / 2;
    for (let r = 0; r < layout.rowH.length; r++) { rowY.push(acc + layout.rowH[r] / 2); acc += layout.rowH[r]; }
    sorted.forEach((entry, i) => {
      const c = i % layout.cols;
      const r = Math.floor(i / layout.cols);
      this.place(entry.item, colX[c] + shiftX, rowY[r] + entry.item.h / 2, entry.affix);
    });
  }
  clearAll(): void {
    this.placed = [];
    this.selectedPlaced = undefined;
    this.refreshPanel();
  }
  private hitPlaced(wx: number, wy: number): Placed | undefined {
    const sorted = [...this.placed].sort((a, b) => a.y - b.y);
    for (let i = sorted.length - 1; i >= 0; i--) {
      const p = sorted[i];
      if (Math.abs(wx - p.x) <= p.item.w / 2 && wy >= p.y - p.item.h && wy <= p.y + 4) return p;
    }
    return undefined;
  }

  // ------------------------------------------------------------ copy link
  spawnIdFor(p: Placed): string {
    if (p.item.group === 'zom' && p.affix !== 'NONE') return `${p.item.id}_${p.affix.toLowerCase()}`;
    return p.item.id;
  }
  spawnLink(id: string): string {
    const base = typeof location !== 'undefined'
      ? `${location.origin}${location.pathname}`
      : '';
    return `${base}?test=1&spawn=${id}`;
  }
  async copyLink(): Promise<void> {
    let id: string | undefined;
    if (this.selectedPlaced) id = this.spawnIdFor(this.selectedPlaced);
    else if (this.selectedCatalog) {
      id = this.selectedCatalog.id;
      if (this.selectedCatalog.group === 'zom' && this.affix !== 'NONE') id += `_${this.affix.toLowerCase()}`;
    }
    if (!id) return;
    const url = this.spawnLink(id);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      else throw new Error('no clipboard');
      this.copyFeedback.textContent = 'Đã sao chép link!';
    } catch {
      // Fallback: chọn text để user copy tay.
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); this.copyFeedback.textContent = 'Đã sao chép link!'; }
      catch { this.copyFeedback.textContent = url; }
      ta.remove();
    }
    window.setTimeout(() => { this.copyFeedback.textContent = ''; }, 2000);
  }

  // ------------------------------------------------------------ nhập liệu
  private onKey(e: KeyboardEvent): void {
    if (e.code === 'F9') {
      e.preventDefault();
      this.toggle();
      return;
    }
    if (!this.isOpen) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
      if (e.code === 'Escape') this.close();
      return;
    }
    switch (e.code) {
      case 'Escape': e.preventDefault(); this.close(); break;
      case 'KeyN': e.preventDefault(); this.toggleNight(); break;
      case 'KeyG': e.preventDefault(); this.gridOn = !this.gridOn; this.refreshPanel(); break;
      case 'Digit1': e.preventDefault(); this.zoom = 1; this.refreshPanel(); break;
      case 'Digit2': e.preventDefault(); this.zoom = 2; this.refreshPanel(); break;
      case 'Digit3': e.preventDefault(); this.zoom = 0.5; this.refreshPanel(); break;
      case 'Comma': case 'ArrowLeft': e.preventDefault(); this.stepFrame(-1); break;
      case 'Period': case 'ArrowRight': e.preventDefault(); this.stepFrame(1); break;
      case 'Delete': case 'Backspace':
        e.preventDefault();
        if (this.selectedPlaced) {
          this.placed = this.placed.filter((p) => p !== this.selectedPlaced);
          this.selectedPlaced = undefined;
          this.refreshPanel();
        }
        break;
      default: break;
    }
  }
  private mouseToWorld(e: MouseEvent): { vx: number; vy: number; wx: number; wy: number } {
    const rect = this.canvas.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.lastVirt.w;
    const vy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.lastVirt.h;
    const s = 0.5 * this.zoom;
    const wx = (vx - this.lastVirt.w / 2) / s;
    const wy = (vy - this.lastVirt.h / 2) / s;
    return { vx, vy, wx, wy };
  }
  private onMouseMove(e: MouseEvent): void {
    if (!this.isOpen) return;
    const { vx, vy, wx, wy } = this.mouseToWorld(e);
    this.mouseVirt = { x: vx, y: vy };
    this.infoEl.textContent = this.infoText(wx, wy);
  }
  private onMouseDown(e: MouseEvent): void {
    if (!this.isOpen) return;
    const { wx, wy } = this.mouseToWorld(e);
    const hit = this.hitPlaced(wx, wy);
    if (e.button === 2) {
      // Chuột phải: chọn vật đã đặt (để xem info / copy link), không xóa.
      this.selectedPlaced = hit;
      if (hit) { this.selectedCatalog = hit.item; this.frame = hit.frame; }
      this.refreshPanel();
      return;
    }
    if (e.button !== 0) return;
    if (hit) {
      // Chuột trái vào vật đã đặt: xóa.
      this.placed = this.placed.filter((p) => p !== hit);
      if (this.selectedPlaced === hit) this.selectedPlaced = undefined;
      this.refreshPanel();
      return;
    }
    if (this.selectedCatalog) {
      this.place(this.selectedCatalog, Math.round(wx / 2) * 2, Math.round(wy / 2) * 2);
    } else {
      this.selectedPlaced = undefined;
      this.refreshPanel();
    }
  }

  // ------------------------------------------------------------ điều khiển
  toggleNight(): void { this.isNight = !this.isNight; this.refreshPanel(); }
  stepFrame(d: number): void {
    const item = this.selectedCatalog;
    if (!item || item.frames.length <= 1) return;
    this.frame = (this.frame + d + item.frames.length) % item.frames.length;
    if (this.selectedPlaced) this.selectedPlaced.frame = this.frame;
    this.refreshPanel();
  }
  update(dt: number): void {
    if (!this.isOpen) return;
    this.time += dt;
  }

  // ------------------------------------------------------------ panel DOM
  private buildPanel(): void {
    const style = document.createElement('style');
    style.textContent = [
      'body.test-screen-open #hudLayer, body.test-screen-open dialog { display: none !important; }',
      '#testScreenPanel button:hover { background: rgba(255,232,176,0.28); }',
      '#testScreenPanel button.active { background: rgba(255,232,176,0.35); }',
      '#testScreenPanel select { background: rgba(20,14,8,1); color: rgba(255,232,176,1); border: 1px solid rgba(255,232,176,0.4); border-radius: 6px; padding: 3px 5px; }',
    ].join('\n');
    document.head.appendChild(style);

    this.panel = document.createElement('div');
    this.panel.id = 'testScreenPanel';
    this.panel.style.cssText = [
      'position: fixed', 'left: 8px', 'top: 8px', 'width: 264px',
      'max-height: calc(100vh - 16px)', 'overflow-y: auto',
      `background: ${PANEL_BG}`, `border: 2px solid ${BTN_BORDER}`,
      'border-radius: 10px', `color: ${INK}`, 'font: 13px/1.45 system-ui, sans-serif',
      'padding: 10px', 'z-index: 60', 'display: none', 'box-sizing: border-box',
    ].join(';');

    const header = document.createElement('div');
    header.style.cssText = 'display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;';
    const title = document.createElement('b');
    title.textContent = 'MÀN TEST';
    const hint = document.createElement('span');
    hint.textContent = 'F9 đóng';
    hint.style.cssText = `color: ${INK_DIM}; font-size: 11px;`;
    const collapseBtn = document.createElement('button');
    collapseBtn.textContent = '–';
    collapseBtn.title = 'Thu gọn panel';
    this.styleBtn(collapseBtn);
    collapseBtn.addEventListener('click', () => this.collapsePanel());
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    this.styleBtn(closeBtn);
    closeBtn.addEventListener('click', () => this.close());
    header.append(title, hint, collapseBtn, closeBtn);
    this.panel.appendChild(header);

    const tabs = document.createElement('div');
    tabs.style.cssText = 'display: flex; gap: 4px; margin-bottom: 6px;';
    for (const g of TEST_GROUPS) {
      const b = document.createElement('button');
      b.textContent = g.label;
      b.style.flex = '1';
      this.styleBtn(b);
      b.addEventListener('click', () => { this.group = g.id; this.refreshPanel(); });
      b.dataset.group = g.id;
      tabs.appendChild(b);
    }
    this.panel.appendChild(tabs);

    this.listEl = document.createElement('div');
    this.listEl.style.cssText = 'max-height: 34vh; overflow-y: auto; margin-bottom: 8px;';
    this.panel.appendChild(this.listEl);

    // Hàng khung.
    const frameRow = document.createElement('div');
    frameRow.style.cssText = 'display: flex; gap: 4px; align-items: center; margin-bottom: 6px;';
    const framePrev = document.createElement('button');
    framePrev.textContent = '‹';
    this.styleBtn(framePrev);
    framePrev.addEventListener('click', () => this.stepFrame(-1));
    const frameNext = document.createElement('button');
    frameNext.textContent = '›';
    this.styleBtn(frameNext);
    frameNext.addEventListener('click', () => this.stepFrame(1));
    this.frameLabel = document.createElement('span');
    this.frameLabel.style.cssText = 'flex: 1; text-align: center;';
    const frameTitle = document.createElement('span');
    frameTitle.textContent = 'Khung:';
    frameTitle.style.cssText = `color: ${INK_DIM};`;
    frameRow.append(frameTitle, framePrev, this.frameLabel, frameNext);
    this.panel.appendChild(frameRow);

    // Hàng affix (chỉ hiện khi chọn zombie).
    this.affixRow = document.createElement('div');
    this.affixRow.style.cssText = 'display: none; gap: 4px; align-items: center; margin-bottom: 6px;';
    const affixTitle = document.createElement('span');
    affixTitle.textContent = 'Affix:';
    affixTitle.style.cssText = `color: ${INK_DIM};`;
    this.affixSelect = document.createElement('select');
    for (const [v, label] of [['NONE', 'Không'], ['SHOCK', 'SHOCK'], ['BLAZING', 'BLAZING'], ['ARMORED', 'ARMORED'], ['VAMPIRIC', 'VAMPIRIC']] as const) {
      const o = document.createElement('option');
      o.value = v; o.textContent = label;
      this.affixSelect.appendChild(o);
    }
    this.affixSelect.addEventListener('change', () => { this.affix = this.affixSelect.value as EliteAffix; });
    this.affixRow.append(affixTitle, this.affixSelect);
    this.panel.appendChild(this.affixRow);

    // Hàng điều khiển.
    const ctrl = document.createElement('div');
    ctrl.style.cssText = 'display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px;';
    this.nightBtn = document.createElement('button');
    this.styleBtn(this.nightBtn);
    this.nightBtn.addEventListener('click', () => this.toggleNight());
    this.zoomBtn = document.createElement('button');
    this.styleBtn(this.zoomBtn);
    this.zoomBtn.addEventListener('click', () => { this.zoom = this.zoom === 1 ? 2 : this.zoom === 2 ? 0.5 : 1; this.refreshPanel(); });
    this.gridBtn = document.createElement('button');
    this.styleBtn(this.gridBtn);
    this.gridBtn.addEventListener('click', () => { this.gridOn = !this.gridOn; this.refreshPanel(); });
    const centerBtn = document.createElement('button');
    centerBtn.textContent = 'Đặt ở giữa';
    this.styleBtn(centerBtn);
    centerBtn.addEventListener('click', () => { if (this.selectedCatalog) this.placeAtCenter(this.selectedCatalog); });
    const clearBtn = document.createElement('button');
    clearBtn.textContent = 'Xóa hết';
    this.styleBtn(clearBtn);
    clearBtn.addEventListener('click', () => this.clearAll());
    this.copyBtn = document.createElement('button');
    this.copyBtn.textContent = 'Sao chép link';
    this.styleBtn(this.copyBtn);
    this.copyBtn.addEventListener('click', () => void this.copyLink());
    ctrl.append(this.nightBtn, this.zoomBtn, this.gridBtn, centerBtn, clearBtn, this.copyBtn);
    this.panel.appendChild(ctrl);

    this.copyFeedback = document.createElement('span');
    this.copyFeedback.style.cssText = `color: ${INK_DIM}; font-size: 11px; display: block; min-height: 14px; margin-bottom: 4px;`;
    this.panel.appendChild(this.copyFeedback);

    this.infoEl = document.createElement('div');
    this.infoEl.style.cssText = `color: ${INK_DIM}; font-size: 11px; white-space: pre-line;`;
    this.panel.appendChild(this.infoEl);

    document.body.appendChild(this.panel);

    // Nut mo lai panel khi da thu gon (de xem vat khong bi panel che).
    this.panelToggle = document.createElement('button');
    this.panelToggle.textContent = 'MÀN TEST ▸';
    this.panelToggle.style.cssText = [
      'position: fixed', 'left: 8px', 'top: 8px', 'z-index: 60', 'display: none',
      `background: ${PANEL_BG}`, `color: ${INK}`, `border: 2px solid ${BTN_BORDER}`,
      'border-radius: 8px', 'padding: 6px 10px', 'cursor: pointer', 'font: 13px system-ui, sans-serif',
    ].join(';');
    this.panelToggle.addEventListener('click', () => this.expandPanel());
    document.body.appendChild(this.panelToggle);
  }
  private styleBtn(b: HTMLButtonElement): void {
    b.style.cssText = [
      `background: ${BTN_BG}`, `color: ${INK}`, `border: 1px solid ${BTN_BORDER}`,
      'border-radius: 6px', 'padding: 4px 8px', 'cursor: pointer', 'font: inherit',
    ].join(';');
  }
  private infoText(wx?: number, wy?: number): string {
    const lines: string[] = [];
    if (this.selectedPlaced) {
      const p = this.selectedPlaced;
      lines.push(`Đã chọn: ${p.item.name} (${p.item.size})`);
      if (p.item.group === 'zom' && p.affix !== 'NONE') lines.push(`Affix: ${p.affix}`);
      lines.push(`Vị trí: ${Math.round(p.x)}, ${Math.round(p.y)}`);
    } else if (this.selectedCatalog) {
      lines.push(`Đang chọn: ${this.selectedCatalog.name} (${this.selectedCatalog.size})`);
      lines.push('Bấm vào sân để đặt, bấm vào vật đã đặt để xóa.');
    } else {
      lines.push('Chọn 1 mục trong danh sách rồi bấm vào sân để đặt.');
    }
    lines.push(`Đã đặt: ${this.placed.length} vật`);
    if (wx !== undefined && wy !== undefined) lines.push(`Chuột: ${Math.round(wx)}, ${Math.round(wy)}`);
    return lines.join('\n');
  }
  refreshPanel(): void {
    // Tabs.
    const tabs = this.panel.querySelectorAll<HTMLButtonElement>('button[data-group]');
    tabs.forEach((b) => b.classList.toggle('active', b.dataset.group === this.group));
    // Danh sách.
    this.listEl.innerHTML = '';
    for (const it of TEST_CATALOG.filter((i) => i.group === this.group)) {
      const b = document.createElement('button');
      b.textContent = `${it.name} · ${it.size}`;
      b.style.cssText = [
        `background: ${this.selectedCatalog === it ? BTN_ACTIVE : BTN_BG}`, `color: ${INK}`,
        `border: 1px solid ${BTN_BORDER}`, 'border-radius: 6px', 'padding: 4px 8px',
        'cursor: pointer', 'font: 12px/1.4 system-ui, sans-serif', 'display: block',
        'width: 100%', 'text-align: left', 'margin: 2px 0', 'box-sizing: border-box',
      ].join(';');
      b.addEventListener('click', () => {
        this.selectedCatalog = it;
        this.frame = 0;
        if (this.selectedPlaced) this.selectedPlaced = undefined;
        this.refreshPanel();
      });
      this.listEl.appendChild(b);
    }
    // Khung.
    const item = this.selectedCatalog;
    this.frameLabel.textContent = item
      ? `${item.frames[this.frame] ?? ''} (${this.frame + 1}/${item.frames.length})`
      : '—';
    // Affix.
    const isZom = item?.group === 'zom';
    this.affixRow.style.display = isZom ? 'flex' : 'none';
    if (isZom) this.affixSelect.value = this.affix;
    // Nút điều khiển.
    this.nightBtn.textContent = this.isNight ? 'Ngày (N)' : 'Đêm (N)';
    this.zoomBtn.textContent = `Zoom ${this.zoom}x (1/2/3)`;
    this.gridBtn.textContent = this.gridOn ? 'Lưới: Bật (G)' : 'Lưới: Tắt (G)';
    this.copyBtn.disabled = !this.selectedCatalog && !this.selectedPlaced;
    this.infoEl.textContent = this.infoText();
  }

  // ------------------------------------------------------------ vẽ sân
  renderStage(ctx: CanvasRenderingContext2D, virtW: number, virtH: number, useGl: boolean): void {
    this.lastVirt = { w: virtW, h: virtH };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    // Nền cát phẳng.
    ctx.fillStyle = `rgba(${SAND[0]},${SAND[1]},${SAND[2]},1)`;
    ctx.fillRect(0, 0, virtW, virtH);

    const s = 0.5 * this.zoom;
    const ox = virtW / 2;
    const oy = virtH / 2;
    const x0 = -ox / s;
    const x1 = (virtW - ox) / s;
    const y0 = -oy / s;
    const y1 = (virtH - oy) / s;

    // Lưới 64 world + đường đậm mỗi 256.
    if (this.gridOn) {
      ctx.setTransform(s, 0, 0, s, ox, oy);
      ctx.lineWidth = 1 / s;
      for (let gx = Math.floor(x0 / 64) * 64; gx <= x1; gx += 64) {
        ctx.strokeStyle = gx % 256 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.10)';
        ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y1); ctx.stroke();
      }
      for (let gy = Math.floor(y0 / 64) * 64; gy <= y1; gy += 64) {
        ctx.strokeStyle = gy % 256 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.10)';
        ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
      }
      // Nhãn thước mỗi 256.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(255,232,176,0.8)';
      ctx.font = '10px monospace';
      for (let gx = Math.floor(x0 / 256) * 256; gx <= x1; gx += 256) {
        const vx = ox + gx * s;
        if (vx >= 2 && vx <= virtW - 20) ctx.fillText(String(gx), vx + 2, 12);
      }
      for (let gy = Math.floor(y0 / 256) * 256; gy <= y1; gy += 256) {
        const vy = oy + gy * s;
        if (vy >= 12 && vy <= virtH - 2) ctx.fillText(String(gy), 4, vy - 2);
      }
    }

    // Vật đã đặt, xếp theo y.
    const api: TestDrawApi = { assets: this.assets, terrain: this.terrain, night: this.isNight };
    ctx.setTransform(s, 0, 0, s, ox, oy);
    const sorted = [...this.placed].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      p.item.draw(api, ctx, p.x, p.y, p.frame, this.time, p);
    }
    // Ghost preview ở vị trí chuột.
    if (this.selectedCatalog && this.mouseVirt && !this.selectedPlaced) {
      const wx = (this.mouseVirt.x - ox) / s;
      const wy = (this.mouseVirt.y - oy) / s;
      ctx.save();
      ctx.globalAlpha = 0.55;
      const ghost = this.ghostFor(this.selectedCatalog, wx, wy);
      ghost.item.draw(api, ctx, ghost.x, ghost.y, this.frame, this.time, ghost);
      ctx.restore();
    }
    // Dấu gốc tọa độ.
    ctx.strokeStyle = 'rgba(255,232,176,0.9)';
    ctx.lineWidth = 2 / s;
    ctx.beginPath();
    ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(0, -8); ctx.lineTo(0, 8);
    ctx.stroke();
    // Khung + nhãn vật đang chọn.
    if (this.selectedPlaced) {
      const p = this.selectedPlaced;
      ctx.strokeStyle = 'rgba(255,232,176,0.95)';
      ctx.lineWidth = 2 / s;
      ctx.setLineDash([6 / s, 4 / s]);
      ctx.strokeRect(p.x - p.item.w / 2, p.y - p.item.h, p.item.w, p.item.h);
      ctx.setLineDash([]);
      ctx.fillStyle = INK;
      ctx.font = `${11 / s}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(`${p.item.name} — ${p.item.size}`, p.x, p.y - p.item.h - 6 / s);
      ctx.textAlign = 'left';
    }
    // Đêm: fallback 2D phủ tối (có GL thì compositor lo nightAmount).
    if (this.isNight && !useGl) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(8,12,32,0.55)';
      ctx.fillRect(0, 0, virtW, virtH);
    }
    // Đêm: vẽ lại glow quái tinh anh SAU lớp tối (bước 9 fix-leftovers:
    // Zombie.renderNightGlow vẽ lại overlay affix alpha 0.55 sau lớp tối;
    // màn test trước đây không gọi nên 4 affix mờ và giống nhau).
    // Có GL thì compositor lo nightAmount, nhưng glow vẽ trên canvas vẫn
    // đi qua compositor như game thật nên gọi chung cả 2 đường.
    if (this.isNight) {
      ctx.setTransform(s, 0, 0, s, ox, oy);
      for (const p of this.placed) {
        const z = p.zombie;
        if (!z || z.affix === 'NONE') continue;
        z.renderNightGlow(ctx, this.assets);
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  private ghostFor(item: TestItem, x: number, y: number): Placed {
    if (item.group === 'zom' && item.zom) {
      const key = `${item.id}|${this.affix}`;
      let z = this.ghostZombies.get(key);
      if (!z) {
        z = new Zombie(-1, x, y, item.zom.type, 1, this.affix, item.zom.variant);
        this.ghostZombies.set(key, z);
      }
      return { item, x, y, frame: this.frame, affix: this.affix, zombie: z };
    }
    return { item, x, y, frame: this.frame, affix: this.affix };
  }
}
