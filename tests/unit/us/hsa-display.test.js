// The HSA and medical care on the screens (US): in every row of the run the yearly cash-flow chart (cashFlowParts) and the cash-flow
// diagram (sankeyColumns) take in what they pay out, the spending bands add up to the spending and the diagram's items reconcile,
// over working, retired, depleted, couple, single, self-employed, survivor, stub-year and historical runs. Then the helpers of the
// input group: today's balance, the over-the-limit line and the report's rows.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 52;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const sum = (xs) => xs.reduce((s, x) => s + x.value, 0);
const HSA = {
  medicalCare: 5000, medicalChanges: [{ name: '', amount: 9000, startAge: 70, endAge: 80 }],
  hsaEnabled: true, hsaBalanceA: 30000, hsaBalanceB: 12000, hsaContribA: 4000, hsaContribB: 2000, hsaEmployerA: 1000, hsaEmployerB: 500, hsaCoverage: 'family',
};
const SINGLE = { singlePerson: true, ageA: 55, retireAgeA: 60, lifeExpectancyA: 90, children: [] };
const CASES = {
  couple: [{}, 'sim'],
  'pays once retired': [{ hsaUse: 'retired' }, 'sim'],
  unmarried: [{ filingStatus: 'single' }, 'sim'],
  single: [SINGLE, 'sim'],
  'self-employed': [{ ...SINGLE, incomeKindA: 'self' }, 'sim'],
  'surplus: a pension over the spending': [{ ...SINGLE, retireAgeA: 55, pensionCoverage: 'a', pensionYearlyA: 150000, pensionStartAgeA: 55 }, 'sim'],
  'deficit: nothing left but the HSA': [{ ...SINGLE, retireAgeA: 55, taxable: 20000, cash: 0, trad401kA: 20000, tradIraA: 0, roth401kA: 0, rothIraA: 0, tenure: 'rent', hsaBalanceA: 400000 }, 'sim'],
  'long-term care': [{ ltcEnabled: true }, 'sim'],
  survivor: [{ survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 75 }, 'sim'],
  'stub year': [{ planStartMonth: 7 }, 'sim'],
  'medical care without an HSA': [{ hsaEnabled: false }, 'sim'],
  historical: [{}, 'hist'],
};
for (const [name, [patch, kind]] of Object.entries(CASES))
  it(name + ': money in equals money out in every row', async () => {
    const w = await world();
    await w.setState({ ...HSA, ...patch });
    const e = await engine(w),
      { cashFlowParts } = await w.load('shared/core/format/cash-flow-parts.js'),
      { sankeyColumns } = await w.load('us/core/income/sankey-columns.js'),
      { HIST } = await w.load('shared/core/projection/historical-data.js'),
      from = HIST.findIndex((h) => h[0] === 1960),
      rows = kind === 'sim' ? e.simulate().rows : e.simulateHistoricalRaw((y) => HIST[from + y]).rows,
      ctx = await w.ctx(),
      off = { chart: [], bands: [], diagram: [], issues: [], items: [] };
    rows.forEach((row, i) => {
      const p = cashFlowParts(row, i ? rows[i - 1].investable : null),
        k = sankeyColumns(ctx, row),
        item = (side, group, key) => k[side].find((g) => g.key === group).items.find((x) => x.key === key)?.value ?? 0;
      if (Math.abs(sum(p.in) - sum(p.out)) > 0.01) off.chart.push([row.age, sum(p.in) - sum(p.out)]);
      if (Math.abs(sum(p.spendingBands) - row.expenses) > 0.005) off.bands.push(row.age);
      if (Math.abs(sum(k.in) - sum(k.out)) > 1) off.diagram.push([row.age, sum(k.in) - sum(k.out)]);
      if (k.issues.length && kind === 'sim') off.issues.push([row.age, k.issues]);
      if (item('out', 'essentials', 'medicalCare') !== row.medicalCare || item('in', 'savings', 'hsa') !== (row.hsaPaid ?? 0)) off.items.push(row.age);
    });
    c.expect(off, name).toStrictEqual({ chart: [], bands: [], diagram: [], issues: [], items: [] });
    // not vacuous
    c.expect(rows.some((r) => r.medicalCare > 0), name + ': medical care').toBe(true);
    c.expect(rows.some((r) => r.hsaPaid > 0), name + ': the HSA pays').toBe(patch.hsaEnabled !== false);
  });

