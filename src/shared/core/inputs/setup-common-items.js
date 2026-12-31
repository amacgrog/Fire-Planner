// The items a new plan's owner must answer that both countries share, and the ones that may be left out

import { loanMissing } from '../income/spending-and-loans.js';

// An item: { id, group, label, partner, keys, applies, counts, none, typical, valid, reads, by, estimate, usualAge, follow, finished, recheck }.
//   partner   'A', 'B' or null
//   keys      the state keys that must all be answered
//   applies   (s, isOpen) => whether the plan uses the item now; isOpen(key) says whether a key is unanswered
//   counts    (s, key) => whether that key has to be answered now (a benefit's start age only with an amount)
//   none      the values "None" writes, or null when None is not offered
//   typical   the typical amount for a couple (one person: half), or null
//   valid     (s) => false when a stored value cannot stand
//   reads     (value, key) => false when a saved value cannot be read as an answer (numbers aside: repairNumbers reports those)
//   by        a second key that answers it too, in use while its `mode` key is `kind` (saving-kind.js), or null
//   estimate  (s) => { amount, set, needs }: a rough amount a button offers, the keys it writes and the answers it rests on, or null when it has none
//   usualAge  { age, why }: the start age a button offers for the benefit, or null
//   follow    a key that takes this item's value until it is answered itself, or null
//   finished  (s) => false while what was entered is not an answer yet (a loan with no amounts), so the question stays open
//   recheck   other state keys whose edit can finish it
const always = () => true;
const PARTNERS = ['A', 'B'];

export function setupItem(group, label, id, more = {}) {
  return { id, group, label, partner: null, keys: [id], applies: always, counts: always, none: null, typical: null, valid: always, reads: always, follow: null, finished: always, recheck: [], by: null, estimate: null, usualAge: null, ...more };
}
export const zeroItem = (group, label, id, more) => setupItem(group, label, id, { none: { [id]: 0 }, ...more });

// Partner B is in the plan once the couple question is answered with a couple (a single person's plan keeps B's values).
export const inPlan = (p, s, isOpen) => p === 'A' || (!isOpen('singlePerson') && !s.singlePerson);
// Whether partner `p` is paid now, or by an income change or a second job (an income stream from work) at any time: what the retirement age and the yearly saving are asked for. Both
// planners work every contribution out from the saver's own main pay, and a job nobody is paid for only stands in for an employer's health
// cover, so without pay the answers change nothing true. An unanswered pay still asks.
export const everPaid = (p, s, isOpen) =>
  isOpen('income' + p) || s['income' + p] > 0 ||
  s.incomeChanges.some((row) => (s.singlePerson ? 'A' : row.owner) === p && !row.unemployed && row.amount > 0) ||
  s.incomeSources.some((row) => (s.singlePerson ? 'A' : row.owner) === p && (row.kind === 'wages' || row.kind === 'self') && row.amount > 0);
const paidPartner = (p, s, isOpen) => inPlan(p, s, isOpen) && everPaid(p, s, isOpen);
// One item per partner: `make(p)` gives the item without its partner's rule, which is `rule(p, s, isOpen)`.
export function perPartner(make, rule = inPlan) {
  return PARTNERS.map((p) => ({ ...make(p), partner: p, applies: (s, isOpen) => rule(p, s, isOpen) }));
}
// A dollar amount or a percent per partner that takes "None": the state key is `key` + the partner.
export const partnerZero = (group, label, id, key = id, more = () => ({}), rule = inPlan) => perPartner((p) => zeroItem(group, label, key + p, { id: id + p, ...more(p) }), rule);
// A yearly saving out of pay, asked of somebody who is paid.
export const payZero = (label, id, key) => partnerZero('Yearly saving', label, id, key, undefined, paidPartner);

// The same for a yearly saving with a second way to say it: "None" goes back to the share of the limit, at 0.
export const saving = (label, id, key, by, more = () => ({})) =>
  partnerZero('Yearly saving', label, id, key, (p) => ({ by: { mode: by.mode + p, kind: by.kind, key: by.key + p }, none: { [key + p]: 0, [by.mode + p]: 'limit' }, ...more(p) }), paidPartner);

