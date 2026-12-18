// No returned cliff plan keeps a conversion line target its year cannot carry in the plan's own measured run (plan
// docs/superpowers/plans/2026-12-17-no-fallen-line-targets.md): the sized pass's walk, its all-none candidate and the refinement
// sweep refuse any trial whose run leaves a line entry of its `conv` fallen back (the row's convChoice is the fallback's). Household
// N is made up: household R (tests/unit/helpers/refine-household.json) with NY, the 401(k) A at $700,000, spending $70,000 and
// conversions from 45. Before the fix every start-search mode kept { medicaid, H, over } at 58, whose row fell back to the plain
// bracket fill, so the summary named a line the year never followed. Engine outputs are compared between runs in one process.
import { it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { world } from '../helpers/world.js';

const R = JSON.parse(readFileSync(new URL('../helpers/refine-household.json', import.meta.url), 'utf8'));
const N = { ...R, stateTax: 'ny', trad401kA: 700000, spending: 70000, rothConvStartAge: 45 };
const FELL = 'the bracket conversion (target not reachable this year)';

// The planning of `patch` (refine false, so the sweep's own refusal is not what holds it), the plan's `apply` run through
// runSourceFor measured as computeCliffPlan measures a candidate, the plan's line ages and those whose row fell back.
async function planned(patch) {
  const w = await world();
  await w.setState(patch);
  const { computeCliffPlan, runProjection } = await w.load('us/core/projection/run-projection.js');
  const { newRunContext } = await w.load('shared/core/projection/run-context.js');
  const { runSourceFor, pricingContextFor } = await w.load('shared/core/projection/run-source.js');
  const { US_OBJECTIVES } = await w.load('us/core/optimizer/objectives.js');
  const ctx = await w.ctx();
  const out = computeCliffPlan(ctx, { refine: false });
  const at = (planMode, pl) => newRunContext({ inputs: ctx.inputs, taxYear: ctx.taxYear, taxFactors: null, plan: pl, planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
  const r = runSourceFor(at('apply', out.plan)),
    sim = runProjection(r.ctx, { mode: r.mode, source: r.source, retireAgeA: ctx.inputs.retireAgeA, retireAgeB: ctx.inputs.retireAgeB });
  const conv = out.plan.conv || {},
    lines = Object.keys(conv).map(Number).filter((a) => typeof conv[a] === 'object'),
    fell = lines.filter((a) => sim.rows.find((row) => row.age === a).convChoice === FELL);
  const value = US_OBJECTIVES.endValue.value(pricingContextFor(at('off', null)), sim);
  return { out, k: out.report.candidates[out.report.keptIndex], conv, lines, fell, sim, value };
}

const CASES = [
  ['start search off, mix off', { rothConvStartSearch: 'off', withdrawalMixEnabled: false }],
  ['start search off, mix on', { rothConvStartSearch: 'off', withdrawalMixEnabled: true }],
  ['Quick start search, mix on', { rothConvStartSearch: 'quick', withdrawalMixEnabled: true }],
];
for (const [name, extra] of CASES)
  it(`household N (${name}): no line entry of the plan falls back in its own run`, async () => {
    const p = await planned({ ...N, ...extra });
    // the plan still sizes to a line (the Medicaid floor at 51 is reachable), so the check is not vacuous
    expect(p.lines.length > 0, JSON.stringify(p.conv)).toBe(true);
    expect(p.fell, JSON.stringify(p.conv)).toStrictEqual([]);
    // the age the sized pass used to keep (its trial is refused now; nothing else is proposed there)
    expect(p.conv[58], JSON.stringify(p.conv)).toBe(undefined);
    // the kept candidate's measure is the plan's own apply run
    expect(p.k.depletedAge).toBe(p.sim.depletedAge);
    expect(p.k.homeDrawAge).toBe(p.sim.homeDrawAge);
    expect(p.k.value).toBe(p.value);
  }, 300000);
