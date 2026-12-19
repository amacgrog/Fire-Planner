// The dashboard headline tiles and their safe-withdrawal-rate boxes

import { state } from '../../core/store.js';
import { applyEdit, closeEdit } from '../../core/edits.js';
import { saveInputs } from '../plans/autosave.js';
import { flushRender, scheduleRender } from './render-scheduler.js';

  export function wireHeadlineTiles() {
    // Stack the four headline tiles 2x2 as soon as they would get cramped (a
    // width-based check on the tiles' own row, not the window, because the
    // sidebar eats a variable share of the viewport). 860 px: measured, the
    // narrowest row where no figure ("$10.2M", "Runs out at 61") or withdrawal-rate
    // row overflows and the tiles stay short (about 180 px); 1440 px windows get one row.
    (() => {
      const row = document.querySelector('.metrics-primary');
      if (!row || !window.ResizeObserver) return;
      new ResizeObserver(() => row.classList.toggle('two-col', row.getBoundingClientRect().width < 860)).observe(row);
    })();
    // Safe-withdrawal-rate boxes on the FI / retirement-number tiles: two inputs,
    // one state value (state.fiWithdrawalRate), kept in sync by syncControls().
    const swrLabel = (b, a) =>
      b.fiWithdrawalRate === a.fiWithdrawalRate ? 'Withdrawal rate' : `Withdrawal rate: ${b.fiWithdrawalRate}% → ${a.fiWithdrawalRate}%`;
    document.querySelectorAll('.swr-input').forEach((input) => {
      input.addEventListener('input', () => {
        const v = parseFloat(input.value);
        if (!Number.isFinite(v) || v < 0.5 || v > 15) return;
        applyEdit(swrLabel, (s) => {
          s.fiWithdrawalRate = v;
        }, { merge: 'field:fiWithdrawalRate' });
        document.querySelectorAll('.swr-input').forEach((o) => {
          if (o !== input) o.value = String(v);
        });
        scheduleRender(input);
        saveInputs();
      });
      input.addEventListener('change', () => {
        closeEdit('field:fiWithdrawalRate');
        flushRender();
      });
      input.addEventListener('blur', () => {
        closeEdit('field:fiWithdrawalRate');
        input.value = String(state.fiWithdrawalRate);
      });
    });
  }
