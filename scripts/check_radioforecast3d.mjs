// check_radioforecast3d.mjs — Radio dự báo thời tiết 24 giờ tới
// (src/renderer3d/radio3d.ts: bản tin 'forecast' ở slot 06:00/18:00,
// nhiệt độ cảm giác theo tháng Hà Nội, mưa có thể sai 15% kiểu
// Zomboid, bão/công thành báo chắc chắn, +10 XP Sinh tồn khi nghe
// lần đầu trong ngày, lưu forecastHeardDay qua save radio).
// Runtime test qua esbuild bundle (pattern của check_radio3d.mjs) +
// static wiring asserts trên main3d.ts / autotest3d.ts.
// Số liệu đối chiếu game hiện có: mưa 25%/ngày (hash ngày, muối
// 13), bão ~8%/ngày trong mùa ngày 30–120 (siege3d), công thành
// ~1 đêm/10 ngày từ ngày 3, nhiệt độ trung bình tháng Hà Nội
// 17–30°C (seasonal3d), slot phát sóng mỗi 6 giờ game.
// Fail-on-old: FAILS on master 8fdb5ee (không có bản tin forecast).
// Run: node scripts/check_radioforecast3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-radioforecast3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-radioforecast3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.buildForecast !== 'function' || typeof m.tickRadio !== 'function' || !m.RADIO3D) {
  console.log('FAIL: buildForecast/tickRadio/RADIO3D missing from src/renderer3d/radio3d.ts (radio forecast not implemented)');
  process.exit(1);
}
const {
  RADIO3D, buildBroadcastText, buildForecast, deserializeRadio,
  feelsLikeC, forecastRainFlipped, forecastRainWillFall, freshEscape3d,
  freshRadio3d, hashDay, heliWillFly, isForecastSlot, minutesToNextForecastSlot,
  onHour, pickBroadcastKind, rainWillFall, registerRadioHourly,
  runHourlyCallbacks, serializeRadio, siegeWillHappen, stormWillHappen,
  tempBandForC, tickRadio,
} = m;

// --- helpers ---------------------------------------------------------------
const baseCtx = (over = {}) => ({
  hasRadio: true, batteryCount: 5, day: 3, hour: 6, raining: false,
  rainToday: false, rainTomorrow: false, herd: null, zombiesNear100: 2,
  forecast: buildForecast(3, false, false, false),
  ...over,
});
const mkListening = (slotAbsMin = 0) => {
  const s = freshRadio3d();
  s.listening = true;
  s.lastSlot = Math.floor(slotAbsMin / RADIO3D.broadcastEveryMin);
  return s;
};
// Tìm 1 ngày mà slot 06:00 phát đúng bản tin forecast (không cảnh
// báo khẩn nào chen vào) — dùng cho test hourly block.
const findForecastDay = () => {
  for (let d = 3; d <= 60; d++) {
    const slot = (d - 1) * 4 + 1; // slot 06:00 ngày d
    const kind = pickBroadcastKind(freshRadio3d(), d, slot, false, {
      siegeTomorrow: siegeWillHappen(d + 1), stormTomorrow: stormWillHappen(d + 1),
    });
    if (kind === 'forecast') return d;
  }
  return -1;
};

// --- 1) khung phát sóng dự báo --------------------------------------------
assert(RADIO3D.forecastHours.length === 2 && RADIO3D.forecastHours[0] === 6 && RADIO3D.forecastHours[1] === 18,
  'forecast must air at 06:00 and 18:00');
assert(isForecastSlot(1) && isForecastSlot(3), 'slots 1 (06:00) and 3 (18:00) must be forecast slots');
assert(!isForecastSlot(0) && !isForecastSlot(2), 'slots 0 (00:00) and 2 (12:00) must NOT be forecast slots');
assert(isForecastSlot(5) && isForecastSlot(7), 'forecast slots must repeat every day (slot%4)');
assert(minutesToNextForecastSlot(0) === 360, 'from 00:00 next forecast is 06:00 (360 min)');
assert(minutesToNextForecastSlot(360) === 720, 'right on 06:00 the next forecast is 18:00 (720 min)');
assert(minutesToNextForecastSlot(1080) === 720, 'right on 18:00 the next forecast is 06:00 tomorrow (720 min)');
assert(minutesToNextForecastSlot(1439) === 361, 'from 23:59 next forecast is 06:00 tomorrow (361 min)');
assert(minutesToNextForecastSlot(720) === 360, 'from 12:00 next forecast is 18:00 (360 min)');

