// Canada's income and life events (parity roadmap PR 1): the CPP and OAS start-age factors, income changes and EI, a stream's owner
// and kind, taxable one-time income, and other assets. Expected values are hand-computed literals or a comparison of two runs in one
// process: a feature that means the same as an older input must give the very same rows.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 98;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [] };
// No growth, no inflation, no contributions, no gain in the non-registered account: a year's cash is what the inputs say it is.
const FLAT = {
  ...LISTS0, singlePerson: true, ageA: 50, retireAgeA: 60, lifeExpectancyA: 90, inflation: 0, incomeGrowth: 0, returnRate: 0, bondReturn: 0,
  hysaRate: 0, dividendYield: 0, bondYears: 0, tenure: 'rent', rent: 1500, homeValue: 0, spending: 50000, healthcare: 0, incomeA: 80000, taxable: 900000, taxableBasis: 900000, traditional: 300000,
  roth: 50000, cash: 0, cashReserve: 0, rrspPctA: 0, tfsaPctA: 0, fhsaPctA: 0, matchA: 0, healthPremiumA: 0, cppMonthlyA: 900,
  cppStartAgeA: 65, oasMonthlyA: 700, oasStartAgeA: 65,
};
// All of it in the TFSA: a draw is never income, so two plans with the same income have the same tax.
const TFSA = { ...FLAT, taxable: 0, taxableBasis: 0, traditional: 0, roth: 1500000 };
const COUPLE = {
  ...FLAT, singlePerson: false, ageB: 50, retireAgeB: 60, lifeExpectancyB: 90, incomeB: 0, rrspPctB: 0, tfsaPctB: 0, fhsaPctB: 0,
  matchB: 0, healthPremiumB: 0, cppMonthlyB: 0, oasMonthlyB: 700, cppStartAgeB: 65, oasStartAgeB: 65,
};
const cents = (a, b) => Math.abs(a - b) <= 0.01;
// The planned rows of each patch, every run in a world of its own.
async function rowsOf(patch) {
  const w = await world();
  await w.setState(patch);
  return (await engine(w)).simulate().rows;
}
const at = (rows, age) => rows.find((r) => r.age === age);

it('the start-age factors: CPP 0.6% a month before 65 and 0.7% after, OAS 0.6% after, both to 70', async () => {
  const w = await world();
  const { cppStartFactor, oasStartFactor } = await w.load('canada/core/income/cpp-oas.js');
  for (const [age, f] of [[60, 0.64], [62, 0.784], [64, 0.928], [65, 1], [66, 1.084], [68, 1.252], [70, 1.42], [55, 0.64], [75, 1.42]]) c.expect(cppStartFactor(age), 'CPP ' + age).toBe(f);
  for (const [age, f] of [[60, 1], [65, 1], [66, 1.072], [67, 1.144], [70, 1.36], [72, 1.36]]) c.expect(oasStartFactor(age), 'OAS ' + age).toBe(f);
});

it('an amount at 65 is moved to the start age; the default takes the amount as entered', async () => {
  const early = { ...FLAT, cppMonthlyA: 1000, cppStartAgeA: 60, oasMonthlyA: 500, oasStartAgeA: 70 };
  const at65 = await rowsOf({ ...early, cppBenefitBasisA: 'at65', oasBenefitBasisA: 'at65' });
  const plain = await rowsOf({ ...early, cppMonthlyA: 640, oasMonthlyA: 680 });
  for (const k of ['ss', 'tax', 'benefits', 'total']) c.expect(at65.every((r, i) => cents(r[k], plain[i][k])), k).toBe(true);
  c.expect(at(at65, 62).ss).toBe(7680);
  c.expect(at(await rowsOf(early), 62).ss).toBe(12000);
});

