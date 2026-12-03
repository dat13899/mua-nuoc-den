// Self-check: NPC/POI P5 — dem: dan ve cua nha, gac o thap, Ba Tu/Chu Sau an vao nha;
// bep lua + gieng dung duoc (han che), da mai/den/sap chi ban ngay; che do dat tu thoat luc chap toi.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_npc_poi_night.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const gameSrc = fs.readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
const vilSrc = fs.readFileSync(new URL('../src/villagers.ts', import.meta.url), 'utf8');

// --- N1. Survivor da cuu an vao nha ban dem (render) ---
assert.ok(
  gameSrc.includes("if (poi.kind === 'SURVIVOR' && poi.done && this.dayCycle.isNight) break;"),
  'N1: render case 15 phai bo qua survivor da cuu luc dem'
);

// --- N2. SURVIVOR case: khong cuu lai (giu vi tri da dat) ---
const survStart = gameSrc.indexOf("case 'SURVIVOR': {");
assert.ok(survStart > 0, 'N2: thieu case SURVIVOR');
const survEnd = gameSrc.indexOf("case 'LANTERN': {", survStart);
const surv = gameSrc.slice(survStart, survEnd);
assert.ok(surv.includes('if (poi.done) {'), 'N2a: case SURVIVOR phai co guard poi.done');
assert.ok(surv.indexOf('if (poi.done) {') < surv.indexOf('poi.done = true;'), 'N2b: guard phai dung TRUOC poi.done = true');
assert.equal((surv.match(/poi\.done = true;/g) || []).length, 1, 'N2c: chi 1 cho poi.done = true trong case SURVIVOR');
assert.ok(surv.includes('if (this.dayCycle.isNight) return false;'), 'N2d: dem + da cuu -> E roi xuong tuong tac khac');
assert.ok(surv.includes('đã về làng rồi'), 'N2e: ngay + da cuu -> bao da ve lang, khong cuu lai');

// --- N3. Prompt survivor da cuu khong hien 'E: CUU NGUOI' ---
assert.ok(
  gameSrc.includes("return poi.done ? `${poi.name} — đã về làng` : 'E: CỨU NGƯỜI';"),
  'N3: deltaPrompt survivor da cuu phai hien ten + da ve lang'
);

// --- N4. Hieu ung thu dong Ba Tu/Chu Sau khong phu thuoc ngay/dem ---
const hsStart = gameSrc.indexOf('hasSurvivor(');
const hsBlock = gameSrc.slice(hsStart, hsStart + 200);
assert.ok(!hsBlock.includes('isNight'), 'N4: hasSurvivor khong duoc gate theo dem (hieu ung van chay khi an trong nha)');

// --- N5. Che do dat tu thoat luc chap toi ---
assert.ok(
  gameSrc.includes('if (this.placeMode && this.dayCycle.time01 >= 0.52)'),
  'N5: che do dat phai tu thoat khi time01 >= 0.52'
);

// --- N6. Dan ve cua nha ban dem (updateVillagers) ---
assert.ok(vilSrc.includes('const working = t01 > 0.08 && t01 < 0.46;'), 'N6a: gio lam 0.08-0.46');
const notWorking = vilSrc.indexOf('if (!working) {');
assert.ok(notWorking > 0, 'N6b: thieu nhanh !working');
assert.ok(vilSrc.slice(notWorking, notWorking + 120).includes('tx = door.x;'), 'N6c: ngoai gio lam dan ve cua (door.x)');

// --- N7. Bep lua dem: quay quan 1 lan/dem ---
assert.ok(
  gameSrc.includes('if (this.atHearth() && this.dayCycle.isNight && this.firesideDay !== this.nightNumber'),
  'N7: bep lua dem phai co nhanh quay quan (firesideDay, 1 lan/dem)'
);

// --- N8. Gieng: uong duoc ca dem, ganh nuoc nha om chi ban ngay ---
assert.ok(gameSrc.includes('Múc gàu nước giếng mát lạnh: +20 máu'), 'N8a: uong gieng dem +20 mau');
assert.ok(
  gameSrc.includes('if (wl && !this.dayCycle.isNight && this.sickHouses.size > 0'),
  'N8b: ganh nuoc cho nha om chi ban ngay'
);

