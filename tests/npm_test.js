// `npm test`: builds dist/, then runs every check in GROUPS, group after group; a failed group stops the run (as the old
// `&&` chain stopped at its first failure), after every step of that group has finished and printed.
//   node tests/npm_test.js [--jobs N] [--group name[,name]] [--shard i/n] [--list]
// CI runs the groups in parallel jobs (.github/workflows/test.yml): `--group` runs only the named groups, and `--shard i/n` one
// part of a pool group (tests/helpers/shard.js). tests/ci_shards.js checks that the workflow covers every group and shard.
// The steps of a pool group run N at a time (default half the logical CPUs, at most 4; `--jobs 1` runs one at a time, in the
// listed order; with N > 1 the longest steps start first, so the group does not wait on one that began last), each in its own Node process, and print their whole output when they finish, so two steps' lines never
// interleave. An `alone` group runs its one step with nothing beside it: Vitest keeps every core busy with its own forks, and
// snapshot_ui.js runs 8 pages of its own and waits on wall-clock timers. The Playwright guards that spread their households over
// several pages (tests/helpers/page-pool.js) get FIRE_TEST_WORKERS = 2 when the pool runs more than one step, so the browsers
// do not crowd the machine. A new check goes in the group that matches it: a structural guard (no build output, no browser) in
// `guards`, a plain-Node or Playwright check of the built planners in `checks`.
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');
const { parseShard, shardOf } = require('./helpers/shard');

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
        'assemble_html', 'build_info', 'build_output', 'closure_analyzer', 'planner_path', 'closure_names', 'country_contract', 'state_modules',
        'marker_source', 'extraction_plan', 'extract_units', 'compare_builds', 'regroup_modules', 'core_purity', 'core_import',
        'ui_cycles', 'engine_purity', 'state_writes', 'state_writes_runner', 'estimate_sites', 'state_reads', 'refill_taxable', 'normalize_state_sites', 'no_bare_imports', 'no_markers', 'doc_paths', 'main_entry', 'module_map',
        'module_names', 'src_paths', 'example_start', 'ci_shards',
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

// Seconds of the longest steps on a CI runner (2026-12-27; every other step is under 35 s), to order a pool and balance its shards.
const SECS = {
  'tests/bracket_search.js': 237, 'tests/conversion_sizing.js': 108, 'tests/legacy_state.js': 105, 'tests/survivor_symmetry.js': 90,
  'tests/deductions.js': 32, 'tests/dividend_income.js': 31, 'tests/snapshot.js': 31, 'tests/cliff_plan.js': 28,
  'tests/child_dependents.js': 26, 'tests/golden.js': 23, 'tests/medicare_enrollment.js': 23,
};
const secsOf = (step) => SECS[step.name] || 7;

module.exports = { GROUPS, secsOf };

if (require.main === module) main();

function main() {
  const args = process.argv.slice(2);
  const cpus = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
  let jobs = Math.max(1, Math.min(4, Math.floor(cpus / 2)));
  let only = null, shard = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--jobs') jobs = Math.max(1, Number(args[++i]) || 1);
    else if (args[i] === '--group') only = (args[++i] || '').split(',');
    else if (args[i] === '--shard') shard = parseShard(args[++i]);
    else if (args[i] === '--list') {
      GROUPS.forEach((g) => console.log(`${g.name}${g.alone ? ' (alone)' : ''}:\n` + g.steps.map((s) => '  ' + s.name).join('\n')));
      process.exit(0);
    } else {
      console.error('npm_test: unknown argument ' + args[i] + ' (--jobs N, --group name[,name], --shard i/n, --list)');
      process.exit(1);
    }
  }
  const unknown = (only || []).filter((n) => !GROUPS.some((g) => g.name === n));
  if (unknown.length) throw new Error('npm_test: no such group: ' + unknown.join(', '));
  let groups = only ? GROUPS.filter((g) => only.includes(g.name)) : GROUPS;
  if (shard) {
    if (groups.length !== 1 || groups[0].alone) throw new Error('npm_test: --shard needs --group with one pool group');
    groups = [{ ...groups[0], steps: shardOf(groups[0].steps, shard, secsOf) }];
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

  async function runGroup(group) {
    const n = group.alone ? 1 : Math.min(jobs, group.steps.length);
    const env = { ...process.env };
    if (n > 1 && !env.FIRE_TEST_WORKERS) env.FIRE_TEST_WORKERS = '2';
    const steps = n > 1 ? [...group.steps].sort((a, b) => secsOf(b) - secsOf(a)) : group.steps;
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
    for (const group of groups) {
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
}
