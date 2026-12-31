// The line under the everyday spending box: what a retired year costs in all, with housing, health and loans

import { retiredCosts } from '../../core/analysis/retired-costs.js';
import { moneyText } from '../../core/format/money-text.js';
import { state } from '../../core/store.js';

  // Always today's dollars, as the boxes are. Empty (not displayed) when the spending is all there is, or no year shows the usual costs.
  export function renderTotalCosts(rows) {
    const el = document.getElementById('spendingTotalNote'),
      costs = retiredCosts(state, rows);
    let text = '';
    if (costs !== null) {
      const { row } = costs,
        parts = [['everyday', 'everyday'], ['home', 'home'], ['health', 'health'], ['loans', 'loans'], ['other', 'other costs']].filter(([key]) => costs[key] > 0).map(([key, name]) => `${moneyText(costs[key])} ${name}`),
        at = state.singlePerson ? `at ${row.age}` : `A ${row.age} / B ${row.ageB}`;
      text = `In all, about ${moneyText(costs.total)} a year once retired (${at}), before tax: ${parts.join(', ')}. In today's dollars.${costs.oneTime ? ' One-time costs come on top.' : ''}`;
    }
    if (el.textContent !== text) el.textContent = text;
  }
