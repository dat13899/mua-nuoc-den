// Types for the real-map JSON produced by scripts/fetch-osm-map.py.
// Scale: 1 unit = 1 meter, origin = bbox centre (x = east, y = south).

export interface MapBuilding {
  /** footprint polygon, closed, [x, y] meters */
  poly: [number, number][];
  /** estimated height in meters */
  h: number;
  /** simplified category: house | apartments | commercial | school | industrial */
  cat: string;
  /** raw OSM building tag value */
  type: string;
}

export interface MapRoad {
  /** polyline, [x, y] meters */
  pts: [number, number][];
  /** width in meters */
  w: number;
  /** OSM highway type */
  type: string;
  /** street name (may be empty) */
  name: string;
}

export interface MapWater {
  poly: [number, number][];
  name: string;
}

export interface MapPoi {
  x: number;
  y: number;
  kind: string;
  name: string;
}

export interface GameMap {
  meta: {
    name: string;
    bbox: { south: number; west: number; north: number; east: number };
    centre: { lat: number; lon: number };
    scale: string;
    counts: { buildings: number; roads: number; water: number; pois: number };
  };
  buildings: MapBuilding[];
  roads: MapRoad[];
  water: MapWater[];
  pois: MapPoi[];
}
