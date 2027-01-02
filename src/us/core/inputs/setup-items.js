// The items a new US plan's owner must answer, in the setup's order

import { benefitItems, homeItems, householdItems, inPlan, partnerZero, saving, setupItem, zeroItem } from '../../../shared/core/inputs/setup-common-items.js';
import { ssEstimateAnswer } from './ss-estimate.js';
import { STATE_RULES } from '../tax/state-rules.js';

const under65 = (s, isOpen) => ['A', 'B'].some((p) => inPlan(p, s, isOpen) && (isOpen('age' + p) || s['age' + p] < 65));

// load-time: builds the table with the pure functions of setup-common-items.js; reads nothing else
// Typical amounts, for a couple (one person: half). Insurance before 65: the 2026 national average benchmark silver premium of a
// 60-year-old before any subsidy, $15,914 a person (KFF). Medicare: Part B, an average Part D plan and Medigap Plan G, $5,172 a person
// (CMS, KFF). Sources: docs/help/sources.json. They are not `defaults`, which stay the example's.
export const SETUP_ITEMS = [
  ...householdItems(),
  zeroItem('Savings', 'Brokerage', 'taxable'),
  zeroItem('Savings', 'Cash', 'cash'),
  ...partnerZero('Savings', 'Traditional 401(k)', 'trad401k'),
  ...partnerZero('Savings', 'Traditional IRA', 'tradIra'),
  ...partnerZero('Savings', 'Roth 401(k)', 'roth401k'),
  ...partnerZero('Savings', 'Roth IRA', 'rothIra'),
  ...saving('Yearly 401(k) saving', 'saving401k', 'k401Pct', { mode: 'k401Mode', kind: 'pay', key: 'k401PayPct' }, (p) => ({ follow: 'catchupPct' + p })),
  ...saving('Yearly IRA saving', 'savingIra', 'iraPct', { mode: 'iraMode', kind: 'dollars', key: 'iraYearly' }),
  setupItem('Place', 'State you live in', 'stateTax', { reads: (code) => Object.hasOwn(STATE_RULES, code) }),
  ...homeItems(),
  ...benefitItems('ss', 'Social Security', { age: 67, why: 'full retirement age' }, ssEstimateAnswer),
  zeroItem('Health', 'Health insurance before 65', 'healthcare', { applies: (s, isOpen) => s.healthcareMode !== 'state' && under65(s, isOpen), typical: 32000 }),
  zeroItem('Health', 'Medicare costs', 'medicareYearly', { typical: 10000 }),
  zeroItem('Health', 'Medical care you pay yourself', 'medicalCare'),
];
