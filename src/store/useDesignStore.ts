import { create } from 'zustand';
import { STORAGE_KEYS } from '../config/brand';
import {
  DEFAULT_CATALOG,
  SUBSTRATE_DEPTH_CM,
  TANK_LIMITS,
  TANK_PRESETS,
  createBlankDesign,
  createDemoDesign,
  createEmptyTankDesign,
  makeId,
} from '../data/catalog';
import { clampPlacement } from '../lib/pricing';
import { normalizeDesign, readSharedDesignFromHash } from '../lib/share';
import { useCatalogStore } from './useCatalogStore';
import { readStorage } from '../lib/storage';
import type { CameraView, Design, PlacedItem, SubstrateConfig, TankConfig } from '../types';

const HISTORY_LIMIT = 60;

function cloneDesign(design: Design): Design {
  return structuredClone(design);
}

function initialDesign(): Design {
  const shared = readSharedDesignFromHash();
  if (shared) return shared;
  const stored = readStorage<unknown>(STORAGE_KEYS.design, null);
  const normalized = normalizeDesign(stored);
  return normalized ?? createDemoDesign();
}

/** Move a point away from the edges and inside the glass. */
function clampWithMargin(design: Design, x: number, z: number): { x: number; z: number } {
  return clampPlacement(design, x, z);
}

/** Fit items into a smaller tank: clamp their position and scale down pieces that are too tall or wide. */
function clampAllItems(design: Design): void {
  const roomX = Math.max(4, design.tank.length - 4);
  const roomZ = Math.max(4, design.tank.width - 4);
  const roomY = Math.max(6, design.tank.height - SUBSTRATE_DEPTH_CM - 2);
  const catalogItems = useCatalogStore.getState().catalog.items;
  design.items = design.items.map((item) => {
    const spot = clampPlacement(design, item.x, item.z);
    const def =
      catalogItems.find((entry) => entry.id === item.catalogId) ??
      DEFAULT_CATALOG.items.find((entry) => entry.id === item.catalogId);
    let scale = item.scale;
    if (def) {
      const width = Math.max(1, def.size[0] * item.scale);
      const depth = Math.max(1, def.size[2] * item.scale);
      const height = Math.max(1, def.size[1] * item.scale);
      const fitY = def.model === 'floating' ? 1 : Math.min(1, roomY / height);
      const fit = Math.min(1, fitY, roomX / width, roomZ / depth);
      if (fit < 0.995) {
        scale = Math.max(TANK_LIMITS.scale.min, Math.min(TANK_LIMITS.scale.max, Math.round(item.scale * fit * 100) / 100));
      }
    }
    return spot.x === item.x && spot.z === item.z && scale === item.scale
      ? item
      : { ...item, ...spot, scale };
  });
}

/** Pick the emptiest reasonable spot on the substrate for a newly added item. */
export function findOpenSpot(design: Design): { x: number; z: number } {
  if (design.items.length === 0) return { x: 0, z: 0 };
  const maxX = Math.max(0, design.tank.length / 2 - 5);
  const maxZ = Math.max(0, design.tank.width / 2 - 5);
  let best = { x: 0, z: 0 };
  let bestScore = -1;
  const stepX = Math.max(6, (maxX * 2) / 6);
  const stepZ = Math.max(6, (maxZ * 2) / 4);
  for (let x = -maxX; x <= maxX + 0.01; x += stepX) {
    for (let z = -maxZ; z <= maxZ + 0.01; z += stepZ) {
      let nearest = Infinity;
      for (const item of design.items) {
        // Floating plants sit at the surface, so give them less weight on the floor.
        const distance = Math.hypot(item.x - x, (item.z - z) * 1.25);
        if (distance < nearest) nearest = distance;
      }
      const centreBias = 1 - Math.hypot(x / (maxX + 1), z / (maxZ + 1)) * 0.15;
      const score = (Number.isFinite(nearest) ? nearest : 0) * centreBias;
      if (score > bestScore) {
        bestScore = score;
        best = { x, z };
      }
    }
  }
  return clampPlacement(design, best.x, best.z);
}

export interface DesignState {
  design: Design;
  past: Design[];
  future: Design[];
  selectedId: string | null;
  isDragging: boolean;
  cameraView: CameraView;
  cameraNonce: number;

  updateTank: (patch: Partial<TankConfig>) => void;
  applyPreset: (presetId: string) => void;
  setSubstrate: (patch: Partial<SubstrateConfig>) => void;

