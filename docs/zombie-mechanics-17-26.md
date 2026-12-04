# Cơ chế đặc biệt — 10 loại zombie mới (17–26)

Mỗi loại có **hành vi riêng + dấu hiệu nhận biết + cách khắc chế riêng** (luật chống
reskin trong `plan-vo-tan-roster-36.md`). Code: `src/zombie.ts` (hành vi, khiên,
giáp hướng, vẽ), `src/game.ts` (sóng xung kích, cục bùn, choáng, hút máu, vỡ ra),
`src/player.ts` (choáng), `src/audio.ts` (`playScream`, `playSlam`).

## 17. Kẻ Hút (LEECHER) — đêm 8
- **Hành vi:** chạm người chơi thì **bám** vào (thay cho cắn thường), hút **6 HP/giây**
  (tick 1s), hồi máu cho chính nó bằng lượng hút được. Hút đủ **40 HP** thì tự rớt
  ra (no). Không bám lại trong **4s**.
- **Dấu hiệu:** zombie dính trên người chơi + text đỏ `-6 HÚT MÁU` mỗi giây.
- **Khắc chế:** đánh trúng lúc đang bám là nó văng ra ngay (bất kỳ sát thương nào).
- **Code:** `v3Mode 1` = đang bám (ghi đè vị trí theo người chơi), `leechDrained`,
  `leechTickT`; trigger bám ở `Game.updateZombies` (nhánh melee); drain trả qua
  `ZombieActionResult.leechDrain` / `leechSated`.

## 18. Kẻ Quật (SLAMMER) — đêm 9
- **Hành vi:** tới gần người chơi (**<160**, có LOS) + hết hồi chiêu (**6s**) thì
  giơ tay **0,5s** (đứng yên), rồi đập xuống tạo **sóng xung kích**: vòng tròn nở
  từ 30 tới **260**, tốc **320 u/s**, sát thương **22** (đã scale theo độ khó đêm)
  + hất văng khi vành (±24) chạm người chơi, chỉ trúng 1 lần/sóng.
- **Dấu hiệu:** vòng đỏ nhấp nháy dưới chân lúc giơ tay, nở dần; sóng 2 vành đỏ cam.
- **Khắc chế:** chạy xa lúc báo trước; lướt (dash) xuyên sóng lúc vành tới;
  đang trên ghe/xuồng (`player.inSkiff`) thì sóng trượt qua.
- **Code:** `v3Mode 1` = đang giơ tay; `ZombieActionResult.slamWave`;
  `Game.shockwaves` (update + render riêng, gần `thrownProjectiles`).

## 19. Kẻ Mù (BLINDER) — đêm 9
- **Hành vi:** phun bùn từ xa (**130–420**, có LOS), hồi chiêu **4s**. Cục bùn bay
  vòng cung **0,7s** tới chỗ người chơi đứng lúc phun; chạm đất: người chơi trong
  **80** thì **mờ mắt 2,5s**.
- **Dấu hiệu:** overlay bùn nâu toàn màn hình (viền tối + vết loang 4 góc) +
  ngắm rung mạnh + text `MẮT DÍNH BÙN!`.
- **Khắc chế:** né cục bùn lúc nó bay tới (đứng xa điểm rơi); giết nhanh trước
  khi nó phun. Đêm **tắt mắt** (đã có từ đợt redraw — `eyes` rỗng, giữ nguyên).
- **Code:** `spitCooldown` tái dùng; `ZombieActionResult.blinderTargets`;
  `Game.mudGlobs` + `blindTimer` (tick + overlay vẽ trước `presentScene`).
  **Giữ khoảng cách:** `forwardWeight 0,22` KHÔNG giảm tốc độ thật (moveDir
  được normalize lại — chỉ đổi cân bằng với lực tách), nên khi đã vào tầm phun
  (130–420, có LOS) thì giảm trực tiếp `speedMultiplier *= 0,2` để nó dừng
  lại ngắm. Không làm vậy thì nó lao vào sát trong 2s, chưa kịp phun (hồi
  chiêu 2,2s, tầm tối thiểu 130) đã tới sát rồi không bao giờ phun được
  (phát hiện qua probe 2026-12-04).

