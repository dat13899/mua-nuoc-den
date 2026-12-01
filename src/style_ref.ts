/**
 * Style reference P0 SpriteCook — bang mau chuan duy nhat cho ca game.
 *
 * Nguon: DELTA_PALETTE (src/palette.ts) + mau that trong rebuildWater
 * (src/delta_world.ts) + MANGROVE_LEAVES (src/delta_render.ts) + keyframe
 * ngay/dem (src/day_cycle.ts) + ket qua scripts/audit_palette.ts
 * (2026-12-01: 2.374 mau rieng trong src/, 1.232 orphan, 231 nhom gan trung).
 *
 * QUY TAC (xem day du trong docs/STYLE_REF.md):
 * - 1 huong sang: tren-trai, thong nhat moi asset (DELTA_FINISH).
 * - Moi ramp 5-10 mau, hue-shifted (highlight -> vang am, bong -> xanh/tim),
 *   khong den/trang thuan, vien = mau toi nhat cua chinh sprite.
 * - Mau danh dau "de xuat" chua dung trong code — chi duoc dua vao game o phase
 *   tuong ung (P1 nuoc, P6 anh sang, P8 cay), khong tu y dung truoc.
 * - P0 KHONG sua art: file nay chi dat ten + dong goi ramp da co (tru 3 mau
 *   de xuat ghi ro ben duoi), khong doi 1 pixel nao trong game.
 */

/** Huong sang chuan: tren-trai (rim tren sang nhat, rim trai sang vua). */
export const STYLE_LIGHT = { dir: 'top-left', rimTop: 1.2, rimLeft: 1.08, shade: 0.84 } as const;

/**
 * Ramp ho den 6 mau (P1, song song WATER_RAMP[0..5]): ho den dung bang tim
 * rieng, khong dung ramp nuoc thuong. Alpha rieng theo tung tone (xem
 * rebuildWater, src/delta_world.ts).
 */
export const WATER_RAMP_BLACK = [
  '#bea8cc', // 0 foam — bot mep tim nhat
  '#78608c', // 1 lap — mep nuoc vot tim
  '#483256', // 2 shallow — nuoc nong tren day tim
  '#281834', // 3 mid — nuoc vua tim dam
  '#120a1a', // 4 deep — nuoc sau tim den
  '#08040c', // 5 abyss — giua ho tim den nhat
] as const;

/**
 * Vet bong troi tren bun uot — QUYET DINH P1 (da chot): GIU, khong gop vao
 * WATER_RAMP. Ly do: day la mau BUN (mud shine, alpha 60, chi tren dai am
 * vua lo khi nuoc rut), khong phai tone nuoc; gop vao ramp nuoc se thanh 11
 * mau, pha vo dinh nghia "10 mau ramp nuoc" cua bai ao. Check khoa
 * (scripts/check_sprite_cook_water.ts) cho phep rieng mau nay trong
 * rebuildWater, ngoai ra khong literal nuoc nao khac.
 */
export const WET_SHINE_HEX = '#786e5a' as const;

/**
 * Ramp nuoc 10 mau (P1). 0-8 la 9 tone that (FOAM/LAP/SHALLOW/MID/DEEP/ABYSS/
 * WET/DAMP trong rebuildWater + riverShallow cua DELTA_PALETTE); 9 la dải
 * sang troi (P1 da dua vao game: pixel SKY dither gan bo doi dien nang,
 * ban dem thanh vet trang). WET_SHINE #786e5a (vet bong troi tren bun uot)
 * GIU NGOAI ramp — xem WET_SHINE_HEX o tren (quyet dinh P1, khong gop).
 */
export const WATER_RAMP = [
  '#e2ecd6', // 0 foam — bot mep (FOAM)
  '#96b296', // 1 lap — mep nuoc vot (LAP)
  '#66886c', // 2 shallow — nuoc nong, thay day (SHALLOW)
  '#366868', // 3 mid — nuoc vua (MID)
  '#224a56', // 4 deep — nuoc sau (DEEP)
  '#163242', // 5 abyss — giua song (ABYSS)
  '#8fbcae', // 6 riverShallow — nuoc nong luc rong (DELTA_PALETTE)
  '#241a12', // 7 wet — bun uot vua lo (WET)
  '#34281a', // 8 damp — bun am kho dan (DAMP)
  '#eef4e0', // 9 skyLight — DE XUAT (P1): dai sang troi tren mat song, am hon foam
] as const;

