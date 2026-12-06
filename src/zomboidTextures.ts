// GĐ41 — Project Zomboid 2.5D Architecture & Surface Details:
// Ambient Occlusion (AO) wall contact shadows, damp mossy plinths, floor-slab cornices,
// corrugated metal / terracotta tiled roofs, road curbs & Hanoi 1993 patterned interior tiles.
// Pure TypeScript (no Phaser) so it can be unit-checked from Node.

export type ZomboidRoofStyle = 'terracotta_tiles' | 'corrugated_metal' | 'concrete_parapet';
export type InteriorFloorPattern = 'bong_checkered' | 'terrazzo_speck' | 'wood_plank';

export interface ZomboidBuildingSpec {
  roofStyle: ZomboidRoofStyle;
  /** Height (m) of the damp moss/grime band along the bottom of every wall. */
  plinthHeightM: number;
  /** Subtle wall grime colour (darker than wall). */
  plinthColor: number;
  /** Horizontal floor-slab ledge heights (m) for multi-story buildings. */
  corniceHeightsM: number[];
  /** Ambient Occlusion ground shadow alpha along wall foot. */
  aoAlpha: number;
  /** Roof rib/tile line colour + spacing (m). */
  roofPatternColor: number;
  roofPatternSpacingM: number;
  /** Whether building has Hanoi 1993 green wooden louvered shutters. */
  greenShutters: boolean;
}

export interface RoadCurbSpec {
  hasCurb: boolean;
  curbWidthM: number;
  curbColor: number;
  laneDash: boolean;
  wetReflectivity: number;
}

export interface InteriorFloorSpec {
  pattern: InteriorFloorPattern;
  tileSizeM: number;
  primaryColor: number;
  secondaryColor: number;
  groutColor: number;
}

/**
 * Deterministic Zomboid-style architectural weathering & detail spec for one OSM building.
 * Keeps colours strictly in the muted Project Zomboid palette (no bright/neon channels).
 */
export function buildingZomboidDetail(bIdx: number, cat: string, heightM: number): ZomboidBuildingSpec {
  const h = (((bIdx + 1) * 2654435761) >>> 0);
  let roofStyle: ZomboidRoofStyle = 'concrete_parapet';
  if (cat === 'school' || cat === 'religious' || (cat === 'residential' && heightM <= 7 && h % 3 === 0)) {
    roofStyle = 'terracotta_tiles';
  } else if (cat === 'commercial' || cat === 'industrial' || (cat === 'residential' && h % 3 === 1)) {
    roofStyle = 'corrugated_metal';
  }

  const corniceHeightsM: number[] = [];
  for (let z = 3.2; z < heightM - 0.8; z += 3.1) {
    corniceHeightsM.push(Math.round(z * 10) / 10);
  }

  const roofPatternColor =
    roofStyle === 'terracotta_tiles'
      ? 0x5c2e22
      : roofStyle === 'corrugated_metal'
        ? 0x3b4852
        : 0x52524c;

  return {
    roofStyle,
    plinthHeightM: Math.min(0.75, Math.max(0.45, heightM * 0.12)),
    plinthColor: 0x383a34,
    corniceHeightsM,
    aoAlpha: 0.24,
    roofPatternColor,
    roofPatternSpacingM: roofStyle === 'terracotta_tiles' ? 1.1 : roofStyle === 'corrugated_metal' ? 0.85 : 2.5,
    greenShutters: cat === 'residential' || cat === 'apartments' || cat === 'school',
  };
}

/** Concrete curb bevel, lane markings & rain wetness reflectivity by OSM road type. */
export function roadCurbStyle(roadType: string): RoadCurbSpec {
  if (roadType === 'primary' || roadType === 'primary_link') {
    return { hasCurb: true, curbWidthM: 0.55, curbColor: 0x7c7b72, laneDash: true, wetReflectivity: 1.0 };
  }
  if (roadType === 'secondary' || roadType === 'secondary_link') {
    return { hasCurb: true, curbWidthM: 0.45, curbColor: 0x74736b, laneDash: true, wetReflectivity: 0.9 };
  }
  if (roadType === 'tertiary' || roadType === 'residential') {
    return { hasCurb: true, curbWidthM: 0.3, curbColor: 0x68675f, laneDash: false, wetReflectivity: 0.72 };
  }
  return { hasCurb: false, curbWidthM: 0, curbColor: 0x5c5b55, laneDash: false, wetReflectivity: 0.4 };
}

/** Hanoi 1993 patterned indoor flooring (gạch bông / đá mài terrazzo / sàn gỗ) for cutaway interiors. */
export function zomboidInteriorFloorSpec(cat: string, bIdx: number): InteriorFloorSpec {
  if (cat === 'hospital' || cat === 'clinic' || cat === 'school') {
    return {
      pattern: 'terrazzo_speck',
      tileSizeM: 1.2,
      primaryColor: 0x9aa29c,
      secondaryColor: 0x89928c,
      groutColor: 0x626a65,
    };
  }
  if (cat === 'commercial' || cat === 'apartments' || bIdx % 2 === 0) {
    // Classic Hanoi 1993 "gạch bông" checkerboard (muted ochre & slate green)
    return {
      pattern: 'bong_checkered',
      tileSizeM: 1.0,
      primaryColor: 0xa49a82,
      secondaryColor: 0x6e786c,
      groutColor: 0x4f524a,
    };
  }
  return {
    pattern: 'wood_plank',
    tileSizeM: 0.9,
    primaryColor: 0x846c50,
    secondaryColor: 0x765f44,
    groutColor: 0x4c3c2a,
  };
}