it('normalization: the new keys, their defaults and junk', async () => {
  const w = await world();
  const d = await w.setState({ incomeSources: [{ amount: 1, startAge: 50, endAge: 51 }], oneTimeIncome: [{ age: 55, amount: 10 }] });
  for (const k of ['cppBenefitBasisA', 'cppBenefitBasisB', 'oasBenefitBasisA', 'oasBenefitBasisB']) c.expect(d[k], k).toBe('atClaim');
  c.expect(d.incomeChanges).toStrictEqual([]);
  c.expect(d.otherAssets).toStrictEqual([]);
  c.expect([d.incomeSources[0].owner, d.incomeSources[0].kind]).toStrictEqual(['A', 'other']);
  c.expect([d.oneTimeIncome[0].kind, d.oneTimeIncome[0].owner, d.oneTimeIncome[0].gainPct]).toStrictEqual(['free', 'A', 100]);
  const j = await w.setState({
    cppBenefitBasisA: 'pia', oasBenefitBasisB: 7, incomeChanges: 'x', otherAssets: { a: 1 },
    incomeSources: [null, { amount: 1, startAge: 50, endAge: 51, owner: 'C', kind: 'junk' }, { amount: 2, startAge: 50, endAge: 51, owner: 'B', kind: 'wages' }],
    oneTimeIncome: [{ age: 55, amount: 10, kind: 'inheritedTrad', owner: 'B', gainPct: 140 }, { age: 56, amount: 10, kind: 'gain', gainPct: '' }],
  });
  c.expect([j.cppBenefitBasisA, j.oasBenefitBasisB]).toStrictEqual(['atClaim', 'atClaim']);
  c.expect([j.incomeChanges, j.otherAssets]).toStrictEqual([[], []]);
  c.expect(j.incomeSources.map((r) => r.owner + ':' + r.kind)).toStrictEqual(['A:other', 'B:wages']);
  c.expect(j.oneTimeIncome.map((r) => r.kind + ':' + r.owner + ':' + r.gainPct)).toStrictEqual(['free:B:100', 'gain:A:100']);
  c.expect((await w.setState({ cppBenefitBasisB: 'at65' })).cppBenefitBasisB).toBe('at65');
});

it('an income change over the whole career is the same plan as that pay', async () => {
  const chg = await rowsOf({ ...FLAT, incomeA: 120000, incomeChanges: [{ amount: 80000, startAge: 50, endAge: 120 }] });
  c.expect(chg).toStrictEqual(await rowsOf(FLAT));
});

it('an income change pays its ages only, and Unemployed pays EI that is taxed and carries no payroll items', async () => {
  const rows = await rowsOf({ ...FLAT, incomeChanges: [{ unemployed: true, amount: 80000, benefitWeekly: 600, weeks: 40, startAge: 53, endAge: 54 }] });
  const base = await rowsOf(FLAT);
  c.expect(at(rows, 52).tax).toBe(at(base, 52).tax);
  c.expect(at(rows, 53).unemploymentBenefit).toBe(24000);
  c.expect(at(rows, 53).unemploymentBenefitA).toBe(24000);
  c.expect('unemploymentBenefit' in at(rows, 54)).toBe(false);
  c.expect(at(rows, 53).wages).toBe(24000);
  c.expect(at(rows, 54).wages).toBe(0);
  c.expect(at(rows, 55).wages).toBe(at(base, 55).wages);
  // The same year with the EI amount as a taxable stream and no pay at all is taxed the same.
  const asStream = await rowsOf({ ...FLAT, incomeChanges: [{ amount: 0, startAge: 53, endAge: 54 }], incomeSources: [{ amount: 24000, startAge: 53, endAge: 53 }] });
  c.expect(at(rows, 53).tax).toBe(at(asStream, 53).tax);
  c.expect(at(rows, 53).tax > 0).toBe(true);
});

it('a stream from work is wages: the same plan as that much more pay', async () => {
  const split = await rowsOf({ ...FLAT, incomeA: 50000, incomeSources: [{ amount: 30000, startAge: 50, endAge: 59, kind: 'wages' }] });
  const pay = await rowsOf(FLAT);
  c.expect(split.map((r) => r.tax)).toStrictEqual(pay.map((r) => r.tax));
  c.expect(split.map((r) => r.total)).toStrictEqual(pay.map((r) => r.total));
  const other = await rowsOf({ ...FLAT, incomeA: 50000, incomeSources: [{ amount: 30000, startAge: 50, endAge: 59 }] });
  c.expect(at(other, 50).tax < at(split, 50).tax, 'no CPP or EI premiums on other income').toBe(true);
});

it("a stream is taxed on its owner's return, and the owners mirror each other", async () => {
  const s = (owner) => ({ incomeSources: [{ amount: 40000, startAge: 50, endAge: 59, owner }] });
  const onA = await rowsOf({ ...COUPLE, ...s('A') });
  const onB = await rowsOf({ ...COUPLE, ...s('B') });
  c.expect(at(onB, 50).tax < at(onA, 50).tax, "B has no other income: B's brackets").toBe(true);
  const mirror = await rowsOf({ ...COUPLE, incomeA: 0, incomeB: 80000, cppMonthlyA: 0, cppMonthlyB: 900, ...s('A') });
  c.expect(cents(at(mirror, 50).tax, at(onB, 50).tax)).toBe(true);
});

