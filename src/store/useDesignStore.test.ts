import { beforeEach, describe, expect, it } from 'vitest';
import { NO_SUBSTRATE_ID, TANK_LIMITS, createBlankDesign } from '../data/catalog';
import { createInitialDesignState, findOpenSpot, useDesignStore } from './useDesignStore';
import type { Design } from '../types';

function reset(design?: Design) {
  useDesignStore.setState(createInitialDesignState(design ?? createBlankDesign('Test tank')));
}

function state() {
  return useDesignStore.getState();
}

function addStone(x = 0, z = 0) {
  const id = state().addItem('seiryu-stone', x, z);
  if (!id) throw new Error('Expected item to be added');
  return id;
}

beforeEach(() => {
  reset();
});

describe('adding and placing items', () => {
  it('adds an item, selects it and records one undo step', () => {
    const id = addStone(-8, 5);
    expect(state().design.items).toHaveLength(1);
    expect(state().design.items[0]).toMatchObject({ id, catalogId: 'seiryu-stone', x: -8, z: 5, rotation: 0, scale: 1 });
    expect(state().selectedId).toBe(id);
    expect(state().past).toHaveLength(1);
    expect(state().future).toHaveLength(0);
  });

  it('clamps new items to the inside of the tank', () => {
    const id = addStone(999, -999);
    expect(state().design.items.find((item) => item.id === id)).toMatchObject({ x: 28, z: -13 });
  });

  it('finds an open spot that is not on top of existing items', () => {
    const first = addStone(0, 0);
    const spot = findOpenSpot(state().design);
    expect(Math.hypot(spot.x, spot.z)).toBeGreaterThan(10);
    expect(state().design.items[0].id).toBe(first);
    const second = state().addItem('seiryu-stone');
    expect(second).not.toBeNull();
    const item = state().design.items.find((entry) => entry.id === second)!;
    expect(Math.hypot(item.x - 0, item.z - 0)).toBeGreaterThan(10);
  });

  it('stops adding at the item limit without recording history', () => {
    for (let index = 0; index < TANK_LIMITS.items; index += 1) {
      expect(state().addItem('seiryu-stone', (index % 10) - 5, Math.floor(index / 10) - 3)).not.toBeNull();
    }
    const pastBefore = state().past.length;
    expect(state().addItem('seiryu-stone')).toBeNull();
    expect(state().design.items).toHaveLength(TANK_LIMITS.items);
    expect(state().past).toHaveLength(pastBefore);
  });
});

describe('dragging, undo and redo', () => {
  it('previews a drag without growing history, then records one undo step', () => {
    const id = addStone(0, 0);
    const historyBefore = state().past.length;
    state().previewItemPosition(id, 10, 6);
    state().previewItemPosition(id, 12, 7);
    expect(state().past).toHaveLength(historyBefore);
    expect(state().design.items[0]).toMatchObject({ x: 12, z: 7 });

    state().setDragging(true);
    state().finishItemDrag(id, 0, 0);
    expect(state().isDragging).toBe(false);
    expect(state().past).toHaveLength(historyBefore + 1);

    state().undo();
    expect(state().design.items[0]).toMatchObject({ x: 0, z: 0 });
    state().redo();
    expect(state().design.items[0]).toMatchObject({ x: 12, z: 7 });
  });

  it('does not record history when the drag ends where it started', () => {
    const id = addStone(3, 4);
    const historyBefore = state().past.length;
    state().finishItemDrag(id, 3, 4);
    expect(state().past).toHaveLength(historyBefore);
  });

  it('cancels a drag back to the starting position', () => {
    const id = addStone(1, 2);
    state().previewItemPosition(id, 15, 8);
    state().cancelItemDrag(id, 1, 2);
    expect(state().design.items[0]).toMatchObject({ x: 1, z: 2 });
    expect(state().isDragging).toBe(false);
  });

  it('clamps previewed drag positions to the glass', () => {
    const id = addStone(0, 0);
    state().previewItemPosition(id, -500, 500);
    expect(state().design.items[0]).toMatchObject({ x: -28, z: 13 });
  });

  it('undoes and redoes multiple edits in order and clears redo on a new edit', () => {
    const a = addStone(0, 0);
    const b = addStone(10, 0);
    state().updateItem(a, { rotation: 45 });
    expect(state().design.items.find((item) => item.id === a)?.rotation).toBe(45);

    state().undo();
    expect(state().design.items.find((item) => item.id === a)?.rotation).toBe(0);
    state().undo();
    expect(state().design.items).toHaveLength(1);
    state().undo();
    expect(state().design.items).toHaveLength(0);
    state().undo();
    expect(state().design.items).toHaveLength(0);

    state().redo();
    expect(state().design.items.map((item) => item.id)).toEqual([a]);
    state().redo();
    expect(state().design.items.map((item) => item.id)).toEqual([a, b]);
    state().redo();
    expect(state().design.items.find((item) => item.id === a)?.rotation).toBe(45);

    state().undo();
    state().updateItem(b, { scale: 1.5 });
    expect(state().future).toHaveLength(0);
    expect(state().design.items.find((item) => item.id === a)?.rotation).toBe(0);
  });

  it('drops a deleted selection when undo restores the item', () => {
    const id = addStone();
    state().deleteItem(id);
    expect(state().selectedId).toBeNull();
    state().undo();
    expect(state().design.items).toHaveLength(1);
    expect(state().selectedId).toBeNull();
  });
});

