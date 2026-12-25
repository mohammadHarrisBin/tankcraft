import { DEFAULT_BRAND_NAME } from '../config/brand';
import type {
  BackgroundOption,
  Catalog,
  CatalogItem,
  Design,
  GlassOption,
  Grain,
  ItemCategory,
  LightingOption,
  ModelKind,
  PlaceableCategory,
  SubstrateOption,
  SupportOption,
  TankPreset,
} from '../types';

export const TANK_LIMITS = {
  length: { min: 20, max: 200 },
  width: { min: 20, max: 80 },
  height: { min: 20, max: 90 },
  scale: { min: 0.4, max: 2 },
  items: 80,
  liveCount: 30,
} as const;

export const SUBSTRATE_DEPTH_CM = 4;
export const SUBSTRATE_DEPTH_WORLD = 0.4;
export const CM_TO_WORLD = 0.1;

export const TANK_PRESETS: TankPreset[] = [
  { id: 'nano', name: 'Nano', length: 30, width: 20, height: 20, tagline: 'Desk companion' },
  { id: 'cube30', name: '30 cm Cube', length: 30, width: 30, height: 30, tagline: 'Little cube, big charm' },
  { id: 'tank60', name: '60 cm Classic', length: 60, width: 30, height: 35, tagline: 'The planted sweet spot' },
  { id: 'tank90', name: '90 cm Panorama', length: 90, width: 40, height: 45, tagline: 'Room for a landscape' },
  { id: 'tank120', name: '120 cm Statement', length: 120, width: 45, height: 50, tagline: 'A living centrepiece' },
];

export const GRAIN_OPTIONS: { id: Grain; name: string; hint: string }[] = [
  { id: 'fine', name: 'Fine', hint: 'Soft, dense look' },
  { id: 'medium', name: 'Medium', hint: 'Balanced texture' },
  { id: 'coarse', name: 'Coarse', hint: 'Bold pebbles' },
];

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  hardscape: 'Hardscape',
  plants: 'Plants',
  decor: 'Decor',
  fish: 'Fish',
  crew: 'Clean-up crew',
};

export const PLACEABLE_CATEGORIES: PlaceableCategory[] = ['hardscape', 'plants', 'decor'];
export const LIVE_CATEGORIES: ItemCategory[] = ['fish', 'crew'];

export const CATEGORY_GROUPS: Record<PlaceableCategory, { key: string; label: string }[]> = {
  hardscape: [
    { key: 'photo', label: 'Your photo assets' },
    { key: 'driftwood', label: 'Driftwood & branches' },
    { key: 'rocks', label: 'Rocks & stone' },
  ],
  plants: [
    { key: 'photo', label: 'Your photo assets' },
    { key: 'stem', label: 'Stem plants' },
    { key: 'carpet', label: 'Carpet' },
    { key: 'moss', label: 'Moss' },
    { key: 'fern', label: 'Ferns' },
    { key: 'floating', label: 'Floating' },
  ],
  decor: [
    { key: 'photo', label: 'Your photo assets' },
    { key: 'all', label: 'Ornaments' },
  ],
};

export const MODELS_BY_CATEGORY: Record<ItemCategory, { value: ModelKind; label: string }[]> = {
  hardscape: [
    { value: 'rock', label: 'Rock' },
    { value: 'stonePile', label: 'Stone pile' },
    { value: 'driftwood', label: 'Driftwood' },
    { value: 'branch', label: 'Branching wood' },
    { value: 'mountain', label: 'Mountain set' },
  ],
  plants: [
    { value: 'stem', label: 'Stem plant' },
    { value: 'carpet', label: 'Carpet patch' },
    { value: 'moss', label: 'Moss' },
    { value: 'fern', label: 'Fern' },
    { value: 'floating', label: 'Floating plant' },
  ],
  decor: [
    { value: 'decorStone', label: 'Polished stone' },
    { value: 'vase', label: 'Ceramic vase' },
    { value: 'pillar', label: 'Mini ruins' },
    { value: 'orb', label: 'Glass orb' },
    { value: 'cave', label: 'Cave' },
  ],
  fish: [
    { value: 'tetra', label: 'Tetra' },
    { value: 'guppy', label: 'Guppy' },
    { value: 'gourami', label: 'Gourami' },
    { value: 'angelfish', label: 'Angelfish' },
  ],
  crew: [
    { value: 'shrimp', label: 'Shrimp' },
    { value: 'snail', label: 'Snail' },
    { value: 'otocinclus', label: 'Otocinclus' },
  ],
};

