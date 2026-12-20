import { describe, it, expect, vi, afterEach } from 'vitest';
import { world } from '../helpers/world.js';

// The edit module (src/shared/core/edits.js): the undo history, applyEdit and its joins, replace / swap / stash, and the
// "Other changes" entries that absorb writes made outside the module.

async function setup(patch = { retireAgeA: 55 }) {
  const w = await world();
  await w.setState(patch);
  const E = await w.load('shared/core/edits.js');
  const store = await w.load('shared/core/store.js');
  const prefs = await w.load('shared/core/chart-prefs.js');
  return { w, E, store, prefs };
}

const labels = (list) => list.map((h) => h.label);

describe('edits', () => {
  it('applyEdit records one entry with the before state', async () => {
    const { E, store } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    expect(store.state.retireAgeA).toBe(58);
    expect(labels(E.history())).toStrictEqual(['A']);
    expect(E.undoTo(0)).toBe(true);
    expect(store.state.retireAgeA).toBe(55);
  });

  it('merge: three keystrokes are one entry; the function label sees the final value', async () => {
    const { E, store } = await setup();
    const label = (b, a) => `${b.retireAgeA} → ${a.retireAgeA}`;
    for (const v of [5, 56, 58]) E.applyEdit(label, (s) => { s.retireAgeA = v; }, { merge: 'field:retireAgeA' });
    expect(E.history()).toStrictEqual([]);
    E.closeEdit('field:retireAgeA');
    expect(labels(E.history())).toStrictEqual(['55 → 58']);
    E.undoTo(0);
    expect(store.state.retireAgeA).toBe(55);
  });

  it('a different merge key closes the open entry first', async () => {
    const { E, store } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; }, { merge: 'field:retireAgeA' });
    E.applyEdit('S', (s) => { s.spending = 1234; }, { merge: 'field:spending' });
    E.closeEdit('field:spending');
    expect(labels(E.history())).toStrictEqual(['S', 'A']);
    E.undoTo(1);
    expect(store.state.retireAgeA).toBe(55);
  });

  it('a no-op edit is dropped, unless it toasts', async () => {
    const { E } = await setup();
    for (const v of [58, 55]) E.applyEdit('A', (s) => { s.retireAgeA = v; }, { merge: 'field:retireAgeA' });
    E.closeEdit('field:retireAgeA');
    expect(E.history()).toStrictEqual([]);
    E.applyEdit('T', () => {}, { toast: true });
    expect(labels(E.history())).toStrictEqual(['T']);
  });

  it('recordEntry clears the redo list', async () => {
    const { E, store } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    E.undoTo(0);
    expect(labels(E.redoList())).toStrictEqual(['A']);
    E.recordEntry('K', { ...store.state, retireAgeA: 40 });
    expect(E.redoList()).toStrictEqual([]);
    expect(E.redo()).toBe(false);
    expect(labels(E.history())).toStrictEqual(['K']);
  });

  it('stashHistory closes an open merge entry into the main history', async () => {
    const { E } = await setup();
    E.applyEdit('M', (s) => { s.retireAgeA = 58; }, { merge: 'field:retireAgeA' });
    const stash = E.stashHistory();
    expect(E.history()).toStrictEqual([]);
    E.restoreHistory(stash);
    expect(labels(E.history())).toStrictEqual(['M']);
  });

  it('swapState inside an fn throws; replaceState(null) outside a join throws', async () => {
    const { E, store } = await setup();
    expect(() => E.applyEdit('A', () => { E.swapState({ ...store.state }); })).toThrow();
    E.beginGroup('G');
    expect(() => E.swapState({ ...store.state })).toThrow();
    E.endGroup();
    expect(() => E.replaceState(null, { ...store.state })).toThrow(TypeError);
  });

  it('indexOfEntry follows an entry as newer ones are added', async () => {
    const { E } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    const idA = E.history()[0].id;
    expect(E.indexOfEntry(idA)).toBe(0);
    E.applyEdit('B', (s) => { s.retireAgeA = 59; });
    expect(E.indexOfEntry(idA)).toBe(1);
    E.undoTo(1);
    expect(E.indexOfEntry(idA)).toBe(-1);
  });

  it('an outside write becomes "Other changes" before the next undo', async () => {
    const { E, store } = await setup();
    const oldSpending = store.state.spending;
    E.checkStateWrites();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    store.state.spending = 1;
    expect(E.undoTo(0)).toBe(true);
    expect(store.state.spending).toBe(oldSpending);
    expect(store.state.retireAgeA).toBe(58);
    expect(labels(E.history())).toStrictEqual(['A']);
    expect(labels(E.redoList())).toStrictEqual([E.OTHER_CHANGES_LABEL]);
    expect(E.OTHER_CHANGES_LABEL).toBe('Other changes');
  });

  it('undoThrough(id) undoes through that entry even after an outside write', async () => {
    const { E, store } = await setup();
    const before = JSON.parse(JSON.stringify(store.state));
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    const idA = E.history()[0].id;
    store.state.spending = 1;
    expect(E.undoThrough(idA)).toBe(true);
    expect(store.state).toStrictEqual(before);
    expect(E.history()).toStrictEqual([]);
    expect(E.undoThrough(idA)).toBe(false);
  });

  it('an outside write clears the redo list', async () => {
    const { E, store } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    E.undoTo(0);
    store.state.spending = 1;
    expect(E.redo()).toBe(false);
    expect(store.state.spending).toBe(1);
    expect(store.state.retireAgeA).toBe(55);
    expect(labels(E.history())).toStrictEqual(['Other changes']);
  });

  it('no "Other changes" before the baseline is set, or while an entry is open', async () => {
    const { E, store } = await setup();
    store.state.spending = 1;
    expect(E.absorbOutsideWrites()).toBe(false);
    E.checkStateWrites(); // sets the baseline, records nothing
    expect(E.history()).toStrictEqual([]);
    E.applyEdit('M', (s) => { s.retireAgeA = 58; }, { merge: 'field:retireAgeA' });
    store.state.spending = 2;
    expect(E.absorbOutsideWrites()).toBe(false);
    E.checkStateWrites();
    expect(E.history()).toStrictEqual([]);
    E.closeEdit('field:retireAgeA');
    expect(labels(E.history())).toStrictEqual(['M']);
    E.undoTo(0);
    expect(store.state.spending).toBe(1);
  });

  it('checkStateWrites records "Other changes", and extends it while nothing else happens', async () => {
    const { E, store } = await setup();
    const before = JSON.parse(JSON.stringify(store.state));
    E.checkStateWrites();
    store.state.spending = 1;
    E.checkStateWrites();
    expect(labels(E.history())).toStrictEqual(['Other changes']);
    const id = E.history()[0].id;
    store.state.spending = 2;
    E.checkStateWrites();
    expect(E.history().length).toBe(1);
    expect(E.history()[0].id).toBe(id);
    E.undoTo(0);
    expect(store.state).toStrictEqual(before);
  });

  it('a key reordering is not a change', async () => {
    const { E, store } = await setup();
    E.checkStateWrites();
    const v = store.state.retireAgeA;
    delete store.state.retireAgeA;
    store.state.retireAgeA = v;
    E.checkStateWrites();
    expect(E.history()).toStrictEqual([]);
  });

  it('closeEdit(key) closes only its own merge entry, and is a no-op inside a group', async () => {
    const { E } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; }, { merge: 'field:a' });
    E.closeEdit('field:b');
    expect(E.history()).toStrictEqual([]);
    E.closeEdit('field:a');
    expect(labels(E.history())).toStrictEqual(['A']);
    E.beginGroup('G');
    E.applyEdit('A2', (s) => { s.retireAgeA = 59; }, { merge: 'field:a' });
    E.closeEdit('field:a');
    E.applyEdit('B', (s) => { s.spending = 1; });
    expect(labels(E.history())).toStrictEqual(['A']);
    E.endGroup();
    expect(labels(E.history())).toStrictEqual(['G', 'A']);
  });

  it('a joined edit inside a group moves the baseline', async () => {
    const { E } = await setup();
    E.checkStateWrites();
    E.beginGroup('G');
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    E.checkStateWrites();
    expect(E.history()).toStrictEqual([]);
    E.endGroup();
    expect(labels(E.history())).toStrictEqual(['G']);
    E.checkStateWrites();
    expect(labels(E.history())).toStrictEqual(['G']);
  });

  it('recordEntry inside a group joins', async () => {
    const { E, store } = await setup();
    E.beginGroup('G');
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    E.recordEntry('K', { ...store.state, retireAgeA: 40 });
    E.endGroup();
    expect(labels(E.history())).toStrictEqual(['G']);
    E.undoTo(0);
    expect(store.state.retireAgeA).toBe(55);
  });

  it('clearHistory re-baselines', async () => {
    const { E, store } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    store.state.spending = 1;
    E.clearHistory();
    expect(E.history()).toStrictEqual([]);
    E.checkStateWrites();
    expect(E.history()).toStrictEqual([]);
    expect(E.redoList()).toStrictEqual([]);
  });

  it('a nested applyEdit joins the outer entry', async () => {
    const { E, store } = await setup();
    E.applyEdit('Outer', (s) => {
      s.retireAgeA = 58;
      E.applyEdit('Inner', (t) => { t.spending = 1; }, { merge: 'field:spending' });
    });
    expect(labels(E.history())).toStrictEqual(['Outer']);
    E.undoTo(0);
    expect(store.state.retireAgeA).toBe(55);
    expect(store.state.spending).toBe(60000);
  });

  it('a group is one entry; an empty group records nothing', async () => {
    const { E, store } = await setup();
    E.beginGroup('G');
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    E.applyEdit('B', (s) => { s.spending = 1; });
    E.endGroup();
    expect(labels(E.history())).toStrictEqual(['G']);
    E.beginGroup('Empty');
    E.endGroup();
    expect(labels(E.history())).toStrictEqual(['G']);
    E.undoTo(0);
    expect(store.state.retireAgeA).toBe(55);
    expect(store.state.spending).toBe(60000);
  });

  it('record:false joins an open entry, and writes with no entry otherwise', async () => {
    const { E, store } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    E.undoTo(0);
    E.applyEdit(null, (s) => { s.spending = 1; }, { record: false });
    expect(store.state.spending).toBe(1);
    expect(E.history()).toStrictEqual([]);
    expect(labels(E.redoList())).toStrictEqual(['A']);
    E.checkStateWrites();
    expect(E.history()).toStrictEqual([]);
    E.applyEdit('M', (s) => { s.retireAgeA = 50; }, { merge: 'field:retireAgeA' });
    E.applyEdit(null, (s) => { s.spending = 2; }, { record: false });
    E.closeEdit('field:retireAgeA');
    expect(labels(E.history())).toStrictEqual(['M']);
    E.undoTo(0);
    expect(store.state.spending).toBe(1);
    expect(store.state.retireAgeA).toBe(55);
  });

  it('applyEdit: a throwing fn rethrows and records what it changed', async () => {
    const { E, store } = await setup();
    expect(() => E.applyEdit('X', (s) => { s.retireAgeA = 99; throw new Error('boom'); })).toThrow('boom');
    expect(store.state.retireAgeA).toBe(99);
    expect(labels(E.history())).toStrictEqual(['X']);
    E.undoTo(0);
    expect(store.state.retireAgeA).toBe(55);
  });

  it('history keeps the newest 50', async () => {
    const { E, store } = await setup();
    expect(E.HISTORY_LIMIT).toBe(50);
    let beforeTwo = null;
    for (let i = 1; i <= 51; i++) {
      if (i === 2) beforeTwo = store.state.retireAgeA;
      E.applyEdit(String(i), (s) => { s.retireAgeA = 100 + i; });
    }
    const h = E.history();
    expect(h.length).toBe(50);
    expect(h[0].label).toBe('51');
    expect(h[49].label).toBe('2');
    expect(E.undoTo(49)).toBe(true);
    expect(store.state.retireAgeA).toBe(beforeTwo);
    expect(beforeTwo).toBe(101);
  });

  it('undoTo(2) undoes the three newest entries; redo(2) redoes two', async () => {
    const { E, store } = await setup();
    for (const v of [56, 57, 58, 59]) E.applyEdit(String(v), (s) => { s.retireAgeA = v; });
    E.undoTo(2);
    expect(store.state.retireAgeA).toBe(56);
    expect(labels(E.history())).toStrictEqual(['56']);
    expect(labels(E.redoList())).toStrictEqual(['57', '58', '59']);
    expect(E.redo(2)).toBe(true);
    expect(store.state.retireAgeA).toBe(58);
    expect(labels(E.history())).toStrictEqual(['58', '57', '56']);
    expect(labels(E.redoList())).toStrictEqual(['59']);
  });

  it('a new recorded edit clears the redo list', async () => {
    const { E } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    E.undoTo(0);
    E.applyEdit('B', (s) => { s.spending = 1; });
    expect(E.redoList()).toStrictEqual([]);
    expect(E.redo()).toBe(false);
  });

  it('undoTo on an empty history returns false', async () => {
    const { E, store } = await setup();
    const s0 = store.state;
    expect(E.undoTo(0)).toBe(false);
    expect(store.state).toBe(s0);
  });

  it('undo never makes an entry the live state', async () => {
    const { E, store } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    E.undoTo(0);
    // record:false writes mutate the live state without touching the redo list (a direct write would clear it)
    E.applyEdit(null, (s) => { s.retireAgeA = 1; }, { record: false });
    expect(E.redo()).toBe(true);
    expect(store.state.retireAgeA).toBe(58);
    E.applyEdit(null, (s) => { s.retireAgeA = 2; }, { record: false });
    E.undoTo(0);
    expect(store.state.retireAgeA).toBe(55);
  });

  it('view is restored only when the entry changed it', async () => {
    const { E, store, prefs } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    store.assignMode('nominal');
    E.applyEdit('B', (s) => { s.spending = 1; });
    E.undoTo(1);
    expect(store.mode).toBe('nominal');
    E.applyEdit('V', () => { store.assignMode('real'); prefs.assignLogScale(true); });
    expect(labels(E.history())).toStrictEqual(['V']);
    store.assignMode('nominal');
    store.assignMode('real');
    E.undoTo(0);
    expect(store.mode).toBe('nominal');
    expect(prefs.logScale).toBe(false);
    E.redo();
    expect(store.mode).toBe('real');
    expect(prefs.logScale).toBe(true);
  });

  it('replaceState records; inside an applyEdit it joins', async () => {
    const { E, store } = await setup();
    const s0 = store.state;
    const next = { ...store.state, retireAgeA: 60 };
    E.replaceState('R', next);
    expect(store.state).toBe(next);
    expect(labels(E.history())).toStrictEqual(['R']);
    E.applyEdit('Outer', () => { E.replaceState('Inner', { ...store.state, retireAgeA: 61 }); });
    expect(store.state.retireAgeA).toBe(61);
    expect(labels(E.history())).toStrictEqual(['Outer', 'R']);
    E.undoTo(1);
    expect(store.state).toStrictEqual(s0);
  });

  it('recordEntry records a given before without writing', async () => {
    const { E, store } = await setup();
    const s0 = store.state;
    const before = { ...store.state, retireAgeA: 40 };
    E.recordEntry('K', before, { toast: true });
    expect(store.state).toBe(s0);
    expect(labels(E.history())).toStrictEqual(['K']);
    before.retireAgeA = 41;
    E.undoTo(0);
    expect(store.state.retireAgeA).toBe(40);
  });

  it('swapState and withTemporaryState record nothing; withTemporaryState restores the same object on a throw', async () => {
    const { E, store } = await setup();
    E.applyEdit('M', (s) => { s.retireAgeA = 58; }, { merge: 'field:retireAgeA' });
    const next = { ...store.state, retireAgeA: 70 };
    E.swapState(next);
    expect(store.state).toBe(next);
    expect(labels(E.history())).toStrictEqual(['M']);
    E.checkStateWrites();
    expect(labels(E.history())).toStrictEqual(['M']);
    const kept = store.state;
    const temp = { retireAgeA: 1 };
    expect(E.withTemporaryState(temp, () => store.state.retireAgeA)).toBe(1);
    expect(store.state).toBe(kept);
    expect(() => E.withTemporaryState(temp, () => { throw new Error('t'); })).toThrow('t');
    expect(store.state).toBe(kept);
    expect(labels(E.history())).toStrictEqual(['M']);
  });

  it('withTemporaryState: a render inside fn records nothing, and the baseline is untouched', async () => {
    const { E, store } = await setup();
    E.checkStateWrites();
    const temp = JSON.parse(JSON.stringify(store.state));
    E.withTemporaryState(temp, () => {
      store.state.spending = 1;
      expect(E.absorbOutsideWrites()).toBe(false);
      E.checkStateWrites();
    });
    E.checkStateWrites();
    expect(E.history()).toStrictEqual([]);
  });

  it('a throwing listener still records the entry and leaves no stale baseline', async () => {
    const { E } = await setup();
    E.checkStateWrites();
    E.onHistoryChange((ev) => { if (ev.kind === 'record') throw new Error('listener'); });
    expect(() => E.applyEdit('A', (s) => { s.retireAgeA = 58; })).toThrow('listener');
    E.checkStateWrites();
    expect(labels(E.history())).toStrictEqual(['A']);
  });

  it('swapState ends the "Other changes" extension', async () => {
    const { E, store } = await setup();
    E.checkStateWrites();
    store.state.spending = 1;
    E.checkStateWrites();
    expect(labels(E.history())).toStrictEqual(['Other changes']);
    E.swapState({ ...store.state, retireAgeA: 60 });
    store.state.spending = 2;
    E.checkStateWrites();
    expect(labels(E.history())).toStrictEqual(['Other changes', 'Other changes']);
  });

  it('stash and restore: the stashed lists come back unchanged; restoreHistory(null) empties both', async () => {
    const { E } = await setup();
    for (const v of [56, 57, 58]) E.applyEdit(String(v), (s) => { s.retireAgeA = v; });
    E.undoTo(0);
    const h = E.history();
    const r = E.redoList();
    const stash = E.stashHistory();
    expect(E.history()).toStrictEqual([]);
    expect(E.redoList()).toStrictEqual([]);
    E.applyEdit('X', (s) => { s.spending = 1; });
    E.restoreHistory(stash);
    expect(E.history()).toStrictEqual(h);
    expect(E.redoList()).toStrictEqual(r);
    E.restoreHistory(null);
    expect(E.history()).toStrictEqual([]);
    expect(E.redoList()).toStrictEqual([]);
  });

  it('onHistoryChange: record carries label and toast; unsubscribe stops calls', async () => {
    const { E } = await setup();
    const seen = [];
    const off = E.onHistoryChange((ev) => seen.push(ev));
    E.applyEdit('A', (s) => { s.retireAgeA = 58; }, { toast: true });
    const id = E.history()[0].id;
    E.undoTo(0);
    E.redo();
    E.clearHistory();
    E.restoreHistory(null);
    expect(seen).toStrictEqual([
      { kind: 'record', id, label: 'A', toast: true },
      { kind: 'undo' },
      { kind: 'redo' },
      { kind: 'clear' },
      { kind: 'restore' },
    ]);
    off();
    E.applyEdit('B', (s) => { s.retireAgeA = 59; });
    expect(seen.length).toBe(5);
  });

  it('entryBefore(id) is the state before the entry; an unknown id gives null', async () => {
    const { E, store } = await setup();
    const was = JSON.parse(JSON.stringify(store.state));
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    const id = E.history()[0].id;
    expect(was.retireAgeA).toBe(55);
    expect(E.entryBefore(id)).toStrictEqual(was);
    expect(E.entryBefore(id).retireAgeA).toBe(55);
    expect(store.state.retireAgeA).toBe(58);
    expect(E.entryBefore(id + 1000)).toBe(null);
    E.undoTo(0);
    expect(E.entryBefore(id)).toBe(null);
  });
});

