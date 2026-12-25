import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { AlertCircle, Check, ImagePlus, Loader2, RotateCcw } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/catalog';
import {
  DEFAULT_PHOTO_TOLERANCE,
  FULL_CROP,
  PHOTO_MAX_STORED_DIM,
  PHOTO_OUTPUT_QUALITY,
  PHOTO_PREVIEW_MAX_DIM,
  assetNameFromFile,
  cropPixelSize,
  exportPhotoResult,
  fitCropToAspect,
  formatPhotoBytes,
  loadPhotoSource,
  photoCutoutSizeCm,
  photoImportMessage,
  processPhotoSource,
  resizeCrop,
} from '../lib/photoAssets';
import type { CropCorner, PhotoCrop, ProcessedPhoto, PhotoSource } from '../lib/photoAssets';
import { useCatalogStore } from '../store/useCatalogStore';
import { usePhotoAssetStore } from '../store/usePhotoAssetStore';
import { useUiStore } from '../store/useUiStore';
import type { PhotoCategory } from '../types';
import { Modal } from './Modal';

const CORNERS: { id: CropCorner; label: string }[] = [
  { id: 'nw', label: 'Crop corner top left' },
  { id: 'ne', label: 'Crop corner top right' },
  { id: 'sw', label: 'Crop corner bottom left' },
  { id: 'se', label: 'Crop corner bottom right' },
];

interface PhotoImportDialogProps {
  file: File;
  onClose: () => void;
  onAdded: (category: PhotoCategory) => void;
}

