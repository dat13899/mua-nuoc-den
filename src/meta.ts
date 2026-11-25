import { MetaSaveData, MetaUpgradeKey, GameSettings } from './types';
import { ACHIEVEMENTS } from './achievements';

const STORAGE_KEY = 'zombie_sector04_meta_v2';
const LEGACY_V1_KEY = 'zombie_sector04_meta_v1';
const LEGACY_HIGH_SCORE_KEY = 'zombie_game_high_score';

export interface MetaUpgradeDef {
  key: MetaUpgradeKey;
  name: string;
  icon: string;
  maxRank: number;
  baseCost: number;
  costStep: number;
  description: (rank: number) => string;
}

export const META_UPGRADE_DEFS: MetaUpgradeDef[] = [
  {
    key: 'hpRank',
    name: 'Giáp Nano Sinh Học',
    icon: '❤️',
    maxRank: 5,
    baseCost: 14,
    costStep: 14,
    description: (rank) =>
      rank >= 5 ? `+${rank * 15} Máu tối đa (Đã đạt cấp tối đa).` : `+${rank * 15} Máu tối đa khi bắt đầu (Cấp kế: +${(rank + 1) * 15} HP).`,
  },
  {
    key: 'armorRank',
    name: 'Tấm Chắn Kevlar Nền',
    icon: '🛡️',
    maxRank: 5,
    baseCost: 16,
    costStep: 15,
    description: (rank) =>
      rank >= 5 ? `+${rank * 15} Giáp hấp thụ sát thương (Đã đạt cấp tối đa).` : `+${rank * 15} Giáp hấp thụ sát thương (Cấp kế: +${(rank + 1) * 15}).`,
  },
  {
    key: 'cashRank',
    name: 'Quỹ Tiếp Tế Khởi Đầu',
    icon: '💵',
    maxRank: 5,
    baseCost: 12,
    costStep: 14,
    description: (rank) =>
      rank >= 5 ? `+$${rank * 45} Tiền khởi đầu mỗi trận (Đã đạt cấp tối đa).` : `+$${rank * 45} Tiền khởi đầu mỗi trận (Cấp kế: +$${(rank + 1) * 45}).`,
  },
  {
    key: 'critRank',
    name: 'Quang Học Chí Mạng',
    icon: '🎯',
    maxRank: 5,
    baseCost: 16,
    costStep: 16,
    description: (rank) =>
      rank >= 5 ? `+${rank * 5}% Tỉ lệ Chí mạng (Đã đạt cấp tối đa).` : `+${rank * 5}% Tỉ lệ Chí mạng (Cấp kế: +${(rank + 1) * 5}%).`,
  },
  {
    key: 'speedRank',
    name: 'Thể Lực Đặc Nhiệm',
    icon: '⚡',
    maxRank: 5,
    baseCost: 15,
    costStep: 15,
    description: (rank) =>
      rank >= 5 ? `+${rank * 4}% Tốc độ di chuyển nền (Đã đạt cấp tối đa).` : `+${rank * 4}% Tốc độ di chuyển nền (Cấp kế: +${(rank + 1) * 4}%).`,
  },
  {
    key: 'gearRank',
    name: 'Kỹ Sư Chiến Trường',
    icon: '🔧',
    maxRank: 5,
    baseCost: 18,
    costStep: 18,
    description: (rank) =>
      rank >= 5
        ? `Khởi đầu +${rank} Mìn & +${Math.floor(rank / 2)} Lựu đạn (Đã đạt cấp tối đa).`
        : `Khởi đầu +${rank} Mìn & +${Math.floor(rank / 2)} Lựu đạn (Cấp kế: +${rank + 1} Mìn).`,
  },
];

const DEFAULT_SETTINGS: GameSettings = {
  shadowsEnabled: true,
  weatherEnabled: true,
  glPostFxEnabled: true,
  shakeScale: 1.0,
  bgmEnabled: true,
  muted: false,
};

export class MetaManager {
  data: MetaSaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): MetaSaveData {
    const legacyRaw = localStorage.getItem(LEGACY_HIGH_SCORE_KEY);
    const legacyBest = legacyRaw ? parseInt(legacyRaw, 10) || 0 : 0;

    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_V1_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MetaSaveData>;
        return {
          highScore: Math.max(legacyBest, parsed.highScore ?? 0),
          bioShards: parsed.bioShards ?? 0,
          totalKillsAllTime: parsed.totalKillsAllTime ?? 0,
          totalBossKills: parsed.totalBossKills ?? 0,
          totalBarrelKills: parsed.totalBarrelKills ?? 0,
          bestWave: parsed.bestWave ?? 0,
          unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
          upgrades: {
            hpRank: parsed.upgrades?.hpRank ?? 0,
            armorRank: parsed.upgrades?.armorRank ?? 0,
            cashRank: parsed.upgrades?.cashRank ?? 0,
            critRank: parsed.upgrades?.critRank ?? 0,
            speedRank: parsed.upgrades?.speedRank ?? 0,
            gearRank: parsed.upgrades?.gearRank ?? 0,
          },
          settings: {
            shadowsEnabled: parsed.settings?.shadowsEnabled ?? DEFAULT_SETTINGS.shadowsEnabled,
            weatherEnabled: parsed.settings?.weatherEnabled ?? DEFAULT_SETTINGS.weatherEnabled,
            glPostFxEnabled: parsed.settings?.glPostFxEnabled ?? DEFAULT_SETTINGS.glPostFxEnabled,
            shakeScale: parsed.settings?.shakeScale ?? DEFAULT_SETTINGS.shakeScale,
            bgmEnabled: parsed.settings?.bgmEnabled ?? DEFAULT_SETTINGS.bgmEnabled,
            muted: parsed.settings?.muted ?? DEFAULT_SETTINGS.muted,
          },
        };
      }
    } catch {
      // ignore corrupted storage
    }

    return {
      highScore: legacyBest,
      bioShards: 0,
      totalKillsAllTime: 0,
      totalBossKills: 0,
      totalBarrelKills: 0,
      bestWave: 0,
      unlockedAchievements: [],
      upgrades: {
        hpRank: 0,
        armorRank: 0,
        cashRank: 0,
        critRank: 0,
        speedRank: 0,
        gearRank: 0,
      },
      settings: { ...DEFAULT_SETTINGS },
    };
  }

  save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    localStorage.setItem(LEGACY_HIGH_SCORE_KEY, String(this.data.highScore));
  }

  getUpgradeCost(def: MetaUpgradeDef): number {
    const rank = this.data.upgrades[def.key];
    return def.baseCost + rank * def.costStep;
  }

  buyUpgrade(def: MetaUpgradeDef): boolean {
    const rank = this.data.upgrades[def.key];
    if (rank >= def.maxRank) return false;
    const cost = this.getUpgradeCost(def);
    if (this.data.bioShards < cost) return false;

    this.data.bioShards -= cost;
    this.data.upgrades[def.key] = rank + 1;
    this.save();
    return true;
  }

  unlockAchievement(id: string) {
    if (this.data.unlockedAchievements.includes(id)) return null;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return null;

    this.data.unlockedAchievements.push(id);
    this.data.bioShards += def.rewardShards;
    this.save();
    return def;
  }

  recordRunEnd(score: number, wave: number, kills: number, earnedShards: number): boolean {
    const isNewRecord = score > this.data.highScore;
    if (isNewRecord) this.data.highScore = score;
    if (wave > this.data.bestWave) this.data.bestWave = wave;
    this.data.totalKillsAllTime += kills;
    this.data.bioShards += earnedShards;
    this.save();
    return isNewRecord;
  }
}