// --- 2) nhiệt độ cảm giác ---------------------------------------------------
assert(tempBandForC(15) === 'lạnh' && tempBandForC(17) === 'lạnh', 'under 18C must feel cold');
assert(tempBandForC(20) === 'mát mẻ' && tempBandForC(24) === 'mát mẻ', '18-24C must feel cool');
assert(tempBandForC(27) === 'ấm áp', '25-28C must feel warm');
assert(tempBandForC(30) === 'nóng' && tempBandForC(32) === 'nóng', '29-32C must feel hot');
assert(tempBandForC(34) === 'nóng bức', 'over 32C must feel sweltering');
assert(feelsLikeC(1, false, false) === feelsLikeC(1, false, false), 'feelsLikeC must be deterministic per day');
{
  const jan = feelsLikeC(1, false, false);
  assert(jan >= 15 && jan <= 19, `January feels-like must be ~17C (got ${jan})`);
  const jul = feelsLikeC(200, false, false);
  assert(jul >= 28 && jul <= 32, `July feels-like must be ~30C (got ${jul})`);
  // Mưa làm lạnh hơn, bão lạnh hơn nữa (cùng ngày, cùng dao động).
  let rainColder = 0; let stormColdest = 0; let n = 0;
  for (let d = 1; d <= 120; d++) {
    const dry = feelsLikeC(d, false, false);
    const wet = feelsLikeC(d, true, false);
    const storm = feelsLikeC(d, true, true);
    if (wet === dry - 3) rainColder++;
    if (storm === wet - 2) stormColdest++;
    n++;
  }
  assert(rainColder === n, `rain must feel 3C colder every day (got ${rainColder}/${n})`);
  assert(stormColdest === n, `storm must feel 2C colder than rain every day (got ${stormColdest}/${n})`);
}

// --- 3) dự báo mưa có thể sai 15% (chỉ mưa, không bão) ----------------------
{
  let flips = 0; let total = 0; let stormFlips = 0; let stormDays = 0;
  for (let d = 1; d <= 200; d++) {
    const storm = stormWillHappen(d);
    if (storm) {
      stormDays++;
      if (forecastRainFlipped(d, true)) stormFlips++;
      assert(forecastRainWillFall(d, true) === true, `storm day ${d} forecast must always say rain`);
      continue;
    }
    total++;
    if (forecastRainFlipped(d, false)) flips++;
    // Dự báo = thật khi đúng, đảo ngược khi sai — kiểm tính nhất quán.
    assert(forecastRainWillFall(d, false) === (forecastRainFlipped(d, false) ? !rainWillFall(d) : rainWillFall(d)),
      `forecast rain for day ${d} must match flip flag`);
  }
  const rate = flips / total;
  assert(rate >= 0.05 && rate <= 0.25, `rain flip rate must be ~15% (got ${(rate * 100).toFixed(1)}% over ${total} days)`);
  assert(stormFlips === 0, `storm days must never flip the rain forecast (got ${stormFlips}/${stormDays})`);
}

// --- 4) buildForecast lấy từ lịch thật --------------------------------------
{
  const f = buildForecast(10, false, false, false);
  assert(typeof f.rainToday === 'boolean' && typeof f.rainTomorrow === 'boolean', 'forecast must carry predicted rain today/tomorrow');
  assert(typeof f.tempTodayC === 'number' && typeof f.tempTomorrowC === 'number', 'forecast must carry feels-like temps');
  assert(f.stormToday === false && f.stormTomorrow === false && f.siegeTonight === false, 'buildForecast must pass through the given storm/siege flags');
  assert(f.humid === false, 'day 10 (January) must not be humid season');
  const fHumid = buildForecast(50, false, false, false); // ~19/2: mùa nồm
  assert(fHumid.humid === true, 'day 50 (mid-February) must be humid season');
  // Ngày mai có bão -> forecast ngày hôm trước báo stormTomorrow.
  let stormDay = -1;
  for (let d = 31; d <= 120; d++) if (stormWillHappen(d)) { stormDay = d; break; }
  assert(stormDay > 0, 'there must be at least one storm day in season 30-120');
  if (stormDay > 0) {
    const fPrev = buildForecast(stormDay - 1, false, true, false);
    assert(fPrev.stormTomorrow === true, `forecast for day ${stormDay - 1} must warn storm tomorrow`);
    assert(fPrev.rainTomorrow === true, 'storm tomorrow must imply predicted rain tomorrow');
    const fStorm = buildForecast(stormDay, true, false, false);
    assert(fStorm.stormToday === true && fStorm.rainToday === true, 'storm day forecast must say storm + rain today');
  }
  // Đêm nay có công thành -> forecast báo siegeTonight.
  let siegeDay = -1;
  for (let d = 3; d <= 60; d++) if (siegeWillHappen(d)) { siegeDay = d; break; }
  assert(siegeDay > 0, 'there must be at least one siege night in days 3-60');
  if (siegeDay > 0) {
    const fSiege = buildForecast(siegeDay, false, false, true);
    assert(fSiege.siegeTonight === true, `forecast for siege day ${siegeDay} must warn siege tonight`);
  }
}

