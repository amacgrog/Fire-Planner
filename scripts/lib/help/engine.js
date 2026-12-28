// The planners' own code for the help build, bundled for Node: the rule tables the pages quote, the functions the worked examples
// check, whole-plan runs for the strategy pages, and the lists and field names the reference is made from. Nothing here is a copy:
// a figure in the help is read from the module the planner itself uses.
const path = require('path');

const root = path.join(__dirname, '..', '..', '..');

// Constants a module keeps to itself, exported in the help's bundle only (an esbuild load step), so the source needs no change.
const PRIVATE = {
  'src/us/core/tax/federal-rules.js': [
    'SENIOR_DEDUCTION_AMOUNT', 'SENIOR_DEDUCTION_PHASE_RATE', 'SALT_CAP_BY_YEAR', 'SALT_CAP_FLOOR',
    'SALT_PHASE_RATE', 'SALT_PHASE_START_2025', 'MORTGAGE_DEBT_LIMIT', 'MEDICAL_FLOOR_PCT',
  ],
  'src/us/core/tax/federal-tax.js': ['QBI_WIDTH'],
  'src/us/core/healthcare/aca.js': ['ENHANCED_PTS'],
};

const US_ENTRY = `
export { figuresFor } from './src/us/core/tax/year-tables.js';
export * as rules from './src/us/core/tax/federal-rules.js';
export * as tax from './src/us/core/tax/federal-tax.js';
export * as ssTax from './src/us/core/tax/social-security-tax.js';
export { STATE_RULES } from './src/us/core/tax/state-rules.js';
export * as stateTax from './src/us/core/tax/state-tax.js';
export * as aca from './src/us/core/healthcare/aca.js';
export * as irmaa from './src/us/core/healthcare/irmaa.js';
export * as medicaid from './src/us/core/healthcare/medicaid-rules.js';
export * as ss from './src/us/core/income/social-security.js';
export * as dist from './src/us/core/income/distributions.js';
export * as contrib from './src/us/core/income/contributions.js';
export * as iraDed from './src/us/core/income/ira-deduction.js';
export * as iraBasis from './src/us/core/accounts/ira-basis.js';
export * as hsa from './src/us/core/accounts/hsa.js';
export * as rothLedger from './src/us/core/accounts/roth-ledger.js';
export * as penalty from './src/us/core/accounts/penalty-status.js';
export * as draws from './src/us/core/withdrawals/draws.js';
export { drawTaxable } from './src/shared/core/withdrawals/draws.js';
export * as conversion from './src/us/core/withdrawals/roth-conversion.js';
export * as ladder from './src/shared/core/withdrawals/bond-ladder.js';
export * as assets from './src/shared/core/income/other-assets.js';
export * as guardrails from './src/shared/core/projection/guardrails.js';
export * as factors from './src/shared/core/projection/year-factors.js';
export * as loans from './src/shared/core/income/spending-and-loans.js';
export * as nestEgg from './src/shared/core/analysis/nest-egg.js';
export * as room from './src/shared/core/analysis/spending-room.js';
export { projectionVerdict } from './src/shared/core/analysis/projection-verdict.js';
export { HIST } from './src/shared/core/projection/historical-data.js';
export { displayValueOf, balanceValueOf } from './src/shared/core/format/display-value.js';
export { retirementDay } from './src/shared/core/projection/retirement-row.js';
export { afterTaxEndValueUS as afterTaxEnd, endTaxUS } from './src/us/core/cliff-plan/solver.js';
export { newRunContext } from './src/shared/core/projection/run-context.js';
export { storeRunContext, ownPlanFor } from './src/us/core/cliff-plan/planning.js';
export { DYN } from './src/us/core/inputs/dyn.js';
export { defaults } from './src/us/core/inputs/defaults.js';
export { SETUP_ITEMS } from './src/us/core/inputs/setup-items.js';
import { addChildrenList } from './src/us/ui/inputs/dynamic-lists.js';
addChildrenList();
import { normalizeState } from './src/us/ui/inputs/normalize-state.js';
import { assignState, state } from './src/shared/core/store.js';
import { runHistoricalCycles, simulate } from './src/shared/core/projection/simulate.js';
import { storeContext, ownPlanContextFor } from './src/us/core/projection/store-context.js';
export { normalizeState, ownPlanContextFor };
// One whole plan as the planner runs it: the inputs (a patch over the example household), its projection and, on request, history.
export function runPlan(patch, { history = false } = {}) {
  assignState(normalizeState(patch));
  const sim = simulate(), inputs = state, ctx = storeContext();
  return { inputs, sim, ctx, cycles: history ? runHistoricalCycles().cycles : null };
}
export function contextOf(patch) {
  assignState(normalizeState(patch));
  return storeContext({ withPlan: false });
}
`;
const CA_ENTRY = `
import { addChildrenList } from './src/canada/ui/inputs/dynamic-lists.js';
addChildrenList();
export { DYN } from './src/canada/core/inputs/dyn.js';
export { defaults } from './src/canada/core/inputs/defaults.js';
export { figuresFor } from './src/canada/core/tax/year-tables.js';
export { PROVINCE_RULES, currentProvince } from './src/canada/core/tax/province-rules.js';
export * as rules from './src/canada/core/tax/rules.js';
export * as tax from './src/canada/core/tax/tax.js';
export * as amt from './src/canada/core/tax/amt.js';
export * as cppOas from './src/canada/core/income/cpp-oas.js';
export * as benefits from './src/canada/core/benefits/benefits.js';
export { BENEFIT_RULES, benefitRules } from './src/canada/core/benefits/benefit-rules.js';
export { rrifMinPct } from './src/canada/core/income/year-stages.js';
export * as locked from './src/canada/core/accounts/locked-in.js';
export * as resp from './src/canada/core/accounts/resp.js';
export * as lines from './src/canada/core/withdrawals/draw-lines.js';
export { solveMeltdown } from './src/canada/core/withdrawals/rrsp-meltdown.js';
export { afterTaxEstate as afterTaxEnd, probateFee } from './src/canada/core/analysis/estate.js';
export { displayValueOf, balanceValueOf } from './src/shared/core/format/display-value.js';
import { normalizeState } from './src/canada/core/inputs/normalize-state.js';
import { assignState, state } from './src/shared/core/store.js';
import { runHistoricalCycles, simulate } from './src/shared/core/projection/simulate.js';
import { storeContext } from './src/canada/core/projection/store-context.js';
// One whole plan as the planner runs it. A patch leaves out what a new plan starts with, so the defaults of a new plan are filled in first
// (normalizeState reads a missing key as an older save's).
const fresh = normalizeState(null);
export function runPlan(patch, { history = false } = {}) {
  assignState(normalizeState({ ...fresh, ...patch }));
  const sim = simulate(), inputs = state, ctx = storeContext();
  return { inputs, sim, ctx, cycles: history ? runHistoricalCycles().cycles : null };
}
export function contextOf(patch) {
  assignState(normalizeState({ ...fresh, ...patch }));
  return storeContext();
}
`;

