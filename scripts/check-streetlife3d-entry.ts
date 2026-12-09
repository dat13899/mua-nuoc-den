// Entry point for the streetlife node self-check (đợt 16): re-exports
// only what check_streetlife3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export { planCityDetails, planStreetDetails, buildCity3D, CANOPY_COLORS } from '../src/renderer3d/cityMesh';
export type { CityTreeSpot, CityDetails, StreetDetails } from '../src/renderer3d/cityMesh';
export {
  connectPowerWires,
  isBigJunction,
  moonPosition,
  patrolTargetFor,
  pickTrafficLights,
  scoreJunctions,
  starPositions,
  trafficLightCorners,
  trafficLightPhase,
  MOON_DIR,
  MOON_DIST,
  MOON_SIZE,
  NPC_PATROL_RADIUS,
  NPC_PATROL_SPEED,
  NPC_PATROL_WAIT_MAX,
  NPC_PATROL_WAIT_MIN,
  POWER_POLE_H,
  POWER_POLE_MAX,
  POWER_POLE_MIN_GAP,
  POWER_POLE_MIN_HALF_W,
  POWER_POLE_MIN_JUNCTION,
  POWER_POLE_OFFSET,
  POWER_POLE_SPACING,
  POWER_WIRE_MAX_SPAN,
  POWER_WIRE_SAG,
  STAR_COUNT,
  STAR_DOME_R,
  STAR_MIN_Y,
  STAR_SEED,
  TRAFFIC_CORNER_OFFSET,
  TRAFFIC_GREEN_MIN,
  TRAFFIC_LAMP_DIM,
  TRAFFIC_LAMP_LIT,
  TRAFFIC_LAMP_Y,
  TRAFFIC_LIGHT_CYCLE_MIN,
  TRAFFIC_LIGHT_MAX,
  TRAFFIC_MIN_HALF_W,
  TRAFFIC_MIN_MAX_HALF_W,
  TRAFFIC_MIN_WIDE_ROADS,
  TRAFFIC_POLE_H,
  TRAFFIC_RED_MIN,
  TRAFFIC_YELLOW_MIN,
} from '../src/renderer3d/streetlife3d';
export type { PowerPole, PowerWire, TrafficLightSpot, TrafficPhase } from '../src/renderer3d/streetlife3d';
export { distToSegment, pointInPoly, mulberry32 } from '../src/iso';
export { insideAnyWater, insideAnyBuilding } from '../src/zombies';
