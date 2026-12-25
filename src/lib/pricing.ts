import {
  CM_TO_WORLD,
  NO_SUBSTRATE_ID,
  PLACEABLE_CATEGORIES,
  findPreset,
  getBackground,
  getCatalogItem,
  getGlass,
  getLighting,
  getSubstrate,
  getSupport,
} from '../data/catalog';
import type { Catalog, Design, ItemCategory, PlaceableCategory, PlacedItem } from '../types';

export type CostGroupKey =
  | 'tank'
  | 'substrate'
  | 'hardscape'
  | 'plants'
  | 'decor'
  | 'livestock'
  | 'fees';

export interface QuoteLine {
  id: string;
  label: string;
  detail?: string;
  amount: number;
  group: CostGroupKey;
}

export interface QuoteGroup {
  key: CostGroupKey;
  label: string;
  amount: number;
  lines: QuoteLine[];
}

export interface Quote {
  currency: string;
  litres: number;
  areaM2: number;
  groups: QuoteGroup[];
  total: number;
  itemCount: number;
  liveCount: number;
}

const GROUP_LABELS: Record<CostGroupKey, string> = {
  tank: 'Tank & options',
  substrate: 'Substrate',
  hardscape: 'Hardscape',
  plants: 'Plants',
  decor: 'Decor & extras',
  livestock: 'Fish & clean-up crew',
  fees: 'Labour & delivery',
};

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number, currency: string): string {
  const safe = roundMoney(amount);
  const text = safe.toLocaleString('en-SG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency}${text}`;
}

/** Short price for cards: drops ".00" for whole amounts. */
export function formatPriceShort(amount: number, currency: string): string {
  const safe = roundMoney(amount);
  const text = Number.isInteger(safe)
    ? safe.toLocaleString('en-SG')
    : safe.toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currency}${text}`;
}

export function formatLitres(litres: number): string {
  const rounded = Math.round(litres * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} L`;
}

export function formatDimensions(length: number, width: number, height: number): string {
  return `${length} × ${width} × ${height} cm`;
}

export function tankLitres(length: number, width: number, height: number): number {
  return (length * width * height) / 1000;
}

export function tankFootprintArea(length: number, width: number): number {
  return (length / 100) * (width / 100);
}

/** World-space half extents of the tank interior, used for clamping items. */
export function tankHalfExtents(design: Design): { x: number; z: number } {
  return {
    x: (design.tank.length * CM_TO_WORLD) / 2,
    z: (design.tank.width * CM_TO_WORLD) / 2,
  };
}

/** Clamp a placement to the inside of the glass, in centimetres from centre. */
export function clampPlacement(design: Design, x: number, z: number): { x: number; z: number } {
  const margin = 2;
  const maxX = Math.max(0, design.tank.length / 2 - margin);
  const maxZ = Math.max(0, design.tank.width / 2 - margin);
  return {
    x: Math.round(Math.min(maxX, Math.max(-maxX, x)) * 10) / 10,
    z: Math.round(Math.min(maxZ, Math.max(-maxZ, z)) * 10) / 10,
  };
}

/**
 * Build the full, live price breakdown.
 * Every amount is rounded to cents before it is added, so the quote adds up exactly.
 */