const expose = {
  name: 'expose-private',
  setup(build) {
    build.onLoad({ filter: /\.js$/ }, (args) => {
      const names = PRIVATE[path.relative(root, args.path).split(path.sep).join('/')];
      if (!names) return null;
      const text = require('fs').readFileSync(args.path, 'utf8');
      return { contents: `${text}\nexport { ${names.join(', ')} };\n`, loader: 'js' };
    });
  },
};

// The year the rule tables hold. The bundle's clock is set to it, so the help does not change on New Year's Day by itself: the yearly
// tax refresh changes this line, the tables and every hand-worked example together.
const RULE_YEAR = 2027;

async function load(country) {
  const { build } = require('esbuild');
  const out = await build({
    stdin: { contents: country === 'us' ? US_ENTRY : CA_ENTRY, resolveDir: root, sourcefile: `help-${country}-entry.js` },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    conditions: [country],
    plugins: [expose],
    logLevel: 'error',
  });
  const mod = { exports: {} };
  class HelpDate extends Date {
    constructor(...a) {
      super(...(a.length ? a : [RULE_YEAR, 0, 1]));
    }
  }
  new Function('module', 'exports', 'require', 'Date', out.outputFiles[0].text)(mod, mod.exports, require, HelpDate);
  return mod.exports;
}

module.exports = { load, RULE_YEAR, root };
