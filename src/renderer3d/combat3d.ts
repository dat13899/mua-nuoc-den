// Combat 3D (S10b — bước con thứ hai của S10 Sim context).
// Thuần (không THREE/DOM, không Math.random mặc định ngoài roll
// game — rng bơm từ ngoài cho bite để node-check stub được):
// performAttack / damageZombie / alertZombies / throwMolotov +
// bite roll trong vòng zombie, dời nguyên vẹn từ main3d.ts.
// Mọi thứ thuộc về thế giới game (state, zombie, inventory,
// spoil/radio/quần áo, render/sfx) đi qua CombatHost — module
// không import main3d, main3d giữ 1 instance `combat` + host nối
// vào state, call site đổi sang combat.alert/damage/attack/
// throwMolotov/resolveBite.
import { applyZombieHit, BODY_PART_NAME3D, WOUND_NAME3D, type Medical3DState } from './medical3d';
import { CLOTHING3D, damageClothingItem, resolveClothingBlock, type ClothingWorn } from './clothing3d';
import { biteDamageWithVest } from './hidecraft3d';
import { isAttackFromBehind3d, meleeDamageWithBackstab3d } from './stealth3d';
import { stormHearingRadius } from './siege3d';
import { jamChancePerShot } from './reload3d';
import type { SkillKey } from './survival3d';

/** Zombie tối thiểu combat cần — Zombie3D trong main3d.ts thỏa
 *  interface này (structural typing), module không import main3d. */
export interface CombatZombie {
  x: number; z: number; vx: number; vz: number;
  hp: number; alive: boolean; hitFlash: number;
  scale: number; kind: string; atkCd: number;
  fromMeta?: boolean; metaCell?: string;
}

/** Định nghĩa vũ khí tối thiểu combat cần — ItemDef trong
 *  main3d.ts thỏa interface này. */
export interface CombatWeaponDef {
  id: string; melee?: boolean; cd?: number; range?: number; dmg?: number;
  noise?: number; ammoId?: string; pellets?: number; spread?: number;
  /** Đợt 15 — băng đạn: có magSize = súng nạp đạn qua băng (xem
   *  reload3d.ts); không có = bắn trừ thẳng túi như cũ (cung gỗ). */
  magSize?: number; wearPerShot?: number;
}

/** Trạng thái băng đạn combat đọc/ghi qua host (reload3d.ts). */
export interface CombatGunMag {
  ammo: number; jammed: boolean; condition: number;
}

/** Những gì combat cần từ thế giới game. Getter phải đọc state
 *  sống lúc gọi (host tạo 1 lần ở boot, gọi xuyên suốt ván chơi). */
