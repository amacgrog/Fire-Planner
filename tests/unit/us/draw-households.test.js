// The 48 measuring households of the history draw scan (bond reserve Step 1): each one's first retired year draws its labelled share of the start balances.
// The projection is the calibration's (tests/history_draw_scan.mjs --calibrate): the standard projection with no plan.
import { it, afterAll, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { drawHouseholds } from '../helpers/draw-households.mjs';

const NEW_COUNT = 98;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// The realized rate (the first retired year's expenses over the money invested at its start) and the first row's home equity.
async function measure(type) {
  const w = await world();
  const { runProjection } = await w.load('us/core/projection/run-projection.js');
  const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
  const { STANDARD_MODE } = await w.load('us/core/projection/year-modes.js');
  const out = [];
  for (const h of drawHouseholds().filter((x) => x.g.type === type)) {
    await w.setState(h.patch);
    const ctx = await w.ctx(),
      i = ctx.inputs,
      rows = runProjection(ctx, { mode: STANDARD_MODE, source: standardYearSource(i), retireAgeA: i.retireAgeA, retireAgeB: i.retireAgeB }).rows,
      k = i.retireAgeA - i.ageA,
      start = i.taxable + i.cash + i.tradIraA + i.tradIraB + i.trad401kA + i.trad401kB + i.rothIraA + i.rothIraB + i.roth401kA + i.roth401kB;
    out.push({ h, rate: rows[k].expenses / (k === 0 ? start : rows[k - 1].investable), homeEquity: rows[0].homeEquity });
  }
  return out;
}

for (const type of ['single', 'couple'])
  it(`${type} households draw their labelled rate and own (or rent) their home`, async () => {
    const rs = await measure(type);
    for (const { h, rate, homeEquity } of rs) {
      c.expect(Math.abs(rate - h.g.rate) <= 0.0005, `${h.name}: rate ${rate}`).toBe(true);
      if (h.g.housing === 'rent') c.expect(homeEquity, h.name).toBe(0);
      else c.expect(homeEquity > 0, h.name).toBe(true);
    }
  });

it('there are 48 households with unique names', () => {
  const hs = drawHouseholds();
  c.expect(hs.length).toBe(48);
  c.expect(new Set(hs.map((h) => h.name)).size).toBe(48);
});
