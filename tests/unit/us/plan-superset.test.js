// Task 2g: the stay-under superset candidate (computeCliffPlan's stage 0). scan-grid's single person at 66 (401(k) 1500k, taxable
// 300k, smooth withdrawals, conversions on at the 22% fill) spending 134k: at the 22% bracket `choose` records 5 intents and keeps the
// natural year in four more years whose stay-under met its line and cut premium plus IRMAA but lost the year's score; the run
// holding every met stay-under (9 intents) lasts to 85, against 84 for the plan without it. (Picked at 130k spending and the 24%
// bracket; the surcharges that grow and the other engine fixes of 2026-12-25 moved it, and 134k was found by a scan of the spending.)
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { scanHouseholds } from '../helpers/scan-grid.mjs';
import { usPlan } from '../helpers/us-plan.js';

// picked at the retire-now build (bond reserve Step 4)
const pickedWorld = async () => { const w = await world(); (await w.load('us/core/test-hooks.js')).assignRetireNowBuild(true); return w; };

const householdOf = (el) => scanHouseholds({ mode: 'smooth', conversions: true }).find((x) => x.name.startsWith('single person; age 66; 401(k) 1500k A; taxable 300k; spending 130k; elections ' + el));

it('choose at 22% drops four met stay-unders that the superset holds', async () => {
  const w = await pickedWorld();
  await w.setState({ ...householdOf('none').patch, spending: 134000 });
  const { makePlan } = await w.load('us/core/cliff-plan/plan-shape.js');
  const store = await w.load('shared/core/store.js');
  const p = await usPlan(w);
  const c = p.runPlanMode({ planMode: 'choose', plan: makePlan({ bracket: 22, bracketFrom: store.state.rothConvBracket }) });
  expect(Object.keys(c.sim.cliffIntents)).toStrictEqual(['67', '68', '69', '70', '74']);
  expect(Object.keys(c.sim.cliffAltIntents)).toStrictEqual(['66', '67', '68', '69', '70', '71', '72', '73', '74']);
  expect(c.sim.cliffAltIntents[71]).toStrictEqual({ kind: 'under', line: 'irmaa2', ret: 'H' });
  expect(c.depletedAge).toBe(84);
});

it('the plan keeps the superset: 85 / 82 on every election', async () => {
  for (const el of ['none', 'rule55', 'sepp']) {
    const w = await pickedWorld();
    await w.setState({ ...householdOf(el).patch, spending: 134000 });
    const { computeCliffPlan } = await w.load('us/core/projection/run-projection.js');
    const { plan, report } = computeCliffPlan(await w.ctx());
    const kept = report.candidates[report.keptIndex];
    expect([el, plan.bracket, kept.depletedAge, kept.homeDrawAge, Object.keys(plan.intents).length]).toStrictEqual([el, 22, 85, 82, 9]);
    // the kept bracket's candidates: choose's own `all` and the superset after it, the superset kept and lasting longer
    const alls = report.candidates.filter((x) => x.family === 'all');
    expect(alls.length).toBe(2);
    expect(kept).toBe(alls[1]);
    expect(alls[1].depletedAge > alls[0].depletedAge).toBe(true);
  }
});