## 20. Kẻ Gào (SCREAMER) — đêm 10
- **Hành vi:** thấy người chơi (**<420**, có LOS) + hết hồi chiêu (**7s**) thì hít
  hơi **0,6s** (đứng yên), rồi gào: **choáng người chơi 1s** (không di chuyển/bắn/
  dash) + zombie trong **320** quanh nó được tăng tốc **+35% trong 4s**.
- **Dấu hiệu:** tiếng gào (`playScream`: sawtooth cao quét xuống) + shockwave +
  rung màn hình + text `CHOÁNG!`.
- **Khắc chế:** bắn trúng lúc đang hít hơi thì ngắt được tiếng gào.
- **Code:** `v3Mode 1` = đang hít hơi (ngắt trong `takeDamage`);
  `ZombieActionResult.scream`; `Player.stunTimer` (chặn `move`/`shoot`/
  `triggerDash`); `Zombie.rageTimer` (Game áp ×1,35 như `slowTimer`).

## 21. Kẻ Hồi (MENDER) — đêm 10
- **Hành vi:** đứng sau, hồi **8% máu tối đa/giây** cho zombie trong vòng **130**
  (không tự hồi mình). Đứng xa như SPITTER/SUMMONER/THROWER (`forwardWeight 0,22`).
- **Dấu hiệu:** vòng hồi máu xanh lá + dấu thập đã có sẵn (hệ aura `healer`).
- **Khắc chế:** ưu tiên diệt trước — thấy bầy khó chết thì tìm nó mà giết đầu.
- **Code:** constructor set `healer = true` (không cộng HP như cờ ngẫu nhiên);
  aura chạy sẵn ở `game.ts`; `getDisplayName` trả tên loại trước cờ.

## 22. Kẻ Khiên (SHIELDER) — đêm 12
- **Hành vi:** khiên bùn **120 HP** phía trước. Đạn/đòn có hướng từ phía trước
  (góc lệch so với hướng zombie **> 120°**) bị khiên chặn: khiên trừ đúng lượng
  sát thương, zombie không mất máu; phần vượt quá khiên thì xuyên vào zombie.
  Khiên vỡ thì mất hẳn, không hồi lại.
- **Dấu hiệu:** khiên bùn vẽ trước mặt + nứt khi HP khiên < 50%; chặn thì tia
  lửa + text `KHÔNG XUYÊN` (throttle 0,8s); vỡ thì text `VỠ KHIÊN!` + âm vỡ.
- **Khắc chế:** vòng sang hông/sau; lựu/đạn nổ và đạn xuyên (railgun) **bỏ qua**
  khiên; DoT/lửa (không có hướng) cũng bỏ qua.
- **Code:** `shieldHp`/`shieldMax`/`shieldBreakFx`/`shieldBlockFx`/
  `shieldBlockTextT`; `takeDamage(..., opts?: { bypassShield })` — truyền từ
  `triggerExplosion` và `fireRailgunBeam`. Quy ước hướng: `hitAngle` = hướng bay
  của đòn; lệch ≈ π = đánh trực diện.

## 23. Kẻ Trống (DRUMMER) — đêm 12
- **Hành vi:** đánh trống, zombie trong vòng **180** chạy nhanh hơn **35%**
  (hướng về người chơi), tiếng trống 0,5s khi trong 700.
- **Dấu hiệu:** trống vẽ trên người + vòng cam 180 đã có sẵn (hệ aura `drummer`).
- **Khắc chế:** nghe tiếng trống thì lần theo mà giết nó trước.
- **Code:** constructor set `drummer = true` (không cộng HP như cờ ngẫu nhiên);
  aura chạy sẵn ở `game.ts`; `getDisplayName` trả tên loại trước cờ.

## 24. Kẻ Giả (MIMIC) — đêm 14
- **Hành vi:** đứng yên **giả làm thùng gỗ**. Người chơi tới **<130** hoặc bị bắn
  trúng thì lộ hình và tấn công như zombie thường.
- **Dấu hiệu:** chỉ thấy thùng gỗ (không thanh máu, không sprite zombie) — 2 khe
  mắt phát sáng `#eaffb0` nhấp nháy nhẹ trên thân thùng; lộ hình thì text
  `KẺ GIẢ LỘ HÌNH!` + âm vỡ + hạt.
