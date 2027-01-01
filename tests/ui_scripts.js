// Runs every Playwright UI script at the repo root (`test_*.js`) against the built dist/, and fails if any fails.
// Not part of `npm test`: CI runs it in parallel shards, and `npm run test:ui` runs it whole (building first). Every root script is
// picked up by its name, so a new `test_foo.js` is in CI as soon as it is committed.
//   node tests/ui_scripts.js [--jobs N] [--shard i/n] [test_foo.js ...]
// `--shard i/n` runs one part of the scripts (tests/helpers/shard.js): CI runs the parts in parallel jobs. The longest start first.
// Scripts run N at a time (default 2), each in its own Node process; a script in SERIAL asserts a wall-clock limit and runs
// afterwards, one at a time, so a parallel neighbour cannot slow it. None does at present (test_optimizer_ui.js, the last, went
// with the old optimizer in Batch 5 step 5).
// Every script runs with the guidance jobs held (tests/helpers/hold-guidance.js, preloaded with `node -r`): they wait for the
// script's __test_flushGuidance() instead of running on their own timers. A script in HOLD_OFF runs them on their timers, as
// a person's page does: the two guidance scripts, whose checks are about the jobs themselves, and test_part_year_retirement.js, whose
// check is that the jobs end. A single-script run
// (`node test_foo.js`) is not held.
// Every script also runs with every input section shown (tests/helpers/show-all-sections.js, preloaded the same way), so a
// fill or click on a field in a section that is not open does not wait 30 s. A script in SHOW_ALL_OFF tests the real section
// filter: the input rail's two scripts and test_card_layout.js. A single-script run of any other script needs
// `node -r ./tests/helpers/show-all-sections.js test_foo.js`.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseShard, shardOf } = require('./helpers/shard');

const ROOT = path.resolve(__dirname, '..');
const SERIAL = new Set();
const HOLD_OFF = new Set(['test_guidance.js', 'test_guidance_answers.js', 'test_part_year_retirement.js', 'test_fresh_first_visit.js', 'test_fresh_phone.js']);
const HOLD = path.join(__dirname, 'helpers', 'hold-guidance.js');
const SHOW_ALL_OFF = new Set(['test_input_rail.js', 'test_phone_inputs.js', 'test_card_layout.js', 'test_phone_first_screen.js', 'test_fresh_first_visit.js', 'test_fresh_savings.js', 'test_fresh_setup.js', 'test_fresh_typing.js', 'test_fresh_phone.js', 'test_fresh_budget.js']);
const SHOW_ALL = path.join(__dirname, 'helpers', 'show-all-sections.js');
// Every script but these starts on the example couple with every input answered (tests/helpers/example-start.js), not on the blank
// plan a person's first visit opens on: these test that first visit, the setup and the example view.
const EXAMPLE_START_OFF = new Set(['test_fresh_first_visit.js', 'test_fresh_setup.js', 'test_fresh_savings.js', 'test_fresh_example.js', 'test_fresh_typing.js', 'test_fresh_phone.js', 'test_fresh_budget.js', 'test_fresh_goals.js']);
const EXAMPLE_START = path.join(__dirname, 'helpers', 'example-start.js');
// Check mode of the undo history's state-writes check: every script is preloaded with tests/helpers/check-state-writes.js (HOLD_OFF
// ones too), which writes the keys the page wrote outside applyEdit to <STATE_WRITES_DIR>/<script>.json; a script whose file lists any key fails.
const CHECK = path.join(__dirname, 'helpers', 'check-state-writes.js');

// The verdict on one script's run: its exit status and the keys it wrote outside applyEdit (`writes`: the parsed
// <WRITES_DIR>/<script>.json, null when missing or unparseable). A killed run (signal set, code null) fails.
function verdict({ code, signal, writes }) {
  if (code !== 0) return { ok: false, reason: code === null ? `killed by ${signal}` : `exit code ${code}` };
  if (writes === null || writes === undefined) return { ok: false, reason: 'no state-writes report' };
  const keys = Object.keys(writes);
  if (keys.length) return { ok: false, reason: `state written outside applyEdit: ${keys.join(', ')}` };
  return { ok: true, reason: '' };
}