export const DEFAULT_CATALOG: Catalog = {
  version: 1,
  brandName: DEFAULT_BRAND_NAME,
  currency: 'S$',
  tank: {
    basePrice: 48,
    pricePerLitre: 2.4,
  },
  glass: [
    { id: 'rimless', name: 'Rimless, low-iron glass', price: 0, description: 'Crystal-clear edges' },
    { id: 'blackSilicone', name: 'Black silicone', price: 18, description: 'Dark seams that hide algae' },
    { id: 'rimmed', name: 'Rimmed', price: 12, description: 'Classic black trim' },
  ],
  supports: [
    { id: 'none', name: 'No support', pricePerCm: 0, description: 'Place it on your own furniture' },
    { id: 'cabinet', name: 'Cabinet', pricePerCm: 5.5, description: 'Matte walnut cabinet with doors' },
    { id: 'stand', name: 'Open stand', pricePerCm: 2.2, description: 'Slim black steel stand' },
  ],
  lightings: [
    { id: 'none', name: 'No light', price: 0 },
    { id: 'clip', name: 'Clip-on LED', price: 38, description: 'Compact light for nano tanks' },
    { id: 'slim', name: 'Slim LED bar', price: 68, description: 'Even light, clean look' },
    { id: 'pro', name: 'Plant Pro LED', price: 128, description: 'Full spectrum for dense planting' },
  ],
  backgrounds: [
    { id: 'midnight', name: 'Midnight', color: '#071c24', price: 0 },
    { id: 'ocean', name: 'Deep Ocean', color: '#0b3444', price: 8 },
    { id: 'mist', name: 'Mist', color: '#45636a', price: 6 },
    { id: 'frost', name: 'Frosted film', color: '#9ab8b6', price: 18 },
    { id: 'blackout', name: 'Blackout', color: '#05090b', price: 4 },
  ],
  substrates: [
    {
      id: 'soil',
      name: 'Aqua Soil',
      pricePerM2: 120,
      colors: ['#2a211b', '#3a2d23', '#49382b', '#1e1c1b'],
      defaultColor: '#2a211b',
      defaultGrain: 'medium',
    },
    {
      id: 'sand',
      name: 'River Sand',
      pricePerM2: 85,
      colors: ['#d8c39a', '#c2a878', '#ead9b6', '#9b8768'],
      defaultColor: '#d8c39a',
      defaultGrain: 'fine',
    },
    {
      id: 'gravel',
      name: 'Natural Gravel',
      pricePerM2: 70,
      colors: ['#6d6a63', '#8a7c68', '#4d5254', '#b6a88e'],
      defaultColor: '#6d6a63',
      defaultGrain: 'coarse',
    },
    {
      id: 'ivory',
      name: 'Ivory Sand',
      pricePerM2: 110,
      colors: ['#ece4d2', '#dfd2b9', '#f4eee0'],
      defaultColor: '#ece4d2',
      defaultGrain: 'fine',
    },
  ],
  items: [
    // Hardscape
    {
      id: 'spider-driftwood',
      name: 'Spider Driftwood',
      category: 'hardscape',
      model: 'driftwood',
      price: 68,
      size: [30, 34, 20],
      color: '#6b4630',
      secondaryColor: '#8f6549',
      description: 'Sweeping centrepiece wood · about 34 cm tall',
    },
    {
      id: 'ghost-driftwood',
      name: 'Ghost Driftwood',
      category: 'hardscape',
      model: 'driftwood',
      price: 48,
      size: [20, 26, 15],
      color: '#a08c75',
      secondaryColor: '#c8b59c',
      description: 'Pale, weathered accent wood',
    },
    {
      id: 'manzanita-branch',
      name: 'Manzanita Branch',
      category: 'hardscape',
      model: 'branch',
      price: 46,
      size: [36, 40, 14],
      color: '#7d4b33',
      secondaryColor: '#a86f51',
      description: 'Fine branching silhouette for the background',
    },
    {
      id: 'seiryu-stone',
      name: 'Seiryu Stone',
      category: 'hardscape',
      model: 'rock',
      price: 24,
      size: [18, 15, 14],
      color: '#737d82',
      secondaryColor: '#a6b0b2',
      description: 'Blue-grey stone with pale veins',
    },
    {
      id: 'dragon-stone',
      name: 'Dragon Stone',
      category: 'hardscape',
      model: 'rock',
      price: 28,
      size: [20, 17, 16],
      color: '#8b6d57',
      secondaryColor: '#b89574',
      description: 'Warm, deeply textured stone',
    },
    {
      id: 'lava-rock',
      name: 'Lava Rock',
      category: 'hardscape',
      model: 'rock',
      price: 18,
      size: [16, 13, 13],
      color: '#3d4145',
      secondaryColor: '#62686d',
      description: 'Porous dark rock, ideal for moss',
    },
    {
      id: 'mountain-set',
      name: 'Mountain Stone Set',
      category: 'hardscape',
      model: 'mountain',
      price: 78,
      size: [42, 34, 26],
      color: '#727b7d',
      secondaryColor: '#a0a59d',
      description: 'A layered group of three peaks',
    },
    {
      id: 'river-stones',
      name: 'River Stone Pile',
      category: 'hardscape',
      model: 'stonePile',
      price: 36,
      size: [30, 11, 20],
      color: '#86857d',
      secondaryColor: '#b6ab97',
      description: 'Rounded stones for a natural path',
    },
    {
      id: 'slate-stack',
      name: 'Slate Stack',
      category: 'hardscape',
      model: 'stonePile',
      price: 42,
      size: [24, 19, 15],
      color: '#4c5054',
      secondaryColor: '#787e83',
      description: 'Layered slate for a tall accent',
    },
    // Plants
    {
      id: 'rotala-green',
      name: 'Rotala Green',
      category: 'plants',
      model: 'stem',
      price: 18,
      size: [17, 30, 12],
      color: '#4c9a56',
      secondaryColor: '#82c873',
      description: 'Bunch · tall background stem plant',
    },
    {
      id: 'ludwigia-red',
      name: 'Ludwigia Red',
      category: 'plants',
      model: 'stem',
      price: 22,
      size: [16, 26, 12],
      color: '#9d463a',
      secondaryColor: '#d68450',
      description: 'Bunch · warm red accent for contrast',
    },
    {
      id: 'cabomba-feather',
      name: 'Cabomba Feather',
      category: 'plants',
      model: 'stem',
      price: 20,
      size: [17, 33, 12],
      color: '#3d9668',
      secondaryColor: '#86cba0',
      description: 'Bunch · soft feathery fronds',
    },
    {
      id: 'monte-carlo',
      name: 'Monte Carlo Carpet',
      category: 'plants',
      model: 'carpet',
      price: 26,
      size: [24, 4, 18],
      color: '#3f8f50',
      secondaryColor: '#85c465',
      description: 'Patch · low, bright green carpet',
    },
    {
      id: 'dwarf-hairgrass',
      name: 'Dwarf Hairgrass',
      category: 'plants',
      model: 'carpet',
      price: 24,
      size: [22, 6, 18],
      color: '#5b9c45',
      secondaryColor: '#a6cf6c',
      description: 'Patch · fine grass-like blades',
    },
    {
      id: 'moss-ball',
      name: 'Moss Ball',
      category: 'plants',
      model: 'moss',
      price: 24,
      size: [14, 12, 13],
      color: '#477b3f',
      secondaryColor: '#7cae5b',
      description: 'Round, fluffy accent for the foreground',
    },
    {
      id: 'moss-clump',
      name: 'Moss Clump',
      category: 'plants',
      model: 'moss',
      price: 30,
      size: [22, 10, 16],
      color: '#3f7645',
      secondaryColor: '#72a964',
      description: 'Low spreading moss for wood and stone',
    },
    {
      id: 'java-fern',
      name: 'Java Fern',
      category: 'plants',
      model: 'fern',
      price: 22,
      size: [22, 24, 20],
      color: '#3b8050',
      secondaryColor: '#76bb6e',
      description: 'Rosette · arching fronds for mid-ground',
    },
    {
      id: 'amazon-sword',
      name: 'Amazon Sword',
      category: 'plants',
      model: 'fern',
      price: 28,
      size: [27, 30, 22],
      color: '#4b9852',
      secondaryColor: '#91cd7e',
      description: 'Rosette · broad leaves, strong focal plant',
    },
    {
      id: 'frogbit',
      name: 'Frogbit',
      category: 'plants',
      model: 'floating',
      price: 16,
      size: [18, 5, 14],
      color: '#5c9e4b',
      secondaryColor: '#9dce6e',
      description: 'Floating · rests on the waterline',
    },
    // Decor
    {
      id: 'moon-stone',
      name: 'Moon Stone',
      category: 'decor',
      model: 'decorStone',
      price: 18,
      size: [13, 9, 10],
      color: '#c9c2b5',
      secondaryColor: '#827b72',
      description: 'Smooth pale accent stone',
    },
    {
      id: 'obsidian-duo',
      name: 'Obsidian Duo',
      category: 'decor',
      model: 'decorStone',
      price: 22,
      size: [15, 10, 10],
      color: '#262c30',
      secondaryColor: '#55727c',
      description: 'Glossy black stones',
    },
    {
      id: 'rock-cave',
      name: 'Rock Cave',
      category: 'decor',
      model: 'cave',
      price: 48,
      size: [24, 17, 19],
      color: '#6d655b',
      secondaryColor: '#9a9183',
      description: 'A hideaway for fish and shrimp',
    },
    {
      id: 'ceramic-amphora',
      name: 'Ceramic Amphora',
      category: 'decor',
      model: 'vase',
      price: 32,
      size: [11, 21, 11],
      color: '#d3af7e',
      secondaryColor: '#8f6b47',
      description: 'Hand-thrown amphora ornament',
    },
    {
      id: 'mini-ruins',
      name: 'Mini Ruins',
      category: 'decor',
      model: 'pillar',
      price: 36,
      size: [17, 18, 9],
      color: '#b9b3a5',
      secondaryColor: '#8b8579',
      description: 'Weathered column pair',
    },
    {
      id: 'glass-orb',
      name: 'Glass Orb',
      category: 'decor',
      model: 'orb',
      price: 24,
      size: [10, 10, 10],
      color: '#45c6c1',
      secondaryColor: '#d5f6f2',
      description: 'Hand-blown glass accent',
    },
    // Fish
    {
      id: 'neon-tetra',
      name: 'Neon Tetra',
      category: 'fish',
      model: 'tetra',
      price: 4.5,
      size: [3.2, 1.5, 0.8],
      color: '#2ec4e6',
      accentColor: '#ef4e45',
      secondaryColor: '#c3dfe8',
      description: 'Lively schooler · about 3 cm',
    },
    {
      id: 'sunset-guppy',
      name: 'Sunset Guppy',
      category: 'fish',
      model: 'guppy',
      price: 6,
      size: [3.8, 2.1, 0.8],
      color: '#f28b3c',
      accentColor: '#ffd36a',
      secondaryColor: '#ffb36b',
      description: 'Colourful fins · about 4 cm',
    },
    {
      id: 'silver-angelfish',
      name: 'Silver Angelfish',
      category: 'fish',
      model: 'angelfish',
      price: 16,
      size: [8, 11, 2.6],
      color: '#cfd8dc',
      accentColor: '#3a454d',
      secondaryColor: '#f1e7c8',
      description: 'Elegant centrepiece · about 8 cm',
    },
    {
      id: 'honey-gourami',
      name: 'Honey Gourami',
      category: 'fish',
      model: 'gourami',
      price: 9,
      size: [5.2, 3.3, 1.5],
      color: '#e7a04a',
      accentColor: '#b3412e',
      secondaryColor: '#f5cf8a',
      description: 'Calm, curious swimmer · about 5 cm',
    },
    // Clean-up crew
    {
      id: 'cherry-shrimp',
      name: 'Red Cherry Shrimp',
      category: 'crew',
      model: 'shrimp',
      price: 4,
      size: [2.6, 1.5, 0.9],
      color: '#c7362f',
      accentColor: '#ff9b86',
      secondaryColor: '#f1b6a5',
      description: 'Algae grazer · about 3 cm',
    },
    {
      id: 'nerite-snail',
      name: 'Nerite Snail',
      category: 'crew',
      model: 'snail',
      price: 4.5,
      size: [2.2, 2, 2.2],
      color: '#8c6b3f',
      accentColor: '#d8b169',
      secondaryColor: '#3f3a33',
      description: 'Glass and leaf cleaner',
    },
    {
      id: 'otocinclus',
      name: 'Otocinclus',
      category: 'crew',
      model: 'otocinclus',
      price: 7.5,
      size: [4.2, 1.9, 1.3],
      color: '#8a8170',
      accentColor: '#ded4bf',
      secondaryColor: '#403c35',
      description: 'Quiet algae eater · about 4 cm',
    },
  ],
  labourFee: 0,
  deliveryFee: 45,
};

