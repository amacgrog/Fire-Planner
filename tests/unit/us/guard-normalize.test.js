import { describe, it, expect, vi } from 'vitest';
import { world } from '../helpers/world.js';

describe('normalizeState without a DOM (US)', () => {
  it('setState normalizes a patch', async () => {
    expect(typeof document).toBe('undefined');
    const w = await world();
    const state = await w.setState({ retireAgeA: 50 });
    expect(state.retireAgeA).toBe(50);
  });
});

// A hand-built stored plan (Batch 5 step 4a): the envelope, then the plan, with every key in order.
function validStoredPlan() {
  return {
    v: 1,
    plan: {
      intents: { 60: { kind: 'under', line: 'aca400', ret: 'H' }, 61: { kind: 'fill', line: 'irmaa1', ret: 'A' } },
      family: 'all',
      bracket: 22,
      bracketFrom: 24,
      orders: { 60: 'traditional' },
      splits: { 60: 'A', 61: 'B' },
      levers: { order: true, split: false },
      mult: [0.5, 1, 1.5],
      orderPhases: [0],
      conv: null,
    },
    objective: 'endValue',
    mult: [1, 1, 2],
    madeFor: 'abc',
    taxYear: 2026,
    summary: { gain: 1234.5, success: { hist: [0.9, null], mc: [0.8, 0.85] } },
  };
}

describe('the stored plan guard (US)', () => {
  it('a valid stored plan survives as the same object with unchanged JSON', async () => {
    const w = await world();
    const sp = validStoredPlan();
    const json = JSON.stringify(sp);
    const state = await w.setState({ storedPlan: sp });
    expect(state.storedPlan).toBe(sp);
    expect(JSON.stringify(state.storedPlan)).toBe(json);
  });

  // Batch 5 step 4c: a plan made before the order lever (levers, orders and orderPhases all null) is still valid.
  it('a V141 plan (levers, orders and orderPhases null) survives', async () => {
    const w = await world();
    const sp = validStoredPlan();
    sp.plan.levers = null;
    sp.plan.orders = null;
    sp.plan.orderPhases = null;
    const state = await w.setState({ storedPlan: sp });
    expect(state.storedPlan).toBe(sp);
  });

  // Batch 5 step 5b piece 3 (spec B0.4): a v1 plan saved before `conv` loads as a copy ending with `conv: null`; the raw input
  // is not written.
  it('a v1 plan without conv loads as a migrated copy (conv: null), the input untouched', async () => {
    const w = await world();
    const sp = validStoredPlan();
    delete sp.plan.conv;
    const json = JSON.stringify(sp);
    const state = await w.setState({ storedPlan: sp });
    expect(state.storedPlan === sp).toBe(false);
    expect(state.storedPlan.plan === sp.plan).toBe(false);
    expect(JSON.stringify(sp)).toBe(json);
    expect(Object.keys(state.storedPlan.plan)).toStrictEqual(['intents', 'family', 'bracket', 'bracketFrom', 'orders', 'splits', 'levers', 'mult', 'orderPhases', 'conv']);
    expect(state.storedPlan).toStrictEqual({ ...sp, plan: { ...sp.plan, conv: null } });
  });

  it('orderPhases over two phases, strictly ascending, survives', async () => {
    const w = await world();
    const sp = validStoredPlan();
    sp.plan.orders = { 60: 'traditional', 66: 'traditional' };
    sp.plan.orderPhases = [0, 1];
    const state = await w.setState({ storedPlan: sp });
    expect(state.storedPlan).toBe(sp);
  });

  it('the default is null', async () => {
    const w = await world();
    const state = await w.setState({});
    expect(state.storedPlan).toBe(null);
  });

  const reorder = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
  const bad = {
    'v 2': (p) => { p.v = 2; },
    'extra envelope key': (p) => { p.extra = 1; },
    'missing envelope key': (p) => { delete p.summary; },
    'extra plan key': (p) => { p.plan.extra = 1; },
    'plan keys out of order': (p) => { p.plan = reorder(p.plan, ['family', 'intents', ...Object.keys(p.plan).slice(2)]); },
    "intent age '07'": (p) => { p.plan.intents = { '07': { kind: 'under', line: 'aca400', ret: 'H' } }; },
    "intent age '121'": (p) => { p.plan.intents = { 121: { kind: 'under', line: 'aca400', ret: 'H' } }; },
    "intent age '6.5'": (p) => { p.plan.intents = { '6.5': { kind: 'under', line: 'aca400', ret: 'H' } }; },
    "intent line 'senior'": (p) => { p.plan.intents[60].line = 'senior'; },
    "ret 'C'": (p) => { p.plan.intents[60].ret = 'C'; },
    'intent extra key': (p) => { p.plan.intents[60].x = 1; },
    'family bad': (p) => { p.plan.family = 'x'; },
    'bracket 23': (p) => { p.plan.bracket = 23; },
    'plan.mult [1,1,3]': (p) => { p.plan.mult = [1, 1, 3]; },
    'envelope mult [1,1]': (p) => { p.mult = [1, 1]; },
    "orders roth": (p) => { p.plan.orders = { 60: 'roth' }; p.plan.orderPhases = [0]; },
    "splits C": (p) => { p.plan.splits = { 60: 'C' }; },
    'levers object': (p) => { p.plan.levers = { order: true }; },
    'levers keys out of order': (p) => { p.plan.levers = { split: false, order: true }; },
    'levers order 1': (p) => { p.plan.levers = { order: 1, split: false }; },
    'levers extra key': (p) => { p.plan.levers = { order: true, split: false, x: false }; },
    'orderPhases []': (p) => { p.plan.orderPhases = []; },
    'orderPhases [1, 0]': (p) => { p.plan.orders = { 60: 'traditional', 66: 'traditional' }; p.plan.orderPhases = [1, 0]; },
    'orderPhases [0, 0]': (p) => { p.plan.orderPhases = [0, 0]; },
    'orderPhases [3]': (p) => { p.plan.orderPhases = [3]; },
    "orderPhases ['0']": (p) => { p.plan.orderPhases = ['0']; },
    'orders set, orderPhases null': (p) => { p.plan.orderPhases = null; },
    'orderPhases [0], orders null': (p) => { p.plan.orders = null; },
    "objective 'x'": (p) => { p.objective = 'x'; },
    'madeFor 5': (p) => { p.madeFor = 5; },
    'taxYear 2026.5': (p) => { p.taxYear = 2026.5; },
    'summary.gain NaN': (p) => { p.summary.gain = NaN; },
    'summary.success.mc [0.5]': (p) => { p.summary.success.mc = [0.5]; },
  };
  for (const [name, mutate] of Object.entries(bad)) {
    it(`malformed (${name}) gives null`, async () => {
      const w = await world();
      const sp = validStoredPlan();
      mutate(sp);
      const state = await w.setState({ storedPlan: sp });
      expect(state.storedPlan).toBe(null);
    });
  }

  it('rothConvBracket 23 and the string x give 22; the strings 22 and 24 read as their numbers; a valid 12 stays', async () => {
    const w = await world();
    expect((await w.setState({ rothConvBracket: 23 })).rothConvBracket).toBe(22);
    expect((await w.setState({ rothConvBracket: '22' })).rothConvBracket).toBe(22);
    expect((await w.setState({ rothConvBracket: '24' })).rothConvBracket).toBe(24);
    expect((await w.setState({ rothConvBracket: 'x' })).rothConvBracket).toBe(22);
    expect((await w.setState({ rothConvBracket: '' })).rothConvBracket).toBe(22);
    expect((await w.setState({ rothConvBracket: 12 })).rothConvBracket).toBe(12);
  });

  it('the objective list inlined in plan-shape.js equals the registry ids', async () => {
    const w = await world();
    const { STORED_OBJECTIVE_IDS } = await w.load('us/core/cliff-plan/plan-shape.js');
    const { US_OBJECTIVES } = await w.load('us/core/optimizer/objectives.js');
    expect([...STORED_OBJECTIVE_IDS]).toStrictEqual(Object.keys(US_OBJECTIVES));
  });
});

