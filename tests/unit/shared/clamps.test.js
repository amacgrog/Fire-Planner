import { describe, it, expect } from 'vitest';
import { world } from '../helpers/world.js';

describe('retire-age clamps', () => {
  it('clampRetireAgeA writes only the state it is given', async () => {
    const w = await world();
    const clamps = await w.load('shared/core/inputs/clamps.js');
    const store = await w.load('shared/core/store.js');
    await w.setState({});
    Object.assign(store.state, { ageA: 60, retireAgeA: 55 }); // past the normalizer, so the clamp would change it
    const st = { ageA: 60, retireAgeA: 55 };
    expect(clamps.clampRetireAgeA(st)).toBe(60);
    expect(st.retireAgeA).toBe(60);
    expect(store.state.retireAgeA).toBe(55);
  });
  it('clampRetireAgeB writes only the state it is given', async () => {
    const w = await world();
    const clamps = await w.load('shared/core/inputs/clamps.js');
    const store = await w.load('shared/core/store.js');
    await w.setState({});
    Object.assign(store.state, { ageB: 50, retireAgeB: 75 });
    const st = { ageB: 50, retireAgeB: 75 };
    expect(clamps.clampRetireAgeB(st)).toBe(70);
    expect(st.retireAgeB).toBe(70);
    expect(store.state.retireAgeB).toBe(75);
  });
  it('past 70 the clamp gives the age now, as a load does', async () => {
    const w = await world();
    const clamps = await w.load('shared/core/inputs/clamps.js');
    const st = { ageA: 72, retireAgeA: 62, ageB: 75, retireAgeB: 80 };
    expect([clamps.clampRetireAgeA(st), clamps.clampRetireAgeB(st)]).toStrictEqual([72, 75]);
  });
});
