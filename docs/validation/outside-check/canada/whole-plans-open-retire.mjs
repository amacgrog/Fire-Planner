// The whole plans of whole-plans.json in Open Retire CA (MIT; github.com/open-retire-ca/open-retire-ca.github.io, commit 9115ff7), which is
// cloned elsewhere and none of whose code is here: node whole-plans-open-retire.mjs <its folder> <ours.json> [out.json]
// ours.json gives the yearly meltdown of the plan that has one, fixed in both programs. For Quebec, which it does not have, its
// provincial tax is replaced in memory by quebec-tax.mjs and the federal tax by the same less 16.5%.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { quebecTax, ABATEMENT } from './quebec-tax.mjs';
const [, , DIR, OURS, OUT = 'theirs_ca.json'] = process.argv, here = path.dirname(fileURLToPath(import.meta.url));
const esbuild = createRequire(path.join(here, '../../../../package.json'))('esbuild');

globalThis.quebecPerson = (input, income, context) => {
  const f = context.federal.oasRecovery.threshold / 95323,
    view = (i, s) => ({ age: i.ageAtYearEnd, net: s.netIncome, pension: s.eligiblePensionIncome });
  const me = { ...view(input, income), dividends: income.grossedUpEligibleDividends, hsf: income.netIncome - input.income.oas - income.dividendGrossUp };
  const r = quebecTax(me, input.partner ? view(input.partner.input, input.partner.income) : null, f);
  return r.tax + r.hsf;
};
const PATCHES = { // file: [from, to], each found exactly once
  'tax.ts': [
    ['const provincial = provincialTaxYear(income, provincialCredits, context.provincial, input.ageAtYearEnd);',
      `const provincial = provincialTaxYear(income, provincialCredits, context.provincial, input.ageAtYearEnd);
  if (context.provincial.quebec) { provincial.total = cents(globalThis.quebecPerson(input, income, context)); federal.netFederalTax = cents(federal.netFederalTax * ${1 - ABATEMENT}); federal.total = cents(federal.netFederalTax + federal.oasRecoveryTax); }`],
    ['const primaryNetIncome = personTax(people.primary, context).income.netIncome;\n  const spouseNetIncome = personTax(people.spouse, spouseContext).income.netIncome;',
      `const alone1 = personTax(people.primary, context), alone2 = personTax(people.spouse, spouseContext);
  people = { primary: { ...people.primary, partner: { input: people.spouse, income: alone2.income } }, spouse: { ...people.spouse, partner: { input: people.primary, income: alone1.income } } };
  const primaryNetIncome = alone1.income.netIncome;\n  const spouseNetIncome = alone2.income.netIncome;`]],
};
// FIX=1 mends two things of theirs that favour nobody's rules, to see what is left: a couple's withdrawals are sized on the tax after pension
// splitting (as it is, before it, so too much is drawn), and Saskatchewan's spouse amount starts to fall at 2,038 of income, not at 22,419
if (process.env.FIX) PATCHES['project.ts'] = [['const spendableCash = (calculation: TaxCalculation, measuredWithdrawals: Map<string, number>): number => cents(',
  `const spendableCash = (calculation: TaxCalculation, measuredWithdrawals: Map<string, number>): number => spendable(optimizeSplit(calculation.inputs, calculation, (split) => makeTaxInputs(year, active, prepared, accountStates, contexts, measuredWithdrawals, [], split)).calc, measuredWithdrawals);
    const spendable = (calculation: TaxCalculation, measuredWithdrawals: Map<string, number>): number => cents(`]];
