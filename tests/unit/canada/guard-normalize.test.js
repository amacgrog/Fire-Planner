import { describe, it, expect } from 'vitest';
import { world } from '../helpers/world.js';

describe('normalizeState without a DOM (Canada)', () => {
  it('setState normalizes a patch', async () => {
    expect(typeof document).toBe('undefined');
    const w = await world();
    const state = await w.setState({ retireAgeA: 50 });
    expect(state.retireAgeA).toBe(50);
  });

  it('migrates the old 29.29% meltdown bracket to 29%', async () => {
    const w = await world();
    const state = await w.setState({ meltdownBracket: 29.29 });
    expect(state.meltdownBracket).toBe(29);
    const { federalBracketCeilingCA } = await w.load('canada/core/tax/tax.js');
    expect(federalBracketCeilingCA({ taxYear: 2026 }, 29)).toBe(258482);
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
