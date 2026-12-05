// Self-check: cum 8 — diem nho phan B (audit 10.9).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_audit_small_b.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const game = fs.readFileSync(root + 'src/game.ts', 'utf8');

// Audit 10.9: 1 ham addHon duy nhat cong Hon (ha quai + qua dem an toan + H6: len cap 5
// + F#5 Audit 5: thuong thay the khi het bua o Vua Hoi Ma — nguon 'king'
// + Huong C phase 3: thuong POI BOAT +20 Hon — nguon 'poi', van qua addHon duy nhat
// + Y tuong 6: cho Muc dao duoc 2 Hon — nguon 'dig', van qua addHon duy nhat
// + Y tuong 11: cuu nguoi mat tich +20 Hon — nguon 'rescue', van qua addHon duy nhat).
assert.ok(
  game.includes("private addHon(n: number, _source: 'kill' | 'dawn' | 'level' | 'king' | 'poi' | 'dig' | 'rescue'): void"),
  '10.9: game.ts thieu ham addHon(n, source)',
);
assert.ok(game.includes('this.addHon(honGot, \'kill\')'), '10.9: ha quai phai goi addHon(honGot, kill)');
assert.ok(
  game.includes('this.addHon(NIGHT_SURVIVAL_HON, \'dawn\')'),
  '10.9: qua dem phai goi addHon(NIGHT_SURVIVAL_HON, dawn)',
);
const honAdds = game.match(/\.meta\.hon \+=/g) ?? [];
assert.equal(honAdds.length, 1, '10.9: chi duoc 1 cho cong meta.hon (ben trong addHon), con ' + honAdds.length);
assert.ok(
  game.includes('this.meta.data.meta.hon += n;') && game.includes('this.honEarnedRun += n;'),
  '10.9: addHon phai cong ca meta.hon va honEarnedRun',
);

// Audit 10.7: stats thap gom vao TOWER_STATS; KHONG dung 3 cho fireRate *= 2.
import {
  TOWER_STATS,
  turretStatsForPower,
  unmannedTowerStats,
  applyTowerStats,
} from '../src/tower_stats.ts';
import { GUARD_TOWER_BASE, TURRET_UNMANNED_BASE } from '../src/folk_roles.ts';
assert.deepEqual(
  TOWER_STATS.unmanned,
  { range: 430, fireRate: 7.0, damage: 24 },
  '10.7: thap trong phai 430 tam / 7.0 toc / 24 dmg',
);
assert.deepEqual(TOWER_STATS.guardBase, TOWER_STATS.unmanned, '10.7: nen thap gac = thap trong');
assert.equal(TOWER_STATS.lifeSeconds, 45, '10.7: thap tam song 45 giay');
{
  // 7.0*0.55 ra 3.8500000000000005 (float) — so gan dung, dung gia tri cu
  // addTurret van tinh y vay (7.0 * powerMult), khong doi luat.
  const s055 = turretStatsForPower(0.55);
  assert.equal(s055.range, 430, '10.7: addTurret(0.55) tam phai 430');
  assert.ok(Math.abs(s055.fireRate - 3.85) < 1e-9, '10.7: addTurret(0.55) toc phai ~3.85');
  assert.equal(s055.damage, 13, '10.7: addTurret(0.55) dmg phai 13 (24*0.55=13.2 lam tron)');
  assert.equal(s055.lifeSeconds, 25, '10.7: addTurret(0.55) tuoi tho phai 25 (45*0.55=24.75 lam tron)');
}
assert.deepEqual(
  turretStatsForPower(1),
  { range: 430, fireRate: 7, damage: 24, lifeSeconds: 45 },
  '10.7: addTurret(1) phai ra so goc',
);
assert.deepEqual(
  unmannedTowerStats(2),
  { range: 430, fireRate: 14, damage: 48 },
  '10.7: go dan gac voi mult 2 phai nhan toc/dmg, tam giu 430',
);
{
  const t: any = { range: 0, fireRate: 0, damage: 0 };
  applyTowerStats(t, { range: 450, fireRate: 7, damage: 27.6 });
  assert.deepEqual(t, { range: 450, fireRate: 7, damage: 28 }, '10.7: applyTowerStats phai gan bo 3 + lam tron dmg');
}
assert.equal(GUARD_TOWER_BASE, TOWER_STATS.guardBase, '10.7: GUARD_TOWER_BASE phai tro ve TOWER_STATS');
assert.equal(TURRET_UNMANNED_BASE, TOWER_STATS.unmanned, '10.7: TURRET_UNMANNED_BASE phai tro ve TOWER_STATS');
const terrainSrc = fs.readFileSync(root + 'src/terrain.ts', 'utf8');
assert.ok(!terrainSrc.includes('range: 430'), '10.7: terrain.ts khong duoc con literal range: 430');
assert.ok(!terrainSrc.includes('Math.round(45 * powerMult)'), '10.7: terrain.ts khong duoc con literal 45 * powerMult');
assert.ok(game.includes("return TOWER_STATS.unmanned.range;"), '10.7: buildRange THAP phai doc TOWER_STATS');
assert.ok(!game.includes('t.range = gs.range'), '10.7: game.ts khong duoc con gan bo 3 thu cong (gs)');
assert.ok(!game.includes('t.range = stats.range'), '10.7: game.ts khong duoc con gan bo 3 thu cong (stats)');
assert.ok(!game.includes('TURRET_UNMANNED_BASE'), '10.7: game.ts khong duoc dung TURRET_UNMANNED_BASE nua');
assert.equal(
  (game.match(/fireRate \*= 2/g) ?? []).length,
  3,
  '10.7: 3 cho fireRate *= 2 (TUAN/CANH_CHUNG/ringAlarm) phai giu nguyen, khong dung toi',
);

