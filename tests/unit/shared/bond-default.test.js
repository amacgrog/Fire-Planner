// The retirement bond reserve's default size per country: US 2 years, Canada 5 (bond reserve Step 0b).
import { it, expect, inject } from 'vitest';
import { world } from '../helpers/world.js';

const country = inject('country');
// US lowered to 2 in Step 0b; Canada keeps 5 until roadmap Step 6.
const EXPECTED = country === 'us' ? 2 : 5;

it('defaults carry the country default bondYears', async () => {
  const w = await world();
  const { defaults } = await w.load(`${country}/core/inputs/defaults.js`);
  expect(defaults.bondYears).toBe(EXPECTED);
});

it('a save with no bondYears loads at the country default', async () => {
  const w = await world();
  const state = await w.setState({});
  expect(state.bondYears).toBe(EXPECTED);
});

it('getBondYears falls back to 5 for a non-number in both countries', async () => {
  const w = await world();
  const { getBondYears } = await w.load('shared/core/projection/year-factors.js');
  expect(getBondYears({})).toBe(5);
  expect(getBondYears({ bondYears: 'x' })).toBe(5);
});