  addItem: (catalogId: string, x?: number, z?: number) => string | null;
  previewItemPosition: (id: string, x: number, z: number) => void;
  finishItemDrag: (id: string, startX: number, startZ: number) => void;
  cancelItemDrag: (id: string, startX: number, startZ: number) => void;
  previewItemScale: (id: string, scale: number) => void;
  finishItemScale: (id: string, startScale: number) => void;
  cancelItemScale: (id: string, startScale: number) => void;
  updateItem: (id: string, patch: Partial<Pick<PlacedItem, 'x' | 'z' | 'rotation' | 'scale'>>) => void;
  duplicateItem: (id: string) => string | null;
  deleteItem: (id: string) => void;
  nudgeItem: (id: string, dx: number, dz: number) => void;
  selectItem: (id: string | null) => void;
  setDragging: (value: boolean) => void;

  clearAquascape: () => void;
  emptyAquarium: () => void;

  setFishCount: (catalogId: string, count: number) => void;
  setCrewCount: (catalogId: string, count: number) => void;
  toggleLiveVisibility: (kind: 'fish' | 'crew') => void;
  setFeeToggle: (kind: 'labour' | 'delivery', value: boolean) => void;

  renameDesign: (name: string) => void;
  replaceDesign: (design: Design) => void;
  newDesign: () => void;

  undo: () => void;
  redo: () => void;
  setCamera: (view: CameraView) => void;
}

export function createInitialDesignState(design: Design = initialDesign()): Omit<
  DesignState,
  | 'updateTank'
  | 'applyPreset'
  | 'setSubstrate'
  | 'addItem'
  | 'previewItemPosition'
  | 'finishItemDrag'
  | 'cancelItemDrag'
  | 'previewItemScale'
  | 'finishItemScale'
  | 'cancelItemScale'
  | 'updateItem'
  | 'duplicateItem'
  | 'deleteItem'
  | 'nudgeItem'
  | 'selectItem'
  | 'setDragging'
  | 'clearAquascape'
  | 'emptyAquarium'
  | 'setFishCount'
  | 'setCrewCount'
  | 'toggleLiveVisibility'
  | 'setFeeToggle'
  | 'renameDesign'
  | 'replaceDesign'
  | 'newDesign'
  | 'undo'
  | 'redo'
  | 'setCamera'
> {
  return {
    design,
    past: [],
    future: [],
    selectedId: null,
    isDragging: false,
    cameraView: 'hero',
    cameraNonce: 0,
  };
}

