// Entry point for the siege-3D node self-check: re-exports only
// what check_siege3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export {
  SIEGE3D, STORM3D, deserializeSiege, freshSiege3d,
  lightningFleeTarget, lightningStrikesThisHour, pickSiegeSpot,
  pickSiegeSpots, serializeSiege, siegeNightOngoing,
  siegeShouldDisperse, siegeSize, siegeWillHappen,
  stormBarrelFillMult, stormHearingRadius, stormRainsAllDay,
  stormWillHappen,
} from '../src/renderer3d/siege3d';
export type { SiegeState3D } from '../src/renderer3d/siege3d';
export {
  RADIO3D, buildBroadcastText, deserializeRadio, freshRadio3d,
  hashDay, heliWillFly, pickBroadcastKind, rainWillFall,
  supplyDropWillHappen, tickRadio,
} from '../src/renderer3d/radio3d';
export type { RadioCtx, RadioState3D } from '../src/renderer3d/radio3d';
export { erosionStageForDay3D } from '../src/renderer3d/forage3d';
export {
  RAINBARREL3D, fillBarrelRain, newRainBarrel3D, tickRainBarrels,
} from '../src/renderer3d/rainbarrel3d';
export { ZombieAi3D } from '../src/renderer3d/zombieAi3d';
