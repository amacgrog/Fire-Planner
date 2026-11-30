// Income changes are US only (PR 5): Canada's normalizeState must not grow the key.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

it('Canada normalizeState produces no incomeChanges key', async () => {
  const w = await world();
  expect('incomeChanges' in (await w.setState({}))).toBe(false);
});
