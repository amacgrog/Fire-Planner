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

it('a state with no bondYears reads the default of the world', async () => {
  const w = await world();
  const { defaults } = await w.load(`${country}/core/inputs/defaults.js`);
  const state = await w.setState({});
  expect(state.bondYears).toBe(defaults.bondYears);
});

// US (bond reserve Step 6): a save without the key was made at the old default, so it loads at 2, whatever the default now is.
it.runIf(country === 'us')('a save with no bondYears loads at the pre-Step-6 default', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  expect(normalizeState({}, { save: true }).bondYears).toBe(2);
});

it('getBondYears falls back to 5 for a non-number in both countries', async () => {
  const w = await world();
  const { getBondYears } = await w.load('shared/core/projection/year-factors.js');
  expect(getBondYears({})).toBe(5);
  expect(getBondYears({ bondYears: 'x' })).toBe(5);
});
