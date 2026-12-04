# Cơ chế đặc biệt — 10 loại zombie mới (27–36)

Mỗi loại có **hành vi riêng + dấu hiệu nhận biết + cách khắc chế riêng** (luật chống
reskin trong `plan-vo-tan-roster-36.md`). Code: `src/zombie.ts` (hành vi, khiên,
giáp hướng, vẽ), `src/game.ts` (sóng xung kích, hố bẫy, sương mù, dâng nước,
hút đèn, SỢ), `src/spawner.ts` (luật spawn trùm mini), `src/villagers.ts`
(dân kẹt hố bẫy), `src/meta.ts` + `src/types.ts` (số lần giết Vua Nước Đen).
Probe: `docs/art_tests/zombie-mech3/probe3.cjs` (11 test, log
`docs/art_tests/zombie-mech3/probe3.log`).

## 27. Kẻ Tái (REGROWER) — đêm 14
- **Hành vi:** bị thương thì hồi **6% máu tối đa/giây trong 4s** (tick 1s),
  chỉ hồi khi vừa bị đánh — không tự hồi nếu không bị đánh.
- **Dấu hiệu:** dấu thập xanh lá nhấp nháy trên ngực + 2 đốm thịt non ở vai
  lúc đang hồi; text `+X THỊT MỌC` mỗi giây.
- **Khắc chế:** dồn sát thương giết dứt trong một đợt; đánh nhấp nhả là nó
  hồi đầy.
- **Code:** `regrowTimer`/`regrowTickT` (set 4s trong `takeDamage` khi còn
  sống); hồi trong `Zombie.update()` → `ZombieActionResult.regrowHeal`,
  Game hiện text.

## 28. Bóng Sương (MISTLING) — đêm 15
- **Hành vi:** nửa trong suốt (alpha 0,55) — đạn thường chỉ có **50% trúng**
  (né qua). Đèn pin/đèn lồng/lửa trại rọi vào (`isZombieLit`) thì hiện rõ
  (alpha 1,0) và mất né trong **3s**; lúc nó tấn công cũng hiện rõ 3s.
- **Dấu hiệu:** thân mờ, mắt đêm nhạt `#bdeef7`; trúng đạn né thì text `NÉ!`.
- **Khắc chế:** đèn pin rọi vào rồi bắn.
- **Code:** `mistRevealedT` (update theo `opts.inLight` + `attackAnimTimer`);
  `Zombie.shouldDodgeBullet()` — Game gọi trong vòng lặp đạn, trước
  `takeDamage`. Không nhận affix. Tái dùng cơ chế sợ sáng của WISP
  (`isZombieLit`, `opts.inLight`).

## 29. Kẻ Bùn (MUDDY) — đêm 16
- **Hành vi:** đạn thường chỉ gây **50%** sát thương (bùn nhão hấp thụ);
  sát thương lửa **×2** (lửa làm bùn khô cứng rồi vỡ).
- **Dấu hiệu:** thân bùn nhão nâu; trúng lửa thì cháy như thường (tint lửa).
- **Khắc chế:** súng phun lửa / đạn lửa / lựu cháy / vùng lửa / dot lửa.
- **Code:** `takeDamage(..., opts?: { element?: 'fire' | 'physical' })` —
  đạn (`b.isFlame`), dot lửa, vùng lửa, lửa hóa học truyền `element:
  'fire'`; còn lại mặc định vật lý (×0,5).

## 30. Kẻ Bẫy (TRAPPER) — đêm 16
- **Hành vi:** cứ **7s** đào 1 hố bùn ngụy trang tại chỗ (tối đa **3 hố** cùng
  lúc, hố sống 20s); người chơi hoặc dân bước vào bị **kẹt 2 giây** (không
  di chuyển), hố biến mất sau khi bẫy được 1 người.
- **Dấu hiệu:** mảng đất sậm màu hơn xung quanh + viền vàng nhạt nhấp nháy +
  dấu `!`; chó Mực trong 220 thì sủa báo trước (8s/lần):
  `Gâu gâu! Có hố bẫy bùn ngụy trang!…`.
- **Khắc chế:** để ý mặt đất sậm màu, cho chó đi trước.
- **Code:** `Zombie.update()` → `ZombieActionResult.trapperPit`;
  `Game.trapperPits` + `Game.updateTrapperPits()` (người: `player.stunTimer
  = 2`; dân: `Villager.trapT = 2`, `updateVillagers` đứng yên khi `trapT >
  0`); vẽ hố ở render gần `mudPits` (Kẻ Chui chỉ làm chậm, khác hẳn).

## 31. Trùm Bùn (MUD TYRANT) — trùm mini, đêm 5
- **Hành vi:** tới gần (**<220**, có LOS) + hết hồi chiêu (**8s**) thì giơ
  tay bùn **0,8s** (đứng yên), rồi quật xuống tạo **sóng xung kích lớn**:
  vòng tròn nở từ 30 tới **340**, tốc **320 u/s**, sát thương **40** (đã
  scale theo độ khó đêm) + hất văng khi vành chạm người chơi, chỉ trúng
  1 lần/sóng.
