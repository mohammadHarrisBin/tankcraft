import { useMemo, useRef } from 'react';
import { Download, FilePlus2, FolderOpen, Plus, Save, Share2, Trash2, Upload } from 'lucide-react';
import { Modal } from '../Modal';
import { makeId } from '../../data/catalog';
import { calculateQuote, formatDimensions, formatLitres, formatMoney, tankLitres } from '../../lib/pricing';
import {
  buildShareUrl,
  downloadTextFile,
  parseProjectFile,
  safeFilename,
  serializeProjectFile,
} from '../../lib/share';
import { confirmDiscardForNewTank } from '../../lib/newTank';
import { useCatalogStore } from '../../store/useCatalogStore';
import { useDesignStore } from '../../store/useDesignStore';
import { useProjectsStore } from '../../store/useProjectsStore';
import { useUiStore } from '../../store/useUiStore';
import type { Design, SavedProject } from '../../types';

function formatSavedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Saved';
  return new Intl.DateTimeFormat('en-SG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function ProjectsModal({ onClose }: { onClose: () => void }) {
  const design = useDesignStore((state) => state.design);
  const renameDesign = useDesignStore((state) => state.renameDesign);
  const replaceDesign = useDesignStore((state) => state.replaceDesign);
  const newDesign = useDesignStore((state) => state.newDesign);
  const catalog = useCatalogStore((state) => state.catalog);
  const importCatalog = useCatalogStore((state) => state.importCatalog);
  const projects = useProjectsStore((state) => state.projects);
  const saveProject = useProjectsStore((state) => state.saveProject);
  const saveProjectCopy = useProjectsStore((state) => state.saveProjectCopy);
  const deleteProject = useProjectsStore((state) => state.deleteProject);
  const setPanelTab = useUiStore((state) => state.setPanelTab);
  const showToast = useUiStore((state) => state.showToast);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isSaved = projects.some((project) => project.id === design.id);
  const { currency } = catalog;

  const handleSave = () => {
    const saved = saveProject(design);
    showToast(isSaved ? `Updated “${saved.name}”.` : `Saved “${saved.name}” in this browser.`, 'success');
  };

  const handleSaveCopy = () => {
    const saved = saveProjectCopy(design);
    replaceDesign(saved.design);
    showToast('Saved as a copy. You are now editing the new copy.', 'success');
  };

  const handleShare = async (target: Design) => {
    const url = buildShareUrl(target);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        showToast('Share link copied. Anyone with the link sees this design with your current price list.', 'success');
        return;
      }
    } catch {
      // Clipboard can be blocked in some browsers. Fall back to a prompt.
    }
    window.prompt('Copy this share link:', url);
  };

  const handleDownload = (target: Design) => {
    downloadTextFile(`${safeFilename(target.name)}.tankcraft.json`, serializeProjectFile(target, catalog));
    showToast('Project file downloaded. It includes the design and the price list.', 'success');
  };

  const handleLoad = (project: SavedProject) => {
    replaceDesign({ ...project.design, name: project.name });
    setPanelTab('tank');
    onClose();
    showToast(`Loaded “${project.name}”.`, 'success');
  };

  const handleDelete = (project: SavedProject) => {
    if (window.confirm(`Delete the saved project “${project.name}”? This cannot be undone.`)) {
      deleteProject(project.id);
      showToast('Saved project deleted.', 'info');
    }
  };

  const handleNew = () => {
    if (!confirmDiscardForNewTank(design)) return;
    newDesign();
    setPanelTab('tank');
    onClose();
    showToast('Started a new empty tank. Your saved projects are still in Projects.', 'info');
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseProjectFile(text);
      if (!parsed) {
        showToast('That file is not a TankCraft project file.', 'error');
        return;
      }
      if (parsed.catalog) importCatalog(parsed.catalog);
      replaceDesign({ ...parsed.design, id: makeId('design') });
      setPanelTab('tank');
      onClose();
      showToast(
        parsed.catalog
          ? `Imported “${parsed.design.name}” with its price list.`
          : `Imported “${parsed.design.name}”.`,
        'success',
      );
    } catch {
      showToast('Could not read that file. Please try another one.', 'error');
    }
  };

  const projectRows = useMemo(
    () =>
      projects.map((project) => {
        const quote = calculateQuote(project.design, catalog);
        return {
          project,
          summary: `${formatDimensions(project.design.tank.length, project.design.tank.width, project.design.tank.height)} · ${formatLitres(tankLitres(project.design.tank.length, project.design.tank.width, project.design.tank.height))} · ${formatMoney(quote.total, currency)}`,
        };
      }),
    [projects, catalog, currency],
  );

  return (
    <Modal
      title="Projects"
      subtitle="Save, load, share or hand over this design."
      onClose={onClose}
      size="lg"
    >
      <div className="project-editor">
        <label className="field-label" htmlFor="project-name">
          Project name
        </label>
        <div className="name-row">
          <input
            id="project-name"
            className="text-input"
            value={design.name}
            onChange={(event) => renameDesign(event.target.value)}
            onBlur={(event) => {
              if (!event.target.value.trim()) renameDesign('Untitled aquascape');
            }}
            maxLength={80}
            placeholder="Name this aquascape"
          />
          <span className={`save-state ${isSaved ? 'is-saved' : ''}`}>{isSaved ? 'Saved' : 'Not saved yet'}</span>
        </div>

        <div className="project-button-grid">
          <button type="button" className="btn btn-primary" onClick={handleSave}>
            <Save size={16} aria-hidden />
            {isSaved ? 'Update project' : 'Save project'}
          </button>
          {isSaved && (
            <button type="button" className="btn btn-soft" onClick={handleSaveCopy}>
              <Plus size={16} aria-hidden />
              Save as copy
            </button>
          )}
          <button type="button" className="btn btn-soft" onClick={() => handleShare(design)}>
            <Share2 size={16} aria-hidden />
            Copy share link
          </button>
          <button type="button" className="btn btn-soft" onClick={() => handleDownload(design)}>
            <Download size={16} aria-hidden />
            Download file
          </button>
          <button type="button" className="btn btn-soft" onClick={() => fileInputRef.current?.click()}>
            <Upload size={16} aria-hidden />
            Import file
          </button>
          <button type="button" className="btn btn-ghost new-tank-btn" onClick={handleNew}>
            <FilePlus2 size={16} aria-hidden />
            New tank
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="visually-hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              void handleImport(file);
              event.target.value = '';
            }}
            aria-label="Import a TankCraft project file"
          />
        </div>
        <p className="soft-note">
          Projects are stored in this browser. A share link sends only the design; a downloaded file also carries
          your price list, so the other device shows the same prices.
        </p>
      </div>

      <div className="saved-list">
        <div className="section-head">
          <h3>Saved in this browser</h3>
          <span className="count-pill">{projects.length}</span>
        </div>
        {projectRows.length === 0 && (
          <div className="empty-card">
            <p>No saved projects yet.</p>
            <span>Give this design a name above and save it. It will stay here when you close the browser.</span>
          </div>
        )}
        {projectRows.map(({ project, summary }) => (
          <div className={`project-card ${project.id === design.id ? 'is-current' : ''}`} key={project.id}>
            <div className="project-main">
              <div className="project-name-line">
                <strong>{project.name}</strong>
                {project.id === design.id && <span className="badge">Open now</span>}
              </div>
              <span className="project-meta">
                {formatSavedDate(project.savedAt)} · {summary}
              </span>
            </div>
            <div className="project-actions">
              <button type="button" className="btn btn-soft btn-sm" onClick={() => handleLoad(project)}>
                <FolderOpen size={15} aria-hidden />
                Load
              </button>
              <button type="button" className="icon-btn" onClick={() => void handleShare(project.design)} aria-label={`Copy share link for ${project.name}`} title="Copy share link">
                <Share2 size={16} />
              </button>
              <button type="button" className="icon-btn" onClick={() => handleDownload(project.design)} aria-label={`Download ${project.name}`} title="Download project file">
                <Download size={16} />
              </button>
              <button type="button" className="icon-btn icon-btn-danger" onClick={() => handleDelete(project)} aria-label={`Delete ${project.name}`} title="Delete saved project">
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
