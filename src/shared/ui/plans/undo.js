// The undo toast and its button, driven by the edit module's history events

import { logScale } from '../../core/chart-prefs.js';
import { mode } from '../../core/store.js';
import { onHistoryChange, undoThrough } from '../../core/edits.js';
import { saveInputs } from './autosave.js';
import { setMode } from '../charts/chart-view-mode.js';
import { syncContributionControls } from '../inputs/sync-contribution-controls.js';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  let undoToastId = null; // the id of the entry the toast announced
  let undoToastTimer = null;
  function showUndoToast(id, label) {
    const toast = document.getElementById('undoToast');
    const text = document.getElementById('undoToastText');
    if (!toast || !text) return;
    undoToastId = id;
    text.textContent = `${label}. `;
    toast.hidden = false;
    clearTimeout(undoToastTimer);
    undoToastTimer = setTimeout(() => hideUndoToast(), 10000);
  }
  function hideUndoToast() {
    const toast = document.getElementById('undoToast');
    if (toast) toast.hidden = true;
    clearTimeout(undoToastTimer);
    undoToastId = null;
  }
  // Redraws the page after the edit module put back an earlier state (the toast's Undo; the topbar's menu).
  export function afterRestore() {
    document.getElementById('logScaleToggle').checked = logScale;
    syncControls();
    syncContributionControls();
    setMode(mode);
    render();
    saveInputs();
  }
  // load-time: looks up a static element; reads nothing a statement writes.
  const undoToastBtnEl = document.getElementById('undoToastBtn');
  export function wireUndoButton() {
    // A toasting entry shows the toast; an undo, and a stash or restore of the history (a preview mode), hide it.
    onHistoryChange((ev) => {
      if (ev.kind === 'record' && ev.toast) showUndoToast(ev.id, ev.label);
      else if (ev.kind === 'undo' || ev.kind === 'clear' || ev.kind === 'restore') hideUndoToast();
    });
    if (undoToastBtnEl) {
      undoToastBtnEl.addEventListener('click', () => {
        const id = undoToastId;
        hideUndoToast();
        if (id === null || !undoThrough(id)) return;
        afterRestore();
      });
    }
  }