/** A virtual substrate option. It is always available and never stored in the catalog. */
export const NO_SUBSTRATE_ID = 'none';
export const NO_SUBSTRATE: SubstrateOption = {
  id: NO_SUBSTRATE_ID,
  name: 'No substrate',
  pricePerM2: 0,
  colors: [],
  defaultColor: '#000000',
  defaultGrain: 'medium',
};

export function hasSubstrateBed(design: Design): boolean {
  return design.substrate.substrateId !== NO_SUBSTRATE_ID;
}

export const DEMO_DESIGN_ITEMS: Omit<import('../types').PlacedItem, 'id'>[] = [
  { catalogId: 'mountain-set', x: -19, z: -6.5, rotation: 8, scale: 0.8 },
  { catalogId: 'spider-driftwood', x: -3, z: -3, rotation: -12, scale: 0.8 },
  { catalogId: 'manzanita-branch', x: 15, z: -8, rotation: 160, scale: 0.66 },
  { catalogId: 'seiryu-stone', x: 10, z: -1, rotation: 28, scale: 0.72 },
  { catalogId: 'dragon-stone', x: 20, z: 3, rotation: 110, scale: 0.62 },
  { catalogId: 'lava-rock', x: -10, z: 2, rotation: 65, scale: 0.56 },
  { catalogId: 'rotala-green', x: -25, z: -9, rotation: 0, scale: 0.9 },
  { catalogId: 'rotala-green', x: -25, z: 0, rotation: 130, scale: 0.72 },
  { catalogId: 'ludwigia-red', x: -14, z: -10, rotation: 80, scale: 0.88 },
  { catalogId: 'cabomba-feather', x: 22, z: -10, rotation: 15, scale: 0.82 },
  { catalogId: 'java-fern', x: 7, z: -5.5, rotation: -25, scale: 0.8 },
  { catalogId: 'amazon-sword', x: 16.5, z: -4.5, rotation: 150, scale: 0.68 },
  { catalogId: 'monte-carlo', x: -21, z: 7, rotation: 12, scale: 0.62 },
  { catalogId: 'dwarf-hairgrass', x: 18, z: 7.5, rotation: -8, scale: 0.62 },
  { catalogId: 'moss-ball', x: 2.5, z: 5.5, rotation: 0, scale: 0.72 },
  { catalogId: 'moss-clump', x: -6, z: -8.5, rotation: 20, scale: 0.7 },
  { catalogId: 'frogbit', x: -11, z: 0, rotation: 20, scale: 0.72 },
  { catalogId: 'frogbit', x: 12, z: 2, rotation: 140, scale: 0.6 },
  { catalogId: 'ceramic-amphora', x: -8, z: 7.5, rotation: 25, scale: 0.62 },
  { catalogId: 'moon-stone', x: 9, z: 8, rotation: 40, scale: 0.62 },
];

