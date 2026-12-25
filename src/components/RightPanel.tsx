import { useMemo, useRef } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  Fish as FishIcon,
  Gem,
  Layers,
  Leaf,
  Magnet,
  Mountain,
  RotateCcw,
  RotateCw,
  Trash2,
  Truck,
  Waves,
  X,
} from 'lucide-react';
import { ItemSwatch } from './BuilderPanel';
import { TANK_LIMITS } from '../data/catalog';
import {
  calculateQuote,
  formatMoney,
  formatPriceShort,
  tankFootprintArea,
} from '../lib/pricing';
import { useCatalogStore } from '../store/useCatalogStore';
import { useDesignStore } from '../store/useDesignStore';
import { useUiStore } from '../store/useUiStore';
import type { CostGroupKey } from '../lib/pricing';

const GROUP_ICONS: Record<CostGroupKey, typeof Waves> = {
  tank: Waves,
  substrate: Layers,
  hardscape: Mountain,
  plants: Leaf,
  decor: Gem,
  livestock: FishIcon,
  fees: Truck,
};

/* ------------------------------------------------------------------ */
/* Selected item inspector                                             */
/* ------------------------------------------------------------------ */

function Inspector() {
  const design = useDesignStore((state) => state.design);
  const catalog = useCatalogStore((state) => state.catalog);
  const selectedId = useDesignStore((state) => state.selectedId);
  const selectItem = useDesignStore((state) => state.selectItem);
  const updateItem = useDesignStore((state) => state.updateItem);
  const nudgeItem = useDesignStore((state) => state.nudgeItem);
  const duplicateItem = useDesignStore((state) => state.duplicateItem);
  const deleteItem = useDesignStore((state) => state.deleteItem);
  const showToast = useUiStore((state) => state.showToast);

  const selected = selectedId ? design.items.find((item) => item.id === selectedId) : undefined;
  const item = selected ? catalog.items.find((entry) => entry.id === selected.catalogId) : undefined;
  if (!selected || !item) return null;

  const { currency } = catalog;
  const onFloor = item.model !== 'floating';
  const widthCm = Math.round(item.size[0] * selected.scale * 10) / 10;
  const heightCm = Math.round(item.size[1] * selected.scale * 10) / 10;
  const depthCm = Math.round(item.size[2] * selected.scale * 10) / 10;

  const setScale = (value: number) => {
    if (!Number.isFinite(value)) return;
    updateItem(selected.id, {
      scale: Math.min(TANK_LIMITS.scale.max, Math.max(TANK_LIMITS.scale.min, Math.round(value * 100) / 100)),
    });
  };
  const rotateBy = (delta: number) => updateItem(selected.id, { rotation: selected.rotation + delta });

  const snapToFloor = () => {
    updateItem(selected.id, {
      x: Math.round(selected.x),
      z: Math.round(selected.z),
      rotation: Math.round(selected.rotation / 15) * 15,
    });
  };

  const handleDuplicate = () => {
    const copyId = duplicateItem(selected.id);
    if (!copyId) showToast(`This tank has reached the limit of ${TANK_LIMITS.items} placed items.`, 'error');
  };

  return (
    <section className="inspector" aria-label="Selected item">
      <div className="inspector-head">
        <ItemSwatch item={item} large />
        <div className="inspector-title">
          <span className="eyebrow">Selected item</span>
          <h3>{item.name}</h3>
          <span className="insp-price">
            {formatPriceShort(item.price, currency)} each · {onFloor ? 'snapped to substrate' : 'floats at waterline'}
          </span>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => selectItem(null)}
          aria-label="Deselect item"
          title="Deselect (Esc)"
        >
          <X size={16} />
        </button>
      </div>

      <div className="inspector-body">
        <div className="nudge-wrap">
          <div className="nudge-pad" role="group" aria-label="Move item on the substrate">
            <button type="button" style={{ gridArea: 'up' }} onClick={() => nudgeItem(selected.id, 0, -2)} aria-label="Move item back 2 cm" title="Move back 2 cm">
              <ArrowUp size={15} />
            </button>
            <button type="button" style={{ gridArea: 'left' }} onClick={() => nudgeItem(selected.id, -2, 0)} aria-label="Move item left 2 cm" title="Move left 2 cm">
              <ArrowLeft size={15} />
            </button>
            <button type="button" style={{ gridArea: 'center' }} className="nudge-snap" onClick={snapToFloor} aria-label="Snap to floor and align rotation" title="Snap to floor grid and align rotation to 15°">
              <Magnet size={15} />
            </button>
            <button type="button" style={{ gridArea: 'right' }} onClick={() => nudgeItem(selected.id, 2, 0)} aria-label="Move item right 2 cm" title="Move right 2 cm">
              <ArrowRight size={15} />
            </button>
            <button type="button" style={{ gridArea: 'down' }} onClick={() => nudgeItem(selected.id, 0, 2)} aria-label="Move item forward 2 cm" title="Move forward 2 cm">
              <ArrowDown size={15} />
            </button>
          </div>
          <div className="nudge-info">
            <span className="field-label">Position</span>
            <span>
              X {selected.x.toFixed(1)} cm · Z {selected.z.toFixed(1)} cm
            </span>
            <span className="field-note">Drag in the tank to move. The magnet snaps to 1 cm and 15°.</span>
          </div>
        </div>

        <div className="field-block">
          <div className="control-head">
            <label htmlFor="insp-rotation">Rotation</label>
            <span className="control-value">{Math.round(selected.rotation)}°</span>
          </div>
          <input
            id="insp-rotation"
            className="range"
            type="range"
            min={0}
            max={360}
            step={5}
            value={selected.rotation}
            onChange={(event) => updateItem(selected.id, { rotation: Number(event.target.value) })}
            aria-label="Item rotation slider"
          />
          <div className="size-presets" role="group" aria-label="Rotation presets">
            <button type="button" className="size-preset" onClick={() => rotateBy(-45)} title="Rotate left 45°">
              <RotateCcw size={13} aria-hidden /> 45°
            </button>
            {[0, 90, 180, 270].map((angle) => (
              <button
                key={angle}
                type="button"
                className={`size-preset ${Math.abs(selected.rotation - angle) < 0.05 ? 'is-active' : ''}`}
                onClick={() => updateItem(selected.id, { rotation: angle })}
                aria-pressed={Math.abs(selected.rotation - angle) < 0.05}
              >
                {angle}°
              </button>
            ))}
            <button type="button" className="size-preset" onClick={() => rotateBy(45)} title="Rotate right 45°">
              45° <RotateCw size={13} aria-hidden />
            </button>
          </div>
        </div>

        <div className="field-block size-block">
          <div className="control-head">
            <label htmlFor="insp-scale">Size (scale)</label>
            <span className="control-value">
              {Math.round(selected.scale * 100)}% · {widthCm} × {heightCm} × {depthCm} cm
            </span>
          </div>
          <div className="size-row">
            <button
              type="button"
              className="size-step"
              onClick={() => setScale(selected.scale - 0.1)}
              disabled={selected.scale <= TANK_LIMITS.scale.min + 0.001}
              aria-label="Make item smaller"
              title="Make smaller"
            >
              −
            </button>
            <input
              id="insp-scale"
              className="range"
              type="range"
              min={TANK_LIMITS.scale.min}
              max={TANK_LIMITS.scale.max}
              step={0.05}
              value={selected.scale}
              onChange={(event) => setScale(Number(event.target.value))}
              aria-label="Item size slider"
            />
            <button
              type="button"
              className="size-step"
              onClick={() => setScale(selected.scale + 0.1)}
              disabled={selected.scale >= TANK_LIMITS.scale.max - 0.001}
              aria-label="Make item larger"
              title="Make larger"
            >
              +
            </button>
          </div>
          <div className="size-presets" role="group" aria-label="Size presets">
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((preset) => (
              <button
                key={preset}
                type="button"
                className={`size-preset ${Math.abs(selected.scale - preset) < 0.03 ? 'is-active' : ''}`}
                onClick={() => setScale(preset)}
                aria-pressed={Math.abs(selected.scale - preset) < 0.03}
              >
                {preset}×
              </button>
            ))}
          </div>
          <span className="field-note">
            Width {widthCm} × Height {heightCm} × Depth {depthCm} cm. Use the slider or buttons, or drag the round
            handle in the tank.
          </span>
        </div>

        <div className="inspector-actions">
          <button type="button" className="btn btn-soft btn-sm" onClick={handleDuplicate} title="Duplicate (D or Ctrl+D)">
            <Copy size={15} aria-hidden />
            Duplicate
          </button>
          <button type="button" className="btn btn-danger-soft btn-sm" onClick={() => deleteItem(selected.id)} title="Delete (Del)">
            <Trash2 size={15} aria-hidden />
            Delete
          </button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Live cost breakdown                                                 */
