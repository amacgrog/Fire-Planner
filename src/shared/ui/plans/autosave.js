// Saves inputs to local storage as they change

import { mode, state } from '../../core/store.js';
import { hasPersonalizedData } from './saved-plan.js';
import { scenarioSnapshot } from './market-scenario-snapshot.js';
import { movePreview } from './move-preview-snapshot.js';
import { storage, storageKey } from './storage.js';

  // Autosaves `state`/`mode` to this browser's localStorage (never sent
  // anywhere — see the README's privacy note) so a reload or a later visit
  // comes back to real numbers instead of the generic example data.
  // Debounced (250ms idle) since saveInputs() is called on nearly every
  // keystroke via the `ids` input listener; `writeStorageNow()` is also
  // flushed unconditionally on `pagehide` so the very last edit before a
  // tab close/reload is never lost to a pending debounce timer.
  // notice: the top bar shows the status only while it says something out of the ordinary (data-notice, CSS).
  function setSaveStatus(text, notice) {
    const el = document.getElementById('saveStatus');
    if (!el) return;
    el.textContent = text;
    el.toggleAttribute('data-notice', notice);
  }
  function writeStorageNow() {
    if (!hasPersonalizedData) return;
    if (!storage) {
      setSaveStatus('Not autosaved — storage unavailable', true);
      return;
    }
    try {
      storage.setItem(storageKey, JSON.stringify({ state: movePreview?.real ?? scenarioSnapshot ?? state, mode }));
      if (movePreview) setSaveStatus('Previewing a change: Keep it to save', true);
      else if (scenarioSnapshot) setSaveStatus('Market scenario on: changes here are not saved', true);
      else setSaveStatus('Plan autosaved in this browser', false);
    } catch {
      setSaveStatus('Not autosaved — storage full or unavailable', true);
    }
  }
  let saveDebounceTimer = null;
  export function saveInputs() {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(writeStorageNow, 250);
  }
  export function wireAutosave() {
    window.addEventListener('pagehide', writeStorageNow);
  }
