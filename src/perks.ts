import { PerkConfig, PerkId } from './types';
import { Player } from './player';

export const PERK_POOL: PerkConfig[] = [
  {
    id: 'HOLLOW_POINT',
    name: 'Đạn Nhồi Chặt',
    tag: 'TẤN CÔNG',
    description: 'Mọi cây súng bắn đau hơn 22%.',
    icon: '💥',
  },
  {
    id: 'SLEIGHT_OF_HAND',
    name: 'Tay Nạp Lẹ',
    tag: 'TIỆN TAY',
    description: 'Nạp đạn nhanh hơn 35%, bắn nhanh hơn 15%.',
    icon: '⚡',
  },
  {
    id: 'MUD_BOOTS',
    name: 'Chân Đất Lội Bùn',
    tag: 'NHANH NHẸN',
    description: 'Chạy nhanh hơn 14%, lội bùn không còn bị níu chân.',
    icon: '🥾',
  },
  {
    id: 'JUGGERNAUT',
    name: 'Cơm No Sức Bền',
    tag: 'CHỊU ĐÒN',
    description: 'Thêm 35 máu tối đa và hồi ngay 50 máu.',
    icon: '❤️',
  },
  {
    id: 'SHIELD_BATTERY',
    name: 'Vá Áo Tơi',
    tag: 'ÁO TƠI',
    description: 'Áo tơi dày thêm 50, lại được vá lành ngay.',
    icon: '🛡️',
  },
  {
    id: 'PIERCING_ROUNDS',
    name: 'Một Phát Hai Con',
    tag: 'GHÌM BẦY',
    description: 'Mỗi viên đạn xuyên qua thêm một con nữa.',
    icon: '🎯',
  },
  {
    id: 'VAMPIRISM',
    name: 'Càng Đánh Càng Hăng',
    tag: 'BỀN SỨC',
    description: 'Hạ một Người Chìm là hồi được 2 máu.',
    icon: '🩸',
  },
  {
    id: 'ADRENALINE_DASH',
    name: 'Lẹ Như Sóc',
    tag: 'NHANH NHẸN',
    description: 'Lướt xong hồi sức nhanh hơn 35%, kèm thêm hai trái mìn.',
    icon: '💨',
  },
  {
    id: 'CRITICAL_EYE',
    name: 'Mắt Diều Hâu',
    tag: 'ĐÒN HIỂM',
    description: 'Dễ trúng chỗ hiểm hơn 15%, mà trúng thì còn đau hơn nữa.',
    icon: '👁️',
  },
  {
    id: 'PYROMANIAC',
    name: 'Thợ Nổ Mìn',
    tag: 'THUỐC NỔ',
    description: 'Mìn, lựu đạn và M79 nổ rộng hơn 25%, kèm một tháp súng.',
    icon: '🔥',
  },
  {
    id: 'TURRET_OVERCLOCK',
    name: 'Lên Dây Tháp Súng',
    tag: 'THỢ MÁY',
    description: 'Tháp súng bắn mạnh và nhanh hơn 40%, kèm ngay một tháp mới.',
    icon: '🤖',
  },
  {
    id: 'CRYO_MUNITIONS',
    name: 'Đạn Ướp Đá',
    tag: 'BĂNG GIÁ',
    description: 'Cứ ba viên thì một viên làm Người Chìm cóng người, lết chậm hẳn trong 2,5 giây.',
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
