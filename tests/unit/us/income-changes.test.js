// Income changes (US, PR 5): the helpers, the hashes and the normalizer. Later tasks add the engine cases to this file.
import { describe, it, vi, expect } from 'vitest';
import { world } from '../helpers/world.js';

const row = (o) => ({ name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 50, endAge: 120, ...o });

describe('helpers', () => {
  it('no rows: incomeA / incomeB and null', async () => {
    const w = await world();
    const { activeIncomeChange, basePayAt } = await w.load('us/core/income/income-changes.js');
    const inputs = { incomeA: 100000, incomeB: 50000, incomeChanges: [] };
    expect(activeIncomeChange(inputs, 'A', 55)).toBe(null);
    expect(basePayAt(inputs, 'A', 55)).toBe(100000);
    expect(basePayAt(inputs, 'B', 55)).toBe(50000);
  });
  it('an active row gives its amount, outside its window incomeA', async () => {
    const w = await world();
    const { basePayAt } = await w.load('us/core/income/income-changes.js');
    const inputs = { incomeA: 100000, incomeB: 50000, incomeChanges: [row({ amount: 70000, startAge: 55, endAge: 57 })] };
    expect(basePayAt(inputs, 'A', 54)).toBe(100000);
    expect(basePayAt(inputs, 'A', 55)).toBe(70000);
    expect(basePayAt(inputs, 'A', 57)).toBe(70000);
    expect(basePayAt(inputs, 'A', 58)).toBe(100000);
  });
  it('an Unemployed row pays 0', async () => {
    const w = await world();
    const { basePayAt } = await w.load('us/core/income/income-changes.js');
    const inputs = { incomeA: 100000, incomeB: 0, incomeChanges: [row({ unemployed: true, amount: 9, startAge: 55, endAge: 55 })] };
    expect(basePayAt(inputs, 'A', 55)).toBe(0);
    expect(basePayAt(inputs, 'A', 56)).toBe(100000);
  });
  it('overlapping rows: the later start wins; on a tie the first row', async () => {
    const w = await world();
    const { activeIncomeChange, basePayAt } = await w.load('us/core/income/income-changes.js');
    const early = row({ amount: 1, startAge: 50 }),
      late = row({ amount: 2, startAge: 55 });
    expect(basePayAt({ incomeA: 0, incomeB: 0, incomeChanges: [early, late] }, 'A', 56)).toBe(2);
    expect(basePayAt({ incomeA: 0, incomeB: 0, incomeChanges: [late, early] }, 'A', 56)).toBe(2);
    expect(basePayAt({ incomeA: 0, incomeB: 0, incomeChanges: [early, late] }, 'A', 52)).toBe(1);
    const t1 = row({ amount: 3, startAge: 55 }),
      t2 = row({ amount: 4, startAge: 55 });
    expect(activeIncomeChange({ incomeChanges: [t1, t2] }, 'A', 60)).toBe(t1);
  });
  it('a B row never changes A', async () => {
    const w = await world();
    const { activeIncomeChange, basePayAt } = await w.load('us/core/income/income-changes.js');
    const inputs = { incomeA: 100000, incomeB: 50000, incomeChanges: [row({ owner: 'B', amount: 1 })] };
    expect(basePayAt(inputs, 'A', 60)).toBe(100000);
    expect(activeIncomeChange(inputs, 'A', 60)).toBe(null);
    expect(basePayAt(inputs, 'B', 60)).toBe(1);
  });
  it('a missing incomeChanges key reads as none', async () => {
    const w = await world();
    const { activeIncomeChange, basePayAt, unemploymentBenefitAt } = await w.load('us/core/income/income-changes.js');
    const inputs = { incomeA: 7, incomeB: 8 };
    expect(activeIncomeChange(inputs, 'A', 60)).toBe(null);
    expect(basePayAt(inputs, 'A', 60)).toBe(7);
    expect(basePayAt(inputs, 'B', 60)).toBe(8);
    expect(unemploymentBenefitAt(inputs, 'A', 60)).toBe(0);
  });
  it('the unemployment benefit: weekly x weeks, in the start year only, weeks capped at 52', async () => {
    const w = await world();
    const { unemploymentBenefitAt } = await w.load('us/core/income/income-changes.js');
    const inputs = { incomeA: 0, incomeB: 0, incomeChanges: [row({ unemployed: true, benefitWeekly: 400, weeks: 26, startAge: 55, endAge: 57 })] };
    expect(unemploymentBenefitAt(inputs, 'A', 54)).toBe(0);
    expect(unemploymentBenefitAt(inputs, 'A', 55)).toBe(10400);
    expect(unemploymentBenefitAt(inputs, 'A', 56)).toBe(0);
    expect(unemploymentBenefitAt(inputs, 'B', 55)).toBe(0);
    inputs.incomeChanges[0].weeks = 60;
    expect(unemploymentBenefitAt(inputs, 'A', 55)).toBe(20800);
    inputs.incomeChanges[0].unemployed = false;
    expect(unemploymentBenefitAt(inputs, 'A', 55)).toBe(0);
  });
});

