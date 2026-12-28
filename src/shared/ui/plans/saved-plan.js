// Loading the plan saved in this browser

import { assignMode } from '../../core/store.js';
import { checkStateWrites, swapState } from '../../core/edits.js';
import { assignStoredText } from './autosave.js';
import { showPlanNote } from './plan-note.js';
import { legacyStorageKey, storage, storageKey } from './storage.js';
import { normalizeState } from '#country/ui/seam-normalizeState';

  // Whether a saved plan was found in this browser at start-up.
  export let hadSavedState = false;
  // What the saved plan held that could not be read (normalizeState's `problems`), said once the page is wired (wireSavedPlanNote).
  const bootProblems = [];
  // Something is stored that is no plan at all: it stays as it is until the person enters something (autosave.js writes no blank plan).
  let unreadable = false;

  export function loadSavedState() {
    let text = null;
    try {
      storage?.removeItem(legacyStorageKey);
      text = storage?.getItem(storageKey) ?? null;
      const saved = JSON.parse(text || 'null');
      if (saved?.state) {
        const loaded = normalizeState(saved.state, { save: true, plan: 'boot', problems: bootProblems });
        // A hand-edited or old save never opens in a market scenario.
        delete loaded.marketScenario;
        swapState(loaded);
        hadSavedState = true;
        assignStoredText(text);
      }
      if (['real', 'nominal'].includes(saved?.mode)) assignMode(saved.mode);
    } catch {}
    unreadable = !!text && !hadSavedState;
    // Sets the baseline at load on the no-saved-plan path too (after a swapState it finds nothing).
    checkStateWrites();
  }
  export function wireSavedPlanNote() {
    if (unreadable) showPlanNote('The plan saved in this browser could not be read. It stays there until you enter something here.');
    else if (bootProblems.length) showPlanNote('Part of the plan saved in this browser could not be read.', { problems: bootProblems });
  }
