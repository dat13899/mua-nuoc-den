// Types for the real-map JSON produced by scripts/fetch-osm-map.py.
// Scale: 1 unit = 1 meter, origin = bbox centre (x = east, y = south).

export interface MapBuilding {
  /** footprint polygon, closed, [x, y] meters */
  poly: [number, number][];
  /** estimated height in meters */
  h: number;
  /** simplified category: house | apartments | commercial | school | industrial | hospital | religious | government */
  cat: string;
  /** raw OSM building tag value (or 'ms_footprint') */
  type: string;
  /** optional building name from OSM */
  name?: string;
  /** optional data source marker ('ms' for Microsoft Global ML Building Footprints) */
  src?: 'ms';
}

export interface MapLanduse {
  poly: [number, number][];
  kind: 'park' | 'grass' | 'pitch' | 'parking' | 'cemetery' | 'plaza' | 'construction';
  name?: string;
}

export interface MapRailway {
  pts: [number, number][];
  name?: string;
  /** true for elevated metro/viaduct tracks (e.g. Hanoi Metro Line 2A) */
  elevated?: boolean;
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
  /** inner ring islands (e.g. Hồ Hoàng Cầu island, Đảo Ngọc) */
  holes?: [number, number][][];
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
    counts: {
      buildings: number;
      osmBuildings?: number;
      msBuildings?: number;
      roads: number;
      water: number;
      pois: number;
      landuse?: number;
      railways?: number;
    };
  };
  buildings: MapBuilding[];
  roads: MapRoad[];
  water: MapWater[];
  pois: MapPoi[];
  landuse?: MapLanduse[];
  railways?: MapRailway[];
}
