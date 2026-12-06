// GĐ64: zone transfer — the player state a district hop must carry.
//
// AUDIT (2026-12-07): scene.restart() re-runs create(), which resets
// the whole character to fresh. travelToZone used to carry only
// runSeed / clock / health / hunger / thirst / fatigue / medical /
// skills / inventory / kills / booksRead / vhsWatched / milestones /
// extraction / challengeMode — so crossing into Bạch Mai / Phố Cổ /
// Ga Hà Nội silently cured boredom + unhappiness + stress +
// discomfort, ended a Smoker's withdrawal, washed the blood off,
// sobered you up (GĐ65: drunkenness), reset weight to the trait
// start (80 kg, or 55/105/110), cleared muscle strain, forgot the
// newspaper + magazines, lost the interrupted-read progress and the
// alarm hour, zeroed panic, reset body temp to 37° + wetness to 0,
// switched the handheld radio off, and re-rolled the helicopter
// schedule back to event 1. This module is the pure, testable half
// of the fix: collect the character slice at the portal, restore it
// (sanitized, through the same *FromSave validators the save loader
// uses) on the other side. MapScene wires it in travelToZone /
// applyZoneTransfer. All times here are ABSOLUTE game-minutes, so
// the +15 min travel cost in travelToZone applies naturally (a beta
// dose with 30 min left has 15 left on arrival; withdrawal advances
// 15 min — exactly as if the player had walked).
//
// ONE SURVIVOR BY ACCIDENT: `meds` was never reset in create(), so
// it survived restarts through Phaser field persistence, not through
// the transfer. It is carried explicitly now, so the behaviour is
// intentional and tested instead of an accident of restart semantics.
//
// PRESERVED WITHOUT A FIELD: erosion stage is a pure function of the
// day survived (clockMin is carried, and rebuildErosion + the
// tickClock hook re-derive it); difficulty + the character choice
// (traits / occupation) live in the registry and survive the restart.
//
// NOT CARRIED, BY DESIGN — zones reset on visit (only the explored
// fog + map notes persist, via sessionStorage). Everything below is
// per-district world state, not character state:
// zombies / hordes / pickups / ground items / containers + loot /
// doors / interiors / barricades / built structures / farm plots /
// generators / motion sensors / corpses / campfires / traps / cars /
// bikes / fuel pumps / house alarms / windows / sheet ropes /
// safehouses / colony (the claimed building is in one district) /
// NPCs / legacy zombies / bunkers / siege state. Weather + power /
// water shutoffs re-derive deterministically from runSeed. Sneaking
// is a stance, not state; the timed action + sleep are transient
// (you cannot transfer mid-action); the co-op session disconnects
// (network session); the car stays behind (cars are world state —
// arriving on foot is the existing behaviour); lastAutosaveHour and
// the shutoff-announcement flags are transient watermarks.

import { bloodFromSave, freshBloodState, type BloodState } from './blood';
import { exerciseFromSave, freshExerciseState, type ExerciseState } from './exercise';
import { deserializeFlight, serializeFlight, type HeliFlightState } from './helicopter';
import { freshMoodState, moodFromSave, type MoodState } from './moodles';
import { freshMedsState, medsFromSave, type MedsState } from './meds';
import { freshPressSave, pressFromSave, type MagazinesRead, type PressSave } from './press';
import { sleepFromSave } from './sleep';
import { freshSmokingState, smokingFromSave, type SmokingState } from './smoking';
import { freshWeightState, weightFromSave, type WeightState } from './weight';
import { alcoholFromSave, freshAlcoholState, type AlcoholState } from './alcohol';

/** The character-state slice a district hop must carry (live shapes). */
export interface ZoneTransferCharacter {
  mood: MoodState;
  smoking: SmokingState;
  blood: BloodState;
  weight: WeightState;
  meds: MedsState;
  /** GĐ65: drunkenness — a district hop must not sober you up. */
  alcohol: AlcoholState;
  exercise: ExerciseState;
  roughNights: number;
  press: PressSave;
  readProgress: Record<string, number>;
  vhsProgress: Record<string, number>;
  panic: number;
  bodyTemp: number;
  wetness: number;
  radioOn: boolean;
  radioMin: number;
  heliNextMin: number;
  heliNextIndex: number;
  heliWarned: boolean;
  heliFlight: HeliFlightState | null;
}

