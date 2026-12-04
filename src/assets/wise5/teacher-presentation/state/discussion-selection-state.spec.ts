import { DiscussionSelectionState } from './discussion-selection-state';

describe('DiscussionSelectionState', () => {
  let state: DiscussionSelectionState;

  beforeEach(() => {
    state = new DiscussionSelectionState();
  });

  it('initializes with empty selection', () => {
    expect(state.selectedCount()).toBe(0);
    expect(state.hasSelections()).toBe(false);
    expect(state.selectedIds().size).toBe(0);
  });

  it('selects and deselects single items', () => {
    expect(state.select(101)).toBe(true);
    expect(state.isSelected(101)).toBe(true);
    expect(state.selectedCount()).toBe(1);
    expect(state.hasSelections()).toBe(true);

    // Selecting again should return false (no change)
    expect(state.select(101)).toBe(false);

    expect(state.deselect(101)).toBe(true);
    expect(state.isSelected(101)).toBe(false);
    expect(state.selectedCount()).toBe(0);
    expect(state.hasSelections()).toBe(false);

    // Deselecting non-selected should return false
    expect(state.deselect(101)).toBe(false);
  });

  it('toggles item selection', () => {
    expect(state.toggle(101)).toBe(true);
    expect(state.isSelected(101)).toBe(true);

    expect(state.toggle(101)).toBe(true);
    expect(state.isSelected(101)).toBe(false);
  });

  it('handles multiple selection operations', () => {
    expect(state.selectMultiple([1, 2, 3])).toBe(true);
    expect(state.selectedCount()).toBe(3);

    // Partial overlap
    expect(state.selectMultiple([2, 3, 4])).toBe(true);
    expect(state.selectedCount()).toBe(4);

    // Exact overlap
    expect(state.selectMultiple([1, 2, 3, 4])).toBe(false);

    expect(state.deselectMultiple([1, 2])).toBe(true);
    expect(state.selectedCount()).toBe(2);
    expect(state.isSelected(1)).toBe(false);
    expect(state.isSelected(3)).toBe(true);

    // Deselect non-present items
    expect(state.deselectMultiple([99, 100])).toBe(false);
  });

  it('sets selections from Set or Array', () => {
    state.setSelections([10, 20]);
    expect(state.selectedCount()).toBe(2);
    expect(state.isSelected(10)).toBe(true);

    state.setSelections(new Set([30]));
    expect(state.selectedCount()).toBe(1);
    expect(state.isSelected(30)).toBe(true);
    expect(state.isSelected(10)).toBe(false);
  });

  it('clears selections', () => {
    state.select(1);
    expect(state.clear()).toBe(true);
    expect(state.selectedCount()).toBe(0);
    expect(state.clear()).toBe(false);
  });

  it('loads from items and serializes to payload items', () => {
    state.loadFromItems([
      { studentWorkId: 101 },
      { studentWorkId: 102 },
      { studentWorkId: null },
      null
    ]);

    expect(state.selectedCount()).toBe(2);
    expect(state.isSelected(101)).toBe(true);
    expect(state.isSelected(102)).toBe(true);

    const payload = state.toPayloadItems();
    expect(payload).toEqual([{ studentWorkId: 101 }, { studentWorkId: 102 }]);
  });
});
