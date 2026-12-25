import { useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { SceneCanvas } from './scene/SceneCanvas';
import { sceneBridge } from './scene/sceneBridge';
import { findPreset } from '../data/catalog';
import { countLive, formatDimensions, formatLitres, tankLitres } from '../lib/pricing';
import { useDesignStore } from '../store/useDesignStore';
import { useUiStore } from '../store/useUiStore';
import type { CameraView } from '../types';

const VIEWS: { id: CameraView; label: string; title: string }[] = [
  { id: 'hero', label: 'Hero', title: 'Hero view (1)' },
  { id: 'front', label: 'Front', title: 'Front view (2)' },
  { id: 'top', label: 'Top', title: 'Top view (3)' },
  { id: 'side', label: 'Side', title: 'Side view (4)' },
];

export const ITEM_DRAG_TYPE = 'application/x-tankcraft-item';

export function Viewport() {
  const design = useDesignStore((state) => state.design);
  const renameDesign = useDesignStore((state) => state.renameDesign);
  const cameraView = useDesignStore((state) => state.cameraView);
  const setCamera = useDesignStore((state) => state.setCamera);
  const setPanelTab = useUiStore((state) => state.setPanelTab);
  const showToast = useUiStore((state) => state.showToast);
  const [dragOver, setDragOver] = useState(false);

  const preset = findPreset(design.tank.length, design.tank.width, design.tank.height);
  const litres = tankLitres(design.tank.length, design.tank.width, design.tank.height);
  const hasContent = design.items.length > 0 || countLive(design) > 0;
  const stats = useMemo(
    () => `${formatDimensions(design.tank.length, design.tank.width, design.tank.height)} · ${formatLitres(litres)}`,
    [design.tank.length, design.tank.width, design.tank.height, litres],
  );

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes(ITEM_DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    if (!dragOver) setDragOver(true);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const catalogId = event.dataTransfer.getData(ITEM_DRAG_TYPE);
    if (!catalogId) return;
    if (!sceneBridge.placeAtScreen) {
      showToast('The 3D scene is still loading. Try again in a moment.', 'error');
      return;
    }
    const placed = sceneBridge.placeAtScreen(catalogId, event.clientX, event.clientY);
    if (!placed) showToast('The tank is full. Remove an item before adding another.', 'error');
  };

  return (
    <section
      className={`viewport no-print ${dragOver ? 'is-dragover' : ''}`}
      aria-label="3D aquarium viewport"
      onDragEnter={handleDragOver}
      onDragOver={handleDragOver}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
      }}
      onDrop={handleDrop}
    >
      <SceneCanvas />

      <div className="viewport-top-left">
        <div className="project-chip">
          <input
            className="project-name-input"
            value={design.name}
            onChange={(event) => renameDesign(event.target.value)}
            onBlur={(event) => {
              if (!event.target.value.trim()) renameDesign('Untitled aquascape');
            }}
            maxLength={80}
            aria-label="Project name"
            spellCheck={false}
          />
          <span className="project-meta">
            {preset ? `${preset.name} · ` : 'Custom · '}
            {stats}
          </span>
        </div>
      </div>

      <div className="camera-bar" role="group" aria-label="Camera views">
        {VIEWS.map((view) => (
          <button
            key={view.id}
            type="button"
            className={`camera-btn ${cameraView === view.id ? 'is-active' : ''}`}
            onClick={() => setCamera(view.id)}
            title={view.title}
            aria-pressed={cameraView === view.id}
          >
            {view.label}
          </button>
        ))}
        <span className="camera-sep" aria-hidden="true" />
        <button
          type="button"
          className="camera-btn camera-reset"
          onClick={() => setCamera('hero')}
          title="Reset view (R)"
          aria-label="Reset view"
        >
          <RotateCcw size={14} aria-hidden />
        </button>
      </div>

      {!hasContent && (
        <div className="empty-cta">
          <p>Your tank is ready for its first stone.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setPanelTab('scape')}>
            Open the scape library
          </button>
        </div>
      )}

      <div className="viewport-hint">
        <span className="hint-desktop">Drag empty space to orbit · Scroll to zoom · Drag an item to move it · Drag the round handle to resize</span>
        <span className="hint-mobile">Drag empty space to orbit · Pinch to zoom · Tap an item to edit · Drag the round handle to resize</span>
      </div>

      {dragOver && (
        <div className="drop-overlay" aria-hidden="true">
          <span>Release to place it on the substrate</span>
        </div>
      )}
    </section>
  );
}
