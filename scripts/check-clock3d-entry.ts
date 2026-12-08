// Entry point for the S7 hourly-registry node self-check:
// re-exports only what check_clock3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js via world3d /
// weather3d).
export {
  dailyEntryIds, hourlyEntryIds, onDay, onHour, runHourlyCallbacks,
} from '../src/renderer3d/clock3d';
export {
  registerLightningHourly, registerSkyHourly,
} from '../src/renderer3d/weather3d';
export {
  freshSiege3d, lightningStrikesThisHour, registerSiegeHourly,
  siegeWillHappen, stormWillHappen,
} from '../src/renderer3d/siege3d';
export { registerHelicopterHourly } from '../src/renderer3d/world3d';
export {
  freshEscape3d, isFlightDay, registerEscapeHourly,
} from '../src/renderer3d/escape3d';
export { newDog3D, registerDogHourly } from '../src/renderer3d/dog3d';
export { registerCatHourly } from '../src/renderer3d/cat3d';
export { registerChickenHourly } from '../src/renderer3d/chicken3d';
export {
  freshRadio3d, heliWillFly, rainWillFall, registerRadioHourly,
} from '../src/renderer3d/radio3d';
export { buildForecast } from '../src/renderer3d/radio3d';
export { initZombiePop, registerZombiePopHourly } from '../src/renderer3d/zombiePop3d';
export { registerPowerHourly } from '../src/renderer3d/power3d';
export { registerColdHourly } from '../src/renderer3d/cold3d';
export { registerSurvivorHourly } from '../src/renderer3d/survivor3d';
export { registerFireHourly } from '../src/renderer3d/fire3d';
export { registerTreeFireHourly } from '../src/renderer3d/lightningfire3d';
export { registerMarketHourly } from '../src/renderer3d/market3d';
export { registerBlackMarketHourly } from '../src/renderer3d/blackmarket3d';
export { registerPreserveHourly } from '../src/renderer3d/preserve3d';
export { registerCarPartsHourly } from '../src/renderer3d/carparts3d';