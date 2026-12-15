// UI check (CI: `npm run test:ui`, not `npm test`) of the plan optimizer card's two history goals (optimizer plan quality, Part 3,
// Task 7; src/us/ui/results/plan-optimizer.js): the goal radios; the history search through the hook (the table against the
// historical view); candidate 0 winning with no applied plan (no plan text, no Apply); the click path (progress, then the result);
// Stop; an edit during a search; Apply with settings and Apply with a plan, each undone and redone in one step; a stored history
// plan going stale and fresh again, and after a reload; while stale, candidate 0 winning (Apply clears the plan), and Clear making
// the drawn result stale and dropping a running search (the stored plan is in the job key); a market scenario (the goals
// disabled, D14's status line); inputs not in their saved form (D25); 390 px; UI-added list rows (an income stream and a spending
// change) and typed boxes (the raw-state fingerprint, D25); the end-value search with a history plan applied (D18); the claiming
// card's line (D17).
// Every search is small ({ budget 4 or less, reRank false }); a stored history plan needs a re-rank win, which these budgets never
// reach, so the sections that need one build it from a real history result and an end-value search's plan (Fable C2).
// The pages are held (the guidance and claiming jobs, and the history job, start no timer): this script requires
// tests/helpers/hold-guidance.js itself (the module tests/ui_scripts.js preloads; required twice, it runs once), so a single run
// (`node test_plan_optimizer_history.js`) is held as tests/ui_scripts.js holds it.
// Households: a single person, 60, modest balances (fast plannings), and tests/unit/us/history-search.test.js's material household
// (MFJ, 62, 250,000 + 250,000 traditional, 300,000 taxable, spending 60,000: turning conversions off raises its worst 10%).
//   node test_plan_optimizer_history.js
require('./tests/helpers/hold-guidance.js');
const { chromium } = require('playwright');
const path = require('path');
const { pathToFileURL } = require('url');

const T0 = Date.now();
let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) pass++;
  else {
    fail++;
    console.log('FAIL: ' + desc + (detail !== undefined ? ' -- ' + JSON.stringify(detail).slice(0, 600) : ''));
  }
}