// --- 5) pickBroadcastKind: dự báo ở slot 06:00/18:00 -----------------------
{
  const s = freshRadio3d();
  // Ngày không cảnh báo: slot 06:00 và 18:00 -> forecast, 00:00/12:00 -> xoay.
  const fd = findForecastDay();
  assert(fd > 0, 'there must be a day whose 06:00 slot airs forecast');
  if (fd > 0) {
    assert(pickBroadcastKind(freshRadio3d(), fd, (fd - 1) * 4 + 1) === 'forecast', `06:00 slot day ${fd} must pick forecast`);
    assert(pickBroadcastKind(freshRadio3d(), fd, (fd - 1) * 4 + 3) === 'forecast', `18:00 slot day ${fd} must pick forecast`);
    const rot0 = pickBroadcastKind(freshRadio3d(), fd, (fd - 1) * 4 + 0);
    const rot2 = pickBroadcastKind(freshRadio3d(), fd, (fd - 1) * 4 + 2);
    assert(rot0 !== 'forecast' && rot2 !== 'forecast', '00:00/12:00 slots must rotate weather/herd/rumor, not forecast');
  }
  // Cảnh báo khẩn chen vào trước dự báo: ngày mai có trực thăng.
  let heliDay = -1;
  for (let d = 3; d <= 60; d++) {
    if (heliWillFly(d + 1)) { heliDay = d; break; }
  }
  if (heliDay > 0) {
    const kind = pickBroadcastKind(freshRadio3d(), heliDay, (heliDay - 1) * 4 + 1);
    assert(kind === 'heli' || kind === 'supplydrop', `heli warning must preempt forecast at 06:00 (got ${kind})`);
  }
  // Tin nhiệm vụ / chiến dịch chen vào trước dự báo — chọn ngày mà
  // ngày mai không có trực thăng (kẻo cảnh báo trực thăng chen trước).
  let quietDay = -1;
  for (let d = 3; d <= 60; d++) {
    if (!heliWillFly(d + 1)) { quietDay = d; break; }
  }
  assert(quietDay > 0, 'need a day without heli tomorrow for the quest/escape preemption test');
  if (quietDay > 0) {
    const slot = (quietDay - 1) * 4 + 1; // slot 06:00 — khung dự báo
    assert(pickBroadcastKind(freshRadio3d(), quietDay, slot, true) === 'quest', 'pending quest must preempt forecast');
    assert(pickBroadcastKind(freshRadio3d(), quietDay, slot, false, { escapePending: true }) === 'escape', 'pending escape must preempt forecast');
    assert(pickBroadcastKind(freshRadio3d(), quietDay, slot, false) === 'forecast', 'same slot with nothing pending must pick forecast');
  }
}