it("a stream runs on its owner's age; wages stop at the owner's death and other income goes on", async () => {
  const rows = await rowsOf({ ...COUPLE, ageB: 47, incomeSources: [{ amount: 10000, startAge: 50, endAge: 50, owner: 'B' }] });
  const none = await rowsOf({ ...COUPLE, ageB: 47 });
  c.expect(rows.filter((r, i) => r.wages !== none[i].wages).map((r) => r.ageB)).toStrictEqual([50]);
  const death = { ...COUPLE, retireAgeA: 50, retireAgeB: 50, survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 55 };
  const w = await rowsOf({ ...death, incomeSources: [{ amount: 10000, startAge: 50, endAge: 60, owner: 'B', kind: 'wages' }] });
  const o = await rowsOf({ ...death, incomeSources: [{ amount: 10000, startAge: 50, endAge: 60, owner: 'B', kind: 'other' }] });
  c.expect([at(w, 54).wages, at(w, 55).wages]).toStrictEqual([10000, 0]);
  c.expect([at(o, 54).wages, at(o, 55).wages, at(o, 60).wages]).toStrictEqual([10000, 10000, 10000]);
});

it('one-time income: tax-free, pay, ordinary, and half of a gain', async () => {
  const lump = (o) => ({ oneTimeIncome: [{ age: 62, amount: 60000, flat: true, ...o }] });
  const R = TFSA;
  const none = at(await rowsOf(R), 62);
  const free = at(await rowsOf({ ...R, ...lump({ kind: 'free' }) }), 62);
  const ord = at(await rowsOf({ ...R, ...lump({ kind: 'ordinary' }) }), 62);
  const stream = at(await rowsOf({ ...R, incomeSources: [{ amount: 60000, startAge: 62, endAge: 62 }] }), 62);
  const gain = at(await rowsOf({ ...R, oneTimeIncome: [{ age: 62, amount: 120000, flat: true, kind: 'gain', gainPct: 50 }] }), 62);
  c.expect(free.tax).toBe(none.tax);
  c.expect(free.oneTimeCash).toBe(60000);
  c.expect('lumpTaxable' in free).toBe(false);
  c.expect(ord.lumpTaxable).toBe(60000);
  c.expect(ord.tax).toBe(stream.tax);
  c.expect(ord.wages).toBe(stream.wages);
  // Half of 120,000 is gain: 60,000 of gain, 30,000 of income.
  c.expect(gain.lumpGain).toBe(60000);
  const half = at(await rowsOf({ ...R, oneTimeIncome: [{ age: 62, amount: 30000, flat: true, kind: 'ordinary' }, { age: 62, amount: 90000, flat: true }] }), 62);
  c.expect(cents(gain.tax, half.tax)).toBe(true);
  c.expect(cents(gain.total, half.total)).toBe(true);
  const work = at(await rowsOf({ ...TFSA, oneTimeIncome: [{ age: 52, amount: 5000, flat: true, kind: 'wages' }], incomeA: 40000 }), 52);
  const paid = at(await rowsOf({ ...TFSA, incomeA: 45000 }), 52);
  c.expect(cents(work.tax, paid.tax), 'a bonus is taxed as pay, premiums included').toBe(true);
});

it('a cottage: its value, its cost to keep, half its gain taxed on a sale, and the gain at death', async () => {
  const asset = { name: 'Cottage', type: 'property', owned: true, price: 400000, paid: 250000, growth: 0, carry: 6000, sell: 65 };
  const none = await rowsOf(TFSA);
  const rows = await rowsOf({ ...TFSA, otherAssets: [asset] });
  c.expect(at(rows, 50).otherAssets).toBe(400000);
  c.expect(at(rows, 50).assetCarry).toBe(6000);
  c.expect(cents(at(rows, 50).total - at(none, 50).total, 394000)).toBe(true);
  const sale = at(rows, 65);
  c.expect([sale.assetSale, sale.assetGain, sale.otherAssets]).toStrictEqual([400000, 150000, 0]);
  // The same cash and tax as a one-time gain of 150,000 on 400,000 (plus the years' costs to keep it).
  const keepCost = { extraExpenses: [{ amount: 6000, startAge: 50, endAge: 64, flat: false }] };
  const asLump = await rowsOf({ ...TFSA, ...keepCost, oneTimeIncome: [{ age: 65, amount: 400000, flat: true, kind: 'gain', gainPct: 37.5 }] });
  c.expect(cents(sale.tax, at(asLump, 65).tax)).toBe(true);
  // Kept to the end: the estate owes tax on half the gain and is larger by the cottage less that tax and the fees.
  const w = await world();
  await w.setState({ ...TFSA, otherAssets: [{ ...asset, sell: 'keep' }] });
  const sim = (await engine(w)).simulate();
  c.expect([sim.estate.otherAssets, sim.estate.assetGains]).toStrictEqual([400000, 150000]);
});

