// `npm test`: builds dist/, then runs every check in GROUPS, group after group; a failed group stops the run (as the old
// `&&` chain stopped at its first failure), after every step of that group has finished and printed.
//   node tests/npm_test.js [--jobs N] [--list]
// The steps of a pool group run N at a time (default half the logical CPUs, at most 4; `--jobs 1` runs one at a time, in the
// listed order; with N > 1 the LONG_FIRST steps start first), each in its own Node process, and print their whole output when they finish, so two steps' lines never
// interleave. An `alone` group runs its one step with nothing beside it: Vitest keeps every core busy with its own forks, and
// snapshot_ui.js runs 8 pages of its own and waits on wall-clock timers. The Playwright guards that spread their households over
// several pages (tests/helpers/page-pool.js) get FIRE_TEST_WORKERS = 2 when the pool runs more than one step, so the browsers
// do not crowd the machine. A new check goes in the group that matches it: a structural guard (no build output, no browser) in
// `guards`, a plain-Node or Playwright check of the built planners in `checks`.
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const VITEST = path.join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');

const node = (file, ...args) => ({ name: [file, ...args].join(' '), argv: [file, ...args] });
const GROUPS = [
  { name: 'build', alone: true, steps: [node('scripts/build.js')] },
  {
    name: 'guards',
    steps: [
      node('scripts/gen-state-rules.js', '--check'),
      node('scripts/gen-province-rules.js', '--check'),
      node('scripts/gen-benefit-rules.js', '--check'),
      node('scripts/module-map.js', '--check', '--require-purpose'),
      ...[
        'assemble_html', 'build_output', 'closure_analyzer', 'planner_path', 'closure_names', 'country_contract', 'state_modules',
        'marker_source', 'extraction_plan', 'extract_units', 'compare_builds', 'regroup_modules', 'core_purity', 'core_import',
        'ui_cycles', 'engine_purity', 'state_writes', 'state_writes_runner', 'estimate_sites', 'refill_taxable', 'normalize_state_sites', 'no_bare_imports', 'no_markers', 'doc_paths', 'main_entry', 'module_map',
        'module_names', 'src_paths',
      ].map((t) => node(`tests/${t}.js`)),
    ],
  },
  { name: 'vitest', alone: true, steps: [{ name: 'vitest run', argv: [VITEST, 'run'] }] },
  {
    name: 'checks',
    steps: [
      'golden', 'historical_tax_indexing', 'dividend_income', 'medical_inflation', 'irmaa_gating', 'medicare_enrollment',
      'roth_early_access', 'oas_recovery', 'dependant_amounts', 'payroll_credits', 'medical_credit', 'quebec_health',
      'estate_optimizer', 'survivor_oas', 'state_extra_income', 'state_7d_households', 'state_reference', 'deductions',
      'historical_bond_yield', 'rmd_age', 'irmaa_startup', 'irmaa_appeal', 'additional_medicare_tax', 'aca_coverage',
      'aca_magi_iteration', 'aca_medicaid', 'two_return_magi', 'solver_hooks', 'solver_primitives', 'cliff_guard', 'end_value_us',
      'cliff_plan', 'bracket_search', 'conversion_sizing', 'pa_employer_plan', 'ri_ira_exclusion', 'state_child_credits',
      'survivor_symmetry', 'survivor_salary', 'account_inputs', 'income_streams', 'stream_contributions', 'se_health', 'lump_income',
      'inherited_accounts', 'penalty_status', 'rule55_per_partner', 'roth_accounts', 'traditional_penalty',
      'penalty_aware_withdrawals', 'sepp_per_account', 'child_dependents', 'filing_status', 'child_credits', 'snapshot',
      'field_registry', 'legacy_state', 'help_content', 'help_page',
    ].map((t) => node(`tests/${t}.js`)),
  },
  { name: 'snapshot_ui', alone: true, steps: [node('tests/snapshot_ui.js')] },
];

const args = process.argv.slice(2);
const cpus = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
let jobs = Math.max(1, Math.min(4, Math.floor(cpus / 2)));
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--jobs') jobs = Math.max(1, Number(args[++i]) || 1);
  else if (args[i] === '--list') {
    GROUPS.forEach((g) => console.log(`${g.name}${g.alone ? ' (alone)' : ''}:\n` + g.steps.map((s) => '  ' + s.name).join('\n')));
    process.exit(0);
  } else {
    console.error('npm_test: unknown argument ' + args[i] + ' (--jobs N, --list)');
    process.exit(1);
  }
}

function runOne(step, env) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = spawn(process.execPath, step.argv, { cwd: ROOT, env });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', (e) => (out += String(e)));
    child.on('close', (code, signal) => {
      const r = { name: step.name, code: code === null ? 1 : code, signal, secs: (Date.now() - t0) / 1000 };
      process.stdout.write(`\n${r.code === 0 ? 'ok  ' : 'FAIL'} ${step.name} (${r.secs.toFixed(1)}s)${signal ? ' ' + signal : ''}\n`);
      if (out.trim()) process.stdout.write(out.replace(/\s+$/, '').replace(/^/gm, '    | ') + '\n');
      resolve(r);
    });
  });
}

// The longest steps of a pool start first when it runs more than one at a time, so the group does not wait on one that began
// last (about a minute or more each on a 2026 laptop). Order only: every step still runs.
const LONG_FIRST = ['tests/bracket_search.js', 'tests/conversion_sizing.js', 'tests/survivor_symmetry.js', 'tests/legacy_state.js', 'tests/cliff_plan.js', 'tests/snapshot.js'];

async function runGroup(group) {
  const n = group.alone ? 1 : Math.min(jobs, group.steps.length);
  const env = { ...process.env };
  if (n > 1 && !env.FIRE_TEST_WORKERS) env.FIRE_TEST_WORKERS = '2';
  const rank = (s) => (LONG_FIRST.includes(s.name) ? LONG_FIRST.indexOf(s.name) : LONG_FIRST.length);
  const steps = n > 1 ? [...group.steps].sort((a, b) => rank(a) - rank(b)) : group.steps;
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < steps.length) results.push(await runOne(steps[next++], env));
  };
  await Promise.all(Array.from({ length: n }, worker));
  return results;
}

(async () => {
  const t0 = Date.now();
  const all = [];
  for (const group of GROUPS) {
    const g0 = Date.now();
    const results = await runGroup(group);
    all.push(...results);
    const failed = results.filter((r) => r.code !== 0);
    console.log(`\n== ${group.name}: ${results.length - failed.length} of ${results.length} passed in ${((Date.now() - g0) / 1000).toFixed(1)}s`);
    if (failed.length) {
      console.log(`\nnpm_test: FAILED in group ${group.name}: ${failed.map((r) => r.name).join(', ')} (later groups not run)`);
      process.exit(1);
    }
  }
  const slow = [...all].sort((a, b) => b.secs - a.secs).slice(0, 5).map((r) => `${r.name} ${r.secs.toFixed(0)}s`);
  console.log(`\nnpm_test: all ${all.length} steps passed in ${((Date.now() - t0) / 1000).toFixed(1)}s (${jobs} jobs; slowest: ${slow.join(', ')})`);
})();
