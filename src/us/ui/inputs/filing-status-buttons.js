// Wiring for the filing status buttons

import { applyEdit } from '../../../shared/core/edits.js';
import { choiceEditLabel } from '../../../shared/ui/inputs/field-edit.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { render } from '../results/render.js';
import { syncControls } from './sync-controls.js';

  function setFilingStatus(value) {
    applyEdit(choiceEditLabel('Filing status', 'filingStatus', { mfj: 'mfjBtn', single: 'singleBtn' }), (s) => {
      s.filingStatus = value;
    });
    syncControls();
    render();
    saveInputs();
  }
  export function wireFilingStatusButtons() {
    document.getElementById('mfjBtn').addEventListener('click', () => setFilingStatus('mfj'));
    document.getElementById('singleBtn').addEventListener('click', () => setFilingStatus('single'));
  }
