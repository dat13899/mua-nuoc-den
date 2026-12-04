import type { MetaSaveData, MetaUpgradeKey, GameSettings } from './types';
import { cashKeptFor, clampInt, defaultRogueMeta, defaultVillageSave, intOr, normalizeRogueMeta, normalizeVillageSave } from './bigupdate';
import { ACHIEVEMENTS } from './achievements';

const STORAGE_KEY = 'zombie_sector04_meta_v2';
const LEGACY_V1_KEY = 'zombie_sector04_meta_v1';
/** Audit 9.1: ban backup xoay vong — ghi ban save cu (doc duoc) vao day truoc moi
 * lan ghi key chinh, de load() khoi phuc khi save chinh hong. */
const BACKUP_KEY = 'zombie_sector04_meta_v2_backup';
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

/** Each rank's effect as a short line, so the lab card can show this rank and the next */
function def(key: MetaUpgradeKey, name: string, icon: string, maxRank: number, baseCost: number, costStep: number, at: (r: number) => string): MetaUpgradeDef {
  return {
    key,
    name,
    icon,
    maxRank,
    baseCost,
    costStep,
    description: (r) => (r >= maxRank ? `${at(r)}. Đã học hết nghề.` : r === 0 ? `Bậc 1: ${at(1)}.` : `Đang có: ${at(r)}. Bậc sau: ${at(r + 1)}.`),
  };
}

export const META_UPGRADE_DEFS: MetaUpgradeDef[] = [
  def('hpRank', 'Thuốc Nam Bồi Bổ', '❤️', 10, 12, 10, (r) => `+${r * 12} máu tối đa`),
  def('armorRank', 'Áo Tơi Gia Truyền', '🛡️', 10, 14, 10, (r) => `+${r * 12} giáp`),
  def('cashRank', 'Hũ Bạc Của Má', '💵', 10, 10, 10, (r) => `mang theo thêm $${r * 35}`),
  def('critRank', 'Mắt Thợ Săn', '🎯', 10, 16, 12, (r) => `+${r * 3}% chí mạng`),
  def('speedRank', 'Sức Dân Chài', '⚡', 10, 14, 11, (r) => `chạy nhanh hơn ${r * 3}%`),
  def('gearRank', 'Tay Nghề Thợ Máy', '🔧', 10, 16, 12, (r) => `mang sẵn ${r} mìn, ${Math.floor(r / 2)} lựu đạn`),
  def('dmgRank', 'Bí Truyền Thuốc Súng', '💥', 10, 18, 14, (r) => `súng mạnh hơn ${r * 4}%`),
  def('meleeRank', 'Võ Làng', '🗡️', 10, 14, 11, (r) => `cận chiến mạnh hơn ${r * 6}%`),
  def('xpRank', 'Lời Ông Bà Dạy', '📜', 10, 15, 12, (r) => `kinh nghiệm nhiều hơn ${r * 10}%`),
  def('pointRank', 'Căn Cơ', '⭐', 5, 30, 25, (r) => `vào trận có sẵn ${r * 2} điểm thuộc tính`),
  def('resRank', 'Kho Nhà', '🎋', 8, 12, 10, (r) => `mang theo thêm ${r} tre, ${Math.ceil(r / 2)} dầu`),
  def('foodRank', 'Gạo Đầy Lu', '🍚', 8, 10, 8, (r) => `bếp có sẵn ${r} gạo, ${Math.floor(r / 2)} cá`),
  def('dogRank', 'Mực Từ Bé', '🐕', 6, 12, 10, (r) => `Mực thân thiết sẵn +${r}`),
];

const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'VUA',
  shadowsEnabled: true,
  weatherEnabled: true,
  glPostFxEnabled: true,
  crtEnabled: false,
  shakeScale: 1.0,
  reduceFlash: false,
  bgmEnabled: true,
  muted: false,
  volume: 0.85,
  musicVolume: 1,
  sfxVolume: 1,
  viewHeight: 270,
};


/** Audit 9.3: phien ban cau truc save hien tai. Tang len khi doi cau truc
 *  MetaSaveData, viet them nhanh migrate trong migrateSave().
 *  v4 (Huong C phase 1): RogueMetaData them unlockedFrames + permanentMods. */
export const SAVE_VERSION = 4;