/** Fresh (new-run) character slice — the restore fallback. */
export function freshTransferCharacter(): ZoneTransferCharacter {
  return {
    mood: freshMoodState(),
    smoking: freshSmokingState(),
    blood: freshBloodState(),
    weight: freshWeightState(),
    meds: freshMedsState(),
    alcohol: freshAlcoholState(),
    exercise: freshExerciseState(),
    roughNights: 0,
    press: freshPressSave(),
    readProgress: {},
    vhsProgress: {},
    panic: 0,
    bodyTemp: 37,
    wetness: 0,
    radioOn: false,
    radioMin: 0,
    // GĐ12: 0 means "event due now" — the same fallback the save
    // loader uses for an already-passed event hour (tickHelicopter
    // starts it at once). A real payload always carries the true
    // schedule (collect writes it in the same session).
    heliNextMin: 0,
    heliNextIndex: 0,
    heliWarned: false,
    heliFlight: null,
  };
}

function clampNum(v: unknown, lo: number, hi: number, dflt: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return dflt;
  return Math.max(lo, Math.min(hi, v));
}

/** Deep-copy the live character slice into a JSON-safe payload. */
export function collectTransferCharacter(s: ZoneTransferCharacter): ZoneTransferCharacter {
  const strain: ExerciseState['strain'] = {};
  for (const [k, v] of Object.entries(s.exercise.strain)) {
    if (v) strain[k as keyof ExerciseState['strain']] = { ...v };
  }
  return {
    mood: { ...s.mood },
    smoking: { ...s.smoking },
    blood: { ...s.blood },
    weight: { ...s.weight },
    meds: { ...s.meds },
    alcohol: { ...s.alcohol },
    exercise: { strain, progress: { ...s.exercise.progress } },
    roughNights: s.roughNights,
    press: {
      newspaperRead: s.press.newspaperRead,
      magazinesRead: { ...s.press.magazinesRead } as MagazinesRead,
      progress: { ...s.press.progress },
      alarmHour: s.press.alarmHour,
    },
    readProgress: { ...s.readProgress },
    vhsProgress: { ...s.vhsProgress },
    panic: s.panic,
    bodyTemp: s.bodyTemp,
    wetness: s.wetness,
    radioOn: s.radioOn,
    radioMin: s.radioMin,
    heliNextMin: s.heliNextMin,
    heliNextIndex: s.heliNextIndex,
    heliWarned: s.heliWarned,
    heliFlight: s.heliFlight ? serializeFlight(s.heliFlight) : null,
  };
}

/**
 * Sanitize an unknown payload back into a character slice. Every
 * subsystem goes through its own *FromSave validator (the same one
 * the save loader uses), so a corrupt / hand-edited payload can
 * never break the run — bad fields fall back to fresh defaults.
 */
export function restoreTransferCharacter(v: unknown): ZoneTransferCharacter {
  const out = freshTransferCharacter();
  if (!v || typeof v !== 'object') return out;
  const o = v as Partial<ZoneTransferCharacter>;
  out.mood = moodFromSave(o.mood);
  out.smoking = smokingFromSave(o.smoking);
  out.blood = bloodFromSave(o.blood);
  out.weight = weightFromSave(o.weight);
  out.meds = medsFromSave(o.meds);
  out.alcohol = alcoholFromSave(o.alcohol);
  out.exercise = exerciseFromSave(o.exercise);
  out.roughNights = sleepFromSave(
    typeof o.roughNights === 'number' ? { roughNights: o.roughNights } : undefined,
  ).roughNights;
  out.press = pressFromSave(o.press);
  if (o.readProgress && typeof o.readProgress === 'object') {
    for (const [k, val] of Object.entries(o.readProgress)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        out.readProgress[k] = Math.max(0, Math.min(1, val));
      }
    }
  }
  if (o.vhsProgress && typeof o.vhsProgress === 'object') {
    for (const [k, val] of Object.entries(o.vhsProgress)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        out.vhsProgress[k] = Math.max(0, Math.min(1, val));
      }
    }
  }
  out.panic = clampNum(o.panic, 0, 100, 0);
  // Body temp has no clamp in the save validator either (any finite
  // number loads as-is); wetness is a 0..1 fraction.
  out.bodyTemp = typeof o.bodyTemp === 'number' && Number.isFinite(o.bodyTemp) ? o.bodyTemp : 37;
  out.wetness = clampNum(o.wetness, 0, 1, 0);
  out.radioOn = o.radioOn === true;
  out.radioMin = clampNum(o.radioMin, 0, Number.MAX_SAFE_INTEGER, 0);
  out.heliNextMin = clampNum(o.heliNextMin, 0, Number.MAX_SAFE_INTEGER, 0);
  out.heliNextIndex = Math.max(0, Math.floor(clampNum(o.heliNextIndex, 0, Number.MAX_SAFE_INTEGER, 0)));
  out.heliWarned = o.heliWarned === true;
  out.heliFlight = deserializeFlight(o.heliFlight);
  return out;
}
