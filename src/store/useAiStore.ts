import { create } from 'zustand';
import { STORAGE_KEYS } from '../config/brand';
import { AI_PROVIDERS, DEFAULT_AI_SETTINGS, providerIdForBaseUrl } from '../lib/ai';
import { readStorage, writeStorage } from '../lib/storage';
import type { AiMode, AiProvider, AiSettings } from '../types';

function loadAiSettings(): AiSettings {
  const stored = readStorage<Partial<AiSettings> | null>(STORAGE_KEYS.ai, null);
  if (!stored || typeof stored !== 'object') return { ...DEFAULT_AI_SETTINGS };
  const modes: AiMode[] = ['auto', 'edits', 'generations'];
  const providers = AI_PROVIDERS.map((entry) => entry.id);
  const baseUrl =
    typeof stored.baseUrl === 'string' && stored.baseUrl.trim()
      ? stored.baseUrl
      : DEFAULT_AI_SETTINGS.baseUrl;
  const provider: AiProvider = providers.includes(stored.provider as AiProvider)
    ? (stored.provider as AiProvider)
    : providerIdForBaseUrl(baseUrl);
  return {
    provider,
    apiKey: typeof stored.apiKey === 'string' ? stored.apiKey : '',
    baseUrl,
    model:
      typeof stored.model === 'string' && stored.model.trim() ? stored.model : DEFAULT_AI_SETTINGS.model,
    size: typeof stored.size === 'string' && stored.size.trim() ? stored.size : DEFAULT_AI_SETTINGS.size,
    mode: modes.includes(stored.mode as AiMode) ? (stored.mode as AiMode) : 'auto',
  };
}

interface AiState {
  settings: AiSettings;
  updateSettings: (patch: Partial<AiSettings>) => void;
  clearKey: () => void;
  resetSettings: () => void;
}

export const useAiStore = create<AiState>((set, get) => {
  const persist = (settings: AiSettings) => {
    writeStorage(STORAGE_KEYS.ai, settings);
    set({ settings });
  };
  return {
    settings: loadAiSettings(),
    updateSettings: (patch) => {
      persist({ ...get().settings, ...patch });
    },
    clearKey: () => {
      persist({ ...get().settings, apiKey: '' });
    },
    resetSettings: () => {
      // Keep the user's key when only the endpoint details are reset.
      persist({ ...DEFAULT_AI_SETTINGS, apiKey: get().settings.apiKey });
    },
  };
});