export interface SaveMigrationReport {
  fromVersion: number;
  droppedStructures: number;
  droppedFolk: number;
  droppedGuns: number;
  droppedCharms: number;
  droppedDogs: number;
  /** Y tuong 9 — nang cap meo bi loai khi migrate (nhu droppedDogs) */
  droppedCats: number;
  droppedEquipped: number;
  droppedJournal: number;
  bioShardsClamped: boolean;
}

/**
 * Audit 9.3: migrate save cu len cau truc hien tai. Save khong co saveVersion
 * duoc coi la v1 (ca key v1 lan v2 deu vay). Chi chuan hoa + kep gia tri, khong
 * bao gio lam mat muc hop le nao — muc bi loai chi la kind la, id trung, mo
 * khoa trung/lạ, bua deo chua so huu; so luong loai duoc tra ve trong report.
 */
export function migrateSave(parsed: Partial<MetaSaveData>, legacyBest: number): { data: MetaSaveData; report: SaveMigrationReport } {
  const village = normalizeVillageSave(parsed.village);
  const meta = normalizeRogueMeta(parsed.meta);
  // M10 (mot-map v3): cap hiem noi theo dem — giu so cu, khong reset; tu v3
  // danger leo theo endlessBest (floor/5, cap 10) thay vi +1 theo chuong.
  const fromVersion = typeof parsed.saveVersion === 'number' ? parsed.saveVersion : 1;
  // A6-F#2: endlessBest la/am/chuoi -> NaN lan vao danger (Math.max(..., NaN) = NaN).
  // Kep truoc roi moi dung de tinh danger; intOr: khong phai so huu han -> fallback 0.
  const endlessBest = Math.max(0, intOr(parsed.endlessBest, 0));
  if (fromVersion < 3) {
    meta.danger = Math.min(10, Math.max(meta.danger, Math.floor(endlessBest / 5)));
  }
  // M10: nhat ky loc bo id khong con ton tai (trang chuong 2/3 + ending).
  const rawJournal = Array.isArray(parsed.journal) ? parsed.journal : [];
  const journal = rawJournal.filter((id): id is string => typeof id === 'string' && id !== 'ending' && !id.startsWith('mg_') && !id.startsWith('src_'));
  const rawStructures = Array.isArray((parsed.village as { structures?: unknown[] } | undefined)?.structures)
    ? (parsed.village as { structures: unknown[] }).structures.length : 0;
  const rawFolk = Array.isArray((parsed.village as { folk?: unknown[] } | undefined)?.folk)
    ? (parsed.village as { folk: unknown[] }).folk.length : 0;
  const rawGuns = Array.isArray(parsed.meta?.guns) ? parsed.meta.guns.length : 0;
  const rawCharms = Array.isArray(parsed.meta?.charms) ? parsed.meta.charms.length : 0;
  const rawDogs = Array.isArray(parsed.meta?.dog) ? parsed.meta.dog.length : 0;
  const rawCats = Array.isArray(parsed.meta?.cat) ? parsed.meta.cat.length : 0;
  const rawEquipped = Array.isArray(parsed.meta?.equippedCharms) ? parsed.meta.equippedCharms.length : 0;
  const report: SaveMigrationReport = {
    fromVersion,
    droppedStructures: Math.max(0, rawStructures - village.structures.length),
    droppedFolk: Math.max(0, rawFolk - village.folk.length),
    droppedGuns: Math.max(0, rawGuns - meta.guns.length),
    droppedCharms: Math.max(0, rawCharms - meta.charms.length),
    droppedDogs: Math.max(0, rawDogs - meta.dog.length),
    droppedCats: Math.max(0, rawCats - meta.cat.length),
    droppedEquipped: Math.max(0, rawEquipped - meta.equippedCharms.length),
    droppedJournal: rawJournal.length - journal.length,
    bioShardsClamped: typeof parsed.bioShards === 'number' && parsed.bioShards < 0,
  };
  const data: MetaSaveData = {
          saveVersion: SAVE_VERSION,
          highScore: Math.max(legacyBest, intOr(parsed.highScore, 0)),
          // Audit 9.3: bioShards cung kep >= 0 nhu cashKept (truoc day am van giu).
          bioShards: Math.max(0, intOr(parsed.bioShards, 0)),
          totalKillsAllTime: Math.max(0, intOr(parsed.totalKillsAllTime, 0)),
          totalBossKills: Math.max(0, intOr(parsed.totalBossKills, 0)),
          totalBarrelKills: Math.max(0, intOr(parsed.totalBarrelKills, 0)),
          unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements.filter((id) => ACHIEVEMENTS.some((a) => a.id === id)) : [],
          journal,
          endlessBest,
          endlessRuns: Array.isArray(parsed.endlessRuns) ? parsed.endlessRuns.slice(0, 5) : [],
          seenTips: Array.isArray(parsed.seenTips) ? parsed.seenTips : [],
          upgrades: Object.fromEntries(META_UPGRADE_DEFS.map((d) => [d.key, clampInt(intOr(parsed.upgrades?.[d.key], 0), 0, d.maxRank)])) as Record<MetaUpgradeKey, number>,
          settings: {
            graphicsQuality: parsed.settings?.graphicsQuality ?? DEFAULT_SETTINGS.graphicsQuality,
            shadowsEnabled: parsed.settings?.shadowsEnabled ?? DEFAULT_SETTINGS.shadowsEnabled,
            weatherEnabled: parsed.settings?.weatherEnabled ?? DEFAULT_SETTINGS.weatherEnabled,
            glPostFxEnabled: parsed.settings?.glPostFxEnabled ?? DEFAULT_SETTINGS.glPostFxEnabled,
            crtEnabled: parsed.settings?.crtEnabled ?? DEFAULT_SETTINGS.crtEnabled,
            shakeScale: parsed.settings?.shakeScale ?? DEFAULT_SETTINGS.shakeScale,
            reduceFlash: parsed.settings?.reduceFlash ?? DEFAULT_SETTINGS.reduceFlash,
            bgmEnabled: parsed.settings?.bgmEnabled ?? DEFAULT_SETTINGS.bgmEnabled,
            muted: parsed.settings?.muted ?? DEFAULT_SETTINGS.muted,
            volume:
              typeof parsed.settings?.volume === 'number'
                ? Math.min(1, Math.max(0, parsed.settings.volume))
                : DEFAULT_SETTINGS.volume,
            musicVolume:
              typeof parsed.settings?.musicVolume === 'number'
                ? Math.min(1, Math.max(0, parsed.settings.musicVolume))
                : DEFAULT_SETTINGS.musicVolume,
            sfxVolume:
              typeof parsed.settings?.sfxVolume === 'number'
                ? Math.min(1, Math.max(0, parsed.settings.sfxVolume))
                : DEFAULT_SETTINGS.sfxVolume,
            viewHeight: parsed.settings?.viewHeight ?? DEFAULT_SETTINGS.viewHeight,
          },
          village,
          meta,
          cashKept: Math.max(0, intOr(parsed.cashKept, 0)),
          // H6: ky luc EXP — save cu thieu field thi mac dinh (khong can tang saveVersion).
          playerBestLevel: Math.max(1, intOr(parsed.playerBestLevel, 1)),
          playerTotalLevels: Math.max(0, intOr(parsed.playerTotalLevels, 0)),
          // Roster 3: so lan giet Vua Nuoc Den — save cu thieu thi 0.
          blackwaterKingKills: Math.max(0, intOr(parsed.blackwaterKingKills, 0)),
  };
  return { data, report };
}