const bundle = path.resolve(path.dirname(OUT), 'open-retire-bundle.mjs');
await esbuild.build({ stdin: { contents: "export { project } from './src/engine/project'; export { loadAllData } from './src/data';", resolveDir: path.resolve(DIR), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error',
  plugins: [{ name: 'quebec', setup: (b) => b.onLoad({ filter: /engine[\\/](tax|project)\.ts$/ }, (a) => {
    let text = fs.readFileSync(a.path, 'utf8');
    for (const [from, to] of PATCHES[path.basename(a.path)] || []) { if (text.split(from).length !== 2) throw new Error('not found once: ' + from); text = text.replace(from, () => to); }
    return { contents: text, loader: 'ts' };
  }) }] });
const { project, loadAllData } = await import(pathToFileURL(bundle).href);
const loaded = loadAllData(), sk = loaded.provincial.SK,
  data = process.env.FIX ? { ...loaded, provincial: { ...loaded.provincial, SK: { ...sk, credits: { ...sk.credits, spouseAmountIncomeThreshold: 2038 } } } } : loaded,
  quebec = { ...data, provincial: { ...data.provincial, ON: { ...data.provincial.ON, quebec: true } } };

const { common: C, households } = JSON.parse(fs.readFileSync(path.join(here, 'whole-plans.json'), 'utf8')), ours = JSON.parse(fs.readFileSync(OURS, 'utf8')), out = {};
const equity = { cash: 0, fixedIncome: 0, canadianEquity: 1, usEquity: 0, internationalEquity: 0, emergingMarkets: 0, other: 0 };
for (const h of households.filter((x) => ours[x.k])) {
  const i = C.infl / 100, r = C.ret / 100, qc = h.prov === 'qc', prov = qc ? 'ON' : h.prov.toUpperCase(), couple = !!h.B, d = h.death;
  const person = (p, id) => ({ id, birthYear: C.year - p.age, province: prov, oasResidencyYears: 40, cppStartAge: p.cppAt, cppAnnualAt65: p.cpp * 12, oasStartAge: p.oasAt, lifJurisdiction: prov,
    deathAge: d && (d.who === 'A') === (id === 'primary') ? d.last : 119,
    ...(p.pension ? { definedBenefitPension: { annualAtStart: p.pension, startAge: p.age, indexationShare: 1, survivorShare: (p.pensionSurvivor || 0) / 100 } } : {}),
    accounts: [{ id: id + '-rrsp', label: 'RRSP', type: 'rrsp', balance: p.rrsp, allocation: equity }, { id: id + '-tfsa', label: 'TFSA', type: 'tfsa', balance: p.tfsa, allocation: equity },
      ...(p.locked ? [{ id: id + '-lira', label: 'LIRA', type: 'lira', balance: p.locked, allocation: equity, lifJurisdiction: (p.law || prov).toUpperCase(), lifConversionAge: p.lifAt }] : []),
      ...(h.nonreg ? [{ id: id + '-non', label: 'Non-registered', type: 'nonRegistered', balance: h.nonreg / (couple ? 2 : 1), acb: h.nonreg / (couple ? 2 : 1) * h.basis / 100, allocation: equity }] : [])] });
  const melts = [];
  if (h.melt) ours[h.k].rows.forEach((x, y) => { for (const [id, key, a0] of [['primary', 'meltA', h.A.age], ['spouse', 'meltB', h.B.age]]) if (x[key] > 0) melts.push({ id: id + y, accountId: id + '-rrsp', fromAge: a0 + y, toAge: a0 + y, annualInTodaysDollars: x[key], inflationIndexed: false }); });
  const plan = { startYear: C.year, primary: person(h.A, 'primary'), ...(couple ? { spouse: person(h.B, 'spouse') } : {}),
    assumptions: { expenseInflation: i, taxIndexation: i, cppIndexation: i, oasIndexation: i, returns: Object.fromEntries(Object.keys(equity).map((k) => [k, r])),
      taxCharacter: Object.fromEntries(Object.keys(equity).map((k) => [k, { interest: 0, eligibleDividends: C.div / C.ret, nonEligibleDividends: 0, foreign: 0, deferredCapitalGains: 1 - C.div / C.ret }])) },
    expenses: { annualInTodaysDollars: h.spend, ...(d ? { spendingOverrides: [{ id: 's', fromAge: d.last + 1, toAge: 119, annualInTodaysDollars: h.spend * d.spendPct / 100 }] } : {}) },
    incomeStreams: [], strategy: { order: ['nonRegistered', 'lif', 'rrif', 'rrsp', 'tfsa'] }, depositOrder: ['tfsa', 'nonRegistered'], withdrawalOverrides: melts, projectToAge: h.to - h.A.age + Math.min(h.A.age, couple ? h.B.age : 999) };
  const res = project(plan, qc ? quebec : data);
  const sum = (y, f) => y.people.reduce((s, p) => s + f(p), 0);
  out[h.k] = { dep: res.depletionYear, estate: res.finalEstateValue, rows: res.years.map((y) => ({ year: y.year, age: y.year - C.year + h.A.age, spend: y.spendingFunded, tax: sum(y, (p) => p.tax.summary.totalTax), claw: sum(y, (p) => p.tax.federal.oasRecoveryTax),
    state: sum(y, (p) => p.cpp + p.oasEntitlement), gis: sum(y, (p) => p.gis), other: 0, pension: sum(y, (p) => p.income.definedBenefitPension), wReg: sum(y, (p) => p.withdrawals.rrsp + p.withdrawals.rrif + p.withdrawals.lif), min: sum(y, (p) => p.rrifMinimum),
    wNon: sum(y, (p) => p.withdrawals.nonRegistered), wTfsa: sum(y, (p) => p.withdrawals.tfsa), lif: sum(y, (p) => p.withdrawals.lif), short: y.expenseTarget - y.spendingFunded,
    reg: sum(y, (p) => p.totalsAtEnd.rrsp + p.totalsAtEnd.rrif + p.totalsAtEnd.lif + p.totalsAtEnd.lira), non: sum(y, (p) => p.totalsAtEnd.nonRegistered), tfsa: sum(y, (p) => p.totalsAtEnd.tfsa), total: y.totalAssetsAtEnd })) };
}
fs.writeFileSync(OUT, JSON.stringify(out));
for (const [k, o] of Object.entries(out)) console.log(k.padEnd(10), 'runs out', o.dep, 'years', o.rows.length, 'end', Math.round(o.rows.at(-1).total), 'first tax', Math.round(o.rows[0].tax));
