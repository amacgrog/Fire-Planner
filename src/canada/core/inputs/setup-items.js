// The items a new Canada plan's owner must answer, in the setup's order

import { benefitItems, homeItems, householdItems, partnerZero, setupItem, zeroItem } from '../../../shared/core/inputs/setup-common-items.js';

// load-time: builds the table with the pure functions of setup-common-items.js; reads nothing else
// Extra health and dental has no typical amount: no source was found for what a bought plan costs.
export const SETUP_ITEMS = [
  ...householdItems(),
  zeroItem('Savings', 'Non-registered account', 'taxable'),
  zeroItem('Savings', 'Cash', 'cash'),
  ...partnerZero('Savings', 'RRSP', 'rrsp'),
  ...partnerZero('Savings', 'TFSA', 'tfsa'),
  ...partnerZero('Yearly saving', 'Yearly RRSP saving', 'savingRrsp', 'rrspPct'),
  ...partnerZero('Yearly saving', 'Yearly TFSA saving', 'savingTfsa', 'tfsaPct'),
  setupItem('Place', 'Province or territory you live in', 'province'),
  ...homeItems(),
  ...benefitItems('cpp', 'CPP'),
  ...benefitItems('oas', 'OAS'),
  zeroItem('Health', 'Extra health and dental insurance', 'healthcare'),
];
