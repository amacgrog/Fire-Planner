// Other assets are US only (PR 7): Canada's normalizeState must not grow the key.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

it('Canada normalizeState produces no otherAssets key', async () => {
  const w = await world();
  expect('otherAssets' in (await w.setState({}))).toBe(false);
});