const STORAGE_KEY = 'fireCouplePlanner.massachusettsOffline.v1';
const URL = pathToFileURL(path.resolve(__dirname, 'dist', 'Planner_US.html')).href;
// The fast household: a single person, 60 to 90, modest balances, conversions on, Social Security at full retirement age (the
// claiming card searches).
const SINGLE = {
  singlePerson: true, children: [], ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, stateTax: 'tx', acaEnabled: true, taxable: 250000,
  spending: 42000, trad401kA: 450000, tradIraA: 0, rothIraA: 100000, roth401kA: 0, rothIraBasisA: 0, rothConvEnabled: true,
  rothConvStartAge: 60, rothConvEndAge: 72, rothConvBracket: 22, cliffGuardEnabled: true, withdrawalMixEnabled: false,
  ssMonthlyA: 2000, ssBenefitBasisA: 'pia', ssStartAgeA: 67,
};
// tests/unit/us/history-search.test.js's MAT (the scan grid's MFJ, 62, 500,000 traditional, 300,000 taxable, spending 60,000).
const MAT = {
  withdrawalTiming: 'end', singlePerson: false, filingStatus: 'mfj', children: [], ageA: 62, ageB: 62, retireAgeA: 62, retireAgeB: 62,
  lifeExpectancyA: 95, lifeExpectancyB: 95, acaEnabled: true, acaEnhanced: false, stateTax: 'tx', taxable: 300000, spending: 60000,
  smoothWithdrawals: false, withdrawalMixEnabled: false, rothConvEnabled: true, rothConvStartAge: 62, rothConvEndAge: 72, rothConvBracket: 22,
  ruleOf55A: false, ruleOf55B: false, sepp72tK401A: false, cliffGuardEnabled: true, tradIraA: 0, tradIraB: 0, trad401kA: 250000,
  trad401kB: 250000, rothIraA: 100000, rothIraB: 100000, roth401kA: 0, roth401kB: 0, rothIraBasisA: 0, rothIraBasisB: 0,
  bondYears: 5, // picked and recorded at the old default of 5 reserve years (bond reserve Step 0b)
};
const FAST = { budget: 4, reRank: false };
// The bond settings are searched by default (bond reserve Step 6 PR 2). Case 2 needs a winner that changes something, and cases 3 to 5
// (the click path, Stop, parking, an edit mid-search) a job of several candidates; SLICED passes `bonds: true` explicitly (as before
// Step 6, when the default was off); case 2b checks the default searches the bond settings.
const SLICED = { ...FAST, bonds: true };
const LABELS = [['planGoalEndValue', 'endValue', 'After-tax end value'], ['planGoalHistSurvive', 'histSurvive', 'Survive the most market histories'], ['planGoalHistWorst', 'histWorst', 'Best worst case']];
const ROW_LABELS = ['Histories that last', 'Years short, all histories', 'Worst 10% at the end', 'Median at the end', 'Projection at the end', 'Monte Carlo success'];
const APPLIED_SURVIVE = 'Applied for: survive the most market histories. Checked against market history on these inputs.';
const STALE = 'Your inputs changed since this plan was checked against market history; search again. The automatic plan is in use.';
const D14 = 'Your applied plan was checked against market history for the normal market; it is not used while a market scenario is on.';
const D17 = 'Applying other ages stops using your plan checked against market history; search again after applying.';
const D18 = 'Your applied plan was chosen for survive the most market histories; on after-tax end value the automatic plan does better. Clear the applied plan to use it.';
const D25 = 'Some of your inputs hold values the planner rounds when it saves them; reload the page, then search again.';
const SCENARIO_NOTE = 'Turn off the market scenario to rank plans on market history.';
const HIST_APPLY = 'Apply these settings and this plan →';
const CLEAR_APPLY = 'Clear the applied plan →';
const ALREADY_BEST = 'Your plan already ranks best on this goal.';
const NOT_IN_USE = 'Your applied plan is not in use on these inputs; the automatic plan ranks best. Apply clears it.';
const SEARCH_STALE = 'Your inputs changed since this search; search again.';
const SPELL = { kind: 'inflation', order: 'standard', spell: { age: 63, years: 2, inflation: 25, bondReturn: 0, stockReturn: null } };