export function calculateQuote(design: Design, catalog: Catalog): Quote {
  const { tank, substrate: substrateConfig } = design;
  const litresRaw = tankLitres(tank.length, tank.width, tank.height);
  const litres = roundMoney(litresRaw);
  const areaM2 = tankFootprintArea(tank.length, tank.width);
  const lines: QuoteLine[] = [];

  // Tank and options
  const preset = findPreset(tank.length, tank.width, tank.height);
  const glass = getGlass(catalog, tank.glassId);
  const support = getSupport(catalog, tank.supportId);
  const lighting = getLighting(catalog, tank.lightingId);
  const background = getBackground(catalog, tank.backgroundId);

  lines.push({
    id: 'tank',
    label: `${preset ? preset.name : 'Custom'} glass tank`,
    detail: `${formatDimensions(tank.length, tank.width, tank.height)} · ${formatLitres(litres)}`,
    amount: roundMoney(catalog.tank.basePrice + catalog.tank.pricePerLitre * litresRaw),
    group: 'tank',
  });

  lines.push({
    id: 'tank-glass',
    label: glass.name,
    detail: glass.description ?? 'Glass style',
    amount: roundMoney(glass.price),
    group: 'tank',
  });

  if (support.id !== 'none' || support.pricePerCm > 0) {
    lines.push({
      id: 'tank-support',
      label: support.name,
      detail:
        support.pricePerCm > 0
          ? `${tank.length} cm × ${formatMoney(support.pricePerCm, catalog.currency)}/cm`
          : support.description ?? 'Support',
      amount: roundMoney(support.pricePerCm * tank.length),
      group: 'tank',
    });
  }

  if (lighting.id !== 'none' || lighting.price > 0) {
    lines.push({
      id: 'tank-lighting',
      label: `${lighting.name}`,
      detail: lighting.description ?? 'Lighting',
      amount: roundMoney(lighting.price),
      group: 'tank',
    });
  }

  lines.push({
    id: 'tank-background',
    label: `${background.name} background`,
    detail: 'Back panel finish',
    amount: roundMoney(background.price),
    group: 'tank',
  });

  // Substrate is priced by footprint area. No substrate adds no line and no cost.
  const substrate = getSubstrate(catalog, substrateConfig.substrateId);
  if (substrate.id !== NO_SUBSTRATE_ID) {
    lines.push({
      id: 'substrate',
      label: `${substrate.name} substrate`,
      detail: `${areaM2.toFixed(2)} m² × ${formatMoney(substrate.pricePerM2, catalog.currency)}/m² · 4 cm bed`,
      amount: roundMoney(areaM2 * substrate.pricePerM2),
      group: 'substrate',
    });
  }

  // Placed items, grouped by category and catalog item.
  const itemCountByCategory: Record<ItemCategory, number> = {
    hardscape: 0,
    plants: 0,
    decor: 0,
    fish: 0,
    crew: 0,
  };
  const placedCounts = new Map<string, number>();
  for (const placed of design.items) {
    const item = getCatalogItem(catalog, placed.catalogId);
    if (!item || item.category === 'fish' || item.category === 'crew') continue;
    placedCounts.set(item.id, (placedCounts.get(item.id) ?? 0) + 1);
    itemCountByCategory[item.category] += 1;
  }

  const addCategoryLines = (category: ItemCategory, group: CostGroupKey) => {
    for (const item of catalog.items) {
      if (item.category !== category) continue;
      const count = placedCounts.get(item.id) ?? 0;
      if (count === 0) continue;
      lines.push({
        id: `item-${item.id}`,
        label: count > 1 ? `${item.name} × ${count}` : item.name,
        detail:
          count > 1
            ? `${count} × ${formatMoney(item.price, catalog.currency)} each`
            : item.description,
        amount: roundMoney(item.price * count),
        group,
      });
    }
  };

  for (const category of PLACEABLE_CATEGORIES) {
    addCategoryLines(category, category);
  }

  // Livestock, only for counts above zero.
  let liveCount = 0;
  const liveLines: QuoteLine[] = [];
  for (const item of catalog.items) {
    if (item.category !== 'fish' && item.category !== 'crew') continue;
    const counts = item.category === 'fish' ? design.fish : design.crew;
    const count = Math.max(0, Math.floor(counts[item.id] ?? 0));
    if (count === 0) continue;
    liveCount += count;
    liveLines.push({
      id: `live-${item.id}`,
      label: item.name,
      detail: `${count} × ${formatMoney(item.price, catalog.currency)} each`,
      amount: roundMoney(item.price * count),
      group: 'livestock',
    });
  }
  lines.push(...liveLines);

  // Optional fees, shown only when enabled and above zero.
  if (design.includeLabour && catalog.labourFee > 0) {
    lines.push({
      id: 'fee-labour',
      label: 'Labour & installation',
      detail: 'Aquascaping and setup on site',
      amount: roundMoney(catalog.labourFee),
      group: 'fees',
    });
  }
  if (design.includeDelivery && catalog.deliveryFee > 0) {
    lines.push({
      id: 'fee-delivery',
      label: 'Delivery & handover',
      detail: 'Local delivery and tank handover',
      amount: roundMoney(catalog.deliveryFee),
      group: 'fees',
    });
  }

  const groupOrder: CostGroupKey[] = [
    'tank',
    'substrate',
    'hardscape',
    'plants',
    'decor',
    'livestock',
    'fees',
  ];
  const groups: QuoteGroup[] = groupOrder
    .map((key) => {
      const groupLines = lines.filter((line) => line.group === key);
      return {
        key,
        label: GROUP_LABELS[key],
        lines: groupLines,
        amount: roundMoney(groupLines.reduce((sum, line) => sum + line.amount, 0)),
      };
    })
    .filter((group) => group.lines.length > 0);

  return {
    currency: catalog.currency,
    litres,
    areaM2: Math.round(areaM2 * 10000) / 10000,
    groups,
    total: roundMoney(groups.reduce((sum, group) => sum + group.amount, 0)),
    itemCount: itemCountByCategory.hardscape + itemCountByCategory.plants + itemCountByCategory.decor,
    liveCount,
  };
}

export type CostSummary = Record<CostGroupKey, number>;

export function quoteByCategory(quote: Quote): CostSummary {
  const summary: CostSummary = {
    tank: 0,
    substrate: 0,
    hardscape: 0,
    plants: 0,
    decor: 0,
    livestock: 0,
    fees: 0,
  };
  for (const group of quote.groups) {
    summary[group.key] = group.amount;
  }
  return summary;
}

