// The edit module: the undo history and the functions that write or replace state

// An entry is { id, label, before, view, viewAfter, merge, toast, time }: `before` is the state when the entry opened, `view` the
// display view ({ mode, logScale }) then and `viewAfter` the view when it closed. The history is kept oldest first and the redo
// list with the next redo last; history() and redoList() return them newest / next first. A write made outside this module is
// recorded as an "Other changes" entry (absorbOutsideWrites) before the next edit-module call or at the next render; in check
// mode (tests only, the global __testCheckStateWrites) the absorb then logs the keys and throws. No DOM
// access: this file is importable in plain Node. Design: docs/superpowers/specs/2026-12-07-undo-history-design.md.

import { state, assignState, mode, assignMode } from './store.js';
import { logScale, assignLogScale } from './chart-prefs.js';
import { cloneState } from './analysis/scenario-helpers.js';

export const HISTORY_LIMIT = 50;
export const OTHER_CHANGES_LABEL = 'Other changes';

// load-time: an empty array (the history, oldest first); reads nothing
let past = [];
// load-time: an empty array (the redo list, next redo last); reads nothing
let future = [];
let open = null; // the open entry (a merge entry, a group, or the entry of a running fn)
let depth = 0; // how many applyEdit fns are running
let groupDepth = 0; // beginGroup calls not yet ended
let groupOwnsEntry = false; // the outermost beginGroup opened `open`
let nextId = 1;
let committedJson = null; // stableJson(state) as the edit module last left it; null until the baseline is set
let otherId = null; // the id of the newest "Other changes" entry while it may still be extended
let tempDepth = 0; // withTemporaryState calls running: the live state is not the user's
// load-time: creates an empty Set; reads nothing
const listeners = new Set();
// load-time: reads the test-only global once, so check mode is decided when the module loads (production never sets it)
const CHECK_WRITES = globalThis.__testCheckStateWrites === true;

// JSON with every object's keys sorted, so a deleted and re-added key is not a change.
function stableJson(x) {
  return JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]]))
    : v));
}

function currentView() {
  return { mode, logScale };
}
function sameView(a, b) {
  return a.mode === b.mode && a.logScale === b.logScale;
}
function assignView(v) {
  assignMode(v.mode);
  assignLogScale(v.logScale);
}
function notify(event) {
  for (const fn of [...listeners]) fn(event);
}
function joining() {
  return depth > 0 || groupDepth > 0;
}
function commit() {
  committedJson = stableJson(state);
}
// Inside withTemporaryState the live state is not the user's: a history call or a recorded edit would make it the baseline or an
// entry's `before`, so it throws instead.
function notInTemp(name) {
  if (tempDepth > 0) throw new Error(`${name}: called inside withTemporaryState`);
}

// The one push path: every recorded entry goes through here.
function push(entry) {
  entry.viewAfter = currentView();
  entry.time = Date.now();
  past.push(entry);
  while (past.length > HISTORY_LIMIT) past.shift();
  future = [];
  otherId = null;
  notify({ kind: 'record', id: entry.id, label: entry.label, toast: entry.toast });
}

function openEntry(label, merge, toast) {
  open = { id: nextId++, label, before: cloneState(state), view: currentView(), merge, toast };
}

function closeOpen() {
  // The baseline commit is in a finally: a throwing label function or listener must not leave it stale.
  try {
    if (open) {
      const e = open;
      open = null;
      const label = typeof e.label === 'function' ? e.label(e.before, state) : e.label;
      const unchanged = stableJson(e.before) === stableJson(state) && sameView(e.view, currentView());
      if (e.toast || !unchanged) push({ ...e, label });
    }
  } finally {
    commit();
  }
}

// Closes any open group and entry.
function closeAll() {
  groupDepth = 0;
  groupOwnsEntry = false;
  closeOpen();
}

function runJoined(fn) {
  depth++;
  try {
    fn(state);
  } finally {
    depth--;
    commit();
  }
}

// Check mode (tests only): the line naming the top-level keys that differ from the baseline.
function outsideWriteLine(now) {
  const was = JSON.parse(committedJson);
  const cur = JSON.parse(now);
  const keys = [...new Set([...Object.keys(was), ...Object.keys(cur)])].sort()
    .filter((k) => JSON.stringify(was[k]) !== JSON.stringify(cur[k]));
  return 'state written outside applyEdit: ' + keys.join(', ');
}

export function absorbOutsideWrites() {
  if (open || joining() || tempDepth > 0 || committedJson === null) return false;
  const now = stableJson(state);
  if (now === committedJson) return false;
  const line = CHECK_WRITES ? outsideWriteLine(now) : null;
  const newest = past[past.length - 1];
  const extend = otherId !== null && newest && newest.id === otherId;
  const id = extend ? otherId : nextId++;
  const before = committedJson;
  committedJson = now; // before any listener runs, so a throwing one leaves no stale baseline
  if (extend) {
    newest.viewAfter = currentView();
    newest.time = Date.now();
    notify({ kind: 'record', id, label: newest.label, toast: newest.toast });
  } else {
    try {
      push({ id, label: OTHER_CHANGES_LABEL, before: JSON.parse(before), view: currentView(), merge: null, toast: false });
    } finally {
      otherId = id;
    }
  }
  if (line !== null) {
    console.error(line);
    throw new Error(line);
  }
  return true;
}

