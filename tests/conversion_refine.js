// The conversion refinement sweep's measurement (plan 2026-12-16-conversion-refine-sweep.md, Task 3; not in `npm test`, run by
// hand after `npm run build`). Each household is planned with the sweep off and on (window.__test_planWithRefine(on, budget): the
// state's planning with storedPlan nulled, `refine` forced, ctx.test.refineRunBudget at each budget), and the script prints, per
// household and in total: the end value difference of the kept candidates (in % and in today's dollars: the nominal difference over
// the last row's inflation factor), run-out and first home draw for both, report.sized.refine's runs, kept, budgetHit and via,
// and the planning's wall time for both. It exits 1 when the sweep-on plan is worse by the via rule (conversion-refine.test.js's
// viaRule: noWorse against the refine false planning, or with via 'off' against the levers-off planning with refine on). On the
// mix-on households it also plans toggle off (levers { order: false, split: false }) with the sweep on, and exits 1 when toggle
// on is not noWorse than it, unless the refine false pair fails the same way (pre-existing, printed). It lists every household
// reaching via 'off' or 'unrefined', or whose toggle-off sweep kept a plan (one more planning with ctx.test.refineCheck 'off':
// with a sweep kept, via is 'off' exactly when toggle off's sweep kept). Made-up households only.
//
//   node tests/conversion_refine.js [--sets scan,work,rh] [--budgets 48,64,128] [--scan-budgets 128] [--every N]
//                                    [--workers N] [--out FILE.json] [--root DIR]
//   node tests/conversion_refine.js --optimize OFFDIR,ONDIR [--workers N] [--out FILE.json]
//   node tests/conversion_refine.js --callers NAME=DIR,NAME=DIR,... [--caller-set gap|rh] [--rounds 3] [--out FILE.json]
//
// The households: `scan`, the scan grid's 384 conversions-on, default-order households (tests/unit/helpers/scan-grid.mjs) with the
// Quick start search (`--every N` keeps every Nth); `work`, a working-years grid of 32 households (household R's fields with MFJ, A
// 36 and B 37, A retiring at 47 or 55, B 0 or 7 years before, IL or MA, traditional 401(k) A $300,000 or $700,000, spending
// $40,000 or $70,000, the mix on, conversions at 10% from 2 years before A retires to 68), each in 'quick' and 'thorough' (64);
// `rh`, households R and H (tests/unit/helpers/refine-household.json, start-search-household.json, Quick). `--budgets` applies to
// work and rh, `--scan-budgets` to scan.
// --optimize OFFDIR,ONDIR: the working-years grid's Optimize winner (__test_optimizePlan('endValue')) in two builds (OFFDIR the
// sweep off, ONDIR a local build with REFINE_QUICK and REFINE_THOROUGH true): the households whose winner kind or plan changes.
// Information only (Optimize's sized re-plannings run with startSearch 'off', so only the base planning is refined).
// --callers: per build (NAME=DIR), on bench_planning's households (the gap cases at life 75 and 100, the mix off and on), the time
// of the guidance flush (__test_flushGuidance() after a flushed full render), the scenario comparison (__test_scenarioMetrics),
// the claiming search (__test_flushClaimSearch(), the card open) and one history search (__test_optimizePlan('histSurvive'));
// medians of `--rounds` input changes (spending +7 dollars each, a state no cache has seen), the history search once. The gap cases
// claim no Social Security (the claiming search has nothing to search there): `--caller-set rh` times R and H (mix off and on)
// instead, their benefits entered at full retirement age (`ssBenefitBasisA/B: 'pia'`) so the claiming search runs.
// Every input section is displayed (the panel shows one section otherwise): this script acts on, or reads, fields of several.
require('./helpers/example-start');
require('./helpers/show-all-sections');
const { chromium } = require('playwright');
const { runChunked, workerCount } = require('./helpers/page-pool');
const { plannerPath } = require('./helpers/planner-path');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const ROOT = path.resolve(opt('--root', path.resolve(__dirname, '..')));
const SETS = opt('--sets', 'scan,work,rh').split(',');
const BUDGETS = opt('--budgets', '48,64,128').split(',').map(Number);
const SCAN_BUDGETS = opt('--scan-budgets', '128').split(',').map(Number);
const EVERY = Number(opt('--every', 1));
const OUT = opt('--out', null);
const OPTIMIZE = opt('--optimize', null);
const CALLERS = opt('--callers', null);
const ROUNDS = Number(opt('--rounds', 3));
const CALLER_SET = opt('--caller-set', 'gap');
const LEVERS_OFF = { order: false, split: false };
const STORAGE_KEY = 'fireCouplePlanner.massachusettsOffline.v1';
const readJson = (f) => JSON.parse(fs.readFileSync(path.resolve(__dirname, 'unit/helpers', f), 'utf8'));
const R = readJson('refine-household.json');
const H = { ...readJson('start-search-household.json'), rothConvStartSearch: 'quick' };

