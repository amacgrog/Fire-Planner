// Wiring for the withdrawal timing buttons (through the year / start of year / end of year)

import { applyEdit } from '../../core/edits.js';
import { choiceEditLabel } from './field-edit.js';
import { saveInputs } from '../plans/autosave.js';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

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
