// The plan and start-age searches with guardrails on (V190): no less spending than today, then the most after-tax estate; and what the cards say.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 27;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const m = (value, spend, depletedAge = null, homeDrawAge = null) => ({ value, spend, depletedAge, homeDrawAge });
const drain = (g) => {
  let x = g.next();
  while (!x.done) x = g.next();
  return x.value;
};

it('planBeats: ages, then the spending floor, then the estate, then spending', async () => {
  const { planBeats } = await (await world()).load('canada/core/optimizer/plan-search.js');
  const beats = (a, b, floor, want) => c.expect(planBeats(a, b, floor)).toBe(want);
  beats(m(900, 200), m(1000, 100), 100, false); // more spending does not buy a smaller estate
  beats(m(1000, 100), m(900, 200), 100, true);
  beats(m(5000, 98), m(1000, 100), 100, false); // under today's spending: below every plan that is not
  beats(m(1000, 100), m(5000, 98), 100, true);
  beats(m(5000, 99.5), m(1000, 100), 100, true); // a dollar is a tie
  beats(m(5000, 90), m(1000, 80), 100, true); // both under: the estate
  beats(m(1000, 120), m(1000.5, 100), 100, true); // the same estate: more spending
  beats(m(1000, 100), m(1000, 100), 100, false);
  beats(m(0, 50, 90), m(0, 100, 85), 100, true); // lasting longer comes first
  beats(m(0, 50, null, 80), m(9000, 100, null, 75), 100, true);
  beats(m(5000, 98), m(1000, 100), null, true); // no floor: the estate
});

it('changeText: every change, the improvements first', async () => {
  const { changeText } = await (await world()).load('canada/core/optimizer/change-text.js');
  const says = (a, b, estate, want) => c.expect(changeText(a, b, estate)).toBe(want);
  says(m(0, 100), m(0, 100), 5000, "leaves about $5,000 more after-tax estate (today's dollars)");
  says(m(0, 1100), m(0, 100), -5000, "spends about $1,000 more over the plan, but leaves about $5,000 less after-tax estate (today's dollars)");
  says(m(0, 100, 89), m(0, 1100, 86), 0, "makes the money last to age 89 instead of age 86, but spends about $1,000 less over the plan (today's dollars)");
  says(m(0, 1100, null, 82), m(0, 100, 86, 80), 0, "makes the money last to the end of the plan instead of age 86, and first draws on home equity at 82 instead of at 80, and spends about $1,000 more over the plan (today's dollars)");
  says(m(0, 100, null, 80), m(0, 100, 86, null), 0, 'makes the money last to the end of the plan instead of age 86, but first draws on home equity at 80 instead of never');
  says(m(0, 100), m(0, 100), 0.4, '');
});

const HH = {
  singlePerson: true, province: 'on', ageA: 62, retireAgeA: 62, lifeExpectancyA: 90, spending: 50000, tenure: 'rent', rent: 1000, rrspA: 700000, tfsaA: 100000, taxable: 300000, basisRatio: 60,
  cash: 20000, cashReserve: 20000, bondYears: 0, returnRate: 5, inflation: 2, cppMonthlyA: 1000, oasMonthlyA: 760, cppStartAgeA: 62, oasStartAgeA: 65, cppBenefitBasisA: 'at65', oasBenefitBasisA: 'at65', guardrailsEnabled: true,
};
for (const patch of [{}, { rrspA: 1500000, spending: 70000 }]) it('the searches spend no less and leave no less: ' + JSON.stringify(patch), async () => {
  const w = await world();
  const s = await w.setState({ ...HH, ...patch });
  const { variantContext } = await w.load('canada/core/projection/store-context.js');
  const contextFor = (v) => variantContext(v, v);
  const { searchPlanSteps, measureInputs } = await w.load('canada/core/optimizer/plan-search.js');
  const { claimSearchSteps } = await w.load('canada/core/optimizer/claim-search.js');
  const r = drain(searchPlanSteps(s, contextFor));
  c.expect(r.now.depletedAge, 'the plan lasts (else the ages decide)').toBe(null);
  c.expect(r.best.spend >= r.now.spend - 1).toBe(true);
  c.expect(r.gain > 1, 'a larger estate is found: ' + r.gain).toBe(true);
  const q = drain(claimSearchSteps(s, contextFor)),
    best = measureInputs(contextFor, { ...s, ...q.best.ages });
  c.expect(best.spend >= q.now.spend - 1).toBe(true);
  c.expect(q.gain >= 0).toBe(true);
});
