// The bond reserve's glide (bond reserve Step 2) is US only: a Canada run with bondGlideYears patched into its inputs is the run without it.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

// A single retiree at 60 with a 5-year reserve held for life (years of bonds left long after a US glide would have ended).
const HH = {
  singlePerson: true, ageA: 60, retireAgeA: 62, lifeExpectancyA: 90, taxable: 300000, traditional: 1200000, roth: 100000,
  spending: 60000, bondYears: 5, province: 'on',
};

it('Canada ignores bondGlideYears: the standard and a historical run are the runs without it', async () => {
  const w = await world();
  const st = await w.setState(HH);
  const e = await engine(w);
  const { HIST } = await w.load('shared/core/projection/historical-data.js');
  const i = HIST.findIndex((h) => h[0] === 1970);
  const runs = () => ({ std: e.simulateRaw(), hist: e.simulateHistoricalRaw((y) => HIST[i + y]) });
  const off = runs();
  // The patch reaches the run's inputs: the store's state is the object setState returned.
  expect((await w.load('shared/core/store.js')).state).toBe(st);
  st.bondGlideYears = 5;
  expect(w.country).toBe('canada');
  const on = runs();
  // Not vacuous: the reserve is still held ten years after a five-year glide from the build would have ended.
  expect(off.std.rows[20].bonds > 0).toBe(true);
  expect(on.std).toStrictEqual(off.std);
  expect(on.hist).toStrictEqual(off.hist);
});
