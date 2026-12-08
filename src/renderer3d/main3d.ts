// Game Sinh Tồn Zombie — Hà Nội 2026 (3D WebGL F4map Engine).
// Exact 2D-parity game flow:
//   Main Menu -> Character Creation (Name + Occupation + Traits) -> Live 3D Survival
//   with Tutorial (0/5), real weight-based Inventory [I], Container Looting modal [E],
//   Health/Bleeding/Poison [H], Skills/XP [K], Crafting [C], Paper/3D Map [M],
//   Doors & Barricades [E]/[B], Cutaway 3D Interiors, Drivable 3D Vehicles [V],
//   Natural Weather/Day-Night/Helicopter/Bunkers/NPCs, Co-op & Mobile Touch.

import * as THREE from 'three';
import type { GameMap } from '../mapData';
import { distToSegment, pointInPoly, polyBBox } from '../iso';
import { DOOR_REACH, distToBoundary, distToDoorOpening, isFurnitureBlocked, isWallBlocked, moveAxisSeparated } from '../interior';
import { MAP_FINGERPRINT, checkMapFp } from '../mapFingerprint';
import { insideAnyWater } from '../zombies';
import { ZONES, findZonePortals, type ZoneId } from '../zones';
import { buildCity3D, buildingColors3D, planCityDetails, planPuddles, planStreetDetails, updatePuddleWetness, CURB_H, PHOENIX_RED, ROAD_DROP, type City3DBuildResult } from './cityMesh';
import { FURN_LABEL_VI, Interior3DManager, buildingDisplayName } from './interior3d';
import {
  buildingFloorCount3D, clampFloor,
  containerKeyForFloor, floorOfContainerKey, floorY,
  rollUpperFloorBonus, stairwellFor3D,
} from './multifloor3d';
import { canChangeFloor, nearStairwell, nextFloorAfterStairs, STAIR_REACH } from '../floors';
import { containerLootStatus, openContainerLoot, parseContainerLoot, parseLootedDays, stampContainerLooted } from './loot3d';
import {
  advancePlots, canDigAt3D, CROPS3D, CROP_IDS_3D, FISHING3D, fishBiteChance3D, fishWaitSec3D,
  freshPlot3D, growthStage3D, harvestYield3D, isMature3D, plotLabel3D, rollCatchSpecies3D,
  rollDigWorms, waterPlot, type Plot3D,
} from './farming3d';
import {
  advanceTraps, canPlaceTrapAt3D, FORAGE3D, forageFindChance3D,
  erosionStageForDay3D, isDayForageHour3D, mergeTrapSave, newTrap3D,
  rollForageFind, tickTrapDay, toxicMushroomEat3D, trapAnimalById3D,
  trapAnimalBonus3D, trapBreaksAfterCatch3D, trapBaitBonus3D, trapCatchChance3D,
  trapLabel3D, TRAP_KIND_ITEM_3D, TRAP_KIND_NAME_3D,
  TRAPS3D, type Trap3D, type TrapKind3D,
} from './forage3d';
import {
  RAINBARREL3D, barrelLabel3D, barrelsForZone, canCraftRainBarrel,
  canPlaceBarrelAt3D, drinkFromBarrel, mergeRainBarrelSave,
  newRainBarrel3D, tickRainBarrels, waterPlotFromBarrel,
  type RainBarrel3D,
} from './rainbarrel3d';
import { projectZombieDots } from './mapDots';
import { projectDots } from './mapDots';
import { createBuildingIndex, type BuildingIndex } from './spatial3d';
import { Vehicle3DManager, VEHICLES3D, VEHICLE_PART_LABEL, attemptHotwire, bicycleMaxSpeed, bicycleMeasuredKmh, bicyclePedalDrainPerSec, bicycleRunOverZombie, BICYCLE3D, hotwireChance, isHeavilyDamaged, isVehicleDead, maxSpeedFor, needsHotwire, rechargeBattery, repairPart, replaceBattery, runOverZombie, stallRoll, startEngine, trunkAdd, trunkCapacityKg, trunkRemove, trunkWeight, wearTiresByDistance, type Vehicle3D, type VehiclePart } from './vehicles3d';
import { WorldEffects3D } from './weather3d';
import { GENERATOR3D, generatorsForZone, hoursLeft, mergeGeneratorSave, refuelWithCan, siphonAmount, snapshotGeneratorStore, type PlacedGeneratorSave } from './generator3d';
import { BARRICADE3D, barricadeCheck, barricadesForZone, mergeBarricadeSave, mergeLegacyBarricadeSave, mergeWallSave, snapshotBarricadeStore, snapshotWallStore, wallsForZone, type BarricadeLive, type BarricadeSave, type PlacedWallSave } from './build3d';
import { prepareBarricadeStoreForLoad, prepareGeneratorStoreForLoad, prepareWallStoreForLoad } from './newgame3d';
import {
  CAMPFIRE3D, COOKING_ITEMS, COOK_RECIPES_3D,
  burnCampfire3D, campfireHoursLeft3D, campfireLowFuelDue3D, campfireNoiseDue3D,
  canCook3D, nearestLitCampfire3D, newCampfire3D, noteAcquired3D, noteTaintedDish3D,
  pruneSpoilMap3D, pruneTaintedDishes3D, recipeNeedsText3D, refuelCampfire3D,
  resolveVeg3D, spoilStage3D, spoilSuffix3D, spoiledEat3D, taintedDishEat3D,
  worstIngredientStage3D, type Campfire3D, type CookingSpoilMap, type SpoilStage,
  type TaintedDishMap3D,
} from './cooking3d';
import { interactPrompt, registerInteract, resolveInteract, type InteractCtx } from './interact3d';
import { createDeepSurvival, grantSkillXp, seasonForDay, tickDeepSurvival, xpForNextLevel, type SkillKey } from './survival3d';
// loop9-hidecraft: công thức chế tạo từ da/gân/xương thú (pure module).
import { biteDamageWithVest, canCraftHideRecipe, effMaxWeightKg, findHideCraftRecipe, HIDE_CRAFT_RECIPES, LEATHER_POUCH_BONUS_KG } from './hidecraft3d';
// loop12-A3: quần áo & giáp chống cắn mặc theo slot (pure module) —
 // mở rộng mới của đợt này, không phải vanilla (xem clothing3d.ts).
import { CLOTHING3D, clothingSlotOf, clothingWarmBonusC, clothingWetBlock, damageClothingItem, freshClothing, isClothingId, parseClothingSave, repairClothingItem, resolveClothingBlock, serializeClothingSave, unwearClothing, wearClothing, CLOTHING_SLOT_NAME, type ClothingSlot, type ClothingWorn } from './clothing3d';
// loop10-feedback: text phản hồi chính xác cho nút chế / toast / cảnh báo nặng túi (pure module).
import { debugGiveOverweightText, fitsWeight, hideCraftBlocker, missingItemsBlocker, overweightAddText, rainBarrelBlocker, shortBlocker } from './craftFeedback3d';
// loop7-seasonal: lịch game (ngày 1 = 1/1/2026) + mùa Hà Nội + Tết.
import { gameDateForDay, isHumidSeasonDay, isTetDay, seasonLabelForDay, SEASONAL3D } from './seasonal3d';
import { absoluteGameMinutes, addWound3d, antibioticsActive, applyZombieHit, bandageWound, bandageWorstBleedingWound, BODY_PART_NAME3D, cureKnoxWithSerum, deserializeMedical3d, freshMedical3d, isBleeding, isBandageDirty, isWoundInfected, knoxHoursLeft, knoxStage, KNOX_STAGE_NAME, removeBandage, serializeMedical3d, startAntibiotics, tickMedical3d, WOUND_NAME3D, woundSummary, type KnoxStage } from './medical3d';
import { LivingWorld3D } from './world3d';
import {
  ANIMALS3D, ANIMAL_NAME_3D, animalsForZone,
  butcherYield3D, butcherYieldText3D, carcassesForZone, countAnimalsNear3D,
  findButcherTool3D, isAnimalNightHour3D, mergeAnimalSave, mergeCarcassSave,
  pickAnimalSpawn3D, rabbitCountForDay3D, snapshotAnimalStore, snapshotCarcassStore,
  type AnimalCarcass3D, type AnimalKind3D, type PlacedAnimalSave, type PlacedCarcassSave,
} from './animals3d';
// loop10-dog: chó đồng hành thuần hóa bằng Thịt tươi (pure module).
import {
  DOG3D, dogBagAdd3D, dogBagRemove3D, dogBagWeightKg3D,
  feedDog3D, feedTamedDog3D, mergeDogSave, newDog3D, releaseDog3D,
  tameChance3D, tickDog3D, tickDogHunger3D, wildDogCountForZone,
  type DogState,
} from './dog3d';
import { Coop3DManager, initMobileTouch3D } from './mobileAndCoop3d';
import { playBark, playGunshot, playHitThud, playHurt, playLootChime, playMeleeSwing } from './sfx3d';
import { NOISE_RADIUS_3D, ZAI, ZombieAi3D, segmentCrossesBlocked, type AiEvent, type AiWorld } from './zombieAi3d';
import { createSpatialIndex, type SpatialIndex } from './spatial3d';
import {
  LIVE_CAP, NEAR_TARGET, PER_TICK_CAP, RENDER_HIDE_DIST_SQ, SEPARATION_DIST, TIER2_DIST_SQ, ZOMBIE_SLOTS,
  dematerialize, deserializeZombiePop, initZombiePop, materialize, metaCellKey, migrateMeta,
  noteKill, respawnMeta, separationPush, shouldStepTier, totalZombies, touchCellsNear, serializeZombiePop,
  zombieTierFor, zombieTierForSq, type LiveCellCount, type MetaCell, type PlannedSpawn, type ZombiePop,
} from './zombiePop3d';
import {
  RADIO3D, RADIO_ITEMS, deserializeRadio, freshRadio3d,
  heliWillFly, nearestHerd, rainWillFall, serializeRadio, supplyDropWillHappen, tickRadio,
} from './radio3d';
import {
  BARTER3D, barterUnitValue, barterVerdict, deserializeNpcBarter3D,
  executeBarter3D, freshNpcBarter3D, isNpcRefusing, maybeUnlockRare3D,
  npcBarterRoleForIndex, serializeNpcBarter3D,
  type BarterStack, type NpcBarterState,
} from './barter3d';
import {
  TRADER3D, TRADER_ACCEPTED_PAYMENT, TRADER_ITEMS, TRADER_SPOTS,
  applyTradeToStock, checkTrade, deserializeTrader, ensureTraderForDay,
  freshTrader3d, resolveTraderAnchor, serializeTrader, traderValue,
  type TraderAnchor, type TraderState3D, type TradeLine,
} from './trader3d';
import {
  SUPPLYDROP3D, SUPPLYDROP_ITEMS, cratesForZone, dropAreaName,
  mergeSupplyDropSave, nearestUnopenedCrate, newSupplyDropCrate,
  openSupplyDrop, pickSupplyDropSpot, unopenedCountForZone,
  type SupplyDropCrate,
} from './supplydrop3d';
// loop12-pillar2: loot xác zombie + báo động nhà + leo cửa sổ / mảnh
// kính vỡ — module thuần (xem pillar2_3d.ts, header ghi rõ chỗ nào là
// thiết kế mới không phải vanilla).
import {
  ALARM3D, CORPSE3D, WINDOWCLIMB3D, advanceGameClock,
  alarmShouldReEmit, closestBoundaryPoint, corpseAgeDays, corpseLootForAge,
  corpsesForZone, houseHasAlarm, mergeAlarmSave,
  mergeCorpseSave, nearestCorpse, purgeExpiredCorpses, ringingAlarmForHouse,
  rollCorpseLoot, rollZombieRole, windowClimbCut,
  type Corpse3D, type HouseAlarm3D,
} from './pillar2_3d';
import {
  QUEST3D, checkQuestDelivery, completeQuest, deserializeQuest,
  ensureQuestForDay, freshRadioQuest3d, markQuestBroadcast,
  pendingQuestBroadcast, questGiverName, questSpotLabel,
  resolveQuestAnchor, serializeQuest,
  type RadioQuestState3D,
} from './radioquest3d';
// loop9-escape: chiến dịch thoát khỏi Hà Nội — "Chuyến bay cuối
// cùng" (escape3d.ts): nghe đài liên lạc đoàn cứu hộ (ngày 5) ->
// gom hành trang -> bàn giao ở Sân ga Hà Nội -> lên trực thăng
// trong khung 14:00–15:00 ngày bay (8, 11, 14...) -> màn hình thắng.
import {
  ESCAPE3D, ESCAPE_CHECKLIST, advanceContact,
  checkBoarding, checkHandIn, checkPrep, checklistStatus,
  completeBoarding, completeHandIn, deserializeEscape,
  ensureEscapeForDay, escapeHordeSize, escapeHudLines,
  freshEscape3d, isFlightDay, markEscapeBroadcast, markMissed,
  nextFlightDay, pendingEscapeBroadcast, resolveEscapeAnchor,
  serializeEscape,
  type EscapeState3D,
} from './escape3d';
// loop-autotest: bộ tự kiểm trong game (?debug=1&autotest=...) — chỉ
// lấy helper thuần (tên test, tính mốc phát sóng, format dòng kết quả);
// phần lái game nằm trong chính file này (cần hàm nội bộ).
import { formatAutotestLine, minutesToNextBroadcastSlot, parseAutotestParam } from './autotest3d';
// Pillar A1 (phase 2): lén lút + rig số liệu — module thuần
// (stealth3d.ts); mesh rig + zombie 3 phần + phím [Ctrl] ở dưới.
import { footstepNoiseRadius3d, isAttackFromBehind3d, meleeDamageWithBackstab3d, moveSpeed3d, sightRange3d, STEALTH3D } from './stealth3d';
import {
  ALARM_HOUR_MAX as SLEEP_ALARM_MAX, ALARM_HOUR_MIN as SLEEP_ALARM_MIN,
} from '../press';
import {
  freshSleepSave3D, resolveSleep3D, sleepRestoreFor3D, sleepSaveFromSave,
  SLEEP_BED_REACH_M, SLEEP_HOURS_3D, SLEEP_HOUSE_GATE_M, SLEEP_VEHICLE_GATE_M,
  SLEEP_VEHICLE_REACH_M, SLEEP_WOKEN_RADIUS_M, SLEEP_DRUNK_WINDOW_MIN,
  SLEEP_SORE_FATIGUE, SLEEP_SPOT3D,
  type SleepSave3D, type SleepSpot3D,
} from './sleep3d';
import {
  SIEGE3D, STORM3D, deserializeSiege, freshSiege3d,
  lightningFleeTarget, lightningStrikesThisHour, pickSiegeSpots,
  serializeSiege, siegeNightOngoing, siegeShouldDisperse, siegeSize,
  siegeWillHappen, stormBarrelFillMult, stormHearingRadius,
  stormWillHappen,
  type SiegeState3D,
} from './siege3d';

// --- Item Catalog (real weight-based inventory matching 2D survival) --------
interface ItemDef {
  id: string;
  name: string;
  weight: number;
  kind: 'weapon' | 'food' | 'water' | 'med' | 'ammo' | 'mat' | 'book' | 'throwable';
  desc: string;
  dmg?: number;
  range?: number;
  cd?: number;
  melee?: boolean;
  ammoId?: string;
  pellets?: number;
  spread?: number;
  noise?: number;
}

const ITEMS: Record<string, ItemDef> = {
  bat: { id: 'bat', name: '🏏 Gậy bóng chày', weight: 1.5, kind: 'weapon', desc: 'Cận chiến cân bằng (32 DMG)', dmg: 32, range: 3.1, cd: 0.44, melee: true, noise: 8 },
  axe: { id: 'axe', name: '🪓 Rìu cứu hỏa', weight: 2.6, kind: 'weapon', desc: 'Sát thương cao, quét rộng (55 DMG)', dmg: 55, range: 3.6, cd: 0.62, melee: true, noise: 10 },
  pistol: { id: 'pistol', name: '🔫 Súng lục 9mm', weight: 1.2, kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', dmg: 44, range: 34, cd: 0.28, melee: false, ammoId: 'ammo9', pellets: 1, spread: 0.04, noise: 48 },
  shotgun: { id: 'shotgun', name: '💥 Súng Shotgun', weight: 3.2, kind: 'weapon', desc: 'Bắn 5 viên tỏa cực mạnh (dùng Đạn Shotgun)', dmg: 34, range: 22, cd: 0.78, melee: false, ammoId: 'shells', pellets: 5, spread: 0.22, noise: 72 },
  ammo9: { id: 'ammo9', name: '🔸 Đạn 9mm', weight: 0.03, kind: 'ammo', desc: 'Dùng cho Súng lục 9mm' },
  shells: { id: 'shells', name: '🔴 Đạn Shotgun', weight: 0.06, kind: 'ammo', desc: 'Dùng cho Súng Shotgun' },
  canned_food: { id: 'canned_food', name: '🥫 Đồ hộp', weight: 0.6, kind: 'food', desc: '+38 Đói, +6 Máu' },
  raw_meat: { id: 'raw_meat', name: '🥩 Thịt tươi', weight: 0.5, kind: 'food', desc: 'Nên nấu chín trong [K] trước khi ăn' },
  cooked_food: { id: 'cooked_food', name: '🍖 Món nướng nóng', weight: 0.5, kind: 'food', desc: '+55 Đói, +15 Máu' },
  fish: { id: 'fish', name: '🐟 Cá tươi', weight: 0.5, kind: 'food', desc: 'Nướng lên trong [K] để ăn' },
  // loop1-farming: seeds + worms loot from containers (see loot3d.ts)
  // or dug up while digging a plot; harvested veg is eaten raw.
  seed_cabbage: { id: 'seed_cabbage', name: '🌱 Hạt bắp cải', weight: 0.05, kind: 'mat', desc: 'Gieo xuống luống đã đào [E] (chín sau 7 ngày)' },
  seed_carrot: { id: 'seed_carrot', name: '🌱 Hạt cà rốt', weight: 0.05, kind: 'mat', desc: 'Gieo xuống luống đã đào [E] (chín sau 10 ngày)' },
  seed_potato: { id: 'seed_potato', name: '🌱 Hạt khoai tây', weight: 0.05, kind: 'mat', desc: 'Gieo xuống luống đã đào [E] (chín sau 12 ngày)' },
  seed_tomato: { id: 'seed_tomato', name: '🌱 Hạt cà chua', weight: 0.05, kind: 'mat', desc: 'Gieo xuống luống đã đào [E] (chín sau 14 ngày)' },
  worm: { id: 'worm', name: '🪱 Giun', weight: 0.05, kind: 'mat', desc: 'Mồi câu cá — đứng sát bờ hồ bấm [E]' },
  // loop4-forage: đồ hái lượm (cỏ/công viên [E]) + vật liệu bẫy.
  // Hạn hỏng theo cooking3d SPOIL_DAYS_3D (quả/nấm 2 ngày, thảo
  // mộc/sả 5 ngày); nấm độc ăn sống ngộ độc, nướng [K] thì an toàn.
  berries: { id: 'berries', name: '🫐 Quả dại', weight: 0.2, kind: 'food', desc: '+15 Đói, +2 Máu (hái trong công viên)' },
  mushroom: { id: 'mushroom', name: '🍄 Nấm', weight: 0.2, kind: 'food', desc: '+20 Đói, +3 Máu' },
  mushroom_toxic: { id: 'mushroom_toxic', name: '☠️ Nấm độc', weight: 0.2, kind: 'food', desc: 'Ăn sống ngộ độc! Nướng [K] thành nấm nướng an toàn' },
  herbs: { id: 'herbs', name: '🌿 Thảo mộc', weight: 0.1, kind: 'food', desc: '+10 Đói, +2 Máu' },
  lemongrass: { id: 'lemongrass', name: '🌱 Sả chanh', weight: 0.1, kind: 'med', desc: 'Dùng: giảm 12 ngộ độc (thuốc B42), +5 Đói' },
  branch: { id: 'branch', name: '🌿 Cành cây', weight: 0.4, kind: 'mat', desc: 'Chế bẫy thỏ/chim [C] (2 cành + dây thừng/chỉ)' },
  stone: { id: 'stone', name: '🪨 Đá', weight: 0.5, kind: 'mat', desc: 'Đá nhặt trong công viên' },
  trap_snare: { id: 'trap_snare', name: '🪤 Bẫy thỏ', weight: 0.6, kind: 'mat', desc: 'Bẫy đã chế — đặt ngoài trời gần cỏ [E] để bắt thỏ/chuột' },
  trap_bird: { id: 'trap_bird', name: '🪤 Bẫy chim', weight: 0.5, kind: 'mat', desc: 'Bẫy đã chế — đặt ngoài trời gần cỏ [E] để bắt chim' },
  // loop6-rainbarrel: thùng hứng nước mưa đã chế — đặt ngoài trời
  // [E] để hứng mưa (100 đơn vị = 10 chai); uống/tưới từ thùng [E].
  rain_barrel: { id: 'rain_barrel', name: '🛢️ Thùng chứa nước mưa', weight: 2.0, kind: 'mat', desc: 'Thùng đã chế — đặt ngoài trời [E] để hứng nước mưa (tối đa 100 đơn vị = 10 chai)' },
  rabbit_pelt: { id: 'rabbit_pelt', name: '🐇 Da thỏ', weight: 0.3, kind: 'mat', desc: 'Da thỏ — xẻ thịt thú / từ bẫy' },
  feather: { id: 'feather', name: '🪶 Lông chim', weight: 0.05, kind: 'mat', desc: 'Lông chim từ bẫy — vật liệu' },
  // loop6-animals: đồ xẻ thịt thú sống (hươu 6 thịt + 1 da hươu +
  // 2 gân + 5 xương; thỏ/hươu con 2 thịt + 1 da thỏ + 1 gân — 2D
  // GĐ74/75/77/78). loop9-hidecraft: da/gân/xương giờ có công thức
  // dùng (cung tên, dao xương, keo xương, bao da, áo da — xem
  // hidecraft3d.ts), không còn là vật liệu dự trữ.
  deer_hide: { id: 'deer_hide', name: '🦌 Da hươu', weight: 0.6, kind: 'mat', desc: 'Da hươu lớn — xẻ thịt hươu' },
  sinew: { id: 'sinew', name: '🧵 Gân thú', weight: 0.1, kind: 'mat', desc: 'Gân thú — xẻ thịt, vật liệu' },
  bone: { id: 'bone', name: '🦴 Xương thú', weight: 0.2, kind: 'mat', desc: 'Xương thú — xẻ thịt hươu, vật liệu' },
  // loop9-hidecraft: món chế từ da/gân/xương (xem hidecraft3d.ts).
  // Cung gỗ là vũ khí tầm xa dùng Tên gỗ (hệ bắn sẵn có: ammoId +
  // pellets + spread, im lặng noise 6); dao xương vừa cận chiến
  // vừa xẻ thịt được (BUTCHER_TOOL_IDS_3D); bao da + áo da là đồ
  // thụ động mang trong túi (xem effMaxWeightKg / biteDamageWithVest).
  bowstring: { id: 'bowstring', name: '🧵 Dây cung', weight: 0.05, kind: 'mat', desc: 'Dây cung bằng gân thú — chế cung gỗ [C]' },
  bow: { id: 'bow', name: '🏹 Cung gỗ', weight: 0.8, kind: 'weapon', desc: 'Bắn tầm xa, im lặng (dùng Tên gỗ) (30 DMG)', dmg: 30, range: 26, cd: 0.9, melee: false, ammoId: 'arrow', pellets: 1, spread: 0.06, noise: 6 },
  arrow: { id: 'arrow', name: '🏹 Tên gỗ', weight: 0.05, kind: 'ammo', desc: 'Dùng cho Cung gỗ' },
  bone_glue: { id: 'bone_glue', name: '🧴 Keo xương', weight: 0.2, kind: 'mat', desc: 'Keo nấu từ xương thú — chế áo da thô [C]' },
  bone_knife: { id: 'bone_knife', name: '🦴 Dao xương', weight: 0.4, kind: 'weapon', desc: 'Dao tự chế từ xương, xẻ thịt thú được (25 DMG)', dmg: 25, range: 2.8, cd: 0.42, melee: true, noise: 5 },
  leather_pouch: { id: 'leather_pouch', name: '🎒 Bao da', weight: 0.4, kind: 'mat', desc: 'Mang trong túi: sức chứa +4 kg (không cần mặc)' },
  leather_vest: { id: 'leather_vest', name: '🦺 Áo da thô', weight: 1.2, kind: 'mat', desc: 'Mang trong túi: zombie cắn nhẹ hơn 30% (10 → 7 máu)' },
  // loop12-A3: quần áo mặc được theo slot Đầu/Thân/Tay/Chân (xem
  // clothing3d.ts) — mặc trong túi [I], đỡ cắn theo vùng, giữ ấm +
  // chống ướt, có độ bền + vá được. Giáp da thú CHỈ chế được [C]
  // (2 Da hươu + 2 Gân thú + 1 Chỉ), không lục ra.
  moto_helmet: { id: 'moto_helmet', name: '🪖 Mũ bảo hiểm', weight: 1.0, kind: 'mat', desc: 'Mặc (Đầu): đỡ cắn 15% mọi vùng, ấm +1°C, chống ướt 10%' },
  winter_beanie: { id: 'winter_beanie', name: '🧶 Mũ len', weight: 0.1, kind: 'mat', desc: 'Mặc (Đầu): ấm +2°C' },
  winter_jacket: { id: 'winter_jacket', name: '🧥 Áo khoác đông', weight: 1.2, kind: 'mat', desc: 'Mặc (Thân): đỡ cắn 25% thân/tay, ấm +4°C, chống ướt 20%' },
  leather_jacket: { id: 'leather_jacket', name: '🧥 Áo khoác da', weight: 1.5, kind: 'mat', desc: 'Mặc (Thân): đỡ cắn 35% thân/tay, ấm +2°C, chống ướt 30%' },
  hide_armor: { id: 'hide_armor', name: '🛡️ Giáp da thú', weight: 2.0, kind: 'mat', desc: 'Mặc (Thân): đỡ cắn 55% thân/tay, ấm +2°C — chỉ chế được [C]' },
  work_gloves: { id: 'work_gloves', name: '🧤 Găng tay lao động', weight: 0.2, kind: 'mat', desc: 'Mặc (Tay): đỡ cắn 20% tay (khi không mặc áo), ấm +1°C' },
  military_boots: { id: 'military_boots', name: '🥾 Ủng quân đội', weight: 1.0, kind: 'mat', desc: 'Mặc (Chân): đỡ cắn 30% chân, ấm +1°C, chống ướt 30%' },
  cabbage: { id: 'cabbage', name: '🥬 Bắp cải', weight: 0.4, kind: 'food', desc: '+30 Đói, +4 Máu' },
  carrot: { id: 'carrot', name: '🥕 Cà rốt', weight: 0.3, kind: 'food', desc: '+30 Đói, +4 Máu' },
  potato: { id: 'potato', name: '🥔 Khoai tây', weight: 0.4, kind: 'food', desc: '+30 Đói, +4 Máu' },
  tomato: { id: 'tomato', name: '🍅 Cà chua', weight: 0.3, kind: 'food', desc: '+30 Đói, +4 Máu' },
  water_bottle: { id: 'water_bottle', name: '💧 Chai nước suối', weight: 0.5, kind: 'water', desc: '+45 Khát, +25 Thể lực' },
  bandage: { id: 'bandage', name: '🩹 Băng gạc', weight: 0.15, kind: 'med', desc: 'Cầm máu & hồi Máu' },
  antibiotic: { id: 'antibiotic', name: '💊 Thuốc kháng sinh', weight: 0.1, kind: 'med', desc: 'Chữa nhiễm trùng vết thương, làm chậm Knox 12h' },
  plank: { id: 'plank', name: '🪵 Ván gỗ', weight: 1.0, kind: 'mat', desc: 'Đóng ván cửa [B] hoặc xây tường [C]' },
  scrap: { id: 'scrap', name: '🔩 Phế liệu', weight: 0.6, kind: 'mat', desc: 'Chế tạo máy phát điện & nâng cấp vũ khí' },
  cloth: { id: 'cloth', name: '🧵 Vải sạch', weight: 0.15, kind: 'mat', desc: 'Chế băng gạc hoặc Molotov' },
  fuel: { id: 'fuel', name: '⛽ Can xăng', weight: 1.8, kind: 'mat', desc: 'Đổ xăng xe [R], máy phát điện hoặc Molotov' },
  molotov: { id: 'molotov', name: '🔥 Chai xăng Molotov', weight: 0.7, kind: 'throwable', desc: 'Ném đốt cả đàn zombie' },
  skill_book: { id: 'skill_book', name: '📖 Sách kỹ năng', weight: 0.5, kind: 'book', desc: 'Đọc để nhận +120 XP kỹ năng' },
  // loop2-content: +20 món (28 -> 48). Vũ khí theo vanilla/2D; đồ ăn/thuốc
  // có hiệu ứng thật trong useInventoryItem; vật liệu dùng cho công thức mới.
  katana: { id: 'katana', name: '🗡️ Katana', weight: 1.4, kind: 'weapon', desc: 'Kiếm Nhật sắc bén, sát thương cao (70 DMG)', dmg: 70, range: 3.4, cd: 0.5, melee: true, noise: 6 },
  hammer: { id: 'hammer', name: '🔨 Búa', weight: 1.2, kind: 'weapon', desc: 'Búa đóng đinh, vừa đánh vừa chế đồ (28 DMG)', dmg: 28, range: 2.9, cd: 0.42, melee: true, noise: 8 },
  screwdriver: { id: 'screwdriver', name: '🪛 Tua-vít', weight: 0.3, kind: 'weapon', desc: 'Tua-vít nhọn, đánh nhanh (18 DMG)', dmg: 18, range: 2.6, cd: 0.34, melee: true, noise: 4 },
  saw: { id: 'saw', name: '🪚 Cưa tay', weight: 0.9, kind: 'weapon', desc: 'Cưa răng sắc (22 DMG)', dmg: 22, range: 2.9, cd: 0.46, melee: true, noise: 8 },
  wrench: { id: 'wrench', name: '🔧 Cờ-lê', weight: 0.8, kind: 'weapon', desc: 'Cờ-lê sắt chắc tay (24 DMG)', dmg: 24, range: 2.9, cd: 0.42, melee: true, noise: 8 },
  crowbar: { id: 'crowbar', name: '⛏️ Xà-beng', weight: 1.8, kind: 'weapon', desc: 'Xà-beng dài, tầm đánh xa (38 DMG)', dmg: 38, range: 3.3, cd: 0.5, melee: true, noise: 9 },
  spear: { id: 'spear', name: '🔱 Giáo', weight: 1.1, kind: 'weapon', desc: 'Giáo tự chế, tầm đánh xa nhất (45 DMG) — chỉ chế được, không lục ra', dmg: 45, range: 3.8, cd: 0.55, melee: true, noise: 7 },
  torch: { id: 'torch', name: '🔥 Đuốc', weight: 0.6, kind: 'weapon', desc: 'Đuốc cháy — vừa đánh (20 DMG) vừa soi đường đêm khi cầm tay', dmg: 20, range: 2.9, cd: 0.45, melee: true, noise: 5 },
  nails: { id: 'nails', name: '📌 Đinh', weight: 0.2, kind: 'mat', desc: 'Đóng bảng đinh chắn cửa, chế tua-vít/cờ-lê' },
  rope: { id: 'rope', name: '🪢 Dây thừng', weight: 0.5, kind: 'mat', desc: 'Buộc giáo, chế đồ — chắc như dây thừng Hà Nội' },
  tape: { id: 'tape', name: '📦 Băng keo', weight: 0.2, kind: 'mat', desc: 'Dán băng keo y tế, đồ thợ điện' },
  thread: { id: 'thread', name: '🧵 Chỉ', weight: 0.05, kind: 'mat', desc: 'Khâu băng vải, buộc cần câu' },
  lighter: { id: 'lighter', name: '🔥 Bật lửa', weight: 0.1, kind: 'mat', desc: 'Nhóm đuốc & Molotov' },
  flashlight: { id: 'flashlight', name: '🔦 Đèn pin', weight: 0.4, kind: 'mat', desc: 'Có trong túi mới bấm [F] bật đèn được' },
  // loop7-sleep: đồng hồ báo thức — loot ở kệ/bàn (xem loot3d.ts),
  // nặng 1.0 đúng vanilla B41/B42 (GĐ62 items.ts ALARM_CLOCK_DEF_ID).
  alarm_clock: { id: 'alarm_clock', name: '⏰ Đồng hồ báo thức', weight: 1.0, kind: 'mat', desc: 'Đặt báo thức 04:00–10:00, dậy đúng giờ (chuông kêu 15m)' },
  rice: { id: 'rice', name: '🍚 Gạo', weight: 0.5, kind: 'food', desc: '+35 Đói, +3 Máu' },
  noodles: { id: 'noodles', name: '🍜 Mì gói', weight: 0.3, kind: 'food', desc: '+30 Đói, +2 Máu' },
  coffee: { id: 'coffee', name: '☕ Cà-phê', weight: 0.3, kind: 'water', desc: '+30 Khát, +40 Thể lực, bớt mệt' },
  beer: { id: 'beer', name: '🍺 Bia', weight: 0.5, kind: 'water', desc: '+20 Khát, +5 Đói, −10 Thể lực' },
  painkillers: { id: 'painkillers', name: '💊 Thuốc giảm đau', weight: 0.1, kind: 'med', desc: '+20 Máu, +10 Thể lực' },
  vitamins: { id: 'vitamins', name: '💊 Vitamin', weight: 0.1, kind: 'med', desc: '+10 Máu, +20 Thể lực' },
  // loop7-seasonal: +4 món (63 -> 67). Bánh chưng/mứt Tết chỉ lục
  // được trong tuần Tết (ngày 45–55); áo mưa lục được quanh năm,
  // nhiều nhất mùa mưa; lì xì mở ra 1–2 món nhỏ. Ô/dù KHÔNG thêm:
  // áo mưa đã gánh vai trò chống ướt (ô chỉ che kém hơn mà trùng
  // công dụng) — lì xì là món Tết đặc trưng hơn nên giữ trong 4 món.
  banh_chung: { id: 'banh_chung', name: '🍚 Bánh chưng', weight: 0.8, kind: 'food', desc: '+40 Đói, +4 Máu — hỏng sau 4 ngày (chỉ có dịp Tết)' },
  mut_tet: { id: 'mut_tet', name: '🍬 Mứt Tết', weight: 0.2, kind: 'food', desc: '+15 Đói, +2 Máu — đồ khô, để lâu được (chỉ có dịp Tết)' },
  raincoat: { id: 'raincoat', name: '🌧️ Áo mưa', weight: 0.6, kind: 'mat', desc: 'Mang trong túi: đi mưa ướt chậm hơn 70% (không cần mặc)' },
  li_xi: { id: 'li_xi', name: '🧧 Bao lì xì', weight: 0.05, kind: 'mat', desc: 'Dùng trong túi: mở ra 1–2 món nhỏ ngẫu nhiên (chỉ có dịp Tết)' },
};
// loop2-cooking: món nấu mới (cá nướng, súp, hầm) định nghĩa trong
// cooking3d.ts — merge 1 dòng, không sửa literal ITEMS ở trên.
Object.assign(ITEMS, COOKING_ITEMS);

interface InvStack { id: string; qty: number; }

// --- Character Creation Data (matching 2D CreationScene) --------------------
// loop11-starter — BỘ ĐỒ KHỞI ĐẦU CHUNG (port 2D GĐ82, MapScene.ts
// create): MỌI nhân vật mới đều có bộ này TRÊN CÙNG kit nghề —
// trước đây 3D chỉ cấp kit nghề nên nghề mặc định 'unemployed' chỉ
// có canned 1 + water 1 + bandage 1 = 1,25 kg (kiểm mắt đợt 6 thấy
// 1,3 kg, không katana/súng lục), trong khi 2D GĐ82 cho mọi nhân
// vật katana + súng lục 9mm nạp sẵn 15 viên + 15 viên rời + đồ hộp
// + nước + đèn pin. Không phải thiết kế cố tình khác 2D (không có
// comment nào nói 3D bắt đầu tay không; animals3d.ts còn mặc định
// "a starting character can hold" Katana/Rìu) — đây là thiếu sót
// port từ bản viết lại rút gọn, sửa ở đây.
// Ánh xạ đạn: 2D có cơ chế băng đạn (pistol.ammo = 15 trong súng +
// 15 viên rời trong túi); 3D KHÔNG có băng đạn — mỗi phát bắn trừ
// 1 ammo9 trong túi (dòng bắn ở dưới) — nên 15 + 15 gộp thành
// 30 viên ammo9 trong túi, cùng tổng 30 phát bắn.
// Trọng lượng (theo ITEMS 3D): katana 1,4 + pistol 1,2 + ammo9
// 30×0,03 = 0,9 + canned 0,6 + water 0,5 + flashlight 0,4 = 5,0 kg.
// Kit nghề nặng nhất sau fix là thợ cơ khí 4,4 kg nên tổng nặng
// nhất 9,4 kg < 10 kg (trần yếu nhất: Weak −2 kg) — addItem chặn
// vượt trần nên tổng vượt là mất đồ lúc tạo nhân vật (xem
// check_starter3d.mjs). Katana đứng ĐẦU để addItem tự cầm vũ khí
// đầu tiên (equippedId) — khớp 2D (equippedWeapon = katana).
const UNIVERSAL_START: { id: string; qty: number }[] = [
  { id: 'katana', qty: 1 },
  { id: 'pistol', qty: 1 },
  { id: 'ammo9', qty: 30 },
  { id: 'canned_food', qty: 1 },
  { id: 'water_bottle', qty: 1 },
  { id: 'flashlight', qty: 1 },
];
const OCCUPATIONS = [
  { id: 'unemployed', name: 'Người dân Hà Nội', pts: 4, desc: 'Cân bằng, thêm 4 điểm chọn đặc điểm.', start: [{ id: 'canned_food', qty: 1 }, { id: 'water_bottle', qty: 1 }, { id: 'bandage', qty: 1 }] },
  { id: 'firefighter', name: 'Lính cứu hỏa', pts: 0, desc: 'Khởi đầu có Rìu cứu hỏa, +20% cận chiến & +15 Máu.', start: [{ id: 'axe', qty: 1 }, { id: 'bandage', qty: 2 }, { id: 'water_bottle', qty: 1 }] },
  // loop11-starter: súng lục + đạn 9mm giờ nằm trong bộ đồ chung
  // UNIVERSAL_START (mọi nghề đều có), nên kit nghề công an bỏ
  // pistol/ammo9 — giữ bat ×1 như kit police 2D + bandage ×1
  // (để nguyên pistol trong kit nghề sẽ thành 2 khẩu trong túi).
  { id: 'police', name: 'Công an phường', pts: -2, desc: 'Khởi đầu có Gậy bóng chày (súng lục 9mm nằm trong bộ đồ chung).', start: [{ id: 'bat', qty: 1 }, { id: 'bandage', qty: 1 }] },
  { id: 'doctor', name: 'Bác sĩ Bạch Mai', pts: 0, desc: 'Băng bó hồi gấp đôi máu, có sẵn Băng gạc & Thuốc.', start: [{ id: 'bandage', qty: 4 }, { id: 'antibiotic', qty: 2 }, { id: 'water_bottle', qty: 1 }] },
  // loop11-starter: kit thợ cơ khí gọn lại cho vừa trần khi cộng
  // bộ chung 5,0 kg — bỏ bat (katana chung đã gánh cận chiến),
  // plank 4→2, scrap 3→1: 2,0 + 1,8 + 0,6 = 4,4 kg, tổng nặng
  // nhất 9,4 kg < 10 kg (trần Weak). Kit cũ 9,1 kg + bộ chung
  // 5,0 kg = 14,1 kg sẽ bị addItem chặn mất đồ lúc tạo nhân vật.
  { id: 'mechanic', name: 'Thợ cơ khí', pts: 0, desc: 'Khởi đầu có Ván gỗ ×2, Can xăng & Phế liệu, lái xe ít tốn xăng.', start: [{ id: 'plank', qty: 2 }, { id: 'fuel', qty: 1 }, { id: 'scrap', qty: 1 }] },
  // loop2-content: +4 nghề (5 -> 9). Nghề mạnh (Lv.2 kỹ năng ngay từ đầu)
  // thì ít điểm chọn trait hơn (nurse pts -1); còn lại pts 0 như vanilla.
  { id: 'farmer', name: 'Nông dân', pts: 0, desc: 'Khởi đầu có hạt giống & giun, Sinh tồn lên Lv.2 ngay.', start: [{ id: 'seed_cabbage', qty: 2 }, { id: 'seed_carrot', qty: 2 }, { id: 'seed_potato', qty: 1 }, { id: 'worm', qty: 2 }, { id: 'canned_food', qty: 1 }] },
  { id: 'chef', name: 'Đầu bếp', pts: 0, desc: 'Khởi đầu có đồ ăn chín & gạo, Sinh tồn lên Lv.2 ngay.', start: [{ id: 'cooked_food', qty: 2 }, { id: 'canned_food', qty: 2 }, { id: 'rice', qty: 1 }, { id: 'water_bottle', qty: 1 }] },
  { id: 'nurse', name: 'Y tá', pts: -1, desc: 'Băng bó hồi 55 Máu (hơn người thường 40), Y tế lên Lv.2 ngay.', start: [{ id: 'bandage', qty: 3 }, { id: 'antibiotic', qty: 1 }, { id: 'painkillers', qty: 1 }, { id: 'water_bottle', qty: 1 }] },
  { id: 'electrician', name: 'Thợ điện', pts: 0, desc: 'Cơ khí lên Lv.2 ngay, máy phát tự đặt chạy 80% xăng (thường 55%).', start: [{ id: 'scrap', qty: 3 }, { id: 'tape', qty: 2 }, { id: 'screwdriver', qty: 1 }, { id: 'fuel', qty: 1 }] },
];

const TRAITS = [
  { id: 'strong', name: 'Khỏe mạnh', cost: -4, desc: 'Sức chứa túi +4 kg, đánh cận chiến mạnh hơn.' },
  { id: 'runner', name: 'Vận động viên', cost: -3, desc: 'Chạy nhanh hơn & ít tụt thể lực.' },
  { id: 'lucky', name: 'May mắn', cost: -2, desc: 'Tỉ lệ tìm thấy vũ khí & đạn trong tủ cao hơn.' },
  { id: 'hungry', name: 'Hay đói', cost: +2, desc: 'Nhanh đói hơn bình thường (+2 điểm).' },
  { id: 'thirsty', name: 'Hay khát', cost: +2, desc: 'Nhanh khát hơn bình thường (+2 điểm).' },
  { id: 'weak', name: 'Thể trạng yếu', cost: +3, desc: 'Sức chứa túi -2 kg (+3 điểm).' },
  // loop2-content: +6 trait (6 -> 12). MỖI trait có hiệu ứng thật đo được
  // trong code (xem startNewCharacterRun / useInventoryItem / tick /
  // renderCraftModal / effSurvivalLevel) — không trait trang trí.
  { id: 'brave', name: 'Dũng cảm', cost: -3, desc: 'Cận chiến +15% sát thương.' },
  { id: 'cowardly', name: 'Nhát gan', cost: +3, desc: 'Cận chiến −15% sát thương (+3 điểm).' },
  { id: 'fast_reader', name: 'Đọc nhanh', cost: -2, desc: 'Đọc sách nhận +200 XP thay vì +120.' },
  { id: 'outdoorsman', name: 'Dân dã', cost: -3, desc: 'Câu cá cắn câu nhanh hơn, thu hoạch +1, cây lớn nhanh hơn.' },
  { id: 'light_eater', name: 'Ăn ít', cost: -2, desc: 'Đói chậm hơn một phần ba.' },
  { id: 'handy', name: 'Khéo tay', cost: -2, desc: 'Chế tạo nhận XP gấp rưỡi.' },
];
// loop2-radio: radio + pin do radio3d.ts sở hữu (không sửa literal
// ITEMS) — merge 1 dòng để debug cho đồ (?debug=1) tự thấy radio/pin.
Object.assign(ITEMS, RADIO_ITEMS);
// loop5-trader: thuốc lá + huyết thanh (định nghĩa hiển thị) do
// trader3d.ts sở hữu — merge 1 dòng, không sửa literal ITEMS.
Object.assign(ITEMS, TRADER_ITEMS);
// loop5-supplydrop: huyết thanh Knox trong thùng tiếp tế — merge 1
// dòng như radio (không sửa literal ITEMS). Đặt sau TRADER_ITEMS để
// định nghĩa item knox_serum đầy đủ (dùng được) thắng định nghĩa
// hiển thị của trader.
Object.assign(ITEMS, SUPPLYDROP_ITEMS);

// --- DOM References ---------------------------------------------------------
const wrap = document.getElementById('canvas-wrap')!;
const labelsEl = document.getElementById('labels')!;
const loadingEl = document.getElementById('loading')!;
const hurtEl = document.getElementById('hurt-vignette')!;
const promptEl = document.getElementById('interact-prompt')!;
const toastWrap = document.getElementById('toast-wrap')!;

const screenMenu = document.getElementById('screen-menu')!;
const screenCreate = document.getElementById('screen-create')!;
const hudEl = document.getElementById('hud')!;
const menuContinueBtn = document.getElementById('menu-continue')!;

const hudZone = document.getElementById('hud-zone')!;
const hudClock = document.getElementById('hud-clock')!;
// loop10-autosave: giờ thật của lần lưu gần nhất (xem saveGame).
const hudSave = document.getElementById('hud-save')!;
const hudStreet = document.getElementById('hud-street')!;
const hudWeather = document.getElementById('hud-weather')!;
const hudEnv = document.getElementById('hud-env')!;
const hudIndoor = document.getElementById('hud-indoor')!;
const hudWeapon = document.getElementById('hud-weapon')!;
const hudWeight = document.getElementById('hud-weight')!;
const hudSerum = document.getElementById('hud-serum')!;
const hudZ = document.getElementById('hud-z')!;
const hudKills = document.getElementById('hud-kills')!;
const stFps = document.getElementById('st-fps')!;
const stDc = document.getElementById('st-dc')!;
const moodlesEl = document.getElementById('moodles')!;

const barHp = document.getElementById('bar-hp')!;
const barFood = document.getElementById('bar-food')!;
const barWater = document.getElementById('bar-water')!;
const barStam = document.getElementById('bar-stam')!;
const valHp = document.getElementById('val-hp')!;
const valFood = document.getElementById('val-food')!;
const valWater = document.getElementById('val-water')!;
const valStam = document.getElementById('val-stam')!;

const modalInv = document.getElementById('modal-inv')!;
const modalLoot = document.getElementById('modal-loot')!;
const modalVehicle = document.getElementById('modal-vehicle')!;
const modalHealth = document.getElementById('modal-health')!;
const modalSkills = document.getElementById('modal-skills')!;
const modalCraft = document.getElementById('modal-craft')!;
const modalCook = document.getElementById('modal-cook')!;
const modalRadio = document.getElementById('modal-radio')!;
const modalBarter = document.getElementById('modal-barter')!;
const modalTrader = document.getElementById('modal-trader')!;
// loop10-dog: modal chó đồng hành (modal-dog trong index.html).
const modalDog = document.getElementById('modal-dog')!;
const modalSleep = document.getElementById('modal-sleep')!;
const modalPause = document.getElementById('modal-pause')!;
const modalGameOver = document.getElementById('modal-gameover')!;
// loop9-escape: màn hình chiến thắng (modal-win trong index.html) —
const modalWin = document.getElementById('modal-win')!;

function showToast(msg: string): void {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastWrap.appendChild(el);
  setTimeout(() => el.remove(), 2450);
}

/** Absolute game-minutes (day * 1440 + minutes): monotonic across
 *  the midnight wrap, used for the generator noise pulse. */
function absGameMinutes(): number {
  return (state.day - 1) * 1440 + state.gameMinutes;
}

// --- Three.js Renderer, Scene & Lights (F4map 3D Engine) --------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe6eef5);
scene.fog = new THREE.FogExp2(0xe8eff5, 0.00045);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 3.0, 1600);

const hemiLight = new THREE.HemisphereLight(0xeaf4ff, 0x8896a8, 0.92);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfffdf8, 1.38);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 900;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.04;
scene.add(sunLight);
scene.add(sunLight.target);

const flashlight = new THREE.SpotLight(0xfff2cc, 0, 58, Math.PI / 4.6, 0.48, 1.15);
scene.add(flashlight, flashlight.target);

const muzzleLight = new THREE.PointLight(0xffb84d, 0, 18);
scene.add(muzzleLight);

// --- 3D Survivor + Aim + Slash Arc ------------------------------------------
// Pillar A1: nhân vật có khớp (procedural, box + pivot như dog3d.ts —
// KHÔNG tải model ngoài): đầu + tóc, thân, ba-lô, 2 tay + 2 chân có
// pivot ở vai/hông để animation đi/chạy/cúi lén/vung vũ khí/giơ súng.
// Tay phải cầm vũ khí 3D theo state.equippedId (refreshPlayerWeapon
// chạy mỗi frame khi đổi đồ — xem animate). Đồ mặc (leather_vest...)
// KHÔNG có slot mặc trong dữ liệu (chỉ thụ động trong túi, xem
// biteDamageWithVest) nên không vẽ thêm gì lên model.
const playerGroup = new THREE.Group();
const playerRig = {
  hips: null as unknown as THREE.Group,
  torso: null as unknown as THREE.Mesh,
  head: null as unknown as THREE.Mesh,
  hair: null as unknown as THREE.Group,
  armL: null as unknown as THREE.Group,
  armR: null as unknown as THREE.Group,
  legL: null as unknown as THREE.Group,
  legR: null as unknown as THREE.Group,
  weapon: null as unknown as THREE.Group,
};
let walkPhase = 0;
let lastWeaponId: string | null | undefined = undefined;
{
  const skin = new THREE.MeshLambertMaterial({ color: 0xf2cfa8 });
  const shirt = new THREE.MeshLambertMaterial({ color: 0x2f68a8 });
  const pants = new THREE.MeshLambertMaterial({ color: 0x3a3f4a });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x1e1a16 });
  const packMat = new THREE.MeshLambertMaterial({ color: 0x5c4632 });
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.6, 0.36), shirt);
  torso.position.y = 0.32; torso.castShadow = true;
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), packMat);
  pack.position.set(0, 0.34, -0.32); pack.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), skin);
  head.position.y = 0.82; head.castShadow = true;
  const hair = new THREE.Group();
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.5), hairMat);
  hairTop.position.y = 0.16; hairTop.castShadow = true;
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.12), hairMat);
  hairBack.position.set(0, 0.02, -0.22); hairBack.castShadow = true;
  hair.add(hairTop, hairBack);
  hair.position.y = 0.82;
  const mkLimb = (x: number, y: number, w: number, h: number, d: number, mat: THREE.Material): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = -h / 2 + 0.02; m.castShadow = true;
    pivot.add(m);
    return pivot;
  };
  const armL = mkLimb(-0.4, 0.56, 0.18, 0.7, 0.2, shirt);
  const armR = mkLimb(0.4, 0.56, 0.18, 0.7, 0.2, shirt);
  const legL = mkLimb(-0.16, 0, 0.22, 0.88, 0.24, pants);
  const legR = mkLimb(0.16, 0, 0.22, 0.88, 0.24, pants);
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.68, 0.06);
  armR.add(weapon);
  hips.add(torso, pack, head, hair, armL, armR, legL, legR);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 24), new THREE.MeshBasicMaterial({ color: 0xf7d37a, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.18;
  playerGroup.add(hips, ring);
  Object.assign(playerRig, { hips, torso, head, hair, armL, armR, legL, legR, weapon });
}
scene.add(playerGroup);

/** Vũ khí 3D trên tay phải theo state.equippedId — box đơn giản
 *  theo họ vũ khí (lưỡi dài / cán dài / súng / cung), không bịa
 *  item mới: mọi id đều có trong ITEMS. Tay không → không có mesh. */
function refreshPlayerWeapon(): void {
  const w = playerRig.weapon;
  while (w.children.length > 0) w.remove(w.children[0]);
  const id = state.equippedId;
  if (!id) return;
  const def = ITEMS[id];
  if (!def || def.kind !== 'weapon') return;
  const steel = new THREE.MeshLambertMaterial({ color: 0xb9c0c8 });
  const darkSteel = new THREE.MeshLambertMaterial({ color: 0x6e7680 });
  const wood = new THREE.MeshLambertMaterial({ color: 0x7a5230 });
  const gunmetal = new THREE.MeshLambertMaterial({ color: 0x2c2f33 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rz = 0): void => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true;
    w.add(m);
  };
  if (!def.melee) {
    // Súng/cung: thân + nòng hướng về phía trước (+Z local của tay).
    if (id === 'bow') {
      add(new THREE.TorusGeometry(0.42, 0.03, 6, 12, Math.PI), wood, 0, -0.3, 0.1, Math.PI / 2);
      add(new THREE.BoxGeometry(0.03, 0.84, 0.03), wood, 0, -0.3, 0.1);
    } else {
      const long = id === 'shotgun';
      add(new THREE.BoxGeometry(0.09, 0.14, long ? 0.62 : 0.34), gunmetal, 0, -0.12, long ? 0.3 : 0.2);
      add(new THREE.BoxGeometry(0.06, 0.06, long ? 0.5 : 0.26), darkSteel, 0, -0.08, long ? 0.62 : 0.42);
      add(new THREE.BoxGeometry(0.07, 0.2, 0.1), wood, 0, -0.26, 0.02);
    }
    return;
  }
  // Cận chiến: cán + lưỡi (katana lưỡi dài mỏng, rìu đầu nặng,
  // gậy/cán dài, dao ngắn).
  const bladeLen = id === 'katana' ? 0.85 : id === 'spear' ? 0.5 : id === 'crowbar' ? 0.7 : id === 'bat' ? 0.75 : id === 'axe' ? 0.3 : id === 'bone_knife' || id === 'screwdriver' ? 0.3 : 0.45;
  const handleLen = id === 'axe' ? 0.55 : id === 'spear' || id === 'crowbar' ? 0.7 : id === 'bat' ? 0.35 : 0.3;
  if (id === 'axe') {
    add(new THREE.BoxGeometry(0.07, handleLen, 0.07), wood, 0, -0.2 - handleLen / 2, 0);
    add(new THREE.BoxGeometry(0.3, 0.2, 0.05), steel, 0, -0.2 - handleLen, 0.06);
  } else if (id === 'bat') {
    add(new THREE.CylinderGeometry(0.05, 0.07, 0.8, 8), wood, 0, -0.55, 0);
  } else if (id === 'torch') {
    add(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 8), wood, 0, -0.35, 0);
    add(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffa63d }), 0, -0.62, 0);
  } else {
    add(new THREE.BoxGeometry(0.06, handleLen, 0.06), wood, 0, -0.12 - handleLen / 2, 0);
    add(new THREE.BoxGeometry(id === 'katana' ? 0.05 : 0.09, bladeLen, 0.03), steel, 0, -0.12 - handleLen - bladeLen / 2, 0);
  }
}

/** loop12-A3: vẽ đồ đang mặc lên rig A1 (box phủ lên khớp sẵn có,
 *  không tải model ngoài — như refreshPlayerWeapon). Mỗi món là 1
 *  box hơi lớn hơn chi tương ứng, màu riêng theo món; tay áo phủ
 *  lên pivot tay, ủng phủ lên cuối pivot chân nên xoay theo
 *  animation đi/chạy/cúi lén. Gọi sau mỗi lần mặc/tháo/vá hỏng và
 *  sau load save. */
function refreshPlayerClothing(): void {
  const tag = 'clothing';
  const clearFrom = (g: THREE.Group): void => {
    for (let i = g.children.length - 1; i >= 0; i--) {
      if ((g.children[i] as THREE.Mesh).userData?.[tag]) g.remove(g.children[i]);
    }
  };
  for (const g of [playerRig.hips, playerRig.armL, playerRig.armR, playerRig.legL, playerRig.legR]) clearFrom(g);
  const add = (parent: THREE.Group, geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number): void => {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
    m.position.set(x, y, z); m.castShadow = true; m.userData[tag] = true;
    parent.add(m);
  };
  const worn = clothingWorn;
  // Đầu: mũ bảo hiểm (vỏ + vành) / mũ len (trùm kín đầu).
  if (worn.head?.id === 'moto_helmet') {
    add(playerRig.hips, new THREE.BoxGeometry(0.56, 0.2, 0.56), 0x8a1f1f, 0, 0.98, 0);
    add(playerRig.hips, new THREE.BoxGeometry(0.62, 0.05, 0.62), 0x8a1f1f, 0, 0.88, 0);
  } else if (worn.head?.id === 'winter_beanie') {
    add(playerRig.hips, new THREE.BoxGeometry(0.54, 0.2, 0.54), 0x3d5a80, 0, 0.96, 0);
  }
  // Thân: áo khoác/giáp phủ thân + tay áo phủ 2 pivot tay.
  const torsoColor: Record<string, number> = { winter_jacket: 0x7a2e2e, leather_jacket: 0x4a2f1d, hide_armor: 0x6b5a2e };
  if (worn.torso && torsoColor[worn.torso.id] !== undefined) {
    const c = torsoColor[worn.torso.id];
    add(playerRig.hips, new THREE.BoxGeometry(0.68, 0.64, 0.42), c, 0, 0.32, 0);
    add(playerRig.armL, new THREE.BoxGeometry(0.22, 0.72, 0.24), c, 0, -0.33, 0);
    add(playerRig.armR, new THREE.BoxGeometry(0.22, 0.72, 0.24), c, 0, -0.33, 0);
    if (worn.torso.id === 'hide_armor') {
      // Giáp da thú: thêm miếng vai (khác áo khoác thường).
      add(playerRig.hips, new THREE.BoxGeometry(0.2, 0.1, 0.4), 0x4a3d1e, -0.36, 0.58, 0);
      add(playerRig.hips, new THREE.BoxGeometry(0.2, 0.1, 0.4), 0x4a3d1e, 0.36, 0.58, 0);
    }
  }
  // Tay: găng phủ cuối 2 pivot tay (chỉ khi tay không bị tay áo che).
  if (worn.hands?.id === 'work_gloves' && !worn.torso) {
    add(playerRig.armL, new THREE.BoxGeometry(0.2, 0.16, 0.22), 0x5c4632, 0, -0.7, 0);
    add(playerRig.armR, new THREE.BoxGeometry(0.2, 0.16, 0.22), 0x5c4632, 0, -0.7, 0);
  }
  // Chân: ủng phủ cuối 2 pivot chân.
  if (worn.feet?.id === 'military_boots') {
    add(playerRig.legL, new THREE.BoxGeometry(0.26, 0.2, 0.34), 0x2c2f33, 0, -0.82, 0.03);
    add(playerRig.legR, new THREE.BoxGeometry(0.26, 0.2, 0.34), 0x2c2f33, 0, -0.82, 0.03);
  }
}

/** Animation procedural cho rig player — chạy mỗi frame trong
 *  animate (nhánh đi bộ): chân/tay đung đưa theo phase di chuyển,
 *  cúi lén thì khom + bước ngắn, vung vũ khí thì tay phải chém,
 *  cầm súng thì tay phải giơ ngang ngắm. */
function updatePlayerRig(dt: number, moving: boolean, sprinting: boolean): void {
  const r = playerRig;
  const speed = moving ? (sprinting ? STEALTH3D.runSpeed : STEALTH3D.walkSpeed) * (sneaking ? STEALTH3D.speedMult : 1) : 0;
  if (moving) walkPhase += dt * (2.2 + speed * 0.85);
  const swing = Math.sin(walkPhase);
  const amp = sneaking ? 0.32 : sprinting ? 0.85 : 0.55;
  const crouch = sneaking ? 1 : 0;
  r.hips.position.y = 0.92 - crouch * 0.16 + (moving ? Math.abs(Math.cos(walkPhase)) * 0.03 : 0);
  r.hips.rotation.x = crouch * 0.28;
  r.legL.rotation.x = moving ? swing * amp + crouch * 0.35 : crouch * 0.35;
  r.legR.rotation.x = moving ? -swing * amp + crouch * 0.35 : crouch * 0.35;
  const w = state.equippedId ? ITEMS[state.equippedId] : null;
  const aimingGun = !!w && !w.melee;
  if (state.slashTimer > 0) {
    // Vung vũ khí: tay phải chém từ trên cao xuống (0.13s).
    const p = 1 - state.slashTimer / 0.13;
    r.armR.rotation.x = -2.1 + p * 2.9;
    r.armR.rotation.z = -0.3;
    r.armL.rotation.x = moving ? -swing * amp * 0.7 : 0;
  } else if (aimingGun) {
    // Giơ súng ngắm: tay phải ngang về phía trước, tay trái đỡ.
    r.armR.rotation.x = -Math.PI / 2 + 0.08;
    r.armR.rotation.z = 0;
    r.armL.rotation.x = -Math.PI / 2 + 0.35;
    r.armL.rotation.z = 0.35;
  } else {
    r.armR.rotation.x = moving ? -swing * amp * 0.7 + crouch * 0.5 : crouch * 0.5;
    r.armR.rotation.z = 0;
    r.armL.rotation.x = moving ? swing * amp * 0.7 + crouch * 0.5 : crouch * 0.5;
    r.armL.rotation.z = 0;
  }
  // Vũ khí đổi → build lại mesh tay phải (chỉ khi đổi id).
  if (lastWeaponId !== state.equippedId) {
    lastWeaponId = state.equippedId;
    refreshPlayerWeapon();
  }
}

// Pillar A1: lén lút [Ctrl] là TOGGLE (bấm 1 lần bật, bấm nữa tắt).
// Tốc ×0.56, bước chân ồn 8m → 3m, tầm nhìn zombie ×0.55 (xem
// stealth3d.ts + zombieAi3d.ts). Shift (chạy) hoặc lên xe tự đứng
// dậy — xem animate. Không lưu save (trạng thái phiên chơi).
let sneaking = false;
/** Bật/tắt lén lút — chỉ khi đang chơi, không lái xe. */
function toggleSneak(): void {
  if (gamePhase !== 'playing' || drivingVehicle) return;
  sneaking = !sneaking;
  showToast(sneaking ? '🤫 Lén lút — zombie khó thấy (tầm nhìn ×0.55), bước chân chỉ ồn 3m, tốc ×0.56' : '🚶 Hết lén lút');
  syncHud();
}

// loop5-trader: mesh thương nhân — thân vàng hổ phách + mũ rộng vành +
// vòng vàng đậm, khác hẳn NPC xanh lá chiêu mộ; ẩn khi thương nhân ở
// quận khác (refreshTraderVisual điều khiển).
const traderGroup = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.85, 6, 10), new THREE.MeshLambertMaterial({ color: 0xd4a017 }));
  body.position.y = 0.88; body.castShadow = true;
  const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.2), new THREE.MeshLambertMaterial({ color: 0x7a4a21 }));
  satchel.position.set(0, 1.0, -0.36); satchel.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), new THREE.MeshLambertMaterial({ color: 0xf2cfa8 }));
  head.position.y = 1.66; head.castShadow = true;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.12, 12), new THREE.MeshLambertMaterial({ color: 0x8a6d2b }));
  hat.position.y = 1.88; hat.castShadow = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 24), new THREE.MeshBasicMaterial({ color: 0xffc93c, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.18;
  traderGroup.add(body, satchel, head, hat, ring);
}
traderGroup.visible = false;
scene.add(traderGroup);

// loop6-radioquest: mesh người nhờ giúp qua đài — thân xanh ngọc +
// vòng xanh nhạt, khác hẳn thương nhân vàng hổ phách + NPC xanh lá;
// ẩn khi không có nhiệm vụ mở ở quận này (refreshQuestVisual điều
// khiển). Đứng ở 1 trong 4 điểm hẹn (cùng landmark với thương nhân
// nhưng khác ngày / khác người).
const questGroup = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.85, 6, 10), new THREE.MeshLambertMaterial({ color: 0x2e8b8b }));
  body.position.y = 0.88; body.castShadow = true;
  const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.2), new THREE.MeshLambertMaterial({ color: 0x5b3a1a }));
  satchel.position.set(0, 1.0, -0.36); satchel.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), new THREE.MeshLambertMaterial({ color: 0xf2cfa8 }));
  head.position.y = 1.66; head.castShadow = true;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.1, 12), new THREE.MeshLambertMaterial({ color: 0x1f5f5f }));
  hat.position.y = 1.88; hat.castShadow = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 24), new THREE.MeshBasicMaterial({ color: 0x7fd4ff, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.18;
  questGroup.add(body, satchel, head, hat, ring);
}
questGroup.visible = false;
scene.add(questGroup);

// loop9-escape: dấu điểm hẹn trực thăng ở Sân ga Hà Nội — vòng tròn
// xanh lá "H" trên mặt đất (chỉ mặt đất, không cần người đứng: đoàn
// cứu hộ chỉ tới lúc 14:00 ngày bay). Hiện khi chiến dịch đã tới
// bước ready/wait ở đúng quận Ga Hà Nội (refreshEscapeVisual điều
// khiển); ẩn các bước trước để người chơi không mò tới điểm hẹn sớm
// rồi tưởng bấm [E] là xong.
const escapeGroup = new THREE.Group();
{
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 32), new THREE.MeshBasicMaterial({ color: 0x51ff7a, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.18;
  const inner = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 32), new THREE.MeshBasicMaterial({ color: 0x51ff7a, side: THREE.DoubleSide }));
  inner.rotation.x = -Math.PI / 2; inner.position.y = 0.18;
  escapeGroup.add(ring, inner);
}
escapeGroup.visible = false;
scene.add(escapeGroup);

const aimRing = new THREE.Mesh(
  new THREE.RingGeometry(0.4, 0.58, 20),
  new THREE.MeshBasicMaterial({ color: 0xff5a5a, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }),
);
aimRing.rotation.x = -Math.PI / 2;
aimRing.position.y = 0.24;
scene.add(aimRing);

const slashArc = new THREE.Mesh(
  new THREE.RingGeometry(0.9, 2.8, 16, 1, -Math.PI * 0.42, Math.PI * 0.84),
  new THREE.MeshBasicMaterial({ color: 0xffeaa7, side: THREE.DoubleSide, transparent: true, opacity: 0 }),
);
slashArc.rotation.x = -Math.PI / 2;
slashArc.position.y = 1.05;
scene.add(slashArc);

// --- Instanced 3D Zombies & Blood -------------------------------------------
type ZombieKind = 'walker' | 'runner' | 'brute';
interface Zombie3D {
  x: number; z: number; vx: number; vz: number;
  hp: number; maxHp: number; speed: number; kind: ZombieKind;
  scale: number; alive: boolean; hitFlash: number; atkCd: number; phase: number;
  /** loop12-pillar2: zombie chết đã thành xác lục được (corpse store)
   *  thì ẩn mesh nằm của nó đi, khỏi hiện 2 xác chồng nhau. */
  buried?: boolean;
  /** S9: zombie sự kiện (công thành / bầy cuối) — không đếm trong meta, giết
   *  không trừ meta, không dematerialize khi đi xa. */
  siege?: boolean;
  /** S9: zombie hiện hình từ meta — giết trừ đúng cell gốc (metaCell). */
  fromMeta?: boolean;
  metaCell?: string;
}
const MAX_ZOMBIES = ZOMBIE_SLOTS;
let zombies: Zombie3D[] = [];
/** S3: index zombie sống theo ô 25m (id = slot trong `zombies[]`) —
 *  emitNoise / lửa / NPC bắn / nearestLiveZombieWithin / radio tick
 *  tra theo ô thay vì quét toàn mảng. Chỉ chứa zombie sống; đồng bộ
 *  ở vòng zombie trong animate (update khi di chuyển, remove khi
 *  chết) + insert lúc spawn + clear khi mảng bị xóa. Autotest splice
 *  làm slot dời — animate rebuild khi mảng co lại (zombieIndexLen). */
const zombieIndex: SpatialIndex = createSpatialIndex(25);
/** Độ dài mảng `zombies` ở lần đồng bộ index gần nhất (phát hiện mảng co do splice). */
let zombieIndexLen = 0;
/** S9: dân số zombie toàn thế giới (meta-population, 900 con) —
 *  null cho tới khi nhân vật mới khởi tạo / loadZone restore từ save. */
let zombiePop: ZombiePop | null = null;
/** S9: số frame render từ lúc boot — lệch pha tier AI (tier 1 mỗi
 *  4 frame, tier 2 mỗi 60 frame) + tick meta 1 lần/giây. */
let aiFrameNo = 0;
/** S9: tiếng động lớn (bán kính ≥60m) trong giờ game hiện tại —
 *  runHourlyTick dùng để di cư meta về phía tiếng động rồi xóa. */
let recentLoudNoises: { x: number; z: number; r: number }[] = [];
/** S9: mảng tái dùng cho query separation (không alloc mỗi frame). */
const sepScratch: number[] = [];
/** AI zombie sâu (nghe / điều tra / đập cửa / bầy đàn) — xem zombieAi3d.ts. */
const zombieAi = new ZombieAi3D();
/** Bộ tích lũy tiếng máy xe (phát tiếng ồn mỗi 0.5s khi đang lái nhanh). */
let carNoiseAcc = 0;
/** Thời điểm (ms) có tiếng đập cửa/kính gần nhất — hiện moodle 8s. */
let lastDoorBangAtMs = 0;
const zombieHeadMesh = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.3, 8, 8),
  new THREE.MeshLambertMaterial({ color: 0xffffff }),
  MAX_ZOMBIES,
);
const zombieBodyMesh = new THREE.InstancedMesh(
  new THREE.CapsuleGeometry(0.36, 0.82, 5, 8),
  new THREE.MeshLambertMaterial({ color: 0xffffff }),
  MAX_ZOMBIES,
);
const zombieArmsMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.66, 0.18, 0.5),
  new THREE.MeshLambertMaterial({ color: 0xffffff }),
  MAX_ZOMBIES,
);
zombieHeadMesh.castShadow = true;
zombieBodyMesh.castShadow = true;
zombieArmsMesh.castShadow = true;
scene.add(zombieHeadMesh, zombieBodyMesh, zombieArmsMesh);
// O1b: trạng thái render từng slot zombie — 0 = chưa ghi lần nào
// (mesh mới tạo có matrix identity ở gốc, frame đầu phải ghi hết;
// Uint8Array khởi tạo toàn 0 nên không cần constant riêng), 1 = đang
// hiện sống, 2 = xác nằm, 3 = đang ẩn. Vòng zombie chỉ ghi lại
// matrix/color khi trạng thái slot đổi (slot trống/ẩn/xác đã ghi rồi
// thì bỏ qua setMatrixAt); giữ đúng 256 slot / 3 draw call.
const ZSLOT_VISIBLE = 1;
const ZSLOT_CORPSE = 2;
const ZSLOT_HIDDEN = 3;
const zombieSlotState = new Uint8Array(MAX_ZOMBIES);

const Z_COLORS: Record<ZombieKind, THREE.Color> = {
  walker: new THREE.Color(0x5a7c4e),
  runner: new THREE.Color(0xb84238),
  brute: new THREE.Color(0x4a4258),
};
const Z_FLASH = new THREE.Color(0xffffff);
const Z_DEAD = new THREE.Color(0x3a2a2a);

interface Tracer { line: THREE.Line; ttl: number; }
const tracers: Tracer[] = [];
interface BloodDot { x: number; y: number; z: number; vx: number; vy: number; vz: number; ttl: number; }
const MAX_BLOOD = 100;
const bloodDots: BloodDot[] = [];
const bloodMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshBasicMaterial({ color: 0xaa1616 }), MAX_BLOOD);
scene.add(bloodMesh);
// O1b: số giọt máu frame trước — khởi tạo = MAX_BLOOD để frame đầu
// giấu hết 100 slot (mesh mới tạo có matrix identity ở gốc); các
// frame sau chỉ ghi slot đang hiện + slot vừa tắt.
let prevBloodCount = MAX_BLOOD;

// --- Subsystems -------------------------------------------------------------
const interiorMgr = new Interior3DManager(scene);
const vehicleMgr = new Vehicle3DManager(scene);
const fxMgr = new WorldEffects3D(scene);
const worldMgr = new LivingWorld3D(scene);
const coopMgr = new Coop3DManager(scene);

// --- Game State -------------------------------------------------------------
const SAVE_KEY = 'hanoi_2026_3d_zomboid_v1';
// loop10-autosave: autosave định kỳ + lưu khi ẩn/đóng tab (bug kiểm
// mắt đợt 6: mất tab thì mất lượt vì chỉ có lưu tay qua Esc).
// Vanilla PZ tự lưu định kỳ trong lúc chơi; ở đây save là 1 lần ghi
// localStorage đồng bộ nên chu kỳ phải đủ thưa để không giật — 20s
// là chu kỳ đã có từ lúc launch 3D (setInterval cuối file), giữ
// nguyên vì đo thực tế ghi save chỉ vài ms (xem autotest autosave);
// lưu tay (Esc) + lưu sau mọi hành động vẫn giữ nguyên, autosave
// chỉ là lưới an toàn cho lúc đi bộ/chờ không làm gì. Đổi quận đã
// lưu ngay trước loadZone ở cổng [E] (tryInteractE) nên không cần
// thêm trigger riêng ở đó. maxWriteMs: ngưỡng giật — ghi chậm hơn
// thì autotest autosave FAIL để còn hạ chu kỳ / tách save.
const AUTOSAVE3D = { intervalMs: 20000, maxWriteMs: 50 } as const;
/** Lần ghi save gần nhất: ms ghi (stringify + setItem) + số byte —
// autotest autosave assert không giật (> maxWriteMs là fail). */
let lastSaveStats = { ms: 0, bytes: 0, at: 0 };
const SLUG_TO_ZONE: Record<string, ZoneId> = { 'hoang-cau': 'hoang_cau', 'pho-co': 'pho_co', 'ga-hanoi': 'ga_hanoi', 'bach-mai': 'bach_mai' };
const ZONE_TO_SLUG: Record<ZoneId, string> = { hoang_cau: 'hoang-cau', pho_co: 'pho-co', ga_hanoi: 'ga-hanoi', bach_mai: 'bach-mai' };

let gamePhase: 'menu' | 'create' | 'playing' = 'menu';
let selectedDiff: 'normal' | 'hard' | 'apocalypse' = 'normal';
let selectedOcc = 'unemployed';
const selectedTraits = new Set<string>();

let currentMap: GameMap | null = null;
let cityResult: City3DBuildResult | null = null;
/** loop12-lights — độ ướt vũng nước mưa toàn cục (mưa là thời tiết
 *  chung cả quận nên giữ nguyên khi đổi quận, chỉ reset khi nhân vật
 *  mới). Đơn vị [0, 1], chạy theo PHÚT GAME trong animate(). */
let puddleWet = 0;
let labelNodes: { el: HTMLDivElement; lm: City3DBuildResult['landmarks'][number] }[] = [];
/** Pooled red-dot divs for the map view (M): one per zombie slot
 *  (MAX_ZOMBIES), created once at boot and reused across zone loads.
 *  Positions are refreshed every frame while the map is open; all are
 *  hidden otherwise, so no dot ever floats outside the map. */
const zombieDotsEl = document.getElementById('zombie-dots')!;
const zombieDotEls: HTMLDivElement[] = [];
for (let i = 0; i < MAX_ZOMBIES; i++) {
  const el = document.createElement('div');
  el.className = 'z-dot';
  zombieDotsEl.appendChild(el);
  zombieDotEls.push(el);
}
// loop5-supplydrop: dấu thùng tiếp tế trên map [M] — chấm VÀNG, dùng
// chung hệ projectDots với chấm đỏ zombie (chỉ khác màu). Tối đa 12
// chấm = 3 thùng chưa mở/quận × 4 quận.
const MAX_CRATE_DOTS = 12;
const crateDotsEl = document.getElementById('crate-dots')!;
const crateDotEls: HTMLDivElement[] = [];
for (let i = 0; i < MAX_CRATE_DOTS; i++) {
  const el = document.createElement('div');
  el.className = 'crate-dot';
  crateDotsEl.appendChild(el);
  crateDotEls.push(el);
}
// loop11-npcmarkers: dấu NPC đã chiêu mộ + thương nhân trên map [M]
// (đợt 5–6 kiểm mắt: NPC barter + thương nhân khó tìm, không dấu).
// NPC: tối đa 3 = số NPC mỗi quận (world3d.ts npcNames); thương nhân:
// 1 chấm duy nhất. Chỉ là dấu hiển thị — KHÔNG teleport tới, KHÔNG
// đổi lịch spot / trade logic / NPC logic. Chỉ hiện ở quận hiện tại:
// worldMgr.npcs vốn chỉ spawn theo quận hiện tại (loadZone clear +
// spawn lại), NPC chưa chiêu mộ không có dấu; traderAnchor đã null
// khi thương nhân ở quận khác (refreshTraderVisual kiểm tra zoneSlug
// trước khi resolve). Màu/hình xem CSS index.html: NPC xanh lá thoi,
// thương nhân cam vuông — phân biệt với chấm đỏ zombie + chấm vàng
// thùng cả màu lẫn hình.
const MAX_NPC_DOTS = 3;
const npcDotsEl = document.getElementById('npc-dots')!;
const npcDotEls: HTMLDivElement[] = [];
for (let i = 0; i < MAX_NPC_DOTS; i++) {
  const el = document.createElement('div');
  el.className = 'npc-dot';
  npcDotsEl.appendChild(el);
  npcDotEls.push(el);
}
const MAX_TRADER_DOTS = 1;
const traderDotsEl = document.getElementById('trader-dots')!;
const traderDotEls: HTMLDivElement[] = [];
for (let i = 0; i < MAX_TRADER_DOTS; i++) {
  const el = document.createElement('div');
  el.className = 'trader-dot';
  traderDotsEl.appendChild(el);
  traderDotEls.push(el);
}
let dotsShown = false;
const BLD_CELL = 25;
// S2: grid nhà sống trong spatial3d.ts (createBuildingIndex) — bldGrid cũ
// đã dời vào đó, hành vi giống hệt (cùng cell 25m, cùng key ô, cùng thứ
// tự chèn). null trước lần loadZone đầu tiên (bldGrid cũ khi đó là Map rỗng).
let buildingIndex: BuildingIndex | null = null;
let lastShadowX = Infinity, lastShadowZ = Infinity, lastShadowExtent = 0;

let deep = createDeepSurvival();
// Y tế sâu 3D (medical3d.ts): vết thương + nhiễm Knox. `state.bleeding`
// chỉ còn là gương phản chiếu isBleeding(med3d) để code cũ (god mode,
// lý do game-over) vẫn chạy — nguồn sự thật là med3d.
let med3d = freshMedical3d();
let lastKnoxStage: KnoxStage = 'none';
// loop2-radio: trạng thái radio + phát sóng (radio3d.ts) — sống qua
// các lần chuyển quận, lưu save ở field `radio`.
let radio = freshRadio3d();
// loop5-trader: thương nhân lang thang (trader3d.ts) — vị trí hôm nay +
// stock, lưu save ở field `trader` (save cũ không có thì fresh).
// AN TOÀN: zombie 3D chỉ nhắm người chơi (zombieAi3d.step chỉ nhận
// playerX/playerZ) nên thương nhân không bị zombie cắn — như NPC
// chiêu mộ sẵn có, không cần code bảo vệ riêng.
let trader: TraderState3D = freshTrader3d();
/** Vị trí đứng hôm nay của thương nhân trên quận hiện tại (tính lại
 *  mỗi lần loadZone / đổi ngày); null khi thương nhân ở quận khác
 *  hoặc map thiếu landmark. */
let traderAnchor: TraderAnchor | null = null;
/** Giỏ chọn trong modal trader — reset mỗi lần mở modal. */
const tradeBuy: Record<string, number> = {};
const tradePay: Record<string, number> = {};
/** loop6-radioquest: nhiệm vụ cứu trợ qua đài — tối đa 1 nhiệm vụ
 *  mở tại một thời điểm (field save `radioQuest`, save cũ không có
 *  thì không nhiệm vụ mở). */
let quest: RadioQuestState3D = freshRadioQuest3d();
/** loop9-escape: chiến dịch thoát khỏi Hà Nội (field save `escape`,
 *  save cũ không có thì idle — chưa kích hoạt, không bump version). */
let escape: EscapeState3D = freshEscape3d();
/** Đã thắng chiến dịch thoát (màn hình chiến thắng đang hiện) —
 *  chặn saveGame ghi lại save sau khi thắng (như state.dead chặn
 *  save sau khi chết) + chặn animate tiếp tục chạy game. Reset khi
 *  chơi mới. */
let gameWon = false;
/** Chỉ số (vào mảng `zombies`) của bầy cuối lúc đón ở điểm hẹn —
 *  chỉ sống trong phiên chơi, KHÔNG lưu save (như siegeZombieIdx). */
let escapeZombieIdx: number[] = [];
/** loop7-sleep: đêm sàn/xe liên tiếp + mốc uống bia/rượu + giờ báo
 *  thức nhớ lần trước (field save `sleep`, save cũ không có thì
 *  fresh — KHÔNG bump version). */
let sleepSave: SleepSave3D = freshSleepSave3D();
/** loop7-siege: trạng thái đêm công thành đang diễn ra (field save
 *  `siege`, save cũ không có thì fresh — không đêm nào). */
let siege: SiegeState3D = freshSiege3d();
/** Chỉ số (vào mảng `zombies`) của bầy công thành đêm nay — chỉ
 *  sống trong phiên chơi, KHÔNG lưu save (loadZone spawn lại zombie
 *  nên chỉ số cũ vô nghĩa; load giữa đêm công thành thì spawn lại
 *  cả bầy — xem cuối loadZone). */
let siegeZombieIdx: number[] = [];
/** Vị trí đứng hôm nay của người nhờ giúp trên quận hiện tại (tính
 *  lại mỗi lần loadZone / đổi ngày); null khi không có nhiệm vụ mở
 *  hoặc người đó ở quận khác / map thiếu landmark. */
let questAnchor: { x: number; z: number; label: string; traderName: string; zone: string; zoneSlug: string; giverName: string } | null = null;
/** loop9-escape: vị trí điểm hẹn trực thăng (Sân ga Hà Nội) trên
 *  quận hiện tại; null khi đang ở quận khác / map thiếu landmark
 *  (xem ghi chú probe trader trong escape3d.ts — anchor null thì
 *  [E] không hiện, HUD báo "điểm hẹn chưa xác định", không crash). */
let escapeAnchor: { x: number; z: number; label: string; traderName: string; zone: string; zoneSlug: string; spotLabel: string } | null = null;
/** Key-guard cho refreshEscapeVisual (như questVisualKey). */
let escapeVisualKey = '';
/** loop9-escape: true khi đang ở Ga Hà Nội, đã ready/wait, mà
 *  anchor điểm hẹn resolve ra null (map thiếu landmark — probe
 *  trader đợt 9) — HUD báo "điểm hẹn chưa xác định". */
let escapeAnchorMissing = false;
/** Radio cố định trên bàn đồn công an gần nhất của quận hiện tại
 *  (tính lại mỗi lần loadZone từ map.pois kind 'police'); null khi
 *  quận không có đồn công an nào. */
let policeRadioSpot: { x: number; z: number; name: string } | null = null;
/** Trực thăng có đang bay không (nhịp trước) — để phát hiện lúc nó
 *  vừa bay đi và để lại nhóm zombie lảng vảng gần người chơi. */
let heliWasActive = false;
/** Tích lũy giây thật giữa 2 lần kéo zombie về phía người chơi
 *  trong lúc trực thăng bay (mỗi ~1s kéo 1 nhịp 40m). */
let heliPullAcc = 0;
/** Phút game tuyệt đối hiện tại (mốc cho vết thương / Knox / kháng sinh). */
function nowAbsMin(): number { return absoluteGameMinutes(state.day, state.gameMinutes); }
/** Tiến thời gian y tế thêm dtMin phút game, áp HP và cập nhật gương
 *  bleeding. Trả true khi Knox giết trong nhịp này.
 *  Nhảy dài (ngủ 4h, đặt ngày debug +2 ngày, nấu ăn) được CHIA NHỎ
 *  thành từng giờ game rồi mới gọi tickMedical3d từng giờ: gọi 1 lần
 *  cho cả 48h sẽ tính sai — kháng sinh chỉ còn 12h liệu trình mà vẫn
 *  được tính 0,5× cho cả 48h, Knox đổi giai đoạn / vết thương nhiễm
 *  trùng giữa chừng cũng không được tính đúng mức rút máu theo giai
 *  đoạn. Nhịp frame thường chỉ ~0,07 phút nên vẫn là 1 chunk duy
 *  nhất, hành vi chơi thường không đổi. */
function advanceMedical(dtMin: number): boolean {
  if (dtMin <= 0) return false;
  let died = false;
  let remaining = dtMin;
  while (remaining > 0) {
    const step = Math.min(60, remaining);
    const r = tickMedical3d(med3d, step, {
      // nowAbsMin() là mốc SAU khi đồng hồ đã nhảy; trừ đi phần
      // chưa tick để nowMin là đầu của giờ game đang tick.
      nowMin: nowAbsMin() - remaining,
      medicalLevel: deep.skills.medical.level,
      fed: state.food > 50,
      hydrated: state.water > 50,
    });
    if (r.hpDelta !== 0) state.hp = Math.max(0, Math.min(state.maxHp, state.hp + r.hpDelta));
    state.bleeding = isBleeding(med3d);
    for (const _id of r.healedIds) showToast('🩹 Một vết thương đã lành hẳn!');
    if (r.knoxStage !== lastKnoxStage) {
      if (r.knoxStage === 'nausea') showToast('🤢 Bạn thấy buồn nôn… (nhiễm Knox đang tiến triển!)');
      else if (r.knoxStage === 'fever') showToast('🤒 Sốt cao! Nhiễm Knox đang nặng lên — tìm huyết thanh ngay!');
      else if (r.knoxStage === 'terminal') showToast('☠️ Hấp hối vì nhiễm Knox — chỉ huyết thanh mới cứu được!');
      lastKnoxStage = r.knoxStage;
    }
    if (r.knoxDied) died = true;
    remaining -= step;
  }
  return died;
}
let inventory: InvStack[] = [];
// loop5-barter: trust + túi đồ riêng của từng NPC đồng hành (index
// 0-2 khớp worldMgr.npcs; NPC chưa chiêu mộ cũng có túi sẵn nhưng
// chỉ mở barter được sau khi chiêu mộ).
let npcBarter: NpcBarterState[] = [];
let activeBarterNpc = -1;
let barterSelPlayer = new Map<string, number>();
let barterSelNpc = new Map<string, number>();
let containerLootCache = new Map<string, InvStack[]>();
// loop5-lootrespawn: last-looted game day per container, keyed
// `${zoneSlug}:${bIdx}:${fIdx}` (zone-qualified — the same bIdx in
// another zone is a different house). This is the authoritative
// loot record: the old code saved interiorMgr.searchedFurn but the
// loot roll never read it, so a searched container re-rolled fresh
// loot on every load (dupe). The roll now goes through
// openContainerLoot (loot3d.ts), which reads this map; the cache
// above holds the current roll (leftovers included) and is ALSO
// saved, so a half-looted container keeps its leftovers across a
// load instead of re-rolling. Both maps survive loadZone (the keys
// already carry the zone) and are cleared only for a fresh
// character in startNewCharacterRun.
let lootedContainers = new Map<string, number>();
let activeLootTarget: { key: string; title: string; lootKind: string; bIdx?: number; fIdx?: number } | null = null;
let drivingVehicle: Vehicle3D | null = null;
let touchMoveX = 0, touchMoveZ = 0;

// --- Placed generators, per zone (loop3-gen-vanish) ------------------------
// Plain-data store (see generator3d.ts): the live THREE generators in
// fxMgr are wiped by clearAll() on every loadZone, so this store —
// one entry per placed generator, tagged with its zone, fuel = live
// tank level at snapshot time — is what survives zone changes and
// what saveGame serialises (all zones, no SAVE_VERSION bump — old
// saves just load with zone-less entries treated as the save's zone).
let placedGenerators: PlacedGeneratorSave[] = [];

/** Live generators as plain data (fuel = current tank level). */
function liveGenerators(): { x: number; z: number; fuel: number }[] {
  return fxMgr.generators.map((g) => ({ x: g.x, z: g.z, fuel: g.fuel.fuel }));
}

// --- Placed walls, per zone (loop7-build) ----------------------------------
// Plain-data store (see build3d.ts), mẫu loop3-gen-vanish: tường đặt
// trong fxMgr bị clearAll() wipe mỗi loadZone, nên store này — một
// entry/tường đặt, tag zone — mới là thứ sống qua đổi quận/teleport
// và là thứ saveGame serialise (mọi quận, không bump version —
// save cũ không `zone` thì load về quận của save).
let placedWalls: PlacedWallSave[] = [];

/** Live walls as plain data. */
function liveWalls(): { x: number; z: number; yaw: number }[] {
  return fxMgr.walls.map((w) => ({ x: w.x, z: w.z, yaw: w.yaw }));
}

// --- Placed barricades / door state, per zone (loop9-barricade-zone) --------
// Plain-data store (see build3d.ts), mẫu loop3-gen-vanish như máy phát /
// tường gỗ: ván chắn cửa + ván cửa sổ + HP ván đang đập dở + HP cửa +
// cửa mở/vỡ + KÍNH VỠ (loop10-smashed-windows: `smashed` trong
// BarricadeSave — trước đó kính vỡ chỉ sống trong zombieAi
// smashedWindows, resetDoors() xóa mỗi lần đổi quận) đều key theo
// `bIdx` trần trong interiorMgr/zombieAi, mà
// `bIdx` đổi theo map mỗi quận — loadZone reset() xóa sạch mỗi lần
// đổi quận, đường portal/teleport không khôi phục lại, autosave sau
// đó ghi đè save bằng danh sách trống. Store này — một entry/nhà có
// bất kỳ trạng thái cửa/ván nào, tag zone — mới là thứ sống qua đổi
// quận/teleport và là thứ saveGame serialise (mọi quận, field
// `barricades`; save cũ đọc 6 field bIdx trần qua
// mergeLegacyBarricadeSave, không bump version — như máy phát đợt 3).
// interiorMgr + zombieAi vẫn là "live view" của QUẬN HIỆN TẠI (prompt
// / handler [E] / render / AI đọc chúng như cũ, không đổi gì).
let barricadeStore: BarricadeSave[] = [];

/** Live barricade/door state of the current zone as plain data:
// số ván lấy từ interiorMgr (số hiển thị/prompt), HP ván + HP cửa
// lấy từ zombieAi (nó mới giữ tiến độ đập dở); cửa zombie đập dở
// chưa có ván (doorHp < 100) cũng phải ghi lại, không thì quay lại
// quận cửa lại nguyên 100 HP. */
function liveBarricades(): BarricadeLive[] {
  const bIdxs = new Set<number>();
  for (const k of interiorMgr.barricades.keys()) bIdxs.add(k);
  for (const k of interiorMgr.windowBarricades.keys()) bIdxs.add(k);
  for (const k of interiorMgr.openDoors) bIdxs.add(k);
  for (const k of interiorMgr.brokenDoors) bIdxs.add(k);
  for (const [k, d] of zombieAi.doorEntries()) if (d.planks > 0 || d.doorHp < ZAI.doorHp) bIdxs.add(k);
  for (const [k, w] of zombieAi.windowEntries()) if (w.planks > 0) bIdxs.add(k);
  // loop10-smashed-windows: kính vỡ chỉ sống trong zombieAi
  // (smashedWindows) — không ghi vào đây thì snapshot bỏ qua, kính
  // "lành lại" khi đổi quận rồi quay về.
  for (const k of zombieAi.smashedWindowEntries()) bIdxs.add(k);
  const out: BarricadeLive[] = [];
  for (const bIdx of bIdxs) {
    const d = zombieAi.doorState(bIdx);
    const w = zombieAi.windowState(bIdx);
    const doorPlanks = interiorMgr.barricades.get(bIdx) ?? 0;
    const windowPlanks = interiorMgr.windowBarricades.get(bIdx) ?? 0;
    const broken = interiorMgr.brokenDoors.has(bIdx) || (d?.doorHp ?? ZAI.doorHp) <= 0;
    out.push({
      bIdx,
      doorPlanks,
      doorPlankHp: doorPlanks > 0 ? (d?.plankHp ?? ZAI.plankHp) : 0,
      doorHp: broken ? 0 : (d?.doorHp ?? ZAI.doorHp),
      open: interiorMgr.openDoors.has(bIdx) || broken,
      windowPlanks,
      windowPlankHp: windowPlanks > 0 ? (w?.plankHp ?? ZAI.plankHp) : 0,
      smashed: zombieAi.isWindowSmashed(bIdx),
      // loop12-pillar2: mảnh kính đã dọn sống cùng entry này.
      ...(clearedShardsLive.has(bIdx) ? { shardsCleared: true } : {}),
    });
  }
  return out;
}

/** Re-apply one zone's stored barricade/door state into the live
 *  view (interiorMgr + zombieAi) — chạy ở cuối loadZone cho quận
 *  đang vào, trên cả hai đường restore/null-restore. */
function applyBarricadesForZone(entries: BarricadeSave[]): void {
  for (const e of entries) {
    if (e.doorPlanks > 0) interiorMgr.barricades.set(e.bIdx, e.doorPlanks);
    if (e.windowPlanks > 0) interiorMgr.windowBarricades.set(e.bIdx, e.windowPlanks);
    if (e.open) interiorMgr.openDoors.add(e.bIdx);
    if (e.doorHp <= 0) { interiorMgr.brokenDoors.add(e.bIdx); interiorMgr.openDoors.add(e.bIdx); }
    if (e.doorPlanks > 0 || e.doorHp < ZAI.doorHp) zombieAi.applyDoorState(e.bIdx, e.doorPlanks, e.doorPlankHp, e.doorHp);
    if (e.windowPlanks > 0) zombieAi.applyWindowState(e.bIdx, e.windowPlanks, e.windowPlankHp);
    // loop10-smashed-windows: kính vỡ phải đặt lại vào zombieAi,
    // không thì zombie đập lại từ đầu khi quay về quận này (và
    // resetDoors() ở loadZone đã xóa nó khỏi live view).
    if (e.smashed) zombieAi.applySmashedWindow(e.bIdx);
    // loop12-pillar2: mảnh kính đã dọn sống trong cùng entry
    // (BarricadeSave.shardsCleared) — đặt lại vào live set.
    if (e.shardsCleared) clearedShardsLive.add(e.bIdx);
  }
}

// --- Pillar 2 đợt 12: xác zombie lục được + báo động nhà + leo cửa sổ ---
// Xác = plain-data store per-zone như thùng tiếp tế / chó (sống qua
// đổi quận, lưu save field `corpses` optional, không bump v5); visual
// là thân nằm + đầu, refresh theo quận như thùng tiếp tế. Báo động =
// store `houseAlarms` chỉ giữ nhà ĐANG HÚ (nhà có/không có báo động
// thì hash xác định, không cần lưu). Mảnh kính đã dọn sống trong
// BarricadeSave.shardsCleared (tận dụng store per-zone đợt 10).
let corpses: Corpse3D[] = [];
let nextCorpseId = 1;
let houseAlarms: HouseAlarm3D[] = [];
/** Ngày game lần dọn xác hết hạn gần nhất (lazy, như trader). */
let lastCorpsePurgeDay = 1;
/** bIdx (quận hiện tại) đã dọn mảnh kính — live view, snapshot qua liveBarricades. */
const clearedShardsLive = new Set<number>();
const corpseGroup = new THREE.Group();
scene.add(corpseGroup);
const corpseBodyMat = new THREE.MeshLambertMaterial({ color: 0x4a2c22 });
const corpseHeadMat = new THREE.MeshLambertMaterial({ color: 0x5a7c4e });
const corpseBodyGeo = new THREE.BoxGeometry(1.7, 0.22, 0.6);
const corpseHeadGeo = new THREE.SphereGeometry(0.26, 8, 8);

/** Xác trong quận hiện tại (chưa hết hạn) — visual + prompt + [E] đọc chung. */
function corpsesHere(): Corpse3D[] {
  return corpsesForZone(corpses, state.zoneSlug, state.day);
}

/** Vẽ lại xác của quận hiện tại (gọi sau loadZone / khi xác thêm/bớt). */
function refreshCorpseVisuals(): void {
  corpseGroup.clear();
  for (const c of corpsesHere()) {
    const body = new THREE.Mesh(corpseBodyGeo, corpseBodyMat);
    body.position.set(c.x, 0.14, c.z);
    body.rotation.y = (c.id * 2.39996) % (Math.PI * 2);
    const head = new THREE.Mesh(corpseHeadGeo, corpseHeadMat);
    head.position.set(c.x + Math.cos(body.rotation.y) * 1.0, 0.2, c.z - Math.sin(body.rotation.y) * 1.0);
    corpseGroup.add(body, head);
  }
}

/** Zombie vừa chết thành xác lục được: loot theo nghề, mùi kéo zombie
 *  gần (25m), mesh nằm của zombie cũ ẩn đi (buried) khỏi chồng xác. */
function addCorpseForZombie(zb: Zombie3D): Corpse3D {
  const role = rollZombieRole();
  const c: Corpse3D = {
    id: nextCorpseId++, zone: state.zoneSlug, x: zb.x, z: zb.z,
    dayDied: state.day, role, loot: rollCorpseLoot(role),
  };
  corpses.push(c);
  zb.buried = true;
  refreshCorpseVisuals();
  // Mùi xác: zombie trong 25m chuyển sang điều tra chỗ xác.
  zombieAi.emitNoise(c.x, c.z, CORPSE3D.smellRadius, zombies, { zombieIndex });
  return c;
}

/** Dọn xác hết hạn khi đổi ngày (lazy) + còi báo động hú lại mỗi 10
 *  phút game trong lúc hú. Gọi mỗi frame ở animate, cạnh trader. */
function tickPillar2(): void {
  if (state.day !== lastCorpsePurgeDay) {
    lastCorpsePurgeDay = state.day;
    const before = corpses.length;
    corpses = purgeExpiredCorpses(corpses, state.day);
    if (corpses.length !== before) refreshCorpseVisuals();
  }
  const now = nowAbsMin();
  for (const a of houseAlarms) {
    if (a.zone !== state.zoneSlug) continue;
    if (alarmShouldReEmit(a, now)) {
      a.lastPullAbsMin = now;
      const b = currentMap?.buildings[a.bIdx];
      const cx = b ? (b.poly[0][0] + b.poly[2][0]) / 2 : player.x;
      const cz = b ? (b.poly[0][1] + b.poly[2][1]) / 2 : player.z;
      zombieAi.emitNoise(cx, cz, ALARM3D.pullRadius, zombies, { zombieIndex });
    }
  }
}

/** Đột nhập làm hú còi: zombie đập vỡ cửa/cửa sổ, hoặc người chơi đập
 *  vỡ kính để leo vào. Chỉ nhà có báo động (hash) và chưa tắt mới hú:
 *  còi 90 phút game, kéo zombie trong 60m về nhà. */
function maybeTriggerHouseAlarm(bIdx: number, x: number, z: number, why: string): void {
  if (!currentMap) return;
  const b = currentMap.buildings[bIdx];
  if (!b || !houseHasAlarm(state.zoneSlug, bIdx, b)) return;
  if (houseAlarms.some((a) => a.zone === state.zoneSlug && a.bIdx === bIdx && !a.silenced)) return;
  const now = nowAbsMin();
  houseAlarms.push({ zone: state.zoneSlug, bIdx, ringingUntilAbsMin: now + ALARM3D.ringMinutes, silenced: false, lastPullAbsMin: now });
  zombieAi.emitNoise(x, z, ALARM3D.pullRadius, zombies, { zombieIndex });
  showToast(`🚨 BÁO ĐỘNG ${buildingDisplayName(b)} hú còi (${why}) — zombie trong 60m đang kéo về! Vào nhà [E] tắt ở bảng điều khiển.`);
  saveGame(true);
}

/** [E] tắt báo động ở bảng điều khiển trong nhà đang hú (slot 12,
 *  sau xác 11). Trả về true khi đã xử lý phím. */
function trySilenceAlarm(): boolean {
  if (!currentMap || state.currentBuilding < 0) return false;
  const bIdx = state.currentBuilding;
  const a = ringingAlarmForHouse(houseAlarms, state.zoneSlug, bIdx, nowAbsMin());
  if (!a) return false;
  a.silenced = true;
  a.ringingUntilAbsMin = null;
  showToast(`🔕 Đã tắt báo động ${buildingDisplayName(currentMap.buildings[bIdx])} ở bảng điều khiển.`);
  playLootChime();
  syncHud(); saveGame(true);
  return true;
}

// --- Supply drops, per zone (loop5-supplydrop) -----------------------------
// Thùng tiếp tế trực thăng thả: plain-data store như máy phát đợt 3
// (per-zone, sống qua teleport/đổi quận, lưu save field
// `supplyDrops`; save cũ không có thì không thùng nào). Visual là
// thùng gỗ + cột khói xám cao 18m nhìn được từ xa; thùng đã mở thì
// không render nữa (hết, không hồi).
let supplyDrops: SupplyDropCrate[] = [];
let nextSupplyDropId = 1;
const supplyDropGroup = new THREE.Group();
scene.add(supplyDropGroup);
const supplyCrateBoxMat = new THREE.MeshLambertMaterial({ color: 0x6b5a2e });
const supplyCrateLidMat = new THREE.MeshLambertMaterial({ color: 0xf7d117 });
const supplySmokeMat = new THREE.MeshBasicMaterial({ color: 0x9aa0a8, transparent: true, opacity: 0.22 });
const supplyCrateBoxGeo = new THREE.BoxGeometry(1.2, 0.8, 1.2);
const supplyCrateLidGeo = new THREE.BoxGeometry(1.3, 0.12, 1.3);
const supplySmokeGeo = new THREE.CylinderGeometry(0.55, 0.9, SUPPLYDROP3D.smokeHeight, 8, 1, true);
let supplyDropVisuals: { crate: SupplyDropCrate; smoke: THREE.Mesh }[] = [];

/** Thùng chưa mở trong quận hiện tại (chỉ những thùng này mới hiện
 *  dấu map + cột khói + prompt [E]). */
function cratesHere(): SupplyDropCrate[] {
  return cratesForZone(supplyDrops, state.zoneSlug);
}

function nearestSupplyDrop(maxD: number = SUPPLYDROP3D.interactReach): SupplyDropCrate | null {
  return nearestUnopenedCrate(supplyDrops, state.zoneSlug, player.x, player.z, maxD);
}

function refreshSupplyDropVisuals(): void {
  supplyDropGroup.clear();
  supplyDropVisuals = [];
  for (const c of cratesHere()) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(supplyCrateBoxGeo, supplyCrateBoxMat);
    box.position.set(c.x, 0.4, c.z);
    const lid = new THREE.Mesh(supplyCrateLidGeo, supplyCrateLidMat);
    lid.position.set(c.x, 0.86, c.z);
    const smoke = new THREE.Mesh(supplySmokeGeo, supplySmokeMat);
    smoke.position.set(c.x, SUPPLYDROP3D.smokeHeight / 2 + 0.8, c.z);
    g.add(box, lid, smoke);
    supplyDropGroup.add(g);
    supplyDropVisuals.push({ crate: c, smoke });
  }
}

/** Thả 1 thùng tiếp tế khi trực thăng bay qua (gọi đúng 1 lần lúc
 *  14:00, cùng nhịp triggerHelicopter). Điểm rơi là đất trống
 *  (đường/công viên, không trong nhà/nước); thùng rơi gây ồn kéo
 *  zombie về điểm thả. Trả thùng vừa thả, hoặc null khi đợt này
 *  không thả (đã đủ 3 thùng chưa mở trong quận / không tìm được
 *  điểm trống). */
function dropSupplyCrate(): SupplyDropCrate | null {
  if (!currentMap) return null;
  if (unopenedCountForZone(supplyDrops, state.zoneSlug) >= SUPPLYDROP3D.maxUnopenedPerZone) return null;
  const spot = pickSupplyDropSpot(Math.random, {
    roads: currentMap.roads,
    isWater: (x, z) => insideAnyWater(currentMap!, x, z),
    isInsideBuilding: (x, z) => hitBuildingFast(currentMap!, x, z),
  }, player.x, player.z);
  if (!spot) return null;
  const zoneName = ZONES[SLUG_TO_ZONE[state.zoneSlug] ?? 'hoang_cau'].name;
  const crate = newSupplyDropCrate(
    nextSupplyDropId++, spot.x, spot.z, state.zoneSlug, state.day,
    dropAreaName(nearestStreetName(currentMap, spot.x, spot.z), zoneName),
  );
  supplyDrops.push(crate);
  refreshSupplyDropVisuals();
  // Tiếng thùng rơi + trực thăng quần thảo: kéo zombie về điểm thả.
  alertZombies(spot.x, spot.z, SUPPLYDROP3D.dropNoiseRadius);
  showToast(`📦 Trực thăng vừa thả hàng tiếp tế ở ${crate.area}! Tới lấy nhanh — tiếng ồn đang kéo zombie tới đó!`);
  syncHud(); saveGame(true);
  return crate;
}

// --- Siege night (loop7-siege) -------------------------------------------
/** Spawn bầy công thành đêm nay: quân số siegeSize(ngày) — 15 +
 *  2×stage xói mòn, trần 40 — ở điểm trống ngoài trời vòng 60–110m
 *  quanh người chơi (pickSiegeSpots: không trong nhà/nước), rồi kéo
 *  cả bầy về phía người chơi bằng tiếng động 200m (bỏ qua giảm nghe
 *  của bão — bầy đã kéo về thì không lạc). Zombie thường đuổi người
 *  khi thấy/nghe/ngửi; khi người chơi trong nhà đóng cửa thì cơ chế
 *  đập cửa/cửa sổ của zombieAi3d lo phần còn lại. Trả số zombie đã
 *  spawn (0 khi hết chỗ trong MAX_ZOMBIES / không tìm được điểm). */
function spawnSiegeHorde(): number {
  if (!currentMap) return 0;
  const n = siegeSize(state.day);
  const spots = pickSiegeSpots(n, Math.random, player.x, player.z,
    (x, z) => hitBuildingFast(currentMap!, x, z),
    (x, z) => insideAnyWater(currentMap!, x, z));
  const zMult = state.difficulty === 'apocalypse' ? 1.4 : state.difficulty === 'hard' ? 1.2 : 1.0;
  siegeZombieIdx = [];
  let spawned = 0;
  for (const s of spots) {
    if (zombies.length >= MAX_ZOMBIES) break;
    const i = zombies.length;
    const roll = i % 12;
    const kind: ZombieKind = roll === 0 ? 'brute' : roll <= 2 ? 'runner' : 'walker';
    const maxHp = Math.round((kind === 'brute' ? 150 : kind === 'runner' ? 50 : 70) * zMult);
    const speed = kind === 'brute' ? 2.5 : kind === 'runner' ? 5.2 : 3.0;
    const a = (i * 2.39996) % (Math.PI * 2);
    zombies.push({ x: s.x, z: s.z, vx: Math.cos(a), vz: Math.sin(a), hp: maxHp, maxHp, speed, kind, scale: kind === 'brute' ? 1.4 : 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: i, siege: true });
    zombieIndex.insert(i, s.x, s.z); // S3: zombie mới vào index ngay (alertZombies ngay sau đó phải thấy nó)
    siegeZombieIdx.push(i);
    spawned++;
  }
  if (spawned > 0) alertZombies(player.x, player.z, SIEGE3D.alertRadius, true);
  return spawned;
}

/** Bầy tan sau 05:00: mỗi zombie công thành còn sống được điều
 *  hướng tới 1 điểm cách người chơi 250m (đi xa dần như bầy di cư
 *  thường — không xóa zombie, không hồi sinh). Zombie đang đập
 *  cửa thì ở lại với cánh cửa (redirectZombie bỏ qua chúng). */
function disperseSiegeHorde(): void {
  const a = Math.random() * Math.PI * 2;
  const tx = player.x + Math.cos(a) * SIEGE3D.disperseDist;
  const tz = player.z + Math.sin(a) * SIEGE3D.disperseDist;
  for (const i of siegeZombieIdx) {
    const zb = zombies[i];
    if (zb?.alive) zombieAi.redirectZombie(i, zb, tx, tz);
  }
  siegeZombieIdx = [];
}

// --- Zombie meta-population tick (refactor S9) ------------------------------
/** Chọn điểm spawn cho 1 zombie materialize từ cell `key`: điểm
 *  giữa đường trong cell đó (không trong nhà/nước, cách người chơi
 *  ≥28m như spawn loadZone); không có đường trong cell thì thử vài
 *  điểm ngẫu nhiên trong cell, vẫn không được thì trả null (tick
 *  sau lên kế hoạch lại — không mất zombie vì materialize không
 *  trừ meta). */
function pickMetaSpawnSpot(key: string): { x: number; z: number } | null {
  if (!currentMap) return null;
  const [, cxcz] = key.split(':');
  const [cx, cz] = cxcz.split(',').map(Number);
  const inCell = (x: number, z: number): boolean =>
    Math.floor(x / 300) === cx && Math.floor(z / 300) === cz;
  const okSpot = (x: number, z: number): boolean =>
    inCell(x, z) && !hitBuildingFast(currentMap!, x, z) && !insideAnyWater(currentMap!, x, z)
    && Math.hypot(x - player.x, z - player.z) >= 28;
  const cands: { x: number; z: number }[] = [];
  for (const r of currentMap.roads) {
    for (const [rx, rz] of r.pts) if (okSpot(rx, rz)) cands.push({ x: rx, z: rz });
  }
  if (cands.length > 0) return cands[Math.floor(Math.random() * cands.length)];
  for (let t = 0; t < 5; t++) {
    const x = (cx + Math.random()) * 300;
    const z = (cz + Math.random()) * 300;
    if (okSpot(x, z)) return { x, z };
  }
  return null;
}

/** Tick meta 1 lần/giây (gọi từ animate + trực tiếp trong autotest
 *  zombiepop): dematerialize zombie fromMeta sống đi xa >300m (gỡ
 *  khỏi mảng live — meta giữ nguyên), đánh dấu cell gần là vừa
 *  thấy, rồi materialize bù live gần người chơi tới NEAR_TARGET
 *  (tối đa PER_TICK_CAP con/tick, không vượt LIVE_CAP / slot mesh).
 *  Zombie sự kiện/debug/autotest (không fromMeta) không đụng tới. */
function tickZombiePop(): void {
  if (!zombiePop || !currentMap || gamePhase !== 'playing' || state.dead) return;
  // 1) Dematerialize: fromMeta sống, không phải siege, xa > 300m.
  // Q6: so bình phương khoảng cách với TIER2_DIST_SQ, khỏi hypot.
  const far: number[] = [];
  for (let i = 0; i < zombies.length; i++) {
    const zb = zombies[i];
    if (!zb?.alive || !zb.fromMeta || zb.siege) continue;
    const dx = player.x - zb.x, dz = player.z - zb.z;
    if (dx * dx + dz * dz > TIER2_DIST_SQ) far.push(i);
  }
  if (far.length > 0) {
    for (let k = far.length - 1; k >= 0; k--) {
      const zb = zombies[far[k]];
      dematerialize(zombiePop, state.zoneSlug, zb);
      zombies.splice(far[k], 1);
    }
    zombieIndex.clear();
    for (let i = 0; i < zombies.length; i++) if (zombies[i].alive) zombieIndex.insert(i, zombies[i].x, zombies[i].z);
    zombieIndexLen = zombies.length;
  }
  // 2) Cell gần người chơi là vừa thấy (luật respawn unseen 16h).
  touchCellsNear(zombiePop, state.zoneSlug, player.x, player.z, nowAbsMin());
  // 3) Materialize: đếm live fromMeta theo cell gốc + live trong 300m.
  const liveByCell = new Map<string, LiveCellCount>();
  let liveNear = 0;
  let liveCount = 0;
  for (const zb of zombies) {
    if (!zb?.alive) continue;
    liveCount++;
    const dx = player.x - zb.x, dz = player.z - zb.z;
    if (dx * dx + dz * dz <= TIER2_DIST_SQ) liveNear++;
    if (!zb.fromMeta || !zb.metaCell) continue;
    const e = liveByCell.get(zb.metaCell) ?? { count: 0, runners: 0, brutes: 0 };
    e.count++;
    if (zb.kind === 'runner') e.runners++;
    else if (zb.kind === 'brute') e.brutes++;
    liveByCell.set(zb.metaCell, e);
  }
  const budget = Math.max(0, Math.min(LIVE_CAP - liveCount, NEAR_TARGET - liveNear, PER_TICK_CAP));
  if (budget <= 0) return;
  const zMult = state.difficulty === 'apocalypse' ? 1.4 : state.difficulty === 'hard' ? 1.2 : 1.0;
  const planned: PlannedSpawn[] = materialize(zombiePop, state.zoneSlug, player.x, player.z, budget, liveByCell);
  for (const p of planned) {
    if (zombies.length >= MAX_ZOMBIES) break;
    const spot = pickMetaSpawnSpot(p.key);
    if (!spot) continue;
    const idx = zombies.length;
    const maxHp = Math.round((p.kind === 'brute' ? 150 : p.kind === 'runner' ? 50 : 70) * zMult);
    const speed = p.kind === 'brute' ? 2.5 : p.kind === 'runner' ? 5.2 : 3.0;
    const a = (idx * 2.39996) % (Math.PI * 2);
    zombies.push({ x: spot.x, z: spot.z, vx: Math.cos(a), vz: Math.sin(a), hp: maxHp, maxHp, speed, kind: p.kind, scale: p.kind === 'brute' ? 1.4 : 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: idx, fromMeta: true, metaCell: p.key });
    zombieIndex.insert(idx, spot.x, spot.z);
  }
}

// --- Farming & deep fishing (loop1-farming) ---------------------------------
// Plots live in memory + save (field `plots`, no SAVE_VERSION bump —
// old saves just load with no plots). Meshes are plain flat-colour
// boxes/cones on the ground, no hand-drawn textures.
let farmPlots: Plot3D[] = [];
let farmLastDay = 1;
let farmVersion = 0;
let fishing: { startedAt: number; waitMs: number; x: number; z: number; hour: number } | null = null;

// --- Foraging & trapping (loop4-forage) ------------------------------------
// Traps live in a plain array + save (field `traps`, no SAVE_VERSION
// bump — old saves load with no traps). The array is NEVER wiped by
// loadZone/clearAll (unlike fxMgr generators pre-loop3), and each
// trap carries its zone + locked-in site bonus, so a trap survives
// teleports and keeps catching while the player is in another zone.
let forageTraps: Trap3D[] = [];
let trapLastDay = 1;
let trapVersion = 0;
let nextTrapId = 1;

// --- Live wild animals (loop6-animals) -------------------------------------
// Per-zone store (loop3-gen-vanish pattern — see generator3d.ts):
// the live animals in worldMgr are wiped by clearAll() on every
// loadZone, so this store — one entry per live animal + one per
// carcass, tagged with its zone — is what survives zone changes
// and what saveGame serialises (all zones, no SAVE_VERSION bump —
// old saves have no `animals` field and just spawn fresh).
let animalStore: PlacedAnimalSave[] = [];
let animalCarcasses: PlacedCarcassSave[] = [];
let animalTrickleT = 0;

// --- Companion dogs (loop10-dog) -------------------------------------------
// Dogs live in THIS plain array in main3d.ts — NOT in worldMgr (its
// clearAll() on every loadZone would wipe them, the loop3-gen-vanish
// lesson). The array itself is the store (the forageTraps pattern,
// not the generator pattern): each dog carries its zone, tamed dogs
// travel with the player (their zone is rewritten on loadZone),
// wild dogs stay in their zone. saveGame serialises the whole array
// (field `dogs`); old saves have none and just spawn fresh.
let dogs: DogState[] = [];
let nextDogId = 1;
/** Bump on any dog change so the [E] prompt re-reads dog state
 *  (the main-chain prompt is computed every frame, but the dog
 *  modal + follow slot read this too). */
let dogVersion = 0;
/** THREE group per live dog (id → mesh), owned by main3d. */
const dogMeshes = new Map<number, THREE.Group>();
/** Loud noises this frame (gunshots / molotov) — sleeping animals
 *  in worldMgr.update wake on them; cleared right after the update. */
let noiseEvents: { x: number; z: number; radius: number }[] = [];
const trapGroup = new THREE.Group();
scene.add(trapGroup);
const trapSnareMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
const trapBirdMat = new THREE.MeshLambertMaterial({ color: 0x8a8d94 });
const trapBaitMat = new THREE.MeshLambertMaterial({ color: 0xd9a441 });
const trapBoxGeo = new THREE.BoxGeometry(0.7, 0.22, 0.7);
const trapBaitGeo = new THREE.SphereGeometry(0.12, 8, 6);

/** Traps placed in the current zone (other zones' traps keep
 *  catching while the player is away, but only render here). */
function trapsHere(): Trap3D[] {
  return forageTraps.filter((t) => (t.zone ?? state.zoneSlug) === state.zoneSlug);
}

function refreshTrapVisuals(): void {
  trapGroup.clear();
  for (const t of trapsHere()) {
    const box = new THREE.Mesh(trapBoxGeo, t.kind === 'snare' ? trapSnareMat : trapBirdMat);
    box.position.set(t.x, 0.11, t.z);
    trapGroup.add(box);
    if (t.bait) {
      const bait = new THREE.Mesh(trapBaitGeo, trapBaitMat);
      bait.position.set(t.x, 0.3, t.z);
      trapGroup.add(bait);
    }
    if (t.caught) {
      const flag = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), new THREE.MeshLambertMaterial({ color: 0xe74c3c }));
      flag.position.set(t.x, 0.5, t.z);
      trapGroup.add(flag);
    }
  }
}

/** loop5-trader: đặt lại mesh + anchor thương nhân cho quận/ngày hiện
 *  tại. Key-guard nên gọi mỗi frame vẫn rẻ. Anchor chỉ giải trên map
 *  của đúng quận thương nhân đang đứng — map quận khác không có
 *  landmark đó (fallback kind sẽ chỉ nhầm chợ khác). */

// --- Rain barrels (loop6-rainbarrel) --------------------------------------
// Barrels live in a plain array + save (field `rainBarrels`, no
// SAVE_VERSION bump — old saves load with no barrels). Like traps
// (and unlike fxMgr generators pre-loop3) the array is NEVER wiped
// by loadZone/clearAll, so a barrel survives teleports; rain is
// global per day, so barrels in other zones keep filling while the
// player is away. barrelVersion bumps on any level change so the
// prompt [E] refreshes.
let rainBarrels: RainBarrel3D[] = [];
let barrelVersion = 0;

// --- Tet lanterns + Tet toast (loop7-seasonal) ---------------------------
// Ngày đã toast Tết lần cuối (syncHud so sánh để toast 1 lần/ngày).
let tetToastDay = 0;
// Đèn lồng đỏ tuần Tết: 1 nhóm mesh riêng (không qua fxMgr.clearAll),
// rebuild khi đổi ngày/quận; ngoài tuần Tết thì nhóm bị gỡ hẳn.
let tetLanterns: THREE.Group | null = null;
let tetLanternsDay = -1;
let tetLanternsZone = '';
/** Vẽ lại đèn lồng đỏ Tết (chỉ trong tuần Tết, ngày 45–55): 1 đèn
 *  lồng đỏ (hình cầu, vật liệu không cần sáng — MeshBasicMaterial
 *  màu đỏ luôn thấy cả ban đêm) treo trước cửa ~12 nhà gần người
 *  chơi nhất trong 60m, cao ~2.6m ở mép trước của bbox nhà. */
function refreshTetLanterns(): void {
  if (tetLanterns) { scene.remove(tetLanterns); tetLanterns = null; }
  tetLanternsDay = state.day;
  tetLanternsZone = state.zoneSlug;
  if (!isTetDay(state.day) || !currentMap) return;
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xe03131 });
  const geo = new THREE.SphereGeometry(0.35, 8, 8);
  const near = currentMap.buildings
    .map((b, i) => {
      const bb = polyBBox(b.poly);
      const cx = (bb.minX + bb.maxX) / 2;
      const cz = (bb.minY + bb.maxY) / 2;
      return { i, d: Math.hypot(cx - player.x, cz - player.z), x: cx, z: bb.minY };
    })
    .filter((e) => e.d < 60)
    .sort((a, b) => a.d - b.d)
    .slice(0, 12);
  for (const e of near) {
    const lamp = new THREE.Mesh(geo, mat);
    lamp.position.set(e.x, 2.6, e.z);
    group.add(lamp);
  }
  scene.add(group);
  tetLanterns = group;
}
/** Absolute game-minutes of the last rain-fill tick (see
 *  tickRainBarrelsHere). */
let barrelLastAbsMin = 0;
const barrelGroup = new THREE.Group();
scene.add(barrelGroup);
const barrelBodyMat = new THREE.MeshLambertMaterial({ color: 0x7a5230 });
const barrelRimMat = new THREE.MeshLambertMaterial({ color: 0x5d3d22 });
const barrelWaterMat = new THREE.MeshLambertMaterial({ color: 0x3d7ab8 });

/** Barrels placed in the current zone (other zones' barrels keep
 *  filling while the player is away, but only render here). */
function barrelsHere(): RainBarrel3D[] {
  return barrelsForZone(rainBarrels, state.zoneSlug);
}

function refreshBarrelVisuals(): void {
  barrelGroup.clear();
  for (const b of barrelsHere()) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.48, 1.0, 12), barrelBodyMat);
    body.position.y = 0.5;
    body.castShadow = true;
    g.add(body);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.08, 12), barrelRimMat);
    rim.position.y = 0.98;
    g.add(rim);
    if (b.water > 0) {
      // Water surface rises with the level (0.15 empty -> 0.9 full).
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.48, 12), barrelWaterMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.15 + 0.75 * (b.water / RAINBARREL3D.capacity);
      g.add(disc);
    }
    g.position.set(b.x, 0, b.z);
    barrelGroup.add(g);
  }
}

function nearestBarrel(maxD: number = RAINBARREL3D.reach): RainBarrel3D | null {
  let best: RainBarrel3D | null = null, bd = maxD;
  for (const b of barrelsHere()) {
    const d = Math.hypot(b.x - player.x, b.z - player.z);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

/** The canPlaceBarrelAt3D world adapter for the live 3D map. */
function barrelWorld(): { isWater(x: number, z: number): boolean; isInsideBuilding(x: number, z: number): boolean; roadEdgeDist(x: number, z: number): number; builtNear(x: number, z: number, r: number): boolean; barrelNear(x: number, z: number, r: number): boolean; inBounds(x: number, z: number): boolean } {
  const map = currentMap!;
  return {
    isWater: (x, z) => insideAnyWater(map, x, z),
    isInsideBuilding: (x, z) => hitBuildingFast(map, x, z),
    roadEdgeDist: (x, z) => nearestRoadEdgeDist(x, z),
    builtNear: (x, z, r) => fxMgr.walls.some((w) => Math.hypot(w.x - x, w.z - z) < r + 1.2) || fxMgr.generators.some((g) => Math.hypot(g.x - x, g.z - z) < r + 1.2) || campfires.some((f) => Math.hypot(f.x - x, f.z - z) < r + 1.2),
    barrelNear: (x, z, r) => rainBarrels.some((b) => Math.hypot(b.x - x, b.z - z) < r),
    inBounds: (x, z) => Math.abs(x) < 2000 && Math.abs(z) < 2000,
  };
}

/**
 * Fill every barrel from the elapsed game time while it rains.
 * Called every frame in animate, next to tickFarmDays /
 * tickTrapDays; catches natural rollover, sleep +4h and debug day
 * jumps alike (elapsed is capped at 2 game-days so a huge debug
 * jump cannot flood a barrel in one frame). The rain flag is the
 * LIVE fxMgr.raining — never a fresh roll (rain is decided once
 * per day at 06:00 by rainWillFall, so the radio forecast stays
 * true). Barrels in other zones fill too: rain falls everywhere.
 */
function tickRainBarrelsHere(): void {
  if (!currentMap) return;
  const now = nowAbsMin();
  if (barrelLastAbsMin <= 0) { barrelLastAbsMin = now; return; }
  const elapsedMin = Math.max(0, Math.min(now - barrelLastAbsMin, 2 * 24 * 60));
  barrelLastAbsMin = now;
  if (elapsedMin <= 0 || !fxMgr.raining) return;
  const before = rainBarrels.reduce((s, b) => s + Math.floor(b.water), 0);
  // loop7-siege: thùng mưa hứng nhanh gấp đôi trong siêu bão (+8/giờ).
  tickRainBarrels(rainBarrels, elapsedMin / 60, true, stormBarrelFillMult(stormWillHappen(state.day)));
  const after = rainBarrels.reduce((s, b) => s + Math.floor(b.water), 0);
  if (after !== before) {
    barrelVersion++;
    refreshBarrelVisuals();
  }
}
let traderVisualKey = '';
function refreshTraderVisual(): void {
  trader = ensureTraderForDay(trader, state.day);
  const key = `${state.zoneSlug}:${trader.day}:${trader.spotIdx}`;
  if (key === traderVisualKey) return;
  const specZone = TRADER_SPOTS[trader.spotIdx].zoneSlug;
  if (specZone !== state.zoneSlug) {
    traderAnchor = null;
    traderGroup.visible = false;
    return;
  }
  traderAnchor = currentMap ? resolveTraderAnchor(currentMap, trader.spotIdx) : null;
  if (!traderAnchor) {
    traderGroup.visible = false;
    return;
  }
  // loop9-trader-step2: chỉ ghi key SAU khi resolve thành công — key mà
  // ghi trước (kể cả khi quận lệch / resolve null) thì lần refresh sau
  // early-return, anchor null kẹt vĩnh viễn. loadZone gán zoneSlug TRƯỚC
  // await fetch, currentMap SAU; animate() mỗi frame gọi refresh trong cửa
  // sổ fetch nên lần đầu resolve trên map CŨ -> null. Không ghi key khi
  // null thì frame sau thử lại, map đúng về là anchor hồi lại. (Khi quận
  // lệch, mỗi frame chỉ tốn ensureTraderForDay + so sánh quận — rẻ, không
  // resolve; resolve chỉ chạy khi quận khớp mà key chưa ghi.)
  traderVisualKey = key;
  traderGroup.position.set(traderAnchor.x, 0, traderAnchor.z);
  traderGroup.visible = true;
}

/** loop6-radioquest: đặt lại mesh + anchor người nhờ giúp cho
 *  quận/ngày hiện tại. Key-guard nên gọi mỗi frame vẫn rẻ. Chỉ hiện
 *  khi có nhiệm vụ ĐANG MỞ ở đúng quận này — nhiệm vụ xong/quá hạn
 *  thì người đó "rời đi" (ẩn), chờ nhiệm vụ mới. */
let questVisualKey = '';
function refreshQuestVisual(): void {
  quest = ensureQuestForDay(quest, state.day).state;
  const key = `${state.zoneSlug}:${quest.status}:${quest.dayIssued}:${quest.spotIdx}`;
  if (key === questVisualKey) return;
  const specZone = TRADER_SPOTS[quest.spotIdx]?.zoneSlug;
  if (quest.status !== 'open' || !specZone || specZone !== state.zoneSlug) {
    questAnchor = null;
    questGroup.visible = false;
    return;
  }
  questAnchor = currentMap ? resolveQuestAnchor(currentMap, quest.spotIdx) : null;
  if (!questAnchor) {
    questGroup.visible = false;
    return;
  }
  // loop9-trader-step2: như refreshTraderVisual — chỉ ghi key SAU khi
  // resolve thành công, không cache kết quả null (xem ghi chú ở đó).
  questVisualKey = key;
  questGroup.position.set(questAnchor.x, 0, questAnchor.z);
  questGroup.visible = true;
}

/** loop9-escape: đặt lại vòng điểm hẹn + anchor Sân ga Hà Nội cho
 *  quận/ngày hiện tại. Key-guard nên gọi mỗi frame vẫn rẻ. Chỉ hiện
 *  vòng khi chiến dịch đã tới bước ready/wait ở đúng quận Ga Hà Nội
 *  — các bước trước (idle/contact/prep) thì chưa tới lúc ra điểm hẹn.
 *  Anchor null (map thiếu landmark — xem probe trader đợt 9) thì ẩn
 *  vòng, HUD báo "điểm hẹn chưa xác định", [E] không hiện. */
function refreshEscapeVisual(): void {
  escape = ensureEscapeForDay(escape, state.day).state;
  const key = `${state.zoneSlug}:${escape.status}:${escape.handedDay}:${escape.wonDay}`;
  if (key === escapeVisualKey) return;
  if ((escape.status !== 'ready' && escape.status !== 'wait') || state.zoneSlug !== 'ga-hanoi') {
    escapeAnchor = null;
    escapeAnchorMissing = false;
    escapeGroup.visible = false;
    return;
  }
  escapeAnchor = currentMap ? resolveEscapeAnchor(currentMap) : null;
  escapeAnchorMissing = !escapeAnchor;
  if (!escapeAnchor) {
    escapeGroup.visible = false;
    return;
  }
  // loop9-trader-step2: như refreshTraderVisual — chỉ ghi key SAU khi
  // resolve thành công, không cache kết quả null (xem ghi chú ở đó).
  escapeVisualKey = key;
  escapeAnchorMissing = false;
  escapeGroup.position.set(escapeAnchor.x, 0, escapeAnchor.z);
  escapeGroup.visible = true;
}

/** loop9-escape: bàn giao hành trang ở điểm hẹn — đủ đồ thì trừ
 *  ĐÚNG số lượng checklist rồi chuyển sang chờ chuyến bay, thiếu
 *  thì từ chối (không trừ gì). Túi không còn chỗ không thành vấn đề
 *  (bàn giao chỉ TRỪ đồ, không cộng gì). */
function handInEscapeAtSpot(): void {
  if (!escapeAnchor || escape.status !== 'ready') return;
  const chk = checkHandIn(escape, (id) => countItem(id));
  if (!chk.ok) { showToast(`🚁 ${chk.reason}`); return; }
  for (const c of ESCAPE_CHECKLIST) removeItem(c.id, c.qty);
  escape = completeHandIn(escape, state.day);
  escapeVisualKey = '';
  playLootChime();
  showToast(`✅ Đã bàn giao hành trang cho đoàn cứu hộ! Chuyến bay ngày ${nextFlightDay(state.day, Math.floor(state.gameMinutes / 60))} lúc 14:00 ở Sân ga Hà Nội — có mặt trước 14:00, lên máy bay trước 15:00!`);
  syncHud(); saveGame(true);
}

/** loop9-escape: lên trực thăng trong khung 14:00–15:00 ngày bay —
 *  THẮNG. Ngoài khung / không phải ngày bay / chưa bàn giao thì
 *  từ chối kèm lý do (không mất gì). */
function boardEscapeHelicopter(): void {
  if (!escapeAnchor) return;
  const dist = Math.hypot(escapeAnchor.x - player.x, escapeAnchor.z - player.z);
  const chk = checkBoarding(escape, state.day, Math.floor(state.gameMinutes / 60), dist);
  if (!chk.ok) { showToast(`🚁 ${chk.reason}`); return; }
  escape = completeBoarding(escape, state.day);
  playLootChime();
  triggerWin();
}

/** loop9-escape: spawn bầy cuối lúc 14:00 ngày bay — quân số
 *  escapeHordeSize(ngày) (10 + 2×stage xói mòn, trần 30), ở điểm
 *  trống ngoài trời vòng 60–110m quanh người chơi (pickSiegeSpots
 *  như bầy công thành), rồi kéo cả bầy về phía người chơi bằng
 *  tiếng động 200m. Bầy KHÔNG tan sau 15:00 — lỡ chuyến thì chúng
 *  ở lại như zombie thường. Trả số zombie đã spawn. */
function spawnEscapeHorde(): number {
  if (!currentMap) return 0;
  const n = escapeHordeSize(state.day);
  const spots = pickSiegeSpots(n, Math.random, player.x, player.z,
    (x, z) => hitBuildingFast(currentMap!, x, z),
    (x, z) => insideAnyWater(currentMap!, x, z));
  const zMult = state.difficulty === 'apocalypse' ? 1.4 : state.difficulty === 'hard' ? 1.2 : 1.0;
  escapeZombieIdx = [];
  let spawned = 0;
  for (const s of spots) {
    if (zombies.length >= MAX_ZOMBIES) break;
    const i = zombies.length;
    const roll = i % 12;
    const kind: ZombieKind = roll === 0 ? 'brute' : roll <= 2 ? 'runner' : 'walker';
    const maxHp = Math.round((kind === 'brute' ? 150 : kind === 'runner' ? 50 : 70) * zMult);
    const speed = kind === 'brute' ? 2.5 : kind === 'runner' ? 5.2 : 3.0;
    const a = (i * 2.39996) % (Math.PI * 2);
    zombies.push({ x: s.x, z: s.z, vx: Math.cos(a), vz: Math.sin(a), hp: maxHp, maxHp, speed, kind, scale: kind === 'brute' ? 1.4 : 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: i, siege: true });
    zombieIndex.insert(i, s.x, s.z); // S3: zombie mới vào index ngay (alertZombies ngay sau đó phải thấy nó)
    escapeZombieIdx.push(i);
    spawned++;
  }
  if (spawned > 0) alertZombies(player.x, player.z, ESCAPE3D.hordeAlertRadius, true);
  return spawned;
}

/** loop6-radioquest: giao đồ ở điểm hẹn — đủ đồ thì trừ ĐÚNG số
 *  lượng yêu cầu + cộng thưởng (theo bậc đã roll lúc phát nhiệm
 *  vụ), thiếu thì từ chối (không trừ gì). Túi không còn chỗ cho
 *  thưởng thì cũng từ chối trước khi trừ đồ, để không mất đồ oan. */
function deliverQuestAtSpot(): void {
  if (!questAnchor || quest.status !== 'open') return;
  const chk = checkQuestDelivery(quest, state.day, (id) => countItem(id));
  if (!chk.ok) { showToast(`📻 ${chk.reason}`); return; }
  const rewardWeight = quest.reward.reduce((s, r) => s + (ITEMS[r.id]?.weight ?? 0.2) * r.qty, 0);
  const freedWeight = (ITEMS[quest.itemId]?.weight ?? 0.2) * quest.qty;
  if (totalWeight() - freedWeight + rewardWeight > state.maxWeight + 0.01) {
    showToast('📻 Túi đầy — dọn chỗ cho phần thưởng rồi quay lại giao đồ.');
    return;
  }
  removeItem(quest.itemId, quest.qty);
  const rewardText = quest.reward.map((r) => `${ITEMS[r.id]?.name ?? r.id} ×${r.qty}`).join(', ');
  for (const r of quest.reward) addItem(r.id, r.qty);
  const giver = questGiverName(quest.spotIdx);
  quest = completeQuest(quest);
  questVisualKey = '';
  playLootChime();
  showToast(`✅ Đã giúp ${giver}! Nhận thưởng: ${rewardText} (đã hoàn thành ${quest.completedCount} nhiệm vụ${quest.completedCount >= QUEST3D.veteranAfter ? ' — từ giờ nhiệm vụ sau thưởng tốt hơn 1 bậc!' : ''})`);
  syncHud(); saveGame(true);
}

function nearestTrap(maxD: number = TRAPS3D.reach): Trap3D | null {
  let best: Trap3D | null = null, bd = maxD;
  for (const t of trapsHere()) {
    const d = Math.hypot(t.x - player.x, t.z - player.z);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

/** Is (x, z) inside a park/grass landuse polygon? Forage ground
 *  (and the good trap spot): pointInPoly on the map's own landuse,
 *  same convention as insideAnyBuilding (poly y = world z). */
function isOnForageGround(x: number, z: number): boolean {
  if (!currentMap) return false;
  for (const lu of currentMap.landuse ?? []) {
    if (lu.kind !== 'park' && lu.kind !== 'grass') continue;
    if (pointInPoly(x, z, lu.poly)) return true;
  }
  return false;
}

/** Water within 8 m (trap site bonus — the same 8 m probe radius
 *  2D trapping uses for its "near water" bonus). */
function isNearWater8m(x: number, z: number): boolean {
  if (!currentMap) return false;
  for (let a = 0; a < 8; a++) {
    if (insideAnyWater(currentMap, x + Math.cos(a * Math.PI / 4) * 8, z + Math.sin(a * Math.PI / 4) * 8)) return true;
  }
  return false;
}

/** Site bonus locked in when a trap is placed: +15% in grass/park,
 *  +15% near water (mirrors 2D TRAP_SITE_BONUS, both halves). */
function trapSiteBonusAt(x: number, z: number): number {
  let b = 0;
  if (isOnForageGround(x, z)) b += TRAPS3D.grassBonus;
  if (isNearWater8m(x, z)) b += TRAPS3D.waterBonus;
  return b;
}

/** Per-trap bonuses for a daily roll: stored site bonus + live
 *  animal density (only meaningful in the current zone). Loop6:
 *  the density counts REAL live animals (countAnimalsNear3D on
 *  worldMgr.animals) — a trap set where rabbits actually graze
 *  catches more. */
function trapSite(t: Trap3D): { siteBonus: number; animalBonus: number } {
  const here = (t.zone ?? state.zoneSlug) === state.zoneSlug;
  const animals = here
    ? countAnimalsNear3D(worldMgr.animals, t.x, t.z, TRAPS3D.animalRadius)
    : 0;
  return { siteBonus: t.siteBonus ?? 0, animalBonus: trapAnimalBonus3D(animals) };
}

/** Advance traps to the current day (called every frame in animate,
 *  next to tickFarmDays; catches natural rollover, sleep +4h and
 *  debug day jumps alike). Traps in other zones roll too — a trap
 *  keeps working while the player is away. */
function tickTrapDays(): void {
  if (!currentMap || state.day <= trapLastDay) return;
  const days = state.day - trapLastDay;
  const caught = advanceTraps(forageTraps, days, state.day, effSurvivalLevel(), trapSite, Math.random);
  trapLastDay = state.day;
  if (caught.length > 0) {
    trapVersion++;
    refreshTrapVisuals();
    for (const t of caught) showToast(`🪤 ${TRAP_KIND_NAME_3D[t.kind]} đã dính ${trapAnimalById3D(t.caught!).name}! Quay lại thu hoạch [E].`);
  }
}

/** A trap whose daily check is due rolls the moment the player
 *  walks up to it (so a trap placed yesterday catches when you
 *  come back to check it, not only at midnight). */
function checkTrapOnApproach(t: Trap3D): void {
  if (t.caught || !t.bait || t.lastCheckDay >= state.day) return;
  const caught = tickTrapDay([t], state.day, effSurvivalLevel(), trapSite, Math.random);
  if (caught.length > 0) {
    trapVersion++;
    refreshTrapVisuals();
    showToast(`🪤 ${TRAP_KIND_NAME_3D[t.kind]} đã dính ${trapAnimalById3D(t.caught!).name}! Bấm [E] thu hoạch.`);
  }
}

/** Respawn trickle (loop6-animals): every 30 real seconds, top the
 *  population back up — one rabbit when below the day's target, or
 *  one lone doe when the herd is entirely gone (wiped out by the
 *  player). New animals appear on grass at least 60 m from the
 *  player (out of sight, like the zombie respawn trickle's 60 m). */
function trickleAnimals(): void {
  if (!currentMap) return;
  const live = worldMgr.animals.filter((a) => a.alive);
  const rabbits = live.filter((a) => a.kind === 'rabbit').length;
  const deer = live.filter((a) => a.kind !== 'rabbit').length;
  const wantRabbit = rabbits < rabbitCountForDay3D(state.day);
  const wantDoe = deer === 0;
  if (!wantRabbit && !wantDoe) return;
  const grassPolys = (currentMap.landuse ?? []).filter((lu) => lu.kind === 'park' || lu.kind === 'grass');
  if (grassPolys.length === 0) return;
  const spot = pickAnimalSpawn3D(() => {
    const lu = grassPolys[Math.floor(Math.random() * grassPolys.length)];
    const bb = polyBBox(lu.poly);
    return { x: bb.minX + Math.random() * (bb.maxX - bb.minX), z: bb.minY + Math.random() * (bb.maxY - bb.minY) };
  }, (x, z) => isOnForageGround(x, z) && !insideAnyWater(currentMap!, x, z) && !hitBuildingFast(currentMap!, x, z),
  player.x, player.z, ANIMALS3D.respawnMinPlayerDist);
  if (!spot) return;
  if (wantRabbit) worldMgr.spawnAnimal('rabbit', spot.x, spot.z);
  else worldMgr.spawnAnimal('deer', spot.x, spot.z, { sex: 'doe' });
}

/** The canPlaceTrapAt3D world adapter for the live 3D map. */
function trapWorld(): { isWater(x: number, z: number): boolean; isInsideBuilding(x: number, z: number): boolean; roadEdgeDist(x: number, z: number): number; builtNear(x: number, z: number, r: number): boolean; trapNear(x: number, z: number, r: number): boolean; inBounds(x: number, z: number): boolean } {
  const map = currentMap!;
  return {
    isWater: (x, z) => insideAnyWater(map, x, z),
    isInsideBuilding: (x, z) => hitBuildingFast(map, x, z),
    roadEdgeDist: (x, z) => nearestRoadEdgeDist(x, z),
    builtNear: (x, z, r) => fxMgr.walls.some((w) => Math.hypot(w.x - x, w.z - z) < r + 1.2) || fxMgr.generators.some((g) => Math.hypot(g.x - x, g.z - z) < r + 1.2) || campfires.some((f) => Math.hypot(f.x - x, f.z - z) < r + 1.2),
    trapNear: (x, z, r) => forageTraps.some((t) => Math.hypot(t.x - x, t.z - z) < r),
    inBounds: (x, z) => Math.abs(x) < 2000 && Math.abs(z) < 2000,
  };
}

// --- Campfire & cooking (loop2-cooking) ------------------------------------
// Campfires live in memory + save (fields `cookingCampfires` /
// `cookingSpoil`, no SAVE_VERSION bump — old saves just load with
// no fires and fresh spoil clocks). Visuals are plain flat-colour
// meshes + a PointLight, no hand-drawn textures: a stone ring, a
// log cone and a flickering flame cone + grey smoke puffs.
let campfires: Campfire3D[] = [];
/** id -> in-game day the stack was first acquired (spoil clock). */
let cookingSpoil: CookingSpoilMap = {};
/** loop4-e-hijack: món nấu từ nguyên liệu ôi/thiu (xem cooking3d.ts —
 *  nấu KHÔNG làm sạch đồ ôi, món nấu ra vẫn gây ngộ độc khi ăn). */
let cookingTainted: TaintedDishMap3D = {};
/** How many units of a dish the player owns (bag + every vehicle
 *  trunk) — the cap pruneTaintedDishes3D uses so a dropped / eaten
 *  tainted dish stops haunting fresh dishes cooked later. */
function ownedDishQty(id: string): number {
  let n = countItem(id);
  for (const v of vehicleMgr.vehicles) for (const st of v.trunk) if (st.id === id) n += st.qty;
  return n;
}
/** loop4-e-hijack: ăn một phần món ôi — trừ số phần ôi còn lại rồi
 *  lăn ngộ độc theo stage (phần ôi ăn trước phần ngon trong chồng). */
function eatTaintedDish(id: string, stage: SpoilStage | null): void {
  if (!stage) return;
  const e = cookingTainted[id];
  if (e) { e.n -= 1; if (e.n <= 0) delete cookingTainted[id]; }
  const t = taintedDishEat3D(stage, Math.random);
  if (t.poisoned) {
    deep.poison = Math.min(100, deep.poison + t.poison);
    showToast(stage === 'rotten' ? '🤢 Món này nấu từ đồ thiu — ngộ độc thực phẩm nặng!' : '🤢 Món này nấu từ đồ ôi — ăn vào ngộ độc!');
  }
}
interface CampfireVisual { fire: Campfire3D; group: THREE.Group; flame: THREE.Mesh; light: THREE.PointLight; smoke: THREE.Mesh[]; }
let campfireVisuals: CampfireVisual[] = [];
const campfireGroup = new THREE.Group();
scene.add(campfireGroup);
const campStoneMat = new THREE.MeshLambertMaterial({ color: 0x8a8d94 });
const campLogMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
const campFlameMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.92 });
const campEmberMat = new THREE.MeshBasicMaterial({ color: 0xff3d00, transparent: true, opacity: 0.85 });
const campSmokeMat = new THREE.MeshBasicMaterial({ color: 0x9aa0a8, transparent: true, opacity: 0.28 });

/** Campfires built in the current zone (fires in other zones keep
 *  burning while the player is away, but only render where built). */
function campfiresHere(): Campfire3D[] {
  return campfires.filter((f) => (f.zone ?? state.zoneSlug) === state.zoneSlug);
}

/** Build (or rebuild after load) the visual for one campfire. */
function addCampfireVisual(f: Campfire3D): void {
  const group = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.3), campStoneMat);
    stone.position.set(Math.cos(a) * 0.85, 0.12, Math.sin(a) * 0.85);
    stone.rotation.y = a;
    group.add(stone);
  }
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), campLogMat);
    log.position.y = 0.32;
    log.rotation.set(Math.PI / 3, 0, (i / 3) * Math.PI * 2);
    group.add(log);
  }
  const ember = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12), campEmberMat);
  ember.rotation.x = -Math.PI / 2;
  ember.position.y = 0.06;
  group.add(ember);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 8), campFlameMat);
  flame.position.y = 0.85;
  group.add(flame);
  const smoke: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), campSmokeMat);
    puff.position.set(0, 1.8 + i * 0.7, 0);
    group.add(puff);
    smoke.push(puff);
  }
  const light = new THREE.PointLight(0xff8c2a, 16, CAMPFIRE3D.lightRadius);
  light.position.set(0, 1.6, 0);
  group.add(light);
  group.position.set(f.x, 0, f.z);
  campfireGroup.add(group);
  campfireVisuals.push({ fire: f, group, flame, light, smoke });
}

function refreshCampfireVisuals(): void {
  for (const v of campfireVisuals) campfireGroup.remove(v.group);
  campfireVisuals = [];
  for (const f of campfiresHere()) addCampfireVisual(f);
}

/** Place a campfire: state + visual. Returns the fire, or null when
 *  the spot is not walkable ground (inside a building / in water /
 *  on a road centre / too close to another build). */
function placeCampfire(x: number, z: number, fuel: number): Campfire3D | null {
  if (!currentMap) return null;
  if (hitBuildingFast(currentMap, x, z) || insideAnyWater(currentMap, x, z)) return null;
  if (campfires.some((f) => Math.hypot(f.x - x, f.z - z) < 3)) return null;
  if (fxMgr.walls.some((w) => Math.hypot(w.x - x, w.z - z) < 2.5)) return null;
  if (fxMgr.generators.some((g) => Math.hypot(g.x - x, g.z - z) < 2.5)) return null;
  const f = newCampfire3D(x, z, fuel, nowAbsMin(), state.zoneSlug);
  campfires.push(f);
  addCampfireVisual(f);
  return f;
}
const plotGroup = new THREE.Group();
scene.add(plotGroup);
const plotSoilGeo = new THREE.BoxGeometry(1.8, 0.18, 1.8);
const plotSoilMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
const plotDeadMat = new THREE.MeshLambertMaterial({ color: 0x5a5148 });
const plotSproutGeo = new THREE.ConeGeometry(0.3, 1, 6);
const plotSproutMat = new THREE.MeshLambertMaterial({ color: 0x3f9e4d });
const plotRipeGeo = new THREE.SphereGeometry(0.22, 8, 6);
const plotRipeMats = new Map<string, THREE.MeshLambertMaterial>();

/** Plots dug in the current zone (plots in other zones keep growing
 *  while the player is away, but only render where they were dug). */
function plotsHere(): Plot3D[] {
  return farmPlots.filter((p) => (p.zone ?? state.zoneSlug) === state.zoneSlug);
}

function refreshPlotMeshes(): void {
  plotGroup.clear();
  for (const p of plotsHere()) {
    const soil = new THREE.Mesh(plotSoilGeo, p.dead ? plotDeadMat : plotSoilMat);
    soil.position.set(p.x, 0.09, p.z);
    plotGroup.add(soil);
    if (!p.crop || p.dead) continue;
    const stage = growthStage3D(p);
    if (stage === 0) continue;
    const sprout = new THREE.Mesh(plotSproutGeo, plotSproutMat);
    sprout.scale.set(0.7 + stage * 0.25, 0.25 + stage * 0.3, 0.7 + stage * 0.25);
    sprout.position.set(p.x, 0.18 + sprout.scale.y * 0.5, p.z);
    plotGroup.add(sprout);
    if (isMature3D(p)) {
      let mat = plotRipeMats.get(p.crop);
      if (!mat) { mat = new THREE.MeshLambertMaterial({ color: CROPS3D[p.crop].ripeColor }); plotRipeMats.set(p.crop, mat); }
      const fruit = new THREE.Mesh(plotRipeGeo, mat);
      fruit.position.set(p.x, 0.55 + stage * 0.18, p.z);
      plotGroup.add(fruit);
    }
  }
}

function nearestPlot(maxD = 2.8): Plot3D | null {
  let best: Plot3D | null = null, bd = maxD;
  for (const p of plotsHere()) {
    const d = Math.hypot(p.x - player.x, p.z - player.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/** Metres from the road surface edge at (x, z). */
function nearestRoadEdgeDist(x: number, z: number): number {
  if (!currentMap) return 999;
  let best = Infinity;
  for (const r of currentMap.roads) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const d = distToSegment(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]) - r.w / 2;
      if (d < best) best = d;
    }
  }
  return best;
}

/** The canDigAt3D world adapter for the live 3D map. */
function farmWorld(): { isWater(x: number, z: number): boolean; isInsideBuilding(x: number, z: number): boolean; roadEdgeDist(x: number, z: number): number; builtNear(x: number, z: number, r: number): boolean; plotNear(x: number, z: number, r: number): boolean; inBounds(x: number, z: number): boolean } {
  const map = currentMap!;
  return {
    isWater: (x, z) => insideAnyWater(map, x, z),
    isInsideBuilding: (x, z) => hitBuildingFast(map, x, z),
    roadEdgeDist: (x, z) => nearestRoadEdgeDist(x, z),
    builtNear: (x, z, r) => fxMgr.walls.some((w) => Math.hypot(w.x - x, w.z - z) < r + 1.2) || fxMgr.generators.some((g) => Math.hypot(g.x - x, g.z - z) < r + 1.2),
    plotNear: (x, z, r) => farmPlots.some((p) => Math.hypot(p.x - x, p.z - z) < r),
    inBounds: (x, z) => Math.abs(x) < 2000 && Math.abs(z) < 2000,
  };
}

function farmDigSpot(): { x: number; z: number } {
  return { x: Math.floor(player.x) + 0.5, z: Math.floor(player.z) + 0.5 };
}

function isNearWater(): boolean {
  if (!currentMap) return false;
  for (let a = 0; a < 8; a++) {
    if (insideAnyWater(currentMap, player.x + Math.cos(a * Math.PI / 4) * 7, player.z + Math.sin(a * Math.PI / 4) * 7)) return true;
  }
  return false;
}

/** loop2-content: cấp Sinh tồn hiệu dụng — trait Dân dã +2 cấp cho mọi
 *  tính toán nông trại/câu cá (tưới/lớn/thu hoạch/cắn câu), không đụng
 *  farming3d.ts của đợt 1. */
function effSurvivalLevel(): number {
  return deep.skills.survival.level + (state.traits.includes('outdoorsman') ? 2 : 0);
}

/** Advance plots to the current day (called every frame in animate;
 *  catches natural rollover, sleep +4h and debug day jumps alike). */
function tickFarmDays(): void {
  if (!currentMap || state.day <= farmLastDay) return;
  const days = state.day - farmLastDay;
  advancePlots(farmPlots, days, fxMgr.raining, effSurvivalLevel());
  farmLastDay = state.day;
  farmVersion++;
  refreshPlotMeshes();
  const ripe = plotsHere().filter(isMature3D).length;
  if (ripe > 0) showToast(`🌱 Có ${ripe} luống rau đã chín — về thu hoạch!`);
}

const player = { x: 0, z: 0, yaw: 0 };
// PILLAR A4 — tầng hiện tại của người chơi (0 = mặt đất; y =
// tầng × 3.2m). Zombie + chó + thú chỉ sống ở tầng trệt, nên mọi
// tương tác cùng-tầng (cắn, chém, chó đi theo) đều so với số này.
let playerFloor = 0;
// loop12-A3: đồ đang mặc theo slot (đầu/thân/tay/chân) — xem
// clothing3d.ts. Đồ mặc vẫn nằm trong túi (như vũ khí đang cầm),
// vẫn tính cân nặng; save field optional `clothing`, không bump v5.
let clothingWorn: ClothingWorn = freshClothing();
/** Độ cao y (m) của tầng người chơi đang đứng. */
function floorYNow(): number { return floorY(playerFloor); }
/** Số tầng 3D của nhà đang đứng (1 khi ngoài trời). */
function currentBuildingMaxFloors(): number {
  if (state.currentBuilding < 0 || !currentMap) return 1;
  return buildingFloorCount3D(currentMap.buildings[state.currentBuilding]);
}
/** Text HUD "Trong nhà" kèm tầng — `🏠 Trong nhà: <tên> — Tầng X/Y`. */
function indoorHudText(bIdx: number): string {
  const maxF = currentMap ? buildingFloorCount3D(currentMap.buildings[bIdx]) : 1;
  return `🏠 Trong nhà: ${buildingDisplayName(currentMap!.buildings[bIdx])} — Tầng ${playerFloor + 1}/${maxF}`;
}
/** Đổi tầng: nâng người + nội thất + cầu thang + HUD theo tầng mới.
 *  silent = true khi restore save (không toast, không save lại —
 *  loadZone đang bật cờ zoneLoading nên saveGame cũng tự chặn). */
function applyFloor(floor: number, silent = false): void {
  const maxF = currentBuildingMaxFloors();
  const next = clampFloor(floor, maxF);
  playerFloor = next;
  playerGroup.position.y = floorYNow();
  interiorMgr.setFloor(next);
  if (currentMap) interiorMgr.refreshNearbyStairs(currentMap, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), next, true);
  if (state.currentBuilding >= 0) hudIndoor.textContent = indoorHudText(state.currentBuilding);
  if (!silent) {
    showToast(next === 0 ? '🪜 Xuống tầng trệt' : `🪜 Lên tầng ${next + 1}/${maxF}`);
    syncHud(); saveGame(true);
  }
}
const state = {
  charName: 'Nguyễn Minh',
  occupation: 'unemployed',
  traits: [] as string[],
  difficulty: 'normal' as 'normal' | 'hard' | 'apocalypse',
  hp: 100,
  maxHp: 100,
  stamina: 100,
  food: 100,
  water: 100,
  bleeding: false,
  equippedId: null as string | null,
  meleeMult: 1.0,
  maxWeight: 12.0,
  kills: 0,
  day: 1,
  gameMinutes: 9 * 60,
  zoneSlug: 'hoang-cau',
  currentBuilding: -1,
  flashlightOn: false,
  atkCd: 0,
  slashTimer: 0,
  muzzleTimer: 0,
  hurtTimer: 0,
  dead: false,
  tut: [false, false, false, false, false], // 5 tutorial steps matching 2D!
};

let camMode: 'follow' | 'map' = 'follow';
let timeMode: 'day' | 'sunset' | 'night' = 'day';
const cam = { targetX: 0, targetZ: 0, dist: 42, theta: 0.56, phi: 0.66 };

// --- Inventory Helpers ------------------------------------------------------
function countItem(id: string): number {
  return inventory.find((s) => s.id === id)?.qty ?? 0;
}

function totalWeight(): number {
  return inventory.reduce((s, st) => s + (ITEMS[st.id]?.weight ?? 0.2) * st.qty, 0);
}

/** loop9-hidecraft: sức chứa tối đa hiệu dụng — cơ bản 12 kg + trait
 *  Khỏe mạnh +4 / Thể trạng yếu −2 + bao da +4 khi mang trong túi
 *  (chỉ 1 bao có tác dụng). Gọi lại sau mỗi lần túi đổi đồ, vì bao
 *  da có thể được chế ra, nhặt lên hay dùng hết bất cứ lúc nào. */
function recalcMaxWeight(): void {
  state.maxWeight = effMaxWeightKg(
    state.traits.includes('strong'),
    state.traits.includes('weak'),
    countItem('leather_pouch') > 0,
  );
}

function addItem(id: string, qty = 1): boolean {
  const def = ITEMS[id];
  if (!def || qty <= 0) return false;
  // loop9-hidecraft: bao da đầu tiên tự nâng sức chứa (+4 kg) nên
  // được tính vào trần TRƯỚC khi kiểm nặng — túi đang 12/12 kg vẫn
  // nhặt được bao da (12,4 kg <= 16 kg), bao thứ hai thì không.
  const cap = id === 'leather_pouch' && countItem('leather_pouch') === 0
    ? state.maxWeight + LEATHER_POUCH_BONUS_KG : state.maxWeight;
  if (totalWeight() + def.weight * qty > cap + 0.01) {
    // loop10-feedback (c): toast hiện SỐ KG SẼ CÓ sau khi nhặt món
    // này — con số đó vượt trần thật (vd 12.6/12.0 kg), không còn
    // hiện số kg hiện tại (vd 8.6/12.0 kg) khiến cảnh báo trông như
    // hiện cả khi chưa quá giới hạn. Điều kiện chặn không đổi:
    // vừa đúng giới hạn (<= cap + 0.01) vẫn nhặt được.
    showToast(overweightAddText(def.name, qty, def.weight, totalWeight(), cap));
    return false;
  }
  const ex = inventory.find((s) => s.id === id);
  if (ex) ex.qty += qty;
  else inventory.push({ id, qty });
  // loop2-cooking: spoil clock starts the day a perishable first
  // lands in the bag (stack merges keep the oldest day).
  noteAcquired3D(cookingSpoil, id, state.day);
  if (def.kind === 'weapon' && !state.equippedId) state.equippedId = id;
  recalcMaxWeight();
  return true;
}

function removeItem(id: string, qty = 1): boolean {
  const idx = inventory.findIndex((s) => s.id === id);
  if (idx < 0 || inventory[idx].qty < qty) return false;
  inventory[idx].qty -= qty;
  if (inventory[idx].qty <= 0) {
    inventory.splice(idx, 1);
    // loop2-cooking: last of a spoilable leaves the bag — its spoil
    // clock goes with it (a fresh stack starts fresh).
    delete cookingSpoil[id];
    if (state.equippedId === id) state.equippedId = null;
    // loop12-A3: vứt món quần áo cuối cùng đang mặc thì tự tháo
    // khỏi slot (không để slot trỏ tới món không còn trong túi).
    if (isClothingId(id)) {
      const slot = clothingSlotOf(id)!;
      if (clothingWorn[slot]?.id === id) {
        unwearClothing(clothingWorn, slot);
        refreshPlayerClothing();
      }
    }
    // loop4-radio-on: radio cuối cùng rời túi (vứt/cất cốp) thì đài
    // tắt theo — không để listening=true kẹt lại rồi tự bật khi
    // nhặt được radio khác (HUD/modal cũng hết lệch trạng thái).
    if (id === 'radio' && radio.listening) { radio.listening = false; radio.listenedMin = 0; }
  }
  // loop9-hidecraft: vứt/mất bao da thì sức chứa tụt lại ngay.
  recalcMaxWeight();
  return true;
}

function completeTut(step: number): void {
  if (state.tut[step]) return;
  state.tut[step] = true;
  playLootChime();
  const doneCount = state.tut.filter(Boolean).length;
  if (doneCount === 5) showToast('🎉 Hoàn thành toàn bộ Nhiệm vụ mở đầu (5/5)!');
  syncHud();
}

// --- Spatial Grid & Collision -----------------------------------------------
// S2: lưới ô của nhà sống trong spatial3d.ts (createBuildingIndex); 3 hàm
// dưới chỉ còn là wrapper mỏng giữ nguyên chữ ký cho mọi call site cũ.
function buildSpatialGrid(map: GameMap): void {
  buildingIndex = createBuildingIndex(BLD_CELL, map.buildings.map((b) => polyBBox(b.poly)));
}

function nearbyBuildingIds(x: number, z: number, r = 1): number[] {
  return buildingIndex ? buildingIndex.queryNearby(x, z, r) : [];
}

function hitBuildingFast(map: GameMap, x: number, z: number): boolean {
  if (!buildingIndex) return false;
  for (const i of buildingIndex.queryCell(x, z)) {
    if (pointInPoly(x, z, map.buildings[i].poly)) return true;
  }
  return false;
}

function hitPlacedWall(x: number, z: number): boolean {
  for (let i = 0; i < fxMgr.walls.length; i++) {
    const w = fxMgr.walls[i];
    const dx = x - w.x, dz = z - w.z;
    if (dx * dx + dz * dz > 4.0) continue;
    const c = Math.cos(-w.yaw), s = Math.sin(-w.yaw);
    if (Math.abs(dx * c - dz * s) < 1.65 && Math.abs(dx * s + dz * c) < 0.45) return true;
  }
  return false;
}

function isPlayerBlocked(map: GameMap, x: number, z: number): boolean {
  if (insideAnyWater(map, x, z)) return true;
  for (const bIdx of nearbyBuildingIds(x, z, 1)) {
    const b = map.buildings[bIdx];
    const door = interiorMgr.getDoor(map, bIdx);
    const isOpen = (interiorMgr.openDoors.has(bIdx) || interiorMgr.brokenDoors.has(bIdx)) && (interiorMgr.barricades.get(bIdx) ?? 0) === 0;
    if (isWallBlocked(x, z, b, door, isOpen)) return true;
  }
  const act = interiorMgr.getActive();
  if (act) {
    for (const [wx1, wz1, wx2, wz2] of act.interior.walls) {
      if (distToSegment(x, z, wx1, wz1, wx2, wz2) < 0.25) return true;
    }
    // fix-interior-orientation: furniture is rotated with the house,
    // so the old inline AABB test blocked the empty corners outside
    // a rotated piece and let the player clip its long sides — use
    // the shared oriented test (same 0.22 margin as before).
    if (isFurnitureBlocked(x, z, act.interior.furniture, 0.22)) return true;
  }
  return false;
}

/** Chặn di chuyển của zombie: nước, tường nhà (cửa đóng/ván chắn thì
 *  chặn, cửa mở/cửa vỡ thì cho qua lối đi), tường người chơi dựng.
 *  KHÔNG chặn bởi vách/ngăn hay đồ đạc trong nhà (giữ hành vi cũ). */
function isZombieBlocked(map: GameMap, x: number, z: number): boolean {
  if (insideAnyWater(map, x, z)) return true;
  for (const bIdx of nearbyBuildingIds(x, z, 1)) {
    const b = map.buildings[bIdx];
    const door = interiorMgr.getDoor(map, bIdx);
    const isOpen = (interiorMgr.openDoors.has(bIdx) || interiorMgr.brokenDoors.has(bIdx)) && (interiorMgr.barricades.get(bIdx) ?? 0) === 0;
    if (isWallBlocked(x, z, b, door, isOpen)) return true;
  }
  if (hitPlacedWall(x, z)) return true;
  return false;
}

/** loop3-bite-wall: điểm trên đường cắn zombie→người chơi có bị chặn
 *  không — va chạm zombie (tường nhà/cửa đóng/ván chắn/tường dựng) +
 *  vách ngăn trong nhà. isZombieBlocked cố tình bỏ qua vách (zombie
 *  đi xuyên vách được trong nhà — giữ hành vi cũ), nhưng cắn xuyên
 *  vách thì không: đường cắn phải sạch mới được cắn. */
function isBiteBlocked(map: GameMap, x: number, z: number): boolean {
  if (isZombieBlocked(map, x, z)) return true;
  const act = interiorMgr.getActive();
  if (act) {
    for (const [wx1, wz1, wx2, wz2] of act.interior.walls) {
      if (distToSegment(x, z, wx1, wz1, wx2, wz2) < 0.25) return true;
    }
  }
  return false;
}

/** Cửa ĐÓNG gần nhất trong 2.2m của zombie (để AI đập cửa). */
function zombieDoorNear(map: GameMap, x: number, z: number): { bIdx: number; dist: number } | null {
  let best: { bIdx: number; dist: number } | null = null;
  for (const bIdx of nearbyBuildingIds(x, z, 1)) {
    if (interiorMgr.openDoors.has(bIdx) || interiorMgr.brokenDoors.has(bIdx)) continue;
    const d = distToDoorOpening(x, z, interiorMgr.getDoor(map, bIdx));
    if (d < 2.2 && (!best || d < best.dist)) best = { bIdx, dist: d };
  }
  return best;
}

/** Vị trí mở cửa của nhà bIdx (zombie tìm cửa sau khi vỡ kính). */
function zombieDoorPos(map: GameMap, bIdx: number): { x: number; z: number } | null {
  if (bIdx < 0 || bIdx >= map.buildings.length) return null;
  const d = interiorMgr.getDoor(map, bIdx);
  return { x: d.mid.x, z: d.mid.y };
}

/** Nhà mà zombie đang đập tường ngoài + người chơi đang ở trong đó
 *  (để AI đập cửa sổ); null khi người chơi ở ngoài trời / nhà khác. */
function zombieWallTarget(map: GameMap, x: number, z: number): { bIdx: number } | null {
  if (state.currentBuilding < 0) return null;
  const b = map.buildings[state.currentBuilding];
  if (pointInPoly(x, z, b.poly)) return null; // zombie đã ở trong nhà
  if (distToBoundary(x, z, b) < 1.2) return { bIdx: state.currentBuilding };
  return null;
}

/** Đồng bộ event từ AI zombie: ván/cửa/kính vỡ → cửa 3D, toast, moodle. */
function handleZombieAiEvent(ev: AiEvent): void {
  if (!currentMap || ev.bIdx === undefined) return;
  const near = Math.hypot(ev.x - player.x, ev.z - player.z) < 40;
  if (ev.type === 'plankBroken') {
    const cur = interiorMgr.barricades.get(ev.bIdx) ?? 0;
    if (cur > 1) interiorMgr.barricades.set(ev.bIdx, cur - 1);
    else interiorMgr.barricades.delete(ev.bIdx);
    interiorMgr.refreshNearbyDoors(currentMap, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), true);
    lastDoorBangAtMs = Date.now();
    if (near) showToast('🪵 Ván chắn cửa bị zombie đập vỡ!');
  } else if (ev.type === 'doorBroken') {
    interiorMgr.brokenDoors.add(ev.bIdx);
    interiorMgr.openDoors.add(ev.bIdx);
    interiorMgr.barricades.delete(ev.bIdx);
    interiorMgr.refreshNearbyDoors(currentMap, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), true);
    lastDoorBangAtMs = Date.now();
    if (near) showToast('🚪 Cửa bị zombie đập vỡ — chúng tràn vào!');
    // loop12-pillar2: đột nhập (zombie phá cửa) làm hú báo động nhà.
    maybeTriggerHouseAlarm(ev.bIdx, ev.x, ev.z, 'zombie phá cửa');
  } else if (ev.type === 'windowPlankBroken') {
    // loop7-build: zombie đập vỡ 1 ván cửa sổ — như plankBroken
    // nhưng cho cửa sổ (AI đã trừ trong windows map của nó, đây là
    // phía đếm ván hiển thị/prompt của interiorMgr).
    const curW = interiorMgr.windowBarricades.get(ev.bIdx) ?? 0;
    if (curW > 1) interiorMgr.windowBarricades.set(ev.bIdx, curW - 1);
    else interiorMgr.windowBarricades.delete(ev.bIdx);
    zombieAi.setWindowPlanks(ev.bIdx, Math.max(0, curW - 1));
    interiorMgr.refreshNearbyDoors(currentMap, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), true);
    lastDoorBangAtMs = Date.now();
    if (near) showToast('🪵 Ván chắn cửa sổ bị zombie đập vỡ!');
  } else if (ev.type === 'windowSmashed') {
    lastDoorBangAtMs = Date.now();
    if (near) showToast('🪟 Zombie đập vỡ cửa sổ gần đây!');
    // loop12-pillar2: đột nhập (zombie đập vỡ kính) làm hú báo động nhà.
    maybeTriggerHouseAlarm(ev.bIdx, ev.x, ev.z, 'zombie đập vỡ kính');
  }
}

function nearestStreetName(map: GameMap, x: number, z: number): string {
  let bestD = Infinity, bestName = 'Phố nội đô Hà Nội';
  for (const r of map.roads) {
    if (!r.name) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const d = distToSegment(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]);
      if (d < bestD) { bestD = d; bestName = r.name; }
    }
  }
  return bestName;
}

/** loop11-eyefix6 (b): the street label's ONLY writer used to be the
 *  1.2 s throttle in animate() — syncHud() never touched it. After a
 *  teleport / portal / zone load the old district's street stayed
 *  visible until the next throttle tick (and a tick landing mid-load,
 *  with currentMap already new but the player still at old coords,
 *  could even write a wrong name). Refresh it synchronously whenever
 *  the player is repositioned, so the label is correct the moment the
 *  loading screen lifts; the walking throttle below still handles
 *  ordinary movement. */
function refreshStreetLabel(): void {
  if (!currentMap) return;
  hudStreet.textContent = `Đường: ${nearestStreetName(currentMap, player.x, player.z)}`;
}

// --- Lighting & Camera ------------------------------------------------------
function applySkyLighting(mode: 'day' | 'sunset' | 'night'): void {
  timeMode = mode;
  for (const n of labelNodes) n.el.classList.toggle('night', mode === 'night');
  if (mode === 'day') {
    scene.background = new THREE.Color(0xe6eef5);
    (scene.fog as THREE.FogExp2).color.setHex(0xe8eff5);
    (scene.fog as THREE.FogExp2).density = 0.00045;
    sunLight.color.setHex(0xfffdf8); sunLight.intensity = 1.38;
    // loop12-eyefix: hemi cũ (trời 0xeaf4ff xanh-trắng / đất 0x8896a8
    // xám-xanh) làm mặt tường khuất nắng ra xám trung tính, mất hẳn
    // sắc vàng đất của bảng màu. Hemi ấm (trời kem / đất nâu-xám)
    // giữ sắc tường, mặt trời vẫn trắng để không ám vàng toàn cảnh.
    hemiLight.color.setHex(0xfff3e2); hemiLight.groundColor.setHex(0x9a8d76); hemiLight.intensity = 0.92;
    if (cityResult) cityResult.waterUniforms.uNight.value = 0;
    if (cityResult) cityResult.setNightFactor(0);
  } else if (mode === 'sunset') {
    scene.background = new THREE.Color(0xdc9f76);
    (scene.fog as THREE.FogExp2).color.setHex(0xd89870);
    (scene.fog as THREE.FogExp2).density = 0.0008;
    // loop12-eyefix: hoàng hôn cũ nhuộm cả đường nhựa thành nâu
    // sô-cô-la (mẫu pixel đường #6b442a) — mặt trời 0xff9c54 +
    // hemi 0xffcca4 quá cam. Nhạt bớt cả hai + giảm cường độ để
    // vẫn rõ hoàng hôn mà nhựa đường giữ xám ấm.
    sunLight.color.setHex(0xffab6e); sunLight.intensity = 1.5;
    hemiLight.color.setHex(0xffd9b8); hemiLight.groundColor.setHex(0x5a4a42); hemiLight.intensity = 0.66;
    if (cityResult) cityResult.waterUniforms.uNight.value = 0.25;
    if (cityResult) cityResult.setNightFactor(0.45);
  } else {
    scene.background = new THREE.Color(0x0b1220);
    (scene.fog as THREE.FogExp2).color.setHex(0x0d1626);
    (scene.fog as THREE.FogExp2).density = 0.0014;
    // loop12-eyefix: đêm cũ tối đến mức nhân vật gần như tàng hình
    // (mẫu pixel đường #030917, chỉ còn vòng vàng dưới chân) — nhích
    // mặt trời 0.48 → 0.55 và hemi 0.38 → 0.46 để đường/vỉa đọc được,
    // đêm vẫn tối (đèn pin [F] vẫn có việc).
    sunLight.color.setHex(0x6b8ec2); sunLight.intensity = 0.55;
    hemiLight.color.setHex(0x2c4062); hemiLight.groundColor.setHex(0x161b24); hemiLight.intensity = 0.46;
    if (cityResult) cityResult.waterUniforms.uNight.value = 0.92;
    if (cityResult) cityResult.setNightFactor(0.95);
  }
  lastShadowX = Infinity;
  renderer.shadowMap.needsUpdate = true;
}

function toggleMapOverview(): void {
  camMode = camMode === 'map' ? 'follow' : 'map';
  document.getElementById('btn-map')!.classList.toggle('active', camMode === 'map');
  if (camMode === 'map' && cityResult) {
    cam.targetX = cityResult.lakeCenter.x;
    cam.targetZ = cityResult.lakeCenter.z;
    cam.dist = 390;
    cam.phi = 0.64;
  } else {
    cam.targetX = player.x;
    cam.targetZ = player.z;
    cam.dist = 42;
    cam.phi = 0.66;
  }
}

// --- Save / Load ------------------------------------------------------------
function saveGame(silent = true): void {
  if (!currentMap || state.dead || gameWon || gamePhase !== 'playing' || zoneLoading) return;
  try {
    // loop3-gen-vanish: snapshot the live generators' fuel into the
    // per-zone store before serialising, so the save holds the
    // current tank levels of every zone, not just this zone's.
    placedGenerators = snapshotGeneratorStore(placedGenerators, state.zoneSlug, liveGenerators());
    // loop6-animals: snapshot the live animals + carcasses of this
    // zone into the per-zone store before serialising (same reason
    // as generators — the 20s autosave must not wipe other zones).
    animalStore = snapshotAnimalStore(animalStore, state.zoneSlug, worldMgr.liveAnimals());
    animalCarcasses = snapshotCarcassStore(animalCarcasses, state.zoneSlug, worldMgr.carcasses);
    // loop7-build: snapshot the live walls of this zone into the
    // per-zone store before serialising (same reason — autosave sau
    // teleport không được xóa tường các quận khác).
    placedWalls = snapshotWallStore(placedWalls, state.zoneSlug, liveWalls());
    // loop9-barricade-zone: snapshot the live barricade/door state
    // of this zone into the per-zone store before serialising (same
    // reason — autosave sau teleport không được xóa ván các quận khác).
    barricadeStore = snapshotBarricadeStore(barricadeStore, state.zoneSlug, liveBarricades());
    // loop10-autosave: đo chi phí ghi (stringify + setItem đồng bộ)
    // để autotest assert không giật; payload xây 1 lần rồi ghi.
    const t0 = performance.now();
    const payload = JSON.stringify({
      v: 5, state, deep, inventory, med3d: serializeMedical3d(med3d),
      savedAt: Date.now(), mapFp: MAP_FINGERPRINT,
      x: +player.x.toFixed(2), z: +player.z.toFixed(2), yaw: +player.yaw.toFixed(2),
      // PILLAR A4: tầng hiện tại (field optional, không bump v5 —
      // save cũ không có thì load về tầng trệt; restore + kẹp theo
      // số tầng thật của nhà ở cuối loadZone).
      floor: playerFloor,
      // loop9-barricade-zone: ván chắn cửa/cửa sổ + HP ván + HP cửa +
      // cửa mở/vỡ + KÍNH VỠ (loop10, `smashed`), PER-ZONE
      // (BarricadeSave[], mọi quận — xem build3d).
      // Ghi đè 6 field bIdx trần cũ (openDoors / barricades [[bIdx,
      // planks]] / windowBarricades / brokenDoors / doorDamage /
      // windowDamage): bIdx trần của quận khác là nhà khác, và
      // loadZone reset() xóa live state mỗi lần đổi quận. Save cũ
      // vẫn đọc được qua mergeLegacyBarricadeSave (không bump v5).
      barricades: barricadeStore,
      searchedFurn: [...interiorMgr.searchedFurn],
      // loop5-lootrespawn: the authoritative loot record — last-looted
      // game day per container (key `${zone}:${bIdx}:${fIdx}`) + the
      // current rolls (leftovers included). Old saves have neither:
      // their containers roll fresh once (no day record = never
      // looted), and no SAVE_VERSION bump is needed.
      lootedContainers: [...lootedContainers.entries()],
      containerLoot: [...containerLootCache.entries()].filter(([, items]) => items.length > 0),
      walls: placedWalls.map((w) => ({ x: w.x, z: w.z, yaw: w.yaw, zone: w.zone })),
      // loop3-gen-vanish: snapshot the live fuel first, then save ALL
      // zones from the store — saving only the current zone's live
      // generators used to let the 20s autosave overwrite the save
      // with an empty list after a teleport, deleting the other
      // zones' generators for good.
      generators: placedGenerators.map((g) => ({ x: g.x, z: g.z, fuel: Math.round(g.fuel), zone: g.zone })),
      lootedBunkers: worldMgr.bunkers.map((b, i) => (b.looted ? i : -1)).filter((i) => i >= 0),
      recruitedNpcs: worldMgr.npcs.map((n, i) => (n.recruited ? i : -1)).filter((i) => i >= 0),
      // loop1-farming: plots + farm clock (optional fields — old saves
      // load with no plots; SAVE_VERSION stays v5).
      plots: farmPlots,
      farmLastDay,
      // loop4-forage: traps (plain array, all zones — old saves load
      // with no traps; SAVE_VERSION stays v5). The array is never
      // wiped by loadZone, so no per-zone snapshot is needed here
      // (unlike generators, which live in fxMgr).
      traps: forageTraps,
      // loop2-vehicles: tình trạng + chìa + cốp từng xe (optional —
      // save cũ không có thì giữ tình trạng vừa spawn, không bump v5).
      vehicles: vehicleMgr.serialize(),
      // loop2-cooking: campfires + spoil clocks (optional fields —
      // old saves load with no fires and fresh spoil clocks).
      cookingCampfires: campfires.map((f) => ({ x: +f.x.toFixed(1), z: +f.z.toFixed(1), fuel: Math.round(f.fuel), zone: f.zone ?? state.zoneSlug })),
      cookingSpoil,
      cookingTainted,
      // loop2-radio: trạng thái radio + nhật ký phát sóng (optional —
      // save cũ không có thì load mặc định, không bump version).
      radio: serializeRadio(radio),
      // loop5-barter: trust + túi NPC (optional — save cũ không có
      // thì load mặc định trust 20 + túi roll mới, không bump v5).
      npcBarter: serializeNpcBarter3D(npcBarter),
      // loop5-trader: vị trí hôm nay + stock (optional — save cũ
      // không có thì fresh + roll lại, không bump version).
      trader: serializeTrader(trader),
      // loop5-supplydrop: thùng tiếp tế per-zone (optional — save cũ
      // không có thì load với không thùng nào; thùng đã mở giữ
      // opened=true + loot=[] nên không bao giờ hồi lại).
      supplyDrops,
      // loop12-pillar2: xác zombie lục được per-zone + nhà đang hú còi
      // (optional — save cũ không có thì không xác / không còi nào;
      // xác hết hạn 3 ngày bị bỏ lúc merge; không bump v5).
      corpses,
      alarms: houseAlarms.filter((a) => !a.silenced && a.ringingUntilAbsMin !== null),
      // loop6-animals: live animals + carcasses per-zone (optional —
      // old saves have neither and spawn fresh; no version bump).
      animals: animalStore,
      animalCarcasses,
      // loop10-dog: chó đồng hành, mọi quận (optional — save cũ
      // không có thì load với chó hoang mới spawn, không bump
      // version; chó thuần đi theo người chơi qua đổi quận).
      dogs,
      // loop6-rainbarrel: thùng mưa per-zone (optional — save cũ
      // không có thì load với không thùng nào; không bump version).
      rainBarrels: rainBarrels.map((b) => ({ x: +b.x.toFixed(1), z: +b.z.toFixed(1), water: Math.round(b.water), zone: b.zone ?? state.zoneSlug })),
      // loop6-radioquest: nhiệm vụ cứu trợ qua đài (optional — save
      // cũ không có thì không nhiệm vụ mở, không bump version).
      radioQuest: serializeQuest(quest),
      // loop9-escape: chiến dịch thoát khỏi Hà Nội (optional — save
      // cũ không có thì idle, không bump version).
      escape: serializeEscape(escape),
      // loop7-sleep: đêm sàn/xe liên tiếp + mốc uống rượu + giờ báo
      // thức (optional — save cũ không có thì fresh, không bump v5).
      sleep: sleepSave,
      // loop7-siege: trạng thái đêm công thành đang diễn ra (optional
      // — save cũ không có thì không đêm nào, không bump version).
      siege: serializeSiege(siege),
      // loop12-A3: đồ đang mặc theo slot (optional — save cũ không
      // có thì mặc trống; parse kẹp độ bền + chặn id lạ, không bump v5).
      clothing: serializeClothingSave(clothingWorn),
      // S9: dân số zombie meta toàn thế giới (optional — save cũ
      // không có thì khởi tạo mới theo độ khó ở loadZone; không bump v5).
      zombieMeta: zombiePop ? serializeZombiePop(zombiePop) : undefined,
    });
    localStorage.setItem(SAVE_KEY, payload);
    lastSaveStats = { ms: Math.round((performance.now() - t0) * 10) / 10, bytes: payload.length, at: Date.now() };
    // loop10-autosave: chỉ báo nhẹ — giờ thật của lần lưu gần nhất
    // trên HUD (cập nhật ở mọi lần ghi thành công, cả lưu tay lẫn
    // autosave; không toast vì autosave 20s/lần sẽ spam).
    hudSave.textContent = `💾 ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
    if (!silent) showToast('💾 Đã lưu tiến trình!');
  } catch { /* ignore */ }
}

function readSave(): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return p && p.v === 5 && checkMapFp(p.mapFp, p.savedAt) ? p : null;
  } catch { return null; }
}

/** A save entry exists but does not validate (corrupt JSON or an old
 *  version). Delete it so the game never bricks on it and report that
 *  there was one (the boot path shows a notice). Mirrors the 2D
 *  discardBadSave in src/save.ts. Bumped v3 -> v4 on 2026-12-07: user
 *  decided the 3D launch is a fresh start for everyone, so v3 saves
 *  from the first 3D day are discarded, not loaded. Bumped v4 -> v5
 *  on 2026-12-07 (Overpass regen): the full-relation re-fetch
 *  reshuffled building order, so v4 saves would load into corrupt
 *  world state. Since Dec 2026 the save also carries mapFp (see
 *  src/mapFingerprint.ts): a future regen changes the fingerprint
 *  and old saves are discarded here WITHOUT another version bump;
 *  saves written before fingerprints existed are grandfathered
 *  once by checkMapFp. */
function discardBadSave(): boolean {
  try {
    if (localStorage.getItem(SAVE_KEY) === null) return false;
    if (readSave() !== null) return false;
    localStorage.removeItem(SAVE_KEY);
    return true;
  } catch { return false; }
}

// --- Modal Management -------------------------------------------------------
const ALL_MODALS = [modalInv, modalLoot, modalVehicle, modalHealth, modalSkills, modalCraft, modalCook, modalRadio, modalBarter, modalTrader, modalDog, modalSleep, modalPause, modalGameOver, modalWin];
function closeAllModals(): void {
  for (const m of ALL_MODALS) m.style.display = 'none';
  activeLootTarget = null;
}
/** Hide the floating interaction prompt (#interact-prompt). The prompt
 *  is only refreshed inside animate()'s playing gate, so it freezes
 *  on its last text when the player dies or leaves the playing state
 *  — every exit from gameplay must clear it (death, quit to menu). */
function hideInteractPrompt(): void { promptEl.style.display = 'none'; }
function anyModalOpen(): boolean {
  return ALL_MODALS.some((m) => m.style.display === 'flex');
}
function toggleModal(el: HTMLElement, onOpen?: () => void): void {
  const wasOpen = el.style.display === 'flex';
  closeAllModals();
  if (!wasOpen) {
    el.style.display = 'flex';
    onOpen?.();
  }
}

// --- Real Inventory, Loot Container, Health, Skills & Craft UI --------------
/** loop12-A3: mặc/tháo 1 món quần áo (bấm nút trong túi [I]).
 *  Mặc cần món còn trong túi; mặc món mới thì món cũ ở slot đó
 *  chỉ "về túi" (vẫn trong inventory) chứ không mất. */
function toggleClothing(id: string): void {
  const def = CLOTHING3D[id];
  if (!def || countItem(id) <= 0) return;
  const slot = def.slot;
  const cur = clothingWorn[slot];
  if (cur?.id === id) {
    unwearClothing(clothingWorn, slot);
    showToast(`👕 Đã tháo ${ITEMS[id].name} (${CLOTHING_SLOT_NAME[slot]})`);
  } else {
    const prev = wearClothing(clothingWorn, id);
    showToast(prev && prev !== id
      ? `👕 Đã mặc ${ITEMS[id].name} (thay ${ITEMS[prev].name} — món cũ vẫn trong túi)`
      : `👕 Đã mặc ${ITEMS[id].name} (${CLOTHING_SLOT_NAME[slot]})`);
  }
  refreshPlayerClothing();
  renderInventoryModal(); syncHud(); saveGame(true);
}

/** loop12-A3: vá món đang mặc ở slot: +35 độ bền, tốn 1 Vải + 1 Chỉ. */
function repairClothing(slot: ClothingSlot): void {
  const item = clothingWorn[slot];
  if (!item) return;
  if (countItem('cloth') < 1 || countItem('thread') < 1) {
    showToast('🧵 Vá cần 1 Vải + 1 Chỉ trong túi!');
    renderInventoryModal(); syncHud(); return;
  }
  const after = repairClothingItem(clothingWorn, slot);
  if (after === null) {
    showToast(`👕 ${ITEMS[item.id].name} còn đầy độ bền — không cần vá.`);
    renderInventoryModal(); syncHud(); return;
  }
  removeItem('cloth', 1); removeItem('thread', 1);
  showToast(`🧵 Đã vá ${ITEMS[item.id].name}: độ bền ${after}/${CLOTHING3D[item.id].durabilityMax} (−1 Vải, −1 Chỉ)`);
  renderInventoryModal(); syncHud(); saveGame(true);
}

function useInventoryItem(id: string): void {
  const def = ITEMS[id];
  if (!def || countItem(id) <= 0) return;
  // loop12-A3: quần áo mặc được — nút Mặc/Tháo trong túi [I]
  // (phím [H] mở modal Y tế, không đụng). Vá bằng nút Vá riêng.
  if (isClothingId(id)) {
    toggleClothing(id);
    return;
  }
  // loop2-radio: dùng radio trong túi để bật/tắt nghe đài Knox.
  // Bật cần ít nhất 1 pin trong túi; tắt thì tiết kiệm pin.
  if (id === 'radio') {
    if (!radio.listening && countItem('battery') <= 0) {
      showToast('📻 Radio hết pin! Cần Pin AA trong túi để bật nghe.');
      renderInventoryModal(); syncHud(); return;
    }
    radio.listening = !radio.listening;
    if (radio.listening) {
      // Chốt slot hiện tại để không phát bù tin cũ khi bật lại.
      radio.lastSlot = Math.floor(nowAbsMin() / RADIO3D.broadcastEveryMin);
      showToast('📻 Đã bật radio — đài Knox phát tin mỗi 6 giờ (tốn 1 pin / 12 giờ).');
    } else showToast('📻 Đã tắt radio (tiết kiệm pin).');
    playLootChime(); renderInventoryModal(); syncHud(); return;
  }
  if (id === 'battery') {
    showToast('🔋 Pin AA dùng cho radio cầm tay (tự tốn 1 pin / 12 giờ nghe).');
    renderInventoryModal(); syncHud(); return;
  }
  // loop5-trader: huyết thanh (lưới an toàn — đường chính là mua từ
  // thương nhân cộng thẳng deep.serum, không qua túi; nếu bằng cách
  // nào đó lọt vào túi thì dùng để chữa Knox, không đụng deep.serum).
  if (id === 'knox_serum') {
    if (!med3d.knox) { showToast('🧪 Huyết thanh chỉ có tác dụng khi đã nhiễm Knox.'); renderInventoryModal(); syncHud(); return; }
    if (cureKnoxWithSerum(med3d)) {
      removeItem(id, 1);
      lastKnoxStage = 'none';
      showToast('💉 Đã tiêm huyết thanh — khỏi nhiễm Knox!');
    }
    playLootChime(); renderInventoryModal(); syncHud(); return;
  }
  // loop7-seasonal: áo mưa là đồ thụ động — cứ mang trong túi là
  // đi mưa ướt chậm hơn 70% (xem tickDeepSurvival), dùng chỉ để
  // nhắc lại chứ không tốn món.
  if (id === 'raincoat') {
    showToast('🌧️ Áo mưa — cứ mang trong túi, đi mưa sẽ ướt chậm hơn 70% (không cần mặc).');
    renderInventoryModal(); syncHud(); return;
  }
  // loop7-seasonal: mở bao lì xì — 70% ra 1 món nhỏ, 30% ra 2 món
  // (đồ ăn/thuốc/cà-phê/thuốc lá); túi nặng quá thì không mở được
  // và trả lại lì xì. Lì xì cũng đổi được với NPC/thương nhân theo
  // thang barter (giá 10 — xem barter3d.ts).
  if (id === 'li_xi') {
    removeItem(id, 1);
    const pool = ['canned_food', 'water_bottle', 'coffee', 'rice', 'bandage', 'painkillers', 'vitamins', 'cigarettes'];
    const n = Math.random() < 0.3 ? 2 : 1;
    const got: string[] = [];
    for (let i = 0; i < n; i++) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (addItem(pick, 1)) got.push(ITEMS[pick].name);
    }
    if (got.length === 0) {
      addItem('li_xi', 1);
      showToast('🧧 Túi quá nặng — không mở được bao lì xì!');
    } else {
      showToast(`🧧 Mở bao lì xì được: ${got.join(', ')}!`);
    }
    playLootChime(); renderInventoryModal(); syncHud(); return;
  }
  if (def.kind === 'weapon') {
    state.equippedId = state.equippedId === id ? null : id;
    showToast(state.equippedId ? `Trang bị ${def.name}` : 'Cất vũ khí (Tay không)');
  } else if (def.kind === 'food') {
    // loop2-cooking: spoil stage FIRST — removeItem deletes the
    // spoil clock when the last of a stack is eaten.
    const stage = spoilStage3D(id, cookingSpoil[id], state.day);
    // loop4-e-hijack: tainted dish? Chụp lại TRƯỚC removeItem — số
    // phần ôi chỉ trừ sau khi đã ăn (xem eatTaintedDish).
    const taintedEntry = cookingTainted[id];
    const taintedStage: SpoilStage | null = taintedEntry && taintedEntry.n > 0 ? taintedEntry.stage : null;
    removeItem(id, 1);
    // loop2-cooking: perishables spoil (fresh -> stale -> rotten).
    // Raw meat/fish risk poisoning (vanilla ~60%, not the old
    // always-poison); stale food feeds half + may poison; rotten
    // food always poisons. Cooked dishes use their COOKING_ITEMS
    // effects (soup/stew also restore water + ease fatigue).
    if (id === 'raw_meat' || id === 'fish') {
      const r = spoiledEat3D(id, stage, Math.random);
      state.food = Math.min(100, state.food + r.food);
      state.hp = Math.min(state.maxHp, state.hp + r.hp);
      if (r.poisoned) {
        deep.poison = Math.min(100, deep.poison + r.poison);
        showToast(stage === 'rotten' ? '🤢 Đồ thiu! Ngộ độc thực phẩm nặng!' : stage === 'stale' ? '🤢 Đồ ôi — ăn vào thấy buồn nôn, ngộ độc!' : '🤢 Ăn đồ sống bị ngộ độc thực phẩm!');
      } else {
        showToast(stage === 'stale' ? `🥩 Ăn ${def.name} (Ôi) — đỡ đói một nửa, may mà không ngộ độc` : `🥩 Ăn ${def.name} sống (+${r.food} Đói) — may mà không ngộ độc`);
      }
    } else if (id === 'berries' || id === 'mushroom' || id === 'herbs') {
      // loop4-forage: đồ hái ăn sống được — tươi cho đúng giá trị
      // riêng (quả 15, nấm 20, thảo mộc 10 Đói); ôi/thiu theo luật
      // spoil chung (nửa đói + có thể ngộ độc, thiu ngộ độc chắc).
      const r = spoiledEat3D(id, stage, Math.random);
      const freshVal: Record<string, [number, number]> = { berries: [15, 2], mushroom: [20, 3], herbs: [10, 2] };
      const food = stage === 'fresh' ? freshVal[id][0] : r.food;
      const hp = stage === 'fresh' ? freshVal[id][1] : r.hp;
      state.food = Math.min(100, state.food + food);
      state.hp = Math.min(state.maxHp, state.hp + hp);
      if (r.poisoned) {
        deep.poison = Math.min(100, deep.poison + r.poison);
        showToast(stage === 'rotten' ? `🤢 ${def.name} đã thiu! Ngộ độc thực phẩm!` : `🤢 ${def.name} đã ôi — ăn vào ngộ độc!`);
      } else {
        showToast(stage === 'stale' ? `🌿 Ăn ${def.name} (Ôi) (+${food} Đói)` : `🌿 Ăn ${def.name} (+${food} Đói, +${hp} Máu)`);
      }
    } else if (id === 'mushroom_toxic') {
      // loop4-forage: nấm độc ăn sống LUÔN ngộ độc (B42 — không phải
      // roll như thịt sống); nướng [K] thành nấm nướng mới an toàn.
      const r = toxicMushroomEat3D(stage);
      state.food = Math.min(100, state.food + r.food);
      state.hp = Math.max(0, Math.min(state.maxHp, state.hp + r.hp));
      deep.poison = Math.min(100, deep.poison + r.poison);
      showToast(`☠️ Ăn Nấm độc${stage === 'stale' ? ' (Ôi)' : stage === 'rotten' ? ' (Thiu)' : ''} (+${r.food} Đói) — ngộ độc +${r.poison}! Dùng Sả chanh để giảm ngộ độc.`);
    } else if (id === 'cabbage' || id === 'carrot' || id === 'potato' || id === 'tomato') {
      // loop1-farming: harvested veg is safe raw (unlike meat/fish) —
      // loop2-cooking: only while fresh; stale/rotten veg spoils too.
      const r = spoiledEat3D(id, stage, Math.random);
      state.food = Math.min(100, state.food + r.food);
      state.hp = Math.min(state.maxHp, state.hp + r.hp);
      if (r.poisoned) {
        deep.poison = Math.min(100, deep.poison + r.poison);
        showToast(stage === 'rotten' ? `🤢 ${def.name} đã thiu! Ngộ độc thực phẩm!` : `🤢 ${def.name} đã ôi — ăn vào ngộ độc!`);
      } else {
        showToast(stage === 'stale' ? `🥬 Ăn ${def.name} (Ôi) (+${r.food} Đói)` : `🥬 Ăn ${def.name} (+30 Đói, +4 Máu)`);
      }
    } else if (id === 'cooked_food') {
      state.food = Math.min(100, state.food + 55);
      state.hp = Math.min(state.maxHp, state.hp + 15);
      showToast('🍖 Ăn món nướng (+55 Đói, +15 Máu)');
      eatTaintedDish(id, taintedStage);
    } else if (id === 'rice') {
      // loop2-content: gạo — lương thực khô Hà Nội, no lâu.
      state.food = Math.min(100, state.food + 35);
      state.hp = Math.min(state.maxHp, state.hp + 3);
      showToast('🍚 Ăn gạo (+35 Đói, +3 Máu)');
    } else if (id === 'noodles') {
      // loop2-content: mì gói ăn liền.
      state.food = Math.min(100, state.food + 30);
      state.hp = Math.min(state.maxHp, state.hp + 2);
      showToast('🍜 Ăn mì gói (+30 Đói, +2 Máu)');
    } else if (id === 'banh_chung') {
      // loop7-seasonal: bánh chưng Tết — tươi +40 Đói/+4 Máu, hỏng
      // sau 4 ngày (SPOIL_DAYS_3D); ôi/thiu theo luật spoil chung
      // (nửa đói + có thể ngộ độc, thiu ngộ độc chắc).
      const r = spoiledEat3D(id, stage, Math.random);
      const food = stage === 'fresh' ? 40 : r.food;
      const hp = stage === 'fresh' ? 4 : r.hp;
      state.food = Math.min(100, state.food + food);
      state.hp = Math.min(state.maxHp, state.hp + hp);
      if (r.poisoned) {
        deep.poison = Math.min(100, deep.poison + r.poison);
        showToast(stage === 'rotten' ? '🤢 Bánh chưng đã thiu! Ngộ độc thực phẩm!' : '🤢 Bánh chưng đã ôi — ăn vào ngộ độc!');
      } else {
        showToast(stage === 'stale' ? `🍚 Ăn Bánh chưng (Ôi) (+${food} Đói)` : '🍚 Ăn Bánh chưng (+40 Đói, +4 Máu)');
      }
    } else if (id === 'mut_tet') {
      // loop7-seasonal: mứt Tết — đồ khô, không hỏng (không có
      // trong SPOIL_DAYS_3D nên stage luôn 'fresh').
      state.food = Math.min(100, state.food + 15);
      state.hp = Math.min(state.maxHp, state.hp + 2);
      showToast('🍬 Ăn Mứt Tết (+15 Đói, +2 Máu)');
    } else if (id in COOKING_ITEMS) {
      const dish = COOKING_ITEMS[id];
      state.food = Math.min(100, state.food + dish.food);
      state.hp = Math.min(state.maxHp, state.hp + dish.hp);
      state.water = Math.min(100, state.water + dish.water);
      deep.fatigue = Math.max(0, deep.fatigue + dish.fatigue);
      showToast(`${dish.name} (${dish.desc})${dish.fatigue < 0 ? ' — tâm trạng tốt!' : ''}`);
      eatTaintedDish(id, taintedStage);
    } else {
      state.food = Math.min(100, state.food + 38);
      state.hp = Math.min(state.maxHp, state.hp + 6);
      showToast('🥫 Ăn đồ hộp (+38 Đói)');
    }
    completeTut(2);
    playLootChime();
  } else if (def.kind === 'water') {
    removeItem(id, 1);
    if (id === 'coffee') {
      // loop2-content: cà-phê — tỉnh táo, bớt mệt (vanilla: coffee giảm mệt).
      state.water = Math.min(100, state.water + 30);
      state.stamina = Math.min(100, state.stamina + 40);
      deep.fatigue = Math.max(0, deep.fatigue - 15);
      showToast('☕ Uống cà-phê (+30 Khát, +40 Thể lực, bớt mệt)');
    } else if (id === 'beer') {
      // loop2-content: bia — đỡ khát nhưng mệt hơn (vanilla: alcohol).
      // loop7-sleep: ghi mốc uống rượu — ngủ trong 6 giờ game sau
      // khi uống thì giấc kém (hồi ×0.75, xem sleep3d.ts).
      sleepSave.drunkAtAbsMin = nowAbsMin();
      state.water = Math.min(100, state.water + 20);
      state.food = Math.min(100, state.food + 5);
      state.stamina = Math.max(0, state.stamina - 10);
      showToast('🍺 Uống bia (+20 Khát, +5 Đói, −10 Thể lực)');
    } else {
      state.water = Math.min(100, state.water + 45);
      state.stamina = Math.min(100, state.stamina + 25);
      showToast('💧 Uống nước suối (+45 Khát)');
    }
    completeTut(2);
    playLootChime();
  } else if (def.kind === 'med') {
    if (id === 'bandage') {
      // Chỉ băng khi có vết thương đang chảy máu, và băng vết nặng
      // nhất trước — không tốn băng vô ích khi đang khỏe.
      const w = bandageWorstBleedingWound(med3d);
      if (!w) { showToast('Không có vết thương nào đang chảy máu — giữ băng lại.'); renderInventoryModal(); syncHud(); return; }
      removeItem(id, 1);
      // loop2-content: y tá băng bó hồi 55 (bác sĩ 75, người thường 40).
      const heal = state.occupation === 'doctor' ? 75 : state.occupation === 'nurse' ? 55 : 40;
      state.hp = Math.min(state.maxHp, state.hp + heal);
      state.bleeding = isBleeding(med3d);
      addXp('medical', 25);
      showToast(`🩹 Đã băng ${WOUND_NAME3D[w.type]} (${BODY_PART_NAME3D[w.part]}) — cầm máu (+${heal} Máu)`);
    } else if (id === 'painkillers') {
      // loop2-content: thuốc giảm đau — hồi máu + thể lực, không chữa
      // nhiễm trùng/Knox/ngộ độc (như vanilla: chỉ giảm đau).
      removeItem(id, 1);
      state.hp = Math.min(state.maxHp, state.hp + 20);
      state.stamina = Math.min(100, state.stamina + 10);
      addXp('medical', 15);
      showToast('💊 Đã uống thuốc giảm đau (+20 Máu, +10 Thể lực)');
    } else if (id === 'vitamins') {
      // loop2-content: vitamin — bồi bổ, hồi máu + thể lực.
      removeItem(id, 1);
      state.hp = Math.min(state.maxHp, state.hp + 10);
      state.stamina = Math.min(100, state.stamina + 20);
      addXp('medical', 15);
      showToast('💊 Đã uống vitamin (+10 Máu, +20 Thể lực)');
    } else if (id === 'lemongrass') {
      // loop4-forage: sả chanh — thuốc chữa ngộ độc B42 (2D
      // foodpoison.ts: -12 điểm ngộ độc mỗi lần dùng), ăn thêm +5 Đói.
      removeItem(id, 1);
      deep.poison = Math.max(0, deep.poison - 12);
      state.food = Math.min(100, state.food + 5);
      addXp('medical', 10);
      showToast('🌱 Đã dùng Sả chanh (−12 ngộ độc, +5 Đói)');
    } else if (id === 'knox_serum') {
      // loop5-supplydrop: huyết thanh Knox trong thùng tiếp tế — chỉ
      // tiêm khi đang nhiễm Knox (chữa khỏi ngay + tính 1/3 liều
      // cứu Hà Nội, như hầm trú cho +1); chưa nhiễm thì giữ lại.
      if (!med3d.knox) {
        showToast('💉 Chưa nhiễm Knox — giữ huyết thanh lại, đừng tiêm phí!');
        renderInventoryModal(); syncHud(); return;
      }
      removeItem(id, 1);
      cureKnoxWithSerum(med3d);
      deep.serum = Math.min(3, deep.serum + 1);
      state.bleeding = isBleeding(med3d);
      addXp('medical', 50);
      showToast(deep.serum >= 3 ? '🏆 ĐỦ 3/3 HUYẾT THANH KNOX-26! Đã cứu Hà Nội 2026!' : `💉 Đã tiêm huyết thanh — khỏi nhiễm Knox! (+1 Huyết thanh ${deep.serum}/3)`);
    } else {
      // Kháng sinh: liệu trình 12h — nhiễm trùng vết thương giảm
      // dần, Knox tiến triển chậm một nửa. KHÔNG chữa ngộ độc
      // (B42 / 2D medical.ts) và KHÔNG chữa khỏi Knox.
      removeItem(id, 1);
      startAntibiotics(med3d, nowAbsMin());
      state.hp = Math.min(state.maxHp, state.hp + 25);
      addXp('medical', 25);
      showToast('💊 Đã uống kháng sinh (12h): nhiễm trùng giảm dần, Knox chậm lại');
    }
    playLootChime();
  } else if (def.kind === 'book') {
    removeItem(id, 1);
    const ks: SkillKey[] = ['melee', 'aiming', 'crafting', 'medical', 'survival', 'mechanics'];
    const pick = ks[Math.floor(Math.random() * ks.length)];
    // loop2-content: trait Đọc nhanh +200 XP thay vì +120.
    const amt = state.traits.includes('fast_reader') ? 200 : 120;
    addXp(pick, amt);
    showToast(`📖 Đọc sách (+${amt} XP ${deep.skills[pick].name})`);
  } else if (def.kind === 'throwable') {
    closeAllModals();
    throwMolotov();
    return;
  }
  renderInventoryModal();
  syncHud();
}

function renderInventoryModal(): void {
  const sub = document.getElementById('inv-sub')!;
  const list = document.getElementById('inv-list')!;
  sub.textContent = `Trọng lượng: ${totalWeight().toFixed(1)} / ${state.maxWeight.toFixed(1)} kg · Đang cầm: ${state.equippedId ? ITEMS[state.equippedId].name : 'Tay không'}`;
  if (inventory.length === 0) {
    list.innerHTML = '<div style="color:#8fa0b0;font-size:12.5px;padding:12px 0;">Túi đang trống — hãy vào nhà lục tủ [E]!</div>';
    return;
  }
  list.innerHTML = inventory.map((st) => {
    const d = ITEMS[st.id];
    const eq = state.equippedId === st.id;
    // loop4-radio-on: radio kind 'mat' nên chuỗi kind dưới đây cho
    // actLbl '' (không nút) — radio PHẢI có nút Bật/Tắt riêng, vì
    // useInventoryItem('radio') đã có logic bật/tắt mà UI không tới
    // được (bug kiểm mắt đợt 2: trong túi chỉ có nút "Vứt").
    // loop12-A3: quần áo có nút Mặc/Tháo (món đang mặc hiện độ bền
    // + nút Vá riêng — vá tốn 1 Vải + 1 Chỉ, +35 độ bền).
    const wornHere = isClothingId(st.id) ? clothingWorn[CLOTHING3D[st.id].slot] : null;
    const isWorn = wornHere?.id === st.id;
    const actLbl = isClothingId(st.id) ? (isWorn ? 'Tháo' : 'Mặc')
      : st.id === 'radio' ? (radio.listening ? 'Tắt' : 'Bật')
      : d.kind === 'weapon' ? (eq ? 'Cất' : 'Trang bị')
      : d.kind === 'food' ? 'Ăn'
      : d.kind === 'water' ? 'Uống'
      : d.kind === 'med' ? 'Dùng'
      : d.kind === 'book' ? 'Đọc'
      : d.kind === 'throwable' ? 'Ném' : '';
    const wornLbl = isWorn ? ` <span style="color:#7ef2a6">[Đang mặc · Độ bền ${wornHere!.durability}/${CLOTHING3D[st.id].durabilityMax}]</span>` : '';
    const repairBtn = isWorn && wornHere!.durability < CLOTHING3D[st.id].durabilityMax
      ? `<button class="sm-btn ok" data-repair="${CLOTHING3D[st.id].slot}">Vá (+35)</button>` : '';
    // loop4-radio-on: đang nghe thì hiện giờ pin còn lại trên viên
    // pin đang dùng + các pin còn trong túi (1 pin = 12 giờ nghe).
    const listenH = st.id === 'radio' && radio.listening
      ? Math.max(0, Math.ceil((RADIO3D.batteryMinutes - radio.listenedMin) / 60)
          + (countItem('battery') - 1) * (RADIO3D.batteryMinutes / 60))
      : 0;
    return `<div class="inv-row">
      <div><b>${d.name} ×${st.qty}${eq ? ' <span style="color:#7ef2a6">[Đang cầm]</span>' : ''}${wornLbl}${st.id === 'radio' && radio.listening ? ' <span style="color:#7ef2a6">[ĐANG NGHE]</span>' : ''}${spoilSuffix3D(st.id, cookingSpoil[st.id], state.day) ? ` <span style="color:#ffb86b">${spoilSuffix3D(st.id, cookingSpoil[st.id], state.day)}</span>` : ''}</b><small>${d.desc} · ${(d.weight * st.qty).toFixed(1)} kg${listenH > 0 ? ` · Nghe được thêm ~${listenH} giờ` : ''}</small></div>
      <div class="inv-acts">
        ${actLbl ? `<button class="sm-btn ok" data-use="${st.id}">${actLbl}</button>` : ''}
        ${repairBtn}
        <button class="sm-btn" data-drop="${st.id}">Vứt</button>
      </div>
    </div>`;
  }).join('');
  list.querySelectorAll('button[data-use]').forEach((b) => b.addEventListener('click', () => useInventoryItem(b.getAttribute('data-use')!)));
  list.querySelectorAll('button[data-repair]').forEach((b) => b.addEventListener('click', () => repairClothing(b.getAttribute('data-repair')! as ClothingSlot)));
  list.querySelectorAll('button[data-drop]').forEach((b) => b.addEventListener('click', () => { const did = b.getAttribute('data-drop')!; removeItem(did, 1); pruneTaintedDishes3D(cookingTainted, ownedDishQty); renderInventoryModal(); syncHud(); }));
}

// Container loot lives in ./loot3d.ts (pure, node-checkable): the
// roll + the respawn state machine (openContainerLoot). The modal
// below only renders the cache and stamps takes.

function openLootModal(key: string, title: string, lootKind: string, bIdx?: number, fIdx?: number, presetLoot?: InvStack[]): void {
  // loop5-supplydrop: thùng tiếp tế không roll bảng tủ — loot đã
  // roll lúc thả và nằm trên crate (cùng tham chiếu: lấy từng món
  // trong modal trừ thẳng khỏi crate.loot, đóng giữa chừng cũng
  // không hồi đồ). presetLoot bỏ qua luôn luật hồi 7 ngày của
  // loop5-lootrespawn.
  if (presetLoot !== undefined) {
    containerLootCache.set(key, presetLoot);
  } else {
    // loop5-lootrespawn: the roll is decided by openContainerLoot
    // (loot3d.ts), NOT by cache presence alone. A container looted
    // < 7 days ago stays empty (no re-roll — that was the dupe: the
    // old code rolled fresh loot whenever the cache missed, and the
    // cache was wiped on every load/zone change). A fresh or refilled
    // roll clears the grey searched mark (incl. an old save's mark,
    // which has no day record and counts as never looted).
    const res = openContainerLoot(containerLootCache, lootedContainers, key, lootKind, state.traits.includes('lucky'), state.day);
    if ((res.outcome === 'fresh' || res.outcome === 'refill') && bIdx !== undefined && fIdx !== undefined) {
      interiorMgr.markFurnitureUnsearched(bIdx, fIdx);
    }
    // PILLAR A4: tủ tầng trên +20% đồ hiếm/giáp MỖI tầng — key đã
    // mang hậu tố `:fN` (xem containerKeyForFloor); bonus chỉ roll
    // khi vừa roll mới / refill (mở lại tủ đã lục thì outcome là
    // 'leftovers'/'waiting', không bonus thêm — không dupe).
    const bonusFloor = floorOfContainerKey(key);
    if (bonusFloor > 0 && (res.outcome === 'fresh' || res.outcome === 'refill')) {
      const cached = containerLootCache.get(key);
      if (cached) {
        for (const st of rollUpperFloorBonus(bonusFloor)) {
          const ex = cached.find((x) => x.id === st.id);
          if (ex) ex.qty += st.qty;
          else cached.push({ ...st });
        }
      }
    }
  }
  // loop8-lootmodal (P0): closeAllModals() nulls activeLootTarget
  // (nó null target là ĐÚNG khi đóng modal thật) — nên nó PHẢI chạy
  // TRƯỚC dòng gán target dưới đây. Thứ tự cũ (gán rồi mới close)
  // xóa target vừa set, renderLootModal() early-return, modal chỉ
  // hiện HTML tĩnh rỗng và "Lấy tất cả" không lấy được gì — loot 3D
  // chưa bao giờ chạy được kể từ commit ra mắt 3D 3ac8323.
  // Check: scripts/check_lootmodal3d.mjs.
  closeAllModals();
  activeLootTarget = { key, title, lootKind, bIdx, fIdx };
  modalLoot.style.display = 'flex';
  renderLootModal();
}

function renderLootModal(): void {
  if (!activeLootTarget) return;
  const lootKey = activeLootTarget.key;
  // loop10-feedback (b): tiêu đề lấy TÊN THẬT của loại container
  // từ FURN_LABEL_VI (tủ lạnh / tủ bếp / tủ quần áo / kệ hàng /
  // quầy bếp / bàn làm việc) — không còn tiêu đề chung "Lục tủ đồ"
  // cho mọi tủ. Thùng tiếp tế không có trong bảng tên tủ nên giữ
  // title truyền vào ("Thùng tiếp tế trực thăng (khu vực)").
  const lootLabel = FURN_LABEL_VI[activeLootTarget.lootKind] ?? activeLootTarget.title;
  // PILLAR A4: tủ tầng trên ghi rõ tầng trong tiêu đề modal.
  const lootFloor = floorOfContainerKey(activeLootTarget.key);
  document.getElementById('loot-title')!.textContent = `📦 ${lootLabel}${lootFloor > 0 ? ` — Tầng ${lootFloor + 1}` : ''}`;
  const items = containerLootCache.get(activeLootTarget.key) ?? [];
  const list = document.getElementById('loot-list')!;
  if (items.length === 0) {
    // loop5-lootrespawn: the empty container may still be waiting
    // for its 7-day refill — say so, with the countdown, instead of
    // a bare "empty". An emptied roll drops out of the cache (the
    // day record in lootedContainers is what keeps it empty).
    containerLootCache.delete(activeLootTarget.key);
    const last = lootedContainers.get(activeLootTarget.key) ?? null;
    const st = containerLootStatus(last, state.day);
    // loop10-feedback (b): tủ trống phải nói rõ BẰNG TÊN TỦ THẬT
    // ("Tủ lạnh trống …") thay vì "Tủ đã trống rỗng" chung chung.
    list.innerHTML = st.state === 'waiting'
      ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">${lootLabel} trống — loot sẽ hồi sau ${st.daysLeft} ngày nữa.</div>`
      : `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">${lootLabel} trống.</div>`;
    if (activeLootTarget.bIdx !== undefined && activeLootTarget.fIdx !== undefined) {
      interiorMgr.markFurnitureSearched(activeLootTarget.bIdx, activeLootTarget.fIdx);
    }
    // loop5-supplydrop: thùng đã lấy hết đồ thì hết hẳn — đánh dấu
    // đã mở (không hồi), tắt cột khói + dấu map, lưu save.
    const dropMatch = /^supplydrop:(\d+)$/.exec(activeLootTarget.key);
    if (dropMatch) {
      const crate = supplyDrops.find((c) => c.id === Number(dropMatch[1]));
      if (crate && !crate.opened) {
        openSupplyDrop(crate);
        refreshSupplyDropVisuals();
        showToast('📦 Đã lấy hết đồ trong thùng tiếp tế!');
        syncHud(); saveGame(true);
      }
    }
    // loop12-pillar2: xác đã lục hết đồ thì dọn xác (không hồi, không
    // tồn đọng) — tắt visual + lưu save.
    const corpseMatch = /^corpse:(\d+)$/.exec(activeLootTarget.key);
    if (corpseMatch) {
      const ci = corpses.findIndex((c) => c.id === Number(corpseMatch[1]));
      if (ci >= 0) {
        corpses.splice(ci, 1);
        refreshCorpseVisuals();
        showToast('🧟 Đã lục hết xác — xác được dọn đi.');
        syncHud(); saveGame(true);
      }
    }
    return;
  }
  list.innerHTML = items.map((st, idx) => {
    const d = ITEMS[st.id];
    return `<div class="inv-row"><div><b>${d.name} ×${st.qty}</b><small>${d.desc}</small></div><button class="sm-btn ok" data-take="${idx}">Lấy</button></div>`;
  }).join('');
  list.querySelectorAll('button[data-take]').forEach((b) => {
    b.addEventListener('click', () => {
      const idx = Number(b.getAttribute('data-take'));
      const it = items[idx];
      if (it && addItem(it.id, it.qty)) {
        items.splice(idx, 1);
        // loop5-lootrespawn: "looted" = took >= 1 item (2D GĐ13) —
        // every take re-starts the 7-day refill timer from today.
        stampContainerLooted(lootedContainers, lootKey, state.day);
        // loop11-lootdupe: lưu NGAY sau khi lấy — dấu đã lục chỉ nằm
        // trong bộ nhớ cho tới kỳ autosave 20s / ẩn tab; reload hoặc
        // crash trong cửa sổ đó làm save trên đĩa vẫn là bản trước khi
        // lục nên tủ roll mới (dupe thật). Ghi đồng bộ vài ms, theo
        // mẫu lưu-sau-hành-động đã có (châm xăng, thùng tiếp tế).
        saveGame(true);
        // loop7-seasonal: mùa nồm (tháng 2–4) ẩm mốc — đồ ăn lục
        // được đã "cũ" sẵn 1 ngày nên ôi sớm hơn 1 ngày (noteAcquired
        // giữ ngày cũ nhất, xem cooking3d.ts; món không hỏng thì
        // hàm này tự bỏ qua).
        if (isHumidSeasonDay(state.day)) noteAcquired3D(cookingSpoil, it.id, state.day - 1);
        completeTut(1);
        playLootChime();
        renderLootModal();
        syncHud();
      }
    });
  });
}

// --- NPC Barter (loop5-barter) -------------------------------------------
/** Giá trị 1 đơn vị món theo bảng barter (đạn > thuốc > đồ ăn > phế liệu). */
function barterValueOf(id: string): number {
  const d = ITEMS[id];
  return barterUnitValue(id, d?.kind ?? 'mat', d?.weight ?? 0.2);
}

function openBarterModal(ni: number): void {
  const n = worldMgr.npcs[ni];
  const bs = npcBarter[ni];
  if (!n || !bs) return;
  activeBarterNpc = ni;
  barterSelPlayer = new Map();
  barterSelNpc = new Map();
  // Trust >= 60 mở khóa đồ hiếm 1 lần (thông báo để người chơi biết).
  if (maybeUnlockRare3D(bs, npcBarterRoleForIndex(ni), Math.random)) {
    playLootChime();
    showToast(`⭐ ${n.name} tin bạn lắm rồi — trong túi có thêm đồ hiếm để đổi!`);
  }
  closeAllModals();
  modalBarter.style.display = 'flex';
  renderBarterModal();
}

function barterSelStacks(sel: Map<string, number>): BarterStack[] {
  return [...sel.entries()].filter(([, q]) => q > 0).map(([id, qty]) => ({ id, qty }));
}

function renderBarterModal(): void {
  const ni = activeBarterNpc;
  const n = worldMgr.npcs[ni];
  const bs = npcBarter[ni];
  if (!n || !bs) return;
  document.getElementById('barter-title')!.textContent = `🤝 Trao đổi với ${n.name}`;
  const trustNote = bs.trust >= BARTER3D.rareUnlockTrust
    ? 'Tin cậy cao — đã mở khóa đồ hiếm!'
    : `Tin cậy ${bs.trust}/100 (đạt ${BARTER3D.rareUnlockTrust} mở khóa đồ hiếm) · Đổi thành công +${BARTER3D.trustGainPerTrade} tin cậy`;
  document.getElementById('barter-sub')!.textContent =
    `${trustNote} · Ép giá quá 20% đủ ${BARTER3D.unfairAttemptsToRefuse} lần: NPC từ chối đổi tới hết ngày mai (đã ép ${bs.unfairAttempts}/${BARTER3D.unfairAttemptsToRefuse}).`;
  const rowHtml = (st: { id: string; qty: number }, sel: Map<string, number>, side: 'player' | 'npc'): string => {
    const d = ITEMS[st.id];
    if (!d) return '';
    const picked = sel.get(st.id) ?? 0;
    return `<div class="inv-row"><div><b>${d.name} ×${st.qty}</b><small>${d.desc} · Giá ${barterValueOf(st.id)}/cái · ${(d.weight * st.qty).toFixed(1)} kg</small></div>` +
      `<div class="inv-acts"><button class="sm-btn" data-barter-minus="${side}:${st.id}" ${picked <= 0 ? 'disabled' : ''}>−</button>` +
      `<span style="min-width:22px;text-align:center;color:#f7d37a;"><b>${picked}</b></span>` +
      `<button class="sm-btn ok" data-barter-plus="${side}:${st.id}" ${picked >= st.qty ? 'disabled' : ''}>+</button></div></div>`;
  };
  document.getElementById('barter-player-list')!.innerHTML =
    inventory.length === 0
      ? '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Túi của bạn đang trống.</div>'
      : inventory.map((st) => rowHtml(st, barterSelPlayer, 'player')).join('');
  document.getElementById('barter-npc-list')!.innerHTML =
    bs.stock.length === 0
      ? '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">NPC đã hết đồ để đổi.</div>'
      : bs.stock.map((st) => rowHtml(st, barterSelNpc, 'npc')).join('');
  const playerOffer = barterSelStacks(barterSelPlayer);
  const npcOffer = barterSelStacks(barterSelNpc);
  const v = barterVerdict(playerOffer, npcOffer, barterValueOf);
  const verdictEl = document.getElementById('barter-verdict')!;
  if (playerOffer.length === 0 || npcOffer.length === 0) {
    verdictEl.textContent = 'Chọn đồ ở cả 2 bên để trao đổi.';
    verdictEl.style.color = '#9eb0c0';
  } else if (v.ok) {
    verdictEl.textContent = `✅ Ngang giá! Bạn đưa ${v.playerValue} ⇄ NPC đưa ${v.npcValue} (chênh ${Math.round(v.diffRatio * 100)}% ≤ 20%) — bấm Trao đổi.`;
    verdictEl.style.color = '#7ef2a6';
  } else {
    verdictEl.textContent = `⚠️ Chênh giá ${Math.round(v.diffRatio * 100)}% (bạn ${v.playerValue} ⇄ NPC ${v.npcValue}) — NPC chỉ đổi khi chênh ≤ 20%. Ép giá đủ ${BARTER3D.unfairAttemptsToRefuse} lần sẽ bị từ chối 1 ngày!`;
    verdictEl.style.color = '#ffb86b';
  }
  const tradeBtn = document.getElementById('btn-barter-trade') as HTMLButtonElement;
  tradeBtn.disabled = playerOffer.length === 0 || npcOffer.length === 0;
  tradeBtn.textContent = v.ok ? '🤝 Trao đổi' : '🤝 Trao đổi (chênh giá!)';
  const list = document.getElementById('barter-body')!;
  list.querySelectorAll('button[data-barter-plus]').forEach((b) => b.addEventListener('click', () => {
    const [side, id] = (b.getAttribute('data-barter-plus')!).split(':');
    const sel = side === 'player' ? barterSelPlayer : barterSelNpc;
    const avail = side === 'player' ? countItem(id) : (bs.stock.find((s) => s.id === id)?.qty ?? 0);
    sel.set(id, Math.min(avail, (sel.get(id) ?? 0) + 1));
    renderBarterModal();
  }));
  list.querySelectorAll('button[data-barter-minus]').forEach((b) => b.addEventListener('click', () => {
    const [side, id] = (b.getAttribute('data-barter-minus')!).split(':');
    const sel = side === 'player' ? barterSelPlayer : barterSelNpc;
    const cur = (sel.get(id) ?? 0) - 1;
    if (cur <= 0) sel.delete(id);
    else sel.set(id, cur);
    renderBarterModal();
  }));
}

function doBarterTrade(): void {
  const ni = activeBarterNpc;
  const n = worldMgr.npcs[ni];
  const bs = npcBarter[ni];
  if (!n || !bs) return;
  const playerOffer = barterSelStacks(barterSelPlayer);
  const npcOffer = barterSelStacks(barterSelNpc);
  if (playerOffer.length === 0 || npcOffer.length === 0) return;
  // Cân nặng: túi không được vượt maxWeight sau khi đổi.
  const netKg = npcOffer.reduce((s, o) => s + (ITEMS[o.id]?.weight ?? 0.2) * o.qty, 0)
    - playerOffer.reduce((s, o) => s + (ITEMS[o.id]?.weight ?? 0.2) * o.qty, 0);
  if (totalWeight() + netKg > state.maxWeight + 0.01) {
    showToast(`⚠️ Đổi xong túi sẽ quá nặng (${(totalWeight() + netKg).toFixed(1)}/${state.maxWeight.toFixed(1)} kg)! Bớt đồ NPC lại.`);
    return;
  }
  const r = executeBarter3D(inventory, bs, playerOffer, npcOffer, state.day, barterValueOf);
  if (!r.ok) {
    if (r.reason === 'refused') {
      showToast(`😤 ${n.name} vẫn đang từ chối đổi đồ — quay lại ngày ${bs.refusedUntilDay + 1}.`);
    } else if (r.reason === 'unfair') {
      // executeBarter3D đã ghi 1 lần ép giá.
      if (isNpcRefusing(bs, state.day)) {
        showToast(`😤 Ép giá quá nhiều lần! ${n.name} từ chối đổi đồ tới hết ngày ${bs.refusedUntilDay} (tin cậy -${BARTER3D.trustLossOnRefuse}).`);
      } else {
        showToast(`⚠️ Chênh giá quá 20% — ${n.name} không chịu đổi. Ép giá ${bs.unfairAttempts}/${BARTER3D.unfairAttemptsToRefuse} lần sẽ bị từ chối 1 ngày!`);
      }
    } else {
      showToast('⚠️ Không đủ đồ để đổi (đồ đã hết hoặc đã đổi mất).');
    }
    renderBarterModal();
    syncHud();
    return;
  }
  // Dọn dẹp phụ sau khi đổi (executeBarter3D chỉ đổi stack thô):
  // spoil clock của món đã đưa hết + vũ khí đang cầm đã đưa đi.
  for (const o of playerOffer) {
    if (countItem(o.id) <= 0) {
      delete cookingSpoil[o.id];
      if (state.equippedId === o.id) state.equippedId = null;
    }
  }
  // Đồ mới nhận bắt đầu tính hạn hỏng từ hôm nay.
  for (const o of npcOffer) noteAcquired3D(cookingSpoil, o.id, state.day);
  playLootChime();
  showToast(`🤝 Đổi xong với ${n.name}! Tin cậy +${BARTER3D.trustGainPerTrade} (giờ ${bs.trust}/100).`);
  barterSelPlayer = new Map();
  barterSelNpc = new Map();
  renderBarterModal();
  syncHud();
  saveGame(true);
}

function renderHealthModal(): void {
  document.getElementById('health-sub')!.textContent = `Máu: ${Math.ceil(state.hp)}/${state.maxHp} · Thân nhiệt: ${deep.tempC.toFixed(1)}°C · Độ ẩm: ${Math.round(deep.wetness)}%`;
  const body = document.getElementById('health-body')!;
  const rows: string[] = [];
  // Từng vết thương: loại + bộ phận + băng (sạch/bẩn) + nhiễm trùng + % lành.
  if (med3d.wounds.length === 0) {
    rows.push(`<div class="inv-row"><div><b>Vết thương</b><small>Không có vết thương nào — da lành lặn.</small></div></div>`);
  } else {
    for (const w of med3d.wounds) {
      const btn = !w.bandaged
        ? (countItem('bandage') > 0 ? `<button class="sm-btn ok" data-bandage-wound="${w.id}">Băng bó</button>` : '<button class="sm-btn" disabled>Hết băng</button>')
        : isBandageDirty(w)
          ? (countItem('bandage') > 0 ? `<button class="sm-btn ok" data-rebandage-wound="${w.id}">Thay băng bẩn</button>` : '<button class="sm-btn" disabled>Hết băng</button>')
          : '';
      rows.push(`<div class="inv-row"><div><b>${WOUND_NAME3D[w.type]} — ${BODY_PART_NAME3D[w.part]}</b><small>${woundSummary(w)}</small></div>${btn}</div>`);
    }
  }
  // Nhiễm Knox: chỉ hiện khi đã nhiễm; ủ bệnh chưa có triệu chứng
  // nhưng panel sức khỏe vẫn chẩn đoán ra (để người chơi test được).
  const ks = knoxStage(med3d);
  if (med3d.knox) {
    const serumBtn = deep.serum > 0
      ? `<button class="sm-btn ok" id="hl-serum">💉 Tiêm huyết thanh (tốn 1/${deep.serum})</button>`
      : '<button class="sm-btn" disabled>Cần huyết thanh</button>';
    rows.push(`<div class="inv-row"><div><b>☣️ Nhiễm Knox — ${KNOX_STAGE_NAME[ks]}</b><small>Còn ~${Math.round(knoxHoursLeft(med3d))} giờ trước khi chết. Kháng sinh chỉ làm chậm. Huyết thanh chữa khỏi nhưng tốn 1 liều đếm (thắng chậm lại).</small></div>${serumBtn}</div>`);
  }
  if (antibioticsActive(med3d, nowAbsMin())) {
    rows.push(`<div class="inv-row"><div><b>💊 Đang uống kháng sinh</b><small>Liệu trình còn tới ${String(Math.floor((med3d.antibioticsUntilMin - nowAbsMin()) / 60)).padStart(1, '0')}h — nhiễm trùng vết thương giảm dần, Knox chậm một nửa.</small></div></div>`);
  }
  rows.push(`<div class="inv-row"><div><b>Ngộ độc thực phẩm</b><small>${deep.poison > 5 ? `🤢 Ngộ độc (${Math.round(deep.poison)}%) — tự hết dần, kháng sinh không chữa` : 'Không bị ngộ độc'}</small></div>${(deep.poison > 5 || med3d.wounds.some(isWoundInfected) || med3d.knox) && countItem('antibiotic') > 0 ? '<button class="sm-btn ok" id="hl-med">Uống kháng sinh</button>' : ''}</div>`);
  rows.push(`<div class="inv-row"><div><b>Mệt mỏi / Giấc ngủ</b><small>Mệt: ${Math.round(deep.fatigue)}% (Vào nhà hoặc cạnh xe đỗ, bấm [Z] để ngủ)</small></div></div>`);
  body.innerHTML = rows.join('');
  body.querySelectorAll('button[data-bandage-wound]').forEach((b) => b.addEventListener('click', () => {
    if (countItem('bandage') <= 0) return showToast('Hết băng gạc!');
    removeItem('bandage', 1);
    const w = bandageWound(med3d, Number(b.getAttribute('data-bandage-wound')));
    if (w) { state.bleeding = isBleeding(med3d); addXp('medical', 25); showToast(`🩹 Đã băng ${WOUND_NAME3D[w.type]} — cầm máu`); }
    renderHealthModal(); syncHud();
  }));
  body.querySelectorAll('button[data-rebandage-wound]').forEach((b) => b.addEventListener('click', () => {
    if (countItem('bandage') <= 0) return showToast('Hết băng gạc!');
    removeItem('bandage', 1);
    const id = Number(b.getAttribute('data-rebandage-wound'));
    removeBandage(med3d, id);
    const w = bandageWound(med3d, id);
    if (w) { addXp('medical', 25); showToast('🩹 Đã thay băng bẩn bằng băng sạch'); }
    renderHealthModal(); syncHud();
  }));
  document.getElementById('hl-med')?.addEventListener('click', () => { useInventoryItem('antibiotic'); renderHealthModal(); });
  document.getElementById('hl-serum')?.addEventListener('click', () => {
    // TRADEOFF RÕ RÀNG: chữa Knox bằng huyết thanh tốn 1 liều đếm
    // (deep.serum −1) — đủ 3/3 để thắng sẽ chậm lại 1 liều.
    if (!med3d.knox || deep.serum <= 0) return;
    if (cureKnoxWithSerum(med3d)) {
      deep.serum -= 1;
      lastKnoxStage = 'none';
      showToast(`💉 Đã tiêm huyết thanh — khỏi nhiễm Knox! Còn ${deep.serum}/3 (thắng chậm lại 1 liều)`);
    }
    renderHealthModal(); syncHud();
  });
}

function renderSkillsModal(): void {
  document.getElementById('skills-sub')!.textContent = `${state.charName} · Mệt mỏi: ${Math.round(deep.fatigue)}% · Huyết thanh Knox-26: ${deep.serum}/3`;
  document.getElementById('skills-list')!.innerHTML = (Object.keys(deep.skills) as SkillKey[]).map((k) => {
    const s = deep.skills[k];
    const pct = Math.min(100, Math.round((s.xp / xpForNextLevel(s.level)) * 100));
    return `<div class="skill-row"><span class="skill-name">${s.name}</span><span class="skill-lv">Lv.${s.level}</span><div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:#f7d37a"></div></div></div>`;
  }).join('');
}

/** loop2-radio: nhật ký phát sóng đài Knox — bản tin mới nhất lên
 *  đầu, kèm trạng thái radio / pin hiện tại. */
function renderRadioModal(): void {
  const sub = document.getElementById('radio-sub')!;
  const list = document.getElementById('radio-log')!;
  const hasRadio = countItem('radio') > 0;
  const bat = countItem('battery');
  if (!hasRadio) {
    sub.textContent = 'Chưa có radio. Tìm 1 cái trên bàn đồn công an gần nhất, hoặc trong hầm trú dân sự.';
  } else if (!radio.listening) {
    sub.textContent = bat > 0
      ? `Radio đang TẮT (còn ${bat} pin). Mở túi [I], dùng radio để bật nghe — đài phát tin mỗi 6 giờ.`
      : 'Radio đang TẮT và đã hết pin. Tìm Pin AA để nghe tiếp.';
  } else {
    sub.textContent = `Đang nghe đài Knox — phát tin mỗi 6 giờ, tốn 1 pin / 12 giờ (còn ${bat} pin).`;
  }
  // loop4-radio-on: nút Bật/Tắt ngay trong modal đài — cùng 1 đường
  // bật/tắt với nút trong túi [I] (useInventoryItem('radio')), để
  // người chơi mở HUD 📻 là bật được ngay, không phải mò lại túi.
  document.getElementById('radio-toggle')?.remove();
  if (hasRadio) {
    const btn = document.createElement('button');
    btn.id = 'radio-toggle';
    btn.className = 'sm-btn ok';
    btn.style.marginLeft = '8px';
    btn.textContent = radio.listening ? 'Tắt radio' : 'Bật radio';
    btn.addEventListener('click', () => { useInventoryItem('radio'); renderRadioModal(); });
    sub.appendChild(btn);
  }
  const entries = [...radio.log].reverse();
  list.innerHTML = entries.length === 0
    ? '<div style="color:#9eb0c0;font-size:12.5px;">Chưa nghe được bản tin nào. Bật radio và chờ tới mốc 6 giờ tiếp theo.</div>'
    : entries.map((e) => `<div style="margin-bottom:10px;font-size:12.5px;line-height:1.5;"><div style="color:#f7d37a;font-size:11px;">Ngày ${e.day} · ${String(e.hour).padStart(2, '0')}:00</div><div>${e.text}</div></div>`).join('');
}

// --- loop5-trader: modal giao dịch 2 cột ----------------------------------
// Cột trái: hàng của thương nhân (stock hôm nay, giá điểm). Cột phải:
// đồ barter trong túi bạn (chỉ nhận đồ hộp, thuốc lá, bia, phế liệu,
// mì, gạo). Chọn số lượng 2 bên rồi bấm Đổi — chỉ đổi khi ngang giá
// ±20% (checkTrade trong trader3d.ts, dùng chung với check script).
function openTraderModal(): void {
  for (const k of Object.keys(tradeBuy)) delete tradeBuy[k];
  for (const k of Object.keys(tradePay)) delete tradePay[k];
  closeAllModals();
  modalTrader.style.display = 'flex';
  renderTraderModal();
}

function tradeLines(sel: Record<string, number>): TradeLine[] {
  return Object.entries(sel).filter(([, q]) => q > 0).map(([id, qty]) => ({ id, qty }));
}

function renderTraderModal(): void {
  if (!traderAnchor) return;
  document.getElementById('trader-sub')!.textContent = `${traderAnchor.traderName} — ${traderAnchor.label} · Ngày ${state.day} · Huyết thanh Knox-26: ${deep.serum}/3 · Đổi ngang giá ±20%`;
  const stockEl = document.getElementById('trader-stock')!;
  stockEl.innerHTML = trader.stock.map((s) => {
    const d = ITEMS[s.id];
    if (!d) return '';
    const buyQty = tradeBuy[s.id] ?? 0;
    // Huyết thanh mua xong cộng vào deep.serum (tối đa 3) nên không
    // cho mua vượt phần còn thiếu.
    const serumCap = s.id === 'knox_serum' ? Math.max(0, 3 - deep.serum) : Infinity;
    const maxBuy = Math.min(s.qty, serumCap);
    const soldOut = s.qty <= 0 || maxBuy <= 0;
    const note = s.id === 'knox_serum'
      ? (deep.serum >= 3 ? ' · Đã đủ 3/3' : ' · Đếm vào 3/3 cứu Hà Nội')
      : '';
    return `<div class="inv-row"><div><b>${d.name} ×${s.qty}${soldOut ? ' <span style="color:#ff8a8a">— Hết hàng</span>' : ''}</b><small>${d.desc} · ${traderValue(s.id)} điểm/cái${note}</small></div>
      <span style="display:flex;gap:4px;align-items:center;">
      <button class="sm-btn" data-trade-buy-dec="${s.id}" ${buyQty <= 0 ? 'disabled' : ''}>−</button>
      <b style="min-width:18px;text-align:center;">${buyQty}</b>
      <button class="sm-btn" data-trade-buy-inc="${s.id}" ${soldOut || buyQty >= maxBuy ? 'disabled' : ''}>+</button></span></div>`;
  }).join('');
  const payEl = document.getElementById('trader-pay')!;
  const payRows = TRADER_ACCEPTED_PAYMENT.map((id) => {
    const d = ITEMS[id];
    const owned = countItem(id);
    if (!d || owned <= 0) return '';
    const payQty = tradePay[id] ?? 0;
    return `<div class="inv-row"><div><b>${d.name} ×${owned}</b><small>${d.desc} · ${traderValue(id)} điểm/cái</small></div>
      <span style="display:flex;gap:4px;align-items:center;">
      <button class="sm-btn" data-trade-pay-dec="${id}" ${payQty <= 0 ? 'disabled' : ''}>−</button>
      <b style="min-width:18px;text-align:center;">${payQty}</b>
      <button class="sm-btn" data-trade-pay-inc="${id}" ${payQty >= owned ? 'disabled' : ''}>+</button></span></div>`;
  }).join('');
  payEl.innerHTML = payRows || '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Túi không có đồ barter nào — thương nhân chỉ nhận đồ hộp, thuốc lá, bia, phế liệu, mì, gạo.</div>';
  stockEl.querySelectorAll('button[data-trade-buy-inc]').forEach((b) => b.addEventListener('click', () => {
    const id = b.getAttribute('data-trade-buy-inc')!;
    tradeBuy[id] = (tradeBuy[id] ?? 0) + 1;
    renderTraderModal();
  }));
  stockEl.querySelectorAll('button[data-trade-buy-dec]').forEach((b) => b.addEventListener('click', () => {
    const id = b.getAttribute('data-trade-buy-dec')!;
    tradeBuy[id] = Math.max(0, (tradeBuy[id] ?? 0) - 1);
    renderTraderModal();
  }));
  payEl.querySelectorAll('button[data-trade-pay-inc]').forEach((b) => b.addEventListener('click', () => {
    const id = b.getAttribute('data-trade-pay-inc')!;
    tradePay[id] = (tradePay[id] ?? 0) + 1;
    renderTraderModal();
  }));
  payEl.querySelectorAll('button[data-trade-pay-dec]').forEach((b) => b.addEventListener('click', () => {
    const id = b.getAttribute('data-trade-pay-dec')!;
    tradePay[id] = Math.max(0, (tradePay[id] ?? 0) - 1);
    renderTraderModal();
  }));
  // Thước công bằng + nút Đổi (chỉ bật khi checkTrade pass).
  const buy = tradeLines(tradeBuy);
  const pay = tradeLines(tradePay);
  const chk = checkTrade(buy, pay, trader.stock, countItem);
  const fairEl = document.getElementById('trader-fair')!;
  if (buy.length === 0 && pay.length === 0) {
    fairEl.innerHTML = 'Chọn món muốn mua (trái) và đồ trả (phải) — giá trị 2 bên phải ngang nhau trong ±20%.';
  } else {
    const pct = chk.wantValue > 0 ? Math.round((Math.abs(chk.giveValue - chk.wantValue) / Math.max(chk.giveValue, chk.wantValue)) * 100) : 0;
    fairEl.innerHTML = chk.ok
      ? `<span style="color:#7ef2a6">✅ Ngang giá — mua ${chk.wantValue} điểm, trả ${chk.giveValue} điểm (chênh ${pct}%).</span>`
      : `<span style="color:#ffb86b">⚠️ Mua ${chk.wantValue} điểm, trả ${chk.giveValue} điểm${chk.wantValue > 0 ? ` (chênh ${pct}%)` : ''} — ${chk.reason}</span>`;
  }
  const doBtn = document.getElementById('trader-do') as HTMLButtonElement;
  // Túi nặng: trừ đồ trả rồi cộng đồ mua vẫn phải vừa sức chứa.
  const addW = buy.reduce((s, l) => s + (ITEMS[l.id]?.weight ?? 0.2) * l.qty, 0);
  const payW = pay.reduce((s, l) => s + (ITEMS[l.id]?.weight ?? 0.2) * l.qty, 0);
  const overWeight = totalWeight() - payW + addW > state.maxWeight + 0.01;
  if (overWeight) fairEl.innerHTML += '<br><span style="color:#ff8a8a">⚠️ Túi quá nặng với số đồ mua này — bớt món mua lại!</span>';
  doBtn.disabled = !chk.ok || overWeight;
}

/** Chốt giao dịch: trừ đồ trả, cộng đồ mua (huyết thanh cộng thẳng
 *  vào deep.serum 0–3 như hầm trú), trừ stock, lưu save. */
function executeTraderTrade(): void {
  const buy = tradeLines(tradeBuy);
  const pay = tradeLines(tradePay);
  const chk = checkTrade(buy, pay, trader.stock, countItem);
  if (!chk.ok) { showToast(`💰 ${chk.reason}`); return; }
  const addW = buy.reduce((s, l) => s + (ITEMS[l.id]?.weight ?? 0.2) * l.qty, 0);
  const payW = pay.reduce((s, l) => s + (ITEMS[l.id]?.weight ?? 0.2) * l.qty, 0);
  if (totalWeight() - payW + addW > state.maxWeight + 0.01) { showToast('⚠️ Túi quá nặng — bớt món mua lại!'); return; }
  for (const p of pay) removeItem(p.id, p.qty);
  let serumBought = 0;
  for (const b of buy) {
    if (b.id === 'knox_serum') serumBought += b.qty;
    else addItem(b.id, b.qty);
  }
  if (serumBought > 0) deep.serum = Math.min(3, deep.serum + serumBought);
  trader.stock = applyTradeToStock(trader.stock, buy);
  for (const k of Object.keys(tradeBuy)) delete tradeBuy[k];
  for (const k of Object.keys(tradePay)) delete tradePay[k];
  playLootChime();
  showToast(serumBought > 0
    ? `💉 Đã đổi được ${serumBought} liều huyết thanh Knox! (Huyết thanh Knox-26: ${deep.serum}/3)`
    : `💰 Giao dịch xong — đổi ngang giá ${chk.giveValue} điểm!`);
  renderTraderModal(); syncHud(); saveGame(true);
}

function renderCraftModal(): void {
  // loop10-feedback (a): mỗi công thức mang theo `blocker` — lý do
  // ĐÚNG khiến nút không sáng: thiếu món nào (kèm số còn thiếu +
  // số đang có) hay thiếu cấp kỹ năng nào (kèm cấp hiện tại → cấp
  // cần). Nút hiện blocker rút gọn, bấm vào thì toast hiện đủ bản
  // dài. `ok` giữ nguyên điều kiện cũ (không đổi logic chế tạo).
  const itemName = (id: string): string => ITEMS[id]?.name ?? id;
  const miss = (needs: { id: string; qty: number }[]): string | null =>
    missingItemsBlocker(needs, countItem, itemName);
  // Lửa trại: mồi là Can xăng HOẶC Vải — thiếu cả hai mới kẹt ở mồi.
  const campfireBlocker = (): string | null => {
    const planks = miss([{ id: 'plank', qty: 4 }]);
    if (planks) return planks;
    return countItem('fuel') >= 1 || countItem('cloth') >= 1 ? null : 'Thiếu 1 Can xăng hoặc 1 Vải làm mồi';
  };
  const recipes = [
    { id: 'bandage', name: '🩹 Băng gạc sạch (×2)', req: '1 Vải + 1 Nước suối', ok: countItem('cloth') >= 1 && countItem('water_bottle') >= 1, blocker: miss([{ id: 'cloth', qty: 1 }, { id: 'water_bottle', qty: 1 }]) },
    { id: 'molotov', name: '🔥 Chai xăng Molotov (×2)', req: '1 Can xăng + 1 Vải', ok: countItem('fuel') >= 1 && countItem('cloth') >= 1, blocker: miss([{ id: 'fuel', qty: 1 }, { id: 'cloth', qty: 1 }]) },
    { id: 'wall', name: '🧱 Dựng Tường gỗ 3D trước mặt', req: '2 Ván gỗ', ok: countItem('plank') >= 2, blocker: miss([{ id: 'plank', qty: 2 }]) },
    { id: 'generator', name: '⚡ Đặt Máy phát điện 3D', req: '3 Phế liệu + 1 Can xăng', ok: countItem('scrap') >= 3 && countItem('fuel') >= 1, blocker: miss([{ id: 'scrap', qty: 3 }, { id: 'fuel', qty: 1 }]) },
    // loop2-cooking: lửa trại — 4 ván + 1 can xăng (cháy ~2 giờ) hoặc
    // 1 vải làm mồi (cháy ~1 giờ). Đốt ngoài trời, sưởi ấm + nấu ăn.
    { id: 'campfire', name: '🔥 Đốt Lửa trại', req: '4 Ván gỗ + 1 Can xăng (hoặc 1 Vải làm mồi)', ok: countItem('plank') >= 4 && (countItem('fuel') >= 1 || countItem('cloth') >= 1), blocker: campfireBlocker() },
    { id: 'upgrade', name: '🪓 Mài sắc cận chiến (+20% DMG)', req: '2 Phế liệu + 2 Ván gỗ', ok: countItem('scrap') >= 2 && countItem('plank') >= 2, blocker: miss([{ id: 'scrap', qty: 2 }, { id: 'plank', qty: 2 }]) },
    // loop2-content: +10 công thức (5 -> 15), KHÔNG món ăn (của agent
    // cooking). Giáo/đuốc chế từ vật liệu thật; dụng cụ chế từ phế liệu;
    // bảng đinh là ván chắn cửa đặt xuống đất; băng keo/chỉ khâu ra băng gạc.
    // Nẹp bột KHÔNG thêm: medical3d đợt 1 không có gãy xương nên nẹp sẽ
    // chỉ là đồ trang trí (yêu cầu: mỗi thứ thêm vào phải có hiệu ứng thật).
    { id: 'spear', name: '🔱 Giáo tự chế', req: '1 Ván gỗ + 1 Phế liệu + 1 Dây thừng', ok: countItem('plank') >= 1 && countItem('scrap') >= 1 && countItem('rope') >= 1, blocker: miss([{ id: 'plank', qty: 1 }, { id: 'scrap', qty: 1 }, { id: 'rope', qty: 1 }]) },
    { id: 'torch', name: '🔥 Đuốc', req: '1 Ván gỗ + 1 Vải + 1 Can xăng', ok: countItem('plank') >= 1 && countItem('cloth') >= 1 && countItem('fuel') >= 1, blocker: miss([{ id: 'plank', qty: 1 }, { id: 'cloth', qty: 1 }, { id: 'fuel', qty: 1 }]) },
    { id: 'hammer', name: '🔨 Búa tự chế', req: '1 Ván gỗ + 1 Phế liệu', ok: countItem('plank') >= 1 && countItem('scrap') >= 1, blocker: miss([{ id: 'plank', qty: 1 }, { id: 'scrap', qty: 1 }]) },
    { id: 'crowbar', name: '⛏️ Xà-beng tự chế', req: '2 Phế liệu + 1 Ván gỗ', ok: countItem('scrap') >= 2 && countItem('plank') >= 1, blocker: miss([{ id: 'scrap', qty: 2 }, { id: 'plank', qty: 1 }]) },
    { id: 'screwdriver', name: '🪛 Tua-vít tự chế', req: '1 Phế liệu + 2 Đinh', ok: countItem('scrap') >= 1 && countItem('nails') >= 2, blocker: miss([{ id: 'scrap', qty: 1 }, { id: 'nails', qty: 2 }]) },
    { id: 'saw', name: '🪚 Cưa tay tự chế', req: '1 Ván gỗ + 2 Phế liệu', ok: countItem('plank') >= 1 && countItem('scrap') >= 2, blocker: miss([{ id: 'plank', qty: 1 }, { id: 'scrap', qty: 2 }]) },
    { id: 'wrench', name: '🔧 Cờ-lê tự chế', req: '2 Phế liệu + 2 Đinh', ok: countItem('scrap') >= 2 && countItem('nails') >= 2, blocker: miss([{ id: 'scrap', qty: 2 }, { id: 'nails', qty: 2 }]) },
    { id: 'nailboard', name: '📌 Bảng đinh chắn cửa', req: '2 Ván gỗ + 4 Đinh', ok: countItem('plank') >= 2 && countItem('nails') >= 4, blocker: miss([{ id: 'plank', qty: 2 }, { id: 'nails', qty: 4 }]) },
    { id: 'tape_bandage', name: '🩹 Băng keo y tế', req: '1 Băng keo + 1 Vải', ok: countItem('tape') >= 1 && countItem('cloth') >= 1, blocker: miss([{ id: 'tape', qty: 1 }, { id: 'cloth', qty: 1 }]) },
    { id: 'thread_bandage', name: '🩹 Băng vải khâu (×2)', req: '1 Vải + 1 Chỉ', ok: countItem('cloth') >= 1 && countItem('thread') >= 1, blocker: miss([{ id: 'cloth', qty: 1 }, { id: 'thread', qty: 1 }]) },
    // loop4-forage: bẫy thú — chế xong cầm ra công viên [E] đặt
    // (cần Sinh tồn 1 — ai cũng đủ từ đầu, như 2D bẫy dây/chim).
    // Không có cổng cấp thật trong `ok` nên blocker chỉ tính đồ
    // thiếu — KHÔNG tự bịa thêm cổng cấp (đó là đổi logic gameplay).
    { id: 'trap_snare', name: '🪤 Bẫy thỏ', req: '2 Cành cây + 1 Dây thừng · Cần Sinh tồn 1', ok: countItem('branch') >= 2 && countItem('rope') >= 1, blocker: miss([{ id: 'branch', qty: 2 }, { id: 'rope', qty: 1 }]) },
    { id: 'trap_bird', name: '🪤 Bẫy chim', req: '1 Cành cây + 1 Chỉ · Cần Sinh tồn 1', ok: countItem('branch') >= 1 && countItem('thread') >= 1, blocker: miss([{ id: 'branch', qty: 1 }, { id: 'thread', qty: 1 }]) },
    // loop6-rainbarrel: thùng hứng nước mưa — vanilla B42 barrel
    // (Mộc 5, 6 ván + 5 đinh + bạt) thu gọn cho 3D: 4 ván + 4 đinh
    // + 1 vải làm lớp lót, cần Chế tạo 3, +50 XP. Chế xong cầm ra
    // ngoài trời [E] đặt (chỉ ngoài trời mới hứng được mưa).
    // loop10-feedback: đây chính là bug gốc — đủ đồ mà thiếu cấp
    // Chế tạo 3 thì nút phải nói "Cần Chế tạo 3 (đang …)", không
    // được nói "Thiếu đồ".
    { id: 'rain_barrel', name: '🛢️ Thùng chứa nước mưa', req: '4 Ván gỗ + 4 Đinh + 1 Vải · Cần Chế tạo 3', ok: canCraftRainBarrel(countItem('plank'), countItem('nails'), countItem('cloth'), deep.skills.crafting.level).ok, blocker: rainBarrelBlocker(countItem('plank'), countItem('nails'), countItem('cloth'), deep.skills.crafting.level) },
    // loop9-hidecraft: 7 công thức da/gân/xương (hidecraft3d.ts) —
    // nút sáng khi đủ đồ + đủ cấp Chế tạo, không thì hiện đúng
    // blocker (cấp trước, rồi mới tới đồ thiếu).
    ...HIDE_CRAFT_RECIPES.map((r) => ({
      id: r.id, name: r.name, req: r.req,
      ok: canCraftHideRecipe(r, (id) => countItem(id), deep.skills.crafting.level).ok,
      blocker: hideCraftBlocker(r, (id) => countItem(id), deep.skills.crafting.level, itemName),
    })),
  ];
  const el = document.getElementById('craft-list')!;
  // loop4-forage: danh sách bẫy đã đặt (số bẫy, vị trí, đã dính
  // chưa) — đặt trên cùng modal chế tạo, cập nhật mỗi lần mở [C].
  const trapListHtml = forageTraps.length === 0
    ? '<div style="color:#8fa0b0;font-size:12.5px;padding:6px 0 10px;">🪤 Chưa đặt bẫy nào — chế bẫy ở dưới, ra công viên đặt [E], đặt mồi Giun/Quả dại rồi quay lại ngày mai.</div>'
    : `<div style="font-weight:700;margin:6px 0 2px;">🪤 Bẫy đã đặt (${forageTraps.length}/${TRAPS3D.maxTraps})</div>` + forageTraps.map((t) => {
      const here = (t.zone ?? state.zoneSlug) === state.zoneSlug;
      const dist = here ? `cách ~${Math.round(Math.hypot(t.x - player.x, t.z - player.z))} m` : `ở quận ${t.zone}`;
      const status = t.caught ? `✅ đã dính ${trapAnimalById3D(t.caught).name} — về thu hoạch!` : t.bait ? `🎯 có mồi (${t.bait === 'worm' ? 'Giun' : 'Quả dại'})` : '⚪ chưa có mồi';
      return `<div class="inv-row"><div><b>${TRAP_KIND_NAME_3D[t.kind]}</b><small>${status} · ${dist}</small></div></div>`;
    }).join('');
  // loop6-rainbarrel: danh sách thùng đã đặt (mức nước, vị trí) —
  // đặt trên cùng modal chế tạo như bẫy, cập nhật mỗi lần mở [C].
  const barrelListHtml = rainBarrels.length === 0
    ? '<div style="color:#8fa0b0;font-size:12.5px;padding:6px 0 10px;">🛢️ Chưa đặt thùng mưa nào — chế thùng ở dưới, ra ngoài trời đặt [E]; trời mưa tự đầy (tối đa 100 đơn vị = 10 chai), đứng gần bấm [E] để uống hoặc tưới luống.</div>'
    : `<div style="font-weight:700;margin:6px 0 2px;">🛢️ Thùng mưa đã đặt (${rainBarrels.length})</div>` + rainBarrels.map((b) => {
      const here = (b.zone ?? state.zoneSlug) === state.zoneSlug;
      const dist = here ? `cách ~${Math.round(Math.hypot(b.x - player.x, b.z - player.z))} m` : `ở quận ${b.zone}`;
      const status = b.water <= 0 ? '⚪ trống — chờ trời mưa' : `💧 ${Math.floor(b.water)}/${RAINBARREL3D.capacity} đơn vị (${Math.floor(b.water / RAINBARREL3D.unitsPerBottle)} chai)`;
      return `<div class="inv-row"><div><b>Thùng chứa nước mưa</b><small>${status} · ${dist}${here && fxMgr.raining ? ' · 🌧️ đang hứng mưa' : ''}</small></div></div>`;
    }).join('');
  el.innerHTML = trapListHtml + barrelListHtml + recipes.map((r) => `<div class="inv-row"><div><b>${r.name}</b><small>Cần: ${r.req}</small></div><button class="sm-btn ${r.ok ? 'ok' : ''}" data-craft="${r.id}">${r.ok ? 'Chế tạo' : shortBlocker(r.blocker ?? 'Thiếu đồ')}</button></div>`).join('');
  // loop10-feedback (a): tra blocker theo id để toast khi bấm nút
  // chế đang kẹt hiện đúng lý do (thiếu món nào / thiếu cấp nào).
  const blockerById = new Map(recipes.map((r) => [r.id, r.blocker]));
  el.querySelectorAll('button[data-craft]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-craft')!;
      if (id === 'bandage' && countItem('cloth') >= 1 && countItem('water_bottle') >= 1) {
        removeItem('cloth', 1); removeItem('water_bottle', 1); addItem('bandage', 2); addXp('medical', 25); showToast('🩹 Chế tạo +2 Băng gạc!');
      } else if (id === 'molotov' && countItem('fuel') >= 1 && countItem('cloth') >= 1) {
        removeItem('fuel', 1); removeItem('cloth', 1); addItem('molotov', 2); craftXp(30); showToast('🔥 Chế tạo +2 Molotov!');
      } else if (id === 'wall' && countItem('plank') >= 2) {
        removeItem('plank', 2);
        fxMgr.placeWall(player.x + Math.sin(player.yaw) * 2.6, player.z + Math.cos(player.yaw) * 2.6, player.yaw);
        craftXp(35); showToast('🧱 Đã dựng Tường gỗ 3D!'); closeAllModals();
      } else if (id === 'generator' && countItem('scrap') >= 3 && countItem('fuel') >= 1) {
        removeItem('scrap', 3); removeItem('fuel', 1);
        // loop2-content: thợ điện đặt máy phát chạy 80% xăng (thường 55%).
        const genFuel = state.occupation === 'electrician' ? 80 : GENERATOR3D.canFuel;
        fxMgr.placeGenerator(player.x + Math.sin(player.yaw) * 2.2, player.z + Math.cos(player.yaw) * 2.2, genFuel, absGameMinutes());
        craftXp(50); showToast(`⚡ Đã đặt Máy phát điện 3D! (Xăng ${genFuel}% — ồn thu hút zombie)`); closeAllModals();
      } else if (id === 'campfire' && countItem('plank') >= 4 && (countItem('fuel') >= 1 || countItem('cloth') >= 1)) {
        const useFuel = countItem('fuel') >= 1;
        removeItem('plank', 4);
        const fuelAmt = useFuel ? CAMPFIRE3D.canFuel : CAMPFIRE3D.clothFuel;
        if (useFuel) removeItem('fuel', 1); else removeItem('cloth', 1);
        const fx = player.x + Math.sin(player.yaw) * 2.2;
        const fz = player.z + Math.cos(player.yaw) * 2.2;
        const fire = placeCampfire(fx, fz, fuelAmt);
        if (!fire) {
          // Refund: the spot is not walkable ground.
          addItem('plank', 4);
          if (useFuel) addItem('fuel', 1); else addItem('cloth', 1);
          showToast('🔥 Không đốt lửa được ở đây — cần đất trống ngoài trời (không trong nhà, không dưới nước, không sát đồ đã dựng)!');
          return;
        }
        addXp('crafting', 35);
        showToast(`🔥 Đã đốt Lửa trại! (cháy ~${(fuelAmt / CAMPFIRE3D.burnPerHour).toFixed(0)} giờ — đứng gần để sưởi, bấm [K] để nấu, coi chừng zombie ban đêm)`);
        closeAllModals();
      } else if (id === 'upgrade' && countItem('scrap') >= 2 && countItem('plank') >= 2) {
        removeItem('scrap', 2); removeItem('plank', 2); state.meleeMult = +(state.meleeMult + 0.2).toFixed(2);
        craftXp(40); showToast(`🪓 Cận chiến ×${state.meleeMult} sát thương!`);
      } else if (id === 'spear' && countItem('plank') >= 1 && countItem('scrap') >= 1 && countItem('rope') >= 1) {
        removeItem('plank', 1); removeItem('scrap', 1); removeItem('rope', 1); addItem('spear', 1); craftXp(40); showToast('🔱 Chế tạo +1 Giáo!');
      } else if (id === 'torch' && countItem('plank') >= 1 && countItem('cloth') >= 1 && countItem('fuel') >= 1) {
        removeItem('plank', 1); removeItem('cloth', 1); removeItem('fuel', 1); addItem('torch', 1); craftXp(30); showToast('🔥 Chế tạo +1 Đuốc! (cầm tay soi đường đêm)');
      } else if (id === 'hammer' && countItem('plank') >= 1 && countItem('scrap') >= 1) {
        removeItem('plank', 1); removeItem('scrap', 1); addItem('hammer', 1); craftXp(25); showToast('🔨 Chế tạo +1 Búa!');
      } else if (id === 'crowbar' && countItem('scrap') >= 2 && countItem('plank') >= 1) {
        removeItem('scrap', 2); removeItem('plank', 1); addItem('crowbar', 1); craftXp(30); showToast('⛏️ Chế tạo +1 Xà-beng!');
      } else if (id === 'screwdriver' && countItem('scrap') >= 1 && countItem('nails') >= 2) {
        removeItem('scrap', 1); removeItem('nails', 2); addItem('screwdriver', 1); craftXp(25); showToast('🪛 Chế tạo +1 Tua-vít!');
      } else if (id === 'saw' && countItem('plank') >= 1 && countItem('scrap') >= 2) {
        removeItem('plank', 1); removeItem('scrap', 2); addItem('saw', 1); craftXp(30); showToast('🪚 Chế tạo +1 Cưa tay!');
      } else if (id === 'wrench' && countItem('scrap') >= 2 && countItem('nails') >= 2) {
        removeItem('scrap', 2); removeItem('nails', 2); addItem('wrench', 1); craftXp(30); showToast('🔧 Chế tạo +1 Cờ-lê!');
      } else if (id === 'nailboard' && countItem('plank') >= 2 && countItem('nails') >= 4) {
        removeItem('plank', 2); removeItem('nails', 4);
        fxMgr.placeWall(player.x + Math.sin(player.yaw) * 2.6, player.z + Math.cos(player.yaw) * 2.6, player.yaw);
        craftXp(35); showToast('📌 Đã dựng Bảng đinh chắn cửa!'); closeAllModals();
      } else if (id === 'tape_bandage' && countItem('tape') >= 1 && countItem('cloth') >= 1) {
        removeItem('tape', 1); removeItem('cloth', 1); addItem('bandage', 1); addXp('medical', 20); showToast('🩹 Chế tạo +1 Băng keo y tế!');
      } else if (id === 'thread_bandage' && countItem('cloth') >= 1 && countItem('thread') >= 1) {
        removeItem('cloth', 1); removeItem('thread', 1); addItem('bandage', 2); addXp('medical', 25); showToast('🩹 Chế tạo +2 Băng vải khâu!');
      } else if (id === 'trap_snare' && countItem('branch') >= 2 && countItem('rope') >= 1) {
        removeItem('branch', 2); removeItem('rope', 1); addItem('trap_snare', 1); addXp('survival', 15); showToast('🪤 Chế tạo +1 Bẫy thỏ! Ra công viên [E] đặt bẫy, rồi đặt mồi Giun/Quả dại.');
      } else if (id === 'trap_bird' && countItem('branch') >= 1 && countItem('thread') >= 1) {
        removeItem('branch', 1); removeItem('thread', 1); addItem('trap_bird', 1); addXp('survival', 15); showToast('🪤 Chế tạo +1 Bẫy chim! Ra công viên [E] đặt bẫy, rồi đặt mồi Giun/Quả dại.');
      } else if (id === 'rain_barrel' && canCraftRainBarrel(countItem('plank'), countItem('nails'), countItem('cloth'), deep.skills.crafting.level).ok) {
        removeItem('plank', RAINBARREL3D.craftPlanks); removeItem('nails', RAINBARREL3D.craftNails); removeItem('cloth', RAINBARREL3D.craftCloth);
        if (!addItem('rain_barrel', 1)) {
          // Túi đầy sau khi đã trừ nguyên liệu: hoàn lại đủ đồ.
          addItem('plank', RAINBARREL3D.craftPlanks); addItem('nails', RAINBARREL3D.craftNails); addItem('cloth', RAINBARREL3D.craftCloth);
          showToast('⚠️ Túi quá nặng — không cầm nổi thùng! Dọn chỗ rồi chế lại (đã hoàn nguyên liệu).');
          return;
        }
        craftXp(RAINBARREL3D.craftXp); showToast('🛢️ Chế tạo +1 Thùng chứa nước mưa! Ra ngoài trời [E] đặt thùng — trời mưa sẽ tự đầy (tối đa 100 đơn vị = 10 chai).');
      } else if (findHideCraftRecipe(id)) {
        // loop9-hidecraft: 7 công thức da/gân/xương (hidecraft3d.ts) —
        // trừ nguyên liệu theo nhóm đã chọn (bao da ưu tiên da hươu
        // khi có, không thì 2 da thỏ), cộng XP Chế tạo, thành phẩm
        // vào túi (túi đầy thì hoàn nguyên liệu như thùng mưa).
        const recipe = findHideCraftRecipe(id)!;
        const chk = canCraftHideRecipe(recipe, (x) => countItem(x), deep.skills.crafting.level);
        if (!chk.ok || !chk.picks) { showToast(blockerById.get(id) ?? 'Không đủ nguyên liệu trong túi!'); return; }
        recipe.ingredients.forEach((group, i) => {
          const ing = group[chk.picks![i]];
          removeItem(ing.id, ing.qty);
        });
        if (!addItem(recipe.output.id, recipe.output.qty)) {
          recipe.ingredients.forEach((group, i) => {
            const ing = group[chk.picks![i]];
            addItem(ing.id, ing.qty);
          });
          showToast('⚠️ Túi quá nặng — không cầm nổi thành phẩm! Dọn chỗ rồi chế lại (đã hoàn nguyên liệu).');
          return;
        }
        craftXp(recipe.xp);
        showToast(`✅ Chế tạo +${recipe.output.qty} ${ITEMS[recipe.output.id].name}!`);
      } else {
        // loop10-feedback (a): toast hiện đúng blocker của công thức
        // vừa bấm (thiếu món nào / thiếu cấp nào) thay cho câu chung
        // "Không đủ nguyên liệu trong túi!".
        showToast(blockerById.get(id) ?? 'Không đủ nguyên liệu trong túi!');
        return;
      }
      playLootChime(); renderCraftModal(); syncHud(); saveGame(true);
    });
  });
}

// --- Combat, Actions & Survival Loops ---------------------------------------
function addXp(key: SkillKey, amt: number): void {
  const msg = grantSkillXp(deep, key, amt);
  if (msg) { playLootChime(); showToast(msg); }
}

/** loop2-content: XP chế tạo — trait Khéo tay nhận gấp rưỡi. */
function craftXp(n: number): void {
  addXp('crafting', Math.round(n * (state.traits.includes('handy') ? 1.5 : 1)));
}

function spawnBlood(x: number, z: number, count = 5): void {
  for (let i = 0; i < count; i++) {
    if (bloodDots.length >= MAX_BLOOD) bloodDots.shift();
    const a = Math.random() * Math.PI * 2, sp = 1.6 + Math.random() * 4.0;
    bloodDots.push({ x, y: 1.0, z, vx: Math.cos(a) * sp, vy: 2.2 + Math.random() * 2.5, vz: Math.sin(a) * sp, ttl: 0.45 });
  }
}

function spawnTracer(ax: number, az: number, bx: number, bz: number): void {
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, 1.12, az), new THREE.Vector3(bx, 1.05, bz)]),
    new THREE.LineBasicMaterial({ color: 0xffe07a, transparent: true, opacity: 0.9 }),
  );
  scene.add(line);
  tracers.push({ line, ttl: 0.08 });
}

/** Một tiếng động vang lên: zombie trong bán kính nghe được chuyển sang
 *  điều tra điểm phát tiếng (AI sâu — xem zombieAi3d.ts). Các điểm phát
 *  tiếng (súng, molotov, cận chiến, NPC bắn) đều gọi hàm này.
 *  loop7-siege: trong siêu bão, gió + mưa át tiếng nên bán kính nghe
 *  giảm một nửa (stormHearingRadius) — trừ tiếng gọi bầy công thành
 *  (ignoreStorm=true: bầy đã kéo về thì không bị bão làm lạc). */
function alertZombies(x: number, z: number, radius: number, ignoreStorm = false): void {
  const r = !ignoreStorm && stormWillHappen(state.day) ? stormHearingRadius(radius) : radius;
  // S9: tiếng động lớn (≥60m: súng, còi báo động, trực thăng) kéo
  // cả meta di cư về phía đó theo giờ — ghi lại cho runHourlyTick.
  if (r >= 60 && recentLoudNoises.length < 8) recentLoudNoises.push({ x, z, r });
  zombieAi.emitNoise(x, z, r, zombies, { zombieIndex });
}

function damageZombie(zb: Zombie3D, dmg: number, kx: number, kz: number): void {
  zb.hp -= dmg; zb.hitFlash = 0.14; zb.x += kx; zb.z += kz;
  spawnBlood(zb.x, zb.z, 5);
  if (zb.hp <= 0) {
    zb.alive = false;
    state.kills++;
    // S9: giết zombie từ meta thì trừ đúng cell gốc của nó (phố đã
    // dọn vẫn vắng); zombie sự kiện/debug/autotest không đếm trong
    // meta nên không trừ.
    if (zb.fromMeta && zombiePop) noteKill(zombiePop, state.zoneSlug, zb.x, zb.z, zb.kind, zb.metaCell);
    // loop12-pillar2: zombie chết để lại xác lục được (loot theo nghề)
    // thay cho +1 Vải ngẫu nhiên 25% trước đây — xác thối theo ngày,
    // mùi kéo zombie gần, hết hạn sau 3 ngày.
    addCorpseForZombie(zb);
    syncHud();
  }
}

function performAttack(shoveOnly = false): void {
  if (state.dead || state.atkCd > 0 || drivingVehicle) return;
  const w = !shoveOnly && state.equippedId ? ITEMS[state.equippedId] : null;
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);

  if (shoveOnly || !w || w.melee) {
    const cd = shoveOnly ? 0.36 : (w?.cd ?? 0.38);
    const range = shoveOnly ? 2.6 : (w?.range ?? 2.4);
    const dmg = shoveOnly ? 8 : (w?.dmg ?? 16);
    if (state.stamina < 5) return showToast('Hết thể lực!');
    state.atkCd = cd;
    state.stamina = Math.max(0, state.stamina - (shoveOnly ? 5 : 8));
    playMeleeSwing();
    state.slashTimer = 0.13;
    slashArc.position.set(player.x, 1.08 + floorYNow(), player.z);
    slashArc.rotation.z = -player.yaw + Math.PI * 0.5;
    let hit = false;
    for (const zb of zombies) {
      // PILLAR A4: chém/đẩy chỉ trúng zombie cùng tầng — zombie đều
      // ở tầng trệt, đứng tầng trên không chém xuyên sàn được.
      if (!zb.alive || playerFloor !== 0) continue;
      const dx = zb.x - player.x, dz = zb.z - player.z, dist = Math.hypot(dx, dz);
      if (dist > range + zb.scale * 0.4) continue;
      if ((dx * fx + dz * fz) / (dist || 1) > 0.25) {
        const kb = shoveOnly ? 2.4 : 1.1;
        const sk = 1 + (deep.skills.melee.level - 1) * 0.1;
        // Pillar A1: đánh lén sau lưng ×1.6 (hướng mặt zombie lấy
        // từ vận tốc; zombie đứng yên thì không tính sau lưng).
        // dx/dz ở đây là vector người chơi → zombie nên phải đảo
        // dấu mới thành vector zombie → người chơi.
        // Không áp cho xô đẩy (shoveOnly chỉ hất văng, dmg cố định).
        const fromBehind = !shoveOnly && isAttackFromBehind3d(zb.vx, zb.vz, -dx, -dz);
        const baseDmg = Math.round(dmg * state.meleeMult * sk);
        const finalDmg = fromBehind ? meleeDamageWithBackstab3d(baseDmg, true) : baseDmg;
        damageZombie(zb, finalDmg, (dx / (dist || 1)) * kb, (dz / (dist || 1)) * kb);
        if (fromBehind) showToast('🗡️ Đánh lén sau lưng ×1.6!');
        addXp('melee', shoveOnly ? 4 : 14);
        hit = true;
      }
    }
    if (hit) playHitThud();
    // loop6-animals: a kill leaves a carcass — meat goes in the bag
    // only after [E] butchering (2D: the corpse appears where the
    // animal dies), never straight from the swing.
    // PILLAR A4: thú cũng ở tầng trệt — đứng tầng trên không hạ
    // được thú dưới đất.
    const hunted = playerFloor === 0 ? worldMgr.hitAnimalNear(player.x + fx * 2.0, player.z + fz * 2.0, 2.8, dmg, state.day) : null;
    if (hunted) { addXp('survival', 25); showToast(`🎯 Đã hạ ${ANIMAL_NAME_3D[hunted]}! Đứng gần xác bấm [E] để xẻ thịt.`); }
    alertZombies(player.x, player.z, w?.noise ?? 6);
  } else {
    if (w.ammoId && countItem(w.ammoId) <= 0) return showToast(`Hết ${ITEMS[w.ammoId].name}! Mở túi [I] đổi vũ khí.`);
    if (w.ammoId) removeItem(w.ammoId, 1);
    state.atkCd = w.cd ?? 0.3;
    // loop9-hidecraft: cung gỗ bắn im lặng — không tiếng súng, không
    // chớp nòng (chỉ tiếng vút dây), zombie không nghe thấy từ xa.
    if (w.id === 'bow') playMeleeSwing();
    else playGunshot(w.id === 'shotgun');
    if (w.id !== 'bow') {
      state.muzzleTimer = 0.06;
      muzzleLight.position.set(player.x + fx * 1.1, 1.4, player.z + fz * 1.1);
      muzzleLight.intensity = w.id === 'shotgun' ? 22 : 12;
    }
    alertZombies(player.x, player.z, w.noise ?? 50);
    // loop6-animals: a gunshot is a loud noise — sleeping animals
    // within earshot wake and flee (consumed by worldMgr.update
    // this frame, then cleared).
    noiseEvents.push({ x: player.x, z: player.z, radius: w.noise ?? 50 });

    for (let p = 0; p < (w.pellets ?? 1); p++) {
      const ang = player.yaw + (Math.random() - 0.5) * (w.spread ?? 0.04);
      const dx = Math.sin(ang), dz = Math.cos(ang);
      let hitDist = w.range ?? 30;
      let hitZb: Zombie3D | null = null;
      if (currentMap) {
        for (let t = 1.2; t < hitDist; t += 1.2) {
          if (hitBuildingFast(currentMap, player.x + dx * t, player.z + dz * t)) { hitDist = t; break; }
        }
      }
      for (const zb of zombies) {
        if (!zb.alive) continue;
        const rx = zb.x - player.x, rz = zb.z - player.z, proj = rx * dx + rz * dz;
        if (proj < 0.4 || proj > hitDist) continue;
        if (Math.abs(rx * dz - rz * dx) < 0.65 * zb.scale) { hitDist = proj; hitZb = zb; }
      }
      spawnTracer(player.x + dx * 0.7, player.z + dz * 0.7, player.x + dx * hitDist, player.z + dz * hitDist);
      const aim = 1 + (deep.skills.aiming.level - 1) * 0.1;
      if (hitZb) {
        damageZombie(hitZb, Math.round((w.dmg ?? 40) * aim), dx * 0.7, dz * 0.7);
        addXp('aiming', 16); playHitThud();
      } else {
        // loop6-animals: a bullet that misses every zombie can still
        // hit an animal at the impact point (wall / max range) — a
        // kill leaves a carcass to butcher with [E].
        const hunted = worldMgr.hitAnimalNear(player.x + dx * hitDist, player.z + dz * hitDist, 1.0, Math.round((w.dmg ?? 40) * aim), state.day);
        if (hunted) { addXp('survival', 25); showToast(`🎯 Bắn hạ ${ANIMAL_NAME_3D[hunted]}! Đứng gần xác bấm [E] để xẻ thịt.`); }
      }
    }
  }
  syncHud();
}

function throwMolotov(): void {
  if (state.dead || drivingVehicle || countItem('molotov') <= 0) return;
  removeItem('molotov', 1);
  const tx = player.x + Math.sin(player.yaw) * 9.5, tz = player.z + Math.cos(player.yaw) * 9.5;
  fxMgr.spawnFirePool(tx, tz, 4.2, 10);
  playGunshot(true);
  alertZombies(tx, tz, 45);
  // loop6-animals: the blast wakes sleeping animals nearby.
  noiseEvents.push({ x: tx, z: tz, radius: 45 });
  showToast('🔥 Đã ném chai xăng Molotov!');
  syncHud();
}

function findNearestDoor(map: GameMap): { bIdx: number; dist: number } | null {
  let best: { bIdx: number; dist: number } | null = null;
  for (const bIdx of nearbyBuildingIds(player.x, player.z, 1)) {
    const d = distToDoorOpening(player.x, player.z, interiorMgr.getDoor(map, bIdx));
    if (d < DOOR_REACH && (!best || d < best.dist)) best = { bIdx, dist: d };
  }
  return best;
}

/** Tủ trong nhà gần nhất trong 2.8m — kèm khoảng cách `d` để
 *  tryInteractE / prompt so được với cửa (loop7-build: vật GẦN
 *  NHẤT thắng, không phải tủ luôn thắng cửa). */
function findNearestIndoorContainer(): { bIdx: number; fIdx: number; label: string; lootKind: string; d: number } | null {
  const act = interiorMgr.getActive();
  if (!act) return null;
  let best: { bIdx: number; fIdx: number; label: string; lootKind: string; d: number } | null = null;
  act.interior.furniture.forEach((f, fIdx) => {
    if (!f.container) return;
    const d = Math.hypot(f.x - player.x, f.y - player.z);
    if (d < 2.8 && (!best || d < best.d)) {
      best = { bIdx: act.bIdx, fIdx, label: FURN_LABEL_VI[f.kind] ?? 'Tủ đồ', lootKind: f.container, d };
    }
  });
  return best;
}

/** [E] trên cửa nhà gần nhất: gỡ 1 ván (thu lại ván, mất đinh) /
 *  đóng-mở cửa. Trả về true khi đã xử lý phím (kể cả chỉ báo
 *  cửa vỡ). Tách riêng khỏi tryInteractE để bước cửa có thể chạy
 *  TRƯỚC tủ khi cửa gần hơn (loop7-build) mà không nhân đôi code. */
function tryDoorInteract(): boolean {
  if (!currentMap) return false;
  const nearDoor = findNearestDoor(currentMap);
  if (!nearDoor) return false;
  if (interiorMgr.brokenDoors.has(nearDoor.bIdx)) {
    showToast('🚪 Cửa đã bị đập vỡ nát, không đóng được!');
    return true;
  }
  const bars = interiorMgr.barricades.get(nearDoor.bIdx) ?? 0;
  if (bars > 0) {
    interiorMgr.barricades.set(nearDoor.bIdx, bars - 1);
    addItem('plank', 1);
    zombieAi.setDoorPlanks(nearDoor.bIdx, bars - 1);
    interiorMgr.refreshNearbyDoors(currentMap, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), true);
    zombieAi.emitNoise(player.x, player.z, NOISE_RADIUS_3D.door, zombies, { zombieIndex });
    showToast(`🪵 Gỡ 1 ván cửa (còn ${bars - 1}/${BARRICADE3D.doorMaxPlanks})`); syncHud(); return true;
  }
  if (interiorMgr.openDoors.has(nearDoor.bIdx)) {
    interiorMgr.openDoors.delete(nearDoor.bIdx); showToast('🚪 Đã đóng cửa');
  } else {
    interiorMgr.openDoors.add(nearDoor.bIdx);
    completeTut(0);
    showToast(`🚪 Đã mở cửa ${buildingDisplayName(currentMap.buildings[nearDoor.bIdx])}`);
  }
  playMeleeSwing();
  // Sập cửa vang 15m (2D door) — zombie gần đó nghe thấy.
  zombieAi.emitNoise(player.x, player.z, NOISE_RADIUS_3D.door, zombies, { zombieIndex });
  interiorMgr.refreshNearbyDoors(currentMap, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), true);
  return true;
}

/** [E] trên cửa sổ nhà gần nhất: gỡ 1 ván cửa sổ (thu lại ván,
 *  mất đinh) / đập vỡ kính để leo vào / leo qua kính vỡ / dọn mảnh
 *  kính (Shift+[E]). Trả về true khi đã xử lý phím. Đứng sau cửa trong
 *  tryInteractE — prompt cũng xếp cửa sổ sau cửa, hai bên khớp nhau.
 *  loop12-pillar2: kính vỡ + leo cửa sổ mở rộng tryWindowInteract cũ
 *  (trước đây chỉ gỡ ván) — không chèn bước [E] mới giữa các bước cũ. */
function tryWindowInteract(): boolean {
  if (!currentMap) return false;
  const near = findNearestWindow(currentMap);
  if (!near) return false;
  const bars = interiorMgr.windowBarricades.get(near.bIdx) ?? 0;
  if (bars > 0) {
    interiorMgr.windowBarricades.set(near.bIdx, bars - 1);
    addItem('plank', 1);
    zombieAi.setWindowPlanks(near.bIdx, bars - 1);
    zombieAi.emitNoise(player.x, player.z, NOISE_RADIUS_3D.door, zombies, { zombieIndex });
    showToast(`🪵 Gỡ 1 ván cửa sổ (còn ${bars - 1}/${BARRICADE3D.windowMaxPlanks})`); syncHud(); return true;
  }
  const smashed = zombieAi.isWindowSmashed(near.bIdx);
  const inside = state.currentBuilding === near.bIdx;
  // loop12-pillar2: đứng ở cầu thang thì [E] thuộc về cầu thang (5c),
  // không đập kính / leo cửa sổ — prompt cũng xếp cầu thang trước cửa
  // sổ không ván nên hai bên khớp (bẫy multifloor: [E] ở cầu thang
  // trong nhà đập kính thay vì lên tầng). Gỡ ván (bars > 0) thì vẫn
  // thắng cầu thang như prompt (cửa sổ có ván xếp trước cầu thang).
  if (findNearestStairwell()) return false;
  if (!smashed) {
    // Đập vỡ kính để leo vào/ra — chỉ khi đang trong nhà đó hoặc
    // đứng sát tường (<= 1,2m): đi dọc phố cách tường thì [E] không
    // được đập kính bừa (prompt cũng chỉ hiện trong 2 trường hợp này).
    if (!inside && near.dist >= WINDOWCLIMB3D.smashReach) return false;
    zombieAi.applySmashedWindow(near.bIdx);
    zombieAi.emitNoise(player.x, player.z, WINDOWCLIMB3D.smashNoise, zombies, { zombieIndex });
    showToast('🪟 Đập vỡ kính cửa sổ! (tiếng vỡ vang 28m)');
    // Đột nhập bằng cách đập kính làm hú báo động nhà (nếu nhà có).
    maybeTriggerHouseAlarm(near.bIdx, player.x, player.z, 'đập vỡ kính');
    syncHud(); saveGame(true); return true;
  }
  // Kính đã vỡ: Shift+[E] = dọn mảnh kính (5 phút game, yên lặng),
  // [E] thường = leo qua (kính chưa dọn thì 35% cứa tay, trừ khi có
  // găng tay trong túi — item 'gloves' của A3, chưa có thì count = 0).
  const shardsCleared = clearedShardsLive.has(near.bIdx);
  if ((keys.has('ShiftLeft') || keys.has('ShiftRight')) && !shardsCleared) {
    const clock = advanceGameClock(state.day, state.gameMinutes, WINDOWCLIMB3D.clearMinutes);
    state.day = clock.day; state.gameMinutes = clock.gameMinutes;
    clearedShardsLive.add(near.bIdx);
    showToast('🧹 Đã dọn mảnh kính vỡ (5 phút) — giờ leo qua an toàn.');
    syncHud(); saveGame(true); return true;
  }
  return tryClimbWindow(near.bIdx, inside, shardsCleared);
}

/** Leo qua cửa sổ đã vỡ kính: dịch người chơi sang phía bên kia tường
 *  (trong ↔ ngoài), theo pháp tuyến biên nhà gần nhất. Chỉ leo ở tầng
 *  trệt. Trả về true khi đã leo (kể cả khi bị cứa tay). */
function tryClimbWindow(bIdx: number, inside: boolean, shardsCleared: boolean): boolean {
  if (!currentMap || playerFloor !== 0) return false;
  const b = currentMap.buildings[bIdx];
  const pt = closestBoundaryPoint(b.poly, player.x, player.z);
  const dir = inside ? 1 : -1;
  let spot: { x: number; z: number } | null = null;
  for (const depth of [1.2, 1.6, 2.0] as const) {
    const tx = pt.x + pt.nx * dir * depth, tz = pt.z + pt.nz * dir * depth;
    if (!isPlayerBlocked(currentMap, tx, tz)) { spot = { x: tx, z: tz }; break; }
  }
  if (!spot) { showToast('🪟 Bên kia cửa sổ bị chặn — không leo qua được!'); return true; }
  player.x = spot.x; player.z = spot.z;
  playerGroup.position.set(player.x, floorYNow(), player.z);
  zombieAi.emitNoise(player.x, player.z, WINDOWCLIMB3D.climbNoise, zombies, { zombieIndex });
  if (!shardsCleared && windowClimbCut(Math.random, countItem(WINDOWCLIMB3D.glovesId) > 0)) {
    const part = Math.random() < 0.5 ? 'armL' : 'armR';
    addWound3d(med3d, 'scratch', part, nowAbsMin());
    playHurt();
    showToast('🩸 Kính vỡ cứa tay khi leo qua! (Vết xước — băng bó trong [H])');
  } else {
    showToast(inside ? '🪟 Leo qua cửa sổ ra ngoài.' : '🪟 Leo qua cửa sổ vào nhà.');
  }
  syncHud(); saveGame(true);
  return true;
}

/** loop12-pillar2 (slot 11): [E] lục xác zombie gần nhất — loot đã
 *  áp tuổi xác (đồ ăn ôi từ ngày 2, số lượng giảm từ ngày 3), mở modal
 *  lục như tủ/thùng (presetLoot = corpse.loot, cùng tham chiếu). */
function tryCorpseInteract(): boolean {
  if (!currentMap) return false;
  const c = nearestCorpse(corpses, state.zoneSlug, player.x, player.z, state.day);
  if (!c) return false;
  c.loot = corpseLootForAge(c.loot, corpseAgeDays(c.dayDied, state.day));
  const roleVi = c.role === 'police' ? 'Công an' : c.role === 'medic' ? 'Y tế' : c.role === 'worker' ? 'Công nhân' : 'Dân thường';
  openLootModal(`corpse:${c.id}`, `Xác zombie (${roleVi})`, 'corpse', undefined, undefined, c.loot);
  return true;
}

/** PILLAR A4 — cầu thang gần nhất trong nhà đang đứng (trong
 *  STAIR_REACH 2.0m của computeStairwell). Ngoài trời / nhà 1 tầng
 *  thì null — cầu thang chỉ có trong nhà nhiều tầng. */
function findNearestStairwell(): { bIdx: number; stair: NonNullable<ReturnType<typeof stairwellFor3D>>; d: number } | null {
  if (!currentMap || state.currentBuilding < 0) return null;
  const bIdx = state.currentBuilding;
  const stair = interiorMgr.getStairwell(currentMap, bIdx);
  if (!stair) return null;
  const d = Math.hypot(stair.x - player.x, stair.y - player.z);
  if (!nearStairwell(player.x, player.z, stair)) return null;
  return { bIdx, stair, d };
}

/** PILLAR A4 — đổi tầng theo phím PgUp (+1) / PgDn (−1), chỉ khi
 *  đang đứng ở cầu thang. Hết tầng thì báo, không làm gì. */
function tryChangeFloor(delta: 1 | -1): boolean {
  if (!currentMap || state.dead || drivingVehicle) return false;
  const near = findNearestStairwell();
  if (!near) return false;
  if (!canChangeFloor(playerFloor, delta, near.stair.maxFloors)) {
    showToast(delta > 0 ? `🪜 Đã ở tầng cao nhất (tầng ${near.stair.maxFloors}/${near.stair.maxFloors})!` : '🪜 Đã ở tầng trệt!');
    return true;
  }
  applyFloor(playerFloor + delta);
  return true;
}

/** PILLAR A4 — [E] trên cầu thang: lên 1 tầng, tới nóc thì vòng
 *  về tầng trệt (nextFloorAfterStairs 2D). Trả về true khi đã xử
 *  lý phím. */
function tryStairInteract(): boolean {
  if (!currentMap || state.dead || drivingVehicle) return false;
  const near = findNearestStairwell();
  if (!near) return false;
  applyFloor(nextFloorAfterStairs(playerFloor, near.stair.maxFloors));
  return true;
}

/** Hậu tố prompt [B] cho 1 chỗ chắn (cửa/cửa sổ): hiện rõ số ván +
 *  cần gì để đóng thêm — thiếu đinh/búa/ván thì báo ĐÚNG thứ thiếu,
 *  không báo chung chung (loop7-build). */
function barricadeHint(cur: number, max: number): string {
  if (cur >= max) return ` · Đủ ${max} ván`;
  const chk = barricadeCheck({ planks: countItem('plank'), nails: countItem('nails'), hammer: countItem('hammer') > 0 }, cur, max);
  if (chk.ok) return ` · [B] Đóng ván (1 Ván gỗ + 2 Đinh)`;
  if (chk.missing === 'plank') return ' · [B] Cần Ván gỗ';
  if (chk.missing === 'nails') return ` · [B] Cần ${BARRICADE3D.nailsPerPlank} Đinh`;
  return ' · [B] Cần Búa trong túi';
}

/** Nhà có tường gần nhất trong tầm đóng ván cửa sổ (đứng sát tường
 *  nhà nhưng KHÔNG sát cửa — cửa có findNearestDoor riêng và thắng
 *  khi cả hai cùng trong tầm). Trả về nhà + khoảng cách tới tường. */
function findNearestWindow(map: GameMap): { bIdx: number; dist: number } | null {
  let best: { bIdx: number; dist: number } | null = null;
  for (const bIdx of nearbyBuildingIds(player.x, player.z, 1)) {
    const dWall = distToBoundary(player.x, player.z, map.buildings[bIdx]);
    if (dWall >= BARRICADE3D.windowReach) continue;
    // Đứng ngay cửa thì đó là chỗ chắn cửa, không phải cửa sổ.
    if (distToDoorOpening(player.x, player.z, interiorMgr.getDoor(map, bIdx)) < DOOR_REACH) continue;
    if (!best || dWall < best.dist) best = { bIdx, dist: dWall };
  }
  return best;
}

/** Đóng 1 ván lên chỗ chắn (cửa hoặc cửa sổ nhà bIdx): 1 Ván gỗ +
 *  2 Đinh (vanilla B41), cần Búa trong túi (không tiêu hao), +10 XP
 *  Chế tạo / Mộc mỗi ván. Trả về true khi đóng được. Gỡ ván thu
 *  lại được ván, KHÔNG thu lại đinh (đã đóng gãy). */
function doBarricade(kind: 'door' | 'window', bIdx: number, cur: number, max: number): boolean {
  const chk = barricadeCheck({ planks: countItem('plank'), nails: countItem('nails'), hammer: countItem('hammer') > 0 }, cur, max);
  if (!chk.ok) {
    if (chk.missing === 'max') showToast(kind === 'door' ? `Cửa đã đóng tối đa ${max} ván!` : `Cửa sổ đã đóng tối đa ${max} ván!`);
    else if (chk.missing === 'plank') showToast('Cần Ván gỗ trong túi để đóng ván!');
    else if (chk.missing === 'nails') showToast(`Cần ${BARRICADE3D.nailsPerPlank} Đinh để đóng 1 ván!`);
    else showToast('Cần Búa trong túi để đóng ván!');
    return false;
  }
  removeItem('plank', 1);
  removeItem('nails', BARRICADE3D.nailsPerPlank);
  if (kind === 'door') {
    interiorMgr.openDoors.delete(bIdx);
    interiorMgr.barricades.set(bIdx, cur + 1);
    zombieAi.setDoorPlanks(bIdx, cur + 1);
  } else {
    interiorMgr.windowBarricades.set(bIdx, cur + 1);
    zombieAi.setWindowPlanks(bIdx, cur + 1);
  }
  interiorMgr.refreshNearbyDoors(currentMap!, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), true);
  playHitThud();
  // Đóng đinh vang 20m (2D dismantle) — zombie gần đó nghe thấy.
  zombieAi.emitNoise(player.x, player.z, NOISE_RADIUS_3D.dismantle, zombies, { zombieIndex });
  completeTut(3);
  // XP Mộc (Carpentry): vanilla cho XP Mộc mỗi ván đóng; 3D +10
  // XP/ván (cùng thang: Lv.2 cần 140 XP, chế giáo +40, đuốc +30).
  addXp('crafting', BARRICADE3D.xpPerPlank);
  showToast(kind === 'door'
    ? `🪵 Đã đóng ván chắn cửa (${cur + 1}/${max}) · +${BARRICADE3D.xpPerPlank} XP Mộc`
    : `🪵 Đã đóng ván chắn cửa sổ (${cur + 1}/${max}) · +${BARRICADE3D.xpPerPlank} XP Mộc`);
  syncHud();
  return true;
}

function tryBarricadeDoor(): void {
  if (!currentMap || state.dead) return;
  const near = findNearestDoor(currentMap);
  if (!near) return showToast('Hãy đứng gần cửa nhà để đóng ván [B].');
  if (interiorMgr.brokenDoors.has(near.bIdx)) return showToast('🚪 Cửa đã vỡ nát, không đóng ván được!');
  const cur = interiorMgr.barricades.get(near.bIdx) ?? 0;
  doBarricade('door', near.bIdx, cur, BARRICADE3D.doorMaxPlanks);
}

/** Đóng ván cửa sổ nhà gần nhất (loop7-build): [B] đứng sát tường
 *  nhà (không sát cửa) thì đóng ván cửa sổ thay vì cửa. */
function tryBarricadeWindow(): void {
  if (!currentMap || state.dead) return;
  const near = findNearestWindow(currentMap);
  if (!near) return showToast('Hãy đứng sát tường nhà để đóng ván cửa sổ [B].');
  const cur = interiorMgr.windowBarricades.get(near.bIdx) ?? 0;
  doBarricade('window', near.bIdx, cur, BARRICADE3D.windowMaxPlanks);
}

/** [B]: cửa trước, cửa sổ sau — đứng sát cửa thì đóng ván cửa,
 *  đứng sát tường (không sát cửa) thì đóng ván cửa sổ. */
function tryBarricade(): void {
  if (!currentMap || state.dead) return;
  if (findNearestDoor(currentMap)) { tryBarricadeDoor(); return; }
  if (findNearestWindow(currentMap)) { tryBarricadeWindow(); return; }
  showToast('Hãy đứng gần cửa/cửa sổ nhà để đóng ván [B].');
}

/** loop7-sleep — Ngủ sâu theo vanilla B41/B42 (xem sleep3d.ts):
 *  giường/sàn/ghế xe hồi khác nhau, chọn 4/6/8 tiếng, ác mộng,
 *  bị đánh thức bởi tiếng đập cửa, báo thức. [Z] / nút Ngủ mở
 *  modal chọn giờ (openSleepModal); confirmSleep mới thực sự ngủ. */
let sleepModalHours = 8;
let sleepModalAlarm: number | null = null;

/** Giường gần nhất trong nhà đang ở (tầm SLEEP_BED_REACH_M), kèm
 *  giường khách sạn (tốt) hay giường thường — giường là đồ nội thất
 *  thật (furniture kind 'bed', generateInterior), không phải sàn. */
function nearestSleepBed(): { hotel: boolean } | null {
  const act = interiorMgr.getActive();
  if (!act || !currentMap) return null;
  let near = false;
  for (const f of act.interior.furniture) {
    if (f.kind !== 'bed') continue;
    if (Math.hypot(f.x - player.x, f.y - player.z) < SLEEP_BED_REACH_M) { near = true; break; }
  }
  if (!near) return null;
  const b = currentMap.buildings[state.currentBuilding];
  const hotel = b.type === 'hotel' || /khách sạn|hotel/i.test(b.name ?? '');
  return { hotel };
}

/** Xe đỗ gần nhất có thể ngủ trong đó: không lái, còn nguyên
 *  (không nát), và khóa được (có chìa / đã kích điện) — xe đạp
 *  không cần chìa. Xe đang chạy máy / nát / không chìa thì không
 *  ngủ được (đứng ngoài trời lạnh, không an toàn). */
function nearestSleepVehicle(): Vehicle3D | null {
  if (drivingVehicle) return null;
  const v = vehicleMgr.findNearest(player.x, player.z, SLEEP_VEHICLE_REACH_M);
  if (!v || isVehicleDead(v)) return null;
  if (v.kind !== 'bicycle' && !v.hasKey && !v.hotwired) return null;
  return v;
}

/** Chỗ ngủ hiện tại: trong nhà (giường/sàn) hoặc cạnh xe đỗ.
 *  null = không ngủ được ở đây (ngoài trời, không xe). */
function detectSleepSpot(): { spot: SleepSpot3D; label: string } | null {
  if (state.currentBuilding >= 0) {
    const bed = nearestSleepBed();
    const spot: SleepSpot3D = bed ? (bed.hotel ? 'goodBed' : 'bed') : 'floor';
    return { spot, label: SLEEP_SPOT3D[spot].label };
  }
  if (nearestSleepVehicle()) return { spot: 'vehicle', label: SLEEP_SPOT3D.vehicle.label };
  return null;
}

/** Zombie sống gần nhất trong `radius` m (cho gate + roll bị đánh thức
 *  + đặt nó ngoài cửa khi bị đánh thức — trả về đúng object zombie
 *  để scene di chuyển được nó, không phải bản copy tọa độ). */
function nearestLiveZombieWithin(radius: number): Zombie3D | null {
  // S3: tra index thay vì quét toàn mảng; giữ `d < radius` (query trả
  // `<= radius`) nên zombie được chọn giống hệt, kể cả biên.
  let best: Zombie3D | null = null;
  let bestD = Infinity;
  for (const id of zombieIndex.queryRadius(player.x, player.z, radius)) {
    const z = zombies[id];
    if (!z || !z.alive) continue;
    const d = Math.hypot(z.x - player.x, z.z - player.z);
    if (d < radius && d < bestD) { best = z; bestD = d; }
  }
  return best;
}

/** Đặt zombie đập cửa ngay ngoài cửa nhà (dùng DoorInfo.mid +
 *  outward normal — zombie vẫn ở NGOÀI, cửa chưa vỡ) khi người
 *  chơi bị đánh thức trong lúc ngủ. Trong xe thì đặt nó sát xe,
 *  phía người chơi. */
function placeWokenZombieAtDoor(): void {
  const zb = nearestLiveZombieWithin(SLEEP_WOKEN_RADIUS_M);
  if (!zb) return;
  if (state.currentBuilding >= 0 && currentMap) {
    const door = interiorMgr.getDoor(currentMap, state.currentBuilding);
    zb.x = door.mid.x + door.nx * 1.5;
    zb.z = door.mid.y + door.ny * 1.5;
  } else {
    const v = nearestSleepVehicle();
    if (!v) return;
    const dx = player.x - v.x, dz = player.z - v.z;
    const len = Math.hypot(dx, dz) || 1;
    zb.x = v.x + (dx / len) * 2;
    zb.z = v.z + (dz / len) * 2;
  }
  lastDoorBangAtMs = Date.now();
}

/** Mở modal chọn giờ ngủ. Gate cũ giữ nguyên: trong nhà thì
 *  zombie <12m không ngủ được; trong xe thì <8m không ngủ được. */
function openSleepModal(): void {
  if (state.dead) return;
  if (drivingVehicle) return showToast('🛌 Xuống xe rồi ngủ — không ngủ được khi đang lái!');
  const found = detectSleepSpot();
  if (!found) return showToast('🛌 Hãy vào trong nhà đóng cửa rồi ngủ [Z]! (hoặc đứng cạnh xe đã đỗ có chìa/kích điện)');
  const gate = found.spot === 'vehicle' ? SLEEP_VEHICLE_GATE_M : SLEEP_HOUSE_GATE_M;
  if (nearestLiveZombieWithin(gate)) return showToast('⚠️ Có zombie gần đây — không thể ngủ!');
  sleepModalHours = 8;
  sleepModalAlarm = sleepSave.alarmHour;
  renderSleepModal(found.spot);
  closeAllModals();
  modalSleep.style.display = 'flex';
}

/** Vẽ modal ngủ: loại chỗ ngủ + giờ ngủ (kèm hồi ước tính) + báo
 *  thức nếu có đồng hồ trong túi. */
function renderSleepModal(spot: SleepSpot3D): void {
  const def = SLEEP_SPOT3D[spot];
  const drunk = sleepSave.drunkAtAbsMin !== null
    && nowAbsMin() - sleepSave.drunkAtAbsMin <= SLEEP_DRUNK_WINDOW_MIN;
  document.getElementById('sleep-sub')!.textContent =
    `${def.label} — ${def.detail}. Mệt hiện tại: ${Math.round(deep.fatigue)}%`
    + (drunk ? ' · 🍺 Vừa uống rượu: giấc này sẽ chập chờn (hồi ×0.75).' : '');
  const hoursEl = document.getElementById('sleep-hours')!;
  hoursEl.innerHTML = '';
  for (const h of SLEEP_HOURS_3D) {
    const r = sleepRestoreFor3D(spot, h, deep.fatigue, drunk);
    const b = document.createElement('button');
    b.className = 'sm-btn' + (h === sleepModalHours ? ' ok' : '');
    b.textContent = `${h} tiếng (−${Math.round(r.fatigueRestore)} mệt, +${Math.round(r.hpRestore)} Máu)`;
    b.addEventListener('click', () => { sleepModalHours = h; renderSleepModal(spot); });
    hoursEl.appendChild(b);
  }
  const alarmRow = document.getElementById('sleep-alarm-row')!;
  const hasClock = countItem('alarm_clock') > 0;
  if (!hasClock) {
    alarmRow.innerHTML = '<span style="color:#9eb0c0;font-size:12px;">⏰ Chưa có Đồng hồ báo thức — lục kệ/bàn tìm (không có thì ngủ hết số giờ đã chọn).</span>';
    sleepModalAlarm = null;
  } else {
    const opts: string[] = ['<option value="">Không báo thức</option>'];
    for (let h = SLEEP_ALARM_MIN; h <= SLEEP_ALARM_MAX; h++) {
      opts.push(`<option value="${h}"${sleepModalAlarm === h ? ' selected' : ''}>${String(h).padStart(2, '0')}:00</option>`);
    }
    alarmRow.innerHTML = `<label style="font-size:12px;">⏰ Báo thức (04:00–10:00): </label><select id="sleep-alarm-sel">${opts.join('')}</select> <span style="color:#9eb0c0;font-size:12px;">Chuông kêu 15m — zombie gần đó nghe thấy!</span>`;
    document.getElementById('sleep-alarm-sel')!.addEventListener('change', (e) => {
      const v = (e.target as HTMLSelectElement).value;
      sleepModalAlarm = v === '' ? null : parseInt(v, 10);
    });
  }
}

/** Ngủ thật: giải giấc qua resolveSleep3D rồi áp kết quả — nhảy
 *  đồng hồ theo số giờ ngủ THỰC, tick y tế như cũ (advanceMedical
 *  chia nhỏ từng giờ; Knox giết trong lúc ngủ thì game over như
 *  ngủ 4h cũ), hồi mệt/máu theo chỗ ngủ + giờ ngủ. */
function confirmSleep(): void {
  const found = detectSleepSpot();
  if (!found) return showToast('🛌 Không ngủ được ở đây nữa — hãy vào nhà hoặc đứng cạnh xe đỗ!');
  const gate = found.spot === 'vehicle' ? SLEEP_VEHICLE_GATE_M : SLEEP_HOUSE_GATE_M;
  if (nearestLiveZombieWithin(gate)) return showToast('⚠️ Có zombie gần đây — không thể ngủ!');
  const drunk = sleepSave.drunkAtAbsMin !== null
    && nowAbsMin() - sleepSave.drunkAtAbsMin <= SLEEP_DRUNK_WINDOW_MIN;
  let zombiesNear = 0;
  for (const z of zombies) {
    if (z.alive && Math.hypot(z.x - player.x, z.z - player.z) < SLEEP_WOKEN_RADIUS_M) zombiesNear++;
  }
  const startAbs = nowAbsMin();
  const r = resolveSleep3D({
    spot: found.spot,
    plannedHours: sleepModalHours,
    startAbsMin: startAbs,
    fatigue: deep.fatigue,
    drunk,
    knox: med3d.knox !== null,
    bleeding: isBleeding(med3d),
    infectedWound: med3d.wounds.some(isWoundInfected),
    heardBangRecently: Date.now() - lastDoorBangAtMs < 30000,
    zombiesNear,
    alarmHour: sleepModalAlarm,
    roughNights: sleepSave.roughNights,
  }, Math.random);
  if (sleepModalAlarm !== null) sleepSave.alarmHour = sleepModalAlarm;
  sleepSave.roughNights = r.roughNightsAfter;
  state.gameMinutes += r.sleptMinutes;
  if (state.gameMinutes >= 24 * 60) { state.gameMinutes -= 24 * 60; state.day++; showToast(`🌅 Ngày ${state.day} tại Hà Nội 2026`); }
  if (advanceMedical(r.sleptMinutes)) { triggerGameOver('☣️ Chết vì nhiễm Knox trong lúc ngủ'); return; }
  deep.fatigue = Math.max(0, deep.fatigue - r.fatigueRestore);
  state.hp = Math.min(state.maxHp, state.hp + r.hpRestore);
  // 3D không có thanh panic: "hoảng sợ" sau ác mộng = thể lực chỉ
  // còn 50 khi dậy (không chạy nhanh được một lúc); ngủ thường thì
  // thể lực đầy như cũ.
  state.stamina = r.nightmare ? 50 : 100;
  if (r.sore) deep.fatigue = Math.min(100, deep.fatigue + SLEEP_SORE_FATIGUE);
  if (r.woken) placeWokenZombieAtDoor();
  // Chuông báo thức là noise 15m (GĐ62 press.ts): zombie trong
  // 15m nghe thấy và kéo tới điều tra (đúng hệ zombieAi.emitNoise).
  if (r.alarmRang) zombieAi.emitNoise(player.x, player.z, 15, zombies, { zombieIndex });
  completeTut(4);
  playLootChime();
  const parts = [`🛌 Đã ngủ ${r.sleptHours} tiếng trên ${SLEEP_SPOT3D[found.spot].label} (−${Math.round(r.fatigueRestore)} mệt, +${Math.round(r.hpRestore)} Máu)`];
  if (r.nightmare) parts.push('😱 Ác mộng! Tỉnh dậy sớm, mệt chỉ hồi một nửa');
  if (r.woken) parts.push('🔨 Bị đánh thức bởi tiếng đập cửa — zombie đang ở ngoài cửa!');
  if (r.alarmRang) parts.push(`⏰ Báo thức reo đúng ${String(sleepModalAlarm).padStart(2, '0')}:00`);
  if (r.sore) parts.push('😖 Đau cổ vì ngủ sàn/xe');
  if (r.drunk) parts.push('🍺 Giấc chập chờn vì rượu');
  showToast(parts.join(' · '));
  syncHud(); saveGame(true);
}

function tryFish(): void {
  if (!currentMap || state.dead || drivingVehicle) return;
  // Pressing again while a line is out reels it in (cancel).
  if (fishing) { fishing = null; showToast('🎣 Thôi câu cá.'); syncHud(); return; }
  if (!isNearWater()) return showToast('🎣 Hãy đứng sát bờ hồ để câu cá!');
  if (countItem('worm') <= 0) return showToast('🎣 Cần Giun làm mồi! Đào luống [E] có thể tìm thấy giun, hoặc lục tủ.');
  // Zomboid-faithful: the bait is gone the moment the line goes in,
  // even if nothing bites.
  removeItem('worm', 1);
  const waitMs = fishWaitSec3D(effSurvivalLevel(), Math.random) * 1000;
  // loop3-fishing: snapshot the CAST hour — the bite roll in
  // resolveFishing uses this, not the hour at resolve time. The
  // game clock runs 4 game-min per real second, so a Lv.1 cast
  // waits 14-20s = ~1 game-hour: rolling at resolve time silently
  // dropped the +20% dawn/dusk bonus for casts in the last hour of
  // each window (07:xx / 19:xx resolved outside it ~99% of the
  // time — measured 0.8% / 0.7% kept the bonus).
  fishing = { startedAt: Date.now(), waitMs, x: player.x, z: player.z, hour: Math.floor(state.gameMinutes / 60) % 24 };
  showToast('🎣 Đã quăng cần — chờ cá cắn câu... (đừng di chuyển!)');
  syncHud();
}

/** Resolve a finished cast: bite roll by hour + Survival level. */
function resolveFishing(): void {
  const f = fishing;
  fishing = null;
  if (!f) return;
  // loop3-fishing: bite chance by the CAST hour (f.hour), not the
  // resolve hour — see tryFish.
  const hour = f.hour;
  if (Math.random() < fishBiteChance3D(hour, effSurvivalLevel())) {
    const species = rollCatchSpecies3D(effSurvivalLevel(), Math.random);
    if (addItem('fish', 1)) {
      addXp('survival', FISHING3D.xpPerCatch);
      playLootChime();
      showToast(`🎣 Câu được +1 ${species}! Nướng lên trong [K] để ăn.`);
    }
  } else {
    addXp('survival', 5);
    showToast('🎣 Cá không cắn câu... thử lại lúc bình minh/hoàng hôn nhé.');
  }
  syncHud();
  saveGame(true);
}

/** Farming [E] action. Returns true when a plot was in reach (the
 *  action ran or reported why it could not) or a new plot was dug;
 *  false when there is nothing farmable here (caller falls through
 *  to fishing). */
function tryFarmInteract(): boolean {
  if (!currentMap || state.dead) return false;
  const p = nearestPlot(2.8);
  if (p) {
    if (p.dead) {
      farmPlots.splice(farmPlots.indexOf(p), 1);
      farmVersion++;
      refreshPlotMeshes();
      showToast('🌱 Đã dọn luống cây chết.');
      syncHud(); saveGame(true);
      return true;
    }
    if (!p.crop) {
      // Plant the first seed type in the bag (cabbage first).
      for (const cid of CROP_IDS_3D) {
        const seedId = CROPS3D[cid].seedId;
        if (countItem(seedId) > 0) {
          removeItem(seedId, 1);
          p.crop = cid; p.progress = 0; p.dryDays = 0;
          farmVersion++;
          refreshPlotMeshes();
          addXp('survival', 10);
          showToast(`🌱 Đã gieo ${CROPS3D[cid].name} — chín sau ${CROPS3D[cid].growthDays} ngày, nhớ tưới nước!`);
          syncHud(); saveGame(true);
          return true;
        }
      }
      showToast('🌱 Cần Hạt giống trong túi để gieo — lục tủ hoặc tìm quanh nhà!');
      return true;
    }
    if (isMature3D(p)) {
      const cropId = p.crop!;
      const crop = CROPS3D[cropId];
      // loop2-content: Dân dã thu hoạch thêm +1 (ngoài bonus cấp Sinh tồn).
      const qty = harvestYield3D(cropId, Math.random, effSurvivalLevel())
        + (state.traits.includes('outdoorsman') ? 1 : 0);
      if (addItem(crop.foodId, qty)) {
        addXp('survival', 20);
        playLootChime();
        showToast(`🌱 Thu hoạch +${qty} ${crop.name}!`);
        p.crop = null; p.progress = 0; p.water = 20; p.dryDays = 0;
        farmVersion++;
        refreshPlotMeshes();
        syncHud(); saveGame(true);
      }
      return true;
    }
    if (p.water >= 100) {
      showToast('💧 Đất đã đủ ẩm, chưa cần tưới.');
      return true;
    }
    if (countItem('water_bottle') <= 0) {
      showToast('💧 Cần Chai nước suối trong túi để tưới!');
      return true;
    }
    removeItem('water_bottle', 1);
    const w = waterPlot(p);
    farmVersion++;
    refreshPlotMeshes();
    addXp('survival', 5);
    showToast(`💧 Đã tưới luống ${CROPS3D[p.crop!].name} (nước ${Math.round(w)}%)`);
    syncHud(); saveGame(true);
    return true;
  }
  const spot = farmDigSpot();
  // loop4-forage: inside a park/grass polygon [E] forages instead of
  // digging — a public park is for foraging, farm plots go on the
  // verges/yards outside it (canDigAt still allows those). Existing
  // plots inside a park (dug before this change) still work: the
  // nearestPlot branch above already handled them.
  if (isOnForageGround(spot.x, spot.z)) return false;
  if (!canDigAt3D(spot.x, spot.z, farmWorld()).ok) return false;
  const plot = freshPlot3D(spot.x, spot.z);
  plot.zone = state.zoneSlug;
  farmPlots.push(plot);
  farmVersion++;
  refreshPlotMeshes();
  addXp('survival', 10);
  const worms = rollDigWorms(Math.random);
  if (worms > 0 && addItem('worm', worms)) {
    playLootChime();
    showToast(`🌱 Đã đào luống mới! Đào được +${worms} Giun làm mồi câu.`);
  } else {
    showToast('🌱 Đã đào luống mới! Gieo hạt [E] khi có hạt giống.');
  }
  syncHud(); saveGame(true);
  return true;
}

/** Foraging [E] action. Returns true when the player is on forage
 *  ground (the attempt ran — found or not); false elsewhere (the
 *  caller falls through to fishing). One attempt advances the game
 *  clock 30 minutes (the same wrap + medical tick as sleep/cooking
 *  jumps) and rolls find chance by hour + Survival level + erosion
 *  stage. */
function tryForageInteract(): boolean {
  if (!currentMap || state.dead || drivingVehicle) return false;
  if (!isOnForageGround(player.x, player.z)) return false;
  const hour = Math.floor(state.gameMinutes / 60) % 24;
  const chance = forageFindChance3D(hour, effSurvivalLevel(), erosionStageForDay3D(state.day));
  state.gameMinutes += FORAGE3D.minutes;
  if (state.gameMinutes >= 24 * 60) { state.gameMinutes -= 24 * 60; state.day++; showToast(`🌅 Ngày ${state.day} tại Hà Nội 2026`); }
  if (advanceMedical(FORAGE3D.minutes)) { triggerGameOver('☣️ Chết vì nhiễm Knox trong lúc hái lượm'); syncHud(); saveGame(true); return true; }
  const found = rollForageFind(Math.random, hour, effSurvivalLevel(), erosionStageForDay3D(state.day));
  addXp('survival', FORAGE3D.xpPerAttempt);
  if (!found) {
    showToast(`🌿 Hái lượm 30 phút — không tìm thấy gì (tỉ lệ ${Math.round(chance * 100)}% lúc này)${isDayForageHour3D(hour) ? '' : ' · Ban đêm khó tìm hơn, thử lại ban ngày'}.`);
  } else if (addItem(found.id, found.count)) {
    addXp('survival', FORAGE3D.xpPerFind);
    playLootChime();
    const names: Record<string, string> = {
      berries: 'Quả dại', mushroom: 'Nấm', mushroom_toxic: 'Nấm độc ☠️',
      herbs: 'Thảo mộc', lemongrass: 'Sả chanh', branch: 'Cành cây',
      stone: 'Đá', worm: 'Giun',
    };
    showToast(found.id === 'mushroom_toxic'
      ? `🌿 Hái được +${found.count} Nấm độc! Ăn sống sẽ ngộ độc — nướng [K] cho an toàn.`
      : `🌿 Hái được +${found.count} ${names[found.id]}!`);
  }
  syncHud(); saveGame(true);
  return true;
}

/** Nearest butcherable carcass in the current zone (loop6-animals). */
function nearestCarcass(maxD: number = ANIMALS3D.butcherReach): AnimalCarcass3D | null {
  return worldMgr.nearestCarcass(player.x, player.z, maxD);
}

/** Butcher prompt text (shown when a carcass is in reach and
 *  nothing earlier in the [E] chain claims the key). */
function butcherPromptText(): string {
  const c = nearestCarcass();
  if (!c) return '';
  const tool = findButcherTool3D((id) => countItem(id) > 0);
  const mins = ANIMALS3D.butcherMinutes[c.kind];
  return tool
    ? `🔪 [E] Xẻ thịt ${ANIMAL_NAME_3D[c.kind]} (${mins} phút)`
    : `🔪 Xẻ thịt ${ANIMAL_NAME_3D[c.kind]} — cần Katana/Rìu sắc`;
}

/** Butcher [E] action (loop6-animals, step 8c — after traps + rain
 *  barrel, before farming). Returns true when a carcass was in reach (the action
 *  ran, or the missing-tool toast showed); false when there is no
 *  carcass here (caller falls through to farming). The job advances
 *  the game clock like foraging + the medical tick; the meat lands
 *  in the bag on the raw_meat 2-day spoil clock (addItem records
 *  the day) and cooks through the existing recipes. */
function tryButcherInteract(): boolean {
  if (!currentMap || state.dead || drivingVehicle) return false;
  const c = nearestCarcass();
  if (!c) return false;
  const tool = findButcherTool3D((id) => countItem(id) > 0);
  if (!tool) {
    showToast('🔪 Cần dao sắc để xẻ thịt — mang theo Katana hoặc Rìu cứu hỏa!');
    return true;
  }
  const mins = ANIMALS3D.butcherMinutes[c.kind];
  const y = butcherYield3D(c.kind);
  state.gameMinutes += mins;
  if (state.gameMinutes >= 24 * 60) { state.gameMinutes -= 24 * 60; state.day++; showToast(`🌅 Ngày ${state.day} tại Hà Nội 2026`); }
  if (advanceMedical(mins)) { triggerGameOver('☣️ Chết vì nhiễm Knox trong lúc xẻ thịt'); syncHud(); saveGame(true); return true; }
  worldMgr.removeCarcass(c.id);
  animalCarcasses = animalCarcasses.filter((cc) => cc.id !== c.id);
  addItem('raw_meat', y.meat);
  addItem(y.hideId, y.hide);
  if (y.sinew > 0) addItem('sinew', y.sinew);
  if (y.bones > 0) addItem('bone', y.bones);
  addXp('survival', ANIMALS3D.xpPerButcher);
  playLootChime();
  showToast(`🔪 Xẻ thịt ${ANIMAL_NAME_3D[c.kind]}: ${butcherYieldText3D(c.kind)}`);
  syncHud(); saveGame(true);
  return true;
}

// --- Companion dogs (loop10-dog) -------------------------------------------
// Chó hoang (2/quận) thuần bằng Thịt tươi [E]; chó thuần đi theo,
// sủa báo zombie, mang hộ 4 kg. Chó sống trong `dogs` ở main3d (xem
// khai báo state) — KHÔNG vào worldMgr (clearAll() mỗi loadZone sẽ
// wipe). Mesh hộp nâu tự dựng (không asset mới).

function makeDogMesh(): THREE.Group {
  const g = new THREE.Group();
  const coat = new THREE.MeshLambertMaterial({ color: 0x8a5a2b });
  const dark = new THREE.MeshLambertMaterial({ color: 0x5d3a1a });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.34, 0.32), coat);
  body.position.y = 0.42;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.28), coat);
  head.position.set(0.48, 0.62, 0);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.16), dark);
  snout.position.set(0.68, 0.56, 0);
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.06), dark);
  earL.position.set(0.44, 0.8, 0.1);
  const earR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.06), dark);
  earR.position.set(0.44, 0.8, -0.1);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.06), dark);
  tail.position.set(-0.5, 0.62, 0);
  tail.rotation.z = 0.6;
  g.add(body, head, snout, earL, earR, tail);
  for (const [lx, lz] of [[0.26, 0.11], [0.26, -0.11], [-0.26, 0.11], [-0.26, -0.11]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.09), dark);
    leg.position.set(lx, 0.14, lz);
    g.add(leg);
  }
  // Vòng xanh lá dưới chân = chó ĐÃ thuần (như vòng NPC xanh lá) —
  // chó hoang không có vòng, nhận ra ngay từ xa.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.68, 18),
    new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.visible = false;
  g.add(ring);
  g.userData.ring = ring;
  return g;
}

function removeDogMesh(id: number): void {
  const m = dogMeshes.get(id);
  if (!m) return;
  scene.remove(m);
  m.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); });
  dogMeshes.delete(id);
}

/** Rebuild dog meshes for the current zone (visibility + ring by
 *  tamed state). Stale meshes (dead / removed dogs) are dropped. */
function refreshDogMeshes(): void {
  const alive = new Set(dogs.filter((d) => d.alive).map((d) => d.id));
  for (const [id] of [...dogMeshes]) if (!alive.has(id)) removeDogMesh(id);
  for (const d of dogs) {
    if (!d.alive) continue;
    let m = dogMeshes.get(d.id);
    if (!m) {
      m = makeDogMesh();
      scene.add(m);
      dogMeshes.set(d.id, m);
    }
    m.visible = (d.zone ?? state.zoneSlug) === state.zoneSlug;
    m.position.set(d.x, 0, d.z);
    const ring = m.userData.ring as THREE.Mesh | undefined;
    if (ring) ring.visible = d.tamed;
  }
}

/** Nearest live dog in this zone within [E] reach. */
function nearestDog(): DogState | undefined {
  let best: DogState | undefined;
  let bestD = Infinity;
  for (const d of dogs) {
    if (!d.alive || (d.zone ?? state.zoneSlug) !== state.zoneSlug) continue;
    const dist = Math.hypot(d.x - player.x, d.z - player.z);
    if (dist < DOG3D.interactReach && dist < bestD) {
      best = d;
      bestD = dist;
    }
  }
  return best;
}

/** Pick a stray spawn spot: a road point ≥30 m from the player,
 *  not in a building / water (same road-point trick as the NPC
 *  spawn). Null when the map has no acceptable spot — the zone
 *  simply gets fewer dogs. */
function pickDogSpawnSpot(): { x: number; z: number } | null {
  if (!currentMap) return null;
  const roads = currentMap.roads;
  if (roads.length === 0) return null;
  for (let t = 0; t < 40; t++) {
    const r = roads[Math.floor(Math.random() * roads.length)];
    const pt = r.pts[Math.floor(Math.random() * r.pts.length)];
    const x = pt[0] + (Math.random() - 0.5) * 6;
    const z = pt[1] + (Math.random() - 0.5) * 6;
    if (Math.hypot(x - player.x, z - player.z) < DOG3D.spawnMinPlayerDist) continue;
    if (hitBuildingFast(currentMap, x, z) || insideAnyWater(currentMap, x, z)) continue;
    return { x, z };
  }
  return null;
}

/** Zone-entry dog bookkeeping (runs on BOTH loadZone paths, like
 *  the generator / wall re-place): tamed dogs travel with the
 *  player (zone rewritten + teleported next to the player), wild
 *  dogs top up to 2 per zone. */
function ensureDogsForZone(zone: string): void {
  if (!currentMap) return;
  let slot = 0;
  for (const d of dogs) {
    if (!d.alive || !d.tamed) continue;
    d.zone = zone;
    const a = slot++ * 2.1 + 0.6;
    d.x = player.x + Math.cos(a) * (DOG3D.followOffset + 0.8);
    d.z = player.z + Math.sin(a) * (DOG3D.followOffset + 0.8);
    d.tx = d.x;
    d.tz = d.z;
  }
  const need = DOG3D.perZone - wildDogCountForZone(dogs, zone);
  for (let i = 0; i < need; i++) {
    const spot = pickDogSpawnSpot();
    if (!spot) break;
    dogs.push(newDog3D(nextDogId++, spot.x, spot.z, zone, Math.random));
  }
  if (need > 0) dogVersion++;
  refreshDogMeshes();
}

/** Dog [E] action (handler step 1b — after NPC, before bunker):
 *  wild dog + raw_meat → feed + tame roll; wild dog without meat
 *  → hint toast; tamed dog → open the dog modal. */
function tryDogInteract(): boolean {
  const d = nearestDog();
  if (!d) return false;
  if (!d.tamed) {
    if (countItem('raw_meat') <= 0) {
      showToast(`🐕 ${d.name} là chó hoang — cần Thịt tươi để thuần hóa! Lần đầu 30%, mỗi lần sau +20% (tối đa 4 lần cho ăn).`);
      return true;
    }
    removeItem('raw_meat', 1);
    const r = feedDog3D(d, Math.random());
    dogVersion++;
    if (r.tamed) {
      addXp('survival', 25);
      playLootChime();
      showToast(`🐕 Đã thuần hóa ${d.name}! Nó sẽ đi theo bạn, sủa báo zombie trong ${DOG3D.barkRadius}m (tiếng sủa cũng kéo zombie trong ${DOG3D.barkPullRadius}m tới!) và mang hộ tối đa ${DOG3D.bagCapKg} kg. Nhớ cho ăn Thịt tươi kẻo nó đói bỏ đi!`);
    } else if (r.reset) {
      showToast(`🐕 ${d.name} ăn no rồi chạy đi chơi — 4 lần cho ăn mà vẫn chưa theo. Cho ăn lại từ đầu nhé!`);
    } else {
      showToast(`🐕 ${d.name} ăn thịt nhưng chưa theo bạn (${DOG3D.maxFeeds - d.feeds > 0 ? `đã cho ${d.feeds}/${DOG3D.maxFeeds} lần` : ''} — tỉ lệ lần sau ${Math.round(tameChance3D(d.feeds + 1) * 100)}%). Cho ăn tiếp!`);
    }
    syncHud(); saveGame(true);
    return true;
  }
  openDogModal(d);
  return true;
}

/** Per-frame dog step (called from animate's playing gate, right
 *  after the zombie loop): follow/wander/flee + bark + zombie
 *  bites + mesh pose. Dead dogs drop their bag back into the
 *  player's bag as far as it fits (leftovers are lost — the toast
 *  names them, so nothing vanishes silently). */
function tickDogs(dt: number, elapsed: number): void {
  if (!currentMap) return;
  for (let i = dogs.length - 1; i >= 0; i--) {
    const d = dogs[i];
    if (!d.alive) {
      removeDogMesh(d.id);
      dogs.splice(i, 1);
      dogVersion++;
      continue;
    }
    if ((d.zone ?? state.zoneSlug) !== state.zoneSlug) continue;
    // PILLAR A4: chó KHÔNG leo cầu thang gỗ — người lên tầng thì
    // chó thuần CHỜ Ở CHÂN CẦU THANG tầng trệt (đi theo điểm chờ,
    // không theo lên); về tầng trệt thì đi theo lại như cũ. Chó
    // hoang không đi theo ai nên không bị ảnh hưởng.
    let followX = player.x, followZ = player.z;
    if (playerFloor > 0 && d.tamed && state.currentBuilding >= 0 && currentMap) {
      const st = interiorMgr.getStairwell(currentMap, state.currentBuilding);
      if (st) { followX = st.x; followZ = st.y; }
    }
    const ev = tickDog3D(d, dt, {
      px: followX,
      pz: followZ,
      zombies,
      zombieIndex, // O2a: chó tìm zombie gần nhất qua index, không quét toàn mảng
      isBlocked: (x, z) => hitBuildingFast(currentMap!, x, z) || insideAnyWater(currentMap!, x, z),
    });
    if (ev.bark) {
      playBark();
      alertZombies(d.x, d.z, DOG3D.barkPullRadius);
      showToast(`🐕 ${d.name} sủa! Có zombie trong ${DOG3D.barkRadius}m — tiếng sủa kéo zombie trong ${DOG3D.barkPullRadius}m tới!`);
    }
    if (ev.died) {
      const lost: string[] = [];
      for (const st of [...d.bag]) {
        let kept = 0;
        for (let k = 0; k < st.qty; k++) {
          if (addItem(st.id, 1)) kept++;
          else break;
        }
        if (kept < st.qty) lost.push(`${st.qty - kept}× ${ITEMS[st.id]?.name ?? st.id}`);
      }
      showToast(`💀 ${d.name} đã chết — zombie cắn chết chó của bạn!${lost.length > 0 ? ` Đồ trong túi chó không mang hết được, mất: ${lost.join(', ')}.` : d.bag.length > 0 ? ' Đồ trong túi chó đã trả lại vào túi bạn.' : ''}`);
      playHurt();
      removeDogMesh(d.id);
      dogs.splice(i, 1);
      dogVersion++;
      if (activeDog === d) {
        activeDog = null;
        closeAllModals();
      }
      syncHud(); saveGame(true);
      continue;
    }
    const m = dogMeshes.get(d.id);
    if (m) {
      const moving = Math.hypot(d.vx, d.vz) > 0.1;
      const bob = moving ? Math.abs(Math.sin(elapsed * 8 + d.phase)) * 0.06 : 0;
      m.position.set(d.x, bob, d.z);
      if (moving) m.rotation.y = Math.atan2(d.vx, d.vz);
      const ring = m.userData.ring as THREE.Mesh | undefined;
      if (ring) ring.visible = d.tamed;
    }
  }
}

// --- Dog modal ---------------------------------------------------------------
let activeDog: DogState | null = null;

function openDogModal(d: DogState): void {
  activeDog = d;
  closeAllModals();
  modalDog.style.display = 'flex';
  renderDogModal();
}

function renderDogModal(): void {
  const d = activeDog;
  if (!d) return;
  document.getElementById('dog-title')!.textContent = `🐕 ${d.name} — Chó đồng hành`;
  const w = dogBagWeightKg3D(d.bag, (id) => ITEMS[id]?.weight ?? 0.2);
  document.getElementById('dog-sub')!.textContent =
    `Máu ${d.hp}/${DOG3D.hpMax} · Đói ${Math.round(d.hunger)}/100${d.hunger <= 24 ? ' — SẮP ĐÓI, cho ăn Thịt tươi kẻo nó bỏ đi!' : ''} · Túi ${w.toFixed(1)}/${DOG3D.bagCapKg} kg · Sủa báo zombie trong ${DOG3D.barkRadius}m (kéo zombie trong ${DOG3D.barkPullRadius}m tới) · Đói −${DOG3D.hungerPerHour}/giờ`;
  const feedBtn = document.getElementById('btn-dog-feed') as HTMLButtonElement;
  feedBtn.disabled = countItem('raw_meat') <= 0;
  feedBtn.textContent = `🍖 Cho ăn Thịt tươi (+${DOG3D.hungerFeedRestore} Đói) — có ${countItem('raw_meat')}`;
  const playerList = document.getElementById('dog-player-list')!;
  playerList.innerHTML = inventory.length === 0
    ? '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Túi bạn đang trống.</div>'
    : inventory.map((st) => {
      const it = ITEMS[st.id];
      const fits = w + (it?.weight ?? 0.2) <= DOG3D.bagCapKg + 1e-9;
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #22303f;"><span>${it?.name ?? st.id} ×${st.qty} (${(it?.weight ?? 0.2).toFixed(1)} kg/cái)</span><button class="sm-btn" data-dog-give="${st.id}" ${fits ? '' : 'disabled'}>Gửi</button></div>`;
    }).join('');
  const bagList = document.getElementById('dog-bag-list')!;
  bagList.innerHTML = d.bag.length === 0
    ? '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Túi chó đang trống.</div>'
    : d.bag.map((st) => {
      const it = ITEMS[st.id];
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #22303f;"><span>${it?.name ?? st.id} ×${st.qty}</span><button class="sm-btn" data-dog-take="${st.id}">Lấy</button></div>`;
    }).join('');
}

/** Dog modal buttons (one delegated listener — the lists re-render
 *  on every change, so per-button wiring would go stale). */
modalDog.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  const d = activeDog;
  if (!t || !d || !d.alive) return;
  const weightOf = (id: string): number => ITEMS[id]?.weight ?? 0.2;
  if (t.id === 'btn-dog-feed') {
    if (countItem('raw_meat') <= 0) {
      showToast('🐕 Không còn Thịt tươi để cho ăn!');
      return;
    }
    removeItem('raw_meat', 1);
    feedTamedDog3D(d);
    playLootChime();
    showToast(`🍖 ${d.name} ăn thịt (+${DOG3D.hungerFeedRestore} Đói → ${Math.round(d.hunger)}/100).`);
    renderDogModal();
    syncHud(); saveGame(true);
    return;
  }
  if (t.id === 'btn-dog-release') {
    // Trả đồ về túi bạn trước — túi bạn không đủ chỗ thì KHÔNG thả
    // (không mất đồ lặng lẽ).
    const bagW = dogBagWeightKg3D(d.bag, weightOf);
    if (totalWeight() + bagW > state.maxWeight + 0.01) {
      showToast(`⚠️ Túi bạn không đủ chỗ chứa đồ của ${d.name} (${bagW.toFixed(1)} kg) — lấy bớt đồ khỏi túi chó trước đã!`);
      return;
    }
    for (const st of [...d.bag]) addItem(st.id, st.qty);
    releaseDog3D(d);
    dogVersion++;
    closeAllModals();
    activeDog = null;
    refreshDogMeshes();
    playLootChime();
    showToast(`🚶 Đã thả ${d.name} về hoang dã — nó ở lại quận này, cho ăn lại được.`);
    syncHud(); saveGame(true);
    return;
  }
  const give = t.getAttribute('data-dog-give');
  const take = t.getAttribute('data-dog-take');
  if (give) {
    if (countItem(give) <= 0) return;
    if (!dogBagAdd3D(d.bag, give, 1, weightOf)) {
      showToast(`⚠️ Túi ${d.name} đầy (${DOG3D.bagCapKg} kg) — không gửi thêm được!`);
      return;
    }
    removeItem(give, 1);
    renderDogModal();
    syncHud(); saveGame(true);
    return;
  }
  if (take) {
    const n = dogBagRemove3D(d.bag, take, 1);
    if (n <= 0) return;
    if (!addItem(take, n)) {
      // Túi bạn đầy (addItem đã toast) — trả lại vào túi chó.
      dogBagAdd3D(d.bag, take, n, weightOf);
      return;
    }
    renderDogModal();
    syncHud(); saveGame(true);
  }
});

/** Trap [E] action. Returns true when a trap was in reach (the
 *  action ran) or a held trap was placed; false when there is no
 *  trap business here (caller falls through to farming). */
function tryTrapInteract(): boolean {
  if (!currentMap || state.dead || drivingVehicle) return false;
  const t = nearestTrap();
  // A container or door in reach claims [E] first (the prompt chain
  // shows those over the trap prompt, so [E] must agree — a trap
  // next to a house door is collected once you step away from it).
  if (t && (findNearestIndoorContainer() || findNearestDoor(currentMap))) return false;
  if (t) {
    checkTrapOnApproach(t);
    if (t.caught) {
      const animal = trapAnimalById3D(t.caught);
      const gives: [string, number][] = [[ 'raw_meat', animal.meat ]];
      if (t.caught === 'rabbit') gives.push(['rabbit_pelt', 1]);
      if (t.caught === 'bird') gives.push(['feather', 2]);
      // Check the whole yield fits BEFORE adding anything — a
      // partial add would dupe meat if the player re-presses [E].
      const yieldWeight = gives.reduce((s, [id, qty]) => s + (ITEMS[id]?.weight ?? 0.2) * qty, 0);
      if (totalWeight() + yieldWeight > state.maxWeight + 0.01) {
        showToast('⚠️ Túi quá nặng — không thu hoạch được, dọn chỗ rồi bấm [E] lại!');
        return true;
      }
      for (const [id, qty] of gives) addItem(id, qty);
      t.caught = null;
      addXp('survival', TRAPS3D.xpPerCatch);
      playLootChime();
      const yieldText = gives.map(([id, qty]) => `+${qty} ${ITEMS[id].name}`).join(' ');
      if (trapBreaksAfterCatch3D(Math.random)) {
        forageTraps.splice(forageTraps.indexOf(t), 1);
        showToast(`🪤 Thu hoạch ${yieldText} — bẫy đã hỏng sau khi dính!`);
      } else {
        showToast(`🪤 Thu hoạch ${yieldText}! Bẫy còn dùng được — đặt mồi [E] để bẫy tiếp.`);
      }
      trapVersion++;
      refreshTrapVisuals();
      syncHud(); saveGame(true);
      return true;
    }
    if (!t.bait) {
      // Bait it (worm first — best bait), else pick it back up.
      if (countItem('worm') > 0) {
        removeItem('worm', 1);
        t.bait = 'worm';
        trapVersion++;
        refreshTrapVisuals();
        showToast(`🪤 Đã đặt mồi Giun (+${Math.round(TRAPS3D.wormBonus * 100)}% dính) — kiểm tra lại ngày mai!`);
        syncHud(); saveGame(true);
        return true;
      }
      if (countItem('berries') > 0) {
        removeItem('berries', 1);
        t.bait = 'berries';
        trapVersion++;
        refreshTrapVisuals();
        showToast(`🪤 Đã đặt mồi Quả dại (+${Math.round(TRAPS3D.berriesBonus * 100)}% dính) — kiểm tra lại ngày mai!`);
        syncHud(); saveGame(true);
        return true;
      }
      if (addItem(TRAP_KIND_ITEM_3D[t.kind], 1)) {
        forageTraps.splice(forageTraps.indexOf(t), 1);
        trapVersion++;
        refreshTrapVisuals();
        showToast(`🪤 Đã nhặt lại ${TRAP_KIND_NAME_3D[t.kind]} (chưa có mồi — cần Giun/Quả dại để đặt mồi).`);
        syncHud(); saveGame(true);
      }
      return true;
    }
    const chance = trapCatchChance3D(effSurvivalLevel(), t.siteBonus ?? 0, trapBaitBonus3D(t.bait), trapSite(t).animalBonus);
    showToast(`🪤 ${TRAP_KIND_NAME_3D[t.kind]} đã có mồi (${t.bait === 'worm' ? 'Giun' : 'Quả dại'}) — tỉ lệ dính ${Math.round(chance * 100)}%/ngày, kiểm tra lại ngày mai.`);
    return true;
  }
  // Place a held trap (snare first) on forage ground only — traps
  // belong in grass/woods, and gating on park/grass keeps a held
  // trap from stealing [E] off doors, containers and portals in town.
  const kind: TrapKind3D | null = countItem('trap_snare') > 0 ? 'snare' : countItem('trap_bird') > 0 ? 'bird' : null;
  if (!kind) return false;
  const spot = farmDigSpot();
  if (!isOnForageGround(spot.x, spot.z)) return false;
  const chk = canPlaceTrapAt3D(spot.x, spot.z, trapWorld(), forageTraps.length);
  if (!chk.ok) { showToast(`🪤 ${chk.reason}`); return true; }
  removeItem(TRAP_KIND_ITEM_3D[kind], 1);
  const trap = newTrap3D(nextTrapId++, spot.x, spot.z, kind, state.day, state.zoneSlug, trapSiteBonusAt(spot.x, spot.z));
  forageTraps.push(trap);
  trapVersion++;
  refreshTrapVisuals();
  addXp('survival', TRAPS3D.xpPerPlace);
  playLootChime();
  showToast(`🪤 Đã đặt ${TRAP_KIND_NAME_3D[kind]} (${forageTraps.length}/${TRAPS3D.maxTraps})! Đặt mồi [E] (Giun/Quả dại) để bắt đầu bẫy.`);
  syncHud(); saveGame(true);
  return true;
}

/** Rain barrel [E] action (loop6-rainbarrel). Returns true when a
 *  barrel was in reach (the action ran) or a held barrel was placed;
 *  false when there is no barrel business here (caller falls through
 *  to farming). Near a barrel: water a thirsty planted plot first
 *  (10 units = +50 soil water, same as 1 bottle), else drink
 *  straight from the barrel (10 units = 1 bottle: +45 Khát, +25 Thể
 *  lực — rain water is clean in 3D, see rainbarrel3d.ts). Holding a
 *  crafted barrel places it here — outdoors only, so [E] never
 *  plants a useless indoor barrel. */
function tryBarrelInteract(): boolean {
  if (!currentMap || state.dead || drivingVehicle) return false;
  const b = nearestBarrel();
  // A container or door in reach claims [E] first (the prompt chain
  // shows those over the barrel prompt, so [E] must agree — a barrel
  // next to a house door is used once you step away from it).
  if (b && (findNearestIndoorContainer() || findNearestDoor(currentMap))) return false;
  if (b) {
    const p = nearestPlot(2.8);
    const plotThirsty = !!p && !!p.crop && !p.dead && !isMature3D(p) && p.water < 100;
    if (plotThirsty && b.water >= RAINBARREL3D.unitsPerBottle) {
      const w = waterPlotFromBarrel(b, p);
      farmVersion++;
      barrelVersion++;
      refreshPlotMeshes();
      refreshBarrelVisuals();
      addXp('survival', 5);
      showToast(`💧 Đã tưới luống ${CROPS3D[p.crop!].name} từ thùng mưa (nước ${Math.round(w)}% · thùng còn ${Math.floor(b.water)} đơn vị)`);
      syncHud(); saveGame(true);
      return true;
    }
    if (b.water > 0) {
      const d = drinkFromBarrel(b);
      state.water = Math.min(100, state.water + d.thirst);
      state.stamina = Math.min(100, state.stamina + d.stamina);
      barrelVersion++;
      refreshBarrelVisuals();
      completeTut(2);
      playLootChime();
      showToast(`💧 Uống nước mưa từ thùng (+${d.thirst} Khát${d.taken < RAINBARREL3D.unitsPerBottle ? ` — thùng chỉ còn ${d.taken} đơn vị, đã uống hết` : ''} · thùng còn ${Math.floor(b.water)} đơn vị)`);
      syncHud(); saveGame(true);
      return true;
    }
    showToast('🛢️ Thùng đang trống — chờ trời mưa mới có nước!');
    return true;
  }
  // Place a held barrel (outdoors only — the placement check
  // refuses indoor spots, so a crafted barrel never becomes a
  // decoration that can never fill).
  if (countItem('rain_barrel') <= 0) return false;
  const spot = farmDigSpot();
  const chk = canPlaceBarrelAt3D(spot.x, spot.z, barrelWorld());
  if (!chk.ok) { showToast(`🛢️ ${chk.reason}`); return true; }
  removeItem('rain_barrel', 1);
  rainBarrels.push(newRainBarrel3D(spot.x, spot.z, state.zoneSlug));
  barrelVersion++;
  refreshBarrelVisuals();
  addXp('survival', 10);
  playLootChime();
  showToast('🛢️ Đã đặt Thùng chứa nước mưa! Trời mưa sẽ tự đầy (tối đa 100 đơn vị = 10 chai) — đứng gần bấm [E] để uống hoặc tưới luống.');
  syncHud(); saveGame(true);
  return true;
}

// --- [E] interact wrappers (S4) -------------------------------------------
// tryInteractE cũ là 1 hàm ~215 dòng chứa toàn bộ chuỗi ưu tiên +
// logic inline của từng bước. S4 tách mỗi bước thành 1 hàm try*
// trả về boolean (true = đã xử lý phím) để registry gọi — logic
// giữ nguyên từng điều kiện và side effect, chỉ bọc lại, CHƯA di
// dời ra module (S5/S6 mới làm việc đó). Thứ tự ưu tiên sống
// trong registerAllInteracts() bên dưới; prompt + handler dùng
// chung 1 lần resolve qua interact3d.ts.

/** [E] thương nhân lang thang — BƯỚC ĐẦU TIÊN trong handler
 *  (prompt nổi cũng hiện trader trước NPC; handler + prompt dùng
 *  chung thứ tự này — xem skill interaction_key_fallthrough). */
function tryTraderInteract(): boolean {
  if (traderAnchor && Math.hypot(traderAnchor.x - player.x, traderAnchor.z - player.z) < TRADER3D.reach) {
    openTraderModal();
    return true;
  }
  return false;
}

/** [E] người nhờ giúp qua đài — BƯỚC NGAY SAU thương nhân (cùng
 *  họ điểm hẹn ngoài trời). Đủ đồ thì giao + nhận thưởng, thiếu
 *  thì từ chối — xem deliverQuestAtSpot. */
function tryQuestInteract(): boolean {
  if (questAnchor && quest.status === 'open' && Math.hypot(questAnchor.x - player.x, questAnchor.z - player.z) < QUEST3D.reach) {
    deliverQuestAtSpot();
    return true;
  }
  return false;
}

/** [E] điểm hẹn trực thăng Sân ga Hà Nội — BƯỚC NGAY SAU nhiệm vụ
 *  radio (cùng họ điểm hẹn ngoài trời). Đã bàn giao + trong khung
 *  14:00–15:00 ngày bay thì [E] lên máy bay = THẮNG; đủ hành trang
 *  thì [E] bàn giao; còn lại chỉ báo trạng thái (không trừ gì). */
function tryEscapeInteract(): boolean {
  if (escapeAnchor && (escape.status === 'ready' || escape.status === 'wait')
    && Math.hypot(escapeAnchor.x - player.x, escapeAnchor.z - player.z) < ESCAPE3D.reach) {
    if (escape.status === 'wait') boardEscapeHelicopter();
    else handInEscapeAtSpot();
    return true;
  }
  return false;
}

/** [E] Recruit NPC: chưa chiêu mộ thì [E] chiêu mộ (như cũ); đã
 *  chiêu mộ thì [E] mở modal trao đổi đồ (loop5-barter). NPC bị từ
 *  chối vì ép giá thì chỉ hiện toast, không mở modal. */
function tryNpcInteract(): boolean {
  for (let ni = 0; ni < worldMgr.npcs.length; ni++) {
    const n = worldMgr.npcs[ni];
    if (Math.hypot(n.x - player.x, n.z - player.z) >= BARTER3D.interactReach) continue;
    if (!n.recruited) {
      n.recruited = true; playLootChime();
      showToast(`🤝 Đã chiêu mộ ${n.name}!`); syncHud(); return true;
    }
    const bs = npcBarter[ni];
    if (bs && isNpcRefusing(bs, state.day)) {
      showToast(`😤 ${n.name} vẫn giận vụ ép giá hôm trước — quay lại ngày ${bs.refusedUntilDay + 1} nhé.`);
      return true;
    }
    openBarterModal(ni);
    return true;
  }
  return false;
}

/** [E] Explore 2026 Civil Defense Bunker — khám phá hầm trú, +1
 *  huyết thanh (tối đa 3) + đạn/thuốc/sách; hầm đầu tiên còn có
 *  1 radio cầm tay + 2 pin AA. */
function tryBunkerInteract(): boolean {
  for (const bk of worldMgr.bunkers) {
    if (!bk.looted && Math.hypot(bk.x - player.x, bk.z - player.z) < 4.5) {
      bk.looted = true; deep.serum = Math.min(3, deep.serum + 1);
      addItem('ammo9', 15); addItem('antibiotic', 1); addItem('skill_book', 1);
      // loop2-radio: hầm trú đầu tiên khám phá còn có 1 radio cầm
      // tay + 2 pin AA (radio cố định thứ hai, ngoài đồn công an).
      if (!radio.bunkerTaken) {
        radio.bunkerTaken = true;
        if (countItem('radio') <= 0) addItem('radio', 1);
        addItem('battery', 2);
        showToast('📻 Trong hầm còn 1 Radio cầm tay + 2 Pin AA!');
      }
      playLootChime();
      showToast(deep.serum >= 3 ? '🏆 ĐỦ 3/3 HUYẾT THANH KNOX-26! Đã cứu Hà Nội 2026!' : `🧪 ${bk.name}: +1 Huyết thanh (${deep.serum}/3)`);
      syncHud(); saveGame(true); return true;
    }
  }
  return false;
}

/** [E] radio cố định trên bàn đồn công an gần nhất (loop2-radio). */
function tryPoliceRadioInteract(): boolean {
  if (policeRadioSpot && !radio.policeTaken && Math.hypot(policeRadioSpot.x - player.x, policeRadioSpot.z - player.z) < 4.5) {
    radio.policeTaken = true;
    addItem('radio', 1); addItem('battery', 2);
    playLootChime();
    showToast('📻 Nhặt được Radio cầm tay + 2 Pin AA! Mở túi [I], dùng radio để bật nghe đài Knox.');
    syncHud(); saveGame(true); return true;
  }
  return false;
}

/** [E] Zone Portal — chuyển quận (lưu game trước khi load quận
 *  mới, kẻo mất trạng thái quận cũ). */
function tryPortalInteract(): boolean {
  for (const p of fxMgr.portals) {
    if (Math.hypot(p.x - player.x, p.z - player.z) < 5.5) {
      saveGame(true); showToast(`🚦 Chuyển sang ${p.label}...`);
      loadZone(p.slug, null, true); return true;
    }
  }
  return false;
}

/** [E] máy phát gần nhất: có Can xăng + chưa đầy thì châm xăng;
 *  không thì báo mức xăng / thời gian chạy còn lại. */
function tryGeneratorInteract(): boolean {
  const nearGen = fxMgr.generators.find((g) => Math.hypot(g.x - player.x, g.z - player.z) < GENERATOR3D.interactReach);
  if (!nearGen) return false;
  const f = nearGen.fuel;
  if (countItem('fuel') > 0 && f.fuel < GENERATOR3D.fuelMax) {
    removeItem('fuel', 1);
    const added = refuelWithCan(f);
    fxMgr.applyGeneratorVisual(nearGen);
    playLootChime();
    showToast(`⛽ Đã châm xăng máy phát (+${added}% → ${Math.round(f.fuel)}%, chạy ~${hoursLeft(f).toFixed(1)} giờ)`);
    syncHud(); saveGame(true); return true;
  }
  if (!f.running) showToast('⚡ Máy phát đã hết xăng! Cần Can xăng để châm lại.');
  else if (f.fuel >= GENERATOR3D.fuelMax) showToast('⚡ Máy phát đã đầy xăng (100%) — đang chạy.');
  else showToast(`⚡ Máy phát đang chạy — Xăng ${Math.round(f.fuel)}% (~${hoursLeft(f).toFixed(1)} giờ nữa)${countItem('fuel') > 0 ? '' : ' · Cần Can xăng để châm'}`);
  return true;
}

/** [E] lửa trại đã đặt gần nhất (loop8-e-priority): có xăng/vải
 *  thì châm thêm; không thì báo thời gian cháy còn lại / đã tắt.
 *  Lửa đặt sẵn thắng các hành động địa hình (nông trại/hái lượm/
 *  câu cá) nhưng thua mọi vật đặt sẵn + xe phía trên. */
function tryCampfireInteract(): boolean {
  const nearFire = campfiresHere().find((f) => Math.hypot(f.x - player.x, f.z - player.z) < CAMPFIRE3D.cookReach);
  if (!nearFire) return false;
  if (countItem('fuel') > 0 && nearFire.fuel < CAMPFIRE3D.fuelMax) {
    removeItem('fuel', 1);
    const added = refuelCampfire3D(nearFire);
    playLootChime();
    showToast(`⛽ Đã châm xăng lửa trại (+${added}% → ${Math.round(nearFire.fuel)}%, cháy ~${campfireHoursLeft3D(nearFire).toFixed(1)} giờ nữa)`);
    syncHud(); saveGame(true); return true;
  }
  if (countItem('cloth') > 0 && nearFire.fuel < CAMPFIRE3D.fuelMax) {
    removeItem('cloth', 1);
    const added = refuelCampfire3D(nearFire, CAMPFIRE3D.clothFuel);
    playLootChime();
    showToast(`🧵 Đã thêm vải làm mồi (+${added}% → ${Math.round(nearFire.fuel)}%, cháy ~${campfireHoursLeft3D(nearFire).toFixed(1)} giờ nữa)`);
    syncHud(); saveGame(true); return true;
  }
  if (nearFire.fuel <= 0) showToast('🔥 Lửa đã tắt! Cần Can xăng hoặc Vải để nhóm lại.');
  else showToast(`🔥 Lửa trại đang cháy — còn ~${campfireHoursLeft3D(nearFire).toFixed(1)} giờ${countItem('fuel') > 0 || countItem('cloth') > 0 ? ' · [E] châm thêm' : ' · Cần Can xăng/Vải để châm thêm'} · [K] nấu ăn`);
  return true;
}

/** [E] thu cần câu đang quăng (line đã ra) — hủy câu, không mất
 *  mồi (mồi đã mất lúc quăng, xem tryFish). */
function tryReelInteract(): boolean {
  if (!fishing) return false;
  fishing = null; showToast('🎣 Thôi câu cá.'); syncHud(); return true;
}

/** [E] xe gần nhất (loop2-vehicles): xe không chìa thì [E] kích
 *  điện (thất bại gây tiếng động kéo zombie tới); xe có chìa / đã
 *  kích điện thì mở menu xe — sửa xe, mở cốp, hút xăng. */
function tryVehicleInteract(): boolean {
  if (drivingVehicle) return false;
  const nearVeh = vehicleMgr.findNearest(player.x, player.z, 4.2);
  if (!nearVeh) return false;
  if (needsHotwire(nearVeh)) { tryHotwire(nearVeh); return true; }
  openVehicleModal(nearVeh);
  return true;
}

/** Ctx cho registry [E] (S4): chụp vị trí/tầng/ngày/giờ/trạng
 *  thái câu lúc resolve — resolve và act dùng CHUNG 1 ctx trong
 *  1 lần bấm E / 1 frame prompt. */
function buildInteractCtx(): InteractCtx {
  return {
    px: player.x,
    pz: player.z,
    floor: playerFloor,
    day: state.day,
    gameMinutes: state.gameMinutes,
    nowMs: Date.now(),
    fishing,
    shiftHeld: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    countItem: (id) => countItem(id),
  };
}

// --- Bảng 25 entry [E] (S4) -------------------------------------------------
// Thứ tự THẬT xác nhận trên master f13f6cc (đọc tryInteractE cũ +
// chuỗi prompt cũ): priority = vị trí thật × 10. Corpse (slot 11)
// và alarm (slot 12) KHÔNG ở 110/120: trong handler chúng đứng
// SAU hái lượm 9b và TRƯỚC quăng cần 10, nên priority là 96/97.
// (Prompt cũ xếp xác/báo động TRƯỚC bẫy/thùng/nông trại —
// trong khi handler xếp chúng SAU các bước đó: prompt cũ
// NÓI DỐI về [E] khi đứng cạnh cả xác lẫn bẫy/luống.
// Registry lấy handler làm chuẩn nên prompt giờ khớp [E].)
// Band container/door (40–50, tieBreak 'nearest'): luật doorFirst
// trong interact3d.ts — cửa gần nhất thắng, không thì tủ, không
// thì thùng, không thì cửa (giữ đúng hành vi loop7-build).
// Entry chỉ BỌC các hàm try* cũ — logic vẫn ở main3d.ts, S5/S6
// mới di dời từng entry ra module của nó.
function registerAllInteracts(): void {
  // 0) loop5-trader: thương nhân lang thang — BƯỚC ĐẦU TIÊN.
  registerInteract({
    id: 'trader', priority: 0, group: 'outdoor-spot', radius: TRADER3D.reach,
    find: (ctx) => {
      if (!traderAnchor) return null;
      const d = Math.hypot(traderAnchor.x - ctx.px, traderAnchor.z - ctx.pz);
      return d < TRADER3D.reach ? { id: 'trader', dist: d, data: traderAnchor } : null;
    },
    prompt: () => (traderAnchor ? `💰 [E] Giao dịch với ${traderAnchor.traderName} (${traderAnchor.label})` : null),
    canAct: () => true,
    act: () => { tryTraderInteract(); },
  });
  // 0b) loop6-radioquest: người nhờ giúp qua đài — NGAY SAU thương nhân.
  registerInteract({
    id: 'radioquest', priority: 5, group: 'outdoor-spot', radius: QUEST3D.reach,
    find: (ctx) => {
      if (!questAnchor || quest.status !== 'open') return null;
      const d = Math.hypot(questAnchor.x - ctx.px, questAnchor.z - ctx.pz);
      return d < QUEST3D.reach ? { id: 'radioquest', dist: d, data: questAnchor } : null;
    },
    prompt: () => (questAnchor
      ? `📻 [E] Giao ${quest.qty}× ${ITEMS[quest.itemId]?.name ?? quest.itemId} cho ${questGiverName(quest.spotIdx)} (${questSpotLabel(quest.spotIdx)}) — có ${countItem(quest.itemId)}/${quest.qty} · hạn ngày ${quest.deadlineDay}`
      : null),
    canAct: () => true,
    act: () => { tryQuestInteract(); },
  });
  // 0c) loop9-escape: điểm hẹn trực thăng Sân ga Hà Nội — NGAY SAU nhiệm vụ radio.
  registerInteract({
    id: 'escape', priority: 6, group: 'outdoor-spot', radius: ESCAPE3D.reach,
    find: (ctx) => {
      if (!escapeAnchor || (escape.status !== 'ready' && escape.status !== 'wait')) return null;
      const d = Math.hypot(escapeAnchor.x - ctx.px, escapeAnchor.z - ctx.pz);
      return d < ESCAPE3D.reach ? { id: 'escape', dist: d, data: escapeAnchor } : null;
    },
    prompt: () => {
      if (!escapeAnchor) return null;
      if (escape.status === 'wait') {
        return (isFlightDay(state.day) && Math.floor(state.gameMinutes / 60) >= ESCAPE3D.flightHour && Math.floor(state.gameMinutes / 60) < ESCAPE3D.flightHour + 1
          ? '🚁 [E] LÊN TRỰC THĂNG — THOÁT KHỎI HÀ NỘI!'
          : `🚁 Điểm hẹn trực thăng — chuyến sau ngày ${nextFlightDay(state.day, Math.floor(state.gameMinutes / 60))} lúc 14:00 (lên máy bay trước 15:00)`);
      }
      return `🚁 [E] Bàn giao hành trang cho đoàn cứu hộ (${checklistStatus((id) => countItem(id)).filter((l) => l.ok).length}/${ESCAPE_CHECKLIST.length} món đủ)`;
    },
    canAct: () => true,
    act: () => { tryEscapeInteract(); },
  });
  // 1) Recruit NPC: chưa chiêu mộ thì chiêu mộ, đã chiêu mộ thì mở modal trao đổi đồ.
  registerInteract({
    id: 'npc', priority: 10, group: 'companion', radius: BARTER3D.interactReach,
    find: (ctx) => {
      const n = worldMgr.npcs.find((nn) => Math.hypot(nn.x - ctx.px, nn.z - ctx.pz) < BARTER3D.interactReach);
      if (!n) return null;
      return { id: `npc:${worldMgr.npcs.indexOf(n)}`, dist: Math.hypot(n.x - ctx.px, n.z - ctx.pz), data: n };
    },
    prompt: () => {
      const nearNpc = worldMgr.npcs.find((nn) => Math.hypot(nn.x - player.x, nn.z - player.z) < BARTER3D.interactReach);
      if (!nearNpc) return null;
      const ni = worldMgr.npcs.indexOf(nearNpc);
      const bs = npcBarter[ni];
      return nearNpc.recruited
        ? (bs && isNpcRefusing(bs, state.day)
          ? `😤 ${nearNpc.name} đang từ chối đổi đồ (ép giá) — quay lại ngày ${bs.refusedUntilDay + 1}`
          : `🤝 [E] Trao đổi với ${nearNpc.name}${bs ? ` (Tin cậy ${bs.trust})` : ''}`)
        : `🤝 [E] Chiêu mộ ${nearNpc.name}`;
    },
    canAct: () => true,
    act: () => { tryNpcInteract(); },
  });
  // 1b) loop10-dog: chó đồng hành — NGAY SAU NPC (cùng họ đồng hành).
  registerInteract({
    id: 'dog', priority: 15, group: 'companion', radius: DOG3D.interactReach,
    find: (ctx) => {
      const d = nearestDog();
      if (!d) return null;
      return { id: `dog:${d.id}`, dist: Math.hypot(d.x - ctx.px, d.z - ctx.pz), data: d };
    },
    prompt: () => {
      const nearDog = nearestDog();
      if (!nearDog) return null;
      return nearDog.tamed
        ? `🐕 [E] ${nearDog.name} (Máu ${nearDog.hp}/${DOG3D.hpMax} · Đói ${Math.round(nearDog.hunger)} · Túi ${dogBagWeightKg3D(nearDog.bag, (id) => ITEMS[id]?.weight ?? 0.2).toFixed(1)}/${DOG3D.bagCapKg} kg)`
        : countItem('raw_meat') > 0
          ? `🐕 [E] Cho ${nearDog.name} ăn Thịt tươi để thuần hóa (${nearDog.feeds}/${DOG3D.maxFeeds} lần · tỉ lệ ${Math.round(tameChance3D(nearDog.feeds + 1) * 100)}%)`
          : `🐕 Chó hoang ${nearDog.name} — cần Thịt tươi để thuần hóa (30% lần đầu, +20%/lần)`;
    },
    canAct: () => true,
    act: () => { tryDogInteract(); },
  });
  // 2) Explore 2026 Civil Defense Bunker — hầm trú, +1 huyết thanh.
  registerInteract({
    id: 'bunker', priority: 20, group: 'shelter', radius: 4.5,
    find: (ctx) => {
      const b = worldMgr.bunkers.find((bb) => !bb.looted && Math.hypot(bb.x - ctx.px, bb.z - ctx.pz) < 4.5);
      if (!b) return null;
      return { id: `bunker:${b.name}`, dist: Math.hypot(b.x - ctx.px, b.z - ctx.pz), data: b };
    },
    prompt: () => {
      const nearBk = worldMgr.bunkers.find((bb) => !bb.looted && Math.hypot(bb.x - player.x, bb.z - player.z) < 4.5);
      return nearBk ? `🧪 [E] Khám phá ${nearBk.name}` : null;
    },
    canAct: () => true,
    act: () => { tryBunkerInteract(); },
  });
  // 2b) loop2-radio: radio cố định trên bàn đồn công an gần nhất.
  registerInteract({
    id: 'police-radio', priority: 25, group: 'shelter', radius: 4.5,
    find: (ctx) => {
      if (!policeRadioSpot || radio.policeTaken) return null;
      const d = Math.hypot(policeRadioSpot.x - ctx.px, policeRadioSpot.z - ctx.pz);
      return d < 4.5 ? { id: 'police-radio', dist: d, data: policeRadioSpot } : null;
    },
    prompt: () => (policeRadioSpot ? `📻 [E] Lấy Radio cầm tay (trên bàn ${policeRadioSpot.name})` : null),
    canAct: () => true,
    act: () => { tryPoliceRadioInteract(); },
  });
  // 3) Zone Portal — cổng chuyển quận.
  registerInteract({
    id: 'portal', priority: 30, group: 'outdoor-spot', radius: 5.5,
    find: (ctx) => {
      const p = fxMgr.portals.find((pp) => Math.hypot(pp.x - ctx.px, pp.z - ctx.pz) < 5.5);
      if (!p) return null;
      return { id: `portal:${p.slug}`, dist: Math.hypot(p.x - ctx.px, p.z - ctx.pz), data: p };
    },
    prompt: () => {
      const nearP = fxMgr.portals.find((pp) => Math.hypot(pp.x - player.x, pp.z - player.z) < 5.5);
      return nearP ? `🚦 [E] ${nearP.label}` : null;
    },
    canAct: () => true,
    act: () => { tryPortalInteract(); },
  });
  // 3b) Generator: [E] near it refuels with a Can xăng, or reports
  // its level / remaining runtime when no can is spent.
  registerInteract({
    id: 'generator', priority: 35, group: 'placed', radius: GENERATOR3D.interactReach,
    find: (ctx) => {
      const g = fxMgr.generators.find((gg) => Math.hypot(gg.x - ctx.px, gg.z - ctx.pz) < GENERATOR3D.interactReach);
      if (!g) return null;
      return { id: `generator:${g.x},${g.z}`, dist: Math.hypot(g.x - ctx.px, g.z - ctx.pz), data: g };
    },
    prompt: () => {
      const nearG = fxMgr.generators.find((gg) => Math.hypot(gg.x - player.x, gg.z - player.z) < GENERATOR3D.interactReach);
      if (!nearG) return null;
      return nearG.fuel.running
        ? `⚡ [E] Máy phát (Xăng ${Math.round(nearG.fuel.fuel)}% · ~${hoursLeft(nearG.fuel).toFixed(1)} giờ)${countItem('fuel') > 0 ? ' · Châm xăng' : ''}`
        : '⚡ [E] Máy phát hết xăng — châm Can xăng';
    },
    canAct: () => true,
    act: () => { tryGeneratorInteract(); },
  });
  // 4) Open indoor furniture container modal (exact 2D looting flow!)
  // loop7-build: vật GẦN NHẤT thắng — tủ KHÔNG còn luôn thắng cửa
  // (bug kiểm mắt đợt 4: từ trong nhà prompt tủ luôn thắng prompt
  // cửa nên không đóng cửa bằng [E] được). Đứng sát cửa hơn tủ
  // (cửa trong tầm tay trực tiếp) thì [E] đóng/mở cửa; đứng sát tủ
  // hơn thì tủ thắng. So bằng khoảng cách thật (nearestWins) và
  // prompt chain dùng cùng công thức nên hai bên không bao giờ lệch
  // nhau (bẫy đợt 6). Band container/door xem pickBandWinner.
  registerInteract({
    id: 'container', priority: 40, group: 'container', radius: 2.8, tieBreak: 'nearest',
    find: () => {
      const f = findNearestIndoorContainer();
      if (!f) return null;
      return { id: `container:${f.bIdx}:${f.fIdx}`, dist: f.d, data: f };
    },
    prompt: () => {
      const nearF = findNearestIndoorContainer();
      if (!nearF) return null;
      // loop5-lootrespawn: a looted container shows its refill
      // countdown in the prompt instead of a bare "loot" hint —
      // unless it still holds leftovers (half-looted), which stay
      // lootable until the 7 days are up and the refill replaces them.
      const fKey = containerKeyForFloor(state.zoneSlug, nearF.bIdx, nearF.fIdx, playerFloor);
      const hasLeftovers = (containerLootCache.get(fKey)?.length ?? 0) > 0;
      const st = containerLootStatus(lootedContainers.get(fKey) ?? null, state.day);
      return !hasLeftovers && st.state === 'waiting'
        ? `📦 ${nearF.label} (trống — loot hồi sau ${st.daysLeft} ngày)`
        : `📦 [E] Lục ${nearF.label}`;
    },
    canAct: () => true,
    act: () => {
      const furn = findNearestIndoorContainer();
      if (!furn) return;
      openLootModal(containerKeyForFloor(state.zoneSlug, furn.bIdx, furn.fIdx, playerFloor), furn.label, furn.lootKind, furn.bIdx, furn.fIdx);
    },
  });
  // 4b) loop5-supplydrop: thùng tiếp tế trực thăng — NGAY SAU tủ
  // (cùng họ container, loot 1 lần như mở tủ). Loot đã roll lúc
  // thả, nằm trên crate: mở modal với presetLoot là crate.loot.
  registerInteract({
    id: 'supply-crate', priority: 45, group: 'container', radius: SUPPLYDROP3D.interactReach, tieBreak: 'nearest',
    find: (ctx) => {
      const c = nearestSupplyDrop();
      if (!c) return null;
      return { id: `crate:${c.id}`, dist: Math.hypot(c.x - ctx.px, c.z - ctx.pz), data: c };
    },
    prompt: () => {
      const nearC = nearestSupplyDrop();
      return nearC ? `📦 [E] Mở thùng tiếp tế trực thăng (${nearC.area})` : null;
    },
    canAct: () => true,
    act: () => {
      const nearCrate = nearestSupplyDrop();
      if (!nearCrate) return;
      openLootModal(`supplydrop:${nearCrate.id}`, `Thùng tiếp tế trực thăng (${nearCrate.area})`, 'supplydrop', undefined, undefined, nearCrate.loot);
    },
  });
  // 5) Open / close door (or unbarricade) — sau tủ/thùng như cũ.
  registerInteract({
    id: 'door', priority: 50, group: 'door', radius: DOOR_REACH, tieBreak: 'nearest',
    find: () => {
      if (!currentMap) return null;
      const nearDoor = findNearestDoor(currentMap);
      if (!nearDoor) return null;
      return { id: `door:${nearDoor.bIdx}`, dist: nearDoor.dist, data: nearDoor };
    },
    prompt: () => {
      if (!currentMap) return null;
      const nearD = findNearestDoor(currentMap);
      if (!nearD) return null;
      // loop7-build: prompt cửa hiện số ván + cần gì để đóng thêm
      // (barricadeHint: thiếu đinh/búa/ván thì báo đúng thứ thiếu).
      const doorBars = interiorMgr.barricades.get(nearD.bIdx) ?? 0;
      return interiorMgr.brokenDoors.has(nearD.bIdx)
        ? '🚪 Cửa đã bị đập vỡ (không đóng được)'
        : doorBars > 0
          ? `🪵 [E] Gỡ ván (${doorBars}/${BARRICADE3D.doorMaxPlanks})${barricadeHint(doorBars, BARRICADE3D.doorMaxPlanks)}`
          : interiorMgr.openDoors.has(nearD.bIdx)
            ? `🚪 [E] Đóng cửa${barricadeHint(0, BARRICADE3D.doorMaxPlanks)}`
            : `🚪 [E] Mở cửa vào nhà${barricadeHint(0, BARRICADE3D.doorMaxPlanks)}`;
    },
    canAct: () => true,
    act: () => { tryDoorInteract(); },
  });
  // 5b) loop7-build: gỡ ván cửa sổ — ngay sau cửa (cùng họ cửa),
  // trước thu cần câu / xe. Prompt xếp cửa sổ sau cửa nên khớp.
  // loop12-pillar2: kính vỡ + leo cửa sổ mở rộng tryWindowInteract
  // cũ (trước đây chỉ gỡ ván) — không chèn bước [E] mới giữa các
  // bước cũ. find() mã hóa đúng cây quyết định của
  // tryWindowInteract: có ván thì gỡ (thắng cả cầu thang); không
  // ván mà có cầu thang gần thì [E] thuộc về cầu thang; chưa vỡ
  // thì chỉ đập khi đang trong nhà hoặc sát tường; đã vỡ thì
  // Shift+[E] dọn mảnh, còn leo chỉ ở tầng trệt.
  registerInteract({
    id: 'window-unboard', priority: 55, group: 'door', radius: BARRICADE3D.windowReach,
    find: (ctx) => {
      if (!currentMap) return null;
      const near = findNearestWindow(currentMap);
      if (!near) return null;
      const bars = interiorMgr.windowBarricades.get(near.bIdx) ?? 0;
      if (bars > 0) return { id: `window:${near.bIdx}`, dist: near.dist, data: near };
      // loop12-pillar2: đứng ở cầu thang thì [E] thuộc về cầu thang
      // (5c), không đập kính / leo cửa sổ — prompt cũng xếp cầu
      // thang trước cửa sổ không ván nên hai bên khớp (bẫy
      // multifloor: [E] ở cầu thang trong nhà đập kính thay vì lên
      // tầng). Gỡ ván (bars > 0) thì vẫn thắng cầu thang như prompt.
      if (findNearestStairwell()) return null;
      const smashed = zombieAi.isWindowSmashed(near.bIdx);
      const inside = state.currentBuilding === near.bIdx;
      if (!smashed) {
        // Đập vỡ kính để leo vào/ra — chỉ khi đang trong nhà đó
        // hoặc đứng sát tường (<= 1,2m): đi dọc phố cách tường thì
        // [E] không được đập kính bừa (prompt cũng chỉ hiện trong
        // 2 trường hợp này).
        if (!inside && near.dist >= WINDOWCLIMB3D.smashReach) return null;
        return { id: `window:${near.bIdx}`, dist: near.dist, data: near };
      }
      // Kính đã vỡ: Shift+[E] = dọn mảnh kính (5 phút game, yên
      // lặng), [E] thường = leo qua (chỉ tầng trệt).
      if (ctx.shiftHeld && !clearedShardsLive.has(near.bIdx)) return { id: `window:${near.bIdx}`, dist: near.dist, data: near };
      if (ctx.floor !== 0) return null;
      return { id: `window:${near.bIdx}`, dist: near.dist, data: near };
    },
    prompt: () => {
      if (!currentMap) return null;
      const nearW = findNearestWindow(currentMap);
      if (!nearW) return null;
      const windowBars = interiorMgr.windowBarricades.get(nearW.bIdx) ?? 0;
      // loop12-pillar2: prompt cửa sổ cũng hiện khi kính đã vỡ (để
      // leo / dọn) hoặc khi đứng sát tường ngoài (<= 1,2m, để đập
      // kính leo vào) — không chỉ khi trong nhà / có ván như trước.
      const windowSmashed = zombieAi.isWindowSmashed(nearW.bIdx);
      const showWindowPrompt = state.currentBuilding === nearW.bIdx || windowBars > 0 || windowSmashed || nearW.dist < WINDOWCLIMB3D.smashReach;
      if (!showWindowPrompt) return null;
      return windowBars > 0
        ? `🪟 [E] Gỡ ván cửa sổ (${windowBars}/${BARRICADE3D.windowMaxPlanks})${barricadeHint(windowBars, BARRICADE3D.windowMaxPlanks)}`
        : windowSmashed
          ? clearedShardsLive.has(nearW.bIdx)
            ? '🪟 [E] Leo qua cửa sổ (kính vỡ đã dọn — an toàn)'
            : `🪟 [E] Leo qua cửa sổ (kính vỡ — ${Math.round(WINDOWCLIMB3D.cutChance * 100)}% cứa tay, có Găng tay thì không) · [Shift+E] Dọn mảnh kính (${WINDOWCLIMB3D.clearMinutes} phút)`
          : (state.currentBuilding === nearW.bIdx || nearW.dist < WINDOWCLIMB3D.smashReach)
            ? '🪟 [E] Đập vỡ kính để leo qua (tiếng vỡ vang 28m — nhà có báo động sẽ hú còi!)'
            : `🪟 [B] Đóng ván cửa sổ${barricadeHint(0, BARRICADE3D.windowMaxPlanks)}`;
    },
    canAct: () => true,
    act: () => { tryWindowInteract(); },
  });
  // 5c) PILLAR A4: cầu thang — ngay sau cửa/cửa sổ (cùng họ nhà),
  // trước thu cần câu / xe. Prompt xếp cầu thang sau cửa sổ nên khớp.
  registerInteract({
    id: 'stairs', priority: 58, group: 'shelter', radius: STAIR_REACH,
    find: () => {
      // tryStairInteract trả false khi đang lái xe (lái xe thì [E]
      // không đổi tầng) nên find cũng null để resolve đi tiếp xuống
      // các bước sau thay vì dừng ở cầu thang rồi không làm gì.
      if (drivingVehicle) return null;
      const near = findNearestStairwell();
      if (!near) return null;
      return { id: `stairs:${near.bIdx}`, dist: near.d, data: near };
    },
    prompt: () => {
      const nearStair = findNearestStairwell();
      if (!nearStair) return null;
      // PILLAR A4 (5c): [E] lên tầng kế (tới nóc thì vòng về trệt);
      // PgUp/PgDn cũng đổi tầng khi đứng ở cầu thang.
      const maxF = nearStair.stair.maxFloors;
      const next = nextFloorAfterStairs(playerFloor, maxF);
      return next === 0
        ? `🪜 [E] Xuống tầng trệt (đang tầng ${playerFloor + 1}/${maxF}) · [PgDn]`
        : `🪜 [E] Lên tầng ${next + 1}/${maxF} · [PgUp/PgDn] đổi tầng`;
    },
    canAct: () => true,
    act: () => { tryStairInteract(); },
  });
  // 6) Deep fishing: a line already out wins over everything below
  // (the prompt already shows the cast progress, so [E] reels in).
  registerInteract({
    id: 'fishing-reel', priority: 60, group: 'terrain', radius: 0,
    find: (ctx) => (ctx.fishing ? { id: 'fishing-reel', dist: 0 } : null),
    prompt: (_t, ctx) => (ctx.fishing
      ? `🎣 Đang câu... ${Math.min(99, Math.floor(((ctx.nowMs - ctx.fishing.startedAt) / ctx.fishing.waitMs) * 100))}% — đứng yên!`
      : null),
    canAct: () => true,
    act: () => { tryReelInteract(); },
  });
  // 7) Vehicle (loop2-vehicles): xe không chìa thì [E] kích điện
  // (thất bại gây tiếng động kéo zombie tới); xe có chìa / đã kích
  // điện thì mở menu xe — sửa xe, mở cốp, hút xăng.
  registerInteract({
    id: 'vehicle', priority: 70, group: 'placed', radius: 4.2,
    find: (ctx) => {
      if (drivingVehicle) return null;
      const v = vehicleMgr.findNearest(ctx.px, ctx.pz, 4.2);
      if (!v) return null;
      return { id: `vehicle:${v.x},${v.z}`, dist: Math.hypot(v.x - ctx.px, v.z - ctx.pz), data: v };
    },
    prompt: () => {
      if (drivingVehicle) return null;
      const nearV = vehicleMgr.findNearest(player.x, player.z, 4.2);
      if (!nearV) return null;
      return nearV.kind === 'bicycle'
        ? `🚲 [V] Lên xe đạp ${nearV.name} (${vehicleCondText(nearV)}) · [E] Sửa xe / Mở giỏ`
        : `🏍️ [V] Lái ${nearV.name} (Xăng ${Math.round(nearV.fuel)}% · ${vehicleCondText(nearV)})${needsHotwire(nearV) ? ' · 🔑 Không chìa — [E] Kích điện' : ' · [E] Sửa xe / Mở cốp / Hút xăng'}`;
    },
    canAct: () => true,
    act: () => { tryVehicleInteract(); },
  });
  // 8) Traps (loop4-forage): [E] near a trap collects / baits /
  // picks it up; holding a crafted trap places it here. After the
  // vehicle on purpose — the prompt chain shows the trap prompt
  // after the vehicle prompt, so [E] must agree.
  registerInteract({
    id: 'trap', priority: 80, group: 'placed', radius: TRAPS3D.reach,
    find: () => {
      const t = nearestTrap();
      if (t) return { id: `trap:${t.x},${t.z}`, dist: Math.hypot(t.x - player.x, t.z - player.z), data: t };
      // Đặt bẫy đang cầm: chỉ trên đất hái lượm (tryTrapInteract
      // trả false ngoài bãi cỏ — [E] không bị bẫy cầm tay cướp
      // khỏi cửa/tủ/cổng trong phố); đặt hỏng (đủ bẫy / sát nhau)
      // thì vẫn chiếm [E] để báo lý do.
      if (countItem('trap_snare') <= 0 && countItem('trap_bird') <= 0) return null;
      const spot = farmDigSpot();
      if (!isOnForageGround(spot.x, spot.z)) return null;
      return { id: 'trap-place', dist: 0 };
    },
    prompt: () => {
      // loop4-forage: a trap in reach claims [E] first (collect /
      // bait / pick up); holding a crafted trap offers to place it.
      const nt = nearestTrap();
      if (nt) return `🪤 [E] ${trapLabel3D(nt)}`;
      if (countItem('trap_snare') > 0 || countItem('trap_bird') > 0) {
        const spot = farmDigSpot();
        // Placement is offered on forage ground only (see
        // tryTrapInteract).
        const chk = isOnForageGround(spot.x, spot.z)
          ? canPlaceTrapAt3D(spot.x, spot.z, trapWorld(), forageTraps.length)
          : { ok: false, reason: '' };
        if (chk.ok) return `🪤 [E] Đặt ${countItem('trap_snare') > 0 ? 'Bẫy thỏ' : 'Bẫy chim'} ở đây (${forageTraps.length}/${TRAPS3D.maxTraps})`;
      }
      return null;
    },
    canAct: () => true,
    act: () => { tryTrapInteract(); },
  });
  // 8b) Rain barrel (loop6-rainbarrel): [E] near a barrel drinks /
  // waters a plot from it; holding a crafted barrel places it here.
  // After traps, before butchering/farming — the prompt chain shows
  // the barrel prompt after the trap prompt and before the plot
  // prompt, so [E] must agree.
  registerInteract({
    id: 'rain-barrel', priority: 85, group: 'placed', radius: RAINBARREL3D.reach,
    find: () => {
      const b = nearestBarrel();
      if (b) return { id: `barrel:${b.x},${b.z}`, dist: Math.hypot(b.x - player.x, b.z - player.z), data: b };
      // Đặt thùng đang cầm (chỉ ngoài trời — canPlaceBarrelAt3D
      // từ chối điểm trong nhà); đặt hỏng thì vẫn chiếm [E] để báo
      // lý do (tryBarrelInteract toast + return true).
      if (countItem('rain_barrel') <= 0) return null;
      return { id: 'barrel-place', dist: 0 };
    },
    prompt: () => {
      const nb = nearestBarrel();
      if (nb) {
        const pp = nearestPlot(2.8);
        const plotThirsty = !!pp && !!pp.crop && !pp.dead && !isMature3D(pp) && pp.water < 100;
        return `🛢️ [E] ${barrelLabel3D(nb, plotThirsty)}`;
      }
      if (countItem('rain_barrel') > 0) {
        const spot = farmDigSpot();
        if (canPlaceBarrelAt3D(spot.x, spot.z, barrelWorld()).ok) return '🛢️ [E] Đặt thùng chứa nước mưa ở đây (chỉ ngoài trời)';
      }
      return null;
    },
    canAct: () => true,
    act: () => { tryBarrelInteract(); },
  });
  // 8c) Butchering (loop6-animals): [E] near a carcass butchers it
  // (needs a sharp blade). After the rain barrel on purpose — the
  // prompt chain shows the carcass prompt before the farm/forage
  // prompt, so [E] must agree.
  registerInteract({
    id: 'butcher', priority: 88, group: 'terrain', radius: ANIMALS3D.butcherReach,
    find: (ctx) => {
      const c = nearestCarcass();
      if (!c) return null;
      return { id: `carcass:${c.id}`, dist: Math.hypot(c.x - ctx.px, c.z - ctx.pz), data: c };
    },
    prompt: () => {
      const cb = butcherPromptText();
      return cb === '' ? null : cb;
    },
    canAct: () => true,
    act: () => { tryButcherInteract(); },
  });
  // 8d) Campfire (loop8-e-priority): a PLACED fire claims [E] before
  // the farm / forage / fishing terrain actions — a fire 1m away
  // beats digging a plot at the same spot (autotest e-priority
  // FAIL: prompt said "Đào luống" next to a dead fire). It still
  // sits AFTER vehicle/trap/barrel/butcher, so the loop4-e-hijack
  // fix stands: a dead fire never swallows [E] from a vehicle or
  // any other placed object, only from terrain actions.
  registerInteract({
    id: 'campfire', priority: 89, group: 'placed', radius: CAMPFIRE3D.cookReach,
    find: (ctx) => {
      const f = campfiresHere().find((ff) => Math.hypot(ff.x - ctx.px, ff.z - ctx.pz) < CAMPFIRE3D.cookReach);
      if (!f) return null;
      return { id: `campfire:${f.x},${f.z}`, dist: Math.hypot(f.x - ctx.px, f.z - ctx.pz), data: f };
    },
    prompt: () => {
      const cf = campfiresHere().find((ff) => Math.hypot(ff.x - player.x, ff.z - player.z) < CAMPFIRE3D.cookReach);
      if (!cf) return null;
      return cf.fuel > 0 ? `🔥 [E] Lửa trại (~${campfireHoursLeft3D(cf).toFixed(1)} giờ) · [K] nấu ăn` : '🔥 [E] Lửa trại đã tắt — châm xăng/vải để nhóm lại';
    },
    canAct: () => true,
    act: () => { tryCampfireInteract(); },
  });
  // 9) Farming: dig / plant / water / harvest a plot in reach.
  registerInteract({
    id: 'farm', priority: 90, group: 'terrain', radius: 2.8,
    find: () => {
      const p = nearestPlot(2.8);
      if (p) return { id: `plot:${p.x},${p.z}`, dist: Math.hypot(p.x - player.x, p.z - player.z), data: p };
      const spot = farmDigSpot();
      // loop4-forage: inside a park/grass polygon [E] forages
      // instead of digging — tryFarmInteract trả false trên đất
      // hái lượm để nhường cho forage (95).
      if (isOnForageGround(spot.x, spot.z)) return null;
      if (!canDigAt3D(spot.x, spot.z, farmWorld()).ok) return null;
      return { id: 'farm-dig', dist: 0 };
    },
    prompt: () => {
      const p = nearestPlot(2.8);
      if (p) return `🌱 [E] ${plotLabel3D(p)}`;
      return '🌱 [E] Đào luống trồng rau';
    },
    canAct: () => true,
    act: () => { tryFarmInteract(); },
  });
  // 9b) Foraging (loop4-forage): on park/grass landuse [E] searches
  // for 30 game-minutes (tryFarmInteract already declined there).
  registerInteract({
    id: 'forage', priority: 95, group: 'terrain', radius: 0,
    find: (ctx) => {
      // tryForageInteract trả false khi đang lái xe nên find cũng
      // null để resolve đi tiếp xuống xác/báo động/câu cá.
      if (drivingVehicle) return null;
      return isOnForageGround(ctx.px, ctx.pz) ? { id: 'forage', dist: 0 } : null;
    },
    prompt: () => '🌿 [E] Hái lượm (30 phút)',
    canAct: () => true,
    act: () => { tryForageInteract(); },
  });
  // 11) loop12-pillar2: xác zombie — SAU nông trại/hái lượm (9/9b),
  // TRƯỚC quăng cần (10) trong handler (xem ghi chú đầu bảng:
  // prompt cũ xếp xác trước bẫy/luống nên NÓI DỐI khi đứng
  // cạnh cả xác lẫn bẫy/luống — registry lấy handler làm chuẩn).
  // Xác là vật đặt sẵn như bẫy/thùng nên thắng quăng cần, nhưng
  // thua mọi vật đặt sẵn + xe phía trên.
  registerInteract({
    id: 'corpse', priority: 96, group: 'container', radius: CORPSE3D.reach,
    find: (ctx) => {
      const c = nearestCorpse(corpses, state.zoneSlug, ctx.px, ctx.pz, state.day);
      if (!c) return null;
      return { id: `corpse:${c.id}`, dist: Math.hypot(c.x - ctx.px, c.z - ctx.pz), data: c };
    },
    prompt: () => {
      const c = nearestCorpse(corpses, state.zoneSlug, player.x, player.z, state.day);
      if (!c) return null;
      const age = corpseAgeDays(c.dayDied, state.day);
      const roleVi = c.role === 'police' ? 'Công an' : c.role === 'medic' ? 'Y tế' : c.role === 'worker' ? 'Công nhân' : 'Dân thường';
      return `🧟 [E] Lục xác zombie (${roleVi} · chết ${age === 0 ? 'hôm nay' : `${age} ngày trước`}${age >= CORPSE3D.foodRotDay ? ' · đồ ăn đã ôi' : ''})`;
    },
    canAct: () => true,
    act: () => { tryCorpseInteract(); },
  });
  // 12) loop12-pillar2: tắt báo động ở bảng điều khiển trong nhà đang
  // hú — bước MỚI sau xác (cùng họ "trong nhà", prompt xếp sau xác).
  registerInteract({
    id: 'alarm', priority: 97, group: 'shelter', radius: 0,
    find: () => {
      if (state.currentBuilding < 0 || !currentMap) return null;
      const a = ringingAlarmForHouse(houseAlarms, state.zoneSlug, state.currentBuilding, nowAbsMin());
      return a ? { id: 'alarm', dist: 0, data: a } : null;
    },
    prompt: () => {
      if (state.currentBuilding < 0 || !currentMap) return null;
      if (!ringingAlarmForHouse(houseAlarms, state.zoneSlug, state.currentBuilding, nowAbsMin())) return null;
      return `🚨 [E] Tắt báo động ${buildingDisplayName(currentMap.buildings[state.currentBuilding])} (đang hú — zombie đang kéo về!)`;
    },
    canAct: () => true,
    act: () => { trySilenceAlarm(); },
  });
  // 10) Deep fishing: needs a worm, then a visible wait + skill roll.
  // Entry cuối cùng, LUÔN khớp (fallback): handler cũ gọi tryFish()
  // vô điều kiện ở cuối — không gần nước thì toast "Hãy đứng sát
  // bờ hồ", không có mồi thì toast "Cần Giun làm mồi!". Prompt thì
  // chỉ hiện khi gần nước (null ngoài bờ hồ → không hiện prompt).
  registerInteract({
    id: 'fishing-cast', priority: 100, group: 'terrain', radius: 0,
    find: () => ({ id: 'fishing-cast', dist: 0 }),
    prompt: () => {
      if (!isNearWater()) return null;
      return countItem('worm') > 0 ? '🎣 [E] Câu cá (đã có mồi)' : '🎣 [E] Câu cá (cần Giun làm mồi)';
    },
    canAct: () => true,
    act: () => { tryFish(); },
  });
}
registerAllInteracts();

/** [E] — S4: 1 lần resolve qua registry (cùng resolve với prompt
 *  nổi trong animate qua interactPrompt). Thứ tự ưu tiên sống
 *  trong registerAllInteracts() — hàm này không còn chứa chuỗi
 *  if/else riêng nữa. */
function tryInteractE(): void {
  if (!currentMap || state.dead) return;
  const ctx = buildInteractCtx();
  const r = resolveInteract(ctx);
  if (r) r.entry.act(r.target, ctx);
}

let activeVehicle: Vehicle3D | null = null;
let vehicleModalMode: 'main' | 'trunk' = 'main';

/** Một lần kích điện: tỉ lệ 20% + 15%/cấp Cơ khí (+20% nghề thợ
 *  cơ khí). Thất bại gây tiếng động (bán kính tiếng xe) kéo zombie. */
function tryHotwire(v: Vehicle3D): void {
  const mech = deep.skills.mechanics.level;
  const isMech = state.occupation === 'mechanic';
  const chance = hotwireChance(mech, isMech);
  if (attemptHotwire(v, mech, isMech)) {
    addXp('mechanics', VEHICLES3D.hotwireXp);
    playLootChime();
    showToast(`🔑 Kích điện thành công (${Math.round(chance * 100)}%)! ${v.name} đã nổ được — bấm [V] để lái.`);
  } else {
    zombieAi.emitNoise(player.x, player.z, NOISE_RADIUS_3D.car, zombies, { zombieIndex });
    showToast(`⚡ Kích điện thất bại (${Math.round(chance * 100)}%) — tiếng lách cách kéo zombie tới! Bấm [E] thử lại.`);
  }
  syncHud(); saveGame(true);
}

function vehicleCondText(v: Vehicle3D): string {
  const mark = (n: number) => (n < 30 ? '🔴' : n < 50 ? '🟡' : '🟢');
  // Xe đạp chỉ có khung + lốp — không động cơ / ắc-quy để hiện.
  if (v.kind === 'bicycle') return `${mark(v.body)} Khung ${Math.round(v.body)}% · ${mark(v.tires)} Lốp ${Math.round(v.tires)}%`;
  return `${mark(v.body)} Thân ${Math.round(v.body)}% · ${mark(v.engine)} Máy ${Math.round(v.engine)}% · ${mark(v.battery)} Ắc-quy ${Math.round(v.battery)}% · ${mark(v.tires)} Lốp ${Math.round(v.tires)}%`;
}

function openVehicleModal(v: Vehicle3D): void {
  activeVehicle = v;
  vehicleModalMode = 'main';
  closeAllModals();
  modalVehicle.style.display = 'flex';
  renderVehicleModal();
}

function renderVehicleModal(): void {
  const v = activeVehicle;
  if (!v) return;
  document.getElementById('vehicle-title')!.textContent = `${v.kind === 'bicycle' ? '🚲' : '🏍️'} ${v.name}`;
  const mech = deep.skills.mechanics.level;
  const cap = trunkCapacityKg(v.kind);
  const used = trunkWeight(v.trunk, (id) => ITEMS[id]?.weight ?? 0.2);
  const body = document.getElementById('vehicle-body')!;
  if (vehicleModalMode === 'trunk') {
    document.getElementById('vehicle-sub')!.textContent = `${v.kind === 'bicycle' ? 'Giỏ xe' : 'Cốp xe'}: ${used.toFixed(1)}/${cap} kg · ${vehicleCondText(v)}`;
    const trunkRows = v.trunk.length === 0
      ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">${v.kind === 'bicycle' ? 'Giỏ xe' : 'Cốp'} đang trống.</div>`
      : v.trunk.map((st) => {
          const d = ITEMS[st.id];
          return `<div class="inv-row"><div><b>${d ? d.name : st.id} ×${st.qty}</b><small>${d ? d.desc : ''} · ${((d?.weight ?? 0.2) * st.qty).toFixed(1)} kg</small></div><button class="sm-btn ok" data-trunk-take="${st.id}">Lấy</button></div>`;
        }).join('');
    const invRows = inventory.length === 0
      ? '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Túi đang trống.</div>'
      : inventory.map((st) => {
          const d = ITEMS[st.id];
          return `<div class="inv-row"><div><b>${d.name} ×${st.qty}</b><small>${d.desc} · ${(d.weight * st.qty).toFixed(1)} kg</small></div><button class="sm-btn" data-trunk-store="${st.id}">Cất</button></div>`;
        }).join('');
    body.innerHTML = `<div style="font-weight:700;margin:6px 0 2px;">📦 Trong ${v.kind === 'bicycle' ? 'giỏ xe' : 'cốp'} (${used.toFixed(1)}/${cap} kg)</div>${trunkRows}
      <div style="font-weight:700;margin:12px 0 2px;">🎒 Túi của bạn — bấm Cất để bỏ vào cốp</div>${invRows}
      <div style="text-align:right;margin-top:12px;"><button class="sm-btn" data-vehicle-back>← Quay lại menu xe</button></div>`;
    body.querySelectorAll('button[data-trunk-take]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-trunk-take')!;
      const st = v.trunk.find((t) => t.id === id);
      if (!st) return;
      const w = ITEMS[id]?.weight ?? 0.2;
      const fit = Math.min(st.qty, Math.floor((state.maxWeight - totalWeight() + 0.01) / w));
      if (fit <= 0) { showToast('⚠️ Túi đã đầy — không lấy thêm được!'); return; }
      if (trunkRemove(v.trunk, id, fit) && addItem(id, fit)) {
        playLootChime();
        showToast(`📦 Lấy ${ITEMS[id].name} ×${fit} từ ${v.kind === 'bicycle' ? 'giỏ xe' : 'cốp xe'}.`);
        pruneTaintedDishes3D(cookingTainted, ownedDishQty);
        renderVehicleModal(); syncHud(); saveGame(true);
      }
    }));
    body.querySelectorAll('button[data-trunk-store]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-trunk-store')!;
      const st = inventory.find((s) => s.id === id);
      if (!st) return;
      const w = ITEMS[id]?.weight ?? 0.2;
      const fit = Math.min(st.qty, Math.floor((cap - used + 0.01) / w));
      if (fit <= 0) { showToast(`⚠️ ${v.kind === 'bicycle' ? 'Giỏ xe' : 'Cốp'} đã đầy (${cap} kg) — không cất thêm được!`); return; }
      if (trunkAdd(v.trunk, v.kind, id, fit, (x) => ITEMS[x]?.weight ?? 0.2) && removeItem(id, fit)) {
        playLootChime();
        showToast(`📦 Cất ${ITEMS[id].name} ×${fit} vào ${v.kind === 'bicycle' ? 'giỏ xe' : 'cốp xe'}.`);
        pruneTaintedDishes3D(cookingTainted, ownedDishQty);
        renderVehicleModal(); syncHud(); saveGame(true);
      }
    }));
    body.querySelector('[data-vehicle-back]')!.addEventListener('click', () => { vehicleModalMode = 'main'; renderVehicleModal(); });
    return;
  }
  // Chế độ chính: tình trạng + sửa xe + hút xăng + cốp.
  // Xe đạp chỉ có khung + lốp, không động cơ / ắc-quy / xăng: menu
  // chỉ hiện 2 bộ phận đó + giỏ xe, không có thay ắc-quy / hút xăng.
  document.getElementById('vehicle-sub')!.textContent = v.kind === 'bicycle'
    ? `${vehicleCondText(v)} · Giỏ xe ${used.toFixed(1)}/${cap} kg · Không cần chìa — lên là đạp · Cơ khí cấp ${mech}${state.occupation === 'mechanic' ? ' (Thợ cơ khí)' : ''}`
    : `${vehicleCondText(v)} · Xăng ${Math.round(v.fuel)}% · ${v.hasKey ? '🔑 Có chìa khóa' : v.hotwired ? '🔑 Đã kích điện' : '🔑 Không chìa'} · Cơ khí cấp ${mech}${state.occupation === 'mechanic' ? ' (Thợ cơ khí)' : ''}`;
  const parts: VehiclePart[] = v.kind === 'bicycle' ? ['body', 'tires'] : ['body', 'engine', 'battery', 'tires'];
  const rows = parts.map((p) => {
    const val = Math.round(v[p]);
    const need = VEHICLES3D.repairMinLevel[p];
    const ok = val < 100 && mech >= need && countItem('scrap') >= 1;
    const why = val >= 100 ? 'Đã 100%' : mech < need ? `Cần Cơ khí ${need}` : countItem('scrap') < 1 ? 'Cần 1 Phế liệu' : '1 Phế liệu → +10';
    return `<div class="inv-row"><div><b>${v.kind === 'bicycle' && p === 'body' ? 'Khung xe' : VEHICLE_PART_LABEL[p]}: ${val}%</b><small>Sửa: ${why} · +15 XP Cơ khí</small></div><button class="sm-btn ok" data-repair="${p}" ${ok ? '' : 'disabled style="opacity:.45"'}>Sửa</button></div>`;
  }).join('');
  const batOk = v.kind !== 'bicycle' && v.battery < 100 && mech >= 1 && countItem('scrap') >= VEHICLES3D.batteryReplaceScrap;
  const siphonOk = v.kind !== 'bicycle' && v.fuel >= GENERATOR3D.siphonMinVehicleFuel;
  body.innerHTML = `<div style="font-weight:700;margin:6px 0 2px;">🔧 Sửa xe (đứng gần xe mới sửa được)</div>${rows}
    ${v.kind === 'bicycle' ? '' : `<div class="inv-row"><div><b>🔋 Thay ắc-quy mới → 100%</b><small>${VEHICLES3D.batteryReplaceScrap} Phế liệu + Cơ khí 1 · +25 XP Cơ khí</small></div><button class="sm-btn ok" data-replace-battery ${batOk ? '' : 'disabled style="opacity:.45"'}>Thay</button></div>`}
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
      <button class="sm-btn ok" data-open-trunk>📦 Mở ${v.kind === 'bicycle' ? 'giỏ xe' : 'cốp'} (${used.toFixed(1)}/${cap} kg)</button>
      ${v.kind === 'bicycle' ? '' : `<button class="sm-btn" data-siphon ${siphonOk ? '' : 'disabled style="opacity:.45"'}>⛽ Hút xăng (+1 Can)</button>`}
    </div>
    ${v.kind === 'bicycle' && isHeavilyDamaged(v) ? '<div style="color:#ffb02e;font-size:12.5px;margin-top:10px;">🚲 Khung cong vênh (khung &lt; 30%) — tốc độ tối đa giảm 30%.</div>' : ''}
    ${v.kind !== 'bicycle' && isHeavilyDamaged(v) ? '<div style="color:#ffb02e;font-size:12.5px;margin-top:10px;">💨 Xe hỏng nặng (thân &lt; 30%) — đang bốc khói, tốc độ tối đa giảm 30%.</div>' : ''}
    ${isVehicleDead(v) ? `<div style="color:#ff6b6b;font-size:12.5px;margin-top:6px;">☠️ ${v.kind === 'bicycle' ? 'Khung gãy hẳn (0%) — sửa khung về trên 0 mới đạp được.' : 'Xe chết hẳn — sửa động cơ / thân xe về trên 0 mới lái được.'}</div>` : ''}`;
  body.querySelectorAll('button[data-repair]').forEach((b) => b.addEventListener('click', () => {
    const part = b.getAttribute('data-repair')! as VehiclePart;
    const r = repairPart(v, part, deep.skills.mechanics.level, countItem('scrap'));
    if (!r.ok) { showToast(r.reason ?? 'Không sửa được.'); return; }
    removeItem('scrap', r.scrapUsed);
    addXp('mechanics', r.xp);
    vehicleMgr.refreshSmoke(v);
    playLootChime();
    showToast(`🔧 Sửa ${VEHICLE_PART_LABEL[part]} +10 → ${Math.round(v[part])}% (tốn 1 Phế liệu)`);
    renderVehicleModal(); syncHud(); saveGame(true);
  }));
  body.querySelector('[data-replace-battery]')?.addEventListener('click', () => {
    const r = replaceBattery(v, deep.skills.mechanics.level, countItem('scrap'));
    if (!r.ok) { showToast(r.reason ?? 'Không thay được.'); return; }
    removeItem('scrap', r.scrapUsed);
    addXp('mechanics', r.xp);
    playLootChime();
    showToast('🔋 Đã thay ắc-quy mới (100%)!');
    renderVehicleModal(); syncHud(); saveGame(true);
  });
  body.querySelector('[data-open-trunk]')!.addEventListener('click', () => { vehicleModalMode = 'trunk'; renderVehicleModal(); });
  body.querySelector('[data-siphon]')?.addEventListener('click', () => {
    const amt = siphonAmount(v.fuel);
    if (amt > 0) {
      v.fuel -= amt;
      addItem('fuel', 1);
      playLootChime();
      showToast(`⛽ Đã hút ${amt}% xăng từ ${v.name} → +1 Can xăng (xe còn ${Math.round(v.fuel)}%)`);
      renderVehicleModal(); syncHud(); saveGame(true);
    } else {
      showToast(`⛽ ${v.name} chỉ còn ${Math.round(v.fuel)}% xăng — cần ≥55% mới hút được 1 can.`);
    }
  });
}

function toggleVehicle(): void {
  if (!currentMap || state.dead) return;
  if (drivingVehicle) {
    drivingVehicle.speed = 0;
    player.x = drivingVehicle.x + Math.cos(drivingVehicle.yaw) * 1.8;
    player.z = drivingVehicle.z - Math.sin(drivingVehicle.yaw) * 1.8;
    playerGroup.visible = true;
    drivingVehicle = null;
    syncHud(); return;
  }
  const v = vehicleMgr.findNearest(player.x, player.z, 4.5);
  if (!v) return showToast('Không có xe nào gần đây!');
  // loop2-vehicles: xe chết hẳn (động cơ 0 / thân 0) không lái được.
  // Xe đạp chỉ chết khi khung gãy hẳn (khung 0).
  if (isVehicleDead(v)) {
    return showToast(v.kind === 'bicycle'
      ? `🔧 ${v.name} gãy khung (0%) — mở menu xe [E] để sửa khung mới đạp được!`
      : v.engine <= 0
      ? `🔧 ${v.name} hỏng động cơ (0%) — mở menu xe [E] để sửa động cơ mới lái được!`
      : `🔧 ${v.name} nát thân (0%) — mở menu xe [E] để sửa thân xe mới lái được!`);
  }
  // Xe không chìa mà chưa kích điện thì không lái được — phải [E].
  if (needsHotwire(v)) return showToast(`🔑 ${v.name} không có chìa khóa — đứng gần xe bấm [E] để kích điện!`);
  // loop4-bicycle: xe đạp không có chìa / máy / xăng — lên là đạp,
  // không tốn ắc-quy, không nổ máy.
  if (v.kind === 'bicycle') {
    drivingVehicle = v;
    playerGroup.visible = false;
    camMode = 'follow';
    playLootChime();
    showToast(`🚲 Đang đạp ${v.name} — im lặng, không tốn xăng · [V] Xuống xe`);
    syncHud();
    return;
  }
  // Nổ máy tốn 5 ắc-quy; ắc-quy 0 thì không nổ được.
  if (!startEngine(v)) return showToast(`🔋 ${v.name} hết ắc-quy (0%) — mở menu xe [E] để thay ắc-quy mới lái được!`);
  drivingVehicle = v;
  playerGroup.visible = false;
  camMode = 'follow';
  playLootChime();
  showToast(`🏍️ Đang lái ${v.name} (Xăng ${Math.round(v.fuel)}% · Ắc-quy ${Math.round(v.battery)}%) — [V] Xuống · [R] Đổ xăng`);
  syncHud();
}

function triggerGameOver(reason: string): void {
  if (state.dead) return;
  state.dead = true; state.hp = 0;
  if (drivingVehicle) { drivingVehicle.speed = 0; drivingVehicle = null; playerGroup.visible = true; }
  localStorage.removeItem(SAVE_KEY);
  document.getElementById('go-summary')!.textContent = `${reason}. ${state.charName} đã sống sót ${state.day} ngày và hạ ${state.kills} zombie tại Hà Nội 2026.`;
  closeAllModals();
  hideInteractPrompt();
  modalGameOver.style.display = 'flex';
  syncHud();
}

/** loop9-escape: THẮNG chiến dịch thoát — màn hình chiến thắng thật
 *  (modal-win, không phải toast): thống kê ngày sống sót, zombie đã
 *  hạ, đồ mang theo lúc lên máy bay, số chuyến đã lỡ. Save bị xóa
 *  như khi chết (chiến dịch đã kết thúc — chơi lại từ đầu), và
 *  gameWon chặn saveGame + animate ghi lại save / chạy tiếp. */
function triggerWin(): void {
  if (gameWon || state.dead) return;
  gameWon = true;
  if (drivingVehicle) { drivingVehicle.speed = 0; drivingVehicle = null; playerGroup.visible = true; }
  localStorage.removeItem(SAVE_KEY);
  const carried = inventory.reduce((n, s) => n + (s?.qty ?? 0), 0);
  const carriedKg = totalWeight().toFixed(1);
  document.getElementById('win-summary')!.textContent = `${state.charName} đã lên trực thăng cứu hộ ở Sân ga Hà Nội và rời khỏi Hà Nội 2026 — sống sót!`;
  document.getElementById('win-stats')!.innerHTML =
    `Sống sót: <b>${state.day} ngày</b> · Zombie đã hạ: <b>${state.kills}</b><br>` +
    `Đồ mang theo lúc lên máy bay: <b>${carried} món (${carriedKg} kg)</b><br>` +
    `Hành trang đã bàn giao: <b>4 Can xăng · 6 Đồ hộp · 3 Băng gạc · 2 Kháng sinh</b><br>` +
    `Chuyến bay đã lỡ: <b>${escape.missedCount}</b> · Nhiệm vụ cứu trợ đã giúp: <b>${quest.completedCount}</b> · Huyết thanh: <b>${deep.serum}/3</b>`;
  closeAllModals();
  hideInteractPrompt();
  modalWin.style.display = 'flex';
  syncHud();
}

// --- HUD Sync ---------------------------------------------------------------
/** Mẫu đo tốc độ xe đạp cho đồng hồ HUD (loop6-bicycle-speedo): vị trí +
 *  thời điểm + km/h đã hiện ở lần syncHud trước, để tính km/h từ quãng
 *  đường thực đi được (xem bicycleMeasuredKmh). */
let bikeSpeedSample: { id: number; x: number; z: number; tMs: number; kmh: number } | null = null;
/** km/h hiển thị cho xe đạp: đo từ quãng đường thực đi được kể từ lần
 *  syncHud trước — tốc độ tức thời về 0 ngay khi nhả W nên đồng hồ cũ
 *  luôn hiện 0 với input kiểu tap dù xe vẫn đang lăn. Mẫu < 0,1s
 *  (syncHud gọi dồn do sự kiện) thì giữ số cũ; đổi xe / xuống xe thì
 *  reset mẫu (syncHud tự reset khi không còn lái xe đạp). */
function bicycleDisplayKmh(): number {
  const v = drivingVehicle!;
  const nowMs = Date.now();
  let kmh: number;
  if (bikeSpeedSample && bikeSpeedSample.id === v.id) {
    const dtSec = (nowMs - bikeSpeedSample.tMs) / 1000;
    if (dtSec >= 0.1) {
      const dist = Math.hypot(v.x - bikeSpeedSample.x, v.z - bikeSpeedSample.z);
      kmh = bicycleMeasuredKmh(dist, dtSec);
    } else {
      kmh = bikeSpeedSample.kmh;
    }
  } else {
    kmh = Math.round(Math.abs(v.speed) * BICYCLE3D.kmhFactor);
  }
  bikeSpeedSample = { id: v.id, x: v.x, z: v.z, tMs: nowMs, kmh };
  return kmh;
}

function syncHud(): void {
  const zId = SLUG_TO_ZONE[state.zoneSlug] ?? 'hoang_cau';
  hudZone.textContent = `${ZONES[zId].name}, Hà Nội 2026`;
  const hh = String(Math.floor(state.gameMinutes / 60) % 24).padStart(2, '0');
  const mm = String(Math.floor(state.gameMinutes % 60)).padStart(2, '0');
  // loop7-seasonal: đồng hồ hiện thêm tháng + mùa theo lịch thật
  // (ngày 1 = 1/1/2026): "Ngày 48 · Tháng 2 · 🧧 Tết | 09:00".
  const gd = gameDateForDay(state.day);
  hudClock.textContent = `Ngày ${state.day} · Tháng ${gd.month} · ${seasonLabelForDay(state.day)} | ${hh}:${mm}`;
  // loop7-seasonal: toast Tết 1 lần khi sang ngày 45 (đầu tuần Tết)
  // / ngày 48 (Mùng 1). Đặt ở syncHud vì nó chạy mỗi khung hình
  // nên bắt được MỌI đường tăng ngày (đi bộ, ngủ, nấu, hái lượm,
  // xẻ thịt, debug đặt ngày...) mà không phải sửa 6 chỗ day++.
  if (state.day !== tetToastDay) {
    tetToastDay = state.day;
    if (state.day === SEASONAL3D.tetStartDay) showToast('🧧 Tết đến — nhà nhà có bánh chưng, mứt Tết trong tủ');
    else if (state.day === SEASONAL3D.tetDay) showToast('🧧 Mùng 1 Tết Bính Ngọ 2026 — chúc mừng năm mới!');
  }
  const season = seasonForDay(state.day);
  // loop7-siege: HUD đọc được bão + đêm công thành đang diễn ra.
  const stormNow = stormWillHappen(state.day);
  const siegeNow = siegeNightOngoing(siege.day, state.day, Math.floor(state.gameMinutes / 60));
  hudWeather.textContent = `Thời tiết: ${stormNow ? '🌪️ Siêu bão Bắc Bộ' : fxMgr.raining ? 'Mưa rào' : 'Trời quang'} ${season.ambientC}°C · Mùa ${season.name}${siegeNow ? ' · 🧟 Đêm công thành' : ''}`;
  // Power source: grid before Day 14, a running generator after
  // (a dry generator gives no power), otherwise a nearby fire.
  const genPower = fxMgr.generators.some((g) => g.fuel.running && Math.hypot(g.x - player.x, g.z - player.z) < GENERATOR3D.powerRadius);
  const powerTxt = !deep.powerOn ? 'CẮT' : state.day < 14 ? 'CÓ' : genPower ? 'Máy phát' : 'Lửa';
  hudEnv.textContent = `Ướt ${Math.round(deep.wetness)}% · Thân nhiệt ${deep.tempC.toFixed(1)}°C · Điện: ${powerTxt} · Nước: ${deep.waterGridOn ? 'CÓ' : 'CẮT'}`;

  barHp.style.width = `${Math.max(0, (state.hp / state.maxHp) * 100)}%`;
  barFood.style.width = `${Math.max(0, state.food)}%`;
  barWater.style.width = `${Math.max(0, state.water)}%`;
  barStam.style.width = `${Math.max(0, state.stamina)}%`;
  valHp.textContent = String(Math.ceil(state.hp));
  valFood.textContent = String(Math.ceil(state.food));
  valWater.textContent = String(Math.ceil(state.water));
  valStam.textContent = String(Math.ceil(state.stamina));

  const wDef = state.equippedId ? ITEMS[state.equippedId] : null;
  const ammoTxt = wDef?.ammoId ? ` (${countItem(wDef.ammoId)})` : '';
  // Pillar A1: HUD báo đang lén lút (cùng dòng vũ khí — luôn hiện).
  hudWeapon.textContent = (wDef ? `${wDef.name}${ammoTxt}` : 'Tay không') + (sneaking ? ' · 🤫 Lén lút' : '');
  hudWeight.textContent = `${totalWeight().toFixed(1)}/${state.maxWeight.toFixed(1)} kg`;
  hudSerum.textContent = `${deep.serum}/3`;
  hudZ.textContent = String(zombies.filter((z) => z.alive).length);
  hudKills.textContent = String(state.kills);
  // loop2-radio: nút 📻 phản ánh trạng thái radio (bật / hết pin / chưa có).
  const radioBtn = document.getElementById('btn-radio')!;
  const hasRadio = countItem('radio') > 0;
  const bat = countItem('battery');
  radioBtn.textContent = !hasRadio ? '📻 Radio' : radio.listening ? `📻 Radio ● (${bat} pin)` : bat > 0 ? `📻 Radio (${bat} pin)` : '📻 Radio (hết pin)';
  radioBtn.classList.toggle('active', radio.listening);

  // Tutorial progress (0/5) matching 2D!
  const doneCnt = state.tut.filter(Boolean).length;
  document.getElementById('tut-title')!.textContent = `Nhiệm vụ mở đầu (${doneCnt}/5)`;
  const firstPending = state.tut.findIndex((x) => !x);
  for (let i = 0; i < 5; i++) {
    const el = document.getElementById(`tut-${i}`)!;
    el.className = 'tut-item' + (state.tut[i] ? ' done' : i === firstPending ? ' active' : '');
  }
  document.getElementById('tut-panel')!.style.display = doneCnt >= 5 ? 'none' : 'block';

  // loop9-escape: panel chiến dịch thoát — giai đoạn + tiến độ gom
  // hành trang + chuyến bay tiếp theo. Đọc trực tiếp từ túi nên
  // tiến độ luôn đúng; hiện cả khi idle (báo đài sẽ nói ngày 5).
  {
    const escPanel = document.getElementById('escape-panel')!;
    const escLines = escapeHudLines(escape, state.day, Math.floor(state.gameMinutes / 60), (id) => countItem(id), !escapeAnchorMissing);
    escPanel.innerHTML = escLines.map((l, i) => i === 0 ? `<div class="tut-h">${l}</div>` : `<div class="tut-item">${l}</div>`).join('');
    escPanel.style.display = 'block';
  }

  // Moodles
  const badges: string[] = [];
  if (isBleeding(med3d)) badges.push('<span class="moodle">🩸 Chảy máu! [H]</span>');
  if (med3d.wounds.some(isWoundInfected)) badges.push('<span class="moodle warn">🦠 Vết thương nhiễm trùng!</span>');
  if (knoxStage(med3d) === 'nausea') badges.push('<span class="moodle warn">🤢 Buồn nôn — nhiễm Knox!</span>');
  if (knoxStage(med3d) === 'fever') badges.push('<span class="moodle warn">🤒 Sốt cao — nhiễm Knox!</span>');
  if (knoxStage(med3d) === 'terminal') badges.push('<span class="moodle warn">☠️ Hấp hối — nhiễm Knox!</span>');
  if (Date.now() - lastDoorBangAtMs < 8000) badges.push('<span class="moodle warn">🔨 Nghe tiếng đập cửa gần đây!</span>');
  if (deep.poison > 5) badges.push('<span class="moodle">🤢 Ngộ độc</span>');
  if (deep.wetness > 50) badges.push('<span class="moodle warn">🌧️ Ướt lạnh</span>');
  // loop7-seasonal: đang mưa mà có áo mưa trong túi thì hiện rõ là
  // áo mưa đang chặn ướt (ướt chậm hơn 70%).
  if (fxMgr.raining && countItem('raincoat') > 0) badges.push('<span class="moodle ok">🌧️ Áo mưa — ướt chậm hơn 70%</span>');
  // loop9-hidecraft: bao da + áo da là đồ thụ động mang trong túi —
  // hiện rõ để người chơi biết hiệu ứng đang chạy.
  if (countItem('leather_pouch') > 0) badges.push('<span class="moodle ok">🎒 Bao da — sức chứa +4 kg</span>');
  if (countItem('leather_vest') > 0) badges.push('<span class="moodle ok">🦺 Áo da — zombie cắn nhẹ hơn 30%</span>');
  // loop12-A3: đồ đang mặc — hiện đủ 4 slot + độ bền thấp nhất
  // (món sắp hỏng báo vàng để người chơi kịp vá).
  {
    const wornList = (['head', 'torso', 'hands', 'feet'] as const)
      .map((s) => clothingWorn[s]).filter((w): w is NonNullable<typeof w> => !!w);
    if (wornList.length > 0) {
      const minDur = Math.min(...wornList.map((w) => w.durability / CLOTHING3D[w.id].durabilityMax));
      badges.push(`<span class="moodle ${minDur < 0.3 ? 'warn' : 'ok'}">👕 Đang mặc: ${wornList.map((w) => `${ITEMS[w.id].name} ${w.durability}/${CLOTHING3D[w.id].durabilityMax}`).join(' · ')}</span>`);
    }
  }
  if (deep.fatigue > 70) badges.push('<span class="moodle warn">😴 Mệt mỏi [Z]</span>');
  if (state.food < 30) badges.push('<span class="moodle warn">🍖 Đói</span>');
  if (state.water < 30) badges.push('<span class="moodle warn">💧 Khát</span>');
  if (drivingVehicle) {
    badges.push(drivingVehicle.kind === 'bicycle'
      ? `<span class="moodle ok">🚲 ${drivingVehicle.name} · ${bicycleDisplayKmh()} km/h · Khung ${Math.round(drivingVehicle.body)} · Lốp ${Math.round(drivingVehicle.tires)}</span>`
      : `<span class="moodle ok">🏍️ ${drivingVehicle.name} (Xăng ${Math.round(drivingVehicle.fuel)}% · Thân ${Math.round(drivingVehicle.body)} · Máy ${Math.round(drivingVehicle.engine)} · Ắc-quy ${Math.round(drivingVehicle.battery)} · Lốp ${Math.round(drivingVehicle.tires)})</span>`);
    // loop6-bicycle-speedo: mẫu đo tốc độ chỉ có nghĩa khi đang lái xe
    // đạp — lái xe máy/ô tô hoặc xuống xe thì reset.
    if (drivingVehicle.kind !== 'bicycle') bikeSpeedSample = null;
  } else bikeSpeedSample = null;
  if (drivingVehicle && isHeavilyDamaged(drivingVehicle)) badges.push(drivingVehicle.kind === 'bicycle' ? '<span class="moodle warn">🚲 Khung cong vênh — tốc độ giảm!</span>' : '<span class="moodle warn">💨 Xe hỏng nặng — bốc khói!</span>');
  if (drivingVehicle && drivingVehicle.engineOff) badges.push('<span class="moodle warn">💥 Chết máy — bấm [W] nổ lại</span>');
  // loop1-farming: ripe plots / thirsty crops / active cast.
  const herePlots = farmPlots.filter((p) => (p.zone ?? state.zoneSlug) === state.zoneSlug);
  if (herePlots.some(isMature3D)) badges.push('<span class="moodle ok">🌱 Rau đã chín — thu hoạch [E]</span>');
  else if (herePlots.some((p) => p.crop && !p.dead && p.water < 25)) badges.push('<span class="moodle warn">💧 Cây cần tưới nước</span>');
  if (fishing) badges.push('<span class="moodle">🎣 Đang câu cá...</span>');
  if (state.day >= 14 && genPower) badges.push('<span class="moodle ok">⚡ Điện: Máy phát</span>');
  const lowGen = fxMgr.generators.find((g) => g.fuel.running && g.fuel.fuel <= GENERATOR3D.lowFuelWarn && Math.hypot(g.x - player.x, g.z - player.z) < GENERATOR3D.powerRadius);
  if (lowGen) badges.push(`<span class="moodle warn">⚡ Máy phát sắp hết xăng (${Math.round(lowGen.fuel.fuel)}%)</span>`);
  // loop2-cooking: lit campfire nearby warms you; spoiled food warns.
  const nearFire = campfiresHere().find((f) => f.fuel > 0 && Math.hypot(f.x - player.x, f.z - player.z) < CAMPFIRE3D.warmRadius);
  if (nearFire) badges.push(`<span class="moodle ok">🔥 Lửa trại — ấm áp (~${campfireHoursLeft3D(nearFire).toFixed(1)} giờ) · [K] nấu ăn</span>`);
  if (inventory.some((st) => spoilStage3D(st.id, cookingSpoil[st.id], state.day) !== 'fresh')) badges.push('<span class="moodle warn">🤢 Có đồ ăn đã ôi/thiu trong túi!</span>');
  moodlesEl.innerHTML = badges.join('');
  debugRefreshPos();
}

/** loop5-lootrespawn: rebuild the grey searched marks for the zone
 *  being entered from the authoritative loot book. loadZone wipes
 *  interiorMgr.searchedFurn (reset), and the old code never rebuilt
 *  it — so a looted container looked fresh again after a portal
 *  trip (and re-rolled: the dupe). A container counts as searched
 *  iff it has a last-looted day AND no leftovers cached (a
 *  half-looted container still holds loot, so it stays bright).
 *  Old-save searchedFurn entries (no day record) are dropped here —
 *  they count as never looted and roll fresh once, per spec. */
function syncSearchedFurnVisual(): void {
  interiorMgr.searchedFurn.clear();
  for (const key of lootedContainers.keys()) {
    if (containerLootCache.has(key)) continue;
    const sep = key.indexOf(':');
    if (sep < 0 || key.slice(0, sep) !== state.zoneSlug) continue;
    interiorMgr.searchedFurn.add(key.slice(sep + 1));
  }
}

// --- Zone Loading & World Setup ---------------------------------------------
// loop10-autosave: cờ chặn tick autosave ghi save dở dang giữa lúc
// loadZone đang đổi quận — loadZone gán state.zoneSlug TRƯỚC khi
// fetch map xong, nên tick 20s rơi vào đúng cửa sổ đó sẽ ghi save
// mang zoneSlug mới với dữ liệu thế giới của quận cũ (save hỏng).
// Cờ bật ở đầu loadZone, tắt ở cuối; saveGame chặn luôn khi cờ bật
// (cả tick, ẩn/đóng tab lẫn lưu tay — lưu tay giữa lúc load cũng
// không có ý nghĩa). Nếu loadZone throw (fetch map lỗi) cờ dính true
// và mọi save đều dừng — chấp nhận được vì lúc đó game đã kẹt ở
// màn hình loading, không load được map nữa.
let zoneLoading = false;
async function loadZone(fileSlug: string, restore: Record<string, unknown> | null = null, preservePlayer = false, freshStart = false): Promise<void> {
  zoneLoading = true;
  loadingEl.style.display = 'flex';
  // PILLAR A4: sang quận mới thì về tầng trệt — tầng restore (nếu
  // có) áp lại ở cuối hàm, sau khi interior kích hoạt lại.
  playerFloor = 0;
  // loop3-gen-vanish: snapshot the zone being left BEFORE clearAll()
  // wipes its live generators — the old code snapshotted nothing, so
  // a portal / debug teleport (restore === null) lost them outright.
  // loop6-newgame-reset: NHƯNG nhân vật mới (freshStart) thì BỎ QUA
  // snapshot — startNewCharacterRun vừa dọn placedGenerators = [],
  // snapshot vô điều kiện sẽ ghi lại máy phát LIVE của nhân vật cũ
  // vào store rồi đặt lại chúng (bug "Chơi mới" giữ nguyên máy phát).
  // Đổi quận / teleport / continue / boot vẫn snapshot như cũ.
  const prevZone = state.zoneSlug;
  placedGenerators = prepareGeneratorStoreForLoad(placedGenerators, prevZone, liveGenerators(), freshStart);
  // loop7-build: tường gỗ — cùng mẫu snapshot-trước-clearAll như máy
  // phát (loop3-gen-vanish), cùng cờ freshStart như đợt 6: nhân vật
  // mới thì BỎ QUA snapshot, tường cũ biến mất cùng nhân vật cũ.
  placedWalls = prepareWallStoreForLoad(placedWalls, prevZone, liveWalls(), freshStart);
  // loop9-barricade-zone: ván chắn/cửa — cùng mẫu snapshot-trước-
  // clearAll như máy phát/tường gỗ, cùng cờ freshStart như đợt 6:
  // nhân vật mới thì BỎ QUA snapshot, ván chắn/cửa mở/cửa vỡ cũ
  // biến mất cùng nhân vật cũ (interiorMgr.reset + resetDoors ở
  // dưới xóa live state, nên snapshot phải chạy TRƯỚC chúng).
  barricadeStore = prepareBarricadeStoreForLoad(barricadeStore, prevZone, liveBarricades(), freshStart);
  // loop6-animals: same snapshot-before-clear for the live animals
  // + carcasses of the zone being left (a portal / debug teleport
  // must not respawn the population or lose the carcasses) — NHƯNG
  // nhân vật mới (freshStart) thì BỎ QUA snapshot như máy phát
  // (loop6-newgame-reset): startNewCharacterRun vừa dọn store về [],
  // snapshot vô điều kiện sẽ ghi lại thú LIVE của nhân vật cũ.
  if (!freshStart) {
    animalStore = snapshotAnimalStore(animalStore, prevZone, worldMgr.liveAnimals());
    animalCarcasses = snapshotCarcassStore(animalCarcasses, prevZone, worldMgr.carcasses);
  }
  state.zoneSlug = fileSlug;
  const res = await fetch(`/maps/${fileSlug}.json`);
  const map: GameMap = await res.json();
  currentMap = map;

  if (cityResult) {
    cityResult.disposeStreetSigns?.();
    scene.remove(cityResult.group);
    cityResult.group.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); });
  }
  labelsEl.innerHTML = '';
  labelNodes = [];

  cityResult = buildCity3D(map);
  // loop12-lights: quận mới build lại mesh vũng — áp lại độ ướt hiện
  // tại (mưa là thời tiết chung, không reset khi đổi quận).
  cityResult.setPuddleWetness(puddleWet);
  buildSpatialGrid(map);
  scene.add(cityResult.group);

  for (const lm of cityResult.landmarks) {
    const el = document.createElement('div');
    el.className = 'lm-label';
    el.textContent = lm.name;
    labelsEl.appendChild(el);
    labelNodes.push({ el, lm });
  }

  interiorMgr.reset(true);
  fxMgr.clearAll();
  worldMgr.clear();
  // loop5-lootrespawn: the loot book (containerLootCache +
  // lootedContainers) is NOT cleared here — its keys already carry
  // the zone, and wiping it on every zone change was half the dupe
  // (loot a container, portal out and back, it re-rolled fresh).
  // It is cleared only for a fresh character (startNewCharacterRun).
  drivingVehicle = null;
  fishing = null;
  refreshPlotMeshes();
  refreshCampfireVisuals();
  playerGroup.visible = true;
  state.currentBuilding = -1;
  hudIndoor.style.display = 'none';

  // Spawn on wide open street near center
  let bestD = Infinity;
  player.x = 0; player.z = 0;
  for (const r of map.roads) {
    if (r.w < 7) continue;
    for (const [rx, rz] of r.pts) {
      const d = Math.hypot(rx, rz);
      if (d < bestD && !hitBuildingFast(map, rx, rz) && !insideAnyWater(map, rx, rz)) {
        bestD = d; player.x = rx; player.z = rz;
      }
    }
  }

  // Spawn zombies scaled by difficulty
  const zMult = state.difficulty === 'apocalypse' ? 1.4 : state.difficulty === 'hard' ? 1.2 : 1.0;
  const targetZ = Math.min(MAX_ZOMBIES, Math.round(130 * zMult));
  zombies = [];
  // S3: mảng zombie bị thay mới → index cũ bỏ hết.
  zombieIndex.clear();
  zombieIndexLen = 0;
  zombieAi.resetZombieStates();
  zombieAi.resetDoors();
  // S9: dân số meta phải có TRƯỚC khi spawn — lần đầu của session
  // thì restore từ save (nếu có), không thì khởi tạo mới theo độ
  // khó; nhân vật mới đã init ở startNewCharacterRun, đổi quận
  // trong session thì giữ bản trong bộ nhớ (không tua lại theo save).
  if (!zombiePop) {
    const saveDiff = (restore?.state as { difficulty?: string } | undefined)?.difficulty;
    const diff = saveDiff === 'hard' || saveDiff === 'apocalypse' ? saveDiff : state.difficulty;
    zombiePop = deserializeZombiePop(restore?.zombieMeta as [string, MetaCell][] | undefined, diff);
  }
  // loop12-pillar2: live set mảnh kính đã dọn chỉ thuộc quận hiện tại
  // — xóa rồi applyBarricadesForZone đặt lại từ store ở cuối loadZone.
  clearedShardsLive.clear();
  // S9: spawn từ meta — mỗi điểm ứng cử chỉ spawn khi cell của nó
  // còn chỗ (live trong cell < meta count); zombie ghi metaCell +
  // fromMeta để giết trừ đúng cell gốc, khu đã dọn không spawn lại.
  const liveInCell = new Map<string, number>();
  for (let i = 0; i < targetZ; i++) {
    const r = map.roads[(i * 19 + 7) % map.roads.length];
    const pt = r.pts[Math.floor(r.pts.length / 2)];
    if (Math.hypot(pt[0] - player.x, pt[1] - player.z) < 28) continue;
    const key = metaCellKey(state.zoneSlug, pt[0], pt[1]);
    const cell = zombiePop.meta.get(key);
    const live = liveInCell.get(key) ?? 0;
    if (!cell || live >= cell.count) continue;
    liveInCell.set(key, live + 1);
    const roll = i % 12;
    const kind: ZombieKind = roll === 0 ? 'brute' : roll <= 2 ? 'runner' : 'walker';
    const maxHp = Math.round((kind === 'brute' ? 150 : kind === 'runner' ? 50 : 70) * zMult);
    const speed = kind === 'brute' ? 2.5 : kind === 'runner' ? 5.2 : 3.0;
    const a = (i * 2.39996) % (Math.PI * 2);
    zombies.push({ x: pt[0], z: pt[1], vx: Math.cos(a), vz: Math.sin(a), hp: maxHp, maxHp, speed, kind, scale: kind === 'brute' ? 1.4 : 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: i, fromMeta: true, metaCell: key });
    zombieIndex.insert(zombies.length - 1, pt[0], pt[1]); // S3 (i là vòng lặp, có `continue` nên slot = length - 1)
  }

  vehicleMgr.spawnForMap(map, player.x, player.z, (x, z) => hitBuildingFast(map, x, z));
  // loop6-animals: rabbit count follows the game day (5 + 1 per
  // erosion stage); stored animals for the zone are restored by
  // restoreAnimals below, after the save merge.
  worldMgr.spawnForMap(map, player.x, player.z, (x, z) => hitBuildingFast(map, x, z), { day: state.day });
  // loop5-barter: túi + trust NPC roll mới cho quận này; khối restore
  // bên dưới sẽ ghi đè bằng save nếu có (save cũ không có thì giữ
  // bản roll mới này).
  npcBarter = worldMgr.npcs.map((_, i) => freshNpcBarter3D(npcBarterRoleForIndex(i), Math.random));
  const zId = SLUG_TO_ZONE[fileSlug] ?? 'hoang_cau';
  const portals = findZonePortals(map, { zones: ['hoang_cau', 'pho_co', 'ga_hanoi', 'bach_mai'] }, zId);
  fxMgr.setZonePortals(portals.map((p) => ({ to: p.to, slug: ZONE_TO_SLUG[p.to], label: p.label, x: p.x, z: p.y })));
  // loop2-radio: radio cố định trên bàn đồn công an gần điểm xuất
  // phát nhất của quận (POI kind 'police'); quận không có đồn thì
  // không có điểm này — radio còn lại nằm trong hầm trú.
  const policePoi = map.pois
    .filter((p) => p.kind === 'police')
    .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.z) - Math.hypot(b.x - player.x, b.y - player.z))[0];
  policeRadioSpot = policePoi
    ? { x: policePoi.x, z: policePoi.y, name: policePoi.name || 'Đồn công an' }
    : null;

  // PILLAR A4: tầng lưu trong save — chỉ ghi nhận trong khối
  // restore, áp dụng ở cuối loadZone sau khi interior kích hoạt lại
  // (cần nhà chứa vị trí restore để kẹp tầng theo số tầng thật).
  let restoreFloor = 0;
  if (restore) {
    Object.assign(state, restore.state as object);
    deep = { ...createDeepSurvival(), ...(restore.deep as object) };
    med3d = deserializeMedical3d(restore.med3d, state.bleeding);
    state.bleeding = isBleeding(med3d);
    lastKnoxStage = knoxStage(med3d);
    inventory = (restore.inventory as InvStack[]) ?? [];
    // loop9-hidecraft: túi load từ save gán thẳng (không qua addItem)
    // nên tính lại sức chứa — bao da trong túi phải +4 kg ngay.
    recalcMaxWeight();
    // loop10-autosave: tọa độ 0 là vị trí hợp lệ (gần tâm bản đồ) —
    // `Number(x) || player.x` cũ coi 0 là thiếu và giữ điểm spawn
    // ngẫu nhiên của loadZone, nên Tiếp tục từ save ở (0, z) đáp
    // sai chỗ (autotest autosave bắt được: save (0, -14) load ra
    // (-11.90, -14)). Chỉ giữ vị trí hiện tại khi save thiếu/không
    // phải số; yaw 0 cũng hợp lệ nên cùng cách kiểm.
    const rx = Number(restore.x);
    if (Number.isFinite(rx)) player.x = rx;
    const rz = Number(restore.z);
    if (Number.isFinite(rz)) player.z = rz;
    const ry = Number(restore.yaw);
    if (Number.isFinite(ry)) player.yaw = ry;
    // PILLAR A4: đọc tầng từ save (field optional `floor` — save
    // cũ không có thì 0 = tầng trệt; áp dụng ở cuối loadZone).
    restoreFloor = Number.isFinite(Number(restore.floor)) ? Math.floor(Number(restore.floor)) : 0;
    // loop9-barricade-zone: ván chắn/cửa/cửa sổ per-zone (xem
    // build3d.ts) — save mới gom hết vào `barricades` (BarricadeSave[]
    // tag zone, mọi quận); save cũ giữ 6 field bIdx trần — gộp hết
    // vào cùng store theo quận của save, rồi đặt lại thực sự ở cuối
    // loadZone cho quận đang vào (cả hai đường restore/null-restore,
    // như máy phát đợt 3). KHÔNG restore trực tiếp vào interiorMgr /
    // zombieAi ở đây: bIdx trần của quận khác là nhà khác, và reset()
    // ở trên vừa xóa live state — apply ở cuối hàm lo phần đó.
    {
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      barricadeStore = mergeBarricadeSave(barricadeStore, restore.barricades, saveZone);
      barricadeStore = mergeLegacyBarricadeSave(barricadeStore, restore, saveZone);
    }
    if (Array.isArray(restore.searchedFurn)) for (const k of restore.searchedFurn) interiorMgr.searchedFurn.add(String(k));
    // loop5-lootrespawn: restore the loot book (validated — junk
    // entries dropped). This is what the old code never did: it
    // restored searchedFurn but the loot roll never read it, so a
    // searched container re-rolled fresh loot on every load (dupe).
    // An old save has neither field and loads with empty maps.
    lootedContainers = parseLootedDays(restore.lootedContainers);
    containerLootCache = parseContainerLoot(restore.containerLoot);
    if (Array.isArray(restore.walls)) {
      // loop7-build: merge tường của save vào store per-zone (save cũ
      // không `zone` thì thuộc quận của save) — đặt lại thực sự ở
      // cuối loadZone, cho quận đang vào, trên CẢ hai đường (restore
      // và portal/teleport null-restore), như máy phát đợt 3.
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      placedWalls = mergeWallSave(placedWalls, restore.walls, saveZone);
    }
    // loop3-gen-vanish: merge the save's generators into the
    // per-zone store (old saves have no `zone` — they belong to the
    // save's zone). The actual re-place happens below, for the zone
    // being entered, on BOTH the restore and the null-restore path.
    if (Array.isArray(restore.generators)) {
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      placedGenerators = mergeGeneratorSave(placedGenerators, restore.generators, saveZone);
    }
    if (Array.isArray(restore.lootedBunkers)) for (const bi of restore.lootedBunkers) if (worldMgr.bunkers[Number(bi)]) worldMgr.bunkers[Number(bi)].looted = true;
    if (Array.isArray(restore.recruitedNpcs)) for (const ni of restore.recruitedNpcs) if (worldMgr.npcs[Number(ni)]) worldMgr.npcs[Number(ni)].recruited = true;
    // loop5-barter: trust + túi NPC (save cũ không có thì giữ bản
    // roll mới ở trên; mục hỏng thì roll lại mục đó).
    if (restore.npcBarter !== undefined) npcBarter = deserializeNpcBarter3D(restore.npcBarter, worldMgr.npcs.length, Math.random);
    // loop1-farming: restore plots (validate + normalise; a save
    // without plots just starts with an empty farm).
    if (Array.isArray(restore.plots)) {
      farmPlots = (restore.plots as Partial<Plot3D>[]).filter((p): p is Plot3D =>
        !!p && Number.isFinite(p.x) && Number.isFinite(p.z) &&
        typeof p.progress === 'number' && typeof p.water === 'number');
      for (const p of farmPlots) {
        p.crop = p.crop ?? null;
        p.dryDays = p.dryDays ?? 0;
        p.dead = p.dead === true;
        p.water = Math.max(0, Math.min(100, p.water));
        p.progress = Math.max(0, Math.min(1, p.progress));
      }
      farmVersion++;
      refreshPlotMeshes();
    }
    if (typeof restore.farmLastDay === 'number') farmLastDay = restore.farmLastDay;
    // loop4-forage: restore traps (validate + normalise; a save
    // without traps just starts with no traps). Zone-less entries
    // belong to the save's zone; nextTrapId restarts past the max
    // stored id so ids stay stable across loads.
    if (Array.isArray(restore.traps)) {
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      forageTraps = mergeTrapSave([], restore.traps, saveZone);
      nextTrapId = forageTraps.reduce((m, t) => Math.max(m, t.id), 0) + 1;
      trapLastDay = state.day;
    }
    // loop2-vehicles: khôi phục tình trạng + chìa + cốp xe đã lưu.
    vehicleMgr.applySave(restore.vehicles);
    // loop2-cooking: restore campfires + spoil clocks (a save
    // without them just starts with no fires / fresh clocks).
    if (Array.isArray(restore.cookingCampfires)) {
      for (const c of restore.cookingCampfires as { x: number; z: number; fuel?: number; zone?: string }[]) {
        if (!Number.isFinite(c.x) || !Number.isFinite(c.z)) continue;
        campfires.push(newCampfire3D(c.x, c.z, c.fuel ?? 0, absGameMinutes(), c.zone));
      }
    }
    if (restore.cookingSpoil && typeof restore.cookingSpoil === 'object') {
      cookingSpoil = {};
      for (const [id, day] of Object.entries(restore.cookingSpoil as Record<string, unknown>)) {
        if (typeof day === 'number' && Number.isFinite(day)) cookingSpoil[id] = day;
      }
      pruneSpoilMap3D(cookingSpoil, inventory.map((s) => s.id));
    }
    // loop4-e-hijack: restore tainted dishes (old saves have none).
    if (restore.cookingTainted && typeof restore.cookingTainted === 'object') {
      cookingTainted = {};
      for (const [id, e] of Object.entries(restore.cookingTainted as Record<string, unknown>)) {
        if (e && typeof e === 'object') {
          const n = (e as { n?: unknown }).n;
          const stage = (e as { stage?: unknown }).stage;
          if (typeof n === 'number' && Number.isFinite(n) && (stage === 'stale' || stage === 'rotten')) cookingTainted[id] = { n, stage };
        }
      }
      pruneTaintedDishes3D(cookingTainted, ownedDishQty);
    }
    // loop2-radio: restore trạng thái radio (save cũ thiếu -> mới).
    radio = deserializeRadio(restore.radio);
    // loop5-trader: restore vị trí hôm nay + stock (save cũ thiếu ->
    // fresh; ngày lệch thì tickTrader roll lại ngay sau loadZone).
    trader = deserializeTrader(restore.trader);
    // loop6-radioquest: restore nhiệm vụ cứu trợ (save cũ thiếu ->
    // không nhiệm vụ mở; ngày lệch thì ensureQuestForDay roll lại
    // / hết hạn ngay sau loadZone).
    quest = deserializeQuest(restore.radioQuest);
    // loop9-escape: restore chiến dịch thoát (save cũ thiếu -> idle;
    // ngày lệch thì ensureEscapeForDay kích hoạt / checkPrep lại
    // ngay sau loadZone; đang 'wait' mà load giữa ngày bay thì
    // runHourlyTick vẫn đón đúng giờ vì hordeSpawnedDay lưu trong save).
    escape = deserializeEscape(restore.escape);
    // loop7-sleep: restore đêm sàn/xe + mốc uống rượu + báo thức
    // (save cũ thiếu -> fresh; sanitize trong sleep3d.ts).
    sleepSave = sleepSaveFromSave(restore.sleep as SleepSave3D | undefined);
    // loop7-siege: restore trạng thái đêm công thành (save cũ thiếu
    // -> không đêm nào; load giữa đêm thì spawn lại bầy ở cuối
    // loadZone — chỉ số zombie cũ vô nghĩa vì loadZone spawn mới).
    siege = deserializeSiege(restore.siege);
    // loop12-A3: restore đồ đang mặc (save cũ thiếu -> mặc trống;
    // parse chặn id lạ / slot sai / độ bền ngoài [1, max]).
    clothingWorn = parseClothingSave(restore.clothing);
    refreshPlayerClothing();
    // loop5-supplydrop: restore thùng tiếp tế per-zone (save cũ thiếu
    // -> không thùng nào; thùng đã mở trong save giữ nguyên đã mở).
    if (Array.isArray(restore.supplyDrops)) {
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      supplyDrops = mergeSupplyDropSave([], restore.supplyDrops, saveZone);
      nextSupplyDropId = supplyDrops.reduce((m, c) => Math.max(m, c.id), 0) + 1;
    }
    // loop12-pillar2: restore xác zombie + nhà đang hú còi (save cũ
    // thiếu -> không xác / không còi nào; xác hết hạn thì merge bỏ).
    if (Array.isArray(restore.corpses)) {
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      corpses = mergeCorpseSave([], restore.corpses, saveZone, state.day);
      nextCorpseId = corpses.reduce((m, c) => Math.max(m, c.id), 0) + 1;
    }
    if (Array.isArray(restore.alarms)) {
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      houseAlarms = mergeAlarmSave([], restore.alarms, saveZone, nowAbsMin());
    }
    // loop6-animals: restore live animals + carcasses per-zone (old
    // saves have neither — they keep the fresh spawn from
    // spawnForMap above; zone-less entries belong to the save's zone).
    if (Array.isArray(restore.animals)) {
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      animalStore = mergeAnimalSave(animalStore, restore.animals, saveZone);
    }
    if (Array.isArray(restore.animalCarcasses)) {
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      animalCarcasses = mergeCarcassSave(animalCarcasses, restore.animalCarcasses, saveZone);
    }
    // loop10-dog: restore chó đồng hành (save cũ thiếu -> không chó
    // nào, ensureDogsForZone ở cuối loadZone spawn chó hoang mới;
    // chó thuần đi theo người chơi nên zone ghi lại ở đó).
    if (Array.isArray(restore.dogs)) {
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      dogs = mergeDogSave(dogs, restore.dogs, saveZone, (id) => id in ITEMS);
      nextDogId = dogs.reduce((m, d) => Math.max(m, d.id), 0) + 1;
    }
    // loop6-rainbarrel: restore thùng mưa per-zone (save cũ thiếu ->
    // không thùng nào; mảng rainBarrels không bị loadZone wipe nên
    // merge thẳng vào store, như traps).
    if (Array.isArray(restore.rainBarrels)) {
      const saveZone = (restore.state as { zoneSlug?: string } | undefined)?.zoneSlug ?? fileSlug;
      rainBarrels = mergeRainBarrelSave([], restore.rainBarrels, saveZone);
    }
  } else if (!preservePlayer) {
    // Fresh start already configured by startNewGame()
  }
  farmLastDay = state.day;
  // loop6-rainbarrel: reset the rain-fill clock on every zone load
  // (same point as farmLastDay) so the first tick after a teleport
  // does not bill the whole trip as rain time.
  barrelLastAbsMin = nowAbsMin();
  // loop7-siege: mưa/bão theo lịch ngày (không chờ tới 06:00) để
  // load giữa ngày bão thì trời vẫn mưa, thùng vẫn hứng gấp đôi.
  {
    const stormToday = stormWillHappen(state.day);
    fxMgr.setRaining(rainWillFall(state.day) || stormToday);
    fxMgr.setStorm(stormToday);
  }
  // loop7-siege: load giữa đêm công thành (save giữ siege.day +
  // spawned, nhưng zombie đã spawn lại mới khi loadZone) thì spawn
  // lại cả bầy — sự kiện tiếp tục, không reset.
  if (siege.day >= 0 && siege.spawned && !siege.dispersed
    && siegeNightOngoing(siege.day, state.day, Math.floor(state.gameMinutes / 60))) {
    const n = spawnSiegeHorde();
    if (n > 0) showToast(`🧟 Đêm công thành vẫn đang diễn ra — ${n} zombie đang kéo về phía bạn!`);
  }
  // loop3-gen-vanish: re-place this zone's stored generators (fuel =
  // stored level; a dry one restores switched off via
  // newGeneratorFuel). Runs on both paths — portal / debug teleport
  // pass restore === null, which is exactly where they used to vanish.
  for (const g of generatorsForZone(placedGenerators, fileSlug)) fxMgr.placeGenerator(g.x, g.z, g.fuel, absGameMinutes());
  // loop7-build: đặt lại tường của quận đang vào (chạy trên cả hai
  // đường — portal / debug teleport pass restore === null, chính là
  // chỗ tường từng biến mất).
  for (const w of wallsForZone(placedWalls, fileSlug)) fxMgr.placeWall(w.x, w.z, w.yaw);
  // loop9-barricade-zone: đặt lại ván chắn/cửa/cửa sổ của quận đang
  // vào (chạy trên cả hai đường — portal / debug teleport pass
  // restore === null, chính là chỗ ván từng biến mất).
  applyBarricadesForZone(barricadesForZone(barricadeStore, fileSlug));
  // loop2-cooking: visuals follow the restored fires (zone-filtered).
  refreshCampfireVisuals();
  // loop4-forage: trap visuals follow the restored traps
  // (zone-filtered). Runs on both paths — portal / debug teleport
  // pass restore === null, and the plain forageTraps array was never
  // wiped, so the visuals just need rebuilding for this zone.
  refreshTrapVisuals();
  // loop6-rainbarrel: barrel visuals follow the restored barrels
  // (zone-filtered, same plain-array pattern as traps).
  refreshBarrelVisuals();
  // loop5-lootrespawn: rebuild the grey searched marks for this
  // zone from the loot book (reset above wiped them; the restore
  // block re-added only the old format's entries).
  syncSearchedFurnVisual();
  // loop5-trader: mesh thương nhân theo quận/ngày hiện tại (ngày lệch
  // sau load save thì ensureTraderForDay roll lại trong này).
  refreshTraderVisual();
  // loop6-radioquest: mesh người nhờ giúp theo quận/ngày hiện tại
  // (ngày lệch sau load save thì ensureQuestForDay roll lại / hết
  // hạn trong này).
  refreshQuestVisual();
  // loop5-supplydrop: crate visuals follow the restored crates
  // (zone-filtered, unopened only). Runs on both paths like traps.
  refreshSupplyDropVisuals();
  // loop12-pillar2: xác của quận đang vào (plain store, không bị
  // loadZone wipe — chỉ cần vẽ lại visual) + mảnh kính đã dọn của
  // quận này đã đặt lại vào clearedShardsLive trong
  // applyBarricadesForZone ở trên.
  refreshCorpseVisuals();
  // loop6-animals: restore this zone's stored animals + carcasses
  // (runs on both paths — portal / debug teleport pass restore ===
  // null, which is exactly where they used to respawn fresh). When
  // the store has nothing for the zone, the fresh spawn from
  // spawnForMap above stands.
  {
    const stored = animalsForZone(animalStore, fileSlug);
    if (stored.length > 0) worldMgr.restoreAnimals(stored, carcassesForZone(animalCarcasses, fileSlug));
  }
  // loop10-dog: chó thuần đi theo người chơi qua đổi quận + chó
  // hoang top-up 2/quận (chạy trên cả hai đường — portal / debug
  // teleport pass restore === null, chính là chỗ chó từng biến mất
  // nếu sống trong worldMgr).
  ensureDogsForZone(fileSlug);

  playerGroup.position.set(player.x, 0, player.z);
  cam.targetX = player.x;
  cam.targetZ = player.z;
  interiorMgr.refreshNearbyDoors(map, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), true);
  // loop11-lootdupe: kích hoạt lại interior theo vị trí người chơi.
  // loadZone reset() xóa interior đang hiện, còn animate() chỉ dựng
  // lại nó khi nhà chứa người chơi ĐỔI — nhưng save lưu trong nhà sẽ
  // restore state.currentBuilding về đúng nhà đó, nên sau Continue
  // trên heap mới người chơi đứng trong nhà mà getActive() vẫn null
  // mãi: không prompt lục tủ, [E] làm việc khác, tủ đã lục trông như
  // reset (đây là mặt "load lại roll mới" người chơi thấy — sổ loot
  // thì vẫn còn, nhưng tủ không mở được cho tới khi ra/vào lại nhà).
  // Kích hoạt ngay tại đây khi người chơi đang trong nhà, trên cả hai
  // đường restore / portal-teleport; ngoài trời là no-op
  // (findContainingBuilding trả -1, interior vẫn null như cũ).
  {
    const inB0 = interiorMgr.findContainingBuilding(map, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2));
    if (inB0 >= 0) {
      state.currentBuilding = inB0;
      cityResult?.setCutawayBuilding(inB0);
      interiorMgr.setActiveBuilding(map, inB0);
      hudIndoor.style.display = 'block';
      hudIndoor.textContent = indoorHudText(inB0);
      // PILLAR A4: restore tầng sau load — kẹp theo số tầng thật
      // của nhà đang đứng (save tầng 2 trong nhà 1 tầng thì về
      // trệt); silent = không toast, không save lại (đang trong
      // loadZone, saveGame cũng bị cờ zoneLoading chặn).
      if (restoreFloor > 0) applyFloor(clampFloor(restoreFloor, buildingFloorCount3D(map.buildings[inB0])), true);
    }
  }
  // Sky follows the clock, not a hardcoded day: crossing zones at night
  // (portal or debug teleport) used to flash bright daylight until the
  // next hour change even though the clock said 20:xx.
  applySkyLighting(debugModeForHour(Math.floor(state.gameMinutes / 60)));
  syncHud();
  // loop11-eyefix6 (b): every zone change (portal / debug teleport /
  // spawn / continue / new game) funnels through here — refresh the
  // street label for the final position NOW, not on the next 1.2 s
  // throttle tick, and restart the throttle so it does not rewrite
  // the same name a frame later.
  refreshStreetLabel();
  streetAcc = 0;
  loadingEl.style.display = 'none';
  zoneLoading = false;
}

// --- Menu & Character Creation UI Wiring ------------------------------------
function calcTraitPts(): number {
  const occ = OCCUPATIONS.find((o) => o.id === selectedOcc)!;
  let pts = occ.pts;
  for (const tid of selectedTraits) pts += TRAITS.find((t) => t.id === tid)?.cost ?? 0;
  return pts;
}

function renderCreationUI(): void {
  const occEl = document.getElementById('occ-list')!;
  occEl.innerHTML = OCCUPATIONS.map((o) =>
    `<div class="pick-item ${o.id === selectedOcc ? 'selected' : ''}" data-occ="${o.id}">
      <b><span>${o.name}</span><span class="${o.pts >= 0 ? 'pts-pos' : 'pts-neg'}">${o.pts >= 0 ? '+' + o.pts : o.pts}</span></b>
      <small>${o.desc}</small>
    </div>`,
  ).join('');
  occEl.querySelectorAll('.pick-item').forEach((el) => el.addEventListener('click', () => { selectedOcc = el.getAttribute('data-occ')!; renderCreationUI(); }));

  const trEl = document.getElementById('trait-list')!;
  trEl.innerHTML = TRAITS.map((t) =>
    `<div class="pick-item ${selectedTraits.has(t.id) ? 'selected' : ''}" data-tr="${t.id}">
      <b><span>${t.name}</span><span class="${t.cost >= 0 ? 'pts-pos' : 'pts-neg'}">${t.cost >= 0 ? '+' + t.cost : t.cost}</span></b>
      <small>${t.desc}</small>
    </div>`,
  ).join('');
  trEl.querySelectorAll('.pick-item').forEach((el) => el.addEventListener('click', () => {
    const id = el.getAttribute('data-tr')!;
    if (selectedTraits.has(id)) selectedTraits.delete(id); else selectedTraits.add(id);
    renderCreationUI();
  }));

  const pts = calcTraitPts();
  const ptsEl = document.getElementById('trait-pts')!;
  ptsEl.textContent = String(pts);
  ptsEl.className = pts >= 0 ? 'pts-pos' : 'pts-neg';
}

function enterPlayingPhase(): void {
  gamePhase = 'playing';
  screenMenu.style.display = 'none';
  screenCreate.style.display = 'none';
  hudEl.style.display = 'block';
  camMode = 'follow';
  cam.dist = 42;
  syncHud();
}

async function startNewCharacterRun(): Promise<void> {
  if (calcTraitPts() < 0) return showToast('⚠️ Điểm đặc điểm phải ≥ 0 mới bắt đầu được!');
  const occ = OCCUPATIONS.find((o) => o.id === selectedOcc)!;
  state.charName = (document.getElementById('char-name') as HTMLInputElement).value.trim() || 'Nguyễn Minh';
  state.occupation = occ.id;
  state.traits = [...selectedTraits];
  state.difficulty = selectedDiff;
  state.maxHp = occ.id === 'firefighter' ? 115 : 100;
  state.hp = state.maxHp;
  state.stamina = 100; state.food = 100; state.water = 100;
  state.bleeding = false; state.kills = 0; state.day = 1; state.gameMinutes = 9 * 60;
  state.dead = false; state.tut = [false, false, false, false, false];
  state.meleeMult = (occ.id === 'firefighter' ? 1.2 : 1.0) * (selectedTraits.has('strong') ? 1.15 : 1.0)
    * (selectedTraits.has('brave') ? 1.15 : 1.0) * (selectedTraits.has('cowardly') ? 0.85 : 1.0);
  state.maxWeight = 12.0 + (selectedTraits.has('strong') ? 4 : 0) - (selectedTraits.has('weak') ? 2 : 0);
  deep = createDeepSurvival();
  // loop2-content: nghề cho Lv.2 kỹ năng ngay từ đầu (140 XP = 80 + 60×1,
  // đúng công thức xpForNextLevel(1)) — farmer/chef Sinh tồn, nurse Y tế,
  // electrician Cơ khí.
  {
    const occSkill: Record<string, SkillKey> = { farmer: 'survival', chef: 'survival', nurse: 'medical', electrician: 'mechanics' };
    const sk = occSkill[occ.id];
    if (sk) grantSkillXp(deep, sk, 140);
  }
  med3d = freshMedical3d();
  lastKnoxStage = 'none';
  // loop12-A3: nhân vật mới mặc trống (đồ cũ của nhân vật trước
  // không thừa hưởng sang — như radio/trader ở dưới).
  clothingWorn = freshClothing();
  refreshPlayerClothing();
  // loop4-radio-on: nhân vật mới thì radio về trạng thái mới (không
  // thừa hưởng listening/log/radio cố định đã nhặt của nhân vật cũ).
  radio = freshRadio3d();
  // loop6-newgame-reset: thương nhân cũng về mới — ensureTraderForDay
  // chỉ roll lại khi ĐỔI ngày, nên chết cùng ngày (ví dụ ngày 1 bị cắn
  // chết) mà không reset thì nhân vật mới thấy đúng stock đã mua cạn
  // + đúng chỗ đứng của nhân vật cũ. Fresh rồi loadZone roll lại
  // stock ngày 1 chuẩn qua ensureTraderForDay trong refreshTraderVisual.
  trader = freshTrader3d();
  // loop6-newgame-reset: các state lẻ còn sót — đèn pin (không thì nhân
  // vật mới sinh ra đã bật đèn dù chưa có đèn), trực thăng đang bay,
  // giỏ barter/trader đang chọn dở, mục loot đang mở, tiếng đập cửa,
  // timer hiệu ứng. NPC barter roll mới trong loadZone; zombie /
  // xe / hầm / cửa / tường dọn trong loadZone (clearAll + spawn mới).
  // loop7-siege: nhân vật mới thì lịch công thành/bão về mới (lịch là
  // hàm hash theo ngày nên tự reset theo ngày 1 — chỉ cần dọn state
  // đêm đang diễn ra của nhân vật cũ).
  siege = freshSiege3d();
  siegeZombieIdx = [];
  // S9: nhân vật mới thì dân số zombie về mới (900 con theo độ khó) —
  // nhân vật cũ giết bao nhiêu cũng không thừa hưởng sang.
  zombiePop = initZombiePop(state.difficulty);
  // loop9-escape: nhân vật mới thì chiến dịch thoát về idle (ngày 5
  // đài mới báo lại) — không thừa hưởng bước / đồ bàn giao / số
  // chuyến lỡ của nhân vật cũ; gameWon về false để save lại chạy.
  escape = freshEscape3d();
  escapeVisualKey = '';
  escapeZombieIdx = [];
  gameWon = false;
  // loop12-lights: nhân vật mới thì vũng khô hẳn (không thừa hưởng
  // độ ướt của nhân vật cũ).
  puddleWet = 0;
  state.flashlightOn = false;
  document.getElementById('btn-flash')!.classList.remove('active');
  heliWasActive = false;
  heliPullAcc = 0;
  activeBarterNpc = -1;
  barterSelPlayer.clear();
  barterSelNpc.clear();
  for (const k of Object.keys(tradeBuy)) delete tradeBuy[k];
  for (const k of Object.keys(tradePay)) delete tradePay[k];
  activeLootTarget = null;
  lastDoorBangAtMs = 0;
  state.atkCd = 0; state.slashTimer = 0; state.muzzleTimer = 0; state.hurtTimer = 0;
  inventory = [];
  farmPlots = [];
  farmLastDay = 1;
  fishing = null;
  // loop2-cooking: fresh character, no fires and no spoil clocks.
  campfires = [];
  cookingSpoil = {};
  cookingTainted = {};
  // loop3-gen-vanish: fresh character, no placed generators anywhere.
  placedGenerators = [];
  // loop7-build: fresh character, no placed walls anywhere (cùng
  // mẫu máy phát — loadZone freshStart=true cũng bỏ qua snapshot
  // nên tường LIVE của nhân vật cũ không hồi sinh lại).
  placedWalls = [];
  // loop9-barricade-zone: fresh character, no barricades / open or
  // broken doors anywhere (cùng mẫu máy phát/tường — loadZone
  // freshStart=true cũng bỏ qua snapshot nên ván chắn LIVE của nhân
  // vật cũ không hồi sinh lại).
  // loop10-smashed-windows: kính vỡ nằm trong cùng store nên cũng
  // sạch theo — nhân vật mới bắt đầu với mọi kính còn nguyên.
  barricadeStore = [];
  // loop4-forage: fresh character, no traps anywhere.
  forageTraps = [];
  trapLastDay = 1;
  nextTrapId = 1;
  // loop6-rainbarrel: fresh character, no rain barrels anywhere.
  rainBarrels = [];
  barrelVersion = 0;
  barrelLastAbsMin = 0;
  // loop5-lootrespawn: fresh character, no loot history anywhere.
  containerLootCache.clear();
  lootedContainers.clear();
  // loop5-supplydrop: fresh character, no supply crates anywhere.
  supplyDrops = [];
  nextSupplyDropId = 1;
  // loop12-pillar2: fresh character, no corpses / ringing alarms
  // anywhere (xác + còi của nhân vật cũ biến mất cùng nhân vật cũ).
  corpses = [];
  nextCorpseId = 1;
  houseAlarms = [];
  lastCorpsePurgeDay = 1;
  clearedShardsLive.clear();
  refreshCorpseVisuals();
  // loop6-animals: fresh character, no live animals / carcasses
  // anywhere. The live worldMgr animals are cleared too, so the
  // start-of-loadZone snapshot (which runs before clearAll) cannot
  // resurrect the old character's animals into the fresh store.
  animalStore = [];
  animalCarcasses = [];
  // loop10-dog: fresh character, no dogs anywhere (chó thuần của
  // nhân vật cũ không đi theo nhân vật mới; mesh dọn cùng).
  dogs = [];
  nextDogId = 1;
  dogVersion++;
  refreshDogMeshes();
  // loop7-sleep: fresh character, không đêm sàn cũ / mốc rượu cũ /
  // giờ báo thức cũ.
  sleepSave = freshSleepSave3D();
  animalTrickleT = 0;
  worldMgr.clear();
  refreshSupplyDropVisuals();
  refreshCampfireVisuals();
  refreshPlotMeshes();
  refreshTrapVisuals();
  refreshBarrelVisuals();
  state.equippedId = null;
  localStorage.removeItem(SAVE_KEY);
  // loop11-starter: bộ đồ khởi đầu chung 2D GĐ82 (UNIVERSAL_START)
  // cấp TRƯỚC kit nghề — katana đứng đầu nên tự thành vũ khí đang
  // cầm; kit nghề cộng thêm trên cùng (công an/thợ cơ khí đã gọn
  // lại trong OCCUPATIONS để tổng không vượt trần Weak 10 kg).
  // (Cấp đồ đặt SAU removeItem: check_autosave3d.mjs chỉ đọc
  // 6000 ký tự đầu của hàm này, removeItem phải nằm trong đó.)
  for (const s of UNIVERSAL_START) addItem(s.id, s.qty);
  for (const s of occ.start) addItem(s.id, s.qty);
  // loop6-newgame-reset: freshStart=true — loadZone BỎ QUA snapshot
  // rời-quận (xem newgame3d.ts), nếu không máy phát của nhân vật cũ
  // sẽ được snapshot lại vào store vừa dọn rồi đặt lại ra thế giới.
  await loadZone('hoang-cau', null, false, true);
  enterPlayingPhase();
  showToast(`☣️ Ngày 1 tại Hồ Hoàng Cầu, Hà Nội 2026 — Hãy bắt đầu Nhiệm vụ mở đầu!`);
}

// Menu buttons
document.querySelectorAll('.diff-btn').forEach((b) => b.addEventListener('click', () => {
  selectedDiff = b.getAttribute('data-diff') as typeof selectedDiff;
  document.querySelectorAll('.diff-btn').forEach((x) => x.classList.toggle('active', x === b));
}));
document.getElementById('menu-new')!.addEventListener('click', () => {
  gamePhase = 'create';
  // loop11-eyefix6 (c): reset the picks on EVERY open — selectedOcc /
  // selectedDiff / selectedTraits are module-level and used to survive
  // into the next character, so the 2nd character defaulted to the
  // previous occupation (e.g. Nông dân) instead of Người dân Hà Nội.
  // The diff-button highlight is reset to match (Sinh tồn / normal).
  selectedOcc = 'unemployed';
  selectedDiff = 'normal';
  selectedTraits.clear();
  document.querySelectorAll('.diff-btn').forEach((x) => x.classList.toggle('active', x.getAttribute('data-diff') === 'normal'));
  screenMenu.style.display = 'none';
  screenCreate.style.display = 'flex';
  renderCreationUI();
});
menuContinueBtn.addEventListener('click', async () => {
  const sv = readSave();
  if (!sv) return;
  const slug = ((sv.state as { zoneSlug?: string })?.zoneSlug) || 'hoang-cau';
  await loadZone(slug, sv, false);
  enterPlayingPhase();
  showToast(`💾 Đã tiếp tục lượt chơi (Ngày ${state.day})`);
});
document.getElementById('menu-coop')!.addEventListener('click', () => {
  const code = window.prompt('Nhập mã phòng Co-op 3D (2–4 người):', 'HN2026');
  if (code) coopMgr.connect(code, (m) => showToast(m));
});
document.getElementById('menu-help')!.addEventListener('click', () => {
  const box = document.getElementById('menu-help-box')!;
  box.style.display = box.style.display === 'none' ? 'block' : 'none';
});
document.getElementById('create-back')!.addEventListener('click', () => {
  gamePhase = 'menu'; screenCreate.style.display = 'none'; screenMenu.style.display = 'flex';
});
document.getElementById('create-start')!.addEventListener('click', () => startNewCharacterRun());

// In-game HUD & Modal buttons
document.getElementById('btn-inv')!.addEventListener('click', () => toggleModal(modalInv, renderInventoryModal));
document.getElementById('btn-health')!.addEventListener('click', () => toggleModal(modalHealth, renderHealthModal));
document.getElementById('btn-skills')!.addEventListener('click', () => toggleModal(modalSkills, renderSkillsModal));
document.getElementById('btn-craft')!.addEventListener('click', () => toggleModal(modalCraft, renderCraftModal));
document.getElementById('btn-map')!.addEventListener('click', () => toggleMapOverview());
document.getElementById('btn-radio')!.addEventListener('click', () => toggleModal(modalRadio, renderRadioModal));
// loop5-trader: nút Đổi trong modal thương nhân (gắn 1 lần; trạng thái
// giỏ đọc tại lúc bấm, nút tự disable khi chưa ngang giá).
document.getElementById('trader-do')!.addEventListener('click', () => executeTraderTrade());
/** loop2-content: bật đèn pin cần có Đèn pin trong túi (vanilla: phải có
 *  đèn mới bật được); tắt thì lúc nào cũng được. Đuốc cầm tay tự sáng
 *  (xem vòng render) nên không qua đây. */
function toggleFlashlight(): void {
  if (!state.flashlightOn && countItem('flashlight') <= 0) return showToast('🔦 Cần Đèn pin trong túi mới bật được đèn! (lục tủ tìm)');
  state.flashlightOn = !state.flashlightOn;
  document.getElementById('btn-flash')!.classList.toggle('active', state.flashlightOn);
}
document.getElementById('btn-flash')!.addEventListener('click', () => {
  toggleFlashlight();
});
document.getElementById('btn-pause')!.addEventListener('click', () => toggleModal(modalPause));
document.getElementById('pause-resume')!.addEventListener('click', () => closeAllModals());
document.getElementById('pause-save')!.addEventListener('click', () => { saveGame(false); closeAllModals(); });
document.getElementById('pause-menu')!.addEventListener('click', () => {
  saveGame(true); closeAllModals(); hideInteractPrompt(); gamePhase = 'menu'; hudEl.style.display = 'none';
  menuContinueBtn.style.display = readSave() ? 'block' : 'none'; screenMenu.style.display = 'flex';
});
document.getElementById('btn-respawn')!.addEventListener('click', () => {
  closeAllModals(); hideInteractPrompt(); gamePhase = 'menu'; hudEl.style.display = 'none';
  menuContinueBtn.style.display = 'none'; screenMenu.style.display = 'flex';
});
// loop9-escape: thắng xong về Menu chính (như chết — save đã xóa,
// chơi lại từ đầu).
document.getElementById('btn-win-menu')!.addEventListener('click', () => {
  closeAllModals(); hideInteractPrompt(); gamePhase = 'menu'; hudEl.style.display = 'none';
  menuContinueBtn.style.display = 'none'; screenMenu.style.display = 'flex';
});
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeAllModals()));
document.getElementById('btn-loot-all')!.addEventListener('click', () => {
  if (!activeLootTarget) return;
  const items = containerLootCache.get(activeLootTarget.key) ?? [];
  let took = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    if (addItem(items[i].id, items[i].qty)) { items.splice(i, 1); took++; }
  }
  // loop5-lootrespawn: taking >= 1 item counts as looting (2D GĐ13)
  // and re-starts the 7-day refill timer from today.
  if (took > 0) stampContainerLooted(lootedContainers, activeLootTarget.key, state.day);
  if (took > 0) saveGame(true); // loop11-lootdupe: lưu ngay sau khi lấy (xem renderLootModal)
  // Tutorial step 2 only completes when something was actually taken —
  // pressing "take all" on an already-empty container is not looting.
  if (took > 0) completeTut(1);
  playLootChime(); renderLootModal(); syncHud();
  // loop10-feedback (b): bấm "Lấy tất cả" trên tủ trống phải có
  // phản hồi rõ bằng tên tủ thật — trước đây im lặng đóng modal.
  // (took === 0 + tủ rỗng = tủ đã trống từ đầu, vì món nào lấy
  // được cũng đã splice khỏi items; tủ có đồ nhưng nhặt không nổi
  // thì addItem đã toast lý do nặng túi từng món.)
  if (took === 0 && items.length === 0) {
    const label = FURN_LABEL_VI[activeLootTarget.lootKind] ?? activeLootTarget.title;
    showToast(`${label} trống, không có gì để lấy.`);
  }
  if (items.length === 0) closeAllModals();
});
// loop5-barter: nút Trao đổi trong modal barter (renderBarterModal
// đã disable khi 1 bên trống; chênh giá vẫn bấm được để ghi ép giá).
document.getElementById('btn-barter-trade')!.addEventListener('click', () => doBarterTrade());
document.getElementById('act-sleep')!.addEventListener('click', () => { closeAllModals(); openSleepModal(); });
document.getElementById('btn-sleep-go')!.addEventListener('click', () => { closeAllModals(); confirmSleep(); });
document.getElementById('act-fish')!.addEventListener('click', () => { closeAllModals(); tryFish(); });
document.getElementById('act-exercise')!.addEventListener('click', () => {
  if (state.stamina < 25) return showToast('Quá mệt để tập thể dục!');
  state.stamina -= 25; addXp('melee', 35); showToast('🏋️ Tập thể dục (+35 XP Cận chiến)'); renderSkillsModal(); syncHud();
});
/** Nguồn nhiệt để nấu (vanilla): bếp điện khi có điện (lưới trước ngày
 *  14, máy phát đang chạy sau đó — deep.powerOn) hoặc lửa trại đang
 *  cháy gần đó. Trả về tên nguồn để hiện trong modal, null khi không
 *  có nguồn nhiệt nào. */
function cookingHeatSource(): 'Lửa trại' | 'Bếp điện' | null {
  if (nearestLitCampfire3D(campfiresHere(), player.x, player.z)) return 'Lửa trại';
  if (deep.powerOn) return 'Bếp điện';
  return null;
}

document.getElementById('act-cook')!.addEventListener('click', () => {
  // loop2-cooking: nấu bằng lửa trại hoặc bếp điện (có điện). Không có
  // nguồn nhiệt nào thì nút giải thích cần làm gì.
  const heat = cookingHeatSource();
  if (!heat) return showToast('🔥 Cần đứng gần Lửa trại đang cháy hoặc nơi có điện để nấu! Mở [C] Chế tạo → Đốt Lửa trại (4 Ván + 1 Xăng hoặc 1 Vải), hoặc đặt Máy phát điện.');
  toggleModal(modalCook, renderCookModal);
});

/** Cooking menu: one row per recipe, enabled only with ingredients
 *  in the bag. Cooking a dish takes 10 game-minutes at the heat source. */
function renderCookModal(): void {
  const heat = cookingHeatSource();
  document.getElementById('cook-sub')!.textContent = `${heat === 'Bếp điện' ? 'Bếp điện đang có điện' : 'Lửa trại đang cháy'} — chọn món để nấu (mỗi món ~10 phút game). Thịt/cá sống hỏng sau 2 ngày, rau củ sau 4 ngày; quả dại/nấm hỏng sau 2 ngày, thảo mộc/sả chanh sau 5 ngày.`;
  const el = document.getElementById('cook-list')!;
  // loop10-feedback (a): món nấu cũng hiện đúng món thiếu (kèm số
  // còn thiếu) thay cho "Thiếu đồ" chung chung; 'veg' = rau bất kỳ
  // đang có trong túi, thiếu rau thì báo rõ là thiếu rau.
  const cookBlocker = (r: (typeof COOK_RECIPES_3D)[number]): string | null => {
    const need = new Map<string, number>();
    for (const n of r.needs) {
      const id = n === 'veg' ? resolveVeg3D(countItem) : n;
      if (id === null) return 'Thiếu 1 Rau bất kỳ (có 0/1)';
      need.set(id, (need.get(id) ?? 0) + 1);
    }
    return missingItemsBlocker(
      [...need.entries()].map(([id, qty]) => ({ id, qty })),
      countItem,
      (id) => ITEMS[id]?.name ?? id,
    );
  };
  el.innerHTML = COOK_RECIPES_3D.map((r) => {
    const ok = canCook3D(r, countItem);
    const dish = ITEMS[r.makes];
    return `<div class="inv-row"><div><b>${r.name}</b><small>Cần: ${recipeNeedsText3D(r, (id) => ITEMS[id]?.name ?? id)} · ${dish?.desc ?? ''} · +${r.xp} XP Sinh tồn</small></div><button class="sm-btn ${ok ? 'ok' : ''}" data-cook="${r.id}">${ok ? 'Nấu (10 phút)' : shortBlocker(cookBlocker(r) ?? 'Thiếu đồ')}</button></div>`;
  }).join('');
  el.querySelectorAll('button[data-cook]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = COOK_RECIPES_3D.find((x) => x.id === btn.getAttribute('data-cook'))!;
      const heat = cookingHeatSource();
      if (!heat) { showToast('🔥 Hết nguồn nhiệt — lửa tắt / mất điện!'); closeAllModals(); return; }
      if (!canCook3D(r, countItem)) { showToast(cookBlocker(r) ?? 'Không đủ nguyên liệu trong túi!'); return; }
      // loop4-e-hijack: vanilla B41 — nấu KHÔNG làm sạch đồ ôi/thiu.
      // Ghi lại độ hỏng nặng nhất của đúng nguyên liệu sẽ tiêu thụ
      // TRƯỚC khi removeItem (hết stack là mất luôn spoil clock).
      const cookIds = r.needs.map((n) => (n === 'veg' ? resolveVeg3D(countItem)! : n));
      const worstStage = worstIngredientStage3D(cookIds, (id) => spoilStage3D(id, cookingSpoil[id], state.day));
      // Consume ingredients (a 'veg' slot takes the vegetable held).
      for (const id of cookIds) removeItem(id, 1);
      // 10 game-minutes pass at the fire (day rollover handled here —
      // the same wrap the main clock does in animate()). Y tế tick
      // theo 10 phút đó như mọi lần nhảy đồng hồ khác (ngủ / đặt
      // ngày / đặt giờ) — không tick thì Knox/lành/băng bẩn đứng yên.
      state.gameMinutes += r.minutes;
      if (state.gameMinutes >= 24 * 60) { state.gameMinutes -= 24 * 60; state.day++; showToast(`🌅 Ngày ${state.day} tại Hà Nội 2026`); }
      if (advanceMedical(r.minutes)) { triggerGameOver('☣️ Chết vì nhiễm Knox'); closeAllModals(); syncHud(); saveGame(true); return; }
      const cookedOk = addItem(r.makes, 1);
      if (cookedOk && worstStage !== 'fresh') {
        // Món nấu từ đồ ôi/thiu vẫn ôi/thiu (xem cooking3d.ts) — ăn
        // vào lăn ngộ độc theo độ hỏng của nguyên liệu tệ nhất.
        pruneTaintedDishes3D(cookingTainted, ownedDishQty);
        noteTaintedDish3D(cookingTainted, r.makes, worstStage);
      }
      addXp('survival', r.xp);
      playLootChime();
      // (Cảnh báo ôi/thiu gộp vào toast thành công — showToast chỉ
      // hiện 1 dòng nên toast riêng trước đó sẽ bị toast này đè mất.)
      showToast(cookedOk
        ? `🍳 Nấu được +1 ${ITEMS[r.makes].name}! (10 phút bên ${heat === 'Bếp điện' ? 'bếp điện' : 'lửa trại'})${worstStage === 'rotten' ? ' 🤢 Nấu bằng đồ đã thiu — ăn vào chắc chắn ngộ độc!' : worstStage === 'stale' ? ' 🤢 Nấu bằng đồ đã ôi — ăn vào có thể ngộ độc!' : ''}`
        : '⚠️ Túi quá nặng — món ăn rơi mất!');
      closeAllModals();
      syncHud(); saveGame(true);
    });
  });
}

// --- Keyboard & Pointer Input -----------------------------------------------
const keys = new Set<string>();
const raycaster = new THREE.Raycaster();
const mouseNdc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const aimPoint = new THREE.Vector3();

window.addEventListener('keydown', (e) => {
  if (gamePhase === 'menu' && e.code === 'Enter') { document.getElementById('menu-new')!.click(); return; }
  if (gamePhase === 'create' && e.code === 'Enter') { startNewCharacterRun(); return; }
  if (gamePhase !== 'playing') return;
  keys.add(e.code);
  if (e.code === 'Escape') {
    if (anyModalOpen()) closeAllModals();
    else toggleModal(modalPause);
    return;
  }
  if (modalLoot.style.display === 'flex' && e.code === 'KeyE') { document.getElementById('btn-loot-all')!.click(); return; }
  if (e.code === 'KeyI') { toggleModal(modalInv, renderInventoryModal); return; }
  if (e.code === 'KeyH') { toggleModal(modalHealth, renderHealthModal); return; }
  if (e.code === 'KeyK') { toggleModal(modalSkills, renderSkillsModal); return; }
  if (e.code === 'KeyC') { toggleModal(modalCraft, renderCraftModal); return; }
  if (anyModalOpen()) return;
  if (e.code === 'KeyE') tryInteractE();
  // PILLAR A4: PgUp/PgDn đổi tầng khi đứng ở cầu thang.
  if (e.code === 'PageUp') { tryChangeFloor(1); return; }
  if (e.code === 'PageDown') { tryChangeFloor(-1); return; }
  if (e.code === 'KeyB') tryBarricade();
  if (e.code === 'KeyZ') openSleepModal();
  if (e.code === 'KeyV') toggleVehicle();
  if (e.code === 'KeyR') {
    const v = drivingVehicle ?? vehicleMgr.findNearest(player.x, player.z, 4.5);
    // Xe đạp không có bình xăng — [R] không làm gì.
    if (v && v.kind !== 'bicycle' && countItem('fuel') > 0) { removeItem('fuel', 1); v.fuel = Math.min(100, v.fuel + 55); playLootChime(); showToast(`⛽ Đã đổ xăng ${v.name}!`); syncHud(); }
  }
  if (e.code === 'KeyF') { toggleFlashlight(); }
  if (e.code === 'KeyM') toggleMapOverview();
  // Pillar A1: lén lút [Ctrl] — TOGGLE (bấm 1 lần bật, bấm nữa tắt).
  if (e.code === 'ControlLeft' || e.code === 'ControlRight') { toggleSneak(); }
  if (e.code === 'Space') { e.preventDefault(); performAttack(true); }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

let dragBtn = -1, lastX = 0, lastY = 0;
// M10 pinch-zoom: 2 ngón chụm/xòe để zoom camera trên mobile (khôi phục
// tính năng bản 2D cũ; bản 3D chưa từng có). Chỉ track pointer touch —
// chuột/bút vẫn 1 pointerId nên hành vi chuột không đổi. Giới hạn zoom
// dùng chung với wheel: cam.dist 20–540 (xem handler 'wheel' bên dưới).
const pinchPointers = new Map<number, { x: number; y: number; button: number }>();
let pinchPrevDist = 0;
function pinchDist(): number {
  const [a, b] = [...pinchPointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}
// Ngón nhấc lên / bị hủy: dỡ pointer khỏi map; còn đúng 1 ngón thì trả
// lại hành vi kéo 1 ngón bình thường cho ngón còn lại (đặt lại dragBtn
// + lastX/lastY theo vị trí hiện tại của nó để camera không nhảy).
function pinchEndPointer(e: PointerEvent): void {
  pinchPointers.delete(e.pointerId);
  if (pinchPointers.size < 2) pinchPrevDist = 0;
  if (pinchPointers.size === 1) {
    const [p] = [...pinchPointers.values()];
    dragBtn = p.button; lastX = p.x; lastY = p.y;
  } else {
    dragBtn = -1;
  }
}
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (gamePhase !== 'playing' || anyModalOpen()) return;
  // Ngón touch thứ 2 trở đi thì bắt đầu pinch — không tấn công, không
  // kéo; ngón đầu đã tấn công lúc chạm xuống là hành vi cũ (không delay).
  if (e.pointerType === 'touch') {
    pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
    if (pinchPointers.size >= 2) {
      dragBtn = -1;
      pinchPrevDist = pinchDist();
      return;
    }
  }
  dragBtn = e.button; lastX = e.clientX; lastY = e.clientY;
  if (e.button === 0 && camMode === 'follow') performAttack(false);
});
window.addEventListener('pointerup', pinchEndPointer);
window.addEventListener('pointercancel', pinchEndPointer);
window.addEventListener('pointermove', (e) => {
  // Pinch đang chạy: cập nhật vị trí ngón đang di chuyển rồi zoom theo
  // tỉ lệ khoảng cách 2 ngón (chụm lại = zoom ra, xòe ra = zoom vào),
  // clamp đúng giới hạn wheel. Handler pointermove chính bên dưới đã
  // dừng xoay/lia camera khi dragBtn < 0 (pinch đặt dragBtn = -1).
  const pp = pinchPointers.get(e.pointerId);
  if (pp) { pp.x = e.clientX; pp.y = e.clientY; }
  if (pinchPointers.size >= 2) {
    if (gamePhase !== 'playing' || anyModalOpen()) return;
    const d = pinchDist();
    if (pinchPrevDist > 0 && d > 0) {
      cam.dist = Math.max(20, Math.min(540, cam.dist * (pinchPrevDist / d)));
    }
    pinchPrevDist = d;
  }
});
window.addEventListener('pointermove', (e) => {
  mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  if (gamePhase !== 'playing' || dragBtn < 0) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  if (dragBtn === 2 || e.shiftKey) {
    cam.theta -= dx * 0.006;
    cam.phi = Math.max(0.24, Math.min(1.32, cam.phi - dy * 0.005));
  } else if (dragBtn === 0 && camMode === 'map') {
    const s = cam.dist * 0.0014, sinT = Math.sin(cam.theta), cosT = Math.cos(cam.theta);
    cam.targetX += (-dx * cosT - dy * sinT) * s;
    cam.targetZ += (dx * sinT - dy * cosT) * s;
  }
});
renderer.domElement.addEventListener('wheel', (e) => {
  if (gamePhase !== 'playing') return;
  e.preventDefault();
  cam.dist = Math.max(20, Math.min(540, cam.dist * (1 + e.deltaY * 0.001)));
}, { passive: false });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

initMobileTouch3D({
  onMove: (dx, dz) => { touchMoveX = dx; touchMoveZ = dz; },
  onAttack: () => performAttack(false),
  onInteract: () => tryInteractE(),
  onVehicle: () => toggleVehicle(),
  onMolotov: () => toggleModal(modalInv, renderInventoryModal),
});

// --- Main 60 FPS Loop -------------------------------------------------------
const clock = new THREE.Clock();
const dummy = new THREE.Object3D();
const projVec = new THREE.Vector3();
/** Ghi 1 instance vào 1 InstancedMesh zombie (đầu/thân/tay) — dùng
 *  chung dummy để không cấp phát mỗi frame. */
function setZombiePart(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number): void {
  dummy.position.set(x, y, z);
  dummy.rotation.set(rx, ry, rz);
  dummy.scale.setScalar(s);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}
/** Giấu cả 3 phần của 1 slot zombie (dưới đất, scale 0.01) — dùng
 *  chung cho slot trống / xác đã chôn / tier 2 quá xa. */
function hideZombieSlot(i: number): void {
  setZombiePart(zombieHeadMesh, i, 0, -50, 0, 0, 0, 0, 0.01);
  setZombiePart(zombieBodyMesh, i, 0, -50, 0, 0, 0, 0, 0.01);
  setZombiePart(zombieArmsMesh, i, 0, -50, 0, 0, 0, 0, 0.01);
}
let fpsAcc = 0, fpsFrames = 0, hudAcc = 0, streetAcc = 0;

// --- Hourly tick (extracted, loop-autotest) ---------------------------
// The once-per-hour block (sky, rain, helicopter, broadcasts, quests)
// used to live inline in animate(); it is a named function so the
// debug fast-forward (advanceClockNatural) can step through it hour
// by hour exactly like natural play — a clock jump must fire the
// broadcasts/helicopter a natural wait would have fired.
function runHourlyTick(prevAbsMin: number, curHr: number): void {
    if (curHr === 6) {
      applySkyLighting('day');
      // loop2-radio: mưa theo lịch hash theo ngày (vẫn 25%/ngày)
      // để đài Knox dự báo trước được — thay Math.random() cũ.
      // loop7-siege: ngày siêu bão thì mưa xối xả CẢ NGÀY (mưa
      // thường + bão), kèm toast báo bão đầu ngày.
      const stormToday = stormWillHappen(state.day);
      fxMgr.setRaining(rainWillFall(state.day) || stormToday);
      fxMgr.setStorm(stormToday);
      if (stormToday) showToast('🌪️ SIÊU BÃO BẮC BỘ hôm nay! Mưa xối xả cả ngày, gió át hết tiếng động — zombie nghe kém đi một nửa, thùng mưa hứng nhanh gấp đôi. Tránh đứng ngoài trời trống khi có sấm sét!');
    } else if (curHr === 17) applySkyLighting('sunset');
    else if (curHr === 20) applySkyLighting('night');
    // loop7-siege: sấm sét trong ngày bão (35%/giờ) — chớp sáng
    // màn hình; sét đánh cách người chơi 40–90m, zombie trong
    // 25m quanh điểm sét hoảng loạn bỏ chạy ra xa điểm sét.
    if (stormWillHappen(state.day) && lightningStrikesThisHour(state.day, curHr)) {
      const a = Math.random() * Math.PI * 2;
      const d = STORM3D.lightningDistMin + Math.random() * (STORM3D.lightningDistMax - STORM3D.lightningDistMin);
      const sx = player.x + Math.cos(a) * d;
      const sz = player.z + Math.sin(a) * d;
      fxMgr.flashLightning(sx, sz);
      let fled = 0;
      for (let i = 0; i < zombies.length; i++) {
        const zb = zombies[i];
        if (!zb?.alive) continue;
        if (Math.hypot(zb.x - sx, zb.z - sz) > STORM3D.lightningPanicRadius) continue;
        const t = lightningFleeTarget(sx, sz, zb.x, zb.z);
        zombieAi.redirectZombie(i, zb, t.x, t.z);
        fled++;
      }
      if (fled > 0) showToast(`⚡ Sét đánh gần! ${fled} zombie hoảng loạn bỏ chạy khỏi điểm sét.`);
    }
    // loop7-siege: đêm công thành — 21:00 cảnh báo lần cuối,
    // 22:00 bầy tới (quân số theo ngày + stage xói mòn), sau
    // 05:00 sáng hôm sau bầy tan dần.
    if (curHr === 21 && siegeWillHappen(state.day)) {
      showToast('🧟 ĐÊM NAY CÓ CÔNG THÀNH! Một bầy zombie lớn sẽ kéo tới lúc 22:00 — gia cố cửa bằng ván, chuẩn bị vũ khí, đừng ra ngoài sau 22:00!');
    }
    if (curHr === 22 && siegeWillHappen(state.day) && siege.day !== state.day) {
      siege = { day: state.day, spawned: true, dispersed: false };
      const n = spawnSiegeHorde();
      showToast(n > 0
        ? `🧟 ĐÊM CÔNG THÀNH! ${n} zombie đang kéo về phía bạn — chúng sẽ đập cửa nhà bạn đang trú! Giữ cửa, đừng để chúng tràn vào!`
        : '🧟 ĐÊM CÔNG THÀNH! Bầy zombie đang kéo về phía bạn!');
      saveGame(true);
    }
    if (siege.day >= 0 && !siege.dispersed && siegeShouldDisperse(siege.day, state.day, curHr)) {
      siege.dispersed = true;
      disperseSiegeHorde();
      showToast('🌅 Bầy công thành tan dần khi trời sáng — chúng tản đi như bầy di cư thường. Bạn đã sống qua đêm công thành!');
      saveGame(true);
    }
    // loop2-radio: trực thăng theo lịch hash theo ngày (vẫn ngày
    // >= 2, 14:00, 35%/ngày) — đài đã cảnh báo trước 1 ngày; bản
    // sâu bay lâu hơn (30s) và ồn hơn (130m).
    if (state.day >= 2 && curHr === 14 && !worldMgr.heliActive && heliWillFly(state.day)) {
      worldMgr.triggerHelicopter(player.x, player.z, { durationSec: RADIO3D.heliDurationSec, noiseRadius: RADIO3D.heliNoiseRadius });
      showToast('🚁 TRỰC THĂNG CỨU HỘ ĐANG BAY QUA! Tiếng ồn cực lớn — zombie khắp nơi sẽ kéo về phía bạn!');
      // loop5-supplydrop: ~50% các đợt trực thăng thả 1 thùng tiếp
      // tế (lịch hash theo ngày — đài đã cảnh báo trước 1 ngày).
      if (supplyDropWillHappen(state.day)) dropSupplyCrate();
    }
    // loop9-escape: chiến dịch thoát — kích hoạt ngày 5 (đài báo),
    // gom đủ hành trang -> ready (toast 1 lần); 14:00 ngày bay mà
    // đang chờ ở điểm hẹn thì trực thăng đón tới + bầy cuối tràn
    // tới; 15:00 cùng ngày mà vẫn chưa lên máy bay thì lỡ chuyến
    // (chờ chuyến sau 3 ngày, đồ bàn giao không phải gom lại).
    // Trực thăng đón DÙNG CHUNG hình ảnh + tiếng ồn với trực thăng
    // thường (triggerHelicopter) nhưng KHÔNG đụng lịch thả hàng:
    // supplydrop chỉ thả trong block trực thăng thường ở trên.
    {
      const escEnsured = ensureEscapeForDay(escape, state.day);
      escape = escEnsured.state;
      if (escEnsured.justActivated) {
        showToast('🚁 ĐÀI KNOX: Đoàn cứu hộ sẽ đón người sống sót bằng trực thăng ở Sân ga Hà Nội — bật radio trong túi [I] và nghe đài để liên lạc, chuẩn bị hành trang!');
      }
      const prep = checkPrep(escape, (id) => countItem(id));
      escape = prep.state;
      if (prep.justReady) {
        showToast('✅ Đủ hành trang thoát khỏi Hà Nội! Tới Sân ga Hà Nội bàn giao [E] — chuyến bay ngày ' + nextFlightDay(state.day, curHr) + ' lúc 14:00!');
        saveGame(true);
      }
      if (curHr === ESCAPE3D.flightHour && isFlightDay(state.day) && escape.status === 'wait' && escape.hordeSpawnedDay !== state.day) {
        escape = { ...escape, hordeSpawnedDay: state.day };
        if (!worldMgr.heliActive) worldMgr.triggerHelicopter(player.x, player.z, { durationSec: RADIO3D.heliDurationSec, noiseRadius: RADIO3D.heliNoiseRadius });
        const n = spawnEscapeHorde();
        showToast(n > 0
          ? `🚁 TRỰC THĂNG ĐÓN ĐANG TỚI SÂN GA HÀ NỘI! ${n} zombie đang tràn tới điểm hẹn — lên máy bay [E] trước 15:00!`
          : '🚁 TRỰC THĂNG ĐÓN ĐANG TỚI SÂN GA HÀ NỘI! Lên máy bay [E] trước 15:00!');
        saveGame(true);
      }
      if (curHr === ESCAPE3D.flightHour + 1 && isFlightDay(state.day) && escape.status === 'wait') {
        const before = escape.missedCount;
        escape = markMissed(escape, state.day);
        if (escape.missedCount !== before) {
          showToast(`🚁 LỠ CHUYẾN BAY ngày ${state.day} — trực thăng đã cất cánh lúc 15:00. Chuyến sau ngày ${nextFlightDay(state.day, curHr)} lúc 14:00, đồ bàn giao vẫn còn, không cần gom lại.`);
          saveGame(true);
        }
      }
    }
    // loop10-dog: chó thuần đói −8/giờ; đói 0 thì BỎ ĐI (thành chó
    // hoang lại ngay quận hiện tại, mang theo túi đồ — thuần lại nó
    // để lấy đồ về; chó hoang không đói). Chó chết không nằm ở đây
    // (chết do zombie cắn trong tickDogs, có toast riêng).
    for (const d of dogs) {
      if (!d.alive || !d.tamed) continue;
      if (tickDogHunger3D(d) === 'left') {
        dogVersion++;
        refreshDogMeshes();
        showToast(`🐕 ${d.name} bỏ đi vì đói! Nó thành chó hoang lại ở quận này (mang theo túi đồ — cho ăn Thịt tươi để thuần lại). Nhớ cho chó ăn mỗi ngày!`);
        saveGame(true);
      }
    }
    // loop2-radio: phát sóng mỗi 6 giờ game khi radio bật + còn
    // pin; nhóm zombie lảng vảng sau trực thăng cũng kéo nhẹ mỗi giờ.
    if (nowAbsMin() < radio.heliLingerUntilAbsMin) alertZombies(player.x, player.z, RADIO3D.heliPullRadius);
    {
      // loop6-radioquest: nhiệm vụ theo lịch ngày — quá hạn thì
      // hết (toast 1 lần), nhiệm vụ mới phát thì đài báo ở slot
      // tới (tin 'quest', sau cảnh báo trực thăng/cắt điện).
      const qEnsured = ensureQuestForDay(quest, state.day);
      quest = qEnsured.state;
      if (qEnsured.justExpired) {
        showToast(`📻 Nhiệm vụ cứu trợ của ${questGiverName(quest.spotIdx)} ở ${questSpotLabel(quest.spotIdx)} đã quá hạn — đài sẽ báo chi tiết ở bản tin tới.`);
      }
      const questBc = pendingQuestBroadcast(quest, ITEMS[quest.itemId]?.name);
      const escapeBc = pendingEscapeBroadcast(escape, state.day);
      const herds = [0, 1, 2, 3, 4, 5].map((i) => zombieAi.herdTarget(i));
      const r = tickRadio(radio, nowAbsMin(), nowAbsMin() - prevAbsMin, {
        hasRadio: countItem('radio') > 0,
        batteryCount: countItem('battery'),
        day: state.day, hour: curHr,
        raining: fxMgr.raining,
        rainToday: rainWillFall(state.day),
        rainTomorrow: rainWillFall(state.day + 1),
        herd: nearestHerd(player.x, player.z, herds),
        // S3: đếm zombie sống trong 100m qua index (chỉ chứa zombie sống, query lọc `<= 100`) — cùng số với reduce cũ.
        zombiesNear100: zombieIndex.queryRadius(player.x, player.z, 100).length,
        // loop5-supplydrop: đài cảnh báo thả hàng theo tên quận.
        supplyDropArea: ZONES[SLUG_TO_ZONE[state.zoneSlug] ?? 'hoang_cau'].name,
        // loop6-radioquest: tin nhiệm vụ cứu trợ đang chờ phát.
        questPending: questBc !== null,
        questText: questBc?.text,
        // loop9-escape: tin chiến dịch thoát đang chờ phát.
        escapePending: escapeBc !== null,
        escapeText: escapeBc?.text,
        // loop7-siege: đài cảnh báo công thành / bão ngày mai.
        siegeTomorrow: siegeWillHappen(state.day + 1),
        stormTomorrow: stormWillHappen(state.day + 1),
      });
      for (let i = 0; i < r.batteriesUsed; i++) removeItem('battery', 1);
      if (r.wentSilent) showToast('📻 Radio đã hết pin và tự tắt! Tìm Pin AA để nghe tiếp.');
      for (const b of r.broadcasts) showToast(b.text);
      // loop6-radioquest: tin nhiệm vụ vừa phát xong thì đánh dấu
      // đã báo (không phát lại) + lưu ngay để load lại không báo nữa.
      if (questBc && r.broadcasts.some((b) => b.kind === 'quest')) {
        quest = markQuestBroadcast(quest, questBc.mode);
        saveGame(true);
      }
      // loop9-escape: tin chiến dịch vừa phát xong thì đánh dấu
      // đã báo (không phát lại) + lưu ngay. Nghe được BẤT KỲ bản
      // tin nào trong lúc đang ở bước contact cũng là đã liên lạc
      // được với đoàn cứu hộ (radio bật + còn pin + qua 1 slot) —
      // bước contact chuyển sang prep.
      if (escapeBc && r.broadcasts.some((b) => b.kind === 'escape')) {
        escape = markEscapeBroadcast(escape, escapeBc.mode, state.day);
        saveGame(true);
      }
      if (escape.status === 'contact' && r.broadcasts.length > 0) {
        escape = advanceContact(escape, true);
        showToast('📻 Đã liên lạc được với đoàn cứu hộ qua đài Knox! Gom hành trang (4 Can xăng · 6 Đồ hộp · 3 Băng gạc · 2 Kháng sinh) rồi tới Sân ga Hà Nội bàn giao.');
        saveGame(true);
      }
    }
    // S9: di cư + hồi sinh meta theo giờ (Zomboid B42: di cư về phía
    // tiếng động lớn trong giờ, hồi sinh 10% mục tiêu cell / 72 giờ,
    // chỉ cell không ai nhìn ≥16 giờ). Diễn ra lặng, không toast.
    if (zombiePop) {
      if (recentLoudNoises.length > 0) {
        migrateMeta(zombiePop, state.zoneSlug, recentLoudNoises);
        recentLoudNoises = [];
      }
      respawnMeta(zombiePop, state.zoneSlug, nowAbsMin());
    }
}

function animate(): void {
  requestAnimationFrame(animate);
  aiFrameNo++;
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;
  if (cityResult) cityResult.waterUniforms.uTime.value = elapsed;

  if (gamePhase !== 'playing') {
    // Scenic rotating F4map preview of Hồ Hoàng Cầu behind the Main Menu!
    cam.theta += dt * 0.08;
    const tx = cityResult?.lakeCenter.x ?? 0, tz = cityResult?.lakeCenter.z ?? 0;
    camera.position.set(tx + 340 * Math.sin(0.66) * Math.sin(cam.theta), 340 * Math.cos(0.66), tz + 340 * Math.sin(0.66) * Math.cos(cam.theta));
    camera.lookAt(tx, 2, tz);
    renderer.render(scene, camera);
    return;
  }

  if (keys.has('KeyQ')) cam.theta -= 1.6 * dt;
  if (state.atkCd > 0) state.atkCd -= dt;
  if (state.slashTimer > 0) { state.slashTimer -= dt; (slashArc.material as THREE.MeshBasicMaterial).opacity = Math.max(0, state.slashTimer / 0.13) * 0.7; }
  else (slashArc.material as THREE.MeshBasicMaterial).opacity = 0;
  if (state.muzzleTimer > 0) { state.muzzleTimer -= dt; if (state.muzzleTimer <= 0) muzzleLight.intensity = 0; }
  if (state.hurtTimer > 0) { state.hurtTimer -= dt; hurtEl.style.opacity = String(Math.max(0, state.hurtTimer / 0.35)); }

  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].ttl -= dt;
    if (tracers[i].ttl <= 0) { scene.remove(tracers[i].line); tracers[i].line.geometry.dispose(); tracers.splice(i, 1); }
  }
  for (let i = bloodDots.length - 1; i >= 0; i--) {
    const b = bloodDots[i]; b.ttl -= dt;
    if (b.ttl <= 0) { bloodDots.splice(i, 1); continue; }
    b.vy -= 14 * dt; b.x += b.vx * dt; b.y = Math.max(0.18, b.y + b.vy * dt); b.z += b.vz * dt;
  }
  // O1b: vòng máu chỉ chạy khi có giọt máu hoặc vừa hết máu (cần giấu
  // nốt các slot vừa hiện) — khi không có máu thì bỏ qua cả vòng lẫn
  // needsUpdate.
  if (bloodDots.length > 0 || prevBloodCount > 0) {
    for (let i = 0; i < bloodDots.length; i++) {
      dummy.position.set(bloodDots[i].x, bloodDots[i].y, bloodDots[i].z); dummy.scale.setScalar(1);
      dummy.updateMatrix(); bloodMesh.setMatrixAt(i, dummy.matrix);
    }
    for (let i = bloodDots.length; i < prevBloodCount; i++) {
      dummy.position.set(0, -50, 0); dummy.scale.setScalar(0.01);
      dummy.updateMatrix(); bloodMesh.setMatrixAt(i, dummy.matrix);
    }
    bloodMesh.instanceMatrix.needsUpdate = true;
    prevBloodCount = bloodDots.length;
  }

  if (currentMap && !state.dead && !gameWon && !anyModalOpen()) {
    // S3: autotest splice (xóa 1 zombie khỏi mảng) làm mọi slot sau
    // dời xuống 1 — index cũ lệch id; rebuild 1 lần khi mảng co lại
    // (spawn/moves/chết thì vòng zombie dưới đã đồng bộ từng slot).
    if (zombies.length < zombieIndexLen) {
      zombieIndex.clear();
      for (let i = 0; i < zombies.length; i++) if (zombies[i].alive) zombieIndex.insert(i, zombies[i].x, zombies[i].z);
    }
    zombieIndexLen = zombies.length;
    // Natural time progression, automatic Day/Sunset/Night, natural rain & helicopter events
    const prevAbsMin = nowAbsMin();
    const prevHr = Math.floor(state.gameMinutes / 60);
    // Debug: freeze time — the clock does not advance at all (combine
    // with the set-time buttons for stable light while eye-checking).
    if (!debugFreezeTime) {
      // loop-autotest: tua nhanh đồng hồ (debugClockSpeed 1x/10x/60x)
      // — chỉ nhân đồng hồ, dt render/zombie/vật lý giữ nguyên.
      state.gameMinutes += dt * 4.0 * debugClockSpeed;
      if (state.gameMinutes >= 24 * 60) { state.gameMinutes -= 24 * 60; state.day++; showToast(`🌅 Ngày ${state.day} tại Hà Nội 2026`); }
    }
    const curHr = Math.floor(state.gameMinutes / 60);
    // loop12-lights: vũng nước đầy dần khi mưa (90 phút game), khô
    // dần sau khi tạnh (6 giờ game) — theo PHÚT GAME, đóng băng time
    // thì không đổi. Chỉ gọi setPuddleWetness khi độ ướt thật sự đổi.
    if (!debugFreezeTime) {
      const w = updatePuddleWetness(puddleWet, fxMgr.raining, dt * 4.0 * debugClockSpeed);
      if (w !== puddleWet) {
        puddleWet = w;
        if (cityResult) cityResult.setPuddleWetness(w);
      }
    }
    // loop7-seasonal: đèn lồng Tết theo ngày/quận hiện tại (key-guard
    // nên gọi mỗi frame vẫn rẻ — chỉ rebuild khi đổi ngày/quận).
    if (state.day !== tetLanternsDay || state.zoneSlug !== tetLanternsZone) refreshTetLanterns();
    // loop1-farming: crops grow by whole days; a finished cast
    // resolves here (moving >2.5 m from the cast spot cancels it).
    tickFarmDays();
    // loop4-forage: traps roll their daily check on day change, and
    // a trap you walk up to rolls the moment you get close.
    tickTrapDays();
    // loop6-rainbarrel: barrels fill from the elapsed game time
    // while it rains (live fxMgr.raining — no fresh roll).
    tickRainBarrelsHere();
    { const nearT = nearestTrap(3); if (nearT) checkTrapOnApproach(nearT); }
    if (fishing) {
      if (Math.hypot(player.x - fishing.x, player.z - fishing.z) > 2.5) {
        fishing = null;
        showToast('🎣 Di chuyển nên mất cá rồi!');
        syncHud();
      } else if (Date.now() - fishing.startedAt >= fishing.waitMs) {
        resolveFishing();
      }
    }
    if (curHr !== prevHr) runHourlyTick(prevAbsMin, curHr);

    // Debug god mode: vitals are topped up every frame before the drains
    // below, so hunger/thirst/bleeding/fatigue can never kill — the
    // drains still run but food/water/hp are reset faster than they fall.
    if (debugGod) {
      state.food = 100; state.water = 100; state.hp = state.maxHp;
      state.stamina = 100; state.bleeding = false; deep.fatigue = 0;
    }
    // loop2-content: Ăn ít đói chậm hơn 1/3 (0.24 -> 0.16); Hay đói vẫn 0.36.
    const foodDrain = state.traits.includes('hungry') ? 0.36 : state.traits.includes('light_eater') ? 0.16 : 0.24;
    const waterDrain = state.traits.includes('thirsty') ? 0.48 : 0.32;
    state.food = Math.max(0, state.food - dt * foodDrain);
    state.water = Math.max(0, state.water - dt * waterDrain);
    if (state.food === 0 || state.water === 0) state.hp = Math.max(0, state.hp - dt * 1.4);
    // Y tế sâu: chảy máu / lành / nhiễm trùng / Knox chạy theo PHÚT
    // GAME (dt*4 phút/giây) — không còn trừ máu phẳng 2.0/s như trước.
    if (advanceMedical(nowAbsMin() - prevAbsMin)) {
      triggerGameOver('☣️ Chết vì nhiễm Knox');
    }

    const nearHeat = fxMgr.fires.some((f) => Math.hypot(f.x - player.x, f.z - player.z) < 12) || fxMgr.generators.some((g) => g.fuel.running && Math.hypot(g.x - player.x, g.z - player.z) < GENERATOR3D.powerRadius) || campfiresHere().some((f) => f.fuel > 0 && Math.hypot(f.x - player.x, f.z - player.z) < CAMPFIRE3D.warmRadius);
    // loop7-seasonal: áo mưa trong túi chặn 70% tốc độ ướt khi đi
    // mưa ngoài trời (SEASONAL3D.raincoatWetBlock); trong nhà thì
    // tickDeepSurvival tự không tăng ướt nên hệ số này vô nghĩa.
    // loop12-A3: đồ đang mặc chặn ướt tối đa theo món (max với áo
    // mưa, không cộng dồn) + giữ ấm cộng dồn °C vào nhiệt độ mục tiêu.
    const ds = tickDeepSurvival(deep, dt, state.day, fxMgr.raining, state.currentBuilding >= 0, nearHeat, keys.has('ShiftLeft'), Math.max(countItem('raincoat') > 0 ? SEASONAL3D.raincoatWetBlock : 0, clothingWetBlock(clothingWorn)), clothingWarmBonusC(clothingWorn));
    if (ds.hpDelta !== 0) state.hp = Math.max(0, state.hp + ds.hpDelta);
    if (state.hp <= 0) triggerGameOver(state.bleeding ? 'Mất máu quá nhiều' : deep.poison > 0 ? 'Ngộ độc thực phẩm' : 'Kiệt sức');

    fxMgr.update(dt, elapsed, cam.targetX, cam.targetZ);
    // Generators burn fuel with the game clock (frozen time = no
    // burn): a dry one switches off and goes dark, a running one
    // growls every 30 game-minutes and pulls zombies in 40m.
    if (!state.dead) {
      fxMgr.updateGenerators(debugFreezeTime ? 0 : (dt * 4) / 60, absGameMinutes(),
        (x, z) => alertZombies(x, z, GENERATOR3D.noiseRadius),
        () => showToast('⚡ Máy phát đã hết xăng và tắt! Châm Can xăng để chạy lại.'),
        (g) => showToast(`⚠️ Máy phát sắp hết xăng (còn ${Math.round(g.fuel.fuel)}%)!`),
      );
    }
    // S3: lửa chỉ đốt zombie sống trong bán kính — tra index thay vì
    // quét toàn mảng; giữ check `< f.radius` (query trả `<=`) nên tập
    // zombie trúng lửa giống hệt. Query trả snapshot nên damageZombie
    // giết zombie giữa chừng cũng không ảnh hưởng vòng lặp.
    for (const f of fxMgr.fires) {
      for (const id of zombieIndex.queryRadius(f.x, f.z, f.radius)) {
        const zb = zombies[id];
        if (zb?.alive && Math.hypot(zb.x - f.x, zb.z - f.z) < f.radius) damageZombie(zb, 28 * dt, 0, 0);
      }
    }
    // Campfires burn with the game clock (frozen time = no burn):
    // a dry one goes out, a lit one crackles every 30 game-minutes
    // at night and pulls zombies in 20m.
    if (!state.dead) {
      const hour = Math.floor(state.gameMinutes / 60) % 24;
      for (const f of campfiresHere()) {
        if (burnCampfire3D(f, debugFreezeTime ? 0 : (dt * 4) / 60)) showToast('🔥 Lửa trại đã tắt ngóm! Châm Can xăng hoặc Vải để nhóm lại.');
        if (campfireLowFuelDue3D(f)) showToast(`⚠️ Lửa trại sắp tắt (còn ~${campfireHoursLeft3D(f).toFixed(1)} giờ)!`);
        if (campfireNoiseDue3D(f, absGameMinutes(), hour)) alertZombies(f.x, f.z, CAMPFIRE3D.noiseRadius);
      }
    }
    // Flicker lit campfire flames + rising smoke (visuals only).
    for (const v of campfireVisuals) {
      const lit = v.fire.fuel > 0;
      v.flame.visible = lit;
      v.light.visible = lit;
      if (!lit) continue;
      const pulse = 0.85 + Math.sin(elapsed * 13 + v.fire.x) * 0.15;
      v.flame.scale.set(pulse, pulse * (0.9 + Math.sin(elapsed * 17 + v.fire.z) * 0.1), pulse);
      v.light.intensity = 14 * pulse;
      v.smoke.forEach((puff, i) => {
        puff.position.y = 1.8 + i * 0.7 + (((elapsed * 0.6 + i * 0.33) % 1) * 0.9);
        puff.position.x = Math.sin(elapsed * 1.3 + i * 2.1) * 0.25;
      });
    }

    worldMgr.update(
      dt, elapsed, player.x, player.z, currentMap,
      (x, z) => hitBuildingFast(currentMap!, x, z),
      (nx, nz, maxD) => {
        // S3: NPC bắn zombie gần nhất — tra index thay vì quét toàn
        // mảng; giữ `d < bd` (query trả `<= maxD`) nên zombie được
        // chọn giống hệt, kể cả biên (đúng maxD vẫn loại).
        let best: Zombie3D | null = null, bd = maxD;
        for (const id of zombieIndex.queryRadius(nx, nz, maxD)) {
          const z = zombies[id];
          if (!z?.alive) continue;
          const d = Math.hypot(z.x - nx, z.z - nz);
          if (d < bd) { bd = d; best = z; }
        }
        return best ? { x: best.x, z: best.z, hit: (dmg) => damageZombie(best!, dmg, 0, 0) } : null;
      },
      spawnTracer, alertZombies,
      // loop6-animals: night window + this frame's loud noises +
      // live zombies (animals flee zombies that wander close; a
      // gunshot wakes sleepers). Noises are consumed here, then
      // cleared so one shot does not wake animals forever.
      {
        isNight: isAnimalNightHour3D(Math.floor(state.gameMinutes / 60) % 24),
        noises: noiseEvents,
        zombies,
        zombieIndex, // O1a: thú tra zombie đe dọa qua index, không quét toàn mảng
        day: state.day,
        onFled: (kind: AnimalKind3D) => showToast(`👀 Có ${ANIMAL_NAME_3D[kind]} hoang gần đây!`),
      },
    );
    noiseEvents = [];
    // loop6-animals: respawn trickle (rabbits back to the day's
    // target, one doe when the herd is gone).
    animalTrickleT += dt;
    if (animalTrickleT >= ANIMALS3D.respawnIntervalSec) {
      animalTrickleT = 0;
      trickleAnimals();
    }
    // loop2-radio: trực thăng sâu — đang bay thì mỗi ~1s kéo zombie
    // trong 40m về phía người chơi (tiếng ồn 130m đã kéo xa hơn
    // trong world3d); vừa bay đi thì để lại nhóm nhỏ lảng vảng
    // quanh người chơi trong 6 giờ game (kéo nhẹ mỗi giờ ở trên).
    if (worldMgr.heliActive) {
      heliPullAcc += dt;
      if (heliPullAcc >= 1) { heliPullAcc = 0; alertZombies(player.x, player.z, RADIO3D.heliPullRadius); }
      heliWasActive = true;
    } else if (heliWasActive) {
      heliWasActive = false;
      radio.heliLingerUntilAbsMin = nowAbsMin() + RADIO3D.heliLingerMin;
      for (let i = 0; i < 3; i++) {
        const a = (i * 2.39996) % (Math.PI * 2);
        alertZombies(player.x + Math.cos(a) * 10, player.z + Math.sin(a) * 10, 60);
      }
      showToast('🚁 Trực thăng đã bay xa — nhưng vài con zombie vẫn lảng vảng quanh đây, cẩn thận!');
    }
    coopMgr.tick(dt, player.x, player.z, state.hp, state.kills);

    // Driving OR walking
    if (drivingVehicle) {
      // Pillar A1: lên xe tự đứng dậy khỏi lén lút.
      if (sneaking) { sneaking = false; syncHud(); }
      // loop6-bicycle-speedo: joystick cảm ứng cũng lái được xe — trước
      // đây nhánh lái chỉ đọc `keys` nên trên điện thoại lên xe rồi đẩy
      // joystick cũng không đạp/chạy được (tốc độ kẹt 0, đồng hồ xe đạp
      // luôn 0 km/h). Đẩy joystick lên = tiến (touchMoveZ âm như phím
      // W), sang phải = rẽ phải; phím (nếu có) thắng joystick.
      const keyAccel = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const keySteer = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
      const touchAccel = touchMoveZ < -0.25 ? 1 : touchMoveZ > 0.25 ? -1 : 0;
      const touchSteer = touchMoveX < -0.25 ? 1 : touchMoveX > 0.25 ? -1 : 0;
      const accel = keyAccel !== 0 ? keyAccel : touchAccel;
      const steer = keySteer !== 0 ? keySteer : touchSteer;
      // loop2-vehicles: tốc độ tối đa giảm theo động cơ / lốp / thân xe.
      const baseMax = drivingVehicle.kind === 'motorbike' ? 24 : 20;
      const maxSpd = maxSpeedFor(drivingVehicle, baseMax);
      const deadVeh = isVehicleDead(drivingVehicle);
      if (drivingVehicle.kind === 'bicycle') {
        // loop4-bicycle: đạp bằng sức người — không xăng, không máy,
        // không ồn; đạp tốn thể lực, hết thể lực chỉ đạp được như đi bộ.
        const maxSpd = bicycleMaxSpeed(drivingVehicle, state.stamina);
        if (!deadVeh && accel !== 0) {
          drivingVehicle.speed = Math.max(-BICYCLE3D.reverseMax, Math.min(maxSpd, drivingVehicle.speed + accel * BICYCLE3D.accel * dt));
          state.stamina = Math.max(0, state.stamina - bicyclePedalDrainPerSec(Math.abs(drivingVehicle.speed)) * dt);
          wearTiresByDistance(drivingVehicle, Math.abs(drivingVehicle.speed) * dt);
        } else {
          drivingVehicle.speed *= Math.max(0, 1 - 3.2 * dt);
          // Trôi / đứng yên thì hồi thể lực như đi bộ (+11/s).
          state.stamina = Math.min(100, state.stamina + dt * 11);
        }
      } else if (drivingVehicle.engineOff) {
        // Động cơ chết máy giữa đường: xe trôi dần, bấm W để nổ máy
        // lại (tốn 5 ắc-quy); ắc-quy cạn thì phải xuống thay.
        drivingVehicle.speed *= Math.max(0, 1 - 3.2 * dt);
        if (accel > 0) {
          if (startEngine(drivingVehicle)) showToast(`🔑 Nổ máy lại (Ắc-quy còn ${Math.round(drivingVehicle.battery)}%)`);
          else showToast('🔋 Ắc-quy cạn — không nổ máy lại được! Xuống xe [V] để thay ắc-quy.');
        }
      } else if (!deadVeh && drivingVehicle.fuel > 0 && accel !== 0) {
        drivingVehicle.speed = Math.max(-8, Math.min(maxSpd, drivingVehicle.speed + accel * 24 * dt));
        drivingVehicle.fuel = Math.max(0, drivingVehicle.fuel - Math.abs(accel) * (state.occupation === 'mechanic' ? 0.7 : 1.3) * dt);
        // Lốp mòn theo quãng đường + ắc-quy sạc lại dần khi đang chạy.
        const distM = Math.abs(drivingVehicle.speed) * dt;
        wearTiresByDistance(drivingVehicle, distM);
        if (Math.abs(drivingVehicle.speed) > 1) rechargeBattery(drivingVehicle, dt);
        // Động cơ yếu (< 30) có tỉ lệ chết máy ngẫu nhiên khi chạy.
        if (stallRoll(drivingVehicle.engine, dt)) {
          drivingVehicle.engineOff = true;
          showToast('💥 Động cơ chết máy! Bấm [W] để nổ máy lại (tốn 5 Ắc-quy).');
        }
      } else drivingVehicle.speed *= Math.max(0, 1 - 3.2 * dt);
      if (Math.abs(drivingVehicle.speed) > 0.4) drivingVehicle.yaw += steer * 2.4 * dt * (drivingVehicle.speed >= 0 ? 1 : -1);
      const nx = drivingVehicle.x + Math.sin(drivingVehicle.yaw) * drivingVehicle.speed * dt;
      const nz = drivingVehicle.z + Math.cos(drivingVehicle.yaw) * drivingVehicle.speed * dt;
      if (!hitBuildingFast(currentMap, nx, nz) && !insideAnyWater(currentMap, nx, nz)) { drivingVehicle.x = nx; drivingVehicle.z = nz; }
      else drivingVehicle.speed *= -0.25;
      drivingVehicle.group.position.set(drivingVehicle.x, 0.14, drivingVehicle.z);
      drivingVehicle.group.rotation.y = drivingVehicle.yaw;
      player.x = drivingVehicle.x; player.z = drivingVehicle.z; player.yaw = drivingVehicle.yaw;
      // Cán zombie: xe đạp cần tốc độ cao hơn (8 so với 5,5) vì nhẹ,
      // và trừ 3 khung (khung xe đạp yếu hơn thân xe máy/ô tô trừ 2).
      const runOverMin = drivingVehicle.kind === 'bicycle' ? BICYCLE3D.runOverMinSpeed : 5.5;
      if (Math.abs(drivingVehicle.speed) > runOverMin) {
        for (const zb of zombies) if (zb.alive && Math.hypot(zb.x - drivingVehicle.x, zb.z - drivingVehicle.z) < 1.9) {
          const wasHeavy = isHeavilyDamaged(drivingVehicle);
          damageZombie(zb, 85, Math.sin(drivingVehicle.yaw) * 2, Math.cos(drivingVehicle.yaw) * 2); playHitThud();
          // Chỉ tính cán xe khi con zombie chết vì cú cán này:
          // mỗi con cán trừ 2 thân xe + mòn lốp (xe đạp trừ 3 khung).
          if (!zb.alive) {
            const bodyLeft = drivingVehicle.kind === 'bicycle' ? bicycleRunOverZombie(drivingVehicle) : runOverZombie(drivingVehicle);
            vehicleMgr.refreshSmoke(drivingVehicle);
            if (bodyLeft <= 0) showToast(`💥 ${drivingVehicle.name} nát ${drivingVehicle.kind === 'bicycle' ? 'khung' : 'thân'} hoàn toàn — xe chết hẳn!`);
            else if (isHeavilyDamaged(drivingVehicle) && !wasHeavy) showToast(`💥 Cán zombie — ${drivingVehicle.name} hỏng nặng (${drivingVehicle.kind === 'bicycle' ? `Khung ${Math.round(bodyLeft)}%` : `Thân ${Math.round(bodyLeft)}%`})! ${drivingVehicle.kind === 'bicycle' ? 'Khung cong vênh, tốc độ giảm.' : 'Bốc khói, tốc độ giảm.'}`);
          }
        }
      }
      // Tiếng máy xe vang 25m (2D car): lái nhanh kéo zombie tới.
      // Xe đạp im lặng (độ ồn 0) nên không phát tiếng động nào.
      carNoiseAcc += dt;
      if (drivingVehicle.kind !== 'bicycle' && Math.abs(drivingVehicle.speed) > 5.5 && carNoiseAcc > 0.5) {
        carNoiseAcc = 0;
        zombieAi.emitNoise(player.x, player.z, NOISE_RADIUS_3D.car, zombies, { zombieIndex });
      }
    } else {
      raycaster.setFromCamera(mouseNdc, camera);
      if (raycaster.ray.intersectPlane(groundPlane, aimPoint)) {
        aimRing.position.set(aimPoint.x, 0.24, aimPoint.z);
        if (camMode === 'follow') player.yaw = Math.atan2(aimPoint.x - player.x, aimPoint.z - player.z);
      }
      let mx = touchMoveX, mz = touchMoveZ;
      if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      const sprinting = keys.has('ShiftLeft') && state.stamina > 4 && (mx !== 0 || mz !== 0);
      // Pillar A1: Shift chạy thì tự đứng dậy khỏi lén lút.
      if (sprinting && sneaking) { sneaking = false; showToast('🚶 Đứng dậy chạy!'); syncHud(); }
      if (sprinting) state.stamina = Math.max(0, state.stamina - dt * (state.traits.includes('runner') ? 11 : 17));
      else state.stamina = Math.min(100, state.stamina + dt * 11);
      if (mx !== 0 || mz !== 0) {
        const len = Math.hypot(mx, mz); mx /= len; mz /= len;
        const sinT = Math.sin(cam.theta), cosT = Math.cos(cam.theta);
        const wx = mx * cosT + mz * sinT, wz = -mx * sinT + mz * cosT;
        // Pillar A1: tốc lén ×0.56 (đi 7.8 → 4.37 m/s).
        const spd = moveSpeed3d({ sneaking, sprinting, runnerTrait: state.traits.includes('runner') });
        const [nx, nz] = moveAxisSeparated(player.x, player.z, wx, wz, spd * dt, (tx, tz) => isPlayerBlocked(currentMap!, tx, tz));
        player.x = nx; player.z = nz;
      }
      playerGroup.position.set(player.x, floorYNow(), player.z);
      playerGroup.rotation.y = player.yaw;
      // Pillar A1: animation rig đi/chạy/cúi lén/vung vũ khí/giơ súng.
      updatePlayerRig(dt, mx !== 0 || mz !== 0, sprinting);
    }

    // Cutaway 3D interior detection
    const nearBIds = nearbyBuildingIds(player.x, player.z, 2);
    interiorMgr.refreshNearbyDoors(currentMap, player.x, player.z, nearBIds);
    // PILLAR A4: cầu thang gần cũng refresh cùng nhịp với cửa.
    interiorMgr.refreshNearbyStairs(currentMap, player.x, player.z, nearBIds, playerFloor);
    const inB = interiorMgr.findContainingBuilding(currentMap, player.x, player.z, nearBIds);
    if (inB !== state.currentBuilding) {
      state.currentBuilding = inB;
      // PILLAR A4: ra khỏi nhà / sang nhà khác thì về tầng trệt —
      // cầu thang chỉ nối các tầng trong cùng 1 nhà.
      if (playerFloor !== 0) { playerFloor = 0; interiorMgr.setFloor(0); }
      cityResult?.setCutawayBuilding(inB >= 0 ? inB : null);
      interiorMgr.setActiveBuilding(currentMap, inB >= 0 ? inB : null);
      hudIndoor.style.display = inB >= 0 ? 'block' : 'none';
      if (inB >= 0) hudIndoor.textContent = indoorHudText(inB);
    }

    // loop5-trader: đổi ngày -> đổi chỗ + restock (lazy nên nhảy ngày
    // bằng debug / ngủ / hái lượm đều đúng); mesh theo quận hiện tại.
    trader = ensureTraderForDay(trader, state.day);
    refreshTraderVisual();

    // loop12-pillar2: dọn xác hết hạn khi đổi ngày + còi báo động hú
    // lại mỗi 10 phút game trong lúc hú.
    tickPillar2();

    // loop6-radioquest: đổi ngày -> nhiệm vụ mới / quá hạn (lazy);
    // mesh người nhờ giúp theo quận hiện tại.
    refreshQuestVisual();

    // loop9-escape: đổi ngày / đổi bước -> vòng điểm hẹn theo quận
    // hiện tại (chỉ hiện khi ready/wait ở Ga Hà Nội).
    refreshEscapeVisual();

    // Context prompt — S4: 1 lần resolve qua registry
    // (interactPrompt), CÙNG thứ tự với tryInteractE. Chuỗi
    // prompt cũ (~170 dòng: nearTrader..nearV) đã xóa —
    // prompt và handler không còn 2 chuỗi riêng nữa
    // (bẫy quen thuộc: prompt nói 1 đằng, [E] làm 1 nẻo).
    // Prompt của từng entry sống trong registerAllInteracts();
    // resolve tính mới mỗi frame nên không còn cache prompt
    // để stale như trước.
    const promptText = interactPrompt(buildInteractCtx());
    promptEl.style.display = promptText ? 'block' : 'none';
    if (promptText) promptEl.textContent = promptText;

    // Zombies AI — nghe / điều tra / đập cửa / bầy đàn (zombieAi3d.ts).
    // Di chuyển + trạng thái do module quyết; cắn/sát thương vẫn ở dưới.
    // Đóng băng zombie cũng đóng băng di cư bầy (tickHerds trong guard).
    if (!debugFreezeZombies) zombieAi.tickHerds(dt);
    // O1b: chỉ ghi matrix/color zombie khi có thay đổi trong frame —
    // slot trống/ẩn/xác đã ghi rồi thì bỏ qua setMatrixAt.
    let zombieMatricesDirty = false;
    let zombieColorsDirty = false;
    // Q7: 6 closure `world` cho zombieAi.step chỉ capture currentMap /
    // interiorMgr (biến module, đọc lúc gọi nên hoist không đổi ngữ
    // nghĩa) — tạo 1 lần trước vòng thay vì mới mỗi zombie được step
    // mỗi frame (60–250 zombie × 6 closure/frame).
    const zombieStepWorld: Pick<AiWorld, 'isBlocked' | 'doorNear' | 'doorPlanks' | 'windowPlanks' | 'doorPos' | 'wallTarget'> = {
      isBlocked: (x, z) => isZombieBlocked(currentMap!, x, z),
      doorNear: (x, z) => zombieDoorNear(currentMap!, x, z),
      doorPlanks: (bIdx) => interiorMgr.barricades.get(bIdx) ?? 0,
      windowPlanks: (bIdx) => interiorMgr.windowBarricades.get(bIdx) ?? 0,
      doorPos: (bIdx) => zombieDoorPos(currentMap!, bIdx),
      wallTarget: (x, z) => zombieWallTarget(currentMap!, x, z),
    };
    for (let i = 0; i < MAX_ZOMBIES; i++) {
      const zb = zombies[i];
      if (!zb) {
        // Slot trống: giấu 1 lần rồi các frame sau bỏ qua.
        if (zombieSlotState[i] !== ZSLOT_HIDDEN) {
          hideZombieSlot(i);
          zombieSlotState[i] = ZSLOT_HIDDEN;
          zombieMatricesDirty = true;
        }
        continue;
      }
      if (!zb.alive) {
        // S3: zombie chết thì ra khỏi index (mọi đường chết đều đi
        // qua vòng này thay vì phải chèn remove vào damageZombie).
        zombieIndex.remove(i);
        if (zb.buried) {
          // loop12-pillar2: xác đã có mesh riêng trong corpseGroup —
          // giấu mesh nằm của zombie cũ, khỏi 2 xác chồng nhau.
          // O1b: giấu 1 lần rồi bỏ qua (buried không đổi lại false).
          if (zombieSlotState[i] !== ZSLOT_HIDDEN) {
            hideZombieSlot(i);
            zombieSlotState[i] = ZSLOT_HIDDEN;
            zombieMatricesDirty = true;
          }
          continue;
        }
        // Xác nằm: thân + đầu + tay nằm ngang cạnh nhau. Tư thế tĩnh
        // (x/z/phase/scale không đổi sau khi chết) nên chỉ ghi 1 lần.
        if (zombieSlotState[i] !== ZSLOT_CORPSE) {
          setZombiePart(zombieBodyMesh, i, zb.x, 0.22, zb.z, Math.PI / 2, zb.phase, 0, zb.scale);
          setZombiePart(zombieHeadMesh, i, zb.x + Math.sin(zb.phase) * 0.9, 0.22, zb.z + Math.cos(zb.phase) * 0.9, Math.PI / 2, zb.phase, 0, zb.scale);
          setZombiePart(zombieArmsMesh, i, zb.x - Math.sin(zb.phase) * 0.9, 0.22, zb.z - Math.cos(zb.phase) * 0.9, Math.PI / 2, zb.phase, 0, zb.scale);
          zombieHeadMesh.setColorAt(i, Z_DEAD);
          zombieBodyMesh.setColorAt(i, Z_DEAD);
          zombieArmsMesh.setColorAt(i, Z_DEAD);
          zombieSlotState[i] = ZSLOT_CORPSE;
          zombieMatricesDirty = true;
          zombieColorsDirty = true;
        }
        continue;
      }
      if (zb.hitFlash > 0) zb.hitFlash -= dt;
      if (zb.atkCd > 0) zb.atkCd -= dt;
      // S9: tier AI theo khoảng cách (0: 0–40m full, 1: 40–120m mỗi
      // 4 frame, 2: 120–300m 1 lần/giây, 3: >300m chỉ là số meta —
      // tick 1 giây dematerialize). Q6: xếp tier bằng bình phương
      // khoảng cách, khỏi Math.hypot (250 con/frame); distSq dùng
      // chung cho tier + cắn + ẩn mesh tier 2 xa.
      const dx = player.x - zb.x, dz = player.z - zb.z;
      const distSq = dx * dx + dz * dz;
      const tier = zombieTierForSq(distSq);
      const stepped = shouldStepTier(tier, aiFrameNo, i);
      // Debug: freeze zombies — no chase, no movement, no attack (the
      // matrix update below still runs so they render standing still).
      if (!debugFreezeZombies && stepped) {
        const playerMoving = !drivingVehicle && (
          keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD') ||
          keys.has('ArrowUp') || keys.has('ArrowDown') || keys.has('ArrowLeft') || keys.has('ArrowRight') ||
          touchMoveX !== 0 || touchMoveZ !== 0);
        const playerRunning = playerMoving && !sneaking && keys.has('ShiftLeft') && state.stamina > 4;
        const step = zombieAi.step(i, zb, dt, {
          playerX: player.x,
          playerZ: player.z,
          night: timeMode === 'night',
          bleeding: state.bleeding,
          playerMoving,
          playerRunning,
          // Pillar A1: lén lút — tầm nhìn ×0.55, bước chân 8m → 3m.
          playerSneaking: sneaking,
          playerInVehicle: !!drivingVehicle,
          // loop7-siege: bão thì zombie nghe bước chân giảm một nửa.
          hearingMult: stormWillHappen(state.day) ? STORM3D.hearingMult : 1,
          // Q7: 6 closure world hoist ra ngoài vòng (zombieStepWorld).
          ...zombieStepWorld,
        }, zombies, zombieIndex, tier === 0);
        zb.x += step.dx;
        zb.z += step.dz;
        if (step.dx !== 0 || step.dz !== 0) {
          const len = Math.hypot(step.dx, step.dz) || 1;
          zb.vx = (step.dx / len) * zb.speed;
          zb.vz = (step.dz / len) * zb.speed;
        }
        // S9: separation tier 0–1 qua zombieIndex — zombie gần nhau
        // hơn 0.8m thì đẩy nhau ra (mỗi bên chịu một nửa qua
        // separationPush; chỉ đẩy zb này, bên kia tới lượt nó).
        // Đẩy có thể lấn nhẹ vào mép tường (≤0.4m) — step sau có va
        // chạm sẽ chặn lại, chấp nhận được.
        if (tier <= 1) {
          const near = zombieIndex.queryRadius(zb.x, zb.z, SEPARATION_DIST, sepScratch);
          for (const j of near) {
            if (j === i) continue;
            const o = zombies[j];
            if (!o?.alive) continue;
            const push = separationPush(zb.x, zb.z, o.x, o.z, SEPARATION_DIST);
            zb.x += push.dx;
            zb.z += push.dz;
          }
        }
        for (const ev of step.events) handleZombieAiEvent(ev);
        // Debug god mode: zombies never damage the player.
        // loop3-bite-wall: chỉ cắn khi đường zombie→người chơi sạch —
        // tường/cửa đóng/vách ngăn chặn cắn xuyên (vanilla: zombie phải
        // đập vỡ cửa mà vào mới cắn được). Cửa mở/vỡ thì lối đi sạch.
        // PILLAR A4: zombie tầng trệt KHÔNG cắn được người tầng trên —
        // mọi zombie đều ở tầng trệt, cắn chỉ tính khi cùng tầng.
        if (!debugGod && !drivingVehicle && playerFloor === 0 && distSq < (1.2 * zb.scale) * (1.2 * zb.scale) && zb.atkCd <= 0
          && !segmentCrossesBlocked(zb.x, zb.z, player.x, player.z, (x, z) => isBiteBlocked(currentMap!, x, z))) {
          zb.atkCd = 1.1;
          // Vết thương + roll nhiễm Knox (trầy 7% / rách 25% / cắn 100%).
          const hit = applyZombieHit(med3d, nowAbsMin(), { brute: zb.kind === 'brute' });
          // loop12-A3: quần áo đang mặc roll đỡ theo vùng TRƯỚC khi
          // áp sát thương — đỡ được thì KHÔNG mất máu / vết thương /
          // Knox, chỉ trừ độ bền món đã đỡ (cắn 20 / rách 12 /
          // trầy 6); độ bền về 0 thì món rách hỏng. Vết thương đã
          // roll (kể cả Knox vừa nhiễm từ cú này) được gỡ bỏ.
          let biteBlocked = false;
          if (hit.wound) {
            const block = resolveClothingBlock(clothingWorn, hit.wound.part, hit.wound.type);
            if (block.blocked && block.slot) {
              biteBlocked = true;
              med3d.wounds = med3d.wounds.filter((w) => w.id !== hit.wound!.id);
              if (hit.knoxInfected) med3d.knox = null;
              const broke = damageClothingItem(clothingWorn, block.slot, hit.wound.type);
              if (broke === 'broke') {
                removeItem(block.itemId!, 1);
                refreshPlayerClothing();
                showToast(`🛡️ ${ITEMS[block.itemId!].name} đỡ được cú cắn nhưng RÁCH HỎNG!`);
              } else {
                showToast(`🛡️ ${ITEMS[block.itemId!].name} đỡ được ${WOUND_NAME3D[hit.wound.type]} (${BODY_PART_NAME3D[hit.wound.part]}) — độ bền còn ${clothingWorn[block.slot]!.durability}/${CLOTHING3D[block.itemId!].durabilityMax}`);
              }
            }
          }
          if (!biteBlocked) {
            // loop9-hidecraft: áo da thô trong túi giảm 30% sát thương
            // cắn (10 -> 7, brute 20 -> 14) — như quần áo da kháng cắn
            // trong vanilla; vết thương + roll Knox không đổi.
            state.hp = Math.max(0, state.hp - biteDamageWithVest(zb.kind === 'brute' ? 20 : 10, countItem('leather_vest') > 0));
            if (hit.wound) {
              state.bleeding = true;
              showToast(hit.knoxInfected
                ? `☣️ ${WOUND_NAME3D[hit.wound.type]} (${BODY_PART_NAME3D[hit.wound.part]}) — ĐÃ NHIỄM KNOX! Kháng sinh chỉ cầm cự, huyết thanh mới chữa được!`
                : `🩸 ${WOUND_NAME3D[hit.wound.type]} (${BODY_PART_NAME3D[hit.wound.part]}) — băng bó ngay [H]!`);
            }
          }
          state.hurtTimer = 0.35; playHurt();
          if (state.hp <= 0) triggerGameOver('Bị zombie cắn tử vong');
          syncHud();
        }
      }
      // S3: đồng bộ index sau khi zombie di chuyển (kể cả knockback
      // từ damageZombie hay khi bị đóng băng — update no-op nếu cùng ô).
      zombieIndex.update(i, zb.x, zb.z);
      // Pillar A1: zombie 3 phần (đầu + thân khom + 2 tay giơ về
      // phía trước) — 3 InstancedMesh, 3 draw call, tối đa 256 con,
      // màu theo kind như cũ; nhún/lắc theo bước (phase).
      // S9: tier 2 xa hơn 150m thì giấu mesh (ngoài tầm camera) —
      // vẫn là entity (AI 1 lần/giây), chỉ không render.
      if (tier === 2 && distSq > RENDER_HIDE_DIST_SQ) {
        // O1b: giấu 1 lần rồi bỏ qua; lại gần thì nhánh else ghi lại.
        if (zombieSlotState[i] !== ZSLOT_HIDDEN) {
          hideZombieSlot(i);
          zombieSlotState[i] = ZSLOT_HIDDEN;
          zombieMatricesDirty = true;
        }
      } else {
        const yaw = Math.atan2(zb.vx, zb.vz);
        const bob = Math.abs(Math.sin((debugFreezeZombies ? 0 : elapsed * 5) + zb.phase)) * 0.12;
        const stepSwing = Math.sin((debugFreezeZombies ? 0 : elapsed * 5) + zb.phase) * 0.1;
        const fwdX = Math.sin(yaw), fwdZ = Math.cos(yaw);
        const col = zb.hitFlash > 0 ? Z_FLASH : Z_COLORS[zb.kind];
        // Thân khom về trước (nghiêng 0.22 rad) + nhún theo bước.
        setZombiePart(zombieBodyMesh, i, zb.x, (0.78 * zb.scale) + bob, zb.z, 0.22, yaw, 0, zb.scale);
        // Đầu hơi chúi về trước theo thân.
        setZombiePart(zombieHeadMesh, i, zb.x + fwdX * 0.14 * zb.scale, (1.42 * zb.scale) + bob, zb.z + fwdZ * 0.14 * zb.scale, 0.35, yaw, 0, zb.scale);
        // 2 tay giơ thẳng về phía trước, lắc nhẹ theo bước.
        setZombiePart(zombieArmsMesh, i, zb.x + fwdX * 0.48 * zb.scale, (1.02 * zb.scale) + bob * 0.5 + stepSwing * 0.3, zb.z + fwdZ * 0.48 * zb.scale, 0, yaw, 0, zb.scale);
        zombieHeadMesh.setColorAt(i, col);
        zombieBodyMesh.setColorAt(i, col);
        zombieArmsMesh.setColorAt(i, col);
        zombieSlotState[i] = ZSLOT_VISIBLE;
        zombieMatricesDirty = true;
        zombieColorsDirty = true;
      }
    }
    // O1b: chỉ upload buffer khi thực sự có matrix/color đổi trong frame.
    if (zombieMatricesDirty) {
      zombieHeadMesh.instanceMatrix.needsUpdate = true;
      zombieBodyMesh.instanceMatrix.needsUpdate = true;
      zombieArmsMesh.instanceMatrix.needsUpdate = true;
    }
    if (zombieColorsDirty) {
      if (zombieHeadMesh.instanceColor) zombieHeadMesh.instanceColor.needsUpdate = true;
      if (zombieBodyMesh.instanceColor) zombieBodyMesh.instanceColor.needsUpdate = true;
      if (zombieArmsMesh.instanceColor) zombieArmsMesh.instanceColor.needsUpdate = true;
    }

    // S9: meta-population tick 1 lần/giây (dematerialize xa,
    // materialize gần, đánh dấu cell vừa thấy) — không chạy khi
    // đóng băng zombie (test gọi tickZombiePop trực tiếp).
    if (aiFrameNo % 60 === 0 && !debugFreezeZombies) tickZombiePop();

    // loop10-dog: chó đi theo / lang thang / bỏ chạy + sủa báo zombie
    // + zombie cắn chó (chạy sau vòng zombie để alertZombies của
    // tiếng sủa tính trên vị trí zombie mới nhất).
    tickDogs(dt, elapsed);
  } else {
    // Not playing (dead, a modal is open, or back at the menu): the
    // prompt is only refreshed inside the gate above, so hide it here
    // or it freezes on its last text — e.g. the door prompt stuck on
    // the main menu after dying next to an open door.
    hideInteractPrompt();
  }

  if (camMode === 'follow') {
    cam.targetX += (player.x - cam.targetX) * Math.min(1, dt * 9);
    cam.targetZ += (player.z - cam.targetZ) * Math.min(1, dt * 9);
  }
  camera.position.set(
    cam.targetX + cam.dist * Math.sin(cam.phi) * Math.sin(cam.theta),
    Math.max(5, cam.dist * Math.cos(cam.phi)),
    cam.targetZ + cam.dist * Math.sin(cam.phi) * Math.cos(cam.theta),
  );
  camera.lookAt(cam.targetX, 1.5 + floorYNow(), cam.targetZ);

  const desiredExtent = Math.max(55, Math.min(260, cam.dist * 0.72));
  if (Math.hypot(cam.targetX - lastShadowX, cam.targetZ - lastShadowZ) > desiredExtent * 0.18 || Math.abs(desiredExtent - lastShadowExtent) / (lastShadowExtent || 1) > 0.22) {
    sunLight.shadow.camera.left = -desiredExtent; sunLight.shadow.camera.right = desiredExtent;
    sunLight.shadow.camera.top = desiredExtent; sunLight.shadow.camera.bottom = -desiredExtent;
    sunLight.shadow.camera.updateProjectionMatrix();
    const sd = timeMode === 'sunset' ? new THREE.Vector3(-220, 95, 110) : new THREE.Vector3(-170, 185, 145);
    sunLight.position.set(cam.targetX + sd.x, sd.y, cam.targetZ + sd.z);
    sunLight.target.position.set(cam.targetX, 0, cam.targetZ);
    sunLight.target.updateMatrixWorld();
    renderer.shadowMap.needsUpdate = true;
    lastShadowX = cam.targetX; lastShadowZ = cam.targetZ; lastShadowExtent = desiredExtent;
  }

  // loop2-content: đuốc cầm tay tự phát sáng (yếu hơn đèn pin).
  const torchLit = state.equippedId === 'torch';
  flashlight.intensity = state.flashlightOn ? (timeMode === 'night' ? 32 : 8) : torchLit ? (timeMode === 'night' ? 12 : 4) : 0;
  if (flashlight.intensity > 0) {
    flashlight.position.set(player.x, 2.2 + floorYNow(), player.z);
    flashlight.target.position.set(player.x + Math.sin(player.yaw) * 20, 0.4 + floorYNow(), player.z + Math.cos(player.yaw) * 20);
    flashlight.target.updateMatrixWorld();
  }

  renderer.render(scene, camera);

  // Landmark labels (visible mainly in map view or distant landmarks)
  const w = window.innerWidth, h = window.innerHeight;
  const placed: [number, number][] = [];
  for (const item of labelNodes) {
    if (camMode !== 'map') { item.el.style.display = 'none'; continue; }
    projVec.set(item.lm.x, item.lm.y, item.lm.z).project(camera);
    if (projVec.z > 1 || Math.abs(projVec.x) > 1.05 || Math.abs(projVec.y) > 1.05) { item.el.style.display = 'none'; continue; }
    const sx = (projVec.x * 0.5 + 0.5) * w, sy = (-projVec.y * 0.5 + 0.5) * h;
    if (placed.some(([px, py]) => Math.abs(px - sx) < 110 && Math.abs(py - sy) < 26)) { item.el.style.display = 'none'; continue; }
    placed.push([sx, sy]);
    item.el.style.display = 'block'; item.el.style.left = `${sx.toFixed(0)}px`; item.el.style.top = `${sy.toFixed(0)}px`;
  }

  // Zombie dots on the map view (M): one red dot per living zombie,
  // projected from world coords like the landmark labels above, so a
  // dot tracks its zombie as it moves. Computed only while the map is
  // open (and the player is alive, no modal open); the moment the map
  // closes, every dot is hidden in one pass — nothing floats outside
  // the map. Costs nothing in follow mode: after the first hide pass
  // the else branch is skipped via dotsShown.
  if (camMode === 'map' && !state.dead && !anyModalOpen()) {
    const dots = projectZombieDots(zombies, MAX_ZOMBIES, camera, w, h);
    for (let i = 0; i < MAX_ZOMBIES; i++) {
      const el = zombieDotEls[i];
      const d = dots[i];
      if (!d.visible) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${d.sx.toFixed(0)}px`;
      el.style.top = `${d.sy.toFixed(0)}px`;
    }
    // loop5-supplydrop: chấm VÀNG cho thùng tiếp tế chưa mở trong
    // quận hiện tại (map [M] chỉ hiện quận này — thùng quận khác
    // hiện khi sang đó, như zombie).
    const crateSources = cratesHere().map((c) => ({ x: c.x, z: c.z, alive: true }));
    const crateDots = projectDots(crateSources, MAX_CRATE_DOTS, camera, w, h);
    for (let i = 0; i < MAX_CRATE_DOTS; i++) {
      const el = crateDotEls[i];
      const d = crateDots[i];
      if (!d.visible) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${d.sx.toFixed(0)}px`;
      el.style.top = `${d.sy.toFixed(0)}px`;
    }
    // loop11-npcmarkers: dấu NPC ĐÃ CHIÊU MỘ + thương nhân trên map
    // [M] — tính lại mỗi frame khi map mở, cùng cơ chế refresh như
    // chấm đỏ zombie / chấm vàng thùng. KHÔNG cache (bài học fix
    // trader đợt 9: không bao giờ cache kết quả null; NPC chiêu mộ
    // đi theo người chơi nên vị trí đổi liên tục, cache càng sai).
    // Chỉ quận hiện tại: worldMgr.npcs chỉ tồn tại theo quận hiện
    // tại (loadZone clear + spawn lại), NPC chưa chiêu mộ không có
    // dấu; traderAnchor null khi thương nhân ở quận khác nên nguồn
    // rỗng là dấu tự biến mất khi sang quận khác / đổi ngày đổi chỗ.
    const npcSources = worldMgr.npcs.filter((n) => n.recruited).map((n) => ({ x: n.x, z: n.z, alive: true }));
    const npcDots = projectDots(npcSources, MAX_NPC_DOTS, camera, w, h);
    for (let i = 0; i < MAX_NPC_DOTS; i++) {
      const el = npcDotEls[i];
      const d = npcDots[i];
      if (!d.visible) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${d.sx.toFixed(0)}px`;
      el.style.top = `${d.sy.toFixed(0)}px`;
    }
    const traderSources = traderAnchor ? [{ x: traderAnchor.x, z: traderAnchor.z, alive: true }] : [];
    const traderDots = projectDots(traderSources, MAX_TRADER_DOTS, camera, w, h);
    for (let i = 0; i < MAX_TRADER_DOTS; i++) {
      const el = traderDotEls[i];
      const d = traderDots[i];
      if (!d.visible) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${d.sx.toFixed(0)}px`;
      el.style.top = `${d.sy.toFixed(0)}px`;
    }
    dotsShown = true;
  } else if (dotsShown) {
    for (const el of zombieDotEls) el.style.display = 'none';
    for (const el of crateDotEls) el.style.display = 'none';
    for (const el of npcDotEls) el.style.display = 'none';
    for (const el of traderDotEls) el.style.display = 'none';
    dotsShown = false;
  }

  hudAcc += dt; streetAcc += dt;
  if (hudAcc >= 0.3) { syncHud(); hudAcc = 0; }
  if (streetAcc >= 1.2 && currentMap) { refreshStreetLabel(); streetAcc = 0; }
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc >= 0.4) { stFps.textContent = String(Math.round(fpsFrames / fpsAcc)); stDc.textContent = String(renderer.info.render.calls); fpsAcc = 0; fpsFrames = 0; }
}

// --- Debug Mode (?debug=1) -------------------------------------------------
// Fast eye-checking: teleport, set the clock, god mode, freeze zombies.
// OFF by default — the URL param gates everything: without ?debug=1 no
// debug panel exists in the DOM and no debug code path runs, so normal
// gameplay is byte-identical. Test URL: /?debug=1 (or /3d.html?debug=1).
const DEBUG_MODE = new URLSearchParams(window.location.search).get('debug') === '1';
let debugGod = false;
let debugFreezeZombies = false;
let debugFreezeTime = false;
// loop-autotest: hệ số tua nhanh đồng hồ game (nút 1x/10x/60x trên
// panel debug) — chỉ nhân dòng tăng đồng hồ, KHÔNG nhân dt render /
// zombie / vật lý (xe, đánh nhau vẫn chạy tốc độ thật).
let debugClockSpeed = 1;
let debugPanelEl: HTMLDivElement | null = null;

function debugModeForHour(h: number): 'day' | 'sunset' | 'night' {
  return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'sunset' : 'night';
}

/** Debug: set the in-game clock. Sky/lighting follow the hour (day 06-17,
 *  sunset 17-20, night otherwise) via the same applySkyLighting the
 *  natural clock uses. Nhảy TỚI (giờ mới > giờ hiện tại) thì tick y tế
 *  theo đúng số phút đã nhảy — Knox / lành vết thương / băng bẩn chạy
 *  theo giờ game, không theo frame; quay NGƯỢC giờ thì không tick
 *  (không tua ngược được thời gian y tế, chỉ tua tới). */
function debugSetTime(hour: number): void {
  const prevAbs = nowAbsMin();
  state.gameMinutes = hour * 60;
  applySkyLighting(debugModeForHour(hour));
  if (advanceMedical(nowAbsMin() - prevAbs)) { triggerGameOver('☣️ Chết vì nhiễm Knox'); return; }
  syncHud();
  showToast(`🕐 Debug: đặt giờ ${String(hour).padStart(2, '0')}:00`);
}

/** Debug: nearest walkable spot to (x, z) — not in water, not inside a
 *  building wall. Spiral search out to 60 m; null when nothing is found. */
function debugFindWalkable(map: GameMap, x: number, z: number): { x: number; z: number } | null {
  if (!isPlayerBlocked(map, x, z)) return { x, z };
  for (let r = 2; r <= 60; r += 2) {
    for (let a = 0; a < 12; a++) {
      const nx = x + Math.cos((a * Math.PI) / 6) * r;
      const nz = z + Math.sin((a * Math.PI) / 6) * r;
      if (!isPlayerBlocked(map, nx, nz)) return { x: nx, z: nz };
    }
  }
  return null;
}

/** Debug: teleport to (x, z) in zone `slug`. Loads the zone first when it
 *  differs from the current one, then places the player on walkable ground
 *  near the target (never inside a house or in water). */
async function debugTeleport(slug: string, x: number, z: number, label: string): Promise<void> {
  if (gamePhase !== 'playing') { showToast('⚠️ Debug: bắt đầu chơi rồi mới teleport!'); return; }
  if (slug !== state.zoneSlug) await loadZone(slug, null, true);
  const map = currentMap!;
  const spot = debugFindWalkable(map, x, z);
  if (!spot) { showToast(`⚠️ Debug: không tìm được chỗ đứng gần (${x}, ${z})`); return; }
  drivingVehicle = null;
  player.x = spot.x; player.z = spot.z;
  playerGroup.position.set(player.x, 0, player.z);
  cam.targetX = player.x; cam.targetZ = player.z;
  interiorMgr.refreshNearbyDoors(map, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), true);
  syncHud();
  // loop11-eyefix6 (b): same-zone teleport has no loadZone, so refresh
  // the street label here for the new position (and restart the
  // throttle); without this the old street stayed until the next
  // 1.2 s tick — the stale label the eye-check saw.
  refreshStreetLabel();
  streetAcc = 0;
  showToast(`📍 Debug: tới ${label} (${Math.round(spot.x)}, ${Math.round(spot.z)})`);
}

/** Debug: reload a zone and leave the player at its normal spawn point. */
async function debugTeleportSpawn(slug: string, label: string): Promise<void> {
  if (gamePhase !== 'playing') { showToast('⚠️ Debug: bắt đầu chơi rồi mới teleport!'); return; }
  await loadZone(slug, null, false);
  syncHud();
  showToast(`📍 Debug: tới ${label} (điểm spawn)`);
}

/** Debug: jump to a day number (power/water cut at day >= 14, helicopter
 *  from day >= 2 at 14:00). Time-of-day is kept; only the day changes.
 *  BUG CŨ (loop3-med-tick): chỉ đổi state.day, không tick y tế —
 *  nhảy +2 ngày mà đồng hồ Knox chỉ nhích ~1 giờ (phần chạy theo
 *  frame sau đó), vết thương gần như không lành, băng không bẩn.
 *  Nay tick y tế theo đúng (ngày mới − ngày cũ) × 1440 phút; nhảy
 *  NGƯỢC ngày thì không tick (không tua ngược được thời gian y tế). */
function debugSetDay(day: number): void {
  if (gamePhase !== 'playing') { showToast('⚠️ Debug: bắt đầu chơi rồi mới đặt ngày!'); return; }
  if (!Number.isFinite(day) || day < 1) { showToast('⚠️ Debug: nhập số ngày >= 1!'); return; }
  const prevAbs = nowAbsMin();
  state.day = Math.floor(day);
  if (advanceMedical(nowAbsMin() - prevAbs)) { triggerGameOver('☣️ Chết vì nhiễm Knox'); return; }
  syncHud();
  showToast(`📅 Debug: nhảy tới ngày ${state.day}${state.day >= 14 ? ' (điện/nước đã cắt)' : state.day >= 2 ? ' (trực thăng có thể xuất hiện lúc 14:00)' : ''}`);
}

/** loop-autotest: tua đồng hồ tới trước `minutes` phút bằng ĐÚNG nhịp
 *  tự nhiên — bước từng mốc giờ, mỗi mốc chạy runHourlyTick (phát
 *  sóng radio, trực thăng, mưa) như khi đồng hồ chạy thật; không dùng
 *  debugSetTime thô (nó bỏ qua mốc). Cuối cùng tick y tế theo tổng
 *  phút đã tua + cập nhật ánh sáng/HUD. */
function advanceClockNatural(minutes: number): void {
  if (gamePhase !== 'playing') { showToast('⚠️ Debug: bắt đầu chơi rồi mới tua đồng hồ!'); return; }
  const startAbs = nowAbsMin();
  let remaining = Math.max(0, Math.floor(minutes));
  while (remaining > 0) {
    const prevAbs = nowAbsMin();
    const prevHr = Math.floor(state.gameMinutes / 60);
    const toNextHour = 60 - (state.gameMinutes % 60);
    const step = Math.min(remaining, toNextHour);
    state.gameMinutes += step;
    if (state.gameMinutes >= 24 * 60) { state.gameMinutes -= 24 * 60; state.day++; showToast(`🌅 Ngày ${state.day} tại Hà Nội 2026`); }
    remaining -= step;
    tickFarmDays();
    tickTrapDays();
    const curHr = Math.floor(state.gameMinutes / 60);
    if (curHr !== prevHr) runHourlyTick(prevAbs, curHr);
  }
  if (advanceMedical(nowAbsMin() - startAbs)) { triggerGameOver('☣️ Chết vì nhiễm Knox'); return; }
  // loop12-lights: tua giờ cũng làm vũng đầy/khô theo đúng số phút
  // đã tua (mưa lấy trạng thái hiện tại — mưa đổi theo ngày ở mốc 06:00).
  {
    const w = updatePuddleWetness(puddleWet, fxMgr.raining, nowAbsMin() - startAbs);
    if (w !== puddleWet) {
      puddleWet = w;
      if (cityResult) cityResult.setPuddleWetness(w);
    }
  }
  applySkyLighting(debugModeForHour(Math.floor(state.gameMinutes / 60)));
  syncHud();
}

/** loop-autotest: đốt hết lửa trại ngay (fuel về 0) — để test lửa tắt
 *  mà không chờ ~1–2 giờ game. */
function debugBurnOutCampfires(): void {
  if (gamePhase !== 'playing') { showToast('⚠️ Debug: bắt đầu chơi rồi mới đốt lửa!'); return; }
  for (const f of campfires) f.fuel = 0;
  refreshCampfireVisuals();
  syncHud();
  showToast(`🔥 Debug: đã đốt hết ${campfires.length} lửa trại (fuel về 0)`);
}

/** loop-autotest: qua 1 ngày — nhảy +1 ngày kèm tick y tế/bẫy/luống
 *  theo đúng luật nhảy ngày hiện có (debugSetDay đã tick y tế). */
function debugNextDay(): void {
  if (gamePhase !== 'playing') { showToast('⚠️ Debug: bắt đầu chơi rồi mới qua ngày!'); return; }
  debugSetDay(state.day + 1);
  tickTrapDays();
  tickFarmDays();
}

/** Debug: set the weather right now (sun or rain — the game has no storm
 *  system). The 06:00 hourly roll can still change it later, unless time
 *  is frozen (then no hour change ever fires). */
function debugSetWeather(raining: boolean): void {
  if (gamePhase !== 'playing') { showToast('⚠️ Debug: bắt đầu chơi rồi mới đổi thời tiết!'); return; }
  fxMgr.setRaining(raining);
  syncHud();
  showToast(raining ? '🌧️ Debug: trời mưa ngay bây giờ' : '☀️ Debug: trời quang ngay bây giờ');
}

/** Debug: spawn one walker ~5 m from the player, on walkable ground.
 *  Uses the same object shape as the zone spawn loop; the per-frame
 *  InstancedMesh update picks it up, so map dots see it too. */
function debugSpawnZombieNear(): void {
  if (gamePhase !== 'playing' || !currentMap) { showToast('⚠️ Debug: bắt đầu chơi rồi mới spawn zombie!'); return; }
  if (zombies.length >= MAX_ZOMBIES) { showToast(`⚠️ Debug: đã đủ ${MAX_ZOMBIES} zombie rồi!`); return; }
  const a = Math.random() * Math.PI * 2;
  const spot = debugFindWalkable(currentMap, player.x + Math.cos(a) * 5, player.z + Math.sin(a) * 5)
    ?? debugFindWalkable(currentMap, player.x, player.z);
  if (!spot) { showToast('⚠️ Debug: không tìm được chỗ spawn zombie gần đây!'); return; }
  zombies.push({ x: spot.x, z: spot.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 });
  zombieIndex.insert(zombies.length - 1, spot.x, spot.z); // S3
  syncHud();
  showToast(`🧟 Debug: spawn zombie ở (${Math.round(spot.x)}, ${Math.round(spot.z)})`);
}

/** Debug: remove every zombie (clean slate for map-dot / combat tests).
 *  Removes them from the array outright — no corpses left lying around.
 *  They only come back on the next zone load. */
function debugClearZombies(): void {
  if (gamePhase !== 'playing') { showToast('⚠️ Debug: bắt đầu chơi rồi mới xóa zombie!'); return; }
  const n = zombies.length;
  zombies.length = 0;
  // S3: mảng bị xóa sạch → index cũ bỏ hết.
  zombieIndex.clear();
  zombieIndexLen = 0;
  zombieAi.resetZombieStates();
  syncHud();
  showToast(`🧟 Debug: đã xóa ${n} zombie`);
}

/** Debug: step into the nearest house — opens its door (and clears any
 *  planks on it) then places the player just inside the doorway, so the
 *  cutaway/interior can be checked without steering through the door by
 *  hand. The door normal is centroid-based, so on concave houses it can
 *  point inward: try both sides and keep the first spot that is both
 *  unblocked and inside the house polygon. */
function debugEnterNearestHouse(): void {
  if (gamePhase !== 'playing' || !currentMap) { showToast('⚠️ Debug: bắt đầu chơi rồi mới vào nhà!'); return; }
  const map = currentMap;
  let best: { bIdx: number; dist: number } | null = null;
  for (const r of [2, 4, 8]) {
    for (const bIdx of nearbyBuildingIds(player.x, player.z, r)) {
      const d = distToDoorOpening(player.x, player.z, interiorMgr.getDoor(map, bIdx));
      if (!best || d < best.dist) best = { bIdx, dist: d };
    }
    if (best) break;
  }
  if (!best) { showToast('⚠️ Debug: không có nhà nào gần đây!'); return; }
  const bIdx = best.bIdx;
  const door = interiorMgr.getDoor(map, bIdx);
  interiorMgr.openDoors.add(bIdx);
  interiorMgr.barricades.delete(bIdx);
  zombieAi.setDoorPlanks(bIdx, 0);
  const b = map.buildings[bIdx];
  let spot: { x: number; z: number } | null = null;
  outer: for (const depth of [1.5, 1.0, 2.2, 2.8]) {
    for (const sign of [-1, 1]) {
      const x = door.mid.x + door.nx * sign * depth;
      const z = door.mid.y + door.ny * sign * depth;
      if (pointInPoly(x, z, b.poly) && !isPlayerBlocked(map, x, z)) { spot = { x, z }; break outer; }
    }
  }
  if (!spot) { showToast('⚠️ Debug: cửa đã mở nhưng không tìm được chỗ đứng trong nhà!'); return; }
  drivingVehicle = null;
  player.x = spot.x; player.z = spot.z;
  playerGroup.position.set(player.x, 0, player.z);
  cam.targetX = player.x; cam.targetZ = player.z;
  interiorMgr.refreshNearbyDoors(map, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), true);
  syncHud();
  showToast(`🏠 Debug: vào ${buildingDisplayName(b)} (cửa đã mở)`);
}

/** Debug: give an item from the 3D catalog. The id comes from a <select>
 *  built from ITEMS, so it always exists; the guard is for safety.
 *  addItem() still enforces the carry-weight cap as a backstop, but
 *  loop10-feedback (d): the pre-check below toasts the EXACT reason
 *  first (which item + how heavy + how much room is left) — before,
 *  an overweight give failed silently inside addItem's generic
 *  toast (and the old toast even showed the current weight, which
 *  looked under the cap). The pouch cap rule mirrors addItem: a
 *  first leather pouch raises the cap BEFORE the fit check. */
function debugGiveItem(id: string, qty: number): void {
  if (gamePhase !== 'playing') { showToast('⚠️ Debug: bắt đầu chơi rồi mới cho đồ!'); return; }
  const def = ITEMS[id];
  if (!def) { showToast(`⚠️ Debug: không có item '${id}' trong catalog 3D!`); return; }
  if (!Number.isFinite(qty) || qty < 1) { showToast('⚠️ Debug: nhập số lượng >= 1!'); return; }
  const n = Math.floor(qty);
  const cap = id === 'leather_pouch' && countItem('leather_pouch') === 0
    ? state.maxWeight + LEATHER_POUCH_BONUS_KG : state.maxWeight;
  if (!fitsWeight(totalWeight(), def.weight * n, cap)) {
    showToast(debugGiveOverweightText(def.name, n, def.weight, totalWeight(), cap));
    return;
  }
  if (!addItem(id, Math.floor(qty))) return; // backstop: addItem toasts the reason (overweight)
  syncHud();
  showToast(`🎒 Debug: cho ${n}× ${def.name}`);
}

// Teleport presets — coordinates verified against the real map data:
// Đặng Tiến Đông road point near the Hoàng Cầu spawn; Hồ Linh Quang
// (-760, -83) is IN the lake, so the walkable search lands on its east
// shore edge (~-747) instead of dry land 60 m east; Cổng Bạch Mai =
// (-80, 200), on Đường Giải Phóng at the mouth of the hospital's own
// driveway (w=3.5, (-238, 199) → (-81, 200)) — the real main gate
// (78 Giải Phóng). loop11-eyefix6 (a): the OLD (-262, 238) was NOT
// the gate — it is the "Bệnh viện Bạch Mai" POI node (-262.3, 237.6),
// the hospital centroid deep inside the grounds (nhà A9/A10/A11
// around it, ~205 m east of Giải Phóng), so the walkable search
// landed inside the complex, 318 m from the zone spawn (-55.5, -3.7)
// on Giải Phóng that the eye-check cited as the hospital.
const DEBUG_PRESETS: { label: string; run: () => void }[] = [
  { label: '🏠 Spawn Hoàng Cầu', run: () => { void debugTeleportSpawn('hoang-cau', 'Hoàng Cầu'); } },
  { label: '🛣️ Đặng Tiến Đông', run: () => { void debugTeleport('hoang-cau', 16, -23, 'Đặng Tiến Đông'); } },
  { label: '🏞️ Hồ Linh Quang', run: () => { void debugTeleport('ga-hanoi', -760, -83, 'Hồ Linh Quang'); } },
  { label: '🏮 Phố Cổ', run: () => { void debugTeleportSpawn('pho-co', 'Phố Cổ'); } },
  { label: '🏥 Bạch Mai', run: () => { void debugTeleportSpawn('bach-mai', 'Bạch Mai'); } },
  { label: '🚪 Cổng Bạch Mai', run: () => { void debugTeleport('bach-mai', -80, 200, 'Cổng Bạch Mai'); } },
];
const DEBUG_TIMES = [6, 12, 17, 20, 0];

function debugBuildPanel(): void {
  const panel = document.createElement('div');
  panel.id = 'debug-panel';
  panel.innerHTML = `
    <div class="dbg-head"><span>🐛 DEBUG <small>?debug=1</small></span><button type="button" id="debug-collapse" title="Thu gọn">–</button></div>
    <div class="dbg-body" id="debug-body">
      <div class="dbg-sec">📍 Teleport</div>
      <div class="dbg-row">
        <input id="debug-tp-x" type="number" placeholder="X" />
        <input id="debug-tp-z" type="number" placeholder="Z" />
        <button type="button" class="dbg-btn" id="debug-tp-go">Đi →</button>
      </div>
      <div class="dbg-grid" id="debug-presets"></div>
      <div class="dbg-sec">🕐 Đặt giờ</div>
      <div class="dbg-row" id="debug-times"></div>
      <div class="dbg-sec">🧊 Đóng băng time</div>
      <div class="dbg-row">
        <button type="button" class="dbg-btn" id="debug-freeze-time">Đóng băng time: TẮT</button>
      </div>
      <div class="dbg-sec">📅 Đặt ngày</div>
      <div class="dbg-row">
        <input id="debug-day" type="number" placeholder="Ngày" min="1" />
        <button type="button" class="dbg-btn" id="debug-day-go">Nhảy tới</button>
      </div>
      <div class="dbg-sec">🌦️ Thời tiết</div>
      <div class="dbg-row">
        <button type="button" class="dbg-btn" id="debug-weather-sun">☀️ Nắng</button>
        <button type="button" class="dbg-btn" id="debug-weather-rain">🌧️ Mưa</button>
      </div>
      <div class="dbg-sec">🏠 Vào nhà</div>
      <div class="dbg-row">
        <button type="button" class="dbg-btn" id="debug-enter-house">Vào nhà gần nhất</button>
      </div>
      <div class="dbg-sec">🧟 Zombie</div>
      <div class="dbg-row">
        <button type="button" class="dbg-btn" id="debug-spawn-zombie">Spawn zombie gần</button>
        <button type="button" class="dbg-btn" id="debug-clear-zombies">Xóa hết zombie</button>
      </div>
      <div class="dbg-sec">🎒 Cho đồ</div>
      <div class="dbg-row">
        <select id="debug-item"></select>
        <input id="debug-item-qty" type="number" value="1" min="1" />
        <button type="button" class="dbg-btn" id="debug-item-give">Cho</button>
      </div>
      <div class="dbg-sec">🛡️ Chế độ</div>
      <div class="dbg-row">
        <button type="button" class="dbg-btn" id="debug-god">God mode: TẮT</button>
        <button type="button" class="dbg-btn" id="debug-freeze">Đóng băng zombie: TẮT</button>
      </div>
      <div class="dbg-sec">⏩ Tua nhanh</div>
      <div class="dbg-row">
        <button type="button" class="dbg-btn" id="debug-speed-1">⏱️ 1x</button>
        <button type="button" class="dbg-btn" id="debug-speed-10">⏱️ 10x</button>
        <button type="button" class="dbg-btn" id="debug-speed-60">⏱️ 60x</button>
      </div>
      <div class="dbg-row">
        <button type="button" class="dbg-btn" id="debug-next-broadcast">📻 Tới mốc phát sóng</button>
        <button type="button" class="dbg-btn" id="debug-burn-fires">🔥 Đốt hết lửa trại</button>
        <button type="button" class="dbg-btn" id="debug-next-day">📅 Qua 1 ngày</button>
      </div>
      <div class="dbg-pos" id="debug-pos"></div>
      <button type="button" class="dbg-close" id="debug-close">❌ Tắt debug (mở lại bằng ?debug=1)</button>
    </div>`;
  document.body.appendChild(panel);
  debugPanelEl = panel;

  const body = panel.querySelector<HTMLElement>('#debug-body')!;
  panel.querySelector('#debug-collapse')!.addEventListener('click', () => {
    const hidden = body.style.display === 'none';
    body.style.display = hidden ? 'block' : 'none';
    (panel.querySelector('#debug-collapse') as HTMLButtonElement).textContent = hidden ? '–' : '+';
  });
  panel.querySelector('#debug-close')!.addEventListener('click', () => {
    panel.style.display = 'none';
    showToast('🐛 Đã tắt panel debug — tải lại trang với ?debug=1 để mở lại.');
  });

  const presetsEl = panel.querySelector('#debug-presets')!;
  for (const p of DEBUG_PRESETS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dbg-btn'; b.textContent = p.label;
    b.addEventListener('click', p.run);
    presetsEl.appendChild(b);
  }
  const timesEl = panel.querySelector('#debug-times')!;
  for (const h of DEBUG_TIMES) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dbg-btn'; b.textContent = `${String(h).padStart(2, '0')}:00`;
    b.addEventListener('click', () => debugSetTime(h));
    timesEl.appendChild(b);
  }
  panel.querySelector('#debug-tp-go')!.addEventListener('click', () => {
    const x = Number((panel.querySelector('#debug-tp-x') as HTMLInputElement).value);
    const z = Number((panel.querySelector('#debug-tp-z') as HTMLInputElement).value);
    if (!Number.isFinite(x) || !Number.isFinite(z)) { showToast('⚠️ Debug: nhập số X và Z!'); return; }
    void debugTeleport(state.zoneSlug, x, z, `(${x}, ${z})`);
  });
  const godBtn = panel.querySelector('#debug-god') as HTMLButtonElement;
  godBtn.addEventListener('click', () => {
    debugGod = !debugGod;
    godBtn.textContent = `God mode: ${debugGod ? 'BẬT' : 'TẮT'}`;
    godBtn.classList.toggle('on', debugGod);
    showToast(debugGod ? '🛡️ Debug: God mode BẬT (không mất máu/đói/khát/mệt)' : '🛡️ Debug: God mode TẮT');
  });
  const freezeBtn = panel.querySelector('#debug-freeze') as HTMLButtonElement;
  freezeBtn.addEventListener('click', () => {
    debugFreezeZombies = !debugFreezeZombies;
    freezeBtn.textContent = `Đóng băng zombie: ${debugFreezeZombies ? 'BẬT' : 'TẮT'}`;
    freezeBtn.classList.toggle('on', debugFreezeZombies);
    showToast(debugFreezeZombies ? '🧊 Debug: zombie đóng băng' : '🧊 Debug: zombie hoạt động lại');
  });
  const freezeTimeBtn = panel.querySelector('#debug-freeze-time') as HTMLButtonElement;
  freezeTimeBtn.addEventListener('click', () => {
    debugFreezeTime = !debugFreezeTime;
    freezeTimeBtn.textContent = `Đóng băng time: ${debugFreezeTime ? 'BẬT' : 'TẮT'}`;
    freezeTimeBtn.classList.toggle('on', debugFreezeTime);
    showToast(debugFreezeTime ? '⏸️ Debug: đồng hồ đóng băng (kết hợp đặt giờ để giữ ánh sáng)' : '▶️ Debug: đồng hồ chạy lại');
  });
  panel.querySelector('#debug-day-go')!.addEventListener('click', () => {
    const n = Number((panel.querySelector('#debug-day') as HTMLInputElement).value);
    debugSetDay(n);
  });
  panel.querySelector('#debug-weather-sun')!.addEventListener('click', () => debugSetWeather(false));
  panel.querySelector('#debug-weather-rain')!.addEventListener('click', () => debugSetWeather(true));
  panel.querySelector('#debug-enter-house')!.addEventListener('click', () => debugEnterNearestHouse());
  panel.querySelector('#debug-spawn-zombie')!.addEventListener('click', () => debugSpawnZombieNear());
  panel.querySelector('#debug-clear-zombies')!.addEventListener('click', () => debugClearZombies());
  const speedBtns: [number, string][] = [[1, '#debug-speed-1'], [10, '#debug-speed-10'], [60, '#debug-speed-60']];
  for (const [spd, sel] of speedBtns) {
    const b = panel.querySelector(sel) as HTMLButtonElement;
    b.classList.toggle('on', debugClockSpeed === spd);
    b.addEventListener('click', () => {
      debugClockSpeed = spd;
      for (const [s2, sel2] of speedBtns) (panel.querySelector(sel2) as HTMLButtonElement).classList.toggle('on', s2 === spd);
      showToast(`⏩ Debug: tốc độ đồng hồ ${spd}x`);
      debugRefreshPos();
    });
  }
  panel.querySelector('#debug-next-broadcast')!.addEventListener('click', () => {
    advanceClockNatural(minutesToNextBroadcastSlot(state.gameMinutes));
    showToast('📻 Debug: đã tới mốc phát sóng kế tiếp');
  });
  panel.querySelector('#debug-burn-fires')!.addEventListener('click', () => debugBurnOutCampfires());
  panel.querySelector('#debug-next-day')!.addEventListener('click', () => debugNextDay());
  const itemSel = panel.querySelector('#debug-item') as HTMLSelectElement;
  for (const def of Object.values(ITEMS)) {
    const opt = document.createElement('option');
    opt.value = def.id; opt.textContent = def.name;
    itemSel.appendChild(opt);
  }
  panel.querySelector('#debug-item-give')!.addEventListener('click', () => {
    const id = itemSel.value;
    const qty = Number((panel.querySelector('#debug-item-qty') as HTMLInputElement).value);
    debugGiveItem(id, qty);
  });
}

/** Debug: position readout in the panel (called from syncHud). */
function debugRefreshPos(): void {
  if (!debugPanelEl) return;
  const el = debugPanelEl.querySelector('#debug-pos');
  if (!el) return;
  const hh = String(Math.floor(state.gameMinutes / 60) % 24).padStart(2, '0');
  const mm = String(Math.floor(state.gameMinutes % 60)).padStart(2, '0');
  el.textContent = `${ZONES[SLUG_TO_ZONE[state.zoneSlug] ?? 'hoang_cau'].name} · (${Math.round(player.x)}, ${Math.round(player.z)}) · Ngày ${state.day} ${hh}:${mm} · Time ${debugFreezeTime ? '🧊 ĐÓNG BĂNG' : '▶️ chạy'} · ${fxMgr.raining ? '🌧️ Mưa' : '☀️ Nắng'} · God ${debugGod ? 'BẬT' : 'TẮT'} · Freeze ${debugFreezeZombies ? 'BẬT' : 'TẮT'}`;
}

// --- Autotest trong game (?debug=1&autotest=<tên|all>) ---------------------
// Mỗi test chạy trên save mới (startNewCharacterRun) để không nhiễm nhau;
// test nào cũng dọn state sau khi chạy (closeAllModals, xuống xe, god
// bật lại). Kết quả vào div #autotest-result (LỚN, đọc được trên 1 màn
// hình) + console.log; chạy xong dừng ở màn hình kết quả.
// Harness gọi ĐÚNG các hàm thật của game (cho đồ, bật radio, mở modal,
// nhảy ngày, đặt zombie, bấm E) — không click DOM giả, trừ những chỗ
// game vốn dùng DOM (nút "Lấy tất cả", nút "Chế tạo").

const autotestSleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
async function autotestFrames(n: number): Promise<void> {
  for (let i = 0; i < n; i++) await new Promise<void>((r) => requestAnimationFrame(() => r()));
}

function autotestResultEl(): HTMLDivElement {
  let el = document.getElementById('autotest-result') as HTMLDivElement | null;
  if (!el) {
    el = document.createElement('div');
    el.id = 'autotest-result';
    el.style.cssText = 'position:fixed;left:12px;top:12px;z-index:99999;max-width:680px;max-height:88vh;overflow:auto;background:rgba(8,12,18,.95);color:#e8f0f8;border:2px solid #3a7bd5;border-radius:10px;padding:14px 16px;font:15px/1.7 system-ui,sans-serif;white-space:pre-wrap;';
    document.body.appendChild(el);
  }
  return el;
}

function autotestLog(name: string, ok: boolean, detail = ''): void {
  const line = formatAutotestLine(name, ok, detail);
  console.log(line);
  autotestResultEl().textContent += `${line}\n`;
}

function autotestLastToast(): string {
  return toastWrap.lastElementChild?.textContent ?? '';
}

function autotestPrompt(): string {
  return promptEl.style.display === 'none' ? '' : (promptEl.textContent ?? '');
}

type AutotestOutcome = { ok: boolean; detail: string };
const atOk = (detail = ''): AutotestOutcome => ({ ok: true, detail });
const atFail = (detail: string): AutotestOutcome => ({ ok: false, detail });

/** Mỗi test bắt đầu bằng save mới: nhân vật mới, ngày 1, god bật,
 *  zombie đóng băng (trừ test door tự tắt), đồng hồ chạy 1x. */
async function autotestFreshStart(): Promise<void> {
  selectedOcc = 'unemployed';
  selectedDiff = 'normal';
  selectedTraits.clear();
  debugGod = true;
  debugFreezeZombies = true;
  debugFreezeTime = false;
  debugClockSpeed = 1;
  await startNewCharacterRun();
  debugClearZombies();
  await autotestFrames(3);
}

/** Dọn sau mỗi test: đóng modal, xuống xe, god + đóng băng zombie bật lại. */
function autotestCleanup(): void {
  closeAllModals();
  if (drivingVehicle) toggleVehicle();
  keys.clear();
  sneaking = false;
  debugGod = true;
  debugFreezeZombies = true;
  debugFreezeTime = false;
  debugClockSpeed = 1;
  debugClearZombies();
}

async function autotestTeleport(slug: string, x: number, z: number, label: string): Promise<void> {
  await debugTeleport(slug, x, z, label);
  await autotestFrames(3);
}

/** Chế đồ bằng đúng nút "Chế tạo" trong modal [C]. */
async function autotestCraft(id: string): Promise<boolean> {
  toggleModal(modalCraft, renderCraftModal);
  await autotestFrames(2);
  const btn = document.querySelector(`button[data-craft="${id}"]`) as HTMLButtonElement | null;
  if (!btn || btn.textContent !== 'Chế tạo') { closeAllModals(); return false; }
  btn.click();
  await autotestFrames(2);
  closeAllModals();
  return true;
}

/** Đưa người chơi lên điểm hái lượm gần (x, z) — thử các điểm quanh đó. */
async function autotestGoForageGround(x: number, z: number): Promise<boolean> {
  if (!currentMap) return false;
  for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [-6, 0], [0, 6], [0, -6], [10, 0], [-10, 0], [0, 10], [0, -10]] as const) {
    const spot = debugFindWalkable(currentMap, x + dx, z + dz);
    if (!spot) continue;
    player.x = spot.x; player.z = spot.z;
    playerGroup.position.set(player.x, 0, player.z);
    if (isOnForageGround(player.x, player.z)) return true;
  }
  return false;
}

const AUTOTEST_FORAGE_ITEMS = ['berries', 'mushroom', 'mushroom_toxic', 'herbs', 'lemongrass', 'branch', 'stone', 'worm'] as const;
function autotestForageItemCount(): number {
  return AUTOTEST_FORAGE_ITEMS.reduce((n, id) => n + countItem(id), 0);
}

/** Đứng cạnh 1 tủ trong nhà đang ở (ưu tiên tủ lạnh — refill luôn có
 *  đồ ăn/nước), trả về thông tin để mở lại đúng tủ đó sau khi nhảy ngày. */
async function autotestGoContainer(): Promise<{ bIdx: number; fIdx: number; label: string; lootKind: string } | null> {
  const act = interiorMgr.getActive();
  if (!act || !currentMap) return null;
  const furns = act.interior.furniture
    .map((f, fIdx) => ({ f, fIdx }))
    .filter(({ f }) => f.container);
  furns.sort((a, b) => (a.f.kind === 'fridge' ? 0 : 1) - (b.f.kind === 'fridge' ? 0 : 1));
  for (const { f, fIdx } of furns) {
    for (const [dx, dz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [2, 0], [-2, 0], [0, 2], [0, -2]] as const) {
      const spot = debugFindWalkable(currentMap, f.x + dx, f.y + dz);
      if (!spot) continue;
      // loop11-lootdupe: chỉ nhận điểm đứng NẰM TRONG polygon nhà —
      // điểm ngoài tường (vẫn < 2.8m tới tủ) thì người chơi thật không
      // bao giờ đứng được (ra khỏi nhà là interior tắt), và save/load
      // ở điểm đó cũng không kích hoạt lại interior được.
      if (interiorMgr.findContainingBuilding(currentMap, spot.x, spot.z, nearbyBuildingIds(spot.x, spot.z, 2)) !== act.bIdx) continue;
      player.x = spot.x; player.z = spot.z;
      playerGroup.position.set(player.x, 0, player.z);
      const near = findNearestIndoorContainer();
      if (near && near.bIdx === act.bIdx && near.fIdx === fIdx) return near;
    }
  }
  return null;
}

/** loop9-trader-fix BƯỚC 1 — instrumentation (CHỈ test, không sửa
 *  logic game): chuỗi chẩn đoán trạng thái thương nhân tại thời điểm
 *  fail, để probe live `autotest=trader` đọc được số liệu thật thay
 *  vì đoán mò. Ghi vào detail của autotestLog qua atFail (hiện trong
 *  #autotest-result trên live + console). */
function traderDiagString(where: string): string {
  try {
    const spot = TRADER_SPOTS[trader.spotIdx];
    return `${where} | spotIdx=${trader.spotIdx} trader.day=${trader.day} zone=${state.zoneSlug} spotZone=${spot ? spot.zoneSlug : '?'} anchor=${traderAnchor ? `(${traderAnchor.x.toFixed(1)},${traderAnchor.z.toFixed(1)})` : 'null'} key=${traderVisualKey || '(trống)'} currentMap=${currentMap ? 'có' : 'null'} phase=${gamePhase} trader=${trader ? 'có' : 'null'}`;
  } catch (e) {
    return `${where} | diag-lỗi: ${e instanceof Error ? e.message : String(e)}`;
  }
}

/** Đưa người chơi tới cạnh thương nhân hôm nay (đổi quận nếu cần). */
async function autotestGoTrader(): Promise<boolean> {
  trader = ensureTraderForDay(trader, state.day);
  await autotestFrames(2);
  const spot = TRADER_SPOTS[trader.spotIdx];
  if (spot.zoneSlug !== state.zoneSlug) {
    await debugTeleportSpawn(spot.zoneSlug, spot.zoneSlug);
    await autotestFrames(3);
  }
  trader = ensureTraderForDay(trader, state.day);
  // loop8-autotestfix: refresh anchor ngay sau khi đổi ngày — debugSetDay
  // chỉ đổi state.day, không chạy loadZone/tick giờ nên refreshTraderVisual
  // (chỉ chạy ở 2 chỗ đó) không được gọi; khi điểm mới cùng quận với quận
  // hiện tại thì không teleport → traderAnchor kẹt ở điểm/ngày cũ (null
  // nếu điểm cũ ở quận khác) và test fail oan. Trong chơi thật ngày đổi
  // qua tick giờ tự nhiên nên refresh vẫn chạy — đây là lỗi test, không
  // phải bug game (cả 4 anchor đã verify có thật trong public/maps/*.json).
  refreshTraderVisual();
  await autotestFrames(2);
  if (!traderAnchor) return false;
  await autotestTeleport(state.zoneSlug, traderAnchor.x + 1.5, traderAnchor.z, 'thương nhân');
  await autotestFrames(2);
  return !!traderAnchor;
}

// --- Các test ---------------------------------------------------------------

async function autotestRadio(): Promise<AutotestOutcome> {
  addItem('radio', 1);
  addItem('battery', 2);
  // Bật bằng đúng hàm nút Bật trong túi (useInventoryItem('radio')).
  useInventoryItem('radio');
  if (!radio.listening) return atFail('bật radio bằng useInventoryItem nhưng radio.listening vẫn false');
  const logBefore = radio.log.length;
  // Tua đồng hồ tới mốc phát sóng KẾ TIẾP bằng đúng nhịp tự nhiên.
  advanceClockNatural(minutesToNextBroadcastSlot(state.gameMinutes));
  await autotestFrames(3);
  if (radio.log.length <= logBefore) return atFail(`tua tới mốc phát sóng nhưng log không thêm tin (trước ${logBefore}, sau ${radio.log.length})`);
  useInventoryItem('radio');
  return atOk(`đang nghe, log ${logBefore} → ${radio.log.length} tin sau khi qua mốc phát sóng`);
}

async function autotestEPriority(): Promise<AutotestOutcome> {
  // Tìm xe gần nhất KHÔNG cần kích điện (xe cần chìa thì E chỉ kích điện).
  let v = vehicleMgr.vehicles
    .filter((vv) => !needsHotwire(vv))
    .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];
  if (!v) {
    await autotestTeleport('hoang-cau', 16, -23, 'Đặng Tiến Đông');
    v = vehicleMgr.vehicles.filter((vv) => !needsHotwire(vv))[0];
  }
  if (!v) return atFail('không tìm được xe nào (không cần chìa) trong quận để test');
  // Đặt lửa trại ĐÃ TẮT (fuel 0) cách xe 6m — đủ xa để prompt xe không
  // lấn lửa khi đứng sát lửa (tầm prompt xe 4,2m), đủ gần để so sánh.
  let fire: Campfire3D | null = null;
  for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6], [6, 6], [-6, -6]] as const) {
    fire = placeCampfire(v.x + dx, v.z + dz, 0);
    if (fire) break;
  }
  if (!fire) return atFail('không đặt được lửa trại đã tắt cạnh xe');
  await autotestFrames(2);
  // (a) Đứng sát xe hơn lửa → prompt + E phải là xe.
  player.x = v.x + 1.5; player.z = v.z;
  playerGroup.position.set(player.x, 0, player.z);
  await autotestFrames(3);
  const p1 = autotestPrompt();
  if (!/Sửa xe|Mở cốp|Mở giỏ/.test(p1)) return atFail(`đứng sát xe mà prompt là "${p1}" (mong đợi Sửa xe/Mở cốp)`);
  tryInteractE();
  await autotestFrames(2);
  if (modalVehicle.style.display !== 'flex') return atFail(`đứng sát xe, bấm E mà menu xe không mở (toast: "${autotestLastToast()}")`);
  closeAllModals();
  // (b) Đứng sát lửa tắt hơn xe → prompt + E phải là lửa tắt.
  player.x = fire.x + 1; player.z = fire.z;
  playerGroup.position.set(player.x, 0, player.z);
  await autotestFrames(3);
  const p2 = autotestPrompt();
  if (!/Lửa trại đã tắt/.test(p2)) return atFail(`đứng sát lửa tắt mà prompt là "${p2}" (mong đợi Lửa trại đã tắt)`);
  tryInteractE();
  // Đọc toast NGAY sau khi bấm E: toast chỉ sống 2,45 giây mà 1
  // frame headless mất ~1,6 giây nên chờ frame xong mới đọc thì
  // toast đã hết hạn (flake đã gặp dưới load cao).
  const fireToast = autotestLastToast();
  await autotestFrames(2);
  if (modalVehicle.style.display === 'flex') { closeAllModals(); return atFail('đứng sát lửa tắt mà E lại mở menu xe'); }
  if (!/Lửa đã tắt/.test(fireToast)) return atFail(`đứng sát lửa tắt, bấm E mà không ra toast lửa tắt (toast: "${fireToast}")`);
  // (c) Có xăng thì E nhóm lại được.
  addItem('fuel', 1);
  tryInteractE();
  await autotestFrames(2);
  if (fire.fuel <= 0) return atFail('có xăng, bấm E mà lửa không cháy lại');
  campfires.splice(campfires.indexOf(fire), 1);
  refreshCampfireVisuals();
  return atOk('prompt/handler khớp cả 2 phía; có xăng nhóm lại được');
}

async function autotestForage(): Promise<AutotestOutcome> {
  // Ban ngày, trên bãi cỏ hoang Phố Cổ (điểm đã kiểm mắt: (-18,-22)).
  debugSetTime(10);
  await autotestTeleport('pho-co', -18, -22, 'bãi cỏ Phố Cổ');
  if (!await autotestGoForageGround(player.x, player.z)) return atFail('không tìm được điểm hái lượm gần bãi cỏ Phố Cổ');
  const before = autotestForageItemCount();
  let found = false;
  for (let i = 0; i < 6; i++) {
    tryForageInteract();
    await autotestFrames(2);
    if (autotestForageItemCount() > before) { found = true; break; }
  }
  if (!found) return atFail('hái 6 lần ban ngày trên cỏ hoang mà không được món nào (tỉ lệ ~54%/lần)');
  // Chế bẫy thỏ bằng đúng nút Chế tạo, đặt bẫy, cho mồi giun.
  addItem('branch', 2); addItem('rope', 1); addItem('worm', 1);
  if (!await autotestCraft('trap_snare')) return atFail('không chế được Bẫy thỏ (đủ 2 cành + 1 dây)');
  if (countItem('trap_snare') < 1) return atFail('chế xong mà túi không có Bẫy thỏ');
  const trapsBefore = forageTraps.length;
  tryTrapInteract();
  await autotestFrames(2);
  if (forageTraps.length !== trapsBefore + 1) return atFail('bấm E mà bẫy không đặt xuống cỏ (có thể ô đất không phải cỏ hoang)');
  tryTrapInteract();
  await autotestFrames(2);
  const t = forageTraps[forageTraps.length - 1];
  if (t.bait !== 'worm') return atFail(`bẫy đã đặt nhưng không có mồi giun (bait=${t.bait ?? 'không'})`);
  toggleModal(modalCraft, renderCraftModal);
  await autotestFrames(2);
  const txt = document.getElementById('craft-list')?.textContent ?? '';
  closeAllModals();
  if (!/Bẫy đã đặt/.test(txt)) return atFail('danh sách bẫy trong [C] không hiện bẫy vừa đặt');
  return atOk('hái được đồ ban ngày; bẫy thỏ đặt + mồi giun + hiện trong [C]');
}

async function autotestBicycle(): Promise<AutotestOutcome> {
  const bikes = vehicleMgr.vehicles.filter((v) => v.kind === 'bicycle');
  if (bikes.length === 0) return atFail('không có xe đạp nào trong quận để test');
  let lastSpeed = 0;
  for (const bike of bikes.slice(0, 3)) {
    await autotestTeleport(state.zoneSlug, bike.x, bike.z, 'xe đạp');
    player.x = bike.x + 1.5; player.z = bike.z;
    playerGroup.position.set(player.x, 0, player.z);
    await autotestFrames(2);
    toggleVehicle();
    await autotestFrames(2);
    if (!drivingVehicle || drivingVehicle.kind !== 'bicycle') continue;
    keys.add('KeyW');
    await autotestSleep(1200);
    keys.delete('KeyW');
    await autotestFrames(2);
    lastSpeed = Math.abs(drivingVehicle.speed);
    const badge = moodlesEl.textContent ?? '';
    if (lastSpeed > 0.5 && /km\/h/.test(badge)) {
      // Bug đã biết (đợt 6): đồng hồ đọc tốc độ tức thời nên về 0 ngay
      // khi nhả W dù xe vẫn lăn (input tap của browser luôn đọc 0).
      // Fix đo quãng đường/thời gian thực: lăn 1 m/s trong 1s phải đo
      // được 1 km/h (1 × 1,2 = 1,2 → làm tròn 1), không phải 0.
      // LƯU Ý làm tròn (loop8-autotestfix): đồng hồ hiển thị số nguyên
      // km/h theo thiết kế, nên lăn chậm 0,3 m/s (= 0,36 km/h) làm tròn
      // về 0 là ĐÚNG — test cũ assert bicycleMeasuredKmh(0.3, 1) > 0
      // nên fail oan, không phải bug game.
      const slowKmh = bicycleMeasuredKmh(1, 1);
      toggleVehicle();
      if (!(slowKmh > 0)) return atFail('lăn 1 m/s trong 1s mà đồng hồ đo được 0 km/h (đọc tốc độ tức thời)');
      if (bicycleMeasuredKmh(0.3, 1) !== 0) return atFail('lăn 0,3 m/s (= 0,36 km/h) mà đồng hồ không làm tròn về 0 như thiết kế');
      return atOk(`đạp 1,2s tốc ${lastSpeed.toFixed(1)} m/s; lăn 1 m/s đo được ${slowKmh.toFixed(1)} km/h (0,3 m/s làm tròn 0 đúng thiết kế)`);
    }
    toggleVehicle();
  }
  return atFail(`đạp 3 xe đạp mà tốc độ cao nhất chỉ ${lastSpeed.toFixed(2)} m/s (xe không chạy hoặc đâm tường ngay)`);
}

async function autotestBarter(): Promise<AutotestOutcome> {
  let ni = -1, best = Infinity;
  worldMgr.npcs.forEach((n, i) => {
    const d = Math.hypot(n.x - player.x, n.z - player.z);
    if (d < best) { best = d; ni = i; }
  });
  if (ni < 0) return atFail('không có NPC nào trong quận để test');
  const npc = worldMgr.npcs[ni];
  await autotestTeleport(state.zoneSlug, npc.x + 1.5, npc.z, 'NPC');
  await autotestFrames(2);
  // Chiêu mộ bằng đúng phím E.
  tryInteractE();
  await autotestFrames(2);
  if (!npc.recruited) return atFail('bấm E cạnh NPC mà không chiêu mộ được');
  // Mở modal trao đổi bằng đúng phím E.
  tryInteractE();
  await autotestFrames(2);
  if (modalBarter.style.display !== 'flex') return atFail('bấm E cạnh NPC đã chiêu mộ mà modal trao đổi không mở');
  if (!/Tin cậy/.test(modalBarter.textContent ?? '')) { closeAllModals(); return atFail('modal trao đổi mở nhưng không hiện mức Tin cậy'); }
  const bs = npcBarter[ni];
  if (!bs || bs.stock.length === 0) { closeAllModals(); return atFail('NPC không có đồ để đổi'); }
  // Đổi ngang giá: tìm món NPC + số lượng đồ mình sao cho verdict ok.
  let fair: { npcId: string; myId: string; myQty: number } | null = null;
  outer: for (const s of bs.stock) {
    for (const myId of ['canned_food', 'scrap', 'cloth', 'plank', 'fuel', 'water_bottle']) {
      for (let myQty = 1; myQty <= 10; myQty++) {
        const v = barterVerdict([{ id: myId, qty: myQty }], [{ id: s.id, qty: 1 }], barterValueOf);
        if (v.ok) { fair = { npcId: s.id, myId, myQty }; break outer; }
      }
    }
  }
  if (!fair) { closeAllModals(); return atFail('không tìm được combo đổi ngang giá nào với kho NPC hôm nay'); }
  const trustBefore = bs.trust;
  const npcQtyBefore = countItem(fair.npcId);
  addItem(fair.myId, fair.myQty);
  barterSelPlayer = new Map([[fair.myId, fair.myQty]]);
  barterSelNpc = new Map([[fair.npcId, 1]]);
  doBarterTrade();
  await autotestFrames(2);
  if (countItem(fair.npcId) !== npcQtyBefore + 1) { closeAllModals(); return atFail(`đổi ngang giá mà không nhận được ${fair.npcId}`); }
  if (bs.trust < trustBefore + 5) { closeAllModals(); return atFail(`đổi ngang giá mà trust không tăng (trước ${trustBefore}, sau ${bs.trust})`); }
  // Đổi lệch >20%: trả rẻ, assert bị chặn (đồ không đổi chủ, số lần ép giá tăng).
  const unfairAttemptsBefore = bs.unfairAttempts;
  const cheap = bs.stock.find((s) => s.id !== fair!.npcId) ?? bs.stock[0];
  let unfairQty = 0;
  for (let q = 1; q <= 5; q++) {
    if (!barterVerdict([{ id: 'scrap', qty: 1 }], [{ id: cheap.id, qty: q }], barterValueOf).ok) { unfairQty = q; break; }
  }
  if (unfairQty === 0) { closeAllModals(); return atFail('không tìm được combo lệch giá để test chặn'); }
  addItem('scrap', 1);
  const scrapBefore = countItem('scrap');
  const npcItemBefore = countItem(cheap.id);
  barterSelPlayer = new Map([['scrap', 1]]);
  barterSelNpc = new Map([[cheap.id, unfairQty]]);
  doBarterTrade();
  await autotestFrames(2);
  closeAllModals();
  if (countItem(cheap.id) !== npcItemBefore) return atFail('đổi lệch giá mà vẫn nhận được đồ NPC');
  if (countItem('scrap') !== scrapBefore) return atFail('đổi lệch giá mà đồ của mình vẫn bị trừ');
  if (bs.unfairAttempts !== unfairAttemptsBefore + 1) return atFail(`đổi lệch giá mà số lần ép giá không tăng (${unfairAttemptsBefore} → ${bs.unfairAttempts})`);
  return atOk(`modal hiện + trust ${trustBefore}; đổi ngang giá pass (trust +5), đổi lệch bị chặn (ép giá ${unfairAttemptsBefore} → ${bs.unfairAttempts})`);
}

async function autotestLootRespawn(): Promise<AutotestOutcome> {
  debugEnterNearestHouse();
  await autotestFrames(3);
  // Túi khởi đầu 3D nặng 5,0 kg (katana + súng + đạn) nên roll tủ
  // nặng có thể vượt trần 12 kg và "Lấy tất cả" chừa lại đồ — test
  // hồi loot cần lấy hết thật nên dọn túi trước (chỉ setup test,
  // không đổi luật nặng túi của game).
  inventory = [];
  const c = await autotestGoContainer();
  if (!c) return atFail('vào nhà rồi mà không đứng cạnh được tủ nào');
  const key = `${state.zoneSlug}:${c.bIdx}:${c.fIdx}`;
  // Mở tủ bằng đúng phím E, lấy hết đồ bằng nút "Lấy tất cả" thật.
  tryInteractE();
  await autotestFrames(2);
  if (modalLoot.style.display !== 'flex') return atFail('bấm E cạnh tủ mà modal loot không mở');
  const items0 = containerLootCache.get(key);
  if (!items0 || items0.length === 0) { closeAllModals(); return atFail('tủ mở ra đã trống ngay từ đầu (không có đồ để test hồi loot)'); }
  const n0 = items0.length;
  document.getElementById('btn-loot-all')!.click();
  await autotestFrames(2);
  const day0 = state.day;
  if (lootedContainers.get(key) !== day0) { closeAllModals(); return atFail('lấy hết đồ mà tủ không được đánh dấu đã lục'); }
  // loop11-lootdupe: save → load lại (đúng đường Tiếp tục từ save).
  // Ghi save rồi loadZone lại từ save đã parse — tủ đã lục phải vẫn
  // trống, KHÔNG roll mới (dupe backlog: load lại roll mới). Mô phỏng
  // cả bước boot sau F5 (loadZone null) rồi mới Continue loadZone(sv).
  saveGame(true);
  await autotestFrames(2);
  const sv = readSave();
  if (!sv) { closeAllModals(); return atFail('lưu xong mà readSave() không đọc được save'); }
  const svLooted = sv.lootedContainers as [string, number][] | undefined;
  if (!svLooted || !svLooted.some(([k, d]) => k === key && d === day0)) { closeAllModals(); return atFail('save không ghi ngày đã lục của tủ (lootedContainers thiếu key)'); }
  const svLoot = sv.containerLoot as [string, unknown[]][] | undefined;
  if (svLoot && svLoot.some(([k]) => k === key)) { closeAllModals(); return atFail('save còn giữ roll của tủ đã lục hết (containerLoot phải trống với tủ này)'); }
  await loadZone('hoang-cau', null, false);
  await autotestFrames(2);
  await loadZone((sv.state as { zoneSlug: string }).zoneSlug, sv, false);
  await autotestFrames(2);
  if (lootedContainers.get(key) !== day0) { closeAllModals(); return atFail('load lại từ save mà tủ mất dấu đã lục (lootedContainers không còn key)'); }
  // Mở lại bằng đúng phím E (đường thật, không gọi openLootModal trực
  // tiếp): trên code cũ interior không kích hoạt lại sau loadZone nên
  // findNearestIndoorContainer trả null và [E] không mở được modal
  // loot (fail) — tủ trông như reset sau khi load lại.
  tryInteractE();
  await autotestFrames(2);
  if (modalLoot.style.display !== 'flex') {
    const act = interiorMgr.getActive();
    const nearF = findNearestIndoorContainer();
    closeAllModals();
    return atFail(`load lại từ save mà bấm E cạnh tủ không mở được modal loot (interior chưa kích hoạt lại sau load) [active=${act ? act.bIdx : 'null'} curB=${state.currentBuilding} wantB=${c.bIdx} nearF=${nearF ? `${nearF.bIdx}:${nearF.fIdx}` : 'null'} prompt=${autotestPrompt()}]`);
  }
  const itemsAfterLoad = containerLootCache.get(key);
  closeAllModals();
  if (itemsAfterLoad && itemsAfterLoad.length > 0) return atFail(`load lại từ save mà tủ có ${itemsAfterLoad.length} món mới (dupe: roll lại sau khi đã lục)`);
  // +6 ngày: vẫn trống (chưa tới 7 ngày).
  debugSetDay(day0 + 6);
  openLootModal(key, c.label, c.lootKind, c.bIdx, c.fIdx);
  await autotestFrames(2);
  const items6 = containerLootCache.get(key);
  closeAllModals();
  if (items6 && items6.length > 0) return atFail('+6 ngày mà tủ đã có loot mới (chưa tới 7 ngày, lẽ ra vẫn trống)');
  // +7 ngày: có loot mới; tủ lạnh luôn có đồ ăn/nước.
  debugSetDay(day0 + 7);
  openLootModal(key, c.label, c.lootKind, c.bIdx, c.fIdx);
  await autotestFrames(2);
  const items7 = containerLootCache.get(key) ?? [];
  closeAllModals();
  if (items7.length === 0) return atFail('+7 ngày mà tủ vẫn trống (lẽ ra đã hồi loot)');
  if (c.lootKind === 'fridge') {
    const hasFood = items7.some((s) => { const it = ITEMS[s.id]; return it && (it.kind === 'food' || it.kind === 'water'); });
    if (!hasFood) return atFail('tủ lạnh hồi loot mà không có đồ ăn/nước nào');
  }
  return atOk(`lục tủ lấy ${n0} món, save/load lại vẫn trống (không dupe), +6 ngày vẫn trống, +7 ngày hồi ${items7.length} món${c.lootKind === 'fridge' ? ' (tủ lạnh có đồ ăn/nước)' : ''}`);
}

async function autotestTrader(): Promise<AutotestOutcome> {
  if (state.day !== 1) return atFail(`test trader cần ngày 1, đang ngày ${state.day}`);
  trader = ensureTraderForDay(trader, 1);
  const spot1 = TRADER_SPOTS[trader.spotIdx];
  if (spot1.zoneSlug !== 'ga-hanoi') return atFail(`ngày 1 thương nhân ở ${spot1.zoneSlug}, mong đợi ga-hanoi — ${traderDiagString('fail-spot1')}`);
  // Tìm ngày có huyết thanh (tối đa 6 ngày — ~2/3 ngày có hàng).
  let serumDay = -1;
  for (let d = 0; d < 6; d++) {
    trader = ensureTraderForDay(trader, state.day);
    if (trader.stock.some((s) => s.id === 'knox_serum' && s.qty > 0)) { serumDay = state.day; break; }
    debugSetDay(state.day + 1);
    await autotestGoTrader();
  }
  if (serumDay < 0) return atFail('6 ngày liên tiếp thương nhân đều không có huyết thanh');
  // Đứng cạnh thương nhân, mở modal bằng đúng phím E.
  if (!await autotestGoTrader()) return atFail(`không tới được chỗ thương nhân — ${traderDiagString('fail-goTrader')}`);
  tryInteractE();
  await autotestFrames(2);
  if (modalTrader.style.display !== 'flex') return atFail('bấm E cạnh thương nhân mà modal không mở');
  // Đổi 10 đồ hộp lấy 1 serum (đúng giá 150 điểm).
  // loop11-starter: túi khởi đầu giờ nặng 6,25 kg nên 10 đồ hộp
  // (+6,0 kg = 12,25 kg) vượt trần 12 kg — addItem chặn mất đồ
  // hộp rồi trade thiếu đồ mà fail. Uống bớt 1 nước trước (người
  // chơi thật cũng phải ăn/uống/bỏ đồ để lấy chỗ).
  removeItem('water_bottle', 1);
  addItem('canned_food', 10);
  const serumBefore = deep.serum;
  const cansBefore = countItem('canned_food');
  for (const k of Object.keys(tradeBuy)) delete tradeBuy[k];
  for (const k of Object.keys(tradePay)) delete tradePay[k];
  tradeBuy['knox_serum'] = 1;
  tradePay['canned_food'] = 10;
  executeTraderTrade();
  await autotestFrames(2);
  if (deep.serum !== serumBefore + 1) { closeAllModals(); return atFail(`đổi 10 đồ hộp mà không nhận được serum (serum ${serumBefore} → ${deep.serum})`); }
  if (countItem('canned_food') !== cansBefore - 10) { closeAllModals(); return atFail('đổi serum mà số đồ hộp không trừ đúng 10'); }
  // Trả thiếu: assert bị từ chối (đồ không đổi chủ).
  const stockNow = trader.stock.find((s) => s.qty > 0 && s.id !== 'knox_serum') ?? trader.stock.find((s) => s.qty > 0);
  if (!stockNow) { closeAllModals(); return atOk(`ngày ${serumDay} đổi 10 đồ hộp lấy 1 serum pass; kho hết đồ nên không test được trả thiếu`); }
  let unfairQty = 0;
  for (let q = 1; q <= 5; q++) {
    if (!checkTrade([{ id: stockNow.id, qty: q }], [{ id: 'canned_food', qty: 1 }], trader.stock, countItem).ok) { unfairQty = q; break; }
  }
  if (unfairQty === 0) { closeAllModals(); return atOk(`ngày ${serumDay} đổi serum pass; không tìm được combo trả thiếu để test`); }
  addItem('canned_food', 1);
  const cansBefore2 = countItem('canned_food');
  const itemBefore = countItem(stockNow.id);
  for (const k of Object.keys(tradeBuy)) delete tradeBuy[k];
  for (const k of Object.keys(tradePay)) delete tradePay[k];
  tradeBuy[stockNow.id] = unfairQty;
  tradePay['canned_food'] = 1;
  executeTraderTrade();
  await autotestFrames(2);
  closeAllModals();
  if (countItem(stockNow.id) !== itemBefore) return atFail('trả thiếu mà vẫn nhận được đồ thương nhân');
  if (countItem('canned_food') !== cansBefore2) return atFail('trả thiếu mà đồ hộp vẫn bị trừ');
  return atOk(`ngày 1 ở Ga Hà Nội; ngày ${serumDay} đổi 10 đồ hộp lấy 1 serum pass; trả thiếu bị từ chối`);
}

async function autotestSupplyDrop(): Promise<AutotestOutcome> {
  let crate = dropSupplyCrate();
  for (let i = 0; i < 3 && !crate; i++) crate = dropSupplyCrate();
  if (!crate) return atFail('gọi dropSupplyCrate 3 lần mà không thả được thùng nào');
  await autotestFrames(2);
  if (!supplyDrops.some((c) => c.id === crate!.id)) return atFail('thùng thả ra không nằm trong supplyDrops');
  // Dấu vàng trên map M: mở map rồi lia camera tới thùng (map mặc
  // định lấy tâm là hồ của quận, thùng rơi cách người chơi tới
  // 250m nên có thể ngoài khung — người chơi thật cũng lia map để
  // tìm dấu). Chỉ lia trong test, không đổi tâm mặc định của map.
  toggleMapOverview();
  cam.targetX = crate.x;
  cam.targetZ = crate.z;
  await autotestFrames(3);
  const dots = [...document.querySelectorAll('#crate-dots .crate-dot')].filter((el) => (el as HTMLElement).style.display !== 'none');
  toggleMapOverview();
  if (dots.length === 0) return atFail('thùng đã thả nhưng map M không hiện dấu vàng nào');
  // Tới thùng, mở bằng đúng phím E.
  await autotestTeleport(state.zoneSlug, crate.x + 1.5, crate.z, 'thùng tiếp tế');
  await autotestFrames(2);
  tryInteractE();
  await autotestFrames(2);
  if (modalLoot.style.display !== 'flex') return atFail('bấm E cạnh thùng mà modal loot không mở');
  document.getElementById('btn-loot-all')!.click();
  await autotestFrames(2);
  if (!crate.opened) return atFail('lấy hết đồ mà thùng chưa đánh dấu đã mở');
  // Mở lại lần 2 phải không được.
  tryInteractE();
  await autotestFrames(2);
  if (modalLoot.style.display === 'flex') { closeAllModals(); return atFail('thùng đã mở mà E vẫn mở lại được'); }
  return atOk('thùng có dấu vàng trên map, lấy được loot, không mở lại được lần 2');
}

async function autotestNewGame(): Promise<AutotestOutcome> {
  // Làm bẩn state bằng đúng các đường chơi thật.
  addItem('scrap', 3); addItem('fuel', 1);
  if (!await autotestCraft('generator')) return atFail('không chế được máy phát để làm bẩn state');
  if (fxMgr.generators.length === 0) return atFail('chế máy phát xong mà không thấy máy nào được đặt');
  // Bẫy + lửa trại trên cỏ hoang Phố Cổ.
  await autotestTeleport('pho-co', -18, -22, 'bãi cỏ Phố Cổ');
  if (!await autotestGoForageGround(player.x, player.z)) return atFail('không tìm được cỏ hoang để đặt bẫy/lửa');
  addItem('branch', 2); addItem('rope', 1);
  if (!await autotestCraft('trap_snare')) return atFail('không chế được bẫy thỏ');
  tryTrapInteract();
  await autotestFrames(2);
  if (forageTraps.length === 0) return atFail('không đặt được bẫy trên cỏ hoang');
  // loop11-starter: túi khởi đầu giờ nặng 6,25 kg (bộ chung 5,0 +
  // kit unemployed 1,25) nên ván ×4 + xăng ×1 = 5,8 kg sẽ vượt
  // trần 12 kg (6,25 + 5,8 = 12,05) — addItem chặn mất xăng rồi
  // chế lửa trại thiếu xăng. Ăn/uống bớt 1 đồ hộp + 1 nước trước
  // (người chơi thật cũng phải ăn/uống/bỏ đồ để lấy chỗ) rồi mới
  // lấy vật liệu — startNewCharacterRun reset lại hết nên bước
  // này không ảnh hưởng assert túi khởi đầu ở dưới.
  removeItem('canned_food', 1); removeItem('water_bottle', 1);
  addItem('plank', 4); addItem('fuel', 1);
  if (!await autotestCraft('campfire')) return atFail('không chế được lửa trại');
  if (campfires.length === 0) return atFail('chế lửa trại xong mà không thấy lửa nào');
  // Vết thương + nhiễm Knox (cắn thật, 100% nhiễm).
  const hit = addWound3d(med3d, 'bite', 'torso', nowAbsMin(), () => 0);
  if (!hit.knoxInfected) return atFail('không nhiễm được Knox để test reset');
  // Radio log: bật radio rồi tua tới mốc phát sóng.
  addItem('radio', 1); addItem('battery', 2);
  useInventoryItem('radio');
  advanceClockNatural(minutesToNextBroadcastSlot(state.gameMinutes));
  const logBefore = radio.log.length;
  if (logBefore === 0) return atFail('không tạo được log radio để test reset');
  // Chơi mới bằng đúng đường reset (startNewCharacterRun).
  // loop6-newgame-reset: đặt thêm 1 máy phát NGAY TRONG QUẬN HIỆN
  // TẠI rồi chơi mới luôn (không teleport) — bug cũ là loadZone
  // snapshot rời-quận hồi sinh máy phát LIVE của quận đang đứng;
  // đặt máy ở quận khác rồi teleport đi thì snapshot không chạm
  // được máy đó nên test cũ không bắt được bug.
  addItem('scrap', 3); addItem('fuel', 1);
  if (!await autotestCraft('generator')) return atFail('không chế được máy phát thứ hai để test reset cùng quận');
  if (fxMgr.generators.length === 0) return atFail('chế máy phát thứ hai xong mà không thấy máy nào được đặt');
  await startNewCharacterRun();
  await autotestFrames(3);
  const problems: string[] = [];
  if (placedGenerators.length > 0 || fxMgr.generators.length > 0) problems.push('máy phát còn');
  if (forageTraps.length > 0) problems.push('bẫy còn');
  if (campfires.length > 0) problems.push('lửa trại còn');
  if (med3d.wounds.length > 0) problems.push('vết thương còn');
  if (med3d.knox) problems.push('Knox còn');
  if (radio.log.length > 0) problems.push(`radio log còn ${radio.log.length} tin`);
  if (radio.listening) problems.push('radio vẫn đang nghe');
  if (state.day !== 1) problems.push(`ngày ${state.day} thay vì 1`);
  // loop11-starter: túi khởi đầu 3D khớp 2D GĐ82 — bộ chung
  // UNIVERSAL_START (katana + súng lục + 30 đạn 9mm + đồ hộp +
  // nước + đèn pin) trên cùng kit nghề. Đồ hộp/nước dùng >= vì kit
  // nghề có thể cộng thêm (vd chef/unemployed); katana/súng/đèn
  // pin là đúng 1 (không nghề nào cấp trùng).
  if (countItem('katana') !== 1) problems.push(`katana ${countItem('katana')} thay vì 1`);
  if (countItem('pistol') !== 1) problems.push(`súng lục ${countItem('pistol')} thay vì 1`);
  if (countItem('ammo9') < 30) problems.push(`đạn 9mm ${countItem('ammo9')} thay vì ≥ 30 (15 nạp sẵn + 15 rời)`);
  if (countItem('canned_food') < 1) problems.push('thiếu đồ hộp khởi đầu');
  if (countItem('water_bottle') < 1) problems.push('thiếu nước khởi đầu');
  if (countItem('flashlight') !== 1) problems.push(`đèn pin ${countItem('flashlight')} thay vì 1`);
  if (state.equippedId !== 'katana') problems.push(`đang cầm ${state.equippedId ?? 'tay không'} thay vì katana`);
  if (totalWeight() > state.maxWeight + 0.01) problems.push(`túi khởi đầu quá nặng ${totalWeight().toFixed(1)}/${state.maxWeight.toFixed(1)} kg`);
  if (problems.length > 0) return atFail(`chơi mới mà state chưa sạch: ${problems.join(', ')}`);
  return atOk(`đã bẩn state (máy phát/bẫy/lửa/vết thương/Knox/log ${logBefore} tin) rồi chơi mới sạch hết, túi khởi đầu đủ katana + súng lục + 30 đạn 9mm (${totalWeight().toFixed(1)} kg)`);
}

async function autotestDoor(): Promise<AutotestOutcome> {
  debugEnterNearestHouse();
  await autotestFrames(3);
  const act = interiorMgr.getActive();
  if (!act || !currentMap) return atFail('không vào được nhà nào');
  const bIdx = act.bIdx;
  const door = interiorMgr.getDoor(currentMap, bIdx);
  // Đóng cửa, gỡ ván — chỉ còn cửa đóng chặn.
  interiorMgr.openDoors.delete(bIdx);
  interiorMgr.barricades.delete(bIdx);
  interiorMgr.brokenDoors.delete(bIdx);
  zombieAi.setDoorPlanks(bIdx, 0);
  // Người chơi sát cửa phía trong, zombie sát cửa phía ngoài
  // (pháp tuyến nx/ny của cửa hướng RA NGOÀI nhà).
  const b = currentMap.buildings[bIdx];
  let insideSpot: { x: number; z: number } | null = null;
  let outsideSpot: { x: number; z: number } | null = null;
  for (const depth of [0.6, 0.9, 1.3] as const) {
    const ix = door.mid.x - door.nx * depth, iz = door.mid.y - door.ny * depth;
    const ox = door.mid.x + door.nx * depth, oz = door.mid.y + door.ny * depth;
    if (!insideSpot && pointInPoly(ix, iz, b.poly) && !isPlayerBlocked(currentMap, ix, iz)) insideSpot = { x: ix, z: iz };
    if (!outsideSpot && !pointInPoly(ox, oz, b.poly) && !isPlayerBlocked(currentMap, ox, oz)) outsideSpot = { x: ox, z: oz };
  }
  if (!insideSpot || !outsideSpot) return atFail('không tìm được điểm trong/ngoài cửa để đặt người và zombie');
  player.x = insideSpot.x; player.z = insideSpot.z;
  playerGroup.position.set(player.x, 0, player.z);
  const zb: Zombie3D = { x: outsideSpot.x, z: outsideSpot.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
  zombies.push(zb);
  zombieIndex.insert(zombies.length - 1, zb.x, zb.z); // S3
  // Tắt god + bật AI zombie: zombie phải tự đi tới cửa và cắn (bị chặn).
  debugGod = false;
  debugFreezeZombies = false;
  const hpBefore = state.hp;
  const woundsBefore = med3d.wounds.length;
  let minDist = Infinity;
  const t0 = performance.now();
  while (performance.now() - t0 < 3500) {
    await autotestFrames(1);
    minDist = Math.min(minDist, Math.hypot(zb.x - player.x, zb.z - player.z));
    if (state.hp < hpBefore) break;
  }
  const hpAfter = state.hp;
  const doorStillClosed = !interiorMgr.openDoors.has(bIdx) && !interiorMgr.brokenDoors.has(bIdx);
  // Dọn: xóa zombie test, god + đóng băng zombie bật lại.
  const zi = zombies.indexOf(zb);
  if (zi >= 0) zombies.splice(zi, 1);
  debugGod = true;
  debugFreezeZombies = true;
  if (hpAfter < hpBefore) return atFail(`zombie cắn xuyên cửa đóng: máu ${hpBefore} → ${hpAfter} (cửa ${doorStillClosed ? 'vẫn đóng' : 'đã mở/vỡ'})`);
  if (med3d.wounds.length > woundsBefore) return atFail('zombie cắn xuyên cửa đóng: có vết thương mới');
  if (minDist >= 1.2) return atFail(`zombie không tới được tầm cắn (khoảng cách gần nhất ${minDist.toFixed(2)}m) — test chưa kiểm được wiring chặn cắn`);
  if (!doorStillClosed) return atFail('cửa đã mở/vỡ trong lúc test (zombie đập vỡ cửa trước khi cắn)');
  return atOk(`zombie tới sát cửa (${minDist.toFixed(2)}m) mà máu không giảm, cửa vẫn đóng`);
}

/** loop12-pillar2: xác zombie lục được [E] → modal → lấy hết thì dọn xác;
 *  leo cửa sổ kính vỡ (dọn mảnh kính Shift+[E] rồi leo an toàn);
 *  báo động nhà hú còi kéo zombie trong 60m, [E] tắt ở bảng điều khiển. */
async function autotestPillar2(): Promise<AutotestOutcome> {
  if (!currentMap) return atFail('không có map');
  // Dời NPC / thương nhân / quest / escape / xe ra xa để [E] không bị cướp.
  for (const n of worldMgr.npcs) { n.x += 500; n.z += 500; }
  if (traderAnchor) { traderAnchor.x += 500; traderAnchor.z += 500; }
  if (questAnchor) { questAnchor.x += 500; questAnchor.z += 500; }
  if (escapeAnchor) { escapeAnchor.x += 500; escapeAnchor.z += 500; }
  for (const v of vehicleMgr.vehicles) { v.x += 500; v.z += 500; }
  // --- 1) Xác: giết 1 zombie ở điểm đường trống (xa nhà để prompt
  // không bị cửa/tủ cướp), lục bằng đúng phím E, lấy hết thì dọn xác.
  let clear: { x: number; z: number } | null = null;
  for (const r of currentMap.roads) {
    for (let i = 0; i < r.pts.length; i += 2) {
      const [x, z] = r.pts[i];
      if (nearbyBuildingIds(x, z, 2).length === 0 && !insideAnyWater(currentMap, x, z)) { clear = { x, z }; break; }
    }
    if (clear) break;
  }
  if (!clear) return atFail('không tìm được điểm đường trống xa nhà để test xác');
  const spot = debugFindWalkable(currentMap, clear.x, clear.z) ?? clear;
  player.x = spot.x; player.z = spot.z;
  playerGroup.position.set(player.x, 0, player.z);
  await autotestFrames(3);
  const zb: Zombie3D = { x: player.x + 2, z: player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
  zombies.push(zb);
  zombieIndex.insert(zombies.length - 1, zb.x, zb.z); // S3
  const invBefore = inventory.reduce((n, s) => n + s.qty, 0);
  damageZombie(zb, 999, 0, 0);
  if (corpses.length !== 1) return atFail(`giết zombie mà không có xác nào (corpses=${corpses.length})`);
  const c = corpses[0];
  if (c.loot.length === 0) return atFail('xác roll ra 0 món (rollCorpseLoot phải luôn >= 1 stack)');
  player.x = c.x + 1.2; player.z = c.z;
  playerGroup.position.set(player.x, 0, player.z);
  await autotestFrames(3);
  const p0 = autotestPrompt();
  if (!/Lục xác zombie/.test(p0)) return atFail(`đứng sát xác mà prompt là "${p0}" (mong đợi Lục xác zombie)`);
  tryInteractE();
  await autotestFrames(2);
  if (modalLoot.style.display !== 'flex') return atFail(`bấm E cạnh xác mà modal lục không mở (toast: "${autotestLastToast()}")`);
  if (!/Xác zombie/.test(document.getElementById('loot-title')?.textContent ?? '')) { closeAllModals(); return atFail('modal lục xác mở nhưng tiêu đề không phải Xác zombie'); }
  document.getElementById('btn-loot-all')!.click();
  await autotestFrames(2);
  closeAllModals();
  if (corpses.length > 0) return atFail(`lấy hết đồ mà xác vẫn còn (corpses=${corpses.length})`);
  const invAfter = inventory.reduce((n, s) => n + s.qty, 0);
  if (invAfter <= invBefore) return atFail('lấy hết đồ trong xác mà túi không tăng món nào');
  // --- 2) Cửa sổ: vào nhà gần nhất, giả lập kính vỡ rồi dọn + leo qua.
  debugEnterNearestHouse();
  await autotestFrames(3);
  const act = interiorMgr.getActive();
  if (!act || !currentMap) return atFail('không vào được nhà nào để test leo cửa sổ');
  const bIdx = act.bIdx;
  const b = currentMap.buildings[bIdx];
  const door = interiorMgr.getDoor(currentMap, bIdx);
  zombieAi.applySmashedWindow(bIdx);
  // Điểm trong nhà sát tường, xa cửa (> 4m) và xa tủ (< 3m thì [E] bị tủ cướp).
  let climbSpot: { x: number; z: number } | null = null;
  for (let i = 0; i < b.poly.length && !climbSpot; i++) {
    const [ax, ay] = b.poly[i];
    const [bx, by] = b.poly[(i + 1) % b.poly.length];
    const mx = (ax + bx) / 2, mz = (ay + by) / 2;
    const pt = closestBoundaryPoint(b.poly, mx, mz);
    for (const depth of [0.8, 1.2] as const) {
      const ix = pt.x - pt.nx * depth, iz = pt.z - pt.nz * depth;
      if (!pointInPoly(ix, iz, b.poly) || isPlayerBlocked(currentMap, ix, iz)) continue;
      if (Math.hypot(ix - door.mid.x, iz - door.mid.y) < 4) continue;
      if (act.interior.furniture.some((f) => f.container && Math.hypot(f.x - ix, f.y - iz) < 3)) continue;
      climbSpot = { x: ix, z: iz };
      break;
    }
  }
  if (!climbSpot) return atFail('không tìm được điểm sát tường trong nhà để test leo cửa sổ');
  player.x = climbSpot.x; player.z = climbSpot.z;
  playerGroup.position.set(player.x, 0, player.z);
  await autotestFrames(3);
  const p1 = autotestPrompt();
  if (!/Leo qua cửa sổ/.test(p1)) return atFail(`đứng sát cửa sổ vỡ kính mà prompt là "${p1}" (mong đợi Leo qua cửa sổ)`);
  // Shift+[E] dọn mảnh kính (5 phút game), rồi [E] leo qua an toàn.
  const woundsBefore = med3d.wounds.length;
  keys.add('ShiftLeft');
  tryInteractE();
  keys.delete('ShiftLeft');
  await autotestFrames(2);
  if (!clearedShardsLive.has(bIdx)) return atFail('Shift+[E] mà mảnh kính chưa được dọn (clearedShardsLive thiếu bIdx)');
  const insideBefore = pointInPoly(player.x, player.z, b.poly);
  tryInteractE();
  await autotestFrames(2);
  const insideAfter = pointInPoly(player.x, player.z, b.poly);
  if (insideBefore === insideAfter) return atFail(`bấm E leo cửa sổ mà vẫn ${insideAfter ? 'trong' : 'ngoài'} nhà (toast: "${autotestLastToast()}")`);
  if (med3d.wounds.length > woundsBefore) return atFail('leo qua kính ĐÃ dọn mà vẫn bị cứa tay');
  // --- 3) Báo động: tìm nhà có báo động, hú còi, kiểm kéo zombie + tắt.
  let alarmBIdx = -1;
  for (let i = 0; i < currentMap.buildings.length; i++) {
    if (houseHasAlarm(state.zoneSlug, i, currentMap.buildings[i])) { alarmBIdx = i; break; }
  }
  if (alarmBIdx < 0) return atFail('không tìm được nhà nào có báo động trong quận');
  const ab = currentMap.buildings[alarmBIdx];
  const acx = (ab.poly[0][0] + ab.poly[2][0]) / 2, acz = (ab.poly[0][1] + ab.poly[2][1]) / 2;
  const zb2: Zombie3D = { x: acx + 30, z: acz, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
  zombies.push(zb2);
  zombieIndex.insert(zombies.length - 1, zb2.x, zb2.z); // S3
  maybeTriggerHouseAlarm(alarmBIdx, acx, acz, 'test');
  if (!ringingAlarmForHouse(houseAlarms, state.zoneSlug, alarmBIdx, nowAbsMin())) return atFail('kích báo động mà nhà không hú (hash/tỉ lệ sai?)');
  const pulled = zombieAi.lastAlerted;
  if (pulled <= 0) return atFail('còi hú mà không kéo được zombie nào trong 60m (emitNoise trả 0)');
  // Tìm điểm trong nhà đó mà prompt hiện Tắt báo động rồi bấm [E].
  let silenced = false;
  outer: for (let gx = -6; gx <= 6; gx += 2) {
    for (let gz = -6; gz <= 6; gz += 2) {
      const s2 = debugFindWalkable(currentMap, acx + gx, acz + gz);
      if (!s2 || !pointInPoly(s2.x, s2.z, ab.poly)) continue;
      player.x = s2.x; player.z = s2.z;
      playerGroup.position.set(player.x, 0, player.z);
      await autotestFrames(2);
      if (/Tắt báo động/.test(autotestPrompt())) {
        tryInteractE();
        await autotestFrames(2);
        silenced = true;
        break outer;
      }
    }
  }
  if (!silenced) return atFail('không tìm được điểm trong nhà có báo động mà prompt hiện Tắt báo động');
  if (ringingAlarmForHouse(houseAlarms, state.zoneSlug, alarmBIdx, nowAbsMin())) return atFail('bấm E tắt báo động mà còi vẫn hú');
  return atOk(`xác ${c.role} lục được ${invAfter - invBefore} món rồi dọn xác; leo cửa sổ kính vỡ sau khi dọn mảnh kính, không cứa tay; báo động nhà hú kéo ${pulled} zombie trong 60m rồi tắt bằng [E]`);
}

/** loop10-dog: thuần hóa bằng Thịt tươi [E] → đi theo → modal túi
 *  4 kg → sủa báo zombie → theo qua đổi quận → đói 0 bỏ đi. */
async function autotestDog(): Promise<AutotestOutcome> {
  // loop11-starter: túi khởi đầu giờ nặng 6,25 kg nên KHÔNG nhét
  // 1 lần 20 Thịt tươi (+10,0 kg = 16,25 kg) được nữa — addItem
  // chặn cả lô rồi chó không có gì để ăn. Lấy theo mẻ nhỏ (5 con
  // một lần, vừa đủ 1 vòng thuần) và châm thêm khi hết, như người
  // chơi thật mang thịt theo từng ít một.
  addItem('raw_meat', 5);
  addItem('canned_food', 2);
  // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
  // cướp (prompt + handler ưu tiên trader/quest/escape/NPC trước chó).
  for (const n of worldMgr.npcs) { n.x += 500; n.z += 500; }
  if (traderAnchor) { traderAnchor.x += 500; traderAnchor.z += 500; }
  if (questAnchor) { questAnchor.x += 500; questAnchor.z += 500; }
  if (escapeAnchor) { escapeAnchor.x += 500; escapeAnchor.z += 500; }
  const d = dogs.find((dd) => !dd.tamed && dd.alive && (dd.zone ?? state.zoneSlug) === state.zoneSlug);
  if (!d) return atFail('không có chó hoang nào trong quận để test (ensureDogsForZone phải spawn 2/quận)');
  await autotestTeleport(state.zoneSlug, d.x + 1.5, d.z, 'chó hoang');
  await autotestFrames(3);
  const p0 = autotestPrompt();
  if (!/thuần hóa|Chó hoang/.test(p0)) return atFail(`đứng sát chó hoang mà prompt là "${p0}" (mong đợi thuần hóa)`);
  // Cho ăn bằng đúng phím E cho tới khi thuần (tối đa 12 lần: 1
  // vòng 4 lần là 99% thuần, vòng 2 gần như chắc chắn).
  let feeds = 0;
  while (!d.tamed && feeds < 12) {
    if (countItem('raw_meat') < 1) addItem('raw_meat', 5);
    tryInteractE();
    await autotestFrames(2);
    feeds++;
  }
  if (!d.tamed) return atFail(`cho ăn ${feeds} lần Thịt tươi mà chó vẫn chưa thuần (tỉ lệ 30/50/70/90% mỗi vòng 4 lần)`);
  // Đi theo: dịch người chơi đi 25m, chó phải chạy tới gần. Headless
  // SwiftShader chỉ ~1 fps nên không chờ wall-clock được (5 giây
  // wall = vài frame, mỗi frame dt chặn ở 0,05): lái đúng hàm
  // tickDogs mà animate() gọi. Chó đi thẳng + trượt dọc tường (không
  // pathfinding) nên 25m qua phố có nhà chắn cần nhiều hơn 6 giây
  // game: lái tới 30 giây, dừng sớm khi đã tới gần (mỗi bước
  // tickDogs là toán thuần, rẻ).
  const px0 = player.x + 25, pz0 = player.z;
  const spot = debugFindWalkable(currentMap!, px0, pz0) ?? { x: px0, z: pz0 };
  player.x = spot.x; player.z = spot.z;
  playerGroup.position.set(player.x, 0, player.z);
  const distBefore = Math.hypot(d.x - player.x, d.z - player.z);
  let distAfter = distBefore;
  for (let i = 0; i < 600; i++) {
    tickDogs(0.05, i * 0.05);
    distAfter = Math.hypot(d.x - player.x, d.z - player.z);
    if (distAfter < 8) break;
  }
  await autotestFrames(2);
  if (distAfter >= 8) return atFail(`chó thuần không đi theo (cách ${distBefore.toFixed(1)}m → ${distAfter.toFixed(1)}m sau 30 giây game, mong đợi < 8m)`);
  // Modal chó + túi 4 kg: gửi 1 đồ hộp rồi lấy lại.
  await autotestTeleport(state.zoneSlug, d.x + 1.5, d.z, 'chó thuần');
  tryInteractE();
  await autotestFrames(2);
  if (modalDog.style.display !== 'flex') return atFail(`bấm E cạnh chó thuần mà modal chó không mở (toast: "${autotestLastToast()}")`);
  if (!/Máu 40\/40/.test(modalDog.textContent ?? '')) { closeAllModals(); return atFail('modal chó mở nhưng không hiện Máu 40/40'); }
  const giveBtn = document.querySelector('button[data-dog-give="canned_food"]') as HTMLButtonElement | null;
  if (!giveBtn) { closeAllModals(); return atFail('modal chó không có nút Gửi cho Đồ hộp'); }
  const cannedBefore = countItem('canned_food');
  giveBtn.click();
  await autotestFrames(2);
  if (!d.bag.some((st) => st.id === 'canned_food')) { closeAllModals(); return atFail('bấm Gửi mà túi chó không có Đồ hộp'); }
  if (countItem('canned_food') !== cannedBefore - 1) { closeAllModals(); return atFail('gửi đồ cho chó mà túi bạn không trừ Đồ hộp'); }
  const takeBtn = document.querySelector('button[data-dog-take="canned_food"]') as HTMLButtonElement | null;
  if (!takeBtn) { closeAllModals(); return atFail('modal chó không có nút Lấy cho Đồ hộp'); }
  takeBtn.click();
  await autotestFrames(2);
  if (d.bag.some((st) => st.id === 'canned_food')) { closeAllModals(); return atFail('bấm Lấy mà túi chó vẫn còn Đồ hộp'); }
  if (countItem('canned_food') !== cannedBefore) { closeAllModals(); return atFail('lấy đồ khỏi túi chó mà túi bạn không nhận lại Đồ hộp'); }
  closeAllModals();
  // Sủa: đứng cạnh chó rồi đặt 1 zombie cách chó 5m (trong 18m),
  // chó phải sủa 1 lần (teleport TRƯỚC khi đặt zombie — teleport
  // có thể load lại zone và xóa zombie test). Toast chỉ sống
  // 2,45 giây mà 1 frame headless mất ~1,6 giây nên không chờ
  // frame: lái đúng hàm tickDogs mà animate() gọi rồi đọc toast ngay.
  await autotestTeleport(state.zoneSlug, d.x + 1.5, d.z, 'chó thuần');
  const zb: Zombie3D = { x: d.x + 5, z: d.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
  zombies.push(zb);
  zombieIndex.insert(zombies.length - 1, zb.x, zb.z); // S3
  tickDogs(0.05, 0);
  const barked = /sủa/.test(autotestLastToast());
  const zi = zombies.indexOf(zb);
  if (zi >= 0) zombies.splice(zi, 1);
  if (!barked) return atFail(`zombie trong 5m mà chó không sủa (toast: "${autotestLastToast()}")`);
  // Theo qua đổi quận: teleport sang quận khác, chó thuần phải đi cùng.
  await debugTeleportSpawn('pho-co', 'Phố Cổ');
  await autotestFrames(3);
  if (d.zone !== 'pho-co') return atFail(`đổi quận mà chó thuần không đi theo (zone=${d.zone})`);
  if (Math.hypot(d.x - player.x, d.z - player.z) > 10) return atFail(`chó thuần sang quận mới mà không ở cạnh người chơi (${Math.hypot(d.x - player.x, d.z - player.z).toFixed(1)}m)`);
  // Đói: tua 13 giờ game (đói 100 − 8×13 < 0) → chó bỏ đi thành hoang.
  // Đọc toast NGAY sau khi tua (toast chỉ sống 2,45 giây, frame
  // headless chậm hơn thế nhiều).
  d.hunger = 100;
  advanceClockNatural(13 * 60);
  const leaveToast = autotestLastToast();
  await autotestFrames(3);
  if (d.tamed) return atFail('tua 13 giờ game (đói 100 − 104) mà chó thuần vẫn chưa bỏ đi');
  if (!/bỏ đi vì đói/.test(leaveToast) && !dogs.includes(d)) return atFail(`chó bỏ đi mà không có toast báo (toast: "${leaveToast}")`);
  return atOk(`thuần sau ${feeds} lần cho ăn, đi theo (${distBefore.toFixed(1)}m → ${distAfter.toFixed(1)}m), túi 4 kg gửi/lấy đúng, sủa báo zombie, theo qua Phố Cổ, đói 0 bỏ đi`);
}

/** Pillar A1: rig khớp + zombie 3 phần + lén lút [Ctrl] (toggle).
 *  Dùng đúng hàm thật: toggleSneak, moveSpeed3d, zombieAi.step,
 *  performAttack (katana khởi đầu). */
async function autotestStealth(): Promise<AutotestOutcome> {
  const approx = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
  // 1) Số liệu pin trong STEALTH3D.
  if (!approx(STEALTH3D.speedMult, 0.56)) return atFail(`STEALTH3D.speedMult = ${STEALTH3D.speedMult}, mong đợi 0.56`);
  if (!approx(STEALTH3D.sightMult, 0.55)) return atFail(`STEALTH3D.sightMult = ${STEALTH3D.sightMult}, mong đợi 0.55`);
  if (!approx(STEALTH3D.backstabMult, 1.6)) return atFail(`STEALTH3D.backstabMult = ${STEALTH3D.backstabMult}, mong đợi 1.6`);
  if (footstepNoiseRadius3d(8, true) !== 3) return atFail(`bước chân lén ồn ${footstepNoiseRadius3d(8, true)}m, mong đợi 3m`);
  if (footstepNoiseRadius3d(8, false) !== 8) return atFail(`bước chân thường ồn ${footstepNoiseRadius3d(8, false)}m, mong đợi 8m`);
  if (!approx(sightRange3d(false, true), 15.4)) return atFail(`tầm nhìn ngày khi lén ${sightRange3d(false, true)}m, mong đợi 15.4m`);
  if (!approx(sightRange3d(false, false), 28)) return atFail(`tầm nhìn ngày thường ${sightRange3d(false, false)}m, mong đợi 28m`);
  // 2) Tốc độ: đi 7.8 → lén 4.368, chạy 13.
  if (!approx(moveSpeed3d({ sneaking: true, sprinting: false, runnerTrait: false }), 7.8 * 0.56)) return atFail(`tốc lén ${moveSpeed3d({ sneaking: true, sprinting: false, runnerTrait: false })} m/s, mong đợi ${7.8 * 0.56}`);
  if (!approx(moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: false }), 7.8)) return atFail('tốc đi thường không còn 7.8 m/s');
  if (!approx(moveSpeed3d({ sneaking: false, sprinting: true, runnerTrait: false }), 13)) return atFail('tốc chạy không còn 13 m/s');
  // 3) Rig player có khớp + vũ khí trên tay (katana khởi đầu).
  if (!playerRig.armL || !playerRig.armR || !playerRig.legL || !playerRig.legR || !playerRig.head || !playerRig.weapon) return atFail('playerRig thiếu khớp (tay/chân/đầu/vũ khí)');
  if (playerGroup.children.length < 2) return atFail('playerGroup không còn rig + vòng vàng');
  updatePlayerRig(0.05, false, false);
  if (state.equippedId !== 'katana') return atFail(`đang cầm ${state.equippedId ?? 'tay không'} thay vì katana khởi đầu`);
  if (playerRig.weapon.children.length === 0) return atFail('katana khởi đầu mà tay phải không có mesh vũ khí');
  // 4) Zombie 3 phần trong scene, đúng 256 slot mỗi mesh.
  if (!scene.children.includes(zombieHeadMesh) || !scene.children.includes(zombieBodyMesh) || !scene.children.includes(zombieArmsMesh)) return atFail('thiếu 1 trong 3 mesh zombie (đầu/thân/tay) trong scene');
  if (zombieHeadMesh.count !== 256 || zombieBodyMesh.count !== 256 || zombieArmsMesh.count !== 256) return atFail(`số slot zombie: đầu ${zombieHeadMesh.count} / thân ${zombieBodyMesh.count} / tay ${zombieArmsMesh.count}, mong đợi 256 mỗi mesh`);
  // 5) Toggle lén lút [Ctrl] + HUD báo trạng thái.
  if (sneaking) return atFail('mới vào game mà sneaking đã true');
  toggleSneak();
  if (!sneaking) return atFail('toggleSneak() mà sneaking vẫn false');
  if (!hudWeapon.textContent.includes('Lén lút')) return atFail('đang lén mà HUD vũ khí không hiện "Lén lút"');
  toggleSneak();
  if (sneaking) return atFail('toggleSneak() lần 2 mà sneaking vẫn true (phải là toggle)');
  // 6) Tầm nhìn: zombie cách 20m, mặt hướng về người chơi (slot 0
  // mới reset có hướng mặt +X — đặt zombie ở phía −X của người chơi
  // để người chơi nằm đúng trong nón nhìn 120°). Ban ngày tầm nhìn
  // thường 28m (thấy) nhưng lén chỉ 15.4m (không thấy).
  if (timeMode !== 'day') return atFail(`test tầm nhìn cần ban ngày, đang là ${timeMode}`);
  debugClearZombies();
  await autotestFrames(2);
  const zb: Zombie3D = { x: player.x - 20, z: player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
  zombies.push(zb);
  zombieIndex.insert(zombies.length - 1, zb.x, zb.z); // S3
  const aiWorld = (sneak: boolean) => ({
    playerX: player.x, playerZ: player.z, night: false, bleeding: false,
    playerMoving: false, playerRunning: false, playerSneaking: sneak,
    playerInVehicle: false, hearingMult: 1,
    isBlocked: (x: number, z: number): boolean => isZombieBlocked(currentMap!, x, z),
    doorNear: (x: number, z: number) => zombieDoorNear(currentMap!, x, z),
    doorPlanks: (bIdx: number): number => interiorMgr.barricades.get(bIdx) ?? 0,
    windowPlanks: (bIdx: number): number => interiorMgr.windowBarricades.get(bIdx) ?? 0,
    doorPos: (bIdx: number) => zombieDoorPos(currentMap!, bIdx),
    wallTarget: (x: number, z: number) => zombieWallTarget(currentMap!, x, z),
  });
  const rSneak = zombieAi.step(0, zb, 0.05, aiWorld(true), zombies);
  if (rSneak.state === 'chase') { zombies.splice(zombies.indexOf(zb), 1); return atFail('zombie cách 20m vẫn đuổi khi người chơi lén (tầm nhìn lén phải là 15.4m)'); }
  const rSeen = zombieAi.step(0, zb, 0.05, aiWorld(false), zombies);
  if (rSeen.state !== 'chase') { zombies.splice(zombies.indexOf(zb), 1); return atFail(`zombie cách 20m không đuổi khi người chơi đứng thẳng (state=${rSeen.state}, mong đợi chase — tầm nhìn thường 28m)`); }
  zombies.splice(zombies.indexOf(zb), 1);
  // 7) Đánh lén sau lưng ×1.6 qua đúng performAttack (katana 70).
  // Người chơi quay yaw 0 (hướng +Z); zombie đứng trước mặt (+Z),
  // mặt quay +Z (quay lưng về người chơi) → sau lưng.
  player.yaw = 0;
  playerGroup.rotation.y = 0;
  const zb2: Zombie3D = { x: player.x, z: player.z + 2.0, vx: 0, vz: 1, hp: 300, maxHp: 300, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
  zombies.push(zb2);
  zombieIndex.insert(zombies.length - 1, zb2.x, zb2.z); // S3
  state.atkCd = 0; state.stamina = 100;
  performAttack(false);
  await autotestFrames(2);
  const backDmg = 300 - zb2.hp;
  if (backDmg !== Math.round(70 * 1.6)) { zombies.splice(zombies.indexOf(zb2), 1); return atFail(`đánh sau lưng gây ${backDmg} dmg, mong đợi ${Math.round(70 * 1.6)} (katana 70 ×1.6)`); }
  // Mặt đối mặt → không nhân hệ số. (Đặt lại yaw ngay trước đòn:
  // animate() ở camMode follow xoay player.yaw theo chuột mỗi frame
  // nên yaw đã lệch sau autotestFrames ở trên.)
  zb2.hp = 300; zb2.x = player.x; zb2.z = player.z + 2.0; zb2.vx = 0; zb2.vz = -1;
  player.yaw = 0; playerGroup.rotation.y = 0;
  state.atkCd = 0; state.stamina = 100;
  performAttack(false);
  await autotestFrames(2);
  const frontDmg = 300 - zb2.hp;
  zombies.splice(zombies.indexOf(zb2), 1);
  if (frontDmg !== 70) return atFail(`đánh mặt đối mặt gây ${frontDmg} dmg, mong đợi 70 (không ×1.6)`);
  return atOk('rig đủ khớp + katana trên tay, zombie 3 mesh ×256 slot, tốc lén 4.37 m/s, tầm nhìn lén 15.4m (20m không thấy, đứng thẳng thấy), đánh sau lưng 112 dmg / mặt đối mặt 70 dmg');
}

/** S9: zombie x5 — meta-population 900 con: giết trừ meta đúng cell,
 *  đi xa dematerialize (meta không đổi), quay lại materialize lại
 *  đúng số, tier AI theo khoảng cách, siege vẫn đủ quân. */
async function autotestZombiepop(): Promise<AutotestOutcome> {
  if (!zombiePop) return atFail('không có zombiePop sau fresh start');
  if (zombiePop.liveCap !== 250) return atFail(`liveCap ${zombiePop.liveCap}, mong đợi 250`);
  if (MAX_ZOMBIES !== 256) return atFail(`MAX_ZOMBIES ${MAX_ZOMBIES}, mong đợi 256 slot`);
  const total0 = totalZombies(zombiePop);
  if (total0 !== zombiePop.worldTarget) return atFail(`tổng meta ${total0} khác worldTarget ${zombiePop.worldTarget}`);
  if (zombiePop.worldTarget !== 900) return atFail(`worldTarget ${zombiePop.worldTarget}, mong đợi 900 ở normal`);
  // Fresh start xóa hết zombie (debugClearZombies trong
  // autotestFreshStart) — gọi tick thật để materialize zombie gần
  // người chơi từ meta, như game chạy (mỗi tick tối đa 10 con).
  // Cần >10 con để sau khi giết 10 vẫn còn con sống cho bước 2.
  for (let t = 0; t < 4 && zombies.filter((z) => z?.alive && z.fromMeta).length < 15; t++) tickZombiePop();
  // 1) Giết 10 con gần nhất (fromMeta) → meta giảm đúng 10, đúng cell gốc.
  const near = zombies.filter((z) => z?.alive && z.fromMeta)
    .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))
    .slice(0, 10);
  if (near.length < 10) return atFail(`chỉ có ${near.length} zombie fromMeta sống, cần 10`);
  const victims = new Map<string, number>();
  for (const zb of near) victims.set(zb.metaCell!, (victims.get(zb.metaCell!) ?? 0) + 1);
  const beforeCells = new Map<string, number>();
  for (const k of victims.keys()) beforeCells.set(k, zombiePop.meta.get(k)!.count);
  for (const zb of near) damageZombie(zb, 999, 0, 0);
  if (totalZombies(zombiePop) !== total0 - 10) return atFail(`giết 10 mà tổng meta ${totalZombies(zombiePop)}, mong đợi ${total0 - 10}`);
  for (const [k, n] of victims) {
    if (zombiePop.meta.get(k)!.count !== beforeCells.get(k)! - n) return atFail(`cell ${k} giảm sai sau khi giết ${n} con`);
  }
  // 2) Dematerialize: đưa 1 con sống (cell còn ≥2 con) ra xa 400m,
  // tick → gỡ khỏi mảng, meta không đổi.
  const far1 = zombies.find((z) => z?.alive && z.fromMeta && !z.siege && (zombiePop!.meta.get(z.metaCell!)?.count ?? 0) >= 2);
  if (!far1) return atFail('không còn zombie fromMeta sống ở cell còn ≥2 con để test dematerialize');
  const homeKey = far1.metaCell!;
  const totalBeforeTick = totalZombies(zombiePop);
  far1.x = player.x + 400; far1.z = player.z;
  zombieIndex.update(zombies.indexOf(far1), far1.x, far1.z);
  tickZombiePop();
  if (zombies.includes(far1)) return atFail('zombie ở xa 400m mà tick không dematerialize');
  if (totalZombies(zombiePop) !== totalBeforeTick) return atFail(`dematerialize làm tổng meta đổi ${totalBeforeTick} → ${totalZombies(zombiePop)} (phải giữ nguyên)`);
  // 3) Đi xa rồi quay lại: ra xa 800m + tick → không còn con nào
  // từ cell gốc; về đúng cell gốc + tick → materialize lại từ cell đó.
  const px0 = player.x, pz0 = player.z;
  player.x = px0 + 800; player.z = pz0;
  tickZombiePop();
  if (zombies.some((z) => z?.alive && z.fromMeta && z.metaCell === homeKey)) return atFail(`đi xa 800m mà vẫn còn zombie live từ cell ${homeKey}`);
  const [, homeCxCz] = homeKey.split(':');
  const [hcx, hcz] = homeCxCz.split(',').map(Number);
  player.x = (hcx + 0.5) * 300; player.z = (hcz + 0.5) * 300;
  tickZombiePop();
  if (!zombies.some((z) => z?.alive && z.fromMeta && z.metaCell === homeKey)) return atFail(`quay lại cell ${homeKey} mà không materialize lại zombie nào`);
  player.x = px0; player.z = pz0;
  // 4) Tier gating thuần: ngưỡng + nhịp step.
  if (zombieTierFor(30) !== 0 || zombieTierFor(80) !== 1 || zombieTierFor(200) !== 2 || zombieTierFor(400) !== 3) return atFail('zombieTierFor sai ngưỡng 40/120/300');
  let t1 = 0; for (let f = 0; f < 4; f++) if (shouldStepTier(1, f, 0)) t1++;
  if (t1 !== 1) return atFail(`tier 1 step ${t1}/4 frame, mong đợi đúng 1`);
  let t2 = 0; for (let f = 0; f < 60; f++) if (shouldStepTier(2, f, 0)) t2++;
  if (t2 !== 1) return atFail(`tier 2 step ${t2}/60 frame, mong đợi đúng 1`);
  // Tier 2 đứng yên giữa 2 lần step: đặt zombie ở 200m, tìm cửa sổ
  // 2 frame không step, assert không nhúc nhích.
  const zb2: Zombie3D = { x: player.x + 200, z: player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
  zombies.push(zb2);
  const slot2 = zombies.length - 1;
  zombieIndex.insert(slot2, zb2.x, zb2.z);
  for (let tries = 0; tries < 70; tries++) {
    if (!shouldStepTier(2, aiFrameNo, slot2) && !shouldStepTier(2, aiFrameNo + 1, slot2)) break;
    await autotestFrames(1);
    if (tries === 69) { zombies.splice(zombies.indexOf(zb2), 1); return atFail('không tìm được cửa sổ 2 frame không step cho tier 2'); }
  }
  const x0 = zb2.x, z0 = zb2.z;
  await autotestFrames(2);
  zombies.splice(zombies.indexOf(zb2), 1);
  if (zb2.x !== x0 || zb2.z !== z0) return atFail(`zombie tier 2 (200m) nhúc nhích sau 2 frame (${x0},${z0}) → (${zb2.x},${zb2.z})`);
  // 5) Siege vẫn kéo đủ quân (bầy sự kiện, không đếm trong meta).
  const siegeBefore = totalZombies(zombiePop);
  const n = spawnSiegeHorde();
  if (n <= 0) return atFail('spawnSiegeHorde() không spawn được quân nào');
  if (totalZombies(zombiePop) !== siegeBefore) return atFail('siege làm tổng meta đổi (bầy sự kiện không được đếm trong meta)');
  return atOk(`meta 900 con (live cap 250, slot 256): giết 10 trừ đúng meta, xa 400m dematerialize, quay lại materialize lại, tier 0/1/2 đúng nhịp, siege spawn ${n} quân`);
}

/** loop10-autosave: tick định kỳ ghi đúng state hiện tại + không giật,
 *  đổi quận được lưu, ẩn tab lưu ngay, load lại từ save qua đúng
 *  đường Tiếp tục khôi phục vị trí/túi/ngày, chết + chơi mới không
 *  hồi sinh save cũ. */
async function autotestAutosave(): Promise<AutotestOutcome> {
  // 1) Tick định kỳ: gọi đúng hàm của setInterval (không chờ 20s thật).
  addItem('canned_food', 2);
  const x0 = player.x, z0 = player.z;
  autosaveTick();
  await autotestFrames(2);
  const sv1 = readSave();
  if (!sv1) return atFail('autosaveTick xong mà không có save trong localStorage');
  if (Math.abs(Number(sv1.x) - x0) > 0.01 || Math.abs(Number(sv1.z) - z0) > 0.01) return atFail(`save ghi sai vị trí: (${sv1.x}, ${sv1.z}) thay vì (${x0.toFixed(2)}, ${z0.toFixed(2)})`);
  const st1 = sv1.state as { zoneSlug?: string; day?: number };
  if (st1.day !== state.day) return atFail(`save ghi sai ngày: ${st1.day} thay vì ${state.day}`);
  if (st1.zoneSlug !== state.zoneSlug) return atFail(`save ghi sai quận: ${st1.zoneSlug} thay vì ${state.zoneSlug}`);
  const inv1 = (sv1.inventory as { id: string; qty: number }[]) ?? [];
  const foodSaved = inv1.find((s) => s.id === 'canned_food')?.qty ?? 0;
  if (foodSaved < 2) return atFail(`save thiếu đồ hộp vừa nhặt: ${foodSaved} thay vì >= 2`);
  // 2) Không giật: ghi save phải dưới ngưỡng (đo thật ở saveGame).
  if (lastSaveStats.bytes <= 0) return atFail('không đo được kích thước save');
  if (lastSaveStats.ms > AUTOSAVE3D.maxWriteMs) return atFail(`ghi save mất ${lastSaveStats.ms}ms (> ${AUTOSAVE3D.maxWriteMs}ms — gây giật, phải hạ chu kỳ/tách save)`);
  // 3) Đổi quận: teleport sang Phố Cổ rồi autosave — save mang quận mới.
  await autotestTeleport('pho-co', 0, 0, 'Phố Cổ');
  autosaveTick();
  const sv2 = readSave();
  if (!sv2) return atFail('đổi quận rồi autosave mà mất save');
  if ((sv2.state as { zoneSlug?: string }).zoneSlug !== 'pho-co') return atFail(`đổi quận rồi mà save vẫn ở quận cũ: ${(sv2.state as { zoneSlug?: string }).zoneSlug}`);
  // 4) Ẩn tab: đổi state rồi gọi đúng handler ẩn tab — save cập nhật ngay.
  addItem('bandage', 1);
  autosaveOnTabHidden();
  const sv3 = readSave();
  const inv3 = (sv3?.inventory as { id: string; qty: number }[]) ?? [];
  const bandageSaved = inv3.find((s) => s.id === 'bandage')?.qty ?? 0;
  if (bandageSaved < 1) return atFail('handler ẩn tab không lưu băng gạc vừa nhặt');
  // 5) Chỉ báo HUD: sau lần ghi phải hiện giờ thật, không còn --:--.
  if (hudSave.textContent.includes('--:--')) return atFail('HUD vẫn hiện 💾 --:-- sau khi autosave đã ghi');
  // 6) Vòng save → load qua đúng đường Tiếp tục: làm bẩn live state
  // rồi loadZone(slug, sv) — vị trí + túi + ngày phải về đúng save.
  const sv = readSave();
  if (!sv) return atFail('mất save trước bước load lại');
  const sx = Number(sv.x), sz = Number(sv.z);
  const svDay = (sv.state as { day?: number }).day;
  player.x += 50; player.z += 50;
  removeItem('canned_food', 2);
  if (countItem('canned_food') >= foodSaved) return atFail('không xóa được đồ hộp để test load lại');
  await loadZone((sv.state as { zoneSlug: string }).zoneSlug, sv, false);
  enterPlayingPhase();
  await autotestFrames(3);
  if (Math.abs(player.x - sx) > 0.01 || Math.abs(player.z - sz) > 0.01) return atFail(`load lại sai vị trí: (${player.x.toFixed(2)}, ${player.z.toFixed(2)}) thay vì save (${sx}, ${sz})`);
  if (countItem('canned_food') !== foodSaved) return atFail(`load lại sai đồ hộp: ${countItem('canned_food')} thay vì ${foodSaved} trong save`);
  if (state.day !== svDay) return atFail(`load lại sai ngày: ${state.day} thay vì ${svDay} trong save`);
  // 7) Chết: save bị xóa và autosave không ghi lại (state.dead chặn).
  triggerGameOver('test autosave');
  autosaveTick();
  if (readSave() !== null || localStorage.getItem(SAVE_KEY) !== null) return atFail('chết rồi mà autosave ghi lại save');
  // 8) Chơi mới: save của nhân vật cũ không hồi lại (đồng thời dọn
  // state.dead để test sau chạy tiếp). Lưu ý: tick interval 20s có
  // thể chạy trong lúc startNewCharacterRun đang loadZone nên save
  // lúc này có thể đã là save của nhân vật MỚI — assert đúng là
  // túi của nhân vật mới (đồ hộp/băng về lại mức khởi đầu), không
  // phải key vắng tuyệt đối.
  await startNewCharacterRun();
  await autotestFrames(3);
  const svNew = readSave();
  if (svNew) {
    const invN = (svNew.inventory as { id: string; qty: number }[]) ?? [];
    const foodN = invN.find((s) => s.id === 'canned_food')?.qty ?? 0;
    const bandN = invN.find((s) => s.id === 'bandage')?.qty ?? 0;
    if (foodN >= foodSaved || bandN >= bandageSaved) return atFail(`chơi mới mà save còn túi nhân vật cũ: đồ hộp ${foodN} (cũ ${foodSaved}), băng ${bandN} (cũ ${bandageSaved})`);
  }
  // 9) Cờ zoneLoading: tick rơi vào giữa loadZone không được ghi save
  // dở dang — giả lập bằng tay (bật cờ → nhặt thêm đồ → tick →
  // save không đổi; tắt cờ → tick → save cập nhật).
  autosaveTick();
  const svBase = readSave();
  const foodBase = (svBase?.inventory as { id: string; qty: number }[] | undefined)?.find((s) => s.id === 'canned_food')?.qty ?? 0;
  zoneLoading = true;
  addItem('canned_food', 5);
  autosaveTick();
  const svMid = readSave();
  const foodMid = (svMid?.inventory as { id: string; qty: number }[] | undefined)?.find((s) => s.id === 'canned_food')?.qty ?? 0;
  zoneLoading = false;
  if (foodMid !== foodBase) return atFail(`tick giữa loadZone vẫn ghi save (đồ hộp ${foodBase} → ${foodMid}, phải giữ nguyên)`);
  autosaveTick();
  const svEnd = readSave();
  const foodEnd = (svEnd?.inventory as { id: string; qty: number }[] | undefined)?.find((s) => s.id === 'canned_food')?.qty ?? 0;
  if (foodEnd !== foodBase + 5) return atFail(`tắt cờ rồi tick mà save không cập nhật (đồ hộp ${foodEnd}, mong đợi ${foodBase + 5})`);
  return atOk(`tick ghi đúng vị trí/ngày/túi, ghi ${lastSaveStats.ms}ms/${(lastSaveStats.bytes / 1024).toFixed(0)}KB, đổi quận + ẩn tab đều lưu, load lại đúng, chết/chơi mới không hồi save, tick giữa loadZone bị chặn`);
}

/** PILLAR B1 — Kiến trúc Hà Nội 2026: bảng màu / ban công / mái hiên /
 * parapet / mái dốc / bồn nước / HVAC có mặt trong scene + ACES đang
 * bật + stucco texture trên building mesh, không vượt trần draw call. */
async function autotestCity(): Promise<AutotestOutcome> {
  if (!currentMap || !cityResult) return atFail('chưa load xong map/scene');
  await autotestFrames(3);
  const plan = planCityDetails(currentMap);
  if (plan.balconies.length < 100) return atFail(`ban công chỉ ${plan.balconies.length} (< 100)`);
  if (plan.awnings.length < 100) return atFail(`mái hiên chỉ ${plan.awnings.length} (< 100)`);
  if (plan.signs.length < 100) return atFail(`biển hiệu chỉ ${plan.signs.length} (< 100)`);
  if (plan.parapets.length < 200) return atFail(`parapet chỉ ${plan.parapets.length} (< 200)`);
  if (plan.slopedRoofs.length < 100) return atFail(`mái dốc chỉ ${plan.slopedRoofs.length} (< 100)`);
  if (plan.roofBoxes.length < 100) return atFail(`khối mái chỉ ${plan.roofBoxes.length} (< 100)`);
  const tanks = plan.roofBoxes.filter((b) => b.kind === 'tank').length;
  const hvacs = plan.roofBoxes.filter((b) => b.kind === 'hvac').length;
  if (tanks < 50) return atFail(`bồn nước chỉ ${tanks} (< 50)`);
  if (hvacs < 50) return atFail(`HVAC chỉ ${hvacs} (< 50)`);
  // ACES đang bật.
  if (renderer.toneMapping !== THREE.ACESFilmicToneMapping) return atFail(`toneMapping không phải ACES (đang ${renderer.toneMapping})`);
  // Bảng màu (loop12-eyefix): tường giữ sắc ấm, không gần trắng nữa —
  // mix cũ (giữ 15% màu gốc) làm mặt tiền ra xám nhợt (#b8b8b6);
  // nay tường giữ 95% nên phải sáng (max ≥ 0.8) mà vẫn ấm (R−B ≥ 0.1).
  const { wall } = buildingColors3D(currentMap.buildings[0], 0);
  if (Math.max(...wall) < 0.8 || wall[0] - wall[2] < 0.1) return atFail(`tường nhà đầu tiên không sáng/ấm (${wall.map((c) => c.toFixed(2)).join(',')})`);
  // Stucco texture trên building mesh + ngân sách draw call.
  const candidates: THREE.Mesh[] = [];
  cityResult.group.traverse((o) => {
    const mm = o as THREE.Mesh;
    if (mm.isMesh && mm.material && (mm.material as THREE.MeshLambertMaterial).isMeshLambertMaterial) candidates.push(mm);
  });
  candidates.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count);
  const bldMesh = candidates[0] ?? null;
  if (!bldMesh) return atFail('không tìm thấy building mesh trong scene');
  const mat = bldMesh.material as THREE.MeshLambertMaterial;
  if (!mat.map) return atFail('building mesh thiếu stucco texture (material.map null)');
  if (!bldMesh.geometry.attributes.uv) return atFail('building mesh thiếu uv attribute cho stucco');
  if (cityResult.stats.drawCallsEst > 21) return atFail(`drawCallsEst ${cityResult.stats.drawCallsEst} > 21`);
  return atOk(`ban công ${plan.balconies.length}, mái hiên ${plan.awnings.length}, biển ${plan.signs.length}, parapet ${plan.parapets.length}, mái dốc ${plan.slopedRoofs.length}, khối mái ${plan.roofBoxes.length} (bồn ${tanks}, HVAC ${hvacs}), ACES bật, stucco có map, tris=${cityResult.stats.triangles} drawCalls=${cityResult.stats.drawCallsEst}`);
}
// B2 streets: lòng đường thụt + bó vỉa 17cm + lan can hồ + phượng đỏ +
// cột đèn — đọc số đo thật từ plan + mesh trong scene (không assert
// bằng mắt). Chạy ở Hồ Hoàng Cầu (fresh start) nên hồ lớn luôn có.
async function autotestStreets(): Promise<AutotestOutcome> {
  const map = currentMap;
  if (!map) return atFail('không có map đang load');
  if (!cityResult) return atFail('không có cityResult (chưa buildCity3D)');
  const plan = planStreetDetails(map);
  // 1) Lòng đường đã thụt đúng ROAD_DROP so với mặt đường cũ.
  if (Math.abs(plan.roadY.major - (0.16 - ROAD_DROP)) > 1e-9) return atFail(`mặt đường lớn y=${plan.roadY.major}, mong đợi ${0.16 - ROAD_DROP}`);
  if (Math.abs(plan.roadY.minor - (0.13 - ROAD_DROP)) > 1e-9) return atFail(`mặt đường thường y=${plan.roadY.minor}, mong đợi ${0.13 - ROAD_DROP}`);
  if (Math.abs(plan.roadY.path - (0.10 - ROAD_DROP)) > 1e-9) return atFail(`mặt lối đi y=${plan.roadY.path}, mong đợi ${0.10 - ROAD_DROP}`);
  if (plan.curbs.length < 100) return atFail(`chỉ có ${plan.curbs.length} dải bó vỉa (< 100)`);
  if (!plan.curbs.every((c) => Math.abs((c.topY - c.roadY) - CURB_H) < 1e-9)) return atFail('có dải bó vỉa cao khác 17cm tính từ mặt đường');
  // 2) Trong scene: mesh đường có đỉnh tối đa đúng 0.115 (đường lớn cũ
  // 0.16 phải biến mất), mesh bó vỉa có đỉnh >= 0.255 (đường thường
  // 0.085 + 0.17), mesh đồ đường phố có mặt.
  let roadMesh: THREE.Mesh | null = null;
  let curbMesh: THREE.Mesh | null = null;
  let streetMesh: THREE.Mesh | null = null;
  cityResult.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.name === 'b2-road') roadMesh = mesh;
    if (mesh.name === 'b2-curb') curbMesh = mesh;
    if (mesh.name === 'b2-streetprops') streetMesh = mesh;
  });
  if (!roadMesh) return atFail('không tìm thấy mesh đường (b2-road) trong scene');
  if (!curbMesh) return atFail('không tìm thấy mesh bó vỉa (b2-curb) trong scene');
  if (!streetMesh) return atFail('không tìm thấy mesh đồ đường phố (b2-streetprops) trong scene');
  // TS không thấy phép gán trong closure traverse nên phải giữ lại
  // vào biến cục bộ (không thì roadMesh/curbMesh bị narrow thành never).
  const rm: THREE.Mesh = roadMesh;
  const cm: THREE.Mesh = curbMesh;
  const sm: THREE.Mesh = streetMesh;
  const maxY = (mesh: THREE.Mesh): number => {
    const pos = (mesh.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
    let m = -Infinity;
    for (let i = 1; i < pos.length; i += 3) if (pos[i] > m) m = pos[i];
    return m;
  };
  const roadMaxY = maxY(rm);
  if (roadMaxY > 0.12) return atFail(`mesh đường vẫn có đỉnh y=${roadMaxY.toFixed(3)} (> 0.12 — lòng đường chưa thụt)`);
  const curbMaxY = maxY(cm);
  if (curbMaxY < 0.25) return atFail(`mesh bó vỉa cao nhất y=${curbMaxY.toFixed(3)} (< 0.25 — thiếu bó vỉa 17cm)`);
  const streetVerts = (sm.geometry.getAttribute('position') as THREE.BufferAttribute).count;
  if (streetVerts <= 0) return atFail('mesh đồ đường phố rỗng (thiếu lan can / đèn / ghế)');
  // 3) Lan can hồ / phượng đỏ / cột đèn trong plan.
  if (plan.railings.length < 20) return atFail(`chỉ có ${plan.railings.length} đoạn lan can hồ (< 20)`);
  if (plan.crosswalks.length < 5) return atFail(`chỉ có ${plan.crosswalks.length} vạch sang đường (< 5)`);
  const city = planCityDetails(map);
  const lakeTrees = city.trees.filter((t) => t.source === 'lake');
  const redTrees = lakeTrees.filter((t) => t.color === PHOENIX_RED).length;
  if (lakeTrees.length < 5) return atFail(`chỉ có ${lakeTrees.length} cây ven hồ (< 5)`);
  if (redTrees === 0) return atFail('không có cây phượng đỏ nào ven hồ');
  const lamps = plan.props.filter((p) => p.kind === 'lamp').length;
  const benches = plan.props.filter((p) => p.kind === 'bench').length;
  const bins = plan.props.filter((p) => p.kind === 'bin').length;
  const cabinets = plan.props.filter((p) => p.kind === 'cabinet').length;
  const barriers = plan.props.filter((p) => p.kind === 'barrier').length;
  if (lamps < 10) return atFail(`chỉ có ${lamps} cột đèn (< 10)`);
  if (benches < 3) return atFail(`chỉ có ${benches} ghế đá (< 3)`);
  if (bins < 1) return atFail('không có thùng rác nào');
  if (cabinets < 1) return atFail('không có tủ điện nào');
  // 4) Ngân sách draw call: B2 chỉ được +1 (trần 21).
  if (cityResult.stats.drawCallsEst > 21) return atFail(`drawCallsEst ${cityResult.stats.drawCallsEst} > 21`);
  return atOk(`đường thụt ${ROAD_DROP}m (lớn ${plan.roadY.major}/thường ${plan.roadY.minor}/lối ${plan.roadY.path}), bó vỉa ${plan.curbs.length} dải cao 17cm (đỉnh mesh ${curbMaxY.toFixed(2)}), lan can ${plan.railings.length} đoạn, vạch ${plan.crosswalks.length}, phượng đỏ ${redTrees}/${lakeTrees.length} cây hồ, đèn ${lamps} / ghế ${benches} / thùng ${bins} / tủ ${cabinets} / rào ${barriers}, drawCalls ${cityResult.stats.drawCallsEst}`);
}

// loop12-lights: đèn đường phát sáng thật ban đêm + vũng nước mưa —
// đọc số thật từ plan + mesh trong scene (không assert bằng mắt).
// Chạy ở Hồ Hoàng Cầu (fresh start) nên hồ lớn luôn có để gộp vũng.
async function autotestLights(): Promise<AutotestOutcome> {
  const map = currentMap;
  if (!map) return atFail('không có map đang load');
  if (!cityResult) return atFail('không có cityResult (chưa buildCity3D)');
  const plan = planStreetDetails(map);
  const lamps = plan.props.filter((p) => p.kind === 'lamp').length;
  if (lamps < 10) return atFail(`chỉ có ${lamps} cột đèn (< 10)`);
  const puddles = planPuddles(map);
  if (puddles.length < 8) return atFail(`chỉ có ${puddles.length} vũng nước (< 8)`);
  // 1) Lit mesh: cửa sổ sáng + glow đèn gộp chung, đúng số đỉnh
  // (cửa sổ 6 đỉnh/cái + mỗi cột đèn 42 đỉnh: nón 12 + vệt 24 + quầng 6).
  let litMesh: THREE.Mesh | null = null;
  cityResult.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh.material && (mesh.material as THREE.MeshBasicMaterial).isMeshBasicMaterial && (mesh.material as THREE.MeshBasicMaterial).transparent) litMesh = mesh;
  });
  if (!litMesh) return atFail('không tìm thấy lit mesh trong scene');
  const lm: THREE.Mesh = litMesh;
  const city = planCityDetails(map);
  const expectVerts = city.litWindows.length * 6 + lamps * 42;
  const litVerts = (lm.geometry.getAttribute('position') as THREE.BufferAttribute).count;
  if (litVerts !== expectVerts) return atFail(`lit mesh có ${litVerts} đỉnh, mong đợi ${expectVerts} (cửa sổ ${city.litWindows.length * 6} + đèn ${lamps * 42})`);
  // 2) Ban đêm đèn sáng (opacity >= 0.9), ban ngày tắt hẳn.
  applySkyLighting('night');
  await autotestFrames(2);
  if (!lm.visible || (lm.material as THREE.MeshBasicMaterial).opacity < 0.9) return atFail(`ban đêm mà lit mesh không sáng (visible=${lm.visible}, opacity=${(lm.material as THREE.MeshBasicMaterial).opacity})`);
  applySkyLighting('day');
  await autotestFrames(2);
  if (lm.visible) return atFail('ban ngày mà lit mesh vẫn hiện (đèn phải tắt hẳn)');
  // 3) Vũng: máy trạng thái thuần (đầy sau 90' mưa, khô sau 6h tạnh).
  if (updatePuddleWetness(0, true, 90) !== 1) return atFail('90 phút mưa phải đầy vũng (wet=1)');
  if (updatePuddleWetness(0, true, 45) !== 0.5) return atFail('45 phút mưa phải nửa vũng (wet=0.5)');
  if (updatePuddleWetness(1, false, 6 * 60) !== 0) return atFail('6 giờ sau tạnh phải khô hẳn (wet=0)');
  // 4) Mesh vũng: gộp vào mesh nước đầu tiên (tên lights-puddlewater),
  // shader nước clone có uniform uWet + attribute aPuddle. Đi qua đúng
  // đường thật: bật mưa rồi tua đồng hồ tự nhiên (advanceClockNatural)
  // — tick game tự đầy/khô vũng, không set tay rồi đọc trong cùng
  // frame (tick animate sẽ áp lại puddleWet ngay frame sau).
  let puddleMesh: THREE.Mesh | null = null;
  cityResult.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh.name === 'lights-puddlewater') puddleMesh = mesh;
  });
  if (!puddleMesh) return atFail('không tìm thấy mesh vũng nước (lights-puddlewater) trong scene');
  const pm: THREE.Mesh = puddleMesh;
  const pMat = pm.material as THREE.ShaderMaterial;
  if (!pMat.uniforms || !pMat.uniforms.uWet) return atFail('mesh vũng thiếu uniform uWet (không phải shader nước clone)');
  if (!pm.geometry.getAttribute('aPuddle')) return atFail('mesh vũng thiếu attribute aPuddle');
  // Setter thuần (đọc ngay trong cùng frame, trước khi tick áp lại).
  cityResult.setPuddleWetness(1);
  if (pMat.uniforms.uWet.value !== 1) return atFail(`setPuddleWetness(1) mà uWet=${pMat.uniforms.uWet.value}`);
  if (cityResult.getPuddleWetness() !== 1) return atFail('getPuddleWetness sau khi đầy phải là 1');
  cityResult.setPuddleWetness(0);
  if (pMat.uniforms.uWet.value !== 0) return atFail(`setPuddleWetness(0) mà uWet=${pMat.uniforms.uWet.value}`);
  // Đường thật: mưa 90 phút game -> đầy; tạnh 6 giờ game -> khô.
  fxMgr.setRaining(true);
  advanceClockNatural(90);
  await autotestFrames(2);
  if (cityResult.getPuddleWetness() !== 1) return atFail(`mưa 90' mà vũng chỉ ${cityResult.getPuddleWetness()} (mong đợi 1)`);
  if (pMat.uniforms.uWet.value !== 1) return atFail(`mưa 90' mà uWet=${pMat.uniforms.uWet.value} (mong đợi 1)`);
  fxMgr.setRaining(false);
  advanceClockNatural(6 * 60);
  await autotestFrames(2);
  if (cityResult.getPuddleWetness() !== 0) return atFail(`tạnh 6h mà vũng vẫn ${cityResult.getPuddleWetness()} (mong đợi 0)`);
  if (pMat.uniforms.uWet.value !== 0) return atFail(`tạnh 6h mà uWet=${pMat.uniforms.uWet.value} (mong đợi 0)`);
  // 5) Ngân sách draw call: loop12-lights không được thêm draw call nào.
  if (cityResult.stats.drawCallsEst > 21) return atFail(`drawCallsEst ${cityResult.stats.drawCallsEst} > 21`);
  // Khôi phục ánh sáng theo giờ hiện tại (test đã đổi day/night).
  applySkyLighting(debugModeForHour(Math.floor(state.gameMinutes / 60)));
  return atOk(`đèn ${lamps} cột (nón sáng + vệt r=2.2m + quầng đầu đèn, 42 verts/cột, chỉ sáng ban đêm), vũng ${puddles.length}/quận (đầy sau 90' mưa, khô sau 6h tạnh, shader nước phản chiếu, gộp vào mesh hồ), drawCalls ${cityResult.stats.drawCallsEst}`);
}

// --- Runner -----------------------------------------------------------------

/** PILLAR A4: nhà nhiều tầng — [E] cầu thang lên tầng (y = tầng ×
 *  3.2, HUD Tầng X/Y) → PgUp/PgDn đổi tầng → zombie tầng trệt
 *  không cắn được người tầng trên → tủ tầng trên key `:f1` +
 *  bonus đồ hiếm (ép bằng Math.random stub) → save/load giữ tầng. */
async function autotestMultifloor(): Promise<AutotestOutcome> {
  if (!currentMap) return atFail('không có map');
  // 1) Tìm nhà 3 tầng có cầu thang (ưu tiên), không thì 2 tầng.
  let target: { bIdx: number; maxFloors: number } | null = null;
  for (let i = 0; i < currentMap.buildings.length; i++) {
    const fc = buildingFloorCount3D(currentMap.buildings[i]);
    if (fc < 2) continue;
    if (!interiorMgr.getStairwell(currentMap, i)) continue;
    if (!target || fc > target.maxFloors) target = { bIdx: i, maxFloors: fc };
    if (fc === 3) break;
  }
  if (!target) return atFail('không tìm được nhà 2-3 tầng có cầu thang ở Hoàng Cầu');
  const bIdx = target.bIdx;
  const maxFloors = target.maxFloors;
  const door = interiorMgr.getDoor(currentMap, bIdx);
  // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
  // cướp (như autotestDog — prompt + handler ưu tiên họ trước nhà).
  for (const n of worldMgr.npcs) { n.x += 500; n.z += 500; }
  if (traderAnchor) { traderAnchor.x += 500; traderAnchor.z += 500; }
  if (questAnchor) { questAnchor.x += 500; questAnchor.z += 500; }
  if (escapeAnchor) { escapeAnchor.x += 500; escapeAnchor.z += 500; }
  await autotestTeleport(state.zoneSlug, door.mid.x - door.nx * 2, door.mid.y - door.ny * 2, 'nhà nhiều tầng');
  debugEnterNearestHouse();
  await autotestFrames(3);
  const act = interiorMgr.getActive();
  if (!act || act.bIdx !== bIdx) return atFail(`vào nhà mà interior là ${act?.bIdx} thay vì ${bIdx}`);
  // 2) Đứng sát cầu thang (thử các điểm quanh đó cho tới khi
  // prompt hiện cầu thang — tủ/cửa gần đó có thể cướp [E]).
  const stair = interiorMgr.getStairwell(currentMap, bIdx)!;
  let stairPrompt = false;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [0, 0]] as const) {
    const spot = debugFindWalkable(currentMap, stair.x + dx, stair.y + dz);
    if (!spot) continue;
    if (interiorMgr.findContainingBuilding(currentMap, spot.x, spot.z, nearbyBuildingIds(spot.x, spot.z, 2)) !== bIdx) continue;
    player.x = spot.x; player.z = spot.z;
    playerGroup.position.set(player.x, floorYNow(), player.z);
    await autotestFrames(2);
    if (/🪜/.test(autotestPrompt())) { stairPrompt = true; break; }
  }
  if (!stairPrompt) return atFail(`đứng quanh cầu thang mà prompt không hiện cầu thang (prompt cuối: "${autotestPrompt()}")`);
  tryInteractE();
  await autotestFrames(3);
  if (playerFloor !== 1) return atFail(`bấm E ở cầu thang mà vẫn tầng ${playerFloor + 1} (mong đợi tầng 2)`);
  if (Math.abs(playerGroup.position.y - 3.2) > 0.01) return atFail(`y người chơi ${playerGroup.position.y} thay vì 3.2 ở tầng 2`);
  if (!/Tầng 2\//.test(hudIndoor.textContent)) return atFail(`HUD không hiện tầng 2: "${hudIndoor.textContent}"`);
  // 3) PgUp lên tiếp (nhà 3 tầng) / đứng yên ở nóc (nhà 2 tầng),
  // rồi PgDn xuống 1 tầng — qua đúng phím thật (KeyboardEvent).
  // Đọc tầng qua pf() (không so trực tiếp playerFloor: TS narrow
  // biến thành literal sau các early-return `!== 1` ở trên).
  const pf = (): number => playerFloor;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'PageUp' }));
  await autotestFrames(2);
  if (maxFloors === 3) {
    if (pf() !== 2) return atFail(`PgUp ở tầng 2 nhà 3 tầng mà vẫn tầng ${pf() + 1} (mong đợi tầng 3)`);
    if (Math.abs(playerGroup.position.y - 6.4) > 0.01) return atFail(`y người chơi ${playerGroup.position.y} thay vì 6.4 ở tầng 3`);
  } else if (pf() !== 1) {
    return atFail(`PgUp ở tầng cao nhất nhà 2 tầng phải đứng yên tầng 2, đang tầng ${pf() + 1}`);
  }
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'PageDown' }));
  await autotestFrames(2);
  const expectAfterDn = maxFloors === 3 ? 1 : 0;
  if (pf() !== expectAfterDn) return atFail(`PgDn mà tầng ${pf() + 1} thay vì ${expectAfterDn + 1}`);
  // Về tầng 2 để test cắn + loot (nhà 2 tầng thì PgDn đã về trệt —
  // lên lại bằng [E] ở cầu thang).
  if (pf() === 0) {
    player.x = stair.x + 1; player.z = stair.y;
    playerGroup.position.set(player.x, floorYNow(), player.z);
    await autotestFrames(2);
    tryInteractE();
    await autotestFrames(2);
  }
  if (pf() !== 1) return atFail(`lên lại tầng 2 mà đang tầng ${pf() + 1} (prompt: "${autotestPrompt()}")`);
  // 4) Zombie tầng trệt không cắn được: đặt zombie ngay dưới chân
  // (cùng x/z), tắt god, mở AI — như autotestDoor nhưng khác tầng.
  const zb: Zombie3D = { x: player.x, z: player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
  zombies.push(zb);
  zombieIndex.insert(zombies.length - 1, zb.x, zb.z); // S3
  debugGod = false;
  debugFreezeZombies = false;
  const hpBefore = state.hp;
  const woundsBefore = med3d.wounds.length;
  const t0 = performance.now();
  while (performance.now() - t0 < 2500) {
    await autotestFrames(1);
    if (state.hp < hpBefore) break;
  }
  debugGod = true;
  debugFreezeZombies = true;
  const zi = zombies.indexOf(zb);
  if (zi >= 0) zombies.splice(zi, 1);
  if (state.hp < hpBefore) return atFail(`zombie tầng trệt cắn được người tầng 2: máu ${hpBefore} → ${state.hp}`);
  if (med3d.wounds.length > woundsBefore) return atFail('zombie tầng trệt cắn được người tầng 2: có vết thương mới');
  // 5) Tủ tầng trên: mở bằng [E] thật — key phải có `:f1`, bonus
  // đồ hiếm ép bằng Math.random stub (() => 0.01 luôn trúng, món
  // đầu pool là leather_vest — món bảng tủ thường không roll ra).
  const near = await autotestGoContainer();
  if (!near) return atFail('tầng 2 không tìm được tủ nào trong tầm để lục');
  const realRandom = Math.random;
  Math.random = () => 0.01;
  tryInteractE();
  await autotestFrames(2);
  Math.random = realRandom;
  if (modalLoot.style.display !== 'flex') return atFail(`bấm E cạnh tủ tầng 2 mà modal loot không mở (toast: "${autotestLastToast()}", prompt: "${autotestPrompt()}")`);
  const key = activeLootTarget?.key ?? '';
  if (!key.endsWith(':f1')) { closeAllModals(); return atFail(`key tủ tầng 2 phải có hậu tố :f1, đang là "${key}"`); }
  const cached = containerLootCache.get(key) ?? [];
  if (!cached.some((st) => st.id === 'leather_vest')) { closeAllModals(); return atFail(`tủ tầng 2 không có bonus leather_vest (loot: ${cached.map((s) => s.id).join(',') || 'trống'})`); }
  closeAllModals();
  // 6) Save/load giữ tầng: lưu rồi load lại qua đúng đường loadZone.
  autosaveTick();
  const sv = readSave();
  if (!sv) return atFail('autosaveTick xong mà không có save');
  if (Number(sv.floor) !== 1) return atFail(`save không giữ tầng: floor=${sv.floor} thay vì 1`);
  playerFloor = 0; interiorMgr.setFloor(0);
  await loadZone((sv.state as { zoneSlug: string }).zoneSlug, sv, false);
  enterPlayingPhase();
  await autotestFrames(3);
  if (playerFloor !== 1) return atFail(`load lại mà tầng ${playerFloor + 1} thay vì tầng 2 (save floor=1)`);
  if (Math.abs(playerGroup.position.y - 3.2) > 0.01) return atFail(`load lại mà y người chơi ${playerGroup.position.y} thay vì 3.2`);
  return atOk(`nhà ${maxFloors} tầng: [E] cầu thang lên tầng 2 (y=3.2, HUD Tầng 2/${maxFloors}), PgUp/PgDn đổi tầng, zombie tầng trệt không cắn được, tủ tầng 2 key :f1 + bonus leather_vest, save/load giữ tầng 2`);
}

/** loop12-A3: quần áo & giáp — mặc/tháo 4 slot, ấm/ướt, roll đỡ
 *  cắn thật bằng zombie sống, độ bền + vá, save/load giữ đồ mặc. */
async function autotestClothing(): Promise<AutotestOutcome> {
  await autotestFreshStart();
  // Dọn túi khởi đầu (5 kg) để đủ chỗ cho 7 món + đồ vá (chỉ
  // setup test, không đổi luật nặng túi của game).
  inventory = [];
  for (const id of ['moto_helmet', 'winter_beanie', 'winter_jacket', 'leather_jacket', 'hide_armor', 'work_gloves', 'military_boots', 'cloth', 'thread']) {
    if (!addItem(id, 1)) return atFail(`không thêm được '${id}' vào túi trống`);
  }
  // 1) Mặc 4 slot qua đúng hàm thật (toggleClothing).
  toggleClothing('moto_helmet');
  toggleClothing('winter_jacket');
  toggleClothing('work_gloves');
  toggleClothing('military_boots');
  if (clothingWorn.head?.id !== 'moto_helmet' || clothingWorn.torso?.id !== 'winter_jacket'
    || clothingWorn.hands?.id !== 'work_gloves' || clothingWorn.feet?.id !== 'military_boots') {
    return atFail(`mặc 4 slot mà trạng thái lệch: ${JSON.stringify(clothingWorn)}`);
  }
  if (clothingWarmBonusC(clothingWorn) !== 7) return atFail(`ấm cộng dồn phải là 1+4+1+1=7°C, đang ${clothingWarmBonusC(clothingWorn)}`);
  if (Math.abs(clothingWetBlock(clothingWorn) - 0.3) > 1e-9) return atFail(`chống ướt phải lấy max 0.3 (ủng), đang ${clothingWetBlock(clothingWorn)}`);
  // 2) Mặc món mới cùng slot thì món cũ về túi (không mất).
  toggleClothing('winter_beanie');
  const headId: string | undefined = clothingWorn.head?.id;
  if (headId !== 'winter_beanie' || countItem('moto_helmet') !== 1) return atFail('đội mũ len mà mũ bảo hiểm không về túi');
  toggleClothing('hide_armor');
  const torsoId: string | undefined = clothingWorn.torso?.id;
  if (torsoId !== 'hide_armor' || countItem('winter_jacket') !== 1) return atFail('mặc giáp da mà áo khoác đông không về túi');
  if (clothingWarmBonusC(clothingWorn) !== 6) return atFail(`đổi sang giáp da thì ấm phải là 2+2+1+1=6°C, đang ${clothingWarmBonusC(clothingWorn)}`);
  // 3) Roll đỡ thuần: rng 0 luôn đỡ (55%), rng 0.99 luôn trượt.
  if (!resolveClothingBlock(clothingWorn, 'torso', 'bite', () => 0).blocked) return atFail('giáp da 55% mà rng=0 vẫn không đỡ được');
  if (resolveClothingBlock(clothingWorn, 'torso', 'bite', () => 0.99).blocked) return atFail('giáp da 55% mà rng=0.99 vẫn đỡ được');
  // 4) Cắn thật bằng zombie sống, Math.random stub hằng 0.5:
  // applyZombieHit roll 0.5 → có vết thương (≥0.25), loại trầy
  // (0.5<0.6), vùng tay trái (0.5→armL), không Knox (0.5≥0.07);
  // roll đỡ tay → áo Thân 55% (0.5<0.55) → đỡ được, trừ 6 độ bền.
  const zb: Zombie3D = { x: player.x, z: player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
  zombies.push(zb);
  zombieIndex.insert(zombies.length - 1, zb.x, zb.z); // S3
  debugGod = false;
  debugFreezeZombies = false;
  const hpBefore = state.hp;
  const woundsBefore = med3d.wounds.length;
  const durBefore = clothingWorn.torso!.durability;
  const realRandom = Math.random;
  Math.random = () => 0.5;
  let blocked = false;
  try {
    const t0 = performance.now();
    while (performance.now() - t0 < 3000) {
      await autotestFrames(1);
      if ((clothingWorn.torso?.durability ?? durBefore) < durBefore) { blocked = true; break; }
      if (state.hp < hpBefore || med3d.wounds.length > woundsBefore) break;
    }
  } finally {
    Math.random = realRandom;
  }
  debugGod = true;
  debugFreezeZombies = true;
  const zi = zombies.indexOf(zb);
  if (zi >= 0) zombies.splice(zi, 1);
  if (!blocked) return atFail(`zombie cắn mà giáp không đỡ (máu ${hpBefore} → ${state.hp}, vết thương ${woundsBefore} → ${med3d.wounds.length})`);
  if (state.hp !== hpBefore) return atFail(`đỡ được mà vẫn mất máu ${hpBefore} → ${state.hp}`);
  if (med3d.wounds.length !== woundsBefore) return atFail('đỡ được mà vẫn có vết thương mới');
  if (med3d.knox) return atFail('đỡ được mà vẫn nhiễm Knox');
  if (clothingWorn.torso?.durability !== durBefore - 6) return atFail(`đỡ trầy phải trừ 6 độ bền (${durBefore} → ${durBefore - 6}), đang ${clothingWorn.torso?.durability}`);
  // 5) Vá thật: +35 (kẹp max 120), tốn 1 Vải + 1 Chỉ.
  repairClothing('torso');
  if (clothingWorn.torso?.durability !== 120) return atFail(`vá phải về 120 độ bền, đang ${clothingWorn.torso?.durability}`);
  if (countItem('cloth') !== 0 || countItem('thread') !== 0) return atFail('vá mà không trừ 1 Vải + 1 Chỉ');
  // 6) Save/load giữ đồ mặc: lưu rồi đọc lại field `clothing`.
  autosaveTick();
  const sv = readSave();
  if (!sv) return atFail('autosaveTick xong mà không có save');
  const savedClothing = sv.clothing as Record<string, { id: string; durability: number }> | undefined;
  if (savedClothing?.torso?.id !== 'hide_armor' || savedClothing?.torso?.durability !== 120) {
    return atFail(`save không giữ giáp da: ${JSON.stringify(savedClothing)}`);
  }
  const parsed = parseClothingSave(savedClothing);
  if (parsed.torso?.id !== 'hide_armor' || parsed.torso?.durability !== 120) return atFail('parseClothingSave(save.clothing) không round-trip được');
  // 7) Tháo hết + vẽ lại model không lỗi.
  toggleClothing('winter_beanie');
  toggleClothing('hide_armor');
  toggleClothing('work_gloves');
  toggleClothing('military_boots');
  if (clothingWorn.head || clothingWorn.torso || clothingWorn.hands || clothingWorn.feet) return atFail('tháo hết mà vẫn còn slot đang mặc');
  refreshPlayerClothing();
  return atOk('mặc 4 slot (ấm +7°C → +6°C khi đổi giáp), roll đỡ 55% thân/tay, zombie cắn thật bị giáp đỡ (không mất máu/vết thương/Knox, −6 độ bền), vá +35 tốn 1 Vải + 1 Chỉ, save giữ giáp da 120 độ bền');
}

const AUTOTESTS: Record<string, () => Promise<AutotestOutcome>> = {
  radio: autotestRadio,
  'e-priority': autotestEPriority,
  forage: autotestForage,
  bicycle: autotestBicycle,
  barter: autotestBarter,
  lootrespawn: autotestLootRespawn,
  trader: autotestTrader,
  supplydrop: autotestSupplyDrop,
  newgame: autotestNewGame,
  door: autotestDoor,
  dog: autotestDog,
  autosave: autotestAutosave,
  city: autotestCity,
  streets: autotestStreets,
  lights: autotestLights,
  stealth: autotestStealth,
  multifloor: autotestMultifloor,
  clothing: autotestClothing,
  pillar2: autotestPillar2,
  zombiepop: autotestZombiepop,
};

async function runAutotest(param: string): Promise<void> {
  const names = parseAutotestParam(`?autotest=${param}`);
  if (!names) return;
  const el = autotestResultEl();
  el.textContent = `🧪 AUTOTEST — ${names.join(', ')}\n(đang chạy, mỗi test bắt đầu bằng save mới…)\n`;
  console.log(`AUTOTEST start: ${names.join(', ')}`);
  const results: { name: string; ok: boolean }[] = [];
  for (const name of names) {
    const fn = AUTOTESTS[name];
    if (!fn) {
      autotestLog(name, false, 'không có test này');
      results.push({ name, ok: false });
      continue;
    }
    try {
      await autotestFreshStart();
      const r = await fn();
      autotestLog(name, r.ok, r.detail);
      results.push({ name, ok: r.ok });
    } catch (e) {
      autotestLog(name, false, `exception: ${e instanceof Error ? e.message : String(e)}`);
      results.push({ name, ok: false });
    } finally {
      autotestCleanup();
    }
  }
  const passed = results.filter((r) => r.ok).length;
  const line = `\n🏁 AUTOTEST xong: ${passed}/${results.length} PASS`;
  console.log(line);
  el.textContent += `${line}\n`;
}

if (DEBUG_MODE) debugBuildPanel();
// loop-autotest: ?debug=1&autotest=<tên|all> — tự chơi mới rồi chạy kịch bản kiểm.
if (DEBUG_MODE) {
  const atParam = new URLSearchParams(window.location.search).get('autotest');
  if (atParam !== null) setTimeout(() => { void runAutotest(atParam); }, 800);
}

// --- Boot: load Hồ Hoàng Cầu 3D backdrop behind Main Menu -------------------
// A v3 (or corrupt) save is discarded here, never loaded — the player
// starts fresh from the 3D launch, with the same notice wording as 2D.
const badSaveDiscarded = discardBadSave();
menuContinueBtn.style.display = readSave() ? 'block' : 'none';
if (badSaveDiscarded) showToast('Lưu cũ không tương thích với bản này nên đã xóa — chơi mới nhé.');
// loop10-autosave: tick định kỳ (giữ 20s từ launch — xem AUTOSAVE3D)
// + lưu ngay khi tab bị ẩn/đóng. Chrome/Firefox throttle setInterval
// ở tab nền xuống ~1 phút/lần nên chỉ trông vào interval thì đóng
// tab sau khi ẩn lâu sẽ mất cả phút chơi; visibilitychange chạy
// trước khi tab bị đóng/bỏ, còn beforeunload/pagehide là lưới cuối
// (ghi localStorage là đồng bộ nên kịp hoàn thành trước khi tab mất;
// không toast được lúc này nên chỉ cập nhật giờ trên HUD).
function autosaveTick(): void { saveGame(true); }
/** Lưu khi tab sắp mất — chỉ gọi khi tab đã ẩn (visibilitychange)
 *  hoặc đang đóng (beforeunload/pagehide); saveGame tự chặn khi
 *  không ở trạng thái playing / đã chết / đã thắng nên autosave
 *  không bao giờ hồi sinh save đã xóa. */
function autosaveOnTabHidden(): void { saveGame(true); }
setInterval(autosaveTick, AUTOSAVE3D.intervalMs);
document.addEventListener('visibilitychange', () => { if (document.hidden) autosaveOnTabHidden(); });
window.addEventListener('beforeunload', () => { autosaveOnTabHidden(); });
window.addEventListener('pagehide', () => { autosaveOnTabHidden(); });
loadZone('hoang-cau', null, false).then(() => animate());
