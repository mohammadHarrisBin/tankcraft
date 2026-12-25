import { Fragment, useEffect, useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { Modal } from '../Modal';
import {
  NO_SUBSTRATE_ID,
  findPreset,
  getBackground,
  getGlass,
  getLighting,
  getSubstrate,
  getSupport,
} from '../../data/catalog';
import {
  calculateQuote,
  formatDimensions,
  formatLitres,
  formatMoney,
  tankLitres,
} from '../../lib/pricing';
import { sceneBridge } from '../scene/sceneBridge';
import { useCatalogStore } from '../../store/useCatalogStore';
import { useDesignStore } from '../../store/useDesignStore';

function formatLongDate(date: Date): string {
  return new Intl.DateTimeFormat('en-SG', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

function quoteReference(designId: string, now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const tail = designId.replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase() || 'TANK';
  return `Q-${y}${m}${d}-${tail}`;
}

export function QuoteModal({ onClose }: { onClose: () => void }) {
  const design = useDesignStore((state) => state.design);
  const catalog = useCatalogStore((state) => state.catalog);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [preparedFor, setPreparedFor] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    let frame = 0;
    const timer = window.setTimeout(() => {
      frame = window.requestAnimationFrame(() => {
        setSnapshot(sceneBridge.snapshot?.() ?? null);
      });
    }, 40);
    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  const quote = useMemo(() => calculateQuote(design, catalog), [design, catalog]);
  const now = useMemo(() => new Date(), []);
  const preset = findPreset(design.tank.length, design.tank.width, design.tank.height);
  const glass = getGlass(catalog, design.tank.glassId);
  const support = getSupport(catalog, design.tank.supportId);
  const lighting = getLighting(catalog, design.tank.lightingId);
  const background = getBackground(catalog, design.tank.backgroundId);
  const substrate = getSubstrate(catalog, design.substrate.substrateId);
  const { currency } = catalog;
  const litres = tankLitres(design.tank.length, design.tank.width, design.tank.height);

  const handlePrint = () => {
    document.body.classList.add('printing-quote');
    const cleanup = () => {
      document.body.classList.remove('printing-quote');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    // Give the browser one frame to apply the print layout.
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 800);
    }, 80);
  };

  const feeNote =
    catalog.deliveryFee > 0 && !design.includeDelivery
      ? 'Delivery is not included in this quote.'
      : catalog.labourFee > 0 && !design.includeLabour
        ? 'Installation labour is not included in this quote.'
        : '';

  return (
    <Modal
      title="Customer quote"
      subtitle="Check the details, then print or save a clean PDF for your customer."
      onClose={onClose}
      size="xl"
      className="quote-modal"
    >
      <div className="quote-toolbar no-print">
        <div className="quote-toolbar-text">
          <strong>{formatMoney(quote.total, currency)}</strong>
          <span>
            {design.name || 'Untitled aquascape'} · ready to print
          </span>
        </div>
        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={handlePrint}>
            <Printer size={17} aria-hidden />
            Print / Save as PDF
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <X size={16} aria-hidden />
            Close
          </button>
        </div>
      </div>

      <article className="print-sheet">
        <header className="sheet-head">
          <div>
            <div className="sheet-brand">{catalog.brandName}</div>
            <div className="sheet-brand-sub">Aquascape Studio · custom aquariums</div>
          </div>
          <div className="sheet-meta">
            <div>
              <span>Quote</span>
              <strong>{quoteReference(design.id, now)}</strong>
            </div>
            <div>
              <span>Date</span>
              <strong>{formatLongDate(now)}</strong>
            </div>
          </div>
        </header>

        <div className="sheet-title">
          <span className="sheet-eyebrow">Aquascape proposal</span>
          <h1>{design.name || 'Untitled aquascape'}</h1>
          <div className="sheet-prepared">
            <label htmlFor="quote-prepared">Prepared for</label>
            <input
              id="quote-prepared"
              className="sheet-input"
              value={preparedFor}
              onChange={(event) => setPreparedFor(event.target.value)}
              placeholder="Customer name (optional)"
            />
          </div>
        </div>

        <div className="sheet-hero">
          {snapshot ? (
            <img className="sheet-photo" src={snapshot} alt={`3D preview of ${design.name || 'the aquarium'}`} />
          ) : (
            <div className="sheet-photo sheet-photo-fallback">
              <span>3D preview appears here</span>
            </div>
          )}
          <dl className="sheet-specs">
            <div>
              <dt>Tank</dt>
              <dd>
                {preset ? preset.name : 'Custom tank'} · {formatDimensions(design.tank.length, design.tank.width, design.tank.height)}
              </dd>
            </div>
            <div>
              <dt>Volume</dt>
              <dd>{formatLitres(litres)}</dd>
            </div>
            <div>
              <dt>Glass</dt>
              <dd>{glass.name}</dd>
            </div>
            <div>
              <dt>Support</dt>
              <dd>{support.id === 'none' ? 'No support (tank only)' : support.name}</dd>
            </div>
            <div>
              <dt>Lighting</dt>
              <dd>{lighting.name}</dd>
            </div>
            <div>
              <dt>Background</dt>
              <dd>{background.name}</dd>
            </div>
            <div>
              <dt>Substrate</dt>
              <dd>
                {substrate.id === NO_SUBSTRATE_ID
                  ? 'No substrate (bare glass bottom)'
                  : `${substrate.name}, ${design.substrate.grain} grain, 4 cm bed`}
              </dd>
            </div>
            <div>
              <dt>Live stock</dt>
              <dd>{quote.liveCount} fish &amp; clean-up crew for the look</dd>
            </div>
          </dl>
        </div>

        <table className="sheet-table">
          <tbody>
            {quote.groups.map((group) => (
              <Fragment key={group.key}>
                <tr className="sheet-group-row">
                  <td colSpan={2}>{group.label}</td>
                </tr>
                {group.lines.map((line) => (
                  <tr key={line.id} className="sheet-line-row">
                    <td>
                      <span className="sheet-line-label">{line.label}</span>
                      {line.detail && <small>{line.detail}</small>}
                    </td>
                    <td className="sheet-amount">
                      {line.amount === 0 ? 'Included' : formatMoney(line.amount, currency)}
                    </td>
                  </tr>
                ))}
                <tr className="sheet-sub-row">
                  <td>Subtotal · {group.label}</td>
                  <td className="sheet-amount">{formatMoney(group.amount, currency)}</td>
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>

        <div className="sheet-total">
          <div>
            <span className="sheet-total-label">Estimated total</span>
            <span className="sheet-total-note">
              All prices in {currency}. {feeNote}
            </span>
          </div>
          <strong>{formatMoney(quote.total, currency)}</strong>
        </div>

        <div className="sheet-notes">
          <label htmlFor="quote-notes">Notes for the customer</label>
          <textarea
            id="quote-notes"
            className="sheet-textarea"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Optional: deposit, delivery date, or a note about the design…"
            rows={2}
          />
        </div>

        <footer className="sheet-foot">
          <p>
            This quote is an estimate based on the design above and is valid for 14 days. Live plants and fish vary
            slightly in size and colour. Fish and clean-up crew are listed for the look of the final tank; their
            availability can change.
          </p>
          <p>
            Thank you for designing with {catalog.brandName}. We would love to build this aquarium with you.
          </p>
        </footer>
      </article>
    </Modal>
  );
}
