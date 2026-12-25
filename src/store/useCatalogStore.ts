import { create } from 'zustand';
import { STORAGE_KEYS } from '../config/brand';
import {
  DEFAULT_CATALOG,
  MODELS_BY_CATEGORY,
  cloneCatalog,
  isCatalog,
  makeId,
} from '../data/catalog';
import { darken, lighten } from '../lib/color';
import { readStorage, writeStorage } from '../lib/storage';
import type {
  BackgroundOption,
  Catalog,
  CatalogItem,
  GlassOption,
  ItemCategory,
  LightingOption,
  ModelKind,
  SubstrateOption,
} from '../types';

function loadCatalog(): Catalog {
  const stored = readStorage<unknown>(STORAGE_KEYS.catalog, null);
  if (isCatalog(stored)) {
    // Merge newer fields from the default catalog for older saves.
    return {
      ...cloneCatalog(DEFAULT_CATALOG),
      ...stored,
      tank: { ...DEFAULT_CATALOG.tank, ...stored.tank },
      items: stored.items.map((item) => ({
        ...item,
        color: item.color || '#8a8a84',
      })),
    };
  }
  return cloneCatalog(DEFAULT_CATALOG);
}

function saveCatalog(catalog: Catalog): Catalog {
  writeStorage(STORAGE_KEYS.catalog, catalog);
  return catalog;
}

function safePrice(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(0, value) * 100) / 100;
}

function cleanName(value: string, fallback = 'Unnamed item'): string {
  const cleaned = value.trim().slice(0, 60);
  return cleaned || fallback;
}

function defaultModel(category: ItemCategory): ModelKind {
  return MODELS_BY_CATEGORY[category][0]?.value ?? 'rock';
}

export interface NewCatalogItem {
  name: string;
  category: ItemCategory;
  model: ModelKind;
  price: number;
  color: string;
  secondaryColor?: string;
  size: [number, number, number];
  description?: string;
  photoId?: string;
}

interface CatalogState {
  catalog: Catalog;
  setBrandName: (name: string) => void;
  setCurrency: (currency: string) => void;
  setTankPricing: (patch: Partial<Catalog['tank']>) => void;
  setFees: (patch: Partial<Pick<Catalog, 'labourFee' | 'deliveryFee'>>) => void;
  updateGlass: (id: string, patch: Partial<Omit<GlassOption, 'id'>>) => void;
  addGlass: () => string;
  removeGlass: (id: string) => void;
  updateLighting: (id: string, patch: Partial<Omit<LightingOption, 'id'>>) => void;
  addLighting: () => string;
  removeLighting: (id: string) => void;
  updateBackground: (id: string, patch: Partial<Omit<BackgroundOption, 'id'>>) => void;
  addBackground: () => string;
  removeBackground: (id: string) => void;
  updateSupport: (id: string, patch: Partial<Omit<import('../types').SupportOption, 'id'>>) => void;
  updateSubstrate: (id: string, patch: Partial<Omit<SubstrateOption, 'id'>>) => void;
  addSubstrate: () => string;
  removeSubstrate: (id: string) => void;
  addItem: (input: NewCatalogItem) => string;
  updateItem: (id: string, patch: Partial<Omit<CatalogItem, 'id' | 'category' | 'model'>>) => void;
  removeItem: (id: string) => void;
  importCatalog: (catalog: Catalog) => void;
  resetCatalog: () => void;
}

