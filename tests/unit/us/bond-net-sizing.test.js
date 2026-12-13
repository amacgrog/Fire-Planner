// The reserve's net sizing and cap (bond reserve Step 5): the inputs (Task 1: normalization, the readers, the plan fingerprints, the Monte Carlo seed); Task 3 adds the engine cases.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();

it('normalizeState reads bondSizing: only "net" stays, everything else is "gross"', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  c.expect(normalizeState({}).bondSizing).toBe('gross');
  c.expect(normalizeState({ bondSizing: 'x' }).bondSizing).toBe('gross');
  c.expect(normalizeState({ bondSizing: null }).bondSizing).toBe('gross');
  c.expect(normalizeState({ bondSizing: 'net' }).bondSizing).toBe('net');
});

it('normalizeState reads bondCapPct: missing 0, rounded, clamped 0-50, bad values 0', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  c.expect(normalizeState({}).bondCapPct).toBe(0);
  c.expect(normalizeState({ bondCapPct: '22.6' }).bondCapPct).toBe(23);
  c.expect(normalizeState({ bondCapPct: -3 }).bondCapPct).toBe(0);
  c.expect(normalizeState({ bondCapPct: 80 }).bondCapPct).toBe(50);
  c.expect(normalizeState({ bondCapPct: 'x' }).bondCapPct).toBe(0);
  c.expect(normalizeState({ bondCapPct: '' }).bondCapPct).toBe(0);
});

it('getBondCapPct and bondSizingNet read the inputs', async () => {
  const w = await world();
  const { getBondCapPct, bondSizingNet } = await w.load('shared/core/projection/year-factors.js');
  c.expect(getBondCapPct({})).toBe(0);
  c.expect(getBondCapPct({ bondCapPct: 25 })).toBe(25);
  c.expect(bondSizingNet({})).toBe(false);
  c.expect(bondSizingNet({ bondSizing: 'net' })).toBe(true);
});

it('the plan fingerprints count sizing and cap only away from their defaults and only with a reserve', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { planFingerprintJson, historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const base = normalizeState({ bondYears: 2 });
  const { bondSizing, bondCapPct, ...noKeys } = base;
  c.expect(bondSizing).toBe('gross');
  c.expect(bondCapPct).toBe(0);
  c.expect(planFingerprintJson(base)).toBe(planFingerprintJson(noKeys));
  c.expect(historyPlanFingerprint(base)).toBe(historyPlanFingerprint(noKeys));
  for (const on of [{ bondSizing: 'net' }, { bondCapPct: 25 }]) {
    c.expect(planFingerprintJson({ ...base, ...on })).not.toBe(planFingerprintJson(base));
    c.expect(historyPlanFingerprint({ ...base, ...on })).not.toBe(historyPlanFingerprint(base));
  }
  const bare = { ...base, bondYears: 0 };
  for (const on of [{ bondSizing: 'net' }, { bondCapPct: 25 }]) {
    c.expect(planFingerprintJson({ ...bare, ...on })).toBe(planFingerprintJson(bare));
    c.expect(historyPlanFingerprint({ ...bare, ...on })).toBe(historyPlanFingerprint(bare));
  }
});

it('monteCarloSeed ignores bondSizing and bondCapPct', async () => {
  const w = await world();
  const s = await w.setState({});
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  c.expect(monteCarloSeed(2026, 500, { ...s, bondSizing: 'net', bondCapPct: 25 })).toBe(monteCarloSeed(2026, 500, { ...s, bondSizing: 'gross', bondCapPct: 0 }));
  const { bondSizing, bondCapPct, ...noKeys } = s;
  c.expect(monteCarloSeed(2026, 500, s)).toBe(monteCarloSeed(2026, 500, noKeys));
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(28);
});