// The working-years grid (64): household R's fields under each combination, in 'quick' and 'thorough'.
function workGrid() {
  const out = [];
  for (const retireA of [47, 55])
    for (const gapB of [0, 7])
      for (const st of ['il', 'ma'])
        for (const trad of [300000, 700000])
          for (const spending of [40000, 70000])
            for (const mode of ['quick', 'thorough'])
              out.push({
                name: `work: A retires ${retireA}, B ${gapB} years before; ${st.toUpperCase()}; 401(k) A ${trad / 1000}k; spending ${spending / 1000}k; ${mode}`,
                mixOn: true,
                patch: { ...R, singlePerson: false, filingStatus: 'mfj', ageA: 36, ageB: 37, retireAgeA: retireA, retireAgeB: retireA - gapB, stateTax: st, trad401kA: trad, spending, withdrawalMixEnabled: true, rothConvEnabled: true, rothConvBracket: 10, rothConvStartAge: retireA - 2, rothConvEndAge: 68, rothConvStartSearch: mode },
              });
  return out;
}

const med = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pctl = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; };
const late = (x) => (x == null ? Infinity : x);
// Neither age of `a` earlier than `b`'s; with both equal, `a`'s value no lower (conversion-refine.test.js's noWorse).
const noWorse = (a, b) => late(a.depletedAge) >= late(b.depletedAge) && late(a.homeDrawAge) >= late(b.homeDrawAge) && (late(a.depletedAge) !== late(b.depletedAge) || late(a.homeDrawAge) !== late(b.homeDrawAge) || a.value >= b.value);
const age = (x) => (x == null ? 'never' : String(x));
const money = (x) => (x < 0 ? '-$' : '$') + Math.round(Math.abs(x)).toLocaleString('en-US');

async function openPage(browser, root) {
  const page = await browser.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.addInitScript('globalThis.__testHoldGuidance = true;');
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  await page.goto(pathToFileURL(plannerPath('Planner_US.html', root)).href);
  await page.waitForFunction(() => typeof window.__test_planWithRefine === 'function' || typeof window.__test_optimizePlan === 'function');
  // a warm-up planning (the first planning on a page also compiles the engine, which would count against the first household)
  await page.evaluate(() => { if (typeof window.__test_planWithRefine === 'function') { window.__test_planWithRefine(false); window.__test_planWithRefine(true); } });
  return page;
}

