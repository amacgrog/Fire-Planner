// The table under the premium's estimate by state and age: what each year's insurance costs, before and after the subsidy

import { mode, state } from '../../../shared/core/store.js';
import { money } from '../../../shared/core/format/numbers.js';
import { displayValue } from '../../../shared/core/format/charts.js';
import { stateCodeAt } from '../../core/tax/resident-state.js';
import { ageFactor } from '../../core/healthcare/premium-by-age.js';
import { STATE_RULES } from '../../core/tax/state-rules.js';
import { US_2026, US_2027 } from '../../core/tax/year-tables.js';

  // The ages of a row, without a partner who has died by then.
  function agesOf(r) {
    if (state.singlePerson) return `${r.age}`;
    const dead = state.survivorEnabled ? state.survivorPartner : '',
      gone = dead !== '' && (dead === 'A' ? r.age : r.ageB) >= state.survivorDeathAge;
    return `${gone && dead === 'A' ? '–' : r.age} / ${gone && dead === 'B' ? '–' : r.ageB}`;
  }
  // Part of a full or light render; clear-results.js empties it on an unfinished plan. The amounts are for a whole year and cover only the
  // partners under 65 without an employer's plan (row.premiumFull, row.premiumPaid).
  export function renderPremiumByAge(rows) {
    const table = document.getElementById('premiumByAge'),
      priced = state.healthcareMode === 'state' ? rows.filter((r) => r.premiumFull > 0) : [],
      moves = new Set(priced.map((r) => stateCodeAt(state, r.year))).size > 1,
      subsidy = state.acaEnabled,
      cell = (n, r) => `<td>${money(displayValue(n, r.year, r.cumFactor))}</td>`;
    const none = document.getElementById('premiumByAgeNone');
    none.hidden = priced.length > 0;
    none.textContent = 'Nobody in this plan needs insurance of their own before 65.';
    const note = document.getElementById('premiumByAgeNote');
    note.hidden = priced.length === 0;
    table.innerHTML = '';
    if (priced.length === 0) return;
    // The state of the first year shown; a plan that moves between states with and without prices by age says "besides age".
    const code = stateCodeAt(state, priced[0].year),
      name = STATE_RULES[code]?.name,
      flat = !moves && ageFactor(code, 64) === 1,
      prices = priced[0].cumFactor === undefined ? `your inflation (${state.inflation}% a year)` : "the market scenario's inflation",
      grows = mode === 'real' ? `your extra healthcare growth (${state.medicalInflation}% a year above inflation)` : `${prices} and extra healthcare growth (${state.medicalInflation}%)`;
    note.textContent = `A full year, in ${mode === 'real' ? "today's" : 'future'} dollars. ${flat ? `${name} charges every adult the same, so it only grows` : 'Besides age, it grows'} with ${grows}.${name === undefined ? '' : ` Real prices can jump more: ${name}'s average at 40 went from ${money(US_2026.premium40[code])} a month in 2026 to ${money(US_2027.premium40[code])} in 2027.`}`;
    table.innerHTML =
      `<thead><tr><th scope="col">${state.singlePerson ? 'Age' : 'Ages, A / B'}</th>${moves ? '<th scope="col">State</th>' : ''}<th scope="col">Before subsidy</th>${subsidy ? '<th scope="col">You pay</th>' : ''}</tr></thead><tbody>${priced
        .map((r) => `<tr><td>${agesOf(r)}</td>${moves ? `<td>${stateCodeAt(state, r.year).toUpperCase()}</td>` : ''}${cell(r.premiumFull, r)}${subsidy ? cell(r.premiumPaid, r) : ''}</tr>`)
        .join('')}</tbody>`;
  }
