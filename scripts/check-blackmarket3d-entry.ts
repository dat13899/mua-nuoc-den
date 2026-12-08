// Entry point for the black market node self-check: re-exports only
// what check_blackmarket3d.mjs needs (kept separate so the other
// checks don't pay for bundling three.js).
export {
  BLACKMARKET_SPOT, BLACKMARKET_STOCK_RULES, BLACKMARKET_VALUE,
  BLACKMARKET3D, ambushNight, blackMarketValue, checkBlackMarketTrade,
  deserializeBlackMarket, ensureBlackMarketForNight,
  freshBlackMarket3d, isBlackMarketNight, isBlackMarketOpen,
  nightKeyForHour, registerBlackMarketHourly, registerBlackMarketInteracts,
  registerBlackMarketSave, resolveBlackMarketAnchor, rollBlackMarketStock,
  serializeBlackMarket, shakedownDemand, tryBlackMarketInteract3D,
} from '../src/renderer3d/blackmarket3d';
export type {
  BlackMarketAnchor, BlackMarketHourlyHost, BlackMarketInteractHost,
  BlackMarketSaveHost, BlackMarketState3D,
} from '../src/renderer3d/blackmarket3d';
export {
  onHour, runHourlyCallbacks,
} from '../src/renderer3d/clock3d';
export {
  TRADER_SPOTS, checkTrade, traderValue,
} from '../src/renderer3d/trader3d';