- **Dấu hiệu:** vòng đỏ nhấp nháy dưới chân lúc giơ tay, nở dần (to gấp đôi
  Kẻ Quật); sóng 2 vành đỏ cam.
- **Khắc chế:** chạy xa lúc báo trước; lướt (dash) xuyên sóng lúc vành tới;
  đang trên ghe/xuồng (`player.inSkiff`) thì sóng trượt qua.
- **Code:** `v3Mode 1` = đang giơ tay; `ZombieActionResult.miniSlamWave`;
  `Shockwave.maxRadius` (mặc định 260, Trùm Bùn 340);
  `Game.shockwaves` dùng chung với Kẻ Quật.

## 32. Bà Đồng Sông (RIVER WITCH) — trùm mini, đêm 10
- **Hành vi:** bay lơ lửng trên nước (bob ±2, giữ anchor (64,122)), giữ
  khoảng cách như ranged; gọi **sương mù dày** (tầm nhìn đêm **×0,55** khi
  nó còn sống) + cứ **9s gọi 2 Kẻ Lết con** (tối đa 6 con còn sống/trùm);
  **mỗi con bầy nhỏ chết làm nó yếu đi 5% máu tối đa**.
- **Dấu hiệu:** sương mù dày bất thường + text banner lúc nó tới; bầy nhỏ
  chết thì text `BÀ ĐỒNG YẾU ĐI!`.
- **Khắc chế:** giết bầy nhỏ trước để nó yếu đi rồi mới đánh nó.
- **Code:** summon qua `ZombieActionResult.summonMinions` (Game sinh bằng
  `spawner.spawnZombieNear`, gán `summonedBy`); `Game.witchFogOn` →
  `applyNightLightMult()` (chỉ gọi khi đổi trạng thái); yếu đi trong
  `Game.onZombieKilled` (minion có `summonedBy` là witch).

## 33. Cá Sấu Chìm (DROWNED CROC) — trùm mini, đêm 15
- **Hành vi:** thấy người chơi (**120–420**, có LOS) + hết hồi chiêu (**6s**)
  thì há miệng **0,7s** (đứng yên), rồi **lao đớp tốc ×3,2 trong 0,8s**.
  Da dày: sát thương thường **×0,6**; lúc há miệng (windup) thì hở bụng
  chịu **×2**.
- **Dấu hiệu:** đốm vàng nhấp nháy ở bụng dưới lúc windup (điểm yếu); pose
  roar lúc há miệng.
- **Khắc chế:** bắn vào bụng lúc nó há miệng; né sang bên lúc nó lao.
- **Code:** `v3Mode 1` = windup, `v3Mode 2` = lao đớp (`chargeDir` như
  CHARGER); hệ số trong `takeDamage` theo `v3Mode`.

## 34. Kẻ Khổng Lồ (GIANT) — trùm mini, đêm 20
- **Hành vi:** cao gấp đôi, bước chậm (tốc 55), **mỗi bước (0,9s) rung màn
  hình** + tiếng bước nặng; **phá tường rào bằng tay không (×3 sát thương
  công trình**, như BOSS).
- **Dấu hiệu:** rung màn hình đều nhịp khi nó tới gần; thân 128 world.
- **Khắc chế:** kìm chân bằng bẫy rồi tập trung lửa — đừng để nó tới sát tường.
- **Code:** `giantStepT` trong `Zombie.update()` → `ZombieActionResult.
  giantStep`; Game `addShake(3)` + `playStep` + đếm `Game.giantSteps`
  (để probe đếm); hệ số phá rào trong nhánh barricade của `updateZombies`;
  kháng hất văng 0,25.

## 35. Ma Nữ Sông (WAILING MAIDEN) — trùm mini, đêm 25
- **Hành vi:** thấy người chơi (**<500**, có LOS) + hết hồi chiêu (**10s**)
  thì **khóc 2,5s (đứng yên)** rồi gọi **2 Bóng Sương**; trong lúc khóc
  **SỢ tăng +14/giây** (dùng hệ `fear` có sẵn).
- **Dấu hiệu:** 2 vòng sóng âm nở ra từ người nó lúc khóc + text
  `TIẾNG KHÓC MA NỮ!` + âm gào.
- **Khắc chế:** lúc nó khóc thì đứng yên — đó là lúc áp sát an toàn nhất,
  đánh xong lùi ra trước khi nó khóc tiếp.
- **Code:** `v3Mode 1` = đang khóc; `ZombieActionResult.maidenWail` (mỗi
  khung, Game cộng SỢ) + `maidenWailStart` (1 lần, text/âm) +
  `summonMinions` (2 MISTLING).

