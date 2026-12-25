import {
  TANK_LIMITS,
  createBlankDesign,
  isCatalog,
  makeId,
} from '../data/catalog';
import type { Catalog, Design, Grain, PlacedItem, SavedProject } from '../types';

const PLACEABLE = new Set(['hardscape', 'plants', 'decor']);
const GRAINS = new Set<Grain>(['fine', 'medium', 'coarse']);

export interface ProjectFile {
  format: 'tankcraft-project';
  version: 1;
  exportedAt: string;
  name: string;
  design: Design;
  catalog: Catalog;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function safeCount(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(TANK_LIMITS.liveCount, Math.max(0, Math.floor(n)));
}

function cleanCounts(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const count = safeCount(raw);
    if (count > 0) result[key] = count;
  }
  return result;
}

/**
 * Accept design data from local storage, a shared link or an imported file.
 * Returns a safe, clamped design, or null when the data is not a design at all.
 */
export function normalizeDesign(value: unknown): Design | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const tankRaw = raw.tank as Record<string, unknown> | undefined;
  if (!tankRaw || typeof tankRaw !== 'object') return null;

  const fallback = createBlankDesign();
  const length = Math.round(
    clampNumber(tankRaw.length, TANK_LIMITS.length.min, TANK_LIMITS.length.max, fallback.tank.length),
  );
  const width = Math.round(
    clampNumber(tankRaw.width, TANK_LIMITS.width.min, TANK_LIMITS.width.max, fallback.tank.width),
  );
  const height = Math.round(
    clampNumber(tankRaw.height, TANK_LIMITS.height.min, TANK_LIMITS.height.max, fallback.tank.height),
  );

  const substrateRaw = (raw.substrate as Record<string, unknown> | undefined) ?? {};
  const grain = GRAINS.has(substrateRaw.grain as Grain)
    ? (substrateRaw.grain as Grain)
    : fallback.substrate.grain;

  const itemsRaw = Array.isArray(raw.items) ? raw.items : [];
  const items: PlacedItem[] = [];
  for (const itemRaw of itemsRaw.slice(0, TANK_LIMITS.items)) {
    if (!itemRaw || typeof itemRaw !== 'object') continue;
    const item = itemRaw as Record<string, unknown>;
    if (typeof item.catalogId !== 'string' || !item.catalogId) continue;
    items.push({
      id: typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : makeId('item'),
      catalogId: item.catalogId.slice(0, 80),
      x: Math.round(clampNumber(item.x, -1000, 1000, 0) * 10) / 10,
      z: Math.round(clampNumber(item.z, -1000, 1000, 0) * 10) / 10,
      rotation: Math.round(clampNumber(item.rotation, 0, 360, 0) * 10) / 10,
      scale: Math.round(clampNumber(item.scale, TANK_LIMITS.scale.min, TANK_LIMITS.scale.max, 1) * 100) / 100,
    });
  }
  // Make ids unique even if imported data repeats them.
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) item.id = makeId('item');
    seen.add(item.id);
  }

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 64) : makeId('design'),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : 'Untitled aquascape',
    tank: {
      length,
      width,
      height,
      glassId: typeof tankRaw.glassId === 'string' ? tankRaw.glassId.slice(0, 60) : fallback.tank.glassId,
      supportId: typeof tankRaw.supportId === 'string' ? tankRaw.supportId.slice(0, 60) : fallback.tank.supportId,
      lightingId: typeof tankRaw.lightingId === 'string' ? tankRaw.lightingId.slice(0, 60) : fallback.tank.lightingId,
      backgroundId:
        typeof tankRaw.backgroundId === 'string' ? tankRaw.backgroundId.slice(0, 60) : fallback.tank.backgroundId,
    },
    substrate: {
      substrateId:
        typeof substrateRaw.substrateId === 'string' && substrateRaw.substrateId
          ? substrateRaw.substrateId.slice(0, 60)
          : fallback.substrate.substrateId,
      color: typeof substrateRaw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(substrateRaw.color)
        ? substrateRaw.color
        : fallback.substrate.color,
      grain,
    },
    items,
    fish: cleanCounts(raw.fish),
    crew: cleanCounts(raw.crew),
    showFish: raw.showFish !== false,
    showCrew: raw.showCrew !== false,
    includeLabour: raw.includeLabour === true,
    includeDelivery: raw.includeDelivery !== false,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}

export function isPlaceableCategory(category: string): boolean {
  return PLACEABLE.has(category);
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const withPadding = padded + '='.repeat((4 - (padded.length % 4)) % 4);
  const binary = atob(withPadding);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Compact, URL-safe encoding of the design. */
export function encodeDesign(design: Design): string {
  return toBase64Url(JSON.stringify(design));
}

export function decodeDesign(encoded: string): Design | null {
  try {
    return normalizeDesign(JSON.parse(fromBase64Url(encoded)));
  } catch {
    return null;
  }
}

export function buildShareUrl(design: Design, base?: string): string {
  const origin =
    base ?? (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : 'http://localhost:3000/');
  return `${origin.replace(/\/$/, '')}/#design=${encodeDesign(design)}`;
}

export function readSharedDesignFromHash(): Design | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return null;
  const params = new URLSearchParams(hash);
  const encoded = params.get('design');
  if (!encoded) return null;
  const design = decodeDesign(encoded);
  if (!design) return null;
  // Give a shared design a fresh id so loading it does not overwrite its source project.
  return { ...design, id: makeId('design') };
}

export function clearShareHash(): void {
  if (typeof window === 'undefined') return;
  if (window.location.hash.startsWith('#design=')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

export function serializeProjectFile(design: Design, catalog: Catalog): string {
  const file: ProjectFile = {
    format: 'tankcraft-project',
    version: 1,
    exportedAt: new Date().toISOString(),
    name: design.name,
    design,
    catalog,
  };
  return JSON.stringify(file, null, 2);
}

export interface ParsedProjectFile {
  design: Design;
  catalog: Catalog | null;
}

export function parseProjectFile(text: string): ParsedProjectFile | null {
  try {
    const raw = JSON.parse(text) as Record<string, unknown>;
    if (!raw || raw.format !== 'tankcraft-project') return null;
    const design = normalizeDesign(raw.design);
    if (!design) return null;
    const catalog = isCatalog(raw.catalog) ? (raw.catalog as Catalog) : null;
    return { design, catalog };
  } catch {
    return null;
  }
}

export function downloadTextFile(filename: string, text: string, mime = 'application/json'): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function safeFilename(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return cleaned || 'aquascape';
}

export function normalizeProjects(value: unknown): SavedProject[] {
  if (!Array.isArray(value)) return [];
  const projects: SavedProject[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const design = normalizeDesign(entry.design);
    if (!design) continue;
    projects.push({
      id: typeof entry.id === 'string' ? entry.id : design.id,
      name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : design.name,
      savedAt: typeof entry.savedAt === 'string' ? entry.savedAt : new Date().toISOString(),
      design,
    });
  }
  return projects;
}
