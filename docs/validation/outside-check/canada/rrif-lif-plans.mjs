// Whole plans: each year's forced RRIF and LIF payment against the CRA's factor on the balance the year opened with, and a LIF's payments against its
// maximum. Usage: node --conditions=canada rrif-lif-plans.mjs
import fs from 'node:fs';
const R = new URL('../../../../src/', import.meta.url).href, L = (r) => import(R + r);
const Real = Date, PIN = Real.UTC(2027, 5, 15, 12);
globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(PIN); } static now() { return PIN; } };
const { normalizeState } = await L('canada/core/inputs/normalize-state.js'), store = await L('shared/core/store.js'), { simulateFresh } = await L('shared/core/projection/simulate.js'), D = (await L('canada/core/inputs/defaults.js')).defaults;
const T = JSON.parse(fs.readFileSync(new URL('./pensions-printed.json', import.meta.url)));
const min = (age, lif) => (age >= 95 ? 0.2 : age >= 71 ? T.rrif[age] : lif ? 1 / (90 - age) : 0);
const base = { ...D, province: 'on', incomeA: 0, incomeB: 0, ageA: 66, ageB: 66, retireAgeA: 66, retireAgeB: 66, lifeExpectancyA: 97, lifeExpectancyB: 97, spending: 40000, taxable: 200000, hysa: 0, cash: 0, rent: 0, homeValue: 0, mortgageBalance: 0, maintenance: 0, lifestyle: 0, rrspA: 0, rrspB: 0, tfsaA: 300000, tfsaB: 0, cppMonthlyA: 900, cppMonthlyB: 700, withdrawalTiming: 'end', bondYears: 0 };
const cases = {
  'single, RRSP only': { singlePerson: true, rrspA: 500000 },
  'couple, RRSP all A': { singlePerson: false, rrspA: 600000, ageB: 63 },
  'single, federal LIF only': { singlePerson: true, lockedA: 400000, lockedStartAgeA: 66, lockedLawA: 'federal', lockedUnlockPctA: 0, spending: 70000, tfsaA: 100000, taxable: 0 },
  'single, NL LIF only': { singlePerson: true, lockedA: 400000, lockedStartAgeA: 66, lockedLawA: 'nl', lockedUnlockPctA: 0, spending: 70000, tfsaA: 100000, taxable: 0 },
};
for (const [name, c] of Object.entries(cases)) {
  store.assignState(normalizeState({ ...base, ...c }));
  const out = simulateFresh(), rows = out.rows || out, s = store.state, lif = !!c.lockedA;
  let open = lif ? s.lockedA : s.rrspA, first = null, worst = 0, over = 0, years = 0, atMax = 0;
  const last = rows.findIndex((r) => (lif ? r.locked : r.traditional) < 1); // the year the account empties can free a small LIF whole
  rows.forEach((r, i) => {
    const age = s.ageA + i, want = open * min(age, lif), got = lif ? r.lifMinimum || 0 : r.rmd;
    if (got > 0 && first === null) first = age;
    if (open > 1 && !(lif && i === last)) { years++; worst = Math.max(worst, Math.abs(got - want)); }
    if (lif && open > 1) { const most = open * (c.lockedLawA === 'nl' ? (age >= 89 ? 1 : T.nl2027[age]) : age >= 89 ? 1 : T.osfi2027[age] / 100); if (r.lifPaid > Math.max(most, want) + 1) over++; if (Math.abs(r.lifPaid - most) < 2) atMax++; }
    open = lif ? r.locked || 0 : r.traditional;
  });
  console.log(`${name}: ${years} years with a balance, first forced payment at ${first}, largest gap to factor x opening balance $${worst.toFixed(2)}` + (lif ? `, years over the maximum ${over}, at the maximum ${atMax}` : ''));
}