describe('resizing an item', () => {
  it('previews a scale without growing history, then records one undo step', () => {
    const id = addStone(0, 0);
    const historyBefore = state().past.length;
    state().previewItemScale(id, 1.5);
    state().previewItemScale(id, 1.8);
    expect(state().past).toHaveLength(historyBefore);
    expect(state().design.items[0].scale).toBeCloseTo(1.8, 5);

    state().setDragging(true);
    state().finishItemScale(id, 1);
    expect(state().isDragging).toBe(false);
    expect(state().past).toHaveLength(historyBefore + 1);
    state().undo();
    expect(state().design.items[0].scale).toBe(1);
    state().redo();
    expect(state().design.items[0].scale).toBeCloseTo(1.8, 5);
  });

  it('does not record history when the scale ends where it started', () => {
    const id = addStone(0, 0);
    const historyBefore = state().past.length;
    state().finishItemScale(id, 1);
    expect(state().past).toHaveLength(historyBefore);
  });

  it('cancels a scale back to the starting value', () => {
    const id = addStone(0, 0);
    const historyBefore = state().past.length;
    state().previewItemScale(id, 1.6);
    state().cancelItemScale(id, 1);
    expect(state().design.items[0].scale).toBe(1);
    expect(state().isDragging).toBe(false);
    expect(state().past).toHaveLength(historyBefore);
  });

  it('clamps a previewed scale to the allowed limits', () => {
    const id = addStone(0, 0);
    state().previewItemScale(id, 99);
    expect(state().design.items[0].scale).toBe(TANK_LIMITS.scale.max);
    state().previewItemScale(id, 0.01);
    expect(state().design.items[0].scale).toBe(TANK_LIMITS.scale.min);
  });
});

