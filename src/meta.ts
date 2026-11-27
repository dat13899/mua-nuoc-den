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
    name: 'Thuốc Nam Bồi Bổ',
    icon: '❤️',
    maxRank: 5,
    baseCost: 14,
    costStep: 14,
    description: (rank) =>
      rank >= 5 ? `Thêm ${rank * 15} máu tối đa. Đã học hết nghề.` : `Thêm ${rank * 15} máu tối đa. Bậc sau: ${(rank + 1) * 15}.`,
  },
  {
    key: 'armorRank',
    name: 'Áo Tơi Gia Truyền',
    icon: '🛡️',
    maxRank: 5,
    baseCost: 16,
    costStep: 15,
    description: (rank) =>
      rank >= 5 ? `Thêm ${rank * 15} áo tơi đỡ đòn. Đã học hết nghề.` : `Thêm ${rank * 15} áo tơi đỡ đòn. Bậc sau: ${(rank + 1) * 15}.`,
  },
  {
    key: 'cashRank',
    name: 'Hũ Bạc Của Má',
    icon: '💵',
    maxRank: 5,
    baseCost: 12,
    costStep: 14,
    description: (rank) =>
      rank >= 5 ? `Mỗi chuyến mang theo thêm $${rank * 45}. Đã học hết nghề.` : `Mỗi chuyến mang theo thêm $${rank * 45}. Bậc sau: $${(rank + 1) * 45}.`,
  },
  {
    key: 'critRank',
    name: 'Mắt Thợ Săn',
    icon: '🎯',
    maxRank: 5,
    baseCost: 16,
    costStep: 16,
    description: (rank) =>
      rank >= 5 ? `Dễ trúng chỗ hiểm hơn ${rank * 5}%. Đã học hết nghề.` : `Dễ trúng chỗ hiểm hơn ${rank * 5}%. Bậc sau: ${(rank + 1) * 5}%.`,
  },
  {
    key: 'speedRank',
    name: 'Sức Dân Chài',
    icon: '⚡',
    maxRank: 5,
    baseCost: 15,
    costStep: 15,
    description: (rank) =>
      rank >= 5 ? `Chạy nhanh hơn ${rank * 4}%. Đã học hết nghề.` : `Chạy nhanh hơn ${rank * 4}%. Bậc sau: ${(rank + 1) * 4}%.`,
  },
  {
    key: 'gearRank',
    name: 'Tay Nghề Thợ Máy',
    icon: '🔧',
    maxRank: 5,
    baseCost: 18,
    costStep: 18,
    description: (rank) =>
      rank >= 5
        ? `Mang sẵn ${rank} trái mìn và ${Math.floor(rank / 2)} trái lựu đạn. Đã học hết nghề.`
        : `Mang sẵn ${rank} trái mìn và ${Math.floor(rank / 2)} trái lựu đạn. Bậc sau: ${rank + 1} mìn.`,
  },
];

const DEFAULT_SETTINGS: GameSettings = {
  shadowsEnabled: true,
  weatherEnabled: true,
  glPostFxEnabled: true,
  shakeScale: 1.0,
  bgmEnabled: true,
  muted: false,
  viewHeight: 270,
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
          journal: Array.isArray(parsed.journal) ? parsed.journal : [],
          chapterUnlocked: parsed.chapterUnlocked ?? 1,
          gameCompleted: parsed.gameCompleted ?? false,
          endlessBest: parsed.endlessBest ?? 0,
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
            viewHeight: parsed.settings?.viewHeight ?? DEFAULT_SETTINGS.viewHeight,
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
      journal: [],
      chapterUnlocked: 1,
      gameCompleted: false,
      endlessBest: 0,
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