it('a couple: a jointly owned asset splits its gain, and a death does not step up its cost', async () => {
  const a = { type: 'property', owned: true, price: 300000, paid: 100000, growth: 0, sell: 60, owner: 'joint' };
  const alive = await rowsOf({ ...COUPLE, otherAssets: [a] });
  const oneOwner = await rowsOf({ ...COUPLE, otherAssets: [{ ...a, owner: 'A' }] });
  c.expect(at(alive, 60).assetGain).toBe(200000);
  c.expect(at(alive, 60).tax < at(oneOwner, 60).tax, 'two returns, lower brackets').toBe(true);
  const dead = await rowsOf({ ...COUPLE, otherAssets: [a], survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 55 });
  c.expect(at(dead, 60).assetGain).toBe(200000);
  const deadB = await rowsOf({ ...COUPLE, cppMonthlyA: 0, incomeA: 0, otherAssets: [a], survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 55 });
  const deadA = await rowsOf({ ...COUPLE, cppMonthlyA: 0, incomeA: 0, otherAssets: [a], survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 55 });
  c.expect(cents(at(deadA, 60).tax, at(deadB, 60).tax), 'the survivor is the same either way').toBe(true);
});

it('every kind in one plan: historical and Monte Carlo runs finish with finite rows', async () => {
  const w = await world();
  await w.setState({ ...COUPLE, inflation: 2.5, returnRate: 6, withdrawalTiming: 'mid', incomeChanges: [{ unemployed: true, benefitWeekly: 700, weeks: 45, startAge: 52, endAge: 53, startMonth: 9, owner: 'A' }], incomeSources: [{ amount: 12000, startAge: 55, endAge: 70, owner: 'B', kind: 'wages' }], oneTimeIncome: [{ age: 58, amount: 50000, kind: 'gain', gainPct: 60, owner: 'B' }], otherAssets: [{ type: 'property', buyAge: 53, price: 200000, sell: 68, carry: 3000 }, { type: 'vehicle', owned: true, price: 30000 }] });
  const e = await engine(w);
  const { HIST } = await w.load('shared/core/projection/historical-data.js');
  const h = e.simulateHistoricalRaw((y) => HIST[38 + y]);
  c.expect(h.rows.every((r) => Object.values(r).every((v) => typeof v !== 'number' || Number.isFinite(v)))).toBe(true);
  const mc = e.monteCarloSummary(50);
  c.expect(mc.successRate >= 0 && mc.successRate <= 1).toBe(true);
});

it('CPP stops at 70, EI does not; Quebec keeps the QPP', async () => {
  const w = await world();
  const tx = await w.load('canada/core/tax/tax.js');
  await w.setState({ province: 'on' });
  const cash = async (age) => tx.payrollItems(await w.ctx(), 30000, 0, age).cash;
  // (30,000 - 3,500) x 5.95% = 1,576.75
  c.expect(cents(await cash(69) - await cash(70), 1576.75)).toBe(true);
  c.expect(await cash(70) > 0, 'EI').toBe(true);
  c.expect(await cash(69)).toBe(await cash(0));
  await w.setState({ province: 'qc' });
  c.expect(await cash(71)).toBe(await cash(60));
  // In a plan: a job at 71 is taxed less than the same job would be with CPP on it.
  const rows = await rowsOf({ ...TFSA, ageA: 68, retireAgeA: 68, incomeSources: [{ amount: 30000, startAge: 69, endAge: 70, kind: 'wages' }] });
  c.expect(at(rows, 69).tax > at(rows, 70).tax).toBe(true);
});

