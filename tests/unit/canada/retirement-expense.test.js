// The nest egg tile's retirement spending (result.retirementExpense) is a full year of projected spending at retirement, whatever
// the bond years: with bondYears 0 it was the empty ladder's first tranche (undefined), with 0.5 half a year.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 3;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const BASE = { retireAgeA: 50, retireAgeB: 50, bondStart: 'build', bridgeBondYears: 0 };

// A run at the given bond years; the reference is bondYears 1, whose one whole tranche is that year's projected expense.
async function run(bondYears) {
  const w = await world();
  await w.setState({ ...BASE, bondYears });
  const e = await engine(w);
  return e.simulateRaw(50, 50);
}

it('bondYears 0 reads a full year of retirement spending', async () => {
  const ref = (await run(1)).ladderTarget;
  c.expect((await run(0)).retirementExpense).toBe(ref);
});

it('bondYears 0.5 reads a full year, not half', async () => {
  const ref = (await run(1)).ladderTarget;
  c.expect((await run(0.5)).retirementExpense).toBe(ref);
});

it('bondYears 3 is unchanged', async () => {
  const ref = (await run(1)).ladderTarget;
  c.expect((await run(3)).retirementExpense).toBe(ref);
});
