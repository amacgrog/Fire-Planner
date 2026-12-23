// The nest-egg tiles and the estimated early retirement age: painted from the nest eggs of the shown run

import { mode, state } from '../../core/store.js';
import { compact, pct } from '../../core/format/numbers.js';
import { displayValueOf } from '../../core/format/display-value.js';
import { fiMultiple } from '../../core/analysis/decisions.js';
import { fundedPercent, nestEggs } from '../../core/analysis/nest-egg.js';
import { simulate } from '../../core/projection/simulate.js';

  // A nest egg's figure (today's dollars) in the display mode: future dollars are those of the nest egg's own year.
  export function nestEggShown(n, egg) {
    return mode === 'real' ? n : n * Math.pow(1 + pct(state.inflation), egg.year);
  }
  // "$73.2K/yr × 25 + $234K mortgage": how a nest egg is made up, in the display mode's dollars.
  export function nestEggBasis(egg, money = compact) {
    const multiple = Number(fiMultiple(state).toFixed(1));
    return `${money(nestEggShown(egg.ongoing, egg))}/yr × ${multiple}${egg.debt >= 1 ? ` + ${money(nestEggShown(egg.debt, egg))} ${egg.debtKind}` : ''}`;
  }
  // `savings` is today's liquid assets (taxable, retirement accounts, cash; never home equity). The funded percent compares
  // today's dollars with today's dollars in both display modes.
  export function renderNestEggTiles(ctx, selected, savings) {
    const eggs = nestEggs(ctx, selected);
    for (const [id, label, egg] of [['fiNumber', 'FI number', eggs.now], ['fireNumber', 'FIRE number', eggs.retirement]]) {
      document.getElementById(id).textContent = compact(nestEggShown(egg.total, egg));
      document.getElementById(`${id}Funded`).textContent = `${fundedPercent(savings, egg)}% funded`;
      document.getElementById(`${id}Basis`).textContent = `${label} · ${nestEggBasis(egg)}`;
    }
    // The nest egg is in today's dollars, so each year's balance is deflated to them before the two are compared.
    const crossing = simulate(110, 110).rows.find((r) => displayValueOf('real', state.inflation, r.investable, r.year, r.cumFactor) >= eggs.retirement.total);
    document.getElementById('fiRetireAge').textContent = crossing
      ? `Age ${crossing.age}`
      : 'Beyond plan horizon';
    document.getElementById('fiRetireAgeSub').textContent = crossing
      ? 'first age liquid assets reach your retirement nest egg, at current savings rate'
      : 'Retirement nest egg not reached by your plan’s life expectancy at this savings rate';
  }
