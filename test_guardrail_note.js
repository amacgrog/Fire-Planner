// UI check (CI: `npm run test:ui`, not `npm test`) of the guardrails note (V271; src/us/ui/results/guardrail-note.js): shown under the
// cliff plan's summary and in the Plan optimizer's result with Guyton-Klinger guardrails on, gone with them off; dimmed, not redrawn, by the
// light render; no spending figure (the plan may not spend less, spend-floor.js); 390 px. The household is tests/unit/helpers/scan-grid.mjs's early ACA single (TX) at life 100.
//   node test_guardrail_note.js
const { chromium } = require('playwright');
const path = require('path');
const { pathToFileURL } = require('url');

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
const HOUSEHOLD = {
  singlePerson: true, ageA: 55, retireAgeA: 55, acaEnabled: true, stateTax: 'tx', spending: 60000, taxable: 600000,
  lifeExpectancyA: 100, rothConvEnabled: true, rothConvStartAge: 55, rothConvEndAge: 74, tradIraA: 0, tradIraB: 0,
  trad401kA: 1200000, trad401kB: 0, rothIraA: 100000, rothIraB: 0, roth401kA: 0, roth401kB: 0, rothIraBasisA: 0, rothIraBasisB: 0,
  cliffGuardEnabled: true, withdrawalMixEnabled: false, guardrailsEnabled: true,
};
const NOTE = /^Guardrails are on\. They change your spending as the plan runs, so the best plan here can differ from the one you'd get with them off\. A plan isn't picked if it spends less over your lifetime than having no cliff plan, unless it makes the money last longer\.$/;
// This household's plan before the rule (V271): it leaves more at the end by spending about $430,000 less over life.
const OLD_PLAN = {
  intents: {}, family: 'none', bracket: 22, bracketFrom: 22, orders: null, splits: null, levers: null, mult: null, orderPhases: null,
  conv: { 56: 'b24', 57: 'b24', 58: 'b22', 59: 'b24', 60: 'b24', 62: 'b24' },
};
const note = (page, id) => page.evaluate((i) => { const el = document.getElementById(i); return el && !el.hidden ? el.textContent : ''; }, id);

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ready = () => page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  await page.goto(URL);
  await ready();
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify({ state: HOUSEHOLD, mode: 'real' })]);
  await page.reload();
  await ready();
  await page.evaluate(() => window.__test_flushRender());

  const first = await note(page, 'cliffPlanGuardrailNote');
  ok('on: the note sits under the plan summary', NOTE.test(first), first);
  ok('on: directly after the summary line', await page.evaluate(() => document.getElementById('cliffPlanSummary').nextElementSibling.id === 'cliffPlanGuardrailNote'));

  // That plan, applied earlier: not used, and the card says why.
  const applied = (plan) => page.evaluate((p) => {
    window.__test_editState((s) => { s.storedPlan = p; });
    const f = document.getElementById('spending'); // the same amount again: a render over the new plan
    for (const t of ['input', 'change']) f.dispatchEvent(new Event(t, { bubbles: true }));
    window.__test_flushRender();
    return document.getElementById('planOptimizerStatusText').textContent;
  }, plan);
  const status = await applied({ v: 1, plan: OLD_PLAN, objective: 'endValue', mult: null, madeFor: 'x', taxYear: 2026, summary: { gain: 100, success: { hist: [0.9, null], mc: [0.8, 0.85] } } });
  ok('an applied plan that spends less is not used, with the reason', status.endsWith(' (it spends less over your lifetime than having no cliff plan)'), status);
  await applied(null);

  // The light render leaves the text and dims it; the deferred pass redraws it.
  const light = await page.evaluate(() => {
    const f = document.getElementById('spending'), el = document.getElementById('cliffPlanGuardrailNote');
    const before = el.textContent;
    f.value = '75000';
    f.dispatchEvent(new Event('input', { bubbles: true }));
    window.__test_flushLightRender();
    const out = { kept: el.textContent === before, stale: el.classList.contains('stale') };
    f.dispatchEvent(new Event('change', { bubbles: true }));
    window.__test_flushRender();
    return { ...out, after: el.classList.contains('stale') };
  });
  ok('light render: kept and dimmed, then drawn again', light.kept && light.stale && !light.after, light);

  await page.evaluate(() => { document.getElementById('planOptimizerCard').open = true; });
  // The search answers after the click's handler: wait for a fresh result (hidden first, so an old one is not read).
  const search = async () => {
    await page.evaluate(() => {
      document.getElementById('planOptimizerResult').hidden = true;
      document.getElementById('planOptimizerSearchBtn').click();
    });
    await page.waitForFunction(() => !document.getElementById('planOptimizerResult').hidden);
  };
  await search();
  const found = await note(page, 'planOptimizerGuardrailNote');
  ok('optimizer: the note under the plan found', NOTE.test(found), found);
  ok('390 px: no sideways scroll', !(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)));

  const toggle = (on) => page.evaluate((v) => {
    const b = document.getElementById('guardrailsEnabled');
    if (b.checked !== v) b.click();
    window.__test_flushRender();
  }, on);
  await toggle(false);
  ok('off: no note under the summary', (await note(page, 'cliffPlanGuardrailNote')) === '');
  await search();
  ok('off: no note in the optimizer', (await note(page, 'planOptimizerGuardrailNote')) === '');
  await toggle(true);
  ok('on again: the note is back', NOTE.test(await note(page, 'cliffPlanGuardrailNote')));
  ok('no page errors', errors.length === 0, errors);

  console.log(`${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
