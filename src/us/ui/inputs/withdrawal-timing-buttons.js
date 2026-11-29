// Wiring for the withdrawal timing buttons (through the year / start of year / end of year)

import { state } from '../../../shared/core/store.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { render } from '../results/render.js';
import { syncControls } from './sync-controls.js';

  function setWithdrawalTiming(value) {
    state.withdrawalTiming = value;
    syncControls();
    render();
    saveInputs();
  }

  export function wireWithdrawalTimingButtons() {
    document.getElementById('wtMidBtn').addEventListener('click', () => setWithdrawalTiming('mid'));
    document.getElementById('wtStartBtn').addEventListener('click', () => setWithdrawalTiming('start'));
    document.getElementById('wtEndBtn').addEventListener('click', () => setWithdrawalTiming('end'));
  }