// Audit 10.8: 1 helper mo/dong dialog chung trong UIController.
{
  const uiSrc = fs.readFileSync(root + 'src/ui.ts', 'utf8');
  assert.ok(uiSrc.includes('private openDialog(d: HTMLDialogElement): void'), '10.8: thieu helper openDialog');
  assert.ok(uiSrc.includes('private closeDialog(d: HTMLDialogElement, returnValue: string): void'), '10.8: thieu helper closeDialog');
  assert.ok(uiSrc.includes('if (!d.open) d.showModal();'), '10.8: openDialog phai kiem tra .open truoc showModal');
  assert.ok(uiSrc.includes('if (d.open) d.close(returnValue);'), '10.8: closeDialog phai kiem tra .open truoc close');
  assert.equal(
    (uiSrc.match(/if \(!this\.\w+Dialog\.open\) this\.\w+Dialog\.showModal\(\);/g) ?? []).length,
    0,
    '10.8: khong duoc con cho mo dialog viet tay kieu if (!d.open) showModal()',
  );
  // Chi con 1 cho .close('...') truc tiep: handler chung dong dialog khi bam
  // ra ngoai (dlg.close('dismiss')) — da gom san, khong lap lai theo dialog.
  const directCloses = uiSrc.match(/\.close\('/g) ?? [];
  assert.equal(directCloses.length, 1, '10.8: chi duoc con 1 cho .close truc tiep (dismiss chung), con ' + directCloses.length);
  assert.ok(uiSrc.includes("dlg.close('dismiss')"), '10.8: cho .close truc tiep con lai phai la handler dismiss chung');
  assert.ok(uiSrc.includes('this.openDialog(this.startDialog);'), '10.8: mo start phai qua helper');
  assert.ok(uiSrc.includes('this.closeDialog(this.gameOverDialog, \'replay\');'), '10.8: dong game-over replay phai qua helper');
}

// Audit 10.10: bang STRINGS — it nhat 15 chuoi UI tieng Viet tu game.ts.
import { STRINGS } from '../src/strings.ts';
assert.ok(Object.keys(STRINGS).length >= 15, '10.10: STRINGS phai co it nhat 15 chuoi, co ' + Object.keys(STRINGS).length);
assert.equal(STRINGS.REST_BUTTON, 'NGHỈ TỚI CHIỀU [Enter]', '10.10: nut nghi sai text');
assert.equal(STRINGS.CHAPTER_CARD_TITLE, 'MÙA NƯỚC ĐEN', '10.10: tieu de the chuong sai text');
assert.equal(STRINGS.PROMPT_FISH_TRAP_WAITING, 'CÁI ĐÓ ĐANG ĐẶT (sáng ra thu cá)', '10.10: prompt do cho sai text');
for (const lit of [
  'Bờ sông tạm yên — ráng giữ làng tới sáng',
  'Nước đang ròng, bãi bùn lộ ra — đi tìm đồ thôi',
  'NGHỈ TỚI CHIỀU [Enter]',
  'ĐẶT ĐÓ BẮT CÁ (1 tre, sáng thu cá)',
  'CÁI ĐÓ ĐANG ĐẶT (sáng ra thu cá)',
  'SOI ẾCH (đói thì nướng ăn +15 bụng, không thì bán $6)',
  'BẮT CUA ĐỒNG (bán $5/con, coi chừng kẹp càng)',
  'VỚT MỰC ỐNG (bán $15/con)',
  'MÙA NƯỚC ĐEN · HẾT',
  'NƯỚC CÓ NGUỒN',
  'ĐÊM ĐÃ QUA',
  'NGƯỜI CHÌM ĐÃ HẠ',
  'ĐI LẠI TỪ BẾN ĐẦU NGUỒN',
]) {
  assert.ok(!game.includes("'" + lit + "'"), '10.10: game.ts khong duoc con hard-code chuoi ' + lit);
}
assert.ok(game.includes('STRINGS.CHAPTER_CARD_TITLE'), '10.10: the chuong phai dung STRINGS');

// Audit 6.13: DepthQueue co cache thu tu da sort (khoa o muc source —
// depth_renderer import types.ts co enum nen khong chay truc tiep qua
// ts-resolve; hanh vi + so do nam o check_graphics_perf.ts chay bang esbuild).
{
  const depthSrc = fs.readFileSync(root + 'src/depth_renderer.ts', 'utf8');
  assert.ok(depthSrc.includes('private cachedOrder: DepthRenderItem[]'), '6.13: thieu mang cachedOrder');
  assert.ok(depthSrc.includes('private hasCache = false'), '6.13: thieu co hasCache');
  assert.ok(depthSrc.includes('sortsRun = 0'), '6.13: thieu dem sortsRun');
  assert.ok(depthSrc.includes('sortsSkipped = 0'), '6.13: thieu dem sortsSkipped');
  assert.ok(depthSrc.includes('for (let i = 0; i < n; i++) visitor(this.cachedOrder[i]);'), '6.13: cache-hit phai duyet cachedOrder');
  assert.ok(depthSrc.includes('it.sortY !== this.prevSortY[i]'), '6.13: phai so sortY voi khung truoc');
  assert.ok(depthSrc.includes('it.ref !== this.prevRef[i]'), '6.13: phai so ref voi khung truoc');
}

// Audit 6.12: BO QUA gom draw call bay zombie (co do bang check_graphics_perf:
// than chi 1 drawImage/con qua sheet dung chung; Canvas2D khong co
// drawMany/instancing, gop offscreen ton them 1 blit nen cham hon).
// Khoa o day: zombie phai ve than qua sheet atlas dung chung.
assert.ok(
  fs.readFileSync(root + 'src/zombie.ts', 'utf8').includes('getPixelZombieSheet(this.type, this.bossVariant)'),
  '6.12: zombie phai ve than qua sheet atlas dung chung (1 drawImage/con)',
);

console.log('check_audit_small_b: OK (10.9, 10.7, 10.8, 10.10, 6.13, 6.12-khoa)');