// One chunk of households on one page: per household, the plannings the measurement needs (in-page, a plain-figure result).
const measureChunk = (page, slice) =>
  page.evaluate(({ items, LEVERS_OFF }) => {
    window.__refineBase ??= JSON.parse(JSON.stringify(window.__test_getState()));
    const late = (x) => (x == null ? Infinity : x);
    const noWorse = (a, b) => late(a.depletedAge) >= late(b.depletedAge) && late(a.homeDrawAge) >= late(b.homeDrawAge) && (late(a.depletedAge) !== late(b.depletedAge) || late(a.homeDrawAge) !== late(b.homeDrawAge) || a.value >= b.value);
    const plan = (on, budget, o) => {
      const t0 = performance.now();
      const out = window.__test_planWithRefine(on, budget, o);
      const ms = performance.now() - t0;
      const r = out.report;
      const kc = r.candidates[r.keptIndex];
      const sz = r.sized || null;
      return { ms, k: { depletedAge: kc.depletedAge, homeDrawAge: kc.homeDrawAge, value: kc.value }, refine: sz && sz.refine ? sz.refine : null, ran: !!(sz && sz.refine), starts: sz && sz.starts ? sz.starts.kept : null, conv: out.plan ? out.plan.conv : null };
    };
    try {
      return items.map(({ patch, mixOn, budgets }) => {
        window.__test_replaceState({ ...window.__refineBase, ...patch });
        const offRun = window.__test_runPlanMode({ planMode: 'off' });
        const last = offRun.rows[offRun.rows.length - 1];
        const lastF = last.endFactor ?? Math.pow(1 + Number(window.__test_getState().inflation) / 100, last.year + 1);
        const off = plan(false, null);
        delete off.conv;
        let loOff = null;
        const res = { lastF, off, budgets: {} };
        for (const b of budgets) {
          const on = plan(true, b);
          const via = on.refine ? on.refine.via : 'none';
          const x = { on };
          if (mixOn) {
            x.lo = plan(true, b, { levers: LEVERS_OFF });
            delete x.lo.conv;
            x.guarantee = noWorse(on.k, x.lo.k);
            if (!x.guarantee) {
              loOff ??= plan(false, null, { levers: LEVERS_OFF });
              x.preexisting = !noWorse(off.k, loOff.k);
            }
            // whether toggle off's sweep kept a plan: 'off' implies it, 'none' rules it out; else the refineCheck 'off' seam tells
            if (via === 'off') x.offKept = true;
            else if (via === 'none') x.offKept = false;
            else x.offKept = window.__test_planWithRefine(true, b, { refineCheck: 'off' }).report.sized.refine.via === 'off';
          }
          // the via rule's reference: the levers-off planning with refine on when via is 'off', else refine false
          x.viaOk = noWorse(on.k, via === 'off' ? x.lo.k : off.k);
          delete on.conv;
          res.budgets[b] = x;
        }
        return res;
      });
    } finally {
      window.__test_replaceState(window.__refineBase);
    }
  }, { items: slice.map((x) => ({ patch: x.patch, mixOn: x.mixOn, budgets: x.budgets })), LEVERS_OFF });

