// P2 check — NPC/POI unlock: che do dat cho vao grid san lang.
// Kiem: plaza_grid thuan (o / snap / chan / bonus) + world that (47 o, >=14 o dat duoc).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_npc_poi_place.ts
import { DeltaWorld } from '../src/delta_world.ts';
import { CHAPTERS } from '../src/delta_chapters.ts';
import { generateChapter } from '../src/delta_gen.ts';
import {
  cellProblem,
  enumeratePlazaCells,
  nearestCell,
  nearestCellAny,
  placeBonusFor,
  type BonusAnchors,
  type PlazaCell,
} from '../src/plaza_grid.ts';

let fails = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) console.log('  ok  ' + name + (detail ? ' — ' + detail : ''));
  else {
    fails++;
    console.log('  FAIL ' + name + (detail ? ' — ' + detail : ''));
  }
}

// --- 1. O gia (san 920x620, o 96) nhu P0 do duoc -------------------------
const fakeCells = enumeratePlazaCells((i) => {
  const cols = 9; // floor(920/96)
  const rows = 6; // floor(620/96)
  if (i >= cols * rows) return null;
  const col = i % cols;
  const row = Math.floor(i / cols);
  return { x: 100 + col * 96 + 48, y: 200 + row * 96 + 48 };
});
check('1a fake plaza 54 o tho', fakeCells.length === 54, 'got ' + fakeCells.length);
check('1b cell 0 tam o dau', fakeCells[0].x === 148 && fakeCells[0].y === 248);
check('1c cell 53 tam o cuoi', fakeCells[53].x === 148 + 8 * 96 && fakeCells[53].y === 248 + 5 * 96);

// --- 2. Snap: nearestCell (gioi han) + nearestCellAny (khong gioi han) -----
check('2a nearestCell gan tam o 5', nearestCell(fakeCells, 148 + 4 * 96 + 10, 248, 72) === 4);
check('2b nearestCell xa qua -> -1', nearestCell(fakeCells, 5000, 5000, 72) === -1);
check('2c nearestCellAny xa van snap', nearestCellAny(fakeCells, 5000, 5000) === 53);
check('2d nearestCellAny dung tam', nearestCellAny(fakeCells, 148, 248) === 0);

// --- 3. Chan o -------------------------------------------------------------
const blockers = {
  occupied: new Set([10]),
  anchors: [{ x: 500, y: 300 }],
  anchorR: 60,
  onPath: (x: number, y: number) => Math.abs(y - 248) < 20, // hang o dau la "duong"
};
const c10 = fakeCells[10];
const cNear = fakeCells.find((c) => Math.hypot(c.x - 500, c.y - 300) < 60)!;
const cPath = fakeCells[0]; // y=248 -> tren duong gia
const cFree = fakeCells[40];
check('3a o da co nguoi', cellProblem(c10, blockers) === 'Ô này đã có người');
check('3b o gan neo san', cellProblem(cNear, blockers) === 'Gần đồ trong sân quá');
check('3c o tren duong', cellProblem(cPath, blockers) === 'Ô này nằm trên đường đi');
check('3d o trong', cellProblem(cFree, blockers) === null);

// --- 4. Bonus vi tri (moi vai tro / POI) -----------------------------------
const anchors: BonusAnchors = {
  towers: [{ x: 200, y: 300 }],
  gardens: [{ x: 800, y: 400 }],
  paddies: [{ x: 700, y: 500, w: 120, h: 80 }],
  sheds: [{ x: 300, y: 600 }],
  piers: [{ x: 900, y: 700 }],
  fire: { x: 500, y: 300 },
  gates: [{ x: 148, y: 248 }],
};
function bonusText(kind: 'folk' | 'poi', role: string, x: number, y: number) {
  return placeBonusFor(kind, role as never, x, y, anchors);
}
const bGuard = bonusText('folk', 'CANH_GAC', 220, 310);
check('4a CANH_GAC gan thap +10% toc ban', bGuard.text === 'Gần tháp/cổng: bắn nhanh +10%' && bGuard.radius === 150, bGuard.text);
const bGuardFar = bonusText('folk', 'CANH_GAC', 800, 700);
// Vong bonus van hien (radius 150) de thay vung co bonus, chi text la null.
check('4b CANH_GAC xa thap khong bonus', bGuardFar.text === null && bGuardFar.radius === 150);
const bFarm = bonusText('folk', 'NONG_DAN', 760, 540);
check('4c NONG_DAN gan ruong +1 rau', bFarm.text === 'Gần ruộng/vườn: +1 rau/ngày', bFarm.text);
const bTho = bonusText('folk', 'THO', 320, 610);
check('4d THO gan kho +1 HP/s', bTho.text === 'Gần kho/nhà: sửa nhanh +1 HP/s', bTho.text);
const bVendor = bonusText('folk', 'BUON_BAN', 900, 690);
check('4e BUON_BAN gan ben +$5', bVendor.text === 'Gần bến/chợ: +$5/ngày', bVendor.text);
const bStall = bonusText('poi', 'STALL', 900, 690);
check('4f STALL gan ben +$5', bStall.text === 'Gần bến/chợ: +$5/ngày', bStall.text);
const bHealer = bonusText('poi', 'HEALER', 510, 310);
check('4g HEALER gan bep +10 mau toi da (P4: bang bo sang da hoi day)', bHealer.text === 'Gần bếp: băng bó +10 máu tối đa', bHealer.text);
const bLamp = bonusText('poi', 'LAMPWRIGHT', 510, 310);
check('4h LAMPWRIGHT gan bep +10%', bLamp.text === 'Gần bếp: đèn sáng +10%', bLamp.text);
const bFolk = bonusText('folk', 'DAN_THUONG', 510, 310);
check('4i DAN_THUONG gan bep +1 viec tot', bFolk.text === 'Quây bếp (cần ≥2 dân thường gần bếp): +1 việc tốt/ngày', bFolk.text);

// --- 5. World that: 47 o, du o dat duoc (khong tren duong) -----------------
const W = 4800;
const H = 3600;
let totalPlaceable = 0;
for (let seed = 1; seed <= 5; seed++) {
  const L = generateChapter(CHAPTERS.BEN_DAU_NGUON, W, H, seed * 7919);
  const w = new DeltaWorld(W, H, L);
  const cells: PlazaCell[] = enumeratePlazaCells((i) => w.plazaCell(i));
  const placeable = cells.filter((c) => !w.onPath(c.x, c.y, 20));
  totalPlaceable = placeable.length;
  check(`5 seed ${seed}: ${cells.length} o, ${placeable.length} o khong tren duong`, cells.length === 47 && placeable.length >= 14, `cells=${cells.length} placeable=${placeable.length}`);
}

if (fails) {
  console.log(`check_npc_poi_place FAIL (${fails} loi)`);
  process.exit(1);
}
console.log('check_npc_poi_place OK');
