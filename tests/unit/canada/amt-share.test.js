// BC's and Newfoundland and Labrador's share of the federal minimum tax (AMT_PROVINCE_RATE, src/canada/core/tax/amt.js). Their laws tie it to
// two rates: the province's lowest over the lowest federal one, rounded to a thousandth (BC, Income Tax Act, s. 4.8; NL, Income Tax Act,
// 2000, s. 30 and "provincial percentage", a tenth of a percent; both read 2027-01-02). This fails when a rate moves and the share does not.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

it.each([['bc', 0.4], ['nl', 0.621]])('the share of %s', async (code, share) => {
  const w = await world();
  const { AMT_PROVINCE_RATE } = await w.load('canada/core/tax/amt.js');
  const { FED_RATES } = await w.load('canada/core/tax/rules.js');
  const { PROVINCE_RULES, PROVINCE_CHANGES_2027 } = await w.load('canada/core/tax/province-rules.js');
  expect(AMT_PROVINCE_RATE[code]).toBe(share);
  for (const row of [PROVINCE_RULES[code], { ...PROVINCE_RULES[code], ...PROVINCE_CHANGES_2027[code] }]) expect(Math.round((row.brackets[0][1] / FED_RATES[0]) * 1000) / 1000).toBe(share);
});