export interface CombatHost {
  // --- player + state (đọc/ghi sống)
  player(): { x: number; z: number; yaw: number };
  playerFloor(): number;
  isDriving(): boolean;
  isDead(): boolean;
  getAtkCd(): number; setAtkCd(v: number): void;
  getStamina(): number; setStamina(v: number): void;
  getMeleeMult(): number;
  getPanicAimMult(): number;
  getHp(): number; setHp(v: number): void;
  setBleeding(v: boolean): void;
  setHurtTimer(v: number): void;
  setSlashTimer(v: number): void;
  setMuzzleTimer(v: number): void;
  getEquipped(): CombatWeaponDef | null;
  itemName(id: string): string;
  meleeLevel(): number; aimingLevel(): number;
  /** Đợt 15 — băng đạn: trạng thái băng của súng đang cầm (null khi
   *  không phải súng có băng), đang nạp đạn không, roll kẹt. */
  getEquippedMag(): CombatGunMag | null;
  setEquippedMag(m: CombatGunMag): void;
  isReloading(): boolean;
  rollJam(chance: number): boolean;
  floorY(): number;
  zombies(): CombatZombie[];
  // --- inventory (wrapper S10a)
  countItem(id: string): number;
  removeItem(id: string, qty: number): boolean;
  // --- world
  blockedAt(x: number, z: number): boolean; // hitBuildingFast (false khi chưa có map)
  hitAnimalNear(x: number, z: number, r: number, dmg: number, day: number): string | null;
  animalName(kind: string): string;
  day(): number;
  spawnFirePool(x: number, z: number, r: number, dur: number): void;
  // --- noise
  emitNoise(x: number, z: number, r: number): void;
  stormToday(): boolean;
  loudNoiseCount(): number;
  recordLoudNoise(x: number, z: number, r: number): void;
  noiseEvent(x: number, z: number, radius: number): void;
  // --- render / sfx (ở lại main3d, gọi qua host)
  spawnBlood(x: number, z: number, count: number): void;
  spawnTracer(ax: number, az: number, bx: number, bz: number): void;
  showSlashArc(x: number, y: number, z: number, yaw: number): void;
  showMuzzle(x: number, y: number, z: number, intensity: number): void;
  playSwing(): void; playGunshot(shotgun: boolean): void; playHitThud(): void; playHurt(): void;
  /** Đợt 17 — jamsignal: 2 tiếng "cạch-cạch" khi súng vừa kẹt. */
  playJamClick(): void;
  addXp(key: SkillKey, amt: number): void;
  toast(msg: string): void;
  syncHud(): void;
  // --- side effect khi zombie chết / bị cắn
  onZombieKilled(zb: CombatZombie): void; // kills++, noteKill meta, xác lục, syncHud
  med(): Medical3DState;
  worn(): ClothingWorn;
  nowAbsMin(): number;
  onClothingBroke(itemId: string): void; // removeItem + refreshPlayerClothing
  onHpZero(): void; // triggerGameOver('Bị zombie cắn tử vong')
}

export class Combat3D {
  constructor(private readonly host: CombatHost) {}

  /** Một tiếng động vang lên: zombie trong bán kính nghe được
   *  chuyển sang điều tra điểm phát tiếng (AI sâu — xem
   *  zombieAi3d.ts). Các điểm phát tiếng (súng, molotov, cận
   *  chiến, NPC bắn) đều gọi hàm này.
   *  loop7-siege: trong siêu bão, gió + mưa át tiếng nên bán kính
   *  nghe giảm một nửa (stormHearingRadius) — trừ tiếng gọi bầy
   *  công thành (ignoreStorm=true: bầy đã kéo về thì không bị bão
   *  làm lạc). */
  alert(x: number, z: number, radius: number, ignoreStorm = false): void {
    const h = this.host;
    const r = !ignoreStorm && h.stormToday() ? stormHearingRadius(radius) : radius;
    // S9: tiếng động lớn (≥60m: súng, còi báo động, trực thăng)
    // kéo cả meta di cư về phía đó theo giờ — ghi lại cho
    // runHourlyTick.
    if (r >= 60 && h.loudNoiseCount() < 8) h.recordLoudNoise(x, z, r);
    h.emitNoise(x, z, r);
  }

  damage(zb: CombatZombie, dmg: number, kx: number, kz: number): void {
    zb.hp -= dmg; zb.hitFlash = 0.14; zb.x += kx; zb.z += kz;
    this.host.spawnBlood(zb.x, zb.z, 5);
    if (zb.hp <= 0) {
      zb.alive = false;
      this.host.onZombieKilled(zb);
    }
  }

  /** Đánh: cận chiến (hoặc xô đẩy Space) / bắn súng. Giữ nguyên
   *  y hệt logic cũ trong main3d.ts: cd/tầm/dmg theo vũ khí,
   *  thể lực, đánh lén sau lưng ×1.6 (không áp cho xô đẩy),
   *  XP cận chiến/ngắm/bắn hạ thú, tiếng động theo vũ khí. */
  attack(shoveOnly = false): void {
    const h = this.host;
    if (h.isDead() || h.getAtkCd() > 0 || h.isDriving()) return;
    const w = !shoveOnly ? h.getEquipped() : null;
    const p = h.player();
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);