export class MetaManager {
  data: MetaSaveData;

  constructor() {
    this.data = this.load();
  }

  /**
   * Audit 9.1: doc 1 save JSON, tra null neu hong — de load() thu backup xoay vong
   * thay vi tra thang save trang (save trang ma ghi de thi mat vinh vien).
   */
  private tryParseSave(raw: string, legacyBest: number): MetaSaveData | null {
    let parsed: Partial<MetaSaveData>;
    try {
      parsed = JSON.parse(raw) as Partial<MetaSaveData>;
    } catch {
      return null;
    }
    const { data, report } = migrateSave(parsed, legacyBest);
    // Audit 9.3: bao (console) khi save cu duoc migrate hoac co muc bi loai —
    // truoc day normalize lang le loai structure/folk co kind la/id trung va
    // dat postId ve null ma nguoi choi khong he biet.
    if (report.fromVersion < SAVE_VERSION || report.droppedStructures + report.droppedFolk + report.droppedGuns + report.droppedCharms + report.droppedDogs + report.droppedCats + report.droppedEquipped + report.droppedJournal > 0 || report.bioShardsClamped) {
      console.warn(
        '[save] migrate v' + report.fromVersion + ' -> v' + SAVE_VERSION +
        ': loai ' + report.droppedStructures + ' cong trinh, ' + report.droppedFolk + ' dan, ' +
        report.droppedGuns + ' sung, ' + report.droppedCharms + ' bua, ' + report.droppedDogs + ' nang cap cho, ' + report.droppedCats + ' nang cap meo, ' +
        report.droppedEquipped + ' bua dang deo (khong hop le/trung lap)' +
        (report.bioShardsClamped ? '; bioShards am -> 0' : '') +
        (report.droppedJournal > 0 ? '; ' + report.droppedJournal + ' trang nhat ky chuong cu' : '') +
        (report.fromVersion < 3 ? '; danger -> ' + data.meta.danger : ''),
      );
    }
    return data;
  }