describe('editing transform and item actions', () => {
  it('wraps rotation, clamps scale and clamps position', () => {
    const id = addStone(0, 0);
    state().updateItem(id, { rotation: 370, scale: 5, x: 200, z: -200 });
    expect(state().design.items[0]).toMatchObject({ rotation: 10, scale: 2, x: 28, z: -13 });
    state().updateItem(id, { rotation: -30, scale: 0.01 });
    expect(state().design.items[0]).toMatchObject({ rotation: 330, scale: 0.4 });
  });

  it('duplicates an item next to the source, selects the copy and can undo', () => {
    const id = addStone(0, 0);
    const copyId = state().duplicateItem(id);
    expect(copyId).not.toBeNull();
    expect(copyId).not.toBe(id);
    expect(state().design.items).toHaveLength(2);
    expect(state().selectedId).toBe(copyId);
    const copy = state().design.items.find((item) => item.id === copyId)!;
    expect(copy.x).toBe(5);
    expect(copy.z).toBe(4);
    expect(copy.catalogId).toBe('seiryu-stone');
    state().undo();
    expect(state().design.items).toHaveLength(1);
    expect(state().selectedId).toBeNull();
  });

  it('uses an open spot for a duplicate when the offset would land outside the tank', () => {
    const id = addStone(27, 12);
    const copyId = state().duplicateItem(id)!;
    const copy = state().design.items.find((item) => item.id === copyId)!;
    expect(Math.hypot(copy.x - 27, copy.z - 12)).toBeGreaterThan(1);
  });

  it('deletes one item and undo restores it at the same place', () => {
    const a = addStone(-5, 5);
    const b = addStone(5, -5);
    state().selectItem(a);
    state().deleteItem(a);
    expect(state().design.items.map((item) => item.id)).toEqual([b]);
    expect(state().selectedId).toBeNull();
    state().undo();
    expect(state().design.items.find((item) => item.id === a)).toMatchObject({ x: -5, z: 5 });
    expect(state().design.items).toHaveLength(2);
  });

  it('ignores actions on unknown ids', () => {
    const historyBefore = state().past.length;
    state().deleteItem('missing');
    expect(state().duplicateItem('missing')).toBeNull();
    state().updateItem('missing', { scale: 2 });
    state().previewItemPosition('missing', 2, 2);
    state().finishItemDrag('missing', 0, 0);
    expect(state().past).toHaveLength(historyBefore);
    expect(state().design.items).toHaveLength(0);
  });

  it('nudges an item and snaps the result to the glass', () => {
    const id = addStone(26, 0);
    state().nudgeItem(id, 5, 0);
    expect(state().design.items[0].x).toBe(28);
  });
});

describe('tank, substrate, fish and clearing', () => {
  it('resizes the tank, clamps items inside and undo restores both', () => {
    const id = addStone(26, 12);
    state().updateTank({ length: 30, width: 20, height: 30 });
    expect(state().design.tank).toMatchObject({ length: 30, width: 20, height: 30 });
    expect(state().design.items.find((item) => item.id === id)).toMatchObject({ x: 13, z: 8 });
    state().undo();
    expect(state().design.tank).toMatchObject({ length: 60, width: 30, height: 35 });
    expect(state().design.items.find((item) => item.id === id)).toMatchObject({ x: 26, z: 12 });
  });

  it('applies a preset and clamps dimensions to safe limits', () => {
    state().applyPreset('tank90');
    expect(state().design.tank).toMatchObject({ length: 90, width: 40, height: 45 });
    state().updateTank({ length: 5, width: 999, height: 45.6 });
    expect(state().design.tank).toMatchObject({ length: 20, width: 80, height: 46 });
    state().applyPreset('not-a-preset');
    expect(state().design.tank.length).toBe(20);
  });

  it('updates tank options and substrate in undoable steps', () => {
    state().updateTank({ glassId: 'blackSilicone', supportId: 'stand', lightingId: 'pro', backgroundId: 'ocean' });
    state().setSubstrate({ substrateId: 'sand', color: '#ead9b6', grain: 'coarse' });
    expect(state().design.tank.glassId).toBe('blackSilicone');
    expect(state().design.substrate).toMatchObject({ substrateId: 'sand', color: '#ead9b6', grain: 'coarse' });
    state().undo();
    expect(state().design.substrate.substrateId).toBe('soil');
    state().undo();
    expect(state().design.tank.supportId).toBe('cabinet');
  });

  it('removes substrate to none and undo restores the bed', () => {
    state().setSubstrate({ substrateId: NO_SUBSTRATE_ID });
    expect(state().design.substrate.substrateId).toBe(NO_SUBSTRATE_ID);
    state().undo();
    expect(state().design.substrate.substrateId).toBe('soil');
  });

  it('clears only the aquascape and leaves livestock alone', () => {
    addStone();
    state().setFishCount('neon-tetra', 6);
    state().setCrewCount('cherry-shrimp', 3);
    state().clearAquascape();
    expect(state().design.items).toHaveLength(0);
    expect(state().design.fish['neon-tetra']).toBe(6);
    expect(state().design.crew['cherry-shrimp']).toBe(3);
    state().undo();
    expect(state().design.items).toHaveLength(1);
  });

  it('empties the whole aquarium in one undo step', () => {
    addStone();
    state().setFishCount('neon-tetra', 6);
    state().setCrewCount('cherry-shrimp', 3);
    state().emptyAquarium();
    expect(state().design.items).toHaveLength(0);
    expect(state().design.fish).toEqual({});
    expect(state().design.crew).toEqual({});
    expect(state().selectedId).toBeNull();
    state().undo();
    expect(state().design.items).toHaveLength(1);
    expect(state().design.fish['neon-tetra']).toBe(6);
    expect(state().design.crew['cherry-shrimp']).toBe(3);
  });

  it('clamps live counts, removes zero counts and toggles visibility without history', () => {
    state().setFishCount('neon-tetra', 99);
    state().setFishCount('sunset-guppy', -4);
    state().setFishCount('honey-gourami', 2.9);
    expect(state().design.fish).toEqual({ 'neon-tetra': TANK_LIMITS.liveCount, 'honey-gourami': 2 });
    state().setFishCount('neon-tetra', 0);
    expect(state().design.fish['neon-tetra']).toBeUndefined();
    const historyBefore = state().past.length;
    state().toggleLiveVisibility('fish');
    state().toggleLiveVisibility('crew');
    expect(state().design.showFish).toBe(false);
    expect(state().design.showCrew).toBe(false);
    expect(state().past).toHaveLength(historyBefore);
  });

  it('records optional fee toggles in history', () => {
    state().setFeeToggle('labour', true);
    state().setFeeToggle('delivery', false);
    expect(state().design.includeLabour).toBe(true);
    expect(state().design.includeDelivery).toBe(false);
    state().undo();
    expect(state().design.includeLabour).toBe(true);
    expect(state().design.includeDelivery).toBe(true);
    state().undo();
    expect(state().design.includeLabour).toBe(false);
    expect(state().design.includeDelivery).toBe(true);
  });

  it('renames without creating an undo step', () => {
    const historyBefore = state().past.length;
    state().renameDesign('Coral Cove');
    expect(state().design.name).toBe('Coral Cove');
    expect(state().past).toHaveLength(historyBefore);
  });
});

