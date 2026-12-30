// Writes the dollars under a box: the employer match, a contribution set as a percent of pay or in dollars, and what a yearly cost is a month

import { LEFT_OUT_ITEMS } from '../../core/inputs/setup-common-items.js';
import { isOpenKey } from '../../core/inputs/setup-record.js';
import { matchText } from '../../core/format/match-text.js';
import { state } from '../../core/store.js';
import { savings, setTheirWay } from '../../core/inputs/saving-kind.js';
import { benefitText, monthlyText, payText, spendingText } from '../../core/format/budget-text.js';
import { savingText } from '../../core/format/saving-text.js';
import { benefitLimits } from '#country/core/seam-benefitLimits';
import { savingNow, yearlyMatch } from '#country/core/seam-yearlySaving';

  const boxesOf = (key) => [document.getElementById(key), document.querySelector(`[data-wizard-mirror="${key}"]`)];
  // Part of render(): the setup's boxes write through the sidebar's, so both follow it.
  export function renderMatchNotes() {
    for (const p of ['A', 'B']) {
      const key = 'match' + p,
        pays = LEFT_OUT_ITEMS.find((item) => item.id === key).applies(state, (k) => isOpenKey(state, k)) && !isOpenKey(state, 'income' + p),
        { text, warn } = pays ? matchText(state[key], yearlyMatch(state, p)) : { text: '', warn: false };
      for (const box of boxesOf(key)) writeNote(box, text, warn);
    }
  }
  // The dollars of a contribution set as a percent of pay or in dollars, with the most allowed; '' while it cannot be known, or for
  // somebody already retired, who pays in nothing.
  export function savingLine(saving) {
    const known = [saving.main, 'income' + saving.partner, 'age' + saving.partner].every((key) => !isOpenKey(state, key));
    const working = isOpenKey(state, 'retireAge' + saving.partner) || state['retireAge' + saving.partner] > state['age' + saving.partner];
    return known && working && setTheirWay(state, saving) ? savingText(savingNow(state, saving.main)) : '';
  }
  // Part of render(), after the match's.
  export function renderSavingNotes() {
    for (const saving of savings()) writeNote(document.getElementById(saving.key), saving.partner === 'B' && state.singlePerson ? '' : savingLine(saving), false);
  }
  const NOTHING = { text: '', warn: false };
  const stillWorks = (p) => isOpenKey(state, 'retireAge' + p) || state['retireAge' + p] > state['age' + p];
  // The household's yearly pay while it is still earned; 0 while no pay is known.
  function payNow() {
    return ['A', 'B'].reduce((sum, p) => {
      if ((p === 'B' && state.singlePerson) || isOpenKey(state, 'income' + p)) return sum;
      return stillWorks(p) ? sum + state['income' + p] : sum;
    }, 0);
  }
  // Part of render(), after them: a yearly cost or pay per month, so that a month's figure in a yearly box shows itself, and a hint for a
  // monthly benefit no program pays.
  export function renderMonthlyNotes() {
    for (const key of ['spending', 'homeInsurance', 'maintenance']) {
      const { text, warn } = isOpenKey(state, key) ? NOTHING : key === 'spending' ? spendingText(state[key], payNow()) : monthlyText(state[key]);
      for (const box of boxesOf(key)) writeNote(box, text, warn);
    }
    const limits = benefitLimits(state);
    for (const p of ['A', 'B']) {
      const asked = (key) => !(p === 'B' && state.singlePerson) && !isOpenKey(state, key),
        write = (key, { text, warn }) => { for (const box of boxesOf(key)) writeNote(box, text, warn); };
      write('income' + p, asked('income' + p) && stillWorks(p) ? payText(state['income' + p]) : NOTHING);
      for (const limit of limits) write(limit.key + p, asked(limit.key + p) ? benefitText(state[limit.key + p], limit) : NOTHING);
    }
  }
  function writeNote(box, text, warn) {
    let note = box.parentNode.querySelector(':scope > .match-amount');
    if (text === '') return note?.remove();
    if (!note) {
      note = document.createElement('small');
      note.className = 'match-amount';
      note.setAttribute('role', 'status');
      box.insertAdjacentElement('afterend', note);
    }
    if (note.textContent !== text) note.textContent = text;
    note.classList.toggle('warn', warn);
  }