    if (shoveOnly || !w || w.melee) {
      const cd = shoveOnly ? 0.36 : (w?.cd ?? 0.38);
      const range = shoveOnly ? 2.6 : (w?.range ?? 2.4);
      const dmg = shoveOnly ? 8 : (w?.dmg ?? 16);
      if (h.getStamina() < 5) return h.toast('Hết thể lực!');
      h.setAtkCd(cd);
      h.setStamina(Math.max(0, h.getStamina() - (shoveOnly ? 5 : 8)));
      h.playSwing();
      h.setSlashTimer(0.13);
      h.showSlashArc(p.x, 1.08 + h.floorY(), p.z, -p.yaw + Math.PI * 0.5);
      let hit = false;
      for (const zb of h.zombies()) {
        // PILLAR A4: chém/đẩy chỉ trúng zombie cùng tầng — zombie
        // đều ở tầng trệt, đứng tầng trên không chém xuyên sàn được.
        if (!zb.alive || h.playerFloor() !== 0) continue;
        const dx = zb.x - p.x, dz = zb.z - p.z, dist = Math.hypot(dx, dz);
        if (dist > range + zb.scale * 0.4) continue;
        if ((dx * fx + dz * fz) / (dist || 1) > 0.25) {
          const kb = shoveOnly ? 2.4 : 1.1;
          const sk = 1 + (h.meleeLevel() - 1) * 0.1;
          // Pillar A1: đánh lén sau lưng ×1.6 (hướng mặt zombie lấy
          // từ vận tốc; zombie đứng yên thì không tính sau lưng).
          // dx/dz ở đây là vector người chơi → zombie nên phải đảo
          // dấu mới thành vector zombie → người chơi.
          // Không áp cho xô đẩy (shoveOnly chỉ hất văng, dmg cố định).
          const fromBehind = !shoveOnly && isAttackFromBehind3d(zb.vx, zb.vz, -dx, -dz);
          const baseDmg = Math.round(dmg * h.getMeleeMult() * sk);
          const finalDmg = fromBehind ? meleeDamageWithBackstab3d(baseDmg, true) : baseDmg;
          this.damage(zb, finalDmg, (dx / (dist || 1)) * kb, (dz / (dist || 1)) * kb);
          if (fromBehind) h.toast('🗡️ Đánh lén sau lưng ×1.6!');
          h.addXp('melee', shoveOnly ? 4 : 14);
          hit = true;
        }
      }
      if (hit) h.playHitThud();
      // loop6-animals: a kill leaves a carcass — meat goes in the
      // bag only after [E] butchering (2D: the corpse appears where
      // the animal dies), never straight from the swing.
      // PILLAR A4: thú cũng ở tầng trệt — đứng tầng trên không hạ
      // được thú dưới đất.
      const hunted = h.playerFloor() === 0 ? h.hitAnimalNear(p.x + fx * 2.0, p.z + fz * 2.0, 2.8, dmg, h.day()) : null;
      if (hunted) { h.addXp('survival', 25); h.toast(`🎯 Đã hạ ${h.animalName(hunted)}! Đứng gần xác bấm [E] để xẻ thịt.`); }
      this.alert(p.x, p.z, w?.noise ?? 6);
    } else {
      // Đợt 15 — băng đạn (reload3d.ts): súng có băng (magSize) bắn
      // từ đạn đã nạp, không trừ thẳng túi; đang nạp đạn thì không
      // bắn; súng kẹt thì không bắn cho tới khi gỡ kẹt bằng [R].
      // Cung gỗ (không có băng) giữ hành vi cũ: trừ tên trực tiếp.
      const mag = w.magSize !== undefined ? h.getEquippedMag() : null;
      if (mag) {
        if (h.isReloading()) return;
        if (mag.jammed) return h.toast('🔧 Súng bị kẹt! Bấm [R] để gỡ kẹt.');
        if (mag.ammo <= 0) return h.toast('Hết đạn trong băng — [R] nạp đạn');
      } else {
        if (w.ammoId && h.countItem(w.ammoId) <= 0) return h.toast(`Hết ${h.itemName(w.ammoId)}! Mở túi [I] đổi vũ khí.`);
        if (w.ammoId) h.removeItem(w.ammoId, 1);
      }
      h.setAtkCd(w.cd ?? 0.3);
      // loop9-hidecraft: cung gỗ bắn im lặng — không tiếng súng,
      // không chớp nòng (chỉ tiếng vút dây), zombie không nghe thấy
      // từ xa.
      if (w.id === 'bow') h.playSwing();
      else h.playGunshot(w.id === 'shotgun');
      if (w.id !== 'bow') {
        h.setMuzzleTimer(0.06);
        h.showMuzzle(p.x + fx * 1.1, 1.4, p.z + fz * 1.1, w.id === 'shotgun' ? 22 : 12);
      }
      this.alert(p.x, p.z, w.noise ?? 50);
      // loop6-animals: a gunshot is a loud noise — sleeping animals
      // within earshot wake and flee (consumed by worldMgr.update
      // this frame, then cleared).
      h.noiseEvent(p.x, p.z, w.noise ?? 50);

      for (let pi = 0; pi < (w.pellets ?? 1); pi++) {
        const ang = p.yaw + (Math.random() - 0.5) * (w.spread ?? 0.04);
        const dx = Math.sin(ang), dz = Math.cos(ang);
        let hitDist = w.range ?? 30;
        let hitZb: CombatZombie | null = null;
        for (let t = 1.2; t < hitDist; t += 1.2) {
          if (h.blockedAt(p.x + dx * t, p.z + dz * t)) { hitDist = t; break; }
        }
        for (const zb of h.zombies()) {
          if (!zb.alive) continue;
          const rx = zb.x - p.x, rz = zb.z - p.z, proj = rx * dx + rz * dz;
          if (proj < 0.4 || proj > hitDist) continue;
          if (Math.abs(rx * dz - rz * dx) < 0.65 * zb.scale) { hitDist = proj; hitZb = zb; }
        }
        h.spawnTracer(p.x + dx * 0.7, p.z + dz * 0.7, p.x + dx * hitDist, p.z + dz * hitDist);
        const aim = 1 + (h.aimingLevel() - 1) * 0.1;
        if (hitZb) {
          // Đợt 15 — panic: tay run, bắn yếu đi theo hoảng loạn.
          this.damage(hitZb, Math.round((w.dmg ?? 40) * aim * h.getPanicAimMult()), dx * 0.7, dz * 0.7);
          h.addXp('aiming', 16); h.playHitThud();
        } else {
          // loop6-animals: a bullet that misses every zombie can
          // still hit an animal at the impact point (wall / max
          // range) — a kill leaves a carcass to butcher with [E].
          // Đợt 15 — panic: đạn bắn thú cũng yếu đi như bắn zombie.
          const hunted = h.hitAnimalNear(p.x + dx * hitDist, p.z + dz * hitDist, 1.0, Math.round((w.dmg ?? 40) * aim * h.getPanicAimMult()), h.day());
          if (hunted) { h.addXp('survival', 25); h.toast(`🎯 Bắn hạ ${h.animalName(hunted)}! Đứng gần xác bấm [E] để xẻ thịt.`); }
        }
      }
      // Đợt 15 — phát súng vừa bắn tiêu hao 1 viên TRONG BĂNG (không
      // trừ túi); trừ độ bền theo wearPerShot; roll kẹt — viên gây
      // kẹt vẫn bắn bình thường (sát thương/XP ở trên không đổi),
      // súng kẹt từ phát SAU.
      if (mag) {
        mag.ammo -= 1;
        mag.condition = Math.max(0, mag.condition - (w.wearPerShot ?? 0));
        // Đợt 17 — jamsignal: báo kẹt NGAY lúc kẹt xảy ra (toast
        // critical qua pattern 'súng bị kẹt' + 2 tiếng cạch-cạch),
        // không đợi tới lần bóp cò sau mới biết súng đã kẹt.
        if (h.rollJam(jamChancePerShot(w.wearPerShot ?? 0, mag.condition))) {
          mag.jammed = true;
          h.toast('🔧 Súng bị kẹt! Bấm [R] để gỡ kẹt.');
          h.playJamClick();
        }
        h.setEquippedMag(mag);
      }
    }
    h.syncHud();
  }

  throwMolotov(): void {
    const h = this.host;
    if (h.isDead() || h.isDriving() || h.countItem('molotov') <= 0) return;
    h.removeItem('molotov', 1);
    const p = h.player();
    const tx = p.x + Math.sin(p.yaw) * 9.5, tz = p.z + Math.cos(p.yaw) * 9.5;
    h.spawnFirePool(tx, tz, 4.2, 10);
    h.playGunshot(true);
    this.alert(tx, tz, 45);
    // loop6-animals: the blast wakes sleeping animals nearby.
    h.noiseEvent(tx, tz, 45);
    h.toast('🔥 Đã ném chai xăng Molotov!');
    h.syncHud();
  }

  /** Bite roll: gọi khi vòng zombie đã qua cổng cắn (cùng tầng,
   *  đủ gần, atkCd hết, đường cắn không bị tường/cửa chặn).
   *  Vết thương + roll nhiễm Knox (trầy 7% / rách 25% / cắn 100%).
   *  loop12-A3: quần áo đang mặc roll đỡ theo vùng TRƯỚC khi áp
   *  sát thương — đỡ được thì KHÔNG mất máu / vết thương / Knox,
   *  chỉ trừ độ bền món đã đỡ (cắn 20 / rách 12 / trầy 6); độ bền
   *  về 0 thì món rách hỏng. Vết thương đã roll (kể cả Knox vừa
   *  nhiễm từ cú này) được gỡ bỏ.
   *  loop9-hidecraft: áo da thô trong túi giảm 30% sát thương cắn
   *  (10 -> 7, brute 20 -> 14) — vết thương + roll Knox không đổi. */
  resolveBite(zb: CombatZombie, rng: () => number = Math.random): void {
    const h = this.host;
    const hit = applyZombieHit(h.med(), h.nowAbsMin(), { brute: zb.kind === 'brute', rng });
    let biteBlocked = false;
    if (hit.wound) {
      const block = resolveClothingBlock(h.worn(), hit.wound.part, hit.wound.type, rng);
      if (block.blocked && block.slot) {
        biteBlocked = true;
        const med = h.med();
        med.wounds = med.wounds.filter((w) => w.id !== hit.wound!.id);
        if (hit.knoxInfected) med.knox = null;
        const broke = damageClothingItem(h.worn(), block.slot, hit.wound.type);
        if (broke === 'broke') {
          h.onClothingBroke(block.itemId!);
          h.toast(`🛡️ ${h.itemName(block.itemId!)} đỡ được cú cắn nhưng RÁCH HỎNG!`);
        } else {
          h.toast(`🛡️ ${h.itemName(block.itemId!)} đỡ được ${WOUND_NAME3D[hit.wound.type]} (${BODY_PART_NAME3D[hit.wound.part]}) — độ bền còn ${h.worn()[block.slot]!.durability}/${CLOTHING3D[block.itemId!].durabilityMax}`);
        }
      }
    }
    if (!biteBlocked) {
      h.setHp(Math.max(0, h.getHp() - biteDamageWithVest(zb.kind === 'brute' ? 20 : 10, h.countItem('leather_vest') > 0)));
      if (hit.wound) {
        h.setBleeding(true);
        h.toast(hit.knoxInfected
          ? `☣️ ${WOUND_NAME3D[hit.wound.type]} (${BODY_PART_NAME3D[hit.wound.part]}) — ĐÃ NHIỄM KNOX! Kháng sinh chỉ cầm cự, huyết thanh mới chữa được!`
          : `🩸 ${WOUND_NAME3D[hit.wound.type]} (${BODY_PART_NAME3D[hit.wound.part]}) — băng bó ngay [H]!`);
      }
    }
    h.setHurtTimer(0.35);
    h.playHurt();
    if (h.getHp() <= 0) h.onHpZero();
    h.syncHud();
  }
}
