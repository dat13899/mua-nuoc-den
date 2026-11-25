import { PerkConfig, PerkId } from './types';
import { Player } from './player';

export const PERK_POOL: PerkConfig[] = [
  {
    id: 'HOLLOW_POINT',
    name: 'Đạn Xuyên Phá',
    tag: 'OFFENSE',
    description: '+22% Sát thương toàn bộ vũ khí.',
    icon: '💥',
  },
  {
    id: 'SLEIGHT_OF_HAND',
    name: 'Thay Đạn Siêu Tốc',
    tag: 'UTILITY',
    description: '+35% Tốc độ nạp đạn và +15% tốc độ bắn.',
    icon: '⚡',
  },
  {
    id: 'MUD_BOOTS',
    name: 'Giày Chiến Thuật',
    tag: 'MOBILITY',
    description: '+14% Tốc độ chạy và miễn nhiễm làm chậm trong vũng bùn.',
    icon: '🥾',
  },
  {
    id: 'JUGGERNAUT',
    name: 'Giáp Sinh Tồn',
    tag: 'DEFENSE',
    description: '+35 Máu tối đa và hồi ngay +50 HP.',
    icon: '❤️',
  },
  {
    id: 'SHIELD_BATTERY',
    name: 'Pin Giáp Kevlar',
    tag: 'SHIELD',
    description: '+50 Giáp tối đa & nạp đầy toàn bộ Giáp ngay lập tức.',
    icon: '🛡️',
  },
  {
    id: 'PIERCING_ROUNDS',
    name: 'Đạn Xuyên Thấu',
    tag: 'CROWD CONTROL',
    description: 'Mọi viên đạn xuyên qua thêm +1 mục tiêu.',
    icon: '🎯',
  },
  {
    id: 'VAMPIRISM',
    name: 'Huyết Chiến',
    tag: 'SUSTAIN',
    description: 'Hồi +2 HP mỗi khi hạ gục một Zombie.',
    icon: '🩸',
  },
  {
    id: 'ADRENALINE_DASH',
    name: 'Phản Xạ Thần Tốc',
    tag: 'MOBILITY',
    description: 'Giảm 35% thời gian hồi Dash (Space) + tặng 2 Mìn.',
    icon: '💨',
  },
  {
    id: 'CRITICAL_EYE',
    name: 'Xạ Thủ Chí Mạng',
    tag: 'CRIT BUILD',
    description: '+15% Tỉ lệ Chí mạng & +0.35× Sát thương Chí mạng.',
    icon: '👁️',
  },
  {
    id: 'PYROMANIAC',
    name: 'Chuyên Gia Chất Nổ',
    tag: 'EXPLOSIVE',
    description: '+25% Bán kính nổ (Mìn, M79, Lựu đạn) + tặng 1 Tháp pháo.',
    icon: '🔥',
  },
  {
    id: 'TURRET_OVERCLOCK',
    name: 'Ép Xung Tháp Pháo',
    tag: 'ENGINEERING',
    description: '+40% Sát thương & Tốc bắn Tháp Pháo + tặng ngay 1 Tháp Pháo.',
    icon: '🤖',
  },
  {
    id: 'CRYO_MUNITIONS',
    name: 'Đầu Đạn Băng Giá',
    tag: 'ELEMENTAL',
    description: '30% cơ hội làm đóng băng chậm 55% Zombie trúng đạn trong 2.5s.',
    icon: '❄️',
  },
];

export function pickRandomPerks(count: number = 3): PerkConfig[] {
  const copy = [...PERK_POOL];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

export function applyPerkToPlayer(player: Player, perkId: PerkId) {
  player.acquiredPerks.push(perkId);
  switch (perkId) {
    case 'HOLLOW_POINT':
      player.modifiers.damageMult += 0.22;
      break;
    case 'SLEIGHT_OF_HAND':
      player.modifiers.reloadSpeedMult += 0.35;
      player.modifiers.fireRateMult += 0.15;
      break;
    case 'MUD_BOOTS':
      player.modifiers.moveSpeedMult += 0.14;
      player.modifiers.mudImmune = true;
      break;
    case 'JUGGERNAUT':
      player.maxHealth += 35;
      player.heal(50);
      break;
    case 'SHIELD_BATTERY':
      player.maxArmor += 50;
      player.armor = player.maxArmor;
      break;
    case 'PIERCING_ROUNDS':
      player.modifiers.piercingCount += 1;
      break;
    case 'VAMPIRISM':
      player.modifiers.lifeOnKill += 2;
      break;
    case 'ADRENALINE_DASH':
      player.modifiers.dashCooldownMult *= 0.65;
      player.landmines += 2;
      break;
    case 'CRITICAL_EYE':
      player.modifiers.critChance += 0.15;
      player.modifiers.critMult += 0.35;
      break;
    case 'PYROMANIAC':
      player.modifiers.explosionScale += 0.25;
      player.turrets += 1;
      break;
    case 'TURRET_OVERCLOCK':
      player.modifiers.turretPowerMult += 0.4;
      player.turrets += 1;
      break;
    case 'CRYO_MUNITIONS':
      player.modifiers.cryoOnHitChance += 0.3;
      break;
  }
}
