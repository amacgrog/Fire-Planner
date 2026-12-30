// The landing page's example plan: scripts/landing-example.json run through the US planner's own engine at build time, so the
// page shows what the planner shows. Returns the inputs and results the page draws, balances and flows in today's dollars.
const path = require('path');

const root = path.join(__dirname, '..', '..');

const ENTRY = `
import { normalizeState } from './src/us/ui/inputs/normalize-state.js';
import { assignState, state } from './src/shared/core/store.js';
import { runHistoricalCycles, simulate } from './src/shared/core/projection/simulate.js';
import { firstRetiredYear, retirementDay } from './src/shared/core/projection/retirement-row.js';
import { balanceValueOf, displayValueOf } from './src/shared/core/format/display-value.js';
import { CURRENT_YEAR } from './src/shared/core/inputs/current-year.js';

export function run(patch) {
  assignState(normalizeState(patch));
  const sim = simulate(),
    { cycles } = runHistoricalCycles(),
    s = state;
  const balance = (row) => Math.round(balanceValueOf('real', s.inflation, row.investable, row));
  const flow = (key, row) => Math.round(displayValueOf('real', s.inflation, row[key], row.year, row.cumFactor));
  const first = (key) => {
    const row = sim.rows.find((r) => r[key] > 0);
    return row ? { age: row.age, amount: flow(key, row) } : null;
  };
  const bothSs = sim.rows.find((r) => r.age >= s.ssStartAgeA && r.ageB >= s.ssStartAgeB);
  // The first year both are retired: what the plan pays besides the stated spending.
  const retired = sim.rows.find((r) => r.year === Math.max(firstRetiredYear(s.ageA, s.retireAgeA), firstRetiredYear(s.ageB, s.retireAgeB)));
  return {
    year: CURRENT_YEAR,
    inputs: s,
    saved: s.tradIraA + s.tradIraB + s.trad401kA + s.trad401kB + s.rothIraA + s.rothIraB + s.roth401kA + s.roth401kB + s.taxable + s.cash,
    besides: Math.round(displayValueOf('real', s.inflation, retired.housing + retired.healthcare, retired.year, retired.cumFactor)),
    points: sim.rows.map((r) => [r.age, balance(r)]),
    depletedAge: sim.depletedAge,
    atRetirement: balance(retirementDay(sim.rows, sim.retirementYear)),
    ss: first('ss'),
    ssBoth: { age: bothSs.age, amount: flow('ss', bothSs) },
    rmd: first('rmd'),
    history: { lasted: cycles.filter((c) => !c.depletedAge).length, of: cycles.length },
  };
}
`;

async function landingExample() {
  const { build } = require('esbuild');
  const out = await build({
    stdin: { contents: ENTRY, resolveDir: root, sourcefile: 'landing-example-entry.js' },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    conditions: ['us'],
    logLevel: 'warning',
  });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', out.outputFiles[0].text)(mod, mod.exports, require);
  const { inputs: s, ...result } = mod.exports.run(require('../landing-example.json'));
  const pick = ['ageA', 'ageB', 'incomeA', 'incomeB', 'k401PayPctA', 'matchA', 'retireAgeA', 'retireAgeB', 'ssStartAgeA', 'ssStartAgeB', 'spending', 'homeValue', 'mortgage', 'returnRate', 'inflation', 'lifeExpectancyA', 'lifeExpectancyB'];
  const tier = s.spendingTiers[0];
  return { ...Object.fromEntries(pick.map((k) => [k, s[k]])), later: { age: tier.startAge, amount: tier.amount }, ...result };
}

module.exports = { landingExample };
