// BetaUI HUD — do that tren game chay that o 4 co viewport, gom ca 2 co
// trung gian ma cac check cu bo sot (1280x720, 1366x650).
//
// Loi 1: thanh EXP bi cat nua duoi chu (muc chu tran duoi viewport).
// Loi 2: nhan NANG/BUNG bi cat chu cai dau / kho doc o mep trai.
// Loi 3: so giap "60 / 60" khong nen, dan lang di qua phia sau de len.
// Loi 4: ky tu oo sat mep phai; o Q MIN bi o sung lon de len so 2.
//
// Tu spawn vite dev server tren cong scratch (5250-5252) roi tat khi xong
// nen chay doc lap duoc, khong can dev server chay san.
// Dung: node scripts/check_betaui_hud.cjs
// (da wire vao `npm run check`, ngay sau check_hud_layout_live.cjs).
// Anh khi FAIL: ~/workspace/pilot-previews/check-betaui-hud-*-FAIL.png
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of [
  '/home/hatch/workspace/.pw/node_modules/playwright-core',
  'playwright-core',
  '/tmp/pw-shot/node_modules/playwright-core',
]) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) {
  console.error('check_betaui_hud: FAIL — khong tim thay playwright-core (can /home/hatch/workspace/.pw/node_modules/playwright-core hoac /tmp/pw-shot).');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }

async function startServer() {
  for (const port of [5250, 5251, 5252]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (r.ok) return { proc, base };
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5250-5252).');
}

async function waitChapterGone(page) {
  for (let i = 0; i < 40; i++) {
    const gone = await page.evaluate(() => {
      const c = document.querySelector('#chapterCard');
      return !c || c.hasAttribute('hidden') || getComputedStyle(c).display === 'none';
    });
    if (gone) return true;
    await sleep(500);
  }
  return false;
}

async function shoot(page, name) {
  try { await page.screenshot({ path: path.join(OUT, `check-betaui-hud-${name}-FAIL.png`) }); } catch { /* bo qua */ }
}

