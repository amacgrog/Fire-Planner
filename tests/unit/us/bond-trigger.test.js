// The bucket strategy's down-market trigger (bond reserve Step 3): the input (Task 1: normalization, the reader, the plan fingerprints, the Monte Carlo seed); Task 3 adds the engine.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const crash = (order) => ({ kind: 'crash', order, crashes: [{ age: 62, drop: 75, fallYears: 2, recoverPct: 100, recoverYears: 2, inflation: 30, bondReturn: 20 }] });

it('normalizeState reads bondDrawdownPct: missing 0, rounded, clamped 0-50, bad values 0', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  c.expect(normalizeState({}).bondDrawdownPct).toBe(0);
  c.expect(normalizeState({ bondDrawdownPct: '12.4' }).bondDrawdownPct).toBe(12);
  c.expect(normalizeState({ bondDrawdownPct: -3 }).bondDrawdownPct).toBe(0);
  c.expect(normalizeState({ bondDrawdownPct: 80 }).bondDrawdownPct).toBe(50);
  c.expect(normalizeState({ bondDrawdownPct: 'x' }).bondDrawdownPct).toBe(0);
  c.expect(normalizeState({ bondDrawdownPct: '' }).bondDrawdownPct).toBe(0);
  c.expect(normalizeState({ bondDrawdownPct: null }).bondDrawdownPct).toBe(0);
});

it('getBondDrawdownPct: no key 0, 10 stays 10', async () => {
  const w = await world();
  const { getBondDrawdownPct } = await w.load('shared/core/projection/year-factors.js');
  c.expect(getBondDrawdownPct({})).toBe(0);
  c.expect(getBondDrawdownPct({ bondDrawdownPct: 10 })).toBe(10);
});

it('the plan fingerprints count the threshold only away from 0, the end-value plan only in a bucket-order scenario', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { planFingerprintJson, historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const base = normalizeState({ bondYears: 2 });
  const { bondDrawdownPct, ...noKey } = base;
  c.expect(bondDrawdownPct).toBe(0);
  c.expect(planFingerprintJson(base)).toBe(planFingerprintJson(noKey));
  c.expect(historyPlanFingerprint(base)).toBe(historyPlanFingerprint(noKey));
  const on = { ...base, bondDrawdownPct: 10 };
  c.expect(planFingerprintJson(on)).toBe(planFingerprintJson(base));
  c.expect(historyPlanFingerprint(on)).not.toBe(historyPlanFingerprint(base));
  const bare = { ...base, bondYears: 0, bridgeBondYears: 0 };
  c.expect(historyPlanFingerprint({ ...bare, bondDrawdownPct: 10 })).not.toBe(historyPlanFingerprint(bare));
  const bucket = { ...base, marketScenario: crash('bucket') };
  c.expect(planFingerprintJson({ ...bucket, bondDrawdownPct: 10 })).not.toBe(planFingerprintJson(bucket));
  c.expect(historyPlanFingerprint({ ...bucket, bondDrawdownPct: 10 })).not.toBe(historyPlanFingerprint(bucket));
  const std = { ...base, marketScenario: crash('standard') };
  c.expect(planFingerprintJson({ ...std, bondDrawdownPct: 10 })).toBe(planFingerprintJson(std));
  c.expect(historyPlanFingerprint({ ...std, bondDrawdownPct: 10 })).not.toBe(historyPlanFingerprint(std));
});

it('monteCarloSeed ignores bondDrawdownPct', async () => {
  const w = await world();
  const s = await w.setState({});
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  c.expect(monteCarloSeed(2026, 500, { ...s, bondDrawdownPct: 10 })).toBe(monteCarloSeed(2026, 500, { ...s, bondDrawdownPct: 0 }));
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(20);
});
