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

/**
 * Audit 5 B#11 — ramp lua + ramp cryo cho cac prop PNG (gom mau ve ramp chuan).
 * Toan mau da co trong src/ (khong mau moi): lua dung mau den long / go chay,
 * cryo dung mau hieu ung cyan co san trong game (#2de2e6 tia beam, #1b7394...).
 */
export const FIRE_RAMP = [
  '#1a1008', // than cui chay den
  '#7a2a20', // do sam toi
  '#b8321e', // do lua (RED prop)
  '#d94a38', // do cam lua
  '#ff7a33', // cam lua
  '#ffb84d', // vang den long (DELTA_PALETTE.lantern)
  '#ffd27a', // vang nhat (DELTA_PALETTE.lanternSoft)
  '#fff6c0', // loi lua trang am (thay #ffffff)
] as const;

/** Ramp cryo: thung lanh / vat lanh / cot dien — xanh bang lanh sang dan. */
export const CRYO_RAMP = [
  '#163242', // xanh den sau (WATER_RAMP abyss)
  '#2a6a72', // xanh teal (ao SWIMMER)
  '#1b7394', // xanh thep lanh
  '#2de2e6', // cyan sang (tia beam trong game)
  '#bdeef7', // cyan nhat (loi wisp)
  '#e8fbff', // trang xanh lanh (mat wisp)
] as const;

/**
 * Audit 5 B#3 — bang shade co ten, thay ham sh() nhan mau tu do luc chay.
 * Moi muc: mau goc (key) -> { dark: ban toi (~x0.7), light: ban sang (~x1.25) }.
 * Gia tri dark/light la mau literal DA CO trong src/ (snap tu ket qua sh()
 * that ve mau gan nhat, ΔRGB toi da <= 13, hau het <= 8 — xem
 * ~/workspace/audit5fix-scripts/analyze_sh.mjs), TRU 1 mau moi duy nhat:
 * '#39cdbc' (ban sang cua ao teal nguoi choi #2fa89a, mau gan nhat da co
 * lech toi Δ22). Ham shade() (src/sprite_kit.ts) chi tra ve mau trong bang
 * nay hoac mau goc — khong bao gio sinh mau moi luc chay.
 * Quy tac: them vat lieu moi thi them 1 muc o day, khong goi sh() truc tiep.
 */