// The sequences the preview modes (move preview's Try / Keep / Revert, market scenario's Run / Revert) and the render-time
// prune run, with the edit module alone.
describe('edits: preview sequences', () => {
  it('move preview: Try stashes, Keep restores and adds one entry', async () => {
    const { E, store } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 56; });
    E.applyEdit('B', (s) => { s.retireAgeA = 57; });
    const real = JSON.parse(JSON.stringify(store.state));
    const stash = E.stashHistory();
    E.swapState({ ...JSON.parse(JSON.stringify(store.state)), retireAgeA: 60 });
    E.applyEdit('in preview', (s) => { s.spending = 1; });
    expect(labels(E.history())).toStrictEqual(['in preview']);
    E.restoreHistory(stash);
    E.recordEntry('Kept: x', real, { toast: true });
    expect(labels(E.history())).toStrictEqual(['Kept: x', 'B', 'A']);
    expect(E.undoTo(0)).toBe(true);
    expect(store.state.retireAgeA).toBe(57);
    expect(store.state.spending).toBe(real.spending);
  });

  it('market scenario: Revert restores the stash unchanged', async () => {
    const { E, store } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 56; });
    E.applyEdit('B', (s) => { s.retireAgeA = 57; });
    E.undoTo(0);
    const h = E.history();
    const r = E.redoList();
    const real = store.state;
    const stash = E.stashHistory();
    E.swapState({ ...JSON.parse(JSON.stringify(store.state)), spending: 1 });
    E.applyEdit('in scenario', (s) => { s.retireAgeA = 61; });
    E.swapState(real);
    E.restoreHistory(stash);
    expect(E.history()).toStrictEqual(h);
    expect(E.redoList()).toStrictEqual(r);
    expect(store.state.retireAgeA).toBe(56);
    E.checkStateWrites();
    expect(E.history()).toStrictEqual(h);
  });

  it('the render-time prune records nothing', async () => {
    const { w, E, store } = await setup({ returnRate: 15, dismissedUnusualAssumptions: ['returnRate'] });
    const est = await w.load('shared/core/inputs/estimates.js');
    E.checkStateWrites();
    E.applyEdit('E', (s) => { s.returnRate = 7; });
    est.computeUnusualAssumptions();
    expect(store.state.dismissedUnusualAssumptions).toStrictEqual([]);
    E.checkStateWrites();
    expect(labels(E.history())).toStrictEqual(['E']);
    expect(E.undoTo(0)).toBe(true);
    expect(store.state.returnRate).toBe(15);
    expect(store.state.dismissedUnusualAssumptions).toStrictEqual(['returnRate']);
  });

  it('a prune during an open field entry is undone with it', async () => {
    const { w, E, store } = await setup({ returnRate: 15, dismissedUnusualAssumptions: ['returnRate'] });
    const est = await w.load('shared/core/inputs/estimates.js');
    E.checkStateWrites(); // the baseline
    E.applyEdit('R', (s) => { s.returnRate = 7; }, { merge: 'field:returnRate' });
    est.computeUnusualAssumptions(); // the render: 7 is in range, so the dismissal is pruned (record: false joins)
    expect(store.state.dismissedUnusualAssumptions).toStrictEqual([]);
    E.closeEdit('field:returnRate');
    expect(labels(E.history())).toStrictEqual(['R']);
    expect(E.undoTo(0)).toBe(true);
    expect(store.state.returnRate).toBe(15);
    expect(store.state.dismissedUnusualAssumptions).toStrictEqual(['returnRate']);
  });
});

