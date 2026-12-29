// The cliff plan's display notes (V271): the guardrails note (src/us/ui/results/guardrail-note.js: off, on without a spending cut, on with
// one) and the summary's Medicaid sentence.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const EXPECTED = 11;
const CAVEAT = "Guardrails are on. They change your spending as the plan runs, so the best plan here can differ from the one you'd get with them off. A plan isn't picked if it spends less over your lifetime than having no cliff plan, unless it makes the money last longer.";

it('the guardrails note', async () => {
  const w = await world();
  const state = await w.setState({ guardrailsEnabled: true });
  const { guardrailNoteText } = await w.load('us/ui/results/guardrail-note.js');
  const { storeRunContext } = await w.load('us/core/cliff-plan/planning.js');
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const { makePlan } = await w.load('us/core/cliff-plan/plan-shape.js');
  const plan = makePlan({}),
    none = simulateWith(storeRunContext(state));
  c.expect(guardrailNoteText({ ...state, guardrailsEnabled: false }, plan, none)).toBe('');
  c.expect(guardrailNoteText(state, null, null)).toBe('');
  c.expect(guardrailNoteText(state, plan, none)).toBe(CAVEAT);
  // A run that spends the same but for one early year: $100,000 less in year 0 (today's dollars), over 1% of lifetime spending.
  const less = (cut, ages) => ({ depletedAge: none.depletedAge, homeDrawAge: none.homeDrawAge, ...ages, rows: none.rows.map((r) => (r.year === 0 ? { ...r, baseSpend: r.baseSpend - cut } : r)) });
  c.expect(guardrailNoteText(state, plan, less(100000))).toBe(CAVEAT + " This plan spends about $100,000 less over your lifetime than having no cliff plan (today's dollars).");
  // it says why the plan was picked all the same (no plan runs out at `early` here: the note's own run is this household's)
  c.expect(none.depletedAge).toBe(null);
  const poor = await w.setState({ guardrailsEnabled: true, spending: 400000 }),
    broke = simulateWith(storeRunContext(poor));
  c.expect(guardrailNoteText(poor, plan, { depletedAge: broke.depletedAge + 1, homeDrawAge: broke.homeDrawAge, rows: broke.rows.map((r) => (r.year === 0 ? { ...r, baseSpend: r.baseSpend - 1000000 } : r)) }).endsWith('(today\'s dollars), but the money lasts longer.')).toBe(true);
  // under 1% of it, or more spending than without a plan: the caveat alone
  c.expect(guardrailNoteText(state, plan, less(2000))).toBe(CAVEAT);
  c.expect(guardrailNoteText(state, plan, less(-100000))).toBe(CAVEAT);
});

it("the summary's Medicaid sentence", async () => {
  const w = await world();
  const { cliffPlanSummary } = await w.load('us/core/cliff-plan/planning.js');
  const { makePlan } = await w.load('us/core/cliff-plan/plan-shape.js');
  const under = { kind: 'under', line: 'medicaid', ret: 'H' };
  const plan = makePlan({ intents: { 55: under, 56: under, 57: under } });
  const HEAD = 'Cliff plan: stay under the Medicaid line at 55-57';
  // the ages the run priced as Medicaid (row.medicaid), whatever the plan's intents
  const sim = (cliffMissed, on = [], kind = 'yes') => ({ rows: [55, 56, 57].map((age) => (on.includes(age) ? { age, medicaid: kind } : { age })), cliffMissed });
  c.expect(cliffPlanSummary(plan, null)).toBe(HEAD + '.');
  c.expect(cliffPlanSummary(plan, null, sim({ 56: 'side', 57: 'missed' }, [55, 56]))).toBe(
    HEAD + " (not followed at 57 in this projection). At 55-56 this counts on Medicaid, with no premium; if you wouldn't enroll, turn off “Enroll in Medicaid when eligible”.",
  );
  c.expect(cliffPlanSummary(plan, null, sim({ 55: 'absent', 56: 'absent', 57: 'absent' }))).toBe(HEAD + ' (not followed at 55-57 in this projection).');
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(EXPECTED);
});
