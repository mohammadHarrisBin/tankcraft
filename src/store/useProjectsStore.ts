import { create } from 'zustand';
import { STORAGE_KEYS } from '../config/brand';
import { normalizeProjects } from '../lib/share';
import { readStorage, writeStorage } from '../lib/storage';
import type { Design, SavedProject } from '../types';

interface ProjectsState {
  projects: SavedProject[];
  saveProject: (design: Design) => SavedProject;
  saveProjectCopy: (design: Design) => SavedProject;
  deleteProject: (id: string) => void;
}

function persist(projects: SavedProject[]): SavedProject[] {
  writeStorage(STORAGE_KEYS.projects, projects);
  return projects;
}

export const useProjectsStore = create<ProjectsState>((set, get) => ({
  projects: normalizeProjects(readStorage<unknown>(STORAGE_KEYS.projects, [])),

  saveProject: (design) => {
    const existing = get().projects.find((project) => project.id === design.id);
    const saved: SavedProject = {
      id: existing ? existing.id : design.id,
      name: design.name.trim() || 'Untitled aquascape',
      savedAt: new Date().toISOString(),
      design: structuredClone(design),
    };
    const others = get().projects.filter((project) => project.id !== saved.id);
    const projects = persist([saved, ...others]);
    set({ projects });
    return saved;
  },

  saveProjectCopy: (design) => {
    const saved: SavedProject = {
      id: `${design.id}-copy-${Date.now().toString(36)}`,
      name: design.name.trim() || 'Untitled aquascape',
      savedAt: new Date().toISOString(),
      // A copy gets its own design id, so later saves do not change the original.
      design: { ...structuredClone(design), id: `${design.id}-${Date.now().toString(36)}` },
    };
    const projects = persist([saved, ...get().projects]);
    set({ projects });
    return saved;
  },

  deleteProject: (id) => {
    const projects = persist(get().projects.filter((project) => project.id !== id));
    set({ projects });
  },
}));