export const useCatalogStore = create<CatalogState>((set, get) => {
  const mutate = (mutator: (draft: Catalog) => void): Catalog => {
    const draft = cloneCatalog(get().catalog);
    mutator(draft);
    const next = saveCatalog(draft);
    set({ catalog: next });
    return next;
  };

  return {
    catalog: loadCatalog(),

    setBrandName: (name) => {
      mutate((draft) => {
        draft.brandName = cleanName(name, 'TankCraft');
      });
    },

    setCurrency: (currency) => {
      mutate((draft) => {
        draft.currency = currency.trim().slice(0, 5) || 'S$';
      });
    },

    setTankPricing: (patch) => {
      mutate((draft) => {
        if (patch.basePrice !== undefined) draft.tank.basePrice = safePrice(patch.basePrice);
        if (patch.pricePerLitre !== undefined) draft.tank.pricePerLitre = safePrice(patch.pricePerLitre);
      });
    },

    setFees: (patch) => {
      mutate((draft) => {
        if (patch.labourFee !== undefined) draft.labourFee = safePrice(patch.labourFee);
        if (patch.deliveryFee !== undefined) draft.deliveryFee = safePrice(patch.deliveryFee);
      });
    },

    updateGlass: (id, patch) => {
      mutate((draft) => {
        const option = draft.glass.find((entry) => entry.id === id);
        if (!option) return;
        if (patch.name !== undefined) option.name = cleanName(patch.name, option.name);
        if (patch.price !== undefined) option.price = safePrice(patch.price);
        if (patch.description !== undefined) option.description = patch.description.trim().slice(0, 90);
      });
    },

    addGlass: () => {
      const id = makeId('glass');
      mutate((draft) => {
        draft.glass.push({
          id,
          name: 'New glass style',
          price: 0,
          description: 'Custom glass finish',
        });
      });
      return id;
    },

    removeGlass: (id) => {
      mutate((draft) => {
        if (draft.glass.length > 1) draft.glass = draft.glass.filter((option) => option.id !== id);
      });
    },

    updateLighting: (id, patch) => {
      mutate((draft) => {
        const option = draft.lightings.find((entry) => entry.id === id);
        if (!option) return;
        if (patch.name !== undefined) option.name = cleanName(patch.name, option.name);
        if (patch.price !== undefined) option.price = safePrice(patch.price);
        if (patch.description !== undefined) option.description = patch.description.trim().slice(0, 90);
      });
    },

    addLighting: () => {
      const id = makeId('light');
      mutate((draft) => {
        draft.lightings.push({
          id,
          name: 'New light',
          price: 0,
          description: 'Custom lighting option',
        });
      });
      return id;
    },

    removeLighting: (id) => {
      mutate((draft) => {
        if (draft.lightings.length > 1) draft.lightings = draft.lightings.filter((option) => option.id !== id);
      });
    },

    updateBackground: (id, patch) => {
      mutate((draft) => {
        const option = draft.backgrounds.find((entry) => entry.id === id);
        if (!option) return;
        if (patch.name !== undefined) option.name = cleanName(patch.name, option.name);
        if (patch.price !== undefined) option.price = safePrice(patch.price);
        if (patch.color !== undefined) option.color = patch.color;
      });
    },

    addBackground: () => {
      const id = makeId('bg');
      mutate((draft) => {
        draft.backgrounds.push({
          id,
          name: 'New background',
          color: '#123640',
          price: 0,
        });
      });
      return id;
    },

    removeBackground: (id) => {
      mutate((draft) => {
        if (draft.backgrounds.length > 1) {
          draft.backgrounds = draft.backgrounds.filter((option) => option.id !== id);
        }
      });
    },

    updateSupport: (id, patch) => {
      mutate((draft) => {
        const option = draft.supports.find((entry) => entry.id === id);
        if (!option) return;
        if (patch.name !== undefined) option.name = cleanName(patch.name, option.name);
        if (patch.pricePerCm !== undefined) option.pricePerCm = safePrice(patch.pricePerCm);
        if (patch.description !== undefined) option.description = patch.description.trim().slice(0, 90);
      });
    },

    updateSubstrate: (id, patch) => {
      mutate((draft) => {
        const option = draft.substrates.find((entry) => entry.id === id);
        if (!option) return;
        if (patch.name !== undefined) option.name = cleanName(patch.name, option.name);
        if (patch.pricePerM2 !== undefined) option.pricePerM2 = safePrice(patch.pricePerM2);
        if (patch.defaultGrain !== undefined) option.defaultGrain = patch.defaultGrain;
        if (patch.colors !== undefined && patch.colors.length > 0) option.colors = patch.colors;
        if (patch.defaultColor !== undefined) option.defaultColor = patch.defaultColor;
      });
    },

    addSubstrate: () => {
      const id = makeId('substrate');
      mutate((draft) => {
        const color = '#7b6c5a';
        draft.substrates.push({
          id,
          name: 'New substrate',
          pricePerM2: 80,
          colors: [color, lighten(color, 0.2), darken(color, 0.18)],
          defaultColor: color,
          defaultGrain: 'medium',
          custom: true,
        });
      });
      return id;
    },

    removeSubstrate: (id) => {
      mutate((draft) => {
        // The tank can always fall back to no substrate, so every bed can be removed.
        draft.substrates = draft.substrates.filter((option) => option.id !== id);
      });
    },

    addItem: (input) => {
      const id = makeId('custom');
      mutate((draft) => {
        draft.items.push({
          id,
          name: cleanName(input.name, 'New item'),
          category: input.category,
          model: input.model || defaultModel(input.category),
          price: safePrice(input.price),
          size: input.size.map((value) => Math.max(1, Number.isFinite(value) ? value : 10)) as [
            number,
            number,
            number,
          ],
          color: input.color || '#8a8a84',
          secondaryColor: input.secondaryColor || lighten(input.color || '#8a8a84', 0.22),
          description: input.description?.trim().slice(0, 100) || 'Custom catalog item',
          custom: true,
          ...(input.photoId ? { photoId: input.photoId } : {}),
        });
      });
      return id;
    },

    updateItem: (id, patch) => {
      mutate((draft) => {
        const item = draft.items.find((entry) => entry.id === id);
        if (!item) return;
        if (patch.name !== undefined) item.name = cleanName(patch.name, item.name);
        if (patch.price !== undefined) item.price = safePrice(patch.price);
        if (patch.color !== undefined) item.color = patch.color;
        if (patch.secondaryColor !== undefined) item.secondaryColor = patch.secondaryColor;
        if (patch.description !== undefined) item.description = patch.description.trim().slice(0, 100);
        if (patch.size !== undefined) {
          item.size = patch.size.map((value) => Math.max(1, Number.isFinite(value) ? value : 10)) as [
            number,
            number,
            number,
          ];
        }
      });
    },

    removeItem: (id) => {
      mutate((draft) => {
        draft.items = draft.items.filter((item) => item.id !== id);
      });
    },

    importCatalog: (catalog) => {
      if (!isCatalog(catalog)) return;
      const next = saveCatalog(cloneCatalog(catalog));
      set({ catalog: next });
    },

    resetCatalog: () => {
      const next = saveCatalog(cloneCatalog(DEFAULT_CATALOG));
      set({ catalog: next });
    },
  };
});