// Do tat ca cac chi so BetaUI trong 1 lan evaluate.
async function measure(page, vp) {
  return page.evaluate(() => {
    const R = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { left: +b.left.toFixed(1), top: +b.top.toFixed(1), right: +b.right.toFixed(1), bottom: +b.bottom.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
    };
    const ink = (el) => {
      if (!el || !el.firstChild) return null;
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()];
      if (!rects.length) return null;
      return {
        left: +Math.min(...rects.map((q) => q.left)).toFixed(1),
        right: +Math.max(...rects.map((q) => q.right)).toFixed(1),
        top: +Math.min(...rects.map((q) => q.top)).toFixed(1),
        bottom: +Math.max(...rects.map((q) => q.bottom)).toFixed(1),
      };
    };
    const out = { vw: innerWidth, vh: innerHeight };
    // --- Loi 1: EXP ---
    const expbar = document.querySelector('#expbar');
    const expLabel = document.querySelector('#expLabel');
    const expInk = ink(expLabel);
    out.exp = {
      barH: expbar ? +expbar.getBoundingClientRect().height.toFixed(1) : null,
      inkBottomOverflowPx: expInk ? +(expInk.bottom - innerHeight).toFixed(1) : null,
      inkTopPx: expInk ? expInk.top : null,
    };
    // --- Loi 2: nhan meter (unhide tam; dat SỢ 100 = truong hop rong nhat) ---
    out.labels = {};
    const fearLabel = document.querySelector('#fearLabel');
    const savedFear = fearLabel.textContent;
    fearLabel.textContent = 'SỢ 100';
    for (const [key, rowSel, labelSel] of [
      ['fear', '#fearRow', '#fearLabel'],
      ['heat', '#heatRow', '#heatLabel'],
      ['hunger', '#hungerRow', '#hungerLabel'],
    ]) {
      const row = document.querySelector(rowSel);
      const label = document.querySelector(labelSel);
      const wasHidden = row.hasAttribute('hidden');
      row.removeAttribute('hidden');
      const lr = R(label);
      const k = ink(label);
      out.labels[key] = {
        text: label.textContent,
        boxLeft: lr.left,
        boxW: lr.width,
        inkLeftMinusBoxLeftPx: k ? +(k.left - lr.left).toFixed(1) : null,
        inkOverflowRightPx: k ? +(k.right - lr.right).toFixed(1) : null,
      };
      if (wasHidden) row.setAttribute('hidden', '');
    }
    fearLabel.textContent = savedFear;
    // --- Loi 3: giap co nen + do bong ---
    const vitals = document.querySelector('#vitals');
    const av = document.querySelector('#armorValue');
    const vbg = vitals ? getComputedStyle(vitals).backgroundColor : '';
    const m = vbg.match(/rgba?\(([^)]+)\)/);
    const alpha = m ? parseFloat(m[1].split(',')[3] ?? '1') : 0;
    out.armor = {
      vitalsBgAlpha: alpha,
      valueTextShadow: av ? getComputedStyle(av).textShadow : '',
      valueText: av ? av.textContent : null,
    };
    // --- Loi 4: goc phai duoi ---
    const ammo = document.querySelector('#activeAmmoText');
    const ammoInk = ink(ammo);
    const cap = document.querySelector('.bigWrap .cap');
    const capVisible = cap ? getComputedStyle(cap).display !== 'none' : false;
    const mine = document.querySelector('#skillMineBtn');
    const mineCount = document.querySelector('#skillMineCount');
    const big = document.querySelector('.dia.big');
    const mcInk = ink(mineCount);
    // Diem giua muc "2" co bi phan tu khac che khong (elementFromPoint)?
    let mineCoveredPct = null;
    if (mcInk && mine) {
      let bad = 0;
      let total = 0;
      for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++) {
        const x = mcInk.left + ((mcInk.right - mcInk.left) * (gx + 0.5)) / 3;
        const y = mcInk.top + ((mcInk.bottom - mcInk.top) * (gy + 0.5)) / 3;
        total++;
        const el = document.elementFromPoint(x, y);
        if (!el || (el !== mine && !mine.contains(el))) bad++;
      }
      mineCoveredPct = Math.round((bad / total) * 100);
    }
    const mineR = R(mine);
    const bigR = R(big);
    const overlap = (a, b) => {
      if (!a || !b) return { ox: 0, oy: 0, area: 0, label: 'n/a' };
      const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      // Chi dien tich moi la chong that: ox=0 (chi cham nhau theo 1 truc)
      // thi area=0, khong phai loi.
      return { ox: +ox.toFixed(1), oy: +oy.toFixed(1), area: +(ox * oy).toFixed(1), label: `${Math.round(ox)}x${Math.round(oy)}` };
    };
    // "2" co nam cung dong voi "MÌN" khong (khong rot xuong dinh duoi)?
    const mineSmall = mine ? mine.querySelector('small') : null;
    const smallR = mineSmall ? R(mineSmall) : null;
    out.skills = {
      capVisible,
      ammoInkRightMarginPx: ammoInk ? +(innerWidth - ammoInk.right).toFixed(1) : null,
      capRightMarginPx: capVisible && cap ? +(innerWidth - cap.getBoundingClientRect().right).toFixed(1) : null,
      mineBigOverlap: overlap(mineR, bigR),
      mineCountCoveredPct: mineCoveredPct,
      // Day muc "2" so voi day o MIN (AABB xoay): "2" o dinh duoi khi ~0.
      mineCountBottomGapPx: mcInk && mineR ? +(mineR.bottom - mcInk.bottom).toFixed(1) : null,
      mineSmallH: smallR ? smallR.h : null,
    };
    // Cum duoi khong de len thanh EXP (chi co man thap moi sat).
    const hotbar = document.querySelector('#hotbar');
    const skills = document.querySelector('#skills');
    const hudBottom = document.querySelector('#hudBottom');
    const expTop = expbar ? expbar.getBoundingClientRect().top : innerHeight;
    out.bottomStack = {
      hotbarBottomGapPx: hotbar ? +(expTop - hotbar.getBoundingClientRect().bottom).toFixed(1) : null,
      skillsBottomGapPx: skills ? +(expTop - skills.getBoundingClientRect().bottom).toFixed(1) : null,
      dockHotbarGapPx: hudBottom && hotbar ? +(hotbar.getBoundingClientRect().top - hudBottom.getBoundingClientRect().bottom).toFixed(1) : null,
    };
    // O thoi dau tien cua banh skill vs o sung cuoi cung cua dock.
    const dia0 = document.querySelector('.dia[data-slot="0"]');
    const slots = [...document.querySelectorAll('.weapon-slot')].filter((s) => s.getBoundingClientRect().width > 0);
    const lastSlot = slots[slots.length - 1];
    out.dockSkillsOverlap = overlap(R(dia0), R(lastSlot));
    return out;
  });
}