// --- 6) tickRadio phát bản tin forecast --------------------------------------
{
  const fd = findForecastDay();
  assert(fd > 0, 'need a forecast day for the tickRadio test');
  if (fd > 0) {
    const slotAbs = (fd - 1) * 1440 + 360; // 06:00 ngày fd
    const s = mkListening(slotAbs - 60); // đang nghe từ 05:00
    const r = tickRadio(s, slotAbs, 60, baseCtx({
      day: fd, hour: 6,
      forecast: buildForecast(fd, stormWillHappen(fd), stormWillHappen(fd + 1), siegeWillHappen(fd)),
    }));
    assert(r.broadcasts.length === 1 && r.broadcasts[0].kind === 'forecast',
      `tickRadio at 06:00 day ${fd} must broadcast forecast (got ${r.broadcasts.map((b) => b.kind).join(',') || 'none'})`);
    const text = r.broadcasts[0]?.text ?? '';
    assert(text.includes('DỰ BÁO THỜI TIẾT 24 GIỜ TỚI'), 'forecast text must carry the 24h header');
    assert(text.includes('°C'), 'forecast text must carry feels-like temperature');
    assert(text.includes('có thể sai lệch nhẹ'), 'forecast text must carry the accuracy disclaimer');
    assert(s.log.length > 0 && s.log[s.log.length - 1].kind === 'forecast', 'forecast broadcast must be logged');
    // Slot 00:00 cùng ngày không phát forecast.
    const s2 = mkListening((fd - 1) * 1440 - 60);
    const r2 = tickRadio(s2, (fd - 1) * 1440, 60, baseCtx({ day: fd, hour: 0 }));
    assert(!(r2.broadcasts.length === 1 && r2.broadcasts[0].kind === 'forecast'), '00:00 slot must not broadcast forecast');
  }
  // Text bão/công thành: ngày mai bão + đêm nay công thành đều hiện.
  const stormText = buildBroadcastText('forecast', baseCtx({
    day: 40, hour: 18,
    forecast: buildForecast(40, false, true, true),
  }), 40, 18);
  assert(stormText.includes('NGÀY MAI CÓ SIÊU BÃO'), 'forecast text must warn super-storm tomorrow');
  assert(stormText.includes('CÔNG THÀNH'), 'forecast text must warn siege tonight');
  assert(stormText.includes('đài báo chắc chắn'), 'forecast text must state storm/siege warnings are certain');
  // Mock cũ không có ctx.forecast vẫn soạn được (fallback chỉ-mưa).
  const fallbackText = buildBroadcastText('forecast', {
    hasRadio: true, batteryCount: 1, day: 10, hour: 6, raining: false,
    rainToday: false, rainTomorrow: false, herd: null, zombiesNear100: 0,
  }, 10, 6);
  assert(fallbackText.includes('DỰ BÁO THỜI TIẾT 24 GIỜ TỚI') && fallbackText.includes('°C'),
    'forecast text must still render without ctx.forecast (mock fallback)');
}

// --- 7) save: forecastHeardDay ----------------------------------------------
{
  const s = freshRadio3d();
  assert(s.forecastHeardDay === -1, 'fresh radio must have forecastHeardDay -1');
  s.forecastHeardDay = 7;
  const raw = serializeRadio(s);
  assert(raw.forecastHeardDay === 7, 'serializeRadio must save forecastHeardDay');
  const s2 = deserializeRadio(raw);
  assert(s2.forecastHeardDay === 7, 'deserializeRadio must restore forecastHeardDay');
  const sOld = deserializeRadio({ listening: false, lastSlot: 3 });
  assert(sOld.forecastHeardDay === -1, 'old save without forecastHeardDay must default to -1');
}

