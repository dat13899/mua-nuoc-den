import Phaser from 'phaser';
import type { GameMap, MapBuilding } from '../mapData';
import { SURVIVAL, barFrac, clockLabel, clockParts, darknessAt, isNight } from '../survival';
import {
  BARE_HANDS,
  CONTAINER_NAME,
  ITEM_DEFS,
  Inventory,
  POLICE_LOOT,
  SCHOOL_LOOT,
  WORKSHOP_LOOT, // GĐ14: welding gear in workshops
  effectiveWarmth,
  isBroken,
  itemDef,
  makeItem,
  rollLoot,
  wearPerHit,
  type ContainerType,
  type ItemInstance,
} from '../items';
import {
  computeDoor,
  distToBoundary,
  distToDoorOpening,
  DOOR_REACH,
  generateInterior,
  isFurnitureBlocked,
  isInteriorWallBlocked,
  moveAxisSeparated,
  pointInDoorPassage,
  type DoorInfo,
  type Furniture,
  type Interior,
} from '../interior';
import {
  BARRICADE,
  BUILD_TIME_SEC,
  DISMANTLE_PLANKS,
  DISMANTLE_TIME_AXE_SEC,
  DISMANTLE_TIME_SEC,
  FURNITURE_NAME,
  RECIPES,
  SLEEP,
  addMetalPlate, // GĐ14
  addPlank,
  applyDoorDamage,
  canBuildAt,
  canCraft,
  canSleep,
  consumeIngredients,
  countOfDef,
  dismantleYield,
  freshBarricade,
  grantResult,
  hasTool,
  isMagazineLocked, // GĐ71
  recipeById,
  removeDefs,
  removeMetalPlate, // GĐ14
  removePlank,
  sleepWakeAt,
  type BarricadeState,
  type BuildKind,
  type Recipe,
} from '../crafting';
// GĐ5: cooking / freshness / farming / fishing / foraging
import {
  COOK_RECIPES,
  CROP_IDS,
  CROPS,
  CROP_FOOD,
  FARM,
  FISHING,
  FORAGE,
  canDigAt,
  cookRecipeById,
  digWormsRoll,
  eatValues,
  forageRoll,
  freshPlot,
  freshnessOf,
  freshnessState,
  growthStage,
  growthMult,
  harvestYield,
  isGoodFishingHour,
  isMature,
  plotKey,
  plotLabel,
  rollCatch,
  tickPlot,
  type CropId,
  type Plot,
  type PlotWorld,
} from '../food';
import {
  PX_PER_M,
  distToSegment,
  mulberry32,
  pointInPoly,
  polyBBox,
  polyCentroid,
  screenToWorld,
  worldToScreen,
} from '../iso';
// GĐ70: rod wear per catch, XP by fish size, size adjective for the
// catch notice (the fishing model itself lives in food.ts).
import { FISHING_XP_BY_SIZE, sizeAdjective, wearRod } from '../fishing';
// GĐ74: live rabbits — flee/wander step, spawn picker, butcher yield
// (pure; the scene owns the rabbit list + drawing + timed action).
// GĐ75: live deer — same step, deer spec (see animals.ts).
// GĐ78: live fawns — same step, fawn spec + mother anchor (see animals.ts).
import {
  DEER_BUTCHER_TIME_SEC,
  DEER_CARCASS_CAP,
  DEER_HP,
  DEER_OPEN_GRASS_RADIUS,
  DEER_RESPAWN_INTERVAL_SEC,
  DEER_RESPAWN_MIN_PLAYER_DIST,
  DEER_SPAWN_MIN_PLAYER_DIST,
  FAWN_BUTCHER_TIME_SEC,
  FAWN_CARCASS_CAP,
  FAWN_FOLLOW_RADIUS,
  FAWN_HP,
  FAWN_RESPAWN_INTERVAL_SEC,
  FAWN_RESPAWN_MIN_PLAYER_DIST,
  FAWN_SPAWN_MIN_PLAYER_DIST,
  FAWN_SPAWN_RING_MAX,
  FAWN_SPAWN_RING_MIN,
  HERD_RADIUS,
  HERD_SPAWN_RING_MAX,
  HERD_SPAWN_RING_MIN,
  RABBIT_BUTCHER_TIME_SEC,
  RABBIT_CARCASS_CAP,
  RABBIT_COUNT_PER_ZONE,
  RABBIT_HP,
  RABBIT_RESPAWN_INTERVAL_SEC,
  RABBIT_RESPAWN_MIN_PLAYER_DIST,
  butcherDeerYield,
  butcherFawnYield,
  butcherRabbitYield,
  deerThreat,
  fawnThreat,
  findButcherKnife,
  isAnimalNightHour,
  pickFawnNearDoe,
  pickHerdComposition,
  pickRabbitSpawn,
  tickDeer,
  tickFawn,
  tickRabbit,
  type Deer,
  type DeerCarcass,
  type Fawn,
  type FawnCarcass,
  type HerdAlarm,
  type Rabbit,
  type RabbitCarcass,
} from '../animals';
// GĐ76: blood trail of a wounded animal — drops on the ground
// where it fled, bleed-out for severe wounds (pure; the scene owns
// the drop list + drawing, like the GĐ25 blood decals).
import {
  bleedHp,
  dropAlpha,
  dropRadiusM,
  isSeverelyWounded,
  isWounded,
  stepBloodTrail,
  sweepBloodTrail,
  type BloodDrop,
} from '../bloodtrail';
// PIXELLAB TRIAL: sprite swap for the code-drawn ninja (see ninjapix.ts)
import {
  NINJA_ORIGIN_X,
  NINJA_ORIGIN_Y,
  NINJA_SCALE,
  NINJA_SHEETS,
  USE_PIXELLAB_NINJA,
  ninjaDirIndex,
  ninjaFrameCol,
  ninjaFrameIndex,
  slashArcAngleRad,
  type NinjaAnim,
} from '../ninjapix';
import {
  canHear,
  canSee,
  canSmell,
  driftTowards,
  buildRoadIndex,
  buildRingIndex,
  sampleRoadPoint,
  sampleRingPoint,
  inSightCone,
  insideAnyWater,
  nearestRoadPoint,
  nextHordeTarget,
  pickHordeCenters,
  pickRespawnPoint,
  respawnBatch,
  rollZombieType,
  segmentBlockedByPolys,
  segmentBlockedByWalls,
  sightRangeOf,
  hordeCenterCandidates,
  NOISE_RADIUS,
  POP,
  ZOMBIE_TYPES,
  type HordeCandidate,
  type NoiseKind,
  type RingIndex,
  type RoadIndex,
  type ZombieType,
} from '../zombies';
// GĐ16 (1/3): real-street blocks + population — zombie/loot allocation
// by block (densityAt / spawnAcceptProb retired: the block quotas ARE
// the density model now; the pure grid functions stay exported from
// zombies.ts and are still covered by check_phase3).
import { allocateBlockZombies, blockAt, blockLootMult, BLOCK_LIST } from '../blocks';
// GĐ17: windows, curtains, smashed glass & multi-story stairwells / sheet ropes
import {
  WINDOW_REACH,
  WINDOW_BARRICADE_MAX,
  addWindowPlank,
  clearWindowGlass,
  climbWindowDestination,
  computeBuildingWindows,
  distToWindowOpening,
  freshWindowState,
  hangWindowCurtain,
  removeWindowPlank,
  smashWindow,
  toggleWindowCurtain,
  tryOpenWindow,
  windowBlocksSight,
  windowCanClimb,
  windowClimbCutChance,
  windowKey,
  type WindowDef,
  type WindowState,
} from '../windows';
import {
  buildingFloorCount,
  canClimbSheetRope,
  computeStairwell,
  createSheetRope,
  isEntityVisibleOnFloor,
  nearStairwell,
  nextFloorAfterStairs,
  type SheetRope,
  type Stairwell,
} from '../floors';
// GĐ18: 360° vision (no cone since fix-vision-night), fog of war & dynamic night lighting
import {
  canPlayerSeePoint,
  castVisionPolygon,
  collectDynamicLights,
  darknessAfterLights,
  effectiveVisionRange,
  markExploredAround,
  type DynamicLight,
  type OccluderSeg,
  type SoundRipple,
} from '../vision';
// GĐ19: Hanoi 1993 two-wheelers & Hoàng Cầu landmarks
import {
  BIKE_TYPES,
  bikeCanRide,
  bikeCorners,
  bikeFuelForDistance,
  bikeNoiseRadius,
  bikeTopSpeed,
  checkTwoWheelFall,
  spawnHanoiBikes,
  type BikeState,
} from '../twowheel';
import {
  classifyHanoiLandmarks,
  landmarkLootTable,
  type HanoiLandmark,
} from '../landmarks';
// GĐ20: paper world map annotations, survivor safehouses & shared-world legacy respawn
import {
  MAP_MARKER_COLOR,
  MAP_MARKER_LABEL,
  MAP_MARKER_SYMBOL,
  addMapNote,
  mapPixelToWorld,
  removeNearestMapNote,
  worldToMapPixel,
  type MapMarkerIcon,
  type MapNote,
} from '../worldmap';
import {
  SAFEHOUSE_LOOT,
  pickSafehouses,
  revealNextSafehouse,
  type Safehouse,
} from '../safehouse';
import {
  buildLegacyWorldFromRun,
  deleteLegacyWorld,
  readLegacyWorld,
  writeLegacyWorld,
  type LegacyWorldState,
  type LegacyZombie,
} from '../legacy';
// GĐ21: 8-dir deterministic pixel sprite sheets & sprite pooling
import {
  BIKE_SHEET,
  SPRITE8_CELL,
  SPRITE8_ORIGIN_X,
  SPRITE8_ORIGIN_Y,
  SPRITE8_SCALE,
  USE_PIXEL_SPRITES,
  WEAPON_HAND_SHEET,
  ZOMBIE_SHEETS,
  bikeSpriteFrame,
  computePoolCap,
  weaponOverlayFrame,
  zombieSpriteCol,
  zombieSpriteDirRow,
  zombieSpriteFrame,
} from '../sprites8';
// GĐ22: graphics quality presets, WebGL lightmap atmosphere, sun shadows & vignette
import {
  loadGraphicsSettings,
  graphicsPreset,
  type GraphicsSettings,
  type GraphicsPreset,
} from '../graphicsSettings';
import {
  ambientAtmosphere,
  sunShadowOffset,
  flickerFactor,
  vignetteParams,
} from '../lighting';
// GĐ23: procedural ground grain textures, animated lake ripples & Hanoi 1993 architecture
import {
  SURFACE_TILE_SIZE,
  buildingArchSpec,
  tilePixelDelta,
  waterShimmerAlpha,
} from '../textures';
// GĐ24: Hanoi 1993 survivor, 4 car types (8 dirs), 4 Hanoi trees & corpses
import {
  CAR_SHEET,
  CORPSE_SHEET,
  SURVIVOR_SHEET,
  TREE_SHEET,
  USE_WORLD_SPRITES,
  carSpriteFrame,
  corpseSpriteFrame,
  survivorFrameIndex,
  treeVariantCol,
  treeWindSwayRad,
} from '../worldSprites';
// GĐ25: combat blood decals, gun/glass/hit VFX & ambient embers/smoke
import {
  spawnAmbientParticle,
  spawnBloodBurst,
  spawnGlassBurst,
  spawnGunVfx,
  tickVfxParticles,
  type BloodDecal,
  type VfxParticle,
} from '../vfx';
// GĐ26: item icon badges, Zomboid Moodles & desktop quick hotbar
import { itemIconSpec } from '../itemIcons';
// GĐ54: Boredom & Unhappiness — the two B42 mental moodles (pure logic
// in moodles.ts; the scene only wires the tick, the stimulus/eating
// hooks, the timed-action slowdown and save).
import {
  computeMoodles,
  freshMoodState,
  moodFromSave,
  noteEaten,
  noteStimulus,
  noteWashedBlood,
  stimulusForTimedKind,
  stressLevel,
  stressMeleeMult,
  tickMood,
  unhappyTimedMult,
  unhappinessLevel,
  type MoodState,
} from '../moodles';
// GĐ27: clipped lakes/river, bridges, crosswalks, Hanoi 1993 streetscape & landmark signs
import {
  buildHanoiMapDetails,
  visualBuildingHeight,
  type HanoiMapDetailCache,
  type HanoiStreetProp,
} from '../mapDetails';
// GĐ28–GĐ31: mobile auto-aim/zoom, Zomboid combat & zombie windows, meta events/milestones & sceneHelpers
import { initialZoomForDevice, pickAutoAimTarget } from '../mobileUx';
import {
  isBehindZombie,
  shoveOutcome,
  stompDamage,
  weaponCombatProfile,
  zombieAttackWindow,
} from '../combat';
import {
  SURVIVAL_MILESTONES,
  evaluateMilestones,
  rollMetaEvent,
} from '../metaEvents';
import { contextMenuLabel, findNearestWithin, formatMilestoneBadge } from '../sceneHelpers';
// FLOAT PROMPT: nhãn tương tác nổi ngay cạnh vật (xem src/floatprompt.ts)
import {
  DOOR_MENU_ACTION_LABEL,
  FLOAT_PROMPT_DY_PRIMARY,
  FLOAT_PROMPT_DY_SECONDARY,
  FLOAT_PROMPT_MAX,
  doorMenuActions,
  floatPromptSlots,
  floatPromptText,
  nearestPointOnPolys,
  placeFloatPrompt,
  pointInPromptRect,
  promptHitRect,
} from '../floatprompt';
import type { FloatPromptBlocker } from '../floatprompt';
// GĐ32–GĐ34: Hanoi 1993 NPCs & barter, Escape from Hanoi campaign/challenges, Paper-Doll & zombie roles
import {
  NPC_ROLE_LABEL,
  decideNpcAi,
  spawnHanoiNpcs,
  type NpcState,
} from '../npcs';
import {
  CHALLENGE_MODES,
  RADIO_REPAIR_PARTS,
  addExtractionIntel,
  extractionObjectiveText,
  initExtractionState,
  victoryRank,
  type ChallengeModeId,
  type ExtractionState,
} from '../campaign';
import {
  ZOMBIE_ROLES,
  pickZombieRoleAt,
  resolvePaperDoll,
  type ZombieRole,
} from '../paperDoll';
// GĐ35–GĐ36: Multi-Zone Hanoi OSM expansion & 2–4 player Co-op multiplayer
import {
  ZONES,
  findZonePortals,
  parseManifest,
  portalAt,
  zoneStateKey,
  type ZoneId,
  type ZoneManifest,
  type ZonePortal,
} from '../zones';
import { CoopClient, makeBrowserCoopSocket } from '../netClient';
import { QUICK_CHATS, type QuickChatId } from '../netProtocol';
// GĐ37–GĐ40: Big Update — Living Colony, Hanoi Typhoon & Floods, 1972 Bunkers & Knox Serum, Red Alert Siege & Special Infected
import {
  COLONY_JOB_LABEL,
  DEFENSE_TRAP_DEFS,
  assignNpcJob,
  claimBuildingAsSafehouse,
  freshColonyState,
  getNpcJob,
  isInsideColonySafeZone,
  nextColonyJob,
  placeDefenseTrap,
  stepDefenseTraps,
  tickColonyHourly,
  type ColonyState,
  type DefenseTrapKind,
} from '../colony';
import {
  TYPHOON_PHASE_LABEL,
  bikeStallInFlood,
  floodSpeedMult,
  initTyphoonState,
  tickTyphoon,
  waterDepthAt,
  type TyphoonState,
} from '../typhoon';
import {
  applyKnoxSerum,
  linkedSewerExit,
  nearestBunker,
  spawnHanoiBunkers,
  type WartimeBunker,
} from '../bunkers';
import {
  SPECIAL_INFECTED_DEFS,
  damageAgainstSpecial,
  freshSiegeState,
  isSiegeNight,
  rollSpecialInfected,
  siegeNumberForDay,
  siegeWaveBudget,
  spawnToxicCloud,
  tickGasClouds,
  type SiegeState,
  type SpecialInfectedKind,
} from '../siege';
// GĐ41–GĐ43: Zomboid 2.5D Architecture/AO, Raycasted FOV Shadow Shroud & 2:1 Iso Sprite Atlases
import {
  buildingZomboidDetail,
  roadCurbStyle,
  zomboidInteriorFloorSpec,
} from '../zomboidTextures';
import {
  buildClippedLightBeam,
  buildFovShadowQuads,
  buildShadowRingQuads,
  fovShroudAlpha,
  wetAsphaltSheenAlpha,
  type ShadowQuad,
} from '../zomboidLighting';
import {
  FURNITURE_SHEET,
  PROPS_SHEET,
  USE_ZOMBOID_ATLAS,
  builtAtlasFrame,
  furnitureAtlasFrame,
  propAtlasFrame,
} from '../zomboidSprites';
// GĐ44: 60 FPS Chunked Painted Terrain & Per-Building Painted Texture Cache (Real Zomboid Art)
import { TerrainChunkManager, ZOMBOID_MAT_TEXTURES } from '../terrainChunks';
import { BuildingTextureCache } from '../buildingCache';
// GĐ13: corpse loot — dead zombies leave lootable bodies
import {
  CORPSE_KEY_RADIUS,
  CORPSE_LOOT_REACH,
  corpseTitle,
  rollCorpseLoot,
  sweepCorpses,
  type Corpse,
} from '../corpses';
// GĐ9: vehicles — cars, driving, fuel, hotwiring, mechanics, trunks
import {
  CAR_TYPES,
  VEHICLES,
  bodyRepairAmount,
  carCorners,
  carTopSpeed,
  carWrecked,
  distToCarRect,
  driveStep,
  engineRepairAmount,
  findExitSpot,
  fuelForDistance,
  hotwireChance,
  mechanicsTimeMult,
  pointInCar,
  runOverBodyDamage,
  runOverDamage,
  spawnCars,
  trunkCapacity,
  trunkWeight,
  type CarState,
  type CarType,
  type DriveInput,
} from '../vehicles';
// GĐ57: per-part car condition — battery / tire tread / brakes
import {
  CARPARTS,
  applyBatterySelfDischarge,
  applyDriveWear,
  applyRunOverWear,
  batteryChargePerSec,
  batteryStartFailChance,
  canReplaceBrakes,
  canSwapBattery,
  migrateCarParts,
} from '../carparts';
// GĐ72: car windows — glass HP, player smash, zombie window attacks
import {
  CAR_WINDOW_RAIN_LEAK,
  CAR_WINDOW_SMASH_NOISE_M,
  CAR_WINDOW_SMASH_TIME_SEC,
  breakCarWindow,
  damageCarWindow,
  migrateCarWindow,
  rollSmashCut,
  smashCutPart,
  windowBroken,
} from '../carwindows';
// GĐ83: xe rỉ theo Erosion — rust settles per parked day, body
// repairs clear it, rust tints sprite cars / patches code-drawn cars
import {
  applyBodyRepairRust,
  applyRustDays,
  migrateCarRust,
  rustLabel,
  rustPatchAlpha,
  rustPatchCount,
  rustPatchSpots,
  rustTintFor,
  RUST_COLOR,
} from '../carrust';
// GĐ73: fit a new car window — strip a pane off a wrecked / dead /
// beaten-up car, install it into a car with smashed glass (B42:
// screwdriver + Mechanics 3 both ways)
import {
  WINDOW_INSTALL_MECHANICS,
  WINDOW_REMOVE_MECHANICS,
  WINDOW_WORK_TIME_SEC,
  canInstallWindow,
  canRemoveWindow,
  installWindow,
  isWindowDonor,
  removeWindow,
} from '../windowrepair';
// GĐ8: weather / seasons / body temperature / power / water / generator / radio / TV
import {
  COLLECTOR,
  GENERATOR,
  RADIO,
  SEASON_NAME,
  SEASON_PARAMS,
  TV_XP,
  WEATHER,
  WEATHER_NAME,
  ambientTemp,
  bodyStatus,
  bodyTempTarget,
  collectorGainPerHour,
  dateOfDay,
  forecastText,
  genDayWeather,
  isPowerOn,
  isWaterOn,
  nextTvShow,
  rollShutoffs,
  seasonOf,
  tickBodyTemp,
  tickWetness,
  tvShowAt,
  weatherAt,
  type Season,
  type WeatherKind,
  type WeatherSeg,
} from '../weather';
// GĐ12: helicopter event — schedule, flight, noise, rotor sound
import {
  HELI,
  createFlight,
  deserializeFlight,
  eventStartMin,
  nextEventAfter,
  rollEventDay,
  rollFlightParams,
  rotorLevel,
  serializeFlight,
  updateFlight,
  type HeliFlightState,
} from '../helicopter';
// GĐ13: house burglar alarms — seeded flags, trigger, tick, save shape
import {
  ALARM,
  alarmHearLevel,
  alarmShouldTrigger,
  alarmTick,
  deserializeAlarms,
  freshAlarmState,
  isHouseAlarmed,
  serializeAlarms,
  type AlarmState,
} from '../alarms';
// GĐ14: electrical — hotwire by either skill, generator wear/repair,
// motion sensors. Pure logic in electrical.ts; the scene only wires it
// to input / timed actions / save.
import {
  ELECTRICAL,
  electricalTimeMult,
  genCondition,
  genRepairAmount,
  genWearAfter,
  scanMotionSensors,
  type MotionSensor,
} from '../electrical';
// GĐ6: wounds / first aid / Knox infection / pain / food poisoning
import {
  MED,
  addFoodPoisoning,
  addFoodSickness,
  addSoreness,
  addWound,
  applyBandage,
  applyPoultice, // GĐ71
  damageMult,
  disinfect,
  disinfectWithAlcohol,
  freshMedical,
  isBleeding,
  isFoodPoisoned,
  knoxDeathDue,
  regenPerTick,
  removeBandage,
  rollHitWound,
  sanitizeMedical,
  speedMult,
  splint,
  statusLines,
  stitch,
  takeAntibiotics,
  takeLemongrass,
  takePainkillers,
  tickMedical,
  woundLabel,
  worstOpenWound,
  worstStitchableWound,
  worstUndisinfectedWound,
  worstUnsplintedFracture,
  type MedicalState,
} from '../medical';
// GĐ61: food-poisoning meter (B42 Sick ladder) — constants + legacy
// migration helper; the meter itself lives in medical.ts.
import { FP, foodSicknessFromLegacy, sicknessLabel } from '../foodpoison';
// GĐ7: skills / occupations / traits / character creation / panic / sneaking
import {
  MAX_SKILL_LEVEL,
  PANIC,
  SKILL_NAME,
  SKILL_XP,
  aimingCritChance,
  aimingHitBonus,
  bestSkill,
  buildCharacter,
  canHotwireEither,
  carpentryTimeMult,
  carryCapacity,
  cookingHungerMult,
  defaultCharacter,
  fitnessFatigueMult,
  fitnessRegenMult,
  freshSkills,
  gainXp,
  hotwireEffectiveLevel,
  isCookedFood,
  lightfootedHearMult,
  mendRestore,
  panicDamageMult,
  plankHpForLevel,
  reloadTimeMult,
  skillLevel,
  sneakDetectionMult,
  sprintSpeedMult,
  startingWeightKg,
  strengthDamageMult,
  tailoringTimeMult,
  xpForNext,
  type CharacterBuild,
  type CharacterChoice,
  type SkillId,
} from '../skills';
// GĐ14: tailoring — mending / lining / cloth bags (Zomboid: patch
// torn clothes, pad them for warmth, sew carry bags). Pure logic in
// tailoring.ts; the scene only wires it to wounds, timed actions and
// the inventory panel.
import {
  TAILORING,
  applyLine,
  applyMend,
  canLine,
  canMend,
  rollClothTear,
} from '../tailoring';
// GĐ13: skill books (Zomboid: 5 volumes per learnable skill, x3 XP
// while your level fits the volume's range). Pure logic in books.ts;
// the scene only wires it to reading (timed action), XP and save.
import {
  BOOK_XP_MULTIPLIER,
  activeBookVolume,
  bookReadMinutes,
  bookTitle,
  bookVolumeRange,
  bookXpMultiplier,
  freshBooksRead,
  isBookRead,
  markBookRead,
  type BooksRead,
} from '../books';
// GĐ45: VHS skill tapes (Zomboid: one tape per learnable skill, flat
// XP once, needs a powered TV). Pure logic in vhs.ts; the scene only
// wires it to the TV flow (timed action), XP and save.
import {
  VHS_MAX_LEVEL,
  VHS_WATCH_MIN,
  firstUnwatchedVhs,
  freshVhsWatched,
  isVhsWatched,
  markVhsWatched,
  vhsXpFor,
  type VhsWatched,
} from '../vhs';
// GĐ62: newspapers, skill magazines & alarm clocks (Zomboid: papers
// ease boredom; magazines are recipe literature in vanilla — GĐ71
// reworked them to teach recipes, no XP; alarm clocks wake you).
import {
  ALARM_DEFAULT_HOUR,
  ALARM_HOUR_MAX,
  ALARM_HOUR_MIN,
  ALARM_NOISE_RADIUS,
  MAGAZINE_READ_MIN,
  NEWSPAPER_READ_MIN,
  alarmWakeAt,
  freshMagazinesRead,
  isMagazineRead,
  markMagazineRead,
  pressFromSave,
  recipesTaughtBy,
  type MagazinesRead,
} from '../press';
// GĐ47: exercise (Zomboid: push-ups / sit-ups / burpees / squats train
// Strength & Fitness, with muscle strain on over-exertion). Pure logic
// in exercise.ts; the scene only wires the pill / timed action / save.
import {
  EXERCISE,
  EXERCISES,
  MUSCLE_NAME,
  addSetStrain,
  canExercise,
  canStartSet,
  effectiveSkillLevel,
  exerciseFromSave,
  exerciseXpFor,
  freshExerciseState,
  isSore,
  setSeconds,
  soreSpeedMult,
  strainAt,
  type ExerciseId,
  type ExerciseState,
} from '../exercise';
// GĐ51: weight (Zomboid: 80 kg start, 35–140 clamp, calories in/out
// move it slowly; under/overweight cut effective Strength/Fitness,
// speed, fatigue and healing). Pure logic in weight.ts; the scene
// only wires eating, the midnight settle, the penalties and save.
import {
  WEIGHT,
  addKcal,
  effectiveLevelWithWeight,
  freshWeightState,
  tickDay,
  weightBand,
  weightFatigueDrainMult,
  weightFromSave,
  weightHealMult,
  weightLine,
  weightSpeedMult,
  type WeightState,
} from '../weight';
// GĐ56: smoking (Zomboid B42: cigarettes calm a Smoker's stress,
// withdrawal builds stress after ~2h smoke-free, peaking ~13h).
// Pure logic in smoking.ts; the scene only wires the use-item
// timed action, the withdrawal driver, the health-panel line, the
// Smoker starting kit and save.
import {
  SMOKING,
  canSmoke,
  cigaretteCount,
  consumeCigarette,
  freshSmokingState,
  noteSmoked,
  smokingFromSave,
  withdrawalLine,
  withdrawalStressPerMin,
  type SmokingState,
} from '../smoking';
// GĐ58: sleep quality by surface (Zomboid B42: good bed −1h, average
// ±0, bad bed +1h, floor/ground ×0.7; poor surfaces reduce recovery
// and can leave you sore in the neck). Pure logic in sleep.ts; the
// scene only wires the spot classification, the restore/heal
// multipliers, the wake-up sore roll and save.
import {
  SLEEP_SPOTS,
  classifySleepSpot,
  rollWakeSore,
  roughNightsAfterWake,
  sleepFromSave,
  type SleepSpotKind,
} from '../sleep';
// GĐ60: blood — blood on the body from close kills + own wounds, the
// Hemophobic stress feed, and washing it off at a water source
// (Zomboid B42 hygiene: melee combat is the main way blood builds
// up; sinks / rain collectors / rivers and lakes all wash it off).
// Pure logic in blood.ts; the scene only wires the kill hooks, the
// mood tick, the wash pill + timed action and save.
import {
  BLOOD,
  addBlood,
  bloodFearPerMin,
  bloodFromSave,
  bloodGainOnKill,
  bloodLine,
  canWashBlood,
  freshBloodState,
  isBladedWeapon,
  type BloodState,
  type KillCause,
} from '../blood';
// GĐ63: psychiatric medicines (Zomboid B42: beta blockers drain panic,
// sleeping pills induce sleep, antidepressants slowly drain
// unhappiness). Pure logic in meds.ts; the scene only wires the
// use-item path, the panic / mood / sleep ticks, the health-panel
// lines + buttons and save.
import {
  antidepUnhappinessPerMin,
  betaPanicDrainPerMin,
  betaPanicGainMult,
  clearBetaBlocker,
  freshMedsState,
  medsFromSave,
  medsLines,
  sleepPillDrowsinessPerMin,
  sleepPillRestoreMult,
  takeAntidepressant,
  takeBetaBlocker,
  takeSleepingPill,
  type MedsState,
} from '../meds';
// GĐ65: alcohol (Zomboid B42: drinking cuts stress / boredom /
// unhappiness / panic and causes the Drunk moodle; strong spirits
// also sterilize wounds). Pure logic in alcohol.ts; the scene only
// wires the use-item path, the movement / combat penalties, the
// decay + vomit + pass-out tick, the health-panel line, the
// spirit-disinfect action and save.
import {
  ALC,
  ALCOHOL_DRINKS,
  DRUNK_LEVEL_NAME,
  alcoholFromSave,
  alcoholVomitChance,
  applyDrinkRelief,
  decayAlcohol,
  drinkAlcohol,
  drunkFatigueMult,
  drunkLevel,
  drunkLine,
  drunkMeleeMult,
  drunkSpeedMult,
  freshAlcoholState,
  shouldPassOut,
  type AlcoholState,
} from '../alcohol';
// GĐ64: zone transfer — the character slice a district hop must
// carry (create() resets it all to fresh on scene.restart()).
import {
  collectTransferCharacter,
  restoreTransferCharacter,
  type ZoneTransferCharacter,
} from '../zonetransfer';
// GĐ66: clothing insulation & water resistance (Zomboid B42) —
// warmth traps heat in summer, water resistance is graded
// (raincoat 100%, áo mưa cánh dơi 80%), totals shown in the
// Health panel. Pure logic in clothing.ts.
import { clothingLine, clothingDefence } from '../clothing';
// GĐ67: Strength XP from carrying heavy loads (Zomboid B42) —
// moving on foot at over 50% of the carry limit builds Strength
// (0.15 / 0.30 / 0.40 XP per real second by load tier). Pure logic
// in heavyload.ts.
import { HEAVYLOAD_NOTICE, heavyLoadStrengthPerSec } from '../heavyload';
// GĐ82: donor-gun repair — vanilla B42 (GĐ69's cleaning kit was a
// mod mechanic, removed). Pure logic in gunrepair.ts: two guns of
// the same family, donor consumed, 1st repair 50% / 2nd 20% / later
// 10% of the missing condition, gated by Aiming 2/3/4.
import {
  GUN_REPAIR_TIME_SEC,
  canRepairGun,
  findDonorGun,
  repairGun,
  repairRestoreFrac,
  repairsDone,
} from '../gunrepair';
// GĐ52: compost — rotten food + dry leaves in a composter bin become
// compost in 7 days; compost fertilizes farm plots (+30% growth, +1
// yield). Pure logic in compost.ts; the scene only wires the bin,
// leaf gathering, the plot fertilize action and save.
import {
  COMPOST,
  addCompostInput,
  canAddCompostInput,
  compostBinFromSave,
  compostReadyCount,
  compostStatus,
  freshCompostBin,
  leavesYield,
  takeCompost,
  type CompostBin,
} from '../compost';
// GĐ11: firearms — guns, ammo, ballistics (Zomboid: powerful, loud,
// ammo scarce). All pure logic lives in firearms.ts; the scene only
// wires it to input / rendering / noise / timed actions.
import {
  ammoRounds,
  autoAimTarget,
  clearJamTime,
  consumeRounds,
  critChance,
  damageAtRange,
  gunAmmo,
  gunNeedsReload,
  hitChance,
  isGunInst,
  jamChance,
  magSpace,
  pelletDirection,
  pelletHitChance,
  policeBuildingIndices,
  reloadTimeFor,
  selectShotTarget,
} from '../firearms';
import { DIFFICULTY, difficultyById, lootCountScaled, zombieCountScaled, type DifficultyDef } from '../difficulty';
// GĐ13: loot respawn — world containers refill 7 game-days after being looted
import {
  canRefill,
  lootKey,
  parseLootKey,
  refillSeed,
  refillTargetCount,
  type LootedContainer,
} from '../lootRespawn';
// GĐ14: metalworking — welding (steel plates, body welds, forged weapons)
import {
  METAL,
  canWeldPlate,
  canWeldRepair,
  isWorkshopBuilding,
  metalPlateHpForLevel,
  metalworkingTimeMult,
  weldBodyRepairAmount,
} from '../metalworking';
// GĐ14: fire — campfires, molotov pools, burning corpses
import {
  CAMPFIRE_FUEL_PER_PLANK_MIN,
  CAMPFIRE_LIGHT,
  CAMPFIRE_RADIUS,
  CAMPFIRE_REACH,
  CAMPFIRE_RELIGHT_SEC,
  CORPSE_BURN_SEC,
  CORPSE_BURN_TIME_SEC,
  EXTINGUISHER_USES, // GĐ71
  FIRE_DPS,
  MOLOTOV_POOL_RADIUS,
  MOLOTOV_POOL_SEC,
  MOLOTOV_RANGE,
  canStartFire,
  extinguishPool, // GĐ71
  freshCampfire,
  hasFireSource,
  isWetWeather,
  molotovLanding,
  nearestCampfire,
  nearestLitCampfire,
  nearestPoolInRange, // GĐ71
  poolContains,
  tickBurnTimes,
  tickCampfires,
  tickPools,
  type Campfire,
  type FirePool,
} from '../fire';
// GĐ68: burns — standing in fire opens / worsens a burn wound (B42:
// severity 50–100, bandage it; it does not bleed, cannot be
// stitched). Exposure is accumulated per real second in tickFirePools.
import {
  BURN_NOTICE,
  CAMPFIRE_BURN_DIST,
  CORPSE_BURN_DIST,
  applyBurnExposure,
  burnSeverityPerSec,
  type BurnSource,
} from '../burns';
// GĐ15: trapping — snares / cage traps, bait, catch rolls
import {
  BAIT_TIME_SEC,
  TRAP_KIND_NAME,
  TRAP_MAX,
  TRAP_REACH,
  TRAP_SITE_BONUS,
  TRAP_SITE_RADIUS,
  canTrapAt,
  freshTrap,
  trapAnimalById,
  trapCatchChance,
  trapCheckInterval,
  trapSiteBonus,
  tickTraps,
  type Trap,
} from '../trapping';
import { SoundFX, loadAudioSettings, spatialGain, spatialPan } from '../audio';
import {
  SAVE_VERSION,
  deleteSave,
  deserializeInventory,
  migrateRemovedItems,
  saveSummary,
  serializeInventory,
  writeSave,
  type RunSave,
  type SaveData,
} from '../save';
import { MAP_FINGERPRINT } from '../mapFingerprint';
import {
  PROP_CELL,
  computeShopfronts,
  darken,
  houseDetailFor,
  rectCorners,
  roofColorFor,
  roadJointRadii,
  scatterProps,
  scatterTrees,
  TREE_CELL,
  wallColorFor,
  type HouseDetail,
  type StreetProp,
  type TreeSpot,
} from '../render';
import {
  drawSurfaceDetail,
  drawSurfaceDetails,
  scatterSurfaceDetails,
  wetFactor,
  type SurfaceDetail,
} from '../surfacedetail';
// GĐ46: erosion — thế giới hoang hóa theo ngày đã sống (stage lọc lớp
// mặt đất + cỏ dại, bonus hái lượm; thuần, không Phaser)
import {
  EROSION_MAX_STAGE,
  drawErosionWeeds,
  erosionStage,
  erosionWeeds,
  forageBonus,
  visibleSurfaceDetails,
  type WeedTuft,
} from '../erosion';
import { buildWorldCover, drawWorldCover, type WorldCover } from '../worldcover';
// UI polish: every UI text uses the system sans stack (Vietnamese
// diacritics render attached) — see src/ui.ts.
import {
  DEFAULT_ZOOM,
  HEALTH_PANEL_W,
  HINT_BG,
  HINT_FONT_PX,
  HUD_BG,
  HUD_FONT_PX,
  HUD_X,
  HUD_Y,
  INV_PANEL_W,
  PANEL_ROW_H,
  PLAYER_DRAW_SCALE,
  SKILLS_BAR_H,
  SKILLS_BAR_W,
  SKILLS_FONT_PX,
  SKILLS_PANEL_W,
  SKILLS_ROW_H,
  STATS_BAR_H,
  STATS_BAR_W,
  STATS_FONT_PX,
  STATS_PANEL_W,
  STATS_ROW_H,
  UI_FONT,
  estimateTextWidth,
  fitPanelRect,
  isPortrait,
  rotateHintLayout,
} from '../ui';
// uiux-hud: unified screen-space UI layout (scale, clusters, panel
// reflow — pure; see src/uilayout.ts). MapScene builds HUD data and
// hands it to the builders; the geometry lives there, not inline.
import {
  TOP_ZONE_BOTTOM,
  contextStripLines,
  contextStripRect,
  cookPanelLayout,
  craftPanelLayout,
  healthPanelLayout,
  hintBarRect,
  hintBarText,
  invPanelHeight,
  invVisibleRows,
  isStatCritical,
  skillsPanelLayout,
  statBarColor,
  statsPanelRect,
  truncateToWidth,
  uiFontPx,
  uiLineH,
  uiMargin,
  uiScaleFor,
  worldClusterLines,
  worldClusterRect,
  worldMaxTextW,
  type Rect,
  type StatId,
} from '../uilayout';
// fix-touch-portrait: MapScene dùng RotateOverlay ở hint mode (banner
// nhỏ không chặn, màn dọc chơi được); block mode toàn màn hình chỉ còn
// ở Creation/Menu.
import { RotateOverlay } from '../rotateOverlay';
// Mobile (M0–M4): touch controls — bàn phím + cảm ứng cùng ghi vào một
// VirtualInput (src/touch.ts); MapScene chỉ đọc VirtualInput nên không có
// 2 đường logic riêng.
import {
  TOUCH_STATS_INFO_INDEXES,
  TouchOverlay,
  VirtualInput,
  loadTouchSettings,
  pinchZoom,
  shouldShowTouchControls,
  type TouchActionId,
  type TouchContext,
  type TouchSettings,
} from '../touch';
// uiux-fix (4): định tuyến lăn chuột thuần (wheelRoute) + (5) vùng an
// toàn màn hình (probeSafeInsets / resolveSafeInsets).
import { keyLabel, loadKeymap, resolveKeyCode, wheelRoute, type Keymap } from '../controls';
// fix-tutorial-rebind (B5/A9): nhiệm vụ mở đầu 5 bước (src/tutorial.ts
// — thuần) + đổi phím (keymap).
import {
  TUTORIAL_STEPS,
  completeTutorialStep,
  freshTutorialState,
  tutorialCurrentStep,
  tutorialFromSave,
  tutorialSaveData,
  type TutorialState,
  type TutorialStepId,
} from '../tutorial';
import { ZERO_INSETS, resolveSafeInsets, type SafeInsets } from '../safearea';
import { getEffectiveDpr } from '../display';

// --- palette (muted pixel-art, Zomboid-ish) -------------------------------
const C = {
  grass: 0x6a8f4f,
  grassDark: 0x5d8347,
  grassLight: 0x74945a,
  water: 0x2f6a8a,
  waterEdge: 0x3a7a9e,
  road: 0x3a3a3e,
  roadSmall: 0x44443e,
  footway: 0x8a8578,
  centreLine: 0xc8b860,
  roofEdge: 0x000000,
  shadow: 0x000000,
};

const CELL = 100; // spatial grid cell, meters
const PLAYER_SPEED = SURVIVAL.walkSpeed; // m/s (brisk walk; real 1.4 m/s is too slow to play)

// GĐ1 — zombie shambler (code-drawn pixel zombie, greenish skin, arms out)
// GĐ3 — three types (shambler / runner / crawler), hordes, senses with
// line-of-sight, investigate state (noise / last-seen).
interface Zombie {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  type: ZombieType;
  walk: number; // wander speed (type walk * ±10% variance)
  chase: number; // chase speed (type chase * ±10% variance)
  horde: number; // horde index, -1 = scattered (no horde)
  state: 'wander' | 'chase' | 'investigate' | 'dying';
  targetX: number;
  targetY: number;
  retarget: number; // s until a new wander target
  attackCd: number; // s until it can bite again
  stuck: number; // s accumulated while barely moving (blocked by a wall)
  stuckX: number; // position at the last anti-stuck window check
  stuckY: number;
  stuckT: number; // s since the last anti-stuck window check
  phase: number; // walk-cycle phase (shamble sway)
  shirt: number; // tattered shirt colour
  pants: number;
  seed: number;
  deathT: number; // s since death (corpse fade)
  // GĐ9: run-over cooldown — a zombie hit by a car cannot be hit again
  // for 1s (the car has already passed it)
  carHitCd: number;
  // GĐ3: senses
  faceX: number; // facing unit vector (sight cone)
  faceY: number;
  losT: number; // s until the cached LOS result is re-tested
  los: boolean; // cached: is the sight line to the player blocked?
  lastSeenX: number; // where the player was last seen/heard/smelled
  lastSeenY: number;
  loseT: number; // s the player has been unperceived while chasing
  invX: number; // investigate target (noise / last seen)
  invY: number;
  invT: number; // s spent looking around at the investigate target
}

// GĐ3: a horde — a group of zombies anchored to a busy place, slowly
// migrating across the map (Zomboid: hordes wander between areas).
interface Horde {
  cx: number; // current centre (drifts toward the target)
  cy: number;
  tx: number; // migration target
  ty: number;
  retarget: number; // s until a new migration target is picked
  radius: number; // wander radius around the centre
}

// GĐ3: a noise event — zombies that hear it investigate the location.
interface NoiseEvent {
  x: number;
  y: number;
  radius: number;
  t: number; // s left before the event expires
}

interface Pickup {
  x: number;
  y: number;
  defId: string; // item to give (canned_food / water / stick, GĐ4)
  taken: boolean;
}

// GĐ2: an item dropped on the ground (X = drop, or a road pickup not taken)
interface GroundItem {
  x: number;
  y: number;
  item: ItemInstance;
}

type InteractKind =
  | 'door'
  | 'container'
  | 'ground'
  | 'bed'
  // GĐ58: sleep on the floor / ground (no bed nearby, tired)
  | 'sleepFloor'
  | 'crate'
  // GĐ5: stove (cook), plot (farm panel), fish / fill (lake shore),
  // forage (grass)
  | 'stove'
  | 'plot'
  | 'fish'
  | 'fill'
  | 'forage'
  // GĐ52: dry leaves (gather near trees — composter input)
  | 'leaves'
  // GĐ8: sink (tap), tv (watch), collector (rain barrel), generator
  | 'sink'
  | 'tv'
  | 'collector'
  // GĐ60: wash blood off at a water source (sink / collector / river)
  | 'wash'
  // GĐ52: composter bin (rotten food + dry leaves -> compost)
  | 'composter'
  | 'generator'
  // GĐ9: car (enter), pump (gas station)
  | 'car'
  // fix-interact-loot (A5): sửa xe — KHÔNG còn trên phím R; chỉ xuất
  // hiện trong menu chuột phải / pill 'Sửa xe' (mục tổng hợp, không do
  // updateNearestInteract gom — xem openContextMenu).
  | 'repairCar'
  // FLOAT PROMPT (menu fix): hành động của cửa trong menu chuột phải —
  // chắn ván / gỡ ván / hàn thép / gỡ thép (mục tổng hợp như
  // 'repairCar', không do updateNearestInteract gom — xem
  // openContextMenuAt; bấm vào đi qua tryBarricade* với bIdx rõ ràng).
  | 'barricadeDoor'
  | 'weldDoor'
  | 'unbarricadeDoor'
  | 'unweldDoor'
  // GĐ73: strip a window off a donor car / fit a spare pane (pill kinds)
  | 'removeWindow'
  | 'installWindow'
  | 'pump'
  // GĐ13: corpse (loot a dead zombie — same container panel)
  | 'corpse'
  // GĐ14: campfire (cook on it / relight it), burnCorpse (burn a
  // looted-out corpse with a lighter / matches)
  | 'campfire'
  | 'burnCorpse'
  // GĐ15: trap (bait it / collect the animal / take it down)
  | 'trap'
  // GĐ74: butcher a dead rabbit (needs a knife — timed action)
  | 'butcher'
  // GĐ75: butcher a dead deer (needs a knife — timed action, 20s)
  | 'butcherDeer'
  // GĐ78: butcher a dead fawn (needs a knife — timed action, 10s)
  | 'butcherFawn'
  // GĐ17: windows, multi-story stairwells & sheet ropes
  | 'window'
  | 'stairs'
  | 'rope'
  // GĐ19: Hanoi two-wheelers (bicycle / Cub 81 / Minsk)
  | 'bike'
  // GĐ32–GĐ33: friendly NPC barter/recruit & Extraction Radio Station
  | 'npc'
  | 'radio_station'
  // GĐ35–GĐ36: Hanoi highway zone portal & Co-op teammate first-aid
  | 'zone_portal'
  | 'coop_heal'
  // GĐ39: 1972 wartime B52 shelter, sewer escape hatch & Bio-Lab vault
  | 'wartime_bunker'
  // GĐ47: exercise (context pill when nothing else is nearby)
  | 'exercise';

interface Interactable {
  kind: InteractKind;
  label: string;
  dist: number;
  // door
  building?: number;
  // container (stable furniture id inside the building's interior, GĐ4)
  furn?: string;
  // ground item
  ground?: GroundItem;
  // built crate (index into this.built, GĐ4)
  crate?: number;
  // GĐ5: farm plot key ("x,y")
  plot?: string;
  // GĐ8: built rain collector / placed generator (index into this.built / this.generators)
  collector?: number;
  // GĐ60: wash source for kind 'wash' ('sink' | 'collector' | 'water' — river/lake)
  washSource?: 'sink' | 'collector' | 'water';
  // GĐ52: built composter bin (index into this.built)
  composter?: number;
  generator?: number;
  // GĐ9: car index (into this.cars) / fuel-pump index (into this.fuelPumps)
  car?: number;
  pump?: number;
  // GĐ13: corpse id (stable id into this.corpses — never an index,
  // rot/cap removal shifts indices)
  corpse?: number;
  // GĐ14: campfire id (stable id into this.campfires)
  campfire?: number;
  // GĐ15: trap id (stable id into this.traps)
  trap?: number;
  // GĐ74: rabbit carcass id (stable id into this.rabbitCarcasses)
  rabbitCarcass?: number;
  // GĐ75: deer carcass id (stable id into this.deerCarcasses)
  deerCarcass?: number;
  // GĐ78: fawn carcass id (stable id into this.fawnCarcasses)
  fawnCarcass?: number;
  // GĐ17: window index / sheet rope key
  winIdx?: number;
  ropeKey?: string;
  // GĐ19: bike index into this.bikes
  bike?: number;
  // GĐ32: NPC id
  npcId?: number;
  // GĐ35–GĐ36: target Hanoi zone / teammate player id
  portalTo?: ZoneId;
  coopTargetId?: number;
  // GĐ39: wartime bunker / sewer hatch / biolab vault id
  bunkerId?: number;
}

interface OpenContainer {
  building: number;
  furn: string; // stable furniture id (GĐ4 — index shifted on dismantle)
}

// GĐ4: a timed action (craft / dismantle / barricade / build) — the game
// does NOT pause while it runs; moving or being hit cancels it.
// GĐ5 adds cook / fish / forage / dig (plot) / worms.
// GĐ8 adds watch (TV).
// GĐ9 adds siphon / hotwire / repair / refuel / pumpfill (cars + fuel).
// GĐ11 adds reload / clearJam (guns).
// GĐ13 adds read (skill books — pages already read are kept, the
// next read resumes from there; see cancelTimed / completeTimed).
// GĐ14 adds burnCorpse (burn a looted-out corpse, 5s) and relight
// (relight an unlit campfire, 3s).
// GĐ14 adds mend / line (tailoring — the garment being mended or
// lined; the target must still be in the inventory on completion).
// GĐ15 adds baitTrap (bait a trap with a worm / vegetables, 3s).
// GĐ45 adds watchVhs (watch a VHS skill tape on a powered TV —
// the tape being watched; progress is kept on cancel like books).
// GĐ47 adds exercise (one set of push-ups / sit-ups / burpees /
// squats — the exercise being trained; reps done are kept on cancel
// like books).
interface TimedAction {
  kind: 'craft' | 'dismantle' | 'barricade' | 'unbarricade' | 'barricadeMetal' | 'unbarricadeMetal' | 'build' | 'cook' | 'fish' | 'forage' | 'dig' | 'worms' | 'watch' | 'siphon' | 'hotwire' | 'repair' | 'refuel' | 'pumpfill' | 'reload' | 'clearJam' | 'read' | 'repairGen' | 'burnCorpse' | 'relight' | 'mend' | 'line' | 'baitTrap' | 'watchVhs' | 'exercise' | 'leaves' | 'smoke' | 'wash' | 'readPress' | 'readMagazine' | 'repairGun' | 'smashCarWindow' | 'removeWindow' | 'installWindow' | 'butcher' | 'butcherDeer' | 'butcherFawn';
  label: string;
  total: number; // s
  left: number; // s
  recipeId?: string;
  cookId?: string; // GĐ5: cooking recipe id
  bIdx?: number;
  furnId?: string;
  buildKind?: BuildKind;
  bx?: number;
  by?: number;
  tvSkill?: SkillId; // GĐ8: skill a TV show trains
  tvStartMin?: number; // GĐ8: clock minute watching started (for partial XP)
  carIdx?: number; // GĐ9: car the timed action works on
  repairWhat?: 'engine' | 'body' | 'tire' | 'weldBody' | 'battery' | 'brakes'; // GĐ9: what a repair fixes (GĐ14: weldBody = metalworking body weld; GĐ57: battery = swap the car battery, brakes = new brake pads)
  pumpIdx?: number; // GĐ9: fuel pump the action uses
  refuelUnits?: number; // GĐ9: units to pump (refuel / pumpfill)
  gun?: ItemInstance; // GĐ11: the gun being reloaded / unjammed
  donor?: ItemInstance; // GĐ82: the donor gun a repairGun action consumes
  book?: ItemInstance; // GĐ13: the skill book being read
  vhs?: ItemInstance; // GĐ45: the VHS tape being watched
  press?: ItemInstance; // GĐ62: the newspaper / magazine being read
  exerciseId?: ExerciseId; // GĐ47: the exercise being trained (one set)
  washSource?: 'sink' | 'collector' | 'water'; // GĐ60: wash source (pays 1 collector unit on completion)
  collectorIdx?: number; // GĐ60: rain collector the wash draws from
  genIdx?: number; // GĐ14: generator the repair works on
  corpseId?: number; // GĐ14: the corpse being burned
  campfireId?: number; // GĐ14: the campfire being relit / cooked on
  target?: ItemInstance; // GĐ14: the garment being mended / lined
  trapId?: number; // GĐ15: the trap being baited
  baitId?: string; // GĐ15: the bait item id ('worm' | 'vegetables')
  rabbitCarcassId?: number; // GĐ74: the rabbit carcass being butchered
  deerCarcassId?: number; // GĐ75: the deer carcass being butchered
  fawnCarcassId?: number; // GĐ78: the fawn carcass being butchered
}

// GĐ4: something the player built (wall / floor / crate), 1m x 1m tile.
// Crates hold their own loot (same container UI as furniture).
// GĐ8: rain collectors hold water units (0..COLLECTOR.cap).
// GĐ52: composters hold a compost bin (inputs + ready times).
interface Built {
  x: number;
  y: number;
  kind: BuildKind;
  loot: ItemInstance[]; // only crates use this
  water?: number; // only collectors use this
  compost?: CompostBin; // only composters use this
}

// GĐ8: a placed generator (not a Built — it is an item the player put down).
// GĐ14: `condition` is 0-100 (undefined = 100 — a generator that never
// wore down, e.g. from an old save). At 0 it stops and needs repair.
interface Generator {
  x: number;
  y: number;
  fuel: number; // gasoline units (0..GENERATOR.fuelCap)
  on: boolean;
  condition?: number;
}

interface SegRef {
  road: number;
  seg: number;
}

export class MapScene extends Phaser.Scene {
  private map!: GameMap;
  private gfx!: Phaser.GameObjects.Graphics;
  // PIXELLAB TRIAL: second world layer (items drawn after the player)
  // + the sprite image that sits between the two layers, so the
  // Y-sort order stays exactly as before (see draw()).
  private gfxTop!: Phaser.GameObjects.Graphics;
  private ninjaSprite: Phaser.GameObjects.Image | null = null;
  private ninjaIdleT = 0; // s, drives the idle breathing frames
  private hud!: Phaser.GameObjects.Text;
  // UI polish: bottom hint bar (controls) + debug overlay (F9 — off by default)
  private hintText!: Phaser.GameObjects.Text;
  // uiux-hud: context strip (bottom-centre, above the hint bar,
  // desktop only) — the `> E:` / panic / alarm lines that used to
  // bloat the top-left HUD. Touch hides it (the pills are the prompts).
  private ctxText!: Phaser.GameObjects.Text;
  // uiux-hud: screen-space rects of the HUD clusters, computed by
  // updateHud() (content) and applied by layoutDimOverlays() (every
  // frame, so a zoom/resize is picked up immediately).
  private uiWorldRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private uiStatsRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private uiHintRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private uiCtxRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private uiNoticeRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  // uiux-hud: craft list scroll (px) + health wound scroll (rows) —
  // the panels reflow instead of shrinking their text (see uilayout).
  // Cook scrolls the same way (its 8 recipes need 264px of content).
  private craftScrollPx = 0;
  private cookScrollPx = 0;
  private healthScroll = 0;
  private debugHud = false;
  // portrait-fix: the rotate hint banner (depth 5000, above
  // HUD/panels/touch overlay) and whether the screen is currently
  // portrait. fix-touch-portrait: hint mode — banner nhỏ không chặn
  // (MapScene chơi được ở màn dọc); block mode toàn màn hình chỉ còn
  // ở Creation/Menu.
  private rotateOverlay: RotateOverlay | null = null;
  private portraitMode = false;
  private deathPanel: Phaser.GameObjects.Container | null = null;
  private statsGfx!: Phaser.GameObjects.Graphics;
  private statsLabels: Phaser.GameObjects.Text[] = [];
  private statsValues: Phaser.GameObjects.Text[] = [];
  private statsInfo!: Phaser.GameObjects.Text;
  private noticeText!: Phaser.GameObjects.Text;
  private nightRect!: Phaser.GameObjects.Rectangle;
  private flashRect!: Phaser.GameObjects.Rectangle;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  // fix-tutorial-rebind (A9): keymap đổi phím đã lưu (localStorage) —
  // keyDown/keyJustDown dịch mã mặc định qua đây trước khi đọc phím.
  private keymap: Keymap = {};
  // fix-tutorial-rebind (B5): nhiệm vụ mở đầu 5 bước + panel của nó
  // (reset trong create(): run mới thì bật, load save thì khôi phục).
  private tutorial: TutorialState = freshTutorialState();
  private tutorialPanel: Phaser.GameObjects.Container | null = null;
  private player = { x: 0, y: 0, moving: false, running: false, walkPhase: 0, facing: 1 };
  // attack facing in world coords (unit vector); updated from movement
  private faceDir = { x: 1, y: 0 };
  private zoom = DEFAULT_ZOOM; // UI polish: was 0.65 (GĐ10: 0.55) — the player was hard to see; wheel to zoom
  // --- GĐ1: survival stats / clock / combat ---
  private health: number = SURVIVAL.maxHealth;
  private hunger: number = SURVIVAL.maxHunger;
  private thirst: number = SURVIVAL.maxThirst;
  private fatigue: number = SURVIVAL.maxFatigue;
  private clockMin: number = SURVIVAL.startMinutes; // Day 1, 09:00
  private zombies: Zombie[] = [];
  private pickups: Pickup[] = [];
  private kills = 0;
  private attackCd = 0;
  private swingT = 0; // s left of the slash-arc effect
  // GĐ11: gunshot tracer / muzzle flash (same pattern as the slash arc)
  private shotT = 0; // s left of the tracer effect
  private shotFrom = { x: 0, y: 0 };
  private shotTo = { x: 0, y: 0 };
  private lastGunNoticeAt = 0; // ms: throttles the jam / empty notices (J is held)
  private policeBuildings: Set<number> = new Set(); // GĐ11: buildings with a police armoury
  private flashA = 0; // red damage-flash alpha (decays)
  private gameOver = false;
  // --- GĐ3: hordes / noise / population ---
  private hordes: Horde[] = [];
  private noises: NoiseEvent[] = [];
  // GĐ16: block id per building (by footprint centroid) — drives the
  // loot multiplier in lootFor/refillContainer; null = outside every
  // block (should not happen: blocks partition the domain) or in water.
  private buildingBlock: (string | null)[] = [];
  private hordeCandidates: HordeCandidate[] = [];
  // zombie-density2: length-weighted road index (pure function of the
  // map) + sector-balanced near-spawn ring index (needs the spawn
  // point); both built in create() after spawnOnRoad(), used by
  // roadPoint / roadPointNearSpawn.
  private roadIndex: RoadIndex | null = null;
  private ringIndex: RingIndex | null = null;
  private respawnT = 0; // s until the next respawn check
  /** Effective population cap for this run: POP.cap scaled by the
   * difficulty preset (Easy 240 / Normal 400 / Hard 600). The HUD,
   * respawn and every cap check use this — never POP.cap directly
   * (that is only the Normal base value). */
  private get popCap(): number {
    return zombieCountScaled(POP.cap, this.difficulty.zombieCountMult);
  }
  private bleeding = false; // GĐ6 will set this (wounds extend smell range)
  // --- GĐ2: inventory / doors / interiors / loot ---
  private inventory = new Inventory();
  private equippedWeapon: ItemInstance | null = null; // null = bare hands
  private runSeed = 0;
  private interiors = new Map<number, Interior>();
  private doorCache = new Map<number, DoorInfo>();
  private doorOpen = new Map<number, boolean>();
  private containerLoot = new Map<string, ItemInstance[]>();
  /** GĐ13: loot respawn — world containers the player has looted,
   * keyed like containerLoot. Built crates (this.built[].loot) and
   * car trunks (car.trunk) are NEVER recorded here, so player
   * storage can never refill. */
  private containerLooted = new Map<string, LootedContainer>();
  private groundItems: GroundItem[] = [];
  private currentBuilding = -1; // building the player is standing inside (-1 = outside)
  private invOpen = false;
  private openContainer: OpenContainer | null = null;
  private selPanel: 'inv' | 'cont' = 'inv';
  private selIndex = 0;
  private scrollOffset = 0;
  private panel: Phaser.GameObjects.Container | null = null;
  private panelRect = { x: 0, y: 0, w: 0, h: 0 };
  private nearestInteract: Interactable | null = null;
  // fix-interact-loot (A4): TẤT CẢ tương tác khả thi gần đó (cùng danh
  // sách updateInteract gom — E chỉ lấy mục gần nhất, menu chuột phải
  // liệt kê hết, cảm ứng lấy 3 mục đầu làm pill). Xếp theo khoảng cách.
  private nearInteracts: Interactable[] = [];
  // fix-interact-loot (A4): menu chuột phải (PC) — container + vùng
  // màn hình của nó (để chặn drag/đánh khi bấm vào menu).
  private contextMenuOpen = false;
  private contextMenu: Phaser.GameObjects.Container | null = null;
  private contextMenuRect = { x: 0, y: 0, w: 0, h: 0 };
  // FLOAT PROMPT: 3 nhãn nổi (Text scrollFactor 0, tạo lười trong
  // updateFloatPrompts) + hit rect màn hình của chúng (để tapFloatPrompt
  // hit test thủ công theo mẫu eye-fix2 — KHÔNG dùng setInteractive).
  private floatPromptTexts: Phaser.GameObjects.Text[] = [];
  private floatPromptRects: { x: number; y: number; w: number; h: number; target: Interactable }[] = [];
  private notice = '';
  private noticeT = 0; // s left to show the notice
  // GĐ67: the heavy-load hint was already shown this carrying
  // session (reset when the load drops back under 50%).
  private heavyLoadNoticed = false;
  private pointerDownAt = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerDownButton = false;
  // --- Mobile (M0–M4): touch controls share one VirtualInput with the
  // keyboard (see src/touch.ts); touchOverlay draws the joystick/buttons.
  private vinput = new VirtualInput();
  private touchSettings: TouchSettings = loadTouchSettings();
  private touchOverlay: TouchOverlay | null = null;
  // uiux-fix (5): vùng an toàn màn hình thật (notch / home indicator /
  // mép cử chỉ) — probe từ trình duyệt trong create(), fallback bảo
  // thủ theo thiết bị; overlay đọc qua providers mỗi frame.
  private safeInsets: SafeInsets = ZERO_INSETS;
  private touchControlsOn = false;
  private mapPointers = new Map<number, { x: number; y: number }>();
  private pinchPrevDist = 0;
  // --- GĐ4: crafting / carpentry / safehouse ---
  private barricades = new Map<number, BarricadeState>();
  private built: Built[] = [];
  private craftOpen = false;
  private craftSel = 0;
  private craftPanel: Phaser.GameObjects.Container | null = null;
  private craftPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  private openCrate: number | null = null;
  // --- GĐ13: corpse loot — dead zombies leave lootable bodies. The
  // corpses live in their own array (NOT in this.zombies): they are
  // never counted as living zombies, never targeted, never pulled
  // by noise. openCorpse is a stable corpse ID, not an index — rot
  // and cap removal shift indices, ids do not.
  private corpses: Corpse[] = [];
  private corpseNextId = 1;
  private openCorpse: number | null = null;
  /** loot-roll RNG, seeded from runSeed in create() (deterministic
   * per run — the loot itself is saved, so the RNG state is not) */
  private corpseRng: () => number = Math.random;
  // --- GĐ14: fire — campfires (saved), molotov pools (transient,
  // 10 real seconds) and burning corpses (corpse id -> real seconds
  // left). Pools and burning corpses are never saved: a load never
  // resurrects a fire that already burned out.
  private campfires: Campfire[] = [];
  private campfireNextId = 1;
  private firePools: FirePool[] = [];
  private firePoolNextId = 1;
  private burningCorpses = new Map<number, number>();
  /** GĐ68: fractional burn severity banked while the player stands
   * in fire (whole points are applied per real second of exposure —
   * see tickFirePools). Transient, never saved. */
  private burnPending = 0;
  /** the campfire the cook panel is cooking on (null = a stove) */
  private cookFireId: number | null = null;
  // --- GĐ15: trapping — snares / cage traps (saved). The catch-roll
  // RNG is seeded from runSeed in create(), like corpseRng.
  private traps: Trap[] = [];
  private trapNextId = 1;
  private trapRng: () => number = Math.random;
  // --- GĐ74: live rabbits (NOT saved — ambient wildlife: a fresh
  // full population spawns per zone on create/load, and a trickle
  // tops it back up in play; see animals.ts). Carcasses are not
  // saved either — an unbutchered carcass simply is not there after
  // a load, like a fire pool that already burned out.
  private rabbits: Rabbit[] = [];
  private rabbitCarcasses: RabbitCarcass[] = [];
  private rabbitNextId = 1;
  private rabbitNoticed = false;
  private rabbitRespawnT = 0;
  // --- GĐ75: live deer (same ambient-wildlife model as rabbits:
  // NOT saved — a fresh full population spawns per zone on
  // create/load, and a trickle tops it back up in play) ---
  private deer: Deer[] = [];
  private deerCarcasses: DeerCarcass[] = [];
  private deerNextId = 1;
  private deerNoticed = false;
  private deerRespawnT = 0;
  // --- GĐ79: the deer herd (one family group per zone: 1 buck +
  // 2-3 does + 1-2 fawns — B42 "2-5 does plus at most 1 buck and
  // the fawns"). The herd lives around one meadow (herdCenter);
  // adults wander within HERD_RADIUS of it, fawns around their
  // mother (GĐ78). Like the deer before it, the herd is ambient
  // wildlife: NOT saved — a fresh herd spawns per zone on
  // create/load, and the trickle re-grows it in play.
  private herdCenter: { x: number; y: number } | null = null;
  /** Adult target for the herd (1 buck + does, set at herd spawn). */
  private herdAdultTarget = 0;
  /** Fawn target for the herd (set at herd spawn). */
  private herdFawnTarget = 0;
  // --- GĐ78: live fawns (same ambient-wildlife model as deer:
  // NOT saved — a fresh fawn spawns per zone on create/load, next
  // to a doe when the zone has one, and a trickle tops it back up
  // in play) ---
  private fawns: Fawn[] = [];
  private fawnCarcasses: FawnCarcass[] = [];
  private fawnNextId = 1;
  private fawnNoticed = false;
  private fawnRespawnT = 0;
  // --- GĐ76: blood trail of a wounded animal (NOT saved — ambient
  // wildlife state like the animals themselves: a fresh zone has no
  // trail, a load starts with a clean ground; drops dry away after
  // BLOODTRAIL_LIFETIME_MIN game-minutes, see bloodtrail.ts).
  private bloodTrail: BloodDrop[] = [];
  private bloodTrailNextId = 1;
  private timed: TimedAction | null = null;
  private timedText!: Phaser.GameObjects.Text;
  private timedGfx!: Phaser.GameObjects.Graphics;
  // GĐ13: skill books — volumes read (bitmask per skill, see books.ts)
  // and interrupted-read progress (fraction 0..1 per book def id).
  // Both are run state: reset in create(), saved in collectSaveData().
  private booksRead: BooksRead = freshBooksRead();
  private readProgress: Record<string, number> = {};
  // GĐ45: VHS tapes — which skills' tapes were watched + interrupted-watch progress
  private vhsWatched: VhsWatched = freshVhsWatched();
  private vhsProgress: Record<string, number> = {};
  // GĐ62: press — the single newspaper's read flag, per-skill magazine
  // read flags, interrupted-read progress (like books/VHS), and the
  // last wake hour set on the alarm clock (null = no alarm).
  private newspaperRead = false;
  private magazinesRead: MagazinesRead = freshMagazinesRead();
  private pressProgress: Record<string, number> = {};
  private alarmHour: number | null = null;
  // GĐ47: exercise — muscle strain + interrupted-set progress (reps done)
  private exercise: ExerciseState = freshExerciseState();
  // GĐ54: mood — Boredom & Unhappiness (B42 mental moodles; pure state in moodles.ts)
  private mood: MoodState = freshMoodState();
  // GĐ56: smoking — last smoke + total smoked (a Smoker's withdrawal
  // clock; pure state in smoking.ts)
  private smoking: SmokingState = freshSmokingState();
  // GĐ60: blood on the body 0..100 (melee kills up close + own
  // wounds splash it on; only washing takes it off)
  private blood: BloodState = freshBloodState();
  // GĐ63: psychiatric medicines — beta-blocker doses + duration,
  // sleeping-pill drowsiness, antidepressant delay + drain window
  // (pure state in meds.ts)
  private meds: MedsState = freshMedsState();
  // GĐ65: drunkenness — drunk meter 0..100 (pure state in alcohol.ts)
  private alcohol: AlcoholState = freshAlcoholState();
  // GĐ58: sleep quality — spot kind for the current sleep (goodBed /
  // bed / floor / ground) + consecutive rough nights (save)
  private sleepSpot: SleepSpotKind = 'bed';
  private roughNights = 0;
  // GĐ51: weight — kilos + today's calories + last settled day
  private weight: WeightState = freshWeightState();
  private placing: { buildKind: BuildKind; recipeId: string; genItem?: ItemInstance } | null = null;
  private sleeping = false;
  private sleepWakeMin = 0;
  /** GĐ62: the wake hour the alarm clock was set to for this sleep
   * (null = no alarm — default 07:00 / 4-hour nap). Cleared on wake. */
  private sleepAlarmHour: number | null = null;
  private sleepOverlay: Phaser.GameObjects.Container | null = null;
  private sleepText!: Phaser.GameObjects.Text;
  private nearestDismantle: { bIdx: number; furnId: string; label: string; dist: number } | null = null;
  private nearestBarricade: { bIdx: number; planks: number; metal: number; dist: number } | null = null;
  // --- GĐ17: windows, curtains, multi-story floors & sheet ropes ---
  private playerFloor = 0;
  private windowsCache = new Map<number, WindowDef[]>();
  private windowStates = new Map<string, WindowState>();
  private stairwellsCache = new Map<number, Stairwell | null>();
  private sheetRopes: SheetRope[] = [];
  private nearestWindow: { bIdx: number; winIdx: number; win: WindowDef; dist: number } | null = null;
  // --- GĐ18: 360° vision (no cone since fix-vision-night), fog-of-war explored grid & dynamic night lights ---
  private exploredCells = new Set<string>();
  private cachedOccluders: OccluderSeg[] = [];
  private occluderTick = 0;
  private exploreTick = 0;
  private soundRipples: SoundRipple[] = [];
  private cachedStreetPoles: { x: number; y: number }[] | null = null;
  // --- GĐ19: Hanoi 1993 two-wheelers & Hoàng Cầu landmarks ---
  private bikes: BikeState[] = [];
  private ridingBike: BikeState | null = null;
  private landmarksByBuilding = new Map<number, HanoiLandmark>();
  // --- GĐ20: paper map annotations, safehouses & shared-world legacy respawn ---
  private mapNotes: MapNote[] = [];
  private mapNoteNextId = 1;
  private safehouses: Safehouse[] = [];
  private safehouseByBuilding = new Map<number, Safehouse>();
  private legacyZombies: LegacyZombie[] = [];
  private worldMapOpen = false;
  private worldMapPanel: Phaser.GameObjects.Container | null = null;
  private worldMapPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  private worldMapIcon: MapMarkerIcon = 'base';
  // --- GĐ21: zero-GC sprite pools for zombies, bikes & held weapon overlay ---
  private zombieSpritePool: Phaser.GameObjects.Image[] = [];
  private bikeSpritePool: Phaser.GameObjects.Image[] = [];
  private weaponHandSprite: Phaser.GameObjects.Image | null = null;
  private zPoolUsed = 0;
  private bPoolUsed = 0;
  // --- GĐ22: WebGL lightmap, atmosphere, sun shadows & vignette ---
  private gfxSettings: GraphicsSettings = loadGraphicsSettings();
  private gfxPreset: GraphicsPreset = graphicsPreset('high');
  private lightmapRt: Phaser.GameObjects.RenderTexture | null = null;
  private lightmapScale = 0.5;
  private atmosphereRect: Phaser.GameObjects.Rectangle | null = null;
  private lightStamp: Phaser.GameObjects.Image | null = null;
  private vignetteImg: Phaser.GameObjects.Image | null = null;
  private dangerVignetteImg: Phaser.GameObjects.Image | null = null;
  private gfxClockSec = 0;
  // --- GĐ23: world-synced procedural ground grain overlay ---
  private groundGrainTile: Phaser.GameObjects.TileSprite | null = null;
  // --- GĐ24: zero-GC world sprite pools for cars, trees & corpses ---
  private carSpritePool: Phaser.GameObjects.Image[] = [];
  private treeSpritePool: Phaser.GameObjects.Image[] = [];
  private corpseSpritePool: Phaser.GameObjects.Image[] = [];
  private furnSpritePool: Phaser.GameObjects.Image[] = [];
  private propSpritePool: Phaser.GameObjects.Image[] = [];
  private cPoolUsed = 0;
  private tPoolUsed = 0;
  private kPoolUsed = 0;
  private fPoolUsed = 0;
  private pPoolUsed = 0;
  // --- GĐ42: zero-framebuffer Zomboid FOV shadow shroud graphics layer ---
  private fovGfx: Phaser.GameObjects.Graphics | null = null;
  // --- GĐ44: 60 FPS Chunked Painted Terrain & Per-Building Painted Texture Cache ---
  private terrainChunks: TerrainChunkManager | null = null;
  private buildingCache: BuildingTextureCache | null = null;
  private doorUnderGfx: Phaser.GameObjects.Graphics | null = null;
  private doorOverGfx: Phaser.GameObjects.Graphics | null = null;
  private currentItemDepth = 0.5;
  private currentItemAfterPlayer = false;
  // --- GĐ25: blood decals & combat/ambient VFX particles ---
  private bloodDecals: BloodDecal[] = [];
  private vfxParticles: VfxParticle[] = [];
  // --- GĐ26: Zomboid Moodles (right rail) & desktop quick hotbar ---
  private moodleContainer: Phaser.GameObjects.Container | null = null;
  private hotbarContainer: Phaser.GameObjects.Container | null = null;
  private lastMoodleHotbarSig = '';
  // --- GĐ27: Hanoi 1993 rich map details, bridges, crosswalks & nearby landmark sign ---
  private mapDetails: HanoiMapDetailCache | null = null;
  private landmarkBannerText: Phaser.GameObjects.Text | null = null;
  // --- GĐ29–GĐ30: knockdown timers, Hanoi 1993 meta events & survival milestones ---
  private zombieDownT = new WeakMap<Zombie, number>();
  private lastMetaSlot = -1;
  private unlockedMilestones = new Set<string>();
  private hasRiddenBike = false;
  // --- GĐ32–GĐ34: NPCs, Extraction Campaign, Challenge mode & Zombie Professions ---
  private npcs: NpcState[] = [];
  private npcDialogOpen = false;
  private npcDialogPanel: Phaser.GameObjects.Container | null = null;
  private npcDialogRect = { x: 0, y: 0, w: 0, h: 0 };
  // GĐ47: exercise chooser panel (same centered-panel pattern as the
  // NPC dialog — opened from the 'Tập thể dục' context pill)
  private exercisePanelOpen = false;
  private exercisePanel: Phaser.GameObjects.Container | null = null;
  // GĐ61: rotten-food confirm panel — eating rotten food asks first
  // (Zomboid marks it rotten in the tooltip); the pending item is
  // re-checked against the inventory when the player confirms.
  private rottenConfirmOpen = false;
  // GĐ62: alarm-clock wake-hour picker (same centered-panel pattern —
  // opened from trySleep when the player carries an alarm clock)
  private alarmPanelOpen = false;
  private alarmPanel: Phaser.GameObjects.Container | null = null;
  private rottenConfirmPanel: Phaser.GameObjects.Container | null = null;
  private pendingRotten: ItemInstance | null = null;
  private extraction!: ExtractionState;
  private challengeMode: ChallengeModeId = 'standard';
  private victoryOpen = false;
  private victoryPanel: Phaser.GameObjects.Container | null = null;
  private zombieRoles = new WeakMap<Zombie, ZombieRole>();
  // --- GĐ35–GĐ36: Multi-Zone Hanoi Travel & 2–4 Player Co-op ---
  private currentZone: ZoneId = 'hoang_cau';
  private zoneManifest: ZoneManifest = { zones: ['hoang_cau'] };
  private zonePortals: ZonePortal[] = [];
  private zoneTravelling = false;
  private coopClient: CoopClient | null = null;
  private coopChatIdx = 0;
  // --- GĐ37–GĐ40: Living Colony, Typhoon & Floods, 1972 Bunkers & Red Alert Siege ---
  private colony: ColonyState = freshColonyState();
  private typhoon!: TyphoonState;
  private bunkers: WartimeBunker[] = [];
  private siege: SiegeState = freshSiegeState();
  private zombieSpecials = new WeakMap<Zombie, SpecialInfectedKind>();
  private screamerCd = new WeakMap<Zombie, number>();
  private colonyPanelOpen = false;
  private colonyPanel: Phaser.GameObjects.Container | null = null;
  private colonyPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  // --- GĐ5: cooking / farming / fishing / foraging ---
  private plots = new Map<string, Plot>();
  private cookOpen = false;
  private cookSel = 0;
  private cookPanel: Phaser.GameObjects.Container | null = null;
  private cookPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  private cookStove = -1; // building whose stove the cook panel belongs to
  private plotOpen: string | null = null; // plot key ("x,y")
  private plotSel = 0;
  private plotPanel: Phaser.GameObjects.Container | null = null;
  private plotPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  private plotActions: { label: string; act: string; arg?: string }[] = [];
  // --- GĐ6: medical — wounds / first aid / Knox infection / pain ---
  private medical: MedicalState = freshMedical();
  private healthOpen = false;
  private healthSel = 0;
  private healthPanel: Phaser.GameObjects.Container | null = null;
  private healthPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  private healthWoundCount = 0; // wounds shown in the open panel (refresh on change)
  private deathCause: string | null = null; // shown on the game-over screen
  // --- GĐ7: skills / character / traits / panic / sneaking ---
  private character!: CharacterBuild;
  private sneaking = false;
  private panic = 0;
  private skillsOpen = false;
  private skillsPanel: Phaser.GameObjects.Container | null = null;
  private skillsPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  private shirtColor = 0x3a3a44;
  private accentColor = 0xc02828;

  // --- GĐ8: weather / temperature / power / water / generator / radio / TV ---
  private weatherCache = new Map<number, WeatherSeg[]>(); // day -> seeded weather timeline
  private shutoffs = { powerDay: 31, waterDay: 31 }; // rolled once per run
  private powerAnnounced = false; // shutoff notice shown once
  private waterAnnounced = false;
  private powerWarned = false; // radio warning the day before the power cut
  private waterWarned = false;
  private wetness = 0; // 0..100 (rain soaks, indoors dries)
  private bodyTemp = 37; // °C core temperature
  private generators: Generator[] = [];
  private genNoiseT = 0; // s until the next generator-noise re-emit
  // GĐ14: motion sensors placed on doors + the scan throttle (real s).
  private sensors: MotionSensor[] = [];
  private sensorScanT = 0;
  private radioOn = false;
  private radioMin = 0; // game-minutes listened on the current battery
  private broadcast = ''; // last radio broadcast text (shown in the HUD)
  private lastForecastDay = 0; // the day the 09:00 forecast last aired
  // --- GĐ12: helicopter event -------------------------------------------
  /** absolute game-minute the next event starts (rolled from runSeed) */
  private heliNextMin = 0;
  /** event index (0 = first event of the run) */
  private heliNextIndex = 0;
  /** the day-before radio warning already aired for the pending event */
  private heliWarned = false;
  /** the flight in progress (null = no event running) */
  private heliFlight: HeliFlightState | null = null;
  /** real s since the last helicopter noise re-emit */
  private heliNoiseT = 0;
  /** where the last helicopter noise was emitted */
  private heliNoiseX = 0;
  private heliNoiseY = 0;
  /** visual rotor spin (advances with real dt) */
  private heliRotorAngle = 0;
  /** last applied rotor-sound level (quantised, to avoid redundant calls) */
  private heliLevel = -1;
  // --- GĐ13: house burglar alarms ----------------------------------------
  /** triggered houses (spent) + the alarm currently wailing, if any */
  private alarms: AlarmState = freshAlarmState();
  /** real s until the next alarm-noise re-emit */
  private alarmNoiseT = 0;
  private weatherGfx!: Phaser.GameObjects.Graphics; // rain / snow / fog overlay
  private rainDrops: { x: number; y: number; len: number; speed: number }[] = [];
  private snowFlakes: { x: number; y: number; r: number; speed: number; sway: number }[] = [];

  // --- GĐ10: difficulty / sound / save-load / pause / trees --------------
  private difficulty: DifficultyDef = DIFFICULTY.normal;
  private sfx = new SoundFX(loadAudioSettings());
  /** in-game hour key of the last autosave (day*24+hour); -1 = none yet */
  private lastAutosaveHour = -1;
  /** GĐ13: game-hour watermark for the loot-respawn sweep (same
   * hourKey as the autosave, but the sweep runs while asleep too). */
  private lastLootRespawnHour = -1;
  /** the save this run was loaded from (null = fresh run) */
  private loadedSave: SaveData | null = null;
  private paused = false;
  private pausePanel: Phaser.GameObjects.Container | null = null;
  /** deterministic trees on grass (GĐ10 graphics debt) */
  private trees: TreeSpot[] = [];
  private treeGrid = new Map<string, TreeSpot[]>();
  /** world variety: deterministic street props + their collision grid */
  private props: StreetProp[] = [];
  /** GĐ16: surface details (seeded scatter — litter/cracks/puddles/
   * grime/poles/laundry/AC/signs), drawn in two layers (see draw()) */
  private surface: SurfaceDetail[] = [];
  // GĐ46: erosion — stage-filtered ground layer + weed tufts, rebuilt
  // only when the stage changes (day-driven; see rebuildErosion).
  private erosionStage = 0;
  private erosionSurface: SurfaceDetail[] = [];
  private erosionWeeds: WeedTuft[] = [];
  /** GĐ16: ground cover layer (sidewalk/alley/yard/park/market/site) */
  private worldCover: WorldCover | null = null;
  private propGrid = new Map<string, StreetProp[]>();
  /** building index -> 'shop' | 'hospital' (shopfront look) */
  private shopfronts = new Map<number, 'shop' | 'hospital'>();
  /** s until the next zombie groan may play (throttled) */
  private groanT = 0;
  /** last applied rain-sound level (0..1), to avoid redundant calls */
  private rainLevel = -1;
  /** whether the engine loop is currently running (for start/stop) */
  private engineSoundOn = false;

  // --- GĐ9: vehicles --------------------------------------------------------
  private cars: CarState[] = [];
  /** the car the player is currently driving (null = on foot) */
  private driving: CarState | null = null;
  /** index of the car whose trunk is open in the inventory panel */
  private openCar: number | null = null;
  /** s until the next engine-noise re-emit while driving */
  private carNoiseT = 0;
  /** gas stations: real OSM `amenity=fuel` POIs, nudged to the nearest
   * road when the POI point itself is inside a building */
  private fuelPumps: { x: number; y: number; poiIdx: number; supply: number }[] = [];
  /** pump the driven car is stopped next to (for the F refuel prompt) */
  private nearPumpIdx: number | null = null;
  // drag-to-pan: camera target in iso screen coords; freeCam = camera panned
  // away from the player (stays until the player moves with WASD/arrows)
  private camTarget = { x: 0, y: 0 };
  private dragging = false;
  private dragStart = { x: 0, y: 0 };
  private dragCamStart = { x: 0, y: 0 };
  private freeCam = false;
  // A3: camera tự quay về nhân vật ~1s sau khi thả nút rê chuột phải
  // (timestamp ms của this.time.now; 0 = không có lịch về). Cảm ứng
  // giữ hành vi cũ (freeCam ở lại tới khi người chơi di chuyển).
  private freeCamReturnAt = 0;
  // A3: một lần rê camera bằng chuột phải đang diễn ra (để pointerup
  // biết mà hẹn giờ quay về; chuột trái không bao giờ set cờ này).
  private rightDragging = false;
  private hudTimer = 0;
  private streetName = '';
  private mapBBox = { minX: -800, minY: -850, maxX: 800, maxY: 850 };
  private grassPatches: { x: number; y: number; w: number; h: number; c: number }[] = [];

  private buildingGrid = new Map<string, number[]>();
  private roadGrid = new Map<string, SegRef[]>();

  constructor() {
    super('MapScene');
  }

  preload(): void {
    this.load.json('map', 'maps/hoang-cau.json'); // real OSM data, Ho Hoang Cau
    this.load.json('zones_manifest', 'maps/zones.json');
    // PIXELLAB TRIAL: ninja spritesheets (only loaded in sprite mode)
    if (USE_PIXELLAB_NINJA) {
      for (const s of Object.values(NINJA_SHEETS)) {
        this.load.spritesheet(s.key, s.url, { frameWidth: 64, frameHeight: 64 });
      }
    }
    // GĐ21: 8-direction zombie, bike & held-weapon pixel sprite sheets
    if (USE_PIXEL_SPRITES) {
      for (const zs of Object.values(ZOMBIE_SHEETS)) {
        this.load.spritesheet(zs.key, zs.url, { frameWidth: SPRITE8_CELL, frameHeight: SPRITE8_CELL });
      }
      this.load.spritesheet(BIKE_SHEET.key, BIKE_SHEET.url, { frameWidth: SPRITE8_CELL, frameHeight: SPRITE8_CELL });
      this.load.spritesheet(WEAPON_HAND_SHEET.key, WEAPON_HAND_SHEET.url, { frameWidth: SPRITE8_CELL, frameHeight: SPRITE8_CELL });
    }
    // GĐ24: Hanoi 1993 survivor, 4 car types, 4 Hanoi trees & zombie corpses
    if (USE_WORLD_SPRITES) {
      this.load.spritesheet(SURVIVOR_SHEET.key, SURVIVOR_SHEET.path, { frameWidth: SURVIVOR_SHEET.frameW, frameHeight: SURVIVOR_SHEET.frameH });
      this.load.spritesheet(CAR_SHEET.key, CAR_SHEET.path, { frameWidth: CAR_SHEET.frameW, frameHeight: CAR_SHEET.frameH });
      this.load.spritesheet(TREE_SHEET.key, TREE_SHEET.path, { frameWidth: TREE_SHEET.frameW, frameHeight: TREE_SHEET.frameH });
      this.load.spritesheet(CORPSE_SHEET.key, CORPSE_SHEET.path, { frameWidth: CORPSE_SHEET.frameW, frameHeight: CORPSE_SHEET.frameH });
    }
    // GĐ43: Zomboid 2:1 isometric furniture & street/base props atlases
    if (USE_ZOMBOID_ATLAS) {
      this.load.spritesheet(FURNITURE_SHEET.key, FURNITURE_SHEET.path, { frameWidth: FURNITURE_SHEET.frameW, frameHeight: FURNITURE_SHEET.frameH });
      this.load.spritesheet(PROPS_SHEET.key, PROPS_SHEET.path, { frameWidth: PROPS_SHEET.frameW, frameHeight: PROPS_SHEET.frameH });
    }
    // GĐ44: real painted seamless Project Zomboid material textures (asphalt, sidewalk, water, roofs, plaster, gạch bông)
    // fix-nograss: grass texture removed — ground is flat color again.
    for (const tex of Object.values(ZOMBOID_MAT_TEXTURES)) {
      this.load.image(tex.key, tex.path);
    }
  }

  create(): void {
    const zoneOverride = this.registry.get('zoneMapOverride') as { zone: ZoneId; map: GameMap } | undefined;
    this.currentZone = zoneOverride?.map?.buildings ? zoneOverride.zone : 'hoang_cau';
    const data = (zoneOverride?.map?.buildings ? zoneOverride.map : this.cache.json.get('map')) as GameMap | null;
    if (!data || !data.buildings) {
      this.add
        .text(20, 20, 'Không tải được maps/hoang-cau.json', { fontFamily: UI_FONT, fontSize: '20px', color: '#ff5555' })
        .setScrollFactor(0);
      return;
    }
    this.map = data;
    this.buildGrids();
    this.buildGrassPatches();
    // GĐ16: ground cover layer (built once at load)
    this.worldCover = buildWorldCover(this.map);
    // GĐ10: reload audio settings (the menu may have changed them
    // after this scene was constructed at game boot)
    this.sfx.reloadSettings();
    // GĐ10: deterministic trees on grass (graphics debt) + their
    // collision grid (a tree trunk blocks movement, like in Zomboid)
    this.trees = scatterTrees(this.map);
    this.treeGrid = new Map();
    for (const t of this.trees) {
      // FIX (world-variety): the grid was built with /100 but treesNear
      // looks up with TREE_CELL (= 50), so the lookup found 0/180 trees
      // and trunks never blocked movement. Build with TREE_CELL.
      const k = `${Math.floor(t.x / TREE_CELL)},${Math.floor(t.y / TREE_CELL)}`;
      const list = this.treeGrid.get(k);
      if (list) list.push(t);
      else this.treeGrid.set(k, [t]);
    }
    // world variety: street props + shopfront looks (deterministic)
    this.props = scatterProps(this.map, this.trees);
    // GĐ16: surface details (deterministic scatter)
    this.surface = scatterSurfaceDetails(this.map);
    // GĐ46: erosion — build the stage-filtered ground layer + weed
    // tufts for the current day (applySaveData rebuilds them again
    // with the stored stage for a loaded run)
    this.rebuildErosion();
    // GĐ27: clipped water/river, bridges, crosswalks, Hanoi 1993 streetscape & landmark pins
    this.cachedStreetPoles = null;
    this.mapDetails = buildHanoiMapDetails(this.map, this.mapBBox, this.getStreetPoles());
    this.propGrid = new Map();
    for (const p of this.props) {
      if (p.r <= 0) continue; // walk-through decorations need no grid
      const k = `${Math.floor(p.x / PROP_CELL)},${Math.floor(p.y / PROP_CELL)}`;
      const list = this.propGrid.get(k);
      if (list) list.push(p);
      else this.propGrid.set(k, [p]);
    }
    this.shopfronts = computeShopfronts(this.map);
    this.spawnOnRoad();
    // GĐ1: fresh run state (scene.restart() re-runs create, so this resets)
    this.health = SURVIVAL.maxHealth;
    this.hunger = SURVIVAL.maxHunger;
    this.thirst = SURVIVAL.maxThirst;
    this.fatigue = SURVIVAL.maxFatigue;
    this.clockMin = SURVIVAL.startMinutes;
    this.zombies = [];
    this.pickups = [];
    this.kills = 0;
    this.attackCd = 0;
    this.swingT = 0;
    this.shotT = 0;
    this.lastGunNoticeAt = 0;
    this.flashA = 0;
    this.gameOver = false;
    // GĐ13: skill books — a fresh run has read nothing (a continued
    // run restores them in applySaveData, which runs after create()).
    this.booksRead = freshBooksRead();
    this.readProgress = {};
    // GĐ45: VHS tapes — a fresh run has watched nothing (a continued
    // run restores them in applySaveData, which runs after create()).
    this.vhsWatched = freshVhsWatched();
    this.vhsProgress = {};
    // GĐ62: press — a fresh run has read nothing and set no alarm (a
    // continued run restores them in applySaveData, after create()).
    this.newspaperRead = false;
    this.magazinesRead = freshMagazinesRead();
    this.pressProgress = {};
    this.alarmHour = null;
    // GĐ47: exercise — a fresh run has no muscle strain and no
    // half-finished set (a continued run restores them in applySaveData)
    this.exercise = freshExerciseState();
    // GĐ51: weight — a fresh run starts at 80 kg with an empty calorie
    // tally for day 1 (a continued run restores it in applySaveData)
    this.weight = freshWeightState();
    // GĐ58: sleep quality — a fresh run has no rough nights and no
    // sleep spot yet (a continued run restores roughNights in
    // applySaveData; the spot is re-classified on the next sleep)
    this.sleepSpot = 'bed';
    this.roughNights = 0;
    // GĐ54: mood — a fresh run is neither bored nor unhappy (a continued
    // run restores it in applySaveData)
    this.mood = freshMoodState();
    // GĐ56: smoking — a fresh run never smoked (a continued run
    // restores it in applySaveData; a Smoker loading an old save
    // counts as just smoked, see applySaveData)
    this.smoking = freshSmokingState();
    // GĐ60: blood — a fresh run starts clean (a continued run
    // restores it in applySaveData; old saves load at 0)
    this.blood = freshBloodState();
    // GĐ65: drunkenness — a fresh run starts sober (a continued run
    // restores it in applySaveData; old saves load at 0)
    this.alcohol = freshAlcoholState();
    // e2e-audit: reset the autosave watermark for a fresh run — after
    // scene.restart() ("Chơi lại") it kept the dead run's last autosave
    // hour, so a restarted run that died in the 09:00 hour would not
    // autosave until 10:00. (Continued runs set it again in
    // applySaveData, which runs after create().)
    this.lastAutosaveHour = -1;
    // GĐ11: which buildings are police stations (armoury loot) — fixed
    // per map, computed once from the POI data (see firearms.ts)
    this.policeBuildings = policeBuildingIndices(this.map);
    // GĐ2: fresh run state — new run seed (loot differs per run),
    // empty inventory except the starting katana, all doors closed,
    // no interiors generated yet, no panel open
    this.runSeed = (Date.now() % 2147483647) >>> 0;
    this.inventory = new Inventory();
    const katana = makeItem('katana');
    this.inventory.add(katana);
    this.equippedWeapon = katana;
    // GĐ82: every new character also starts with a 9mm pistol (user
    // request 2026-12-07) — the katana stays the universal starting
    // weapon, the pistol is added on top of it. Loaded magazine (15
    // rounds in the gun — the same pre-loaded mechanism looted guns
    // use, see firearms.ts) + 15 loose rounds in the bag = 2
    // magazines' worth. Weight: 1.0 kg gun + 0.15 kg ammo — the
    // heaviest occupation kit (mechanic, 3.2 kg) still totals ~5.9
    // kg, under even the 8 kg minimum capacity (weak trait).
    // Fresh runs only: applySaveData overwrites the inventory for
    // continued runs.
    const pistol = makeItem('pistol_9mm');
    pistol.ammo = ITEM_DEFS.pistol_9mm.magSize ?? 15;
    this.inventory.add(pistol);
    this.inventory.add(makeItem('ammo_9mm', undefined, 15));
    // fix-balance (B1 + B4): every new character also starts with
    // food, water and a flashlight — the old kit had NO food or
    // water at all, so the (then 10-hour) thirst clock started
    // ticking on an empty stomach. 1 canned food (+30 hunger) +
    // 1 water bottle (+40 thirst) + 1 flashlight (night light from
    // minute one, B4). Weight: 0.6 + 1.0 + 0.4 = 2.0 kg. Total kit
    // is now katana 1.5 + pistol 1.0 + ammo 0.15 + 2.0 = 4.65 kg;
    // the heaviest occupation kit (mechanic, 3.2 kg) still totals
    // ~7.85 kg, under even the 8 kg minimum capacity (Weak trait).
    // (A second can was considered and dropped on weight: 2 cans
    // would push the Weak + mechanic total to ~8.45 kg, over the
    // cap — one can plus the slower 24h hunger drain is enough to
    // reach the first loot.) Fresh runs only, like the pistol.
    this.inventory.add(makeItem('canned_food'));
    this.inventory.add(makeItem('water'));
    this.inventory.add(makeItem('flashlight'));
    this.interiors = new Map();
    this.doorCache = new Map();
    this.doorOpen = new Map();
    // GĐ13: fresh alarm state — no house spent, no siren wailing
    // (applySaveData, below, restores a loaded run's alarms)
    this.alarms = freshAlarmState();
    this.alarmNoiseT = 0;
    this.sfx.setAlarmLevel(0);
    this.containerLoot = new Map();
    // GĐ13: fresh run — no container has been looted yet, and the
    // respawn sweep starts from the first game-hour
    this.containerLooted = new Map();
    this.lastLootRespawnHour = -1;
    this.groundItems = [];
    // GĐ13: fresh corpse state — no bodies from the last run
    this.corpses = [];
    this.corpseNextId = 1;
    this.openCorpse = null;
    // GĐ14: fresh fire state — no fires from the last run (pools and
    // burning corpses are transient anyway; campfires are saved)
    this.campfires = [];
    this.campfireNextId = 1;
    // GĐ15: traps are saved too — a fresh run starts with none
    this.traps = [];
    this.trapNextId = 1;
    this.firePools = [];
    this.firePoolNextId = 1;
    this.burningCorpses = new Map();
    this.cookFireId = null;
    this.currentBuilding = -1;
    this.invOpen = false;
    this.openContainer = null;
    this.selPanel = 'inv';
    this.selIndex = 0;
    this.scrollOffset = 0;
    this.panel = null;
    this.nearestInteract = null;
    this.notice = '';
    this.noticeT = 0;
    // GĐ3: fresh horde / noise / population state
    this.hordes = [];
    this.noises = [];
    this.respawnT = POP.respawnInterval;
    this.bleeding = false;
    // GĐ4: fresh crafting / carpentry / safehouse state
    this.barricades = new Map();
    this.built = [];
    this.craftOpen = false;
    this.craftSel = 0;
    this.craftPanel = null;
    this.craftPanelRect = { x: 0, y: 0, w: 0, h: 0 };
    this.openCrate = null;
    this.timed = null;
    this.placing = null;
    this.sleeping = false;
    this.sleepWakeMin = 0;
    this.sleepAlarmHour = null;
    this.sleepOverlay = null;
    this.deathPanel = null;
    this.nearestDismantle = null;
    this.nearestBarricade = null;
    // GĐ5: fresh cooking / farming state
    this.plots = new Map();
    this.cookOpen = false;
    this.cookSel = 0;
    this.cookPanel = null;
    this.cookStove = -1;
    this.plotOpen = null;
    this.plotSel = 0;
    this.plotPanel = null;
    this.plotActions = [];
    // GĐ6: fresh medical state — no wounds, no infection, no pain
    this.medical = freshMedical();
    this.healthOpen = false;
    this.healthSel = 0;
    this.healthPanel = null;
    this.healthWoundCount = 0;
    this.deathCause = null;
    // GĐ7: fresh character — the creation choice comes from the registry
    // (CreationScene wrote it; scene.restart() keeps it, so "Chơi lại"
    // replays the SAME character; "Nhân vật mới" goes back to creation).
    // Starting skills / traits come from the occupation + traits; the
    // katana stays the universal starting weapon, the occupation kit
    // is handed out on top of it.
    // GĐ10: difficulty comes from the menu (registry 'difficulty',
    // default Normal). A continued run overrides the character with
    // the SAVED one (registry 'character' may hold an older run's
    // character) and is applied at the end of create(), after the
    // fresh spawns (applySaveData overwrites them).
    this.difficulty = difficultyById(this.registry.get('difficulty') as string | undefined);
    const saved = this.registry.get('continueSave') as SaveData | undefined;
    this.loadedSave = saved ?? null;
    this.registry.remove('continueSave'); // apply once — scene.restart() must not re-apply it
    // fix-tutorial-rebind (A9): đọc keymap đổi phím đã lưu (localStorage).
    this.keymap = loadKeymap();
    // fix-tutorial-rebind (B5): run mới thì tutorial bật; load save thì
    // khôi phục tiến độ dở dang — save CŨ không có trường tutorial thì
    // không hiện (coi như đã qua giai đoạn tân thủ).
    this.tutorial = this.loadedSave
      ? tutorialFromSave(this.loadedSave.run.tutorial)
      : freshTutorialState();
    // GĐ10: a continued run keeps its ORIGINAL seed — shutoffs, car
    // spawns and the weather timeline are all derived from it, so the
    // seed must be swapped in BEFORE they are rolled below.
    if (this.loadedSave) this.runSeed = this.loadedSave.run.runSeed;
    // GĐ13: corpse loot rolls are deterministic per run (seeded from
    // the final runSeed — after the continued-run override above)
    this.corpseRng = mulberry32((this.runSeed ^ 0x434f5250) >>> 0);
    // GĐ15: trap catch rolls (seeded per run, like the corpse loot)
    this.trapRng = mulberry32((this.runSeed ^ 0x74726170) >>> 0);
    const choice =
      this.loadedSave?.run.character ??
      (this.registry.get('character') as CharacterChoice | undefined) ??
      defaultCharacter();
    if (this.loadedSave) this.registry.set('character', this.loadedSave.run.character);
    this.character = buildCharacter(choice);
    // GĐ59: weight traits set the starting weight (Underweight 55 /
    // Overweight 105 / Obese 110 kg — the GĐ51 band penalty applies
    // from day one); a continued run restores the saved kilos in
    // applySaveData, which runs after create().
    this.weight = freshWeightState(startingWeightKg(this.character.choice.traitIds));
    this.sneaking = false;
    this.panic = 0;
    this.skillsOpen = false;
    this.skillsPanel = null;
    this.skillsPanelRect = { x: 0, y: 0, w: 0, h: 0 };
    this.shirtColor = this.character.choice.shirtColor;
    this.accentColor = this.character.choice.accentColor;
    this.inventory.baseCapacity = carryCapacity(
      skillLevel(this.character.skills, 'strength'),
      this.character.effects.has('strong'),
      this.character.effects.has('weak'),
    );
    for (const [id, count] of this.character.occupation.items) {
      for (let i = 0; i < count; i++) this.inventory.add(makeItem(id));
    }
    // GĐ56: a Smoker starts with a pack of cigarettes + a lighter
    // (Zomboid: Smokers start with cigarettes and a lighter).
    if (this.character.effects.has('smoker')) {
      this.inventory.add(makeItem('cigarettes', undefined, SMOKING.packSize));
      this.inventory.add(makeItem('lighter'));
    }
    // GĐ8: fresh weather / power / water / generator / radio state.
    // The shutoff days are rolled once per run (Zomboid sandbox 0-30
    // days); the weather timeline is seeded per day from the run seed,
    // so the radio forecast for tomorrow is always right.
    this.weatherCache = new Map();
    this.shutoffs = rollShutoffs(mulberry32(this.runSeed));
    this.powerAnnounced = false;
    this.waterAnnounced = false;
    this.powerWarned = false;
    this.waterWarned = false;
    // GĐ12: helicopter event schedule — first event day 6-9 (seeded by
    // runSeed, so it is stable per run); repeats roll when one ends.
    // applySaveData overwrites this for a loaded run.
    const heliFirst = nextEventAfter(this.runSeed, 1);
    this.heliNextIndex = heliFirst.index;
    this.heliNextMin = eventStartMin(heliFirst.day, heliFirst.hour);
    this.heliWarned = false;
    this.heliFlight = null;
    this.heliNoiseT = 0;
    this.heliLevel = -1;
    this.wetness = 0;
    this.bodyTemp = 37;
    this.generators = [];
    this.sensors = [];
    this.sensorScanT = 0;
    this.genNoiseT = 0;
    this.radioOn = false;
    this.radioMin = 0;
    this.broadcast = '';
    this.lastForecastDay = 0;
    this.rainDrops = [];
    this.snowFlakes = [];
    // GĐ9: fresh vehicle state — cars are re-rolled per run (seeded),
    // gas stations start with a full 500-unit supply each
    this.cars = [];
    this.driving = null;
    this.openCar = null;
    this.carNoiseT = 0;
    this.nearPumpIdx = null;
    this.fuelPumps = [];
    for (let i = 0; i < this.map.pois.length; i++) {
      const p = this.map.pois[i];
      if (p.kind !== 'fuel') continue;
      // the POI point itself can sit inside a building footprint (one
      // of the four stations does) — nudge it to the nearest road so
      // the player can actually reach the pump
      let px = p.x;
      let py = p.y;
      if (this.insideBuilding(px, py) >= 0 || insideAnyWater(this.map, px, py)) {
        const rp = nearestRoadPoint(this.map, px, py);
        px = rp.x;
        py = rp.y;
      }
      this.fuelPumps.push({ x: px, y: py, poiIdx: i, supply: VEHICLES.stationSupply });
    }
    // horde-centre candidates are a pure function of the map: compute
    // once per run (cheap) for horde placement and migration targets
    this.hordeCandidates = hordeCenterCandidates(this.map);
    // GĐ16: block id per building (by footprint centroid) — the loot
    // multiplier in lootFor/refillContainer reads this, not blockAt
    // per container (1970 point-in-polygon tests once, not per roll).
    this.buildingBlock = this.map.buildings.map((b) => {
      const c = polyCentroid(b.poly);
      return blockAt(c.x, c.y)?.id ?? null;
    });
    // zombie-density2: road samplers — the length-weighted road index
    // (map-only) and the sector-balanced ring index (needs the spawn
    // point, already set by spawnOnRoad() above). Built before
    // spawnZombies() so the first spawns use them.
    this.roadIndex = buildRoadIndex(this.map);
    this.ringIndex = buildRingIndex(this.map, this.player.x, this.player.y);
    this.spawnZombies();
    this.spawnRabbits();
    this.spawnDeer(); // GĐ75: deer spawn with the rabbits
    this.spawnFawns(); // GĐ78: fawns spawn with the deer (next to a doe when possible)
    this.spawnPickups();
    // GĐ9: parked cars along the roadsides (seeded per run, so the
    // layout is stable inside one run and different across runs)
    this.cars = spawnCars(this.map, mulberry32(this.runSeed ^ 0xca29), this.player.x, this.player.y);
    // GĐ22: reload graphics quality preset cleanly per run
    this.gfxSettings = loadGraphicsSettings(this.hasTouchDevice());
    this.gfxPreset = graphicsPreset(this.gfxSettings.quality);
    this.gfxClockSec = 0;
    this.bloodDecals = [];
    this.bloodTrail = []; // GĐ76: a fresh run starts with a clean ground
    this.bloodTrailNextId = 1;
    this.vfxParticles = [];
    this.moodleContainer = null;
    this.hotbarContainer = null;
    this.lastMoodleHotbarSig = '';
    this.zombieDownT = new WeakMap<Zombie, number>();
    this.lastMetaSlot = Math.floor(this.clockMin / 360);
    this.unlockedMilestones = new Set<string>();
    this.hasRiddenBike = false;
    this.npcDialogOpen = false;
    this.npcDialogPanel = null;
    this.npcDialogRect = { x: 0, y: 0, w: 0, h: 0 };
    this.victoryOpen = false;
    this.victoryPanel = null;
    this.zombieRoles = new WeakMap<Zombie, ZombieRole>();
    this.challengeMode = (this.registry.get('challengeMode') as ChallengeModeId | undefined) ?? 'standard';
    this.npcs = spawnHanoiNpcs(this.map, this.runSeed, 8);
    this.extraction = initExtractionState(this.map);
    // GĐ33: apply selected challenge mode starting rules (only on fresh runs, not loaded saves)
    if (!this.loadedSave && this.challengeMode !== 'standard') {
      const ch = CHALLENGE_MODES[this.challengeMode];
      this.clockMin = ch.startHour * 60;
      if (ch.powerOffAtStart) this.shutoffs.powerDay = 1;
      if (ch.noCars) this.cars = [];
      if (ch.startWound) addWound(this.medical, 'laceration', 'armL', this.clockMin, () => 1);
      for (const defId of ch.extraItems) {
        if (ITEM_DEFS[defId]) this.inventory.add(makeItem(defId, this.clockMin));
      }
      this.showNotice(`Chế độ thử thách: ${ch.name} — ${ch.desc}`);
    }
    this.landmarkBannerText = this.add
      .text(0, 0, '', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#f4e6b8',
        backgroundColor: 'rgba(20,24,20,0.9)',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(1045)
      .setVisible(false);
    // GĐ17–GĐ18: reset multi-story, windows, FOV & fog state on scene.restart()
    this.playerFloor = 0;
    this.windowStates.clear();
    this.windowsCache.clear();
    this.stairwellsCache.clear();
    this.sheetRopes = [];
    this.nearestWindow = null;
    this.exploredCells.clear();
    this.soundRipples = [];
    this.cachedStreetPoles = null;
    this.cachedOccluders = [];
    this.occluderTick = 0;
    this.exploreTick = 0;
    // GĐ19: Hanoi 1993 two-wheelers (bicycle / Cub 81 / Minsk) + landmarks
    this.bikes = spawnHanoiBikes(this.map, this.runSeed, 32);
    this.ridingBike = null;
    this.landmarksByBuilding = new Map(classifyHanoiLandmarks(this.map).map((lm) => [lm.bIdx, lm]));
    this.zoneTravelling = false;
    this.zoneManifest = parseManifest(this.cache.json.get('zones_manifest'));
    this.zonePortals = findZonePortals(this.map, this.zoneManifest, this.currentZone);
    // GĐ37–GĐ40: initialize Living Colony, Hanoi Typhoon/Floods, 1972 Bunkers & Siege state
    this.colony = freshColonyState();
    this.typhoon = initTyphoonState(this.map, this.runSeed);
    this.bunkers = spawnHanoiBunkers(this.map, this.runSeed);
    this.siege = freshSiegeState();
    this.zombieSpecials = new WeakMap<Zombie, SpecialInfectedKind>();
    this.screamerCd = new WeakMap<Zombie, number>();
    this.colonyPanelOpen = false;
    this.colonyPanel = null;
    this.colonyPanelRect = { x: 0, y: 0, w: 0, h: 0 };
    // GĐ20: survivor safehouses (pre-barricaded doors) + optional shared-world legacy restore
    this.worldMapOpen = false;
    this.worldMapPanel = null;
    this.worldMapPanelRect = { x: 0, y: 0, w: 0, h: 0 };
    this.mapNotes = [];
    this.mapNoteNextId = 1;
    this.safehouses = pickSafehouses(this.map, this.runSeed, 5);
    this.safehouseByBuilding = new Map(this.safehouses.map((s) => [s.bIdx, s]));
    for (const sh of this.safehouses) {
      const bs = this.barricadeOf(sh.bIdx);
      if (bs.planks === 0) {
        addPlank(bs);
        addPlank(bs);
        addPlank(bs);
      }
    }
    this.legacyZombies = [];
    if (this.registry.get('continueLegacyWorld')) {
      this.registry.set('continueLegacyWorld', false);
      const leg = readLegacyWorld();
      if (leg) this.applyLegacyWorld(leg);
    }

    this.gfx = this.add.graphics();
    this.gfx.setDepth(0);
    // GĐ23: subtle procedural pixel-grain texture baked once for ground depth
    this.initGroundGrainTexture();
    // PIXELLAB TRIAL: top world layer (depth 2) + the sprite (depth 1)
    // between the two layers, so the player keeps its exact Y-sort
    // place: items with depth <= the player's draw in gfx (below the
    // sprite), items after the player draw in gfxTop (above it).
    this.gfxTop = this.add.graphics().setDepth(2);
    // GĐ42: world-space raycasted FOV shadow shroud (above world sprites, below HUD/night lighting)
    this.fovGfx = this.add.graphics().setDepth(3.2);
    // GĐ44: Chunked Painted Terrain & Per-Building Painted Texture Cache + door overlays
    this.terrainChunks?.destroy();
    this.buildingCache?.destroy();
    this.terrainChunks = new TerrainChunkManager(this);
    this.buildingCache = new BuildingTextureCache(this);
    this.doorUnderGfx = this.add.graphics().setDepth(0.94);
    this.doorOverGfx = this.add.graphics().setDepth(2.94);
    if (USE_PIXELLAB_NINJA) {
      this.ninjaSprite = this.add
        .image(0, 0, NINJA_SHEETS.idle.key)
        .setOrigin(NINJA_ORIGIN_X, NINJA_ORIGIN_Y)
        .setScale(NINJA_SCALE)
        .setDepth(1)
        .setVisible(false);
    }
    // GĐ21: reset sprite pools & create held weapon overlay
    this.zombieSpritePool = [];
    this.bikeSpritePool = [];
    this.carSpritePool = [];
    this.treeSpritePool = [];
    this.corpseSpritePool = [];
    this.furnSpritePool = [];
    this.propSpritePool = [];
    this.weaponHandSprite =
      USE_PIXEL_SPRITES && this.textures.exists(WEAPON_HAND_SHEET.key)
        ? this.add
            .image(0, 0, WEAPON_HAND_SHEET.key, 0)
            .setOrigin(SPRITE8_ORIGIN_X, SPRITE8_ORIGIN_Y)
            .setScale(SPRITE8_SCALE)
            .setDepth(1.2)
            .setVisible(false)
        : null;
    const cam = this.cameras.main;
    // uiux-fix (4): reset zoom về mặc định mỗi lần create — field
    // initializer chỉ chạy lúc construct, còn scene.restart() sau khi
    // chết dùng lại instance nên zoom cũ (đã bị wheel đổi lén khi
    // panel mở) giữ nguyên qua lần chơi mới.
    this.zoom = DEFAULT_ZOOM;
    cam.setZoom(this.zoom);
    if (this.hasTouchDevice()) {
      this.zoom = initialZoomForDevice(true, this.scale.width, DEFAULT_ZOOM);
      cam.setZoom(this.zoom);
    }
    cam.setBackgroundColor('#20241f');
    // snap the camera onto the player immediately (no startFollow lerp drift)
    const spawn = worldToScreen(this.player.x, this.player.y, 0);
    cam.centerOn(spawn.x, spawn.y);
    this.camTarget.x = spawn.x;
    this.camTarget.y = spawn.y;

    // A3: chuột phải rê camera nên phải tắt menu ngữ cảnh của trình
    // duyệt (không thì giữ chuột phải kéo sẽ bật menu thay vì rê).
    this.input.mouse?.disableContextMenu();
    // drag-to-pan: grab the map and drag to look around (mouse + touch).
    // While dragging (or after, until the player moves) the camera stays
    // where it was dragged instead of snapping back to the player.
    // GĐ2: clicks on the inventory panel are NOT drags / attacks.
    // GĐ4: a click while asleep wakes the player instead of dragging.
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      // fix1: đang tạm dừng thì tap màn hình không làm gì cả (không
      // drag map, không đánh, không pinch) — chỉ nút trên bảng TẠM DỪNG
      // (interactive riêng) mới được bấm.
      if (this.paused) return;
      // fix-touch-portrait: KHÔNG còn chặn portrait ở đây nữa — màn dọc
      // chơi được (joystick nổi + layout xếp chồng); chỉ còn banner gợi
      // ý xoay máy nhỏ ở mép trên (RotateOverlay hint mode).
      if (this.sleeping) {
        this.wakeUp('Đã dậy');
        return;
      }
      // fix-interact-loot (A4): menu chuột phải là modal — bấm vào menu
      // do dòng của nó xử lý; bấm ra ngoài thì đóng menu và nuốt luôn
      // click đó (không drag map / không đánh); chuột phải lần nữa cũng
      // chỉ đóng, không mở lại ở chỗ mới.
      if (this.contextMenuOpen) {
        if (this.pointerInContextMenu(pointer.x, pointer.y)) return;
        this.closeContextMenu();
        return;
      }
      if (pointer.rightButtonDown()) {
        this.openContextMenuAt(pointer.x, pointer.y);
        return;
      }
      if (this.anyPanelOpen() && this.pointerOnPanel(pointer.x, pointer.y)) return;
      // FLOAT PROMPT: bấm/chạm vào nhãn nổi thì làm luôn việc đó (không
      // drag/đánh nữa) — kiểm tra TRƯỚC touchOverlay và drag-pan, theo
      // mẫu hit test thủ công của eye-fix2.
      if (this.tapFloatPrompt(pointer.x, pointer.y)) return;
      // A3: chuột trái CHỈ đánh, chuột phải mới rê camera; cảm ứng giữ
      // nguyên (1 ngón rê, tap = đánh). Nút giữa / nút khác: bỏ qua.
      const isTouch = pointer.wasTouch;
      const isRight = !isTouch && pointer.rightButtonDown();
      if (!isTouch && !pointer.leftButtonDown() && !isRight) return;
      // Mobile (eye-fix2): tap lên nút/joystick/pill cảm ứng được giải
      // quyết bằng hit test thủ công theo tọa độ màn hình
      // (TouchOverlay.handlePointerDown) — KHÔNG dùng hitArea của Phaser
      // nữa (bug nút II: chỉ bấm được ở tâm dù đã đồng bộ radius).
      // Trả true = overlay đã "ăn" tap (không drag/đánh nữa).
      if (this.touchControlsOn && this.touchOverlay?.isVisible()) {
        if (this.touchOverlay.handlePointerDown(pointer)) return;
      }
      // Mobile: ngón thứ 2 hủy drag và bắt đầu pinch zoom. Chỉ ngón
      // cảm ứng mới vào mapPointers (chuột không pinch; để chuột vào
      // đây thì 1 chạm + 1 click phải sẽ pinch nhầm).
      if (isTouch) {
        this.mapPointers.set(pointer.id, { x: pointer.x, y: pointer.y });
        if (this.mapPointers.size === 2) {
          this.dragging = false;
          this.pointerDownButton = false;
          const pts = [...this.mapPointers.values()];
          this.pinchPrevDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          return;
        }
      }
      // remember the press for click-vs-drag (a quick tap = katana attack)
      this.pointerDownAt = this.time.now;
      this.pointerDownX = pointer.x;
      this.pointerDownY = pointer.y;
      if (isTouch || isRight) {
        // rê camera: 1 ngón cảm ứng (như cũ) hoặc giữ chuột phải + kéo
        this.dragging = true;
        this.freeCam = true;
        this.freeCamReturnAt = 0; // rê tiếp thì hủy lịch quay về cũ
        this.dragStart.x = pointer.x;
        this.dragStart.y = pointer.y;
        this.dragCamStart.x = this.camTarget.x;
        this.dragCamStart.y = this.camTarget.y;
        this.rightDragging = isRight;
        this.pointerDownButton = !isRight; // chuột phải nhả ra không đánh
      } else {
        // chuột trái PC: chỉ ghi lại để pointerup tính tap-đánh, KHÔNG
        // bật dragging/freeCam nữa (trước đây click trái cũng rê map).
        this.pointerDownButton = true;
      }
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      // Mobile: pinch 2 ngón zoom (như lăn chuột); ngón trên joystick
      // không vào mapPointers nên không pinch nhầm với joystick.
      if (this.mapPointers.has(pointer.id)) {
        this.mapPointers.set(pointer.id, { x: pointer.x, y: pointer.y });
        if (this.mapPointers.size === 2) {
          const pts = [...this.mapPointers.values()];
          const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          this.zoom = pinchZoom(this.pinchPrevDist, d, this.zoom);
          this.cameras.main.setZoom(this.zoom);
          this.pinchPrevDist = d;
          return;
        }
      }
      if (!this.dragging) return;
      const z = this.cameras.main.zoom;
      this.camTarget.x = this.dragCamStart.x - (pointer.x - this.dragStart.x) / z;
      this.camTarget.y = this.dragCamStart.y - (pointer.y - this.dragStart.y) / z;
    });
    const endDrag = (pointer: Phaser.Input.Pointer): void => {
      // Mobile: dọn pinch. (Nhả phím nút/pill cảm ứng do overlay tự làm
      // trong handlePointerUp — eye-fix2.)
      this.mapPointers.delete(pointer.id);
      if (this.mapPointers.size < 2) this.pinchPrevDist = 0;
      // quick tap without dragging = attack (CHỈ mouse left-click —
      // fix-touch-portrait: touch tap không đánh nữa, xem dưới)
      // GĐ2: taps on the inventory panel never attack
      // GĐ5: same for the cooking / plot panels
      if (this.anyPanelOpen() && this.pointerOnPanel(pointer.x, pointer.y)) {
        this.pointerDownButton = false;
        this.dragging = false;
        return;
      }
      // fix-touch-portrait: tap CẢM ỨNG (chạm rồi nhả nhanh, không kéo)
      // KHÔNG còn đánh nữa — cầm súng mà tap nhầm là bắn 1 viên, ồn
      // 60m. Tap chỉ rê camera/chọn; đánh chỉ qua nút ĐÁNH (nút cảm
      // ứng) hoặc phím J / click chuột. pointer.wasTouch phân biệt
      // tap cảm ứng với click chuột (chuột vẫn tap-đánh như cũ).
      if (this.pointerDownButton && !pointer.wasTouch && this.time.now - this.pointerDownAt < 350) {
        const moved = Math.hypot(pointer.x - this.pointerDownX, pointer.y - this.pointerDownY);
        if (moved < 8) this.attack();
      }
      // A3: thả nút rê chuột phải thì hẹn camera quay về nhân vật sau
      // ~1s (nếu không rê tiếp / không di chuyển). Cảm ứng không hẹn
      // (giữ hành vi cũ: freeCam ở lại tới khi di chuyển).
      if (this.rightDragging) {
        this.freeCamReturnAt = this.time.now + 1000;
        this.rightDragging = false;
      }
      this.pointerDownButton = false;
      this.dragging = false;
    };
    this.input.on('pointerup', endDrag);
    this.input.on('pointerupoutside', endDrag);
    // uiux-fix (2): pointercancel — OS ngắt touch (cuộc gọi đến, cử
    // chỉ hệ thống) thì Phaser bắn pointercancel chứ không bắn
    // pointerup; không đăng ký thì drag camera / tap kẹt lại. Nhả
    // pointercancel KHÔNG được tính là tap-đánh (không gọi attack —
    // endDrag chỉ attack khi pointerup thật và <350ms; ở đây ta chỉ
    // dọn trạng thái drag/pinch).
    this.input.on('pointercancel', (pointer: Phaser.Input.Pointer): void => {
      this.mapPointers.delete(pointer.id);
      if (this.mapPointers.size < 2) this.pinchPrevDist = 0;
      // A3: như pointerup nhưng không tính tap-đánh; rê chuột phải bị
      // ngắt thì vẫn hẹn quay về như thả nút thường.
      if (this.rightDragging) {
        this.freeCamReturnAt = this.time.now + 1000;
        this.rightDragging = false;
      }
      this.pointerDownButton = false;
      this.dragging = false;
    });

    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys(
        'W,A,S,D,UP,DOWN,LEFT,RIGHT,ZERO,ONE,TWO,THREE,FOUR,FIVE,SIX,SEVEN,EIGHT,NINE,SHIFT,SPACE,ENTER,TAB,ESC,J,E,I,C,B,N,F,G,V,H,K,R,P,T,Y,L,M,O,Z,U,Q,X,F1,F2,F3,F4,F5,F6,F7,F8,F9,F10,F11,F12,CTRL',
      ) as Record<string, Phaser.Input.Keyboard.Key>;
      // UI polish: F9 toggles the debug overlay (FPS / position / map counts)
      kb.on('keydown-F9', () => {
        this.debugHud = !this.debugHud;
        this.showNotice(this.debugHud ? 'Hiện thông tin debug (F9 để ẩn)' : 'Đã ẩn thông tin debug');
      });
    }
    this.input.on('wheel', (_p: Phaser.Input.Pointer, _o: unknown[], _dx: number, dy: number) => {
      // fix-touch-portrait: KHÔNG còn chặn zoom/scroll ở portrait nữa —
      // màn dọc chơi được, wheel vẫn zoom như màn ngang.
      // uiux-fix (4): định tuyến qua wheelRoute (src/controls.ts) —
      // panel Kỹ năng / Luống / tạm dừng NUỐT wheel; trước đây chúng
      // rơi xuống nhánh zoom camera ở cuối, làm camera thu nhỏ lén
      // sau khi đóng panel (và không trở lại mức cũ).
      switch (wheelRoute({
        invOpen: this.invOpen, craftOpen: this.craftOpen, healthOpen: this.healthOpen,
        cookOpen: this.cookOpen, skillsOpen: this.skillsOpen,
        plotOpen: this.plotOpen !== null, paused: this.paused,
      })) {
        // GĐ2: wheel scrolls the inventory panel while it is open
        case 'inv': {
          this.scrollOffset = Math.max(0, this.scrollOffset + (dy > 0 ? 1 : -1));
          this.buildPanel();
          return;
        }
        // uiux-hud: wheel scrolls the craft list (px) / wound list
        // (rows) while those panels are open — the panels reflow
        // instead of shrinking their text.
        case 'craft': {
          const L = craftPanelLayout(
            this.scale.height,
            RECIPES.filter((r) => !r.buildKind).length,
            RECIPES.filter((r) => r.buildKind).length,
          );
          this.craftScrollPx = Phaser.Math.Clamp(this.craftScrollPx + (dy > 0 ? 30 : -30), 0, L.maxScrollPx);
          this.buildCraftPanel();
          return;
        }
        case 'health': {
          const L = healthPanelLayout(
            this.scale.height,
            statusLines(this.medical, this.clockMin).length,
            this.medical.wounds.length,
          );
          this.healthScroll = Phaser.Math.Clamp(
            this.healthScroll + (dy > 0 ? 1 : -1),
            0,
            Math.max(0, this.medical.wounds.length - L.visibleWounds),
          );
          this.buildHealthPanel();
          return;
        }
        // uiux-hud: the cook list scrolls the same way as the craft list.
        case 'cook': {
          // GĐ71: the scroll clamp uses the visible (unlocked) count.
          const cookList = COOK_RECIPES.filter((r) => !isMagazineLocked(r, this.magazinesRead));
          const L = cookPanelLayout(this.scale.height, cookList.length);
          this.cookScrollPx = Phaser.Math.Clamp(this.cookScrollPx + (dy > 0 ? 30 : -30), 0, L.maxScrollPx);
          this.buildCookPanel();
          return;
        }
        case 'swallow':
          return;
        case 'zoom':
          this.zoom = Phaser.Math.Clamp(this.zoom * (dy > 0 ? 0.9 : 1.11), 0.4, 2.5);
          cam.setZoom(this.zoom);
          return;
      }
    });

    // UI polish: near-opaque backing (the map must not bleed through),
    // 15px sans with proper diacritics, anchored to the true corner.
    this.hud = this.add
      .text(HUD_X, HUD_Y, '', {
        fontFamily: UI_FONT,
        fontSize: `${HUD_FONT_PX}px`,
        color: '#ffffff',
        backgroundColor: HUD_BG,
        padding: { x: 10, y: 8 },
      })
      .setScrollFactor(0)
      .setDepth(1000);
    // UI polish: bottom hint bar (controls) — the 5 shortcut lines used
    // to live inside the top-left HUD and made it a giant block.
    this.hintText = this.add
      .text(0, 0, '', {
        fontFamily: UI_FONT,
        fontSize: `${HINT_FONT_PX}px`,
        color: '#ffffff',
        backgroundColor: HINT_BG,
        padding: { x: 12, y: 7 },
      })
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(1000);
    // uiux-hud: context strip — the transient `> E:` / panic / alarm
    // prompts, bottom-centre above the hint bar (desktop only; touch
    // has the pills). Same font size as the HUD (15px base).
    this.ctxText = this.add
      .text(0, 0, '', {
        fontFamily: UI_FONT,
        fontSize: `${HUD_FONT_PX}px`,
        color: '#ffffff',
        backgroundColor: HINT_BG,
        padding: { x: 12, y: 7 },
      })
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(1000)
      .setVisible(false);
    // GĐ2: survival bars drawn as rectangles (GĐ1 used █/░ text, which
    // renders as boxes on some fonts). Bars live in statsGfx; labels and
    // numbers are small Text objects aligned to the bars.
    this.statsGfx = this.add.graphics().setScrollFactor(0).setDepth(1000);
    const statNames = ['Máu', 'Đói', 'Khát', 'Mệt'];
    this.statsLabels = [];
    this.statsValues = [];
    for (const name of statNames) {
      this.statsLabels.push(
        this.add
          .text(0, 0, name, { fontFamily: UI_FONT, fontSize: `${STATS_FONT_PX}px`, color: '#ffffff' })
          .setScrollFactor(0)
          .setDepth(1001),
      );
      this.statsValues.push(
        this.add
          .text(0, 0, '', { fontFamily: UI_FONT, fontSize: `${STATS_FONT_PX}px`, color: '#ffffff' })
          .setScrollFactor(0)
          .setDepth(1001),
      );
    }
    this.statsInfo = this.add
      .text(0, 0, '', {
        fontFamily: UI_FONT,
        fontSize: `${STATS_FONT_PX}px`,
        color: '#ffffff',
        align: 'left',
      })
      .setScrollFactor(0)
      .setDepth(1001);
    // GĐ2: transient notice line (e.g. "Túi đã đầy", "Katana đã hỏng!")
    this.noticeText = this.add
      .text(0, 0, '', {
        fontFamily: UI_FONT,
        fontSize: '15px',
        color: '#ffd75e',
        backgroundColor: 'rgba(0,0,0,0.6)',
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(1002)
      .setVisible(false);
    // GĐ4: timed-action progress bar (screen-fixed, above the panels)
    this.timedGfx = this.add.graphics().setScrollFactor(0).setDepth(1501);
    this.timedText = this.add
      .text(0, 0, '', {
        fontFamily: UI_FONT,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: 'rgba(0,0,0,0.65)',
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(1502)
      .setVisible(false);
    // GĐ4: sleep overlay text (the dark overlay is built on sleep start)
    this.sleepText = this.add
      .text(0, 0, '', {
        fontFamily: UI_FONT,
        fontSize: '18px',
        color: '#ffffff',
        align: 'center',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(801)
      .setVisible(false);
    // GĐ1: night darkness overlay (screen-fixed, below the HUD)
    this.nightRect = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x0a0a20)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(500)
      .setAlpha(0);
    // GĐ22: WebGL MULTIPLY lightmap + soft radial light stamp + atmospheric/injury vignette
    this.initLightingOverlays();
    // GĐ1: red damage flash (screen-fixed, above the night overlay)
    this.flashRect = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0xcc0000)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(600)
      .setAlpha(0);
    // GĐ8: weather overlay (rain streaks / snow / fog) — above the
    // night overlay, below the panels (1500)
    this.weatherGfx = this.add.graphics().setScrollFactor(0).setDepth(700);
    // resize listener lives on the global Scale Manager: remove it on
    // scene shutdown, or a restart would stack a stale listener per run
    const onResize = (_size: Phaser.Structs.Size): void => {
      // uiux-fix (5): xoay máy đổi hướng insets — probe lại (overlay
      // đọc qua providers ở frame sau).
      this.safeInsets = resolveSafeInsets(
        this.hasTouchDevice(), this.scale.width, this.scale.height,
      );
      // eye-fix2: lớp phủ toàn màn hình bố cục lại theo zoom/kích thước mới.
      this.layoutDimOverlays();
      // uiux-hud: refresh the HUD cluster rects at once (the 150ms
      // timer would otherwise leave the HUD placed with the old
      // screen's rects for a few frames after a resize/rotation).
      this.updateHud();
      // GĐ2: re-centre the inventory panel on resize
      if (this.invOpen) this.buildPanel();
      // GĐ4: re-centre the crafting panel / sleep overlay on resize
      if (this.craftOpen) this.buildCraftPanel();
      // GĐ5: re-centre the cooking / plot panels on resize
      if (this.cookOpen) this.buildCookPanel();
      if (this.plotOpen) this.buildPlotPanel();
      // GĐ6: re-centre the health panel on resize
      if (this.healthOpen) this.buildHealthPanel();
      // GĐ7: re-centre the skills panel on resize
      if (this.skillsOpen) this.buildSkillsPanel();
      if (this.worldMapOpen) {
        this.closeWorldMap();
        this.openWorldMap();
      }
      if (this.paused) {
        this.resumeGame();
        this.togglePause();
      }
      if (this.sleeping) this.showSleepOverlay();
      // fix-touch-portrait: run LAST — a rotation rebuilds open panels
      // above, and the portrait visibility (HUD/stats/hint) must be
      // re-applied in the same tick.
      this.updateRotateOverlay();
    };
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
      this.coopClient?.disconnect();
      this.terrainChunks?.destroy();
      this.terrainChunks = null;
      this.buildingCache?.destroy();
      this.buildingCache = null;
    });
    // GĐ10: audio unlock (browsers block audio before a gesture) +
    // ambient music pad; a continued run is applied here, AFTER the
    // fresh spawns above (applySaveData overwrites zombies / cars /
    // loot / plots with the saved state).
    this.input.on('pointerdown', () => this.sfx.unlock());
    this.input.keyboard?.on('keydown', () => this.sfx.unlock());
    this.sfx.startMusic();
    if (this.loadedSave) {
      this.applySaveData(this.loadedSave);
      this.showNotice(`Đã tải bản lưu — ${saveSummary(this.loadedSave)}`);
    }
    this.applyZoneTransfer();
    this.initCoopSession();
    // Mobile (M0–M4): touch overlay — hiện trên thiết bị cảm ứng, hoặc
    // khi ép bật trong Cài đặt (MenuScene). Ẩn mặc định trên desktop.
    // fix1: đọc lại cài đặt mỗi lần vào game (áp dụng live, xem
    // refreshTouchSettings) + truyền khả năng cảm ứng thật cho overlay.
    this.refreshTouchSettings();
    // uiux-fix (5): probe safe-area thật của thiết bị (env() cần
    // viewport-fit=cover — xem index.html); không đọc được thì fallback
    // bảo thủ theo loại thiết bị. Probe lại mỗi lần resize (xoay máy
    // đổi hướng insets).
    this.safeInsets = resolveSafeInsets(
      this.hasTouchDevice(), this.scale.width, this.scale.height,
    );
    this.touchOverlay = new TouchOverlay(this, {
      vinput: this.vinput,
      settings: () => this.touchSettings,
      hasTouch: () => this.hasTouchDevice(),
      getContext: () => this.getTouchContext(),
      toWorld: (sx, sy) => this.screenToUiPoint(sx, sy),
      worldScale: () => 1 / (this.cameras.main.zoom || 1),
      safeInsets: () => this.safeInsets,
      // fix-interact-loot (A4/A5): action không có phím PC riêng —
      // pill 'Sửa xe' (R đã trả cho nạp đạn) + pill interact2/3
      onAction: (action, phase) => this.handleTouchAction(action, phase),
    });
    this.touchOverlay.create();
    // portrait-fix: the rotate hint banner (depth 5000, above HUD/panels/
    // touch overlay). Created here, driven by updateRotateOverlay().
    // fix-touch-portrait: hint mode — banner nhỏ, không chặn (màn dọc
    // chơi được).
    this.rotateOverlay = new RotateOverlay(this, 5000, 'hint');
    // fix-tutorial-rebind (B5): panel nhiệm vụ mở đầu — chỉ run mới
    // (load save cũ đã qua bước thì buildTutorialPanel tự ẩn).
    this.buildTutorialPanel();
    this.updateHud();
  }

  /** Thiết bị thật có cảm ứng không — dùng chung cho overlay +
   *  touchControlsOn (không hard-code true: desktop ở chế độ auto
   *  phải ẩn nút cảm ứng). */
  private hasTouchDevice(): boolean {
    return this.sys.game.device.input.touch || 'ontouchstart' in window;
  }

  /** Đọc lại cài đặt cảm ứng từ localStorage + tính lại touchControlsOn.
   *  Gọi khi vào game (create) và mỗi lần refresh HUD (150ms) để cài đặt
   *  đổi trong Cài đặt áp dụng LIVE, không cần tải lại trang: thanh gợi
   *  ý ẩn/hiện, bảng stats gọn/rộng và overlay tự theo ngay. */
  private refreshTouchSettings(): void {
    this.touchSettings = loadTouchSettings();
    this.touchControlsOn = shouldShowTouchControls(this.touchSettings, this.hasTouchDevice());
  }

  // --- setup ---------------------------------------------------------------
  private gridKey(cx: number, cy: number): string {
    return `${cx},${cy}`;
  }

  private buildGrids(): void {
    const put = <T>(grid: Map<string, T[]>, minX: number, minY: number, maxX: number, maxY: number, v: T) => {
      const x0 = Math.floor(minX / CELL);
      const x1 = Math.floor(maxX / CELL);
      const y0 = Math.floor(minY / CELL);
      const y1 = Math.floor(maxY / CELL);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          const k = this.gridKey(cx, cy);
          const arr = grid.get(k);
          if (arr) arr.push(v);
          else grid.set(k, [v]);
        }
      }
    };
    let bMinX = Infinity;
    let bMinY = Infinity;
    let bMaxX = -Infinity;
    let bMaxY = -Infinity;
    this.map.buildings.forEach((b, i) => {
      const bb = polyBBox(b.poly);
      put(this.buildingGrid, bb.minX, bb.minY, bb.maxX, bb.maxY, i);
      bMinX = Math.min(bMinX, bb.minX);
      bMinY = Math.min(bMinY, bb.minY);
      bMaxX = Math.max(bMaxX, bb.maxX);
      bMaxY = Math.max(bMaxY, bb.maxY);
    });
    this.map.roads.forEach((r, ri) => {
      for (let s = 0; s < r.pts.length - 1; s++) {
        const [x1, y1] = r.pts[s];
        const [x2, y2] = r.pts[s + 1];
        put(this.roadGrid, Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2), {
          road: ri,
          seg: s,
        });
        bMinX = Math.min(bMinX, x1, x2);
        bMinY = Math.min(bMinY, y1, y2);
        bMaxX = Math.max(bMaxX, x1, x2);
        bMaxY = Math.max(bMaxY, y1, y2);
      }
    });
    this.mapBBox = { minX: bMinX - 60, minY: bMinY - 60, maxX: bMaxX + 60, maxY: bMaxY + 60 };
  }

  private buildGrassPatches(): void {
    const rnd = mulberry32(20261205);
    const { minX, minY, maxX, maxY } = this.mapBBox;
    for (let i = 0; i < 90; i++) {
      this.grassPatches.push({
        x: minX + rnd() * (maxX - minX),
        y: minY + rnd() * (maxY - minY),
        w: 12 + rnd() * 40,
        h: 8 + rnd() * 26,
        c: rnd() < 0.5 ? C.grassDark : C.grassLight,
      });
    }
  }

  private spawnOnRoad(): void {
    // spawn on the road point closest to the map centre (the lake is at 0,0)
    let best = { d: Infinity, x: 0, y: 0 };
    for (const r of this.map.roads) {
      for (const [x, y] of r.pts) {
        const d = x * x + y * y;
        if (d < best.d) best = { d, x, y };
      }
    }
    this.player.x = best.x;
    this.player.y = best.y;
  }

  // --- GĐ3: zombies — hordes + density-weighted spawns -----------------------
  /** One zombie of a rolled type, with ±10% speed/HP variance. */
  private makeZombie(
    x: number,
    y: number,
    horde: number,
    rng: () => number,
    night: boolean,
  ): Zombie {
    const type = rollZombieType(rng, night);
    const stats = ZOMBIE_TYPES[type];
    const variance = 0.9 + rng() * 0.2;
    const role = pickZombieRoleAt(this.map, x, y, rng());
    const roleSpec = ZOMBIE_ROLES[role];
    const shirts = [0x5a5a4a, 0x6a4a3a, 0x4a5a6a, 0x7a6a5a, 0x3a4a3a];
    const pants = [0x2e2e38, 0x3a3230, 0x2a2a30];
    const a = rng() * Math.PI * 2;
    const zObj: Zombie = {
      x,
      y,
      // GĐ10: difficulty — Hard zombies have more HP, Easy fewer
      hp: stats.hp * variance * this.difficulty.zombieHpMult,
      maxHp: stats.hp * variance * this.difficulty.zombieHpMult,
      type,
      walk: stats.walkSpeed * variance,
      chase: stats.chaseSpeed * variance,
      horde,
      state: 'wander',
      targetX: x,
      targetY: y,
      retarget: rng() * 4,
      attackCd: 0,
      stuck: 0,
      stuckX: x,
      stuckY: y,
      stuckT: 0,
      phase: rng() * Math.PI * 2,
      shirt: role === 'civilian' ? shirts[Math.floor(rng() * shirts.length)] : roleSpec.shirtColor,
      pants: role === 'civilian' ? pants[Math.floor(rng() * pants.length)] : roleSpec.pantsColor,
      seed: rng() * 1000,
      deathT: 0,
      carHitCd: 0,
      faceX: Math.cos(a),
      faceY: Math.sin(a),
      losT: 0,
      los: false,
      lastSeenX: x,
      lastSeenY: y,
      loseT: 0,
      invX: x,
      invY: y,
      invT: 0,
    };
    this.zombieRoles.set(zObj, role);
    // GĐ40: rare special infected mutations (riot armored / screamer / hazmat bloater)
    const dayNow = clockParts(this.clockMin).day;
    const spKind = rollSpecialInfected(dayNow, role === 'doctor', role === 'police', rng());
    if (spKind) {
      const spDef = SPECIAL_INFECTED_DEFS[spKind];
      zObj.hp = Math.round(zObj.hp * spDef.hpMult);
      zObj.maxHp = zObj.hp;
      zObj.shirt = spDef.tint;
      this.zombieSpecials.set(zObj, spKind);
    }
    return zObj;
  }

  /** A walkable point within `radius` of (cx, cy), or null after `tries`. */
  private pointNear(
    cx: number,
    cy: number,
    radius: number,
    rng: () => number,
    tries = 20,
  ): { x: number; y: number } | null {
    for (let i = 0; i < tries; i++) {
      const a = rng() * Math.PI * 2;
      const r = radius * (0.3 + rng() * 0.7);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (Math.hypot(x - this.player.x, y - this.player.y) < POP.spawnMinPlayerDist) continue;
      if (this.isBlocked(x, y)) continue;
      if (this.insideBuilding(x, y) >= 0) continue;
      return { x, y };
    }
    return null;
  }

  /**
   * A road point (GĐ1 style), or null after `tries`.
   * zombie-density2: length-weighted (sampleRoadPoint) — uniform per
   * metre of road, so a 400m main road gets its fair share instead
   * of weighing the same as a 20m alley (the old uniform-road pick
   * starved the long roads the player actually walks). The rejections
   * are unchanged: >=60m from the player, not blocked, not inside a
   * building. (The road index is built in create(); the fallback to
   * the old uniform pick only exists if it somehow is not.)
   */
  private roadPoint(rng: () => number, tries = 40): { x: number; y: number } | null {
    for (let i = 0; i < tries; i++) {
      const p = this.roadIndex
        ? sampleRoadPoint(rng, this.roadIndex)
        : (() => {
            const r = this.map.roads[Math.floor(rng() * this.map.roads.length)];
            const seg = Math.floor(rng() * (r.pts.length - 1));
            const t = rng();
            return {
              x: r.pts[seg][0] + (r.pts[seg + 1][0] - r.pts[seg][0]) * t,
              y: r.pts[seg][1] + (r.pts[seg + 1][1] - r.pts[seg][1]) * t,
            };
          })();
      if (Math.hypot(p.x - this.player.x, p.y - this.player.y) < POP.spawnMinPlayerDist) continue;
      if (this.isBlocked(p.x, p.y)) continue;
      if (this.insideBuilding(p.x, p.y) >= 0) continue;
      return p;
    }
    return null;
  }

  /**
   * A road point in the first-minute ring around spawn (60-300m out),
   * or null after `tries`. The player is at spawn while spawnZombies
   * runs, so roadPoint's >=60m rule is the clear radius and the
   * <=300m check below is the ring's outer edge.
   * zombie-density2: sector-balanced (sampleRingPoint) instead of
   * rejection-sampling the whole map — the old version drew from
   * whole-map roads, so the ring's zombies landed 78% south/west
   * (where the ring's road mass is) and ~0-2 in the north-east
   * quadrant, the lake side the player walks first. The ring index
   * picks a random 45-degree sector first, so every direction around
   * spawn gets zombies. Null just means this draw falls back to a
   * far point in the caller.
   */
  private roadPointNearSpawn(rng: () => number, tries = 10): { x: number; y: number } | null {
    if (!this.ringIndex) return null;
    for (let i = 0; i < tries; i++) {
      const p = sampleRingPoint(rng, this.ringIndex);
      if (!p) return null;
      if (Math.hypot(p.x - this.player.x, p.y - this.player.y) < POP.spawnMinPlayerDist) continue;
      if (Math.hypot(p.x - this.player.x, p.y - this.player.y) > POP.nearSpawnRadius) continue;
      if (this.isBlocked(p.x, p.y)) continue;
      if (this.insideBuilding(p.x, p.y) >= 0) continue;
      return p;
    }
    return null;
  }

  /**
   * GĐ16: a road point inside the given block, or null after `tries`.
   * Same rejections as roadPoint (>=60m from the player, not blocked,
   * not inside a building) plus the block membership test (blockAt).
   * Points in water never belong to a block, so a road point on a
   * bridge over the river/lake is rejected here too. Null just means
   * this block's quota spills over to a map-wide point in the caller.
   */
  private roadPointInBlock(blockId: string, rng: () => number, tries = 40): { x: number; y: number } | null {
    for (let i = 0; i < tries; i++) {
      const p = this.roadPoint(rng);
      if (!p) return null;
      if (blockAt(p.x, p.y)?.id !== blockId) continue;
      return p;
    }
    return null;
  }

  private spawnZombies(): void {
    const rng = mulberry32((Date.now() % 2147483647) >>> 0);
    const night = false; // spawn is at 09:00, day one
    // --- hordes: clustered at busy places (shops, schools, restaurants)
    const centres = pickHordeCenters(this.map, rng);
    for (const c of centres) {
      const h: Horde = {
        cx: c.x,
        cy: c.y,
        tx: c.x,
        ty: c.y,
        retarget: POP.migrateMin + rng() * (POP.migrateMax - POP.migrateMin),
        radius: POP.hordeRadius,
      };
      const hi = this.hordes.length;
      this.hordes.push(h);
      // GĐ10: difficulty — horde size scales with the population multiplier
      const n = zombieCountScaled(
        POP.hordeMin + Math.floor(rng() * (POP.hordeMax - POP.hordeMin + 1)),
        this.difficulty.zombieCountMult,
      );
      for (let i = 0; i < n; i++) {
        const p = this.pointNear(c.x, c.y, POP.hordeRadius, rng) ?? this.roadPoint(rng);
        if (!p) continue; // map corner with nowhere walkable: skip, respawn fills in
        this.zombies.push(this.makeZombie(p.x, p.y, hi, rng, night));
      }
    }
    // --- scattered: up to the initial count, in two parts.
    // GĐ10: difficulty — the initial population scales with the preset.
    // (1) First-minute ring: POP.nearSpawnFrac of the scattered
    // zombies land 60-300m from spawn (roadPointNearSpawn, unchanged)
    // so the player meets zombies almost immediately even though the
    // lake shore right at spawn is a low-density cell.
    // (2) GĐ16 blocks: the rest split by real-street block, by
    // population share (allocateBlockZombies, largest remainder) —
    // dense blocks get more zombies, sparse blocks fewer; the total
    // never changes. The old density-grid accept (densityAt /
    // spawnAcceptProb on 100m cells) is retired: the block quotas ARE
    // the density model now, with real street boundaries instead of
    // grid cells. A quota a block cannot fill (too little road, or
    // the lake block) spills over to map-wide road points below, so
    // the total stays exactly `initial`.
    const initial = zombieCountScaled(POP.initial, this.difficulty.zombieCountMult);
    const ringTarget = Math.round((initial - this.zombies.length) * POP.nearSpawnFrac);
    let placedRing = 0;
    let guard = 0;
    while (placedRing < ringTarget && guard < ringTarget * 40 + 40) {
      guard++;
      const p = this.roadPointNearSpawn(rng);
      if (!p) break;
      this.zombies.push(this.makeZombie(p.x, p.y, -1, rng, night));
      placedRing++;
    }
    const alloc = allocateBlockZombies(initial - this.zombies.length);
    for (const b of BLOCK_LIST) {
      const quota = alloc[b.id] ?? 0;
      for (let i = 0; i < quota; i++) {
        const p = this.roadPointInBlock(b.id, rng);
        if (!p) continue; // unfilled quota spills over below
        this.zombies.push(this.makeZombie(p.x, p.y, -1, rng, night));
      }
    }
    guard = 0;
    while (this.zombies.length < initial && guard < initial * 40) {
      guard++;
      const p = this.roadPoint(rng);
      if (!p) continue;
      this.zombies.push(this.makeZombie(p.x, p.y, -1, rng, night));
    }
  }

  // --- GĐ74: live rabbits -------------------------------------------------
  /** Spawn the zone's rabbits on grass (parks / lawns / lake shores —
   * isGrassSpot already excludes water, buildings and roads), at
   * least RABBIT_SPAWN_MIN_PLAYER_DIST from the player. A zone with
   * no acceptable grass in range simply gets fewer rabbits — the
   * quota is never filled by spawning on a road or in a lake. */
  private spawnRabbits(): void {
    this.rabbits = [];
    this.rabbitCarcasses = [];
    this.rabbitNoticed = false;
    this.rabbitRespawnT = RABBIT_RESPAWN_INTERVAL_SEC;
    const bb = this.mapBBox;
    for (let i = 0; i < RABBIT_COUNT_PER_ZONE; i++) {
      const p = pickRabbitSpawn(
        () => ({
          x: bb.minX + Math.random() * (bb.maxX - bb.minX),
          y: bb.minY + Math.random() * (bb.maxY - bb.minY),
        }),
        (x, y) => this.isGrassSpot(x, y),
        this.player.x,
        this.player.y,
      );
      if (!p) continue;
      this.rabbits.push({
        id: this.rabbitNextId++,
        x: p.x,
        y: p.y,
        hp: RABBIT_HP,
        state: 'wander',
        tx: p.x,
        ty: p.y,
        retarget: 0,
        phase: Math.random() * 6.28,
        seed: Math.random(),
        fleeT: 0,
        calmT: 0,
        trailDist: 0,
        grazeT: 0,
        grazeRolls: 0,
        sleepT: 0,
        sleepRolls: 0,
      });
    }
  }

  /** Per-frame rabbit tick (called from updateZombies, which runs in
   * all three update branches — walking / driving / sleeping — so a
   * rabbit flees a passing car just as it flees a walking player).
   * Fleeing is driven by the pure tickRabbit step; the scene only
   * owns the notice + the respawn trickle. */
  private updateRabbits(dt: number): void {
    const sneaking = this.sneaking;
    // GĐ81: the animals' night (22:00-05:00) + the live noises —
    // a sleeping rabbit wakes at daybreak and startles at a loud
    // noise (a gunshot / car crash / house alarm within earshot).
    const night = isAnimalNightHour(clockParts(this.clockMin).hour);
    const noises = this.noises;
    const bledOut: Rabbit[] = [];
    for (const r of this.rabbits) {
      const ox = r.x;
      const oy = r.y;
      const fled = tickRabbit(
        r,
        dt,
        this.player.x,
        this.player.y,
        sneaking,
        this.zombies,
        (x, y) => this.isBlocked(x, y),
        night,
        noises,
      );
      if (fled && !this.rabbitNoticed) {
        this.rabbitNoticed = true;
        this.showNotice('Có thỏ!');
      }
      // GĐ76: a wounded rabbit flees leaving a blood trail (drops
      // only while fleeing — the trail marks the flight path), and
      // a severely wounded one bleeds out (1 HP per game-minute —
      // a rabbit at 2 HP dies in ~2 game-minutes if you let it run).
      const moved = Math.hypot(r.x - ox, r.y - oy);
      if (r.state === 'flee' && isWounded(r.hp, RABBIT_HP)) {
        this.bloodTrailNextId = stepBloodTrail(
          this.bloodTrail,
          r,
          RABBIT_HP,
          moved,
          this.clockMin,
          this.bloodTrailNextId,
        );
      }
      if (isSeverelyWounded(r.hp, RABBIT_HP)) {
        r.hp = bleedHp(r.hp, RABBIT_HP, dt * SURVIVAL.minPerRealSec);
        if (r.hp <= 0) bledOut.push(r);
      }
    }
    // bled-out rabbits die after the loop (killRabbit reassigns the
    // array — never do it mid-iteration over the same array)
    for (const r of bledOut) this.killRabbit(r, 'bleed');
    // respawn trickle: top the population back up, out of sight
    this.rabbitRespawnT -= dt;
    if (this.rabbitRespawnT <= 0) {
      this.rabbitRespawnT = RABBIT_RESPAWN_INTERVAL_SEC;
      if (this.rabbits.length < RABBIT_COUNT_PER_ZONE) {
        const bb = this.mapBBox;
        const p = pickRabbitSpawn(
          () => ({
            x: bb.minX + Math.random() * (bb.maxX - bb.minX),
            y: bb.minY + Math.random() * (bb.maxY - bb.minY),
          }),
          (x, y) => this.isGrassSpot(x, y),
          this.player.x,
          this.player.y,
          RABBIT_RESPAWN_MIN_PLAYER_DIST,
        );
        if (p) {
          this.rabbits.push({
            id: this.rabbitNextId++,
            x: p.x,
            y: p.y,
            hp: RABBIT_HP,
            state: 'wander',
            tx: p.x,
            ty: p.y,
            retarget: 0,
            phase: Math.random() * 6.28,
            seed: Math.random(),
            fleeT: 0,
            calmT: 0,
            trailDist: 0,
            grazeT: 0,
            grazeRolls: 0,
            sleepT: 0,
            sleepRolls: 0,
          });
        }
      }
    }
  }

  /** Kill a rabbit (melee / shot / run over): it leaves a carcass to
   * butcher — NOT a GĐ13 zombie corpse (no loot roll, no rot). The
   * carcass cap drops the oldest one when a new one arrives. */
  private killRabbit(r: Rabbit, cause: 'melee' | 'shot' | 'runover' | 'bleed'): void {
    this.rabbits = this.rabbits.filter((x) => x.id !== r.id);
    this.rabbitCarcasses.push({ id: this.rabbitNextId++, x: r.x, y: r.y, bornMin: this.clockMin });
    if (this.rabbitCarcasses.length > RABBIT_CARCASS_CAP) this.rabbitCarcasses.shift();
    spawnBloodBurst(
      this.vfxParticles,
      this.bloodDecals,
      r.x,
      r.y,
      this.faceDir.x,
      this.faceDir.y,
      4,
      this.gfxPreset.particlesMax,
      this.gfxPreset.decalsMax,
    );
    this.showNotice(
      cause === 'runover'
        ? 'Xe cán chết một con thỏ!'
        : cause === 'bleed'
          ? 'Thỏ mất máu mà chết — xác nằm cuối vệt máu'
          : 'Thỏ chết — xẻ thịt lấy thịt và da (cần dao)',
    );
  }

  /** Start butchering a rabbit carcass (E on the pill): needs a sharp
   * knife in the bag; an 8s timed action pays 2 raw meat + 1 hide +
   * 1 sinew on completion (see completeTimed 'butcher'). */
  private tryButcher(carcassId: number): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    const c = this.rabbitCarcasses.find((x) => x.id === carcassId);
    if (!c) return;
    if (!findButcherKnife((id) => countOfDef(this.inventory, id) > 0)) {
      this.showNotice('Cần dao (Dao bếp / Dao thép / Dao xương) để xẻ thịt thỏ');
      return;
    }
    this.startTimed({
      kind: 'butcher',
      label: 'Xẻ thịt thỏ...',
      total: RABBIT_BUTCHER_TIME_SEC,
      left: RABBIT_BUTCHER_TIME_SEC,
      rabbitCarcassId: carcassId,
    });
  }

  // --- GĐ75: live deer ----------------------------------------------------
  /** Open grass — a grass spot whose 8m ring is also grass (a wide
   * lawn / big park / lake shore, not a 1m strip between a wall and
   * a road). Deer prefer open grass; the spawn falls back to plain
   * grass so a dense zone still gets its deer. */
  private isOpenGrassSpot(x: number, y: number): boolean {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (!this.isGrassSpot(x + Math.cos(a) * DEER_OPEN_GRASS_RADIUS, y + Math.sin(a) * DEER_OPEN_GRASS_RADIUS)) return false;
    }
    return true;
  }

  /** A deer spawn point — open grass first, plain grass as a fallback
   * (pickRabbitSpawn tries 80 points per pass, then returns null). */
  private pickDeerSpot(minPlayerDist: number): { x: number; y: number } | null {
    const bb = this.mapBBox;
    const tryPoint = () => ({
      x: bb.minX + Math.random() * (bb.maxX - bb.minX),
      y: bb.minY + Math.random() * (bb.maxY - bb.minY),
    });
    return (
      pickRabbitSpawn(
        tryPoint,
        (x, y) => this.isGrassSpot(x, y) && this.isOpenGrassSpot(x, y),
        this.player.x,
        this.player.y,
        minPlayerDist,
      ) ??
      pickRabbitSpawn(tryPoint, (x, y) => this.isGrassSpot(x, y), this.player.x, this.player.y, minPlayerDist)
    );
  }

  /** Spawn the zone's deer HERD (GĐ79 — B42: deer travel in
   * family groups, "2-5 does plus at most 1 buck and the fawns"):
   * 1 buck + 2-3 does + 1-2 fawns living around one meadow
   * (herdCenter), at least DEER_SPAWN_MIN_PLAYER_DIST from the
   * player. Bucks are drawn with antlers (GĐ75: antlers are
   * decoration only — no antler item exists) and flee like does
   * — a buck is NOT aggressive (B42: deer never attack).
   * Fawns spawn with the herd (see spawnFawns — each fawn stands
   * next to a doe of the herd). */
  private spawnDeer(): void {
    this.deer = [];
    this.deerCarcasses = [];
    this.deerNoticed = false;
    this.deerRespawnT = DEER_RESPAWN_INTERVAL_SEC;
    this.startHerd();
  }

  /** Start one herd at a fresh meadow (GĐ79): pick an open-grass
   * spot (wide lawn / big park / lake shore, 60m from the player,
   * plain-grass fallback — a herd meadow IS a deer spot, the herd
   * just lives there together) and put 1 buck + 2-3 does around
   * it. Does NOT touch carcasses or the notice flag, so the
   * respawn trickle can call it mid-game when the old herd is
   * extinct. When no meadow is found the zone gets no herd (the
   * trickle retries a new herd later). */
  private startHerd(): void {
    this.herdCenter = null;
    this.herdAdultTarget = 0;
    this.herdFawnTarget = 0;
    const meadow = this.pickDeerSpot(DEER_SPAWN_MIN_PLAYER_DIST);
    if (!meadow) return;
    this.herdCenter = meadow;
    const comp = pickHerdComposition(() => Math.random());
    this.herdAdultTarget = comp.bucks + comp.does;
    this.herdFawnTarget = comp.fawns;
    this.spawnHerdAdult('buck');
    for (let i = 0; i < comp.does; i++) this.spawnHerdAdult('doe');
  }

  /** Spawn one adult of the herd near the herd centre (2-8m ring,
   * on grass). Returns false when the ring has no grass (the herd
   * simply gets one fewer adult — never spawn on a road to fill
   * a quota). `minPlayerDist` guards the respawn trickle only:
   * at create time the meadow is already 60m out, so it defaults
   * to 0 — the trickle passes DEER_RESPAWN_MIN_PLAYER_DIST so a
   * replacement never pops up in sight. */
  private spawnHerdAdult(sex: 'buck' | 'doe', minPlayerDist = 0): boolean {
    if (!this.herdCenter) return false;
    const c = this.herdCenter;
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = HERD_SPAWN_RING_MIN + Math.random() * (HERD_SPAWN_RING_MAX - HERD_SPAWN_RING_MIN);
      const x = c.x + Math.cos(a) * dist;
      const y = c.y + Math.sin(a) * dist;
      if (Math.hypot(x - this.player.x, y - this.player.y) < minPlayerDist) continue;
      if (!this.isGrassSpot(x, y)) continue;
      this.deer.push({
        id: this.deerNextId++,
        x,
        y,
        hp: DEER_HP,
        state: 'wander',
        tx: x,
        ty: y,
        retarget: 0,
        phase: Math.random() * 6.28,
        seed: Math.random(),
        fleeT: 0,
        calmT: 0,
        trailDist: 0,
        grazeT: 0,
        grazeRolls: 0,
        sleepT: 0,
        sleepRolls: 0,
        sex,
      });
      return true;
    }
    return false;
  }

  /** GĐ79: the herd alarm — every deer/fawn currently fleeing
   * shares the threat that scared it, so herd-mates nearby flee
   * too (white-tailed deer flag and warn the herd). A threat that
   * moved out of the fleeing animal's own range no longer alarms
   * (deerThreat / fawnThreat return null). Computed from the
   * CURRENT fleeing set: one frame of lag in updateDeer (the
   * alarms are collected before the loop), fresh in updateFawns
   * (collected after updateDeer already ran). */
  private collectHerdAlarms(): HerdAlarm[] {
    const alarms: HerdAlarm[] = [];
    for (const d of this.deer) {
      if (d.state !== 'flee') continue;
      const t = deerThreat(d, this.player.x, this.player.y, this.sneaking, this.zombies);
      if (t) alarms.push({ x: d.x, y: d.y, tx: t.x, ty: t.y });
    }
    for (const f of this.fawns) {
      if (f.state !== 'flee') continue;
      const t = fawnThreat(f, this.player.x, this.player.y, this.sneaking, this.zombies);
      if (t) alarms.push({ x: f.x, y: f.y, tx: t.x, ty: t.y });
    }
    return alarms;
  }

  /** Per-frame deer tick (called from updateZombies next to
   * updateRabbits — a deer flees a passing car just like a rabbit).
   * Fleeing is driven by the pure tickDeer step; the scene only owns
   * the notice + the respawn trickle. */
  private updateDeer(dt: number): void {
    const sneaking = this.sneaking;
    // GĐ81: the animals' night (22:00-05:00) + the live noises —
    // a sleeping deer wakes at daybreak and startles at a loud
    // noise (a gunshot / car crash / house alarm within earshot).
    const night = isAnimalNightHour(clockParts(this.clockMin).hour);
    const noises = this.noises;
    const bledOut: Deer[] = [];
    // GĐ79: the herd alarm (from last frame's fleeing set) + the
    // herd anchor (a calm deer grazes around the meadow, and
    // drifts back when scattered).
    const alarms = this.collectHerdAlarms();
    const herdAnchor = this.herdCenter
      ? { x: this.herdCenter.x, y: this.herdCenter.y, radius: HERD_RADIUS }
      : undefined;
    for (const d of this.deer) {
      const ox = d.x;
      const oy = d.y;
      const fled = tickDeer(
        d,
        dt,
        this.player.x,
        this.player.y,
        sneaking,
        this.zombies,
        (x, y) => this.isBlocked(x, y),
        herdAnchor,
        alarms,
        (x, y) => this.isGrassSpot(x, y), // GĐ80: grazing needs grass underfoot
        night,
        noises,
      );
      if (fled && !this.deerNoticed) {
        this.deerNoticed = true;
        this.showNotice('Có hươu!');
      }
      // GĐ76: a wounded deer flees leaving a blood trail (drops
      // only while fleeing — the trail marks the flight path), and
      // a severely wounded one bleeds out (1 HP per game-minute —
      // a deer pistol-shot to 5 HP dies in ~5 game-minutes if you
      // let it run; follow the trail to the body).
      const moved = Math.hypot(d.x - ox, d.y - oy);
      if (d.state === 'flee' && isWounded(d.hp, DEER_HP)) {
        this.bloodTrailNextId = stepBloodTrail(
          this.bloodTrail,
          d,
          DEER_HP,
          moved,
          this.clockMin,
          this.bloodTrailNextId,
        );
      }
      if (isSeverelyWounded(d.hp, DEER_HP)) {
        d.hp = bleedHp(d.hp, DEER_HP, dt * SURVIVAL.minPerRealSec);
        if (d.hp <= 0) bledOut.push(d);
      }
    }
    // bled-out deer die after the loop (killDeer reassigns the
    // array — never do it mid-iteration over the same array)
    for (const d of bledOut) this.killDeer(d, 'bleed');
    // respawn trickle (GĐ79: the herd re-grows around its meadow):
    // a whole new herd when the old one is extinct (no deer AND
    // no fawns left — startHerd does not wipe carcasses, so an
    // unbutchered body survives the new herd), otherwise top the
    // adults back up near the meadow — a buck if the herd lost
    // its only one (at most 1 buck per herd), else a doe.
    this.deerRespawnT -= dt;
    if (this.deerRespawnT <= 0) {
      this.deerRespawnT = DEER_RESPAWN_INTERVAL_SEC;
      if (this.deer.length === 0 && this.fawns.length === 0) {
        this.startHerd();
        this.spawnHerdFawns();
      } else if (this.deer.length < this.herdAdultTarget && this.herdCenter) {
        const needBuck = !this.deer.some((x) => x.sex === 'buck');
        this.spawnHerdAdult(needBuck ? 'buck' : 'doe', DEER_RESPAWN_MIN_PLAYER_DIST);
      }
    }
  }

  /** Kill a deer (melee / shot / run over): it leaves a BIG carcass
   * to butcher — 6 meat + 1 large hide, 20s of work. A wounded deer
   * keeps fleeing (B42: "A shot deer usually runs") — the carcass
   * only appears where it actually dies. */
  private killDeer(d: Deer, cause: 'melee' | 'shot' | 'runover' | 'bleed'): void {
    this.deer = this.deer.filter((x) => x.id !== d.id);
    this.deerCarcasses.push({ id: this.deerNextId++, x: d.x, y: d.y, bornMin: this.clockMin });
    if (this.deerCarcasses.length > DEER_CARCASS_CAP) this.deerCarcasses.shift();
    spawnBloodBurst(
      this.vfxParticles,
      this.bloodDecals,
      d.x,
      d.y,
      this.faceDir.x,
      this.faceDir.y,
      8, // GĐ75: a deer bleeds more than a rabbit (4)
      this.gfxPreset.particlesMax,
      this.gfxPreset.decalsMax,
    );
    this.showNotice(
      cause === 'runover'
        ? 'Xe cán chết một con hươu!'
        : cause === 'bleed'
          ? 'Hươu mất máu mà chết — xác nằm cuối vệt máu'
          : 'Hươu chết — xẻ thịt lấy thịt và da hươu (cần dao)',
    );
  }

  /** Start butchering a deer carcass (E on the pill): needs a sharp
   * knife in the bag; a 20s timed action pays 6 raw meat + 1 large
   * hide + 2 sinew + 5 bones on completion (see completeTimed
   * 'butcherDeer'). */
  private tryButcherDeer(carcassId: number): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    const c = this.deerCarcasses.find((x) => x.id === carcassId);
    if (!c) return;
    if (!findButcherKnife((id) => countOfDef(this.inventory, id) > 0)) {
      this.showNotice('Cần dao (Dao bếp / Dao thép / Dao xương) để xẻ thịt hươu');
      return;
    }
    this.startTimed({
      kind: 'butcherDeer',
      label: 'Xẻ thịt hươu...',
      total: DEER_BUTCHER_TIME_SEC,
      left: DEER_BUTCHER_TIME_SEC,
      deerCarcassId: carcassId,
    });
  }

  // --- GĐ78: live fawns ----------------------------------------------------
  /** A fawn spawn point — next to a doe, 2-4m away on grass (the
   * fawn's mother), when the zone has a doe far enough from the
   * player to stay out of sight. Falls back to open grass anywhere
   * (pickDeerSpot) — a motherless fawn, which wanders freely like
   * a rabbit until it meets a doe (it never adopts one later: the
   * anchor is set at spawn, see updateFawns). */
  private pickFawnSpot(minPlayerDist: number): { x: number; y: number; motherId?: number } | null {
    const does = this.deer.filter(
      (d) => d.sex === 'doe' && Math.hypot(d.x - this.player.x, d.y - this.player.y) >= minPlayerDist,
    );
    const shuffled = [...does].sort(() => Math.random() - 0.5);
    for (const doe of shuffled) {
      const p = pickFawnNearDoe(
        () => {
          const a = Math.random() * Math.PI * 2;
          const dist = FAWN_SPAWN_RING_MIN + Math.random() * (FAWN_SPAWN_RING_MAX - FAWN_SPAWN_RING_MIN);
          return { x: doe.x + Math.cos(a) * dist, y: doe.y + Math.sin(a) * dist };
        },
        (x, y) => this.isGrassSpot(x, y),
      );
      if (p) return { x: p.x, y: p.y, motherId: doe.id };
    }
    const p = this.pickDeerSpot(minPlayerDist);
    return p ? { x: p.x, y: p.y } : null;
  }

  /** Spawn the zone's fawns (GĐ79 — 1-2 per herd, see startHerd):
   * each fawn stands 2-4m from a doe of the herd when the herd
   * has one; otherwise it spawns alone on open grass (B42: deer
   * travel in family groups, "2-5 does plus at most 1 buck and
   * the fawns" — a fawn belongs to the herd, not to the map). */
  private spawnFawns(): void {
    this.fawns = [];
    this.fawnCarcasses = [];
    this.fawnNoticed = false;
    this.fawnRespawnT = FAWN_RESPAWN_INTERVAL_SEC;
    this.spawnHerdFawns();
  }

  /** Spawn the herd's fawns (GĐ79): `herdFawnTarget` fawns next
   * to the herd's does. Does NOT touch carcasses or the notice
   * flag, so the respawn trickle can call it mid-game when the
   * old herd is extinct. When the herd has no doe (all does
   * dead), pickFawnSpot falls back to open grass — a motherless
   * fawn, which wanders freely like a rabbit (GĐ78). */
  private spawnHerdFawns(): void {
    for (let i = 0; i < this.herdFawnTarget; i++) {
      const p = this.pickFawnSpot(FAWN_SPAWN_MIN_PLAYER_DIST);
      if (!p) continue;
      this.fawns.push({
        id: this.fawnNextId++,
        x: p.x,
        y: p.y,
        hp: FAWN_HP,
        state: 'wander',
        tx: p.x,
        ty: p.y,
        retarget: 0,
        phase: Math.random() * 6.28,
        seed: Math.random(),
        fleeT: 0,
        calmT: 0,
        trailDist: 0,
        grazeT: 0,
        grazeRolls: 0,
        sleepT: 0,
        sleepRolls: 0,
        motherId: p.motherId,
      });
    }
  }

  /** Per-frame fawn tick (called from updateZombies next to
   * updateDeer — a fawn flees a passing car just like a deer).
   * Fleeing is driven by the pure tickFawn step; the scene only
   * owns the notice + the mother anchor + the respawn trickle.
   * The anchor is the mother doe's CURRENT position, resolved
   * every frame — a fawn whose mother died (or never had one)
   * wanders freely, like a rabbit. */
  private updateFawns(dt: number): void {
    const sneaking = this.sneaking;
    // GĐ81: the animals' night (22:00-05:00) + the live noises —
    // a sleeping fawn wakes at daybreak and startles at a loud
    // noise (a gunshot / car crash / house alarm within earshot).
    const night = isAnimalNightHour(clockParts(this.clockMin).hour);
    const noises = this.noises;
    const bledOut: Fawn[] = [];
    // GĐ79: the herd alarm, recomputed fresh — updateDeer already
    // ran this frame, so a doe that just bolted alarms her fawn
    // right away (a fawn bolts WITH its mother, it does not wait
    // to be noticed itself).
    const alarms = this.collectHerdAlarms();
    for (const f of this.fawns) {
      const ox = f.x;
      const oy = f.y;
      const mother =
        f.motherId !== undefined ? this.deer.find((d) => d.id === f.motherId) : undefined;
      const anchor = mother
        ? { x: mother.x, y: mother.y, radius: FAWN_FOLLOW_RADIUS }
        : undefined;
      const fled = tickFawn(
        f,
        dt,
        this.player.x,
        this.player.y,
        sneaking,
        this.zombies,
        (x, y) => this.isBlocked(x, y),
        anchor,
        alarms,
        (x, y) => this.isGrassSpot(x, y), // GĐ80: grazing needs grass underfoot
        night,
        noises,
      );
      if (fled && !this.fawnNoticed) {
        this.fawnNoticed = true;
        this.showNotice('Có hươu con!');
      }
      // GĐ76: a wounded fawn flees leaving a blood trail (drops
      // only while fleeing — the trail marks the flight path), and
      // a severely wounded one bleeds out (1 HP per game-minute —
      // a fawn knife-nicked to 3 HP dies in ~3 game-minutes if you
      // let it run; follow the trail to the body).
      const moved = Math.hypot(f.x - ox, f.y - oy);
      if (f.state === 'flee' && isWounded(f.hp, FAWN_HP)) {
        this.bloodTrailNextId = stepBloodTrail(
          this.bloodTrail,
          f,
          FAWN_HP,
          moved,
          this.clockMin,
          this.bloodTrailNextId,
        );
      }
      if (isSeverelyWounded(f.hp, FAWN_HP)) {
        f.hp = bleedHp(f.hp, FAWN_HP, dt * SURVIVAL.minPerRealSec);
        if (f.hp <= 0) bledOut.push(f);
      }
    }
    // bled-out fawns die after the loop (killFawn reassigns the
    // array — never do it mid-iteration over the same array)
    for (const f of bledOut) this.killFawn(f, 'bleed');
    // respawn trickle: top the herd's fawns back up, out of sight
    // (next to a doe of the herd when the herd has one — see
    // pickFawnSpot; a motherless fallback only at herd spawn).
    this.fawnRespawnT -= dt;
    if (this.fawnRespawnT <= 0) {
      this.fawnRespawnT = FAWN_RESPAWN_INTERVAL_SEC;
      if (this.fawns.length < this.herdFawnTarget) {
        const p = this.pickFawnSpot(FAWN_RESPAWN_MIN_PLAYER_DIST);
        if (p) {
          this.fawns.push({
            id: this.fawnNextId++,
            x: p.x,
            y: p.y,
            hp: FAWN_HP,
            state: 'wander',
            tx: p.x,
            ty: p.y,
            retarget: 0,
            phase: Math.random() * 6.28,
            seed: Math.random(),
            fleeT: 0,
            calmT: 0,
            trailDist: 0,
            grazeT: 0,
            grazeRolls: 0,
            sleepT: 0,
            sleepRolls: 0,
            motherId: p.motherId,
          });
        }
      }
    }
  }

  /** Kill a fawn (melee / shot / run over): it leaves a SMALL
   * carcass to butcher — 2 meat + 1 small hide, 10s of work. A
   * wounded fawn keeps fleeing (B42: "A shot deer usually runs")
   * — the carcass only appears where it actually dies. */
  private killFawn(f: Fawn, cause: 'melee' | 'shot' | 'runover' | 'bleed'): void {
    this.fawns = this.fawns.filter((x) => x.id !== f.id);
    this.fawnCarcasses.push({ id: this.fawnNextId++, x: f.x, y: f.y, bornMin: this.clockMin });
    if (this.fawnCarcasses.length > FAWN_CARCASS_CAP) this.fawnCarcasses.shift();
    spawnBloodBurst(
      this.vfxParticles,
      this.bloodDecals,
      f.x,
      f.y,
      this.faceDir.x,
      this.faceDir.y,
      6, // GĐ78: a fawn bleeds between a rabbit (4) and a deer (8)
      this.gfxPreset.particlesMax,
      this.gfxPreset.decalsMax,
    );
    this.showNotice(
      cause === 'runover'
        ? 'Xe cán chết một con hươu con!'
        : cause === 'bleed'
          ? 'Hươu con mất máu mà chết — xác nằm cuối vệt máu'
          : 'Hươu con chết — xẻ thịt lấy thịt và da nhỏ (cần dao)',
    );
  }

  /** Start butchering a fawn carcass (E on the pill): needs a sharp
   * knife in the bag; a 10s timed action pays 2 raw meat + 1 small
   * hide + 1 sinew on completion (see completeTimed 'butcherFawn'). */
  private tryButcherFawn(carcassId: number): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    const c = this.fawnCarcasses.find((x) => x.id === carcassId);
    if (!c) return;
    if (!findButcherKnife((id) => countOfDef(this.inventory, id) > 0)) {
      this.showNotice('Cần dao (Dao bếp / Dao thép / Dao xương) để xẻ thịt hươu con');
      return;
    }
    this.startTimed({
      kind: 'butcherFawn',
      label: 'Xẻ thịt hươu con...',
      total: FAWN_BUTCHER_TIME_SEC,
      left: FAWN_BUTCHER_TIME_SEC,
      fawnCarcassId: carcassId,
    });
  }

  private spawnPickups(): void {
    const rnd = mulberry32(((Date.now() % 2147483647) >>> 0) ^ 0x9e3779b9);
    const defIds: string[] = [];
    for (let i = 0; i < SURVIVAL.foodCount; i++) defIds.push('canned_food');
    for (let i = 0; i < SURVIVAL.waterCount; i++) defIds.push('water');
    // GĐ4: branches on the ground (crafting material)
    for (let i = 0; i < SURVIVAL.stickCount; i++) defIds.push('stick');
    for (const defId of defIds) {
      let placed = false;
      for (let tries = 0; tries < 30 && !placed; tries++) {
        const r = this.map.roads[Math.floor(rnd() * this.map.roads.length)];
        const seg = Math.floor(rnd() * (r.pts.length - 1));
        const t = rnd();
        const bx = r.pts[seg][0] + (r.pts[seg + 1][0] - r.pts[seg][0]) * t;
        const by = r.pts[seg][1] + (r.pts[seg + 1][1] - r.pts[seg][1]) * t;
        // offset a few meters off the road centre (sidewalk / grass edge)
        const a = rnd() * Math.PI * 2;
        const off = 1.5 + rnd() * 3;
        const x = bx + Math.cos(a) * off;
        const y = by + Math.sin(a) * off;
        if (this.isBlocked(x, y)) continue;
        // GĐ2: keep road pickups outside buildings (they are walk-over items)
        if (this.insideBuilding(x, y) >= 0) continue;
        this.pickups.push({ x, y, defId, taken: false });
        placed = true;
      }
    }
  }

  // --- per-frame -------------------------------------------------------------
  update(_time: number, delta: number): void {
    if (!this.map || !this.keys) return;
    const dt = Math.min(delta / 1000, 0.05);
    // fix-touch-portrait: the portrait state (hint banner + HUD/stats
    // visibility) is re-applied every frame (runs even when paused —
    // the HUD refresh below does not).
    this.updateRotateOverlay();
    // Mobile: overlay cảm ứng cập nhật mỗi frame, kể cả khi pause (để tự
    // ẩn khi pause/game over/ngủ — updateHud chỉ chạy mỗi 150ms).
    this.touchOverlay?.update();
    // eye-fix2: lớp phủ toàn màn hình (đêm/mưa/tạm dừng/ngủ) phải phủ
    // kín viewport ở mọi zoom — gọi mỗi frame, kể cả khi pause.
    this.layoutDimOverlays();
    // GĐ10: paused — the world freezes; Esc resumes (the pause panel
    // is a display-list overlay, so it stays visible while frozen)
    if (this.paused) {
      if (this.keyJustDown('ESC')) this.resumeGame();
      return;
    }
    if (!this.gameOver) {
      if (this.sleeping) {
        // GĐ4: asleep — the clock runs 10x faster, zombies keep coming,
        // any key wakes the player (pointerdown wakes too, see create).
        // JustDown only fires on a fresh press (no key-repeat), so the E
        // press that started the sleep cannot wake the player again.
        const anyKey =
          this.vinput.anyJustPressed() ||
          Object.values(this.keys).some((k) => Phaser.Input.Keyboard.JustDown(k));
        if (anyKey) {
          this.wakeUp('Đã dậy');
        } else {
          this.tickClock(dt);
          // GĐ8: weather / wetness / body temperature / shutoffs /
          // generator fuel / radio battery (before tickStats, so the
          // cold/heat drain multipliers apply to this frame's drains)
          this.tickWeather(dt);
          this.tickHelicopter(dt); // GĐ12: helicopter event (flies while asleep too)
          this.tickLootRespawn(); // GĐ13: loot respawn (sleeping counts toward the 7 days)
          this.tickStats(dt);
          // GĐ5: crops keep growing while asleep (time passes)
          this.tickPlots(dt);
          // GĐ6: wounds bleed / heal / infect while asleep too (Zomboid:
          // you can bleed out or die of the infection in your sleep)
          this.tickMedical(dt);
          this.updateZombies(dt);
          this.updateSleepWake();
        }
      } else if (this.driving) {
        // GĐ9: driving — the car is the movement, E exits, L toggles
        // the headlights. The clock / weather / stats / wounds / zombies
        // keep ticking (Zomboid: the world does not wait for you).
        // No looting, attacking or timed work from the driver's seat.
        this.driveCar(dt);
        this.handleCarKeys();
        this.tickClock(dt);
        this.tickWeather(dt);
        this.tickHelicopter(dt); // GĐ12: helicopter event (flies while driving too)
        this.tickLootRespawn(); // GĐ13: loot respawn (the clock runs while driving too)
        this.tickStats(dt);
        this.tickMood(dt); // GĐ54: boredom / unhappiness (driving counts as moving)
        this.tickPlots(dt);
        this.tickMedical(dt);
        this.tickTimed(dt);
        this.updateZombies(dt);
        if (this.attackCd > 0) this.attackCd -= dt;
        if (this.swingT > 0) this.swingT -= dt;
        if (this.shotT > 0) this.shotT -= dt; // GĐ11: tracer fades
      } else {
        if (this.ridingBike) this.rideTwoWheeler(dt);
        else this.movePlayer(dt);
        this.handleUseKeys();
        this.tickClock(dt);
        // GĐ8: weather / wetness / body temperature / shutoffs /
        // generator fuel / radio battery (before tickStats)
        this.tickWeather(dt);
        this.tickHelicopter(dt); // GĐ12: helicopter event
        this.tickLootRespawn(); // GĐ13: loot respawn
        this.tickStats(dt);
        this.tickMood(dt); // GĐ54: boredom / unhappiness
        this.tickPlots(dt);
        // GĐ6: wounds / infection / pain tick with the clock (game-minutes)
        this.tickMedical(dt);
        this.tickTimed(dt);
        this.updateZombies(dt);
        this.updatePickups();
        this.updateInteract();
        // fix-interact-loot (A4): menu chuột phải tự đóng khi không còn
        // hợp lệ (mở bảng / lên xe / ngủ / tạm dừng / bắt đầu việc timed)
        if (this.contextMenuOpen && !this.contextMenuCanOpen()) this.closeContextMenu();
        // GĐ2: walking away from an open container closes the loot panel
        // GĐ4: same for a built crate (stable furniture id, not index)
        if (this.openContainer) {
          const it = this.interiors.get(this.openContainer.building);
          const furn = it?.furniture.find((f) => f.id === this.openContainer!.furn);
          if (furn) {
            const d = Math.hypot(furn.x - this.player.x, furn.y - this.player.y);
            if (d > 3.5) this.closeInventory();
          } else {
            this.closeInventory();
          }
        } else if (this.openCrate !== null) {
          const c = this.built[this.openCrate];
          if (!c || Math.hypot(c.x - this.player.x, c.y - this.player.y) > 3.5) {
            this.closeInventory();
          }
        } else if (this.openCar !== null) {
          // GĐ9: walking away from the car closes its trunk panel
          // (distance to the car's body, not its centre)
          const c = this.cars[this.openCar];
          if (!c || distToCarRect(this.player.x, this.player.y, c) > 3.5) {
            this.closeInventory();
          }
        } else if (this.openCorpse !== null) {
          // GĐ13: walking away from the corpse closes its loot panel
          const c = this.corpses.find((x) => x.id === this.openCorpse);
          if (!c || Math.hypot(c.x - this.player.x, c.y - this.player.y) > 3.5) {
            this.closeInventory();
          }
        }
        // GĐ5: walking away from the stove / plot closes its panel
        if (this.cookOpen && this.cookStove >= 0 && !this.cookStoveNear(this.cookStove, 3.5)) {
          this.closeCook();
        }
        // GĐ14: walking away from the campfire closes its cook panel
        if (this.cookOpen && this.cookFireId !== null && !this.cookFireNear(this.cookFireId, 3.5)) {
          this.closeCook();
        }
        if (this.plotOpen) {
          const p = this.plots.get(this.plotOpen);
          if (!p || Math.hypot(p.x - this.player.x, p.y - this.player.y) > 3.5) {
            this.closePlot();
          }
        }
        if (this.attackCd > 0) this.attackCd -= dt;
        if (this.swingT > 0) this.swingT -= dt;
        if (this.shotT > 0) this.shotT -= dt; // GĐ11: tracer fades
      }
    }
    // GĐ10: autosave every in-game hour (not while asleep — waking up
    // triggers it once) + ambient audio (footsteps / groans / rain /
    // engine loop)
    if (!this.gameOver && !this.sleeping) {
      const { day, hour } = clockParts(this.clockMin);
      const hourKey = day * 24 + hour;
      if (hourKey !== this.lastAutosaveHour) {
        this.lastAutosaveHour = hourKey;
        this.saveGame();
      }
    }
    this.tickAmbientAudio(dt);
    this.tickBigUpdateSystems(dt);
    if (this.coopClient && this.coopClient.state === 'open') {
      this.coopClient.sendPos(
        this.time.now,
        this.player.x,
        this.player.y,
        this.faceDir.x,
        this.faceDir.y,
        Math.round(this.health),
        this.player.moving,
      );
    }
    if (this.noticeT > 0) {
      this.noticeT -= dt;
      if (this.noticeT <= 0) this.notice = '';
    }
    // moving with WASD/arrows snaps the camera back to the player
    if (this.player.moving) {
      this.freeCam = false;
      this.freeCamReturnAt = 0;
    }
    // A3: sau khi thả nút rê chuột phải ~1s mà không rê tiếp / không di
    // chuyển, camera tự quay về nhân vật. freeCamReturnAt chỉ được hẹn
    // bởi lần rê chuột phải (cảm ứng giữ hành vi cũ).
    if (this.freeCam && this.freeCamReturnAt > 0 && !this.dragging && this.time.now >= this.freeCamReturnAt) {
      this.freeCam = false;
      this.freeCamReturnAt = 0;
    }
    // A1 (vanilla aim): giữ chuột phải (hoặc Ctrl) trên PC = chế độ
    // ngắm — nhân vật quay mặt theo con trỏ trong lúc giữ (Zomboid:
    // hold RMB/Ctrl to aim, character turns toward the cursor). Không
    // áp khi đang lái xe (faceDir theo góc xe), khi panel mở mà con
    // trỏ đang ở trên panel, hay trên cảm ứng (auto-aim riêng).
    if (!this.touchControlsOn && !this.driving && !this.ridingBike && !this.paused && !this.gameOver && !this.sleeping) {
      const ap = this.input.activePointer;
      if (
        (ap.rightButtonDown() || this.keyDown('CTRL')) &&
        !(this.anyPanelOpen() && this.pointerOnPanel(ap.x, ap.y))
      ) {
        this.faceMouseCursor();
      }
    }
    if (!this.freeCam && !this.dragging) {
      const p = worldToScreen(this.player.x, this.player.y, 0);
      this.camTarget.x = p.x;
      this.camTarget.y = p.y;
    }
    this.clampCamTarget();
    // camera: centre on the target every frame via the official API
    // (manual scrollX/scrollY assignment did not move the render)
    this.cameras.main.centerOn(this.camTarget.x, this.camTarget.y);
    // GĐ1: night darkness + damage flash decay
    // GĐ4: an equipped torch cuts the darkness (its light value)
    // GĐ8: seasonal day length + overcast darkening + pitch-dark
    // interiors at night without power (Zomboid: no lights after the cut)
    const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
    let light = this.equippedWeapon ? (itemDef(this.equippedWeapon).light ?? 0) : 0;
    // GĐ14: a burning campfire nearby cuts the night darkness too
    if (nearestLitCampfire(this.campfires, this.player.x, this.player.y, CAMPFIRE_RADIUS)) {
      light += CAMPFIRE_LIGHT;
    }
    const { sunrise, sunset } = SEASON_PARAMS[this.currentSeason()];
    const weather = this.currentWeather();
    let dark = darknessAt(hour, sunrise, sunset) + WEATHER[weather].darkAdd;
    if (
      this.currentBuilding >= 0 &&
      !this.isBuildingPowered(this.currentBuilding) &&
      isNight(hour, sunrise, sunset)
    ) {
      dark += 0.2;
    }
    // GĐ9: headlights cut the night darkness while driving
    if (this.driving && this.driving.lights && isNight(hour, sunrise, sunset)) {
      dark -= 0.3;
    }
    this.gfxClockSec += dt;
    this.nightRect.setAlpha(
      this.gameOver
        ? 0.6
        : this.gfxPreset.lightmap && (this.lightmapRt || this.atmosphereRect)
          ? 0
          : Math.min(0.75, Math.max(0, dark - light)),
    );
    if (this.flashA > 0) {
      this.flashA = Math.max(0, this.flashA - dt * 1.8);
      this.flashRect.setAlpha(this.flashA);
    }
    // PIXELLAB TRIAL: the idle clock only runs while standing still
    if (!this.player.moving) this.ninjaIdleT += dt;
    this.draw(dt);
    // GĐ8: rain / snow / fog overlay (cheap streaks + dots, screen-fixed)
    this.drawWeather(dt);
    this.hudTimer += delta;
    if (this.hudTimer > 150) {
      this.hudTimer = 0;
      this.updateHud();
    }
    // FLOAT PROMPT: nhãn nổi bám theo vật — cập nhật mỗi frame ở mọi
    // nhánh (đi bộ / lái xe / ngủ) để nhãn ẩn ngay khi không còn hợp lệ.
    this.updateFloatPrompts();
  }

  // --- GĐ10: ambient audio (footsteps / zombie groans / rain / engine) ---
  /** Per-frame ambience. All sounds are throttled inside SoundFX;
   * this only decides WHAT should be audible right now. */
  private tickAmbientAudio(dt: number): void {
    if (this.gameOver) return;
    // footsteps while walking / running (SoundFX throttles the rate)
    if (this.player.moving && !this.driving && !this.sleeping) {
      this.sfx.footstep(this.player.running);
    }
    // zombie groans: a chasing zombie within groan range (25m, 35m
    // with Keen Hearing), at most one groan per 2.5s (a horde must
    // not become a drone). Deaf hears nothing (range -1).
    this.groanT -= dt;
    let chaserCount = 0;
    let closestChaser: Zombie | null = null;
    let closestChaserD = Infinity;
    const groanRange = this.character.effects.has('deaf') ? -1 : this.character.effects.groanRange;
    for (const z of this.zombies) {
      if (z.state !== 'chase') continue;
      const zd = Math.hypot(z.x - this.player.x, z.y - this.player.y);
      if (zd <= groanRange) {
        chaserCount++;
        if (zd < closestChaserD) {
          closestChaserD = zd;
          closestChaser = z;
        }
      }
    }
    this.sfx.setIndoorAcoustics(this.currentBuilding >= 0, chaserCount);
    if (this.groanT <= 0) {
      if (closestChaser) {
        const pan = spatialPan(closestChaser.x, closestChaser.y, this.player.x, this.player.y, 22);
        const gain = spatialGain(closestChaserD, Math.max(25, groanRange));
        if (Math.abs(pan) < 0.05) this.sfx.groan();
        else this.sfx.groanAt(pan, gain);
        this.groanT = 2.5;
      } else {
        this.groanT = 0.5; // re-check soon
      }
    }
    // rain ambience follows the weather (0 = dry, 0.5 = light, 1 = heavy)
    const w = this.currentWeather();
    const level = w === 'rain_light' ? 0.5 : w === 'rain_heavy' ? 1 : 0;
    if (level !== this.rainLevel) {
      this.rainLevel = level;
      this.sfx.setRainLevel(level);
    }
    // engine loop follows the driven car (pitch rises with speed)
    if (this.driving && this.driving.started) {
      if (!this.engineSoundOn) {
        this.sfx.engineStart();
        this.engineSoundOn = true;
      }
      this.sfx.setEngineSpeed(Math.abs(this.driving.speed), carTopSpeed(this.driving));
    } else if (this.engineSoundOn) {
      this.sfx.engineStop();
      this.engineSoundOn = false;
    }
  }

  /** GĐ46: rebuild the stage-filtered ground layer + weed tufts.
   * `stage` defaults to the stage derived from the day survived; the
   * load path passes the stored stage so an old save keeps its
   * snapshot until the next day boundary re-derives it. */
  private rebuildErosion(stage = erosionStage(clockParts(this.clockMin).day)): void {
    this.erosionStage = stage;
    this.erosionSurface = visibleSurfaceDetails(this.surface, stage);
    this.erosionWeeds = erosionWeeds(this.surface, stage);
  }

  // GĐ2: 1 real second = 0.4 in-game minutes (Zomboid: 1 real hour = 1 day)
  // GĐ4: while asleep the clock runs 10x faster (Zomboid fast-forward)
  private tickClock(dt: number): void {
    this.clockMin += dt * SURVIVAL.minPerRealSec * (this.sleeping ? SLEEP.timeMult : 1);
    // GĐ46: erosion stage follows the day survived — rebuild the
    // stage-filtered ground layer when the stage changes.
    if (erosionStage(clockParts(this.clockMin).day) !== this.erosionStage) this.rebuildErosion();
    // GĐ51: weight is settled once per game-day (at midnight). Days
    // slept through count as 0 kcal eaten (tickDay handles the jump).
    // A band change is worth a notice — and carry capacity follows the
    // EFFECTIVE Strength (weight penalty), like the level-up hook does.
    const day = clockParts(this.clockMin).day;
    if (day !== this.weight.lastDay) {
      const bandBefore = weightBand(this.weight.kg);
      this.weight = tickDay(this.weight, day);
      const bandAfter = weightBand(this.weight.kg);
      if (bandAfter !== bandBefore) {
        this.showNotice(
          bandAfter === 'normal'
            ? `Cân nặng đã về mức bình thường (${this.weight.kg.toFixed(1).replace('.', ',')} kg)`
            : `${weightLine(this.weight.kg)}`,
        );
      }
      this.inventory.baseCapacity = carryCapacity(
        effectiveLevelWithWeight(skillLevel(this.character.skills, 'strength'), 'strength', this.weight.kg),
        this.character.effects.has('strong'),
        this.character.effects.has('weak'),
      );
      // GĐ83: parked cars rust one complete day at a time (throughDay
      // = day - 1 — today hasn't ended yet, so it never rusts on the
      // day it is driven, even through midnight). The car being driven
      // is excluded outright; lastDrivenDay covers it as a second
      // layer. Cars in other zones settle lazily on enterCar instead.
      for (const c of this.cars) {
        if (c !== this.driving) applyRustDays(c, day - 1);
      }
    }
  }

  private tickStats(dt: number): void {
    // drains are per GAME minute (so they last the same game-hours
    // whatever the day length is); while asleep the clock runs 10x, so
    // the drains run 10x faster in real time too (GĐ4)
    const gmin = dt * SURVIVAL.minPerRealSec * (this.sleeping ? SLEEP.timeMult : 1);
    // GĐ8: cold makes you tired faster, heat makes you thirsty faster
    const body = bodyStatus(this.bodyTemp);
    this.hunger = Math.max(0, this.hunger - SURVIVAL.hungerDrainPerMin * gmin * this.difficulty.drainMult);
    this.thirst = Math.max(0, this.thirst - SURVIVAL.thirstDrainPerMin * gmin * body.thirstMult * this.difficulty.drainMult);
    if (this.sleeping) {
      // asleep: fatigue comes back fast; fully rested = wake up.
      // GĐ58: sleep quality — a good bed restores faster, floor /
      // ground slower (B42 floor ×0.7), so a rough night can end at
      // 07:00 still tired.
      // GĐ63: a sleeping pill deepens sleep (×1.5 restore while the
      // pill is active — see meds.ts).
      const restoreMult =
        SLEEP_SPOTS[this.sleepSpot].restoreMult * sleepPillRestoreMult(this.meds, this.clockMin);
      this.fatigue = Math.min(
        SURVIVAL.maxFatigue,
        this.fatigue + SLEEP.restorePerMin * restoreMult * gmin,
      );
      if (this.fatigue >= SURVIVAL.maxFatigue) this.wakeUp('Đã ngủ đủ giấc', true);
      // GĐ63: antidepressants keep working while asleep (a timed drug
      // effect, not a mood drift — tickMood skips sleep, so the drain
      // is applied here; the window itself is game-minutes, so it
      // still expires on schedule).
      const ad = antidepUnhappinessPerMin(this.meds, this.clockMin);
      if (ad < 0) {
        this.mood = { ...this.mood, unhappiness: Math.max(0, this.mood.unhappiness + ad * gmin) };
      }
    } else if (this.player.moving) {
      // GĐ65: drunk tires you faster while moving (B42 Drunk:
      // higher levels increase fatigue speed — +15% per drunk
      // level, see alcohol.ts).
      const drunkFatMult = drunkFatigueMult(drunkLevel(this.alcohol.level));
      this.fatigue = Math.max(0, this.fatigue - SURVIVAL.fatigueDrainPerMin * gmin * body.fatigueMult * drunkFatMult);
      if (this.player.running) {
        // GĐ7: Fitness makes running less tiring; Athletic helps more,
        // Unfit makes it worse. GĐ47: sore core / whole body counts as
        // one Fitness level less (muscle strain — effective level).
        this.fatigue = Math.max(
          0,
          this.fatigue -
            SURVIVAL.runFatigueDrainPerMin *
              gmin *
              body.fatigueMult *
              drunkFatMult *
              fitnessFatigueMult(
                effectiveLevelWithWeight(
                  effectiveSkillLevel(skillLevel(this.character.skills, 'fitness'), 'fitness', this.exercise, this.clockMin),
                  'fitness',
                  this.weight.kg,
                ),
              ) *
              this.character.effects.fatigueDrainMult *
              // GĐ51: overweight tires faster while running (extra kilos)
              weightFatigueDrainMult(this.weight.kg),
        );
      }
    } else {
      // standing still rests: fatigue slowly comes back
      // GĐ7: Fitness + Athletic recover faster (GĐ47: sore core / whole
      // body recovers as one Fitness level less)
      this.fatigue = Math.min(
        SURVIVAL.maxFatigue,
        this.fatigue +
          SURVIVAL.idleFatigueRegenPerMin *
            gmin *
            fitnessRegenMult(
              effectiveLevelWithWeight(
                effectiveSkillLevel(skillLevel(this.character.skills, 'fitness'), 'fitness', this.exercise, this.clockMin),
                'fitness',
                this.weight.kg,
              ),
            ) *
            this.character.effects.fatigueRegenMult,
      );
    }
    // GĐ63: sleeping-pill drowsiness — fatigue drains faster while
    // awake (B42: sleeping pills raise Fatigue to induce sleep). It
    // applies whether moving or standing still, so the pill can push
    // a rested player below the sleep threshold (canSleep ≤ 50).
    if (!this.sleeping) {
      const drowsy = sleepPillDrowsinessPerMin(this.meds, this.clockMin);
      if (drowsy > 0) this.fatigue = Math.max(0, this.fatigue - drowsy * gmin);
    }
    // GĐ65: drunkenness wears off over time (B42 — ~4h per beer, so
    // the meter decays per game-hour whether awake or asleep; you
    // sober up overnight). Heavy drunk (level 3+) can vomit while
    // awake (thirst/hunger loss, same numbers as food-poisoning
    // vomit), and drunk cools the body (B42 Drunk: higher levels
    // reduce body temperature — a slow drift the weather tick
    // pulls back toward its target each frame).
    if (this.alcohol.level > 0) {
      const dl = drunkLevel(this.alcohol.level);
      const hours = gmin / 60;
      this.alcohol = decayAlcohol(this.alcohol, hours);
      this.bodyTemp -= ALC.tempDropPerHourPerLevel * dl * hours;
      if (!this.sleeping && dl >= 3 && Math.random() < alcoholVomitChance(hours, dl)) {
        this.thirst = Math.max(0, this.thirst - FP.vomitThirst);
        this.hunger = Math.max(0, this.hunger - FP.vomitHunger);
        this.showNotice(`Nôn mửa vì say rượu! (khát −${FP.vomitThirst}, đói −${FP.vomitHunger})`);
      }
    }
    // GĐ4: a lit torch burns down while equipped (360 game-minutes);
    // when it burns out it is gone. GĐ14: a flashlight burns its
    // charge the same way (1 battery per charge — craft a new one).
    const w = this.equippedWeapon;
    if (w) {
      const burn = itemDef(w).burnPerMin;
      if (burn) {
        w.condition = Math.max(0, w.condition - burn * gmin);
        if (w.condition <= 0) {
          this.inventory.removeItem(w);
          this.equippedWeapon = null;
          this.showNotice(
            w.defId === 'flashlight' ? 'Đèn pin hết pin — chế cái mới bằng pin + bóng đèn' : 'Đuốc đã tắt',
          );
          if (this.invOpen) this.buildPanel();
        }
      }
    }
    // starving / dehydrated: health drains (3 HP per game-hour per empty stat)
    let drain = 0;
    if (this.hunger <= 0) drain += SURVIVAL.starveHpPerHour;
    if (this.thirst <= 0) drain += SURVIVAL.starveHpPerHour;
    if (drain > 0) this.damagePlayer((drain / 60) * gmin, false);
  }

  // --- GĐ8: weather / temperature / power / water / generator / radio ---
  /** Season of the current in-game day (day 1 = 9 July, summer). */
  private currentSeason(): Season {
    const { day } = clockParts(this.clockMin);
    return seasonOf(dateOfDay(day).month);
  }

  /** Seeded weather timeline for one day (generated on demand, cached). */
  private weatherSegsFor(day: number): WeatherSeg[] {
    let segs = this.weatherCache.get(day);
    if (!segs) {
      const season = seasonOf(dateOfDay(day).month);
      const prev = day > 1 ? this.weatherSegsFor(day - 1) : null;
      const prevKind: WeatherKind = prev ? prev[prev.length - 1].kind : 'clear';
      segs = genDayWeather(season, prevKind, mulberry32((this.runSeed ^ (day * 2654435761)) >>> 0));
      this.weatherCache.set(day, segs);
    }
    return segs;
  }

  /** Weather right now, from the seeded timeline. */
  private currentWeather(): WeatherKind {
    const { day } = clockParts(this.clockMin);
    return weatherAt(this.weatherSegsFor(day), this.clockMin % SURVIVAL.minutesPerDay);
  }

  /** Is the grid power still on today? */
  private isPowerOnNow(): boolean {
    return isPowerOn(clockParts(this.clockMin).day, this.shutoffs.powerDay);
  }

  /** Is the tap water still running today? */
  private isWaterOnNow(): boolean {
    return isWaterOn(clockParts(this.clockMin).day, this.shutoffs.waterDay);
  }

  /** Is this building powered — grid power, or a running generator within 20m? */
  private isBuildingPowered(bIdx: number): boolean {
    if (this.isPowerOnNow()) return true;
    const b = this.map.buildings[bIdx];
    if (!b) return false;
    const c = polyCentroid(b.poly);
    for (const g of this.generators) {
      if (g.on && Math.hypot(g.x - c.x, g.y - c.y) <= GENERATOR.radius) return true;
    }
    return false;
  }

  /** Nearest stove furniture to the player in this building (if any). */
  private nearestStove(bIdx: number): Furniture | null {
    const it = this.interiors.get(bIdx);
    if (!it) return null;
    let best: Furniture | null = null;
    let bestD = Infinity;
    for (const f of it.furniture) {
      if (f.kind !== 'stove') continue;
      const d = Math.hypot(f.x - this.player.x, f.y - this.player.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  /** Can this stove cook right now? Gas stoves always work; electric
   * stoves need the building powered (grid or generator). */
  private stoveWorks(bIdx: number): boolean {
    const stove = this.nearestStove(bIdx);
    if (!stove) return false;
    if (stove.gas) return true;
    return this.isBuildingPowered(bIdx);
  }

  /** One-line forecast for a day, from its seeded weather timeline. */
  private forecastFor(day: number): string {
    const season = seasonOf(dateOfDay(day).month);
    return forecastText(this.weatherSegsFor(day), season);
  }

  /**
   * Per-frame weather tick (game-minutes, so sleeping at 10x also
   * soaks / freezes / drains the generator — Zomboid fast-forward):
   * shutoff notices + radio warnings, the 09:00 forecast, wetness,
   * body temperature (cold / heat drains), radio battery, generator
   * fuel + noise, rain collectors, fridge aging.
   */
  private tickWeather(dt: number): void {
    const gmin = dt * SURVIVAL.minPerRealSec * (this.sleeping ? SLEEP.timeMult : 1);
    if (gmin <= 0) return;
    const { day, hour } = clockParts(this.clockMin);
    const season = this.currentSeason();
    const weather = this.currentWeather();

    // --- power / water shutoffs (once per run, at the day boundary) ---
    if (!this.powerAnnounced && !this.isPowerOnNow()) {
      this.powerAnnounced = true;
      this.showNotice('ĐÃ MẤT ĐIỆN! Bếp điện, đèn và tủ lạnh ngừng hoạt động.');
      if (this.radioOn) this.broadcast = 'KHẨN CẤP: lưới điện đã ngừng hoạt động trên toàn khu vực.';
    }
    if (!this.waterAnnounced && !this.isWaterOnNow()) {
      this.waterAnnounced = true;
      this.showNotice('ĐÃ MẤT NƯỚC! Vòi nước không còn chảy — dùng nước đóng chai hoặc hứng nước mưa.');
      if (this.radioOn) this.broadcast = 'KHẨN CẤP: hệ thống cấp nước đã ngừng hoạt động.';
    }
    // --- radio warnings the day before a shutoff (09:00, radio on) ---
    if (this.radioOn) {
      if (!this.powerWarned && day === this.shutoffs.powerDay - 1 && hour >= 9) {
        this.powerWarned = true;
        this.broadcast = 'CẢNH BÁO: lưới điện sẽ ngừng hoạt động vào ngày mai. Hãy chuẩn bị máy phát điện.';
        this.showNotice(`Radio — ${this.broadcast}`);
      }
      if (!this.waterWarned && day === this.shutoffs.waterDay - 1 && hour >= 9) {
        this.waterWarned = true;
        this.broadcast = 'CẢNH BÁO: hệ thống cấp nước sẽ ngừng hoạt động vào ngày mai. Hãy tích trữ nước.';
        this.showNotice(`Radio — ${this.broadcast}`);
      }
      // --- 09:00 daily weather forecast ---
      if (hour >= 9 && this.lastForecastDay !== day) {
        this.lastForecastDay = day;
        this.broadcast = `Dự báo thời tiết ngày mai: ${this.forecastFor(day + 1)}.`;
        this.showNotice(`Radio — ${this.broadcast}`);
      }
      // --- GĐ12: helicopter warning the day before the event (09:00,
      // radio on) — after the forecast so the warning (not the routine
      // forecast) is what the HUD radio line shows that day ---
      if (!this.heliWarned && this.heliFlight === null) {
        const eventDay = Math.floor(this.heliNextMin / 1440) + 1;
        if (day === eventDay - 1 && hour >= 9) {
          this.heliWarned = true;
          this.broadcast =
            'CẢNH BÁO: trực thăng sẽ bay qua khu vực vào ngày mai. Tiếng ồn sẽ thu hút rất nhiều zombie — hãy chuẩn bị.';
          this.showNotice(`Radio — ${this.broadcast}`);
        }
      }
    }

    // --- wetness + body temperature ---
    const indoors = this.currentBuilding >= 0;
    // GĐ72: a car cabin shelters from the rain while its windows are
    // intact (dry + less cold stress, like being indoors — before
    // GĐ72 driving in the rain wet the player like walking); a smashed
    // window lets half the rain in through the open frame.
    const clothResist = this.inventory.waterResist() / 100;
    const inCarDry = this.driving !== null && !windowBroken(this.driving);
    const wetResist =
      this.driving !== null && windowBroken(this.driving)
        ? 1 - (1 - clothResist) * (1 - CAR_WINDOW_RAIN_LEAK)
        : clothResist;
    this.wetness = tickWetness(
      this.wetness,
      weather,
      indoors || inCarDry,
      // GĐ66: graded water resistance (0..1) — a raincoat keeps you
      // dry, an áo mưa cánh dơi lets 20% of the rain through.
      wetResist,
      gmin,
    );
    const ambient = ambientTemp(season, hour, weather);
    // GĐ14: a burning campfire within its radius warms the player
    // (same radius as its light — bodyTempTarget counts nearHeat)
    const nearHeat =
      (!!this.equippedWeapon && (itemDef(this.equippedWeapon).light ?? 0) > 0) ||
      nearestLitCampfire(this.campfires, this.player.x, this.player.y, CAMPFIRE_RADIUS) !== null;
    // GĐ15: Outdoorsman (+1.5) / Prone to Illness (-1.5) shift cold stress
    const target = bodyTempTarget(
      ambient,
      this.wetness,
      this.inventory.warmth(),
      // GĐ72: intact car windows shelter from the cold like a roof
      // (same inCarDry as the wetness call above).
      indoors || inCarDry,
      nearHeat,
      this.player.running,
      this.character.effects.coldResist,
    );
    this.bodyTemp = tickBodyTemp(this.bodyTemp, target, gmin);
    const body = bodyStatus(this.bodyTemp);
    if (body.hpDrainPerHour > 0) {
      this.damagePlayer((body.hpDrainPerHour / 60) * gmin, false);
    }

    // --- radio battery: 1 battery per 6 game-hours of listening ---
    if (this.radioOn) {
      this.radioMin += gmin;
      while (this.radioMin >= RADIO.batteryMin) {
        this.radioMin -= RADIO.batteryMin;
        const batt = this.inventory.items.find((it) => it.defId === 'battery');
        if (batt) {
          this.inventory.removeItem(batt);
          if (this.invOpen) this.buildPanel();
        } else {
          this.radioOn = false;
          this.broadcast = '';
          this.showNotice('Radio hết pin!');
          break;
        }
      }
    }

    // --- generators: burn fuel, hum (noise every 5s), die when dry ---
    let anyGenOn = false;
    for (const g of this.generators) {
      if (!g.on) continue;
      anyGenOn = true;
      g.fuel = Math.max(0, g.fuel - (GENERATOR.usePerHour * gmin) / 60);
      if (g.fuel <= 0) {
        g.on = false;
        this.showNotice('Máy phát điện hết xăng!');
      }
      // GĐ14: a running generator wears out (1 condition per
      // game-hour); at 0 it dies and cannot be restarted until it is
      // repaired (Electrical 3 + scrap metal + wire).
      const condBefore = genCondition(g);
      g.condition = genWearAfter(condBefore, gmin / 60);
      if (condBefore > 0 && g.condition <= 0) {
        g.on = false;
        this.showNotice('Máy phát điện đã hỏng! Cần sửa (Điện 3 + phế liệu + dây điện).');
      }
    }
    if (anyGenOn) {
      this.genNoiseT -= dt;
      if (this.genNoiseT <= 0) {
        this.genNoiseT = 5;
        for (const g of this.generators) {
          if (g.on) this.emitNoise('generator', g.x, g.y);
        }
      }
    }

    // --- GĐ14: campfires burn fuel (1 plank / game-hour) and rain
    // puts them out after CAMPFIRE_RAIN_MIN minutes in the wet. The
    // tick runs on game-minutes, so sleeping at 10x burns the fire
    // 10x faster — a fire left burning while you sleep can be dead
    // (or rained out) by morning. Unlit campfires stay put (they can
    // be relit while they still have fuel).
    const out = tickCampfires(this.campfires, gmin, isWetWeather(weather));
    for (const e of out) {
      this.showNotice(
        e.reason === 'fuel' ? 'Lửa trại đã tắt — hết củi!' : 'Lửa trại bị mưa dập tắt!',
      );
    }

    // --- GĐ15: traps roll their catch check on game-minutes, so
    // sleeping at 10x fast-forwards the wait too — a baited trap can
    // hold an animal by morning. The roll happens at most once per
    // tick even when the clock jumped far past the check time.
    const trapLv = skillLevel(this.character.skills, 'trapping');
    const caught = tickTraps(this.traps, this.clockMin, trapLv, (x, y) => this.trapSiteBonusAt(x, y), this.trapRng);
    for (const c of caught) {
      this.showNotice(`Bẫy của bạn bắt được ${trapAnimalById(c.animal).name}!`);
    }

    // --- GĐ13: house alarms — a wailing alarm re-emits its 100m noise
    // every 5 real seconds (noise events live 5s, so the attraction
    // stays continuous) and the siren follows the player's distance
    // to the house. The tick runs on game-minutes, so sleeping at 10x
    // also runs the alarm down 10x faster — zombies gather on the
    // house while the player sleeps through it. Independent of the
    // helicopter: both noises share the same investigate path.
    if (this.alarms.active) {
      const tick = alarmTick(this.alarms, this.clockMin);
      if (tick === 'ended') {
        this.sfx.setAlarmLevel(0);
        this.showNotice('Còi báo động đã tắt.');
      } else {
        this.alarmNoiseT -= dt;
        if (this.alarmNoiseT <= 0) {
          this.alarmNoiseT = ALARM.reEmitSec;
          const door = this.getDoor(this.alarms.active.bIdx);
          this.emitNoise('alarm', door.mid.x, door.mid.y);
        }
        this.sfx.setAlarmLevel(this.alarmLevelFor(this.alarms.active.bIdx));
      }
    }

    // --- GĐ14: motion sensors — scanned once a real second; a sensor
    // chirps (player-only alert, no zombie noise) when a zombie is
    // within 10m of its door, at most once per 5 game-minutes per
    // sensor. The tick runs on game-minutes, so the cooldown is in
    // game time (sleeping through an alert still spends it).
    this.sensorScanT -= dt;
    if (this.sensorScanT <= 0) {
      this.sensorScanT = ELECTRICAL.sensorScanSec;
      const fired = scanMotionSensors(
        this.sensors,
        this.zombies,
        (b) => {
          const d = this.getDoor(b);
          return { x: d.mid.x, y: d.mid.y };
        },
        this.clockMin,
      );
      for (const i of fired) {
        this.sensors[i].lastAlertMin = this.clockMin;
        this.sfx.beep();
        this.showNotice('Cảm biến chuyển động: có zombie gần cửa!');
      }
    }

    // --- rain collectors gather water while it rains ---
    const gain = collectorGainPerHour(weather);
    if (gain > 0) {
      for (const b of this.built) {
        if (b.kind !== 'collector') continue;
        b.water = Math.min(COLLECTOR.cap, (b.water ?? 0) + (gain * gmin) / 60);
      }
    }

    // --- fridge aging: food in a POWERED fridge ages 4x slower ---
    if (this.containerLoot.size > 0) {
      for (const [key, items] of this.containerLoot) {
        const sep = key.indexOf(':');
        const bIdx = Number(key.slice(0, sep));
        const furnId = key.slice(sep + 1);
        const it = this.interiors.get(bIdx);
        const f = it?.furniture.find((x) => x.id === furnId);
        if (!f || f.container !== 'fridge') continue;
        if (!this.isBuildingPowered(bIdx)) continue;
        for (const inst of items) {
          inst.fridgeMin = (inst.fridgeMin ?? 0) + gmin;
        }
      }
    }
  }

  /** Rain streaks / snow dots / fog tint, drawn screen-fixed each frame. */
  private drawWeather(dt: number): void {
    const g = this.weatherGfx;
    if (!g) return;
    g.clear();
    const w = this.scale.width;
    const h = this.scale.height;
    const weather = this.currentWeather();
    if (weather === 'rain_light' || weather === 'rain_heavy') {
      const n = weather === 'rain_heavy' ? 70 : 40;
      const speed = weather === 'rain_heavy' ? 900 : 600;
      while (this.rainDrops.length < n) {
        this.rainDrops.push({
          x: Math.random() * w,
          y: Math.random() * h,
          len: 10 + Math.random() * 8,
          speed: speed * (0.8 + Math.random() * 0.4),
        });
      }
      this.rainDrops.length = n;
      g.lineStyle(1, 0x9ab8d0, 0.55);
      for (const d of this.rainDrops) {
        d.y += d.speed * dt;
        d.x -= d.speed * dt * 0.25;
        if (d.y > h + 20) {
          d.y = -20;
          d.x = Math.random() * (w + 100);
        }
        if (d.x < -20) d.x = w + 10;
        g.lineBetween(d.x, d.y, d.x + d.len * 0.25, d.y + d.len);
      }
    } else {
      this.rainDrops.length = 0;
    }
    if (weather === 'snow') {
      const n = 45;
      while (this.snowFlakes.length < n) {
        this.snowFlakes.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1 + Math.random() * 2,
          speed: 40 + Math.random() * 40,
          sway: Math.random() * Math.PI * 2,
        });
      }
      this.snowFlakes.length = n;
      g.fillStyle(0xffffff, 0.85);
      for (const f of this.snowFlakes) {
        f.y += f.speed * dt;
        f.sway += dt;
        const x = f.x + Math.sin(f.sway) * 12;
        if (f.y > h + 4) {
          f.y = -4;
          f.x = Math.random() * w;
        }
        g.fillCircle(x, f.y, f.r);
      }
    } else {
      this.snowFlakes.length = 0;
    }
    if (weather === 'fog') {
      g.fillStyle(0xb8c0c8, 0.18);
      g.fillRect(0, 0, w, h);
    }
    // GĐ38: Hanoi Typhoon storm rain streaks + white lightning flashes
    if (this.typhoon && (this.typhoon.phase === 'landfall' || this.typhoon.lightningFlash > 0.02)) {
      if (this.typhoon.phase === 'landfall') {
        g.lineStyle(1.5, 0xa8cbe0, 0.55);
        for (let i = 0; i < 36; i++) {
          const sx = ((i * 97 + this.gfxClockSec * 520) % (w + 160)) - 80;
          const sy = ((i * 73 + this.gfxClockSec * 840) % (h + 120)) - 60;
          g.lineBetween(sx, sy, sx - 18, sy + 26);
        }
      }
      if (this.typhoon.lightningFlash > 0.02) {
        g.fillStyle(0xeef6ff, Math.min(0.55, this.typhoon.lightningFlash * 0.55));
        g.fillRect(0, 0, w, h);
      }
    }
    // GĐ40: Hazmat Bloater toxic cloud cough haze
    if (this.siege && this.siege.coughTimerSec > 0) {
      g.fillStyle(0xa8c832, 0.16);
      g.fillRect(0, 0, w, h);
    }
  }

  // GĐ6: wounds / infection / pain tick with the clock (game-minutes, so
  // sleeping at 10x also accelerates bleeding and healing — Zomboid
  // fast-forward). Bleeding / Knox / food poisoning drain HP through
  // damagePlayer (no flash, like starvation); a fed, hydrated,
  // non-bleeding player slowly regenerates.
  private tickMedical(dt: number): void {
    const gmin = dt * SURVIVAL.minPerRealSec * (this.sleeping ? SLEEP.timeMult : 1);
    if (gmin <= 0) return;
    // GĐ7: First Aid speeds wound healing (+8% per level)
    // GĐ15: Fast Healer multiplies the healing rate (x1.3)
    // GĐ51: underweight heals slower (a starved body mends slowly)
    // GĐ58: sleep quality — wounds + regen heal faster on a good bed,
    // slower on the floor / ground (only while asleep; awake = ×1).
    const sleepHealMult = this.sleeping ? SLEEP_SPOTS[this.sleepSpot].healMult : 1;
    const res = tickMedical(
      this.medical,
      gmin,
      this.clockMin,
      skillLevel(this.character.skills, 'firstAid'),
      this.character.effects.healMult * weightHealMult(this.weight.kg) * sleepHealMult,
      Math.random,
      // GĐ61: Well Fed (hunger >= 75) doubles food-sickness recovery
      // (B42); sleeping needs no extra multiplier — the game clock
      // already runs 10x faster while asleep.
      this.hunger >= FP.wellFedAt,
    );
    // GĐ61: vomiting from food poisoning (Sick stage+) — loses water
    // and hunger at once (B42 symptom).
    if (res.vomited) {
      this.thirst = Math.max(0, this.thirst - FP.vomitThirst);
      this.hunger = Math.max(0, this.hunger - FP.vomitHunger);
      this.showNotice(`Nôn mửa vì ngộ độc! (khát −${FP.vomitThirst}, đói −${FP.vomitHunger})`);
    }
    // the smell radius follows the bleeding state (GĐ3 wired it up)
    this.bleeding = isBleeding(this.medical);
    let hpDelta = res.hpDelta;
    hpDelta +=
      regenPerTick(this.medical, gmin, this.hunger, this.thirst) *
      weightHealMult(this.weight.kg) *
      sleepHealMult;
    if (hpDelta < 0) this.damagePlayer(-hpDelta, false);
    else if (hpDelta > 0) this.health = Math.min(SURVIVAL.maxHealth, this.health + hpDelta);
    // the Knox infection kills on its own clock (2-3 days) even at full HP
    if (!this.gameOver && knoxDeathDue(this.medical, this.clockMin)) {
      this.deathCause = 'Nhiễm trùng zombie';
      this.damagePlayer(SURVIVAL.maxHealth + 1, false);
    }
    // a wound may have healed away — refresh the open health panel then
    // (only on a count change, never every frame: rebuilding the panel
    // each frame would destroy the text under the mouse)
    if (this.healthOpen && this.medical.wounds.length !== this.healthWoundCount) {
      this.healthWoundCount = this.medical.wounds.length;
      this.healthSel = Math.max(0, Math.min(this.healthSel, this.medical.wounds.length - 1));
      this.buildHealthPanel();
    }
  }

  // GĐ2: J = attack with the equipped weapon; 1/2 = quick eat/drink from
  // the inventory; E = interact (door / container / ground item);
  // I/Tab = inventory; Esc = close panel; U/Q/X/Enter = panel actions.
  // The game does NOT pause while the inventory is open (Zomboid-style:
  // zombies keep coming — opening your bag mid-fight is a real risk).
  // GĐ4: B = crafting panel (Zomboid B); Z = barricade a door (game-only
  // key — Zomboid has no barricade key); N = remove a plank;
  // F = dismantle furniture; Enter/Esc in placement mode = place/cancel.
  // controls-rework: C = sneak toggle (Zomboid C), L = skills panel
  // (Zomboid L), M = hotwire (freed when sneak moved off M).
  // Bảng phím đầy đủ: src/controls.ts (màn Điều khiển trong Cài đặt).
  private handleUseKeys(): void {
    if (this.keyDown('J')) this.attack();
    if (this.keyJustDown('ONE')) this.quickUse('food');
    if (this.keyJustDown('TWO')) this.quickUse('drink');
    // GĐ53: phím riêng cho tập thể dục — pill "Tập thể dục" chỉ hiện
    // khi không có interactable nào gần hơn (dist 999) nên trên cỏ
    // hái lượm luôn thắng, pill gần như không bao giờ thấy được.
    // 3 cùng hàng phím nhanh 1=Ăn / 2=Uống. Toggle như I/B: bấm
    // lại khi panel đang mở thì đóng; panel khác đang mở thì thôi
    // (như toggle bản đồ P).
    if (this.keyJustDown('THREE')) {
      if (this.exercisePanelOpen) this.closeExercisePanel();
      else if (!this.anyPanelOpen()) this.tryExercise();
    }
    if (this.keyJustDown('E')) {
      // fix-interact-loot (A4): menu chuột phải đang mở thì E chỉ đóng
      // menu (không chạy tương tác — tránh bấm nhầm mục gần nhất).
      if (this.contextMenuOpen) this.closeContextMenu();
      else if (this.invOpen) this.closeInventory();
      else if (this.craftOpen) this.closeCraft();
      else if (this.cookOpen) this.closeCook();
      else if (this.plotOpen) this.closePlot();
      else if (this.healthOpen) this.closeHealth();
      else if (this.skillsOpen) this.closeSkills();
      else this.interact();
    }
    if (
      this.keyJustDown('I') ||
      this.keyJustDown('TAB')
    ) {
      if (this.invOpen) this.closeInventory();
      else {
        if (this.craftOpen) this.closeCraft();
        if (this.cookOpen) this.closeCook();
        if (this.plotOpen) this.closePlot();
        if (this.healthOpen) this.closeHealth();
        if (this.skillsOpen) this.closeSkills();
        this.openInventory();
      }
    }
    // controls-rework: B = crafting panel (Zomboid B — moved off C so
    // C can be sneak, like Zomboid).
    if (this.keyJustDown('B')) {
      if (this.craftOpen) this.closeCraft();
      else {
        if (this.invOpen) this.closeInventory();
        if (this.cookOpen) this.closeCook();
        if (this.plotOpen) this.closePlot();
        if (this.healthOpen) this.closeHealth();
        if (this.skillsOpen) this.closeSkills();
        this.openCraft();
      }
    }
    // GĐ6: H = health panel (body / wounds / treatments); the game does
    // NOT pause while it is open — same as the inventory (Zomboid)
    if (this.keyJustDown('H')) {
      if (this.healthOpen) this.closeHealth();
      else {
        if (this.invOpen) this.closeInventory();
        if (this.craftOpen) this.closeCraft();
        if (this.cookOpen) this.closeCook();
        if (this.plotOpen) this.closePlot();
        if (this.skillsOpen) this.closeSkills();
        this.openHealth();
      }
    }
    // GĐ7: L = skills panel (Zomboid L). When the health panel is open,
    // L still disinfects a wound (the health panel owns L there — same
    // panel-wins pattern as R); when driving, L is the headlights.
    if (this.keyJustDown('L')) {
      if (this.skillsOpen) this.closeSkills();
      else if (
        !this.healthOpen &&
        !this.invOpen &&
        !this.craftOpen &&
        !this.cookOpen &&
        !this.plotOpen
      ) {
        this.openSkills();
      }
    }
    // GĐ7: C = toggle sneak (Zomboid C; slower, harder to spot; cannot
    // run while sneaking — Shift does nothing until you stand back up)
    if (this.keyJustDown('C')) {
      this.sneaking = !this.sneaking;
      this.showNotice(
        this.sneaking ? 'Đang lén lút (chậm hơn, khó bị phát hiện)' : 'Hết lén lút',
      );
    }
    // GĐ20: P toggles the paper Hoàng Cầu world map when no other panel is open
    if (this.keyJustDown('P')) {
      if (this.worldMapOpen) this.closeWorldMap();
      else if (!this.anyPanelOpen()) this.openWorldMap();
    }
    // controls-rework: Z = barricade a door (game-only key — Zomboid
    // has no barricade key; Z is the only free letter, next to WASD).
    if (this.keyJustDown('Z')) this.tryBarricade();
    // GĐ14: O welds a steel plate onto the door (Metalworking 1+)
    if (this.keyJustDown('O')) this.tryBarricadeMetal();
    if (this.keyJustDown('N')) this.tryUnbarricade();
    // GĐ9: F dismantles furniture indoors — outdoors it siphons fuel
    // from the nearest car (only when no panel is open; indoors with
    // nothing to dismantle it keeps the old dismantle notice)
    if (this.keyJustDown('F')) {
      if (this.nearestDismantle) this.tryDismantle();
      else if (!this.anyPanelOpen() && this.nearestWindow) this.tryWindowSecondaryAction();
      else if (!this.anyPanelOpen() && this.tryRefuelNearestBike()) { /* refueled motorbike */ }
      else if (!this.anyPanelOpen() && this.currentBuilding < 0) this.trySiphon();
      else if (!this.anyPanelOpen()) this.tryDismantle();
    }
    // GĐ9: car actions on foot (only when no panel is open):
    // T = open the trunk, R = reload, M = hotwire a locked car
    // (controls-rework: hotwire moved L -> M so L can be the skills
    // panel, like Zomboid — M was freed when sneak moved to C)
    // fix-interact-loot (A5): R CHỈ nạp đạn / thông nòng (vanilla) —
    // kể cả khi đang đứng gần xe. Sửa xe KHÔNG còn trên R nữa: dùng
    // menu chuột phải vào xe ('Sửa xe') hoặc pill 'Sửa xe' trên cảm
    // ứng (tryRepair, đi qua onAction — xem handleTouchAction).
    // GĐ11: R precedence (documented, tested in check_firearms.mjs):
    //   1. health panel open -> R removes a bandage (handled in the
    //      healthOpen block below; this block is gated on !anyPanelOpen,
    //      so a panel always wins over the gun)
    //   2. otherwise -> R reloads the equipped gun (or clears a jam);
    //      with no gun equipped it notices (repair hint moved to the
    //      right-click menu / 'Sửa xe' pill).
    //   GĐ82: gun REPAIR is deliberately NOT on R — R is the
    //   combat-urgent key; repair is maintenance, done from the bag
    //   panel ("Gộp súng") for guns and from the menu / pill for cars.
    if (!this.anyPanelOpen() && !this.placing) {
      if (this.keyJustDown('T')) this.tryOpenTrunk();
      if (this.keyJustDown('R')) this.tryReload();
      if (this.keyJustDown('M')) this.tryHotwire();
    }
    // GĐ5: G = dig a farm plot (needs a hoe, on grass); V = dig for worms
    // (needs a trowel, on grass)
    if (this.keyJustDown('G')) this.tryDigPlot();
    if (this.keyJustDown('V')) this.tryDigWorms();
    // GĐ29: Space = shove nearby zombie(s) to knock them down for a zero-wear Ground Stomp
    if (!this.anyPanelOpen() && !this.placing && this.keyJustDown('SPACE')) this.shove();
    // GĐ4: placement mode — Enter places the ghost tile, Esc cancels
    // fix1: đọc cạnh ESC đúng 1 lần/frame vào biến cục bộ. VirtualInput
    // .justPressed() TIÊU THỤ cạnh ngay lần đọc đầu (khác JustDown của
    // bàn phím vật lý — đọc nhiều lần trong 1 frame vẫn true), nên đọc
    // ESC 8 lần như trước làm nút II cảm ứng KHÔNG BAO GIỜ tạm dừng
    // được: cạnh bị ăn ở lần kiểm tra đóng túi đầu tiên, lần kiểm tra
    // tạm dừng cuối không còn thấy gì. Đọc 1 lần rồi dùng chung biến
    // thì cảm ứng y hệt bàn phím (kể cả chuỗi đóng bảng -> tạm dừng).
    const esc = this.keyJustDown('ESC');
    if (this.placing) {
      if (this.keyJustDown('ENTER')) this.tryPlaceBuild();
      if (esc) {
        this.placing = null;
        this.showNotice('Đã hủy xây dựng');
      }
    }
    if (esc && this.invOpen) this.closeInventory();
    if (esc && this.craftOpen) this.closeCraft();
    if (esc && this.cookOpen) this.closeCook();
    if (esc && this.plotOpen) this.closePlot();
    if (esc && this.healthOpen) this.closeHealth();
    if (esc && this.skillsOpen) this.closeSkills();
    if (esc && this.worldMapOpen) this.closeWorldMap();
    if (esc && this.npcDialogOpen) this.closeNpcDialog();
    if (esc && this.exercisePanelOpen) this.closeExercisePanel();
    if (esc && this.rottenConfirmOpen) this.closeRottenConfirm();
    if (esc && this.alarmPanelOpen) this.closeAlarmPanel();
    // fix-interact-loot (A4): Esc đóng menu chuột phải (không tạm dừng)
    if (esc && this.contextMenuOpen) this.closeContextMenu();
    // GĐ10: Esc with nothing open pauses the game (Save & quit to menu)
    if (
      esc &&
      !this.invOpen &&
      !this.craftOpen &&
      !this.cookOpen &&
      !this.plotOpen &&
      !this.healthOpen &&
      !this.skillsOpen &&
      !this.worldMapOpen &&
      !this.npcDialogOpen &&
      !this.exercisePanelOpen &&
      !this.alarmPanelOpen &&
      !this.victoryOpen &&
      !this.contextMenuOpen &&
      !this.placing
    ) {
      this.togglePause();
    }
    if (this.invOpen) {
      if (this.keyJustDown('U')) this.useSelected();
      if (this.keyJustDown('Q')) this.equipSelected();
      if (this.keyJustDown('X')) this.dropSelected();
      if (this.keyJustDown('ENTER')) this.transferSelected();
    }
    // GĐ6: health panel actions — U bandage, L disinfect, K stitch,
    // R remove bandage, Y splint a fracture, P painkillers, T antibiotics
    if (this.healthOpen) {
      if (this.keyJustDown('U')) this.treatSelected('bandage');
      if (this.keyJustDown('L')) this.treatSelected('disinfect');
      if (this.keyJustDown('K')) this.treatSelected('stitch');
      if (this.keyJustDown('R')) this.treatSelected('removeBandage');
      if (this.keyJustDown('Y')) this.treatSelected('splint');
      if (this.keyJustDown('P')) this.useHealthMedicine('painkillers');
      if (this.keyJustDown('T')) this.useHealthMedicine('antibiotics');
    }
    if (this.craftOpen) {
      if (this.keyJustDown('ENTER')) this.craftSelected();
    }
    if (this.cookOpen) {
      if (this.keyJustDown('ENTER')) this.cookSelected();
    }
    if (this.plotOpen) {
      if (this.keyJustDown('ENTER')) this.plotSelected();
    }
  }

  /** Eat the first food / drink the first water in the inventory.
   * GĐ5: quick-eat skips rotten food when a fresh one exists (Zomboid
   * warns you before eating rotten food — the panel lets you choose). */
  private quickUse(kind: 'food' | 'drink'): void {
    let inst: ItemInstance | null = null;
    for (const it of this.inventory.items) {
      if (itemDef(it).kind !== kind) continue;
      if (!inst) inst = it;
      if (kind === 'food' && freshnessOf(itemDef(it), it.bornMin, this.clockMin, it.fridgeMin) > 0) {
        inst = it;
        break;
      }
    }
    if (!inst) {
      this.showNotice(kind === 'food' ? 'Không có đồ ăn trong túi' : 'Không có nước trong túi');
      return;
    }
    this.useItem(inst);
  }

  /** Apply an item's effect and remove it from the inventory.
   * GĐ5: food goes through eatValues — freshness scales the hunger,
   * rotten food poisons, mushrooms can be poisonous.
   * GĐ6: poisoning is now a STATUS (nausea, slow HP drain for hours),
   * not an instant HP hit. Medical items treat wounds (bandage stops
   * bleeding, alcohol disinfects, suture stitches, splint splints,
   * painkillers clear pain, antibiotics clear normal wound infection)
   * — they are routed by item id, and are NOT consumed when there is
   * nothing for them to treat. */
  private useItem(inst: ItemInstance, opts?: { confirmedRotten?: boolean }): void {
    const def = itemDef(inst);
    // GĐ10: raw rainwater is dirty — a little thirst, then food
    // poisoning (Zomboid: unclean water makes you sick). Boil it at a
    // stove first (recipe 'Đun nước mưa').
    if (inst.defId === 'rainwater') {
      this.thirst = Math.min(SURVIVAL.maxThirst, this.thirst + 10);
      addFoodPoisoning(this.medical, 'rainwater');
      this.sfx.drink();
      this.showNotice('Nước mưa chưa đun — uống vào bị ngộ độc! Đun sôi ở bếp trước.');
      this.inventory.removeItem(inst);
      if (this.invOpen) this.buildPanel();
      return;
    }
    // GĐ20: reading an annotated survivor map reveals a barricaded Safehouse on the paper map
    if (inst.defId === 'annotated_map') {
      const res = revealNextSafehouse(this.safehouses, this.mapNotes, this.mapNoteNextId++);
      const advanced = addExtractionIntel(this.extraction);
      if (advanced) {
        this.showNotice(`Đã giải mã tần số sơ tán! Tới ${this.extraction.radioName} sửa đài gọi trực thăng!`);
      } else if (res.safehouse) {
        this.showNotice(`Đã đánh dấu nhà trú ẩn lên bản đồ (P): ${res.safehouse.title} — "${res.safehouse.diaryEntry}"`);
      } else {
        this.showNotice('Tất cả nhà trú ẩn trên bản đồ Hoàng Cầu đều đã được đánh dấu.');
      }
      this.inventory.removeItem(inst);
      if (this.invOpen) this.buildPanel();
      return;
    }
    // GĐ52: compost is applied from the plot panel, not eaten — and
    // dry leaves only go into the composter bin. Point at the right
    // place instead of silently doing nothing.
    if (inst.defId === 'compost') {
      this.showNotice('Phân compost: bón cho luống đang trồng — mở luống (E) rồi chọn "Bón phân compost"');
      return;
    }
    // GĐ77: bone meal is applied from the plot panel, like compost.
    if (inst.defId === 'bone_meal') {
      this.showNotice('Bột xương: bón cho luống đang trồng — mở luống (E) rồi chọn "Bón bột xương"');
      return;
    }
    if (inst.defId === 'dry_leaves') {
      this.showNotice('Lá khô: bỏ vào thùng ủ phân (E ở thùng) để ủ thành phân compost');
      return;
    }
    // GĐ65: alcohol — a drink with an entry in ALCOHOL_DRINKS is not
    // just thirst: it cuts stress / unhappiness / boredom / panic
    // (B42 — see alcohol.ts) and raises the drunk meter (an empty
    // stomach gets you drunk faster). The generic food/drink branch
    // below would only restore thirst, so alcohol is handled here,
    // like rainwater above. The bottle is consumed either way.
    if (ALCOHOL_DRINKS[inst.defId]) {
      const d = ALCOHOL_DRINKS[inst.defId];
      const prevLevel = drunkLevel(this.alcohol.level);
      const res = drinkAlcohol(this.alcohol, inst.defId, this.hunger);
      this.alcohol = res.state;
      if (def.thirst) this.thirst = Math.min(SURVIVAL.maxThirst, this.thirst + def.thirst);
      const relief = applyDrinkRelief(this.mood, this.panic, inst.defId);
      this.mood = relief.mood;
      this.panic = relief.panic;
      this.sfx.drink();
      this.inventory.removeItem(inst);
      if (this.invOpen) this.buildPanel();
      const lv = drunkLevel(this.alcohol.level);
      this.showNotice(
        `Uống ${def.name} — căng thẳng −${d.stressRelief}, buồn bã −${d.unhappyRelief}` +
          (lv >= 1 ? `, ${DRUNK_LEVEL_NAME[lv].toLowerCase()} (${Math.round(this.alcohol.level)}%)` : '') +
          (res.emptyStomach ? ' (uống lúc đói — say nhanh hơn!)' : ''),
      );
      // GĐ65: very drunk = pass out on the floor (B42: "falls asleep
      // on the floor") — only on the climb into level 4, and only on
      // foot (not while driving / riding / already asleep).
      if (shouldPassOut(prevLevel, lv) && !this.sleeping && !this.driving && this.ridingBike === null) {
        this.showNotice('Say bí tỉ — ngất xỉu, ngủ gục tại chỗ!');
        this.startSleep(null);
      }
      return;
    }
    if (def.kind === 'food' || def.kind === 'drink') {
      // GĐ61: rotten food asks first (Zomboid marks it rotten in the
      // tooltip) — eating it by accident is not an option. The confirm
      // panel calls useItem again with confirmedRotten set.
      if (
        def.kind === 'food' &&
        !opts?.confirmedRotten &&
        freshnessOf(def, inst.bornMin, this.clockMin, inst.fridgeMin) <= 0
      ) {
        this.openRottenConfirm(inst);
        return;
      }
      const ev = eatValues(def, inst, this.clockMin, Math.random);
      // GĐ7: Cooking — food the player cooked restores more hunger
      // (+5% per Cooking level, applied to the final (possibly stale)
      // hunger value)
      if (isCookedFood(def.id) && ev.hunger > 0) {
        ev.hunger = Math.round(
          ev.hunger * cookingHungerMult(skillLevel(this.character.skills, 'cooking')),
        );
      }
      if (ev.hunger) this.hunger = Math.min(SURVIVAL.maxHunger, this.hunger + ev.hunger);
      if (ev.thirst) this.thirst = Math.min(SURVIVAL.maxThirst, this.thirst + ev.thirst);
      // GĐ51: weight — the calories of the item EATEN count, not the
      // hunger restored (hunger caps at 100, but Zomboid lets you eat
      // past full — that is how weight is gained). Rotten food restores
      // 0 hunger so it adds 0 kcal; drinks restore 0 hunger too.
      if (ev.hunger > 0) this.weight = addKcal(this.weight, ev.hunger * WEIGHT.kcalPerHunger);
      // GĐ54: mood — rotten food makes you sad (B42: bad food), a
      // cooked meal cheers you up (B42: good food). Rotten food
      // restores 0 hunger and poisons; a poisonous mushroom is "bad"
      // but not "rotten". Plain drinks do not touch the mood —
      // alcoholic drinks are intercepted above (GĐ65) and do.
      if (def.kind === 'food') {
        const fresh = freshnessOf(def, inst.bornMin, this.clockMin, inst.fridgeMin);
        this.mood = noteEaten(this.mood, {
          rotten: fresh <= 0,
          poisoned: ev.poisoned,
          cooked: isCookedFood(def.id) && ev.hunger > 0,
        });
      }
      // GĐ61: lemongrass is the B42 food-sickness remedy (-12 points,
      // 6-game-hour cooldown — see foodpoison.ts). It is still eaten
      // as food (its small hunger above); the relief is extra.
      let lgNote = '';
      if (inst.defId === 'lemongrass') {
        const lg = takeLemongrass(this.medical, this.clockMin);
        if (lg.ok) lgNote = ` — ngộ độc thực phẩm −${FP.lemongrassRelief}`;
        else if (lg.reason === 'cooldown') lgNote = ' (sả chưa có tác dụng lại — đợi một lúc)';
      }
      if (ev.poisoned) {
        // GĐ61: rotten food / poisonous mushroom / raw meat add points
        // to the 0..100 sickness meter (B42 Sick ladder — only the
        // Fever stage drains HP; rest + staying Well Fed recovers it).
        const kind =
          def.id === 'mushroom' ? 'mushroom' : def.id === 'meat_raw' ? 'rawmeat' : 'rotten';
        addFoodPoisoning(this.medical, kind);
        this.showNotice(
          `${sicknessLabel(this.medical.foodSickness)} — nghỉ ngơi + ăn no sẽ khỏi nhanh${lgNote}`,
        );
      } else if (ev.hpDelta > 0) {
        this.health = Math.min(SURVIVAL.maxHealth, this.health + ev.hpDelta);
        this.showNotice(
          `Đã ăn: ${def.name}${ev.hunger > 0 && ev.hunger < (def.hunger ?? 0) ? ' (hơi ôi, ít no hơn)' : ''}${lgNote}`,
        );
      } else {
        this.showNotice(`Đã ăn: ${def.name}${lgNote}`);
      }
      // GĐ10: eating / drinking sounds
      if (def.kind === 'drink') this.sfx.drink();
      else this.sfx.eat();
      this.inventory.removeItem(inst);
      // fix-tutorial-rebind (B5): bước 3 — ăn (chỉ đồ ăn, không tính
      // uống; đồ ôi chưa xác nhận thì chưa tới đây — xem nhánh
      // openRottenConfirm ở trên).
      if (def.kind === 'food') this.onTutorialEvent('eat');
    } else if (def.kind === 'medical') {
      this.useMedical(inst);
    } else if (inst.defId === 'radio') {
      // GĐ8: a portable radio runs on batteries (1 per 6 game-hours).
      // Toggle it on/off from the inventory; the 09:00 forecast and
      // shutoff warnings only air while it is on.
      if (this.radioOn) {
        this.radioOn = false;
        this.broadcast = '';
        this.showNotice('Đã tắt radio');
      } else if (countOfDef(this.inventory, 'battery') > 0) {
        this.radioOn = true;
        this.radioMin = 0;
        this.broadcast = 'Radio đã bật — bản tin thời tiết lúc 09:00.';
        this.showNotice('Đã bật radio (dùng pin)');
      } else {
        this.showNotice('Radio cần pin — tìm pin trong nhà rồi bật lại.');
      }
    } else if (inst.defId === 'motion_sensor') {
      // GĐ14: place the sensor on the nearest door (within 2m of the
      // opening) — one sensor per door, max 10 placed. It chirps when
      // a zombie comes within 10m of that door.
      if (this.sensors.length >= ELECTRICAL.sensorMax) {
        this.showNotice(`Đã đặt tối đa ${ELECTRICAL.sensorMax} cảm biến`);
      } else {
        const bIdx = this.nearestDoorIdx(ELECTRICAL.sensorPlaceReach);
        if (bIdx === null) {
          this.showNotice('Đứng gần cửa (trong 2m) để đặt cảm biến');
        } else if (this.sensors.some((s) => s.bIdx === bIdx)) {
          this.showNotice('Cửa này đã có cảm biến rồi');
        } else {
          this.sensors.push({
            bIdx,
            lastAlertMin: this.clockMin - ELECTRICAL.sensorCooldownMin,
          });
          this.inventory.removeItem(inst);
          this.gainSkillXp('electrical', SKILL_XP.electricalSensor);
          this.showNotice('Đã đặt cảm biến chuyển động ở cửa — nó sẽ kêu khi có zombie trong 10m');
          if (this.invOpen) this.buildPanel();
        }
      }
    } else if (inst.defId === 'generator') {
      // GĐ8: place the generator on the ground (outdoors, like a build).
      // It must be outside (carbon monoxide) and near a building to
      // power anything — the ghost tile shows whether the spot is legal.
      if (this.timed) {
        this.showNotice('Đang làm việc khác — đợi xong đã');
        return;
      }
      this.closeInventory();
      this.placing = { buildKind: 'generator', recipeId: 'generator', genItem: inst };
      this.showNotice('Đặt máy phát điện: chọn chỗ ngoài trời gần nhà, Enter để đặt, Esc để hủy');
    } else if (def.kind === 'book' && def.bookSkill !== undefined && def.bookVolume !== undefined) {
      // GĐ13: read a skill book (timed action — moving or being hit
      // cancels it, but the pages read are kept; see cancelTimed).
      // The book is NOT consumed. Reading a volume you already read
      // or already outgrew does nothing (Zomboid: no benefit).
      const skill = def.bookSkill;
      const volume = def.bookVolume;
      if (isBookRead(this.booksRead, skill, volume)) {
        this.showNotice('Đã đọc quyển này rồi — không cần đọc lại');
        return;
      }
      const lv = skillLevel(this.character.skills, skill);
      const [, hi] = bookVolumeRange(volume);
      if (lv + 1 > hi) {
        this.showNotice(`Đã vượt cấp của ${def.name} rồi — đọc không có tác dụng`);
        return;
      }
      const totalSec = bookReadMinutes(volume) / SURVIVAL.minPerRealSec;
      const done = this.readProgress[inst.defId] ?? 0;
      const left = totalSec * (1 - done);
      const label = done > 0 ? `Đọc ${def.name} (tiếp tục ${Math.round(done * 100)}%)` : `Đọc ${def.name}`;
      this.startTimed({ kind: 'read', label, total: totalSec, left, book: inst });
    } else if (def.kind === 'newspaper') {
      // GĐ62: read the newspaper once (timed action — moving or being
      // hit cancels it, but the pages read are kept, like a book).
      // A newspaper eases boredom (and a little unhappiness/stress —
      // see the 'readPress' stimulus in moodles.ts), never XP.
      if (this.newspaperRead) {
        this.showNotice('Đã đọc tờ báo này rồi — không cần đọc lại');
        return;
      }
      const totalSec = NEWSPAPER_READ_MIN / SURVIVAL.minPerRealSec;
      const done = this.pressProgress[inst.defId] ?? 0;
      const left = totalSec * (1 - done);
      const label = done > 0 ? `Đọc ${def.name} (tiếp tục ${Math.round(done * 100)}%)` : `Đọc ${def.name}`;
      this.startTimed({ kind: 'readPress', label, total: totalSec, left, press: inst });
    } else if (def.kind === 'magazine' && def.magazineSkill !== undefined) {
      // GĐ62 + GĐ71: read a skill magazine once (timed action, like a
      // book). Vanilla B42: a magazine teaches 1–2 recipes (see
      // MAGAZINE_RECIPES in press.ts) — NO XP, only recipes + the
      // usual boredom/stress relief (see the 'readMagazine' stimulus
      // in moodles.ts). There is no level cap on reading: any level
      // can learn the recipes.
      const skill = def.magazineSkill;
      if (isMagazineRead(this.magazinesRead, skill)) {
        this.showNotice('Đã đọc tạp chí này rồi — không cần đọc lại');
        return;
      }
      const totalSec = MAGAZINE_READ_MIN / SURVIVAL.minPerRealSec;
      const done = this.pressProgress[inst.defId] ?? 0;
      const left = totalSec * (1 - done);
      const label = done > 0 ? `Đọc ${def.name} (tiếp tục ${Math.round(done * 100)}%)` : `Đọc ${def.name}`;
      this.startTimed({ kind: 'readMagazine', label, total: totalSec, left, press: inst });
    } else if (inst.defId === 'fire_extinguisher') {
      // GĐ71: spray the nearest molotov fire pool within 3m — one
      // use per spray (5 per canister, like the gun cleaning kit).
      // Campfires and burning corpses are deliberate fires, not
      // something you spray away.
      const pool = nearestPoolInRange(this.firePools, this.player.x, this.player.y);
      if (!pool) {
        this.showNotice('Không có vũng lửa nào trong 3m — bình chữa cháy chỉ dập lửa Molotov');
        return;
      }
      const usesLeft = typeof inst.uses === 'number' && Number.isFinite(inst.uses) ? Math.max(0, Math.floor(inst.uses)) : EXTINGUISHER_USES;
      if (usesLeft <= 0) {
        this.showNotice('Bình chữa cháy đã hết — chế bình mới (Tạp chí Xe máy)');
        return;
      }
      this.firePools = extinguishPool(this.firePools, pool);
      inst.uses = usesLeft - 1;
      if (inst.uses <= 0) this.inventory.removeItem(inst);
      this.showNotice(inst.uses > 0 ? `Đã dập vũng lửa (bình còn ${inst.uses} lần)` : 'Đã dập vũng lửa — bình chữa cháy đã hết');
      return;
    } else if (inst.defId === 'alarm_clock') {
      // GĐ62: the alarm is set at bedtime, not from the inventory —
      // carry the clock, then pick a wake hour when you go to sleep.
      this.showNotice('Đồng hồ báo thức — đặt giờ dậy lúc đi ngủ (mang theo trong túi là được)');
      return;
    } else if (inst.defId === 'cigarettes') {
      // GĐ56: light one cigarette (timed action — see trySmoke). The
      // pack is stackable: the label already shows (×N) cigarettes left.
      this.trySmoke();
    } else if (def.kind === 'vhs') {
      // GĐ45: a tape only plays on a TV — use E at a powered TV
      // (tryWatchTv), not from the inventory.
      this.showNotice('Băng VHS xem trên ti vi — đứng gần ti vi có điện rồi bấm E');
      return;
    } else if (inst.defId === 'molotov') {
      // GĐ14: throw the molotov in the facing direction — it shatters
      // into a 3m fire pool for 10 seconds. Fire can only land
      // outdoors on dry land (a throw at an indoor wall fizzles — the
      // house never burns), and the fire cap gates the throw (the
      // molotov is kept when refused).
      if (this.timed) {
        this.showNotice('Đang làm việc khác — đợi xong đã');
        return;
      }
      if (!this.fireCapOpen()) {
        this.showNotice('Quá nhiều đám lửa đang cháy — không ném được lúc này');
        return;
      }
      const landing = molotovLanding(
        this.player.x,
        this.player.y,
        this.faceDir.x,
        this.faceDir.y,
        MOLOTOV_RANGE,
        {
          isInsideBuilding: (x, y) => this.insideBuilding(x, y) >= 0,
          isWater: (x, y) => this.map.water.some((w) => pointInPoly(x, y, w.poly)),
        },
      );
      if (!landing) {
        this.showNotice('Không ném được vào trong nhà — lửa không cháy trong nhà');
        return;
      }
      this.inventory.removeItem(inst);
      this.firePools.push({
        id: this.firePoolNextId++,
        x: landing.x,
        y: landing.y,
        r: MOLOTOV_POOL_RADIUS,
        leftSec: MOLOTOV_POOL_SEC,
      });
      this.sfx.swing(); // throw whoosh
      this.showNotice('Bom xăng vỡ — lửa bùng lên!');
    } else if (inst.defId === 'gasoline') {
      if (this.tryRefuelNearestBike(inst)) {
        if (this.invOpen) this.buildPanel();
        return;
      }
      this.showNotice('Đứng gần xe máy (Cub 81 / Minsk) để đổ xăng, hoặc mang lại gần máy phát điện');
      return;
    } else if (inst.defId === 'plank') {
      // GĐ14: a plank used near a campfire is fuel for it (+1
      // game-hour). Anywhere else a plank is just a crafting
      // ingredient — it does nothing on its own.
      const cf = nearestCampfire(this.campfires, this.player.x, this.player.y, CAMPFIRE_REACH);
      if (!cf) {
        this.showNotice(`${def.name} không dùng trực tiếp được`);
        return;
      }
      this.inventory.removeItem(inst);
      cf.fuelMin += CAMPFIRE_FUEL_PER_PLANK_MIN;
      this.showNotice(
        `Đã thêm củi vào lửa trại (+1 giờ — còn khoảng ${Math.floor(cf.fuelMin / 60)} giờ)`,
      );
    } else {
      this.showNotice(`${def.name} không dùng trực tiếp được`);
      return;
    }
    if (this.invOpen) this.buildPanel();
  }

  /** Use a medical item on the worst wound that needs it (quick use).
   * Returns false (and does NOT consume the item) when there is nothing
   * for it to treat. The health panel (H) treats a CHOSEN wound. */
  private useMedical(inst: ItemInstance): void {
    const def = itemDef(inst);
    const m = this.medical;
    if (inst.defId === 'bandage') {
      const w = worstOpenWound(m);
      if (!w) {
        this.showNotice('Không có vết thương hở cần băng');
        return;
      }
      if (applyBandage(m, w.id)) {
        this.inventory.removeItem(inst);
        // GĐ7: treating a wound trains First Aid; Hemophobic panics at blood
        this.gainSkillXp('firstAid', SKILL_XP.firstAidPerTreat);
        if (this.character.effects.has('hemophobic')) this.addPanic(30);
        this.showNotice(`Đã băng: ${woundLabel(w)}`);
      }
    } else if (inst.defId === 'alcohol') {
      const w = worstUndisinfectedWound(m);
      if (!w) {
        this.showNotice('Không có vết thương cần khử trùng');
        return;
      }
      if (disinfect(m, w.id)) {
        this.inventory.removeItem(inst);
        this.gainSkillXp('firstAid', SKILL_XP.firstAidPerTreat);
        if (this.character.effects.has('hemophobic')) this.addPanic(30);
        this.showNotice(`Đã khử trùng: ${woundLabel(w)}`);
      }
    } else if (inst.defId === 'suture') {
      const w = worstStitchableWound(m);
      if (!w) {
        this.showNotice('Không có vết rách / vết cắn cần khâu');
        return;
      }
      if (stitch(m, w.id)) {
        this.inventory.removeItem(inst);
        this.gainSkillXp('firstAid', SKILL_XP.firstAidPerTreat);
        if (this.character.effects.has('hemophobic')) this.addPanic(30);
        this.showNotice(
          `Đã khâu: ${woundLabel(w)}${w.disinfected ? '' : ' (chưa khử trùng — dễ nhiễm trùng!)'}`,
        );
      }
    } else if (inst.defId === 'splint') {
      const w = worstUnsplintedFracture(m);
      if (!w) {
        this.showNotice('Không có xương gãy cần nẹp');
        return;
      }
      if (splint(m, w.id)) {
        this.inventory.removeItem(inst);
        this.gainSkillXp('firstAid', SKILL_XP.firstAidPerTreat);
        if (this.character.effects.has('hemophobic')) this.addPanic(30);
        this.showNotice(`Đã nẹp: ${woundLabel(w)}`);
      }
    } else if (inst.defId === 'painkillers') {
      if (m.pain <= 0) {
        this.showNotice('Đang không đau — không cần thuốc giảm đau');
        return;
      }
      takePainkillers(m, this.clockMin);
      this.inventory.removeItem(inst);
      this.showNotice('Đã uống thuốc giảm đau (hết đau ~6 giờ)');
    } else if (inst.defId === 'antibiotics') {
      takeAntibiotics(m, this.clockMin);
      this.inventory.removeItem(inst);
      this.showNotice(
        m.knox
          ? 'Đã uống kháng sinh (trị vết thương nhiễm trùng — KHÔNG chữa được nhiễm trùng zombie)'
          : 'Đã uống kháng sinh (đang trị vết thương nhiễm trùng, 12 giờ)',
      );
    } else if (inst.defId === 'betablockers') {
      // GĐ63: beta-blocker — drains panic fast + cuts new panic gain
      // (B42: panic only, NOT stress or unhappiness). Taking it before
      // a fight is a legit Zomboid tactic, so it works at panic 0 too.
      const doses = takeBetaBlocker(this.meds, this.clockMin);
      this.inventory.removeItem(inst);
      this.showNotice(
        doses > 1
          ? `Đã uống thuốc chẹn beta — liều ${doses}/4 (hoảng sợ giảm nhanh trong ~1 giờ)`
          : 'Đã uống thuốc chẹn beta (hoảng sợ giảm nhanh trong ~1 giờ)',
      );
    } else if (inst.defId === 'sleeping_pills') {
      // GĐ63: sleeping pill — drowsiness for ~4 game-hours (fatigue
      // drains faster while awake) + deeper sleep (×1.5 restore).
      // Re-dosing only refreshes the window (see meds.ts overdose note).
      takeSleepingPill(this.meds, this.clockMin);
      this.inventory.removeItem(inst);
      this.showNotice('Đã uống thuốc ngủ (buồn ngủ trong ~4 giờ — ngủ lúc này hồi mệt nhanh hơn)');
    } else if (inst.defId === 'antidepressants') {
      // GĐ63: antidepressant — slow unhappiness drain after a ~2h
      // delay; a re-dose while active extends the window with no new
      // delay (B42: "extra pills reset the timer").
      const res = takeAntidepressant(this.meds, this.clockMin);
      this.inventory.removeItem(inst);
      this.showNotice(
        res === 'extended'
          ? 'Đã uống thuốc chống trầm cảm (kéo dài tác dụng thêm 12 giờ)'
          : 'Đã uống thuốc chống trầm cảm (chờ ~2 giờ mới bắt đầu có tác dụng)',
      );
    } else if (inst.defId === 'cao_sao_vang') {
      this.health = Math.min(SURVIVAL.maxHealth, this.health + (def.heal ?? 6));
      this.panic = Math.max(0, this.panic - 20);
      m.pain = Math.max(0, m.pain - 15);
      if (this.bodyTemp < 36.8) this.bodyTemp = Math.min(36.8, this.bodyTemp + 0.3);
      this.inventory.removeItem(inst);
      this.showNotice('Đã thoa Cao Sao Vàng (+6 máu, dịu đau & giảm hoảng sợ)');
    } else if (inst.defId === 'knox_serum') {
      const sr = applyKnoxSerum(m, this.clockMin);
      this.health = Math.min(SURVIVAL.maxHealth, this.health + sr.healHp);
      this.inventory.removeItem(inst);
      this.showNotice(sr.message);
    } else {
      this.showNotice(`${def.name} không dùng trực tiếp được`);
      return;
    }
    if (this.healthOpen) this.buildHealthPanel();
  }

  private showNotice(text: string): void {
    this.notice = text;
    this.noticeT = 3;
  }

  // keep the camera centre inside the map (expanded by half the viewport)
  // so dragging cannot pan into the void outside the city
  private clampCamTarget(): void {
    const { minX, minY, maxX, maxY } = this.mapBBox;
    const corners = [
      worldToScreen(minX, minY, 0),
      worldToScreen(maxX, minY, 0),
      worldToScreen(minX, maxY, 0),
      worldToScreen(maxX, maxY, 0),
    ];
    const sx0 = Math.min(...corners.map((c) => c.x));
    const sx1 = Math.max(...corners.map((c) => c.x));
    const sy0 = Math.min(...corners.map((c) => c.y));
    const sy1 = Math.max(...corners.map((c) => c.y));
    const cam = this.cameras.main;
    const hw = this.scale.width / 2 / cam.zoom;
    const hh = this.scale.height / 2 / cam.zoom;
    this.camTarget.x = Phaser.Math.Clamp(this.camTarget.x, sx0 - hw, sx1 + hw);
    this.camTarget.y = Phaser.Math.Clamp(this.camTarget.y, sy0 - hh, sy1 + hh);
  }

  // --- Mobile (M0): shared input — keyboard + touch write into one VirtualInput
  /** Phím đang giữ không (bàn phím vật lý OR phím ảo cảm ứng).
   *  fix-touch-portrait: KHÔNG còn chặn ở portrait nữa — màn dọc chơi
   *  được, phím/nút cảm ứng hoạt động như màn ngang. */
  private keyDown(code: string): boolean {
    // fix-tutorial-rebind (A9): bàn phím đọc qua keymap đã đổi (vd J
    // đổi sang K thì đọc phím K); phím ảo cảm ứng vẫn dùng mã mặc định.
    const k = this.keys[resolveKeyCode(this.keymap, code)];
    return this.vinput.isHeld(code) || (k ? k.isDown : false);
  }

  /** Nhấn cạnh: true đúng 1 lần cho mỗi lần nhấn. Bàn phím dùng JustDown
   *  của Phaser, cảm ứng dùng VirtualInput consume-on-read (hết hạn sau
   *  500ms nếu không ai đọc) — semantics giống nhau nên 1 đường code dùng chung. */
  private keyJustDown(code: string): boolean {
    // fix-tutorial-rebind (A9): như keyDown — đọc phím đã đổi.
    const k = this.keys[resolveKeyCode(this.keymap, code)];
    return this.vinput.justPressed(code) || (k ? Phaser.Input.Keyboard.JustDown(k) : false);
  }

  /** Vector di chuyển: joystick analog nếu đang đẩy, không thì WASD/mũi tên
   *  rời rạc (chuẩn hóa chéo như code cũ). */
  private moveVector(): { x: number; y: number } {
    if (this.vinput.joystickActive) return this.vinput.joystickVector();
    let dx = 0;
    let dy = 0;
    if (this.keyDown('A') || this.keyDown('LEFT')) dx -= 1;
    if (this.keyDown('D') || this.keyDown('RIGHT')) dx += 1;
    if (this.keyDown('W') || this.keyDown('UP')) dy -= 1;
    if (this.keyDown('S') || this.keyDown('DOWN')) dy += 1;
    const len = Math.hypot(dx, dy);
    return len > 0 ? { x: dx / len, y: dy / len } : { x: 0, y: 0 };
  }

  /** Đổi tọa độ màn hình -> tọa độ world cho UI scrollFactor(0).
   *  Camera zoom biến đổi quanh tâm viewport: object scrollFactor(0) ở P
   *  render tại screen = zoom*(P - center) + center, nên P = center +
   *  (S - center)/zoom. getWorldPoint() KHÔNG dùng được ở đây vì nó cộng
   *  thêm scroll (đúng cho object trong world, sai cho UI neo góc).
   *  Dùng cho overlay cảm ứng (và fix neo HUD — xem updateHud). */
  private screenToUiPoint(sx: number, sy: number): { x: number; y: number } {
    const cam = this.cameras.main;
    const z = cam.zoom || 1;
    return {
      x: (sx - cam.width / 2) / z + cam.width / 2,
      y: (sy - cam.height / 2) / z + cam.height / 2,
    };
  }

  /** Bố cục các lớp phủ toàn màn hình (eye-fix2): object scrollFactor(0)
   *  VẪN bị camera zoom biến đổi quanh tâm viewport (screen =
   *  zoom*(P-centre)+centre — đúng hiệu ứng đã sửa cho HUD bằng
   *  screenToUiPoint), nên rect (0,0,w,h) na ná chỉ phủ phần giữa màn
   *  hình (ở zoom 0,75 chỉ phủ 75% ở giữa — browser thấy mảng tối mưa/
   *  tạm dừng nằm giữa màn hình). Sửa: đặt các lớp phủ ở tọa độ UI-world
   *  qua screenToUiPoint + scale 1/zoom, sao cho local (0,0)-(w,h) của
   *  chúng ánh xạ 1:1 ra viewport ở mọi zoom. Gọi mỗi frame trong
   *  update() (zoom đổi qua pinch/lăn chuột bất cứ lúc nào) và khi
   *  resize/tạo panel. Bao gồm cả lớp tối ngủ (cùng mẫu (0,0,w,h)). */
  private layoutDimOverlays(): void {
    const z = this.cameras.main.zoom || 1;
    const w = this.scale.width;
    const h = this.scale.height;
    const tl = this.screenToUiPoint(0, 0);
    const inv = 1 / z;
    if (this.nightRect) this.nightRect.setPosition(tl.x, tl.y).setSize(w * inv, h * inv);
    if (this.lightmapRt) {
      const s = this.lightmapScale;
      this.lightmapRt.setPosition(tl.x, tl.y).setScale(inv / s);
    }
    if (this.atmosphereRect) {
      this.atmosphereRect.setPosition(tl.x, tl.y).setSize(w * inv, h * inv);
    }
    if (this.vignetteImg) {
      this.vignetteImg.setPosition(tl.x, tl.y).setDisplaySize(w * inv, h * inv);
    }
    if (this.dangerVignetteImg) {
      this.dangerVignetteImg.setPosition(tl.x, tl.y).setDisplaySize(w * inv, h * inv);
    }
    if (this.groundGrainTile) {
      this.groundGrainTile.setPosition(tl.x, tl.y).setDisplaySize(w * inv, h * inv);
    }
    if (this.flashRect) this.flashRect.setPosition(tl.x, tl.y).setSize(w * inv, h * inv);
    if (this.weatherGfx) this.weatherGfx.setPosition(tl.x, tl.y).setScale(inv);
    if (this.pausePanel) this.pausePanel.setPosition(tl.x, tl.y).setScale(inv);
    if (this.sleepOverlay) this.sleepOverlay.setPosition(tl.x, tl.y).setScale(inv);
    // uiux-hud: every screen-space UI object renders at true size at
    // any zoom (position through screenToUiPoint + scale 1/zoom — the
    // same transform as the dim overlays above, applied centrally so
    // no HUD element or panel can drift when the zoom changes). The
    // cluster rects come from updateHud(); the panel rects are stored
    // at build time. This is the fix for the zoom-0.75 bug: panels
    // used to render at 0.75x because their container scale was the
    // fit scale only, with no 1/zoom compensation.
    if (this.hud) this.placeUi(this.hud, HUD_X, HUD_Y);
    // fix-tutorial-rebind (B5): panel nhiệm vụ mở đầu nằm ngay dưới
    // cụm HUD trái (theo uiWorldRect thật — HUD dài thêm thì panel tự
    // dời xuống); ẩn ở portrait như các panel khác.
    if (this.tutorialPanel) {
      this.tutorialPanel.setVisible(!this.portraitMode);
      if (!this.portraitMode) {
        this.placeUi(this.tutorialPanel, HUD_X, this.uiWorldRect.y + this.uiWorldRect.h + 8);
      }
    }
    if (this.ctxText && this.uiCtxRect.w > 0) {
      this.placeUi(this.ctxText, w / 2, this.uiCtxRect.y + this.uiCtxRect.h);
    }
    if (this.hintText) this.placeUi(this.hintText, w / 2, h - 8);
    if (this.noticeText && this.uiNoticeRect.w > 0) {
      this.placeUi(this.noticeText, this.uiNoticeRect.x + this.uiNoticeRect.w / 2, this.uiNoticeRect.y);
    }
    if (this.statsGfx) this.statsGfx.setPosition(tl.x, tl.y).setScale(inv);
    if (this.uiStatsRect.w > 0) {
      const sr = this.uiStatsRect;
      const barX = sr.x + 64;
      this.statsLabels.forEach((t, i) =>
        this.placeUi(t, sr.x + 12, sr.y + 12 + i * STATS_ROW_H + 2),
      );
      this.statsValues.forEach((t, i) =>
        this.placeUi(t, barX + STATS_BAR_W + 10, sr.y + 12 + i * STATS_ROW_H + 2),
      );
      if (this.statsInfo) {
        this.placeUi(this.statsInfo, sr.x + 12, sr.y + 12 + 4 * STATS_ROW_H + 8);
      }
    }
    if (this.timedGfx) this.timedGfx.setPosition(tl.x, tl.y).setScale(inv);
    if (this.timedText) this.placeUi(this.timedText, w / 2, h - 90 - 24);
    if (this.sleepText) this.placeUi(this.sleepText, w / 2, h / 2);
    if (this.deathPanel) this.deathPanel.setPosition(tl.x, tl.y).setScale(inv);
    if (this.panel) this.placeUiPanel(this.panel, this.panelRect, INV_PANEL_W);
    if (this.healthPanel) this.placeUiPanel(this.healthPanel, this.healthPanelRect, HEALTH_PANEL_W);
    if (this.craftPanel) this.placeUiPanel(this.craftPanel, this.craftPanelRect, 620);
    if (this.cookPanel) this.placeUiPanel(this.cookPanel, this.cookPanelRect, 620);
    if (this.plotPanel) this.placeUiPanel(this.plotPanel, this.plotPanelRect, 520);
    // The skills panel's children sit at absolute screen coords in a
    // (0,0) container, so it needs the plain tl+inv transform, not a
    // fit scale (its width is clamped to the screen, see
    // buildSkillsPanel).
    if (this.skillsPanel) this.skillsPanel.setPosition(tl.x, tl.y).setScale(inv);
    if (this.worldMapPanel) this.worldMapPanel.setPosition(tl.x, tl.y).setScale(inv);
    if (this.npcDialogPanel) this.npcDialogPanel.setPosition(tl.x, tl.y).setScale(inv);
    if (this.exercisePanel) this.exercisePanel.setPosition(tl.x, tl.y).setScale(inv);
    if (this.victoryPanel) this.victoryPanel.setPosition(tl.x, tl.y).setScale(inv);
    if (this.moodleContainer) this.moodleContainer.setPosition(tl.x, tl.y).setScale(inv);
    if (this.hotbarContainer) this.hotbarContainer.setPosition(tl.x, tl.y).setScale(inv);
    if (this.landmarkBannerText) this.placeUi(this.landmarkBannerText, w / 2, 12);
  }

  /** Place a scrollFactor(0) UI object at a SCREEN point at true size:
   *  position through screenToUiPoint + scale 1/zoom. The object's
   *  origin is its anchor (top-left for (0,0), bottom-centre for
   *  (0.5,1), centre for (0.5)), so the caller passes the anchor's
   *  screen coords. */
  private placeUi(
    obj: { setPosition(x: number, y: number): unknown; setScale(x: number, y?: number): unknown },
    sx: number,
    sy: number,
  ): void {
    const p = this.screenToUiPoint(sx, sy);
    obj.setPosition(p.x, p.y);
    obj.setScale(1 / (this.cameras.main.zoom || 1));
  }

  /** Place a fit-scaled panel container: its design rect (fit.w x
   *  fit.h at designW) renders at exactly fit.w x fit.h on screen —
   *  the container scale is fit / zoom, not fit alone. */
  private placeUiPanel(c: Phaser.GameObjects.Container, rect: Rect, designW: number): void {
    if (rect.w <= 0) return;
    const p = this.screenToUiPoint(rect.x, rect.y);
    c.setPosition(p.x, p.y);
    c.setScale(rect.w / designW / (this.cameras.main.zoom || 1));
  }

  /** Portrait = playable (fix-touch-portrait). Màn dọc chơi được: HUD
   *  vẫn hiện, panel mở được (fitPanelRect đã scale cho vừa màn dọc từ
   *  eye-fix3), joystick nổi + nút cảm ứng theo layout xếp chồng, chỉ
   *  còn banner gợi ý xoay máy nhỏ ở mép trên (RotateOverlay hint
   *  mode — bấm ✕ là tắt, không chặn tap). CHƯA GỌN ở màn dọc (ghi rõ
   *  để làm sau, không giấu): bảng stats phải ẨN vì nó (360px) đè hẳn
   *  lên cụm HUD trái (cũng ~360px) trên màn 390px — xem máu/đói/khát
   *  qua panel Sức khỏe (H); moodles + hotbar cũng ẩn; thanh gợi ý
   *  phím (hint bar, 664px) và notice tạm ẩn vì không vừa / đụng
   *  banner. Rotating back to landscape restores everything exactly
   *  as it was — visibility is re-applied here on every call. Called
   *  at the top of update() (runs even when paused), at the end of
   *  updateHud() (the 150ms HUD refresh re-sets hint/notice
   *  visibility), and on resize. */
  private updateRotateOverlay(): void {
    if (!this.hud || !this.map) return;
    const W = this.scale.width;
    const H = this.scale.height;
    const portrait = isPortrait(W, H);
    if (portrait !== this.portraitMode) {
      // Xoay máy giữa chừng (cả 2 chiều): bỏ drag/pinch đang dở — tọa
      // độ drag cũ theo màn hình cũ, giữ lại sẽ làm camera nhảy; nút/
      // joystick cảm ứng cũng được TouchOverlay bỏ ở phía nó.
      this.dragging = false;
      this.mapPointers.clear();
      this.pinchPrevDist = 0;
      this.pointerDownButton = false;
      this.portraitMode = portrait;
    }
    const z = this.cameras.main.zoom || 1;
    // fix-touch-portrait: hint mode — banner nhỏ ở mép trên, không
    // chặn; KHÔNG còn prompt toàn màn hình ở MapScene nữa.
    this.rotateOverlay?.updateHint(
      rotateHintLayout(W, H, this.safeInsets.top),
      (sx, sy) => this.screenToUiPoint(sx, sy),
      1 / z,
    );
    // HUD hiện cả ở portrait (đồng hồ / vị trí cần để chơi); stats
    // phải ẩn ở portrait (đè HUD — xem ghi chú ở đầu hàm); hint bar /
    // notice tạm ẩn ở portrait (không vừa màn / đụng banner gợi ý).
    // Panel KHÔNG còn bị ép ẩn ở portrait nữa — mở được như màn ngang.
    this.hud.setVisible(true);
    this.hintText.setVisible(!portrait && !this.touchControlsOn);
    this.ctxText.setVisible(!portrait && !this.touchControlsOn && this.uiCtxRect.w > 0);
    this.statsGfx.setVisible(!portrait);
    for (const t of this.statsLabels) t.setVisible(!portrait);
    for (const t of this.statsValues) t.setVisible(!portrait);
    this.statsInfo.setVisible(!portrait);
    this.noticeText.setVisible(!portrait && this.noticeT > 0 && !!this.notice);
  }

  /** Trạng thái game cho overlay cảm ứng (nút ngữ cảnh + nhãn TƯƠNG TÁC). */
  private getTouchContext(): TouchContext {
    const carIdx = this.nearestCarIdx();
    const car = carIdx !== null ? this.cars[carIdx] : null;
    const ghost = this.ghostTile();
    return {
      driving: this.driving !== null,
      paused: this.paused,
      gameOver: this.gameOver,
      sleeping: this.sleeping,
      // fix-touch-portrait: portrait chỉ còn là thông tin (overlay
      // KHÔNG còn ẩn ở màn dọc nữa — màn dọc chơi được).
      portrait: isPortrait(this.scale.width, this.scale.height),
      panelOpen: this.anyPanelOpen(),
      placing: this.placing !== null,
      sneaking: this.sneaking,
      interactKind: this.ridingBike ? 'bike' : (this.nearestInteract?.kind ?? null),
      interactLabel: this.ridingBike ? 'Xuống xe' : (this.nearestInteract?.label ?? null),
      // fix-interact-loot (A4): 3 tương tác gần nhất — nút TƯƠNG TÁC
      // tròn là [0], pill interact2/interact3 là [1]/[2]
      interactOptions: this.nearInteracts.slice(0, 3).map((t) => ({ kind: t.kind, label: t.label })),
      doorPlanks: this.nearestBarricade ? this.nearestBarricade.planks : null,
      // GĐ14: steel plates on the nearest door (for the Hàn cửa / Gỡ thép pills)
      doorMetal: this.nearestBarricade ? this.nearestBarricade.metal : null,
      canDigPlot:
        hasTool(this.inventory, 'hoe') && canDigAt(ghost.x, ghost.y, this.plotWorld()).ok,
      canDigWorms:
        hasTool(this.inventory, 'trowel') && this.isGrassSpot(this.player.x, this.player.y),
      canDismantle: this.nearestDismantle !== null,
      nearCar: carIdx !== null,
      nearCarLockedNoKey: car !== null && car.locked && !car.hasKey,
      // GĐ11: gun pills — "Thông nòng" when jammed, "Nạp đạn" when the
      // magazine is not full and there are rounds in the bag
      canReload: gunNeedsReload(this.equippedWeapon)
        ? ammoRounds(this.inventory, itemDef(this.equippedWeapon!).ammoId ?? '') > 0
        : false,
      gunJammed: isGunInst(this.equippedWeapon) && (this.equippedWeapon?.jammed ?? false),
      // fix-floatprompt2: pill Tập/Ngủ (cảm ứng) — canExercise là đúng
      // gate của tryExercise (qua exerciseGate); canSleepFloor là đúng
      // gate ngủ sàn (mệt ≤ 50 qua canSleep + không giường gần — nhãn
      // nổi giường lo — + không trong nước / lái xe / đạp xe, như
      // interact sleepFloor). timed để 2 pill ẩn khi đang làm việc khác.
      canExercise: this.exerciseGate().ok,
      canSleepFloor:
        this.driving === null &&
        this.ridingBike === null &&
        canSleep(this.fatigue) &&
        !this.nearBedFurniture() &&
        !this.map.water.some((w) => pointInPoly(this.player.x, this.player.y, w.poly)),
      timed: this.timed !== null,
    };
  }

  /** fix-interact-loot (A4/A5): nút cảm ứng KHÔNG có phím PC riêng —
   *  pill 'Sửa xe' và pill tương tác thứ 2/3 — do scene xử lý trực
   *  tiếp thay vì đi qua VirtualInput. Trả true = đã xử lý (overlay
   *  không pressKey nữa). 'release' chỉ nuốt lần nhả tương ứng.
   *  Pill 'Sửa xe' PHẢI đi đường này: phím R của nó giờ luôn là nạp
   *  đạn khi đang cầm súng, nên bấm pill mà đi qua R sẽ nạp đạn thay
   *  vì sửa xe.
   *  fix-floatprompt2: pill 'Tập' / 'Ngủ' cũng đi đường này (không có
   *  phím PC riêng trong TOUCH_ACTION_KEY — giữ đúng 32 phím — và
   *  'Ngủ' không thể đi qua E vì E là tương tác gần nhất, không phải
   *  ngủ sàn). tryExercise / trySleep tự kiểm lại gate + chặn lúc
   *  đang bận, nên pill hiện lệch 1 frame cũng không làm gì sai. */
  private handleTouchAction(action: TouchActionId, phase: 'press' | 'release'): boolean {
    if (action === 'repair' || action === 'interact2' || action === 'interact3' ||
        action === 'exercise' || action === 'sleepFloor') {
      if (phase === 'press') {
        if (action === 'repair') this.tryRepair();
        else if (action === 'exercise') this.tryExercise();
        else if (action === 'sleepFloor') this.trySleep();
        else {
          const t = this.nearInteracts[action === 'interact2' ? 1 : 2];
          if (t) this.interact(t);
        }
      }
      return true;
    }
    return false;
  }

  private movePlayer(dt: number): void {
    // Mobile: joystick analog giữ nguyên độ lớn (nghiêng nhẹ = đi chậm),
    // bàn phím cho vector đã chuẩn hóa (độ lớn 1 khi di chuyển).
    const v = this.moveVector();
    const dx = v.x;
    const dy = v.y;
    if (this.keyJustDown('ZERO')) {
      this.zoom = DEFAULT_ZOOM;
      this.cameras.main.setZoom(DEFAULT_ZOOM);
    }
    const len = Math.hypot(dx, dy);
    this.player.moving = len > 0;
    // GĐ4: moving cancels a timed action (crafting / dismantling / ...)
    if (this.timed && len > 0) this.cancelTimed('Đã di chuyển — công việc bị ngắt');
    // GĐ1: Shift = run (6.5 m/s, louder); no fatigue left = slow (x0.6)
    // GĐ2: cannot run at >=90% load; heavy loads slow the walk (Zomboid)
    // GĐ7: cannot run while sneaking; Sprinting + traits speed the run
    // Mobile: nút CHẠY là toggle (vinput.runToggle) thay cho giữ Shift.
    this.player.running =
      this.player.moving &&
      (this.keyDown('SHIFT') || this.vinput.runToggle) &&
      !this.sneaking &&
      this.fatigue > 0 &&
      this.inventory.canRun();
    if (!this.player.moving) return;
    // facing dùng hướng chuẩn hóa (không phụ thuộc độ nghiêng joystick)
    if (dx !== 0) this.player.facing = dx > 0 ? 1 : -1;
    this.faceDir.x = dx / len;
    this.faceDir.y = dy / len;
    this.player.walkPhase += dt * (this.player.running ? 15 : 11);
    let speed =
      this.player.running
        ? SURVIVAL.runSpeed *
          sprintSpeedMult(skillLevel(this.character.skills, 'sprinting')) *
          this.character.effects.runSpeedMult
        : PLAYER_SPEED;
    // GĐ7: sneaking is slow (x0.55) — quieter, harder to spot
    if (this.sneaking) speed *= 0.55;
    if (this.fatigue <= 0) speed *= SURVIVAL.fatigueSlowMult;
    speed *= this.inventory.speedMult();
    // GĐ6: wounded legs / fractures / pain slow the player (Zomboid)
    speed *= speedMult(this.medical);
    // GĐ47: sore muscles slow the player a little (Zomboid muscle strain)
    speed *= soreSpeedMult(this.exercise, this.clockMin);
    // GĐ51: overweight slows every step (carrying the extra kilos)
    speed *= weightSpeedMult(this.weight.kg);
    // GĐ65: drunk — slower steps (B42 Drunk: coordination impaired;
    // −5% per drunk level — see alcohol.ts)
    speed *= drunkSpeedMult(drunkLevel(this.alcohol.level));
    // GĐ38: Hanoi monsoon floodwater slows wading (or speeds up if carrying a rubber boat)
    if (this.typhoon && this.currentBuilding < 0) {
      const fDepth = waterDepthAt(this.typhoon, this.player.x, this.player.y);
      if (fDepth >= 0.15) {
        speed *= floodSpeedMult(fDepth, countOfDef(this.inventory, 'rubber_boat') > 0);
      }
    }
    // controls-rework: bước đi tỉ lệ với độ nghiêng joystick (nghiêng
    // nhẹ = đi chậm — đúng ý đồ "analog giữ nguyên độ lớn" của
    // moveVector; trước đây len bị bỏ qua nên nghiêng nhẹ vẫn đi hết
    // tốc độ). Bàn phím trả vector đã chuẩn hóa (len = 1 khi di
    // chuyển) nên không đổi; len = 0 đã return ở trên.
    const step = speed * dt * len;
    // eye-fix3: substepped axis-separated movement so the player slides
    // along walls AND cannot jump the 0.5m wall band on a low-FPS frame
    // (a single 0.65m run step at dt=0.1 used to tunnel through a
    // closed wall — the player ended up inside the footprint, which
    // reads as "standing on the roof").
    // uiux-fix (1): truyền HƯỚNG ĐƠN VỊ (dx/len, dy/len) — hàm này
    // dịch chuyển dx*s mỗi substep, nên truyền vector chưa chuẩn hóa
    // là nhân |v| thêm lần nữa: step đã = speed*dt*len, tốc độ hiệu
    // dụng thành speed×len² (nghiêng 23% chỉ đi 0,23 m/s — đọc như
    // đứng yên). Bàn phím không đổi (len = 1).
    const [mx, my] = moveAxisSeparated(this.player.x, this.player.y, dx / len, dy / len, step,
      (x, y) => this.isBlocked(x, y));
    this.player.x = mx;
    this.player.y = my;
    // clamp to map bounds
    this.player.x = Phaser.Math.Clamp(this.player.x, this.mapBBox.minX, this.mapBBox.maxX);
    this.player.y = Phaser.Math.Clamp(this.player.y, this.mapBBox.minY, this.mapBBox.maxY);
    // GĐ7: XP by doing — running trains Fitness + Sprinting, moving
    // while sneaking trains Sneaking
    if (this.player.running) {
      this.gainSkillXp('fitness', dt * SKILL_XP.fitnessPerSec);
      this.gainSkillXp('sprinting', dt * SKILL_XP.sprintingPerSec);
    } else if (this.sneaking) {
      this.gainSkillXp('sneaking', dt * SKILL_XP.sneakingPerSec);
    }
    // GĐ67: carrying more than half the carry limit builds Strength
    // while moving (B42 — see heavyload.ts). movePlayer only runs on
    // foot (driving uses driveCar, cycling uses rideTwoWheeler) and
    // returns early with no movement input, so standing still,
    // driving and cycling earn nothing. The hint shows once per
    // carrying session (the flag resets when the load drops back
    // under the threshold).
    const heavyPerSec = heavyLoadStrengthPerSec(this.inventory.loadFrac);
    if (heavyPerSec > 0) {
      this.gainSkillXp('strength', dt * heavyPerSec);
      if (!this.heavyLoadNoticed) {
        this.heavyLoadNoticed = true;
        this.showNotice(HEAVYLOAD_NOTICE);
      }
    } else {
      this.heavyLoadNoticed = false;
    }
  }

  // --- GĐ9: vehicles ---------------------------------------------------------
  /** The car the player is standing next to (within 3.2m of its BODY —
   * a truck is 6.5m long, so its centre can be 3.25m away while the
   * player stands at its bumper). Returns null indoors — you cannot
   * reach a car through a house wall. */
  private nearestCarIdx(): number | null {
    if (this.currentBuilding >= 0) return null;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const d = distToCarRect(this.player.x, this.player.y, c);
      if (d < 3.2 && d < bestD) {
        best = i;
        bestD = d;
      }
    }
    return best >= 0 ? best : null;
  }

  /** Fuel pump within 6m of a point (gas station), or null. */
  private pumpNear(x: number, y: number, maxDist: number): number | null {
    for (let i = 0; i < this.fuelPumps.length; i++) {
      const p = this.fuelPumps[i];
      if (Math.hypot(p.x - x, p.y - y) < maxDist) return i;
    }
    return null;
  }

  /** Try to start the engine (first throttle press). False = it did not
   * start this frame (no fuel, dead engine, or a failed crank). */
  private tryStartEngine(car: CarState): boolean {
    if (car.started) return true;
    if (car.fuel <= 0) {
      this.showNotice('Xe hết xăng — không nổ máy được');
      return false;
    }
    if (car.engine <= 0) {
      this.showNotice('Động cơ đã chết — xe này không chạy được nữa');
      return false;
    }
    // GĐ57: a dead battery cannot crank at all (even with a good
    // engine); a weak one sometimes fails (0% at full charge → 50%
    // at 0% charge). Every crank attempt costs 1% charge, success or
    // failure — a weak battery dies faster the more you crank it.
    const battery = car.battery ?? 100;
    if (battery <= 0) {
      this.showNotice('Ắc-quy đã chết — cần thay ắc-quy mới (đứng gần xe, bấm R)');
      return false;
    }
    car.battery = Math.max(0, battery - CARPARTS.batteryCrankCost);
    if (Math.random() < batteryStartFailChance(battery)) {
      this.emitNoise('car', car.x, car.y);
      this.showNotice('Ắc-quy yếu — động cơ không nổ (thử lại hoặc thay ắc-quy)');
      return false;
    }
    // a worn engine sometimes fails to crank (30% below 20 condition)
    if (car.engine < VEHICLES.startFailBelow && Math.random() < VEHICLES.startFailChance) {
      this.emitNoise('car', car.x, car.y);
      this.showNotice('Động cơ không nổ — thử lại (động cơ yếu)');
      return false;
    }
    car.started = true;
    this.carNoiseT = 0; // the engine hum is heard immediately
    this.showNotice('Động cơ đã nổ — lái đi!');
    return true;
  }

  /** Sample points of a car's footprint: 4 corners + 4 edge midpoints +
   * the centre (a long car can straddle a thin wall with clear corners). */
  private carRectPoints(car: { x: number; y: number; angle: number; type: CarType }): [number, number][] {
    const corners = carCorners(car);
    const mid = (a: [number, number], b: [number, number]): [number, number] => [
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
    ];
    return [
      ...corners,
      mid(corners[0], corners[1]),
      mid(corners[1], corners[2]),
      mid(corners[2], corners[3]),
      mid(corners[3], corners[0]),
      [car.x, car.y],
    ];
  }

  /**
   * Try to move the car to the driven step. Returns what (if anything)
   * stopped it. On 'ok' the car state is updated; on a hit the car
   * stays where it was (the caller applies the damage).
   */
  private tryMoveCar(
    car: CarState,
    step: { x: number; y: number; angle: number; speed: number },
  ): { hit: 'ok' | 'wall' | 'car'; other?: CarState } {
    const probe: CarState = { ...car, x: step.x, y: step.y, angle: step.angle };
    // other cars: any corner of the probe inside another car's footprint
    for (const other of this.cars) {
      if (other === car) continue;
      if (Math.abs(other.x - step.x) > 8 || Math.abs(other.y - step.y) > 8) continue;
      for (const [px, py] of carCorners(probe)) {
        if (pointInCar(px, py, other, 0)) return { hit: 'car', other };
      }
    }
    // walls / water / built things (the driven car itself is ignored)
    for (const [px, py] of this.carRectPoints(probe)) {
      if (this.isBlocked(px, py, car)) return { hit: 'wall' };
    }
    car.x = step.x;
    car.y = step.y;
    car.angle = step.angle;
    car.speed = step.speed;
    return { hit: 'ok' };
  }

  /** One driving frame: input -> kinematics -> collision -> fuel -> noise. */
  private driveCar(dt: number): void {
    const car = this.driving;
    if (!car) return;
    if (carWrecked(car)) {
      this.wreckCar(car);
      return;
    }
    const v = this.moveVector();
    const input: DriveInput = {
      throttle: v.y < -0.3,
      brake: v.y > 0.3,
      steer: v.x,
    };
    // first throttle press tries to start the engine
    if (input.throttle && !car.started && !this.tryStartEngine(car)) {
      this.syncPlayerToCar(car);
      return;
    }
    const step = driveStep(car, input, dt);
    // GĐ83: a driven car does not rust on the day it is driven —
    // stamp every frame while driving (even stationary with the
    // engine on: the car was in use that day).
    car.lastDrivenDay = clockParts(this.clockMin).day;
    // rolling away cancels a timed action (refuelling while moving)
    if (this.timed && Math.abs(step.speed) > 0.5) {
      this.cancelTimed('Xe đã di chuyển — công việc bị ngắt');
    }
    const oldX = car.x;
    const oldY = car.y;
    const res = this.tryMoveCar(car, step);
    if (res.hit === 'wall' || res.hit === 'car') {
      const s = Math.abs(step.speed);
      car.speed = 0;
      if (s > 1) {
        if (res.hit === 'wall') {
          car.body -= VEHICLES.wallCrashPerSpeed * s;
          this.emitNoise('crash', car.x, car.y);
          this.showNotice(`Đâm vào tường! Thân xe còn ${Math.max(0, Math.round(car.body))}%`);
        } else {
          const dmg = VEHICLES.carCrashBase + VEHICLES.carCrashPerSpeed * s;
          car.body -= dmg;
          if (res.other) res.other.body = Math.max(0, res.other.body - dmg / 2);
          this.emitNoise('crash', car.x, car.y);
          this.showNotice(`Đâm vào xe khác! Thân xe còn ${Math.max(0, Math.round(car.body))}%`);
        }
        if (s > VEHICLES.joltSpeed) this.damagePlayer(VEHICLES.joltDamage, true);
        if (car.body <= 0) {
          this.wreckCar(car); // throws the player out; no sync after it
          return;
        }
        if (car.body < VEHICLES.lowBodyWarnAt && !car.lowWarned) {
          car.lowWarned = true;
          this.showNotice('Xe đang hỏng nặng — sửa ngay không sẽ thành đống sắt!');
        }
      }
    } else {
      // actually driven: burn fuel for the distance
      if (step.moved > 0) {
        car.fuel = Math.max(0, car.fuel - fuelForDistance(step.moved));
        // GĐ57: driving wears the parts — engine + tread wear with
        // distance, brakes wear while the pedal is down (harder when
        // braking hard above 15 m/s).
        applyDriveWear(car, step.moved, input.brake, Math.abs(step.speed), dt);
      }
    }
    // idling burns a little fuel too; an empty tank stalls the engine
    if (car.started) {
      car.fuel = Math.max(0, car.fuel - VEHICLES.fuelIdlePerSec * dt);
      // GĐ57: the alternator recharges the battery while the engine
      // runs (+3%/game-hour — a long drive tops a weak battery up).
      car.battery = Math.min(100, (car.battery ?? 100) + batteryChargePerSec() * dt);
      if (car.fuel <= 0) {
        car.started = false;
        car.speed = 0;
        this.showNotice('Xe hết xăng — động cơ tắt!');
      }
    }
    // engine hum attracts zombies (re-emitted while driving)
    this.carNoiseT -= dt;
    if (car.started && Math.abs(car.speed) > 1 && this.carNoiseT <= 0) {
      this.emitNoise('car', car.x, car.y);
      this.carNoiseT = 5;
    }
    // run over zombies in the car's path (new rect + the midpoint rect,
    // so a fast car cannot tunnel through a zombie between frames)
    if (Math.abs(car.speed) > 2) this.checkRunOver(car, oldX, oldY);
    // a run-over may have wrecked the car (the player was thrown out)
    if (!this.driving) return;
    // the pump next to the stopped car (for the F refuel prompt)
    this.nearPumpIdx =
      Math.abs(car.speed) < 0.5 ? this.pumpNear(car.x, car.y, 6) : null;
    this.syncPlayerToCar(car);
  }

  /** The player rides where the car is (camera, senses and HUD follow). */
  private syncPlayerToCar(car: CarState): void {
    this.player.x = car.x;
    this.player.y = car.y;
    this.player.moving = Math.abs(car.speed) > 0.5;
    this.player.running = false;
    this.faceDir.x = Math.cos(car.angle);
    this.faceDir.y = Math.sin(car.angle);
    if (Math.cos(car.angle) !== 0) this.player.facing = Math.cos(car.angle) > 0 ? 1 : -1;
  }

  /** GĐ13: one zombie dies — exactly once. Sets the dying state,
   * counts the kill, plays the groan, and leaves a lootable CORPSE
   * on the ground (the corpse is a separate body, not a zombie: it
   * is never counted, targeted or pulled by noise). All three death
   * paths (melee / run over / shot) go through here, so no death
   * can skip the corpse — or double-count the kill.
   * GĐ60: `cause` is why it died — only the player's own close
   * kills splash blood on the player (Zomboid: melee combat is the
   * main way blood builds up). NPC / guard / siege kills pass the
   * default 'other' and splash nothing. */
  private killZombie(z: Zombie, cause: KillCause = 'other', bladed = false): void {
    if (z.state === 'dying') return;
    z.state = 'dying';
    z.deathT = 0;
    this.kills++;
    // GĐ60: blood on the player from this kill (distance + weapon,
    // see bloodGainOnKill in blood.ts). A notice fires once per wash
    // cycle when the blood first gets heavy — a nudge to find water.
    const bloodBefore = this.blood.level;
    this.blood.level = addBlood(
      this.blood.level,
      bloodGainOnKill(cause, Math.hypot(z.x - this.player.x, z.y - this.player.y), bladed),
    );
    if (bloodBefore < BLOOD.noticeThreshold && this.blood.level >= BLOOD.noticeThreshold) {
      this.showNotice('Người dính đầy máu — tìm nước mà rửa sạch!');
    }
    // GĐ10: the death groan
    this.sfx.zombieDeath();
    // GĐ25: blood burst + persistent ground splatter
    spawnBloodBurst(
      this.vfxParticles,
      this.bloodDecals,
      z.x,
      z.y,
      z.x - this.player.x,
      z.y - this.player.y,
      7,
      this.gfxPreset.particlesMax,
      this.gfxPreset.decalsMax,
    );
    this.spawnCorpse(z);
    // GĐ40: Hazmat Bloater bursts into a toxic disinfectant cloud on death
    if (this.zombieSpecials.get(z) === 'hazmat_bloater') {
      spawnToxicCloud(this.siege.gasClouds, z.x, z.y);
      this.showNotice('Xác Phòng Dịch nổ tung khí hóa chất độc hại — lùi ra xa!');
    }
  }

  /** GĐ13: leave a corpse where the zombie died, with its loot roll
   * made ONCE here (never re-rolled on open). The car key goes to
   * the nearest ELIGIBLE car: locked, key not in the ignition, key
   * not yet found, within CORPSE_KEY_RADIUS — a car that is already
   * open or already keyed needs no key, so no key drops for it. */
  private spawnCorpse(z: Zombie): void {
    let carIdx: number | null = null;
    let bestD = CORPSE_KEY_RADIUS;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.locked || c.keyKind === 'ignition' || c.hasKey) continue;
      const d = distToCarRect(z.x, z.y, c);
      if (d < bestD) {
        bestD = d;
        carIdx = i;
      }
    }
    this.corpses.push({
      id: this.corpseNextId++,
      x: z.x,
      y: z.y,
      type: z.type,
      shirt: z.shirt,
      pants: z.pants,
      seed: z.seed,
      bornMin: this.clockMin,
      loot: rollCorpseLoot(z.type, this.corpseRng, carIdx),
    });
    // GĐ34: zombie profession bonus drop (police -> ammo, doctor -> bandage, worker -> nails, student -> pen)
    const zRole = this.zombieRoles.get(z);
    if (zRole) {
      const spec = ZOMBIE_ROLES[zRole];
      if (spec.bonusDropId && Math.random() < spec.bonusDropChance && ITEM_DEFS[spec.bonusDropId]) {
        this.corpses[this.corpses.length - 1].loot.push(makeItem(spec.bonusDropId, this.clockMin));
      }
    }
    // the cap is enforced by the sweep (oldest rots first)
    this.applyCorpseSweep();
  }

  /** GĐ13: rot + cap sweep. If the corpse the player is looting rots
   * away, the panel closes safely instead of pointing at a gone body. */
  private applyCorpseSweep(): void {
    const s = sweepCorpses(this.corpses, this.clockMin);
    if (this.openCorpse !== null && s.removedIds.includes(this.openCorpse)) {
      this.closeInventory();
    }
    this.corpses = s.kept;
  }

  // --- GĐ14: fire -----------------------------------------------------------
  /** Lit campfires right now (unlit ones do not count toward the cap). */
  private litCampfireCount(): number {
    let n = 0;
    for (const cf of this.campfires) if (cf.lit) n++;
    return n;
  }

  /** Is there room for one more fire under the FIRE_MAX cap? */
  private fireCapOpen(): boolean {
    return canStartFire(this.litCampfireCount(), this.firePools.length, this.burningCorpses.size);
  }

  /**
   * Tick the real-time fires (molotov pools + burning corpses).
   * Called from updateZombies, which runs in all three update
   * branches (walking / driving / sleeping) — a pool burns down even
   * while the player sleeps. Anything standing in a pool — zombie or
   * player — takes FIRE_DPS per second; a zombie that dies in the
   * fire leaves a corpse like any other death. A burning corpse that
   * finishes is gone (and its loot panel closes if it was open).
   * GĐ68: standing in fire also burns the player — a burn wound
   * (B42: severity 50–100, bandage it, it does not bleed and cannot
   * be stitched). The pool's flat FIRE_DPS is unchanged (pre-existing);
   * the burn is the lasting injury on top of it. A lit campfire only
   * burns within CAMPFIRE_BURN_DIST of its centre (standing on it),
   * and a burning corpse within CORPSE_BURN_DIST — both are smaller
   * fires than a molotov pool, so they add severity half as fast.
   * Driving / cycling protects the player (they are inside a vehicle);
   * on foot, exposure banks fractional severity and applies whole
   * points per real second.
   */
  private tickFirePools(dt: number): void {
    this.firePools = tickPools(this.firePools, dt);
    const doneBurning = tickBurnTimes(this.burningCorpses, dt);
    for (const id of doneBurning) {
      const idx = this.corpses.findIndex((c) => c.id === id);
      if (idx >= 0) this.corpses.splice(idx, 1);
      if (this.openCorpse === id) this.closeInventory();
    }
    const inPool = this.firePools.some((p) => poolContains(p, this.player.x, this.player.y));
    if (this.firePools.length > 0) {
      for (const z of this.zombies) {
        if (z.state === 'dying') continue;
        if (this.firePools.some((p) => poolContains(p, z.x, z.y))) {
          z.hp -= FIRE_DPS * dt;
          if (z.hp <= 0) this.killZombie(z, 'fire');
        }
      }
      if (inPool) {
        if (this.sleeping) this.wakeUp('Bị lửa cháy — tỉnh dậy!');
        // flash is false: fire damage does not interrupt a timed
        // action the way a bite does (the player can walk out of it)
        this.damagePlayer(FIRE_DPS * dt, false);
      }
    }
    // GĐ68: burn exposure — the fiercest fire the player stands in
    // sets the severity rate (pool > campfire / burning corpse).
    let source: BurnSource | null = null;
    if (inPool) source = 'pool';
    else if (
      nearestLitCampfire(this.campfires, this.player.x, this.player.y, CAMPFIRE_BURN_DIST) !== null
    ) {
      source = 'campfire';
    } else {
      for (const id of this.burningCorpses.keys()) {
        const c = this.corpses.find((x) => x.id === id);
        if (c && Math.hypot(c.x - this.player.x, c.y - this.player.y) <= CORPSE_BURN_DIST) {
          source = 'corpse';
          break;
        }
      }
    }
    if (source !== null && !this.driving && this.ridingBike === null) {
      this.burnPending += burnSeverityPerSec(source) * dt;
      if (this.burnPending >= 1) {
        const gain = Math.floor(this.burnPending);
        this.burnPending -= gain;
        const { isNew } = applyBurnExposure(
          this.medical,
          source,
          gain,
          this.clockMin,
          Math.random,
        );
        if (isNew) this.showNotice(BURN_NOTICE);
        this.buildHealthPanel();
      }
    } else {
      this.burnPending = 0;
    }
  }

  /** E on an unlit campfire: relight it (3s) while it still has fuel. */
  private tryRelight(cf: Campfire): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (cf.fuelMin <= 0) {
      this.showNotice('Lửa trại hết củi — dùng ván gỗ trong túi gần lửa trại để thêm củi');
      return;
    }
    if (!hasFireSource((id) => countOfDef(this.inventory, id))) {
      this.showNotice('Cần bật lửa hoặc diêm để nhóm lửa trại');
      return;
    }
    if (!this.fireCapOpen()) {
      this.showNotice('Quá nhiều đám lửa đang cháy — không nhóm được lúc này');
      return;
    }
    this.startTimed({
      kind: 'relight',
      label: 'Nhóm lửa trại',
      total: CAMPFIRE_RELIGHT_SEC,
      left: CAMPFIRE_RELIGHT_SEC,
      campfireId: cf.id,
    });
  }

  /** E on a looted-out corpse with a fire source: burn it (5s). The
   * corpse burns 10 real seconds and is gone. */
  private startBurnCorpse(id: number): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    const c = this.corpses.find((x) => x.id === id);
    if (!c || this.burningCorpses.has(id)) return;
    if (c.loot.length > 0) {
      this.showNotice('Xác vẫn còn đồ — lục hết rồi đốt sau');
      return;
    }
    if (!hasFireSource((x) => countOfDef(this.inventory, x))) {
      this.showNotice('Cần bật lửa hoặc diêm để đốt xác');
      return;
    }
    if (!this.fireCapOpen()) {
      this.showNotice('Quá nhiều đám lửa đang cháy — không đốt được lúc này');
      return;
    }
    this.startTimed({
      kind: 'burnCorpse',
      label: 'Đốt xác zombie',
      total: CORPSE_BURN_TIME_SEC,
      left: CORPSE_BURN_TIME_SEC,
      corpseId: id,
    });
  }

  /** GĐ15: E on an unbaited trap with bait in the inventory — bait it
   * (3s timed action; worms first, vegetables as the fallback bait). */
  private startBaitTrap(t: Trap): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (t.caught || t.bait) return;
    const baitId = countOfDef(this.inventory, 'worm') > 0 ? 'worm' : 'vegetables';
    if (countOfDef(this.inventory, baitId) < 1) {
      this.showNotice('Cần giun hoặc rau củ để làm mồi');
      return;
    }
    this.startTimed({
      kind: 'baitTrap',
      label: 'Đặt mồi cho bẫy',
      total: BAIT_TIME_SEC,
      left: BAIT_TIME_SEC,
      trapId: t.id,
      baitId,
    });
  }

  /** GĐ15: E on a trap holding an animal — take the meat out (the
   * trap stays, unbaited, ready for fresh bait). Meat that does not
   * fit in the inventory drops on the ground, like a craft result.
   * The catch XP (+10, +1 per Trapping level) is granted here — the
   * player-facing moment of taking the animal out. */
  private collectTrap(t: Trap): void {
    if (!t.caught) return;
    const animal = trapAnimalById(t.caught);
    const lv = skillLevel(this.character.skills, 'trapping');
    for (let i = 0; i < animal.meat; i++) {
      const inst = makeItem('meat_raw', this.clockMin);
      if (!this.inventory.add(inst)) {
        this.groundItems.push({ x: t.x, y: t.y, item: inst });
      }
    }
    t.caught = null;
    t.bait = null;
    t.nextCheckMin = this.clockMin + trapCheckInterval(lv);
    this.showNotice(`Lấy được ${animal.meat} thịt ${animal.name} từ bẫy!`);
    this.gainSkillXp('trapping', SKILL_XP.trappingCatch + lv);
    if (this.invOpen) this.buildPanel();
  }

  /** GĐ15: E on an unbaited trap with no bait to set — take the trap
   * down and get its materials back (rope + stick / planks + rope +
   * net), like dismantling furniture. */
  private removeTrap(t: Trap): void {
    const back: string[] = t.kind === 'snare' ? ['rope', 'stick'] : ['plank', 'plank', 'rope', 'net'];
    for (const id of back) {
      const inst = makeItem(id);
      if (!this.inventory.add(inst)) {
        this.groundItems.push({ x: t.x, y: t.y, item: inst });
      }
    }
    this.traps = this.traps.filter((x) => x.id !== t.id);
    this.showNotice(`Đã dỡ ${TRAP_KIND_NAME[t.kind]} — lấy lại nguyên liệu`);
    if (this.invOpen) this.buildPanel();
  }

  /** GĐ15: spot bonus for a trap at (x, y) — near trees or near water
   * is a better spot (see trapping.ts). */
  private trapSiteBonusAt(x: number, y: number): number {
    const trees = this.treesNear(x, y, TRAP_SITE_RADIUS).length > 0;
    const water = this.waterDist(x, y) <= TRAP_SITE_RADIUS;
    return trapSiteBonus(trees, water);
  }

  /** E on a burning campfire: open the cook panel on the fire (the
   * campfire counts as a stove — same recipes as food.ts). */
  private openCookFire(cf: Campfire): void {
    this.closeInventory();
    this.closeCraft();
    this.closePlot();
    this.cookOpen = true;
    this.cookStove = -1;
    this.cookFireId = cf.id;
    this.cookSel = 0;
    this.buildCookPanel();
  }

  /** Is the player still near the campfire the cook panel belongs to? */
  private cookFireNear(id: number, maxDist: number): boolean {
    const cf = this.campfires.find((x) => x.id === id);
    if (!cf || !cf.lit) return false;
    return Math.hypot(cf.x - this.player.x, cf.y - this.player.y) < maxDist;
  }

  /** Zombies caught under the car (new rect + midpoint rect). */
  private checkRunOver(car: CarState, oldX: number, oldY: number): void {
    const midProbe: CarState = { ...car, x: (car.x + oldX) / 2, y: (car.y + oldY) / 2 };
    for (const z of this.zombies) {
      if (z.state === 'dying' || z.carHitCd > 0) continue;
      if (!pointInCar(z.x, z.y, car, 0.4) && !pointInCar(z.x, z.y, midProbe, 0.4)) continue;
      this.runOverZombie(z, car);
    }
    // GĐ74: a rabbit under the car dies too (no body damage, no
    // noise, no tire wear — a rabbit is not a zombie; it usually
    // flees before the car reaches it).
    for (const r of [...this.rabbits]) {
      if (!pointInCar(r.x, r.y, car, 0.4) && !pointInCar(r.x, r.y, midProbe, 0.4)) continue;
      this.killRabbit(r, 'runover');
    }
    // GĐ75: a deer under the car dies too (same rules as a rabbit —
    // it usually flees at 7 m/s before the car reaches it).
    for (const d of [...this.deer]) {
      if (!pointInCar(d.x, d.y, car, 0.4) && !pointInCar(d.x, d.y, midProbe, 0.4)) continue;
      this.killDeer(d, 'runover');
    }
    // GĐ78: a fawn under the car dies too (same rules as a deer —
    // it usually flees at 4.5 m/s, but a car is faster still).
    for (const f of [...this.fawns]) {
      if (!pointInCar(f.x, f.y, car, 0.4) && !pointInCar(f.x, f.y, midProbe, 0.4)) continue;
      this.killFawn(f, 'runover');
    }
  }

  /** One zombie run over: damage scales with speed, the car takes body
   * damage too, it is loud, and a hard hit can flatten a tire. */
  private runOverZombie(z: Zombie, car: CarState): void {
    const speed = Math.abs(car.speed);
    z.hp -= runOverDamage(speed);
    z.carHitCd = 1;
    car.body -= runOverBodyDamage(speed);
    // GĐ57: running something over wears the tread (-1%) and, at speed,
    // rattles the engine (-1% above 15 m/s).
    applyRunOverWear(car, speed);
    this.emitNoise('crash', z.x, z.y);
    // knock the zombie out of the car's path (sideways)
    const px = -Math.sin(car.angle);
    const py = Math.cos(car.angle);
    const side = (z.x - car.x) * px + (z.y - car.y) * py >= 0 ? 1 : -1;
    // GĐ48: the old 2m sideways jump could land the zombie INSIDE a
    // house (34.5% of sampled jumps on the real map) — a 2m step jumps
    // the 0.5m wall band. Substepped like the melee knockbacks
    // (eye-fix3): the zombie slides along the wall and stops at its
    // edge instead of teleporting through it.
    const [kx, ky] = moveAxisSeparated(z.x, z.y, px * side, py * side, 2, (x, y) =>
      this.isBlocked(x, y, car),
    );
    z.x = kx;
    z.y = ky;
    if (z.hp <= 0) this.killZombie(z, 'runover'); // GĐ13: leaves a corpse
    if (speed > VEHICLES.joltSpeed) this.damagePlayer(VEHICLES.joltDamage, true);
    if (
      speed > VEHICLES.tireFlatSpeed &&
      car.flatTires < 4 &&
      Math.random() < VEHICLES.tireFlatChance
    ) {
      car.flatTires++;
      this.showNotice('Lốp xe bị xì! (cần lốp dự phòng để thay)');
    }
    if (car.body <= 0) {
      this.wreckCar(car);
    } else if (car.body < VEHICLES.lowBodyWarnAt && !car.lowWarned) {
      car.lowWarned = true;
      this.showNotice('Xe đang hỏng nặng — sửa ngay không sẽ thành đống sắt!');
    }
  }

  /** A zombie bites the CAR (not the player) while the player drives. */
  private zombieAttackCar(_z: Zombie, dmg: number): void {
    const car = this.driving;
    if (!car) return;
    car.body -= dmg;
    if (car.body <= 0) {
      this.wreckCar(car);
    } else if (car.body < VEHICLES.lowBodyWarnAt && !car.lowWarned) {
      car.lowWarned = true;
      this.showNotice('Zombie đang phá xe! Thân xe còn dưới 30% — sửa hoặc bỏ xe!');
    }
  }

  /** GĐ72: a zombie attacking a driven car bangs the WINDOW first.
   * Each hit chips the glass (by the zombie's own bite damage —
   * shambler 10 = 4 hits, runner 12 = 4, crawler 8 = 5 to break the
   * 40 HP glass) AND bangs the body (the old zombieAttackCar damage,
   * kept). Once the glass is smashed the zombie reaches through the
   * open frame and bites the PLAYER instead (zombieHit — damage +
   * wound roll, exactly as on foot; Zomboid: "a zombie reaching
   * through an open frame"). Driving away before the glass breaks
   * ends the attack — the zombie only hits in bite range. */
  private zombieAttackDrivenCar(z: Zombie, dmg: number): void {
    const car = this.driving;
    if (!car) return;
    if (windowBroken(car)) {
      this.zombieHit(z, dmg);
      return;
    }
    const broke = damageCarWindow(car, dmg);
    this.zombieAttackCar(z, dmg);
    if (broke) {
      spawnGlassBurst(this.vfxParticles, car.x, car.y, 9, this.gfxPreset.particlesMax);
      this.emitNoiseRadius(car.x, car.y, CAR_WINDOW_SMASH_NOISE_M);
      this.showNotice('Zombie đập vỡ kính xe! Giờ chúng có thể cắn bạn qua khung kính!');
    } else if (!car.windowWarned) {
      car.windowWarned = true;
      this.showNotice('Zombie đang đập kính xe!');
    }
  }

  /** Body 0: the car is a wreck — the player is thrown out. */
  private wreckCar(car: CarState): void {
    car.body = 0;
    car.started = false;
    car.speed = 0;
    this.showNotice('Xe đã hỏng hoàn toàn — bạn bị hất ra ngoài!');
    if (this.driving === car) this.exitCar(true);
  }

  /** Keys while driving: E exit, L headlights, F refuel at a pump,
   * I/Tab inventory, Esc close. No attacking or looting from the seat. */
  private handleCarKeys(): void {
    if (this.keyJustDown('E')) this.exitCar(false);
    if (this.keyJustDown('L') && this.driving) {
      this.driving.lights = !this.driving.lights;
      this.showNotice(this.driving.lights ? 'Đã bật đèn pha' : 'Đã tắt đèn pha');
    }
    // GĐ10: Q honks the horn while driving (Zomboid's horn)
    if (this.keyJustDown('Q') && this.driving) this.sfx.horn();
    if (this.keyJustDown('F')) this.tryRefuel();
    if (
      this.keyJustDown('I') ||
      this.keyJustDown('TAB')
    ) {
      if (this.invOpen) this.closeInventory();
      else this.openInventory();
    }
    // fix1: ESC đọc đúng 1 lần/frame (xem handleUseKeys) — đọc 2 lần
    // thì cạnh của nút II cảm ứng bị ăn ở lần đầu, không tạm dừng được.
    const esc = this.keyJustDown('ESC');
    if (esc && this.invOpen) this.closeInventory();
    // GĐ10: Esc while driving (no panel open) pauses the game
    if (esc && !this.invOpen) this.togglePause();
  }

  /** E on foot next to a car: get in (key / glovebox / hotwired only). */
  private enterCar(idx: number): void {
    const car = this.cars[idx];
    if (!car) return;
    if (carWrecked(car)) {
      this.showNotice('Xe đã hỏng hoàn toàn — không lái được nữa');
      return;
    }
    // GĐ13: a car key looted from a corpse unlocks ITS car (the key
    // stays on the key ring — Zomboid keys are kept, not consumed)
    if (car.locked && !car.hasKey) {
      const key = this.inventory.items.find((it) => it.defId === 'car_key' && it.carIdx === idx);
      if (key) {
        car.hasKey = true;
        this.showNotice('Mở khóa bằng chìa khóa tìm được trên xác zombie');
      }
    }
    if (car.locked && !car.hasKey) {
      this.showNotice('Xe đã khóa — cần chìa khóa hoặc câu dây [M] (cần Cơ khí 1)');
      return;
    }
    if (this.timed) this.cancelTimed('Đã lên xe — công việc bị ngắt');
    this.closeAllOverlays();
    // the on-foot prompts go stale while driving (updateInteract does
    // not run in the car) — clear them so the HUD shows driving keys
    this.nearestInteract = null;
    this.nearestDismantle = null;
    this.nearestBarricade = null;
    // a glovebox key is found the first time you get in
    if (car.keyKind === 'glovebox' && !car.hasKey) {
      car.hasKey = true;
      this.showNotice('Tìm thấy chìa khóa trong hộc đựng găng!');
    }
    // GĐ57: the battery self-discharges while the car sits parked
    // (0.3%/day) — computed on entry from the day it was last
    // touched, so a car left for a month has a weak battery.
    const dayNow = clockParts(this.clockMin).day;
    const drained = applyBatterySelfDischarge(car, dayNow);
    if (drained >= 5) {
      this.showNotice(`Ắc-quy tự xả khi đỗ lâu — còn ${Math.round(car.battery ?? 0)}% sạc`);
    }
    // GĐ83: rust settles for complete days before today (same lazy
    // pattern as the battery) — a car left parked for a month is
    // visibly rusted when you come back to it. Today doesn't rust
    // yet: the player is about to drive it.
    const rusted = applyRustDays(car, dayNow - 1);
    if (rusted >= 5) {
      this.showNotice(
        `Xe đậu lâu đã rỉ — thân xe còn ${Math.round(car.body)}% (Rỉ: ${rustLabel(car.rust ?? 0)})`,
      );
    }
    this.driving = car;
    this.syncPlayerToCar(car);
    this.showNotice(
      `Đã lên xe (${CAR_TYPES[car.type].name}) — W ga, S phanh/lùi, A/D lái, E xuống xe, L đèn`,
    );
  }

  /** E while driving: get out (only when stopped). `forced` = wreck. */
  private exitCar(forced: boolean): void {
    const car = this.driving;
    if (!car) return;
    if (!forced && Math.abs(car.speed) >= 0.5) {
      this.showNotice('Xe đang chạy — dừng hẳn rồi hãy xuống');
      return;
    }
    if (this.timed) this.cancelTimed('Đã xuống xe — công việc bị ngắt');
    // GĐ48: step-out spots must be outside buildings, not just
    // unblocked — buildings are hollow shells, so the old "first spot
    // that is not blocked" put the player INTO a house (7/100 cars
    // parked next to a house on the real map). findExitSpot tries the
    // 8 primary spots, then widening rings, and returns null when the
    // car is fully boxed in — then the player stays in the car.
    const spot = findExitSpot(
      car.x,
      car.y,
      car.angle,
      (x, y) => this.isBlocked(x, y, car),
      (x, y) => this.insideBuilding(x, y) >= 0,
    );
    let placed = false;
    if (spot) {
      this.player.x = spot.x;
      this.player.y = spot.y;
      placed = true;
    }
    if (!placed && !forced) {
      this.showNotice('Không có chỗ xuống xe — xe kẹt sát tường');
      return;
    }
    if (!placed) {
      // wrecked and boxed in: drop the player on the nearest road point
      // (the car itself is a solid obstacle — standing inside its
      // footprint would trap the player). nearestRoadPoint is walkable
      // by construction (it skips points inside buildings/water); if
      // that ever failed, a wide ring search is the last resort before
      // giving up and keeping the road point.
      const rp = nearestRoadPoint(this.map, car.x, car.y);
      let px = rp.x;
      let py = rp.y;
      if (this.insideBuilding(px, py) >= 0) {
        const far = findExitSpot(
          car.x,
          car.y,
          car.angle,
          (x, y) => this.isBlocked(x, y, car),
          (x, y) => this.insideBuilding(x, y) >= 0,
          12,
        );
        if (far) {
          px = far.x;
          py = far.y;
        }
      }
      this.player.x = px;
      this.player.y = py;
    }
    // the engine turns off when you get out (Zomboid keeps it running,
    // but an idling car would burn fuel and attract zombies forever)
    car.started = false;
    car.speed = 0;
    this.driving = null;
    this.nearPumpIdx = null;
    this.player.moving = false;
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    this.faceDir.x = fx;
    this.faceDir.y = fy;
    if (!forced) this.showNotice('Đã xuống xe');
  }

  /** T near a car: open its trunk in the inventory panel. */
  private tryOpenTrunk(): void {
    const idx = this.nearestCarIdx();
    if (idx === null) {
      this.showNotice('Đứng gần xe để mở cốp (trong 3m)');
      return;
    }
    this.openCar = idx;
    this.openContainer = null;
    this.openCrate = null;
    this.invOpen = true;
    this.selPanel = 'cont';
    this.selIndex = 0;
    this.scrollOffset = 0;
    this.buildPanel();
  }

  /** L near a locked car: hotwire it (Mechanics 1+ OR Electrical 1+,
   * 15s, chance by the higher level). */
  private tryHotwire(): void {
    const idx = this.nearestCarIdx();
    if (idx === null) {
      this.showNotice('Đứng gần xe để câu dây (trong 3m)');
      return;
    }
    const car = this.cars[idx];
    if (carWrecked(car)) {
      this.showNotice('Xe đã hỏng hoàn toàn — câu dây cũng vô ích');
      return;
    }
    if (!car.locked || car.hasKey) {
      this.showNotice('Xe này không khóa — lên xe bằng E là đi được');
      return;
    }
    // GĐ14: either skill opens the car (GĐ9 Mechanics 1, or Zomboid's
    // Electrical 1); the chance/time use the higher level.
    const mechLv = skillLevel(this.character.skills, 'mechanics');
    const elecLv = skillLevel(this.character.skills, 'electrical');
    if (!canHotwireEither(mechLv, elecLv)) {
      this.showNotice('Cần Cơ khí cấp 1 hoặc Điện cấp 1 mới câu dây được');
      return;
    }
    const lv = hotwireEffectiveLevel(mechLv, elecLv);
    const secs = VEHICLES.hotwireTimeSec * mechanicsTimeMult(lv);
    const chance = Math.round(hotwireChance(lv) * 100);
    this.startTimed({
      kind: 'hotwire',
      label: `Đang câu dây (${chance}% thành công)`,
      total: secs,
      left: secs,
      carIdx: idx,
    });
  }

  /** E on a locked car with no key: smash a window to get in (Zomboid:
   * V → "Smash Window" — breaking glass is loud, and bare hands can
   * get cut). A 3s timed action; on completion the glass breaks, the
   * door unlocks and the player gets in (hotwire is still needed to
   * start it). A car whose window is already smashed is entered
   * directly by enterCar — this only starts when the glass is intact. */
  private trySmashCarWindow(idx: number): void {
    const car = this.cars[idx];
    if (!car) return;
    if (carWrecked(car)) {
      this.showNotice('Xe đã hỏng hoàn toàn — đập kính cũng vô ích');
      return;
    }
    if (!car.locked || car.hasKey) {
      this.showNotice('Xe này không khóa — lên xe bằng E là đi được');
      return;
    }
    if (windowBroken(car)) {
      this.enterCar(idx);
      return;
    }
    this.startTimed({
      kind: 'smashCarWindow',
      label: 'Đang đập kính xe...',
      total: CAR_WINDOW_SMASH_TIME_SEC,
      left: CAR_WINDOW_SMASH_TIME_SEC,
      carIdx: idx,
    });
  }

  /** GĐ73: refusal notice for a window job (remove / install) — the
   * gate reason comes from windowrepair.ts so the check can assert
   * the exact mapping. */
  private windowGateNotice(reason: string, op: 'remove' | 'install'): string {
    if (op === 'remove') {
      if (reason === 'broken') return 'Kính xe này đã vỡ rồi — không còn gì để tháo';
      if (reason === 'notDonor') return 'Chỉ tháo kính ở xe hỏng thôi — xe này còn tốt, để dành mà lái';
      if (reason === 'skill') return 'Tháo kính xe cần Cơ khí 3';
      return 'Tháo kính xe cần 1 Tua vít trong túi';
    }
    if (reason === 'intact') return 'Kính xe này còn nguyên — không cần lắp';
    if (reason === 'skill') return 'Lắp kính xe cần Cơ khí 3';
    if (reason === 'tool') return 'Lắp kính xe cần 1 Tua vít trong túi';
    return 'Lắp kính cần 1 Kính xe trong túi (tháo ở xe hỏng)';
  }

  /** GĐ73: E on a donor car's 'Tháo kính' pill — strip its intact
   * glass (screwdriver + Mechanics 3, B42). Quiet work, unlike
   * smashing — no noise, no cut. The pill only shows when eligible;
   * the gate is re-checked here because the car may have changed
   * since the pill was computed. */
  private tryRemoveCarWindow(idx: number): void {
    const car = this.cars[idx];
    if (!car) return;
    if (this.driving) {
      this.showNotice('Xuống xe đã rồi tháo kính');
      return;
    }
    const gate = canRemoveWindow(
      car,
      skillLevel(this.character.skills, 'mechanics'),
      hasTool(this.inventory, 'screwdriver'),
    );
    if (!gate.ok) {
      this.showNotice(this.windowGateNotice(gate.reason, 'remove'));
      return;
    }
    const secs =
      WINDOW_WORK_TIME_SEC * mechanicsTimeMult(skillLevel(this.character.skills, 'mechanics'));
    this.startTimed({
      kind: 'removeWindow',
      label: 'Đang tháo kính xe...',
      total: secs,
      left: secs,
      carIdx: idx,
    });
  }

  /** GĐ73: E on a smashed window's 'Lắp kính' pill — fit a spare pane
   * (screwdriver + Mechanics 3 + 1 Kính xe in the bag, B42). */
  private tryInstallCarWindow(idx: number): void {
    const car = this.cars[idx];
    if (!car) return;
    if (this.driving) {
      this.showNotice('Xuống xe đã rồi lắp kính');
      return;
    }
    const gate = canInstallWindow(
      car,
      skillLevel(this.character.skills, 'mechanics'),
      hasTool(this.inventory, 'screwdriver'),
      countOfDef(this.inventory, 'car_window') >= 1,
    );
    if (!gate.ok) {
      this.showNotice(this.windowGateNotice(gate.reason, 'install'));
      return;
    }
    const secs =
      WINDOW_WORK_TIME_SEC * mechanicsTimeMult(skillLevel(this.character.skills, 'mechanics'));
    this.startTimed({
      kind: 'installWindow',
      label: 'Đang lắp kính xe...',
      total: secs,
      left: secs,
      carIdx: idx,
    });
  }

  /** F near a car: siphon fuel into gasoline cans (20s, up to 10 units). */
  private trySiphon(): void {
    const idx = this.nearestCarIdx();
    if (idx === null) {
      this.showNotice('Đứng gần xe để hút xăng (trong 3m)');
      return;
    }
    const car = this.cars[idx];
    if (car.fuel <= 0) {
      this.showNotice('Xe này không còn xăng để hút');
      return;
    }
    const secs = VEHICLES.siphonTimeSec * mechanicsTimeMult(skillLevel(this.character.skills, 'mechanics'));
    this.startTimed({
      kind: 'siphon',
      label: 'Đang hút xăng',
      total: secs,
      left: secs,
      carIdx: idx,
    });
  }

  /** R near a car: repair the most damaged system you have parts for
   * (engine first, then a weak battery, then worn brakes, then a flat
   * or worn tire, then the body). */
  private tryRepair(): void {
    const idx = this.nearestCarIdx();
    if (idx === null) {
      this.showNotice('Đứng gần xe để sửa (trong 3m)');
      return;
    }
    const car = this.cars[idx];
    if (carWrecked(car)) {
      this.showNotice('Xe đã hỏng hoàn toàn — không sửa được nữa');
      return;
    }
    const lv = skillLevel(this.character.skills, 'mechanics');
    const m = mechanicsTimeMult(lv);
    if (car.engine < 100 && countOfDef(this.inventory, 'car_parts') >= 1) {
      const secs = VEHICLES.repairEngineTimeSec * m;
      this.startTimed({
        kind: 'repair',
        label: `Đang sửa động cơ (+${engineRepairAmount(lv)}%)`,
        total: secs,
        left: secs,
        carIdx: idx,
        repairWhat: 'engine',
      });
      return;
    }
    // GĐ57: battery swap — only offered while the battery is weak
    // (below 50%: swapping a healthy battery wastes the spare) and
    // the player has a spare car battery + Mechanics 1 + Electrical 1
    // (B41 install gate). The best-charged spare is fitted.
    const elec = skillLevel(this.character.skills, 'electrical');
    if (
      (car.battery ?? 100) < CARPARTS.batterySwapBelow &&
      countOfDef(this.inventory, 'car_battery') >= 1 &&
      canSwapBattery(lv, elec)
    ) {
      const secs = CARPARTS.repairBatteryTimeSec * m;
      this.startTimed({
        kind: 'repair',
        label: 'Đang thay ắc-quy',
        total: secs,
        left: secs,
        carIdx: idx,
        repairWhat: 'battery',
      });
      return;
    }
    // GĐ57: brake pads — Mechanics 2 (B41); worn pads stop later.
    if ((car.brakes ?? 100) < 100 && countOfDef(this.inventory, 'brake_pads') >= 1 && canReplaceBrakes(lv)) {
      const secs = CARPARTS.repairBrakesTimeSec * m;
      this.startTimed({
        kind: 'repair',
        label: 'Đang thay má phanh (phanh lại như mới)',
        total: secs,
        left: secs,
        carIdx: idx,
        repairWhat: 'brakes',
      });
      return;
    }
    // GĐ57: a tire change also fixes worn tread — a flat tire first,
    // otherwise a spare restores the tread to 100%.
    if (
      (car.flatTires > 0 || (car.tireWear ?? 100) < 100) &&
      countOfDef(this.inventory, 'spare_tire') >= 1
    ) {
      const secs = VEHICLES.repairTireTimeSec * m;
      this.startTimed({
        kind: 'repair',
        label: car.flatTires > 0 ? 'Đang thay lốp' : 'Đang thay lốp mới (gai lốp 100%)',
        total: secs,
        left: secs,
        carIdx: idx,
        repairWhat: 'tire',
      });
      return;
    }
    // GĐ14: welding the body (Metalworking 2+) restores more than a
    // scrap patch and is offered first when the kit is there — the
    // weld costs a sheet + a gas canister, the scrap repair stays as
    // the cheap fallback when there is no welding kit.
    const mw = skillLevel(this.character.skills, 'metalworking');
    if (
      car.body < 100 &&
      canWeldRepair(mw) &&
      hasTool(this.inventory, 'welding_torch') &&
      countOfDef(this.inventory, 'metal_sheet') >= METAL.sheetsPerWeldRepair &&
      countOfDef(this.inventory, 'gas_canister') >= METAL.gasPerWeld
    ) {
      const secs = VEHICLES.repairBodyTimeSec * metalworkingTimeMult(mw);
      this.startTimed({
        kind: 'repair',
        label: `Đang hàn thân xe (+${weldBodyRepairAmount(mw)}%)`,
        total: secs,
        left: secs,
        carIdx: idx,
        repairWhat: 'weldBody',
      });
      return;
    }
    if (car.body < 100 && countOfDef(this.inventory, 'scrap_metal') >= VEHICLES.scrapPerBodyRepair) {
      const secs = VEHICLES.repairBodyTimeSec * m;
      this.startTimed({
        kind: 'repair',
        label: `Đang sửa thân xe (+${bodyRepairAmount(lv)}%)`,
        total: secs,
        left: secs,
        carIdx: idx,
        repairWhat: 'body',
      });
      return;
    }
    // nothing to fix (or nothing to fix it with) — say which, in the
    // same priority order as the repairs above
    if (car.engine < 100) this.showNotice('Sửa động cơ cần 1 Phụ tùng xe trong túi');
    else if ((car.battery ?? 100) < CARPARTS.batterySwapBelow)
      this.showNotice('Thay ắc-quy cần 1 Ắc-quy xe trong túi + Cơ khí 1 + Điện 1');
    else if ((car.brakes ?? 100) < 100)
      this.showNotice('Thay má phanh cần 1 Má phanh trong túi + Cơ khí 2');
    else if (car.flatTires > 0) this.showNotice('Thay lốp cần 1 Lốp dự phòng trong túi');
    else if ((car.tireWear ?? 100) < 100)
      this.showNotice('Gai lốp đã mòn — thay lốp mới cần 1 Lốp dự phòng trong túi');
    else if (car.body < 100)
      this.showNotice(
        `Sửa thân xe cần ${VEHICLES.scrapPerBodyRepair} Kim loại phế liệu, hoặc hàn (Kim khí 2 + mỏ hàn + tấm kim loại + bình gas)`,
      );
    else this.showNotice('Xe này còn tốt — không có gì để sửa');
  }

  /** F while driving, stopped next to a pump: refuel the car. */
  private tryRefuel(): void {
    const car = this.driving;
    if (!car) return;
    if (this.nearPumpIdx === null) {
      this.showNotice('Dừng xe cạnh trạm xăng (trong 6m) mới đổ được');
      return;
    }
    const pump = this.fuelPumps[this.nearPumpIdx];
    if (!pump || pump.supply <= 0) {
      this.showNotice('Trạm xăng này đã cạn');
      return;
    }
    const cap = CAR_TYPES[car.type].fuelCap;
    const need = Math.floor(cap - car.fuel);
    if (need <= 0) {
      this.showNotice('Bình xăng đã đầy');
      return;
    }
    const units = Math.min(need, Math.floor(pump.supply));
    const secs = Math.max(2, Math.ceil(units / 10) * VEHICLES.refuelSecPer10);
    this.startTimed({
      kind: 'refuel',
      label: `Đang đổ xăng (${units}L)`,
      total: secs,
      left: secs,
      carIdx: this.cars.indexOf(car),
      pumpIdx: this.nearPumpIdx,
      refuelUnits: units,
    });
  }

  /** E on foot at a pump: fill gasoline cans from the station supply. */
  private fillAtPump(pumpIdx: number): void {
    const pump = this.fuelPumps[pumpIdx];
    if (!pump) return;
    if (pump.supply <= 0) {
      this.showNotice('Trạm xăng này đã cạn');
      return;
    }
    const secs = VEHICLES.pumpFillTimeSec;
    this.startTimed({
      kind: 'pumpfill',
      label: 'Đang lấy xăng (can)',
      total: secs,
      left: secs,
      pumpIdx,
      refuelUnits: Math.min(VEHICLES.pumpFillUnits, Math.floor(pump.supply)),
    });
  }

  // --- GĐ1+GĐ2: combat -------------------------------------------------------
  /** Current weapon stats: equipped weapon, or bare hands if none / broken.
   * GĐ7: Strength adds +5% damage per level; Strong/Weak shift it further.
   * GĐ47: sore arms / legs count as one Strength level less (muscle strain). */
  private weaponStats(): { damage: number; range: number; cooldown: number; knockback: number } {
    const dmgMult =
      strengthDamageMult(
        effectiveLevelWithWeight(
          effectiveSkillLevel(skillLevel(this.character.skills, 'strength'), 'strength', this.exercise, this.clockMin),
          'strength',
          this.weight.kg,
        ),
      ) * this.character.effects.damageMult;
    const w = this.equippedWeapon;
    if (w) {
      const def = itemDef(w);
      if (def.kind === 'weapon' && !isBroken(w)) {
        return {
          damage: (def.damage ?? BARE_HANDS.damage) * dmgMult,
          range: def.range ?? BARE_HANDS.range,
          cooldown: def.cooldown ?? BARE_HANDS.cooldown,
          knockback: def.knockback ?? BARE_HANDS.knockback,
        };
      }
    }
    return {
      damage: BARE_HANDS.damage * dmgMult,
      range: BARE_HANDS.range,
      cooldown: BARE_HANDS.cooldown,
      knockback: BARE_HANDS.knockback,
    };
  }

  // --- A1/A3: PC mouse aim ------------------------------------------------
  /**
   * World point under the mouse cursor (PC only).
   * Camera.getWorldPoint inverts the camera matrix only, so it returns
   * ISO SCREEN coords (scene px) — the game world is metres, so the
   * iso screenToWorld() MUST follow. Subtracting player.x/y (metres)
   * from the raw screen point mixes two spaces and aims ~45–135° off
   * (that was the pre-existing bug in shoot()'s PC aim: near the map
   * origin it was ~45° off, far from the origin far worse — the shot
   * visibly left toward screen-east instead of the cursor). Zoom is
   * already undone by getWorldPoint, so zoom never skews the aim.
   */
  private pointerAimWorld(p: Phaser.Input.Pointer): { x: number; y: number } {
    const wp = this.cameras.main.getWorldPoint(p.x, p.y);
    return screenToWorld(wp.x, wp.y);
  }

  /**
   * Face the mouse cursor (PC only — touch keeps its soft auto-aim).
   * Returns false when there is no usable direction: cursor exactly on
   * the player (d <= 0.01m) keeps the old faceDir instead of NaN.
   */
  private faceMouseCursor(): boolean {
    if (this.touchControlsOn) return false;
    const w = this.pointerAimWorld(this.input.activePointer);
    const dx = w.x - this.player.x;
    const dy = w.y - this.player.y;
    const d = Math.hypot(dx, dy);
    if (d <= 0.01) return false;
    this.faceDir.x = dx / d;
    this.faceDir.y = dy / d;
    return true;
  }

  /** Swing the equipped weapon: 120-degree arc in front, durability wears.
   * GĐ6: pain weakens the swing (Zomboid). */
  private attack(): void {
    if (this.gameOver) return;
    // fix1: tap chạm màn hình gọi attack() từ event handler (không qua
    // update), nên phải chặn ở đây — nếu không, tap khi đang tạm dừng
    // vẫn chém + gây ồn dù đồng hồ đã đứng yên.
    if (this.paused) return;
    // GĐ11: a gun fires instead of swinging — the melee path below is
    // byte-identical to before when a melee weapon is equipped.
    // (test a local copy: isGunInst is a type guard, and testing
    // this.equippedWeapon directly would narrow the field to null in
    // the rest of attack(), breaking the durability block below)
    const gun = this.equippedWeapon;
    if (isGunInst(gun)) {
      this.shoot();
      return;
    }
    // GĐ4: attacking cancels a timed action (you stop to fight)
    if (this.timed) this.cancelTimed('Đã tấn công — công việc bị ngắt');
    if (this.attackCd > 0) return;
    const ws = this.weaponStats();
    const prof = weaponCombatProfile(this.equippedWeapon && !isBroken(this.equippedWeapon) ? this.equippedWeapon.defId : null);
    const effRange = ws.range + prof.rangeBonusM;
    // A1: PC melee aims at the mouse cursor — same world point the gun
    // uses (pointerAimWorld): J / left-click swings toward the cursor,
    // not the movement direction. Touch keeps its soft auto-aim below
    // (faceMouseCursor is a no-op when touchControlsOn); cursor exactly
    // on the player keeps the old facing.
    if (!this.touchControlsOn) this.faceMouseCursor();
    // GĐ28: mobile touch soft auto-aim toward the nearest living zombie in melee reach
    // GĐ74: rabbits join the auto-aim list (same shape, same range)
    // GĐ75: deer join it too
    // GĐ78: fawns join it too
    if (this.touchControlsOn) {
      const aim = pickAutoAimTarget(
        this.player.x,
        this.player.y,
        this.faceDir.x,
        this.faceDir.y,
        [
          ...this.zombies.map((zb) => ({ x: zb.x, y: zb.y, alive: zb.state !== 'dying' })),
          ...this.rabbits.map((rb) => ({ x: rb.x, y: rb.y, alive: true })),
          ...this.deer.map((db) => ({ x: db.x, y: db.y, alive: true })),
          ...this.fawns.map((fb) => ({ x: fb.x, y: fb.y, alive: true })),
        ],
        effRange + 1.2,
      );
      if (aim.snapped) {
        this.faceDir.x = aim.faceX;
        this.faceDir.y = aim.faceY;
      }
    }
    // GĐ29: Ground Stomp — if a knocked-down zombie lies right at the player's feet, stomp it (zero weapon wear!)
    const stompTarget = this.zombies.find(
      (zb) => zb.state !== 'dying' && (this.zombieDownT.get(zb) ?? 0) > 0 && Math.hypot(zb.x - this.player.x, zb.y - this.player.y) <= 1.65,
    );
    if (stompTarget) {
      this.attackCd = 0.45;
      this.swingT = SURVIVAL.swingTime;
      this.sfx.hit();
      const sDmg = stompDamage(skillLevel(this.character.skills, 'strength'));
      stompTarget.hp -= sDmg;
      this.gainSkillXp('strength', SKILL_XP.strengthPerHit);
      spawnBloodBurst(this.vfxParticles, this.bloodDecals, stompTarget.x, stompTarget.y, this.faceDir.x, this.faceDir.y, 5, this.gfxPreset.particlesMax, this.gfxPreset.decalsMax);
      if (stompTarget.hp <= 0) {
        this.killZombie(stompTarget, 'stomp');
        this.showNotice('Giẫm kết liễu xác sống!');
      } else {
        this.showNotice('Giẫm mạnh lên xác sống!');
      }
      return;
    }
    this.attackCd = ws.cooldown;
    this.swingT = SURVIVAL.swingTime;
    // GĐ10: the swing whoosh (a hit lands its own thud below)
    this.sfx.swing();
    // GĐ3: swinging a weapon makes noise (8m) — zombies nearby investigate
    this.emitNoise('swing', this.player.x, this.player.y);
    const fx = this.faceDir.x;
    const fy = this.faceDir.y;
    let hitSomething = false;
    let hitsLanded = 0;
    for (const z of this.zombies) {
      if (z.state === 'dying') continue;
      if (hitsLanded >= prof.maxTargets) break;
      const dx = z.x - this.player.x;
      const dy = z.y - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d > effRange) continue;
      const dot = d < 0.01 ? 1 : (dx * fx + dy * fy) / d;
      if (dot < SURVIVAL.attackArcCos) continue;
      // GĐ6: pain weakens the swing
      // GĐ7: panic weakens it too (Brave less, Cowardly more); a landed
      // hit trains Strength (+XP per kill)
      // GĐ29: sneaking behind a zombie with a knife triggers a stealth backstab
      const fromBehind = isBehindZombie(this.player.x, this.player.y, z.x, z.y, z.faceX, z.faceY);
      const backstab =
        this.sneaking && prof.stealthBackstabMult > 1 && fromBehind
          ? prof.stealthBackstabMult
          : 1;
      const rawDmg =
        ws.damage *
        backstab *
        damageMult(this.medical) *
        panicDamageMult(
          this.panic,
          this.character.effects.has('brave'),
          this.character.effects.has('cowardly'),
        ) *
        // GĐ55: stress weakens the swing from Agitated up (B42: ~10%
        // less melee damage per level — stressMeleeMult in moodles.ts).
        stressMeleeMult(stressLevel(this.mood.stress)) *
        // GĐ65: drunk weakens the swing too (B42 Drunk: coordination
        // impaired — −5% per drunk level; melee has no miss roll in
        // this game, so the penalty lands on damage instead, while
        // guns lose hit chance in hitChance).
        drunkMeleeMult(drunkLevel(this.alcohol.level));
      const spRes = damageAgainstSpecial(this.zombieSpecials.get(z), rawDmg, fromBehind, false);
      z.hp -= spRes.dmg;
      if (spRes.armoredBlock) this.showNotice('Giáp chống bạo động chắn đòn trực diện — hãy vòng sau lưng!');
      else if (backstab >= 2) this.showNotice('Đâm lén chí mạng từ phía sau!');
      this.gainSkillXp('strength', SKILL_XP.strengthPerHit);
      hitSomething = true;
      hitsLanded++;
      // GĐ10: the hit thud
      this.sfx.hit();
      // knockback away from the player (blocked by walls/water)
      const kx = dx / (d || 1);
      const ky = dy / (d || 1);
      // eye-fix3: substepped — a 0.5m knockback is exactly the wall
      // band width, so it could push a zombie through a wall.
      const [zx1, zy1] = moveAxisSeparated(z.x, z.y, kx, ky, ws.knockback,
        (x, y) => this.isBlocked(x, y));
      z.x = zx1;
      z.y = zy1;
      if (z.hp <= 0) {
        // GĐ60: a melee kill splashes by distance + weapon — bladed
        // weapons (knife / katana / axe) spray more than blunt ones.
        this.killZombie(
          z,
          'melee',
          isBladedWeapon(
            this.equippedWeapon && !isBroken(this.equippedWeapon) ? this.equippedWeapon.defId : null,
          ),
        );
        this.gainSkillXp('strength', SKILL_XP.strengthPerKill);
      }
    }
    // GĐ74: the same swing can hit rabbits — same arc / range /
    // damage chain as zombies (no backstab, no special-infected
    // rules), and a rabbit hit counts toward maxTargets and wears
    // the weapon like a zombie hit. A rabbit does not fight back:
    // a non-lethal hit just makes it flee harder (it already flees
    // anything this close — see tickRabbit).
    for (const r of this.rabbits) {
      if (hitsLanded >= prof.maxTargets) break;
      const dx = r.x - this.player.x;
      const dy = r.y - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d > effRange) continue;
      const dot = d < 0.01 ? 1 : (dx * fx + dy * fy) / d;
      if (dot < SURVIVAL.attackArcCos) continue;
      const rawDmg =
        ws.damage *
        damageMult(this.medical) *
        panicDamageMult(
          this.panic,
          this.character.effects.has('brave'),
          this.character.effects.has('cowardly'),
        ) *
        stressMeleeMult(stressLevel(this.mood.stress)) *
        drunkMeleeMult(drunkLevel(this.alcohol.level));
      r.hp -= rawDmg;
      this.gainSkillXp('strength', SKILL_XP.strengthPerHit);
      hitSomething = true;
      hitsLanded++;
      this.sfx.hit();
      const kx = dx / (d || 1);
      const ky = dy / (d || 1);
      const [rx1, ry1] = moveAxisSeparated(r.x, r.y, kx, ky, ws.knockback,
        (x, y) => this.isBlocked(x, y));
      r.x = rx1;
      r.y = ry1;
      if (r.hp <= 0) {
        this.killRabbit(r, 'melee');
        this.gainSkillXp('strength', SKILL_XP.strengthPerKill);
      }
    }
    // GĐ75: the same swing can hit deer — same arc / range / damage
    // chain as rabbits (a deer does not fight back; a non-lethal
    // hit just makes it flee harder — it already flees anything
    // this close, see tickDeer). A deer takes more hits: 40 HP vs
    // a knife's 12 (4 swings), an axe's 28 (2 swings).
    for (const d of this.deer) {
      if (hitsLanded >= prof.maxTargets) break;
      const dx = d.x - this.player.x;
      const dy = d.y - this.player.y;
      const dd = Math.hypot(dx, dy);
      if (dd > effRange) continue;
      const dot = dd < 0.01 ? 1 : (dx * fx + dy * fy) / dd;
      if (dot < SURVIVAL.attackArcCos) continue;
      const rawDmg =
        ws.damage *
        damageMult(this.medical) *
        panicDamageMult(
          this.panic,
          this.character.effects.has('brave'),
          this.character.effects.has('cowardly'),
        ) *
        stressMeleeMult(stressLevel(this.mood.stress)) *
        drunkMeleeMult(drunkLevel(this.alcohol.level));
      d.hp -= rawDmg;
      this.gainSkillXp('strength', SKILL_XP.strengthPerHit);
      hitSomething = true;
      hitsLanded++;
      this.sfx.hit();
      const kx = dx / (dd || 1);
      const ky = dy / (dd || 1);
      const [dx1, dy1] = moveAxisSeparated(d.x, d.y, kx, ky, ws.knockback,
        (x, y) => this.isBlocked(x, y));
      d.x = dx1;
      d.y = dy1;
      if (d.hp <= 0) {
        this.killDeer(d, 'melee');
        this.gainSkillXp('strength', SKILL_XP.strengthPerKill);
      }
    }
    // GĐ78: the same swing can hit fawns — same arc / range / damage
    // chain as deer (a fawn does not fight back; a non-lethal hit
    // just makes it flee harder — it already flees anything this
    // close, see tickFawn). A fawn is small: 15 HP — a knife (12)
    // takes 2 swings, a pistol round (35) would kill in 1, bare
    // hands (5) take 3.
    for (const f of this.fawns) {
      if (hitsLanded >= prof.maxTargets) break;
      const dx = f.x - this.player.x;
      const dy = f.y - this.player.y;
      const dd = Math.hypot(dx, dy);
      if (dd > effRange) continue;
      const dot = dd < 0.01 ? 1 : (dx * fx + dy * fy) / dd;
      if (dot < SURVIVAL.attackArcCos) continue;
      const rawDmg =
        ws.damage *
        damageMult(this.medical) *
        panicDamageMult(
          this.panic,
          this.character.effects.has('brave'),
          this.character.effects.has('cowardly'),
        ) *
        stressMeleeMult(stressLevel(this.mood.stress)) *
        drunkMeleeMult(drunkLevel(this.alcohol.level));
      f.hp -= rawDmg;
      this.gainSkillXp('strength', SKILL_XP.strengthPerHit);
      hitSomething = true;
      hitsLanded++;
      this.sfx.hit();
      const kx = dx / (dd || 1);
      const ky = dy / (dd || 1);
      const [fx1, fy1] = moveAxisSeparated(f.x, f.y, kx, ky, ws.knockback,
        (x, y) => this.isBlocked(x, y));
      f.x = fx1;
      f.y = fy1;
      if (f.hp <= 0) {
        this.killFawn(f, 'melee');
        this.gainSkillXp('strength', SKILL_XP.strengthPerKill);
      }
    }
    // GĐ2: durability — a landed hit wears the weapon down; at 0 it breaks
    // mid-fight and the player drops to bare hands until they equip another.
    const w = this.equippedWeapon;
    if (w && hitSomething) {
      const def = itemDef(w);
      if (def.kind === 'weapon') {
        w.condition = Math.max(0, w.condition - wearPerHit(def));
        if (w.condition <= 0) {
          this.showNotice(`${def.name} đã hỏng!`);
          this.equippedWeapon = null;
          if (this.invOpen) this.buildPanel();
        }
      }
    }
  }

  /** Throttled gun notice (J / ĐÁNH is held, so shoot() runs every
   * frame — an unthrottled "Hết đạn" would spam the notice line). */
  private gunNotice(msg: string): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - this.lastGunNoticeAt < 1000) return false;
    this.lastGunNoticeAt = now;
    this.showNotice(msg);
    return true;
  }

  // --- GĐ11: shooting -----------------------------------------------------
  /**
   * Fire the equipped gun (J / click / ĐÁNH). Zomboid rules:
   * - Aim: PC aims at the mouse pointer (world); touch auto-aims at
   *   the nearest zombie in range (see autoAimTarget — it does NOT
   *   fire on empty air, a round is too precious to waste on a tap).
   * - One trigger pull = one round (one shell for the shotgun); each
   *   pellet rolls its own hit chance and damage.
   * - A shot is LOUD: 60m gunshot noise (GĐ3) — it solves one fight
   *   and starts the next one.
   * - A reload / jam-clear in progress cannot be shot through: holding
   *   J must not cancel the reload you just started (moving cancels
   *   timed actions, like every other timed action).
   */
    // GĐ29: Space = Shove zombie(s) in front to knock them down
  private shove(): void {
    if (this.gameOver || this.paused || this.driving || this.attackCd > 0) return;
    this.attackCd = 0.55;
    this.sfx.swing();
    const strLv = skillLevel(this.character.skills, 'strength');
    let shoved = 0;
    let downed = 0;
    for (const z of this.zombies) {
      if (z.state === 'dying') continue;
      const dx = z.x - this.player.x;
      const dy = z.y - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d > 1.85) continue;
      const dot = d < 0.01 ? 1 : (dx * this.faceDir.x + dy * this.faceDir.y) / d;
      if (dot < 0.2) continue;
      const res = shoveOutcome(strLv, z.type);
      const ux = dx / (d || 1);
      const uy = dy / (d || 1);
      const nx = z.x + ux * res.pushDistM;
      const ny = z.y + uy * res.pushDistM;
      if (!this.isBlocked(nx, ny)) {
        z.x = nx;
        z.y = ny;
      }
      if (res.knockedDown) {
        this.zombieDownT.set(z, res.knockdownSec);
        downed++;
      }
      shoved++;
      if (shoved >= 2) break;
    }
    if (downed > 0) this.showNotice('Đã xô ngã zombie! Đánh gần để giẫm kết liễu');
    else if (shoved > 0) this.showNotice('Đã đẩy lùi zombie!');
  }

  private shoot(): void {
    const w = this.equippedWeapon;
    if (!w || !isGunInst(w)) return;
    const def = itemDef(w);
    if (this.timed && (this.timed.kind === 'reload' || this.timed.kind === 'clearJam')) return;
    if (this.timed) this.cancelTimed('Đã tấn công — công việc bị ngắt');
    if (this.attackCd > 0) return;
    if (w.jammed) {
      if (this.gunNotice('Súng bị kẹt! Bấm R để thông nòng')) this.sfx.dryClick();
      return;
    }
    if (gunAmmo(w) <= 0) {
      if (this.gunNotice('Hết đạn trong băng — bấm R nạp đạn')) this.sfx.dryClick();
      return;
    }
    const maxRange = def.range ?? 25;
    // --- aim ---
    let ax = this.faceDir.x;
    let ay = this.faceDir.y;
    if (this.touchControlsOn) {
      const t = autoAimTarget(
        this.player.x,
        this.player.y,
        this.faceDir.x,
        this.faceDir.y,
        maxRange,
        [
          ...this.zombies.map((z) => ({ x: z.x, y: z.y, alive: z.state !== 'dying' })),
          ...this.rabbits.map((r) => ({ x: r.x, y: r.y, alive: true })),
          ...this.deer.map((d) => ({ x: d.x, y: d.y, alive: true })),
          // GĐ78: fawns are appended after the deer
          ...this.fawns.map((f) => ({ x: f.x, y: f.y, alive: true })),
        ],
        (x1, y1, x2, y2) => this.losBlocked(x1, y1, x2, y2),
      );
      if (!t) {
        this.gunNotice('Không có mục tiêu trong tầm bắn');
        return;
      }
      const dx = t.x - this.player.x;
      const dy = t.y - this.player.y;
      const d = Math.hypot(dx, dy) || 1;
      ax = dx / d;
      ay = dy / d;
    } else {
      // A1: PC gun aim goes through the same iso-correct world point as
      // melee (pointerAimWorld) — the old code subtracted player.x/y
      // (metres) from the raw getWorldPoint (iso screen px) and aimed
      // ~45° off even at the map origin. See pointerAimWorld.
      const w = this.pointerAimWorld(this.input.activePointer);
      const dx = w.x - this.player.x;
      const dy = w.y - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01) {
        ax = dx / d;
        ay = dy / d;
      }
    }
    this.faceDir.x = ax;
    this.faceDir.y = ay;
    // --- fire one round ---
    this.attackCd = def.cooldown ?? 0.5;
    w.ammo = gunAmmo(w) - 1;
    const aimingLv = skillLevel(this.character.skills, 'aiming');
    const moving = this.player.moving;
    this.gainSkillXp('aiming', SKILL_XP.aimingPerShot);
    const pellets = def.pellets ?? 1;
    let impact = { x: this.player.x + ax * maxRange, y: this.player.y + ay * maxRange };
    let hitSomething = false; // the tracer stops at the first zombie hit
    for (let pi = 0; pi < pellets; pi++) {
      let pdx = ax;
      let pdy = ay;
      if (pellets > 1) {
        const d = pelletDirection(ax, ay, def.spreadDeg ?? 0, Math.random);
        pdx = d.x;
        pdy = d.y;
      }
      const tgt = selectShotTarget(
        this.player.x,
        this.player.y,
        pdx,
        pdy,
        maxRange,
        // GĐ74: rabbits are appended after the zombies — tgt.idx <
        // zombies.length is a zombie, otherwise a rabbit (idx -
        // zombies.length). The combined list is built fresh per
        // pellet, so the offset is always current.
        // GĐ75: deer are appended after the rabbits (idx -
        // zombies.length - rabbits.length).
        // GĐ78: fawns are appended after the deer (idx -
        // zombies.length - rabbits.length - deer.length).
        [
          ...this.zombies.map((z) => ({ x: z.x, y: z.y, alive: z.state !== 'dying' })),
          ...this.rabbits.map((r) => ({ x: r.x, y: r.y, alive: true })),
          ...this.deer.map((d) => ({ x: d.x, y: d.y, alive: true })),
          ...this.fawns.map((f) => ({ x: f.x, y: f.y, alive: true })),
        ],
        (x1, y1, x2, y2) => this.losBlocked(x1, y1, x2, y2),
      );
      if (!tgt) continue;
      const chance =
        pellets > 1
          ? pelletHitChance(def, tgt.dist, aimingLv, moving, this.panic, stressLevel(this.mood.stress), drunkLevel(this.alcohol.level))
          : hitChance(def, tgt.dist, aimingLv, moving, this.panic, stressLevel(this.mood.stress), drunkLevel(this.alcohol.level));
      if (Math.random() >= chance) continue; // the pellet flies past
      const crit = Math.random() < critChance(aimingLv);
      const dmg = damageAtRange(def, tgt.dist) * (crit ? 2 : 1);
      if (tgt.idx < this.zombies.length) {
        const z = this.zombies[tgt.idx];
        z.hp -= dmg;
        this.gainSkillXp('aiming', SKILL_XP.aimingPerHit);
        this.sfx.hit();
        // knockback away from the player (blocked by walls/water)
        const kx = (z.x - this.player.x) / (tgt.dist || 1);
        const ky = (z.y - this.player.y) / (tgt.dist || 1);
        // eye-fix3: substepped (see the melee knockback above).
        const [zx2, zy2] = moveAxisSeparated(z.x, z.y, kx, ky, 0.5,
          (x, y) => this.isBlocked(x, y));
        z.x = zx2;
        z.y = zy2;
        if (z.hp <= 0) {
          this.killZombie(z, 'shot'); // GĐ13: leaves a corpse
          this.gainSkillXp('aiming', SKILL_XP.aimingPerKill);
        }
        if (!hitSomething) {
          hitSomething = true;
          impact = { x: z.x, y: z.y };
        }
      } else if (tgt.idx < this.zombies.length + this.rabbits.length) {
        // GĐ74: the pellet hit a rabbit — same damage / aiming XP
        // as a zombie hit; a wounded rabbit keeps fleeing (B42: a
        // shot animal flees, it does not drop on the spot), and a
        // dead one leaves a carcass to butcher.
        const r = this.rabbits[tgt.idx - this.zombies.length];
        if (!r) continue;
        r.hp -= dmg;
        this.gainSkillXp('aiming', SKILL_XP.aimingPerHit);
        this.sfx.hit();
        const kx = (r.x - this.player.x) / (tgt.dist || 1);
        const ky = (r.y - this.player.y) / (tgt.dist || 1);
        const [rx2, ry2] = moveAxisSeparated(r.x, r.y, kx, ky, 0.5,
          (x, y) => this.isBlocked(x, y));
        r.x = rx2;
        r.y = ry2;
        if (r.hp <= 0) {
          this.killRabbit(r, 'shot');
          this.gainSkillXp('aiming', SKILL_XP.aimingPerKill);
        }
        if (!hitSomething) {
          hitSomething = true;
          impact = { x: r.x, y: r.y };
        }
      } else if (tgt.idx < this.zombies.length + this.rabbits.length + this.deer.length) {
        // GĐ75: the pellet hit a deer — same damage / aiming XP as
        // a rabbit hit; a wounded deer keeps fleeing (B42: "A shot
        // deer usually runs"), and a dead one leaves a carcass to
        // butcher. A pistol round (35) does NOT kill a deer (40 HP)
        // — it takes 2 shots, or 1 rifle round (70).
        const d = this.deer[tgt.idx - this.zombies.length - this.rabbits.length];
        if (!d) continue;
        d.hp -= dmg;
        this.gainSkillXp('aiming', SKILL_XP.aimingPerHit);
        this.sfx.hit();
        const kx = (d.x - this.player.x) / (tgt.dist || 1);
        const ky = (d.y - this.player.y) / (tgt.dist || 1);
        const [dx2, dy2] = moveAxisSeparated(d.x, d.y, kx, ky, 0.5,
          (x, y) => this.isBlocked(x, y));
        d.x = dx2;
        d.y = dy2;
        if (d.hp <= 0) {
          this.killDeer(d, 'shot');
          this.gainSkillXp('aiming', SKILL_XP.aimingPerKill);
        }
        if (!hitSomething) {
          hitSomething = true;
          impact = { x: d.x, y: d.y };
        }
      } else {
        // GĐ78: the pellet hit a fawn — same damage / aiming XP as
        // a deer hit; a wounded fawn keeps fleeing (B42: "A shot
        // deer usually runs"), and a dead one leaves a small carcass
        // to butcher. A pistol round (35) kills a fawn (15 HP) in 1.
        const f = this.fawns[tgt.idx - this.zombies.length - this.rabbits.length - this.deer.length];
        if (!f) continue;
        f.hp -= dmg;
        this.gainSkillXp('aiming', SKILL_XP.aimingPerHit);
        this.sfx.hit();
        const kx = (f.x - this.player.x) / (tgt.dist || 1);
        const ky = (f.y - this.player.y) / (tgt.dist || 1);
        const [fx2, fy2] = moveAxisSeparated(f.x, f.y, kx, ky, 0.5,
          (x, y) => this.isBlocked(x, y));
        f.x = fx2;
        f.y = fy2;
        if (f.hp <= 0) {
          this.killFawn(f, 'shot');
          this.gainSkillXp('aiming', SKILL_XP.aimingPerKill);
        }
        if (!hitSomething) {
          hitSomething = true;
          impact = { x: f.x, y: f.y };
        }
      }
    }
    // --- muzzle flash + tracer, noise, sound, wear ---
    this.shotT = 0.12;
    this.shotFrom = { x: this.player.x, y: this.player.y };
    this.shotTo = impact;
    // GĐ3: a gunshot carries 60m — every zombie in the neighbourhood
    // investigates the shot
    this.emitNoise('gunshot', this.player.x, this.player.y);
    this.sfx.gunshot(
      w.defId === 'shotgun_12g' ? 'shotgun' : w.defId === 'rifle_308' ? 'rifle' : 'pistol',
    );
    spawnGunVfx(
      this.vfxParticles,
      this.player.x,
      this.player.y,
      this.faceDir.x,
      this.faceDir.y,
      this.gfxPreset.particlesMax,
    );
    w.condition = Math.max(0, w.condition - (def.wearPerShot ?? 0.4));
    if (w.condition <= 0) {
      this.showNotice(`${def.name} đã hỏng!`);
      this.equippedWeapon = null;
    } else if (Math.random() < jamChance(w.condition)) {
      w.jammed = true;
      this.showNotice('Súng bị kẹt! Bấm R để thông nòng');
      this.sfx.dryClick();
    }
    if (this.invOpen) this.buildPanel();
  }

  /**
   * R with a gun equipped: clear a jam, or start a reload (timed
   * action — moving / being hit cancels it, like every timed action).
   * With no gun equipped it keeps the old R behaviour (the repair
   * hint) so players without guns see no change.
   */
  private tryReload(): void {
    const w = this.equippedWeapon;
    if (!w || !isGunInst(w)) {
      // fix-interact-loot (A5): R chỉ nạp đạn — không cầm súng thì báo
      // đường sửa xe mới (menu chuột phải / pill 'Sửa xe') thay cho gợi
      // ý sửa xe cũ.
      this.showNotice(
        this.nearestCarIdx() !== null
          ? 'Không cầm súng — sửa xe bằng menu chuột phải / pill "Sửa xe"'
          : 'Không cầm súng — R chỉ nạp đạn khi đang cầm súng',
      );
      return;
    }
    const def = itemDef(w);
    const reloadingLv = skillLevel(this.character.skills, 'reloading');
    if (w.jammed) {
      const secs = clearJamTime(reloadingLv);
      if (
        this.startTimed({
          kind: 'clearJam',
          label: 'Đang thông nòng súng',
          total: secs,
          left: secs,
          gun: w,
        })
      ) {
        this.sfx.jamClear();
      }
      return;
    }
    if (magSpace(w) <= 0) {
      this.showNotice('Băng đạn đã đầy');
      return;
    }
    if (ammoRounds(this.inventory, def.ammoId ?? '') <= 0) {
      this.showNotice(`Không có ${ITEM_DEFS[def.ammoId ?? '']?.name ?? 'đạn'} trong túi`);
      return;
    }
    const secs = reloadTimeFor(def, reloadingLv);
    if (
      this.startTimed({
        kind: 'reload',
        label: `Đang nạp đạn (${def.name})`,
        total: secs,
        left: secs,
        gun: w,
      })
    ) {
      this.sfx.reloadClick();
    }
  }

  /**
   * GĐ82: repair a gun with a donor gun of the same family (vanilla
   * B42) — a 5s timed action. The donor is only consumed when the
   * repair FINISHES (like every timed action, cancelling costs
   * nothing). Deliberately NOT on the R chain: R is combat-urgent
   * (bandage > reload / clear jam); repair is maintenance, done from
   * the bag panel ("Gộp súng" button). (fix-interact-loot: car repair
   * left R the same way — menu chuột phải / pill 'Sửa xe'.)
   * Blocked while another timed action runs and while driving /
   * riding (same danger blocks as exercise) — a zombie hit
   * interrupts the repair like any other timed action.
   */
  private tryRepairGun(gun: ItemInstance): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (this.driving !== null || this.ridingBike !== null) {
      this.showNotice('Đang lái xe — dừng xe rồi gộp súng');
      return;
    }
    const donor = findDonorGun(this.inventory, gun);
    const aimingLv = skillLevel(this.character.skills, 'aiming');
    const why = canRepairGun(gun, donor, aimingLv);
    if (why) {
      this.showNotice(why);
      return;
    }
    const missing = 100 - Math.max(0, Math.min(100, gun.condition));
    const gain = Math.round(missing * repairRestoreFrac(repairsDone(gun)));
    this.startTimed({
      kind: 'repairGun',
      label: `Đang gộp súng (+${gain}% độ bền)`,
      total: GUN_REPAIR_TIME_SEC,
      left: GUN_REPAIR_TIME_SEC,
      gun,
      donor: donor ?? undefined,
    });
  }

  private damagePlayer(amount: number, flash: boolean): void {
    if (this.gameOver) return;
    // GĐ4: being bitten interrupts a timed action and wakes a sleeper
    // (starvation damage does not — flash is false for it)
    if (flash && this.timed) this.cancelTimed('Bị tấn công — công việc bị ngắt!');
    if (flash && this.sleeping) this.wakeUp('Bị zombie cắn — tỉnh dậy!');
    this.health -= amount;
    if (flash) {
      this.flashA = 0.35;
      // GĐ10: screen shake is a setting (menu) — the flash stays
      if (this.sfx.shake) this.cameras.main.shake(120, 0.01);
    }
    if (this.health <= 0) {
      this.health = 0;
      this.die();
    }
  }

  // GĐ6: a landed zombie hit deals its damage AND rolls a wound
  // (scratch / laceration / bite — Zomboid; a bite is the Knox death
  // sentence). A heavy hit can also fracture a leg. The wound is
  // reported so the player knows what happened.
  private zombieHit(z: Zombie, dmg: number): void {
    this.damagePlayer(dmg, true);
    if (this.gameOver) return;
    // GĐ15: Thick/Thin Skinned shift the wound roll (skin toughness)
    // fix-balance (B3): the worn outer layer's bite/scratch defence
    // also goes into the roll (Zomboid B42) — no outer layer worn =
    // no protection. clothingDefence scales with condition, like
    // warmth, so a torn coat defends less.
    const outer = this.inventory.wornOuter;
    const roll = rollHitWound(
      z.type,
      Math.random,
      this.character.effects.skin,
      outer ? clothingDefence(itemDef(outer), outer) : undefined,
    );
    const msgs: string[] = [];
    if (roll.wound) {
      addWound(this.medical, roll.wound, roll.part, this.clockMin, Math.random, this.difficulty.knoxMult);
      // GĐ60: your own blood — a bleeding wound stains the garment
      // over it (B42 hygiene guide), so the wound adds blood too.
      this.blood.level = addBlood(this.blood.level, BLOOD.woundBlood);
      // GĐ7: Hemophobic — your own blood spikes panic
      if (this.character.effects.has('hemophobic')) this.addPanic(30);
      // GĐ14: the hit can also tear the outer layer you wear (a bite
      // tears it most, a scratch least) — torn clothes keep you less
      // warm until mended (see Inventory.warmth).
      const outer = this.inventory.wornOuter;
      if (outer) {
        const torn = rollClothTear(roll.wound, Math.random);
        if (torn > 0) {
          outer.condition = Math.max(0, outer.condition - torn);
          msgs.push(
            outer.condition <= 0
              ? `${itemDef(outer).name} rách nát hoàn toàn! (không còn giữ ấm)`
              : `${itemDef(outer).name} bị rách! (còn ${Math.round(outer.condition)}%)`,
          );
        }
      }
      msgs.push(
        roll.wound === 'bite'
          ? 'Bị zombie CẮN! (nhiễm trùng — không chữa được)'
          : roll.wound === 'laceration'
            ? 'Bị rách sâu!'
            : 'Bị trầy xước!',
      );
    }
    if (roll.fracture && roll.fracturePart) {
      const already = this.medical.wounds.some(
        (w) => w.type === 'fracture' && w.part === roll.fracturePart,
      );
      if (!already) {
        addWound(this.medical, 'fracture', roll.fracturePart, this.clockMin, Math.random);
        msgs.push('Gãy chân! (cần nẹp gỗ)');
      }
    }
    this.bleeding = isBleeding(this.medical);
    if (msgs.length > 0) this.showNotice(msgs.join(' '));
  }

  private die(): void {
    this.gameOver = true;
    // GĐ10: permadeath — the dead run's save is gone for good
    deleteSave();
    this.sfx.stopAllLoops();
    // GĐ20: preserve the world state in a separate legacy slot so the player can
    // optionally create a new survivor in the SAME world and hunt their old zombified self
    const { day: deathDay } = clockParts(this.clockMin);
    writeLegacyWorld(
      buildLegacyWorldFromRun(
        this.collectSaveData(),
        this.difficulty.id,
        deathDay,
        this.character.occupation.name,
        this.legacyZombies,
      ),
    );
    this.closeAllOverlays(); // GĐ2/GĐ4: no panel / sleep / timed action over death
    const w = this.scale.width;
    const h = this.scale.height;
    const { day, hour, minute } = clockParts(this.clockMin);
    // GĐ7: the gravestone names the occupation + best skill
    const best = bestSkill(this.character.skills);
    // portrait-fix: the death screen lives in one container (depth
    // 2000) so its buttons stay together — fix-touch-portrait: it is
    // usable in portrait now (no rotate dim to tap through).
    const dc = this.add.container(0, 0).setScrollFactor(0).setDepth(2000);
    this.deathPanel = dc;
    dc.add(
      this.add
        .rectangle(0, 0, w, h, 0x0a0a0a, 0.78)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(2000),
    );
    dc.add(
      this.add
      .text(w / 2, h / 2 - 70, 'BẠN ĐÃ CHẾT', {
        fontFamily: UI_FONT,
        fontSize: '42px',
        color: '#ff4444',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(2001),
    );
    dc.add(
      this.add
      .text(
        w / 2,
        h / 2,
        [
          `Sống sót: ${day} ngày — chết lúc ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
          `Nghề: ${this.character.occupation.name}`,
          `Kỹ năng cao nhất: ${SKILL_NAME[best.id]} cấp ${best.level}`,
          `Zombie đã giết: ${this.kills}`,
          `Đói: ${Math.round(this.hunger)}   Khát: ${Math.round(this.thirst)}`,
          // GĐ6: the Knox infection is a named cause of death
          ...(this.deathCause ? [`Nguyên nhân: ${this.deathCause}`] : []),
        ].join('\n'),
        { fontFamily: UI_FONT, fontSize: '18px', color: '#ffffff', align: 'center' },
      )
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(2001),
    );
    const btn = this.add
      .text(w / 2, h / 2 + 90, '▶  Chơi lại  (R)', {
        fontFamily: UI_FONT,
        fontSize: '24px',
        color: '#ffffff',
        backgroundColor: '#8a3a26',
        padding: { x: 18, y: 10 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(2001)
      .setInteractive({ useHandCursor: true });
    dc.add(btn);
    btn.on('pointerdown', () => {
      deleteLegacyWorld();
      this.scene.restart();
    });
    // GĐ20: Shared-World Respawn — create a new character inside the SAME world
    const legacyBtn = this.add
      .text(w / 2, h / 2 + 205, '♻  Nhân vật mới trong Thế giới này', {
        fontFamily: UI_FONT,
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#2e6a4a',
        padding: { x: 16, y: 9 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(2001)
      .setInteractive({ useHandCursor: true });
    dc.add(legacyBtn);
    legacyBtn.on('pointerdown', () => {
      this.registry.set('continueLegacyWorld', true);
      this.scene.start('CreationScene');
    });
    // GĐ7: "Nhân vật mới" — back to the creation screen
    const newCharBtn = this.add
      .text(w / 2, h / 2 + 150, '✦  Nhân vật mới  (N)', {
        fontFamily: UI_FONT,
        fontSize: '20px',
        color: '#ffffff',
        backgroundColor: '#2a5a8a',
        padding: { x: 18, y: 10 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(2001)
      .setInteractive({ useHandCursor: true });
    dc.add(newCharBtn);
    newCharBtn.on('pointerdown', () => this.scene.start('CreationScene'));
    // R also restarts
    this.input.keyboard?.once('keydown-R', () => this.scene.restart());
    this.input.keyboard?.once('keydown-N', () => this.scene.start('CreationScene'));
  }

  // --- GĐ10: save / load / pause -------------------------------------------
  /** Gather the whole run into a plain, JSON-safe document. */
  private collectSaveData(): RunSave {
    return {
      runSeed: this.runSeed,
      clockMin: this.clockMin,
      // GĐ46: erosion stage at save time (old saves have no field)
      erosionStage: this.erosionStage,
      kills: this.kills,
      player: {
        x: this.player.x,
        y: this.player.y,
        facing: this.player.facing,
        health: this.health,
        hunger: this.hunger,
        thirst: this.thirst,
        fatigue: this.fatigue,
        bodyTemp: this.bodyTemp,
        wetness: this.wetness,
        panic: this.panic,
        sneaking: this.sneaking,
        floor: this.playerFloor,
      },
      character: this.character.choice,
      skills: this.character.skills,
      inventory: serializeInventory(this.inventory, this.equippedWeapon),
      medical: this.medical,
      zombies: this.zombies.map((z) => ({ ...z })),
      hordes: this.hordes.map((h) => ({ ...h })),
      pickups: this.pickups.map((p) => ({ ...p })),
      groundItems: this.groundItems.map((g) => ({ x: g.x, y: g.y, item: { ...g.item } })),
      containerLoot: [...this.containerLoot.entries()].map(([k, v]) => [k, v.map((it) => ({ ...it }))] as [string, ItemInstance[]]),
      // GĐ13: loot respawn — per-container last-loot / last-refill times (+ position)
      containerLooted: [...this.containerLooted.entries()].map(([k, v]) => [k, { ...v }] as [string, LootedContainer]),
      doorOpen: [...this.doorOpen.entries()].map(([k, v]) => [String(k), v] as [string, boolean]),
      interiors: [...this.interiors.entries()],
      barricades: [...this.barricades.entries()].map(([k, v]) => [String(k), { ...v }] as [string, BarricadeState]),
      built: this.built.map((b) => ({
        x: b.x,
        y: b.y,
        kind: b.kind,
        loot: b.loot.map((it) => ({ ...it })),
        water: b.water,
        // GĐ52: composter bin state (inputs + ready times)
        compost: b.compost
          ? { inputs: b.compost.inputs.map((i) => ({ ...i })) }
          : undefined,
      })),
      plots: [...this.plots.entries()],
      generators: this.generators.map((g) => ({ ...g })),
      // GĐ14: motion sensors placed on doors (position + last alert)
      sensors: this.sensors.map((s) => ({ ...s })),
      // GĐ13: corpses with their (possibly partly looted) loot
      corpses: this.corpses.map((c) => ({ ...c, loot: c.loot.map((it) => ({ ...it })) })),
      // GĐ14: campfires (lit state + fuel + rain exposure — the pool
      // and burning-corpse fires are transient and not saved)
      campfires: this.campfires.map((c) => ({ ...c })),
      // GĐ15: traps (kind / bait / next check / caught animal)
      traps: this.traps.map((t) => ({ ...t })),
      cars: this.cars.map((c) => ({ ...c, trunk: c.trunk.map((it) => ({ ...it })) })),
      driving: this.driving ? this.cars.indexOf(this.driving) : -1,
      fuelPumps: this.fuelPumps.map((p) => ({ ...p })),
      radioOn: this.radioOn,
      radioMin: this.radioMin,
      lastForecastDay: this.lastForecastDay,
      // GĐ12: helicopter event schedule + in-progress flight
      helicopter: {
        nextEventMin: this.heliNextMin,
        nextEventIndex: this.heliNextIndex,
        warned: this.heliWarned,
        flight: this.heliFlight ? serializeFlight(this.heliFlight) : null,
      },
      // GĐ13: house alarms — spent houses + the alarm currently wailing
      alarms: serializeAlarms(this.alarms),
      // GĐ13: skill books — volumes read + interrupted-read progress
      books: {
        read: { ...this.booksRead },
        progress: { ...this.readProgress },
      },
      // GĐ45: VHS tapes — tapes watched + interrupted-watch progress
      vhs: {
        watched: { ...this.vhsWatched },
        progress: { ...this.vhsProgress },
      },
      // GĐ62: press — newspaper read + magazines read + interrupted-read
      // progress + last alarm hour (old saves have no `press` field).
      press: {
        newspaperRead: this.newspaperRead,
        magazinesRead: { ...this.magazinesRead },
        progress: { ...this.pressProgress },
        alarmHour: this.alarmHour,
      },
      // GĐ47: exercise — muscle strain + interrupted-set progress
      // (strain entries are plain { value, atMin } — JSON-safe as-is)
      exercise: {
        strain: { ...this.exercise.strain },
        progress: { ...this.exercise.progress },
      },
      // GĐ51: weight — kilos + today's calories + last settled day
      weight: {
        kg: this.weight.kg,
        kcalToday: this.weight.kcalToday,
        lastDay: this.weight.lastDay,
      },
      // GĐ54: mood — boredom + unhappiness 0..100
      // GĐ55: + stress + discomfort 0..100
      mood: {
        boredom: this.mood.boredom,
        unhappiness: this.mood.unhappiness,
        stress: this.mood.stress,
        discomfort: this.mood.discomfort,
      },
      // GĐ56: smoking — last smoke + total smoked
      smoking: {
        lastSmokeMin: this.smoking.lastSmokeMin,
        smoked: this.smoking.smoked,
      },
      // GĐ58: sleep — consecutive rough nights
      sleep: { roughNights: this.roughNights },
      // GĐ60: blood — blood on the body 0..100
      blood: { level: this.blood.level },
      // GĐ63: psychiatric medicines — beta doses + duration, sleeping
      // pill drowsiness, antidepressant delay + drain window
      meds: {
        betaUntilMin: this.meds.betaUntilMin,
        betaDoses: this.meds.betaDoses,
        sleepPillUntilMin: this.meds.sleepPillUntilMin,
        antidepActiveFromMin: this.meds.antidepActiveFromMin,
        antidepUntilMin: this.meds.antidepUntilMin,
      },
      // GĐ65: drunkenness — drunk meter 0..100
      alcohol: { level: this.alcohol.level },
      // fix-tutorial-rebind (B5): tiến độ nhiệm vụ mở đầu 5 bước
      // (save cũ không có trường này → load coi như đã xong, không hiện).
      tutorial: tutorialSaveData(this.tutorial),
      // GĐ17: modified windows & upper-floor sheet ropes
      windows: [...this.windowStates.entries()].map(([key, state]) => ({ key, state: { ...state } })),
      sheetRopes: this.sheetRopes.map((rp) => ({ ...rp })),
      // GĐ18: explored map cells (capped to keep save compact)
      explored: [...this.exploredCells].slice(0, 6000),
      // GĐ19: Hanoi two-wheelers
      bikes: this.bikes.map((bk) => ({ ...bk, rack: bk.rack.map((it) => ({ ...it })) })),
      ridingBike: this.ridingBike ? this.bikes.indexOf(this.ridingBike) : -1,
      // GĐ20: map annotations & safehouses
      mapNotes: this.mapNotes.map((n) => ({ ...n })),
      safehouses: this.safehouses.map((s) => ({ ...s })),
    };
  }

  /** Write the current run to localStorage (Zomboid: autosave every
   * in-game hour + on quit-to-menu; never while dead). */
  private saveGame(): void {
    if (this.gameOver) return;
    writeSave({
      version: SAVE_VERSION,
      savedAt: Date.now(),
      mapFp: MAP_FINGERPRINT,
      difficulty: this.difficulty.id,
      run: this.collectSaveData(),
    });
  }

  /** Restore a validated save over the fresh state (called once at
   * the end of create(), after the fresh spawns). Weather, shutoffs
   * and the weather timeline are NOT stored — they are re-derived
   * from runSeed, so they match the original run exactly. */
  private applySaveData(d: SaveData): void {
    // GĐ82: strip removed-def items (the gun cleaning kit) from the
    // whole run before any loader sees them — see migrateRemovedItems
    // in save.ts (inventory indices are remapped, so worn / equipped
    // still resolve).
    const r = migrateRemovedItems(d.run);
    this.clockMin = r.clockMin;
    // GĐ46: erosion stage — old saves have no field and load with the
    // stage derived from the day survived; a stored stage is clamped
    // and used as-is, and re-derives at the next day boundary.
    this.rebuildErosion(
      typeof r.erosionStage === 'number' && Number.isFinite(r.erosionStage)
        ? Math.max(0, Math.min(EROSION_MAX_STAGE, Math.floor(r.erosionStage)))
        : erosionStage(clockParts(this.clockMin).day),
    );
    this.kills = r.kills;
    this.player.x = r.player.x;
    this.player.y = r.player.y;
    this.player.facing = r.player.facing;
    this.health = r.player.health;
    this.hunger = r.player.hunger;
    this.thirst = r.player.thirst;
    this.fatigue = r.player.fatigue;
    this.bodyTemp = r.player.bodyTemp;
    this.wetness = r.player.wetness;
    this.panic = r.player.panic;
    this.sneaking = r.player.sneaking;
    // skills: the character was already built from the saved choice in
    // create(); overwrite the XP/levels with the saved ones and
    // re-derive carry capacity (Strength adds +1 kg per level).
    // GĐ11: merge over freshSkills() — a save made before Aiming /
    // Reloading existed has no entries for them, and buildSkillsPanel
    // reads skills[id] for all 14 ids (an undefined entry would crash
    // the panel on load). GĐ14 adds Metalworking the same way.
    this.character.skills = { ...freshSkills(), ...r.skills };
    // GĐ13: skill books — old saves have no `books` field and load
    // with nothing read (validateSave allows the field to be absent).
    // Bitmasks are sanitised to 5 bits; progress is clamped to 0..1.
    this.booksRead = freshBooksRead();
    if (r.books?.read) {
      for (const [skill, bits] of Object.entries(r.books.read)) {
        if (typeof bits === 'number' && Number.isFinite(bits)) {
          this.booksRead[skill as keyof BooksRead] = Math.max(0, Math.min(31, Math.floor(bits)));
        }
      }
    }
    this.readProgress = {};
    if (r.books?.progress) {
      for (const [defId, frac] of Object.entries(r.books.progress)) {
        if (typeof frac === 'number' && Number.isFinite(frac)) {
          this.readProgress[defId] = Math.max(0, Math.min(1, frac));
        }
      }
    }
    // GĐ45: VHS tapes — old saves have no `vhs` field and load
    // with nothing watched (validateSave allows the field to be
    // absent). Watched flags are booleans; progress is clamped
    // to 0..1.
    this.vhsWatched = freshVhsWatched();
    if (r.vhs?.watched) {
      for (const [skill, v] of Object.entries(r.vhs.watched)) {
        if (v === true) this.vhsWatched[skill as SkillId] = true;
      }
    }
    this.vhsProgress = {};
    if (r.vhs?.progress) {
      for (const [defId, frac] of Object.entries(r.vhs.progress)) {
        if (typeof frac === 'number' && Number.isFinite(frac)) {
          this.vhsProgress[defId] = Math.max(0, Math.min(1, frac));
        }
      }
    }
    // GĐ62: press — old saves have no `press` field and load with
    // nothing read and no alarm; a stored state is sanitized by
    // pressFromSave (bad flags dropped, progress clamped 0..1,
    // alarm hour 04:00–10:00 or null).
    const press = pressFromSave(r.press);
    this.newspaperRead = press.newspaperRead;
    this.magazinesRead = { ...press.magazinesRead };
    this.pressProgress = { ...press.progress };
    this.alarmHour = press.alarmHour;
    // GĐ47: exercise — old saves have no `exercise` field and load
    // fresh (no strain, no half-finished set); a stored state is
    // sanitized by exerciseFromSave (clamps strain 0..100, progress 0..1).
    this.exercise = exerciseFromSave(r.exercise);
    // GĐ51: weight — old saves have no `weight` field and load at
    // 80 kg with an empty calorie tally; a stored state is sanitized
    // by weightFromSave (clamps 35..140 kg, lastDay >= 1).
    this.weight = weightFromSave(r.weight);
    // GĐ54: mood — old saves have no `mood` field and load at 0/0; a
    // stored state is sanitized by moodFromSave (clamps 0..100).
    this.mood = moodFromSave(r.mood);
    // GĐ56: smoking — old saves have no `smoking` field and load
    // fresh (never smoked); a Smoker in that case counts as just
    // smoked at load, so withdrawal does not start the moment a
    // continued run resumes. A stored state is sanitized by
    // smokingFromSave (lastSmokeMin >= 0, smoked >= 0).
    this.smoking = smokingFromSave(r.smoking);
    if (this.character.effects.has('smoker') && this.smoking.lastSmokeMin === null) {
      this.smoking = { ...this.smoking, lastSmokeMin: this.clockMin };
    }
    // GĐ58: sleep — old saves have no `sleep` field and load at 0
    // rough nights; a stored state is sanitized by sleepFromSave
    // (clamps to a non-negative integer).
    this.roughNights = sleepFromSave(r.sleep).roughNights;
    // GĐ60: blood — old saves have no `blood` field and load clean
    // at 0; a stored state is sanitized by bloodFromSave (clamps
    // 0..100).
    this.blood = bloodFromSave(r.blood);
    // GĐ63: psychiatric medicines — old saves have no `meds` field
    // and load fresh (no drug active); a stored state is sanitized
    // by medsFromSave (minutes >= 0, beta doses 0..4).
    this.meds = medsFromSave(r.meds);
    // GĐ65: drunkenness — old saves have no `alcohol` field and load
    // sober at 0; a stored state is sanitized by alcoholFromSave
    // (clamps 0..100).
    this.alcohol = alcoholFromSave(r.alcohol);
    const { inventory, equippedWeapon } = deserializeInventory(r.inventory);
    this.inventory = inventory;
    // e2e-audit: baseCapacity MUST be set on the NEW inventory (the line
    // above replaces the object) — setting it before the swap silently
    // discarded it, so Continue always loaded at the 12 kg default.
    // Re-derived from skills/traits (source of truth); for new saves
    // deserializeInventory already round-trips it and this agrees.
    // GĐ51: carry follows the EFFECTIVE Strength (weight penalty) —
    // a loaded underweight run carries 1 kg less per lost level.
    this.inventory.baseCapacity = carryCapacity(
      effectiveLevelWithWeight(skillLevel(this.character.skills, 'strength'), 'strength', this.weight.kg),
      this.character.effects.has('strong'),
      this.character.effects.has('weak'),
    );
    this.equippedWeapon = equippedWeapon;
    // medical: merge over a fresh state so a hand-edited save missing a
    // field cannot break the tick (validateSave only checks the shape).
    this.medical = { ...freshMedical(), ...r.medical };
    // GĐ61: sanitize the loaded medical state (a tampered save can
    // carry a bad foodSickness value) and migrate the old binary
    // food-poisoning field: a save that was poisoned when saved loads
    // mid-ladder (40 = Nauseous) instead of silently cured.
    sanitizeMedical(this.medical);
    this.medical.foodSickness = Math.max(
      this.medical.foodSickness,
      foodSicknessFromLegacy(
        (r.medical as unknown as { foodPoisonUntilMin?: number }).foodPoisonUntilMin,
        this.clockMin,
      ),
    );
    this.bleeding = isBleeding(this.medical);
    this.zombies = r.zombies.map((z) => ({ ...z, type: z.type as ZombieType, state: z.state as Zombie['state'] }));
    this.hordes = r.hordes.map((h) => ({ ...h }));
    this.pickups = r.pickups.map((p) => ({ ...p }));
    this.groundItems = r.groundItems.map((g) => ({ x: g.x, y: g.y, item: { ...g.item } }));
    this.containerLoot = new Map(r.containerLoot.map(([k, v]) => [k, v.map((it) => ({ ...it }))] as [string, ItemInstance[]]));
    // GĐ13: loot respawn times. A save from before this feature has
    // no containerLooted field — it migrates as "never looted" (no
    // container refills until the player loots it again after the
    // update; see save.ts).
    this.containerLooted = new Map(
      (r.containerLooted ?? []).map(([k, v]) => [k, { ...v }] as [string, LootedContainer]),
    );
    this.doorOpen = new Map(r.doorOpen.map(([k, v]) => [Number(k), v] as [number, boolean]));
    this.interiors = new Map(r.interiors);
    this.barricades = new Map(r.barricades.map(([k, v]) => [Number(k), { ...v }] as [number, BarricadeState]));
    this.built = r.built.map((b) => ({
      x: b.x,
      y: b.y,
      kind: b.kind as BuildKind,
      loot: b.loot.map((it) => ({ ...it })),
      water: b.water,
      // GĐ52: composter bin state (old saves have no field — a
      // composter from an old save starts with a fresh empty bin).
      compost: b.kind === 'composter' ? compostBinFromSave(b.compost) : undefined,
    }));
    this.plots = new Map(r.plots);
    this.generators = r.generators.map((g) => ({ ...g }));
    // GĐ14: motion sensors (old saves have no field — start empty).
    // A sensor whose door no longer exists is dropped, not crashed on.
    this.sensors = (r.sensors ?? [])
      .filter((s) => s.bIdx >= 0 && s.bIdx < this.map.buildings.length)
      .map((s) => ({ ...s }));
    // GĐ13: corpses (old saves have no field — start empty). Rotten
    // corpses are swept at once, so a body that died 12+ game-hours
    // before the save is not resurrected by loading.
    this.corpses = (r.corpses ?? []).map((c) => ({
      ...c,
      type: c.type as Corpse['type'],
      loot: c.loot.map((it) => ({ ...it })),
    }));
    this.corpseNextId = this.corpses.reduce((m, c) => Math.max(m, c.id), 0) + 1;
    this.applyCorpseSweep();
    // GĐ14: campfires (old saves have no field — start with none).
    // A saved campfire keeps its fuel/lit state; pools and burning
    // corpses are transient and never come back from a load.
    this.campfires = (r.campfires ?? []).map((c) => ({ ...c }));
    this.campfireNextId = this.campfires.reduce((m, c) => Math.max(m, c.id), 0) + 1;
    this.firePools = [];
    this.burningCorpses = new Map();
    this.cookFireId = null;
    // GĐ15: traps (old saves have no field — start with none). A
    // saved trap keeps its bait / next check / caught animal.
    this.traps = (r.traps ?? []).map((t) => ({ ...t }));
    this.trapNextId = this.traps.reduce((m, t) => Math.max(m, t.id), 0) + 1;
    this.cars = r.cars.map((c) =>
      migrateCarRust(migrateCarWindow(migrateCarParts({ ...c, trunk: c.trunk.map((it) => ({ ...it })) }))),
    );
    this.driving = r.driving >= 0 && r.driving < this.cars.length ? this.cars[r.driving] : null;
    this.fuelPumps = r.fuelPumps.map((p) => ({ ...p }));
    this.radioOn = r.radioOn;
    this.radioMin = r.radioMin;
    this.lastForecastDay = r.lastForecastDay;
    // GĐ12: helicopter schedule + in-progress flight. A save from
    // before this feature has no helicopter field — migrate by rolling
    // the schedule forward to the first event not in the past (the
    // event starts at once if its hour already passed today).
    if (r.helicopter) {
      this.heliNextMin = r.helicopter.nextEventMin;
      this.heliNextIndex = r.helicopter.nextEventIndex;
      this.heliWarned = r.helicopter.warned;
      this.heliFlight = deserializeFlight(r.helicopter.flight);
      if (this.heliFlight) {
        this.heliNoiseX = this.heliFlight.x;
        this.heliNoiseY = this.heliFlight.y;
        this.heliNoiseT = HELI.noiseReEmitSec; // roar immediately on resume
      }
    } else {
      const { day } = clockParts(this.clockMin);
      const next = nextEventAfter(this.runSeed, day);
      this.heliNextIndex = next.index;
      this.heliNextMin = eventStartMin(next.day, next.hour);
      this.heliWarned = false;
      this.heliFlight = null;
    }
    this.heliLevel = -1;
    // GĐ13: house alarms. A save from before this feature has no
    // alarms field — fresh state (flags re-derived from the run seed,
    // nothing triggered). An active alarm resumes wailing at once.
    this.alarms = deserializeAlarms(r.alarms, this.clockMin);
    if (this.alarms.active) {
      this.alarmNoiseT = 0; // wail immediately on resume
      this.sfx.setAlarmLevel(this.alarmLevelFor(this.alarms.active.bIdx));
    }
    // do not autosave immediately after loading
    const { day, hour } = clockParts(this.clockMin);
    this.lastAutosaveHour = day * 24 + hour;
    // GĐ13: same for the loot-respawn sweep (no refill burst on Continue)
    this.lastLootRespawnHour = day * 24 + hour;
    // snap the camera onto the loaded position (create() centred it on
    // the FRESH spawn)
    const spawn = worldToScreen(this.player.x, this.player.y, 0);
    this.cameras.main.centerOn(spawn.x, spawn.y);
    this.camTarget.x = spawn.x;
    this.camTarget.y = spawn.y;
    // GĐ17-20: optional fields migrated safely from old saves
    this.playerFloor = typeof r.player.floor === 'number' && Number.isFinite(r.player.floor) ? Math.max(0, Math.floor(r.player.floor)) : 0;
    this.windowStates = new Map((r.windows ?? []).map((w) => [w.key, { ...w.state }]));
    this.sheetRopes = (r.sheetRopes ?? []).map((rp) => ({ ...rp }));
    this.exploredCells = new Set(r.explored ?? []);
    if (r.bikes) {
      this.bikes = r.bikes.map((bk) => ({ ...bk, rack: bk.rack.map((it) => ({ ...it })) }));
    }
    this.ridingBike =
      typeof r.ridingBike === 'number' && r.ridingBike >= 0 && r.ridingBike < this.bikes.length
        ? this.bikes[r.ridingBike]
        : null;
    this.mapNotes = (r.mapNotes ?? []).map((n) => ({ ...n }));
    this.mapNoteNextId = this.mapNotes.reduce((m, n) => Math.max(m, n.id), 0) + 1;
    if (r.safehouses) {
      this.safehouses = r.safehouses.map((s) => ({ ...s }));
      this.safehouseByBuilding = new Map(this.safehouses.map((s) => [s.bIdx, s]));
    }
  }

  /** Esc with no panel open: pause overlay (Save & quit to menu). */
  private togglePause(): void {
    if (this.gameOver || this.sleeping) return;
    if (this.paused) {
      this.resumeGame();
      return;
    }
    this.paused = true;
    const w = this.scale.width;
    const h = this.scale.height;
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(1900);
    this.pausePanel = c;
    c.add(this.add.rectangle(0, 0, w, h, 0x0a0a0a, 0.6).setOrigin(0, 0));
    c.add(
      this.add
        .text(w / 2, h / 2 - 90, 'TẠM DỪNG', { fontFamily: UI_FONT, fontSize: '36px', color: '#ffffff' })
        .setOrigin(0.5)
        .setScrollFactor(0),
    );
    c.add(
      this.add
        .text(w / 2, h / 2 - 54, formatMilestoneBadge(this.unlockedMilestones.size, SURVIVAL_MILESTONES.length), {
          fontFamily: UI_FONT,
          fontSize: '14px',
          color: '#e8d888',
        })
        .setOrigin(0.5)
        .setScrollFactor(0),
    );
    const mapBtn = this.add
      .text(w / 2, h / 2 - 28, 'Bản đồ Hoàng Cầu  (P)', {
        fontFamily: UI_FONT,
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#5a6a42',
        padding: { x: 16, y: 8 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    mapBtn.on('pointerdown', () => {
      this.resumeGame();
      this.openWorldMap();
    });
    c.add(mapBtn);
    const colonyBtn = this.add
      .text(
        w / 2,
        h / 2 + 16,
        this.colony.claimedBuilding !== null ? `Thành trì: ${this.colony.name} & Bẫy` : 'Lập Thành trì / Đặt bẫy căn cứ',
        {
          fontFamily: UI_FONT,
          fontSize: '18px',
          color: '#ffe082',
          backgroundColor: '#48563a',
          padding: { x: 14, y: 8 },
        },
      )
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    colonyBtn.on('pointerdown', () => {
      this.resumeGame();
      this.openColonyPanel();
    });
    c.add(colonyBtn);
    const quitBtn = this.add
      .text(w / 2, h / 2 + 62, 'Lưu & về menu  (Q)', {
        fontFamily: UI_FONT,
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#4a6a8a',
        padding: { x: 16, y: 8 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    quitBtn.on('pointerdown', () => this.quitToMenu());
    c.add(quitBtn);
    const resumeBtn = this.add
      .text(w / 2, h / 2 + 106, 'Tiếp tục chơi  (Esc)', {
        fontFamily: UI_FONT,
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#555555',
        padding: { x: 16, y: 8 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    resumeBtn.on('pointerdown', () => this.resumeGame());
    c.add(resumeBtn);
    if (this.coopClient && this.coopClient.code) {
      const chatIds = Object.keys(QUICK_CHATS) as QuickChatId[];
      const nextChatId = chatIds[this.coopChatIdx % chatIds.length];
      const chatBtn = this.add
        .text(w / 2, h / 2 + 142, `Phòng ${this.coopClient.code} · Báo tin: "${QUICK_CHATS[nextChatId]}"`, {
          fontFamily: UI_FONT,
          fontSize: '16px',
          color: '#7effb2',
          backgroundColor: '#284a3c',
          padding: { x: 12, y: 8 },
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      chatBtn.on('pointerdown', () => {
        this.coopChatIdx = (this.coopChatIdx + 1) % chatIds.length;
        this.coopClient?.send({ t: 'chat', id: nextChatId });
        this.resumeGame();
        this.showNotice(`[Bạn -> Phòng ${this.coopClient?.code}]: ${QUICK_CHATS[nextChatId]}`);
      });
      c.add(chatBtn);
    }
    // eye-fix2: bố cục lại ngay (container scale 1/zoom + vị trí tl) để
    // lớp tối phủ kín màn hình và chữ/nút nằm đúng giữa ở mọi zoom.
    this.layoutDimOverlays();
    this.input.keyboard?.once('keydown-Q', () => {
      if (this.paused) this.quitToMenu();
    });
  }

  private resumeGame(): void {
    this.paused = false;
    if (this.pausePanel) {
      this.pausePanel.destroy();
      this.pausePanel = null;
    }
  }

  /** Save the run and go back to the main menu. */
  private quitToMenu(): void {
    this.saveGame();
    this.sfx.stopAllLoops();
    this.coopClient?.disconnect();
    this.coopClient = null;
    this.registry.remove('zoneMapOverride');
    this.registry.remove('zoneTransfer');
    this.resumeGame();
    this.scene.start('MenuScene');
  }

  // --- GĐ7: skills / panic --------------------------------------------
  /** Add XP to a skill (Fast/Slow Learner applied). On level-up: notice,
   * refresh the open skills panel, and re-derive carry capacity
   * (Strength adds +1 kg per level).
   * GĐ13: a read skill book multiplies XP x3 while the player's level
   * fits the volume's range (bookXpMultiplier — 1 otherwise). The
   * multiplier is read from the level BEFORE the gain (the level the
   * XP is earned at); a level-up inside one gain does not re-check. */
  private gainSkillXp(id: SkillId, amount: number, skipBook = false): void {
    const lv = skillLevel(this.character.skills, id);
    // GĐ62: skipBook — a magazine's flat XP is NOT multiplied by the
    // book ×3 (see press.ts); everything else keeps the book multiplier.
    const bookMult = skipBook ? 1 : bookXpMultiplier(this.booksRead, id, lv);
    const gained = gainXp(this.character.skills, id, amount, this.character.effects.xpMult * bookMult);
    if (gained > 0) {
      const lv = this.character.skills[id].level;
      this.showNotice(`${SKILL_NAME[id]} lên cấp ${lv}!`);
      if (id === 'strength') {
        this.inventory.baseCapacity = carryCapacity(
          // GĐ51: carry follows the EFFECTIVE Strength (weight penalty)
          effectiveLevelWithWeight(lv, 'strength', this.weight.kg),
          this.character.effects.has('strong'),
          this.character.effects.has('weak'),
        );
      }
      if (this.skillsOpen) this.buildSkillsPanel();
    }
  }

  /** Spike panic (Hemophobic: blood / wound treatment). */
  private addPanic(n: number): void {
    this.panic = Math.min(100, this.panic + n);
  }

  /** Panic (Zomboid): a chasing zombie within 10m raises it — Brave
   * halves the rise, Cowardly raises it 1.5x; it decays when safe.
   * Sleeping players do not panic. */
  private tickPanic(dt: number): void {
    if (this.sleeping || this.gameOver) return;
    let near = false;
    for (const z of this.zombies) {
      if (z.state !== 'chase') continue;
      if (Math.hypot(z.x - this.player.x, z.y - this.player.y) <= PANIC.range) {
        near = true;
        break;
      }
    }
    if (near) {
      // GĐ63: beta blockers cut NEW panic gain (B42: −30% per dose,
      // stacking to 4 doses — see meds.ts).
      this.panic = Math.min(
        100,
        this.panic +
          PANIC.risePerSec *
            this.character.effects.panicRiseMult *
            betaPanicGainMult(this.meds, this.clockMin) *
            dt,
      );
    } else {
      this.panic = Math.max(0, this.panic - PANIC.decayPerSec * dt);
    }
    // GĐ63: beta blockers drain panic while active (B42: −4,050 /
    // game-hour, zomboiddb) — a drug effect, so it applies whether or
    // not a zombie is near. Sleeping ends the effect (cleared in
    // startSleep), and tickPanic never runs while asleep anyway.
    const betaDrain = betaPanicDrainPerMin(this.meds, this.clockMin);
    if (betaDrain > 0) {
      this.panic = Math.max(0, this.panic - betaDrain * SURVIVAL.minPerRealSec * dt);
    }
  }

  // GĐ54: Boredom & Unhappiness tick with the clock (game-minutes).
  // Sleeping never calls this (you cannot get bored in your sleep —
  // like panic, which also skips the sleeping branch). Driving and
  // riding count as moving; standing around indoors builds boredom
  // fastest, a radio left on halves the rise.
  // GĐ55: the same tick also drives Stress (a chasing zombie within
  // 10m — same range as panic, so a zombie hammering on your door
  // counts too — the Knox infection, an infected or bleeding wound)
  // and Discomfort (wet clothes, out-of-band body temperature,
  // carried overload). Both feed unhappiness from level 2.
  private tickMood(dt: number): void {
    if (this.sleeping || this.gameOver) return;
    const gmin = dt * SURVIVAL.minPerRealSec;
    if (gmin <= 0) return;
    let nearChase = false;
    for (const z of this.zombies) {
      if (z.state !== 'chase') continue;
      if (Math.hypot(z.x - this.player.x, z.y - this.player.y) <= PANIC.range) {
        nearChase = true;
        break;
      }
    }
    this.mood = tickMood(this.mood, {
      moving: this.player.moving || !!this.driving || !!this.ridingBike,
      indoors: this.insideBuilding(this.player.x, this.player.y) >= 0,
      radioOn: this.radioOn,
      pain: this.medical.pain,
      nearChase,
      knox: this.medical.knox !== null,
      woundInfected: this.medical.wounds.some((w) => w.infection >= 50),
      bleeding: this.medical.wounds.some((w) => !w.bandaged && w.type !== 'fracture'),
      wetness: this.wetness,
      bodyTemp: this.bodyTemp,
      loadRatio: this.inventory.capacity > 0 ? this.inventory.weight / this.inventory.capacity : 0,
      // GĐ56: nicotine withdrawal (Smoker only — the rate comes from
      // smoking.ts; non-smokers pass 0 and never withdraw)
      withdrawalPerMin: this.character.effects.has('smoker')
        ? withdrawalStressPerMin(this.smoking.lastSmokeMin, this.clockMin)
        : 0,
      // GĐ60: Hemophobic blood fear (the rate comes from blood.ts —
      // 0 below 25 blood; non-Hemophobic characters pass 0 and are
      // never stressed by blood, only dirty)
      bloodFearPerMin: this.character.effects.has('hemophobic')
        ? bloodFearPerMin(this.blood.level)
        : 0,
      // GĐ63: antidepressant unhappiness drain (negative while the
      // drug is active, 0 in its ~2h delay or when inactive — the
      // rate comes from meds.ts)
      antidepPerMin: antidepUnhappinessPerMin(this.meds, this.clockMin),
    }, gmin);
  }

  // --- GĐ3: zombie AI — senses (sight cone + LOS, hearing, smell),
  // noise investigation, hordes that migrate, respawn trickle --------------
  /** Emit a noise event (swing / door slam / gunshot): zombies in range
   * investigate the location. Kept short-lived (5s) and capped. */
  private emitNoise(kind: NoiseKind, x: number, y: number): void {
    this.emitNoiseRadius(x, y, NOISE_RADIUS[kind]);
  }

  /** Emit a noise with an explicit radius — the helicopter's 200m roar
   * is not one of the fixed NoiseKind radii in zombies.ts, but it is
   * the same NoiseEvent shape, so updateZombies investigates it through
   * the existing path (no second attraction system). */
  private emitNoiseRadius(x: number, y: number, radius: number): void {
    this.noises.push({ x, y, radius, t: 5 });
    if (this.noises.length > 12) this.noises.shift();
  }

  // --- GĐ12: helicopter event ---------------------------------------------
  /** Start the pending event: roll the flight (deterministic per run),
   * announce it, and roar immediately (the first noise event). */
  private startHelicopterEvent(): void {
    const params = rollFlightParams(this.runSeed, this.heliNextIndex, this.mapBBox);
    this.heliFlight = createFlight(
      params.entry,
      { x: this.player.x, y: this.player.y },
      this.mapBBox,
      params.circleMin,
      params.dir,
    );
    this.heliNoiseT = 0;
    this.heliNoiseX = this.heliFlight.x;
    this.heliNoiseY = this.heliFlight.y;
    this.emitNoiseRadius(this.heliFlight.x, this.heliFlight.y, HELI.noiseRadius);
    this.broadcast = 'Trực thăng đang bay qua khu vực! Tiếng ồn sẽ thu hút rất nhiều zombie.';
    this.showNotice(this.broadcast);
  }

  /** End the event: silence the rotor, warn the player the area stays
   * hot, and schedule the next event (10-20 days after this one). */
  private endHelicopterEvent(): void {
    this.heliFlight = null;
    this.sfx.setHeliLevel(0);
    this.heliLevel = -1;
    this.showNotice('Trực thăng đã bay đi. Zombie vẫn còn lảng vảng quanh khu vực — cẩn thận.');
    const startDay = Math.floor(this.heliNextMin / 1440) + 1;
    const next = rollEventDay(this.runSeed, this.heliNextIndex + 1, startDay);
    this.heliNextIndex += 1;
    this.heliNextMin = eventStartMin(next.day, next.hour);
    this.heliWarned = false;
  }

  /**
   * Per-frame helicopter tick (game-minutes, so sleeping at 10x also
   * flies the helicopter 10x faster in real time — Zomboid fast-forward):
   * start the pending event when its hour arrives, advance the flight,
   * re-emit the roar along the flight path, and follow the rotor sound.
   */
  private tickHelicopter(dt: number): void {
    const gmin = dt * SURVIVAL.minPerRealSec * (this.sleeping ? SLEEP.timeMult : 1);
    if (gmin <= 0) return;
    // start the pending event when its hour arrives (">=" — a loaded
    // old save whose event hour already passed starts at once)
    if (this.heliFlight === null && this.clockMin >= this.heliNextMin) {
      this.startHelicopterEvent();
    }
    if (this.heliFlight === null) return;
    const f = this.heliFlight;
    const status = updateFlight(f, gmin, this.player.x, this.player.y);
    // rotor: continuous huge noise along the flight path. Re-emit when
    // the helicopter has moved 100m OR 4 real seconds passed (distance
    // keeps the coverage continuous while asleep at 10x, when it moves
    // 300 m/s in real time and a pure timer would leave gaps).
    this.heliNoiseT += dt;
    const moved = Math.hypot(f.x - this.heliNoiseX, f.y - this.heliNoiseY);
    if (this.heliNoiseT >= HELI.noiseReEmitSec || moved >= HELI.noiseReEmitDist) {
      this.heliNoiseT = 0;
      this.heliNoiseX = f.x;
      this.heliNoiseY = f.y;
      this.emitNoiseRadius(f.x, f.y, HELI.noiseRadius);
    }
    // rotor spin (visual) + sound level (distance to the player).
    // Quantised to 0.05 steps so the gain is not re-ramped every frame.
    this.heliRotorAngle += dt * 28;
    const dist = Math.hypot(f.x - this.player.x, f.y - this.player.y);
    const level = Math.round(rotorLevel(dist) * 20) / 20;
    if (level !== this.heliLevel) {
      this.heliLevel = level;
      this.sfx.setHeliLevel(level);
    }
    if (status === 'done') {
      this.endHelicopterEvent();
    }
  }

  /** Buildings whose bbox overlaps the segment's bbox (broad phase). */
  private buildingsNearSegment(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): MapBuilding[] {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    const out: MapBuilding[] = [];
    const seen = new Set<number>();
    const cx0 = Math.floor(minX / CELL);
    const cx1 = Math.floor(maxX / CELL);
    const cy0 = Math.floor(minY / CELL);
    const cy1 = Math.floor(maxY / CELL);
    for (let gx = cx0; gx <= cx1; gx++) {
      for (let gy = cy0; gy <= cy1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) {
          if (seen.has(i)) continue;
          seen.add(i);
          const bb = polyBBox(this.map.buildings[i].poly);
          if (bb.maxX < minX || bb.minX > maxX || bb.maxY < minY || bb.minY > maxY) continue;
          out.push(this.map.buildings[i]);
        }
      }
    }
    return out;
  }

  /**
   * True if the sight line between two points is blocked by a building.
   * Both endpoints inside the SAME building see each other unless an
   * interior divider wall crosses the line (same-room visibility).
   */
  private losBlocked(x1: number, y1: number, x2: number, y2: number): boolean {
    const near = this.buildingsNearSegment(x1, y1, x2, y2);
    if (near.length === 0) return false;
    // both inside the same building: only interior walls can block
    const b1 = this.insideBuilding(x1, y1);
    const b2 = this.insideBuilding(x2, y2);
    if (b1 >= 0 && b1 === b2) {
      const it = this.interiors.get(b1);
      if (it && segmentBlockedByWalls(x1, y1, x2, y2, it.walls)) return true;
      return false;
    }
    return segmentBlockedByPolys(
      x1,
      y1,
      x2,
      y2,
      near.map((b) => b.poly),
    );
  }

  /** True if a world point is inside the camera's current view (+margin). */
  private isPlayerInView(x: number, y: number): boolean {
    const view = this.cameras.main.worldView;
    const s = worldToScreen(x, y, 0);
    const m = 20; // px margin: never spawn just off-screen either
    return s.x >= view.left - m && s.x <= view.right + m && s.y >= view.top - m && s.y <= view.bottom + m;
  }

  /** Respawn trickle: refill toward the population cap, never in view. */
  private respawnZombies(dt: number, night: boolean): void {
    this.respawnT -= dt;
    if (this.respawnT > 0) return;
    this.respawnT = POP.respawnInterval;
    const alive = this.zombies.filter((z) => z.state !== 'dying').length;
    // GĐ10: difficulty — the respawn trickle scales with the population preset
    // eye-fix2: the batch is scaled AFTER the cap check, so on Hard (x1.5)
    // a batch of 1 at alive=cap-1 became 2 and pushed the total over the
    // cap the HUD shows. Clamp so alive never exceeds it.
    // zombie-density: the cap is the difficulty-scaled popCap (Easy 240 /
    // Normal 400 / Hard 600), not the raw POP.cap base value.
    const cap = this.popCap;
    const n = Math.max(
      0,
      Math.min(
        zombieCountScaled(respawnBatch(alive, cap), this.difficulty.zombieCountMult),
        cap - alive,
      ),
    );
    if (n === 0) return;
    const rng = Math.random;
    for (let i = 0; i < n; i++) {
      // candidates: rings around the horde centres (they migrate in from
      // the neighbourhood) + a few random road points as a fallback
      const cands: { x: number; y: number }[] = [];
      const shuffled = [...this.hordes].sort(() => rng() - 0.5);
      for (const h of shuffled.slice(0, 3)) {
        for (let t = 0; t < 4; t++) {
          const a = rng() * Math.PI * 2;
          const r = POP.hordeRadius + 5 + rng() * 25;
          const x = h.cx + Math.cos(a) * r;
          const y = h.cy + Math.sin(a) * r;
          if (!this.isBlocked(x, y) && this.insideBuilding(x, y) < 0) cands.push({ x, y });
        }
      }
      for (let t = 0; t < 4; t++) {
        const p = this.roadPoint(rng);
        if (p) cands.push(p);
      }
      const p = pickRespawnPoint(rng, cands, this.player.x, this.player.y, (x, y) =>
        this.isPlayerInView(x, y),
      );
      if (!p) continue; // player can see everything nearby: try next tick
      if (isInsideColonySafeZone(this.colony, p.x, p.y)) continue;
      // the respawned zombie joins the nearest horde (or stays scattered)
      let hi = -1;
      let best = Infinity;
      this.hordes.forEach((h, idx) => {
        const d = Math.hypot(h.cx - p.x, h.cy - p.y);
        if (d < best) {
          best = d;
          hi = idx;
        }
      });
      if (best > 120) hi = -1;
      this.zombies.push(this.makeZombie(p.x, p.y, hi, rng, night));
    }
  }

  /** Switch a zombie to investigate a point (noise / last seen spot),
   * resetting all the timers that belong to the new target. */
  private startInvestigate(z: Zombie, x: number, y: number): void {
    z.state = 'investigate';
    z.invX = x;
    z.invY = y;
    z.invT = 0;
    z.loseT = 0;
    z.stuck = 0;
    z.stuckX = z.x;
    z.stuckY = z.y;
    z.stuckT = 0;
  }

  /**
   * GĐ4: the closed door a chasing zombie is banging on, if any. The
   * zombie must be within 1.6m of the door and on the opposite side of
   * this building's walls from the player (a zombie on the same side
   * just chases — there is no wall between them).
   */
  private doorAttackFor(z: Zombie): { bIdx: number; door: DoorInfo } | null {
    const pIn = this.insideBuilding(this.player.x, this.player.y);
    const cx = Math.floor(z.x / CELL);
    const cy = Math.floor(z.y / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const bIdx of list) {
          if (this.isDoorOpen(bIdx) || this.isDoorBroken(bIdx)) continue;
          const door = this.getDoor(bIdx);
          if (Math.hypot(door.mid.x - z.x, door.mid.y - z.y) > 1.6) continue;
          const zIn = this.insideBuilding(z.x, z.y);
          if ((zIn === bIdx) === (pIn === bIdx)) continue;
          return { bIdx, door };
        }
      }
    }
    return null;
  }

  /** GĐ4: a zombie smashes a door: steel plates absorb the hits first,
   * then planks, then the door. */
  private attackDoor(bIdx: number, dmg: number): void {
    const s = this.barricadeOf(bIdx);
    // GĐ7: planks are tougher with Carpentry (30 + 3/level)
    // GĐ14: plates are tougher with Metalworking (60 + 6/level)
    const r = applyDoorDamage(
      s,
      dmg,
      plankHpForLevel(skillLevel(this.character.skills, 'carpentry')),
      metalPlateHpForLevel(skillLevel(this.character.skills, 'metalworking')),
    );
    const door = this.getDoor(bIdx);
    this.emitNoise('break', door.mid.x, door.mid.y);
    const dPlayer = Math.hypot(door.mid.x - this.player.x, door.mid.y - this.player.y);
    if (r.metalBroken) {
      if (dPlayer < 25) {
        this.showNotice(s.metal > 0 ? 'Zombie phá vỡ một tấm thép chắn!' : 'Zombie phá hết thép chắn cửa!');
      }
      if (this.sleeping && dPlayer < 15) this.wakeUp('Tiếng phá cửa đánh thức bạn!');
    }
    if (r.plankBroken) {
      if (dPlayer < 25) {
        this.showNotice(s.planks > 0 ? 'Zombie phá vỡ một tấm ván chắn!' : 'Zombie phá hết ván chắn cửa!');
      }
      if (this.sleeping && dPlayer < 15) this.wakeUp('Tiếng phá cửa đánh thức bạn!');
    }
    if (r.doorBroken) {
      if (dPlayer < 25) this.showNotice('Cửa đã bị phá vỡ!');
      if (this.sleeping && dPlayer < 15) this.wakeUp('Tiếng phá cửa đánh thức bạn!');
    }
  }

  private updateZombies(dt: number): void {
    // GĐ74: rabbits tick here too — updateZombies runs in all three
    // update branches (walking / driving / sleeping), so a rabbit
    // flees a passing car just as it flees a walking player.
    // GĐ75: deer tick here as well (same three branches).
    // GĐ78: fawns tick here as well (same three branches).
    this.updateRabbits(dt);
    this.updateDeer(dt);
    this.updateFawns(dt);
    // GĐ76: blood-trail drops dry away after 30 game-minutes — the
    // sweep runs here (all three update branches) so the ground
    // stays clean even while driving or sleeping.
    this.bloodTrail = sweepBloodTrail(this.bloodTrail, this.clockMin);
    const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
    // GĐ8: seasonal night (winter nights start at 17:00) + weather —
    // rain/fog cut zombie sight, rain muffles footsteps
    const { sunrise, sunset } = SEASON_PARAMS[this.currentSeason()];
    const night = isNight(hour, sunrise, sunset);
    const weather = this.currentWeather();
    const weatherVisMult = WEATHER[weather].visMult;
    const weatherHearMult = WEATHER[weather].hearMult;
    const px = this.player.x;
    const py = this.player.y;

    // GĐ3: respawn trickle first (before iterating the array)
    this.respawnZombies(dt, night);

    // GĐ3: noise events expire
    for (const n of this.noises) n.t -= dt;
    this.noises = this.noises.filter((n) => n.t > 0);

    // GĐ14: molotov pools burn down + damage whatever stands in them;
    // burning corpses finish and vanish
    this.tickFirePools(dt);

    // GĐ3: horde migration — centres drift toward their target; on
    // arrival (or timer expiry) pick a new nearby busy target
    for (const h of this.hordes) {
      h.retarget -= dt;
      const arrived = Math.hypot(h.tx - h.cx, h.ty - h.cy) < 2;
      if (h.retarget <= 0 || arrived) {
        const t = nextHordeTarget(Math.random, h.cx, h.cy, this.hordeCandidates);
        // don't migrate into a wall or a lake: retry a few times, else stay
        let ok = false;
        for (let tries = 0; tries < 3 && !ok; tries++) {
          const cand =
            tries === 0
              ? t
              : nextHordeTarget(Math.random, h.cx, h.cy, this.hordeCandidates);
          if (!this.isBlocked(cand.x, cand.y) && this.insideBuilding(cand.x, cand.y) < 0) {
            h.tx = cand.x;
            h.ty = cand.y;
            ok = true;
          }
        }
        h.retarget = POP.migrateMin + Math.random() * (POP.migrateMax - POP.migrateMin);
      }
      const moved = driftTowards(h.cx, h.cy, h.tx, h.ty, POP.migrateSpeed, dt);
      h.cx = moved.x;
      h.cy = moved.y;
    }

    // GĐ7: sneaking shrinks sight/hearing; Lightfooted quiets footsteps.
    // The pure sense functions take fixed radii, so the scene passes an
    // "effective distance" (d / mult): d < r*mult  <=>  d/mult < r.
    const sneakMult = sneakDetectionMult(
      this.sneaking,
      skillLevel(this.character.skills, 'sneaking'),
    );
    const hearMult = lightfootedHearMult(skillLevel(this.character.skills, 'lightfooted'));
    let minZombieDist = Infinity;

    for (const z of this.zombies) {
      if (z.state === 'dying') {
        z.deathT += dt;
        continue;
      }
      if (z.attackCd > 0) z.attackCd -= dt;
      if (z.losT > 0) z.losT -= dt;
      if (z.carHitCd > 0) z.carHitCd -= dt; // GĐ9: run-over cooldown
      const stats = ZOMBIE_TYPES[z.type];
      const dx = px - z.x;
      const dy = py - z.y;
      const d = Math.hypot(dx, dy);
      if (d < minZombieDist) minZombieDist = d;
      const sight = sightRangeOf(z.type, night);

      // --- senses: smell and hearing are NOT blocked by walls (Zomboid);
      // sight needs the cone AND a clear line (LOS cached 0.25s).
      let perceived = false;
      if (!isEntityVisibleOnFloor(0, this.playerFloor)) {
        // GĐ17: ground-floor zombies cannot directly reach or spot a player safe upstairs
        perceived = false;
      } else if (canSmell(z.type, d, this.bleeding)) {
        perceived = true;
      } else if (canHear(z.type, d / (sneakMult * hearMult * weatherHearMult * this.character.effects.moveNoiseMult), this.player.moving, this.player.running)) {
        perceived = true;
      } else if (d / (sneakMult * weatherVisMult) < sight) {
        const inCone = inSightCone(dx, dy, z.faceX, z.faceY, z.type);
        if (inCone || d / (sneakMult * weatherVisMult) < stats.rearSight) {
          if (z.losT <= 0) {
            z.los = this.losBlocked(z.x, z.y, px, py);
            z.losT = POP.losCacheTime;
          }
          if (canSee(z.type, night, d / (sneakMult * weatherVisMult), inCone, z.los)) perceived = true;
        }
      }
      if (perceived) {
        z.lastSeenX = px;
        z.lastSeenY = py;
        // GĐ40: Screamer emits an 80m alarm shriek pulling nearby zombies if not eliminated quickly
        if (this.zombieSpecials.get(z) === 'screamer') {
          const cd = (this.screamerCd.get(z) ?? 0) - dt;
          if (cd <= 0) {
            this.screamerCd.set(z, 14);
            this.emitNoiseRadius(z.x, z.y, SPECIAL_INFECTED_DEFS.screamer.screamRadiusM);
            this.showNotice('Zombie Gào Thét rú vang — kéo bầy bán kính 80m lao tới!');
          } else {
            this.screamerCd.set(z, cd);
          }
        }
        z.loseT = 0;
        if (z.state !== 'chase') {
          z.state = 'chase';
          z.stuck = 0;
          z.stuckX = z.x;
          z.stuckY = z.y;
          z.stuckT = 0;
        }
      } else if (z.state === 'chase') {
        // lost the player: keep hunting the last seen spot for a while
        z.loseT += dt;
        if (z.loseT > POP.loseSightAfter) {
          this.startInvestigate(z, z.lastSeenX, z.lastSeenY);
        }
      } else if (z.state !== 'investigate') {
        // wandering zombie hears a noise: go look at it
        for (const n of this.noises) {
          if (Math.hypot(n.x - z.x, n.y - z.y) < n.radius) {
            this.startInvestigate(z, n.x, n.y);
            break;
          }
        }
      } else {
        // already investigating: a closer noise re-targets it
        for (const n of this.noises) {
          const nd = Math.hypot(n.x - z.x, n.y - z.y);
          const cur = Math.hypot(z.invX - z.x, z.invY - z.y);
          if (nd < n.radius && nd < cur) {
            this.startInvestigate(z, n.x, n.y);
            break;
          }
        }
      }

      // --- movement ---
      let mx = 0;
      let my = 0;
      let speed = 0;
      // GĐ29: knocked-down zombies lie on the ground and cannot move or bite until recovering
      const downLeft = this.zombieDownT.get(z) ?? 0;
      if (downLeft > 0) {
        this.zombieDownT.set(z, Math.max(0, downLeft - dt));
        continue;
      }
      // GĐ4: a chasing zombie next to a closed door bangs on it (planks
      // first, then the door) instead of standing stuck at the wall
      let attackingDoor = false;
      if (z.state === 'chase') {
        const doorHit = this.doorAttackFor(z);
        if (doorHit && z.attackCd <= 0) {
          z.attackCd = stats.attackCooldown;
          this.attackDoor(doorHit.bIdx, stats.attackDamage);
          attackingDoor = true;
          // face the door while banging on it
          const ddx = doorHit.door.mid.x - z.x;
          const ddy = doorHit.door.mid.y - z.y;
          const dd = Math.hypot(ddx, ddy) || 1;
          z.faceX = ddx / dd;
          z.faceY = ddy / dd;
        } else if (!doorHit && z.attackCd <= 0 && this.currentBuilding >= 0) {
          // GĐ29: zombies chasing a player indoors bang & smash building windows
          const wins = this.getWindows(this.currentBuilding);
          for (const wn of wins) {
            if (Math.hypot(wn.mid.x - z.x, wn.mid.y - z.y) < 1.55) {
              const wst = this.getWindowState(this.currentBuilding, wn.winIdx);
              if (wst.planks > 0 || wst.glass === 'closed') {
                z.attackCd = stats.attackCooldown;
                const wr = zombieAttackWindow(wst, stats.attackDamage);
                if (wr.action === 'smashed_glass') {
                  spawnGlassBurst(this.vfxParticles, wn.mid.x, wn.mid.y, 7, this.gfxPreset.particlesMax);
                  this.showNotice('Zombie vừa đập vỡ kính cửa sổ!');
                }
                this.emitNoiseRadius(wn.mid.x, wn.mid.y, wr.noiseM);
                attackingDoor = true;
              }
              break;
            }
          }
        }
        // attack when close enough (per-type damage / cooldown / range)
        // GĐ6: a hit also rolls a wound (scratch / laceration / bite)
        // GĐ9: while the player drives, the zombie bites the CAR — the
        // range is measured to the car's footprint, not its centre (a
        // zombie at the front bumper is 2.4m from the centre but can
        // still reach the car)
        if (!attackingDoor && z.attackCd <= 0) {
          if (this.driving) {
            const dc = distToCarRect(z.x, z.y, this.driving);
            if (dc < stats.attackRange) {
              z.attackCd = stats.attackCooldown;
              // GĐ10: difficulty — bite damage on the car scales too.
              // GĐ72: the hit goes to the window first (see
              // zombieAttackDrivenCar) — through a smashed window the
              // zombie bites the player, not the car.
              this.zombieAttackDrivenCar(z, stats.attackDamage * this.difficulty.zombieDamageMult);
            }
          } else if (d < stats.attackRange) {
            z.attackCd = stats.attackCooldown;
            // GĐ10: difficulty — bite damage scales with the preset
            this.zombieHit(z, stats.attackDamage * this.difficulty.zombieDamageMult);
            // GĐ19: zombies grabbing a slow two-wheeler can knock the rider off
            if (this.ridingBike) {
              const grab = checkTwoWheelFall(this.ridingBike.speed, 'zombie_grab', () => Math.random());
              if (grab.fell) {
                this.ridingBike.speed = 0;
                this.ridingBike = null;
                this.showNotice('Bị zombie kéo ngã khỏi xe!');
              }
            }
          }
        }
        speed = attackingDoor ? 0 : z.chase * (night ? SURVIVAL.zombieNightSpeedMult : 1);
        mx = dx / (d || 1);
        my = dy / (d || 1);
      } else if (z.state === 'investigate') {
        const ix = z.invX - z.x;
        const iy = z.invY - z.y;
        const id = Math.hypot(ix, iy);
        if (id > POP.investigateArrive) {
          // walk to the noise / last-seen spot
          speed = z.walk * (night ? SURVIVAL.zombieNightSpeedMult : 1);
          mx = ix / id;
          my = iy / id;
        } else {
          // arrived: stand and look around, then give up and wander
          z.invT += dt;
          const look = z.phase + z.invT * 0.8;
          z.faceX = Math.cos(look);
          z.faceY = Math.sin(look);
          if (z.invT > POP.investigateLook) {
            z.state = 'wander';
            z.retarget = 0;
          }
        }
      } else {
        // wander: horde members stay near their (migrating) centre,
        // scattered zombies drift to random nearby points (GĐ1)
        z.retarget -= dt;
        if (z.retarget <= 0) {
          const h = z.horde >= 0 ? this.hordes[z.horde] : null;
          if (h) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * h.radius;
            z.targetX = h.cx + Math.cos(a) * r;
            z.targetY = h.cy + Math.sin(a) * r;
          } else {
            const a = Math.random() * Math.PI * 2;
            const r = 8 + Math.random() * 20;
            z.targetX = z.x + Math.cos(a) * r;
            z.targetY = z.y + Math.sin(a) * r;
          }
          z.retarget = 3 + Math.random() * 4;
        }
        const tx = z.targetX - z.x;
        const ty = z.targetY - z.y;
        const td = Math.hypot(tx, ty);
        if (td > 1) {
          speed = z.walk * (night ? SURVIVAL.zombieNightSpeedMult : 1);
          mx = tx / td;
          my = ty / td;
        }
      }

      if (speed > 0) {
        z.phase += dt * (z.state === 'chase' ? 7 : 4);
        z.faceX = mx;
        z.faceY = my;
        const step = speed * dt;
        // eye-fix3: same substepping as the player — a runner at very
        // low FPS could otherwise jump the wall band too.
        const [zx, zy] = moveAxisSeparated(z.x, z.y, mx, my, step,
          (x, y) => this.isBlocked(x, y));
        z.x = zx;
        z.y = zy;
        z.x = Phaser.Math.Clamp(z.x, this.mapBBox.minX, this.mapBBox.maxX);
        z.y = Phaser.Math.Clamp(z.y, this.mapBBox.minY, this.mapBBox.maxY);
        // anti-stuck (chase + investigate): measure ACTUAL displacement
        // over 0.5s windows. A zombie outrun by the player still moves
        // (no false trigger); a zombie pressed against a wall does not.
        // (A crawler moves 0.45 m/s = 0.22m per window, so the 0.1m
        // threshold never trips on a slow-but-moving zombie.)
        // Chase -> investigate the last seen spot; investigate -> give
        // up and wander (the target is unreachable, e.g. inside a house).
        if (z.state === 'chase' || z.state === 'investigate') {
          z.stuckT += dt;
          if (z.stuckT >= 0.5) {
            const moved = Math.hypot(z.x - z.stuckX, z.y - z.stuckY);
            if (moved < 0.1) z.stuck += 0.5;
            else z.stuck = 0;
            z.stuckX = z.x;
            z.stuckY = z.y;
            z.stuckT = 0;
          }
          // never give up while in biting range (it is attacking, not stuck)
          // GĐ9: while driving, the biting range is to the car's body
          const biteDist = this.driving ? distToCarRect(z.x, z.y, this.driving) : d;
          if (z.stuck > 1.5 && z.state === 'chase' && biteDist >= stats.attackRange) {
            this.startInvestigate(z, z.lastSeenX, z.lastSeenY);
          } else if (z.stuck > 6 && z.state === 'investigate') {
            z.state = 'wander';
            z.retarget = 0;
            z.stuck = 0;
          }
        }
      }
    }

    // GĐ7: walking (not running, not sneaking) near zombies trains
    // Lightfooted; a chasing zombie up close raises panic (it decays
    // when safe — the panic weakens melee damage, see attack()).
    if (!this.sleeping && this.player.moving && !this.player.running && !this.sneaking) {
      if (minZombieDist < SKILL_XP.lightfootedRange) {
        this.gainSkillXp('lightfooted', dt * SKILL_XP.lightfootedPerSec);
      }
    }
    this.tickPanic(dt);

    // separation: zombies shove each other apart so they don't stack
    const alive = this.zombies.filter((z) => z.state !== 'dying');
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i];
        const b = alive[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < 1.0 && d > 0.001) {
          const push = (1.0 - d) * 0.5;
          const ux = dx / d;
          const uy = dy / d;
          if (!this.isBlocked(a.x - ux * push, a.y - uy * push)) {
            a.x -= ux * push;
            a.y -= uy * push;
          }
          if (!this.isBlocked(b.x + ux * push, b.y + uy * push)) {
            b.x += ux * push;
            b.y += uy * push;
          }
        }
      }
    }
    // drop finished corpses
    this.zombies = this.zombies.filter(
      (z) => z.state !== 'dying' || z.deathT < SURVIVAL.zombieDeathFade,
    );
    // GĐ13: corpses rot (12 game-hours) / cap — the sweep also closes
    // the loot panel when the open corpse rots away
    this.applyCorpseSweep();
    // GĐ32–GĐ33: tick Hanoi 1993 NPC survivors & Escape from Hanoi extraction defense
    this.updateNpcs(dt);
    this.tickExtraction(dt);
  }

  private updatePickups(): void {
    // GĐ2: road pickups go straight into the inventory (weight-checked);
    // if the bag is full the item stays on the ground.
    for (const p of this.pickups) {
      if (p.taken) continue;
      const d = Math.hypot(p.x - this.player.x, p.y - this.player.y);
      if (d < SURVIVAL.pickupRadius) {
        const inst = makeItem(p.defId, this.clockMin);
        if (this.inventory.add(inst)) {
          p.taken = true;
        } else if (this.noticeT <= 0) {
          this.showNotice('Túi đã đầy — không nhặt được');
        }
      }
    }
    // GĐ2: dropped items are picked up with E (see updateInteract);
    // nothing to do here for them.
  }

  // --- GĐ2: interaction (E) --------------------------------------------------
  /** Recompute the building the player is inside + the nearest E-target. */
  private updateInteract(): void {
    const bIdx = this.insideBuilding(this.player.x, this.player.y);
    if (bIdx !== this.currentBuilding) {
      this.currentBuilding = bIdx;
      if (bIdx >= 0) this.getInterior(bIdx); // generate on first entry
    }
    // GĐ4: context targets are recomputed every frame
    this.nearestDismantle = null;
    this.nearestBarricade = null;
    this.nearestWindow = null;
    if (this.currentBuilding < 0 && this.playerFloor > 0) this.playerFloor = 0;
    const px = this.player.x;
    const py = this.player.y;
    let best: Interactable | null = null;
    // fix-interact-loot (A4): giữ lại TOÀN BỘ ứng viên (không chỉ mục
    // gần nhất) để menu chuột phải liệt kê hết + cảm ứng hiện 2–3 pill.
    // Thứ tự ưu tiên của E không đổi: best vẫn là dist nhỏ nhất.
    const all: Interactable[] = [];
    const consider = (c: Interactable): void => {
      // FLOAT PROMPT (menu fix): cùng 1 mục tiêu (cùng khóa ổn định)
      // chỉ gom 1 lần. buildGrids() đưa mỗi nhà vào MỌI cell mà bbox
      // của nó phủ lên, nên nhà nào phủ 2 cell trong vùng 3×3 quanh
      // người chơi thì cửa/cửa sổ của nó bị gom 2 lần với cùng dist —
      // menu chuột phải hiện "Mở cửa" ×2 (kiểm mắt 13:26). Cùng 1 vị
      // trí + cùng defId (2 món giống hệt rơi chồng lên nhau) cũng chỉ
      // gom 1 lần — nhặt xong món thứ nhất thì món thứ hai hiện ra ở
      // lần quét sau.
      if (all.some((x) => this.interactKey(x) === this.interactKey(c))) return;
      all.push(c);
      if (!best || c.dist < best.dist) best = c;
    };
    // doors of nearby buildings (within DOOR_REACH of the door opening —
    // eye-fix4: measured to the opening segment, not the midpoint, because
    // in isometric view a player visually "at the door" is 2-3.8m from
    // the midpoint in world units)
    const cx = Math.floor(px / CELL);
    const cy = Math.floor(py / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) {
          const door = this.getDoor(i);
          const d = distToDoorOpening(px, py, door);
          if (d < DOOR_REACH) {
            consider({
              kind: 'door',
              label: this.isDoorBroken(i)
                ? 'Cửa đã hỏng'
                : this.doorPlanks(i) > 0
                  ? `Cửa đã chắn (${this.doorPlanks(i)} ván — N: gỡ)`
                  : this.isDoorOpen(i)
                    ? 'Đóng cửa'
                    : 'Mở cửa',
              dist: d,
              building: i,
            });
          }
          // GĐ17: windows on nearby buildings
          const wins = this.getWindows(i);
          for (const w of wins) {
            const wd2 = distToWindowOpening(px, py, w);
            if (wd2 < WINDOW_REACH) {
              if (!this.nearestWindow || wd2 < this.nearestWindow.dist) {
                this.nearestWindow = { bIdx: i, winIdx: w.winIdx, win: w, dist: wd2 };
              }
              const wst = this.getWindowState(i, w.winIdx);
              const label =
                wst.planks > 0
                  ? `Cửa sổ đã chắn (${wst.planks} ván — N: gỡ)`
                  : wst.glass === 'closed'
                    ? wst.locked && this.currentBuilding !== i
                      ? 'Cửa sổ bị chốt (F: đập kính)'
                      : 'Mở cửa sổ'
                    : wst.glass === 'smashed'
                      ? 'Trèo cửa sổ kính vỡ! (F: dọn kính)'
                      : this.playerFloor >= 1 && countOfDef(this.inventory, 'sheet_rope') > 0
                        ? 'Buộc dây vải thoát hiểm / Trèo'
                        : 'Trèo qua cửa sổ';
              consider({ kind: 'window', label, dist: wd2 + 0.15, building: i, winIdx: w.winIdx });
            }
          }
        }
      }
    }
    // GĐ17: stairwell inside multi-story building
    if (this.currentBuilding >= 0) {
      const stair = this.getStairwell(this.currentBuilding);
      if (stair && nearStairwell(px, py, stair)) {
        const nextF = nextFloorAfterStairs(this.playerFloor, stair.maxFloors);
        consider({
          kind: 'stairs',
          label: `Cầu thang: Tầng ${this.playerFloor + 1} → Tầng ${nextF + 1}`,
          dist: Math.hypot(stair.x - px, stair.y - py),
          building: this.currentBuilding,
        });
      }
    }
    // GĐ17: hanging sheet ropes
    for (const rp of this.sheetRopes) {
      const dir = canClimbSheetRope(px, py, this.playerFloor, rp);
      if (dir) {
        const rx = dir === 'up' ? rp.groundX : rp.topX;
        const ry = dir === 'up' ? rp.groundY : rp.topY;
        consider({
          kind: 'rope',
          label: dir === 'up' ? `Leo dây vải lên tầng ${rp.topFloor + 1}` : 'Tụt dây vải xuống đất',
          dist: Math.hypot(rx - px, ry - py),
          ropeKey: rp.key,
        });
      }
    }
    // GĐ19: nearby Hanoi two-wheelers
    for (let bi = 0; bi < this.bikes.length; bi++) {
      const bk = this.bikes[bi];
      const bd = Math.hypot(bk.x - px, bk.y - py);
      if (bd < 2.2) {
        consider({
          kind: 'bike',
          label: `Lên ${BIKE_TYPES[bk.type].name}`,
          dist: bd,
          bike: bi,
        });
      }
    }
    // GĐ32: friendly Hanoi 1993 NPCs within talk/barter reach
    for (const npc of this.npcs) {
      if (npc.hp <= 0 || npc.hostile) continue;
      const nd = Math.hypot(npc.x - px, npc.y - py);
      if (nd < 2.8) {
        consider({
          kind: 'npc',
          label: `Nói chuyện / Đổi đồ: ${npc.name} (${NPC_ROLE_LABEL[npc.role]})`,
          dist: nd,
          npcId: npc.id,
        });
      }
    }
    // GĐ33: Extraction Radio Station interaction (stages repair_radio / call_heli)
    if (this.extraction && (this.extraction.stage === 'repair_radio' || this.extraction.stage === 'call_heli')) {
      const rd = Math.hypot(this.extraction.radioX - px, this.extraction.radioY - py);
      if (rd < 4.5) {
        consider({
          kind: 'radio_station',
          label:
            this.extraction.stage === 'repair_radio'
              ? `Sửa đài phát thanh (${this.extraction.radioName})`
              : `Phát tín hiệu gọi trực thăng cứu hộ!`,
          dist: rd,
        });
      }
    }
    // GĐ35: Highway portal to neighbouring Hanoi zone
    const nearPortal = portalAt(this.zonePortals, px, py, 10);
    if (nearPortal && !this.zoneTravelling) {
      consider({
        kind: 'zone_portal',
        label: `${nearPortal.label} (chuyển quận)`,
        dist: Math.hypot(nearPortal.x - px, nearPortal.y - py),
        portalTo: nearPortal.to,
      });
    }
    // GĐ39: 1972 Wartime B52 Shelter / Underground Sewer Hatch / Bio-Lab Vault
    const nearBunk = nearestBunker(this.bunkers, px, py, 3.6);
    if (nearBunk) {
      const bLabel =
        nearBunk.kind === 'sewer_hatch'
          ? `Xuống ${nearBunk.name}`
          : nearBunk.kind === 'biolab_vault'
            ? nearBunk.looted
              ? `${nearBunk.name} (đã lấy Huyết thanh)`
              : `Mở ${nearBunk.name} (Huyết thanh Knox)`
            : `Vào ${nearBunk.name} (trú bão / nghỉ ngơi)`;
      consider({
        kind: 'wartime_bunker',
        label: bLabel,
        dist: Math.hypot(nearBunk.x - px, nearBunk.y - py),
        bunkerId: nearBunk.id,
      });
    }
    // GĐ36: Bandage / heal a wounded Co-op teammate within 3.6m reach
    if (
      this.coopClient &&
      this.coopClient.state === 'open' &&
      (countOfDef(this.inventory, 'bandage') > 0 || countOfDef(this.inventory, 'first_aid') > 0)
    ) {
      for (const peer of this.coopClient.others()) {
        if (peer.hp >= 98) continue;
        const pd = Math.hypot(peer.x - px, peer.y - py);
        if (pd <= 3.6) {
          consider({
            kind: 'coop_heal',
            label: `Băng bó đồng đội: ${peer.name} (${peer.hp} Máu)`,
            dist: pd,
            coopTargetId: peer.id,
          });
        }
      }
    }
    // containers + beds in the building the player is inside (within 2m)
    if (this.currentBuilding >= 0) {
      const it = this.getInterior(this.currentBuilding);
      for (const f of it.furniture) {
        const d = Math.hypot(f.x - px, f.y - py);
        if (f.container && d < 2) {
          consider({
            kind: 'container',
            label: `Lục ${CONTAINER_NAME[f.container]}`,
            dist: d,
            building: this.currentBuilding,
            furn: f.id,
          });
        }
        // GĐ4: beds are for sleeping (E)
        if (f.kind === 'bed' && d < 2) {
          consider({
            kind: 'bed',
            label: 'Ngủ (giường)',
            dist: d,
            building: this.currentBuilding,
            furn: f.id,
          });
        }
        // GĐ5: stoves are for cooking (E opens the cook panel)
        if (f.kind === 'stove' && d < 2) {
          consider({
            kind: 'stove',
            label: 'Nấu ăn (bếp)',
            dist: d,
            building: this.currentBuilding,
            furn: f.id,
          });
        }
        // GĐ8: sink (tap water) + TV (Life and Living shows)
        if (f.kind === 'sink' && d < 2) {
          consider({
            kind: 'sink',
            label: this.isWaterOnNow() ? 'Uống nước vòi' : 'Vòi nước đã cạn (mất nước)',
            dist: d,
            building: this.currentBuilding,
            furn: f.id,
          });
          // GĐ60: wash blood off at the tap — only when bloody, and
          // it wins over drinking (dist −0.5): a bloody player at a
          // sink means to wash; drinking is still one more E press
          // away (bottled water works too).
          if (this.blood.level > 0) {
            consider({
              kind: 'wash',
              label: this.isWaterOnNow() ? 'Rửa máu (vòi nước)' : 'Rửa máu (vòi nước đã cạn)',
              dist: d - 0.5,
              building: this.currentBuilding,
              furn: f.id,
              washSource: 'sink',
            });
          }
        }
        if (f.kind === 'tv' && d < 2) {
          const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
          const show = tvShowAt(hour);
          // GĐ45: no show on — offer the first unwatched tape in the
          // inventory instead (the tape plays on any powered TV).
          const tape = !show
            ? firstUnwatchedVhs(
                this.inventory.items.map((it) => it.defId),
                this.vhsWatched,
                (skill) => skillLevel(this.character.skills, skill) < VHS_MAX_LEVEL,
              )
            : null;
          consider({
            kind: 'tv',
            label: show ? `Xem ti vi: ${show.name}` : tape ? `Xem ${tape.title}` : 'Ti vi (không có chương trình)',
            dist: d,
            building: this.currentBuilding,
            furn: f.id,
          });
        }
        // GĐ4: dismantling (F) — nearest dismantlable piece in reach
        if (d < 2 && DISMANTLE_PLANKS[f.kind] !== null) {
          if (!this.nearestDismantle || d < this.nearestDismantle.dist) {
            this.nearestDismantle = {
              bIdx: this.currentBuilding,
              furnId: f.id,
              label: `Phá ${FURNITURE_NAME[f.kind]}`,
              dist: d,
            };
          }
        }
      }
    }
    // GĐ4: built crates (within 2m) open with E
    this.built.forEach((b, bi) => {
      if (b.kind !== 'crate') return;
      const d = Math.hypot(b.x - px, b.y - py);
      if (d < 2) {
        consider({ kind: 'crate', label: 'Mở thùng gỗ', dist: d, crate: bi });
      }
    });
    // GĐ8: rain collectors (within 2m) — take a bottle or fill the can
    this.built.forEach((b, bi) => {
      if (b.kind !== 'collector') return;
      const d = Math.hypot(b.x - px, b.y - py);
      if (d >= 2) return;
      const water = b.water ?? 0;
      const can = this.nearestCan();
      if (water <= 0) {
        consider({ kind: 'collector', label: 'Thùng hứng nước mưa (trống)', dist: d, collector: bi });
      } else if (can && (can.water ?? 0) < (itemDef(can).waterCap ?? 0)) {
        consider({ kind: 'collector', label: 'Đổ đầy bình tưới (thùng mưa)', dist: d, collector: bi });
      } else {
        consider({ kind: 'collector', label: `Lấy nước mưa (chai) — còn ${Math.floor(water)}`, dist: d, collector: bi });
      }
      // GĐ60: wash blood off with rain-barrel water (1 unit per wash)
      // — only when bloody, and it wins over taking a bottle (dist
      // −0.5), same priority rule as the sink wash above.
      if (water > 0 && this.blood.level > 0) {
        consider({ kind: 'wash', label: 'Rửa máu (thùng nước mưa)', dist: d - 0.5, collector: bi, washSource: 'collector' });
      }
    });
    // GĐ52: composter bins (within 2m) — take ready compost, add
    // rotten food / dry leaves, or just show the state. E does the
    // most useful thing first (take > add > info — see useComposter).
    this.built.forEach((b, bi) => {
      if (b.kind !== 'composter' || !b.compost) return;
      const d = Math.hypot(b.x - px, b.y - py);
      if (d >= 2) return;
      const st = compostStatus(b.compost, this.clockMin);
      const input = this.compostInputChoice();
      let label: string;
      if (st.ready > 0) {
        label = `Thùng ủ phân: có ${st.ready} phân compost — E: lấy`;
      } else if (input && st.inputs < st.cap) {
        label = `Thùng ủ phân (${st.inputs}/${st.cap}) — E: bỏ ${input.name} vào ủ`;
      } else if (st.inputs > 0) {
        label = `Thùng ủ phân (${st.inputs}/${st.cap}) — đang ủ, xong sau ~${st.nextReadyDays} ngày`;
      } else {
        label = 'Thùng ủ phân (trống) — cần đồ thối hoặc lá khô';
      }
      consider({ kind: 'composter', label, dist: d, composter: bi });
    });
    // GĐ8: placed generators (within 2m) — add fuel / switch on-off.
    // GĐ14: the label shows the condition; a broken one offers repair.
    this.generators.forEach((g, gi) => {
      const d = Math.hypot(g.x - px, g.y - py);
      if (d >= 2) return;
      const cond = Math.round(genCondition(g));
      const label =
        genCondition(g) <= 0
          ? 'Máy phát điện: ĐÃ HỎNG — E: sửa (cần Điện 3 + phế liệu + dây điện)'
          : g.on
            ? `Máy phát điện: ĐANG CHẠY (xăng ${g.fuel.toFixed(1)}/${GENERATOR.fuelCap}, tình trạng ${cond}%) — E: tắt`
            : g.fuel > 0
              ? `Máy phát điện: TẮT (xăng ${g.fuel.toFixed(1)}, tình trạng ${cond}%) — E: bật`
              : 'Máy phát điện: hết xăng — E: đổ xăng (cần xăng trong túi)';
      consider({ kind: 'generator', label, dist: d, generator: gi });
    });
    // GĐ14: campfires (within CAMPFIRE_REACH) — E cooks on a burning
    // fire, relights an unlit one that still has fuel, or (out of
    // fuel) hints that wood must be added from the inventory first.
    for (const cf of this.campfires) {
      const d = Math.hypot(cf.x - px, cf.y - py);
      if (d >= CAMPFIRE_REACH) continue;
      if (cf.lit) {
        consider({
          kind: 'campfire',
          label:
            cf.fuelMin < 30
              ? 'Lửa trại sắp tắt — E: nấu ăn · thêm củi (ván gỗ)'
              : 'Lửa trại — E: nấu ăn',
          dist: d,
          campfire: cf.id,
        });
      } else if (cf.fuelMin > 0) {
        consider({ kind: 'campfire', label: 'Lửa trại (đã tắt) — E: nhóm lại', dist: d, campfire: cf.id });
      } else {
        consider({ kind: 'campfire', label: 'Lửa trại (hết củi) — dùng ván gỗ để thêm củi', dist: d, campfire: cf.id });
      }
    }
    // GĐ15: traps (within TRAP_REACH) — E baits an unbaited trap (when
    // the player carries bait), collects a caught animal, or takes an
    // unbaited trap down when there is no bait to set. A baited trap
    // that is still waiting only shows its state (E reminds the
    // player to come back later — see interact()).
    for (const t of this.traps) {
      const d = Math.hypot(t.x - px, t.y - py);
      if (d >= TRAP_REACH) continue;
      const kindName = TRAP_KIND_NAME[t.kind];
      if (t.caught) {
        consider({
          kind: 'trap',
          label: `${kindName}: có ${trapAnimalById(t.caught).name} — E: lấy thịt`,
          dist: d,
          trap: t.id,
        });
      } else if (t.bait) {
        consider({ kind: 'trap', label: `${kindName} (đã đặt mồi) — đang chờ thú...`, dist: d, trap: t.id });
      } else if (countOfDef(this.inventory, 'worm') > 0 || countOfDef(this.inventory, 'vegetables') > 0) {
        consider({ kind: 'trap', label: `${kindName} (chưa có mồi) — E: đặt mồi`, dist: d, trap: t.id });
      } else {
        consider({ kind: 'trap', label: `${kindName} (chưa có mồi) — E: dỡ bẫy`, dist: d, trap: t.id });
      }
    }
    // GĐ9: cars (E to get in) + fuel pumps (E to fill cans from the station)
    // — outdoors only; a car parked against a house wall cannot be
    // reached from inside the house
    if (this.currentBuilding < 0) {
      let carBest = -1;
      let carBestD = Infinity;
      for (let i = 0; i < this.cars.length; i++) {
        const c = this.cars[i];
        const d = distToCarRect(this.player.x, this.player.y, c);
        if (d < 3.2 && d < carBestD) {
          carBest = i;
          carBestD = d;
        }
      }
      if (carBest >= 0) {
        const c = this.cars[carBest];
        // GĐ13: a corpse-looted key for this car counts as having the
        // key (entering then works — see enterCar)
        const hasKey =
          c.hasKey ||
          this.inventory.items.some((it) => it.defId === 'car_key' && it.carIdx === carBest);
        const locked = c.locked && !hasKey;
        // GĐ72: a locked car offers [E] đập kính (glass intact) or
        // [E] lên xe (glass already smashed — the door is openable);
        // a wrecked car keeps its old label.
        const label = carWrecked(c)
          ? `Xe hỏng (${CAR_TYPES[c.type].name})`
          : locked
            ? windowBroken(c)
              ? `Xe khóa (${CAR_TYPES[c.type].name}) — [E] lên xe · [M] câu dây · [T] cốp · [F] hút xăng`
              : `Xe khóa (${CAR_TYPES[c.type].name}) — [E] đập kính · [M] câu dây · [T] cốp · [F] hút xăng`
            : `Xe ${CAR_TYPES[c.type].name} — [E] lên xe · [T] cốp · [F] hút xăng`;
        consider({ kind: 'car', label, dist: carBestD, car: carBest });
        // GĐ73: window work on this car — a donor car's intact glass
        // can be stripped (pane for a smashed window elsewhere), and a
        // smashed window can be refitted when the player carries a pane.
        // Both pills win over the plain car pill (dist - 0.5, like the
        // GĐ60 wash pill): the label says exactly what E does, and the
        // car pill comes back once the window is off / fitted.
        const mechLv = skillLevel(this.character.skills, 'mechanics');
        const hasScrewdriver = hasTool(this.inventory, 'screwdriver');
        if (
          !windowBroken(c) &&
          isWindowDonor(c) &&
          hasScrewdriver &&
          mechLv >= WINDOW_REMOVE_MECHANICS
        ) {
          consider({
            kind: 'removeWindow',
            label: `Tháo kính xe (${CAR_TYPES[c.type].name}) — [E] tháo kính (cần tua vít + Cơ khí 3)`,
            dist: carBestD - 0.5,
            car: carBest,
          });
        }
        if (
          windowBroken(c) &&
          countOfDef(this.inventory, 'car_window') >= 1 &&
          hasScrewdriver &&
          mechLv >= WINDOW_INSTALL_MECHANICS
        ) {
          consider({
            kind: 'installWindow',
            label: `Lắp kính xe (${CAR_TYPES[c.type].name}) — [E] lắp kính (cần Kính xe + tua vít + Cơ khí 3)`,
            dist: carBestD - 0.5,
            car: carBest,
          });
        }
      }
      const pIdx = this.pumpNear(px, py, 3);
      if (pIdx !== null) {
        const p = this.fuelPumps[pIdx];
        const d = Math.hypot(p.x - px, p.y - py);
        consider({
          kind: 'pump',
          label:
            p.supply > 0
              ? `Trạm xăng (còn ${Math.floor(p.supply)}L) — [E] lấy xăng vào can`
              : 'Trạm xăng đã cạn',
          dist: d,
          pump: pIdx,
        });
      }
    }
    // GĐ5: farm plots (within 2m) open with E
    for (const [key, p] of this.plots) {
      const d = Math.hypot(p.x - px, p.y - py);
      if (d < 2) {
        consider({ kind: 'plot', label: plotLabel(p), dist: d, plot: key });
      }
    }
    // GĐ4: barricade prompt (B/N) — nearest door within DOOR_REACH of
    // its opening (same eye-fix4 trigger as the door interact above)
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) {
          const door = this.getDoor(i);
          const d = distToDoorOpening(px, py, door);
          if (d < DOOR_REACH && (!this.nearestBarricade || d < this.nearestBarricade.dist)) {
            this.nearestBarricade = { bIdx: i, planks: this.doorPlanks(i), metal: this.doorMetal(i), dist: d };
          }
        }
      }
    }
    // dropped items on the ground (within 1.5m)
    for (const g of this.groundItems) {
      const d = Math.hypot(g.x - px, g.y - py);
      if (d < 1.5) {
        consider({ kind: 'ground', label: `Nhặt ${itemDef(g.item).name}`, dist: d, ground: g });
      }
    }
    // GĐ13: corpses (within CORPSE_LOOT_REACH) — loot with E, the
    // same as a furniture container (the panel is shared).
    // GĐ14: a looted-out corpse with a fire source in the inventory
    // offers burning instead (E burns it, 5s timed action). A
    // burning corpse offers nothing — it is already on fire.
    for (const c of this.corpses) {
      const d = Math.hypot(c.x - px, c.y - py);
      if (d >= CORPSE_LOOT_REACH) continue;
      if (this.burningCorpses.has(c.id)) continue;
      if (c.loot.length > 0) {
        consider({ kind: 'corpse', label: 'Lục xác', dist: d, corpse: c.id });
      } else if (hasFireSource((id) => countOfDef(this.inventory, id))) {
        consider({ kind: 'burnCorpse', label: 'Đốt xác', dist: d, corpse: c.id });
      }
    }
    // GĐ74: rabbit carcasses (within 2m) — butcher with E. The pill
    // wins over the generic grass pills (dist d - 0.5, like the wash
    // pill) but loses to doors / containers / corpses, which carry
    // their real distance. Like the GĐ70 fish pill it stays visible
    // without a knife and says so — pressing it still runs
    // tryButcher, which notices "Cần dao...".
    for (const c of this.rabbitCarcasses) {
      const d = Math.hypot(c.x - px, c.y - py);
      if (d >= 2) continue;
      const hasKnife = findButcherKnife((id) => countOfDef(this.inventory, id) > 0) !== null;
      consider({
        kind: 'butcher',
        label: hasKnife ? 'Xẻ thịt thỏ' : 'Xẻ thịt thỏ (cần dao)',
        dist: d - 0.5,
        rabbitCarcass: c.id,
      });
    }
    // GĐ75: deer carcasses (within 2m) — butcher with E, same pill
    // rules as rabbits (wins over the generic grass pills, loses to
    // doors / containers / corpses). A deer carcass is a bigger job:
    // 20s for 6 meat + 1 large hide.
    for (const c of this.deerCarcasses) {
      const d = Math.hypot(c.x - px, c.y - py);
      if (d >= 2) continue;
      const hasKnife = findButcherKnife((id) => countOfDef(this.inventory, id) > 0) !== null;
      consider({
        kind: 'butcherDeer',
        label: hasKnife ? 'Xẻ thịt hươu' : 'Xẻ thịt hươu (cần dao)',
        dist: d - 0.5,
        deerCarcass: c.id,
      });
    }
    // GĐ78: fawn carcasses (within 2m) — butcher with E, same pill
    // rules as deer. A fawn carcass is a small job: 10s for 2 meat
    // + 1 small hide + 1 sinew.
    for (const c of this.fawnCarcasses) {
      const d = Math.hypot(c.x - px, c.y - py);
      if (d >= 2) continue;
      const hasKnife = findButcherKnife((id) => countOfDef(this.inventory, id) > 0) !== null;
      consider({
        kind: 'butcherFawn',
        label: hasKnife ? 'Xẻ thịt hươu con' : 'Xẻ thịt hươu con (cần dao)',
        dist: d - 0.5,
        fawnCarcass: c.id,
      });
    }
    // GĐ5: lake shore (within 2.5m of the water edge) — refill the
    // watering can if it needs water, otherwise fish (needs a rod).
    // Foraging is the fallback E-action on grass, only when nothing
    // else is in reach (so E never steals a door/container press).
    const wd = this.waterDist(px, py);
    if (wd > 0 && wd < 2.5) {
      const can = this.nearestCan();
      if (can && (can.water ?? 0) < (itemDef(can).waterCap ?? 0)) {
        consider({ kind: 'fill', label: 'Đổ đầy bình tưới (hồ)', dist: wd });
      } else if (countOfDef(this.inventory, 'fishing_rod') > 0) {
        const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
        // GĐ70: the pill stays visible without bait (so the player
        // sees WHY they cannot fish) but says so — pressing it still
        // runs tryFish, which notices "Cần giun làm mồi...".
        const noBait = countOfDef(this.inventory, 'worm') < 1;
        consider({
          kind: 'fish',
          label: noBait
            ? 'Câu cá (hết giun)'
            : isGoodFishingHour(hour)
              ? 'Câu cá (giờ cá cắn tốt)'
              : 'Câu cá',
          dist: wd,
        });
      }
    }
    // GĐ60: wash blood off in a river / lake (Zomboid: rivers and
    // lakes are valid wash sources; no water is consumed). wd is 0
    // while standing in the water, so the check is just wd < 2.5.
    if (wd < 2.5 && this.blood.level > 0) {
      consider({ kind: 'wash', label: 'Rửa máu (sông/hồ)', dist: wd - 0.5, washSource: 'water' });
    }
    // GĐ52: gather dry leaves near a tree (within 3m, on grass) —
    // leaves go into the composter. Dist 1.5 beats the forage pill
    // (1.6) near trees on purpose: when you stand under a tree you
    // mean to gather leaves; forage still works a step away from it.
    if (!best && this.isGrassSpot(px, py) && this.treesNear(px, py, COMPOST.leavesRadiusM).length > 0) {
      consider({ kind: 'leaves', label: 'Nhặt lá khô (gần cây)', dist: 1.5 });
    }
    if (!best && this.isGrassSpot(px, py)) {
      consider({ kind: 'forage', label: 'Hái lượm (cỏ dại)', dist: 1.6 });
    }
    // GĐ58: sleep on the floor / ground — only when nothing else is
    // nearby and actually tired (canSleep); the bed pill (dist < 2)
    // always wins near a bed, and forage wins on grass like it does
    // for exercise (step off the grass to sleep). dist 998 beats the
    // exercise pill (999): a tired player needs sleep more than a
    // workout, and exercise is still reachable with key 3 (GĐ53).
    // Never in water / driving / on a bike, like exercise.
    if (
      !best &&
      !this.driving &&
      !this.ridingBike &&
      !this.sleeping &&
      canSleep(this.fatigue) &&
      !this.map.water.some((w) => pointInPoly(px, py, w.poly))
    ) {
      consider({
        kind: 'sleepFloor',
        label: this.currentBuilding >= 0 ? 'Ngủ (sàn nhà)' : 'Ngủ (ngoài trời)',
        dist: 998,
      });
    }
    // GĐ47: exercise — only when nothing else is nearby (dist 999
    // loses to every real interactable, so it never steals a door /
    // container / TV pill), and never while driving, riding a bike,
    // or standing in water (those are hard blocks in canExercise).
    if (
      !best &&
      !this.driving &&
      !this.ridingBike &&
      !this.map.water.some((w) => pointInPoly(px, py, w.poly))
    ) {
      consider({ kind: 'exercise', label: 'Tập thể dục', dist: 999 });
    }
    this.nearestInteract = best;
    // fix-interact-loot (A4): danh sách đầy đủ, gần nhất trước — E lấy
    // [0], menu chuột phải liệt kê hết, cảm ứng lấy 3 mục đầu.
    this.nearInteracts = all.sort((a, b) => a.dist - b.dist);
  }

  // --- FLOAT PROMPT: nhãn tương tác nổi ngay cạnh vật --------------------
  // Thay nút "Tương tác" cố định dưới màn hình + 2–3 pill cố định của
  // fix-interact-loot (W3). Nhãn bám theo vật: chiếu điểm neo (world,
  // mét) -> iso worldToScreen -> screen px ((p - camTarget) * zoom +
  // W/2 — đúng công thức camera centerOn) -> screenToUiPoint + scale
  // 1/zoom (cùng mẫu của context menu, để nhãn luôn cùng cỡ chữ dù
  // zoom đổi). Nhãn lệch lên trên vật để không che vật, kẹp trong mép
  // màn hình, ẩn khi vật ngoài màn hình / panel mở / lái xe / ngủ.

  /** Điểm neo của mục tương tác, theo mét world (điểm giữa cửa, giữa
   *  cửa sổ, tâm xe/xác/đồ rơi, vị trí người chơi với hành động không
   *  có vật...). Trả null khi không định vị được -> nhãn ẩn. */
  private interactAnchor(t: Interactable): { x: number; y: number } | null {
    switch (t.kind) {
      case 'door': {
        if (t.building === undefined) return null;
        const d = this.getDoor(t.building);
        return { x: d.mid.x, y: d.mid.y };
      }
      case 'barricadeDoor':
      case 'weldDoor':
      case 'unbarricadeDoor':
      case 'unweldDoor': {
        if (t.building === undefined) return null;
        const d = this.getDoor(t.building);
        return { x: d.mid.x, y: d.mid.y };
      }
      case 'window': {
        if (t.building === undefined || t.winIdx === undefined) return null;
        const w = this.getWindows(t.building)[t.winIdx];
        return w ? { x: w.mid.x, y: w.mid.y } : null;
      }
      case 'stairs': {
        if (t.building === undefined) return null;
        const s = this.getStairwell(t.building);
        return s ? { x: s.x, y: s.y } : null;
      }
      case 'rope': {
        const rp = this.sheetRopes.find((r) => r.key === t.ropeKey);
        if (!rp) return null;
        // leo lên thì neo ở đầu trên, leo xuống thì neo ở đầu dưới
        const dir = canClimbSheetRope(this.player.x, this.player.y, this.playerFloor, rp);
        return dir === 'up' ? { x: rp.topX, y: rp.topY } : { x: rp.groundX, y: rp.groundY };
      }
      case 'bike': {
        const b = t.bike !== undefined ? this.bikes[t.bike] : undefined;
        return b ? { x: b.x, y: b.y } : null;
      }
      case 'npc': {
        const n = this.npcs.find((x) => x.id === t.npcId);
        return n ? { x: n.x, y: n.y } : null;
      }
      case 'radio_station':
        return { x: this.extraction.radioX, y: this.extraction.radioY };
      case 'zone_portal': {
        const p = this.zonePortals.find((x) => x.to === t.portalTo);
        return p ? { x: p.x, y: p.y } : null;
      }
      case 'wartime_bunker': {
        const b = this.bunkers.find((x) => x.id === t.bunkerId);
        return b ? { x: b.x, y: b.y } : null;
      }
      case 'coop_heal': {
        const o = this.coopClient?.others().find((x) => x.id === t.coopTargetId);
        return o ? { x: o.x, y: o.y } : null;
      }
      case 'container':
      case 'bed':
      case 'stove':
      case 'sink':
      case 'tv': {
        if (t.building === undefined || t.furn === undefined) return null;
        const f = this.interiors.get(t.building)?.furniture.find((x) => x.id === t.furn);
        return f ? { x: f.x, y: f.y } : null;
      }
      case 'crate': {
        const c = t.crate !== undefined ? this.built[t.crate] : undefined;
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'collector': {
        const c = t.collector !== undefined ? this.built[t.collector] : undefined;
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'composter': {
        const c = t.composter !== undefined ? this.built[t.composter] : undefined;
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'generator': {
        const c = t.generator !== undefined ? this.generators[t.generator] : undefined;
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'campfire': {
        const c = this.campfires.find((x) => x.id === t.campfire);
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'trap': {
        const tr = this.traps.find((x) => x.id === t.trap);
        return tr ? { x: tr.x, y: tr.y } : null;
      }
      case 'car':
      case 'repairCar': {
        const c = t.car !== undefined ? this.cars[t.car] : undefined;
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'removeWindow':
      case 'installWindow': {
        const c = t.car !== undefined ? this.cars[t.car] : undefined;
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'pump': {
        const p = t.pump !== undefined ? this.fuelPumps[t.pump] : undefined;
        return p ? { x: p.x, y: p.y } : null;
      }
      case 'ground':
        return t.ground ? { x: t.ground.x, y: t.ground.y } : null;
      case 'corpse':
      case 'burnCorpse': {
        const c = this.corpses.find((x) => x.id === t.corpse);
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'butcher': {
        const c = this.rabbitCarcasses.find((x) => x.id === t.rabbitCarcass);
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'butcherDeer': {
        const c = this.deerCarcasses.find((x) => x.id === t.deerCarcass);
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'butcherFawn': {
        const c = this.fawnCarcasses.find((x) => x.id === t.fawnCarcass);
        return c ? { x: c.x, y: c.y } : null;
      }
      case 'plot': {
        if (t.plot === undefined) return null;
        const p = this.plots.get(t.plot);
        return p ? { x: p.x, y: p.y } : null;
      }
      case 'wash': {
        // vòi nước -> neo ở bồn; thùng mưa -> neo ở thùng; sông/hồ ->
        // neo ở mép nước gần nhất (vật thật, không neo ở người chơi).
        if (t.washSource === 'sink' && t.building !== undefined && t.furn !== undefined) {
          const f = this.interiors.get(t.building)?.furniture.find((x) => x.id === t.furn);
          return f ? { x: f.x, y: f.y } : null;
        }
        if (t.washSource === 'collector' && t.collector !== undefined) {
          const c = this.built[t.collector];
          return c ? { x: c.x, y: c.y } : null;
        }
        return (
          nearestPointOnPolys(this.player.x, this.player.y, this.map.water.map((w) => w.poly)) ?? {
            x: this.player.x,
            y: this.player.y,
          }
        );
      }
      case 'leaves': {
        // neo ở cây gần nhất (vật thật) thay vì ở người chơi.
        const trees = this.treesNear(this.player.x, this.player.y, COMPOST.leavesRadiusM);
        let bt: { x: number; y: number } | null = null;
        let bd = Infinity;
        for (const tr of trees) {
          const d = Math.hypot(tr.x - this.player.x, tr.y - this.player.y);
          if (d < bd) {
            bd = d;
            bt = tr;
          }
        }
        return bt ? { x: bt.x, y: bt.y } : { x: this.player.x, y: this.player.y };
      }
      case 'fish':
      case 'fill':
        // neo ở mép nước gần nhất (vật thật) thay vì ở người chơi.
        return (
          nearestPointOnPolys(this.player.x, this.player.y, this.map.water.map((w) => w.poly)) ?? {
            x: this.player.x,
            y: this.player.y,
          }
        );
      case 'sleepFloor':
      case 'exercise':
      case 'forage':
        // ngủ sàn / tập thể dục không có vật; cỏ dại ở ngay dưới chân
        // người chơi. Neo ở vị trí người chơi — ngủ sàn/tập không sinh
        // nhãn nổi nữa (xem floatPromptSlots) nên neo này chỉ còn là
        // dự phòng, còn cỏ dại thì vật ở đúng chỗ người đứng.
        return { x: this.player.x, y: this.player.y };
      default:
        return null;
    }
  }

  /** Vật này có nhìn thấy được từ chỗ người chơi đứng không — đang ở
   *  trong nhà thì chỉ hiện vật trong cùng nhà; vật ngoài nhà (xe/xác/
   *  đồ rơi sau tường, cửa nhà bên cạnh, cây/mép nước ngoài tường) bị
   *  tường/mái đã fade che khuất nên nhãn ẩn. Mọi kind có nhãn nổi giờ
   *  đều neo ở vật thật (xem interactAnchor) nên kiểm chung bằng vị trí
   *  neo là đủ — không còn nhánh "luôn hiện" cho kind neo ở người chơi
   *  nữa (ngủ sàn/tập không sinh nhãn; cỏ dại neo ở chân người chơi
   *  nên pointInPoly vẫn đúng khi đứng trong nhà). */
  private floatPromptVisible(t: Interactable, anchor: { x: number; y: number }): boolean {
    if (this.currentBuilding < 0) return true;
    if (t.building !== undefined) return t.building === this.currentBuilding;
    const b = this.map.buildings[this.currentBuilding];
    return b ? pointInPoly(anchor.x, anchor.y, b.poly) : true;
  }

  /** Cập nhật nhãn nổi mỗi frame (gọi ở cuối update() — mọi nhánh). */
  private updateFloatPrompts(): void {
    if (this.floatPromptTexts.length === 0) {
      for (let i = 0; i < FLOAT_PROMPT_MAX; i++) {
        const t = this.add
          .text(0, 0, '', {
            fontFamily: UI_FONT,
            fontSize: i === 0 ? '13px' : '11px',
            color: '#ffffff',
            backgroundColor: 'rgba(12,16,20,0.82)',
            padding: { x: 8, y: 5 },
          })
          .setOrigin(0.5, 0.5)
          .setScrollFactor(0)
          .setDepth(1500)
          .setVisible(false);
        this.floatPromptTexts.push(t);
      }
    }
    this.floatPromptRects = [];
    // giữ hành vi ẩn như nút cố định cũ: panel mở / tạm dừng / chết /
    // ngủ / lái xe / đạp xe / menu chuột phải đang mở -> không nhãn.
    const show =
      !this.paused &&
      !this.gameOver &&
      !this.sleeping &&
      this.driving === null &&
      this.ridingBike === null &&
      !this.anyPanelOpen() &&
      !this.contextMenuOpen &&
      this.nearInteracts.length > 0;
    if (!show) {
      for (const t of this.floatPromptTexts) t.setVisible(false);
      return;
    }
    const z = this.cameras.main.zoom || 1;
    const W = this.scale.width;
    const H = this.scale.height;
    const slots = floatPromptSlots(this.nearInteracts, this.touchControlsOn);
    slots.forEach((slot, i) => {
      const obj = this.floatPromptTexts[i];
      const anchor = this.interactAnchor(slot);
      if (!anchor || !this.floatPromptVisible(slot, anchor)) {
        obj.setVisible(false);
        return;
      }
      // chiếu điểm neo ra screen px (cùng công thức camera centerOn)
      const p = worldToScreen(anchor.x, anchor.y, 0);
      const sx = (p.x - this.camTarget.x) * z + W / 2;
      const sy = (p.y - this.camTarget.y) * z + H / 2;
      // vật ngoài màn hình -> ẩn (không kẹp nhãn vào mép thay vật).
      if (sx < 0 || sx > W || sy < 0 || sy > H) {
        obj.setVisible(false);
        return;
      }
      const label = floatPromptText(slot.kind, slot.label, !this.touchControlsOn);
      if (obj.text !== label) obj.setText(label);
      const w = obj.width;
      const h = obj.height;
      const dy = slot.primary ? FLOAT_PROMPT_DY_PRIMARY : FLOAT_PROMPT_DY_SECONDARY;
      // Nhãn không đè lên nhân vật hay zombie gần đó: placeFloatPrompt
      // thử lên trên từng nấc, lệch ngang, rồi xuống dưới vật — chỉ
      // nhận vị trí vừa trong màn hình VÀ không giao rect người/zombie.
      // Sửa lỗi kiểm mắt 14:16 (nhãn "Cửa sổ" đè đỉnh đầu nhân vật):
      // test giao nhau cũ kiểm tra dải 36px DƯỚI chân nhân vật thay vì
      // thân người nên nhãn đè lên đầu không bao giờ bị đẩy đi, và
      // clamp sau vòng đẩy còn kéo nhãn về lại chỗ nhân vật.
      const toBlocker = (wx: number, wy: number): FloatPromptBlocker => {
        const op = worldToScreen(wx, wy, 0);
        const osx = (op.x - this.camTarget.x) * z + W / 2;
        const osy = (op.y - this.camTarget.y) * z + H / 2;
        // thân người/zombie cao 36px tính từ chân lên (đúng vùng sprite).
        return { x: osx - 18, y: osy - 36, w: 36, h: 36 };
      };
      const blockers: FloatPromptBlocker[] = [toBlocker(this.player.x, this.player.y)];
      for (const zb of this.zombies) {
        if (Math.hypot(zb.x - anchor.x, zb.y - anchor.y) > 5) continue;
        blockers.push(toBlocker(zb.x, zb.y));
      }
      const pos = placeFloatPrompt(sx, sy, w, h, W, H, blockers, dy);
      const cx = pos.x;
      const cy = pos.y;
      const ui = this.screenToUiPoint(cx, cy);
      obj.setPosition(ui.x, ui.y).setScale(1 / z).setVisible(true);
      const hr = promptHitRect(cx, cy, w, h);
      this.floatPromptRects.push({ ...hr, target: slot });
    });
    for (let i = slots.length; i < FLOAT_PROMPT_MAX; i++) {
      this.floatPromptTexts[i].setVisible(false);
    }
  }

  /** Bấm/chạm vào nhãn nổi: làm luôn việc đó (E qua nhãn). Trả true
   *  khi đã ăn click — pointerdown không drag/đánh nữa. */
  private tapFloatPrompt(x: number, y: number): boolean {
    for (const r of this.floatPromptRects) {
      if (!pointInPromptRect(x, y, r)) continue;
      // mục đã đổi / đi xa giữa 2 frame thì không làm (nhãn dựng lại
      // mỗi frame nên trường hợp này hiếm — vẫn kiểm cho chắc).
      if (!this.nearInteracts.some((n) => this.interactKey(n) === this.interactKey(r.target))) {
        return false;
      }
      this.interact(r.target);
      return true;
    }
    return false;
  }

  /** Press E: door / container / ground item / bed / crate (nearest wins).
   * fix-interact-loot (A4): menu chuột phải / pill cảm ứng truyền đúng
   * mục đã chọn; không truyền gì thì lấy mục gần nhất như cũ (E). */
  private interact(t: Interactable | null = null): void {
    t = t ?? this.nearestInteract;
    if (!t) return;
    if (t.kind === 'door' && t.building !== undefined) {
      this.toggleDoor(t.building);
    } else if (
      (t.kind === 'barricadeDoor' || t.kind === 'weldDoor' || t.kind === 'unbarricadeDoor' || t.kind === 'unweldDoor') &&
      t.building !== undefined
    ) {
      // FLOAT PROMPT (menu fix): hành động của cửa từ menu chuột phải —
      // đi qua tryBarricade* với bIdx rõ ràng (không dùng nearestBarricade
      // vì menu có thể chọn cửa thứ 2–3, không phải cửa gần nhất).
      if (t.kind === 'barricadeDoor') this.tryBarricade(t.building);
      else if (t.kind === 'weldDoor') this.tryBarricadeMetal(t.building);
      else this.tryUnbarricade(t.building);
    } else if (t.kind === 'window' && t.building !== undefined && t.winIdx !== undefined) {
      this.interactWindow(t.building, t.winIdx);
    } else if (t.kind === 'stairs' && t.building !== undefined) {
      this.useStairs(t.building);
    } else if (t.kind === 'rope' && t.ropeKey) {
      this.useSheetRope(t.ropeKey);
    } else if (t.kind === 'bike' && t.bike !== undefined) {
      this.mountBike(t.bike);
    } else if (t.kind === 'npc' && t.npcId !== undefined) {
      const npc = this.npcs.find((n) => n.id === t.npcId && n.hp > 0);
      if (npc) this.openNpcDialog(npc);
    } else if (t.kind === 'radio_station') {
      this.interactRadioStation();
    } else if (t.kind === 'zone_portal' && t.portalTo) {
      void this.travelToZone(t.portalTo);
    } else if (t.kind === 'coop_heal' && t.coopTargetId !== undefined) {
      this.healCoopPeer(t.coopTargetId);
    } else if (t.kind === 'wartime_bunker' && t.bunkerId !== undefined) {
      this.interactWartimeBunker(t.bunkerId);
    } else if (t.kind === 'container' && t.building !== undefined && t.furn !== undefined) {
      this.openContainerAt(t.building, t.furn);
    } else if (t.kind === 'corpse' && t.corpse !== undefined) {
      this.openCorpseAt(t.corpse);
    } else if (t.kind === 'burnCorpse' && t.corpse !== undefined) {
      // GĐ14: burn a looted-out corpse (timed action)
      this.startBurnCorpse(t.corpse);
    } else if (t.kind === 'butcher' && t.rabbitCarcass !== undefined) {
      // GĐ74: butcher a dead rabbit (knife check + timed action run
      // inside tryButcher)
      this.tryButcher(t.rabbitCarcass);
    } else if (t.kind === 'butcherDeer' && t.deerCarcass !== undefined) {
      // GĐ75: butcher a dead deer (knife check + timed action run
      // inside tryButcherDeer)
      this.tryButcherDeer(t.deerCarcass);
    } else if (t.kind === 'butcherFawn' && t.fawnCarcass !== undefined) {
      // GĐ78: butcher a dead fawn (knife check + timed action run
      // inside tryButcherFawn)
      this.tryButcherFawn(t.fawnCarcass);
    } else if (t.kind === 'campfire' && t.campfire !== undefined) {
      // GĐ14: a burning campfire cooks; an unlit one relights (or
      // tells the player it needs wood first)
      const cf = this.campfires.find((x) => x.id === t.campfire);
      if (!cf) return;
      if (cf.lit) this.openCookFire(cf);
      else this.tryRelight(cf);
    } else if (t.kind === 'trap' && t.trap !== undefined) {
      // GĐ15: a caught trap gives meat, an unbaited one is baited
      // (when the player carries bait) or taken down, a baited one
      // is still waiting for its next check
      const trap = this.traps.find((x) => x.id === t.trap);
      if (!trap) return;
      if (trap.caught) this.collectTrap(trap);
      else if (trap.bait) this.showNotice('Bẫy đã đặt mồi — quay lại kiểm tra sau vài giờ');
      else if (countOfDef(this.inventory, 'worm') > 0 || countOfDef(this.inventory, 'vegetables') > 0) {
        this.startBaitTrap(trap);
      } else {
        this.removeTrap(trap);
      }
    } else if (t.kind === 'bed' || t.kind === 'sleepFloor') {
      this.trySleep();
    } else if (t.kind === 'stove' && t.building !== undefined) {
      this.openCook(t.building);
    } else if (t.kind === 'plot' && t.plot) {
      this.openPlot(t.plot);
    } else if (t.kind === 'fish') {
      this.tryFish();
    } else if (t.kind === 'fill') {
      this.fillCan();
    } else if (t.kind === 'forage') {
      this.tryForage();
    } else if (t.kind === 'leaves') {
      // GĐ52: gather dry leaves near a tree (composter input)
      this.tryGatherLeaves();
    } else if (t.kind === 'composter' && t.composter !== undefined) {
      this.useComposter(t.composter);
    } else if (t.kind === 'sink') {
      // GĐ8: drink from the tap (+25 thirst) — dead after the water shutoff
      if (!this.isWaterOnNow()) {
        this.showNotice('Không còn nước máy — mất nước rồi! Dùng nước đóng chai hoặc hứng nước mưa.');
        return;
      }
      this.thirst = Math.min(SURVIVAL.maxThirst, this.thirst + 25);
      this.showNotice('Đã uống nước vòi (+25 khát)');
    } else if (t.kind === 'wash') {
      // GĐ60: wash the blood off (the source's own water check runs
      // inside tryWash — a dry tap / empty barrel refuses with a notice)
      this.tryWash(t.washSource ?? 'water', t.collector);
    } else if (t.kind === 'tv' && t.building !== undefined) {
      this.tryWatchTv(t.building);
    } else if (t.kind === 'exercise') {
      // GĐ47: open the exercise chooser (the full block checks —
      // chased / wounded / exhausted — run inside tryExercise)
      this.tryExercise();
    } else if (t.kind === 'collector' && t.collector !== undefined) {
      this.useCollector(t.collector);
    } else if (t.kind === 'generator' && t.generator !== undefined) {
      this.useGenerator(t.generator);
    } else if (t.kind === 'car' && t.car !== undefined) {
      // GĐ9: E gets in the car. GĐ72: a locked car with no key is
      // opened by smashing a window (timed action) — unless the glass
      // is already smashed, in which case E gets straight in.
      const c = this.cars[t.car];
      const hasKey =
        !!c &&
        (c.hasKey ||
          this.inventory.items.some((it) => it.defId === 'car_key' && it.carIdx === t.car));
      if (c && c.locked && !hasKey && !windowBroken(c)) this.trySmashCarWindow(t.car);
      else this.enterCar(t.car);
    } else if (t.kind === 'removeWindow' && t.car !== undefined) {
      // GĐ73: E strips a donor car's intact glass (pill only shows when
      // eligible — the try-function re-validates, state may have changed)
      this.tryRemoveCarWindow(t.car);
    } else if (t.kind === 'installWindow' && t.car !== undefined) {
      // GĐ73: E fits a spare pane into a smashed window
      this.tryInstallCarWindow(t.car);
    } else if (t.kind === 'repairCar' && t.car !== undefined) {
      // fix-interact-loot (A5): sửa xe — chỉ từ menu chuột phải / pill
      // 'Sửa xe'; R đã trả lại cho nạp đạn / thông nòng
      this.tryRepair();
    } else if (t.kind === 'pump' && t.pump !== undefined) {
      // GĐ9: E fills gasoline cans from the station supply (10s, 5 units)
      this.fillAtPump(t.pump);
    } else if (t.kind === 'crate' && t.crate !== undefined) {
      this.openCrateAt(t.crate);
    } else if (t.kind === 'ground' && t.ground) {
      const g = t.ground;
      if (this.inventory.add(g.item)) {
        this.groundItems = this.groundItems.filter((x) => x !== g);
        this.showNotice(`Nhặt: ${itemDef(g.item).name}`);
      } else {
        this.showNotice('Túi đã đầy — không nhặt được');
      }
    }
  }

  // --- fix-interact-loot (A4): menu chuột phải (PC, kiểu vanilla) --------
  // Click chuột phải mở menu liệt kê TẤT CẢ tương tác gần đó (cùng danh
  // sách updateInteract gom — E chỉ lấy mục gần nhất). Bấm 1 dòng thì
  // chạy đúng hành động đó; bấm ra ngoài / chuột phải lần nữa / Esc / E
  // thì đóng menu. Menu KHÔNG mở khi đang lái xe, đạp xe, ngủ, tạm
  // dừng, đặt đồ, làm việc timed, hoặc đang mở bảng khác — và tự đóng
  // khi các điều kiện đó xuất hiện (xem update()). Thế giới KHÔNG dừng
  // khi menu mở (như vanilla); mục đã chọn được kiểm tra còn trong tầm
  // không trước khi chạy (đi xa rồi bấm thì chỉ báo, không làm).
  private contextMenuCanOpen(): boolean {
    return (
      !this.paused &&
      !this.gameOver &&
      !this.sleeping &&
      this.driving === null &&
      this.ridingBike === null &&
      !this.anyPanelOpen() &&
      !this.placing &&
      !this.timed &&
      !this.portraitMode
    );
  }

  /** Khóa ổn định của 1 mục tương tác (để kiểm tra mục trong menu còn
   *  trong tầm không — nearInteracts dựng lại mỗi frame nên không so
   *  được bằng tham chiếu). */
  private interactKey(t: Interactable): string {
    const p: (string | number)[] = [t.kind];
    if (t.building !== undefined) p.push(`b${t.building}`);
    if (t.furn !== undefined) p.push(t.furn);
    if (t.winIdx !== undefined) p.push(`w${t.winIdx}`);
    if (t.car !== undefined) p.push(`c${t.car}`);
    if (t.pump !== undefined) p.push(`p${t.pump}`);
    if (t.corpse !== undefined) p.push(`corp${t.corpse}`);
    if (t.campfire !== undefined) p.push(`cf${t.campfire}`);
    if (t.trap !== undefined) p.push(`tr${t.trap}`);
    if (t.rabbitCarcass !== undefined) p.push(`rb${t.rabbitCarcass}`);
    if (t.deerCarcass !== undefined) p.push(`dr${t.deerCarcass}`);
    if (t.fawnCarcass !== undefined) p.push(`fw${t.fawnCarcass}`);
    if (t.plot !== undefined) p.push(t.plot);
    if (t.collector !== undefined) p.push(`col${t.collector}`);
    if (t.generator !== undefined) p.push(`gen${t.generator}`);
    if (t.composter !== undefined) p.push(`comp${t.composter}`);
    if (t.crate !== undefined) p.push(`cr${t.crate}`);
    if (t.npcId !== undefined) p.push(`npc${t.npcId}`);
    if (t.bike !== undefined) p.push(`bk${t.bike}`);
    if (t.ropeKey !== undefined) p.push(t.ropeKey);
    if (t.portalTo !== undefined) p.push(t.portalTo);
    if (t.coopTargetId !== undefined) p.push(`coop${t.coopTargetId}`);
    if (t.bunkerId !== undefined) p.push(`bnk${t.bunkerId}`);
    if (t.ground) p.push(`g${t.ground.x.toFixed(1)},${t.ground.y.toFixed(1)}:${t.ground.item.defId}`);
    if (t.washSource !== undefined) p.push(t.washSource);
    return p.join('|');
  }

  /** Mục menu còn trong tầm tương tác không (tính lại mỗi frame). */
  private isStillNear(t: Interactable): boolean {
    if (t.kind === 'repairCar') return this.nearestCarIdx() === t.car;
    // FLOAT PROMPT (menu fix): hành động của cửa không nằm trong
    // nearInteracts — kiểm tra trực tiếp cửa còn trong tầm mở không.
    if (t.kind === 'barricadeDoor' || t.kind === 'weldDoor' || t.kind === 'unbarricadeDoor' || t.kind === 'unweldDoor') {
      if (t.building === undefined) return false;
      return distToDoorOpening(this.player.x, this.player.y, this.getDoor(t.building)) < DOOR_REACH;
    }
    const k = this.interactKey(t);
    return this.nearInteracts.some((n) => this.interactKey(n) === k);
  }

  private pointerInContextMenu(x: number, y: number): boolean {
    const r = this.contextMenuRect;
    return r.w > 0 && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  /** Chuột phải vào bản đồ: mở menu ở đúng điểm bấm (im lặng nếu
   *  không mở được / không có tương tác nào gần đó). */
  private openContextMenuAt(sx: number, sy: number): void {
    if (!this.contextMenuCanOpen()) return;
    const items = [...this.nearInteracts];
    // fix-interact-loot (A5): sửa xe sống trong menu này (cùng pill
    // 'Sửa xe' trên cảm ứng) — xe hỏng hoàn toàn thì không sửa được.
    const carIdx = this.nearestCarIdx();
    if (carIdx !== null) {
      const car = this.cars[carIdx];
      if (car && !carWrecked(car)) {
        items.push({ kind: 'repairCar', label: 'Sửa xe', dist: 0, car: carIdx });
      }
    }
    if (items.length === 0) return;
    // FLOAT PROMPT (menu fix): cửa trong menu hiện ĐỦ hành động hợp lệ
    // theo trạng thái (mở/đóng đã có trong nearInteracts; chắn ván /
    // gỡ ván / hàn thép / gỡ thép bổ sung ở đây) — kiểm mắt 13:26 thấy
    // menu chỉ có "Mở cửa" ×2, thiếu Chắn cửa/Hàn cửa. Chỉ gate theo
    // trạng thái cửa (xem doorMenuActions); thiếu búa/ván/mỏ hàn thì
    // tryBarricade* báo lý do bằng notice khi bấm.
    for (const it of [...items]) {
      if (it.kind !== 'door' || it.building === undefined) continue;
      const s = this.barricadeOf(it.building);
      for (const a of doorMenuActions({
        broken: s.doorHp <= 0,
        planks: s.planks,
        metal: s.metal,
        maxPlanks: BARRICADE.maxPlanks,
        maxMetal: BARRICADE.maxMetalPlates,
      })) {
        items.push({ kind: a, label: DOOR_MENU_ACTION_LABEL[a], dist: it.dist + 0.01, building: it.building });
      }
    }
    // FLOAT PROMPT (menu fix): đai an toàn cuối — cùng hành động + cùng
    // mục tiêu (cùng khóa) chỉ hiện 1 lần trong menu, dù nearInteracts
    // hay phần bổ sung ở trên có đưa trùng vào.
    {
      const seen = new Set<string>();
      for (let i = items.length - 1; i >= 0; i--) {
        const k = this.interactKey(items[i]);
        if (seen.has(k)) items.splice(i, 1);
        else seen.add(k);
      }
    }
    this.openContextMenu(sx, sy, items);
  }

  private openContextMenu(sx: number, sy: number, items: Interactable[]): void {
    this.closeContextMenu();
    const ROW_H = 26;
    const PAD_X = 10;
    const PAD_Y = 6;
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(1600);
    this.contextMenu = c;
    // nền + highlight (vẽ sau khi đo chữ để vừa dòng dài nhất)
    const bg = this.add.rectangle(0, 0, 10, 10, 0x141414, 0.96).setOrigin(0, 0);
    bg.setStrokeStyle(2, 0x8a8a8a);
    const hl = this.add.rectangle(0, 0, 10, ROW_H, 0x3a5a7a, 0.9).setOrigin(0, 0).setVisible(false);
    c.add([bg, hl]);
    let maxW = 0;
    const rows: Phaser.GameObjects.Text[] = [];
    items.forEach((item, i) => {
      const t = this.add
        .text(PAD_X, PAD_Y + i * ROW_H, contextMenuLabel(item.label), {
          fontFamily: UI_FONT,
          fontSize: '14px',
          color: '#ffffff',
        })
        .setScrollFactor(0);
      t.setInteractive({ useHandCursor: true });
      t.on('pointerover', () => {
        hl.setVisible(true).setPosition(2, PAD_Y + i * ROW_H - 2);
      });
      t.on('pointerout', () => hl.setVisible(false));
      t.on('pointerdown', () => {
        this.closeContextMenu();
        if (!this.isStillNear(item)) {
          this.showNotice('Đã đi xa — không còn trong tầm tương tác');
          return;
        }
        this.interact(item);
      });
      maxW = Math.max(maxW, t.width);
      rows.push(t);
      c.add(t);
    });
    const menuW = Math.ceil(maxW) + PAD_X * 2;
    const menuH = PAD_Y * 2 + items.length * ROW_H;
    bg.setSize(menuW, menuH);
    hl.setSize(menuW - 4, ROW_H);
    // kẹp trong viewport (điểm bấm gần mép phải/dưới thì menu mở ngược)
    const W = this.scale.width;
    const H = this.scale.height;
    const cx = Math.max(4, Math.min(sx, W - menuW - 4));
    const cy = Math.max(4, Math.min(sy, H - menuH - 4));
    const zp = this.screenToUiPoint(cx, cy);
    c.setPosition(zp.x, zp.y);
    c.setScale(1 / (this.cameras.main.zoom || 1));
    this.contextMenuRect = { x: cx, y: cy, w: menuW, h: menuH };
    this.contextMenuOpen = true;
  }

  private closeContextMenu(): void {
    this.contextMenuOpen = false;
    if (this.contextMenu) {
      this.contextMenu.destroy();
      this.contextMenu = null;
    }
    this.contextMenuRect = { x: 0, y: 0, w: 0, h: 0 };
  }

  // --- GĐ47: exercise (Zomboid: train Strength / Fitness with
  // push-ups / sit-ups / burpees / squats) --------------------------------
  /** fix-floatprompt2: gate chung của tập thể dục — phím 3 (tryExercise)
   *  và pill cảm ứng "Tập" (getTouchContext -> canExercise) dùng chung,
   *  để pill chỉ hiện đúng khi bấm vào cũng tập được (không hiện pill
   *  rồi bấm ra notice chặn). 5 fact giống hệt tryExercise cũ. */
  private exerciseGate(): { ok: boolean; reason?: string } {
    // chased: any zombie in 'chase' state within 20m (same range the
    // groan code uses for "danger close by")
    let chased = false;
    for (const z of this.zombies) {
      if (z.state !== 'chase') continue;
      if (Math.hypot(z.x - this.player.x, z.y - this.player.y) <= 20) {
        chased = true;
        break;
      }
    }
    return canExercise({
      fatigue: this.fatigue,
      driving: this.driving !== null || this.ridingBike !== null,
      inWater: this.map.water.some((w) => pointInPoly(this.player.x, this.player.y, w.poly)),
      severelyWounded:
        isBleeding(this.medical) ||
        worstUnsplintedFracture(this.medical) !== null ||
        this.medical.pain >= MED.painSlowAt,
      chased,
    });
  }

  /** E on the 'Tập thể dục' pill / phím 3: run the block checks, then open the chooser. */
  private tryExercise(): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (this.exercisePanelOpen) {
      this.closeExercisePanel();
      return;
    }
    const chk = this.exerciseGate();
    if (!chk.ok) {
      this.showNotice(chk.reason ?? 'Không tập được lúc này');
      return;
    }
    this.openExercisePanel();
  }

  /** U / click on a cigarette pack: light one as a short timed action.
   * Needs a flame (lighter or matches — Zomboid: cigarettes need a
   * light source) and the same danger blocks as exercise (driving /
   * in water / chased). The cigarette is lit — and consumed — when
   * the smoke starts: stopping mid-smoke wastes it (there is no
   * half-smoked cigarette to resume, unlike a book's pages).
   */
  private trySmoke(): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (cigaretteCount(this.inventory) <= 0) {
      this.showNotice('Hết thuốc lá rồi — tìm thêm ở bàn, quầy, cốp xe hoặc xác zombie');
      return;
    }
    if (!hasFireSource((id) => countOfDef(this.inventory, id))) {
      this.showNotice('Cần bật lửa hoặc diêm để hút thuốc');
      return;
    }
    // chased: any zombie in 'chase' state within 20m (same range as
    // tryExercise's block check)
    let chased = false;
    for (const z of this.zombies) {
      if (z.state !== 'chase') continue;
      if (Math.hypot(z.x - this.player.x, z.y - this.player.y) <= 20) {
        chased = true;
        break;
      }
    }
    const chk = canSmoke({
      driving: this.driving !== null || this.ridingBike !== null,
      inWater: this.map.water.some((w) => pointInPoly(this.player.x, this.player.y, w.poly)),
      chased,
    });
    if (!chk.ok) {
      this.showNotice(chk.reason ?? 'Không hút được lúc này');
      return;
    }
    if (!consumeCigarette(this.inventory)) {
      this.showNotice('Hết thuốc lá rồi');
      return;
    }
    if (this.invOpen) this.buildPanel();
    const total = SMOKING.smokeMinutes / SURVIVAL.minPerRealSec;
    this.startTimed({ kind: 'smoke', label: 'Hút thuốc', total, left: total });
  }

  /** GĐ60: wash the blood off at a water source (Zomboid: sinks,
   * rain collectors, wells, rivers and lakes all work; no soap is
   * needed for the body — soap only speeds it, and this game has no
   * soap). A short timed action; blood goes to 0 on completion and
   * unhappiness drops 2 (B42: a body wash removes 2 Unhappiness per
   * bloody body part cleaned). Blocked while driving / riding, in a
   * chase, or with no blood to wash; each source needs its own water
   * (tap = grid water, collector = 1 unit paid on completion like
   * mend thread, river/lake = free). Rain does NOT wash blood off
   * (no source confirms it — see blood.ts), so there is no rain
   * wash to offer here. */
  private tryWash(source: 'sink' | 'collector' | 'water', collectorIdx?: number): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    // chased: any zombie in 'chase' state within 20m (same range as
    // trySmoke / tryExercise's block check)
    let chased = false;
    for (const z of this.zombies) {
      if (z.state !== 'chase') continue;
      if (Math.hypot(z.x - this.player.x, z.y - this.player.y) <= 20) {
        chased = true;
        break;
      }
    }
    const chk = canWashBlood({
      blood: this.blood.level,
      driving: this.driving !== null || this.ridingBike !== null,
      chased,
    });
    if (!chk.ok) {
      this.showNotice(chk.reason ?? 'Không rửa được lúc này');
      return;
    }
    if (source === 'sink' && !this.isWaterOnNow()) {
      this.showNotice('Không còn nước máy — mất nước rồi! Dùng nước đóng chai hoặc hứng nước mưa.');
      return;
    }
    if (source === 'collector') {
      const b = collectorIdx !== undefined ? this.built[collectorIdx] : undefined;
      if (!b || b.kind !== 'collector' || (b.water ?? 0) < BLOOD.washCollectorUnits) {
        this.showNotice('Thùng hứng nước mưa đã hết nước — chờ trời mưa.');
        return;
      }
    }
    const total = BLOOD.washMinutes / SURVIVAL.minPerRealSec;
    this.startTimed({
      kind: 'wash',
      label: 'Rửa máu',
      total,
      left: total,
      washSource: source,
      collectorIdx,
    });
  }

  /** Centered chooser panel: 4 exercises, each showing its skill, XP and soreness state. */
  private openExercisePanel(): void {
    this.closeAllOverlays();
    this.exercisePanelOpen = true;
    const w = this.scale.width;
    const h = this.scale.height;
    const pw = Math.min(480, w - 24);
    const ph = 250;
    const px = Math.round((w - pw) / 2);
    const py = Math.round((h - ph) / 2);
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(1810);
    this.exercisePanel = c;
    c.add(this.add.rectangle(0, 0, w, h, 0x0a0a0a, 0.6).setOrigin(0, 0));
    c.add(this.add.rectangle(px, py, pw, ph, 0x1b201c, 0.96).setOrigin(0, 0).setStrokeStyle(2, 0x82a488));
    c.add(
      this.add.text(px + 14, py + 12, 'Tập thể dục', {
        fontFamily: UI_FONT,
        fontSize: '16px',
        color: '#ffe082',
      }),
    );
    c.add(
      this.add.text(px + 14, py + 34, '10 lần/lượt · tập quá sức gây căng cơ (nghỉ vài giờ là hết)', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#b8c8b8',
      }),
    );
    const closeBtn = this.add
      .text(px + pw - 14, py + 10, 'Đóng [Esc]', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: '#7a3830',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0) // GĐ53: con interactive của container SF0 vẫn cần SF0 riêng (hit-test dùng SF của object, không kế thừa)
      .setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeExercisePanel());
    c.add(closeBtn);
    let ry = py + 62;
    for (const id of ['pushups', 'squats', 'situps', 'burpees'] as ExerciseId[]) {
      const def = EXERCISES[id];
      const sore = isSore(this.exercise, def.muscle, this.clockMin);
      const strain = Math.round(strainAt(this.exercise, def.muscle, this.clockMin));
      const done = this.exercise.progress[id] ?? 0;
      const blocked = canStartSet(this.exercise, id, this.clockMin);
      const xp = exerciseXpFor(id, this.exercise, this.clockMin);
      let suffix = `+${xp} XP ${SKILL_NAME[def.skill]}`;
      if (sore) suffix += ` · ${MUSCLE_NAME[def.muscle]} đang căng (XP một nửa)`;
      if (done > 0) suffix += ` · đang tập dở ${Math.round(done * 100)}%`;
      if (!blocked.ok) suffix = `${MUSCLE_NAME[def.muscle]} quá căng (căng ${strain}/100) — nghỉ đã`;
      const row = this.add
        .text(px + 14, ry, `${def.name} — ${suffix}`, {
          fontFamily: UI_FONT,
          fontSize: '15px',
          color: blocked.ok ? '#ffffff' : '#888888',
          backgroundColor: blocked.ok ? '#48563a' : '#3a3a3a',
          padding: { x: 10, y: 7 },
        })
        .setInteractive({ useHandCursor: true })
        .setScrollFactor(0); // GĐ53: SF0 riêng cho con interactive (xem closeBtn panel này)
      row.on('pointerdown', () => {
        const chk2 = canStartSet(this.exercise, id, this.clockMin);
        if (!chk2.ok) {
          this.showNotice(chk2.reason ?? 'Không tập được');
          return;
        }
        this.closeExercisePanel();
        this.startExerciseSet(id);
      });
      c.add(row);
      ry += 42;
    }
    c.add(
      this.add.text(px + 14, ry + 2, 'Mệt -6/lượt · 25 giây/lượt · ngắt khi di chuyển/bị đánh', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#b8c8b8',
      }),
    );
  }

  private closeExercisePanel(): void {
    if (this.exercisePanel) {
      this.exercisePanel.destroy();
      this.exercisePanel = null;
    }
    this.exercisePanelOpen = false;
  }

  /**
   * GĐ61: ask before eating rotten food (Zomboid marks it rotten in
   * the tooltip — eating it by accident is not an option). Same
   * centered-panel pattern as the exercise panel; the game does NOT
   * pause while it is open. Confirming re-runs useItem with the
   * confirmedRotten flag, after checking the item is still in the bag
   * (it could have been dropped while the panel was open).
   */
  private openRottenConfirm(inst: ItemInstance): void {
    this.closeAllOverlays();
    this.rottenConfirmOpen = true;
    this.pendingRotten = inst;
    const def = itemDef(inst);
    const w = this.scale.width;
    const h = this.scale.height;
    const pw = Math.min(480, w - 24);
    const ph = 190;
    const px = Math.round((w - pw) / 2);
    const py = Math.round((h - ph) / 2);
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(1810);
    this.rottenConfirmPanel = c;
    c.add(this.add.rectangle(0, 0, w, h, 0x0a0a0a, 0.6).setOrigin(0, 0));
    c.add(this.add.rectangle(px, py, pw, ph, 0x1b201c, 0.96).setOrigin(0, 0).setStrokeStyle(2, 0xa48882));
    c.add(
      this.add.text(px + 14, py + 12, 'Món này đã thối!', {
        fontFamily: UI_FONT,
        fontSize: '16px',
        color: '#ff9d7a',
      }),
    );
    c.add(
      this.add.text(
        px + 14,
        py + 40,
        `${def.name} đã hỏng hoàn toàn — ăn vào sẽ ngộ độc\n(buồn nôn, có thể nôn mửa, nặng thì mất máu).\nĂn thật không?`,
        { fontFamily: UI_FONT, fontSize: '14px', color: '#e8e0d8' },
      ),
    );
    const eatBtn = this.add
      .text(px + 14, py + ph - 48, 'Ăn thật', {
        fontFamily: UI_FONT,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: '#7a3830',
        padding: { x: 12, y: 8 },
      })
      .setScrollFactor(0) // GĐ53: con interactive của container SF0 vẫn cần SF0 riêng
      .setInteractive({ useHandCursor: true });
    eatBtn.on('pointerdown', () => {
      const target = this.pendingRotten;
      this.closeRottenConfirm();
      if (!target || !this.inventory.items.includes(target)) {
        this.showNotice('Món đó không còn trong túi nữa');
        return;
      }
      this.useItem(target, { confirmedRotten: true });
    });
    c.add(eatBtn);
    const noBtn = this.add
      .text(px + 110, py + ph - 48, 'Thôi [Esc]', {
        fontFamily: UI_FONT,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: '#48563a',
        padding: { x: 12, y: 8 },
      })
      .setScrollFactor(0) // GĐ53: xem eatBtn ở trên
      .setInteractive({ useHandCursor: true });
    noBtn.on('pointerdown', () => this.closeRottenConfirm());
    c.add(noBtn);
  }

  private closeRottenConfirm(): void {
    if (this.rottenConfirmPanel) {
      this.rottenConfirmPanel.destroy();
      this.rottenConfirmPanel = null;
    }
    this.rottenConfirmOpen = false;
    this.pendingRotten = null;
  }

  /**
   * GĐ62: pick a wake hour on the alarm clock (Zomboid: the alarm wakes
   * you even if you are still tired). Same centered-panel pattern as
   * the exercise panel; the game does NOT pause while it is open.
   * Hours 04:00–10:00 (brief) — the "no alarm" row sleeps with the
   * default 07:00 wake, and the last hour picked is remembered (saved)
   * and marked. A daytime nap never opens this panel (see trySleep).
   */
  private openAlarmPanel(): void {
    this.closeAllOverlays();
    this.alarmPanelOpen = true;
    const w = this.scale.width;
    const h = this.scale.height;
    const pw = Math.min(480, w - 24);
    const rows = ALARM_HOUR_MAX - ALARM_HOUR_MIN + 1; // 7 hours
    const ph = 118 + rows * 42;
    const px = Math.round((w - pw) / 2);
    const py = Math.round((h - ph) / 2);
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(1810);
    this.alarmPanel = c;
    c.add(this.add.rectangle(0, 0, w, h, 0x0a0a0a, 0.6).setOrigin(0, 0));
    c.add(this.add.rectangle(px, py, pw, ph, 0x1b201c, 0.96).setOrigin(0, 0).setStrokeStyle(2, 0x82a488));
    c.add(
      this.add.text(px + 14, py + 12, 'Đặt báo thức', {
        fontFamily: UI_FONT,
        fontSize: '16px',
        color: '#ffe082',
      }),
    );
    c.add(
      this.add.text(px + 14, py + 34, 'Dậy đúng giờ dù còn mệt (chuông kêu, zombie nghe thấy)', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#b8c8b8',
      }),
    );
    const closeBtn = this.add
      .text(px + pw - 14, py + 10, 'Hủy [Esc]', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: '#7a3830',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0) // GĐ53: con interactive của container SF0 vẫn cần SF0 riêng (hit-test dùng SF của object, không kế thừa)
      .setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeAlarmPanel());
    c.add(closeBtn);
    let ry = py + 62;
    for (let hour = ALARM_HOUR_MIN; hour <= ALARM_HOUR_MAX; hour++) {
      const isDefault = hour === (this.alarmHour ?? ALARM_DEFAULT_HOUR);
      const row = this.add
        .text(px + 14, ry, `Dậy lúc ${String(hour).padStart(2, '0')}:00${isDefault ? '  (lần trước)' : ''}`, {
          fontFamily: UI_FONT,
          fontSize: '15px',
          color: '#ffffff',
          backgroundColor: '#48563a',
          padding: { x: 10, y: 7 },
        })
        .setInteractive({ useHandCursor: true })
        .setScrollFactor(0); // GĐ53: SF0 riêng cho con interactive (xem closeBtn panel này)
      row.on('pointerdown', () => {
        this.closeAlarmPanel();
        this.startSleep(hour);
      });
      c.add(row);
      ry += 42;
    }
    const noAlarm = this.add
      .text(px + 14, ry, 'Ngủ không báo thức (dậy 07:00)', {
        fontFamily: UI_FONT,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: '#48563a',
        padding: { x: 10, y: 7 },
      })
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0); // GĐ53: SF0 riêng cho con interactive (xem closeBtn panel này)
    noAlarm.on('pointerdown', () => {
      this.closeAlarmPanel();
      this.startSleep(null);
    });
    c.add(noAlarm);
  }

  private closeAlarmPanel(): void {
    if (this.alarmPanel) {
      this.alarmPanel.destroy();
      this.alarmPanel = null;
    }
    this.alarmPanelOpen = false;
  }

  /** Start one set (resuming from the reps already done, if any). */
  private startExerciseSet(id: ExerciseId): void {
    const def = EXERCISES[id];
    const chk = canStartSet(this.exercise, id, this.clockMin);
    if (!chk.ok) {
      this.showNotice(chk.reason ?? 'Không tập được');
      return;
    }
    const done = this.exercise.progress[id] ?? 0;
    const { total, left } = setSeconds(done);
    const label =
      done > 0
        ? `Tập ${def.name} (tiếp tục ${Math.round(done * 100)}%)`
        : `Tập ${def.name} (${EXERCISE.repsPerSet} lần)`;
    this.startTimed({ kind: 'exercise', label, total, left, exerciseId: id });
  }

  // --- GĐ8: TV / rain collector / generator interactions -----------------
  /** E at a TV: watch the current Life-and-Living show (timed action),
   * or a notice telling when the next show airs. */
  private tryWatchTv(bIdx: number): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (!this.isBuildingPowered(bIdx)) {
      this.showNotice('Ti vi không có điện — cần máy phát điện hoặc chờ có điện lại.');
      return;
    }
    const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
    const show = tvShowAt(hour);
    if (!show) {
      // GĐ45: no show on — watch the first unwatched tape in the
      // inventory instead (Zomboid: tapes play on any TV with
      // power). A show airing takes priority: tapes can wait an
      // hour, a live show cannot. Tapes the player cannot gain XP
      // from (already watched, or skill at the media cap) are
      // never offered — firstUnwatchedVhs skips them.
      const tape = firstUnwatchedVhs(
        this.inventory.items.map((it) => it.defId),
        this.vhsWatched,
        (skill) => skillLevel(this.character.skills, skill) < VHS_MAX_LEVEL,
      );
      if (tape) {
        const inst = this.inventory.items.find((it) => it.defId === tape.defId);
        const def = inst ? itemDef(inst) : undefined;
        if (inst && def?.vhsSkill !== undefined) {
          const totalSec = VHS_WATCH_MIN / SURVIVAL.minPerRealSec;
          const done = this.vhsProgress[inst.defId] ?? 0;
          const left = totalSec * (1 - done);
          const label = done > 0 ? `Xem ${def.name} (tiếp tục ${Math.round(done * 100)}%)` : `Xem ${def.name}`;
          this.startTimed({ kind: 'watchVhs', label, total: totalSec, left, vhs: inst });
          return;
        }
      }
      const next = nextTvShow(hour);
      this.showNotice(`Hiện không có chương trình. Chương trình tiếp theo: ${next.name} lúc ${next.hour}:00.`);
      return;
    }
    // the show runs 1 game-hour (60 min = 150 real seconds at 0.4 min/s)
    const endMin = (Math.floor(this.clockMin / 60) + 1) * 60;
    const leftMin = endMin - this.clockMin;
    const totalSec = leftMin / SURVIVAL.minPerRealSec;
    this.startTimed({
      kind: 'watch',
      label: `Đang xem: ${show.name}`,
      total: totalSec,
      left: totalSec,
      tvSkill: show.skill as SkillId,
      tvStartMin: this.clockMin,
    });
  }

  /** XP for watching a TV show: 15 for a full hour, proportional if cut short. */
  private grantWatchXp(skill: SkillId, startMin: number): void {
    const watched = Math.min(60, Math.max(0, this.clockMin - startMin));
    const xp = Math.round((TV_XP * watched) / 60);
    if (xp > 0) {
      this.gainSkillXp(skill, xp);
      this.showNotice(`Đã xem ti vi: +${xp} XP ${SKILL_NAME[skill]}`);
    }
  }

  /** What the player would put into the composter right now: the
   * first rotten food item in the inventory, else dry leaves, else
   * null. Rotten food first — it is the primary compost input. */
  private compostInputChoice(): { kind: 'food' | 'leaves'; name: string; inst: ItemInstance } | null {
    for (const it of this.inventory.items) {
      const def = itemDef(it);
      if (def.kind === 'food' && def.shelfLifeMin && freshnessOf(def, it.bornMin, this.clockMin, it.fridgeMin) <= 0) {
        return { kind: 'food', name: 'đồ thối', inst: it };
      }
    }
    for (const it of this.inventory.items) {
      if (it.defId === 'dry_leaves') return { kind: 'leaves', name: 'lá khô', inst: it };
    }
    return null;
  }

  /** E at a composter bin: take ready compost first (if any), else
   * add rotten food / dry leaves, else show the state. One action
   * per E press — the pill label always names what E will do. */
  private useComposter(idx: number): void {
    const b = this.built[idx];
    if (!b || b.kind !== 'composter' || !b.compost) return;
    const st = compostStatus(b.compost, this.clockMin);
    if (st.ready > 0) {
      const inst = makeItem('compost', this.clockMin);
      if (!this.inventory.add(inst)) {
        this.showNotice('Túi đã đầy — không lấy được phân compost');
        return;
      }
      takeCompost(b.compost, this.clockMin);
      this.showNotice(`Đã lấy 1 phân compost (còn ${st.ready - 1} trong thùng)`);
      if (this.invOpen) this.buildPanel();
      return;
    }
    const input = this.compostInputChoice();
    if (input && canAddCompostInput(b.compost)) {
      this.inventory.removeItem(input.inst);
      addCompostInput(b.compost, input.kind, this.clockMin);
      this.showNotice(`Đã bỏ ${input.name} vào thùng ủ — thành phân sau ${COMPOST.compostDays} ngày`);
      if (this.invOpen) this.buildPanel();
      return;
    }
    if (!canAddCompostInput(b.compost)) {
      this.showNotice(`Thùng ủ đã đầy (${st.inputs}/${st.cap}) — chờ phân chín rồi lấy ra`);
      return;
    }
    this.showNotice('Thùng ủ đang trống — cần đồ thối (hỏng 100%) hoặc lá khô (nhặt gần cây)');
  }

  /** E at a rain collector: fill the watering can, else take a bottle. */
  private useCollector(idx: number): void {
    const b = this.built[idx];
    if (!b || b.kind !== 'collector') return;
    const water = b.water ?? 0;
    if (water <= 0) {
      this.showNotice('Thùng hứng nước mưa đang trống — chờ trời mưa.');
      return;
    }
    const can = this.nearestCan();
    if (can && (can.water ?? 0) < (itemDef(can).waterCap ?? 0)) {
      const need = (itemDef(can).waterCap ?? 0) - (can.water ?? 0);
      const take = Math.min(need, water);
      can.water = (can.water ?? 0) + take;
      b.water = water - take;
      this.showNotice(`Đã đổ đầy bình tưới (${take} đơn vị nước mưa)`);
      if (this.plotOpen) this.buildPlotPanel();
      return;
    }
    // GĐ10: the collector gives RAINWATER now, not clean water — it
    // must be boiled at a stove first (see useItem + 'Đun nước mưa').
    const bottle = makeItem('rainwater', this.clockMin);
    if (!this.inventory.add(bottle)) {
      this.showNotice('Túi đã đầy — không lấy được chai nước');
      return;
    }
    b.water = water - 1;
    this.showNotice('Đã lấy 1 chai nước mưa (cần đun sôi trước khi uống)');
    if (this.invOpen) this.buildPanel();
  }

  /** Nearest building whose door opening is within `reach` metres of
   * the player (null when none) — GĐ14 sensor placement reuses the
   * eye-fix4 door-reach test and the updateInteract spatial grid. */
  private nearestDoorIdx(reach: number): number | null {
    const px = this.player.x;
    const py = this.player.y;
    const cx = Math.floor(px / CELL);
    const cy = Math.floor(py / CELL);
    let best: number | null = null;
    let bestD = Infinity;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const i of this.buildingGrid.get(this.gridKey(gx, gy)) ?? []) {
          const d = distToDoorOpening(px, py, this.getDoor(i));
          if (d < reach && d < bestD) {
            best = i;
            bestD = d;
          }
        }
      }
    }
    return best;
  }

  /** E at a generator: pour in all the gasoline carried (up to the cap)
   * and switch it on; E again switches it off. */
  private useGenerator(idx: number): void {
    const g = this.generators[idx];
    if (!g) return;
    // GĐ14: a worn-out generator (condition 0) cannot start — repair it
    // (Electrical 3 + scrap metal + wire, timed; faster and better by
    // Electrical level). The parts are consumed when the repair
    // finishes (like crafting), so dropping them mid-repair fails it.
    if (genCondition(g) <= 0) {
      const lv = skillLevel(this.character.skills, 'electrical');
      if (lv < ELECTRICAL.genRepairMinLevel) {
        this.showNotice(`Máy phát đã hỏng — cần Điện cấp ${ELECTRICAL.genRepairMinLevel} mới sửa được`);
        return;
      }
      if (countOfDef(this.inventory, 'scrap_metal') < 1 || countOfDef(this.inventory, 'wire') < 1) {
        this.showNotice('Sửa máy phát cần 1 kim loại phế liệu + 1 dây điện');
        return;
      }
      if (this.timed) {
        this.showNotice('Đang làm việc khác — đợi xong đã');
        return;
      }
      const secs = ELECTRICAL.genRepairTimeSec * electricalTimeMult(lv);
      this.startTimed({
        kind: 'repairGen',
        label: 'Đang sửa máy phát điện',
        total: secs,
        left: secs,
        genIdx: idx,
      });
      return;
    }
    if (g.on) {
      g.on = false;
      this.showNotice('Đã tắt máy phát điện');
      return;
    }
    // off: pour every gasoline can carried into the tank (up to the cap)
    let poured = 0;
    while (g.fuel < GENERATOR.fuelCap) {
      const gas = this.inventory.items.find((it) => it.defId === 'gasoline');
      if (!gas) break;
      this.inventory.removeItem(gas);
      g.fuel += 1;
      poured++;
    }
    if (poured > 0) {
      this.showNotice(`Đã đổ ${poured} xăng vào máy phát (${g.fuel.toFixed(1)}/${GENERATOR.fuelCap})`);
      if (this.invOpen) this.buildPanel();
    }
    if (g.fuel <= 0) {
      this.showNotice('Máy phát hết xăng — cần xăng trong túi để đổ.');
      return;
    }
    g.on = true;
    this.genNoiseT = 0; // hum immediately (zombies will hear it)
    this.showNotice('Đã bật máy phát điện — nhà trong vòng 20m có điện trở lại (nhưng ồn, zombie sẽ nghe thấy!)');
  }

  private toggleDoor(bIdx: number): void {
    // GĐ4: a barricaded door cannot be opened until the planks are
    // removed; a broken door stays open for good
    // GĐ14: steel plates bar the door too (they are cut off first)
    if (this.doorMetal(bIdx) > 0) {
      this.showNotice('Cửa đã chắn thép — gỡ tấm thép [N] trước');
      return;
    }
    if (this.doorPlanks(bIdx) > 0) {
      this.showNotice('Cửa đã chắn ván — gỡ ván [N] trước');
      return;
    }
    if (this.isDoorBroken(bIdx)) {
      this.showNotice('Cửa đã hỏng');
      return;
    }
    if (this.isDoorOpen(bIdx)) {
      // cannot shut a door on someone standing in the doorway
      // (player or zombie) — Zomboid doors need a clear swing
      if (!this.doorPassageClear(bIdx)) {
        this.showNotice('Cửa bị chặn!');
        return;
      }
      this.doorOpen.set(bIdx, false);
      // GĐ3: slamming a door shut is loud (15m)
      const door = this.getDoor(bIdx);
      this.emitNoise('door', door.mid.x, door.mid.y);
      // GĐ10: the slam
      this.sfx.door(false);
      this.showNotice('Đã đóng cửa');
    } else {
      this.doorOpen.set(bIdx, true);
      // GĐ3: opening a door (creak + thud) also carries (15m)
      const door = this.getDoor(bIdx);
      this.emitNoise('door', door.mid.x, door.mid.y);
      // GĐ10: the creak
      this.sfx.door(true);
      this.showNotice('Đã mở cửa');
      // fix-tutorial-rebind (B5): bước 1 — mở cửa nhà gần nhất.
      this.onTutorialEvent('open_door');
      // GĐ13: opening the door of an alarmed house from outside may
      // set off its burglar alarm (power + first entry only)
      this.maybeTriggerAlarm(bIdx);
    }
  }

  // --- fix-tutorial-rebind (B5): nhiệm vụ mở đầu 5 bước --------------
  /**
   * 1 sự kiện game vừa xảy ra có thể là 1 bước tutorial (mở cửa / lấy
   * đồ / ăn / chắn ván / ngủ). Chỉ bước HIỆN TẠI mới tick (xem
   * completeTutorialStep); xong cả 5 thì chúc mừng ngắn gọn rồi ẩn
   * hẳn panel. Tiến độ lưu vào save qua collectSaveData.
   */
  private onTutorialEvent(stepId: TutorialStepId): void {
    if (!this.tutorial.active) return;
    const next = completeTutorialStep(this.tutorial, stepId);
    if (next === this.tutorial) return;
    this.tutorial = next;
    if (this.tutorial.completed) {
      this.showNotice('Chúc mừng! Bạn đã biết những việc đầu tiên cần làm — chúc sống sót lâu!');
    }
    this.buildTutorialPanel();
  }

  /** Nhãn phím hiện tại của 1 mã mặc định (vd E đã đổi sang F thì hiện
   *  "F") — panel tutorial luôn đúng với phím người chơi đang dùng. */
  private tutorialKeyLabel(code: string): string {
    return keyLabel(resolveKeyCode(this.keymap, code));
  }

  /** (Re)build panel nhiệm vụ mở đầu — dưới cụm HUD trái. Không active
   *  (save cũ / đã xong cả 5) thì hủy panel, không hiện lại. Vị trí
   *  theo uiWorldRect nên HUD dài thêm (radio / súng) panel tự dời
   *  xuống — đặt vị trí thật trong layoutDimOverlays() mỗi frame. */
  private buildTutorialPanel(): void {
    if (this.tutorialPanel) {
      this.tutorialPanel.destroy(true);
      this.tutorialPanel = null;
    }
    if (!this.tutorial.active) return;
    const W = 360;
    const ROW_H = 20;
    const H = 30 + TUTORIAL_STEPS.length * ROW_H + 10;
    const c = this.add
      .container(0, 0)
      .setScrollFactor(0)
      .setDepth(1000);
    this.tutorialPanel = c;
    const mkText = (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string },
    ): Phaser.GameObjects.Text =>
      this.add
        .text(x, y, text, {
          fontFamily: UI_FONT,
          fontSize: style.fontSize ?? '14px',
          color: style.color ?? '#ffffff',
          padding: { x: 6, y: 3 },
        })
        .setScrollFactor(0);
    c.add(this.add.rectangle(0, 0, W, H, 0x141414, 0.9).setOrigin(0, 0));
    c.add(this.add.rectangle(0, 0, W, H).setOrigin(0, 0).setStrokeStyle(1, 0x8a8a8a));
    const cur = tutorialCurrentStep(this.tutorial);
    c.add(mkText(10, 6, `Nhiệm vụ mở đầu (${this.tutorial.done.length}/5)`, { fontSize: '14px', color: '#ffd75e' }));
    TUTORIAL_STEPS.forEach((step, i) => {
      const done = this.tutorial.done.includes(step.id);
      const isCur = cur?.id === step.id;
      const keys = step.keyCodes.map((k) => `[${this.tutorialKeyLabel(k)}]`).join(' ');
      const mark = done ? '✓' : isCur ? '►' : '○';
      c.add(
        mkText(10, 30 + i * ROW_H, `${mark} ${i + 1}. ${step.title}${keys ? ` ${keys}` : ''}`, {
          fontSize: '14px',
          color: done ? '#7ad07a' : isCur ? '#ffd75e' : '#aaaaaa',
        }),
      );
    });
  }

  /**
   * GĐ13: try to set off this house's burglar alarm. Called only when
   * the player OPENS a closed door with E — the only entry path in
   * the game (there is no window-breaking / force-entry action).
   * The player gets no warning: an alarmed house looks exactly like
   * any other from outside. Once triggered the alarm is spent.
   */
  private maybeTriggerAlarm(bIdx: number): void {
    const playerInside = this.insideBuilding(this.player.x, this.player.y) === bIdx;
    if (
      !alarmShouldTrigger({
        alarmed: isHouseAlarmed(this.runSeed, bIdx),
        triggered: this.alarms.triggered.has(bIdx),
        doorWasOpen: false, // toggleDoor only reaches here from closed
        playerInside,
        powered: this.isBuildingPowered(bIdx),
      })
    ) {
      return;
    }
    this.alarms.triggered.add(bIdx);
    this.alarms.active = { bIdx, endMin: this.clockMin + ALARM.durationMin };
    this.alarmNoiseT = 0; // wail immediately (next tick re-emits)
    const door = this.getDoor(bIdx);
    // the noise source is the HOUSE (door), not the player — zombies
    // investigate the house even if the player runs away at once
    this.emitNoise('alarm', door.mid.x, door.mid.y);
    this.sfx.setAlarmLevel(this.alarmLevelFor(bIdx));
    this.showNotice('BÁO ĐỘNG! Còi báo động hú vang — zombie khắp khu phố sẽ kéo tới!');
  }

  /** Siren loudness for the active alarm: full at the door, silent
   * beyond ALARM.hearDist. */
  private alarmLevelFor(bIdx: number): number {
    const door = this.getDoor(bIdx);
    const d = Math.hypot(door.mid.x - this.player.x, door.mid.y - this.player.y);
    return alarmHearLevel(d);
  }

  /** Deterministic per-run seed for a container's first loot roll
   * (GĐ2). The refill roll (GĐ13) derives from this seed + the
   * refill game-time, so every refill re-rolls fresh. */
  private containerSeed(bIdx: number, furnId: string): number {
    const n = Number(furnId.slice(1)) || 0;
    return (this.runSeed ^ (bIdx * 7919) ^ (n * 104729)) >>> 0;
  }

  /** Loot for a container: rolled once per run (seeded), then kept.
   * Keyed by the furniture's STABLE id (GĐ4): the old index-based key
   * shifted whenever a piece of furniture was dismantled.
   * GĐ11: a container inside a police station rolls from the police
   * armoury table (POLICE_LOOT) instead of its normal table — the
   * police are THE gun source on this map (no gun store in the OSM
   * data); the difficulty padding rolls the same table.
   * GĐ13: a shelf/desk inside a school rolls from the school table
   * (SCHOOL_LOOT) — schools are THE book source (48 on the map);
   * other containers in a school keep their normal table.
   * GĐ14: a shelf/desk/counter inside a workshop (commercial /
   * industrial) rolls from the workshop table (WORKSHOP_LOOT) —
   * workshops are THE welding-gear source (23 commercial on the map). */
  private lootFor(bIdx: number, furnId: string): ItemInstance[] {
    const key = lootKey(bIdx, furnId);
    let items = this.containerLoot.get(key);
    if (!items) {
      const it = this.getInterior(bIdx);
      const f = it.furniture.find((x) => x.id === furnId);
      const type: ContainerType = f?.container ?? 'desk';
      const seed = this.containerSeed(bIdx, furnId);
      const isSchool = this.map.buildings[bIdx]?.cat === 'school';
      // GĐ11: police buildings loot guns/ammo (exact line pinned by
      // check_firearms). GĐ13: schools loot books from shelf/desk.
      // GĐ14: workshops loot welding gear from shelf/desk/counter.
      let override = this.policeBuildings.has(bIdx) ? POLICE_LOOT : undefined;
      if (!override && this.safehouseByBuilding.has(bIdx)) override = SAFEHOUSE_LOOT;
      if (!override && isSchool && (type === 'shelf' || type === 'desk')) override = SCHOOL_LOOT;
      if (
        !override &&
        isWorkshopBuilding(this.map.buildings[bIdx]?.cat ?? '') &&
        (type === 'shelf' || type === 'desk' || type === 'counter')
      )
        override = WORKSHOP_LOOT;
      // GĐ19: Hanoi 1993 landmark loot tables (market / clinic / bike_shop)
      if (!override) {
        const lm = this.landmarksByBuilding.get(bIdx);
        if (lm) {
          const lmTable = landmarkLootTable(lm.kind);
          if (lmTable) override = lmTable;
        }
      }
      // GĐ5: stamp the loot with the current clock — perishables rot
      // from the moment they are looted, not from the run start.
      items = rollLoot(type, mulberry32(seed), this.clockMin, override);
      // GĐ10: difficulty — loot rarity (Easy finds more, Hard finds
      // less). Trim random items, or pad by rolling the same table
      // again; an empty roll stays empty.
      // GĐ16: block — dense blocks roll more per container, sparse
      // blocks less (blockLootMult, container-weighted mean 1.0, so
      // the map-wide total moves only by the clamp effect).
      const blockId = this.buildingBlock[bIdx] ?? null;
      const target = lootCountScaled(
        items.length,
        this.difficulty.lootMult * (blockId ? blockLootMult(blockId) : 1),
      );
      const rng2 = mulberry32((seed ^ 0x5f3759df) >>> 0);
      while (items.length > target) items.splice(Math.floor(rng2() * items.length), 1);
      while (items.length < target) {
        const extra = rollLoot(type, rng2, this.clockMin, override);
        if (extra.length === 0) break;
        items.push(...extra.slice(0, target - items.length));
      }
      this.containerLoot.set(key, items);
    }
    return items;
  }

  /** GĐ13: record that the player took an item from a world
   * furniture container — the 7-day respawn timer starts (or
   * re-starts, if the container was looted before) from this
   * game-time. Only called for furniture containers (the caller
   * guards on openContainer); built crates and car trunks never
   * reach here, so player storage can never refill. */
  private markContainerLooted(bIdx: number, furnId: string): void {
    const it = this.getInterior(bIdx);
    const f = it.furniture.find((x) => x.id === furnId);
    if (!f) return; // furniture gone — nothing to track
    const key = lootKey(bIdx, furnId);
    const prev = this.containerLooted.get(key);
    this.containerLooted.set(key, {
      lootedAt: this.clockMin,
      refilledAt: prev?.refilledAt ?? null,
      x: f.x,
      y: f.y,
    });
  }

  /** GĐ13: loot-respawn sweep — once per game-hour (runs while asleep
   * and driving too: the clock is game-time, so sleeping counts
   * toward the 7 days). A container looted 7+ game-days ago refills
   * with a fresh reduced roll, but only when the player is far away
   * (>60m), not in the same building, and the container is not open
   * — the refill is invisible and fair (Zomboid: loot respawns out
   * of sight). */
  private tickLootRespawn(): void {
    const { day, hour } = clockParts(this.clockMin);
    const hourKey = day * 24 + hour;
    if (hourKey === this.lastLootRespawnHour) return;
    this.lastLootRespawnHour = hourKey;
    if (this.containerLooted.size === 0) return;
    const openKey = this.openContainer ? lootKey(this.openContainer.building, this.openContainer.furn) : null;
    for (const [key, rec] of this.containerLooted) {
      if (!canRefill(rec, key, this.clockMin, this.player.x, this.player.y, this.currentBuilding, openKey)) continue;
      this.refillContainer(key, rec);
    }
  }

  /** GĐ13: refill one due container with a fresh reduced roll from
   * its SAME loot table (police stations keep the armoury table).
   * The refilled roll REPLACES the old contents (leftovers
   * included) — one refill per loot, nothing stacks. An empty roll
   * does NOT consume the refill slot (the container stays due and
   * retries next window), so a container can never brick itself
   * empty. */
  private refillContainer(key: string, rec: LootedContainer): void {
    const parsed = parseLootKey(key);
    if (!parsed) {
      this.containerLooted.delete(key);
      return;
    }
    const it = this.getInterior(parsed.bIdx);
    const f = it.furniture.find((x) => x.id === parsed.furnId);
    if (!f || !f.container) {
      // furniture dismantled (or was never a container): drop the
      // record and its stale loot entry
      this.containerLooted.delete(key);
      this.containerLoot.delete(key);
      return;
    }
    const type = f.container;
    // GĐ14: the refill rolls from the SAME table as the first roll
    // (police / school / workshop) — GĐ13's refill only knew the
    // police table, so a school shelf refilled from its normal table.
    let override = this.policeBuildings.has(parsed.bIdx) ? POLICE_LOOT : undefined;
    if (
      !override &&
      this.map.buildings[parsed.bIdx]?.cat === 'school' &&
      (type === 'shelf' || type === 'desk')
    )
      override = SCHOOL_LOOT;
    if (
      !override &&
      isWorkshopBuilding(this.map.buildings[parsed.bIdx]?.cat ?? '') &&
      (type === 'shelf' || type === 'desk' || type === 'counter')
    )
      override = WORKSHOP_LOOT;
    const rng = mulberry32(refillSeed(this.containerSeed(parsed.bIdx, parsed.furnId), this.clockMin));
    let items = rollLoot(type, rng, this.clockMin, override);
    // 60% of the normal roll, then the difficulty loot multiplier —
    // the same trim/pad as the first roll in lootFor (GĐ16: the block
    // multiplier applies to refills too — same container, same block).
    const blockId = this.buildingBlock[parsed.bIdx] ?? null;
    const target = refillTargetCount(
      items.length,
      this.difficulty.lootMult * (blockId ? blockLootMult(blockId) : 1),
    );
    while (items.length > target) items.splice(Math.floor(rng() * items.length), 1);
    while (items.length < target) {
      const extra = rollLoot(type, rng, this.clockMin, override);
      if (extra.length === 0) break;
      items.push(...extra.slice(0, target - items.length));
    }
    if (items.length === 0) return; // empty refill: slot stays open, retries next window
    this.containerLoot.set(key, items);
    rec.refilledAt = this.clockMin;
  }

  private openContainerAt(bIdx: number, furnId: string): void {
    this.lootFor(bIdx, furnId); // roll now (first open)
    this.openContainer = { building: bIdx, furn: furnId };
    this.openCrate = null;
    this.openCar = null; // GĐ9: only one container at a time
    this.invOpen = true;
    this.selPanel = 'cont';
    this.selIndex = 0;
    this.scrollOffset = 0;
    // GĐ10: the loot rustle
    this.sfx.rustle();
    this.buildPanel();
  }

  /** GĐ4: open a built crate (same two-column panel as furniture). */
  private openCrateAt(crateIdx: number): void {
    this.openCrate = crateIdx;
    this.openContainer = null;
    this.openCar = null; // GĐ9: only one container at a time
    this.invOpen = true;
    this.selPanel = 'cont';
    this.selIndex = 0;
    this.scrollOffset = 0;
    this.buildPanel();
  }

  /** GĐ13: open a corpse (same two-column panel as furniture / a
   * crate / a trunk — the loot lives on the corpse itself, so it
   * persists with the body for the whole run, across save/load). */
  private openCorpseAt(id: number): void {
    const c = this.corpses.find((x) => x.id === id);
    if (!c) return;
    this.openCorpse = id;
    this.openContainer = null;
    this.openCrate = null;
    this.openCar = null; // GĐ9: only one container at a time
    this.invOpen = true;
    this.selPanel = 'cont';
    this.selIndex = 0;
    this.scrollOffset = 0;
    // GĐ10: the loot rustle
    this.sfx.rustle();
    this.buildPanel();
  }

  /** Items of the currently open container (furniture, built crate, or
   * GĐ9: a car's trunk — the trunk array lives on the car itself, so
   * items persist with the car for the whole run). */
  private containerItems(): ItemInstance[] | null {
    if (this.openContainer) return this.lootFor(this.openContainer.building, this.openContainer.furn);
    if (this.openCrate !== null) return this.built[this.openCrate]?.loot ?? null;
    if (this.openCar !== null) return this.cars[this.openCar]?.trunk ?? null;
    // GĐ13: a corpse's loot (null when the body rotted away mid-panel —
    // the sweep closes the panel, this is the belt-and-braces guard)
    if (this.openCorpse !== null) return this.corpses.find((c) => c.id === this.openCorpse)?.loot ?? null;
    return null;
  }

  /** Title of the currently open container (right column of the panel). */
  private containerTitle(): string {
    if (this.openContainer) {
      const it = this.getInterior(this.openContainer.building);
      const f = it.furniture.find((x) => x.id === this.openContainer!.furn);
      return f?.container ? CONTAINER_NAME[f.container] : 'Tủ chứa đồ';
    }
    if (this.openCrate !== null) return 'Thùng gỗ';
    if (this.openCar !== null) {
      const c = this.cars[this.openCar];
      return c ? `Cốp xe (${CAR_TYPES[c.type].name})` : 'Cốp xe';
    }
    if (this.openCorpse !== null) {
      const c = this.corpses.find((x) => x.id === this.openCorpse);
      return c ? corpseTitle(c.type) : 'Xác zombie';
    }
    return 'Tủ chứa đồ';
  }

  private openInventory(): void {
    this.openContainer = null;
    this.openCrate = null;
    this.openCar = null; // GĐ9: the bag alone has no container
    this.placing = null; // GĐ4: opening the bag cancels placement mode
    this.invOpen = true;
    this.selPanel = 'inv';
    this.selIndex = 0;
    this.scrollOffset = 0;
    this.buildPanel();
  }

  private closeInventory(): void {
    this.invOpen = false;
    this.openContainer = null;
    this.openCrate = null;
    this.openCar = null; // GĐ9
    this.openCorpse = null; // GĐ13
    if (this.panel) {
      this.panel.destroy();
      this.panel = null;
    }
    this.panelRect = { x: 0, y: 0, w: 0, h: 0 };
  }

  /** Close every overlay (inventory, crafting, placement, sleep, timed). */
  private closeAllOverlays(): void {
    this.closeInventory();
    this.closeCraft();
    this.closeCook();
    this.closePlot();
    this.closeHealth();
    this.closeSkills();
    this.closeWorldMap();
    this.closeNpcDialog();
    this.closeColonyPanel();
    this.closeExercisePanel();
    this.closeRottenConfirm();
    this.closeAlarmPanel();
    // GĐ10: the pause overlay is an overlay too
    if (this.pausePanel) {
      this.pausePanel.destroy();
      this.pausePanel = null;
    }
    this.paused = false;
    this.placing = null;
    this.timed = null;
    this.hideTimedUi();
    if (this.sleeping) this.hideSleepOverlay();
    this.sleeping = false;
  }

  /** Any overlay panel open (inventory / craft / cook / plot / health / skills)? */
  private anyPanelOpen(): boolean {
    return (
      this.invOpen ||
      this.craftOpen ||
      this.cookOpen ||
      this.plotOpen !== null ||
      this.healthOpen ||
      this.skillsOpen ||
      this.worldMapOpen ||
      this.npcDialogOpen ||
      this.colonyPanelOpen ||
      this.exercisePanelOpen ||
      this.rottenConfirmOpen ||
      this.alarmPanelOpen ||
      this.victoryOpen
    );
  }

  private pointerOnPanel(x: number, y: number): boolean {
    const on = (r: { x: number; y: number; w: number; h: number }): boolean =>
      r.w > 0 && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    return (
      on(this.panelRect) ||
      on(this.craftPanelRect) ||
      on(this.cookPanelRect) ||
      on(this.plotPanelRect) ||
      on(this.healthPanelRect) ||
      on(this.skillsPanelRect) ||
      on(this.worldMapPanelRect) ||
      on(this.npcDialogRect) ||
      on(this.colonyPanelRect)
    );
  }

  // --- GĐ2: inventory panel --------------------------------------------------
  private useSelected(): void {
    if (this.selPanel !== 'inv') return;
    const inst = this.inventory.items[this.selIndex];
    if (inst) this.useItem(inst);
  }

  private equipSelected(): void {
    if (this.selPanel !== 'inv') return;
    const inst = this.inventory.items[this.selIndex];
    if (!inst) return;
    const def = itemDef(inst);
    if (def.kind === 'weapon') {
      if (isBroken(inst)) {
        this.showNotice(`${def.name} đã hỏng, không dùng được`);
        return;
      }
      this.equippedWeapon = inst;
      this.showNotice(`Đã cầm: ${def.name}`);
    } else if (def.kind === 'backpack') {
      this.inventory.equipBackpack(inst);
      this.showNotice(`Đã đeo: ${def.name} (+${def.capacity} kg)`);
    } else if (def.kind === 'clothing') {
      // GĐ8: wear as the outer layer (one at a time); selecting the
      // worn one again takes it off. Warmth protects against the cold.
      if (this.inventory.wornOuter === inst) {
        this.inventory.equipOuter(null);
        this.showNotice(`Đã cởi: ${def.name}`);
      } else {
        this.inventory.equipOuter(inst);
        // GĐ14: warmth is the EFFECTIVE warmth (torn clothes insulate
        // less, lined clothes more — see effectiveWarmth).
        const warm = effectiveWarmth(def, inst);
        this.showNotice(
          `Đã mặc: ${def.name} (+${Math.round(warm * 10) / 10} ấm${def.waterproof ? `, chống mưa ${def.waterproof}%` : ''}${inst.condition < 100 ? `, rách ${Math.round(inst.condition)}%` : ''}${inst.lined ? ', đã lót' : ''})`,
        );
      }
    } else {
      this.showNotice(`${def.name} không trang bị được`);
      return;
    }
    this.buildPanel();
  }

  /** GĐ14: start mending the selected garment (timed action). The
   * gate (Tailoring 1, needle, thread, actually torn) is checked
   * here so the button can explain why it cannot start. */
  private mendSelected(): void {
    if (this.selPanel !== 'inv') return;
    const inst = this.inventory.items[this.selIndex];
    if (!inst) return;
    const lv = skillLevel(this.character.skills, 'tailoring');
    const chk = canMend(this.inventory, inst, lv);
    if (!chk.ok) {
      this.showNotice(chk.reason);
      return;
    }
    this.startTimed({
      kind: 'mend',
      label: `Vá: ${itemDef(inst).name}`,
      total: TAILORING.mendTimeSec,
      left: TAILORING.mendTimeSec,
      target: inst,
    });
  }

  /** GĐ14: start lining the selected garment (timed action). */
  private lineSelected(): void {
    if (this.selPanel !== 'inv') return;
    const inst = this.inventory.items[this.selIndex];
    if (!inst) return;
    const lv = skillLevel(this.character.skills, 'tailoring');
    const chk = canLine(this.inventory, inst, lv);
    if (!chk.ok) {
      this.showNotice(chk.reason);
      return;
    }
    this.startTimed({
      kind: 'line',
      label: `Lót: ${itemDef(inst).name}`,
      total: TAILORING.lineTimeSec,
      left: TAILORING.lineTimeSec,
      target: inst,
    });
  }

  private dropSelected(): void {
    if (this.selPanel !== 'inv') return;
    const inst = this.inventory.items[this.selIndex];
    if (!inst) return;
    if (this.equippedWeapon === inst) this.equippedWeapon = null;
    this.inventory.removeItem(inst);
    // drop at the player's feet, slightly towards the facing direction
    this.groundItems.push({
      x: this.player.x + this.faceDir.x * 0.8,
      y: this.player.y + this.faceDir.y * 0.8,
      item: inst,
    });
    this.showNotice(`Đã bỏ: ${itemDef(inst).name}`);
    this.selIndex = Math.max(0, Math.min(this.selIndex, this.inventory.items.length - 1));
    this.buildPanel();
  }

  /** Enter: move the selected item to the other panel (or use it). */
  private transferSelected(): void {
    const contItems = this.containerItems();
    if (this.selPanel === 'cont' && contItems) {
      const inst = contItems[this.selIndex];
      if (!inst) return;
      if (!this.inventory.add(inst)) {
        this.showNotice('Túi đã đầy — không lấy được');
        return;
      }
      contItems.splice(this.selIndex, 1);
      // GĐ13: taking from a WORLD furniture container starts (or
      // re-starts) its 7-day respawn timer. Crates (openCrate) and
      // car trunks (openCar) set openContainer to null, so player
      // storage never reaches here.
      if (this.openContainer) this.markContainerLooted(this.openContainer.building, this.openContainer.furn);
      this.showNotice(`Đã lấy: ${itemDef(inst).name}`);
      // fix-tutorial-rebind (B5): bước 2 — lục tủ, lấy đồ.
      this.onTutorialEvent('loot');
      this.selIndex = Math.max(0, Math.min(this.selIndex, contItems.length - 1));
      this.buildPanel();
    } else if (this.selPanel === 'inv' && contItems) {
      const inst = this.inventory.items[this.selIndex];
      if (!inst) return;
      // GĐ9: a car's trunk has a weight limit by type — furniture
      // containers and built crates are unbounded (as before)
      if (this.openCar !== null) {
        const car = this.cars[this.openCar];
        if (car && trunkWeight(car) + itemDef(inst).weight > trunkCapacity(car.type) + 1e-9) {
          this.showNotice('Cốp xe đã đầy — không cất thêm được');
          return;
        }
      }
      if (this.equippedWeapon === inst) this.equippedWeapon = null;
      this.inventory.removeItem(inst);
      contItems.push(inst);
      this.showNotice(`Đã cất: ${itemDef(inst).name}`);
      this.selIndex = Math.max(0, Math.min(this.selIndex, this.inventory.items.length - 1));
      this.buildPanel();
    } else if (this.selPanel === 'inv') {
      this.useSelected();
    }
  }

  /** fix-interact-loot (B6): "Lấy tất cả" — chuyển hết đồ trong container
   *  đang mở vào túi, tôn trọng sức mang: món nào quá nặng thì bỏ qua
   *  (không chặn các món sau) và báo số món bỏ lại. Túi đầy hẳn thì
   *  không lấy được món nào. Không đóng băng thế giới (panel mở thì
   *  game vẫn chạy, như vanilla). */
  private transferAll(): void {
    const contItems = this.containerItems();
    if (!contItems || contItems.length === 0) return;
    let taken = 0;
    let skipped = 0;
    for (const inst of [...contItems]) {
      if (this.inventory.add(inst)) {
        const i = contItems.indexOf(inst);
        if (i >= 0) contItems.splice(i, 1);
        taken++;
      } else {
        skipped++;
      }
    }
    // GĐ13: lấy đồ khỏi tủ thế giới thì (re-)start timer hồi đồ 7 ngày
    if (taken > 0 && this.openContainer) {
      this.markContainerLooted(this.openContainer.building, this.openContainer.furn);
    }
    if (taken === 0) {
      this.showNotice('Túi đã đầy — không lấy được món nào');
    } else if (skipped > 0) {
      this.showNotice(`Đã lấy ${taken} món — ${skipped} món quá nặng, túi đầy`);
    } else {
      this.showNotice(`Đã lấy tất cả (${taken} món)`);
    }
    this.selIndex = Math.max(0, Math.min(this.selIndex, contItems.length - 1));
    this.buildPanel();
  }

  private itemLabel(inst: ItemInstance): string {
    const def = itemDef(inst);
    let s = `${def.name}  ${def.weight.toFixed(1)}kg`;
    // GĐ11: a stack shows its size (ammo) — the weight above is the
    // unit weight; the total is count x unit (see Inventory.weight)
    if (inst.count && inst.count > 1) s += `  (×${inst.count})`;
    // GĐ11: a gun shows its magazine ("7/15") and a jam ("(KẸT!)").
    // It does NOT show the "[Đang dùng]" marker: the HUD gun line
    // (visible whenever a gun is equipped) already shows the equipped
    // gun's name, magazine AND condition.
    // GĐ69: a WORN gun also shows its condition % in the bag — that
    // is the number donor-gun repair improves (GĐ82), and a spare
    // worn gun's condition is invisible on the HUD line (which only
    // covers the equipped gun). Only when < 100, so a mint gun's
    // label is unchanged — and never together with (KẸT!): a jam
    // only ever ROLLS below 50% condition, so (KẸT!) already says
    // "worn", and showing both would push the longest label past
    // the 330px column (check_ui). Clear the jam (R) and the %
    // reappears (a jammed gun repaired back above 50% keeps its jam
    // until cleared). GĐ82: the repair COUNT is deliberately NOT on
    // this label — the longest gun label already fills 38 of the 43
    // characters the 330px column fits, so a "(đã sửa N lần)" suffix
    // would overflow it. The 50/20/10 taper is visible where the
    // player decides instead: the "Gộp súng" preview shows the exact
    // gain ("Đang gộp súng (+37% độ bền)").
    if (def.isGun) {
      s += `  (${gunAmmo(inst)}/${def.magSize ?? 0})`;
      if (inst.jammed) s += '  (KẸT!)';
      else if (inst.condition < 100) s += `  (${Math.round(inst.condition)}%)`;
    } else {
      if (def.kind === 'weapon') {
        s += isBroken(inst) ? '  (Hỏng)' : `  (${Math.round(inst.condition)}%)`;
      }
      // GĐ14: torn clothes show their condition, a lined garment shows
      // it (only when torn / lined, to keep the label short).
      if (def.kind === 'clothing') {
        if (inst.condition < 100) s += `  (rách ${Math.round(inst.condition)}%)`;
        if (inst.lined) s += '  (Đã lót)';
      }
      if (this.equippedWeapon === inst) s += '  [Đang dùng]';
    }
    // GĐ13: a car key shows which car it opens (the car type — the
    // key item itself is the same for every car)
    if (inst.defId === 'car_key' && inst.carIdx !== undefined) {
      const c = this.cars[inst.carIdx];
      if (c) s += `  (${CAR_TYPES[c.type].name})`;
    }
    // GĐ57: a car battery shows its charge (the item's condition IS
    // the charge % — a looted one is 100%, one taken out of a car
    // keeps that car's charge).
    if (inst.defId === 'car_battery') {
      s += `  (Sạc ${Math.round(inst.condition)}%)`;
    }
    // GĐ71: a fire extinguisher shows its remaining sprays (5 per
    // canister, like the cleaning kit above).
    if (inst.defId === 'fire_extinguisher') {
      const left =
        typeof inst.uses === 'number' && Number.isFinite(inst.uses)
          ? Math.max(0, Math.floor(inst.uses))
          : EXTINGUISHER_USES;
      s += `  (còn ${left} lần)`;
    }
    // GĐ70: a worn rod shows its condition (the number a catch
    // wears down by 5 — at 0 the rod snaps). Only when < 100, like
    // a worn gun, so a mint rod's label is unchanged.
    if (inst.defId === 'fishing_rod' && inst.condition < 100) {
      s += `  (${Math.round(inst.condition)}%)`;
    }
    // GĐ5: freshness state for perishables; water level for the can
    // GĐ8: freshness accounts for time spent in a powered fridge
    if (def.shelfLifeMin) {
      const st = freshnessState(freshnessOf(def, inst.bornMin, this.clockMin, inst.fridgeMin));
      if (st) s += `  (${st})`;
    }
    if (def.waterCap) s += `  (Nước ${inst.water ?? 0}/${def.waterCap})`;
    if (this.inventory.wornBackpack === inst) s += '  [Đang đeo]';
    // GĐ8: the worn outer layer (jacket / sweater / raincoat)
    if (this.inventory.wornOuter === inst) s += '  [Đang mặc]';
    if (inst.defId === 'radio' && this.radioOn) s += '  [Đang bật]';
    // GĐ13: a skill book shows whether it has been read, or how much
    // of it was read before the read was interrupted.
    if (def.kind === 'book' && def.bookSkill !== undefined && def.bookVolume !== undefined) {
      if (isBookRead(this.booksRead, def.bookSkill, def.bookVolume)) s += '  (Đã đọc)';
      else {
        const done = this.readProgress[inst.defId] ?? 0;
        if (done > 0) s += `  (Đã đọc ${Math.round(done * 100)}%)`;
      }
    }
    // GĐ45: a VHS tape shows whether it has been watched, or how
    // much of it was watched before the watch was interrupted.
    if (def.kind === 'vhs' && def.vhsSkill !== undefined) {
      if (isVhsWatched(this.vhsWatched, def.vhsSkill)) s += '  (Đã xem)';
      else {
        const done = this.vhsProgress[inst.defId] ?? 0;
        if (done > 0) s += `  (Đã xem ${Math.round(done * 100)}%)`;
      }
    }
    // GĐ62: a newspaper / magazine shows whether it has been read, or
    // how much of it was read before the read was interrupted.
    if (def.kind === 'newspaper') {
      if (this.newspaperRead) s += '  (Đã đọc)';
      else {
        const done = this.pressProgress[inst.defId] ?? 0;
        if (done > 0) s += `  (Đã đọc ${Math.round(done * 100)}%)`;
      }
    }
    if (def.kind === 'magazine' && def.magazineSkill !== undefined) {
      if (isMagazineRead(this.magazinesRead, def.magazineSkill)) s += '  (Đã đọc)';
      else {
        const done = this.pressProgress[inst.defId] ?? 0;
        if (done > 0) s += `  (Đã đọc ${Math.round(done * 100)}%)`;
      }
    }
    return s;
  }

  /** (Re)build the whole inventory panel from current state. */
  private buildPanel(): void {
    if (this.panel) this.panel.destroy();
    // UI polish: 720px wide (was 620), 26px rows, 14px text — the old
    // 13px monospace rows crammed name + weight + durability + status
    // into 280px columns and clipped.
    // uiux-hud: the height adapts to the screen (min(440, H-16)) and
    // the visible row count follows it (12 rows at 881px, 9 at 390px)
    // instead of shrinking the panel — the text stays 14px.
    const W = INV_PANEL_W;
    const H = invPanelHeight(this.scale.height);
    // eye-fix3: scale-to-fit so the panel (and its "Đóng" button) stays
    // on-screen in portrait; 1 in landscape.
    const fit = fitPanelRect(this.scale.width, this.scale.height, W, H);
    this.panelRect = { x: fit.x, y: fit.y, w: fit.w, h: fit.h };
    const zp = this.screenToUiPoint(fit.x, fit.y);
    const c = this.add
      .container(zp.x, zp.y)
      .setScrollFactor(0)
      .setDepth(1500)
      .setScale(fit.fit / (this.cameras.main.zoom || 1));
    this.panel = c;
    const mkText = (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string; backgroundColor?: string },
    ): Phaser.GameObjects.Text =>
      this.add
        .text(x, y, text, {
          fontFamily: UI_FONT,
          fontSize: style.fontSize ?? '14px',
          color: style.color ?? '#ffffff',
          backgroundColor: style.backgroundColor,
          padding: { x: 6, y: 3 },
        })
        .setScrollFactor(0);
    // background + frame
    c.add(this.add.rectangle(0, 0, W, H, 0x141414, 0.96).setOrigin(0, 0));
    c.add(this.add.rectangle(0, 0, W, H).setOrigin(0, 0).setStrokeStyle(2, 0x8a8a8a));
    // title + close
    const inv = this.inventory;
    c.add(
      mkText(16, 12, `Túi đồ — ${inv.weight.toFixed(1)}/${inv.capacity.toFixed(1)} kg`, {
        fontSize: '16px',
        color: '#ffd75e',
      }),
    );
    const closeBtn = mkText(W - 110, 12, 'Đóng [I]', { fontSize: '14px', backgroundColor: '#8a3a26' });
    closeBtn.setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeInventory());
    c.add(closeBtn);
    // GĐ4: the open container's items (furniture container or built crate)
    const contItems = this.containerItems();
    // columns
    const ROW_H = PANEL_ROW_H;
    const VISIBLE = invVisibleRows(H);
    const rowsY = 66;
    const colW = 330;
    const leftX = 16;
    const rightX = 380;
    const drawRows = (
      x0: number,
      title: string,
      rows: string[],
      panel: 'inv' | 'cont',
    ): void => {
      c.add(mkText(x0, 40, title, { fontSize: '15px', color: '#9ac8e0' }));
      const start =
        this.selPanel === panel ? Math.max(0, Math.min(this.scrollOffset, Math.max(0, rows.length - VISIBLE))) : 0;
      const shown = rows.slice(start, start + VISIBLE);
      shown.forEach((row, i) => {
        const idx = start + i;
        const y = rowsY + i * ROW_H;
        if (this.selPanel === panel && idx === this.selIndex) {
          c.add(this.add.rectangle(x0 - 4, y - 2, colW + 8, ROW_H, 0x3a5a7a, 0.9).setOrigin(0, 0));
        }
        const t = mkText(x0, y, row, { fontSize: '14px' });
        t.setInteractive({ useHandCursor: true });
        t.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          this.selPanel = panel;
          // clamp the selection to this column's rows
          const maxIdx = panel === 'inv' ? this.inventory.items.length - 1 : (this.containerItems()?.length ?? 0) - 1;
          this.selIndex = Math.max(0, Math.min(idx, Math.max(0, maxIdx)));
          // fix-interact-loot (B6): Shift-click chuyển nhanh món này
          // sang bên kia (như Enter) thay vì chỉ chọn nó
          if ((pointer.event as MouseEvent | undefined)?.shiftKey) {
            this.transferSelected();
            return;
          }
          this.buildPanel();
        });
        c.add(t);
      });
      if (rows.length === 0) {
        c.add(mkText(x0, rowsY, '(Trống)', { fontSize: '14px', color: '#aaaaaa' }));
      } else if (rows.length - start > VISIBLE) {
        c.add(
          mkText(x0, rowsY + VISIBLE * ROW_H, `... ${rows.length - start - VISIBLE} món nữa (lăn chuột)`, {
            fontSize: '14px',
            color: '#aaaaaa',
          }),
        );
      }
    };
    drawRows(
      leftX,
      'Đồ mang theo',
      inv.items.map((it) => `${itemIconSpec(it.defId, itemDef(it).kind).badge} ${this.itemLabel(it)}`),
      'inv',
    );
    if (contItems) {
      drawRows(
        rightX,
        this.containerTitle(),
        contItems.map((item) => `${itemIconSpec(item.defId, itemDef(item).kind).badge} ${this.itemLabel(item)}`),
        'cont',
      );
    } else {
      c.add(mkText(rightX, 40, 'Tủ chứa đồ', { fontSize: '15px', color: '#9ac8e0' }));
      c.add(mkText(rightX, rowsY, '(Mở bằng phím E khi đứng\ngần tủ / kệ trong nhà)', { fontSize: '14px', color: '#aaaaaa' }));
    }
    // action buttons for the selected inventory row
    const btnY = rowsY + VISIBLE * ROW_H + 8;
    const mkBtn = (x: number, label: string, cb: () => void): void => {
      const b = mkText(x, btnY, label, { fontSize: '14px', backgroundColor: '#4a6a8a' });
      b.setInteractive({ useHandCursor: true });
      b.on('pointerdown', cb);
      c.add(b);
    };
    if (this.selPanel === 'inv') {
      const inst = inv.items[this.selIndex];
      if (inst) {
        const def = itemDef(inst);
        let bx = leftX;
        if (def.kind === 'food' || def.kind === 'drink' || def.kind === 'medical') {
          mkBtn(bx, 'Dùng [U]', () => this.useSelected());
          bx += 92;
        }
        // GĐ13: a skill book is "used" by reading it (timed action).
        if (def.kind === 'book') {
          mkBtn(bx, 'Đọc [U]', () => this.useSelected());
          bx += 92;
        }
        // GĐ62: a newspaper / magazine is "used" by reading it (timed action).
        if (def.kind === 'newspaper' || def.kind === 'magazine') {
          mkBtn(bx, 'Đọc [U]', () => this.useSelected());
          bx += 92;
        }
        // GĐ14: tailoring — mend a torn garment / add lining (timed
        // actions; the gate (level / needle / thread) is checked on
        // click and reported as a notice).
        if (def.kind === 'clothing') {
          if (inst.condition < 100) {
            mkBtn(bx, 'Vá', () => this.mendSelected());
            bx += 76;
          }
          if (!inst.lined) {
            mkBtn(bx, 'Lót', () => this.lineSelected());
            bx += 76;
          }
        }
        if (def.kind === 'weapon' || def.kind === 'backpack') {
          mkBtn(bx, 'Trang bị [Q]', () => this.equipSelected());
          bx += 116;
        }
        // GĐ82: donor-gun repair — the selected gun is worn and a
        // donor of the same family is in the bag. NOT on R: R is the
        // combat-urgent key (bandage > reload / clear jam); repair is
        // maintenance, done here. The gate (Aiming level, same family)
        // is checked on click and reported as a notice, like tailoring
        // above.
        if (isGunInst(inst) && inst.condition < 100 && findDonorGun(this.inventory, inst)) {
          mkBtn(bx, 'Gộp súng', () => this.tryRepairGun(inst));
          bx += 92;
        }
        mkBtn(bx, 'Bỏ [X]', () => this.dropSelected());
        bx += 76;
        if (contItems) mkBtn(bx, 'Cất [Enter]', () => this.transferSelected());
      }
    } else if (this.selPanel === 'cont' && contItems) {
      mkBtn(leftX, 'Lấy [Enter]', () => this.transferSelected());
      // fix-interact-loot (B6): "Lấy tất cả" — chỉ hiện khi tủ còn đồ
      if (contItems.length > 0) mkBtn(leftX + 118, 'Lấy tất cả', () => this.transferAll());
    }
    c.add(
      mkText(16, H - 26, 'Chuột: chọn · Shift+click: chuyển nhanh  |  U dùng, Q trang bị, X bỏ, Enter lấy/cất', {
        fontSize: '14px',
        color: '#cccccc',
      }),
    );
  }

  // --- GĐ6: health panel (body / wounds / first aid) -----------------------
  private openHealth(): void {
    this.openContainer = null;
    this.openCrate = null;
    this.placing = null;
    this.healthOpen = true;
    this.healthSel = 0;
    this.healthScroll = 0;
    this.healthWoundCount = this.medical.wounds.length;
    this.buildHealthPanel();
  }

  private closeHealth(): void {
    this.healthOpen = false;
    if (this.healthPanel) {
      this.healthPanel.destroy();
      this.healthPanel = null;
    }
    this.healthPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  }

  /** Treat the selected wound (consumes the item from the inventory). */
  private treatSelected(
    action: 'bandage' | 'disinfect' | 'disinfectAlcohol' | 'stitch' | 'removeBandage' | 'splint' | 'poultice',
  ): void {
    const w = this.medical.wounds[this.healthSel];
    if (!w) {
      this.showNotice('Không có vết thương nào');
      return;
    }
    const m = this.medical;
    if (action === 'removeBandage') {
      if (removeBandage(m, w.id)) {
        this.showNotice('Đã gỡ băng — vết thương chảy máu trở lại!');
        this.buildHealthPanel();
      } else {
        this.showNotice('Vết thương này không có băng để gỡ');
      }
      return;
    }
    // GĐ65: disinfect with a strong spirit (rượu nếp / rượu thuốc)
    // when no medical wipes are needed — weaker than a wipe (80%
    // of the infection present, see medical.ts), but better than
    // nothing. Beer cannot disinfect (it is not a spirit). Rượu
    // nếp is spent first, then rượu thuốc.
    if (action === 'disinfectAlcohol') {
      const spirits = countOfDef(this.inventory, 'liquor') + countOfDef(this.inventory, 'ruou_thuoc');
      if (spirits <= 0) {
        this.showNotice('Không có rượu mạnh trong túi (cần rượu nếp / rượu thuốc — bia không khử trùng được)');
        return;
      }
      if (!disinfectWithAlcohol(m, w.id)) {
        this.showNotice(
          w.type === 'fracture' ? 'Gãy xương không khử trùng được' : 'Vết thương đã khử trùng rồi',
        );
        return;
      }
      if (countOfDef(this.inventory, 'liquor') > 0) removeDefs(this.inventory, 'liquor', 1);
      else removeDefs(this.inventory, 'ruou_thuoc', 1);
      this.gainSkillXp('firstAid', SKILL_XP.firstAidPerTreat);
      if (this.character.effects.has('hemophobic')) this.addPanic(30);
      this.showNotice(`Đã khử trùng bằng rượu: ${woundLabel(w)} (sạch ~80% — bông cồn y tế sạch hơn)`);
      this.buildHealthPanel();
      return;
    }
    const need = action === 'bandage' ? 'bandage' : action === 'disinfect' ? 'alcohol' : action === 'stitch' ? 'suture' : action === 'poultice' ? 'poultice' : 'splint';
    if (countOfDef(this.inventory, need) <= 0) {
      this.showNotice(`Không có ${ITEM_DEFS[need].name} trong túi`);
      return;
    }
    let ok = false;
    if (action === 'bandage') ok = applyBandage(m, w.id);
    else if (action === 'disinfect') ok = disinfect(m, w.id);
    else if (action === 'stitch') ok = stitch(m, w.id);
    else if (action === 'splint') ok = splint(m, w.id);
    else if (action === 'poultice') ok = applyPoultice(m, w.id);
    if (!ok) {
      const why =
        action === 'bandage'
          ? w.type === 'fracture'
            ? 'Gãy xương không băng được — cần nẹp'
            : w.stitched
              ? 'Vết thương đã khâu, không cần băng'
              : 'Vết thương đã được băng rồi'
          : action === 'disinfect'
            ? w.type === 'fracture'
              ? 'Gãy xương không khử trùng được'
              : 'Vết thương đã khử trùng rồi'
            : action === 'stitch'
              ? w.type !== 'laceration' && w.type !== 'bite'
                ? 'Chỉ khâu được vết rách / vết cắn'
                : 'Vết thương đã khâu rồi'
              : action === 'poultice'
                ? w.type === 'fracture'
                  ? 'Gãy xương không đắp thuốc được — cần nẹp'
                  : w.stitched
                    ? 'Vết thương đã khâu, không cần đắp thuốc'
                    : 'Vết thương đã được băng rồi'
              : w.type !== 'fracture'
                ? 'Chỉ nẹp được xương gãy'
                : 'Đã nẹp rồi';
      this.showNotice(why);
      return;
    }
    removeDefs(this.inventory, need, 1);
    // GĐ7: treating a wound trains First Aid; Hemophobic panics at blood
    this.gainSkillXp('firstAid', SKILL_XP.firstAidPerTreat);
    if (this.character.effects.has('hemophobic')) this.addPanic(30);
    this.showNotice(
      action === 'stitch' && !w.disinfected
        ? `Đã khâu: ${woundLabel(w)} (chưa khử trùng — dễ nhiễm trùng!)`
        : action === 'poultice'
          ? `Đã đắp thuốc thảo mộc: ${woundLabel(w)} (đã băng + khử trùng)`
          : `Đã chữa: ${woundLabel(w)}`,
    );
    this.buildHealthPanel();
  }

  /** Take painkillers / antibiotics / psychiatric medicines from the
   * inventory (panel shortcut). GĐ63: the three psychiatric medicines
   * use the same path — their effect starts in useMedical. */
  private useHealthMedicine(
    kind: 'painkillers' | 'antibiotics' | 'betablockers' | 'sleeping_pills' | 'antidepressants',
  ): void {
    const inst = this.inventory.items.find((it) => it.defId === kind);
    if (!inst) {
      this.showNotice(`Không có ${ITEM_DEFS[kind].name} trong túi`);
      return;
    }
    this.useMedical(inst);
  }

  /** (Re)build the health panel from current state. */
  private buildHealthPanel(): void {
    if (this.healthPanel) this.healthPanel.destroy();
    const W = HEALTH_PANEL_W;
    // UI polish: height fits the content (was a fixed 440 — with no
    // wounds most of the panel was dead black space). 14px text.
    // uiux-hud: the height still follows the content, but the wound
    // list is capped to what fits the screen — extra wounds scroll
    // (wheel, healthScroll) at full 14px text instead of shrinking
    // the panel (see healthPanelLayout in uilayout.ts).
    const statuses = statusLines(this.medical, this.clockMin);
    const wounds = this.medical.wounds;
    // GĐ56: nicotine withdrawal — a Smoker past the smoke-free delay
    // shows one line of its own (the layout counts it, like the
    // weight line below).
    const wLine = withdrawalLine(this.smoking, this.clockMin, this.character.effects.has('smoker'));
    // GĐ60: blood — one line when bloody (the layout counts it, like
    // the weight / withdrawal lines above).
    const bLine = bloodLine(this.blood.level);
    // GĐ63: psychiatric medicines — one line per active drug (the
    // layout counts them, like weight / withdrawal / blood).
    const medLines = medsLines(this.meds, this.clockMin);
    // GĐ65: drunkenness — one line when drunk (the layout counts it,
    // like the weight / withdrawal / blood lines above).
    const dLine = drunkLine(this.alcohol.level);
    // GĐ51: the weight line takes one status row of its own — the
    // layout counts max(1, statuses) + 1 rows, matching what is drawn
    // below (the "Khỏe mạnh" line when there are no statuses + weight).
    // GĐ56: +1 more row when the withdrawal line is shown.
    // GĐ60: +1 more row when the blood line is shown.
    // GĐ63: +1 row per active-drug line (medLines.length).
    // GĐ65: +1 more row when the drunk line is shown.
    // GĐ66: +1 more row for the clothing totals line (always shown).
    const L = healthPanelLayout(this.scale.height, Math.max(1, statuses.length) + 1 + 1 + (wLine ? 1 : 0) + (bLine ? 1 : 0) + (dLine ? 1 : 0) + medLines.length, wounds.length);
    const H = L.panelH;
    const visibleWounds = L.visibleWounds;
    // clamp the scroll when wounds healed while scrolled down
    this.healthScroll = Math.max(0, Math.min(this.healthScroll, Math.max(0, wounds.length - visibleWounds)));
    // eye-fix3: scale-to-fit (see buildPanel).
    const fit = fitPanelRect(this.scale.width, this.scale.height, W, H);
    this.healthPanelRect = { x: fit.x, y: fit.y, w: fit.w, h: fit.h };
    const zp = this.screenToUiPoint(fit.x, fit.y);
    const c = this.add
      .container(zp.x, zp.y)
      .setScrollFactor(0)
      .setDepth(1500)
      .setScale(fit.fit / (this.cameras.main.zoom || 1));
    this.healthPanel = c;
    const mkText = (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string; backgroundColor?: string },
    ): Phaser.GameObjects.Text =>
      this.add
        .text(x, y, text, {
          fontFamily: UI_FONT,
          fontSize: style.fontSize ?? '14px',
          color: style.color ?? '#ffffff',
          backgroundColor: style.backgroundColor,
          padding: { x: 6, y: 3 },
        })
        .setScrollFactor(0);
    c.add(this.add.rectangle(0, 0, W, H, 0x141414, 0.96).setOrigin(0, 0));
    c.add(this.add.rectangle(0, 0, W, H).setOrigin(0, 0).setStrokeStyle(2, 0x8a8a8a));
    c.add(
      mkText(16, 12, `Sức khỏe — Máu ${Math.round(this.health)}/${SURVIVAL.maxHealth}`, {
        fontSize: '16px',
        color: '#ffd75e',
      }),
    );
    const closeBtn = mkText(W - 110, 12, 'Đóng [H]', { fontSize: '14px', backgroundColor: '#8a3a26' });
    closeBtn.setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeHealth());
    c.add(closeBtn);
    // status lines (Knox infection / bleeding / pain / poisoning)
    // fix-tutorial-rebind (A9): các bước y theo layout (compact màn
    // thấp: 22px — xem healthPanelLayout), không hard-code nữa.
    let y = L.statusStartY;
    if (statuses.length === 0) {
      c.add(mkText(16, y, 'Khỏe mạnh — không có vết thương.', { fontSize: '14px', color: '#7ad07a' }));
      y += L.statusRowH;
    } else {
      for (const line of statuses) {
        const bad = line.startsWith('NHIỄM') || line.includes('chảy máu') || line.includes('nguy kịch');
        c.add(mkText(16, y, line, { fontSize: '14px', color: bad ? '#ff6a5a' : '#ffd75e' }));
        y += L.statusRowH;
      }
    }
    // GĐ51: weight — always one line, right after the statuses
    c.add(
      mkText(16, y, weightLine(this.weight.kg), {
        fontSize: '14px',
        color: weightBand(this.weight.kg) === 'normal' ? '#7ad07a' : '#ff9a7a',
      }),
    );
    y += L.statusRowH;
    // GĐ66: clothing totals — always one line, right after weight
    // (counted in the layout above, like weight)
    c.add(
      mkText(16, y, clothingLine(this.inventory.warmth(), this.inventory.waterResist()), {
        fontSize: '14px',
        color: '#c8c8c8',
      }),
    );
    y += L.statusRowH;
    // GĐ56: nicotine withdrawal — one line when a Smoker is past the
    // smoke-free delay (counted in the layout above, like weight)
    if (wLine) {
      c.add(mkText(16, y, wLine, { fontSize: '14px', color: '#ff9a7a' }));
      y += L.statusRowH;
    }
    // GĐ60: blood — one line when bloody (counted in the layout
    // above, like weight / withdrawal)
    if (bLine) {
      c.add(mkText(16, y, bLine, { fontSize: '14px', color: '#ff9a7a' }));
      y += L.statusRowH;
    }
    // GĐ65: drunkenness — one line when drunk (counted in the layout
    // above, like weight / withdrawal / blood)
    if (dLine) {
      c.add(mkText(16, y, dLine, { fontSize: '14px', color: '#e0a060' }));
      y += L.statusRowH;
    }
    // GĐ63: psychiatric medicines — one line per active drug
    // (counted in the layout above, like weight / withdrawal / blood)
    for (const line of medLines) {
      c.add(mkText(16, y, line, { fontSize: '14px', color: '#9ac8e0' }));
      y += L.statusRowH;
    }
    // wound rows (click to select) — only the visible slice is drawn;
    // the rest scrolls with the wheel (healthScroll, in rows).
    y += L.woundGap;
    const scrollable = L.scrollable;
    c.add(
      mkText(16, y, scrollable ? 'Vết thương: (lăn chuột để xem thêm)' : 'Vết thương:', {
        fontSize: '14px',
        color: '#9ac8e0',
      }),
    );
    y += L.woundHeaderH;
    const ROW_H = L.woundRowH;
    if (wounds.length === 0) {
      c.add(mkText(16, y, '(Không có vết thương)', { fontSize: '14px', color: '#aaaaaa' }));
      y += ROW_H;
    } else {
      wounds.slice(this.healthScroll, this.healthScroll + visibleWounds).forEach((w, j) => {
        const i = this.healthScroll + j;
        if (i === this.healthSel) {
          c.add(this.add.rectangle(12, y - 2, W - 24, ROW_H, 0x3a5a7a, 0.9).setOrigin(0, 0));
        }
        const t = mkText(16, y, woundLabel(w), { fontSize: '14px' });
        t.setInteractive({ useHandCursor: true });
        t.on('pointerdown', () => {
          this.healthSel = i;
          this.buildHealthPanel();
        });
        c.add(t);
        y += ROW_H;
      });
    }
    // treatment buttons for the selected wound + medicines
    const btnY = y + L.btnGap;
    const mkBtn = (x: number, label: string, cb: () => void): void => {
      const b = mkText(x, btnY, label, { fontSize: '14px', backgroundColor: '#4a6a8a' });
      b.setInteractive({ useHandCursor: true });
      b.on('pointerdown', cb);
      c.add(b);
    };
    let bx = 16;
    const w = wounds[this.healthSel];
    if (w) {
      if (!w.bandaged && !w.stitched && w.type !== 'fracture') {
        mkBtn(bx, `Băng [U] (${countOfDef(this.inventory, 'bandage')})`, () => this.treatSelected('bandage'));
        bx += 128;
        // GĐ71: a herbal poultice (magazine recipe) bandages AND
        // disinfects in one step — like the "Khử trùng bằng rượu"
        // button below, no shortcut key of its own.
        if (countOfDef(this.inventory, 'poultice') > 0) {
          mkBtn(bx, `Đắp thuốc (${countOfDef(this.inventory, 'poultice')})`, () => this.treatSelected('poultice'));
          bx += 140;
        }
      }
      if (!w.disinfected && w.type !== 'fracture') {
        mkBtn(bx, `Khử trùng [L] (${countOfDef(this.inventory, 'alcohol')})`, () => this.treatSelected('disinfect'));
        bx += 168;
        // GĐ65: a strong spirit (rượu nếp / rượu thuốc) also
        // disinfects — weaker than a medical wipe (80% of the
        // infection present, see medical.ts), but better than
        // nothing when no wipes are left. Beer cannot disinfect.
        const spirits = countOfDef(this.inventory, 'liquor') + countOfDef(this.inventory, 'ruou_thuoc');
        if (spirits > 0) {
          mkBtn(bx, `Khử trùng bằng rượu (${spirits})`, () => this.treatSelected('disinfectAlcohol'));
          bx += 208;
        }
      }
      if ((w.type === 'laceration' || w.type === 'bite') && !w.stitched) {
        mkBtn(bx, `Khâu [K] (${countOfDef(this.inventory, 'suture')})`, () => this.treatSelected('stitch'));
        bx += 128;
      }
      if (w.bandaged) {
        mkBtn(bx, 'Gỡ băng [R]', () => this.treatSelected('removeBandage'));
        bx += 116;
      }
      if (w.type === 'fracture' && !w.splinted) {
        mkBtn(bx, `Nẹp [Y] (${countOfDef(this.inventory, 'splint')})`, () => this.treatSelected('splint'));
        bx += 128;
      }
    }
    const btnY2 = btnY + L.btnRowStep;
    const mkBtn2 = (x: number, label: string, cb: () => void): void => {
      const b = mkText(x, btnY2, label, { fontSize: '14px', backgroundColor: '#6a4a8a' });
      b.setInteractive({ useHandCursor: true });
      b.on('pointerdown', cb);
      c.add(b);
    };
    mkBtn2(16, `Thuốc giảm đau [P] (${countOfDef(this.inventory, 'painkillers')})`, () =>
      this.useHealthMedicine('painkillers'),
    );
    mkBtn2(232, `Kháng sinh [T] (${countOfDef(this.inventory, 'antibiotics')})`, () =>
      this.useHealthMedicine('antibiotics'),
    );
    // GĐ63: psychiatric medicines — a third button row (the layout
    // constant in healthPanelLayout counts 3 medicine rows now).
    const btnY3 = btnY + 2 * L.btnRowStep;
    const mkBtn3 = (x: number, label: string, cb: () => void): void => {
      const b = mkText(x, btnY3, label, { fontSize: '14px', backgroundColor: '#6a4a8a' });
      b.setInteractive({ useHandCursor: true });
      b.on('pointerdown', cb);
      c.add(b);
    };
    mkBtn3(16, `Thuốc chẹn beta (${countOfDef(this.inventory, 'betablockers')})`, () =>
      this.useHealthMedicine('betablockers'),
    );
    mkBtn3(216, `Thuốc ngủ (${countOfDef(this.inventory, 'sleeping_pills')})`, () =>
      this.useHealthMedicine('sleeping_pills'),
    );
    mkBtn3(360, `Chống trầm cảm (${countOfDef(this.inventory, 'antidepressants')})`, () =>
      this.useHealthMedicine('antidepressants'),
    );
    // UI polish: footer split in two lines — the old single line was
    // ~105 chars and ran past the panel's right edge.
    // fix-tutorial-rebind (A9): màn thấp gộp 1 dòng (đủ chỗ cho 3 hàng
    // vết thương — xem healthPanelLayout compact).
    if (L.footerLines === 1) {
      c.add(mkText(16, H - 22, 'Chuột chọn vết thương | U băng, L khử trùng, K khâu, R gỡ băng, Y nẹp, P giảm đau, T kháng sinh', { fontSize: '14px', color: '#cccccc' }));
    } else {
      c.add(mkText(16, H - 46, 'Chuột: chọn vết thương  |  U băng, L khử trùng, K khâu, R gỡ băng, Y nẹp', { fontSize: '14px', color: '#cccccc' }));
      c.add(mkText(16, H - 24, 'P giảm đau, T kháng sinh', { fontSize: '14px', color: '#cccccc' }));
    }
    // keep the wound count in sync for the per-tick refresh check
    this.healthWoundCount = wounds.length;
  }

  // --- GĐ7: skills panel [L] ---------------------------------------------------
  private openSkills(): void {
    this.skillsOpen = true;
    this.buildSkillsPanel();
  }

  private closeSkills(): void {
    if (!this.skillsOpen) return;
    this.skillsOpen = false;
    if (this.skillsPanel) {
      this.skillsPanel.destroy(true);
      this.skillsPanel = null;
    }
    this.skillsPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  }

  private buildSkillsPanel(): void {
    if (this.skillsPanel) this.skillsPanel.destroy(true);
    const c = this.add.container(0, 0);
    c.setScrollFactor(0);
    c.setDepth(200);
    // UI polish: 780px wide (was 420 — the description column
    // overflowed onto the grass and clipped), 14px text, wrapped
    // descriptions that can never leave the panel, 14px XP bars.
    // eye-fix3: portrait — clamp the width to the screen (780px on a
    // 500px phone put the "Đóng" button off-screen and the touch
    // buttons over the last rows). When narrow, drop the per-skill
    // effect column (name / level / XP bar still fit); the touch
    // overlay is hidden while a panel is open, so the rows are clear.
    const W = Math.min(SKILLS_PANEL_W, this.scale.width - 16);
    const skillIds: SkillId[] = [
      'strength',
      'fitness',
      'sprinting',
      'sneaking',
      'carpentry',
      'cooking',
      'firstAid',
      'farming',
      'fishing',
      'lightfooted',
      'mechanics', // GĐ9
      'aiming', // GĐ11
      'reloading', // GĐ11
      'electrical', // GĐ14
      'metalworking', // GĐ14
      'tailoring', // GĐ14
      'trapping', // GĐ15
    ];
    // uiux-hud: two columns when one column would overflow the screen
    // (844x390: 17 rows need 606px, only 374 available — the old
    // panel's bottom rows + footer were unreachable). The effect
    // column is dropped whenever narrow (see skillsPanelLayout in
    // uilayout.ts); 'TỐI ĐA' is dropped in 2-col mode too — it would
    // run 36px into the next column (the full green bar + 'Cấp 10'
    // already say max).
    const L = skillsPanelLayout(this.scale.width, this.scale.height, skillIds.length);
    const H = L.H;
    const cols = L.cols;
    const rowsPerCol = L.rowsPerCol;
    const narrow = L.narrow;
    const x0 = Math.max(8, (this.scale.width - W) / 2);
    const y0 = Math.max(8, (this.scale.height - H) / 2);
    // GĐ11: the panel grows with the skill list (was hardcoded 11 rows)
    // — and folds to two columns when one column would overflow the
    // screen (see the layout above).
    const colW = cols === 2 ? (W - 32 - 16) / 2 : W - 32;
    c.add(this.add.rectangle(x0, y0, W, H, 0x14181d, 0.97).setOrigin(0));
    c.add(this.add.rectangle(x0, y0, W, H).setStrokeStyle(1, 0x888888).setOrigin(0));
    c.add(this.add.text(x0 + 16, y0 + 10, 'Kỹ năng [L]', { fontFamily: UI_FONT, fontSize: '16px', color: '#ffffff' }));
    const closeBtn = this.add
      .text(x0 + W - 16, y0 + 10, 'Đóng [L]', {
        fontFamily: UI_FONT,
        fontSize: `${SKILLS_FONT_PX}px`,
        color: '#ffffff',
        backgroundColor: '#8a3a26',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.closeSkills());
    c.add(closeBtn);
    const effects: Record<SkillId, (lv: number) => string> = {
      strength: (lv) => `+${lv}kg túi, +${lv * 5}% sát thương`,
      fitness: (lv) => `chạy mệt ít hơn ${Math.round((1 - fitnessFatigueMult(lv)) * 100)}%, hồi mệt nhanh ${Math.round((fitnessRegenMult(lv) - 1) * 100)}%`,
      sprinting: (lv) => `chạy nhanh +${Math.round((sprintSpeedMult(lv) - 1) * 100)}%`,
      sneaking: (lv) => `phát hiện còn ${Math.round(sneakDetectionMult(true, lv) * 100)}% khi lén lút`,
      carpentry: (lv) => `chắn/xây nhanh ${Math.round((1 - carpentryTimeMult(lv)) * 100)}%, ván ${plankHpForLevel(lv)} HP`,
      cooking: (lv) => `đồ nấu no hơn +${Math.round((cookingHungerMult(lv) - 1) * 100)}%`,
      firstAid: (lv) => `vết thương hồi nhanh ${Math.round((1 - 1 / (1 + 0.08 * lv)) * 100)}%`,
      farming: (lv) => `cây lớn nhanh ${Math.round((1 - 1 / (1 + 0.07 * lv)) * 100)}%, thu hoạch +${Math.floor(lv / 3)}`,
      fishing: (lv) => `tỉ lệ cắn cao hơn +${lv * 3}%`,
      lightfooted: (lv) => `tiếng bước chân ${Math.round(lightfootedHearMult(lv) * 100)}%`,
      mechanics: (lv) => `câu dây ${Math.round(hotwireChance(lv) * 100)}%, sửa nhanh ${Math.round((1 - mechanicsTimeMult(lv)) * 100)}%`,
      aiming: (lv) => `tỉ lệ trúng +${Math.round(aimingHitBonus(lv) * 100)}%, chí mạng ${Math.round(aimingCritChance(lv) * 100)}%`,
      reloading: (lv) => `nạp đạn nhanh ${Math.round((1 - reloadTimeMult(lv)) * 100)}%`,
      // GĐ14: the hotwire chance shown is the Electrical path (the
      // effective level is the higher of the two skills).
      electrical: (lv) => `câu dây ${Math.round(hotwireChance(lv) * 100)}% bằng Điện, sửa máy phát +${genRepairAmount(lv)}`,
      metalworking: (lv) => `tấm thép ${metalPlateHpForLevel(lv)} HP, hàn xe +${weldBodyRepairAmount(lv)}%`,
      tailoring: (lv) => `vá +${mendRestore(lv)} độ bền, lót +1 ấm, túi vải +8kg`,
      // GĐ15: the range is the catch chance with no spot bonus vs
      // both bonuses (trees + water); the wait is the check interval
      trapping: (lv) =>
        `bắt ${Math.round(trapCatchChance(lv, 0) * 100)}%–${Math.round(trapCatchChance(lv, TRAP_SITE_BONUS * 2) * 100)}%, chờ ${trapCheckInterval(lv)} phút`,
    };
    // One skill row, drawn at (x, y) where x is the column's name
    // column. In 1-col mode x = x0+16, so the offsets below reproduce
    // the old absolute coords exactly (level x0+160, bar x0+220).
    const drawSkillRow = (id: SkillId, x: number, y: number): void => {
      const st = this.character.skills[id];
      c.add(
        this.add.text(x, y, `${SKILL_NAME[id]}`, {
          fontFamily: UI_FONT,
          fontSize: '15px',
          color: '#e8e8e8',
        }),
      );
      c.add(
        this.add.text(x + 144, y, `Cấp ${st.level}`, {
          fontFamily: UI_FONT,
          fontSize: `${SKILLS_FONT_PX}px`,
          color: st.level > 0 ? '#8ad4ff' : '#aaaaaa',
        }),
      );
      // GĐ13: a read skill book multiplies this skill's XP x3 while
      // the level fits the volume's range — shown under the level
      // (same 14px as every other UI text; the row is 30px tall,
      // level at y..y+14, marker at y+15..y+29) so the player can
      // see which skills are boosted.
      if (activeBookVolume(this.booksRead, id, st.level) !== null) {
        c.add(
          this.add.text(x + 144, y + 15, '×3 sách', {
            fontFamily: UI_FONT,
            fontSize: '14px',
            color: '#7ad47a',
          }),
        );
      }
      const barX = x + 204;
      c.add(this.add.rectangle(barX, y + 8, SKILLS_BAR_W, SKILLS_BAR_H, 0x333333).setOrigin(0, 0.5));
      if (st.level >= MAX_SKILL_LEVEL) {
        c.add(this.add.rectangle(barX, y + 8, SKILLS_BAR_W, SKILLS_BAR_H, 0x2a6a3a).setOrigin(0, 0.5));
        // uiux-hud: 'TỐI ĐA' only in 1-col mode (see the layout note
        // above — in 2-col it would overlap the next column).
        if (cols === 1) {
          c.add(
            this.add.text(barX + SKILLS_BAR_W + 10, y, 'TỐI ĐA', {
              fontFamily: UI_FONT,
              fontSize: `${SKILLS_FONT_PX}px`,
              color: '#7ad47a',
            }),
          );
        }
      } else {
        const pct = Math.min(1, st.xp / xpForNext(st.level));
        c.add(this.add.rectangle(barX, y + 8, SKILLS_BAR_W * pct, SKILLS_BAR_H, 0x4a8ac2).setOrigin(0, 0.5));
        // eye-fix3: no room for the effect column on a narrow panel —
        // it would wrap into the next row; the level + XP bar stay.
        if (!narrow) {
          c.add(
            this.add.text(barX + SKILLS_BAR_W + 10, y, effects[id](st.level), {
              fontFamily: UI_FONT,
              fontSize: `${SKILLS_FONT_PX}px`,
              color: '#cccccc',
              wordWrap: { width: W - (SKILLS_BAR_W + 10) - 220 - 16 },
            }),
          );
        }
      }
    };
    skillIds.forEach((id, i) => {
      const col = Math.floor(i / rowsPerCol);
      const row = i % rowsPerCol;
      const x = x0 + 16 + col * (colW + 16);
      const y = y0 + 44 + row * SKILLS_ROW_H;
      drawSkillRow(id, x, y);
    });
    c.add(
      this.add.text(x0 + 16, y0 + H - 44, 'Lên cấp bằng cách làm việc: đánh, chạy, lén lút, chế tạo, nấu, chữa thương, trồng trọt, câu cá, sửa xe, bắn súng, nạp đạn. Đọc sách đúng cấp cho ×3 kinh nghiệm (×3 sách).', {
        fontFamily: UI_FONT,
        fontSize: `${SKILLS_FONT_PX}px`,
        color: '#aaaaaa',
        wordWrap: { width: W - 32 },
      }),
    );
    this.skillsPanel = c;
    this.skillsPanelRect = { x: x0, y: y0, w: W, h: H };
  }

  // --- GĐ4: crafting / carpentry / safehouse --------------------------------

  // -- crafting panel --
  private openCraft(): void {
    this.closeInventory();
    this.placing = null;
    this.craftOpen = true;
    this.craftSel = 0;
    this.craftScrollPx = 0;
    this.buildCraftPanel();
  }

  private closeCraft(): void {
    this.craftOpen = false;
    if (this.craftPanel) {
      this.craftPanel.destroy();
      this.craftPanel = null;
    }
    this.craftPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  }

  /** One recipe row's ingredient status, e.g. "Ván gỗ 2/3, Đinh 2/2, Búa ✓". */
  private recipeLine(r: Recipe): string {
    const parts: string[] = [];
    for (const ing of r.ingredients) {
      const have = countOfDef(this.inventory, ing.id);
      const name = ITEM_DEFS[ing.id].name;
      parts.push(ing.consumed ? `${name} ${have}/${ing.count}` : `${name} ${have > 0 ? '✓' : '✗'}`);
    }
    // GĐ14: a skill-gated recipe shows its requirement like an
    // ingredient (current / required level).
    if (r.skillReq) {
      const lv = skillLevel(this.character.skills, r.skillReq.skill);
      parts.push(`${SKILL_NAME[r.skillReq.skill]} ${lv}/${r.skillReq.level}`);
    }
    return parts.join(', ');
  }

  private buildCraftPanel(): void {
    if (this.craftPanel) this.craftPanel.destroy();
    const W = 620;
    // uiux-hud: the height adapts to the screen and the 37-recipe
    // list scrolls by pixels (craftScrollPx) inside the view between
    // the title and the action button — the old fixed 440px panel
    // drew rows down to y=762, past the button and the panel's own
    // background (the last ~10 rows rendered on the map).
    // GĐ71: magazine-taught recipes only show once their magazine
    // has been read (vanilla: the recipe is unknown until you read
    // the magazine) — locked ones are hidden, not greyed out.
    const craftList = RECIPES.filter((r) => !r.buildKind && !isMagazineLocked(r, this.magazinesRead));
    const buildList = RECIPES.filter((r) => r.buildKind && !isMagazineLocked(r, this.magazinesRead));
    const L = craftPanelLayout(this.scale.height, craftList.length, buildList.length);
    const H = L.panelH;
    // clamp the scroll when a resize shrank the view
    this.craftScrollPx = Math.max(0, Math.min(this.craftScrollPx, L.maxScrollPx));
    // eye-fix3: scale-to-fit (see buildPanel).
    const fit = fitPanelRect(this.scale.width, this.scale.height, W, H);
    this.craftPanelRect = { x: fit.x, y: fit.y, w: fit.w, h: fit.h };
    const zp = this.screenToUiPoint(fit.x, fit.y);
    const c = this.add
      .container(zp.x, zp.y)
      .setScrollFactor(0)
      .setDepth(1500)
      .setScale(fit.fit / (this.cameras.main.zoom || 1));
    this.craftPanel = c;
    const mkText = (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string; backgroundColor?: string },
    ): Phaser.GameObjects.Text =>
      this.add
        .text(x, y, text, {
          fontFamily: UI_FONT,
          fontSize: style.fontSize ?? '14px',
          color: style.color ?? '#ffffff',
          backgroundColor: style.backgroundColor,
          padding: { x: 6, y: 3 },
        })
        .setScrollFactor(0);
    c.add(this.add.rectangle(0, 0, W, H, 0x141414, 0.96).setOrigin(0, 0));
    c.add(this.add.rectangle(0, 0, W, H).setOrigin(0, 0).setStrokeStyle(2, 0x8a8a8a));
    c.add(mkText(16, 12, 'Chế tạo & Xây dựng  [B]', { fontSize: '16px', color: '#ffd75e' }));
    const closeBtn = mkText(W - 110, 12, 'Đóng [B]', { fontSize: '14px', backgroundColor: '#8a3a26' });
    closeBtn.setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeCraft());
    c.add(closeBtn);
    // recipe rows: craft first, then build — only rows intersecting
    // the scroll view [48, btnY) are drawn, scrolled by craftScrollPx.
    // A row cut off at the view's bottom edge is the scroll affordance.
    const ROW_H = 30;
    const btnY = H - 64;
    const viewTop = 48;
    const viewBottom = btnY - 8;
    type CraftItem = { kind: 'header'; title: string } | { kind: 'recipe'; r: Recipe };
    const items: CraftItem[] = [
      { kind: 'header', title: 'Chế tạo' },
      ...craftList.map((r) => ({ kind: 'recipe', r }) as CraftItem),
      { kind: 'header', title: 'Xây dựng (chọn rồi đặt vị trí)' },
      ...buildList.map((r) => ({ kind: 'recipe', r }) as CraftItem),
    ];
    let y = viewTop - this.craftScrollPx;
    for (const item of items) {
      if (item.kind === 'header') {
        // 6px gap before the build section (part of the content height)
        const gap = item.title.startsWith('Xây dựng') ? 6 : 0;
        if (y + 24 + gap > viewTop && y < viewBottom) {
          c.add(mkText(16, y + gap, item.title, { fontSize: '14px', color: '#9ac8e0' }));
        }
        y += 24 + gap;
        continue;
      }
      const r = item.r;
      const idx = RECIPES.indexOf(r);
      const chk = canCraft(r, this.inventory, this.character.skills, this.magazinesRead);
      if (y + ROW_H > viewTop && y < viewBottom) {
        if (idx === this.craftSel) {
          c.add(this.add.rectangle(12, y - 2, W - 24, ROW_H, 0x3a5a7a, 0.9).setOrigin(0, 0));
        }
        const t = mkText(16, y + 4, r.name, { fontSize: '14px', color: chk.ok ? '#ffffff' : '#888888' });
        t.setInteractive({ useHandCursor: true });
        t.on('pointerdown', () => {
          this.craftSel = idx;
          this.buildCraftPanel();
        });
        c.add(t);
        c.add(
          mkText(190, y + 4, this.recipeLine(r), {
            fontSize: '14px',
            color: chk.ok ? '#c8e0a8' : '#c08a8a',
          }),
        );
        c.add(mkText(520, y + 4, `${r.timeSec}s`, { fontSize: '14px', color: '#aaaaaa' }));
      }
      y += ROW_H;
    }
    // selected recipe + action
    const sel = RECIPES[this.craftSel];
    const chk = sel ? canCraft(sel, this.inventory, this.character.skills, this.magazinesRead) : { ok: false, missing: [] as string[] };
    if (sel) {
      const label = sel.buildKind ? 'Xây [Enter]' : 'Chế tạo [Enter]';
      const btn = mkText(16, btnY, label, {
        fontSize: '14px',
        backgroundColor: chk.ok ? '#4a6a8a' : '#555555',
      });
      btn.setInteractive({ useHandCursor: true });
      btn.on('pointerdown', () => this.craftSelected());
      c.add(btn);
      if (!chk.ok) {
        c.add(mkText(150, btnY, `Thiếu: ${chk.missing.join(', ')}`, { fontSize: '14px', color: '#e08a8a' }));
      } else if (sel.buildKind) {
        c.add(
          mkText(150, btnY, 'Đóng panel rồi đặt vị trí trước mặt, Enter để xây', {
            fontSize: '14px',
            color: '#aaaaaa',
          }),
        );
      }
    }
    c.add(
      mkText(16, H - 26, 'Chuột: chọn công thức  |  Enter: chế tạo/xây  |  Esc: đóng', {
        fontSize: '14px',
        color: '#aaaaaa',
      }),
    );
  }

  /** Enter (or the button) on the selected recipe. */
  private craftSelected(): void {
    const r = RECIPES[this.craftSel];
    if (!r) return;
    const chk = canCraft(r, this.inventory, this.character.skills, this.magazinesRead);
    if (!chk.ok) {
      this.showNotice(`Thiếu: ${chk.missing.join(', ')}`);
      return;
    }
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (r.buildKind) {
      // placement mode: the panel closes, a ghost follows the player
      this.closeCraft();
      this.placing = { buildKind: r.buildKind, recipeId: r.id };
      this.showNotice(`Đặt ${r.name}: di chuyển để chọn vị trí, Enter để xây, Esc để hủy`);
    } else {
      this.startTimed({
        kind: 'craft',
        label: `Chế tạo: ${r.name}`,
        total: r.timeSec,
        left: r.timeSec,
        recipeId: r.id,
      });
    }
  }

  // -- timed actions (craft / dismantle / barricade / build) --
  private startTimed(a: TimedAction): boolean {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return false;
    }
    // GĐ7: carpentry work is faster with Carpentry skill / Handy, slower
    // with Clumsy (cooking / fishing / foraging times are unchanged)
    if (
      a.kind === 'barricade' ||
      a.kind === 'unbarricade' ||
      a.kind === 'build' ||
      a.kind === 'dismantle'
    ) {
      const m =
        carpentryTimeMult(skillLevel(this.character.skills, 'carpentry')) *
        this.character.effects.craftTimeMult;
      a.total *= m;
      a.left *= m;
    }
    // GĐ14: welding work is faster with Metalworking (plates on/off);
    // a forged weapon also runs faster (the recipe is flagged metalwork)
    if (a.kind === 'barricadeMetal' || a.kind === 'unbarricadeMetal') {
      const m = metalworkingTimeMult(skillLevel(this.character.skills, 'metalworking'));
      a.total *= m;
      a.left *= m;
    }
    if (a.kind === 'craft' && a.recipeId && recipeById(a.recipeId)?.metalwork) {
      const m = metalworkingTimeMult(skillLevel(this.character.skills, 'metalworking'));
      a.total *= m;
      a.left *= m;
    }
    // GĐ14: tailoring work is faster with Tailoring skill (mending /
    // lining only — craft recipes like the cloth bag keep their listed
    // time, like carpentry crafts do)
    if (a.kind === 'mend' || a.kind === 'line') {
      const m = tailoringTimeMult(skillLevel(this.character.skills, 'tailoring'));
      a.total *= m;
      a.left *= m;
    }
    // GĐ54: Unhappiness slows timed actions (B42: 1 + level/4 — 1.25x
    // Sad, 1.5x Weepy, 1.75x Miserable, 2x Hopeless). Combat swings are
    // not timed actions, so they are unaffected.
    const um = unhappyTimedMult(unhappinessLevel(this.mood.unhappiness));
    if (um > 1) {
      a.total *= um;
      a.left *= um;
    }
    this.timed = a;
    this.timedText.setVisible(true);
    this.drawTimedUi();
    return true;
  }

  private cancelTimed(reason: string): void {
    if (!this.timed) return;
    // GĐ8: stopping mid-show still teaches something (proportional XP)
    if (this.timed.kind === 'watch' && this.timed.tvSkill && this.timed.tvStartMin !== undefined) {
      this.grantWatchXp(this.timed.tvSkill, this.timed.tvStartMin);
    }
    // GĐ13: stopping mid-book keeps the pages already read (Zomboid
    // keeps your place) — the next read resumes from this fraction.
    // The fraction is keyed by def id, so it survives dropping the
    // book and picking it (or another copy) back up, and it is saved.
    if (this.timed.kind === 'read' && this.timed.book) {
      const frac = Math.max(0, Math.min(1, 1 - this.timed.left / this.timed.total));
      if (frac > 0) this.readProgress[this.timed.book.defId] = frac;
      if (this.invOpen) this.buildPanel();
    }
    // GĐ45: stopping mid-tape keeps the minutes already watched
    // (like a book's pages) — the next watch resumes from this
    // fraction. No XP is granted until the tape finishes.
    if (this.timed.kind === 'watchVhs' && this.timed.vhs) {
      const frac = Math.max(0, Math.min(1, 1 - this.timed.left / this.timed.total));
      if (frac > 0) this.vhsProgress[this.timed.vhs.defId] = frac;
      if (this.invOpen) this.buildPanel();
    }
    // GĐ62: stopping mid-newspaper / mid-magazine keeps the pages
    // already read (like a book) — the next read resumes from this
    // fraction. No relief / XP is granted until the read finishes.
    if ((this.timed.kind === 'readPress' || this.timed.kind === 'readMagazine') && this.timed.press) {
      const frac = Math.max(0, Math.min(1, 1 - this.timed.left / this.timed.total));
      if (frac > 0) this.pressProgress[this.timed.press.defId] = frac;
      if (this.invOpen) this.buildPanel();
    }
    // GĐ47: stopping mid-set keeps the reps already done (like a
    // book's pages) — the next set resumes from this fraction. No XP
    // is granted until the set finishes.
    if (this.timed.kind === 'exercise' && this.timed.exerciseId) {
      const frac = Math.max(0, Math.min(1, 1 - this.timed.left / this.timed.total));
      if (frac > 0) this.exercise.progress[this.timed.exerciseId] = frac;
    }
    this.timed = null;
    this.hideTimedUi();
    this.showNotice(reason);
  }

  private tickTimed(dt: number): void {
    if (!this.timed) return;
    this.timed.left -= dt;
    this.drawTimedUi();
    if (this.timed.left <= 0) {
      const done = this.timed;
      this.timed = null;
      this.hideTimedUi();
      this.completeTimed(done);
    }
  }

  private drawTimedUi(): void {
    const a = this.timed;
    if (!a) return;
    const w = 260;
    const h = 14;
    const x = (this.scale.width - w) / 2;
    const y = this.scale.height - 90;
    const frac = Math.max(0, Math.min(1, 1 - a.left / a.total));
    const g = this.timedGfx;
    g.clear();
    g.fillStyle(0x000000, 0.65);
    g.fillRect(x - 8, y - 26, w + 16, 44);
    g.fillStyle(0x222222, 0.9);
    g.fillRect(x, y, w, h);
    g.fillStyle(0x8ab84a, 1);
    g.fillRect(x, y, Math.round(w * frac), h);
    // uiux-hud: the text position is owned by layoutDimOverlays()
    // (placeUi — screen coords + 1/zoom); the naive setPosition here
    // used to fight it every frame while a timed action ran.
    this.timedText.setText(`${a.label} — ${Math.round(frac * 100)}%`);
  }

  private hideTimedUi(): void {
    this.timedGfx.clear();
    this.timedText.setVisible(false);
  }

  /** Finish a timed action: re-validate, then apply its effects. */
  private completeTimed(a: TimedAction): void {
    // GĐ54: finishing any timed action is stimulation — books / TV /
    // VHS relieve boredom (and unhappiness) the most, exercise next,
    // other work a little (B42: entertainment, varied work).
    this.mood = noteStimulus(this.mood, stimulusForTimedKind(a.kind));
    // GĐ11: reload / jam-clear — the gun must still be in the inventory
    // (dropping / equipping away mid-reload is possible through the
    // panel while the timed action runs; the identity check is on the
    // object reference, not the def id — a second gun of the same kind
    // is NOT the one that was being reloaded).
    if (a.kind === 'reload' || a.kind === 'clearJam') {
      const gun = a.gun;
      if (!gun || !this.inventory.items.includes(gun)) {
        this.showNotice('Súng không còn trong túi — nạp đạn thất bại');
        return;
      }
      if (a.kind === 'clearJam') {
        gun.jammed = false;
        this.gainSkillXp('reloading', SKILL_XP.reloadingPerClear);
        this.showNotice('Đã thông nòng — súng bắn được rồi');
        this.sfx.jamClear();
      } else {
        const def = itemDef(gun);
        const need = magSpace(gun);
        const moved = consumeRounds(this.inventory, def.ammoId ?? '', need);
        gun.ammo = gunAmmo(gun) + moved;
        this.gainSkillXp('reloading', SKILL_XP.reloadingPerReload);
        this.showNotice(
          moved > 0 ? `Đã nạp đạn (${gunAmmo(gun)}/${def.magSize ?? 0})` : 'Không còn đạn để nạp',
        );
        this.sfx.reloadClick();
      }
      if (this.invOpen) this.buildPanel();
      return;
    }
    // GĐ82: donor-gun repair — the gun and the donor must both still
    // be in the inventory (dropping either mid-repair is possible
    // through the panel while the timed action runs; the identity
    // check is on the object reference, like the gun reload above).
    // The donor is consumed only here, on completion — cancelling
    // costs nothing. The donor's loaded rounds go back into the bag
    // (vanilla); a full bag drops them at the player's feet instead
    // of losing them (same rule as butcher yield). If the donor was
    // the equipped weapon, the repaired gun takes its place.
    if (a.kind === 'repairGun') {
      const gun = a.gun;
      const donor = a.donor;
      if (!gun || !donor || !this.inventory.items.includes(gun) || !this.inventory.items.includes(donor)) {
        this.showNotice('Súng hoặc súng donor không còn trong túi — gộp súng thất bại');
        return;
      }
      const aimingLv = skillLevel(this.character.skills, 'aiming');
      const why = canRepairGun(gun, donor, aimingLv);
      if (why) {
        this.showNotice(`Không gộp được nữa — ${why.charAt(0).toLowerCase() + why.slice(1)}`);
        return;
      }
      const donorWasEquipped = this.equippedWeapon === donor;
      const res = repairGun(gun, donor);
      this.inventory.removeItem(donor);
      if (donorWasEquipped) this.equippedWeapon = gun;
      if (res.donorAmmo > 0 && res.donorAmmoId) {
        const refund = makeItem(res.donorAmmoId, this.clockMin, res.donorAmmo);
        if (!this.inventory.add(refund)) {
          this.groundItems.push({ x: this.player.x, y: this.player.y, item: refund });
        }
      }
      this.gainSkillXp('aiming', SKILL_XP.aimingRepair);
      this.showNotice(
        `Đã gộp ${itemDef(donor).name} vào ${itemDef(gun).name} — độ bền ${Math.round(res.before)}% → ${Math.round(res.after)}% (lần sửa thứ ${res.repairs})` +
          (res.jamAfter < res.jamBefore ? ' (kẹt ít hơn)' : '') +
          (res.donorAmmo > 0 ? ` — thu lại ${res.donorAmmo} viên đạn trong donor` : ''),
      );
      if (this.invOpen) this.buildPanel();
      return;
    }
    // GĐ74: butchering a rabbit — the carcass must still be there
    // (a second butcher action on the same carcass is impossible —
    // the pill only offers the nearest carcass, and completion
    // removes it — but a load / zone hop between start and finish
    // drops the carcass, so re-validate). Yield is flat (2 meat +
    // 1 hide + GĐ77: 1 sinew, no bones — see animals.ts); a full
    // bag drops the overflow at your feet instead of losing it
    // (same rule as trap collection and window-pane stripping).
    // No XP: the game has no Butchering skill (B42 does); the hunt
    // itself already paid Aiming / Strength XP on the kill.
    if (a.kind === 'butcher') {
      const c = this.rabbitCarcasses.find((x) => x.id === a.rabbitCarcassId);
      if (!c) {
        this.showNotice('Xác thỏ không còn ở đây — xẻ thịt thất bại');
        return;
      }
      this.rabbitCarcasses = this.rabbitCarcasses.filter((x) => x.id !== c.id);
      const y = butcherRabbitYield();
      for (let i = 0; i < y.meat; i++) {
        const inst = makeItem('meat_raw', this.clockMin);
        if (!this.inventory.add(inst)) this.groundItems.push({ x: c.x, y: c.y, item: inst });
      }
      const hide = makeItem('rabbit_hide', this.clockMin);
      if (!this.inventory.add(hide)) this.groundItems.push({ x: c.x, y: c.y, item: hide });
      for (let i = 0; i < y.sinew; i++) {
        const inst = makeItem('animal_sinew', this.clockMin);
        if (!this.inventory.add(inst)) this.groundItems.push({ x: c.x, y: c.y, item: inst });
      }
      this.showNotice(
        `Xẻ được ${y.meat} thịt thỏ + ${y.hide} da thỏ + ${y.sinew} gân thú — nấu thịt lên mà ăn!`,
      );
      if (this.invOpen) this.buildPanel();
      return;
    }
    // GĐ75: butchering a deer — same shape as the rabbit branch
    // (re-validate the carcass, flat yield, overflow drops at your
    // feet, no XP — the hunt paid Aiming / Strength XP on the kill).
    // Yield is 6 meat + 1 LARGE hide (see animals.ts): "One deer
    // done right feeds you for days" — the meat is the same
    // `meat_raw` item, so it cooks through the existing recipe.
    // GĐ77: + 2 sinew + 5 bones (B42: "sinew, bones and a head" —
    // no head: the game has no trophy system).
    if (a.kind === 'butcherDeer') {
      const c = this.deerCarcasses.find((x) => x.id === a.deerCarcassId);
      if (!c) {
        this.showNotice('Xác hươu không còn ở đây — xẻ thịt thất bại');
        return;
      }
      this.deerCarcasses = this.deerCarcasses.filter((x) => x.id !== c.id);
      const y = butcherDeerYield();
      for (let i = 0; i < y.meat; i++) {
        const inst = makeItem('meat_raw', this.clockMin);
        if (!this.inventory.add(inst)) this.groundItems.push({ x: c.x, y: c.y, item: inst });
      }
      const hide = makeItem('deer_hide', this.clockMin);
      if (!this.inventory.add(hide)) this.groundItems.push({ x: c.x, y: c.y, item: hide });
      for (let i = 0; i < y.sinew; i++) {
        const inst = makeItem('animal_sinew', this.clockMin);
        if (!this.inventory.add(inst)) this.groundItems.push({ x: c.x, y: c.y, item: inst });
      }
      for (let i = 0; i < y.bones; i++) {
        const inst = makeItem('animal_bone', this.clockMin);
        if (!this.inventory.add(inst)) this.groundItems.push({ x: c.x, y: c.y, item: inst });
      }
      this.showNotice(
        `Xẻ được ${y.meat} thịt hươu + ${y.hide} da hươu + ${y.sinew} gân thú + ${y.bones} xương thú — nấu thịt lên mà ăn!`,
      );
      if (this.invOpen) this.buildPanel();
      return;
    }
    // GĐ78: butchering a fawn — same shape as the deer branch
    // (re-validate the carcass, flat yield, overflow drops at your
    // feet, no XP — the hunt paid Aiming / Strength XP on the kill).
    // Yield is 2 meat + 1 SMALL hide (the `rabbit_hide` item — a
    // fawn's hide is a small one, see animals.ts) + 1 sinew, no
    // bones (too small to carve, same call as the rabbit).
    if (a.kind === 'butcherFawn') {
      const c = this.fawnCarcasses.find((x) => x.id === a.fawnCarcassId);
      if (!c) {
        this.showNotice('Xác hươu con không còn ở đây — xẻ thịt thất bại');
        return;
      }
      this.fawnCarcasses = this.fawnCarcasses.filter((x) => x.id !== c.id);
      const y = butcherFawnYield();
      for (let i = 0; i < y.meat; i++) {
        const inst = makeItem('meat_raw', this.clockMin);
        if (!this.inventory.add(inst)) this.groundItems.push({ x: c.x, y: c.y, item: inst });
      }
      const hide = makeItem('rabbit_hide', this.clockMin);
      if (!this.inventory.add(hide)) this.groundItems.push({ x: c.x, y: c.y, item: hide });
      for (let i = 0; i < y.sinew; i++) {
        const inst = makeItem('animal_sinew', this.clockMin);
        if (!this.inventory.add(inst)) this.groundItems.push({ x: c.x, y: c.y, item: inst });
      }
      for (let i = 0; i < y.bones; i++) {
        const inst = makeItem('animal_bone', this.clockMin);
        if (!this.inventory.add(inst)) this.groundItems.push({ x: c.x, y: c.y, item: inst });
      }
      this.showNotice(
        `Xẻ được ${y.meat} thịt hươu con + ${y.hide} da nhỏ + ${y.sinew} gân thú — nấu thịt lên mà ăn!`,
      );
      if (this.invOpen) this.buildPanel();
      return;
    }
    // GĐ13: reading a skill book — the book must still be in the
    // inventory (dropping it mid-read is possible through the panel
    // while the timed action runs; the identity check is on the object
    // reference, like the gun reload above). The book is NOT consumed
    // (Zomboid: you keep it); what is remembered is the volume read.
    if (a.kind === 'read') {
      const book = a.book;
      const def = book ? itemDef(book) : undefined;
      if (!book || !def || !this.inventory.items.includes(book) || def.bookSkill === undefined || def.bookVolume === undefined) {
        this.showNotice('Sách không còn trong túi — đọc thất bại');
        return;
      }
      const skill = def.bookSkill;
      const volume = def.bookVolume;
      markBookRead(this.booksRead, skill, volume);
      delete this.readProgress[book.defId];
      const lv = skillLevel(this.character.skills, skill);
      const [lo, hi] = bookVolumeRange(volume);
      if (lv + 1 >= lo && lv + 1 <= hi) {
        this.showNotice(`Đã đọc xong ${bookTitle(skill, volume)} — kinh nghiệm ${SKILL_NAME[skill]} ×${BOOK_XP_MULTIPLIER}!`);
      } else if (lv + 1 < lo) {
        this.showNotice(`Đã đọc xong ${bookTitle(skill, volume)} — sẽ nhân ${BOOK_XP_MULTIPLIER} kinh nghiệm khi đạt cấp ${lo}–${hi}.`);
      } else {
        this.showNotice(`Đã đọc xong ${bookTitle(skill, volume)} — nhưng đã vượt cấp của nó rồi.`);
      }
      if (this.invOpen) this.buildPanel();
      if (this.skillsOpen) this.buildSkillsPanel();
      return;
    }
    // GĐ45: finishing a VHS tape — the tape must still be in the
    // inventory (dropping it mid-watch is possible through the panel
    // while the timed action runs; the identity check is on the
    // object reference, like books). The tape is NOT consumed
    // (Zomboid: you keep it); what is remembered is that this
    // skill's tape was watched. XP is flat (VHS_XP) via gainSkillXp
    // — the book multiplier still applies (Zomboid B42: media XP is
    // multiplied by book multipliers) — and stops at the media cap.
    if (a.kind === 'watchVhs') {
      const tape = a.vhs;
      const def = tape ? itemDef(tape) : undefined;
      if (!tape || !def || !this.inventory.items.includes(tape) || def.vhsSkill === undefined) {
        this.showNotice('Băng không còn trong túi — xem thất bại');
        return;
      }
      const skill = def.vhsSkill;
      const lv = skillLevel(this.character.skills, skill);
      const xp = vhsXpFor(skill, lv, this.vhsWatched);
      markVhsWatched(this.vhsWatched, skill);
      delete this.vhsProgress[tape.defId];
      if (xp > 0) {
        // the notice shows the effective XP (Fast/Slow Learner and
        // the book multiplier are applied inside gainSkillXp).
        const effXp = Math.round(xp * this.character.effects.xpMult * bookXpMultiplier(this.booksRead, skill, lv));
        this.gainSkillXp(skill, xp);
        this.showNotice(`Đã xem xong ${def.name}: +${effXp} XP ${SKILL_NAME[skill]}`);
      } else {
        this.showNotice(`Đã xem xong ${def.name} — nhưng đã đạt cấp ${VHS_MAX_LEVEL} nên không thêm XP.`);
      }
      if (this.invOpen) this.buildPanel();
      if (this.skillsOpen) this.buildSkillsPanel();
      return;
    }
    // GĐ62: finishing the newspaper — the relief (boredom −10,
    // unhappiness −5, stress −5) was already applied above by
    // noteStimulus('readPress'); what is remembered is that this one
    // paper has been read. The paper is NOT consumed (Zomboid: you
    // keep it) — but a second read does nothing.
    if (a.kind === 'readPress') {
      const paper = a.press;
      const def = paper ? itemDef(paper) : undefined;
      if (!paper || !def || !this.inventory.items.includes(paper) || def.kind !== 'newspaper') {
        this.showNotice('Báo không còn trong túi — đọc thất bại');
        return;
      }
      this.newspaperRead = true;
      delete this.pressProgress[paper.defId];
      this.showNotice(`Đã đọc xong ${def.name} — đỡ chán hẳn`);
      if (this.invOpen) this.buildPanel();
      return;
    }
    // GĐ62 + GĐ71: finishing a skill magazine — vanilla B42: the
    // magazine teaches 1–2 recipes (see MAGAZINE_RECIPES in press.ts)
    // and gives NO XP. The magazine is NOT consumed; what is
    // remembered is the skill read — and because the recipes are
    // unlocked from that flag, an old save that read the magazine
    // under GĐ62's flat-XP rules learns the recipes at once on load,
    // with no re-read needed. The craft / cook panels are rebuilt so
    // the new recipes show up immediately.
    if (a.kind === 'readMagazine') {
      const mag = a.press;
      const def = mag ? itemDef(mag) : undefined;
      if (!mag || !def || !this.inventory.items.includes(mag) || def.magazineSkill === undefined) {
        this.showNotice('Tạp chí không còn trong túi — đọc thất bại');
        return;
      }
      const skill = def.magazineSkill;
      markMagazineRead(this.magazinesRead, skill);
      delete this.pressProgress[mag.defId];
      const learned = recipesTaughtBy(skill).map((id) => (recipeById(id) ?? cookRecipeById(id))?.name ?? id);
      this.showNotice(`Đã đọc xong ${def.name} — học được công thức: ${learned.join(', ')}`);
      if (this.invOpen) this.buildPanel();
      if (this.craftOpen) this.buildCraftPanel();
      if (this.cookOpen) this.buildCookPanel();
      return;
    }
    // GĐ47: finishing one exercise set — XP goes through gainSkillXp
    // (Fast/Slow Learner applies; there are no books for Strength /
    // Fitness, so the book multiplier is always 1 here, as in Zomboid).
    // The set costs fatigue and strains its muscle group; the reps
    // already done are cleared (a new set starts from 0).
    if (a.kind === 'exercise' && a.exerciseId) {
      const def = EXERCISES[a.exerciseId];
      const xp = exerciseXpFor(a.exerciseId, this.exercise, this.clockMin);
      const wasSore = isSore(this.exercise, def.muscle, this.clockMin);
      this.gainSkillXp(def.skill, xp);
      this.fatigue = Math.max(0, this.fatigue - EXERCISE.fatiguePerSet);
      const { becameSore } = addSetStrain(this.exercise, def.muscle, this.clockMin);
      delete this.exercise.progress[a.exerciseId];
      let msg = `Đã tập xong 1 lượt ${def.name}: +${xp} XP ${SKILL_NAME[def.skill]} (mệt -${EXERCISE.fatiguePerSet})`;
      if (becameSore) msg += ` — ${MUSCLE_NAME[def.muscle]} bị căng cơ, nghỉ ngơi vài giờ!`;
      else if (wasSore) msg += ' — cơ đang căng nên tập chỉ được một nửa XP';
      this.showNotice(msg);
      if (this.skillsOpen) this.buildSkillsPanel();
      return;
    }
    // GĐ56: finishing a cigarette — the smoke was lit (and consumed)
    // when it started, so completion only applies the relief and
    // resets the withdrawal clock. Smokers get −5 stress and −5
    // unhappiness (B42); non-smokers get nothing from nicotine (and
    // do not become addicted) — but the cigarette still adds +14 food
    // sickness (B42, GĐ61). The timed-action stimulus at the top
    // of completeTimed already applied the small boredom relief for
    // doing something (like any other finished timed action).
    if (a.kind === 'smoke') {
      const isSmoker = this.character.effects.has('smoker');
      this.smoking = { lastSmokeMin: this.clockMin, smoked: this.smoking.smoked + 1 };
      if (isSmoker) {
        this.mood = noteSmoked(this.mood, true);
        this.showNotice(`Đã hút xong 1 điếu — stress −${SMOKING.stressRelief}, buồn bã −${SMOKING.unhappinessRelief} (còn ${cigaretteCount(this.inventory)} điếu)`);
      } else {
        // GĐ61: a non-smoker's cigarette adds food sickness (B42;
        // GĐ56 deferred this until the sickness meter existed).
        addFoodSickness(this.medical, FP.points.cigarette);
        this.showNotice(
          `Đã hút xong 1 điếu — không phải người nghiện nên thuốc không giúp gì, lại còn buồn nôn (ngộ độc +${FP.points.cigarette}) (còn ${cigaretteCount(this.inventory)} điếu)`,
        );
      }
      if (this.invOpen) this.buildPanel();
      return;
    }
    // GĐ60: finishing a wash — blood goes to 0. The collector pays
    // 1 unit of rain-barrel water on completion (like mend thread —
    // an interrupted wash costs nothing and leaves the blood).
    // Unhappiness drops 2 (B42: a body wash removes 2 Unhappiness
    // per bloody body part cleaned — one body meter here, flat −2).
    // The timed-action stimulus at the top of completeTimed already
    // applied the small boredom relief for doing something.
    if (a.kind === 'wash') {
      const wasBloody = this.blood.level > 0;
      if (a.washSource === 'collector' && a.collectorIdx !== undefined) {
        const b = this.built[a.collectorIdx];
        if (b && b.kind === 'collector') {
          b.water = Math.max(0, (b.water ?? 0) - BLOOD.washCollectorUnits);
        }
      }
      this.blood.level = 0;
      if (wasBloody) this.mood = noteWashedBlood(this.mood);
      this.showNotice('Đã rửa sạch máu trên người (−2 buồn bã)');
      if (this.invOpen) this.buildPanel();
      return;
    }
    // GĐ14: mending / lining a garment — the garment must still be in
    // the inventory (dropping it mid-mend is possible through the
    // panel while the timed action runs; the identity check is on the
    // object reference, like the gun reload above). The thread / cloth
    // are only consumed on completion, so an interrupted mend costs
    // nothing.
    if (a.kind === 'mend' || a.kind === 'line') {
      const target = a.target;
      const lv = skillLevel(this.character.skills, 'tailoring');
      if (!target || !this.inventory.items.includes(target)) {
        this.showNotice('Đồ không còn trong túi — vá / lót thất bại');
        return;
      }
      if (a.kind === 'mend') {
        const chk = canMend(this.inventory, target, lv);
        if (!chk.ok) {
          this.showNotice(chk.reason);
          return;
        }
        const restored = applyMend(this.inventory, target, lv);
        this.gainSkillXp('tailoring', SKILL_XP.tailoringPerMend);
        this.showNotice(
          `Đã vá: ${itemDef(target).name} (+${restored} độ bền, còn ${Math.round(target.condition)}%)`,
        );
      } else {
        const chk = canLine(this.inventory, target, lv);
        if (!chk.ok) {
          this.showNotice(chk.reason);
          return;
        }
        applyLine(this.inventory, target);
        this.gainSkillXp('tailoring', SKILL_XP.tailoringPerLine);
        this.showNotice(`Đã lót: ${itemDef(target).name} (+1 ấm)`);
      }
      if (this.invOpen) this.buildPanel();
      if (this.skillsOpen) this.buildSkillsPanel();
      return;
    }
    if ((a.kind === 'craft' || a.kind === 'cook') && (a.recipeId || a.cookId)) {
      const r = a.kind === 'craft' ? recipeById(a.recipeId!) : cookRecipeById(a.cookId!);
      if (!r) return;
      // GĐ5: cooking must still be at the stove (the player could not
      // move, but the stove could have been dismantled — stoves cannot
      // be dismantled, so this is a belt-and-braces check)
      if (a.kind === 'cook' && a.bIdx !== undefined && !this.cookStoveNear(a.bIdx, 2.5)) {
        this.showNotice('Phải đứng gần bếp để nấu');
        return;
      }
      // GĐ14: cooking on a campfire must still be at a LIT campfire
      // (rain or an empty fuel stock can put it out mid-cook)
      if (a.kind === 'cook' && a.campfireId !== undefined && !this.cookFireNear(a.campfireId, 2.5)) {
        this.showNotice('Lửa trại đã tắt — không nấu được nữa');
        return;
      }
      // re-validate: the player could not move, but the panel lets them
      // drop items mid-craft — if the ingredients are gone, fail cleanly
      if (!canCraft(r, this.inventory, this.character.skills, this.magazinesRead).ok) {
        this.showNotice('Nguyên liệu không còn đủ — chế tạo thất bại');
        return;
      }
      consumeIngredients(r, this.inventory);
      const leftovers = grantResult(r, this.inventory, this.clockMin);
      for (const it of leftovers) {
        this.groundItems.push({
          x: this.player.x + this.faceDir.x * 0.8,
          y: this.player.y + this.faceDir.y * 0.8,
          item: it,
        });
      }
      const made = r.result ? ITEM_DEFS[r.result.id].name : r.name;
      this.showNotice(
        `Đã chế tạo: ${made}${leftovers.length ? ' — túi đầy, đồ rơi xuống đất' : ''}`,
      );
      // GĐ10: the craft knock
      this.sfx.craftDone();
      // GĐ7: XP by doing — cooking a dish, wooden crafts, splint-making
      if (a.kind === 'cook') {
        this.gainSkillXp('cooking', SKILL_XP.cookingPerDish);
      } else if (a.recipeId === 'spear' || a.recipeId === 'torch' || a.recipeId === 'spear_fire') {
        // GĐ71: the fire-hardened spear trains Carpentry like the
        // wooden spear (magazine recipe, carpentryCraft).
        this.gainSkillXp('carpentry', SKILL_XP.carpentryCraft);
      } else if (a.recipeId === 'splint' || a.recipeId === 'poultice_herb') {
        // GĐ71: the herbal poultice trains First Aid like a splint
        // (magazine recipe).
        this.gainSkillXp('firstAid', SKILL_XP.firstAidPerSplintCraft);
      } else if (a.recipeId === 'compost_quick') {
        // GĐ71: quick-composting trains Farming (magazine recipe).
        this.gainSkillXp('farming', SKILL_XP.farmingCompost);
      } else if (a.recipeId === 'grind_bone_meal') {
        // GĐ77: grinding bone meal trains Farming (a fertiliser job,
        // like watering a plot).
        this.gainSkillXp('farming', SKILL_XP.farmingBoneMeal);
      } else if (a.recipeId === 'rod_craft' || a.recipeId === 'rod_repair') {
        // GĐ71: rod crafting / repair trains Fishing (magazine recipe).
        this.gainSkillXp('fishing', SKILL_XP.fishingCraft);
      } else if (a.recipeId === 'fire_extinguisher') {
        // GĐ71: building an extinguisher trains Mechanics (magazine recipe).
        this.gainSkillXp('mechanics', SKILL_XP.mechanicsCraft);
      } else if (a.recipeId === 'zip_gun') {
        // GĐ71: building a zip gun trains Aiming (magazine recipe).
        this.gainSkillXp('aiming', SKILL_XP.aimingCraft);
      } else if (a.recipeId === 'shotgun_sawed') {
        // GĐ71: sawing off a shotgun trains Reloading (magazine recipe).
        this.gainSkillXp('reloading', SKILL_XP.reloadingCraft);
      } else if (
        a.recipeId === 'flashlight' ||
        a.recipeId === 'hand_radio' ||
        a.recipeId === 'generator_craft' ||
        a.recipeId === 'motion_sensor'
      ) {
        // GĐ14: electrical crafts train Electrical (GĐ71: the
        // generator is a magazine recipe, same XP as a radio).
        this.gainSkillXp('electrical', SKILL_XP.electricalCraft);
      } else if (r.metalwork) {
        // GĐ14: forging a metal weapon teaches Metalworking
        this.gainSkillXp('metalworking', SKILL_XP.metalworkingCraft);
      } else if (
        a.recipeId === 'rip_sheet' ||
        a.recipeId === 'rip_tshirt' ||
        a.recipeId === 'rip_fabric'
      ) {
        // GĐ14: ripping fabric trains Tailoring (the level-0 way in).
        // Ripped fabric yields thread (the recipe result) + 1 cloth.
        if (a.recipeId === 'rip_fabric') {
          const extra = makeItem('cloth', this.clockMin);
          if (!this.inventory.add(extra)) {
            this.groundItems.push({
              x: this.player.x + this.faceDir.x * 0.8,
              y: this.player.y + this.faceDir.y * 0.8,
              item: extra,
            });
          }
        }
        this.gainSkillXp('tailoring', SKILL_XP.tailoringPerRip);
      } else if (a.recipeId === 'make_sinew_thread') {
        // GĐ77: hammering sinew into thread trains Tailoring (the
        // same 5 XP as ripping fabric — the level-0 way in).
        this.gainSkillXp('tailoring', SKILL_XP.tailoringPerSinew);
      } else if (a.recipeId === 'sew_bag' || a.recipeId === 'sew_rabbit_pouch' || a.recipeId === 'sleeping_bag' || a.recipeId === 'sweater_knit' || a.recipeId === 'sew_leather_coat') {
        // GĐ71: the sleeping bag and the knitted sweater train
        // Tailoring like a sewn bag (magazine recipes).
        // GĐ75: the leather coat trains Tailoring the same way.
        // GĐ77: the rabbit-hide pouch was missing from this chain
        // (a GĐ74 gap — every other sew recipe trains Tailoring,
        // the pouch silently gave 0 XP). Fixed here.
        this.gainSkillXp('tailoring', SKILL_XP.tailoringPerBag);
      }
      // GĐ77: carve_bone_knife grants no XP by design (whittling
      // bone is a chore, like butchering — the hunt already paid
      // the XP on the kill).
      if (this.invOpen) this.buildPanel();
      if (this.craftOpen) this.buildCraftPanel();
      if (this.cookOpen) this.buildCookPanel();
    } else if (a.kind === 'fish') {
      // the rod must still be there (the bait was consumed on the cast)
      if (countOfDef(this.inventory, 'fishing_rod') < 1) {
        this.showNotice('Cần câu đã mất — câu thất bại');
        return;
      }
      const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
      // GĐ70: the month matters now — winter (Dec–Feb) cuts the bite
      // chance x0.8 (B42), and the catch rolls a size by level.
      const { day } = clockParts(this.clockMin);
      const month = dateOfDay(day).month;
      // GĐ7: Fishing skill (+3% per level) and Outdoorsman (+10%)
      const caught = rollCatch(
        Math.random,
        hour,
        skillLevel(this.character.skills, 'fishing'),
        this.character.effects.fishingBonus,
        month,
      );
      if (!caught) {
        this.gainSkillXp('fishing', SKILL_XP.fishingCast);
        this.showNotice('Không cắn câu...');
        return;
      }
      // GĐ70: the rod wears per CAUGHT fish (B42 wears the line in
      // the fight; here line+rod are one rod condition, -5/catch).
      // At 0 it snaps and leaves the inventory.
      const rod = this.inventory.items.find((it) => it.defId === 'fishing_rod');
      let rodBroke = false;
      if (rod) {
        const worn = wearRod(rod.condition);
        rod.condition = worn.condition;
        if (worn.broken) {
          this.inventory.removeItem(rod);
          rodBroke = true;
        }
      }
      const inst = makeItem(caught.id, this.clockMin);
      const adj = sizeAdjective(caught.size);
      const caughtName = adj ? `${ITEM_DEFS[caught.id].name} ${adj}` : ITEM_DEFS[caught.id].name;
      if (this.inventory.add(inst)) {
        this.showNotice(`Câu được: ${caughtName}!${rodBroke ? ' — Cần câu đã gãy!' : ''}`);
      } else {
        this.groundItems.push({
          x: this.player.x + this.faceDir.x * 0.8,
          y: this.player.y + this.faceDir.y * 0.8,
          item: inst,
        });
        this.showNotice(`Câu được: ${caughtName} — túi đầy, cá rơi xuống đất${rodBroke ? ' — Cần câu đã gãy!' : ''}`);
      }
      // GĐ70: bigger fish level you faster (B42: XP is twice the
      // fish's length in cm) — small 12 / medium 18 / big 24.
      this.gainSkillXp('fishing', FISHING_XP_BY_SIZE[caught.size]);
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'dismantle' && a.bIdx !== undefined && a.furnId) {
      const it = this.getInterior(a.bIdx);
      const idx = it.furniture.findIndex((f) => f.id === a.furnId);
      if (idx < 0) return; // already gone (should not happen)
      const f = it.furniture[idx];
      // a container must still be empty (the player cannot move while
      // dismantling, but re-check anyway — loot is precious)
      if (f.container && this.lootFor(a.bIdx, a.furnId).length > 0) {
        this.showNotice('Tủ còn đồ — lấy hết đồ ra trước');
        return;
      }
      it.furniture.splice(idx, 1);
      // GĐ13: the furniture is gone — drop its loot state too (the
      // container can only be dismantled when empty, but a loot
      // record from an earlier take may still exist)
      if (f.container) {
        const cKey = lootKey(a.bIdx, a.furnId);
        this.containerLooted.delete(cKey);
        this.containerLoot.delete(cKey);
      }
      const y = dismantleYield(f.kind, Math.random);
      if (!y) return; // fridge etc. — cannot happen (F is blocked for it)
      let dropped = 0;
      const gained: ItemInstance[] = [];
      for (let i = 0; i < y.planks; i++) gained.push(makeItem('plank'));
      for (let i = 0; i < y.nails; i++) gained.push(makeItem('nails'));
      for (const g of gained) {
        if (!this.inventory.add(g)) {
          this.groundItems.push({ x: f.x, y: f.y, item: g });
          dropped++;
        }
      }
      this.emitNoise('dismantle', f.x, f.y);
      // GĐ10: the dismantle knock
      this.sfx.knock();
      this.showNotice(
        `Đã phá: ${FURNITURE_NAME[f.kind]} (+${y.planks} ván${y.nails ? `, +${y.nails} đinh` : ''}${dropped ? ` — ${dropped} món rơi xuống đất (túi đầy)` : ''})`,
      );
      this.gainSkillXp('carpentry', SKILL_XP.carpentryDismantle);
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'barricade' && a.bIdx !== undefined) {
      const s = this.barricadeOf(a.bIdx);
      if (s.doorHp <= 0) {
        this.showNotice('Cửa đã hỏng — không chắn được nữa');
        return;
      }
      if (s.planks >= BARRICADE.maxPlanks) {
        this.showNotice('Cửa đã chắn kín rồi');
        return;
      }
      if (
        countOfDef(this.inventory, 'plank') < 1 ||
        countOfDef(this.inventory, 'nails') < BARRICADE.nailsPerPlank
      ) {
        this.showNotice('Không còn đủ ván / đinh');
        return;
      }
      removeDefs(this.inventory, 'plank', 1);
      removeDefs(this.inventory, 'nails', BARRICADE.nailsPerPlank);
      // GĐ7: planks are tougher with Carpentry (30 + 3/level)
      addPlank(s, plankHpForLevel(skillLevel(this.character.skills, 'carpentry')));
      // GĐ10: the barricade knock
      this.sfx.knock();
      const door = this.getDoor(a.bIdx);
      this.emitNoise('dismantle', door.mid.x, door.mid.y); // hammering
      this.showNotice(`Đã chắn ván (${s.planks}/${BARRICADE.maxPlanks})`);
      // fix-tutorial-rebind (B5): bước 4 — đóng ván chắn cửa (timed
      // action xong thật, không phải lúc bấm Z — xem tryBarricade).
      this.onTutorialEvent('barricade');
      this.gainSkillXp('carpentry', SKILL_XP.carpentryBarricade);
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'unbarricade' && a.bIdx !== undefined) {
      const s = this.barricadeOf(a.bIdx);
      // GĐ7: a removed plank keeps the Carpentry-toughened HP
      if (!removePlank(s, plankHpForLevel(skillLevel(this.character.skills, 'carpentry')))) {
        this.showNotice('Cửa chưa được chắn');
        return;
      }
      const plank = makeItem('plank');
      if (!this.inventory.add(plank)) {
        const door = this.getDoor(a.bIdx);
        this.groundItems.push({
          x: door.mid.x + door.nx * 1.2,
          y: door.mid.y + door.ny * 1.2,
          item: plank,
        });
        this.showNotice(`Đã gỡ 1 ván (${s.planks} còn lại) — túi đầy, ván rơi xuống đất`);
      } else {
        this.showNotice(`Đã gỡ 1 ván (${s.planks} còn lại)`);
      }
      this.gainSkillXp('carpentry', SKILL_XP.carpentryUnbarricade);
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'barricadeMetal' && a.bIdx !== undefined) {
      // GĐ14: weld a steel plate on — re-validate everything (the
      // player could not move, but the panel lets them drop items
      // mid-weld; a zombie could also have broken the door meanwhile)
      const s = this.barricadeOf(a.bIdx);
      const mw = skillLevel(this.character.skills, 'metalworking');
      if (s.doorHp <= 0) {
        this.showNotice('Cửa đã hỏng — không hàn được nữa');
        return;
      }
      if (s.metal >= BARRICADE.maxMetalPlates) {
        this.showNotice('Cửa đã hàn kín rồi');
        return;
      }
      if (!canWeldPlate(mw)) {
        this.showNotice('Hàn cửa thép cần Kim khí cấp 1');
        return;
      }
      if (!hasTool(this.inventory, 'welding_torch')) {
        this.showNotice('Mỏ hàn đã mất — hàn thất bại');
        return;
      }
      if (
        countOfDef(this.inventory, 'metal_sheet') < BARRICADE.metalSheetsPerPlate ||
        countOfDef(this.inventory, 'gas_canister') < METAL.gasPerWeld
      ) {
        this.showNotice('Không còn đủ tấm kim loại / bình gas');
        return;
      }
      removeDefs(this.inventory, 'metal_sheet', BARRICADE.metalSheetsPerPlate);
      removeDefs(this.inventory, 'gas_canister', METAL.gasPerWeld);
      // GĐ14: plates are tougher with Metalworking (60 + 6/level)
      addMetalPlate(s, metalPlateHpForLevel(mw));
      this.sfx.knock();
      const door = this.getDoor(a.bIdx);
      this.emitNoise('dismantle', door.mid.x, door.mid.y); // welding
      this.showNotice(`Đã hàn tấm thép (${s.metal}/${BARRICADE.maxMetalPlates}, ${metalPlateHpForLevel(mw)} HP)`);
      this.gainSkillXp('metalworking', SKILL_XP.metalworkingBarricade);
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'unbarricadeMetal' && a.bIdx !== undefined) {
      // GĐ14: cut a steel plate off — the torch must still be there;
      // one sheet comes back (the other was consumed by the weld)
      const s = this.barricadeOf(a.bIdx);
      if (!hasTool(this.inventory, 'welding_torch')) {
        this.showNotice('Mỏ hàn đã mất — gỡ thép thất bại');
        return;
      }
      if (!removeMetalPlate(s, metalPlateHpForLevel(skillLevel(this.character.skills, 'metalworking')))) {
        this.showNotice('Cửa chưa được hàn thép');
        return;
      }
      const sheet = makeItem('metal_sheet');
      if (!this.inventory.add(sheet)) {
        const door = this.getDoor(a.bIdx);
        this.groundItems.push({
          x: door.mid.x + door.nx * 1.2,
          y: door.mid.y + door.ny * 1.2,
          item: sheet,
        });
        this.showNotice(`Đã gỡ 1 tấm thép (${s.metal} còn lại) — túi đầy, tấm kim loại rơi xuống đất`);
      } else {
        this.showNotice(`Đã gỡ 1 tấm thép (${s.metal} còn lại, +1 tấm kim loại)`);
      }
      this.gainSkillXp('metalworking', SKILL_XP.metalworkingUnbarricade);
      if (this.invOpen) this.buildPanel();
    } else if (
      a.kind === 'build' &&
      a.recipeId &&
      a.bx !== undefined &&
      a.by !== undefined &&
      a.buildKind
    ) {
      // GĐ8: a generator is an item, not a recipe — it is consumed from
      // the inventory and placed on the ground (fuel 0, switched off)
      if (a.buildKind === 'generator') {
        const v = this.buildValidity(a.bx, a.by);
        if (!v.ok) {
          this.showNotice(`Không đặt được: ${v.reason}`);
          return;
        }
        const gen = this.inventory.items.find((it) => it.defId === 'generator');
        if (!gen) {
          this.showNotice('Máy phát đã mất — đặt thất bại');
          return;
        }
        this.inventory.removeItem(gen);
        this.generators.push({ x: a.bx, y: a.by, fuel: 0, on: false });
        // warn if no building is close enough to be powered
        let nearHouse = false;
        for (const b of this.map.buildings) {
          const c = polyCentroid(b.poly);
          if (Math.hypot(c.x - a.bx, c.y - a.by) <= GENERATOR.radius) {
            nearHouse = true;
            break;
          }
        }
        this.showNotice(
          nearHouse
            ? 'Đã đặt máy phát điện — bấm E gần nó để đổ xăng và bật.'
            : 'Đã đặt máy phát điện — nhưng không có nhà nào trong vòng 20m, nó sẽ không cấp điện cho nhà nào.',
        );
        if (this.invOpen) this.buildPanel();
        return;
      }
      // GĐ14: a campfire is not a Built — it lives in this.campfires
      // (fuel + lit state) and the fire cap gates it (refused = the
      // ingredients are NOT consumed, like every other failed build).
      if (a.buildKind === 'campfire') {
        const rc = recipeById(a.recipeId);
        if (!rc) return;
        const vc = this.buildValidity(a.bx, a.by);
        if (!vc.ok) {
          this.showNotice(`Không xây được: ${vc.reason}`);
          return;
        }
        if (!this.fireCapOpen()) {
          this.showNotice('Quá nhiều đám lửa đang cháy — không dựng lửa trại được lúc này');
          return;
        }
        if (!canCraft(rc, this.inventory).ok) {
          this.showNotice('Nguyên liệu không còn đủ — xây thất bại');
          return;
        }
        consumeIngredients(rc, this.inventory);
        this.campfires.push(freshCampfire(this.campfireNextId++, a.bx, a.by));
        this.showNotice('Đã dựng lửa trại — cháy được khoảng 4 giờ, thêm ván gỗ để giữ lửa');
        this.gainSkillXp('carpentry', SKILL_XP.carpentryBuild);
        if (this.invOpen) this.buildPanel();
        return;
      }
      // GĐ15: a trap is not a Built — it lives in this.traps (kind /
      // bait / next check / caught animal). Placement is re-validated
      // with the trap rule (no road, no other trap on the tile) and
      // the TRAP_MAX cap gates it (refused = the ingredients are NOT
      // consumed, like every other failed build).
      if (a.buildKind === 'trap_snare' || a.buildKind === 'trap_cage') {
        const rc = recipeById(a.recipeId);
        if (!rc) return;
        const vt = this.trapValidity(a.bx, a.by);
        if (!vt.ok) {
          this.showNotice(`Không đặt bẫy được: ${vt.reason}`);
          return;
        }
        if (this.traps.length >= TRAP_MAX) {
          this.showNotice(`Đã đặt tối đa ${TRAP_MAX} bẫy — dỡ bớt một cái rồi đặt tiếp`);
          return;
        }
        if (!canCraft(rc, this.inventory).ok) {
          this.showNotice('Nguyên liệu không còn đủ — đặt bẫy thất bại');
          return;
        }
        consumeIngredients(rc, this.inventory);
        const trapLv = skillLevel(this.character.skills, 'trapping');
        this.traps.push(
          freshTrap(
            this.trapNextId++,
            a.bx,
            a.by,
            a.buildKind === 'trap_snare' ? 'snare' : 'cage',
            this.clockMin,
            trapLv,
          ),
        );
        this.showNotice(
          `Đã đặt ${a.buildKind === 'trap_snare' ? 'bẫy dây' : 'bẫy lồng'} — đặt mồi (giun/rau) rồi chờ thú tới`,
        );
        this.gainSkillXp('trapping', SKILL_XP.trappingPlace);
        if (this.invOpen) this.buildPanel();
        return;
      }
      const r = recipeById(a.recipeId);
      if (!r) return;
      // re-validate the tile (a zombie may have wandered onto it)
      const v = this.buildValidity(a.bx, a.by);
      if (!v.ok) {
        this.showNotice(`Không xây được: ${v.reason}`);
        return;
      }
      if (!canCraft(r, this.inventory).ok) {
        this.showNotice('Nguyên liệu không còn đủ — xây thất bại');
        return;
      }
      consumeIngredients(r, this.inventory);
      // GĐ8: a rain collector starts empty (0 water units)
      // GĐ52: a composter starts with a fresh empty bin
      this.built.push({
        x: a.bx,
        y: a.by,
        kind: a.buildKind,
        loot: [],
        water: a.buildKind === 'collector' ? 0 : undefined,
        compost: a.buildKind === 'composter' ? freshCompostBin() : undefined,
      });
      this.showNotice(`Đã xây: ${r.name}`);
      this.gainSkillXp('carpentry', SKILL_XP.carpentryBuild);
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'burnCorpse' && a.corpseId !== undefined) {
      // GĐ14: burning a corpse — the corpse must still be there,
      // still unburned, and the player must still carry a fire source
      // (the lighter could have been dropped mid-action through the
      // panel). The loot check is not repeated here: the interact
      // only offers burning a looted-out corpse, and taking loot out
      // of a burning corpse is impossible anyway.
      const c = this.corpses.find((x) => x.id === a.corpseId);
      if (!c || this.burningCorpses.has(a.corpseId)) return;
      if (!hasFireSource((id) => countOfDef(this.inventory, id))) {
        this.showNotice('Không còn bật lửa/diêm — đốt xác thất bại');
        return;
      }
      if (!this.fireCapOpen()) {
        this.showNotice('Quá nhiều đám lửa đang cháy — không đốt được lúc này');
        return;
      }
      if (this.openCorpse === a.corpseId) this.closeInventory();
      this.burningCorpses.set(a.corpseId, CORPSE_BURN_SEC);
      this.showNotice('Xác zombie đang cháy — sẽ cháy hết trong 10 giây');
      return;
    } else if (a.kind === 'relight' && a.campfireId !== undefined) {
      // GĐ14: relighting a campfire — it must still be there, still
      // unlit, still have fuel, and the player must still carry a
      // fire source.
      const cf = this.campfires.find((x) => x.id === a.campfireId);
      if (!cf || cf.lit) return;
      if (cf.fuelMin <= 0) {
        this.showNotice('Lửa trại hết củi — nhóm lửa thất bại');
        return;
      }
      if (!hasFireSource((id) => countOfDef(this.inventory, id))) {
        this.showNotice('Không còn bật lửa/diêm — nhóm lửa thất bại');
        return;
      }
      if (!this.fireCapOpen()) {
        this.showNotice('Quá nhiều đám lửa đang cháy — không nhóm được lúc này');
        return;
      }
      cf.lit = true;
      cf.rainMin = 0;
      this.showNotice('Đã nhóm lại lửa trại');
      return;
    } else if (a.kind === 'baitTrap' && a.trapId !== undefined && a.baitId) {
      // GĐ15: baiting a trap — the trap must still be there and
      // unbaited, and the bait must still be in the inventory (it
      // could have been eaten or dropped mid-action through the
      // panel). The next catch roll is scheduled from now.
      const t = this.traps.find((x) => x.id === a.trapId);
      if (!t || t.caught || t.bait) return;
      if (countOfDef(this.inventory, a.baitId) < 1) {
        this.showNotice('Mồi đã mất — đặt mồi thất bại');
        return;
      }
      removeDefs(this.inventory, a.baitId, 1);
      t.bait = a.baitId;
      t.nextCheckMin = this.clockMin + trapCheckInterval(skillLevel(this.character.skills, 'trapping'));
      this.showNotice(
        `Đã đặt mồi (${a.baitId === 'worm' ? 'giun' : 'rau củ'}) cho bẫy — quay lại kiểm tra sau vài giờ`,
      );
      if (this.invOpen) this.buildPanel();
      return;
    } else if (a.kind === 'watch' && a.tvSkill && a.tvStartMin !== undefined) {
      // GĐ8: finished watching a TV show — full-show XP
      this.grantWatchXp(a.tvSkill, a.tvStartMin);
    } else if (a.kind === 'forage') {
      // GĐ7: Outdoorsman gets a second forage roll (better forager)
      // GĐ15: Keen Eyesight / Short Sighted shift the find chance
      // GĐ46: overgrown areas forage better (erosion stage bonus)
      const findBonus = this.character.effects.forageFindBonus;
      let res = forageRoll(Math.random, findBonus, forageBonus(this.erosionStage));
      if (!res && this.character.effects.has('outdoorsman')) res = forageRoll(Math.random, findBonus, forageBonus(this.erosionStage));
      if (!res) {
        this.showNotice('Không tìm thấy gì ăn được');
        return;
      }
      let dropped = 0;
      for (let i = 0; i < res.count; i++) {
        const inst = makeItem(res.id, this.clockMin);
        if (!this.inventory.add(inst)) {
          this.groundItems.push({
            x: this.player.x + this.faceDir.x * 0.8,
            y: this.player.y + this.faceDir.y * 0.8,
            item: inst,
          });
          dropped++;
        }
      }
      this.showNotice(
        `Hái được: ${ITEM_DEFS[res.id].name} x${res.count}${dropped ? ` — ${dropped} món rơi xuống đất (túi đầy)` : ''}`,
      );
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'leaves') {
      // GĐ52: dry leaves near a tree (composter input) — re-check the
      // tree at completion: the player cannot move during a timed
      // action, so this only fails if the tree list changed.
      if (this.treesNear(this.player.x, this.player.y, COMPOST.leavesRadiusM).length === 0) {
        this.showNotice('Không còn cây gần đây — nhặt lá thất bại');
        return;
      }
      const n = leavesYield(Math.random);
      let dropped = 0;
      for (let i = 0; i < n; i++) {
        const inst = makeItem('dry_leaves', this.clockMin);
        if (!this.inventory.add(inst)) {
          this.groundItems.push({
            x: this.player.x + this.faceDir.x * 0.8,
            y: this.player.y + this.faceDir.y * 0.8,
            item: inst,
          });
          dropped++;
        }
      }
      this.showNotice(
        `Nhặt được: Lá khô x${n}${dropped ? ` — ${dropped} món rơi xuống đất (túi đầy)` : ''} — bỏ vào thùng ủ phân để ủ`,
      );
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'dig' && a.bx !== undefined && a.by !== undefined) {
      if (countOfDef(this.inventory, 'hoe') < 1) {
        this.showNotice('Cuốc đã mất — đào thất bại');
        return;
      }
      // re-validate the tile (another plot could have been dug there —
      // the player cannot move while digging, so this is belt-and-braces)
      const v = canDigAt(a.bx, a.by, this.plotWorld());
      if (!v.ok) {
        this.showNotice(`Không đào được: ${v.reason}`);
        return;
      }
      this.plots.set(plotKey(a.bx, a.by), freshPlot(a.bx, a.by));
      this.showNotice('Đã đào luống (E: trồng / tưới / thu hoạch)');
      this.gainSkillXp('farming', SKILL_XP.farmingDig);
    } else if (a.kind === 'worms') {
      if (countOfDef(this.inventory, 'trowel') < 1) {
        this.showNotice('Xẻng tay đã mất — đào thất bại');
        return;
      }
      const n = digWormsRoll(Math.random);
      if (n <= 0) {
        this.showNotice('Không đào được giun');
        return;
      }
      let dropped = 0;
      for (let i = 0; i < n; i++) {
        const inst = makeItem('worm', this.clockMin);
        if (!this.inventory.add(inst)) {
          this.groundItems.push({ x: this.player.x, y: this.player.y, item: inst });
          dropped++;
        }
      }
      this.showNotice(`Đào được ${n} giun${dropped ? ` — ${dropped} con rơi xuống đất (túi đầy)` : ''}`);
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'hotwire' && a.carIdx !== undefined) {
      // GĐ9: hotwire — roll the chance by the higher of Mechanics /
      // Electrical (GĐ14); a failure makes noise (the alarm / sparking
      // attracts zombies)
      const car = this.cars[a.carIdx];
      if (!car) return;
      const mechLv = skillLevel(this.character.skills, 'mechanics');
      const elecLv = skillLevel(this.character.skills, 'electrical');
      const lv = hotwireEffectiveLevel(mechLv, elecLv);
      if (Math.random() < hotwireChance(lv)) {
        car.hasKey = true; // now you know how to start it
        // GĐ14: XP goes to the skill that opened the car (Electrical
        // when it is the higher one, else the legacy Mechanics path).
        if (elecLv > mechLv) this.gainSkillXp('electrical', SKILL_XP.electricalHotwire);
        else this.gainSkillXp('mechanics', SKILL_XP.mechanicsHotwire);
        this.showNotice('Câu dây thành công — xe đã nổ máy được (lên xe bằng E)');
      } else {
        this.emitNoise('car', car.x, car.y);
        this.showNotice('Câu dây thất bại — tiếng động thu hút zombie!');
      }
    } else if (a.kind === 'smashCarWindow' && a.carIdx !== undefined) {
      // GĐ72: smash a locked car's window — glass + noise + a possible
      // bare-hand cut, then the door unlocks and the player gets in
      // (Zomboid: smash the window, then get in through that door).
      const car = this.cars[a.carIdx];
      if (!car || carWrecked(car)) return;
      if (!car.locked || car.hasKey) {
        // key found / unlocked mid-smash — just get in
        this.enterCar(a.carIdx);
        return;
      }
      if (windowBroken(car)) {
        this.enterCar(a.carIdx);
        return;
      }
      breakCarWindow(car);
      car.locked = false;
      spawnGlassBurst(this.vfxParticles, car.x, car.y, 9, this.gfxPreset.particlesMax);
      this.emitNoiseRadius(car.x, car.y, CAR_WINDOW_SMASH_NOISE_M);
      // Zomboid: smashing bare-handed can cut you — with a weapon in
      // hand the glass stays away from your skin. A glass cut never
      // rolls Knox (rng () => 1, the same trick as the building-glass
      // climb cut in GĐ17 — glass is not a zombie).
      if (rollSmashCut(this.equippedWeapon !== null, Math.random)) {
        const part = smashCutPart(Math.random);
        addWound(this.medical, 'scratch', part, this.clockMin, () => 1, this.difficulty.knoxMult);
        this.showNotice(
          `Đập vỡ kính xe! Tiếng kính vỡ vang xa ${CAR_WINDOW_SMASH_NOISE_M}m — tay bị trầy vì đập bằng tay không!`,
        );
      } else {
        this.showNotice(
          `Đập vỡ kính xe! Tiếng kính vỡ vang xa ${CAR_WINDOW_SMASH_NOISE_M}m — cửa xe đã mở được!`,
        );
      }
      this.enterCar(a.carIdx);
    } else if (a.kind === 'removeWindow' && a.carIdx !== undefined) {
      // GĐ73: strip a donor car's intact glass — re-validate (a zombie
      // may have smashed it mid-job, or the screwdriver may have been
      // dropped). The pane goes in the bag; a full bag drops it at your
      // feet instead of losing it (GĐ57 battery-swap rule).
      const car = this.cars[a.carIdx];
      if (!car) return;
      const gate = canRemoveWindow(
        car,
        skillLevel(this.character.skills, 'mechanics'),
        hasTool(this.inventory, 'screwdriver'),
      );
      if (!gate.ok) {
        this.showNotice(this.windowGateNotice(gate.reason, 'remove'));
        return;
      }
      removeWindow(car);
      this.gainSkillXp('mechanics', SKILL_XP.mechanicsWindow);
      const pane = makeItem('car_window');
      if (this.inventory.add(pane)) {
        this.showNotice('Đã tháo được Kính xe — lắp vào xe nào bị vỡ kính cũng được (cần tua vít + Cơ khí 3)');
      } else {
        this.groundItems.push({ x: this.player.x, y: this.player.y, item: pane });
        this.showNotice('Đã tháo được Kính xe — túi đầy nên kính rơi xuống đất!');
      }
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'installWindow' && a.carIdx !== undefined) {
      // GĐ73: fit a spare pane into a smashed window — re-validate the
      // pane is still in the bag, then the glass is whole again (the
      // driving HUD loses its "Kính xe: VỠ" line by itself).
      const car = this.cars[a.carIdx];
      if (!car) return;
      const pane = this.inventory.items.find((it) => it.defId === 'car_window') ?? null;
      const gate = canInstallWindow(
        car,
        skillLevel(this.character.skills, 'mechanics'),
        hasTool(this.inventory, 'screwdriver'),
        pane !== null,
      );
      if (!gate.ok) {
        this.showNotice(this.windowGateNotice(gate.reason, 'install'));
        return;
      }
      this.inventory.removeItem(pane!);
      installWindow(car);
      this.gainSkillXp('mechanics', SKILL_XP.mechanicsWindow);
      this.showNotice('Đã lắp kính mới — kính xe lại nguyên vẹn!');
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'repairGen' && a.genIdx !== undefined) {
      // GĐ14: generator repair — re-validate the parts (they could
      // have been dropped mid-repair) and that the generator is still
      // broken (it cannot have been repaired twice at once — there is
      // only one timed action at a time, but the save could have been
      // reloaded mid-repair).
      const g = this.generators[a.genIdx];
      if (!g || genCondition(g) > 0) return;
      if (countOfDef(this.inventory, 'scrap_metal') < 1 || countOfDef(this.inventory, 'wire') < 1) {
        this.showNotice('Nguyên liệu sửa máy phát không còn đủ — sửa thất bại');
        return;
      }
      removeDefs(this.inventory, 'scrap_metal', 1);
      removeDefs(this.inventory, 'wire', 1);
      const lv = skillLevel(this.character.skills, 'electrical');
      g.condition = Math.min(100, genRepairAmount(lv));
      this.gainSkillXp('electrical', SKILL_XP.electricalRepair);
      this.showNotice(`Đã sửa máy phát điện (tình trạng ${Math.round(g.condition)}%)`);
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'siphon' && a.carIdx !== undefined) {
      // GĐ9: siphon — up to 10 fuel units into gasoline cans (each can
      // is a stack of 10 units, 1.0 kg per unit, so only take what fits)
      const car = this.cars[a.carIdx];
      if (!car) return;
      const room = this.inventory.roomForDef('gasoline');
      const units = Math.min(VEHICLES.siphonUnits, Math.floor(car.fuel), room);
      if (units <= 0) {
        this.showNotice(
          car.fuel <= 0 ? 'Xe này không còn xăng để hút' : 'Túi đã đầy — không hút thêm xăng được',
        );
        return;
      }
      car.fuel -= units;
      for (let i = 0; i < units; i++) this.inventory.add(makeItem('gasoline', this.clockMin));
      this.gainSkillXp('mechanics', SKILL_XP.mechanicsSiphon);
      this.showNotice(`Đã hút ${units} xăng từ xe (còn ${Math.floor(car.fuel)} trong bình)`);
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'repair' && a.carIdx !== undefined && a.repairWhat) {
      // GĐ9: repair — the part is consumed first, then the condition
      // rises by an amount that scales with Mechanics level
      const car = this.cars[a.carIdx];
      if (!car) return;
      const lv = skillLevel(this.character.skills, 'mechanics');
      if (a.repairWhat === 'engine') {
        if (countOfDef(this.inventory, 'car_parts') < 1) {
          this.showNotice('Phụ tùng xe đã mất — sửa thất bại');
          return;
        }
        removeDefs(this.inventory, 'car_parts', 1);
        const gain = engineRepairAmount(lv);
        car.engine = Math.min(100, car.engine + gain);
        this.showNotice(`Đã sửa động cơ +${gain}% (giờ ${Math.round(car.engine)}%)`);
      } else if (a.repairWhat === 'battery') {
        // GĐ57: battery swap — fit the best-charged spare (the spare's
        // condition IS its charge); the old battery comes back out
        // with its charge as its condition. Re-validate the kit and
        // the Mechanics 1 + Electrical 1 gate (B41 install gate).
        const spares = this.inventory.items
          .map((it, i) => ({ it, i }))
          .filter(({ it }) => it.defId === 'car_battery');
        if (spares.length < 1) {
          this.showNotice('Ắc-quy xe đã mất — thay thất bại');
          return;
        }
        const elec = skillLevel(this.character.skills, 'electrical');
        if (!canSwapBattery(lv, elec)) {
          this.showNotice('Thay ắc-quy cần Cơ khí 1 + Điện 1');
          return;
        }
        spares.sort((a, b) => b.it.condition - a.it.condition);
        const best = spares[0];
        this.inventory.removeAt(best.i);
        const oldCharge = Math.round(car.battery ?? 0);
        car.battery = Math.round(best.it.condition);
        car.batteryDay = clockParts(this.clockMin).day;
        const old = makeItem('car_battery', this.clockMin);
        old.condition = oldCharge;
        // the swap is weight-neutral (10kg out, 10kg in), but an
        // already-overloaded bag still refuses — then the old battery
        // drops at the player's feet instead of vanishing.
        if (!this.inventory.add(old)) {
          this.groundItems.push({
            x: this.player.x + this.faceDir.x * 0.8,
            y: this.player.y + this.faceDir.y * 0.8,
            item: old,
          });
          this.showNotice(
            `Đã thay ắc-quy mới (sạc ${Math.round(car.battery)}%) — túi đầy nên ắc-quy cũ (${oldCharge}%) rơi xuống đất`,
          );
        } else {
          this.showNotice(
            `Đã thay ắc-quy mới (sạc ${Math.round(car.battery)}%) — ắc-quy cũ (${oldCharge}%) đã cất vào túi`,
          );
        }
      } else if (a.repairWhat === 'brakes') {
        // GĐ57: new brake pads restore the brakes to 100%.
        if (countOfDef(this.inventory, 'brake_pads') < 1) {
          this.showNotice('Má phanh đã mất — thay thất bại');
          return;
        }
        if (!canReplaceBrakes(lv)) {
          this.showNotice('Thay má phanh cần Cơ khí 2');
          return;
        }
        removeDefs(this.inventory, 'brake_pads', 1);
        car.brakes = 100;
        this.showNotice('Đã thay má phanh mới — phanh lại như mới');
      } else if (a.repairWhat === 'tire') {
        if (countOfDef(this.inventory, 'spare_tire') < 1) {
          this.showNotice('Lốp dự phòng đã mất — thay thất bại');
          return;
        }
        removeDefs(this.inventory, 'spare_tire', 1);
        // GĐ57: a flat tire is replaced first; otherwise the spare
        // restores the worn tread to 100%.
        if (car.flatTires > 0) {
          car.flatTires = Math.max(0, car.flatTires - 1);
          this.showNotice('Đã thay lốp mới — xe chạy lại như cũ');
        } else {
          car.tireWear = 100;
          this.showNotice('Đã thay lốp mới — gai lốp lại 100%');
        }
      } else if (a.repairWhat === 'weldBody') {
        // GĐ14: weld the body — re-validate the kit (torch + sheet +
        // gas) and the level; the weld restores more than a scrap patch
        const mw = skillLevel(this.character.skills, 'metalworking');
        if (!canWeldRepair(mw)) {
          this.showNotice('Hàn thân xe cần Kim khí cấp 2');
          return;
        }
        if (!hasTool(this.inventory, 'welding_torch')) {
          this.showNotice('Mỏ hàn đã mất — hàn thất bại');
          return;
        }
        if (
          countOfDef(this.inventory, 'metal_sheet') < METAL.sheetsPerWeldRepair ||
          countOfDef(this.inventory, 'gas_canister') < METAL.gasPerWeld
        ) {
          this.showNotice('Tấm kim loại / bình gas đã mất — hàn thất bại');
          return;
        }
        removeDefs(this.inventory, 'metal_sheet', METAL.sheetsPerWeldRepair);
        removeDefs(this.inventory, 'gas_canister', METAL.gasPerWeld);
        const gain = weldBodyRepairAmount(mw);
        car.body = Math.min(100, car.body + gain);
        // GĐ83: a body repair clears rust by the same amount — the
        // weld burns the rust off before it restores crash damage.
        const rustWeld = applyBodyRepairRust(car, gain);
        this.showNotice(
          `Đã hàn thân xe +${gain}% (giờ ${Math.round(car.body)}%)${rustWeld.cleared ? ' — đã hết rỉ' : ''}`,
        );
      } else {
        if (countOfDef(this.inventory, 'scrap_metal') < VEHICLES.scrapPerBodyRepair) {
          this.showNotice('Kim loại phế liệu đã mất — sửa thất bại');
          return;
        }
        removeDefs(this.inventory, 'scrap_metal', VEHICLES.scrapPerBodyRepair);
        const gain = bodyRepairAmount(lv);
        car.body = Math.min(100, car.body + gain);
        // GĐ83: a body repair clears rust by the same amount (see the
        // weld branch above — no separate rust-repair button).
        const rustPatch = applyBodyRepairRust(car, gain);
        this.showNotice(
          `Đã sửa thân xe +${gain}% (giờ ${Math.round(car.body)}%)${rustPatch.cleared ? ' — đã hết rỉ' : ''}`,
        );
      }
      // GĐ14: a weld teaches Metalworking, a scrap patch Mechanics
      if (a.repairWhat === 'weldBody') {
        this.gainSkillXp('metalworking', SKILL_XP.metalworkingWeldRepair);
      } else {
        this.gainSkillXp('mechanics', SKILL_XP.mechanicsRepair);
      }
      if (this.invOpen) this.buildPanel();
    } else if (a.kind === 'refuel' && a.carIdx !== undefined && a.pumpIdx !== undefined) {
      // GĐ9: refuel at a pump — the car's tank fills from the station
      // supply (the player cannot move while fuelling, but the pump
      // could have run dry — re-check both sides)
      const car = this.cars[a.carIdx];
      const pump = this.fuelPumps[a.pumpIdx];
      if (!car || !pump) return;
      const want = a.refuelUnits ?? 0;
      const have = Math.floor(pump.supply);
      const cap = CAR_TYPES[car.type].fuelCap;
      const units = Math.min(want, have, Math.floor(cap - car.fuel));
      if (units <= 0) {
        this.showNotice('Không đổ được xăng — bình đầy hoặc trạm đã cạn');
        return;
      }
      car.fuel += units;
      pump.supply -= units;
      this.showNotice(
        `Đã đổ ${units}L xăng (bình xe ${Math.floor(car.fuel)}/${cap}L, trạm còn ${Math.floor(pump.supply)}L)`,
      );
    } else if (a.kind === 'pumpfill' && a.pumpIdx !== undefined) {
      // GĐ9: fill gasoline cans from the station (up to 5 units, 1 kg each)
      const pump = this.fuelPumps[a.pumpIdx];
      if (!pump) return;
      const want = a.refuelUnits ?? 0;
      const room = this.inventory.roomForDef('gasoline');
      const units = Math.min(want, Math.floor(pump.supply), room);
      if (units <= 0) {
        this.showNotice(
          pump.supply <= 0 ? 'Trạm xăng này đã cạn' : 'Túi đã đầy — không lấy thêm xăng được',
        );
        return;
      }
      pump.supply -= units;
      for (let i = 0; i < units; i++) this.inventory.add(makeItem('gasoline', this.clockMin));
      this.showNotice(`Đã lấy ${units} xăng từ trạm (trạm còn ${Math.floor(pump.supply)}L)`);
      if (this.invOpen) this.buildPanel();
    }
  }

  // --- GĐ5: cooking / farming / fishing / foraging -------------------------
  /** Advance all farm plots by dt real seconds (game-minutes).
   * GĐ7: Farming speeds growth (+7% per level). */
  private tickPlots(dt: number): void {
    if (this.plots.size === 0) return;
    const gmin = dt * SURVIVAL.minPerRealSec * (this.sleeping ? SLEEP.timeMult : 1);
    const farmLv = skillLevel(this.character.skills, 'farming');
    // GĐ8: frozen ground — nothing grows in winter (the soil still dries)
    const seasonMult = this.currentSeason() === 'winter' ? 0 : 1;
    for (const p of this.plots.values()) tickPlot(p, gmin, farmLv, seasonMult);
  }

  /** Metres to the nearest lake edge (0 = standing in the water). */
  private waterDist(x: number, y: number): number {
    let best = Infinity;
    for (const w of this.map.water) {
      if (pointInPoly(x, y, w.poly)) return 0;
      for (let i = 0; i < w.poly.length; i++) {
        const [x1, y1] = w.poly[i];
        const [x2, y2] = w.poly[(i + 1) % w.poly.length];
        best = Math.min(best, distToSegment(x, y, x1, y1, x2, y2));
      }
    }
    return best;
  }

  /** Metres from the road SURFACE edge (negative = on the road). */
  private roadEdgeDist(x: number, y: number): number {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    let best = Infinity;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.roadGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const s of list) {
          const r = this.map.roads[s.road];
          const [x1, y1] = r.pts[s.seg];
          const [x2, y2] = r.pts[s.seg + 1];
          best = Math.min(best, distToSegment(x, y, x1, y1, x2, y2) - r.w / 2);
        }
      }
    }
    return best;
  }

  /** Grass you can forage / dig on: not water, not a building, not a
   * road, not a built tile, not an existing plot. */
  private isGrassSpot(x: number, y: number): boolean {
    if (this.waterDist(x, y) <= 0) return false;
    if (this.insideBuilding(x, y) >= 0) return false;
    if (this.roadEdgeDist(x, y) < 0.5) return false;
    if (this.built.some((b) => Math.hypot(b.x - x, b.y - y) < 0.9)) return false;
    for (const p of this.plots.values()) {
      if (Math.hypot(p.x - x, p.y - y) < 0.9) return false;
    }
    return true;
  }

  /** The world view canDigAt needs (shared by tryDigPlot + completeTimed). */
  private plotWorld(): PlotWorld {
    return {
      isWater: (wx, wy) => this.map.water.some((w) => pointInPoly(wx, wy, w.poly)),
      isInsideBuilding: (wx, wy) => this.insideBuilding(wx, wy) >= 0,
      roadEdgeDist: (wx, wy) => this.roadEdgeDist(wx, wy),
      builtNear: (wx, wy, r) => this.built.some((b) => Math.hypot(b.x - wx, b.y - wy) < r),
      plotNear: (wx, wy, r) =>
        [...this.plots.values()].some((p) => Math.hypot(p.x - wx, p.y - wy) < r),
      inBounds: (wx, wy) =>
        wx >= this.mapBBox.minX && wx <= this.mapBBox.maxX && wy >= this.mapBBox.minY && wy <= this.mapBBox.maxY,
    };
  }

  /** First watering can with water left, else the first can, else null. */
  private nearestCan(): ItemInstance | null {
    let any: ItemInstance | null = null;
    for (const it of this.inventory.items) {
      if (!itemDef(it).waterCap) continue;
      if ((it.water ?? 0) > 0) return it;
      if (!any) any = it;
    }
    return any;
  }

  /** Refill the watering can at a lake shore (instant, E action). */
  private fillCan(): void {
    const can = this.nearestCan();
    if (!can) {
      this.showNotice('Không có bình tưới trong túi');
      return;
    }
    const cap = itemDef(can).waterCap ?? 0;
    if ((can.water ?? 0) >= cap) {
      this.showNotice('Bình tưới đã đầy');
      return;
    }
    can.water = cap;
    this.showNotice(`Đã đổ đầy bình tưới (${cap}/${cap})`);
    if (this.invOpen) this.buildPanel();
  }

  /** Start fishing: rod + worms required, bait is consumed on the cast
   * (Zomboid — the worm on the hook is gone even if you cancel). */
  private tryFish(): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (countOfDef(this.inventory, 'fishing_rod') < 1) {
      this.showNotice('Cần có cần câu để câu cá');
      return;
    }
    if (countOfDef(this.inventory, 'worm') < 1) {
      this.showNotice('Cần giun làm mồi (đào bằng xẻng tay [V] trên cỏ)');
      return;
    }
    removeDefs(this.inventory, 'worm', 1);
    this.startTimed({
      kind: 'fish',
      label: 'Câu cá...',
      total: FISHING.castTimeSec,
      left: FISHING.castTimeSec,
    });
  }

  /** Start foraging on a grass spot (8s, Zomboid: forage takes time). */
  private tryForage(): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    this.startTimed({
      kind: 'forage',
      label: 'Hái lượm...',
      total: FORAGE.timeSec,
      left: FORAGE.timeSec,
    });
  }

  /** Start gathering dry leaves under a tree (5s — GĐ52 composter
   * input). Re-validates the tree at completion: the player must
   * still be near one, like forage re-checks the grass spot. */
  private tryGatherLeaves(): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    this.startTimed({
      kind: 'leaves',
      label: 'Nhặt lá khô...',
      total: COMPOST.leavesTimeSec,
      left: COMPOST.leavesTimeSec,
    });
  }

  /** Dig a 1x1m farm plot on the ghost tile in front of the player. */
  private tryDigPlot(): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (!hasTool(this.inventory, 'hoe')) {
      this.showNotice('Cần cuốc để đào luống');
      return;
    }
    const t = this.ghostTile();
    const v = canDigAt(t.x, t.y, this.plotWorld());
    if (!v.ok) {
      this.showNotice(`Không đào được: ${v.reason}`);
      return;
    }
    this.startTimed({
      kind: 'dig',
      label: 'Đào luống...',
      total: FARM.digTimeSec,
      left: FARM.digTimeSec,
      bx: t.x,
      by: t.y,
    });
  }

  /** Dig for worms with a trowel (bait for fishing). */
  private tryDigWorms(): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (!hasTool(this.inventory, 'trowel')) {
      this.showNotice('Cần xẻng tay để đào giun');
      return;
    }
    if (!this.isGrassSpot(this.player.x, this.player.y)) {
      this.showNotice('Phải đứng trên cỏ (xa đường, xa nhà) để đào giun');
      return;
    }
    this.startTimed({
      kind: 'worms',
      label: 'Đào giun...',
      total: FORAGE.digWormsTimeSec,
      left: FORAGE.digWormsTimeSec,
    });
  }

  // -- cooking panel (E at a stove) -----------------------------------------
  private openCook(bIdx: number): void {
    this.closeInventory();
    this.closeCraft();
    this.closePlot();
    this.cookOpen = true;
    this.cookStove = bIdx;
    this.cookSel = 0;
    this.cookScrollPx = 0;
    this.buildCookPanel();
  }

  private closeCook(): void {
    this.cookOpen = false;
    this.cookStove = -1;
    this.cookFireId = null; // GĐ14: a campfire cook panel closes too
    if (this.cookPanel) {
      this.cookPanel.destroy();
      this.cookPanel = null;
    }
    this.cookPanelRect = { x: 0, y: 0, w: 0, h: 0 };
  }

  /** Is the player still near a stove in this building? */
  private cookStoveNear(bIdx: number, maxDist: number): boolean {
    const it = this.interiors.get(bIdx);
    if (!it) return false;
    for (const f of it.furniture) {
      if (f.kind !== 'stove') continue;
      if (Math.hypot(f.x - this.player.x, f.y - this.player.y) < maxDist) return true;
    }
    return false;
  }

  private buildCookPanel(): void {
    if (this.cookPanel) this.cookPanel.destroy();
    const W = 620;
    // uiux-hud: the height adapts to the screen and the recipe list
    // scrolls by pixels (cookScrollPx) — the old fixed 440px panel
    // fit-scaled to 0.85 on a 390px-tall screen (14px text at 11.9px)
    // and its 8 recipes need 264px of content, 10px more than the
    // 374px panel's 254px view.
    // GĐ71: magazine-taught recipes only show once their magazine
    // has been read (same as the craft panel).
    const cookList = COOK_RECIPES.filter((r) => !isMagazineLocked(r, this.magazinesRead));
    const L = cookPanelLayout(this.scale.height, cookList.length);
    const H = L.panelH;
    this.cookScrollPx = Math.max(0, Math.min(this.cookScrollPx, L.maxScrollPx));
    // eye-fix3: scale-to-fit (see buildPanel).
    const fit = fitPanelRect(this.scale.width, this.scale.height, W, H);
    this.cookPanelRect = { x: fit.x, y: fit.y, w: fit.w, h: fit.h };
    const zp = this.screenToUiPoint(fit.x, fit.y);
    const c = this.add
      .container(zp.x, zp.y)
      .setScrollFactor(0)
      .setDepth(1500)
      .setScale(fit.fit / (this.cameras.main.zoom || 1));
    this.cookPanel = c;
    const mkText = (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string; backgroundColor?: string },
    ): Phaser.GameObjects.Text =>
      this.add
        .text(x, y, text, {
          fontFamily: UI_FONT,
          fontSize: style.fontSize ?? '14px',
          color: style.color ?? '#ffffff',
          backgroundColor: style.backgroundColor,
          padding: { x: 6, y: 3 },
        })
        .setScrollFactor(0);
    c.add(this.add.rectangle(0, 0, W, H, 0x141414, 0.96).setOrigin(0, 0));
    c.add(this.add.rectangle(0, 0, W, H).setOrigin(0, 0).setStrokeStyle(2, 0x8a8a8a));
    // GĐ14: the same panel cooks on a campfire (no power needed)
    c.add(
      mkText(16, 12, this.cookFireId !== null ? 'Nấu ăn (lửa trại)  [E]' : 'Nấu ăn (bếp)  [E]', {
        fontSize: '16px',
        color: '#ffd75e',
      }),
    );
    const closeBtn = mkText(W - 110, 12, 'Đóng [E]', { fontSize: '14px', backgroundColor: '#8a3a26' });
    closeBtn.setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeCook());
    c.add(closeBtn);
    // recipe rows — only rows intersecting the scroll view [48, btnY)
    // are drawn, scrolled by cookScrollPx (same pattern as crafting).
    const ROW_H = 30;
    const btnY = H - 64;
    const viewTop = 48;
    const viewBottom = btnY - 8;
    let y = viewTop - this.cookScrollPx;
    if (y + 24 > viewTop && y < viewBottom) {
      c.add(mkText(16, y, 'Công thức', { fontSize: '14px', color: '#9ac8e0' }));
    }
    y += 24;
    for (const r of cookList) {
      const idx = COOK_RECIPES.indexOf(r);
      const chk = canCraft(r, this.inventory, this.character.skills, this.magazinesRead);
      if (y + ROW_H > viewTop && y < viewBottom) {
        if (idx === this.cookSel) {
          c.add(this.add.rectangle(12, y - 2, W - 24, ROW_H, 0x3a5a7a, 0.9).setOrigin(0, 0));
        }
        const t = mkText(16, y + 4, r.name, { fontSize: '14px', color: chk.ok ? '#ffffff' : '#888888' });
        t.setInteractive({ useHandCursor: true });
        t.on('pointerdown', () => {
          this.cookSel = idx;
          this.buildCookPanel();
        });
        c.add(t);
        c.add(
          mkText(190, y + 4, this.recipeLine(r), {
            fontSize: '14px',
            color: chk.ok ? '#c8e0a8' : '#c08a8a',
          }),
        );
        const out = r.result ? ITEM_DEFS[r.result.id].name : '';
        c.add(mkText(430, y + 4, `→ ${out}`, { fontSize: '14px', color: '#c8e0a8' }));
        c.add(mkText(560, y + 4, `${r.timeSec}s`, { fontSize: '14px', color: '#aaaaaa' }));
      }
      y += ROW_H;
    }
    const sel = COOK_RECIPES[this.cookSel];
    const chk = sel ? canCraft(sel, this.inventory, this.character.skills, this.magazinesRead) : { ok: false, missing: [] as string[] };
    // GĐ8: an electric stove is dead after the power shutoff (unless a
    // generator powers the building); a gas stove always works.
    // GĐ14: a campfire needs no power — it IS the stove, so it counts
    // as working (the button guard below uses stoveWorks).
    const stove = this.cookStove >= 0 ? this.nearestStove(this.cookStove) : null;
    const stoveWorks =
      this.cookFireId !== null || (this.cookStove >= 0 && this.stoveWorks(this.cookStove));
    const stoveLine =
      this.cookFireId !== null
        ? 'Lửa trại — nấu được, không cần điện'
        : !stove
          ? 'Không tìm thấy bếp'
          : stove.gas
            ? 'Bếp ga — không cần điện'
            : this.isBuildingPowered(this.cookStove)
              ? 'Bếp điện — có điện'
              : 'Bếp điện — MẤT ĐIỆN, không nấu được (cần máy phát điện hoặc bếp ga)';
    if (sel) {
      const canCook = chk.ok && stoveWorks;
      const btn = mkText(16, btnY, 'Nấu [Enter]', {
        fontSize: '14px',
        backgroundColor: canCook ? '#4a6a8a' : '#555555',
      });
      btn.setInteractive({ useHandCursor: true });
      btn.on('pointerdown', () => this.cookSelected());
      c.add(btn);
      if (!chk.ok) {
        c.add(mkText(150, btnY, `Thiếu: ${chk.missing.join(', ')}`, { fontSize: '14px', color: '#e08a8a' }));
      } else if (!stoveWorks) {
        c.add(mkText(150, btnY, 'Bếp mất điện!', { fontSize: '14px', color: '#e08a8a' }));
      }
    }
    c.add(
      mkText(16, H - 44, stoveLine, {
        fontSize: '14px',
        color: stoveWorks ? '#c8e0a8' : '#e08a8a',
      }),
    );
    c.add(
      mkText(16, H - 26, 'Chuột: chọn món  |  Enter: nấu  |  Esc: đóng  |  Đồ nấu chín no hơn đồ sống', {
        fontSize: '14px',
        color: '#aaaaaa',
      }),
    );
  }

  /** Enter (or the button) on the selected cooking recipe. */
  private cookSelected(): void {
    const r = COOK_RECIPES[this.cookSel];
    if (!r) return;
    const chk = canCraft(r, this.inventory, this.character.skills, this.magazinesRead);
    if (!chk.ok) {
      this.showNotice(`Thiếu: ${chk.missing.join(', ')}`);
      return;
    }
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    // GĐ14: cooking on a campfire needs no power — just a lit fire
    // within reach (a stove still needs the stove checks below).
    if (this.cookFireId !== null) {
      if (!this.cookFireNear(this.cookFireId, 2.5)) {
        this.showNotice('Phải đứng gần lửa trại để nấu');
        return;
      }
      this.startTimed({
        kind: 'cook',
        label: `Nấu: ${r.name}`,
        total: r.timeSec,
        left: r.timeSec,
        cookId: r.id,
        campfireId: this.cookFireId,
      });
      return;
    }
    if (this.cookStove < 0 || !this.cookStoveNear(this.cookStove, 2.5)) {
      this.showNotice('Phải đứng gần bếp để nấu');
      return;
    }
    // GĐ8: an electric stove is dead after the power shutoff (unless a
    // generator powers the building); a gas stove always works.
    if (!this.stoveWorks(this.cookStove)) {
      this.showNotice('Bếp điện không có điện — cần máy phát điện, hoặc tìm bếp ga.');
      return;
    }
    this.startTimed({
      kind: 'cook',
      label: `Nấu: ${r.name}`,
      total: r.timeSec,
      left: r.timeSec,
      cookId: r.id,
      bIdx: this.cookStove,
    });
  }

  // -- farm plot panel (E at a plot) ------------------------------------------
  private openPlot(key: string): void {
    this.closeInventory();
    this.closeCraft();
    this.closeCook();
    this.plotOpen = key;
    this.plotSel = 0;
    this.buildPlotPanel();
  }

  private closePlot(): void {
    this.plotOpen = null;
    if (this.plotPanel) {
      this.plotPanel.destroy();
      this.plotPanel = null;
    }
    this.plotPanelRect = { x: 0, y: 0, w: 0, h: 0 };
    this.plotActions = [];
  }

  /** Actions available for this plot right now (rebuilt with the panel). */
  private plotActionsFor(p: Plot): { label: string; act: string; arg?: string }[] {
    const acts: { label: string; act: string; arg?: string }[] = [];
    if (p.dead) {
      acts.push({ label: 'Dọn cây chết', act: 'clear' });
    } else if (!p.crop) {
      for (const cid of CROP_IDS) {
        const n = countOfDef(this.inventory, CROPS[cid].seedId);
        if (n > 0) {
          acts.push({
            label: `Trồng ${CROPS[cid].name} (hạt: ${n}, ${CROPS[cid].growthDays} ngày)`,
            act: 'plant',
            arg: cid,
          });
        }
      }
      if (acts.length === 0) {
        acts.push({ label: 'Không có hạt giống trong túi', act: 'none' });
      }
      acts.push({ label: 'Nhổ luống (xóa)', act: 'remove' });
    } else if (isMature(p)) {
      acts.push({ label: `Thu hoạch ${CROPS[p.crop].name}`, act: 'harvest' });
      acts.push({ label: 'Nhổ cây', act: 'clear' });
    } else {
      const can = this.nearestCan();
      if (can && (can.water ?? 0) > 0) {
        acts.push({
          label: `Tưới nước (bình còn ${can.water}/${itemDef(can).waterCap})`,
          act: 'water',
        });
      } else {
        acts.push({ label: 'Tưới nước (bình hết nước — đổ đầy ở hồ)', act: 'none' });
      }
      // GĐ52: fertilize with compost — one compost per crop cycle,
      // +30% growth and +1 yield at harvest. GĐ77: bone meal is a
      // second fertiliser (same effect) — the panel offers compost
      // first when both are held, bone meal when there is no compost.
      if (!p.fertilized) {
        const n = countOfDef(this.inventory, 'compost');
        const m = countOfDef(this.inventory, 'bone_meal');
        if (n > 0) {
          acts.push({
            label: `Bón phân compost (còn ${n}) — lớn nhanh hơn 30%, thu hoạch +1`,
            act: 'fertilize',
          });
        } else if (m > 0) {
          acts.push({
            label: `Bón bột xương (còn ${m}) — lớn nhanh hơn 30%, thu hoạch +1`,
            act: 'fertilizeBone',
          });
        } else {
          acts.push({
            label: 'Bón phân compost (không có phân — ủ đồ thối / lá khô trong thùng ủ)',
            act: 'none',
          });
        }
      }
      acts.push({ label: 'Nhổ cây', act: 'clear' });
    }
    return acts;
  }

  private buildPlotPanel(): void {
    if (this.plotPanel) this.plotPanel.destroy();
    const p = this.plotOpen ? this.plots.get(this.plotOpen) : undefined;
    if (!p) {
      this.closePlot();
      return;
    }
    this.plotActions = this.plotActionsFor(p);
    const W = 520;
    const H = 340;
    // eye-fix3: scale-to-fit (see buildPanel).
    const fit = fitPanelRect(this.scale.width, this.scale.height, W, H);
    this.plotPanelRect = { x: fit.x, y: fit.y, w: fit.w, h: fit.h };
    const zp = this.screenToUiPoint(fit.x, fit.y);
    const c = this.add
      .container(zp.x, zp.y)
      .setScrollFactor(0)
      .setDepth(1500)
      .setScale(fit.fit / (this.cameras.main.zoom || 1));
    this.plotPanel = c;
    const mkText = (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string; backgroundColor?: string },
    ): Phaser.GameObjects.Text =>
      this.add
        .text(x, y, text, {
          fontFamily: UI_FONT,
          fontSize: style.fontSize ?? '14px',
          color: style.color ?? '#ffffff',
          backgroundColor: style.backgroundColor,
          padding: { x: 6, y: 3 },
        })
        .setScrollFactor(0);
    c.add(this.add.rectangle(0, 0, W, H, 0x141414, 0.96).setOrigin(0, 0));
    c.add(this.add.rectangle(0, 0, W, H).setOrigin(0, 0).setStrokeStyle(2, 0x8a8a8a));
    c.add(mkText(16, 12, 'Luống trồng  [E]', { fontSize: '16px', color: '#ffd75e' }));
    const closeBtn = mkText(W - 110, 12, 'Đóng [E]', { fontSize: '14px', backgroundColor: '#8a3a26' });
    closeBtn.setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closePlot());
    c.add(closeBtn);
    // state
    const stateLines = [plotLabel(p)];
    if (p.crop && !p.dead && !isMature(p)) {
      stateLines.push(
        `Giai đoạn ${growthStage(p) + 1}/5 — ${CROPS[p.crop].name} (${CROPS[p.crop].growthDays} ngày để chín)`,
      );
      if (p.water <= 0) stateLines.push(`Đất khô! Cây không lớn, khô ${Math.floor(p.dryDays)} ngày (chết sau ${FARM.dryDeathDays} ngày)`);
      else stateLines.push(`Đất ẩm ${Math.round(p.water)}% (tốc độ lớn x${growthMult(p.water)})`);
      // GĐ52: fertilized state (the +30% is already in the growth rate)
      if (p.fertilized) stateLines.push('Đã bón phân compost: lớn nhanh hơn 30%, thu hoạch +1');
    }
    if (p.dead) stateLines.push('Cây đã chết vì khô — dọn đi rồi trồng lại.');
    stateLines.forEach((line, i) => {
      c.add(mkText(16, 44 + i * 22, line, { fontSize: '14px', color: '#c8e0a8' }));
    });
    // actions
    const ROW_H = 30;
    let y = 44 + stateLines.length * 22 + 14;
    c.add(mkText(16, y, 'Hành động', { fontSize: '14px', color: '#9ac8e0' }));
    y += 24;
    this.plotActions.forEach((a, idx) => {
      if (idx === this.plotSel) {
        c.add(this.add.rectangle(12, y - 2, W - 24, ROW_H, 0x3a5a7a, 0.9).setOrigin(0, 0));
      }
      const t = mkText(16, y + 4, a.label, {
        fontSize: '14px',
        color: a.act === 'none' ? '#888888' : '#ffffff',
      });
      t.setInteractive({ useHandCursor: true });
      t.on('pointerdown', () => {
        this.plotSel = idx;
        this.plotSelected();
      });
      c.add(t);
      y += ROW_H;
    });
    c.add(
      mkText(16, H - 26, 'Chuột / Enter: chọn  |  Esc: đóng  |  Tưới 1 đơn vị = +50 nước', {
        fontSize: '14px',
        color: '#aaaaaa',
      }),
    );
  }

  /** Enter (or a click) on the selected plot action. */
  private plotSelected(): void {
    const p = this.plotOpen ? this.plots.get(this.plotOpen) : undefined;
    if (!p) {
      this.closePlot();
      return;
    }
    const a = this.plotActions[this.plotSel];
    if (!a || a.act === 'none') return;
    if (a.act === 'plant' && a.arg) {
      const cid = a.arg as CropId;
      if (countOfDef(this.inventory, CROPS[cid].seedId) < 1) {
        this.showNotice('Không còn hạt giống này');
        return;
      }
      removeDefs(this.inventory, CROPS[cid].seedId, 1);
      p.crop = cid;
      p.progress = 0;
      p.dryDays = 0;
      p.dead = false;
      // GĐ52: a fresh crop starts unfertilized — the previous cycle's
      // compost was consumed with it.
      p.fertilized = false;
      this.showNotice(`Đã trồng ${CROPS[cid].name} (chín sau ${CROPS[cid].growthDays} ngày)`);
      this.gainSkillXp('farming', SKILL_XP.farmingPlant);
      this.buildPlotPanel();
    } else if (a.act === 'fertilize') {
      // GĐ52: one compost per crop cycle — +30% growth, +1 yield.
      if (!p.crop || p.dead || isMature(p) || p.fertilized) return;
      if (countOfDef(this.inventory, 'compost') < 1) {
        this.showNotice('Không còn phân compost');
        return;
      }
      removeDefs(this.inventory, 'compost', 1);
      p.fertilized = true;
      this.showNotice('Đã bón phân compost — cây lớn nhanh hơn 30%, thu hoạch +1');
      this.gainSkillXp('farming', SKILL_XP.farmingWater);
      this.buildPlotPanel();
    } else if (a.act === 'fertilizeBone') {
      // GĐ77: bone meal fertilises exactly like compost (+30%
      // growth, +1 yield) — same slot, a second source.
      if (!p.crop || p.dead || isMature(p) || p.fertilized) return;
      if (countOfDef(this.inventory, 'bone_meal') < 1) {
        this.showNotice('Không còn bột xương');
        return;
      }
      removeDefs(this.inventory, 'bone_meal', 1);
      p.fertilized = true;
      this.showNotice('Đã bón bột xương — cây lớn nhanh hơn 30%, thu hoạch +1');
      this.gainSkillXp('farming', SKILL_XP.farmingWater);
      this.buildPlotPanel();
    } else if (a.act === 'water') {
      const can = this.nearestCan();
      if (!can || (can.water ?? 0) <= 0) {
        this.showNotice('Bình tưới hết nước — đổ đầy ở hồ');
        return;
      }
      can.water = (can.water ?? 0) - 1;
      p.water = Math.min(FARM.maxWater, p.water + FARM.waterPerUnit);
      p.dryDays = 0;
      this.showNotice(`Đã tưới (đất ${Math.round(p.water)}%, bình còn ${can.water}/${itemDef(can).waterCap})`);
      this.gainSkillXp('farming', SKILL_XP.farmingWater);
      this.buildPlotPanel();
    } else if (a.act === 'harvest') {
      if (!p.crop || !isMature(p)) return;
      const cid = p.crop;
      // GĐ7: Farming adds +1 yield per 3 levels
      // GĐ52: a fertilized plot yields +1 more (the compost is
      // consumed with the harvest — one compost per crop cycle)
      const n = harvestYield(cid, Math.random, skillLevel(this.character.skills, 'farming'), p.fertilized === true);
      const foodId = CROP_FOOD[cid];
      let dropped = 0;
      for (let i = 0; i < n; i++) {
        const inst = makeItem(foodId, this.clockMin);
        if (!this.inventory.add(inst)) {
          this.groundItems.push({ x: p.x, y: p.y, item: inst });
          dropped++;
        }
      }
      p.crop = null;
      p.progress = 0;
      p.fertilized = false;
      this.showNotice(
        `Thu hoạch: ${CROPS[cid].name} x${n}${dropped ? ` — ${dropped} món rơi xuống đất (túi đầy)` : ''}`,
      );
      this.gainSkillXp('farming', SKILL_XP.farmingHarvest);
      this.buildPlotPanel();
    } else if (a.act === 'clear') {
      p.crop = null;
      p.progress = 0;
      p.dryDays = 0;
      p.dead = false;
      p.fertilized = false;
      this.showNotice('Đã nhổ cây');
      this.buildPlotPanel();
    } else if (a.act === 'remove') {
      this.plots.delete(this.plotOpen!);
      this.showNotice('Đã nhổ luống');
      this.closePlot();
    }
    if (this.invOpen) this.buildPanel();
  }

  /** Draw one farm plot: tilled soil + sprouts by growth stage. */
  private drawPlot(g: Phaser.GameObjects.Graphics, p: Plot): void {
    this.fillWorldPoly(
      g,
      [
        [p.x - 0.5, p.y - 0.5],
        [p.x + 0.5, p.y - 0.5],
        [p.x + 0.5, p.y + 0.5],
        [p.x - 0.5, p.y + 0.5],
      ],
      p.water > 0 ? 0x4a3220 : 0x6a4a2a,
      0,
    );
    const stage = growthStage(p);
    const c = worldToScreen(p.x, p.y, 0);
    const sx = Math.round(c.x);
    const sy = Math.round(c.y);
    if (p.dead) {
      // withered plant: grey-brown cross
      g.lineStyle(1, 0x8a7a5a, 1);
      g.lineBetween(sx - 5, sy - 8, sx + 5, sy - 2);
      g.lineBetween(sx + 5, sy - 8, sx - 5, sy - 2);
      return;
    }
    if (!p.crop || stage === 0) return; // bare soil / just-planted seed
    const h = 2 + stage * 2; // sprout height grows with the stage
    const green =
      p.crop === 'cabbage' ? 0x7ac85a : p.crop === 'carrot' ? 0x5aa84a : p.crop === 'potato' ? 0x6ab84a : 0x4a9a4a;
    g.fillStyle(green, 1);
    g.fillRect(sx - 6, sy - 4 - h, 3, h);
    g.fillRect(sx - 1, sy - 4 - h, 3, h);
    g.fillRect(sx + 4, sy - 4 - h, 3, h);
    if (stage === 4) {
      // mature crop: coloured dots (cabbage head / tomato fruit)
      const dot = p.crop === 'tomato' ? 0xd03a2a : p.crop === 'carrot' ? 0xe08a2a : 0xc8e08a;
      g.fillStyle(dot, 1);
      g.fillRect(sx - 3, sy - 6 - h, 2, 2);
      g.fillRect(sx + 2, sy - 5 - h, 2, 2);
    }
  }

  // -- barricade / dismantle / build actions (B / N / F / placement) --
  private tryBarricade(bIdx?: number): void {
    // FLOAT PROMPT (menu fix): bIdx rõ ràng khi bấm từ menu chuột phải
    // (cửa được chọn có thể không phải cửa gần nhất); không truyền thì
    // giữ hành vi cũ — cửa gần nhất, không có thì chắn cửa sổ.
    const t = bIdx !== undefined ? { bIdx, dist: 0 } : this.nearestBarricade;
    if (!t) {
      if (this.nearestWindow) {
        this.tryBarricadeWindow(this.nearestWindow.bIdx, this.nearestWindow.winIdx);
        return;
      }
      this.showNotice('Không có cửa hoặc cửa sổ nào gần đây để chắn');
      return;
    }
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    const s = this.barricadeOf(t.bIdx);
    if (s.doorHp <= 0) {
      this.showNotice('Cửa đã hỏng — không chắn được');
      return;
    }
    if (s.planks >= BARRICADE.maxPlanks) {
      this.showNotice(`Cửa đã chắn kín (${BARRICADE.maxPlanks} ván)`);
      return;
    }
    if (!hasTool(this.inventory, 'hammer')) {
      this.showNotice('Cần búa để chắn cửa');
      return;
    }
    if (countOfDef(this.inventory, 'plank') < 1) {
      this.showNotice('Cần 1 ván gỗ');
      return;
    }
    if (countOfDef(this.inventory, 'nails') < BARRICADE.nailsPerPlank) {
      this.showNotice(`Cần ${BARRICADE.nailsPerPlank} đinh`);
      return;
    }
    this.startTimed({
      kind: 'barricade',
      label: 'Chắn cửa (đóng ván)',
      total: BARRICADE.addTimeSec,
      left: BARRICADE.addTimeSec,
      bIdx: t.bIdx,
    });
  }

  /**
   * GĐ14: O near a door — weld a steel plate onto it (Metalworking 1+).
   * Costs 2 metal sheets + 1 gas canister (the weld consumes propane);
   * the welding torch is the tool (kept, not consumed). Max 2 plates
   * per door; one plate is 60 + 6/level HP — twice a wooden plank.
   */
  private tryBarricadeMetal(bIdx?: number): void {
    // FLOAT PROMPT (menu fix): bIdx rõ ràng khi bấm từ menu chuột phải
    // (xem tryBarricade); không truyền thì giữ hành vi cũ.
    const t = bIdx !== undefined ? { bIdx, dist: 0 } : this.nearestBarricade;
    if (!t) {
      this.showNotice('Không có cửa nào gần đây để hàn thép');
      return;
    }
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    const s = this.barricadeOf(t.bIdx);
    if (s.doorHp <= 0) {
      this.showNotice('Cửa đã hỏng — không hàn được nữa');
      return;
    }
    if (s.metal >= BARRICADE.maxMetalPlates) {
      this.showNotice(`Cửa đã hàn kín (${BARRICADE.maxMetalPlates} tấm thép)`);
      return;
    }
    const mw = skillLevel(this.character.skills, 'metalworking');
    if (!canWeldPlate(mw)) {
      this.showNotice('Hàn cửa thép cần Kim khí cấp 1');
      return;
    }
    if (!hasTool(this.inventory, 'welding_torch')) {
      this.showNotice('Cần mỏ hàn để hàn thép');
      return;
    }
    if (countOfDef(this.inventory, 'metal_sheet') < BARRICADE.metalSheetsPerPlate) {
      this.showNotice(`Cần ${BARRICADE.metalSheetsPerPlate} tấm kim loại`);
      return;
    }
    if (countOfDef(this.inventory, 'gas_canister') < METAL.gasPerWeld) {
      this.showNotice('Cần 1 bình gas để hàn');
      return;
    }
    this.startTimed({
      kind: 'barricadeMetal',
      label: 'Hàn tấm thép lên cửa',
      total: METAL.weldTimeSec,
      left: METAL.weldTimeSec,
      bIdx: t.bIdx,
    });
  }

  private tryUnbarricade(bIdx?: number): void {
    // FLOAT PROMPT (menu fix): bIdx rõ ràng khi bấm từ menu chuột phải
    // (xem tryBarricade); không truyền thì giữ hành vi cũ — cửa gần
    // nhất, không có thì gỡ ván cửa sổ. Thép là lớp ngoài cùng nên
    // luôn gỡ thép trước (mục 'Gỡ ván' trong menu chỉ hiện khi metal
    // đã = 0 nên không bao giờ vào nhầm nhánh thép).
    const t = bIdx !== undefined ? { bIdx, dist: 0 } : this.nearestBarricade;
    if (!t) {
      if (this.nearestWindow) {
        this.tryUnbarricadeWindow(this.nearestWindow.bIdx, this.nearestWindow.winIdx);
        return;
      }
      this.showNotice('Không có cửa nào gần đây để gỡ ván');
      return;
    }
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    const s = this.barricadeOf(t.bIdx);
    // GĐ14: steel is the outermost layer — it is cut off first (the
    // torch is the tool; a wood plank cannot be reached under steel).
    // Cutting a plate off returns 1 sheet (the other was consumed by
    // the weld); the gas is gone for good.
    if (s.metal > 0) {
      if (!hasTool(this.inventory, 'welding_torch')) {
        this.showNotice('Cần mỏ hàn để gỡ tấm thép');
        return;
      }
      this.startTimed({
        kind: 'unbarricadeMetal',
        label: 'Gỡ tấm thép khỏi cửa',
        total: METAL.unplateTimeSec,
        left: METAL.unplateTimeSec,
        bIdx: t.bIdx,
      });
      return;
    }
    if (s.planks <= 0) {
      this.showNotice('Cửa chưa được chắn');
      return;
    }
    if (!hasTool(this.inventory, 'hammer')) {
      this.showNotice('Cần búa để gỡ ván');
      return;
    }
    this.startTimed({
      kind: 'unbarricade',
      label: 'Gỡ ván chắn cửa',
      total: BARRICADE.removeTimeSec,
      left: BARRICADE.removeTimeSec,
      bIdx: t.bIdx,
    });
  }

  private tryDismantle(): void {
    const t = this.nearestDismantle;
    if (!t) {
      this.showNotice('Không có đồ nào phá được gần đây');
      return;
    }
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (!hasTool(this.inventory, 'hammer')) {
      this.showNotice('Cần búa để phá đồ');
      return;
    }
    const it = this.getInterior(t.bIdx);
    const f = it.furniture.find((x) => x.id === t.furnId);
    if (!f) return;
    if (f.container && this.lootFor(t.bIdx, t.furnId).length > 0) {
      this.showNotice('Tủ còn đồ — lấy hết đồ ra trước');
      return;
    }
    const time = countOfDef(this.inventory, 'axe') > 0 ? DISMANTLE_TIME_AXE_SEC : DISMANTLE_TIME_SEC;
    this.startTimed({
      kind: 'dismantle',
      label: `Phá: ${FURNITURE_NAME[f.kind]}`,
      total: time,
      left: time,
      bIdx: t.bIdx,
      furnId: t.furnId,
    });
  }

  /** The 1m tile in front of the player (placement ghost), grid-snapped. */
  private ghostTile(): { x: number; y: number } {
    return {
      x: Math.floor(this.player.x + this.faceDir.x * 1.5) + 0.5,
      y: Math.floor(this.player.y + this.faceDir.y * 1.5) + 0.5,
    };
  }

  /** GĐ4: is this tile a legal build spot right now? */
  private buildValidity(x: number, y: number): { ok: boolean; reason: string } {
    return canBuildAt(x, y, {
      isWater: (wx, wy) => this.map.water.some((w) => pointInPoly(wx, wy, w.poly)),
      isInsideBuilding: (wx, wy) => this.insideBuilding(wx, wy) >= 0,
      // GĐ14: campfires count as built objects here — no wall (or
      // second campfire) on top of a campfire
      // GĐ15: traps count too — no wall on top of a trap
      builtNear: (wx, wy, r) =>
        this.built.some((b) => Math.hypot(b.x - wx, b.y - wy) < r) ||
        this.campfires.some((c) => Math.hypot(c.x - wx, c.y - wy) < r) ||
        this.traps.some((t) => Math.hypot(t.x - wx, t.y - wy) < r),
      actorNear: (wx, wy, r) =>
        Math.hypot(this.player.x - wx, this.player.y - wy) < r ||
        this.zombies.some((z) => z.state !== 'dying' && Math.hypot(z.x - wx, z.y - wy) < r),
      inBounds: (wx, wy) =>
        wx >= this.mapBBox.minX &&
        wx <= this.mapBBox.maxX &&
        wy >= this.mapBBox.minY &&
        wy <= this.mapBBox.maxY,
    });
  }

  /** GĐ15: is this tile a legal trap spot right now? A trap needs
   * open ground — the normal build rule (see buildValidity) plus no
   * road and no other trap on the tile (canTrapAt in trapping.ts). */
  private trapValidity(x: number, y: number): { ok: boolean; reason: string } {
    return canTrapAt(x, y, {
      isWater: (wx, wy) => this.map.water.some((w) => pointInPoly(wx, wy, w.poly)),
      isInsideBuilding: (wx, wy) => this.insideBuilding(wx, wy) >= 0,
      roadEdgeDist: (wx, wy) => this.roadEdgeDist(wx, wy),
      builtNear: (wx, wy, r) =>
        this.built.some((b) => Math.hypot(b.x - wx, b.y - wy) < r) ||
        this.campfires.some((c) => Math.hypot(c.x - wx, c.y - wy) < r) ||
        this.traps.some((t) => Math.hypot(t.x - wx, t.y - wy) < r),
      trapNear: (wx, wy, r) => this.traps.some((t) => Math.hypot(t.x - wx, t.y - wy) < r),
      actorNear: (wx, wy, r) =>
        Math.hypot(this.player.x - wx, this.player.y - wy) < r ||
        this.zombies.some((z) => z.state !== 'dying' && Math.hypot(z.x - wx, z.y - wy) < r),
      inBounds: (wx, wy) =>
        wx >= this.mapBBox.minX &&
        wx <= this.mapBBox.maxX &&
        wy >= this.mapBBox.minY &&
        wy <= this.mapBBox.maxY,
    });
  }

  /** Enter in placement mode: start building on the ghost tile. */
  private tryPlaceBuild(): void {
    if (!this.placing) return;
    // GĐ8: a generator is an item, not a recipe — no ingredients to
    // check, just the placement timer (the item is consumed on completion)
    if (this.placing.buildKind === 'generator') {
      if (this.timed) {
        this.showNotice('Đang làm việc khác — đợi xong đã');
        return;
      }
      const g = this.ghostTile();
      const v = this.buildValidity(g.x, g.y);
      if (!v.ok) {
        this.showNotice(`Không đặt được: ${v.reason}`);
        return;
      }
      this.startTimed({
        kind: 'build',
        label: 'Đặt máy phát điện',
        total: BUILD_TIME_SEC,
        left: BUILD_TIME_SEC,
        recipeId: 'generator',
        buildKind: 'generator',
        bx: g.x,
        by: g.y,
      });
      return;
    }
    const r = recipeById(this.placing.recipeId);
    if (!r) return;
    const chk = canCraft(r, this.inventory, this.character.skills, this.magazinesRead);
    if (!chk.ok) {
      this.showNotice(`Thiếu: ${chk.missing.join(', ')}`);
      return;
    }
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    const g = this.ghostTile();
    // GĐ15: traps use the trap rule (no road, no other trap on the
    // tile) instead of the plain build rule
    const isTrapKind = this.placing.buildKind === 'trap_snare' || this.placing.buildKind === 'trap_cage';
    const v = isTrapKind ? this.trapValidity(g.x, g.y) : this.buildValidity(g.x, g.y);
    if (!v.ok) {
      this.showNotice(isTrapKind ? `Không đặt bẫy được: ${v.reason}` : `Không xây được: ${v.reason}`);
      return;
    }
    this.startTimed({
      kind: 'build',
      label: `Xây: ${r.name}`,
      total: BUILD_TIME_SEC,
      left: BUILD_TIME_SEC,
      recipeId: r.id,
      buildKind: this.placing.buildKind,
      bx: g.x,
      by: g.y,
    });
  }

  // -- sleep --
  private trySleep(): void {
    if (this.timed) {
      this.showNotice('Đang làm việc khác — đợi xong đã');
      return;
    }
    if (!canSleep(this.fatigue)) {
      this.showNotice(
        `Chưa buồn ngủ (mệt ${Math.round(this.fatigue)}/100 — cần ≤ ${SLEEP.tiredThreshold})`,
      );
      return;
    }
    // GĐ62: with an alarm clock in the bag, a night sleep asks for the
    // wake hour first (Zomboid: the alarm wakes you). A daytime nap
    // never asks — the alarm hour is a night thing (04:00–10:00), and
    // a nap is 4 hours by design.
    const hour = (this.clockMin % 1440) / 60;
    const isNight = hour >= 18 || hour < SLEEP.wakeHour;
    if (isNight && countOfDef(this.inventory, 'alarm_clock') > 0) {
      this.openAlarmPanel();
      return;
    }
    this.startSleep(null);
  }

  /** Actually fall asleep (the spot follows the position — see GĐ58).
   * `alarmHour` is the wake hour picked on the alarm panel, or null
   * for the default 07:00 / 4-hour nap. */
  private startSleep(alarmHour: number | null): void {
    // GĐ63: sleeping ends the beta-blocker effect (B42 — "Sleeping
    // ends the effect"). The sleeping pill and the antidepressant keep
    // running — only beta blockers end on sleep.
    this.meds = clearBetaBlocker(this.meds);
    const near = this.zombies.some(
      (z) => z.state !== 'dying' && Math.hypot(z.x - this.player.x, z.y - this.player.y) < 10,
    );
    // GĐ58: sleep quality — the spot follows the position: a bed within
    // 2m (hotel beds are the good ones), otherwise the floor indoors
    // or the ground outdoors. GĐ71: a sleeping bag in the inventory
    // makes any spot sleep like a bed (magazine recipe).
    this.sleepSpot = classifySleepSpot({
      nearBed: this.nearBedFurniture(),
      insideBuilding: this.currentBuilding >= 0,
      hotelBed:
        this.currentBuilding >= 0 && this.map.buildings[this.currentBuilding]?.type === 'hotel',
      hasSleepingBag: countOfDef(this.inventory, 'sleeping_bag') > 0,
    });
    this.sleepAlarmHour = alarmHour;
    if (alarmHour !== null) this.alarmHour = alarmHour;
    this.sleeping = true;
    // fix-tutorial-rebind (B5): bước 5 — ngủ khi mệt (ngủ thật, kể cả
    // ngủ gục do say — xem startSleep).
    this.onTutorialEvent('sleep');
    this.sleepWakeMin =
      alarmHour !== null ? alarmWakeAt(this.clockMin, alarmHour) : sleepWakeAt(this.clockMin);
    this.showSleepOverlay();
    const spot = SLEEP_SPOTS[this.sleepSpot];
    // GĐ71: say the bag is doing the work when there is no real bed.
    const bagged = !this.nearBedFurniture() && countOfDef(this.inventory, 'sleeping_bag') > 0;
    this.showNotice(
      alarmHour !== null
        ? `Ngủ trên ${spot.label} — báo thức ${String(alarmHour).padStart(2, '0')}:00${bagged ? ' (túi ngủ)' : ''}`
        : `Ngủ trên ${spot.label} — ${spot.detail}${bagged ? ' (nhờ túi ngủ)' : ''}`,
    );
    if (near) this.showNotice('Có zombie gần đây — ngủ sẽ nguy hiểm!');
  }

  /** A bed within the 2m interact reach (same check as the bed pill). */
  private nearBedFurniture(): boolean {
    if (this.currentBuilding < 0) return false;
    const it = this.getInterior(this.currentBuilding);
    for (const f of it.furniture) {
      if (f.kind === 'bed' && Math.hypot(f.x - this.player.x, f.y - this.player.y) < 2) return true;
    }
    return false;
  }

  private wakeUp(reason: string, natural = false): void {
    if (!this.sleeping) return;
    this.sleeping = false;
    this.hideSleepOverlay();
    this.sleepAlarmHour = null;
    // GĐ58: only a NATURAL wake (fully rested, or the 07:00 / nap timer
    // — GĐ62: or the alarm ringing) can end a rough night — being woken
    // by a bite, a fire or a break-in cuts the sleep short, so no sore
    // roll and no counter.
    let note = reason;
    if (natural) {
      const spot = SLEEP_SPOTS[this.sleepSpot];
      if (rollWakeSore(this.sleepSpot, this.roughNights, Math.random)) {
        addSoreness(this.medical, this.clockMin, spot.sorePain, spot.soreHours);
        note = `${reason} — cổ đau nhức vì ngủ chỗ cứng`;
      }
      this.roughNights = roughNightsAfterWake(this.sleepSpot, this.roughNights);
    }
    this.showNotice(note);
  }

  private updateSleepWake(): void {
    if (!this.sleeping) return;
    if (this.clockMin >= this.sleepWakeMin) {
      // GĐ62: the alarm rings when it wakes you (Zomboid: 15 tiles) —
      // zombies nearby hear it and investigate.
      if (this.sleepAlarmHour !== null) {
        this.emitNoiseRadius(this.player.x, this.player.y, ALARM_NOISE_RADIUS);
        this.wakeUp(`Báo thức reo — đã dậy lúc ${String(this.sleepAlarmHour).padStart(2, '0')}:00`, true);
      } else {
        this.wakeUp('Đã ngủ dậy', true);
      }
    }
  }

  private showSleepOverlay(): void {
    if (this.sleepOverlay) this.sleepOverlay.destroy();
    const w = this.scale.width;
    const h = this.scale.height;
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(800);
    c.add(this.add.rectangle(0, 0, w, h, 0x05050a, 0.72).setOrigin(0, 0));
    this.sleepOverlay = c;
    this.sleepText.setPosition(w / 2, h / 2);
    this.sleepText.setVisible(true);
    // eye-fix2: lớp tối ngủ cũng phải phủ kín màn hình ở mọi zoom.
    this.layoutDimOverlays();
  }

  private hideSleepOverlay(): void {
    if (this.sleepOverlay) {
      this.sleepOverlay.destroy();
      this.sleepOverlay = null;
    }
    this.sleepText.setVisible(false);
  }

  // --- GĐ2: doors / interiors / collision -----------------------------------
  /** Distance from a point to the nearest road segment (via the road grid). */
  private nearestRoadDist(x: number, y: number): number {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    let best = Infinity;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.roadGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const s of list) {
          const r = this.map.roads[s.road];
          const [x1, y1] = r.pts[s.seg];
          const [x2, y2] = r.pts[s.seg + 1];
          best = Math.min(best, distToSegment(x, y, x1, y1, x2, y2));
        }
      }
    }
    return best;
  }

  /** Cached door for a building (deterministic: front edge = nearest road). */
  private getDoor(bIdx: number): DoorInfo {
    let d = this.doorCache.get(bIdx);
    if (!d) {
      d = computeDoor(this.map.buildings[bIdx], (x, y) => this.nearestRoadDist(x, y));
      this.doorCache.set(bIdx, d);
    }
    return d;
  }

  private isDoorOpen(bIdx: number): boolean {
    return this.doorOpen.get(bIdx) ?? false;
  }

  // --- GĐ4: barricades / door HP -------------------------------------------
  private barricadeOf(bIdx: number): BarricadeState {
    let s = this.barricades.get(bIdx);
    if (!s) {
      s = freshBarricade();
      this.barricades.set(bIdx, s);
    }
    // GĐ14: saves from before steel plates have no metal fields — a
    // missing field is 0 plates at full HP (a loaded barricade is
    // still exactly the wood it was; nothing is invented).
    if (s.metal === undefined) s.metal = 0;
    if (s.metalHp === undefined) s.metalHp = BARRICADE.metalPlateHp;
    return s;
  }

  private doorPlanks(bIdx: number): number {
    return this.barricadeOf(bIdx).planks;
  }

  /** GĐ14: steel plates on this door (0 when there are none). */
  private doorMetal(bIdx: number): number {
    return this.barricadeOf(bIdx).metal;
  }

  private isDoorBroken(bIdx: number): boolean {
    return this.barricadeOf(bIdx).doorHp <= 0;
  }

  /** Lazy interior generation (first time the player enters the building). */
  private getInterior(bIdx: number): Interior {
    let it = this.interiors.get(bIdx);
    if (!it) {
      // seed = building index: same layout every run (Zomboid's map is fixed)
      it = generateInterior(this.map.buildings[bIdx], 1000003 + bIdx * 7919, this.getDoor(bIdx));
      this.interiors.set(bIdx, it);
    }
    return it;
  }

  /** Is the point inside any building footprint (ignoring walls)? */
  private insideBuilding(x: number, y: number): number {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) {
          if (pointInPoly(x, y, this.map.buildings[i].poly)) return i;
        }
      }
    }
    return -1;
  }

  /** True if nothing (player or zombie) is standing in the door passage. */
  private doorPassageClear(bIdx: number): boolean {
    const door = this.getDoor(bIdx);
    if (pointInDoorPassage(this.player.x, this.player.y, door)) return false;
    for (const z of this.zombies) {
      if (z.state !== 'dying' && pointInDoorPassage(z.x, z.y, door)) return false;
    }
    return true;
  }

  private isBlocked(x: number, y: number, ignoreCar?: CarState): boolean {
    // GĐ9: cars are solid obstacles for everyone on foot (a parked
    // car's footprint blocks pedestrians and zombies, who must walk
    // around it); the DRIVEN car itself is ignored via `ignoreCar`
    for (const c of this.cars) {
      if (c === ignoreCar) continue;
      // 6m AABB reject — the cars list is small but this runs per
      // zombie per frame, so keep the cheap check first
      if (Math.abs(c.x - x) > 6 || Math.abs(c.y - y) > 6) continue;
      if (pointInCar(x, y, c, 0.15)) return true;
    }
    // GĐ2: buildings are hollow shells — only their walls block, plus
    // interior walls/furniture of generated interiors. A door that is
    // open leaves a gap in the wall band (players AND zombies can pass).
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) {
          const b = this.map.buildings[i];
          // quick reject: further than the wall band from the bbox
          const bb = polyBBox(b.poly);
          if (x < bb.minX - 1 || x > bb.maxX + 1 || y < bb.minY - 1 || y > bb.maxY + 1) continue;
          // wall band (one distance computation; the door passage is the
          // only gap, and only while the door is open)
          if (distToBoundary(x, y, b) < 0.25) {
            const door = this.getDoor(i);
            // GĐ4: a broken door's passage is open for good
            const open = this.isDoorOpen(i) || this.isDoorBroken(i);
            if (!(open && pointInDoorPassage(x, y, door))) return true;
          }
          // interior walls + furniture (only for generated interiors)
          const it = this.interiors.get(i);
          if (it) {
            if (isInteriorWallBlocked(x, y, it.walls)) return true;
            if (isFurnitureBlocked(x, y, it.furniture)) return true;
          }
        }
      }
    }
    // GĐ4: built walls and crates block movement (floors do not)
    for (const bl of this.built) {
      if (bl.kind === 'floor') continue;
      if (Math.abs(x - bl.x) < 0.65 && Math.abs(y - bl.y) < 0.65) return true;
    }
    // GĐ10: tree trunks block movement (0.5m radius, grid lookup)
    if (this.treeGrid) {
      for (const t of this.treesNear(x, y, 2)) {
        if (Math.hypot(x - t.x, y - t.y) < 0.5) return true;
      }
    }
    // world variety: solid street props block movement (bikes, stalls,
    // bins, benches, lamps, billboards); ground props (bushes, tufts,
    // puddles, litter) have r = 0 and never block
    for (const p of this.propsNear(x, y, 2)) {
      if (Math.hypot(x - p.x, y - p.y) < p.r) return true;
    }
    // water (few polygons: check all)
    for (const w of this.map.water) {
      if (pointInPoly(x, y, w.poly)) return true;
    }
    return false;
  }

  /** GĐ10: trees within `radius` metres of (x, y) via the tree grid. */
  private treesNear(x: number, y: number, radius: number): TreeSpot[] {
    const out: TreeSpot[] = [];
    if (!this.treeGrid) return out;
    const x0 = Math.floor((x - radius) / TREE_CELL);
    const x1 = Math.floor((x + radius) / TREE_CELL);
    const y0 = Math.floor((y - radius) / TREE_CELL);
    const y1 = Math.floor((y + radius) / TREE_CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const cell = this.treeGrid.get(`${cx},${cy}`);
        if (cell) out.push(...cell);
      }
    }
    return out;
  }

  /** World variety: solid street props within `radius` metres of (x, y). */
  private propsNear(x: number, y: number, radius: number): StreetProp[] {
    const out: StreetProp[] = [];
    const x0 = Math.floor((x - radius) / PROP_CELL);
    const x1 = Math.floor((x + radius) / PROP_CELL);
    const y0 = Math.floor((y - radius) / PROP_CELL);
    const y1 = Math.floor((y + radius) / PROP_CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const cell = this.propGrid.get(`${cx},${cy}`);
        if (cell) out.push(...cell);
      }
    }
    return out;
  }

  // --- rendering ---------------------------------------------------------------
  private draw(dt = 1 / 60): void {
    const g = this.gfx;
    // PIXELLAB TRIAL: top world layer (see the sorted loop below)
    const gTop = this.gfxTop;
    const cam = this.cameras.main;
    const view = cam.worldView;
    const m = 80; // cull margin, px
    g.clear();
    gTop.clear();
    this.fovGfx?.clear();
    this.doorUnderGfx?.clear();
    this.doorOverGfx?.clear();
    this.zPoolUsed = 0;
    this.bPoolUsed = 0;
    this.cPoolUsed = 0;
    this.tPoolUsed = 0;
    this.kPoolUsed = 0;
    this.fPoolUsed = 0;
    this.pPoolUsed = 0;

    // GĐ44: 60 FPS Chunked Painted Terrain (real Zomboid grass/asphalt/sidewalk/water textures!)
    const chunksReady =
      this.terrainChunks !== null &&
      this.terrainChunks.update(view, {
        map: this.map,
        worldCover: this.worldCover,
        mapDetails: this.mapDetails,
        roadGrid: this.roadGrid,
        cellSize: CELL,
      });
    if (this.groundGrainTile) {
      this.groundGrainTile.setVisible(!chunksReady && this.gfxSettings.quality !== 'low');
    }

    // world bbox of the view (invert iso at the 4 corners)
    const c1 = screenToWorld(view.left - m, view.top - m);
    const c2 = screenToWorld(view.right + m, view.top - m);
    const c3 = screenToWorld(view.left - m, view.bottom + m);
    const c4 = screenToWorld(view.right + m, view.bottom + m);
    const wMinX = Math.min(c1.x, c2.x, c3.x, c4.x);
    const wMaxX = Math.max(c1.x, c2.x, c3.x, c4.x);
    const wMinY = Math.min(c1.y, c2.y, c3.y, c4.y);
    const wMaxY = Math.max(c1.y, c2.y, c3.y, c4.y);

    if (!chunksReady) {
      // ground: grass base over the whole map bbox
      this.fillWorldPoly(g, [
        [this.mapBBox.minX, this.mapBBox.minY],
        [this.mapBBox.maxX, this.mapBBox.minY],
        [this.mapBBox.maxX, this.mapBBox.maxY],
        [this.mapBBox.minX, this.mapBBox.maxY],
      ], C.grass, 0);

      // grass patches in view
      for (const p of this.grassPatches) {
        if (p.x < wMinX || p.x > wMaxX || p.y < wMinY || p.y > wMaxY) continue;
        this.fillWorldPoly(g, [
          [p.x, p.y],
          [p.x + p.w, p.y],
          [p.x + p.w, p.y + p.h],
          [p.x, p.y + p.h],
        ], p.c, 0);
      }

      // GĐ16: ground cover — sidewalk/alley/yard/park/market/site,
      // drawn on the grass base and under water/roads/buildings
      if (this.worldCover) drawWorldCover(g, this.worldCover, { minX: wMinX, minY: wMinY, maxX: wMaxX, maxY: wMaxY });
    }

    // water (with GĐ23 animated lake shimmer & raindrop rings + GĐ27 clipped polygons & lakeside railing)
    const isRainingNow = this.currentWeather() === 'rain_light' || this.currentWeather() === 'rain_heavy';
    const waterList = this.mapDetails ? this.mapDetails.clippedWater : this.map.water;
    for (let wi = 0; wi < waterList.length; wi++) {
      const w = waterList[wi];
      const bb = polyBBox(w.poly);
      if (bb.maxX < wMinX || bb.minX > wMaxX || bb.maxY < wMinY || bb.minY > wMaxY) continue;
      if (!chunksReady) this.fillWorldPoly(g, w.poly, C.water, 0);
      if (this.gfxPreset.waterRipples) {
        const step = 11;
        const xStart = Math.max(bb.minX + 3, Math.floor(wMinX / step) * step);
        const yStart = Math.max(bb.minY + 3, Math.floor(wMinY / step) * step);
        const xEnd = Math.min(bb.maxX - 3, wMaxX);
        const yEnd = Math.min(bb.maxY - 3, wMaxY);
        for (let wx = xStart; wx <= xEnd; wx += step) {
          for (let wy = yStart; wy <= yEnd; wy += step) {
            if (!pointInPoly(wx, wy, w.poly)) continue;
            const seed = (wx * 13 + wy * 29 + wi) * 0.17;
            const sp = worldToScreen(wx, wy, 0);
            const shA = waterShimmerAlpha(this.gfxClockSec, seed);
            g.lineStyle(1, 0x8ec2d8, shA);
            const drift = Math.sin(this.gfxClockSec * 1.4 + seed) * 3;
            g.lineBetween(sp.x - 6 + drift, sp.y, sp.x + 6 + drift, sp.y);
            if (isRainingNow) {
              const phase = (this.gfxClockSec * 1.6 + Math.abs(seed)) % 1;
              const rr = (2 + phase * 10);
              g.lineStyle(1, 0xb8dce8, (1 - phase) * 0.42);
              g.strokeEllipse(sp.x, sp.y, rr * 1.8, rr * 0.9);
            }
          }
        }
      }
      g.lineStyle(1.5, C.waterEdge, 0.9);
      this.strokeWorldPoly(g, w.poly, 0);
      // GĐ27: iron lakeside promenade railing around Hồ Hoàng Cầu & Hồ Thành Công
      if (w.name === 'Hồ Hoàng Cầu' || w.name === 'Hồ Thành Công') {
        g.lineStyle(1, 0x62706c, 0.72);
        this.strokeWorldPoly(g, w.poly, 0.55);
      }
    }
    if (this.groundGrainTile) {
      this.groundGrainTile.tilePositionX = cam.scrollX * (cam.zoom || 1);
      this.groundGrainTile.tilePositionY = cam.scrollY * (cam.zoom || 1);
    }

    // GĐ5: farm plots (tilled soil + sprouts)
    for (const p of this.plots.values()) {
      if (p.x < wMinX - 1 || p.x > wMaxX + 1 || p.y < wMinY - 1 || p.y > wMaxY + 1) continue;
      this.drawPlot(g, p);
    }

    // roads (segments in view, via grid)
    const segs = new Set<string>();
    const x0 = Math.floor(wMinX / CELL);
    const x1 = Math.floor(wMaxX / CELL);
    const y0 = Math.floor(wMinY / CELL);
    const y1 = Math.floor(wMaxY / CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const list = this.roadGrid.get(this.gridKey(cx, cy));
        if (!list) continue;
        for (const s of list) segs.add(`${s.road}:${s.seg}`);
      }
    }
    const roadColor = (t: string): number =>
      t === 'construction'
        ? 0x7a6850
        : t === 'steps'
          ? 0x848278
          : t === 'footway' || t === 'path' || t === 'cycleway'
            ? C.footway
            : t === 'service'
              ? C.roadSmall
              : C.road;
    const wetSheen = wetAsphaltSheenAlpha(this.currentWeather(), this.typhoon?.floodLevel ?? 0);
    for (const key of segs) {
      const [ri, si] = key.split(':').map(Number);
      const r = this.map.roads[ri];
      const [ax, ay] = r.pts[si];
      const [bx, by] = r.pts[si + 1];
      const curb = roadCurbStyle(r.type);
      if (!chunksReady) {
        if (curb.hasCurb && curb.curbWidthM > 0) {
          this.fillRoadSegment(g, ax, ay, bx, by, r.w + curb.curbWidthM * 2, curb.curbColor);
        }
        this.fillRoadSegment(g, ax, ay, bx, by, r.w, roadColor(r.type));
      }
      // GĐ42: wet-asphalt specular rain sheen on paved Hanoi roads
      if (wetSheen > 0.02 && curb.wetReflectivity >= 0.7) {
        const s1 = worldToScreen(ax, ay, 0.02);
        const s2 = worldToScreen(bx, by, 0.02);
        g.lineStyle(Math.max(1.5, r.w * 0.35), 0x8eb4cc, wetSheen * curb.wetReflectivity * 0.55);
        g.lineBetween(s1.x, s1.y, s2.x, s2.y);
      }
      // GĐ27: road-type details — stone stair treads (steps) & hazard barriers (construction)
      if (r.type === 'steps') {
        const len = Math.hypot(bx - ax, by - ay);
        const steps = Math.min(12, Math.max(2, Math.floor(len / 0.9)));
        const dx = (bx - ax) / (len || 1);
        const dy = (by - ay) / (len || 1);
        const nx = -dy * (r.w * 0.48);
        const ny = dx * (r.w * 0.48);
        g.lineStyle(1, 0x4e4c46, 0.85);
        for (let st = 1; st < steps; st++) {
          const t = st / steps;
          const sx = ax + (bx - ax) * t;
          const sy = ay + (by - ay) * t;
          const p1 = worldToScreen(sx - nx, sy - ny, 0);
          const p2 = worldToScreen(sx + nx, sy + ny, 0);
          g.lineBetween(p1.x, p1.y, p2.x, p2.y);
        }
      } else if (r.type === 'construction') {
        g.lineStyle(2, 0xe07828, 0.8);
        const p1 = worldToScreen(ax, ay, 0.15);
        const p2 = worldToScreen(bx, by, 0.15);
        g.lineBetween(p1.x, p1.y, p2.x, p2.y);
      }
    }
    // GĐ10: road joints — a filled ellipse at every vertex caps the
    // corner gap between two segment quads (the GĐ0 "vết nối hở ở góc
    // cua"). Deduplicated per vertex+width so a crossing draws once.
    if (!chunksReady) {
      const joints = new Map<string, { x: number; y: number; w: number; color: number }>();
      for (const key of segs) {
        const [ri, si] = key.split(':').map(Number);
        const r = this.map.roads[ri];
        for (const [jx, jy] of [r.pts[si], r.pts[si + 1]] as [number, number][]) {
          joints.set(`${jx},${jy}:${r.w}`, { x: jx, y: jy, w: r.w, color: roadColor(r.type) });
        }
      }
      for (const j of joints.values()) {
        const p = worldToScreen(j.x, j.y, 0);
        const { rx, ry } = roadJointRadii(j.w);
        g.fillStyle(j.color, 1);
        g.fillEllipse(p.x, p.y, rx * 2, ry * 2);
      }
      // centre lines on major roads
      g.lineStyle(1, C.centreLine, 0.85);
      for (const key of segs) {
        const [ri, si] = key.split(':').map(Number);
        const r = this.map.roads[ri];
        if (r.type !== 'primary' && r.type !== 'secondary' && r.type !== 'tertiary') continue;
        const [ax, ay] = r.pts[si];
        const [bx, by] = r.pts[si + 1];
        // dashed: draw only the middle 55% of each segment
        const mx1 = ax + (bx - ax) * 0.22;
        const my1 = ay + (by - ay) * 0.22;
        const mx2 = ax + (bx - ax) * 0.78;
        const my2 = ay + (by - ay) * 0.78;
        const s1 = worldToScreen(mx1, my1, 0);
        const s2 = worldToScreen(mx2, my2, 0);
        g.lineBetween(s1.x, s1.y, s2.x, s2.y);
      }
    }
    // GĐ27: zebra crosswalks at major intersections & concrete bridges with railings over Tô Lịch river
    if (this.mapDetails) {
      for (const cw of this.mapDetails.crosswalks) {
        if (cw.x < wMinX - 8 || cw.x > wMaxX + 8 || cw.y < wMinY - 8 || cw.y > wMaxY + 8) continue;
        const dx = Math.cos(cw.angle);
        const dy = Math.sin(cw.angle);
        const nx = -dy;
        const ny = dx;
        g.lineStyle(2, 0xd8d4c4, 0.68);
        for (let s = -2; s <= 2; s++) {
          const ox = cw.x + nx * (s * (cw.w * 0.18));
          const oy = cw.y + ny * (s * (cw.w * 0.18));
          const p1 = worldToScreen(ox - dx * 1.3, oy - dy * 1.3, 0);
          const p2 = worldToScreen(ox + dx * 1.3, oy + dy * 1.3, 0);
          g.lineBetween(p1.x, p1.y, p2.x, p2.y);
        }
      }
      for (const br of this.mapDetails.bridges) {
        if (
          Math.max(br.ax, br.bx) < wMinX - 8 ||
          Math.min(br.ax, br.bx) > wMaxX + 8 ||
          Math.max(br.ay, br.by) < wMinY - 8 ||
          Math.min(br.ay, br.by) > wMaxY + 8
        ) continue;
        const len = Math.hypot(br.bx - br.ax, br.by - br.ay) || 1;
        const nx = (-(br.by - br.ay) / len) * (br.w * 0.54);
        const ny = ((br.bx - br.ax) / len) * (br.w * 0.54);
        g.lineStyle(2, 0x9aa09a, 0.92);
        for (const side of [-1, 1]) {
          const a0 = worldToScreen(br.ax + nx * side, br.ay + ny * side, 0.85);
          const b0 = worldToScreen(br.bx + nx * side, br.by + ny * side, 0.85);
          g.lineBetween(a0.x, a0.y, b0.x, b0.y);
        }
      }
      for (const hp of this.mapDetails.props) {
        if (hp.x < wMinX - 6 || hp.x > wMaxX + 6 || hp.y < wMinY - 6 || hp.y > wMaxY + 6) continue;
        this.drawHanoiStreetProp(g, gTop, hp);
      }
      // Overhead Hanoi 1993 power lines connecting adjacent utility poles
      gTop.lineStyle(1, 0x1a1e22, 0.42);
      for (const sp of this.mapDetails.powerSpans) {
        if (
          Math.max(sp.ax, sp.bx) < wMinX - 10 ||
          Math.min(sp.ax, sp.bx) > wMaxX + 10 ||
          Math.max(sp.ay, sp.by) < wMinY - 10 ||
          Math.min(sp.ay, sp.by) > wMaxY + 10
        ) continue;
        const p1 = worldToScreen(sp.ax, sp.ay, 4.5);
        const p2 = worldToScreen(sp.bx, sp.by, 4.5);
        gTop.lineBetween(p1.x, p1.y, p2.x, p2.y);
      }
    }

    // world variety: ground props (bushes, grass tufts, puddles,
    // litter) — AFTER the roads so puddles on the road stay visible;
    // solid props join the depth sort below, like trees
    for (const p of this.props) {
      if (p.r > 0) continue;
      if (p.x < wMinX - 2 || p.x > wMaxX + 2 || p.y < wMinY - 2 || p.y > wMaxY + 2) continue;
      this.drawProp(g, p);
    }

    // GĐ16: surface details — ground layer (litter/cracks/puddles/
    // grime), drawn after ground props so they sit on the ground.
    // GĐ46: the ground list is stage-filtered (cracks/grime grow with
    // the erosion stage) and weed tufts draw right after it.
    drawSurfaceDetails(g, this.erosionSurface, { minX: wMinX, maxX: wMaxX, minY: wMinY, maxY: wMaxY }, wetFactor(this.currentWeather()), 'ground');
    drawErosionWeeds(g, this.erosionWeeds, { minX: wMinX, maxX: wMaxX, minY: wMinY, maxY: wMaxY });
    // GĐ25: persistent blood decals on asphalt/floors
    for (const bd of this.bloodDecals) {
      if (bd.x < wMinX - 2 || bd.x > wMaxX + 2 || bd.y < wMinY - 2 || bd.y > wMaxY + 2) continue;
      const bp = worldToScreen(bd.x, bd.y, 0);
      g.fillStyle(bd.color, bd.alpha);
      g.fillEllipse(Math.round(bp.x), Math.round(bp.y), Math.round(bd.r * PX_PER_M * 2.1), Math.round(bd.r * PX_PER_M * 1.1));
    }
    // GĐ76: blood-trail drops from wounded animals — smaller than a
    // zombie corpse's pool, heavy drops bigger and darker, all
    // fading as they dry (see dropAlpha in bloodtrail.ts)
    for (const bd of this.bloodTrail) {
      if (bd.x < wMinX - 2 || bd.x > wMaxX + 2 || bd.y < wMinY - 2 || bd.y > wMaxY + 2) continue;
      const bp = worldToScreen(bd.x, bd.y, 0);
      const tr = dropRadiusM(bd.heavy);
      g.fillStyle(bd.heavy ? 0x6e1414 : 0x8a1a1a, dropAlpha(bd.heavy, this.clockMin - bd.bornMin));
      g.fillEllipse(Math.round(bp.x), Math.round(bp.y), Math.round(tr * PX_PER_M * 2.1), Math.round(tr * PX_PER_M * 1.1));
    }

    // GĐ12: helicopter ground shadow — a dark ellipse under the flying
    // helicopter so the player can track it (only over the map itself;
    // outside the map there is no ground to shadow)
    if (this.heliFlight) {
      const f = this.heliFlight;
      if (f.x >= wMinX - 10 && f.x <= wMaxX + 10 && f.y >= wMinY - 10 && f.y <= wMaxY + 10) {
        const sp = worldToScreen(f.x, f.y, 0);
        g.fillStyle(0x000000, 0.25);
        g.fillEllipse(Math.round(sp.x), Math.round(sp.y), 84, 42);
      }
    }

    // GĐ4: built floors (background pass — they never occlude anything)
    for (const bl of this.built) {
      if (bl.kind !== 'floor') continue;
      if (bl.x < wMinX || bl.x > wMaxX || bl.y < wMinY || bl.y > wMaxY) continue;
      this.fillWorldPoly(
        g,
        [
          [bl.x - 0.5, bl.y - 0.5],
          [bl.x + 0.5, bl.y - 0.5],
          [bl.x + 0.5, bl.y + 0.5],
          [bl.x - 0.5, bl.y + 0.5],
        ],
        0x8a6a3a,
        0,
      );
    }

    // buildings + player + zombies + pickups, depth-sorted by (x + y).
    // A building in front of the player that covers the player's screen
    // position is drawn faded (Zomboid-style roof fade) so the player
    // is never hidden behind a wall/roof.
    // GĐ2: the building the player is inside is drawn WITHOUT its roof
    // (cut walls + floor + furniture visible), and its furniture joins
    // the depth-sorted draw list.
    const pScreen = worldToScreen(this.player.x, this.player.y, 0);
    const pDepth = this.player.x + this.player.y;
    const items: {
      depth: number;
      b?: MapBuilding;
      bi?: number;
      /** GĐ2: inside a building — 'floor' draws first, 'walls' last */
      part?: 'floor' | 'walls';
      z?: Zombie;
      /** GĐ13: a corpse lying on the ground (drawn like a zombie,
       * but it is a body — never a target) */
      corpse?: Corpse;
      p?: Pickup;
      f?: Furniture;
      gi?: GroundItem;
      /** GĐ4: a built wall or crate */
      bl?: Built;
      /** GĐ8: a placed generator */
      gen?: Generator;
      /** GĐ14: a campfire (lit or unlit) / a molotov fire pool */
      fire?: Campfire;
      pool?: FirePool;
      /** GĐ15: a trap (snare / cage — baited or holding an animal) */
      trap?: Trap;
      /** GĐ74: a live rabbit / a butcherable rabbit carcass */
      rabbit?: Rabbit;
      rabbitCarcass?: RabbitCarcass;
      /** GĐ75: a live deer / a butcherable deer carcass */
      deer?: Deer;
      deerCarcass?: DeerCarcass;
      /** GĐ78: a live fawn / a butcherable fawn carcass */
      fawn?: Fawn;
      fawnCarcass?: FawnCarcass;
      /** GĐ9: a parked / driven car, a gas-station pump */
      car?: CarState;
      /** GĐ19: Hanoi two-wheeler */
      bike?: BikeState;
      pump?: { x: number; y: number; poiIdx: number; supply: number };
      /** GĐ10: a tree (deterministic scatter on grass) */
      tree?: TreeSpot;
      /** world variety: a solid street prop (bike / stall / bin / ...) */
      prop?: StreetProp;
      /** GĐ16: a raised surface detail (pole / laundry / AC / sign) */
      sd?: SurfaceDetail;
      /** eye-fix5: this building is drawn FADED (the player is behind
       * it and it covers them) — hide its roof, so the player cannot
       * read as standing ON the roof (see the fade branch below). */
      hideRoof?: boolean;
      alpha: number;
    }[] = [];
    const seen = new Set<number>();
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const list = this.buildingGrid.get(this.gridKey(cx, cy));
        if (!list) continue;
        for (const i of list) seen.add(i);
      }
    }
    for (const i of seen) {
      const b = this.map.buildings[i];
      const bb = polyBBox(b.poly);
      // quick screen-bbox cull: project the front-most base corner
      const front = worldToScreen(bb.maxX, bb.maxY, 0);
      const back = worldToScreen(bb.minX, bb.minY, b.h);
      if (
        front.x < view.left - m - 200 || back.x > view.right + m + 200 ||
        front.y < view.top - m - 200 || back.y > view.bottom + m + 200
      ) {
        continue;
      }
      let depth = -Infinity;
      for (const [x, y] of b.poly) depth = Math.max(depth, x + y);
      // does this building (in front of the player) cover the player?
      let alpha = 1;
      // eye-fix5: a faded building hides its roof (see below).
      let hideRoof = false;
      if (i === this.currentBuilding) {
        // GĐ2: inside this building — split it into TWO draw items:
        // the floor draws FIRST (smallest depth) so it never covers the
        // furniture/player, and the cut walls + door draw LAST (largest
        // depth) so they correctly occlude things behind them.
        let minD = Infinity;
        for (const [x, y] of b.poly) minD = Math.min(minD, x + y);
        items.push({ depth: minD, b, bi: i, alpha: 1, part: 'floor' });
        items.push({ depth, b, bi: i, alpha: 1, part: 'walls' });
        continue;
      }
      if (depth > pDepth) {
        let sMinX = Infinity;
        let sMinY = Infinity;
        let sMaxX = -Infinity;
        let sMaxY = -Infinity;
        for (const [x, y] of b.poly) {
          for (const z of [0, b.h]) {
            const s = worldToScreen(x, y, z);
            sMinX = Math.min(sMinX, s.x);
            sMinY = Math.min(sMinY, s.y);
            sMaxX = Math.max(sMaxX, s.x);
            sMaxY = Math.max(sMaxY, s.y);
          }
        }
        // eye-fix6: the X range gets the same 30px margin as the top
        // (sMinY - 30). Without it the fade MISSED the east/west ends
        // of a north wall: the player's screen X sits just outside the
        // building's X range there (probe: 131/1629 hug positions did
        // not fade, e.g. b1399 at (23.78, 31.72) — pScreen.x 0.9px past
        // sMaxX), so the roof was drawn SOLID right next to the player
        // and the player read as standing on it. The margin closes the
        // corner gap; it only extends the trigger ~2m, and the depth
        // test (depth > pDepth) still requires the building to be in
        // front of the player.
        if (pScreen.x >= sMinX - 30 && pScreen.x <= sMaxX + 30 && pScreen.y >= sMinY - 30 && pScreen.y <= sMaxY) {
          // eye-fix2: the roof fade was 0.35 — so faint the player read
          // as standing ON the roof instead of behind a faded building
          // (eye-check). 0.5 keeps the player visible through the roof
          // (the Zomboid design) while the building still reads as an
          // occluder. The fade TRIGGER itself is proven correct by the
          // geometric test in check_eyefix2 (0 holes over ~28k positions).
          // eye-fix5: 0.5 was NOT enough — the browser still read the
          // player as standing ON the roof when pressed against the
          // NORTH wall (reproduced 87/90 walks at b1400, 106/110 at
          // b1399, 59/59 in a 60-building sample; the wall itself never
          // lets the player in — 0 entries — and the interior cutaway
          // works when a door is open, so the cause is the faded roof
          // itself: a horizontal surface drawn under the player sprite
          // reads as a floor. A faded building therefore hides its
          // roof (walls stay at 0.5, still reading as an occluder) so
          // the player stands on visible grass behind the house — the
          // same "no roof" treatment as the interior cutaway.
          // eye-fix6: hiding the roof was STILL not enough. The faded
          // WALLS (pale beige at 0.5 over green grass = grey-green /
          // olive #919b6b — exactly the "roof" colour the browser
          // reported) still covered the player's WHOLE sprite: probe
          // 107 wall-hits along b1399's north wall alone, feet to
          // head, all from the house's own faded walls, and a large
          // grey-green surface drawn OVER the player reads as a roof
          // under them. So a faded building is now drawn BEFORE the
          // player (depth just below the player's): the player is
          // always on top of a faded building, visibly standing on
          // grass in front of it, and the faded walls read as a
          // transparent house behind them. The roof stays hidden.
          alpha = 0.5;
          hideRoof = true;
          depth = pDepth - 0.5;
        }
      }
      items.push({ depth, b, bi: i, alpha, hideRoof });
    }
    // GĐ9: the player figure is NOT drawn while driving — they are
    // inside the car (the car itself is in the depth sort below)
    if (!this.driving) items.push({ depth: pDepth, alpha: 1 });
    // GĐ1: zombies + pickups in view (depth-sorted with the rest)
    // GĐ13: corpses lie on the ground — pushed BEFORE the zombies so
    // a dying zombie fades onto its own corpse (the sort is stable,
    // equal depth keeps insertion order, so no pop when it vanishes)
    // GĐ18: compute vision range + wall/curtain occluders for true Zomboid LOS culling
    const hourVis = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
    const eqId = this.equippedWeapon && !isBroken(this.equippedWeapon) ? this.equippedWeapon.defId : '';
    const hasFlash = eqId === 'flashlight';
    const hasTorch = eqId === 'torch';
    const visRange = effectiveVisionRange(
      hourVis,
      this.currentWeather(),
      this.character?.effects.has('eagle_eyed') ?? false,
      this.character?.effects.has('short_sighted') ?? false,
      hasFlash,
      hasTorch,
    );
    this.occluderTick -= dt;
    if (this.occluderTick <= 0) {
      this.cachedOccluders = this.collectNearbyOccluders(this.player.x, this.player.y, visRange + 6);
      this.occluderTick = 0.12;
    }
    this.exploreTick -= dt;
    if (this.exploreTick <= 0) {
      markExploredAround(
        this.exploredCells,
        this.player.x,
        this.player.y,
        this.faceDir.x,
        this.faceDir.y,
        visRange,
        this.cachedOccluders,
      );
      this.exploreTick = 0.35;
    }

    for (const c of this.corpses) {
      if (c.x < wMinX - 5 || c.x > wMaxX + 5 || c.y < wMinY - 5 || c.y > wMaxY + 5) continue;
      if (!canPlayerSeePoint(this.player.x, this.player.y, this.faceDir.x, this.faceDir.y, c.x, c.y, visRange, this.cachedOccluders)) {
        continue;
      }
      items.push({ depth: c.x + c.y, corpse: c, alpha: 1 });
    }
    for (const z of this.zombies) {
      if (z.x < wMinX - 5 || z.x > wMaxX + 5 || z.y < wMinY - 5 || z.y > wMaxY + 5) continue;
      if (!isEntityVisibleOnFloor(0, this.playerFloor)) continue;
      const zVis = canPlayerSeePoint(
        this.player.x,
        this.player.y,
        this.faceDir.x,
        this.faceDir.y,
        z.x,
        z.y,
        visRange,
        this.cachedOccluders,
      );
      if (!zVis) {
        // Hidden behind walls or out of sight range (never behind the
        // player's back any more — 360° vision since fix-vision-night):
        // emit subtle sound ripple if close & moving
        const zd = Math.hypot(z.x - this.player.x, z.y - this.player.y);
        if (z.state !== 'dying' && zd < 13 && Math.random() < 0.03) {
          this.soundRipples.push({ x: z.x, y: z.y, radius: 0.4, ageSec: 0, maxAgeSec: 0.65 });
          if (this.soundRipples.length > 18) this.soundRipples.shift();
        }
        continue;
      }
      const a =
        z.state === 'dying'
          ? Math.max(0, 1 - z.deathT / SURVIVAL.zombieDeathFade)
          : 1;
      items.push({ depth: z.x + z.y, z, alpha: a });
    }
    // GĐ74: live rabbits join the depth sort (same 360° visibility test
    // as zombies — a rabbit behind a wall is not drawn, but one behind
    // your back IS since fix-vision-night; the hop bob lives in
    // drawRabbit, not in the sort)
    for (const r of this.rabbits) {
      if (r.x < wMinX - 5 || r.x > wMaxX + 5 || r.y < wMinY - 5 || r.y > wMaxY + 5) continue;
      if (!isEntityVisibleOnFloor(0, this.playerFloor)) continue;
      if (
        !canPlayerSeePoint(
          this.player.x,
          this.player.y,
          this.faceDir.x,
          this.faceDir.y,
          r.x,
          r.y,
          visRange,
          this.cachedOccluders,
        )
      ) {
        continue;
      }
      items.push({ depth: r.x + r.y, rabbit: r, alpha: 1 });
    }
    // GĐ75: live deer join the depth sort (same 360° visibility test — the
    // gallop bob lives in drawDeer, not in the sort)
    for (const d of this.deer) {
      if (d.x < wMinX - 5 || d.x > wMaxX + 5 || d.y < wMinY - 5 || d.y > wMaxY + 5) continue;
      if (!isEntityVisibleOnFloor(0, this.playerFloor)) continue;
      if (
        !canPlayerSeePoint(
          this.player.x,
          this.player.y,
          this.faceDir.x,
          this.faceDir.y,
          d.x,
          d.y,
          visRange,
          this.cachedOccluders,
        )
      ) {
        continue;
      }
      items.push({ depth: d.x + d.y, deer: d, alpha: 1 });
    }
    // GĐ78: live fawns join the depth sort (same 360° visibility test — the
    // gallop bob lives in drawFawn, not in the sort)
    for (const f of this.fawns) {
      if (f.x < wMinX - 5 || f.x > wMaxX + 5 || f.y < wMinY - 5 || f.y > wMaxY + 5) continue;
      if (!isEntityVisibleOnFloor(0, this.playerFloor)) continue;
      if (
        !canPlayerSeePoint(
          this.player.x,
          this.player.y,
          this.faceDir.x,
          this.faceDir.y,
          f.x,
          f.y,
          visRange,
          this.cachedOccluders,
        )
      ) {
        continue;
      }
      items.push({ depth: f.x + f.y, fawn: f, alpha: 1 });
    }
    // GĐ74: rabbit carcasses (flat on the ground, like corpses)
    for (const c of this.rabbitCarcasses) {
      if (c.x < wMinX - 5 || c.x > wMaxX + 5 || c.y < wMinY - 5 || c.y > wMaxY + 5) continue;
      if (
        !canPlayerSeePoint(
          this.player.x,
          this.player.y,
          this.faceDir.x,
          this.faceDir.y,
          c.x,
          c.y,
          visRange,
          this.cachedOccluders,
        )
      ) {
        continue;
      }
      items.push({ depth: c.x + c.y, rabbitCarcass: c, alpha: 1 });
    }
    // GĐ75: deer carcasses (flat on the ground, like corpses)
    for (const c of this.deerCarcasses) {
      if (c.x < wMinX - 5 || c.x > wMaxX + 5 || c.y < wMinY - 5 || c.y > wMaxY + 5) continue;
      if (
        !canPlayerSeePoint(
          this.player.x,
          this.player.y,
          this.faceDir.x,
          this.faceDir.y,
          c.x,
          c.y,
          visRange,
          this.cachedOccluders,
        )
      ) {
        continue;
      }
      items.push({ depth: c.x + c.y, deerCarcass: c, alpha: 1 });
    }
    // GĐ78: fawn carcasses (flat on the ground, like corpses)
    for (const c of this.fawnCarcasses) {
      if (c.x < wMinX - 5 || c.x > wMaxX + 5 || c.y < wMinY - 5 || c.y > wMaxY + 5) continue;
      if (
        !canPlayerSeePoint(
          this.player.x,
          this.player.y,
          this.faceDir.x,
          this.faceDir.y,
          c.x,
          c.y,
          visRange,
          this.cachedOccluders,
        )
      ) {
        continue;
      }
      items.push({ depth: c.x + c.y, fawnCarcass: c, alpha: 1 });
    }
    for (const p of this.pickups) {
      if (p.taken) continue;
      if (p.x < wMinX || p.x > wMaxX || p.y < wMinY || p.y > wMaxY) continue;
      items.push({ depth: p.x + p.y, p, alpha: 1 });
    }
    // GĐ2: furniture of the building the player is inside + dropped items
    if (this.currentBuilding >= 0) {
      const it = this.interiors.get(this.currentBuilding);
      if (it) {
        for (const f of it.furniture) {
          if (f.x < wMinX || f.x > wMaxX || f.y < wMinY || f.y > wMaxY) continue;
          items.push({ depth: f.x + f.y, f, alpha: 1 });
        }
      }
    }
    for (const gi of this.groundItems) {
      if (gi.x < wMinX || gi.x > wMaxX || gi.y < wMinY || gi.y > wMaxY) continue;
      items.push({ depth: gi.x + gi.y, gi, alpha: 1 });
    }
    // GĐ4: built walls and crates join the depth sort
    for (const bl of this.built) {
      if (bl.kind === 'floor') continue;
      if (bl.x < wMinX || bl.x > wMaxX || bl.y < wMinY || bl.y > wMaxY) continue;
      items.push({ depth: bl.x + bl.y, bl, alpha: 1 });
    }
    // GĐ8: placed generators join the depth sort
    for (const gen of this.generators) {
      if (gen.x < wMinX || gen.x > wMaxX || gen.y < wMinY || gen.y > wMaxY) continue;
      items.push({ depth: gen.x + gen.y, gen, alpha: 1 });
    }
    // GĐ14: campfires + molotov pools join the depth sort (a pool is
    // ground fire — it draws under anything standing in it, like a
    // blood pool under a corpse)
    for (const cf of this.campfires) {
      if (cf.x < wMinX || cf.x > wMaxX || cf.y < wMinY || cf.y > wMaxY) continue;
      items.push({ depth: cf.x + cf.y, fire: cf, alpha: 1 });
    }
    for (const p of this.firePools) {
      if (p.x < wMinX - p.r || p.x > wMaxX + p.r || p.y < wMinY - p.r || p.y > wMaxY + p.r) continue;
      items.push({ depth: p.x + p.y - 0.01, pool: p, alpha: 1 });
    }
    // GĐ15: traps join the depth sort
    for (const t of this.traps) {
      if (t.x < wMinX || t.x > wMaxX || t.y < wMinY || t.y > wMaxY) continue;
      items.push({ depth: t.x + t.y, trap: t, alpha: 1 });
    }
    // GĐ9: cars + gas-station pumps join the depth sort
    for (const car of this.cars) {
      if (car.x < wMinX - 5 || car.x > wMaxX + 5 || car.y < wMinY - 5 || car.y > wMaxY + 5) continue;
      items.push({ depth: car.x + car.y, car, alpha: 1 });
    }
    // GĐ19: Hanoi two-wheelers join depth sort
    for (const bike of this.bikes) {
      if (bike.x < wMinX - 3 || bike.x > wMaxX + 3 || bike.y < wMinY - 3 || bike.y > wMaxY + 3) continue;
      items.push({ depth: bike.x + bike.y, bike, alpha: 1 });
    }
    for (const pump of this.fuelPumps) {
      if (pump.x < wMinX || pump.x > wMaxX || pump.y < wMinY || pump.y > wMaxY) continue;
      items.push({ depth: pump.x + pump.y, pump, alpha: 1 });
    }
    // GĐ10: trees join the depth sort (they occlude like buildings)
    for (const t of this.trees) {
      if (t.x < wMinX - 3 || t.x > wMaxX + 3 || t.y < wMinY - 3 || t.y > wMaxY + 3) continue;
      items.push({ depth: t.x + t.y, tree: t, alpha: 1 });
    }
    // world variety: solid street props join the depth sort (they
    // occlude like trees); ground props were drawn in the ground pass
    for (const p of this.props) {
      if (p.r <= 0) continue;
      if (p.x < wMinX - 3 || p.x > wMaxX + 3 || p.y < wMinY - 3 || p.y > wMaxY + 3) continue;
      items.push({ depth: p.x + p.y, prop: p, alpha: 1 });
    }
    // GĐ16: surface details — raised layer (poles/laundry/AC/signs)
    // join the depth sort like solid props
    for (const d of this.surface) {
      if (d.kind !== 'pole' && d.kind !== 'laundry' && d.kind !== 'ac' && d.kind !== 'sign') continue;
      if (d.x < wMinX - 3 || d.x > wMaxX + 3 || d.y < wMinY - 3 || d.y > wMaxY + 3) continue;
      items.push({ depth: d.x + d.y, sd: d, alpha: 1 });
    }
    items.sort((a, b2) => a.depth - b2.depth);
    this.buildingCache?.beginFrame();
    const totalItems = Math.max(1, items.length);
    for (let itemIdx = 0; itemIdx < items.length; itemIdx++) {
      const it = items[itemIdx];
      const normOrder = itemIdx / totalItems;
      this.currentItemAfterPlayer = it.depth > pDepth;
      this.currentItemDepth = this.currentItemAfterPlayer ? 2.05 + normOrder * 0.82 : 0.05 + normOrder * 0.82;
      // PIXELLAB TRIAL: two world layers keep the Y-sort exact — items
      // at or before the player's depth draw below the sprite (gfx),
      // items after the player draw above it (gfxTop). The order is
      // identical to the old single-layer pass in both modes.
      const gg = it.depth <= pDepth ? g : gTop;
      if (it.b && it.part === 'floor') this.drawInteriorFloor(gg, it.b, it.bi ?? -1);
      else if (it.b && it.part === 'walls') this.drawInteriorWalls(gg, it.b, it.bi ?? -1, it.alpha);
      else if (it.b) this.drawBuilding(gg, it.b, it.bi ?? -1, it.alpha, it.hideRoof ?? false);
      else if (it.z) this.drawZombie(gg, it.z, it.alpha);
      else if (it.rabbit) this.drawRabbit(gg, it.rabbit, it.alpha);
      else if (it.rabbitCarcass) this.drawRabbitCarcass(gg, it.rabbitCarcass);
      else if (it.deer) this.drawDeer(gg, it.deer, it.alpha);
      else if (it.deerCarcass) this.drawDeerCarcass(gg, it.deerCarcass);
      else if (it.fawn) this.drawFawn(gg, it.fawn, it.alpha);
      else if (it.fawnCarcass) this.drawFawnCarcass(gg, it.fawnCarcass);
      else if (it.corpse) this.drawCorpse(gg, it.corpse);
      else if (it.p) this.drawPickup(gg, it.p);
      else if (it.f) this.drawFurniture(gg, it.f);
      else if (it.gi) this.drawGroundItem(gg, it.gi);
      else if (it.bl) this.drawBuilt(gg, it.bl);
      else if (it.gen) this.drawGenerator(gg, it.gen);
      else if (it.fire) this.drawCampfire(gg, it.fire);
      else if (it.pool) this.drawFirePool(gg, it.pool);
      else if (it.trap) this.drawTrap(gg, it.trap);
      else if (it.car) this.drawCar(gg, it.car);
      else if (it.bike) this.drawBike(gg, it.bike);
      else if (it.pump) this.drawPump(gg, it.pump);
      else if (it.tree) this.drawTree(gg, it.tree);
      else if (it.prop) this.drawProp(gg, it.prop);
      else if (it.sd) drawSurfaceDetail(gg, it.sd, wetFactor(this.currentWeather()));
      else this.drawPlayer(gg);
    }
    this.buildingCache?.endFrame();
    // GĐ9: headlight cone at night (lights on, driving) — a warm wedge
    // ahead of the car, drawn after everything so it reads as light
    if (this.driving && this.driving.lights) {
      const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
      const { sunrise, sunset } = SEASON_PARAMS[this.currentSeason()];
      if (isNight(hour, sunrise, sunset)) this.drawHeadlights(gTop, this.driving);
    }
    // GĐ18: dynamic light pools (flashlight, campfire, headlights, powered streetlights) & sound ripples
    this.drawDynamicLightingAndRipples(gTop, hourVis, visRange, hasFlash, hasTorch, dt);
    // GĐ25: tick & draw combat/ambient VFX particles (blood, glass, shells, sparks, embers, smoke)
    this.tickAndDrawVfx(gTop, dt);
    // GĐ32–GĐ33: draw Hanoi 1993 NPCs & Extraction Radio/LZ glowing beacons
    this.drawNpcsAndExtraction(g, gTop, wMinX, wMaxX, wMinY, wMaxY);
    // GĐ36: draw connected Co-op teammates in world space
    this.drawCoopPeers(g, gTop, wMinX, wMaxX, wMinY, wMaxY);
    // GĐ37–GĐ40: draw flood basins, colony perimeter/traps, 1972 wartime bunkers & toxic clouds
    this.drawBigUpdateWorld(g, gTop, wMinX, wMaxX, wMinY, wMaxY);
    // GĐ21: hide unused pooled sprites so zero stale frames linger
    this.flushUnusedPooledSprites();
    // GĐ4: placement ghost — the tile in front of the player
    if (this.placing) {
      const gh = this.ghostTile();
      // GĐ15: traps validate with the trap rule (no road / no trap)
      const isTrapKind = this.placing.buildKind === 'trap_snare' || this.placing.buildKind === 'trap_cage';
      const ok = isTrapKind ? this.trapValidity(gh.x, gh.y).ok : this.buildValidity(gh.x, gh.y).ok;
      const color = ok ? 0x4aff4a : 0xff4a4a;
      const p1 = worldToScreen(gh.x - 0.5, gh.y - 0.5, 0);
      const p2 = worldToScreen(gh.x + 0.5, gh.y - 0.5, 0);
      const p3 = worldToScreen(gh.x + 0.5, gh.y + 0.5, 0);
      const p4 = worldToScreen(gh.x - 0.5, gh.y + 0.5, 0);
      gTop.fillStyle(color, 0.35);
      gTop.fillPoints([p1, p2, p3, p4], true);
      gTop.lineStyle(2, color, 0.9);
      gTop.strokePoints([p1, p2, p3, p4], true);
      // a faint preview of the height for walls
      if (this.placing.buildKind === 'wall') {
        const t1 = worldToScreen(gh.x - 0.5, gh.y - 0.5, 2.2);
        const t2 = worldToScreen(gh.x + 0.5, gh.y - 0.5, 2.2);
        gTop.lineStyle(1, color, 0.5);
        gTop.lineBetween(p1.x, p1.y, t1.x, t1.y);
        gTop.lineBetween(p2.x, p2.y, t2.x, t2.y);
        gTop.lineBetween(t1.x, t1.y, t2.x, t2.y);
      }
    }
    // GĐ1: katana slash arc, drawn on top while the swing lasts
    if (this.swingT > 0) this.drawSlash(gTop);
    // GĐ11: gunshot tracer + muzzle flash, drawn on top while it lasts
    if (this.shotT > 0) this.drawShot(gTop);
    // GĐ12: helicopter body (in the air, above the roofs) + its rotor
    if (this.heliFlight) this.drawHelicopter(gTop);
    // PIXELLAB TRIAL: place + animate the sprite between the layers
    this.updateNinjaSprite();
  }

  /** GĐ4: a built wall (extruded box, 2.2m) or a storage crate (0.9m box). */
  private drawBuilt(g: Phaser.GameObjects.Graphics, bl: Built): void {
    if (bl.kind === 'wall') {
      this.drawBox(g, bl.x, bl.y, 1, 1, 2.2, 0xa08050, 0x7a6040);
      return;
    }
    const fr = builtAtlasFrame(bl.kind);
    if (USE_ZOMBOID_ATLAS && this.gfxPreset.worldSprites && fr >= 0 && this.textures.exists(PROPS_SHEET.key)) {
      const p = worldToScreen(bl.x, bl.y, 0);
      const sp = this.acquirePropSprite();
      sp.setFrame(fr)
        .setPosition(Math.round(p.x), Math.round(p.y))
        .setScale(PROPS_SHEET.scale * 0.88)
        .setDepth(this.currentItemDepth)
        .setVisible(true);
      if (bl.kind === 'collector') {
        const frac = (bl.water ?? 0) / COLLECTOR.cap;
        if (frac > 0) {
          const wp = worldToScreen(bl.x, bl.y, 1.05);
          g.fillStyle(0x48a8e8, 0.9);
          g.fillCircle(Math.round(wp.x), Math.round(wp.y), Math.max(2, 5 * frac));
        }
      }
      // GĐ52: composter — a green dot when compost is ready to take
      if (bl.kind === 'composter' && bl.compost && compostReadyCount(bl.compost, this.clockMin) > 0) {
        const wp = worldToScreen(bl.x, bl.y, 1.05);
        g.fillStyle(0x5ac85a, 1);
        g.fillCircle(Math.round(wp.x), Math.round(wp.y), 4);
      }
      return;
    }
    if (bl.kind === 'collector') {
      // GĐ8: rain barrel — brown barrel + a blue dot showing the water level
      this.drawBox(g, bl.x, bl.y, 0.9, 0.9, 1.0, 0x6a4a2a, 0x4a3018);
      const frac = (bl.water ?? 0) / COLLECTOR.cap;
      if (frac > 0) {
        const p = worldToScreen(bl.x, bl.y, 1.05);
        g.fillStyle(0x3a8ad0, 0.9);
        g.fillCircle(Math.round(p.x), Math.round(p.y), Math.max(2, 6 * frac));
      }
    } else if (bl.kind === 'composter') {
      // GĐ52: composter bin — dark green-brown box + a green dot when
      // compost is ready to take out
      this.drawBox(g, bl.x, bl.y, 0.9, 0.9, 0.9, 0x5a6a3a, 0x3a4a22);
      if (bl.compost && compostReadyCount(bl.compost, this.clockMin) > 0) {
        const p = worldToScreen(bl.x, bl.y, 1.05);
        g.fillStyle(0x5ac85a, 1);
        g.fillCircle(Math.round(p.x), Math.round(p.y), 4);
      }
    } else {
      this.drawBox(g, bl.x, bl.y, 0.9, 0.9, 0.9, 0x9a7a4a, 0x6a5232);
    }
  }

  /** GĐ8: a placed generator — grey box, green light dot while running. */
  private drawGenerator(g: Phaser.GameObjects.Graphics, gen: Generator): void {
    const fr = builtAtlasFrame('generator');
    if (USE_ZOMBOID_ATLAS && this.gfxPreset.worldSprites && fr >= 0 && this.textures.exists(PROPS_SHEET.key)) {
      const p = worldToScreen(gen.x, gen.y, 0);
      const sp = this.acquirePropSprite();
      sp.setFrame(fr)
        .setPosition(Math.round(p.x), Math.round(p.y))
        .setScale(PROPS_SHEET.scale * 0.92)
        .setDepth(this.currentItemDepth)
        .setVisible(true);
    } else {
      this.drawBox(g, gen.x, gen.y, 0.9, 0.7, 0.7, 0x8a8a92, 0x5a5a62);
    }
    if (gen.on) {
      const p = worldToScreen(gen.x, gen.y, 0.75);
      g.fillStyle(0x4aff4a, 1);
      g.fillCircle(Math.round(p.x), Math.round(p.y), 3);
    }
  }

  /** GĐ14: one flickering flame at screen (sx, sy), `size` px tall.
   * The flicker is driven by the scene clock so every flame dances
   * at a different phase (seeded by position). */
  private drawFlame(
    g: Phaser.GameObjects.Graphics,
    sx: number,
    sy: number,
    size: number,
    seed: number,
  ): void {
    const t = this.time.now / 90 + seed;
    const f = 0.8 + 0.2 * Math.sin(t * 2.3) + 0.1 * Math.sin(t * 5.7);
    const h = size * f;
    // outer orange flame + inner yellow core
    g.fillStyle(0xe86a1a, 0.95);
    g.fillEllipse(sx, sy - h * 0.4, size * 0.7, h);
    g.fillStyle(0xf8c832, 0.95);
    g.fillEllipse(sx, sy - h * 0.25, size * 0.4, h * 0.55);
  }

  /** GĐ14: a campfire — stone ring + crossed logs, flames + warm glow
   * while lit; cold stones + logs when out. */
  private drawCampfire(g: Phaser.GameObjects.Graphics, cf: Campfire): void {
    const p = worldToScreen(cf.x, cf.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    // stone ring
    g.fillStyle(0x6a6a6a, 1);
    g.fillEllipse(sx, sy, 20, 8);
    g.fillStyle(0x3a2a1a, 1);
    g.fillEllipse(sx, sy, 15, 6);
    // crossed logs
    g.fillStyle(0x5a3a1a, 1);
    g.fillRect(sx - 6, sy - 3, 12, 3);
    g.fillRect(sx - 6, sy - 1, 12, 3);
    if (!cf.lit) return;
    // warm glow on the ground (subtle — the real light is the
    // CAMPFIRE_LIGHT darkness cut in the update loop)
    g.fillStyle(0xe86a1a, 0.1);
    g.fillEllipse(sx, sy, 46, 18);
    this.drawFlame(g, sx, sy, 14, cf.x * 3.1 + cf.y * 1.7);
  }

  /** GĐ14: a molotov fire pool — scorched ground + flames scattered
   * across the disc (positions are deterministic from the pool id,
   * so the flames do not jump around between frames). */
  private drawFirePool(g: Phaser.GameObjects.Graphics, pool: FirePool): void {
    const p0 = worldToScreen(pool.x, pool.y, 0);
    const p1 = worldToScreen(pool.x + pool.r, pool.y, 0);
    const rx = Math.abs(p1.x - p0.x);
    const sx = Math.round(p0.x);
    const sy = Math.round(p0.y);
    // scorch
    g.fillStyle(0x2a1408, 0.55);
    g.fillEllipse(sx, sy, rx * 2, rx * 0.8);
    // flames: centre + 4 around the disc
    const spots: [number, number, number][] = [
      [0, 0, 16],
      [-0.5, -0.2, 12],
      [0.5, -0.2, 12],
      [-0.35, 0.3, 11],
      [0.4, 0.3, 11],
    ];
    for (let i = 0; i < spots.length; i++) {
      const [ox, oy, size] = spots[i];
      this.drawFlame(g, sx + ox * rx, sy + oy * rx * 0.4, size, pool.id * 7.3 + i * 2.1);
    }
  }

  /** GĐ15: a trap — a snare is a rope loop + a bent stick, a cage is
   * a wire box. Bait shows as a small green morsel; a caught animal
   * shows as a grey-brown body (a rabbit gets long ears, a bird a
   * yellow beak), so the player can see at a glance that the trap
   * needs collecting. */
  private drawTrap(g: Phaser.GameObjects.Graphics, t: Trap): void {
    const p = worldToScreen(t.x, t.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    if (t.kind === 'snare') {
      // bent stick + rope loop lying on the ground
      g.lineStyle(2, 0x6a4a2a, 1);
      g.lineBetween(sx - 8, sy + 2, sx + 8, sy - 4);
      g.lineStyle(1, 0xc8b890, 1);
      g.strokeEllipse(sx, sy + 1, 12, 5);
    } else {
      // wire cage: box outline + mesh lines
      g.lineStyle(1, 0x9aa0a8, 1);
      g.strokeRect(sx - 9, sy - 12, 18, 12);
      g.lineBetween(sx - 3, sy - 12, sx - 3, sy);
      g.lineBetween(sx + 3, sy - 12, sx + 3, sy);
      g.lineBetween(sx - 9, sy - 6, sx + 9, sy - 6);
    }
    if (t.caught) {
      const animal = trapAnimalById(t.caught);
      g.fillStyle(0x8a7a5a, 1);
      if (animal.id === 'rabbit') {
        g.fillEllipse(sx, sy - 4, 12, 8);
        g.fillRect(sx - 4, sy - 12, 2, 7);
        g.fillRect(sx + 2, sy - 12, 2, 7);
      } else if (animal.id === 'bird') {
        g.fillEllipse(sx, sy - 5, 9, 6);
        g.fillStyle(0xe8a020, 1);
        g.fillRect(sx + 3, sy - 6, 3, 2);
      } else {
        g.fillEllipse(sx, sy - 3, 10, 6);
      }
    } else if (t.bait) {
      // bait: a small green morsel in the middle of the trap
      g.fillStyle(0x5a8a3a, 1);
      g.fillEllipse(sx, sy - 2, 4, 3);
    }
  }

  private fillWorldPoly(
    g: Phaser.GameObjects.Graphics,
    poly: [number, number][],
    color: number,
    z: number,
  ): void {
    g.fillStyle(color, 1);
    g.fillPoints(poly.map(([x, y]) => worldToScreen(x, y, z)), true);
  }

  private strokeWorldPoly(g: Phaser.GameObjects.Graphics, poly: [number, number][], z: number): void {
    const pts = poly.map(([x, y]) => worldToScreen(x, y, z));
    g.strokePoints(pts, true);
  }

  private fillRoadSegment(
    g: Phaser.GameObjects.Graphics,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    w: number,
    color: number,
  ): void {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) return;
    const nx = (-dy / len) * (w / 2);
    const ny = (dx / len) * (w / 2);
    const p1 = worldToScreen(ax + nx, ay + ny, 0);
    const p2 = worldToScreen(bx + nx, by + ny, 0);
    const p3 = worldToScreen(bx - nx, by - ny, 0);
    const p4 = worldToScreen(ax - nx, ay - ny, 0);
    g.fillStyle(color, 1);
    g.fillPoints([p1, p2, p3, p4], true);
  }

  /** eye-fix5: `hideRoof` — set when the building is drawn faded (the
   *  player is behind it and it covers them): the roof is not drawn at
   *  all, so the player cannot read as standing on it. Walls / details
   *  / door / flag still draw (faded), so the building still reads as
   *  an occluder in front of the player. Same idea as the interior
   *  cutaway (player inside -> no roof). The water tank sits ON the
   *  roof, so it is hidden too (it would float otherwise). */
  private drawBuilding(g: Phaser.GameObjects.Graphics, b: MapBuilding, bIdx: number, alpha: number, hideRoof = false): void {
    const h = visualBuildingHeight(b.h);
    const c = polyCentroid(b.poly);
    // GĐ22: directional ground shadow cast by the sun (high/medium quality, daytime only)
    if (this.gfxPreset.sunShadows && alpha > 0.5) {
      const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
      const { sunrise, sunset } = SEASON_PARAMS[this.currentSeason()];
      const sh = sunShadowOffset(hour, Math.min(h, 14), this.currentWeather(), sunrise, sunset);
      if (sh.alpha > 0.02) {
        const sPts = b.poly.map(([x, y]) => worldToScreen(x + sh.dx, y + sh.dy, 0));
        g.fillStyle(0x0b0e12, sh.alpha * alpha);
        g.fillPoints(sPts, true);
      }
    }
    // GĐ44: 60 FPS LRU painted texture building cache (real painted plaster walls + clay-tile/concrete roofs!)
    if (
      !hideRoof &&
      bIdx >= 0 &&
      this.buildingCache &&
      this.buildingCache.drawCached(b, bIdx, this.shopfronts.get(bIdx) ?? null, alpha, hideRoof, this.currentItemDepth)
    ) {
      // Interactive door & windows draw live only for nearby buildings whose door faces the camera
      // (prevents far-wall thresholds & occluded rear-building windows from bleeding onto front buildings).
      const dPlayer = Math.hypot(c.x - this.player.x, c.y - this.player.y);
      if (dPlayer < 28) {
        const doorG = this.currentItemAfterPlayer ? (this.doorOverGfx ?? g) : (this.doorUnderGfx ?? g);
        const door = this.getDoor(bIdx);
        if (door.nx + door.ny > 0.05) this.drawDoor(doorG, bIdx);
        this.drawWindows(doorG, bIdx, alpha);
      }
      return;
    }
    // world variety: deterministic detail (windows, signs, awnings,
    // balconies, roof shapes) — same spec every run for a given house
    const detail: HouseDetail = houseDetailFor(bIdx, b, this.shopfronts.get(bIdx) ?? null);
    // walls: for each edge, if its outward normal faces the viewer (+x/+y), draw the quad
    interface FacingWall {
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      len: number;
      nx: number;
      ny: number;
      dir: 'E' | 'S';
    }
    let signedArea = 0;
    for (let i = 0; i < b.poly.length; i++) {
      const [x1, y1] = b.poly[i];
      const [x2, y2] = b.poly[(i + 1) % b.poly.length];
      signedArea += x1 * y2 - x2 * y1;
    }
    const wSign = signedArea >= 0 ? 1 : -1;
    const walls: FacingWall[] = [];
    for (let i = 0; i < b.poly.length; i++) {
      const [x1, y1] = b.poly[i];
      const [x2, y2] = b.poly[(i + 1) % b.poly.length];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const nx = (wSign * dy) / len;
      const ny = (-wSign * dx) / len;
      if (nx + ny <= 0.05) continue; // faces away from the viewer
      walls.push({ x1, y1, x2, y2, len, nx, ny, dir: Math.abs(nx) >= Math.abs(ny) ? 'E' : 'S' });
    }
    walls.sort((a, b2) => (a.x1 + a.x2 + a.y1 + a.y2) - (b2.x1 + b2.x2 + b2.y1 + b2.y2));
    const zSpec = buildingZomboidDetail(bIdx, b.cat, h);
    for (const w of walls) {
      // GĐ41: grounded Ambient Occlusion contact shadow apron along wall foot
      if (alpha > 0.5) {
        const ao1 = worldToScreen(w.x1, w.y1, 0);
        const ao2 = worldToScreen(w.x2, w.y2, 0);
        const ao3 = worldToScreen(w.x2 + w.nx * 0.7, w.y2 + w.ny * 0.7, 0);
        const ao4 = worldToScreen(w.x1 + w.nx * 0.7, w.y1 + w.ny * 0.7, 0);
        g.fillStyle(0x0c0e10, zSpec.aoAlpha * alpha);
        g.fillPoints([ao1, ao2, ao3, ao4], true);
      }
      // GĐ10: wall colour varies per building (same hue, S face shaded)
      const color = wallColorFor(b.cat, bIdx, w.dir);
      const a = worldToScreen(w.x1, w.y1, 0);
      const b2 = worldToScreen(w.x2, w.y2, 0);
      const c2 = worldToScreen(w.x2, w.y2, h);
      const d2 = worldToScreen(w.x1, w.y1, h);
      g.fillStyle(color, alpha);
      g.fillPoints([a, b2, c2, d2], true);
      // GĐ41: damp mossy grime plinth at wall base + dark roof eaves shadow strip
      if (alpha > 0.5) {
        const p1 = worldToScreen(w.x1, w.y1, zSpec.plinthHeightM);
        const p2 = worldToScreen(w.x2, w.y2, zSpec.plinthHeightM);
        g.fillStyle(zSpec.plinthColor, 0.34 * alpha);
        g.fillPoints([a, b2, p2, p1], true);
        const e1 = worldToScreen(w.x1, w.y1, Math.max(0.4, h - 0.35));
        const e2 = worldToScreen(w.x2, w.y2, Math.max(0.4, h - 0.35));
        g.fillStyle(0x141618, 0.24 * alpha);
        g.fillPoints([e1, e2, c2, d2], true);
        // Subtle vertical wall corner edge crease (Zomboid architectural ink)
        g.lineStyle(1, 0x1e201e, 0.35 * alpha);
        g.lineBetween(a.x, a.y, d2.x, d2.y);
      }
    }
    // details go on the longest facing wall only (call budget)
    const arch = buildingArchSpec(bIdx, b.cat, h);
    if (walls.length > 0) {
      walls.sort((a, b2) => b2.len - a.len);
      this.drawWallDetails(g, b, bIdx, detail, walls[0], alpha);
      // GĐ23: Hanoi 1993 floor cornice bands + khu tập thể iron "chuồng cọp" balconies
      const fw = walls[0];
      if (arch.floorBands > 0 && alpha > 0.5) {
        g.lineStyle(1, 0x262420, 0.42 * alpha);
        for (let fb = 1; fb <= arch.floorBands; fb++) {
          const z = (h * fb) / (arch.floorBands + 1);
          const p1 = worldToScreen(fw.x1, fw.y1, z);
          const p2 = worldToScreen(fw.x2, fw.y2, z);
          g.lineBetween(p1.x, p1.y, p2.x, p2.y);
        }
      }
      if (arch.hasTigerCage && fw.len >= 4 && alpha > 0.6) {
        const z0 = Math.min(h - 1.2, 3.4);
        const p1 = worldToScreen(fw.x1 + (fw.x2 - fw.x1) * 0.25, fw.y1 + (fw.y2 - fw.y1) * 0.25, z0);
        const p2 = worldToScreen(fw.x1 + (fw.x2 - fw.x1) * 0.75, fw.y1 + (fw.y2 - fw.y1) * 0.75, z0);
        const p3 = worldToScreen(fw.x1 + (fw.x2 - fw.x1) * 0.75, fw.y1 + (fw.y2 - fw.y1) * 0.75, z0 + 1.2);
        const p4 = worldToScreen(fw.x1 + (fw.x2 - fw.x1) * 0.25, fw.y1 + (fw.y2 - fw.y1) * 0.25, z0 + 1.2);
        g.lineStyle(1, 0x3b4846, 0.75 * alpha);
        g.strokePoints([p1, p2, p3, p4], true);
        g.lineBetween((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, (p4.x + p3.x) * 0.5, (p4.y + p3.y) * 0.5);
      }
    }
    // roof (top face) + darker edge — gable / parapet / flat by detail.
    // eye-fix5: hidden when the building is faded (hideRoof) — a faded
    // horizontal roof surface under the player sprite reads as a floor
    // the player is standing on.
    if (!hideRoof) {
      const roofColor = roofColorFor(b.cat, bIdx);
      const corners = detail.roofStyle === 'gable' ? rectCorners(b.poly) : null;
      if (!corners && alpha > 0.6) {
        // GĐ23: roof surface texture stripes (mái ngói đỏ / tôn gỉ / mảng rêu bê tông)
        const rStripeCol =
          arch.roofStyle === 'tile_red' ? 0x6e3024 : arch.roofStyle === 'corrugated_rust' ? 0x5c4a3c : 0x3e483c;
        const bbRoof = polyBBox(b.poly);
        g.lineStyle(1, rStripeCol, 0.22 * alpha);
        const midX = (bbRoof.minX + bbRoof.maxX) * 0.5;
        const rA = worldToScreen(midX, bbRoof.minY + 0.5, h);
        const rB = worldToScreen(midX, bbRoof.maxY - 0.5, h);
        g.lineBetween(rA.x, rA.y, rB.x, rB.y);
      }
      if (corners) {
        this.drawGableRoof(g, b, bIdx, corners, roofColor, alpha);
      } else {
        g.fillStyle(roofColor, alpha);
        g.fillPoints(b.poly.map(([x, y]) => worldToScreen(x, y, h)), true);
        // GĐ41: Zomboid corrugated metal ribs / terracotta tile rows / concrete roof coping
        if (alpha > 0.6 && this.gfxSettings.quality !== 'low') {
          const bbR = polyBBox(b.poly);
          const spanX = bbR.maxX - bbR.minX;
          const spanY = bbR.maxY - bbR.minY;
          if (spanX >= 3 && spanY >= 3 && spanX <= 42 && spanY <= 42) {
            g.lineStyle(1, zSpec.roofPatternColor, zSpec.roofStyle === 'corrugated_metal' ? 0.3 : 0.22);
            const step = Math.max(zSpec.roofPatternSpacingM, spanX / 6);
            for (let rx = bbR.minX + step; rx < bbR.maxX - 0.5; rx += step) {
              const pTop = worldToScreen(rx, bbR.minY + 0.5, h);
              const pBot = worldToScreen(rx, bbR.maxY - 0.5, h);
              if (pointInPoly(rx, (bbR.minY + bbR.maxY) * 0.5, b.poly)) {
                g.lineBetween(pTop.x, pTop.y, pBot.x, pBot.y);
              }
            }
          }
        }
        g.lineStyle(detail.roofStyle === 'parapet' ? 2.5 : 1, C.roofEdge, (detail.roofStyle === 'parapet' ? 0.7 : 0.45) * alpha);
        this.strokeWorldPoly(g, b.poly, h);
      }
      // water tank on the roof (Hanoi roofs are full of them)
      if (detail.waterTank) {
        const bb = polyBBox(b.poly);
        const tx = Math.min(Math.max(c.x - 1.5, bb.minX + 1.2), bb.maxX - 1.2);
        const ty = Math.min(Math.max(c.y - 1.5, bb.minY + 1.2), bb.maxY - 1.2);
        this.drawBox(g, tx, ty, 1.2, 1.2, 1.0, 0x1a1a1e, 0x2a2a2a, alpha, h);
      }
    }
    // school flag on the front-most corner
    if (detail.flag) {
      let fx = b.poly[0][0];
      let fy = b.poly[0][1];
      for (const [x, y] of b.poly) {
        if (x + y > fx + fy) {
          fx = x;
          fy = y;
        }
      }
      const base = worldToScreen(fx, fy, 0);
      const top = worldToScreen(fx, fy, h + 2.5);
      g.lineStyle(1, 0x3a3a3a, alpha);
      g.lineBetween(base.x, base.y, top.x, top.y);
      g.fillStyle(0x8a2a2a, alpha);
      g.fillRect(top.x, top.y - 8, 14, 9);
      g.fillStyle(0xc8b860, alpha);
      g.fillRect(top.x + 3, top.y - 5, 4, 4);
    }
    if (bIdx >= 0) {
      this.drawDoor(g, bIdx);
      this.drawWindows(g, bIdx, alpha);
    }
  }

  /**
   * World variety: windows / AC / sign band + awning / balconies +
   * laundry on ONE wall (the longest facing wall). All quads sit on
   * the wall plane, drawn after the wall so they overdraw correctly.
   */
  private drawWallDetails(
    g: Phaser.GameObjects.Graphics,
    b: MapBuilding,
    bIdx: number,
    detail: HouseDetail,
    wall: { x1: number; y1: number; x2: number; y2: number; len: number; nx: number; ny: number },
    alpha: number,
  ): void {
    const h = b.h;
    const at = (t: number, z: number): { x: number; y: number } =>
      worldToScreen(wall.x1 + (wall.x2 - wall.x1) * t, wall.y1 + (wall.y2 - wall.y1) * t, z);
    // the door's position along this wall (windows keep off the doorway)
    let doorT = -1;
    const door = this.getDoor(bIdx);
    const ex = wall.x2 - wall.x1;
    const ey = wall.y2 - wall.y1;
    const len2 = ex * ex + ey * ey;
    if (len2 > 0.01) {
      const t = ((door.mid.x - wall.x1) * ex + (door.mid.y - wall.y1) * ey) / len2;
      const px = wall.x1 + ex * t;
      const py = wall.y1 + ey * t;
      if (t >= -0.05 && t <= 1.05 && Math.hypot(door.mid.x - px, door.mid.y - py) < 0.4) doorT = t;
    }
    // windows (green Hanoi shutters or dark glass), up to 3 per row
    const winColor = detail.greenShutters ? 0x2a5a3a : 0x23232e;
    const winCount = Math.max(1, Math.min(3, Math.floor(wall.len / 3.2)));
    const winHalf = 0.45 / wall.len;
    for (let row = 0; row < detail.windowRows; row++) {
      const z0 = 1.5 + row * 2.1;
      const z1 = Math.min(z0 + 1.1, h - 0.2);
      if (z1 <= z0 + 0.3) continue;
      for (let i = 0; i < winCount; i++) {
        const t = (i + 0.5) / winCount;
        if (doorT >= 0 && Math.abs(t - doorT) < 0.12) continue;
        g.fillStyle(winColor, alpha);
        g.fillPoints([at(t - winHalf, z0), at(t + winHalf, z0), at(t + winHalf, z1), at(t - winHalf, z1)], true);
      }
    }
    // AC units under windows (small pale boxes)
    for (let i = 0; i < detail.acUnits; i++) {
      const t =
        winCount >= 2 ? (i === 0 ? 1 / (2 * winCount) : 3 / (2 * winCount)) : i === 0 ? 0.3 : 0.7;
      if (doorT >= 0 && Math.abs(t - doorT) < 0.12) continue; // keep off the doorway
      const half = 0.25 / wall.len;
      g.fillStyle(0x8a8a80, alpha);
      g.fillPoints([at(t - half, 0.6), at(t + half, 0.6), at(t + half, 0.95), at(t - half, 0.95)], true);
    }
    // sign band (shop / school / hospital) + awning
    if (detail.signBand) {
      const z0 = Math.min(2.5, h * 0.55);
      const z1 = Math.min(3.1, h * 0.85);
      if (z1 > z0 + 0.2) {
        g.fillStyle(detail.signColor, alpha);
        g.fillPoints([at(0.1, z0), at(0.9, z0), at(0.9, z1), at(0.1, z1)], true);
        if (detail.hospital) {
          // red cross on a white band
          const cz = (z0 + z1) / 2;
          g.fillStyle(0x8a2a2a, alpha);
          g.fillPoints([at(0.47, z0 + 0.08), at(0.53, z0 + 0.08), at(0.53, z1 - 0.08), at(0.47, z1 - 0.08)], true);
          g.fillPoints([at(0.38, cz - 0.09), at(0.62, cz - 0.09), at(0.62, cz + 0.09), at(0.38, cz + 0.09)], true);
        } else {
          // lettering dashes (fake text — 4 short marks)
          const dashColor = detail.signColor === 0x8a2a2a || detail.signColor === 0x2a6a6a ? 0xe8e4d8 : 0x2a2a2a;
          g.fillStyle(dashColor, alpha);
          for (const tt of [0.22, 0.4, 0.58, 0.76]) {
            const hw = 0.15 / wall.len;
            const dz = (z1 - z0) * 0.28;
            const cz = (z0 + z1) / 2;
            g.fillPoints([at(tt - hw, cz - dz), at(tt + hw, cz - dz), at(tt + hw, cz + dz), at(tt - hw, cz + dz)], true);
          }
        }
      }
      if (detail.awning) {
        const zt = Math.min(2.5, h * 0.55) - 0.15; // just under the sign band
        if (zt > 1.2) {
          const o = (t: number, z: number): { x: number; y: number } =>
            worldToScreen(
              wall.x1 + (wall.x2 - wall.x1) * t + wall.nx * 0.9,
              wall.y1 + (wall.y2 - wall.y1) * t + wall.ny * 0.9,
              z,
            );
          g.fillStyle(detail.awning, alpha);
          g.fillPoints([at(0.05, zt), at(0.95, zt), o(0.95, zt - 0.3), o(0.05, zt - 0.3)], true);
          g.lineStyle(1, 0xd8d8c8, 0.5 * alpha);
          for (const tt of [0.3, 0.7]) {
            const p1 = at(tt, zt);
            const p2 = o(tt, zt - 0.3);
            g.lineBetween(p1.x, p1.y, p2.x, p2.y);
          }
        }
      }
    }
    // balconies (apartments) + laundry on the first balcony
    for (let f = 0; f < detail.balconies; f++) {
      const z = 3 * (f + 1);
      if (z + 0.7 > h) break;
      const t0 = 0.2;
      const t1 = 0.8;
      const o = (t: number, zz: number): { x: number; y: number } =>
        worldToScreen(
          wall.x1 + (wall.x2 - wall.x1) * t + wall.nx * 0.7,
          wall.y1 + (wall.y2 - wall.y1) * t + wall.ny * 0.7,
          zz,
        );
      g.fillStyle(0x8a8a80, alpha);
      g.fillPoints([at(t0, z), at(t1, z), o(t1, z), o(t0, z)], true);
      g.lineStyle(1, 0x3a3a3a, 0.9 * alpha);
      const o0 = o(t0, z);
      const o1 = o(t1, z);
      const o0t = o(t0, z + 0.7);
      const o1t = o(t1, z + 0.7);
      g.lineBetween(o0.x, o0.y, o0t.x, o0t.y);
      g.lineBetween(o1.x, o1.y, o1t.x, o1t.y);
      g.lineBetween(o0t.x, o0t.y, o1t.x, o1t.y);
      if (detail.laundry && f === 0) {
        const l0 = o(0.2, z + 0.45);
        const l1 = o(0.8, z + 0.45);
        g.lineStyle(1, 0x6a6a5a, 0.9 * alpha);
        g.lineBetween(l0.x, l0.y, l1.x, l1.y);
        const laundryColors = [0xe8e8e0, 0xa8c8d8, 0xc8a868];
        for (let li = 0; li < 3; li++) {
          const tt = 0.35 + li * 0.15;
          const hw = 0.12 / wall.len;
          g.fillStyle(laundryColors[li], alpha);
          g.fillPoints([o(tt - hw, z + 0.45), o(tt + hw, z + 0.45), o(tt + hw, z + 0.05), o(tt - hw, z + 0.05)], true);
        }
      }
    }
  }

  /**
   * World variety: pitched (gable) roof for rectangular houses — two
   * slopes (the front one in the roof colour, the back one shaded) +
   * the gable-end triangles in wall colour + a ridge line.
   */
  private drawGableRoof(
    g: Phaser.GameObjects.Graphics,
    b: MapBuilding,
    bIdx: number,
    corners: [number, number][],
    roofColor: number,
    alpha: number,
  ): void {
    const h = b.h;
    const c = polyCentroid(b.poly);
    const [p0, p1, p2, p3] = corners;
    const len = (a: [number, number], d: [number, number]): number => Math.hypot(d[0] - a[0], d[1] - a[1]);
    const mid = (a: [number, number], d: [number, number]): [number, number] => [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
    const ridgeZ = h + 1.1;
    // the two long edges + the ridge endpoints (midpoints of the short
    // edges); rA touches sA's far end, rB touches sA's near end
    let sA: [[number, number], [number, number]];
    let sB: [[number, number], [number, number]];
    let rA: [number, number];
    let rB: [number, number];
    if (len(p0, p1) >= len(p1, p2)) {
      sA = [p0, p1];
      sB = [p2, p3];
      rA = mid(p1, p2);
      rB = mid(p3, p0);
    } else {
      sA = [p1, p2];
      sB = [p3, p0];
      rA = mid(p2, p3);
      rB = mid(p0, p1);
    }
    const rMid = mid(rA, rB);
    const aMid = mid(sA[0], sA[1]);
    const front = aMid[0] - rMid[0] + (aMid[1] - rMid[1]) > 0;
    const darkRoof = darken(roofColor, 0.78);
    const slope = (e: [[number, number], [number, number]], r1: [number, number], r2: [number, number], col: number): void => {
      g.fillStyle(col, alpha);
      g.fillPoints(
        [
          worldToScreen(e[0][0], e[0][1], h),
          worldToScreen(e[1][0], e[1][1], h),
          worldToScreen(r1[0], r1[1], ridgeZ),
          worldToScreen(r2[0], r2[1], ridgeZ),
        ],
        true,
      );
    };
    slope(sA, rA, rB, front ? roofColor : darkRoof);
    slope(sB, rB, rA, front ? darkRoof : roofColor);
    // ridge line
    const rp1 = worldToScreen(rA[0], rA[1], ridgeZ);
    const rp2 = worldToScreen(rB[0], rB[1], ridgeZ);
    g.lineStyle(1, C.roofEdge, 0.45 * alpha);
    g.lineBetween(rp1.x, rp1.y, rp2.x, rp2.y);
    // gable-end triangles (wall colour, only the facing ones)
    const tri = (e0: [number, number], e1: [number, number], apex: [number, number]): void => {
      const mx = (e0[0] + e1[0]) / 2 - c.x;
      const my = (e0[1] + e1[1]) / 2 - c.y;
      if (mx + my <= 0.05) return;
      const col = wallColorFor(b.cat, bIdx, Math.abs(mx) >= Math.abs(my) ? 'E' : 'S');
      g.fillStyle(col, alpha);
      g.fillPoints(
        [
          worldToScreen(e0[0], e0[1], h),
          worldToScreen(e1[0], e1[1], h),
          worldToScreen(apex[0], apex[1], ridgeZ),
        ],
        true,
      );
    };
    tri(sA[1], sB[0], rA);
    tri(sB[1], sA[0], rB);
  }

  /** GĐ2 + GĐ41: Hanoi 1993 patterned interior floor (gạch bông / terrazzo / wood) + AO border + room dividers. */
  private drawInteriorFloor(g: Phaser.GameObjects.Graphics, b: MapBuilding, bIdx: number): void {
    const fl = zomboidInteriorFloorSpec(b.cat, bIdx);
    this.fillWorldPoly(g, b.poly, fl.primaryColor, 0);
    const bb = polyBBox(b.poly);
    const step = fl.tileSizeM;
    // Checkered 1993 gạch bông alternate tiles (clamped count for crisp 60 FPS)
    if (fl.pattern === 'bong_checkered' && bb.maxX - bb.minX <= 36 && bb.maxY - bb.minY <= 36) {
      g.fillStyle(fl.secondaryColor, 0.65);
      for (let gx = Math.floor(bb.minX); gx < bb.maxX; gx += step) {
        for (let gy = Math.floor(bb.minY); gy < bb.maxY; gy += step) {
          if ((Math.floor(gx / step) + Math.floor(gy / step)) % 2 !== 0) continue;
          if (!pointInPoly(gx + step * 0.5, gy + step * 0.5, b.poly)) continue;
          g.fillPoints(
            [
              worldToScreen(gx, gy, 0),
              worldToScreen(gx + step, gy, 0),
              worldToScreen(gx + step, gy + step, 0),
              worldToScreen(gx, gy + step, 0),
            ],
            true,
          );
        }
      }
    }
    g.lineStyle(1, fl.groutColor, 0.34);
    for (let gx = Math.ceil(bb.minX); gx < bb.maxX; gx += step) {
      const s1 = worldToScreen(gx, bb.minY, 0);
      const s2 = worldToScreen(gx, bb.maxY, 0);
      g.lineBetween(s1.x, s1.y, s2.x, s2.y);
    }
    // Interior wall-floor Ambient Occlusion shadow outline
    g.lineStyle(3, 0x161412, 0.36);
    this.strokeWorldPoly(g, b.poly, 0);
    const it = this.interiors.get(bIdx);
    if (it) {
      g.lineStyle(2, 0x4a3a2a, 0.9);
      for (const [x1, y1, x2, y2] of it.walls) {
        const s1 = worldToScreen(x1, y1, 0);
        const s2 = worldToScreen(x2, y2, 0);
        g.lineBetween(s1.x, s1.y, s2.x, s2.y);
      }
    }
    this.drawStairwell(g, bIdx);
  }

  /** GĐ2: interior cut walls (1.2m, Zomboid cutaway) + door (drawn LAST). */
  private drawInteriorWalls(g: Phaser.GameObjects.Graphics, b: MapBuilding, bIdx: number, alpha: number): void {
    const c = polyCentroid(b.poly);
    const wallH = 1.2;
    for (let i = 0; i < b.poly.length; i++) {
      const [x1, y1] = b.poly[i];
      const [x2, y2] = b.poly[(i + 1) % b.poly.length];
      if (x1 === x2 && y1 === y2) continue;
      const mx = (x1 + x2) / 2 - c.x;
      const my = (y1 + y2) / 2 - c.y;
      const nLen = Math.hypot(mx, my);
      if (nLen < 0.01) continue;
      const nx = mx / nLen;
      const ny = my / nLen;
      if (nx + ny <= 0.05) continue; // faces away from the viewer
      // GĐ10: wall colour varies per building (same hue, S face shaded)
      const color = wallColorFor(b.cat, bIdx, Math.abs(nx) >= Math.abs(ny) ? 'E' : 'S');
      const a = worldToScreen(x1, y1, 0);
      const b2 = worldToScreen(x2, y2, 0);
      const c2 = worldToScreen(x2, y2, wallH);
      const d2 = worldToScreen(x1, y1, wallH);
      g.fillStyle(color, alpha);
      g.fillPoints([a, b2, c2, d2], true);
    }
    this.drawDoor(g, bIdx, 1.2);
    this.drawWindows(g, bIdx, alpha, 1.2);
  }

  /** Door on the front wall: brown panel; swung outward when open.
   * If the door's wall faces away from the viewer, draw a floor
   * threshold instead (a wall panel there would float on the roof). */
  private drawDoor(g: Phaser.GameObjects.Graphics, bIdx: number, doorH = 2.1): void {
    const door = this.getDoor(bIdx);
    const open = this.isDoorOpen(bIdx);
    // GĐ4: planks nailed across the door + a door smashed by zombies
    const planks = this.doorPlanks(bIdx);
    const broken = this.isDoorBroken(bIdx);
    if (door.nx + door.ny <= 0.05) {
      // far wall: threshold on the floor at the passage (always visible)
      const ax = door.mid.x - door.ux * 0.7 - door.nx * 0.6;
      const ay = door.mid.y - door.uy * 0.7 - door.ny * 0.6;
      const bx = door.mid.x + door.ux * 0.7 - door.nx * 0.6;
      const by = door.mid.y + door.uy * 0.7 - door.ny * 0.6;
      const cx = door.mid.x + door.ux * 0.7 + door.nx * 0.6;
      const cy = door.mid.y + door.uy * 0.7 + door.ny * 0.6;
      const dx = door.mid.x - door.ux * 0.7 + door.nx * 0.6;
      const dy = door.mid.y - door.uy * 0.7 + door.ny * 0.6;
      // GĐ4: the threshold changes colour when the door is barricaded
      g.fillStyle(broken || open ? 0x8a6a3a : planks > 0 ? 0xc8a040 : 0x5a3a22, 1);
      g.fillPoints(
        [worldToScreen(ax, ay, 0), worldToScreen(bx, by, 0), worldToScreen(cx, cy, 0), worldToScreen(dx, dy, 0)],
        true,
      );
      return;
    }
    if (broken) {
      // GĐ4: no panel — the doorway is open for good
      return;
    }
    if (!open) {
      // closed: panel on the wall face (1.4m wide, 2.1m high)
      const ax = door.mid.x - door.ux * 0.7;
      const ay = door.mid.y - door.uy * 0.7;
      const bx = door.mid.x + door.ux * 0.7;
      const by = door.mid.y + door.uy * 0.7;
      const p1 = worldToScreen(ax, ay, 0);
      const p2 = worldToScreen(bx, by, 0);
      const p3 = worldToScreen(bx, by, doorH);
      const p4 = worldToScreen(ax, ay, doorH);
      g.fillStyle(0x5a3a22, 1);
      g.fillPoints([p1, p2, p3, p4], true);
      g.lineStyle(1, 0x2a1a0a, 0.8);
      g.strokePoints([p1, p2, p3, p4], true);
      // GĐ4: planks nailed across the door (one bar per plank)
      for (let i = 0; i < planks; i++) {
        const h0 = 0.45 + i * 0.4;
        const q1 = worldToScreen(ax, ay, h0);
        const q2 = worldToScreen(bx, by, h0);
        const q3 = worldToScreen(bx, by, h0 + 0.16);
        const q4 = worldToScreen(ax, ay, h0 + 0.16);
        g.fillStyle(0xc8a040, 1);
        g.fillPoints([q1, q2, q3, q4], true);
        g.lineStyle(1, 0x6a4a1a, 0.8);
        g.strokePoints([q1, q2, q3, q4], true);
      }
    } else {
      // open: panel swung outward from the hinge (perpendicular to the wall)
      const hx = door.mid.x - door.ux * 0.7;
      const hy = door.mid.y - door.uy * 0.7;
      const ex = hx + door.nx * 1.4;
      const ey = hy + door.ny * 1.4;
      const p1 = worldToScreen(hx, hy, 0);
      const p2 = worldToScreen(ex, ey, 0);
      const p3 = worldToScreen(ex, ey, doorH);
      const p4 = worldToScreen(hx, hy, doorH);
      g.fillStyle(0x6a4526, 1);
      g.fillPoints([p1, p2, p3, p4], true);
      g.lineStyle(1, 0x2a1a0a, 0.8);
      g.strokePoints([p1, p2, p3, p4], true);
    }
  }

  // --- GĐ17: windows, curtains, stairs & sheet ropes -------------------------
  private getWindows(bIdx: number): WindowDef[] {
    let list = this.windowsCache.get(bIdx);
    if (!list) {
      const b = this.map.buildings[bIdx];
      list = b ? computeBuildingWindows(b, bIdx, this.getDoor(bIdx)) : [];
      this.windowsCache.set(bIdx, list);
    }
    return list;
  }

  private getWindowState(bIdx: number, winIdx: number): WindowState {
    const key = windowKey(bIdx, winIdx);
    let st = this.windowStates.get(key);
    if (!st) {
      st = freshWindowState(((this.runSeed ^ ((bIdx + 1) * 7919) ^ ((winIdx + 1) * 104729)) >>> 0));
      this.windowStates.set(key, st);
    }
    return st;
  }

  private getStairwell(bIdx: number): Stairwell | null {
    if (!this.stairwellsCache.has(bIdx)) {
      const b = this.map.buildings[bIdx];
      this.stairwellsCache.set(bIdx, b ? computeStairwell(b, bIdx, this.getDoor(bIdx)) : null);
    }
    return this.stairwellsCache.get(bIdx) ?? null;
  }

  private interactWindow(bIdx: number, winIdx: number): void {
    const wins = this.getWindows(bIdx);
    const w = wins[winIdx];
    if (!w) return;
    const st = this.getWindowState(bIdx, winIdx);
    const fromInside = this.currentBuilding === bIdx;

    // On upper floor: if carrying sheet_rope & window open/cleared, attach escape rope
    if (fromInside && this.playerFloor >= 1 && windowCanClimb(st) && countOfDef(this.inventory, 'sheet_rope') > 0) {
      const existing = this.sheetRopes.find((r) => r.bIdx === bIdx && r.winIdx === winIdx && r.topFloor === this.playerFloor);
      if (!existing) {
        const rope = createSheetRope(bIdx, winIdx, w, this.playerFloor);
        if (rope) {
          removeDefs(this.inventory, 'sheet_rope', 1);
          this.sheetRopes.push(rope);
          this.showNotice(`Đã buộc dây vải thoát hiểm ở tầng ${this.playerFloor + 1}!`);
          return;
        }
      }
    }

    if (st.glass === 'closed') {
      const res = tryOpenWindow(st, fromInside);
      if (res.ok) {
        this.showNotice('Đã mở cửa sổ');
      } else if (res.reason === 'barricaded') {
        this.showNotice(`Cửa sổ đã chắn ${st.planks} ván (N để gỡ)`);
      } else if (res.reason === 'locked') {
        this.showNotice('Cửa sổ bị chốt bên trong — nhấn F để đập vỡ kính (ồn!)');
      }
      return;
    }

    if (!windowCanClimb(st)) {
      this.showNotice('Không thể trèo qua cửa sổ đang bị chắn');
      return;
    }

    // Climb across the wall band (ground floor only, unless sheet rope is used)
    if (this.playerFloor > 0 && fromInside) {
      this.showNotice('Đang ở tầng cao — buộc dây vải thoát hiểm (chế tạo từ 2 vải + 1 đinh) trước khi xuống!');
      return;
    }
    const dest = climbWindowDestination(this.player.x, this.player.y, w);
    this.player.x = dest.x;
    this.player.y = dest.y;
    const cutChance = windowClimbCutChance(st);
    if (cutChance > 0 && Math.random() < cutChance) {
      // Non-Knox glass shard cut (rng () => 1 prevents zombie infection roll)
      addWound(this.medical, 'laceration', Math.random() < 0.5 ? 'armR' : 'legR', this.clockMin, () => 1);
      this.bleeding = isBleeding(this.medical);
      this.showNotice('Mảnh kính vỡ cắt rách da! Hãy băng bó và dọn kính (F) trước khi trèo.');
    } else {
      this.showNotice('Đã trèo qua cửa sổ');
    }
  }

  private tryWindowSecondaryAction(): void {
    const nw = this.nearestWindow;
    if (!nw) return;
    const st = this.getWindowState(nw.bIdx, nw.winIdx);
    const fromInside = this.currentBuilding === nw.bIdx;
    if (st.glass === 'smashed') {
      if (clearWindowGlass(st)) {
        this.showNotice('Đã dọn sạch mảnh kính vỡ trên khung cửa sổ');
      }
      return;
    }
    if (fromInside && st.curtain !== 'none') {
      const toggled = toggleWindowCurtain(st);
      if (toggled.ok) {
        this.showNotice(toggled.curtain === 'closed' ? 'Đã kéo kín rèm cửa sổ (che tầm nhìn zombie)' : 'Đã mở rèm cửa sổ');
        return;
      }
    }
    if (fromInside && st.curtain === 'none' && countOfDef(this.inventory, 'cloth') > 0) {
      removeDefs(this.inventory, 'cloth', 1);
      hangWindowCurtain(st);
      this.showNotice('Đã treo rèm vải che kín cửa sổ!');
      return;
    }
    const sm = smashWindow(st);
    if (sm.smashed) {
      spawnGlassBurst(this.vfxParticles, nw.win.mid.x, nw.win.mid.y, 9, this.gfxPreset.particlesMax);
      this.emitNoiseRadius(nw.win.mid.x, nw.win.mid.y, sm.noiseM);
      this.showNotice(`Đập vỡ kính cửa sổ! Tiếng kính vỡ vang xa ${sm.noiseM}m!`);
    }
  }

  private tryBarricadeWindow(bIdx: number, winIdx: number): void {
    const st = this.getWindowState(bIdx, winIdx);
    if (st.planks >= WINDOW_BARRICADE_MAX) {
      this.showNotice(`Cửa sổ đã chắn kín (${WINDOW_BARRICADE_MAX} ván)`);
      return;
    }
    if (!hasTool(this.inventory, 'hammer')) {
      this.showNotice('Cần búa để chắn cửa sổ');
      return;
    }
    if (countOfDef(this.inventory, 'plank') < 1 || countOfDef(this.inventory, 'nails') < BARRICADE.nailsPerPlank) {
      this.showNotice(`Cần 1 ván gỗ + ${BARRICADE.nailsPerPlank} đinh để chắn cửa sổ`);
      return;
    }
    removeDefs(this.inventory, 'plank', 1);
    removeDefs(this.inventory, 'nails', BARRICADE.nailsPerPlank);
    addWindowPlank(st);
    this.showNotice(`Đã đóng ván chắn cửa sổ (${st.planks}/${WINDOW_BARRICADE_MAX})`);
    // fix-tutorial-rebind (B5): bước 4 — chắn ván cả cửa sổ cũng tính.
    this.onTutorialEvent('barricade');
  }

  private tryUnbarricadeWindow(bIdx: number, winIdx: number): void {
    const st = this.getWindowState(bIdx, winIdx);
    if (st.planks <= 0) {
      this.showNotice('Cửa sổ chưa có ván chắn');
      return;
    }
    if (!hasTool(this.inventory, 'hammer')) {
      this.showNotice('Cần búa để gỡ ván cửa sổ');
      return;
    }
    if (removeWindowPlank(st)) {
      this.inventory.add(makeItem('plank', this.clockMin));
      this.showNotice(`Đã gỡ 1 ván khỏi cửa sổ (còn ${st.planks})`);
    }
  }

  private useStairs(bIdx: number): void {
    const stair = this.getStairwell(bIdx);
    if (!stair) return;
    const nextF = nextFloorAfterStairs(this.playerFloor, stair.maxFloors);
    this.playerFloor = nextF;
    this.showNotice(`Đã di chuyển lên Tầng ${nextF + 1}/${stair.maxFloors}`);
  }

  private useSheetRope(key: string): void {
    const rp = this.sheetRopes.find((r) => r.key === key);
    if (!rp) return;
    const dir = canClimbSheetRope(this.player.x, this.player.y, this.playerFloor, rp);
    if (!dir) return;
    if (dir === 'up') {
      this.playerFloor = rp.topFloor;
      this.player.x = rp.topX;
      this.player.y = rp.topY;
      this.showNotice(`Đã leo dây vải lên Tầng ${rp.topFloor + 1}`);
    } else {
      this.playerFloor = 0;
      this.player.x = rp.groundX;
      this.player.y = rp.groundY;
      this.showNotice('Đã tụt dây vải xuống mặt đất');
    }
  }

  private drawWindows(g: Phaser.GameObjects.Graphics, bIdx: number, alpha: number, maxH = 2.1): void {
    const wins = this.getWindows(bIdx);
    for (const w of wins) {
      if (w.nx + w.ny <= 0.05) continue;
      const st = this.getWindowState(bIdx, w.winIdx);
      const ax = w.mid.x - w.ux * 0.55;
      const ay = w.mid.y - w.uy * 0.55;
      const bx = w.mid.x + w.ux * 0.55;
      const by = w.mid.y + w.uy * 0.55;
      const z0 = Math.min(0.85, maxH * 0.4);
      const z1 = Math.min(1.95, maxH);
      const p1 = worldToScreen(ax, ay, z0);
      const p2 = worldToScreen(bx, by, z0);
      const p3 = worldToScreen(bx, by, z1);
      const p4 = worldToScreen(ax, ay, z1);

      const paneColor =
        windowBlocksSight(st) && st.curtain === 'closed'
          ? 0x8a7d65
          : st.glass === 'closed'
            ? 0x5c7c8e
            : st.glass === 'smashed'
              ? 0x222a30
              : 0x1a1e22;
      g.fillStyle(paneColor, alpha);
      g.fillPoints([p1, p2, p3, p4], true);
      g.lineStyle(1, st.glass === 'smashed' ? 0xb8d4e0 : 0x262626, 0.85 * alpha);
      g.strokePoints([p1, p2, p3, p4], true);

      // Window barricade planks
      for (let pi = 0; pi < st.planks; pi++) {
        const hz = z0 + 0.14 + pi * 0.24;
        if (hz > z1) break;
        const q1 = worldToScreen(ax, ay, hz);
        const q2 = worldToScreen(bx, by, hz);
        const q3 = worldToScreen(bx, by, hz + 0.12);
        const q4 = worldToScreen(ax, ay, hz + 0.12);
        g.fillStyle(0xb89040, alpha);
        g.fillPoints([q1, q2, q3, q4], true);
      }

      // Hanging sheet rope visual from upper floor
      const rope = this.sheetRopes.find((r) => r.bIdx === bIdx && r.winIdx === w.winIdx && r.hp > 0);
      if (rope) {
        const rTop = worldToScreen(w.mid.x + w.nx * 0.15, w.mid.y + w.ny * 0.15, Math.max(z1, rope.topFloor * 3.0));
        const rBot = worldToScreen(rope.groundX, rope.groundY, 0);
        g.lineStyle(2, 0xd4ccb8, alpha);
        g.lineBetween(rTop.x, rTop.y, rBot.x, rBot.y);
      }
    }
  }

  private drawStairwell(g: Phaser.GameObjects.Graphics, bIdx: number): void {
    const stair = this.getStairwell(bIdx);
    if (!stair) return;
    const hw = stair.w * 0.5;
    const hh = stair.h * 0.5;
    this.fillWorldPoly(
      g,
      [
        [stair.x - hw, stair.y - hh],
        [stair.x + hw, stair.y - hh],
        [stair.x + hw, stair.y + hh],
        [stair.x - hw, stair.y + hh],
      ],
      0x584c3e,
      0,
    );
    // Stair step lines
    g.lineStyle(1, 0x262018, 0.9);
    for (let s = -2; s <= 2; s++) {
      const sy = stair.y + s * 0.28;
      const a = worldToScreen(stair.x - hw + 0.1, sy, 0);
      const b = worldToScreen(stair.x + hw - 0.1, sy, 0);
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
    const floors = buildingFloorCount(this.map.buildings[bIdx]);
    if (floors > 1 && this.playerFloor > 0) {
      const a = worldToScreen(stair.x - hw, stair.y - hh, 0);
      const b = worldToScreen(stair.x + hw, stair.y + hh, 0);
      g.lineStyle(2, 0xc8a848, 0.7);
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  // --- GĐ18: vision occluders, dynamic lighting & sound ripples --------------
  private collectNearbyOccluders(px: number, py: number, rangeM: number): OccluderSeg[] {
    const out: OccluderSeg[] = [];
    const span = Math.ceil(rangeM / CELL);
    const cx = Math.floor(px / CELL);
    const cy = Math.floor(py / CELL);
    const seen = new Set<number>();
    for (let gx = cx - span; gx <= cx + span; gx++) {
      for (let gy = cy - span; gy <= cy + span; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) seen.add(i);
      }
    }
    for (const i of seen) {
      const b = this.map.buildings[i];
      const door = this.getDoor(i);
      const doorOpen = this.isDoorOpen(i) || this.isDoorBroken(i);
      const wins = this.getWindows(i);
      for (let e = 0; e < b.poly.length; e++) {
        const [x1, y1] = b.poly[e];
        const [x2, y2] = b.poly[(e + 1) % b.poly.length];
        if (x1 === x2 && y1 === y2) continue;
        // Skip blocking the edge if player can see through an open door or uncurtained window on this edge
        const doorOnEdge =
          doorOpen &&
          Math.abs(x1 - door.edge[0]) < 1e-3 &&
          Math.abs(y1 - door.edge[1]) < 1e-3 &&
          Math.abs(x2 - door.edge[2]) < 1e-3 &&
          Math.abs(y2 - door.edge[3]) < 1e-3;
        if (doorOnEdge) continue;
        const seeThroughWin = wins.some(
          (w) => w.edgeIdx === e && !windowBlocksSight(this.getWindowState(i, w.winIdx)),
        );
        if (seeThroughWin) continue;
        out.push({ x1, y1, x2, y2 });
      }
      if (i === this.currentBuilding) {
        const it = this.interiors.get(i);
        if (it) {
          for (const [x1, y1, x2, y2] of it.walls) out.push({ x1, y1, x2, y2 });
        }
      }
    }
    return out;
  }

  private getStreetPoles(): { x: number; y: number }[] {
    if (!this.cachedStreetPoles) {
      this.cachedStreetPoles = this.surface
        .filter((d) => d.kind === 'pole')
        .map((d) => ({ x: d.x, y: d.y }));
    }
    return this.cachedStreetPoles;
  }

  private drawDynamicLightingAndRipples(
    gTop: Phaser.GameObjects.Graphics,
    hour: number,
    visRange: number,
    hasFlash: boolean,
    hasTorch: boolean,
    dt = 1 / 60,
  ): void {
    // 1) fix-vision-night (A8): NO vision cone any more (vanilla sees
    // 360°) — the shroud now grades with DISTANCE from the player:
    // clear out to 55% of sight range, a light ring to 80%, a deeper
    // ring to full range, then the full shroud alpha beyond range.
    // All three rings are cast from the same centre with the same ray
    // count so buildShadowRingQuads can match vertices 1:1. Walls
    // still clip every ring (castVisionPolygon raycasts occluders).
    // Day/night alpha, flashlight beam, vignette & light pools below
    // are unchanged.
    const shroudR = Math.min(visRange, 22);
    const shroudRays = this.gfxSettings.quality === 'low' ? 20 : 32;
    const polyNear = castVisionPolygon(
      this.player.x,
      this.player.y,
      this.faceDir.x,
      this.faceDir.y,
      shroudR * 0.55,
      this.cachedOccluders,
      shroudRays,
    );
    const polyMid = castVisionPolygon(
      this.player.x,
      this.player.y,
      this.faceDir.x,
      this.faceDir.y,
      shroudR * 0.8,
      this.cachedOccluders,
      shroudRays,
    );
    const poly = castVisionPolygon(
      this.player.x,
      this.player.y,
      this.faceDir.x,
      this.faceDir.y,
      shroudR,
      this.cachedOccluders,
      shroudRays,
    );
    if (poly.length >= 3) {
      if (this.fovGfx && !this.driving && !this.sleeping) {
        const { sunrise: srFov, sunset: ssFov } = SEASON_PARAMS[this.currentSeason()];
        const shroudA = fovShroudAlpha(hour, this.currentWeather(), this.currentBuilding >= 0, srFov, ssFov);
        const drawQuads = (quads: ShadowQuad[], alpha: number) => {
          this.fovGfx!.fillStyle(0x0c131a, alpha);
          for (let qi = 0; qi < quads.length; qi++) {
            const q = quads[qi];
            this.fovGfx!.fillPoints(
              [
                worldToScreen(q[0].x, q[0].y, 0),
                worldToScreen(q[1].x, q[1].y, 0),
                worldToScreen(q[2].x, q[2].y, 0),
                worldToScreen(q[3].x, q[3].y, 0),
              ],
              true,
            );
          }
        };
        // Near ring (55% -> 80% of range): 0.30x base alpha.
        drawQuads(buildShadowRingQuads(polyNear, polyMid), shroudA * 0.3);
        // Far ring (80% -> 100% of range): 0.60x base alpha.
        drawQuads(buildShadowRingQuads(polyMid, poly), shroudA * 0.6);
        // Beyond sight range: full shroud alpha.
        drawQuads(buildFovShadowQuads(this.player.x, this.player.y, poly, 175), shroudA);
      }
      // GĐ42: wall-clipped warm flashlight beam so light NEVER bleeds through brick walls
      if (hasFlash || hasTorch) {
        const beamPts = buildClippedLightBeam(
          this.player.x,
          this.player.y,
          this.faceDir.x,
          this.faceDir.y,
          hasFlash ? 16 : 8,
          hasFlash ? 0.38 : 0.7,
          this.cachedOccluders,
          12,
        );
        if (beamPts.length >= 3) {
          gTop.fillStyle(hasFlash ? 0xfff0b8 : 0xffaa52, hasFlash ? 0.16 : 0.12);
          gTop.fillPoints(beamPts.map((pt) => worldToScreen(pt.x, pt.y, 0.08)), true);
        }
      }
      gTop.lineStyle(1, 0x9ec4d8, 0.09);
      gTop.strokePoints(poly.map((p) => worldToScreen(p.x, p.y, 0.05)), true);
    }

    // 2) Unseen zombie sound ripples
    for (let i = this.soundRipples.length - 1; i >= 0; i--) {
      const rp = this.soundRipples[i];
      rp.ageSec += dt;
      if (rp.ageSec >= rp.maxAgeSec) {
        this.soundRipples.splice(i, 1);
        continue;
      }
      const frac = rp.ageSec / rp.maxAgeSec;
      const rad = (0.4 + frac * 1.4) * PX_PER_M;
      const sp = worldToScreen(rp.x, rp.y, 0.1);
      gTop.lineStyle(1.5, 0xd8a858, (1 - frac) * 0.65);
      gTop.strokeEllipse(sp.x, sp.y, rad * 1.6, rad * 0.9);
    }

    // 3) Dynamic night light pools (flashlight, campfires, powered streetlights)
    const { sunrise, sunset } = SEASON_PARAMS[this.currentSeason()];
    const dark = darknessAt(hour, sunrise, sunset);
    const activeGens = this.generators.filter((gen) => gen.on && gen.fuel > 0).map((gen) => ({ x: gen.x, y: gen.y }));
    const lights: DynamicLight[] = collectDynamicLights({
      px: this.player.x,
      py: this.player.y,
      faceX: this.faceDir.x,
      faceY: this.faceDir.y,
      flashlightOn: hasFlash,
      torchOn: hasTorch,
      cars: this.cars,
      campfires: this.campfires,
      firePools: this.firePools,
      poles: this.getStreetPoles(),
      hour,
      gridPowerOn: this.isPowerOnNow(),
      activeGenerators: activeGens,
      viewRangeM: 55,
    });
    // GĐ22: render real MULTIPLY lightmap + soft radial light pools + atmospheric/injury vignette
    this.renderLightmapAndVignette(hour, sunrise, sunset, lights);
    if (dark <= 0.08) return;

    if (!this.gfxPreset.lightmap || !this.lightmapRt) {
      for (const l of lights) {
        if (l.kind === 'headlight') continue; // drawHeadlights handles headlights already
        const sp = worldToScreen(l.x, l.y, 0.1);
        const cut = Math.max(0.06, (dark - darknessAfterLights(l.x, l.y, dark, [l])) * 0.48);
        if (l.kind === 'flashlight' && l.dirX !== undefined && l.dirY !== undefined) {
          const ang = Math.atan2(l.dirY, l.dirX);
          const half = 0.44;
          const p0 = worldToScreen(l.x, l.y, 0.8);
          const p1 = worldToScreen(l.x + Math.cos(ang - half) * l.radius * 0.65, l.y + Math.sin(ang - half) * l.radius * 0.65, 0.1);
          const p2 = worldToScreen(l.x + Math.cos(ang + half) * l.radius * 0.65, l.y + Math.sin(ang + half) * l.radius * 0.65, 0.1);
          gTop.fillStyle(l.color, cut * 0.55);
          gTop.fillPoints([p0, p1, p2], true);
        } else {
          const rx = l.radius * 0.65 * PX_PER_M;
          const ry = rx * 0.58;
          gTop.fillStyle(l.color, cut * 0.42);
          gTop.fillEllipse(sp.x, sp.y, rx * 2, ry * 2);
        }
      }
    }
  }

  // --- GĐ32–GĐ33: Hanoi 1993 NPC AI, Barter Dialog & Extraction Campaign -----
  private updateNpcs(dt: number): void {
    const { day } = clockParts(this.clockMin);
    for (const npc of this.npcs) {
      if (npc.hp <= 0) continue;
      if (npc.attackCd > 0) npc.attackCd = Math.max(0, npc.attackCd - dt);
      let nearZ: Zombie | null = null;
      let nearZD = 12;
      for (const z of this.zombies) {
        if (z.state === 'dying') continue;
        const d = Math.hypot(z.x - npc.x, z.y - npc.y);
        if (d < nearZD) {
          nearZD = d;
          nearZ = z;
        }
      }
      const dp = Math.hypot(this.player.x - npc.x, this.player.y - npc.y);
      npc.ai = decideNpcAi(npc, day, nearZD, dp);
      let mx = 0;
      let my = 0;
      let spd = 0;
      if (npc.ai === 'combat' && npc.hostile) {
        if (dp > 1.7) {
          mx = (this.player.x - npc.x) / (dp || 1);
          my = (this.player.y - npc.y) / (dp || 1);
          spd = 3.2;
        } else if (npc.attackCd <= 0 && !this.driving) {
          npc.attackCd = 1.4;
          this.health = Math.max(0, this.health - 9);
          this.showNotice(`${npc.name} tấn công bạn!`);
          if (this.health <= 0) this.die();
        }
      } else if (npc.ai === 'combat' && nearZ) {
        if (nearZD > 1.6) {
          mx = (nearZ.x - npc.x) / (nearZD || 1);
          my = (nearZ.y - npc.y) / (nearZD || 1);
          spd = 3.1;
        } else if (npc.attackCd <= 0) {
          npc.attackCd = 1.1;
          nearZ.hp -= 24;
          if (nearZ.hp <= 0) this.killZombie(nearZ);
        }
      } else if (npc.ai === 'flee' && nearZ) {
        mx = (npc.x - nearZ.x) / (nearZD || 1);
        my = (npc.y - nearZ.y) / (nearZD || 1);
        spd = 3.6;
      } else if (npc.ai === 'follow' && dp > 3.2) {
        mx = (this.player.x - npc.x) / (dp || 1);
        my = (this.player.y - npc.y) / (dp || 1);
        spd = Math.min(4.8, dp > 10 ? 4.8 : 3.4);
      }
      if (spd > 0) {
        const nx = npc.x + mx * spd * dt;
        const ny = npc.y + my * spd * dt;
        if (!this.isBlocked(nx, ny)) {
          npc.x = nx;
          npc.y = ny;
          npc.faceX = mx;
          npc.faceY = my;
          npc.walkPhase += dt * 5;
        }
      }
    }
  }

  private drawNpcsAndExtraction(
    g: Phaser.GameObjects.Graphics,
    gTop: Phaser.GameObjects.Graphics,
    wMinX: number,
    wMaxX: number,
    wMinY: number,
    wMaxY: number,
  ): void {
    for (const npc of this.npcs) {
      if (npc.hp <= 0) continue;
      if (npc.x < wMinX - 4 || npc.x > wMaxX + 4 || npc.y < wMinY - 4 || npc.y > wMaxY + 4) continue;
      const p = worldToScreen(npc.x, npc.y, 0);
      const sx = Math.round(p.x);
      const sy = Math.round(p.y);
      g.fillStyle(0x101414, 0.3);
      g.fillEllipse(sx, sy, 14, 6);
      gTop.fillStyle(npc.shirtTint, 1);
      gTop.fillRect(sx - 5, sy - 18, 10, 11);
      gTop.fillStyle(0x2e3238, 1);
      gTop.fillRect(sx - 4, sy - 7, 8, 7);
      gTop.fillStyle(0xe2b488, 1);
      gTop.fillCircle(sx, sy - 23, 4.5);
      // Role indicator dot (blue=friendly/recruited, red=bandit)
      gTop.fillStyle(npc.hostile ? 0xff4444 : npc.recruited ? 0x52e078 : 0x62b8f0, 1);
      gTop.fillCircle(sx, sy - 31, 3);
    }
    // GĐ33: glowing beacon for Radio Station (stages 2-3) or Extraction LZ (stage 4)
    if (this.extraction) {
      if (this.extraction.stage === 'repair_radio' || this.extraction.stage === 'call_heli') {
        const sp = worldToScreen(this.extraction.radioX, this.extraction.radioY, 0.2);
        const pulse = 0.55 + 0.35 * Math.sin(this.gfxClockSec * 4);
        gTop.lineStyle(2, 0x62d8ff, pulse);
        gTop.strokeEllipse(sp.x, sp.y, 56, 30);
      } else if (this.extraction.stage === 'defend_lz') {
        const sp = worldToScreen(this.extraction.lzX, this.extraction.lzY, 0.2);
        const pulse = 0.65 + 0.35 * Math.sin(this.gfxClockSec * 6);
        gTop.lineStyle(3, 0x52ff7a, pulse);
        gTop.strokeEllipse(sp.x, sp.y, 110, 58);
      }
    }
    // GĐ35: golden highway exit rings + directional posts for active Hanoi zone portals
    for (const zp of this.zonePortals) {
      if (zp.x < wMinX - 14 || zp.x > wMaxX + 14 || zp.y < wMinY - 14 || zp.y > wMaxY + 14) continue;
      const sp = worldToScreen(zp.x, zp.y, 0.15);
      const pulse = 0.6 + 0.35 * Math.sin(this.gfxClockSec * 4.2);
      gTop.lineStyle(2.5, 0xffc84a, pulse);
      gTop.strokeEllipse(sp.x, sp.y, 82, 44);
      const top = worldToScreen(zp.x, zp.y, 2.8);
      gTop.lineStyle(2, 0xc89a38, 0.95);
      gTop.lineBetween(sp.x, sp.y, top.x, top.y);
      gTop.fillStyle(0x204878, 0.95);
      gTop.fillRect(Math.round(top.x - 14), Math.round(top.y - 6), 28, 10);
      gTop.lineStyle(1, 0xffffff, 0.9);
      gTop.strokeRect(Math.round(top.x - 14), Math.round(top.y - 6), 28, 10);
    }
  }

  // --- GĐ35–GĐ36: Multi-Zone Hanoi Travel & Co-op Helpers --------------------
  private drawCoopPeers(
    g: Phaser.GameObjects.Graphics,
    gTop: Phaser.GameObjects.Graphics,
    wMinX: number,
    wMaxX: number,
    wMinY: number,
    wMaxY: number,
  ): void {
    if (!this.coopClient || this.coopClient.state !== 'open') return;
    for (const peer of this.coopClient.others()) {
      if (peer.x < wMinX - 6 || peer.x > wMaxX + 6 || peer.y < wMinY - 6 || peer.y > wMaxY + 6) continue;
      const p = worldToScreen(peer.x, peer.y, 0);
      const sx = Math.round(p.x);
      const sy = Math.round(p.y);
      const bob = peer.moving ? Math.abs(Math.sin(this.gfxClockSec * 9 + peer.id)) * 2 : 0;
      g.fillStyle(0x0c1410, 0.32);
      g.fillEllipse(sx, sy, 16, 6);
      gTop.lineStyle(2, 0x4dff9a, 0.88);
      gTop.strokeEllipse(sx, sy - 1, 20, 10);
      gTop.fillStyle(0x2c6e58, 1);
      gTop.fillRect(sx - 5, Math.round(sy - 19 - bob), 10, 11);
      gTop.fillStyle(0x282d38, 1);
      gTop.fillRect(sx - 4, sy - 8, 8, 8);
      gTop.fillStyle(0xe4b68a, 1);
      gTop.fillCircle(sx, Math.round(sy - 24 - bob), 4.5);
      // HP bar above teammate
      const frac = Math.max(0, Math.min(1, peer.hp / 100));
      gTop.fillStyle(0x141816, 0.85);
      gTop.fillRect(sx - 10, sy - 35, 20, 3);
      gTop.fillStyle(frac > 0.4 ? 0x4dff9a : 0xff5a4a, 1);
      gTop.fillRect(sx - 10, sy - 35, Math.round(20 * frac), 3);
    }
  }

  private initCoopSession(): void {
    this.coopClient?.disconnect();
    this.coopClient = null;
    const coopCode = (this.registry.get('coopCode') as string | undefined) ?? '';
    if (!coopCode) return;
    const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_COOP_URL;
    const baseUrl =
      envUrl && envUrl.length > 0
        ? envUrl
        : typeof location !== 'undefined'
          ? location.origin.replace(/^http/i, 'ws')
          : 'ws://localhost:8787';
    const client = new CoopClient(makeBrowserCoopSocket);
    client.onEvent = (msg) => {
      if (msg.t === 'welcome') {
        this.showNotice(`Đã vào phòng Co-op ${msg.code} (${msg.players.length}/4 người)`);
      } else if (msg.t === 'joined') {
        this.showNotice(`${msg.player.name} đã vào phòng Co-op ${client.code}`);
      } else if (msg.t === 'left') {
        this.showNotice('Một đồng đội đã rời phòng Co-op');
      } else if (msg.t === 'chat') {
        const sender = client.players.get(msg.from)?.name ?? `P${msg.from}`;
        this.showNotice(`[${sender}]: ${QUICK_CHATS[msg.id]}`);
      } else if (msg.t === 'heal' && msg.to === client.you) {
        this.health = Math.min(SURVIVAL.maxHealth, this.health + 25);
        const w = worstOpenWound(this.medical);
        if (w) applyBandage(this.medical, w.id);
        this.bleeding = isBleeding(this.medical);
        const healer = client.players.get(msg.from)?.name ?? 'Đồng đội';
        this.showNotice(`${healer} đã băng bó sơ cứu cho bạn (+25 Máu)!`);
      }
    };
    this.coopClient = client;
    client.connect(baseUrl, coopCode, this.character?.occupation.name ?? 'Người sống sót');
  }

  private healCoopPeer(targetId: number): void {
    if (!this.coopClient || this.coopClient.state !== 'open') return;
    const peer = this.coopClient.players.get(targetId);
    if (!peer) return;
    const medId = countOfDef(this.inventory, 'bandage') > 0 ? 'bandage' : countOfDef(this.inventory, 'first_aid') > 0 ? 'first_aid' : '';
    if (!medId) {
      this.showNotice('Cần Băng gạc hoặc Túi sơ cứu để chữa cho đồng đội');
      return;
    }
    removeDefs(this.inventory, medId, 1);
    this.coopClient.send({ t: 'heal', target: targetId });
    this.gainSkillXp('firstAid', 12);
    this.showNotice(`Đã băng bó sơ cứu cho đồng đội ${peer.name}!`);
    if (this.invOpen) this.buildPanel();
  }

  private async travelToZone(to: ZoneId): Promise<void> {
    if (this.zoneTravelling || to === this.currentZone) return;
    this.zoneTravelling = true;
    const destDef = ZONES[to];
    this.showNotice(`Đang di chuyển sang ${destDef.name}...`);
    try {
      let nextMap: GameMap | null = null;
      if (to === 'hoang_cau') {
        nextMap = this.cache.json.get('map') as GameMap | null;
      }
      if (!nextMap || !nextMap.buildings) {
        const res = await fetch(destDef.file);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        nextMap = (await res.json()) as GameMap;
      }
      if (!nextMap || !Array.isArray(nextMap.buildings) || nextMap.buildings.length === 0) {
        throw new Error('Invalid map JSON');
      }
      try {
        sessionStorage.setItem(
          zoneStateKey(this.runSeed, this.currentZone),
          JSON.stringify({ explored: [...this.exploredCells], notes: this.mapNotes }),
        );
      } catch {
        /* ignore quota errors */
      }
      this.registry.set('zoneTransfer', {
        fromZone: this.currentZone,
        runSeed: this.runSeed,
        clockMin: this.clockMin + 15,
        health: this.health,
        hunger: Math.max(0, this.hunger - 3),
        thirst: Math.max(0, this.thirst - 4),
        fatigue: Math.max(0, this.fatigue - 4),
        medical: JSON.parse(JSON.stringify(this.medical)) as MedicalState,
        skills: JSON.parse(JSON.stringify(this.character.skills)) as ReturnType<typeof freshSkills>,
        inv: serializeInventory(this.inventory, this.equippedWeapon),
        kills: this.kills,
        booksRead: { ...this.booksRead },
        vhsWatched: { ...this.vhsWatched },
        milestones: [...this.unlockedMilestones],
        extraction: { ...this.extraction },
        challengeMode: this.challengeMode,
        // GĐ64: the character slice create() resets to fresh on
        // scene.restart() — mood, smoking, blood, weight, meds,
        // alcohol (GĐ65: a district hop must not sober you up),
        // exercise, rough nights, press, interrupted-read progress,
        // panic, body temp, wetness, radio, helicopter schedule +
        // flight (see zonetransfer.ts for the full audit). Without
        // this, a district hop silently cured boredom, ended
        // withdrawal, washed off blood and reset weight to the trait
        // start. Times are absolute game-minutes, so the +15 min
        // travel cost above applies to them naturally.
        character: collectTransferCharacter({
          mood: this.mood,
          smoking: this.smoking,
          blood: this.blood,
          weight: this.weight,
          meds: this.meds,
          alcohol: this.alcohol,
          exercise: this.exercise,
          roughNights: this.roughNights,
          press: {
            newspaperRead: this.newspaperRead,
            magazinesRead: { ...this.magazinesRead },
            progress: { ...this.pressProgress },
            alarmHour: this.alarmHour,
          },
          readProgress: { ...this.readProgress },
          vhsProgress: { ...this.vhsProgress },
          panic: this.panic,
          bodyTemp: this.bodyTemp,
          wetness: this.wetness,
          radioOn: this.radioOn,
          radioMin: this.radioMin,
          heliNextMin: this.heliNextMin,
          heliNextIndex: this.heliNextIndex,
          heliWarned: this.heliWarned,
          heliFlight: this.heliFlight,
        }),
      });
      if (to === 'hoang_cau') {
        this.registry.remove('zoneMapOverride');
      } else {
        this.registry.set('zoneMapOverride', { zone: to, map: nextMap });
      }
      this.sfx.stopAllLoops();
      this.coopClient?.disconnect();
      this.coopClient = null;
      this.scene.restart();
    } catch {
      this.zoneTravelling = false;
      this.showNotice(`Chưa thể đi sang ${destDef.name} — tuyến đường đang bị phong tỏa`);
    }
  }

  private applyZoneTransfer(): void {
    const tr = this.registry.get('zoneTransfer') as
      | {
          fromZone: ZoneId;
          runSeed: number;
          clockMin: number;
          health: number;
          hunger: number;
          thirst: number;
          fatigue: number;
          medical: MedicalState;
          skills: ReturnType<typeof freshSkills>;
          inv: ReturnType<typeof serializeInventory>;
          kills: number;
          booksRead: BooksRead;
          vhsWatched: VhsWatched;
          milestones: string[];
          extraction: ExtractionState;
          challengeMode: ChallengeModeId;
          character: ZoneTransferCharacter;
        }
      | undefined;
    if (!tr) return;
    this.registry.remove('zoneTransfer');
    this.runSeed = tr.runSeed;
    this.clockMin = tr.clockMin;
    this.health = tr.health;
    this.hunger = tr.hunger;
    this.thirst = tr.thirst;
    this.fatigue = tr.fatigue;
    this.medical = tr.medical;
    this.bleeding = isBleeding(this.medical);
    this.character.skills = tr.skills;
    const restored = deserializeInventory(tr.inv);
    this.inventory = restored.inventory;
    this.equippedWeapon = restored.equippedWeapon;
    this.kills = tr.kills;
    this.booksRead = { ...tr.booksRead };
    this.vhsWatched = { ...tr.vhsWatched };
    this.unlockedMilestones = new Set(tr.milestones);
    this.extraction = { ...tr.extraction };
    this.challengeMode = tr.challengeMode;
    // GĐ64: restore the character slice create() reset to fresh
    // (mood / smoking / blood / weight / meds / exercise / rough
    // nights / press / read progress / panic / body temp / wetness /
    // radio / helicopter). Sanitized through the same *FromSave
    // validators the save loader uses.
    const ch = restoreTransferCharacter(tr.character);
    this.mood = ch.mood;
    this.smoking = ch.smoking;
    this.blood = ch.blood;
    this.weight = ch.weight;
    this.meds = ch.meds;
    this.alcohol = ch.alcohol;
    this.exercise = ch.exercise;
    this.roughNights = ch.roughNights;
    this.newspaperRead = ch.press.newspaperRead;
    this.magazinesRead = { ...ch.press.magazinesRead };
    this.pressProgress = { ...ch.press.progress };
    this.alarmHour = ch.press.alarmHour;
    this.readProgress = { ...ch.readProgress };
    this.vhsProgress = { ...ch.vhsProgress };
    this.panic = ch.panic;
    this.bodyTemp = ch.bodyTemp;
    this.wetness = ch.wetness;
    this.radioOn = ch.radioOn;
    this.radioMin = ch.radioMin;
    this.heliNextMin = ch.heliNextMin;
    this.heliNextIndex = ch.heliNextIndex;
    this.heliWarned = ch.heliWarned;
    this.heliFlight = ch.heliFlight;
    if (this.heliFlight) {
      // The flight chases the player live, but its `bounds` (used
      // for the leave-phase exit point) still point at the old
      // district — re-anchor them to this district's map.
      this.heliFlight = { ...this.heliFlight, bounds: { ...this.mapBBox } };
      this.heliNoiseX = this.heliFlight.x;
      this.heliNoiseY = this.heliFlight.y;
    }
    // Carry capacity follows the EFFECTIVE Strength (weight penalty)
    // — recompute after weight + skills are restored, like
    // applySaveData does (the serialized inventory round-trips the
    // old value, which already agrees, but this keeps the one source
    // of truth).
    this.inventory.baseCapacity = carryCapacity(
      effectiveLevelWithWeight(skillLevel(this.character.skills, 'strength'), 'strength', this.weight.kg),
      this.character.effects.has('strong'),
      this.character.effects.has('weak'),
    );

    // Restore per-zone explored fog & paper-map notes if previously visited in this run
    try {
      const rawZone = sessionStorage.getItem(zoneStateKey(this.runSeed, this.currentZone));
      if (rawZone) {
        const parsed = JSON.parse(rawZone) as { explored?: string[]; notes?: MapNote[] };
        if (Array.isArray(parsed.explored)) this.exploredCells = new Set(parsed.explored);
        if (Array.isArray(parsed.notes)) {
          this.mapNotes = parsed.notes;
          this.mapNoteNextId = this.mapNotes.reduce((m, n) => Math.max(m, n.id), 0) + 1;
        }
      }
    } catch {
      /* ignore */
    }

    // Spawn near the return portal facing `fromZone` (nudged slightly inward so E isn't accidental)
    const entry = this.zonePortals.find((p) => p.to === tr.fromZone);
    if (entry) {
      const len = Math.hypot(entry.x, entry.y) || 1;
      const nx = entry.x - (entry.x / len) * 6;
      const ny = entry.y - (entry.y / len) * 6;
      const rp = nearestRoadPoint(this.map, nx, ny);
      this.player.x = rp.x;
      this.player.y = rp.y;
      const sp = worldToScreen(this.player.x, this.player.y, 0);
      this.cameras.main.centerOn(sp.x, sp.y);
      this.camTarget.x = sp.x;
      this.camTarget.y = sp.y;
    }
    this.showNotice(`Đã sang ${ZONES[this.currentZone].name} — ${ZONES[this.currentZone].blurb}`);
  }

  // --- GĐ37–GĐ40: Living Colony, Typhoon/Flood, 1972 Bunkers & Red Alert Siege ---
  private tickBigUpdateSystems(dt: number): void {
    if (this.gameOver) return;
    const { day, hour } = clockParts(this.clockMin);

    // 1) GĐ37: Perimeter defense traps + hourly NPC colony jobs
    if (this.colony.traps.length > 0) {
      const res = stepDefenseTraps(
        this.colony.traps,
        this.zombies.map((z) => ({ x: z.x, y: z.y, alive: z.state !== 'dying' })),
        dt,
      );
      for (const h of res.hits) {
        const zb = this.zombies[h.zIdx];
        if (!zb || zb.state === 'dying') continue;
        zb.hp -= h.dmg;
        if (zb.hp <= 0) this.killZombie(zb);
      }
      if (res.alarms.length > 0) {
        this.sfx.hit();
        this.showNotice('CẢNH BÁO! Dây chuông lon sữa Ông Thọ rung — zombie đang tiến sát Thành trì!');
      }
      if (res.brokenCount > 0) {
        this.colony.traps = this.colony.traps.filter((t) => t.hp > 0);
      }
    }
    const recruitedIds = this.npcs.filter((n) => n.recruited && n.hp > 0).map((n) => n.id);
    const inBase =
      this.colony.claimedBuilding !== null &&
      (this.currentBuilding === this.colony.claimedBuilding ||
        Math.hypot(this.player.x - this.colony.centerX, this.player.y - this.colony.centerY) <= this.colony.safeRadiusM);
    const hourly = tickColonyHourly(this.colony, recruitedIds, this.clockMin, inBase);
    if (hourly) {
      if (hourly.wateredPlots) {
        for (const p of this.plots.values()) p.water = Math.min(100, p.water + 40);
      }
      if (hourly.repairedBarricade && this.colony.claimedBuilding !== null) {
        const bs = this.barricadeOf(this.colony.claimedBuilding);
        if (bs.planks > 0) bs.plankHp = Math.min(60, bs.plankHp + 20);
      }
      if (hourly.healedPlayerHp > 0 && this.health < SURVIVAL.maxHealth) {
        this.health = Math.min(SURVIVAL.maxHealth, this.health + hourly.healedPlayerHp);
        this.showNotice(`Y tá Thành trì đã chăm sóc vết thương (+${hourly.healedPlayerHp} Máu)`);
      }
      if (hourly.guardCount > 0 && this.colony.claimedBuilding !== null) {
        for (const z of this.zombies) {
          if (z.state === 'dying') continue;
          if (Math.hypot(z.x - this.colony.centerX, z.y - this.colony.centerY) <= 16) {
            z.hp -= 28 * hourly.guardCount;
            if (z.hp <= 0) this.killZombie(z);
          }
        }
      }
    }

    // 2) GĐ38: Hanoi Typhoon & Urban Floods
    if (this.typhoon) {
      const ev = tickTyphoon(this.typhoon, day, hour, this.currentWeather(), dt, Math.random);
      if (ev.phaseChanged && ev.phaseChanged !== 'calm') {
        this.showNotice(
          ev.phaseChanged === 'landfall'
            ? 'CẢNH BÁO KHẨN: SIÊU BÃO BẮC BỘ ĐỔ BỘ HÀ NỘI! Phố trũng bắt đầu ngập sâu — tìm hầm B52 hoặc nhà kín!'
            : `Thời tiết Hà Nội: ${TYPHOON_PHASE_LABEL[ev.phaseChanged]}`,
        );
      }
      if (ev.thunder) {
        this.emitNoiseRadius(this.player.x, this.player.y, 45);
      }
    }

    // 3) GĐ40: Red Alert Siege Nights (Day 7, 14, 21...) & Toxic Gas Clouds
    const siegeNow = isSiegeNight(day, hour);
    if (siegeNow && !this.siege.active && this.siege.lastSiegeDayStarted !== day) {
      const num = siegeNumberForDay(day, hour);
      this.siege.active = true;
      this.siege.siegeNumber = num;
      this.siege.wavesRemaining = 3;
      this.siege.nextWaveSec = 4;
      this.siege.lastSiegeDayStarted = day;
      this.showNotice(`ĐÊM BÁO ĐỘNG ĐỎ #${num}! Còi tầm hú vang — bầy zombie đang công thành tới rạng sáng!`);
    } else if (!siegeNow && this.siege.active) {
      this.siege.active = false;
      this.siege.survivedCount++;
      this.showNotice(`BÌNH MINH! Bạn đã trụ vững qua Đêm Công Thành #${this.siege.siegeNumber}!`);
    }
    if (this.siege.active && this.siege.wavesRemaining > 0) {
      this.siege.nextWaveSec -= dt;
      if (this.siege.nextWaveSec <= 0) {
        this.siege.wavesRemaining--;
        this.siege.nextWaveSec = 45;
        const budget = siegeWaveBudget(this.siege.siegeNumber);
        const tgtX = this.colony.claimedBuilding !== null ? this.colony.centerX : this.player.x;
        const tgtY = this.colony.claimedBuilding !== null ? this.colony.centerY : this.player.y;
        const rng = mulberry32(((this.runSeed ^ (day * 997) ^ (this.siege.wavesRemaining * 37)) >>> 0));
        const aliveN = this.zombies.filter((z) => z.state !== 'dying').length;
        const spawnN = Math.min(budget.count, Math.max(0, this.popCap + 24 - aliveN));
        for (let i = 0; i < spawnN; i++) {
          const ang = (i / Math.max(1, spawnN)) * Math.PI * 2 + rng() * 0.4;
          const sx = tgtX + Math.cos(ang) * (54 + rng() * 14);
          const sy = tgtY + Math.sin(ang) * (54 + rng() * 14);
          if (this.isBlocked(sx, sy) || this.insideBuilding(sx, sy) >= 0) continue;
          const zb = this.makeZombie(sx, sy, -1, rng, true);
          if (i < budget.specials.length) {
            const spK = budget.specials[i];
            const spDef = SPECIAL_INFECTED_DEFS[spK];
            zb.hp = Math.round(zb.maxHp * spDef.hpMult);
            zb.maxHp = zb.hp;
            zb.shirt = spDef.tint;
            this.zombieSpecials.set(zb, spK);
          }
          this.startInvestigate(zb, tgtX, tgtY);
          this.zombies.push(zb);
        }
        this.showNotice(`Đợt công thành mới (${spawnN} xác sống) đang áp sát!`);
      }
    }
    if (this.siege.coughTimerSec > 0) this.siege.coughTimerSec = Math.max(0, this.siege.coughTimerSec - dt);
    if (this.siege.gasClouds.length > 0) {
      const gRes = tickGasClouds(this.siege.gasClouds, this.player.x, this.player.y, dt);
      if (gRes.inhaled) {
        if (this.siege.coughTimerSec <= 0.1) {
          this.emitNoiseRadius(this.player.x, this.player.y, 18);
          this.showNotice('Hít phải khí khử trùng độc hại — ho sặc sụa và cay mắt!');
        }
        this.siege.coughTimerSec = 5;
        this.panic = Math.min(100, this.panic + dt * 14);
      }
    }
  }

  private interactWartimeBunker(bunkerId: number): void {
    const bk = this.bunkers.find((b) => b.id === bunkerId);
    if (!bk) return;
    if (bk.kind === 'sewer_hatch') {
      const dest = linkedSewerExit(this.bunkers, bk);
      if (!dest) return;
      this.player.x = dest.x;
      this.player.y = dest.y;
      const sp = worldToScreen(dest.x, dest.y, 0);
      this.cameras.main.centerOn(sp.x, sp.y);
      this.camTarget.x = sp.x;
      this.camTarget.y = sp.y;
      this.clockMin += 12;
      this.fatigue = Math.max(0, this.fatigue - 6);
      this.showNotice(`Đã luồn cống ngầm thoát hiểm sang ${dest.name}!`);
      return;
    }
    if (bk.kind === 'biolab_vault') {
      if (bk.looted) {
        this.showNotice(`${bk.name} đã được lục sạch.`);
        return;
      }
      bk.looted = true;
      this.inventory.add(makeItem('knox_serum', this.clockMin));
      this.inventory.add(makeItem('rubber_boat', this.clockMin));
      this.inventory.add(makeItem('antibiotics', this.clockMin));
      this.showNotice(`Đã mở ${bk.name}! Nhận Huyết thanh Knox + Xuồng cao su vượt bão + Kháng sinh!`);
      return;
    }
    // b52_shelter: wartime concrete bunker shelters from typhoon/hordes, dries wetness, restores fatigue & calms panic
    this.clockMin += 60;
    this.wetness = 0;
    this.panic = Math.max(0, this.panic - 45);
    this.fatigue = Math.min(SURVIVAL.maxFatigue, this.fatigue + 25);
    this.showNotice(`Đã trú ẩn 1 giờ trong ${bk.name} (khô ráo, +25 thể lực, bình tĩnh lại).`);
  }

  private openColonyPanel(): void {
    if (this.colonyPanelOpen) return;
    this.closeAllOverlays();
    this.colonyPanelOpen = true;
    const w = this.scale.width;
    const h = this.scale.height;
    const pw = Math.min(500, w - 24);
    const ph = Math.min(340, h - 24);
    const px = Math.round((w - pw) * 0.5);
    const py = Math.round((h - ph) * 0.5);
    this.colonyPanelRect = { x: px, y: py, w: pw, h: ph };
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(1820);
    this.colonyPanel = c;
    c.add(this.add.rectangle(px, py, pw, ph, 0x191f1a, 0.96).setOrigin(0, 0).setStrokeStyle(2, 0x7eb888));
    c.add(
      this.add.text(px + 14, py + 12, 'THÀNH TRÌ HÀ NỘI & PHÒNG THỦ CĂN CỨ', {
        fontFamily: UI_FONT,
        fontSize: '16px',
        color: '#ffe082',
      }),
    );
    const closeBtn = this.add
      .text(px + pw - 14, py + 10, 'Đóng', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: '#7a3830',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0) // GĐ53: SF0 riêng cho con interactive (hit-test không kế thừa SF của container)
      .setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeColonyPanel());
    c.add(closeBtn);

    const statusStr =
      this.colony.claimedBuilding !== null
        ? `Căn cứ hiện tại: ${this.colony.name} (Vùng an toàn 28m · ${this.colony.traps.length} bẫy)`
        : 'Chưa có Thành trì — hãy đứng trong một ngôi nhà thật để cắm cờ chiếm căn cứ!';
    c.add(
      this.add.text(px + 14, py + 44, statusStr, {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#d8e8d8',
        wordWrap: { width: pw - 28 },
      }),
    );

    const claimBtn = this.add
      .text(px + 14, py + 86, this.currentBuilding >= 0 ? '★ Cắm cờ chiếm tòa nhà này làm Thành trì' : '★ (Hãy bước vào trong một tòa nhà để chiếm)', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: this.currentBuilding >= 0 ? '#162016' : '#aaaaaa',
        backgroundColor: this.currentBuilding >= 0 ? '#7effb2' : '#333333',
        padding: { x: 10, y: 6 },
      })
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0); // GĐ53: SF0 riêng cho con interactive
    claimBtn.on('pointerdown', () => {
      if (this.currentBuilding < 0) {
        this.showNotice('Hãy bước vào bên trong một ngôi nhà để tuyên bố Thành trì!');
        return;
      }
      const b = this.map.buildings[this.currentBuilding];
      const ctr = b ? polyCentroid(b.poly) : { x: this.player.x, y: this.player.y };
      claimBuildingAsSafehouse(this.colony, this.currentBuilding, ctr.x, ctr.y, `Thành trì ${ZONES[this.currentZone].name}`);
      this.showNotice(`Đã lập ${this.colony.name}! Zombie sẽ không tự hồi sinh trong bán kính 28m.`);
      this.closeColonyPanel();
    });
    c.add(claimBtn);

    const trapKinds: DefenseTrapKind[] = ['bamboo_spikes', 'barbed_wire', 'tin_alarm'];
    let ty = py + 132;
    for (const tk of trapKinds) {
      const def = DEFENSE_TRAP_DEFS[tk];
      const costText = def.cost.map(([id, n]) => `${n} ${ITEM_DEFS[id]?.name ?? id}`).join(' + ');
      const can = def.cost.every(([id, n]) => countOfDef(this.inventory, id) >= n);
      const btn = this.add
        .text(px + 14, ty, `Đặt ${def.name} (${costText})`, {
          fontFamily: UI_FONT,
          fontSize: '14px',
          color: can ? '#e8ffe8' : '#9a9a9a',
          backgroundColor: can ? '#2f5438' : '#2a2a2a',
          padding: { x: 10, y: 6 },
        })
        .setInteractive({ useHandCursor: true })
        .setScrollFactor(0); // GĐ53: SF0 riêng cho con interactive
      btn.on('pointerdown', () => {
        if (!def.cost.every(([id, n]) => countOfDef(this.inventory, id) >= n)) {
          this.showNotice(`Thiếu nguyên liệu đặt ${def.name} (cần ${costText})`);
          return;
        }
        for (const [id, n] of def.cost) removeDefs(this.inventory, id, n);
        placeDefenseTrap(this.colony, tk, this.player.x + this.faceDir.x * 1.4, this.player.y + this.faceDir.y * 1.4);
        this.showNotice(`Đã đặt ${def.name} bảo vệ vòng ngoài!`);
        this.closeColonyPanel();
      });
      c.add(btn);
      ty += 42;
    }

    const stormLine = `Bão: ${TYPHOON_PHASE_LABEL[this.typhoon?.phase ?? 'calm']} · Đêm Công Thành: Ngày 7, 14, 21 (21:00)`;
    c.add(
      this.add.text(px + 14, py + ph - 32, stormLine, {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#a8d4f0',
      }),
    );
    this.layoutDimOverlays();
  }

  private closeColonyPanel(): void {
    if (this.colonyPanel) {
      this.colonyPanel.destroy();
      this.colonyPanel = null;
    }
    this.colonyPanelRect = { x: 0, y: 0, w: 0, h: 0 };
    this.colonyPanelOpen = false;
  }

  private drawBigUpdateWorld(
    g: Phaser.GameObjects.Graphics,
    gTop: Phaser.GameObjects.Graphics,
    wMinX: number,
    wMaxX: number,
    wMinY: number,
    wMaxY: number,
  ): void {
    // 1) GĐ38: Shimmering urban floodwater basins when floodLevel > 0.05
    if (this.typhoon && this.typhoon.floodLevel > 0.05) {
      const fl = this.typhoon.floodLevel;
      for (const fz of this.typhoon.zones) {
        if (fz.x + fz.rx < wMinX || fz.x - fz.rx > wMaxX || fz.y + fz.ry < wMinY || fz.y - fz.ry > wMaxY) continue;
        const p = worldToScreen(fz.x, fz.y, 0);
        g.fillStyle(0x2d5e7a, Math.min(0.42, fl * 0.42));
        g.fillEllipse(Math.round(p.x), Math.round(p.y), Math.round(fz.rx * PX_PER_M * 1.4), Math.round(fz.ry * PX_PER_M * 0.72));
      }
    }

    // 2) GĐ37: Claimed Safehouse banner + perimeter defense traps
    if (this.colony.claimedBuilding !== null) {
      const cx = this.colony.centerX;
      const cy = this.colony.centerY;
      if (cx >= wMinX - 30 && cx <= wMaxX + 30 && cy >= wMinY - 30 && cy <= wMaxY + 30) {
        const sp = worldToScreen(cx, cy, 0.1);
        gTop.lineStyle(2, 0x52ff9a, 0.45);
        gTop.strokeEllipse(sp.x, sp.y, 120, 62);
      }
    }
    for (const tr of this.colony.traps) {
      if (tr.x < wMinX - 4 || tr.x > wMaxX + 4 || tr.y < wMinY - 4 || tr.y > wMaxY + 4) continue;
      const p = worldToScreen(tr.x, tr.y, 0);
      const sx = Math.round(p.x);
      const sy = Math.round(p.y);
      if (tr.kind === 'bamboo_spikes') {
        gTop.lineStyle(2, 0xb89648, 0.95);
        gTop.lineBetween(sx - 6, sy + 2, sx - 3, sy - 8);
        gTop.lineBetween(sx, sy + 3, sx, sy - 9);
        gTop.lineBetween(sx + 6, sy + 2, sx + 3, sy - 8);
      } else if (tr.kind === 'barbed_wire') {
        gTop.lineStyle(1.5, 0x9aa4b0, 0.95);
        gTop.strokeEllipse(sx - 4, sy - 2, 10, 7);
        gTop.strokeEllipse(sx + 4, sy - 2, 10, 7);
      } else {
        gTop.lineStyle(1.5, 0xe8d068, 0.95);
        gTop.lineBetween(sx - 10, sy - 4, sx + 10, sy - 4);
        gTop.fillStyle(0xd8e0e8, 1);
        gTop.fillRect(sx - 2, sy - 6, 4, 6);
      }
    }

    // 3) GĐ39: 1972 Wartime B52 Concrete Bunkers, Sewer Manholes & Bio-Lab Vault
    for (const bk of this.bunkers) {
      if (bk.x < wMinX - 8 || bk.x > wMaxX + 8 || bk.y < wMinY - 8 || bk.y > wMaxY + 8) continue;
      const p = worldToScreen(bk.x, bk.y, 0);
      const sx = Math.round(p.x);
      const sy = Math.round(p.y);
      if (bk.kind === 'b52_shelter') {
        g.fillStyle(0x6e6a60, 1);
        g.fillEllipse(sx, sy, 26, 14);
        g.fillStyle(0x282622, 1);
        g.fillEllipse(sx, sy, 14, 7);
        gTop.lineStyle(1.5, 0xe0cf88, 0.8);
        gTop.strokeEllipse(sx, sy, 28, 15);
      } else if (bk.kind === 'sewer_hatch') {
        g.fillStyle(0x3a4854, 1);
        g.fillEllipse(sx, sy, 20, 10);
        gTop.lineStyle(1.5, 0x72c8ff, 0.85);
        gTop.strokeEllipse(sx, sy, 22, 12);
      } else {
        const pulse = 0.6 + 0.35 * Math.sin(this.gfxClockSec * 4.5);
        gTop.fillStyle(bk.looted ? 0x555555 : 0xd83a3a, 0.9);
        gTop.fillRect(sx - 8, sy - 10, 16, 12);
        gTop.lineStyle(2, 0xff8a8a, pulse);
        gTop.strokeEllipse(sx, sy, 34, 18);
      }
    }

    // 4) GĐ40: Hazmat Bloater toxic clouds
    for (const gc of this.siege.gasClouds) {
      if (gc.x < wMinX - 8 || gc.x > wMaxX + 8 || gc.y < wMinY - 8 || gc.y > wMaxY + 8) continue;
      const p = worldToScreen(gc.x, gc.y, 0.2);
      const rad = gc.r * PX_PER_M;
      gTop.fillStyle(0x9ec832, Math.min(0.36, (gc.leftSec / 12) * 0.42));
      gTop.fillEllipse(Math.round(p.x), Math.round(p.y), Math.round(rad * 1.9), Math.round(rad * 1.0));
    }
  }

  private openNpcDialog(npc: NpcState): void {
    this.closeAllOverlays();
    this.npcDialogOpen = true;
    const w = this.scale.width;
    const h = this.scale.height;
    const pw = Math.min(480, w - 24);
    const ph = Math.min(310, h - 24);
    const px = Math.round((w - pw) * 0.5);
    const py = Math.round((h - ph) * 0.5);
    this.npcDialogRect = { x: px, y: py, w: pw, h: ph };
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(1810);
    this.npcDialogPanel = c;
    c.add(this.add.rectangle(px, py, pw, ph, 0x1b201c, 0.96).setOrigin(0, 0).setStrokeStyle(2, 0x82a488));
    c.add(
      this.add.text(px + 14, py + 12, `${npc.name} (${NPC_ROLE_LABEL[npc.role]})`, {
        fontFamily: UI_FONT,
        fontSize: '16px',
        color: '#ffe082',
      }),
    );
    const closeBtn = this.add
      .text(px + pw - 14, py + 10, 'Đóng', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: '#7a3830',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0) // GĐ53: SF0 riêng cho con interactive (hit-test không kế thừa SF của container)
      .setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeNpcDialog());
    c.add(closeBtn);

    let ry = py + 48;
    for (const ofr of npc.offers) {
      const giveName = ITEM_DEFS[ofr.giveId]?.name ?? ofr.giveId;
      const wantName = ITEM_DEFS[ofr.wantId]?.name ?? ofr.wantId;
      const have = countOfDef(this.inventory, ofr.wantId);
      const can = have >= ofr.wantQty;
      const row = this.add
        .text(px + 14, ry, `Đổi ${ofr.wantQty} ${wantName} → ${ofr.giveQty} ${giveName} (có ${have})`, {
          fontFamily: UI_FONT,
          fontSize: '14px',
          color: can ? '#d8f8d8' : '#9a9a9a',
          backgroundColor: can ? '#2f5238' : '#2a2a2a',
          padding: { x: 8, y: 6 },
        })
        .setInteractive({ useHandCursor: true })
        .setScrollFactor(0); // GĐ53: SF0 riêng cho con interactive
      row.on('pointerdown', () => {
        if (countOfDef(this.inventory, ofr.wantId) < ofr.wantQty) {
          this.showNotice(`Cần ${ofr.wantQty} ${wantName} để đổi!`);
          return;
        }
        for (let k = 0; k < ofr.wantQty; k++) {
          const it = this.inventory.items.find((x) => x.defId === ofr.wantId);
          if (it) this.inventory.removeItem(it);
        }
        for (let k = 0; k < ofr.giveQty; k++) {
          this.inventory.add(makeItem(ofr.giveId, this.clockMin));
        }
        this.showNotice(`Đã đổi lấy ${ofr.giveQty} ${giveName}!`);
        this.closeNpcDialog();
        this.openNpcDialog(npc);
      });
      c.add(row);
      ry += 38;
    }

    // Recruit / Guard toggle button
    const recBtn = this.add
      .text(px + 14, ry + 8, npc.recruited ? 'Cho đứng canh tại đây' : 'Chiêu mộ đi cùng (Hỗ trợ đánh)', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: '#3a5a7a',
        padding: { x: 10, y: 6 },
      })
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0); // GĐ53: SF0 riêng cho con interactive
    recBtn.on('pointerdown', () => {
      if (npc.recruited) {
        npc.recruited = false;
        npc.ai = 'guard';
        this.showNotice(`${npc.name} sẽ đứng canh khu vực này.`);
      } else {
        npc.recruited = true;
        npc.ai = 'follow';
        this.showNotice(`${npc.name} đã gia nhập nhóm của bạn!`);
      }
      this.closeNpcDialog();
      this.openNpcDialog(npc);
    });
    c.add(recBtn);
    if (npc.recruited) {
      const curJob = getNpcJob(this.colony, npc.id);
      const jobBtn = this.add
        .text(px + 250, ry + 8, `Việc: ${COLONY_JOB_LABEL[curJob]} ▸`, {
          fontFamily: UI_FONT,
          fontSize: '14px',
          color: '#ffe082',
          backgroundColor: '#3c543e',
          padding: { x: 8, y: 6 },
        })
        .setInteractive({ useHandCursor: true })
        .setScrollFactor(0); // GĐ53: SF0 riêng cho con interactive
      jobBtn.on('pointerdown', () => {
        const nextJ = assignNpcJob(this.colony, npc.id, nextColonyJob(curJob));
        npc.ai = nextJ === 'follow' ? 'follow' : 'guard';
        this.showNotice(`Đã phân công ${npc.name}: ${COLONY_JOB_LABEL[nextJ]}`);
        this.closeNpcDialog();
        this.openNpcDialog(npc);
      });
      c.add(jobBtn);
    }

    // Ask intel (advances Extraction Stage 1 or reveals Safehouse!)
    const intelBtn = this.add
      .text(px + 14, ry + 48, 'Hỏi tin tức sơ tán / Nhà trú ẩn', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#ffe082',
        backgroundColor: '#4e482c',
        padding: { x: 10, y: 6 },
      })
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0); // GĐ53: SF0 riêng cho con interactive
    intelBtn.on('pointerdown', () => {
      if (!npc.sharedIntel) {
        npc.sharedIntel = true;
        const adv = addExtractionIntel(this.extraction);
        this.showNotice(
          adv
            ? `${npc.name}: "Tần số sơ tán đã đủ! Tới ${this.extraction.radioName} sửa đài gọi trực thăng!"`
            : `${npc.name}: "Tôi nghe có tần số cứu hộ quân sự! (${extractionObjectiveText(this.extraction)})"`,
        );
      } else {
        this.showNotice(`${npc.name}: "${extractionObjectiveText(this.extraction)}"`);
      }
      this.closeNpcDialog();
    });
    c.add(intelBtn);
    this.layoutDimOverlays();
  }

  private closeNpcDialog(): void {
    if (this.npcDialogPanel) {
      this.npcDialogPanel.destroy();
      this.npcDialogPanel = null;
    }
    this.npcDialogRect = { x: 0, y: 0, w: 0, h: 0 };
    this.npcDialogOpen = false;
  }

  private interactRadioStation(): void {
    const ex = this.extraction;
    if (!ex) return;
    if (ex.stage === 'repair_radio') {
      const rp = countOfDef(this.inventory, 'radio_parts');
      const wr = countOfDef(this.inventory, 'wire');
      const bt = countOfDef(this.inventory, 'battery');
      if (rp < RADIO_REPAIR_PARTS.radio_parts || wr < RADIO_REPAIR_PARTS.wire || bt < RADIO_REPAIR_PARTS.battery) {
        this.showNotice(
          `Cần ${RADIO_REPAIR_PARTS.radio_parts} linh kiện radio (có ${rp}), ${RADIO_REPAIR_PARTS.wire} dây điện (có ${wr}), ${RADIO_REPAIR_PARTS.battery} pin (có ${bt})`,
        );
        return;
      }
      const consume = (id: string, n: number): void => {
        for (let i = 0; i < n; i++) {
          const it = this.inventory.items.find((x) => x.defId === id);
          if (it) this.inventory.removeItem(it);
        }
      };
      consume('radio_parts', RADIO_REPAIR_PARTS.radio_parts);
      consume('wire', RADIO_REPAIR_PARTS.wire);
      consume('battery', RADIO_REPAIR_PARTS.battery);
      ex.stage = 'call_heli';
      this.showNotice(`Đã sửa xong đài phát thanh! Nhấn E lần nữa để phát tín hiệu gọi trực thăng cứu hộ!`);
    } else if (ex.stage === 'call_heli') {
      ex.stage = 'defend_lz';
      ex.countdownSec = 180;
      this.emitNoiseRadius(ex.lzX, ex.lzY, 160);
      this.showNotice(`ĐÃ GỌI TRỰC THĂNG! Chạy ngay tới ${ex.lzName} và cố thủ 3 phút!`);
    }
  }

  private tickExtraction(dt: number): void {
    const ex = this.extraction;
    if (!ex || ex.stage !== 'defend_lz' || this.gameOver || this.victoryOpen) return;
    ex.countdownSec = Math.max(0, ex.countdownSec - dt);
    ex.hordeWaveTick += dt;
    if (ex.hordeWaveTick >= 20) {
      ex.hordeWaveTick = 0;
      this.emitNoiseRadius(ex.lzX, ex.lzY, 140);
    }
    const distLz = Math.hypot(this.player.x - ex.lzX, this.player.y - ex.lzY);
    if (ex.countdownSec <= 0 && distLz <= 18) {
      ex.stage = 'escaped';
      this.showVictoryScreen();
    }
  }

  private showVictoryScreen(): void {
    this.closeAllOverlays();
    this.victoryOpen = true;
    const { day } = clockParts(this.clockMin);
    const rank = victoryRank(day, this.kills);
    const w = this.scale.width;
    const h = this.scale.height;
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(1950);
    this.victoryPanel = c;
    c.add(this.add.rectangle(0, 0, w, h, 0x0a140e, 0.85).setOrigin(0, 0));
    c.add(
      this.add.text(w / 2, h / 2 - 80, 'ĐÃ THOÁT KHỎI HÀ NỘI!', {
        fontFamily: UI_FONT,
        fontSize: '30px',
        color: '#ffe082',
      }).setOrigin(0.5),
    );
    c.add(
      this.add.text(
        w / 2,
        h / 2 - 24,
        `Xếp hạng: ${rank}  ·  Sống sót: ${day} ngày  ·  Hạ gục: ${this.kills} xác sống`,
        { fontFamily: UI_FONT, fontSize: '18px', color: '#e8f4e8' },
      ).setOrigin(0.5),
    );
    const contBtn = this.add
      .text(w / 2, h / 2 + 34, 'Chơi tiếp Sandbox', {
        fontFamily: UI_FONT,
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#3a6a4a',
        padding: { x: 16, y: 8 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0) // GĐ53: SF0 riêng cho con interactive (hit-test không kế thừa SF của container)
      .setInteractive({ useHandCursor: true });
    contBtn.on('pointerdown', () => {
      this.victoryOpen = false;
      this.victoryPanel?.destroy();
      this.victoryPanel = null;
    });
    c.add(contBtn);
    const menuBtn = this.add
      .text(w / 2, h / 2 + 86, 'Lưu & Về Menu', {
        fontFamily: UI_FONT,
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#4a6a8a',
        padding: { x: 16, y: 8 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0) // GĐ53: SF0 riêng cho con interactive
      .setInteractive({ useHandCursor: true });
    menuBtn.on('pointerdown', () => this.quitToMenu());
    c.add(menuBtn);
    this.layoutDimOverlays();
  }

  /** GĐ30: Trigger periodic Hanoi 1993 street meta events & unlock survival milestones. */
  private tickMetaEventsAndMilestones(): void {
    if (this.gameOver || this.paused) return;
    const { day } = clockParts(this.clockMin);
    const slot = Math.floor(this.clockMin / 360);
    if (slot > this.lastMetaSlot && slot >= 1) {
      this.lastMetaSlot = slot;
      const ev = rollMetaEvent(this.runSeed, day, slot);
      this.emitNoiseRadius(this.player.x + ev.offsetX, this.player.y + ev.offsetY, ev.noiseM);
      if (!this.sleeping) this.showNotice(ev.headline);
    }
    let barricadedCount = 0;
    for (const bs of this.barricades.values()) if (bs.planks > 0 || bs.metal > 0) barricadedCount++;
    for (const ws of this.windowStates.values()) if (ws.planks > 0) barricadedCount++;
    const done = evaluateMilestones({
      kills: this.kills,
      day,
      rodeBike: this.hasRiddenBike || this.ridingBike !== null,
      revealedSafehouse: this.safehouses.some((s) => s.revealed),
      barricadedCount,
      runningGenerator: this.generators.some((g) => g.on && g.fuel > 0),
    });
    for (const id of done) {
      if (this.unlockedMilestones.has(id)) continue;
      this.unlockedMilestones.add(id);
      const def = SURVIVAL_MILESTONES.find((m) => m.id === id);
      if (def) this.showNotice(`★ Hoàn thành cột mốc (${this.unlockedMilestones.size}/${SURVIVAL_MILESTONES.length}): ${def.title}`);
    }
  }

  /** GĐ27: Render authentic Hanoi 1993 streetscape props (benches, trà đá, market tarps, shrine gates, manholes, traffic lights). */
  private drawHanoiStreetProp(
    g: Phaser.GameObjects.Graphics,
    gTop: Phaser.GameObjects.Graphics,
    p: HanoiStreetProp,
  ): void {
    const base = worldToScreen(p.x, p.y, 0);
    const sx = Math.round(base.x);
    const sy = Math.round(base.y);
    if (p.kind === 'manhole') {
      g.fillStyle(0x2c3032, 0.85);
      g.fillEllipse(sx, sy, 10, 6);
      g.lineStyle(1, 0x52585c, 0.75);
      g.strokeEllipse(sx, sy, 10, 6);
    } else if (p.kind === 'bench') {
      g.fillStyle(0x101414, 0.28);
      g.fillEllipse(sx, sy + 2, 18, 7);
      g.fillStyle(0xc4c0b4, 1);
      g.fillRect(sx - 8, sy - 5, 16, 4);
      g.fillStyle(0x8e8a7e, 1);
      g.fillRect(sx - 6, sy - 1, 3, 3);
      g.fillRect(sx + 3, sy - 1, 3, 3);
    } else if (p.kind === 'tea_stall') {
      // Quán trà đá vỉa hè: low wooden table + green thermos + plastic stools
      g.fillStyle(0x6e4e32, 1);
      g.fillRect(sx - 6, sy - 4, 12, 6);
      g.fillStyle(0x2a7a4a, 1);
      g.fillRect(sx - 2, sy - 8, 3, 5); // phích Rạng Đông on table
      g.fillStyle(0x3272b8, 1);
      g.fillRect(sx - 11, sy - 1, 4, 3);
      g.fillStyle(0xc84638, 1);
      g.fillRect(sx + 7, sy - 1, 4, 3);
    } else if (p.kind === 'market_tarp') {
      // Sạp chợ có bạt che xanh/đỏ/lục trên 4 cọc
      const top = worldToScreen(p.x, p.y, 2.2);
      g.lineStyle(1, 0x5c4832, 0.9);
      g.lineBetween(sx - 12, sy, Math.round(top.x) - 12, Math.round(top.y));
      g.lineBetween(sx + 12, sy, Math.round(top.x) + 12, Math.round(top.y));
      gTop.fillStyle(p.color, 0.88);
      gTop.fillRect(Math.round(top.x) - 14, Math.round(top.y) - 6, 28, 12);
      gTop.lineStyle(1, 0x1e2226, 0.7);
      gTop.strokeRect(Math.round(top.x) - 14, Math.round(top.y) - 6, 28, 12);
    } else if (p.kind === 'traffic_light') {
      const top = worldToScreen(p.x, p.y, 3.6);
      gTop.lineStyle(2, 0x383e42, 1);
      gTop.lineBetween(sx, sy, Math.round(top.x), Math.round(top.y));
      gTop.fillStyle(0x222628, 1);
      gTop.fillRect(Math.round(top.x) - 3, Math.round(top.y) - 10, 6, 12);
      if (this.isPowerOnNow()) {
        const phase = Math.floor(this.gfxClockSec * 0.4) % 3;
        const col = phase === 0 ? 0xe84838 : phase === 1 ? 0xf0c040 : 0x48d868;
        gTop.fillStyle(col, 1);
        gTop.fillCircle(Math.round(top.x), Math.round(top.y) - 8 + phase * 3.5, 1.8);
      }
    } else if (p.kind === 'transformer') {
      g.fillStyle(0x5a645e, 1);
      g.fillRect(sx - 6, sy - 11, 12, 11);
      g.fillStyle(0xe8c438, 1);
      g.fillRect(sx - 2, sy - 7, 4, 4);
    } else if (p.kind === 'shrine_gate') {
      // Cổng Đình / Chùa Hà Nội mái ngói đỏ cong
      const top = worldToScreen(p.x, p.y, 2.8);
      const tx = Math.round(top.x);
      const ty = Math.round(top.y);
      g.fillStyle(0xc8a458, 1);
      g.fillRect(sx - 13, ty, 4, sy - ty);
      g.fillRect(sx + 9, ty, 4, sy - ty);
      gTop.fillStyle(0x9e2e22, 1);
      gTop.fillRect(tx - 17, ty - 7, 34, 8);
      gTop.fillStyle(0xd8b454, 1);
      gTop.fillRect(tx - 10, ty - 10, 20, 4);
    }
  }

  /** GĐ26: Rebuild Zomboid-style Moodles (right rail below stats) & desktop quick hotbar when state changes. */
  private updateMoodlesAndHotbar(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const hideAll = this.portraitMode || this.gameOver || this.anyPanelOpen();
    const bleeding = this.medical.wounds.some((w) => !w.bandaged && w.type !== 'fracture');
    const moodles = computeMoodles({
      hunger: this.hunger,
      thirst: this.thirst,
      fatigue: this.fatigue,
      panic: this.panic,
      pain: this.medical.pain,
      bleeding,
      wetness: this.wetness,
      bodyTemp: this.bodyTemp,
      loadRatio: this.inventory.capacity > 0 ? this.inventory.weight / this.inventory.capacity : 0,
      boredom: this.mood.boredom,
      unhappiness: this.mood.unhappiness,
      stress: this.mood.stress,
      discomfort: this.mood.discomfort,
    });
    const showMoodles = !hideAll && (!this.touchControlsOn || H >= 520) && moodles.length > 0;
    const showHotbar = !hideAll && !this.touchControlsOn && W >= 960;

    const w = this.equippedWeapon;
    const wLabel = w && !isBroken(w) ? itemDef(w).name.slice(0, 11) : 'Tay không';
    const wIcon = w && !isBroken(w) ? itemIconSpec(w.defId, itemDef(w).kind).badge : '✊';
    const foodCount = this.inventory.countOf('food');
    const drinkCount = this.inventory.countOf('drink');
    const sig = `${W}x${H}|${showMoodles}|${showHotbar}|${moodles.map((m) => `${m.id}${m.severity}`).join(',')}|${wLabel}|${foodCount}|${drinkCount}|${this.mapNotes.length}`;
    if (sig === this.lastMoodleHotbarSig) return;
    this.lastMoodleHotbarSig = sig;

    if (this.moodleContainer) {
      this.moodleContainer.destroy();
      this.moodleContainer = null;
    }
    if (showMoodles) {
      const mc = this.add.container(0, 0).setScrollFactor(0).setDepth(1040);
      this.moodleContainer = mc;
      const startY = Math.max(222, this.uiStatsRect.y + this.uiStatsRect.h + 10);
      const rightX = W - 12;
      moodles.forEach((m, idx) => {
        const y = startY + idx * 32;
        if (y + 28 > H - 70) return;
        const badgeW = 128;
        mc.add(
          this.add
            .rectangle(rightX - badgeW, y, badgeW, 26, m.bgColor, 0.92)
            .setOrigin(0, 0)
            .setStrokeStyle(1.5, m.borderColor),
        );
        mc.add(
          this.add.text(rightX - badgeW + 6, y + 4, `${m.icon} ${m.label}`, {
            fontFamily: UI_FONT,
            fontSize: '14px',
            color: '#f4f0e4',
          }),
        );
      });
    }

    if (this.hotbarContainer) {
      this.hotbarContainer.destroy();
      this.hotbarContainer = null;
    }
    if (showHotbar) {
      const hc = this.add.container(0, 0).setScrollFactor(0).setDepth(1040);
      this.hotbarContainer = hc;
      const slots = [
        { key: 'Q', label: `${wIcon} ${wLabel}`, onClick: () => { if (this.invOpen) this.closeInventory(); else this.openInventory(); } },
        { key: '1', label: `🍖 Ăn (${foodCount})`, onClick: () => this.quickUse('food') },
        { key: '2', label: `💧 Nước (${drinkCount})`, onClick: () => this.quickUse('drink') },
        { key: 'P', label: `🗺 Bản đồ (${this.mapNotes.length})`, onClick: () => this.openWorldMap() },
      ];
      const slotW = 148;
      const gap = 8;
      const totalW = slots.length * slotW + (slots.length - 1) * gap;
      const x0 = Math.round((W - totalW) * 0.5);
      const y0 = H - 68;
      slots.forEach((sl, i) => {
        const sx = x0 + i * (slotW + gap);
        const bg = this.add
          .rectangle(sx, y0, slotW, 28, 0x181c18, 0.88)
          .setOrigin(0, 0)
          .setStrokeStyle(1, 0x5c685c)
          .setScrollFactor(0) // GĐ53: SF0 riêng cho con interactive (hit-test không kế thừa SF của container)
          .setInteractive({ useHandCursor: true });
        bg.on('pointerdown', sl.onClick);
        hc.add(bg);
        hc.add(
          this.add.text(sx + 6, y0 + 5, `[${sl.key}] ${sl.label}`, {
            fontFamily: UI_FONT,
            fontSize: '14px',
            color: '#e8e4d8',
          }),
        );
      });
    }
    this.layoutDimOverlays();
  }

  /** GĐ25: Spawn subtle ambient embers/smoke & render all active VFX particles. */
  private tickAndDrawVfx(gTop: Phaser.GameObjects.Graphics, dt: number): void {
    const cap = this.gfxPreset.particlesMax;
    if (cap > 0) {
      for (const cf of this.campfires) {
        if (cf.lit && cf.fuelMin > 0 && Math.random() < dt * 4.5) {
          spawnAmbientParticle(this.vfxParticles, 'ember', cf.x, cf.y, cap);
        }
      }
      for (const fp of this.firePools) {
        if (Math.random() < dt * 6) spawnAmbientParticle(this.vfxParticles, 'ember', fp.x, fp.y, cap);
      }
      if (this.ridingBike && this.ridingBike.type !== 'bicycle' && Math.abs(this.ridingBike.speed) > 1 && Math.random() < dt * 7) {
        spawnAmbientParticle(
          this.vfxParticles,
          'smoke',
          this.ridingBike.x - Math.cos(this.ridingBike.angle) * 0.9,
          this.ridingBike.y - Math.sin(this.ridingBike.angle) * 0.9,
          cap,
        );
      }
      if (this.driving && this.driving.started && Math.random() < dt * 5) {
        spawnAmbientParticle(
          this.vfxParticles,
          'smoke',
          this.driving.x - Math.cos(this.driving.angle) * 2.1,
          this.driving.y - Math.sin(this.driving.angle) * 2.1,
          cap,
        );
      }
    }
    tickVfxParticles(this.vfxParticles, dt);
    for (const p of this.vfxParticles) {
      const sp = worldToScreen(p.x, p.y, p.z);
      const a = Math.max(0.08, 1 - p.life / p.maxLife);
      gTop.fillStyle(p.color, p.kind === 'smoke' ? a * 0.45 : a);
      if (p.kind === 'smoke') {
        const r = p.size * (1 + (p.life / p.maxLife) * 1.4);
        gTop.fillCircle(Math.round(sp.x), Math.round(sp.y), r);
      } else {
        gTop.fillRect(Math.round(sp.x - p.size * 0.5), Math.round(sp.y - p.size * 0.5), Math.round(p.size), Math.round(p.size));
      }
    }
  }

  /** GĐ23: Bake a 64x64 procedural pixel-grain texture once for subtle ground depth. */
  private initGroundGrainTexture(): void {
    if (!this.textures.exists('gfx_ground_grain')) {
      const sz = SURFACE_TILE_SIZE;
      const tex = this.textures.createCanvas('gfx_ground_grain', sz, sz);
      if (tex) {
        const ctx = tex.getContext();
        const img = ctx.createImageData(sz, sz);
        for (let y = 0; y < sz; y++) {
          for (let x = 0; x < sz; x++) {
            const d = tilePixelDelta('asphalt', x, y);
            const v = Math.max(0, Math.min(255, Math.round(128 + d * 48)));
            const idx = (y * sz + x) * 4;
            img.data[idx] = v;
            img.data[idx + 1] = v;
            img.data[idx + 2] = v;
            img.data[idx + 3] = 28;
          }
        }
        ctx.putImageData(img, 0, 0);
        tex.refresh();
      }
    }
    this.groundGrainTile = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, 'gfx_ground_grain')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(0.05)
      .setBlendMode(Phaser.BlendModes.OVERLAY)
      .setVisible(this.gfxSettings.quality !== 'low');
  }

  /** GĐ22: Create procedural radial glow & vignette canvas textures + half-res MULTIPLY lightmap. */
  private initLightingOverlays(): void {
    if (!this.textures.exists('gfx_light_radial')) {
      const sz = 128;
      const tex = this.textures.createCanvas('gfx_light_radial', sz, sz);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createRadialGradient(sz / 2, sz / 2, 2, sz / 2, sz / 2, sz / 2);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.45, 'rgba(255,255,255,0.62)');
        grad.addColorStop(0.8, 'rgba(255,255,255,0.16)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, sz, sz);
        tex.refresh();
      }
    }
    if (!this.textures.exists('gfx_vignette')) {
      const sz = 256;
      const tex = this.textures.createCanvas('gfx_vignette', sz, sz);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createRadialGradient(sz / 2, sz / 2, sz * 0.28, sz / 2, sz / 2, sz * 0.72);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.68, 'rgba(6,8,14,0.22)');
        grad.addColorStop(1, 'rgba(4,6,10,0.88)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, sz, sz);
        tex.refresh();
      }
    }
    if (!this.textures.exists('gfx_vignette_red')) {
      const sz = 256;
      const tex = this.textures.createCanvas('gfx_vignette_red', sz, sz);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createRadialGradient(sz / 2, sz / 2, sz * 0.3, sz / 2, sz / 2, sz * 0.72);
        grad.addColorStop(0, 'rgba(180,0,0,0)');
        grad.addColorStop(0.7, 'rgba(160,10,10,0.25)');
        grad.addColorStop(1, 'rgba(150,0,0,0.92)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, sz, sz);
        tex.refresh();
      }
    }
    this.lightmapScale = this.gfxPreset.lightmapScale;
    // Mobile / HiDPI (DPR > 1): display.ts keeps renderer.width/height in CSS px
    // while scaling the default framebuffer by DPR. Binding an offscreen WebGL
    // RenderTexture framebuffer on DPR > 1 phones resets gl.viewport/scissor to
    // CSS size and breaks layout! So on DPR > 1 or touch devices we use a
    // zero-framebuffer MULTIPLY atmosphere rectangle + soft additive light pools.
    const canUseRt =
      this.gfxPreset.lightmap &&
      !this.hasTouchDevice() &&
      getEffectiveDpr(typeof window !== 'undefined' ? window : undefined) <= 1;
    if (canUseRt) {
      const rtW = Math.max(64, Math.ceil(this.scale.width * this.lightmapScale));
      const rtH = Math.max(64, Math.ceil(this.scale.height * this.lightmapScale));
      this.lightmapRt = this.add
        .renderTexture(0, 0, rtW, rtH)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(505)
        .setBlendMode(Phaser.BlendModes.MULTIPLY)
        .setVisible(true);
      this.atmosphereRect = null;
    } else {
      this.lightmapRt = null;
      this.atmosphereRect = this.add
        .rectangle(0, 0, this.scale.width, this.scale.height, 0xffffff)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(505)
        .setBlendMode(Phaser.BlendModes.MULTIPLY)
        .setVisible(this.gfxPreset.lightmap);
    }
    this.lightStamp = this.make.image({ key: 'gfx_light_radial', add: false }).setOrigin(0.5, 0.5);
    this.vignetteImg = this.add
      .image(0, 0, 'gfx_vignette')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(510)
      .setVisible(this.gfxPreset.vignette);
    this.dangerVignetteImg = this.add
      .image(0, 0, 'gfx_vignette_red')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(511)
      .setAlpha(0)
      .setVisible(this.gfxPreset.vignette);
  }

  /** GĐ22: Redraw the MULTIPLY lightmap & atmospheric/injury vignette each frame. */
  private renderLightmapAndVignette(
    hour: number,
    sunrise: number,
    sunset: number,
    lights: DynamicLight[],
  ): void {
    const rt = this.lightmapRt;
    const stamp = this.lightStamp;
    if (rt && stamp) {
      if (!this.gfxPreset.lightmap) {
        rt.setVisible(false);
      } else {
        rt.setVisible(true);
        const s = this.lightmapScale;
        const needW = Math.max(64, Math.ceil(this.scale.width * s));
        const needH = Math.max(64, Math.ceil(this.scale.height * s));
        if (rt.width !== needW || rt.height !== needH) rt.resize(needW, needH);

        const indoorUnpowered = this.currentBuilding >= 0 && !this.isBuildingPowered(this.currentBuilding);
        const atm = ambientAtmosphere(hour, this.currentWeather(), indoorUnpowered, sunrise, sunset);
        rt.fill(atm.hex, 1);

        if (atm.darkness > 0.04) {
          const cam = this.cameras.main;
          const z = cam.zoom || 1;
          const cx = this.scale.width * 0.5;
          const cy = this.scale.height * 0.5;
          const worldScreenToRt = (wx: number, wy: number): { rx: number; ry: number } => {
            const p = worldToScreen(wx, wy, 0.2);
            const sx = (p.x - cam.scrollX - cx) * z + cx;
            const sy = (p.y - cam.scrollY - cy) * z + cy;
            return { rx: sx * s, ry: sy * s };
          };
          for (let i = 0; i < lights.length; i++) {
            const l = lights[i];
            const flk = l.kind === 'campfire' || l.kind === 'torch' ? flickerFactor(this.gfxClockSec, i + 1) : 1;
            const ox = l.kind === 'flashlight' && l.dirX !== undefined ? l.x + l.dirX * l.radius * 0.32 : l.x;
            const oy = l.kind === 'flashlight' && l.dirY !== undefined ? l.y + l.dirY * l.radius * 0.32 : l.y;
            const { rx, ry } = worldScreenToRt(ox, oy);
            const radPx = l.radius * PX_PER_M * z * s * flk * 1.1;
            if (rx + radPx < 0 || rx - radPx > needW || ry + radPx < 0 || ry - radPx > needH) continue;
            stamp
              .setTint(l.color)
              .setAlpha(Math.min(1, l.intensity * 1.25))
              .setDisplaySize(radPx * 2.1, radPx * 1.45);
            rt.draw(stamp, rx, ry);
          }
        }
      }
    } else if (this.atmosphereRect) {
      if (!this.gfxPreset.lightmap) {
        this.atmosphereRect.setVisible(false);
      } else {
        const indoorUnpowered = this.currentBuilding >= 0 && !this.isBuildingPowered(this.currentBuilding);
        const atm = ambientAtmosphere(hour, this.currentWeather(), indoorUnpowered, sunrise, sunset);
        this.atmosphereRect.setVisible(true).setFillStyle(atm.hex, 1);
      }
    }

    if (this.vignetteImg && this.dangerVignetteImg) {
      if (!this.gfxPreset.vignette || this.portraitMode) {
        this.vignetteImg.setVisible(false);
        this.dangerVignetteImg.setVisible(false);
      } else {
        const bleeding = this.medical.wounds.some((w) => !w.bandaged && w.type !== 'fracture');
        const vig = vignetteParams(this.health / SURVIVAL.maxHealth, bleeding, this.panic);
        this.vignetteImg.setVisible(true).setAlpha(vig.darkAlpha);
        if (vig.dangerAlpha > 0.01) {
          const pulse = 0.72 + 0.28 * Math.sin(this.gfxClockSec * Math.PI * 2 * vig.pulseHz);
          this.dangerVignetteImg.setVisible(true).setAlpha(vig.dangerAlpha * pulse);
        } else {
          this.dangerVignetteImg.setVisible(false);
        }
      }
    }
  }

  // --- GĐ19: Hanoi 1993 two-wheeler riding & rendering -----------------------
  private mountBike(idx: number): void {
    const bk = this.bikes[idx];
    if (!bk) return;
    if (!bikeCanRide(bk, this.fatigue)) {
      this.showNotice(
        bk.type === 'bicycle'
          ? 'Quá mệt không đạp nổi xe đạp!'
          : bk.fuel <= 0
            ? `${BIKE_TYPES[bk.type].name} đã hết xăng!`
            : `${BIKE_TYPES[bk.type].name} đã hỏng!`,
      );
      return;
    }
    this.ridingBike = bk;
    this.hasRiddenBike = true;
    bk.started = true;
    this.player.x = bk.x;
    this.player.y = bk.y;
    this.showNotice(`Đang lái ${BIKE_TYPES[bk.type].name} (E xuống xe, W/S/A/D điều khiển)`);
  }

  private rideTwoWheeler(dt: number): void {
    const bk = this.ridingBike;
    if (!bk) return;
    if (this.keyJustDown('E') || !bikeCanRide(bk, this.fatigue)) {
      bk.speed = 0;
      if (bk.type !== 'bicycle') bk.started = false;
      this.ridingBike = null;
      this.showNotice(`Đã xuống ${BIKE_TYPES[bk.type].name}`);
      return;
    }
    const st = BIKE_TYPES[bk.type];
    const mv = this.moveVector();
    const up = mv.y < -0.25;
    const down = mv.y > 0.25;
    const steer = Math.abs(mv.x) > 0.15 ? mv.x : 0;

    const top = bikeTopSpeed(bk, this.fatigue);
    if (up) bk.speed = Math.min(top, bk.speed + st.accel * dt);
    else if (down) bk.speed = Math.max(-3.5, bk.speed - 11 * dt);
    else {
      const drag = 4.5 * dt;
      bk.speed = Math.abs(bk.speed) <= drag ? 0 : bk.speed - Math.sign(bk.speed) * drag;
    }

    this.player.moving = Math.abs(bk.speed) > 0.3;
    if (this.player.moving) {
      bk.angle += steer * 2.4 * dt * (bk.speed >= 0 ? 1 : -1);
      const dist = Math.abs(bk.speed * dt);
      const nx = bk.x + Math.cos(bk.angle) * bk.speed * dt;
      const ny = bk.y + Math.sin(bk.angle) * bk.speed * dt;
      const corners = bikeCorners({ x: nx, y: ny, angle: bk.angle, type: bk.type });
      const blocked = corners.some(([cx, cy]) => this.insideBuilding(cx, cy) >= 0 || insideAnyWater(this.map, cx, cy));
      if (!blocked) {
        // GĐ38: Deep monsoon floodwater stalls Cub 81 / Minsk exhaust (bicycle still rolls)
        const floodD = this.typhoon ? waterDepthAt(this.typhoon, nx, ny) : 0;
        if (bikeStallInFlood(bk.type, floodD)) {
          bk.speed = 0;
          bk.started = false;
          this.ridingBike = null;
          this.showNotice(`Nước ngập ${(floodD * 100).toFixed(0)}cm làm sặc bô ${BIKE_TYPES[bk.type].name}! Hãy dắt bộ hoặc dùng Xe đạp / Xuồng cao su.`);
          return;
        }
        bk.x = nx;
        bk.y = ny;
        this.player.x = nx;
        this.player.y = ny;
        this.faceDir = { x: Math.cos(bk.angle), y: Math.sin(bk.angle) };
        if (bk.type === 'bicycle') {
          this.fatigue = Math.max(0, this.fatigue - st.fatiguePerMin * dt * 0.4);
        } else {
          bk.fuel = Math.max(0, bk.fuel - bikeFuelForDistance(bk.type, dist));
        }
        const noise = bikeNoiseRadius(bk);
        if (noise > 0) this.emitNoiseRadius(bk.x, bk.y, noise);
      } else {
        const fall = checkTwoWheelFall(bk.speed, 'crash', () => Math.random());
        bk.body = Math.max(0, bk.body - Math.round(Math.abs(bk.speed) * 1.2));
        bk.speed = 0;
        if (fall.fell) {
          this.health = Math.max(1, this.health - fall.damage);
          if (fall.scratch) addWound(this.medical, 'scratch', 'legL', this.clockMin, () => 1);
          this.ridingBike = null;
          this.showNotice('Ngã xe vì tông tường! Trầy xước nhẹ.');
        }
      }
    }
  }

  /** GĐ19: Refuel a nearby Cub 81 / Minsk using a gasoline can from inventory (F or useItem). */
  private tryRefuelNearestBike(gasInst?: ItemInstance): boolean {
    let best: BikeState | null = null;
    let bestD = 2.6;
    for (const bk of this.bikes) {
      if (bk.type === 'bicycle') continue;
      const d = Math.hypot(bk.x - this.player.x, bk.y - this.player.y);
      if (d < bestD) {
        bestD = d;
        best = bk;
      }
    }
    if (!best) return false;
    const cap = BIKE_TYPES[best.type].fuelCap;
    if (best.fuel >= cap - 0.05) {
      if (gasInst) this.showNotice(`${BIKE_TYPES[best.type].name} đã đầy xăng rồi`);
      return Boolean(gasInst);
    }
    const can = gasInst ?? this.inventory.items.find((it) => it.defId === 'gasoline');
    if (!can) {
      this.showNotice(`Cần can xăng để đổ cho ${BIKE_TYPES[best.type].name}`);
      return true;
    }
    const added = Math.min(cap - best.fuel, 10);
    best.fuel = Math.min(cap, best.fuel + added);
    this.inventory.removeItem(can);
    this.showNotice(`Đã đổ ${added.toFixed(1)}L xăng vào ${BIKE_TYPES[best.type].name} (${best.fuel.toFixed(1)}/${cap}L)`);
    return true;
  }

  private drawBike(g: Phaser.GameObjects.Graphics, bk: BikeState): void {
    const corners = bikeCorners(bk);
    // Shadow
    g.fillStyle(0x101410, 0.45);
    g.fillPoints(corners.map(([x, y]) => worldToScreen(x, y, 0)), true);
    if (USE_PIXEL_SPRITES && this.textures.exists(BIKE_SHEET.key)) {
      const sp = this.acquireBikeSprite();
      const p = worldToScreen(bk.x, bk.y, 0);
      sp.setTexture(BIKE_SHEET.key, bikeSpriteFrame(bk.angle, bk.type));
      sp.setPosition(Math.round(p.x), Math.round(p.y));
      sp.setDepth(bk.x + bk.y <= this.player.x + this.player.y ? 0.75 : 2.05);
      sp.setVisible(true);
      return;
    }
    const pts = corners.map(([x, y]) => worldToScreen(x, y, 0.25));
    const topPts = corners.map(([x, y]) => worldToScreen(x, y, bk.type === 'bicycle' ? 0.85 : 0.95));
    // Frame / body
    g.fillStyle(bk.color, 1);
    g.fillPoints(topPts, true);
    g.lineStyle(1.5, 0x1a1a1a, 0.9);
    g.strokePoints(topPts, true);
    // Wheels at front & rear
    const fx = Math.cos(bk.angle) * (BIKE_TYPES[bk.type].length * 0.42);
    const fy = Math.sin(bk.angle) * (BIKE_TYPES[bk.type].length * 0.42);
    const wF = worldToScreen(bk.x + fx, bk.y + fy, 0.15);
    const wR = worldToScreen(bk.x - fx, bk.y - fy, 0.15);
    g.fillStyle(0x181818, 1);
    g.fillCircle(wF.x, wF.y, 4);
    g.fillCircle(wR.x, wR.y, 4);
    // Handlebars highlight
    const hb = worldToScreen(bk.x + fx * 0.75, bk.y + fy * 0.75, 1.0);
    g.lineStyle(1.5, 0xc8c8c8, 0.9);
    g.lineBetween(hb.x - 4, hb.y - 2, hb.x + 4, hb.y + 2);
    void pts;
  }

  // --- GĐ20: paper map panel & shared-world legacy restore -------------------
  private openWorldMap(): void {
    if (this.worldMapOpen) return;
    this.closeAllOverlays();
    this.worldMapOpen = true;
    const w = this.scale.width;
    const h = this.scale.height;
    const compact = w < 620 || h < 440;
    const pw = Math.min(680, w - (compact ? 20 : 40));
    const ph = Math.min(480, h - (compact ? 20 : 50));
    const px = Math.round((w - pw) * 0.5);
    const py = Math.round((h - ph) * 0.5);
    const mapRect = { x: px + 14, y: py + 74, w: pw - 28, h: ph - 114 };
    this.worldMapPanelRect = { x: px, y: py, w: pw, h: ph };

    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(1800);
    this.worldMapPanel = c;
    c.add(this.add.rectangle(px, py, pw, ph, 0x1e1b15, 0.96).setOrigin(0, 0).setStrokeStyle(2, 0x9c8e70));
    const zoneTitle =
      this.currentZone === 'hoang_cau'
        ? compact
          ? 'BẢN ĐỒ HOÀNG CẦU'
          : 'BẢN ĐỒ HOÀNG CẦU (1993)'
        : `BẢN ĐỒ ${ZONES[this.currentZone].name.toUpperCase()}`;
    c.add(
      this.add.text(px + 14, py + 12, zoneTitle, {
        fontFamily: UI_FONT,
        fontSize: '16px',
        color: '#e8dfc4',
      }),
    );
    const closeBtn = this.add
      .text(px + pw - 14, py + 10, 'Đóng (P)', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: '#5a3a32',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0);
    // GĐ53: NGUYÊN NHÂN THẬT nút Đóng bấm không ăn (chẩn đoán "mục
    // tiêu nhỏ" của GĐ49 là SAI — bấm đúng tâm nút cũng trượt):
    // scrollFactor KHÔNG kế thừa qua Container: container này SF0
    // nhưng con vẫn SF1 (mặc định) nên hit-test lệch đúng bằng camera
    // scroll, trong khi render nhân tạm 1x0=0 nên nút vẽ đúng chỗ.
    // Sửa: mọi con interactive đều .setScrollFactor(0). Hit area đệm
    // Rectangle(-12...) của GĐ49 giữ nguyên, không phải vấn đề.
    closeBtn.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-12, -12, closeBtn.width + 24, closeBtn.height + 24),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    closeBtn.on('pointerdown', () => this.closeWorldMap());
    c.add(closeBtn);

    // Icon picker bar so player can pick marker symbols cleanly
    const pickIcons: MapMarkerIcon[] = ['base', 'looted', 'danger', 'fuel', 'med'];
    let ix = px + 14;
    for (const ic of pickIcons) {
      const sel = this.worldMapIcon === ic;
      const lbl = compact ? MAP_MARKER_SYMBOL[ic] : `${MAP_MARKER_SYMBOL[ic]} ${MAP_MARKER_LABEL[ic]}`;
      const btn = this.add
        .text(ix, py + 42, lbl, {
          fontFamily: UI_FONT,
          fontSize: '14px',
          color: sel ? '#16140f' : '#d8d0be',
          backgroundColor: sel ? '#d8c27a' : '#2e291f',
          padding: { x: 6, y: 3 },
        })
        .setInteractive({ useHandCursor: true })
        .setScrollFactor(0); // GĐ53: con của container SF0 vẫn cần SF0 riêng (hit-test dùng SF của object)
      btn.on('pointerdown', () => {
        this.worldMapIcon = ic;
        this.closeWorldMap();
        this.openWorldMap();
      });
      c.add(btn);
      ix += btn.width + 6;
    }

    const mg = this.add.graphics();
    // Paper background + clipped real lakes/river + color-coded roads
    mg.fillStyle(0x2a251c, 1);
    mg.fillRect(mapRect.x, mapRect.y, mapRect.w, mapRect.h);
    mg.fillStyle(0x284e62, 0.88);
    const mapWaters = this.mapDetails ? this.mapDetails.clippedWater : this.map.water;
    for (const water of mapWaters) {
      const pts = water.poly.map(([wx, wy]) => {
        const pt = worldToMapPixel(wx, wy, this.mapBBox, mapRect);
        return new Phaser.Geom.Point(pt.px, pt.py);
      });
      mg.fillPoints(pts, true);
    }
    for (const road of this.map.roads) {
      if (road.type !== 'primary' && road.type !== 'secondary' && road.type !== 'tertiary' && road.type !== 'residential') continue;
      const major = road.type === 'primary' || road.type === 'secondary';
      mg.lineStyle(major ? 2 : 1, major ? 0xa49474 : 0x6e6654, major ? 0.85 : 0.55);
      for (let i = 0; i < road.pts.length - 1; i++) {
        const a = worldToMapPixel(road.pts[i][0], road.pts[i][1], this.mapBBox, mapRect);
        const b = worldToMapPixel(road.pts[i + 1][0], road.pts[i + 1][1], this.mapBBox, mapRect);
        if (
          a.px < mapRect.x || a.px > mapRect.x + mapRect.w || a.py < mapRect.y || a.py > mapRect.y + mapRect.h ||
          b.px < mapRect.x || b.px > mapRect.x + mapRect.w || b.py < mapRect.y || b.py > mapRect.y + mapRect.h
        ) continue;
        mg.lineBetween(a.px, a.py, b.px, b.py);
      }
    }
    // Player dot
    const pl = worldToMapPixel(this.player.x, this.player.y, this.mapBBox, mapRect);
    mg.fillStyle(0x52e078, 1);
    mg.fillCircle(pl.px, pl.py, 4);
    if (this.coopClient && this.coopClient.state === 'open') {
      mg.fillStyle(0x4dffda, 1);
      for (const peer of this.coopClient.others()) {
        const pp = worldToMapPixel(peer.x, peer.y, this.mapBBox, mapRect);
        mg.fillCircle(pp.px, pp.py, 3.5);
      }
    }
    c.add(mg);
    // GĐ35: Highway portal exit pins on the Paper Map
    for (const zp of this.zonePortals) {
      const pt = worldToMapPixel(zp.x, zp.y, this.mapBBox, mapRect);
      c.add(
        this.add
          .text(pt.px, pt.py, `⇥ ${ZONES[zp.to].name}`, {
            fontFamily: UI_FONT,
            fontSize: '14px',
            color: '#ffd268',
            backgroundColor: '#1a160d',
            padding: { x: 3, y: 1 },
          })
          .setOrigin(0.5),
      );
    }
    // GĐ37–GĐ39: Claimed Safehouse & 1972 Wartime Bunkers / Bio-Lab Vault pins on Paper Map
    if (this.colony.claimedBuilding !== null) {
      const cp = worldToMapPixel(this.colony.centerX, this.colony.centerY, this.mapBBox, mapRect);
      c.add(
        this.add
          .text(cp.px, cp.py, `★ ${this.colony.name}`, {
            fontFamily: UI_FONT,
            fontSize: '14px',
            color: '#7effb2',
            backgroundColor: '#142218',
            padding: { x: 3, y: 1 },
          })
          .setOrigin(0.5),
      );
    }
    for (const bk of this.bunkers) {
      const bp = worldToMapPixel(bk.x, bk.y, this.mapBBox, mapRect);
      const tag = bk.kind === 'biolab_vault' ? '✚ Dịch tễ' : bk.kind === 'sewer_hatch' ? '◎ Cống' : '▲ B52';
      c.add(
        this.add
          .text(bp.px, bp.py, tag, {
            fontFamily: UI_FONT,
            fontSize: '14px',
            color: bk.kind === 'biolab_vault' ? '#ff8a8a' : bk.kind === 'sewer_hatch' ? '#8ad8ff' : '#d8cfa8',
          })
          .setOrigin(0.5),
      );
    }

    // GĐ27: Real lake names, major street names & iconic Hoàng Cầu landmark pins on the Paper Map
    if (this.mapDetails) {
      for (const wl of this.mapDetails.waterLabels) {
        const pt = worldToMapPixel(wl.x, wl.y, this.mapBBox, mapRect);
        c.add(
          this.add.text(pt.px, pt.py, wl.name, {
            fontFamily: UI_FONT,
            fontSize: '14px',
            color: '#9ad4ec',
          }).setOrigin(0.5),
        );
      }
      for (const sl of this.mapDetails.streetLabels.slice(0, 8)) {
        const pt = worldToMapPixel(sl.x, sl.y, this.mapBBox, mapRect);
        c.add(
          this.add.text(pt.px, pt.py, sl.name, {
            fontFamily: UI_FONT,
            fontSize: '14px',
            color: '#cfc4a4',
          }).setOrigin(0.5),
        );
      }
      for (const lp of this.mapDetails.landmarkPins) {
        if (lp.category !== 'hospital' && lp.category !== 'police' && lp.category !== 'market' && lp.category !== 'worship' && lp.category !== 'cinema') continue;
        const pt = worldToMapPixel(lp.x, lp.y, this.mapBBox, mapRect);
        c.add(
          this.add.text(pt.px, pt.py, lp.icon, {
            fontFamily: UI_FONT,
            fontSize: '14px',
            color: lp.color,
          }).setOrigin(0.5),
        );
      }
    }

    // Draw notes + safehouse pins
    for (const note of this.mapNotes) {
      const pt = worldToMapPixel(note.x, note.y, this.mapBBox, mapRect);
      const col = `#${MAP_MARKER_COLOR[note.icon].toString(16).padStart(6, '0')}`;
      c.add(
        this.add.text(pt.px, pt.py, `${MAP_MARKER_SYMBOL[note.icon]} ${note.label}`, {
          fontFamily: UI_FONT,
          fontSize: '14px',
          color: col,
          backgroundColor: '#14120e',
          padding: { x: 2, y: 1 },
        }).setOrigin(0.5),
      );
    }

    const hit = this.add.rectangle(mapRect.x, mapRect.y, mapRect.w, mapRect.h, 0x000000, 0).setOrigin(0, 0).setScrollFactor(0).setInteractive({ useHandCursor: true }); // GĐ53: SF0 (xem ghi chú ở closeBtn)
    hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const worldPt = mapPixelToWorld(pointer.x, pointer.y, this.mapBBox, mapRect);
      if (pointer.rightButtonDown()) {
        const rm = removeNearestMapNote(this.mapNotes, worldPt.wx, worldPt.wy, 45, countOfDef(this.inventory, 'eraser') > 0);
        this.showNotice(rm.ok ? 'Đã tẩy ghi chú khỏi bản đồ' : rm.reason === 'no_eraser' ? 'Cần Cục tẩy để xóa ghi chú' : 'Không có ghi chú gần điểm bấm');
      } else {
        const res = addMapNote(
          this.mapNotes,
          this.mapNoteNextId++,
          worldPt.wx,
          worldPt.wy,
          this.worldMapIcon,
          '',
          countOfDef(this.inventory, 'pen') > 0,
        );
        this.showNotice(res.ok ? `Đã ghim ký hiệu lên bản đồ` : 'Cần Bút chì trong túi để đánh dấu bản đồ');
      }
      this.closeWorldMap();
      this.openWorldMap();
    });
    c.add(hit);

    c.add(
      this.add.text(
        px + 14,
        py + ph - 30,
        compact
          ? 'Chạm bản đồ: ghim (cần Bút chì) | Bấm Đóng để thoát'
          : 'Click trái: ghim (cần Bút chì) | Click phải: xóa (cần Cục tẩy) | P / Esc: đóng',
        {
          fontFamily: UI_FONT,
          fontSize: '14px',
          color: '#b8ae98',
        },
      ),
    );
    this.layoutDimOverlays();
  }

  private closeWorldMap(): void {
    if (this.worldMapPanel) {
      this.worldMapPanel.destroy();
      this.worldMapPanel = null;
    }
    this.worldMapPanelRect = { x: 0, y: 0, w: 0, h: 0 };
    this.worldMapOpen = false;
  }

  private applyLegacyWorld(leg: LegacyWorldState): void {
    this.clockMin = leg.clockMin;
    this.built = leg.built.map((b) => ({ x: b.x, y: b.y, kind: b.kind as BuildKind, loot: b.loot.map((it) => ({ ...it })), water: b.water }));
    this.cars = leg.cars.map((c) =>
      migrateCarRust(migrateCarWindow(migrateCarParts({ ...c, trunk: c.trunk.map((it) => ({ ...it })) }))),
    );
    this.bikes = leg.bikes.map((bk) => ({ ...bk, rack: bk.rack.map((it) => ({ ...it })) }));
    this.barricades = new Map(leg.barricades.map(([k, v]) => [Number(k), { ...v }] as [number, BarricadeState]));
    this.doorOpen = new Map(leg.doorOpen.map(([k, v]) => [Number(k), v] as [number, boolean]));
    this.windowStates = new Map(leg.windows.map((w) => [w.key, { ...w.state }]));
    this.sheetRopes = leg.sheetRopes.map((r) => ({ ...r }));
    this.plots = new Map(leg.plots);
    this.generators = leg.generators.map((g) => ({ ...g }));
    this.campfires = leg.campfires.map((c) => ({ ...c }));
    this.traps = leg.traps.map((t) => ({ ...t }));
    this.mapNotes = leg.mapNotes.map((n) => ({ ...n }));
    this.mapNoteNextId = this.mapNotes.reduce((m, n) => Math.max(m, n.id), 0) + 1;
    this.safehouses = leg.safehouses.map((s) => ({ ...s }));
    this.safehouseByBuilding = new Map(this.safehouses.map((s) => [s.bIdx, s]));
    this.exploredCells = new Set(leg.explored);
    this.legacyZombies = leg.legacyZombies.map((lz) => ({ ...lz, gear: lz.gear.map((it) => ({ ...it })) }));
    // Drop former player's carried gear at their death site so the new survivor can recover it
    for (const lz of this.legacyZombies) {
      for (const it of lz.gear) {
        this.groundItems.push({ x: lz.x, y: lz.y, item: { ...it } });
      }
    }
    this.showNotice(`Kế thừa thế giới cũ (Ngày ${clockParts(this.clockMin).day}) — đồ nhân vật cũ nằm tại nơi tử vong!`);
  }

  /** Small extruded box for a piece of furniture (top + 2 viewer-facing sides). */
  // --- GĐ9: vehicle rendering -----------------------------------------------
  /** A car as a rotated box: body colour top + darker sides, a dark
   * windshield, yellow headlights when the lights are on, and a body
   * that darkens as it takes damage (wrecked cars look scorched). */
  private drawCar(g: Phaser.GameObjects.Graphics, car: CarState): void {
    // GĐ24: isometric pixel-art car sprite (4 types x 8 directions) with Y-sort depth
    if (USE_WORLD_SPRITES && this.gfxPreset.worldSprites && this.textures.exists(CAR_SHEET.key)) {
      const p = worldToScreen(car.x, car.y, 0);
      const sp = this.acquireCarSprite();
      sp.setFrame(carSpriteFrame(car.angle, car.type))
        .setPosition(Math.round(p.x), Math.round(p.y))
        .setDepth(this.currentItemDepth)
        // GĐ83: sprite cars show rust as a progressive brown tint —
        // a Graphics patch would render UNDER the pooled sprite
        // (both world layers sit below it), so the tint carries it.
        .setTint(car.body <= 0 ? 0x3a3a3a : rustTintFor(car.color, car.rust ?? 0))
        .setAlpha(1)
        .setVisible(true);
      if (car.lights) this.drawHeadlights(g, car);
      return;
    }
    const t = CAR_TYPES[car.type];
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const px = -fy;
    const py = fx;
    const hl = t.length / 2;
    const hw = t.width / 2;
    const h = 1.1; // body height (m)
    // the four top corners, rotated with the car
    const corner = (a: number, b: number): { x: number; y: number } =>
      worldToScreen(car.x + fx * a + px * b, car.y + fy * a + py * b, h);
    const top = [corner(hl, hw), corner(hl, -hw), corner(-hl, -hw), corner(-hl, hw)];
    // +x side and +y side (the two faces the iso camera sees)
    const side = (a1: number, b1: number, a2: number, b2: number): void => {
      const p1 = worldToScreen(car.x + fx * a1 + px * b1, car.y + fy * a1 + py * b1, 0);
      const p2 = worldToScreen(car.x + fx * a2 + px * b2, car.y + fy * a2 + py * b2, 0);
      const p3 = worldToScreen(car.x + fx * a2 + px * b2, car.y + fy * a2 + py * b2, h);
      const p4 = worldToScreen(car.x + fx * a1 + px * b1, car.y + fy * a1 + py * b1, h);
      g.fillPoints([p1, p2, p3, p4], true);
    };
    // damage darkens the body (wrecked = scorched black)
    const dmg = car.body <= 0 ? 0.25 : 1 - (1 - car.body / 100) * 0.6;
    const shade = (c: number): number => {
      const r = Math.round(((c >> 16) & 0xff) * dmg);
      const gg = Math.round(((c >> 8) & 0xff) * dmg);
      const b = Math.round((c & 0xff) * dmg);
      return (r << 16) | (gg << 8) | b;
    };
    // top face in the body colour, then the two camera-facing sides
    g.fillStyle(shade(car.color), 1);
    g.fillPoints(top, true);
    // the two faces the iso camera sees: the edges whose outward normal
    // faces +x+y (the viewer side). A rotated box has 4 edge faces;
    // picking the two camera-facing ones keeps it solid from any angle.
    const faces: [number, number, number, number][] = [];
    if (fx + fy >= 0) faces.push([hl, -hw, hl, hw]); // front face (+forward)
    else faces.push([-hl, hw, -hl, -hw]); // rear face
    if (px + py >= 0) faces.push([-hl, hw, hl, hw]); // +side face
    else faces.push([hl, -hw, -hl, -hw]); // -side face
    g.fillStyle(shade(car.color) & 0x7f7f7f, 1);
    for (const [a1, b1, a2, b2] of faces) side(a1, b1, a2, b2);
    // windshield (dark strip near the front) + roof
    const ws = [corner(hl * 0.55, hw * 0.8), corner(hl * 0.55, -hw * 0.8), corner(hl * 0.15, -hw * 0.8), corner(hl * 0.15, hw * 0.8)];
    g.fillStyle(0x1a2530, 0.9);
    g.fillPoints(ws, true);
    // GĐ83: rust patches on the code-drawn car — dark-brown
    // ellipses at hash-fixed spots on the roof/hood, more of them
    // and darker the worse the rust (sprite cars get the tint above).
    const rustN = rustPatchCount(car.rust ?? 0);
    if (rustN > 0) {
      const spots = rustPatchSpots(car);
      g.fillStyle(RUST_COLOR, rustPatchAlpha(car.rust ?? 0));
      for (let i = 0; i < rustN; i++) {
        const s = spots[i];
        const p = worldToScreen(car.x + fx * s.a + px * s.b, car.y + fy * s.a + py * s.b, h + 0.05);
        g.fillEllipse(p.x, p.y, s.r * PX_PER_M * 2, s.r * PX_PER_M * 2 * 0.577);
      }
    }
    // headlights: two yellow dots at the front when the lights are on,
    // dark dots otherwise
    const hlCol = car.lights ? 0xffe9a8 : 0x333333;
    for (const s of [-0.6, 0.6]) {
      const p = worldToScreen(car.x + fx * (hl + 0.05) + px * (hw * s), car.y + fy * (hl + 0.05) + py * (hw * s), 0.5);
      g.fillStyle(hlCol, 1);
      g.fillCircle(Math.round(p.x), Math.round(p.y), 2.5);
    }
  }

  /** A gas-station pump: a small red box with a white top. */
  private drawPump(g: Phaser.GameObjects.Graphics, pump: { x: number; y: number; poiIdx: number; supply: number }): void {
    this.drawBox(g, pump.x, pump.y, 0.9, 0.9, 1.6, 0xd43a2a, 0x8a2418);
    const p = worldToScreen(pump.x, pump.y, 1.7);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(Math.round(p.x), Math.round(p.y), 2);
  }

  /** Headlight cone at night: a warm wedge from the front of the car,
   * 14m long, ±0.35 rad — drawn over the world, under the HUD. */
  private drawHeadlights(g: Phaser.GameObjects.Graphics, car: CarState): void {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const spread = 0.35;
    const len = 14;
    const left = worldToScreen(car.x + fx * len + -fy * len * Math.tan(spread), car.y + fy * len + fx * len * Math.tan(spread), 0);
    const right = worldToScreen(car.x + fx * len - -fy * len * Math.tan(spread), car.y + fy * len - fx * len * Math.tan(spread), 0);
    const tip = worldToScreen(car.x + fx * 1.5, car.y + fy * 1.5, 0);
    g.fillStyle(0xffe9a8, 0.14);
    g.fillPoints([tip, left, right], true);
  }

  private drawBox(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    w: number,
    h: number,
    height: number,
    topColor: number,
    sideColor: number,
    alpha = 1,
    z0 = 0,
    // fix-interior-orientation: world angle (radians) of the w-axis.
    // The footprint corners are rotated around the centre before
    // projecting — for rot = 0 this is bit-identical to the old
    // axis-aligned corners (cos 0 = 1, sin 0 = 0, and the visible
    // sides + shading below reduce to the old +x / +y faces).
    rot = 0,
  ): void {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    // footprint corners in world space, in order:
    // (-,-), (+,-), (+,+), (-,+) in (w, h) offsets
    const corner = (ox: number, oy: number): [number, number] => [
      cx + ox * c - oy * s,
      cy + ox * s + oy * c,
    ];
    const corners = [
      corner(-w / 2, -h / 2),
      corner(w / 2, -h / 2),
      corner(w / 2, h / 2),
      corner(-w / 2, h / 2),
    ];
    // top face
    g.fillStyle(topColor, alpha);
    g.fillPoints(
      corners.map(([x, y]) => worldToScreen(x, y, z0 + height)),
      true,
    );
    // Side faces: in this 2:1 iso view the viewer looks from the
    // south-east, so the visible sides are the two whose outward
    // normals point towards (1, 1) in world space. The side whose
    // normal is more east (+x) is drawn full-strength, the more
    // southern one at 0.85 — for rot = 0 that is exactly the old
    // +x (1.0) / +y (0.85) shading.
    const normals: [number, number][] = [
      [0, -1], // edge 0-1 (local -h side)
      [1, 0], // edge 1-2 (local +w side)
      [0, 1], // edge 2-3 (local +h side)
      [-1, 0], // edge 3-0 (local -w side)
    ];
    for (let e = 0; e < 4; e++) {
      const [nx, ny] = normals[e];
      // world normal of this side (local normal rotated by rot)
      const wnx = nx * c - ny * s;
      const wny = nx * s + ny * c;
      if (wnx + wny <= 0) continue; // faces away from the viewer
      const [ax, ay] = corners[e];
      const [bx, by] = corners[(e + 1) % 4];
      g.fillStyle(sideColor, (0.85 + 0.15 * wnx) * alpha);
      g.fillPoints(
        [
          worldToScreen(ax, ay, z0),
          worldToScreen(bx, by, z0),
          worldToScreen(bx, by, z0 + height),
          worldToScreen(ax, ay, z0 + height),
        ],
        true,
      );
    }
  }

  private drawFurniture(g: Phaser.GameObjects.Graphics, f: Furniture): void {
    const fr = furnitureAtlasFrame(f.kind);
    if (USE_ZOMBOID_ATLAS && this.gfxPreset.worldSprites && fr >= 0 && this.textures.exists(FURNITURE_SHEET.key)) {
      // fix-interior-orientation: the atlas frames are pre-rendered
      // 2:1 isometric art with ONE fixed orientation per kind — there
      // is no rotated variant, and rotating the sprite in screen
      // space would tilt the iso perspective (it would look worse
      // than unrotated). So atlas sprites stay unrotated by design;
      // the code-drawn fallback below IS rotated via drawBox, and
      // collision / loot / dismantle all use the rotated footprint.
      const p = worldToScreen(f.x, f.y, 0);
      const sp = this.acquireFurnSprite();
      sp.setFrame(fr)
        .setPosition(Math.round(p.x), Math.round(p.y))
        .setScale(FURNITURE_SHEET.scale)
        .setDepth(this.currentItemDepth)
        .setVisible(true);
      return;
    }
    const rot = f.rot ?? 0;
    switch (f.kind) {
      case 'bed':
        this.drawBox(g, f.x, f.y, f.w, f.h, 0.5, 0xd8d0c0, 0x6a4a3a, 1, 0, rot);
        break;
      case 'table':
        this.drawBox(g, f.x, f.y, f.w, f.h, 0.8, 0x8a6a4a, 0x5a3a2a, 1, 0, rot);
        break;
      case 'fridge':
        this.drawBox(g, f.x, f.y, f.w, f.h, 1.8, 0xd8e0e8, 0x9ab0c0, 1, 0, rot);
        break;
      case 'cupboard':
        this.drawBox(g, f.x, f.y, f.w, f.h, 1.6, 0x7a5a3a, 0x5a3a2a, 1, 0, rot);
        break;
      case 'wardrobe':
        this.drawBox(g, f.x, f.y, f.w, f.h, 2.0, 0x5a3a2a, 0x3a2418, 1, 0, rot);
        break;
      case 'shelf':
        this.drawBox(g, f.x, f.y, f.w, f.h, 1.6, 0x8a8a7a, 0x5a5a4a, 1, 0, rot);
        break;
      case 'counter':
        this.drawBox(g, f.x, f.y, f.w, f.h, 1.0, 0xc0b090, 0x8a7a60, 1, 0, rot);
        break;
      case 'desk':
        this.drawBox(g, f.x, f.y, f.w, f.h, 0.8, 0x9a7a5a, 0x6a4a3a, 1, 0, rot);
        break;
      case 'stove':
        // GĐ5: dark stove box + two burner dots
        // GĐ8: a gas stove has a blue-grey top (works without power)
        this.drawBox(g, f.x, f.y, f.w, f.h, 0.9, f.gas ? 0x3a4a5e : 0x3a3a3e, 0x1a1a1a, 1, 0, rot);
        break;
      case 'sink':
        // GĐ8: pale basin (tap water)
        this.drawBox(g, f.x, f.y, f.w, f.h, 0.7, 0xb8c8d0, 0x7a8a98, 1, 0, rot);
        break;
      case 'tv':
        // GĐ8: dark screen on a stand
        this.drawBox(g, f.x, f.y, f.w, f.h, 1.1, 0x1a1a22, 0x3a3a48, 1, 0, rot);
        break;
    }
  }

  private drawGroundItem(g: Phaser.GameObjects.Graphics, gi: GroundItem): void {
    const def = itemDef(gi.item);
    const color =
      def.kind === 'food'
        ? 0x8a3a26
        : def.kind === 'drink'
          ? 0x2f6a8a
          : def.kind === 'weapon'
            ? 0xc0c0c0
            : def.kind === 'medical'
              ? 0xe0e0e0
              : def.kind === 'backpack'
                ? 0x4a6a3a
                : def.kind === 'clothing'
                  ? 0x7a6a8a
                  : 0xa89880;
    this.drawBox(g, gi.x, gi.y, 0.5, 0.4, 0.25, color, color);
  }

  // --- GĐ10: a tree (trunk + canopy ellipse, shaded like the iso view)
  private drawTree(g: Phaser.GameObjects.Graphics, t: TreeSpot): void {
    // GĐ24: Hanoi 1993 tree pixel-art sprites (Xà cừ, Phượng vĩ, Bằng lăng, Bàng) + wind sway
    if (USE_WORLD_SPRITES && this.gfxPreset.worldSprites && this.textures.exists(TREE_SHEET.key)) {
      const base = worldToScreen(t.x, t.y, 0);
      g.fillStyle(0x0b0e12, 0.24);
      g.fillEllipse(Math.round(base.x), Math.round(base.y), Math.round(t.r * PX_PER_M * 1.9), Math.round(t.r * PX_PER_M * 0.95));
      const sp = this.acquireTreeSprite();
      const sc = Math.max(0.78, Math.min(1.42, (t.r / 2.1) * TREE_SHEET.scale));
      sp.setFrame(treeVariantCol(t.x, t.y))
        .setPosition(Math.round(base.x), Math.round(base.y))
        .setScale(sc)
        .setRotation(treeWindSwayRad(this.gfxClockSec, this.currentWeather(), t.x, t.y))
        .setDepth(this.currentItemDepth)
        .setVisible(true);
      return;
    }
    const px = PX_PER_M;
    // trunk: 1.2m tall, dark brown
    const base = worldToScreen(t.x, t.y, 0);
    const top = worldToScreen(t.x, t.y, 1.2);
    g.lineStyle(2, 0x4a3423, 1);
    g.lineBetween(base.x, base.y, top.x, top.y);
    // canopy: an iso ellipse at ~4m, radius scales with the tree size;
    // a darker lower ellipse gives it depth
    const c = worldToScreen(t.x, t.y, 4);
    const rx = t.r * px * 1.1;
    const ry = rx * 0.577;
    g.fillStyle(0x3d5c2e, 1);
    g.fillEllipse(c.x, c.y + 3, rx * 2, ry * 2);
    g.fillStyle(0x557a3e, 1);
    g.fillEllipse(c.x, c.y, rx * 2, ry * 2);
  }

  /**
   * World variety: draw one street prop. All shapes are cheap Graphics
   * primitives (a few fills/lines each); solid props join the depth
   * sort, ground props are drawn in the ground pass.
   */
  private drawProp(g: Phaser.GameObjects.Graphics, p: StreetProp): void {
    const px = PX_PER_M;
    const s = p.s;
    const base = worldToScreen(p.x, p.y, 0);
    // GĐ43: Zomboid 2:1 isometric sprite atlas for Hanoi street props (stall, bin, bench, lamp, billboard)
    const pFr = propAtlasFrame(p.kind);
    if (USE_ZOMBOID_ATLAS && this.gfxPreset.worldSprites && pFr >= 0 && this.textures.exists(PROPS_SHEET.key)) {
      const sp = this.acquirePropSprite();
      sp.setFrame(pFr)
        .setPosition(Math.round(base.x), Math.round(base.y))
        .setScale(PROPS_SHEET.scale * Math.max(0.85, Math.min(1.3, s)))
        .setDepth(this.currentItemDepth)
        .setVisible(true);
      return;
    }
    switch (p.kind) {
      case 'bike':
      case 'bicycle': {
        // parked two-wheeler: a trapezoid body (handlebar + seat tops,
        // eye-fix2: the old single-apex triangle read as a thin sliver)
        // + two wheel dots. Bikes are bigger / darker, bicycles slimmer.
        const len = p.kind === 'bike' ? 0.95 : 0.8;
        const c = Math.cos(p.angle);
        const sn = Math.sin(p.angle);
        const f = worldToScreen(p.x + c * len * s, p.y + sn * len * s, 0);
        const bk = worldToScreen(p.x - c * len * s, p.y - sn * len * s, 0);
        const frontTop = worldToScreen(p.x + c * len * 0.7 * s, p.y + sn * len * 0.7 * s, (p.kind === 'bike' ? 0.75 : 0.6) * s);
        const rearTop = worldToScreen(p.x - c * len * 0.7 * s, p.y - sn * len * 0.7 * s, (p.kind === 'bike' ? 0.7 : 0.55) * s);
        g.fillStyle(p.color, 1);
        g.fillPoints([f, bk, rearTop, frontTop], true);
        g.fillStyle(0x1a1a1a, 1);
        g.fillCircle(f.x, f.y, 3);
        g.fillCircle(bk.x, bk.y, 3);
        break;
      }
      case 'stall': {
        // market stall: a low box + a striped awning quad + goods dots
        this.drawBox(g, p.x, p.y, 2.2 * s, 1.4 * s, 0.9, 0x8a7a5a, 0x6a5a4a);
        const a1 = worldToScreen(p.x - 1.2 * s, p.y - 0.9 * s, 1.5);
        const a2 = worldToScreen(p.x + 1.2 * s, p.y - 0.9 * s, 1.5);
        const a3 = worldToScreen(p.x + 1.2 * s, p.y + 0.9 * s, 1.5);
        const a4 = worldToScreen(p.x - 1.2 * s, p.y + 0.9 * s, 1.5);
        g.fillStyle(p.color, 1);
        g.fillPoints([a1, a2, a3, a4], true);
        // eye-fix4: 4 light stripes across the awning (was 2 thin ones —
        // the awning read as a solid colour slab at street level).
        g.lineStyle(2, 0xd8d8c8, 0.8);
        for (const off of [-0.9, -0.3, 0.3, 0.9]) {
          const s1 = worldToScreen(p.x + off * s, p.y - 0.9 * s, 1.5);
          const s2 = worldToScreen(p.x + off * s, p.y + 0.9 * s, 1.5);
          g.lineBetween(s1.x, s1.y, s2.x, s2.y);
        }
        // goods on the counter (3 coloured dots)
        const goods = [0xc8a848, 0x7a3a2a, 0x4a6a3a];
        for (let i = 0; i < 3; i++) {
          const gp = worldToScreen(p.x - 0.6 * s + i * 0.6 * s, p.y, 0.95);
          g.fillStyle(goods[i], 1);
          g.fillCircle(gp.x, gp.y, 2.4);
        }
        break;
      }
      case 'bin':
        // eye-fix2: drawn a little bigger than its 0.3m collision radius
        // (the old 0.5m box was ~6px on screen — invisible at street level).
        this.drawBox(g, p.x, p.y, 0.7, 0.7, 0.9, 0x3a3a3e, 0x2a2a2a);
        break;
      case 'bench': {
        // seat + backrest (back away from the water, p.angle is the
        // long axis; the bench faces angle - 90 deg)
        this.drawBox(g, p.x, p.y, 1.8 * s, 0.6, 0.45, 0x7a5a3a, 0x5a3a2a);
        const cA = Math.cos(p.angle);
        const sA = Math.sin(p.angle);
        const fA = p.angle - Math.PI / 2;
        const fx = Math.cos(fA);
        const fy = Math.sin(fA);
        const bl = worldToScreen(p.x - cA * 0.9 - fx * 0.3, p.y - sA * 0.9 - fy * 0.3, 0.45);
        const br = worldToScreen(p.x + cA * 0.9 - fx * 0.3, p.y + sA * 0.9 - fy * 0.3, 0.45);
        const tr = worldToScreen(p.x + cA * 0.9 - fx * 0.3, p.y + sA * 0.9 - fy * 0.3, 0.95);
        const tl = worldToScreen(p.x - cA * 0.9 - fx * 0.3, p.y - sA * 0.9 - fy * 0.3, 0.95);
        g.fillStyle(0x6a4a2a, 1);
        g.fillPoints([bl, br, tr, tl], true);
        break;
      }
      case 'lamp': {
        // pole + warm lamp head (no real light yet — just the head dot)
        const top = worldToScreen(p.x, p.y, 3.5);
        g.lineStyle(2, 0x3a3a3a, 1);
        g.lineBetween(base.x, base.y, top.x, top.y);
        g.fillStyle(0xe8c860, 1);
        g.fillCircle(top.x, top.y, 2.5);
        break;
      }
      case 'billboard': {
        // a board on a pole, facing along the road
        const c = Math.cos(p.angle);
        const sn = Math.sin(p.angle);
        const top = worldToScreen(p.x, p.y, 1.2);
        g.lineStyle(2, 0x3a3a3a, 1);
        g.lineBetween(base.x, base.y, top.x, top.y);
        const b1 = worldToScreen(p.x - c * 1.1, p.y - sn * 1.1, 1.2);
        const b2 = worldToScreen(p.x + c * 1.1, p.y + sn * 1.1, 1.2);
        const b3 = worldToScreen(p.x + c * 1.1, p.y + sn * 1.1, 2.6);
        const b4 = worldToScreen(p.x - c * 1.1, p.y - sn * 1.1, 2.6);
        g.fillStyle(p.color, 1);
        g.fillPoints([b1, b2, b3, b4], true);
        g.lineStyle(1, 0xe8e4d8, 0.8);
        const l1 = worldToScreen(p.x - c * 0.7, p.y - sn * 0.7, 1.9);
        const l2 = worldToScreen(p.x + c * 0.7, p.y + sn * 0.7, 1.9);
        g.lineBetween(l1.x, l1.y, l2.x, l2.y);
        break;
      }
      case 'bush': {
        const c = worldToScreen(p.x, p.y, 0.4);
        const rx = 1.1 * s * px * 1.1;
        const ry = rx * 0.577;
        g.fillStyle(0x2e4a22, 1);
        g.fillEllipse(c.x, c.y + 3, rx * 2, ry * 2);
        g.fillStyle(p.color, 1);
        g.fillEllipse(c.x, c.y, rx * 1.6, ry * 1.6);
        break;
      }
      case 'tuft': {
        // one grass tuft: a small diamond on the ground (eye-fix2: 0.3m
        // was ~7px wide — bumped to 0.45m so tufts read at street level).
        const d = 0.45 * s;
        g.fillStyle(p.color, 1);
        g.fillPoints(
          [
            worldToScreen(p.x, p.y - d, 0),
            worldToScreen(p.x + d, p.y, 0),
            worldToScreen(p.x, p.y + d, 0),
            worldToScreen(p.x - d, p.y, 0),
          ],
          true,
        );
        break;
      }
      case 'puddle': {
        const rx = 1.3 * s * px;
        const ry = rx * 0.577;
        g.fillStyle(p.color, 0.7);
        g.fillEllipse(base.x, base.y, rx * 2, ry * 2);
        break;
      }
      case 'litter':
        // eye-fix2: 4x3px was below the notice threshold — 7x5px.
        g.fillStyle(p.color, 1);
        g.fillRect(base.x - 3.5, base.y - 2.5, 7, 5);
        break;
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics): void {
    const p = worldToScreen(this.player.x, this.player.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    const f = this.player.facing;
    const swing = this.player.moving ? Math.sin(this.player.walkPhase) * 2 : 0;
    const bob = this.player.moving ? Math.abs(Math.sin(this.player.walkPhase)) * PLAYER_DRAW_SCALE : 0;
    // UI polish: the ninja is drawn 1.3x world scale (was 1.0, ~28 world
    // px tall -> ~18 screen px at the old 0.65 zoom, nearly invisible).
    // At 1.3x + 0.75 zoom it is ~27 screen px tall and clearly readable,
    // while zombies stay at world scale so the hero stands out.
    const S = PLAYER_DRAW_SCALE;
    // GĐ10: a pale ring on the ground under the player (the GĐ0
    // complaint: the ninja was hard to spot at the default zoom).
    // Drawn under the shadow, sized in world metres so it scales
    // with the zoom.
    const ringR = 0.6 * PX_PER_M;
    g.lineStyle(2, 0xf0e8d0, 0.9);
    g.strokeEllipse(sx, sy - 1, ringR * 2, ringR * 2 * 0.577);
    // shadow
    g.fillStyle(C.shadow, 0.25);
    g.fillEllipse(sx, sy - 1, 13 * S, 4 * S);
    // GĐ34: Paper-Doll worn backpack & raincoat/outer jacket subtle silhouette on survivor
    const doll = resolvePaperDoll(
      this.inventory.wornOuter ? this.inventory.wornOuter.defId : null,
      this.inventory.wornBackpack ? this.inventory.wornBackpack.defId : null,
    );
    if (doll.backpackColor !== null) {
      g.fillStyle(doll.backpackColor, 0.92);
      g.fillRect(Math.round(sx - 6 * S - f * 4), Math.round(sy - 20 * S), Math.round(5 * S), Math.round(9 * S));
    }
    if (doll.isCape && doll.outerColor !== null) {
      g.fillStyle(doll.outerColor, 0.55);
      g.fillEllipse(Math.round(sx), Math.round(sy - 13 * S), Math.round(18 * S), Math.round(14 * S));
    }
    // PIXELLAB TRIAL: in sprite mode the ring + shadow above are all
    // drawPlayer does — the body is the sprite image (updateNinjaSprite),
    // drawn between the two world layers. The code-drawn body below
    // stays intact: flip USE_PIXELLAB_NINJA to false to get it back.
    if (USE_PIXELLAB_NINJA) return;
    // legs (alternate while walking)
    g.fillStyle(0x2e2e38, 1);
    g.fillRect(sx - 4 * S + swing * 0.5, sy - 9 * S, 3 * S, 8 * S);
    g.fillRect(sx + 1 * S - swing * 0.5, sy - 9 * S, 3 * S, 8 * S);
    // body (GĐ7: shirt colour from the character's appearance)
    g.fillStyle(this.shirtColor, 1);
    g.fillRect(sx - 5 * S, sy - 19 * S - bob, 10 * S, 11 * S);
    // red sash
    g.fillStyle(this.accentColor, 1);
    g.fillRect(sx - 5 * S, sy - 12 * S - bob, 10 * S, 2 * S);
    // head (hood)
    g.fillStyle(0x2e2e38, 1);
    g.fillRect(sx - 5 * S, sy - 28 * S - bob, 10 * S, 9 * S);
    // face
    g.fillStyle(0xe0a878, 1);
    g.fillRect(sx - 3 * S + f, sy - 25 * S - bob, 6 * S, 4 * S);
    // red headband + tail (trails behind)
    g.fillStyle(this.accentColor, 1);
    g.fillRect(sx - 5 * S, sy - 28 * S - bob, 10 * S, 2 * S);
    g.fillRect(sx - 5 * S - f * 3, sy - 27 * S - bob, 3 * S, 2 * S);
    // katana at the hip
    g.fillStyle(0x1a1a22, 1);
    g.fillRect(sx + f * 5 * S, sy - 15 * S - bob, 2 * S, 8 * S);
  }

  /** PIXELLAB TRIAL: position + animate the sprite between the two
   * world layers. Hidden while driving (the player is inside the
   * car); otherwise it replaces the code-drawn body — the ring and
   * shadow still come from drawPlayer, and the slash arc still draws
   * over the top of the sprite (it lives in the top layer). */
  private updateNinjaSprite(): void {
    const sp = this.ninjaSprite;
    if (!sp) return;
    if (this.driving) {
      sp.setVisible(false);
      this.weaponHandSprite?.setVisible(false);
      return;
    }
    const p = worldToScreen(this.player.x, this.player.y, 0);
    if (
      USE_WORLD_SPRITES &&
      this.gfxSettings.playerStyle === 'survivor1993' &&
      this.textures.exists(SURVIVOR_SHEET.key)
    ) {
      const fr = survivorFrameIndex(
        this.faceDir.x,
        this.faceDir.y,
        this.player.moving,
        this.player.walkPhase,
        this.attackCd > 0.25,
      );
      const doll = resolvePaperDoll(
        this.inventory.wornOuter ? this.inventory.wornOuter.defId : null,
        this.inventory.wornBackpack ? this.inventory.wornBackpack.defId : null,
      );
      sp.setTexture(SURVIVOR_SHEET.key, fr)
        .setOrigin(SURVIVOR_SHEET.originX, SURVIVOR_SHEET.originY)
        .setScale(SURVIVOR_SHEET.scale);
      if (doll.outerColor !== null) sp.setTint(doll.outerColor);
      else sp.clearTint();
    } else {
      const anim: NinjaAnim = !this.player.moving ? 'idle' : this.player.running ? 'run' : 'walk';
      const dir = ninjaDirIndex(this.faceDir.x, this.faceDir.y);
      const col = ninjaFrameCol(anim, this.player.walkPhase, this.ninjaIdleT);
      sp.setTexture(NINJA_SHEETS[anim].key, ninjaFrameIndex(anim, dir, col))
        .setOrigin(NINJA_ORIGIN_X, NINJA_ORIGIN_Y)
        .setScale(NINJA_SCALE)
        .clearTint();
    }
    sp.setPosition(Math.round(p.x), Math.round(p.y));
    sp.setVisible(true);
    // GĐ21: align held-weapon pixel overlay with equipped weapon & 8-dir facing
    if (this.weaponHandSprite) {
      const w = this.equippedWeapon;
      if (w && !isBroken(w) && !this.ridingBike) {
        const wd = itemDef(w);
        this.weaponHandSprite.setTexture(
          WEAPON_HAND_SHEET.key,
          weaponOverlayFrame(this.faceDir.x, this.faceDir.y, w.defId, Boolean(wd.isGun)),
        );
        this.weaponHandSprite.setPosition(Math.round(p.x), Math.round(p.y));
        this.weaponHandSprite.setVisible(true);
      } else {
        this.weaponHandSprite.setVisible(false);
      }
    }
  }

  // --- GĐ21: zero-GC sprite pool allocators ----------------------------------
  private acquireZombieSprite(): Phaser.GameObjects.Image {
    const needed = this.zPoolUsed + 1;
    const cap = computePoolCap(needed, this.zombieSpritePool.length);
    while (this.zombieSpritePool.length < cap) {
      const img = this.add
        .image(0, 0, ZOMBIE_SHEETS.shambler.key, 0)
        .setOrigin(SPRITE8_ORIGIN_X, SPRITE8_ORIGIN_Y)
        .setScale(SPRITE8_SCALE)
        .setVisible(false);
      this.zombieSpritePool.push(img);
    }
    return this.zombieSpritePool[this.zPoolUsed++];
  }

  private acquireBikeSprite(): Phaser.GameObjects.Image {
    const needed = this.bPoolUsed + 1;
    const cap = computePoolCap(needed, this.bikeSpritePool.length, 64);
    while (this.bikeSpritePool.length < cap) {
      const img = this.add
        .image(0, 0, BIKE_SHEET.key, 0)
        .setOrigin(SPRITE8_ORIGIN_X, SPRITE8_ORIGIN_Y)
        .setScale(SPRITE8_SCALE)
        .setVisible(false);
      this.bikeSpritePool.push(img);
    }
    return this.bikeSpritePool[this.bPoolUsed++];
  }

  private acquireCarSprite(): Phaser.GameObjects.Image {
    const needed = this.cPoolUsed + 1;
    const cap = computePoolCap(needed, this.carSpritePool.length, 64);
    while (this.carSpritePool.length < cap) {
      const img = this.add
        .image(0, 0, CAR_SHEET.key, 0)
        .setOrigin(CAR_SHEET.originX, CAR_SHEET.originY)
        .setScale(CAR_SHEET.scale)
        .setVisible(false);
      this.carSpritePool.push(img);
    }
    return this.carSpritePool[this.cPoolUsed++];
  }

  private acquireTreeSprite(): Phaser.GameObjects.Image {
    const needed = this.tPoolUsed + 1;
    const cap = computePoolCap(needed, this.treeSpritePool.length, 160);
    while (this.treeSpritePool.length < cap) {
      const img = this.add
        .image(0, 0, TREE_SHEET.key, 0)
        .setOrigin(TREE_SHEET.originX, TREE_SHEET.originY)
        .setScale(TREE_SHEET.scale)
        .setVisible(false);
      this.treeSpritePool.push(img);
    }
    return this.treeSpritePool[this.tPoolUsed++];
  }

  private acquireCorpseSprite(): Phaser.GameObjects.Image {
    const needed = this.kPoolUsed + 1;
    const cap = computePoolCap(needed, this.corpseSpritePool.length, 100);
    while (this.corpseSpritePool.length < cap) {
      const img = this.add
        .image(0, 0, CORPSE_SHEET.key, 0)
        .setOrigin(CORPSE_SHEET.originX, CORPSE_SHEET.originY)
        .setScale(CORPSE_SHEET.scale)
        .setDepth(0.35)
        .setVisible(false);
      this.corpseSpritePool.push(img);
    }
    return this.corpseSpritePool[this.kPoolUsed++];
  }

  private acquireFurnSprite(): Phaser.GameObjects.Image {
    const needed = this.fPoolUsed + 1;
    const cap = computePoolCap(needed, this.furnSpritePool.length, 64);
    while (this.furnSpritePool.length < cap) {
      const img = this.add
        .image(0, 0, FURNITURE_SHEET.key, 0)
        .setOrigin(FURNITURE_SHEET.originX, FURNITURE_SHEET.originY)
        .setScale(FURNITURE_SHEET.scale)
        .setVisible(false);
      this.furnSpritePool.push(img);
    }
    return this.furnSpritePool[this.fPoolUsed++];
  }

  private acquirePropSprite(): Phaser.GameObjects.Image {
    const needed = this.pPoolUsed + 1;
    const cap = computePoolCap(needed, this.propSpritePool.length, 96);
    while (this.propSpritePool.length < cap) {
      const img = this.add
        .image(0, 0, PROPS_SHEET.key, 0)
        .setOrigin(PROPS_SHEET.originX, PROPS_SHEET.originY)
        .setScale(PROPS_SHEET.scale)
        .setVisible(false);
      this.propSpritePool.push(img);
    }
    return this.propSpritePool[this.pPoolUsed++];
  }

  private flushUnusedPooledSprites(): void {
    for (let i = this.zPoolUsed; i < this.zombieSpritePool.length; i++) {
      this.zombieSpritePool[i].setVisible(false);
    }
    for (let i = this.bPoolUsed; i < this.bikeSpritePool.length; i++) {
      this.bikeSpritePool[i].setVisible(false);
    }
    for (let i = this.cPoolUsed; i < this.carSpritePool.length; i++) {
      this.carSpritePool[i].setVisible(false);
    }
    for (let i = this.tPoolUsed; i < this.treeSpritePool.length; i++) {
      this.treeSpritePool[i].setVisible(false);
    }
    for (let i = this.kPoolUsed; i < this.corpseSpritePool.length; i++) {
      this.corpseSpritePool[i].setVisible(false);
    }
    for (let i = this.fPoolUsed; i < this.furnSpritePool.length; i++) {
      this.furnSpritePool[i].setVisible(false);
    }
    for (let i = this.pPoolUsed; i < this.propSpritePool.length; i++) {
      this.propSpritePool[i].setVisible(false);
    }
  }

  // --- GĐ1: zombie / pickup / slash drawing ----------------------------------
  // GĐ3: three types, each with its own silhouette:
  // shambler — hunched, arms reaching out (GĐ1 look);
  // runner — leaning forward, arms pumping at its sides, wide stride;
  // crawler — flat on the ground, pulling itself forward with its arms.
  /** GĐ13: a corpse on the ground — the same lying body the dying
   * zombie fades into (shirt / pants / grey-green head), plus a
   * blood pool so it reads as a body, never as a living zombie.
   * The head lies on the side the zombie's seed picks, so bodies
   * do not all look identical. */
  private drawCorpse(g: Phaser.GameObjects.Graphics, c: Corpse): void {
    const p = worldToScreen(c.x, c.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    if (USE_WORLD_SPRITES && this.gfxPreset.worldSprites && this.textures.exists(CORPSE_SHEET.key)) {
      const sp = this.acquireCorpseSprite();
      sp.setFrame(corpseSpriteFrame(c.type, c.seed))
        .setPosition(sx, sy)
        .setVisible(true);
      if (this.burningCorpses.has(c.id)) {
        this.drawFlame(g, sx, sy - 2, 1.0, c.id);
      }
      return;
    }
    const flip = c.seed % 2 < 1 ? 1 : -1;
    // blood pool under the body
    g.fillStyle(0x5a1414, 0.55);
    g.fillEllipse(sx, sy, 22, 8);
    // shadow
    g.fillStyle(0x000000, 0.2);
    g.fillEllipse(sx, sy - 1, 16, 5);
    // lying body: shirt torso + pants legs + dead grey-green head
    g.fillStyle(c.shirt, 1);
    g.fillRect(sx - 8, sy - 6, 16, 5);
    g.fillStyle(c.pants, 1);
    g.fillRect(sx - 8, sy - 1, 16, 3);
    g.fillStyle(0x8ea592, 1);
    g.fillRect(sx + 8 * flip, sy - 5, 5, 4);
    // GĐ14: a burning corpse — flames over the body
    if (this.burningCorpses.has(c.id)) {
      this.drawFlame(g, sx - 3, sy, 13, c.id * 5.1);
      this.drawFlame(g, sx + 4, sy, 11, c.id * 5.1 + 2.4);
    }
  }

  private drawZombie(g: Phaser.GameObjects.Graphics, z: Zombie, alpha: number): void {
    const p = worldToScreen(z.x, z.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    const sway = Math.sin(z.phase) * 2;
    if (z.state === 'dying') {
      // fallen corpse: flat on the ground, fading out
      g.fillStyle(0x000000, 0.2 * alpha);
      g.fillEllipse(sx, sy - 1, 16, 5);
      g.fillStyle(z.shirt, alpha);
      g.fillRect(sx - 8, sy - 6, 16, 5);
      g.fillStyle(z.pants, alpha);
      g.fillRect(sx - 8, sy - 1, 16, 3);
      g.fillStyle(0x8ea592, alpha); // dead grey-green skin
      g.fillRect(sx + 8, sy - 5, 5, 4);
      return;
    }
    const sheet = ZOMBIE_SHEETS[z.type];
    if (USE_PIXEL_SPRITES && sheet && this.textures.exists(sheet.key)) {
      g.fillStyle(0x000000, 0.28 * alpha);
      g.fillEllipse(sx, sy, z.type === 'crawler' ? 18 : 13, 5);
      const sp = this.acquireZombieSprite();
      const dir = zombieSpriteDirRow(z.faceX, z.faceY);
      const col = zombieSpriteCol(z.state, z.phase, z.attackCd > 0.7);
      sp.setTexture(sheet.key, zombieSpriteFrame(dir, col));
      sp.setPosition(sx, sy);
      sp.setAlpha(alpha);
      sp.setTint(z.shirt);
      sp.setDepth(this.currentItemDepth);
      sp.setVisible(true);
    } else if (z.type === 'crawler') {
      this.drawCrawler(g, z, alpha, sx, sy, sway);
    } else if (z.type === 'runner') {
      this.drawRunner(g, z, alpha, sx, sy, sway);
    } else {
      this.drawShambler(g, z, alpha, sx, sy, sway);
    }
    // HP bar when hurt (all types)
    if (z.hp < z.maxHp) {
      const w = 14;
      const frac = Math.max(0, z.hp / z.maxHp);
      const barY = z.type === 'crawler' ? sy - 15 : sy - 33;
      g.fillStyle(0x1a1a1a, 0.8 * alpha);
      g.fillRect(sx - w / 2, barY, w, 3);
      g.fillStyle(0xcc2222, alpha);
      g.fillRect(sx - w / 2, barY, w * frac, 3);
    }
    // GĐ14: a zombie standing in a molotov pool is on fire
    if (this.firePools.some((p) => poolContains(p, z.x, z.y))) {
      this.drawFlame(g, sx, sy - 6, 13, z.seed * 3.7);
    }
    // GĐ40: Special Infected tactical silhouette indicator above head
    const spKind = this.zombieSpecials.get(z);
    if (spKind) {
      const badgeCol = spKind === 'riot_armored' ? 0x52a8ff : spKind === 'screamer' ? 0xffb832 : 0xb8ee38;
      g.fillStyle(badgeCol, 0.92 * alpha);
      g.fillCircle(sx, sy - 37, 3.5);
    }
  }

  // --- GĐ74: rabbits (code-drawn, like zombies — no new sprite) -----
  /** A live rabbit: grey-brown body ~0.5m long, long ears, white
   * tail puff. Hops while fleeing (phase-driven vertical bob — the
   * phase advances with distance covered in tickRabbit); wanders
   * with a slow bob. Small on purpose: a rabbit is ~1/3 the height
   * of a zombie, readable at a glance but never mistaken for one. */
  private drawRabbit(g: Phaser.GameObjects.Graphics, r: Rabbit, alpha: number): void {
    const p = worldToScreen(r.x, r.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    // GĐ81: a sleeping rabbit lies flat — ears laid back along the
    // ground, body low, breathing slowly (the phase advances
    // slowly while sleeping). A sleeping rabbit must not read as
    // a carcass: the body stays plump and the ears are visible,
    // just flat.
    const sleeping = r.state === 'sleep';
    const hop = sleeping ? 0 : r.state === 'flee' ? Math.abs(Math.sin(r.phase)) * 3 : Math.abs(Math.sin(r.phase)) * 1;
    const breath = sleeping ? Math.sin(r.phase) * 0.5 : 0;
    const dir = Math.sin(r.seed * 11) > 0 ? 1 : -1;
    // shadow
    g.fillStyle(0x000000, 0.22 * alpha);
    g.fillEllipse(sx, sy - 1, 12, 4);
    // body (grey-brown) — low and flat while asleep
    g.fillStyle(0x8a7a63, alpha);
    g.fillEllipse(sx, sy - (sleeping ? 3 : 4) - hop + breath, 12, sleeping ? 5 : 7);
    // head — resting on the ground while asleep
    g.fillStyle(0x9a8a72, alpha);
    g.fillCircle(sx + 5 * dir, sy - (sleeping ? 3 : 6) - hop + breath, 3.5);
    if (sleeping) {
      // ears laid back flat along the ground (the sleeping tell —
      // an alert rabbit's ears stand upright) — pointing AWAY from
      // the facing direction, so they read as folded back
      const ex = dir > 0 ? sx - 7 : sx + 1;
      g.fillStyle(0x8a7a63, alpha);
      g.fillRect(ex, sy - 6, 6, 2);
      g.fillRect(ex, sy - 4, 6, 2);
    } else {
      // ears (long, upright — the rabbit silhouette)
      g.fillStyle(0x8a7a63, alpha);
      g.fillRect(sx + 3 * dir - 1, sy - 13 - hop, 2, 6);
      g.fillRect(sx + 6 * dir - 1, sy - 13 - hop, 2, 6);
    }
    // white tail puff
    g.fillStyle(0xe8e2d4, alpha);
    g.fillCircle(sx - 6 * dir, sy - 4 - hop + breath, 2);
  }

  /** A dead rabbit: flat on the ground with a small blood pool, like
   * a tiny corpse — the player butchers it with E (pill "Xẻ thịt
   * thỏ"), it is never looted like a zombie corpse. */
  private drawRabbitCarcass(g: Phaser.GameObjects.Graphics, c: RabbitCarcass): void {
    const p = worldToScreen(c.x, c.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    g.fillStyle(0x5a1414, 0.5);
    g.fillEllipse(sx, sy, 12, 5);
    g.fillStyle(0x000000, 0.2);
    g.fillEllipse(sx, sy - 1, 10, 3);
    g.fillStyle(0x8a7a63, 1);
    g.fillEllipse(sx, sy - 2, 10, 4);
    g.fillStyle(0x9a8a72, 1);
    g.fillCircle(sx + 5, sy - 3, 3);
  }

  /** GĐ75: a live deer — code-drawn like the rabbit, about 2x its
   * size (body 20x10, ~29px to the antler tip). Bucks get antlers
   * (decoration only — no antler item exists); does are plain. The
   * bob is a gallop, subtler than the rabbit's hop. GĐ80: a
   * grazing deer stands still with its head DOWN at the grass
   * (the B42 eat action) — neck sloped forward, head at grass
   * level, antlers riding low, a torn grass tuft at its mouth.
   * GĐ81: a sleeping deer LIES down (the B42 sleep action) —
   * legs folded under, body low and flat, head resting on the
   * ground, antlers lying low — breathing slowly. A sleeping deer
   * must not read as a carcass: the body stays plump and the head
   * is up off the ground on its neck, not flat like the dead one. */
  private drawDeer(g: Phaser.GameObjects.Graphics, d: Deer, alpha: number): void {
    const p = worldToScreen(d.x, d.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    const grazing = d.state === 'graze';
    const sleeping = d.state === 'sleep';
    // a grazing deer holds still — no gallop bob; the nibble lives
    // in the head (the phase advances slowly while grazing). A
    // sleeping deer lies still too — the phase advances slowly so
    // the body can breathe.
    const bob = grazing || sleeping ? 0 : d.state === 'flee' ? Math.abs(Math.sin(d.phase)) * 2 : Math.abs(Math.sin(d.phase)) * 0.5;
    const breath = sleeping ? Math.sin(d.phase) * 0.5 : 0;
    const dir = Math.sin(d.seed * 11) > 0 ? 1 : -1;
    // shadow
    g.fillStyle(0x000000, 0.22 * alpha);
    g.fillEllipse(sx, sy - 1, 20, 6);
    if (sleeping) {
      // legs folded under the body (no standing legs — the lying
      // tell, next to the head on the ground)
      g.fillStyle(0x6b4f33, alpha);
      g.fillRect(sx - 8, sy - 3, 16, 2);
    } else {
      // legs (thin, dark — a deer is all leg)
      g.fillStyle(0x6b4f33, alpha);
      g.fillRect(sx - 7, sy - 11, 2, 10);
      g.fillRect(sx - 3, sy - 11, 2, 10);
      g.fillRect(sx + 2, sy - 11, 2, 10);
      g.fillRect(sx + 6, sy - 11, 2, 10);
    }
    // body (tawny brown) — low and flat while asleep, breathing
    g.fillStyle(0x8a6a45, alpha);
    g.fillEllipse(sx, sy - (sleeping ? 7 : 10) - bob + breath, 20, sleeping ? 7 : 10);
    if (sleeping) {
      // head resting on the ground: neck lying forward along the
      // ground, head at grass level (the sleeping tell — an alert
      // deer's head is held high at sy-21)
      g.fillStyle(0x8a6a45, alpha);
      g.fillRect(sx + 5 * dir, sy - 8, 9, 3);
      g.fillStyle(0x9a7a55, alpha);
      g.fillCircle(sx + 13 * dir, sy - 5, 4);
      // antlers (buck only) lie low with the head — short stubs
      // at grass level, not the tall rack of an alert buck
      if (d.sex === 'buck') {
        g.fillStyle(0xd8cdb8, alpha);
        g.fillRect(sx + 11 * dir - 1, sy - 11, 2, 5);
        g.fillRect(sx + 14 * dir - 1, sy - 11, 2, 4);
      }
    } else if (grazing) {
      // head down at the grass: the nibble dips the head as it
      // tears grass (phase advances slowly while grazing)
      const nib = Math.abs(Math.sin(d.phase)) * 1.5;
      // neck sloped down-forward to the grass
      g.fillStyle(0x8a6a45, alpha);
      g.fillRect(sx + 7 * dir - 2, sy - 13, 4, 7);
      // head at grass level
      g.fillStyle(0x9a7a55, alpha);
      g.fillCircle(sx + 10 * dir, sy - 7 - nib, 4);
      // antlers (buck only) ride low with the head
      if (d.sex === 'buck') {
        g.fillStyle(0xd8cdb8, alpha);
        g.fillRect(sx + 8 * dir - 1, sy - 15 - nib, 2, 7);
        g.fillRect(sx + 11 * dir - 1, sy - 15 - nib, 2, 6);
        g.fillRect(sx + 7 * dir, sy - 13 - nib, 5, 2);
      }
      // the grass it is eating — a torn tuft at the mouth, and two
      // specks that lift as it nibbles
      g.fillStyle(0x5a8a3a, alpha);
      g.fillEllipse(sx + 12 * dir, sy - 4, 5, 3);
      g.fillStyle(0x7ab54a, alpha);
      g.fillCircle(sx + 11 * dir, sy - 7 - nib * 2, 1);
      g.fillCircle(sx + 13 * dir, sy - 8 - nib * 2, 1);
    } else {
      // neck + head (held high, alert)
      g.fillStyle(0x8a6a45, alpha);
      g.fillRect(sx + 6 * dir - 2, sy - 20 - bob, 4, 11);
      g.fillStyle(0x9a7a55, alpha);
      g.fillCircle(sx + 8 * dir, sy - 21 - bob, 4);
      // antlers (buck only — B42: buck / doe / fawn; the antlers are
      // drawn, not an item: the game has no mount/trophy system)
      if (d.sex === 'buck') {
        g.fillStyle(0xd8cdb8, alpha);
        g.fillRect(sx + 6 * dir - 1, sy - 29 - bob, 2, 7);
        g.fillRect(sx + 9 * dir - 1, sy - 29 - bob, 2, 6);
        g.fillRect(sx + 5 * dir, sy - 27 - bob, 5, 2);
      }
    }
    // white tail — rides on the body's top edge (lower while asleep)
    g.fillStyle(0xe8e2d4, alpha);
    g.fillCircle(sx - 10 * dir, sy - (sleeping ? 8 : 11) - bob + breath, 2);
  }

  /** GĐ75: a dead deer — flat on the ground with a big blood pool
   * (2x the rabbit carcass). The player butchers it with E (pill
   * "Xẻ thịt hươu"), it is never looted like a zombie corpse. */
  private drawDeerCarcass(g: Phaser.GameObjects.Graphics, c: DeerCarcass): void {
    const p = worldToScreen(c.x, c.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    g.fillStyle(0x5a1414, 0.5);
    g.fillEllipse(sx, sy, 20, 7);
    g.fillStyle(0x000000, 0.2);
    g.fillEllipse(sx, sy - 1, 18, 5);
    g.fillStyle(0x8a6a45, 1);
    g.fillEllipse(sx, sy - 2, 20, 5);
    g.fillStyle(0x9a7a55, 1);
    g.fillCircle(sx + 10, sy - 3, 4);
  }

  /** GĐ78: a live fawn — code-drawn like the adult deer, about 0.6x
   * its size (body 12x6, ~18px to the ear tip). NO antlers, ever —
   * a fawn never has them. White spots on the body are the tell at
   * a glance (real fawns are spotted). The bob is a small gallop,
   * like the deer's. GĐ80: a grazing fawn drops its head to the
   * grass like an adult (same nibble, same grass tuft, 0.6x).
   * GĐ81: a sleeping fawn LIES down like an adult (legs folded,
   * body low and flat, head resting on the ground, ears flat,
   * breathing slowly) — spots still visible, never antlers. */
  private drawFawn(g: Phaser.GameObjects.Graphics, f: Fawn, alpha: number): void {
    const p = worldToScreen(f.x, f.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    const grazing = f.state === 'graze';
    const sleeping = f.state === 'sleep';
    const bob = grazing || sleeping ? 0 : f.state === 'flee' ? Math.abs(Math.sin(f.phase)) * 2 : Math.abs(Math.sin(f.phase)) * 0.5;
    const breath = sleeping ? Math.sin(f.phase) * 0.5 : 0;
    const dir = Math.sin(f.seed * 11) > 0 ? 1 : -1;
    // shadow
    g.fillStyle(0x000000, 0.22 * alpha);
    g.fillEllipse(sx, sy - 1, 12, 4);
    if (sleeping) {
      // legs folded under the body (no standing legs)
      g.fillStyle(0x6b4f33, alpha);
      g.fillRect(sx - 5, sy - 2, 10, 2);
    } else {
      // legs (short, dark — a fawn is all leg, like its mother)
      g.fillStyle(0x6b4f33, alpha);
      g.fillRect(sx - 4, sy - 7, 2, 6);
      g.fillRect(sx - 1, sy - 7, 2, 6);
      g.fillRect(sx + 2, sy - 7, 2, 6);
      g.fillRect(sx + 5, sy - 7, 2, 6);
    }
    // body (tawny brown, smaller than an adult deer) — low and
    // flat while asleep, breathing
    const bodyY = sleeping ? sy - 4 + breath : sy - 6 - bob;
    g.fillStyle(0x8a6a45, alpha);
    g.fillEllipse(sx, bodyY, 12, sleeping ? 4 : 6);
    // white spots (fawns are spotted — the tell at a glance) —
    // they ride on the body's top edge, asleep or awake
    g.fillStyle(0xe8e2d4, alpha);
    g.fillCircle(sx - 3, bodyY - 2, 1);
    g.fillCircle(sx + 1, bodyY - 1, 1);
    g.fillCircle(sx + 4, bodyY - 2, 1);
    if (sleeping) {
      // head resting on the ground: neck lying forward along the
      // ground, head at grass level, ears flat (the sleeping tell
      // — an alert fawn's head is held high at sy-13)
      g.fillStyle(0x8a6a45, alpha);
      g.fillRect(sx + 3 * dir, sy - 5, 6, 2);
      g.fillStyle(0x9a7a55, alpha);
      g.fillCircle(sx + 8 * dir, sy - 3, 2.5);
      const ex = dir > 0 ? sx - 4 : sx + 1;
      g.fillStyle(0x8a6a45, alpha);
      g.fillRect(ex, sy - 6, 4, 2);
      g.fillRect(ex, sy - 4, 4, 2);
    } else if (grazing) {
      // head down at the grass, nibbling (same motion as an adult,
      // 0.6x — the ears ride low with the head, never antlers)
      const nib = Math.abs(Math.sin(f.phase)) * 1;
      g.fillStyle(0x8a6a45, alpha);
      g.fillRect(sx + 5 * dir - 1, sy - 9, 3, 5);
      g.fillStyle(0x9a7a55, alpha);
      g.fillCircle(sx + 6 * dir, sy - 5 - nib, 2.5);
      g.fillStyle(0x8a6a45, alpha);
      g.fillRect(sx + 4 * dir - 1, sy - 9 - nib, 2, 3);
      g.fillRect(sx + 7 * dir - 1, sy - 9 - nib, 2, 3);
      // the grass it is eating — a torn tuft at the mouth
      g.fillStyle(0x5a8a3a, alpha);
      g.fillEllipse(sx + 7 * dir, sy - 3, 4, 2);
      g.fillStyle(0x7ab54a, alpha);
      g.fillCircle(sx + 6 * dir, sy - 5 - nib * 2, 1);
    } else {
      // neck + head (held high, alert)
      g.fillStyle(0x8a6a45, alpha);
      g.fillRect(sx + 4 * dir - 1, sy - 12 - bob, 3, 7);
      g.fillStyle(0x9a7a55, alpha);
      g.fillCircle(sx + 5 * dir, sy - 13 - bob, 2.5);
      // ears (no antlers — a fawn never has them)
      g.fillStyle(0x8a6a45, alpha);
      g.fillRect(sx + 3 * dir - 1, sy - 17 - bob, 2, 4);
      g.fillRect(sx + 6 * dir - 1, sy - 17 - bob, 2, 4);
    }
    // white tail — rides on the body's top edge (lower while asleep)
    g.fillStyle(0xe8e2d4, alpha);
    g.fillCircle(sx - 6 * dir, bodyY - 1, 1.5);
  }

  /** GĐ78: a dead fawn — flat on the ground with a small blood pool
   * (between the rabbit and the deer carcass). The player butchers
   * it with E (pill "Xẻ thịt hươu con"), it is never looted like a
   * zombie corpse. */
  private drawFawnCarcass(g: Phaser.GameObjects.Graphics, c: FawnCarcass): void {
    const p = worldToScreen(c.x, c.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    g.fillStyle(0x5a1414, 0.5);
    g.fillEllipse(sx, sy, 12, 4);
    g.fillStyle(0x000000, 0.2);
    g.fillEllipse(sx, sy - 1, 11, 3);
    g.fillStyle(0x8a6a45, 1);
    g.fillEllipse(sx, sy - 2, 12, 3);
    g.fillStyle(0x9a7a55, 1);
    g.fillCircle(sx + 6, sy - 3, 2.5);
  }

  private drawShambler(
    g: Phaser.GameObjects.Graphics,
    z: Zombie,
    alpha: number,
    sx: number,
    sy: number,
    sway: number,
  ): void {
    // shadow
    g.fillStyle(C.shadow, 0.25 * alpha);
    g.fillEllipse(sx, sy - 1, 13, 4);
    // legs (shamble: slow alternating shuffle)
    g.fillStyle(z.pants, alpha);
    g.fillRect(sx - 4 + sway * 0.4, sy - 9, 3, 8);
    g.fillRect(sx + 1 - sway * 0.4, sy - 9, 3, 8);
    // body: tattered shirt, hunched forward
    g.fillStyle(z.shirt, alpha);
    g.fillRect(sx - 5, sy - 19, 10, 11);
    g.fillStyle(0x2a2a2a, 0.6 * alpha);
    g.fillRect(sx - 5, sy - 12, 10, 1); // tear
    // arms stretched out in front (reaching for the player)
    const reach = z.state === 'chase' ? 5 : 3;
    g.fillStyle(0x8ea592, alpha); // sickly green-grey skin
    g.fillRect(sx - 8, sy - 17 + sway * 0.3, reach + 3, 3);
    g.fillRect(sx + 3, sy - 17 - sway * 0.3, reach + 3, 3);
    // head: pale green-grey, sunken dark eyes
    g.fillStyle(0x8ea592, alpha);
    g.fillRect(sx - 5, sy - 28, 10, 9);
    g.fillStyle(0x1a1a1a, alpha);
    g.fillRect(sx - 4, sy - 25, 2, 2);
    g.fillRect(sx + 2, sy - 25, 2, 2);
    g.fillRect(sx - 3, sy - 21, 6, 1); // dark mouth
  }

  private drawRunner(
    g: Phaser.GameObjects.Graphics,
    z: Zombie,
    alpha: number,
    sx: number,
    sy: number,
    sway: number,
  ): void {
    // shadow
    g.fillStyle(C.shadow, 0.25 * alpha);
    g.fillEllipse(sx, sy - 1, 14, 4);
    // legs: wide running stride (bigger swing than the shambler)
    g.fillStyle(z.pants, alpha);
    g.fillRect(sx - 5 + sway, sy - 9, 3, 8);
    g.fillRect(sx + 2 - sway, sy - 9, 3, 8);
    // body: leaning forward (drawn 2px toward the facing direction)
    const lean = Math.sign(z.faceX) || 1;
    g.fillStyle(z.shirt, alpha);
    g.fillRect(sx - 5 + lean, sy - 19, 10, 11);
    g.fillStyle(0x2a2a2a, 0.6 * alpha);
    g.fillRect(sx - 5 + lean, sy - 12, 10, 1); // tear
    // arms pumping at the sides (not reaching out — it is running)
    g.fillStyle(0x8ea592, alpha);
    g.fillRect(sx - 8 + lean, sy - 18 + sway * 0.5, 3, 6);
    g.fillRect(sx + 5 + lean, sy - 18 - sway * 0.5, 3, 6);
    // head: pale green-grey, sunken dark eyes, mouth open
    g.fillStyle(0x8ea592, alpha);
    g.fillRect(sx - 5 + lean, sy - 28, 10, 9);
    g.fillStyle(0x1a1a1a, alpha);
    g.fillRect(sx - 4 + lean, sy - 25, 2, 2);
    g.fillRect(sx + 2 + lean, sy - 25, 2, 2);
    g.fillRect(sx - 3 + lean, sy - 21, 6, 2); // open mouth
  }

  private drawCrawler(
    g: Phaser.GameObjects.Graphics,
    z: Zombie,
    alpha: number,
    sx: number,
    sy: number,
    sway: number,
  ): void {
    // low profile: ~10px tall, easy to miss in grass / at night.
    // Parts are defined in "forward" coords (head toward +x) and mirrored
    // around sx when the crawler moves the other way: the mirror of a
    // rect at forward offset o with width w is at (-o - w).
    const dir = z.faceX < 0 ? -1 : 1;
    const rx = (o: number, w: number): number => (dir === 1 ? sx + o : sx - o - w);
    // shadow
    g.fillStyle(C.shadow, 0.25 * alpha);
    g.fillEllipse(sx, sy - 1, 16, 4);
    // trailing legs (dragging behind, one bent)
    g.fillStyle(z.pants, alpha);
    g.fillRect(rx(-10, 8), sy - 4, 8, 3);
    g.fillRect(rx(-8, 7), sy - 1, 7, 3);
    // body flat on the ground, shirt torn
    g.fillStyle(z.shirt, alpha);
    g.fillRect(rx(-4, 12), sy - 6, 12, 5);
    g.fillStyle(0x2a2a2a, 0.6 * alpha);
    g.fillRect(rx(-2, 8), sy - 4, 8, 1); // tear
    // arms pulling forward (alternating with the crawl cycle)
    g.fillStyle(0x8ea592, alpha);
    g.fillRect(rx(6, 6), sy - 7 + sway * 0.3, 6, 2);
    g.fillRect(rx(6, 6), sy - 4 - sway * 0.3, 6, 2);
    // head low at the front, eyes forward
    g.fillStyle(0x8ea592, alpha);
    g.fillRect(rx(10, 6), sy - 8, 6, 5);
    g.fillStyle(0x1a1a1a, alpha);
    g.fillRect(rx(14, 1), sy - 7, 1, 1);
    g.fillRect(rx(14, 1), sy - 5, 1, 1);
  }

  private drawPickup(g: Phaser.GameObjects.Graphics, p: Pickup): void {
    const s = worldToScreen(p.x, p.y, 0);
    const sx = Math.round(s.x);
    const sy = Math.round(s.y);
    g.fillStyle(C.shadow, 0.2);
    g.fillEllipse(sx, sy - 1, 8, 3);
    if (p.defId === 'canned_food') {
      // canned food: brown-red can with a light lid
      g.fillStyle(0x8a3a26, 1);
      g.fillRect(sx - 3, sy - 6, 6, 5);
      g.fillStyle(0xd8c8a8, 1);
      g.fillRect(sx - 3, sy - 6, 6, 1);
    } else if (p.defId === 'stick') {
      // GĐ4: a branch lying on the ground (thin brown stick)
      g.fillStyle(0x6a4a2a, 1);
      g.fillRect(sx - 5, sy - 5, 10, 2);
      g.fillStyle(0x8a6a3a, 1);
      g.fillRect(sx - 5, sy - 5, 4, 2);
    } else {
      // water bottle: blue body + white cap
      g.fillStyle(0x2f6a8a, 1);
      g.fillRect(sx - 2, sy - 7, 4, 6);
      g.fillStyle(0xe8e8e8, 1);
      g.fillRect(sx - 1, sy - 9, 2, 2);
    }
  }

  // white slash arc in front of the player, in the facing direction
  // --- GĐ11: gunshot tracer + muzzle flash --------------------------------
  /** Tracer line from the muzzle to the impact point + a flash at the
   * muzzle. Same decay pattern as the slash arc (shotT, 0.12s). */
  /** GĐ12: the helicopter, drawn on top (it flies above the roofs).
   * Code-drawn (no images): a military-green fuselage with a tail
   * boom, cockpit window and skids, plus a blurred rotor disc with
   * two spinning blades. The body sits HELI.altitude above its ground
   * shadow, so it reads as flying, not parked. */
  private drawHelicopter(g: Phaser.GameObjects.Graphics): void {
    const f = this.heliFlight;
    if (!f) return;
    // cull: skip when the body is far outside the camera view
    const view = this.cameras.main.worldView;
    const c = worldToScreen(f.x, f.y, HELI.altitude);
    const cx = Math.round(c.x);
    const cy = Math.round(c.y);
    if (cx < view.left - 120 || cx > view.right + 120 || cy < view.top - 120 || cy > view.bottom + 120) return;
    // heading (world) -> screen direction (same trick as drawSlash)
    const d0 = worldToScreen(0, 0, 0);
    const d1 = worldToScreen(Math.cos(f.heading), Math.sin(f.heading), 0);
    const ang = Math.atan2(d1.y - d0.y, d1.x - d0.x);
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    // rotor disc (blur) + two spinning blades (screen-space ellipse,
    // squashed to match the disc's aspect ratio)
    g.fillStyle(0x222222, 0.18);
    g.fillEllipse(cx, cy - 6, 96, 30);
    const b1 = this.heliRotorAngle;
    const b2 = b1 + Math.PI / 2;
    g.lineStyle(3, 0x1a1a1a, 0.85);
    g.beginPath();
    g.moveTo(cx - Math.cos(b1) * 46, cy - 6 - Math.sin(b1) * 14);
    g.lineTo(cx + Math.cos(b1) * 46, cy - 6 + Math.sin(b1) * 14);
    g.moveTo(cx - Math.cos(b2) * 46, cy - 6 - Math.sin(b2) * 14);
    g.lineTo(cx + Math.cos(b2) * 46, cy - 6 + Math.sin(b2) * 14);
    g.strokePath();
    // tail boom (behind the body, opposite the heading) + tail fin
    const tx = cx - ux * 34;
    const ty = cy - uy * 34;
    g.lineStyle(5, 0x3d4a33, 1);
    g.beginPath();
    g.moveTo(cx - ux * 8, cy - uy * 8);
    g.lineTo(tx, ty);
    g.strokePath();
    g.fillStyle(0x3d4a33, 1);
    g.fillCircle(Math.round(tx), Math.round(ty) - 6, 4);
    // fuselage: a dark-green ellipse along the heading, lighter top
    g.fillStyle(0x4a5a3a, 1);
    g.fillEllipse(cx, cy, 44, 22);
    g.fillStyle(0x5a6a4a, 1);
    g.fillEllipse(cx + Math.round(ux * 6), cy + Math.round(uy * 6) - 2, 26, 14);
    // cockpit window (front, toward the heading)
    g.fillStyle(0x9fc4d8, 1);
    g.fillEllipse(cx + Math.round(ux * 16), cy + Math.round(uy * 16) - 2, 10, 8);
    // skids
    g.lineStyle(2, 0x222222, 0.9);
    g.beginPath();
    g.moveTo(cx - 14, cy + 12);
    g.lineTo(cx + 14, cy + 12);
    g.strokePath();
  }

  private drawShot(g: Phaser.GameObjects.Graphics): void {
    const a = Math.max(0.15, this.shotT / 0.12);
    const from = worldToScreen(this.shotFrom.x, this.shotFrom.y, 0);
    const to = worldToScreen(this.shotTo.x, this.shotTo.y, 0);
    g.lineStyle(2, 0xffe9a8, 0.9 * a);
    g.beginPath();
    g.moveTo(Math.round(from.x), Math.round(from.y) - 14);
    g.lineTo(Math.round(to.x), Math.round(to.y) - 14);
    g.strokePath();
    g.fillStyle(0xfff2c0, 0.95 * a);
    g.fillCircle(Math.round(from.x), Math.round(from.y) - 14, 6 * a + 2);
  }

  private drawSlash(g: Phaser.GameObjects.Graphics): void {
    const p = worldToScreen(this.player.x, this.player.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y) - 14;
    // facing (world) -> screen direction
    const d0 = worldToScreen(0, 0, 0);
    const d1 = worldToScreen(this.faceDir.x, this.faceDir.y, 0);
    // PIXELLAB FIX: in sprite mode the arc is pinned to the sprite's
    // displayed row (slashArcAngleRad) — the continuous angle can sit
    // up to 22.5 deg off a row (15 deg on diagonal facings: the iso
    // projection puts a world-diagonal at 30 deg on screen while the
    // sprite shows the 45 deg row), which read as "arc to the east
    // while the sprite faced south-east". Code-drawn mode keeps the
    // continuous angle (no 8-way sprite to match there).
    const ang = USE_PIXELLAB_NINJA
      ? slashArcAngleRad(this.faceDir.x, this.faceDir.y)
      : Math.atan2(d1.y - d0.y, d1.x - d0.x);
    const a = Math.max(0.15, this.swingT / SURVIVAL.swingTime);
    g.lineStyle(3, 0xffffff, 0.9 * a);
    g.beginPath();
    g.arc(sx, sy, 28, ang - 1.1, ang + 1.1);
    g.strokePath();
    g.lineStyle(1, 0xd8e2f0, 0.7 * a);
    g.beginPath();
    g.arc(sx, sy, 21, ang - 0.9, ang + 0.9);
    g.strokePath();
  }

  // --- HUD ---------------------------------------------------------------
  private updateHud(): void {
    // fix1: cài đặt cảm ứng áp dụng live (đổi trong Cài đặt rồi vào
    // game là có hiệu lực; đổi giữa chừng cũng theo trong 150ms).
    this.refreshTouchSettings();
    if (!this.hud || !this.map) return;
    const { lat, lon } = this.toLatLon(this.player.x, this.player.y);
    this.streetName = this.findStreet();
    // uiux-hud: the HUD is two clusters. The WORLD cluster (top-left)
    // carries location / clock / weather / power / water / radio /
    // driving / gun — built by worldClusterLines so every line is
    // short by construction and the cluster fits the 360x200 zone at
    // every screen size (see uilayout.ts). The CONTEXT strip
    // (bottom-centre, desktop only) carries the transient prompts
    // (interact / barricade / placing / sneak / panic / alarm) that
    // used to bloat the top-left block. The driving-keys line is gone
    // (it duplicated the hint bar); the timed line is gone (it
    // duplicated the timed progress bar). Debug data stays behind F9.
    const scale = uiScaleFor(this.scale.width, this.scale.height);
    const margin = uiMargin(scale);
    const hudFont = uiFontPx(HUD_FONT_PX, scale);
    // GĐ8: weather / temperature / wetness / power / water / radio
    const { day, hour, minute } = clockParts(this.clockMin);
    const season = this.currentSeason();
    const weather = this.currentWeather();
    const hourNow = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
    const ambient = ambientTemp(season, hourNow, weather);
    const { dayOfMonth, month } = dateOfDay(day);
    const body = bodyStatus(this.bodyTemp);
    const hh = String(hour).padStart(2, '0');
    const mm = String(minute).padStart(2, '0');
    const gun = isGunInst(this.equippedWeapon) ? this.equippedWeapon : null;
    const gd = gun ? itemDef(gun) : null;
    const worldLines = worldClusterLines(
      {
        locationClock: `${this.currentZone === 'hoang_cau' ? 'Hồ Hoàng Cầu, Hà Nội' : ZONES[this.currentZone].name} · Ngày ${day} | ${hh}:${mm}`,
        street: this.streetName,
        weather: WEATHER_NAME[weather],
        tempC: Math.round(ambient),
        season: SEASON_NAME[season],
        date: `${dayOfMonth}/${month}`,
        wetness: Math.round(this.wetness),
        bodyTemp: this.bodyTemp,
        bodyLabel: body.label,
        power: this.isPowerOnNow(),
        water: this.isWaterOnNow(),
        radioOn: this.radioOn,
        broadcast: this.broadcast,
        // GĐ11: the equipped gun's magazine (ammo is the whole point
        // of a gun — the player must see it without opening the bag).
        gun:
          gun && gd
            ? {
                name: gd.name,
                mag: gunAmmo(gun),
                magSize: gd.magSize ?? 0,
                cond: Math.round(gun.condition),
                jammed: gun.jammed ?? false,
                reserve: ammoRounds(this.inventory, gd.ammoId ?? ''),
              }
            : null,
        // GĐ9: driving status (the car replaces the on-foot key hints)
        driving: this.driving
          ? {
              name: CAR_TYPES[this.driving.type].name,
              kmh: Math.round(Math.abs(this.driving.speed) * 3.6),
              started: this.driving.started,
              fuel: Math.floor(this.driving.fuel),
              fuelCap: CAR_TYPES[this.driving.type].fuelCap,
              engine: Math.round(this.driving.engine),
              body: Math.round(this.driving.body),
              flatTires: this.driving.flatTires,
              // GĐ57: per-part condition on the driving HUD
              battery: Math.round(this.driving.battery ?? 100),
              tireWear: Math.round(this.driving.tireWear ?? 100),
              brakes: Math.round(this.driving.brakes ?? 100),
              // GĐ72: broken car window on the driving HUD
              windowBroken: windowBroken(this.driving),
              // GĐ83: rust level on the driving HUD (0 = no rust)
              rust: Math.round(this.driving.rust ?? 0),
              lights: this.driving.lights,
            }
          : null,
        bike: this.ridingBike
          ? {
              name: BIKE_TYPES[this.ridingBike.type].name,
              kmh: Math.round(Math.abs(this.ridingBike.speed) * 3.6),
              isMotor: this.ridingBike.type !== 'bicycle',
              fuel: this.ridingBike.fuel,
              fuelCap: BIKE_TYPES[this.ridingBike.type].fuelCap,
              body: this.ridingBike.body,
            }
          : null,
        floor: this.playerFloor,
      },
      hudFont,
      worldMaxTextW(this.scale.width),
    );
    // Context strip data (transient prompts — desktop only).
    // NOTE: no timed line here — the timed progress bar already
    // shows the action label + %, so the text line would duplicate it.
    const ctxLines = contextStripLines({
      alarm: this.alarms.active !== null,
      interactLabel: this.nearestInteract?.label ?? null,
      dismantleLabel: this.nearestDismantle?.label ?? null,
      barricade: this.nearestBarricade
        ? {
            planks: this.doorPlanks(this.nearestBarricade.bIdx),
            metal: this.doorMetal(this.nearestBarricade.bIdx),
          }
        : null,
      placingLabel: this.placing
        ? this.placing.buildKind === 'wall'
          ? 'tường gỗ'
          : this.placing.buildKind === 'floor'
            ? 'sàn gỗ'
            : this.placing.buildKind === 'crate'
              ? 'thùng gỗ'
              : this.placing.buildKind === 'collector'
                ? 'thùng hứng nước mưa'
                : this.placing.buildKind === 'composter'
                  ? 'thùng ủ phân'
                  : this.placing.buildKind === 'campfire'
                    ? 'lửa trại'
                    : this.placing.buildKind === 'trap_snare'
                      ? 'bẫy dây'
                      : this.placing.buildKind === 'trap_cage'
                        ? 'bẫy lồng'
                        : 'máy phát điện'
        : null,
      inside: this.currentBuilding >= 0,
      floor: this.playerFloor,
      sneaking: this.sneaking,
      panic: this.panic,
    });
    // UI polish: debug overlay (F9, off by default) — FPS, coordinates,
    // map counts. Never shown by default. Appended to the displayed
    // text only, never to the cluster rect (the zone is for the
    // default HUD; debug may overflow it).
    const debugLines: string[] = [];
    if (this.debugHud) {
      const fps = Math.round(this.game.loop.actualFps);
      debugLines.push(
        `FPS ${fps}  |  1:1 (1m = 1m)`,
        `Vị trí: ${lat.toFixed(5)}, ${lon.toFixed(5)}  (x ${this.player.x.toFixed(0)}m, y ${this.player.y.toFixed(0)}m)`,
        `Nhà: ${this.map.meta.counts.buildings}  Đường: ${this.map.meta.counts.roads}  Hồ: ${this.map.meta.counts.water}  POI: ${this.map.meta.counts.pois}`,
      );
    }
    // Anchor to the true corner every frame (guards against any drift).
    // scrollFactor(0) objects are STILL scaled about the viewport centre
    // by the camera zoom, so a naive (10,10) renders at ~(247,132) at
    // zoom 0.75 on 1920x1000. screenToUiPoint inverts that transform.
    // NOTE: getWorldPoint() is the WRONG tool here — it adds the camera
    // scroll, which only applies to world objects (sf=1); for sf=0 UI it
    // would render at S + zoom*scroll (see check_anchor.mjs).
    // uiux-hud: the cluster rects are stored for layoutDimOverlays(),
    // which re-places every UI object each frame (position through
    // screenToUiPoint + scale 1/zoom — the size no longer depends on
    // the camera zoom). The setPosition/setScale calls below keep the
    // objects right on this refresh too.
    const invZ = 1 / (this.cameras.main.zoom || 1);
    this.uiWorldRect = worldClusterRect(worldLines, hudFont, margin);
    this.hud.setFontSize(hudFont);
    const hudPt = this.screenToUiPoint(HUD_X, HUD_Y);
    this.hud.setPosition(hudPt.x, hudPt.y);
    this.hud.setScale(invZ);
    this.hud.setText([...worldLines, ...debugLines].join('\n'));
    // uiux-hud: context strip — the transient prompts, bottom-centre
    // above the hint bar, desktop only (touch has the pills instead).
    this.ctxText.setFontSize(hudFont);
    this.ctxText.setText(ctxLines.join('\n'));
    this.ctxText.setVisible(ctxLines.length > 0 && !this.touchControlsOn);
    // UI polish: bottom hint bar (controls on foot / while driving).
    // Mobile: ẩn khi bật touch (nó liệt kê phím PC, vô dụng trên cảm ứng;
    // nút cảm ứng đã thay thế các phím đó).
    const hintFont = uiFontPx(HINT_FONT_PX, scale);
    this.hintText.setFontSize(hintFont);
    this.hintText.setVisible(!this.touchControlsOn);
    // Anchor the bar's bottom edge 8px above the true screen bottom
    // (same zoom-centre transform as the HUD; the text is centred so
    // its x does not drift, but its y does).
    this.updateMoodlesAndHotbar();
    // GĐ27: nearby vintage landmark signboard when passing iconic Hoàng Cầu places
    if (this.landmarkBannerText && this.mapDetails) {
      const nearPin = findNearestWithin(this.mapDetails.landmarkPins, this.player.x, this.player.y, 26);
      if (nearPin && !this.portraitMode && !this.anyPanelOpen() && !this.gameOver && !this.touchControlsOn && this.scale.width >= 1060) {
        this.landmarkBannerText.setText(`${nearPin.icon} ${nearPin.name}`).setVisible(true);
      } else {
        this.landmarkBannerText.setVisible(false);
      }
    }
    // GĐ30: Hanoi 1993 periodic meta events & survival milestones check
    this.tickMetaEventsAndMilestones();
    const hintPt = this.screenToUiPoint(this.scale.width / 2, this.scale.height - 8);
    this.hintText.setPosition(hintPt.x, hintPt.y);
    this.hintText.setScale(invZ);
    // GĐ11: with a gun equipped, J is "bắn" and R is "nạp đạn" — the
    // hint bar says so (it lies otherwise: "J chém" while holding a gun).
    this.hintText.setText(hintBarText(this.driving !== null, gun !== null, this.scale.width));
    this.uiHintRect = hintBarRect(this.hintText.text, hintFont, this.scale.width, this.scale.height);
    this.uiCtxRect = contextStripRect(ctxLines, hudFont, this.scale.width, this.uiHintRect.y, margin);
    // GĐ2: survival bars as drawn rectangles (top-right panel).
    // UI polish: 360px wide, left-aligned, taller bars (200x16), and
    // the panel height is computed from the ACTUAL info lines — the
    // old code hard-coded 9 lines and the last one clipped, and the
    // right-aligned long lines overflowed the left edge.
    // uiux-hud: the panel is drawn in SCREEN coordinates now (the gfx
    // object sits at the viewport top-left with scale 1/zoom, see
    // layoutDimOverlays) — px/py are screen pixels, the bars render
    // at exactly 200x16 at any camera zoom, and each bar's colour
    // follows the severity of its stat (see statBarColor in
    // uilayout.ts: a critical value turns its bar and number red).
    const panelW = STATS_PANEL_W;
    const px = this.scale.width - margin - panelW;
    const py = margin;
    const barX = px + 64;
    const barW = STATS_BAR_W;
    const stats: [string, number, number, StatId][] = [
      ['Máu', this.health, SURVIVAL.maxHealth, 'health'],
      ['Đói', this.hunger, SURVIVAL.maxHunger, 'hunger'],
      ['Khát', this.thirst, SURVIVAL.maxThirst, 'thirst'],
      ['Mệt', this.fatigue, SURVIVAL.maxFatigue, 'fatigue'],
    ];
    const foodN = this.inventory.countOf('food');
    const waterN = this.inventory.countOf('drink');
    const plankN = countOfDef(this.inventory, 'plank');
    const nailN = countOfDef(this.inventory, 'nails');
    const w = this.inventory.weight;
    const cap = this.inventory.capacity;
    const aliveN = this.zombies.filter((z) => z.state !== 'dying').length;
    // GĐ5: seeds + plots in the right-hand info block
    const seedN = CROP_IDS.reduce((s, cid) => s + countOfDef(this.inventory, CROPS[cid].seedId), 0);
    // GĐ6: wounds + medical status in the right-hand info block
    const woundN = this.medical.wounds.length;
    const woundLine =
      woundN === 0
        ? 'Vết thương: không'
        : `Vết thương: ${woundN}${this.bleeding ? ' (CHẢY MÁU!)' : ''}`;
    const medLine = this.medical.knox
      ? 'NHIỄM TRÙNG ZOMBIE!'
      : this.medical.pain >= MED.painSlowAt
        ? `Đau ${Math.round(this.medical.pain)}`
        : isFoodPoisoned(this.medical)
          ? 'Ngộ độc thực phẩm'
          : 'Sức khỏe: ổn';
    // GĐ7: occupation + best skill in the right-hand info block
    const best = bestSkill(this.character.skills);
    // GĐ9: car supplies in the right-hand info block (folded into the
    // existing lines so the panel does not grow)
    const gasN = countOfDef(this.inventory, 'gasoline');
    const carPartsN = countOfDef(this.inventory, 'car_parts');
    const spareN = countOfDef(this.inventory, 'spare_tire');
    const infoFull = [
      `${this.character.occupation.name}  •  ${SKILL_NAME[best.id]} cấp ${best.level}`,
      `Đồ ăn: ${foodN}   Nước: ${waterN}`,
      `Ván: ${plankN} Đinh: ${nailN} Phụ tùng: ${carPartsN} Lốp dự: ${spareN}`,
      `Túi: ${w.toFixed(1)}/${cap.toFixed(1)} kg${w / cap >= 0.9 ? '  (NẶNG)' : ''}   Xăng: ${gasN} can`,
      `Zombie giết: ${this.kills}`,
      `Zombie còn: ${aliveN}/${this.popCap}`,
      `Hạt: ${seedN}   Luống: ${this.plots.size}`,
      woundLine,
      medLine,
    ];
    // Mobile: stats gọn — chỉ giữ 3 dòng (túi kg, zombie còn, vết thương)
    // để cụm nút phải không chồng bảng; chỉ số phải khớp
    // TOUCH_STATS_INFO_INDEXES trong src/touch.ts.
    const info = this.touchControlsOn
      ? TOUCH_STATS_INFO_INDEXES.map((i) => infoFull[i])
      : infoFull;
    const infoLineH = 20;
    const panelH = 12 + stats.length * STATS_ROW_H + 8 + info.length * infoLineH + 12;
    this.uiStatsRect = statsPanelRect(this.scale.width, margin, panelW, info.length);
    const g = this.statsGfx;
    g.clear();
    g.fillStyle(0x000000, 0.92);
    g.fillRect(px, py, panelW, panelH);
    stats.forEach(([_label, value, max, id], i) => {
      const y = py + 12 + i * STATS_ROW_H;
      const frac = barFrac(value, max);
      const barColor = statBarColor(id, frac);
      const lp = this.screenToUiPoint(px + 12, y + 2);
      this.statsLabels[i].setPosition(lp.x, lp.y).setScale(invZ);
      const vp = this.screenToUiPoint(barX + barW + 10, y + 2);
      this.statsValues[i].setPosition(vp.x, vp.y).setScale(invZ);
      this.statsValues[i].setText(String(Math.round(value)));
      this.statsValues[i].setColor(isStatCritical(id, frac) ? '#ff6a5a' : '#ffffff');
      g.fillStyle(0x222222, 0.9);
      g.fillRect(barX, y + 2, barW, STATS_BAR_H);
      g.fillStyle(barColor, 1);
      g.fillRect(barX, y + 2, Math.round(barW * frac), STATS_BAR_H);
    });
    const ip = this.screenToUiPoint(px + 12, py + 12 + stats.length * STATS_ROW_H + 8);
    this.statsInfo.setPosition(ip.x, ip.y).setScale(invZ);
    this.statsInfo.setText(info.join('\n'));
    // GĐ4: while sleeping, the overlay shows the clock (updates here)
    // GĐ58: and the spot, so the player knows why the night is rough
    // GĐ62: and the alarm hour, so the player knows when the clock rings
    if (this.sleeping) {
      this.sleepText.setText(
        `Đang ngủ (${SLEEP_SPOTS[this.sleepSpot].label})...\n${clockLabel(this.clockMin)}${this.sleepAlarmHour !== null ? ` · báo thức ${String(this.sleepAlarmHour).padStart(2, '0')}:00` : ''}\n(bấm phím bất kỳ để dậy)`,
      );
    }
    // GĐ2: transient notice line. uiux-hud: it sits in the gap between
    // the world cluster and the stats panel (centred, y=8); when the
    // message is too long for that gap it drops below the top zone
    // (y = 216) where it has the full width — it never overlaps either
    // cluster (see check_uiux.mjs).
    const noticeFont = uiFontPx(HUD_FONT_PX, scale);
    if (this.noticeT > 0 && this.notice) {
      this.noticeText.setFontSize(noticeFont);
      const gapW = this.uiStatsRect.x - (HUD_X + this.uiWorldRect.w) - 20;
      const fullW = estimateTextWidth(this.notice, noticeFont);
      const below = fullW > gapW;
      const text = below
        ? truncateToWidth(this.notice, noticeFont, this.scale.width - 2 * margin)
        : this.notice;
      this.noticeText.setText(text);
      const textW = estimateTextWidth(text, noticeFont);
      const ny = below ? TOP_ZONE_BOTTOM + 6 : 8;
      this.uiNoticeRect = { x: (this.scale.width - textW) / 2, y: ny, w: textW, h: uiLineH(noticeFont) };
      this.noticeText.setVisible(true);
    } else {
      this.noticeText.setVisible(false);
      this.uiNoticeRect = { x: 0, y: 0, w: 0, h: 0 };
    }
    // portrait-fix: the HUD refresh re-sets hint/notice visibility
    // above — re-apply the rotate state last so portrait stays clean.
    this.updateRotateOverlay();
  }

  private toLatLon(x: number, y: number): { lat: number; lon: number } {
    const { lat: lat0, lon: lon0 } = this.map.meta.centre;
    return {
      lat: lat0 - y / 110540,
      lon: lon0 + x / (111320 * Math.cos((lat0 * Math.PI) / 180)),
    };
  }

  private findStreet(): string {
    const { x, y } = this.player;
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    let best = { d: Infinity, name: '' };
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.roadGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const s of list) {
          const r = this.map.roads[s.road];
          if (!r.name) continue;
          const [x1, y1] = r.pts[s.seg];
          const [x2, y2] = r.pts[s.seg + 1];
          const d = distToSegment(x, y, x1, y1, x2, y2) - r.w / 2;
          if (d < best.d) best = { d, name: r.name };
        }
      }
    }
    return best.d < 4 ? best.name : '';
  }
}
