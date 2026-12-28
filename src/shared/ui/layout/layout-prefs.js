// Layout preferences: the open input section, saved outside the plan

import { storage, storageKey } from '../plans/storage.js';

  // One small JSON value per planner under `<storageKey>.layout` ({ v: 1, section, last, cards }; `cards`, the result cards'
  // preferences, is read and written by card-layout.js): which input section is open (null: the panel is closed) and the
  // last one that was open (Ctrl+B and a reload with the panel closed reopen it). A layout choice, not the plan: outside
  // `state`, the undo history, the autosave gate and a scenario export, so it is written on an untouched page and in the example too. The keys are not
  // checked here (category-rail.js, which imports this module, knows them and validates what it reads).
  const LEGACY_COLLAPSED_KEY = 'fireCouplePlanner.sidebarCollapsed.v1';
  let prefs = { v: 1, section: 'profile', last: 'profile' };
  let found = false;
  function layoutKey() {
    return storageKey + '.layout';
  }
  // Reads the saved value once at start-up. A missing, unparseable or non-object value gives the defaults, with no error.
  // With no saved value, a browser whose old sidebar was collapsed (the shared legacy key, which both planners read and
  // neither writes or deletes: the other planner may not have loaded yet) starts with the panel closed.
  export function loadLayoutPrefs() {
    let raw = null;
    try {
      raw = storage?.getItem(layoutKey()) ?? null;
    } catch {}
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          prefs = { ...prefs, ...parsed, v: 1 };
          found = true;
          return;
        }
      } catch {}
    }
    let legacy = null;
    try {
      legacy = storage?.getItem(LEGACY_COLLAPSED_KEY) ?? null;
    } catch {}
    if (legacy === '1') prefs = { ...prefs, section: null };
  }
  // The preferences as loaded or last saved, and whether a saved value was read.
  export function layoutPrefs() {
    return { ...prefs, found };
  }
  // Merges into the stored value (a member this module does not know, such as PR 3's `cards`, is kept) and writes it.
  export function saveLayoutPrefs(patch) {
    prefs = { ...prefs, ...patch, v: 1 };
    found = true;
    try {
      storage?.setItem(layoutKey(), JSON.stringify(prefs));
    } catch {}
  }
