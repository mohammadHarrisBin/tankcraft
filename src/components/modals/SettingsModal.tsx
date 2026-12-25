import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  AlertCircle,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  PlugZap,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Store,
  Trash2,
  Waves,
} from 'lucide-react';
import { Modal } from '../Modal';
import { ItemSwatch } from '../BuilderPanel';
import { CATEGORY_LABELS, GRAIN_OPTIONS, MODELS_BY_CATEGORY } from '../../data/catalog';
import {
  AI_PROVIDERS,
  AI_SIZE_OPTIONS,
  aiErrorMessage,
  detectProviderModels,
  looksLikeImageModel,
  normalizeBaseUrl,
  providerIdForBaseUrl,
} from '../../lib/ai';
import { lighten } from '../../lib/color';
import { formatMoney, formatPriceShort } from '../../lib/pricing';
import { useAiStore } from '../../store/useAiStore';
import { useCatalogStore } from '../../store/useCatalogStore';
import { usePhotoAssetStore } from '../../store/usePhotoAssetStore';
import { useUiStore } from '../../store/useUiStore';
import type { AiMode, AiProvider, AiSettings, CatalogItem, Grain, ItemCategory, ModelKind, SettingsTab } from '../../types';

const SETTINGS_TABS: { id: SettingsTab; label: string; icon: typeof Store }[] = [
  { id: 'studio', label: 'Studio', icon: Store },
  { id: 'tank', label: 'Tank & fees', icon: Waves },
  { id: 'substrate', label: 'Substrate', icon: Layers },
  { id: 'library', label: 'Library', icon: Boxes },
  { id: 'ai', label: 'AI', icon: Sparkles },
];

/* ------------------------------------------------------------------ */
/* Editable fields that save on blur / Enter                           */
/* ------------------------------------------------------------------ */

