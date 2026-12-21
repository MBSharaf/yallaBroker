/**
 * Verified luminous, sunlit & warm-lit luxury architectural photography curated from Pinterest
 * (`https://i.pinimg.com/...`) for realistic real-estate showcase across projects, units,
 * developer profiles, communities, and the spatial studio hero.
 */
export const PINTEREST_ARCHITECTURE = {
  // 1. Hero Modern White Villas with Warm Lighting & Glowing Infinity Pools
  villaHeroTwilight: 'https://i.pinimg.com/736x/2d/85/05/2d85053e0f8569e51309897cb173fdeb.jpg',
  villaGoldenSunset: 'https://i.pinimg.com/736x/76/9b/09/769b0934605d0a08262a86df1b8f701a.jpg',
  villaGlassPavilion: 'https://i.pinimg.com/736x/4f/0a/a8/4f0aa8425982b1ac1a56272904b7a412.jpg',

  // 2. Bright Luxury Residential Compounds & Contemporary Apartment Facades
  compoundCurvedGarden: 'https://i.pinimg.com/736x/6f/66/45/6f6645dfae63aa3f96933d4f0f6755a8.jpg',
  compoundWarmLouvers: 'https://i.pinimg.com/736x/b0/1b/2b/b01b2b438fed8807eab5b1f71780ea64.jpg',
  compoundCreamStone: 'https://i.pinimg.com/736x/09/e8/31/09e831823d2ebae617576094da20a303.jpg',

  // 3. Sunlit Mediterranean Coastal Beachfront Resorts (Ras El Hekma)
  coastalInfinitySea: 'https://i.pinimg.com/736x/92/70/23/927023541d91ae218b9783417d9d332a.jpg',
  coastalArchedLanterns: 'https://i.pinimg.com/1200x/ae/12/2f/ae122f8e8f62ab33169807d8f57903be.jpg',
  coastalTieredGolden: 'https://i.pinimg.com/736x/db/57/05/db570521c150c6c6cb595a0841cb5900.jpg',

  // 4. Luminous Glass Business Hubs & Commercial Plazas
  hubCurvedAtrium: 'https://i.pinimg.com/1200x/13/bf/52/13bf5223ca063b2e16a784dcc2e3ba22.jpg',
  hubWhiteLedPlaza: 'https://i.pinimg.com/1200x/5c/0a/9e/5c0a9edf6b23db8811c6c64aec0452a5.jpg',
  hubGoldenGlassTower: 'https://i.pinimg.com/736x/ca/5e/2c/ca5e2c2efb41dd7f096f62e8eaf75471.jpg',

  // 5. Bright Sunlit Luxury Interiors & Warm Cove-Lit Penthouses
  interiorSunbeams: 'https://i.pinimg.com/1200x/d7/13/58/d7135895522d9c83547e2501e4a5020a.jpg',
  interiorPenthouseCove: 'https://i.pinimg.com/736x/d6/56/bd/d656bdec16e064b5ef8c386382b1e90d.jpg',
  interiorCoastalPanoramic: 'https://i.pinimg.com/736x/bf/d6/ef/bfd6efb83b1547e01605b8470c8a4f21.jpg',
} as const;

export const PROJECT_COVER_BY_ID: Record<string, string> = {
  'p-palm-crest': PINTEREST_ARCHITECTURE.villaHeroTwilight,
  'p-sidi-cove': PINTEREST_ARCHITECTURE.coastalInfinitySea,
  'p-crest-hub': PINTEREST_ARCHITECTURE.hubCurvedAtrium,
};

export const PROJECT_GALLERY_BY_ID: Record<string, readonly [string, string, string]> = {
  'p-palm-crest': [
    PINTEREST_ARCHITECTURE.villaHeroTwilight,
    PINTEREST_ARCHITECTURE.compoundWarmLouvers,
    PINTEREST_ARCHITECTURE.interiorPenthouseCove,
  ],
  'p-sidi-cove': [
    PINTEREST_ARCHITECTURE.coastalInfinitySea,
    PINTEREST_ARCHITECTURE.coastalArchedLanterns,
    PINTEREST_ARCHITECTURE.interiorCoastalPanoramic,
  ],
  'p-crest-hub': [
    PINTEREST_ARCHITECTURE.hubCurvedAtrium,
    PINTEREST_ARCHITECTURE.hubWhiteLedPlaza,
    PINTEREST_ARCHITECTURE.hubGoldenGlassTower,
  ],
};

export const UNIT_PHOTO_BY_ID: Record<string, string> = {
  'u-1': PINTEREST_ARCHITECTURE.interiorSunbeams,
  'u-2': PINTEREST_ARCHITECTURE.villaGlassPavilion,
  'u-3': PINTEREST_ARCHITECTURE.interiorPenthouseCove,
  'u-4': PINTEREST_ARCHITECTURE.compoundCurvedGarden,
  'u-5': PINTEREST_ARCHITECTURE.interiorCoastalPanoramic,
  'u-6': PINTEREST_ARCHITECTURE.coastalArchedLanterns,
  'u-7': PINTEREST_ARCHITECTURE.hubWhiteLedPlaza,
  'u-8': PINTEREST_ARCHITECTURE.hubGoldenGlassTower,
};

const FALLBACK_COVERS = [
  PINTEREST_ARCHITECTURE.villaHeroTwilight,
  PINTEREST_ARCHITECTURE.coastalInfinitySea,
  PINTEREST_ARCHITECTURE.hubCurvedAtrium,
  PINTEREST_ARCHITECTURE.compoundWarmLouvers,
  PINTEREST_ARCHITECTURE.villaGoldenSunset,
] as const;

const FALLBACK_UNITS = [
  PINTEREST_ARCHITECTURE.interiorSunbeams,
  PINTEREST_ARCHITECTURE.interiorPenthouseCove,
  PINTEREST_ARCHITECTURE.villaGlassPavilion,
  PINTEREST_ARCHITECTURE.interiorCoastalPanoramic,
  PINTEREST_ARCHITECTURE.compoundCreamStone,
] as const;

function hashIndex(seed: string, mod: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % mod;
}

export function resolveProjectPhoto(projectId: string, projectType?: number): string {
  const direct = PROJECT_COVER_BY_ID[projectId];
  if (direct) return direct;
  if (projectType === 5) return PINTEREST_ARCHITECTURE.coastalInfinitySea;
  if (projectType === 2 || projectType === 3 || projectType === 4) {
    return PINTEREST_ARCHITECTURE.hubCurvedAtrium;
  }
  return FALLBACK_COVERS[hashIndex(projectId, FALLBACK_COVERS.length)] ?? PINTEREST_ARCHITECTURE.villaHeroTwilight;
}

export function resolveProjectGallery(projectId: string): readonly [string, string, string] {
  return (
    PROJECT_GALLERY_BY_ID[projectId] ?? [
      resolveProjectPhoto(projectId),
      PINTEREST_ARCHITECTURE.compoundWarmLouvers,
      PINTEREST_ARCHITECTURE.interiorPenthouseCove,
    ]
  );
}

export function resolveUnitPhoto(unitId: string, projectId?: string): string {
  const direct = UNIT_PHOTO_BY_ID[unitId];
  if (direct) return direct;
  if (projectId === 'p-sidi-cove') return PINTEREST_ARCHITECTURE.interiorCoastalPanoramic;
  if (projectId === 'p-crest-hub') return PINTEREST_ARCHITECTURE.hubWhiteLedPlaza;
  return FALLBACK_UNITS[hashIndex(unitId, FALLBACK_UNITS.length)] ?? PINTEREST_ARCHITECTURE.interiorSunbeams;
}
