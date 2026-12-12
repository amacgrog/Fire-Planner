// The bond reserve's glide input (bond reserve Step 2, Task 1): normalization, the reader, the plan fingerprint and the Monte Carlo seed.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

it('normalizeState reads bondGlideYears: missing 0, rounded, clamped 0-15, bad values 0', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  expect(normalizeState({}).bondGlideYears).toBe(0);
  expect(normalizeState({ bondGlideYears: '7.6' }).bondGlideYears).toBe(8);
  expect(normalizeState({ bondGlideYears: -3 }).bondGlideYears).toBe(0);
  expect(normalizeState({ bondGlideYears: 40 }).bondGlideYears).toBe(15);
  expect(normalizeState({ bondGlideYears: 'x' }).bondGlideYears).toBe(0);
  expect(normalizeState({ bondGlideYears: '' }).bondGlideYears).toBe(0);
  expect(normalizeState({ bondGlideYears: null }).bondGlideYears).toBe(0);
});

it('getBondGlideYears: no key 0, 5 stays 5', async () => {
  const w = await world();
  const { getBondGlideYears } = await w.load('shared/core/projection/year-factors.js');
  expect(getBondGlideYears({})).toBe(0);
  expect(getBondGlideYears({ bondGlideYears: 5 })).toBe(5);
});

it('the plan fingerprint counts the glide only away from 0 and with a reserve', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { planFingerprintJson } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const base = normalizeState({ bondYears: 2 });
  const { bondGlideYears, ...noKey } = base;
  expect(bondGlideYears).toBe(0);
  expect(planFingerprintJson(base)).toBe(planFingerprintJson(noKey));
  expect(planFingerprintJson({ ...base, bondGlideYears: 5 })).not.toBe(planFingerprintJson(base));
  const none = { ...base, bondYears: 0 };
  expect(planFingerprintJson({ ...none, bondGlideYears: 5 })).toBe(planFingerprintJson(none));
});

it('monteCarloSeed ignores bondGlideYears', async () => {
  const w = await world();
  const s = await w.setState({});
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  expect(monteCarloSeed(2026, 500, { ...s, bondGlideYears: 5 })).toBe(monteCarloSeed(2026, 500, { ...s, bondGlideYears: 0 }));
});