// --- N9. Da mai + den Me chi ban ngay ---
assert.ok(gameSrc.includes('if (ws && !this.sharp && !this.dayCycle.isNight'), 'N9a: da mai chi ban ngay');
assert.ok(gameSrc.includes('if (tp && !this.dayCycle.isNight'), 'N9b: den Me chi ban ngay');

// --- N10. Sap: dan buon ban lam o sap trong gio lam (moveFolkToWork) ---
assert.ok(gameSrc.includes("role === 'BUON_BAN'"), 'N10a: co nhanh BUON_BAN trong moveFolkToWork');
assert.ok(gameSrc.includes('this.stallPos'), 'N10b: sap dung stallPos');

// --- N11. Run moi: khoi phuc Ba Tu/Chu Sau da moi ve tu unlock U7/U8 ---
// (poi.done la trang thai run; unlock moi vinh vien — khong co thi run moi
// nao survivor cung dung lai ngoai dong va applyPoiPlot bo qua o da dat.)
const aspStart = gameSrc.indexOf('private applySavedPlacements()');
assert.ok(aspStart > 0, 'N11a: thieu applySavedPlacements');
const aspEnd = gameSrc.indexOf('private applyPoiPlot(', aspStart);
const asp = gameSrc.slice(aspStart, aspEnd);
assert.ok(asp.includes("['HEALER', 'U7'], ['LAMPWRIGHT', 'U8']"), 'N11b: khoi phuc ca HEALER/U7 va LAMPWRIGHT/U8');
assert.ok(asp.includes('if (this.hasUnlock(unlock))'), 'N11c: chi khoi phuc khi quest U7/U8 da xong (khong phai chi dang lam)');
assert.ok(asp.includes('if (p) p.done = true;'), 'N11d: dat lai poi.done = true truoc khi ap plot');
assert.ok(asp.indexOf('if (p) p.done = true;') < asp.indexOf('for (const plot of v.poiPlots'), 'N11e: khoi phuc done phai dung TRUOC vong ap poiPlots');

// --- N12. POI da xong (done) khong con tuong tac duoc (findInteractable) ---
// => prompt + E khong bao gio toi survivor da cuu (ca ngay lan dem); guard
// case SURVIVOR o N2 va nhan deltaPrompt o N3 chi la phong thu sau.
const dwSrc = fs.readFileSync(new URL('../src/delta_world.ts', import.meta.url), 'utf8');
assert.ok(
  dwSrc.includes("if ((poi.done && poi.kind !== 'SHRINE' && poi.kind !== 'RUINED_SHRINE')"),
  'N12: findInteractable phai bo qua POI done (tru SHRINE/RUINED_SHRINE)'
);

// --- N13. Muc POI trong bang Dan gap/mo duoc (hang dan cuoi toi duoc o 844x390) ---
// Muc POI mo (183px) > cua so list (129px o 844x390) nen hang dan cuoi bi
// day ra khoi tam cuon o max scroll — phai gap duoc, mac dinh gap o man
// hinh thap (<=500px cao), mo o man hinh cao nhu cu.
const uiSrc = fs.readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
const cssSrc = fs.readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
assert.ok(uiSrc.includes('private folkPoiCollapsed: boolean | null = null;'), 'N13a: thieu field folkPoiCollapsed');
assert.ok(uiSrc.includes('this.folkPoiCollapsed = window.innerHeight <= 500'), 'N13b: mac dinh gap khi innerHeight <= 500');
assert.ok(uiSrc.includes("sec.className = 'folk-poi-section' + (collapsed ? ' collapsed' : '')"), 'N13c: section co class collapsed khi gap');
assert.ok(uiSrc.includes("document.createElement('button')") && uiSrc.includes("h.className = 'folk-poi-head'"), 'N13d: tieu de muc POI la nut bam');
assert.ok(uiSrc.includes('this.folkPoiCollapsed = !this.folkPoiCollapsed;'), 'N13e: bam tieu de doi trang thai gap/mo');
assert.ok(cssSrc.includes('.folk-poi-section.collapsed .folk-poi-row { display: none; }'), 'N13f: CSS an hang POI khi gap');
assert.ok(cssSrc.includes('button.folk-poi-head { background: none;'), 'N13g: CSS reset nut tieu de');

console.log('check_npc_poi_night: OK (N1-N13: survivor an nha dem, khong cuu lai, prompt, che do dat thoat 0.52, dan ve cua, bep/gian dem, da mai/den ngay, khoi phuc survivor run moi, muc POI gap duoc)');
