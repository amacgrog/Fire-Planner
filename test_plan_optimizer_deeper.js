// UI check (CI: `npm run test:ui`, not `npm test`) of "Search deeper" on the Plan optimizer card (spec 2026-12-23-deep-search-design.md;
// src/us/ui/results/plan-optimizer.js): the box shows for the end value only and is off after a reload; the progress in each phase; Stop
// before and after Optimize has finished; an edit during the search; the result's lines (better, refused by market history, nothing
// better); Apply where Optimize alone finds nothing; a stale result; Apply, reload and Clear; the scenario and too-long reasons; 390 px.
// The pages are held (tests/helpers/hold-guidance.js): a job runs only through the slice and flush hooks. The households are seeds of
// tests/helpers/random-households.mjs, picked from tests/deep_search_scan.mjs (guardrails off, today's pricing, the fastest of each outcome).
//   node test_plan_optimizer_deeper.js
require('./tests/helpers/hold-guidance.js');
const { chromium } = require('playwright');
const path = require('path');
const { pathToFileURL } = require('url');

let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) pass++;
  else {
    fail++;
    console.log('FAIL: ' + desc + (detail !== undefined ? ' -- ' + JSON.stringify(detail).slice(0, 700) : ''));
  }
}
const STORAGE_KEY = 'fireCouplePlanner.massachusettsOffline.v1';
const URL = pathToFileURL(path.resolve(__dirname, 'dist', 'Planner_US.html')).href;
const NOTE = 'Takes longer. Improves the plan a few years at a time, and checks the change against market history.';
const SCENARIO = 'Turn off the market scenario to search deeper: it checks the change against market history.';
const TOO_LONG = 'No market history is long enough for this plan, so a deeper search could not be checked.';
const BETTER = 'The deeper search improved it a few years at a time. At least as many market histories last as with the plan it started from, and the middle and worst-10% results are about as good or better.';
const REFUSED = "A deeper search found a plan worth more on your assumptions, but it did worse in market history, so it isn't offered.";
const NOTHING = 'The deeper search found nothing better.';
const STOPPED = 'Search stopped; this is the plan found before the deeper search.';
const STALE = 'Your inputs changed since this search; search again.';
const FOUND = /^Found a plan that leaves an estimated \$[\d,]+ more after-tax end value \(today's dollars\), compared with the automatic plan\. /;
const SPELL = { kind: 'inflation', order: 'standard', spell: { age: 67, years: 2, inflation: 25, bondReturn: 0, stockReturn: null } };

const ready = (page) => page.waitForFunction(() => typeof window.__test_flushRender === 'function');
async function openCard(page) {
  if (!(await page.evaluate(() => document.getElementById('planOptimizerCard').open))) await page.click('#planOptimizerCard > summary');
}
async function openHousehold(browser, patch) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto(URL);
  await ready(page);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify({ state: patch, mode: 'real' })]);
  await page.reload();
  await ready(page);
  await openCard(page);
  return { context, page };
}
const card = (page) => page.evaluate(() => (window.__test_flushRender(), window.__test_planOptimizerCard()));
const stored = (page) => page.evaluate(() => window.__test_getState().storedPlan);
const flush = (page) => page.evaluate(() => window.__test_flushHistorySearch());
const start = async (page) => {
  await page.check('#planSearchDeeper');
  await page.click('#planOptimizerSearchBtn');
};
// Slices until the progress line matches (or the job ends).
const stepTo = (page, source) => page.evaluate((src) => {
  const re = new RegExp(src);
  for (let i = 0; i < 5000; i++) {
    const c = window.__test_planOptimizerCard();
    if (!c.pending || re.test(c.progress)) return c;
    window.__test_stepHistorySearch();
  }
  return window.__test_planOptimizerCard();
}, source);
// The spending box set as a person types it.
const edit = (page, spending) => page.evaluate((v) => {
  const el = document.getElementById('spending');
  el.value = String(v);
  for (const t of ['input', 'change']) el.dispatchEvent(new Event(t, { bubbles: true }));
  window.__test_flushRender();
}, spending);