describe('checkStateWrites check mode', () => {
  afterEach(() => {
    delete globalThis.__testCheckStateWrites;
    vi.restoreAllMocks();
  });

  it('check mode: an outside write throws once, after it is absorbed', async () => {
    globalThis.__testCheckStateWrites = true;
    try {
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { E, store } = await setup();
      E.checkStateWrites();
      store.state.spending = 1;
      expect(() => E.checkStateWrites()).toThrow('state written outside applyEdit: spending');
      expect(err.mock.calls).toStrictEqual([['state written outside applyEdit: spending']]);
      expect(labels(E.history())).toStrictEqual(['Other changes']);
      expect(() => E.checkStateWrites()).not.toThrow();
    } finally {
      delete globalThis.__testCheckStateWrites;
    }
  });

  it('check mode: a direct write inside an open merge entry joins it and does not throw', async () => {
    globalThis.__testCheckStateWrites = true;
    try {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { E, store } = await setup();
      E.checkStateWrites();
      E.applyEdit('A', (s) => { s.retireAgeA = 58; }, { merge: 'field:retireAgeA' });
      store.state.spending = 1;
      expect(() => E.checkStateWrites()).not.toThrow();
      E.closeEdit('field:retireAgeA');
      expect(labels(E.history())).toStrictEqual(['A']);
    } finally {
      delete globalThis.__testCheckStateWrites;
    }
  });

  it('checkStateWrites is silent after applyEdit writes', async () => {
    globalThis.__testCheckStateWrites = true;
    try {
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { E } = await setup();
      E.checkStateWrites();
      E.applyEdit('A', (s) => { s.retireAgeA = 58; });
      E.checkStateWrites();
      expect(err.mock.calls).toStrictEqual([]);
    } finally {
      delete globalThis.__testCheckStateWrites;
    }
  });

  it('an unrecorded applyEdit inside a temporary state writes it and never becomes the baseline', async () => {
    const { E, store } = await setup();
    E.checkStateWrites();
    const kept = store.state;
    const keptJson = JSON.stringify(kept);
    const temp = { a: 99, b: 99 };
    E.withTemporaryState(temp, () => E.applyEdit(null, (s) => { s.b = 98; }, { record: false }));
    expect(temp.b).toBe(98);
    expect(store.state).toBe(kept);
    E.checkStateWrites();
    expect(E.history()).toStrictEqual([]);
    expect(E.undoTo(0)).toBe(false);
    expect(store.state).toBe(kept);
    expect(JSON.stringify(store.state)).toBe(keptJson);
  });

  it('a recorded or history call inside a temporary state throws and leaves history and baseline untouched', async () => {
    const { E, store } = await setup();
    E.applyEdit('A', (s) => { s.retireAgeA = 58; });
    const kept = store.state;
    const temp = JSON.parse(JSON.stringify(kept));
    temp.spending = 1;
    const calls = [
      () => E.applyEdit('T', (s) => { s.spending = 2; }),
      () => E.replaceState('R', { ...temp }),
      () => E.recordEntry('K', temp),
      () => E.swapState({ ...temp }),
      () => E.undoTo(0),
      () => E.undoThrough(1),
      () => E.redo(),
      () => E.stashHistory(),
      () => E.restoreHistory(null),
      () => E.clearHistory(),
      () => E.beginGroup('G'),
      () => E.endGroup(),
      () => E.closeEdit('k'),
    ];
    for (const call of calls) {
      expect(() => E.withTemporaryState(temp, call)).toThrow('called inside withTemporaryState');
      expect(store.state).toBe(kept);
    }
    expect(temp.spending).toBe(1);
    E.checkStateWrites();
    expect(labels(E.history())).toStrictEqual(['A']);
    expect(E.undoTo(0)).toBe(true);
    expect(store.state.retireAgeA).toBe(55);
    expect(store.state.spending).toBe(kept.spending);
  });

  it('a first check inside a temporary state sets no baseline', async () => {
    const { E, store } = await setup();
    const temp = JSON.parse(JSON.stringify(store.state));
    temp.spending = 1;
    E.withTemporaryState(temp, () => { E.checkStateWrites(); });
    E.checkStateWrites();
    E.checkStateWrites();
    expect(E.history()).toStrictEqual([]);
  });
});
