// Wiring for the withdrawal timing buttons (through the year / start of year / end of year)

import { applyEdit } from '../../../shared/core/edits.js';
import { choiceEditLabel } from '../../../shared/ui/inputs/field-edit.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { render } from '../results/render.js';
import { syncControls } from './sync-controls.js';

  function setWithdrawalTiming(value) {
    applyEdit(choiceEditLabel('Withdrawal timing', 'withdrawalTiming', { mid: 'wtMidBtn', start: 'wtStartBtn', end: 'wtEndBtn' }), (s) => {
      s.withdrawalTiming = value;
    });
    syncControls();
    render();
    saveInputs();
  }

  export function wireWithdrawalTimingButtons() {
    document.getElementById('wtMidBtn').addEventListener('click', () => setWithdrawalTiming('mid'));
    document.getElementById('wtStartBtn').addEventListener('click', () => setWithdrawalTiming('start'));
    document.getElementById('wtEndBtn').addEventListener('click', () => setWithdrawalTiming('end'));
  }
