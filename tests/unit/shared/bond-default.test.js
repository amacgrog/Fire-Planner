// The retirement bond reserve's default size per country: 4 years in both (US: bond reserve Step 6; Canada: V196).
import { it, expect, inject } from 'vitest';
import { world } from '../helpers/world.js';

const country = inject('country');
const EXPECTED = 4;

it('defaults carry the country default bondYears', async () => {
  const w = await world();
  const { defaults } = await w.load(`${country}/core/inputs/defaults.js`);
  expect(defaults.bondYears).toBe(EXPECTED);
  expect([defaults.bondGlideYears, defaults.bondDrawdownPct, defaults.bondCapPct, defaults.bondSizing]).toStrictEqual([5, 10, 20, 'gross']);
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

// Canada (V196): the same, at five years kept for life; a value the save has is kept, and a plan that is not a save reads the new defaults.
it.runIf(country === 'canada')('a save without the reserve keys keeps the older defaults', async () => {
  const w = await world();
  const { normalizeState } = await w.load('canada/core/inputs/normalize-state.js');
  const of = (s) => [s.bondYears, s.bondGlideYears, s.bondDrawdownPct, s.bondCapPct];
  const raw = Object.freeze({ spending: 50000 });
  expect(of(normalizeState(raw, { save: true }))).toStrictEqual([5, 0, 0, 0]);
  expect(of(normalizeState({ bondYears: 3, bondGlideYears: 4, bondDrawdownPct: '', bondCapPct: null }, { save: true }))).toStrictEqual([3, 4, 0, 0]);
  // An unreadable size read as 5 before, and still does in a save.
  for (const junk of [null, '', 'x']) expect(of(normalizeState({ bondYears: junk }, { save: true }))).toStrictEqual([5, 0, 0, 0]);
  expect(of(normalizeState(raw))).toStrictEqual([4, 5, 10, 20]);
  expect(of(normalizeState(null, { save: true }))).toStrictEqual([4, 5, 10, 20]);
});

it('getBondYears falls back to 5 for a non-number in both countries', async () => {
  const w = await world();
  const { getBondYears } = await w.load('shared/core/projection/year-factors.js');
  expect(getBondYears({})).toBe(5);
  expect(getBondYears({ bondYears: 'x' })).toBe(5);
});
