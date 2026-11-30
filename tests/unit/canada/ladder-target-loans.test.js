// The projected-expense reader (the bond ladder's build target, currentExpense, retirementExpense) counts the Loans list's scheduled
// payments and leaves out a future home's purchase cash, as the kept reserve's reserveSpend does.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 7;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// A single plan retiring in year 5 with a two-year build window (years 5 and 6).
const BASE = { singlePerson: true, ageA: 50, retireAgeA: 55, lifeExpectancyA: 90, bondYears: 2, bondStart: 'build' };

async function run(patch, loanTerm = null, ages = [55, 55]) {
  const w = await world();
  const { DYN } = await w.load('canada/core/inputs/dyn.js');
  const loans = loanTerm === null ? [] : [{ ...DYN.loans.fresh(), principal: 50000, balance: 50000, rate: 5, term: loanTerm }];
  await w.setState({ ...BASE, ...patch, loans });
  let payments = null;
  if (loanTerm !== null) {
    const { loanSchedules } = await w.load('shared/core/income/spending-and-loans.js');
    payments = loanSchedules(await w.ctx())[0].payments;
  }
  const e = await engine(w);
  return { sim: e.simulateRaw(ages[0], ages[1]), payments };
}

it('a loan paying through the window adds exactly its payments to ladderTarget', async () => {
  const none = (await run({})).sim;
  const t5 = none.retirementExpense;
  const t6 = (await run({ retireAgeA: 56 }, null, [56, 56])).sim.retirementExpense;
  const { sim: withLoan, payments: p } = await run({}, 10);
  c.expect(withLoan.ladderTarget).toBe((0 + (t5 + p[5])) + (t6 + p[6]));
});
it('retirementExpense adds the retirement year payment', async () => {
  const t5 = (await run({})).sim.retirementExpense;
  const { sim: withLoan, payments: p } = await run({}, 10);
  c.expect(withLoan.retirementExpense).toBe(t5 + p[5]);
});
it('currentExpense adds year 0 payment', async () => {
  const none = (await run({})).sim;
  const { sim: withLoan, payments: p } = await run({}, 10);
  c.expect(withLoan.currentExpense).toBe(none.currentExpense + p[0]);
});
it('a loan paid off before retirement leaves the target alone', async () => {
  const none = (await run({})).sim;
  const { sim: paid } = await run({}, 3);
  c.expect(paid.ladderTarget).toBe(none.ladderTarget);
  c.expect(paid.retirementExpense).toBe(none.retirementExpense);
});
it('a purchase in the window leaves ladderTarget alone whatever its closing costs', async () => {
  // loanPrincipal is price less down payment, so closing costs change only purchaseCash.
  // Non-regression: the reader never sees the FHSA, so an FHSA balance changes nothing it reads.
  const buy = { tenure: 'rentThenBuy', buyAge: 55, buyCash: false, fhsa: 20000 };
  const close0 = (await run({ ...buy, buyClosingPct: 0 })).sim;
  const close4 = (await run({ ...buy, buyClosingPct: 4 })).sim;
  c.expect(close4.ladderTarget).toBe(close0.ladderTarget);
});
it('a purchase in year 0 leaves currentExpense alone', async () => {
  const buy = { tenure: 'rentThenBuy', buyAge: 50, buyCash: false, fhsa: 20000 };
  const close0 = (await run({ ...buy, buyClosingPct: 0 })).sim;
  const close4 = (await run({ ...buy, buyClosingPct: 4 })).sim;
  c.expect(close4.currentExpense).toBe(close0.currentExpense);
});
