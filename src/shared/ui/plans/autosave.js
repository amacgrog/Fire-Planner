// Saves inputs to local storage as they change

import { isTracked } from '../../core/inputs/setup-record.js';
import { mode, state } from '../../core/store.js';
import { exampleVisit } from './example-snapshot.js';
import { scenarioSnapshot } from './market-scenario-snapshot.js';
import { movePreview } from './move-preview-snapshot.js';
import { isUntouched } from './start-plan.js';
import { storage, storageKey } from './storage.js';

  // Autosaves `state`/`mode` to this browser's localStorage (never sent
  // anywhere — see the README's privacy note) so a reload or a later visit
  // comes back to what was entered.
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
  // What this page loaded from storage or last wrote there; null while it has done neither.
  let storedText = null;
  export function assignStoredText(text) {
    storedText = text;
  }
  // Start over: whatever is stored now, by this page or by another tab, is what the person asked to clear.
  export function claimStoredPlan() {
    try {
      storedText = storage?.getItem(storageKey) ?? null;
    } catch {}
  }
  // A plan with nothing entered is never stored. One that was started over takes the stored plan away, but only the one this page
  // itself put or found there: a blank page in a second tab deletes nothing.
  function writeNothing() {
    try {
      if (storedText !== null && storage?.getItem(storageKey) === storedText) storage.removeItem(storageKey);
    } catch {}
    storedText = null;
    if (exampleVisit) setSaveStatus('Example: changes here are not saved', true);
    else if (!storage) setSaveStatus('Not autosaved — storage unavailable', true);
    else setSaveStatus('Changes save in this browser', false);
  }
  function writeStorageNow() {
    const plan = exampleVisit?.real ?? movePreview?.real ?? scenarioSnapshot ?? state;
    if (isUntouched(plan) && (isTracked(plan) || storedText === null)) {
      writeNothing();
      return;
    }
    if (!storage) {
      setSaveStatus('Not autosaved — storage unavailable', true);
      return;
    }
    try {
      const text = JSON.stringify({ state: plan, mode: exampleVisit?.mode ?? mode });
      storage.setItem(storageKey, text);
      storedText = text;
      if (exampleVisit) setSaveStatus('Example: changes here are not saved', true);
      else if (movePreview) setSaveStatus('Previewing a change: Keep it to save', true);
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