describe('per-partner contribution types (US)', () => {
  it('old household types migrate to both partners', async () => {
    const w = await world();
    const s = await w.setState({ k401Type: 'roth', iraType: 'traditional' });
    expect({ a: s.k401TypeA, b: s.k401TypeB, c: s.iraTypeA, d: s.iraTypeB }).toStrictEqual({ a: 'roth', b: 'roth', c: 'traditional', d: 'traditional' });
    expect('k401Type' in s).toBe(false);
    expect('iraType' in s).toBe(false);
  });
  it('bad per-partner types fall back', async () => {
    const w = await world();
    const s = await w.setState({ iraTypeB: 'bogus' });
    expect(s.iraTypeB).toBe('traditional');
  });
});

describe('bondStart guard', () => {
  it('a bad value falls back to build, held stays, missing is build', async () => {
    const w = await world();
    expect((await w.setState({ bondStart: 'bogus' })).bondStart).toBe('build');
    expect((await w.setState({ bondStart: 'held' })).bondStart).toBe('held');
    expect((await w.setState({ bondStart: 'build' })).bondStart).toBe('build');
    const w2 = await world();
    expect((await w2.setState({})).bondStart).toBe('build');
  });
});

describe('buyPriceBasis guard', () => {
  it('a bad value falls back to market, budget stays, missing is market', async () => {
    const w = await world();
    expect((await w.setState({ buyPriceBasis: 'bogus' })).buyPriceBasis).toBe('market');
    expect((await w.setState({ buyPriceBasis: 'budget' })).buyPriceBasis).toBe('budget');
    expect((await w.setState({ buyPriceBasis: 'market' })).buyPriceBasis).toBe('market');
    const w2 = await world();
    expect((await w2.setState({})).buyPriceBasis).toBe('market');
  });
  it('the Monte Carlo seed leaves the basis out by name', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const st = await w.setState({});
    const { buyPriceBasis, ...without } = st;
    expect(monteCarloSeed(2026, 500, { ...st, buyPriceBasis: 'budget' })).toBe(monteCarloSeed(2026, 500, without));
  });
});

describe('buyPriceBasis fingerprint (US)', () => {
  it('a stored plan is stale once the basis is budget', async () => {
    const w = await world();
    const s = await w.setState({});
    // plan-optimizer.js sits in the UI tree: its imports look elements up at load, so give them an empty document.
    vi.stubGlobal('document', { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });
    try {
      const { storedPlanFingerprint } = await w.load('us/ui/results/plan-optimizer.js');
      const rtb = { ...s, tenure: 'rentThenBuy' };
      expect(storedPlanFingerprint({ ...rtb, buyPriceBasis: 'budget' })).not.toBe(storedPlanFingerprint({ ...rtb, buyPriceBasis: 'market' }));
      // The engine reads the basis only for rent then buy: for an owner it is not part of the fingerprint.
      const own = { ...s, tenure: 'own' };
      expect(storedPlanFingerprint({ ...own, buyPriceBasis: 'budget' })).toBe(storedPlanFingerprint({ ...own, buyPriceBasis: 'market' }));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
