// Game Sinh Tồn Zombie — Hà Nội 2026 (3D WebGL F4map Engine).
// Exact 2D-parity game flow:
//   Main Menu -> Character Creation (Name + Occupation + Traits) -> Live 3D Survival
//   with Tutorial (0/6 — 5 bước 2D + bước 6 combat đợt 22), real weight-based Inventory [I], Container Looting modal [E],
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
import { buildCity3D, type City3DBuildResult } from './cityMesh';
import { FURN_LABEL_VI, Interior3DManager, buildingDisplayName, registerLootedPropsSave, registerSearchedFurnSave, type LootedPropsSaveHost, type SearchedFurnSaveHost } from './interior3d';
import {
  buildingFloorCount3D, clampFloor,
  containerKeyForFloor, floorOfContainerKey, floorY,
  registerStairInteracts, rollUpperFloorBonus, stairwellFor3D,
  type StairInteractHost,
} from './multifloor3d';
import { canChangeFloor, nearStairwell } from '../floors';
import { containerLootStatus, openContainerLoot, registerContainerInteracts, registerLootSave, stampContainerLooted, type ContainerInteractHost, type LootSaveHost } from './loot3d';
import { registerTrunkInteracts, TRUNKLOOT_REACH_M, trunkKeyForCar, trunkRngForKey, type TrunkInteractHost } from './trunkloot3d';
import { registerTrashInteracts, TRASHLOOT_REACH_M, trashKeyForBin, trashRngForKey, type TrashInteractHost } from './trashloot3d';
import { registerStallInteracts, STALLLOOT_REACH_M, stallKeyForStall, stallRngForKey, type StallInteractHost } from './stallloot3d';
import { INTERIOR_PROP_LOOT_REACH_M, interiorPropKey, isLootablePropKind, propItemId, propRngForKey, registerInteriorPropInteracts, type InteriorPropInteractHost, type NearestInteriorProp } from './interiorloot3d';
import {
  canDigAt3D, CROPS3D, growthStage3D, isMature3D, registerFarmInteracts,
  registerFarmSave, registerFishingInteracts, resolveFishing3D, tryFish3D, type FarmInteractHost, type FarmSaveHost, type FishingInteractHost, type Plot3D } from './farming3d';
import {
  registerSheetRopeInteracts, registerSheetRopeSave, type SheetRopeAttachment, type SheetRopeInteractHost, type SheetRopeSaveHost } from './sheetrope3d';
import {
  canPlaceTrapAt3D,
  registerForageInteracts, registerTrapInteracts, registerTrapSave, toxicMushroomEat3D, trapAnimalById3D,
  trapAnimalBonus3D, TRAP_KIND_NAME_3D,
  TRAPS3D, type ForageInteractHost, type Trap3D, type TrapInteractHost, type TrapSaveHost } from './forage3d';
import { projectZombieDots } from './mapDots';
import { projectDots } from './mapDots';
import { POI_MAP_MAX_DOTS, poisForMap } from './poimap3d';
import { nearestPoiKind } from './poiloot3d';
import { createBuildingIndex, type BuildingIndex } from './spatial3d';
import { Vehicle3DManager, VEHICLES3D, VEHICLE_PART_LABEL, attemptHotwire, bicycleMaxSpeed, bicycleMeasuredKmh, bicyclePedalDrainPerSec, bicycleRunOverZombie, BICYCLE3D, hotwireChance, isHeavilyDamaged, isVehicleDead, maxSpeedFor, needsHotwire, rechargeBattery, registerVehicleInteracts, registerVehicleSave, repairPart, replaceBattery, runOverZombie, stallRoll, startEngine, trunkAdd, trunkCapacityKg, trunkRemove, trunkWeight, wearTiresByDistance, type Vehicle3D, type VehicleInteractHost, type VehiclePart, type VehicleSaveHost } from './vehicles3d';
import { WorldEffects3D, registerLightningHourly, registerPortalInteracts, registerSkyHourly, type PortalInteractHost, type SkyHourlyHost } from './weather3d';
import { GENERATOR3D, generatorsForZone, registerGeneratorInteracts, registerGeneratorSave, siphonAmount, type GeneratorInteractHost, type GeneratorSaveHost, type PlacedGeneratorSave } from './generator3d';
import { blackoutDayForZone, blackoutToastText, gridOn, houseCenter, housePowered, maybeNotifyBlackout, mergePowerGridSave, poweredBuildingIds, registerPowerHourly, registerPowerSave, rollPowerGrid, type PowerGrid, type PowerHourlyHost, type PowerSaveHost } from './power3d';
import { advanceColdForSleep, COLD3D, coldEventToast, coldHudText, feelsLikeCForDay, freshCold3d, registerColdHourly, registerColdSave, staminaRegenMultForStage, type Cold3DState, type ColdHourlyHost, type ColdSaveHost } from './cold3d';
import { applyExerciseSession, carryBonusKgForStrength, EXERCISE3D, EXERCISES, exerciseBlocker, exerciseDef, freshExercise3d, isSore, meleeMultForStrength, registerExerciseSave, soreHudText, staminaMaxForFitness, type ExerciseId, type ExercisePlayer, type ExerciseSave, type ExerciseSaveHost } from './exercise3d';
import { FUEL3D, defaultTankFor, fuelStationsForZone, registerFuelInteracts, registerFuelSave, stationPowered, tankFor, type FuelInteractHost, type FuelSaveHost } from './fuel3d';
import { FIRE3D, applyDouse, fireCampfireWarnToast, fireHudText, fireMolotovToast, findHouseFire, isHouseBurnt, registerFireHourly, registerFireInteracts, registerFireSave, tryIgniteHouse, type FireHourlyHost, type FireInteractHost, type FireSaveHost, type HouseFire3D, type HouseFireStage } from './fire3d';
import { nearestTree, registerTreeFireHourly, registerTreeFireSave, resolveLightningStrike, treeFireHudText, tryIgniteTree, type LightningFireHost, type TreeFire3D, type TreeFireHourlyHost, type TreeFireSaveHost } from './lightningfire3d';
import { DSTREE_ENABLED } from './dstree3d';
import { DSANIMAL_ENABLED, createDsAnimalBlobMesh, createDsAnimalMesh, createDsZombieMeshes, dsZombieDirFor, hideDsAnimalBlobInstance, hideDsAnimalInstance, hideDsZombieInstance, setDsAnimalBlobInstance, setDsAnimalInstance, setDsZombieFlash, setDsZombieInstance, type DsZombieMeshes } from './dsanimal3d';
import { DSCAR_ENABLED, createDsCarBlobMesh, createDsCarMeshes, dsCarDirFor, hideDsCarBlobInstance, hideDsCarInstance, setDsCarBlobInstance, setDsCarInstance, type DsCarMeshes } from './dscar3d';
import { DSTRUCK_ENABLED, createDsTruckBlobMesh, createDsTruckMeshes, dsTruckBoxFor, dsTruckDirFor, hideDsTruckBlobInstance, hideDsTruckInstance, setDsTruckBlobInstance, setDsTruckInstance, type DsTruckBox, type DsTruckMeshes } from './dstruck3d';
import { DSMOTORBIKE_ENABLED, createDsMotorbikeBlobMesh, createDsMotorbikeMeshes, dsMotorbikeDirFor, hideDsMotorbikeBlobInstance, hideDsMotorbikeInstance, setDsMotorbikeBlobInstance, setDsMotorbikeInstance, type DsMotorbikeMeshes } from './dsmotorbike3d';
import { DSBICYCLE_ENABLED, createDsBicycleBlobMesh, createDsBicycleMeshes, dsBicycleDirFor, hideDsBicycleBlobInstance, hideDsBicycleInstance, setDsBicycleBlobInstance, setDsBicycleInstance, type DsBicycleMeshes } from './dsbicycle3d';
import { DCCHAR_ENABLED, createDcCharBlobMesh, createDcCharMesh, dcCharDirFor, dcCharFrameFor, setDcCharFrame, DC_CHAR_GROUND_Y } from './dcchar3d';
import { PARKED_CAR_MAX, PARKED_TRUCK_MAX } from './streetprops3d';
import { SHOP_MOTORBIKE_MAX } from './shopsigns3d';
import { createDstreeTreeFireGroup } from './dstreefire3d';
import { SKILLBOOKS3D, SKILLBOOK_SKILL_NAMES, applyReadingSession, freshSkillBooks3d, isSkillBookId, readingBlocker, registerSkillBooksSave, skillBookDef, skillBookProgressLabel, type SkillBooksSave, type SkillBooksSaveHost } from './skillbooks3d';
import { BOILWATER3D, registerBoilWaterInteracts, taintedDrinkPoison3D, type BoilWaterInteractHost } from './boilwater3d';
import { DRIED_EAT_3D, PRESERVE3D, canCraftDryingRack, canPlaceRackAt3D, newDryingRack3D, preserveHudText, rackCraftBlocker, rackListLine, rackSlotColor, registerPreserveHourly, registerPreserveInteracts, registerPreserveSave, saltedEat3D, type DryingRack3D, type PreserveHourlyHost, type PreserveInteractHost, type PreserveSaveHost } from './preserve3d';
// Đợt 6-herbal: thuốc thảo dược — chế từ cây hái (xem herbal3d.ts).
import { HERBAL3D, HERBAL_RECIPES, bumpHerbalRemediesCrafted, canCraftHerbalRecipe, getHerbalRemediesCrafted, herbalCraftBlocker, herbalRecipeById, registerHerbalSave, setHerbalRemediesCrafted, type HerbalSaveHost } from './herbal3d';
// feat-carparts (đợt 5): sửa xe bằng phụ tùng thật — tháo/lắp theo
// kỹ năng Cơ khí, có tỉ lệ hỏng phụ tùng khi tháo kém (xem
// carparts3d.ts); bình xăng nứt rò xăng theo giờ, phanh kém khó
// dừng, đèn hỏng tắt/mờ cụm đèn pha.
import {
  CARPARTS3D, PART_DEFS, installPart, ledgerPopBest, ledgerPush, ledgerSetOne,
  removeChance, removePart, brakeFactor, wearBrakesByDistance, registerCarPartsHourly,
  registerCarPartsSave, sanitizeLedger, isCarPartItem,
  type CarPart, type CarPartsHourlyHost, type CarPartsSaveHost, type PartCondLedger,
} from './carparts3d';import { BARRICADE3D, barricadeCheck, barricadesForZone, registerBarricadeSave, registerDoorInteracts, registerWallSave, registerWindowInteracts, wallsForZone, type BarricadeLive, type BarricadeSave, type BarricadeSaveHost, type HouseInteractHost, type PlacedWallSave, type WallSaveHost } from './build3d';
import { prepareBarricadeStoreForLoad, prepareGeneratorStoreForLoad, prepareWallStoreForLoad } from './newgame3d';
import {
  CAMPFIRE3D, COOKING_ITEMS, COOK_RECIPES_3D,
  burnCampfire3D, campfireHoursLeft3D, campfireLowFuelDue3D, campfireNoiseDue3D,
  canCook3D, nearestLitCampfire3D, newCampfire3D, noteAcquired3D, noteTaintedDish3D,
  pruneTaintedDishes3D, recipeNeedsText3D, registerCampfireInteracts, registerCookingSave, resolveVeg3D, SPOIL_DAYS_3D, SPOIL_STAGE_NAME, spoilStage3D, spoilSuffix3D, spoiledEat3D, taintedDishEat3D,
  worstIngredientStage3D, type Campfire3D, type CampfireInteractHost, type CookingSaveHost, type CookingSpoilMap, type SpoilStage,
  type TaintedDishMap3D } from './cooking3d';
import { interactPrompt, resolveInteract, type InteractCtx } from './interact3d';
import { runHourlyCallbacks, type HourlyCtx } from './clock3d';
import { assembleSave, registerSaveFragment, restoreSave, type CoreSaveHost, type SaveCtx } from './save3d';
import { createDeepSurvival, grantSkillXp, seasonForDay, tickDeepSurvival, xpForNextLevel, xpToReachLevel, type SkillKey } from './survival3d';
// loop9-hidecraft: công thức chế tạo từ da/gân/xương thú (pure module).
import { canCraftHideRecipe, findHideCraftRecipe, HIDE_CRAFT_RECIPES } from './hidecraft3d';
// S10a: túi đồ sống trong inventory3d.ts — main3d chỉ giữ 1 instance
// + host nối vào state (equipped/maxWeight/traits) và side effect
// (spoil/radio/quần áo) + 5 wrapper mỏng cùng tên cho call site cũ.
import { grantStarterKit, UNIVERSAL_START, Inventory3D, type InventoryHost, type InvStack } from './inventory3d';
// S10b: combat sống trong combat3d.ts — main3d chỉ giữ 1 instance
// `combat` + host nối vào state/zombie/inventory/render/sfx.
import { Combat3D, type CombatHost } from './combat3d';
// loop12-A3: quần áo & giáp chống cắn mặc theo slot (pure module) —
 // mở rộng mới của đợt này, không phải vanilla (xem clothing3d.ts).
import { CLOTHING3D, clothingSlotOf, clothingWarmBonusC, freshClothing, isClothingId, registerClothingSave, repairClothingItem, unwearClothing, wearClothing, wornPanelRows, CLOTHING_SLOT_NAME, type ClothingSaveHost, type ClothingSlot, type ClothingWorn } from './clothing3d';
// charlook: ngoại hình dân thường kiểu Zomboid (màu da/tóc/áo/quần
// chọn ở màn tạo nhân vật + vũ khí cận chiến đeo sau lưng).
import { APPEARANCE_DEFAULTS, APPEARANCE_LABELS, APPEARANCE_OPTIONS, pickBackWeaponId, registerAppearanceSave, type Appearance, type AppearanceSaveHost } from './charlook3d';
// loop10-feedback: text phản hồi chính xác cho nút chế / toast / cảnh báo nặng túi (pure module).
import { hideCraftBlocker, missingItemsBlocker, overweightAddText, shortBlocker } from './craftFeedback3d';
// loop7-seasonal: lịch game (ngày 1 = 1/1/2026) + mùa Hà Nội + Tết.
import { gameDateForDay, isHumidSeasonDay, isTetDay, seasonLabelForDay, SEASONAL3D, weekdayVi } from './seasonal3d';
import { absoluteGameMinutes, addWound3d, antibioticsActive, bandageWound, bandageWorstBleedingWound, BODY_PART_NAME3D, cureKnoxWithSerum, deserializeMedical3d, disinfectWorstWound, disinfectWound, freshMedical3d, isBleeding, isBandageDirty, isWoundInfected, knoxHoursLeft, knoxStage, KNOX_STAGE_NAME, removeBandage, serializeMedical3d, startAntibiotics, tickMedical3d, WOUND_NAME3D, woundSummary, type KnoxStage } from './medical3d';
// UI đợt 1 — health panel kiểu Zomboid: sơ đồ cơ thể + thanh trạng thái
// (pure module, mẫu herbal3d.ts); logic chữa trị vẫn ở medical3d.ts.
import { HEALTH_BODY_PARTS, healthBarDefs, knoxLine, PART_SEVERITY_CLASS, PART_SEVERITY_LABEL, partSeverity, worstSeverity, woundPartOf, woundPartUnknown, type HealthPartId } from './healthpanel3d';
// UI đợt 6 — health panel bấm được theo bộ phận + khử trùng vết
// thương bằng bông cồn (pure module, mẫu healthpanel3d.ts).
import { canDisinfect, selectionLabel, togglePartSelection, woundsForSelection, type HealthPartSelection } from './healthinteract3d';
// UI đợt 3 — tooltip món đồ kiểu Zomboid: ráp HTML từ dữ liệu đã có
// (pure module, mẫu moodles3d.ts); context sống lấy ở main3d.
import { buildItemTipHtml, type ItemTipInput } from './itemtip3d';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type GameSettings } from './settings3d';
import { bindKey, hotbarSlotForCode, isBindableCode, keyLabel, KEY_ACTIONS, type KeyAction, type Keymap } from './keybind3d';
import { keybindSearchMatch } from './keybindsearch3d';
// UI đợt 4 — tìm kiếm + lọc trong modal Chế tạo [C] / Nấu ăn [K]
// (pure module: chuẩn hoá tiếng Việt + bảng phân nhóm + hàm khớp).
import { COOK_CATS, CRAFT_CATS, CRAFT_SORTS, cookRecipeMatch, sortRecipeRows, type CraftSortId } from './craftsearch3d';
// UI đợt 5 — tốc độ thời gian kiểu Zomboid (timespeed3d.ts, pure).
import { clampTimeSpeed, nextTimeSpeed, type TimeSpeed, TIME_SPEED_DEFAULT } from './timespeed3d';
// UI đợt 6 — nhiều ô save + màn Load kiểu Zomboid (xem saveload3d.ts):
// ô 1 dùng đúng key save cũ, ô 2/3 là key cũ + hậu tố; format v5
// + save registry dùng chung, không bump version.
import {
  clampSaveSlot, mostRecentSlot, saveKeyForSlot, saveSlotMeta, SAVE_DIFF_LABEL, SAVE_SLOT_COUNT,
  type SaveSlotMeta,
} from './saveload3d';
// UI đợt 10 — xuất/nhập save + báo lỗi khi ghi save kiểu Zomboid
// (saveio3d.ts, pure): validate file nhập + tên file xuất + ô trống
// đầu tiên; phần đọc/ghi/tải file ở main3d.
import { firstEmptySlot, saveExportFileName, validateSaveFileText } from './saveio3d';
import { dashWarnings, motorKmh } from './cardash3d';
// UI đợt 7 — giới hạn cân container kiểu Zomboid (containercap3d.ts,
// pure): tủ/thùng/xác có sức chứa theo loại, như cốp xe đã có.
import { containerCapacityKg, containerFittingQty, containerWeight } from './containercap3d';
import { LivingWorld3D, registerBunkerInteracts, registerHelicopterHourly, registerWorldFlagsSave, type BunkerInteractHost, type HeliHourlyHost, type WorldFlagsSaveHost } from './world3d';
import {
  ANIMALS3D, ANIMAL_NAME_3D, animalsForZone,
  carcassesForZone, countAnimalsNear3D,
  registerAnimalSave, registerButcherInteracts, snapshotAnimalStore, snapshotCarcassStore,
  type AnimalCarcass3D, type AnimalKind3D, type AnimalSaveHost, type ButcherInteractHost, type PlacedAnimalSave, type PlacedCarcassSave } from './animals3d';
// loop10-dog: chó đồng hành thuần hóa bằng Thịt tươi (pure module).
import {
  DOG3D, dogBagAdd3D, dogBagRemove3D, dogBagWeightKg3D, fetchBagRoomKg3D, fetchBlockReason3D,
  feedDog3D, feedTamedDog3D, newDog3D, pickFetchItem3D, registerDogHourly, registerDogInteracts, registerDogSave, releaseDog3D,
  startFetch3D, tryFetchCommand3D,
  wildDogCountForZone,
  type DogFetchSource, type DogHourlyHost, type DogInteractHost, type DogSaveHost, type DogState,
} from './dog3d';
// Đợt 3 — mèo hoang thuần hóa (pure module, mẫu dog3d.ts).
import {
  CAT3D, feedCat3D, feedTamedCat3D, newCat3D, registerCatHourly, registerCatInteracts, registerCatSave,
  releaseCat3D, wildCatCountForZone,
  type CatHourlyHost, type CatInteractHost, type CatSaveHost, type CatState,
} from './cat3d';
import {
  CHICKEN3D, butcherChicken3D, canCraftChickenCoop, chickenCoopBlocker,
  collectEggs3D, coopChickenCount, feedChicken3D, feedCoop3D, feedTamedChicken3D,
  newChicken3D, newCoop3D, registerChickenHourly, registerChickenInteracts, registerChickenSave,
  releaseChicken3D, waterCoop3D, cleanCoop3D, wildChickenCountForZone,
  type ChickenHourlyHost, type ChickenInteractHost, type ChickenSaveHost, type ChickenState3D,
  type CoopInteractHost, type CoopState3D,
} from './chicken3d';
// Đợt 6 — đánh dấu bản đồ: marker do người chơi đặt trên map [M]
// (pure module, mẫu chicken3d.ts).
import {
  MAPMARK3D, MAPMARK_KINDS, addMapMark3D, compassFor3D, compassTarget3D,
  cycleTarget3D, defaultMarkName3D, deleteMapMark3D, marksInZone3D, newMapMark3D,
  registerMapMarkSave, renameMapMark3D, sanitizeMarkName3D, setMarkKind3D,
  type MapMark3D, type MapMarkKind, type MapMarkSaveHost,
} from './mapmark3d';
// feat-traps2 (đợt 6): bẫy phòng thủ — hố gai + hàng rào điện quanh
// căn cứ (xem traps23d.ts); zombie dính hố mất 15 máu + 25% kẹt
// 1 giờ game, rào giật 25 máu + choáng 3 giây khi có điện.
import {
  TRAPS2, canCraftElectricFence, canCraftSpikePit, canPlaceFenceAt3D, canPlaceSpikePitAt3D,
  electricFenceCraftBlocker, fenceListLine, fencePoweredAt, fencesHere, isZombieHeld,
  newElectricFence3D, newSpikePit3D, pitListLine, pitsHere, registerTraps2Interacts,
  registerTraps2Save, spikePitCraftBlocker, tickTrapsFrame,
  type ElectricFence3D, type SpikePit3D, type Traps2InteractHost, type Traps2SaveHost,
} from './traps23d';
// UI đợt 1 — moodles kiểu Zomboid (xem moodles3d.ts): ô vuông
// icon-only + tooltip, mức độ từng trạng thái.
// UI đợt 8 — cảnh báo HP thấp kéo dài (xem lowhp3d.ts): moodle
// low-hp + thanh Máu đỏ đậm + vignette duy trì khi HP < 25.
import { isLowHp, lowHpVignetteOpacity } from './lowhp3d';
// UI đợt 11 — màu thanh Đói/Khát/Mệt đổi theo ngưỡng (xem barcolors3d.ts).
import { fatigueBarSev, foodBarSev, waterBarSev, type BarSev } from './barcolors3d';
// UI đợt 12 — tách thanh Thể lực / Mệt mỏi (xem stambar3d.ts).
import { staminaBarSev } from './stambar3d';
// UI đợt 13 — chip môi trường màn hẹp (xem hudenv3d.ts).
import { envAlertChips } from './hudenv3d';
import { graphicsPixelRatioCap, graphicsShadowsEnabled, sanitizeGraphicsQuality } from './graphics3d';
// UI đợt 9: overload — moodle Quá tải + phạt tốc độ khi mang nặng.
import { overloadSev, overloadSpeedMult, OVERLOAD_BAD_RATIO, OVERLOAD_WARN_RATIO } from './overload3d';
// UI đợt 10 — xpfb: floating +XP khi đánh nhau (gộp dồn, bay lên + mờ sau 1,5s).
import { isXpFloatSkill, pushXpFloat, xpFloatFrame, xpFloatText, XPFB_LIFETIME_MS, type XpFloatSkill, type XpFloatState } from './xpfb3d';
import {
  fatigueSev, hungerSev, knoxSev, MOODLE_SEV_LABEL, MOODLE_SEV_RANK,
  moodleCellHtml, moodleMoreLabel, moodleRowsForViewport,
  moodleShownMax, moodleVisibleMax, poisonSev, thirstSev,
  type MoodleCellDef, type MoodleSev,
} from './moodles3d';
// UI đợt 9 — chip thú đồng hành trên HUD kiểu Zomboid (xem
// petchips3d.ts): 1 chip/thú đã thuần, vàng khi đói < 30, đỏ khi
// đói < 15 / bệnh / thương nặng; bấm chip mở đúng modal thú.
import { buildPetChips, petChipHtml, type PetChipInput } from './petchips3d';
// UI đợt 3 — menu chuột phải kiểu Zomboid (xem ctxmenu3d.ts): 1 div
// #ctx-menu chung cho world + hàng túi/loot, kẹp trong viewport.
import {
  buildWorldCtxItems, clampCtxMenu, ctxMenuHtml, inspectItemText,
  inspectWorldText, rowButtonToCtxItem,
  type CtxMenuItem,
} from './ctxmenu3d';
// UI đợt 5 — hotbar [1–5] kiểu Zomboid (xem hotbar3d.ts): 5 ô nhanh
// vũ khí/đồ ăn/thuốc, gán qua menu chuột phải trong túi, phím 1–5
// hoặc bấm ô để dùng ngay, lưu save qua fragment 'hotbar'.
import {
  HOTBAR_SIZE, assignHotbarSlot as assignHotbarSlotPure, clearHotbarSlot as clearHotbarSlotPure,
  emptyHotbar, hotbarAmmoLabel, hotbarSlotOf, isHotbarAssignableKind, pruneHotbar, registerHotbarSave,
  unassignHotbarItem as unassignHotbarItemPure,
  type HotbarSaveHost, type HotbarSlots,
} from './hotbar3d';
// UI đợt 5 — inventory polish kiểu Zomboid (xem invpolish3d.ts):
// sort 2 pane, lấy/cất theo số lượng, favorite (star), modal loot
// [E] thống nhất với pane [I] (tìm kiếm + tab lọc + cân từng món).
import {
  INV_SORTS, compareInvStacks, registerInvpolishSave, sanitizeFavorites,
  sortInvStacks, splitQty, toggleFavoriteIn,
  type InvSortId, type InvpolishSaveHost,
} from './invpolish3d';
// UI đợt 8 — lọc "chỉ hiện chế được" + favorite công thức + XP preview
// trong modal Chế tạo [C] (xem craftfilter3d.ts).
import {
  craftXpLabel, filterCraftRecipes, registerCraftfilterSave,
  sanitizeRecipeFavorites, sortCraftRecipesFavFirst, toggleRecipeFavorite,
  KNOWN_CRAFT_RECIPE_IDS,
  type CraftFilterRow, type CraftfilterSaveHost, type CraftXpSkill,
} from './craftfilter3d';
// UI đợt 8 — thời gian chơi thực + nút "Chơi lại ngay" (replay).
import {
  formatPlaytimeVi, getPlaytimeSec, registerPlaytimeSave, resetPlaytime,
  setPlaytimeSec, tickPlaytime,
  type PlaytimeSaveHost,
} from './playtime3d';
// UI đợt 9 — kéo-thả đồ giữa 2 pane inventory [I] kiểu Zomboid
// (xem dragdrop3d.ts): đích thả hợp lệ, text ghost, nguồn kéo.
// UI đợt 11 — thả stack >= 2 thì hỏi số lượng (dragqty): 1 / một
// nửa / tất cả, popup tại điểm thả.
import {
  DRAG_START_DIST_PX, dragGhostText, dragNeedsQtyChoice, dragQtyOptions, dragSourceFromLootRow,
  dragSourceFromPlayerRow, resolveDragDrop,
  type DragDropAction, type DragPane, type DragSource,
} from './dragdrop3d';
import { Coop3DManager, initMobileTouch3D } from './mobileAndCoop3d';
import { ambienceState, playBark, playCluck, playGunshot, playHitThud, playHurt, playJamClick, playLootChime, playMeleeSwing, playMeow, setAmbientEnabled, setAmbientVolume, setMusicEnabled, setMusicVolume, setSfxMuted, setSfxVolume, tickAmbience } from './sfx3d';
import { AMBIENCE3D } from './ambience3d';
import { MOON_SIZE, moonPosition, starPositions, trafficLightPhase, type TrafficPhase } from './streetlife3d';
import { NOISE_RADIUS_3D, ZAI, ZombieAi3D, segmentCrossesBlocked, type AiEvent, type AiWorld } from './zombieAi3d';
import { createSpatialIndex, type SpatialIndex } from './spatial3d';
import {
  RENDER_HIDE_DIST_SQ, ZOMBIE_SLOTS,
  initZombiePop, noteKill, registerZombiePopHourly, registerZombiePopSave,
  type PopKind, type ZombiePop, type ZombiePopHourlyHost, type ZombiePopSaveHost,
} from './zombiePop3d';
import { ZombieSim3D, type ZombieSimHost, type ZombieStepFrame } from './zombieSim3d';
import type { Sim } from './sim3d';
import { WorldSim, type WorldSimHost } from './worldSim3d';
import {
  RADIO3D, RADIO_ITEMS, buildForecast, filterRadioLogEntries, freshRadio3d, nearestHerd,
  RADIO_FILTER_ORDER, RADIO_KIND_LABEL, registerPoliceRadioInteracts, registerRadioHourly, registerRadioSave,
  type Forecast3D, type PoliceRadioInteractHost, type PoliceRadioSpot, type RadioHourlyHost, type RadioLogFilter, type RadioSaveHost,
} from './radio3d';
import {
  ammoToLoad, freshGunMag, fullGunMag, registerReloadSave, RELOAD_XP, startReload, tickReload, UNJAM_XP,
  type GunMagState, type ReloadState,
} from './reload3d';
import {
  BARTER3D, barterUnitValue, barterVerdict,
  executeBarter3D, freshNpcBarter3D, isNpcRefusing, maybeUnlockRare3D,
  noteQuestCompleted, noteQuestExpired, npcBarterRoleForIndex, registerNpcBarterSave, registerNpcInteracts,
  REP3D, REP_QUEST_BONUS, repPriceFactor, repQuestBonusEligible, repTierForTrust, shouldRepRescue,
  type BarterStack, type NpcBarterSaveHost, type NpcBarterState, type NpcInteractHost,
} from './barter3d';
import {
  TRADER_ACCEPTED_PAYMENT, TRADER_ITEMS, TRADER_SPOTS,
  applyTradeToStock, checkTrade, ensureTraderForDay,
  freshTrader3d, registerTraderInteracts, registerTraderSave, resolveTraderAnchor, traderValue,
  type TraderAnchor, type TraderInteractHost, type TraderSaveHost, type TraderState3D, type TradeLine,
} from './trader3d';
import {
  SUPPLYDROP3D, SUPPLYDROP_ITEMS, cratesForZone, dropAreaName,
  nearestUnopenedCrate, newSupplyDropCrate,
  openSupplyDrop, pickSupplyDropSpot, registerSupplyCrateInteracts, registerSupplyDropSave, unopenedCountForZone,
  type SupplyCrateInteractHost, type SupplyDropCrate, type SupplyDropSaveHost,
} from './supplydrop3d';
// loop12-pillar2: loot xác zombie + báo động nhà + leo cửa sổ / mảnh
// kính vỡ — module thuần (xem pillar2_3d.ts, header ghi rõ chỗ nào là
// thiết kế mới không phải vanilla).
import {
  ALARM3D, CORPSE3D, advanceGameClock,
  alarmShouldReEmit, corpseAgeDays, corpseLootForAge, corpseRoleLabel3D, corpsesForZone, houseHasAlarm,
  isCorpseExpired,
  purgeExpiredCorpses, registerAlarmInteracts,
  registerCorpseInteracts, registerPillar2Save, ringingAlarmForHouse,
  rollCorpseLoot, rollZombieRole,
  type AlarmInteractHost, type AlarmSaveHost, type Corpse3D, type CorpseInteractHost, type CorpseSaveHost, type HouseAlarm3D } from './pillar2_3d';
import {
  QUEST3D, checkQuestDelivery, completeQuest,
  ensureQuestForDay, freshRadioQuest3d, markQuestBroadcast,
  pendingQuestBroadcast, questGiverName, questSpotLabel,
  registerQuestInteracts, registerQuestSave, resolveQuestAnchor,
  type QuestAnchor, type QuestInteractHost, type QuestSaveHost, type RadioQuestState3D,
} from './radioquest3d';
// Đợt 3 loop3-survivor: đài người sống sót "Nhóm Cầu Giấy" — phát
// sóng 09:00/15:00/21:00, rao đổi đồ + điểm hẹn đổi đồ trong ngày
// (survivor3d.ts): nghe đài lần đầu/ngày +5 XP Sinh tồn, đổi đồ
// xong thì danh tiếng với NPC +5 (cùng hàm nhiệm vụ radio).
import {
  checkSurvivorTrade, freshSurvivor3d, registerSurvivorHourly,
  registerSurvivorInteracts, registerSurvivorSave, resolveSurvivorAnchor,
  rollSurvivorMeetup, survivorContactName, survivorMeetupToday,
  type SurvivorAnchor, type SurvivorHourlyHost, type SurvivorInteractHost,
  type SurvivorSaveHost, type SurvivorState3D,
} from './survivor3d';
// Đợt 4 — chợ phiên cuối tuần ở Hồ Gươm (market3d.ts): thứ Bảy +
// Chủ nhật 07:00–17:00 ở Chợ Đêm Hàng Đào – Đồng Xuân (Phố Cổ),
// bán đồ Hà Nội + đồ hiếm rẻ hơn thương nhân 10%, mặt hàng chỉ
// chợ mới có + nhiệm vụ chợ 1 lần/tuần (đổi đồ cho Bà Hai).
import {
  MARKET_SPOT, checkMarketQuest, checkMarketTrade, ensureMarketForWeek,
  freshMarket3d, isMarketOpen, marketForecastLine,
  marketValue, registerMarketHourly, registerMarketInteracts,
  registerMarketSave, resolveMarketAnchor, rollMarketQuest,
  weekKeyForDay,
  type MarketAnchor, type MarketHourlyHost, type MarketInteractHost,
  type MarketSaveHost, type MarketState3D,
} from './market3d';
// Đợt 5 — chợ đen ban đêm ở Ga Hà Nội (blackmarket3d.ts): 22:00–
// 04:00 ở bãi xe sau Ga Hà Nội, bán đồ hiếm/cấm giá đắt gấp rưỡi,
// có súng nguyên khẩu độc quyền, ~40% đêm có kẻ chặn đường đòi đồ,
// mỗi giờ chợ mở phát nhịp ồn kéo zombie tới.
import {
  BLACKMARKET_SPOT, BLACKMARKET3D, ambushNight, blackMarketValue,
  checkBlackMarketTrade, ensureBlackMarketForNight, freshBlackMarket3d,
  isBlackMarketOpen, nightKeyForHour, registerBlackMarketHourly,
  registerBlackMarketInteracts, registerBlackMarketSave,
  resolveBlackMarketAnchor, shakedownDemand,
  type BlackMarketAnchor, type BlackMarketHourlyHost,
  type BlackMarketInteractHost, type BlackMarketSaveHost,
  type BlackMarketState3D,
} from './blackmarket3d';
// loop9-escape: chiến dịch thoát khỏi Hà Nội — "Chuyến bay cuối
// cùng" (escape3d.ts): nghe đài liên lạc đoàn cứu hộ (ngày 5) ->
// gom hành trang -> bàn giao ở Sân ga Hà Nội -> lên trực thăng
// trong khung 14:00–15:00 ngày bay (8, 11, 14...) -> màn hình thắng.
import {
  ESCAPE_CHECKLIST,
  checkBoarding, checkHandIn,
  completeBoarding, completeHandIn,
  ensureEscapeForDay, escapeHudLines,
  freshEscape3d,
  nextFlightDay, registerEscapeHourly, registerEscapeInteracts, registerEscapeSave, resolveEscapeAnchor,
  type EscapeAnchor, type EscapeHourlyHost, type EscapeInteractHost, type EscapeSaveHost, type EscapeState3D,
} from './escape3d';
// loop-autotest: bộ tự kiểm trong game (?debug=1&autotest=...) — chỉ
// lấy helper thuần (tên test, tính mốc phát sóng, format dòng kết quả);
// phần lái game nằm trong chính file này (cần hàm nội bộ).
// UI đợt 4 — nhật ký nhiệm vụ [J] (questlog3d.ts): gom nhiệm vụ radio
// + điểm hẹn người sống sót + nhiệm vụ chợ Bà Hai + chiến dịch thoát
// vào 1 modal; chỉ đọc state đã có, không đổi logic nhiệm vụ nào.
import { buildQuestLogEntries, filterQuestLogEntries, QUEST_FILTER_LABEL, QUEST_FILTER_ORDER, QUEST_STATUS_CLASS, QUEST_STATUS_LABEL, type QuestLogEntry, type QuestLogFilter } from './questlog3d';
// UI đợt 8 — toast giới hạn số lượng + nhật ký thông báo (toastlog3d.ts):
// cap 5 toast, phân loại nghiêm trọng, log ~30 mục kèm ngày/giờ game.
import {
  classifyToast, filterToastLogEntries, formatToastLogStamp, pushToastLog, toastLifetimeMs,
  TOAST_FADE_OUT_MS, TOAST_FILTER_ORDER, TOAST_LEVEL_CLASS, TOAST_LEVEL_LABEL, TOAST_LOW_HP_BELOW,
  TOAST_LOW_HP_RESET_AT, TOAST_MAX_VISIBLE,
  type ToastLevel, type ToastLogEntry, type ToastLogFilter,
} from './toastlog3d';
// UI đợt 10 — onboarding theo ngữ cảnh (onboard3d.ts): gợi ý 1 câu
// lần đầu gặp 10 tính năng, qua toast mức 'hint' + nhật ký [J].
import {
  countWithinRadius, isHorde, isHintShown, markHintShown, ONBOARD_ANIMAL_RADIUS_M,
  ONBOARD_CHECK_THROTTLE_MS, ONBOARD_GENERATOR_RADIUS_M,
  ONBOARD_HORDE_RADIUS_M, ONBOARD_MARKET_RADIUS_M,
  ONBOARD_VEHICLE_RADIUS_M, onboardHintText, registerOnboardSave, shouldShowHint, withinRadius,
  type OnboardHintId, type OnboardSaveHost,
} from './onboard3d';
import { Autotest3D, minutesToNextBroadcastSlot, type AutotestHost } from './autotest3d';
import { Debug3D, debugFlags, type DebugHost } from './debug3d';
// Pillar A1 (phase 2): lén lút + rig số liệu — module thuần
// (stealth3d.ts); mesh rig + zombie 3 phần + phím [Ctrl] ở dưới.
import { moveSpeed3d, STEALTH3D } from './stealth3d';
// Đợt 16 — XP di chuyển sống thật (movexp3d.ts): Lén lút / Chạy
// nhanh / Bước nhẹ tích lũy theo thời gian di chuyển (xem animate).
import { freshMoveXp, MOVEXP3D, tickMoveXp } from './movexp3d';
import {
  ALARM_HOUR_MAX as SLEEP_ALARM_MAX, ALARM_HOUR_MIN as SLEEP_ALARM_MIN,
} from './alarm3d';
import {
  alarmWarning3D, freshSleepSave3D, nightmareChance3D, registerSleepSave, resolveSleep3D, sleepRestoreFor3D,
  SLEEP_BED_REACH_M, SLEEP_HOURS_3D, SLEEP_HOUSE_GATE_M, SLEEP_VEHICLE_GATE_M,
  SLEEP_VEHICLE_REACH_M, SLEEP_WOKEN_RADIUS_M, SLEEP_DRUNK_WINDOW_MIN,
  SLEEP_SORE_FATIGUE, SLEEP_SPOT3D,
  type SleepSave3D, type SleepSaveHost, type SleepSpot3D,
} from './sleep3d';
// Đợt 15 — hoảng loạn kiểu Zomboid (panic3d.ts): state 0–100, moodle
// 4 mức, phạt cận chiến/bắn, thuốc chẹn beta, ác mộng theo panic thật.
import {
  clampPanic, freshPanicSave3D, PANIC3D, panicAfterAlcohol,
  panicAfterBeta, panicAfterSelfTreatment, panicAfterSleep, panicAfterWounded,
  panicAimMult, panicCritical, panicIconForLevel, panicLevelNameVi, panicLevelOf, panicMeleeMult,
  panicSev, panicTickPerMin, registerPanicSave,
  type PanicSave3D, type PanicSaveHost,
} from './panic3d';
// Đợt 16 — chỉ số cảm xúc kiểu Zomboid (moodstats3d.ts): Buồn bã /
// Chán / Stress 0–100, moodle 4 mức, phạt XP/hồi máu/bắn, thuốc chống
// trầm cảm xả Buồn bã thật, đọc sách/báo + nghe radio + xem TV giảm
// chán/buồn, [E] xem TV khi có điện.
import {
  clampMood, freshMoodStatsSave3D, MOODSTATS3D, moodAfterAlcohol,
  moodAfterAntidepressant, moodAfterCigarette, moodAfterPress,
  moodAfterReading, moodAfterSleep, moodCritical, moodIconForLevel, moodLevelNameVi,
  moodLevelOf, moodSev, moodTickPerMin, registerMoodStatsSave,
  registerTvInteracts, stressAimMult, tvShowForHour,
  unhappyHealMult, unhappyXpMult,
  type MoodStatsSave3D, type MoodStatsSaveHost, type TvInteractHost,
  type TvSession,
} from './moodstats3d';
// Đợt 17 — mô hình calo / cân nặng kiểu Zomboid (calories3d.ts):
// calo từng món, cân nặng khởi đầu theo trait, đốt theo phút game
// + chốt sổ cuối ngày, phạt chạy/thể lực (quá cân) và cận chiến/
// hồi máu (quá gầy), moodle Thừa cân/Gầy.
import {
  CALORIES3D, caloriesAfterEat, caloriesForEat, dailyNeedKcal,
  foodDrainMultForTraits, freshCaloriesSave3D, registerCaloriesSave,
  startWeightKgForTraits, tickCaloriesPerMin, weightHealMult,
  weightSev, weightSpeedMult, weightStaminaMult, weightStatusText,
  weightStrengthMult,
  type CalorieSave3D, type CaloriesSaveHost,
} from './calories3d';
import {
  CARSLEEP3D, carSleepBlocker, hasCarBlanket3D, rollCarBangHour3D,
} from './carsleep3d';
import {
  STORM3D, freshSiege3d,
  registerSiegeHourly, registerSiegeSave,
  siegeNightOngoing,
  siegeWillHappen,
  stormWillHappen,
  type SiegeHourlyHost, type SiegeSaveHost, type SiegeState3D,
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
  /** Đợt 15 — băng đạn (reload3d.ts): có 3 field này = súng nạp đạn
   *  qua băng (port từ src/items.ts 2D: lục 15 viên/2,0s/wear 0,4;
   *  săn 6 viên/2,8s/wear 0,6); không có = bắn trừ thẳng túi (cung). */
  magSize?: number;
  reloadTime?: number;
  wearPerShot?: number;
}

const ITEMS: Record<string, ItemDef> = {
  bat: { id: 'bat', name: '🏏 Gậy bóng chày', weight: 1.5, kind: 'weapon', desc: 'Cận chiến cân bằng (32 DMG)', dmg: 32, range: 3.1, cd: 0.44, melee: true, noise: 8 },
  axe: { id: 'axe', name: '🪓 Rìu cứu hỏa', weight: 2.6, kind: 'weapon', desc: 'Sát thương cao, quét rộng (55 DMG)', dmg: 55, range: 3.6, cd: 0.62, melee: true, noise: 10 },
  pistol: { id: 'pistol', name: '🔫 Súng lục 9mm', weight: 1.2, kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', dmg: 44, range: 34, cd: 0.28, melee: false, ammoId: 'ammo9', pellets: 1, spread: 0.04, noise: 48, magSize: 15, reloadTime: 2.0, wearPerShot: 0.4 },
  shotgun: { id: 'shotgun', name: '💥 Súng Shotgun', weight: 3.2, kind: 'weapon', desc: 'Bắn 5 viên tỏa cực mạnh (dùng Đạn Shotgun)', dmg: 34, range: 22, cd: 0.78, melee: false, ammoId: 'shells', pellets: 5, spread: 0.22, noise: 72, magSize: 6, reloadTime: 2.8, wearPerShot: 0.6 },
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
  // Đợt 5-chicken: nuôi gà lấy trứng — trứng ăn sống/luộc được,
  // gà sống mua/thuần rồi thả nuôi, chuồng chế [C] rồi đặt [E].
  egg: { id: 'egg', name: '🥚 Trứng gà', weight: 0.06, kind: 'food', desc: 'Trứng gà tươi — ăn sống +12 Đói, luộc [K] thành Trứng luộc +25 Đói; hỏng sau 7 ngày' },
  boiled_egg: { id: 'boiled_egg', name: '🥚 Trứng luộc', weight: 0.06, kind: 'food', desc: 'Trứng luộc chín — +25 Đói, +3 Máu; hỏng sau 3 ngày' },
  live_chicken: { id: 'live_chicken', name: '🐔 Gà sống', weight: 2.0, kind: 'mat', desc: 'Gà sống — dùng trong túi [I] để thả nuôi thành gà thuần (cần chuồng để gà mái đẻ trứng)' },
  chicken_coop: { id: 'chicken_coop', name: '🛖 Chuồng gà', weight: 4.0, kind: 'mat', desc: 'Chuồng gà đã chế — đặt ngoài trời [E] để nuôi gà mái đẻ trứng (tối đa 6 gà/chuồng)' },
  // Đợt 6-traps2: bẫy phòng thủ quanh căn cứ — hố gai (rẻ, thụ động)
  // + hàng rào điện (đắt, cần điện mới giật). Bẫy chỉ hại zombie.
  spike_pit: { id: 'spike_pit', name: '🕳️ Hố gai', weight: 3.0, kind: 'mat', desc: 'Hố gai đã chế — đặt ngoài trời [E] (tối đa 6 hố): zombie bước qua mất 15 máu, 25% kẹt chân 1 giờ; hố mòn dần, 5 lần dính thì vỡ' },
  electric_fence: { id: 'electric_fence', name: '⚡ Hàng rào điện', weight: 5.0, kind: 'mat', desc: 'Hàng rào điện đã chế — đặt ngoài trời [E]: zombie chạm vào mất 25 máu + choáng 3 giây, chỉ giật khi có điện (lưới hoặc máy phát trong 22m), mỗi lần giật tốn 1 xăng máy phát' },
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
  // clothing3d.ts) — mặc trong túi [I], đỡ cắn theo vùng, giữ ấm,
  // có độ bền + vá được. Giáp da thú CHỈ chế được [C]
  // (2 Da hươu + 2 Gân thú + 1 Chỉ), không lục ra.
  moto_helmet: { id: 'moto_helmet', name: '🪖 Mũ bảo hiểm', weight: 1.0, kind: 'mat', desc: 'Mặc (Đầu): đỡ cắn 15% mọi vùng, ấm +1°C' },
  winter_beanie: { id: 'winter_beanie', name: '🧶 Mũ len', weight: 0.1, kind: 'mat', desc: 'Mặc (Đầu): ấm +2°C' },
  winter_jacket: { id: 'winter_jacket', name: '🧥 Áo khoác đông', weight: 1.2, kind: 'mat', desc: 'Mặc (Thân): đỡ cắn 25% thân/tay, ấm +4°C' },
  leather_jacket: { id: 'leather_jacket', name: '🧥 Áo khoác da', weight: 1.5, kind: 'mat', desc: 'Mặc (Thân): đỡ cắn 35% thân/tay, ấm +2°C' },
  hide_armor: { id: 'hide_armor', name: '🛡️ Giáp da thú', weight: 2.0, kind: 'mat', desc: 'Mặc (Thân): đỡ cắn 55% thân/tay, ấm +2°C — chỉ chế được [C]' },
  // Dây thừng ga (sheet rope B42): chế [C] từ 1 Vải, gắn cửa sổ tầng
  // trên để leo lên/xuống (xem sheetrope3d.ts) — 1 dây/tầng.
  sheet_rope: { id: 'sheet_rope', name: '🧶 Dây thừng ga', weight: 0.5, kind: 'mat', desc: 'Dây thừng buộc từ vải — gắn vào cửa sổ tầng trên để leo lên/xuống [E] (1 dây/tầng, cần Búa + 1 Đinh)' },
  work_gloves: { id: 'work_gloves', name: '🧤 Găng tay lao động', weight: 0.2, kind: 'mat', desc: 'Mặc (Tay): đỡ cắn 20% tay (khi không mặc áo), ấm +1°C' },
  military_boots: { id: 'military_boots', name: '🥾 Ủng quân đội', weight: 1.0, kind: 'mat', desc: 'Mặc (Chân): đỡ cắn 30% chân, ấm +1°C' },
  cabbage: { id: 'cabbage', name: '🥬 Bắp cải', weight: 0.4, kind: 'food', desc: '+30 Đói, +4 Máu' },
  carrot: { id: 'carrot', name: '🥕 Cà rốt', weight: 0.3, kind: 'food', desc: '+30 Đói, +4 Máu' },
  potato: { id: 'potato', name: '🥔 Khoai tây', weight: 0.4, kind: 'food', desc: '+30 Đói, +4 Máu' },
  tomato: { id: 'tomato', name: '🍅 Cà chua', weight: 0.3, kind: 'food', desc: '+30 Đói, +4 Máu' },
  water_bottle: { id: 'water_bottle', name: '💧 Chai nước suối', weight: 0.5, kind: 'water', desc: '+45 Khát, +25 Thể lực' },
  // Đợt 4-boilwater: chai nước bẩn (múc từ hồ) — uống
  // sống 50% ngộ độc +30 (xem boilwater3d.ts); đun sôi ở lửa
  // trại/bếp [K] thành chai nước suối sạch.
  dirty_water: { id: 'dirty_water', name: '💧 Nước bẩn', weight: 0.5, kind: 'water', desc: 'Uống sống 50% ngộ độc — đun sôi ở lửa trại/bếp [K] mới an toàn' },
  bandage: { id: 'bandage', name: '🩹 Băng gạc', weight: 0.15, kind: 'med', desc: 'Cầm máu & hồi Máu' },
  // UI đợt 6 — bông cồn khử trùng vết thương (lành nhanh ×1,5): loot
  // tủ thuốc nhà dân + thùng tiếp tế, barter được; y tá không khởi
  // đầu với cồn (chỉ bác sĩ/y tá có băng + kháng sinh sẵn).
  alcohol: { id: 'alcohol', name: '🧴 Bông cồn', weight: 0.1, kind: 'med', desc: 'Khử trùng vết thương — lành nhanh ×1,5' },
  antibiotic: { id: 'antibiotic', name: '💊 Thuốc kháng sinh', weight: 0.1, kind: 'med', desc: 'Chữa nhiễm trùng vết thương, làm chậm Knox 12h, chữa viêm phổi' },
  // Đợt 15 — panic: 3 thuốc tâm thần từng chỉ có ở catalog 2D cũ
  // (src/items.ts) nay có thật trong 3D — chẹn beta xả hoảng loạn,
  // thuốc ngủ gây buồn ngủ, chống trầm cảm bớt căng thẳng (xem nhánh
  // 'med' trong useInventoryItem + loot tủ thuốc ở loot3d.ts).
  betablockers: { id: 'betablockers', name: '💊 Thuốc chẹn beta', weight: 0.2, kind: 'med', desc: 'Giảm hoảng loạn −20 ngay + xả dần 4 giờ (uống khi hoảng loạn)' },
  sleeping_pills: { id: 'sleeping_pills', name: '💊 Thuốc ngủ', weight: 0.2, kind: 'med', desc: 'Gây buồn ngủ (+35 Mệt) — uống trước khi ngủ' },
  antidepressants: { id: 'antidepressants', name: '💊 Thuốc chống trầm cảm', weight: 0.2, kind: 'med', desc: 'Giảm Buồn bã −25 ngay (vanilla: chống trầm cảm xả Unhappy)' },
  // Đợt 16 — moodstats: báo + tạp chí đọc giải trí (không cho XP kỹ
  // năng như sách): Chán −15, Buồn bã −10, tốn 1 tờ; loot ở tủ/kệ
  // nhà dân (xem loot3d.ts).
  newspaper: { id: 'newspaper', name: '📰 Báo Hà Nội', weight: 0.2, kind: 'book', desc: 'Đọc giải trí: Chán −15, Buồn bã −10' },
  magazine: { id: 'magazine', name: '📕 Tạp chí', weight: 0.3, kind: 'book', desc: 'Đọc giải trí: Chán −15, Buồn bã −10' },
  plank: { id: 'plank', name: '🪵 Ván gỗ', weight: 1.0, kind: 'mat', desc: 'Đóng ván cửa [B] hoặc xây tường [C]' },
  scrap: { id: 'scrap', name: '🔩 Phế liệu', weight: 0.6, kind: 'mat', desc: 'Chế tạo máy phát điện & nâng cấp vũ khí' },
  // feat-carparts (đợt 5): phụ tùng xe thật — lục ở gara/xưởng
  // (industrial), cửa hàng phụ tùng (commercial), cốp xe hỏng;
  // tháo từ xe hỏng để lắp sang xe mình. Độ bền từng món nằm
  // trong sổ carPartConds (carparts3d.ts), không nằm trong túi.
  car_tire: { id: 'car_tire', name: '🛞 Lốp xe', weight: 3.5, kind: 'mat', desc: 'Phụ tùng xe: lắp vào khe Lốp (đã tháo) — cần Cờ-lê + Cơ khí 1' },
  car_battery: { id: 'car_battery', name: '🔋 Ắc-quy xe', weight: 4.0, kind: 'mat', desc: 'Phụ tùng xe: lắp vào khe Ắc-quy (đã tháo) — cần Cờ-lê + Cơ khí 1' },
  spark_plug: { id: 'spark_plug', name: '🔌 Bugi', weight: 0.2, kind: 'mat', desc: 'Phụ tùng xe: lắp vào khe Động cơ (đã tháo/chết) — cần Cờ-lê + Cơ khí 2' },
  brake_pads: { id: 'brake_pads', name: '🛑 Má phanh', weight: 0.8, kind: 'mat', desc: 'Phụ tùng xe: lắp vào khe Phanh (đã tháo) — cần Cờ-lê + Cơ khí 2' },
  headlight_bulb: { id: 'headlight_bulb', name: '💡 Bóng đèn pha', weight: 0.3, kind: 'mat', desc: 'Phụ tùng xe: lắp vào khe Đèn pha (đã tháo) — cần Tua-vít + Cơ khí 1' },
  gas_tank: { id: 'gas_tank', name: '🛢️ Bình xăng xe', weight: 5.0, kind: 'mat', desc: 'Phụ tùng xe: lắp vào khe Bình xăng (đã tháo) — cần Cờ-lê + Cơ khí 2' },
  cloth: { id: 'cloth', name: '🧵 Vải sạch', weight: 0.15, kind: 'mat', desc: 'Chế băng gạc hoặc Molotov' },
  fuel: { id: 'fuel', name: '⛽ Can xăng', weight: 1.8, kind: 'mat', desc: 'Đổ xăng xe [R], máy phát điện hoặc Molotov' },
  molotov: { id: 'molotov', name: '🔥 Chai xăng Molotov', weight: 0.7, kind: 'throwable', desc: 'Ném đốt cả đàn zombie' },
  skill_book: { id: 'skill_book', name: '📖 Sách kỹ năng', weight: 0.5, kind: 'book', desc: 'Đọc để nhận +120 XP kỹ năng' },
  // Đợt 4 — sách kỹ năng theo kỹ năng/cấp (skillbooks3d.ts): 8 kỹ
  // năng × 5 cấp (Sơ cấp Lv.1–2 → Bậc thầy Lv.9–10). Đọc theo buổi
  // 60 phút trong túi [I] (nút Đọc), xong nhận XP lớn đúng kỹ năng
  // đó; đọc dở giữ tiến độ, đọc xong vẫn giữ sách (đọc lại không
  // cho XP). Sách thường `skill_book` trên vẫn giữ nguyên (đọc ngay
  // +120 XP ngẫu nhiên).
  book_melee_1: { id: 'book_melee_1', name: '📖 Sách Cận chiến (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Cận chiến (Lv.1–2)' },
  book_melee_2: { id: 'book_melee_2', name: '📖 Sách Cận chiến (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Cận chiến (Lv.3–4)' },
  book_melee_3: { id: 'book_melee_3', name: '📖 Sách Cận chiến (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Cận chiến (Lv.5–6)' },
  book_melee_4: { id: 'book_melee_4', name: '📖 Sách Cận chiến (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Cận chiến (Lv.7–8)' },
  book_melee_5: { id: 'book_melee_5', name: '📖 Sách Cận chiến (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Cận chiến (Lv.9–10)' },
  book_aiming_1: { id: 'book_aiming_1', name: '📖 Sách Bắn súng (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Bắn súng (Lv.1–2)' },
  book_aiming_2: { id: 'book_aiming_2', name: '📖 Sách Bắn súng (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Bắn súng (Lv.3–4)' },
  book_aiming_3: { id: 'book_aiming_3', name: '📖 Sách Bắn súng (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Bắn súng (Lv.5–6)' },
  book_aiming_4: { id: 'book_aiming_4', name: '📖 Sách Bắn súng (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Bắn súng (Lv.7–8)' },
  book_aiming_5: { id: 'book_aiming_5', name: '📖 Sách Bắn súng (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Bắn súng (Lv.9–10)' },
  book_crafting_1: { id: 'book_crafting_1', name: '📖 Sách Chế tạo (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Chế tạo (Lv.1–2)' },
  book_crafting_2: { id: 'book_crafting_2', name: '📖 Sách Chế tạo (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Chế tạo (Lv.3–4)' },
  book_crafting_3: { id: 'book_crafting_3', name: '📖 Sách Chế tạo (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Chế tạo (Lv.5–6)' },
  book_crafting_4: { id: 'book_crafting_4', name: '📖 Sách Chế tạo (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Chế tạo (Lv.7–8)' },
  book_crafting_5: { id: 'book_crafting_5', name: '📖 Sách Chế tạo (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Chế tạo (Lv.9–10)' },
  book_medical_1: { id: 'book_medical_1', name: '📖 Sách Y tế (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Y tế (Lv.1–2)' },
  book_medical_2: { id: 'book_medical_2', name: '📖 Sách Y tế (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Y tế (Lv.3–4)' },
  book_medical_3: { id: 'book_medical_3', name: '📖 Sách Y tế (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Y tế (Lv.5–6)' },
  book_medical_4: { id: 'book_medical_4', name: '📖 Sách Y tế (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Y tế (Lv.7–8)' },
  book_medical_5: { id: 'book_medical_5', name: '📖 Sách Y tế (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Y tế (Lv.9–10)' },
  book_survival_1: { id: 'book_survival_1', name: '📖 Sách Sinh tồn (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Sinh tồn (Lv.1–2)' },
  book_survival_2: { id: 'book_survival_2', name: '📖 Sách Sinh tồn (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Sinh tồn (Lv.3–4)' },
  book_survival_3: { id: 'book_survival_3', name: '📖 Sách Sinh tồn (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Sinh tồn (Lv.5–6)' },
  book_survival_4: { id: 'book_survival_4', name: '📖 Sách Sinh tồn (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Sinh tồn (Lv.7–8)' },
  book_survival_5: { id: 'book_survival_5', name: '📖 Sách Sinh tồn (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Sinh tồn (Lv.9–10)' },
  book_mechanics_1: { id: 'book_mechanics_1', name: '📖 Sách Cơ khí (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Cơ khí (Lv.1–2)' },
  book_mechanics_2: { id: 'book_mechanics_2', name: '📖 Sách Cơ khí (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Cơ khí (Lv.3–4)' },
  book_mechanics_3: { id: 'book_mechanics_3', name: '📖 Sách Cơ khí (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Cơ khí (Lv.5–6)' },
  book_mechanics_4: { id: 'book_mechanics_4', name: '📖 Sách Cơ khí (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Cơ khí (Lv.7–8)' },
  book_mechanics_5: { id: 'book_mechanics_5', name: '📖 Sách Cơ khí (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Cơ khí (Lv.9–10)' },
  book_strength_1: { id: 'book_strength_1', name: '📖 Sách Sức mạnh (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Sức mạnh (Lv.1–2)' },
  book_strength_2: { id: 'book_strength_2', name: '📖 Sách Sức mạnh (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Sức mạnh (Lv.3–4)' },
  book_strength_3: { id: 'book_strength_3', name: '📖 Sách Sức mạnh (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Sức mạnh (Lv.5–6)' },
  book_strength_4: { id: 'book_strength_4', name: '📖 Sách Sức mạnh (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Sức mạnh (Lv.7–8)' },
  book_strength_5: { id: 'book_strength_5', name: '📖 Sách Sức mạnh (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Sức mạnh (Lv.9–10)' },
  book_fitness_1: { id: 'book_fitness_1', name: '📖 Sách Thể lực (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Thể lực (Lv.1–2)' },
  book_fitness_2: { id: 'book_fitness_2', name: '📖 Sách Thể lực (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Thể lực (Lv.3–4)' },
  book_fitness_3: { id: 'book_fitness_3', name: '📖 Sách Thể lực (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Thể lực (Lv.5–6)' },
  book_fitness_4: { id: 'book_fitness_4', name: '📖 Sách Thể lực (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Thể lực (Lv.7–8)' },
  book_fitness_5: { id: 'book_fitness_5', name: '📖 Sách Thể lực (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Thể lực (Lv.9–10)' },
  // Đợt 15 — sách Nạp đạn (kỹ năng thứ 9, xem survival3d.ts):
  // 5 cấp như 8 kỹ năng cũ, sinh tự động qua SKILLBOOKS.
  book_reloading_1: { id: 'book_reloading_1', name: '📖 Sách Nạp đạn (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Nạp đạn (Lv.1–2)' },
  book_reloading_2: { id: 'book_reloading_2', name: '📖 Sách Nạp đạn (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Nạp đạn (Lv.3–4)' },
  book_reloading_3: { id: 'book_reloading_3', name: '📖 Sách Nạp đạn (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Nạp đạn (Lv.5–6)' },
  book_reloading_4: { id: 'book_reloading_4', name: '📖 Sách Nạp đạn (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Nạp đạn (Lv.7–8)' },
  book_reloading_5: { id: 'book_reloading_5', name: '📖 Sách Nạp đạn (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Nạp đạn (Lv.9–10)' },
  // Đợt 16 — sách 8 kỹ năng tách theo vanilla B41 (xem survival3d.ts):
  // 5 cấp như 9 kỹ năng cũ, sinh tự động qua SKILLBOOKS.
  book_carpentry_1: { id: 'book_carpentry_1', name: '📖 Sách Mộc (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Mộc (Lv.1–2)' },
  book_carpentry_2: { id: 'book_carpentry_2', name: '📖 Sách Mộc (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Mộc (Lv.3–4)' },
  book_carpentry_3: { id: 'book_carpentry_3', name: '📖 Sách Mộc (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Mộc (Lv.5–6)' },
  book_carpentry_4: { id: 'book_carpentry_4', name: '📖 Sách Mộc (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Mộc (Lv.7–8)' },
  book_carpentry_5: { id: 'book_carpentry_5', name: '📖 Sách Mộc (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Mộc (Lv.9–10)' },
  book_cooking_1: { id: 'book_cooking_1', name: '📖 Sách Nấu ăn (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Nấu ăn (Lv.1–2)' },
  book_cooking_2: { id: 'book_cooking_2', name: '📖 Sách Nấu ăn (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Nấu ăn (Lv.3–4)' },
  book_cooking_3: { id: 'book_cooking_3', name: '📖 Sách Nấu ăn (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Nấu ăn (Lv.5–6)' },
  book_cooking_4: { id: 'book_cooking_4', name: '📖 Sách Nấu ăn (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Nấu ăn (Lv.7–8)' },
  book_cooking_5: { id: 'book_cooking_5', name: '📖 Sách Nấu ăn (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Nấu ăn (Lv.9–10)' },
  book_farming_1: { id: 'book_farming_1', name: '📖 Sách Nông nghiệp (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Nông nghiệp (Lv.1–2)' },
  book_farming_2: { id: 'book_farming_2', name: '📖 Sách Nông nghiệp (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Nông nghiệp (Lv.3–4)' },
  book_farming_3: { id: 'book_farming_3', name: '📖 Sách Nông nghiệp (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Nông nghiệp (Lv.5–6)' },
  book_farming_4: { id: 'book_farming_4', name: '📖 Sách Nông nghiệp (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Nông nghiệp (Lv.7–8)' },
  book_farming_5: { id: 'book_farming_5', name: '📖 Sách Nông nghiệp (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Nông nghiệp (Lv.9–10)' },
  book_fishing_1: { id: 'book_fishing_1', name: '📖 Sách Câu cá (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Câu cá (Lv.1–2)' },
  book_fishing_2: { id: 'book_fishing_2', name: '📖 Sách Câu cá (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Câu cá (Lv.3–4)' },
  book_fishing_3: { id: 'book_fishing_3', name: '📖 Sách Câu cá (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Câu cá (Lv.5–6)' },
  book_fishing_4: { id: 'book_fishing_4', name: '📖 Sách Câu cá (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Câu cá (Lv.7–8)' },
  book_fishing_5: { id: 'book_fishing_5', name: '📖 Sách Câu cá (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Câu cá (Lv.9–10)' },
  book_firstAid_1: { id: 'book_firstAid_1', name: '📖 Sách Sơ cứu (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Sơ cứu (Lv.1–2)' },
  book_firstAid_2: { id: 'book_firstAid_2', name: '📖 Sách Sơ cứu (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Sơ cứu (Lv.3–4)' },
  book_firstAid_3: { id: 'book_firstAid_3', name: '📖 Sách Sơ cứu (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Sơ cứu (Lv.5–6)' },
  book_firstAid_4: { id: 'book_firstAid_4', name: '📖 Sách Sơ cứu (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Sơ cứu (Lv.7–8)' },
  book_firstAid_5: { id: 'book_firstAid_5', name: '📖 Sách Sơ cứu (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Sơ cứu (Lv.9–10)' },
  book_sneaking_1: { id: 'book_sneaking_1', name: '📖 Sách Lén lút (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Lén lút (Lv.1–2)' },
  book_sneaking_2: { id: 'book_sneaking_2', name: '📖 Sách Lén lút (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Lén lút (Lv.3–4)' },
  book_sneaking_3: { id: 'book_sneaking_3', name: '📖 Sách Lén lút (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Lén lút (Lv.5–6)' },
  book_sneaking_4: { id: 'book_sneaking_4', name: '📖 Sách Lén lút (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Lén lút (Lv.7–8)' },
  book_sneaking_5: { id: 'book_sneaking_5', name: '📖 Sách Lén lút (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Lén lút (Lv.9–10)' },
  book_sprinting_1: { id: 'book_sprinting_1', name: '📖 Sách Chạy nhanh (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Chạy nhanh (Lv.1–2)' },
  book_sprinting_2: { id: 'book_sprinting_2', name: '📖 Sách Chạy nhanh (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Chạy nhanh (Lv.3–4)' },
  book_sprinting_3: { id: 'book_sprinting_3', name: '📖 Sách Chạy nhanh (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Chạy nhanh (Lv.5–6)' },
  book_sprinting_4: { id: 'book_sprinting_4', name: '📖 Sách Chạy nhanh (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Chạy nhanh (Lv.7–8)' },
  book_sprinting_5: { id: 'book_sprinting_5', name: '📖 Sách Chạy nhanh (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Chạy nhanh (Lv.9–10)' },
  book_lightfooted_1: { id: 'book_lightfooted_1', name: '📖 Sách Bước nhẹ (Sơ cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 120 phút: +350 XP Bước nhẹ (Lv.1–2)' },
  book_lightfooted_2: { id: 'book_lightfooted_2', name: '📖 Sách Bước nhẹ (Trung cấp)', weight: 0.5, kind: 'book', desc: 'Đọc 180 phút: +600 XP Bước nhẹ (Lv.3–4)' },
  book_lightfooted_3: { id: 'book_lightfooted_3', name: '📖 Sách Bước nhẹ (Nâng cao)', weight: 0.5, kind: 'book', desc: 'Đọc 240 phút: +850 XP Bước nhẹ (Lv.5–6)' },
  book_lightfooted_4: { id: 'book_lightfooted_4', name: '📖 Sách Bước nhẹ (Chuyên gia)', weight: 0.5, kind: 'book', desc: 'Đọc 300 phút: +1100 XP Bước nhẹ (Lv.7–8)' },
  book_lightfooted_5: { id: 'book_lightfooted_5', name: '📖 Sách Bước nhẹ (Bậc thầy)', weight: 0.5, kind: 'book', desc: 'Đọc 360 phút: +650 XP Bước nhẹ (Lv.9–10)' },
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
  // feat-hanoifood: nguyên liệu món Hà Nội — bánh phở/bún khô là
  // vật liệu (không ăn sống, chỉ nấu [K]); bánh mì tươi ăn được,
  // hỏng sau 3 ngày (SPOIL_DAYS_3D); hạt rau thơm gieo như hạt rau.
  rice_noodles: { id: 'rice_noodles', name: '🍜 Bánh phở khô', weight: 0.3, kind: 'mat', desc: 'Nấu phở gà [K] (1 Thịt + 1 Bánh phở + 1 Thảo mộc + 1 Nước)' },
  rice_vermicelli: { id: 'rice_vermicelli', name: '🍜 Bún rối khô', weight: 0.3, kind: 'mat', desc: 'Nấu bún chả [K] (1 Thịt + 1 Bún + 1 Thảo mộc)' },
  bread: { id: 'bread', name: '🥖 Bánh mì', weight: 0.5, kind: 'food', desc: '+18 Đói, +2 Máu — hỏng sau 3 ngày' },
  seed_herbs: { id: 'seed_herbs', name: '🌱 Hạt thảo mộc', weight: 0.05, kind: 'mat', desc: 'Gieo xuống luống đã đào [E] (chín sau 5 ngày)' },
  coffee: { id: 'coffee', name: '☕ Cà-phê', weight: 0.3, kind: 'water', desc: '+30 Khát, +40 Thể lực, bớt mệt' },
  // Đợt 26-dishloot: bát/đĩa + bóng đèn gia dụng — đồ nhỏ dishes/lamp
  // trong nhà giờ loot được (đợt 23 chỉ trang trí vì catalog không có
  // item). bulb port 1 dòng từ catalog 2D cũ (items.ts:346, GĐ14
  // electrical); kind 'misc' của 2D không có trong ItemDef 3D nên
  // dùng 'mat' như đồ gia dụng khác. bowl/plate thêm mới.
  bulb: { id: 'bulb', name: '💡 Bóng đèn', weight: 0.1, kind: 'mat', desc: 'Bóng đèn gia dụng — thay bóng đèn bàn đã cháy' },
  bowl: { id: 'bowl', name: '🥣 Bát', weight: 0.2, kind: 'mat', desc: 'Bát sứ — đựng đồ ăn' },
  plate: { id: 'plate', name: '🍽️ Đĩa', weight: 0.2, kind: 'mat', desc: 'Đĩa sứ — đựng đồ ăn' },
  beer: { id: 'beer', name: '🍺 Bia', weight: 0.5, kind: 'water', desc: '+20 Khát, +5 Đói, −10 Thể lực' },
  painkillers: { id: 'painkillers', name: '💊 Thuốc giảm đau', weight: 0.1, kind: 'med', desc: '+20 Máu, +10 Thể lực' },
  // Đợt 6-herbal: thuốc thảo dược — yếu hơn thuốc tây một nửa (đúng
  // vanilla B42), chế được từ cây hái khi có Y tế 1/2 (xem herbal3d.ts).
  herbal_painkiller: { id: 'herbal_painkiller', name: '🌿 Thuốc giảm đau thảo dược', weight: 0.1, kind: 'med', desc: '+10 Máu, +5 Thể lực — yếu hơn thuốc tây, đỡ ho 2 giờ' },
  herbal_bandage: { id: 'herbal_bandage', name: '🌿 Băng thảo dược', weight: 0.15, kind: 'med', desc: 'Băng vết thương chảy máu, +20 Máu — yếu hơn băng gạc' },
  fever_tea: { id: 'fever_tea', name: '🍵 Trà hạ sốt', weight: 0.2, kind: 'med', desc: 'Chữa khỏi cảm lạnh (không chữa viêm phổi)' },
  herbal_poison: { id: 'herbal_poison', name: '☠️ Thuốc độc thảo dược', weight: 0.1, kind: 'med', desc: 'ĐỪNG UỐNG — uống vào +40 ngộ độc!' },
  vitamins: { id: 'vitamins', name: '💊 Vitamin', weight: 0.1, kind: 'med', desc: '+10 Máu, +20 Thể lực' },
  // loop7-seasonal: +3 món (63 -> 66). Bánh chưng/mứt Tết chỉ lục
  // được trong tuần Tết (ngày 45–55); lì xì mở ra 1–2 món nhỏ.
  // Ô/dù KHÔNG thêm (ô chỉ che kém hơn mà trùng công dụng) — lì xì
  // là món Tết đặc trưng hơn nên giữ trong 3 món.
  banh_chung: { id: 'banh_chung', name: '🍚 Bánh chưng', weight: 0.8, kind: 'food', desc: '+40 Đói, +4 Máu — hỏng sau 4 ngày (chỉ có dịp Tết)' },
  mut_tet: { id: 'mut_tet', name: '🍬 Mứt Tết', weight: 0.2, kind: 'food', desc: '+15 Đói, +2 Máu — đồ khô, để lâu được (chỉ có dịp Tết)' },
  li_xi: { id: 'li_xi', name: '🧧 Bao lì xì', weight: 0.05, kind: 'mat', desc: 'Dùng trong túi: mở ra 1–2 món nhỏ ngẫu nhiên (chỉ có dịp Tết)' },
  // Đợt 5-preserve: muối + giá phơi + đồ muối/khô — ướp muối rồi
  // phơi khô ngoài nắng thì không hỏng nữa (xem preserve3d.ts).
  salt: { id: 'salt', name: '🧂 Muối', weight: 0.1, kind: 'mat', desc: 'Ướp thịt/cá [C] trước khi phơi khô (muối nhân đôi hạn dùng)' },
  drying_rack: { id: 'drying_rack', name: '☀️ Giá phơi', weight: 2.0, kind: 'mat', desc: 'Đặt ngoài trời [E] — treo đồ lên phơi khô bằng nắng' },
  salted_meat: { id: 'salted_meat', name: '🥩 Thịt đã muối', weight: 0.5, kind: 'food', desc: 'Ăn sống an toàn (+15 Đói) — hạn 4 ngày, phơi khô [E] ở giá phơi' },
  salted_fish: { id: 'salted_fish', name: '🐟 Cá đã muối', weight: 0.5, kind: 'food', desc: 'Ăn sống an toàn (+15 Đói) — hạn 4 ngày, phơi khô [E] ở giá phơi' },
  dried_meat: { id: 'dried_meat', name: '🥩 Thịt khô', weight: 0.4, kind: 'food', desc: '+30 Đói, +4 Máu — không hỏng, ăn sống an toàn' },
  dried_fish: { id: 'dried_fish', name: '🐟 Cá khô', weight: 0.4, kind: 'food', desc: '+30 Đói, +4 Máu — không hỏng, ăn sống an toàn' },
  dried_veg: { id: 'dried_veg', name: '🥬 Rau củ khô', weight: 0.3, kind: 'food', desc: '+20 Đói, +3 Máu — không hỏng, ăn sống an toàn' },
  dried_berries: { id: 'dried_berries', name: '🫐 Quả dại khô', weight: 0.2, kind: 'food', desc: '+12 Đói, +2 Máu — không hỏng, ăn sống an toàn' },
  dried_mushroom: { id: 'dried_mushroom', name: '🍄 Nấm khô', weight: 0.2, kind: 'food', desc: '+15 Đói, +3 Máu — không hỏng, ăn sống an toàn' },
};
// loop2-cooking: món nấu mới (cá nướng, súp, hầm) định nghĩa trong
// cooking3d.ts — merge 1 dòng, không sửa literal ITEMS ở trên.
Object.assign(ITEMS, COOKING_ITEMS);

// --- Character Creation Data (matching 2D CreationScene) --------------------
// loop11-starter — BỘ ĐỒ KHỞI ĐẦU CHUNG sống trong inventory3d.ts
// (UNIVERSAL_START + grantStarterKit, port 2D GĐ82): MỌI nhân vật
// mới đều có bộ đó TRÊN CÙNG kit nghề — xem check_starter3d.mjs.
const OCCUPATIONS = [
  { id: 'unemployed', name: 'Người dân Hà Nội', pts: 4, desc: 'Cân bằng, thêm 4 điểm chọn đặc điểm.', start: [{ id: 'canned_food', qty: 1 }, { id: 'water_bottle', qty: 1 }, { id: 'bandage', qty: 1 }] },
  { id: 'firefighter', name: 'Lính cứu hỏa', pts: 0, desc: 'Khởi đầu có Rìu cứu hỏa, +20% cận chiến & +15 Máu, Cận chiến 1 + Sức mạnh 1 ngay từ đầu.', start: [{ id: 'axe', qty: 1 }, { id: 'bandage', qty: 2 }, { id: 'water_bottle', qty: 1 }] },
  // loop11-starter: súng lục + đạn 9mm giờ nằm trong bộ đồ chung
  // UNIVERSAL_START (mọi nghề đều có), nên kit nghề công an bỏ
  // pistol/ammo9 — giữ bat ×1 như kit police 2D + bandage ×1
  // (để nguyên pistol trong kit nghề sẽ thành 2 khẩu trong túi).
  { id: 'police', name: 'Công an phường', pts: -2, desc: 'Khởi đầu có Gậy bóng chày (súng lục 9mm nằm trong bộ đồ chung), Bắn súng 1 + Nạp đạn 1 ngay từ đầu.', start: [{ id: 'bat', qty: 1 }, { id: 'bandage', qty: 1 }] },
  { id: 'doctor', name: 'Bác sĩ Bạch Mai', pts: 0, desc: 'Băng bó hồi gấp đôi máu, có sẵn Băng gạc & Thuốc, Sơ cứu lên Lv.3 ngay.', start: [{ id: 'bandage', qty: 4 }, { id: 'antibiotic', qty: 2 }, { id: 'water_bottle', qty: 1 }] },
  // loop11-starter: kit thợ cơ khí gọn lại cho vừa trần khi cộng
  // bộ chung 5,0 kg — bỏ bat (katana chung đã gánh cận chiến),
  // plank 4→2, scrap 3→1: 2,0 + 1,8 + 0,6 = 4,4 kg, tổng nặng
  // nhất 9,4 kg < 10 kg (trần Weak). Kit cũ 9,1 kg + bộ chung
  // 5,0 kg = 14,1 kg sẽ bị addItem chặn mất đồ lúc tạo nhân vật.
  { id: 'mechanic', name: 'Thợ cơ khí', pts: 0, desc: 'Khởi đầu có Ván gỗ ×2, Can xăng & Phế liệu, lái xe ít tốn xăng, Cơ khí lên Lv.3 ngay.', start: [{ id: 'plank', qty: 2 }, { id: 'fuel', qty: 1 }, { id: 'scrap', qty: 1 }] },
  // Đợt 16 — +1 nghề Thợ mộc (9 -> 10): vanilla Carpenter (Mộc 3,
  // Short Blunt 1 — 3D không tách vũ khí theo loại nên chỉ Mộc 3).
  // Kit nhẹ (2 ván + 2 đinh = 2,4 kg) cho vừa trần khi cộng bộ chung.
  { id: 'carpenter', name: 'Thợ mộc', pts: 0, desc: 'Khởi đầu có Ván gỗ & Đinh, Mộc lên Lv.3 ngay.', start: [{ id: 'plank', qty: 2 }, { id: 'nails', qty: 2 }] },
  // loop2-content: +4 nghề (5 -> 9). Nghề mạnh (Lv.2 kỹ năng ngay từ đầu)
  // thì ít điểm chọn trait hơn (nurse pts -1); còn lại pts 0 như vanilla.
  { id: 'farmer', name: 'Nông dân', pts: 0, desc: 'Khởi đầu có hạt giống & giun, Nông nghiệp lên Lv.3 ngay.', start: [{ id: 'seed_cabbage', qty: 2 }, { id: 'seed_carrot', qty: 2 }, { id: 'seed_potato', qty: 1 }, { id: 'worm', qty: 2 }, { id: 'canned_food', qty: 1 }] },
  { id: 'chef', name: 'Đầu bếp', pts: 0, desc: 'Khởi đầu có đồ ăn chín & gạo, Nấu ăn lên Lv.3 ngay.', start: [{ id: 'cooked_food', qty: 2 }, { id: 'canned_food', qty: 2 }, { id: 'rice', qty: 1 }, { id: 'water_bottle', qty: 1 }] },
  { id: 'nurse', name: 'Y tá', pts: -1, desc: 'Băng bó hồi 55 Máu (hơn người thường 40), Sơ cứu 1 + Bước nhẹ 1 ngay từ đầu.', start: [{ id: 'bandage', qty: 3 }, { id: 'antibiotic', qty: 1 }, { id: 'painkillers', qty: 1 }, { id: 'water_bottle', qty: 1 }] },
  { id: 'electrician', name: 'Thợ điện', pts: 0, desc: 'Cơ khí lên Lv.2 ngay, máy phát tự đặt chạy 80% xăng (thường 55%).', start: [{ id: 'scrap', qty: 3 }, { id: 'tape', qty: 2 }, { id: 'screwdriver', qty: 1 }, { id: 'fuel', qty: 1 }] },
];
// UI đợt 4 — nghề cho cấp kỹ năng ngay từ đầu (dùng chung cho
// startNewCharacterRun + màn tạo nhân vật hiển thị chi tiết nghề).
// Đợt 16 — bảng nghề→skill theo vanilla B41 (mỗi nghề có thể cho
// nhiều kỹ năng, cấp trong ngoặc — grant bằng xpToReachLevel):
// Lính cứu hỏa Axe 1 + Strength 1 → Cận chiến 1 + Sức mạnh 1;
// Công an Aiming 1 + Reloading 1; Bác sĩ First Aid 3; Thợ cơ khí
// Mechanics 3; Thợ mộc Carpentry 3; Nông dân Farming 3; Đầu bếp
// Cooking 3; Y tá First Aid 1 + Lightfooted 1; Thợ điện Electrical
// 3 + Mechanics 1 → không có kỹ năng Điện riêng nên Cơ khí 2.
// Người dân không cho kỹ năng nào (đổi lại +4 điểm trait).
const OCC_START_SKILLS: Record<string, Partial<Record<SkillKey, number>>> = {
  firefighter: { melee: 1, strength: 1 },
  police: { aiming: 1, reloading: 1 },
  doctor: { firstAid: 3 },
  mechanic: { mechanics: 3 },
  carpenter: { carpentry: 3 },
  farmer: { farming: 3 },
  chef: { cooking: 3 },
  nurse: { firstAid: 1, lightfooted: 1 },
  electrician: { mechanics: 2 },
};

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
  // Đợt 15: Brave/Cowardly nối thật vào hệ panic (tốc độ tăng + phạt
  // sát thương khi hoảng — xem panic3d.ts); thêm Hemophobic (+5 điểm
  // như B42, xem skills.ts GĐ60): tự chữa thương +30 panic, bị
  // thương mới +15.
  { id: 'brave', name: 'Dũng cảm', cost: -3, desc: 'Cận chiến +15% sát thương; hoảng sợ chậm hơn một nửa, phạt khi hoảng giảm một nửa.' },
  { id: 'cowardly', name: 'Nhát gan', cost: +3, desc: 'Cận chiến −15% sát thương (+3 điểm); hoảng sợ nhanh gấp rưỡi, phạt khi hoảng tăng gấp rưỡi.' },
  { id: 'hemophobic', name: 'Sợ máu', cost: +5, desc: 'Sợ máu: tự băng bó/khử trùng thì hoảng loạn +30, bị thương mới +15 (+5 điểm).' },
  // Đợt 17 — calories: trait Béo/Gầy kiểu Zomboid B41 (mỗi trait
  // +6 điểm: Béo khởi đầu 95 kg + đói nhanh ×1,15; Gầy khởi đầu
  // 60 kg + đói chậm ×0,9).
  { id: 'fat', name: 'Béo', cost: +6, desc: 'Khởi đầu 95 kg, đói nhanh hơn 15% (+6 điểm).' },
  { id: 'thin', name: 'Gầy', cost: +6, desc: 'Khởi đầu 60 kg, đói chậm hơn 10% (+6 điểm).' },
  { id: 'fast_reader', name: 'Đọc nhanh', cost: -2, desc: 'Đọc sách nhanh hơn: sách thường +200 XP thay vì +120; sách theo kỹ năng đọc 90 phút mỗi buổi thay vì 60.' },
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
const xpFloatsWrap = document.getElementById('xp-floats')!;

const screenMenu = document.getElementById('screen-menu')!;
const screenCreate = document.getElementById('screen-create')!;
// UI đợt 6 — màn Load 3 ô save (screen-load trong index.html).
const screenLoad = document.getElementById('screen-load')!;
const hudEl = document.getElementById('hud')!;
const menuContinueBtn = document.getElementById('menu-continue')!;

const hudZone = document.getElementById('hud-zone')!;
const hudClock = document.getElementById('hud-clock')!;
// UI đợt 5 — 4 nút tốc độ thời gian cạnh đồng hồ (syncHud tô nút đang chọn).
const timeSpeedBtns = [...document.querySelectorAll('#hud-timespeed [data-speed]')] as HTMLButtonElement[];
// loop10-autosave: giờ thật của lần lưu gần nhất (xem saveGame).
const hudSave = document.getElementById('hud-save')!;
const hudStreet = document.getElementById('hud-street')!;
const hudWeather = document.getElementById('hud-weather')!;
const hudEnv = document.getElementById('hud-env')!;
// UI đợt 13 — chip môi trường màn hẹp (hudenv): chỉ hiện khi bất
// thường, vẽ bởi renderEnvAlertChips trong syncHud.
const hudEnvAlert = document.getElementById('hud-env-alert')!;
const hudIndoor = document.getElementById('hud-indoor')!;
const hudWeapon = document.getElementById('hud-weapon')!;
const hudAmmo = document.getElementById('hud-ammo')!;
const hudCompass = document.getElementById('hud-compass')!;
const hudWeight = document.getElementById('hud-weight')!;
const hudSerum = document.getElementById('hud-serum')!;
const hudZ = document.getElementById('hud-z')!;
const hudZRow = document.getElementById('hud-z-row')!;
const hudKills = document.getElementById('hud-kills')!;
const stFps = document.getElementById('st-fps')!;
const stDc = document.getElementById('st-dc')!;
// UI đợt 6 — đồng hồ xe khi lái (chỉ hiện khi drivingVehicle).
const carDashEl = document.getElementById('car-dash')!;
const carDashKmhEl = document.getElementById('car-dash-kmh')!;
const carDashNameEl = document.getElementById('car-dash-name')!;
const carDashFuelRowEl = document.getElementById('car-dash-fuelrow')!;
const carDashFuelBarEl = document.getElementById('car-dash-fuelbar')!;
const carDashFuelEl = document.getElementById('car-dash-fuel')!;
const carDashWarnEl = document.getElementById('car-dash-warn')!;
const carDashCondEl = document.getElementById('car-dash-cond')!;
const moodlesEl = document.getElementById('moodles')!;
// UI đợt 1 — moodles kiểu Zomboid: hover (chuột) dùng title có sẵn
// trên từng ô; tap (mobile) hiện tooltip riêng #moodle-tip (tap
// lại vào cùng ô hoặc ra ngoài thì ẩn). Listener gắn 1 lần trên
// container nên syncHud rebuild innerHTML cũng không mất.
const moodleTipEl = document.getElementById('moodle-tip')!;
let moodleTipId: string | null = null;
// UI đợt 17 — moodleplus: chip "+N" khi moodle tràn, bấm chip thì
// #moodle-tip hiện danh sách moodle đang ẩn (icon + tên + mức độ).
// lastHiddenMoodles do syncHud ghi mỗi lần vẽ lại #moodles.
let hiddenMoodlesTipOpen = false;
let lastHiddenMoodles: MoodleCellDef[] = [];
// UI đợt 17 — moodleplus: sig-cache cho #moodles như chip thú / chip
// môi trường (trước đây vẽ lại innerHTML mỗi khung hình).
let lastMoodlesSig = '\0';
function hideMoodleTip(): void {
  moodleTipId = null;
  hiddenMoodlesTipOpen = false;
  moodleTipEl.style.display = 'none';
}
function showMoodleTip(cell: HTMLElement): void {
  hiddenMoodlesTipOpen = false;
  const name = cell.dataset.name ?? '';
  const desc = cell.dataset.desc ?? '';
  const sev = (cell.dataset.sev ?? 'info') as MoodleSev;
  moodleTipId = cell.dataset.moodle ?? null;
  moodleTipEl.innerHTML = `<b>${name}</b><div>${desc}</div><div class="moodle-tip-sev sev-${sev}">Mức độ: ${MOODLE_SEV_LABEL[sev]}</div>`;
  moodleTipEl.style.display = 'block';
  const r = cell.getBoundingClientRect();
  const w = moodleTipEl.offsetWidth;
  const h = moodleTipEl.offsetHeight;
  const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
  const top = r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6;
  moodleTipEl.style.left = `${left}px`;
  moodleTipEl.style.top = `${top}px`;
}
/** UI đợt 17 — moodleplus: hiện danh sách moodle đang ẩn trong
 *  #moodle-tip (tái dùng đúng tooltip tap, chỉ khác nội dung list).
 *  Vị trí neo vào chip "+N" như showMoodleTip neo vào ô moodle. */
function showHiddenMoodlesTip(chip: HTMLElement): void {
  hiddenMoodlesTipOpen = true;
  moodleTipId = null;
  const rows = lastHiddenMoodles.map((d) => `<div>${d.icon} ${d.name} — ${MOODLE_SEV_LABEL[d.sev]}</div>`).join('');
  moodleTipEl.innerHTML = `<b>Còn ${lastHiddenMoodles.length} trạng thái đang ẩn</b>${rows}`;
  moodleTipEl.style.display = 'block';
  const r = chip.getBoundingClientRect();
  const w = moodleTipEl.offsetWidth;
  const h = moodleTipEl.offsetHeight;
  const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
  const top = r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6;
  moodleTipEl.style.left = `${left}px`;
  moodleTipEl.style.top = `${top}px`;
}
function hideHiddenMoodlesTip(): void {
  hiddenMoodlesTipOpen = false;
  if (!moodleTipId) moodleTipEl.style.display = 'none';
}
/** Sau mỗi lần syncHud rebuild #moodles: ô đang mở tooltip mà biến
 *  mất thì ẩn; còn thì vẽ lại đúng vị trí mới (hàng có thể xếp lại).
 *  Tip danh sách ẩn cũng vẽ lại theo chip "+N" (chip dời/mất thì ẩn). */
function syncMoodleTip(): void {
  if (hiddenMoodlesTipOpen) {
    const chip = moodlesEl.querySelector<HTMLElement>('.hud-more-chip');
    if (!chip || lastHiddenMoodles.length === 0) { hideHiddenMoodlesTip(); return; }
    showHiddenMoodlesTip(chip);
    return;
  }
  if (!moodleTipId) return;
  const cell = moodlesEl.querySelector<HTMLElement>(`[data-moodle="${moodleTipId}"]`);
  if (!cell) { hideMoodleTip(); return; }
  showMoodleTip(cell);
}
moodlesEl.addEventListener('click', (e) => {
  // UI đợt 17 — moodleplus: bấm chip "+N" thì hiện/ẩn danh sách moodle
  // đang ẩn (bấm lại thì ẩn); bấm ô moodle thì tooltip riêng như cũ.
  const more = (e.target as HTMLElement).closest?.('.hud-more-chip') as HTMLElement | null;
  if (more) {
    if (hiddenMoodlesTipOpen) hideHiddenMoodlesTip();
    else showHiddenMoodlesTip(more);
    return;
  }
  const cell = (e.target as HTMLElement).closest?.('.moodle-cell') as HTMLElement | null;
  if (!cell) return;
  if (moodleTipId === cell.dataset.moodle) { hideMoodleTip(); return; }
  showMoodleTip(cell);
});
// UI đợt 9 — chip thú đồng hành trên HUD (xem petchips3d.ts): bấm
// chip mở đúng modal thú đó (chó/mèo/gà lẻ/chuồng). Listener gắn 1
// lần trên container nên syncHud rebuild innerHTML cũng không mất.
const petChipsEl = document.getElementById('pet-chips')!;
petChipsEl.addEventListener('click', (e) => {
  const chip = (e.target as HTMLElement).closest?.('.pet-chip') as HTMLElement | null;
  if (!chip) return;
  const kind = chip.dataset.pet;
  const refId = Number(chip.dataset.ref);
  if (kind === 'dog') { const d = dogs.find((x) => x.id === refId); if (d) openDogModal(d); }
  else if (kind === 'cat') { const c = cats.find((x) => x.id === refId); if (c) openCatModal(c); }
  else if (kind === 'chicken') { const c = chickens.find((x) => x.id === refId); if (c) openChickenModal(c); }
  else if (kind === 'coop') { const k = coops.find((x) => x.id === refId); if (k) openCoopModal(k); }
});
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (!moodlesEl.contains(t) && !moodleTipEl.contains(t)) hideMoodleTip();
});

// --- UI đợt 3 — menu chuột phải kiểu Zomboid ----------------------------
// 1 div #ctx-menu duy nhất (con trực tiếp của body, như #moodle-tip),
// dùng chung cho chuột phải trên world (canvas) + trên hàng đồ trong
// modal [I] (2 pane) + modal loot [E]. Mọi mục menu gọi lại đúng
// handler đang có — không viết lại logic hành động:
//   world: mục chính = hành động [E] của target thắng resolve (cùng
//     resolve với prompt nổi), mục "Nhìn" = toast tên + mô tả.
//   hàng đồ: mỗi mục = click giả lên chính nút đó trong hàng (Dùng/
//     Ăn/Mặc/Vá/Lấy/Cất/Vứt...), mục "Nhìn" = toast tên + mô tả món.
// Đóng menu: bấm ra ngoài / bấm trái / Esc / chạy 1 mục / mở menu khác.
const ctxMenuEl = document.getElementById('ctx-menu')!;
type CtxMenuAction = CtxMenuItem & { run: () => void };
let ctxMenuActions: CtxMenuAction[] = [];
/** Timestamp lần mở menu bằng long-press (mobile) — click "lạc" sau
 *  khi nhấc ngón (click rơi lên đúng mục menu vừa mở) bị chặn 400ms
 *  để không chạy nhầm hành động. */
let ctxLongPressAt = 0;
function openCtxMenu(x: number, y: number, items: CtxMenuAction[]): void {
  ctxMenuActions = items;
  ctxMenuEl.innerHTML = ctxMenuHtml(items);
  ctxMenuEl.style.display = 'block';
  // Đo kích thước thật sau khi render rồi kẹp trong viewport.
  const pos = clampCtxMenu(x, y, ctxMenuEl.offsetWidth, ctxMenuEl.offsetHeight, window.innerWidth, window.innerHeight);
  ctxMenuEl.style.left = `${pos.left}px`;
  ctxMenuEl.style.top = `${pos.top}px`;
}
function closeCtxMenu(): void {
  ctxMenuEl.style.display = 'none';
  ctxMenuActions = [];
  ctxLongPressAt = 0;
}
function isCtxMenuOpen(): boolean { return ctxMenuEl.style.display === 'block'; }
ctxMenuEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest?.('.ctx-item') as HTMLButtonElement | null;
  if (!b || b.disabled) return;
  const act = ctxMenuActions.find((a) => a.id === b.getAttribute('data-ctx'));
  if (!act) return;
  closeCtxMenu();
  act.run();
});
// Bấm ra ngoài (chuột trái/phải, chạm) thì đóng — bấm trong menu thì
// để click handler của mục chạy.
document.addEventListener('pointerdown', (e) => {
  if (!isCtxMenuOpen()) return;
  if (ctxMenuEl.contains(e.target as Node)) return;
  closeCtxMenu();
});
// Click "lạc" sau long-press mobile: ngón nhấc lên sinh click đúng
// chỗ menu vừa mở — chặn 400ms (chỉ click trong menu).
document.addEventListener('click', (e) => {
  if (ctxLongPressAt && Date.now() - ctxLongPressAt < 400 && ctxMenuEl.contains(e.target as Node)) {
    e.preventDefault();
    e.stopPropagation();
  }
}, true);

/** Mở menu chuột phải cho 1 hàng đồ: mỗi nút trong hàng thành 1 mục
 *  (đúng thứ tự nút trong hàng), thêm mục "Nhìn" cuối. Trả false khi
 *  hàng không có món/nút nào (không mở menu). */
function openRowCtxMenuAt(x: number, y: number, row: HTMLElement): boolean {
  const list = row.closest('#inv-list, #inv2-loot-list, #loot-list');
  const items: CtxMenuAction[] = [];
  row.querySelectorAll('button').forEach((b) => {
    const label = (b.textContent ?? '').trim();
    if (!label || b.disabled) return;
    // UI đợt 5 — nút ☆/★ favorite không phải hành động, không vào menu.
    if (b.hasAttribute('data-fav')) return;
    const key = b.hasAttribute('data-use') ? 'use'
      : b.hasAttribute('data-repair') ? 'repair'
      : (b.hasAttribute('data-take') || b.hasAttribute('data-take2')) ? 'take'
      : b.hasAttribute('data-store') ? 'store' : 'drop';
    const it = rowButtonToCtxItem(key, label);
    if (!it) return;
    items.push({ ...it, run: () => (b as HTMLButtonElement).click() });
  });
  // Đợt 18 — nạp đạn/gỡ kẹt: hàng súng đang cầm trong túi [I] có thêm
  // mục Nạp đạn/Gỡ kẹt (mở được bằng chạm giữ trên cảm ứng — long-press
  // đã nối sẵn vào openRowCtxMenuAt, không viết menu mới).
  const rowId = row.getAttribute('data-row-id');
  if (list?.id === 'inv-list' && rowId === state.equippedId) {
    const reloadItem = gunReloadCtxItem();
    if (reloadItem) items.push(reloadItem);
  }
  // UI đợt 5 — hotbar: hàng túi [I] có món gán được thì thêm 5 mục
  // "Ô nhanh N" (nhãn ghi món đang chiếm ô; ô đã gán đúng món này
  // thì mờ) + mục gỡ khi món đã gán ở ô nào đó. Hàng loot (tủ/thùng)
  // không gán được — món chưa thuộc về người chơi.
  if (list?.id === 'inv-list') {
    const rowDef = rowId ? ITEMS[rowId] : undefined;
    if (rowId && rowDef && isHotbarAssignableKind(rowDef.kind)) {
      for (let i = 0; i < HOTBAR_SIZE; i++) {
        const occ = hotbar[i];
        const already = occ === rowId;
        items.push({
          id: `hotbar-${i + 1}`,
          label: already ? `Ô nhanh ${i + 1} ✓` : occ ? `Ô nhanh ${i + 1} · ${ITEMS[occ]?.name ?? occ}` : `Ô nhanh ${i + 1}`,
          icon: '📌',
          disabled: already,
          run: () => { assignHotbarSlot(i, rowId); },
        });
      }
      if (hotbarSlotOf(hotbar, rowId) >= 0) {
        items.push({
          id: 'hotbar-clear', label: 'Gỡ khỏi ô nhanh', icon: '✖️',
          run: () => { hotbar = unassignHotbarItemPure(hotbar, rowId); renderHotbar(); syncHud(); showToast(`📌 Đã gỡ ${rowDef.name} khỏi ô nhanh`); },
        });
      }
    }
  }
  // UI đợt 5 — lấy/cất theo số lượng (xem rowQtyCtxItems).
  items.push(...rowQtyCtxItems(row, list?.id ?? ''));
  // UI đợt 9 — kéo-thả: "Cầm lên" là fallback cảm ứng cho kéo-thả
  // (chạm pane đích để thả). Chỉ cho 2 pane [I]: hàng túi cần tủ
  // đang mở mới có đích, hàng container thì đích luôn là túi;
  // modal loot [E] không có pane đích nên không hiện.
  if (list?.id === 'inv-list' || list?.id === 'inv2-loot-list') {
    const carrySrc = dragSourceFromRow(row);
    if (carrySrc && (list.id === 'inv2-loot-list' || invLootTarget)) {
      items.push({
        id: 'carry', label: `Cầm lên (${carrySrc.qty})`, icon: '✋',
        run: () => startCarry(carrySrc, x, y),
      });
    }
  }

  // Mục "Nhìn": tên × số lượng + mô tả món (từ ITEMS, không đoán).
  const look = rowCtxInspect(row, list?.id ?? '');
  if (look) items.push({ id: 'inspect', label: 'Nhìn', icon: '🔍', run: () => showToast(look) });
  if (items.length === 0) return false;
  openCtxMenu(x, y, items);
  return true;
}
/** UI đợt 5 — mục menu lấy/cất theo số lượng cho 1 hàng đồ.
 *  Hàng loot (pane phải [I] + modal [E]): "Lấy 1" / "Lấy một nửa"
 *  (nút Lấy sẵn có = lấy cả stack). Hàng túi khi có container mở:
 *  "Cất một nửa" / "Cất tất cả" (nút ◀ Cất sẵn có = cất 1 cái).
 *  Chỉ hiện khi stack >= 2 cái (1 cái thì nút cũ đã đủ). */
function rowQtyCtxItems(row: HTMLElement, listId: string): CtxMenuAction[] {
  const out: CtxMenuAction[] = [];
  if (listId === 'inv-list') {
    if (!invLootTarget) return out;
    const id = row.getAttribute('data-row-id');
    if (!id) return out;
    const qty = inv.stacks.find((st) => st.id === id)?.qty ?? 0;
    if (qty < 2) return out;
    const half = splitQty(qty, 'half');
    out.push({
      id: 'storehalf', label: `Cất một nửa (${half})`, icon: '📤',
      run: () => { if (storeItemIntoContainer(id, half)) { renderInventoryModal(); syncHud(); } },
    });
    out.push({
      id: 'storeall', label: `Cất tất cả (${qty})`, icon: '📤',
      run: () => { if (storeItemIntoContainer(id, qty)) { renderInventoryModal(); syncHud(); } },
    });
    return out;
  }
  // Hàng loot: pane phải [I] đọc theo invLootTarget, modal [E]
  // đọc theo activeLootTarget (cùng cách rowCtxInspect đọc idx).
  const idx = Number(row.getAttribute('data-row-idx') ?? row.querySelector('[data-take2], [data-take]')?.getAttribute('data-take2') ?? row.querySelector('[data-take]')?.getAttribute('data-take') ?? -1);
  const target = listId === 'inv2-loot-list' ? invLootTarget : activeLootTarget;
  const key = target?.key;
  const st = key ? containerLootCache.get(key)?.[idx] : undefined;
  if (!st || !target || st.qty < 2) return out;
  const half = splitQty(st.qty, 'half');
  const rerender = (): void => {
    if (listId === 'inv2-loot-list') renderInventoryModal();
    else renderLootModal();
    syncHud();
  };
  out.push({
    id: 'take1', label: 'Lấy 1', icon: '📥',
    run: () => { if (takeLootItemQtyFrom(target, idx, 1)) rerender(); },
  });
  out.push({
    id: 'takehalf', label: `Lấy một nửa (${half})`, icon: '📥',
    run: () => { if (takeLootItemQtyFrom(target, idx, half)) rerender(); },
  });
  return out;
}
/** Text toast "Nhìn" cho 1 hàng đồ: pane trái [I] đọc theo data-row-id,
 *  pane phải [I] + modal loot đọc theo data-row-idx trong cache tủ. */
function rowCtxInspect(row: HTMLElement, listId: string): string | null {
  if (listId === 'inv-list') {
    const id = row.getAttribute('data-row-id');
    const d = id ? ITEMS[id] : undefined;
    if (!d) return null;
    const qty = inv.stacks.find((st) => st.id === id)?.qty ?? 1;
    return inspectItemText(d.name, qty, d.desc);
  }
  const idx = Number(row.getAttribute('data-row-idx') ?? row.querySelector('[data-take2], [data-take]')?.getAttribute('data-take2') ?? row.querySelector('[data-take]')?.getAttribute('data-take') ?? -1);
  const key = listId === 'inv2-loot-list' ? invLootTarget?.key : activeLootTarget?.key;
  const st = key ? containerLootCache.get(key)?.[idx] : undefined;
  const d = st ? ITEMS[st.id] : undefined;
  if (!d || !st) return null;
  return inspectItemText(d.name, st.qty, d.desc);
}
// Long-press mobile (~500ms) trên hàng đồ = chuột phải: chỉ cho hàng
// túi/loot (DOM, không đụng combat/pinch trên canvas — xem caveat).
// Kéo > 10px hoặc nhấc ngón trước 500ms thì hủy (để cuộn danh sách).
let ctxLongPressTimer = 0;
let ctxLongPressX = 0;
let ctxLongPressY = 0;
for (const listId of ['inv-list', 'inv2-loot-list', 'loot-list']) {
  const list = document.getElementById(listId)!;
  list.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const row = (e.target as HTMLElement).closest?.('.inv-row') as HTMLElement | null;
    if (row) openRowCtxMenuAt(e.clientX, e.clientY, row);
  });
  list.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    const row = (e.target as HTMLElement).closest?.('.inv-row') as HTMLElement | null;
    if (!row) return;
    ctxLongPressX = t.clientX;
    ctxLongPressY = t.clientY;
    clearTimeout(ctxLongPressTimer);
    ctxLongPressTimer = window.setTimeout(() => {
      ctxLongPressAt = Date.now();
      openRowCtxMenuAt(t.clientX, t.clientY, row);
    }, 500);
  }, { passive: true });
  const disarmCtxLongPress = (e: TouchEvent): void => {
    if (e.type === 'touchmove' && e.touches[0]
      && Math.hypot(e.touches[0].clientX - ctxLongPressX, e.touches[0].clientY - ctxLongPressY) <= 10) return;
    clearTimeout(ctxLongPressTimer);
  };
  list.addEventListener('touchmove', disarmCtxLongPress, { passive: true });
  list.addEventListener('touchend', disarmCtxLongPress, { passive: true });
  list.addEventListener('touchcancel', disarmCtxLongPress, { passive: true });
}
// UI đợt 9 — kéo-thả đồ giữa 2 pane inventory [I] kiểu Zomboid
// (xem dragdrop3d.ts): bấm-giữ 1 hàng rồi kéo sang pane kia, thả để
// chuyển cả stack; kéo trong cùng pane / thả ngoài 2 pane thì hủy.
// Pointer Events nên chuột + cảm ứng dùng chung 1 đường: chuột kéo
// tự do; cảm ứng kéo ngang (kéo dọc thì danh sách cuộn như cũ —
// .inv-row có touch-action: pan-y), còn cảm ứng dọc thì dùng chế
// độ "cầm trên tay" qua menu chuột phải (✋ Cầm lên) rồi chạm pane
// đích. Không đổi logic Lấy/Cất hiện có: thả gọi đúng
// storeItemIntoContainer / takeLootItemFrom nên giới hạn cân tủ +
// trần túi + toast chặn y như nút Cất/Lấy.
const dragGhostEl = document.getElementById('inv-drag-ghost')!;
interface InvDragPending { src: DragSource; row: HTMLElement; startX: number; startY: number; }
let invDragPending: InvDragPending | null = null;
let invDragActive = false;
/** "Cầm trên tay" (fallback cảm ứng): món đang cầm, chờ chạm pane
 *  đích để thả; null = không cầm gì. */
let invCarry: DragSource | null = null;
/** Chặn click "lạc" ngay sau khi kết thúc kéo / thả "cầm trên tay"
 *  — ngón nhấc lên trên pane đích sẽ sinh click lên hàng/nút dưới
 *  ngón tay (vd nút Lấy) nếu không chặn. Dạng timestamp (500ms)
 *  thay vì boolean: sau kéo mà không có click nào (vd pointerup
 *  ngoài cửa sổ) thì cờ boolean sẽ kẹt và ăn mất click hợp lệ sau đó. */
let invDragSuppressClickUntil = 0;
/** Nguồn kéo từ 1 hàng đồ trong 2 pane [I]: pane trái đọc theo
 *  data-row-id trong túi, pane phải đọc theo data-row-idx trong
 *  cache tủ (idx gốc, giữ nguyên dù sort/lọc). */
function dragSourceFromRow(row: HTMLElement): DragSource | null {
  const list = row.closest('#inv-list, #inv2-loot-list');
  if (!list) return null;
  if (list.id === 'inv-list') {
    const id = row.getAttribute('data-row-id');
    if (!id) return null;
    const st = inv.stacks.find((s) => s.id === id);
    if (!st) return null;
    const d = ITEMS[id];
    return dragSourceFromPlayerRow(id, st.qty, d?.name ?? id, d?.weight ?? 0);
  }
  const idx = Number(row.getAttribute('data-row-idx'));
  const target = invLootTarget;
  if (!target) return null;
  const st = containerLootCache.get(target.key)?.[idx];
  const d = st ? ITEMS[st.id] : undefined;
  return dragSourceFromLootRow(idx, st ?? null, d ? { name: d.name, weight: d.weight } : null);
}
/** Pane [I] tại điểm (x, y): 'player' / 'loot' / null (ngoài 2 pane).
 *  Ghost có pointer-events: none nên không che elementFromPoint. */
function dragPaneAtPoint(x: number, y: number): DragPane | null {
  const el = document.elementFromPoint(x, y)?.closest?.('#inv2-pane-player, #inv2-pane-loot') as HTMLElement | null;
  if (!el) return null;
  return el.id === 'inv2-pane-player' ? 'player' : 'loot';
}
function showDragGhost(src: DragSource, x: number, y: number): void {
  dragGhostEl.textContent = dragGhostText(src.name, src.qty, src.weightKg);
  dragGhostEl.style.display = 'block';
  moveDragGhost(x, y);
}
function moveDragGhost(x: number, y: number): void {
  const w = dragGhostEl.offsetWidth;
  const h = dragGhostEl.offsetHeight;
  const left = Math.max(4, Math.min(window.innerWidth - w - 4, x + 14));
  const top = Math.max(4, Math.min(window.innerHeight - h - 4, y + 14));
  dragGhostEl.style.left = `${left}px`;
  dragGhostEl.style.top = `${top}px`;
}
function hideDragGhost(): void { dragGhostEl.style.display = 'none'; }
/** Tô pane đích hợp lệ (pane còn lại) khi bắt đầu kéo/cầm. */
function markDragTarget(srcPane: DragPane): void {
  const destId = srcPane === 'player' ? 'inv2-pane-loot' : 'inv2-pane-player';
  document.getElementById(destId)?.classList.add('drag-target');
}
function clearDragHighlight(): void {
  document.querySelectorAll('.inv2-pane.drag-target, .inv2-pane.drag-over')
    .forEach((el) => el.classList.remove('drag-target', 'drag-over'));
}
/** Tô pane đang ở dưới con trỏ trong lúc kéo (chỉ khi là pane đích). */
function updateDragOver(x: number, y: number): void {
  const pane = dragPaneAtPoint(x, y);
  document.querySelectorAll('.inv2-pane.drag-over').forEach((el) => el.classList.remove('drag-over'));
  if (pane) document.getElementById(pane === 'player' ? 'inv2-pane-player' : 'inv2-pane-loot')?.classList.add('drag-over');
}
/** Chuyển đồ theo hành động thả + số lượng đã chọn: cất vào tủ /
 *  lấy vào túi (đúng hàm nút Cất/Lấy nên cap + trần + toast y
 *  hệt). `qty` mặc định = cả stack (đường cũ, stack 1 cái hoặc
 *  chọn "Tất cả"); cất dùng storeItemIntoContainer (tự kẹp theo
 *  chỗ trống của tủ), lấy dùng takeLootItemQtyFrom (qty >= stack
 *  thì tự chuyển cả stack). Xong thì render lại modal + HUD. */
function performDragDrop(src: DragSource, action: DragDropAction, qty: number = src.qty): void {
  let ok = false;
  if (action === 'store') ok = storeItemIntoContainer(src.id, qty);
  else if (action === 'take' && invLootTarget) ok = takeLootItemQtyFrom(invLootTarget, src.idx, qty);
  if (ok) { renderInventoryModal(); syncHud(); }
}
/** UI đợt 11 — popup chọn số lượng khi thả kéo stack >= 2: 3 nút
 *  1 / Một nửa / Tất cả tại điểm thả (chuột + cảm ứng đều bấm
 *  được, không cần phím bổ trợ). `dragQtyPending` = lần thả đang
 *  chờ chọn; null = không có popup. */
const dragQtyEl = document.getElementById('drag-qty')!;
let dragQtyPending: { src: DragSource; action: DragDropAction } | null = null;
/** Mở popup số lượng tại (x, y): tiêu đề ghi rõ chiều chuyển +
 *  tên × số lượng, 3 nút từ dragQtyOptions + nút Hủy. Nút nào
 *  bấm thì chuyển đúng số đó rồi đóng popup. */
function openDragQtyPopup(src: DragSource, action: DragDropAction, x: number, y: number): void {
  dragQtyPending = { src, action };
  const verb = action === 'store' ? '📦 Cất vào tủ' : '📥 Lấy vào túi';
  dragQtyEl.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'dq-title';
  title.textContent = `${verb}: ${src.name} ×${src.qty} — chọn số lượng`;
  dragQtyEl.appendChild(title);
  const btns = document.createElement('div');
  btns.className = 'dq-btns';
  for (const opt of dragQtyOptions(src.qty)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dq-btn';
    b.setAttribute('data-qty-mode', opt.mode);
    b.textContent = opt.label;
    b.addEventListener('click', () => {
      const pending = dragQtyPending;
      cancelDragQty();
      if (pending) performDragDrop(pending.src, pending.action, opt.qty);
    });
    btns.appendChild(b);
  }
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'dq-btn dq-cancel';
  cancel.textContent = '✕ Hủy';
  cancel.addEventListener('click', () => cancelDragQty());
  btns.appendChild(cancel);
  dragQtyEl.appendChild(btns);
  dragQtyEl.style.display = 'block';
  const w = dragQtyEl.offsetWidth;
  const h = dragQtyEl.offsetHeight;
  dragQtyEl.style.left = `${Math.max(4, Math.min(window.innerWidth - w - 4, x + 14))}px`;
  dragQtyEl.style.top = `${Math.max(4, Math.min(window.innerHeight - h - 4, y + 14))}px`;
}
/** Đóng popup số lượng (chọn xong / Hủy / Esc / bấm ngoài /
 *  đóng modal): không chuyển đồ. */
function cancelDragQty(): void {
  dragQtyPending = null;
  dragQtyEl.style.display = 'none';
}
/** Thả kéo/cầm: stack >= 2 thì hỏi số lượng trước, stack 1 cái
 *  thì chuyển luôn như cũ. */
function dropDragWithQty(src: DragSource, action: DragDropAction, x: number, y: number): void {
  if (dragNeedsQtyChoice(src.qty)) openDragQtyPopup(src, action, x, y);
  else performDragDrop(src, action);
}
/** UI đợt 14 — popup chọn số lượng cho Cất/Lấy cốp xe: tái dùng đúng
 *  div #drag-qty + CSS .dq-* của dragqty đợt 11 (cùng 3 nút 1 / Một
 *  nửa / Tất cả + Hủy), chỉ khác hàm áp dụng: chuyển cốp qua
 *  performTrunkTransfer thay vì performDragDrop. `trunkQtyPending`
 *  riêng (không dùng chung dragQtyPending) để handler hủy bấm
 *  ngoài/Esc/đóng modal của dragqty không bị chạm — check_dragqty3d
 *  pin đúng chuỗi guard cũ của chúng. */
let trunkQtyPending: { id: string; name: string; qty: number; dir: 'store' | 'take' } | null = null;
/** Mở popup số lượng cốp xe tại (x, y): tiêu đề ghi rõ chiều chuyển
 *  + tên × số lượng, 3 nút từ dragQtyOptions + nút Hủy. Nút nào bấm
 *  thì chuyển cốp đúng số đó rồi đóng popup. */
function openTrunkQtyPopup(id: string, name: string, qty: number, dir: 'store' | 'take', x: number, y: number): void {
  const v = activeVehicle;
  if (!v) return;
  trunkQtyPending = { id, name, qty, dir };
  const verb = dir === 'store' ? '📦 Cất vào cốp' : '📥 Lấy từ cốp';
  dragQtyEl.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'dq-title';
  title.textContent = `${verb}: ${name} ×${qty} — chọn số lượng`;
  dragQtyEl.appendChild(title);
  const btns = document.createElement('div');
  btns.className = 'dq-btns';
  for (const opt of dragQtyOptions(qty)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dq-btn';
    b.setAttribute('data-qty-mode', opt.mode);
    b.textContent = opt.label;
    b.addEventListener('click', () => {
      const pending = trunkQtyPending;
      cancelTrunkQty();
      if (pending && activeVehicle) performTrunkTransfer(activeVehicle, pending.id, pending.dir, opt.qty);
    });
    btns.appendChild(b);
  }
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'dq-btn dq-cancel';
  cancel.textContent = '✕ Hủy';
  cancel.addEventListener('click', () => cancelTrunkQty());
  btns.appendChild(cancel);
  dragQtyEl.appendChild(btns);
  dragQtyEl.style.display = 'block';
  const w = dragQtyEl.offsetWidth;
  const h = dragQtyEl.offsetHeight;
  dragQtyEl.style.left = `${Math.max(4, Math.min(window.innerWidth - w - 4, x + 14))}px`;
  dragQtyEl.style.top = `${Math.max(4, Math.min(window.innerHeight - h - 4, y + 14))}px`;
}
/** Đóng popup số lượng cốp xe (chọn xong / Hủy / Esc / bấm ngoài /
 *  đóng modal): không chuyển đồ. */
function cancelTrunkQty(): void {
  trunkQtyPending = null;
  dragQtyEl.style.display = 'none';
}
/** UI đợt 17 — popup chọn số lượng cho nút Lấy modal loot [E] +
 *  nút Gửi/Lấy modal chó: tái dùng đúng div #drag-qty + CSS .dq-*
 *  của dragqty đợt 11 (cùng 3 nút 1 / Một nửa / Tất cả + Hủy),
 *  chỉ khác hàm áp dụng: loot qua takeLootItemQtyFrom, chó qua
 *  dogBagAdd3D/dogBagRemove3D. `lootQtyPending` riêng (không dùng
 *  chung dragQtyPending/trunkQtyPending) để handler hủy bấm
 *  ngoài/Esc/đóng modal của dragqty/trunksearch không bị chạm.
 *  LƯU Ý: nút Lấy modal loot vốn đã lấy CẢ stack (takeLootItemFrom
 *  → addItem(it.id, it.qty)) chứ không phải 1 cái như audit đợt 16
 *  ghi nhầm — popup thêm đường lấy 1/một nửa trên màn hình (trước
 *  đây chỉ có trong menu chuột phải, desktop-only); "Tất cả" giữ
 *  đúng hành vi cũ. */
type LootQtyMode = 'loot' | 'dogGive' | 'dogTake';
let lootQtyPending: { mode: LootQtyMode; idx: number; id: string; name: string; qty: number; verb: string } | null = null;
/** Mở popup số lượng loot/chó tại (x, y): tiêu đề ghi rõ chiều
 *  chuyển + tên × số lượng, 3 nút từ dragQtyOptions + nút Hủy. Nút
 *  nào bấm thì chuyển đúng số đó rồi đóng popup. */
function openLootQtyPopup(mode: LootQtyMode, idx: number, id: string, name: string, qty: number, verb: string, x: number, y: number): void {
  lootQtyPending = { mode, idx, id, name, qty, verb };
  dragQtyEl.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'dq-title';
  title.textContent = `${verb}: ${name} ×${qty} — chọn số lượng`;
  dragQtyEl.appendChild(title);
  const btns = document.createElement('div');
  btns.className = 'dq-btns';
  for (const opt of dragQtyOptions(qty)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dq-btn';
    b.setAttribute('data-qty-mode', opt.mode);
    b.textContent = opt.label;
    b.addEventListener('click', () => {
      const pending = lootQtyPending;
      cancelLootQty();
      if (pending) performLootQty(pending, opt.qty);
    });
    btns.appendChild(b);
  }
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'dq-btn dq-cancel';
  cancel.textContent = '✕ Hủy';
  cancel.addEventListener('click', () => cancelLootQty());
  btns.appendChild(cancel);
  dragQtyEl.appendChild(btns);
  dragQtyEl.style.display = 'block';
  const w = dragQtyEl.offsetWidth;
  const h = dragQtyEl.offsetHeight;
  dragQtyEl.style.left = `${Math.max(4, Math.min(window.innerWidth - w - 4, x + 14))}px`;
  dragQtyEl.style.top = `${Math.max(4, Math.min(window.innerHeight - h - 4, y + 14))}px`;
}
/** Đóng popup số lượng loot/chó (chọn xong / Hủy / Esc / bấm ngoài /
 *  đóng modal): không chuyển đồ. */
function cancelLootQty(): void {
  lootQtyPending = null;
  dragQtyEl.style.display = 'none';
}
/** Áp dụng lựa chọn số lượng loot/chó: loot lấy qua
 *  takeLootItemQtyFrom (đủ số thì lấy cả stack như cũ, thiếu thì
 *  addItem chặn + toast quá tải y hệt chuyển 1 cái); Gửi cho chó
 *  kẹp theo chỗ trống túi 4 kg (thiếu chỗ thì chỉ gửi vừa, toast
 *  báo rõ số gửi được — cùng mẫu performTrunkTransfer); Lấy từ túi
 *  chó kẹp theo chỗ trống túi bạn. */
function performLootQty(p: { mode: LootQtyMode; idx: number; id: string; name: string; qty: number; verb: string }, qty: number): void {
  const weightOf = (id: string): number => ITEMS[id]?.weight ?? 0.2;
  if (p.mode === 'loot') {
    if (!activeLootTarget) return;
    if (takeLootItemQtyFrom(activeLootTarget, p.idx, qty)) {
      renderLootModal();
      syncHud();
    }
    return;
  }
  const d = activeDog;
  if (!d || !d.alive) return;
  if (p.mode === 'dogGive') {
    const room = DOG3D.bagCapKg - dogBagWeightKg3D(d.bag, weightOf);
    const fit = Math.min(qty, countItem(p.id), Math.floor((room + 1e-9) / weightOf(p.id)));
    if (fit <= 0) {
      showToast(`⚠️ Túi ${d.name} đầy (${DOG3D.bagCapKg} kg) — không gửi thêm được!`);
      return;
    }
    if (fit < qty) showToast(`📦 Túi ${d.name} chỉ còn chỗ cho ${fit}/${qty} × ${p.name} — gửi ${fit} cái.`);
    if (dogBagAdd3D(d.bag, p.id, fit, weightOf)) {
      removeItem(p.id, fit);
      renderDogModal();
      syncHud(); saveGame(true);
    }
    return;
  }
  // dogTake
  const st = d.bag.find((s) => s.id === p.id);
  if (!st) return;
  const fit = Math.min(qty, st.qty, Math.floor((state.maxWeight - totalWeight() + 0.01) / weightOf(p.id)));
  if (fit <= 0) {
    showToast('⚠️ Túi đã đầy — không lấy thêm được!');
    return;
  }
  const n = dogBagRemove3D(d.bag, p.id, fit);
  if (n <= 0) return;
  if (!addItem(p.id, n)) {
    // Túi bạn đầy (addItem đã toast) — trả lại vào túi chó.
    dogBagAdd3D(d.bag, p.id, n, weightOf);
    return;
  }
  renderDogModal();
  syncHud(); saveGame(true);
}
/** Dọn visual kéo/cầm (ghost + highlight + class hàng nguồn). */
function endDragVisual(): void {
  hideDragGhost();
  clearDragHighlight();
  document.body.classList.remove('inv-dragging');
  document.querySelectorAll('.inv-row.drag-src').forEach((el) => el.classList.remove('drag-src'));
}
/** Bắt đầu kéo thật (đã vượt ngưỡng): ghost + highlight + ẩn
 *  tooltip + hủy long-press menu (ngón đã kéo thì không mở menu). */
function startInvDrag(pending: InvDragPending, x: number, y: number): void {
  invDragActive = true;
  clearTimeout(ctxLongPressTimer);
  hideItemTip();
  document.body.classList.add('inv-dragging');
  pending.row.classList.add('drag-src');
  showDragGhost(pending.src, x, y);
  markDragTarget(pending.src.pane);
}
function cancelInvDrag(): void {
  invDragPending = null;
  invDragActive = false;
  endDragVisual();
}
/** "Cầm trên tay" (fallback cảm ứng qua menu chuột phải): hiện
 *  ghost tại chỗ bấm + tô pane đích, chờ chạm pane đích để thả. */
function startCarry(src: DragSource, x: number, y: number): void {
  invCarry = src;
  document.body.classList.add('inv-dragging');
  showDragGhost(src, x, y);
  markDragTarget(src.pane);
  const dest = src.pane === 'player' ? 'container' : 'túi của bạn';
  showToast(`✋ Đã cầm ${src.name} ×${src.qty} — chạm vào ${dest} để thả, chạm chỗ khác để hủy.`);
}
function endCarry(): void {
  if (!invCarry) return;
  invCarry = null;
  endDragVisual();
}
for (const listId of ['inv-list', 'inv2-loot-list']) {
  const list = document.getElementById(listId)!;
  list.addEventListener('pointerdown', (e) => {
    if (invCarry) return; // đang cầm đồ thì tap để thả, không bắt đầu kéo mới
    if (e.pointerType === 'mouse' && e.button !== 0) return; // chuột phải = menu, không kéo
    const row = (e.target as HTMLElement).closest?.('.inv-row') as HTMLElement | null;
    if (!row || (e.target as HTMLElement).closest('button')) return; // bấm nút trong hàng thì không kéo
    const src = dragSourceFromRow(row);
    if (!src) return;
    invDragPending = { src, row, startX: e.clientX, startY: e.clientY };
  });
}
document.addEventListener('pointermove', (e) => {
  if (!invDragPending) return;
  if (!invDragActive) {
    if (Math.hypot(e.clientX - invDragPending.startX, e.clientY - invDragPending.startY) <= DRAG_START_DIST_PX) return;
    startInvDrag(invDragPending, e.clientX, e.clientY);
  }
  moveDragGhost(e.clientX, e.clientY);
  updateDragOver(e.clientX, e.clientY);
});
document.addEventListener('pointerup', (e) => {
  if (!invDragPending) return;
  const pending = invDragPending;
  invDragPending = null;
  if (!invDragActive) return; // chỉ là click thường, không phải kéo
  invDragActive = false;
  endDragVisual();
  const action = resolveDragDrop(pending.src.pane, dragPaneAtPoint(e.clientX, e.clientY));
  if (action !== 'none') dropDragWithQty(pending.src, action, e.clientX, e.clientY);
  invDragSuppressClickUntil = Date.now() + 500; // click "lạc" sau thả lên hàng/nút dưới ngón tay
});
document.addEventListener('pointercancel', () => {
  if (invDragPending) cancelInvDrag();
});
// UI đợt 11 — bấm ngoài popup số lượng thì hủy chọn (không chuyển
// đồ); bấm lên chính popup thì không hủy. Capture trên document,
// ĐĂNG KÝ TRƯỚC handler thả "cầm trên tay" ở dưới: cú chạm thả
// cầm-lên mở popup ngay trong cùng event pointerdown, nếu handler
// này chạy sau thì nó thấy popup vừa mở + target ngoài popup và hủy
// oan ngay lập tức. Đăng ký trước thì lúc đó popup chưa mở nên
// handler trả về sớm, popup ở lại.
document.addEventListener('pointerdown', (e) => {
  if (!dragQtyPending) return;
  if ((e.target as HTMLElement).closest?.('#drag-qty')) return;
  cancelDragQty();
}, true);
// UI đợt 14 — bấm ngoài popup số lượng cốp xe thì hủy chọn (không
// chuyển đồ); cùng div #drag-qty với popup dragqty nên bấm lên chính
// popup thì không hủy. Listener riêng (guard riêng) để không chạm
// chuỗi guard của dragqty mà check_dragqty3d pin.
document.addEventListener('pointerdown', (e) => {
  if (!trunkQtyPending) return;
  if ((e.target as HTMLElement).closest?.('#drag-qty')) return;
  cancelTrunkQty();
}, true);
// UI đợt 17 — bấm ngoài popup số lượng loot/chó thì hủy chọn (không
// chuyển đồ); cùng div #drag-qty với popup dragqty/trunk nên bấm lên
// chính popup thì không hủy. Listener riêng (guard riêng) để không
// chạm chuỗi guard của dragqty/trunksearch mà check pin.
document.addEventListener('pointerdown', (e) => {
  if (!lootQtyPending) return;
  if ((e.target as HTMLElement).closest?.('#drag-qty')) return;
  cancelLootQty();
}, true);
// Chạm để thả/hủy khi đang "cầm trên tay": capture trên document để
// chạy trước pointerdown kéo trên list (không cho bắt đầu kéo mới);
// thả thì chuyển đồ, chạm chỗ khác thì chỉ hủy cầm.
document.addEventListener('pointerdown', (e) => {
  if (!invCarry) return;
  const src = invCarry;
  const action = resolveDragDrop(src.pane, dragPaneAtPoint(e.clientX, e.clientY));
  endCarry();
  if (action !== 'none') dropDragWithQty(src, action, e.clientX, e.clientY);
  invDragSuppressClickUntil = Date.now() + 500;
  e.stopPropagation();
}, true);
// Click "lạc" ngay sau kéo/thả: chặn mọi click trong 500ms sau
// khi kéo kết thúc (capture trên document).
document.addEventListener('click', (e) => {
  if (Date.now() > invDragSuppressClickUntil) return;
  // UI đợt 11 — click lên nút popup chọn số lượng KHÔNG bị chặn:
  // popup mở ngay tại điểm thả nên click đầu tiên lên nút thường
  // rơi trong 500ms chặn click lạc sau thả.
  if ((e.target as HTMLElement).closest?.('#drag-qty')) return;
  e.preventDefault();
  e.stopPropagation();
}, true);
// Esc hủy "cầm trên tay" (không chặn: modal vẫn đóng theo luật cũ).
document.addEventListener('keydown', (e) => {
  if (invCarry && e.code === 'Escape') endCarry();
  // UI đợt 11 — Esc hủy popup số lượng (không đóng cả modal túi:
  // stopPropagation để keydown window ở dưới không closeAllModals).
  if (dragQtyPending && e.code === 'Escape') { cancelDragQty(); e.stopPropagation(); }
  // UI đợt 14 — Esc hủy popup số lượng cốp xe (cùng luật dragqty).
  if (trunkQtyPending && e.code === 'Escape') { cancelTrunkQty(); e.stopPropagation(); }
  // UI đợt 17 — Esc hủy popup số lượng loot/chó (cùng luật dragqty).
  if (lootQtyPending && e.code === 'Escape') { cancelLootQty(); e.stopPropagation(); }
});
// UI đợt 3 — tooltip món đồ khi hover, kiểu Zomboid: 1 div #item-tip
// chung (con trực tiếp của body như #moodle-tip — tránh
// backdrop-filter của .panel làm lệch position:fixed). Hover (chuột)
// theo con trỏ; tap (mobile) neo vào hàng. Delegation trên document
// nên các modal rebuild innerHTML cũng không mất. Không đổi logic
// game, không đổi layout hàng hiện tại — chỉ đọc dữ liệu đã có.
const itemTipEl = document.getElementById('item-tip')!;
let itemTipRow: HTMLElement | null = null;
let itemTipPinned = false;
let itemTipLastTouch = false;
function hideItemTip(): void {
  itemTipRow = null;
  itemTipPinned = false;
  itemTipEl.style.display = 'none';
}
/** Giờ nghe còn lại trên pin đang dùng + pin trong túi (1 pin = 12
 *  giờ nghe) — dùng chung cho hàng radio trong túi và tooltip. */
function radioHoursLeft(): number {
  if (!radio.listening) return 0;
  return Math.max(0, Math.ceil((RADIO3D.batteryMinutes - radio.listenedMin) / 60)
    + (countItem('battery') - 1) * (RADIO3D.batteryMinutes / 60));
}
/** Gom context sống cho tooltip từ hàng đồ (data-itemtip/data-tipqty)
 *  — vũ khí lấy dmg/tầm/đạn từ ItemDef, quần áo lấy độ bền từ đồ đang
 *  mặc, sách lấy tiến độ đọc, món hỏng lấy giai đoạn + ngày hỏng,
 *  radio lấy trạng thái nghe + giờ pin. */
function itemTipContext(row: HTMLElement): ItemTipInput | null {
  const id = row.dataset.itemtip;
  if (!id) return null;
  const d = ITEMS[id];
  if (!d) return null;
  const qty = Math.max(1, Number(row.dataset.tipqty ?? 1) || 1);
  const input: ItemTipInput = { id, name: d.name, kind: d.kind, desc: d.desc, weight: d.weight, qty, isTouch: isTouchDevice, isEquipped: state.equippedId === id };
  // Đợt 17 — calories: calo phần tươi cho món ăn/đồ uống (món lạ =
  // 0 thì không hiện dòng kcal).
  const kc = caloriesForEat(id, 'fresh');
  if (kc > 0) input.calories = kc;
  if (d.kind === 'weapon') {
    // Đợt 15 — tooltip súng hiện đạn trong băng (null = súng chưa có
    // state, ví dụ save cũ giữa chừng restore — không bịa số).
    input.weapon = { dmg: d.dmg, range: d.range, cd: d.cd, melee: d.melee, ammoName: d.ammoId ? ITEMS[d.ammoId]?.name : undefined, pellets: d.pellets, noise: d.noise, ammoInBag: d.ammoId ? countItem(d.ammoId) : undefined, ammoInMag: d.magSize !== undefined ? gunMags[id]?.ammo : undefined, magSize: d.magSize, jammed: gunMags[id]?.jammed, condition: d.magSize !== undefined ? gunMags[id]?.condition : undefined };
    // UI đợt 7 — so sánh với vũ khí đang cầm (khác món đang hover):
    // lấy đúng số ItemDef của món đang cầm + đạn tương thích trong túi.
    if (state.equippedId && state.equippedId !== id) {
      const eq = ITEMS[state.equippedId];
      if (eq?.kind === 'weapon') {
        input.compare = { name: eq.name, weapon: { dmg: eq.dmg, range: eq.range, cd: eq.cd, melee: eq.melee, ammoName: eq.ammoId ? ITEMS[eq.ammoId]?.name : undefined, pellets: eq.pellets, noise: eq.noise, ammoInBag: eq.ammoId ? countItem(eq.ammoId) : undefined, ammoInMag: eq.magSize !== undefined ? gunMags[state.equippedId]?.ammo : undefined, magSize: eq.magSize, jammed: gunMags[state.equippedId]?.jammed, condition: eq.magSize !== undefined ? gunMags[state.equippedId]?.condition : undefined } };
      }
    }
  }
  if (isClothingId(id)) {
    const def = CLOTHING3D[id];
    const worn = clothingWorn[def.slot];
    input.clothing = { slotLabel: CLOTHING_SLOT_NAME[def.slot], block: def.block, durabilityMax: def.durabilityMax, wornDurability: worn?.id === id ? worn.durability : undefined, warmC: def.warmC };
    // UI đợt 7 — so sánh với món cùng slot đang mặc (khác món đang hover).
    if (worn && worn.id !== id) {
      const wd = CLOTHING3D[worn.id];
      input.compare = { name: ITEMS[worn.id].name, clothing: { slotLabel: CLOTHING_SLOT_NAME[def.slot], block: wd.block, durabilityMax: wd.durabilityMax, wornDurability: worn.durability, warmC: wd.warmC } };
    }
  }
  if (isSkillBookId(id)) {
    const lbl = skillBookProgressLabel(skillBooksState, id);
    if (lbl) input.bookLabel = lbl;
  }
  const stage = spoilStage3D(id, cookingSpoil[id], state.day);
  if (stage !== 'fresh') {
    const acquired = cookingSpoil[id] ?? state.day;
    const days = SPOIL_DAYS_3D[id] ?? 0;
    input.spoil = { stageLabel: SPOIL_STAGE_NAME[stage], turnedDay: acquired + days * (stage === 'stale' ? 1 : 2), severe: stage === 'rotten' };
  }
  if (id === 'radio') input.radio = { listening: radio.listening, hoursLeft: radioHoursLeft() };
  return input;
}
function placeItemTip(left: number, top: number): void {
  const w = itemTipEl.offsetWidth;
  const h = itemTipEl.offsetHeight;
  itemTipEl.style.left = `${Math.max(8, Math.min(left, window.innerWidth - w - 8))}px`;
  itemTipEl.style.top = `${Math.max(8, Math.min(top, window.innerHeight - h - 8))}px`;
}
/** Hover: hiện tooltip theo con trỏ (lệch xuống-phải, không đủ chỗ
 *  thì lật sang trái/trên). */
function showItemTipAtCursor(row: HTMLElement, x: number, y: number): void {
  const ctx = itemTipContext(row);
  if (!ctx) return;
  itemTipRow = row;
  itemTipPinned = false;
  itemTipEl.innerHTML = buildItemTipHtml(ctx);
  itemTipEl.classList.toggle('item-tip-wide', !!ctx.compare);
  itemTipEl.style.display = 'block';
  const w = itemTipEl.offsetWidth;
  const h = itemTipEl.offsetHeight;
  const left = x + 16 + w > window.innerWidth - 8 ? x - w - 12 : x + 16;
  const top = y + 16 + h > window.innerHeight - 8 ? y - h - 12 : y + 16;
  placeItemTip(left, top);
}
/** Chỉ dời tooltip theo chuột (không ráp lại HTML) khi rê trong cùng
 *  1 hàng. */
function moveItemTipToCursor(x: number, y: number): void {
  if (!itemTipRow || itemTipPinned) return;
  const w = itemTipEl.offsetWidth;
  const h = itemTipEl.offsetHeight;
  const left = x + 16 + w > window.innerWidth - 8 ? x - w - 12 : x + 16;
  const top = y + 16 + h > window.innerHeight - 8 ? y - h - 12 : y + 16;
  placeItemTip(left, top);
}
/** Tap (mobile): neo tooltip vào hàng, chạm lại vào cùng hàng hoặc
 *  ra ngoài thì ẩn. */
function showItemTipAtRow(row: HTMLElement): void {
  const ctx = itemTipContext(row);
  if (!ctx) return;
  itemTipRow = row;
  itemTipPinned = true;
  itemTipEl.innerHTML = buildItemTipHtml(ctx);
  itemTipEl.classList.toggle('item-tip-wide', !!ctx.compare);
  itemTipEl.style.display = 'block';
  const r = row.getBoundingClientRect();
  const w = itemTipEl.offsetWidth;
  const h = itemTipEl.offsetHeight;
  const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
  const top = r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6;
  placeItemTip(left, top);
}
document.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') itemTipLastTouch = false;
});
document.addEventListener('pointerdown', (e) => {
  itemTipLastTouch = e.pointerType === 'touch';
  const t = e.target as HTMLElement;
  const row = t.closest?.('[data-itemtip]') as HTMLElement | null;
  if (e.pointerType === 'touch') {
    // Tap vào tên món (không phải nút) thì toggle tooltip; tap ra
    // ngoài hàng/tooltip thì ẩn. Tap nút vẫn chạy hành động cũ.
    if (row && !t.closest('button')) {
      if (itemTipPinned && itemTipRow === row) { hideItemTip(); return; }
      showItemTipAtRow(row);
      return;
    }
    if (!itemTipEl.contains(t)) hideItemTip();
    return;
  }
  // Chuột: bấm nút trong hàng (Lấy/Cất/Dùng...) thì list render lại
  // — ẩn tooltip cũ kẻo nổi trên hàng đã đổi.
  if (row && t.closest('button')) hideItemTip();
});
document.addEventListener('mouseover', (e) => {
  if (itemTipLastTouch) return;
  const row = (e.target as HTMLElement).closest?.('[data-itemtip]') as HTMLElement | null;
  if (!row) { if (!itemTipPinned) hideItemTip(); return; }
  if (itemTipRow === row) return;
  showItemTipAtCursor(row, (e as MouseEvent).clientX, (e as MouseEvent).clientY);
});
document.addEventListener('mousemove', (e) => {
  if (itemTipLastTouch) return;
  moveItemTipToCursor((e as MouseEvent).clientX, (e as MouseEvent).clientY);
});
document.addEventListener('mouseout', (e) => {
  if (itemTipLastTouch || itemTipPinned || !itemTipRow) return;
  const row = (e.target as HTMLElement).closest?.('[data-itemtip]') as HTMLElement | null;
  if (!row) return;
  const rel = (e as MouseEvent).relatedTarget as HTMLElement | null;
  if (rel && row.contains(rel)) return;
  hideItemTip();
});
// List cuộn (hàng dời khỏi vị trí cũ) thì tooltip cũng ẩn theo.
document.addEventListener('scroll', () => hideItemTip(), true);

const barHp = document.getElementById('bar-hp')!;
const barFood = document.getElementById('bar-food')!;
const barWater = document.getElementById('bar-water')!;
const barStam = document.getElementById('bar-stam')!;
const barFatigue = document.getElementById('bar-fatigue')!;
const valHp = document.getElementById('val-hp')!;
const valFood = document.getElementById('val-food')!;
const valWater = document.getElementById('val-water')!;
const valStam = document.getElementById('val-stam')!;
const valFatigue = document.getElementById('val-fatigue')!;

const modalInv = document.getElementById('modal-inv')!;
const modalLoot = document.getElementById('modal-loot')!;
const modalVehicle = document.getElementById('modal-vehicle')!;
const modalHealth = document.getElementById('modal-health')!;
const modalSkills = document.getElementById('modal-skills')!;
const modalCraft = document.getElementById('modal-craft')!;
const modalCook = document.getElementById('modal-cook')!;
const modalExercise = document.getElementById('modal-exercise')!;
const modalRadio = document.getElementById('modal-radio')!;
const modalBarter = document.getElementById('modal-barter')!;
const modalTrader = document.getElementById('modal-trader')!;
// loop10-dog: modal chó đồng hành (modal-dog trong index.html).
const modalDog = document.getElementById('modal-dog')!;
// Đợt 3 — modal mèo đồng hành (modal-cat trong index.html).
const modalCat = document.getElementById('modal-cat')!;
// Đợt 5 — modal gà đồng hành + modal chuồng gà (modal-chicken /
// modal-coop trong index.html).
const modalChicken = document.getElementById('modal-chicken')!;
const modalCoop = document.getElementById('modal-coop')!;
// Đợt 6 — map marks: modal thêm/sửa marker + modal danh sách marker.
// (Dùng `!` như các modal khác; openMarkModal* guard null khi HTML
// đang serve thiếu — xem fuel-dot pattern.)
const modalMark = document.getElementById('modal-mark')!;
const modalMarkList = document.getElementById('modal-marklist')!;
// UI đợt 4 — nhật ký nhiệm vụ [J] (modal-quest trong index.html).
const modalQuest = document.getElementById('modal-quest')!;
const modalSleep = document.getElementById('modal-sleep')!;
const modalPause = document.getElementById('modal-pause')!;
const modalSettings = document.getElementById('modal-settings')!;
const modalGameOver = document.getElementById('modal-gameover')!;
// loop9-escape: màn hình chiến thắng (modal-win trong index.html) —
const modalWin = document.getElementById('modal-win')!;
// UI đợt 6 — modal xác nhận chung (modal-confirm trong index.html).
const modalConfirm = document.getElementById('modal-confirm')!;

// UI đợt 4 — Cài đặt kiểu Zomboid: đọc từ localStorage 1 lần lúc boot
// (khóa SETTINGS_KEY), mọi thay đổi áp dụng ngay + ghi lại. Đối tượng
// `settings` giữ nguyên identity cả phiên nên handler chuột/wheel đọc
// settings.mouseSens / settings.zoomSpeed trực tiếp, không cần biến
// trung gian.
const settings: GameSettings = loadSettings((k) => {
  try { return localStorage.getItem(k); } catch { return null; }
});
function saveSettingsNow(): void {
  saveSettings((k, v) => {
    try { localStorage.setItem(k, v); } catch { /* đầy / bị chặn: vẫn áp dụng cho phiên này */ }
  }, settings);
}
/** Áp dụng cài đặt hiện tại vào game: âm thanh (master gain sfx3d),
 *  đồ họa (pixelRatio cap + shadow map, xem applyGraphicsQuality),
 *  hiển thị FPS / tên đường. Độ nhạy chuột + tốc độ zoom đọc trực
 *  tiếp trong handler kéo/wheel nên không cần set ở đây. */
function applySettings(): void {
  setSfxMuted(settings.sfxMuted);
  setSfxVolume(settings.sfxVolume / 100);
  // UI đợt 9 — nhạc/ambient qua gain riêng (vẫn dưới master gain
  // chung nên mute/volume chung tắt là cả hai im theo).
  setMusicEnabled(settings.musicOn);
  setAmbientEnabled(settings.ambientOn);
  // UI đợt 12 — mixer: âm lượng riêng nhạc/ambient (mặc định 100 =
  // đúng mức cũ; nhạc 50% thì gain thật 0,03, ambient 0% thì im dù
  // checkbox vẫn bật).
  setMusicVolume(settings.musicVolume / 100);
  setAmbientVolume(settings.ambientVolume / 100);
  applyGraphicsQuality();
  const fpsLine = document.getElementById('hud-fps-line')!;
  if (fpsLine) fpsLine.style.display = settings.showFps ? '' : 'none';
  hudStreet.style.display = settings.showStreet ? '' : 'none';
  refreshHintLine();
}
/** UI đợt 11 — áp mức đồ họa hiện tại vào renderer: pixelRatio cap
 *  + bật/tắt shadow map. Đổi shadowMap.enabled lúc chạy thì vật liệu
 *  phải needsUpdate để biên dịch lại shader, và shadow map cần
 *  needsUpdate để vẽ lại (autoUpdate = false, chỉ vẽ lại khi có
 *  needsUpdate — xem khối shadow camera trong animate). */
function applyGraphicsQuality(): void {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, graphicsPixelRatioCap(settings.graphicsQuality)));
  const shadows = graphicsShadowsEnabled(settings.graphicsQuality);
  if (renderer.shadowMap.enabled !== shadows) {
    renderer.shadowMap.enabled = shadows;
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (!mat) return;
      if (Array.isArray(mat)) mat.forEach((m) => { m.needsUpdate = true; });
      else mat.needsUpdate = true;
    });
  }
  renderer.shadowMap.needsUpdate = true;
}
/** UI đợt 11 — bật/tắt toàn màn hình. requestFullscreen có thể bị
 *  trình duyệt từ chối (headless / không có gesture) thì báo toast,
 *  không throw. Nhãn nút đồng bộ qua 'fullscreenchange' + ngay sau
 *  khi toggle (đọc document.fullscreenElement). */
function syncFullscreenButton(): void {
  const b = document.getElementById('set-fullscreen');
  if (b) b.textContent = document.fullscreenElement ? '⛶ Thoát toàn màn hình' : '⛶ Toàn màn hình';
}
async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    showToast('⚠️ Không bật được toàn màn hình trên trình duyệt này');
  }
  syncFullscreenButton();
}
/** Đồng bộ control trong modal cài đặt với `settings` (mở modal +
 *  sau khi bấm Khôi phục mặc định). */
// UI đợt 5 — Cài đặt mở được từ cả pause lẫn menu chính: nhớ nơi
// mở để nút Quay lại / Esc / Đóng đưa về đúng chỗ. Modal chìm dưới
// menu (.modal-backdrop z-index 45 < .screen-overlay 50) nên mở từ
// menu phải ẩn menu đi, quay về thì hiện lại.
let settingsReturn: 'pause' | 'menu' = 'pause';
function openSettings(from: 'pause' | 'menu'): void {
  settingsReturn = from;
  if (from === 'menu') screenMenu.style.display = 'none';
  else closeAllModals();
  modalSettings.style.display = 'flex';
  renderSettingsModal();
}
function closeSettingsBack(): void {
  closeAllModals();
  if (settingsReturn === 'menu') screenMenu.style.display = 'flex';
  else modalPause.style.display = 'flex';
}

// --- Màn Load + modal xác nhận (UI đợt 6) -----------------------------------
// Modal xác nhận chìm dưới overlay menu (z-index 45 < 50) như Cài đặt
// từ menu — mở từ menu/create/load thì ẩn màn đó đi, đóng thì hiện
// lại đúng chỗ (nhớ qua confirmReturn, mẫu settingsReturn).
type ConfirmReturn = 'menu' | 'create' | 'load';
let confirmReturn: ConfirmReturn = 'menu';
let confirmOnOk: ((value?: string) => void) | null = null;
function showConfirm(opts: { title: string; text: string; okLabel?: string; cancelLabel?: string; from: ConfirmReturn; input?: { placeholder?: string; value?: string }; onOk: (value?: string) => void }): void {
  confirmReturn = opts.from;
  confirmOnOk = opts.onOk;
  document.getElementById('confirm-title')!.textContent = opts.title;
  document.getElementById('confirm-text')!.textContent = opts.text;
  document.getElementById('confirm-ok')!.textContent = opts.okLabel ?? 'Xác nhận';
  document.getElementById('confirm-cancel')!.textContent = opts.cancelLabel ?? 'Hủy';
  // UI đợt 13 — ô nhập (vd mã phòng Co-op): chỉ hiện khi opts.input
  // có mặt; các confirm cũ không có input thì ẩn + xóa giá trị cũ
  // để không rò sang lần mở sau.
  const inputEl = document.getElementById('confirm-input') as HTMLInputElement;
  if (opts.input) {
    inputEl.placeholder = opts.input.placeholder ?? '';
    inputEl.value = opts.input.value ?? '';
    inputEl.style.display = 'block';
  } else {
    inputEl.value = '';
    inputEl.style.display = 'none';
  }
  if (opts.from === 'menu') screenMenu.style.display = 'none';
  else if (opts.from === 'create') screenCreate.style.display = 'none';
  else screenLoad.style.display = 'none';
  modalConfirm.style.display = 'flex';
  if (opts.input) inputEl.focus();
}
function closeConfirmBack(): void {
  closeAllModals();
  if (confirmReturn === 'menu') screenMenu.style.display = 'flex';
  else if (confirmReturn === 'create') screenCreate.style.display = 'flex';
  else screenLoad.style.display = 'flex';
}
function cancelConfirm(): void { confirmOnOk = null; closeConfirmBack(); }

/** Vẽ lại danh sách 3 ô trên màn Load (gọi mỗi lần mở + sau khi
 *  xóa). Dựng bằng DOM + textContent (tên nhân vật do người chơi
 *  gõ, không chèn thẳng vào innerHTML). */
function renderLoadScreen(): void {
  const list = document.getElementById('load-list')!;
  list.replaceChildren();
  const metas = listSaveSlotMetas();
  for (let slot = 1; slot <= SAVE_SLOT_COUNT; slot++) {
    const meta = metas[slot - 1];
    const row = document.createElement('div');
    row.className = 'load-slot';
    const info = document.createElement('div');
    info.className = 'load-slot-info';
    const b = document.createElement('b');
    b.textContent = meta ? `Ô ${slot} — ${meta.charName}` : `Ô ${slot} — Trống`;
    info.appendChild(b);
    const span = document.createElement('span');
    if (meta) {
      const gd = gameDateForDay(meta.day);
      const hh = String(Math.floor(meta.gameMinutes / 60)).padStart(2, '0');
      const mm = String(meta.gameMinutes % 60).padStart(2, '0');
      span.textContent = `Ngày ${meta.day} · ${weekdayVi(meta.day)}, ${gd.dayOfMonth}/${gd.month} · ${hh}:${mm} · ${SAVE_DIFF_LABEL[meta.difficulty] ?? meta.difficulty}`;
      info.appendChild(span);
      const small = document.createElement('small');
      small.textContent = meta.savedAt > 0
        ? `Lưu lúc ${new Date(meta.savedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}`
        : 'Chưa rõ giờ lưu';
      // UI đợt 8 — mỗi ô hiện thêm thời gian chơi thực; save cũ thiếu
      // field thì hiện "—".
      small.textContent += ` · Thời gian chơi: ${meta.playtimeSec !== undefined ? formatPlaytimeVi(meta.playtimeSec) : '—'}`;
      info.appendChild(small);
    } else {
      span.textContent = 'Chưa có lượt chơi nào';
      span.className = 'load-slot-empty';
      info.appendChild(span);
    }
    row.appendChild(info);
    if (meta) {
      const btns = document.createElement('div');
      btns.className = 'load-slot-btns';
      const loadBtn = document.createElement('button');
      loadBtn.className = 'sm-btn ok';
      loadBtn.dataset.load = String(slot);
      loadBtn.textContent = '▶ Tải';
      // UI đợt 10 — xuất save ô này ra file JSON.
      const expBtn = document.createElement('button');
      expBtn.className = 'sm-btn';
      expBtn.dataset.export = String(slot);
      expBtn.textContent = '⬇ Xuất';
      const delBtn = document.createElement('button');
      delBtn.className = 'sm-btn';
      delBtn.dataset.del = String(slot);
      delBtn.textContent = '🗑️ Xóa';
      btns.append(loadBtn, expBtn, delBtn);
      row.appendChild(btns);
    }
    list.appendChild(row);
  }
}
function openLoadScreen(): void {
  renderLoadScreen();
  screenMenu.style.display = 'none';
  screenLoad.style.display = 'flex';
}
function closeLoadScreen(): void {
  screenLoad.style.display = 'none';
  screenMenu.style.display = 'flex';
}

/** Bấm BẮT ĐẦU (nút hoặc Enter ở màn tạo nhân vật): chơi mới ghi
 *  đè ô 1 — ô 1 đang có nhân vật sống thì hỏi xác nhận trước khi
 *  xóa; ô 1 trống thì bắt đầu ngay (không hỏi thừa). */
function requestStartNewCharacter(): void {
  const meta = saveSlotMeta(1, readSaveSlot(1));
  if (!meta) { void startNewCharacterRun(); return; }
  showConfirm({
    title: '⚠️ Ghi đè lượt chơi cũ?',
    text: `Ô 1 đang có lượt chơi của ${meta.charName} (Ngày ${meta.day}). Bắt đầu nhân vật mới sẽ XÓA lượt chơi này, không khôi phục được.`,
    okLabel: '▶ Bắt đầu mới',
    cancelLabel: 'Hủy',
    from: 'create',
    onOk: () => { void startNewCharacterRun(); },
  });
}

function renderSettingsModal(): void {
  // Checkbox "Bật âm thanh" = ngược với sfxMuted (tick = có tiếng).
  document.getElementById('settings-back')!.textContent = settingsReturn === 'menu' ? '← Quay lại menu chính' : '← Quay lại tạm dừng';
  (document.getElementById('set-sfx-on') as HTMLInputElement).checked = !settings.sfxMuted;
  const vol = document.getElementById('set-sfx-volume') as HTMLInputElement;
  vol.value = String(settings.sfxVolume);
  document.getElementById('set-sfx-volume-val')!.textContent = `${settings.sfxVolume}%`;
  // UI đợt 9 — nhạc nền + ambient (mặc định bật cả hai).
  (document.getElementById('set-music-on') as HTMLInputElement).checked = settings.musicOn;
  (document.getElementById('set-ambient-on') as HTMLInputElement).checked = settings.ambientOn;
  // UI đợt 12 — mixer: thanh trượt âm lượng nhạc/ambient (mặc định
  // 100 = đúng mức cũ); hàng trượt mờ đi khi checkbox tương ứng tắt.
  const musicVol = document.getElementById('set-music-volume') as HTMLInputElement;
  musicVol.value = String(settings.musicVolume);
  document.getElementById('set-music-volume-val')!.textContent = `${settings.musicVolume}%`;
  const ambVol = document.getElementById('set-ambient-volume') as HTMLInputElement;
  ambVol.value = String(settings.ambientVolume);
  document.getElementById('set-ambient-volume-val')!.textContent = `${settings.ambientVolume}%`;
  syncMixerRows();
  const sens = document.getElementById('set-mouse-sens') as HTMLInputElement;
  sens.value = String(settings.mouseSens);
  document.getElementById('set-mouse-sens-val')!.textContent = `${settings.mouseSens}%`;
  const zoom = document.getElementById('set-zoom-speed') as HTMLInputElement;
  zoom.value = String(settings.zoomSpeed);
  document.getElementById('set-zoom-speed-val')!.textContent = `${settings.zoomSpeed}%`;
  (document.getElementById('set-show-fps') as HTMLInputElement).checked = settings.showFps;
  (document.getElementById('set-show-street') as HTMLInputElement).checked = settings.showStreet;
  // UI đợt 11 — mức đồ họa + nút fullscreen (nhãn theo trạng thái thật).
  (document.getElementById('set-graphics-quality') as HTMLSelectElement).value = settings.graphicsQuality;
  syncFullscreenButton();
  renderKeybindRows();
}

/** UI đợt 12 — mixer: hàng thanh trượt nhạc/ambient mờ đi khi
 *  checkbox tương ứng tắt (chỉ mờ, không disable — vẫn kéo được để
 *  đặt trước mức rồi bật lại). */
function syncMixerRows(): void {
  document.getElementById('set-music-volume-row')!.style.opacity = settings.musicOn ? '' : '0.45';
  document.getElementById('set-ambient-volume-row')!.style.opacity = settings.ambientOn ? '' : '0.45';
}

/** Vẽ bảng đổi phím trong modal Cài đặt (gọi mỗi lần mở modal + sau
 *  mỗi lần gán phím / khôi phục mặc định). Mỗi dòng: tên hành động
 *  + nút kbd hiện phím hiện tại; bấm nút thì chờ nhấn phím mới
 *  (Esc hủy). Dòng Shift + E chỉ là thông tin (theo phím Chạy +
 *  Tương tác), không gán được.
 *  UI đợt 14 — ô tìm kiếm trên bảng: chỉ vẽ hành động khớp
 *  keybindSearchQ (tên + nhóm + id, không dấu); nhóm nào không còn
 *  hành động khớp thì ẩn cả nhóm; không khớp gì thì báo trống. */
function renderKeybindRows(): void {
  const wrap = document.getElementById('set-keys')!;
  wrap.replaceChildren();
  let lastGroup = '';
  const shown = KEY_ACTIONS.filter((a) => keybindSearchMatch(a, keybindSearchQ));
  for (const a of shown) {
    if (a.group !== lastGroup) {
      lastGroup = a.group;
      const g = document.createElement('div');
      g.className = 'set-sec';
      g.textContent = a.group;
      wrap.appendChild(g);
    }
    const row = document.createElement('div');
    const label = document.createElement('span');
    label.textContent = a.label;
    const btn = document.createElement('button');
    btn.className = 'kb-btn' + (keybindListening === a.id ? ' listening' : '');
    btn.dataset.kbAction = a.id;
    btn.type = 'button';
    btn.textContent = keybindListening === a.id ? 'Nhấn phím…' : keyLabel(settings.keymap[a.id]);
    row.appendChild(label);
    row.appendChild(btn);
    wrap.appendChild(row);
  }
  // Shift + E: chó tha đồ / múc nước — theo phím Chạy + Tương tác.
  const infoShown = keybindSearchMatch({ label: 'Chó tha đồ / Múc nước', group: '' }, keybindSearchQ);
  if (infoShown) {
    const info = document.createElement('div');
    info.className = 'kb-info';
    const span = document.createElement('span');
    span.textContent = 'Chó tha đồ / Múc nước';
    const kbd = document.createElement('kbd');
    kbd.textContent = `${keyLabel(settings.keymap.sprint)} + ${keyLabel(settings.keymap.interact)}`;
    info.appendChild(span);
    info.appendChild(kbd);
    wrap.appendChild(info);
  }
  if (shown.length === 0 && !infoShown) {
    const empty = document.createElement('div');
    empty.className = 'kb-empty';
    empty.textContent = 'Không tìm thấy phím tắt nào.';
    wrap.appendChild(empty);
  }
}

/** Đồng bộ hint-line dưới HUD theo keymap hiện tại (gọi lúc boot qua
 *  applySettings + sau mỗi lần gán phím / khôi phục mặc định). */
function refreshHintLine(): void {
  document.querySelectorAll('.hint-line kbd[data-kb]').forEach((el) => {
    const k = (el as HTMLElement).dataset.kb!;
    if (k === 'move') {
      el.textContent = keyLabel(settings.keymap.moveUp) + keyLabel(settings.keymap.moveLeft) + keyLabel(settings.keymap.moveDown) + keyLabel(settings.keymap.moveRight);
    } else {
      el.textContent = keyLabel(settings.keymap[k as KeyAction]);
    }
  });
}

// UI đợt 8 — toastlog: toast đang hiện (cap 5) + nhật ký thông báo
// của phiên chơi hiện tại (không lưu save, tối đa 30 mục) + cờ
// chống spam cho 2 cảnh báo chạm ngưỡng (máu < 25, hết xăng).
let toastEls: HTMLElement[] = [];
let toastLog: ToastLogEntry[] = [];
let lowHpWarned = false;
let carFuelEmptyWarned = false;

function showToast(msg: string, level: ToastLevel = classifyToast(msg)): void {
  // Ghi nhật ký trước (kèm ngày/giờ game lúc toast hiện).
  toastLog = pushToastLog(toastLog, {
    msg,
    level,
    day: state.day,
    hour: Math.floor(state.gameMinutes / 60),
    minute: Math.floor(state.gameMinutes % 60),
  });
  const el = document.createElement('div');
  el.className = 'toast' + (level === 'critical' ? ' toast-critical' : level === 'hint' ? ' toast-hint' : '');
  el.textContent = msg;
  toastWrap.appendChild(el);
  toastEls.push(el);
  // Cap 5: toast cũ nhất mờ dần rồi xóa (không biến mất đột ngột).
  while (toastEls.length > TOAST_MAX_VISIBLE) {
    const old = toastEls.shift()!;
    old.classList.add('toast-leaving');
    setTimeout(() => old.remove(), TOAST_FADE_OUT_MS);
  }
  setTimeout(() => {
    el.remove();
    toastEls = toastEls.filter((e) => e !== el);
  }, toastLifetimeMs(level));
}

// --- UI đợt 10 — xpfb: floating +XP combat ---------------------------------
// Vị trí: neo theo tọa độ màn hình của nhân vật lúc XP tới (project
// như chấm zombie trên map, cùng cơ chế projectDots), bay lên + mờ
// sau 1,5s; không đè prompt [E] (đáy màn hình) hay hotbar. Gộp dồn:
// nhiều lần hạ cùng kỹ năng trong 1 giây thì 1 dòng hiện tổng.
const xpProjVec = new THREE.Vector3();
let xpFloatStates: XpFloatState[] = [];
const xpFloatEls = new Map<XpFloatState, HTMLElement>();

/** Tọa độ màn hình (px) để neo 1 dòng floating: trên đầu nhân vật
 *  56px, kẹp trong viewport để không chui dưới HUD trên/dưới. Nhân
 *  vật ngoài frustum (không xảy ra khi camera follow) thì về giữa
 *  màn hình. Dòng sau chồng lên trên dòng trước 26px. */
function xpFloatPos(): { x: number; y: number } {
  const w = window.innerWidth, h = window.innerHeight;
  xpProjVec.set(player.x, 2.0, player.z).project(camera);
  let x = w / 2, y = h / 2 - 60;
  if (xpProjVec.z <= 1) {
    x = (xpProjVec.x * 0.5 + 0.5) * w;
    y = (-xpProjVec.y * 0.5 + 0.5) * h - 56;
  }
  x = Math.max(70, Math.min(w - 70, x));
  y = Math.max(70, Math.min(h - 170, y)) - xpFloatEls.size * 26;
  return { x, y: Math.max(44, y) };
}

/** Hiện (hoặc gộp vào dòng đang hiện của cùng kỹ năng) 1 lần nhận XP
 *  combat. Label lấy đúng tên kỹ năng trong game (Cận chiến / Bắn
 *  súng) để khớp panel [K]. */
function showXpFloat(key: XpFloatSkill, amt: number): void {
  const now = performance.now();
  const { list, entry } = pushXpFloat(xpFloatStates, key, deep.skills[key].name, amt, now);
  xpFloatStates = list;
  // Dọn DOM của dòng đã hết lifetime (pushXpFloat đã cắt khỏi list).
  for (const [st, el] of [...xpFloatEls]) {
    if (!list.includes(st)) { el.remove(); xpFloatEls.delete(st); }
  }
  let el = xpFloatEls.get(entry);
  if (!el) {
    el = document.createElement('div');
    el.className = 'xp-float' + (key === 'aiming' ? ' xp-float-aim' : '');
    const pos = xpFloatPos();
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
    xpFloatsWrap.appendChild(el);
    xpFloatEls.set(entry, el);
  }
  el.textContent = xpFloatText(entry);
  // Tính khung hình ngay (không chờ frame sau) để float hiện ngay
  // trong cùng frame với cú đánh.
  tickXpFloats(now);
}

/** Cập nhật opacity + độ bay lên của mọi dòng floating đang hiện,
 *  theo tuổi wall-clock (gọi mỗi frame trong animate). Hết lifetime
 *  thì xóa khỏi DOM — không dùng setTimeout hẹn xóa (dưới tải nặng
 *  timer có thể trễ nhiều giây, frame sau vẫn dọn đúng lúc). */
function tickXpFloats(now: number): void {
  for (const st of [...xpFloatStates]) {
    const el = xpFloatEls.get(st);
    if (!el) continue;
    const age = now - st.startedAt;
    if (age >= XPFB_LIFETIME_MS) {
      el.remove(); xpFloatEls.delete(st);
      xpFloatStates = xpFloatStates.filter((s) => s !== st);
      continue;
    }
    const f = xpFloatFrame(age);
    el.style.opacity = String(f.opacity);
    el.style.transform = `translate(-50%, ${f.risePx}px)`;
  }
}
// UI đợt 10 — onboarding theo ngữ cảnh (xem onboard3d.ts): cờ hint đã
// hiện (lưu save qua fragment 'onboard', nhân vật mới về []).
let hintsShown: OnboardHintId[] = [];
/** Lần cuối kiểm tra gợi ý theo vị trí (wall-clock) — syncHud chạy
 *  mỗi khung hình nên throttle 1s để không đếm zombie mỗi frame. */
let lastOnboardCheckMs = 0;

/** Hiện 1 gợi ý lần đầu: đánh dấu đã hiện rồi bắn toast mức 'hint'
 *  (5s, viền vàng) — toast tự ghi vào nhật ký [J] như mọi toast. */
function showOnboardHint(id: OnboardHintId): void {
  if (!shouldShowHint(hintsShown, id)) return;
  hintsShown = markHintShown(hintsShown, id);
  showToast(onboardHintText(id, isTouchDevice), 'hint');
}

/** Kiểm tra 7 gợi ý theo vị trí/trạng thái (xe, máy phát, thú hoang,
 *  bầy zombie, chợ phiên, bờ nước, cảm lạnh) — gọi từ syncHud mỗi
 *  khung hình nhưng throttle 1s; `force` để autotest gọi trực tiếp
 *  không chờ throttle. 3 gợi ý theo hành động (súng/radio/chế tạo)
 *  nối ở đúng điểm mở/cầm, không qua đây. */
function checkOnboardHints(force = false): void {
  if (gamePhase !== 'playing') return;
  const now = performance.now();
  if (!force && now - lastOnboardCheckMs < ONBOARD_CHECK_THROTTLE_MS) return;
  lastOnboardCheckMs = now;
  const px = player.x;
  const pz = player.z;
  if (isHintShown(hintsShown, 'vehicle')) {
    // Đã hiện rồi thì không cần kiểm xe nữa (rẻ nhất nên kiểm trước).
  } else if (!drivingVehicle && vehicleMgr.findNearest(px, pz, ONBOARD_VEHICLE_RADIUS_M)) {
    showOnboardHint('vehicle');
  }
  if (shouldShowHint(hintsShown, 'generator')
    && placedGenerators.some((g) => g.zone === state.zoneSlug && withinRadius(px, pz, g.x, g.z, ONBOARD_GENERATOR_RADIUS_M))) {
    showOnboardHint('generator');
  }
  if (shouldShowHint(hintsShown, 'animal')
    && [...dogs, ...cats, ...chickens].some((a) => !a.tamed && a.alive && withinRadius(px, pz, a.x, a.z, ONBOARD_ANIMAL_RADIUS_M))) {
    showOnboardHint('animal');
  }
  if (shouldShowHint(hintsShown, 'horde')
    && isHorde(countWithinRadius(zombies.filter((z) => z.alive), px, pz, ONBOARD_HORDE_RADIUS_M))) {
    showOnboardHint('horde');
  }
  if (shouldShowHint(hintsShown, 'market') && marketAnchor
    && isMarketOpen(state.day, Math.floor(state.gameMinutes / 60))
    && withinRadius(px, pz, marketAnchor.x, marketAnchor.z, ONBOARD_MARKET_RADIUS_M)) {
    showOnboardHint('market');
  }
  if (shouldShowHint(hintsShown, 'fishing') && isNearWater()) showOnboardHint('fishing');
  if (shouldShowHint(hintsShown, 'cold') && coldState.stage !== 'none') showOnboardHint('cold');
}

/** Absolute game-minutes (day * 1440 + minutes): monotonic across
 *  the midnight wrap, used for the generator noise pulse. */
function absGameMinutes(): number {
  return (state.day - 1) * 1440 + state.gameMinutes;
}

// --- Three.js Renderer, Scene & Lights (F4map 3D Engine) --------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, graphicsPixelRatioCap(settings.graphicsQuality)));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = graphicsShadowsEnabled(settings.graphicsQuality);
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
// Đợt 21 warmhanoi: 1.15 → 1.08 — exposure cũ + nắng/hemi sáng làm cả
// khung trôi về be/xám (mắt thấy Bạch Mai trắng bệch). Giảm nhẹ để màu
// tường vàng giữ lại sau ACES; pin ở check_eyefix12 (đã đổi theo).
renderer.toneMappingExposure = 1.08;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe6eef5);
scene.fog = new THREE.FogExp2(0xe8eff5, 0.00045);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 3.0, 1600);

const hemiLight = new THREE.HemisphereLight(0xeaf4ff, 0x8896a8, 0.92);
scene.add(hemiLight);

// Đợt 21 warmhanoi: nắng ngày ngả vàng 0xffe9b8 (cũ 0xfffdf8 gần như
// trắng) — cùng exposure 1.08 + hemi bớt chói để phố vàng/ấm như ảnh
// hoàng hôn làm chuẩn, không trôi về be/xám.
const sunLight = new THREE.DirectionalLight(0xffe9b8, 1.38);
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

// --- Đợt 16 streetlife: sao + trăng ban đêm ------------------------------
// Trước đợt này trời đêm chỉ có fog đậm + đèn đường (grep stars/moon
// = 0). 1 Points (400 sao, vị trí deterministic theo seed) + 1 mặt
// trăng (plane 90m, canvas texture đĩa sáng + quầng), cùng nằm trong
// nhóm bám camera (skyNightGroup theo cam.target mỗi frame — vòm
// trời không bị bỏ lại khi người chơi đi xa). Chỉ hiện khi trời tối:
// opacity theo setNightFactor qua applySkyLighting (ngày 0, hoàng
// hôn 0.45, đêm 0.95). +2 draw call toàn cảnh (không theo quận).
// fog: false để sương đêm không nuốt sao/trăng; depthWrite false để
// quầng trăng không chặn sao phía sau.
function makeMoonTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,252,235,1)');
  g.addColorStop(0.26, 'rgba(255,252,235,1)');
  g.addColorStop(0.32, 'rgba(225,230,255,0.55)');
  g.addColorStop(0.55, 'rgba(200,210,255,0.18)');
  g.addColorStop(1, 'rgba(200,210,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(cv);
}
const skyNightGroup = new THREE.Group();
skyNightGroup.name = 'night-sky';
const starGeo = new THREE.BufferGeometry();
{
  const pts = starPositions();
  const arr = new Float32Array(pts.length * 3);
  pts.forEach((p, i) => { arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z; });
  starGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
}
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
const starPoints = new THREE.Points(starGeo, starMat);
starPoints.name = 'night-stars';
skyNightGroup.add(starPoints);
const moonTex = makeMoonTexture();
const moonMat = new THREE.MeshBasicMaterial({ map: moonTex ?? null, color: moonTex ? 0xffffff : 0xf4f1de, transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.DoubleSide });
const moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(MOON_SIZE, MOON_SIZE), moonMat);
moonMesh.name = 'night-moon';
{
  const mp = moonPosition();
  moonMesh.position.set(mp.x, mp.y, mp.z);
  moonMesh.lookAt(0, 0, 0);
}
skyNightGroup.add(moonMesh);
skyNightGroup.visible = false;
scene.add(skyNightGroup);
// Pha đèn giao thông hiện tại (đổi theo phút game — chỉ chạm
// instanceColor khi phase đổi, xem animate).
let lastTrafficPhase: TrafficPhase = 'green';

// --- 3D Survivor + Aim + Slash Arc ------------------------------------------
// Pillar A1: nhân vật có khớp (procedural, box + pivot như dog3d.ts —
// KHÔNG tải model ngoài): đầu + tóc, thân, ba-lô, 2 tay + 2 chân có
// pivot ở vai/hông để animation đi/chạy/cúi lén/vung vũ khí/giơ súng.
// Tay phải cầm vũ khí 3D theo state.equippedId (refreshPlayerWeapon
// chạy mỗi frame khi đổi đồ — xem animate). Đồ mặc (leather_vest...)
// KHÔNG có slot mặc trong dữ liệu (chỉ thụ động trong túi, xem
// biteDamageWithVest) nên không vẽ thêm gì lên model.
/** Đợt 21 herostand — texture 1 lần cho đĩa dưới chân người chơi:
 *  blob tối ở giữa (mờ dần, tan hết ở r 0,48m) + vòng vàng ở rìa
 *  (0,55–0,78m, khớp vòng chọn RingGeometry cũ). Canvas 256×256, UV
 *  của CircleGeometry map hình vuông bao quanh đĩa. */
function makePlayerGroundMarkerTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  // Blob: đen mờ ở tâm, tan hết ở r = 0,48m (0,62 × bán kính đĩa 0,78m).
  const blob = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  blob.addColorStop(0, 'rgba(0,0,0,0.55)');
  blob.addColorStop(0.45, 'rgba(0,0,0,0.30)');
  blob.addColorStop(0.62, 'rgba(0,0,0,0)');
  ctx.fillStyle = blob;
  ctx.fillRect(0, 0, S, S);
  // Vòng vàng: rìa 0,55–0,78m → 90–128px trên canvas.
  ctx.strokeStyle = '#f7d37a';
  ctx.lineWidth = 38;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 109, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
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
let dcCharPrevWalkPhase = 0;
let lastWeaponId: string | null | undefined = undefined;
/** Vật liệu gốc của rig (da/áo/quần/tóc) — giữ tham chiếu để
 *  applyAppearance() đổi màu theo ngoại hình đã chọn; đồ mặc ngoài
 *  (refreshPlayerClothing) phủ box lên trên nên không đụng tới đây. */
const playerBaseMats = {
  skin: null as unknown as THREE.MeshLambertMaterial,
  shirt: null as unknown as THREE.MeshLambertMaterial,
  pants: null as unknown as THREE.MeshLambertMaterial,
  hair: null as unknown as THREE.MeshLambertMaterial,
};
/** Nhóm vũ khí đeo sau lưng (xem refreshBackWeapon): katana/vũ khí
 *  cận chiến trong túi khi không cầm — chéo lưng sau ba lô. */
const playerBackWeapon = new THREE.Group();
let lastBackWeaponId: string | null | undefined = undefined;
{
  // Đợt 26 playernight — người chơi thấy được ban đêm: nâng emissive
  // lên 0x1a241c (cùng giá trị nightzombie đợt 25 đã chứng minh không
  // wash ban ngày) trên mọi material rig. ĐẦU NÂNG ĐƯỢC LUÔN (khác
  // zombie): blob shadow người chơi là đĩa texture riêng
  // (makePlayerGroundMarkerTexture), KHÔNG dùng chung material đầu
  // nên không sợ đĩa bóng phát sáng. applyAppearance chỉ đổi .color
  // nên emissive sống qua đổi ngoại hình.
  const skin = new THREE.MeshLambertMaterial({ color: 0xf2cfa8, emissive: 0x1a241c });
  const shirt = new THREE.MeshLambertMaterial({ color: 0x2f68a8, emissive: 0x1a241c });
  const pants = new THREE.MeshLambertMaterial({ color: 0x3a3f4a, emissive: 0x1a241c });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x1e1a16, emissive: 0x1a241c });
  Object.assign(playerBaseMats, { skin, shirt, pants, hair: hairMat });
  const packMat = new THREE.MeshLambertMaterial({ color: 0x5c4632, emissive: 0x1a241c });
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.6, 0.36), shirt);
  torso.position.y = 0.32; torso.castShadow = true;
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), packMat);
  pack.position.set(0, 0.34, -0.32); pack.castShadow = true;
  // Gắn nhãn bộ phận mới (đợt playerrig) để check/autotest tìm
  // đúng mesh: userData.playerrig = 'hairCap' | 'eye' | ...
  const tag = (m: THREE.Mesh, part: string): THREE.Mesh => { m.userData.playerrig = part; return m; };
  // Ba lô có chi tiết (đợt playerrig): 2 quai vai trước ngực + nắp
  // trên + túi ngoài sau lưng — vẫn hộp, nhưng có điểm bám cho mắt.
  const strapMat = new THREE.MeshLambertMaterial({ color: 0x3d2c17, emissive: 0x1a241c });
  const flapMat = new THREE.MeshLambertMaterial({ color: 0x4a3520, emissive: 0x1a241c });
  const strapL = tag(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.03), strapMat), 'strap');
  strapL.position.set(-0.18, 0.4, 0.195); strapL.castShadow = true;
  const strapR = tag(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.03), strapMat), 'strap');
  strapR.position.set(0.18, 0.4, 0.195); strapR.castShadow = true;
  const packFlap = tag(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.26), flapMat), 'packFlap');
  packFlap.position.set(0, 0.66, -0.32); packFlap.castShadow = true;
  const packPocket = tag(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.06), packMat), 'packPocket');
  packPocket.position.set(0, 0.22, -0.46); packPocket.castShadow = true;
  // Cổ trụ da ngắn + đầu nhỏ lại (r 0,24) cho bớt chibi.
  const neck = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 8), skin), 'neck');
  neck.position.y = 0.7; neck.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skin);
  head.position.y = 0.92; head.castShadow = true;
  // Mắt v2 (tròng trắng + con ngươi): mắt đen đơn thuần r 0,028
  // chìm gần hết trong đầu (tâm z 0,215, mặt đầu ở z ~0,222 nên
  // chỉ lồi ~0,02) nên ở zoom chơi chỉ thấy lờ mờ; tròng trắng
  // r 0,046 lồi ~0,024 + con ngươi r 0,028 lồi thêm ~0,009 mới
  // đọc rõ 2 mắt ở cỡ thật. Con ngươi dẹt theo z (scale 0,7) để
  // ngồi trên mặt tròng trắng thay vì lồi hẳn ra như hạt.
  const eyeWhiteMat = new THREE.MeshLambertMaterial({ color: 0xf5f0e6 });
  const eyeMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
  const eyeWhiteL = tag(new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), eyeWhiteMat), 'eyeWhite');
  eyeWhiteL.position.set(-0.085, 0.03, 0.2);
  const eyeWhiteR = tag(new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), eyeWhiteMat), 'eyeWhite');
  eyeWhiteR.position.set(0.085, 0.03, 0.2);
  const eyeL = tag(new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat), 'eye');
  eyeL.position.set(-0.085, 0.03, 0.235);
  eyeL.scale.set(1, 1, 0.7);
  const eyeR = tag(new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat), 'eye');
  eyeR.position.set(0.085, 0.03, 0.235);
  eyeR.scale.set(1, 1, 0.7);
  head.add(eyeWhiteL, eyeWhiteR, eyeL, eyeR);
  // Tóc bo tròn ôm đầu (đợt playerrig): mũ tóc nửa cầu r 0,26 che
  // kín đỉnh (đầu r 0,24) + gáy bo tròn phía sau — bỏ hộp nắp cũ
  // vốn rộng hơn đầu và để đỉnh cầu lòi ra như đốm hói.
  const hair = new THREE.Group();
  const hairCap = tag(new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), hairMat), 'hairCap');
  hairCap.position.y = 0.01; hairCap.castShadow = true;
  const hairNape = tag(new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), hairMat), 'hairNape');
  hairNape.scale.set(0.98, 0.92, 0.72);
  hairNape.position.set(0, -0.04, -0.1); hairNape.castShadow = true;
  hair.add(hairCap, hairNape);
  hair.position.y = 0.92;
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
  // Tay da + giày tách màu khỏi quần (đợt playerrig): bàn tay hộp
  // da cuối pivot tay, giày da nâu sáng cuối pivot chân. Giày v1
  // nâu sẫm 0x2a2320 quá gần quần 0x3a3f4a (cả hai đều tối) nên ở
  // zoom chơi vẫn lẫn; nâu sáng 0x8a6b46 sáng + ấm hẳn so với quần
  // tối lạnh, đọc rõ ngay ở cỡ thật.
  const handL = tag(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.18), skin), 'hand');
  handL.position.set(0, -0.74, 0); handL.castShadow = true;
  const handR = tag(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.18), skin), 'hand');
  handR.position.set(0, -0.74, 0); handR.castShadow = true;
  armL.add(handL); armR.add(handR);
  // Giày v2: chỉ đổi màu vẫn chưa đủ — camera nhìn từ trên cao
  // nên mặt trên giày bị chân che gần hết, mũi giày chỉ thò 0,04
  // trước chân; ở zoom chơi phần nâu sáng còn lại quá nhỏ, lại
  // nằm trong vùng tối nên vẫn lẫn với quần. Giày to hơn (0,28 ×
  // 0,38, mũi thò 0,10 trước chân) + nâu sáng hơn 0xa67c52 thì
  // mũi giày nâu đọc rõ ngay ở zoom chơi, vẫn là giày da thường.
  const shoeMat = new THREE.MeshLambertMaterial({ color: 0xa67c52, emissive: 0x1a241c });
  const shoeL = tag(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.38), shoeMat), 'shoe');
  shoeL.position.set(0, -0.86, 0.03); shoeL.castShadow = true;
  const shoeR = tag(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.38), shoeMat), 'shoe');
  shoeR.position.set(0, -0.86, 0.03); shoeR.castShadow = true;
  legL.add(shoeL); legR.add(shoeR);
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.68, 0.06);
  armR.add(weapon);
  hips.add(torso, pack, strapL, strapR, packFlap, packPocket, neck, head, hair, armL, armR, legL, legR);
  // Vũ khí đeo sau lưng: chéo từ vai phải xuống hông trái, sau ba
  // lô (ba lô chiếm z −0,20..−0,44 nên đặt z −0,62 cho lưỡi không bị
  // ba lô che khuất khi nhìn từ trên cao; nghiêng −0,8 để đầu lưỡi
  // thò ra ngoài silhouette thân, đọc được rõ là katana/vũ khí).
  playerBackWeapon.position.set(0, 0.6, -0.62);
  playerBackWeapon.rotation.z = -0.8;
  // Phóng to 1,4× chỉ cho nhóm đeo lưng (mesh tay giữ nguyên):
  // lưỡi katana gốc chỉ rộng 0,05m nên ở zoom chơi (~1px) không
  // đọc được; phóng to thì lưỡi ~2px + dài ~40px, nhìn rõ chéo
  // sau lưng mà không đổi số liệu món đồ.
  playerBackWeapon.scale.setScalar(1.4);
  hips.add(playerBackWeapon);
  // Đợt 21 herostand — vòng chọn + blob shadow chung 1 mesh (+0 draw
  // call): đĩa CircleGeometry với texture canvas vẽ 1 lần — blob tối
  // ở giữa (tách người chơi khỏi mặt đường) + vòng vàng ở rìa (giữ
  // như RingGeometry 0.55–0.78 cũ). depthWrite false để vùng trong
  // suốt không chặn đất phía dưới.
  const groundMarkerTex = makePlayerGroundMarkerTexture();
  const ring = new THREE.Mesh(new THREE.CircleGeometry(0.78, 24), new THREE.MeshBasicMaterial({ map: groundMarkerTex ?? null, color: groundMarkerTex ? 0xffffff : 0xf7d37a, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.18;
  playerGroup.add(hips, ring);
  Object.assign(playerRig, { hips, torso, head, hair, armL, armR, legL, legR, weapon });
}
scene.add(playerGroup);

/** Dựng mesh vũ khí theo id vào 1 nhóm — dùng chung cho tay phải
 *  (refreshPlayerWeapon) và lưng (refreshBackWeapon): cùng hình dạng
 *  theo họ vũ khí, chỉ khác vị trí/góc đặt của nhóm cha. Không bịa
 *  item mới: mọi id đều có trong ITEMS. */
function buildWeaponMeshes(id: string, target: THREE.Group): void {
  const def = ITEMS[id];
  if (!def || def.kind !== 'weapon') return;
  // Đợt 26 playernight: vũ khí cầm tay/đeo lưng cũng phải đọc được
  // ban đêm (cùng emissive 0x1a241c như rig); thép sáng sẵn vẫn giữ
  // nguyên màu, chỉ cộng emissive nhẹ.
  const steel = new THREE.MeshLambertMaterial({ color: 0xb9c0c8, emissive: 0x1a241c });
  const darkSteel = new THREE.MeshLambertMaterial({ color: 0x6e7680, emissive: 0x1a241c });
  const wood = new THREE.MeshLambertMaterial({ color: 0x7a5230, emissive: 0x1a241c });
  const gunmetal = new THREE.MeshLambertMaterial({ color: 0x2c2f33, emissive: 0x1a241c });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rz = 0): void => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true;
    target.add(m);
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
    if (id === 'katana') {
      // Đốc kiếm tsuba (đợt playerrig): đĩa tròn giữa cán và lưỡi,
      // đọc được là kiếm ở zoom chơi cả khi cầm tay lẫn đeo lưng.
      const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 12), darkSteel);
      tsuba.position.set(0, -0.12 - handleLen, 0); tsuba.castShadow = true;
      tsuba.userData.playerrig = 'tsuba';
      target.add(tsuba);
    }
    add(new THREE.BoxGeometry(id === 'katana' ? 0.07 : 0.09, bladeLen, 0.03), steel, 0, -0.12 - handleLen - bladeLen / 2, 0);
  }
}

/** Vũ khí 3D trên tay phải theo state.equippedId — box đơn giản
 *  theo họ vũ khí (lưỡi dài / cán dài / súng / cung), không bịa
 *  item mới: mọi id đều có trong ITEMS. Tay không → không có mesh. */
function refreshPlayerWeapon(): void {
  const w = playerRig.weapon;
  while (w.children.length > 0) w.remove(w.children[0]);
  const id = state.equippedId;
  if (!id) return;
  buildWeaponMeshes(id, w);
}

/** Áp ngoại hình hiện tại lên vật liệu gốc của rig (da/tóc/áo/
 *  quần) + vẽ lại vũ khí đeo lưng. Gọi khi tạo nhân vật mới, sau
 *  load save (fragment restore) và khi test đổi ngoại hình. */
function applyAppearance(): void {
  playerBaseMats.skin.color.setHex(appearance.skin);
  playerBaseMats.hair.color.setHex(appearance.hair);
  playerBaseMats.shirt.color.setHex(appearance.shirt);
  playerBaseMats.pants.color.setHex(appearance.pants);
  refreshBackWeapon();
}

/** Vũ khí cận chiến đeo sau lưng lúc này (null = lưng trống): đang
 *  cầm cận chiến thì lưng trống; đang cầm súng thì cận chiến trong
 *  túi vẫn đeo lưng được; tay không thì đeo món tốt nhất trong túi. */
function backWeaponIdNow(): string | null {
  const ownedMelee = inv.stacks
    .filter((st) => ITEMS[st.id]?.kind === 'weapon' && ITEMS[st.id]?.melee)
    .map((st) => st.id);
  return pickBackWeaponId(ownedMelee, state.equippedId);
}

/** Vẽ lại vũ khí đeo lưng (chỉ build lại khi id đổi — như
 *  refreshPlayerWeapon; gọi mỗi frame trong updatePlayerRig nên
 *  nhặt/vứt/cầm/cất vũ khí đều cập nhật ngay). */
function refreshBackWeapon(): void {
  const id = backWeaponIdNow();
  if (id === lastBackWeaponId) return;
  lastBackWeaponId = id;
  const g = playerBackWeapon;
  while (g.children.length > 0) g.remove(g.children[0]);
  if (id) buildWeaponMeshes(id, g);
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
    // Đợt 26 playernight: đồ mặc tạo material mới mỗi lần nên phải
    // set emissive ngay trong add() — không thì phần cơ thể mặc đồ
    // (thân/tay/chân — gần hết người) vẫn tối ban đêm.
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive: 0x1a241c }));
    m.position.set(x, y, z); m.castShadow = true; m.userData[tag] = true;
    parent.add(m);
  };
  const worn = clothingWorn;
  // Đầu: mũ bảo hiểm (vỏ + vành) / mũ len (trùm kín đầu).
  // Đợt playerrig: đầu dời lên 0,82 → 0,92 nên vỏ/vành/mũ len
  // dời theo +0,10 để vẫn ôm đúng đỉnh đầu.
  if (worn.head?.id === 'moto_helmet') {
    add(playerRig.hips, new THREE.BoxGeometry(0.56, 0.2, 0.56), 0x8a1f1f, 0, 1.08, 0);
    add(playerRig.hips, new THREE.BoxGeometry(0.62, 0.05, 0.62), 0x8a1f1f, 0, 0.98, 0);
  } else if (worn.head?.id === 'winter_beanie') {
    add(playerRig.hips, new THREE.BoxGeometry(0.54, 0.2, 0.54), 0x3d5a80, 0, 1.06, 0);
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
  // Túi/cầm thay đổi → vũ khí đeo lưng đổi theo (refreshBackWeapon
  // tự early-return khi id không đổi nên gọi mỗi frame vẫn rẻ).
  refreshBackWeapon();
}

// Pillar A1: lén lút [Ctrl] là TOGGLE (bấm 1 lần bật, bấm nữa tắt).
// Tốc ×0.56, bước chân ồn 8m → 3m, tầm nhìn zombie ×0.55 (xem
// stealth3d.ts + zombieAi3d.ts). Shift (chạy) hoặc lên xe tự đứng
// dậy — xem animate. Không lưu save (trạng thái phiên chơi).
let sneaking = false;
/** Đợt 16 — tích lũy XP di chuyển theo phiên (không lưu save,
 *  như trạng thái lén lút); reset khi tạo nhân vật mới. */
let moveXpState = freshMoveXp();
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

// Đợt 4 — chợ phiên: mesh quầy chợ ở Hồ Gươm — người bán áo đỏ +
// nón lá + bàn hàng + mái che xanh lá + vòng xanh lá trên mặt đất
// (khác thương nhân áo vàng + NPC xanh lá + quest xanh biển);
// chỉ hiện khi chợ đang mở cửa ở Phố Cổ (refreshMarketVisual
// điều khiển — ngoài giờ / quận khác thì ẩn).
const marketGroup = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.85, 6, 10), new THREE.MeshLambertMaterial({ color: 0xc0392b }));
  body.position.y = 0.88; body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), new THREE.MeshLambertMaterial({ color: 0xf2cfa8 }));
  head.position.y = 1.66; head.castShadow = true;
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 12), new THREE.MeshLambertMaterial({ color: 0xe8d27a }));
  hat.position.y = 1.94; hat.castShadow = true;
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.75, 0.8), new THREE.MeshLambertMaterial({ color: 0x8a5a2b }));
  table.position.set(1.2, 0.38, 0); table.castShadow = true;
  const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), new THREE.MeshLambertMaterial({ color: 0x555555 }));
  poleL.position.set(0.45, 0.75, -0.35);
  const poleR = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), new THREE.MeshLambertMaterial({ color: 0x555555 }));
  poleR.position.set(1.95, 0.75, -0.35);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 1.1), new THREE.MeshLambertMaterial({ color: 0x27ae60 }));
  canopy.position.set(1.2, 1.55, 0); canopy.rotation.z = 0.12; canopy.castShadow = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 24), new THREE.MeshBasicMaterial({ color: 0x51ff7a, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.18;
  marketGroup.add(body, head, hat, table, poleL, poleR, canopy, ring);
}
marketGroup.visible = false;
scene.add(marketGroup);

// Đợt 5 — chợ đen ban đêm: mesh quầy chợ đen ở Ga Hà Nội — người
// bán áo tối + mũ lưỡi trai đen + bàn hàng + đèn lồng vàng mờ +
// vòng tím trên mặt đất (khác thương nhân áo vàng + chợ phiên áo
// đỏ); chỉ hiện khi chợ đang mở cửa ở Ga Hà Nội
// (refreshBlackMarketVisual điều khiển — ban ngày / quận khác thì ẩn).
const blackMarketGroup = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.85, 6, 10), new THREE.MeshLambertMaterial({ color: 0x1a1a2e }));
  body.position.y = 0.88; body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), new THREE.MeshLambertMaterial({ color: 0xf2cfa8 }));
  head.position.y = 1.66; head.castShadow = true;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.1, 12), new THREE.MeshLambertMaterial({ color: 0x0d0d0d }));
  cap.position.y = 1.88; cap.castShadow = true;
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.75, 0.8), new THREE.MeshLambertMaterial({ color: 0x3a2a1a }));
  table.position.set(1.2, 0.38, 0); table.castShadow = true;
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
  lantern.position.set(1.2, 1.05, 0);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 24), new THREE.MeshBasicMaterial({ color: 0x9b59b6, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.18;
  blackMarketGroup.add(body, head, cap, table, lantern, ring);
}
blackMarketGroup.visible = false;
scene.add(blackMarketGroup);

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
  /** Đợt 6-traps2: bẫy phòng thủ — phút game tuyệt đối tới khi hết
   *  kẹt chân (hố gai); mốc ms thật tới khi hết choáng (rào điện);
   *  mốc ms thật tới khi dính bẫy lại được; id các hố gai đã dính
   *  (đã "thấy" — lần sau đi qua có 50% né). Chỉ sống trong phiên
   *  chơi (zombie không lưu save). */
  snareUntilAbsMin?: number;
  stunUntilMs?: number;
  trapCdUntilMs?: number;
  seenPits?: Set<number>;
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
/** Q16: scratch tái dùng cho các queryRadius nóng chưa truyền out
 *  (mỗi site 1 mảng riêng — query lồng nhau qua combat.damage →
 *  alert → emitNoise dùng scratch riêng của emitNoise nên không
 *  phá mảng ngoài đang duyệt; snapshot vẫn giữ vì id đã copy vào
 *  mảng lúc query, zombie chết giữa chừng không ảnh hưởng vòng lặp). */
const nearestZombieScratch: number[] = [];
const fireQueryScratch: number[] = [];
// Danh tiếng: scratch riêng cho query đếm zombie vây quanh người
// chơi lúc xét cứu viện (không dùng chung nearestZombieScratch vì
// rescue chạy trong animate, tránh phá mảng đang duyệt ở nơi khác).
const repRescueScratch: number[] = [];
// (npcQueryScratch đã dời vào worldSim3d.ts cùng callback NPC bắn — S10d.)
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
/** AI zombie sâu (nghe / điều tra / đập cửa / bầy đàn) — xem zombieAi3d.ts. */
const zombieAi = new ZombieAi3D();
/** Bộ tích lũy tiếng máy xe (phát tiếng ồn mỗi 0.5s khi đang lái nhanh). */
let carNoiseAcc = 0;
/** Thời điểm (ms) có tiếng đập cửa/kính gần nhất — hiện moodle 8s. */
let lastDoorBangAtMs = 0;
const zombieHeadMesh = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.3, 8, 8),
  new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x0c0f0c }),
  MAX_ZOMBIES * 2,
);
const zombieBodyMesh = new THREE.InstancedMesh(
  new THREE.CapsuleGeometry(0.36, 0.82, 5, 8),
  new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x1a241c }),
  MAX_ZOMBIES,
);
const zombieArmsMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.66, 0.18, 0.5),
  new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x1a241c }),
  MAX_ZOMBIES,
);
// Đợt 21 herostand — blob shadow dưới chân zombie: instance phụ của
// head mesh (quả cầu dẹt = đĩa ellipse tối), index i + offset, +0
// draw call (không thêm mesh). Head mesh = 2× slot (256 đầu + 256
// bóng), thân/tay giữ 256 slot. Đợt 25 nightzombie — emissive chia
// 2 mức: thân/tay 0x1a241c để zombie đọc được ban đêm (trước
// 0x0c0f0c ~5% sáng, chìm hẳn vào nền tối — ảnh đêm đợt 24); ĐẦU
// GIỮ 0x0c0f0c vì blob shadow dùng chung material đầu — nâng đầu
// là đĩa bóng dưới chân cũng phát sáng thành vũng xanh trên đất.
// Đầu tối chấp nhận được: thân (to nhất) + tay duỗi đã đọc ra hình
// zombie; xác zombie (màu Z_DEAD, chung 3 mesh) cũng sáng nhẹ hơn
// ban đêm, dễ tìm xác để lột đồ. Ban ngày emissive cộng đều nên
// 0x1a241c đã đối chiếu ảnh ngày (không wash màu áo).
const ZOMBIE_SHADOW_OFFSET = MAX_ZOMBIES;
// Đợt 21 herostand — BUG CÓ SẴN (không phải do hướng này): zombie
// không render trong chơi thật dù matrix/color đúng. Three.js tính
// boundingSphere của InstancedMesh 1 LẦN rồi cache — lần render đầu
// ở menu (scenic) mọi instance còn là matrix identity nên sphere
// thành quả cầu r=0,3m ở gốc tọa độ (0,0,0); vào game camera nhìn
// người chơi (cách gốc ~50m) thì cả mesh bị frustum-cull khi gốc ra
// khỏi khung. Đã đo thật: boundingSphere {center:[0,0,0], r:0,3},
// player (-46,-23), không zombie nào thấy trong mọi ảnh chụp (cả
// master lẫn nhánh này). Sửa: tắt frustum culling trên 3 mesh zombie
// (instance động khắp quận nên culling theo 1 sphere không có nghĩa;
// vẫn 3 draw call như cũ, không thêm call).
zombieHeadMesh.frustumCulled = false;
zombieBodyMesh.frustumCulled = false;
zombieArmsMesh.frustumCulled = false;
zombieHeadMesh.castShadow = true;
zombieBodyMesh.castShadow = true;
zombieArmsMesh.castShadow = true;
scene.add(zombieHeadMesh, zombieBodyMesh, zombieArmsMesh);
// Đợt 37 dsanimal — billboard zombie 2D kiểu DS thay 3 mesh zombie
// (đợt 41: mặc định BẬT, ?dsanimal=0 → null, zombie 3D cũ giữ nguyên). Đợt 38:
// 4 mesh riêng theo hướng (trước/sau/trái/phải — InstancedMesh chỉ có
// 1 map, +4 draw call khi bật thay vì +1). Blob shadow dưới chân giữ
// nguyên qua setZombieShadow (ghi vào headMesh, độc lập với thân/tay 3D).
const dsZombieMeshes: DsZombieMeshes | null = createDsZombieMeshes(MAX_ZOMBIES);
if (dsZombieMeshes) for (const m of Object.values(dsZombieMeshes)) scene.add(m);
// Đợt 42 dscar — xe con 4 hướng billboard DS (mặc định BẬT,
// ?dscar=0 → null, xe 3D cũ giữ nguyên): xe LÁI ĐƯỢC 4 mesh theo hướng
// + 1 blob (slot = index trong vehicleMgr.vehicles, tối đa 32 xe —
// spawnForMap tối đa 31 xe/quận) + xe ĐỖ 4 mesh + 1 blob (slot = index
// trong cityResult.street.parkedCars, cap PARKED_CAR_MAX = 450).
// Xe lái cập nhật mỗi frame (di chuyển + đổi hướng theo camera); xe đỗ
// tĩnh nên ghi đủ 1 lần khi đổi quận + chỉ làm mới xe trong 160m quanh
// camera mỗi frame (refreshDsParkedCars, xem dưới).
const DS_CAR_MAX = 32;
const dsCarMeshes: DsCarMeshes | null = createDsCarMeshes(DS_CAR_MAX, 'dscar');
if (dsCarMeshes) for (const m of Object.values(dsCarMeshes)) scene.add(m);
const dsCarBlobMesh: THREE.InstancedMesh | null = createDsCarBlobMesh(DS_CAR_MAX, 'dscar-blob');
if (dsCarBlobMesh) scene.add(dsCarBlobMesh);
const dsParkedCarMeshes: DsCarMeshes | null = createDsCarMeshes(PARKED_CAR_MAX, 'dscar-parked');
if (dsParkedCarMeshes) for (const m of Object.values(dsParkedCarMeshes)) scene.add(m);
const dsParkedCarBlobMesh: THREE.InstancedMesh | null = createDsCarBlobMesh(PARKED_CAR_MAX, 'dscar-parked-blob');
if (dsParkedCarBlobMesh) scene.add(dsParkedCarBlobMesh);
// Đợt 43 dsmotorbike — xe máy LÁI ĐƯỢC 4 hướng billboard DS (mặc định
// BẬT, ?dsmotorbike=0 → null, xe 3D cũ giữ nguyên): 4 mesh theo hướng
// + 1 blob (slot = index trong vehicleMgr.vehicles, tối đa 32 xe —
// spawnForMap tối đa 31 xe/quận, chung slot với xe con nhưng mesh
// riêng nên không đụng). Xe máy đỗ trang trí vào hệ này từ đợt 44
// (dsparkedbike, refreshDsParkedBikes — xem dưới).
const DS_MOTORBIKE_MAX = 32;
const dsMotorbikeMeshes: DsMotorbikeMeshes | null = createDsMotorbikeMeshes(DS_MOTORBIKE_MAX, 'dsmotorbike');
if (dsMotorbikeMeshes) for (const m of Object.values(dsMotorbikeMeshes)) scene.add(m);
const dsMotorbikeBlobMesh: THREE.InstancedMesh | null = createDsMotorbikeBlobMesh(DS_MOTORBIKE_MAX, 'dsmotorbike-blob');
if (dsMotorbikeBlobMesh) scene.add(dsMotorbikeBlobMesh);
// Đợt 44 dsparkedbike — xe máy ĐỖ trang trí 4 hướng billboard DS,
// DÙNG LẠI hệ dsmotorbike3d.ts (không file mới, không art mới, cờ
// chung ?dsmotorbike=0): 4 mesh theo hướng, KHÔNG blob riêng (+4 draw
// call đúng — xe đỗ bake cũ cũng không có blob, plane gốc chạm đất).
// Slot = index trong cityResult.shopFrontProps.motorbikes, cap
// SHOP_MOTORBIKE_MAX = 300/quận; màu theo bk.color (bảng màu xe đỗ
// MOTORBIKE_COLORS, khác BIKE_COLORS của xe lái được). Xe đỗ tĩnh nên
// ghi đủ 1 lần khi đổi quận + chỉ làm mới xe trong 160m quanh camera
// mỗi frame (refreshDsParkedBikes, như xe con đỗ đợt 42).
const dsParkedBikeMeshes: DsMotorbikeMeshes | null = createDsMotorbikeMeshes(SHOP_MOTORBIKE_MAX, 'dsparkedbike');
if (dsParkedBikeMeshes) for (const m of Object.values(dsParkedBikeMeshes)) scene.add(m);
// Đợt 45 dstruck — xe tải ĐỖ trang trí 4 hướng billboard DS (CHỈ xe
// đỗ — xe tải không tồn tại trong game 3D nên không có xe lái/bake cũ):
// 4 mesh theo hướng + 1 blob (xe to 6,5×2,3m nên CÓ blob riêng, như xe
// con đỗ — khác xe máy đỗ đợt 44 không blob). Đợt BIẾN THỂ THÙNG: 4
// mesh × 3 biến thể (xem dưới). Slot = index trong
// cityResult.street.parkedTrucks, cap PARKED_TRUCK_MAX = 80/quận; màu
// theo tk.color (bảng màu xe đỗ PARKED_TRUCK_COLORS, y hệt xe con) —

// Xe đỗ tĩnh nên ghi đủ 1 lần khi đổi quận + chỉ làm mới xe trong 160m
// quanh camera mỗi frame (refreshDsParkedTrucks, như xe con đỗ đợt 42).
// Cờ riêng ?dstruck=0 (DSTRUCK_ENABLED): cờ tắt thì xe tải đỗ BIẾN
// MẤT HẲN (không có mesh 3D cũ để về).
// Đợt BIẾN THỂ THÙNG — xe tải ĐỖ thêm 2 biến thể thùng (bạt xanh /
// trắng có logo, xem dstruck3d.ts): 3 bộ mesh riêng theo biến thể
// (12 mesh + 1 blob chung, draw call xe đỗ 5 → 13; blob không chia
// theo biến thể vì bóng không phụ thuộc màu thùng). Prefix
// 'dstruck-parked-closed' / '-tarp' / '-white'; xe lái giữ 1 bộ
// thùng xám gốc ở dưới (createDsTruckMeshes không truyền variant).
const DS_TRUCK_BOXES: DsTruckBox[] = ['closed', 'tarp', 'white'];
const dsParkedTruckMeshesByBox: Record<DsTruckBox, DsTruckMeshes | null> = {
  closed: createDsTruckMeshes(PARKED_TRUCK_MAX, 'dstruck-parked-closed', 'closed'),
  tarp: createDsTruckMeshes(PARKED_TRUCK_MAX, 'dstruck-parked-tarp', 'tarp'),
  white: createDsTruckMeshes(PARKED_TRUCK_MAX, 'dstruck-parked-white', 'white'),
};
for (const box of DS_TRUCK_BOXES) {
  const meshes = dsParkedTruckMeshesByBox[box];
  if (meshes) for (const m of Object.values(meshes)) scene.add(m);
}
const dsParkedTruckBlobMesh: THREE.InstancedMesh | null = createDsTruckBlobMesh(PARKED_TRUCK_MAX, 'dstruck-parked-blob');
if (dsParkedTruckBlobMesh) scene.add(dsParkedTruckBlobMesh);
// Đợt 46 dstruckdrive — xe tải LÁI ĐƯỢC 4 hướng billboard DS, DÙNG
// LẠI hệ dstruck3d.ts + art 4 hướng đợt 45 (không art mới): 4 mesh
// theo hướng + 1 blob (slot = index trong vehicleMgr.vehicles, tối
// đa 35 xe/quận nên DS_TRUCK_MAX = 40, chung slot với xe con/xe máy
// nhưng mesh riêng nên không đụng). Cờ CHUNG ?dstruck=0 với xe tải
// đỗ (DSTRUCK_ENABLED): cờ tắt thì xe tải lái vẫn lái được nhưng VÔ
// HÌNH (không có mesh 3D cũ để về — như xe đỗ đợt 45 biến mất hẳn).
// Prefix 'dstruckdrive-*' (không phải 'dstruck-*') để bộ đếm
// autotest dstruck (startsWith('dstruck-') + dstruck-parked-*) không
// đếm nhầm xe lái vào xe đỗ.
const DS_TRUCK_MAX = 40;
const dsTruckMeshes: DsTruckMeshes | null = createDsTruckMeshes(DS_TRUCK_MAX, 'dstruckdrive');
if (dsTruckMeshes) for (const m of Object.values(dsTruckMeshes)) scene.add(m);
const dsTruckBlobMesh: THREE.InstancedMesh | null = createDsTruckBlobMesh(DS_TRUCK_MAX, 'dstruckdrive-blob');
if (dsTruckBlobMesh) scene.add(dsTruckBlobMesh);
// Đợt 48 dsbicycle — xe đạp LÁI ĐƯỢC 4 hướng billboard DS, DÙNG
// LẠI hệ dsmotorbike3d.ts (đổi tên/size/file/cờ): 4 mesh theo hướng
// + 1 blob (slot = index trong vehicleMgr.vehicles, tối đa 35
// xe/quận — tổng xe tối đa 35 = 1+21+9+4, xe đạp ở index 22–30 —
// nên DS_BICYCLE_MAX = 40 bao hết slot như DS_TRUCK_MAX = 40).
// Cờ riêng ?dsbicycle=0 (DSBICYCLE_ENABLED): cờ tắt thì xe đạp giữ
// mesh 3D cũ. Prefix 'dsbicycle-*'. Billboard không nằm trong group
// thành phố nên không đụng cap CITY_DRAW_CALLS_CAP 26 (như đợt 47).
const DS_BICYCLE_MAX = 40;
const dsBicycleMeshes: DsBicycleMeshes | null = createDsBicycleMeshes(DS_BICYCLE_MAX, 'dsbicycle');
if (dsBicycleMeshes) for (const m of Object.values(dsBicycleMeshes)) scene.add(m);
const dsBicycleBlobMesh: THREE.InstancedMesh | null = createDsBicycleBlobMesh(DS_BICYCLE_MAX, 'dsbicycle-blob');
if (dsBicycleBlobMesh) scene.add(dsBicycleBlobMesh);
// Nhân vật Dead Cells thành billboard 8 hướng (dcchar, opt-in
// ?dcchar=1 — mặc định TẮT, rig 3D giữ nguyên): 1 Mesh thường + đổi
// .map theo hướng/frame + 1 blob (chỉ 1 người chơi nên không
// InstancedMesh). Billboard không nằm trong group thành phố nên
// không đụng cap CITY_DRAW_CALLS_CAP 26 (như đợt 47).
const dcCharMesh: THREE.Mesh | null = createDcCharMesh();
if (dcCharMesh) scene.add(dcCharMesh);
const dcCharBlobMesh: THREE.Mesh | null = createDcCharBlobMesh();
if (dcCharBlobMesh) scene.add(dcCharBlobMesh);

/**
 * Đợt 42 dscar — ghi billboard xe LÁI ĐƯỢC mỗi frame (xe con kind
 * 'car' theo slot = index vehicles; xe máy/xe đạp/tải giấu slot —
 * đợt 43 xe máy, đợt 46 xe tải, đợt 48 xe đạp đã sang billboard
 * riêng). Hướng theo camera (dsCarDirFor), màu theo v.colorHex,
 * blob ellipse 1,05×2,1m xoay theo yaw. Chỉ chạy khi cờ bật.
 */
function refreshDsCars(): void {
  if (!dsCarMeshes || !DSCAR_ENABLED) return;
  const cam = camera.position;
  const vs = vehicleMgr.vehicles;
  for (let i = 0; i < DS_CAR_MAX; i++) {
    const v = vs[i];
    if (!v || v.kind !== 'car') {
      hideDsCarInstance(dsCarMeshes, i);
      if (dsCarBlobMesh) hideDsCarBlobInstance(dsCarBlobMesh, i);
      continue;
    }
    setDsCarInstance(dsCarMeshes, i, dsCarDirFor(v.yaw, v.x, v.z, cam.x, cam.z), v.x, v.z, v.colorHex);
    if (dsCarBlobMesh) setDsCarBlobInstance(dsCarBlobMesh, i, v.x, v.z, v.yaw, 1.05, 2.1);
  }
  for (const m of Object.values(dsCarMeshes)) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  if (dsCarBlobMesh) dsCarBlobMesh.instanceMatrix.needsUpdate = true;
}

/**
 * Đợt 43 dsmotorbike — ghi billboard xe máy LÁI ĐƯỢC mỗi frame (xe
 * máy kind 'motorbike' theo slot = index vehicles; xe con/xe đạp giấu
 * slot). Hướng theo camera (dsMotorbikeDirFor), màu theo v.colorHex,
 * blob ellipse 0,35×0,95m xoay theo yaw (xe 0,69m rộng × 1,91m dài).
 * Chỉ chạy khi cờ bật.
 */
function refreshDsMotorbikes(): void {
  if (!dsMotorbikeMeshes || !DSMOTORBIKE_ENABLED) return;
  const cam = camera.position;
  const vs = vehicleMgr.vehicles;
  for (let i = 0; i < DS_MOTORBIKE_MAX; i++) {
    const v = vs[i];
    if (!v || v.kind !== 'motorbike') {
      hideDsMotorbikeInstance(dsMotorbikeMeshes, i);
      if (dsMotorbikeBlobMesh) hideDsMotorbikeBlobInstance(dsMotorbikeBlobMesh, i);
      continue;
    }
    setDsMotorbikeInstance(dsMotorbikeMeshes, i, dsMotorbikeDirFor(v.yaw, v.x, v.z, cam.x, cam.z), v.x, v.z, v.colorHex);
    if (dsMotorbikeBlobMesh) setDsMotorbikeBlobInstance(dsMotorbikeBlobMesh, i, v.x, v.z, v.yaw, 0.35, 0.95);
  }
  for (const m of Object.values(dsMotorbikeMeshes)) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  if (dsMotorbikeBlobMesh) dsMotorbikeBlobMesh.instanceMatrix.needsUpdate = true;
}

/**
 * Đợt 48 dsbicycle — ghi billboard xe đạp LÁI ĐƯỢC mỗi frame (xe
 * đạp kind 'bicycle' theo slot = index vehicles; xe con/xe máy/xe
 * tải giấu slot). Hướng theo camera (dsBicycleDirFor), màu theo
 * v.colorHex, blob ellipse 0,30×0,89m xoay theo yaw (xe 0,59m rộng
 * × 1,78m dài). Chỉ chạy khi cờ bật (riêng ?dsbicycle=0).
 */
function refreshDsBicycles(): void {
  if (!dsBicycleMeshes || !DSBICYCLE_ENABLED) return;
  const cam = camera.position;
  const vs = vehicleMgr.vehicles;
  for (let i = 0; i < DS_BICYCLE_MAX; i++) {
    const v = vs[i];
    if (!v || v.kind !== 'bicycle') {
      hideDsBicycleInstance(dsBicycleMeshes, i);
      if (dsBicycleBlobMesh) hideDsBicycleBlobInstance(dsBicycleBlobMesh, i);
      continue;
    }
    setDsBicycleInstance(dsBicycleMeshes, i, dsBicycleDirFor(v.yaw, v.x, v.z, cam.x, cam.z), v.x, v.z, v.colorHex);
    if (dsBicycleBlobMesh) setDsBicycleBlobInstance(dsBicycleBlobMesh, i, v.x, v.z, v.yaw, 0.30, 0.89);
  }
  for (const m of Object.values(dsBicycleMeshes)) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  if (dsBicycleBlobMesh) dsBicycleBlobMesh.instanceMatrix.needsUpdate = true;
}

/**
 * Nhân vật Dead Cells thành billboard 8 hướng (dcchar, opt-in
 * ?dcchar=1): bám vị trí người chơi, chọn texture theo góc tới
 * camera (dcCharDirFor), frame đi bộ theo walkPhase
 * (dcCharFrameFor; đứng yên → frame 1). Ẩn rig 3D khi cờ bật (chỉ
 * ẩn hips — vòng vàng + blob dưới chân là con của playerGroup nên
 * vẫn hiện, giữ affordance tìm người chơi). Billboard bám
 * playerGroup.visible nên tự ẩn khi lái xe. Chỉ chạy khi cờ bật.
 */
function refreshDcChar(): void {
  if (!dcCharMesh) return;
  // Ẩn rig 3D khi cờ bật (chỉ ẩn hips — vòng vàng + blob dưới chân
  // là con của playerGroup nên vẫn hiện, giữ affordance tìm người chơi).
  playerRig.hips.visible = !DCCHAR_ENABLED;
  const show = DCCHAR_ENABLED && playerGroup.visible; // false khi lái xe/chết-menu
  dcCharMesh.visible = show;
  if (dcCharBlobMesh) dcCharBlobMesh.visible = show;
  if (!show) return;
  dcCharMesh.position.set(player.x, floorYNow() + DC_CHAR_GROUND_Y, player.z);
  const dir = dcCharDirFor(player.yaw, player.x, player.z, camera.position.x, camera.position.z);
  const frame = walkPhase !== dcCharPrevWalkPhase
    ? (dcCharPrevWalkPhase = walkPhase, dcCharFrameFor(walkPhase)) : 1;
  setDcCharFrame(dcCharMesh, dir, frame);
  if (dcCharBlobMesh) dcCharBlobMesh.position.set(player.x, 0.04, player.z);
}

/**
 * Đợt 46 dstruckdrive — ghi billboard xe tải LÁI ĐƯỢC mỗi frame (xe
 * tải kind 'truck' theo slot = index vehicles; xe con/xe máy/xe đạp
 * giấu slot). Hướng theo camera (dsTruckDirFor), màu theo v.colorHex,
 * blob ellipse 1,25×3,3m xoay theo yaw (như xe tải đỗ đợt 45).
 * Chỉ chạy khi cờ bật (chung ?dstruck=0 với xe đỗ).
 */
function refreshDsTrucks(): void {
  if (!dsTruckMeshes || !DSTRUCK_ENABLED) return;
  const cam = camera.position;
  const vs = vehicleMgr.vehicles;
  for (let i = 0; i < DS_TRUCK_MAX; i++) {
    const v = vs[i];
    if (!v || v.kind !== 'truck') {
      hideDsTruckInstance(dsTruckMeshes, i);
      if (dsTruckBlobMesh) hideDsTruckBlobInstance(dsTruckBlobMesh, i);
      continue;
    }
    setDsTruckInstance(dsTruckMeshes, i, dsTruckDirFor(v.yaw, v.x, v.z, cam.x, cam.z), v.x, v.z, v.colorHex);
    if (dsTruckBlobMesh) setDsTruckBlobInstance(dsTruckBlobMesh, i, v.x, v.z, v.yaw, 1.25, 3.3);
  }
  for (const m of Object.values(dsTruckMeshes)) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  if (dsTruckBlobMesh) dsTruckBlobMesh.instanceMatrix.needsUpdate = true;
}

/**
 * Đợt 42 dscar — ghi billboard xe ĐỖ. Xe đỗ tĩnh (vị trí/yaw/màu cố
 * định theo plan quận) nên `updateAll=true` ghi đủ 1 lần khi đổi quận;
 * mỗi frame chỉ làm mới xe trong 160m quanh camera (hướng texture đổi
 * theo camera — xe xa giữ hướng cũ, ở xa vài pixel không phân biệt
 * được). Slot = index trong street.parkedCars; slot thừa giấu.
 */
function refreshDsParkedCars(updateAll: boolean): void {
  if (!dsParkedCarMeshes || !DSCAR_ENABLED) return;
  const cars = cityResult?.street.parkedCars ?? [];
  const cam = camera.position;
  const NEAR_SQ = 160 * 160;
  for (let i = 0; i < PARKED_CAR_MAX; i++) {
    const c = cars[i];
    if (!c) {
      hideDsCarInstance(dsParkedCarMeshes, i);
      if (dsParkedCarBlobMesh) hideDsCarBlobInstance(dsParkedCarBlobMesh, i);
      continue;
    }
    if (!updateAll) {
      const dx = c.x - cam.x, dz = c.z - cam.z;
      if (dx * dx + dz * dz > NEAR_SQ) continue;
    }
    const yaw = Math.atan2(c.ux, c.uz);
    setDsCarInstance(dsParkedCarMeshes, i, dsCarDirFor(yaw, c.x, c.z, cam.x, cam.z), c.x, c.z, c.color);
    if (dsParkedCarBlobMesh) setDsCarBlobInstance(dsParkedCarBlobMesh, i, c.x, c.z, yaw, 1.05, 2.1);
  }
  for (const m of Object.values(dsParkedCarMeshes)) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  if (dsParkedCarBlobMesh) dsParkedCarBlobMesh.instanceMatrix.needsUpdate = true;
}
/**
 * Đợt 44 dsparkedbike — ghi billboard xe máy ĐỖ. Xe đỗ tĩnh (vị trí/
 * yaw/màu cố định theo plan quận) nên `updateAll=true` ghi đủ 1 lần
 * khi đổi quận; mỗi frame chỉ làm mới xe trong 160m quanh camera
 * (hướng texture đổi theo camera — xe xa giữ hướng cũ, ở xa vài pixel
 * không phân biệt được). Slot = index trong
 * shopFrontProps.motorbikes; slot thừa giấu. Y hệt xe con đỗ đợt 42
 * (refreshDsParkedCars), trừ blob (xe đỗ không có blob riêng, +4
 * draw call đúng).
 */
function refreshDsParkedBikes(updateAll: boolean): void {
  if (!dsParkedBikeMeshes || !DSMOTORBIKE_ENABLED) return;
  const bikes = cityResult?.shopFrontProps.motorbikes ?? [];
  const cam = camera.position;
  const NEAR_SQ = 160 * 160;
  for (let i = 0; i < SHOP_MOTORBIKE_MAX; i++) {
    const bk = bikes[i];
    if (!bk) {
      hideDsMotorbikeInstance(dsParkedBikeMeshes, i);
      continue;
    }
    if (!updateAll) {
      const dx = bk.x - cam.x, dz = bk.z - cam.z;
      if (dx * dx + dz * dz > NEAR_SQ) continue;
    }
    const yaw = Math.atan2(bk.ux, bk.uz);
    setDsMotorbikeInstance(dsParkedBikeMeshes, i, dsMotorbikeDirFor(yaw, bk.x, bk.z, cam.x, cam.z), bk.x, bk.z, bk.color);
  }
  for (const m of Object.values(dsParkedBikeMeshes)) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}
/**
 * Đợt 45 dstruck — ghi billboard xe tải ĐỖ. Xe đỗ tĩnh (vị trí/yaw/
 * màu cố định theo plan quận) nên `updateAll=true` ghi đủ 1 lần khi
 * đổi quận; mỗi frame chỉ làm mới xe trong 160m quanh camera (hướng
 * texture đổi theo camera — xe xa giữ hướng cũ, ở xa vài pixel không
 * phân biệt được). Slot = index trong street.parkedTrucks; slot thừa
 * giấu. Y hệt xe con đỗ đợt 42 (refreshDsParkedCars), blob ellipse
 * 1,25×3,3m xoay theo yaw (xe 2,3m rộng × 6,5m dài).
 * Đợt BIẾN THỂ THÙNG — mỗi xe ghi vào đúng 1 trong 3 bộ mesh theo
 * biến thể dsTruckBoxFor(tk.x, tk.z) (closed tint tk.color, tarp/
 * white tint trắng 0xffffff để giữ đúng màu vẽ), giấu slot ở 2 bộ
 * còn lại; blob 1 mesh chung như cũ.
 */
function refreshDsParkedTrucks(updateAll: boolean): void {
  if (!DSTRUCK_ENABLED) return;
  const trucks = cityResult?.street.parkedTrucks ?? [];
  const cam = camera.position;
  const NEAR_SQ = 160 * 160;
  for (let i = 0; i < PARKED_TRUCK_MAX; i++) {
    const tk = trucks[i];
    if (!tk) {
      for (const box of DS_TRUCK_BOXES) {
        const meshes = dsParkedTruckMeshesByBox[box];
        if (meshes) hideDsTruckInstance(meshes, i);
      }
      if (dsParkedTruckBlobMesh) hideDsTruckBlobInstance(dsParkedTruckBlobMesh, i);
      continue;
    }
    if (!updateAll) {
      const dx = tk.x - cam.x, dz = tk.z - cam.z;
      if (dx * dx + dz * dz > NEAR_SQ) continue;
    }
    const yaw = Math.atan2(tk.ux, tk.uz);
    const box = dsTruckBoxFor(tk.x, tk.z);
    // Biến thể bạt/trắng tint trắng trung tính để giữ đúng màu vẽ
    // (tint màu cũ làm bạt lệch màu, thùng trắng ngả màu); thùng
    // kín xám giữ tint 6 màu đỗ tk.color.
    const color = box === 'closed' ? tk.color : 0xffffff;
    for (const b of DS_TRUCK_BOXES) {
      const meshes = dsParkedTruckMeshesByBox[b];
      if (!meshes) continue;
      if (b === box) setDsTruckInstance(meshes, i, dsTruckDirFor(yaw, tk.x, tk.z, cam.x, cam.z), tk.x, tk.z, color);
      else hideDsTruckInstance(meshes, i);
    }
    if (dsParkedTruckBlobMesh) setDsTruckBlobInstance(dsParkedTruckBlobMesh, i, tk.x, tk.z, yaw, 1.25, 3.3);
  }
  for (const box of DS_TRUCK_BOXES) {
    const meshes = dsParkedTruckMeshesByBox[box];
    if (!meshes) continue;
    for (const m of Object.values(meshes)) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  if (dsParkedTruckBlobMesh) dsParkedTruckBlobMesh.instanceMatrix.needsUpdate = true;
}
// Đợt 39 — xác zombie 2D (user duyệt 14:25 2026-12-12): 1 mesh billboard
// cho xác LỤC ĐƯỢC (cap 128/quận — store không có cap riêng, 128 là
// mức hào phóng; quá cap thì xác thừa không có visual nhưng vẫn lục
// được bằng [E] như cũ) + 1 blob riêng cho chúng; 1 mesh riêng cho xác
// SLOT chưa chôn (cap MAX_ZOMBIES, vẽ ở nhánh ZSLOT_CORPSE). Xác slot
// trong game thật gần như không bao giờ hiện (combat.damage chôn đồng
// bộ qua onZombieKilled → buried=true ngay) — làm nốt cho DS nhất quán
// 100%, chỉ +2 draw call khi cờ bật.
const DS_ZOMBIE_CORPSE_CAP = 128;
const dsZombieCorpseMesh: THREE.InstancedMesh | null = createDsAnimalMesh('zombieCorpse', DS_ZOMBIE_CORPSE_CAP);
const dsZombieCorpseBlobMesh: THREE.InstancedMesh | null = createDsAnimalBlobMesh(DS_ZOMBIE_CORPSE_CAP);
const dsZombieSlotCorpseMesh: THREE.InstancedMesh | null = createDsAnimalMesh('zombieCorpse', MAX_ZOMBIES);
if (dsZombieCorpseMesh) scene.add(dsZombieCorpseMesh);
if (dsZombieCorpseBlobMesh) scene.add(dsZombieCorpseBlobMesh);
if (dsZombieSlotCorpseMesh) scene.add(dsZombieSlotCorpseMesh);
// Đợt 38: trạng thái flash trắng từng slot (1 = đang flash vì hitFlash
// > 0) — chỉ gọi setDsZombieFlash khi trạng thái đổi, khỏi upload
// color mỗi frame.
const dsZombieFlash = new Uint8Array(MAX_ZOMBIES);
// Trạng thái slot zombie khi đang vẽ bằng billboard DS (3D đã giấu):
// ZSLOT_DS = 4 — slot đã giấu 3D 1 lần, các frame sau chỉ ghi matrix DS.
const ZSLOT_DS = 4;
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
  // Đợt 21 herostand: walker xanh lá ĐẬM hơn (trước 0x5a7c4e nhạt như
  // cây, đọc như cọc xanh lá ở xa); runner/brute giữ nguyên.
  walker: new THREE.Color(0x33602a),
  runner: new THREE.Color(0xb84238),
  brute: new THREE.Color(0x4a4258),
};
/** Đợt 21 herostand — màu áo zombie: 8 màu trầm khác nhau, tránh xanh
 *  lá (lẫn cây) + xanh dương của áo người chơi (0x2f68a8). Seed bền
 *  theo zb.phase (index spawn, không đổi trong đời zombie; debug-spawn
 *  dùng phase thực nên lấy Math.floor khi tra bảng). */
const Z_SHIRTS: THREE.Color[] = [
  new THREE.Color(0x8a3b2e), // đỏ gạch
  new THREE.Color(0x8a6d1f), // vàng mù tạt
  new THREE.Color(0x6b5a2e), // kaki olive
  new THREE.Color(0x5a3b5a), // tím trầm
  new THREE.Color(0x4a4a4a), // xám than
  new THREE.Color(0x7a5a3b), // nâu tan
  new THREE.Color(0x3b5a5a), // xanh teal đậm
  new THREE.Color(0x742e3e), // đỏ rượu
];
/** Màu blob shadow zombie — gần đen để dưới nắng gắt vẫn đọc là bóng. */
const Z_SHADOW = new THREE.Color(0x111111);
const Z_FLASH = new THREE.Color(0xffffff);
const Z_DEAD = new THREE.Color(0x3a2a2a);

interface Tracer { line: THREE.Line; ttl: number; }
const tracers: Tracer[] = [];
interface BloodDot { x: number; y: number; z: number; vx: number; vy: number; vz: number; ttl: number; }
const MAX_BLOOD = 100;
const bloodDots: BloodDot[] = [];
const bloodMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshBasicMaterial({ color: 0xaa1616 }), MAX_BLOOD);
// Đợt 22 wildcull: tắt frustum culling — vòng máu frame đầu ghi hết
// 100 slot về (0,−50,0) scale 0,01 nên boundingSphere cache thành tí
// hon ở (0,−50,0), vào game cả mesh bị cull dù matrix đúng (y hệt
// bug zombie/mưa đợt 21).
bloodMesh.frustumCulled = false;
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
// UI đợt 6 — ô save đang chơi (1 = key cũ). Tiếp tục từ ô N thì
// autosave/lưu tay ghi vào ô N; chơi mới thì về ô 1; chết/thắng
// xóa đúng ô đang chơi (permadeath), các ô khác giữ nguyên.
let currentSaveSlot = 1;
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
/** UI đợt 10 — lần ghi save gần nhất có lỗi không (để autotest +
 *  HUD biết); `saveFailToastShown` chặn toast lỗi autosave spam
 *  20s/lần — báo 1 lần cho tới khi ghi lại được. */
let lastSaveFailed = false;
let saveFailToastShown = false;
const SLUG_TO_ZONE: Record<string, ZoneId> = { 'hoang-cau': 'hoang_cau', 'pho-co': 'pho_co', 'ga-hanoi': 'ga_hanoi', 'bach-mai': 'bach_mai' };
const ZONE_TO_SLUG: Record<ZoneId, string> = { hoang_cau: 'hoang-cau', pho_co: 'pho-co', ga_hanoi: 'ga-hanoi', bach_mai: 'bach-mai' };

let gamePhase: 'menu' | 'create' | 'playing' = 'menu';
// UI đợt 5 — tốc độ thời gian kiểu Zomboid (0 = tạm dừng, 1/2/3 = 1×/2×/3×).
// Chỉ là trạng thái phiên chơi, KHÔNG lưu vào save (Zomboid cũng vậy).
let timeSpeed: TimeSpeed = TIME_SPEED_DEFAULT;
function setTimeSpeed(s: TimeSpeed): void {
  timeSpeed = clampTimeSpeed(s);
  syncHud();
}
/** Thế giới có đang dừng không: tốc độ 0 (nút ❚❚) hoặc đang mở modal
 *  Pause / Cài đặt. Mở modal thường (túi, chế tạo, bản đồ...) thì
 *  KHÔNG dừng — đồng hồ + zombie + đói/khát vẫn chạy như Zomboid. */
function isSimPaused(): boolean {
  return timeSpeed === 0 || modalPause.style.display === 'flex' || modalSettings.style.display === 'flex';
}
let selectedDiff: 'normal' | 'hard' | 'apocalypse' = 'normal';
let selectedOcc = 'unemployed';
const selectedTraits = new Set<string>();
/** Ngoại hình đang chọn ở màn tạo nhân vật (reset về mặc định mỗi
 *  lần mở màn tạo, như nghề/trait — xem menu-new). */
let selectedAppearance: Appearance = { ...APPEARANCE_DEFAULTS };

let currentMap: GameMap | null = null;
let cityResult: City3DBuildResult | null = null;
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
// Trạm xăng: dấu ⛽ cho trạm xăng (POI kind 'fuel') trên map [M] —
// tối đa 4 = số trạm nhiều nhất 1 quận (Hoàng Cầu). Chỉ là dấu hiển
// thị — KHÔNG teleport tới, KHÔNG đổi logic bơm xăng. Trạm quận khác
// hiện khi sang đó (nguồn tính lại mỗi frame từ map hiện tại).
const MAX_FUEL_DOTS = 4;
// #fuel-dots có thể chưa có trong HTML đang serve (preview chung serve
// index.html từ master; deploy cũ) — tạo động để không crash boot như
// các chấm NPC/thương nhân vẫn giả định div có sẵn. CSS inline khớp
// .fuel-dot trong index.html để chấm vẫn hiện đúng khi thiếu CSS.
let fuelDotsEl = document.getElementById('fuel-dots');
if (!fuelDotsEl) {
  fuelDotsEl = document.createElement('div');
  fuelDotsEl.id = 'fuel-dots';
  fuelDotsEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:11';
  document.body.appendChild(fuelDotsEl);
}
const fuelDotEls: HTMLDivElement[] = [];
for (let i = 0; i < MAX_FUEL_DOTS; i++) {
  const el = document.createElement('div');
  el.className = 'fuel-dot';
  el.style.cssText = 'position:absolute;font-size:14px;line-height:1;margin:-7px 0 0 -7px;text-shadow:0 0 3px rgba(0,0,0,0.8);display:none';
  el.textContent = '⛽';
  fuelDotsEl.appendChild(el);
  fuelDotEls.push(el);
}
// Đợt 3 loop3-survivor: dấu tím cho điểm hẹn đổi đồ của nhóm trên
// map [M] — tối đa 1 (chỉ 1 điểm hẹn/ngày). Chỉ là dấu hiển thị —
// KHÔNG teleport tới, KHÔNG đổi logic đổi đồ. Điểm hẹn quận khác
// hiện khi sang đó (survivorAnchor đã null khi ở quận khác).
const MAX_SURVIVOR_DOTS = 1;
let survivorDotsEl = document.getElementById('survivor-dots');
if (!survivorDotsEl) {
  survivorDotsEl = document.createElement('div');
  survivorDotsEl.id = 'survivor-dots';
  survivorDotsEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:11';
  document.body.appendChild(survivorDotsEl);
}
const survivorDotEls: HTMLDivElement[] = [];
for (let i = 0; i < MAX_SURVIVOR_DOTS; i++) {
  const el = document.createElement('div');
  el.className = 'survivor-dot';
  el.style.cssText = 'position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;background:#9b59b6;border:1.5px solid rgba(255,255,255,0.9);box-shadow:0 0 3px rgba(0,0,0,0.6);display:none;transform:rotate(45deg)';
  survivorDotsEl.appendChild(el);
  survivorDotEls.push(el);
}
// Đợt 4 — chợ phiên: dấu 🛒 cho điểm chợ trên map [M] — tối đa 1
// (chỉ 1 điểm chợ, chỉ hiện khi chợ đang mở ở Phố Cổ). Chỉ là dấu
// hiển thị — KHÔNG teleport tới, KHÔNG đổi logic mua bán.
const MAX_MARKET_DOTS = 1;
let marketDotsEl = document.getElementById('market-dots');
if (!marketDotsEl) {
  marketDotsEl = document.createElement('div');
  marketDotsEl.id = 'market-dots';
  marketDotsEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:11';
  document.body.appendChild(marketDotsEl);
}
const marketDotEls: HTMLDivElement[] = [];
for (let i = 0; i < MAX_MARKET_DOTS; i++) {
  const el = document.createElement('div');
  el.className = 'market-dot';
  el.style.cssText = 'position:absolute;font-size:14px;line-height:1;margin:-7px 0 0 -7px;text-shadow:0 0 3px rgba(0,0,0,0.8);display:none';
  el.textContent = '🛒';
  marketDotsEl.appendChild(el);
  marketDotEls.push(el);
}
// Đợt 5 — chợ đen: dấu 🌑 cho điểm chợ đen trên map [M] — tối đa 1
// (chỉ 1 điểm chợ, chỉ hiện khi chợ đang mở ở Ga Hà Nội). Chỉ là dấu
// hiển thị — KHÔNG teleport tới, KHÔNG đổi logic mua bán.
const MAX_BLACKMARKET_DOTS = 1;
let blackMarketDotsEl = document.getElementById('blackmarket-dots');
if (!blackMarketDotsEl) {
  blackMarketDotsEl = document.createElement('div');
  blackMarketDotsEl.id = 'blackmarket-dots';
  blackMarketDotsEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:11';
  document.body.appendChild(blackMarketDotsEl);
}
const blackMarketDotEls: HTMLDivElement[] = [];
for (let i = 0; i < MAX_BLACKMARKET_DOTS; i++) {
  const el = document.createElement('div');
  el.className = 'blackmarket-dot';
  el.style.cssText = 'position:absolute;font-size:14px;line-height:1;margin:-7px 0 0 -7px;text-shadow:0 0 3px rgba(0,0,0,0.8);display:none';
  el.textContent = '🌑';
  blackMarketDotsEl.appendChild(el);
  blackMarketDotEls.push(el);
}
// Đợt 19 — POI lên bản đồ [M]: dấu emoji cho 9 kind POI hữu ích
// (bệnh viện/hiệu thuốc/quán ăn/cà phê/ATM/siêu thị/trường/công an/
// bãi đỗ) — tối đa POI_MAP_MAX_DOTS = 102 dấu/quận, cap mỗi kind
// trong poimap3d.ts (chọn lan tỏa xác định theo hash, không phải N
// POI đầu trong JSON). Chỉ là dấu hiển thị — KHÔNG teleport tới,
// KHÔNG đổi loot/gameplay (loot theo POI là bước riêng sau). Dấu
// chỉ hiện ở quận hiện tại (tính lại mỗi frame từ map hiện tại),
// cùng cơ chế projectDots như chấm fuel. Map [M] là overlay DOM
// 2D nên không thêm draw call 3D nào.
const MAX_POI_DOTS = POI_MAP_MAX_DOTS;
let poiDotsEl = document.getElementById('poi-dots');
if (!poiDotsEl) {
  poiDotsEl = document.createElement('div');
  poiDotsEl.id = 'poi-dots';
  poiDotsEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:11';
  document.body.appendChild(poiDotsEl);
}
const poiDotEls: HTMLDivElement[] = [];
for (let i = 0; i < MAX_POI_DOTS; i++) {
  const el = document.createElement('div');
  el.className = 'poi-dot';
  el.style.cssText = 'position:absolute;font-size:14px;line-height:1;margin:-7px 0 0 -7px;text-shadow:0 0 3px rgba(0,0,0,0.8);display:none';
  poiDotsEl.appendChild(el);
  poiDotEls.push(el);
}
// Đợt 6 — map marks: chấm marker do người chơi đặt trên map [M] —
// tối đa 8 = MAPMARK3D.maxMarks, 1 chấm tròn màu theo loại (emoji
// ở giữa) + 1 nhãn tên (chỉ hiện khi zoom gần, cam.dist ≤
// labelZoomDist). Container tạo động nếu HTML đang serve thiếu (như
// fuel/survivor dots) để không crash boot.
const MAX_MARK_DOTS = MAPMARK3D.maxMarks;
let markDotsEl = document.getElementById('mark-dots');
if (!markDotsEl) {
  markDotsEl = document.createElement('div');
  markDotsEl.id = 'mark-dots';
  markDotsEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:11';
  document.body.appendChild(markDotsEl);
}
const markDotEls: HTMLDivElement[] = [];
const markLabelEls: HTMLDivElement[] = [];
for (let i = 0; i < MAX_MARK_DOTS; i++) {
  const el = document.createElement('div');
  el.className = 'mark-dot';
  el.style.cssText = 'position:absolute;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:#2ecc71;border:1.5px solid rgba(255,255,255,0.9);box-shadow:0 0 3px rgba(0,0,0,0.6);display:none;font-size:11px;line-height:15px;text-align:center';
  markDotsEl.appendChild(el);
  markDotEls.push(el);
  const lb = document.createElement('div');
  lb.className = 'lm-label';
  lb.style.display = 'none';
  markDotsEl.appendChild(lb);
  markLabelEls.push(lb);
}
// UI đợt 3 — map legend + zoom buttons: overlay của map [M] (HTML ở
// index.html, chỉ hiện ở map mode — sync trong render loop cùng điều
// kiện với chấm dots). Guard null để không crash boot khi HTML đang
// serve thiếu (deploy lệch cache, như pattern fuel/survivor dots).
const mapLegendEl = document.getElementById('map-legend');
const mapLegendBodyEl = document.getElementById('map-legend-body');
const mapLegendToggleBtn = document.getElementById('btn-map-legend-toggle') as HTMLButtonElement | null;
const mapZoomEl = document.getElementById('map-zoom');
const mapZoomInBtn = document.getElementById('btn-map-zoom-in') as HTMLButtonElement | null;
const mapZoomOutBtn = document.getElementById('btn-map-zoom-out') as HTMLButtonElement | null;
let mapOverlayShown = false;
let mapLegendCollapsed = false;
/** UI đợt 3 — zoom map bằng nút +/− (cho chuột/touch không dùng được
 *  wheel/pinch): cùng giới hạn 20–540 với wheel/pinch, mỗi lần bấm
 *  zoom ×0.8 (vào) hoặc ×1.25 (ra). Không chạm handler wheel/pinch. */
function zoomMapBy(factor: number): void {
  cam.dist = Math.max(20, Math.min(540, cam.dist * factor));
}
mapZoomInBtn?.addEventListener('click', () => zoomMapBy(0.8));
mapZoomOutBtn?.addEventListener('click', () => zoomMapBy(1.25));
mapLegendToggleBtn?.addEventListener('click', () => {
  mapLegendCollapsed = !mapLegendCollapsed;
  if (mapLegendBodyEl) mapLegendBodyEl.style.display = mapLegendCollapsed ? 'none' : 'block';
  mapLegendToggleBtn.textContent = mapLegendCollapsed ? '+' : '−';
});
let dotsShown = false;
const BLD_CELL = 25;
// S2: grid nhà sống trong spatial3d.ts (createBuildingIndex) — bldGrid cũ
// đã dời vào đó, hành vi giống hệt (cùng cell 25m, cùng key ô, cùng thứ
// tự chèn). null trước lần loadZone đầu tiên (bldGrid cũ khi đó là Map rỗng).
let buildingIndex: BuildingIndex | null = null;
/** Q16: scratch tái dùng cho query nhà đường nóng (mỗi frame):
 *  nearbyBuildingIds / hitBuildingFast chỉ dùng kết quả đồng bộ
 *  trong cùng câu lệnh (for..of / truyền vào refreshNearby*) nên 1
 *  mảng riêng mỗi hàm là đủ, không sợ gọi lồng phá nhau. */
const nearbyScratch: number[] = [];
const buildingCellScratch: number[] = [];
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
/** Đợt 4 — chợ phiên: modal trader mở ở "chợ mode" (true) hay
 *  "thương nhân mode" (false). Cùng 1 modal, khác kho hàng + giá
 *  mua (chợ −10%) + subtitle; mở modal nào thì đặt cờ đó. */
let marketMode = false;
/** Đợt 5 — chợ đen: modal trader mở ở "chợ đen mode" (true) hay
 *  không. Cùng 1 modal, kho hàng + giá mua (chợ đen đắt gấp rưỡi)
 *  + subtitle của chợ đen; mở modal nào thì đặt cờ đó (chợ đen
 *  mode tắt cả marketMode). */
let blackMarketMode = false;
/** loop6-radioquest: nhiệm vụ cứu trợ qua đài — tối đa 1 nhiệm vụ
 *  mở tại một thời điểm (field save `radioQuest`, save cũ không có
 *  thì không nhiệm vụ mở). */
let quest: RadioQuestState3D = freshRadioQuest3d();
/** Đợt 3 loop3-survivor: đài người sống sót "Nhóm Cầu Giấy" —
 *  phát sóng 09:00/15:00/21:00, điểm hẹn đổi đồ trong ngày (field
 *  save `survivor`, save cũ không có thì chưa nghe đài nào). */
let survivor: SurvivorState3D = freshSurvivor3d();
/** Vị trí đứng hôm nay của nhóm ở điểm hẹn (tính lại mỗi lần
 *  loadZone / đổi ngày); null khi không có hẹn ở quận này hoặc
 *  map thiếu landmark. */
let survivorAnchor: SurvivorAnchor | null = null;
/** Đợt 4 — chợ phiên cuối tuần (market3d.ts): kho hàng + nhiệm vụ
 *  theo tuần của chợ Hồ Gươm (field save `market`, save cũ không
 *  có thì fresh — tuần 0, kho chưa roll). */
let market: MarketState3D = freshMarket3d();
/** Vị trí điểm chợ ở Phố Cổ (tính lại mỗi lần loadZone / đổi giờ);
 *  null khi chợ đóng cửa hoặc người chơi không ở Phố Cổ. */
let marketAnchor: MarketAnchor | null = null;
/** Đợt 5 — chợ đen ban đêm (blackmarket3d.ts): kho hàng theo đêm +
 *  đêm đã xử lý chặn đường (field save `blackmarket`, save cũ
 *  không có thì fresh — đêm đó chưa mở). */
let blackmarket: BlackMarketState3D = freshBlackMarket3d();
/** Vị trí điểm chợ đen ở Ga Hà Nội (tính lại mỗi lần loadZone /
 *  đổi giờ); null khi chợ đóng cửa hoặc người chơi không ở Ga Hà Nội. */
let blackMarketAnchor: BlackMarketAnchor | null = null;
/** loop9-escape: chiến dịch thoát khỏi Hà Nội (field save `escape`,
 *  save cũ không có thì idle — chưa kích hoạt, không bump version). */
let escape: EscapeState3D = freshEscape3d();
/** Đã thắng chiến dịch thoát (màn hình chiến thắng đang hiện) —
 *  chặn saveGame ghi lại save sau khi thắng (như state.dead chặn
 *  save sau khi chết) + chặn animate tiếp tục chạy game. Reset khi
 *  chơi mới. */
let gameWon = false;
/** loop7-sleep: đêm sàn/xe liên tiếp + mốc uống bia/rượu + giờ báo
 *  thức nhớ lần trước (field save `sleep`, save cũ không có thì
 *  fresh — KHÔNG bump version). */
let sleepSave: SleepSave3D = freshSleepSave3D();
/** Đợt 15 — panic: hoảng loạn 0–100 + mốc thuốc chẹn beta hết tác
 *  dụng (field save `panic`, save cũ không có thì 0 — KHÔNG bump
 *  version). Tick theo phút game trong animate(). */
let panicSave: PanicSave3D = freshPanicSave3D();
/** Đợt 16 — moodstats: Buồn bã / Chán / Stress 0–100 (field save
 *  `moodstats`, save cũ không có thì 0 — KHÔNG bump version). Tick
 *  theo phút game trong animate(), chung đếm zombie với panic. */
let moodSave: MoodStatsSave3D = freshMoodStatsSave3D();
/** Đợt 17 — calories: cân nặng + calo ăn/đốt hôm nay + ngày đã chốt
 *  sổ (field save `calories`, save cũ không có thì 75 kg — KHÔNG
 *  bump version). Tick theo phút game trong animate(). */
let calorieSave: CalorieSave3D = freshCaloriesSave3D();
/** Đợt 16 — moodstats: mốc phút game tuyệt đối của lần hoạt động
 *  gần nhất (di chuyển / dùng đồ / [E]) — đứng yên quá 1 phút game
 *  thì tính là "không làm gì" (chán tăng). Khởi đầu 0 = nhân vật mới
 *  chưa hoạt động gì (ngay từ lúc spawn đã tính chán). */
let moodLastActivityAbsMin = 0;
/** Đợt 16 — moodstats: vị trí người chơi lúc ghi hoạt động gần nhất
 *  (di chuyển > 0,5m thì ghi lại — xem tick ở animate). */
let moodLastPos = { x: 0, z: 0 };
/** Đợt 16 — moodstats: phiên xem TV đang chạy (null = không xem);
 *  bắt đầu qua [E] 'tv', hủy khi rời xa / mất điện / đổi quận. */
let watchingTv: TvSession | null = null;
/** Ghi 1 lần hoạt động (dùng đồ / [E] / chế tạo) — reset đồng hồ
 *  chán (xem moodLastActivityAbsMin). */
function noteMoodActivity(): void {
  moodLastActivityAbsMin = nowAbsMin();
}
/** Đợt 15 — Sợ máu: số vết thương lúc frame trước, để phát hiện
 *  vết thương MỚI bị thêm vào trong frame (zombie cắn/cào) mà cộng
 *  +15 panic cho trait hemophobic (xem tick ở animate). */
let prevWoundCount = 0;
/** loop7-siege: trạng thái đêm công thành đang diễn ra (field save
 *  `siege`, save cũ không có thì fresh — không đêm nào). */
let siege: SiegeState3D = freshSiege3d();
/** Vị trí đứng hôm nay của người nhờ giúp trên quận hiện tại (tính
 *  lại mỗi lần loadZone / đổi ngày); null khi không có nhiệm vụ mở
 *  hoặc người đó ở quận khác / map thiếu landmark. */
let questAnchor: QuestAnchor | null = null;
/** loop9-escape: vị trí điểm hẹn trực thăng (Sân ga Hà Nội) trên
 *  quận hiện tại; null khi đang ở quận khác / map thiếu landmark
 *  (xem ghi chú probe trader trong escape3d.ts — anchor null thì
 *  [E] không hiện, HUD báo "điểm hẹn chưa xác định", không crash). */
let escapeAnchor: EscapeAnchor | null = null;
/** Key-guard cho refreshEscapeVisual (như questVisualKey). */
let escapeVisualKey = '';
/** loop9-escape: true khi đang ở Ga Hà Nội, đã ready/wait, mà
 *  anchor điểm hẹn resolve ra null (map thiếu landmark — probe
 *  trader đợt 9) — HUD báo "điểm hẹn chưa xác định". */
let escapeAnchorMissing = false;
/** Radio cố định trên bàn đồn công an gần nhất của quận hiện tại
 *  (tính lại mỗi lần loadZone từ map.pois kind 'police'); null khi
 *  quận không có đồn công an nào. */
let policeRadioSpot: PoliceRadioSpot | null = null;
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
      // Đợt 16 — moodstats: Buồn bã cao hồi máu chậm (×0,5 ở buồn
      // 100 — xem unhappyHealMult); buồn 0 thì hệ số 1.
      healMult: unhappyHealMult(moodSave.unhappy) * weightHealMult(calorieSave.weightKg),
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
// S10a: túi đồ sống trong inventory3d.ts — main3d chỉ giữ 1 instance
// `inv` + host nối vào state (equipped/maxWeight/traits) và side
// effect (spoil clock, radio, quần áo đang mặc). 5 hàm countItem /
// addItem / removeItem / totalWeight / recalcMaxWeight dưới kia là
// wrapper mỏng giữ nguyên chữ ký cho mọi call site cũ.
// Đợt 15 — băng đạn (reload3d.ts): trạng thái băng theo từng loại súng
// trong túi + lần nạp đang chạy (transient, không lưu save — load lại
// thì hủy nạp). gunMags chỉ tồn tại khi súng còn trong túi (xóa ở
// onLastRemoved) nên súng nhặt lại roll đạn nạp sẵn mới từ đầu.
let gunMags: Record<string, GunMagState> = {};
let reloadState: ReloadState | null = null;

/** Đợt 18 — cảm ứng hay không, dùng cho text gợi ý theo thiết bị
 *  (tooltip súng, hint súng lần đầu cầm). Cùng cách nhận biết như
 *  mobileAndCoop3d (ontouchstart / maxTouchPoints). */
const isTouchDevice: boolean = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

/** Súng có băng đạn đang cầm (null khi tay không / cận chiến / cung). */
function equippedGunDef(): ItemDef | null {
  const d = state.equippedId ? ITEMS[state.equippedId] : null;
  return d?.magSize !== undefined ? d : null;
}

/** [R] theo ngữ cảnh khi đi bộ cầm súng: kẹt thì gỡ kẹt trước (+6 XP
 *  Nạp đạn), rồi mới nạp đạn (tốn reloadTime, kỹ năng Nạp đạn giảm
 *  thời gian −5%/cấp). Không chạy khi đang lái xe / đã chết. */
function tryReloadOrUnjam(): void {
  const def = equippedGunDef();
  if (!def || state.dead || !!drivingVehicle) return;
  const mag = gunMags[def.id];
  if (!mag) return;
  if (mag.jammed) {
    mag.jammed = false;
    addXp('reloading', UNJAM_XP);
    showToast('🔧 Đã gỡ kẹt súng!');
    syncHud();
    return;
  }
  if (reloadState) return; // đang nạp rồi — bấm nữa không làm gì
  if (mag.ammo >= def.magSize!) { showToast('Băng đạn đã đầy.'); return; }
  const bagAmmo = def.ammoId ? countItem(def.ammoId) : 0;
  if (bagAmmo <= 0) { showToast(`Hết ${def.ammoId ? ITEMS[def.ammoId]?.name ?? 'đạn' : 'đạn'} trong túi — không nạp được.`); return; }
  reloadState = startReload(def.id, def.reloadTime ?? 2.0, deep.skills.reloading.level);
  syncHud();
}

/** Đợt 18 — mục Nạp đạn/Gỡ kẹt cho menu chuột phải (menu world +
 *  hàng súng túi [I], mở được bằng chạm giữ trên cảm ứng): chỉ khi
 *  đang cầm súng có băng, không lái xe, chưa chết. Kẹt thì chỉ hiện
 *  "Gỡ kẹt" (tryReloadOrUnjam gỡ kẹt trước rồi mới nạp ở lần sau);
 *  băng đầy hoặc đang nạp thì không hiện (bấm cũng không làm gì).
 *  Gọi đúng tryReloadOrUnjam nên tái dùng toàn bộ luật nạp/gỡ kẹt
 *  (tiến độ, toast hủy nạp, XP Nạp đạn...). */
function gunReloadCtxItem(): CtxMenuAction | null {
  const def = equippedGunDef();
  if (!def || state.dead || !!drivingVehicle) return null;
  const mag = gunMags[def.id];
  if (!mag) return null;
  if (mag.jammed) return { id: 'unjam', label: 'Gỡ kẹt', icon: '🔧', run: () => tryReloadOrUnjam() };
  if (reloadState || mag.ammo >= def.magSize!) return null;
  return { id: 'reload', label: 'Nạp đạn', icon: '🔄', run: () => tryReloadOrUnjam() };
}

const inventoryHost: InventoryHost = {
  items: ITEMS,
  getMaxWeight: () => state.maxWeight,
  setMaxWeight: (kg) => { state.maxWeight = kg; },
  hasStrong: () => state.traits.includes('strong'),
  hasWeak: () => state.traits.includes('weak'),
  strengthLevel: () => deep.skills.strength.level,
  getEquippedId: () => state.equippedId,
  setEquippedId: (id) => { state.equippedId = id; },
  onAcquire: (id) => {
    noteAcquired3D(cookingSpoil, id, state.day);
    // Đợt 15 — súng vào túi lần đầu thì roll đạn nạp sẵn (50% rỗng,
    // 50% nạp sẵn 1..magSize — đúng rollLoot 2D / vanilla cho súng
    // LOOT). Đợt 34: súng lục KHỞI ĐẦU là ngoại lệ — startNewCharacterRun
    // ghi đè bằng fullGunMag (đầy băng) ngay sau grantStarterKit.
    if (ITEMS[id]?.magSize !== undefined && gunMags[id] === undefined) gunMags[id] = freshGunMag(ITEMS[id].magSize!);
  },
  onLastRemoved: (id) => {
    // loop2-cooking: món spoilable cuối cùng rời túi thì xóa spoil clock.
    delete cookingSpoil[id];
    // Đợt 15 — súng rời túi hẳn thì xóa trạng thái băng (nhặt lại
    // roll mới) + hủy lần nạp đang chạy của đúng khẩu đó.
    delete gunMags[id];
    if (reloadState?.gunId === id) reloadState = null;
    // loop12-A3: vứt món quần áo cuối cùng đang mặc thì tự tháo khỏi slot.
    if (isClothingId(id)) {
      const slot = clothingSlotOf(id)!;
      if (clothingWorn[slot]?.id === id) {
        unwearClothing(clothingWorn, slot);
        refreshPlayerClothing();
      }
    }
    // loop4-radio-on: radio cuối cùng rời túi thì đài tắt theo.
    if (id === 'radio' && radio.listening) { radio.listening = false; radio.listenedMin = 0; }
  },
  onOverweight: (name, qty, weight, currentKg, cap) => {
    showToast(overweightAddText(name, qty, weight, currentKg, cap));
  },
};
const inv = new Inventory3D(inventoryHost);

// S10b: combat sống trong combat3d.ts — main3d chỉ giữ 1 instance
// `combat` + host nối vào state/zombie/inventory/render/sfx.
// Không giữ wrapper mỏng alertZombies/damageZombie/performAttack/
// throwMolotov — call site đổi sang combat.alert/damage/attack/
// throwMolotov trực tiếp (S10a giữ wrapper vì 258 call site;
// combat chỉ có ~20 chỗ gọi).
const combatHost: CombatHost = {
  player: () => player,
  playerFloor: () => playerFloor,
  isDriving: () => !!drivingVehicle,
  isDead: () => state.dead,
  getAtkCd: () => state.atkCd,
  setAtkCd: (v) => { state.atkCd = v; },
  getStamina: () => state.stamina,
  setStamina: (v) => { state.stamina = v; },
  getMeleeMult: () => state.meleeMult * meleeMultForStrength(deep.skills.strength.level) * panicMeleeMult(panicSave.panic, state.traits) * weightStrengthMult(calorieSave.weightKg),
  // Đợt 15 — panic: bắn súng yếu đi theo hoảng loạn (xem combat3d).
  // Đợt 16 — moodstats: Stress cao cũng làm tay run (×0,7 ở stress
  // 100 — xem stressAimMult); stress 0 thì hệ số 1, không đổi gì.
  getPanicAimMult: () => panicAimMult(panicSave.panic, state.traits) * stressAimMult(moodSave.stress),
  getHp: () => state.hp,
  setHp: (v) => { state.hp = v; },
  setBleeding: (v) => { state.bleeding = v; },
  setHurtTimer: (v) => { state.hurtTimer = v; },
  setSlashTimer: (v) => { state.slashTimer = v; },
  setMuzzleTimer: (v) => { state.muzzleTimer = v; },
  getEquipped: () => (state.equippedId ? ITEMS[state.equippedId] : null),
  itemName: (id) => ITEMS[id]?.name ?? id,
  meleeLevel: () => deep.skills.melee.level,
  aimingLevel: () => deep.skills.aiming.level,
  /** Đợt 15 — băng đạn: null khi không phải súng có băng (cung gỗ /
   *  cận chiến / tay không) hoặc súng chưa có state (save cũ giữa
   *  chừng restore — fragment reload backfill ngay sau core). */
  getEquippedMag: () => (equippedGunDef() ? gunMags[state.equippedId!] ?? null : null),
  setEquippedMag: (m) => { if (state.equippedId) gunMags[state.equippedId] = m; },
  isReloading: () => reloadState !== null,
  rollJam: (chance) => Math.random() < chance,
  floorY: () => floorYNow(),
  zombies: () => zombies,
  countItem,
  removeItem,
  blockedAt: (x, z) => (currentMap ? hitBuildingFast(currentMap, x, z) : false),
  hitAnimalNear: (x, z, r, dmg, day) => worldMgr.hitAnimalNear(x, z, r, dmg, day),
  animalName: (kind) => ANIMAL_NAME_3D[kind as AnimalKind3D],
  day: () => state.day,
  spawnFirePool: (x, z, r, dur) => { fxMgr.spawnFirePool(x, z, r, dur); igniteFromFirePool(x, z, r); },
  emitNoise: (x, z, r) => { zombieAi.emitNoise(x, z, r, zombies, { zombieIndex }); },
  stormToday: () => stormWillHappen(state.day),
  loudNoiseCount: () => recentLoudNoises.length,
  recordLoudNoise: (x, z, r) => { recentLoudNoises.push({ x, z, r }); },
  noiseEvent: (x, z, radius) => { noiseEvents.push({ x, z, radius }); },
  spawnBlood,
  spawnTracer,
  showSlashArc: (x, y, z, yaw) => {
    slashArc.position.set(x, y, z);
    slashArc.rotation.z = yaw;
  },
  showMuzzle: (x, y, z, intensity) => {
    muzzleLight.position.set(x, y, z);
    muzzleLight.intensity = intensity;
  },
  playSwing: () => { playMeleeSwing(); },
  playGunshot: (shotgun) => { playGunshot(shotgun); },
  playHitThud: () => { playHitThud(); },
  playHurt: () => { playHurt(); },
  playJamClick: () => { playJamClick(); },
  addXp,
  toast: (msg) => { showToast(msg); },
  syncHud: () => { syncHud(); },
  onZombieKilled: (zb) => {
    state.kills++;
    // Đợt 22 — tutcombat: bước tutorial 6 "Đánh hạ 1 zombie" hoàn
    // thành khi giết zombie đầu tiên (qua combat.damage — cận chiến,
    // xô đẩy, bắn súng đều qua đây). Trường hợp hiếm: sét/lửa/NPC
    // giết hộ cũng hoàn thành bước — chấp nhận được (người chơi vẫn
    // thấy zombie chết; bước này dạy rằng zombie hạ được, không phải
    // dạy riêng cú đánh).
    completeTut(5);
    // S9: giết zombie từ meta thì trừ đúng cell gốc của nó (phố đã
    // dọn vẫn vắng); zombie sự kiện/debug/autotest không đếm trong
    // meta nên không trừ.
    if (zb.fromMeta && zombiePop) noteKill(zombiePop, state.zoneSlug, zb.x, zb.z, zb.kind as PopKind, zb.metaCell);
    // loop12-pillar2: zombie chết để lại xác lục được (loot theo nghề)
    // thay cho +1 Vải ngẫu nhiên 25% trước đây — xác thối theo ngày,
    // mùi kéo zombie gần, hết hạn sau 3 ngày.
    addCorpseForZombie(zb as Zombie3D);
    syncHud();
  },
  med: () => med3d,
  worn: () => clothingWorn,
  nowAbsMin: () => nowAbsMin(),
  onClothingBroke: (itemId) => {
    removeItem(itemId, 1);
    refreshPlayerClothing();
  },
  onHpZero: () => { triggerGameOver('Bị zombie cắn tử vong'); },
};
const combat = new Combat3D(combatHost);
// S10c: host nối sim zombie vào thế giới game (mảng zombie sống,
// zombieIndex, zombiePop, map, player, combat.alert). Getter đọc
// state sống lúc gọi; mảng zombies luôn lấy qua zombies() vì
// loadZone gán lại mảng mới.
const zombieSimHost: ZombieSimHost = {
  ai: () => zombieAi,
  index: () => zombieIndex,
  zombies: () => zombies,
  pop: () => zombiePop,
  zoneSlug: () => state.zoneSlug,
  hasMap: () => !!currentMap,
  isPlaying: () => gamePhase === 'playing',
  isDead: () => state.dead,
  day: () => state.day,
  nowAbsMin: () => nowAbsMin(),
  difficultyMult: () => state.difficulty === 'apocalypse' ? 1.4 : state.difficulty === 'hard' ? 1.2 : 1.0,
  player: () => player,
  hitBuilding: (x, z) => currentMap ? hitBuildingFast(currentMap, x, z) : false,
  inWater: (x, z) => currentMap ? insideAnyWater(currentMap, x, z) : false,
  roads: () => currentMap ? currentMap.roads : [],
  noteIndexLen: (len) => { zombieIndexLen = len; },
  alert: (x, z, r, ignoreStorm) => combat.alert(x, z, r, ignoreStorm),
  playerMotion: () => {
    const moving = !drivingVehicle && (
      heldUp() || heldLeft() || heldDown() || heldRight() ||
      touchMoveX !== 0 || touchMoveZ !== 0);
    return { moving, running: moving && !sneaking && (sprintHeld() || touchRunHeld) && state.stamina > 4 };
  },
};
const zombieSim = new ZombieSim3D(zombieSimHost);
// loop5-barter: trust + túi đồ riêng của từng NPC đồng hành (index
// 0-2 khớp worldMgr.npcs; NPC chưa chiêu mộ cũng có túi sẵn nhưng
// chỉ mở barter được sau khi chiêu mộ).
let npcBarter: NpcBarterState[] = [];
// Danh tiếng: mốc phút game của lần NPC Thân thiết xả đạn cứu gần
// nhất (cooldown cứu viện 1 giờ game, lưu save qua fragment npcBarter).
let lastRepRescueAbsMin = 0;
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
/** UI đợt 1 — inventory 2-pane kiểu Zomboid: container mà pane phải
 *  của [I] đang hiện. Chỉ set khi [I] mở ra từ modal loot đang mở
 *  (openInventoryModal chụp activeLootTarget TRƯỚC khi closeAllModals
 *  null nó); đóng [I] thì null lại — không chuyển đồ từ xa. */
let invLootTarget: { key: string; title: string; lootKind: string; bIdx?: number; fIdx?: number } | null = null;
let drivingVehicle: Vehicle3D | null = null;
let touchMoveX = 0, touchMoveZ = 0;
/** UI đợt 6 — nút cảm ứng CHẠY đang giữ (giữ thì chạy như Shift). */
let touchRunHeld = false;

// --- Placed generators, per zone (loop3-gen-vanish) ------------------------
// Plain-data store (see generator3d.ts): the live THREE generators in
// fxMgr are wiped by clearAll() on every loadZone, so this store —
// one entry per placed generator, tagged with its zone, fuel = live
// tank level at snapshot time — is what survives zone changes and
// what saveGame serialises (all zones, no SAVE_VERSION bump — old
// saves just load with zone-less entries treated as the save's zone).
let placedGenerators: PlacedGeneratorSave[] = [];

/** Lưới điện thế giới (power3d): quận -> ngày đầu tiên mất điện.
 *  Roll 1 lần lúc tạo nhân vật mới, lưu save field `powerGrid`;
 *  Continue save cũ thiếu field thì ngày cắt suy từ hash
 *  (blackoutDayForZone). Quận đã báo mất điện 1 lần thì không báo
 *  lại trong ván này (cả toast hourly lẫn toast vào quận). */
let powerGrid: PowerGrid = {};
const powerToastedZones = new Set<string>();

/** Trạng thái cảm lạnh (cold3d): phơi nhiễm / giai đoạn ốm sống
 *  trong 1 object giữ tham chiếu — host giờ + host save cùng đọc
 *  object này; `coldStaminaMult` là hệ số hồi thể lực hiện tại
 *  (1 / 0,7 cảm lạnh / 0,4 viêm phổi), cập nhật bởi block giờ
 *  cảm lạnh + đường ngủ, áp ở 2 chỗ hồi thể lực trong animate. */
const coldState: Cold3DState = freshCold3d();
let coldStaminaMult = 1;
/** Trạng thái tập thể dục (exercise3d): đau cơ + buổi đã tập trong
 *  ngày — sống trong 1 object giữ tham chiếu, save fragment đọc/ghi
 *  qua exerciseSaveHost. */
let exerciseState: ExerciseSave = freshExercise3d();
/** Trạng thái đọc sách (skillbooks3d): tiến độ đọc dở theo id sách
 *  + sách đã đọc xong — save fragment đọc/ghi qua
 *  skillBooksSaveHost. */
let skillBooksState: SkillBooksSave = freshSkillBooks3d();
/** Thể lực tối đa theo cấp Thể lực (đợt 3 — tập thể dục: 100 +
 *  5/cấp trên 1, Lv.10 = 145). Thay mọi trần 100 cứng của stamina.
 *  Đợt 17 — calories: quá cân/quá gầy giảm thể lực tối đa. */
function staminaMax(): number { return staminaMaxForFitness(deep.skills.fitness.level) * weightStaminaMult(calorieSave.weightKg); }
/** Hệ số hồi thể lực khi đau cơ (đợt 3): ×0,7 khi đang đau, 1 khi khỏe. */
function soreRegenMult(): number { return isSore(exerciseState, nowAbsMin()) ? EXERCISE3D.soreRegenMult : 1; }
/** Hệ số tốc độ di chuyển khi đau cơ (đợt 3): ×0,9 khi đang đau, 1 khi khỏe. */
function soreSpeedMult(): number { return isSore(exerciseState, nowAbsMin()) ? EXERCISE3D.soreSpeedMult : 1; }
/** Bể xăng trạm xăng (fuel3d): quận -> [can còn lại...] theo idx
 *  POI kind 'fuel' của quận. Quận chưa vào / save cũ thiếu thì
 *  bể mặc định theo hash (defaultTankFor); bơm trừ trực tiếp vào
 *  đây, lưu save field `fuelStations`, không bump v5. */
let fuelTanks: Record<string, number[]> = {};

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
/** Dây thừng ga đã gắn (per-zone, như xác/bẫy — xem sheetrope3d.ts). */
let sheetRopes: SheetRopeAttachment[] = [];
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

/** Vẽ lại xác của quận hiện tại (gọi sau loadZone / khi xác thêm/bớt).
 *  Đợt 39 dsanimal — cờ bật thì xác lục được vẽ bằng billboard xác
 *  zombie 2D (+ blob riêng neo xuống đất), thay hộp thân + cầu đầu 3D;
 *  cờ tắt → hộp+cầu cũ như trước. Xác thừa quá cap 128 thì không có
 *  visual nhưng vẫn lục được bằng [E] (prompt đọc từ store). */
function refreshCorpseVisuals(): void {
  corpseGroup.clear();
  const here = corpsesHere();
  if (DSANIMAL_ENABLED && dsZombieCorpseMesh) {
    let n = 0;
    for (const c of here) {
      if (n >= dsZombieCorpseMesh.count) break;
      setDsAnimalInstance(dsZombieCorpseMesh, n, 'zombieCorpse', c.x, c.z, 0);
      if (dsZombieCorpseBlobMesh) setDsAnimalBlobInstance(dsZombieCorpseBlobMesh, n, c.x, c.z, 0.7);
      n++;
    }
    for (let i = n; i < dsZombieCorpseMesh.count; i++) hideDsAnimalInstance(dsZombieCorpseMesh, i);
    dsZombieCorpseMesh.instanceMatrix.needsUpdate = true;
    if (dsZombieCorpseBlobMesh) {
      for (let i = n; i < dsZombieCorpseBlobMesh.count; i++) hideDsAnimalBlobInstance(dsZombieCorpseBlobMesh, i);
      dsZombieCorpseBlobMesh.instanceMatrix.needsUpdate = true;
    }
    return;
  }
  for (const c of here) {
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
  for (let i = houseAlarms.length - 1; i >= 0; i--) {
    const a = houseAlarms[i];
    if (a.zone !== state.zoneSlug) continue;
    // Lưới điện: còi đang hú mà nhà mất điện (tới ngày cắt, hoặc
    // máy phát vừa hết xăng) thì còi tắt hẳn — gỡ entry để sau này
    // có điện lại thì đột nhập vẫn hú được như thường.
    if (!a.silenced && a.ringingUntilAbsMin !== null && now < a.ringingUntilAbsMin) {
      const b = currentMap?.buildings[a.bIdx];
      if (b) {
        const c = houseCenter(b.poly);
        if (!housePowered(powerGrid, state.zoneSlug, state.day, c.x, c.z, fxMgr.generators.map((g) => ({ x: g.x, z: g.z, running: g.fuel.running })))) {
          houseAlarms.splice(i, 1);
          showToast(`🔕 Báo động ${buildingDisplayName(b)} đã tắt vì mất điện.`);
          continue;
        }
      }
    }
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
 *  còi 90 phút game, kéo zombie trong 60m về nhà.
 *  Lưới điện (power3d): nhà mất điện thì báo động CHẾT — không hú,
 *  trừ khi máy phát đang chạy gần nhà cấp điện lại. */
function maybeTriggerHouseAlarm(bIdx: number, x: number, z: number, why: string): void {
  if (!currentMap) return;
  const b = currentMap.buildings[bIdx];
  if (!b || !houseHasAlarm(state.zoneSlug, bIdx, b)) return;
  if (houseAlarms.some((a) => a.zone === state.zoneSlug && a.bIdx === bIdx && !a.silenced)) return;
  const c = houseCenter(b.poly);
  if (!housePowered(powerGrid, state.zoneSlug, state.day, c.x, c.z, fxMgr.generators.map((g) => ({ x: g.x, z: g.z, running: g.fuel.running })))) return;
  const now = nowAbsMin();
  houseAlarms.push({ zone: state.zoneSlug, bIdx, ringingUntilAbsMin: now + ALARM3D.ringMinutes, silenced: false, lastPullAbsMin: now });
  zombieAi.emitNoise(x, z, ALARM3D.pullRadius, zombies, { zombieIndex });
  showToast(`🚨 BÁO ĐỘNG ${buildingDisplayName(b)} hú còi (${why}) — zombie trong 60m đang kéo về! Vào nhà [E] tắt ở bảng điều khiển.`);
  saveGame(true);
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
  combat.alert(spot.x, spot.z, SUPPLYDROP3D.dropNoiseRadius);
  showToast(`📦 Trực thăng vừa thả hàng tiếp tế ở ${crate.area}! Tới lấy nhanh — tiếng ồn đang kéo zombie tới đó!`);
  syncHud(); saveGame(true);
  return crate;
}

// --- Siege night (loop7-siege) -------------------------------------------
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

// --- Companion cats (đợt 3) -------------------------------------------
// Mèo hoang (2/quận) thuần bằng Cá tươi / Thịt tươi [E]; mèo thuần
// lượn quanh người chơi, kêu meo meo báo zombie (không kéo zombie
// tới, khác chó sủa), thỉnh thoảng bắt chuột mang về 1 Thịt tươi,
// leo được tầng trên. Mèo sống trong `cats` ở main3d — KHÔNG vào
// worldMgr (clearAll() mỗi loadZone sẽ wipe), như chó.
let cats: CatState[] = [];
let nextCatId = 1;
/** Bump on any cat change so the [E] prompt re-reads cat state. */
let catVersion = 0;
/** THREE group per live cat (id → mesh), owned by main3d. */
const catMeshes = new Map<number, THREE.Group>();

// --- Chickens + coops (đợt 5) ------------------------------------------
// Gà hoang (3/quận) thuần bằng Gạo [E]; gà mái đã thuần cần chuồng
// mới đẻ trứng (1 trứng/ngày, 90%); chuồng chế [C] 6 Ván + 6 Đinh
// (Chế tạo 2), đặt ngoài trời [E]; gà ăn Gạo từ máng + uống nước từ
// máng, chuồng bẩn thì gà bệnh, đói/khát 24h thì gà chết; trống +
// mái trong chuồng sinh sản 15%/ngày. Gà thuần KHÔNG đi theo qua
// quận (khác chó/mèo) — ở lại chuồng/quận của nó. Gà + chuồng sống
// trong `chickens` / `coops` ở main3d — KHÔNG vào worldMgr
// (clearAll() mỗi loadZone sẽ wipe), như chó/mèo.
let chickens: ChickenState3D[] = [];
let nextChickenId = 1;
let coops: CoopState3D[] = [];
let nextCoopId = 1;
// Đợt 6 — map marks: marker do người chơi đặt trên map [M] — sống ở
// đây như chickens/coops (KHÔNG vào worldMgr: loadZone clearAll sẽ
// xóa). targetMarkId = marker đích của la bàn HUD (null = gần nhất).
let mapMarks: MapMark3D[] = [];
let nextMarkId = 1;
let targetMarkId: number | null = null;
// UI đợt 5 — hotbar [1–5]: 5 ô nhanh, mỗi ô giữ 1 item id (null =
// ô trống). Gán qua menu chuột phải trong túi; phím 1–5 / bấm ô
// dùng ngay; lưu save qua fragment 'hotbar' (xem hotbar3d.ts).
let hotbar: HotbarSlots = emptyHotbar();
/** Bump on any chicken/coop change so the [E] prompt re-reads state. */
let chickenVersion = 0;
/** THREE group per live chicken (id → mesh), owned by main3d. */
const chickenMeshes = new Map<number, THREE.Group>();
/** THREE group per placed coop (id → mesh), owned by main3d. */
const coopMeshes = new Map<number, THREE.Group>();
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

// --- Drying racks (đợt 5-preserve) ----------------------------------------
// Giá phơi sống trong plain array + save (field `dryingRacks`, no
// SAVE_VERSION bump — old saves load with no racks), cùng mẫu với
// bẫy thú: array KHÔNG bị loadZone xóa, giá theo quận.
let dryingRacks: DryingRack3D[] = [];
let rackVersion = 0;

// --- Bẫy phòng thủ (đợt 6-traps2) -----------------------------------------
// Hố gai + hàng rào điện sống trong plain array + save (fragment
// `traps2`, không bump SAVE_VERSION — save cũ thiếu field thì bắt
// đầu từ 0), cùng mẫu giá phơi/bẫy thú: array KHÔNG bị loadZone
// xóa, bẫy theo quận. Hố gai tối đa 6 toàn thế giới.
let spikePits: SpikePit3D[] = [];
let electricFences: ElectricFence3D[] = [];
// nextTrapId đã có cho bẫy thú (forage) — traps2 dùng tên riêng.
let nextTrap2Id = 1;
let trap2Version = 0;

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
// Đợt 5-preserve: giá phơi — 2 cột gỗ + 2 thanh ngang, món đang
// phơi treo thành hộp nhỏ màu theo món trên thanh ngang trên.
const rackGroup = new THREE.Group();
scene.add(rackGroup);
const rackWoodMat = new THREE.MeshLambertMaterial({ color: 0x8a6a3f });
const rackSlotMats = new Map<number, THREE.MeshLambertMaterial>();
function rackSlotMat(color: number): THREE.MeshLambertMaterial {
  let m = rackSlotMats.get(color);
  if (!m) { m = new THREE.MeshLambertMaterial({ color }); rackSlotMats.set(color, m); }
  return m;
}

/** Giá trong quận hiện tại (chỉ render quận này). */
function racksHere(): DryingRack3D[] {
  return dryingRacks.filter((r) => (r.zone ?? state.zoneSlug) === state.zoneSlug);
}

function refreshRackVisuals(): void {
  rackGroup.clear();
  for (const r of racksHere()) {
    const g = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(0.08, 1.6, 0.08);
    for (const px of [-0.8, 0.8]) {
      const post = new THREE.Mesh(postGeo, rackWoodMat);
      post.position.set(px, 0.8, 0);
      post.castShadow = true;
      g.add(post);
    }
    const barGeo = new THREE.BoxGeometry(1.68, 0.06, 0.06);
    for (const by of [0.9, 1.4]) {
      const bar = new THREE.Mesh(barGeo, rackWoodMat);
      bar.position.set(0, by, 0);
      g.add(bar);
    }
    // Món đang phơi: hộp nhỏ treo dưới thanh ngang (ô 0–1 thanh
    // trên, ô 2–3 thanh dưới), màu theo món.
    r.slots.forEach((s, i) => {
      const piece = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.35, 0.05), rackSlotMat(rackSlotColor(s.foodId)));
      piece.position.set(-0.6 + (i % 2) * 1.2, (i < 2 ? 1.4 : 0.9) - 0.22, 0);
      g.add(piece);
    });
    g.position.set(r.x, 0, r.z);
    rackGroup.add(g);
  }
}

/** Nearest item in a list to the player within maxD (M2): the
 *  three nearest* helpers shared this loop, so one generic now
 *  serves all three — each keeps its own signature + default
 *  maxD, so call sites don't change. */
function nearestToPlayer<T extends { x: number; z: number }>(items: readonly T[], maxD: number): T | null {
  let best: T | null = null, bd = maxD;
  for (const it of items) {
    const d = Math.hypot(it.x - player.x, it.z - player.z);
    if (d < bd) { bd = d; best = it; }
  }
  return best;
}

/** Đợt 5-preserve: giá gần người chơi nhất trong tầm [E]. */
function nearestRack(maxD: number = PRESERVE3D.rackReach): DryingRack3D | null {
  return nearestToPlayer(racksHere(), maxD);
}

/** Đợt 6-traps2: hố gai / hàng rào điện gần người chơi nhất trong tầm [E]. */
function nearestPit(maxD: number = TRAPS2.pitReach): SpikePit3D | null {
  return nearestToPlayer(pitsHere(spikePits, state.zoneSlug), maxD);
}
function nearestFence(maxD: number = TRAPS2.fenceReach): ElectricFence3D | null {
  return nearestToPlayer(fencesHere(electricFences, state.zoneSlug), maxD);
}

// Đợt 6-traps2: bẫy phòng thủ — hố = đĩa đất tối + cọc nhọn,
// rào = 2 cột + 2 sợi dây ngang (sáng vàng khi có điện, xám khi
// mất điện — màu dây quyết lúc refresh theo fencePoweredAt).
const trap2Group = new THREE.Group();
scene.add(trap2Group);
const pitDirtMat = new THREE.MeshLambertMaterial({ color: 0x2a1c10 });
const spikeMat = new THREE.MeshLambertMaterial({ color: 0xb9b3a4 });
const fencePostMat = new THREE.MeshLambertMaterial({ color: 0x5a5a5a });
const fenceWireOnMat = new THREE.MeshLambertMaterial({ color: 0xffd23f });
const fenceWireOffMat = new THREE.MeshLambertMaterial({ color: 0x777777 });
function refreshTrap2Visuals(): void {
  trap2Group.clear();
  for (const p of pitsHere(spikePits, state.zoneSlug)) {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(TRAPS2.pitRadius, 16), pitDirtMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.02;
    g.add(disc);
    // 6 cọc nhọn chĩa lên, nghiêng ra ngoài như hố gai thật.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.7, 6), spikeMat);
      spike.position.set(Math.cos(a) * 0.7, 0.3, Math.sin(a) * 0.7);
      spike.rotation.z = -Math.cos(a) * 0.35;
      spike.rotation.x = Math.sin(a) * 0.35;
      g.add(spike);
    }
    // Hố mòn thì cọc gãy dần (mòn 20% = gãy ~1 cọc) — nhìn là
    // biết hố sắp vỡ.
    const broken = Math.floor((100 - p.cond) / 20);
    for (let i = 0; i < broken && i < g.children.length - 1; i++) {
      const spike = g.children[i + 1];
      if (spike) spike.visible = false;
    }
    g.position.set(p.x, 0, p.z);
    trap2Group.add(g);
  }
  for (const f of fencesHere(electricFences, state.zoneSlug)) {
    const g = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(0.12, 1.4, 0.12);
    for (const px of [-0.9, 0.9]) {
      const post = new THREE.Mesh(postGeo, fencePostMat);
      post.position.set(px, 0.7, 0);
      post.castShadow = true;
      g.add(post);
    }
    const powered = fencePoweredAt(powerGrid, state.zoneSlug, state.day, f.x, f.z,
      fxMgr.generators.map((gen) => ({ x: gen.x, z: gen.z, running: gen.fuel.running })));
    const wireMat = powered ? fenceWireOnMat : fenceWireOffMat;
    const wireGeo = new THREE.BoxGeometry(1.92, 0.04, 0.04);
    for (const wy of [0.6, 1.1]) {
      const wire = new THREE.Mesh(wireGeo, wireMat);
      wire.position.set(0, wy, 0);
      g.add(wire);
    }
    g.position.set(f.x, 0, f.z);
    trap2Group.add(g);
  }
}

/** The shared placement-world adapter for traps
 *  and farm plots (M1): the adapters were line-identical
 *  except the final `*Near` field, so one object now serves
 *  the pure placement checks (canPlaceTrapAt3D /
 *  canDigAt3D) — the extra fields are ignored
 *  by each interface (structural typing). builtNear blocks walls
 *  + generators + campfires for all three: farmWorld used to miss
 *  the campfire clause only because it predates campfires
 *  (farming 7f7dca3 17:39 < cooking 113c234 19:49, same day) — an
 *  oversight, not a rule, so plots now block near campfires too. */
function placementWorld(): { isWater(x: number, z: number): boolean; isInsideBuilding(x: number, z: number): boolean; roadEdgeDist(x: number, z: number): number; builtNear(x: number, z: number, r: number): boolean; trapNear(x: number, z: number, r: number): boolean; plotNear(x: number, z: number, r: number): boolean; rackNear(x: number, z: number, r: number): boolean; pitNear(x: number, z: number, r: number): boolean; fenceNear(x: number, z: number, r: number): boolean; inBounds(x: number, z: number): boolean } {
  const map = currentMap!;
  return {
    isWater: (x, z) => insideAnyWater(map, x, z),
    isInsideBuilding: (x, z) => hitBuildingFast(map, x, z),
    roadEdgeDist: (x, z) => nearestRoadEdgeDist(x, z),
    builtNear: (x, z, r) => fxMgr.walls.some((w) => Math.hypot(w.x - x, w.z - z) < r + 1.2) || fxMgr.generators.some((g) => Math.hypot(g.x - x, g.z - z) < r + 1.2) || campfires.some((f) => Math.hypot(f.x - x, f.z - z) < r + 1.2),
    rackNear: (x, z, r) => dryingRacks.some((rk) => Math.hypot(rk.x - x, rk.z - z) < r),
    trapNear: (x, z, r) => forageTraps.some((t) => Math.hypot(t.x - x, t.z - z) < r),
    plotNear: (x, z, r) => farmPlots.some((p) => Math.hypot(p.x - x, p.z - z) < r),
    pitNear: (x, z, r) => spikePits.some((p) => Math.hypot(p.x - x, p.z - z) < r),
    fenceNear: (x, z, r) => electricFences.some((f) => Math.hypot(f.x - x, f.z - z) < r),
    inBounds: (x, z) => Math.abs(x) < 2000 && Math.abs(z) < 2000,
  };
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

/** Đợt 3 loop3-survivor: đặt lại anchor điểm hẹn đổi đồ của nhóm
 *  cho quận/ngày hiện tại. Key-guard như refreshQuestVisual — chỉ
 *  ghi key SAU khi resolve thành công, không cache kết quả null.
 *  Chỉ hiện khi điểm hẹn đang mở hôm nay ở đúng quận (hết ngày là
 *  hết hạn, đổi xong thì ẩn). */
let survivorVisualKey = '';
function refreshSurvivorVisual(): void {
  const m = survivorMeetupToday(survivor, state.day);
  const key = `${state.zoneSlug}:${survivor.meetupDay}:${survivor.meetupSpotIdx}:${survivor.tradedDay}`;
  if (key === survivorVisualKey) return;
  const specZone = TRADER_SPOTS[m?.spotIdx ?? -1]?.zoneSlug;
  if (!m || survivor.tradedDay === state.day || !specZone || specZone !== state.zoneSlug) {
    survivorAnchor = null;
    return;
  }
  survivorAnchor = currentMap ? resolveSurvivorAnchor(currentMap, m.spotIdx) : null;
  if (!survivorAnchor) return;
  survivorVisualKey = key;
}

/** Đợt 4 — chợ phiên: đặt lại anchor điểm chợ + mesh quầy chợ cho
 *  quận/giờ hiện tại. Key-guard như refreshSurvivorVisual — chỉ ghi
 *  key SAU khi resolve thành công, không cache kết quả null khi map
 *  đang tải (xem ghi chú refreshTraderVisual). NHƯNG trạng thái
 *  "đóng cửa / không ở Phố Cổ" là trạng thái ổn định (không phải
 *  null tạm) nên vẫn ghi key — nếu không, sáng Chủ nhật mở cửa lại
 *  sẽ trùng key cũ của thứ Bảy và quầy không hiện lại. */
let marketVisualKey = '';
function refreshMarketVisual(): void {
  market = ensureMarketForWeek(market, state.day);
  const hour = Math.floor(state.gameMinutes / 60);
  const open = isMarketOpen(state.day, hour);
  const key = `${state.zoneSlug}:${market.weekKey}:${open ? 'open' : 'closed'}`;
  if (key === marketVisualKey) return;
  if (!open || state.zoneSlug !== MARKET_SPOT.zoneSlug) {
    marketAnchor = null;
    marketGroup.visible = false;
    marketVisualKey = key;
    return;
  }
  marketAnchor = currentMap ? resolveMarketAnchor(currentMap) : null;
  if (!marketAnchor) {
    marketGroup.visible = false;
    return;
  }
  marketVisualKey = key;
  marketGroup.position.set(marketAnchor.x, 0, marketAnchor.z);
  marketGroup.visible = true;
}

/** Đợt 5 — chợ đen: làm mới visual chợ đen — kho theo đêm + anchor
 *  theo giờ mở/đóng + quận hiện tại (key-guard nên gọi mỗi frame
 *  vẫn rẻ). Ban ngày / quận khác thì ẩn quầy + anchor null. */
let blackMarketVisualKey = '';
function refreshBlackMarketVisual(): void {
  const hour = Math.floor(state.gameMinutes / 60);
  blackmarket = ensureBlackMarketForNight(blackmarket, nightKeyForHour(state.day, hour));
  const open = isBlackMarketOpen(state.day, hour);
  const key = `${state.zoneSlug}:${blackmarket.nightKey}:${open ? 'open' : 'closed'}`;
  if (key === blackMarketVisualKey) return;
  if (!open || state.zoneSlug !== BLACKMARKET_SPOT.zoneSlug) {
    blackMarketAnchor = null;
    blackMarketGroup.visible = false;
    blackMarketVisualKey = key;
    return;
  }
  blackMarketAnchor = currentMap ? resolveBlackMarketAnchor(currentMap) : null;
  if (!blackMarketAnchor) {
    blackMarketGroup.visible = false;
    return;
  }
  blackMarketVisualKey = key;
  blackMarketGroup.position.set(blackMarketAnchor.x, 0, blackMarketAnchor.z);
  blackMarketGroup.visible = true;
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

/** loop6-radioquest: giao đồ ở điểm hẹn — đủ đồ thì trừ ĐÚNG số
 *  lượng yêu cầu + cộng thưởng (theo bậc đã roll lúc phát nhiệm
 *  vụ), thiếu thì từ chối (không trừ gì). Túi không còn chỗ cho
 *  thưởng thì cũng từ chối trước khi trừ đồ, để không mất đồ oan. */
function deliverQuestAtSpot(): void {
  if (!questAnchor || quest.status !== 'open') return;
  const chk = checkQuestDelivery(quest, state.day, (id) => countItem(id));
  if (!chk.ok) { showToast(`📻 ${chk.reason}`); return; }
  // Danh tiếng: có NPC Thân thiết đã chiêu mộ thì nhiệm vụ được
  // thêm quà cảm ơn (tính luôn vào cân nặng phải chừa chỗ).
  const repBonusEligible = repQuestBonusEligible(npcBarter.map((bs, i) => ({ trust: bs.trust, recruited: worldMgr.npcs[i]?.recruited ?? false })));
  const repBonus = repBonusEligible ? REP_QUEST_BONUS : [];
  const rewardWeight = quest.reward.reduce((s, r) => s + (ITEMS[r.id]?.weight ?? 0.2) * r.qty, 0)
    + repBonus.reduce((s, r) => s + (ITEMS[r.id]?.weight ?? 0.2) * r.qty, 0);
  const freedWeight = (ITEMS[quest.itemId]?.weight ?? 0.2) * quest.qty;
  if (totalWeight() - freedWeight + rewardWeight > state.maxWeight + 0.01) {
    showToast('📻 Túi đầy — dọn chỗ cho phần thưởng rồi quay lại giao đồ.');
    return;
  }
  removeItem(quest.itemId, quest.qty);
  const rewardText = quest.reward.map((r) => `${ITEMS[r.id]?.name ?? r.id} ×${r.qty}`).join(', ');
  for (const r of quest.reward) addItem(r.id, r.qty);
  if (repBonus.length > 0) {
    for (const r of repBonus) addItem(r.id, r.qty);
  }
  const giver = questGiverName(quest.spotIdx);
  quest = completeQuest(quest, state.day);
  questVisualKey = '';
  // Danh tiếng: tiếng tốt lan xa — mọi NPC +5 tin cậy.
  for (const bs of npcBarter) noteQuestCompleted(bs);
  playLootChime();
  const bonusText = repBonus.length > 0
    ? ` + quà cảm ơn danh tiếng: ${repBonus.map((r) => `${ITEMS[r.id]?.name ?? r.id} ×${r.qty}`).join(', ')}`
    : '';
  showToast(`✅ Đã giúp ${giver}! Nhận thưởng: ${rewardText}${bonusText} (đã hoàn thành ${quest.completedCount} nhiệm vụ${quest.completedCount >= QUEST3D.veteranAfter ? ' — từ giờ nhiệm vụ sau thưởng tốt hơn 1 bậc!' : ''}) · Danh tiếng với NPC +${REP3D.questGain}.`);
  syncHud(); saveGame(true);
}

/** Đợt 3 loop3-survivor: đổi đồ ở điểm hẹn — đủ đồ thì trừ ĐÚNG số
 *  lượng nhóm cần + cộng đồ đổi, thiếu thì từ chối (không trừ gì).
 *  Túi không còn chỗ cho đồ đổi thì cũng từ chối trước khi trừ đồ,
 *  để không mất đồ oan (cùng luật deliverQuestAtSpot). */
function deliverSurvivorTrade(): void {
  if (!survivorAnchor) return;
  const m = survivorMeetupToday(survivor, state.day);
  if (!m) return;
  const chk = checkSurvivorTrade(survivor, state.day, (id) => countItem(id));
  if (!chk.ok) { showToast(`📻 ${chk.reason}`); return; }
  const offerWeight = m.offer.reduce((s, r) => s + (ITEMS[r.id]?.weight ?? 0.2) * r.qty, 0);
  const freedWeight = (ITEMS[m.wantId]?.weight ?? 0.2) * m.wantQty;
  if (totalWeight() - freedWeight + offerWeight > state.maxWeight + 0.01) {
    showToast('📻 Túi đầy — dọn chỗ cho đồ đổi rồi quay lại điểm hẹn.');
    return;
  }
  removeItem(m.wantId, m.wantQty);
  for (const r of m.offer) addItem(r.id, r.qty);
  survivor.tradedDay = state.day;
  survivorVisualKey = '';
  // Danh tiếng: tiếng tốt lan xa — mọi NPC +5 tin cậy (cùng hàm
  // nhiệm vụ radio: noteQuestCompleted).
  for (const bs of npcBarter) noteQuestCompleted(bs);
  playLootChime();
  const offerText = m.offer.map((r) => `${ITEMS[r.id]?.name ?? r.id} ×${r.qty}`).join(', ');
  showToast(`✅ Đã đổi ${m.wantQty}× ${ITEMS[m.wantId]?.name ?? m.wantId} với ${survivorContactName(m.spotIdx)} — nhận: ${offerText} · Danh tiếng với NPC +${REP3D.questGain}.`);
  syncHud(); saveGame(true);
}

/** Đợt 4 — chợ phiên: giao nhiệm vụ chợ (mang đồ tới chợ cho Bà Hai)
 *  — đủ đồ thì trừ ĐÚNG số lượng chợ cần + cộng đồ đổi, thiếu thì từ
 *  chối (không trừ gì). Túi không còn chỗ cho đồ đổi thì cũng từ chối
 *  trước khi trừ đồ, để không mất đồ oan (cùng luật
 *  deliverSurvivorTrade). Giao xong: questDoneWeek = tuần này (chỉ
 *  1 lần/tuần), mọi NPC +5 tin cậy (cùng hàm nhiệm vụ radio). */
function deliverMarketQuest(): void {
  if (!marketAnchor) return;
  const chk = checkMarketQuest(market, state.day, (id) => countItem(id));
  if (!chk.ok) { showToast(`🛒 ${chk.reason}`); return; }
  const q = rollMarketQuest(weekKeyForDay(state.day));
  const offerWeight = q.offer.reduce((s, r) => s + (ITEMS[r.id]?.weight ?? 0.2) * r.qty, 0);
  const freedWeight = (ITEMS[q.want.id]?.weight ?? 0.2) * q.want.qty;
  if (totalWeight() - freedWeight + offerWeight > state.maxWeight + 0.01) {
    showToast('🛒 Túi đầy — dọn chỗ cho đồ đổi rồi quay lại chợ.');
    return;
  }
  removeItem(q.want.id, q.want.qty);
  for (const r of q.offer) addItem(r.id, r.qty);
  market.questDoneWeek = weekKeyForDay(state.day);
  marketVisualKey = '';
  for (const bs of npcBarter) noteQuestCompleted(bs);
  playLootChime();
  const offerText = q.offer.map((r) => `${ITEMS[r.id]?.name ?? r.id} ×${r.qty}`).join(', ');
  showToast(`✅ Đã giao ${q.want.qty}× ${ITEMS[q.want.id]?.name ?? q.want.id} cho ${MARKET_SPOT.vendorName} ở chợ phiên — nhận: ${offerText} · Danh tiếng với NPC +${REP3D.questGain}.`);
  syncHud(); saveGame(true);
}

function nearestTrap(maxD: number = TRAPS3D.reach): Trap3D | null {
  return nearestToPlayer(trapsHere(), maxD);
}

/** Is (x, z) inside a park/grass landuse polygon? Forage ground
 *  (and the good trap spot): pointInPoly on the map's own landuse,
 *  same convention as insideAnyBuilding (poly y = world z).
 *  Đợt 29: thêm 'pitch' — sân cỏ (sân bóng) cũng là cỏ. Probe thật
 *  trên pitch Phố Cổ (676,30): sân cỏ xanh có vạch trắng (vòng tròn
 *  giữa sân) nhưng đứng lên không có prompt hái lượm — chỉ có prompt
 *  nông trại. Mở 'pitch' CHUNG cho cả 3 chỗ dùng hàm này: hái lượm
 *  (forage3d) + bonus bẫy cỏ (trapSiteBonusAt) + animalSpawnOk —
 *  cả 3 đều hợp lý trên sân cỏ (thú gặm cỏ trên pitch, bẫy đặt trên
 *  pitch cũng được bonus). Lưu ý: world3d.isGrassPoint3D đã đồng bộ
 *  thêm 'pitch' ở đợt 30 (thú trên pitch gặm cỏ được) — trước đó chỉ
 *  park/grass, thú spawn trên pitch được nhưng chưa gặm cỏ tại đó. */
function isOnForageGround(x: number, z: number): boolean {
  if (!currentMap) return false;
  for (const lu of currentMap.landuse ?? []) {
    if (lu.kind !== 'park' && lu.kind !== 'grass' && lu.kind !== 'pitch') continue;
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

// --- Campfire & cooking (loop2-cooking) ------------------------------------
// Campfires live in memory + save (fields `cookingCampfires` /
// `cookingSpoil`, no SAVE_VERSION bump — old saves just load with
// no fires and fresh spoil clocks). Visuals are plain flat-colour
// meshes + a PointLight, no hand-drawn textures: a stone ring, a
// log cone and a flickering flame cone + grey smoke puffs.
let campfires: Campfire3D[] = [];
/** Nhà đang / đã cháy (lửa lan — fire3d.ts). Nhà cháy rụi vẫn giữ
 *  trong danh sách để loot vẫn tro + không bén lại; save qua
 *  fragment 'houseFires' (optional, không bump v5). */
let houseFires: HouseFire3D[] = [];
/** Cây đang cháy do sét (lightningfire3d.ts). Cháy 3 giờ game rồi
 *  tắt hẳn (gỡ khỏi danh sách, không lưu lại); save qua fragment
 *  'treeFires' (optional, không bump v5). */
let treeFires: TreeFire3D[] = [];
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

// --- House fire visuals (fire3d) -------------------------------------------
// Ngọn lửa + cột khói + đèn cam tại tâm nhà đang cháy, scale theo
// độ cháy (âm ỉ nhỏ, cháy lớn to). Nhóm riêng, refresh ở loadZone +
// mỗi lần lửa đổi trạng thái (tick giờ / dập / molotov / cháy rụi).
interface HouseFireVisual { fire: HouseFire3D; group: THREE.Group; flame: THREE.Mesh; smoke: THREE.Mesh; light: THREE.PointLight; baseScale: number; }
let houseFireVisuals: HouseFireVisual[] = [];
const houseFireGroup = new THREE.Group();
scene.add(houseFireGroup);
const houseFireFlameGeo = new THREE.ConeGeometry(2.2, 6, 8);
const houseFireFlameMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.9 });
const houseFireSmokeGeo = new THREE.CylinderGeometry(1.4, 2.6, 20, 10, 1, true);
const houseFireSmokeMat = new THREE.MeshBasicMaterial({ color: 0x6b6f75, transparent: true, opacity: 0.3, side: THREE.DoubleSide });

function addHouseFireVisual(f: HouseFire3D): void {
  if (!currentMap || !currentMap.buildings[f.bIdx]) return;
  const c = houseCenter(currentMap.buildings[f.bIdx].poly);
  const group = new THREE.Group();
  const flame = new THREE.Mesh(houseFireFlameGeo, houseFireFlameMat);
  flame.position.y = 3;
  group.add(flame);
  const smoke = new THREE.Mesh(houseFireSmokeGeo, houseFireSmokeMat);
  smoke.position.y = 12;
  group.add(smoke);
  const light = new THREE.PointLight(0xff7b24, 2.2, 32, 1.5);
  light.position.y = 4;
  group.add(light);
  group.position.set(c.x, 0, c.z);
  houseFireGroup.add(group);
  const v: HouseFireVisual = { fire: f, group, flame, smoke, light, baseScale: 1 };
  houseFireVisuals.push(v);
  updateHouseFireVisualScale(v);
}

function updateHouseFireVisualScale(v: HouseFireVisual): void {
  const f = v.fire;
  const s = 0.35 + (f.intensity / 100) * 0.85;
  v.baseScale = s;
  v.flame.scale.set(s, s, s);
  v.smoke.scale.set(0.6 + f.intensity / 150, 1, 0.6 + f.intensity / 150);
  v.light.intensity = f.stage === 'burning' ? 2.4 : 0.7;
}

function refreshHouseFireVisuals(): void {
  for (const v of houseFireVisuals) houseFireGroup.remove(v.group);
  houseFireVisuals = [];
  if (!currentMap) return;
  for (const f of houseFires) {
    if (f.zone !== state.zoneSlug || f.stage === 'burnt') continue;
    addHouseFireVisual(f);
  }
}

// --- Tree fire visuals (lightningfire3d) ------------------------------------
// Ngọn lửa nhỏ + cột khói + đèn cam tại cây đang cháy, nhỏ hơn visual
// nhà cháy (cây cháy 3 giờ rồi tắt). Nhóm riêng, refresh ở loadZone +
// mỗi lần cây cháy đổi trạng thái (sét bén / tick giờ lan/tắt).
interface TreeFireVisual { fire: TreeFire3D; group: THREE.Group; flame: THREE.Mesh; smoke: THREE.Mesh; light: THREE.PointLight; }
let treeFireVisuals: TreeFireVisual[] = [];
const treeFireGroup = new THREE.Group();
scene.add(treeFireGroup);
const treeFireFlameGeo = new THREE.ConeGeometry(1.1, 3.2, 8);
const treeFireFlameMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.9 });
const treeFireSmokeGeo = new THREE.CylinderGeometry(0.7, 1.3, 10, 8, 1, true);
const treeFireSmokeMat = new THREE.MeshBasicMaterial({ color: 0x6b6f75, transparent: true, opacity: 0.3, side: THREE.DoubleSide });

function addTreeFireVisual(f: TreeFire3D): void {
  // Đợt 31 treefire: mặc định thì lửa cây là sprite 2D billboard
  // (dstreefire3d.ts) khớp cây billboard; ?dstree=0 thì cone + cột khói
  // 3D cũ y như trước. Đèn cam + refresh giữ nguyên cả hai nhánh.
  if (DSTREE_ENABLED) {
    const group = createDstreeTreeFireGroup(f);
    treeFireGroup.add(group);
    const flame = group.children.find((c) => (c as THREE.Mesh).userData?.dsFlame) as THREE.Mesh;
    const smoke = group.children.find((c) => (c as THREE.Mesh).userData?.dsSmoke) as THREE.Mesh;
    const light = group.children.find((c) => (c as THREE.PointLight).isPointLight) as THREE.PointLight;
    treeFireVisuals.push({ fire: f, group, flame, smoke, light });
    return;
  }
  const group = new THREE.Group();
  const flame = new THREE.Mesh(treeFireFlameGeo, treeFireFlameMat);
  flame.position.y = 2.2;
  group.add(flame);
  const smoke = new THREE.Mesh(treeFireSmokeGeo, treeFireSmokeMat);
  smoke.position.y = 6.5;
  group.add(smoke);
  const light = new THREE.PointLight(0xff7b24, 1.2, 18, 1.5);
  light.position.y = 2.5;
  group.add(light);
  group.position.set(f.x, 0, f.z);
  treeFireGroup.add(group);
  treeFireVisuals.push({ fire: f, group, flame, smoke, light });
}

function refreshTreeFireVisuals(): void {
  for (const v of treeFireVisuals) treeFireGroup.remove(v.group);
  treeFireVisuals = [];
  for (const f of treeFires) {
    if (f.zone !== state.zoneSlug) continue;
    addTreeFireVisual(f);
  }
}

/** Nhà có tường gần điểm (x, z) nhất trong quận hiện tại + khoảng
 *  cách tới tường (distToBoundary tính theo biên footprint — điểm
 *  trong nhà vẫn đo tới tường gần nhất, không phải 0). */
function nearestHouseBoundaryDist(x: number, z: number): { bIdx: number; dist: number } | null {
  if (!currentMap) return null;
  let best: { bIdx: number; dist: number } | null = null;
  for (let i = 0; i < currentMap.buildings.length; i++) {
    const d = distToBoundary(x, z, currentMap.buildings[i]);
    if (best === null || d < best.dist) best = { bIdx: i, dist: d };
  }
  return best;
}

/** Molotov vừa nổ: vũng lửa chạm tường nhà thì có 60% bén lửa
 *  (fire3d — vũng lửa chỉ sống 9 giây thực nên tick giờ không bắt
 *  được, phải hook ngay lúc ném). */
function igniteFromFirePool(x: number, z: number, r: number): void {
  if (!currentMap) return;
  const near = nearestHouseBoundaryDist(x, z);
  if (!near || near.dist > r + FIRE3D.molotovIgniteMargin) return;
  if (Math.random() >= FIRE3D.molotovIgniteChance) return;
  const f = tryIgniteHouse(houseFires, state.zoneSlug, near.bIdx, buildingFloorCount3D(currentMap.buildings[near.bIdx]), state.day, nowAbsMin());
  if (!f) return;
  showToast(fireMolotovToast());
  refreshHouseFireVisuals();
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
  // Phòng cháy (fire3d): lửa trại đặt trong 8m tường nhà thì cảnh
  // báo ngay lúc đặt — vẫn cho đặt (vanilla cho đặt lửa gần đồ
  // gỗ, người chơi tự chịu), nhưng phải biết nguy cơ bén lửa.
  const nearHouse = nearestHouseBoundaryDist(x, z);
  if (nearHouse && nearHouse.dist < FIRE3D.safeDist) {
    showToast(fireCampfireWarnToast(Math.round(nearHouse.dist)));
  }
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
  return nearestToPlayer(plotsHere(), maxD);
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

/** Đợt 16 — cấp Câu cá hiệu dụng: như effSurvivalLevel nhưng theo
 *  skill Câu cá (farming3d.ts dùng field `survivalLevel` của host,
 *  giá trị là cấp này — tên field giữ nguyên để khỏi động module). */
function effFishingLevel(): number {
  return deep.skills.fishing.level + (state.traits.includes('outdoorsman') ? 2 : 0);
}

/** Đợt 16 — cấp Nông nghiệp hiệu dụng: như effSurvivalLevel nhưng
 *  theo skill Nông nghiệp (xem effFishingLevel). */
function effFarmingLevel(): number {
  return deep.skills.farming.level + (state.traits.includes('outdoorsman') ? 2 : 0);
}

const player = { x: 0, z: 0, yaw: 0 };
// PILLAR A4 — tầng hiện tại của người chơi (0 = mặt đất; y =
// tầng × 3.2m). Zombie + chó + thú chỉ sống ở tầng trệt, nên mọi
// tương tác cùng-tầng (cắn, chém, chó đi theo) đều so với số này.
let playerFloor = 0;
// S8: tầng đọc từ save trong lúc restore — hoist lên module scope để
// core fragment (đăng ký ở boot) ghi được; reset ở đầu loadZone cạnh
// playerFloor = 0, áp dụng ở cuối loadZone sau khi interior kích hoạt.
let restoreFloor = 0;
// loop12-A3: đồ đang mặc theo slot (đầu/thân/tay/chân) — xem
// clothing3d.ts. Đồ mặc vẫn nằm trong túi (như vũ khí đang cầm),
// vẫn tính cân nặng; save field optional `clothing`, không bump v5.
let clothingWorn: ClothingWorn = freshClothing();
/** Ngoại hình hiện tại (màu da/tóc/áo/quần) — chọn ở màn tạo nhân
 *  vật, lưu save fragment `appearance` (optional, không bump v5). */
let appearance: Appearance = { ...APPEARANCE_DEFAULTS };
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
  tut: [false, false, false, false, false, false], // 6 tutorial steps (đợt 22: + bước 6 đánh hạ zombie) matching 2D + combat!
};

// --- Sim context (S10d) -----------------------------------------------------
// 1 struct gom state dùng chung (sim3d.ts) — các system nhận `sim`
// thay vì đọc `let` toàn cục. Getter đọc binding sống lúc gọi nên
// loadZone gán lại mảng mới vẫn đúng; get/set trỏ về cùng `let` mà
// save fragment (S8) dùng. `activeDog` khai báo sau đây (4270) nhưng
// getter chỉ chạy khi chơi nên không dính TDZ.
const sim: Sim = {
  state,
  player,
  get currentMap() { return currentMap; },
  get playerFloor() { return playerFloor; },
  get zombies() { return zombies; },
  get dogs() { return dogs; },
  get cats() { return cats; },
  get chickens() { return chickens; },
  get coops() { return coops; },
  get farmPlots() { return farmPlots; },
  get forageTraps() { return forageTraps; },
  get dryingRacks() { return dryingRacks; },
  get spikePits() { return spikePits; },
  get electricFences() { return electricFences; },
  get trap2Version() { return trap2Version; },
  set trap2Version(v: number) { trap2Version = v; },
  get radio() { return radio; },
  get survivor() { return survivor; },
  get noiseEvents() { return noiseEvents; },
  clearNoiseEvents() { noiseEvents = []; },
  inv,
  combat,
  zombieSim,
  zombieIndex,
  worldMgr,
  interiorMgr,
  coopMgr,
  get farmLastDay() { return farmLastDay; },
  set farmLastDay(d: number) { farmLastDay = d; },
  get trapLastDay() { return trapLastDay; },
  set trapLastDay(d: number) { trapLastDay = d; },
  get farmVersion() { return farmVersion; },
  set farmVersion(v: number) { farmVersion = v; },
  get trapVersion() { return trapVersion; },
  set trapVersion(v: number) { trapVersion = v; },
  get rackVersion() { return rackVersion; },
  set rackVersion(v: number) { rackVersion = v; },
  get dogVersion() { return dogVersion; },
  set dogVersion(v: number) { dogVersion = v; },
  get catVersion() { return catVersion; },
  set catVersion(v: number) { catVersion = v; },
  get chickenVersion() { return chickenVersion; },
  set chickenVersion(v: number) { chickenVersion = v; },
  get activeDog() { return activeDog; },
  set activeDog(d: DogState | null) { activeDog = d; },
  get activeCat() { return activeCat; },
  set activeCat(c: CatState | null) { activeCat = c; },
  get activeChicken() { return activeChicken; },
  set activeChicken(c: ChickenState3D | null) { activeChicken = c; },
  get activeCoop() { return activeCoop; },
  set activeCoop(k: CoopState3D | null) { activeCoop = k; },
};

const worldSimHost: WorldSimHost = {
  showToast,
  survivalLevel: () => effSurvivalLevel(),
  trapSite: (t) => trapSite(t),
  nearestTrap: (maxD) => nearestTrap(maxD),
  hitBuilding: (x, z) => hitBuildingFast(currentMap!, x, z),
  inWater: (x, z) => insideAnyWater(currentMap!, x, z),
  animalSpawnOk: (x, z) => isOnForageGround(x, z) && !insideAnyWater(currentMap!, x, z) && !hitBuildingFast(currentMap!, x, z),
  spawnTracer,
  refreshPlotMeshes,
  refreshTrapVisuals,
  playBark,
  playHurt,
  playMeow,
  playCluck,
  removeDogMesh,
  syncDogMesh: (d, elapsed) => {
    const m = dogMeshes.get(d.id);
    if (!m) return;
    const moving = Math.hypot(d.vx, d.vz) > 0.1;
    const bob = moving ? Math.abs(Math.sin(elapsed * 8 + d.phase)) * 0.06 : 0;
    m.position.set(d.x, bob, d.z);
    if (moving) m.rotation.y = Math.atan2(d.vx, d.vz);
    const ring = m.userData.ring as THREE.Mesh | undefined;
    if (ring) ring.visible = d.tamed;
  },
  removeCatMesh,
  syncCatMesh: (c, elapsed) => {
    const m = catMeshes.get(c.id);
    if (!m) return;
    const moving = Math.hypot(c.vx, c.vz) > 0.1;
    const bob = moving ? Math.abs(Math.sin(elapsed * 10 + c.phase)) * 0.05 : 0;
    m.position.set(c.x, bob, c.z);
    if (moving) m.rotation.y = Math.atan2(c.vx, c.vz);
    const ring = m.userData.ring as THREE.Mesh | undefined;
    if (ring) ring.visible = c.tamed;
  },
  deliverCatch: (c) => deliverCatCatch(c),
  removeChickenMesh,
  syncChickenMesh: (c, elapsed) => {
    const m = chickenMeshes.get(c.id);
    if (!m) return;
    const moving = Math.hypot(c.vx, c.vz) > 0.1;
    const bob = moving ? Math.abs(Math.sin(elapsed * 10 + c.phase)) * 0.04 : 0;
    m.position.set(c.x, bob, c.z);
    if (moving) m.rotation.y = Math.atan2(c.vx, c.vz);
    const ring = m.userData.ring as THREE.Mesh | undefined;
    if (ring) ring.visible = c.tamed;
  },
  itemName: (id) => ITEMS[id]?.name ?? id,
  fetchTake: (d, key) => fetchTakeFromSource(d, key),
  deliverFetch: (d, itemId) => deliverFetchToPlayer(d, itemId),
  closeAllModals,
  syncHud,
  saveGame,
};
const worldSim = new WorldSim(sim, worldSimHost);

let camMode: 'follow' | 'map' = 'follow';
let timeMode: 'day' | 'sunset' | 'night' = 'day';
const cam = { targetX: 0, targetZ: 0, dist: 42, theta: 0.56, phi: 0.66 };

// --- Inventory Helpers ------------------------------------------------------
// S10a: logic sống trong inventory3d.ts (Inventory3D) — 5 hàm dưới chỉ
// là wrapper mỏng giữ nguyên chữ ký cho mọi call site cũ.
function countItem(id: string): number {
  return inv.count(id);
}

function totalWeight(): number {
  return inv.totalWeight();
}

function recalcMaxWeight(): void {
  inv.recalcMaxWeight();
}

function addItem(id: string, qty = 1): boolean {
  return inv.add(id, qty);
}

function removeItem(id: string, qty = 1): boolean {
  return inv.remove(id, qty);
}

function completeTut(step: number): void {
  if (state.tut[step]) return;
  state.tut[step] = true;
  playLootChime();
  const doneCount = state.tut.filter(Boolean).length;
  if (doneCount === 6) showToast('🎉 Hoàn thành toàn bộ Nhiệm vụ mở đầu (6/6)!');
  syncHud();
}

// --- Spatial Grid & Collision -----------------------------------------------
// S2: lưới ô của nhà sống trong spatial3d.ts (createBuildingIndex); 3 hàm
// dưới chỉ còn là wrapper mỏng giữ nguyên chữ ký cho mọi call site cũ.
function buildSpatialGrid(map: GameMap): void {
  buildingIndex = createBuildingIndex(BLD_CELL, map.buildings.map((b) => polyBBox(b.poly)));
}

function nearbyBuildingIds(x: number, z: number, r = 1): number[] {
  return buildingIndex ? buildingIndex.queryNearby(x, z, r, nearbyScratch) : [];
}

function hitBuildingFast(map: GameMap, x: number, z: number): boolean {
  if (!buildingIndex) return false;
  for (const i of buildingIndex.queryCell(x, z, buildingCellScratch)) {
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
    sunLight.color.setHex(0xffe9b8); sunLight.intensity = 1.38;
    // loop12-eyefix: hemi cũ (trời 0xeaf4ff xanh-trắng / đất 0x8896a8
    // xám-xanh) làm mặt tường khuất nắng ra xám trung tính, mất hẳn
    // sắc vàng đất của bảng màu. Hemi ấm (trời kem / đất nâu-xám)
    // giữ sắc tường, mặt trời vẫn trắng để không ám vàng toàn cảnh.
    // Đợt 21 warmhanoi: nắng ngả vàng 0xffe9b8 (khai sinh ở trên) +
    // hemi 0.92 → 0.80 bớt chói — mặt khuất nắng bớt trắng bệch,
    // hoàng hôn vẫn là chuẩn ấm để ban ngày hướng tới.
    hemiLight.color.setHex(0xfff3e2); hemiLight.groundColor.setHex(0x9a8d76); hemiLight.intensity = 0.80;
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
  // Đợt 16 streetlife — sao/trăng theo độ tối của trời (dùng chung hệ
  // số đêm với cửa sổ sáng: ngày 0, hoàng hôn 0.45, đêm 0.95 — hoàng
  // hôn sao đã le lói, đêm sao rõ nhất).
  const skyNightF = mode === 'night' ? 0.95 : mode === 'sunset' ? 0.45 : 0;
  starMat.opacity = skyNightF * 0.9;
  moonMat.opacity = skyNightF;
  skyNightGroup.visible = skyNightF > 0.02;
  lastShadowX = Infinity;
  renderer.shadowMap.needsUpdate = true;
}

// Đợt 28 — maplegend: ẩn cụm cảm ứng khi map mode mở (joystick/nút
// cảm ứng vô dụng ở map mode — pan bằng kéo, [E]/đánh không áp
// dụng), để legend dời sang trái ở màn hẹp không đè joystick.
// Đồng bộ với mapOverlayShown (cùng cờ với legend/zoom): legend
// hiện ⟺ cụm cảm ứng ẩn; đóng map/chết/mở modal thì cụm hiện lại
// theo thiết bị (flex trên touch, none trên desktop).
function syncTouchClusterForMap(): void {
  const mt = document.getElementById('mobile-touch');
  if (!mt) return;
  mt.style.display = mapOverlayShown ? 'none' : (isTouchDevice ? 'flex' : 'none');
}

function toggleMapOverview(): void {
  camMode = camMode === 'map' ? 'follow' : 'map';
  document.getElementById('btn-map')!.classList.toggle('active', camMode === 'map');
  if (camMode === 'map') {
    // UI đợt 2 — map [M] lấy tâm người chơi (chuẩn Zomboid): mở map
    // là thấy ngay mình ở giữa khung, không còn tâm hồ quận (người
    // chơi có thể đứng xa hồ tới cả km, dấu NPC/thương nhân/thùng
    // quanh mình lúc mới mở đều ngoài khung). Pan/zoom tay vẫn như
    // cũ; đóng rồi mở lại thì về lại người chơi (không giữ tâm đã
    // pan — như Zomboid mở map mới là về vị trí mình). Không cần
    // cityResult nữa nên bỏ guard đó; đổi quận rồi mở map thì tâm
    // là người chơi ở quận mới vì lúc nào cũng đọc player.x/z.
    cam.targetX = player.x;
    cam.targetZ = player.z;
    cam.dist = 390;
    cam.phi = 0.64;
  } else {
    cam.targetX = player.x;
    cam.targetZ = player.z;
    cam.dist = 42;
    cam.phi = 0.66;
  }
  // UI đợt 3 — hiện/ẩn legend + nút zoom NGAY khi bấm [M] (không chờ
  // frame render tiếp theo — frame đầu sau khi mở map có thể chậm,
  // nhất là headless/SwiftShader sau autotest). Render loop vẫn là
  // backstop: ẩn khi chết/mở modal, hiện lại khi hết modal.
  if (mapLegendEl) mapLegendEl.style.display = camMode === 'map' ? 'block' : 'none';
  if (mapZoomEl) mapZoomEl.style.display = camMode === 'map' ? 'flex' : 'none';
  mapOverlayShown = camMode === 'map';
  syncTouchClusterForMap();
}

// --- Save / Load ------------------------------------------------------------
function saveGame(silent = true): void {
  if (!currentMap || state.dead || gameWon || gamePhase !== 'playing' || zoneLoading) return;
  try {
    // S8: payload assemble qua registry — mỗi fragment snapshot live
    // state của nó vào store trước khi serialize (mẫu loop3-gen-vanish:
    // autosave 20s không được xóa đồ các quận khác sau teleport).
    // loop10-autosave: đo chi phí ghi (stringify + setItem đồng bộ)
    // để autotest assert không giật; payload xây 1 lần rồi ghi.
    const t0 = performance.now();
    const payload = JSON.stringify({
      v: 5,
      ...assembleSave(buildSaveCtx(state.zoneSlug, null)),
      savedAt: Date.now(), mapFp: MAP_FINGERPRINT,
    });
    localStorage.setItem(saveKeyForSlot(currentSaveSlot), payload);
    lastSaveStats = { ms: Math.round((performance.now() - t0) * 10) / 10, bytes: payload.length, at: Date.now() };
    // UI đợt 10 — ghi thành công thì xóa cờ lỗi để lần lỗi sau báo lại.
    lastSaveFailed = false;
    saveFailToastShown = false;
    // loop10-autosave: chỉ báo nhẹ — giờ thật của lần lưu gần nhất
    // trên HUD (cập nhật ở mọi lần ghi thành công, cả lưu tay lẫn
    // autosave; không toast vì autosave 20s/lần sẽ spam).
    hudSave.textContent = `💾 ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
    if (!silent) showToast('💾 Đã lưu tiến trình!');
  } catch {
    // UI đợt 10 — ghi save lỗi (localStorage đầy/bị chặn) thì KHÔNG
    // im lặng nữa: HUD báo "Lỗi lưu" + toast. Lưu tay (silent=false)
    // báo mọi lần; autosave chỉ báo 1 lần cho tới khi ghi lại được
    // (tránh toast 20s/lần spam khi bộ nhớ vẫn đầy).
    lastSaveFailed = true;
    hudSave.textContent = '💾 Lỗi lưu';
    if (!silent || !saveFailToastShown) {
      saveFailToastShown = true;
      showToast('⚠️ Không lưu được tiến trình — bộ nhớ trình duyệt đầy hoặc bị chặn. Hãy xuất save ra file để giữ lại lượt chơi!');
    }
  }
}
/** Đọc save ở ô `slot` (đã validate v5 + mapFp như readSave cũ).
 *  Trả null khi ô trống / save hỏng / khác version. */
function readSaveSlot(slot: number): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(saveKeyForSlot(slot));
    if (!raw) return null;
    const p = JSON.parse(raw);
    return p && p.v === 5 && checkMapFp(p.mapFp, p.savedAt) ? p : null;
  } catch { return null; }
}
function readSave(): Record<string, unknown> | null {
  return readSaveSlot(1);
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

/** Như discardBadSave nhưng cho ô bất kỳ (dọn save hỏng ở ô 2/3
 *  lúc boot — ô 1 giữ nguyên hàm cũ để check_save_version pin). */
function discardBadSaveSlot(slot: number): boolean {
  try {
    if (localStorage.getItem(saveKeyForSlot(slot)) === null) return false;
    if (readSaveSlot(slot) !== null) return false;
    localStorage.removeItem(saveKeyForSlot(slot));
    return true;
  } catch { return false; }
}

// --- Nhiều ô save + màn Load (UI đợt 6) --------------------------------------
/** Thông tin hiển thị của cả 3 ô (null = ô trống). */
function listSaveSlotMetas(): (SaveSlotMeta | null)[] {
  const out: (SaveSlotMeta | null)[] = [];
  for (let slot = 1; slot <= SAVE_SLOT_COUNT; slot++) out.push(saveSlotMeta(slot, readSaveSlot(slot)));
  return out;
}

/** Ô chơi gần nhất (savedAt lớn nhất), null khi không có save nào. */
function mostRecentSaveSlot(): number | null {
  return mostRecentSlot(listSaveSlotMetas());
}

/** Xóa hẳn 1 ô save (chỉ gọi sau khi đã hỏi xác nhận ở UI). */
function deleteSaveSlot(slot: number): void {
  localStorage.removeItem(saveKeyForSlot(clampSaveSlot(slot)));
}

/** Chuỗi JSON thô của ô `slot` (null khi ô trống / lỗi đọc) — xuất
 *  save tải đúng payload v5 nguyên vẹn, không serialize lại. */
function readSaveSlotRaw(slot: number): string | null {
  try { return localStorage.getItem(saveKeyForSlot(clampSaveSlot(slot))); } catch { return null; }
}

/** Tải 1 file text về máy (Blob + thẻ <a> ẩn). Thu hồi URL sau 30s
 *  chứ không thu hồi ngay trong cùng stack — trình duyệt cần đọc
 *  blob sau cú click; máy chậm cũng phải kịp. */
function downloadTextFile(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** UI đợt 10 — Xuất save ô `slot` ra file JSON (tên file có tên
 *  nhân vật + ngày game). */
function exportSaveSlot(slot: number): void {
  const raw = readSaveSlotRaw(slot);
  const meta = saveSlotMeta(slot, readSaveSlot(slot));
  if (!raw || !meta) { showToast(`⚠️ Ô ${slot} không có save để xuất.`); return; }
  downloadTextFile(saveExportFileName(meta.charName, meta.day), raw);
  showToast(`💾 Đã xuất save ô ${slot} (${meta.charName}, Ngày ${meta.day}) ra file.`);
}

/** UI đợt 10 — Nhập save từ text file: validate đúng luật như
 *  readSaveSlot (v5 + mapFp + có state), hợp lệ thì ghi nguyên text
 *  vào ô trống đầu tiên. Trả ô đã ghi, null khi từ chối (toast đã
 *  báo rõ lý do). */
function importSaveFileText(text: string): number | null {
  const v = validateSaveFileText(text);
  if (!v.ok) { showToast(`⚠️ Không nhập được save: ${v.reason}`); return null; }
  const slot = firstEmptySlot(listSaveSlotMetas());
  if (slot === null) { showToast('⚠️ Cả 3 ô save đều đầy — xóa 1 ô rồi nhập lại.'); return null; }
  try {
    localStorage.setItem(saveKeyForSlot(slot), text);
  } catch {
    showToast('⚠️ Không nhập được save — bộ nhớ trình duyệt đầy hoặc bị chặn.');
    return null;
  }
  renderLoadScreen();
  refreshMenuContinue();
  const meta = saveSlotMeta(slot, v.payload);
  showToast(`💾 Đã nhập save${meta ? ` ${meta.charName} (Ngày ${meta.day})` : ''} vào ô ${slot}.`);
  return slot;
}

/** Đồng bộ nút "Tiếp tục" ở menu chính với ô chơi gần nhất: hiện
 *  tên nhân vật + ngày sống + độ khó + giờ lưu thật thay vì chữ
 *  tĩnh; ẩn nút khi không còn save nào. */
function refreshMenuContinue(): void {
  const slot = mostRecentSaveSlot();
  if (slot === null) { menuContinueBtn.style.display = 'none'; return; }
  const meta = saveSlotMeta(slot, readSaveSlot(slot));
  menuContinueBtn.style.display = 'block';
  menuContinueBtn.replaceChildren();
  const b = document.createElement('b');
  b.textContent = meta ? `▶ Tiếp tục — ${meta.charName}` : '▶ Tiếp tục lượt chơi cũ';
  menuContinueBtn.appendChild(b);
  if (meta) {
    const s = document.createElement('small');
    const hh = String(Math.floor(meta.gameMinutes / 60)).padStart(2, '0');
    const mm = String(meta.gameMinutes % 60).padStart(2, '0');
    const savedAt = meta.savedAt > 0
      ? new Date(meta.savedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
      : '—';
    s.textContent = `Ngày ${meta.day} · ${hh}:${mm} · ${SAVE_DIFF_LABEL[meta.difficulty] ?? meta.difficulty} · Lưu lúc ${savedAt}`;
    menuContinueBtn.appendChild(s);
  }
}

/** Tiếp tục lượt chơi ở ô `slot`: loadZone với save của ô đó rồi
 *  vào chơi; autosave từ đây ghi vào đúng ô này. */
async function continueFromSlot(slot: number): Promise<void> {
  const sv = readSaveSlot(slot);
  if (!sv) return;
  currentSaveSlot = clampSaveSlot(slot);
  const slug = ((sv.state as { zoneSlug?: string })?.zoneSlug) || 'hoang-cau';
  await loadZone(slug, sv, false);
  enterPlayingPhase();
  showToast(`💾 Đã tiếp tục lượt chơi (Ngày ${state.day})`);
}

// --- Modal Management -------------------------------------------------------
const ALL_MODALS = [modalInv, modalLoot, modalVehicle, modalHealth, modalSkills, modalCraft, modalCook, modalExercise, modalRadio, modalBarter, modalTrader, modalDog, modalCat, modalChicken, modalCoop, modalMark, modalMarkList, modalQuest, modalSleep, modalPause, modalSettings, modalGameOver, modalWin, modalConfirm];
function closeAllModals(): void {
  // Đợt 3 — exercise: modalExercise có thể null khi JS mới hơn HTML
  // (deploy lệch cache / autotest intercept chạy dist worktree trên
  // index.html master) — bỏ qua modal vắng, đừng throw giữa chừng.
  for (const m of ALL_MODALS) if (m) m.style.display = 'none';
  activeLootTarget = null;
  // UI đợt 3 — menu chuột phải không phải modal nhưng mở modal thì
  // menu phải đóng theo (vd mục [E] mở modal loot).
  closeCtxMenu();
  // UI đợt 9 — đang "cầm trên tay" thì đóng modal cũng hủy cầm
  // (ghost + highlight không trôi nổi trên màn hình).
  endCarry();
  // UI đợt 11 — popup chọn số lượng kéo-thả cũng hủy theo modal
  // (không trôi nổi trên màn hình, không chuyển đồ).
  cancelDragQty();
  // UI đợt 14 — popup chọn số lượng cốp xe cũng hủy theo modal.
  cancelTrunkQty();
  // UI đợt 17 — popup chọn số lượng loot/chó cũng hủy theo modal.
  cancelLootQty();
  // UI đợt 3 — tooltip món đồ là div nổi ngoài modal, đóng modal mà
  // không ẩn thì tooltip trôi nổi trên màn hình.
  hideItemTip();
}
/** Hide the floating interaction prompt (#interact-prompt). The prompt
 *  is only refreshed inside animate()'s playing gate, so it freezes
 *  on its last text when the player dies or leaves the playing state
 *  — every exit from gameplay must clear it (death, quit to menu). */
function hideInteractPrompt(): void { promptEl.style.display = 'none'; }
function anyModalOpen(): boolean {
  return ALL_MODALS.some((m) => m?.style.display === 'flex');
}
function toggleModal(el: HTMLElement, onOpen?: () => void): void {
  const wasOpen = el.style.display === 'flex';
  closeAllModals();
  if (!wasOpen) {
    el.style.display = 'flex';
    onOpen?.();
  }
}
/** UI đợt 1 — mở [I] kiểu Zomboid 2-pane: nếu đang mở loot thì mang
 *  container đó sang pane phải; mở túi trơn thì pane phải trống.
 *  Dùng thay cho toggleModal(modalInv, ...) ở mọi chỗ mở túi
 *  (nút 🎒, phím [I], hook debug). */
function openInventoryModal(): void {
  const wasOpen = modalInv.style.display === 'flex';
  const loot = activeLootTarget;
  closeAllModals();
  if (wasOpen) { invLootTarget = null; return; }
  invLootTarget = loot;
  modalInv.style.display = 'flex';
  renderInventoryModal();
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

/** Đợt 15 — Sợ máu (Hemophobic): tự chữa vết thương thì hoảng loạn
 *  +30 (xem panicAfterSelfTreatment). Trả hậu tố toast ('' khi không
 *  có trait — toast cũ không đổi một ký tự). */
function hemoSelfTreatmentSpike(): string {
  if (!state.traits.includes('hemophobic')) return '';
  panicSave.panic = panicAfterSelfTreatment(panicSave.panic, true);
  return ' 😱 Sợ máu: hoảng loạn +30!';
}

function useInventoryItem(id: string): void {
  const def = ITEMS[id];
  if (!def || countItem(id) <= 0) return;
  // Đợt 16 — moodstats: dùng đồ gì cũng tính là hoạt động (reset
  // đồng hồ chán — xem moodLastActivityAbsMin).
  noteMoodActivity();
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
  // Đợt 5-chicken: dùng gà sống trong túi để thả nuôi thành gà
  // thuần ngay tại chỗ (70% gà mái — mua/thuần gà chủ yếu để lấy
  // trứng). Gà thuần KHÔNG đi theo qua quận: nó ở lại quận này,
  // tự vào chuồng gần nhất (8m) ở kỳ giờ sau, gà mái có chuồng mới
  // đẻ trứng.
  if (id === 'live_chicken') {
    removeItem(id, 1);
    const c = newChicken3D(nextChickenId++, player.x + 1, player.z, state.zoneSlug, Math.random);
    c.sex = Math.random() < 0.7 ? 'hen' : 'rooster';
    c.tamed = true;
    c.state = 'follow';
    chickens.push(c);
    chickenVersion++;
    refreshChickenMeshes();
    showToast(`🐔 Đã thả nuôi ${c.name} (${c.sex === 'hen' ? 'gà mái' : 'gà trống'})! ${c.sex === 'hen' ? 'Chế chuồng [C] (6 Ván + 6 Đinh) rồi đặt [E] gần đây để nó đẻ trứng mỗi ngày.' : 'Nuôi chung chuồng với gà mái để có gà con!'}`);
    playLootChime(); renderInventoryModal(); syncHud(); saveGame(true); return;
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
  // Đợt 16 — moodstats: hút thuốc giải stress kiểu vanilla (3D chưa
  // có trait Smoker nên ai hút cũng được giảm nhẹ: Stress −5, Buồn
  // bã −2, Chán −2; 1 điếu mỗi lần). Thuốc lá kind 'mat' nên không
  // có nhánh dùng mặc định — nhánh riêng ở đây, trước li_xi.
  if (id === 'cigarettes') {
    removeItem(id, 1);
    moodSave = moodAfterCigarette(moodSave);
    showToast('🚬 Hút thuốc — Stress −5, Buồn bã −2, Chán −2');
    playLootChime(); renderInventoryModal(); syncHud(); return;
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
    // UI đợt 10 — onboarding: lần đầu cầm súng (không phải cận chiến).
    if (state.equippedId && !def.melee) showOnboardHint('gun');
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
    } else if (id === 'bread') {
      // feat-hanoifood: bánh mì tươi — hỏng sau 3 ngày (SPOIL_DAYS_3D);
      // tươi +18/+2, ôi/thiu theo luật spoil chung như bánh chưng.
      const r = spoiledEat3D(id, stage, Math.random);
      const food = stage === 'fresh' ? 18 : r.food;
      const hp = stage === 'fresh' ? 2 : r.hp;
      state.food = Math.min(100, state.food + food);
      state.hp = Math.min(state.maxHp, state.hp + hp);
      if (r.poisoned) {
        deep.poison = Math.min(100, deep.poison + r.poison);
        showToast(stage === 'rotten' ? '🤢 Bánh mì đã thiu! Ngộ độc thực phẩm!' : '🤢 Bánh mì đã ôi — ăn vào ngộ độc!');
      } else {
        showToast(stage === 'stale' ? `🥖 Ăn Bánh mì (Ôi) (+${food} Đói)` : '🥖 Ăn Bánh mì (+18 Đói, +2 Máu)');
      }
    } else if (id === 'salted_meat' || id === 'salted_fish') {
      // Đợt 5-preserve: thịt/cá đã muối — ăn sống an toàn khi tươi
      // (+15/+2); ôi/thiu theo luật spoil chung (hạn 4 ngày).
      const r = saltedEat3D(stage, Math.random);
      state.food = Math.min(100, state.food + r.food);
      state.hp = Math.min(state.maxHp, state.hp + r.hp);
      if (r.poisoned) {
        deep.poison = Math.min(100, deep.poison + r.poison);
        showToast(stage === 'rotten' ? `🤢 ${def.name} đã thiu! Ngộ độc thực phẩm!` : `🤢 ${def.name} đã ôi — ăn vào ngộ độc!`);
      } else {
        showToast(stage === 'stale' ? `🥩 Ăn ${def.name} (Ôi) (+${r.food} Đói)` : `🥩 Ăn ${def.name} (+${r.food} Đói, +${r.hp} Máu) — muối giữ cho ăn sống an toàn`);
      }
    } else if (id in DRIED_EAT_3D) {
      // Đợt 5-preserve: đồ khô — không hỏng (không có trong
      // SPOIL_DAYS_3D nên stage luôn 'fresh'), ăn sống an toàn.
      const d = DRIED_EAT_3D[id]!;
      state.food = Math.min(100, state.food + d.food);
      state.hp = Math.min(state.maxHp, state.hp + d.hp);
      showToast(`☀️ Ăn ${def.name} (+${d.food} Đói, +${d.hp} Máu) — đồ khô để lâu được`);
    } else if (id === 'egg') {
      // Đợt 5-chicken: trứng sống ăn được — tươi +12 Đói/+1 Máu;
      // ôi/thiu theo luật spoil chung như rau củ/bánh mì. Luộc [K]
      // ngon hơn (+25 Đói, +3 Máu).
      const r = spoiledEat3D(id, stage, Math.random);
      const food = stage === 'fresh' ? 12 : r.food;
      const hp = stage === 'fresh' ? 1 : r.hp;
      state.food = Math.min(100, state.food + food);
      state.hp = Math.min(state.maxHp, state.hp + hp);
      if (r.poisoned) {
        deep.poison = Math.min(100, deep.poison + r.poison);
        showToast(stage === 'rotten' ? '🤢 Trứng đã thiu! Ngộ độc thực phẩm!' : '🤢 Trứng đã ôi — ăn vào ngộ độc!');
      } else {
        showToast(stage === 'stale' ? `🥚 Ăn Trứng sống (Ôi) (+${food} Đói)` : '🥚 Ăn Trứng sống (+12 Đói, +1 Máu) — luộc [K] sẽ ngon hơn (+25 Đói)!');
      }
    } else if (id in COOKING_ITEMS) {
      const dish = COOKING_ITEMS[id];
      state.food = Math.min(100, state.food + dish.food);
      state.hp = Math.min(state.maxHp, state.hp + dish.hp);
      state.water = Math.min(100, state.water + dish.water);
      deep.fatigue = Math.max(0, deep.fatigue + dish.fatigue);
      // feat-hanoifood: món nước nóng (phở, canh chua) ấm người —
      // cộng thẳng vào nhiệt độ cơ thể (cùng hệ lạnh survival3d),
      // tối đa 37,8°C.
      if (dish.warm) deep.tempC = Math.min(37.8, deep.tempC + dish.warm);
      showToast(`${dish.name} (${dish.desc})${dish.fatigue < 0 ? ' — tâm trạng tốt!' : ''}${dish.warm ? ' — ấm người!' : ''}`);
      eatTaintedDish(id, taintedStage);
    } else {
      state.food = Math.min(100, state.food + 38);
      state.hp = Math.min(state.maxHp, state.hp + 6);
      showToast('🥫 Ăn đồ hộp (+38 Đói)');
    }
    // Đợt 17 — calories: ăn 1 món thì cộng calo hôm nay theo id +
    // tầng hỏng (tươi ×1, ôi ×0,5, thiu ×0,25) — độ no không đổi.
    calorieSave = caloriesAfterEat(calorieSave, id, stage);
    completeTut(2);
    playLootChime();
  } else if (def.kind === 'water') {
    removeItem(id, 1);
    if (id === 'dirty_water') {
      // Đợt 4-boilwater: uống nước bẩn sống — vẫn đỡ khát như nước
      // sạch (+45 Khát, +25 Thể lực) nhưng 50% ngộ độc +30 (dùng
      // đúng hệ deep.poison; kháng sinh không chữa ngộ độc).
      const pr = taintedDrinkPoison3D(BOILWATER3D.bottledTaint);
      state.water = Math.min(100, state.water + 45);
      state.stamina = Math.min(staminaMax(), state.stamina + 25);
      if (pr.poisoned) deep.poison = Math.min(100, deep.poison + pr.poison);
      showToast(pr.poisoned
        ? `🤢 Uống nước bẩn (+45 Khát) — ngộ độc +${pr.poison}! Lần sau đun sôi ở lửa trại/bếp [K] trước.`
        : '💧 Uống nước bẩn (+45 Khát) — may mà lần này không sao! Đun sôi ở lửa trại/bếp [K] cho chắc.');
    } else if (id === 'coffee') {
      // loop2-content: cà-phê — tỉnh táo, bớt mệt (vanilla: coffee giảm mệt).
      state.water = Math.min(100, state.water + 30);
      state.stamina = Math.min(staminaMax(), state.stamina + 40);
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
      // Đợt 15 — panic: rượu bớt hoảng loạn −8 ngay (vanilla: alcohol
      // giảm panic/stress).
      const panicBeforeBeer = panicSave.panic;
      panicSave.panic = panicAfterAlcohol(panicSave.panic);
      // Đợt 16 — moodstats: rượu cũng bớt stress −5 + buồn −5.
      const moodBeforeBeer = moodSave;
      moodSave = moodAfterAlcohol(moodSave);
      const beerMoodNote = (moodSave.stress < moodBeforeBeer.stress || moodSave.unhappy < moodBeforeBeer.unhappy) ? ' — bớt căng thẳng' : '';
      // Đợt 17 — calories: bia 150 kcal.
      calorieSave = caloriesAfterEat(calorieSave, 'beer', 'fresh');
      showToast(`🍺 Uống bia (+20 Khát, +5 Đói, −10 Thể lực)${panicSave.panic < panicBeforeBeer ? ' — bớt hoảng loạn' : ''}${beerMoodNote}`);
    } else {
      state.water = Math.min(100, state.water + 45);
      state.stamina = Math.min(staminaMax(), state.stamina + 25);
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
      addXp('firstAid', 25);
      showToast(`🩹 Đã băng ${WOUND_NAME3D[w.type]} (${BODY_PART_NAME3D[w.part]}) — cầm máu (+${heal} Máu)${hemoSelfTreatmentSpike()}`);
    } else if (id === 'alcohol') {
      // UI đợt 6 — bấm "Dùng" bông cồn trong túi: khử trùng vết chưa
      // khử trùng nặng nhất (cắn > rách > trầy); không có vết nào
      // cần khử trùng thì giữ cồn lại (không tốn đồ vô ích).
      const w = disinfectWorstWound(med3d);
      if (!w) { showToast('Không có vết thương nào cần khử trùng — giữ bông cồn lại.'); renderInventoryModal(); syncHud(); return; }
      removeItem(id, 1);
      addXp('firstAid', 15);
      showToast(`🧴 Đã khử trùng ${WOUND_NAME3D[w.type]} (${BODY_PART_NAME3D[w.part]}) — lành nhanh ×1,5${hemoSelfTreatmentSpike()}`);
    } else if (id === 'painkillers') {
      // loop2-content: thuốc giảm đau — hồi máu + thể lực, không chữa
      // nhiễm trùng/Knox/ngộ độc (như vanilla: chỉ giảm đau).
      // Đợt cảm lạnh: nén ho 4 giờ game (đỡ ồn, không chữa bệnh).
      removeItem(id, 1);
      state.hp = Math.min(state.maxHp, state.hp + 20);
      state.stamina = Math.min(staminaMax(), state.stamina + 10);
      addXp('medical', 15);
      if (coldState.stage !== 'none') {
        coldState.coughSuppressUntilMin = nowAbsMin() + COLD3D.painkillerSuppressMin;
        showToast('💊 Đã uống thuốc giảm đau (+20 Máu, +10 Thể lực) — đỡ ho 4 giờ');
      } else {
        showToast('💊 Đã uống thuốc giảm đau (+20 Máu, +10 Thể lực)');
      }
    } else if (id === 'vitamins') {
      // loop2-content: vitamin — bồi bổ, hồi máu + thể lực.
      removeItem(id, 1);
      state.hp = Math.min(state.maxHp, state.hp + 10);
      state.stamina = Math.min(staminaMax(), state.stamina + 20);
      addXp('medical', 15);
      showToast('💊 Đã uống vitamin (+10 Máu, +20 Thể lực)');
    } else if (id === 'lemongrass') {
      // loop4-forage: sả chanh — thuốc chữa ngộ độc B42 (2D
      // foodpoison.ts: -12 điểm ngộ độc mỗi lần dùng), ăn thêm +5 Đói.
      removeItem(id, 1);
      deep.poison = Math.max(0, deep.poison - 12);
      state.food = Math.min(100, state.food + 5);
      // Đợt 17 — calories: sả chanh 10 kcal.
      calorieSave = caloriesAfterEat(calorieSave, 'lemongrass', 'fresh');
      addXp('medical', 10);
      showToast('🌱 Đã dùng Sả chanh (−12 ngộ độc, +5 Đói)');
    } else if (id === 'herbal_painkiller') {
      // Đợt 6-herbal: thuốc giảm đau thảo dược — một nửa thuốc tây
      // (+10 Máu/+5 Thể lực thay vì +20/+10), nén ho 2 giờ thay vì 4.
      removeItem(id, 1);
      state.hp = Math.min(state.maxHp, state.hp + HERBAL3D.painkillerHp);
      state.stamina = Math.min(staminaMax(), state.stamina + HERBAL3D.painkillerStamina);
      addXp('medical', HERBAL3D.painkillerUseXp);
      if (coldState.stage !== 'none') {
        coldState.coughSuppressUntilMin = nowAbsMin() + HERBAL3D.painkillerSuppressMin;
        showToast('🌿 Đã uống thuốc giảm đau thảo dược (+10 Máu, +5 Thể lực) — đỡ ho 2 giờ');
      } else {
        showToast('🌿 Đã uống thuốc giảm đau thảo dược (+10 Máu, +5 Thể lực)');
      }
    } else if (id === 'herbal_bandage') {
      // Đợt 6-herbal: băng thảo dược — băng vết chảy máu nặng nhất,
      // hồi bằng một nửa băng gạc theo nghề (thường +20 thay vì +40).
      const w = bandageWorstBleedingWound(med3d);
      if (!w) { showToast('Không có vết thương nào đang chảy máu — giữ băng thảo dược lại.'); renderInventoryModal(); syncHud(); return; }
      removeItem(id, 1);
      const heal = Math.floor((state.occupation === 'doctor' ? 75 : state.occupation === 'nurse' ? 55 : 40) / HERBAL3D.bandageHealDivisor);
      state.hp = Math.min(state.maxHp, state.hp + heal);
      state.bleeding = isBleeding(med3d);
      addXp('firstAid', HERBAL3D.bandageUseXp);
      showToast(`🌿 Đã băng thảo dược ${WOUND_NAME3D[w.type]} (${BODY_PART_NAME3D[w.part]}) — cầm máu (+${heal} Máu)${hemoSelfTreatmentSpike()}`);
    } else if (id === 'fever_tea') {
      // Đợt 6-herbal: trà hạ sốt — chữa KHỎI cảm lạnh (stage 'cold'
      // -> 'none'); viêm phổi không chữa được (cần kháng sinh), trà
      // chỉ nén ho 2 giờ; đang khỏe thì giữ trà lại, đừng uống phí.
      if (coldState.stage === 'none') { showToast('Đang khỏe mạnh — giữ trà hạ sốt lại, đừng uống phí!'); renderInventoryModal(); syncHud(); return; }
      removeItem(id, 1);
      if (coldState.stage === 'cold') {
        coldState.stage = 'none';
        coldState.exposure = 0;
        coldState.sickHours = 0;
        coldState.stageStartMin = nowAbsMin();
        addXp('medical', HERBAL3D.teaUseXp);
        showToast('🍵 Đã uống trà hạ sốt — khỏi cảm lạnh!');
      } else {
        coldState.coughSuppressUntilMin = nowAbsMin() + HERBAL3D.teaSuppressMin;
        addXp('medical', HERBAL3D.teaUseXp);
        showToast('🍵 Trà hạ sốt chỉ đỡ ho 2 giờ — viêm phổi cần kháng sinh!');
      }
    } else if (id === 'herbal_poison') {
      // Đợt 6-herbal: thuốc độc thảo dược — uống vào +40 ngộ độc.
      // Mô tả item đã cảnh báo rõ; ai cố uống thì chịu hậu quả.
      removeItem(id, 1);
      deep.poison = Math.min(100, deep.poison + HERBAL3D.poisonAmount);
      showToast('☠️ Đã uống thuốc độc thảo dược! Ngộ độc +40 — tìm Sả chanh hoặc chờ thải độc!');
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
    } else if (id === 'betablockers') {
      // Đợt 15 — panic: thuốc chẹn beta có tác dụng thật (trước đây
      // chỉ có ở catalog 2D, 3D không có món này): giảm ngay −20 +
      // xả thêm −6/phút trong 4 giờ game (xem panicTickPerMin).
      removeItem(id, 1);
      panicSave.panic = panicAfterBeta(panicSave.panic);
      panicSave.betaUntilAbsMin = nowAbsMin() + PANIC3D.betaDurationMin;
      addXp('medical', 15);
      showToast('💊 Đã uống thuốc chẹn beta — hoảng loạn −20, xả dần trong 4 giờ');
    } else if (id === 'sleeping_pills') {
      // Đợt 15: thuốc ngủ vanilla gây buồn ngủ — +35 Mệt, nên đi ngủ
      // ngay (không phải kháng sinh như nhánh else cũ nuốt nhầm).
      removeItem(id, 1);
      deep.fatigue = Math.min(100, deep.fatigue + 35);
      addXp('medical', 15);
      showToast('💊 Đã uống thuốc ngủ (+35 Mệt) — nên đi ngủ ngay');
    } else if (id === 'antidepressants') {
      // Đợt 16 — moodstats: chống trầm cảm vanilla xả Buồn bã thật
      // (Buồn bã −25). Ánh xạ tạm sang hoảng loạn −10 của đợt 15 đã
      // bỏ — 3D nay có chỉ số Buồn bã (xem moodstats3d.ts).
      removeItem(id, 1);
      moodSave = moodAfterAntidepressant(moodSave);
      addXp('medical', 15);
      showToast('💊 Đã uống thuốc chống trầm cảm — Buồn bã −25');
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
    // Đợt 16 — moodstats: báo/tạp chí đọc giải trí (không cho XP kỹ
    // năng như sách): Chán −15, Buồn bã −10, tốn 1 tờ.
    if (id === 'newspaper' || id === 'magazine') {
      removeItem(id, 1);
      moodSave = moodAfterPress(moodSave);
      showToast(`📰 Đọc ${def.name} — Chán −15, Buồn bã −10`);
    } else if (isSkillBookId(id)) {
      doReadBook(id);
    } else {
      removeItem(id, 1);
      // Đợt 16 — sách thường cho XP ngẫu nhiên đủ 17 kỹ năng
      // (trước đây chỉ 6 kỹ năng cũ).
      const ks: SkillKey[] = ['melee', 'aiming', 'crafting', 'medical', 'survival', 'mechanics', 'strength', 'fitness', 'reloading', 'carpentry', 'cooking', 'farming', 'fishing', 'firstAid', 'sneaking', 'sprinting', 'lightfooted'];
      const pick = ks[Math.floor(Math.random() * ks.length)];
      // loop2-content: trait Đọc nhanh +200 XP thay vì +120.
      const amt = state.traits.includes('fast_reader') ? 200 : 120;
      addXp(pick, amt);
      // Đợt 16 — moodstats: đọc lướt ~30 phút cũng giải khuây
      // (Chán −8, Buồn bã −4, xem moodAfterReading).
      moodSave = moodAfterReading(moodSave, MOODSTATS3D.readGenericMinutes);
      showToast(`📖 Đọc sách (+${amt} XP ${deep.skills[pick].name}) — Chán −8, Buồn bã −4`);
    }
  } else if (def.kind === 'throwable') {
    closeAllModals();
    combat.throwMolotov();
    return;
  }
  renderInventoryModal();
  syncHud();
}

// --- UI đợt 5 — hotbar [1–5] kiểu Zomboid ---------------------------------
// Gán/dùng/gỡ ô nhanh (logic thuần trong hotbar3d.ts; đây chỉ nối
// state + UI + save). Dùng ô = gọi đúng useInventoryItem sẵn có nên
// vũ khí toggle cầm/cất, đồ ăn/nước/thuốc/ném tiêu hao 1 cái như
// bấm nút trong túi. Món dùng hết thì ô tự trống (prune ở render).
function assignHotbarSlot(slot: number, id: string): boolean {
  const d = ITEMS[id];
  if (slot < 0 || slot >= HOTBAR_SIZE || !d || !isHotbarAssignableKind(d.kind) || countItem(id) <= 0) return false;
  hotbar = assignHotbarSlotPure(hotbar, slot, id);
  renderHotbar();
  syncHud();
  showToast(`📌 Đã gán ${d.name} vào ô nhanh ${slot + 1}`);
  return true;
}
function unassignHotbarSlot(slot: number): void {
  if (slot < 0 || slot >= HOTBAR_SIZE) return;
  const id = hotbar[slot];
  hotbar = clearHotbarSlotPure(hotbar, slot);
  renderHotbar();
  syncHud();
  if (id) showToast(`📌 Đã gỡ ${ITEMS[id]?.name ?? id} khỏi ô nhanh ${slot + 1}`);
}
/** Dùng món ở ô nhanh (phím 1–5 / bấm ô / tap mobile). Ô trống thì
 *  lặng (không toast); món không còn trong túi thì gỡ ô + báo. */
function useHotbarSlot(slot: number): void {
  if (gamePhase !== 'playing' || state.dead || gameWon) return;
  const id = hotbar[slot];
  if (!id) return;
  if (countItem(id) <= 0) {
    hotbar = clearHotbarSlotPure(hotbar, slot);
    renderHotbar();
    syncHud();
    showToast(`📌 ${ITEMS[id]?.name ?? id} không còn trong túi — đã gỡ khỏi ô nhanh ${slot + 1}`);
    return;
  }
  useInventoryItem(id);
  renderHotbar();
}
/** UI đợt 6 — đồng hồ xe khi lái kiểu Zomboid: chỉ hiện khi đang lái
 *  (drivingVehicle), xuống xe thì ẩn. Tốc độ km/h số thật — xe đạp dùng
 *  bicycleDisplayKmh() đo quãng đường thật (đã có), xe máy/ô tô dùng
 *  motorKmh(speed m/s). Xăng là % còn lại (fuel 0–100); xe đạp không
 *  có xăng nên ẩn hàng xăng. Dòng tình trạng luôn hiện số Thân/Máy/
 *  Ắc-quy/Lốp (xe đạp: Khung/Lốp) — là nơi duy nhất xem được số này
 *  khi đang lái kể từ khi bỏ moodle xe trùng lặp (UI đợt 7). Dòng
 *  cảnh báo chỉ hiện khi có bộ phận cần chú ý (chết máy / xăng thấp
 *  / thân / máy / lốp / ắc-quy). Chỉ đụng DOM khi giá trị đổi (gọi từ
 *  syncHud mỗi khung hình vẫn rẻ).
 *  dtSim = thời gian SIM của khung hình (truyền từ animate): xe đạp
 *  đo tốc độ theo thời gian SIM, gọi từ syncHud thì dtSim = 0. */
let lastCarDashSig = '';
// UI đợt 9 — chip thú đồng hành trên HUD (xem petchips3d.ts):
// vẽ lại #pet-chips từ thú đã thuần còn sống, chỉ khi chữ ký đổi
// (key + mức + số Đói/Khát) nên gọi mỗi khung hình qua syncHud vẫn
// rẻ. Không chip nào thì ẩn hẳn container để không chiếm chỗ.
// Chó/mèo không có khát → thirst 100 để số hiển thị = Đói.
let lastPetChipsSig = '\0';
function renderPetChips(): void {
  const inputs: PetChipInput[] = [];
  for (const d of dogs) inputs.push({ kind: 'dog', id: d.id, name: d.name, hunger: d.hunger, thirst: 100, sick: false, hp: d.hp, hpMax: DOG3D.hpMax, coopId: null, tamed: d.tamed, alive: d.alive });
  for (const c of cats) inputs.push({ kind: 'cat', id: c.id, name: c.name, hunger: c.hunger, thirst: 100, sick: false, hp: c.hp, hpMax: CAT3D.hpMax, coopId: null, tamed: c.tamed, alive: c.alive });
  for (const c of chickens) inputs.push({ kind: 'chicken', id: c.id, name: c.name, hunger: c.hunger, thirst: c.thirst, sick: c.sick, hp: c.hp, hpMax: CHICKEN3D.hpMax, coopId: c.coopId, tamed: c.tamed, alive: c.alive });
  const defs = buildPetChips(inputs);
  const sig = defs.map((d) => `${d.key}|${d.level}|${d.value}|${d.label}`).join(';');
  if (sig === lastPetChipsSig) return;
  lastPetChipsSig = sig;
  if (defs.length === 0) { petChipsEl.style.display = 'none'; petChipsEl.innerHTML = ''; return; }
  petChipsEl.style.display = 'flex';
  petChipsEl.innerHTML = defs.map(petChipHtml).join('');
}

// UI đợt 13 — chip môi trường màn hẹp kiểu Zomboid (hudenv): dòng
// #hud-env đầy đủ bị ẩn hẳn ở 2 breakpoint màn hẹp nên trên màn hẹp
// chỉ hiện chip gọn KHI BẤT THƯỜNG (thân nhiệt lệch / Điện
// CẮT / Nước CẮT / cảm lạnh / đau cơ / cháy / giá phơi). Sig-cache
// như renderPetChips để không churn DOM mỗi khung hình; chỉ bật
// class has-alert — KHÔNG set style.display trực tiếp để media
// query (màn hẹp mới hiện) còn hiệu lực, desktop vẫn ẩn hẳn.
let lastEnvAlertSig = '\0';
function renderEnvAlertChips(): void {
  const chips = envAlertChips({
    tempC: deep.tempC,
    powerCut: !deep.powerOn, waterCut: !deep.waterGridOn,
    coldText: coldHudText(coldState),
    soreText: soreHudText(exerciseState, nowAbsMin()),
    fireText: fireHudText(houseFires, state.zoneSlug),
    treeFireText: treeFireHudText(treeFires, state.zoneSlug),
    preserveText: preserveHudText(dryingRacks, state.zoneSlug),
  });
  const sig = chips.join('|');
  if (sig === lastEnvAlertSig) return;
  lastEnvAlertSig = sig;
  hudEnvAlert.innerHTML = chips.map((c) => `<span class="env-chip">${c}</span>`).join('');
  hudEnvAlert.classList.toggle('has-alert', chips.length > 0);
}

function renderCarDash(dtSim = 0): void {
  if (!drivingVehicle) {
    if (lastCarDashSig !== 'off') { carDashEl.style.display = 'none'; lastCarDashSig = 'off'; }
    return;
  }
  const v = drivingVehicle;
  const kmh = v.kind === 'bicycle' ? bicycleDisplayKmh(dtSim) : motorKmh(v.speed);
  const fuel = Math.round(v.fuel);
  const warns = dashWarnings(v);
  // Dòng tình trạng (check_vehicles3d pin đúng dạng này): xe đạp chỉ
  // có khung + lốp, xe máy/ô tô đủ 4 số chính.
  const cond = v.kind === 'bicycle'
    ? `Khung ${Math.round(drivingVehicle.body)} · Lốp ${Math.round(drivingVehicle.tires)}`
    : `Thân ${Math.round(drivingVehicle.body)} · Máy ${Math.round(drivingVehicle.engine)} · Ắc-quy ${Math.round(drivingVehicle.battery)} · Lốp ${Math.round(drivingVehicle.tires)}`;
  const sig = `${v.kind}|${v.name}|${kmh}|${fuel}|${cond}|${warns.join(',')}`;
  if (sig === lastCarDashSig) return;
  lastCarDashSig = sig;
  carDashEl.style.display = 'block';
  carDashNameEl.textContent = v.name;
  carDashKmhEl.textContent = String(kmh);
  carDashCondEl.textContent = cond;
  if (v.kind === 'bicycle') {
    carDashFuelRowEl.style.display = 'none';
  } else {
    carDashFuelRowEl.style.display = 'flex';
    carDashFuelBarEl.style.width = `${Math.max(0, Math.min(100, fuel))}%`;
    carDashFuelBarEl.style.background = fuel < 20 ? '#d64541' : '#d8b25c';
    carDashFuelEl.textContent = `${fuel}%`;
  }
  if (warns.length === 0) {
    carDashWarnEl.style.display = 'none';
    carDashWarnEl.textContent = '';
  } else {
    carDashWarnEl.style.display = 'block';
    carDashWarnEl.textContent = warns.join(' · ');
  }
}
/** Vẽ lại 5 ô nhanh (gọi từ syncHud mỗi khung hình nhưng chỉ đụng
 *  DOM khi chữ ký đổi: ô + tên + số lượng + vũ khí đang cầm + đạn
 *  trong băng (đợt 17 — bắn cũng đổi chữ ký nên ô súng vẽ lại). */
let lastHotbarSig = '';
function renderHotbar(): void {
  const el = document.getElementById('hotbar');
  if (!el) return; // HTML cũ lệch cache thì chỉ mất hotbar, không throw
  const owned = new Set(inv.stacks.map((st) => st.id));
  const pruned = pruneHotbar(hotbar, owned);
  if (pruned !== hotbar) hotbar = pruned;
  const sig = hotbar.map((id, i) => `${i}:${id ?? ''}:${id ? countItem(id) : 0}${id && ITEMS[id]?.magSize !== undefined ? `:${gunMags[id]?.ammo ?? 0}:${gunMags[id]?.jammed ? 1 : 0}` : ''}`).join('|')
    + `|eq:${state.equippedId ?? ''}`;
  if (sig === lastHotbarSig) return;
  lastHotbarSig = sig;
  el.innerHTML = hotbar.map((id, i) => {
    const d = id ? ITEMS[id] : null;
    const qty = id ? countItem(id) : 0;
    const active = d && state.equippedId === id ? ' active' : '';
    // Đợt 17 — moodleplus: ô súng hiện đạn trong băng "(X/Y)" dưới tên.
    const ammoLabel = d && id ? hotbarAmmoLabel(d.magSize, gunMags[id]?.ammo) : '';
    const title = d ? `${d.name}${ammoLabel ? ` — đạn trong băng: ${ammoLabel}` : ''} — bấm để dùng, chuột phải để gỡ` : `Ô nhanh ${i + 1} trống — gán món qua menu chuột phải trong túi [I]`;
    return `<button class="hotbar-slot${active}" data-hotbar-slot="${i}" title="${title}"><span class="hb-key">${i + 1}</span><span class="hb-name">${d ? `${d.name}${qty > 1 ? ` ×${qty}` : ''}` : '—'}</span>${ammoLabel ? `<span class="hb-ammo">${ammoLabel}</span>` : ''}</button>`;
  }).join('');
}

/** UI đợt 1 — inventory 2-pane kiểu Zomboid: pane trái = túi người
 *  chơi (tìm kiếm + tab loại + weight bar), pane phải = container
 *  đang mở (cùng bộ lọc + nút Lấy/Cất; không có container thì hiện
 *  gợi ý mở tủ bằng [E]). Chuyển đồ bằng nút hoặc double-click hàng.
 *  Không có menu chuột phải — game chưa từng có (chỉ preventDefault
 *  trên canvas), các nút hành động hiện có giữ nguyên. */
type Inv2Filter = { q: string; cat: string };
const inv2Filter: { player: Inv2Filter; loot: Inv2Filter } = {
  player: { q: '', cat: 'all' },
  loot: { q: '', cat: 'all' },
};
/** UI đợt 5 — sort 2 pane [I] (dropdown Sắp xếp) + bộ lọc modal
 *  loot [E] (tìm kiếm + tab nhóm như pane phải [I]). Sort mặc định
 *  "Thứ tự nhặt" nên không đổi thứ tự hiển thị cũ. */
const invSort: { player: InvSortId; loot: InvSortId } = { player: 'added', loot: 'added' };
const lootFilter: Inv2Filter = { q: '', cat: 'all' };
/** Đồng bộ dropdown Sắp xếp của 1 pane (option nạp 1 lần; select
 *  nằm ngoài list render lại nên không mất focus/selection). */
function renderInv2Sort(side: 'player' | 'loot'): void {
  const sel = document.getElementById(side === 'player' ? 'inv2-sort-player' : 'inv2-sort-loot') as HTMLSelectElement | null;
  if (!sel) return; // HTML cũ lệch cache thì chỉ mất sort, không throw
  if (sel.options.length === 0) {
    sel.innerHTML = INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    sel.addEventListener('change', () => { invSort[side] = sel.value as InvSortId; renderInventoryModal(); });
  }
  sel.value = invSort[side];
}
/** UI đợt 10 — sort modal loot [E]: cùng dropdown Sắp xếp như 2 pane
 *  [I], dùng chung lựa chọn sort của pane loot (`invSort.loot`) nên
 *  đổi sort ở [E] thì pane phải [I] cũng đổi theo và ngược lại.
 *  Sort chỉ đổi cách hiển thị, không đổi thứ tự cache tủ. */
function renderLootSort(): void {
  const sel = document.getElementById('loot-sort') as HTMLSelectElement | null;
  if (!sel) return; // HTML cũ lệch cache thì chỉ mất sort, không throw
  if (sel.options.length === 0) {
    sel.innerHTML = INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    sel.addEventListener('change', () => { invSort.loot = sel.value as InvSortId; renderLootModal(); });
  }
  sel.value = invSort.loot;
}
/** UI đợt 12 — tìm kiếm + sắp xếp modal trader/chợ/chợ đen: mỗi phía
 *  (kho hàng / đồ bạn trả) có ô tìm kiếm + dropdown Sắp xếp riêng,
 *  tái dùng INV_SORTS + comparator của loot đợt 10 và inv2Match (tìm
 *  theo tên/id, không phân biệt hoa thường). Cùng modal cho cả 3 mode
 *  nên đổi ở thương nhân thì chợ/chợ đen thấy cùng lựa chọn. Nhớ
 *  theo phiên, không lưu save, không bump v5. */
const tradeSort: { stock: InvSortId; pay: InvSortId } = { stock: 'added', pay: 'added' };
const tradeFilter: { stock: Inv2Filter; pay: Inv2Filter } = {
  stock: { q: '', cat: 'all' },
  pay: { q: '', cat: 'all' },
};
/** Đồng bộ dropdown Sắp xếp 1 phía của modal trader — cùng mẫu
 *  renderLootSort (option nạp 1 lần; select nằm ngoài list render
 *  lại nên không mất focus/selection). */
function renderTraderSort(side: 'stock' | 'pay'): void {
  const sel = document.getElementById(side === 'stock' ? 'trader-sort-stock' : 'trader-sort-pay') as HTMLSelectElement | null;
  if (!sel) return; // HTML cũ lệch cache thì chỉ mất sort, không throw
  if (sel.options.length === 0) {
    sel.innerHTML = INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    sel.addEventListener('change', () => { tradeSort[side] = sel.value as InvSortId; renderTraderModal(); });
  }
  sel.value = tradeSort[side];
}
/** Tab lọc nhóm cho modal loot [E] — cùng mẫu renderInv2Tabs. */
function renderLootTabs(): void {
  const wrap = document.getElementById('loot-tabs')!;
  const cur = lootFilter.cat;
  wrap.innerHTML = INV2_CATS.map((c) => `<button class="inv2-tab${c.id === cur ? ' active' : ''}" data-loot-cat="${c.id}">${c.label}</button>`).join('');
  wrap.querySelectorAll('button[data-loot-cat]').forEach((b) => b.addEventListener('click', () => {
    lootFilter.cat = b.getAttribute('data-loot-cat')!;
    renderLootModal();
  }));
}
/** Tab lọc theo loại (dùng ITEMS.kind; throwable/door/kind lạ → Khác). */
const INV2_CATS: readonly { id: string; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'weapon', label: 'Vũ khí' },
  { id: 'food', label: 'Đồ ăn' },
  { id: 'water', label: 'Nước' },
  { id: 'med', label: 'Thuốc' },
  { id: 'ammo', label: 'Đạn' },
  { id: 'book', label: 'Sách' },
  { id: 'mat', label: 'Vật liệu' },
  { id: 'other', label: 'Khác' },
];
function inv2CatOf(id: string): string {
  const k = ITEMS[id]?.kind;
  if (k === 'weapon' || k === 'food' || k === 'water' || k === 'med' || k === 'ammo' || k === 'book' || k === 'mat') return k;
  return 'other';
}
function inv2Match(id: string, f: Inv2Filter): boolean {
  if (f.cat !== 'all' && inv2CatOf(id) !== f.cat) return false;
  const q = f.q.trim().toLowerCase();
  if (!q) return true;
  const d = ITEMS[id];
  return (d?.name ?? '').toLowerCase().includes(q) || id.toLowerCase().includes(q);
}
function renderInv2Tabs(side: 'player' | 'loot'): void {
  const wrap = document.getElementById(side === 'player' ? 'inv2-tabs-player' : 'inv2-tabs-loot')!;
  const cur = inv2Filter[side].cat;
  wrap.innerHTML = INV2_CATS.map((c) => `<button class="inv2-tab${c.id === cur ? ' active' : ''}" data-inv2-cat="${c.id}">${c.label}</button>`).join('');
  wrap.querySelectorAll('button[data-inv2-cat]').forEach((b) => b.addEventListener('click', () => {
    inv2Filter[side].cat = b.getAttribute('data-inv2-cat')!;
    renderInventoryModal();
  }));
}

/** UI đợt 4 — tìm kiếm + lọc trong modal Chế tạo [C] / Nấu ăn [K],
 *  cùng mẫu với 2-pane [I]: ô tìm kiếm (gõ là lọc ngay, input nằm
 *  ngoài list được render lại nên không mất focus) + tab nhóm.
 *  Tìm theo tên công thức/món + nguyên liệu + món thành phẩm, không
 *  phân biệt hoa thường / có dấu hay không (xem craftsearch3d.ts).
 *  Chỉ lọc danh sách công thức — các dòng trạng thái trên cùng modal
 *  [C] (bẫy/thùng/giá đã đặt) vẫn hiện đủ. */
type CraftSearchFilter = { q: string; cat: string; onlyOk: boolean; sort: CraftSortId };
const craftFilter: CraftSearchFilter = { q: '', cat: 'all', onlyOk: false, sort: 'default' };
// UI đợt 8: onlyOk chỉ có ở [C] — [K] dùng chung kiểu cũ (không có
// toggle "chỉ hiện nấu được"), giữ type riêng để không đụng.
type CookSearchFilter = { q: string; cat: string; sort: CraftSortId };
const cookFilter: CookSearchFilter = { q: '', cat: 'all', sort: 'default' };
function renderCraftTabs(): void {
  const wrap = document.getElementById('craft-tabs')!;
  const cur = craftFilter.cat;
  wrap.innerHTML = CRAFT_CATS.map((c) => `<button class="inv2-tab${c.id === cur ? ' active' : ''}" data-craft-cat="${c.id}">${c.label}</button>`).join('');
  wrap.querySelectorAll('button[data-craft-cat]').forEach((b) => b.addEventListener('click', () => {
    craftFilter.cat = b.getAttribute('data-craft-cat')!;
    renderCraftModal();
  }));
}
function renderCookTabs(): void {
  const wrap = document.getElementById('cook-tabs')!;
  const cur = cookFilter.cat;
  wrap.innerHTML = COOK_CATS.map((c) => `<button class="inv2-tab${c.id === cur ? ' active' : ''}" data-cook-cat="${c.id}">${c.label}</button>`).join('');
  wrap.querySelectorAll('button[data-cook-cat]').forEach((b) => b.addEventListener('click', () => {
    cookFilter.cat = b.getAttribute('data-cook-cat')!;
    renderCookModal();
  }));
}

/** UI đợt 18 — dropdown Sắp xếp modal Chế tạo [C] / Nấu ăn [K]:
 *  cùng mẫu dropdown Sắp xếp 2 pane [I] (option nạp 1 lần; select
 *  nằm ngoài list render lại nên không mất focus/selection). */
function renderCraftSort(): void {
  const sel = document.getElementById('craft-sort') as HTMLSelectElement | null;
  if (!sel) return; // HTML cũ lệch cache thì chỉ mất sort, không throw
  if (sel.options.length === 0) {
    sel.innerHTML = CRAFT_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    sel.addEventListener('change', () => { craftFilter.sort = sel.value as CraftSortId; renderCraftModal(); });
  }
  sel.value = craftFilter.sort;
}
function renderCookSort(): void {
  const sel = document.getElementById('cook-sort') as HTMLSelectElement | null;
  if (!sel) return;
  if (sel.options.length === 0) {
    sel.innerHTML = CRAFT_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    sel.addEventListener('change', () => { cookFilter.sort = sel.value as CraftSortId; renderCookModal(); });
  }
  sel.value = cookFilter.sort;
}

/** 1 hàng trong pane trái — giữ nguyên nút hành động cũ (Dùng/Ăn/Mặc/
 *  Vứt/Vá), thêm: class món hỏng + nút "◀ Cất" khi có container mở. */
function playerRowHtml(st: InvStack): string {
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
  const listenH = st.id === 'radio' ? radioHoursLeft() : 0;
  const bookLbl = isSkillBookId(st.id) ? skillBookProgressLabel(skillBooksState, st.id) : '';
  const spoil = spoilSuffix3D(st.id, cookingSpoil[st.id], state.day);
  // UI đợt 5 — favorite: món đã star hiện ★ vàng + viền trái vàng,
  // nút ☆/★ bật tắt (không vào menu chuột phải — xem openRowCtxMenuAt).
  // UI đợt 7 — hàng vũ khí có đạn thì hiện số đạn tương thích còn
  // trong túi (để biết còn bắn được bao nhiêu phát mà không cần
  // tìm hàng đạn riêng).
  const ammoLbl = d.kind === 'weapon' && d.ammoId && ITEMS[d.ammoId] ? ` · ${ITEMS[d.ammoId].name} trong túi: ${countItem(d.ammoId)}` : '';
  const fav = favoriteIds.has(st.id);
  return `<div class="inv-row${spoil ? ' inv2-spoiled' : ''}${fav ? ' inv2-fav' : ''}" data-row-id="${st.id}" data-itemtip="${st.id}" data-tipqty="${st.qty}">
      <div><b>${fav ? '<span style="color:#f7d37a">★</span> ' : ''}${d.name} ×${st.qty}${eq ? ' <span style="color:#7ef2a6">[Đang cầm]</span>' : ''}${wornLbl}${st.id === 'radio' && radio.listening ? ' <span style="color:#7ef2a6">[ĐANG NGHE]</span>' : ''}${spoil ? ` <span style="color:#ffb86b">${spoil}</span>` : ''}${bookLbl ? ` <span style="color:#7ef2a6">[${bookLbl}]</span>` : ''}</b><small>${d.desc} · ${(d.weight * st.qty).toFixed(1)} kg${ammoLbl}${listenH > 0 ? ` · Nghe được thêm ~${listenH} giờ` : ''}</small></div>
      <div class="inv-acts">
        ${actLbl ? `<button class="sm-btn ok" data-use="${st.id}">${actLbl}</button>` : ''}
        ${repairBtn}
        <button class="sm-btn" data-fav="${st.id}" title="Đánh dấu yêu thích">${fav ? '★' : '☆'}</button>
        <button class="sm-btn" data-drop="${st.id}">Vứt</button>
        ${invLootTarget ? `<button class="sm-btn" data-store="${st.id}">◀ Cất</button>` : ''}
      </div>
    </div>`;
}

function renderInventoryModal(): void {
  const sub = document.getElementById('inv-sub')!;
  const list = document.getElementById('inv-list')!;
  const w = totalWeight();
  // UI đợt 9 — overload: nhãn quá tải/nặng cho túi người chơi, nhất
  // quán với nhãn tủ (containercap): '(quá tải — ...)'. Trước đây
  // túi không có nhãn này dù addItem chặn cứng khi quá tải.
  const osev = overloadSev(w, state.maxWeight);
  const over = osev === 'bad';
  const loadPct = Math.round((1 - overloadSpeedMult(w / state.maxWeight)) * 100);
  sub.textContent = `Trọng lượng: ${w.toFixed(1)} / ${state.maxWeight.toFixed(1)} kg${osev ? ` (${osev === 'bad' ? 'quá tải' : 'nặng'} — di chuyển chậm ${loadPct}%)` : ''} · Đang cầm: ${state.equippedId ? ITEMS[state.equippedId].name : 'Tay không'}`;
  const fill = document.getElementById('inv2-weight-fill')!;
  fill.style.width = `${Math.min(100, (w / state.maxWeight) * 100).toFixed(1)}%`;
  fill.classList.toggle('over', over);
  fill.classList.toggle('warn', osev === 'warn');
  document.getElementById('inv2-weight-player')!.classList.toggle('over', over);
  document.getElementById('inv2-weight-player')!.classList.toggle('warn', osev === 'warn');
  renderInv2Tabs('player');
  renderInv2Sort('player');
  const stacks = sortInvStacks(inv.stacks.filter((st) => inv2Match(st.id, inv2Filter.player)), invSort.player, ITEMS);
  if (inv.stacks.length === 0) {
    list.innerHTML = '<div style="color:#8fa0b0;font-size:12.5px;padding:12px 0;">Túi đang trống — hãy vào nhà lục tủ [E]!</div>';
  } else if (stacks.length === 0) {
    list.innerHTML = '<div style="color:#8fa0b0;font-size:12.5px;padding:12px 0;">Không món nào khớp bộ lọc.</div>';
  } else {
    list.innerHTML = stacks.map((st) => playerRowHtml(st)).join('');
  }
  list.querySelectorAll('button[data-use]').forEach((b) => b.addEventListener('click', () => useInventoryItem(b.getAttribute('data-use')!)));
  list.querySelectorAll('button[data-repair]').forEach((b) => b.addEventListener('click', () => repairClothing(b.getAttribute('data-repair')! as ClothingSlot)));
  // UI đợt 5 — favorite: nút ☆/★ bật tắt star; món đã star không
  // vứt nhầm được — chặn + báo, phải bỏ star trước.
  list.querySelectorAll('button[data-fav]').forEach((b) => b.addEventListener('click', () => {
    const fid = b.getAttribute('data-fav')!;
    const next = toggleFavoriteIn([...favoriteIds], fid);
    favoriteIds.clear();
    for (const id of next) favoriteIds.add(id);
    saveGame(true);
    renderInventoryModal(); syncHud();
  }));
  list.querySelectorAll('button[data-drop]').forEach((b) => b.addEventListener('click', () => {
    const did = b.getAttribute('data-drop')!;
    if (favoriteIds.has(did)) { showToast(`⭐ ${ITEMS[did]?.name ?? did} đã đánh dấu yêu thích — bỏ star trước khi vứt.`); return; }
    removeItem(did, 1); pruneTaintedDishes3D(cookingTainted, ownedDishQty); renderInventoryModal(); syncHud();
  }));
  list.querySelectorAll('button[data-store]').forEach((b) => b.addEventListener('click', () => { if (storeItemIntoContainer(b.getAttribute('data-store')!)) { renderInventoryModal(); syncHud(); } }));
  // Double-click hàng túi = cất vào container (bỏ qua khi bấm trúng nút).
  list.querySelectorAll('.inv-row[data-row-id]').forEach((row) => row.addEventListener('dblclick', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (storeItemIntoContainer(row.getAttribute('data-row-id')!)) { renderInventoryModal(); syncHud(); }
  }));
  renderInv2LootPane();
}

/** Pane phải — container đang mở (cùng bộ lọc tìm kiếm/tab như pane
 *  trái); không có container thì gợi ý mở tủ bằng [E]. */
function renderInv2LootPane(): void {
  const title = document.getElementById('inv2-loot-title')!;
  const list = document.getElementById('inv2-loot-list')!;
  const weight = document.getElementById('inv2-loot-weight')!;
  const allBtn = document.getElementById('inv2-loot-all')!;
  renderInv2Tabs('loot');
  renderInv2Sort('loot');
  const t = invLootTarget;
  if (!t) {
    title.textContent = '📦 Container';
    list.innerHTML = '<div style="color:#8fa0b0;font-size:12.5px;padding:12px 0;">Không có container nào đang mở — đứng cạnh tủ/thùng/xác, bấm [E] mở loot rồi bấm [I] để chuyển đồ 2 chiều.</div>';
    weight.textContent = 'Không có container nào đang mở.';
    allBtn.style.display = 'none';
    return;
  }
  const lootLabel = FURN_LABEL_VI[t.lootKind] ?? t.title;
  const lootFloor = floorOfContainerKey(t.key);
  title.textContent = `📦 ${lootLabel}${lootFloor > 0 ? ` — Tầng ${lootFloor + 1}` : ''}`;
  const items = containerLootCache.get(t.key) ?? [];
  const totalW = items.reduce((s, st) => s + (ITEMS[st.id]?.weight ?? 0) * st.qty, 0);
  // UI đợt 7 — container có giới hạn cân theo loại (containercap3d),
  // hiện dùng/tổng như cốp xe; tủ quá tải từ save cũ vẫn hiện rõ.
  const cap = containerCapacityKg(t.lootKind);
  weight.textContent = `${items.length} món · ${totalW.toFixed(1)} / ${cap} kg${totalW > cap + 0.01 ? ' (quá tải — chỉ cất thêm khi nhẹ hơn)' : ''}`;
  allBtn.style.display = items.length === 0 ? 'none' : '';
  if (items.length === 0) {
    const last = lootedContainers.get(t.key) ?? null;
    const st = containerLootStatus(last, state.day);
    list.innerHTML = st.state === 'waiting'
      ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">${lootLabel} trống — loot sẽ hồi sau ${st.daysLeft} ngày nữa.</div>`
      : `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">${lootLabel} trống.</div>`;
    return;
  }
  // UI đợt 5 — sort pane phải: sort wrapper { st, idx } bằng cùng
  // comparator, idx gốc giữ nguyên để Lấy đúng món trong cache tủ.
  const shown = items.map((st, idx) => ({ st, idx }))
    .filter(({ st }) => inv2Match(st.id, inv2Filter.loot))
    .sort((a, b) => invSort.loot === 'added' ? a.idx - b.idx : compareInvStacks(a.st, b.st, invSort.loot, ITEMS));
  if (shown.length === 0) {
    list.innerHTML = '<div style="color:#8fa0b0;font-size:12.5px;padding:12px 0;">Không món nào khớp bộ lọc.</div>';
    return;
  }
  list.innerHTML = shown.map(({ st, idx }) => {
    const d = ITEMS[st.id];
    const spoil = spoilSuffix3D(st.id, cookingSpoil[st.id], state.day);
    return `<div class="inv-row${spoil ? ' inv2-spoiled' : ''}" data-row-idx="${idx}" data-itemtip="${st.id}" data-tipqty="${st.qty}">
      <div><b>${d.name} ×${st.qty}${spoil ? ` <span style="color:#ffb86b">${spoil}</span>` : ''}</b><small>${d.desc} · ${(d.weight * st.qty).toFixed(1)} kg</small></div>
      <div class="inv-acts"><button class="sm-btn ok" data-take2="${idx}">Lấy ▶</button></div>
    </div>`;
  }).join('');
  list.querySelectorAll('button[data-take2]').forEach((b) => b.addEventListener('click', () => {
    if (invLootTarget && takeLootItemFrom(invLootTarget, Number(b.getAttribute('data-take2')))) { renderInventoryModal(); syncHud(); }
  }));
  // Double-click hàng container = lấy vào túi (bỏ qua khi bấm trúng nút).
  list.querySelectorAll('.inv-row[data-row-idx]').forEach((row) => row.addEventListener('dblclick', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (invLootTarget && takeLootItemFrom(invLootTarget, Number(row.getAttribute('data-row-idx')))) { renderInventoryModal(); syncHud(); }
  }));
}

// Container loot lives in ./loot3d.ts (pure, node-checkable): the
// roll + the respawn state machine (openContainerLoot). The modal
// below only renders the cache and stamps takes.

function openLootModal(key: string, title: string, lootKind: string, bIdx?: number, fIdx?: number, presetLoot?: InvStack[], rnd: () => number = Math.random): void {
  // loop5-supplydrop: thùng tiếp tế không roll bảng tủ — loot đã
  // roll lúc thả và nằm trên crate (cùng tham chiếu: lấy từng món
  // trong modal trừ thẳng khỏi crate.loot, đóng giữa chừng cũng
  // không hồi đồ). presetLoot bỏ qua luôn luật hồi 7 ngày của
  // loop5-lootrespawn.
  if (presetLoot !== undefined) {
    containerLootCache.set(key, presetLoot);
  } else if (bIdx !== undefined && isHouseBurnt(houseFires, state.zoneSlug, bIdx)) {
    // Lửa lan (fire3d): nhà đã cháy rụi thì đồ trong tủ thành tro
    // — tủ trống VĨNH VIỄN (không roll lại, không refill sau 7 ngày
    // như loot thường; nhà cháy rụi không hồi như mới).
    containerLootCache.set(key, []);
    showToast('🔥 Tủ đã cháy rụi — chỉ còn tro!');
  } else {
    // loop5-lootrespawn: the roll is decided by openContainerLoot
    // (loot3d.ts), NOT by cache presence alone. A container looted
    // < 7 days ago stays empty (no re-roll — that was the dupe: the
    // old code rolled fresh loot whenever the cache missed, and the
    // cache was wiped on every load/zone change). A fresh or refilled
    // roll clears the grey searched mark (incl. an old save's mark,
    // which has no day record and counts as never looted).
    // Đợt 4 — sách kỹ năng: truyền loại tòa nhà để kệ sách ở
    // trường học (cat 'school') roll sách nhiều hơn + luôn là
    // sách theo kỹ năng (xem loot3d.rollContainerLoot).
    // Đợt 20 — loot theo POI gần nhất (poiloot3d): kind của POI
    // gần nhất trong vòng 40m tính từ centroid tòa nhà chứa tủ
    // (brute-force ≤ 2.463 POI/quận, 1 lần/mở tủ); không có POI
    // thì '' và roll như cũ.
    const bCat = bIdx !== undefined && currentMap ? currentMap.buildings[bIdx].cat : '';
    const bCenter = bIdx !== undefined && currentMap ? houseCenter(currentMap.buildings[bIdx].poly) : null;
    const poiKind = bCenter && currentMap ? nearestPoiKind(currentMap.pois, bCenter.x, bCenter.z) : '';
    const res = openContainerLoot(containerLootCache, lootedContainers, key, lootKind, state.traits.includes('lucky'), state.day, rnd, gridOn(powerGrid, state.zoneSlug, state.day), bCat, poiKind);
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

/** UI đợt 1 — lấy 1 stack từ container (dùng chung cho modal loot [E]
 *  và pane phải của [I]): đúng luật cũ — addItem chặn khi quá tải,
 *  phụ tùng lục được vào sổ 75%, lấy >= 1 món là đánh dấu đã lục (hồi
 *  sau 7 ngày), mùa nồm đồ ăn cũ sẵn 1 ngày, lưu ngay. Trả true nếu
 *  lấy được. Không tự render — caller render lại modal của mình. */
/** UI đợt 2 — dọn container vừa lục hết (dùng chung cho modal loot
 *  [E] và pane phải [I]): tủ trong nhà thì đánh dấu đã lục (xám),
 *  xác zombie thì dọn xác khỏi thế giới, thùng tiếp tế thì đánh dấu
 *  đã mở (tắt khói + dấu map). Chỉ gọi khi container THẬT SỰ rỗng
 *  (lấy hết được) — còn đồ nhưng nặng túi không lấy nổi thì không
 *  dọn. Không stamp ngày, không đổi timer hồi 7 ngày (stamp đã làm
 *  ở hàm lấy). Cất đồ vào không gọi hàm này. Gọi 2 lần cũng an toàn
 *  (xác đã dọn / thùng đã mở thì guard chặn). */
function cleanupEmptiedContainer(target: { key: string; bIdx?: number; fIdx?: number }): void {
  containerLootCache.delete(target.key);
  if (target.bIdx !== undefined && target.fIdx !== undefined) {
    interiorMgr.markFurnitureSearched(target.bIdx, target.fIdx);
  }
  // loop5-supplydrop: thùng đã lấy hết đồ thì hết hẳn — đánh dấu
  // đã mở (không hồi), tắt cột khói + dấu map, lưu save.
  const dropMatch = /^supplydrop:(\d+)$/.exec(target.key);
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
  const corpseMatch = /^corpse:(\d+)$/.exec(target.key);
  if (corpseMatch) {
    const ci = corpses.findIndex((c) => c.id === Number(corpseMatch[1]));
    if (ci >= 0) {
      corpses.splice(ci, 1);
      refreshCorpseVisuals();
      showToast('🧟 Đã lục hết xác — xác được dọn đi.');
      syncHud(); saveGame(true);
    }
  }
}

function takeLootItemFrom(target: { key: string; bIdx?: number; fIdx?: number }, idx: number): boolean {
  const items = containerLootCache.get(target.key);
  const it = items?.[idx];
  if (!it || !addItem(it.id, it.qty)) return false;
  items!.splice(idx, 1);
  // feat-carparts: phụ tùng lục được có độ bền 75% trong sổ
  // (lắp vào ở 75% — xem carparts3d.ts).
  if (isCarPartItem(it.id)) for (let i = 0; i < it.qty; i++) ledgerPush(carPartConds, it.id, CARPARTS3D.lootInstallCond);
  // loop5-lootrespawn: "looted" = took >= 1 item (2D GĐ13) —
  // every take re-starts the 7-day refill timer from today.
  stampContainerLooted(lootedContainers, target.key, state.day);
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
  // UI đợt 2: lấy món cuối cùng thì dọn container như mở bằng [E]
  // (đánh dấu tủ đã lục / dọn xác / mở thùng) — addItem chặn khi
  // quá tải nên tới đây là lấy được thật, không dọn oan.
  if (items!.length === 0) cleanupEmptiedContainer(target);
  completeTut(1);
  playLootChime();
  return true;
}

/** UI đợt 1 — lấy tất cả những gì nhét vừa túi từ container (dùng
 *  chung cho nút "Lấy tất cả" của modal loot và pane phải [I]).
 *  Trả { took, remaining }. Không tự render/đóng modal. */
function takeAllLootFrom(target: { key: string; bIdx?: number; fIdx?: number }): { took: number; remaining: number } {
  const items = containerLootCache.get(target.key) ?? [];
  let took = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    // UI đợt 5 — favorite: món đã star thì "Lấy tất cả" bỏ qua,
    // ở lại trong container (kiểu Zomboid: đồ favorite không bị
    // loot-all cuốn đi; muốn lấy thì bấm Lấy từng món).
    if (favoriteIds.has(items[i].id)) continue;
    if (addItem(items[i].id, items[i].qty)) { items.splice(i, 1); took++; }
  }
  // loop5-lootrespawn: taking >= 1 item counts as looting (2D GĐ13)
  // and re-starts the 7-day refill timer from today.
  if (took > 0) stampContainerLooted(lootedContainers, target.key, state.day);
  if (took > 0) saveGame(true); // loop11-lootdupe: lưu ngay sau khi lấy (xem renderLootModal)
  // UI đợt 2: lấy hết được thì dọn container như mở bằng [E] — còn
  // đồ nhưng nặng túi không lấy nổi thì items vẫn còn nên không dọn.
  if (took > 0 && items.length === 0) cleanupEmptiedContainer(target);
  // Tutorial step 2 only completes when something was actually taken —
  // pressing "take all" on an already-empty container is not looting.
  if (took > 0) completeTut(1);
  playLootChime();
  return { took, remaining: items.length };
}

/** UI đợt 1 — cất món từ túi vào container đang mở ở pane phải
 *  (ngược chiều "Lấy"): trừ khỏi túi, gộp stack vào cache của tủ.
 *  KHÔNG đánh dấu đã lục / không roll lại — tủ chỉ chứa đúng đồ đã
 *  cất. Nhà cháy rụi thì cấm cất (mở lại [E] là tro, đồ sẽ mất).
 *  UI đợt 5: thêm `qty` (mặc định 1 như cũ — nút ◀ Cất + double-
 *  click giữ nguyên; menu chuột phải gọi với một nửa / tất cả). */
function storeItemIntoContainer(id: string, qty = 1): boolean {
  if (!invLootTarget) return false;
  if (invLootTarget.bIdx !== undefined && isHouseBurnt(houseFires, state.zoneSlug, invLootTarget.bIdx)) {
    showToast('🔥 Nhà đã cháy rụi — không cất đồ vào tủ tro được.');
    return false;
  }
  // UI đợt 2: xác đã dọn / thùng đã mở thì không còn chỗ cất — cất
  // vào sẽ làm đồ mồ côi trong cache (không còn [E] nào mở lại
  // được). Tủ trong nhà luôn tồn tại nên vẫn cất được, kể cả tủ
  // vừa lục hết (đồ cất vào hiện lại khi mở, stamp 7 ngày giữ nguyên).
  const corpseMatch = /^corpse:(\d+)$/.exec(invLootTarget.key);
  if (corpseMatch && !corpses.some((c) => c.id === Number(corpseMatch[1]))) {
    showToast('🧟 Xác đã được dọn đi — không cất đồ vào được.');
    return false;
  }
  const dropMatch = /^supplydrop:(\d+)$/.exec(invLootTarget.key);
  if (dropMatch) {
    const crate = supplyDrops.find((c) => c.id === Number(dropMatch[1]));
    if (!crate || crate.opened) {
      showToast('📦 Thùng tiếp tế đã mở hết — không cất đồ vào được.');
      return false;
    }
  }
  // UI đợt 7 — giới hạn cân container kiểu Zomboid (containercap3d):
  // tủ có sức chứa theo loại; cất quá thì chỉ cất vừa chỗ còn trống,
  // hết chỗ thì chặn + toast báo rõ còn bao nhiêu kg trống. Đồ đã ở
  // trong tủ từ save cũ (trước đây không giới hạn, có thể quá tải)
  // vẫn đọc được — chỉ chặn cất thêm, không xóa đồ người chơi.
  const capItems = containerLootCache.get(invLootTarget.key) ?? [];
  const fitting = containerFittingQty(invLootTarget.lootKind, capItems, (id) => ITEMS[id]?.weight ?? 0, id, qty);
  if (fitting <= 0) {
    const cap = containerCapacityKg(invLootTarget.lootKind);
    const curW = containerWeight(capItems, (id) => ITEMS[id]?.weight ?? 0);
    const label = FURN_LABEL_VI[invLootTarget.lootKind] ?? invLootTarget.title;
    showToast(`📦 ${label} đã đầy (${curW.toFixed(1)} / ${cap} kg) — không cất thêm được.`);
    return false;
  }
  if (fitting < qty) {
    const label = FURN_LABEL_VI[invLootTarget.lootKind] ?? invLootTarget.title;
    showToast(`📦 ${label} chỉ còn chỗ cho ${fitting}/${qty} × ${ITEMS[id]?.name ?? id} — tủ đã đầy.`);
    qty = fitting;
  }
  if (!removeItem(id, qty)) return false;
  const items = containerLootCache.get(invLootTarget.key) ?? [];
  const ex = items.find((x) => x.id === id);
  if (ex) ex.qty += qty;
  else items.push({ id, qty });
  containerLootCache.set(invLootTarget.key, items);
  saveGame(true);
  return true;
}

/** UI đợt 5 — lấy N cái từ 1 stack trong container (menu chuột
 *  phải: Lấy 1 / Lấy một nửa; Lấy tất cả = takeLootItemFrom cả
 *  stack). Đúng luật cũ: addItem chặn khi quá tải, phụ tùng vào sổ
 *  75%, lấy >= 1 món là đánh dấu đã lục + lưu ngay. Trả true nếu
 *  lấy được. Không tự render — caller render lại modal của mình. */
function takeLootItemQtyFrom(target: { key: string; bIdx?: number; fIdx?: number }, idx: number, qty: number): boolean {
  const items = containerLootCache.get(target.key);
  const it = items?.[idx];
  if (!it || qty <= 0) return false;
  if (qty >= it.qty) return takeLootItemFrom(target, idx);
  if (!addItem(it.id, qty)) return false;
  it.qty -= qty;
  if (isCarPartItem(it.id)) for (let i = 0; i < qty; i++) ledgerPush(carPartConds, it.id, CARPARTS3D.lootInstallCond);
  stampContainerLooted(lootedContainers, target.key, state.day);
  saveGame(true);
  if (isHumidSeasonDay(state.day)) noteAcquired3D(cookingSpoil, it.id, state.day - 1);
  completeTut(1);
  playLootChime();
  return true;
}

/** UI đợt 1 — "Lấy tất cả" từ pane phải của [I] (nút + phím [E]):
 *  lấy hết những gì vừa túi, render lại modal, tủ trống thì báo rõ. */
function takeAllFromInvPane(): void {
  if (!invLootTarget) return;
  const { took, remaining } = takeAllLootFrom(invLootTarget);
  renderInventoryModal(); syncHud();
  // loop10-feedback (b): bấm "Lấy tất cả" trên tủ trống phải có
  // phản hồi rõ bằng tên tủ thật — trước đây im lặng đóng modal.
  if (took === 0 && remaining === 0) {
    const label = FURN_LABEL_VI[invLootTarget.lootKind] ?? invLootTarget.title;
    showToast(`${label} trống, không có gì để lấy.`);
  }
}

function renderLootModal(): void {
  if (!activeLootTarget) return;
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
  // UI đợt 7 — modal loot hiện dùng/tổng cân như pane [I] (cùng số,
  // cùng container): tủ quá tải từ save cũ vẫn hiện rõ.
  const lootCap = containerCapacityKg(activeLootTarget.lootKind);
  const lootW = items.reduce((s, st) => s + (ITEMS[st.id]?.weight ?? 0) * st.qty, 0);
  document.getElementById('loot-sub')!.textContent = `${items.length} món · ${lootW.toFixed(1)} / ${lootCap} kg${lootW > lootCap + 0.01 ? ' (quá tải)' : ''}`;
  const list = document.getElementById('loot-list')!;
  renderLootTabs();
  renderLootSort();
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
    // UI đợt 2: dọn container đã rỗng — hàm chung với đường lấy qua
    // pane phải [I] (takeLootItemFrom/takeAllLootFrom cũng gọi).
    cleanupEmptiedContainer(activeLootTarget);
    return;
  }
  // UI đợt 5 — modal loot thống nhất với pane [I]: lọc theo tìm kiếm
  // + tab nhóm (inv2Match), hiện cân nặng từng món + món hỏng như
  // pane phải; idx gốc giữ nguyên để Lấy đúng món trong cache tủ.
  const shown = items.map((st, idx) => ({ st, idx })).filter(({ st }) => inv2Match(st.id, lootFilter));
  // UI đợt 10 — sort modal loot [E] như pane phải [I]: sort chỉ đổi
  // cách hiển thị, idx gốc giữ nguyên để Lấy đúng món trong cache tủ.
  shown.sort((a, b) => invSort.loot === 'added' ? a.idx - b.idx : compareInvStacks(a.st, b.st, invSort.loot, ITEMS));
  if (shown.length === 0) {
    list.innerHTML = '<div style="color:#8fa0b0;font-size:12.5px;padding:12px 0;">Không món nào khớp bộ lọc.</div>';
    return;
  }
  list.innerHTML = shown.map(({ st, idx }) => {
    const d = ITEMS[st.id];
    const spoil = spoilSuffix3D(st.id, cookingSpoil[st.id], state.day);
    return `<div class="inv-row${spoil ? ' inv2-spoiled' : ''}" data-row-idx="${idx}" data-itemtip="${st.id}" data-tipqty="${st.qty}"><div><b>${d.name} ×${st.qty}${spoil ? ` <span style="color:#ffb86b">${spoil}</span>` : ''}</b><small>${d.desc} · ${(d.weight * st.qty).toFixed(1)} kg</small></div><button class="sm-btn ok" data-take="${idx}">Lấy</button></div>`;
  }).join('');
  list.querySelectorAll('button[data-take]').forEach((b) => {
    b.addEventListener('click', (e) => {
      const idx = Number(b.getAttribute('data-take'));
      if (!activeLootTarget) return;
      const st = containerLootCache.get(activeLootTarget.key)?.[idx];
      if (!st) return;
      // UI đợt 17 — stack >= 2 thì hỏi số lượng (tái dùng popup
      // dragqty), stack 1 cái thì lấy luôn như cũ.
      if (dragNeedsQtyChoice(st.qty)) {
        openLootQtyPopup('loot', idx, st.id, ITEMS[st.id]?.name ?? st.id, st.qty, '📥 Lấy từ tủ', (e as MouseEvent).clientX, (e as MouseEvent).clientY);
      } else if (takeLootItemFrom(activeLootTarget, idx)) {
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

/** UI đợt 13 — tìm kiếm + sắp xếp modal barter NPC: mỗi phía (túi
 *  của bạn / đồ NPC) có ô tìm kiếm + dropdown Sắp xếp riêng, tái
 *  dùng INV_SORTS + comparator của loot đợt 10 và inv2Match (tìm
 *  theo tên/id, không phân biệt hoa thường) — cùng mẫu trader đợt
 *  12. Nhớ theo phiên, không lưu save, không bump v5. */
const barterSort: { player: InvSortId; npc: InvSortId } = { player: 'added', npc: 'added' };
const barterFilter: { player: Inv2Filter; npc: Inv2Filter } = {
  player: { q: '', cat: 'all' },
  npc: { q: '', cat: 'all' },
};
/** Đồng bộ dropdown Sắp xếp 1 phía của modal barter — cùng mẫu
 *  renderTraderSort (option nạp 1 lần; select nằm ngoài list render
 *  lại nên không mất focus/selection). */
function renderBarterSort(side: 'player' | 'npc'): void {
  const sel = document.getElementById(side === 'player' ? 'barter-sort-player' : 'barter-sort-npc') as HTMLSelectElement | null;
  if (!sel) return; // HTML cũ lệch cache thì chỉ mất sort, không throw
  if (sel.options.length === 0) {
    sel.innerHTML = INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    sel.addEventListener('change', () => { barterSort[side] = sel.value as InvSortId; renderBarterModal(); });
  }
  sel.value = barterSort[side];
}

function renderBarterModal(): void {
  const ni = activeBarterNpc;
  const n = worldMgr.npcs[ni];
  const bs = npcBarter[ni];
  if (!n || !bs) return;
  document.getElementById('barter-title')!.textContent = `🤝 Trao đổi với ${n.name}`;
  const rep = repTierForTrust(bs.trust);
  const trustNote = bs.trust >= BARTER3D.rareUnlockTrust
    ? 'Tin cậy cao — đã mở khóa đồ hiếm!'
    : `Tin cậy ${bs.trust}/100 (đạt ${BARTER3D.rareUnlockTrust} mở khóa đồ hiếm) · Đổi thành công +${BARTER3D.trustGainPerTrade} tin cậy`;
  document.getElementById('barter-sub')!.textContent =
    `Danh tiếng: ${rep.label} (Tin cậy ${bs.trust}/100) · ${rep.hint} ${trustNote} · Ép giá quá 20% đủ ${BARTER3D.unfairAttemptsToRefuse} lần: NPC từ chối đổi tới hết ngày mai (đã ép ${bs.unfairAttempts}/${BARTER3D.unfairAttemptsToRefuse}).`;
  const rowHtml = (st: { id: string; qty: number }, sel: Map<string, number>, side: 'player' | 'npc'): string => {
    const d = ITEMS[st.id];
    if (!d) return '';
    const picked = sel.get(st.id) ?? 0;
    return `<div class="inv-row" data-itemtip="${st.id}" data-tipqty="${st.qty}"><div><b>${d.name} ×${st.qty}</b><small>${d.desc} · Giá ${barterValueOf(st.id)}/cái · ${(d.weight * st.qty).toFixed(1)} kg</small></div>` +
      `<div class="inv-acts"><button class="sm-btn" data-barter-minus="${side}:${st.id}" ${picked <= 0 ? 'disabled' : ''}>−</button>` +
      `<span style="min-width:22px;text-align:center;color:#f7d37a;"><b>${picked}</b></span>` +
      `<button class="sm-btn ok" data-barter-plus="${side}:${st.id}" ${picked >= st.qty ? 'disabled' : ''}>+</button></div></div>`;
  };
  // UI đợt 13 — tìm kiếm + sắp xếp 2 phía (cùng mẫu trader đợt 12):
  // lọc bằng inv2Match rồi sort bằng compareInvStacks; filter trả
  // mảng mới nên sort không động inv.stacks / bs.stock gốc; Thứ tự
  // nhặt giữ nguyên thứ tự túi / roll kho NPC.
  renderBarterSort('player');
  renderBarterSort('npc');
  const playerShown = inv.stacks.filter((st) => ITEMS[st.id] && inv2Match(st.id, barterFilter.player));
  if (barterSort.player !== 'added') playerShown.sort((a, b) => compareInvStacks(a, b, barterSort.player, ITEMS));
  const npcShown = bs.stock.filter((st) => ITEMS[st.id] && inv2Match(st.id, barterFilter.npc));
  if (barterSort.npc !== 'added') npcShown.sort((a, b) => compareInvStacks(a, b, barterSort.npc, ITEMS));
  document.getElementById('barter-player-list')!.innerHTML =
    playerShown.length === 0
      ? (barterFilter.player.q.trim()
        ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Không món nào khớp “${barterFilter.player.q.trim()}” — thử từ khác.</div>`
        : '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Túi của bạn đang trống.</div>')
      : playerShown.map((st) => rowHtml(st, barterSelPlayer, 'player')).join('');
  document.getElementById('barter-npc-list')!.innerHTML =
    npcShown.length === 0
      ? (barterFilter.npc.q.trim()
        ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Không món nào khớp “${barterFilter.npc.q.trim()}” — thử từ khác.</div>`
        : '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">NPC đã hết đồ để đổi.</div>')
      : npcShown.map((st) => rowHtml(st, barterSelNpc, 'npc')).join('');
  const playerOffer = barterSelStacks(barterSelPlayer);
  const npcOffer = barterSelStacks(barterSelNpc);
  // Danh tiếng: đồ NPC nhân hệ số theo bậc (Thân thiết ×1.15).
  const repFactor = repPriceFactor(bs.trust);
  const v = barterVerdict(playerOffer, npcOffer, barterValueOf, repFactor);
  const verdictEl = document.getElementById('barter-verdict')!;
  if (playerOffer.length === 0 || npcOffer.length === 0) {
    verdictEl.textContent = 'Chọn đồ ở cả 2 bên để trao đổi.';
    verdictEl.style.color = '#9eb0c0';
  } else if (v.ok) {
    verdictEl.textContent = `✅ Ngang giá! Bạn đưa ${v.playerValue} ⇄ NPC đưa ${v.npcValue} (chênh ${Math.round(v.diffRatio * 100)}% ≤ ${Math.round(v.allowedDiff * 100)}%${repFactor !== 1 ? ` — nhờ danh tiếng ${rep.label}` : ''}) — bấm Trao đổi.`;
    verdictEl.style.color = '#7ef2a6';
  } else {
    verdictEl.textContent = `⚠️ Chênh giá ${Math.round(v.diffRatio * 100)}% (bạn ${v.playerValue} ⇄ NPC ${v.npcValue}) — NPC chỉ đổi khi chênh ≤ ${Math.round(v.allowedDiff * 100)}%${repFactor !== 1 ? ` (đã nới nhờ danh tiếng ${rep.label})` : ''}. Ép giá đủ ${BARTER3D.unfairAttemptsToRefuse} lần sẽ bị từ chối 1 ngày!`;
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
  const r = executeBarter3D(inv.stacks, bs, playerOffer, npcOffer, state.day, barterValueOf, repPriceFactor(bs.trust));
  if (!r.ok) {
    if (r.reason === 'refused') {
      showToast(`😤 ${n.name} vẫn đang từ chối đổi đồ — quay lại ngày ${bs.refusedUntilDay + 1}.`);
    } else if (r.reason === 'hostile') {
      showToast(`😠 ${n.name} coi bạn là kẻ thù — không đời nào đổi đồ. Làm nhiệm vụ radio giúp người khác để lấy lại lòng tin.`);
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
  showToast(`🤝 Đổi xong với ${n.name}! Tin cậy +${BARTER3D.trustGainPerTrade}${r.generous ? ` +${REP3D.generousBonus} hào phóng` : ''} (giờ ${bs.trust}/100 · ${repTierForTrust(bs.trust).label}).`);
  barterSelPlayer = new Map();
  barterSelNpc = new Map();
  renderBarterModal();
  syncHud();
  saveGame(true);
}

/** UI đợt 6 — bộ phận đang chọn trong panel [H] ('all' = xem tất cả
 *  vết thương). Reset về 'all' mỗi lần MỞ modal (không reset khi
 *  render lại sau bấm nút chữa, để bộ lọc không mất giữa chừng). */
let healthSelectedPart: HealthPartSelection = 'all';
function openHealthModal(): void {
  if (modalHealth.style.display !== 'flex') healthSelectedPart = 'all';
  toggleModal(modalHealth, renderHealthModal);
}

function renderHealthModal(): void {
  // UI đợt 1 — health panel kiểu Zomboid: sơ đồ cơ thể 6 bộ phận +
  // 7 thanh trạng thái + danh sách vết thương (nút chữa vẫn dùng
  // đúng logic medical3d.ts cũ, không viết lại).
  const worst = worstSeverity(med3d.wounds);
  const kx = knoxLine(med3d);
  document.getElementById('health-sub')!.textContent = med3d.wounds.length === 0 && !med3d.knox
    ? 'Khỏe mạnh — không có vết thương nào.'
    : `Tình trạng: ${PART_SEVERITY_LABEL[worst]}${kx ? ` · ☣️ Knox: ${KNOX_STAGE_NAME[knoxStage(med3d)]}` : ''} · Máu: ${Math.ceil(state.hp)}/${state.maxHp}`;
  const body = document.getElementById('health-body')!;
  // Sơ đồ cơ thể: mỗi bộ phận tô màu theo mức nặng nhất của nó;
  // Đầu không có vết thương trong game (luôn xanh) — ghi rõ dưới tên.
  const partHtml = (id: HealthPartId): string => {
    const def = HEALTH_BODY_PARTS.find((p) => p.id === id)!;
    const sev = partSeverity(med3d.wounds, def.woundPart);
    const count = def.woundPart ? med3d.wounds.filter((w) => woundPartOf(w) === def.woundPart).length : 0;
    const wornId = def.clothingSlot ? clothingWorn[def.clothingSlot]?.id : undefined;
    const wornName = wornId ? (ITEMS[wornId]?.name ?? wornId) : '';
    const shapeCls = id === 'head' ? ' hp-head' : (id === 'legL' || id === 'legR') ? ' hp-leg' : (id === 'torso' ? ' hp-torso' : '');
    // UI đợt 6 — ô đang chọn sáng viền vàng (bấm lại để về Tất cả).
    const selCls = healthSelectedPart === id ? ' hp-selected' : '';
    return `<div class="hp-part ${PART_SEVERITY_CLASS[sev]}${shapeCls}${selCls}" data-hp-part="${id}">`
      + `<div class="hp-name">${def.name}</div>`
      + `<div class="hp-cond">${PART_SEVERITY_LABEL[sev]}${count > 0 ? ` ×${count}` : ''}</div>`
      + `<div class="hp-worn">${wornName || (id === 'head' ? 'không có vết thương' : ' ')}</div></div>`;
  };
  const bars = healthBarDefs({
    hp: state.hp, maxHp: state.maxHp, food: state.food, water: state.water,
    fatigue: deep.fatigue, stamina: state.stamina, staminaMax: staminaMax(),
    tempC: deep.tempC,
  });
  const rows: string[] = [];
  rows.push(`<div class="hp-wrap"><div class="hp-diagram">`
    + `<div class="hp-row">${partHtml('head')}</div>`
    + `<div class="hp-row">${partHtml('armL')}${partHtml('torso')}${partHtml('armR')}</div>`
    + `<div class="hp-row">${partHtml('legL')}${partHtml('legR')}</div>`
    + `</div><div class="hp-bars"><div class="hp-section">Trạng thái cơ thể</div>`
    + bars.map((b) => `<div class="bar-row"><span class="bar-lbl">${b.label}</span><div class="bar-bg"><div class="bar-fill" style="width:${b.pct}%;background:${b.color}"></div></div><span class="bar-val">${b.valueText}</span></div>`).join('')
    + `</div></div>`);
  // UI đợt 6 — bấm bộ phận trên sơ đồ thì chỉ xem vết thương ở đó
  // (bấm lại / bấm "Tất cả" thì về danh sách đầy đủ như cũ); Đầu
  // không bao giờ có vết thương nên lọc ra danh sách trống.
  rows.push(`<div style="font-size:11px;color:#9eb0c0;margin-top:2px;">Bấm vào một bộ phận trên sơ đồ để chỉ xem vết thương ở đó.</div>`);
  const shownWounds = woundsForSelection(med3d.wounds, healthSelectedPart);
  const woundTitle = healthSelectedPart === 'all'
    ? `Vết thương (${med3d.wounds.length})`
    : `Vết thương — ${selectionLabel(healthSelectedPart)} (${shownWounds.length}/${med3d.wounds.length})`;
  rows.push(`<div class="hp-section" style="margin-top:12px;">${woundTitle}${healthSelectedPart === 'all' ? '' : ' <button class="sm-btn" data-hp-clear>Tất cả</button>'}</div>`);
  if (shownWounds.length === 0) {
    rows.push(`<div class="inv-row"><div><b>Vết thương</b><small>${healthSelectedPart === 'all' ? 'Không có vết thương nào — da lành lặn.' : `Không có vết thương ở ${selectionLabel(healthSelectedPart)}.`}</small></div></div>`);
  } else {
    for (const w of shownWounds) {
      const btn = !w.bandaged
        ? (countItem('bandage') > 0 ? `<button class="sm-btn ok" data-bandage-wound="${w.id}">Băng bó</button>` : '<button class="sm-btn" disabled>Hết băng</button>')
        : isBandageDirty(w)
          ? (countItem('bandage') > 0 ? `<button class="sm-btn ok" data-rebandage-wound="${w.id}">Thay băng bẩn</button>` : '<button class="sm-btn" disabled>Hết băng</button>')
          : '';
      // UI đợt 6 — khử trùng bằng bông cồn (lành nhanh ×1,5): chỉ hiện
      // khi vết chưa khử trùng VÀ túi còn cồn; hết cồn thì không hiện.
      const disBtn = canDisinfect(w, countItem('alcohol'))
        ? `<button class="sm-btn ok" data-disinfect-wound="${w.id}">🧴 Khử trùng</button>` : '';
      const unknownNote = woundPartUnknown(w) ? ' · vị trí không rõ → tính vào Thân' : '';
      rows.push(`<div class="inv-row"><div><b>${WOUND_NAME3D[w.type]} — ${BODY_PART_NAME3D[woundPartOf(w)]}</b><small>${woundSummary(w)}${unknownNote}</small></div>${btn}${disBtn}</div>`);
    }
  }
  // Nhiễm Knox: chỉ hiện khi đã nhiễm; ủ bệnh chưa có triệu chứng
  // nhưng panel sức khỏe vẫn chẩn đoán ra (để người chơi test được).
  const ks = knoxStage(med3d);
  if (med3d.knox) {
    const serumBtn = deep.serum > 0
      ? `<button class="sm-btn ok" id="hl-serum">💉 Tiêm huyết thanh (tốn 1/${deep.serum})</button>`
      : '<button class="sm-btn" disabled>Cần huyết thanh</button>';
    rows.push(`<div class="inv-row hp-knox"><div><b>☣️ Nhiễm Knox — ${KNOX_STAGE_NAME[ks]}</b><small>Còn ~${Math.round(knoxHoursLeft(med3d))} giờ trước khi chết. Kháng sinh chỉ làm chậm. Huyết thanh chữa khỏi nhưng tốn 1 liều đếm (thắng chậm lại).</small></div>${serumBtn}</div>`);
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
    if (w) { state.bleeding = isBleeding(med3d); addXp('firstAid', 25); showToast(`🩹 Đã băng ${WOUND_NAME3D[w.type]} — cầm máu`); }
    renderHealthModal(); syncHud();
  }));
  body.querySelectorAll('button[data-rebandage-wound]').forEach((b) => b.addEventListener('click', () => {
    if (countItem('bandage') <= 0) return showToast('Hết băng gạc!');
    removeItem('bandage', 1);
    const id = Number(b.getAttribute('data-rebandage-wound'));
    removeBandage(med3d, id);
    const w = bandageWound(med3d, id);
    if (w) { addXp('firstAid', 25); showToast('🩹 Đã thay băng bẩn bằng băng sạch'); }
    renderHealthModal(); syncHud();
  }));
  // UI đợt 6 — bấm ô bộ phận để lọc vết thương ở đó (bấm lại = về Tất cả).
  body.querySelectorAll('[data-hp-part]').forEach((el) => el.addEventListener('click', () => {
    healthSelectedPart = togglePartSelection(healthSelectedPart, el.getAttribute('data-hp-part') as HealthPartId);
    renderHealthModal();
  }));
  body.querySelector('[data-hp-clear]')?.addEventListener('click', () => {
    healthSelectedPart = 'all';
    renderHealthModal();
  });
  // UI đợt 6 — khử trùng vết thương bằng bông cồn (tốn 1 cồn, +15 XP
  // Y tế, lành nhanh ×1,5 nhờ cờ disinfected đã có trong medical3d).
  body.querySelectorAll('button[data-disinfect-wound]').forEach((b) => b.addEventListener('click', () => {
    if (countItem('alcohol') <= 0) return showToast('Hết bông cồn!');
    removeItem('alcohol', 1);
    const w = disinfectWound(med3d, Number(b.getAttribute('data-disinfect-wound')));
    if (w) { addXp('firstAid', 15); showToast(`🧴 Đã khử trùng ${WOUND_NAME3D[w.type]} (${BODY_PART_NAME3D[w.part]}) — lành nhanh ×1,5${hemoSelfTreatmentSpike()}`); }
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

/** UI đợt 4 — nhật ký nhiệm vụ [J]: render lại mỗi lần mở (deadline
 *  + tiến độ tính từ state hiện tại). Trạng thái màu như moodles:
 *  xanh đang làm, vàng sắp hết hạn, đỏ quá hạn, xám đã xong/chờ. */
/** UI đợt 8 — toastlog: tab đang mở trong modal [J] (nhớ qua các lần mở). */
/** UI đợt 13 — lọc nhật ký [J] theo trạng thái (nhớ theo phiên, không lưu save). */
/** UI đợt 18 — lọc nhật ký đài theo loại + lọc tab Thông báo theo mức độ (nhớ theo phiên, không lưu save). */
let questFilter: QuestLogFilter = 'all';
let radioFilter: RadioLogFilter = 'all';
let toastFilter: ToastLogFilter = 'all';
let questTab: 'quests' | 'toasts' = 'quests';
function renderQuestModal(): void {
  const entries: QuestLogEntry[] = buildQuestLogEntries({
    day: state.day,
    hour: Math.floor(state.gameMinutes / 60),
    radio: quest,
    survivor: survivor,
    market: market,
    escape: escape,
    itemName: (id) => ITEMS[id]?.name ?? id,
    countItem: (id) => countItem(id),
  });
  const icon: Record<QuestLogEntry['kind'], string> = { radio: '📻', survivor: '🤝', market: '🛒', escape: '🚁' };
  const body = document.getElementById('quest-list')!;
  // UI đợt 13 — lọc nhật ký [J] theo trạng thái: hàng chip "Tất cả"
  // + 6 trạng thái kèm số lượng (đếm từ danh sách đầy đủ, không phải
  // danh sách đã lọc); bấm chip thì chỉ hiện mục có status đó.
  const shown = filterQuestLogEntries(entries, questFilter);
  const filterEl = document.getElementById('quest-filter')!;
  filterEl.innerHTML = QUEST_FILTER_ORDER.map((f) => {
    const n = f === 'all' ? entries.length : entries.filter((e) => e.status === f).length;
    return `<button class="sm-btn quest-chip${questFilter === f ? ' active' : ''}" data-quest-filter="${f}">${QUEST_FILTER_LABEL[f]} (${n})</button>`;
  }).join('');
  filterEl.querySelectorAll('button[data-quest-filter]').forEach((b) => b.addEventListener('click', () => {
    questFilter = b.getAttribute('data-quest-filter')! as QuestLogFilter;
    renderQuestModal();
  }));
  document.getElementById('quest-sub')!.textContent = entries.length === 0
    ? 'Chưa có nhiệm vụ nào.'
    : questFilter === 'all'
      ? `${entries.length} nhiệm vụ · Ngày ${state.day} — quá hạn tô đỏ, sắp hết hạn tô vàng.`
      : `${shown.length}/${entries.length} nhiệm vụ · ${QUEST_FILTER_LABEL[questFilter]} · Ngày ${state.day}.`;
  body.innerHTML = entries.length === 0
    ? '<div class="inv-row"><div><b>Chưa có nhiệm vụ nào</b><small>Nghe đài để nhận nhiệm vụ cứu trợ, hoặc chờ chiến dịch thoát kích hoạt ngày 5.</small></div></div>'
    : shown.length === 0
      ? '<div class="inv-row"><div><b>Không có nhiệm vụ nào ở trạng thái này</b><small>Chọn chip "Tất cả" để xem lại toàn bộ nhật ký.</small></div></div>'
      : shown.map((e) => `<div class="inv-row quest-row"><div><b>${icon[e.kind]} ${e.title}</b><small>${e.giver} · ${e.place}</small><small>${e.task}</small>${e.progress ? `<small>${e.progress}</small>` : ''}<small>${e.deadlineText}</small></div><span class="quest-status ${QUEST_STATUS_CLASS[e.status]}">${QUEST_STATUS_LABEL[e.status]} — ${e.statusText}</span></div>`).join('');
  // UI đợt 8 — toastlog: tab "Thông báo" trong cùng modal [J] (không
  // thêm phím tắt mới): nhật ký ~30 mục gần nhất, mới nhất lên đầu,
  // mỗi mục có timestamp ngày/giờ game + mức độ.
  const toastBody = document.getElementById('toastlog-list')!;
  document.getElementById('toastlog-count')!.textContent = toastLog.length > 0 ? ` (${toastLog.length})` : '';
  // UI đợt 18 — lọc tab Thông báo theo mức độ: hàng chip riêng
  // (Tất cả + 3 mức kèm số lượng), chỉ hiện ở tab Thông báo; tái
  // dùng mẫu chip tab Nhiệm vụ. Nhớ theo phiên, không lưu save.
  const toastFilterEl = document.getElementById('toastlog-filter')!;
  toastFilterEl.innerHTML = TOAST_FILTER_ORDER.map((f) => {
    const n = f === 'all' ? toastLog.length : toastLog.filter((t) => t.level === f).length;
    return `<button class="sm-btn quest-chip${toastFilter === f ? ' active' : ''}" data-toast-filter="${f}">${f === 'all' ? 'Tất cả' : TOAST_LEVEL_LABEL[f]} (${n})</button>`;
  }).join('');
  toastFilterEl.querySelectorAll('button[data-toast-filter]').forEach((b) => b.addEventListener('click', () => {
    toastFilter = b.getAttribute('data-toast-filter')! as ToastLogFilter;
    renderQuestModal();
  }));
  const shownToasts = filterToastLogEntries(toastLog, toastFilter);
  toastBody.innerHTML = toastLog.length === 0
    ? '<div class="inv-row"><div><b>Chưa có thông báo nào</b><small>Thông báo trong phiên chơi này sẽ hiện ở đây, mới nhất lên đầu.</small></div></div>'
    : shownToasts.length === 0
      ? '<div class="inv-row"><div><b>Không có thông báo nào ở mức độ này</b><small>Chọn chip "Tất cả" để xem lại toàn bộ thông báo.</small></div></div>'
      : [...shownToasts].reverse().map((t) => `<div class="inv-row toastlog-row"><div><b>${t.msg}</b><small>${formatToastLogStamp(t.day, t.hour, t.minute)}</small></div><span class="toastlog-level ${TOAST_LEVEL_CLASS[t.level]}">${TOAST_LEVEL_LABEL[t.level]}</span></div>`).join('');
  document.getElementById('quest-list')!.style.display = questTab === 'quests' ? '' : 'none';
  filterEl.style.display = questTab === 'quests' ? '' : 'none';
  toastFilterEl.style.display = questTab === 'toasts' ? '' : 'none';
  toastBody.style.display = questTab === 'toasts' ? '' : 'none';
  document.getElementById('quest-tab-quests')!.classList.toggle('active', questTab === 'quests');
  document.getElementById('quest-tab-toasts')!.classList.toggle('active', questTab === 'toasts');
}
function openQuestModal(): void { toggleModal(modalQuest, renderQuestModal); }
// UI đợt 5 — panel nhân vật kiểu Zomboid: mô tả ngắn từng kỹ năng
// (theo hiệu ứng thật trong code — không bịa chỉ số ngoài game).
const SKILL_DESCS: Record<SkillKey, string> = {
  melee: 'Sát thương cận chiến: vung vũ khí mạnh hơn, đánh trúng nhiều hơn.',
  aiming: 'Độ chính xác khi bắn súng: ngắm vững hơn ở xa.',
  crafting: 'Mở công thức chế tạo cần cấp cao, chế nhanh hơn.',
  medical: 'Dùng thuốc/kháng sinh hiệu quả hơn, vết thương lành nhanh hơn.',
  survival: 'Hái lượm tìm được nhiều hơn, đặt bẫy dính hơn.',
  mechanics: 'Sửa xe, tháo/lắp phụ tùng, vận hành máy phát.',
  strength: 'Sức chứa túi lớn hơn, đánh cận chiến mạnh hơn.',
  fitness: 'Chạy lâu hơn, ít tụt thể lực khi vận động.',
  reloading: 'Nạp đạn nhanh hơn: −5% thời gian nạp mỗi cấp.',
  // Đợt 16 — 8 kỹ năng tách theo vanilla B41 (xem survival3d.ts).
  carpentry: 'Đóng ván chắn cửa, dựng tường, chế đồ gỗ cần cấp cao.',
  cooking: 'Nấu ăn ngon hơn, mở món nấu cần cấp cao.',
  farming: 'Trồng trọt lớn nhanh hơn, thu hoạch nhiều hơn.',
  fishing: 'Câu cá cắn câu nhanh hơn, câu được cá to hơn.',
  firstAid: 'Băng bó hồi nhiều máu hơn, khử trùng nhanh lành hơn.',
  sneaking: 'Lén lút khó bị zombie phát hiện hơn.',
  sprinting: 'Chạy nhanh hơn, ít tụt thể lực khi chạy.',
  lightfooted: 'Bước chân êm hơn, zombie khó nghe thấy hơn.',
};

function renderSkillsModal(): void {
  document.getElementById('skills-sub')!.textContent = `${state.charName} · Mệt mỏi: ${Math.round(deep.fatigue)}% · Huyết thanh Knox-26: ${deep.serum}/3`;
  // UI đợt 5 — section nhân vật trên cùng: nghề + trait đã chọn
  // (đọc từ state, dữ liệu đã có từ lúc tạo nhân vật).
  const occ = OCCUPATIONS.find((o) => o.id === state.occupation) ?? OCCUPATIONS[0];
  const traitHtml = state.traits.length === 0
    ? '<div style="color:#9eb0c0;font-size:12px;">Không có đặc điểm.</div>'
    : state.traits.map((tid) => {
      const t = TRAITS.find((x) => x.id === tid);
      if (!t) return '';
      const good = t.cost < 0;
      return `<div style="font-size:12px;line-height:1.5;"><b style="color:${good ? '#7ef2a6' : '#ff8a80'};">${t.name} (${good ? 'tốt' : 'xấu'} · ${t.cost > 0 ? '+' : ''}${t.cost} điểm)</b> <span style="color:#c4d0dc;">— ${t.desc}</span></div>`;
    }).join('');
  document.getElementById('skills-char')!.innerHTML =
    `<div style="font-size:13px;line-height:1.5;margin-bottom:6px;">👤 Nghề: <b style="color:#f7d37a;">${occ.name}</b> <span style="color:#c4d0dc;">— ${occ.desc}</span></div>` +
    `<div style="font-size:12px;color:#9eb0c0;margin-bottom:4px;">Đặc điểm:</div>` + traitHtml +
    // Đợt 17 — calories: cân nặng + calo hôm nay trong panel [K].
    `<div style="font-size:13px;line-height:1.5;margin-top:4px;">⚖️ Cân nặng: <b>${calorieSave.weightKg.toFixed(1)} kg</b> — ${weightStatusText(calorieSave.weightKg)} · đã ăn ${Math.round(calorieSave.calEatenToday)} kcal hôm nay (cần ~${dailyNeedKcal(calorieSave.weightKg)} kcal/ngày)</div>`;
  // UI đợt 11 — bảng "Đồ đang mặc" trong panel [K]: đủ 4 slot, tên món
  // + độ bền + nút Tháo/Vá; Vá chỉ hiện khi hao độ bền và túi có
  // Vải + Chỉ (đúng luật repairClothing). Tháo/Vá gọi đúng hàm đã
  // có rồi render lại bảng (mở [K] lại cũng render lại từ đầu).
  // Đợt 20: vẽ TRƯỚC danh sách kỹ năng để bảng nằm trên nếp gấp.
  const wornEl = document.getElementById('skills-worn')!;
  const wornRows = wornPanelRows(clothingWorn, countItem('cloth') >= 1, countItem('thread') >= 1);
  wornEl.innerHTML = `<div style="font-size:13px;font-weight:700;color:#f7d37a;margin:2px 0 6px;">👕 Đồ đang mặc</div>` +
    wornRows.map((r) => {
      const name = r.id ? ITEMS[r.id].name : '—';
      const dur = r.id
        ? `<span style="color:${r.durability >= r.durabilityMax ? '#7ef2a6' : '#ffb86b'};font-family:ui-monospace,monospace;">${r.durability}/${r.durabilityMax}</span>`
        : '<span style="color:#9eb0c0;">—</span>';
      const unwearBtn = r.id ? `<button class="sm-btn" data-worn-unwear="${r.id}">Tháo</button>` : '';
      const repairBtn = r.canRepair ? `<button class="sm-btn ok" data-worn-repair="${r.slot}">Vá (+35)</button>` : '';
      return `<div class="worn-row"><span class="worn-slot">${CLOTHING_SLOT_NAME[r.slot]}</span><span class="worn-name${r.id ? '' : ' worn-empty'}">${name}</span>${dur}${unwearBtn}${repairBtn}</div>`;
    }).join('');
  wornEl.querySelectorAll('button[data-worn-unwear]').forEach((b) => b.addEventListener('click', () => {
    toggleClothing(b.getAttribute('data-worn-unwear')!);
    renderSkillsModal();
  }));
  wornEl.querySelectorAll('button[data-worn-repair]').forEach((b) => b.addEventListener('click', () => {
    repairClothing(b.getAttribute('data-worn-repair')! as ClothingSlot);
    renderSkillsModal();
  }));
  document.getElementById('skills-list')!.innerHTML = (Object.keys(deep.skills) as SkillKey[]).map((k) => {
    const s = deep.skills[k];
    const need = xpForNextLevel(s.level);
    const pct = s.level >= 10 ? 100 : Math.min(100, Math.round((s.xp / need) * 100));
    const xpText = s.level >= 10 ? 'MAX' : `${Math.round(s.xp)}/${need} XP`;
    return `<div class="skill-row"><span class="skill-name">${s.name}</span><span class="skill-lv">Lv.${s.level}</span><div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:#f7d37a"></div></div><span class="skill-xp">${xpText}</span></div>` +
      `<div class="skill-desc">${SKILL_DESCS[k]}</div>`;
  }).join('');
}

/** loop2-radio: nhật ký phát sóng đài Knox — bản tin mới nhất lên
 *  đầu, kèm trạng thái radio / pin hiện tại. */
function renderRadioModal(): void {
  // UI đợt 10 — onboarding: lần đầu mở radio.
  showOnboardHint('radio');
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
  // UI đợt 18 — lọc nhật ký đài theo loại: hàng chip "Tất cả" + 12
  // loại kèm số lượng (đếm từ log đầy đủ, không phải danh sách đã
  // lọc); bấm chip thì chỉ hiện bản tin loại đó, chip 0 mục thì hiện
  // dòng báo trống. Nhớ theo phiên, không lưu save.
  const shownRadio = filterRadioLogEntries(entries, radioFilter);
  const radioFilterEl = document.getElementById('radio-filter')!;
  radioFilterEl.innerHTML = RADIO_FILTER_ORDER.map((f) => {
    const n = f === 'all' ? radio.log.length : radio.log.filter((e) => e.kind === f).length;
    return `<button class="sm-btn quest-chip${radioFilter === f ? ' active' : ''}" data-radio-filter="${f}">${f === 'all' ? 'Tất cả' : RADIO_KIND_LABEL[f]} (${n})</button>`;
  }).join('');
  radioFilterEl.querySelectorAll('button[data-radio-filter]').forEach((b) => b.addEventListener('click', () => {
    radioFilter = b.getAttribute('data-radio-filter')! as RadioLogFilter;
    renderRadioModal();
  }));
  list.innerHTML = entries.length === 0
    ? '<div style="color:#9eb0c0;font-size:12.5px;">Chưa nghe được bản tin nào. Bật radio và chờ tới mốc 6 giờ tiếp theo.</div>'
    : shownRadio.length === 0
      ? '<div style="color:#9eb0c0;font-size:12.5px;">Không có bản tin nào ở loại này — chọn chip "Tất cả" để xem lại toàn bộ nhật ký.</div>'
      : shownRadio.map((e) => `<div class="radio-log-row" style="margin-bottom:10px;font-size:12.5px;line-height:1.5;"><div style="color:#f7d37a;font-size:11px;">Ngày ${e.day} · ${String(e.hour).padStart(2, '0')}:00 · ${RADIO_KIND_LABEL[e.kind]}</div><div>${e.text}</div></div>`).join('');
}

// --- loop5-trader: modal giao dịch 2 cột ----------------------------------
// Cột trái: hàng của thương nhân (stock hôm nay, giá điểm). Cột phải:
// đồ barter trong túi bạn (chỉ nhận đồ hộp, thuốc lá, bia, phế liệu,
// mì, gạo). Chọn số lượng 2 bên rồi bấm Đổi — chỉ đổi khi ngang giá
// ±20% (checkTrade trong trader3d.ts, dùng chung với check script).
function openTraderModal(): void {
  marketMode = false;
  blackMarketMode = false;
  const title = document.querySelector('#modal-trader h3 span');
  if (title) title.textContent = '💰 Thương nhân lang thang';
  for (const k of Object.keys(tradeBuy)) delete tradeBuy[k];
  for (const k of Object.keys(tradePay)) delete tradePay[k];
  closeAllModals();
  modalTrader.style.display = 'flex';
  renderTraderModal();
}

/** Đợt 4 — chợ phiên: mở cùng modal trader nhưng ở "chợ mode" —
 *  kho hàng + giá mua (giá chợ −10%) + subtitle của chợ Hồ Gươm.
 *  Giỏ chọn reset như mở modal trader (đồ chọn ở thương nhân không
 *  mang sang chợ). */
function openMarketModal(): void {
  marketMode = true;
  blackMarketMode = false;
  const title = document.querySelector('#modal-trader h3 span');
  if (title) title.textContent = '🛒 Chợ phiên Hồ Gươm';
  for (const k of Object.keys(tradeBuy)) delete tradeBuy[k];
  for (const k of Object.keys(tradePay)) delete tradePay[k];
  closeAllModals();
  modalTrader.style.display = 'flex';
  renderTraderModal();
}

/** Đợt 5 — chợ đen: mở cùng modal trader nhưng ở "chợ đen mode" —
 *  kho hàng + giá mua (giá chợ đen đắt gấp rưỡi) + subtitle của chợ
 *  đen Ga Hà Nội. Giỏ chọn reset như mở modal trader (đồ chọn ở
 *  thương nhân / chợ phiên không mang sang chợ đen). */
function openBlackMarketModal(): void {
  marketMode = false;
  blackMarketMode = true;
  const title = document.querySelector('#modal-trader h3 span');
  if (title) title.textContent = '🌑 Chợ đen Ga Hà Nội';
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
  // Đợt 4 — chợ mode: cùng modal, kho hàng + giá mua + subtitle của
  // chợ; phía trả vẫn đủ giá traderValue (checkMarketTrade).
  // Đợt 5 — chợ đen mode: cùng modal, kho hàng + giá mua đắt gấp
  // rưỡi + subtitle của chợ đen; phía trả vẫn đủ giá traderValue
  // (checkBlackMarketTrade).
  const anchor = blackMarketMode ? blackMarketAnchor : marketMode ? marketAnchor : traderAnchor;
  if (!anchor) return;
  const stock = blackMarketMode ? blackmarket.stock : marketMode ? market.stock : trader.stock;
  const buyValueOf = blackMarketMode ? blackMarketValue : marketMode ? marketValue : traderValue;
  document.getElementById('trader-sub')!.textContent = blackMarketMode
    ? `${BLACKMARKET_SPOT.vendorName} — ${anchor.label} · Chợ đen ban đêm · Ngày ${state.day} · Đắt gấp rưỡi giá thường · Đổi ngang giá ±20% · Cẩn thận, đêm nay không an toàn`
    : marketMode
    ? `${MARKET_SPOT.vendorName} — ${anchor.label} · Chợ phiên cuối tuần · Ngày ${state.day} · Giảm 10% giá chợ · Đổi ngang giá ±20%`
    : `${traderAnchor!.traderName} — ${traderAnchor!.label} · Ngày ${state.day} · Huyết thanh Knox-26: ${deep.serum}/3 · Đổi ngang giá ±20%`;
  const stockEl = document.getElementById('trader-stock')!;
  // UI đợt 12 — tìm kiếm + sắp xếp kho hàng: lọc bằng inv2Match rồi
  // sort bằng compareInvStacks (cùng mẫu loot đợt 10); filter trả
  // mảng mới nên sort không động mảng stock gốc; Thứ tự nhặt giữ
  // nguyên thứ tự roll kho.
  renderTraderSort('stock');
  renderTraderSort('pay');
  const stockShown = stock.filter((s) => ITEMS[s.id] && inv2Match(s.id, tradeFilter.stock));
  if (tradeSort.stock !== 'added') stockShown.sort((a, b) => compareInvStacks(a, b, tradeSort.stock, ITEMS));
  stockEl.innerHTML = stockShown.map((s) => {
    const d = ITEMS[s.id];
    if (!d) return '';
    const buyQty = tradeBuy[s.id] ?? 0;
    // Huyết thanh mua xong cộng vào deep.serum (tối đa 3) nên không
    // cho mua vượt phần còn thiếu (chợ không bán huyết thanh nên
    // cap này chỉ có tác dụng ở thương nhân).
    const serumCap = s.id === 'knox_serum' ? Math.max(0, 3 - deep.serum) : Infinity;
    const maxBuy = Math.min(s.qty, serumCap);
    const soldOut = s.qty <= 0 || maxBuy <= 0;
    const note = s.id === 'knox_serum'
      ? (deep.serum >= 3 ? ' · Đã đủ 3/3' : ' · Đếm vào 3/3 cứu Hà Nội')
      : '';
    return `<div class="inv-row" data-itemtip="${s.id}" data-tipqty="${s.qty}"><div><b>${d.name} ×${s.qty}${soldOut ? ' <span style="color:#ff8a8a">— Hết hàng</span>' : ''}</b><small>${d.desc} · ${buyValueOf(s.id)} điểm/cái${note}</small></div>
      <span style="display:flex;gap:4px;align-items:center;">
      <button class="sm-btn" data-trade-buy-dec="${s.id}" ${buyQty <= 0 ? 'disabled' : ''}>−</button>
      <b style="min-width:18px;text-align:center;">${buyQty}</b>
      <button class="sm-btn" data-trade-buy-inc="${s.id}" ${soldOut || buyQty >= maxBuy ? 'disabled' : ''}>+</button></span></div>`;
  }).join('') || (tradeFilter.stock.q.trim()
    ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Không món nào khớp “${tradeFilter.stock.q.trim()}” — thử từ khác.</div>`
    : '');
  const payEl = document.getElementById('trader-pay')!;
  // UI đợt 12 — tìm kiếm + sắp xếp phía đồ trả (cùng mẫu kho hàng):
  // chỉ hiện đồ barter đang có trong túi, khớp inv2Match rồi sort
  // bằng compareInvStacks theo tổng cân của stack.
  const payShown = TRADER_ACCEPTED_PAYMENT
    .map((id) => ({ id, qty: countItem(id) }))
    .filter((p) => p.qty > 0 && ITEMS[p.id] && inv2Match(p.id, tradeFilter.pay));
  if (tradeSort.pay !== 'added') payShown.sort((a, b) => compareInvStacks(a, b, tradeSort.pay, ITEMS));
  const payRows = payShown.map((p) => {
    const d = ITEMS[p.id]!;
    const owned = p.qty;
    const payQty = tradePay[p.id] ?? 0;
    return `<div class="inv-row" data-itemtip="${p.id}" data-tipqty="${owned}"><div><b>${d.name} ×${owned}</b><small>${d.desc} · ${traderValue(p.id)} điểm/cái</small></div>
      <span style="display:flex;gap:4px;align-items:center;">
      <button class="sm-btn" data-trade-pay-dec="${p.id}" ${payQty <= 0 ? 'disabled' : ''}>−</button>
      <b style="min-width:18px;text-align:center;">${payQty}</b>
      <button class="sm-btn" data-trade-pay-inc="${p.id}" ${payQty >= owned ? 'disabled' : ''}>+</button></span></div>`;
  }).join('');
  payEl.innerHTML = payRows || (tradeFilter.pay.q.trim()
    ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Không đồ barter nào khớp “${tradeFilter.pay.q.trim()}” — thử từ khác.</div>`
    : '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Túi không có đồ barter nào — thương nhân chỉ nhận đồ hộp, thuốc lá, bia, phế liệu, mì, gạo.</div>');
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
  const chk = marketMode
    ? checkMarketTrade(buy, pay, stock, countItem)
    : checkTrade(buy, pay, trader.stock, countItem);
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
  // Đợt 4 — chợ mode: kho hàng + check của chợ (giá mua −10%,
  // phía trả đủ giá); thương nhân giữ nguyên checkTrade cũ.
  // Đợt 5 — chợ đen mode: kho hàng + check của chợ đen (giá mua
  // đắt gấp rưỡi, phía trả đủ giá).
  const st = blackMarketMode ? blackmarket : marketMode ? market : trader;
  const chk = blackMarketMode
    ? checkBlackMarketTrade(buy, pay, st.stock, countItem)
    : marketMode
    ? checkMarketTrade(buy, pay, st.stock, countItem)
    : checkTrade(buy, pay, trader.stock, countItem);
  if (!chk.ok) { showToast(`${blackMarketMode ? '🌑' : marketMode ? '🛒' : '💰'} ${chk.reason}`); return; }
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
  st.stock = applyTradeToStock(st.stock, buy);
  for (const k of Object.keys(tradeBuy)) delete tradeBuy[k];
  for (const k of Object.keys(tradePay)) delete tradePay[k];
  playLootChime();
  showToast(serumBought > 0
    ? `💉 Đã đổi được ${serumBought} liều huyết thanh Knox! (Huyết thanh Knox-26: ${deep.serum}/3)`
    : blackMarketMode
      ? `🌑 Đổi ở chợ đen xong — đổi ngang giá ${chk.giveValue} điểm!`
      : marketMode
      ? `🛒 Đổi ở chợ xong — đổi ngang giá ${chk.giveValue} điểm!`
      : `💰 Giao dịch xong — đổi ngang giá ${chk.giveValue} điểm!`);
  renderTraderModal(); syncHud(); saveGame(true);
}

function renderCraftModal(): void {
  // UI đợt 10 — onboarding: lần đầu mở chế tạo.
  showOnboardHint('craft');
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
  const recipes: CraftFilterRow[] = [
    { id: 'bandage', name: '🩹 Băng gạc sạch (×2)', req: '1 Vải + 1 Nước suối', ok: countItem('cloth') >= 1 && countItem('water_bottle') >= 1, blocker: miss([{ id: 'cloth', qty: 1 }, { id: 'water_bottle', qty: 1 }]), xp: 25, xpSkill: 'firstAid' },
    { id: 'molotov', name: '🔥 Chai xăng Molotov (×2)', req: '1 Can xăng + 1 Vải', ok: countItem('fuel') >= 1 && countItem('cloth') >= 1, blocker: miss([{ id: 'fuel', qty: 1 }, { id: 'cloth', qty: 1 }]), xp: 30, xpSkill: 'crafting' },
    { id: 'wall', name: '🧱 Dựng Tường gỗ 3D trước mặt', req: '2 Ván gỗ', ok: countItem('plank') >= 2, blocker: miss([{ id: 'plank', qty: 2 }]), xp: 35, xpSkill: 'carpentry' },
    { id: 'generator', name: '⚡ Đặt Máy phát điện 3D', req: '3 Phế liệu + 1 Can xăng', ok: countItem('scrap') >= 3 && countItem('fuel') >= 1, blocker: miss([{ id: 'scrap', qty: 3 }, { id: 'fuel', qty: 1 }]), xp: 50, xpSkill: 'crafting' },
    // loop2-cooking: lửa trại — 4 ván + 1 can xăng (cháy ~2 giờ) hoặc
    // 1 vải làm mồi (cháy ~1 giờ). Đốt ngoài trời, sưởi ấm + nấu ăn.
    { id: 'campfire', name: '🔥 Đốt Lửa trại', req: '4 Ván gỗ + 1 Can xăng (hoặc 1 Vải làm mồi)', ok: countItem('plank') >= 4 && (countItem('fuel') >= 1 || countItem('cloth') >= 1), blocker: campfireBlocker(), xp: 35, xpSkill: 'crafting' },
    { id: 'upgrade', name: '🪓 Mài sắc cận chiến (+20% DMG)', req: '2 Phế liệu + 2 Ván gỗ', ok: countItem('scrap') >= 2 && countItem('plank') >= 2, blocker: miss([{ id: 'scrap', qty: 2 }, { id: 'plank', qty: 2 }]), xp: 40, xpSkill: 'crafting' },
    // loop2-content: +10 công thức (5 -> 15), KHÔNG món ăn (của agent
    // cooking). Giáo/đuốc chế từ vật liệu thật; dụng cụ chế từ phế liệu;
    // bảng đinh là ván chắn cửa đặt xuống đất; băng keo/chỉ khâu ra băng gạc.
    // Nẹp bột KHÔNG thêm: medical3d đợt 1 không có gãy xương nên nẹp sẽ
    // chỉ là đồ trang trí (yêu cầu: mỗi thứ thêm vào phải có hiệu ứng thật).
    { id: 'spear', name: '🔱 Giáo tự chế', req: '1 Ván gỗ + 1 Phế liệu + 1 Dây thừng', ok: countItem('plank') >= 1 && countItem('scrap') >= 1 && countItem('rope') >= 1, blocker: miss([{ id: 'plank', qty: 1 }, { id: 'scrap', qty: 1 }, { id: 'rope', qty: 1 }]), xp: 40, xpSkill: 'crafting' },
    { id: 'torch', name: '🔥 Đuốc', req: '1 Ván gỗ + 1 Vải + 1 Can xăng', ok: countItem('plank') >= 1 && countItem('cloth') >= 1 && countItem('fuel') >= 1, blocker: miss([{ id: 'plank', qty: 1 }, { id: 'cloth', qty: 1 }, { id: 'fuel', qty: 1 }]), xp: 30, xpSkill: 'crafting' },
    { id: 'hammer', name: '🔨 Búa tự chế', req: '1 Ván gỗ + 1 Phế liệu', ok: countItem('plank') >= 1 && countItem('scrap') >= 1, blocker: miss([{ id: 'plank', qty: 1 }, { id: 'scrap', qty: 1 }]), xp: 25, xpSkill: 'crafting' },
    { id: 'crowbar', name: '⛏️ Xà-beng tự chế', req: '2 Phế liệu + 1 Ván gỗ', ok: countItem('scrap') >= 2 && countItem('plank') >= 1, blocker: miss([{ id: 'scrap', qty: 2 }, { id: 'plank', qty: 1 }]), xp: 30, xpSkill: 'crafting' },
    { id: 'screwdriver', name: '🪛 Tua-vít tự chế', req: '1 Phế liệu + 2 Đinh', ok: countItem('scrap') >= 1 && countItem('nails') >= 2, blocker: miss([{ id: 'scrap', qty: 1 }, { id: 'nails', qty: 2 }]), xp: 25, xpSkill: 'crafting' },
    { id: 'saw', name: '🪚 Cưa tay tự chế', req: '1 Ván gỗ + 2 Phế liệu', ok: countItem('plank') >= 1 && countItem('scrap') >= 2, blocker: miss([{ id: 'plank', qty: 1 }, { id: 'scrap', qty: 2 }]), xp: 30, xpSkill: 'crafting' },
    { id: 'wrench', name: '🔧 Cờ-lê tự chế', req: '2 Phế liệu + 2 Đinh', ok: countItem('scrap') >= 2 && countItem('nails') >= 2, blocker: miss([{ id: 'scrap', qty: 2 }, { id: 'nails', qty: 2 }]), xp: 30, xpSkill: 'crafting' },
    { id: 'nailboard', name: '📌 Bảng đinh chắn cửa', req: '2 Ván gỗ + 4 Đinh', ok: countItem('plank') >= 2 && countItem('nails') >= 4, blocker: miss([{ id: 'plank', qty: 2 }, { id: 'nails', qty: 4 }]), xp: 35, xpSkill: 'carpentry' },
    { id: 'tape_bandage', name: '🩹 Băng keo y tế', req: '1 Băng keo + 1 Vải', ok: countItem('tape') >= 1 && countItem('cloth') >= 1, blocker: miss([{ id: 'tape', qty: 1 }, { id: 'cloth', qty: 1 }]), xp: 20, xpSkill: 'firstAid' },
    { id: 'thread_bandage', name: '🩹 Băng vải khâu (×2)', req: '1 Vải + 1 Chỉ', ok: countItem('cloth') >= 1 && countItem('thread') >= 1, blocker: miss([{ id: 'cloth', qty: 1 }, { id: 'thread', qty: 1 }]), xp: 25, xpSkill: 'firstAid' },
    // loop4-forage: bẫy thú — chế xong cầm ra công viên [E] đặt
    // (cần Sinh tồn 1 — ai cũng đủ từ đầu, như 2D bẫy dây/chim).
    // Không có cổng cấp thật trong `ok` nên blocker chỉ tính đồ
    // thiếu — KHÔNG tự bịa thêm cổng cấp (đó là đổi logic gameplay).
    { id: 'trap_snare', name: '🪤 Bẫy thỏ', req: '2 Cành cây + 1 Dây thừng · Cần Sinh tồn 1', ok: countItem('branch') >= 2 && countItem('rope') >= 1, blocker: miss([{ id: 'branch', qty: 2 }, { id: 'rope', qty: 1 }]), xp: 15, xpSkill: 'survival' },
    { id: 'trap_bird', name: '🪤 Bẫy chim', req: '1 Cành cây + 1 Chỉ · Cần Sinh tồn 1', ok: countItem('branch') >= 1 && countItem('thread') >= 1, blocker: miss([{ id: 'branch', qty: 1 }, { id: 'thread', qty: 1 }]), xp: 15, xpSkill: 'survival' },
    // Đợt 5-preserve: giá phơi + ướp muối thịt/cá — ướp muối trước
    // rồi treo lên giá phơi ngoài nắng (xem preserve3d.ts: thịt/cá
    // tươi KHÔNG phơi thẳng được, bắt buộc ướp muối trước).
    { id: 'drying_rack', name: '☀️ Giá phơi', req: '4 Ván gỗ + 2 Dây thừng · Cần Mộc 1', ok: canCraftDryingRack(countItem('plank'), countItem('rope'), deep.skills.carpentry.level).ok, blocker: rackCraftBlocker(countItem('plank'), countItem('rope'), deep.skills.carpentry.level), xp: 25, xpSkill: 'carpentry' },
    { id: 'salted_meat', name: '🧂 Ướp muối Thịt tươi', req: '1 Thịt tươi + 1 Muối', ok: countItem('raw_meat') >= 1 && countItem('salt') >= 1, blocker: miss([{ id: 'raw_meat', qty: 1 }, { id: 'salt', qty: 1 }]), xp: 15, xpSkill: 'cooking' },
    { id: 'salted_fish', name: '🧂 Ướp muối Cá tươi', req: '1 Cá tươi + 1 Muối', ok: countItem('fish') >= 1 && countItem('salt') >= 1, blocker: miss([{ id: 'fish', qty: 1 }, { id: 'salt', qty: 1 }]), xp: 15, xpSkill: 'cooking' },
    // Đợt 5-chicken: chuồng gà — 6 ván + 6 đinh (không cần vải,
    // Mộc 2) để làm sớm được; chế xong cầm ra
    // ngoài trời [E] đặt (chỉ ngoài trời mới nuôi gà được).
    { id: 'chicken_coop', name: '🛖 Chuồng gà', req: '6 Ván gỗ + 6 Đinh · Cần Mộc 2', ok: canCraftChickenCoop(countItem('plank'), countItem('nails'), deep.skills.carpentry.level).ok, blocker: chickenCoopBlocker(countItem('plank'), countItem('nails'), deep.skills.carpentry.level), xp: 40, xpSkill: 'carpentry' },
    // Đợt 6-herbal: thuốc thảo dược — chế từ cây hái, cần Y tế 1/2
    // (xem herbal3d.ts); yếu hơn thuốc tây một nửa, trà hạ sốt chỉ
    // chữa cảm lạnh (viêm phổi vẫn cần kháng sinh).
    ...HERBAL_RECIPES.map((r) => ({
      id: r.id, name: r.name, req: r.req, xp: r.xp, xpSkill: 'medical' as CraftXpSkill,
      ok: canCraftHerbalRecipe(r, (x) => countItem(x), deep.skills.medical.level).ok,
      blocker: herbalCraftBlocker(r, (x) => countItem(x), deep.skills.medical.level, itemName),
    })),
    // Đợt 6-traps2: bẫy phòng thủ — hố gai rẻ (4 ván + 4 đinh,
    // Mộc 1) để vây căn cứ sớm; hàng rào điện đắt (6 dây +
    // 4 phế liệu + 1 ắc-quy, Mộc 2 + Cơ khí 1) vì giật mạnh
    // + cần điện. Chế xong cầm ra ngoài trời [E] đặt.
    { id: 'spike_pit', name: '🕳️ Hố gai', req: '4 Ván gỗ + 4 Đinh · Cần Mộc 1', ok: canCraftSpikePit(countItem('plank'), countItem('nails'), deep.skills.carpentry.level).ok, blocker: spikePitCraftBlocker(countItem('plank'), countItem('nails'), deep.skills.carpentry.level), xp: 25, xpSkill: 'carpentry' },
    { id: 'electric_fence', name: '⚡ Hàng rào điện', req: '6 Dây thừng + 4 Phế liệu + 1 Ắc-quy xe · Cần Mộc 2 + Cơ khí 1', ok: canCraftElectricFence(countItem('rope'), countItem('scrap'), countItem('car_battery'), deep.skills.carpentry.level, deep.skills.mechanics.level).ok, blocker: electricFenceCraftBlocker(countItem('rope'), countItem('scrap'), countItem('car_battery'), deep.skills.carpentry.level, deep.skills.mechanics.level), xp: 40, xpSkill: 'carpentry' },
    // loop9-hidecraft: 7 công thức da/gân/xương (hidecraft3d.ts) —
    // nút sáng khi đủ đồ + đủ cấp Chế tạo, không thì hiện đúng
    // blocker (cấp trước, rồi mới tới đồ thiếu).
    ...HIDE_CRAFT_RECIPES.map((r) => ({
      id: r.id, name: r.name, req: r.req, xp: r.xp, xpSkill: 'crafting' as CraftXpSkill,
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
  // Đợt 5-preserve: danh sách giá phơi đã đặt (tiến độ khô, vị
  // trí) — đặt trên cùng modal chế tạo như bẫy/thùng, cập nhật
  // mỗi lần mở [C].
  const rackListHtml = dryingRacks.length === 0
    ? '<div style="color:#8fa0b0;font-size:12.5px;padding:6px 0 10px;">☀️ Chưa đặt giá phơi nào — chế giá ở dưới, ra ngoài trời đặt [E]; treo Thịt/Cá đã muối, rau củ, quả dại hoặc nấm lên phơi nắng (rau/quả/nấm 24 giờ nắng, cá muối 48, thịt muối 72 — coi chừng thú phá ban đêm).</div>'
    : `<div style="font-weight:700;margin:6px 0 2px;">☀️ Giá phơi đã đặt (${dryingRacks.length})</div>` + dryingRacks.map((r) => {
      return `<div class="inv-row"><div><b>Giá phơi</b><small>${rackListLine(r, player.x, player.z, state.zoneSlug, (id) => ITEMS[id]?.name)}</small></div></div>`;
    }).join('');
  // Đợt 6-herbal: dòng nhắc thuốc thảo dược + số đã chế — đặt trên
  // cùng modal chế tạo như bẫy/thùng/giá, cập nhật mỗi lần mở [C].
  const herbalLineHtml = getHerbalRemediesCrafted() === 0
    ? '<div style="color:#8fa0b0;font-size:12.5px;padding:6px 0 10px;">🌿 Thuốc thảo dược: chế ở dưới từ Thảo mộc/Sả chanh/Nấm độc — yếu hơn thuốc tây một nửa nhưng làm được từ cây hái. Cần Y tế 1 (trà hạ sốt cần Y tế 2).</div>'
    : `<div style="color:#8fa0b0;font-size:12.5px;padding:6px 0 10px;">🌿 Đã chế ${getHerbalRemediesCrafted()} thuốc thảo dược — chế thêm ở dưới từ Thảo mộc/Sả chanh/Nấm độc (cần Y tế 1, trà hạ sốt cần Y tế 2).</div>`;
  // Đợt 6-traps2: bẫy phòng thủ đã đặt — hố gai (độ bền) + rào điện
  // (có điện hay không — rào mất điện thì không giật).
  const trap2ListHtml = spikePits.length === 0 && electricFences.length === 0
    ? '<div style="color:#8fa0b0;font-size:12.5px;padding:6px 0 10px;">🕳️ Chưa đặt bẫy phòng thủ nào — chế hố gai / hàng rào điện ở dưới, ra ngoài trời đặt [E] quanh căn cứ (tối đa 6 hố; rào chỉ giật khi có điện).</div>'
    : `<div style="font-weight:700;margin:6px 0 2px;">🕳️ Bẫy phòng thủ đã đặt (${spikePits.length} hố gai · ${electricFences.length} hàng rào điện)</div>`
      + spikePits.map((p) => `<div class="inv-row"><div><b>Hố gai</b><small>${pitListLine(p, player.x, player.z, state.zoneSlug)}</small></div></div>`).join('')
      + electricFences.map((f) => {
        const powered = fencePoweredAt(powerGrid, state.zoneSlug, state.day, f.x, f.z,
          fxMgr.generators.map((gen) => ({ x: gen.x, z: gen.z, running: gen.fuel.running })));
        return `<div class="inv-row"><div><b>Hàng rào điện</b><small>${fenceListLine(f, player.x, player.z, state.zoneSlug, powered)}</small></div></div>`;
      }).join('');
  // UI đợt 8 — lọc "chỉ hiện chế được" + favorite lên đầu (kiểu
  // Zomboid): filterCraftRecipes áp ô tìm kiếm + tab nhóm + toggle
  // onlyOk, sortCraftRecipesFavFirst đưa công thức đã ★ lên đầu.
  renderCraftTabs();
  renderCraftSort();
  const shownRecipes = sortCraftRecipesFavFirst(
    sortRecipeRows(filterCraftRecipes(recipes, craftFilter.q, craftFilter.cat, craftFilter.onlyOk), craftFilter.sort),
    favRecipeIds,
  );
  const recipesHtml = shownRecipes.length === 0
    ? '<div class="craftsearch-empty">Không tìm thấy công thức nào.</div>'
    : shownRecipes.map((r) => {
        const fav = favRecipeIds.includes(r.id);
        return `<div class="inv-row"><div><b>${r.name}</b><small>Cần: ${r.req} · ${craftXpLabel(r.xp, r.xpSkill)}</small></div><button class="sm-btn craft-fav${fav ? ' on' : ''}" data-fav="${r.id}" title="${fav ? 'Bỏ yêu thích' : 'Yêu thích công thức này'}">${fav ? '★' : '☆'}</button><button class="sm-btn ${r.ok ? 'ok' : ''}" data-craft="${r.id}">${r.ok ? 'Chế tạo' : shortBlocker(r.blocker ?? 'Thiếu đồ')}</button></div>`;
      }).join('');
  el.innerHTML = trapListHtml + rackListHtml + herbalLineHtml + trap2ListHtml + recipesHtml;
  // UI đợt 8 — nút ☆/★ favorite từng công thức: bấm là đổi ★, lưu
  // save ngay (fragment `craftfilter`), render lại để công thức đã
  // ★ nhảy lên đầu. Nút này khác nút Chế tạo (data-craft) nên không
  // chạm logic chế tạo.
  el.querySelectorAll('button[data-fav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-fav')!;
      favRecipeIds = toggleRecipeFavorite(favRecipeIds, id);
      saveGame(true);
      renderCraftModal();
    });
  });
  // loop10-feedback (a): tra blocker theo id để toast khi bấm nút
  // chế đang kẹt hiện đúng lý do (thiếu món nào / thiếu cấp nào).
  const blockerById = new Map(recipes.map((r) => [r.id, r.blocker]));
  el.querySelectorAll('button[data-craft]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-craft')!;
      if (id === 'bandage' && countItem('cloth') >= 1 && countItem('water_bottle') >= 1) {
        removeItem('cloth', 1); removeItem('water_bottle', 1); addItem('bandage', 2); addXp('firstAid', 25); showToast('🩹 Chế tạo +2 Băng gạc!');
      } else if (id === 'molotov' && countItem('fuel') >= 1 && countItem('cloth') >= 1) {
        removeItem('fuel', 1); removeItem('cloth', 1); addItem('molotov', 2); craftXp(30); showToast('🔥 Chế tạo +2 Molotov!');
      } else if (id === 'wall' && countItem('plank') >= 2) {
        removeItem('plank', 2);
        fxMgr.placeWall(player.x + Math.sin(player.yaw) * 2.6, player.z + Math.cos(player.yaw) * 2.6, player.yaw);
        carpentryXp(35); showToast('🧱 Đã dựng Tường gỗ 3D!'); closeAllModals();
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
        carpentryXp(35); showToast('📌 Đã dựng Bảng đinh chắn cửa!'); closeAllModals();
      } else if (id === 'tape_bandage' && countItem('tape') >= 1 && countItem('cloth') >= 1) {
        removeItem('tape', 1); removeItem('cloth', 1); addItem('bandage', 1); addXp('firstAid', 20); showToast('🩹 Chế tạo +1 Băng keo y tế!');
      } else if (id === 'thread_bandage' && countItem('cloth') >= 1 && countItem('thread') >= 1) {
        removeItem('cloth', 1); removeItem('thread', 1); addItem('bandage', 2); addXp('firstAid', 25); showToast('🩹 Chế tạo +2 Băng vải khâu!');
      } else if (id === 'trap_snare' && countItem('branch') >= 2 && countItem('rope') >= 1) {
        removeItem('branch', 2); removeItem('rope', 1); addItem('trap_snare', 1); addXp('survival', 15); showToast('🪤 Chế tạo +1 Bẫy thỏ! Ra công viên [E] đặt bẫy, rồi đặt mồi Giun/Quả dại.');
      } else if (id === 'trap_bird' && countItem('branch') >= 1 && countItem('thread') >= 1) {
        removeItem('branch', 1); removeItem('thread', 1); addItem('trap_bird', 1); addXp('survival', 15); showToast('🪤 Chế tạo +1 Bẫy chim! Ra công viên [E] đặt bẫy, rồi đặt mồi Giun/Quả dại.');
      } else if (id === 'drying_rack' && canCraftDryingRack(countItem('plank'), countItem('rope'), deep.skills.carpentry.level).ok) {
        removeItem('plank', PRESERVE3D.craftPlanks); removeItem('rope', PRESERVE3D.craftRope);
        if (!addItem('drying_rack', 1)) {
          addItem('plank', PRESERVE3D.craftPlanks); addItem('rope', PRESERVE3D.craftRope);
          showToast('⚠️ Túi quá nặng — không cầm nổi giá phơi! Dọn chỗ rồi chế lại (đã hoàn nguyên liệu).');
          return;
        }
        carpentryXp(PRESERVE3D.craftXp); showToast('☀️ Chế tạo +1 Giá phơi! Ra ngoài trời [E] đặt giá — treo Thịt/Cá đã muối, rau củ, quả dại hoặc nấm lên phơi nắng.');
      } else if (id === 'salted_meat' && countItem('raw_meat') >= 1 && countItem('salt') >= 1) {
        removeItem('raw_meat', 1); removeItem('salt', 1);
        if (!addItem('salted_meat', 1)) {
          addItem('raw_meat', 1); addItem('salt', 1);
          showToast('⚠️ Túi quá nặng — không cầm nổi thịt đã muối! Dọn chỗ rồi ướp lại (đã hoàn nguyên liệu).');
          return;
        }
        addXp('cooking', PRESERVE3D.saltXp); showToast('🧂 Ướp muối +1 Thịt đã muối! Hạn 4 ngày — treo lên giá phơi [E] để thành thịt khô không hỏng.');
      } else if (id === 'salted_fish' && countItem('fish') >= 1 && countItem('salt') >= 1) {
        removeItem('fish', 1); removeItem('salt', 1);
        if (!addItem('salted_fish', 1)) {
          addItem('fish', 1); addItem('salt', 1);
          showToast('⚠️ Túi quá nặng — không cầm nổi cá đã muối! Dọn chỗ rồi ướp lại (đã hoàn nguyên liệu).');
          return;
        }
        addXp('cooking', PRESERVE3D.saltXp); showToast('🧂 Ướp muối +1 Cá đã muối! Hạn 4 ngày — treo lên giá phơi [E] để thành cá khô không hỏng.');
      } else if (id === 'chicken_coop' && canCraftChickenCoop(countItem('plank'), countItem('nails'), deep.skills.carpentry.level).ok) {
        removeItem('plank', CHICKEN3D.craftPlanks); removeItem('nails', CHICKEN3D.craftNails);
        if (!addItem('chicken_coop', 1)) {
          // Túi đầy sau khi đã trừ nguyên liệu: hoàn lại đủ đồ.
          addItem('plank', CHICKEN3D.craftPlanks); addItem('nails', CHICKEN3D.craftNails);
          showToast('⚠️ Túi quá nặng — không cầm nổi chuồng! Dọn chỗ rồi chế lại (đã hoàn nguyên liệu).');
          return;
        }
        carpentryXp(CHICKEN3D.craftXp); showToast('🛖 Chế tạo +1 Chuồng gà! Ra ngoài trời [E] đặt chuồng — gà mái thuần trong 8m sẽ tự vào, cho ăn Gạo + nước để gà đẻ trứng mỗi ngày.');
      } else if (herbalRecipeById(id) && canCraftHerbalRecipe(herbalRecipeById(id)!, (x) => countItem(x), deep.skills.medical.level).ok) {
        // Đợt 6-herbal: thuốc thảo dược — trừ nguyên liệu theo bảng,
        // cộng XP Y tế (không phải XP Chế tạo), thuốc chữa bệnh tính
        // vào số đã chế (lưu save); thuốc độc không tính.
        const recipe = herbalRecipeById(id)!;
        recipe.ingredients.forEach(([ing, qty]) => removeItem(ing, qty));
        if (!addItem(recipe.id, 1)) {
          recipe.ingredients.forEach(([ing, qty]) => addItem(ing, qty));
          showToast('⚠️ Túi quá nặng — không cầm nổi thành phẩm! Dọn chỗ rồi chế lại (đã hoàn nguyên liệu).');
          return;
        }
        addXp('medical', recipe.xp);
        if (recipe.countsAsRemedy) bumpHerbalRemediesCrafted();
        showToast(recipe.id === 'herbal_poison'
          ? '☠️ Chế tạo +1 Thuốc độc thảo dược! ĐỪNG UỐNG — uống vào +40 ngộ độc!'
          : `🌿 Chế tạo +1 ${ITEMS[recipe.id].name}! Yếu hơn thuốc tây một nửa nhưng làm được từ cây hái.`);
      } else if (id === 'spike_pit' && canCraftSpikePit(countItem('plank'), countItem('nails'), deep.skills.carpentry.level).ok) {
        removeItem('plank', TRAPS2.pitCraftPlanks); removeItem('nails', TRAPS2.pitCraftNails);
        if (!addItem('spike_pit', 1)) {
          // Túi đầy sau khi đã trừ nguyên liệu: hoàn lại đủ đồ.
          addItem('plank', TRAPS2.pitCraftPlanks); addItem('nails', TRAPS2.pitCraftNails);
          showToast('⚠️ Túi quá nặng — không cầm nổi hố gai! Dọn chỗ rồi chế lại (đã hoàn nguyên liệu).');
          return;
        }
        carpentryXp(TRAPS2.pitCraftXp); showToast('🕳️ Chế tạo +1 Hố gai! Ra ngoài trời [E] đặt hố (tối đa 6 hố) — zombie bước qua mất 15 máu, 25% kẹt chân 1 giờ; hố mòn dần, 5 lần dính thì vỡ.');
      } else if (id === 'electric_fence' && canCraftElectricFence(countItem('rope'), countItem('scrap'), countItem('car_battery'), deep.skills.carpentry.level, deep.skills.mechanics.level).ok) {
        removeItem('rope', TRAPS2.fenceCraftRope); removeItem('scrap', TRAPS2.fenceCraftScrap); removeItem('car_battery', TRAPS2.fenceCraftBattery);
        if (!addItem('electric_fence', 1)) {
          addItem('rope', TRAPS2.fenceCraftRope); addItem('scrap', TRAPS2.fenceCraftScrap); addItem('car_battery', TRAPS2.fenceCraftBattery);
          showToast('⚠️ Túi quá nặng — không cầm nổi hàng rào điện! Dọn chỗ rồi chế lại (đã hoàn nguyên liệu).');
          return;
        }
        carpentryXp(TRAPS2.fenceCraftXp); showToast('⚡ Chế tạo +1 Hàng rào điện! Ra ngoài trời [E] đặt rào — zombie chạm vào mất 25 máu + choáng 3 giây, chỉ giật khi có điện (lưới hoặc máy phát trong 22m).');
      } else if (findHideCraftRecipe(id)) {
        // loop9-hidecraft: 7 công thức da/gân/xương (hidecraft3d.ts) —
        // trừ nguyên liệu theo nhóm đã chọn (bao da ưu tiên da hươu
        // khi có, không thì 2 da thỏ), cộng XP Chế tạo, thành phẩm
        // vào túi (túi đầy thì hoàn nguyên liệu như bẫy thú).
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
  // Đợt 16 — moodstats: Buồn bã cao nhận XP ít hơn (×0,75 ở buồn
  // 100 — xem unhappyXpMult); buồn 0 thì hệ số 1, không đổi gì.
  const scaled = amt * unhappyXpMult(moodSave.unhappy);
  const msg = grantSkillXp(deep, key, scaled);
  if (msg) { playLootChime(); showToast(msg); }
  // UI đợt 10 — xpfb: XP combat hiện floating text gần nhân vật
  // (không qua toast để khỏi spam); các nguồn XP khác im lặng như cũ.
  if (isXpFloatSkill(key)) showXpFloat(key, scaled);
}

/** loop2-content: XP chế tạo — trait Khéo tay nhận gấp rưỡi. */
function craftXp(n: number): void {
  addXp('crafting', Math.round(n * (state.traits.includes('handy') ? 1.5 : 1)));
}

/** Đợt 16 — XP Mộc: như craftXp nhưng vào Carpentry, KHÔNG nhân
 *  trait Khéo tay (trait chỉ nói "Chế tạo nhận XP gấp rưỡi"). */
function carpentryXp(n: number): void {
  addXp('carpentry', n);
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
  addXp('carpentry', BARRICADE3D.xpPerPlank);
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

/** Xe đỗ gần nhất có thể ngủ trong đó: chỉ ô tô + xe tải (đợt 6-carsleep —
 *  xe máy/xe đạp không có chỗ ngủ; đợt 46 dstruckdrive: xe tải ngủ được
 *  như ô tô, cùng mọi số), không lái, còn nguyên (không nát), đỗ hẳn
 *  (speed 0), và khóa được (có chìa / đã kích điện).
 *  Xe đang chạy máy / nát / không chìa thì không ngủ được (đứng
 *  ngoài trời lạnh, không an toàn). */
function nearestSleepVehicle(): Vehicle3D | null {
  if (drivingVehicle) return null;
  const v = vehicleMgr.findNearest(player.x, player.z, SLEEP_VEHICLE_REACH_M);
  if (!v || isVehicleDead(v)) return null;
  if (v.kind !== 'car' && v.kind !== 'truck') return null;
  if (v.speed > 0) return null;
  if (!v.hasKey && !v.hotwired) return null;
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
  for (const id of zombieIndex.queryRadius(player.x, player.z, radius, nearestZombieScratch)) {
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

/** Đợt 15 — panic: ngữ cảnh ác mộng lúc đi ngủ (sleep3d + autotest
 *  `panic` dùng chung 1 nguồn, khỏi lệch nhau). */
function nightmareCtxNow(): { knox: boolean; bleeding: boolean; infectedWound: boolean; fatigue: number; heardBangRecently: boolean; panic: number } {
  return {
    knox: med3d.knox !== null,
    bleeding: isBleeding(med3d),
    infectedWound: med3d.wounds.some(isWoundInfected),
    fatigue: deep.fatigue,
    heardBangRecently: Date.now() - lastDoorBangAtMs < 30000,
    panic: panicSave.panic,
  };
}

/** Mở modal chọn giờ ngủ. Gate cũ giữ nguyên: trong nhà thì
 *  zombie <12m không ngủ được; trong xe thì <8m không ngủ được.
 *  Đợt 6-carsleep: ngủ xe còn qua carSleepBlocker (xe máy/xe đạp,
 *  xe đang chạy, đói/khát nặng, bão + xe dột). */
function openSleepModal(): void {
  if (state.dead) return;
  if (drivingVehicle) return showToast('🛌 Xuống xe rồi ngủ — không ngủ được khi đang lái!');
  const found = detectSleepSpot();
  if (!found) return showToast('🛌 Hãy vào trong nhà đóng cửa rồi ngủ [Z]! (hoặc đứng cạnh xe đã đỗ có chìa/kích điện)');
  const gate = found.spot === 'vehicle' ? SLEEP_VEHICLE_GATE_M : SLEEP_HOUSE_GATE_M;
  const zombieNear = !!nearestLiveZombieWithin(gate);
  if (found.spot === 'vehicle') {
    const v = nearestSleepVehicle();
    const reason = v ? carSleepBlocker(v, {
      driving: !!drivingVehicle,
      food: state.food,
      water: state.water,
      zombieNear,
    }) : '🛌 Hãy vào trong nhà đóng cửa rồi ngủ [Z]! (hoặc đứng cạnh xe đã đỗ có chìa/kích điện)';
    if (reason) return showToast(reason);
  } else if (zombieNear) {
    return showToast('⚠️ Có zombie gần đây — không thể ngủ!');
  }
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
    + (spot === 'vehicle' ? ` · Đã ngủ trong xe ${sleepSave.carNights} đêm.` : '')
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
    // Đợt 24 smallfixes: báo thức nằm ngoài giấc đã chọn thì cảnh
    // báo ngay trong modal (báo thức đó sẽ bị loại lặng, dậy mà
    // chuông không reo) — chỉ cảnh báo, không đổi luật ngủ.
    const alarmWarn = alarmWarning3D(nowAbsMin(), sleepModalAlarm, sleepModalHours);
    alarmRow.innerHTML = `<label style="font-size:12px;">⏰ Báo thức (04:00–10:00): </label><select id="sleep-alarm-sel">${opts.join('')}</select> <span style="color:#9eb0c0;font-size:12px;">Chuông kêu 15m — zombie gần đó nghe thấy!</span>${alarmWarn ? ` <span id="sleep-alarm-warn" style="color:#f0b429;font-size:12px;">${alarmWarn}</span>` : ''}`;
    document.getElementById('sleep-alarm-sel')!.addEventListener('change', (e) => {
      const v = (e.target as HTMLSelectElement).value;
      sleepModalAlarm = v === '' ? null : parseInt(v, 10);
      // Đợt 24 smallfixes: đổi giờ báo thức thì vẽ lại modal để cảnh
      // báo "nằm ngoài giấc" cập nhật theo giờ mới (không thì cảnh
      // báo cũ còn nguyên dù người chơi đã đổi sang giờ reo được).
      renderSleepModal(spot);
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
  const zombieNear = !!nearestLiveZombieWithin(gate);
  // Đợt 6-carsleep: kiểm lại gate xe lúc bấm Ngủ (zombie có thể vừa
  // tới, bão có thể vừa nổi) — cùng luật với openSleepModal.
  const carV = found.spot === 'vehicle' ? nearestSleepVehicle() : null;
  if (found.spot === 'vehicle') {
    const reason = carV ? carSleepBlocker(carV, {
      driving: !!drivingVehicle,
      food: state.food,
      water: state.water,
      zombieNear,
    }) : '🛌 Không ngủ được ở đây nữa — hãy vào nhà hoặc đứng cạnh xe đỗ!';
    if (reason) return showToast(reason);
  } else if (zombieNear) {
    return showToast('⚠️ Có zombie gần đây — không thể ngủ!');
  }
  const drunk = sleepSave.drunkAtAbsMin !== null
    && nowAbsMin() - sleepSave.drunkAtAbsMin <= SLEEP_DRUNK_WINDOW_MIN;
  let zombiesNear = 0;
  let zombiesWithin8m = 0;
  for (const z of zombies) {
    if (!z.alive) continue;
    const d = Math.hypot(z.x - player.x, z.z - player.z);
    if (d < SLEEP_WOKEN_RADIUS_M) zombiesNear++;
    if (d < CARSLEEP3D.bangRadiusM) zombiesWithin8m++;
  }
  const startAbs = nowAbsMin();
  const r = resolveSleep3D({
    spot: found.spot,
    plannedHours: sleepModalHours,
    startAbsMin: startAbs,
    // Đợt 15 — ác mộng dùng panic thật lúc đi ngủ (qua
    // nightmareCtxNow, chung nguồn với autotest `panic`).
    ...nightmareCtxNow(),
    drunk,
    zombiesNear,
    // Đợt 6-carsleep: zombie sát xe đập cửa (roll trước ở đây, giờ
    // thắng sẽ cắt giấc — xem carsleep3d.rollCarBangHour3D).
    carBangHour: found.spot === 'vehicle' && carV
      ? rollCarBangHour3D(sleepModalHours, zombiesWithin8m, carV.body, Math.random)
      : null,
    alarmHour: sleepModalAlarm,
    roughNights: sleepSave.roughNights,
  }, Math.random);
  if (sleepModalAlarm !== null) sleepSave.alarmHour = sleepModalAlarm;
  sleepSave.roughNights = r.roughNightsAfter;
  if (found.spot === 'vehicle') sleepSave.carNights++;
  state.gameMinutes += r.sleptMinutes;
  if (state.gameMinutes >= 24 * 60) { state.gameMinutes -= 24 * 60; state.day++; showToast(`🌅 Ngày ${state.day} tại Hà Nội 2026`); }
  if (advanceMedical(r.sleptMinutes)) { triggerGameOver('☣️ Chết vì nhiễm Knox trong lúc ngủ'); return; }
  // Cảm lạnh theo giờ ngủ THỰC (ngủ không chạy runHourlyTick):
  // ngủ ấm chữa cảm (tích chậm một nửa, giảm nhanh gấp đôi);
  // ngủ lạnh thì vẫn tích phơi nhiễm (chậm một nửa).
  {
    const coldSleep = advanceColdForSleep(coldState, r.sleptMinutes / 60, {
      bodyTempC: deep.tempC,
      feelsLikeC: feelsLikeCForDay(state.day, stormWillHappen(state.day)),
      nearHeat: nearHeatNow(),
      // Đợt 6-carsleep: ngủ xe lạnh hơn trong nhà — trừ khi có chăn
      // (1 Vải trong túi, không tốn): ấm như trong nhà cho riêng
      // nhịp ngủ này (xem carsleep3d.hasCarBlanket3D).
      indoors: found.spot !== 'vehicle' || hasCarBlanket3D(countItem(CARSLEEP3D.blanketItemId)),
      onAntibiotics: (m) => antibioticsActive(med3d, m),
      nowMin: startAbs,
    });
    if (coldSleep.hpDelta !== 0) state.hp = Math.max(0, Math.min(state.maxHp, state.hp + coldSleep.hpDelta));
    coldStaminaMult = staminaRegenMultForStage(coldState.stage);
    for (const e of coldSleep.events) showToast(coldEventToast(e));
    if (coldSleep.coughed) combat.alert(player.x, player.z, coldSleep.coughRadius);
  }
  deep.fatigue = Math.max(0, deep.fatigue - r.fatigueRestore);
  state.hp = Math.min(state.maxHp, state.hp + r.hpRestore);
  // Đợt 15 — panic thật: ngủ xả hoảng loạn một nửa; "hoảng sợ" sau
  // ác mộng vẫn là thể lực chỉ còn 50 khi dậy (giữ nguyên như cũ).
  panicSave.panic = panicAfterSleep(panicSave.panic);
  // Đợt 16 — moodstats: ngủ xả stress một nửa + bớt buồn −10 (chán
  // giữ nguyên — ngủ không chữa chán).
  moodSave = moodAfterSleep(moodSave);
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
  if (r.woken && r.wokenBy === 'carBang') parts.push('🔨 Zombie đập cửa xe đánh thức bạn — nó đang đứng sát xe!');
  else if (r.woken) parts.push('🔨 Bị đánh thức bởi tiếng đập cửa — zombie đang ở ngoài cửa!');
  if (r.alarmRang) parts.push(`⏰ Báo thức reo đúng ${String(sleepModalAlarm).padStart(2, '0')}:00`);
  // Đợt 24 smallfixes: báo thức đã đặt mà không reo vì nằm ngoài
  // giấc đã chọn thì nhắc 1 dòng lúc dậy (không thì người chơi dậy
  // 10:00 mà không biết vì sao chuông không kêu). Dậy sớm vì ác
  // mộng / đập cửa thì đã có dòng riêng nên không nhắc thêm.
  else if (sleepModalAlarm !== null && alarmWarning3D(startAbs, sleepModalAlarm, sleepModalHours)) parts.push(`⏰ Báo thức ${String(sleepModalAlarm).padStart(2, '0')}:00 nằm ngoài giấc ${sleepModalHours} tiếng nên không reo`);
  if (r.sore) parts.push('😖 Đau cổ vì ngủ sàn/xe');
  if (r.drunk) parts.push('🍺 Giấc chập chờn vì rượu');
  showToast(parts.join(' · '));
  syncHud(); saveGame(true);
}





/** Nearest butcherable carcass in the current zone (loop6-animals). */
function nearestCarcass(maxD: number = ANIMALS3D.butcherReach): AnimalCarcass3D | null {
  return worldMgr.nearestCarcass(player.x, player.z, maxD);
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

// --- Companion cats (đợt 3) -------------------------------------------
// Mèo hoang (2/quận) thuần bằng Cá tươi / Thịt tươi [E]; mèo thuần
// lượn quanh người chơi, kêu meo meo báo zombie (không kéo zombie
// tới), thỉnh thoảng bắt chuột mang về 1 Thịt tươi, leo được tầng
// trên. Mesh hộp xám tự dựng (không asset mới), nhỏ hơn chó.

function makeCatMesh(): THREE.Group {
  const g = new THREE.Group();
  const coat = new THREE.MeshLambertMaterial({ color: 0x9a9a9a });
  const dark = new THREE.MeshLambertMaterial({ color: 0x5a5a5a });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.2), coat);
  body.position.y = 0.32;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.2), coat);
  head.position.set(0.32, 0.48, 0);
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.05), dark);
  earL.position.set(0.3, 0.62, 0.07);
  earL.rotation.z = 0.15;
  const earR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.05), dark);
  earR.position.set(0.3, 0.62, -0.07);
  earR.rotation.z = 0.15;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), dark);
  tail.position.set(-0.3, 0.5, 0);
  tail.rotation.z = -0.35;
  g.add(body, head, earL, earR, tail);
  for (const [lx, lz] of [[0.18, 0.07], [0.18, -0.07], [-0.18, 0.07], [-0.18, -0.07]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.06), dark);
    leg.position.set(lx, 0.1, lz);
    g.add(leg);
  }
  // Vòng xanh lá dưới chân = mèo ĐÃ thuần (như vòng chó/NPC) —
  // mèo hoang không có vòng, nhận ra ngay từ xa.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.5, 18),
    new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.visible = false;
  g.add(ring);
  g.userData.ring = ring;
  return g;
}

function removeCatMesh(id: number): void {
  const m = catMeshes.get(id);
  if (!m) return;
  scene.remove(m);
  m.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); });
  catMeshes.delete(id);
}

/** Rebuild cat meshes for the current zone (visibility + ring by
 *  tamed state). Stale meshes (dead / removed cats) are dropped. */
function refreshCatMeshes(): void {
  const alive = new Set(cats.filter((c) => c.alive).map((c) => c.id));
  for (const [id] of [...catMeshes]) if (!alive.has(id)) removeCatMesh(id);
  for (const c of cats) {
    if (!c.alive) continue;
    let m = catMeshes.get(c.id);
    if (!m) {
      m = makeCatMesh();
      scene.add(m);
      catMeshes.set(c.id, m);
    }
    m.visible = (c.zone ?? state.zoneSlug) === state.zoneSlug;
    m.position.set(c.x, 0, c.z);
    const ring = m.userData.ring as THREE.Mesh | undefined;
    if (ring) ring.visible = c.tamed;
  }
}

/** Nearest live cat in this zone within [E] reach. */
function nearestCat(): CatState | undefined {
  let best: CatState | undefined;
  let bestD = Infinity;
  for (const c of cats) {
    if (!c.alive || (c.zone ?? state.zoneSlug) !== state.zoneSlug) continue;
    const dist = Math.hypot(c.x - player.x, c.z - player.z);
    if (dist < CAT3D.interactReach && dist < bestD) {
      best = c;
      bestD = dist;
    }
  }
  return best;
}

// --- Chickens + coops (đợt 5) -------------------------------------------
// Gà: mesh hộp trắng/mào đỏ tự dựng (không asset mới), nhỏ hơn mèo.
// Chuồng: hộp gỗ thấp + mái nghiêng + hàng rào thấp (nhận ra ngay là
// chuồng nuôi, không lẫn bẫy).

function makeChickenMesh(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xf2ead8 });
  const red = new THREE.MeshLambertMaterial({ color: 0xc0392b });
  const orange = new THREE.MeshLambertMaterial({ color: 0xe67e22 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.24), white);
  body.position.y = 0.3;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), white);
  head.position.set(0.22, 0.5, 0);
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.04), red);
  comb.position.set(0.22, 0.62, 0);
  const beak = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.06), orange);
  beak.position.set(0.34, 0.48, 0);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.2), white);
  tail.position.set(-0.22, 0.42, 0);
  tail.rotation.z = 0.5;
  g.add(body, head, comb, beak, tail);
  for (const [lx, lz] of [[0.1, 0.07], [0.1, -0.07], [-0.1, 0.07], [-0.1, -0.07]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.04), orange);
    leg.position.set(lx, 0.09, lz);
    g.add(leg);
  }
  // Vòng xanh lá dưới chân = gà ĐÃ thuần (như vòng chó/mèo/NPC) —
  // gà hoang không có vòng, nhận ra ngay từ xa.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.42, 18),
    new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.visible = false;
  g.add(ring);
  g.userData.ring = ring;
  return g;
}

function makeCoopMesh(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a2b });
  const darkWood = new THREE.MeshLambertMaterial({ color: 0x6b4423 });
  const roof = new THREE.MeshLambertMaterial({ color: 0x7a4a21 });
  // Hộp chuồng thấp 1,6 × 0,7 × 1,2 m + mái nghiêng.
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 1.2), wood);
  box.position.y = 0.35;
  const roofTop = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 1.4), roof);
  roofTop.position.y = 0.78;
  roofTop.rotation.z = 0.12;
  g.add(box, roofTop);
  // Cửa chuồng (ô vuông tối phía trước) + hàng rào thấp 3 mặt.
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 0.4), darkWood);
  door.position.set(0.82, 0.25, 0);
  g.add(door);
  for (const [fx, fz, ry] of [[0, 0.85, 0], [0, -0.85, 0], [-1.05, 0, Math.PI / 2]] as const) {
    const fence = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.35, 0.05), darkWood);
    fence.position.set(fx, 0.18, fz);
    fence.rotation.y = ry;
    g.add(fence);
  }
  return g;
}

function removeChickenMesh(id: number): void {
  const m = chickenMeshes.get(id);
  if (!m) return;
  scene.remove(m);
  m.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); });
  chickenMeshes.delete(id);
}

/** Rebuild chicken meshes for the current zone (visibility + ring by
 *  tamed state). Stale meshes (dead / removed chickens) are dropped. */
function refreshChickenMeshes(): void {
  const alive = new Set(chickens.filter((c) => c.alive).map((c) => c.id));
  for (const [id] of [...chickenMeshes]) if (!alive.has(id)) removeChickenMesh(id);
  for (const c of chickens) {
    if (!c.alive) continue;
    let m = chickenMeshes.get(c.id);
    if (!m) {
      m = makeChickenMesh();
      scene.add(m);
      chickenMeshes.set(c.id, m);
    }
    m.visible = (c.zone ?? state.zoneSlug) === state.zoneSlug;
    m.position.set(c.x, 0, c.z);
    const ring = m.userData.ring as THREE.Mesh | undefined;
    if (ring) ring.visible = c.tamed;
  }
}

function removeCoopMesh(id: number): void {
  const m = coopMeshes.get(id);
  if (!m) return;
  scene.remove(m);
  m.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); });
  coopMeshes.delete(id);
}

/** Rebuild coop meshes for the current zone. Stale meshes (removed
 *  coops) are dropped. */
function refreshCoopMeshes(): void {
  const ids = new Set(coops.map((k) => k.id));
  for (const [id] of [...coopMeshes]) if (!ids.has(id)) removeCoopMesh(id);
  for (const k of coops) {
    let m = coopMeshes.get(k.id);
    if (!m) {
      m = makeCoopMesh();
      scene.add(m);
      coopMeshes.set(k.id, m);
    }
    m.visible = (k.zone ?? state.zoneSlug) === state.zoneSlug;
    m.position.set(k.x, 0, k.z);
  }
}

/** Nearest live chicken in this zone within [E] reach. */
function nearestChicken(): ChickenState3D | undefined {
  let best: ChickenState3D | undefined;
  let bestD = Infinity;
  for (const c of chickens) {
    if (!c.alive || (c.zone ?? state.zoneSlug) !== state.zoneSlug) continue;
    const dist = Math.hypot(c.x - player.x, c.z - player.z);
    if (dist < CHICKEN3D.interactReach && dist < bestD) {
      best = c;
      bestD = dist;
    }
  }
  return best;
}

/** Nearest coop in this zone within [E] reach. */
function nearestCoop(): CoopState3D | undefined {
  let best: CoopState3D | undefined;
  let bestD = Infinity;
  for (const k of coops) {
    if ((k.zone ?? state.zoneSlug) !== state.zoneSlug) continue;
    const dist = Math.hypot(k.x - player.x, k.z - player.z);
    if (dist < CHICKEN3D.interactReach && dist < bestD) {
      best = k;
      bestD = dist;
    }
  }
  return best;
}

/** Mèo bắt được chuột: giao 1 Thịt tươi cho người chơi ('player')
 *  hoặc túi đầy nên mèo tự ăn ('full'). */
function deliverCatCatch(_c: CatState): 'player' | 'full' {
  if (addItem(CAT3D.catchItemId, 1)) return 'player';
  return 'full';
}

// --- Dog fetch (loop13-dogfetch) -------------------------------------------
// Nguồn lượm của chó: xác zombie chưa lục hết + thùng tiếp tế chưa
// mở, NGOÀI TRỜI, cùng quận, trong DOG3D.fetchRadius từ người chơi.
// Tủ trong nhà KHÔNG lượm được: chó đi theo isBlocked = footprint
// nhà + nước nên không vào được trong nhà (kể cả rescue — điểm
// rescue trong nhà cũng bị footprint chặn), vì vậy host chỉ liệt kê
// nguồn ngoài footprint. Xác trong nhà (zombie chết trong nhà) cũng
// bị loại bằng cùng 1 kiểm tra.

/** Nguồn lượm gần (x, z), sắp gần trước. Không có side effect
 *  (find/prompt [E] gọi mỗi frame) — chỉ đọc loot, không roll. */
function fetchSourcesNear(x: number, z: number, radius: number): DogFetchSource[] {
  if (!currentMap) return [];
  const out: DogFetchSource[] = [];
  for (const c of corpses) {
    if (c.zone !== state.zoneSlug || isCorpseExpired(c.dayDied, state.day)) continue;
    const d = Math.hypot(c.x - x, c.z - z);
    if (d > radius) continue;
    if (hitBuildingFast(currentMap, c.x, c.z)) continue;
    // Xác thối theo ngày: đồ ăn ôi từ ngày 2, còn 1 nửa từ ngày 3 —
    // xác không còn gì (sau lọc tuổi) thì không phải nguồn.
    if (corpseLootForAge(c.loot, corpseAgeDays(c.dayDied, state.day)).length === 0) continue;
    out.push({ key: `corpse:${c.id}`, label: `Xác zombie (${corpseRoleLabel3D(c.role)})`, x: c.x, z: c.z, zone: c.zone, d });
  }
  for (const c of supplyDrops) {
    if (c.zone !== state.zoneSlug || c.opened || c.loot.length === 0) continue;
    const d = Math.hypot(c.x - x, c.z - z);
    if (d > radius) continue;
    if (hitBuildingFast(currentMap, c.x, c.z)) continue;
    out.push({ key: `supplydrop:${c.id}`, label: `Thùng tiếp tế (${c.area})`, x: c.x, z: c.z, zone: c.zone, d });
  }
  out.sort((a, b) => a.d - b.d);
  return out;
}

/** Chó lấy 1 món nhẹ từ nguồn (gọi khi chó tới nơi — tickDogFetch3D
 *  chặng 'go'). Trả id món đã lấy (qty 1), null khi nguồn trống /
 *  không còn món vừa túi chó. Thứ tự an toàn: chọn món → cho vào
 *  túi chó TRƯỚC → mới trừ khỏi nguồn (cho vào túi thất bại thì
 *  nguồn nguyên vẹn, không mất đồ). Lấy xong mà nguồn hết đồ thì
 *  dọn nguồn như khi người chơi lục hết (xác biến mất / thùng đánh
 *  dấu đã mở) + xóa cache modal cũ để lần mở sau đọc từ nguồn. */
function fetchTakeFromSource(d: DogState, key: string): string | null {
  const weightOf = (id: string): number => ITEMS[id]?.weight ?? 0.2;
  const room = fetchBagRoomKg3D(d, weightOf);
  if (room <= 0) return null;
  const corpseMatch = /^corpse:(\d+)$/.exec(key);
  if (corpseMatch) {
    const c = corpses.find((cc) => cc.id === Number(corpseMatch[1]));
    if (!c || c.zone !== state.zoneSlug) return null;
    c.loot = corpseLootForAge(c.loot, corpseAgeDays(c.dayDied, state.day));
    const itemId = pickFetchItem3D(c.loot, weightOf, room);
    if (!itemId) return null;
    if (!dogBagAdd3D(d.bag, itemId, 1, weightOf)) return null;
    const st = c.loot.find((s) => s.id === itemId);
    if (st) {
      st.qty -= 1;
      if (st.qty <= 0) c.loot.splice(c.loot.indexOf(st), 1);
    }
    containerLootCache.delete(key);
    if (c.loot.length === 0) {
      corpses.splice(corpses.indexOf(c), 1);
      refreshCorpseVisuals();
    }
    dogVersion++;
    saveGame(true);
    return itemId;
  }
  const dropMatch = /^supplydrop:(\d+)$/.exec(key);
  if (dropMatch) {
    const crate = supplyDrops.find((cc) => cc.id === Number(dropMatch[1]));
    if (!crate || crate.opened || crate.loot.length === 0) return null;
    const itemId = pickFetchItem3D(crate.loot, weightOf, room);
    if (!itemId) return null;
    if (!dogBagAdd3D(d.bag, itemId, 1, weightOf)) return null;
    const st = crate.loot.find((s) => s.id === itemId);
    if (st) {
      st.qty -= 1;
      if (st.qty <= 0) crate.loot.splice(crate.loot.indexOf(st), 1);
    }
    containerLootCache.delete(key);
    if (crate.loot.length === 0) {
      openSupplyDrop(crate);
      refreshSupplyDropVisuals();
    }
    dogVersion++;
    saveGame(true);
    return itemId;
  }
  return null;
}

/** Giao món chó mang về cho người chơi (gọi khi chó về tới nơi —
 *  tickDogFetch3D chặng 'back'). 'player' = vào túi người (trừ
 *  khỏi túi chó + spoil clock như khi tự lục được); 'bag' = túi
 *  người đầy, món ở lại túi chó (lấy ở modal chó). */
function deliverFetchToPlayer(d: DogState, itemId: string): 'player' | 'bag' {
  if (inv.add(itemId, 1)) {
    dogBagRemove3D(d.bag, itemId, 1);
    // loop7-seasonal: mùa nồm thì đồ lục được đã "cũ" sẵn 1 ngày,
    // như khi tự tay lục (xem handler Lấy trong renderLootModal).
    if (isHumidSeasonDay(state.day)) noteAcquired3D(cookingSpoil, itemId, state.day - 1);
    dogVersion++;
    syncHud();
    saveGame(true);
    return 'player';
  }
  return 'bag';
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

/** Zone-entry cat bookkeeping (đợt 3 — như chó): mèo thuần đi theo
 *  người chơi qua đổi quận (zone ghi lại + dịch tới cạnh người
 *  chơi), mèo hoang top-up 2/quận. Mèo hoang spawn cùng điểm road
 *  như chó (pickDogSpawnSpot — chỉ là điểm đường ≥30m, không phải
 *  riêng chó). */
function ensureCatsForZone(zone: string): void {
  if (!currentMap) return;
  let slot = 0;
  for (const c of cats) {
    if (!c.alive || !c.tamed) continue;
    c.zone = zone;
    const a = slot++ * 2.1 + 0.6;
    c.x = player.x + Math.cos(a) * (CAT3D.prowlRadius + 0.8);
    c.z = player.z + Math.sin(a) * (CAT3D.prowlRadius + 0.8);
    c.tx = c.x;
    c.tz = c.z;
  }
  const need = CAT3D.perZone - wildCatCountForZone(cats, zone);
  for (let i = 0; i < need; i++) {
    const spot = pickDogSpawnSpot();
    if (!spot) break;
    cats.push(newCat3D(nextCatId++, spot.x, spot.z, zone, Math.random));
  }
  if (need > 0) catVersion++;
  refreshCatMeshes();
}

/** Zone-entry chicken bookkeeping (runs on loadZone, like
 *  ensureCatsForZone): wild chickens top up to 3 per zone. Tamed
 *  chickens do NOT travel (they stay in their zone/coop, unlike
 *  dogs/cats), so no zone rewrite here. */
function ensureChickensForZone(zone: string): void {
  if (!currentMap) return;
  const need = CHICKEN3D.perZone - wildChickenCountForZone(chickens, zone);
  for (let i = 0; i < need; i++) {
    const spot = pickDogSpawnSpot();
    if (!spot) break;
    chickens.push(newChicken3D(nextChickenId++, spot.x, spot.z, zone, Math.random));
  }
  if (need > 0) chickenVersion++;
  refreshChickenMeshes();
  refreshCoopMeshes();
}

/** Per-frame dog step (called from animate's playing gate, right
 *  after the zombie loop): follow/wander/flee + bark + zombie
 *  bites + mesh pose. Dead dogs drop their bag back into the
 *  player's bag as far as it fits (leftovers are lost — the toast
 *  names them, so nothing vanishes silently). */

// --- Dog modal ---------------------------------------------------------------
let activeDog: DogState | null = null;

function openDogModal(d: DogState): void {
  activeDog = d;
  closeAllModals();
  modalDog.style.display = 'flex';
  renderDogModal();
}

/** UI đợt 14 — tìm kiếm + sắp xếp modal chó: mỗi phía (túi của bạn
 *  / túi chó) có ô tìm kiếm + dropdown Sắp xếp riêng, tái dùng
 *  INV_SORTS + comparator của loot đợt 10 và inv2Match (tìm theo
 *  tên/id, không phân biệt hoa thường) — cùng mẫu barter đợt 13;
 *  túi chó thường ngắn nhưng làm cả 2 cho nhất quán; sort chỉ đổi
 *  cách hiển thị, inv.stacks / d.bag gốc không đổi; tìm kiếm + sort
 *  nhớ theo phiên, không lưu save, không bump v5. Không đổi logic
 *  túi chó (cap 4 kg, "Gửi" 1 cái mỗi lần), không đổi kho chó. */
const dogSort: { player: InvSortId; bag: InvSortId } = { player: 'added', bag: 'added' };
const dogFilter: { player: Inv2Filter; bag: Inv2Filter } = {
  player: { q: '', cat: 'all' },
  bag: { q: '', cat: 'all' },
};
/** Đồng bộ dropdown Sắp xếp 1 phía của modal chó — cùng mẫu
 *  renderBarterSort (option nạp 1 lần; select nằm ngoài list render
 *  lại nên không mất focus/selection). */
function renderDogSort(side: 'player' | 'bag'): void {
  const sel = document.getElementById(side === 'player' ? 'dog-sort-player' : 'dog-sort-bag') as HTMLSelectElement | null;
  if (!sel) return; // HTML cũ lệch cache thì chỉ mất sort, không throw
  if (sel.options.length === 0) {
    sel.innerHTML = INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    sel.addEventListener('change', () => { dogSort[side] = sel.value as InvSortId; renderDogModal(); });
  }
  sel.value = dogSort[side];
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
  // loop13-dogfetch: nút sai đi lượm — cùng luật với entry Shift+[E]
  // (fetchBlockReason3D), nhãn ghi rõ nguồn gần nhất sẽ lượm.
  // Guard null: index.html không hash như JS — người chơi giữ bản
  // HTML cache cũ (chưa có nút này) mà JS mới thì modal vẫn mở
  // được, chỉ thiếu nút lượm (Shift+[E] vẫn chạy).
  const fetchBtn = document.getElementById('btn-dog-fetch') as HTMLButtonElement | null;
  if (fetchBtn) {
    const fetchReason = fetchBlockReason3D(d, nowAbsMin(), playerFloor);
    const fetchRoom = fetchBagRoomKg3D(d, (id) => ITEMS[id]?.weight ?? 0.2);
    const fetchSrc = !fetchReason && fetchRoom > 0 ? fetchSourcesNear(player.x, player.z, DOG3D.fetchRadius)[0] ?? null : null;
    if (d.fetch) {
      fetchBtn.disabled = true;
      fetchBtn.textContent = `🐕 ${d.name} đang đi lượm...`;
    } else if (fetchReason === 'đói') {
      fetchBtn.disabled = true;
      fetchBtn.textContent = '🐕 Chó đang đói — cho ăn trước đã';
    } else if (fetchReason === 'đang nghỉ') {
      fetchBtn.disabled = true;
      fetchBtn.textContent = '🐕 Chó cần nghỉ một lúc đã';
    } else if (fetchReason === 'trên tầng') {
      fetchBtn.disabled = true;
      fetchBtn.textContent = '🐕 Chó không leo cầu thang được';
    } else if (fetchRoom <= 0) {
      fetchBtn.disabled = true;
      fetchBtn.textContent = '🐕 Túi chó đã đầy';
    } else if (!fetchSrc) {
      fetchBtn.disabled = true;
      fetchBtn.textContent = '🐕 Sai đi lượm (không có xác/thùng gần đây)';
    } else {
      fetchBtn.disabled = false;
      fetchBtn.textContent = `🐕 Sai đi lượm ${fetchSrc.label}`;
    }
  }
  // UI đợt 14 — tìm kiếm + sắp xếp 2 phía (cùng mẫu barter đợt 13):
  // lọc bằng inv2Match rồi sort bằng compareInvStacks; filter trả
  // mảng mới nên sort không động inv.stacks / d.bag gốc; Thứ tự nhặt
  // giữ nguyên thứ tự túi / thứ tự gửi vào túi chó.
  renderDogSort('player');
  renderDogSort('bag');
  const playerShown = inv.stacks.filter((st) => ITEMS[st.id] && inv2Match(st.id, dogFilter.player));
  if (dogSort.player !== 'added') playerShown.sort((a, b) => compareInvStacks(a, b, dogSort.player, ITEMS));
  const bagShown = d.bag.filter((st) => ITEMS[st.id] && inv2Match(st.id, dogFilter.bag));
  if (dogSort.bag !== 'added') bagShown.sort((a, b) => compareInvStacks(a, b, dogSort.bag, ITEMS));
  const playerList = document.getElementById('dog-player-list')!;
  playerList.innerHTML = playerShown.length === 0
    ? (dogFilter.player.q.trim()
      ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Không món nào khớp “${dogFilter.player.q.trim()}” — thử từ khác.</div>`
      : '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Túi bạn đang trống.</div>')
    : playerShown.map((st) => {
      const it = ITEMS[st.id];
      const fits = w + (it?.weight ?? 0.2) <= DOG3D.bagCapKg + 1e-9;
      return `<div data-dog-id="${st.id}" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #22303f;"><span>${it?.name ?? st.id} ×${st.qty} (${(it?.weight ?? 0.2).toFixed(1)} kg/cái)</span><button class="sm-btn" data-dog-give="${st.id}" ${fits ? '' : 'disabled'}>Gửi</button></div>`;
    }).join('');
  const bagList = document.getElementById('dog-bag-list')!;
  bagList.innerHTML = bagShown.length === 0
    ? (dogFilter.bag.q.trim()
      ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Không món nào khớp “${dogFilter.bag.q.trim()}” — thử từ khác.</div>`
      : '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Túi chó đang trống.</div>')
    : bagShown.map((st) => {
      const it = ITEMS[st.id];
      return `<div data-dog-id="${st.id}" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #22303f;"><span>${it?.name ?? st.id} ×${st.qty}</span><button class="sm-btn" data-dog-take="${st.id}">Lấy</button></div>`;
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
  // loop13-dogfetch: sai chó đi lượm từ modal — cùng lệnh với
  // Shift+[E] (tryFetchCommand3D), modal đóng lại để thấy chó chạy đi.
  if (t.id === 'btn-dog-fetch') {
    if (tryFetchCommand3D(buildInteractCtx())) {
      closeAllModals();
      activeDog = null;
    }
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
    // UI đợt 17 — stack >= 2 thì hỏi số lượng (tái dùng popup
    // dragqty), stack 1 cái thì gửi luôn như cũ.
    const giveQty = countItem(give);
    if (dragNeedsQtyChoice(giveQty)) {
      openLootQtyPopup('dogGive', -1, give, ITEMS[give]?.name ?? give, giveQty, `🐕 Gửi cho ${d.name}`, (e as MouseEvent).clientX, (e as MouseEvent).clientY);
      return;
    }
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
    const takeSt = d.bag.find((s) => s.id === take);
    if (!takeSt) return;
    // UI đợt 17 — stack >= 2 thì hỏi số lượng (tái dùng popup
    // dragqty), stack 1 cái thì lấy luôn như cũ.
    if (dragNeedsQtyChoice(takeSt.qty)) {
      openLootQtyPopup('dogTake', -1, take, ITEMS[take]?.name ?? take, takeSt.qty, `📥 Lấy từ túi ${d.name}`, (e as MouseEvent).clientX, (e as MouseEvent).clientY);
      return;
    }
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


// --- Cat modal (đợt 3) ------------------------------------------------------
let activeCat: CatState | null = null;

function openCatModal(c: CatState): void {
  activeCat = c;
  closeAllModals();
  modalCat.style.display = 'flex';
  renderCatModal();
}

function renderCatModal(): void {
  const c = activeCat;
  if (!c) return;
  document.getElementById('cat-title')!.textContent = `🐱 ${c.name} — Mèo đồng hành`;
  document.getElementById('cat-sub')!.textContent =
    `Máu ${c.hp}/${CAT3D.hpMax} · Đói ${Math.round(c.hunger)}/100${c.hunger <= 24 ? ' — SẮP ĐÓI, cho ăn Cá/Thịt tươi kẻo nó bỏ đi!' : ''} · Kêu meo báo zombie trong ${CAT3D.meowRadius}m (KHÔNG kéo zombie tới) · Bắt chuột mang về 1 Thịt tươi · Đói −${CAT3D.hungerPerHour}/giờ`;
  const feedBtn = document.getElementById('btn-cat-feed') as HTMLButtonElement;
  const fish = countItem('fish');
  const meat = countItem('raw_meat');
  feedBtn.disabled = fish <= 0 && meat <= 0;
  const food = fish > 0 ? 'Cá tươi' : 'Thịt tươi';
  feedBtn.textContent = `🐟 Cho ăn ${food} (+${CAT3D.hungerFeedRestore} Đói) — có Cá ${fish} / Thịt ${meat}`;
}

modalCat.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('button') as HTMLElement | null;
  if (!t || !activeCat) return;
  const c = activeCat;
  if (t.id === 'btn-cat-feed') {
    // Cá tươi ưu tiên (ưa thích, 50% thuần/vòng), Thịt tươi dự phòng.
    const food = countItem('fish') > 0 ? 'fish' : 'raw_meat';
    if (countItem(food) <= 0) return;
    if (c.tamed) {
      feedTamedCat3D(c);
    } else {
      const r = feedCat3D(c, Math.random());
      if (r.tamed) showToast(`🐱 ${c.name} đã thuần! Nó sẽ lượn quanh bạn, kêu meo báo zombie và bắt chuột mang về.`);
    }
    removeItem(food, 1);
    catVersion++;
    renderCatModal();
    playLootChime();
    syncHud(); saveGame(true);
    return;
  }
  if (t.id === 'btn-cat-release') {
    releaseCat3D(c);
    catVersion++;
    closeAllModals();
    activeCat = null;
    refreshCatMeshes();
    playLootChime();
    showToast(`🚶 Đã thả ${c.name} về hoang dã — nó ở lại quận này, cho ăn lại được.`);
    syncHud(); saveGame(true);
    return;
  }
});


// --- Chicken + coop modals (đợt 5) ---------------------------------------
let activeChicken: ChickenState3D | null = null;
let activeCoop: CoopState3D | null = null;

function openChickenModal(c: ChickenState3D): void {
  activeChicken = c;
  closeAllModals();
  modalChicken.style.display = 'flex';
  renderChickenModal();
}

function renderChickenModal(): void {
  const c = activeChicken;
  if (!c) return;
  const sex = c.sex === 'hen' ? 'Gà mái' : 'Gà trống';
  const age = c.ageDays < CHICKEN3D.adultAgeDays
    ? `gà con (${c.ageDays} ngày)`
    : c.ageDays > CHICKEN3D.oldAgeDays ? `GIÀ (${c.ageDays} ngày, đã ngừng đẻ)` : `${c.ageDays} ngày tuổi`;
  document.getElementById('chicken-title')!.textContent = `🐔 ${c.name} — ${sex}`;
  document.getElementById('chicken-sub')!.textContent =
    `Máu ${c.hp}/${CHICKEN3D.hpMax} · ${age} · Đói ${Math.round(c.hunger)}/100 · Khát ${Math.round(c.thirst)}/100${c.sick ? ' · 🤒 ĐANG BỆNH (dọn chuồng sạch ≥ 60% + ăn no 12 giờ để khỏi)' : ''}${c.hunger <= 24 || c.thirst <= 24 ? ' — SẮP CHẾT ĐÓI/KHÁT, cho ăn Gạo ngay!' : ''} · Đói −${CHICKEN3D.hungerPerHour}/giờ · Khát −${CHICKEN3D.thirstPerHour}/giờ${c.coopId != null ? ' · 🛖 trong chuồng' : ' · lang thang (cần chuồng để đẻ trứng)'}`;
  const feedBtn = document.getElementById('btn-chicken-feed') as HTMLButtonElement;
  const rice = countItem('rice');
  feedBtn.disabled = rice <= 0;
  feedBtn.textContent = `🍚 Cho ăn Gạo (+${CHICKEN3D.hungerFeedRestore} Đói) — có Gạo ${rice}`;
  const butcherBtn = document.getElementById('btn-chicken-butcher') as HTMLButtonElement;
  butcherBtn.textContent = `🔪 Thịt gà lấy ${butcherChicken3D(c)} Thịt gà`;
}

modalChicken.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('button') as HTMLElement | null;
  if (!t || !activeChicken) return;
  const c = activeChicken;
  if (t.id === 'btn-chicken-feed') {
    if (countItem('rice') <= 0) return;
    feedTamedChicken3D(c);
    removeItem('rice', 1);
    chickenVersion++;
    renderChickenModal();
    playLootChime();
    syncHud(); saveGame(true);
    return;
  }
  if (t.id === 'btn-chicken-butcher') {
    const meat = butcherChicken3D(c);
    if (meat <= 0) return;
    c.alive = false;
    if (addItem('raw_meat', meat)) {
      addXp('survival', CHICKEN3D.butcherXp);
      showToast(`🔪 Đã thịt ${c.name} lấy ${meat} Thịt gà!`);
    } else {
      // Túi đầy: addItem all-or-nothing nên gà chưa bị thịt.
      c.alive = true;
      showToast('⚠️ Túi quá nặng — không mang nổi thịt gà!');
      return;
    }
    chickenVersion++;
    closeAllModals();
    activeChicken = null;
    refreshChickenMeshes();
    playLootChime();
    syncHud(); saveGame(true);
    return;
  }
  if (t.id === 'btn-chicken-release') {
    releaseChicken3D(c);
    chickenVersion++;
    closeAllModals();
    activeChicken = null;
    refreshChickenMeshes();
    playLootChime();
    showToast(`🚶 Đã thả ${c.name} về hoang dã — nó ở lại quận này, cho ăn Gạo lại được.`);
    syncHud(); saveGame(true);
    return;
  }
});

function openCoopModal(k: CoopState3D): void {
  activeCoop = k;
  closeAllModals();
  modalCoop.style.display = 'flex';
  renderCoopModal();
}

function renderCoopModal(): void {
  const k = activeCoop;
  if (!k) return;
  const n = coopChickenCount(chickens, k.id);
  document.getElementById('coop-title')!.textContent = `🛖 Chuồng gà (${n}/${CHICKEN3D.coopCapacity} gà)`;
  document.getElementById('coop-sub')!.textContent =
    `Trứng trong chuồng: ${k.eggs}/${CHICKEN3D.coopEggCap} · Thức ăn: ${k.feedKg.toFixed(1)}/${CHICKEN3D.feederCapKg} kg · Nước: ${Math.round(k.water)}/${CHICKEN3D.troughCap} · Sạch: ${Math.round(k.cleanliness)}%${k.cleanliness < CHICKEN3D.sickCleanliness ? ' — ⚠️ BẨN, gà dễ bệnh!' : ''} · Gà mái đẻ 90%/ngày khi no + khỏe`;
  const feedBtn = document.getElementById('btn-coop-feed') as HTMLButtonElement;
  const rice = countItem('rice');
  feedBtn.disabled = rice <= 0 || k.feedKg >= CHICKEN3D.feederCapKg;
  feedBtn.textContent = `🍚 Đổ 1 Gạo vào máng (+${CHICKEN3D.feedKgPerRice} kg) — có Gạo ${rice}`;
  const waterBtn = document.getElementById('btn-coop-water') as HTMLButtonElement;
  const bottles = countItem('water_bottle');
  waterBtn.disabled = bottles <= 0 || k.water >= CHICKEN3D.troughCap;
  waterBtn.textContent = `💧 Đổ 1 Chai nước vào máng (+${CHICKEN3D.waterPerBottle}) — có Chai ${bottles}`;
  const eggsBtn = document.getElementById('btn-coop-eggs') as HTMLButtonElement;
  eggsBtn.disabled = k.eggs <= 0;
  eggsBtn.textContent = `🥚 Thu ${k.eggs} trứng`;
  const cleanBtn = document.getElementById('btn-coop-clean') as HTMLButtonElement;
  cleanBtn.disabled = k.cleanliness >= 100;
  cleanBtn.textContent = '🧹 Dọn chuồng (sạch 100%)';
}

modalCoop.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('button') as HTMLElement | null;
  if (!t || !activeCoop) return;
  const k = activeCoop;
  if (t.id === 'btn-coop-feed') {
    if (countItem('rice') <= 0) return;
    const added = feedCoop3D(k, CHICKEN3D.feedKgPerRice);
    if (added <= 0) return;
    removeItem('rice', 1);
    chickenVersion++;
    renderCoopModal();
    playLootChime();
    syncHud(); saveGame(true);
    return;
  }
  if (t.id === 'btn-coop-water') {
    if (countItem('water_bottle') <= 0) return;
    const added = waterCoop3D(k, CHICKEN3D.waterPerBottle);
    if (added <= 0) return;
    removeItem('water_bottle', 1);
    chickenVersion++;
    renderCoopModal();
    playLootChime();
    syncHud(); saveGame(true);
    return;
  }
  if (t.id === 'btn-coop-eggs') {
    const n = collectEggs3D(k);
    if (n <= 0) return;
    let got = 0;
    for (let i = 0; i < n; i++) {
      if (addItem('egg', 1)) got++;
      else break;
    }
    if (got < n) {
      // Túi đầy giữa chừng: trả trứng chưa lấy lại chuồng.
      k.eggs += n - got;
      showToast(`🥚 Thu được ${got}/${n} trứng — túi đầy, ${n - got} trứng còn trong chuồng!`);
    } else {
      showToast(`🥚 Thu ${got} trứng từ chuồng! Ăn sống hoặc luộc [K] (+25 Đói).`);
    }
    chickenVersion++;
    renderCoopModal();
    playLootChime();
    syncHud(); saveGame(true);
    return;
  }
  if (t.id === 'btn-coop-clean') {
    cleanCoop3D(k);
    chickenVersion++;
    renderCoopModal();
    playLootChime();
    showToast('🧹 Đã dọn chuồng sạch 100% — gà bệnh sẽ khỏi sau 12 giờ ăn no.');
    syncHud(); saveGame(true);
    return;
  }
});


// --- Map marks modals + compass (đợt 6) -------------------------------------
let activeMark: MapMark3D | null = null; // marker đang sửa (null = thêm mới)
let pendingMarkX = 0, pendingMarkZ = 0; // điểm click trên map cho marker mới
let pendingMarkKind: MapMarkKind = 'home';

function markZoneName(): string {
  const zId = SLUG_TO_ZONE[state.zoneSlug] ?? 'hoang_cau';
  return ZONES[zId].name;
}

/** Mở modal thêm marker tại điểm (x, z) trên map. Đủ 8 marker thì mở
 *  luôn danh sách để người chơi xóa bớt thay vì im lặng. */
function openMarkModalAt(x: number, z: number): void {
  if (!currentMap || !modalMark) return;
  if (mapMarks.length >= MAPMARK3D.maxMarks) {
    showToast(`📍 Đã đủ ${MAPMARK3D.maxMarks} marker — xóa bớt 1 cái rồi đặt lại!`);
    // Mở danh sách CHẮC CHẮN (không dùng toggleModal: nếu list đang
    // mở sẵn thì toggle sẽ ĐÓNG nó — bug bắt được bằng autotest
    // `mapmark`, bước xóa trước đó để list mở).
    renderMarkListModal();
    closeAllModals();
    modalMarkList.style.display = 'flex';
    return;
  }
  activeMark = null;
  pendingMarkX = x; pendingMarkZ = z; pendingMarkKind = 'home';
  renderMarkModal();
  toggleModal(modalMark);
}

/** Mở modal sửa 1 marker có sẵn (từ danh sách). */
function openMarkModalEdit(m: MapMark3D): void {
  if (!modalMark) return;
  activeMark = m;
  pendingMarkX = m.x; pendingMarkZ = m.z; pendingMarkKind = m.kind;
  renderMarkModal();
  toggleModal(modalMark);
}

function renderMarkModal(): void {
  const title = document.getElementById('mark-title')!;
  const sub = document.getElementById('mark-sub')!;
  const input = document.getElementById('mark-name') as HTMLInputElement;
  const delBtn = document.getElementById('btn-mark-del') as HTMLButtonElement;
  const street = currentMap ? nearestStreetName(currentMap, pendingMarkX, pendingMarkZ) : '';
  const defName = defaultMarkName3D(street, markZoneName());
  if (activeMark) {
    title.textContent = `✏️ Sửa marker — ${activeMark.name}`;
    sub.textContent = `${MAPMARK_KINDS[activeMark.kind].icon} ${markZoneName()} · (${Math.round(activeMark.x)}, ${Math.round(activeMark.z)})`;
    input.value = activeMark.name;
    delBtn.style.display = '';
  } else {
    title.textContent = '📍 Đặt marker mới';
    sub.textContent = `Tại (${Math.round(pendingMarkX)}, ${Math.round(pendingMarkZ)}) · ${markZoneName()} — tên mặc định: ${defName}`;
    input.value = defName;
    delBtn.style.display = 'none';
  }
  document.querySelectorAll('#mark-kinds button[data-kind]').forEach((b) => {
    b.classList.toggle('active', (b as HTMLElement).getAttribute('data-kind') === pendingMarkKind);
  });
}

function saveMarkModal(): void {
  const input = document.getElementById('mark-name') as HTMLInputElement;
  if (activeMark) {
    renameMapMark3D(mapMarks, activeMark.id, input.value);
    setMarkKind3D(mapMarks, activeMark.id, pendingMarkKind);
    showToast(`📍 Đã sửa marker: ${activeMark.name}`);
  } else {
    const street = currentMap ? nearestStreetName(currentMap, pendingMarkX, pendingMarkZ) : '';
    const name = sanitizeMarkName3D(input.value, defaultMarkName3D(street, markZoneName()));
    const r = addMapMark3D(mapMarks, newMapMark3D(nextMarkId++, pendingMarkX, pendingMarkZ, state.zoneSlug, name, pendingMarkKind));
    if (!r.ok) { showToast(`📍 ${r.reason}`); return; }
    showToast(`📍 Đã đặt marker ${MAPMARK_KINDS[pendingMarkKind].icon} ${name} — la bàn 🧭 trên HUD chỉ đường tới đó!`);
  }
  closeAllModals();
  playLootChime(); refreshCompass(); syncHud(); saveGame(true);
}

function deleteActiveMark(): void {
  if (!activeMark) return;
  const name = activeMark.name;
  deleteMapMark3D(mapMarks, activeMark.id);
  if (targetMarkId === activeMark.id) targetMarkId = null;
  activeMark = null;
  closeAllModals();
  showToast(`📍 Đã xóa marker ${name}.`);
  refreshCompass(); syncHud(); saveGame(true);
}

if (modalMark) modalMark.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('button') as HTMLElement | null;
  if (!t) return;
  const kind = t.getAttribute('data-kind') as MapMarkKind | null;
  if (kind) {
    pendingMarkKind = kind;
    document.querySelectorAll('#mark-kinds button[data-kind]').forEach((b) => {
      b.classList.toggle('active', (b as HTMLElement).getAttribute('data-kind') === kind);
    });
    return;
  }
  if (t.id === 'btn-mark-save') saveMarkModal();
  else if (t.id === 'btn-mark-del') deleteActiveMark();
});

/** Tên marker do người chơi gõ có thể chứa ký tự HTML — escape khi
 *  render vào danh sách (innerHTML) để không vỡ layout / chèn thẻ. */
function escapeMarkText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Vẽ danh sách marker: quận hiện tại trước, rồi các quận khác. */
function renderMarkListModal(): void {
  const body = document.getElementById('marklist-body');
  if (!body) return;
  if (mapMarks.length === 0) {
    body.innerHTML = '<div class="modal-sub">Chưa có marker nào — mở map [M] rồi click vào điểm muốn đánh dấu (tối đa 8).</div>';
    return;
  }
  const rows = [...mapMarks].sort((a, b) => (a.zone === state.zoneSlug ? 0 : 1) - (b.zone === state.zoneSlug ? 0 : 1) || a.id - b.id);
  body.innerHTML = rows.map((m) => {
    const k = MAPMARK_KINDS[m.kind];
    const d = Math.round(Math.hypot(m.x - player.x, m.z - player.z));
    const zone = ZONES[SLUG_TO_ZONE[m.zone] ?? 'hoang_cau']?.name ?? m.zone;
    const isTarget = targetMarkId === m.id;
    const here = m.zone === state.zoneSlug;
    return `<div class="inv-row"><b>${k.icon} ${escapeMarkText(m.name)}</b><small>${k.label} · ${zone}${here ? ` · ${d}m` : ' · quận khác'}</small><span class="inv-acts">`
      + `<button class="sm-btn${isTarget ? ' ok' : ''}" data-act="target" data-id="${m.id}">${isTarget ? '🎯 Đích' : '🎯'}</button>`
      + `<button class="sm-btn" data-act="edit" data-id="${m.id}">✏️</button>`
      + `<button class="sm-btn" data-act="del" data-id="${m.id}">🗑️</button></span></div>`;
  }).join('');
}

if (modalMarkList) modalMarkList.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('button') as HTMLElement | null;
  if (!t) return;
  const id = Number(t.getAttribute('data-id'));
  const m = mapMarks.find((x) => x.id === id);
  if (!m) return;
  const act = t.getAttribute('data-act');
  if (act === 'target') {
    targetMarkId = m.id;
    const c = compassFor3D(player.x, player.z, m.x, m.z);
    showToast(`🧭 Đích: ${MAPMARK_KINDS[m.kind].icon} ${m.name} — ${c.arrow} ${c.dist}m ${c.dir}`);
    refreshCompass(); renderMarkListModal();
  } else if (act === 'edit') {
    openMarkModalEdit(m);
  } else if (act === 'del') {
    deleteMapMark3D(mapMarks, m.id);
    if (targetMarkId === m.id) targetMarkId = null;
    showToast(`📍 Đã xóa marker ${m.name}.`);
    refreshCompass(); renderMarkListModal(); syncHud(); saveGame(true);
  }
});

/** Đợt 6 — la bàn mini: dòng 🧭 trên HUD, cập nhật mỗi syncHud (0,3s).
 *  Hiện marker đích đang chọn (mặc định = gần nhất trong quận); không
 *  có marker trong quận thì hiện '—'. */
function refreshCompass(): void {
  if (!hudCompass) return;
  const target = compassTarget3D(mapMarks, state.zoneSlug, targetMarkId, player.x, player.z);
  if (!target) {
    hudCompass.textContent = '🧭 —';
    hudCompass.title = 'Chưa có marker — mở map [M] rồi click để đặt';
    return;
  }
  const c = compassFor3D(player.x, player.z, target.x, target.z);
  const kind = MAPMARK_KINDS[target.kind];
  hudCompass.textContent = `🧭 ${c.arrow} ${kind.icon} ${target.name} · ${c.dist}m ${c.dir}`;
  hudCompass.title = `Đích: ${target.name} (${kind.label}) — bấm để đổi đích`;
}

/** Đổi đích la bàn: xoay vòng qua marker trong quận theo khoảng cách
 *  tăng dần (gần nhất → xa dần → lại gần nhất). */
function cycleMarkTarget(): void {
  // Đích hiệu dụng hiện tại là marker la bàn ĐANG chỉ (mặc định =
  // gần nhất) — xoay vòng từ đó, không phải từ targetMarkId thô
  // (null cho tới khi người chơi chọn đích lần đầu; truyền null
  // thẳng vào cycleTarget3D thì lần bấm đầu chỉ chọn lại marker gần
  // nhất, la bàn đứng yên — bug bắt được bằng autotest `mapmark`).
  const cur = compassTarget3D(mapMarks, state.zoneSlug, targetMarkId, player.x, player.z);
  const next = cycleTarget3D(mapMarks, state.zoneSlug, cur?.id ?? null, player.x, player.z);
  if (next === null) { showToast('🧭 Chưa có marker nào trong quận này — mở map [M] rồi click để đặt!'); return; }
  targetMarkId = next;
  const t = mapMarks.find((m) => m.id === next)!;
  const c = compassFor3D(player.x, player.z, t.x, t.z);
  showToast(`🧭 Đích: ${MAPMARK_KINDS[t.kind].icon} ${t.name} — ${c.arrow} ${c.dist}m ${c.dir}`);
  refreshCompass();
}

/** Số chấm marker đang hiện trên map — hook cho autotest `mapmark`. */
function markDotsShown(): number {
  let n = 0;
  for (const el of markDotEls) if (el.style.display !== 'none') n++;
  return n;
}


// --- [E] interact wrappers (S4) -------------------------------------------
// tryInteractE cũ là 1 hàm ~215 dòng chứa toàn bộ chuỗi ưu tiên +
// logic inline của từng bước. S4 tách mỗi bước thành 1 hàm try*
// trả về boolean (true = đã xử lý phím) để registry gọi — logic
// giữ nguyên từng điều kiện và side effect, chỉ bọc lại. S5/S6
// (xong ở S6c2) di dời toàn bộ 25 entry ra module feature, mỗi
// entry sống trong module của nó (register*Interacts) và chỉ còn
// host + lời gọi đăng ký ở đây. Thứ tự ưu tiên sống trong
// registerAllInteracts() bên dưới; prompt + handler dùng chung
// 1 lần resolve qua interact3d.ts.



/** Ctx cho registry [E] (S4): chụp vị trí/tầng/ngày/giờ/trạng
 *  thái câu lúc resolve — resolve và act dùng CHUNG 1 ctx trong
 *  1 lần bấm E / 1 frame prompt. */
/** S5: host bẫy cho entry 'trap' (forage3d.ts) — bind 1 lần ở đây,
 *  gắn vào InteractCtx qua buildInteractCtx(). Entry bẫy không còn
 *  chạm trực tiếp state/túi/visual của main3d nữa. */
const trapHost: TrapInteractHost = {
  nearestTrap: (_x, _z) => nearestTrap(),
  digSpot: () => farmDigSpot(),
  isForageGround: (x, z) => isOnForageGround(x, z),
  placeCheck: (x, z) => canPlaceTrapAt3D(x, z, placementWorld(), forageTraps.length),
  trapCount: () => forageTraps.length,
  blockedByContainerOrDoor: () => !!currentMap && !!(findNearestIndoorContainer() || findNearestDoor(currentMap)),
  checkOnApproach: (t) => worldSim.checkTrapOnApproach(t),
  siteBonusAt: (x, z) => trapSiteBonusAt(x, z),
  animalBonus: (t) => trapSite(t).animalBonus,
  survivalLevel: () => effSurvivalLevel(),
  nextTrapId: () => nextTrapId++,
  addTrap: (t) => { forageTraps.push(t); },
  removeTrap: (t) => { forageTraps.splice(forageTraps.indexOf(t), 1); },
  trapChanged: () => { trapVersion++; refreshTrapVisuals(); },
  fits: (extraKg) => totalWeight() + extraKg <= state.maxWeight + 0.01,
  itemWeight: (id) => ITEMS[id]?.weight ?? 0.2,
  itemName: (id) => ITEMS[id]?.name ?? id,
  addItem: (id, qty) => addItem(id, qty),
  removeItem: (id, qty) => removeItem(id, qty),
  toast: (msg) => showToast(msg),
  chime: () => playLootChime(),
  addSurvivalXp: (n) => addXp('survival', n),
  persist: () => { syncHud(); saveGame(true); },
  blocked: () => !currentMap || state.dead || !!drivingVehicle,
  zoneSlug: () => state.zoneSlug,
};

/** S6a: host tủ cho entry 'container' (loot3d.ts) — bind 1 lần ở
 *  đây, gắn vào InteractCtx qua buildInteractCtx(). */
const containerHost: ContainerInteractHost = {
  nearestContainer: () => findNearestIndoorContainer(),
  containerKey: (bIdx, fIdx) => containerKeyForFloor(state.zoneSlug, bIdx, fIdx, playerFloor),
  containerLeftovers: (key) => containerLootCache.get(key)?.length ?? 0,
  containerLootState: (key, day) => containerLootStatus(lootedContainers.get(key) ?? null, day),
  openContainer: (key, label, lootKind, bIdx, fIdx) => openLootModal(key, label, lootKind, bIdx, fIdx),
};

/** Đợt 22 — loot cốp xe đỗ: xe đỗ gần nhất trong 3m (tính từ tâm xe
 *  — xe dài 4,1m nên đứng ở đuôi xe vẫn trong tầm; xe nằm trong
 *  batched mesh b2-streetprops nên tìm theo plan quận đang load,
 *  không click mesh). Trả null khi đang lái xe (xe lái được đã có
 *  entry 'vehicle' riêng — cốp xe đỗ không tranh [E] lúc đang lái). */
function findNearestParkedCar(): { index: number; x: number; z: number; d: number; color: number } | null {
  if (drivingVehicle) return null;
  const cars = cityResult?.street.parkedCars;
  if (!cars) return null;
  let best: { index: number; x: number; z: number; d: number; color: number } | null = null;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    if (d < TRUNKLOOT_REACH_M && (!best || d < best.d)) {
      best = { index: i, x: c.x, z: c.z, d, color: c.color };
    }
  }
  return best;
}

/** Đợt 23: host đồ nhỏ cho entry 'interiorprop' (interiorloot3d.ts)
 *  — bind 1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx().
 *  Đồ nhỏ nằm trên mặt đồ kê trong nhà đang đứng (plan đã lưu trên
 *  ActiveInterior3D — không tính lại plan mỗi frame); chỉ loại có
 *  item thật trong catalog mới loot được (books/plant/mug — dishes/
 *  lamp chỉ trang trí, xem interiorloot3d.ts). Lấy thẳng vào túi
 *  (1 món/đồ, như xẻ thịt/hái lượm): túi đầy thì addItem trả false
 *  và đồ ở nguyên chỗ (không đánh dấu đã lấy); lấy được thì đánh
 *  dấu + rebuild mesh nhà đó ngay (đồ biến khỏi kệ trong cùng
 *  frame [E]). Key đồ tag zone + tầng nên 2 quận / 2 tầng không
 *  đụng nhau. */
function findNearestInteriorProp(): NearestInteriorProp | null {
  const act = interiorMgr.getActive();
  if (!act || act.floor !== playerFloor) return null;
  let best: NearestInteriorProp | null = null;
  for (let i = 0; i < act.props.length; i++) {
    const prop = act.props[i];
    if (!isLootablePropKind(prop.kind)) continue;
    if (interiorMgr.lootedProps.has(interiorPropKey(state.zoneSlug, act.bIdx, act.floor, i))) continue;
    const part = prop.parts[0];
    if (!part) continue;
    const d = Math.hypot(part.x - player.x, part.z - player.z);
    if (d < INTERIOR_PROP_LOOT_REACH_M && (!best || d < best.d)) {
      best = { bIdx: act.bIdx, floor: act.floor, propIdx: i, kind: prop.kind, x: part.x, z: part.z, d };
    }
  }
  return best;
}
const propHost: InteriorPropInteractHost = {
  nearestProp: () => findNearestInteriorProp(),
  propKey: (bIdx, floor, propIdx) => interiorPropKey(state.zoneSlug, bIdx, floor, propIdx),
  isPropLooted: (key) => interiorMgr.lootedProps.has(key),
  takeProp: (prop) => {
    const key = interiorPropKey(state.zoneSlug, prop.bIdx, prop.floor, prop.propIdx);
    if (interiorMgr.lootedProps.has(key)) return null;
    const itemId = propItemId(prop.kind, propRngForKey(key));
    if (!itemId) return null;
    if (!addItem(itemId, 1)) return null; // túi đầy — addItem đã toast cảnh báo quá tải, đồ ở nguyên chỗ
    interiorMgr.markPropLooted(key);
    showToast(`+1 ${ITEMS[itemId]?.name ?? itemId}`);
    syncHud();
    return { itemId };
  },
};

/** Đợt 25 — thùng rác đường phố: thùng gần nhất trong 2,5m theo
 *  plan props mặt phố của quận đang load (cityResult.shopFrontProps
 *  — thùng nằm trong batched mesh b2-streetprops nên tìm theo plan
 *  quận, không click mesh, như xe đỗ). Trả null khi chưa load quận
 *  (không có bins). */
function findNearestTrashBin(): { index: number; x: number; z: number; d: number } | null {
  const bins = cityResult?.shopFrontProps.bins;
  if (!bins) return null;
  let best: { index: number; x: number; z: number; d: number } | null = null;
  for (let i = 0; i < bins.length; i++) {
    const b = bins[i];
    const d = Math.hypot(b.x - player.x, b.z - player.z);
    if (d < TRASHLOOT_REACH_M && (!best || d < best.d)) {
      best = { index: i, x: b.x, z: b.z, d };
    }
  }
  return best;
}

/** Đợt 27 — sạp hàng rong: sạp gần nhất trong 2,5m theo plan props
 *  mặt phố của quận đang load (cityResult.shopFrontProps — sạp nằm
 *  trong batched mesh b2-streetprops nên tìm theo plan quận, không
 *  click mesh, như thùng rác). Trả null khi chưa load quận (không
 *  có stalls). */
function findNearestStall(): { index: number; x: number; z: number; d: number } | null {
  const stalls = cityResult?.shopFrontProps.stalls;
  if (!stalls) return null;
  let best: { index: number; x: number; z: number; d: number } | null = null;
  for (let i = 0; i < stalls.length; i++) {
    const s = stalls[i];
    const d = Math.hypot(s.x - player.x, s.z - player.z);
    if (d < STALLLOOT_REACH_M && (!best || d < best.d)) {
      best = { index: i, x: s.x, z: s.z, d };
    }
  }
  return best;
}

/** Đợt 22: host cốp xe cho entry 'trunkloot' (trunkloot3d.ts) — bind
 *  1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). Key cốp
 *  đi chung sổ loot của tủ (lootedContainers/containerLoot, save
 *  fragment 'loot') nên refill 7 ngày + lưu save hoạt động y hệt tủ
 *  mà không cần thêm field save nào. */
const trunkHost: TrunkInteractHost = {
  nearestParkedCar: () => findNearestParkedCar(),
  trunkKey: (index) => trunkKeyForCar(state.zoneSlug, index),
  trunkLeftovers: (key) => containerLootCache.get(key)?.length ?? 0,
  trunkLootState: (key, day) => containerLootStatus(lootedContainers.get(key) ?? null, day),
  openTrunk: (key, label) => openLootModal(key, label, 'trunk', undefined, undefined, undefined, trunkRngForKey(key, state.day)),
};

/** Đợt 25: host thùng rác cho entry 'trashloot' (trashloot3d.ts) —
 *  bind 1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx().
 *  Key thùng đi chung sổ loot của tủ (như cốp) nên refill 7 ngày +
 *  lưu save hoạt động y hệt tủ mà không cần thêm field save nào. */
const trashHost: TrashInteractHost = {
  nearestTrashBin: () => findNearestTrashBin(),
  trashKey: (index) => trashKeyForBin(state.zoneSlug, index),
  trashLeftovers: (key) => containerLootCache.get(key)?.length ?? 0,
  trashLootState: (key, day) => containerLootStatus(lootedContainers.get(key) ?? null, day),
  openTrash: (key, label) => openLootModal(key, label, 'trash', undefined, undefined, undefined, trashRngForKey(key, state.day)),
};

/** Đợt 27: host sạp hàng rong cho entry 'stallloot' (stallloot3d.ts)
 *  — bind 1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx().
 *  Key sạp đi chung sổ loot của tủ (như thùng) nên refill 7 ngày +
 *  lưu save hoạt động y hệt tủ mà không cần thêm field save nào. */
const stallHost: StallInteractHost = {
  nearestStall: () => findNearestStall(),
  stallKey: (index) => stallKeyForStall(state.zoneSlug, index),
  stallLeftovers: (key) => containerLootCache.get(key)?.length ?? 0,
  stallLootState: (key, day) => containerLootStatus(lootedContainers.get(key) ?? null, day),
  openStall: (key, label) => openLootModal(key, label, 'stall', undefined, undefined, undefined, stallRngForKey(key, state.day)),
};

/** Đợt 16 — moodstats: TV gần nhất trong nhà đang đứng (trong 2,8m
 *  của nội thất đang active — cùng cách tính findNearestIndoorContainer:
 *  f.x/f.y đã là tọa độ thế giới). */
function findNearestTv(): { dist: number; label: string; powered: boolean; x: number; z: number } | null {
  const act = interiorMgr.getActive();
  if (!act) return null;
  let best: { dist: number; label: string; powered: boolean; x: number; z: number } | null = null;
  act.interior.furniture.forEach((f) => {
    if (f.kind !== 'tv') return;
    const d = Math.hypot(f.x - player.x, f.y - player.z);
    if (d < MOODSTATS3D.tvReachM && (!best || d < best.dist)) {
      best = {
        dist: d, label: FURN_LABEL_VI[f.kind] ?? 'Tivi', x: f.x, z: f.y,
        powered: housePowered(powerGrid, state.zoneSlug, state.day, f.x, f.y, fxMgr.generators.map((g) => ({ x: g.x, z: g.z, running: g.fuel.running }))),
      };
    }
  });
  return best;
}

/** Đợt 16 — moodstats: host TV cho entry 'tv' — bind 1 lần ở đây,
 *  gắn vào InteractCtx qua buildInteractCtx(). */
const tvHost: TvInteractHost = {
  nearestTv: () => findNearestTv(),
  watchingTv: () => watchingTv,
  startWatching: (tv) => {
    const hour = Math.floor(state.gameMinutes / 60);
    const show = tvShowForHour(hour);
    watchingTv = { x: tv.x, z: tv.z, untilAbsMin: nowAbsMin() + MOODSTATS3D.tvShowMinutes, showName: show.name, skill: show.skill };
    showToast(`📺 Đang xem ${show.name} (30 phút) — rời xa TV quá ${String(MOODSTATS3D.tvLeaveDistM).replace('.', ',')} m sẽ dừng.`);
    syncHud();
  },
  stopWatching: () => {
    watchingTv = null;
    showToast('📺 Dừng xem TV.');
    syncHud();
  },
};

/** S6a: host cửa/cửa sổ cho entry 'door' + 'window-unboard'
 *  (build3d.ts) — bind 1 lần ở đây, gắn vào InteractCtx qua
 *  buildInteractCtx(). */
const houseHost: HouseInteractHost = {
  blocked: () => !currentMap,
  nearestDoor: () => (currentMap ? findNearestDoor(currentMap) : null),
  nearestWindow: () => (currentMap ? findNearestWindow(currentMap) : null),
  nearestStairwell: () => findNearestStairwell(),
  doorBars: (bIdx) => interiorMgr.barricades.get(bIdx) ?? 0,
  windowBars: (bIdx) => interiorMgr.windowBarricades.get(bIdx) ?? 0,
  doorBroken: (bIdx) => interiorMgr.brokenDoors.has(bIdx),
  doorOpen: (bIdx) => interiorMgr.openDoors.has(bIdx),
  setDoorBars: (bIdx, n) => { interiorMgr.barricades.set(bIdx, n); },
  setWindowBars: (bIdx, n) => { interiorMgr.windowBarricades.set(bIdx, n); },
  setDoorPlanks: (bIdx, n) => { zombieAi.setDoorPlanks(bIdx, n); },
  setWindowPlanks: (bIdx, n) => { zombieAi.setWindowPlanks(bIdx, n); },
  setDoorOpen: (bIdx, open) => {
    if (open) interiorMgr.openDoors.add(bIdx);
    else interiorMgr.openDoors.delete(bIdx);
  },
  refreshDoors: () => {
    if (currentMap) interiorMgr.refreshNearbyDoors(currentMap, player.x, player.z, nearbyBuildingIds(player.x, player.z, 2), true);
  },
  emitNoise: (x, z, r) => { zombieAi.emitNoise(x, z, r, zombies, { zombieIndex }); },
  addItem: (id, qty) => addItem(id, qty),
  toast: (msg) => showToast(msg),
  syncHud: () => syncHud(),
  persist: () => { syncHud(); saveGame(true); },
  buildingName: (bIdx) => (currentMap ? buildingDisplayName(currentMap.buildings[bIdx]) : ''),
  completeTut: (n) => completeTut(n),
  playSwing: () => playMeleeSwing(),
  playHurt: () => playHurt(),
  windowSmashed: (bIdx) => zombieAi.isWindowSmashed(bIdx),
  smashWindow: (bIdx) => { zombieAi.applySmashedWindow(bIdx); },
  isInsideBuilding: (bIdx) => state.currentBuilding === bIdx,
  triggerAlarm: (bIdx, x, z, why) => maybeTriggerHouseAlarm(bIdx, x, z, why),
  advanceClock: (minutes) => {
    const clock = advanceGameClock(state.day, state.gameMinutes, minutes);
    state.day = clock.day; state.gameMinutes = clock.gameMinutes;
  },
  shardsCleared: (bIdx) => clearedShardsLive.has(bIdx),
  clearShards: (bIdx) => { clearedShardsLive.add(bIdx); },
  buildingPoly: (bIdx) => currentMap?.buildings[bIdx]?.poly ?? null,
  isBlocked: (x, z) => (currentMap ? isPlayerBlocked(currentMap, x, z) : true),
  setPlayerPos: (x, z) => {
    player.x = x; player.z = z;
    playerGroup.position.set(player.x, floorYNow(), player.z);
  },
  addScratchWound: (part) => { addWound3d(med3d, 'scratch', part, nowAbsMin()); },
};

/** S6a: host cầu thang cho entry 'stairs' (multifloor3d.ts) —
 *  bind 1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const stairHost: StairInteractHost = {
  blocked: () => !currentMap || state.dead || !!drivingVehicle,
  nearestStairwell: () => findNearestStairwell(),
  applyFloor: (f) => applyFloor(f),
};

/** Host dây thừng ga cho entry 'sheet-rope' (sheetrope3d.ts) —
 *  bind 1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx().
 *  enterBuildingFloor: leo dây VÀO nhà ở tầng trên phải làm trọn
 *  1 lần đồng bộ (vị trí + currentBuilding + interior/cutaway/HUD
 *  + tầng) vì animate() reset tầng về 0 mỗi khi sang nhà khác. */
const sheetRopeHost: SheetRopeInteractHost = {
  zoneSlug: () => state.zoneSlug,
  ropes: () => sheetRopes,
  setRopes: (r) => { sheetRopes = r; },
  applyFloor: (f) => applyFloor(f, true),
  enterBuildingFloor: (bIdx, f, x, z) => {
    player.x = x; player.z = z;
    state.currentBuilding = bIdx;
    cityResult?.setCutawayBuilding(bIdx);
    if (currentMap) interiorMgr.setActiveBuilding(currentMap, bIdx, 0, state.zoneSlug);
    hudIndoor.style.display = 'block';
    applyFloor(f, true);
  },
  addItem: (id, qty) => addItem(id, qty),
  removeItem: (id, qty) => removeItem(id, qty),
};

/** Host trạm xăng cho entry 'fuel-pump' (fuel3d.ts) — bind 1 lần
 *  ở đây, gắn vào InteractCtx qua buildInteractCtx(). Trạm lấy từ
 *  map.pois kind 'fuel' của quận hiện tại; bể xăng sống trong
 *  fuelTanks (per-zone); điện để bơm = lưới quận còn HOẶC máy phát
 *  đang chạy trong 22m của trạm (cùng luật nhà có điện). */
const fuelHost: FuelInteractHost = {
  zoneSlug: () => state.zoneSlug,
  stations: () => (currentMap ? fuelStationsForZone(currentMap) : []),
  tank: (idx) => tankFor(fuelTanks, state.zoneSlug, idx),
  setTank: (idx, v) => {
    if (!Array.isArray(fuelTanks[state.zoneSlug])) {
      const stations = currentMap ? fuelStationsForZone(currentMap) : [];
      fuelTanks[state.zoneSlug] = stations.map((s) => defaultTankFor(state.zoneSlug, s.idx));
    }
    fuelTanks[state.zoneSlug][idx] = Math.max(0, Math.min(FUEL3D.tankMaxCans, Math.floor(v)));
  },
  powered: (x, z) => stationPowered(powerGrid, state.zoneSlug, state.day,
    fxMgr.generators.map((g) => ({ x: g.x, z: g.z, running: g.fuel.running })), x, z),
  blocked: () => !currentMap || state.dead || !!drivingVehicle,
  addItem: (id, qty) => addItem(id, qty),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
};

/** S6b: host NPC cho entry 'npc' (barter3d.ts) — bind 1 lần ở
 *  đây, gắn vào InteractCtx qua buildInteractCtx(). */
const npcHost: NpcInteractHost = {
  npcInReach: (x, z) => {
    for (let ni = 0; ni < worldMgr.npcs.length; ni++) {
      const n = worldMgr.npcs[ni];
      if (Math.hypot(n.x - x, n.z - z) < BARTER3D.interactReach) return { npc: n, index: ni };
    }
    return null;
  },
  barterState: (ni) => npcBarter[ni],
  openBarter: (ni) => openBarterModal(ni),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  syncHud: () => syncHud(),
};

/** S6b: host chó cho entry 'dog' (dog3d.ts) — bind 1 lần ở đây,
 *  gắn vào InteractCtx qua buildInteractCtx(). */
const dogHost: DogInteractHost = {
  nearestDog: (_x, _z) => nearestDog() ?? null,
  feed: (d) => { const r = feedDog3D(d, Math.random()); dogVersion++; return r; },
  itemWeight: (id) => ITEMS[id]?.weight ?? 0.2,
  openModal: (d) => openDogModal(d),
  removeItem: (id, qty) => removeItem(id, qty),
  addXp: (n) => addXp('survival', n),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
  nowAbsMin: () => nowAbsMin(),
  fetchSources: (x, z, radius) => fetchSourcesNear(x, z, radius),
  startFetch: (d, src) => { startFetch3D(d, src, nowAbsMin()); dogVersion++; },
};

/** Đợt 3: host mèo cho entry 'cat' (cat3d.ts) — bind 1 lần ở đây,
 *  gắn vào InteractCtx qua buildInteractCtx(). */
const catHost: CatInteractHost = {
  nearestCat: (_x, _z) => nearestCat() ?? null,
  feed: (c, _food) => { const r = feedCat3D(c, Math.random()); catVersion++; return r; },
  openModal: (c) => openCatModal(c),
  removeItem: (id, qty) => removeItem(id, qty),
  addXp: (n) => addXp('survival', n),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
};

/** Đợt 5: host gà cho entry 'chicken' (chicken3d.ts) — bind 1 lần ở
 *  đây, gắn vào InteractCtx qua buildInteractCtx(). */
const chickenHost: ChickenInteractHost = {
  nearestChicken: (_x, _z) => nearestChicken() ?? null,
  feed: (c, _food) => { const r = feedChicken3D(c, Math.random()); chickenVersion++; return r; },
  openModal: (c) => openChickenModal(c),
  removeItem: (id, qty) => removeItem(id, qty),
  addXp: (n) => addXp('survival', n),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
};

/** Đợt 5: host chuồng cho entry 'chicken-coop' (chicken3d.ts) —
 *  bind 1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const coopHost: CoopInteractHost = {
  nearestCoop: (_x, _z) => nearestCoop() ?? null,
  hasCoopItem: () => countItem('chicken_coop') > 0,
  placeCoop: (x, z) => {
    if (!currentMap) return null;
    // Chỉ ngoài trời: trong nhà / dưới nước / quá gần chuồng khác
    // thì không đặt được (báo lý do, không trừ đồ).
    if (hitBuildingFast(currentMap, x, z)) { showToast('🛖 Không đặt chuồng được trong nhà — chuồng gà cần đặt ngoài trời!'); return null; }
    if (insideAnyWater(currentMap, x, z)) { showToast('🛖 Không đặt chuồng được dưới nước!'); return null; }
    for (const k of coops) {
      if ((k.zone ?? state.zoneSlug) === state.zoneSlug && Math.hypot(k.x - x, k.z - z) < CHICKEN3D.coopSpacing) {
        showToast('🛖 Quá gần chuồng gà khác — đặt cách ra ít nhất 3m!');
        return null;
      }
    }
    if (!removeItem('chicken_coop', 1)) return null;
    const coop = newCoop3D(nextCoopId++, x, z, state.zoneSlug);
    coops.push(coop);
    chickenVersion++;
    refreshCoopMeshes();
    return coop;
  },
  openModal: (k) => openCoopModal(k),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
};

/** S6b: host xe cho entry 'vehicle' (vehicles3d.ts) — bind 1 lần
 *  ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const vehicleHost: VehicleInteractHost = {
  nearestVehicle: (x, z) => vehicleMgr.findNearest(x, z, 4.2),
  driving: () => !!drivingVehicle,
  condText: (v) => vehicleCondText(v),
  hotwire: (v) => tryHotwire(v),
  openModal: (v) => openVehicleModal(v),
};

/** S6c1: host thương nhân cho entry 'trader' (trader3d.ts) — bind
 *  1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const traderHost: TraderInteractHost = {
  anchor: () => traderAnchor,
  openTrader: () => openTraderModal(),
};

/** S6c1: host nhiệm vụ radio cho entry 'radioquest'
 *  (radioquest3d.ts) — bind 1 lần ở đây, gắn vào InteractCtx qua
 *  buildInteractCtx(). */
const questHost: QuestInteractHost = {
  anchor: () => questAnchor,
  quest: () => quest,
  deliver: () => deliverQuestAtSpot(),
  itemName: (id) => ITEMS[id]?.name ?? id,
};

/** Đợt 3 loop3-survivor: host đổi đồ với nhóm cho entry 'survivor'
 *  (survivor3d.ts) — bind 1 lần ở đây, gắn vào InteractCtx qua
 *  buildInteractCtx(). */
const survivorInteractHost: SurvivorInteractHost = {
  anchor: () => survivorAnchor,
  survivor: () => survivor,
  deliver: () => deliverSurvivorTrade(),
  itemName: (id) => ITEMS[id]?.name ?? id,
};

/** Đợt 4 — chợ phiên: host chợ cho entry 'market' (market3d.ts) —
 *  bind 1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx().
 *  anchor() làm mới visual trước (key-guard nên rẻ) để [E] luôn
 *  đọc đúng giờ mở/đóng + quận hiện tại. */
const marketInteractHost: MarketInteractHost = {
  anchor: () => { refreshMarketVisual(); return marketAnchor; },
  market: () => market,
  questDeliverable: () => checkMarketQuest(market, state.day, (id) => countItem(id)).ok,
  deliverQuest: () => deliverMarketQuest(),
  openMarket: () => openMarketModal(),
  itemName: (id) => ITEMS[id]?.name ?? id,
};

/** Đợt 5 — chợ đen: host chợ đen cho entry 'blackmarket'
 *  (blackmarket3d.ts) — bind 1 lần ở đây, gắn vào InteractCtx qua
 *  buildInteractCtx(). anchor() làm mới visual trước (key-guard
 *  nên rẻ) để [E] luôn đọc đúng giờ mở/đóng + quận hiện tại.
 *  Trả đồ cho kẻ chặn: trừ đồ + mọi NPC +5 tin cậy (tiếng tốt lan
 *  xa, cùng hàm nhiệm vụ radio); từ chối: mọi NPC −5 tin cậy + kẻ
 *  chặn hét lên kéo zombie trong 40 m. Cả hai đều ghi
 *  shakedownNight (tối đa 1 lần/đêm). */
const blackMarketInteractHost: BlackMarketInteractHost = {
  anchor: () => { refreshBlackMarketVisual(); return blackMarketAnchor; },
  blackmarket: () => blackmarket,
  shakedownDue: () => {
    const hour = Math.floor(state.gameMinutes / 60);
    const nk = nightKeyForHour(state.day, hour);
    return ambushNight(nk) && blackmarket.shakedownNight !== nk;
  },
  demand: () => shakedownDemand((id) => countItem(id)),
  payDemand: (d) => {
    const hour = Math.floor(state.gameMinutes / 60);
    blackmarket.shakedownNight = nightKeyForHour(state.day, hour);
    removeItem(d.id, d.qty);
    for (const bs of npcBarter) noteQuestCompleted(bs);
    showToast(`🌑 Đã đưa ${d.qty}× ${ITEMS[d.id]?.name ?? d.id} cho kẻ chặn đường — hắn gật đầu bỏ đi. Danh tiếng với NPC +${REP3D.questGain}.`);
    syncHud(); saveGame(true);
  },
  refuseShakedown: () => {
    const hour = Math.floor(state.gameMinutes / 60);
    blackmarket.shakedownNight = nightKeyForHour(state.day, hour);
    for (const bs of npcBarter) noteQuestExpired(bs);
    if (blackMarketAnchor) combat.alert(blackMarketAnchor.x, blackMarketAnchor.z, BLACKMARKET3D.shoutRadius);
    showToast(`🌑 Từ chối nộp đồ — kẻ chặn đường hét lên chửi bới, tiếng hét kéo zombie tới! Danh tiếng với NPC −${REP3D.questLoss}.`);
    syncHud(); saveGame(true);
  },
  openBlackMarket: () => openBlackMarketModal(),
  itemName: (id) => ITEMS[id]?.name ?? id,
};

/** S6c1: host điểm hẹn thoát cho entry 'escape' (escape3d.ts) —
 *  bind 1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const escapeHost: EscapeInteractHost = {
  anchor: () => escapeAnchor,
  escape: () => escape,
  board: () => boardEscapeHelicopter(),
  handIn: () => handInEscapeAtSpot(),
};

/** S6c1: host hầm trú cho entry 'bunker' (world3d.ts) — bind 1
 *  lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const bunkerHost: BunkerInteractHost = {
  nearestBunker: (x, z) => {
    for (const bk of worldMgr.bunkers) {
      if (!bk.looted && Math.hypot(bk.x - x, bk.z - z) < 4.5) return bk;
    }
    return null;
  },
  serum: () => deep.serum,
  setSerum: (n) => { deep.serum = n; },
  bunkerRadioTaken: () => radio.bunkerTaken,
  setBunkerRadioTaken: () => { radio.bunkerTaken = true; },
  addItem: (id, qty) => addItem(id, qty),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
};

/** S6c1: host radio đồn công an cho entry 'police-radio'
 *  (radio3d.ts) — bind 1 lần ở đây, gắn vào InteractCtx qua
 *  buildInteractCtx(). */
const policeRadioHost: PoliceRadioInteractHost = {
  spot: () => policeRadioSpot,
  policeTaken: () => radio.policeTaken,
  setPoliceTaken: () => { radio.policeTaken = true; },
  addItem: (id, qty) => addItem(id, qty),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
};

/** S6c1: host cổng chuyển quận cho entry 'portal' (weather3d.ts)
 *  — bind 1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const portalHost: PortalInteractHost = {
  nearestPortal: (x, z) => {
    for (const p of fxMgr.portals) {
      if (Math.hypot(p.x - x, p.z - z) < 5.5) return p;
    }
    return null;
  },
  travel: (p) => {
    saveGame(true);
    showToast(`🚦 Chuyển sang ${p.label}...`);
    loadZone(p.slug, null, true);
  },
};

/** S6c1: host máy phát cho entry 'generator' (generator3d.ts) —
 *  bind 1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const generatorHost: GeneratorInteractHost = {
  nearestGenerator: (x, z) => fxMgr.generators.find((g) => Math.hypot(g.x - x, g.z - z) < GENERATOR3D.interactReach) ?? null,
  applyVisual: (g) => fxMgr.applyGeneratorVisual(g),
  removeItem: (id, qty) => removeItem(id, qty),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
};

/** S6c2: host thùng tiếp tế cho entry 'supply-crate'
 *  (supplydrop3d.ts) — bind 1 lần ở đây, gắn vào InteractCtx qua
 *  buildInteractCtx(). */
const supplyCrateHost: SupplyCrateInteractHost = {
  nearestCrate: () => nearestSupplyDrop(),
  openCrate: (c) => openLootModal(`supplydrop:${c.id}`, `Thùng tiếp tế trực thăng (${c.area})`, 'supplydrop', undefined, undefined, c.loot),
};

/** S6c2: host câu cá cho 2 entry 'fishing-reel' + 'fishing-cast'
 *  (farming3d.ts) — bind 1 lần ở đây, gắn vào InteractCtx qua
 *  buildInteractCtx(). */
const fishingHost: FishingInteractHost = {
  fishing: () => fishing,
  setFishing: (f) => { fishing = f; },
  isNearWater: () => isNearWater(),
  survivalLevel: () => effFishingLevel(),
  playerPos: () => ({ x: player.x, z: player.z }),
  addItem: (id, qty) => addItem(id, qty),
  removeItem: (id, qty) => removeItem(id, qty),
  addSurvivalXp: (n) => addXp('fishing', n),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  syncHud: () => syncHud(),
  persist: () => { syncHud(); saveGame(true); },
  blocked: () => !currentMap || state.dead || !!drivingVehicle,
};

/** S6c2: host nông trại cho entry 'farm' (farming3d.ts) — bind 1
 *  lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const farmHost: FarmInteractHost = {
  nearestPlot: (maxD) => nearestPlot(maxD),
  digSpot: () => farmDigSpot(),
  isForageGround: (x, z) => isOnForageGround(x, z),
  placeCheck: (x, z) => canDigAt3D(x, z, placementWorld()),
  removePlot: (p) => { farmPlots.splice(farmPlots.indexOf(p), 1); },
  addPlot: (p) => { farmPlots.push(p); },
  plotChanged: () => { farmVersion++; refreshPlotMeshes(); },
  hasTrait: (id) => state.traits.includes(id),
  survivalLevel: () => effFarmingLevel(),
  addItem: (id, qty) => addItem(id, qty),
  removeItem: (id, qty) => removeItem(id, qty),
  addSurvivalXp: (n) => addXp('farming', n),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
  blocked: () => !currentMap || state.dead,
  zoneSlug: () => state.zoneSlug,
};

/** S6c2: host hái lượm cho entry 'forage' (forage3d.ts) — bind 1
 *  lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const forageHost: ForageInteractHost = {
  isForageGround: (x, z) => isOnForageGround(x, z),
  survivalLevel: () => effSurvivalLevel(),
  advanceClock: (mins) => {
    const c = advanceGameClock(state.day, state.gameMinutes, mins);
    if (c.day !== state.day) showToast(`🌅 Ngày ${c.day} tại Hà Nội 2026`);
    state.day = c.day; state.gameMinutes = c.gameMinutes;
  },
  advanceMedical: (mins) => advanceMedical(mins),
  gameOver: (msg) => triggerGameOver(msg),
  addItem: (id, qty) => addItem(id, qty),
  addSurvivalXp: (n) => addXp('survival', n),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
  blocked: () => !currentMap || state.dead || !!drivingVehicle,
  driving: () => !!drivingVehicle,
};

/** Đợt 4-boilwater: host múc nước cho entry 'scoop-water'
 *  (boilwater3d.ts) — bind 1 lần ở đây, gắn vào
 *  InteractCtx qua buildInteractCtx(). */
const boilWaterHost: BoilWaterInteractHost = {
  isNearWater: () => isNearWater(),
  addItem: (id, qty) => addItem(id, qty),
  addSurvivalXp: (n) => addXp('survival', n),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
  blocked: () => !currentMap || state.dead || !!drivingVehicle,
};

/** Đợt 5-preserve: host giá phơi cho entry 'drying-rack'
 *  (preserve3d.ts) — bind 1 lần ở đây, gắn vào InteractCtx qua
 *  buildInteractCtx(). */
const preserveHost: PreserveInteractHost = {
  nearestRack: () => nearestRack(),
  digSpot: () => farmDigSpot(),
  placeCheck: (x, z) => canPlaceRackAt3D(x, z, placementWorld()),
  placeRack: (x, z) => {
    dryingRacks.push(newDryingRack3D(x, z, state.zoneSlug));
    rackVersion++;
    refreshRackVisuals();
  },
  rackChanged: () => { rackVersion++; refreshRackVisuals(); },
  itemName: (id) => ITEMS[id]?.name,
  removeItem: (id, qty) => removeItem(id, qty),
  addItem: (id, qty) => addItem(id, qty),
  addSurvivalXp: (n) => addXp('survival', n),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
  blocked: () => !currentMap || state.dead || !!drivingVehicle,
  zoneSlug: () => state.zoneSlug,
};

/** Đợt 6-traps2: host bẫy phòng thủ cho entry 'spike-pit' +
 *  'electric-fence' (traps23d.ts) — bind 1 lần ở đây, gắn vào
 *  InteractCtx qua buildInteractCtx(). */
const traps2Host: Traps2InteractHost = {
  nearestPit: () => nearestPit(),
  nearestFence: () => nearestFence(),
  digSpot: () => farmDigSpot(),
  pitCount: () => spikePits.length,
  placePitCheck: (x, z) => canPlaceSpikePitAt3D(x, z, placementWorld(), spikePits.length),
  placeFenceCheck: (x, z) => canPlaceFenceAt3D(x, z, placementWorld()),
  placePit: (x, z) => {
    spikePits.push(newSpikePit3D(nextTrap2Id++, x, z, state.zoneSlug));
    trap2Version++;
    refreshTrap2Visuals();
  },
  placeFence: (x, z) => {
    electricFences.push(newElectricFence3D(nextTrap2Id++, x, z, state.zoneSlug));
    trap2Version++;
    refreshTrap2Visuals();
  },
  trapsChanged: () => { trap2Version++; refreshTrap2Visuals(); },
  poweredAt: (x, z) => fencePoweredAt(powerGrid, state.zoneSlug, state.day, x, z,
    fxMgr.generators.map((g) => ({ x: g.x, z: g.z, running: g.fuel.running }))),
  itemName: (id) => ITEMS[id]?.name,
  removeItem: (id, qty) => removeItem(id, qty),
  addItem: (id, qty) => addItem(id, qty),
  addSurvivalXp: (n) => addXp('survival', n),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
  blocked: () => !currentMap || state.dead || !!drivingVehicle,
  zoneSlug: () => state.zoneSlug,
};

/** S6c2: host xẻ thịt cho entry 'butcher' (animals3d.ts) — bind 1
 *  lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const butcherHost: ButcherInteractHost = {
  nearestCarcass: () => nearestCarcass(),
  removeCarcass: (id) => {
    worldMgr.removeCarcass(id);
    animalCarcasses = animalCarcasses.filter((cc) => cc.id !== id);
  },
  advanceClock: (mins) => {
    const c = advanceGameClock(state.day, state.gameMinutes, mins);
    if (c.day !== state.day) showToast(`🌅 Ngày ${c.day} tại Hà Nội 2026`);
    state.day = c.day; state.gameMinutes = c.gameMinutes;
  },
  advanceMedical: (mins) => advanceMedical(mins),
  gameOver: (msg) => triggerGameOver(msg),
  addItem: (id, qty) => addItem(id, qty),
  addSurvivalXp: (n) => addXp('survival', n),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
  blocked: () => !currentMap || state.dead || !!drivingVehicle,
};

/** S6c2: host lửa trại cho entry 'campfire' (cooking3d.ts) — bind
 *  1 lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const campfireHost: CampfireInteractHost = {
  nearestCampfire: () => campfiresHere().find((f) => Math.hypot(f.x - player.x, f.z - player.z) < CAMPFIRE3D.cookReach) ?? null,
  removeItem: (id, qty) => removeItem(id, qty),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
};

/** Host dập lửa cho entry 'fire-douse' (fire3d.ts) — bind 1 lần ở
 *  đây, gắn vào InteractCtx qua buildInteractCtx(). */
const fireHost: FireInteractHost = {
  nearestBurningHouse: () => {
    if (!currentMap) return null;
    let best: { bIdx: number; dist: number; intensity: number; stage: HouseFireStage } | null = null;
    for (const f of houseFires) {
      if (f.zone !== state.zoneSlug || f.stage === 'burnt') continue;
      const d = distToBoundary(player.x, player.z, currentMap.buildings[f.bIdx]);
      if (d >= FIRE3D.douseReach) continue;
      if (!best || d < best.dist) best = { bIdx: f.bIdx, dist: d, intensity: f.intensity, stage: f.stage };
    }
    return best;
  },
  douse: (bIdx) => {
    const f = findHouseFire(houseFires, state.zoneSlug, bIdx);
    if (!f) return { out: true, intensity: 0 };
    const out = applyDouse(f);
    if (out) houseFires = houseFires.filter((x) => x !== f);
    refreshHouseFireVisuals();
    return { out, intensity: f.intensity };
  },
  removeItem: (id, qty) => removeItem(id, qty),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
};

/** S6c2: host lục xác cho entry 'corpse' (pillar2_3d.ts) — bind 1
 *  lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const corpseHost: CorpseInteractHost = {
  corpses: () => corpses,
  zoneSlug: () => state.zoneSlug,
  openCorpse: (c) => openLootModal(`corpse:${c.id}`, `Xác zombie (${corpseRoleLabel3D(c.role)})`, 'corpse', undefined, undefined, c.loot),
  blocked: () => !currentMap,
};

/** S6c2: host báo động cho entry 'alarm' (pillar2_3d.ts) — bind 1
 *  lần ở đây, gắn vào InteractCtx qua buildInteractCtx(). */
const alarmHost: AlarmInteractHost = {
  ringingAlarm: () => {
    if (state.currentBuilding < 0 || !currentMap) return null;
    return ringingAlarmForHouse(houseAlarms, state.zoneSlug, state.currentBuilding, nowAbsMin());
  },
  buildingName: () => (currentMap && state.currentBuilding >= 0 ? buildingDisplayName(currentMap.buildings[state.currentBuilding]) : ''),
  chime: () => playLootChime(),
  toast: (msg) => showToast(msg),
  persist: () => { syncHud(); saveGame(true); },
};

function buildInteractCtx(): InteractCtx {
  return {
    px: player.x,
    pz: player.z,
    floor: playerFloor,
    day: state.day,
    gameMinutes: state.gameMinutes,
    nowMs: Date.now(),
    fishing,
    shiftHeld: sprintHeld(),
    countItem: (id) => countItem(id),
    trap: trapHost,
    container: containerHost,
    trunk: trunkHost,
    trash: trashHost,
    stall: stallHost,
    prop: propHost,
    house: houseHost,
    stairs: stairHost,
    npc: npcHost,
    dog: dogHost,
    cat: catHost,
    chicken: chickenHost,
    coop: coopHost,
    vehicle: vehicleHost,
    trader: traderHost,
    quest: questHost,
    survivor: survivorInteractHost,
    market: marketInteractHost,
    blackmarket: blackMarketInteractHost,
    escape: escapeHost,
    bunker: bunkerHost,
    policeRadio: policeRadioHost,
    portal: portalHost,
    generator: generatorHost,
    supplyCrate: supplyCrateHost,
    fish: fishingHost,
    farm: farmHost,
    forage: forageHost,
    butcher: butcherHost,
    campfire: campfireHost,
    corpse: corpseHost,
    alarm: alarmHost,
    sheetRope: sheetRopeHost,
    fuel: fuelHost,
    fire: fireHost,
    boilWater: boilWaterHost,
    preserve: preserveHost,
    traps2: traps2Host,
    tv: tvHost,
  };
}

// --- Hourly hosts (S7) ------------------------------------------------------
// Host cho 8 block giờ trong clock3d.ts — getter đọc state sống lúc
// gọi (block sau thấy state block trước vừa đổi: radio đọc escape
// sau block escape), setter ghi lại vào `let` của main3d. Tên có
// hậu tố Hourly để khỏi đụng host [E] cùng tên (escapeHost/dogHost).
const skyHourlyHost: SkyHourlyHost = {
  setSky: (mode) => applySkyLighting(mode),
  flashLightning: (x, z) => fxMgr.flashLightning(x, z),
  zombies: () => zombies,
  redirectZombie: (i, x, z) => zombieAi.redirectZombie(i, zombies[i], x, z),
  // Sét đánh bén lửa (lightningfire3d): giải quyết hậu quả ngay lúc
  // sét giáng xuống, rồi refresh visual nhà/cây cháy ngay (nhà vừa
  // bén được block 'fire' tick luôn trong cùng giờ đó).
  onLightningStrike: (sx, sz) => {
    const r = resolveLightningStrike(lightningFireHost, state.day, nowAbsMin(), sx, sz);
    refreshHouseFireVisuals();
    refreshTreeFireVisuals();
    return r;
  },
};
const siegeHourlyHost: SiegeHourlyHost = {
  siege: () => siege,
  setSiege: (s) => { siege = s; },
  spawnHorde: () => zombieSim.spawnSiegeHorde(),
  disperseHorde: () => zombieSim.disperseSiegeHorde(),
};
const heliHourlyHost: HeliHourlyHost = {
  heliActive: () => worldMgr.heliActive,
  triggerHeli: (x, z, dur, noise) => worldMgr.triggerHelicopter(x, z, { durationSec: dur, noiseRadius: noise }),
  dropSupplyCrate: () => dropSupplyCrate(),
};
const escapeHourlyHost: EscapeHourlyHost = {
  escape: () => escape,
  setEscape: (s) => { escape = s; },
  spawnHorde: () => zombieSim.spawnEscapeHorde(),
  triggerHeli: (x, z, dur, noise) => worldMgr.triggerHelicopter(x, z, { durationSec: dur, noiseRadius: noise }),
  heliActive: () => worldMgr.heliActive,
};
const dogHourlyHost: DogHourlyHost = {
  dogs: () => dogs,
  dogLeft: (_d) => { dogVersion++; refreshDogMeshes(); },
};
const catHourlyHost: CatHourlyHost = {
  cats: () => cats,
  catLeft: (_c) => { catVersion++; refreshCatMeshes(); },
};
const chickenHourlyHost: ChickenHourlyHost = {
  chickens: () => chickens,
  coops: () => coops,
  addChicken: (c) => {
    chickens.push(c);
    nextChickenId = Math.max(nextChickenId, c.id + 1);
    chickenVersion++;
    refreshChickenMeshes();
  },
  nextChickenId: () => nextChickenId,
  chickenDied: (_c) => { chickenVersion++; refreshChickenMeshes(); },
};
const radioHourlyHost: RadioHourlyHost = {
  radio: () => radio,
  escape: () => escape,
  setEscape: (s) => { escape = s; },
  alertZombies: (x, z, r) => combat.alert(x, z, r),
  herdTargets: () => [0, 1, 2, 3, 4, 5].map((i) => zombieAi.herdTarget(i)),
  zombiesNear100: () => zombieIndex.queryRadius(player.x, player.z, 100).length,
  zoneName: () => ZONES[SLUG_TO_ZONE[state.zoneSlug] ?? 'hoang_cau'].name,
  siegeTomorrow: () => siegeWillHappen(state.day + 1),
  stormTomorrow: () => stormWillHappen(state.day + 1),
  // Dự báo thời tiết 24h: lịch thật của ngày hiện tại (bão/công thành)
  forecast: (): Forecast3D => buildForecast(state.day, stormWillHappen(state.day), stormWillHappen(state.day + 1), siegeWillHappen(state.day)),
  // Đợt 4 — chợ phiên: câu nhắc chợ cuối tuần cho bản tin 'forecast'
  // (null khi không phải tối thứ Sáu / sáng cuối tuần).
  marketLine: (day, hour) => marketForecastLine(day, hour, market.questDoneWeek, (id) => ITEMS[id]?.name ?? id),
  addXp,
  ensureQuest: () => {
    const q = ensureQuestForDay(quest, state.day);
    quest = q.state;
    // Danh tiếng: nhiệm vụ vừa quá hạn (bỏ mặc) thì tiếng xấu lan
    // xa — mọi NPC -5 tin cậy. Chạy đúng 1 lần vì justExpired chỉ
    // bật ở frame chuyển trạng thái (runHourlyTick chạy trước
    // refreshQuestVisual trong animate).
    if (q.justExpired) {
      for (const bs of npcBarter) noteQuestExpired(bs);
      showToast(`💔 Bỏ mặc nhiệm vụ cứu trợ — danh tiếng với các NPC -${REP3D.questLoss}.`);
    }
    return { justExpired: q.justExpired, giverName: questGiverName(quest.spotIdx), spotLabel: questSpotLabel(quest.spotIdx) };
  },
  pendingQuestBroadcast: () => pendingQuestBroadcast(quest, ITEMS[quest.itemId]?.name),
  markQuestBroadcast: (mode) => { quest = markQuestBroadcast(quest, mode); },
};
/** Đợt 3 loop3-survivor: host đài người sống sót cho block giờ
 *  'survivor' (survivor3d.ts) — bind 1 lần ở đây. */
const survivorHourlyHost: SurvivorHourlyHost = {
  radio: () => radio,
  survivor: () => survivor,
  herd: () => nearestHerd(player.x, player.z, [0, 1, 2, 3, 4, 5].map((i) => zombieAi.herdTarget(i))),
  zombiesNear100: () => zombieIndex.queryRadius(player.x, player.z, 100).length,
  stormTomorrow: () => stormWillHappen(state.day + 1),
  siegeTonight: () => siegeWillHappen(state.day),
  meetupDist: () => {
    if (!currentMap) return null;
    const spec = rollSurvivorMeetup(state.day);
    const a = resolveSurvivorAnchor(currentMap, spec.spotIdx);
    if (!a) return null;
    return Math.hypot(a.x - player.x, a.z - player.z);
  },
  addXp,
  itemName: (id) => ITEMS[id]?.name ?? id,
};
const zombiePopHourlyHost: ZombiePopHourlyHost = {
  pop: () => zombiePop,
  drainLoudNoises: () => { const n = recentLoudNoises; recentLoudNoises = []; return n; },
};
const powerHourlyHost: PowerHourlyHost = {
  grid: () => powerGrid,
  zoneName: (z) => ZONES[SLUG_TO_ZONE[z] ?? 'hoang_cau'].name,
  isBlackoutNotified: (z) => powerToastedZones.has(z),
  markBlackoutNotified: (z) => { powerToastedZones.add(z); },
};

/** Gần nguồn nhiệt lúc này hay không — cùng biểu thức nearHeat
 *  trong animate (lửa molotov 12m / máy phát đang chạy / lửa trại
 *  còn củi trong warmRadius); tính tươi 1 lần/giờ cho block cảm
 *  lạnh + lúc ngủ, không đụng vòng frame (Q8 giữ nguyên). */
function nearHeatNow(): boolean {
  return fxMgr.fires.some((f) => Math.hypot(f.x - player.x, f.z - player.z) < 12)
    || fxMgr.generators.some((g) => g.fuel.running && Math.hypot(g.x - player.x, g.z - player.z) < GENERATOR3D.powerRadius)
    || campfiresHere().some((f) => f.fuel > 0 && Math.hypot(f.x - player.x, f.z - player.z) < CAMPFIRE3D.warmRadius);
}

const coldHourlyHost: ColdHourlyHost = {
  cold: () => coldState,
  bodyTempC: () => deep.tempC,
  stormToday: () => stormWillHappen(state.day),
  nearHeat: () => nearHeatNow(),
  indoors: () => state.currentBuilding >= 0,
  onAntibiotics: (m) => antibioticsActive(med3d, m),
  cough: (r) => combat.alert(player.x, player.z, r),
  addHp: (d) => { state.hp = Math.max(0, Math.min(state.maxHp, state.hp + d)); },
  setStaminaMult: (m) => { coldStaminaMult = m; },
};

/** Nhà vừa cháy rụi (fire3d — gọi từ tick lửa theo giờ, chỉ nhà ở
 *  quận hiện tại): ván chắn thành tro (gỡ khỏi store không thì
 *  loadZone apply lại) + dọn live state; cửa vỡ nát, mở toang
 *  (snapshot lúc đổi quận vẫn giữ doorHp 0 / open — nhà cháy rụi
 *  mãi mở toang); kính vỡ hết. Loot tro: hook ở openLootModal. */
function onHouseBurntOut(zone: string, bIdx: number): void {
  barricadeStore = barricadeStore.filter((b) => !(b.zone === zone && b.bIdx === bIdx));
  if (zone !== state.zoneSlug) return;
  interiorMgr.barricades.delete(bIdx);
  interiorMgr.windowBarricades.delete(bIdx);
  interiorMgr.brokenDoors.add(bIdx);
  interiorMgr.openDoors.add(bIdx);
  zombieAi.applyDoorState(bIdx, 0, 0, 0);
  zombieAi.applyWindowState(bIdx, 0, 0);
  zombieAi.applySmashedWindow(bIdx);
  refreshHouseFireVisuals();
}

const fireHourlyHost: FireHourlyHost = {
  fires: () => houseFires,
  zone: () => state.zoneSlug,
  stormToday: () => stormWillHappen(state.day),
  litCampfires: () => campfiresHere().filter((f) => f.fuel > 0),
  houses: () => currentMap ? currentMap.buildings.map((b, i) => {
    const c = houseCenter(b.poly);
    return { bIdx: i, x: c.x, z: c.z, floors: buildingFloorCount3D(b) };
  }) : [],
  nearestHouseDist: (x, z) => nearestHouseBoundaryDist(x, z),
  playerInsideBIdx: () => state.currentBuilding,
  generators: () => fxMgr.generators.map((g) => ({ x: g.x, z: g.z, running: g.fuel.running })),
  alert: (x, z, r) => combat.alert(x, z, r),
  addHp: (d) => { state.hp = Math.max(0, Math.min(state.maxHp, state.hp + d)); },
  destroyGenerator: (x, z) => {
    if (!fxMgr.removeGeneratorAt(x, z)) return;
    placedGenerators = placedGenerators.filter((g) => !(g.zone === state.zoneSlug && g.x === x && g.z === z));
  },
  onBurntOut: (zone, bIdx) => onHouseBurntOut(zone, bIdx),
  afterTick: () => refreshHouseFireVisuals(),
};

/** Host sét bén lửa (lightningfire3d): điểm sét → giết zombie gần,
 *  giật người chơi ngoài trời, bén nhà/cây sát điểm sét. Cây lấy từ
 *  cityResult.trees (planCityDetails của quận đang load — không gọi
 *  lại plan, plan 1–2 giây/lần). */
const lightningFireHost: LightningFireHost = {
  zone: () => state.zoneSlug,
  fires: () => houseFires,
  houseFloors: (bIdx) => currentMap ? buildingFloorCount3D(currentMap.buildings[bIdx]) : 1,
  nearestHouseDist: (x, z) => nearestHouseBoundaryDist(x, z),
  trees: () => cityResult?.trees ?? [],
  treeFires: () => treeFires,
  px: () => player.x,
  pz: () => player.z,
  playerInsideBIdx: () => state.currentBuilding,
  addHp: (d) => { state.hp = Math.max(0, Math.min(state.maxHp, state.hp + d)); },
  zombies: () => zombies,
  damageZombie: (i, dmg) => { const zb = zombies[i]; if (zb?.alive) combat.damage(zb, dmg, 0, 0); },
  alert: (x, z, r) => combat.alert(x, z, r),
};

const treeFireHourlyHost: TreeFireHourlyHost = {
  zone: () => state.zoneSlug,
  trees: () => cityResult?.trees ?? [],
  treeFires: () => treeFires,
  alert: (x, z, r) => combat.alert(x, z, r),
  afterTick: () => refreshTreeFireVisuals(),};
/** Đợt 4 — chợ phiên: host block giờ 'market' (market3d.ts) — bind
 *  1 lần ở đây. refresh() làm mới visual + toast mở/đóng chợ. */
const marketHourlyHost: MarketHourlyHost = {
  refresh: () => refreshMarketVisual(),};
/** Đợt 5-preserve: host phơi khô cho block giờ 'preserve'
 *  (preserve3d.ts) — bind 1 lần ở đây. */
const preserveHourlyHost: PreserveHourlyHost = {
  racks: () => dryingRacks,
  zone: () => state.zoneSlug,
  zombiesNear: (x, z, r) => zombieIndex.queryRadius(x, z, r).length,
  afterTick: () => { rackVersion++; refreshRackVisuals(); },
};

/** Đợt 5 — chợ đen: host block giờ 'blackmarket' (blackmarket3d.ts)
 *  — bind 1 lần ở đây. refresh() làm mới visual + toast mở/đóng
 *  chợ; crowdNoise() phát nhịp ồn tại điểm chợ kéo zombie tới. */
const blackMarketHourlyHost: BlackMarketHourlyHost = {
  refresh: () => refreshBlackMarketVisual(),
  crowdNoise: () => {
    if (blackMarketAnchor) combat.alert(blackMarketAnchor.x, blackMarketAnchor.z, BLACKMARKET3D.crowdNoiseRadius);
  },
};

// feat-carparts: bình xăng nứt rò xăng theo giờ (xe đỗ cũng rò).
const carPartsHourlyHost: CarPartsHourlyHost = {
  vehicles: () => vehicleMgr.vehicles,
};

function buildHourlyCtx(prevAbsMin: number, curHr: number): HourlyCtx {
  return {
    day: state.day,
    hour: curHr,
    prevAbsMin,
    nowAbsMin: nowAbsMin(),
    zoneSlug: state.zoneSlug,
    px: player.x,
    pz: player.z,
    countItem: (id) => countItem(id),
    removeItem: (id, qty) => removeItem(id, qty),
    itemName: (id) => ITEMS[id]?.name,
    toast: (m) => showToast(m),
    save: () => saveGame(true),
    sky: skyHourlyHost,
    siege: siegeHourlyHost,
    heli: heliHourlyHost,
    escape: escapeHourlyHost,
    dog: dogHourlyHost,
    cat: catHourlyHost,
    chicken: chickenHourlyHost,
    radio: radioHourlyHost,
    survivor: survivorHourlyHost,
    zombiePop: zombiePopHourlyHost,
    power: powerHourlyHost,
    cold: coldHourlyHost,
    fire: fireHourlyHost,
    treefire: treeFireHourlyHost,
    market: marketHourlyHost,
    blackmarket: blackMarketHourlyHost,
    preserve: preserveHourlyHost,
    carparts: carPartsHourlyHost,
  };}

// --- Bảng 30 entry [E] (S4) -------------------------------------------------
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
// thì thùng, không thì cửa (giữ đúng hành vi loop7-build); đồ nhỏ
// (interiorprop, 47, đợt 24) thách đấu người thắng đó bằng dist
// thật — gần hơn thì thắng.
// Entry BỌC các hàm try* cũ — logic vẫn ở main3d.ts, trừ bẫy (S5:
// sống trong forage3d.ts, đăng ký bằng registerTrapInteracts()),
// tủ/cửa/cửa sổ/cầu thang (S6a: sống trong loot3d.ts / build3d.ts /
// multifloor3d.ts, đăng ký bằng register*Interacts()), NPC/chó/
// xe (S6b: sống trong barter3d.ts / dog3d.ts / vehicles3d.ts, đăng
// ký bằng register*Interacts()) và thương nhân/nhiệm vụ radio/
// điểm hẹn/hầm/radio đồn/cổng/máy phát (S6c1: sống trong
// trader3d.ts / radioquest3d.ts / escape3d.ts / world3d.ts /
// radio3d.ts / weather3d.ts / generator3d.ts, đăng ký bằng
// register*Interacts()); S6 di dời các entry còn lại.
function registerAllInteracts(): void {
  // 0) loop5-trader: thương nhân lang thang — BƯỚC ĐẦU TIÊN.
  // S6c1: entry sống trong trader3d.ts (registerTraderInteracts).
  registerTraderInteracts();
  // 0a) Đợt 4 — chợ phiên cuối tuần ở Hồ Gươm — NGAY SAU thương
  // nhân (priority 1, sau trader 0, trước radioquest 5; cùng họ
  // điểm bán ngoài trời). Entry sống trong market3d.ts.
  registerMarketInteracts();
  // 0a2) Đợt 5 — chợ đen ban đêm ở Ga Hà Nội — NGAY SAU chợ phiên
  // (priority 2, sau market 1, trước radioquest 5; cùng họ điểm
  // bán ngoài trời). Entry sống trong blackmarket3d.ts.
  registerBlackMarketInteracts();
  // 0b) loop6-radioquest: người nhờ giúp qua đài — NGAY SAU thương nhân.
  // S6c1: entry sống trong radioquest3d.ts (registerQuestInteracts).
  registerQuestInteracts();
  // 0b2) Đợt 3 loop3-survivor: điểm hẹn đổi đồ của nhóm người sống
  // sót — NGAY SAU nhiệm vụ radio (cùng họ điểm hẹn ngoài trời).
  // Entry sống trong survivor3d.ts (registerSurvivorInteracts).
  registerSurvivorInteracts();
  // 0c) loop9-escape: điểm hẹn trực thăng Sân ga Hà Nội — NGAY SAU nhiệm vụ radio.
  // S6c1: entry sống trong escape3d.ts (registerEscapeInteracts).
  registerEscapeInteracts();
  // 1) Recruit NPC: chưa chiêu mộ thì chiêu mộ, đã chiêu mộ thì mở modal trao đổi đồ.
  // S6b: entry sống trong barter3d.ts (registerNpcInteracts).
  registerNpcInteracts();
  // 1b) loop10-dog: chó đồng hành — NGAY SAU NPC (cùng họ đồng hành).
  // S6b: entry sống trong dog3d.ts (registerDogInteracts).
  registerDogInteracts();
  registerCatInteracts();
  registerChickenInteracts();
  // 2) Explore 2026 Civil Defense Bunker — hầm trú, +1 huyết thanh.
  // S6c1: entry sống trong world3d.ts (registerBunkerInteracts).
  registerBunkerInteracts();
  // 2b) loop2-radio: radio cố định trên bàn đồn công an gần nhất.
  // S6c1: entry sống trong radio3d.ts (registerPoliceRadioInteracts).
  registerPoliceRadioInteracts();
  // 3) Zone Portal — cổng chuyển quận.
  // S6c1: entry sống trong weather3d.ts (registerPortalInteracts).
  registerPortalInteracts();
  // 3b) Generator: [E] near it refuels with a Can xăng, or reports
  // its level / remaining runtime when no can is spent.
  // S6c1: entry sống trong generator3d.ts (registerGeneratorInteracts).
  registerGeneratorInteracts();
  // 4) Open indoor furniture container modal (exact 2D looting flow!)
  // S6a: entry sống trong loot3d.ts (registerContainerInteracts) —
  // loop7-build: vật GẦN NHẤT thắng — tủ KHÔNG còn luôn thắng cửa
  // (bug kiểm mắt đợt 4). So bằng khoảng cách thật (nearestWins),
  // band container/door xem pickBandWinner.
  registerContainerInteracts();
  // 4b) loop5-supplydrop: thùng tiếp tế trực thăng — NGAY SAU tủ
  // (cùng họ container, loot 1 lần như mở tủ). Loot đã roll lúc
  // thả, nằm trên crate: mở modal với presetLoot là crate.loot.
  // S6c2: entry sống trong supplydrop3d.ts (registerSupplyCrateInteracts).
  registerSupplyCrateInteracts();
  // 4c) Đợt 23 — loot đồ nhỏ trong nhà — NGAY SAU thùng tiếp tế
  // (priority 47, trong band container/thùng/cửa 40–50, trước
  // door 50; cùng họ loot trong nhà với tủ, thách đấu tủ/cửa
  // bằng dist thật — đợt 24 đưa vào band, xem pickBandWinner).
  // Entry sống trong interiorloot3d.ts
  // (registerInteriorPropInteracts).
  registerInteriorPropInteracts();
  // 5) Open / close door (or unbarricade) — sau tủ/thùng như cũ.
  // S6a: entry sống trong build3d.ts (registerDoorInteracts).
  registerDoorInteracts();
  // 5b) loop7-build: gỡ ván cửa sổ — ngay sau cửa (cùng họ cửa),
  // trước thu cần câu / xe. Prompt xếp cửa sổ sau cửa nên khớp.
  // S6a: entry sống trong build3d.ts (registerWindowInteracts) —
  // loop12-pillar2: kính vỡ + leo cửa sổ.
  registerWindowInteracts();
  // 5c) PILLAR A4: cầu thang — ngay sau cửa/cửa sổ (cùng họ nhà),
  // trước thu cần câu / xe. Prompt xếp cầu thang sau cửa sổ nên khớp.
  // S6a: entry sống trong multifloor3d.ts (registerStairInteracts).
  registerStairInteracts();
  // Dây thừng ga — ngay sau cầu thang (cùng họ nhà/cửa sổ), trước
  // thu cần câu / xe. Entry sống trong sheetrope3d.ts
  // (registerSheetRopeInteracts): priority 54, thắng cửa sổ (55)
  // khi leo lên qua dây ở ngoài trời.
  registerSheetRopeInteracts();
  // Trạm xăng — ngay sau dây thừng (cùng họ placed ngoài trời).
  // Entry sống trong fuel3d.ts (registerFuelInteracts): priority
  // 51, sau band container/thùng/cửa (40–50), trước dây thừng (54).
  registerFuelInteracts();
  // 6) Deep fishing: a line already out wins over everything below
  // (the prompt already shows the cast progress, so [E] reels in).
  // S6c2: 2 entry 'fishing-reel' (60) + 'fishing-cast' (100) sống
  // trong farming3d.ts (registerFishingInteracts) — cast là entry
  // cuối cùng, LUÔN khớp (fallback): entry cũ gọi hàm quăng cần vô
  // điều kiện ở cuối — không gần nước thì toast "Hãy đứng sát
  // bờ hồ", không có mồi thì toast "Cần Giun làm mồi!". Prompt thì
  // chỉ hiện khi gần nước (null ngoài bờ hồ → không hiện prompt).
  registerFishingInteracts();
  // 7) Vehicle (loop2-vehicles): xe không chìa thì [E] kích điện
  // (thất bại gây tiếng động kéo zombie tới); xe có chìa / đã kích
  // điện thì mở menu xe — sửa xe, mở cốp, hút xăng.
  // S6b: entry sống trong vehicles3d.ts (registerVehicleInteracts).
  registerVehicleInteracts();
  // 7b) Đợt 22 — loot cốp xe đỗ (TB-1): NGAY SAU xe lái được (cùng
  // họ xe, priority 71 sau vehicle 70, trước trap 80). Entry sống
  // trong trunkloot3d.ts (registerTrunkInteracts).
  registerTrunkInteracts();
  // 7c) Đợt 25 — thùng rác đường phố loot được (modal TB-1): NGAY
  // SAU cốp xe đỗ (cùng họ đồ ngoài phố, priority 72 sau trunkloot
  // 71, trước trap 80). Entry sống trong trashloot3d.ts
  // (registerTrashInteracts).
  registerTrashInteracts();
  // 7d) Đợt 27 — sạp hàng rong loot được (modal TB-1): NGAY SAU
  // thùng rác (cùng họ đồ ngoài phố, priority 73 sau trashloot 72,
  // trước trap 80). Entry sống trong stallloot3d.ts
  // (registerStallInteracts).
  registerStallInteracts();
  // 8) Traps (loop4-forage): entry sống trong forage3d.ts (S5) —
  // [E] near a trap collects / baits / picks it up; holding a
  // crafted trap places it here. After the vehicle on purpose.
  registerTrapInteracts();
  // Đợt 4-boilwater: múc nước hồ ở bờ nước — entry sống trong
  // boilwater3d.ts.
  registerBoilWaterInteracts();
  // Đợt 5-preserve: giá phơi — ngay sau bẫy (cùng họ placed
  // ngoài trời, priority 86, trước fire-douse
  // 87). Entry sống trong preserve3d.ts (registerPreserveInteracts).
  registerPreserveInteracts();
  // Đợt 6-traps2: bẫy phòng thủ — ngay sau giá phơi (cùng họ placed
  // ngoài trời, spike-pit 92 + electric-fence 93 sau chicken-coop
  // 91, trước forage 95). Entry sống trong traps23d.ts.
  registerTraps2Interacts();
  // 8c) Butchering (loop6-animals): [E] near a carcass butchers it
  // (needs a sharp blade). After the trap on purpose — the
  // prompt chain shows the carcass prompt before the farm/forage
  // prompt, so [E] must agree.
  // S6c2: entry sống trong animals3d.ts (registerButcherInteracts).
  registerButcherInteracts();
  // 8d) Campfire (loop8-e-priority): a PLACED fire claims [E] before
  // the farm / forage / fishing terrain actions — a fire 1m away
  // beats digging a plot at the same spot (autotest e-priority
  // FAIL: prompt said "Đào luống" next to a dead fire). It still
  // sits AFTER vehicle/trap/butcher, so the loop4-e-hijack
  // fix stands: a dead fire never swallows [E] from a vehicle or
  // any other placed object, only from terrain actions.
  // S6c2: entry sống trong cooking3d.ts (registerCampfireInteracts).
  registerCampfireInteracts();
  // Lửa lan (đợt 3): entry 'fire-douse' sống trong fire3d.ts
  // (registerFireInteracts) — priority 87, thắng lửa trại (89) /
  // xẻ thịt (88) khi đứng sát nhà cháy để dập được ngay.
  registerFireInteracts();
  // 9) Farming: dig / plant / water / harvest a plot in reach.
  // S6c2: entry sống trong farming3d.ts (registerFarmInteracts).
  registerFarmInteracts();
  // 9b) Foraging (loop4-forage): on park/grass landuse [E] searches
  // for 30 game-minutes (tryFarmInteract3D already declined there).
  // S6c2: entry sống trong forage3d.ts (registerForageInteracts).
  registerForageInteracts();
  // 11) loop12-pillar2: xác zombie — SAU nông trại/hái lượm (9/9b),
  // TRƯỚC quăng cần (10) trong handler (xem ghi chú đầu bảng:
  // prompt cũ xếp xác trước bẫy/luống nên NÓI DỐI khi đứng
  // cạnh cả xác lẫn bẫy/luống — registry lấy handler làm chuẩn).
  // Xác là vật đặt sẵn như bẫy/thùng nên thắng quăng cần, nhưng
  // thua mọi vật đặt sẵn + xe phía trên.
  // S6c2: entry sống trong pillar2_3d.ts (registerCorpseInteracts).
  registerCorpseInteracts();
  // 12) loop12-pillar2: tắt báo động ở bảng điều khiển trong nhà đang
  // hú — bước MỚI sau xác (cùng họ "trong nhà", prompt xếp sau xác).
  // S6c2: entry sống trong pillar2_3d.ts (registerAlarmInteracts).
  registerAlarmInteracts();
  // 13) Đợt 16 — moodstats: xem TV trong nhà (priority 94, sau rào
  // điện 93, trước hái lượm 95 — cùng họ "trong nhà" với báo động).
  // Entry sống trong moodstats3d.ts (registerTvInteracts).
  registerTvInteracts();
}
registerAllInteracts();

// --- Bảng 8 block giờ (S7) --------------------------------------------------
// Thứ tự THẬT của runHourlyTick cũ — hợp đồng, check_clock3d pin:
// sky (06:00/17:00/20:00) -> lightning -> siege -> helicopter ->
// escape -> dog -> radio -> zombiepop (di cư/hồi sinh meta lặng).
// Đổi thứ tự là đổi game: trực thăng phải trước thả hàng, escape
// phải trước radio (radio báo tin escape).
function registerHourlyCallbacks(): void {
  registerSkyHourly();
  registerLightningHourly();
  registerSiegeHourly();
  registerHelicopterHourly();
  registerEscapeHourly();
  registerDogHourly();
  registerCatHourly();
  registerChickenHourly();
  registerRadioHourly();
  registerSurvivorHourly();
  registerPowerHourly();
  registerColdHourly();
  registerFireHourly();
  registerTreeFireHourly();
  registerMarketHourly();
  registerBlackMarketHourly();
  registerPreserveHourly();
  registerZombiePopHourly();
  registerCarPartsHourly();}
registerHourlyCallbacks();

// --- S8: save registry -------------------------------------------------------
// Mỗi feature đăng ký fragment save của nó ở boot (registerAllSaveFragments);
// saveGame chỉ assemble, loadZone chỉ restore qua registry. Thứ tự đăng ký
// = thứ tự restore cũ trong loadZone (core → barricades → searchedFurn →
// loot → walls → generators → world flags → npcBarter → farm → traps →
// vehicles → cooking → radio → trader → quest → escape → sleep → siege →
// clothing → supplyDrops → corpses → alarms → animals → dogs;
// zombieMeta riêng phase 'pre-spawn', trước khi loadZone spawn zombie).
// Host = getter đọc state sống lúc gọi + setter ghi vào `let` của main3d
// (mẫu *HourlyHost của S7). Tên field save + version v5 + cờ zoneLoading
// giữ nguyên; save cũ thiếu field thì fragment tự chịu (optional).

const coreSaveHost: CoreSaveHost = { setRestoreFloor: (n) => { restoreFloor = n; } };
const barricadeSaveHost: BarricadeSaveHost = {
  store: () => barricadeStore,
  setStore: (s) => { barricadeStore = s; },
  live: () => liveBarricades(),
};
const wallSaveHost: WallSaveHost = {
  store: () => placedWalls,
  setStore: (w) => { placedWalls = w; },
  live: () => liveWalls(),
};
const searchedFurnSaveHost: SearchedFurnSaveHost = {
  all: () => [...interiorMgr.searchedFurn],
  add: (k) => { interiorMgr.searchedFurn.add(k); },
};
const lootedPropsSaveHost: LootedPropsSaveHost = {
  all: () => [...interiorMgr.lootedProps],
  add: (k) => { interiorMgr.lootedProps.add(k); },
};
const lootSaveHost: LootSaveHost = {
  lootedDays: () => lootedContainers,
  setLootedDays: (m) => { lootedContainers = m; },
  lootCache: () => containerLootCache,
  setLootCache: (m) => { containerLootCache = m; },
};
const generatorSaveHost: GeneratorSaveHost = {
  store: () => placedGenerators,
  setStore: (s) => { placedGenerators = s; },
  live: () => liveGenerators(),
};
const powerSaveHost: PowerSaveHost = {
  grid: () => powerGrid,
  setGrid: (g) => { powerGrid = g; },
};
const coldSaveHost: ColdSaveHost = {
  cold: () => coldState,
  setCold: (s) => { Object.assign(coldState, s); coldStaminaMult = staminaRegenMultForStage(coldState.stage); },
};
const fuelSaveHost: FuelSaveHost = {
  tanks: () => fuelTanks,
  setTanks: (t) => { fuelTanks = t; },
};
const exerciseSaveHost: ExerciseSaveHost = {
  exercise: () => exerciseState,
  setExercise: (s) => { exerciseState = s; },
};
const fireSaveHost: FireSaveHost = {
  fires: () => houseFires,
  setFires: (f) => { houseFires = f; },
};
const treeFireSaveHost: TreeFireSaveHost = {
  fires: () => treeFires,
  setFires: (f) => { treeFires = f; },
};
const skillBooksSaveHost: SkillBooksSaveHost = {
  skillbooks: () => skillBooksState,
  setSkillBooks: (s) => { skillBooksState = s; },};
/** Đợt 4 — chợ phiên: save host cho fragment 'market' (market3d.ts)
 *  — kho hàng + nhiệm vụ theo tuần của chợ Hồ Gươm. */
const marketSaveHost: MarketSaveHost = {
  state: () => market,
  setState: (s) => { market = s; },};
/** Đợt 5 — chợ đen: save host cho fragment 'blackmarket'
 *  (blackmarket3d.ts) — kho hàng theo đêm + đêm đã chặn đường. */
const blackMarketSaveHost: BlackMarketSaveHost = {
  state: () => blackmarket,
  setState: (s) => { blackmarket = s; },};
/** Đợt 5-preserve: host save giá phơi (preserve3d.ts). */
const preserveSaveHost: PreserveSaveHost = {
  racks: () => dryingRacks,
  setRacks: (r) => { dryingRacks = r; },
};
/** Đợt 6-traps2: save host bẫy phòng thủ (fragment `traps2`) —
 *  hố gai + hàng rào điện + nextTrap2Id (riêng với nextTrapId
 *  của bẫy thú). Sau restore thì refresh visual (loadZone gọi
 *  refreshTrap2Visuals ở cuối, như rack). */
const traps2SaveHost: Traps2SaveHost = {
  pits: () => spikePits,
  setPits: (p) => { spikePits = p; },
  fences: () => electricFences,
  setFences: (f) => { electricFences = f; },
  nextId: () => nextTrap2Id,
  setNextId: (n) => { nextTrap2Id = n; },
};
// UI đợt 5 — inventory polish: id món đã star (favorite). Món star
// không bị Vứt nhầm (chặn + báo ở nút Vứt) và không bị "Lấy tất cả"
// từ container cuốn đi; lưu qua fragment `invpolish` (key
// `favorites`, optional, không bump v5 — save cũ thì rỗng).
const favoriteIds: Set<string> = new Set();
const invpolishSaveHost: InvpolishSaveHost = {
  favorites: () => [...favoriteIds],
  setFavorites: (ids) => {
    favoriteIds.clear();
    for (const id of sanitizeFavorites(ids, (x) => x in ITEMS)) favoriteIds.add(id);
  },
  isKnownItem: (id) => id in ITEMS,
};
// UI đợt 8 — favorite công thức [C] (☆/★): id công thức đã ★, lưu
// qua fragment `craftfilter` (key `favRecipes`, optional, không bump
// v5 — save cũ thì rỗng). Khác favorite món đồ (`favoriteIds`) ở
// trên: đây là favorite công thức, không chặn Vứt/Lấy tất cả.
let favRecipeIds: string[] = [];
const craftfilterSaveHost: CraftfilterSaveHost = {
  favorites: () => [...favRecipeIds],
  setFavorites: (ids) => {
    favRecipeIds = sanitizeRecipeFavorites(ids, (x) => KNOWN_CRAFT_RECIPE_IDS.has(x));
  },
  isKnownRecipe: (id) => KNOWN_CRAFT_RECIPE_IDS.has(id),
};
// UI đợt 8 — thời gian chơi thực: host nối fragment playtime vào bộ
// đếm live của playtime3d.ts (set lại số sẽ xóa mốc tick).
const playtimeSaveHost: PlaytimeSaveHost = {
  getPlaytimeSec: () => getPlaytimeSec(),
  setPlaytimeSec: (s) => { setPlaytimeSec(s); },
};
const worldFlagsSaveHost: WorldFlagsSaveHost = {
  bunkers: () => worldMgr.bunkers,
  npcs: () => worldMgr.npcs,
};
const npcBarterSaveHost: NpcBarterSaveHost = {
  states: () => npcBarter,
  setStates: (b) => { npcBarter = b; },
  npcCount: () => worldMgr.npcs.length,
  rescueAt: () => lastRepRescueAbsMin,
  setRescueAt: (v) => { lastRepRescueAbsMin = v; },
};
const farmSaveHost: FarmSaveHost = {
  plots: () => farmPlots,
  setPlots: (p) => { farmPlots = p; },
  farmLastDay: () => farmLastDay,
  setFarmLastDay: (d) => { farmLastDay = d; },
  refreshPlots: () => refreshPlotMeshes(),
};
const trapSaveHost: TrapSaveHost = {
  traps: () => forageTraps,
  setTraps: (t) => { forageTraps = t; },
  setNextTrapId: (n) => { nextTrapId = n; },
  setTrapLastDay: (d) => { trapLastDay = d; },
};
const vehicleSaveHost: VehicleSaveHost = {
  serialize: () => vehicleMgr.serialize(),
  applySave: (s) => vehicleMgr.applySave(s),
};

// feat-carparts: sổ tình trạng phụ tùng rời (trong túi) — xem
// carparts3d.ts. Save cũ thiếu thì sổ trống (lắp phụ tùng lục
// được ở 75% mặc định).
let carPartConds: PartCondLedger = {};
const carPartsSaveHost: CarPartsSaveHost = {
  ledger: () => carPartConds,
  setLedger: (l) => { carPartConds = sanitizeLedger(l); },
};
// Đợt 6-herbal: số thuốc thảo dược đã chế — xem herbal3d.ts. Save cũ
// thiếu thì bắt đầu từ 0 (restore mặc định 0 khi field vắng).
const herbalSaveHost: HerbalSaveHost = {
  remediesCrafted: () => getHerbalRemediesCrafted(),
  setRemediesCrafted: (n) => setHerbalRemediesCrafted(n),
};
const cookingSaveHost: CookingSaveHost = {
  campfires: () => campfires,
  addCampfire: (f) => { campfires.push(f); },
  spoil: () => cookingSpoil,
  setSpoil: (s) => { cookingSpoil = s; },
  tainted: () => cookingTainted,
  setTainted: (t) => { cookingTainted = t; },
  inventoryIds: () => inv.stacks.map((s) => s.id),
  ownedDishQty: (id) => ownedDishQty(id),
};
const radioSaveHost: RadioSaveHost = {
  state: () => radio,
  setState: (r) => { radio = r; },
};
const traderSaveHost: TraderSaveHost = {
  state: () => trader,
  setState: (t) => { trader = t; },
};
const questSaveHost: QuestSaveHost = {
  state: () => quest,
  setState: (q) => { quest = q; },
};
const survivorSaveHost: SurvivorSaveHost = {
  state: () => survivor,
  setState: (s) => { survivor = s; },
};
const escapeSaveHost: EscapeSaveHost = {
  state: () => escape,
  setState: (e) => { escape = e; },
};
const sleepSaveHost: SleepSaveHost = {
  state: () => sleepSave,
  setState: (s) => { sleepSave = s; },
};
const panicSaveHost: PanicSaveHost = {
  state: () => panicSave,
  setState: (s) => { panicSave = s; },
};
const moodStatsSaveHost: MoodStatsSaveHost = {
  state: () => moodSave,
  setState: (s) => { moodSave = s; },
};
const caloriesSaveHost: CaloriesSaveHost = {
  state: () => calorieSave,
  setState: (s) => { calorieSave = s; },
};
const siegeSaveHost: SiegeSaveHost = {
  state: () => siege,
  setState: (s) => { siege = s; },
};
const clothingSaveHost: ClothingSaveHost = {
  worn: () => clothingWorn,
  setWorn: (w) => { clothingWorn = w; },
  refreshClothing: () => refreshPlayerClothing(),
};
const appearanceSaveHost: AppearanceSaveHost = {
  appearance: () => appearance,
  setAppearance: (a) => { appearance = a; },
  applyAppearance: () => applyAppearance(),
};
const onboardSaveHost: OnboardSaveHost = {
  hintsShown: () => hintsShown,
  setHintsShown: (ids) => { hintsShown = ids; },
};
// Đợt 15 — host save băng đạn: setGunMags backfill súng trong túi mà
// save cũ không có state (roll đạn nạp sẵn như súng mới vào túi).
const reloadSaveHost = {
  getGunMags: () => gunMags,
  setGunMags: (m: Record<string, GunMagState>) => {
    gunMags = m;
    for (const s of inv.stacks) {
      const def = ITEMS[s.id];
      if (def?.magSize !== undefined && gunMags[s.id] === undefined) gunMags[s.id] = freshGunMag(def.magSize);
    }
  },
  magSizeOf: (id: string) => ITEMS[id]?.magSize,
};
const supplyDropSaveHost: SupplyDropSaveHost = {
  crates: () => supplyDrops,
  setCrates: (d) => { supplyDrops = d; },
  setNextSupplyDropId: (n) => { nextSupplyDropId = n; },
};
const corpseSaveHost: CorpseSaveHost = {
  corpses: () => corpses,
  setCorpses: (c) => { corpses = c; },
  setNextCorpseId: (n) => { nextCorpseId = n; },
};
const alarmSaveHost: AlarmSaveHost = {
  alarms: () => houseAlarms,
  setAlarms: (a) => { houseAlarms = a; },
};
const sheetRopeSaveHost: SheetRopeSaveHost = {
  ropes: () => sheetRopes,
  setRopes: (r) => { sheetRopes = r; },
};
const animalSaveHost: AnimalSaveHost = {
  animals: () => animalStore,
  setAnimals: (a) => { animalStore = a; },
  carcasses: () => animalCarcasses,
  setCarcasses: (c) => { animalCarcasses = c; },
  liveAnimals: () => worldMgr.liveAnimals(),
  liveCarcasses: () => worldMgr.carcasses,
};
const dogSaveHost: DogSaveHost = {
  dogs: () => dogs,
  setDogs: (d) => { dogs = d; },
  setNextDogId: (n) => { nextDogId = n; },
  knownItem: (id) => id in ITEMS,
};
const catSaveHost: CatSaveHost = {
  cats: () => cats,
  setCats: (c) => { cats = c; },
  setNextCatId: (n) => { nextCatId = n; },
};
const chickenSaveHost: ChickenSaveHost = {
  chickens: () => chickens,
  setChickens: (c) => { chickens = c; },
  setNextChickenId: (n) => { nextChickenId = n; },
  coops: () => coops,
  setCoops: (k) => { coops = k; },
  setNextCoopId: (n) => { nextCoopId = n; },
};
const mapMarkSaveHost: MapMarkSaveHost = {
  mapMarks: () => mapMarks,
  setMapMarks: (m) => { mapMarks = m; },
  setNextMarkId: (n) => { nextMarkId = n; },
};
const hotbarSaveHost: HotbarSaveHost = {
  hotbar: () => hotbar,
  setHotbar: (s) => { hotbar = s; lastHotbarSig = ''; renderHotbar(); },
  isKnownAssignable: (id) => {
    const d = ITEMS[id];
    return !!d && isHotbarAssignableKind(d.kind);
  },
};
const zombiePopSaveHost: ZombiePopSaveHost = {
  pop: () => zombiePop,
  setPop: (p) => { zombiePop = p; },
  difficulty: () => state.difficulty,
};

/** SaveCtx cho một lần save/restore: `zoneSlug` = quận hiện tại (khi
 *  save) / quận đang vào (khi restore); `saveZone` = quận của save
 *  (fallback cho merge per-zone — save cũ không ghi zone thì thuộc
 *  quận của save, như code cũ). */
function buildSaveCtx(fileSlug: string, restore: unknown): SaveCtx {
  return {
    zoneSlug: state.zoneSlug,
    saveZone: (restore as { state?: { zoneSlug?: string } } | null)?.state?.zoneSlug ?? fileSlug,
    day: state.day,
    nowAbsMin: nowAbsMin(),
    generators: generatorSaveHost,
    power: powerSaveHost,
    walls: wallSaveHost,
    barricades: barricadeSaveHost,
    searchedFurn: searchedFurnSaveHost,
    lootedProps: lootedPropsSaveHost,
    loot: lootSaveHost,
    worldFlags: worldFlagsSaveHost,
    npcBarter: npcBarterSaveHost,
    farm: farmSaveHost,
    traps: trapSaveHost,
    vehicles: vehicleSaveHost,
    cooking: cookingSaveHost,
    radio: radioSaveHost,
    trader: traderSaveHost,
    quest: questSaveHost,
    escape: escapeSaveHost,
    sleep: sleepSaveHost,
    siege: siegeSaveHost,
    clothing: clothingSaveHost,
    supplyDrops: supplyDropSaveHost,
    corpses: corpseSaveHost,
    alarms: alarmSaveHost,
    sheetRopes: sheetRopeSaveHost,
    fuelStations: fuelSaveHost,
    fires: fireSaveHost,
    animals: animalSaveHost,
    dogs: dogSaveHost,
    cats: catSaveHost,
    chickens: chickenSaveHost,
    zombiePop: zombiePopSaveHost,
    cold: coldSaveHost,
    survivor: survivorSaveHost,
    exercise: exerciseSaveHost,
    treeFires: treeFireSaveHost,
    skillbooks: skillBooksSaveHost,
    market: marketSaveHost,
    blackmarket: blackMarketSaveHost,
    preserve: preserveSaveHost,
    carParts: carPartsSaveHost,
    herbal: herbalSaveHost,
    mapMarks: mapMarkSaveHost,
    traps2: traps2SaveHost,
    hotbar: hotbarSaveHost,
    invpolish: invpolishSaveHost,
    craftfilter: craftfilterSaveHost,
    playtime: playtimeSaveHost,
    appearance: appearanceSaveHost,
    onboard: onboardSaveHost,
    panic: panicSaveHost,
    reload: reloadSaveHost,
    moodstats: moodStatsSaveHost,
    calories: caloriesSaveHost,
  };}

/** Core fragment — state/deep/med3d/inventory/vị trí/tầng. Fragment duy
 *  nhất sống trong main3d (đóng trực tiếp lên scope main3d, không qua
 *  host module nào khác ngoài setRestoreFloor). */
function registerCoreSave(): void {
  registerSaveFragment({
    id: 'core', keys: ['state', 'deep', 'med3d', 'inventory', 'x', 'z', 'yaw', 'floor'], phase: 'main',
    save: (_ctx: SaveCtx) => ({
      state,
      deep,
      med3d: serializeMedical3d(med3d),
      inventory: inv.stacks,
      x: +player.x.toFixed(2), z: +player.z.toFixed(2), yaw: +player.yaw.toFixed(2),
      // PILLAR A4: tầng hiện tại (field optional, không bump v5 —
      // save cũ không có thì load về tầng trệt; restore + kẹp theo
      // số tầng thật của nhà ở cuối loadZone).
      floor: playerFloor,
    }),
    restore: (data, _ctx: SaveCtx) => {
      Object.assign(state, data.state as object);
      deep = { ...createDeepSurvival(), ...(data.deep as object) };
      // Đợt 16 — save cũ chỉ có 9 kỹ năng, kỹ năng mới
      // (Mộc/Nấu ăn/Nông nghiệp/Câu cá/Sơ cứu/Lén lút/Chạy nhanh/
      // Bước nhẹ) thiếu thì lấy mặc định Lv.1 — spread
      // nông ở trên thay cả object `skills` nên phải merge riêng.
      deep.skills = { ...createDeepSurvival().skills, ...(deep.skills as object) };
      med3d = deserializeMedical3d(data.med3d, state.bleeding);
      state.bleeding = isBleeding(med3d);
      // Đợt 15 — Sợ máu: đồng bộ đếm vết thương sau load, kẻo frame
      // đầu sau khi load tưởng vết thương cũ là vết mới mà +15 panic.
      prevWoundCount = med3d.wounds.length;
      lastKnoxStage = knoxStage(med3d);
      inv.replace(Array.isArray(data.inventory) ? (data.inventory as InvStack[]) : []);
      // loop9-hidecraft: túi load từ save gán thẳng (không qua addItem)
      // nên tính lại sức chứa — bao da trong túi phải +4 kg ngay.
      recalcMaxWeight();
      // loop10-autosave: tọa độ 0 là vị trí hợp lệ (gần tâm bản đồ) —
      // `Number(x) || player.x` cũ coi 0 là thiếu và giữ điểm spawn
      // ngẫu nhiên của loadZone, nên Tiếp tục từ save ở (0, z) đáp
      // sai chỗ. Chỉ giữ vị trí hiện tại khi save thiếu/không phải
      // số; yaw 0 cũng hợp lệ nên cùng cách kiểm.
      const rx = Number(data.x);
      if (Number.isFinite(rx)) player.x = rx;
      const rz = Number(data.z);
      if (Number.isFinite(rz)) player.z = rz;
      const ryaw = Number(data.yaw);
      if (Number.isFinite(ryaw)) player.yaw = ryaw;
      // PILLAR A4: đọc tầng từ save (field optional `floor` — save
      // cũ không có thì 0 = tầng trệt; áp dụng ở cuối loadZone).
      coreSaveHost.setRestoreFloor(Number.isFinite(Number(data.floor)) ? Math.floor(Number(data.floor)) : 0);
    },
  });
}

function registerAllSaveFragments(): void {
  registerCoreSave();
  registerZombiePopSave(); // pre-spawn — phase quyết định thứ tự chạy
  registerBarricadeSave();
  registerSearchedFurnSave();
  registerLootedPropsSave();
  registerLootSave();
  registerWallSave();
  registerGeneratorSave();
  registerPowerSave();
  registerWorldFlagsSave();
  registerNpcBarterSave();
  registerFarmSave();
  registerTrapSave();
  registerVehicleSave();
  registerCookingSave();
  registerRadioSave();
  registerTraderSave();
  registerQuestSave();
  registerEscapeSave();
  registerSleepSave();
  registerSiegeSave();
  registerClothingSave();
  registerSupplyDropSave();
  registerPillar2Save();
  registerAnimalSave();
  registerDogSave();
  registerCatSave();
  registerChickenSave();
  registerSheetRopeSave();
  registerColdSave();
  registerFuelSave();
  registerSurvivorSave();
  registerExerciseSave();
  registerFireSave();
  registerTreeFireSave();
  registerSkillBooksSave();
  registerMarketSave();
  registerBlackMarketSave();
  registerPreserveSave();
  registerCarPartsSave();
  registerHerbalSave();
  registerMapMarkSave();
  registerTraps2Save();
  registerHotbarSave();
  registerInvpolishSave();
  registerCraftfilterSave();
  registerPlaytimeSave();
  registerAppearanceSave();
  registerOnboardSave();
  registerPanicSave();
  registerReloadSave();
  registerMoodStatsSave();
registerCaloriesSave();
}
registerAllSaveFragments();

/** [E] — S4: 1 lần resolve qua registry (cùng resolve với prompt
 *  nổi trong animate qua interactPrompt). Thứ tự ưu tiên sống
 *  trong registerAllInteracts() — hàm này không còn chứa chuỗi
 *  if/else riêng nữa. */
function tryInteractE(): void {
  if (!currentMap || state.dead) return;
  const ctx = buildInteractCtx();
  const r = resolveInteract(ctx);
  // Đợt 16 — moodstats: bấm [E] làm gì cũng tính là hoạt động (reset
  // đồng hồ chán).
  if (r) { r.entry.act(r.target, ctx); noteMoodActivity(); }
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
  return `${mark(v.body)} Thân ${Math.round(v.body)}% · ${mark(v.engine)} Máy ${Math.round(v.engine)}% · ${mark(v.battery)} Ắc-quy ${Math.round(v.battery)}% · ${mark(v.tires)} Lốp ${Math.round(v.tires)}% · ${mark(v.tank)} Bình ${Math.round(v.tank)}% · ${mark(v.brakes)} Phanh ${Math.round(v.brakes)}% · ${mark(v.lights)} Đèn ${Math.round(v.lights)}%`;
}

function openVehicleModal(v: Vehicle3D): void {
  activeVehicle = v;
  vehicleModalMode = 'main';
  closeAllModals();
  modalVehicle.style.display = 'flex';
  renderVehicleModal();
}

/** UI đợt 14 — tìm kiếm + sắp xếp modal cốp xe: mỗi phía (trong cốp
 *  / túi của bạn) có ô tìm kiếm + dropdown Sắp xếp riêng, tái dùng
 *  INV_SORTS + comparator của loot đợt 10 và inv2Match (tìm theo
 *  tên/id, không phân biệt hoa thường) — cùng mẫu trader đợt 12 /
 *  barter đợt 13. Nhớ theo phiên, không lưu save, không bump v5. */
const trunkSort: { trunk: InvSortId; player: InvSortId } = { trunk: 'added', player: 'added' };
const trunkFilter: { trunk: Inv2Filter; player: Inv2Filter } = {
  trunk: { q: '', cat: 'all' },
  player: { q: '', cat: 'all' },
};
/** Đồng bộ dropdown Sắp xếp 1 phía của modal cốp xe — cùng mẫu
 *  renderBarterSort (option nạp 1 lần; select nằm ngoài list render
 *  lại nên không mất focus/selection). */
function renderTrunkSort(side: 'trunk' | 'player'): void {
  const sel = document.getElementById(side === 'trunk' ? 'trunk-sort-trunk' : 'trunk-sort-player') as HTMLSelectElement | null;
  if (!sel) return; // HTML cũ lệch cache thì chỉ mất sort, không throw
  if (sel.options.length === 0) {
    sel.innerHTML = INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    sel.addEventListener('change', () => { trunkSort[side] = sel.value as InvSortId; renderVehicleModal(); });
  }
  sel.value = trunkSort[side];
}
/** Chuyển đồ cốp xe theo số lượng đã chọn: cất vào cốp / lấy vào túi
 *  (đúng luật nút Cất/Lấy cũ — `fit` kẹp theo chỗ trống của cốp /
 *  trần túi nên số chọn vượt chỗ trống thì chỉ chuyển số vừa, hết
 *  chỗ thì chặn + toast như cũ). Xong thì render lại modal + HUD. */
function performTrunkTransfer(v: Vehicle3D, id: string, dir: 'store' | 'take', qty: number): void {
  const cap = trunkCapacityKg(v.kind);
  const used = trunkWeight(v.trunk, (x) => ITEMS[x]?.weight ?? 0.2);
  const w = ITEMS[id]?.weight ?? 0.2;
  const box = v.kind === 'bicycle' ? 'giỏ xe' : 'cốp xe';
  if (dir === 'take') {
    const st = v.trunk.find((t) => t.id === id);
    if (!st) return;
    const fit = Math.min(qty, st.qty, Math.floor((state.maxWeight - totalWeight() + 0.01) / w));
    if (fit <= 0) { showToast('⚠️ Túi đã đầy — không lấy thêm được!'); return; }
    if (trunkRemove(v.trunk, id, fit) && addItem(id, fit)) {
      // feat-carparts: phụ tùng lấy từ cốp xe có độ bền 75% trong sổ.
      if (isCarPartItem(id)) for (let i = 0; i < fit; i++) ledgerPush(carPartConds, id, CARPARTS3D.lootInstallCond);
      playLootChime();
      showToast(`📦 Lấy ${ITEMS[id].name} ×${fit} từ ${box}.`);
      pruneTaintedDishes3D(cookingTainted, ownedDishQty);
      renderVehicleModal(); syncHud(); saveGame(true);
    }
  } else {
    const st = inv.stacks.find((s) => s.id === id);
    if (!st) return;
    const fit = Math.min(qty, st.qty, Math.floor((cap - used + 0.01) / w));
    if (fit <= 0) { showToast(`⚠️ ${v.kind === 'bicycle' ? 'Giỏ xe' : 'Cốp'} đã đầy (${cap} kg) — không cất thêm được!`); return; }
    if (trunkAdd(v.trunk, v.kind, id, fit, (x) => ITEMS[x]?.weight ?? 0.2) && removeItem(id, fit)) {
      playLootChime();
      showToast(`📦 Cất ${ITEMS[id].name} ×${fit} vào ${box}.`);
      pruneTaintedDishes3D(cookingTainted, ownedDishQty);
      renderVehicleModal(); syncHud(); saveGame(true);
    }
  }
}

function renderVehicleModal(): void {
  const v = activeVehicle;
  if (!v) return;
  document.getElementById('vehicle-title')!.textContent = `${v.kind === 'bicycle' ? '🚲' : v.kind === 'truck' ? '🚚' : '🏍️'} ${v.name}`;
  const mech = deep.skills.mechanics.level;
  const cap = trunkCapacityKg(v.kind);
  const used = trunkWeight(v.trunk, (id) => ITEMS[id]?.weight ?? 0.2);
  const body = document.getElementById('vehicle-body')!;
  const trunkWrap = document.getElementById('vehicle-trunk-wrap')!;
  if (vehicleModalMode === 'trunk') {
    document.getElementById('vehicle-sub')!.textContent = `${v.kind === 'bicycle' ? 'Giỏ xe' : 'Cốp xe'}: ${used.toFixed(1)}/${cap} kg · ${vehicleCondText(v)}`;
    document.getElementById('vehicle-trunk-head')!.textContent = `📦 Trong ${v.kind === 'bicycle' ? 'giỏ xe' : 'cốp'} (${used.toFixed(1)}/${cap} kg)`;
    // Chế độ chính (menu xe) dùng #vehicle-body; chế độ cốp dùng khối
    // tĩnh #vehicle-trunk-wrap (input tìm kiếm nằm ngoài list render
    // lại nên gõ không mất focus — cùng mẫu barter đợt 13).
    body.innerHTML = '';
    body.style.display = 'none';
    trunkWrap.style.display = 'block';
    // UI đợt 14 — tìm kiếm + sắp xếp 2 phía (cùng mẫu barter đợt 13):
    // lọc bằng inv2Match rồi sort bằng compareInvStacks; filter trả
    // mảng mới nên sort không động v.trunk / inv.stacks gốc; Thứ tự
    // nhặt giữ nguyên thứ tự cốp / túi.
    renderTrunkSort('trunk');
    renderTrunkSort('player');
    const trunkShown = v.trunk.filter((st) => ITEMS[st.id] && inv2Match(st.id, trunkFilter.trunk));
    if (trunkSort.trunk !== 'added') trunkShown.sort((a, b) => compareInvStacks(a, b, trunkSort.trunk, ITEMS));
    const invShown = inv.stacks.filter((st) => ITEMS[st.id] && inv2Match(st.id, trunkFilter.player));
    if (trunkSort.player !== 'added') invShown.sort((a, b) => compareInvStacks(a, b, trunkSort.player, ITEMS));
    const trunkList = document.getElementById('vehicle-trunk-list')!;
    trunkList.innerHTML = trunkShown.length === 0
      ? (trunkFilter.trunk.q.trim()
        ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Không món nào khớp “${trunkFilter.trunk.q.trim()}” — thử từ khác.</div>`
        : `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">${v.kind === 'bicycle' ? 'Giỏ xe' : 'Cốp'} đang trống.</div>`)
      : trunkShown.map((st) => {
          const d = ITEMS[st.id];
          return `<div class="inv-row" data-itemtip="${st.id}" data-tipqty="${st.qty}"><div><b>${d ? d.name : st.id} ×${st.qty}</b><small>${d ? d.desc : ''} · ${((d?.weight ?? 0.2) * st.qty).toFixed(1)} kg</small></div><button class="sm-btn ok" data-trunk-take="${st.id}">Lấy</button></div>`;
        }).join('');
    const invList = document.getElementById('vehicle-inv-list')!;
    invList.innerHTML = invShown.length === 0
      ? (trunkFilter.player.q.trim()
        ? `<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Không món nào khớp “${trunkFilter.player.q.trim()}” — thử từ khác.</div>`
        : '<div style="color:#8fa0b0;font-size:12.5px;padding:10px 0;">Túi đang trống.</div>')
      : invShown.map((st) => {
          const d = ITEMS[st.id];
          return `<div class="inv-row" data-itemtip="${st.id}" data-tipqty="${st.qty}"><div><b>${d.name} ×${st.qty}</b><small>${d.desc} · ${(d.weight * st.qty).toFixed(1)} kg</small></div><button class="sm-btn" data-trunk-store="${st.id}">Cất</button></div>`;
        }).join('');
    trunkList.querySelectorAll('button[data-trunk-take]').forEach((b) => b.addEventListener('click', (e) => {
      const id = b.getAttribute('data-trunk-take')!;
      const st = v.trunk.find((t) => t.id === id);
      if (!st) return;
      // UI đợt 14 — stack >= 2 thì hỏi số lượng (tái dùng popup
      // dragqty), stack 1 cái thì lấy luôn như cũ.
      if (dragNeedsQtyChoice(st.qty)) openTrunkQtyPopup(id, ITEMS[id]?.name ?? id, st.qty, 'take', (e as MouseEvent).clientX, (e as MouseEvent).clientY);
      else performTrunkTransfer(v, id, 'take', st.qty);
    }));
    invList.querySelectorAll('button[data-trunk-store]').forEach((b) => b.addEventListener('click', (e) => {
      const id = b.getAttribute('data-trunk-store')!;
      const st = inv.stacks.find((s) => s.id === id);
      if (!st) return;
      if (dragNeedsQtyChoice(st.qty)) openTrunkQtyPopup(id, ITEMS[id]?.name ?? id, st.qty, 'store', (e as MouseEvent).clientX, (e as MouseEvent).clientY);
      else performTrunkTransfer(v, id, 'store', st.qty);
    }));
    return;
  }
  trunkWrap.style.display = 'none';
  body.style.display = '';
  // Chế độ chính: tình trạng + sửa xe + hút xăng + cốp.
  // Xe đạp chỉ có khung + lốp, không động cơ / ắc-quy / xăng: menu
  // chỉ hiện 2 bộ phận đó + giỏ xe, không có thay ắc-quy / hút xăng.
  document.getElementById('vehicle-sub')!.textContent = v.kind === 'bicycle'
    ? `${vehicleCondText(v)} · Giỏ xe ${used.toFixed(1)}/${cap} kg · Không cần chìa — lên là đạp · Cơ khí cấp ${mech}${state.occupation === 'mechanic' ? ' (Thợ cơ khí)' : ''}`
    : `${vehicleCondText(v)} · Xăng ${Math.round(v.fuel)}% · ${v.hasKey ? '🔑 Có chìa khóa' : v.hotwired ? '🔑 Đã kích điện' : '🔑 Không chìa'} · Cơ khí cấp ${mech}${state.occupation === 'mechanic' ? ' (Thợ cơ khí)' : ''}`;
  const parts: VehiclePart[] = v.kind === 'bicycle' ? ['body', 'tires'] : ['body', 'engine', 'battery', 'tires', 'tank', 'brakes', 'lights'];
  const rows = parts.map((p) => {
    const val = Math.round(v[p]);
    const need = VEHICLES3D.repairMinLevel[p];
    const ok = val < 100 && mech >= need && countItem('scrap') >= 1;
    const why = val >= 100 ? 'Đã 100%' : mech < need ? `Cần Cơ khí ${need}` : countItem('scrap') < 1 ? 'Cần 1 Phế liệu' : '1 Phế liệu → +10';
    const label = v.kind === 'bicycle' && p === 'body' ? 'Khung xe' : VEHICLE_PART_LABEL[p];
    // feat-carparts: Tháo/Lắp phụ tùng thật (chỉ xe máy/ô tô, không
    // phải thân xe và không phải xe đạp — lốp xe đạp không phải lốp
    // ô tô). Lắp chỉ khi khe đã trống (0%): muốn thay bộ phận còn
    // trên xe thì tháo cái cũ ra trước (đúng Zomboid).
    let extra = '';
    if (v.kind !== 'bicycle' && p !== 'body') {
      const def = PART_DEFS[p as CarPart];
      const toolId = def.tool === 'wrench' ? 'wrench' : 'screwdriver';
      const toolLabel = def.tool === 'wrench' ? 'Cờ-lê' : 'Tua-vít';
      const hasTool = countItem(toolId) >= 1;
      const isMech = state.occupation === 'mechanic';
      const removeOk = val > 0 && mech >= def.minLevel && hasTool;
      const removePct = Math.round(removeChance(mech, def.minLevel, isMech) * 100);
      const bestCond = carPartConds[def.itemId]?.length ? Math.max(...carPartConds[def.itemId]) : CARPARTS3D.lootInstallCond;
      const installOk = val === 0 && mech >= def.minLevel && hasTool && countItem(def.itemId) >= 1;
      const installWhy = val > 0 ? 'Tháo cái cũ ra trước' : mech < def.minLevel ? `Cần Cơ khí ${def.minLevel}` : !hasTool ? `Cần ${toolLabel}` : countItem(def.itemId) < 1 ? 'Không có phụ tùng trong túi' : `Lắp vào ở ${bestCond}%`;
      extra = `<div style="display:flex;gap:4px;margin-top:4px;"><button class="sm-btn" data-remove-part="${p}" ${removeOk ? '' : 'disabled style="opacity:.45"'}>Tháo ${removePct}%</button><button class="sm-btn ok" data-install-part="${p}" ${installOk ? '' : 'disabled style="opacity:.45"'}>Lắp ${bestCond}%</button></div><div style="font-size:11.5px;color:#8fa0b0;">${installWhy} · cần ${toolLabel} + Cơ khí ${def.minLevel}</div>`;
    }
    return `<div class="inv-row"><div><b>${label}: ${val}%</b><small>Sửa: ${why} · +15 XP Cơ khí</small>${extra}</div><button class="sm-btn ok" data-repair="${p}" ${ok ? '' : 'disabled style="opacity:.45"'}>Sửa</button></div>`;
  }).join('');
  const batOk = v.kind !== 'bicycle' && v.battery < 100 && mech >= 1 && countItem('scrap') >= VEHICLES3D.batteryReplaceScrap;
  const siphonOk = v.kind !== 'bicycle' && v.fuel >= GENERATOR3D.siphonMinVehicleFuel;
  // feat-carparts: xe chết hẳn vì bộ phận nào (động cơ/thân/lốp 0%)
  // thì báo đúng bộ phận đó để người chơi biết sửa/thay cái gì.
  const deadParts = (['engine', 'body', 'tires'] as const).filter((p) => v[p] <= 0).map((p) => VEHICLE_PART_LABEL[p]);
  // Đợt 6-carsleep: nút Ngủ trong xe (chỉ ô tô + xe tải — xe máy/xe đạp
  // không có chỗ ngủ; đợt 46 dstruckdrive thêm xe tải). Xe chết hẳn /
  // không chìa thì disable kèm lý do (các gate còn lại — zombie gần,
  // đói/khát, bão — do openSleepModal báo bằng toast khi bấm).
  const sleepBtnHtml = v.kind !== 'car' && v.kind !== 'truck' ? ''
    : isVehicleDead(v)
      ? `<button class="sm-btn" disabled style="opacity:.45">🛌 Ngủ trong xe (xe chết hẳn)</button>`
      : !v.hasKey && !v.hotwired
        ? `<button class="sm-btn" disabled style="opacity:.45">🛌 Ngủ trong xe (cần chìa/kích điện)</button>`
        : `<button class="sm-btn ok" data-car-sleep>🛌 Ngủ trong xe</button>`;
  body.innerHTML = `${sleepBtnHtml ? `<div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;">${sleepBtnHtml}</div>` : ''}<div style="font-weight:700;margin:6px 0 2px;">🔧 Sửa xe (đứng gần xe mới sửa được)</div>${rows}
    ${v.kind === 'bicycle' ? '' : `<div class="inv-row"><div><b>🔋 Thay ắc-quy mới → 100%</b><small>${VEHICLES3D.batteryReplaceScrap} Phế liệu + Cơ khí 1 · +25 XP Cơ khí</small></div><button class="sm-btn ok" data-replace-battery ${batOk ? '' : 'disabled style="opacity:.45"'}>Thay</button></div>`}
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
      <button class="sm-btn ok" data-open-trunk>📦 Mở ${v.kind === 'bicycle' ? 'giỏ xe' : 'cốp'} (${used.toFixed(1)}/${cap} kg)</button>
      ${v.kind === 'bicycle' ? '' : `<button class="sm-btn" data-siphon ${siphonOk ? '' : 'disabled style="opacity:.45"'}>⛽ Hút xăng (+1 Can)</button>`}
    </div>
    ${v.kind === 'bicycle' && isHeavilyDamaged(v) ? '<div style="color:#ffb02e;font-size:12.5px;margin-top:10px;">🚲 Khung cong vênh (khung &lt; 30%) — tốc độ tối đa giảm 30%.</div>' : ''}
    ${v.kind !== 'bicycle' && isHeavilyDamaged(v) ? '<div style="color:#ffb02e;font-size:12.5px;margin-top:10px;">💨 Xe hỏng nặng (thân &lt; 30%) — đang bốc khói, tốc độ tối đa giảm 30%.</div>' : ''}
    ${isVehicleDead(v) ? `<div style="color:#ff6b6b;font-size:12.5px;margin-top:6px;">☠️ Xe chết hẳn (${deadParts.join(', ')} 0%) — sửa ${deadParts.join(' / ')} về trên 0 mới ${v.kind === 'bicycle' ? 'đạp' : 'lái'} được.</div>` : ''}`;
  body.querySelectorAll('button[data-repair]').forEach((b) => b.addEventListener('click', () => {
    const part = b.getAttribute('data-repair')! as VehiclePart;
    const r = repairPart(v, part, deep.skills.mechanics.level, countItem('scrap'));
    if (!r.ok) { showToast(r.reason ?? 'Không sửa được.'); return; }
    removeItem('scrap', r.scrapUsed);
    addXp('mechanics', r.xp);
    vehicleMgr.refreshSmoke(v);
    vehicleMgr.refreshLights(v);
    playLootChime();
    showToast(`🔧 Sửa ${VEHICLE_PART_LABEL[part]} +10 → ${Math.round(v[part])}% (tốn 1 Phế liệu)`);
    renderVehicleModal(); syncHud(); saveGame(true);
  }));
  // feat-carparts: Tháo phụ tùng khỏi xe (thành công thì phụ tùng vào
  // túi với đúng độ bền vừa tháo; trượt thì bộ phận trên xe mẻ thêm,
  // có thể vỡ hẳn — vẫn được ít XP).
  body.querySelectorAll('button[data-remove-part]').forEach((b) => b.addEventListener('click', () => {
    const part = b.getAttribute('data-remove-part')! as CarPart;
    const def = PART_DEFS[part];
    const toolId = def.tool === 'wrench' ? 'wrench' : 'screwdriver';
    const r = removePart(v, part, mech, countItem(toolId) >= 1, state.occupation === 'mechanic');
    if (!r.ok && r.xp === 0) { showToast(r.reason ?? 'Không tháo được.'); return; }
    if (!r.ok) {
      addXp('mechanics', r.xp);
      vehicleMgr.refreshLights(v);
      showToast(`⚠️ ${r.reason ?? 'Tháo trượt.'}`);
      renderVehicleModal(); syncHud(); saveGame(true);
      return;
    }
    addItem(def.itemId, 1);
    ledgerPush(carPartConds, def.itemId, r.cond ?? CARPARTS3D.lootInstallCond);
    addXp('mechanics', r.xp);
    vehicleMgr.refreshLights(v);
    playLootChime();
    showToast(`🔧 Tháo ${def.label} (${Math.round(r.cond ?? 0)}%) khỏi ${v.name} — đã vào túi, lắp sang xe khác được.`);
    renderVehicleModal(); syncHud(); saveGame(true);
  }));
  // feat-carparts: Lắp phụ tùng vào khe đã trống (muốn thay bộ phận
  // còn trên xe thì tháo cái cũ ra trước). Lắp trượt thì phụ tùng
  // trong túi mẻ −20 nhưng vẫn giữ lại để thử lại.
  body.querySelectorAll('button[data-install-part]').forEach((b) => b.addEventListener('click', () => {
    const part = b.getAttribute('data-install-part')! as CarPart;
    const def = PART_DEFS[part];
    const toolId = def.tool === 'wrench' ? 'wrench' : 'screwdriver';
    if (countItem(def.itemId) < 1) { showToast(`Trong túi không có ${def.label} để lắp — lục ở gara / cốp xe hỏng / cửa hàng phụ tùng.`); return; }
    const cond = ledgerPopBest(carPartConds, def.itemId) ?? CARPARTS3D.lootInstallCond;
    const r = installPart(v, part, cond, mech, countItem(toolId) >= 1, state.occupation === 'mechanic');
    if (!r.ok && r.xp === 0) {
      // Gate (thiếu dụng cụ / cấp / khe chưa trống): trả lại độ bền
      // vào sổ, không mất gì.
      ledgerPush(carPartConds, def.itemId, cond);
      showToast(r.reason ?? 'Không lắp được.');
      return;
    }
    if (!r.ok) {
      ledgerSetOne(carPartConds, def.itemId, r.damagedCond ?? cond);
      addXp('mechanics', r.xp);
      showToast(`⚠️ ${r.reason ?? 'Lắp trượt.'}`);
      renderVehicleModal(); syncHud(); saveGame(true);
      return;
    }
    removeItem(def.itemId, 1);
    addXp('mechanics', r.xp);
    vehicleMgr.refreshLights(v);
    playLootChime();
    showToast(`🔧 Lắp ${def.label} (${Math.round(cond)}%) vào ${v.name} — xe chạy ngon hơn hẳn!`);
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
  // Đợt 6-carsleep: nút Ngủ trong xe mở modal ngủ (gate do
  // openSleepModal kiểm — xe máy/xe đạp không có nút này).
  body.querySelector('button[data-car-sleep]')?.addEventListener('click', () => {
    closeAllModals();
    openSleepModal();
  });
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
  // UI đợt 6 — chết xóa đúng ô đang chơi (permadeath); các ô khác
  // giữ nguyên (dòng SAVE_KEY ở trên giữ cho check_autosave pin).
  if (currentSaveSlot !== 1) localStorage.removeItem(saveKeyForSlot(currentSaveSlot));
  document.getElementById('go-summary')!.textContent = `${reason}. ${state.charName} đã sống sót ${state.day} ngày và hạ ${state.kills} zombie tại Hà Nội 2026.`;
  // UI đợt 5 — màn chết thống kê cùng mẫu màn thắng (dữ liệu đã có
  // trong state/quest/deep/escape).
  const topSkill = (Object.keys(deep.skills) as SkillKey[]).map((k) => deep.skills[k])
    .sort((a, b) => b.level - a.level || b.xp - a.xp)[0];
  document.getElementById('go-stats')!.innerHTML =
    `Sống sót: <b>${state.day} ngày</b> · Zombie đã hạ: <b>${state.kills}</b><br>` +
    `Kỹ năng cao nhất: <b>${topSkill.name} Lv.${topSkill.level}</b><br>` +
    `Nhiệm vụ cứu trợ đã giúp: <b>${quest.completedCount}</b> · Huyết thanh: <b>${deep.serum}/3</b> · Chuyến bay đã lỡ: <b>${escape.missedCount}</b><br>` +
    `Thời gian chơi thực: <b>${formatPlaytimeVi(getPlaytimeSec())}</b>`;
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
  // UI đợt 6 — thắng xóa đúng ô đang chơi; các ô khác giữ nguyên.
  if (currentSaveSlot !== 1) localStorage.removeItem(saveKeyForSlot(currentSaveSlot));
  const carried = inv.stacks.reduce((n, s) => n + (s?.qty ?? 0), 0);
  const carriedKg = totalWeight().toFixed(1);
  document.getElementById('win-summary')!.textContent = `${state.charName} đã lên trực thăng cứu hộ ở Sân ga Hà Nội và rời khỏi Hà Nội 2026 — sống sót!`;
  document.getElementById('win-stats')!.innerHTML =
    `Sống sót: <b>${state.day} ngày</b> · Zombie đã hạ: <b>${state.kills}</b><br>` +
    `Đồ mang theo lúc lên máy bay: <b>${carried} món (${carriedKg} kg)</b><br>` +
    `Hành trang đã bàn giao: <b>4 Can xăng · 6 Đồ hộp · 3 Băng gạc · 2 Kháng sinh</b><br>` +
    `Chuyến bay đã lỡ: <b>${escape.missedCount}</b> · Nhiệm vụ cứu trợ đã giúp: <b>${quest.completedCount}</b> · Huyết thanh: <b>${deep.serum}/3</b><br>` +
    `Thời gian chơi thực: <b>${formatPlaytimeVi(getPlaytimeSec())}</b>`;
  closeAllModals();
  hideInteractPrompt();
  modalWin.style.display = 'flex';
  syncHud();
}

// --- HUD Sync ---------------------------------------------------------------
/** Mẫu đo tốc độ xe đạp cho đồng hồ HUD (loop6-bicycle-speedo): vị trí +
 *  thời gian SIM đã trôi kể từ mốc + km/h đã hiện, để tính km/h từ quãng
 *  đường thực đi được (xem bicycleMeasuredKmh). Đo theo thời gian SIM
 *  (dt từng khung hình, đã clamp 0,05s) chứ không theo wall-clock:
 *  lúc fps thấp (< 20) dt bị clamp nên thế giới chạy chậm hơn thời
 *  gian thật, đo bằng Date.now() sẽ đọc thiếu (đạp 1 m/s mà chỉ hiện
 *  0 km/h). Mốc chỉ dời khi đã đo xong (đủ 0,05s sim = 1 khung hình
 *  đã clamp), không dời mỗi lần gọi — gọi mỗi frame mà dời mốc liên
 *  tục thì không bao giờ đủ cửa sổ để đo. */
let bikeSpeedSample: { id: number; x: number; z: number; elapsed: number; kmh: number } | null = null;
/** km/h hiển thị cho xe đạp: đo từ quãng đường thực đi được kể từ mốc
 *  (xem bicycleMeasuredKmh) — tốc độ tức thời về 0 ngay khi nhả W nên
 *  đồng hồ cũ luôn hiện 0 với input kiểu tap dù xe vẫn đang lăn.
 *  dtSim = thời gian SIM của khung hình này (0 khi gọi từ syncHud /
 *  tooltip, không biết dt): cộng dồn tới đủ 0,05s sim (1 khung hình
 *  đã clamp) mới đo lại, chưa đủ thì giữ số cũ; đổi xe / xuống xe thì
 *  reset mẫu (syncHud tự reset khi không còn lái xe đạp). */
function bicycleDisplayKmh(dtSim = 0): number {
  const v = drivingVehicle!;
  let kmh: number;
  if (bikeSpeedSample && bikeSpeedSample.id === v.id) {
    const elapsed = bikeSpeedSample.elapsed + dtSim;
    if (elapsed >= 0.05) {
      const dist = Math.hypot(v.x - bikeSpeedSample.x, v.z - bikeSpeedSample.z);
      kmh = bicycleMeasuredKmh(dist, elapsed);
      bikeSpeedSample = { id: v.id, x: v.x, z: v.z, elapsed: 0, kmh };
    } else {
      // Chưa đủ 0,05s sim: giữ số cũ, chỉ cộng dồn thời gian — KHÔNG
      // dời mốc vị trí, không thì quãng đường đo luôn ~0.
      kmh = bikeSpeedSample.kmh;
      bikeSpeedSample.elapsed = elapsed;
    }
  } else {
    kmh = Math.round(Math.abs(v.speed) * BICYCLE3D.kmhFactor);
    bikeSpeedSample = { id: v.id, x: v.x, z: v.z, elapsed: 0, kmh };
  }
  return kmh;
}

/** Đổi màu 1 thanh trạng thái theo mức (UI đợt 11 — barcolors):
 *  toggle cả 2 class để trạng thái cũ không kẹt lại khi mức đổi. */
function applyBarSev(el: HTMLElement, sev: BarSev): void {
  el.classList.toggle('bar-warn', sev === 'warn');
  el.classList.toggle('bar-bad', sev === 'bad');
}

function syncHud(): void {
  const zId = SLUG_TO_ZONE[state.zoneSlug] ?? 'hoang_cau';
  hudZone.textContent = `${ZONES[zId].name}, Hà Nội 2026`;
  const hh = String(Math.floor(state.gameMinutes / 60) % 24).padStart(2, '0');
  const mm = String(Math.floor(state.gameMinutes % 60)).padStart(2, '0');
  // loop7-seasonal: đồng hồ hiện thêm thứ + ngày/tháng dương lịch
  // (ngày 1 = 1/1/2026, thứ Năm) + số ngày sinh tồn, vd "Thứ Năm,
  // 1/1 · Ngày 1 | 09:00"; tuần Tết thêm "· 🧧 Tết" (dòng thời tiết
  // dưới đã có "Mùa Nồm/Nóng/Lạnh" nên không lặp nhãn mùa thường).
  // UI đợt 2 — đồng hồ HUD chuẩn Zomboid: người chơi luôn biết thứ
  // trong tuần và mình sống được bao lâu.
  // UI đợt 3 — dòng Tết 1 dòng trên desktop: tuần Tết gắn class .tet
  // (font 12.5px, không letter-spacing) — dòng dài nhất (ngày 50,
  // "Thứ Năm, 19/2 · Ngày 50 · 🧧 Tết | 09:01") đo được ~248px, vừa
  // lòng panel 262px; mobile vẫn được 2 dòng (white-space bình thường).
  const gd = gameDateForDay(state.day);
  hudClock.textContent = `${weekdayVi(state.day)}, ${gd.dayOfMonth}/${gd.month} · Ngày ${state.day}${gd.tet ? ` · ${seasonLabelForDay(state.day)}` : ''} | ${hh}:${mm}`;
  hudClock.classList.toggle('tet', gd.tet);
  // UI đợt 5 — nút tốc độ thời gian: nút đang chọn sáng (mặc định 1×).
  for (const b of timeSpeedBtns) b.classList.toggle('active', Number(b.dataset.speed) === timeSpeed);
  // UI đợt 6 — nút cảm ứng CHẠY/LÉN tô trạng thái (giữ chạy / đang lén),
  // cùng mẫu nút tốc độ thời gian ngay trên (syncHud chạy 0,3s/lần).
  document.getElementById('tbtn-run')?.classList.toggle('active', touchRunHeld);
  document.getElementById('tbtn-sneak')?.classList.toggle('active', sneaking);
  // loop7-seasonal: toast Tết 1 lần khi sang ngày 45 (đầu tuần Tết)
  // / ngày 48 (Mùng 1). Đặt ở syncHud vì nó chạy mỗi khung hình
  // nên bắt được MỌI đường tăng ngày (đi bộ, ngủ, nấu, hái lượm,
  // xẻ thịt, debug đặt ngày...) mà không phải sửa 6 chỗ day++.
  if (state.day !== tetToastDay) {
    tetToastDay = state.day;
    if (state.day === SEASONAL3D.tetStartDay) showToast('🧧 Tết đến — nhà nhà có bánh chưng, mứt Tết trong tủ');
    else if (state.day === SEASONAL3D.tetDay) showToast('🧧 Mùng 1 Tết Bính Ngọ 2026 — chúc mừng năm mới!');
  }
  // UI đợt 8 — toastlog: máu dưới 25 báo nghiêm trọng 1 lần mỗi lượt
  // chạm ngưỡng (hồi >= 30 thì lần sau chạm lại báo tiếp); xe đổ
  // xăng lại thì lần sau hết xăng giữa đường lại báo tiếp.
  if (state.hp < TOAST_LOW_HP_BELOW && !lowHpWarned) {
    lowHpWarned = true;
    showToast(`🩸 Máu còn ${Math.ceil(state.hp)} — nguy kịch! Băng bó hoặc uống thuốc ngay!`, 'critical');
  } else if (state.hp >= TOAST_LOW_HP_RESET_AT) lowHpWarned = false;
  // UI đợt 10 — onboarding theo ngữ cảnh: kiểm gợi ý theo vị trí /
  // trạng thái (throttle 1s trong hàm, gọi mỗi khung hình vẫn rẻ).
  checkOnboardHints();
  if (drivingVehicle && drivingVehicle.fuel > 0) carFuelEmptyWarned = false;
  const season = seasonForDay(state.day);
  // loop7-siege: HUD đọc được bão + đêm công thành đang diễn ra.
  const stormNow = stormWillHappen(state.day);
  const siegeNow = siegeNightOngoing(siege.day, state.day, Math.floor(state.gameMinutes / 60));
  hudWeather.textContent = `Thời tiết: ${stormNow ? '🌪️ Siêu bão Bắc Bộ' : 'Trời quang'} ${season.ambientC}°C · Mùa ${season.name}${siegeNow ? ' · 🧟 Đêm công thành' : ''}`;
  // Power source: lưới điện quận còn (power3d, ngày cắt riêng từng
  // quận), máy phát đang chạy sau đó (deep.powerOn), không thì lửa
  // trại gần đó. Máy phát khô / không có lửa thì điện CẮT.
  const genPower = fxMgr.generators.some((g) => g.fuel.running && Math.hypot(g.x - player.x, g.z - player.z) < GENERATOR3D.powerRadius);
  const powerTxt = !deep.powerOn ? 'CẮT' : gridOn(powerGrid, state.zoneSlug, state.day) ? 'CÓ' : genPower ? 'Máy phát' : 'Lửa';
  hudEnv.textContent = `Thân nhiệt ${deep.tempC.toFixed(1)}°C · Điện: ${powerTxt} · Nước: ${deep.waterGridOn ? 'CÓ' : 'CẮT'}${coldHudText(coldState) ? ` · ${coldHudText(coldState)}` : ''}${soreHudText(exerciseState, nowAbsMin()) ? ` · ${soreHudText(exerciseState, nowAbsMin())}` : ''}${fireHudText(houseFires, state.zoneSlug) ? ` · ${fireHudText(houseFires, state.zoneSlug)}` : ''}${treeFireHudText(treeFires, state.zoneSlug) ? ` · ${treeFireHudText(treeFires, state.zoneSlug)}` : ''}${preserveHudText(dryingRacks, state.zoneSlug) ? ` · ${preserveHudText(dryingRacks, state.zoneSlug)}` : ''}`;
  // Đợt 20 — toastfix: dòng #hud-env cắt "…" (ellipsis) nên hover phải
  // đọc được phần cắt — title = toàn bộ chuỗi, đồng bộ mỗi lần syncHud
  // (như #hud-save/#hud-compass đã có title trong HTML).
  hudEnv.title = hudEnv.textContent;

  barHp.style.width = `${Math.max(0, (state.hp / state.maxHp) * 100)}%`;
  // UI đợt 8: lowhp — thanh Máu đỏ đậm + nhấp nháy khi HP < 25
  // (class .bar-hp-low, CSS ở index.html).
  barHp.classList.toggle('bar-hp-low', isLowHp(state.hp));
  barFood.style.width = `${Math.max(0, state.food)}%`;
  barWater.style.width = `${Math.max(0, state.water)}%`;
  barStam.style.width = `${Math.max(0, (state.stamina / staminaMax()) * 100)}%`;
  barFatigue.style.width = `${Math.max(0, Math.min(100, deep.fatigue))}%`;
  // UI đợt 12: stambar — tách thanh Thể lực / Mệt mỏi kiểu Zomboid:
  // bar-stam (Thể lực) fill + số theo stamina, màu theo tỉ lệ
  // stamina/staminaMax (< 30% vàng, < 10% đỏ đậm); bar-fatigue
  // (Mệt mỏi) fill + số theo deep.fatigue, màu theo fatigueBarSev
  // của barcolors đợt 11 (> 70 vàng, >= 90 đỏ đậm). Không còn trạng
  // thái "thanh đầy mà đỏ" nhập nhằng như trước.
  applyBarSev(barFood, foodBarSev(state.food));
  applyBarSev(barWater, waterBarSev(state.water));
  applyBarSev(barStam, staminaBarSev(state.stamina, staminaMax()));
  applyBarSev(barFatigue, fatigueBarSev(deep.fatigue));
  valHp.textContent = String(Math.ceil(state.hp));
  valFood.textContent = String(Math.ceil(state.food));
  // Đợt 17 — calories: hover thanh Đói thấy cân nặng + calo hôm nay.
  barFood.closest('.bar-row')?.setAttribute('title', `Đói — đã ăn ${Math.round(calorieSave.calEatenToday)} kcal hôm nay (cần ~${dailyNeedKcal(calorieSave.weightKg)} kcal/ngày) · Cân nặng ${calorieSave.weightKg.toFixed(1)} kg`);
  valWater.textContent = String(Math.ceil(state.water));
  valStam.textContent = String(Math.ceil(state.stamina));
  valFatigue.textContent = String(Math.ceil(deep.fatigue));

  const wDef = state.equippedId ? ITEMS[state.equippedId] : null;
  // Đợt 17 — jamsignal: dòng vũ khí CHỈ còn tên (+ lén lút); đạn/kẹt/
  // nạp/độ bền tách sang dòng riêng #hud-ammo để màn ngắn không cắt
  // (dòng cũ "Tên (X/Y · N) 🔧 KẸT 🔄 Nạp đạn…" dồn hết cuối chuỗi,
  // hậu tố "· 🤫 Lén lút" còn đẩy kẹt/nạp ra xa hơn nữa).
  // Pillar A1: HUD báo đang lén lút (cùng dòng vũ khí — luôn hiện).
  hudWeapon.textContent = (wDef ? wDef.name : 'Tay không') + (sneaking ? ' · 🤫 Lén lút' : '');
  const mag = wDef?.magSize !== undefined && state.equippedId ? gunMags[state.equippedId] : null;
  if (mag) {
    const pct = reloadState?.gunId === state.equippedId
      ? Math.max(0, Math.min(100, Math.round((1 - reloadState.leftSec / reloadState.totalSec) * 100)))
      : null;
    hudAmmo.innerHTML = `🔫 ${mag.ammo}/${wDef!.magSize} · ${countItem(wDef!.ammoId!)} viên`
      + (mag.jammed ? ' <span class="hud-jam">🔧 KẸT</span>' : '')
      + (pct !== null ? ` <span class="hud-reload">🔄 Nạp đạn… ${pct}%</span>` : '')
      + (mag.condition < 30 ? ` <span class="hud-worn">⚠️ Độ bền ${Math.round(mag.condition)}%</span>` : '');
    hudAmmo.style.display = '';
  } else if (wDef?.ammoId) {
    // Cung gỗ (không có băng) giữ dạng cũ: số tên trong túi.
    hudAmmo.textContent = `(${countItem(wDef.ammoId)} trong túi)`;
    hudAmmo.style.display = '';
  } else {
    hudAmmo.style.display = 'none';
  }
  // UI đợt 9 — overload: cân túi đổi màu theo tỉ lệ túi/trần hiệu
  // dụng (vàng >= 80%, đỏ >= 100%) + tooltip báo mức phạt tốc độ
  // trước khi túi đầy hẳn (moodle 'overload' báo cùng lúc).
  const loadRatio = totalWeight() / state.maxWeight;
  // % chậm do quá tải (0 khi túi nhẹ, 10 khi >= 80%, 25 khi >= 100%)
  // — moodle 'overload' + nhãn túi dưới đây dùng chung số này.
  const loadSlowPct = Math.round((1 - overloadSpeedMult(loadRatio)) * 100);
  hudWeight.textContent = `${totalWeight().toFixed(1)}/${state.maxWeight.toFixed(1)} kg`;
  hudWeight.classList.toggle('hud-weight-warn', loadRatio >= OVERLOAD_WARN_RATIO && loadRatio < OVERLOAD_BAD_RATIO);
  hudWeight.classList.toggle('hud-weight-bad', loadRatio >= OVERLOAD_BAD_RATIO);
  hudWeight.title = loadRatio >= OVERLOAD_BAD_RATIO
    ? `Quá tải — di chuyển chậm ${loadSlowPct}%, không nhặt thêm được`
    : loadRatio >= OVERLOAD_WARN_RATIO
      ? `Túi nặng — di chuyển chậm ${loadSlowPct}%, bớt đồ trước khi đầy`
      : 'Trọng lượng túi';
  hudSerum.textContent = `${deep.serum}/3`;
  // UI đợt 7 — HUD layout 2: số zombie còn lại là thông tin meta kiểu
  // cheat — Zomboid không bao giờ cho biết. Chỉ hiện ở debug mode
  // (?debug=1), chơi thường thì ẩn cả cụm "Zombie còn:".
  hudZRow.style.display = DEBUG_MODE ? '' : 'none';
  if (DEBUG_MODE) hudZ.textContent = String(zombies.filter((z) => z.alive).length);
  hudKills.textContent = String(state.kills);
  // loop2-radio: nút 📻 phản ánh trạng thái radio (bật / hết pin / chưa có).
  const radioBtn = document.getElementById('btn-radio')!;
  const hasRadio = countItem('radio') > 0;
  const bat = countItem('battery');
  radioBtn.textContent = !hasRadio ? '📻 Radio' : radio.listening ? `📻 Radio ● (${bat} pin)` : bat > 0 ? `📻 Radio (${bat} pin)` : '📻 Radio (hết pin)';
  radioBtn.classList.toggle('active', radio.listening);

  // Tutorial progress (0/6) matching 2D + combat step (đợt 22)!
  const doneCnt = state.tut.filter(Boolean).length;
  document.getElementById('tut-title')!.textContent = `Nhiệm vụ mở đầu (${doneCnt}/6)`;
  const firstPending = state.tut.findIndex((x) => !x);
  for (let i = 0; i < 6; i++) {
    const el = document.getElementById(`tut-${i}`)!;
    el.className = 'tut-item' + (state.tut[i] ? ' done' : i === firstPending ? ' active' : '');
  }
  // Đợt 22 — tutcombat: joystick đè tut-panel ở landscape màn hẹp
  // (844×390: joystick mép trên y≈106 đè panel y≈92–206, che gần hết
  // checklist). Ẩn panel khi màn hẹp landscape (≤900px × ≤500px)
  // theo mẫu gate #escape-panel ngay dưới (JS vì syncHud set inline
  // display thắng media query CSS; syncHud chạy mỗi frame nên xoay
  // máy/resize tự cập nhật). Không chọn dời joystick (đổi layout cảm
  // ứng, rủi ro chạm cả cụm nút) hay dời panel (chưa có vị trí tốt
  // hơn ở màn thấp — legend bản đồ cũng đang chờ chốt vị trí). Giá:
  // mất checklist trên màn ≤900px landscape; portrait giữ lại
  // checklist vì joystick ở đó nằm dưới đáy, không che panel. Đợt 28
  // nới thêm: màn ngang touch 901–1020px × ≤500px (vd 932×430) cũng
  // dính joystick nên ẩn luôn khi isTouchDevice; desktop lùn cùng cỡ
  // (không có joystick) giữ panel. Các bước vẫn hoàn thành qua
  // gameplay + toast báo từng bước.
  document.getElementById('tut-panel')!.style.display = doneCnt >= 6 || (window.innerWidth <= 900 && window.innerHeight <= 500) || (isTouchDevice && window.innerHeight <= 500 && window.innerWidth <= 1020) ? 'none' : 'block';

  // loop9-escape: panel chiến dịch thoát — giai đoạn + tiến độ gom
  // hành trang + chuyến bay tiếp theo. Đọc trực tiếp từ túi nên
  // tiến độ luôn đúng; hiện cả khi idle (báo đài sẽ nói ngày 5).
  {
    const escPanel = document.getElementById('escape-panel')!;
    const escLines = escapeHudLines(escape, state.day, Math.floor(state.gameMinutes / 60), (id) => countItem(id), !escapeAnchorMissing);
    escPanel.innerHTML = escLines.map((l, i) => i === 0 ? `<div class="tut-h">${l}</div>` : `<div class="tut-item">${l}</div>`).join('');
    // UI đợt 2 — mobile HUD polish: panel chiến dịch thoát dài, chiếm
    // chỗ trên màn hình hẹp — ẩn khi viewport ≤900px (breakpoint
    // hudlayout). Đợt 28 nới thêm như gate tut-panel: màn ngang touch
    // 901–1020px × ≤500px (vd 932×430) joystick che ~12px đầu panel
    // nên ẩn luôn khi isTouchDevice; desktop lùn cùng cỡ giữ panel.
    // Gate trong JS vì syncHud set inline display:block
    // (thắng media query CSS); syncHud chạy mỗi frame nên xoay máy /
    // resize tự cập nhật. Thông tin vẫn có trong đài Knox + nhiệm vụ.
    escPanel.style.display = window.innerWidth <= 900 || (isTouchDevice && window.innerHeight <= 500 && window.innerWidth <= 1020) ? 'none' : 'block';
  }

  // Moodles kiểu Zomboid (UI đợt 1) — giữ nguyên mọi điều kiện
  // trigger cũ, chỉ đổi cách hiển thị: mỗi trạng thái là 1 ô vuông
  // icon-only (moodleCellHtml), mức độ theo moodles3d.ts, xếp nặng
  // trước / tốt sau (quá 2 hàng thì ô good bị cắt trước).
  const badges: { sev: MoodleSev; def: MoodleCellDef; html: string }[] = [];
  const pushMoodle = (sev: MoodleSev, id: string, icon: string, name: string, desc: string, critical = false): void => {
    const def: MoodleCellDef = { id, icon, name, desc, sev, critical };
    badges.push({ sev, def, html: moodleCellHtml(def) });
  };
  if (isBleeding(med3d)) pushMoodle('bad', 'bleeding', '🩸', 'Chảy máu', 'Đang mất máu — bấm [H] băng bó');
  // UI đợt 8: lowhp — HP < 25 thì moodle 'Máu thấp' (bad, critical:
  // nhấp nháy như knox-terminal); xếp bad trước nên không bị cắt
  // bởi cap 2 hàng của #moodles.
  if (isLowHp(state.hp)) pushMoodle('bad', 'low-hp', '💔', 'Máu thấp', `Máu chỉ còn ${Math.ceil(state.hp)}/100 — băng bó / ăn uống để hồi máu`, true);
  // Đợt 15 — panic: moodle 4 mức (nhẹ/vừa vàng, nặng/cực độ đỏ +
  // nhấp nháy ở cực độ); tooltip ghi rõ phạt sát thương đang chịu.
  // Đợt 17 — icon theo mức (😨/😰/😱/🥵) để mức độ đọc được ngay trên ô.
  {
    const psev = panicSev(panicSave.panic);
    if (psev) {
      const lvl = panicLevelOf(panicSave.panic);
      const mMult = panicMeleeMult(panicSave.panic, state.traits);
      const aMult = panicAimMult(panicSave.panic, state.traits);
      pushMoodle(psev, 'panic', panicIconForLevel(lvl), 'Hoảng loạn',
        `${panicLevelNameVi(lvl)} (${Math.round(panicSave.panic)}/100) — cận chiến ×${mMult.toFixed(2)}, bắn ×${aMult.toFixed(2)}${panicSave.betaUntilAbsMin !== null && nowAbsMin() < panicSave.betaUntilAbsMin ? ' · thuốc chẹn beta đang xả' : ''}`,
        panicCritical(panicSave.panic));
    }
  }
  // Đợt 16 — moodstats: 3 moodle cảm xúc (mức như panic: nhẹ/vừa
  // vàng, nặng/cực độ đỏ + nhấp nháy ở cực độ); tooltip ghi rõ phạt
  // đang chịu + cách giảm. Đợt 17 — icon theo mức mỗi stat.
  {
    const usev = moodSev(moodSave.unhappy);
    if (usev) {
      pushMoodle(usev, 'unhappy', moodIconForLevel('unhappy', moodLevelOf(moodSave.unhappy)), 'Buồn bã',
        `${moodLevelNameVi('unhappy', moodLevelOf(moodSave.unhappy))} (${Math.round(moodSave.unhappy)}/100) — hồi máu ×${unhappyHealMult(moodSave.unhappy).toFixed(2)}, XP ×${unhappyXpMult(moodSave.unhappy).toFixed(2)} · đọc sách/báo, nghe radio, uống rượu`,
        moodCritical(moodSave.unhappy));
    }
    const bsev = moodSev(moodSave.boredom);
    if (bsev) {
      pushMoodle(bsev, 'bored', moodIconForLevel('bored', moodLevelOf(moodSave.boredom)), 'Chán',
        `${moodLevelNameVi('bored', moodLevelOf(moodSave.boredom))} (${Math.round(moodSave.boredom)}/100) — chán cao đẩy Buồn bã lên · đọc sách/báo, nghe radio, xem TV, làm việc`,
        moodCritical(moodSave.boredom));
    }
    const ssev = moodSev(moodSave.stress);
    if (ssev) {
      pushMoodle(ssev, 'stressed', moodIconForLevel('stressed', moodLevelOf(moodSave.stress)), 'Căng thẳng',
        `${moodLevelNameVi('stressed', moodLevelOf(moodSave.stress))} (${Math.round(moodSave.stress)}/100) — bắn ×${stressAimMult(moodSave.stress).toFixed(2)} · về chỗ an toàn, ngủ, uống rượu`,
        moodCritical(moodSave.stress));
    }
  }
  // Đợt 17 — calories: moodle cân nặng (≥90 warn, ≥110 bad; <60
  // warn, <50 bad); tooltip ghi rõ phạt đang chịu + cách giảm.
  {
    const wsev = weightSev(calorieSave.weightKg);
    if (wsev) {
      if (calorieSave.weightKg >= CALORIES3D.overweightAt) {
        pushMoodle(wsev, 'overweight', '⚖️', 'Thừa cân',
          `${weightStatusText(calorieSave.weightKg)} · ăn ít lại, vận động nhiều`);
      } else {
        pushMoodle(wsev, 'underweight', '⚖️', 'Gầy',
          `${weightStatusText(calorieSave.weightKg)} · ăn nhiều calo hơn`);
      }
    }
  }
  if (med3d.wounds.some(isWoundInfected)) pushMoodle('bad', 'wound-infected', '🦠', 'Vết thương nhiễm trùng', 'Cần khử trùng / băng sạch kẻo nặng thêm');
  {
    const ks = knoxStage(med3d);
    const ksev = knoxSev(ks);
    if (ks === 'nausea' && ksev) pushMoodle(ksev, 'knox-nausea', '🤢', 'Buồn nôn — nhiễm Knox', 'Giai đoạn đầu nhiễm Knox');
    if (ks === 'fever' && ksev) pushMoodle(ksev, 'knox-fever', '🤒', 'Sốt cao — nhiễm Knox', 'Nhiễm Knox đang tiến triển — tìm huyết thanh');
    if (ks === 'terminal' && ksev) pushMoodle(ksev, 'knox-terminal', '☠️', 'Hấp hối — nhiễm Knox', 'Giai đoạn cuối — chỉ huyết thanh mới cứu được', true);
  }
  if (Date.now() - lastDoorBangAtMs < 8000) pushMoodle('warn', 'door-bang', '🔨', 'Tiếng đập cửa', 'Nghe tiếng đập cửa gần đây — có zombie quanh nhà');
  {
    const psev = poisonSev(deep.poison);
    if (psev) pushMoodle(psev, 'poison', '🤢', 'Ngộ độc', psev === 'bad' ? `Ngộ độc nặng (${Math.round(deep.poison)}) — dùng Sả chanh ngay!` : `Ngộ độc (${Math.round(deep.poison)}) — dùng Sả chanh để giảm`);
  }
  // loop9-hidecraft: bao da + áo da là đồ thụ động mang trong túi —
  // hiện rõ để người chơi biết hiệu ứng đang chạy.
  if (countItem('leather_pouch') > 0) pushMoodle('good', 'leather-pouch', '🎒', 'Bao da', 'Sức chứa +4 kg');
  if (countItem('leather_vest') > 0) pushMoodle('good', 'leather-vest', '🦺', 'Áo da', 'Zombie cắn nhẹ hơn 30%');
  // loop12-A3: đồ đang mặc — hiện đủ 4 slot + độ bền thấp nhất
  // (món sắp hỏng báo vàng để người chơi kịp vá).
  {
    const wornList = (['head', 'torso', 'hands', 'feet'] as const)
      .map((s) => clothingWorn[s]).filter((w): w is NonNullable<typeof w> => !!w);
    if (wornList.length > 0) {
      const minDur = Math.min(...wornList.map((w) => w.durability / CLOTHING3D[w.id].durabilityMax));
      pushMoodle(minDur < 0.3 ? 'warn' : 'good', 'worn', '👕', 'Đang mặc', wornList.map((w) => `${ITEMS[w.id].name} ${w.durability}/${CLOTHING3D[w.id].durabilityMax}`).join(' · '));
    }
  }
  {
    const fsev = fatigueSev(deep.fatigue);
    if (fsev) pushMoodle(fsev, 'fatigue', '😴', fsev === 'bad' ? 'Kiệt sức' : 'Mệt mỏi', fsev === 'bad' ? 'Kiệt sức — ngủ ngay [Z]' : 'Mệt — ngủ [Z] để hồi');
  }
  {
    const hsev = hungerSev(state.food);
    if (hsev) pushMoodle(hsev, 'hunger', '🍖', hsev === 'bad' ? 'Đói nặng' : 'Đói', hsev === 'bad' ? `Đói nặng (${Math.round(state.food)}) — ăn ngay!` : `Đói (${Math.round(state.food)}) — ăn gì đó đi`);
  }
  {
    const tsev = thirstSev(state.water);
    if (tsev) pushMoodle(tsev, 'thirst', '💧', tsev === 'bad' ? 'Khát nặng' : 'Khát', tsev === 'bad' ? `Khát nặng (${Math.round(state.water)}) — uống ngay!` : `Khát (${Math.round(state.water)}) — uống nước đi`);
  }
  // UI đợt 9 — overload: túi >= 80% trần thì moodle 'Nặng' (vàng,
  // báo trước để kịp bớt đồ), >= 100% thì 'Quá tải' (đỏ). Icon 🏋️
  // khác 🎒 của bao da. Tỉ lệ dùng đúng trần hiệu dụng của addItem.
  {
    const osev = overloadSev(totalWeight(), state.maxWeight);
    if (osev) pushMoodle(osev, 'overload', '🏋️', osev === 'bad' ? 'Quá tải' : 'Nặng', osev === 'bad' ? `Quá tải ${totalWeight().toFixed(1)}/${state.maxWeight.toFixed(1)} kg — di chuyển chậm ${loadSlowPct}%, không nhặt thêm được` : `Túi nặng ${totalWeight().toFixed(1)}/${state.maxWeight.toFixed(1)} kg — di chuyển chậm ${loadSlowPct}%`);
  }
  // UI đợt 7 — HUD layout 2: 3 moodle xe (vehicle / vehicle-damaged /
  // vehicle-engineoff) đã bỏ hẳn — nội dung trùng 100% car-dash (tên xe
  // + km/h + xăng + thân/máy/lốp/ắc-quy + cảnh báo chết máy/hết xăng),
  // mà car-dash hiện đúng lúc đang lái nên moodle xe chỉ chiếm 1–3 ô
  // moodle vô ích. Giữ lại logic reset mẫu đo tốc độ xe đạp.
  if (drivingVehicle) {
    // loop6-bicycle-speedo: mẫu đo tốc độ chỉ có nghĩa khi đang lái xe
    // đạp — lái xe máy/ô tô hoặc xuống xe thì reset.
    if (drivingVehicle.kind !== 'bicycle') bikeSpeedSample = null;
  } else bikeSpeedSample = null;
  // loop1-farming: ripe plots / thirsty crops / active cast.
  const herePlots = farmPlots.filter((p) => (p.zone ?? state.zoneSlug) === state.zoneSlug);
  if (herePlots.some(isMature3D)) pushMoodle('good', 'crops-ripe', '🌱', 'Rau đã chín', 'Thu hoạch [E]');
  else if (herePlots.some((p) => p.crop && !p.dead && p.water < 25)) pushMoodle('warn', 'crops-thirsty', '💧', 'Cây cần tưới', 'Cây cần tưới nước');
  if (fishing) pushMoodle('info', 'fishing', '🎣', 'Đang câu cá', 'Chờ cá cắn câu...');
  if (!gridOn(powerGrid, state.zoneSlug, state.day) && genPower) pushMoodle('good', 'generator', '⚡', 'Điện: Máy phát', 'Máy phát đang cấp điện cho quận');
  const lowGen = fxMgr.generators.find((g) => g.fuel.running && g.fuel.fuel <= GENERATOR3D.lowFuelWarn && Math.hypot(g.x - player.x, g.z - player.z) < GENERATOR3D.powerRadius);
  if (lowGen) pushMoodle('warn', 'gen-lowfuel', '⚡', 'Máy phát sắp hết xăng', `Còn ${Math.round(lowGen.fuel.fuel)}% xăng`);
  // loop2-cooking: lit campfire nearby warms you; spoiled food warns.
  const nearFire = campfiresHere().find((f) => f.fuel > 0 && Math.hypot(f.x - player.x, f.z - player.z) < CAMPFIRE3D.warmRadius);
  if (nearFire) pushMoodle('good', 'campfire', '🔥', 'Lửa trại', `Ấm áp, còn ~${campfireHoursLeft3D(nearFire).toFixed(1)} giờ · [K] nấu ăn`);
  if (inv.stacks.some((st) => spoilStage3D(st.id, cookingSpoil[st.id], state.day) !== 'fresh')) pushMoodle('warn', 'spoiled-food', '🤢', 'Đồ ăn ôi/thiu', 'Có đồ ăn đã ôi/thiu trong túi — ăn vào dễ ngộ độc');
  badges.sort((a, b) => MOODLE_SEV_RANK[a.sev] - MOODLE_SEV_RANK[b.sev]);
  // UI đợt 17 — moodleplus: chip "+N" khi moodle tràn khỏi #moodles
  // (2 hàng desktop / 1 hàng màn ngắn, ô 32px + gap 4px — tính theo
  // rộng thật của container; good xếp sau nên bị ẩn trước). Bấm chip
  // thì #moodle-tip hiện danh sách đang ẩn (xem showHiddenMoodlesTip).
  // Sig-cache như chip thú / chip môi trường: chỉ đụng DOM khi đổi.
  const moodleRows = moodleRowsForViewport(window.innerHeight);
  const moodleWidth = moodlesEl.clientWidth || (window.innerHeight <= 500 ? 220 : 248); // đợt 18 hudoverlap: panel ngắn 232→220px
  const moodleVisible = moodleVisibleMax(moodleWidth, moodleRows);
  // Chừa 1 ô cho chip "+N" khi tràn (moodleShownMax) — chip là ô
  // cuối trong flow, không chừa thì chip rớt hàng 3 và bị cắt mất.
  const shownCount = moodleShownMax(badges.length, moodleVisible);
  const hiddenBadges = badges.slice(shownCount);
  lastHiddenMoodles = hiddenBadges.map((b) => b.def);
  const hiddenCount = hiddenBadges.length;
  const moodlesHtml = badges.slice(0, shownCount).map((b) => b.html).join('')
    + (hiddenCount > 0
      ? `<span class="hud-more-chip" title="Còn ${hiddenCount} trạng thái đang ẩn — bấm để xem">${moodleMoreLabel(hiddenCount)}</span>`
      : '');
  if (moodlesHtml !== lastMoodlesSig) {
    lastMoodlesSig = moodlesHtml;
    moodlesEl.innerHTML = moodlesHtml;
  }
  syncMoodleTip();
  // UI đợt 9 — chip thú đồng hành: vẽ cùng nhịp syncHud (có sig-cache
  // bên trong nên rẻ), ngay sau moodles vì cùng cụm trạng thái.
  renderPetChips();
  // UI đợt 13 — chip môi trường màn hẹp: vẽ cùng nhịp syncHud (có
  // sig-cache bên trong nên rẻ), ngay sau chip thú vì cùng #hud-tr.
  renderEnvAlertChips();
  refreshCompass();
  debug.debugRefreshPos();
  // UI đợt 5 — hotbar: vẽ lại chỉ khi chữ ký đổi (bên trong
  // renderHotbar tự kiểm), nên gọi mỗi khung hình vẫn rẻ.
  renderHotbar();
  // UI đợt 6 — đồng hồ xe khi lái: chỉ hiện khi đang lái, ẩn khi xuống xe.
  renderCarDash();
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
  void preservePlayer; // giữ tham số cho call-site; restore null đã tự giữ vị trí người chơi
  zoneLoading = true;
  loadingEl.style.display = 'flex';
  // PILLAR A4: sang quận mới thì về tầng trệt — tầng restore (nếu
  // có) áp lại ở cuối hàm, sau khi interior kích hoạt lại.
  playerFloor = 0;
  restoreFloor = 0;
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
  // Lưới điện (power3d): Continue thì lấy grid từ save trước khi
  // build city (cửa sổ sáng cần biết quận đã cắt chưa); teleport /
  // portal (restore null) giữ grid trong bộ nhớ; nhân vật mới thì
  // grid đã roll trong startNewCharacterRun.
  if (restore) powerGrid = mergePowerGridSave(powerGrid, restore.powerGrid);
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

  // Lưới điện: quận đã cắt thì cửa sổ các nhà không có điện không
  // sáng nữa — chỉ nhà được máy phát đang chạy cấp điện mới sáng.
  // Store máy phát đã snapshot ở đầu loadZone nên tính được ngay.
  const gridOutHere = !gridOn(powerGrid, fileSlug, state.day);
  cityResult = buildCity3D(map, gridOutHere
    ? { powerOut: true, poweredBuildings: poweredBuildingIds(map.buildings, generatorsForZone(placedGenerators, fileSlug)) }
    : undefined);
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
  // Đợt 16 — cửa sổ tầng trệt đã plan của quận mới (để vẽ ván chắn
  // cửa sổ đúng vị trí cửa sổ thật; reset() đã xóa danh sách cũ).
  interiorMgr.setCityWindows(cityResult.windows);
  fxMgr.clearAll();
  worldMgr.clear();
  // loop5-lootrespawn: the loot book (containerLootCache +
  // lootedContainers) is NOT cleared here — its keys already carry
  // the zone, and wiping it on every zone change was half the dupe
  // (loot a container, portal out and back, it re-rolled fresh).
  // It is cleared only for a fresh character (startNewCharacterRun).
  drivingVehicle = null;
  fishing = null;
  // Đợt 16 — moodstats: đổi quận thì dừng xem TV (phiên xem gắn với
  // cái TV ở quận cũ).
  watchingTv = null;
  refreshPlotMeshes();
  refreshCampfireVisuals();
  refreshHouseFireVisuals();
  refreshTreeFireVisuals();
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

  // Spawn zombies scaled by difficulty (S10c: vòng spawn trong
  // zombieSim3d.ts — spawnInitial tự tính targetZ theo độ khó).
  zombies = [];
  // S3: mảng zombie bị thay mới → index cũ bỏ hết.
  zombieIndex.clear();
  zombieIndexLen = 0;
  zombieAi.resetZombieStates();
  zombieAi.resetDoors();
  // S9 + S8: dân số meta phải có TRƯỚC khi spawn — fragment
  // 'zombieMeta' phase 'pre-spawn' (lần đầu của session thì restore
  // từ save nếu có, không thì khởi tạo mới theo độ khó; nhân vật mới
  // đã init ở startNewCharacterRun, đổi quận trong session thì giữ
  // bản trong bộ nhớ, không tua lại theo save).
  restoreSave(restore, buildSaveCtx(fileSlug, restore), 'pre-spawn');
  // S8: restore null (portal/teleport) thì fragment pre-spawn bỏ qua
  // — session chưa có meta thì khởi tạo mới theo độ khó như code cũ.
  if (!zombiePop) zombiePop = initZombiePop(state.difficulty);
  // loop12-pillar2: live set mảnh kính đã dọn chỉ thuộc quận hiện tại
  // — xóa rồi applyBarricadesForZone đặt lại từ store ở cuối loadZone.
  clearedShardsLive.clear();
  // S9: spawn từ meta — mỗi điểm ứng cử chỉ spawn khi cell của nó
  // còn chỗ (live trong cell < meta count); zombie ghi metaCell +
  // fromMeta để giết trừ đúng cell gốc, khu đã dọn không spawn lại.
  // S10c: vòng spawn sống trong zombieSim3d.ts.
  zombieSim.spawnInitial();

  vehicleMgr.spawnForMap(map, player.x, player.z, (x, z) => hitBuildingFast(map, x, z));
  // Đợt 42 dscar — xe đỗ tĩnh: ghi đủ billboard 1 lần khi đổi quận
  // (xe lái được ghi mỗi frame ở tick, không cần gọi ở đây).
  refreshDsParkedCars(true);
  // Đợt 44 dsparkedbike — xe máy đỗ tĩnh: ghi đủ billboard 1 lần khi
  // đổi quận (như xe con đỗ).
  refreshDsParkedBikes(true);
  // Đợt 45 dstruck — xe tải đỗ tĩnh: ghi đủ billboard 1 lần khi đổi
  // quận (như xe con/xe máy đỗ).
  refreshDsParkedTrucks(true);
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

  // S8: restore qua registry — các fragment chạy theo thứ tự đăng ký
  // (giữ đúng thứ tự restore cũ). restore null (portal/teleport) thì
  // restoreSave bỏ qua; tầng restore (nếu có) áp lại ở cuối hàm, sau
  // khi interior kích hoạt lại.
  restoreSave(restore, buildSaveCtx(fileSlug, restore), 'main');
  farmLastDay = state.day;
  // loop7-siege: bão theo lịch ngày — stormWillHappen đọc trực tiếp,
  // không còn trạng thái thời tiết mưa để set khi load.
  // loop7-siege: load giữa đêm công thành (save giữ siege.day +
  // spawned, nhưng zombie đã spawn lại mới khi loadZone) thì spawn
  // lại cả bầy — sự kiện tiếp tục, không reset.
  if (siege.day >= 0 && siege.spawned && !siege.dispersed
    && siegeNightOngoing(siege.day, state.day, Math.floor(state.gameMinutes / 60))) {
    const n = zombieSim.spawnSiegeHorde();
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
  refreshHouseFireVisuals();
  refreshTreeFireVisuals();
  // loop4-forage: trap visuals follow the restored traps
  // (zone-filtered). Runs on both paths — portal / debug teleport
  // pass restore === null, and the plain forageTraps array was never
  // wiped, so the visuals just need rebuilding for this zone.
  refreshTrapVisuals();
  // Đợt 5-preserve: rack visuals follow the restored racks
  // (zone-filtered, same plain-array pattern as traps).
  refreshRackVisuals();
  // Đợt 6-traps2: trap visuals follow the restored pits/fences
  // (zone-filtered, same plain-array pattern as racks).
  refreshTrap2Visuals();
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
  // Đợt 3 loop3-survivor: anchor điểm hẹn đổi đồ theo quận/ngày
  // hiện tại (hết ngày là hết hạn).
  refreshSurvivorVisual();
  // Đợt 4 — chợ phiên: anchor điểm chợ + mesh quầy theo quận/giờ
  // hiện tại (chỉ mở thứ Bảy + Chủ nhật 07:00–17:00 ở Phố Cổ).
  refreshMarketVisual();
  // Đợt 5 — chợ đen: anchor điểm chợ đen + mesh quầy theo quận/giờ
  // hiện tại (chỉ mở 22:00–04:00 ở Ga Hà Nội).
  refreshBlackMarketVisual();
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
  ensureCatsForZone(fileSlug);
  ensureChickensForZone(fileSlug);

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
      interiorMgr.setActiveBuilding(map, inB0, 0, state.zoneSlug);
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
  applySkyLighting(debug.debugModeForHour(Math.floor(state.gameMinutes / 60)));
  syncHud();
  // loop11-eyefix6 (b): every zone change (portal / debug teleport /
  // spawn / continue / new game) funnels through here — refresh the
  // street label for the final position NOW, not on the next 1.2 s
  // throttle tick, and restart the throttle so it does not rewrite
  // the same name a frame later.
  refreshStreetLabel();
  streetAcc = 0;
  // Lưới điện: vào quận đã cắt thì báo 1 lần (chung host với toast
  // hourly nên không trùng — quận nào đã báo thì thôi).
  if (maybeNotifyBlackout(powerHourlyHost, fileSlug, state.day)) {
    showToast(blackoutToastText(ZONES[SLUG_TO_ZONE[fileSlug] ?? 'hoang_cau'].name, blackoutDayForZone(powerGrid, fileSlug)));
  }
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

// UI đợt 4 — tạo nhân vật kiểu Zomboid: ô chi tiết (hover/chạm) +
// dải đồ khởi đầu theo nghề + trạng thái điểm cân bằng.
// Chi tiết hiện cho hàng đang hover (chuột) hoặc hàng vừa chọn
// (chạm/click); rời chuột thì về lại hàng đã chọn.
let createDetailKind: 'occ' | 'trait' = 'occ';
let createDetailId = 'unemployed';
function kitItemsText(items: { id: string; qty: number }[]): string {
  return items.map((s) => `${ITEMS[s.id]?.name ?? s.id}${s.qty > 1 ? ' ×' + s.qty : ''}`).join(' · ');
}
function showCreateDetail(kind: 'occ' | 'trait', id: string): void {
  const el = document.getElementById('create-detail')!;
  if (kind === 'occ') {
    const o = OCCUPATIONS.find((x) => x.id === id);
    if (!o) return;
    const sks = OCC_START_SKILLS[o.id];
    const skText = sks
      ? Object.entries(sks).map(([k, lv]) => `${SKILLBOOK_SKILL_NAMES[k as SkillKey]} Lv.${lv}`).join(' + ')
      : '';
    el.innerHTML = `<div class="create-detail-h"><b>${o.name}</b><span class="${o.pts >= 0 ? 'pts-pos' : 'pts-neg'}">${o.pts >= 0 ? '+' + o.pts : o.pts} điểm</span></div>`
      + `<div>${o.desc}</div>`
      + (skText ? `<div>🎯 Kỹ năng khởi đầu: ${skText} ngay từ đầu.</div>` : '')
      + `<div>🎒 Đồ riêng theo nghề: ${kitItemsText(o.start)}</div>`;
  } else {
    const t = TRAITS.find((x) => x.id === id);
    if (!t) return;
    const kindLbl = t.cost < 0 ? `Tốt — tốn ${-t.cost} điểm` : t.cost > 0 ? `Xấu — cộng ${t.cost} điểm` : 'Trung tính';
    el.innerHTML = `<div class="create-detail-h"><b>${t.name}</b><span class="${t.cost >= 0 ? 'pts-pos' : 'pts-neg'}">${t.cost >= 0 ? '+' + t.cost : t.cost} điểm</span></div>`
      + `<div>${t.desc}</div>`
      + `<div>Loại: ${kindLbl}.</div>`;
  }
}
/** Dải đồ khởi đầu đầy đủ của nghề đang chọn: bộ chung (mọi nghề)
 *  + đồ riêng theo nghề — cập nhật mỗi lần đổi nghề. */
function renderCreateKit(): void {
  const occ = OCCUPATIONS.find((o) => o.id === selectedOcc)!;
  const el = document.getElementById('create-kit')!;
  el.innerHTML = `<b>🎒 Đồ khởi đầu — ${occ.name}:</b> ${kitItemsText(UNIVERSAL_START)}<br><span style="color:#aebcc8;">+ Riêng nghề: ${kitItemsText(occ.start)}</span>`;
}

/** Hàng chọn ngoại hình ở màn tạo nhân vật (kiểu Zomboid): 4 hàng
 *  Da/Tóc/Áo/Quần, mỗi hàng là nút swatch màu; bấm chọn thì viền
 *  vàng + lưu vào selectedAppearance (áp khi BẮT ĐẦU). */
function renderAppearancePicker(): void {
  const el = document.getElementById('create-appearance')!;
  el.innerHTML = (['skin', 'hair', 'shirt', 'pants'] as const).map((field) =>
    `<div class="app-row"><span class="app-lbl">${APPEARANCE_LABELS[field]}</span>${
      APPEARANCE_OPTIONS[field].map((o) =>
        `<button class="app-swatch ${selectedAppearance[field] === o.value ? 'selected' : ''}" data-app-field="${field}" data-app-value="${o.value}" style="background:#${o.value.toString(16).padStart(6, '0')}" title="${o.label}" aria-label="${APPEARANCE_LABELS[field]}: ${o.label}"></button>`,
      ).join('')
    }<span class="app-cur">${APPEARANCE_OPTIONS[field].find((o) => o.value === selectedAppearance[field])?.label ?? ''}</span></div>`,
  ).join('');
  el.querySelectorAll('.app-swatch').forEach((btn) => {
    btn.addEventListener('click', () => {
      const field = btn.getAttribute('data-app-field') as keyof Appearance;
      selectedAppearance[field] = Number(btn.getAttribute('data-app-value'));
      renderAppearancePicker();
    });
  });
}

function renderCreationUI(): void {
  const occEl = document.getElementById('occ-list')!;
  occEl.innerHTML = OCCUPATIONS.map((o) =>
    `<div class="pick-item ${o.id === selectedOcc ? 'selected' : ''}" data-occ="${o.id}">
      <b><span>${o.name}</span><span class="${o.pts >= 0 ? 'pts-pos' : 'pts-neg'}">${o.pts >= 0 ? '+' + o.pts : o.pts}</span></b>
      <small>${o.desc}</small>
    </div>`,
  ).join('');
  occEl.querySelectorAll('.pick-item').forEach((el) => {
    el.addEventListener('click', () => { selectedOcc = el.getAttribute('data-occ')!; createDetailKind = 'occ'; createDetailId = selectedOcc; renderCreationUI(); });
    el.addEventListener('mouseenter', () => showCreateDetail('occ', el.getAttribute('data-occ')!));
    el.addEventListener('mouseleave', () => showCreateDetail(createDetailKind, createDetailId));
  });

  const trEl = document.getElementById('trait-list')!;
  trEl.innerHTML = TRAITS.map((t) =>
    `<div class="pick-item ${selectedTraits.has(t.id) ? 'selected' : ''}" data-tr="${t.id}">
      <b><span>${t.name}</span><span class="${t.cost >= 0 ? 'pts-pos' : 'pts-neg'}">${t.cost >= 0 ? '+' + t.cost : t.cost}</span></b>
      <small>${t.desc}</small>
    </div>`,
  ).join('');
  trEl.querySelectorAll('.pick-item').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-tr')!;
      if (selectedTraits.has(id)) selectedTraits.delete(id); else selectedTraits.add(id);
      createDetailKind = 'trait'; createDetailId = id;
      renderCreationUI();
    });
    el.addEventListener('mouseenter', () => showCreateDetail('trait', el.getAttribute('data-tr')!));
    el.addEventListener('mouseleave', () => showCreateDetail(createDetailKind, createDetailId));
  });

  const pts = calcTraitPts();
  const ptsEl = document.getElementById('trait-pts')!;
  ptsEl.textContent = String(pts);
  ptsEl.className = pts >= 0 ? 'pts-pos' : 'pts-neg';
  // Điểm âm thì khóa nút Bắt đầu (Enter vẫn qua startNewCharacterRun
  // và bị chặn bằng toast — không đổi logic, chỉ hiển thị rõ hơn).
  const startBtn = document.getElementById('create-start') as HTMLButtonElement;
  startBtn.disabled = pts < 0;
  const stEl = document.getElementById('create-pts-status')!;
  stEl.className = 'create-pts-status ' + (pts >= 0 ? 'pts-ok' : 'pts-bad');
  stEl.textContent = pts >= 0
    ? '✓ Đủ điểm — bấm BẮT ĐẦU để vào Hà Nội.'
    : `⚠️ Thiếu ${-pts} điểm — bỏ bớt đặc điểm tốt hoặc thêm đặc điểm xấu.`;
  renderCreateKit();
  renderAppearancePicker();
  showCreateDetail(createDetailKind, createDetailId);
}

function enterPlayingPhase(): void {
  gamePhase = 'playing';
  screenMenu.style.display = 'none';
  screenCreate.style.display = 'none';
  screenLoad.style.display = 'none';
  hudEl.style.display = 'block';
  camMode = 'follow';
  cam.dist = 42;
  syncHud();
}

async function startNewCharacterRun(): Promise<void> {
  if (calcTraitPts() < 0) return showToast('⚠️ Điểm đặc điểm phải ≥ 0 mới bắt đầu được!');
  // UI đợt 6 — nhân vật mới về ô 1 (ô ghi đè đã hỏi xác nhận ở
  // requestStartNewCharacter trước khi vào đây).
  currentSaveSlot = 1;
  const occ = OCCUPATIONS.find((o) => o.id === selectedOcc)!;
  state.charName = (document.getElementById('char-name') as HTMLInputElement).value.trim() || 'Nguyễn Minh';
  state.occupation = occ.id;
  state.traits = [...selectedTraits];
  state.difficulty = selectedDiff;
  state.maxHp = occ.id === 'firefighter' ? 115 : 100;
  state.hp = state.maxHp;
  state.stamina = 100; state.food = 100; state.water = 100;
  state.bleeding = false; state.kills = 0; state.day = 1; state.gameMinutes = 9 * 60;
  // UI đợt 8 — nhân vật mới thì thời gian chơi thực về 0.
  resetPlaytime();
  // UI đợt 10 — nhân vật mới thì gợi ý onboarding hiện lại từ đầu.
  hintsShown = [];
  state.dead = false; state.tut = [false, false, false, false, false, false];
  state.meleeMult = (occ.id === 'firefighter' ? 1.2 : 1.0) * (selectedTraits.has('strong') ? 1.15 : 1.0)
    * (selectedTraits.has('brave') ? 1.15 : 1.0) * (selectedTraits.has('cowardly') ? 0.85 : 1.0);
  state.maxWeight = 12.0 + (selectedTraits.has('strong') ? 4 : 0) - (selectedTraits.has('weak') ? 2 : 0);
  deep = createDeepSurvival();
  // Đợt 16 — reset tích lũy XP di chuyển theo phiên (nhân vật mới
  // bắt đầu lại từ 0, như trạng thái lén lút).
  moveXpState = freshMoveXp();
  // Đợt 16 — nghề cho cấp kỹ năng khởi đầu theo vanilla B41
  // (OCC_START_SKILLS): grant đúng XP để đạt đúng cấp — vd Mộc 3
  // = 140 + 200 = 340 XP. Người dân không cho kỹ năng nào.
  for (const [k, lv] of Object.entries(OCC_START_SKILLS[occ.id] ?? {})) {
    grantSkillXp(deep, k as SkillKey, xpToReachLevel(lv));
  }
  med3d = freshMedical3d();
  lastKnoxStage = 'none';
  // Đợt 15 — panic: nhân vật mới bình tĩnh (panic 0, không thuốc);
  // đếm vết thương về 0 để Sợ máu không cộng nhầm ở frame đầu.
  panicSave = freshPanicSave3D();
  prevWoundCount = 0;
  // Đợt 16 — moodstats: nhân vật mới vui vẻ, không chán, không
  // stress; đồng hồ chán về 0 (đứng yên từ lúc spawn mới tính).
  moodSave = freshMoodStatsSave3D();
  // Đợt 17 — calories: cân nặng khởi đầu theo trait Béo/Gầy.
  calorieSave = freshCaloriesSave3D(startWeightKgForTraits(state.traits));
  moodLastActivityAbsMin = 0;
  moodLastPos = { x: player.x, z: player.z };
  // loop12-A3: nhân vật mới mặc trống (đồ cũ của nhân vật trước
  // không thừa hưởng sang — như radio/trader ở dưới).
  clothingWorn = freshClothing();
  refreshPlayerClothing();
  // charlook: nhân vật mới lấy ngoại hình đã chọn ở màn tạo (màu
  // da/tóc/áo/quần) — mặc định giữ đúng màu rig cũ.
  appearance = { ...selectedAppearance };
  applyAppearance();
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
  zombieSim.clearSiegeIdx();
  // S9: nhân vật mới thì dân số zombie về mới (900 con theo độ khó) —
  // nhân vật cũ giết bao nhiêu cũng không thừa hưởng sang.
  zombiePop = initZombiePop(state.difficulty);
  // loop9-escape: nhân vật mới thì chiến dịch thoát về idle (ngày 5
  // đài mới báo lại) — không thừa hưởng bước / đồ bàn giao / số
  // chuyến lỡ của nhân vật cũ; gameWon về false để save lại chạy.
  escape = freshEscape3d();
  escapeVisualKey = '';
  zombieSim.clearEscapeIdx();
  gameWon = false;
  state.flashlightOn = false;
  document.getElementById('btn-flash')!.classList.remove('active');
  // S10d: accumulator tick thế giới (trickle thú / kéo trực thăng)
  // sống trong worldSim — reset ở đây khi chơi mới.
  worldSim.reset();
  activeBarterNpc = -1;
  barterSelPlayer.clear();
  barterSelNpc.clear();
  for (const k of Object.keys(tradeBuy)) delete tradeBuy[k];
  for (const k of Object.keys(tradePay)) delete tradePay[k];
  activeLootTarget = null;
  lastDoorBangAtMs = 0;
  state.atkCd = 0; state.slashTimer = 0; state.muzzleTimer = 0; state.hurtTimer = 0;
  inv.clear();
  farmPlots = [];
  farmLastDay = 1;
  fishing = null;
  // Đợt 16 — moodstats: nhân vật mới dừng xem TV.
  watchingTv = null;
  // loop2-cooking: fresh character, no fires and no spoil clocks.
  campfires = [];
  cookingSpoil = {};
  cookingTainted = {};
  // loop3-gen-vanish: fresh character, no placed generators anywhere.
  placedGenerators = [];
  // Lưới điện: nhân vật mới thì roll ngày cắt riêng cho từng quận
  // (7–21) — thế giới mới, lịch cắt mới; toast mất điện cũng về mới.
  powerGrid = rollPowerGrid(Object.keys(SLUG_TO_ZONE));
  powerToastedZones.clear();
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
  // Đợt 5-preserve: fresh character, no drying racks anywhere.
  dryingRacks = [];
  rackVersion = 0;
  // loop5-lootrespawn: fresh character, no loot history anywhere.
  containerLootCache.clear();
  lootedContainers.clear();
  invLootTarget = null; // UI đợt 1: pane phải [I] không giữ tủ của nhân vật cũ.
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
  // Đợt 3 — mèo: nhân vật mới không mang mèo cũ theo.
  cats = [];
  nextCatId = 1;
  catVersion++;
  refreshCatMeshes();
  // Đợt 5 — gà + chuồng: nhân vật mới không mang gà/chuồng cũ theo
  // (gà thuần ở lại quận cũ nhưng thuộc về nhân vật cũ — dọn hết).
  chickens = [];
  nextChickenId = 1;
  coops = [];
  nextCoopId = 1;
  chickenVersion++;
  refreshChickenMeshes();
  refreshCoopMeshes();
  // Đợt 6 — map marks: nhân vật mới không mang marker cũ theo (dọn
  // hết, kể cả đích la bàn).
  mapMarks = [];
  nextMarkId = 1;
  targetMarkId = null;
  refreshCompass();
  // UI đợt 5 — hotbar: nhân vật mới bắt đầu với 5 ô trống.
  hotbar = emptyHotbar();
  lastHotbarSig = '';
  renderHotbar();
  // loop7-sleep: fresh character, không đêm sàn cũ / mốc rượu cũ /
  // giờ báo thức cũ.
  sleepSave = freshSleepSave3D();
  worldMgr.clear();
  refreshSupplyDropVisuals();
  refreshCampfireVisuals();
  refreshHouseFireVisuals();
  refreshTreeFireVisuals();
  refreshPlotMeshes();
  refreshTrapVisuals();
  state.equippedId = null;
  localStorage.removeItem(SAVE_KEY);
  // S10a: bộ đồ khởi đầu chung 2D GĐ82 (UNIVERSAL_START) cấp TRƯỚC
  // kit nghề — katana đứng đầu nên tự thành vũ khí đang cầm; kit nghề
  // cộng thêm trên cùng (xem grantStarterKit trong inventory3d.ts).
  grantStarterKit(inv, occ.start);
  // Đợt 34 — súng lục khởi đầu LUÔN đầy băng (15/15): onAcquire vừa
  // roll freshGunMag cho pistol như súng loot (50% rỗng — đúng
  // vanilla cho súng NHẶT được, nhưng bộ chung là đồ cho sẵn: 2D
  // GĐ82 gốc đã "nạp sẵn 15 viên", và 50% nhân vật mới mở game ra
  // súng rỗng là trải nghiệm tệ). Ghi đè roll đó bằng băng đầy.
  // Guard: pistol chỉ có mag khi add vào túi thành công (vừa trần
  // thì add chặn, không tạo mag cho súng không có trong túi).
  if (gunMags['pistol']) gunMags['pistol'] = fullGunMag(ITEMS['pistol'].magSize!);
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
  selectedAppearance = { ...APPEARANCE_DEFAULTS };
  document.querySelectorAll('.diff-btn').forEach((x) => x.classList.toggle('active', x.getAttribute('data-diff') === 'normal'));
  screenMenu.style.display = 'none';
  screenCreate.style.display = 'flex';
  renderCreationUI();
});
menuContinueBtn.addEventListener('click', async () => {
  // UI đợt 6 — Tiếp tục ô chơi gần nhất (không chỉ ô 1).
  const slot = mostRecentSaveSlot();
  if (slot === null) return;
  await continueFromSlot(slot);
});
document.getElementById('menu-load')!.addEventListener('click', () => openLoadScreen());
document.getElementById('load-back')!.addEventListener('click', () => closeLoadScreen());
// UI đợt 10 — nhập save từ file JSON (nút ở màn Load, input ẩn).
// `?.` vì HTML cũ hơn JS (deploy lệch cache) thì nút chưa có —
// bỏ qua như modalExercise ở closeAllModals, đừng throw giữa boot.
document.getElementById('load-import')?.addEventListener('click', () => {
  (document.getElementById('load-import-file') as HTMLInputElement).click();
});
document.getElementById('load-import-file')?.addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const text = await file.text();
  importSaveFileText(text);
});
document.getElementById('load-list')!.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('[data-load],[data-del],[data-export]') as HTMLElement | null;
  if (!t) return;
  const slot = Number(t.dataset.load ?? t.dataset.del ?? t.dataset.export);
  if (!Number.isInteger(slot) || slot < 1 || slot > SAVE_SLOT_COUNT) return;
  if (t.dataset.load) { void continueFromSlot(slot); return; }
  // UI đợt 10 — xuất save ô này ra file JSON.
  if (t.dataset.export) { exportSaveSlot(slot); return; }
  // Xóa ô: hỏi xác nhận bằng modal theme game (không dùng hộp thoại native của trình duyệt).
  const meta = saveSlotMeta(slot, readSaveSlot(slot));
  showConfirm({
    title: '🗑️ Xóa ô save này?',
    text: meta
      ? `Ô ${slot} — ${meta.charName} (Ngày ${meta.day}) sẽ bị xóa hẳn, không khôi phục được.`
      : `Ô ${slot} sẽ bị xóa hẳn, không khôi phục được.`,
    okLabel: '🗑️ Xóa ô này',
    cancelLabel: 'Hủy',
    from: 'load',
    onOk: () => { deleteSaveSlot(slot); renderLoadScreen(); refreshMenuContinue(); showToast(`🗑️ Đã xóa ô save ${slot}.`); },
  });
});
document.getElementById('confirm-ok')!.addEventListener('click', () => {
  const cb = confirmOnOk;
  // UI đợt 13 — modal có ô nhập thì trả giá trị ô nhập cho onOk;
  // confirm cũ không có input thì ô đang ẩn + rỗng, onOk nhận ''.
  const val = (document.getElementById('confirm-input') as HTMLInputElement).value;
  confirmOnOk = null;
  closeConfirmBack();
  cb?.(val);
});
document.getElementById('confirm-cancel')!.addEventListener('click', () => cancelConfirm());
// UI đợt 13 — Enter trong ô nhập của modal xác nhận = bấm Xác nhận.
document.getElementById('confirm-input')!.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); (document.getElementById('confirm-ok') as HTMLButtonElement).click(); }
});
document.getElementById('menu-coop')!.addEventListener('click', () => {
  // UI đợt 13 — nhập mã phòng bằng modal theme game thay cho
  // window.prompt native (hộp thoại native cuối cùng trong game);
  // mã rỗng thì không kết nối (như prompt cũ trả ''/null).
  showConfirm({
    title: '🤝 Chơi Co-op 2–4 người',
    text: 'Nhập mã phòng để chơi cùng bạn bè (2–4 người). Mở thêm tab cùng mã để test!',
    input: { placeholder: 'VD: HN2026', value: 'HN2026' },
    okLabel: 'Kết nối',
    cancelLabel: 'Hủy',
    from: 'menu',
    onOk: (code) => { if (code && code.trim()) coopMgr.connect(code.trim(), (m) => showToast(m)); },
  });
});
document.getElementById('menu-help')!.addEventListener('click', () => {
  const box = document.getElementById('menu-help-box')!;
  box.style.display = box.style.display === 'none' ? 'block' : 'none';
});
document.getElementById('create-back')!.addEventListener('click', () => {
  gamePhase = 'menu'; screenCreate.style.display = 'none'; screenMenu.style.display = 'flex';
});
document.getElementById('create-start')!.addEventListener('click', () => requestStartNewCharacter());

// In-game HUD & Modal buttons
document.getElementById('btn-inv')!.addEventListener('click', () => openInventoryModal());
// UI đợt 5 — hotbar: bấm ô = dùng món (tap mobile cũng chạy vì đây
// là nút DOM thường); chuột phải lên ô đã gán = gỡ khỏi ô nhanh.
// Guard null như craft-search: HTML cũ lệch cache thiếu #hotbar
// thì chỉ mất hotbar, không throw lúc boot.
const hotbarEl = document.getElementById('hotbar') as HTMLElement | null;
hotbarEl?.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest?.('.hotbar-slot') as HTMLElement | null;
  if (!b) return;
  useHotbarSlot(Number(b.getAttribute('data-hotbar-slot')));
});
hotbarEl?.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const b = (e.target as HTMLElement).closest?.('.hotbar-slot') as HTMLElement | null;
  if (!b) return;
  const slot = Number(b.getAttribute('data-hotbar-slot'));
  const id = hotbar[slot];
  if (!id) return;
  openCtxMenu(e.clientX, e.clientY, [{
    id: 'hotbar-clear', label: `Gỡ ${ITEMS[id]?.name ?? id} khỏi ô nhanh ${slot + 1}`, icon: '✖️',
    run: () => unassignHotbarSlot(slot),
  }]);
});
// UI đợt 1 — ô tìm kiếm 2 pane (gõ là lọc ngay, không mất focus vì
// input nằm ngoài list được render lại) + nút "Lấy tất cả" pane phải.
const inv2SearchPlayer = document.getElementById('inv2-search-player') as HTMLInputElement;
const inv2SearchLoot = document.getElementById('inv2-search-loot') as HTMLInputElement;
inv2SearchPlayer.addEventListener('input', () => { inv2Filter.player.q = inv2SearchPlayer.value; renderInventoryModal(); });
inv2SearchLoot.addEventListener('input', () => { inv2Filter.loot.q = inv2SearchLoot.value; renderInventoryModal(); });
// UI đợt 5 — ô tìm kiếm modal loot [E] (input nằm ngoài list render
// lại nên không mất focus; guard null kiểu #btn-marks — HTML cũ
// lệch cache thì chỉ mất tìm kiếm, không throw).
const lootSearchEl = document.getElementById('loot-search') as HTMLInputElement | null;
lootSearchEl?.addEventListener('input', () => { lootFilter.q = lootSearchEl.value; renderLootModal(); });
// UI đợt 12 — ô tìm kiếm 2 phía modal trader (cùng mẫu loot-search;
// input nằm ngoài list render lại nên không mất focus; guard null
// như #btn-marks: HTML cũ thiếu input thì chỉ mất tìm kiếm, không
// throw lúc boot).
const traderSearchStock = document.getElementById('trader-search-stock') as HTMLInputElement | null;
const traderSearchPay = document.getElementById('trader-search-pay') as HTMLInputElement | null;
traderSearchStock?.addEventListener('input', () => { tradeFilter.stock.q = traderSearchStock.value; renderTraderModal(); });
traderSearchPay?.addEventListener('input', () => { tradeFilter.pay.q = traderSearchPay.value; renderTraderModal(); });
// UI đợt 13 — ô tìm kiếm 2 phía modal barter NPC (cùng mẫu
// trader-search; input nằm ngoài list render lại nên không mất
// focus; guard null như #btn-marks: HTML cũ thiếu input thì chỉ
// mất tìm kiếm, không throw lúc boot).
const barterSearchPlayer = document.getElementById('barter-search-player') as HTMLInputElement | null;
const barterSearchNpc = document.getElementById('barter-search-npc') as HTMLInputElement | null;
barterSearchPlayer?.addEventListener('input', () => { barterFilter.player.q = barterSearchPlayer.value; renderBarterModal(); });
barterSearchNpc?.addEventListener('input', () => { barterFilter.npc.q = barterSearchNpc.value; renderBarterModal(); });
// UI đợt 14 — ô tìm kiếm 2 phía modal chó (cùng mẫu barter-search;
// input nằm ngoài list render lại nên không mất focus; guard null
// như #btn-marks: HTML cũ thiếu input thì chỉ mất tìm kiếm, không
// throw lúc boot).
const dogSearchPlayer = document.getElementById('dog-search-player') as HTMLInputElement | null;
const dogSearchBag = document.getElementById('dog-search-bag') as HTMLInputElement | null;
dogSearchPlayer?.addEventListener('input', () => { dogFilter.player.q = dogSearchPlayer.value; renderDogModal(); });
dogSearchBag?.addEventListener('input', () => { dogFilter.bag.q = dogSearchBag.value; renderDogModal(); });
// UI đợt 14 — ô tìm kiếm bảng đổi phím trong Cài đặt (cùng mẫu
// loot-search; input nằm ngoài #set-keys render lại nên không mất
// focus; guard null như #btn-marks: HTML cũ thiếu input thì chỉ
// mất tìm kiếm, không throw lúc boot). Nhớ theo phiên, không lưu save.
let keybindSearchQ = '';
const keybindSearchEl = document.getElementById('set-keybind-search') as HTMLInputElement | null;
keybindSearchEl?.addEventListener('input', () => { keybindSearchQ = keybindSearchEl.value; renderKeybindRows(); });
// UI đợt 14 — ô tìm kiếm 2 phía modal cốp xe (cùng mẫu trader/barter;
// input nằm ngoài list render lại nên không mất focus; guard null
// như #btn-marks: HTML cũ thiếu input thì chỉ mất tìm kiếm, không
// throw lúc boot). Nút Quay lại menu xe cũng là nút tĩnh nên wire
// 1 lần ở boot (không wire lại mỗi lần render như nút trong
// innerHTML — tránh cộng dồn listener).
const trunkSearchTrunk = document.getElementById('trunk-search-trunk') as HTMLInputElement | null;
const trunkSearchPlayer = document.getElementById('trunk-search-player') as HTMLInputElement | null;
trunkSearchTrunk?.addEventListener('input', () => { trunkFilter.trunk.q = trunkSearchTrunk.value; renderVehicleModal(); });
trunkSearchPlayer?.addEventListener('input', () => { trunkFilter.player.q = trunkSearchPlayer.value; renderVehicleModal(); });
document.getElementById('vehicle-back-btn')?.addEventListener('click', () => { vehicleModalMode = 'main'; renderVehicleModal(); });
// UI đợt 4 — ô tìm kiếm modal Chế tạo [C] / Nấu ăn [K] (gõ là lọc
// ngay, cùng mẫu 2-pane [I]; input nằm ngoài list render lại nên
// không mất focus). Guard null như #btn-marks: HTML cũ (deploy lệch
// cache) thiếu input thì chỉ mất tìm kiếm, không throw lúc boot.
const craftSearchInput = document.getElementById('craft-search') as HTMLInputElement | null;
const cookSearchInput = document.getElementById('cook-search') as HTMLInputElement | null;
craftSearchInput?.addEventListener('input', () => { craftFilter.q = craftSearchInput.value; renderCraftModal(); });
// UI đợt 8 — toggle "Chỉ hiện công thức chế được" trong modal [C]:
// checkbox nằm ngoài list render lại nên không mất trạng thái khi
// render; guard null như ô tìm kiếm (HTML cũ thiếu thì chỉ mất lọc).
const craftOnlyOkInput = document.getElementById('craft-only-ok') as HTMLInputElement | null;
craftOnlyOkInput?.addEventListener('change', () => { craftFilter.onlyOk = craftOnlyOkInput.checked; renderCraftModal(); });
cookSearchInput?.addEventListener('input', () => { cookFilter.q = cookSearchInput.value; renderCookModal(); });
document.getElementById('inv2-loot-all')!.addEventListener('click', () => takeAllFromInvPane());
document.getElementById('btn-health')!.addEventListener('click', () => openHealthModal());
document.getElementById('btn-skills')!.addEventListener('click', () => toggleModal(modalSkills, renderSkillsModal));
document.getElementById('btn-craft')!.addEventListener('click', () => toggleModal(modalCraft, renderCraftModal));
document.getElementById('btn-map')!.addEventListener('click', () => toggleMapOverview());
// Đợt 6 — map marks: la bàn HUD (bấm để đổi đích) + nút mở danh sách
// marker. Guard null khi HTML đang serve thiếu (deploy lệch cache).
if (hudCompass) hudCompass.addEventListener('click', () => cycleMarkTarget());
document.getElementById('btn-marks')?.addEventListener('click', () => { renderMarkListModal(); toggleModal(modalMarkList); });
document.getElementById('btn-radio')!.addEventListener('click', () => toggleModal(modalRadio, renderRadioModal));
document.getElementById('btn-quest')!.addEventListener('click', () => openQuestModal());
// UI đợt 8 — toastlog: chuyển tab Nhiệm vụ / Thông báo trong modal [J].
document.getElementById('quest-tab-quests')!.addEventListener('click', () => { questTab = 'quests'; renderQuestModal(); });
document.getElementById('quest-tab-toasts')!.addEventListener('click', () => { questTab = 'toasts'; renderQuestModal(); });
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
// UI đợt 5 — nút tốc độ thời gian cạnh đồng hồ (Zomboid: ❚❚ / 1× / 2× / 3×).
document.querySelectorAll('#hud-timespeed [data-speed]').forEach((b) => {
  b.addEventListener('click', () => setTimeSpeed(clampTimeSpeed(Number((b as HTMLElement).dataset.speed))));
});
document.getElementById('pause-resume')!.addEventListener('click', () => closeAllModals());
document.getElementById('pause-settings')!.addEventListener('click', () => openSettings('pause'));
document.getElementById('menu-settings')!.addEventListener('click', () => openSettings('menu'));
document.getElementById('pause-save')!.addEventListener('click', () => { saveGame(false); closeAllModals(); });
// UI đợt 12 — xuất/nhập save ở pause, tái dùng ĐÚNG exportSaveSlot +
// importSaveFileText của màn Load (đợt 10), không viết lại logic
// validate/ghi. Xuất: lưu tay trước để file chứa tiến trình mới nhất
// rồi xuất đúng ô đang chơi; lưu lỗi (lastSaveFailed) thì dừng —
// toast "Không lưu được" đã báo, đừng xuất file cũ mèm. Nhập: ghi
// vào ô trống đầu tiên, KHÔNG BAO GIỜ ghi đè ô đang chơi (luật màn
// Load); nhập xong chỉ toast báo đã nhập vào ô mấy, không tự load ô
// đó. Pause vẫn mở sau xuất/nhập (không đóng modal như Lưu/Về menu).
// `?.` vì HTML cũ hơn JS (deploy lệch cache) thì nút chưa có — bỏ qua
// như modalExercise ở closeAllModals, đừng throw giữa boot.
document.getElementById('pause-export')?.addEventListener('click', () => {
  saveGame(false);
  if (lastSaveFailed) return;
  exportSaveSlot(currentSaveSlot);
});
document.getElementById('pause-import')?.addEventListener('click', () => {
  (document.getElementById('pause-import-file') as HTMLInputElement).click();
});
document.getElementById('pause-import-file')?.addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const text = await file.text();
  importSaveFileText(text);
});
document.getElementById('pause-menu')!.addEventListener('click', () => {
  saveGame(true); closeAllModals(); hideInteractPrompt(); gamePhase = 'menu'; hudEl.style.display = 'none';
  refreshMenuContinue(); screenMenu.style.display = 'flex';
});
// UI đợt 4 — control trong modal Cài đặt: đổi là áp dụng ngay +
// lưu localStorage (range dùng 'input' để phản hồi trực tiếp khi kéo).
document.getElementById('set-sfx-on')!.addEventListener('change', (e) => { settings.sfxMuted = !(e.target as HTMLInputElement).checked; applySettings(); saveSettingsNow(); });
document.getElementById('set-sfx-volume')!.addEventListener('input', (e) => { settings.sfxVolume = Number((e.target as HTMLInputElement).value); document.getElementById('set-sfx-volume-val')!.textContent = `${settings.sfxVolume}%`; applySettings(); saveSettingsNow(); });
// UI đợt 9 — bật/tắt nhạc nền + ambient: đổi là áp dụng ngay + lưu localStorage.
document.getElementById('set-music-on')!.addEventListener('change', (e) => { settings.musicOn = (e.target as HTMLInputElement).checked; applySettings(); saveSettingsNow(); syncMixerRows(); });
document.getElementById('set-ambient-on')!.addEventListener('change', (e) => { settings.ambientOn = (e.target as HTMLInputElement).checked; applySettings(); saveSettingsNow(); syncMixerRows(); });
// UI đợt 12 — mixer: thanh trượt âm lượng nhạc/ambient, đổi là áp ngay + lưu (range dùng 'input' để phản hồi trực tiếp khi kéo).
document.getElementById('set-music-volume')!.addEventListener('input', (e) => { settings.musicVolume = Number((e.target as HTMLInputElement).value); document.getElementById('set-music-volume-val')!.textContent = `${settings.musicVolume}%`; applySettings(); saveSettingsNow(); });
document.getElementById('set-ambient-volume')!.addEventListener('input', (e) => { settings.ambientVolume = Number((e.target as HTMLInputElement).value); document.getElementById('set-ambient-volume-val')!.textContent = `${settings.ambientVolume}%`; applySettings(); saveSettingsNow(); });
document.getElementById('set-mouse-sens')!.addEventListener('input', (e) => { settings.mouseSens = Number((e.target as HTMLInputElement).value); document.getElementById('set-mouse-sens-val')!.textContent = `${settings.mouseSens}%`; saveSettingsNow(); });
document.getElementById('set-zoom-speed')!.addEventListener('input', (e) => { settings.zoomSpeed = Number((e.target as HTMLInputElement).value); document.getElementById('set-zoom-speed-val')!.textContent = `${settings.zoomSpeed}%`; saveSettingsNow(); });
document.getElementById('set-show-fps')!.addEventListener('change', (e) => { settings.showFps = (e.target as HTMLInputElement).checked; applySettings(); saveSettingsNow(); });
document.getElementById('set-show-street')!.addEventListener('change', (e) => { settings.showStreet = (e.target as HTMLInputElement).checked; applySettings(); saveSettingsNow(); });
// UI đợt 11 — mức đồ họa (đổi là áp ngay + lưu) + nút fullscreen.
document.getElementById('set-graphics-quality')!.addEventListener('change', (e) => { settings.graphicsQuality = sanitizeGraphicsQuality((e.target as HTMLSelectElement).value); applySettings(); saveSettingsNow(); });
document.getElementById('set-fullscreen')!.addEventListener('click', () => { void toggleFullscreen(); });
document.addEventListener('fullscreenchange', syncFullscreenButton);
document.getElementById('settings-reset')!.addEventListener('click', () => { Object.assign(settings, DEFAULT_SETTINGS); applySettings(); saveSettingsNow(); renderSettingsModal(); showToast('↺ Đã khôi phục cài đặt mặc định'); });
document.getElementById('settings-back')!.addEventListener('click', () => closeSettingsBack());
// UI đợt 7 — bấm nút phím trong bảng đổi phím thì chờ nhấn phím mới
// (capture listener ở trên nhận phím); bấm nút khác thì chuyển sang
// chờ dòng đó. Dòng thông tin Shift + E không có data-kb-action.
document.getElementById('set-keys')!.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('[data-kb-action]') as HTMLElement | null;
  if (!btn) return;
  keybindListening = btn.dataset.kbAction as KeyAction;
  renderKeybindRows();
});
// UI đợt 4 — áp dụng cài đặt đã lưu ngay khi boot (trước frame đầu).
applySettings();
document.getElementById('btn-respawn')!.addEventListener('click', () => {
  closeAllModals(); hideInteractPrompt(); gamePhase = 'menu'; hudEl.style.display = 'none';
  refreshMenuContinue(); screenMenu.style.display = 'flex';
});
// UI đợt 8 — chết thì chơi lại ngay: nhân vật mới về ô 1 (như BẮT ĐẦU
// ở màn tạo), không hỏi xác nhận vì save ô đang chơi đã xóa
// (permadeath — triggerGameOver xóa trước khi mở modal).
document.getElementById('btn-replay')!.addEventListener('click', () => {
  closeAllModals(); hideInteractPrompt(); void startNewCharacterRun();
});
// loop9-escape: thắng xong về Menu chính (như chết — save đã xóa,
// chơi lại từ đầu).
document.getElementById('btn-win-menu')!.addEventListener('click', () => {
  closeAllModals(); hideInteractPrompt(); gamePhase = 'menu'; hudEl.style.display = 'none';
  refreshMenuContinue(); screenMenu.style.display = 'flex';
});
// UI đợt 8 — thắng thì chơi lại ngay (như nút ở màn chết).
document.getElementById('btn-win-replay')!.addEventListener('click', () => {
  closeAllModals(); hideInteractPrompt(); void startNewCharacterRun();
});
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
  // UI đợt 5 — nút Đóng trong modal Cài đặt phải về đúng nơi đã mở
  // (menu chính), không chỉ đóng modal rồi kẹt màn hình trống.
  if ((b as HTMLElement).closest('#modal-settings')) { closeSettingsBack(); return; }
  closeAllModals();
}));
document.getElementById('btn-loot-all')!.addEventListener('click', () => {
  if (!activeLootTarget) return;
  // UI đợt 1: lấy tất cả qua hàm chung (pane phải [I] dùng lại).
  const { took, remaining } = takeAllLootFrom(activeLootTarget);
  renderLootModal(); syncHud();
  // loop10-feedback (b): bấm "Lấy tất cả" trên tủ trống phải có
  // phản hồi rõ bằng tên tủ thật — trước đây im lặng đóng modal.
  // (took === 0 + tủ rỗng = tủ đã trống từ đầu, vì món nào lấy
  // được cũng đã splice khỏi items; tủ có đồ nhưng nhặt không nổi
  // thì addItem đã toast lý do nặng túi từng món.)
  if (took === 0 && remaining === 0) {
    const label = FURN_LABEL_VI[activeLootTarget.lootKind] ?? activeLootTarget.title;
    showToast(`${label} trống, không có gì để lấy.`);
  }
  if (remaining === 0) closeAllModals();
});
// loop5-barter: nút Trao đổi trong modal barter (renderBarterModal
// đã disable khi 1 bên trống; chênh giá vẫn bấm được để ghi ép giá).
document.getElementById('btn-barter-trade')!.addEventListener('click', () => doBarterTrade());
document.getElementById('act-sleep')!.addEventListener('click', () => { closeAllModals(); openSleepModal(); });
document.getElementById('btn-sleep-go')!.addEventListener('click', () => { closeAllModals(); confirmSleep(); });
document.getElementById('act-fish')!.addEventListener('click', () => { closeAllModals(); tryFish3D(buildInteractCtx()); });
document.getElementById('act-exercise')!.addEventListener('click', () => {
  toggleModal(modalExercise, renderExerciseModal);
});
/** Nguồn nhiệt để nấu (vanilla): bếp điện khi có điện (lưới quận còn
 *  theo ngày cắt riêng từng quận — power3d —, máy phát đang chạy sau
 *  đó — deep.powerOn) hoặc lửa trại đang cháy gần đó. Trả về tên
 *  nguồn để hiện trong modal, null khi không có nguồn nhiệt nào. */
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
  document.getElementById('cook-sub')!.textContent = `${heat === 'Bếp điện' ? 'Bếp điện đang có điện' : 'Lửa trại đang cháy'} — chọn món để nấu (mỗi món ~10 phút game). Thịt/cá sống hỏng sau 2 ngày, rau củ sau 4 ngày; quả dại/nấm hỏng sau 2 ngày, thảo mộc/sả chanh sau 5 ngày; bánh mì sau 3 ngày.`;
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
  // UI đợt 4 — lọc món theo ô tìm kiếm + tab nhóm (như modal [C]).
  renderCookTabs();
  renderCookSort();
  const shownCook = sortRecipeRows(COOK_RECIPES_3D.filter((r) => cookRecipeMatch(
    { id: r.id, name: r.name, needsText: recipeNeedsText3D(r, (id) => ITEMS[id]?.name ?? id), makesName: ITEMS[r.makes]?.name ?? r.makes },
    cookFilter.q, cookFilter.cat,
  )), cookFilter.sort);
  el.innerHTML = shownCook.length === 0
    ? '<div class="craftsearch-empty">Không tìm thấy công thức nào.</div>'
    : shownCook.map((r) => {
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
      addXp('cooking', r.xp);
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

/** Đợt 3 — tập thể dục (exercise3d): menu chọn 1 trong 3 bài tập.
 *  Mỗi buổi 30 phút game (như nấu ăn: cộng gameMinutes + day
 *  rollover + advanceMedical; giờ thay đổi thì hourly tick chạy
 *  tự nhiên trong animate). */
function renderExerciseModal(): void {
  const str = deep.skills.strength;
  const fit = deep.skills.fitness;
  const sore = isSore(exerciseState, nowAbsMin());
  document.getElementById('exercise-sub')!.textContent =
    `Sức mạnh Lv.${str.level} (sức chứa +${carryBonusKgForStrength(str.level)} kg, cận chiến ×${meleeMultForStrength(str.level).toFixed(2)}) · Thể lực Lv.${fit.level} (thể lực tối đa ${staminaMaxForFitness(fit.level)})${sore ? ' · 🥵 Đang đau cơ — tốc độ ×0,9, hồi thể lực ×0,7' : ''} — mỗi buổi 30 phút game. Tập quá 3 buổi/ngày chỉ được nửa XP.`;
  const zb = nearestLiveZombieWithin(EXERCISE3D.zombieSafeRadiusM);
  const el = document.getElementById('exercise-list')!;
  el.innerHTML = EXERCISES.map((def) => {
    const pl: ExercisePlayer = {
      stamina: state.stamina, food: state.food, water: state.water,
      fatigue: deep.fatigue,
      nearestZombieDistM: zb ? Math.hypot(zb.x - player.x, zb.z - player.z) : Infinity,
    };
    const blocker = exerciseBlocker(def, pl);
    const xpText = def.xp.map((x) => `+${x.amt} XP ${deep.skills[x.key].name}`).join(' + ');
    return `<div class="inv-row"><div><b>${def.name}</b><small>Tốn: −${def.staminaCost} Thể lực, −${def.foodCost} Đói, −${def.waterCost} Khát, +${def.fatigueCost} Mệt · ${xpText} · 30 phút</small></div><button class="sm-btn ${blocker ? '' : 'ok'}" data-exercise="${def.id}">${blocker ?? 'Tập (30 phút)'}</button></div>`;
  }).join('');
  el.querySelectorAll('button[data-exercise]').forEach((btn) => {
    btn.addEventListener('click', () => {
      doExercise(btn.getAttribute('data-exercise') as ExerciseId);
    });
  });
}

function doExercise(id: ExerciseId): void {
  const def = exerciseDef(id);
  const zb = nearestLiveZombieWithin(EXERCISE3D.zombieSafeRadiusM);
  const pl: ExercisePlayer = {
    stamina: state.stamina, food: state.food, water: state.water,
    fatigue: deep.fatigue,
    nearestZombieDistM: zb ? Math.hypot(zb.x - player.x, zb.z - player.z) : Infinity,
  };
  const blocker = exerciseBlocker(def, pl);
  if (blocker) { showToast(blocker); return; }
  const startMin = nowAbsMin();
  const r = applyExerciseSession(exerciseState, def, pl, startMin);
  state.stamina = Math.max(0, state.stamina + r.staminaDelta);
  state.food = Math.max(0, state.food + r.foodDelta);
  state.water = Math.max(0, state.water + r.waterDelta);
  deep.fatigue = Math.min(100, deep.fatigue + r.fatigueDelta);
  // 30 phút game trôi qua (như nấu ăn / ngủ: day rollover + y tế
  // tick theo thời gian đó; hourly tick chạy tự nhiên trong animate
  // nếu đổi giờ).
  state.gameMinutes += r.minutes;
  if (state.gameMinutes >= 24 * 60) { state.gameMinutes -= 24 * 60; state.day++; showToast(`🌅 Ngày ${state.day} tại Hà Nội 2026`); }
  if (advanceMedical(r.minutes)) { triggerGameOver('☣️ Chết vì nhiễm Knox'); closeAllModals(); syncHud(); saveGame(true); return; }
  for (const x of r.xp) addXp(x.key, x.amt);
  playLootChime();
  showToast(`${def.name} xong! (${r.minutes} phút)${r.halfXp ? ' — tập quá 3 buổi/ngày nên chỉ được nửa XP' : ''}${r.soreApplied ? ' 🥵 Tập khi mệt quá nên bị ĐAU CƠ 6 giờ — tốc độ ×0,9!' : ''}`);
  closeAllModals();
  // Đợt 24 smallfixes: buổi tập xong thì vẽ lại modal TẬP chứ không
  // phải modal [K] đang ẩn như cũ (toggle mở lại vẫn vẽ lại từ đầu
  // nên lệnh này chỉ làm tươi DOM ẩn — giữ cấu trúc làm tươi sau
  // buổi tập, không xóa hẳn).
  renderExerciseModal();
  syncHud(); saveGame(true);
}

// --- Đọc sách kỹ năng (đợt 4 — skillbooks3d) ------------------------------
// 1 lần bấm Đọc trong túi [I] = 1 buổi đọc (60 phút game, Đọc
// nhanh 90 phút): kiểm gate qua readingBlocker (zombie <15 m /
// đã đọc xong / chưa đủ cấp / đã quá cấp), cộng giờ game + tick
// y tế như buổi tập / nấu ăn. Đọc dở thì tiến độ ở lại trong
// skillBooksState (lưu save); đọc xong thì addXp đúng kỹ năng
// của sách, sách vẫn giữ trong túi (đọc lại không cho XP).
function doReadBook(id: string): void {
  const def = skillBookDef(id);
  if (!def) { showToast('📖 Không đọc được cuốn sách này.'); renderInventoryModal(); syncHud(); return; }
  const zb = nearestLiveZombieWithin(SKILLBOOKS3D.zombieSafeRadiusM);
  const blocker = readingBlocker(def, deep.skills[def.skill].level, skillBooksState, {
    nearestZombieDistM: zb ? Math.hypot(zb.x - player.x, zb.z - player.z) : Infinity,
  });
  if (blocker) { showToast(blocker); renderInventoryModal(); syncHud(); return; }
  const r = applyReadingSession(skillBooksState, def, state.traits.includes('fast_reader'));
  state.gameMinutes += r.minutes;
  if (state.gameMinutes >= 24 * 60) { state.gameMinutes -= 24 * 60; state.day++; showToast(`🌅 Ngày ${state.day} tại Hà Nội 2026`); }
  // Đợt 16 — moodstats: đọc 1 buổi cũng giải khuây (Chán −15,
  // Buồn bã −8 cho buổi 60 phút — xem moodAfterReading).
  moodSave = moodAfterReading(moodSave, r.minutes);
  if (advanceMedical(r.minutes)) { triggerGameOver('☣️ Chết vì nhiễm Knox'); closeAllModals(); syncHud(); saveGame(true); return; }
  if (r.completed) {
    addXp(def.skill, r.xp);
    playLootChime();
    showToast(`📖 Đọc xong ${def.name}! (+${r.xp} XP ${deep.skills[def.skill].name}) — Chán −15, Buồn bã −8`);
  } else {
    showToast(`📖 Đọc ${def.name}: ${r.progressAfter}/${def.minutes} phút — đọc tiếp khi rảnh. (Chán −15, Buồn bã −8)`);
  }
  renderInventoryModal();
  syncHud(); saveGame(true);
}

// --- Keyboard & Pointer Input -----------------------------------------------
const keys = new Set<string>();
const raycaster = new THREE.Raycaster();
const mouseNdc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const aimPoint = new THREE.Vector3();

// UI đợt 7 — đổi phím tắt: mọi phím hành động đọc qua settings.keymap
// (mặc định = phím cũ). Phím hệ thống Esc/Enter cố định, không đổi.
// Mũi tên luôn là phím di chuyển phụ cố định; Shift phải là alias
// của chạy (chỉ khi Chạy đang gán Shift trái), Ctrl phải là alias
// của lén (chỉ khi Lén đang gán Ctrl trái) — như mặc định cũ.
const kb = (): Keymap => settings.keymap;
const kbDown = (a: KeyAction): boolean => keys.has(kb()[a]);
const heldUp = (): boolean => kbDown('moveUp') || keys.has('ArrowUp');
const heldDown = (): boolean => kbDown('moveDown') || keys.has('ArrowDown');
const heldLeft = (): boolean => kbDown('moveLeft') || keys.has('ArrowLeft');
const heldRight = (): boolean => kbDown('moveRight') || keys.has('ArrowRight');
const sprintHeld = (): boolean => kbDown('sprint') || (kb().sprint === 'ShiftLeft' && keys.has('ShiftRight'));
const isSneakKey = (e: KeyboardEvent): boolean => e.code === kb().sneak || (kb().sneak === 'ControlLeft' && e.code === 'ControlRight');

window.addEventListener('keydown', (e) => {
  // UI đợt 5 — Esc trong modal Cài đặt thì về đúng nơi đã mở (pause
  // hoặc menu chính), kể cả khi game đang ở menu (nhánh playing ở
  // dưới không chạm tới). Enter ở menu thì bỏ qua khi cài đặt đang mở.
  if (e.code === 'Escape' && modalSettings.style.display === 'flex') { closeSettingsBack(); return; }
  // UI đợt 6 — Esc trong modal xác nhận thì Hủy (không mở pause).
  if (e.code === 'Escape' && modalConfirm.style.display === 'flex') { cancelConfirm(); return; }
  if (gamePhase === 'menu' && e.code === 'Enter' && modalSettings.style.display !== 'flex' && modalConfirm.style.display !== 'flex') { document.getElementById('menu-new')!.click(); return; }
  if (gamePhase === 'create' && e.code === 'Enter') { if (modalConfirm.style.display !== 'flex') requestStartNewCharacter(); return; }
  if (gamePhase !== 'playing') return;
  // UI đợt 14 — đang gõ trong ô nhập (tìm kiếm...) thì phím chữ
  // không mở modal / không "Lấy tất cả": 'c' trong "chạy", 'i' trong
  // "túi đồ", 'e' trong "xe" đều là chữ thường gặp — cùng lý do với
  // guard [T] ở dưới. Esc vẫn đóng modal như cũ.
  const tag = (e.target as HTMLElement | null)?.tagName;
  const typingInField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  keys.add(e.code);
  if (e.code === 'Escape') {
    // UI đợt 3 — Esc đóng menu chuột phải trước (lớp trên cùng), Esc
    // nữa mới đóng modal / mở pause.
    if (isCtxMenuOpen()) { closeCtxMenu(); return; }
    if (anyModalOpen()) closeAllModals();
    else toggleModal(modalPause);
    return;
  }
  if (modalLoot.style.display === 'flex' && e.code === kb().interact && !typingInField) { document.getElementById('btn-loot-all')!.click(); return; }
  // UI đợt 1 — [E] trong modal túi 2-pane = "Lấy tất cả" từ container
  // ở pane phải (giống [E] trong modal loot).
  if (modalInv.style.display === 'flex' && e.code === kb().interact && !typingInField) { takeAllFromInvPane(); return; }
  if (e.code === kb().inventory && !typingInField) { openInventoryModal(); return; }
  if (e.code === kb().health && !typingInField) { openHealthModal(); return; }
  if (e.code === kb().skills && !typingInField) { toggleModal(modalSkills, renderSkillsModal); return; }
  if (e.code === kb().craft && !typingInField) { toggleModal(modalCraft, renderCraftModal); return; }
  if (e.code === kb().quest && !typingInField) { openQuestModal(); return; }
  if (e.code === kb().timespeed) {
    // UI đợt 5 — [T] xoay tốc độ thời gian 1× → 2× → 3× → tạm dừng → 1×
    // (làm được cả khi modal đang mở, như nút trên HUD). Không xoay khi
    // đang gõ trong ô tìm kiếm — 't' là chữ thường gặp ('thịt', 'tủ'...).
    if (!typingInField) setTimeSpeed(nextTimeSpeed(timeSpeed));
    return;
  }
  if (anyModalOpen()) return;
  // UI đợt 5 — hotbar [1–5]: phím số dùng món ở ô nhanh (vũ khí thì
  // cầm/cất, đồ ăn/nước/thuốc/ném thì dùng ngay); ô trống thì lặng.
  // UI đợt 7 — 5 phím ô nhanh đổi được trong Cài đặt.
  const hotbarIdx = hotbarSlotForCode(kb(), e.code);
  if (hotbarIdx >= 0) { useHotbarSlot(hotbarIdx); return; }
  if (e.code === kb().interact) tryInteractE();
  // PILLAR A4: PgUp/PgDn đổi tầng khi đứng ở cầu thang.
  if (e.code === kb().floorUp) { tryChangeFloor(1); return; }
  if (e.code === kb().floorDown) { tryChangeFloor(-1); return; }
  if (e.code === kb().barricade) tryBarricade();
  if (e.code === kb().sleep) openSleepModal();
  if (e.code === kb().vehicle) toggleVehicle();
  if (e.code === kb().fuel) {
    const v = drivingVehicle ?? vehicleMgr.findNearest(player.x, player.z, 4.5);
    // Đợt 15 — [R] theo ngữ cảnh: đang lái xe thì đổ xăng như cũ;
    // đi bộ cầm súng có băng đạn thì [R] = nạp đạn / gỡ kẹt; đi bộ
    // không cầm súng thì đổ xăng như cũ nếu gần xe + có can xăng.
    // Xe đạp không có bình xăng — [R] không làm gì.
    if (!drivingVehicle && equippedGunDef()) { tryReloadOrUnjam(); }
    else if (v && v.kind !== 'bicycle' && countItem('fuel') > 0) { removeItem('fuel', 1); v.fuel = Math.min(100, v.fuel + 55); playLootChime(); showToast(`⛽ Đã đổ xăng ${v.name}!`); syncHud(); }
  }
  if (e.code === kb().flashlight) { toggleFlashlight(); }
  if (e.code === kb().map) toggleMapOverview();
  // Pillar A1: lén lút [Ctrl] — TOGGLE (bấm 1 lần bật, bấm nữa tắt).
  if (isSneakKey(e)) { toggleSneak(); }
  if (e.code === kb().attack) { e.preventDefault(); combat.attack(true); }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

// UI đợt 7 — đang chờ gán phím mới trong Cài đặt: chặn phím ở capture
// phase trước khi handler game (bubble) kịp xử lý, để phím vừa gán
// không kích hoạt luôn hành động đó. Esc hủy gán (Esc/Enter/Tab
// không gán được cho hành động nào). Trùng phím thì hoán đổi 2 hành
// động như Zomboid.
let keybindListening: KeyAction | null = null;
window.addEventListener('keydown', (e) => {
  if (!keybindListening) return;
  const action = keybindListening;
  e.preventDefault();
  e.stopPropagation();
  if (e.code === 'Escape') { keybindListening = null; renderSettingsModal(); return; }
  if (!isBindableCode(e.code)) { showToast(`⌨️ Phím ${keyLabel(e.code)} không gán được`); return; }
  const r = bindKey(settings.keymap, action, e.code);
  if (r.map !== settings.keymap) {
    settings.keymap = r.map;
    if (r.swappedWith) {
      const other = KEY_ACTIONS.find((a) => a.id === r.swappedWith)!;
      const mine = KEY_ACTIONS.find((a) => a.id === action)!;
      showToast(`⌨️ Đã đổi: ${mine.label} ↔ ${other.label}`);
    }
    saveSettingsNow();
    refreshHintLine();
  }
  keybindListening = null;
  renderSettingsModal();
}, true);

let dragBtn = -1, lastX = 0, lastY = 0;
// UI đợt 3 — vị trí pointerdown chuột phải: kéo phải = xoay camera,
// chỉ mở menu chuột phải khi bấm phải tại chỗ (di chuyển <= 6px,
// cùng ngưỡng click đặt marker trên map).
let ctxRightDownX = 0, ctxRightDownY = 0;
// Đợt 6 — map marks: vị trí pointerdown để phân biệt click (đặt
// marker) với kéo (lia camera) trên map [M].
let mapDownX = 0, mapDownY = 0;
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
// UI đợt 3 — menu chuột phải kiểu Zomboid trên world: bấm phải tại
// chỗ (không kéo xoay camera) thì resolve đúng target của prompt [E]
// hiện tại; có target thì mở menu với mục chính = hành động [E] đó
// (đúng label từ prompt) + mục "Nhìn"; không có target thì không mở
// menu (và vẫn chặn menu mặc định của trình duyệt).
renderer.domElement.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (gamePhase !== 'playing' || anyModalOpen()) return;
  if (pinchPointers.size >= 2) return;
  if (Math.hypot(e.clientX - ctxRightDownX, e.clientY - ctxRightDownY) > 6) return;
  const ctx = buildInteractCtx();
  const r = resolveInteract(ctx);
  if (!r) return;
  const prompt = r.entry.prompt(r.target, ctx) ?? r.target.label ?? r.entry.id;
  const items = buildWorldCtxItems(prompt);
  const reloadItem = gunReloadCtxItem();
  openCtxMenu(e.clientX, e.clientY, [
    { ...items[0], run: () => r.entry.act(r.target, ctx) },
    { ...items[1], run: () => showToast(inspectWorldText(r.entry.id, r.target.label, prompt)) },
    ...(reloadItem ? [reloadItem] : []),
  ]);
});
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (gamePhase !== 'playing' || anyModalOpen()) return;
  if (e.button === 2) { ctxRightDownX = e.clientX; ctxRightDownY = e.clientY; }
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
  mapDownX = e.clientX; mapDownY = e.clientY;
  if (e.button === 0 && camMode === 'follow') combat.attack(false);
});
// Đợt 6 — map marks: click (không kéo) lên map [M] để đặt marker
// tại điểm đó. Click = di chuyển ≤ 6px từ pointerdown (kéo để lia
// camera thì không đặt); raycast xuống mặt đất y=0 lấy tọa độ thế
// giới — cùng groundPlane/raycaster với aim súng. Chỉ ở map mode,
// không khi modal đang mở (click trong modal không chạm canvas).
renderer.domElement.addEventListener('click', (e) => {
  if (gamePhase !== 'playing' || camMode !== 'map' || anyModalOpen()) return;
  if (Math.hypot(e.clientX - mapDownX, e.clientY - mapDownY) > 6) return;
  mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouseNdc, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, aimPoint)) return;
  openMarkModalAt(aimPoint.x, aimPoint.z);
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
    // UI đợt 4 — độ nhạy chuột trong Cài đặt (mặc định 100%).
    cam.theta -= dx * 0.006 * (settings.mouseSens / 100);
    cam.phi = Math.max(0.24, Math.min(1.32, cam.phi - dy * 0.005 * (settings.mouseSens / 100)));
  } else if (dragBtn === 0 && camMode === 'map') {
    const s = cam.dist * 0.0014, sinT = Math.sin(cam.theta), cosT = Math.cos(cam.theta);
    cam.targetX += (-dx * cosT - dy * sinT) * s;
    cam.targetZ += (dx * sinT - dy * cosT) * s;
  }
});
renderer.domElement.addEventListener('wheel', (e) => {
  if (gamePhase !== 'playing') return;
  e.preventDefault();
  // UI đợt 4 — tốc độ zoom trong Cài đặt (mặc định 100%).
  cam.dist = Math.max(20, Math.min(540, cam.dist * (1 + e.deltaY * 0.001 * (settings.zoomSpeed / 100))));
}, { passive: false });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

initMobileTouch3D({
  onMove: (dx, dz) => { touchMoveX = dx; touchMoveZ = dz; },
  onAttack: () => combat.attack(false),
  onInteract: () => tryInteractE(),
  onVehicle: () => toggleVehicle(),
  onMolotov: () => openInventoryModal(),
  // UI đợt 6 — CHẠY (giữ) / LÉN (toggle) / XÔ (bấm 1 lần): nối vào đúng
  // hàm thật của PC (Shift / toggleSneak / combat.attack(true)) nên
  // logic chạy/lén/xô không đổi, chỉ thêm đường bấm cảm ứng.
  onRunHold: (held) => { touchRunHeld = held; syncHud(); },
  onSneakToggle: () => { toggleSneak(); syncHud(); },
  onShove: () => combat.attack(true),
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
  // Đợt 21 herostand: giấu luôn blob shadow (instance phụ của head mesh).
  setZombiePart(zombieHeadMesh, ZOMBIE_SHADOW_OFFSET + i, 0, -50, 0, 0, 0, 0, 0.01);
  // Đợt 39: giấu luôn billboard xác slot của slot này (nếu từng là xác)
  // + đánh dấu upload (mesh xác slot chỉ ghi khi đổi trạng thái, không
  // nằm trong vòng upload mỗi frame như mesh zombie sống).
  if (dsZombieSlotCorpseMesh) {
    hideDsAnimalInstance(dsZombieSlotCorpseMesh, i);
    dsZombieSlotCorpseMesh.instanceMatrix.needsUpdate = true;
  }
}
/** Đợt 21 herostand — ghi blob shadow của slot zombie i: quả cầu đầu
 *  dẹt (scale y 0,12) thành đĩa ellipse ~1,0m, tâm cao ~0,05m để không
 *  z-fight với mặt đường; màu ghi riêng bằng Z_SHADOW. Dùng chung
 *  dummy với setZombiePart (không cấp phát mỗi frame). */
function setZombieShadow(i: number, x: number, z: number, s: number): void {
  dummy.position.set(x, 0.036 * s + 0.012, z);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1.7 * s, 0.12 * s, 1.7 * s);
  dummy.updateMatrix();
  zombieHeadMesh.setMatrixAt(ZOMBIE_SHADOW_OFFSET + i, dummy.matrix);
}
let fpsAcc = 0, fpsFrames = 0, hudAcc = 0, streetAcc = 0;

// --- Hourly tick (extracted, loop-autotest) ---------------------------
// The once-per-hour block (sky, helicopter, broadcasts, quests)
// used to live inline in animate(); it is a named function so the
// debug fast-forward (advanceClockNatural) can step through it hour
// by hour exactly like natural play — a clock jump must fire the
// broadcasts/helicopter a natural wait would have fired.
/** Tick theo giờ (S7): chỉ còn là dispatcher — 8 block cũ sống
 *  trong module của nó, đăng ký ở registerHourlyCallbacks() theo
 *  đúng thứ tự cũ. Chữ ký giữ nguyên cho 2 điểm gọi (animate +
 *  advanceClockNatural). */
function runHourlyTick(prevAbsMin: number, curHr: number): void {
  runHourlyCallbacks(buildHourlyCtx(prevAbsMin, curHr));
}

/** UI đợt 9 — mốc tick nhạc/ambient gần nhất (ms tường). Tick theo
 *  đồng hồ tường (≥500ms), KHÔNG tích lũy dt: dt clamp 0,05 nên ở
 *  máy chậm/headless 1fps thì 0,5s tích lũy phải mất ~10s tường
 *  mới đủ 1 tick, nhạc/ambient cập nhật quá chậm. */
let lastAmbienceTickMs = 0;
function animate(): void {
  requestAnimationFrame(animate);
  aiFrameNo++;
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;
  // UI đợt 10 — xpfb: float +XP bay lên + mờ theo tuổi (JS, gọi
  // mỗi frame kể cả pause/menu để float hết hạn đúng lúc).
  tickXpFloats(performance.now());
  if (cityResult) cityResult.waterUniforms.uTime.value = elapsed;
  // Đợt 16 streetlife — vòm trời đêm bám camera (người chơi đi đâu
  // sao/trăng theo đó) + đèn giao thông đổi theo phút game (chỉ chạm
  // instanceColor khi phase đổi).
  skyNightGroup.position.set(cam.targetX, 0, cam.targetZ);
  if (cityResult) {
    const ph = trafficLightPhase(state.gameMinutes);
    if (ph !== lastTrafficPhase) { lastTrafficPhase = ph; cityResult.setTrafficPhase(ph); }
  }

  // UI đợt 9 — nhạc nền + ambient: tick 2 lần/giây theo đồng hồ
  // tường, kể cả ở menu (nhạc vẫn chạy); ambient chỉ khi đang chơi.
  // Khoảng cách zombie gần nhất lấy từ nearestLiveZombieWithin đã
  // có sẵn (không quét lại mảng) để tiếng rên to dần khi zombie
  // lại gần.
  const nowMs = performance.now();
  if (nowMs - lastAmbienceTickMs >= 500) {
    lastAmbienceTickMs = nowMs;
    const zb = gamePhase === 'playing' ? nearestLiveZombieWithin(AMBIENCE3D.groanRadiusM) : null;
    tickAmbience({
      inGame: gamePhase === 'playing',
      storm: stormWillHappen(state.day),
      nearestZombieM: zb ? Math.hypot(zb.x - player.x, zb.z - player.z) : Infinity,
    });
  }

  if (gamePhase !== 'playing') {
    // Scenic rotating F4map preview of Hồ Hoàng Cầu behind the Main Menu!
    cam.theta += dt * 0.08;
    const tx = cityResult?.lakeCenter.x ?? 0, tz = cityResult?.lakeCenter.z ?? 0;
    camera.position.set(tx + 340 * Math.sin(0.66) * Math.sin(cam.theta), 340 * Math.cos(0.66), tz + 340 * Math.sin(0.66) * Math.cos(cam.theta));
    camera.lookAt(tx, 2, tz);
    renderer.render(scene, camera);
    return;
  }

  // UI đợt 8 — cộng dồn thời gian chơi thực (wall-clock) khi đang chơi;
  // dừng khi thế giới dừng (tốc độ 0 / modal Pause / Cài đặt).
  tickPlaytime(performance.now(), isSimPaused());

  if (kbDown('cameraRotate')) cam.theta -= 1.6 * dt;
  if (state.atkCd > 0) state.atkCd -= dt;
  if (state.slashTimer > 0) { state.slashTimer -= dt; (slashArc.material as THREE.MeshBasicMaterial).opacity = Math.max(0, state.slashTimer / 0.13) * 0.7; }
  else (slashArc.material as THREE.MeshBasicMaterial).opacity = 0;
  if (state.muzzleTimer > 0) { state.muzzleTimer -= dt; if (state.muzzleTimer <= 0) muzzleLight.intensity = 0; }
  // UI đợt 8: lowhp — flash 0,35s khi trúng đòn giữ nguyên, nhưng
  // vignette không tắt hẳn khi flash hết: HP < 25 thì duy trì mờ
  // theo lowHpVignetteOpacity (HP càng thấp càng mờ), lấy max của
  // flash và mức duy trì; HP hồi >= 25 thì về 0.
  if (state.hurtTimer > 0) { state.hurtTimer -= dt; hurtEl.style.opacity = String(Math.max(Math.max(0, state.hurtTimer / 0.35), lowHpVignetteOpacity(state.hp))); }
  else hurtEl.style.opacity = String(lowHpVignetteOpacity(state.hp));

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

  if (currentMap && !state.dead && !gameWon && !isSimPaused()) {
    // S3: autotest splice (xóa 1 zombie khỏi mảng) làm mọi slot sau
    // dời xuống 1 — index cũ lệch id; rebuild 1 lần khi mảng co lại
    // (spawn/moves/chết thì vòng zombie dưới đã đồng bộ từng slot).
    if (zombies.length < zombieIndexLen) {
      zombieIndex.clear();
      for (let i = 0; i < zombies.length; i++) if (zombies[i].alive) zombieIndex.insert(i, zombies[i].x, zombies[i].z);
    }
    zombieIndexLen = zombies.length;
    // Đợt 15 — nạp đạn chạy theo thời gian thực khi sim chạy (pause /
    // modal / chết thì khối này không chạy nên nạp đạn đóng băng theo
    // thế giới); hủy nạp khi đổi súng / lên xe — toast 1 lần (chỉ
    // chạy đúng 1 lần vì reloadState về null ngay, không spam).
    // Đợt 17 — jamsignal: trước đây hủy lặng, người chơi không biết
    // nạp đã bị hủy từ lúc nào.
    if (reloadState) {
      if (state.equippedId !== reloadState.gunId || drivingVehicle) {
        reloadState = null;
        showToast('⏹️ Đã hủy nạp đạn.');
        syncHud();
      } else if (tickReload(reloadState, dt)) {
        const def = ITEMS[reloadState.gunId];
        reloadState = null;
        if (def?.magSize !== undefined) {
          const mag = gunMags[def.id];
          const n = mag && def.ammoId ? ammoToLoad(mag.ammo, def.magSize, countItem(def.ammoId)) : 0;
          if (n > 0 && def.ammoId) removeItem(def.ammoId, n);
          if (mag) mag.ammo += n;
          addXp('reloading', RELOAD_XP);
          showToast(`🔫 Đã nạp ${n} viên — băng ${mag ? mag.ammo : 0}/${def.magSize}.`);
        }
        syncHud();
      }
    }
    // Natural time progression, automatic Day/Sunset/Night, natural helicopter events
    const prevAbsMin = nowAbsMin();
    const prevHr = Math.floor(state.gameMinutes / 60);
    // UI đợt 5 — phút game trôi trong frame này: debug clockSpeed chỉ
    // nhân đồng hồ (1x/10x/60x cho autotest), còn tốc độ người chơi
    // chọn (0/1×/2×/3×) nhân cả đồng hồ lẫn các hệ chạy theo phút game
    // (máy phát, lửa trại) — 3× thì 1 giờ game trôi nhanh
    // gấp 3 nhưng vẫn tốn đúng 1 giờ game nhiên liệu.
    const clockDt = dt * 4.0 * debugFlags.clockSpeed * timeSpeed;
    // Đợt 16 — moodstats: di chuyển > 0,5m thì ghi hoạt động (reset
    // đồng hồ chán); đứng yên thì idle tích lũy theo phút game.
    if (Math.hypot(player.x - moodLastPos.x, player.z - moodLastPos.z) > 0.5) {
      moodLastPos = { x: player.x, z: player.z };
      moodLastActivityAbsMin = nowAbsMin();
    }
    // Debug: freeze time — the clock does not advance at all (combine
    // with the set-time buttons for stable light while eye-checking).
    if (!debugFlags.freezeTime) {
      // loop-autotest: tua nhanh đồng hồ (debugFlags.clockSpeed 1x/10x/60x)
      // — chỉ nhân đồng hồ, dt render/zombie/vật lý giữ nguyên.
      state.gameMinutes += clockDt;
      if (state.gameMinutes >= 24 * 60) { state.gameMinutes -= 24 * 60; state.day++; showToast(`🌅 Ngày ${state.day} tại Hà Nội 2026`); }
      // Đợt 15 — panic: tăng/giảm theo PHÚT GAME (clockDt) nên đóng
      // băng time thì đứng yên, tua nhanh thì trôi nhanh như các hệ
      // theo phút game khác; đếm zombie sống qua zombieIndex (chỉ
      // chứa zombie sống — rebuild ở đầu animate).
      const panicClose = zombieIndex.queryRadius(player.x, player.z, PANIC3D.closeRadiusM).length;
      const panicMid = zombieIndex.queryRadius(player.x, player.z, PANIC3D.farRadiusM).length - panicClose;
      const panicNear = zombieIndex.queryRadius(player.x, player.z, PANIC3D.safeRadiusM).length;
      panicSave.panic = clampPanic(panicSave.panic + panicTickPerMin({
        close: panicClose, mid: panicMid, near: panicNear, hp: state.hp,
        night: timeMode === 'night',
        betaActive: panicSave.betaUntilAbsMin !== null && nowAbsMin() < panicSave.betaUntilAbsMin,
        brave: state.traits.includes('brave'), cowardly: state.traits.includes('cowardly'),
      }) * clockDt);
      // Đợt 16 — moodstats: 3 chỉ số cảm xúc tăng/giảm theo PHÚT
      // GAME (clockDt) nên đóng băng time thì đứng yên, tua nhanh
      // thì trôi nhanh như panic; đếm zombie sống dùng chung với
      // panic ở trên (chỉ chứa zombie sống — rebuild ở đầu animate).
      {
        const moodDelta = moodTickPerMin({
          idle: nowAbsMin() - moodLastActivityAbsMin >= 1,
          indoors: state.currentBuilding >= 0,
          food: state.food, water: state.water, boredom: moodSave.boredom,
          close: panicClose, mid: panicMid, near: panicNear, hp: state.hp,
          night: timeMode === 'night',
          listeningRadio: radio.listening, watchingTv: watchingTv !== null,
        });
        moodSave = {
          unhappy: clampMood(moodSave.unhappy + moodDelta.unhappy * clockDt),
          boredom: clampMood(moodSave.boredom + moodDelta.boredom * clockDt),
          stress: clampMood(moodSave.stress + moodDelta.stress * clockDt),
        };
        // Stress cao đẩy hoảng loạn lên (vanilla: stress nuôi panic).
        if (moodSave.stress >= MOODSTATS3D.stressPanicPushAt) {
          panicSave.panic = clampPanic(panicSave.panic + MOODSTATS3D.stressPanicPushPerMin * clockDt);
        }
      }
      // Đợt 16 — moodstats: xem TV — hết 30 phút chương trình thì
      // +15 XP kỹ năng theo chương trình; mất điện giữa chừng thì
      // tắt TV (rời xa thì hủy ở khối câu cá dưới, theo mét thật).
      if (watchingTv) {
        if (nowAbsMin() >= watchingTv.untilAbsMin) {
          const show = watchingTv;
          watchingTv = null;
          if (show.skill) addXp(show.skill, MOODSTATS3D.tvShowXp);
          showToast(show.skill
            ? `📺 Xem xong ${show.showName}! (+${MOODSTATS3D.tvShowXp} XP ${deep.skills[show.skill].name})`
            : `📺 Xem xong ${show.showName}!`);
          syncHud();
        } else if (!housePowered(powerGrid, state.zoneSlug, state.day, watchingTv.x, watchingTv.z, fxMgr.generators.map((g) => ({ x: g.x, z: g.z, running: g.fuel.running })))) {
          watchingTv = null;
          showToast('📺 Mất điện — TV tắt.');
          syncHud();
        }
      }
    }
    // Đợt 15 — Sợ máu: vết thương MỚI trong frame này thì +15 panic
    // mỗi vết (so đếm trước/sau — lành vết không trừ). Ngoài khối
    // freezeTime: zombie vẫn cắn được khi đồng hồ đóng băng.
    if (med3d.wounds.length > prevWoundCount) {
      const newWounds = med3d.wounds.length - prevWoundCount;
      for (let i = 0; i < newWounds; i++) panicSave.panic = panicAfterWounded(panicSave.panic, state.traits.includes('hemophobic'));
      if (state.traits.includes('hemophobic')) showToast('😱 Sợ máu: bị thương — hoảng loạn +15!');
    }
    prevWoundCount = med3d.wounds.length;
    const curHr = Math.floor(state.gameMinutes / 60);
    // loop7-seasonal: đèn lồng Tết theo ngày/quận hiện tại (key-guard
    // nên gọi mỗi frame vẫn rẻ — chỉ rebuild khi đổi ngày/quận).
    if (state.day !== tetLanternsDay || state.zoneSlug !== tetLanternsZone) refreshTetLanterns();
    // S10d: tick ngày (luống/bẫy/thùng + roll bẫy khi tới gần) sống
    // trong worldSim3d.ts — gọi đúng thứ tự cũ.
    worldSim.tickFarmDays();
    worldSim.tickTrapDays();
    { const nearT = nearestTrap(3); if (nearT) worldSim.checkTrapOnApproach(nearT); }
    if (fishing) {
      if (Math.hypot(player.x - fishing.x, player.z - fishing.z) > 2.5) {
        fishing = null;
        showToast('🎣 Di chuyển nên mất cá rồi!');
        syncHud();
      } else if (Date.now() - fishing.startedAt >= fishing.waitMs) {
        resolveFishing3D(buildInteractCtx());
      }
    }
    // Đợt 16 — moodstats: rời khỏi TV quá 2,5m thì dừng xem (như
    // câu cá — theo mét thật, không theo phút game).
    if (watchingTv && Math.hypot(player.x - watchingTv.x, player.z - watchingTv.z) > MOODSTATS3D.tvLeaveDistM) {
      watchingTv = null;
      showToast('📺 Rời khỏi TV — dừng xem.');
      syncHud();
    }
    if (curHr !== prevHr) runHourlyTick(prevAbsMin, curHr);

    // Debug god mode: vitals are topped up every frame before the drains
    // below, so hunger/thirst/bleeding/fatigue can never kill — the
    // drains still run but food/water/hp are reset faster than they fall.
    if (debugFlags.god) {
      state.food = 100; state.water = 100; state.hp = state.maxHp;
      state.stamina = staminaMax(); state.bleeding = false; deep.fatigue = 0;
    }
    // loop2-content: Ăn ít đói chậm hơn 1/3 (0.24 -> 0.16); Hay đói vẫn 0.36.
    // Đợt 17 — calories: trait Béo đói nhanh ×1,15 / Gầy đói chậm ×0,9.
  const foodDrain = (state.traits.includes('hungry') ? 0.36 : state.traits.includes('light_eater') ? 0.16 : 0.24) * foodDrainMultForTraits(state.traits);
    const waterDrain = state.traits.includes('thirsty') ? 0.48 : 0.32;
    state.food = Math.max(0, state.food - dt * foodDrain);
    state.water = Math.max(0, state.water - dt * waterDrain);
    if (state.food === 0 || state.water === 0) state.hp = Math.max(0, state.hp - dt * 1.4);
    // Y tế sâu: chảy máu / lành / nhiễm trùng / Knox chạy theo PHÚT
    // GAME (dt*4 phút/giây) — không còn trừ máu phẳng 2.0/s như trước.
    if (advanceMedical(nowAbsMin() - prevAbsMin)) {
      triggerGameOver('☣️ Chết vì nhiễm Knox');
    }

    // Q8: campfiresHere() 1 lần/frame — tính 1 lần rồi dùng chung cho
    // nearHeat (ngay dưới) + vòng đốt lửa trại; giữa 2 điểm không có
    // gì thêm/bớt lửa trại, zone cũng không đổi trong frame. Các điểm
    // gọi ngoài animate (handler [E]/sự kiện) vẫn tính tươi như cũ.
    const campfiresNow = campfiresHere();
    const nearHeat = fxMgr.fires.some((f) => Math.hypot(f.x - player.x, f.z - player.z) < 12) || fxMgr.generators.some((g) => g.fuel.running && Math.hypot(g.x - player.x, g.z - player.z) < GENERATOR3D.powerRadius) || campfiresNow.some((f) => f.fuel > 0 && Math.hypot(f.x - player.x, f.z - player.z) < CAMPFIRE3D.warmRadius);
    // loop12-A3: đồ đang mặc giữ ấm cộng dồn °C vào nhiệt độ mục tiêu.
    const ds = tickDeepSurvival(deep, dt, state.day, nearHeat, sprintHeld(), clothingWarmBonusC(clothingWorn), gridOn(powerGrid, state.zoneSlug, state.day));
    if (ds.hpDelta !== 0) state.hp = Math.max(0, state.hp + ds.hpDelta);
    if (state.hp <= 0) triggerGameOver(state.bleeding ? 'Mất máu quá nhiều' : deep.poison > 0 ? 'Ngộ độc thực phẩm' : 'Kiệt sức');

    fxMgr.update(dt, elapsed, cam.targetX, cam.targetZ);
    // Generators burn fuel with the game clock (frozen time = no
    // burn): a dry one switches off and goes dark, a running one
    // growls every 30 game-minutes and pulls zombies in 40m.
    if (!state.dead) {
      fxMgr.updateGenerators(debugFlags.freezeTime ? 0 : (dt * 4 * timeSpeed) / 60, absGameMinutes(),
        (x, z) => combat.alert(x, z, GENERATOR3D.noiseRadius),
        () => showToast('⚡ Máy phát đã hết xăng và tắt! Châm Can xăng để chạy lại.'),
        (g) => showToast(`⚠️ Máy phát sắp hết xăng (còn ${Math.round(g.fuel.fuel)}%)!`),
      );
    }
    // S3: lửa chỉ đốt zombie sống trong bán kính — tra index thay vì
    // quét toàn mảng; giữ check `< f.radius` (query trả `<=`) nên tập
    // zombie trúng lửa giống hệt. Query trả snapshot nên damageZombie
    // giết zombie giữa chừng cũng không ảnh hưởng vòng lặp.
    for (const f of fxMgr.fires) {
      for (const id of zombieIndex.queryRadius(f.x, f.z, f.radius, fireQueryScratch)) {
        const zb = zombies[id];
        if (zb?.alive && Math.hypot(zb.x - f.x, zb.z - f.z) < f.radius) combat.damage(zb, 28 * dt, 0, 0);
      }
    }
    // Đợt 6-traps2: bẫy phòng thủ — hố gai dính zombie trong 1,5m
    // (15 máu + 25% kẹt 1 giờ, mòn 20%/lần, vỡ thì gỡ), rào điện
    // giật zombie trong 1,5m khi có điện (25 máu + choáng 3 giây,
    // tốn 1 xăng máy phát/lần). Tick sau vòng lửa, trước vòng
    // zombie để zombie bị giữ từ frame này được xử lý đúng. Bẫy
    // CHỈ chạm zombie — người/chó/mèo/gà không bao giờ dính.
    if (spikePits.length > 0 || electricFences.length > 0) {
      tickTrapsFrame({
        pits: () => spikePits,
        fences: () => electricFences,
        zone: () => state.zoneSlug,
        day: () => state.day,
        nowAbsMin: () => nowAbsMin(),
        nowMs: () => performance.now(),
        grid: () => powerGrid,
        generators: () => fxMgr.generators,
        queryZombies: (x, z, r, out) => zombieIndex.queryRadius(x, z, r, out),
        zombies: () => zombies,
        damageZombie: (i, dmg) => { const zb = zombies[i]; if (zb?.alive) combat.damage(zb, dmg, 0, 0); },
        removePit: (id) => {
          spikePits = spikePits.filter((p) => p.id !== id);
          trap2Version++;
          refreshTrap2Visuals();
        },
        onPitBroke: (pit) => {
          if (Math.hypot(pit.x - player.x, pit.z - player.z) < 30) showToast('🕳️ Hố gai đã vỡ vụn sau nhiều lần dính zombie!');
        },
        onGeneratorDry: () => showToast('⚡ Máy phát đã hết xăng và tắt! Châm Can xăng để chạy lại (hàng rào điện cũng tắt theo).'),
      });
    }
    // Campfires burn with the game clock (frozen time = no burn):
    // a dry one goes out, a lit one crackles every 30 game-minutes
    // at night and pulls zombies in 20m.
    if (!state.dead) {
      const hour = Math.floor(state.gameMinutes / 60) % 24;
      for (const f of campfiresNow) {
        if (burnCampfire3D(f, debugFlags.freezeTime ? 0 : (dt * 4 * timeSpeed) / 60)) showToast('🔥 Lửa trại đã tắt ngóm! Châm Can xăng hoặc Vải để nhóm lại.');
        if (campfireLowFuelDue3D(f)) showToast(`⚠️ Lửa trại sắp tắt (còn ~${campfireHoursLeft3D(f).toFixed(1)} giờ)!`);
        if (campfireNoiseDue3D(f, absGameMinutes(), hour)) combat.alert(f.x, f.z, CAMPFIRE3D.noiseRadius);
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

    // Flicker burning-house flames + drifting smoke (visuals only,
    // fire3d — scale gốc theo độ cháy nằm trong baseScale).
    for (const v of houseFireVisuals) {
      const pulse = 0.9 + Math.sin(elapsed * 11 + v.fire.bIdx * 1.7) * 0.12;
      v.flame.scale.set(
        v.baseScale * pulse,
        v.baseScale * pulse * (0.92 + Math.sin(elapsed * 15 + v.fire.bIdx) * 0.08),
        v.baseScale * pulse,
      );
      v.light.intensity = (v.fire.stage === 'burning' ? 2.4 : 0.7) * pulse;
      v.smoke.position.x = Math.sin(elapsed * 0.8 + v.fire.bIdx) * 0.6;
    }

    // S10d: tick thế giới sống (NPC/thú/trực thăng + trickle thú +
    // trực thăng kéo zombie + tick co-op) sống trong worldSim3d.ts.
    worldSim.tickFrame(dt, elapsed);

    // Danh tiếng: NPC Thân thiết xả đạn cứu khi người chơi bị ≥3
    // zombie vây trong 10m (cooldown 1 giờ game, lưu save).
    // Quyết định thuần ở barter3d (shouldRepRescue); ở đây chỉ
    // bắn + tracer + toast, dùng combat.damage có sẵn.
    {
      const rescuer = shouldRepRescue(
        npcBarter.map((bs, i) => ({ trust: bs.trust, recruited: worldMgr.npcs[i]?.recruited ?? false })),
        zombieIndex.queryRadius(player.x, player.z, REP3D.rescueRadius, repRescueScratch).length,
        nowAbsMin(), lastRepRescueAbsMin);
      if (rescuer >= 0) {
        const zb = nearestLiveZombieWithin(REP3D.rescueRadius);
        const n = worldMgr.npcs[rescuer];
        if (zb && n) {
          lastRepRescueAbsMin = nowAbsMin();
          spawnTracer(n.x, n.z, zb.x, zb.z);
          combat.damage(zb, REP3D.rescueDamage, 0, 0);
          showToast(`🔫 ${n.name} xả đạn yểm trợ bạn! (Danh tiếng Thân thiết)`);
        }
      }
    }

    // Driving OR walking
    if (drivingVehicle) {
      // Pillar A1: lên xe tự đứng dậy khỏi lén lút.
      if (sneaking) { sneaking = false; syncHud(); }
      // loop6-bicycle-speedo: joystick cảm ứng cũng lái được xe — trước
      // đây nhánh lái chỉ đọc `keys` nên trên điện thoại lên xe rồi đẩy
      // joystick cũng không đạp/chạy được (tốc độ kẹt 0, đồng hồ xe đạp
      // luôn 0 km/h). Đẩy joystick lên = tiến (touchMoveZ âm như phím
      // W), sang phải = rẽ phải; phím (nếu có) thắng joystick.
      const keyAccel = (heldUp() ? 1 : 0) - (heldDown() ? 1 : 0);
      const keySteer = (heldLeft() ? 1 : 0) - (heldRight() ? 1 : 0);
      const touchAccel = touchMoveZ < -0.25 ? 1 : touchMoveZ > 0.25 ? -1 : 0;
      const touchSteer = touchMoveX < -0.25 ? 1 : touchMoveX > 0.25 ? -1 : 0;
      const accel = keyAccel !== 0 ? keyAccel : touchAccel;
      const steer = keySteer !== 0 ? keySteer : touchSteer;
      // loop2-vehicles: tốc độ tối đa giảm theo động cơ / lốp / thân xe.
      // Đợt 46 dstruckdrive — xe tải chậm hơn xe con: baseMax 16 (20 ×
      // 22/28 theo bảng 2D truck topSpeed 22 vs sedan 28), gia tốc 16
      // (24 × 4/6 theo bảng 2D truck accel 4 vs sedan 6).
      const baseMax = drivingVehicle.kind === 'motorbike' ? 24 : drivingVehicle.kind === 'truck' ? 16 : 20;
      const driveAccel = drivingVehicle.kind === 'truck' ? 16 : 24;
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
          state.stamina = Math.min(staminaMax(), state.stamina + dt * 11 * coldStaminaMult * soreRegenMult());
        }
      } else if (drivingVehicle.engineOff) {
        // Động cơ chết máy giữa đường: xe trôi dần, bấm W để nổ máy
        // lại (tốn 5 ắc-quy); ắc-quy cạn thì phải xuống thay.
        // feat-carparts: phanh kém thì xe khó dừng (giảm tốc trôi
        // ×0,4 ở phanh 0%).
        drivingVehicle.speed *= Math.max(0, 1 - 3.2 * brakeFactor(drivingVehicle) * dt);
        if (accel > 0) {
          if (startEngine(drivingVehicle)) showToast(`🔑 Nổ máy lại (Ắc-quy còn ${Math.round(drivingVehicle.battery)}%)`);
          else showToast('🔋 Ắc-quy cạn — không nổ máy lại được! Xuống xe [V] để thay ắc-quy.');
        }
      } else if (!deadVeh && drivingVehicle.fuel > 0 && accel !== 0) {
        drivingVehicle.speed = Math.max(-8, Math.min(maxSpd, drivingVehicle.speed + accel * driveAccel * dt));
        drivingVehicle.fuel = Math.max(0, drivingVehicle.fuel - Math.abs(accel) * (state.occupation === 'mechanic' ? 0.7 : 1.3) * dt);
        // UI đợt 8 — toastlog: hết xăng giữa đường báo nghiêm trọng 1 lần
        // (đổ xăng lại thì carFuelEmptyWarned reset trong syncHud).
        if (drivingVehicle.fuel <= 0 && !carFuelEmptyWarned) {
          carFuelEmptyWarned = true;
          showToast(`⛽ Hết xăng giữa đường! Xuống xe [V] đổ Can xăng hoặc đẩy bộ về.`, 'critical');
        }
        // Lốp mòn theo quãng đường + phanh mòn nhẹ (0,5/km) +
        // ắc-quy sạc lại dần khi đang chạy.
        const distM = Math.abs(drivingVehicle.speed) * dt;
        wearTiresByDistance(drivingVehicle, distM);
        wearBrakesByDistance(drivingVehicle, distM);
        if (Math.abs(drivingVehicle.speed) > 1) rechargeBattery(drivingVehicle, dt);
        // Động cơ yếu (< 30) có tỉ lệ chết máy ngẫu nhiên khi chạy.
        if (stallRoll(drivingVehicle.engine, dt)) {
          drivingVehicle.engineOff = true;
          showToast('💥 Động cơ chết máy! Bấm [W] để nổ máy lại (tốn 5 Ắc-quy).');
        }
      } else drivingVehicle.speed *= Math.max(0, 1 - 3.2 * brakeFactor(drivingVehicle) * dt);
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
          combat.damage(zb, 85, Math.sin(drivingVehicle.yaw) * 2, Math.cos(drivingVehicle.yaw) * 2); playHitThud();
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
      // UI đợt 6 — đồng hồ xe cập nhật mỗi khung hình, không qua
      // syncHud (throttle 0,3s): tốc độ đổi liên tục, đợi throttle
      // thì đồng hồ giật từng nấc 0,3s, lúc fps thấp còn kẹt số cũ
      // cả giây; renderCarDash có sig-cache nên gọi mỗi frame vẫn rẻ.
      // Truyền dt để đồng hồ xe đạp đo theo thời gian SIM.
      renderCarDash(dt);
    } else {
      raycaster.setFromCamera(mouseNdc, camera);
      if (raycaster.ray.intersectPlane(groundPlane, aimPoint)) {
        aimRing.position.set(aimPoint.x, 0.24, aimPoint.z);
        if (camMode === 'follow') player.yaw = Math.atan2(aimPoint.x - player.x, aimPoint.z - player.z);
      }
      let mx = touchMoveX, mz = touchMoveZ;
      if (heldUp()) mz -= 1;
      if (heldDown()) mz += 1;
      if (heldLeft()) mx -= 1;
      if (heldRight()) mx += 1;
      const sprinting = (sprintHeld() || touchRunHeld) && state.stamina > 4 && (mx !== 0 || mz !== 0);
      // Pillar A1: Shift chạy thì tự đứng dậy khỏi lén lút.
      if (sprinting && sneaking) { sneaking = false; showToast('🚶 Đứng dậy chạy!'); syncHud(); }
      if (sprinting) state.stamina = Math.max(0, state.stamina - dt * (state.traits.includes('runner') ? 11 : 17));
      else state.stamina = Math.min(staminaMax(), state.stamina + dt * 11 * coldStaminaMult * soreRegenMult());
      // Đợt 17 — calories: đốt calo theo phút game (cơ bản theo cân
      // nặng + chạy nước rút +10 kcal/phút), chốt sổ cuối ngày khi
      // đổi ngày.
      if (!debugFlags.freezeTime) {
        calorieSave = tickCaloriesPerMin(calorieSave, clockDt, state.day, sprinting);
      }
      if (mx !== 0 || mz !== 0) {
        const len = Math.hypot(mx, mz); mx /= len; mz /= len;
        const sinT = Math.sin(cam.theta), cosT = Math.cos(cam.theta);
        const wx = mx * cosT + mz * sinT, wz = -mx * sinT + mz * cosT;
        // Pillar A1: tốc lén ×0.56 (đi 7.8 → 4.37 m/s).
        // UI đợt 9 — overload: túi nặng thì chậm thêm (tỉ lệ
        // túi/trần hiệu dụng: >= 80% chậm 10%, >= 100% chậm 25%).
        const spd = moveSpeed3d({ sneaking, sprinting, runnerTrait: state.traits.includes('runner'), weightRatio: totalWeight() / state.maxWeight }) * soreSpeedMult() * weightSpeedMult(calorieSave.weightKg);
        const [nx, nz] = moveAxisSeparated(player.x, player.z, wx, wz, spd * dt, (tx, tz) => isPlayerBlocked(currentMap!, tx, tz));
        player.x = nx; player.z = nz;
      }
      // Đợt 16 — XP di chuyển sống thật (movexp3d.ts): lén gần zombie
      // mà không bị phát hiện → Lén lút; chạy sprint → Chạy nhanh;
      // đi/lén êm không gây tiếng động → Bước nhẹ. Chỉ tính khi thật
      // sự di chuyển (mx/mz ≠ 0); zombie gần nhất qua index.
      if (mx !== 0 || mz !== 0) {
        const zb = nearestLiveZombieWithin(MOVEXP3D.nearRadiusM);
        const zbD = zb ? Math.hypot(zb.x - player.x, zb.z - player.z) : Infinity;
        for (const g of tickMoveXp(moveXpState, dt, { moving: true, sneaking, sprinting, nearestZombieDistM: zbD, night: timeMode === 'night' })) {
          addXp(g.key, g.amt);
        }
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
      interiorMgr.setActiveBuilding(currentMap, inB >= 0 ? inB : null, 0, state.zoneSlug);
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

    // Đợt 3 loop3-survivor: đổi ngày -> điểm hẹn mới / hết hạn.
    refreshSurvivorVisual();

    // Đợt 4 — chợ phiên: đổi ngày -> tuần mới (kho restock) / ngày
    // cuối tuần mới (mở cửa); refreshMarketVisual tự roll tuần.
    refreshMarketVisual();

    // loop9-escape: đổi ngày / đổi bước -> vòng điểm hẹn theo quận
    // hiện tại (chỉ hiện khi ready/wait ở Ga Hà Nội).
    refreshEscapeVisual();

    // Context prompt — S4: 1 lần resolve qua registry
    // (interactPrompt), CÙNG thứ tự với tryInteractE. Chuỗi
    // prompt cũ (~170 dòng: nearTrader..nearV) đã xóa —
    // prompt và handler không còn 2 chuỗi riêng nữa
    // (bẫy quen thuộc: prompt nói 1 đằng, [E] làm 1 nẻo).
    // Prompt của từng entry sống trong module feature của nó
    // (đăng ký ở registerAllInteracts); resolve tính mới mỗi
    // frame nên không còn cache prompt để stale như trước.
    // UI đợt 5 — prompt [E] ẩn khi modal đang mở (sim vẫn chạy sau
    // modal nên prompt tính mới mỗi frame; [E] đã bị chặn khi modal
    // mở nên hiện prompt lúc đó chỉ gây nhiễu).
    const promptText = anyModalOpen() ? '' : interactPrompt(buildInteractCtx());
    promptEl.style.display = promptText ? 'block' : 'none';
    if (promptText) promptEl.textContent = promptText;

    // Zombies AI — nghe / điều tra / đập cửa / bầy đàn (zombieAi3d.ts).
    // Di chuyển + trạng thái do module quyết; cắn/sát thương vẫn ở dưới.
    // Đóng băng zombie cũng đóng băng di cư bầy (tickHerds trong guard).
    if (!debugFlags.freezeZombies) zombieAi.tickHerds(dt);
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
    // S10c: frame sim zombie — hằng số theo frame (đêm/bão/lén/lái
    // xe), chỉ slot i đổi theo từng zombie; dựng 1 lần trước vòng.
    const stepFrame: ZombieStepFrame = {
      dt, frameNo: aiFrameNo, frozen: debugFlags.freezeZombies,
      night: timeMode === 'night', bleeding: state.bleeding,
      sneaking, inVehicle: !!drivingVehicle,
      // loop7-siege: bão thì zombie nghe bước chân giảm một nửa.
      hearingMult: stormWillHappen(state.day) ? STORM3D.hearingMult : 1,
      world: zombieStepWorld,
    };
    for (let i = 0; i < MAX_ZOMBIES; i++) {
      const zb = zombies[i];
      if (!zb) {
        // Slot trống: giấu 1 lần rồi các frame sau bỏ qua.
        if (zombieSlotState[i] !== ZSLOT_HIDDEN) {
          hideZombieSlot(i);
          // Đợt 37 dsanimal — giấu luôn billboard DS của slot này.
          if (dsZombieMeshes) hideDsZombieInstance(dsZombieMeshes, i);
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
            // Đợt 37 dsanimal — giấu luôn billboard DS của slot này.
            if (dsZombieMeshes) hideDsZombieInstance(dsZombieMeshes, i);
            zombieSlotState[i] = ZSLOT_HIDDEN;
            zombieMatricesDirty = true;
          }
          continue;
        }
        // Xác nằm: thân + đầu + tay nằm ngang cạnh nhau. Tư thế tĩnh
        // (x/z/phase/scale không đổi sau khi chết) nên chỉ ghi 1 lần.
        if (zombieSlotState[i] !== ZSLOT_CORPSE) {
          // Đợt 37 dsanimal — xác zombie giữ mesh 3D cũ (không có art
          // xác 2D): giấu billboard DS của slot này rồi ghi xác 3D.
          // Đợt 39: có art xác rồi — cờ bật thì xác slot vẽ bằng
          // billboard xác zombie 2D (mesh riêng theo slot, khỏi hộp
          // 3D); cờ tắt → 3 phần 3D cũ. Blob shadow giữ nguyên qua
          // setZombieShadow (check herostand pin 3 chỗ ghi bóng).
          if (dsZombieMeshes) hideDsZombieInstance(dsZombieMeshes, i);
          if (dsZombieSlotCorpseMesh) {
            setDsAnimalInstance(dsZombieSlotCorpseMesh, i, 'zombieCorpse', zb.x, zb.z, 0, 0.65 * zb.scale);
            dsZombieSlotCorpseMesh.instanceMatrix.needsUpdate = true;
          } else {
            setZombiePart(zombieBodyMesh, i, zb.x, 0.22, zb.z, Math.PI / 2, zb.phase, 0, zb.scale);
            setZombiePart(zombieHeadMesh, i, zb.x + Math.sin(zb.phase) * 0.9, 0.22, zb.z + Math.cos(zb.phase) * 0.9, Math.PI / 2, zb.phase, 0, zb.scale);
            setZombiePart(zombieArmsMesh, i, zb.x - Math.sin(zb.phase) * 0.9, 0.22, zb.z - Math.cos(zb.phase) * 0.9, Math.PI / 2, zb.phase, 0, zb.scale);
            zombieHeadMesh.setColorAt(i, Z_DEAD);
            zombieBodyMesh.setColorAt(i, Z_DEAD);
            zombieArmsMesh.setColorAt(i, Z_DEAD);
          }
          // Đợt 21 herostand: blob shadow dưới xác nằm (ghi 1 lần như xác).
          setZombieShadow(i, zb.x, zb.z, zb.scale);
          zombieHeadMesh.setColorAt(ZOMBIE_SHADOW_OFFSET + i, Z_SHADOW);
          zombieSlotState[i] = ZSLOT_CORPSE;
          zombieMatricesDirty = true;
          zombieColorsDirty = true;
        }
        continue;
      }
      // S10c: sim step (decay + tier + AI + separation) sống trong
      // zombieSim3d.ts — trả tier/distSq/events cho render + cổng
      // cắn + dispatch event dưới đây.
      // Đợt 6-traps2: zombie bị kẹt chân (hố gai) hoặc choáng (rào
      // điện) thì đứng yên — step với frozen frame (decay hitFlash
      // / atkCd vẫn chạy, stepped=false nên không di chuyển và
      // không cắn được).
      const held = isZombieHeld(zb, nowAbsMin(), performance.now());
      const r = zombieSim.stepOne(i, zb, held ? { ...stepFrame, frozen: true } : stepFrame);
      for (const ev of r.events) handleZombieAiEvent(ev);
      // Debug god mode: zombies never damage the player.
      // loop3-bite-wall: chỉ cắn khi đường zombie→người chơi sạch —
      // tường/cửa đóng/vách ngăn chặn cắn xuyên (vanilla: zombie phải
      // đập vỡ cửa mà vào mới cắn được). Cửa mở/vỡ thì lối đi sạch.
      // PILLAR A4: zombie tầng trệt KHÔNG cắn được người tầng trên —
      // mọi zombie đều ở tầng trệt, cắn chỉ tính khi cùng tầng.
      if (!debugFlags.freezeZombies && r.stepped && !debugFlags.god && !drivingVehicle && playerFloor === 0 && r.distSq < (1.2 * zb.scale) * (1.2 * zb.scale) && zb.atkCd <= 0
        && !segmentCrossesBlocked(zb.x, zb.z, player.x, player.z, (x, z) => isBiteBlocked(currentMap!, x, z))) {
        zb.atkCd = 1.1;
        // S10b: bite roll (vết thương + Knox + giáp đỡ theo vùng +
        // mất máu) sống trong combat3d.ts — cổng cắn ở lại đây.
        combat.resolveBite(zb);
      }
      // S3: đồng bộ index sau khi zombie di chuyển (kể cả knockback
      // từ damageZombie hay khi bị đóng băng — update no-op nếu cùng ô).
      zombieIndex.update(i, zb.x, zb.z);
      // Pillar A1: zombie 3 phần (đầu + thân khom + 2 tay giơ về
      // phía trước) — 3 InstancedMesh, 3 draw call, tối đa 256 con,
      // màu theo kind như cũ; nhún/lắc theo bước (phase).
      // S9: tier 2 xa hơn 150m thì giấu mesh (ngoài tầm camera) —
      // vẫn là entity (AI 1 lần/giây), chỉ không render.
      if (r.tier === 2 && r.distSq > RENDER_HIDE_DIST_SQ) {
        // O1b: giấu 1 lần rồi bỏ qua; lại gần thì nhánh else ghi lại.
        if (zombieSlotState[i] !== ZSLOT_HIDDEN) {
          hideZombieSlot(i);
          // Đợt 37 dsanimal — giấu luôn billboard DS của slot này.
          if (dsZombieMeshes) hideDsZombieInstance(dsZombieMeshes, i);
          zombieSlotState[i] = ZSLOT_HIDDEN;
          zombieMatricesDirty = true;
        }
      } else {
        const yaw = Math.atan2(zb.vx, zb.vz);
        const bob = Math.abs(Math.sin((debugFlags.freezeZombies ? 0 : elapsed * 5) + zb.phase)) * 0.12;
        const stepSwing = Math.sin((debugFlags.freezeZombies ? 0 : elapsed * 5) + zb.phase) * 0.1;
        const fwdX = Math.sin(yaw), fwdZ = Math.cos(yaw);
        if (DSANIMAL_ENABLED && dsZombieMeshes) {
          // Đợt 38 — zombie sống vẽ bằng billboard 2D, 4 HƯỚNG: texture
          // theo góc giữa hướng zombie đối mặt (yaw từ vận tốc) và
          // hướng tới camera — zombie tiến về mình thì thấy mặt trước,
          // đi ngang qua thì thấy profile, quay lưng thì thấy lưng
          // (hết "trượt ngang" như billboard 1 hướng đợt 37). Cập nhật
          // mỗi frame nên đổi hướng là đổi texture ngay. Flash trắng
          // khi trúng đòn (hitFlash>0) qua instanceColor, như mesh 3D.
          if (zombieSlotState[i] !== ZSLOT_DS) {
            hideZombieSlot(i);
          }
          const dir = dsZombieDirFor(yaw, zb.x, zb.z, camera.position.x, camera.position.z);
          setDsZombieInstance(dsZombieMeshes, i, dir, zb.x, zb.z, bob, 1.8 * zb.scale);
          const flashing = zb.hitFlash > 0 ? 1 : 0;
          if (dsZombieFlash[i] !== flashing) {
            dsZombieFlash[i] = flashing;
            setDsZombieFlash(dsZombieMeshes, i, flashing === 1);
          }
          setZombieShadow(i, zb.x, zb.z, zb.scale);
          zombieHeadMesh.setColorAt(ZOMBIE_SHADOW_OFFSET + i, Z_SHADOW);
          zombieSlotState[i] = ZSLOT_DS;
          zombieMatricesDirty = true;
          zombieColorsDirty = true;
        } else {
          // Đợt 21 herostand: đầu giữ màu kind (da zombie), thân + tay
          // mặc màu áo riêng theo zb.phase — zombie không còn toàn xanh.
          const col = zb.hitFlash > 0 ? Z_FLASH : Z_COLORS[zb.kind];
          const shirtCol = zb.hitFlash > 0 ? Z_FLASH : Z_SHIRTS[Math.abs(Math.floor(zb.phase)) % Z_SHIRTS.length];
          // Thân khom về trước (nghiêng 0.22 rad) + nhún theo bước.
          setZombiePart(zombieBodyMesh, i, zb.x, (0.78 * zb.scale) + bob, zb.z, 0.22, yaw, 0, zb.scale);
          // Đầu hơi chúi về trước theo thân.
          setZombiePart(zombieHeadMesh, i, zb.x + fwdX * 0.14 * zb.scale, (1.42 * zb.scale) + bob, zb.z + fwdZ * 0.14 * zb.scale, 0.35, yaw, 0, zb.scale);
          // 2 tay giơ thẳng về phía trước, lắc nhẹ theo bước.
          setZombiePart(zombieArmsMesh, i, zb.x + fwdX * 0.48 * zb.scale, (1.02 * zb.scale) + bob * 0.5 + stepSwing * 0.3, zb.z + fwdZ * 0.48 * zb.scale, 0, yaw, 0, zb.scale);
          zombieHeadMesh.setColorAt(i, col);
          zombieBodyMesh.setColorAt(i, shirtCol);
          zombieArmsMesh.setColorAt(i, shirtCol);
          // Blob shadow dưới chân, cập nhật mỗi frame theo zombie.
          setZombieShadow(i, zb.x, zb.z, zb.scale);
          zombieHeadMesh.setColorAt(ZOMBIE_SHADOW_OFFSET + i, Z_SHADOW);
          zombieSlotState[i] = ZSLOT_VISIBLE;
          zombieMatricesDirty = true;
          zombieColorsDirty = true;
        }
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
    // Đợt 37 dsanimal — matrix billboard zombie đổi mỗi frame khi zombie
    // di chuyển (không theo cờ dirty O1b của mesh 3D): upload luôn khi
    // cờ bật (256 instance × 4 mesh hướng, prototype chấp nhận được).
    if (dsZombieMeshes) for (const m of Object.values(dsZombieMeshes)) m.instanceMatrix.needsUpdate = true;
    // Đợt 42 dscar — billboard xe lái được (di chuyển + đổi hướng theo
    // camera) + xe đỗ gần camera, cập nhật mỗi frame.
    // Đợt 43 dsmotorbike — billboard xe máy lái được, cập nhật mỗi frame.
    // Đợt 46 dstruckdrive — billboard xe tải lái được, cập nhật mỗi frame.
    // Đợt 48 dsbicycle — billboard xe đạp lái được, cập nhật mỗi frame.
    refreshDsCars();
    refreshDsMotorbikes();
    refreshDsTrucks();
    refreshDsBicycles();
    refreshDcChar();
    refreshDsParkedCars(false);
    refreshDsParkedBikes(false);
    refreshDsParkedTrucks(false);

    // S9: meta-population tick 1 lần/giây (dematerialize xa,
    // materialize gần, đánh dấu cell vừa thấy) — không chạy khi
    // đóng băng zombie (test gọi zombieSim.tickPop() trực tiếp).
    if (aiFrameNo % 60 === 0 && !debugFlags.freezeZombies) zombieSim.tickPop();

    // loop10-dog: chó đi theo / lang thang / bỏ chạy + sủa báo zombie
    // + zombie cắn chó (chạy sau vòng zombie để alertZombies của
    // tiếng sủa tính trên vị trí zombie mới nhất).
    worldSim.tickDogs(dt, elapsed);
    worldSim.tickCats(dt, elapsed);
    worldSim.tickChickens(dt, elapsed);
  } else {
    // Not playing (dead, paused, or back at the menu): the prompt is
    // only refreshed inside the gate above, so hide it here or it
    // freezes on its last text — e.g. the door prompt stuck on the
    // main menu after dying next to an open door.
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
    // Trạm xăng: dấu ⛽ cho trạm xăng quận hiện tại (POI kind 'fuel'
    // trong map — cùng cơ chế projectDots như chấm NPC/thương nhân).
    const fuelSources = currentMap ? fuelStationsForZone(currentMap).map((s) => ({ x: s.x, z: s.z, alive: true })) : [];
    const fuelDots = projectDots(fuelSources, MAX_FUEL_DOTS, camera, w, h);
    for (let i = 0; i < MAX_FUEL_DOTS; i++) {
      const el = fuelDotEls[i];
      const d = fuelDots[i];
      if (!d.visible) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${d.sx.toFixed(0)}px`;
      el.style.top = `${d.sy.toFixed(0)}px`;
    }
    // Đợt 3 loop3-survivor: dấu tím cho điểm hẹn đổi đồ của nhóm
    // (chỉ khi điểm hẹn đang mở hôm nay ở quận hiện tại —
    // survivorAnchor đã null khi hết hạn / đổi xong / quận khác).
    const survivorSources = survivorAnchor ? [{ x: survivorAnchor.x, z: survivorAnchor.z, alive: true }] : [];
    const survivorDots = projectDots(survivorSources, MAX_SURVIVOR_DOTS, camera, w, h);
    for (let i = 0; i < MAX_SURVIVOR_DOTS; i++) {
      const el = survivorDotEls[i];
      const d = survivorDots[i];
      if (!d.visible) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${d.sx.toFixed(0)}px`;
      el.style.top = `${d.sy.toFixed(0)}px`;
    }
    // Đợt 4 — chợ phiên: dấu 🛒 cho điểm chợ (marketAnchor chỉ non-null
    // khi chợ đang mở ở Phố Cổ — refreshMarketVisual đặt lại).
    refreshMarketVisual();
    const marketSources = marketAnchor ? [{ x: marketAnchor.x, z: marketAnchor.z, alive: true }] : [];
    const marketDots = projectDots(marketSources, MAX_MARKET_DOTS, camera, w, h);
    for (let i = 0; i < MAX_MARKET_DOTS; i++) {
      const el = marketDotEls[i];
      const d = marketDots[i];
      if (!d.visible) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${d.sx.toFixed(0)}px`;
      el.style.top = `${d.sy.toFixed(0)}px`;
    }
    // Đợt 5 — chợ đen: dấu 🌑 cho điểm chợ đen (blackMarketAnchor chỉ
    // non-null khi chợ đang mở ở Ga Hà Nội — refreshBlackMarketVisual
    // đặt lại).
    refreshBlackMarketVisual();
    const blackMarketSources = blackMarketAnchor ? [{ x: blackMarketAnchor.x, z: blackMarketAnchor.z, alive: true }] : [];
    const blackMarketDots = projectDots(blackMarketSources, MAX_BLACKMARKET_DOTS, camera, w, h);
    for (let i = 0; i < MAX_BLACKMARKET_DOTS; i++) {
      const el = blackMarketDotEls[i];
      const d = blackMarketDots[i];
      if (!d.visible) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${d.sx.toFixed(0)}px`;
      el.style.top = `${d.sy.toFixed(0)}px`;
    }
    // Đợt 19 — dấu POI: poisForMap chọn tối đa cap/kind từ map
    // quận hiện tại (map y -> world z như fuelStationsForZone);
    // icon + tên lấy từ def kind, title để hover thấy tên POI.
    const poiSources = currentMap ? poisForMap(currentMap.pois) : [];
    const poiDots = projectDots(poiSources.map((p) => ({ x: p.x, z: p.z, alive: true })), MAX_POI_DOTS, camera, w, h);
    for (let i = 0; i < MAX_POI_DOTS; i++) {
      const el = poiDotEls[i];
      const d = poiDots[i];
      const p = poiSources[i];
      if (!d.visible || !p) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${d.sx.toFixed(0)}px`;
      el.style.top = `${d.sy.toFixed(0)}px`;
      el.textContent = p.icon;
      el.title = p.name;
    }
    // Đợt 6 — map marks: chấm marker do người chơi đặt — chỉ quận
    // hiện tại (marksInZone3D), chấm tròn màu theo loại + emoji ở
    // giữa, tên hiện khi zoom gần (cam.dist ≤ labelZoomDist) để
    // map xa không rối chữ. Tính lại mỗi frame như các chấm khác.
    const zoneMarks = marksInZone3D(mapMarks, state.zoneSlug);
    const markSources = zoneMarks.map((m) => ({ x: m.x, z: m.z, alive: true }));
    const markDots = projectDots(markSources, MAX_MARK_DOTS, camera, w, h);
    for (let i = 0; i < MAX_MARK_DOTS; i++) {
      const el = markDotEls[i];
      const lb = markLabelEls[i];
      const d = markDots[i];
      const m = zoneMarks[i];
      if (!d.visible || !m) {
        if (el.style.display !== 'none') el.style.display = 'none';
        if (lb.style.display !== 'none') lb.style.display = 'none';
        continue;
      }
      el.style.display = 'block';
      el.style.left = `${d.sx.toFixed(0)}px`;
      el.style.top = `${d.sy.toFixed(0)}px`;
      el.style.background = MAPMARK_KINDS[m.kind].color;
      el.textContent = MAPMARK_KINDS[m.kind].icon;
      if (cam.dist <= MAPMARK3D.labelZoomDist) {
        lb.style.display = 'block';
        lb.style.left = `${d.sx.toFixed(0)}px`;
        lb.style.top = `${(d.sy - 12).toFixed(0)}px`;
        lb.textContent = m.name;
      } else if (lb.style.display !== 'none') lb.style.display = 'none';
    }
    dotsShown = true;
    // UI đợt 3 — legend + nút zoom chỉ hiện ở map mode (cùng điều
    // kiện với chấm dots: map mở, còn sống, không modal mở), ẩn khi
    // đóng map/chết/mở modal. Chỉ ghi style khi trạng thái đổi.
    if (!mapOverlayShown) {
      if (mapLegendEl) mapLegendEl.style.display = 'block';
      if (mapZoomEl) mapZoomEl.style.display = 'flex';
      mapOverlayShown = true;
      syncTouchClusterForMap();
    }
  } else if (dotsShown) {
    for (const el of zombieDotEls) el.style.display = 'none';
    for (const el of crateDotEls) el.style.display = 'none';
    for (const el of npcDotEls) el.style.display = 'none';
    for (const el of traderDotEls) el.style.display = 'none';
    for (const el of fuelDotEls) el.style.display = 'none';
    for (const el of survivorDotEls) el.style.display = 'none';
    for (const el of marketDotEls) el.style.display = 'none';
    for (const el of blackMarketDotEls) el.style.display = 'none';
    for (const el of poiDotEls) el.style.display = 'none';
    for (const el of markDotEls) el.style.display = 'none';
    for (const el of markLabelEls) el.style.display = 'none';
    if (mapOverlayShown) {
      if (mapLegendEl) mapLegendEl.style.display = 'none';
      if (mapZoomEl) mapZoomEl.style.display = 'none';
      mapOverlayShown = false;
      syncTouchClusterForMap();
    }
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

// --- Debug (?debug=1) — dời sang debug3d.ts (S11) -------------------------
// Panel + helper debug sống trong Debug3D; main3d chỉ giữ wiring (host)
// + đọc cờ qua debugFlags ở animate/hourly tick/cổng cắn.
const debugHost: DebugHost = {
  state,
  player,
  playerGroup,
  cam,
  get currentMap() { return currentMap; },
  get gamePhase() { return gamePhase; },
  get drivingVehicle() { return drivingVehicle; },
  set drivingVehicle(v) { drivingVehicle = v; },
  get campfires() { return campfires; },
  get zombies() { return zombies; },
  zombieIndex,
  get zombieIndexLen() { return zombieIndexLen; },
  set zombieIndexLen(n) { zombieIndexLen = n; },
  zombieAi,
  interiorMgr,
  worldSim,
  get cityResult() { return cityResult; },
  get streetAcc() { return streetAcc; },
  set streetAcc(n) { streetAcc = n; },
  items: ITEMS,
  maxZombies: MAX_ZOMBIES,
  zoneName: (slug) => ZONES[SLUG_TO_ZONE[slug] ?? 'hoang_cau'].name,
  powerGridOn: (zone, day) => gridOn(powerGrid, zone, day),
  loadZone,
  applySkyLighting,
  advanceMedical,
  nowAbsMin,
  syncHud,
  showToast,
  triggerGameOver,
  runHourlyTick,
  refreshCampfireVisuals,
  refreshStreetLabel,
  /** Đợt 31 treefire (debug): đốt cây gần người chơi nhất (false khi
   *  không có cây / cây đã cháy) — nút debug 🔥 để kiểm mắt lửa 2D. */
  igniteNearestTree: () => {
    if (gamePhase !== 'playing' || !currentMap) return false;
    const near = nearestTree(cityResult?.trees ?? [], player.x, player.z);
    if (!near) return false;
    const f = tryIgniteTree(treeFires, state.zoneSlug, near.x, near.z, state.day, nowAbsMin());
    if (!f) return false;
    refreshTreeFireVisuals();
    return true;
  },
  nearbyBuildingIds,
  isPlayerBlocked,
  addItem,
  countItem,
  totalWeight,
  minutesToNextBroadcastSlot,
};
const debug = new Debug3D(debugHost);



// --- Autotest (?debug=1&autotest=...) — dời sang autotest3d.ts (S11) ------
// Driver test sống trong Autotest3D (nhận `sim` + host); main3d chỉ giữ
// wiring + gọi runAutotest ở boot khi có param.
const autotestHost: AutotestHost = {
  debug,
  state,
  get playerFloor() { return playerFloor; },
  set playerFloor(n) { playerFloor = n; },
  get gamePhase() { return gamePhase; },
  get drivingVehicle() { return drivingVehicle; },
  get sneaking() { return sneaking; },
  set sneaking(v) { sneaking = v; },
  /** UI đợt 6 — nút cảm ứng CHẠY đang giữ (autotest `mobilerun` đọc). */
  get touchRunHeld() { return touchRunHeld; },
  /** UI đợt 5 — tốc độ thời gian (autotest `timespeed` đọc/ghi). */
  get timeSpeed() { return timeSpeed; },
  set timeSpeed(v) { timeSpeed = clampTimeSpeed(v); },
  get zoneLoading() { return zoneLoading; },
  set zoneLoading(v) { zoneLoading = v; },
  get campfires() { return campfires; },
  /** Đợt 16 streetlife — test hook: tick thế giới sống 1 lần với dt
   *  cho trước (đúng hàm worldSim.tickFrame mà animate gọi mỗi
   *  frame, gồm update NPC/thú/trực thăng + trickle + co-op). Để
   *  autotest `streetlife` lái tuần tra NPC bằng giây game mà không
   *  phải đợi frame render — dưới SwiftShader chậm, dt bị clamp
   *  0.05s/frame nên 15 giây thật chỉ ~2–4 giây game, NPC chưa kịp
   *  hết đợt chờ đã FAIL oan. */
  tickWorldFrame: (dt: number) => { worldSim.tickFrame(dt, clock.elapsedTime); },
  /** Lửa lan (fire3d, test hook): bén lửa cho nhà bIdx ở quận hiện
   *  tại (false khi nhà không có / đã cháy), đọc trạng thái + độ
   *  cháy của nhà (autotest `fire` kiểm end-to-end). */
  igniteHouseFire: (bIdx) => {
    if (!currentMap || !currentMap.buildings[bIdx]) return false;
    const f = tryIgniteHouse(houseFires, state.zoneSlug, bIdx, buildingFloorCount3D(currentMap.buildings[bIdx]), state.day, nowAbsMin());
    if (!f) return false;
    refreshHouseFireVisuals();
    return true;
  },
  houseFireStage: (bIdx) => findHouseFire(houseFires, state.zoneSlug, bIdx)?.stage ?? 'none',
  houseFireIntensity: (bIdx) => findHouseFire(houseFires, state.zoneSlug, bIdx)?.intensity ?? 0,
  /** Đợt 31 treefire (lightningfire3d, test hook): bén lửa cho cây
   *  tại (x, z) ở quận hiện tại (false khi cây đã cháy), đọc số cây
   *  đang cháy (autotest `treefire` kiểm end-to-end). */
  igniteTreeFire: (x: number, z: number) => {
    const f = tryIgniteTree(treeFires, state.zoneSlug, x, z, state.day, nowAbsMin());
    if (!f) return false;
    refreshTreeFireVisuals();
    return true;
  },
  treeFireCount: () => treeFires.filter((f) => f.zone === state.zoneSlug).length,
  /** Đợt 15 — băng đạn (reload3d, test hook): đặt đạn trong băng +
   *  trạng thái kẹt cho súng (false khi súng không có băng đạn /
   *  không trong túi), đọc trạng thái băng (autotest `reload`,
   *  `xpfb`, `trmeta` dùng để đặt trạng thái xác định). Đợt 17 —
   *  jamsignal: thêm `condition?` (mặc định 100) để test đặt độ bền
   *  xác định cho hậu tố "Độ bền" trên HUD/tooltip. */
  setGunMag: (gunId: string, ammo: number, jammed: boolean, condition?: number): boolean => {
    const def = ITEMS[gunId];
    if (!def?.magSize || countItem(gunId) <= 0) return false;
    gunMags[gunId] = { ammo: Math.max(0, Math.min(def.magSize, Math.floor(ammo))), jammed: !!jammed, condition: condition === undefined ? 100 : Math.max(0, Math.min(100, condition)) };
    syncHud();
    return true;
  },
  getGunMag: (gunId: string): GunMagState | null => gunMags[gunId] ? { ...gunMags[gunId] } : null,
  get corpses() { return corpses; },
  get lootedContainers() { return lootedContainers; },
  get containerLootCache() { return containerLootCache; },
  get supplyDrops() { return supplyDrops; },
  get trader() { return trader; },
  set trader(v) { trader = v; },
  get traderVisualKey() { return traderVisualKey; },
  /** Đợt 4 — chợ phiên (market3d, test hook): kho + nhiệm vụ theo
   *  tuần + anchor điểm chợ (autotest `market` kiểm end-to-end). */
  get market() { return market; },
  set market(v) { market = v; },
  get marketAnchor() { return marketAnchor; },
  /** Đợt 5 — chợ đen (blackmarket3d, test hook): kho theo đêm +
   *  đêm đã chặn đường + anchor điểm chợ (autotest `blackmarket`
   *  kiểm end-to-end). */
  get blackmarket() { return blackmarket; },
  set blackmarket(v) { blackmarket = v; },
  get blackMarketAnchor() { return blackMarketAnchor; },
  get npcBarter() { return npcBarter; },
  get placedGenerators() { return placedGenerators; },
  clearedShardsLive,
  get houseAlarms() { return houseAlarms; },
  zombieDoorNear,
  zombieDoorPos,
  zombieWallTarget,
  floorYNow,
  hudIndoor,
  get traderAnchor() { return traderAnchor; },
  get questAnchor() { return questAnchor; },
  get escapeAnchor() { return escapeAnchor; },
  get zombiePop() { return zombiePop; },
  get lastSaveStats() { return lastSaveStats; },
  /** UI đợt 10 — lần ghi save gần nhất có lỗi không. */
  get lastSaveFailed() { return lastSaveFailed; },
  get selectedOcc() { return selectedOcc; },
  set selectedOcc(v) { selectedOcc = v; },
  get selectedDiff() { return selectedDiff; },
  set selectedDiff(v) { selectedDiff = v; },
  selectedTraits,
  get selectedAppearance() { return selectedAppearance; },
  set selectedAppearance(v) { selectedAppearance = v; },
  /** charlook: ngoại hình hiện tại + màu vật liệu rig thật + vũ khí
   *  đeo lưng (test hook — màu đọc từ vật liệu THREE thật, không
   *  phải state; mesh lưng đếm từ nhóm playerBackWeapon thật). */
  appearance: () => appearance,
  setAppearance: (a: Appearance) => { appearance = a; applyAppearance(); },
  appearanceColors: () => ({ skin: playerBaseMats.skin.color.getHex(), hair: playerBaseMats.hair.color.getHex(), shirt: playerBaseMats.shirt.color.getHex(), pants: playerBaseMats.pants.color.getHex() }),
  backWeaponId: () => backWeaponIdNow(),
  backWeaponMeshCount: () => playerBackWeapon.children.length,
  /** UI đợt 9 — ambience: trạng thái engine nhạc/ambient (test hook). */
  ambience: () => ambienceState(),
  keys,
  get med3d() { return med3d; },
  get deep() { return deep; },
  /** Trạng thái cảm lạnh/sốt (đợt 6-herbal: autotest `herbal` kiểm trà hạ sốt). */
  cold: () => coldState,
  /** Đợt 15 — panic (test hook): state hoảng loạn thật + hệ số sát
   *  thương thật qua combat host (cận chiến gồm cả hệ sức mạnh nên
   *  autotest so tỉ lệ, không so số tuyệt đối) + tỉ lệ ác mộng lúc
   *  đi ngủ qua đúng ngữ cảnh sleep dùng (nightmareCtxNow). */
  panic: () => panicSave,
  panicMults: () => ({ melee: combatHost.getMeleeMult(), aim: combatHost.getPanicAimMult() }),
  /** Đợt 16 — tích lũy XP di chuyển theo phiên (test hook cho autotest
   *  `skillsplit`): đọc acc để kiểm nối dây animate → tickMoveXp mà
   *  không cần chờ đủ 1 chunk 10 giây sim — máy chậm/fps thấp thì
   *  10s sim cần hàng trăm giây tường (dt cap 0,05/frame), còn acc
   *  tăng 0,05 mỗi frame đủ điều kiện nên vài frame đã chứng minh
   *  được nối dây; số XP/chunk (+5/+5/+3) đã pin ở
   *  check_skillsplit3d.mjs qua tickMoveXp thuần. */
  moveXpAcc: () => ({ sneaking: moveXpState.sneak, sprinting: moveXpState.sprint, lightfooted: moveXpState.light }),
  nightmareChance: () => nightmareChance3D(nightmareCtxNow()),
  /** Đợt 16 — moodstats (test hook): 3 chỉ số cảm xúc thật + hệ số
   *  phạt thật qua các hàm thuần (XP/hồi máu theo Buồn bã, bắn theo
   *  Stress). */
  moodstats: () => moodSave,
  moodMults: () => ({ xp: unhappyXpMult(moodSave.unhappy), heal: unhappyHealMult(moodSave.unhappy), aim: stressAimMult(moodSave.stress) }),
  /** Đợt 17 — calories (test hook): cân nặng + calo hôm nay thật +
   *  4 hệ số phạt thật (chạy/thể lực/cận chiến/hồi máu). */
  calories: () => calorieSave,
  calorieMults: () => ({ speed: weightSpeedMult(calorieSave.weightKg), stamina: weightStaminaMult(calorieSave.weightKg), strength: weightStrengthMult(calorieSave.weightKg), heal: weightHealMult(calorieSave.weightKg) }),
  /** Đợt 16 — moodstats TV (test hook): TV gần nhất + phiên xem
   *  đang chạy (để autotest `moodstats` kiểm [E] xem TV thật). */
  nearestTv: () => findNearestTv(),
  watchingTv: () => watchingTv,
  /** Đợt 27 — tvtest (test hook): đồ nhỏ loot được gần nhất trong tầm
   *  (để autotest `moodstats`/`modalfilter` assert tiền điều kiện
   *  không có đồ cướp [E] trước khi bấm E xem TV; chỉ lộ hàm
   *  findNearestInteriorProp đã có sẵn, không đổi logic game). */
  nearestProp: () => findNearestInteriorProp(),
  get clothingWorn() { return clothingWorn; },
  get aiFrameNo() { return aiFrameNo; },
  get timeMode() { return timeMode; },
  get cityResult() { return cityResult; },
  cam,
  scene,
  renderer,
  playerGroup,
  playerRig,
  zombieHeadMesh,
  zombieBodyMesh,
  zombieArmsMesh,
  bloodMesh,
  spawnBlood,
  modalVehicle,
  modalLoot,
  modalBarter,
  modalCraft,
  modalCook,
  modalDog,
  modalCat,
  modalChicken,
  modalCoop,
  modalMark,
  modalMarkList,
  modalHealth,
  /** UI đợt 1 — health panel: mở [H] qua đúng render thật. */
  openHealthModal,
  /** UI đợt 4 — nhật ký nhiệm vụ [J] (questlog3d, test hook): modal +
   *  mở modal qua đúng render thật + setter 4 state để autotest
   *  `questlog` đặt kịch bản xác định (ngày 10 thứ 7, chợ mở). */
  modalQuest,
  openQuestModal: () => toggleModal(modalQuest, renderQuestModal),
  /** UI đợt 8 — toastlog (test hook): bắn toast qua đúng showToast thật
   *  + đọc/xóa nhật ký + dọn toast đang hiện (cô lập giữa các test). */
  showToast: (msg, level) => showToast(msg, level),
  toastLogEntries: () => [...toastLog],
  clearToastLog: () => { toastLog = []; },
  clearToasts: () => { toastWrap.replaceChildren(); toastEls = []; },
  /** UI đợt 10 — onboarding theo ngữ cảnh (onboard3d, test hook): đọc/
   *  reset cờ hint đã hiện + bắn/kiểm tra gợi ý qua đúng hàm thật. */
  onboardHints: () => [...hintsShown],
  resetOnboardHints: () => { hintsShown = []; },
  showOnboardHint: (id) => showOnboardHint(id),
  checkOnboardHints: (force) => checkOnboardHints(force),
  setQuestState: (s) => { quest = s; },
  quest: () => quest,
  setEscapeState: (s) => { escape = s; },
  setSurvivorState: (s) => { survivor = s; },
  setMarketState: (s) => { market = s; },
  modalTrader,
  get mapMarks() { return mapMarks; },
  get targetMarkId() { return targetMarkId; },
  set targetMarkId(v) { targetMarkId = v; },
  openMarkModalAt,
  cycleMarkTarget,
  refreshCompass,
  markDotsShown,
  promptEl,
  toastWrap,
  moodlesEl,
  petChipsEl,
  hudSave,
  hudWeapon,
  hudCompass,
  get barterSelNpc() { return barterSelNpc; },
  set barterSelNpc(v) { barterSelNpc = v; },
  get barterSelPlayer() { return barterSelPlayer; },
  set barterSelPlayer(v) { barterSelPlayer = v; },
  items: ITEMS,
  maxZombies: MAX_ZOMBIES,
  saveKey: SAVE_KEY,
  autosave: AUTOSAVE3D,
  fxMgr,
  vehicleMgr,
  zombieAi,
  worldSim,
  /** UI đợt 13 — autotest `coopmodal` stub coopMgr.connect để bắt mã. */
  coopMgr,
  get activeLootTarget() { return activeLootTarget; },
  tradeBuy,
  tradePay,
  tryInteractE,
  syncHud: () => syncHud(),
  saveGame,
  loadZone,
  startNewCharacterRun,
  enterPlayingPhase,
  closeAllModals,
  openLootModal,
  toggleModal,
  toggleMapOverview,
  get camMode() { return camMode; },
  toggleSneak,
  toggleClothing,
  toggleVehicle,
  useInventoryItem,
  addItem,
  removeItem,
  countItem,
  totalWeight,
  getEquippedId: () => state.equippedId,
  setEquippedId: (id) => { state.equippedId = id; },
  // UI đợt 5 — hotbar [1–5] (test hook cho autotest `hotbar`).
  hotbar: () => hotbar,
  setHotbar: (s) => { hotbar = s; lastHotbarSig = ''; renderHotbar(); },
  assignHotbarSlot,
  useHotbarSlot,
  openInventoryModal,
  modalInv,
  placeCampfire,
  refreshCampfireVisuals,
  refreshPlayerClothing,
  refreshTraderVisual,
  refreshQuestVisual,
  refreshMarketVisual,
  refreshBlackMarketVisual,
  renderCraftModal,
  renderCookModal,
  updatePlayerRig,
  applySkyLighting,
  nowAbsMin,
  triggerGameOver,
  // UI đợt 8 — màn thắng + thời gian chơi thực (test hook autotest `replay`).
  triggerWin,
  getPlaytimeSec,
  setPlaytimeSec,
  readSave,
  // UI đợt 6 — nhiều ô save + màn Load (test hook cho autotest `saveload`).
  get currentSaveSlot() { return currentSaveSlot; },
  set currentSaveSlot(v) { currentSaveSlot = clampSaveSlot(v); },
  saveKeyForSlot,
  readSaveSlot,
  listSaveSlotMetas,
  mostRecentSaveSlot,
  deleteSaveSlot,
  continueFromSlot,
  openLoadScreen,
  closeLoadScreen,
  renderLoadScreen,
  refreshMenuContinue,
  requestStartNewCharacter,
  modalConfirm,
  screenLoad,
  menuContinueBtn,
  autosaveTick,
  autosaveOnTabHidden,
  dropSupplyCrate,
  maybeTriggerHouseAlarm,
  powerGridOn: (zone, day) => gridOn(powerGrid, zone, day),
  doBarterTrade,
  executeTraderTrade,
  repairClothing,
  isOnForageGround,
  isPlayerBlocked,
  isZombieBlocked,
  nearbyBuildingIds,
  findNearestIndoorContainer,
  buildInteractCtx,
  barterValueOf,
};
const autotest = new Autotest3D(sim, autotestHost);

if (DEBUG_MODE) debug.debugBuildPanel();
// loop-autotest: ?debug=1&autotest=<tên|all> — tự chơi mới rồi chạy kịch bản kiểm.
if (DEBUG_MODE) {
  const atParam = new URLSearchParams(window.location.search).get('autotest');
  if (atParam !== null) setTimeout(() => { void autotest.runAutotest(atParam); }, 800);
}

// --- Boot: load Hồ Hoàng Cầu 3D backdrop behind Main Menu -------------------
// A v3 (or corrupt) save is discarded here, never loaded — the player
// starts fresh from the 3D launch, with the same notice wording as 2D.
// UI đợt 6 — dọn cả save hỏng ở ô 2/3 (ô 1 giữ hàm cũ; gọi riêng
// từng ô, không dùng || — || sẽ short-circuit khi ô 2 hỏng và
// bỏ sót ô 3).
const badSaveDiscarded = discardBadSave();
const badSaveDiscardedSlot2 = discardBadSaveSlot(2);
const badSaveDiscardedSlot3 = discardBadSaveSlot(3);
refreshMenuContinue();
if (badSaveDiscarded || badSaveDiscardedSlot2 || badSaveDiscardedSlot3) showToast('Lưu cũ không tương thích với bản này nên đã xóa — chơi mới nhé.');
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