it('EI: at most 45 weeks, the rest next year, none after retirement, and the workplace health plan ends', async () => {
  const chg = (o) => ({ incomeChanges: [{ unemployed: true, benefitWeekly: 520, weeks: 45, startAge: 53, endAge: 55, ...o }] });
  const w = await world();
  c.expect((await w.setState(chg({ weeks: 90 }))).incomeChanges[0].weeks).toBe(45);
  // From October: 13 weeks this year (6,760) and 32 the next (16,640).
  const spill = await rowsOf({ ...FLAT, ...chg({ startMonth: 10 }) });
  c.expect(cents(at(spill, 53).unemploymentBenefit, 6760)).toBe(true);
  c.expect(cents(at(spill, 54).unemploymentBenefit, 16640)).toBe(true);
  const retired = await rowsOf({ ...FLAT, retireAgeA: 54, ...chg({ startMonth: 10 }) });
  c.expect('unemploymentBenefit' in at(retired, 54)).toBe(false);
  const health = await rowsOf({ ...COUPLE, healthcare: 3000, retireAgeB: 50, ...chg({}) });
  c.expect(at(health, 52).healthcare).toBe(0);
  c.expect(at(health, 53).healthcare >= 3000).toBe(true);
});

it('identical partners: who dies does not matter, with every new list and at every timing', async () => {
  for (const withdrawalTiming of ['end', 'mid']) {
    const same = {
      ...COUPLE, inflation: 2, returnRate: 5, incomeB: 80000, cppMonthlyB: 900, withdrawalTiming, survivorEnabled: true, survivorDeathAge: 57,
      incomeChanges: ['A', 'B'].map((owner) => ({ owner, unemployed: true, benefitWeekly: 500, weeks: 20, startAge: 56, endAge: 58 })),
      incomeSources: ['A', 'B'].flatMap((owner) => [{ owner, kind: 'wages', amount: 8000, startAge: 55, endAge: 66 }, { owner, kind: 'other', amount: 5000, startAge: 55, endAge: 80 }]),
      oneTimeIncome: ['A', 'B'].map((owner) => ({ owner, age: 59, amount: 60000, kind: 'gain', gainPct: 50 })),
      otherAssets: [{ type: 'property', owned: true, price: 300000, paid: 100000, growth: 1, sell: 64, owner: 'joint' }],
    };
    const a = await rowsOf({ ...same, survivorPartner: 'A' }), b = await rowsOf({ ...same, survivorPartner: 'B' });
    for (const k of ['tax', 'wages', 'benefits', 'total']) c.expect(a.every((r, i) => cents(r[k], b[i][k])), withdrawalTiming + ' ' + k).toBe(true);
  }
});

it('a plan start month: a year 0 with EI, a wage stream, a gain and a purchase balances', async () => {
  const w = await world();
  await w.setState({
    ...COUPLE, inflation: 2, returnRate: 5, planStartMonth: 7, withdrawalTiming: 'mid', incomeChanges: [{ unemployed: true, benefitWeekly: 500, weeks: 30, startAge: 50, endAge: 51, startMonth: 9 }],
    incomeSources: [{ amount: 12000, startAge: 50, endAge: 60, owner: 'B', kind: 'wages', startMonth: 3 }], oneTimeIncome: [{ age: 50, amount: 40000, kind: 'gain', gainPct: 50 }],
    otherAssets: [{ type: 'property', buyAge: 50, price: 100000, sell: 60 }],
  });
  const row = (await engine(w)).simulate().rows[0];
  const { cashFlowParts } = await w.load('shared/core/format/cash-flow-parts.js');
  const { sankeyColumns } = await w.load('canada/core/income/sankey-columns.js');
  const p = cashFlowParts(row, null), sum = (x) => x.reduce((t, i) => t + i.value, 0);
  c.expect(row.unemploymentBenefit > 0 && row.lumpGain > 0 && row.assetBuy > 0 && row.share < 1).toBe(true);
  c.expect(Math.abs(sum(p.in) - sum(p.out)) <= 1).toBe(true);
  c.expect(sankeyColumns(await w.ctx(), row).issues).toStrictEqual([]);
});

it('the FHSA yearly limit is a flat $8,000, whatever inflation does', async () => {
  const rows = await rowsOf({ ...FLAT, inflation: 5, incomeGrowth: 5, ageA: 30, retireAgeA: 60, incomeA: 200000, fhsaPctA: 20, tenure: 'rentThenBuy', buyAge: 40 });
  c.expect([rows[0].contribFhsa, rows[1].contribFhsa, rows[4].contribFhsa]).toStrictEqual([8000, 8000, 8000]);
  c.expect(cents(rows.reduce((t, r) => t + r.contribFhsa, 0), 40000)).toBe(true);
});