(async () => {
  const { household } = await import(pathToFileURL(path.resolve(__dirname, 'tests/helpers/random-households.mjs')).href);
  const seed = (n) => ({ ...household(n).p, guardrailsEnabled: false });
  const browser = await chromium.launch();

  // Seed 300031: Optimize finds a plan and the deeper search improves it.
  {
    const { context, page } = await openHousehold(browser, seed(300031));
    let c = await card(page);
    ok('the box: shown for the end value, off, with its text', c.deeper.shown && !c.deeper.checked && !c.deeper.disabled && c.deeper.note === NOTE, c.deeper);
    await page.check('#planGoalHistWorst');
    ok('the box: hidden for a history goal', !(await card(page)).deeper.shown && !(await page.locator('#planSearchDeeper').isVisible()));
    await page.check('#planGoalEndValue');
    ok('the box: shown again', (await card(page)).deeper.shown);

    // Optimize alone, to compare.
    const plain = await page.evaluate(() => window.__test_optimizePlan('endValue'));

    // Stop before Optimize has finished: no result.
    await start(page);
    c = await card(page);
    ok('started: the first line, Stop, everything disabled', c.progress === 'Finding the plan to improve…' && c.stopShown && c.resultHidden && c.searchDisabled && c.deeper.disabled && c.goalsDisabled.every(Boolean), c);
    await page.evaluate(() => window.__test_stepHistorySearch());
    await page.click('#planOptimizerStopBtn');
    c = await card(page);
    ok('Stop before Optimize has finished: dropped', !c.pending && c.resultHidden && c.progress === 'Search stopped.' && !c.deeper.disabled && c.deeper.checked, c);

    // Stop during the polish, then during the history check: Optimize's plan both times.
    for (const [phase, line] of [['the polish', '^Improving the plan: \\d+ tried$'], ['the history check', '^Checking market history…$']]) {
      await start(page);
      c = await stepTo(page, line);
      ok(`${phase}: its line, with Stop`, new RegExp(line).test(c.progress) && c.stopShown && c.pending, c);
      await page.click('#planOptimizerStopBtn');
      c = await card(page);
      ok(`Stop in ${phase}: finishing`, c.pending && c.progress === 'Finishing…' && !c.stopShown, c);
      await flush(page);
      c = await card(page);
      ok(`Stop in ${phase}: Optimize's plan, and it says so`, c.deep === 'stopped' && c.summary.endsWith(STOPPED) && FOUND.test(c.summary) && c.applyShown && c.rates.length === 2 && c.multShown, c);
    }
    await page.click('#planOptimizerApplyBtn');
    ok("Stop, then Apply: Optimize's plan is stored", JSON.stringify((await stored(page)).plan) === JSON.stringify(plain.plan));
    await page.click('#planOptimizerClearBtn');

    // An edit during the search drops it.
    const was = await page.evaluate(() => window.__test_getState().spending);
    await start(page);
    await stepTo(page, '^Improving the plan: ');
    await edit(page, was + 1000);
    c = await card(page);
    ok('an edit during the search drops it', !c.pending && c.resultHidden && c.progress === '', c);
    await edit(page, was);

    // To the end.
    await start(page);
    await flush(page);
    c = await card(page);
    const dollars = (t) => Number(t.match(/\$([\d,]+)/)[1].replace(/,/g, ''));
    ok('better: the summary and Apply', c.deep === 'better' && FOUND.test(c.summary) && c.summary.endsWith(BETTER) && c.applyShown && c.winner === 'search', c);
    ok("better: worth more than Optimize's plan", dollars(c.summary) > plain.gain + 1, [c.summary, plain.gain]);
    ok('better: the plan in words, no search clause and no multipliers', c.planText.startsWith('The plan found: ') && !/no other flat bracket|not used|Conversions: none/.test(c.planText) && !c.multShown, c.planText);
    ok('better: the rates of both plans', c.rates.length === 2 && c.rates.every((r) => /^\d+%$/.test(r[1]) && /^\d+%$/.test(r[2])), c.rates);

    // Stale: an edit, then back.
    await edit(page, was + 1000);
    c = await card(page);
    ok('an edit after: Apply hides and asks for a new search', !c.applyShown && c.applyNote === STALE, c);
    await edit(page, was);
    c = await card(page);
    ok('the edit undone: Apply shows again', c.applyShown && c.applyNote === '', c);

    // Apply, reload, Clear.
    await page.click('#planOptimizerApplyBtn');
    c = await card(page);
    ok('Apply: in use', c.status === 'Applied plan in use.' && c.applyNote === 'Applied.' && !c.applyShown, c);
    const sp = await stored(page);
    ok('Apply: stored as an end-value plan', sp && sp.objective === 'endValue' && sp.v === 1, sp);
    await page.evaluate(() => dispatchEvent(new Event('pagehide')));
    await page.reload();
    await ready(page);
    await openCard(page);
    c = await card(page);
    ok('after a reload: still in use, the box off', c.status === 'Applied plan in use.' && !c.deeper.checked && JSON.stringify(await stored(page)) === JSON.stringify(sp), c);
    ok('the box is not in the state', await page.evaluate(() => !JSON.stringify(window.__test_getState()).includes('eeper')));
    await page.click('#planOptimizerClearBtn');
    ok('Clear: no stored plan', (await stored(page)) === null && (await card(page)).statusHidden);

    // A market scenario: unchecked and disabled, with the reason.
    await page.check('#planSearchDeeper');
    await page.evaluate((ms) => window.__test_runMarketScenario(ms), SPELL);
    c = await card(page);
    ok('a scenario: the reason, off and disabled', c.deeper.shown && c.deeper.disabled && !c.deeper.checked && c.deeper.note === SCENARIO, c.deeper);
    await page.evaluate(() => window.__test_revertMarketScenario());
    c = await card(page);
    ok('after Revert: available again', !c.deeper.disabled && c.deeper.note === NOTE, c.deeper);

    // The phone width, with a result drawn and the longest line showing.
    await start(page);
    await stepTo(page, '^Improving the plan: ');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.__test_revealCard('planOptimizerCard'));
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok('390 px: the box is on screen, no sideways scroll while it runs', (await page.locator('#planSearchDeeper').isVisible()) && !(await wide()));
    await flush(page);
    ok('390 px: no sideways scroll with the result', (await page.locator('#planOptimizerSummary').isVisible()) && !(await wide()));
    ok('no page errors', page.errors.length === 0, page.errors);
    await context.close();
  }

  // Seed 300121: Optimize finds nothing over the automatic plan; the deeper search does, and Apply shows.
  {
    const { context, page } = await openHousehold(browser, seed(300121));
    await page.evaluate(() => window.__test_optimizePlan('endValue'));
    let c = await card(page);
    ok('Optimize alone finds nothing', c.winner === 'base' && !c.applyShown, c);
    await start(page);
    await flush(page);
    c = await card(page);
    ok('the deeper search finds a plan, with Apply', c.deep === 'better' && c.applyShown && FOUND.test(c.summary), c);
    await page.click('#planOptimizerApplyBtn');
    ok('it is in use', (await card(page)).status === 'Applied plan in use.');
    // from the applied plan: the comparison names it, and a Clear makes the result stale
    await start(page);
    await flush(page);
    c = await card(page);
    ok('again, from the applied plan: nothing better', c.deep === 'none' && c.summary === 'Your applied plan is already the best this search found. ' + NOTHING && !c.applyShown, c);
    ok('no page errors', page.errors.length === 0, page.errors);
    await context.close();
  }

  // Seed 300011 (300124 until V301): the polish finds a plan and market history refuses it. Seed 300154: nothing better.
  for (const [n, outcome, line] of [[300011, 'history', REFUSED], [300154, 'none', NOTHING]]) {
    const { context, page } = await openHousehold(browser, seed(n));
    const plain = await page.evaluate(() => window.__test_optimizePlan('endValue')),
      before = await card(page);
    await start(page);
    await flush(page);
    const c = await card(page);
    ok(`${outcome}: Optimize's own result and the line`, c.deep === outcome && c.summary === before.summary + ' ' + line && c.planText === before.planText && c.applyShown === before.applyShown && c.multShown, { c, before });
    ok(`${outcome}: Optimize's plan`, plain.winner === c.winner, [plain.winner, c.winner]);
    await context.close();
  }

  // Seed 300033: an applied plan made with another bracket stays in use with conversions turned off; the plan found names neither.
  {
    const { context, page } = await openHousehold(browser, seed(300033));
    await page.evaluate(() => (window.__test_optimizePlan('endValue'), window.__test_applyStoredPlan()));
    const sp = await stored(page);
    ok('the applied plan has another bracket', !!sp && sp.plan.bracket !== sp.plan.bracketFrom, sp);
    await page.evaluate(() => {
      const el = document.getElementById('rothConvEnabled');
      el.checked = false;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await start(page);
    await flush(page);
    const c = await card(page);
    ok('conversions off: no conversion or bracket in the plan found', c.deep === 'better' && c.planText.startsWith('The plan found: ') && !/onversion|racket/.test(c.planText), c);
    await context.close();
  }

  // A plan longer than the market data, and the cliff plan off.
  {
    const { context, page } = await openHousehold(browser, { singlePerson: true, ageA: 5, retireAgeA: 5, lifeExpectancyA: 110, rothConvEnabled: false });
    const c = await card(page);
    ok('too long a plan: the reason, disabled', c.deeper.disabled && c.deeper.note === TOO_LONG, c.deeper);
    await context.close();
    const off = await openHousehold(browser, { ...seed(300154), cliffGuardEnabled: false });
    await start(off.page);
    await flush(off.page);
    const d = await card(off.page);
    ok('the cliff plan off: says so', d.summary === 'The cliff plan is off, so there is no plan to search.' && !d.applyShown && !d.pending, d);
    ok('no page errors', off.page.errors.length === 0, off.page.errors);
    await off.context.close();
  }

  console.log(`${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
