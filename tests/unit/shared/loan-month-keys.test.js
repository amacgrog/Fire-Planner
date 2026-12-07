// Months PR 3: a loan's startMonth and the top-level buyMonth: their normalization and their hash rules
// (normalizeLists, planStartValue / prunePlanStartKeys, withoutInertListKeys).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const CAR = { name: '', principal: 20000, balance: 99999, rate: 6, term: 5, extra: 0 };
const BASE = { ageA: 50, ageB: 50 };

const loanOf = async (w, row) => (await w.setState({ ...BASE, loans: [row] })).loans[0];

it('a fixed-term loan with a start age keeps a valid startMonth', async () => {
  const w = await world();
  expect((await loanOf(w, { ...CAR, startAge: 53, startMonth: 7 })).startMonth).toBe(7);
  expect((await loanOf(w, { ...CAR, startAge: 53, startMonth: '7' })).startMonth).toBe(7);
  for (const bad of [1, 13, 2.5, 'x', null]) expect('startMonth' in (await loanOf(w, { ...CAR, startAge: 53, startMonth: bad }))).toBe(false);
});

it('startMonth is dropped on a revolving row, on a row without a start age, and endMonth is never stored', async () => {
  const w = await world();
  expect('startMonth' in (await loanOf(w, { ...CAR, type: 'revolving', startAge: 53, startMonth: 7 }))).toBe(false);
  expect('startMonth' in (await loanOf(w, { ...CAR, startMonth: 7 }))).toBe(false);
  const l = await loanOf(w, { ...CAR, startAge: 53, startMonth: 7, endMonth: 5 });
  expect('endMonth' in l).toBe(false);
  expect(l.startMonth).toBe(7);
});

it('buyMonth is stored whatever the tenure, a numeric string as its number, and invalid values are dropped', async () => {
  const w = await world();
  for (const tenure of ['own', 'rentThenBuy']) expect((await w.setState({ tenure, buyMonth: 7 })).buyMonth).toBe(7);
  expect((await w.setState({ buyMonth: '7' })).buyMonth).toBe(7);
  for (const bad of [1, 13, 'x']) expect('buyMonth' in (await w.setState({ buyMonth: bad }))).toBe(false);
  const s = await w.setState({ buyMonth: 7, planStartMonth: undefined });
  expect(s.buyMonth).toBe(7);
  expect('planStartMonth' in s).toBe(false);
});

it('withoutInertListKeys keeps startMonth with a live start age and drops it with an inert one', async () => {
  const w = await world();
  const { withoutInertListKeys: strip } = await w.load('shared/core/inputs/lists.js');
  const row = { ...CAR, startAge: 53, startMonth: 7 };
  expect(strip({ ageA: 50, loans: [row] }).loans[0].startMonth).toBe(7);
  const late = strip({ ageA: 55, loans: [row] }).loans[0];
  expect('startMonth' in late).toBe(false);
  expect('startAge' in late).toBe(false);
  const card = strip({ ageA: 50, loans: [{ ...row, type: 'revolving' }] }).loans[0];
  expect('startMonth' in card).toBe(false);
  if (w.country === 'us') {
    const named = strip({ ageA: 50, loans: [row], otherAssets: [{ loan: 0 }] }).loans[0];
    expect('startMonth' in named).toBe(false);
    expect('startAge' in named).toBe(false);
  }
});

it('withoutInertListKeys drops buyMonth unless the tenure is rentThenBuy', async () => {
  const w = await world();
  const { withoutInertListKeys: strip } = await w.load('shared/core/inputs/lists.js');
  expect('buyMonth' in strip({ tenure: 'own', buyMonth: 7, loans: [] })).toBe(false);
  expect(strip({ tenure: 'rentThenBuy', buyMonth: 7, loans: [] }).buyMonth).toBe(7);
});

it('seeds: no month keys without a month, an inert month hashes as none, a live one differs', async () => {
  const w = await world();
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  const seed = async (patch) => monteCarloSeed(2026, 500, await w.setState({ ...BASE, tenure: 'own', ...patch }));
  const plain = await w.setState({ ...BASE, tenure: 'own', loans: [{ ...CAR, startAge: 53 }] });
  expect('startMonth' in plain.loans[0]).toBe(false);
  expect('buyMonth' in plain).toBe(false);
  const base = await seed({ loans: [{ ...CAR, startAge: 53 }] });
  expect(await seed({ loans: [{ ...CAR, startAge: 53 }], buyMonth: 7 })).toBe(base);
  expect(await seed({ ageA: 55, loans: [{ ...CAR, startAge: 53, startMonth: 7 }] })).toBe(await seed({ ageA: 55, loans: [{ ...CAR, startAge: 53 }] }));
  expect(await seed({ loans: [{ ...CAR, startAge: 53, startMonth: 7 }] })).not.toBe(base);
  // A live buy month (rent then buy) changes the seed.
  expect(await seed({ tenure: 'rentThenBuy', buyMonth: 7 })).not.toBe(await seed({ tenure: 'rentThenBuy' }));
});
