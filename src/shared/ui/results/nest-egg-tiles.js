// The nest-egg tiles and the age a working household reaches the retirement one: painted from the nest eggs of the shown run

import { mode, state } from '../../core/store.js';
import { compact, pct } from '../../core/format/numbers.js';
import { fiMultiple } from '../../core/analysis/decisions.js';
import { fundedPercent, nestEggAge, nestEggs } from '../../core/analysis/nest-egg.js';
import { workingPartners } from '../../core/analysis/moves.js';
import { simulate } from '../../core/projection/simulate.js';
import { NEST_EGG_LEAVES_OUT } from '#country/ui/seam-NEST_EGG_LEAVES_OUT';

  // A nest egg's figure (today's dollars) in the display mode: future dollars are those of the nest egg's own year.
  export function nestEggShown(n, egg) {
    return mode === 'real' ? n : n * Math.pow(1 + pct(state.inflation), egg.year);
  }
  // "$73.2K/yr × 25 + $234K mortgage": how a nest egg is made up, in the display mode's dollars.
  export function nestEggBasis(egg, money = compact) {
    const multiple = Number(fiMultiple(state).toFixed(1));
    return `${money(nestEggShown(egg.ongoing, egg))}/yr × ${multiple}${egg.debt >= 1 ? ` + ${money(nestEggShown(egg.debt, egg))} ${egg.debtKind}` : ''}${Math.abs(egg.insurance) >= 1 ? ` ${egg.insurance < 0 ? '−' : '+'} ${money(nestEggShown(Math.abs(egg.insurance), egg))} ${egg.insurance < 0 ? 'lower health costs' : 'insurance'} before 65` : ''}`;
  }
  // `savings` is today's liquid assets (taxable, retirement accounts, cash; never home equity). The funded percent compares
  // today's dollars with today's dollars in both display modes.
  // The retirement one is a rule of thumb that leaves out what the verdict counts, and its tile says so (owner, 2026-12-28).
  export function renderNestEggTiles(ctx, selected, savings) {
    const eggs = nestEggs(ctx, selected);
    for (const [id, label, egg] of [['fiNumber', 'FI number', eggs.now], ['fireNumber', 'FIRE number', eggs.retirement]]) {
      document.getElementById(id).textContent = compact(nestEggShown(egg.total, egg));
      document.getElementById(`${id}Basis`).textContent = `${label} · ${nestEggBasis(egg)}`;
    }
    document.getElementById('fiNumberFunded').textContent = `You have ${fundedPercent(savings, eggs.now)}% of it today`;
    document.getElementById('fireNumberFunded').textContent = `you have ${fundedPercent(savings, eggs.retirement)}% today`;
    document.getElementById('fireNumberSub').textContent = NEST_EGG_LEAVES_OUT;
    // The age is a run in which everyone works and saves, a partner already retired too, so it says nothing to a household that has stopped.
    const w = workingPartners(state),
      works = w.A || w.B,
      oneStopped = !state.singlePerson && w.A !== w.B;
    document.getElementById('fiRetireAgeTile').hidden = !works;
    const age = works ? nestEggAge(simulate(110, 110).rows, eggs.retirement.total, savings, state) : null;
    document.getElementById('fiRetireAge').textContent = !works ? '' : age !== null ? `Age ${age}` : 'Beyond plan horizon';
    document.getElementById('fiRetireAgeSub').textContent = !works
      ? ''
      : savings >= eggs.retirement.total
        ? 'Your savings already cover it.'
        : age !== null
          ? `If ${oneStopped ? 'you both worked and saved' : 'you keep working and saving'}. Your verdict may allow retiring sooner.`
          : `Not reached by your plan’s life expectancy, even if ${oneStopped ? 'you both worked and saved' : 'you keep working and saving'}. Your verdict may still allow retiring.`;
  }
