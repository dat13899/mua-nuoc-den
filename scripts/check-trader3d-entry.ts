// Entry point for the trader-3D node self-check: re-exports only
// what check_trader3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export {
  TRADER3D, TRADER_ACCEPTED_PAYMENT, TRADER_ITEMS, TRADER_SPOTS,
  TRADER_STOCK_RULES, TRADER_VALUE, applyTradeToStock, checkTrade,
  deserializeTrader, ensureTraderForDay, freshTrader3d,
  isFairTrade, resolveTraderAnchor, rollTraderStock,
  serializeTrader, traderSpotIndexForDay, traderValue,
} from '../src/renderer3d/trader3d';
export type { TraderAnchorInput, TraderState3D, TraderStockEntry, TradeLine } from '../src/renderer3d/trader3d';