- **Khắc chế:** để ý thùng có khe mắt phát sáng; bắn thử từ xa.
- **Không làm:** ngụy trang thành dân làng (chỉ làm thùng) — giả dân gây nhầm lẫn
  với NPC thật, người chơi có thể bắn nhầm dân làng.
- **Không có affix** (đã chốt, giữ nguyên).
- **Code:** `disguised` (constructor `true`), `mimicRevealFx`; `render()` vẽ
  thùng + return sớm khi đang ngụy trang; `takeDamage` lộ hình khi bị bắn.

## 25. Kẻ Phình (BLOATER) — đêm 11
- **Hành vi:** khi chết thì **vỡ ra 2–3 Kẻ Lết con** (WALKER, scale 0,85) ngay tại
  chỗ, có `emergeTimer` 0,5s. Tôn trọng cap **180** zombie.
- **Dấu hiệu:** splash nước + text `VỠ RA!`.
- **Khắc chế:** bắn từ xa, đừng để nó vỡ sát tường (Kẻ Lết con kẹt trong tường
  vẫn đánh được người chơi).
- **Code:** `Game.onZombieKilled` — `spawnWalkerNear` (mới, `spawner.ts`);
  `splitDone` chống gọi 2 lần (hàm này có thể bị gọi lặp từ nhiều nguồn sát thương).

## 26. Kẻ Giáp (SHELLBACK) — đêm 13
- **Hành vi:** mai cứng trước/sườn chỉ chịu **×0,35** sát thương; khe hở sau lưng
  (góc lệch **< 60°** so với hướng zombie) chịu **×2**.
- **Dấu hiệu:** điểm yếu sau lưng vẽ đốm vàng `#ffd27a` nhấp nháy (local -x sau
  flip); đánh trúng sau lưng lần đầu thì text `ĐIỂM YẾU!`. Đặt ở nửa sau thân
  (`radius*0,55`, không ở mép ngoài) + viền tối `#2a1c10` để nổi trên mọi nền.
  **Bẫy thứ tự vẽ:** dấu hiệu vẽ trên thân phải đặt SAU `renderRelic` trong
  `Zombie.render()` — relic (đồ zombie mặc khi chết đuối) vẽ sau sprite và đè
  lên vùng giữa thân. Màn test còn bị tint băng (`freezeTimer=1` để giữ khung)
  đè thêm 0,5 alpha + `animClock` kẹt ở 0,6 (alpha ~0,49) nên dấu hiệu khó thấy
  trên màn test — kiểm chứng bằng render cô lập + game thật (alpha nhấp tới 1,0,
  không bị đóng băng) mới là chuẩn.
- **Khắc chế:** vòng ra sau mà bắn; DoT/lửa (không có hướng) bỏ qua giáp.
- **Code:** `takeDamage` — nhân hệ số theo `hitDiff` (chuẩn hóa về [-π, π]);
  `weakHitFx`/`weakPointShown` (text 1 lần/con). Quy ước hướng: `hitAngle` =
  hướng bay của đòn; lệch ≈ 0 = đánh từ sau lưng.

## Mẫu chung cho roster 27–36
1. Thêm field trạng thái vào `Zombie` + khởi tạo trong constructor theo loại.
2. Hành vi mới đi qua `Zombie.update()` → trả `ZombieActionResult`, Game tiêu thụ
   trong `updateZombies` (theo mẫu SPITTER/THROWER/GRABBER/CHARGER).
3. Buff/debuff tốc độ phải đi qua Game (`speedMultiplier` reset cuối `update()`).
   **Bẫy:** `forwardWeight` trong `Zombie.update()` KHÔNG giảm tốc độ thật —
   `moveDir` được normalize lại sau đó (chỉ đổi cân bằng với lực tách). Muốn
   zombie ranged đứng lại ngắm thì nhân trực tiếp `speedMultiplier` trong
   `update()` (xem BLINDER).
4. Mọi cơ chế phải có: dấu hiệu nhận biết (vẽ/text/âm) + cách khắc chế ghi trong
   `description` (codex tự đọc `ZOMBIE_DEFINITIONS[type].description`).
5. Không đổi chỉ số gốc loại cũ; không đổi affix; đêm mở khóa trong
   `VO_TAN_UNLOCK` (`src/spawner.ts`).
