import { FilePlus2, FileText, KeyRound, Redo2, Save, Settings, Sparkles, Undo2 } from 'lucide-react';
import { confirmDiscardForNewTank } from '../lib/newTank';
import { useCatalogStore } from '../store/useCatalogStore';
import { useDesignStore } from '../store/useDesignStore';
import { useUiStore } from '../store/useUiStore';

function BrandMark() {
  return (
    <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
      <defs>
        <linearGradient id="tc-brand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8ff8ea" />
          <stop offset="1" stopColor="#2b9eaa" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="32" height="32" rx="10" fill="#0c2a31" stroke="url(#tc-brand)" strokeWidth="1.6" />
      <path d="M7.5 15.5c3.1 0 3.1-2.6 6.2-2.6s3.1 2.6 6.2 2.6 3.1-2.6 6.2-2.6 3.1 2.6 6.2 2.6" fill="none" stroke="url(#tc-brand)" strokeWidth="2.1" strokeLinecap="round" transform="translate(-2.2 0)" />
      <path d="M7.5 22.2c3.1 0 3.1-2.6 6.2-2.6s3.1 2.6 6.2 2.6 3.1-2.6 6.2-2.6 3.1 2.6 6.2 2.6" fill="none" stroke="#5ccbd0" strokeOpacity="0.6" strokeWidth="1.9" strokeLinecap="round" transform="translate(-2.2 0)" />
      <circle cx="24.5" cy="12.5" r="2" fill="#ffd38c" />
    </svg>
  );
}

export function Header() {
  const brandName = useCatalogStore((state) => state.catalog.brandName);
  const canUndo = useDesignStore((state) => state.past.length > 0);
  const canRedo = useDesignStore((state) => state.future.length > 0);
  const undo = useDesignStore((state) => state.undo);
  const redo = useDesignStore((state) => state.redo);
  const design = useDesignStore((state) => state.design);
  const newDesign = useDesignStore((state) => state.newDesign);
  const openModal = useUiStore((state) => state.openModal);
  const setPanelTab = useUiStore((state) => state.setPanelTab);
  const showToast = useUiStore((state) => state.showToast);

  const handleNewTank = () => {
    if (!confirmDiscardForNewTank(design)) return;
    newDesign();
    setPanelTab('tank');
    showToast('Started a new empty tank. Pick a size or add hardscape.', 'info');
  };

  return (
    <header className="app-header no-print">
      <div className="brand">
        <BrandMark />
        <div className="brand-text">
          <span className="brand-name">{brandName}</span>
          <span className="brand-sub">Aquascape Studio</span>
        </div>
      </div>

      <div className="header-actions">
        <div className="action-group" role="group" aria-label="History">
          <button
            type="button"
            className="icon-btn"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={redo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 size={18} />
          </button>
        </div>

        <button
          type="button"
          className="btn btn-ghost header-new-tank"
          onClick={handleNewTank}
          aria-label="New tank"
          title="New empty tank"
        >
          <FilePlus2 size={17} aria-hidden />
          <span className="btn-label">New tank</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost header-ai"
          onClick={() => openModal('ai')}
          aria-label="Make it real — AI photo preview"
          title="Make it real — AI photo preview"
        >
          <Sparkles size={17} aria-hidden />
          <span className="btn-label">Make it real</span>
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => openModal('quote')}
          aria-label="Customer quote"
          title="Customer quote and PDF"
        >
          <FileText size={17} aria-hidden />
          <span className="btn-label">Quote</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => openModal('projects')}
          aria-label="Projects and save"
          title="Projects and save"
        >
          <Save size={17} aria-hidden />
          <span className="btn-label">Save</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost header-ai-settings"
          onClick={() => openModal('settings', 'ai')}
          aria-label="AI settings"
          title="AI settings — provider, key and model"
        >
          <KeyRound size={17} aria-hidden />
          <span className="btn-label">AI</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => openModal('settings')}
          aria-label="Settings and price list"
          title="Settings and price list"
        >
          <Settings size={17} aria-hidden />
          <span className="btn-label">Settings</span>
        </button>
      </div>
    </header>
  );
}