// Seconds of the longest scripts on a CI runner (2026-12-27; every other script is under 35 s), to order the pool and balance its shards.
const SECS = {
  'test_phone_first_screen.js': 290, 'test_undo_history.js': 137, 'test_input_rail.js': 133, 'test_plan_optimizer.js': 115,
  'test_plan_optimizer_deeper.js': 82, 'test_market_scenario.js': 72, 'test_card_columns.js': 69, 'test_phone_inputs.js': 67,
  'test_dynamic_lists.js': 52, 'test_card_layout.js': 51, 'test_plan_optimizer_history.js': 48, 'test_bond_defaults_note.js': 39,
  'test_chart_fullscreen.js': 33, 'test_history_bond_range.js': 32, 'test_market_scenario_mode.js': 31, 'test_guidance_answers.js': 30,
  'test_wizard_accounts.js': 30, 'test_cash_flow_chart.js': 29, 'test_move_preview.js': 28,
};
const secsOf = (file) => SECS[file] || 13;
const rootScripts = () => fs.readdirSync(ROOT).filter((f) => /^test_.*\.js$/.test(f)).sort();

module.exports = { verdict, rootScripts, secsOf };

if (require.main === module) {
  const WRITES_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'state-writes-'));

  const args = process.argv.slice(2);
  let jobs = 2, shard = null;
  const named = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--jobs') jobs = Math.max(1, Number(args[++i]) || 1);
    else if (args[i] === '--shard') shard = parseShard(args[++i]);
    else named.push(path.basename(args[i]));
  }
  const all = rootScripts();
  const missing = named.filter((f) => !all.includes(f));
  if (missing.length) {
    console.error('ui_scripts: no such root script: ' + missing.join(', '));
    process.exit(1);
  }
  const picked = named.length ? named : all;
  const scripts = (shard ? shardOf(picked, shard, secsOf) : [...picked]).sort((a, b) => secsOf(b) - secsOf(a));
  if (!scripts.length) {
    console.error('ui_scripts: no test_*.js scripts at the repo root');
    process.exit(1);
  }

  const runOne = (file) => new Promise((resolve) => {
    const t0 = Date.now();
    const preloads = [...(HOLD_OFF.has(file) ? [] : ['-r', HOLD]), ...(SHOW_ALL_OFF.has(file) ? [] : ['-r', SHOW_ALL]), ...(EXAMPLE_START_OFF.has(file) ? [] : ['-r', EXAMPLE_START]), '-r', CHECK];
    const child = spawn(process.execPath, [...preloads, file], { cwd: ROOT, env: { ...process.env, STATE_WRITES_DIR: WRITES_DIR } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code, signal) => {
      let writes = null;
      try { writes = JSON.parse(fs.readFileSync(path.join(WRITES_DIR, file.replace(/\.js$/, '') + '.json'), 'utf8')); } catch (e) { writes = null; }
      const v = verdict({ code, signal, writes });
      const r = { file, ok: v.ok, secs: (Date.now() - t0) / 1000, out };
      console.log(`${v.ok ? 'ok  ' : 'FAIL'} ${file} (${r.secs.toFixed(1)}s)` + (v.ok ? '' : ` (${v.reason})`));
      if (!v.ok) console.log(out.replace(/^/gm, '    | '));
      r.writes = writes || {};
      resolve(r);
    });
  });

  const pool = async (files, n) => {
    const results = [];
    let next = 0;
    const worker = async () => {
      while (next < files.length) results.push(await runOne(files[next++]));
    };
    await Promise.all(Array.from({ length: Math.min(n, files.length) }, worker));
    return results;
  };

  // Prints the keys written outside applyEdit, summed over the scripts.
  const printStateWrites = (results) => {
    const byKey = {};
    for (const r of results) {
      for (const [key, n] of Object.entries(r.writes)) {
        const e = byKey[key] || (byKey[key] = { total: 0, scripts: [] });
        e.total += n;
        e.scripts.push(r.file);
      }
    }
    console.log('\nstate writes outside applyEdit:');
    const keys = Object.keys(byKey).sort();
    if (!keys.length) console.log('  none');
    for (const key of keys) console.log(`  ${key}: ${byKey[key].total} (${byKey[key].scripts.join(', ')})`);
    fs.rmSync(WRITES_DIR, { recursive: true, force: true });
  };

  (async () => {
    const t0 = Date.now();
    const results = [
      ...(await pool(scripts.filter((f) => !SERIAL.has(f)), jobs)),
      ...(await pool(scripts.filter((f) => SERIAL.has(f)), 1)),
    ];
    printStateWrites(results);
    const failed = results.filter((r) => !r.ok);
    const wall = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`\nui_scripts: ${results.length - failed.length} of ${results.length} passed in ${wall}s` + (failed.length ? `; failed: ${failed.map((r) => r.file).join(', ')}` : ''));
    process.exit(failed.length ? 1 : 0);
  })();
}