  private load(): MetaSaveData {
    const legacyRaw = localStorage.getItem(LEGACY_HIGH_SCORE_KEY);
    const legacyBest = legacyRaw ? parseInt(legacyRaw, 10) || 0 : 0;

    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_V1_KEY);
      if (raw) {
        const parsed = this.tryParseSave(raw, legacyBest);
        if (parsed) return parsed;
        // Save chinh hong: khoi phuc tu backup xoay vong, roi sua lai key chinh
        // de lan save sau khong ghi de ban tot bang ban trang.
        const backupRaw = localStorage.getItem(BACKUP_KEY);
        if (backupRaw) {
          const backup = this.tryParseSave(backupRaw, legacyBest);
          if (backup) {
            try { localStorage.setItem(STORAGE_KEY, backupRaw); } catch { /* ignore */ }
            return backup;
          }
        }
      }
    } catch {
      // ignore corrupted storage
    }

    return {
      saveVersion: SAVE_VERSION,
      highScore: legacyBest,
      bioShards: 0,
      totalKillsAllTime: 0,
      totalBossKills: 0,
      totalBarrelKills: 0,
      unlockedAchievements: [],
      journal: [],
      endlessBest: 0,
      endlessRuns: [],
      seenTips: [],
      upgrades: Object.fromEntries(META_UPGRADE_DEFS.map((d) => [d.key, 0])) as Record<MetaUpgradeKey, number>,
      settings: { ...DEFAULT_SETTINGS },
      village: defaultVillageSave(),
      meta: defaultRogueMeta(),
      cashKept: 0,
      playerBestLevel: 1,
      playerTotalLevels: 0,
      blackwaterKingKills: 0,
    };
  }

  save() {
    try {
      // Audit 9.1: giu ban backup xoay vong o key phu TRUOC moi lan ghi — chi
      // backup khi ban cu doc duoc JSON (khong ghi de backup tot bang ban hong).
      try {
        const prev = localStorage.getItem(STORAGE_KEY);
        if (prev) {
          JSON.parse(prev);
          localStorage.setItem(BACKUP_KEY, prev);
        }
      } catch { /* ignore: khong co ban cu doc duoc thi bo qua backup */ }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      localStorage.setItem(LEGACY_HIGH_SCORE_KEY, String(this.data.highScore));
    } catch {
      // QuotaExceededError (bo nho day) / che do rieng tu: khong de game crash;
      // ban backup van con, lan sau doc duoc thi khoi phuc.
    }
  }

  /** Audit 9.1: xuat toan bo save thanh JSON (nut Xuat save o man cai dat). */
  exportSave(): string {
    return JSON.stringify(this.data);
  }

  /**
   * Audit 9.1: nhap save tu JSON. Sai dinh dang / khong phai save game thi tra
   * false va giu nguyen save cu. Nhap dung thi backup ban cu truoc khi ghi de,
   * roi nap lai qua load() de chuan hoa nhu save thuong.
   */
  importSave(json: string): boolean {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      return false;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const rec = parsed as Record<string, unknown>;
    if (!('village' in rec || 'meta' in rec || 'highScore' in rec || 'upgrades' in rec)) return false;
    this.save(); // backup ban cu truoc khi ghi de
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    } catch {
      return false;
    }
    this.data = this.load();
    return true;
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

  recordRunEnd(score: number, kills: number, earnedShards: number): boolean {
    const isNewRecord = score > this.data.highScore;
    if (isNewRecord) this.data.highScore = score;
    this.data.totalKillsAllTime += kills;
    this.data.bioShards += earnedShards;
    this.save();
    return isNewRecord;
  }

  /** Giu 50% tien qua lan choi (ke hoach 2.3): ghi floor(cash/2) vao save, tra ve so da giu.
   * Chi goi khi run ket thuc that (game-over thua, bo run tu menu tam dung). */
  keepCash(cash: number): number {
    const kept = cashKeptFor(cash);
    this.data.cashKept = kept;
    this.save();
    return kept;
  }
}
