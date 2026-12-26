// US Roth IRA income limit: the line under each partner's IRA type saying how much is over the limit, when, and where it goes

import { displayValue } from '../../../shared/core/format/charts.js';
import { money } from '../../../shared/core/format/numbers.js';
import { state } from '../../../shared/core/store.js';

  // One partner's line from the plan's rows, '' when no year's Roth IRA contribution is over the limit. The dollars are the
  // first such year's (in the page's dollar view); the ages are that partner's own.
  function noteFor(rows, p) {
    if (state['iraType' + p] !== 'roth' || (p === 'B' && state.singlePerson)) return '';
    const over = rows.filter((r) => r['rothIraOver' + p] >= 1);
    if (over.length === 0) return '';
    const ageOf = (r) => (p === 'A' ? r.age : r.ageB),
      first = over[0],
      last = over[over.length - 1],
      shown = (n) => money(displayValue(n, first.year, first.factor)),
      amount = shown(first['rothIraOver' + p]),
      when = over.length === 1 ? `at age ${ageOf(first)}` : `in ${over.length} years, ages ${ageOf(first)} to ${ageOf(last)}`,
      head = `Income over the Roth IRA limit ${when}.`,
      firstYear = over.length === 1 ? '' : ' in the first of them';
    if (state['iraBackdoor' + p] !== true)
      return `${head} ${amount}${firstYear} can't go in and stays in your ordinary savings. The box below puts it in through a backdoor Roth.`;
    if (!(first['rothIraVia' + p] > 0)) return `${head} ${amount}${firstYear} stays in your ordinary savings: an IRA paying out under a 72(t) plan can't convert.`;
    const taxed = first['rothIraTaxed' + p];
    return `${head} ${amount}${firstYear} goes in through the backdoor; ` + (taxed >= 1 ? `${shown(taxed)} of it is taxed, because this partner's traditional IRA holds pre-tax money.` : 'none of it is taxed.');
  }
  export function renderRothIraLimitNotes(rows) {
    for (const p of ['A', 'B']) {
      const el = document.getElementById('rothIraLimitNote' + p),
        text = noteFor(rows, p);
      el.textContent = text;
      el.hidden = text === '';
    }
  }