/* ------------------------------------------------------------------ */

function CostPanel() {
  const design = useDesignStore((state) => state.design);
  const catalog = useCatalogStore((state) => state.catalog);
  const setFeeToggle = useDesignStore((state) => state.setFeeToggle);
  const openModal = useUiStore((state) => state.openModal);
  const { currency } = catalog;
  const quote = useMemo(() => calculateQuote(design, catalog), [design, catalog]);
  const area = tankFootprintArea(design.tank.length, design.tank.width);

  return (
    <section className="cost-panel" aria-label="Live cost breakdown">
      <div className="cost-head">
        <div>
          <span className="eyebrow">Live estimate</span>
          <h2>Cost breakdown</h2>
        </div>
        <span className="currency-badge" title="Currency (change it in Settings → Studio)">
          {currency}
        </span>
      </div>
      <p className="cost-sub">
        {quote.itemCount} placed {quote.itemCount === 1 ? 'item' : 'items'} · {quote.liveCount} live · {area.toFixed(2)} m² footprint
      </p>

      {(catalog.labourFee > 0 || catalog.deliveryFee > 0) && (
        <div className="fee-toggles">
          <span className="field-label">Optional fees</span>
          {catalog.labourFee > 0 && (
            <label className="fee-toggle">
              <input
                type="checkbox"
                checked={design.includeLabour}
                onChange={(event) => setFeeToggle('labour', event.target.checked)}
              />
              <span>Labour &amp; installation</span>
              <em>{formatMoney(catalog.labourFee, currency)}</em>
            </label>
          )}
          {catalog.deliveryFee > 0 && (
            <label className="fee-toggle">
              <input
                type="checkbox"
                checked={design.includeDelivery}
                onChange={(event) => setFeeToggle('delivery', event.target.checked)}
              />
              <span>Delivery &amp; handover</span>
              <em>{formatMoney(catalog.deliveryFee, currency)}</em>
            </label>
          )}
        </div>
      )}

      <div className="cost-groups">
        {quote.groups.map((group) => {
          const Icon = GROUP_ICONS[group.key];
          return (
            <div className="cost-group" key={group.key}>
              <div className="cost-group-head">
                <span className="group-name">
                  <span className={`group-icon group-${group.key}`}>
                    <Icon size={14} aria-hidden />
                  </span>
                  {group.label}
                </span>
                <strong>{formatMoney(group.amount, currency)}</strong>
              </div>
              <ul className="cost-lines">
                {group.lines.map((line) => (
                  <li key={line.id}>
                    <div className="cost-line-text">
                      <span className="cost-line-label">{line.label}</span>
                      {line.detail && <span className="cost-line-detail">{line.detail}</span>}
                    </div>
                    <span className={`cost-line-amount ${line.amount === 0 ? 'is-zero' : ''}`}>
                      {line.amount === 0 ? 'Included' : formatMoney(line.amount, currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {quote.groups.length === 0 && <p className="field-note">Start building to see a live price.</p>}
      </div>

      <div className="cost-footer">
        <div className="cost-total-row">
          <div>
            <span className="eyebrow">Estimated total</span>
            <span className="cost-vat">Estimate only · valid for 14 days</span>
          </div>
          <strong className="cost-total">{formatMoney(quote.total, currency)}</strong>
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={() => openModal('quote')}>
          Customer quote &amp; PDF
        </button>
        <button type="button" className="btn btn-soft btn-block" onClick={() => openModal('ai')}>
          <span aria-hidden="true">✦</span> Make it real
        </button>
      </div>
    </section>
  );
}

export function RightPanel() {
  const panelTab = useUiStore((state) => state.panelTab);
  const scrollRef = useRef<HTMLDivElement>(null);

  return (
    <aside className="panel panel-right no-print" aria-label="Item editor and live cost">
      <div className="panel-scroll" ref={scrollRef} data-cost-open={panelTab === 'cost' ? 'true' : 'false'}>
        <Inspector />
        <CostPanel />
      </div>
    </aside>
  );
}
