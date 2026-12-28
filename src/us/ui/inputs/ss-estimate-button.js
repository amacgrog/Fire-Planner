// The rough Social Security estimate's button and its line, under the benefit in the sidebar (and the line in the setup)

import { answerEstimate, estimateFor, isOpenKey } from '../../../shared/core/inputs/setup-record.js';
import { SETUP_ITEMS } from '../../core/inputs/setup-items.js';
import { moneyText } from '../../../shared/core/format/money-text.js';
import { ownName } from '../../../shared/core/format/partner-text.js';
import { state } from '../../../shared/core/store.js';
import { answerBy } from '../../../shared/ui/plans/setup-panel.js';
import { renderBestYears, wireBestYears } from './ss-best-years.js';
import { ssEstimate } from '../../core/inputs/ss-estimate.js';

  const itemOf = (p) => SETUP_ITEMS.find((item) => item.id === 'ss' + p);

  // What the amount in the box rests on, while it is the estimate; why there is no button, while there is none and no amount.
  function lineFor(p) {
    const e = estimateFor(state, itemOf(p)),
      open = isOpenKey(state, 'ssMonthly' + p),
      marked = state.setupRecord?.typical.includes('ssMonthly' + p) === true;
    if (e === null) {
      // Without pay the retirement age is not asked for, so there is nothing to wait for.
      const noPay = !isOpenKey(state, 'income' + p) && !(state['income' + p] > 0);
      if (!open) return marked ? 'A rough estimate made from other pay or ages. Use the amount on your statement.' : '';
      return !noPay && ['income', 'age', 'retireAge'].some((k) => isOpenKey(state, k + p))
        ? 'Once the pay and the ages are in, a button here gives a rough estimate.'
        : 'There is no pay or too little work in the plan to estimate from: use the amount on your statement.';
    }
    if (open) return '';
    const { from, to } = ssEstimate(state, p);
    if (state['ssMonthly' + p] === e.amount && state['ssBenefitBasis' + p] === 'pia')
      return `Assumes work from ${from} to ${to} at about today's pay.`;
    return marked ? 'A rough estimate made from other pay or ages. Press the button to work it out again.' : '';
  }
  // Part of render().
  export function renderSsEstimate() {
    for (const p of ['A', 'B']) {
      const e = estimateFor(state, itemOf(p)),
        // The best years' boxes say it all when they are the only way, or gave the amount.
        text = renderBestYears(p) ? '' : lineFor(p);
      document.getElementById('ssEstimateBtn' + p).hidden = e === null;
      if (e !== null) document.getElementById('ssEstimateBtn' + p).textContent = `Use a rough estimate: ${moneyText(e.amount)}`;
      for (const el of [document.getElementById('ssEstimateNote' + p), document.getElementById('wizardSsEstimateNote' + p)]) {
        if (el.textContent !== text) el.textContent = text;
        el.hidden = text === '';
      }
    }
  }
  export function wireSsEstimate() {
    wireBestYears();
    for (const p of ['A', 'B'])
      document.getElementById('ssEstimateBtn' + p).addEventListener('click', () => answerBy(ownName(`Partner ${p} Social Security: a rough estimate`, state.singlePerson), (s) => answerEstimate(s, 'ss' + p)));
  }
