import { useMemo } from 'react';
import { FileText, Fish, Leaf, Waves } from 'lucide-react';
import { calculateQuote, formatPriceShort } from '../lib/pricing';
import { useCatalogStore } from '../store/useCatalogStore';
import { useDesignStore } from '../store/useDesignStore';
import { useUiStore } from '../store/useUiStore';
import type { PanelTab } from '../types';

const TABS: { id: PanelTab; label: string; icon: typeof Waves }[] = [
  { id: 'tank', label: 'Tank', icon: Waves },
  { id: 'scape', label: 'Scape', icon: Leaf },
  { id: 'fish', label: 'Fish', icon: Fish },
  { id: 'cost', label: 'Cost', icon: FileText },
];

export function MobileTabBar() {
  const panelTab = useUiStore((state) => state.panelTab);
  const setPanelTab = useUiStore((state) => state.setPanelTab);
  const design = useDesignStore((state) => state.design);
  const catalog = useCatalogStore((state) => state.catalog);
  const quote = useMemo(() => calculateQuote(design, catalog), [design, catalog]);

  return (
    <nav className="mobile-tabbar no-print" aria-label="Design panels">
      {TABS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={`mobile-tab ${panelTab === id ? 'is-active' : ''}`}
          onClick={() => setPanelTab(id)}
          aria-current={panelTab === id ? 'page' : undefined}
        >
          <Icon size={19} aria-hidden />
          <span>{label}</span>
          {id === 'cost' && <small>{formatPriceShort(quote.total, catalog.currency)}</small>}
        </button>
      ))}
    </nav>
  );
}