export function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createBlankDesign(name = 'Untitled aquascape'): Design {
  return {
    id: makeId('design'),
    name,
    tank: {
      length: 60,
      width: 30,
      height: 35,
      glassId: 'rimless',
      supportId: 'cabinet',
      lightingId: 'slim',
      backgroundId: 'midnight',
    },
    substrate: {
      substrateId: 'soil',
      color: '#2a211b',
      grain: 'medium',
    },
    items: [],
    fish: {},
    crew: {},
    showFish: true,
    showCrew: true,
    includeLabour: false,
    includeDelivery: true,
    createdAt: new Date().toISOString(),
  };
}

/** A fresh, empty tank: 60 cm preset size, no substrate, no items and no livestock. */
export function createEmptyTankDesign(name = 'New tank'): Design {
  const design = createBlankDesign(name);
  design.substrate = {
    substrateId: NO_SUBSTRATE_ID,
    color: '#000000',
    grain: 'medium',
  };
  return design;
}

export function createDemoDesign(): Design {
  const design = createBlankDesign('Riverbend Lounge');
  design.items = DEMO_DESIGN_ITEMS.map((item, index) => ({
    ...item,
    id: `demo-${index + 1}`,
  }));
  design.fish = {
    'neon-tetra': 9,
    'sunset-guppy': 3,
    'honey-gourami': 2,
  };
  design.crew = {
    'cherry-shrimp': 4,
    'nerite-snail': 2,
    otocinclus: 2,
  };
  return design;
}