async function measure() {
  const t0 = Date.now();
  const items = [];
  if (SETS.includes('scan')) {
    const { scanHouseholds } = await import(pathToFileURL(path.resolve(__dirname, 'unit/helpers/scan-grid.mjs')).href);
    scanHouseholds({ conversions: true, mode: 'default' }).forEach((x, i) => {
      if (i % EVERY === 0) items.push({ set: 'scan', name: 'scan: ' + x.name, mixOn: false, budgets: SCAN_BUDGETS, patch: { ...x.patch, rothConvStartSearch: 'quick' } });
    });
  }
  if (SETS.includes('work')) for (const x of workGrid()) items.push({ set: 'work', ...x, budgets: BUDGETS });
  if (SETS.includes('rh')) {
    items.push({ set: 'rh', name: 'R (mix on)', mixOn: true, budgets: BUDGETS, patch: R });
    items.push({ set: 'rh', name: 'H (mix on)', mixOn: !!H.withdrawalMixEnabled, budgets: BUDGETS, patch: H });
  }
  const errors = [];
  const workers = workerCount();
  const results = await runChunked({
    items, chunk: 2, workers,
    open: async (browser) => { const p = await openPage(browser, ROOT); p.on('pageerror', (e) => errors.push(e.message)); return p; },
    run: measureChunk,
  });
  const failures = [];
  const notable = [];
  const rows = [];
  results.forEach((r, i) => {
    const it = items[i];
    for (const b of it.budgets) {
      const x = r.budgets[b];
      const d = x.on.k.value - r.off.k.value;
      const row = {
        set: it.set, name: it.name, budget: b, mixOn: it.mixOn,
        offK: r.off.k, onK: x.on.k, gainNominal: d, gainToday: d / r.lastF, gainPct: (100 * d) / r.off.k.value,
        offMs: r.off.ms, onMs: x.on.ms, refine: x.on.refine, ran: x.on.ran, startKept: x.on.starts,
        viaOk: x.viaOk, guarantee: x.guarantee ?? null, preexisting: x.preexisting ?? null, offKept: x.offKept ?? null, loK: x.lo ? x.lo.k : null,
      };
      rows.push(row);
      const via = row.refine ? row.refine.via : 'none';
      const tag = `${it.name} @${b}`;
      if (!x.viaOk) failures.push(`worse by the via rule (via ${via}): ${tag}: on ${age(x.on.k.depletedAge)}/${age(x.on.k.homeDrawAge)}/${x.on.k.value} vs ${via === 'off' ? 'levers-off refined' : 'refine false'}`);
      if (it.mixOn && !x.guarantee) (x.preexisting ? notable : failures).push(`toggle on not noWorse than toggle off, both refined${x.preexisting ? ' (pre-existing: refine false fails the same way)' : ''}: ${tag}`);
      if (via === 'off' || via === 'unrefined' || x.offKept) notable.push(`via ${via}, toggle off's sweep kept ${x.offKept}: ${tag}`);
    }
  });
  errors.forEach((e) => failures.push('page error: ' + e));

  // per household
  for (const w of rows) {
    const f = w.refine || { runs: 0, kept: false, budgetHit: false, via: 'none' };
    console.log(`${w.name} @${w.budget}: ${w.gainPct >= 0 ? '+' : ''}${w.gainPct.toFixed(3)}% (${money(w.gainToday)} today); run-out ${age(w.offK.depletedAge)} -> ${age(w.onK.depletedAge)}, home ${age(w.offK.homeDrawAge)} -> ${age(w.onK.homeDrawAge)}; runs ${f.runs}, kept ${f.kept}, budgetHit ${f.budgetHit}, via ${f.via}${w.mixOn ? `, toggle-off sweep kept ${w.offKept}` : ''}; ${w.offMs.toFixed(0)} -> ${w.onMs.toFixed(0)} ms`);
  }
  // totals per set and budget
  console.log('\nsummary (per set and budget):');
  const groups = new Map();
  for (const w of rows) {
    const key = `${w.set} @${w.budget}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(w);
  }
  const summary = [];
  for (const [key, g] of groups) {
    const kept = g.filter((w) => w.refine && w.refine.kept);
    const ran = g.filter((w) => w.ran);
    const runs = g.map((w) => (w.refine ? w.refine.runs : 0));
    const gp = kept.map((w) => w.gainPct), gt = kept.map((w) => w.gainToday);
    const s = {
      key, households: g.length, ran: ran.length, kept: kept.length, budgetHits: g.filter((w) => w.refine && w.refine.budgetHit).length,
      vias: g.reduce((m, w) => ((m[w.refine ? w.refine.via : 'none'] = (m[w.refine ? w.refine.via : 'none'] || 0) + 1), m), {}),
      runsMedian: med(runs), runsP90: pctl(runs, 0.9), runsMax: Math.max(...runs),
      gainPctMedian: med(gp), gainPctP90: pctl(gp, 0.9), gainPctMax: gp.length ? Math.max(...gp) : null,
      gainTodayMedian: med(gt), gainTodayP90: pctl(gt, 0.9), gainTodayMax: gt.length ? Math.max(...gt) : null, gainTodaySum: gt.reduce((a, b) => a + b, 0),
      laterAges: g.filter((w) => late(w.onK.depletedAge) > late(w.offK.depletedAge) || late(w.onK.homeDrawAge) > late(w.offK.homeDrawAge)).length,
      offMsMedian: med(g.map((w) => w.offMs)), onMsMedian: med(g.map((w) => w.onMs)), addedMsMedian: med(g.map((w) => w.onMs - w.offMs)), addedMsP90: pctl(g.map((w) => w.onMs - w.offMs), 0.9),
      worse: g.filter((w) => !w.viaOk).length, guaranteeFails: g.filter((w) => w.guarantee === false).length,
    };
    summary.push(s);
    const fx = (v, d = 3) => (v == null ? '-' : v.toFixed(d));
    console.log(`  ${key}: ${s.households} households, the sweep ran on ${s.ran}, kept ${s.kept} (${s.laterAges} with a later age), worse ${s.worse}, guarantee fails ${s.guaranteeFails}; via ${JSON.stringify(s.vias)}; budget hit ${s.budgetHits}`);
    console.log(`    runs median ${s.runsMedian}, p90 ${s.runsP90}, max ${s.runsMax}; gain when kept: median ${fx(s.gainPctMedian)}% / ${s.gainTodayMedian == null ? '-' : money(s.gainTodayMedian)}, p90 ${fx(s.gainPctP90)}% / ${s.gainTodayP90 == null ? '-' : money(s.gainTodayP90)}, max ${fx(s.gainPctMax)}% / ${s.gainTodayMax == null ? '-' : money(s.gainTodayMax)}, sum ${money(s.gainTodaySum)}`);
    console.log(`    planning ms median: off ${s.offMsMedian.toFixed(0)}, on ${s.onMsMedian.toFixed(0)}, added median ${s.addedMsMedian.toFixed(0)} (p90 ${s.addedMsP90.toFixed(0)})`);
  }
  if (notable.length) console.log('\nnotable (via off / unrefined, a kept toggle-off sweep, pre-existing toggle results):\n  ' + notable.join('\n  '));
  else console.log('\nnotable: no household reaches via off or unrefined, or keeps a toggle-off sweep');
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ rows, summary, notable, failures }, null, 1));
  console.log(`\n${items.length} households, ${((Date.now() - t0) / 1000).toFixed(0)} s (${workers} workers)`);
  if (failures.length) {
    console.error('FAIL:\n  ' + failures.join('\n  '));
    process.exit(1);
  }
  console.log('OK: the sweep-on plan is never worse by the via rule, and toggle on is noWorse than toggle off (both refined)');
}

// Optimize winners in two builds (the working-years grid).
async function optimize() {
  const [offRoot, onRoot] = OPTIMIZE.split(',').map((d) => path.resolve(d));
  const items = workGrid();
  const errors = [];
  const runIn = (root) =>
    runChunked({
      items, chunk: 2, workers: workerCount(),
      open: async (browser) => { const p = await openPage(browser, root); p.on('pageerror', (e) => errors.push(e.message)); return p; },
      run: (page, slice) =>
        page.evaluate((patches) => {
          window.__optBase ??= JSON.parse(JSON.stringify(window.__test_getState()));
          return patches.map((patch) => {
            window.__test_replaceState({ ...window.__optBase, ...patch });
            const t0 = performance.now();
            const r = window.__test_optimizePlan('endValue');
            return { ms: performance.now() - t0, winner: r.winner, gain: r.gain, measure: r.measure, plan: JSON.stringify(r.plan) };
          });
        }, slice.map((x) => x.patch)),
    });
  const t0 = Date.now();
  const a = await runIn(offRoot), b = await runIn(onRoot);
  let kindFlips = 0, planFlips = 0;
  const lines = [];
  items.forEach((it, i) => {
    const kind = a[i].winner !== b[i].winner, pl = a[i].plan !== b[i].plan;
    if (kind) kindFlips++;
    if (pl) planFlips++;
    if (kind || pl) lines.push(`${it.name}: winner ${a[i].winner} -> ${b[i].winner}${pl ? ', plan differs' : ''}; value ${Math.round(a[i].measure ? a[i].measure.value : 0)} -> ${Math.round(b[i].measure ? b[i].measure.value : 0)}`);
  });
  console.log(lines.join('\n'));
  console.log(`optimize: ${items.length} households; winner kind changes on ${kindFlips}, the winner's plan on ${planFlips}; Optimize ms median ${med(a.map((x) => x.ms)).toFixed(0)} (off) -> ${med(b.map((x) => x.ms)).toFixed(0)} (on); winners off ${JSON.stringify(a.reduce((m, x) => ((m[x.winner] = (m[x.winner] || 0) + 1), m), {}))}, on ${JSON.stringify(b.reduce((m, x) => ((m[x.winner] = (m[x.winner] || 0) + 1), m), {}))}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ off: a, on: b, kindFlips, planFlips }, null, 1));
  if (errors.length) {
    console.error('FAIL: page errors: ' + errors.join('; '));
    process.exit(1);
  }
}

// The callers' times per build (bench_planning's households).
async function callers() {
  const trees = CALLERS.split(',').map((s) => { const [n, d] = s.split('='); return [n, path.resolve(d)]; });
  const { GAP_CASES } = await import(pathToFileURL(path.join(__dirname, 'unit/helpers/scan-grid.mjs')).href);
  const browser = await chromium.launch();
  const out = [];
  let failed = false;
  const households = [];
  if (CALLER_SET === 'rh') for (const [n, h] of [['R', R], ['H', H]]) for (const toggle of [false, true]) households.push({ name: `${n} toggle ${toggle ? 'on' : 'off'}`, patch: { ...h, withdrawalMixEnabled: toggle, ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia' } });
  else
    for (const g of GAP_CASES) for (const life of [75, 100]) for (const toggle of [false, true])
      households.push({ name: `${(g.name.match(/\((\w+)\)/) || [, g.name])[1]} @${life} toggle ${toggle ? 'on' : 'off'}`, patch: { ...g.patch(life, life), withdrawalMixEnabled: toggle } });
  for (const { name, patch } of households) {
    for (const [tree, root] of trees) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await context.addInitScript('globalThis.__testHoldGuidance = true;');
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('dialog', (d) => d.accept());
      await page.goto(pathToFileURL(plannerPath('Planner_US.html', root)).href);
      await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify({ state: patch, mode: 'real' })]);
      await page.reload();
      await page.waitForFunction(() => typeof window.__test_flushHistorySearch === 'function');
      await page.evaluate(() => { document.getElementById('claimingCard').open = true; });
      if (!(await page.evaluate(() => document.getElementById('planOptimizerCard').open))) await page.click('#planOptimizerCard > summary');
      const r = await page.evaluate((rounds) => {
        window.__test_flushRender();
        window.__test_flushGuidance();
        window.__test_flushClaimSearch();
        const raw = JSON.parse(JSON.stringify(window.__test_getState()));
        const spend0 = Number(raw.spending || 0);
        const t = { guidance: [], scenario: [], claim: [] };
        for (let i = 1; i <= rounds; i++) {
          window.__test_editState((s) => { s.spending = spend0 + i * 7; });
          document.getElementById('realBtn').click();
          window.__test_flushRender();
          let t0 = performance.now();
          window.__test_flushGuidance();
          t.guidance.push(performance.now() - t0);
          const st = JSON.parse(JSON.stringify(window.__test_getState()));
          t0 = performance.now();
          window.__test_scenarioMetrics({ ...st, spending: st.spending + 3 });
          t.scenario.push(performance.now() - t0);
          t0 = performance.now();
          window.__test_flushClaimSearch();
          t.claim.push(performance.now() - t0);
        }
        const t0 = performance.now();
        const h = window.__test_optimizePlan('histSurvive');
        t.history = performance.now() - t0;
        t.historyStatus = h ? h.status : null;
        return t;
      }, ROUNDS);
      await context.close();
      const row = { name, tree, guidance: med(r.guidance), scenario: med(r.scenario), claim: med(r.claim), history: r.history, historyStatus: r.historyStatus, errors };
      out.push(row);
      if (errors.length) failed = true;
      console.log(`${tree.padEnd(8)} ${name.padEnd(26)} guidance ${row.guidance.toFixed(0)} ms, scenario ${row.scenario.toFixed(0)} ms, claim ${row.claim.toFixed(0)} ms, history ${row.history.toFixed(0)} ms (${row.historyStatus})${errors.length ? ' ERR ' + errors.join('|') : ''}`);
      if (OUT) fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
    }
  }
  await browser.close();
  console.log('\nmedians over the households:');
  for (const [tree] of trees) {
    const g = out.filter((o) => o.tree === tree);
    console.log(`  ${tree.padEnd(8)} guidance ${med(g.map((o) => o.guidance)).toFixed(0)} ms, scenario ${med(g.map((o) => o.scenario)).toFixed(0)} ms, claim ${med(g.map((o) => o.claim)).toFixed(0)} ms, history ${med(g.map((o) => o.history)).toFixed(0)} ms`);
  }
  if (failed) process.exit(1);
}

(OPTIMIZE ? optimize() : CALLERS ? callers() : measure()).catch((e) => { console.error(e); process.exit(1); });