export function PhotoImportDialog({ file, onClose, onAdded }: PhotoImportDialogProps) {
  const currency = useCatalogStore((state) => state.catalog.currency);
  const showToast = useUiStore((state) => state.showToast);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [source, setSource] = useState<PhotoSource | null>(null);
  const [processed, setProcessed] = useState<ProcessedPhoto | null>(null);
  const [tolerance, setTolerance] = useState(DEFAULT_PHOTO_TOLERANCE);
  const [keepShape, setKeepShape] = useState(true);
  const [resetNonce, setResetNonce] = useState(0);
  const [crop, setCrop] = useState<PhotoCrop>(FULL_CROP);
  const [processing, setProcessing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewBytes, setPreviewBytes] = useState(0);
  const [name, setName] = useState(assetNameFromFile(file.name));
  const [category, setCategory] = useState<PhotoCategory>('decor');
  const [priceInput, setPriceInput] = useState('35');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const stageRef = useRef<HTMLDivElement>(null);
  const fullCanvasRef = useRef<HTMLCanvasElement>(null);
  const keepShapeRef = useRef(keepShape);
  const cropRef = useRef(crop);
  keepShapeRef.current = keepShape;
  cropRef.current = crop;

  // Load and scale the chosen photo.
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setLoadError('');
    loadPhotoSource(file)
      .then((loaded) => {
        if (cancelled) return;
        setSource(loaded);
        setProcessed(null);
        setPreviewUrl('');
        setCrop(FULL_CROP);
        setTolerance(DEFAULT_PHOTO_TOLERANCE);
        setKeepShape(true);
        setName(assetNameFromFile(loaded.fileName));
        setStatus('ready');
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(photoImportMessage(error));
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  // Remove the flat background again after a tolerance change or reset.
  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    setProcessing(true);
    const timer = window.setTimeout(() => {
      try {
        const result = processPhotoSource(source.canvas, tolerance);
        if (cancelled) return;
        setProcessed(result);
        setCrop(keepShapeRef.current ? fitCropToAspect(result.crop) : result.crop);
        setSaveError('');
      } catch (error) {
        if (!cancelled) setSaveError(photoImportMessage(error));
      } finally {
        if (!cancelled) setProcessing(false);
      }
    }, 70);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [source, tolerance, resetNonce]);

  // Draw the transparent working image on the crop stage.
  useEffect(() => {
    const canvas = fullCanvasRef.current;
    if (!canvas || !processed) return;
    canvas.width = processed.canvas.width;
    canvas.height = processed.canvas.height;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(processed.canvas, 0, 0);
  }, [processed]);

  // Small compressed preview of the crop.
  useEffect(() => {
    if (!processed) {
      setPreviewUrl('');
      setPreviewBytes(0);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      try {
        const result = exportPhotoResult(processed.canvas, crop, PHOTO_PREVIEW_MAX_DIM, 0.78);
        if (cancelled) return;
        setPreviewUrl(result.dataUrl);
        setPreviewBytes(Math.round(result.dataUrl.length * 0.75));
      } catch (error) {
        if (!cancelled) setSaveError(photoImportMessage(error));
      }
    }, 70);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [processed, crop]);

  const storedSize = useMemo(() => {
    if (!source) return null;
    return cropPixelSize(source.width, source.height, crop, PHOTO_MAX_STORED_DIM);
  }, [source, crop]);

  const ratioLocked = Math.abs(crop.w - crop.h) < 0.002;

  const handleReset = () => {
    setTolerance(DEFAULT_PHOTO_TOLERANCE);
    setKeepShape(true);
    setResetNonce((value) => value + 1);
    setSaveError('');
  };

  const handleKeepShapeChange = (next: boolean) => {
    setKeepShape(next);
    if (next) setCrop((current) => fitCropToAspect(current));
  };

  const handleCornerPointerDown = (corner: CropCorner) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    const stage = stageRef.current;
    if (!stage) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const startCrop = cropRef.current;
    const onMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startX) / rect.width;
      const dy = (moveEvent.clientY - startY) / rect.height;
      setCrop(resizeCrop(startCrop, corner, dx, dy, keepShapeRef.current));
      setSaveError('');
    };
    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  };

  const handleAdd = () => {
    if (!processed || processing) return;
    const cleanName = name.trim();
    if (!cleanName) {
      setSaveError('Give this photo asset a name first.');
      return;
    }
    const price = Number(priceInput);
    if (!priceInput.trim() || !Number.isFinite(price) || price < 0) {
      setSaveError('Enter a price of 0 or more.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const result = exportPhotoResult(processed.canvas, crop, PHOTO_MAX_STORED_DIM, PHOTO_OUTPUT_QUALITY);
      const asset = usePhotoAssetStore.getState().addAsset({
        name: cleanName,
        image: result.dataUrl,
        width: result.width,
        height: result.height,
      });
      const size = photoCutoutSizeCm(result.width, result.height);
      useCatalogStore.getState().addItem({
        name: cleanName,
        category,
        model: 'photo',
        price: Math.round(price * 100) / 100,
        color: '#6a756e',
        size,
        description: 'Imported photo asset',
        photoId: asset.id,
      });
      const savedBytes = Math.round(result.dataUrl.length * 0.75);
      showToast(
        `Added “${cleanName}” (${formatPhotoBytes(savedBytes)}) to ${CATEGORY_LABELS[category]}. Drag it into the tank.`,
        'success',
      );
      onAdded(category);
    } catch (error) {
      setSaveError(photoImportMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Add photo asset"
      subtitle="Crop the subject, remove a flat background, then use the photo in your tank."
      size="lg"
      className="photo-import-modal"
      onClose={onClose}
    >
      {status === 'loading' && (
        <div className="photo-loading" role="status">
          <Loader2 size={20} className="spin" aria-hidden />
          <div>
            <strong>Preparing your photo…</strong>
            <span>Reading {file.name || 'the image'} and finding the subject.</span>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="photo-error" role="alert">
          <AlertCircle size={18} aria-hidden />
          <div>
            <strong>Could not use this photo</strong>
            <p>{loadError}</p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      )}

      {status === 'ready' && source && (
        <div className="photo-import-grid">
          <section className="photo-pane">
            <div className="photo-pane-head">
              <span className="field-label">1. Check the crop</span>
              <span className="photo-file-chip">
                {source.sourceWidth} × {source.sourceHeight} px source
              </span>
            </div>
            <div className="photo-stage-wrap">
              <div
                className="photo-stage"
                ref={stageRef}
                style={{ aspectRatio: `${source.width} / ${source.height}` }}
              >
                <canvas ref={fullCanvasRef} className="photo-stage-canvas" aria-label="Photo with the background removed" />
                {processed && (
                  <div
                    className="photo-crop-box"
                    style={{
                      left: `${crop.x * 100}%`,
                      top: `${crop.y * 100}%`,
                      width: `${crop.w * 100}%`,
                      height: `${crop.h * 100}%`,
                    }}
                  >
                    {CORNERS.map((corner) => (
                      <button
                        key={corner.id}
                        type="button"
                        className={`photo-crop-handle is-${corner.id}`}
                        aria-label={corner.label}
                        title={`${corner.label} — drag to adjust`}
                        onPointerDown={handleCornerPointerDown(corner.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
            <p className="field-note">
              Drag the round corners to adjust the crop. The shaded area is left out.
              {ratioLocked ? ' The crop keeps the original photo proportions.' : ' Free crop shape: proportions change.'}
            </p>
            <div className="photo-crop-tools">
              <label className="photo-check">
                <input
                  type="checkbox"
                  checked={keepShape}
                  onChange={(event) => handleKeepShapeChange(event.target.checked)}
                />
                Keep original aspect ratio
              </label>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleReset}>
                <RotateCcw size={14} aria-hidden />
                Reset crop
              </button>
            </div>
          </section>

          <section className="photo-pane">
            <div className="photo-pane-head">
              <span className="field-label">2. Preview and details</span>
              {storedSize && (
                <span className="photo-file-chip">
                  Saves at {storedSize.width} × {storedSize.height} px
                </span>
              )}
            </div>
            <div className="photo-result-preview">
              {previewUrl ? (
                <img src={previewUrl} alt="Cropped photo asset preview" />
              ) : (
                <Loader2 size={22} className="spin" aria-hidden />
              )}
            </div>
            <div className="photo-meta">
              {processing ? (
                <span>
                  <Loader2 size={13} className="spin" aria-hidden /> Updating the background…
                </span>
              ) : processed?.subjectFound ? (
                <span>
                  <Check size={13} aria-hidden /> Background removed around the subject.
                  {processed.removedFraction > 0.01
                    ? ` ${Math.round(processed.removedFraction * 100)}% of the photo became transparent.`
                    : ''}
                </span>
              ) : (
                <span>
                  <AlertCircle size={13} aria-hidden /> No clear subject found. The full photo is shown; drag the crop
                  corners to trim it by hand.
                </span>
              )}
              {previewBytes > 0 && <span>Compressed preview is about {formatPhotoBytes(previewBytes)}.</span>}
            </div>

            <label className="form-field photo-tolerance">
              <span>
                Flat background tolerance <strong>{tolerance}%</strong>
              </span>
              <input
                className="range"
                type="range"
                min={0}
                max={100}
                step={1}
                value={tolerance}
                onChange={(event) => setTolerance(Number(event.target.value))}
                aria-label="Background removal tolerance"
              />
              <small>
                Higher values remove more of a flat background colour. Lower values keep more around the subject.
              </small>
            </label>

            <div className="photo-fields">
              <label className="form-field photo-name-field">
                <span>Asset name</span>
                <input
                  className="text-input"
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={60}
                  placeholder="e.g. Driftwood Root"
                  aria-label="Asset name"
                />
              </label>
              <label className="form-field">
                <span>Category</span>
                <select
                  className="select"
                  value={category}
                  onChange={(event) => setCategory(event.target.value as PhotoCategory)}
                  aria-label="Asset category"
                >
                  <option value="decor">Decor</option>
                  <option value="hardscape">Hardscape</option>
                  <option value="plants">Plants</option>
                </select>
              </label>
              <label className="form-field">
                <span>Price each ({currency})</span>
                <input
                  className="text-input"
                  type="number"
                  min={0}
                  step={0.5}
                  value={priceInput}
                  onChange={(event) => setPriceInput(event.target.value)}
                  aria-label="Asset price"
                />
              </label>
            </div>

            <p className="field-note">
              The photo stands upright on a small base. You can move, rotate, scale, duplicate and delete it like any
              other item. Rename, reprice or remove it later in Settings → Library.
            </p>

            {saveError && (
              <div className="photo-error" role="alert">
                <AlertCircle size={16} aria-hidden />
                <div>
                  <strong>Could not add the photo</strong>
                  <p>{saveError}</p>
                </div>
              </div>
            )}

            <div className="photo-dialog-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleAdd}
                disabled={!processed || processing || !previewUrl || saving}
              >
                {saving ? <Loader2 size={16} className="spin" aria-hidden /> : <ImagePlus size={16} aria-hidden />}
                {saving ? 'Adding…' : 'Add to library'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
            </div>
          </section>
        </div>
      )}
    </Modal>
  );
}