export function getSubstrate(catalog: Catalog, id: string): SubstrateOption {
  if (id === NO_SUBSTRATE_ID) return NO_SUBSTRATE;
  // A removed or unknown bed behaves like an empty tank (bare glass bottom).
  return catalog.substrates.find((substrate) => substrate.id === id) ?? NO_SUBSTRATE;
}

export function getGlass(catalog: Catalog, id: string): GlassOption {
  return catalog.glass.find((option) => option.id === id) ?? catalog.glass[0];
}

export function getSupport(catalog: Catalog, id: string): SupportOption {
  return catalog.supports.find((option) => option.id === id) ?? catalog.supports[0];
}

export function getLighting(catalog: Catalog, id: string): LightingOption {
  return catalog.lightings.find((option) => option.id === id) ?? catalog.lightings[0];
}

export function getBackground(catalog: Catalog, id: string): BackgroundOption {
  return catalog.backgrounds.find((option) => option.id === id) ?? catalog.backgrounds[0];
}

export function getCatalogItem(catalog: Catalog, id: string): CatalogItem | undefined {
  return catalog.items.find((item) => item.id === id);
}

export function findPreset(length: number, width: number, height: number): TankPreset | undefined {
  return TANK_PRESETS.find(
    (preset) => preset.length === length && preset.width === width && preset.height === height,
  );
}

export function cloneCatalog(catalog: Catalog): Catalog {
  return JSON.parse(JSON.stringify(catalog)) as Catalog;
}

/** Basic runtime check for saved or imported catalogs. */
export function isCatalog(value: unknown): value is Catalog {
  if (!value || typeof value !== 'object') return false;
  const c = value as Partial<Catalog>;
  return (
    typeof c.currency === 'string' &&
    !!c.tank &&
    typeof c.tank.basePrice === 'number' &&
    typeof c.tank.pricePerLitre === 'number' &&
    Array.isArray(c.glass) &&
    c.glass.length > 0 &&
    Array.isArray(c.supports) &&
    c.supports.some((support) => support.id === 'none') &&
    Array.isArray(c.lightings) &&
    c.lightings.length > 0 &&
    Array.isArray(c.backgrounds) &&
    c.backgrounds.length > 0 &&
    Array.isArray(c.substrates) &&
    Array.isArray(c.items) &&
    typeof c.labourFee === 'number' &&
    typeof c.deliveryFee === 'number'
  );
}
