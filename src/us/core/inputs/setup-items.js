// The items a new US plan's owner must answer, in the setup's order

import { benefitItems, homeItems, householdItems, inPlan, partnerZero, setupItem, zeroItem } from '../../../shared/core/inputs/setup-common-items.js';
import { STATE_RULES } from '../tax/state-rules.js';

const under65 = (s, isOpen) => ['A', 'B'].some((p) => inPlan(p, s, isOpen) && (isOpen('age' + p) || s['age' + p] < 65));

// load-time: builds the table with the pure functions of setup-common-items.js; reads nothing else
export const SETUP_ITEMS = [
  ...householdItems(),
  zeroItem('Savings', 'Brokerage', 'taxable'),
  zeroItem('Savings', 'Cash', 'cash'),
  ...partnerZero('Savings', 'Traditional 401(k)', 'trad401k'),
  ...partnerZero('Savings', 'Traditional IRA', 'tradIra'),
  ...partnerZero('Savings', 'Roth 401(k)', 'roth401k'),
  ...partnerZero('Savings', 'Roth IRA', 'rothIra'),
  ...partnerZero('Saving', 'Yearly 401(k) saving', 'saving401k', 'k401Pct', (p) => ({ follow: 'catchupPct' + p })),
  ...partnerZero('Saving', 'Yearly IRA saving', 'savingIra', 'iraPct'),
  setupItem('Place', 'State', 'stateTax', { reads: (code) => Object.hasOwn(STATE_RULES, code) }),
  ...homeItems(),
  ...benefitItems('ss', 'Social Security'),
  zeroItem('Health', 'Health insurance before 65', 'healthcare', { applies: under65, typical: 18000 }),
  zeroItem('Health', 'Medicare costs', 'medicareYearly', { typical: 10000 }),
  zeroItem('Health', 'Medical care you pay yourself', 'medicalCare'),
];
