import { useEffect } from 'react';
import { BuilderPanel } from './components/BuilderPanel';
import { Header } from './components/Header';
import { MobileTabBar } from './components/MobileTabBar';
import { RightPanel } from './components/RightPanel';
import { Toast } from './components/Toast';
import { Viewport } from './components/Viewport';
import { AiPreviewModal } from './components/modals/AiPreviewModal';
import { ProjectsModal } from './components/modals/ProjectsModal';
import { QuoteModal } from './components/modals/QuoteModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { STORAGE_KEYS } from './config/brand';
import { clearShareHash, readSharedDesignFromHash } from './lib/share';
import { writeStorage } from './lib/storage';
import { useCatalogStore } from './store/useCatalogStore';
import { useDesignStore } from './store/useDesignStore';
import { useUiStore } from './store/useUiStore';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/** Global shortcuts: undo, redo, delete, duplicate and camera views. */
function useKeyboardShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const ui = useUiStore.getState();
      const design = useDesignStore.getState();

      if (event.key === 'Escape') {
        if (!ui.modal && !isTypingTarget(event.target) && design.selectedId) design.selectItem(null);
        return;
      }
      if (ui.modal || isTypingTarget(event.target)) return;

      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) design.redo();
        else design.undo();
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        design.redo();
        return;
      }
      if (mod && key === 'd') {
        if (design.selectedId) {
          event.preventDefault();
          const copyId = design.duplicateItem(design.selectedId);
          if (!copyId) ui.showToast('This tank has reached the limit of 80 placed items.', 'error');
        }
        return;
      }
      if (mod || event.altKey) return;

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (design.selectedId) {
          event.preventDefault();
          design.deleteItem(design.selectedId);
        }
        return;
      }
      if (event.repeat) return;

      if (key === '1') design.setCamera('hero');
      else if (key === '2') design.setCamera('front');
      else if (key === '3') design.setCamera('top');
      else if (key === '4') design.setCamera('side');
      else if (key === 'r') design.setCamera('hero');
      else if (key === 'd' && design.selectedId) {
        const copyId = design.duplicateItem(design.selectedId);
        if (!copyId) ui.showToast('This tank has reached the limit of 80 placed items.', 'error');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

export default function App() {
  const modal = useUiStore((state) => state.modal);
  const closeModal = useUiStore((state) => state.closeModal);
  const panelTab = useUiStore((state) => state.panelTab);
  const showToast = useUiStore((state) => state.showToast);
  const brandName = useCatalogStore((state) => state.catalog.brandName);
  const projectName = useDesignStore((state) => state.design.name);

  useKeyboardShortcuts();

  useEffect(() => {
    document.title = `${brandName} — ${projectName.trim() || 'Untitled aquascape'}`;
  }, [brandName, projectName]);

  // A shared design arrives in the URL hash (#design=...). Read it on load and on hash changes.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const applySharedLink = () => {
      if (!window.location.hash.startsWith('#design=')) return;
      const shared = readSharedDesignFromHash();
      clearShareHash();
      if (shared) {
        useDesignStore.getState().replaceDesign(shared);
        showToast(`Loaded shared design “${shared.name}”. Prices use this browser's price list.`, 'success');
      } else {
        showToast('That share link is not valid or is damaged.', 'error');
      }
    };
    applySharedLink();
    window.addEventListener('hashchange', applySharedLink);
    return () => window.removeEventListener('hashchange', applySharedLink);
  }, [showToast]);

  // Keep the working design in local storage. Debounced so dragging stays smooth.
  useEffect(() => {
    let timer: number | undefined;
    const unsubscribe = useDesignStore.subscribe((state, previous) => {
      if (state.design === previous.design) return;
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        writeStorage(STORAGE_KEYS.design, state.design);
        timer = undefined;
      }, 250);
    });
    return () => {
      unsubscribe();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  return (
    <div className="app">
      <Header />
      <main className="workspace" data-tab={panelTab}>
        <BuilderPanel />
        <Viewport />
        <RightPanel />
      </main>
      <MobileTabBar />
      <Toast />
      {modal === 'quote' && <QuoteModal onClose={closeModal} />}
      {modal === 'projects' && <ProjectsModal onClose={closeModal} />}
      {modal === 'settings' && <SettingsModal onClose={closeModal} />}
      {modal === 'ai' && <AiPreviewModal onClose={closeModal} />}
    </div>
  );
}
