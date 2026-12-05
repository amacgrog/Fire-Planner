// Bracket search guard (Batch 5 step 3a, spec A5.3): over the scan grid's conversions-on, default-order households (384) plus the
// first 48 of them with Rhode Island and with Pennsylvania (owner decision 16), then the same 96 RI / PA rows with bondStart 'held'
// (names suffixed "; held"; Bond reserve follow-ups PR B: the sizing pass also sizes the user's bracket), the kept plan (bracket search on) against the
// user's-bracket plan (search off) on the standard projection: never an earlier depletion, never an earlier first draw on home
// equity (null = never = latest, for both). Exit 1 otherwise. Prints its seconds (target under 60).
// The households run on several pages at once (tests/helpers/page-pool.js; `--workers N`, default half the CPUs, at most 4); the
// output and the exit code do not depend on the count.
const { plannerPath } = require('./helpers/planner-path');
const { runChunked, workerCount } = require('./helpers/page-pool');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const RI_PA_COUNT = 48;

(async () => {
  const t0 = Date.now();
  const { scanHouseholds } = await import(pathToFileURL(path.resolve(__dirname, 'unit/helpers/scan-grid.mjs')).href);
  const base = scanHouseholds({ conversions: true, mode: 'default' });
  const items = [...base];
  for (const stateTax of ['ri', 'pa'])
    for (const x of base.slice(0, RI_PA_COUNT)) items.push({ name: `${x.name}; ${stateTax.toUpperCase()}`, patch: { ...x.patch, stateTax }, g: x.g });
  for (const stateTax of ['ri', 'pa'])
    for (const x of base.slice(0, RI_PA_COUNT)) items.push({ name: `${x.name}; ${stateTax.toUpperCase()}; held`, patch: { ...x.patch, stateTax, bondStart: 'held' }, g: x.g });
  const errors = [];
  const open = async (browser) => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
    await page.goto(pathToFileURL(plannerPath('Planner_US.html', ROOT)).href);
    await page.waitForFunction(() => typeof window.__test_setBracketSearch === 'function');
    return page;
  };
  const run = (page, slice) =>
    page.evaluate((patches) => {
      const st = window.__test_getState();
      const saved = JSON.parse(JSON.stringify(st));
      const was = window.__test_setBracketSearch(true);
      try {
        return patches.map((patch) => {
          Object.assign(st, patch);
          const read = () => { window.__test_refreshCliffPlan(); const s = window.__test_simulateRaw(); return { dep: s.depletedAge, home: s.homeDrawAge }; };
          window.__test_setBracketSearch(true);
          const on = read();
          const bracket = window.__test_cliffPlanState().bracket;
          window.__test_setBracketSearch(false);
          const off = read();
          for (const k of Object.keys(st)) delete st[k];
          Object.assign(st, JSON.parse(JSON.stringify(saved)));
          return { on, off, bracket };
        });
      } finally {
        window.__test_setBracketSearch(was);
        for (const k of Object.keys(st)) delete st[k];
        Object.assign(st, saved);
        window.__test_refreshCliffPlan();
      }
    }, slice.map((x) => x.patch));
  const workers = workerCount();
  const results = await runChunked({ items, chunk: 12, workers, open, run });
  const failures = [];
  let moved = 0;
  results.forEach((o, i) => {
    const never = (d) => (d == null ? Infinity : d);
    if (o.on.home === undefined || o.off.home === undefined) failures.push('homeDrawAge missing on the run: ' + items[i].name);
    if (o.on.dep !== o.off.dep || o.on.home !== o.off.home) moved++;
    if (never(o.on.dep) < never(o.off.dep)) failures.push(`earlier depletion ${o.on.dep} (kept ${o.bracket}%) vs ${o.off.dep}: ${items[i].name}`);
    if (never(o.on.home) < never(o.off.home)) failures.push(`earlier first home draw ${o.on.home} (kept ${o.bracket}%) vs ${o.off.home}: ${items[i].name}`);
  });
  if (errors.length) failures.push('page errors: ' + errors.join('; '));
  const secs = (Date.now() - t0) / 1000;
  console.log(`bracket_search: ${items.length} households (${base.length} + ${RI_PA_COUNT} RI + ${RI_PA_COUNT} PA, then the same ${2 * RI_PA_COUNT} RI / PA rows held), ${moved} with a different depletion or first home draw, ${secs.toFixed(1)} s (${workers} workers)`);
  if (failures.length) {
    console.error('FAIL:\n  ' + failures.join('\n  '));
    process.exit(1);
  }
  console.log('OK: the kept plan never depletes, or first draws on the house, earlier than the user\'s bracket');
})();
