// The rough public pension estimate's button and its line, under the amount in the sidebar (and the line in the setup): Social Security, CPP

import { SETUP_ITEMS } from '#country/core/seam-SETUP_ITEMS';
import { BENEFIT_ESTIMATE } from '#country/ui/seam-BENEFIT_ESTIMATE';
import { moneyText } from '../../core/format/money-text.js';
import { ownName } from '../../core/format/partner-text.js';
import { answerEstimate, estimateFor, isOpenKey } from '../../core/inputs/setup-record.js';
import { state } from '../../core/store.js';
import { answerBy } from '../plans/setup-panel.js';
import { bestYearsOffered, holdsAnswer, renderBestYears, wireBestYears } from './benefit-best-years.js';

  const itemOf = (p) => SETUP_ITEMS.find((item) => item.id === BENEFIT_ESTIMATE.item + p);

  // What the amount in the box rests on, while it is the estimate; why there is no button, while there is none and no amount.
  function lineFor(p) {
    const e = estimateFor(state, itemOf(p)),
      key = BENEFIT_ESTIMATE.item + 'Monthly' + p,
      open = isOpenKey(state, key),
      marked = state.setupRecord?.typical.includes(key) === true;
    if (e === null) {
      // Without pay the retirement age is not asked for, so there is nothing to wait for.
      const noPay = !isOpenKey(state, 'income' + p) && !(state['income' + p] > 0);
      if (!open) return marked ? `A rough estimate made from other pay or ages. Use ${BENEFIT_ESTIMATE.statement()}.` : BENEFIT_ESTIMATE.typedNote(state, p);
      return !noPay && ['income', 'age', 'retireAge'].some((k) => isOpenKey(state, k + p))
        ? 'Once the pay and the ages are in, a button here gives a rough estimate.'
        : `There is no pay or too little work in the plan to estimate from: use ${BENEFIT_ESTIMATE.statement()}.`;
    }
    if (open) return '';
    const { from, to, after = false } = BENEFIT_ESTIMATE.estimate(state, p);
    if (holdsAnswer(e)) return `Assumes work from ${from} to ${to} at about today's pay${after ? ', then the later pay in the plan' : ''}.${BENEFIT_ESTIMATE.more(state, p, after)}`;
    return marked ? 'A rough estimate made from other answers than the button above uses now.' : BENEFIT_ESTIMATE.typedNote(state, p);
  }
  // Part of render().
  export function renderBenefitEstimate() {
    for (const p of ['A', 'B']) {
      const e = estimateFor(state, itemOf(p)),
        // The best years' boxes say it all when they are the only way, or gave the amount.
        text = renderBestYears(p) ? '' : lineFor(p);
      const btn = document.getElementById(BENEFIT_ESTIMATE.ids + 'Btn' + p);
      btn.hidden = e === null;
      BENEFIT_ESTIMATE.render(p, e !== null || bestYearsOffered(p));
      if (e !== null) btn.textContent = `Use a rough estimate: ${moneyText(e.amount)}`;
      // A note under a typed amount is the sidebar's only: the setup's step is kept short.
      const inSetup = text === BENEFIT_ESTIMATE.typedNote(state, p) ? '' : text;
      for (const [id, now] of [[BENEFIT_ESTIMATE.ids + 'Note' + p, text], [BENEFIT_ESTIMATE.setupNote + p, inSetup]]) {
        const el = document.getElementById(id);
        if (el.textContent !== now) el.textContent = now;
        el.hidden = now === '';
      }
    }
  }
  export function wireBenefitEstimate() {
    wireBestYears();
    for (const p of ['A', 'B'])
      document.getElementById(BENEFIT_ESTIMATE.ids + 'Btn' + p).addEventListener('click', () => answerBy(ownName(`Partner ${p} ${BENEFIT_ESTIMATE.name}: a rough estimate`, state.singlePerson), (s) => answerEstimate(s, BENEFIT_ESTIMATE.item + p)));
  }
