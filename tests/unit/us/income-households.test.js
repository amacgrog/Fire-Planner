// The 48 income households of the history draw scan (bond reserve Step 5): each one's draw net of Social Security, in the first year all of it is paid, is its label.
// The projection is the calibration's (tests/history_draw_scan.mjs --set income --calibrate): the standard projection with no plan.
import { it, afterAll, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { drawHouseholds } from '../helpers/income-households.mjs';

const NEW_COUNT = 146;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// The realized rates: the first retired year's expenses over the money invested at its start (gross), and, in the first year all of the
// household's Social Security is paid (the couple's 67, the single person's first retired year), those expenses less the benefits (net).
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
      j = type === 'couple' ? 67 - i.ageA : k,
      start = i.taxable + i.cash + i.tradIraA + i.tradIraB + i.trad401kA + i.trad401kB + i.rothIraA + i.rothIraB + i.roth401kA + i.roth401kB,
      invested = (y) => (y === 0 ? start : rows[y - 1].investable);
    out.push({ h, gross: rows[k].expenses / invested(k), net: (rows[j].expenses - rows[j].ss) / invested(j), ss: rows[j].ss });
  }
  return out;
}

for (const type of ['single', 'couple'])
  it(`${type} income households draw their labelled net rate`, async () => {
    const rs = await measure(type);
    for (const { h, gross, net, ss } of rs) {
      c.expect(Math.abs(net - h.g.rate) <= 0.0005, `${h.name}: net rate ${net}`).toBe(true);
      c.expect(Math.abs(gross - h.g.grossRate) <= 0.0005, `${h.name}: gross rate ${gross}, recorded ${h.g.grossRate}`).toBe(true);
      c.expect(ss > 0, `${h.name}: Social Security ${ss}`).toBe(true);
    }
  });

it('there are 48 income households with unique names', () => {
  const hs = drawHouseholds();
  c.expect(hs.length).toBe(48);
  c.expect(new Set(hs.map((h) => h.name)).size).toBe(48);
});
