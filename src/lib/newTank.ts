import { NO_SUBSTRATE_ID } from '../data/catalog';
import type { Design } from '../types';
import { countLive } from './pricing';

/** True when the working design has anything worth keeping. */
export function hasTankWork(design: Design): boolean {
  return (
    design.items.length > 0 ||
    countLive(design) > 0 ||
    design.substrate.substrateId !== NO_SUBSTRATE_ID
  );
}

/** Ask before a new empty tank replaces work in the current design. Saved projects are never touched. */
export function confirmDiscardForNewTank(design: Design): boolean {
  if (!hasTankWork(design)) return true;
  const name = design.name.trim() || 'this tank';
  return window.confirm(
    `Start a new empty tank?\n\nUnsaved changes to “${name}” will be lost. Your saved projects stay in Projects.`,
  );
}