it('the contributions are income and saved, and name the contributions part', async () => {
  const w = await world();
  await w.setState(HSA);
  const e = await engine(w),
    { cashFlowParts, cashFlowLabelsFor } = await w.load('shared/core/format/cash-flow-parts.js'),
    { sankeyColumns } = await w.load('us/core/income/sankey-columns.js'),
    { CASH_FLOW_LABELS } = await w.load('us/ui/charts/cash-flow-labels.js'),
    rows = e.simulate().rows,
    row = rows[0],
    get = (list, key) => list.find((x) => x.key === key)?.value;
  c.expect([row.hsaContrib, row.hsaEmployer], 'the first year, under the limit').toStrictEqual([6000, 1500]);
  c.expect(get(cashFlowParts(row, null).out, 'contributions') - row.contributions, 'chart').toBe(6000);
  const k = sankeyColumns(await w.ctx(), row),
    saved = k.out.find((g) => g.key === 'saved').items;
  c.expect(saved.filter((x) => /Hsa/.test(x.key)).map((x) => [x.label, x.value]), 'diagram').toStrictEqual([['Into HSA (your contributions)', 6000], ['Into HSA (employer)', 1500]]);
  c.expect(cashFlowLabelsFor(CASH_FLOW_LABELS, rows).contributions, 'the label').toBe('401(k) / IRA / HSA contributions');
  await w.setState({ hsaEnabled: false, medicalCare: 0, medicalChanges: [] });
  const plain = (await engine(w)).simulate().rows;
  c.expect(cashFlowLabelsFor(CASH_FLOW_LABELS, plain).contributions, 'without an HSA').toBe('401(k) / IRA contributions');
  c.expect(cashFlowParts(plain[0], null).in.some((x) => x.key === 'hsa'), 'no HSA part without one').toBe(false);
});

it("today's balance, the line under the fields and the report's rows", async () => {
  const w = await world(),
    { hsaToday, hsaNoteText, medicalReportRows, hsaReportRows } = await w.load('us/core/inputs/hsa-inputs.js'),
    { state } = await w.load('shared/core/store.js'),
    T = (await w.load('us/core/tax/year-tables.js')).figuresFor(2026),
    s = { ...state, ...HSA, singlePerson: false, filingStatus: 'mfj', ageA: 45, ageB: 45 },
    made = [{ hsaContrib: 1, hsaEmployer: 0 }],
    none = [{ hsaContrib: 0, hsaEmployer: 0 }];
  c.expect([hsaToday(s), hsaToday({ ...s, singlePerson: true }), hsaToday({ ...s, hsaEnabled: false })], 'today').toStrictEqual([42000, 30000, 0]);
  c.expect(hsaNoteText(s, made, T), '7,500 under 8,750').toBe('');
  c.expect(hsaNoteText({ ...s, hsaContribA: 8000 }, made, T), 'over: one shared family limit').toBe('Over the 2026 limit: $8,750 of the $11,500 a year goes in.');
  c.expect(hsaNoteText({ ...s, hsaContribA: 8000, ageA: 55 }, made, T), 'the extra from 55').toBe('Over the 2026 limit: $9,750 of the $11,500 a year goes in.');
  c.expect(hsaNoteText({ ...s, hsaContribA: 8000, singlePerson: true, hsaCoverage: 'self' }, made, T), 'single, self-only: Partner B is not counted').toBe('Over the 2026 limit: $4,400 of the $9,000 a year goes in.');
  c.expect(hsaNoteText({ ...s, hsaContribA: 8000, incomeKindA: 'self' }, made, T), "a self-employed partner has no employer's money").toBe('Over the 2026 limit: $8,750 of the $10,500 a year goes in.');
  c.expect(hsaNoteText(s, none, T), 'never made').toBe('No contributions go in: they need pay from a main job, and stop with Medicare.');
  c.expect(hsaNoteText({ ...s, hsaEnabled: false }, made, T), 'off').toBe('');
  c.expect(medicalReportRows(s), 'care rows').toStrictEqual([['Medical care costs', '$5,000 a year'], ['Medical care: Medical change 1', '$9,000 a year, age 70 to 80']]);
  c.expect(hsaReportRows(s, T).map((r) => r[1]), 'HSA rows').toStrictEqual(['$6,000 a year, and $1,500 from employers (2026 limit $8,750, more from 55)', 'As they come up']);
});
