import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Eye,
  EyeOff,
  Fish as FishIcon,
  Gem,
  ImagePlus,
  Leaf,
  Minus,
  Mountain,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  Waves,
} from 'lucide-react';
import {
  CATEGORY_GROUPS,
  GRAIN_OPTIONS,
  NO_SUBSTRATE_ID,
  TANK_LIMITS,
  TANK_PRESETS,
  findPreset,
  getBackground,
  getGlass,
  getLighting,
  getSubstrate,
  getSupport,
} from '../data/catalog';
import { darken, lighten } from '../lib/color';
import {
  formatDimensions,
  formatLitres,
  formatMoney,
  formatPriceShort,
  roundMoney,
  tankFootprintArea,
  tankLitres,
} from '../lib/pricing';
import { PHOTO_ACCEPT, validatePhotoFile } from '../lib/photoAssets';
import { useCatalogStore } from '../store/useCatalogStore';
import { useDesignStore } from '../store/useDesignStore';
import { usePhotoAssetStore } from '../store/usePhotoAssetStore';
import { useUiStore } from '../store/useUiStore';
import type { CatalogItem, Grain, PlaceableCategory } from '../types';
import { PhotoImportDialog } from './PhotoImportDialog';

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

export function ItemSwatch({ item, large = false }: { item: CatalogItem; large?: boolean }) {
  const photoAsset = usePhotoAssetStore((state) =>
    item.photoId ? state.assets.find((entry) => entry.id === item.photoId) : undefined,
  );
  const light = lighten(item.color, 0.3);
  const dark = darken(item.color, 0.32);
  if (photoAsset) {
    return (
      <span className={`item-swatch swatch-photo ${large ? 'is-large' : ''}`} aria-hidden="true">
        <img src={photoAsset.image} alt="" draggable={false} />
      </span>
    );
  }
  return (
    <span
      className={`item-swatch swatch-${item.category} ${large ? 'is-large' : ''}`}
      style={{ background: `radial-gradient(circle at 32% 26%, ${light}, ${item.color} 56%, ${dark})` }}
      aria-hidden="true"
    >
      <i style={{ background: item.secondaryColor ?? item.accentColor ?? light }} />
      {item.accentColor && <b style={{ background: item.accentColor }} />}
    </span>
  );
}

function Section({
  title,
  hint,
  badge,
  children,
}: {
  title: string;
  hint?: string;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <section className="section">
      <div className="section-head">
        <h3>{title}</h3>
        {badge && <span className="badge">{badge}</span>}
      </div>
      {hint && <p className="section-hint">{hint}</p>}
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Tank tab                                                            */
/* ------------------------------------------------------------------ */

function DimensionRow({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="dim-row">
      <div className="dim-head">
        <label htmlFor={`dim-${label}`}>{label}</label>
        <div className="dim-input">
          <input
            id={`dim-${label}`}
            type="number"
            min={min}
            max={max}
            step={1}
            value={value}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (event.target.value !== '' && Number.isFinite(next)) onChange(next);
            }}
          />
          <span>cm</span>
        </div>
      </div>
      <input
        className="range"
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={`${label} slider`}
      />
    </div>
  );
}