describe('hashes', () => {
  it('an empty list moves neither the Monte Carlo seed nor a stored plan fingerprint; a non-empty list moves both', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const s = await w.setState({});
    const { incomeChanges, ...without } = s;
    expect(Array.isArray(incomeChanges)).toBe(true);
    expect(monteCarloSeed(2026, 500, s)).toBe(monteCarloSeed(2026, 500, without));
    const one = [row({ amount: 1000, startAge: 55 })];
    expect(monteCarloSeed(2026, 500, { ...s, incomeChanges: one }) === monteCarloSeed(2026, 500, s)).toBe(false);
    // plan-optimizer.js sits in the UI tree: its imports look elements up at load, so give them an empty document.
    vi.stubGlobal('document', { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });
    try {
      const { storedPlanFingerprint } = await w.load('us/ui/results/plan-optimizer.js');
      const f = storedPlanFingerprint(s);
      expect(storedPlanFingerprint(without)).toBe(f);
      expect(storedPlanFingerprint({ ...s, incomeChanges: one }) === f).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('a row name moves neither hash', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const s = await w.setState({});
    const one = [row({ amount: 1000, startAge: 55 })];
    expect(monteCarloSeed(2026, 500, { ...s, incomeChanges: [{ ...one[0], name: 'x' }] })).toBe(monteCarloSeed(2026, 500, { ...s, incomeChanges: one }));
  });
});

describe('normalizer', () => {
  it('defaults to an empty list; a non-array becomes []', async () => {
    const w = await world();
    expect((await w.setState({})).incomeChanges).toStrictEqual([]);
    expect((await w.setState({ incomeChanges: 'x' })).incomeChanges).toStrictEqual([]);
    expect((await w.setState({ incomeChanges: { a: 1 } })).incomeChanges).toStrictEqual([]);
  });
  it('a bad owner becomes A, ages are clamped and rounded, a blank endAge becomes 120', async () => {
    const w = await world();
    const s = await w.setState({
      incomeChanges: [{ owner: 'Z', startAge: 54.6, endAge: 300, amount: -5 }, { owner: 'B', startAge: -4, endAge: 61.2 }, { startAge: 60 }, 'junk', null],
    });
    expect(s.incomeChanges).toStrictEqual([
      { name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 55, endAge: 120 },
      { name: '', owner: 'B', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 0, endAge: 61 },
      { name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 60, endAge: 120 },
    ]);
    expect((await w.setState({ incomeChanges: [{ endAge: '' }] })).incomeChanges[0].endAge).toBe(120);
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
    expect(rows.map((r) => r.unemployed)).toStrictEqual([false, false, true, false]);
    expect(rows.map((r) => r.weeks)).toStrictEqual([52, 0, 12, 26]);
    expect(rows.map((r) => r.benefitWeekly)).toStrictEqual([300, 0, 0, 0]);
    expect(rows[2].name).toBe('Laid off');
  });
  it('keeps at most LIST_MAX rows', async () => {
    const w = await world();
    const { LIST_MAX } = await w.load('shared/core/inputs/lists.js');
    const s = await w.setState({ incomeChanges: Array.from({ length: LIST_MAX + 5 }, () => ({})) });
    expect(s.incomeChanges.length).toBe(LIST_MAX);
  });
  it('the row title', async () => {
    const w = await world();
    const { LIST_ROW_TITLES } = await w.load('shared/core/inputs/list-titles.js');
    expect(LIST_ROW_TITLES.incomeChanges(0)).toBe('Income change 1');
  });
});
