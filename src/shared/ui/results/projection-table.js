// Renders the year-by-year projection table

import { money } from '../../core/format/numbers.js';
import { balanceValue } from '../../core/format/charts.js';
import { balanceValueOf } from '../../core/format/display-value.js';
import { state } from '../../core/store.js';
import { keyTableYears } from '../../core/projection/retirement-row.js';

  export function renderTable(sim) {
    // The year list (keyTableYears): a fractional retirement age shows its first retired row.
    const years = keyTableYears(state, sim.rows.at(-1).year);
    // PR 8: the Other assets column, only in a run with assets (US; Canada's rows never carry the key). Its header is set on every
    // render, so removing the last asset hides it again.
    const withAssets = sim.rows.some((r) => r.otherAssets !== undefined);
    document.querySelector('th[data-col="otherAssets"]').hidden = !withAssets;
    // The locked-in part of the Traditional column (Canada's LIRA and LIF), only in a run that holds any.
    const withLocked = sim.rows.some((r) => r.locked !== undefined);
    document.querySelector('th[data-col="locked"]').hidden = !withLocked;
    // The HSA column, only in a run with an HSA (US).
    const withHsa = sim.rows.some((r) => r.hsaBalance !== undefined);
    document.querySelector('th[data-col="hsa"]').hidden = !withHsa;
    document.getElementById('projectionRows').innerHTML = years
      .map((year) => {
        const r = sim.rows.find((x) => x.year === year);
        if (!r) return '';
        const vals = [
          'taxable',
          'bonds',
          'traditional',
          ...(withLocked ? ['locked'] : []),
          'roth',
          'cash',
          ...(withHsa ? ['hsaBalance'] : []),
          'homeEquity',
          ...(withAssets ? ['otherAssets'] : []),
          'loanBalance',
          'total',
        ]
          .map((k) => `<td>${money(balanceValue(r[k], r))}</td>`)
          .join('');
        let cls =
          r.investable <= 0
            ? 'fail'
            : balanceValueOf('real', state.inflation, r.investable, r) < state.spending * 3
              ? 'warn'
              : '';
        let status = state.singlePerson
          ? r.workingA
            ? 'Working'
            : r.investable <= 0
              ? 'Depleted'
              : 'Retired'
          : r.workingA && r.workingB
            ? 'Both working'
            : r.workingA
              ? 'A working'
              : r.workingB
                ? 'B working'
                : r.investable <= 0
                  ? 'Depleted'
                  : 'Retired';
        return `<tr><td><b>${r.age}</b></td>${state.singlePerson ? '' : `<td><b>${r.ageB}</b></td>`}<td><span class="table-status ${cls}">${status}</span></td>${vals}</tr>`;
      })
      .join('');
  }
