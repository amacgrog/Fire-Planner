// Income changes (US, PR 5): the helpers, the hashes and the normalizer. Later tasks add the engine cases to this file.
import { describe, it, vi, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 420;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const row = (o) => ({ name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 50, endAge: 120, ...o });

describe('helpers', () => {
  it('no rows: incomeA / incomeB and null', async () => {
    const w = await world();
    const { activeIncomeChange, basePayAt } = await w.load('shared/core/income/income-changes.js');
    const inputs = { incomeA: 100000, incomeB: 50000, incomeChanges: [] };
    c.expect(activeIncomeChange(inputs, 'A', 55)).toBe(null);
    c.expect(basePayAt(inputs, 'A', 55)).toBe(100000);
    c.expect(basePayAt(inputs, 'B', 55)).toBe(50000);
  });
  it('an active row gives its amount, outside its window incomeA', async () => {
    const w = await world();
    const { basePayAt } = await w.load('shared/core/income/income-changes.js');
    const inputs = { incomeA: 100000, incomeB: 50000, incomeChanges: [row({ amount: 70000, startAge: 55, endAge: 57 })] };
    c.expect(basePayAt(inputs, 'A', 54)).toBe(100000);
    c.expect(basePayAt(inputs, 'A', 55)).toBe(70000);
    c.expect(basePayAt(inputs, 'A', 57)).toBe(70000);
    c.expect(basePayAt(inputs, 'A', 58)).toBe(100000);
  });
  it('an Unemployed row pays 0', async () => {
    const w = await world();
    const { basePayAt } = await w.load('shared/core/income/income-changes.js');
    const inputs = { incomeA: 100000, incomeB: 0, incomeChanges: [row({ unemployed: true, amount: 9, startAge: 55, endAge: 55 })] };
    c.expect(basePayAt(inputs, 'A', 55)).toBe(0);
    c.expect(basePayAt(inputs, 'A', 56)).toBe(100000);
  });
  it('overlapping rows: the later start wins; on a tie the first row', async () => {
    const w = await world();
    const { activeIncomeChange, basePayAt } = await w.load('shared/core/income/income-changes.js');
    const early = row({ amount: 1, startAge: 50 }),
      late = row({ amount: 2, startAge: 55 });
    c.expect(basePayAt({ incomeA: 0, incomeB: 0, incomeChanges: [early, late] }, 'A', 56)).toBe(2);
    c.expect(basePayAt({ incomeA: 0, incomeB: 0, incomeChanges: [late, early] }, 'A', 56)).toBe(2);
    c.expect(basePayAt({ incomeA: 0, incomeB: 0, incomeChanges: [early, late] }, 'A', 52)).toBe(1);
    const t1 = row({ amount: 3, startAge: 55 }),
      t2 = row({ amount: 4, startAge: 55 });
    c.expect(activeIncomeChange({ incomeChanges: [t1, t2] }, 'A', 60)).toBe(t1);
  });
  it('a B row never changes A', async () => {
    const w = await world();
    const { activeIncomeChange, basePayAt } = await w.load('shared/core/income/income-changes.js');
    const inputs = { incomeA: 100000, incomeB: 50000, incomeChanges: [row({ owner: 'B', amount: 1 })] };
    c.expect(basePayAt(inputs, 'A', 60)).toBe(100000);
    c.expect(activeIncomeChange(inputs, 'A', 60)).toBe(null);
    c.expect(basePayAt(inputs, 'B', 60)).toBe(1);
  });
  it('a missing incomeChanges key reads as none', async () => {
    const w = await world();
    const { activeIncomeChange, basePayAt, unemploymentBenefitAt } = await w.load('shared/core/income/income-changes.js');
    const inputs = { incomeA: 7, incomeB: 8 };
    c.expect(activeIncomeChange(inputs, 'A', 60)).toBe(null);
    c.expect(basePayAt(inputs, 'A', 60)).toBe(7);
    c.expect(basePayAt(inputs, 'B', 60)).toBe(8);
    c.expect(unemploymentBenefitAt(inputs, 'A', 60)).toBe(0);
  });
  it('the unemployment benefit: weekly x weeks, in the start year only, weeks capped at 52', async () => {
    const w = await world();
    const { unemploymentBenefitAt } = await w.load('shared/core/income/income-changes.js');
    const inputs = { incomeA: 0, incomeB: 0, incomeChanges: [row({ unemployed: true, benefitWeekly: 400, weeks: 26, startAge: 55, endAge: 57 })] };
    c.expect(unemploymentBenefitAt(inputs, 'A', 54)).toBe(0);
    c.expect(unemploymentBenefitAt(inputs, 'A', 55)).toBe(10400);
    c.expect(unemploymentBenefitAt(inputs, 'A', 56)).toBe(0);
    c.expect(unemploymentBenefitAt(inputs, 'B', 55)).toBe(0);
    inputs.incomeChanges[0].weeks = 60;
    c.expect(unemploymentBenefitAt(inputs, 'A', 55)).toBe(20800);
    inputs.incomeChanges[0].unemployed = false;
    c.expect(unemploymentBenefitAt(inputs, 'A', 55)).toBe(0);
  });
});

describe('hashes', () => {
  it('an empty list moves neither the Monte Carlo seed nor a stored plan fingerprint; a non-empty list moves both', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const s = await w.setState({});
    const { incomeChanges, ...without } = s;
    c.expect(Array.isArray(incomeChanges)).toBe(true);
    c.expect(monteCarloSeed(2026, 500, s)).toBe(monteCarloSeed(2026, 500, without));
    const one = [row({ amount: 1000, startAge: 55 })];
    c.expect(monteCarloSeed(2026, 500, { ...s, incomeChanges: one }) === monteCarloSeed(2026, 500, s)).toBe(false);
    // plan-optimizer.js sits in the UI tree: its imports look elements up at load, so give them an empty document.
    vi.stubGlobal('document', { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });
    try {
      const { storedPlanFingerprint } = await w.load('us/ui/results/plan-optimizer.js');
      const f = storedPlanFingerprint(s);
      // The empty-list exemption is really guarded by the pinned fingerprint in tests/legacy_state.js:52 (an old save's madeFor).
      c.expect(storedPlanFingerprint(without)).toBe(f);
      c.expect(storedPlanFingerprint({ ...s, incomeChanges: one }) === f).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('a row name moves neither hash', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const s = await w.setState({});
    const one = [row({ amount: 1000, startAge: 55 })];
    c.expect(monteCarloSeed(2026, 500, { ...s, incomeChanges: [{ ...one[0], name: 'x' }] })).toBe(monteCarloSeed(2026, 500, { ...s, incomeChanges: one }));
    vi.stubGlobal('document', { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });
    try {
      const { storedPlanFingerprint } = await w.load('us/ui/results/plan-optimizer.js');
      c.expect(storedPlanFingerprint({ ...s, incomeChanges: [{ ...one[0], name: 'x' }] })).toBe(storedPlanFingerprint({ ...s, incomeChanges: one }));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('normalizer', () => {
  it('defaults to an empty list; a non-array becomes []', async () => {
    const w = await world();
    c.expect((await w.setState({})).incomeChanges).toStrictEqual([]);
    c.expect((await w.setState({ incomeChanges: 'x' })).incomeChanges).toStrictEqual([]);
    c.expect((await w.setState({ incomeChanges: { a: 1 } })).incomeChanges).toStrictEqual([]);
  });
  it('a bad owner becomes A, ages are clamped and rounded, a blank endAge becomes 120', async () => {
    const w = await world();
    const s = await w.setState({
      incomeChanges: [{ owner: 'Z', startAge: 54.6, endAge: 300, amount: -5 }, { owner: 'B', startAge: -4, endAge: 61.2 }, { startAge: 60 }, 'junk', null],
    });
    c.expect(s.incomeChanges).toStrictEqual([
      { name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 55, endAge: 120 },
      { name: '', owner: 'B', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 0, endAge: 61 },
      { name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 60, endAge: 120 },
    ]);
    c.expect((await w.setState({ incomeChanges: [{ endAge: '' }] })).incomeChanges[0].endAge).toBe(120);
  });
  it('unemployed is true only for true; weeks defaults to 26 and clamps to 0-52; benefitWeekly defaults to 0', async () => {
    const w = await world();
    const rows = (
      await w.setState({
        incomeChanges: [
          { unemployed: 'true', weeks: 99, benefitWeekly: 300 },
          { unemployed: 1, weeks: -3 },
          { unemployed: true, weeks: 12.4, benefitWeekly: -1, name: '  Laid off  ' },
          { weeks: 'abc', benefitWeekly: 'abc' },
        ],
      })
    ).incomeChanges;
    c.expect(rows.map((r) => r.unemployed)).toStrictEqual([false, false, true, false]);
    c.expect(rows.map((r) => r.weeks)).toStrictEqual([52, 0, 12, 26]);
    c.expect(rows.map((r) => r.benefitWeekly)).toStrictEqual([300, 0, 0, 0]);
    c.expect(rows[2].name).toBe('Laid off');
  });
  it('keeps at most LIST_MAX rows', async () => {
    const w = await world();
    const { LIST_MAX } = await w.load('shared/core/inputs/lists.js');
    const s = await w.setState({ incomeChanges: Array.from({ length: LIST_MAX + 5 }, () => ({})) });
    c.expect(s.incomeChanges.length).toBe(LIST_MAX);
  });
  it('the row title', async () => {
    const w = await world();
    const { LIST_ROW_TITLES } = await w.load('shared/core/inputs/list-titles.js');
    c.expect(LIST_ROW_TITLES.incomeChanges(0)).toBe('Income change 1');
  });
});

// ---- Task 3: the engine and the other readers ----
// The workhorse household: a single W-2 earner, no payroll premium, no streams; the per-year figures of a run with a row at
// amount X equal, in the row's years, those of a no-row run with incomeA: X.
const SINGLE = { singlePerson: true, ageA: 48, retireAgeA: 55, lifeExpectancyA: 90, incomeA: 100000, healthPremiumA: 0, matchA: 5, incomeSources: [] };
async function rowsOf(w, patch) {
  await w.setState(patch);
  return (await engine(w)).simulateRaw().rows;
}
async function traceOf(w, patch) {
  await w.setState(patch);
  return (await engine(w)).accountTrace();
}
const strip = (rows) => rows.map(({ unemploymentBenefit, unemploymentBenefitA, unemploymentBenefitB, ...rest }) => rest);

describe('engine: pay', () => {
  it('a promotion: the per-year figures follow the row in its years and the base pay before it', async () => {
    const w = await world();
    const promo = { ...SINGLE, incomeChanges: [row({ amount: 150000, startAge: 51 })] };
    const r = await rowsOf(w, promo),
      tr = await traceOf(w, promo);
    const base = await rowsOf(w, SINGLE),
      trBase = await traceOf(w, SINGLE);
    const high = await rowsOf(w, { ...SINGLE, incomeA: 150000 }),
      trHigh = await traceOf(w, { ...SINGLE, incomeA: 150000 });
    for (let y = 0; y < 7; y++) {
      const [ref, trRef] = y >= 3 ? [high, trHigh] : [base, trBase];
      c.expect(r[y].contributions, 'contributions ' + y).toBe(ref[y].contributions);
      c.expect(r[y].employerContrib, 'employer ' + y).toBe(ref[y].employerContrib);
      c.expect(tr[y].ficaTax, 'fica ' + y).toBe(trRef[y].ficaTax);
    }
    c.expect(r[3].employerContrib > base[3].employerContrib).toBe(true);
    c.expect(tr[3].ficaTax > trBase[3].ficaTax).toBe(true);
  });
  it('a job loss for one year: no pay, no plan, no payroll premium, the marketplace pays; the next year is the base', async () => {
    const w = await world();
    const JOB = { ...SINGLE, healthPremiumA: 200 };
    const lost = { ...JOB, incomeChanges: [row({ unemployed: true, startAge: 50, endAge: 50 })] };
    const r = await rowsOf(w, lost),
      tr = await traceOf(w, lost);
    const b = await rowsOf(w, JOB),
      trb = await traceOf(w, JOB);
    c.expect(b[2].payrollPremiums > 0).toBe(true);
    c.expect(b[2].contributions > 0).toBe(true);
    c.expect(r[2].contributions).toBe(0);
    c.expect(r[2].employerContrib).toBe(0);
    c.expect(tr[2].ficaTax).toBe(0);
    c.expect(r[2].payrollPremiums).toBe(0);
    c.expect(r[2].healthcare > b[2].healthcare).toBe(true);
    c.expect(r[3].contributions).toBe(b[3].contributions);
    c.expect(r[3].employerContrib).toBe(b[3].employerContrib);
    c.expect(tr[3].ficaTax).toBe(trb[3].ficaTax);
    c.expect(r[3].payrollPremiums).toBe(b[3].payrollPremiums);
    // The same row unticked at $0: the coverage stays.
    const zero = await rowsOf(w, { ...JOB, incomeChanges: [row({ amount: 0, startAge: 50, endAge: 50 })] });
    c.expect(zero[2].payrollPremiums).toBe(b[2].payrollPremiums);
    c.expect(zero[2].healthcare).toBe(b[2].healthcare);
    c.expect(zero[2].contributions).toBe(0);
  });
  it("a single person's Partner B row counts as Partner A's", async () => {
    const w = await world();
    const { basePayAt } = await w.load('shared/core/income/income-changes.js');
    const asB = { ...SINGLE, incomeB: 0, incomeChanges: [row({ owner: 'B', amount: 150000, startAge: 51 })] };
    const asA = { ...SINGLE, incomeChanges: [row({ owner: 'A', amount: 150000, startAge: 51 })] };
    c.expect(await rowsOf(w, asB)).toStrictEqual(await rowsOf(w, asA));
    c.expect(basePayAt(asB, 'A', 52)).toBe(150000);
    c.expect(basePayAt(asB, 'B', 52)).toBe(0);
  });
  it('a row starting at or after the retirement age changes nothing', async () => {
    const w = await world();
    const late = await rowsOf(w, { ...SINGLE, incomeChanges: [row({ amount: 50000, startAge: 55 }), row({ unemployed: true, benefitWeekly: 400, startAge: 56 })] });
    const base = await rowsOf(w, SINGLE);
    c.expect(late).toStrictEqual(base);
  });
  it("a non-empty list leaves the other partner's coverage and premium alone", async () => {
    const w = await world();
    const COUPLE = { singlePerson: false, ageA: 48, ageB: 50, retireAgeA: 55, retireAgeB: 60, incomeB: 0, healthPremiumA: 100, healthPremiumB: 150 };
    const withA = { ...COUPLE, incomeChanges: [row({ amount: 120000, startAge: 50 })] };
    const r = await rowsOf(w, withA),
      tr = await traceOf(w, withA);
    const b = await rowsOf(w, COUPLE),
      trb = await traceOf(w, COUPLE);
    for (let y = 0; y < 12; y++) {
      c.expect(r[y].payrollPremiums, 'premiums ' + y).toBe(b[y].payrollPremiums);
      c.expect(tr[y].medB, 'medB ' + y).toBe(trb[y].medB);
    }
    c.expect(r[8].payrollPremiums > 0).toBe(true); // B's alone (A retired at 55)
  });
  it("the IRMAA lookback: an Unemployed row two years on puts A on Medicare in this year's lookback", async () => {
    const w = await world();
    const S = { singlePerson: true, ageA: 63, retireAgeA: 67, lifeExpectancyA: 90, incomeA: 100000, incomeSources: [] };
    c.expect((await traceOf(w, S))[0].medA).toBe(false);
    c.expect((await traceOf(w, { ...S, incomeChanges: [row({ unemployed: true, startAge: 65, endAge: 66 })] }))[0].medA).toBe(true);
    c.expect((await traceOf(w, { ...S, incomeChanges: [row({ amount: 0, startAge: 65, endAge: 66 })] }))[0].medA).toBe(false);
  });
});

describe('engine: the unemployment benefit', () => {
  // Every growth factor is exactly 1.
  const FLAT = { ...SINGLE, inflation: 0, incomeGrowth: 0 };
  const ui = row({ unemployed: true, benefitWeekly: 400, weeks: 26, startAge: 50, endAge: 50 });
  it('is a not-earned stream of weekly x weeks in the start year', async () => {
    const w = await world();
    const a = await rowsOf(w, { ...FLAT, incomeChanges: [ui] });
    const b = await rowsOf(w, {
      ...FLAT,
      incomeChanges: [{ ...ui, benefitWeekly: 0 }],
      incomeSources: [{ name: '', amount: 10400, startAge: 50, endAge: 50, flat: true, kind: 'other', owner: 'A' }],
    });
    c.expect(a[2].unemploymentBenefit).toBe(10400);
    c.expect(a[2].unemploymentBenefitA).toBe(10400);
    c.expect(a[2].unemploymentBenefitB).toBe(0);
    c.expect(a.filter((x) => 'unemploymentBenefit' in x).length).toBe(1);
    c.expect(strip(a)).toStrictEqual(b);
  });
  it("a couple: B's benefit after A's death is a not-earned stream of B's (the survivor remap)", async () => {
    const w = await world();
    const C = {
      ...FLAT, singlePerson: false, ageB: 48, retireAgeB: 55, lifeExpectancyB: 90, incomeB: 80000, healthPremiumB: 0, matchB: 5,
      survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 49,
    };
    const uiB = { ...ui, owner: 'B' };
    const a = await rowsOf(w, { ...C, incomeChanges: [uiB] });
    const b = await rowsOf(w, {
      ...C,
      incomeChanges: [{ ...uiB, benefitWeekly: 0 }],
      incomeSources: [{ name: '', amount: 10400, startAge: 50, endAge: 50, flat: true, kind: 'other', owner: 'B' }],
    });
    c.expect(a[2].unemploymentBenefitB).toBe(10400);
    c.expect(a[2].unemploymentBenefitA).toBe(0);
    c.expect(strip(a)).toStrictEqual(b);
  });
  it('weeks 0 pays nothing; a two-year row pays only in its first year; a row past the retirement age pays nothing', async () => {
    const w = await world();
    const none = await rowsOf(w, { ...FLAT, incomeChanges: [{ ...ui, benefitWeekly: 0 }] });
    c.expect(none.some((x) => 'unemploymentBenefit' in x)).toBe(false);
    c.expect(await rowsOf(w, { ...FLAT, incomeChanges: [{ ...ui, weeks: 0 }] })).toStrictEqual(none);
    const two = await rowsOf(w, { ...FLAT, incomeChanges: [{ ...ui, endAge: 51 }] });
    c.expect(two[2].unemploymentBenefit).toBe(10400);
    c.expect('unemploymentBenefit' in two[3]).toBe(false);
    const late = await rowsOf(w, { ...FLAT, incomeChanges: [{ ...ui, startAge: 55, endAge: 56 }] });
    c.expect(late.some((x) => 'unemploymentBenefit' in x)).toBe(false);
  });
});

describe('engine: survivor', () => {
  const COUPLE = {
    singlePerson: false, ageA: 50, ageB: 50, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 90, lifeExpectancyB: 90,
    incomeA: 100000, incomeB: 100000, healthPremiumA: 0, healthPremiumB: 0, incomeSources: [], survivorEnabled: true, survivorDeathAge: 52,
  };
  it("A dies before B's row starts: B's pay follows the row", async () => {
    const w = await world();
    const r = await rowsOf(w, { ...COUPLE, survivorPartner: 'A', incomeChanges: [row({ owner: 'B', amount: 60000, startAge: 55 })] });
    const base = await rowsOf(w, { ...COUPLE, survivorPartner: 'A' });
    const low = await rowsOf(w, { ...COUPLE, survivorPartner: 'A', incomeB: 60000 });
    for (let y = 2; y < 10; y++) {
      const ref = y >= 5 ? low : base;
      c.expect(r[y].wages, 'wages ' + y).toBe(ref[y].wages);
      c.expect(r[y].contributions, 'contributions ' + y).toBe(ref[y].contributions);
    }
    c.expect(r[5].wages < base[5].wages).toBe(true);
  });
  it("B dies before B's row starts: the run is the no-row run", async () => {
    const w = await world();
    const r = await rowsOf(w, { ...COUPLE, survivorPartner: 'B', incomeChanges: [row({ owner: 'B', amount: 60000, startAge: 55 })] });
    c.expect(r).toStrictEqual(await rowsOf(w, { ...COUPLE, survivorPartner: 'B' }));
  });
  it('identical partners with mirrored rows: A dies equals B dies', async () => {
    const w = await world();
    const a = await rowsOf(w, { ...COUPLE, survivorPartner: 'A', incomeChanges: [row({ owner: 'B', amount: 60000, startAge: 55 })] });
    const b = await rowsOf(w, { ...COUPLE, survivorPartner: 'B', incomeChanges: [row({ owner: 'A', amount: 60000, startAge: 55 })] });
    c.expect(a.length).toBe(b.length);
    for (let y = 0; y < a.length; y++)
      // The two orders of the household sums differ in the last bits: tests/survivor_symmetry.js's tolerance of a cent, written out.
      for (const k of ['tax', 'income', 'investable', 'wages', 'ss', 'contributions']) c.expect(Math.abs(a[y][k] - b[y][k]) <= 0.01, k + ' ' + y).toBe(true);
    c.expect(a[5].wages < a[1].wages).toBe(true); // the row is in force for the survivor
  });
});

describe('the other readers', () => {
  it('benefitIncomeAt follows a row', async () => {
    const w = await world();
    const C = { singlePerson: false, ageA: 50, ageB: 50, retireAgeA: 60, retireAgeB: 60, incomeA: 100000, incomeB: 100000 };
    const { benefitIncomeAt } = await w.load('us/core/cliff-plan/solver.js');
    const to = { retireAgeA: 60, retireAgeB: 60 };
    await w.setState({ ...C, incomeChanges: [row({ owner: 'B', amount: 60000, startAge: 55 })] });
    const ctx = await w.ctx();
    const at3 = benefitIncomeAt(ctx, 3, false, 1.25, to),
      at6 = benefitIncomeAt(ctx, 6, false, 1.25, to);
    await w.setState(C);
    c.expect(benefitIncomeAt(await w.ctx(), 3, false, 1.25, to)).toBe(at3);
    await w.setState({ ...C, incomeB: 60000 });
    c.expect(benefitIncomeAt(await w.ctx(), 6, false, 1.25, to)).toBe(at6);
    c.expect(at6 < at3).toBe(true);
  });
  it('irmaaAppealTable: the retirement event needs pay in the last working year', async () => {
    const w = await world();
    const { irmaaAppealTable } = await w.load('us/core/healthcare/irmaa.js');
    const S = { singlePerson: true, ageA: 60, retireAgeA: 64, lifeExpectancyA: 90, incomeA: 100000, incomeSources: [] };
    const args = { singlePerson: true, retireAgeA: 64, retireAgeB: 0, deathYear: Infinity, deceasedIsA: false, deceasedIsB: false, projectionYears: 30 };
    const table = async (patch) => {
      await w.setState({ ...S, ...patch });
      return irmaaAppealTable(await w.ctx(), args);
    };
    c.expect((await table({})).eventA[4]).toBe(2);
    c.expect(await table({ incomeChanges: [row({ unemployed: true, startAge: 63, endAge: 63 })] })).toBe(null);
    c.expect(await table({ incomeChanges: [row({ amount: 0, startAge: 63, endAge: 63 })] })).toBe(null);
    c.expect(await table({ incomeA: 0 })).toBe(null);
    c.expect((await table({ incomeA: 0, incomeChanges: [row({ amount: 50000, startAge: 63, endAge: 63 })] })).eventA[4]).toBe(2);
  });
  it('irmaaAppealTable: a fractional retirement age keys its event at the first retired year', async () => {
    // Fractional-age PR 2: 65.5 from 60 works years 0-5, so E is year 6; retireAgeA - ageA (5.5) indexed no entry of the table.
    const w = await world();
    const { irmaaAppealTable } = await w.load('us/core/healthcare/irmaa.js');
    const at = async (ageA, retireAgeA) => {
      await w.setState({ singlePerson: true, ageA, retireAgeA, lifeExpectancyA: 90, incomeA: 100000, incomeSources: [] });
      return irmaaAppealTable(await w.ctx(), { singlePerson: true, retireAgeA, retireAgeB: 0, deathYear: Infinity, deceasedIsA: false, deceasedIsB: false, projectionYears: 30 });
    };
    const half = await at(60, 65.5);
    c.expect(half.eventA[6]).toBe(2);
    c.expect(half.eventA[5]).toBe(0);
    c.expect((await at(60, 65)).eventA[5]).toBe(2);
    // Within the year: 64.5 from 64 works year 0 (64 + 1 + 1 >= 65 by E + 1).
    c.expect((await at(64, 64.5)).eventA[1]).toBe(2);
    // The last working year's pay decides: an Unemployed change at 65, the year 65.5 works last, leaves no event.
    await w.setState({ singlePerson: true, ageA: 60, retireAgeA: 65.5, lifeExpectancyA: 90, incomeA: 100000, incomeSources: [], incomeChanges: [row({ unemployed: true, startAge: 65, endAge: 65 })] });
    c.expect(irmaaAppealTable(await w.ctx(), { singlePerson: true, retireAgeA: 65.5, retireAgeB: 0, deathYear: Infinity, deceasedIsA: false, deceasedIsB: false, projectionYears: 30 })).toBe(null);
  });
  it('ssBeforeRetirementCase: some pay between the claim and the lower of retirement and full retirement age', async () => {
    const w = await world();
    const { ssBeforeRetirementCase } = await w.load('us/core/income/social-security.js');
    const S = { singlePerson: true, ageA: 55, retireAgeA: 66, lifeExpectancyA: 90, ssMonthlyA: 2000, ssStartAgeA: 62, incomeA: 0 };
    const at = async (patch) => {
      await w.setState({ ...S, ...patch });
      return ssBeforeRetirementCase(await w.ctx(), 'A');
    };
    c.expect(await at({})).toBe(null);
    c.expect(await at({ incomeChanges: [row({ amount: 50000, startAge: 63 })] })).toStrictEqual({ start: 62, retire: 66, fra: 67 });
    c.expect(await at({ incomeA: 100000 })).toStrictEqual({ start: 62, retire: 66, fra: 67 });
    c.expect(await at({ incomeA: 100000, incomeChanges: [row({ unemployed: true, startAge: 50, endAge: 120 })] })).toBe(null);
    c.expect(await at({ retireAgeA: 70, incomeChanges: [row({ amount: 50000, startAge: 67 })] })).toBe(null);
    c.expect(await at({ retireAgeA: 70, incomeChanges: [row({ amount: 50000, startAge: 66 })] })).toStrictEqual({ start: 62, retire: 70, fra: 67 });
    // Claimed before the current age: only the years still ahead count.
    c.expect(await at({ ageA: 66, retireAgeA: 70, incomeChanges: [row({ amount: 50000, startAge: 62, endAge: 64 })] })).toBe(null);
    c.expect(await at({ ageA: 66, retireAgeA: 70, incomeChanges: [row({ amount: 50000, startAge: 62, endAge: 66 })] })).toStrictEqual({ start: 62, retire: 70, fra: 67 });
    // No rows: the old incomeA > 0, also when no year of the window is left (age 68, past full retirement age).
    c.expect(await at({ ageA: 68, retireAgeA: 70, incomeA: 100000 })).toStrictEqual({ start: 62, retire: 70, fra: 800 / 12 }); // born 1958: 66 and 8 months
    c.expect(await at({ ageA: 68, retireAgeA: 70 })).toBe(null);
  });
  it('ssBeforeRetirementCase: a modeled death ends the window as the engine ends work (couple PR A)', async () => {
    const w = await world();
    const { ssBeforeRetirementCase } = await w.load('us/core/income/social-security.js');
    // A couple; A (55 in 2026, born 1971: full retirement age 67) works to 68 with pay, B has no benefit.
    const S = {
      singlePerson: false, filingStatus: 'mfj', ageA: 55, ageB: 55, retireAgeA: 68, retireAgeB: 60, lifeExpectancyA: 90, lifeExpectancyB: 90,
      incomeA: 100000, incomeB: 0, ssMonthlyA: 2000, ssMonthlyB: 0, ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia',
      survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 66, ssStartAgeA: 66,
    };
    const at = async (patch, p = 'A') => {
      await w.setState({ ...S, ...patch });
      return ssBeforeRetirementCase(await w.ctx(), p);
    };
    // A start at the death age is never paid: no withholding to flag.
    c.expect(await at({})).toBe(null);
    // A start before the death: the window ends at the death (retirement read as 64).
    c.expect(await at({ survivorDeathAge: 64, ssStartAgeA: 63 })).toStrictEqual({ start: 63, retire: 64, fra: 67 });
    // A death after full retirement age: the case as without it.
    c.expect(await at({ survivorDeathAge: 75, ssStartAgeA: 63 })).toStrictEqual({ start: 63, retire: 68, fra: 67 });
    // Survivor modeling off, or B the one who dies: A's retirement age as entered.
    c.expect(await at({ survivorEnabled: false })).toStrictEqual({ start: 66, retire: 68, fra: 67 });
    c.expect(await at({ survivorPartner: 'B' })).toStrictEqual({ start: 66, retire: 68, fra: 67 });
  });
});