function TankTab() {
  const design = useDesignStore((state) => state.design);
  const updateTank = useDesignStore((state) => state.updateTank);
  const applyPreset = useDesignStore((state) => state.applyPreset);
  const setSubstrate = useDesignStore((state) => state.setSubstrate);
  const catalog = useCatalogStore((state) => state.catalog);
  const { currency } = catalog;

  const { tank, substrate: substrateConfig } = design;
  const preset = findPreset(tank.length, tank.width, tank.height);
  const litres = tankLitres(tank.length, tank.width, tank.height);
  const area = tankFootprintArea(tank.length, tank.width);
  const glass = getGlass(catalog, tank.glassId);
  const support = getSupport(catalog, tank.supportId);
  const lighting = getLighting(catalog, tank.lightingId);
  const background = getBackground(catalog, tank.backgroundId);
  const substrate = getSubstrate(catalog, substrateConfig.substrateId);
  const noSubstrate = substrate.id === NO_SUBSTRATE_ID;
  const substrateCost = roundMoney(area * substrate.pricePerM2);

  return (
    <div className="tab-content">
      <Section
        title="Tank size"
        hint="Pick a preset, or slide any dimension to make a custom tank."
        badge={!preset ? 'Custom' : undefined}
      >
        <div className="preset-grid">
          {TANK_PRESETS.map((item) => {
            const active = preset?.id === item.id;
            const presetLitres = tankLitres(item.length, item.width, item.height);
            return (
              <button
                key={item.id}
                type="button"
                className={`preset-card ${active ? 'is-active' : ''}`}
                onClick={() => applyPreset(item.id)}
                aria-pressed={active}
              >
                <span className="preset-name">{item.name}</span>
                <span className="preset-dims">
                  {item.length} × {item.width} × {item.height} cm
                </span>
                <span className="preset-meta">
                  {formatLitres(presetLitres)} · {item.tagline}
                </span>
              </button>
            );
          })}
          <div className={`preset-card preset-custom ${!preset ? 'is-active' : ''}`} aria-current={!preset ? 'true' : undefined}>
            <span className="preset-name">
              <SlidersHorizontal size={13} aria-hidden /> Custom
            </span>
            <span className="preset-dims">Any size in range</span>
            <span className="preset-meta">Use the sliders below</span>
          </div>
        </div>

        <div className="volume-card">
          <div>
            <span className="volume-label">Water volume</span>
            <strong>{formatLitres(litres)}</strong>
          </div>
          <div className="volume-side">
            <span>{formatDimensions(tank.length, tank.width, tank.height)}</span>
            <span>{area.toFixed(2)} m² footprint</span>
          </div>
        </div>

        <div className="dim-list">
          <DimensionRow
            label="Length"
            value={tank.length}
            min={TANK_LIMITS.length.min}
            max={TANK_LIMITS.length.max}
            onChange={(value) => updateTank({ length: value })}
          />
          <DimensionRow
            label="Width (depth)"
            value={tank.width}
            min={TANK_LIMITS.width.min}
            max={TANK_LIMITS.width.max}
            onChange={(value) => updateTank({ width: value })}
          />
          <DimensionRow
            label="Height"
            value={tank.height}
            min={TANK_LIMITS.height.min}
            max={TANK_LIMITS.height.max}
            onChange={(value) => updateTank({ height: value })}
          />
        </div>
      </Section>

      <Section title="Glass style">
        <div className="option-list">
          {catalog.glass.map((option) => {
            const active = option.id === glass.id;
            return (
              <button
                key={option.id}
                type="button"
                className={`option-card ${active ? 'is-active' : ''}`}
                onClick={() => updateTank({ glassId: option.id })}
                aria-pressed={active}
              >
                <span className="radio-dot" aria-hidden="true" />
                <span className="option-text">
                  <span className="option-name">{option.name}</span>
                  {option.description && <span className="option-desc">{option.description}</span>}
                </span>
                <span className="option-price">{option.price > 0 ? `+ ${formatPriceShort(option.price, currency)}` : 'Included'}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Cabinet or stand" hint="Priced per cm of tank length.">
        <div className="option-list">
          {catalog.supports.map((option) => {
            const active = option.id === support.id;
            const price = roundMoney(option.pricePerCm * tank.length);
            return (
              <button
                key={option.id}
                type="button"
                className={`option-card ${active ? 'is-active' : ''}`}
                onClick={() => updateTank({ supportId: option.id })}
                aria-pressed={active}
              >
                <span className="radio-dot" aria-hidden="true" />
                <span className="option-text">
                  <span className="option-name">{option.name}</span>
                  {option.description && <span className="option-desc">{option.description}</span>}
                  {option.pricePerCm > 0 && (
                    <span className="option-desc">
                      {tank.length} cm × {formatMoney(option.pricePerCm, currency)}/cm
                    </span>
                  )}
                </span>
                <span className="option-price">{price > 0 ? formatPriceShort(price, currency) : 'Included'}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Lighting">
        <label className="field-label" htmlFor="lighting-select">
          Light fixture
        </label>
        <select
          id="lighting-select"
          className="select"
          value={lighting.id}
          onChange={(event) => updateTank({ lightingId: event.target.value })}
        >
          {catalog.lightings.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name} — {option.price > 0 ? `+ ${formatMoney(option.price, currency)}` : 'Included'}
            </option>
          ))}
        </select>
        {lighting.description && <p className="field-note">{lighting.description}</p>}
      </Section>

      <Section title="Background">
        <div className="bg-grid">
          {catalog.backgrounds.map((option) => {
            const active = option.id === background.id;
            return (
              <button
                key={option.id}
                type="button"
                className={`bg-option ${active ? 'is-active' : ''}`}
                onClick={() => updateTank({ backgroundId: option.id })}
                aria-pressed={active}
                title={option.price > 0 ? `${option.name} · + ${formatPriceShort(option.price, currency)}` : `${option.name} · included`}
              >
                <span className="bg-swatch" style={{ background: option.color }} aria-hidden="true" />
                <span className="bg-name">{option.name}</span>
                <span className="bg-price">{option.price > 0 ? `+${formatPriceShort(option.price, currency)}` : 'Incl.'}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section
        title="Substrate"
        hint="One bed, 4 cm deep, priced by tank footprint area. Choose None or press Remove to leave the glass bare."
      >
        <div className="substrate-grid">
          <button
            type="button"
            className={`sub-card sub-card-none ${noSubstrate ? 'is-active' : ''}`}
            onClick={() => setSubstrate({ substrateId: NO_SUBSTRATE_ID })}
            aria-pressed={noSubstrate}
            title="Remove the substrate and show the bare glass bottom"
          >
            <span className="sub-dot sub-dot-none" aria-hidden="true" />
            <span className="sub-name">None</span>
            <span className="sub-price">Bare glass · {formatPriceShort(0, currency)}</span>
          </button>
          {catalog.substrates.map((option) => {
            const active = !noSubstrate && option.id === substrateConfig.substrateId;
            return (
              <button
                key={option.id}
                type="button"
                className={`sub-card ${active ? 'is-active' : ''}`}
                onClick={() =>
                  setSubstrate({
                    substrateId: option.id,
                    color: option.defaultColor,
                    grain: option.defaultGrain,
                  })
                }
                aria-pressed={active}
              >
                <span
                  className="sub-dot"
                  style={{
                    background: `radial-gradient(circle at 34% 30%, ${option.colors[0]}, ${option.colors[option.colors.length - 1] ?? option.defaultColor})`,
                  }}
                  aria-hidden="true"
                />
                <span className="sub-name">{option.name}</span>
                <span className="sub-price">{formatMoney(option.pricePerM2, currency)}/m²</span>
              </button>
            );
          })}
        </div>

        {noSubstrate ? (
          <div className="substrate-empty">
            <div>
              <strong>No substrate</strong>
              <span>The tank has a bare glass bottom. Pick a bed above to add one.</span>
            </div>
          </div>
        ) : (
          <>
            <div className="substrate-selected">
              <div>
                <span className="field-label">Selected bed</span>
                <strong>
                  {substrate.name} · {design.substrate.grain} grain
                </strong>
              </div>
              <button
                type="button"
                className="btn btn-danger-soft btn-sm"
                onClick={() => setSubstrate({ substrateId: NO_SUBSTRATE_ID })}
              >
                <Trash2 size={14} aria-hidden />
                Remove substrate
              </button>
            </div>

            <div className="field-block">
              <span className="field-label">Colour</span>
              <div className="swatch-row">
                {substrate.colors.map((color) => {
                  const active = substrateConfig.color.toLowerCase() === color.toLowerCase();
                  return (
                    <button
                      key={color}
                      type="button"
                      className={`color-swatch ${active ? 'is-active' : ''}`}
                      style={{ background: color }}
                      onClick={() => setSubstrate({ color })}
                      aria-label={`Substrate colour ${color}`}
                      aria-pressed={active}
                      title={color}
                    />
                  );
                })}
              </div>
            </div>

            <div className="field-block">
              <span className="field-label">Grain</span>
              <div className="segmented">
                {GRAIN_OPTIONS.map((option) => {
                  const active = substrateConfig.grain === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={`seg-btn ${active ? 'is-active' : ''}`}
                      onClick={() => setSubstrate({ grain: option.id as Grain })}
                      aria-pressed={active}
                      title={option.hint}
                    >
                      {option.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="calc-line">
              <span>
                {area.toFixed(2)} m² × {formatMoney(substrate.pricePerM2, currency)}/m²
              </span>
              <strong>{formatMoney(substrateCost, currency)}</strong>
            </div>
          </>
        )}
      </Section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Scape tab                                                           */
/* ------------------------------------------------------------------ */

const LIB_TABS: { id: PlaceableCategory; label: string; icon: typeof Mountain }[] = [
  { id: 'hardscape', label: 'Hardscape', icon: Mountain },
  { id: 'plants', label: 'Plants', icon: Leaf },
  { id: 'decor', label: 'Decor', icon: Gem },
];

const HARDSCAPE_GROUPS: Record<string, string[]> = {
  driftwood: ['driftwood', 'branch'],
  rocks: ['rock', 'mountain', 'stonePile'],
};

function groupOf(item: CatalogItem, category: PlaceableCategory): string {
  if (item.model === 'photo') return 'photo';
  if (category === 'hardscape') {
    const group = Object.entries(HARDSCAPE_GROUPS).find(([, models]) => models.includes(item.model));
    return group ? group[0] : 'rocks';
  }
  if (category === 'plants') return item.model;
  return 'all';
}

function ScapeTab() {
  const catalog = useCatalogStore((state) => state.catalog);
  const addItem = useDesignStore((state) => state.addItem);
  const showToast = useUiStore((state) => state.showToast);
  const [category, setCategory] = useState<PlaceableCategory>('hardscape');
  const [query, setQuery] = useState('');
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const { currency } = catalog;

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return CATEGORY_GROUPS[category]
      .map((group) => ({
        ...group,
        items: catalog.items.filter(
          (item) =>
            item.category === category &&
            groupOf(item, category) === group.key &&
            (!needle || item.name.toLowerCase().includes(needle) || (item.description ?? '').toLowerCase().includes(needle)),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [catalog.items, category, query]);

  const handleAdd = (item: CatalogItem) => {
    const id = addItem(item.id);
    if (!id) {
      showToast(`This tank has reached the limit of ${TANK_LIMITS.items} placed items.`, 'error');
    }
    // Adding stays in the library so several items can be placed quickly on a phone.
  };

  const handlePhotoFile = (file: File | null | undefined) => {
    if (!file) return;
    const problem = validatePhotoFile(file);
    if (problem) {
      showToast(problem, 'error');
      return;
    }
    setPendingPhoto(file);
  };

  const handlePhotoDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const files = event.dataTransfer.files;
    if (!files || files.length === 0) return;
    if (files.length > 1) {
      showToast('Add one photo at a time.', 'error');
      return;
    }
    handlePhotoFile(files[0]);
  };

  return (
    <div className="tab-content">
      <div className="lib-top">
        <div className="segmented segmented-lg" role="tablist" aria-label="Library category">
          {LIB_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={category === id}
              className={`seg-btn ${category === id ? 'is-active' : ''}`}
              onClick={() => setCategory(id)}
            >
              <Icon size={15} aria-hidden />
              {label}
            </button>
          ))}
        </div>
        <div className="search-box">
          <Search size={15} aria-hidden />
          <input
            type="search"
            placeholder="Search hardscape, plants, decor…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search the library"
          />
        </div>
        <p className="lib-hint">
          Click a card to add it, or drag it onto the tank. Built-in pieces are generated in code; your own photos
          become flat cutouts on a small base.
        </p>

        <div className="photo-import-block">
          <div className="photo-import-actions">
            <button
              type="button"
              className="btn btn-soft btn-sm add-photo-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus size={15} aria-hidden />
              Add photo asset
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm photo-camera-btn"
              onClick={() => cameraInputRef.current?.click()}
              title="Take a photo with your phone camera"
            >
              <Camera size={15} aria-hidden />
              Take photo
            </button>
          </div>
          <div
            className={`photo-dropzone ${dragOver ? 'is-over' : ''}`}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'copy';
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handlePhotoDrop}
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            aria-label="Drop a photo here or press to choose a JPG, PNG or WebP file"
          >
            <Upload size={15} aria-hidden />
            <span>
              Drag a JPG, PNG or WebP photo here. On a phone, press <strong>Add photo asset</strong> to pick from
              Photos, or <strong>Take photo</strong> to use the camera.
            </span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept={PHOTO_ACCEPT}
            className="visually-hidden"
            aria-label="Choose a photo to import"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              handlePhotoFile(file);
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="visually-hidden"
            aria-label="Take a photo with the camera"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              handlePhotoFile(file);
            }}
          />
        </div>
      </div>

      {groups.length === 0 && (
        <div className="empty-list">
          <p>No items match “{query}”.</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuery('')}>
            Clear search
          </button>
        </div>
      )}

      {groups.map((group) => (
        <section className="lib-group" key={group.key}>
          <div className="section-head">
            <h3>{group.label}</h3>
            <span className="count-pill">{group.items.length}</span>
          </div>
          <div className="lib-list">
            {group.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="lib-card"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData('application/x-tankcraft-item', item.id);
                  event.dataTransfer.setData('text/plain', item.id);
                  event.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => handleAdd(item)}
                title="Click to add, or drag onto the tank"
              >
                <ItemSwatch item={item} />
                <span className="lib-info">
                  <span className="lib-name">{item.name}</span>
                  <span className="lib-desc">{item.description}</span>
                  <span className="lib-price">
                    {formatPriceShort(item.price, currency)} <small>each</small>
                  </span>
                </span>
                <span className="lib-add" aria-hidden="true">
                  <Plus size={15} />
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}

      {pendingPhoto &&
        createPortal(
          <PhotoImportDialog
            file={pendingPhoto}
            onClose={() => setPendingPhoto(null)}
            onAdded={(addedCategory) => {
              setPendingPhoto(null);
              setCategory(addedCategory);
            }}
          />,
          document.body,
        )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Fish tab                                                            */
/* ------------------------------------------------------------------ */

function ToggleButton({
  on,
  onClick,
  labelOn,
  labelOff,
  title,
}: {
  on: boolean;
  onClick: () => void;
  labelOn: string;
  labelOff: string;
  title: string;
}) {
  return (
    <button
      type="button"
      className={`toggle-btn ${on ? 'is-on' : ''}`}
      onClick={onClick}
      aria-pressed={on}
      title={title}
    >
      {on ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />}
      {on ? labelOn : labelOff}
    </button>
  );
}

function LiveRow({
  item,
  count,
  currency,
  onChange,
}: {
  item: CatalogItem;
  count: number;
  currency: string;
  onChange: (count: number) => void;
}) {
  return (
    <div className={`live-row ${count > 0 ? 'has-count' : ''}`}>
      <ItemSwatch item={item} />
      <div className="live-info">
        <span className="live-name">{item.name}</span>
        <span className="live-desc">
          {item.description} · {formatPriceShort(item.price, currency)} each
        </span>
        {count > 0 && (
          <span className="live-subtotal">{formatMoney(count * item.price, currency)}</span>
        )}
      </div>
      <div className="stepper" role="group" aria-label={`${item.name} quantity`}>
        <button
          type="button"
          onClick={() => onChange(count - 1)}
          disabled={count <= 0}
          aria-label={`Remove one ${item.name}`}
        >
          <Minus size={14} />
        </button>
        <span aria-live="polite">{count}</span>
        <button
          type="button"
          onClick={() => onChange(count + 1)}
          disabled={count >= TANK_LIMITS.liveCount}
          aria-label={`Add one ${item.name}`}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

function FishTab() {
  const design = useDesignStore((state) => state.design);
  const setFishCount = useDesignStore((state) => state.setFishCount);
  const setCrewCount = useDesignStore((state) => state.setCrewCount);
  const toggleLiveVisibility = useDesignStore((state) => state.toggleLiveVisibility);
  const catalog = useCatalogStore((state) => state.catalog);
  const { currency } = catalog;

  const fishItems = catalog.items.filter((item) => item.category === 'fish');
  const crewItems = catalog.items.filter((item) => item.category === 'crew');
  const fishTotal = fishItems.reduce((sum, item) => sum + (design.fish[item.id] ?? 0) * item.price, 0);
  const crewTotal = crewItems.reduce((sum, item) => sum + (design.crew[item.id] ?? 0) * item.price, 0);
  const fishCount = fishItems.reduce((sum, item) => sum + (design.fish[item.id] ?? 0), 0);
  const crewCount = crewItems.reduce((sum, item) => sum + (design.crew[item.id] ?? 0), 0);

  return (
    <div className="tab-content">
      <p className="tab-lead">
        Fish and clean-up crew are the living detail of the tank. They swim in the 3D scene for the look of the
        final aquarium and go straight onto the price list.
      </p>

      <section className="section">
        <div className="section-head">
          <h3>Fish</h3>
          <ToggleButton
            on={design.showFish}
            onClick={() => toggleLiveVisibility('fish')}
            labelOn="Shown"
            labelOff="Hidden"
            title="Show or hide fish in the 3D scene"
          />
        </div>
        <div className="live-list">
          {fishItems.map((item) => (
            <LiveRow
              key={item.id}
              item={item}
              count={Math.min(TANK_LIMITS.liveCount, design.fish[item.id] ?? 0)}
              currency={currency}
              onChange={(count) => setFishCount(item.id, Math.max(0, Math.min(TANK_LIMITS.liveCount, count)))}
            />
          ))}
          {fishItems.length === 0 && <p className="field-note">No fish in the price list. Add some in Settings → Library.</p>}
        </div>
        <div className="calc-line">
          <span>
            {fishCount} {fishCount === 1 ? 'fish' : 'fish'} · {design.showFish ? 'shown in scene' : 'hidden in scene'}
          </span>
          <strong>{formatMoney(fishTotal, currency)}</strong>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h3>Clean-up crew</h3>
          <ToggleButton
            on={design.showCrew}
            onClick={() => toggleLiveVisibility('crew')}
            labelOn="Shown"
            labelOff="Hidden"
            title="Show or hide the clean-up crew in the 3D scene"
          />
        </div>
        <div className="live-list">
          {crewItems.map((item) => (
            <LiveRow
              key={item.id}
              item={item}
              count={Math.min(TANK_LIMITS.liveCount, design.crew[item.id] ?? 0)}
              currency={currency}
              onChange={(count) => setCrewCount(item.id, Math.max(0, Math.min(TANK_LIMITS.liveCount, count)))}
            />
          ))}
          {crewItems.length === 0 && <p className="field-note">No clean-up crew in the price list. Add some in Settings → Library.</p>}
        </div>
        <div className="calc-line">
          <span>
            {crewCount} {crewCount === 1 ? 'helper' : 'helpers'} · {design.showCrew ? 'shown in scene' : 'hidden in scene'}
          </span>
          <strong>{formatMoney(crewTotal, currency)}</strong>
        </div>
      </section>

      <p className="soft-note">
        Hiding fish or crew only changes the preview. Their price still counts until you set their quantity to zero.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel shell                                                         */
/* ------------------------------------------------------------------ */

const TABS: { id: 'tank' | 'scape' | 'fish'; label: string; icon: typeof Waves }[] = [
  { id: 'tank', label: 'Tank', icon: Waves },
  { id: 'scape', label: 'Scape', icon: Leaf },
  { id: 'fish', label: 'Fish', icon: FishIcon },
];

export function BuilderPanel() {
  const panelTab = useUiStore((state) => state.panelTab);
  const setPanelTab = useUiStore((state) => state.setPanelTab);
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeTab: 'tank' | 'scape' | 'fish' = panelTab === 'cost' ? 'tank' : panelTab;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  return (
    <aside className="panel panel-left no-print" aria-label="Tank builder">
      <div className="panel-tabs" role="tablist" aria-label="Builder sections">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            className={`panel-tab ${activeTab === id ? 'is-active' : ''}`}
            onClick={() => setPanelTab(id)}
          >
            <Icon size={16} aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <div className="panel-scroll" ref={scrollRef} role="tabpanel">
        {activeTab === 'tank' && <TankTab />}
        {activeTab === 'scape' && <ScapeTab />}
        {activeTab === 'fish' && <FishTab />}
      </div>
    </aside>
  );
}