async function runViewport(page, vp, W, H) {
  await page.setViewportSize({ width: W, height: H });
  await page.goto(page.url(), { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
  await sleep(1500);
  // Vao run (neu lobby dang mo).
  const deploy = await page.$('#deployBtn');
  if (deploy) {
    await page.click('#deployBtn');
    await sleep(1200);
    if (!await waitChapterGone(page)) fail(`${vp}: chapter card khong mat sau 20s`);
    await sleep(1000);
    // Weapon C (draft khi deploy, co chu y): dialog draft mo ngay sau
    // deploy, HUD an (body overlay-open) nen do HUD se doc sai. Chon 1
    // draft truoc khi do (nhu nguoi choi that).
    const draftOpen = await page.evaluate(() => {
      const d = document.querySelector('#framePickDialog');
      return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
    });
    if (draftOpen) {
      await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
      await sleep(1200);
    }
  }
  const m = await measure(page, vp);
  const need = async (cond, msg, shot) => { if (!cond) { fail(`${vp}: ${msg}`); await shoot(page, `${vp}-${shot}`); } };
  // Loi 1: muc EXP khong tran duoi viewport (0px cat).
  await need(m.exp.inkBottomOverflowPx !== null && m.exp.inkBottomOverflowPx <= 0,
    `EXP cat ${m.exp.inkBottomOverflowPx}px duoi viewport (muc duoi ${m.exp.inkBottomOverflowPx}px)`, 'exp');
  await need(m.exp.barH !== null && m.exp.barH >= 20,
    `thanh EXP chi cao ${m.exp.barH}px (< 20px, khong du cho chu 15px)`, 'exp');
  // Loi 2: nhan khong cat chu cai dau, khong tran sang thanh.
  for (const [key, lab] of Object.entries(m.labels)) {
    await need(lab.inkLeftMinusBoxLeftPx !== null && lab.inkLeftMinusBoxLeftPx >= -0.5,
      `nhan ${key} "${lab.text}" muc trai lech ${lab.inkLeftMinusBoxLeftPx}px khoi hop (cat chu cai dau)`, 'label');
    await need(lab.inkOverflowRightPx !== null && lab.inkOverflowRightPx <= 0.5,
      `nhan ${key} "${lab.text}" tran ${lab.inkOverflowRightPx}px sang phai khoi hop 56px (de len thanh)`, 'label');
  }
  // Loi 3: cum vitals co nen dac + so giap co do bong.
  await need(m.armor.vitalsBgAlpha >= 0.7,
    `#vitals nen mo alpha=${m.armor.vitalsBgAlpha} (< 0.7, dan lang di qua van de len chu)`, 'armor');
  await need(m.armor.valueTextShadow && m.armor.valueTextShadow !== 'none',
    `so giap "${m.armor.valueText}" khong co text-shadow`, 'armor');
  // Loi 4: oo + MIN.
  if (m.skills.capVisible) {
    await need(m.skills.ammoInkRightMarginPx !== null && m.skills.ammoInkRightMarginPx >= 30,
      `ky tu ∞ chi cach mep phai ${m.skills.ammoInkRightMarginPx}px (< 30px)`, 'inf');
    await need(m.skills.capRightMarginPx !== null && m.skills.capRightMarginPx >= 30,
      `cap sung chi cach mep phai ${m.skills.capRightMarginPx}px (< 30px)`, 'inf');
  }
  await need(m.skills.mineBigOverlap.area <= 0.5,
    `o sung lon de len o MIN ${m.skills.mineBigOverlap.label} (dien tich ${m.skills.mineBigOverlap.area}px²)`, 'mine');
  // Man thap an so MIN (small display:none) thi bo qua 2 assert duoi.
  if (m.skills.mineCountCoveredPct !== null) {
    await need(m.skills.mineCountCoveredPct === 0,
      `so 2 cua MIN bi che ${m.skills.mineCountCoveredPct}%`, 'mine');
  }
  if (m.skills.mineCountBottomGapPx !== null) {
    await need(m.skills.mineCountBottomGapPx >= 4,
      `so 2 nam sat dinh duoi o MIN (cach day chi ${m.skills.mineCountBottomGapPx}px — "MÌN 2" tach dong)`, 'mine');
  }
  // Cum duoi khong de len thanh EXP; o skill dau khong cham dock.
  await need(m.bottomStack.hotbarBottomGapPx !== null && m.bottomStack.hotbarBottomGapPx >= 0,
    `hotbar de len thanh EXP ${-m.bottomStack.hotbarBottomGapPx}px`, 'bottom');
  await need(m.bottomStack.skillsBottomGapPx !== null && m.bottomStack.skillsBottomGapPx >= 0,
    `banh skill de len thanh EXP ${-m.bottomStack.skillsBottomGapPx}px`, 'bottom');
  await need(m.dockSkillsOverlap.area <= 0.5,
    `o skill dau tien de len o sung cuoi cua dock ${m.dockSkillsOverlap.label} (dien tich ${m.dockSkillsOverlap.area}px²)`, 'bottom');
  console.log(`  [${vp}] expOverflow=${m.exp.inkBottomOverflowPx}px barH=${m.exp.barH} labels=${Object.entries(m.labels).map(([k, v]) => `${k}:${v.inkLeftMinusBoxLeftPx}/${v.inkOverflowRightPx}`).join(' ')} vitalsAlpha=${m.armor.vitalsBgAlpha} infMargin=${m.skills.ammoInkRightMarginPx} mineBig=${m.skills.mineBigOverlap.label}(${m.skills.mineBigOverlap.area}px²) mineCovered=${m.skills.mineCountCoveredPct}% mineGap=${m.skills.mineCountBottomGapPx}px dockSkills=${m.dockSkillsOverlap.label}(${m.dockSkillsOverlap.area}px²) hotGap=${m.bottomStack.hotbarBottomGapPx} skGap=${m.bottomStack.skillsBottomGapPx}`);
}

(async () => {
  let server = null;
  let browser = null;
  try {
    server = await startServer();
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
    browser = await chromium.launch(launchOpts);
    for (const [vp, W, H] of [['1280x720', 1280, 720], ['1366x650', 1366, 650], ['1280x800', 1280, 800], ['844x390', 844, 390]]) {
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      try {
        await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await sleep(2500);
        await runViewport(page, vp, W, H);
      } catch (e) {
        fail(`${vp}: loi chay probe — ${String(e).slice(0, 300)}`);
      } finally {
        await page.close();
      }
    }
  } catch (e) {
    fail(`khong chay duoc live check — ${String(e).slice(0, 300)}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (failures.length > 0) {
    console.error(`check_betaui_hud: FAIL (${failures.length} loi)`);
    process.exit(1);
  }
  console.log('check_betaui_hud: OK (4 co: 1280x720, 1366x650, 1280x800, 844x390 — 0px cat/che)');
})();
