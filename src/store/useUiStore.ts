import { create } from 'zustand';
import type { ModalName, PanelTab, SettingsTab, ToastTone } from '../types';

export interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
}

interface UiState {
  panelTab: PanelTab;
  modal: ModalName;
  settingsTab: SettingsTab;
  toast: ToastMessage | null;
  setPanelTab: (tab: PanelTab) => void;
  setSettingsTab: (tab: SettingsTab) => void;
  openModal: (modal: Exclude<ModalName, null>, settingsTab?: SettingsTab) => void;
  closeModal: () => void;
  showToast: (message: string, tone?: ToastTone) => void;
  clearToast: (id?: number) => void;
}

let toastId = 0;

export const useUiStore = create<UiState>((set, get) => ({
  panelTab: 'tank',
  modal: null,
  settingsTab: 'studio',
  toast: null,
  setPanelTab: (tab) => set({ panelTab: tab }),
  setSettingsTab: (tab) => set({ settingsTab: tab }),
  openModal: (modal, settingsTab = 'studio') => set({ modal, settingsTab }),
  closeModal: () => set({ modal: null }),
  showToast: (message, tone = 'info') => {
    toastId += 1;
    set({ toast: { id: toastId, message, tone } });
  },
  clearToast: (id) => {
    if (id === undefined || get().toast?.id === id) set({ toast: null });
  },
}));
