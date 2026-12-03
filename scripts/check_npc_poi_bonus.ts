// NPC/POI P4 — bonus binh minh: placeBonusFor truc tiep (bang Dan hien live)
// + wiring tinh (dawnRebuild/postFolkGuards/updateFolkBuilder/isInLanternLight
// + healer max HP + reset run). Phan so hoc tong hop da co o check_npc_poi_unlock
// muc 5 (5a-5n); check nay them text tung vai tro + wiring, khong lap lai so.
import { readFileSync } from 'node:fs';
import { clampToRect, placeBonusFor, type BonusAnchors } from '../src/plaza_grid';

let fails = 0;
function check(name: string, ok: boolean, extra?: string): void {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
}

const anchors: BonusAnchors = {
  towers: [{ x: 100, y: 100 }],
  gardens: [{ x: 500, y: 500 }],
  paddies: [{ x: 400, y: 400, w: 100, h: 50 }],
  sheds: [{ x: 800, y: 800 }],
  piers: [{ x: 0, y: 0 }],
  fire: { x: 300, y: 300 },
  gates: [{ x: 100, y: 100 }],
};
const b = (kind: 'folk' | 'poi', role: never, x: number, y: number) => placeBonusFor(kind, role, x, y, anchors);

// --- 1. Text tung vai tro / POI (bang Dan hien live) ------------------------
check('B1 gac gan thap: text +10% toc ban, ban kinh 150', b('folk', 'CANH_GAC' as never, 110, 110).text === 'Gần tháp/cổng: bắn nhanh +10%' && b('folk', 'CANH_GAC' as never, 110, 110).radius === 150);
check('B2 gac xa thap: null', b('folk', 'CANH_GAC' as never, 900, 100).text === null);
check('B3 nong dan gan vuon: text +1 rau', b('folk', 'NONG_DAN' as never, 510, 510).text === 'Gần ruộng/vườn: +1 rau/ngày');
check('B4 nong dan gan ruong: text +1 rau', b('folk', 'NONG_DAN' as never, 450, 425).text === 'Gần ruộng/vườn: +1 rau/ngày');
check('B5 tho gan kho: text +1 HP/s', b('folk', 'THO' as never, 810, 810).text === 'Gần kho/nhà: sửa nhanh +1 HP/s');
check('B6 buon ban gan ben: text +$5', b('folk', 'BUON_BAN' as never, 10, 10).text === 'Gần bến/chợ: +$5/ngày');
check('B7 dan thuong gan bep: text ghi ro can >=2 nguoi', (b('folk', 'DAN_THUONG' as never, 310, 310).text ?? '').includes('≥2'));
check('B8 dan thuong xa bep: null', b('folk', 'DAN_THUONG' as never, 900, 900).text === null);
check('B9 Ba Tu gan bep: text +10 mau toi da (khong phai +10 HP — bang bo sang da hoi day)', b('poi', 'HEALER' as never, 310, 310).text === 'Gần bếp: băng bó +10 máu tối đa');
check('B10 Chu Sau gan bep: text den +10%', b('poi', 'LAMPWRIGHT' as never, 310, 310).text === 'Gần bếp: đèn sáng +10%');
check('B11 sap gan ben: text +$5', b('poi', 'STALL' as never, 10, 10).text === 'Gần bến/chợ: +$5/ngày');
check('B12 sap xa ben: null', b('poi', 'STALL' as never, 900, 900).text === null);

// --- 1b. Neo ben clamp ve rect san (P4: dau xa cau cach san 500-700) --------
const rect = { x0: 2178, y0: 1220, x1: 3098, y1: 1840 };
check('B12a clamp: diem trong rect giu nguyen', JSON.stringify(clampToRect(2300, 1500, rect)) === JSON.stringify({ x: 2300, y: 1500 }));
check('B12b clamp: dau xa cau (2342,2476) ve mep nam san (2342,1840)', JSON.stringify(clampToRect(2342, 2476, rect)) === JSON.stringify({ x: 2342, y: 1840 }));
check('B12c clamp: ngu dan goc dong-nam ve goc rect', JSON.stringify(clampToRect(3494, 2616, rect)) === JSON.stringify({ x: 3098, y: 1840 }));
check('B12d clamp: mep nam san cach o nam cung <= 200 (bonus toi duoc)', (() => {
  const p = clampToRect(2342, 2476, rect);
  // O nam cung: hang o cach mep nam ~48 (cell 96); vong 200 bao 2 hang nam.
  return Math.hypot(p.x - 2342, p.y - 1792) <= 200;
})());

// --- 2. Wiring trong game.ts -------------------------------------------------
const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
const has = (s: string) => game.includes(s);
check('B13 dawnRebuild tinh bonus luc binh minh', has('const placementBonus = this.computeDawnPlacementBonuses();'));
check('B14 thu hoach sang cong RAU bonus', has("this.addToStored('RAU', placementBonus.extraRau)"));
check('B15 thu hoach sang cong $ bonus', has('cash += placementBonus.extraCash;'));
check('B16 viec tot qua addDeed (kem +20 XP)', has('if (placementBonus.deedBonus) this.addDeed();'));
check('B17 chu noi bonus vi tri luc binh minh', has("'Bonus vị trí: ' + placementBonus.lines.join(' · ')"));
check('B18 dan gac gan thap ban nhanh +10% (snapshot)', has('if (this.bonusGuardIds.has(f.id)) stats.fireRate *= 1.1;'));
check('B19 tho gan kho sua nhanh +1 HP/s (snapshot)', has('(this.bonusRepairIds.has(f.id) ? 1 : 0)'));
check('B20 den Chu Sau +10% tam khi co bonus (210 -> 231)', has('(this.lampBonusActive ? 231 : 210)'));
check('B21 Ba Tu +10 max HP: tru bonus hom qua truoc', has('this.player.maxHealth -= this.healerBonusHp;'));
check('B22 Ba Tu +10 max HP: cong lai neu van gan bep', has('if (res.healerBonus) {') && has('this.player.maxHealth += 10;'));
check('B23 run moi reset snapshot bonus (player moi, khong rò +10)', has('this.healerBonusHp = 0;') && has('this.lampBonusActive = false;'));
check('B24 bang Dan: hang dan co dong bonus live', has("bonusText: (() => {") && has("placeBonusFor('folk', f.role, spot.x, spot.y, anchors).text"));
check('B25 bang Dan: hang POI co dong bonus live', has("placeBonusFor('poi', 'HEALER', spot.x, spot.y, this.bonusAnchors()).text"));
check('B26 neo ben clamp ve rect san (khong dung dau xa cau)', has('clampToRect(x, y, pz)') && has('piers.push(clampPier(bw.x + bw.w / 2, bw.y + bw.h))'));
check('B27 neo ben: ngu dan cung clamp ve rect san', has('piers.push(clampPier(this.fisherman.x, this.fisherman.y))'));
check('B28 filter binh minh + chieu toi GIU thap vinh vien (chi xoa thap tam dem truoc)', (game.match(/\.filter\(\(t\) => t\.persistent \|\| !t\.villager\)/g) ?? []).length === 2);
check('B29 khong con filter cu xoa thap vinh vien (!villager && !persistent)', !game.includes('!t.villager && !t.persistent'));
check('B30 dan gac len thap nho turret tim theo structId (thap con thi moi gan duoc)', has('this.terrain.turrets.find((tt) => tt.structId === f.postId)'));

if (fails) {
  console.error(`check_npc_poi_bonus: ${fails} FAIL`);
  process.exit(1);
}
console.log('check_npc_poi_bonus OK');
