// The plan fingerprint in core/: planFingerprintJson keeps the saved plans' values, historyPlanFingerprint reads the engine's inputs raw.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { createRequire } from 'node:module';

const { PRE_STEP6_BOND } = createRequire(import.meta.url)('../../helpers/pre-step6-bond.js');

const PATCHES = [
  [{}, '4096101906'],
  [{ bondStart: 'held', bondTradPct: 60, bridgeBondYears: 4, withdrawalTiming: 'end' }, '2979721580'],
  [{ singlePerson: true, ssWidowed: true, ssSurvivorStartAge: 62 }, '3388609087'],
];

async function load() {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { fnv1a32 } = await w.load('shared/core/format/hash.js');
  const fp = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  return { normalizeState, fnv1a32, ...fp };
}

it('planFingerprintJson hashes to the values the card stored before the move', async () => {
  const { normalizeState, fnv1a32, planFingerprintJson } = await load();
  const base = normalizeState({ ...PRE_STEP6_BOND, bondYears: 5 }); // recorded at the old default of 5 reserve years (bond reserve Step 0b); the other bond settings before Step 6 (bond reserve Step 6)
  for (const [patch, hash] of PATCHES) expect(String(fnv1a32(planFingerprintJson(normalizeState({ ...base, ...patch }))))).toBe(hash);
});

it('planFingerprintJson leaves out the stored plan', async () => {
  const { normalizeState, planFingerprintJson } = await load();
  const base = normalizeState({});
  const withPlan = { ...base, storedPlan: { madeFor: 'x', anything: 1 } };
  expect(planFingerprintJson(withPlan)).toBe(planFingerprintJson(base));
});

it('historyPlanFingerprint ignores key order, at the top level and in a list row', async () => {
  const { normalizeState, historyPlanFingerprint } = await load();
  const row = { name: 'Bonus', amount: 1000, startAge: 50 };
  const a = { ...normalizeState({}), incomeChanges: [{ ...row }] };
  const rev = (o) => Object.fromEntries(Object.keys(o).reverse().map((k) => [k, o[k]]));
  const b = rev({ ...a, incomeChanges: [rev(row)] });
  expect(Object.keys(b)[0]).not.toBe(Object.keys(a)[0]);
  expect(historyPlanFingerprint(b)).toBe(historyPlanFingerprint(a));
});

it('historyPlanFingerprint sees an unrounded value and ssLateStartEnabled', async () => {
  const { normalizeState, historyPlanFingerprint } = await load();
  const base = normalizeState({});
  expect(historyPlanFingerprint({ ...base, bondTradPct: 60 })).not.toBe(historyPlanFingerprint({ ...base, bondTradPct: 60.4 }));
  expect(historyPlanFingerprint({ ...base, ssLateStartEnabled: true })).not.toBe(historyPlanFingerprint({ ...base, ssLateStartEnabled: false }));
});