export const SHADE_TABLE: Record<string, { dark: string; light: string }> = {
  // Vat lieu prop lang (village_props.ts)
  '#6a4a28': { dark: '#4a3218', light: '#8a6236' }, // WOOD
  '#6a4a2a': { dark: '#4a3218', light: '#8a6236' }, // WOOD sau gom near-dup G2 (giong #6a4a28)
  '#5a3f28': { dark: '#3a2410', light: '#8a6a3a' }, // POI WOOD (G2: sh() -> shade())
  '#4a3424': { dark: '#3a2410', light: '#6a4a2a' }, // POI (G2: sh() -> shade())
  '#3e7a32': { dark: '#21422a', light: '#93b95a' }, // la sen dam (LEAF_RAMP)
  '#4e8a3a': { dark: '#2f5c36', light: '#b5d67a' }, // la sen sang (LEAF_RAMP)
  '#a8944a': { dark: '#7a6a3a', light: '#c8b890' }, // BAMBOO
  '#b8964a': { dark: '#90723e', light: '#e8c060' }, // THATCH
  '#b8321e': { dark: '#8a2a1e', light: '#e83a2a' }, // RED
  '#8a8478': { dark: '#5c5a52', light: '#9a8a7a' }, // STONE
  '#3a7ac8': { dark: '#2a5a9a', light: '#3a7ac8' }, // ghe nhua xanh / vong ham moc
  '#c83a3a': { dark: '#992b2b', light: '#c83a3a' }, // ghe nhua do
  '#e8c040': { dark: '#a88a2a', light: '#e8c040' }, // ghe nhua vang / vong ham moc
  '#c83a2a': { dark: '#a8321e', light: '#c83a2a' }, // vong ham moc do
  '#e8e0d0': { dark: '#b8b2a4', light: '#e8e0d0' }, // vong ham moc kem
  // Ao dan lang theo vai (delta_render.ts) — light la shirtLit co san
  '#7a4a8a': { dark: '#4c3a5e', light: '#9a6aaa' }, // HEALER
  '#8a5a2a': { dark: '#5e4420', light: '#aa7a3a' }, // LAMPWRIGHT
  '#a84a3a': { dark: '#7a3a28', light: '#c86a52' }, // COOK
  '#3a7a6a': { dark: '#2e4a48', light: '#5a9a86' }, // WASH
  '#c86a1a': { dark: '#8a4a1a', light: '#e08a2a' }, // VENDOR
  '#3a5a8a': { dark: '#2e4166', light: '#5a7aaa' }, // FISHER
  '#2a2420': { dark: '#1e1a16', light: '#3a3630' }, // quan dan lang
  '#d8a878': { dark: '#9a7a52', light: '#e8b890' }, // da dan lang
  // Da operator (sprite_gen.ts)
  '#c98e5c': { dark: '#9a7444', light: '#d8a868' },
  '#d29a68': { dark: '#a37a4c', light: '#e0b070' },
  '#e0ad80': { dark: '#a9845c', light: '#f0c890' },
  '#c99468': { dark: '#9a7550', light: '#d8a878' },
  // Ao operator
  '#2fa89a': { dark: '#2a6a72', light: '#39cdbc' }, // VANGUARD (light la mau moi duy nhat)
  '#86643e': { dark: '#5a4a2a', light: '#a37a4c' }, // TECHNICIAN
  '#8e322b': { dark: '#6a2a1e', light: '#a8402e' }, // PYRO
  '#2e2c36': { dark: '#22202a', light: '#3a3644' }, // PHANTOM
  // Quan operator
  '#26221e': { dark: '#1e1a16', light: '#3a3630' },
  '#2a2620': { dark: '#1e1a16', light: '#3a3630' },
  '#18171c': { dark: '#141218', light: '#2e2c36' },
  // Khan/mu operator
  '#e2cf96': { dark: '#a89868', light: '#fff6c0' }, // NON_LA
  '#3a6a5a': { dark: '#2e4a48', light: '#4a7a72' }, // BANDANA
  '#c9443a': { dark: '#8e322b', light: '#f05a4a' }, // TURBAN
  '#363440': { dark: '#2a2632', light: '#45454e' }, // HOOD
  // Ao rao Nguoi Chim (sprite_gen.ts) — dark ~x0.68, light ~x1.2
  '#55553f': { dark: '#3a3a2a', light: '#6a6050' }, // WALKER
  '#6a3c30': { dark: '#4a3020', light: '#7a5230' }, // RUNNER
  '#2a6a72': { dark: '#1e4250', light: '#3a7a8a' }, // SWIMMER
  '#7a8a6a': { dark: '#5a5a4a', light: '#8a9a72' }, // GRABBER
  '#1e3a5a': { dark: '#1a2438', light: '#2a4a6e' }, // DIVER
  '#3a4a2a': { dark: '#26301a', light: '#4a5a32' }, // CLIMBER
  '#5a3a28': { dark: '#3a2a1a', light: '#6b4a2c' }, // CHARGER
  '#3e4a52': { dark: '#2a2e34', light: '#4a5a68' }, // TANK
  '#4e3c2a': { dark: '#33281e', light: '#5a4630' }, // EXPLODER
  // Ao rao mat sau (sh(clothD, 0.8) — clothD la ket qua dark o tren)
  '#3a3a2a': { dark: '#2a2a1e', light: '#3a3a2a' },
  '#4a3020': { dark: '#3a2818', light: '#4a3020' },
  '#1e4250': { dark: '#163242', light: '#1e4250' },
  '#5a5a4a': { dark: '#4a463e', light: '#5a5a4a' },
  '#1a2438': { dark: '#141c2e', light: '#1a2438' },
  '#26301a': { dark: '#1e2418', light: '#26301a' },
  '#3a2a1a': { dark: '#2e2012', light: '#3a2a1a' },
  '#2a2e34': { dark: '#24242a', light: '#2a2e34' },
  '#33281e': { dark: '#2a2018', light: '#33281e' },
  // Thit Nguoi Chim + mat phat sang + than bo
  '#64796a': { dark: '#4e6658', light: '#64796a' }, // FD flesh-dark
  '#4a5c50': { dark: '#3e5248', light: '#4a5c50' }, // FDD flesh-deep
  '#f2ffb0': { dark: '#8a9a6a', light: '#f2ffb0' }, // EYE
  '#4a3826': { dark: '#34281a', light: '#4a3826' }, // BURROWER body
  '#8ea592': { dark: '#64796a', light: '#8ea592' }, // SPITTER body (F)
  '#2f4038': { dark: '#22302a', light: '#2f4038' }, // STALKER body
} as const;
