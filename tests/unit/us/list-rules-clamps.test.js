import { describe, it, expect } from 'vitest';
import { world } from '../helpers/world.js';

describe('US life-expectancy clamps', () => {
  it('clampLifeExpectancyA writes only the state it is given', async () => {
    const w = await world();
    const rules = await w.load('us/core/inputs/list-rules.js');
    const store = await w.load('shared/core/store.js');
    await w.setState({});
    Object.assign(store.state, { ageA: 109, lifeExpectancyA: 90 }); // past the normalizer, so the clamp would change it
    const st = { ageA: 109, lifeExpectancyA: 90 };
    expect(rules.clampLifeExpectancyA(st)).toBe(110);
    expect(st.lifeExpectancyA).toBe(110);
    const ok = { ageA: 60, lifeExpectancyA: 80 };
    expect(rules.clampLifeExpectancyA(ok)).toBe(80);
    expect(store.state.lifeExpectancyA).toBe(90);
  });
  it('clampLifeExpectancyB writes only the state it is given', async () => {
    const w = await world();
    const rules = await w.load('us/core/inputs/list-rules.js');
    const store = await w.load('shared/core/store.js');
    await w.setState({});
    Object.assign(store.state, { ageB: 109, lifeExpectancyB: 90 });
    const st = { ageB: 109, lifeExpectancyB: 90 };
    expect(rules.clampLifeExpectancyB(st)).toBe(110);
    expect(st.lifeExpectancyB).toBe(110);
    expect(store.state.lifeExpectancyB).toBe(90);
  });
});