export const useDesignStore = create<DesignState>((set, get) => {
  /** Apply a change to the design and add one undo step. */
  const commit = (mutator: (draft: Design) => void, after?: (next: Design) => Partial<DesignState>) => {
    const state = get();
    const next = cloneDesign(state.design);
    mutator(next);
    if (JSON.stringify(next) === JSON.stringify(state.design)) return;
    const past = [...state.past.slice(-(HISTORY_LIMIT - 1)), state.design];
    set({
      design: next,
      past,
      future: [],
      ...(after ? after(next) : {}),
    });
  };

  const setCount = (kind: 'fish' | 'crew', catalogId: string, count: number) => {
    commit((draft) => {
      const safe = Math.min(TANK_LIMITS.liveCount, Math.max(0, Math.floor(Number.isFinite(count) ? count : 0)));
      const record = { ...draft[kind] };
      if (safe === 0) delete record[catalogId];
      else record[catalogId] = safe;
      draft[kind] = record;
    });
  };

  return {
    ...createInitialDesignState(),

    updateTank: (patch) => {
      commit((draft) => {
        if (patch.length !== undefined) {
          draft.tank.length = Math.round(
            Math.min(TANK_LIMITS.length.max, Math.max(TANK_LIMITS.length.min, patch.length)),
          );
        }
        if (patch.width !== undefined) {
          draft.tank.width = Math.round(
            Math.min(TANK_LIMITS.width.max, Math.max(TANK_LIMITS.width.min, patch.width)),
          );
        }
        if (patch.height !== undefined) {
          draft.tank.height = Math.round(
            Math.min(TANK_LIMITS.height.max, Math.max(TANK_LIMITS.height.min, patch.height)),
          );
        }
        if (patch.glassId !== undefined) draft.tank.glassId = patch.glassId;
        if (patch.supportId !== undefined) draft.tank.supportId = patch.supportId;
        if (patch.lightingId !== undefined) draft.tank.lightingId = patch.lightingId;
        if (patch.backgroundId !== undefined) draft.tank.backgroundId = patch.backgroundId;
        clampAllItems(draft);
      });
    },

    applyPreset: (presetId) => {
      const preset = TANK_PRESETS.find((entry) => entry.id === presetId);
      if (!preset) return;
      commit((draft) => {
        draft.tank.length = preset.length;
        draft.tank.width = preset.width;
        draft.tank.height = preset.height;
        clampAllItems(draft);
      });
    },

    setSubstrate: (patch) => {
      commit((draft) => {
        draft.substrate = { ...draft.substrate, ...patch };
      });
    },

    addItem: (catalogId, x, z) => {
      const state = get();
      if (state.design.items.length >= TANK_LIMITS.items) return null;
      const spot = x !== undefined && z !== undefined ? clampPlacement(state.design, x, z) : findOpenSpot(state.design);
      const id = makeId('item');
      const item: PlacedItem = {
        id,
        catalogId,
        x: spot.x,
        z: spot.z,
        rotation: 0,
        scale: 1,
      };
      const next: Design = {
        ...cloneDesign(state.design),
        items: [...state.design.items, item],
      };
      set({
        design: next,
        past: [...state.past.slice(-(HISTORY_LIMIT - 1)), state.design],
        future: [],
        selectedId: id,
      });
      return id;
    },

    previewItemPosition: (id, x, z) => {
      const state = get();
      const item = state.design.items.find((entry) => entry.id === id);
      if (!item) return;
      const spot = clampWithMargin(state.design, x, z);
      if (spot.x === item.x && spot.z === item.z) return;
      set({
        design: {
          ...state.design,
          items: state.design.items.map((entry) =>
            entry.id === id ? { ...entry, x: spot.x, z: spot.z } : entry,
          ),
        },
      });
    },

    finishItemDrag: (id, startX, startZ) => {
      const state = get();
      const item = state.design.items.find((entry) => entry.id === id);
      set({ isDragging: false });
      if (!item) return;
      if (item.x === startX && item.z === startZ) return;
      // The live drag moved the item without adding history. Rebuild the "before"
      // snapshot with the item back at its starting point.
      const before = cloneDesign(state.design);
      before.items = before.items.map((entry) =>
        entry.id === id ? { ...entry, x: startX, z: startZ } : entry,
      );
      set({
        past: [...state.past.slice(-(HISTORY_LIMIT - 1)), before],
        future: [],
      });
    },

    cancelItemDrag: (id, startX, startZ) => {
      get().previewItemPosition(id, startX, startZ);
      set({ isDragging: false });
    },

    previewItemScale: (id, scale) => {
      const state = get();
      const item = state.design.items.find((entry) => entry.id === id);
      if (!item || !Number.isFinite(scale)) return;
      const next = Math.round(Math.min(TANK_LIMITS.scale.max, Math.max(TANK_LIMITS.scale.min, scale)) * 100) / 100;
      if (next === item.scale) return;
      set({
        design: {
          ...state.design,
          items: state.design.items.map((entry) => (entry.id === id ? { ...entry, scale: next } : entry)),
        },
      });
    },

    finishItemScale: (id, startScale) => {
      const state = get();
      const item = state.design.items.find((entry) => entry.id === id);
      set({ isDragging: false });
      if (!item || item.scale === startScale) return;
      // The live resize changed the scale without adding history. Rebuild the "before" snapshot.
      const before = cloneDesign(state.design);
      before.items = before.items.map((entry) => (entry.id === id ? { ...entry, scale: startScale } : entry));
      set({
        past: [...state.past.slice(-(HISTORY_LIMIT - 1)), before],
        future: [],
      });
    },

    cancelItemScale: (id, startScale) => {
      get().previewItemScale(id, startScale);
      set({ isDragging: false });
    },

    updateItem: (id, patch) => {
      commit((draft) => {
        const item = draft.items.find((entry) => entry.id === id);
        if (!item) return;
        if (patch.x !== undefined || patch.z !== undefined) {
          const spot = clampPlacement(draft, patch.x ?? item.x, patch.z ?? item.z);
          item.x = spot.x;
          item.z = spot.z;
        }
        if (patch.rotation !== undefined) {
          const value = Number.isFinite(patch.rotation) ? patch.rotation : item.rotation;
          item.rotation = Math.round((((value % 360) + 360) % 360) * 10) / 10;
        }
        if (patch.scale !== undefined) {
          const value = Number.isFinite(patch.scale) ? patch.scale : item.scale;
          item.scale = Math.round(Math.min(TANK_LIMITS.scale.max, Math.max(TANK_LIMITS.scale.min, value)) * 100) / 100;
        }
      });
    },

    duplicateItem: (id) => {
      const state = get();
      if (state.design.items.length >= TANK_LIMITS.items) return null;
      const source = state.design.items.find((entry) => entry.id === id);
      if (!source) return null;
      const newId = makeId('item');
      // Try a small offset first, then fall back to an open spot if the edge clamps it.
      let spot = clampPlacement(state.design, source.x + 5, source.z + 4);
      if (spot.x === source.x && spot.z === source.z) spot = findOpenSpot(state.design);
      const copy: PlacedItem = { ...source, id: newId, ...spot };
      const next = cloneDesign(state.design);
      next.items.push(copy);
      set({
        design: next,
        past: [...state.past.slice(-(HISTORY_LIMIT - 1)), state.design],
        future: [],
        selectedId: newId,
      });
      return newId;
    },

    deleteItem: (id) => {
      const state = get();
      if (!state.design.items.some((entry) => entry.id === id)) return;
      set({ selectedId: null });
      commit((draft) => {
        draft.items = draft.items.filter((entry) => entry.id !== id);
      });
    },

    nudgeItem: (id, dx, dz) => {
      const item = get().design.items.find((entry) => entry.id === id);
      if (!item) return;
      get().updateItem(id, { x: item.x + dx, z: item.z + dz });
    },

    selectItem: (id) => {
      if (get().selectedId === id) return;
      set({ selectedId: id });
    },

    setDragging: (value) => {
      if (get().isDragging !== value) set({ isDragging: value });
    },

    clearAquascape: () => {
      commit((draft) => {
        draft.items = [];
      });
      set({ selectedId: null });
    },

    emptyAquarium: () => {
      commit((draft) => {
        draft.items = [];
        draft.fish = {};
        draft.crew = {};
      });
      set({ selectedId: null });
    },

    setFishCount: (catalogId, count) => setCount('fish', catalogId, count),

    setCrewCount: (catalogId, count) => setCount('crew', catalogId, count),

    toggleLiveVisibility: (kind) => {
      const state = get();
      if (kind === 'fish') set({ design: { ...state.design, showFish: !state.design.showFish } });
      else set({ design: { ...state.design, showCrew: !state.design.showCrew } });
    },

    setFeeToggle: (kind, value) => {
      commit((draft) => {
        if (kind === 'labour') draft.includeLabour = value;
        else draft.includeDelivery = value;
      });
    },

    renameDesign: (name) => {
      const state = get();
      const cleaned = name.slice(0, 80);
      if (state.design.name === cleaned) return;
      // Renaming is not an aquascape edit, so it does not create an undo step.
      set({ design: { ...state.design, name: cleaned } });
    },

    replaceDesign: (design) => {
      set({
        design: normalizeDesign(design) ?? createBlankDesign(),
        past: [],
        future: [],
        selectedId: null,
        isDragging: false,
      });
    },

    newDesign: () => {
      set({
        design: createEmptyTankDesign(),
        past: [],
        future: [],
        selectedId: null,
        isDragging: false,
        cameraView: 'hero',
        cameraNonce: get().cameraNonce + 1,
      });
    },

    undo: () => {
      const state = get();
      if (state.past.length === 0) return;
      const previous = state.past[state.past.length - 1];
      const stillExists = previous.items.some((item) => item.id === state.selectedId);
      set({
        design: previous,
        past: state.past.slice(0, -1),
        future: [state.design, ...state.future].slice(0, HISTORY_LIMIT),
        selectedId: stillExists ? state.selectedId : null,
        isDragging: false,
      });
    },

    redo: () => {
      const state = get();
      if (state.future.length === 0) return;
      const next = state.future[0];
      const stillExists = next.items.some((item) => item.id === state.selectedId);
      set({
        design: next,
        past: [...state.past.slice(-(HISTORY_LIMIT - 1)), state.design],
        future: state.future.slice(1),
        selectedId: stillExists ? state.selectedId : null,
        isDragging: false,
      });
    },

    setCamera: (view) => {
      set({
        cameraView: view,
        cameraNonce: get().cameraNonce + 1,
      });
    },
  };
});