## 36. Vua Nước Đen (BLACKWATER KING) — trùm cuối vô tận, đêm 10/20/30…
- **Hành vi:** xuất hiện **mỗi 10 đêm 1 lần**, mỗi lần mạnh hơn theo số lần
  đã giết (**+50% máu, +15% sát thương/lần**, lưu vĩnh viễn ở
  `meta.blackwaterKingKills`). Đổi chiêu theo **chu kỳ 8s/pha**: 0 **dâng
  nước** (mực nước +0,12 `floodBoost`, người chơi chậm lại theo độ sâu)
  → 1 **gọi bầy** (2 Kẻ Lết + 1 Kẻ Phun) → 2 **hút đèn** (đèn pin/đèn lồng
  tắt **6s**, tầm nhìn đêm ×0,25). Đổi pha thì pose phase 0,6s.
- **Dấu hiệu:** banner lúc hút đèn; nước dâng thấy rõ; pose phase lúc đổi chiêu.
- **Khắc chế:** giết bầy nó gọi trước; lúc hút đèn thì lùi về gần lửa trại/
  đèn lồng (vẫn sáng yếu) hoặc chịu đựng 6s; dồn sát thương lúc nó ở pha
  dâng nước (không gọi bầy, không hút đèn).
- **Code:** `v3Mode` = pha (0/1/2), `v3Timer` = 8s/pha, `kingPhaseT` =
  0,6s pose; `ZombieActionResult.kingFlood` (mỗi khung ở pha 0, Game
  cộng/trừ `delta.floodBoost` 0,12) / `kingLightsOut` (Game set
  `lightsOutT = 6` → `applyNightLightMult()` ×0,25, `isZombieLit` bỏ qua
  đèn lồng/lửa trại lúc tắt đèn) / `summonMinions`; `kingPower` (spawner
  set lúc sinh); giết trong `Game.onZombieKilled`: `blackwaterKingKills++`
  + `meta.save()` + **+80 Hồn** (cộng với 20 Hồn boss cơ số) + trả
  floodBoost nếu đang dâng nước.

## Luật spawn trùm mini (quyết định đợt này)
- **Trùm mini 31–35 THAY BOSS đêm đó** (1 boss/đêm, không vỡ pacing slot
  boss, folk conversion chỉ áp cho type BOSS, `getActiveBoss` không đổi):
  đêm 5 Trùm Bùn, 10 Bà Đồng Sông, 15 Cá Sấu Chìm, 20 Kẻ Khổng Lồ, 25 Ma
  Nữ Sông. Đêm 5/25 bình thường không có boss thì trùm mini trở thành
  boss đêm đó (`nightBossPending = true`).
- **Vua Nước Đen (36) xuất hiện THÊM (boss thứ 2) đêm %10**, slot riêng
  (spawn khi quái còn lại ≤35% thay vì 65%, để 2 boss không dồn 1 lúc):
  đêm 10 = Bà Đồng Sông + Vua, đêm 20 = Kẻ Khổng Lồ + Vua, đêm 30/40… =
  OVERLORD + Vua. Lý do chọn thêm thay vì thay: Vua là trùm cuối vô tận,
  đêm %10 đã là "đêm hội ma" (quái gấp đôi) nên thêm 1 boss hợp nhịp;
  OVERLORD (Mẹ Nước Đen) không bị xóa khỏi đêm nào không có trùm mini mốc.
- Chỉ chế độ **vô tận** (`this.endless`); truyện giữ roster + luật boss cũ.
- Code: `miniBossForNight()` trong `src/spawner.ts`; Game set
  `spawner.miniBossType` / `extraBossType` / `kingKills` lúc chập tối
  (`updateDeltaCycle`, trước `startNextWave`); spawner spawn trùm mini qua
  nhánh boss (cùng hệ số boss, không affix); Vua scale thêm theo
  `kingKills`. Nhạc BOSS cũng bật khi trùm mini còn sống.
- Probe kiểm chứng đêm 5/10/15/20/25/30: `miniBossForNight` trả đúng map
  (5 MUD_TYRANT, 10 RIVER_WITCH, 15 DROWNED_CROC, 20 GIANT, 25
  WAILING_MAIDEN, 30/40 null) + đêm %10 có Vua thêm; trong game, trùm
  mini spawn qua slot boss đã kiểm bằng `debugSpawnZombie` (cơ chế) —
  chạy đêm thật 5→30 để thấy slot boss còn cần user chạy live (probe chỉ
  tới mapping + cơ chế).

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
   `VO_TAN_UNLOCK` (`src/spawner.ts`); trùm mini không qua pool này.
6. Trùm mini dùng sheet bossV3 128×128 (8×21, H3) như BOSS — frame index có
   nhánh riêng theo `v3Mode` (windup → roar, lao → attack2, đổi pha → phase,
   die 8 khung/1,0s); mắt đêm lấy từ `points.eyes` (hướng S) trong JSON từng
   sheet, `top` = `hitbox.y`; **dấu hiệu trên thân vẽ SAU `renderRelic`** trong
   `Zombie.render()` (bẫy của SHELLBACK).
7. Tên file Vua Nước Đen có dấu gạch dưới: `zom_blackwater_king.png/.json`
   (không phải `zom_blackwaterking`).
