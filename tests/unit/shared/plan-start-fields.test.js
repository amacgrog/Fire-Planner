import { describe, it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
// Recorded by running normalizeState({}) and monteCarloSeed(2026, 500, s) on the tree before the keys existed.
const SEED = { us: 1534053262, canada: 1823010585 };

describe('plan start month keys', () => {
  it('planStartMonth keeps an integer 2..12 (a numeric string as its number) and drops the rest', async () => {
    const w = await world();
    c.expect((await w.setState({ planStartMonth: 11 })).planStartMonth).toBe(11);
    c.expect((await w.setState({ planStartMonth: '11' })).planStartMonth).toBe(11);
    c.expect((await w.setState({ planStartMonth: 2 })).planStartMonth).toBe(2);
    c.expect((await w.setState({ planStartMonth: 12 })).planStartMonth).toBe(12);
    for (const bad of [0, 1, 13, 2.5, 'x', null, '', true, undefined]) {
      const s = await w.setState({ planStartMonth: bad });
      c.expect('planStartMonth' in s).toBe(false);
    }
  });

  it('a default state has none of the new keys and keeps its Monte Carlo seed', async () => {
    const w = await world();
    const s = await w.setState({ bondYears: 5, ...(w.country === 'canada' ? { oasMonthlyA: 762.5, oasMonthlyB: 762.5 } : {}) }); // the seed was recorded at the old defaults: 5 reserve years, OAS of 762.50
    for (const k of ['planStartMonth', 'preStartIncomeA', 'preStartIncomeB', 'preStartKindA', 'preStartKindB', 'preStartWithheldA', 'preStartWithheldB', 'pensionWithheldA', 'pensionWithheldB', 'ssWithheldA', 'ssWithheldB', 'cppOasWithheldA', 'cppOasWithheldB'])
      c.expect(k in s).toBe(false);
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    c.expect(monteCarloSeed(2026, 500, s)).toBe(SEED[w.country]);
  });

  it('with a month, the before-start keys keep only their set values', async () => {
    const w = await world();
    const base = { planStartMonth: 11 };
    c.expect((await w.setState({ ...base, preStartIncomeA: -5 })).preStartIncomeA).toBe(undefined);
    c.expect('preStartIncomeA' in (await w.setState({ ...base, preStartIncomeA: 0 }))).toBe(false);
    c.expect((await w.setState({ ...base, preStartIncomeA: 50000 })).preStartIncomeA).toBe(50000);
    c.expect((await w.setState({ ...base, preStartIncomeB: 40000 })).preStartIncomeB).toBe(40000);
    c.expect('preStartKindA' in (await w.setState({ ...base, preStartKindA: 'bogus' }))).toBe(false);
    c.expect('preStartKindA' in (await w.setState({ ...base, preStartKindA: 'wages' }))).toBe(false);
    c.expect((await w.setState({ ...base, preStartKindA: 'other' })).preStartKindA).toBe('other');
    c.expect('preStartWithheldA' in (await w.setState({ ...base, preStartWithheldA: true }))).toBe(false);
    c.expect((await w.setState({ ...base, preStartWithheldA: false })).preStartWithheldA).toBe(false);
    c.expect((await w.setState({ ...base, pensionWithheldB: false })).pensionWithheldB).toBe(false);
    c.expect('pensionWithheldB' in (await w.setState({ ...base, pensionWithheldB: true }))).toBe(false);
    const own = w.country === 'us' ? 'ssWithheldA' : 'cppOasWithheldA';
    c.expect(own in (await w.setState({ ...base, [own]: false }))).toBe(false);
    c.expect((await w.setState({ ...base, [own]: true }))[own]).toBe(true);
  });

  it('the other country\'s withheld keys are dropped', async () => {
    const w = await world();
    const other = w.country === 'us' ? 'cppOasWithheldA' : 'ssWithheldA';
    c.expect(other in (await w.setState({ planStartMonth: 11, [other]: true }))).toBe(false);
  });

  it('without a month the dependent keys are dropped', async () => {
    const w = await world();
    const own = w.country === 'us' ? 'ssWithheldA' : 'cppOasWithheldA';
    const s = await w.setState({ preStartIncomeA: 50000, preStartKindA: 'other', preStartWithheldA: false, pensionWithheldA: false, [own]: true });
    for (const k of ['preStartIncomeA', 'preStartKindA', 'preStartWithheldA', 'pensionWithheldA', own]) c.expect(k in s).toBe(false);
  });

  it('the month and the keys leave the Monte Carlo seed unchanged', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const own = w.country === 'us' ? 'ssWithheldA' : 'cppOasWithheldA';
    const plain = await w.setState({ retireAgeA: 50 });
    const stub = await w.setState({ retireAgeA: 50, planStartMonth: 11, preStartIncomeA: 50000, preStartKindA: 'other', preStartWithheldA: false, pensionWithheldA: false, [own]: true });
    c.expect(stub.planStartMonth).toBe(11);
    c.expect(monteCarloSeed(2026, 500, stub)).toBe(monteCarloSeed(2026, 500, plain));
  });
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(48);
});
