// Entry point for the radio-forecast node self-check: re-exports only
// what check_radioforecast3d.mjs needs (kept separate so the other
// checks don't pay for bundling three.js).
export {
  RADIO3D, buildBroadcastText, buildForecast, deserializeRadio,
  feelsLikeC, forecastRainFlipped, forecastRainWillFall, freshRadio3d,
  hashDay, heliWillFly, isForecastSlot, minutesToNextForecastSlot, pickBroadcastKind,
  rainWillFall, registerRadioHourly, serializeRadio, tempBandForC,
  tickRadio,
} from '../src/renderer3d/radio3d';
export type { Forecast3D, RadioCtx, RadioState3D } from '../src/renderer3d/radio3d';
export {
  siegeWillHappen, stormWillHappen,
} from '../src/renderer3d/siege3d';
export {
  onHour, runHourlyCallbacks,
} from '../src/renderer3d/clock3d';
export { freshEscape3d } from '../src/renderer3d/escape3d';
