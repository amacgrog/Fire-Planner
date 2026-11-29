// The US after-tax end value (afterTaxEndValueUS) subtracts the Loans list's balances still owed in the plan's last year
// (sim.estate.loans, the last row's loanBalance); the mortgage was already out of homeEquity.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 5;
const c = makeCounter();
const SOLVER = 'us/core/cliff-plan/solver.js';

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// A short single plan (60 to 80) with one amortized loan of the given term.
const SHORT = { singlePerson: true, ageA: 60, lifeExpectancyA: 80, retireAgeA: 60 };
async function runWithLoan(term, extra = {}) {
  const w = await world();
  const { DYN } = await w.load('us/core/inputs/dyn.js');
  await w.setState({ ...SHORT, ...extra, loans: [{ ...DYN.loans.fresh(), principal: 50000, balance: 50000, rate: 5, term }] });
  const e = await engine(w);
  return e.simulateRaw(60, 60);
}

it('a hand-built estate: loans owed lower the end value by exactly that much', async () => {
  const w = await world();
  const { afterTaxEndValueUS } = await w.load(SOLVER);
  const ctx = await w.ctx();
  const sim = (loans) => ({
    rows: [{ year: 0 }],
    estate: { traditional: 0, roth: 100, taxable: 200, cash: 50, homeEquity: 1000, profile: {}, lastGain: 0, lastTrad: 0, loans },
  });
  c.expect(afterTaxEndValueUS(ctx, sim(0)) - afterTaxEndValueUS(ctx, sim(300))).toBe(300);
});

it('a loan that outlives the plan: the estate carries its last-year balance', async () => {
  const sim = await runWithLoan(30);
  const last = sim.rows[sim.rows.length - 1].loanBalance;
  c.expect(last > 0).toBe(true);
  c.expect(sim.estate.loans).toBe(last);
});

it('a loan paid off before the end: nothing owed', async () => {
  const sim = await runWithLoan(5);
  c.expect(sim.estate.loans).toBe(0);
});

it('survivor modeling: loans are paid off in the death year, nothing owed at the end', async () => {
  const sim = await runWithLoan(30, {
    singlePerson: false, ageB: 60, lifeExpectancyB: 80, retireAgeB: 60,
    survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 70,
  });
  c.expect(sim.estate.loans).toBe(0);
});