/** Human-readable list of what is in the tank, used for the AI prompt and quotes. */
export function describeAquascape(design: Design, catalog: Catalog): string[] {
  const lines: string[] = [];
  const preset = findPreset(design.tank.length, design.tank.width, design.tank.height);
  const glass = getGlass(catalog, design.tank.glassId);
  const support = getSupport(catalog, design.tank.supportId);
  const lighting = getLighting(catalog, design.tank.lightingId);
  const background = getBackground(catalog, design.tank.backgroundId);
  const substrate = getSubstrate(catalog, design.substrate.substrateId);

  lines.push(
    `Tank: ${preset ? preset.name : 'custom'} glass aquarium, ${design.tank.length} cm wide × ${design.tank.width} cm deep × ${design.tank.height} cm tall (${formatLitres(tankLitres(design.tank.length, design.tank.width, design.tank.height))}), ${glass.name.toLowerCase()} style.`,
  );
  lines.push(
    `Support: ${support.id === 'none' ? 'sits on a minimal dark surface with no cabinet' : support.name}. Lighting: ${lighting.name}. Background: ${background.name.toLowerCase()} (${background.color}).`,
  );
  if (substrate.id === NO_SUBSTRATE_ID) {
    lines.push('Substrate: none. The tank has a bare glass bottom with no sand, gravel or soil.');
  } else {
    lines.push(
      `Substrate: ${substrate.name.toLowerCase()} in ${describeColour(design.substrate.color)} with a ${design.substrate.grain} grain, about 4 cm deep.`,
    );
  }

  const byId = new Map<string, { item: ReturnType<typeof getCatalogItem>; count: number; placed: PlacedItem[] }>();
  for (const placed of design.items) {
    const item = getCatalogItem(catalog, placed.catalogId);
    if (!item) continue;
    const entry = byId.get(item.id) ?? { item, count: 0, placed: [] };
    entry.count += 1;
    entry.placed.push(placed);
    byId.set(item.id, entry);
  }
  const describeSpot = (placed: PlacedItem) => {
    const horizontal = placed.x < -design.tank.length * 0.12 ? 'left' : placed.x > design.tank.length * 0.12 ? 'right' : 'centre';
    const depth = placed.z < -design.tank.width * 0.1 ? 'back' : placed.z > design.tank.width * 0.12 ? 'front' : 'middle';
    return `${horizontal}-${depth}`;
  };
  for (const category of PLACEABLE_CATEGORIES) {
    const entries = [...byId.values()].filter((entry) => entry.item?.category === category);
    if (entries.length === 0) continue;
    const text = entries
      .map((entry) => {
        const spots = entry.placed.map(describeSpot).join(', ');
        return `${entry.item!.name} ×${entry.count} (${spots})`;
      })
      .join('; ');
    lines.push(`${CATEGORY_LABELS_LOWER[category]}: ${text}.`);
  }

  const fish = catalog.items
    .filter((item) => item.category === 'fish' && (design.fish[item.id] ?? 0) > 0)
    .map((item) => `${design.fish[item.id]} × ${item.name}`);
  if (fish.length > 0) lines.push(`Fish (visual only): ${fish.join(', ')}.`);
  const crew = catalog.items
    .filter((item) => item.category === 'crew' && (design.crew[item.id] ?? 0) > 0)
    .map((item) => `${design.crew[item.id]} × ${item.name}`);
  if (crew.length > 0) lines.push(`Clean-up crew (visual only): ${crew.join(', ')}.`);

  return lines;
}

const CATEGORY_LABELS_LOWER: Record<PlaceableCategory, string> = {
  hardscape: 'Hardscape',
  plants: 'Plants',
  decor: 'Decorations',
};

export function describeColour(hex: string): string {
  const value = hex.replace('#', '');
  if (value.length !== 6) return 'a natural tone';
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2 / 255;
  if (max - min < 24) return l > 0.72 ? 'pale white-grey' : l < 0.25 ? 'charcoal' : 'soft grey';
  let hue = 0;
  const d = max - min;
  if (max === r) hue = ((g - b) / d) % 6;
  else if (max === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  const tone = l < 0.25 ? 'deep ' : l > 0.72 ? 'pale ' : l < 0.45 ? 'dark ' : '';
  if (hue >= 15 && hue < 45) return `${tone}warm brown`;
  if (hue >= 45 && hue < 70) return `${tone}golden tan`;
  if (hue >= 70 && hue < 165) return `${tone}green`;
  if (hue >= 165 && hue < 200) return `${tone}teal`;
  if (hue >= 200 && hue < 255) return `${tone}blue-grey`;
  if (hue >= 255 && hue < 330) return `${tone}violet-grey`;
  return `${tone}reddish brown`;
}

export function categoryTotal(quote: Quote, category: CostGroupKey): number {
  return quote.groups.find((group) => group.key === category)?.amount ?? 0;
}

export function countLive(design: Design): number {
  const sum = (record: Record<string, number>) =>
    Object.values(record).reduce((total, count) => total + Math.max(0, Math.floor(count || 0)), 0);
  return sum(design.fish) + sum(design.crew);
}

