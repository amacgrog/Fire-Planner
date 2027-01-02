// The table under the premium's estimate by state and age: what each year's insurance costs before any subsidy

import { state } from '../../../shared/core/store.js';
import { money } from '../../../shared/core/format/numbers.js';
import { displayValue } from '../../../shared/core/format/charts.js';
import { stateCodeAt } from '../../core/tax/resident-state.js';

  // Part of a full or light render; clear-results.js empties it on an unfinished plan. The ages are those of the partners in the plan; the
  // amount covers only the ones under 65 without an employer's plan (row.premiumFull).
  export function renderPremiumByAge(rows) {
    const table = document.getElementById('premiumByAge'),
      priced = state.healthcareMode === 'state' ? rows.filter((r) => r.premiumFull > 0) : [],
      moves = new Set(priced.map((r) => stateCodeAt(state, r.year))).size > 1;
    document.getElementById('premiumByAgeNone').hidden = priced.length > 0;
    table.innerHTML = priced.length === 0 ? '' :
      `<thead><tr><th scope="col">${state.singlePerson ? 'Age' : 'Ages, A / B'}</th>${moves ? '<th scope="col">State</th>' : ''}<th scope="col">Before subsidy</th></tr></thead><tbody>${priced
        .map((r) => `<tr><td>${state.singlePerson ? r.age : `${r.age} / ${r.ageB}`}</td>${moves ? `<td>${stateCodeAt(state, r.year).toUpperCase()}</td>` : ''}<td>${money(displayValue(r.premiumFull, r.year, r.cumFactor))}</td></tr>`)
        .join('')}</tbody>`;
  }
