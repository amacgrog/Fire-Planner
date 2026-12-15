import { describe, it, expect } from 'vitest';
import { world } from '../helpers/world.js';

// Bond reserve Step 6 (spec "What the build changes", the save migration): a save reads the four bond reserve keys it lacks at
// their values from before Step 6 (2 / 0 / 0 / 0). The end-to-end load path (a stored plan staying fresh) is covered by
// tests/legacy_state.js's stored-plan cases.
const MIG = 'us/core/inputs/bond-defaults-migration.js';
const NORM = 'us/ui/inputs/normalize-state.js';
const four = (s) => [s.bondYears, s.bondGlideYears, s.bondDrawdownPct, s.bondCapPct];

describe('the save migration of the bond reserve defaults (US)', () => {
  it('save without the keys reads the old values', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    expect(four(normalizeState({ ageA: 40 }, { save: true }))).toStrictEqual([2, 0, 0, 0]);
  });

  it('explicit values kept', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    expect(four(normalizeState({ bondYears: 3, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 }, { save: true }))).toStrictEqual([3, 0, 0, 0]);
    expect(four(normalizeState({ bondYears: 4, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 }, { save: true }))).toStrictEqual([4, 5, 10, 20]);
  });

  it('the real old save', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    const { bondKeysLacking } = await w.load(MIG);
    expect(four(normalizeState({ bondYears: 2 }, { save: true }))).toStrictEqual([2, 0, 0, 0]);
    expect(bondKeysLacking({ bondYears: 2 })).toStrictEqual(['bondGlideYears', 'bondDrawdownPct', 'bondCapPct']);
  });

  it('partial save', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    const { bondKeysLacking } = await w.load(MIG);
    expect(four(normalizeState({ bondGlideYears: 7 }, { save: true }))).toStrictEqual([2, 7, 0, 0]);
    expect(bondKeysLacking({ bondGlideYears: 7 })).toStrictEqual(['bondYears', 'bondDrawdownPct', 'bondCapPct']);
  });

  it('junk in the three is lacking', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    const { bondKeysLacking } = await w.load(MIG);
    const raw = { bondYears: 3, bondGlideYears: null, bondDrawdownPct: 'x', bondCapPct: '' };
    expect(bondKeysLacking(raw)).toStrictEqual(['bondGlideYears', 'bondDrawdownPct', 'bondCapPct']);
    expect(four(normalizeState(raw, { save: true }))).toStrictEqual([3, 0, 0, 0]);
  });

  it('junk bondYears is left alone', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    const { bondKeysLacking } = await w.load(MIG);
    for (const v of [null, '', 'x']) {
      expect(bondKeysLacking({ bondYears: v }).includes('bondYears')).toBe(false);
      expect(normalizeState({ bondYears: v }, { save: true }).bondYears).toBe(normalizeState({ bondYears: v }).bondYears);
    }
    // A present key, even undefined, is not lacking (bondYears lacks only when absent).
    expect(bondKeysLacking({ bondYears: undefined })).toStrictEqual(['bondGlideYears', 'bondDrawdownPct', 'bondCapPct']);
  });

  it('a null save with the option reads the defaults, and a null option does not throw', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    const { defaults } = await w.load('us/core/inputs/defaults.js');
    expect(four(normalizeState(null, { save: true }))).toStrictEqual(four(defaults));
    expect(four(normalizeState({ ageA: 40 }, null))).toStrictEqual(four(defaults));
  });

  it('no option, no migration', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    const { defaults } = await w.load('us/core/inputs/defaults.js');
    expect(four(normalizeState({ ageA: 40 }))).toStrictEqual(four(defaults));
  });

  it('raw not written', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    const { bondKeysLacking, migrateSaveBondDefaults, PRE_STEP6_BOND } = await w.load(MIG);
    const raw = { ageA: 40, bondGlideYears: null };
    normalizeState(raw, { save: true });
    const migrated = migrateSaveBondDefaults(raw);
    expect(raw).toStrictEqual({ ageA: 40, bondGlideYears: null });
    expect(migrated).toStrictEqual({ ageA: 40, bondGlideYears: 0, bondYears: 2, bondDrawdownPct: 0, bondCapPct: 0 });
    expect(migrateSaveBondDefaults(null)).toBe(null);
    expect(bondKeysLacking(null)).toStrictEqual([]);
    expect(bondKeysLacking([])).toStrictEqual([]);
    expect(PRE_STEP6_BOND).toStrictEqual({ bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 });
    expect(Object.isFrozen(PRE_STEP6_BOND)).toBe(true);
  });

  // Review Focus 5: the plan-load sites set the note's flag (bond-defaults-flag.js), which in plain Node has no storage and must not throw.
  it('a plan load in plain Node sets the flag without error', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    const flag = await w.load('us/ui/inputs/bond-defaults-flag.js');
    expect(flag.bondOfferPending).toBe(false);
    expect(four(normalizeState({ bondYears: 2 }, { save: true, plan: 'boot' }))).toStrictEqual([2, 0, 0, 0]);
    expect(flag.bondOfferPending).toBe(true);
    // 'boot' with nothing lacking leaves the flag; 'load' sets it from what the save lacked.
    normalizeState({ bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 }, { save: true, plan: 'boot' });
    expect(flag.bondOfferPending).toBe(true);
    normalizeState({ bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 }, { save: true, plan: 'load' });
    expect(flag.bondOfferPending).toBe(false);
    // No plan site (the comparison, an import): the flag is untouched.
    normalizeState({ bondYears: 2 }, { save: true });
    expect(flag.bondOfferPending).toBe(false);
    normalizeState({ bondYears: 2 }, { save: true, plan: 'load' });
    expect(flag.bondOfferPending).toBe(true);
  });

  it('the fingerprint holds the old values', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    const { planFingerprintJson } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
    const body = JSON.parse(planFingerprintJson(normalizeState({ bondYears: 2 }, { save: true })));
    expect(body.bondYears).toBe(2);
    expect('bondGlideYears' in body).toBe(false);
    expect('bondDrawdownPct' in body).toBe(false);
    expect('bondCapPct' in body).toBe(false);
  });
});

describe('the new US defaults (bond reserve Step 6, D6)', () => {
  it('a new plan reads the new defaults', async () => {
    const w = await world();
    const { normalizeState } = await w.load(NORM);
    const s = normalizeState(null);
    expect(four(s)).toStrictEqual([4, 5, 10, 20]);
    expect(s.bondSizing).toBe('gross');
  });

  it('a partial patch is not migrated', async () => {
    const w = await world();
    const state = await w.setState({ ageA: 45 });
    expect(four(state)).toStrictEqual([4, 5, 10, 20]);
  });

  it("Reset's source holds the four literals", async () => {
    const w = await world();
    const { defaults } = await w.load('us/core/inputs/defaults.js');
    expect(four(defaults)).toStrictEqual([4, 5, 10, 20]);
    expect(defaults.bondSizing).toBe('gross');
  });
});
