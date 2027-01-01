// The items a new Canada plan's owner must answer, in the setup's order

import { benefitItems, homeItems, householdItems, partnerZero, payZero, saving, setupItem, zeroItem } from '../../../shared/core/inputs/setup-common-items.js';
import { cppEstimateAnswer } from './cpp-estimate.js';

// load-time: builds the table with the pure functions of setup-common-items.js; reads nothing else
// Extra health and dental has no typical amount: no source was found for what a bought plan costs.
export const SETUP_ITEMS = [
  ...householdItems(),
  zeroItem('Savings', 'Non-registered account', 'taxable'),
  zeroItem('Savings', 'Cash', 'cash'),
  ...partnerZero('Savings', 'RRSP', 'rrsp'),
  ...partnerZero('Savings', 'TFSA', 'tfsa'),
  ...saving('Yearly RRSP saving', 'savingRrsp', 'rrspPct', { mode: 'rrspMode', kind: 'pay', key: 'rrspPayPct' }),
  ...payZero('Yearly TFSA saving', 'savingTfsa', 'tfsaPct'),
  setupItem('Place', 'Province you live in', 'province'),
  ...homeItems(),
  ...benefitItems('cpp', 'CPP', { age: 65, why: 'the standard age' }, cppEstimateAnswer),
  ...benefitItems('oas', 'OAS', { age: 65, why: 'the earliest age' }),
  zeroItem('Health', 'Extra health and dental insurance', 'healthcare'),
];
