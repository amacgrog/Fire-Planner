// Runs every Playwright UI script at the repo root (`test_*.js`) against the built dist/, and fails if any fails.
// Not part of `npm test`: CI runs it as its own step (`npm run test:ui`, which builds first). Every root script is
// picked up by its name, so a new `test_foo.js` is in CI as soon as it is committed.
//   node tests/ui_scripts.js [--jobs N] [test_foo.js ...]
// Scripts run N at a time (default 2), each in its own Node process; a script in SERIAL asserts a wall-clock limit and runs
// afterwards, one at a time, so a parallel neighbour cannot slow it. None does at present (test_optimizer_ui.js, the last, went
// with the old optimizer in Batch 5 step 5).
// Every script runs with the guidance jobs held (tests/helpers/hold-guidance.js, preloaded with `node -r`): they wait for the
// script's __test_flushGuidance() instead of running on their own timers. A script in HOLD_OFF runs them on their timers, as
// a person's page does: the two guidance scripts, whose checks are about the jobs themselves. A single-script run
// (`node test_foo.js`) is not held.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SERIAL = new Set();
const HOLD_OFF = new Set(['test_guidance.js', 'test_guidance_answers.js']);
const HOLD = path.join(__dirname, 'helpers', 'hold-guidance.js');
// Report mode of the undo history's state-writes check: every script is preloaded with tests/helpers/check-state-writes.js (HOLD_OFF
// ones too), which writes the keys the page wrote outside applyEdit to <STATE_WRITES_DIR>/<script>.json; the runner sums them.
const CHECK = path.join(__dirname, 'helpers', 'check-state-writes.js');
const WRITES_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'state-writes-'));

const args = process.argv.slice(2);
let jobs = 2;
const named = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--jobs') jobs = Math.max(1, Number(args[++i]) || 1);
  else named.push(path.basename(args[i]));
}
const all = fs.readdirSync(ROOT).filter((f) => /^test_.*\.js$/.test(f)).sort();
const missing = named.filter((f) => !all.includes(f));
if (missing.length) {
  console.error('ui_scripts: no such root script: ' + missing.join(', '));
  process.exit(1);
}
const scripts = named.length ? named : all;
if (!scripts.length) {
  console.error('ui_scripts: no test_*.js scripts at the repo root');
  process.exit(1);
}

function runOne(file) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const preloads = [...(HOLD_OFF.has(file) ? [] : ['-r', HOLD]), '-r', CHECK];
    const child = spawn(process.execPath, [...preloads, file], { cwd: ROOT, env: { ...process.env, STATE_WRITES_DIR: WRITES_DIR } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code, signal) => {
      const r = { file, code, signal, secs: (Date.now() - t0) / 1000, out };
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${file} (${r.secs.toFixed(1)}s)`);
      if (code !== 0) console.log(out.replace(/^/gm, '    | '));
      resolve(r);
    });
  });
}

async function pool(files, n) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < files.length) results.push(await runOne(files[next++]));
  };
  await Promise.all(Array.from({ length: Math.min(n, files.length) }, worker));
  return results;
}

// Prints the keys written outside applyEdit (report mode: never fails the run).
function reportStateWrites() {
  const byKey = {};
  for (const f of fs.readdirSync(WRITES_DIR).filter((n) => n.endsWith('.json')).sort()) {
    let counts = {};
    try { counts = JSON.parse(fs.readFileSync(path.join(WRITES_DIR, f), 'utf8')); } catch (e) { continue; }
    for (const [key, n] of Object.entries(counts)) {
      const e = byKey[key] || (byKey[key] = { total: 0, scripts: [] });
      e.total += n;
      e.scripts.push(f.replace(/\.json$/, '') + '.js');
    }
  }
  console.log('\nstate writes outside applyEdit (report mode):');
  const keys = Object.keys(byKey).sort();
  if (!keys.length) console.log('  none');
  for (const key of keys) console.log(`  ${key}: ${byKey[key].total} (${byKey[key].scripts.join(', ')})`);
  fs.rmSync(WRITES_DIR, { recursive: true, force: true });
}

(async () => {
  const t0 = Date.now();
  const results = [
    ...(await pool(scripts.filter((f) => !SERIAL.has(f)), jobs)),
    ...(await pool(scripts.filter((f) => SERIAL.has(f)), 1)),
  ];
  try {
    reportStateWrites();
  } catch (e) {
    console.warn('\nstate writes report failed (report mode: the result of the run is unchanged): ' + (e && e.message));
  }
  const failed = results.filter((r) => r.code !== 0);
  const wall = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\nui_scripts: ${results.length - failed.length} of ${results.length} passed in ${wall}s` + (failed.length ? `; failed: ${failed.map((r) => r.file).join(', ')}` : ''));
  process.exit(failed.length ? 1 : 0);
})();
