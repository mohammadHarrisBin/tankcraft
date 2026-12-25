export type PlaceableCategory = 'hardscape' | 'plants' | 'decor';
export type LiveCategory = 'fish' | 'crew';
export type ItemCategory = PlaceableCategory | LiveCategory;
export type Category = ItemCategory;

export type Grain = 'fine' | 'medium' | 'coarse';

export type ModelKind =
  | 'driftwood'
  | 'branch'
  | 'rock'
  | 'mountain'
  | 'stonePile'
  | 'stem'
  | 'carpet'
  | 'moss'
  | 'fern'
  | 'floating'
  | 'decorStone'
  | 'cave'
  | 'vase'
  | 'pillar'
  | 'orb'
  | 'tetra'
  | 'guppy'
  | 'angelfish'
  | 'gourami'
  | 'shrimp'
  | 'snail'
  | 'otocinclus'
  | 'photo';

export interface CatalogItem {
  id: string;
  name: string;
  category: ItemCategory;
  model: ModelKind;
  /** Price in the catalog currency. Per item for placed items, per creature for livestock. */
  price: number;
  /** Approximate size in cm: [width, height, depth]. */
  size: [number, number, number];
  color: string;
  secondaryColor?: string;
  accentColor?: string;
  description?: string;
  custom?: boolean;
  /** Links a photo cutout item to its saved image in the photo asset library. */
  photoId?: string;
}

export interface PhotoAsset {
  id: string;
  name: string;
  /** Compressed WebP (or PNG) data URL, max 1024 px on the long side. */
  image: string;
  width: number;
  height: number;
  bytes: number;
  createdAt: string;
}

export interface SubstrateOption {
  id: string;
  name: string;
  /** Price per square metre of tank footprint, based on a 4 cm bed. */
  pricePerM2: number;
  colors: string[];
  defaultColor: string;
  defaultGrain: Grain;
  custom?: boolean;
}

export interface GlassOption {
  id: string;
  name: string;
  price: number;
  description?: string;
}

export interface SupportOption {
  id: string;
  name: string;
  pricePerCm: number;
  description?: string;
}

export interface LightingOption {
  id: string;
  name: string;
  price: number;
  description?: string;
}

export interface BackgroundOption {
  id: string;
  name: string;
  color: string;
  price: number;
}

export interface TankPreset {
  id: string;
  name: string;
  length: number;
  width: number;
  height: number;
  tagline: string;
}

export interface Catalog {
  version: number;
  brandName: string;
  currency: string;
  tank: {
    basePrice: number;
    pricePerLitre: number;
  };
  glass: GlassOption[];
  supports: SupportOption[];
  lightings: LightingOption[];
  backgrounds: BackgroundOption[];
  substrates: SubstrateOption[];
  items: CatalogItem[];
  labourFee: number;
  deliveryFee: number;
}

export interface TankConfig {
  length: number;
  width: number;
  height: number;
  glassId: string;
  supportId: string;
  lightingId: string;
  backgroundId: string;
}

export interface SubstrateConfig {
  substrateId: string;
  color: string;
  grain: Grain;
}

export interface PlacedItem {
  id: string;
  catalogId: string;
  /** Centimetres from the tank centre. */
  x: number;
  z: number;
  /** Degrees, around the vertical axis. */
  rotation: number;
  /** Uniform scale, 0.4 to 2. */
  scale: number;
}

export interface Design {
  id: string;
  name: string;
  tank: TankConfig;
  substrate: SubstrateConfig;
  items: PlacedItem[];
  /** Fish counts keyed by catalog item id. */
  fish: Record<string, number>;
  /** Clean-up crew counts keyed by catalog item id. */
  crew: Record<string, number>;
  showFish: boolean;
  showCrew: boolean;
  includeLabour: boolean;
  includeDelivery: boolean;
  createdAt: string;
}

export interface SavedProject {
  id: string;
  name: string;
  savedAt: string;
  design: Design;
}

export type CameraView = 'hero' | 'front' | 'top' | 'side';

export type AiMode = 'auto' | 'edits' | 'generations';

export type AiProvider = 'openai' | 'openrouter' | 'custom';

export interface AiSettings {
  provider: AiProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
  size: string;
  mode: AiMode;
}

export type ModalName = 'quote' | 'projects' | 'settings' | 'ai' | null;

export type PhotoCategory = 'hardscape' | 'plants' | 'decor';

export type SettingsTab = 'studio' | 'tank' | 'substrate' | 'library' | 'ai';

export type PanelTab = 'tank' | 'scape' | 'fish' | 'cost';

export type ToastTone = 'info' | 'success' | 'error';