describe('projects and camera', () => {
  it('creates a new empty tank with no substrate and clears history', () => {
    addStone();
    state().setFishCount('neon-tetra', 5);
    state().setCrewCount('cherry-shrimp', 2);
    state().renameDesign('Old name');
    state().newDesign();
    expect(state().design.name).toBe('New tank');
    expect(state().design.tank).toMatchObject({ length: 60, width: 30, height: 35 });
    expect(state().design.substrate.substrateId).toBe(NO_SUBSTRATE_ID);
    expect(state().design.items).toHaveLength(0);
    expect(state().design.fish).toEqual({});
    expect(state().design.crew).toEqual({});
    expect(state().selectedId).toBeNull();
    expect(state().past).toHaveLength(0);
    expect(state().future).toHaveLength(0);
    expect(state().design.id).not.toBe('test');
  });

  it('replaces the design from a saved project or shared file and clears selection', () => {
    addStone();
    const saved = createBlankDesign('Loaded tank');
    saved.items = [{ id: 'x', catalogId: 'lava-rock', x: 4, z: -2, rotation: 15, scale: 0.8 }];
    saved.fish = { 'neon-tetra': 4 };
    state().replaceDesign(saved);
    expect(state().design.name).toBe('Loaded tank');
    expect(state().design.items).toEqual(saved.items);
    expect(state().past).toHaveLength(0);
    expect(state().selectedId).toBeNull();
    state().undo();
    expect(state().design.name).toBe('Loaded tank');
  });

  it('selects camera views and increases a nonce so the scene can react', () => {
    const start = state().cameraNonce;
    state().setCamera('top');
    expect(state().cameraView).toBe('top');
    expect(state().cameraNonce).toBe(start + 1);
    state().setCamera('hero');
    expect(state().cameraNonce).toBe(start + 2);
    expect(state().past).toHaveLength(0);
  });
});