// --- 8) hourly block: nghe forecast +XP 1 lần/ngày --------------------------
{
  const fd = findForecastDay();
  assert(fd > 0, 'need a forecast day for the hourly-block test');
  if (fd > 0) {
    registerRadioHourly();
    const state = freshRadio3d();
    state.listening = true;
    state.lastSlot = (fd - 1) * 4; // slot 00:00 ngày fd (đang nghe từ 05:00)
    const xpCalls = [];
    const toasts = [];
    let saves = 0;
    const host = {
      radio: () => state,
      escape: () => freshEscape3d(),
      setEscape: () => {},
      alertZombies: () => {},
      herdTargets: () => [],
      zombiesNear100: () => 0,
      raining: () => false,
      zoneName: () => 'Hoàng Cầu',
      siegeTomorrow: () => siegeWillHappen(fd + 1),
      stormTomorrow: () => stormWillHappen(fd + 1),
      forecast: () => buildForecast(fd, stormWillHappen(fd), stormWillHappen(fd + 1), siegeWillHappen(fd)),
      addXp: (key, amt) => { xpCalls.push([key, amt]); },
      ensureQuest: () => ({ justExpired: false, giverName: '', spotLabel: '' }),
      pendingQuestBroadcast: () => null,
      markQuestBroadcast: () => {},
    };
    const mkCtx = (prevAbs, nowAbs, hour) => ({
      day: fd, hour, prevAbsMin: prevAbs, nowAbsMin: nowAbs,
      zoneSlug: 'hoang-cau', px: 0, pz: 0,
      countItem: (id) => (id === 'radio' ? 1 : 5),
      removeItem: () => {},
      itemName: () => undefined,
      toast: (msg) => { toasts.push(msg); },
      save: () => { saves++; },
      radio: host,
    });
    // Lần 1: 05:00 -> 06:00, slot dự báo -> nghe forecast, +10 XP.
    runHourlyCallbacks(mkCtx((fd - 1) * 1440 + 300, (fd - 1) * 1440 + 360, 6));
    assert(state.forecastHeardDay === fd, `hourly block must mark forecast heard day ${fd} (got ${state.forecastHeardDay})`);
    assert(xpCalls.length === 1 && xpCalls[0][0] === 'survival' && xpCalls[0][1] === RADIO3D.forecastXp,
      `first forecast of the day must grant +${RADIO3D.forecastXp} Survival XP once (got ${JSON.stringify(xpCalls)})`);
    assert(toasts.some((t) => t.includes('DỰ BÁO THỜI TIẾT 24 GIỜ TỚI')), 'hourly block must toast the forecast broadcast');
    assert(toasts.some((t) => t.includes('+10 XP Sinh tồn')), 'hourly block must toast the XP grant');
    assert(saves > 0, 'hourly block must save after marking forecast heard');
    // Lần 2: 17:00 -> 18:00 cùng ngày, slot dự báo -> nghe lại nhưng KHÔNG +XP nữa.
    state.lastSlot = (fd - 1) * 4 + 2; // đã qua slot 12:00
    const xpBefore2 = xpCalls.length;
    runHourlyCallbacks(mkCtx((fd - 1) * 1440 + 1020, (fd - 1) * 1440 + 1080, 18));
    assert(state.log.length > 0 && state.log[state.log.length - 1].kind === 'forecast', '18:00 slot same day must broadcast forecast again');
    assert(xpCalls.length === xpBefore2, `second forecast same day must NOT grant XP again (calls ${xpBefore2} -> ${xpCalls.length})`);
    assert(state.forecastHeardDay === fd, 'forecastHeardDay must stay on the same day after the second forecast');
  }
}

// --- 9) static wiring ---------------------------------------------------------
{
  const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
  const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
  assert(main3d.includes('forecast: (): Forecast3D => buildForecast('),
    'main3d radioHourlyHost must bind forecast() via buildForecast');
  assert(main3d.includes('stormWillHappen(state.day), stormWillHappen(state.day + 1), siegeWillHappen(state.day)'),
    'main3d forecast() must pass real storm/siege schedules');
  assert(count(main3d, 'forecast: (): Forecast3D') === 1, 'main3d must bind forecast() exactly once');
  {
    // radioHourlyHost có nhiều object lồng nhau nên không dùng [^}]*.
    const hostStart = main3d.indexOf('const radioHourlyHost');
    const hostEnd = main3d.indexOf('const zombiePopHourlyHost', hostStart);
    const hostBlock = hostStart >= 0 && hostEnd > hostStart ? main3d.slice(hostStart, hostEnd) : '';
    assert(hostBlock.includes('addXp,'), 'main3d radioHourlyHost must bind addXp');
    assert(hostBlock.includes('forecast: (): Forecast3D => buildForecast('), 'main3d radioHourlyHost must bind forecast()');
  }
  assert(autoSrc.includes("minutesToNextForecastSlot(this.h.state.gameMinutes)"),
    'autotest radio must advance to the next forecast slot');
  assert(autoSrc.includes("last.kind !== 'forecast'"), 'autotest radio must assert the newest log entry is a forecast');
  assert(autoSrc.includes('forecastHeardDay'), 'autotest radio must assert forecastHeardDay');
  assert(autoSrc.includes("deep.skills.survival.xp"), 'autotest radio must assert Survival XP from the forecast');
  assert(checkAll.includes('check_radioforecast3d.mjs'), 'check_all.mjs must register check_radioforecast3d.mjs');
}

console.log(`\nradioforecast3d: ${checks - failures}/${checks} checks passed, ${failures} failed`);
if (failures > 0) process.exit(1);
