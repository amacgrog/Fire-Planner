// "Today's dollars": a year-end balance is priced at the end of its year, a yearly flow at the year's own prices (both planners)

import { describe, it, afterAll, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(17);
});

const near = (got, want, tol) => c.expect(Math.abs(got - want) <= tol, `${got} vs ${want}`).toBe(true);

describe('year-end prices', () => {
  it('converts by hand', async () => {
    const w = await world();
    const { balanceValueOf, displayValueOf } = await w.load('shared/core/format/display-value.js');
    // 10% inflation: year 0's end is priced at 1.1, year 1's at 1.21; the flows of year 1 at 1.1
    near(balanceValueOf('real', 10, 1100, { year: 0 }), 1000, 1e-9);
    near(balanceValueOf('real', 10, 1210, { year: 1 }), 1000, 1e-9);
    near(displayValueOf('real', 10, 1100, 1), 1000, 1e-9);
    // a path's own end-of-year price wins; future dollars are unchanged
    near(balanceValueOf('real', 10, 1500, { year: 1, cumFactor: 1.2, endFactor: 1.5 }), 1000, 1e-9);
    c.expect(balanceValueOf('nominal', 10, 1500, { year: 1, endFactor: 1.5 })).toBe(1500);
    // the balances of the day retirement starts stand at the start of that year
    near(balanceValueOf('real', 10, 1100, { year: 1, balanceYear: 1 }), 1000, 1e-9);
  });

  it('a retirement-day row reads the same as the year end before it', async () => {
    const w = await world();
    const { balanceValueOf } = await w.load('shared/core/format/display-value.js');
    const { retirementDay } = await w.load('shared/core/projection/retirement-row.js');
    const rows = [0, 1, 2].map((year) => ({ year, investable: 1000 + year, total: 2000 + year }));
    const path = rows.map((r) => ({ ...r, cumFactor: Math.pow(1.04, r.year), endFactor: Math.pow(1.04, r.year + 1) }));
    for (const set of [rows, path]) {
      const day = retirementDay(set, 2);
      c.expect(balanceValueOf('real', 3, day.investable, day)).toBe(balanceValueOf('real', 3, set[1].investable, set[1]));
      c.expect(balanceValueOf('real', 3, day.total, day)).toBe(balanceValueOf('real', 3, set[1].total, set[1]));
    }
    // retiring in year 0: the first row's own year end
    const first = retirementDay(rows, 0);
    c.expect(balanceValueOf('real', 3, first.total, first)).toBe(2000 / Math.pow(1.03, 1));
  });

  it('a path row carries the price its year ends at: the next row\'s', async () => {
    const w = await world();
    await w.setState({});
    const { simulateHistoricalWith } = await w.load('shared/core/projection/runs.js');
    const { HIST } = await w.load('shared/core/projection/historical-data.js');
    const i = HIST.findIndex((r) => r[0] === 1946);
    const rows = simulateHistoricalWith(await w.ctx({ taxFactors: [] }), (y) => HIST[i + y]).rows;
    c.expect(rows[0].cumFactor).toBe(1);
    c.expect(rows[0].endFactor).toBe(1 + HIST[i][2] / 100);
    c.expect(rows.slice(0, -1).every((r, k) => r.endFactor === rows[k + 1].cumFactor)).toBe(true);
  });

  it('money that only keeps up with inflation shows what was left on the day it was spent', async () => {
    const w = await world();
    const { balanceValueOf, displayValueOf } = await w.load('shared/core/format/display-value.js');
    // 1,000,000 less 30,000 on 1 January, growing at the 2.5% inflation: 994,250 at the year's end is 970,000 of today's dollars
    near(balanceValueOf('real', 2.5, 970000 * 1.025, { year: 0 }), 970000, 1e-6);
    near(displayValueOf('real', 2.5, 30000, 0), 30000, 0);
    near(balanceValueOf('real', 0, 970000, { year: 7 }), 970000, 0);
  });
});