/** Ramp dat/bun 8 mau — toan mau dang dung nhieu (audit top 20). */
export const MUD_RAMP = [
  '#c8b890', // dat kho sang (x260)
  '#9a7550', // bun bai boi (DELTA_PALETTE.mud)
  '#8a6a3a', // dat nau vang (x116)
  '#8a6a34', // bien the gan trung cua #8a6a3a (x86) — gom ve 1 mau o phase sau
  '#6a4a2a', // dat toi (x50)
  '#5a3a1e', // bun sam (x50)
  '#3a2410', // dat uot dam (x65)
  '#1a1008', // toi nhat, vien/bong dat (x78)
] as const;

/**
 * Ramp la 7 mau: 5 tong duoc da co (MANGROVE_LEAVES) + 2 de xuat cho P8
 * (tan sway + mu uot): 1 tone toi sau + 1 highlight am.
 */
export const LEAF_RAMP = [
  '#0e2013', // 0 deep — DE XUAT (P8): toi sau nhat, trong tan
  '#162b1b', // 1 (MANGROVE_LEAVES[0])
  '#21422a', // 2 (MANGROVE_LEAVES[1])
  '#2f5c36', // 3 (MANGROVE_LEAVES[2])
  '#457a40', // 4 (MANGROVE_LEAVES[3])
  '#93b95a', // 5 (MANGROVE_LEAVES[4])
  '#b5d67a', // 6 highlight — DE XUAT (P8): dinh cum la huong sang, am vang
] as const;

/** Ramp mai/ngoi 6 mau — mai la + mai ton + ngoi do trong game hien tai. */
export const ROOF_RAMP = [
  '#e8dcc0', // la kho sang (x40)
  '#c8b890', // rom ra (x260)
  '#8a6a3a', // la uot/toi (x116)
  '#8a3a26', // ngoi do (DELTA_PALETTE.brick)
  '#7a2a20', // ngoi do toi (x29)
  '#3a2410', // vien mai/bong duoi mai (x65)
] as const;

/** Ramp da/nguoi 8 mau — dan lang + nguoi choi + khan ran. */
export const SKIN_RAMP = [
  '#ece4d2', // khan sang (DELTA_PALETTE.khanLight)
  '#e8b890', // da sang (x48)
  '#d8a878', // da (x31)
  '#c98e5c', // da nguoi (DELTA_PALETTE.skin)
  '#c8a060', // da sam (x17)
  '#a8884a', // da toi (x27)
  '#2fa89a', // ao nguoi choi xanh ngoc
  '#1c1612', // toc den (DELTA_PALETTE.hair)
] as const;

/**
 * Mau bong hue-shifted theo gio (P6): amb cua keyframe day_cycle.ts,
 * doi ra hex. Dem khong dung den thuan — bong dem lanh xanh/tim.
 * t: 0.0 binh minh, 0.08 sang, 0.25 trua, 0.42 chieu, 0.5 chap toi,
 * 0.58 toi, 0.75 nua dem, 0.92 khuya.
 */
export const SHADOW_AMB = [
  { t: 0.0, amb: '#341a2c', grade: '#ffcdb2' },
  { t: 0.08, amb: '#281a28', grade: '#ffecd6' },
  { t: 0.25, amb: '#141828', grade: '#fffffa' },
  { t: 0.42, amb: '#2e1a22', grade: '#ffdebc' },
  { t: 0.5, amb: '#321c2c', grade: '#ffd0aa' },
  { t: 0.58, amb: '#161034', grade: '#aa96d7' },
  { t: 0.75, amb: '#060c24', grade: '#8ca0dc' },
  { t: 0.92, amb: '#0c0e2a', grade: '#8c8cc4' },
] as const;

/**
 * Thu tu gom ramp (P0 chi liet ke, khong gom):
 * P1 gom truoc: WATER_RAMP (than nuoc chi 9 tone that + 108 mau nhom 'nuoc'
 *   audit — phan lon la UI/hieu ung, chi gom than nuoc + shimmer/glint).
 * P6 gom truoc: SHADOW_AMB + nhom 'trang' (49 mau, #ffffff x189) + nhom
 *   'den' (59 mau, dau la 380 mau trong 1 nhom gan trung, 1.307 luot).
 * Sau P1/P6: MUD_RAMP (cam/vang 844 mau rieng), LEAF_RAMP (la 480 mau),
 *   ROOF_RAMP, SKIN_RAMP — theo phase tuong ung hoac ghi no.
 */
export const RAMP_PRIORITY = ['WATER_RAMP', 'SHADOW_AMB', 'MUD_RAMP', 'LEAF_RAMP', 'ROOF_RAMP', 'SKIN_RAMP'] as const;
