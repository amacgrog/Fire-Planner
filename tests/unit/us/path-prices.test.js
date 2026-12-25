// Rent, property tax, home insurance and pay on a path whose inflation is not the plan's (a historical start, a Monte Carlo path):
// their typed growth is nominal at the plan's inflation, so they move with the path's price level over the plan's. The normal
// projection is unchanged. Expected figures are worked out by hand.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const BASE = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, taxable: 5000000, spending: 0, inflation: 2.5, maintenance: 0,
  healthcare: 0, medicareYearly: 0, acaEnabled: false, stateTax: 'tx', children: [], incomeGrowth: 3, rentGrowth: 3, propertyTaxGrowth: 3, homeInsuranceGrowth: 4,
};
const run = async (patch, inflation) => {
  const w = await world();
  await w.setState({ ...BASE, ...patch });
  const e = await engine(w);
  return (inflation === undefined ? e.simulateRaw() : e.simulateHistoricalRaw((y) => [2000 + y, 5, inflation, 3, 3])).rows;
};
const near = (a, b) => expect.soft(Math.abs(a - b) <= 1e-6, `${a} vs ${b}`).toBe(true);
// Three years of 10% against three of 2.5%.
const R3 = Math.pow(1.1 / 1.025, 3);

it('rent follows the path', async () => {
  const RENT = { tenure: 'rent', rent: 2000 };
  near((await run(RENT))[3].housing, 24000 * Math.pow(1.03, 3));
  near((await run(RENT, 10))[3].housing, 24000 * Math.pow(1.03, 3) * R3);
  near((await run(RENT, 2.5))[3].housing, 24000 * Math.pow(1.03, 3));
  expect((await run(RENT, 10))[0].housing).toBe(24000);
});

it('property tax and insurance follow the path, a fixed mortgage payment does not', async () => {
  const OWN = { tenure: 'own', homeValue: 500000, propertyTax: 6000, homeInsurance: 2000, mortgage: 0, mortgagePrincipal: 0 };
  const costs = 6000 * Math.pow(1.03, 3) + 2000 * Math.pow(1.04, 3);
  near((await run(OWN))[3].housing, costs);
  near((await run(OWN, 10))[3].housing, costs * R3);
  const LOAN = { ...OWN, mortgage: 200000, mortgagePrincipal: 200000, mortgageRate: 5, mortgageYears: 30 };
  near((await run(LOAN, 10))[3].housing - (await run(LOAN))[3].housing, costs * (R3 - 1));
});

it('pay follows the path', async () => {
  const PAY = { tenure: 'rent', rent: 0, retireAgeA: 66, incomeA: 100000, incomeKindA: 'wages' };
  near((await run(PAY))[3].wages, 100000 * Math.pow(1.03, 3));
  near((await run(PAY, 10))[3].wages, 100000 * Math.pow(1.03, 3) * R3);
});