function DraftInput({
  value,
  onCommit,
  ariaLabel,
  placeholder,
  maxLength = 60,
  className = 'text-input text-input-sm',
}: {
  value: string;
  onCommit: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  maxLength?: number;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <input
      className={className}
      type="text"
      value={draft}
      maxLength={maxLength}
      placeholder={placeholder}
      aria-label={ariaLabel}
      spellCheck={false}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const cleaned = draft.trim();
        if (!cleaned) {
          setDraft(value);
          return;
        }
        if (cleaned !== value) onCommit(cleaned);
        else setDraft(cleaned);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

function NumberField({
  value,
  onCommit,
  ariaLabel,
  prefix,
  suffix,
  step = 1,
  min = 0,
  max = 1000000,
}: {
  value: number;
  onCommit: (value: number) => void;
  ariaLabel: string;
  prefix?: string;
  suffix?: string;
  step?: number;
  min?: number;
  max?: number;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.round(Math.min(max, Math.max(min, parsed)) * 100) / 100;
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <div className="num-field">
      {prefix && <span className="num-affix">{prefix}</span>}
      <input
        type="number"
        inputMode="decimal"
        value={draft}
        min={min}
        max={max}
        step={step}
        aria-label={ariaLabel}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
      />
      {suffix && <span className="num-affix">{suffix}</span>}
    </div>
  );
}

function ColorField({
  value,
  onCommit,
  ariaLabel,
}: {
  value: string;
  onCommit: (value: string) => void;
  ariaLabel: string;
}) {
  const safe = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#888888';
  return (
    <input
      className="color-input"
      type="color"
      value={safe}
      aria-label={ariaLabel}
      onChange={(event) => onCommit(event.target.value)}
    />
  );
}

function SettingsSection({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="settings-section">
      <div className="settings-section-head">
        <div>
          <h3>{title}</h3>
          {hint && <p>{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Studio                                                              */
/* ------------------------------------------------------------------ */

function StudioTab() {
  const catalog = useCatalogStore((state) => state.catalog);
  const { setBrandName, setCurrency, resetCatalog } = useCatalogStore.getState();
  const showToast = useUiStore((state) => state.showToast);

  const handleReset = () => {
    if (
      window.confirm(
        'Reset the whole price list to the original TankCraft defaults? Custom items, names and prices will be replaced.',
      )
    ) {
      resetCatalog();
      showToast('Price list reset to defaults.', 'info');
    }
  };

  return (
    <>
      <SettingsSection
        title="Studio identity"
        hint="The name and currency show in the header, the live estimate, printed quotes and the browser tab."
      >
        <div className="form-grid">
          <label className="form-field">
            <span>App / studio name</span>
            <DraftInput
              value={catalog.brandName}
              onCommit={(value) => setBrandName(value)}
              ariaLabel="App or studio name"
              maxLength={40}
              className="text-input"
            />
            <small>Working name is TankCraft. Type your business name to rename the whole app.</small>
          </label>
          <label className="form-field">
            <span>Currency</span>
            <DraftInput
              value={catalog.currency}
              onCommit={(value) => setCurrency(value)}
              ariaLabel="Currency symbol"
              maxLength={5}
              className="text-input currency-input"
            />
            <small>Symbol or short code: S$, US$, RM, €, £. It appears before every price.</small>
          </label>
        </div>
        <div className="preview-line">
          <span>Price preview</span>
          <strong>{formatMoney(1234.5, catalog.currency)}</strong>
          <span className="preview-sep">·</span>
          <span>{formatPriceShort(68, catalog.currency)}</span>
          <span className="preview-sep">·</span>
          <span>{formatMoney(4.5, catalog.currency)}</span>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Data and defaults"
        hint="Everything is saved automatically in this browser. Clearing browser data removes saved prices and projects."
      >
        <div className="info-box">
          <strong>No account, no cloud.</strong>
          <p>
            Designs, saved projects, prices and the AI key stay on this device. Use Projects → Share link or
            Download file to move a design to another device.
          </p>
        </div>
        <button type="button" className="btn btn-danger-soft" onClick={handleReset}>
          <RotateCcw size={16} aria-hidden />
          Reset all prices and items to defaults
        </button>
      </SettingsSection>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Tank, options and fees                                              */
/* ------------------------------------------------------------------ */

function TankSettingsTab() {
  const catalog = useCatalogStore((state) => state.catalog);
  const {
    setTankPricing,
    setFees,
    updateGlass,
    addGlass,
    removeGlass,
    updateSupport,
    updateLighting,
    addLighting,
    removeLighting,
    updateBackground,
    addBackground,
    removeBackground,
  } = useCatalogStore.getState();
  const { currency } = catalog;

  return (
    <>
      <SettingsSection
        title="Tank base price"
        hint="The glass tank price is the base price plus the price per litre × water volume (L × W × H ÷ 1000)."
      >
        <div className="form-grid">
          <label className="form-field">
            <span>Base price per tank</span>
            <NumberField
              value={catalog.tank.basePrice}
              onCommit={(value) => setTankPricing({ basePrice: value })}
              prefix={currency}
              ariaLabel="Tank base price"
              step={1}
            />
          </label>
          <label className="form-field">
            <span>Price per litre</span>
            <NumberField
              value={catalog.tank.pricePerLitre}
              onCommit={(value) => setTankPricing({ pricePerLitre: value })}
              prefix={currency}
              suffix="/L"
              ariaLabel="Price per litre"
              step={0.1}
            />
          </label>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Glass styles"
        hint="Shown as choices in Tank → Glass style."
        action={
          <button type="button" className="btn btn-soft btn-sm" onClick={() => addGlass()}>
            <Plus size={15} aria-hidden />
            Add glass style
          </button>
        }
      >
        <div className="admin-list">
          {catalog.glass.map((option) => (
            <div className="admin-row admin-row-2" key={option.id}>
              <DraftInput
                value={option.name}
                onCommit={(name) => updateGlass(option.id, { name })}
                ariaLabel={`Glass style name: ${option.name}`}
              />
              <div className="admin-price-row">
                <NumberField
                  value={option.price}
                  onCommit={(price) => updateGlass(option.id, { price })}
                  prefix={currency}
                  ariaLabel={`Price for ${option.name}`}
                />
                <button
                  type="button"
                  className="icon-btn icon-btn-danger"
                  disabled={catalog.glass.length <= 1}
                  onClick={() => removeGlass(option.id)}
                  aria-label={`Delete ${option.name}`}
                  title={catalog.glass.length <= 1 ? 'Keep at least one glass style' : 'Delete glass style'}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection
        title="Cabinet or stand"
        hint="Priced per cm of tank length. A 60 cm tank with a cabinet at the default price costs 60 × 5.50 = S$330."
      >
        <div className="admin-list">
          {catalog.supports.map((option) => (
            <div className="admin-row admin-row-2" key={option.id}>
              <DraftInput
                value={option.name}
                onCommit={(name) => updateSupport(option.id, { name })}
                ariaLabel={`Support name: ${option.name}`}
              />
              {option.id === 'none' ? (
                <span className="static-price">Included · no support</span>
              ) : (
                <NumberField
                  value={option.pricePerCm}
                  onCommit={(pricePerCm) => updateSupport(option.id, { pricePerCm })}
                  prefix={currency}
                  suffix="/cm"
                  ariaLabel={`Price per cm for ${option.name}`}
                  step={0.1}
                />
              )}
            </div>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection
        title="Lighting"
        hint="Shown in the Lighting menu. A price of 0 shows as Included."
        action={
          <button type="button" className="btn btn-soft btn-sm" onClick={() => addLighting()}>
            <Plus size={15} aria-hidden />
            Add light
          </button>
        }
      >
        <div className="admin-list">
          {catalog.lightings.map((option) => (
            <div className="admin-row admin-row-2" key={option.id}>
              <DraftInput
                value={option.name}
                onCommit={(name) => updateLighting(option.id, { name })}
                ariaLabel={`Lighting name: ${option.name}`}
              />
              <div className="admin-price-row">
                <NumberField
                  value={option.price}
                  onCommit={(price) => updateLighting(option.id, { price })}
                  prefix={currency}
                  ariaLabel={`Price for ${option.name}`}
                />
                <button
                  type="button"
                  className="icon-btn icon-btn-danger"
                  disabled={catalog.lightings.length <= 1}
                  onClick={() => removeLighting(option.id)}
                  aria-label={`Delete ${option.name}`}
                  title={catalog.lightings.length <= 1 ? 'Keep at least one light' : 'Delete light'}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection
        title="Background colours"
        hint="Each background has a colour and an optional price."
        action={
          <button type="button" className="btn btn-soft btn-sm" onClick={() => addBackground()}>
            <Plus size={15} aria-hidden />
            Add background
          </button>
        }
      >
        <div className="admin-list">
          {catalog.backgrounds.map((option) => (
            <div className="admin-row admin-row-bg" key={option.id}>
              <DraftInput
                value={option.name}
                onCommit={(name) => updateBackground(option.id, { name })}
                ariaLabel={`Background name: ${option.name}`}
              />
              <ColorField
                value={option.color}
                onCommit={(color) => updateBackground(option.id, { color })}
                ariaLabel={`Colour for ${option.name}`}
              />
              <NumberField
                value={option.price}
                onCommit={(price) => updateBackground(option.id, { price })}
                prefix={currency}
                ariaLabel={`Price for ${option.name}`}
              />
              <button
                type="button"
                className="icon-btn icon-btn-danger"
                disabled={catalog.backgrounds.length <= 1}
                onClick={() => removeBackground(option.id)}
                aria-label={`Delete ${option.name}`}
                title={catalog.backgrounds.length <= 1 ? 'Keep at least one background' : 'Delete background'}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection
        title="Labour and delivery"
        hint="Set a fee to 0 to hide it. When a fee is above 0, the customer can tick it on or off in the live estimate."
      >
        <div className="form-grid">
          <label className="form-field">
            <span>Labour &amp; installation</span>
            <NumberField
              value={catalog.labourFee}
              onCommit={(value) => setFees({ labourFee: value })}
              prefix={currency}
              ariaLabel="Labour and installation fee"
            />
            <small>0 = not offered</small>
          </label>
          <label className="form-field">
            <span>Delivery &amp; handover</span>
            <NumberField
              value={catalog.deliveryFee}
              onCommit={(value) => setFees({ deliveryFee: value })}
              prefix={currency}
              ariaLabel="Delivery and handover fee"
            />
            <small>0 = not offered</small>
          </label>
        </div>
      </SettingsSection>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Substrate                                                           */
/* ------------------------------------------------------------------ */

function SubstrateTab() {
  const catalog = useCatalogStore((state) => state.catalog);
  const { updateSubstrate, addSubstrate, removeSubstrate } = useCatalogStore.getState();
  const { currency } = catalog;

  return (
    <SettingsSection
      title="Substrate beds"
      hint="Priced per square metre of tank footprint at a 4 cm bed. The first shade is the default colour; all shades appear as swatches in the Tank tab."
      action={
        <button type="button" className="btn btn-soft btn-sm" onClick={() => addSubstrate()}>
          <Plus size={15} aria-hidden />
          Add substrate
        </button>
      }
    >
      <div className="admin-list">
        {catalog.substrates.map((option) => (
          <div className="substrate-admin" key={option.id}>
            <div className="substrate-admin-head">
              <DraftInput
                value={option.name}
                onCommit={(name) => updateSubstrate(option.id, { name })}
                ariaLabel={`Substrate name: ${option.name}`}
              />
              <div className="substrate-admin-price">
                <NumberField
                  value={option.pricePerM2}
                  onCommit={(pricePerM2) => updateSubstrate(option.id, { pricePerM2 })}
                  prefix={currency}
                  suffix="/m²"
                  ariaLabel={`Price per square metre for ${option.name}`}
                />
                <select
                  className="select select-sm"
                  value={option.defaultGrain}
                  aria-label={`Default grain for ${option.name}`}
                  onChange={(event) => updateSubstrate(option.id, { defaultGrain: event.target.value as Grain })}
                >
                  {GRAIN_OPTIONS.map((grain) => (
                    <option key={grain.id} value={grain.id}>
                      Default: {grain.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="icon-btn icon-btn-danger"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Remove the substrate “${option.name}”? Tanks that use it will show no substrate and a bare glass bottom.`,
                      )
                    ) {
                      removeSubstrate(option.id);
                      useUiStore.getState().showToast(`Removed “${option.name}” from the substrate list.`, 'info');
                    }
                  }}
                  aria-label={`Delete ${option.name}`}
                  title="Delete substrate"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
            <div className="substrate-colors">
              <span className="field-label">Shades</span>
              {option.colors.map((color, index) => (
                <ColorField
                  key={`${option.id}:${index}`}
                  value={color}
                  ariaLabel={`${option.name} shade ${index + 1}`}
                  onCommit={(nextColor) => {
                    const nextColors = option.colors.map((entry, i) => (i === index ? nextColor : entry));
                    updateSubstrate(option.id, { colors: nextColors, defaultColor: nextColors[0] });
                  }}
                />
              ))}
            </div>
          </div>
        ))}
        {catalog.substrates.length === 0 && (
          <p className="field-note">
            No substrate beds yet. The tank can still use None (bare glass). Use Add substrate to create a new bed.
          </p>
        )}
      </div>
    </SettingsSection>
  );
}

/* ------------------------------------------------------------------ */
/* Library items                                                       */
/* ------------------------------------------------------------------ */

const LIBRARY_FILTERS: { id: 'all' | ItemCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'hardscape', label: 'Hardscape' },
  { id: 'plants', label: 'Plants' },
  { id: 'decor', label: 'Decor' },
  { id: 'fish', label: 'Fish' },
  { id: 'crew', label: 'Clean-up crew' },
];

const FALLBACK_SIZES: Record<ItemCategory, [number, number, number]> = {
  hardscape: [18, 18, 14],
  plants: [18, 26, 14],
  decor: [14, 16, 12],
  fish: [5, 3, 1.4],
  crew: [3, 2, 1.2],
};

function LibraryTab() {
  const catalog = useCatalogStore((state) => state.catalog);
  const { addItem, updateItem, removeItem } = useCatalogStore.getState();
  const showToast = useUiStore((state) => state.showToast);
  const { currency } = catalog;

  const [filter, setFilter] = useState<'all' | ItemCategory>('all');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ItemCategory>('hardscape');
  const [model, setModel] = useState<ModelKind>('rock');
  const [price, setPrice] = useState(35);
  const [color, setColor] = useState('#7c7f7a');

  const modelOptions = MODELS_BY_CATEGORY[category];
  const items = useMemo(
    () => catalog.items.filter((item) => filter === 'all' || item.category === filter),
    [catalog.items, filter],
  );

  const handleCategoryChange = (next: ItemCategory) => {
    setCategory(next);
    setModel(MODELS_BY_CATEGORY[next][0].value);
    const palette: Record<ItemCategory, string> = {
      hardscape: '#7c7f7a',
      plants: '#4f9558',
      decor: '#b59b7b',
      fish: '#4bb8d6',
      crew: '#b9613e',
    };
    setColor(palette[next]);
  };

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    const numericPrice = price;
    if (!cleanName) {
      showToast('Give the new item a name first.', 'error');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      showToast('Enter a price of 0 or more.', 'error');
      return;
    }
    const template = catalog.items.find((item) => item.model === model);
    const size: [number, number, number] = template ? [...template.size] : [...FALLBACK_SIZES[category]];
    addItem({
      name: cleanName,
      category,
      model,
      price: numericPrice,
      color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#7c7f7a',
      secondaryColor: lighten(color, 0.24),
      size,
      description: `Custom ${CATEGORY_LABELS[category].toLowerCase()} item`,
    });
    setFilter(category);
    setName('');
    showToast(`Added “${cleanName}” to ${CATEGORY_LABELS[category]}.`, 'success');
  };

  const handleRemove = (item: CatalogItem) => {
    if (
      window.confirm(
        `Remove “${item.name}” from the library? Saved designs that use it will no longer show or price it.`,
      )
    ) {
      if (item.photoId) usePhotoAssetStore.getState().removeAsset(item.photoId);
      removeItem(item.id);
      showToast(`Removed “${item.name}” from the library.`, 'info');
    }
  };

  return (
    <>
      <SettingsSection
        title="Add a new item"
        hint="New items use the shape of the model you pick, get the default size of that model, and appear in the library right away."
      >
        <form className="lib-admin-form" onSubmit={handleAdd}>
          <label className="form-field lib-name-field">
            <span>Name</span>
            <input
              className="text-input"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Basalt Pebble"
              maxLength={60}
              aria-label="New item name"
            />
          </label>
          <label className="form-field">
            <span>Category</span>
            <select
              className="select"
              value={category}
              onChange={(event) => handleCategoryChange(event.target.value as ItemCategory)}
              aria-label="New item category"
            >
              {LIBRARY_FILTERS.filter((entry) => entry.id !== 'all').map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Shape / model</span>
            <select
              className="select"
              value={model}
              onChange={(event) => setModel(event.target.value as ModelKind)}
              aria-label="New item shape"
            >
              {modelOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field lib-price-field">
            <span>Price each</span>
            <NumberField
              value={price}
              onCommit={(value) => setPrice(value)}
              prefix={currency}
              ariaLabel="New item price"
              step={0.5}
            />
          </label>
          <label className="form-field lib-color-field">
            <span>Colour</span>
            <ColorField value={color} onCommit={setColor} ariaLabel="New item colour" />
          </label>
          <button type="submit" className="btn btn-primary lib-add-btn">
            <Plus size={16} aria-hidden />
            Add item
          </button>
        </form>
      </SettingsSection>

      <SettingsSection
        title="Library items"
        hint="Edit a name or price, then press Enter or tap outside the field to save. Remove items you do not sell."
      >
        <div className="chip-row" role="group" aria-label="Filter library items">
          {LIBRARY_FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`chip ${filter === entry.id ? 'is-active' : ''}`}
              onClick={() => setFilter(entry.id)}
              aria-pressed={filter === entry.id}
            >
              {entry.label}
              <span>
                {entry.id === 'all'
                  ? catalog.items.length
                  : catalog.items.filter((item) => item.category === entry.id).length}
              </span>
            </button>
          ))}
        </div>

        <div className="admin-list admin-library-list">
          {items.map((item) => (
            <div className="admin-row admin-row-item" key={item.id}>
              <ItemSwatch item={item} />
              <div className="admin-item-main">
                <DraftInput
                  value={item.name}
                  onCommit={(nextName) => updateItem(item.id, { name: nextName })}
                  ariaLabel={`Item name: ${item.name}`}
                />
                <span className="admin-item-meta">
                  {CATEGORY_LABELS[item.category]} ·{' '}
                  {item.model === 'photo' ? 'Imported photo asset' : item.custom ? 'Custom item' : 'Built-in'}
                </span>
              </div>
              <NumberField
                value={item.price}
                onCommit={(nextPrice) => updateItem(item.id, { price: nextPrice })}
                prefix={currency}
                ariaLabel={`Price for ${item.name}`}
                step={0.5}
              />
              <ColorField
                value={item.color}
                onCommit={(nextColor) => updateItem(item.id, { color: nextColor })}
                ariaLabel={`Colour for ${item.name}`}
              />
              <button
                type="button"
                className="icon-btn icon-btn-danger"
                onClick={() => handleRemove(item)}
                aria-label={`Remove ${item.name} from the library`}
                title="Remove from library"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {items.length === 0 && <p className="field-note">No items in this category yet. Add one above.</p>}
        </div>
      </SettingsSection>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* AI preview settings                                                 */
/* ------------------------------------------------------------------ */

const AI_MODE_HELP: Record<AiMode, string> = {
  auto: 'Recommended. Uses the request formats that fit the selected provider through the local proxy. OpenRouter uses /chat/completions. OpenAI tries /images/edits, then /images/generations. Custom endpoints also try a chat image request.',
  edits: 'Send the snapshot in an edit request. OpenRouter sends it in /chat/completions. OpenAI and custom endpoints try /images/edits in the JSON format, then the multipart format.',
  generations: 'Build the image from the scene brief. OpenRouter uses /chat/completions. OpenAI tries /images/generations. Custom endpoints then try a chat image request. OpenRouter, OpenAI and custom endpoints do not receive the snapshot in this mode.',
};

const MODEL_SUGGESTIONS: Record<AiProvider, string[]> = {
  openai: ['gpt-image-1'],
  openrouter: ['google/gemini-2.5-flash-image'],
  custom: ['gpt-image-1', 'google/gemini-2.5-flash-image'],
};

function sameAiSettings(a: AiSettings, b: AiSettings): boolean {
  return (
    a.provider === b.provider &&
    normalizeBaseUrl(a.baseUrl) === normalizeBaseUrl(b.baseUrl) &&
    a.model.trim() === b.model.trim() &&
    a.size.trim() === b.size.trim() &&
    a.mode === b.mode
  );
}

function ModelPicker({ models, imageModels, value, onSelect }: { models: string[]; imageModels: string[]; value: string; onSelect: (model: string) => void }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'image'>('all');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const imageSet = useMemo(() => new Set(imageModels), [imageModels]);
  const isImageModel = (model: string) => imageSet.has(model) || looksLikeImageModel(model);
  const markedImageModels = useMemo(() => models.filter(isImageModel), [models, imageSet]);
  const otherModels = useMemo(() => models.filter((model) => !isImageModel(model)), [models, imageSet]);
  const currentIsImage = isImageModel(value);
  const isKnown = models.includes(value);

  const renderOption = (model: string) => {
    const image = isImageModel(model);
    return (
      <button
        key={model}
        type="button"
        role="option"
        aria-selected={model === value}
        className={`model-option ${model === value ? 'is-selected' : ''}`}
        onClick={() => {
          onSelect(model);
          setOpen(false);
        }}
      >
        <span className="model-option-id">{model}</span>
        {image && <span className="model-image-badge">Image</span>}
        {model === value && <Check size={14} aria-hidden />}
      </button>
    );
  };

  return (
    <div className="model-picker" ref={wrapRef}>
      <button
        type="button"
        className={`model-picker-trigger ${open ? 'is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Detected models (${models.length} found). Current model: ${value || 'none'}`}
        onClick={() => {
          setOpen((current) => {
            const next = !current;
            // Bring the whole list into view inside the settings scroll area.
            if (next) window.requestAnimationFrame(() => wrapRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
            return next;
          });
        }}
      >
        <span className="model-picker-value">{value || 'Choose a model'}</span>
        {value && currentIsImage && <span className="model-image-badge">Image</span>}
        {value && !currentIsImage && !isKnown && <span className="model-custom-badge">Typed</span>}
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <div className="model-picker-panel">
          <div className="model-picker-head">
            <span>{models.length} models from your endpoint</span>
            <div className="model-filter" role="group" aria-label="Filter detected models">
              <button type="button" className={filter === 'all' ? 'is-active' : ''} onClick={() => setFilter('all')} aria-pressed={filter === 'all'}>
                All {models.length}
              </button>
              {markedImageModels.length > 0 && (
                <button type="button" className={filter === 'image' ? 'is-active' : ''} onClick={() => setFilter('image')} aria-pressed={filter === 'image'}>
                  Image {markedImageModels.length}
                </button>
              )}
            </div>
          </div>
          <div className="model-picker-list" role="listbox" aria-label="Detected models">
            {filter === 'image' ? (
              markedImageModels.map(renderOption)
            ) : (
              <>
                {markedImageModels.length > 0 && <div className="model-group-label">Image-capable models ({markedImageModels.length})</div>}
                {markedImageModels.map(renderOption)}
                {otherModels.length > 0 && (
                  <div className="model-group-label">{markedImageModels.length > 0 ? 'Other models' : 'Models'} ({otherModels.length})</div>
                )}
                {otherModels.map(renderOption)}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AiSettingsTab() {
  const saved = useAiStore((state) => state.settings);
  const { updateSettings, clearKey, resetSettings } = useAiStore.getState();
  const openModal = useUiStore((state) => state.openModal);
  const showToast = useUiStore((state) => state.showToast);

  // The key is never shown after it is saved. Type a new key here to replace it.
  const [draft, setDraft] = useState<AiSettings>(saved);
  const [draftKey, setDraftKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [imageModels, setImageModels] = useState<string[]>([]);
  const [detectState, setDetectState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [detectError, setDetectError] = useState('');
  const [testState, setTestState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [saveNotice, setSaveNotice] = useState<'idle' | 'saved'>('idle');
  const abortRef = useRef<AbortController | null>(null);

  // Follow store changes made by Save, Reset, Clear key, or a shared design.
  useEffect(() => {
    setDraft(saved);
  }, [saved]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const hasSavedKey = saved.apiKey.trim().length > 0;
  const newKey = draftKey.trim();
  const effectiveKey = newKey || saved.apiKey.trim();
  const hasKey = effectiveKey.length > 0;
  const provider = AI_PROVIDERS.find((entry) => entry.id === draft.provider) ?? AI_PROVIDERS[0];
  const baseUrl = draft.baseUrl.trim();
  const validBaseUrl = /^https?:\/\//i.test(baseUrl);
  const dirty = newKey.length > 0 || !sameAiSettings(draft, saved);
  const detectedImageModels = useMemo(
    () => Array.from(new Set([...imageModels, ...models.filter(looksLikeImageModel)])),
    [imageModels, models],
  );
  const imageCount = detectedImageModels.length;
  const modelSuggestions = useMemo(
    () => Array.from(new Set([...models, ...MODEL_SUGGESTIONS[draft.provider]])),
    [models, draft.provider],
  );
  const selectedLooksLikeImage = looksLikeImageModel(draft.model) || detectedImageModels.includes(draft.model);
  const keyHint = newKey
    ? 'New key is not saved yet. Press Save to keep it in this browser.'
    : hasSavedKey
      ? 'A key is saved in this browser. It is hidden and never shown on the page again.'
      : 'No key is saved. Leave it empty to see the mock placeholder.';

  const resetDetection = () => {
    abortRef.current?.abort();
    setModels([]);
    setImageModels([]);
    setDetectState('idle');
    setDetectError('');
    setTestState('idle');
    setTestMessage('');
    setFormError('');
    setSaveNotice('idle');
  };

  const handleProviderChange = (providerId: AiProvider) => {
    const preset = AI_PROVIDERS.find((entry) => entry.id === providerId);
    resetDetection();
    setDraft((prev) => ({
      ...prev,
      provider: providerId,
      baseUrl: providerId === 'custom' ? prev.baseUrl : preset?.baseUrl ?? prev.baseUrl,
      model: providerId === 'custom' || !preset?.defaultModel ? prev.model : preset.defaultModel,
    }));
  };

  const handleBaseUrlChange = (value: string) => {
    resetDetection();
    setDraft((prev) => ({ ...prev, baseUrl: value, provider: providerIdForBaseUrl(value) }));
  };

  const handleKeyChange = (value: string) => {
    abortRef.current?.abort();
    setDraftKey(value);
    setModels([]);
    setImageModels([]);
    setDetectState('idle');
    setDetectError('');
    setTestState('idle');
    setTestMessage('');
    setFormError('');
    setSaveNotice('idle');
  };

  const handleModelChange = (value: string) => {
    setDraft((prev) => ({ ...prev, model: value }));
    setFormError('');
    setSaveNotice('idle');
  };

  const validateFields = (): string | null => {
    if (!baseUrl) return 'Enter the base URL for your provider.';
    if (!validBaseUrl) return 'The base URL must start with http:// or https://.';
    if (!draft.model.trim()) return 'Choose a model from the list, or type a model name.';
    return null;
  };

  /** Save the draft fields and the typed key (or keep the saved key when the field is empty). */
  const commitDraft = (): AiSettings | null => {
    const problem = validateFields();
    if (problem) {
      setFormError(problem);
      setSaveNotice('idle');
      return null;
    }
    const clean: AiSettings = {
      provider: draft.provider,
      apiKey: newKey || saved.apiKey,
      baseUrl: normalizeBaseUrl(baseUrl),
      model: draft.model.trim(),
      size: draft.size.trim() || '1024x1024',
      mode: draft.mode,
    };
    updateSettings(clean);
    setDraft(clean);
    setDraftKey('');
    setShowKey(false);
    setFormError('');
    return clean;
  };

  const handleSave = () => {
    const clean = commitDraft();
    if (!clean) return;
    setSaveNotice('saved');
    showToast(
      newKey ? 'AI settings and key saved in this browser.' : 'AI settings saved in this browser.',
      'success',
    );
  };

  const runDetection = async (purpose: 'detect' | 'test') => {
    const problem = !validBaseUrl
      ? 'The base URL must start with http:// or https://.'
      : !effectiveKey
        ? 'Add your API key first.'
        : null;
    if (problem) {
      if (purpose === 'detect') {
        setDetectState('error');
        setDetectError(problem);
      } else {
        setTestState('error');
        setTestMessage(problem);
      }
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setFormError('');
    setSaveNotice('idle');
    if (purpose === 'detect') {
      setDetectState('loading');
      setDetectError('');
      setModels([]);
    } else {
      setTestState('testing');
      setTestMessage('');
    }

    try {
      const result = await detectProviderModels({ baseUrl, apiKey: effectiveKey, signal: controller.signal });
      if (controller.signal.aborted) return;
      const found = result.models;
      const images = result.imageModels.filter((model) => found.includes(model));
      setModels(found);
      setImageModels(result.imageModels);
      setDetectState('done');
      setDetectError('');
      // Keep the model when the endpoint returned it. Otherwise pick the first image-capable model.
      setDraft((prev) => {
        if (prev.model && found.includes(prev.model)) return prev;
        const pick = images[0] ?? found[0];
        return pick ? { ...prev, model: pick } : prev;
      });
      if (purpose === 'test') {
        setTestState('ok');
        setTestMessage(
          found.length > 0
            ? `Connection works. Found ${found.length} ${found.length === 1 ? 'model' : 'models'} through the local proxy; ${images.length} can output images.`
            : 'Connection works, but the endpoint returned no models. Type the model name by hand.',
        );
      }
    } catch (caught) {
      if (controller.signal.aborted) return;
      const message = aiErrorMessage(caught);
      if (purpose === 'detect') {
        setDetectState('error');
        setDetectError(message);
      } else {
        setTestState('error');
        setTestMessage(message);
      }
    }
  };

  const handleReset = () => {
    if (!window.confirm('Reset the provider, base URL, model and size to the OpenAI defaults? Your saved key is kept.')) return;
    resetSettings();
    const fresh = useAiStore.getState().settings;
    resetDetection();
    setDraft(fresh);
    setDraftKey('');
    setShowKey(false);
    setSaveNotice('saved');
    showToast('Endpoint defaults restored. Your saved key is kept.', 'info');
  };

  const handleClearKey = () => {
    if (!window.confirm('Remove the saved API key from this browser?')) return;
    clearKey();
    abortRef.current?.abort();
    setDraftKey('');
    setShowKey(false);
    setModels([]);
    setImageModels([]);
    setDetectState('idle');
    setDetectError('');
    setTestState('idle');
    setTestMessage('');
    showToast('Saved API key removed from this browser.', 'info');
  };

  const handleTryPreview = () => {
    if (!hasKey) {
      setFormError('Add an API key first.');
      return;
    }
    const clean = commitDraft();
    if (!clean) return;
    setSaveNotice('saved');
    openModal('ai');
  };

  const saveLabel = saveNotice === 'saved' && !dirty ? 'Saved' : 'Save';

  return (
    <>
      <div className="ai-notice ai-notice-warn" role="note">
        <AlertCircle size={20} aria-hidden />
        <div>
          <strong>Nebius Token Factory no longer has image models.</strong>
          <p>
            Nebius shut down its hosted image generation API in April 2026, so that provider cannot make
            previews. Pick OpenRouter, OpenAI or another provider that offers image models.
          </p>
        </div>
      </div>

      <SettingsSection
        title="Image model connection"
        hint="Bring your own OpenAI-compatible endpoint. The key is stored only in this browser. Each request goes through the local proxy."
        action={
          <span className={`status-pill ${newKey || !hasSavedKey ? 'is-warn' : 'is-ok'}`}>
            <KeyRound size={13} aria-hidden />
            {newKey ? 'New key (not saved)' : hasSavedKey ? 'Key saved' : 'No key set'}
          </span>
        }
      >
        <div className="form-grid form-grid-single">
          <label className="form-field">
            <span>Provider preset</span>
            <select
              className="select"
              value={draft.provider}
              onChange={(event) => handleProviderChange(event.target.value as AiProvider)}
              aria-label="AI provider preset"
            >
              {AI_PROVIDERS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}{entry.id === 'custom' ? ' (any OpenAI-compatible endpoint)' : ''}
                </option>
              ))}
            </select>
            <small>{provider.hint}</small>
          </label>

          <label className="form-field">
            <span>Base URL</span>
            <input
              className="text-input"
              type="url"
              value={draft.baseUrl}
              onChange={(event) => handleBaseUrlChange(event.target.value)}
              placeholder="https://api.openai.com/v1"
              spellCheck={false}
              aria-label="Image provider base URL"
            />
            <small>
              Usually ends with /v1. Detect models calls <code>GET {normalizeBaseUrl(baseUrl) || '…'}/models</code>{' '}
              through the local proxy at <code>/api/ai/proxy</code>. The proxy adds your key in the Authorization header.
            </small>
          </label>

          <div className="form-field">
            <label className="field-label" htmlFor="ai-api-key">API key</label>
            <div className="ai-key-row">
              <input
                id="ai-api-key"
                className="text-input"
                type={showKey ? 'text' : 'password'}
                value={draftKey}
                onChange={(event) => handleKeyChange(event.target.value)}
                placeholder={hasSavedKey ? 'Saved key is hidden. Type a new key to replace it.' : 'Paste your provider API key'}
                autoComplete="off"
                spellCheck={false}
                aria-label="Image model API key"
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowKey((value) => !value)}
                aria-label={showKey ? 'Hide typed API key' : 'Show typed API key'}
                title={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
              <button
                type="button"
                className="btn btn-soft btn-sm ai-detect-btn"
                onClick={() => void runDetection('detect')}
                disabled={detectState === 'loading' || !hasKey || !validBaseUrl}
                title={
                  !hasKey
                    ? 'Add an API key first'
                    : !validBaseUrl
                      ? 'Enter a valid base URL first'
                      : 'Get the model list from this endpoint'
                }
              >
                {detectState === 'loading' ? <Loader2 size={14} className="spin" aria-hidden /> : null}
                {detectState === 'loading' ? 'Detecting…' : 'Detect models'}
              </button>
            </div>
            <small>{keyHint} On each request it goes to the local TankCraft server, which forwards it to this base URL in the Authorization header and never logs it.</small>
          </div>

          <div className="form-field">
            <label className="field-label" htmlFor="ai-model-input">Model</label>

            {detectState === 'loading' && (
              <div className="ai-detect-result" role="status">
                <Loader2 size={16} className="spin" aria-hidden />
                <div>
                  <strong>Checking the endpoint…</strong>
                  <p>GET {normalizeBaseUrl(baseUrl)}/models through the local proxy</p>
                </div>
              </div>
            )}

            {detectState === 'done' && (
              <div className="ai-detect-result is-ok" role="status">
                <CheckCircle2 size={16} aria-hidden />
                <div>
                  <strong>
                    Found {models.length} {models.length === 1 ? 'model' : 'models'}.
                    {models.length > 0 ? ` ${imageCount} can output images.` : ''}
                  </strong>
                  <p>
                    {models.length > 0
                      ? 'Image models are marked and listed first. Pick any model below, or type one by hand.'
                      : 'The endpoint returned an empty list. Type the model name by hand.'}
                  </p>
                </div>
              </div>
            )}

            {detectState === 'error' && (
              <div className="ai-detect-result is-error" role="alert">
                <AlertCircle size={16} aria-hidden />
                <div>
                  <strong>Could not detect models.</strong>
                  <p>{detectError}</p>
                  <p>You can still type the model name by hand below.</p>
                </div>
              </div>
            )}

            {models.length > 0 && (
              <ModelPicker models={models} imageModels={detectedImageModels} value={draft.model} onSelect={handleModelChange} />
            )}

            <input
              id="ai-model-input"
              className="text-input"
              type="text"
              list="ai-model-options"
              value={draft.model}
              onChange={(event) => handleModelChange(event.target.value)}
              placeholder={provider.id === 'openrouter' ? 'google/gemini-2.5-flash-image' : provider.id === 'openai' ? 'gpt-image-1' : 'Type a model name'}
              spellCheck={false}
              aria-label="Image model name"
            />
            <datalist id="ai-model-options">
              {modelSuggestions.map((model) => (
                <option key={model} value={model} />
              ))}
            </datalist>
            <small>
              {models.length > 0
                ? 'The dropdown marks image-capable models from your endpoint. You can also type any model name here.'
                : provider.id === 'openrouter'
                  ? 'Press Detect models, or type google/gemini-2.5-flash-image. OpenRouter image models use chat completions.'
                  : provider.id === 'openai'
                    ? 'Press Detect models, or type gpt-image-1 for OpenAI.'
                    : 'Press Detect models to list the models from your endpoint, or type a model name your provider supports.'}
            </small>
            {draft.model.trim() && !selectedLooksLikeImage && (
              <span className="ai-model-warning">
                <AlertCircle size={14} aria-hidden />
                “{draft.model.trim()}” does not look like an image model. Pick an image model for photo previews, or
                keep it if you know it can make images.
              </span>
            )}
          </div>

          <div className="form-grid form-grid-2">
            <label className="form-field">
              <span>Image size</span>
              <input
                className="text-input"
                type="text"
                list="ai-size-options"
                value={draft.size}
                onChange={(event) => {
                  setDraft((prev) => ({ ...prev, size: event.target.value }));
                  setSaveNotice('idle');
                }}
                placeholder="1024x1024"
                spellCheck={false}
                aria-label="Image size"
              />
              <datalist id="ai-size-options">
                {AI_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size} />
                ))}
              </datalist>
              <small>1024x1024, 1536x1024 or 1024x1536. Landscape pairs well with most tanks.</small>
            </label>
            <label className="form-field">
              <span>How to send the snapshot</span>
              <select
                className="select"
                value={draft.mode}
                onChange={(event) => {
                  setDraft((prev) => ({ ...prev, mode: event.target.value as AiMode }));
                  setSaveNotice('idle');
                }}
                aria-label="Preview request mode"
              >
                <option value="auto">Auto — best format for this provider (recommended)</option>
                <option value="edits">Snapshot edit</option>
                <option value="generations">Text brief only (no snapshot)</option>
              </select>
              <small>{AI_MODE_HELP[draft.mode]}</small>
            </label>
          </div>
        </div>

        {testState !== 'idle' && (
          <div
            className={`ai-detect-result test-result ${testState === 'ok' ? 'is-ok' : testState === 'error' ? 'is-error' : ''}`}
            role="status"
          >
            {testState === 'testing' ? (
              <Loader2 size={16} className="spin" aria-hidden />
            ) : testState === 'ok' ? (
              <CheckCircle2 size={16} aria-hidden />
            ) : (
              <AlertCircle size={16} aria-hidden />
            )}
            <div>
              <strong>
                {testState === 'testing'
                  ? 'Testing the connection…'
                  : testState === 'ok'
                    ? 'Connection works'
                    : 'Connection failed'}
              </strong>
              {testState === 'testing' ? (
                <p>Calling GET {normalizeBaseUrl(baseUrl)}/models through the local proxy.</p>
              ) : (
                <p>{testMessage}</p>
              )}
              {testState === 'error' && (
                <p>
                  Fix the cause above, then press Test connection again. You can also type the model name by hand
                  and try Make it real.
                </p>
              )}
            </div>
          </div>
        )}

        {formError && (
          <div className="ai-detect-result is-error" role="alert">
            <AlertCircle size={16} aria-hidden />
            <div>
              <strong>{formError}</strong>
            </div>
          </div>
        )}
      </SettingsSection>

      <div className="info-box">
        <strong>What happens when you press “Make it real”</strong>
        <p>
          The app captures the current 3D view, adds a detailed scene brief and sends the request to the local
          proxy at /api/ai/proxy. The proxy forwards it to your provider with your key in the Authorization header.
          The browser never calls the provider directly, and the proxy does not store or log your key. Auto mode
          uses the formats that fit the selected provider. A provider can receive more than one request when an
          endpoint is missing, so watch your usage page. Images return to this browser and are not uploaded
          anywhere else. Leave the key empty to see the mock placeholder again.
        </p>
      </div>

      <div className="settings-actions-row">
        <button type="button" className="btn btn-primary" onClick={handleSave} title="Save these settings in this browser">
          {saveLabel === 'Saved' ? <Check size={16} aria-hidden /> : <Save size={16} aria-hidden />}
          {saveLabel}
        </button>
        <button
          type="button"
          className="btn btn-soft"
          onClick={() => void runDetection('test')}
          disabled={testState === 'testing' || !hasKey || !validBaseUrl}
          title={
            !hasKey
              ? 'Add an API key first'
              : !validBaseUrl
                ? 'Enter a valid base URL first'
                : 'Check the endpoint and key without making an image'
          }
        >
          {testState === 'testing' ? <Loader2 size={16} className="spin" aria-hidden /> : <PlugZap size={16} aria-hidden />}
          {testState === 'testing' ? 'Testing…' : 'Test connection'}
        </button>
        <button
          type="button"
          className="btn btn-soft"
          onClick={handleTryPreview}
          disabled={!hasKey}
          title={hasKey ? 'Save these settings and open the Make it real preview' : 'Add an API key first'}
        >
          <Sparkles size={16} aria-hidden />
          Try a preview
        </button>
        <button type="button" className="btn btn-ghost" onClick={handleReset}>
          <RotateCcw size={16} aria-hidden />
          Reset defaults
        </button>
        <button type="button" className="btn btn-danger-soft" onClick={handleClearKey} disabled={!hasSavedKey}>
          <Trash2 size={16} aria-hidden />
          Clear saved key
        </button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Modal shell                                                         */
/* ------------------------------------------------------------------ */

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const activeTab = useUiStore((state) => state.settingsTab);
  const setSettingsTab = useUiStore((state) => state.setSettingsTab);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  return (
    <Modal
      title="Settings & price list"
      subtitle="Edit prices, rename or add items, and connect your image model. Changes save in this browser."
      onClose={onClose}
      size="xl"
      className="settings-modal"
      bodyClassName="settings-body"
    >
      <div className="settings-layout">
        <nav className="settings-nav" role="tablist" aria-label="Settings sections">
          {SETTINGS_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              className={`settings-nav-btn ${activeTab === id ? 'is-active' : ''}`}
              onClick={() => setSettingsTab(id)}
            >
              <Icon size={16} aria-hidden />
              {label}
            </button>
          ))}
        </nav>
        <div className="settings-content" ref={contentRef} role="tabpanel">
          {activeTab === 'studio' && <StudioTab />}
          {activeTab === 'tank' && <TankSettingsTab />}
          {activeTab === 'substrate' && <SubstrateTab />}
          {activeTab === 'library' && <LibraryTab />}
          {activeTab === 'ai' && <AiSettingsTab />}
        </div>
      </div>
    </Modal>
  );
}