export function checkStateWrites() {
  if (tempDepth > 0) return;
  if (committedJson === null) commit();
  else absorbOutsideWrites();
}

export function applyEdit(label, fn, opts = {}) {
  const { merge = null, record = true, toast = false } = opts;
  if (tempDepth > 0) {
    // An unrecorded write to the temporary state: no commit, so the temporary state never becomes the baseline.
    if (record) notInTemp('applyEdit');
    fn(state);
    return;
  }
  if (joining() || (!record && open)) {
    runJoined(fn);
    return;
  }
  absorbOutsideWrites();
  if (!record) {
    runJoined(fn);
    return;
  }
  if (open && !(merge !== null && open.merge === merge)) closeOpen();
  if (!open) openEntry(label, merge, toast);
  depth++;
  let threw = true;
  try {
    fn(state);
    threw = false;
  } finally {
    depth--;
    if (threw || merge === null) closeOpen();
    else commit();
  }
}

export function closeEdit(mergeKey) {
  notInTemp('closeEdit');
  if (joining()) return;
  if (open && open.merge === mergeKey) closeOpen();
}

export function beginGroup(label) {
  notInTemp('beginGroup');
  if (joining()) {
    groupDepth++;
    return;
  }
  absorbOutsideWrites();
  closeOpen();
  openEntry(label, null, false);
  groupDepth = 1;
  groupOwnsEntry = true;
}

export function endGroup() {
  notInTemp('endGroup');
  if (groupDepth === 0) return;
  groupDepth--;
  if (groupDepth === 0 && groupOwnsEntry) {
    groupOwnsEntry = false;
    closeOpen();
  }
}

export function replaceState(label, next, opts = {}) {
  notInTemp('replaceState');
  if (joining()) {
    assignState(next);
    commit();
    return;
  }
  if (typeof label !== 'string') throw new TypeError('replaceState: label must be a string');
  absorbOutsideWrites();
  closeOpen();
  openEntry(label, null, !!opts.toast);
  assignState(next);
  closeOpen();
}

export function recordEntry(label, before, opts = {}) {
  notInTemp('recordEntry');
  if (joining()) return;
  absorbOutsideWrites();
  closeOpen();
  try {
    push({ id: nextId++, label, before: cloneState(before), view: currentView(), merge: null, toast: !!opts.toast });
  } finally {
    commit();
  }
}

export function swapState(next) {
  notInTemp('swapState');
  if (joining()) throw new Error('swapState: called inside an edit or a group');
  absorbOutsideWrites();
  closeOpen();
  assignState(next);
  otherId = null;
  commit();
}

export function withTemporaryState(temp, fn) {
  absorbOutsideWrites();
  const kept = state;
  assignState(temp);
  tempDepth++;
  try {
    return fn();
  } finally {
    tempDepth--;
    assignState(kept);
  }
}

export function undoTo(index) {
  notInTemp('undoTo');
  absorbOutsideWrites();
  closeAll();
  if (!(index >= 0 && index < past.length)) return false;
  for (let i = 0; i <= index; i++) {
    const e = past.pop();
    future.push({ ...e, after: cloneState(state) });
    assignState(cloneState(e.before));
    if (!sameView(e.view, e.viewAfter)) assignView(e.view);
  }
  otherId = null;
  commit();
  notify({ kind: 'undo' });
  return true;
}

export function indexOfEntry(id) {
  const i = past.findIndex((e) => e.id === id);
  return i < 0 ? -1 : past.length - 1 - i;
}

export function undoThrough(id) {
  notInTemp('undoThrough');
  absorbOutsideWrites();
  closeAll();
  const index = indexOfEntry(id);
  if (index < 0) return false;
  return undoTo(index);
}

export function redo(count = 1) {
  notInTemp('redo');
  absorbOutsideWrites();
  closeAll();
  if (!future.length) return false;
  for (let i = 0; i < count && future.length; i++) {
    const { after, ...e } = future.pop();
    assignState(cloneState(after));
    if (!sameView(e.view, e.viewAfter)) assignView(e.viewAfter);
    past.push(e);
  }
  otherId = null;
  commit();
  notify({ kind: 'redo' });
  return true;
}

const summary = (e) => ({ id: e.id, label: e.label, time: e.time });

export function history() {
  return past.slice().reverse().map(summary);
}

export function redoList() {
  return future.slice().reverse().map(summary);
}

// The state before the undo entry with this id (the stored object: the caller must not write to it), or null when no entry
// of the history has that id. For the toast's section sentence (undo.js); history() and the record event keep their shapes.
export function entryBefore(id) {
  const e = past.find((entry) => entry.id === id);
  return e ? e.before : null;
}

export function clearHistory() {
  notInTemp('clearHistory');
  past = [];
  future = [];
  otherId = null;
  commit();
  notify({ kind: 'clear' });
}

export function stashHistory() {
  notInTemp('stashHistory');
  absorbOutsideWrites();
  closeAll();
  const stash = { past, future };
  past = [];
  future = [];
  otherId = null;
  notify({ kind: 'clear' });
  return stash;
}

export function restoreHistory(stash) {
  notInTemp('restoreHistory');
  absorbOutsideWrites();
  closeAll();
  past = stash ? stash.past : [];
  future = stash ? stash.future : [];
  otherId = null;
  commit();
  notify({ kind: 'restore' });
}

export function onHistoryChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