export function householdItems() {
  return [
    setupItem('Household', 'One person or a couple', 'household', { keys: ['singlePerson'] }),
    ...perPartner((p) => setupItem('Household', 'Age', 'age' + p)),
    ...perPartner((p) => setupItem('Work', 'Retirement age', 'retireAge' + p), paidPartner),
    ...partnerZero('Work', 'Yearly pay', 'income'),
    setupItem('Spending', 'Yearly spending', 'spending'),
  ];
}

// A saved loan whose amounts cannot be read would load as a loan of $0.
const readableLoan = (row) => row !== null && typeof row === 'object' && ['principal', 'balance', 'rate', 'term'].every((k) => row[k] !== null && Number.isFinite(Number(row[k])));

export function homeItems() {
  const has = (...tenures) => (s, isOpen) => !isOpen('tenure') && tenures.includes(s.tenure);
  const own = has('own'),
    home = has('own', 'rentThenBuy');
  const owes = (s, isOpen) => own(s, isOpen) && s.mortgage > 0;
  return [
    setupItem('Home', 'Own or rent', 'tenure'),
    setupItem('Home', 'Rent', 'rent', { applies: has('rent', 'rentThenBuy') }),
    setupItem('Home', 'Home value', 'homeValue', { applies: home }),
    setupItem('Home', 'Age when you buy', 'buyAge', { applies: has('rentThenBuy') }),
    zeroItem('Home', 'Mortgage still owed', 'mortgage', { applies: own }),
    // With less than what is still owed, the loan would run longer and cheaper than the real one.
    setupItem('Home', 'Original mortgage', 'mortgagePrincipal', { applies: owes, valid: (s) => s.mortgagePrincipal >= s.mortgage }),
    setupItem('Home', 'Mortgage rate', 'mortgageRate', { applies: owes }),
    setupItem('Home', 'Mortgage length', 'mortgageYears', { applies: owes }),
    zeroItem('Home', 'Property tax', 'propertyTax', { applies: home }),
    zeroItem('Home', 'Home insurance', 'homeInsurance', { applies: home }),
    zeroItem('Home', 'Home upkeep', 'maintenance', { applies: home }),
    setupItem('Other loans', 'Other loans', 'loans', { none: { loans: [] }, reads: (rows) => rows.every(readableLoan), finished: (s) => s.loans.every((_, i) => loanMissing(s, i) === null), recheck: ['ageA', 'otherAssets'] }),
  ];
}

// A public benefit: `name` + 'Monthly' and `name` + 'StartAge'. The amount alone does not answer it, and "None" answers only the amount,
// so an amount given later asks for the start age.
export const benefitItems = (name, label, usualAge, estimate = null) =>
  perPartner((p) => {
    const amount = name + 'Monthly' + p,
      age = name + 'StartAge' + p;
    return setupItem('Income later', label, name + p, { keys: [amount, age], counts: (s, key) => key !== age || s[amount] > 0, none: { [amount]: 0 }, usualAge, estimate: estimate && ((s) => estimate(s, p)) });
  });

const worksForWages = (p, s) => s['income' + p] > 0 && s['age' + p] < s['retireAge' + p] && s['incomeKind' + p] !== 'self';

// load-time: builds a table with this file's pure functions; reads nothing else
// Income a plan may leave out: counted as 0 and named beside the verdict until it is added or answered "None".
export const LEFT_OUT_ITEMS = [
  setupItem('Income later', 'Pensions', 'pension', {
    keys: ['pensionCoverage', 'pensionYearlyA', 'pensionYearlyB'],
    none: { pensionCoverage: 'none', pensionYearlyA: 0, pensionYearlyB: 0 },
    reads: (value, key) => key !== 'pensionCoverage' || ['none', 'a', 'b', 'both'].includes(value),
  }),
  ...PARTNERS.map((p) => zeroItem('Yearly saving', 'Employer match', 'match' + p, { partner: p, applies: (s, isOpen) => inPlan(p, s, isOpen) && worksForWages(p, s) })),
];
