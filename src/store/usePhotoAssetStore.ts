import { create } from 'zustand';
import { STORAGE_KEYS } from '../config/brand';
import { makeId } from '../data/catalog';
import { readStorage, writeStorage } from '../lib/storage';
import type { PhotoAsset } from '../types';

function normalizeAssets(value: unknown): PhotoAsset[] {
  if (!Array.isArray(value)) return [];
  const assets: PhotoAsset[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    if (typeof raw.id !== 'string' || !raw.id) continue;
    if (typeof raw.image !== 'string' || !/^data:image\/(?:webp|png|jpeg);base64,/i.test(raw.image)) continue;
    const width = Math.max(1, Math.round(Number(raw.width) || 1));
    const height = Math.max(1, Math.round(Number(raw.height) || 1));
    assets.push({
      id: raw.id.slice(0, 64),
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'Photo asset',
      image: raw.image,
      width,
      height,
      bytes: Math.max(0, Math.round(Number(raw.bytes) || 0)),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    });
  }
  return assets;
}

interface PhotoAssetState {
  assets: PhotoAsset[];
  addAsset: (input: { name: string; image: string; width: number; height: number }) => PhotoAsset;
  updateAsset: (id: string, patch: { name?: string }) => void;
  removeAsset: (id: string) => void;
}

export const usePhotoAssetStore = create<PhotoAssetState>((set, get) => ({
  assets: normalizeAssets(readStorage<unknown>(STORAGE_KEYS.photoAssets, [])),

  addAsset: (input) => {
    const asset: PhotoAsset = {
      id: makeId('photo'),
      name: input.name.trim().slice(0, 60) || 'Photo asset',
      image: input.image,
      width: Math.max(1, Math.round(input.width)),
      height: Math.max(1, Math.round(input.height)),
      bytes: Math.round(input.image.length * 0.75),
      createdAt: new Date().toISOString(),
    };
    const next = [asset, ...get().assets];
    const saved = writeStorage(STORAGE_KEYS.photoAssets, next);
    if (!saved) {
      throw new Error(
        'This browser is out of storage space. Delete a photo asset in Settings → Library, then try again.',
      );
    }
    set({ assets: next });
    return asset;
  },

  updateAsset: (id, patch) => {
    const next = get().assets.map((asset) =>
      asset.id === id && patch.name !== undefined
        ? { ...asset, name: patch.name.trim().slice(0, 60) || asset.name }
        : asset,
    );
    writeStorage(STORAGE_KEYS.photoAssets, next);
    set({ assets: next });
  },

  removeAsset: (id) => {
    const next = get().assets.filter((asset) => asset.id !== id);
    writeStorage(STORAGE_KEYS.photoAssets, next);
    set({ assets: next });
  },
}));