const ready = (page) => page.waitForFunction(() => typeof window.__test_flushRender === 'function' && typeof window.__test_flushHistorySearch === 'function');
// A household loaded through the autosave: a fresh held context, the save written, then a reload.
async function openHousehold(browser, patch) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(URL);
  await ready(page);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify({ state: patch, mode: 'real' })]);
  await page.reload();
  await ready(page);
  await openCard(page);
  return { context, page };
}
async function openCard(page) {
  if (!(await page.evaluate(() => document.getElementById('planOptimizerCard').open))) await page.click('#planOptimizerCard > summary');
}
// The autosave written now, then a reload of it.
async function reload(page) {
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  await page.reload();
  await ready(page);
  await openCard(page);
}
const card = (page) => page.evaluate(() => (window.__test_flushRender(), window.__test_planOptimizerCard()));
const getState = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__test_getState())));
const histSearch = (page, ranking, opts) => page.evaluate(([r, o]) => window.__test_optimizePlan(r, undefined, o), [ranking, opts]);
const storedReason = (page) => page.evaluate(() => {
  const r = window.__test_refreshCliffPlan().report.stored;
  return r ? r.reason : null;
});
const undoLabels = (page) => page.evaluate(() => window.__test_undoHistory());
// A number box set as the person types it: `input`, then `change`.
const setField = (page, id, v) => page.evaluate(({ id, v }) => {
  const el = document.getElementById(id);
  el.value = String(v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  window.__test_flushRender();
}, { id, v });
const undo = async (page) => {
  await page.click('#undoBtn');
  await page.evaluate(() => window.__test_flushRender());
};
const redo = async (page) => {
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+y');
  await page.evaluate(() => window.__test_flushRender());
};
// A stored history plan built from a real history result (its key, stats and settings) and an end-value search's plan: a trial
// winner that changes no setting (Fable C2).
async function builtTrial(page) {
  // bonds: false: this trial winner is built on a conversions-only search (the old default)
  const r = await histSearch(page, 'histSurvive', { budget: 2, reRank: false, bonds: false });
  const ev = await page.evaluate(() => window.__test_optimizePlan('endValue'));
  return { ...r, plan: ev.plan, mult: ev.plan.mult, winner: 'trial', changed: [] };
}
const stop = async (browser) => {
  console.log(`${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(1);
};

(async () => {
  const browser = await chromium.launch();
  const { context, page } = await openHousehold(browser, SINGLE);
  const hooks = await page.evaluate(() => ['__test_optimizePlan', '__test_flushHistorySearch', '__test_stepHistorySearch', '__test_setHistorySearchOpts', '__test_planOptimizerCard', '__test_applyStoredPlan'].every((h) => typeof window[h] === 'function'));
  ok('the hooks exist', hooks);
  if (!hooks) await stop(browser);

  // 1. The radios: three, the end value checked; the end-value Search still works (its own table).
  {
    const radios = await page.evaluate(() => [...document.querySelectorAll('#planOptimizerCard input[name="planGoal"]')].map((el) => [el.id, el.value, el.closest('label').textContent.trim(), el.checked]));
    ok('1: three goal radios with their labels', JSON.stringify(radios.map((r) => r.slice(0, 3))) === JSON.stringify(LABELS), radios);
    ok('1: the end value is checked', radios.length === 3 && radios[0][3] && !radios[1][3] && !radios[2][3], radios);
    await page.evaluate(() => { document.getElementById('planOptimizerResult').hidden = true; });
    await page.click('#planOptimizerSearchBtn');
    await page.locator('#planOptimizerResult').waitFor({ state: 'visible', timeout: 60000 });
    const c = await card(page);
    ok('1: the end-value search sets a winner', ['base', 'current', 'search'].includes(c.winner), c.winner);
    ok('1: the end-value table shows, the history table does not', c.ratesShown && c.rates.length === 2 && c.historyRows.length === 0, c);
    ok("1: Apply keeps the end value's label", c.applyLabel === 'Apply this plan →', c.applyLabel);
  }

  // 2. A history search through the hook: the progress line hides at the end; the table has 6 rows of 3 cells; "Now" lasts in
  // as many start years as the historical view of the current plan.
  {
    const r = await histSearch(page, 'histSurvive', SLICED);
    const c = await card(page);
    ok('2: the search finishes', r && r.status === 'ok' && c.progress === '' && !c.pending && !c.resultHidden, { r: r && r.status, c });
    ok('2: the history table: 6 rows, 3 columns', c.historyRows.length === 6 && c.historyRows.every((row) => row.length === 3), c.historyRows);
    ok('2: the row labels', JSON.stringify(c.historyRows.map((row) => row[0])) === JSON.stringify(ROW_LABELS), c.historyRows);
    ok('2: the end-value table hides', !c.ratesShown, c);
    const view = await page.evaluate(() => {
      const h = window.__test_runHistoricalCycles();
      return `${h.cycles.filter((x) => !x.depletedAge).length} of ${h.cycles.length}`;
    });
    ok('2: "Histories that last" now equals the historical view', c.historyRows.length > 0 && c.historyRows[0][2] === view, { row: c.historyRows[0], view });
    ok('2: the stats behind it', r.stats && `${r.stats.now.survived} of ${r.stats.now.n}` === view, r.stats);
    ok('2: years short equals the stats', c.historyRows[1][1] === r.stats.winner.failedYears.toLocaleString('en-US') && c.historyRows[1][2] === r.stats.now.failedYears.toLocaleString('en-US'), c.historyRows[1]);
    ok('2: the Monte Carlo row is two rates', c.historyRows.length > 5 && /^\d+%$/.test(c.historyRows[5][1]) && /^\d+%$/.test(c.historyRows[5][2]), c.historyRows[5]);
    ok('2: the money rows', c.historyRows.slice(2, 5).every((row) => /^\$[\d,]+$/.test(row[1]) && /^\$[\d,]+$/.test(row[2])), c.historyRows);
    ok('2: a history result names its Apply', c.applyLabel === HIST_APPLY, c.applyLabel);
    if (r.budgetHit) ok('2: the budget note', c.summary.includes('The search stopped at its limit of 4 plans; this is the best it found.'), c.summary);
  }

  // 2b. Candidate 0 alone (budget 1) with no applied plan: the automatic plan that runs today wins; the summary says the plan
  // already ranks best, with no plan text, no multipliers and no Apply.
  {
    const r = await histSearch(page, 'histSurvive', { budget: 1, reRank: false });
    const c = await card(page);
    ok('2b: the default searches the bond settings (the size and glide pair, then conversions)', r && r.searched.includes('bondYears') && r.searched.includes('bondGlideYears') && r.searched.includes('rothConvEnabled'), r.searched);
    ok('2b: candidate 0 wins as the automatic plan', r && r.winner === 'auto' && r.isNow === true && r.changed.length === 0 && r.hadStored === false, r && { winner: r.winner, isNow: r.isNow, changed: r.changed });
    ok('2b: already best, no plan text or multipliers, no Apply', c.summary.startsWith(ALREADY_BEST) && c.planText === '' && c.mult === '' && !c.applyShown, c);
  }

  // 3. The click path: the worst-case goal, Search, the progress line (a slice of its own), then the result.
  {
    await page.evaluate((o) => window.__test_setHistorySearchOpts(o), SLICED);
    await page.check('#planGoalHistWorst');
    await page.click('#planOptimizerSearchBtn');
    let c = await card(page);
    ok('3: the progress line and Stop show, the result hides', c.progress === 'Checking plans…' && c.stopShown && c.resultHidden && c.pending, c);
    ok('3: Search and the radios are disabled while it runs', c.searchDisabled && c.goalsDisabled.every(Boolean), c);
    await page.evaluate(() => window.__test_stepHistorySearch());
    c = await card(page);
    ok('3: a slice counts the plans', /^Checking \d+ of about \d+ plans…$/.test(c.progress) && c.stopShown, c.progress);
    await page.evaluate(() => window.__test_flushHistorySearch());
    c = await card(page);
    ok('3: the result after the flush', !c.resultHidden && c.historyRows.length === 6 && c.progress === '' && !c.stopShown && c.goal === 'histWorst', c);
    ok('3: Search and the radios are enabled again', !c.searchDisabled && c.goalsDisabled.every((d) => !d), c);
  }

  // 4. Stop: no result, "Search stopped.", Search enabled again.
  {
    await page.click('#planOptimizerSearchBtn');
    await page.evaluate(() => window.__test_stepHistorySearch());
    await page.click('#planOptimizerStopBtn');
    await page.evaluate(() => window.__test_flushHistorySearch());
    const c = await card(page);
    ok('4: Stop: "Search stopped.", no result', c.progress === 'Search stopped.' && c.resultHidden && !c.pending && !c.stopShown, c);
    ok('4: Search and the radios are enabled again', !c.searchDisabled && c.goalsDisabled.every((d) => !d), c);
  }

  // 4b. Parking: a closed card parks the job (a slice runs nothing); reopened, the slices go on and the count advances.
  {
    await page.click('#planOptimizerSearchBtn');
    await page.evaluate(() => window.__test_stepHistorySearch());
    const before = (await card(page)).progress;
    await page.click('#planOptimizerCard > summary');
    const parked = await page.evaluate(() => {
      for (let i = 0; i < 3; i++) window.__test_stepHistorySearch();
      return window.__test_planOptimizerCard();
    });
    ok('4b: closed, the job waits and the progress is unchanged', parked.pending && parked.progress === before, { before, after: parked.progress });
    await openCard(page);
    const done = (p) => Number((p.match(/^Checking (\d+) of about/) || [])[1]);
    const after = await page.evaluate((b) => {
      const n = (p) => Number((p.match(/^Checking (\d+) of about/) || [])[1]);
      let p = window.__test_planOptimizerCard().progress;
      for (let i = 0; i < 2000 && window.__test_planOptimizerCard().pending && !(n(p) > n(b)); i++) {
        window.__test_stepHistorySearch();
        p = window.__test_planOptimizerCard().progress;
      }
      return p;
    }, before);
    ok('4b: reopened, the count advances', done(after) > done(before), { before, after });
    if (!(await page.locator('#planOptimizerStopBtn').isHidden())) await page.click('#planOptimizerStopBtn');
  }

  // 5. An edit during a search drops the job: no result is drawn, the progress line clears.
  {
    const was = (await getState(page)).spending;
    await page.click('#planOptimizerSearchBtn');
    await page.evaluate(() => window.__test_stepHistorySearch());
    await page.evaluate(() => window.__test_editState((s) => { s.spending = 43000; }));
    await page.evaluate(() => window.__test_flushHistorySearch());
    const c = await card(page);
    ok('5: the edit drops the job, no result', !c.pending && c.resultHidden && c.progress === '', c);
    await page.evaluate((v) => window.__test_editState((s) => { s.spending = v; }), was);
    await page.evaluate(() => window.__test_flushRender());
    await page.check('#planGoalEndValue');
  }

  // 6a. Apply with settings (the material household's 'auto' win): conversions off, the control shows it, no stored plan; Undo
  // reverts it in one step, Redo restores it.
  {
    const { context: c2, page: p2 } = await openHousehold(browser, MAT);
    const r = await histSearch(p2, 'histWorst', { budget: 3, reRank: false, fields: ['rothConvEnabled'] });
    ok('6a: the material household turns conversions off', r && r.winner === 'auto' && JSON.stringify(r.changed) === '["rothConvEnabled"]' && r.plan === null, r && { winner: r.winner, changed: r.changed });
    let c = await card(p2);
    ok('6a: the summary names the change', c.summary.startsWith('Conversions turned off.'), c.summary);
    ok('6a: Apply shows', c.applyShown && c.applyLabel === HIST_APPLY, c);
    await p2.click('#planOptimizerApplyBtn');
    let s = await getState(p2);
    const ctl = () => p2.evaluate(() => document.getElementById('rothConvEnabled').checked);
    ok('6a: Apply turns conversions off, no stored plan', s.rothConvEnabled === false && s.storedPlan === null, { conv: s.rothConvEnabled, sp: s.storedPlan });
    ok('6a: the sidebar control shows it', (await ctl()) === false);
    ok('6a: one undo entry', (await undoLabels(p2)).undo.at(-1) === 'Applied plan', await undoLabels(p2));
    await undo(p2);
    s = await getState(p2);
    ok('6a: Undo turns conversions back on', s.rothConvEnabled === true && (await ctl()) === true, s.rothConvEnabled);
    await redo(p2);
    s = await getState(p2);
    ok('6a: Redo turns them off again', s.rothConvEnabled === false && (await ctl()) === false, s.rothConvEnabled);
    ok('6a: no page errors', p2.errors.length === 0, p2.errors);
    await c2.close();
  }

  // 6b. Apply with a plan (the built trial result): the plan is stored as a history plan and is in use; Undo, Redo.
  {
    const built = await builtTrial(page);
    const applied = await page.evaluate((r) => window.__test_applyStoredPlan(r), built);
    ok('6b: Apply of the built result', applied === true);
    let s = await getState(page);
    ok('6b: the plan is stored under the history goal', s.storedPlan && s.storedPlan.objective === 'histSurvive' && JSON.stringify(s.storedPlan.plan) === JSON.stringify(built.plan), s.storedPlan && s.storedPlan.objective);
    let c = await card(page);
    ok('6b: the status line', c.status === APPLIED_SURVIVE, c.status);
    ok('6b: the guard keeps it', (await storedReason(page)) === 'kept');
    await undo(page);
    s = await getState(page);
    c = await card(page);
    ok('6b: Undo removes the plan', s.storedPlan === null && c.statusHidden, { sp: s.storedPlan, c: c.statusHidden });
    await redo(page);
    s = await getState(page);
    c = await card(page);
    ok('6b: Redo restores it', s.storedPlan && s.storedPlan.objective === 'histSurvive' && c.status === APPLIED_SURVIVE, c.status);
  }

  // 7. Stale and back: a changed bond size makes the plan stale (the automatic plan runs); back to it, the plan is in use again;
  // after a reload of the saved inputs too.
  {
    const was = (await getState(page)).bondYears;
    await setField(page, 'bondYears', was === 3 ? 4 : 3);
    let c = await card(page);
    ok('7: the stale line', c.status === STALE, c.status);
    ok('7: the guard drops it as stale', (await storedReason(page)) === 'stale');
    // While stale, candidate 0 is the automatic plan; alone (budget 1) it wins, and Apply only clears the applied plan.
    // bonds: false: the case was written for a conversions-only search.
    const r = await histSearch(page, 'histSurvive', { budget: 1, reRank: false, bonds: false });
    c = await card(page);
    ok('7: stale: candidate 0 (the automatic plan) wins', r && r.winner === 'auto' && r.isNow === true && r.hadStored === true && r.changed.length === 0, r && { winner: r.winner, isNow: r.isNow });
    ok('7: stale: the summary and the Clear label', c.summary.startsWith(NOT_IN_USE) && c.planText !== '' && c.applyShown && c.applyLabel === CLEAR_APPLY, c);
    // Clear changes only the stored plan (in place): the drawn result goes stale; Undo of the Clear offers Apply again.
    await page.click('#planOptimizerClearBtn');
    c = await card(page);
    ok('7: Clear makes the drawn result stale', !c.applyShown && c.applyNote === SEARCH_STALE && c.statusHidden, c);
    await undo(page);
    c = await card(page);
    ok('7: Undo of the Clear offers Apply again', c.applyShown && c.applyNote === '' && c.status === STALE, c);
    // Clear during a search drops the job.
    await page.check('#planGoalHistSurvive');
    await page.click('#planOptimizerSearchBtn');
    await page.evaluate(() => window.__test_stepHistorySearch());
    ok('7: a search runs', (await card(page)).pending);
    await page.click('#planOptimizerClearBtn');
    await page.evaluate(() => window.__test_flushHistorySearch());
    c = await card(page);
    ok('7: Clear during a search drops it', !c.pending && c.resultHidden && c.progress === '', c);
    await undo(page);
    await page.check('#planGoalEndValue');
    await setField(page, 'bondYears', was);
    c = await card(page);
    ok('7: back to the searched inputs, in use again', c.status === APPLIED_SURVIVE && (await storedReason(page)) === 'kept', c.status);
    await reload(page);
    c = await card(page);
    ok('7: after a reload, still in use', c.status === APPLIED_SURVIVE && (await storedReason(page)) === 'kept', c.status);
  }

  // 8. A market scenario: the history goals are disabled with the note; the stored plan's line is D14's; after Revert, in use again.
  {
    await page.check('#planGoalHistSurvive');
    const ran = await page.evaluate((ms) => window.__test_runMarketScenario(ms), SPELL);
    ok('8: the scenario runs', ran !== false);
    let c = await card(page);
    ok('8: the history goals are disabled, the end value checked', JSON.stringify(c.goalsDisabled) === '[false,true,true]' && c.goal === 'endValue', c);
    ok('8: the note', c.goalNote === SCENARIO_NOTE, c.goalNote);
    ok("8: the stored plan's line under the scenario (D14)", c.status === D14, c.status);
    await page.evaluate(() => window.__test_revertMarketScenario());
    c = await card(page);
    ok('8: after Revert, in use again', c.status === APPLIED_SURVIVE && c.goalNote === '' && c.goalsDisabled.every((d) => !d), c);
  }

  // 11. The end-value search with the history plan applied: when the automatic plan wins, D18's line and no Apply.
  {
    const r = await page.evaluate(() => window.__test_optimizePlan('endValue'));
    const c = await card(page);
    ok('11: the applied plan is in use and the automatic plan wins on end value', r.winner === 'base' && r.current && r.current.inUse, { winner: r.winner, current: r.current && r.current.inUse });
    ok('11: D18 and no Apply', c.summary === D18 && !c.applyShown, c);
  }

  // 12. The claiming card with the history plan applied: its footer line is D17's.
  {
    await page.click('#claimingCard > summary');
    const cc = await page.evaluate(() => (window.__test_flushRender(), window.__test_flushClaimSearch(), window.__test_claimingCard()));
    ok("12: the claiming card's line (D17)", cc.lines.includes(D17), { hidden: cc.hidden, open: cc.open, status: cc.status, lines: cc.lines });
    await page.click('#claimingCard > summary');
  }

  // 8b. Inputs not in their saved form (D25): an unrounded bond split refuses Apply with the note.
  {
    await page.evaluate(() => window.__test_clearStoredPlan());
    await page.evaluate(() => { window.__test_editState((s) => { s.bondTradPct = 60.4; }); window.__test_flushRender(); });
    // bonds: false: the case was written for a conversions-only search.
    const r = await histSearch(page, 'histWorst', { budget: 2, reRank: false, bonds: false });
    const before = (await undoLabels(page)).undo.length;
    const applied = await page.evaluate((x) => window.__test_applyStoredPlan(x), { ...r, winner: 'trial', plan: r.runPlan, changed: [] });
    const c = await card(page);
    ok('8b: Apply refused with the note', applied === false && c.applyNote === D25 && !c.applyShown, { applied, note: c.applyNote });
    ok('8b: nothing stored, no undo entry', (await getState(page)).storedPlan === null && (await undoLabels(page)).undo.length === before);
    await page.evaluate(() => { window.__test_editState((s) => { s.bondTradPct = 100; }); window.__test_flushRender(); });
  }

  // 9. 390 px with a history result drawn: no sideways scroll.
  {
    await histSearch(page, 'histSurvive', { budget: 2, reRank: false, bonds: false }); // the case was written for a conversions-only search
    await page.setViewportSize({ width: 390, height: 844 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok('9: no sideways scroll at 390 px', !over);
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  ok('1-12: no page errors on the main page', page.errors.length === 0, page.errors);
  await context.close();

  // 10. The raw-state fingerprint (review C1): a list row added through the UI, typed boxes, then a stored history plan: kept at
  // once, and after a reload of the saved inputs.
  {
    const { context: c3, page: p3 } = await openHousehold(browser, SINGLE);
    await p3.evaluate(() => document.querySelector('[data-dyn-add="incomeSources"]').click());
    await p3.evaluate(() => document.querySelector('[data-dyn-add="spendingTiers"]').click());
    // Typed as a person types (the boxes sit in collapsed sidebar groups): the value, `input`, then `change`.
    await p3.evaluate(() => {
      for (const [id, v] of [['incSrc0Amount', '$12,000'], ['tier0Amount', '$39,000'], ['spending', '$41,500']]) {
        const el = document.getElementById(id);
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      window.__test_flushRender();
    });
    const s0 = await getState(p3);
    ok('10: the rows and the box are in the state', s0.incomeSources.length === 1 && s0.incomeSources[0].amount === 12000 && s0.spendingTiers.length === 1 && s0.spendingTiers[0].amount === 39000 && s0.spending === 41500, { rows: s0.incomeSources, tiers: s0.spendingTiers, spending: s0.spending });
    const built = await builtTrial(p3);
    // D25 with a second list: the UI-added spending change is a normalizeState fixed point, so Apply is allowed (a refusal would
    // carry D25's note, a bug for ordinary input).
    const applied = await p3.evaluate((r) => window.__test_applyStoredPlan(r), built);
    const note = (await card(p3)).applyNote;
    ok('10: Apply of the built result (UI-added income and spending-change rows)', applied === true, { applied, note, d25: note === D25 });
    ok('10: kept at once', (await storedReason(p3)) === 'kept');
    await reload(p3);
    ok('10: kept after a reload', (await storedReason(p3)) === 'kept' && (await card(p3)).status === APPLIED_SURVIVE);
    ok('10: no page errors', p3.errors.length === 0, p3.errors);
    await c3.close();
  }

  await browser.close();
  const secs = ((Date.now() - T0) / 1000).toFixed(1);
  console.log(`${pass} passed, ${fail} failed (${secs} s)`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
