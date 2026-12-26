// The same households in RetireGolden's published engine (npm @retiregolden/engine 0.6.0, AGPL-3.0; not part of this repository).
// npm install it in a folder of its own, then: node retiregolden.mjs <that folder>/node_modules [STATE] [out.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const dist = path.resolve(process.argv[2], '@retiregolden/engine/dist'), imp = (f) => import(pathToFileURL(path.join(dist, f)).href);
const { createEmptyPlan, parsePlan } = await imp('model/plan.js'), { simulatePlan } = await imp('projection/simulate.js');
const { combineTaxCalculators, createFederalTaxCalculator } = await imp('tax/federalTax.js'), { createStateTaxCalculator } = await imp('tax/stateTax.js');
const here = path.dirname(fileURLToPath(import.meta.url));
const { common: C, households } = JSON.parse(fs.readFileSync(path.join(here, 'households.json'), 'utf8'));
if (process.env.DIV) C.div = +process.env.DIV;
const NA = { state: 'notApplicable', amount: null };
const state = process.argv[3] || 'TX', out = {};
for (const h of households) {
  const two = h.ages.length === 2, plan = createEmptyPlan({ now: () => new Date('2026-01-01T00:00:00Z') });
  plan.household.filingStatus = two ? 'marriedFilingJointly' : 'single';
  plan.household.state = state;
  plan.household.people = h.ages.map((a, i) => ({ id: 'p' + i, name: 'P' + i, dob: `${2026 - a}-01-15`, sex: 'average', retirementAge: h.retire[i], longevity: { planningAge: h.end[i], source: 'manual' } }));
  Object.assign(plan.assumptions, { inflationPct: C.infl, healthcareExtraInflationPct: 0, defaultReturnPct: C.ret, ssCola: { mode: 'matchInflation' }, ssHaircut: null, recentAnnualMagi: 0 });
  const own = (i) => ({ ownerPersonId: 'p' + i, annualReturnPct: null });
  plan.accounts = [{ type: 'taxable', id: 'tx', name: 'tx', ownerPersonId: null, annualReturnPct: null, balance: h.taxable, costBasis: (h.taxable * h.basisPct) / 100, interestYieldPct: 0, dividendYieldPct: C.div, qualifiedRatio: 1, reinvestDividends: true, annualContribution: 0 }];
  h.ages.forEach((a, i) => {
    plan.accounts.push({ type: 'traditional', id: 'tr' + i, name: 'tr' + i, ...own(i), kind: h.deferral[i] ? 'employer' : 'ira', balance: h.trad[i], annualContribution: h.deferral[i] });
    plan.accounts.push({ type: 'roth', id: 'ro' + i, name: 'ro' + i, ...own(i), kind: 'ira', balance: h.roth[i], contributionBasis: h.roth[i], annualContribution: 0 });
    plan.incomes.push({ type: 'socialSecurity', id: 'ss' + i, personId: 'p' + i, piaMonthly: h.pia[i], earnings: null, claimAge: { years: h.claim[i], months: 0 } });
    if (h.wages[i]) plan.incomes.push({ type: 'wages', id: 'w' + i, personId: 'p' + i, annualGross: h.wages[i], endAge: null, realGrowthPct: 0 });
  });
  if (h.pension) plan.accounts.push({ type: 'pension', id: 'pn', name: 'pn', ...own(0), startAge: h.pensionAge, monthlyAmount: h.pension / 12, colaPct: C.infl, survivorPct: 100 });
  if (h.mortgage) {
    const r = h.mortgage.rate / 1200, n = h.mortgage.years * 12;
    plan.accounts.push({ type: 'debt', id: 'mo', name: 'mo', ...own(0), balance: h.mortgage.bal, interestPct: h.mortgage.rate, monthlyPayment: (h.mortgage.bal * r) / (1 - (1 + r) ** -n) });
  }
  plan.expenses.baseAnnual = h.spend;
  // RetireGolden leaves payroll tax out: it is added as a yearly expense (7.65% of pay, below the wage base here).
  const last = Math.max(...h.retire.map((r, i) => r - h.ages[i]));
  for (let y = 0; y < last; y++) {
    const fica = h.wages.reduce((s, w, i) => s + (h.ages[i] + y < h.retire[i] ? w * 0.0765 : 0), 0);
    if (fica) plan.expenses.oneTimeGoals.push({ id: 'fica' + y, label: 'payroll tax', year: 2026 + y, amount: fica });
  }
  if (two) plan.expenses.survivorSpendingPct = h.survivorPct;
  plan.expenses.healthcare = { pre65MonthlyPremiumPerPerson: h.aca / 12 / h.ages.length, applyAcaCredit: h.aca > 0, medicareExtrasMonthlyPerPerson: 0 };
  // its premium credit needs one contract per year, filled from the premium above
  if (h.aca) plan.expenses.healthcare.acaYears = Array.from({ length: Math.max(...h.ages.map((a) => 65 - a)) }, (_, y) => ({ year: 2026 + y, premiumBasis: 'premiumField', taxExemptInterest: NA, foreignExclusionAddback: NA, assertions: { coverageEligibility: 'supported', form8814: 'notApplicable', specialAllocation: 'notApplicable', marriedFilingSeparatelyException: 'notApplicable', selfEmployedHealthInsuranceDeduction: 'notApplicable', otherMaterialFacts: 'none' } }));
  const parsed = parsePlan(plan);
  if (!parsed.ok) { console.log(h.k, parsed.issues); continue; }
  const r = simulatePlan(parsed.plan, { startYear: 2026, taxCalculator: combineTaxCalculators(createFederalTaxCalculator(), createStateTaxCalculator()) });
  out[h.k] = { dep: r.depletionYear, warnings: r.warnings, rows: r.years.map((y) => { const b = (t) => parsed.plan.accounts.filter((a) => a.type === t).reduce((s, a) => s + (y.balances[a.id] || 0), 0);
    return { year: y.year, age: y.people[0].ageAttained, tax: y.tax + y.penalties + y.expenses.oneTimeGoals, health: y.expenses.healthcare, ss: y.incomes.socialSecurity, pension: y.incomes.pension, wages: y.incomes.wages, rmd: y.rmd, wTrad: y.withdrawals.traditional, wTax: y.withdrawals.taxable, wRoth: y.withdrawals.roth, housing: y.expenses.debtService, spend: y.expenses.baseSpending, taxable: b('taxable'), trad: b('traditional'), roth: b('roth'), cash: y.unassignedCash || 0, total: y.investableTotal, magi: y.magi, short: y.shortfall, pen: y.penalties, contributions: y.contributions, surplus: y.surplusInvested }; }) };
}
fs.writeFileSync(process.argv[4] || 'retiregolden.json', JSON.stringify(out));
for (const [k, o] of Object.entries(out)) console.log(k.padEnd(9), 'runs out', o.dep, 'years', o.rows.length, 'end', Math.round(o.rows.at(-1).total), 'tax 1st', Math.round(o.rows[0].tax), 'health', Math.round(o.rows[0].health));
