// Bond reserve Step 6 UI check (CI: `npm run test:ui`), US only: the note offering an old save the new bond reserve defaults
// (src/us/ui/inputs/bond-defaults-note.js). The three real old save shapes load 2 / 0 / 0 / 0 with the note naming the new shape;
// a reload without a choice keeps it; Use moves the offered keys (a toast; Undo restores the values, not the note); Keep mine
// sticks across a reload; an explicit 3 years is neither named nor changed; complete saves, Reset and an imported old file show no
// note; a typed glide leaves the offer; a transient 0 in the years box hides it without dropping it; a market scenario hides it (the flag kept); __test_scenarioMetrics leaves it alone; 390 px.
// Run: node test_bond_defaults_note.js (after npm run build)
const { chromium } = require('playwright');
const path = require('path');
const { pathToFileURL } = require('url');

const KEY = 'fireCouplePlanner.massachusettsOffline.v1';
const FLAG = KEY + '.bondDefaultsOffer';
// The test's own marker: the save is seeded once per context (a reload re-seeds from reload()'s carry, below, either way).
const SEEDED = '__test_bondNoteSeeded';
// The prefix of window.name that carries the save and the flag across reload() (window.name survives a reload in the same tab).
const CARRY = '__test_bondNoteCarry:';
// A synthetic single person; each case adds its own bond keys.
const HH = {
  singlePerson: true, ageA: 50, retireAgeA: 55, lifeExpectancyA: 90, incomeA: 90000, spending: 50000, tenure: 'rent', rent: 1500,
  trad401kA: 600000, rothIraA: 100000, taxable: 300000, cash: 30000, stateTax: 'tx',
};

let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) pass++;
  else {
    fail++;
    console.log('FAIL: ' + desc + (detail !== undefined ? ' -- ' + JSON.stringify(detail).slice(0, 600) : ''));
  }
}

// Seeds the save once per context, then opens the planner. On a reload() the carried save and flag are written back before the
// planner reads its storage (a null flag is removed).
async function open(browser, bond, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(([k, v, m, f, c]) => {
    if (!localStorage.getItem(m)) {
      localStorage.setItem(k, v);
      localStorage.setItem(m, '1');
    }
    if (window.name.startsWith(c)) {
      const [save, flag] = JSON.parse(window.name.slice(c.length));
      window.name = '';
      if (save === null) localStorage.removeItem(k);
      else localStorage.setItem(k, save);
      if (flag === null) localStorage.removeItem(f);
      else localStorage.setItem(f, flag);
    }
  }, [KEY, JSON.stringify({ state: { ...HH, ...bond }, mode: 'real' }), SEEDED, FLAG, CARRY]);
  await page.goto(pathToFileURL(path.resolve(__dirname, 'dist', 'Planner_US.html')).href);
  await ready(page);
  return { context, page };
}
async function ready(page) {
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function');
}
// Writes the pending autosave now (pagehide flushes it), then reloads with what the page saved. Chromium commits a page's
// localStorage writes to the browser process asynchronously, so a reload right after the flush could read the value from before
// it, and waiting for a second page to see the write timed out on CI: so the page's save and flag ride across the reload in
// window.name, and open()'s init script writes them back before the planner reads them. What the test checks is unchanged: the
// next load reads what this page saved.
async function reload(page) {
  await page.evaluate(([k, f, c]) => {
    dispatchEvent(new Event('pagehide'));
    window.name = c + JSON.stringify([localStorage.getItem(k), localStorage.getItem(f)]);
  }, [KEY, FLAG, CARRY]);
  await page.reload();
  await ready(page);
}
const four = (page) => page.evaluate(() => {
  window.__test_flushRender();
  const s = window.__test_getState();
  return [s.bondYears, s.bondGlideYears, s.bondDrawdownPct, s.bondCapPct];
});
const shown = (page) => page.evaluate(() => (window.__test_flushRender(), !document.getElementById('bondDefaultsNote').hidden));
const text = (page) => page.evaluate(() => (window.__test_flushRender(), document.getElementById('bondDefaultsNoteText').textContent));
const flag = (page) => page.evaluate((k) => localStorage.getItem(k), FLAG);
// The sentence naming what Use changes.
const changes = (t) => (t.match(/Use the new defaults to change [^.]*\./) || [''])[0];
const NEW_SHAPE = 'New plans now start with a different bond reserve: 4 years, moved to stocks over 5 years after retirement, spent first when stocks are 10% below their peak, capped at 20% of savings.';
const OLD_YOURS = 'Yours: 2 years, kept for life, no down-market rule, no cap.';
const ALL_CHANGES = 'Use the new defaults to change the years in bonds to 4, the move to stocks to 5 years, the down-market rule to 10% and the cap to 20%.';

async function realShapes(browser) {
  const shapes = [{ bondYears: 2 }, { bondYears: 2, bondGlideYears: 0 }, { bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0 }];
  for (const [i, shape] of shapes.entries()) {
    const n = `old save ${JSON.stringify(shape)}: `;
    const { context, page } = await open(browser, shape);
    ok(n + 'loads 2 / 0 / 0 / 0', JSON.stringify(await four(page)) === '[2,0,0,0]', await four(page));
    ok(n + 'the note shows', await shown(page));
    const t = await text(page);
    ok(n + 'the text: the new shape, yours, the change list', t === `${NEW_SHAPE} ${OLD_YOURS} ${ALL_CHANGES}`, t);
    ok(n + 'the flag is persisted', (await flag(page)) === '1');
    if (i === 0) {
      // Review Focus 2: start-up autosaved a complete save; the note still shows on the next reload.
      await reload(page);
      const saved = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY));
      ok(n + 'the autosave is now complete', ['bondGlideYears', 'bondDrawdownPct', 'bondCapPct'].every((k) => saved.state[k] === 0), saved.state);
      ok(n + 'reload without choosing: still 2 / 0 / 0 / 0 and the note shows', JSON.stringify(await four(page)) === '[2,0,0,0]' && (await shown(page)));
    }
    await page.click('#bondDefaultsUse');
    ok(n + 'Use: 4 / 5 / 10 / 20', JSON.stringify(await four(page)) === '[4,5,10,20]', await four(page));
    ok(n + 'Use: the note hides and the flag is gone', !(await shown(page)) && (await flag(page)) === null);
    ok(n + 'Use: the toast names the change', await page.evaluate(() => !document.getElementById('undoToast').hidden && /bond reserve defaults/.test(document.getElementById('undoToastText').textContent)));
    ok(n + 'Use: the fields show the new values', JSON.stringify(await page.evaluate(() => ['bondYears', 'bondGlideYears', 'bondDrawdownPct', 'bondCapPct'].map((id) => document.getElementById(id).value))) === '["4","5","10","20"]');
    if (i === 0) {
      await page.click('#undoToastBtn');
      ok(n + 'Undo: 2 / 0 / 0 / 0 and no note', JSON.stringify(await four(page)) === '[2,0,0,0]' && !(await shown(page)), await four(page));
      await reload(page);
      ok(n + 'Undo, then reload: 2 / 0 / 0 / 0 and still no note', JSON.stringify(await four(page)) === '[2,0,0,0]' && !(await shown(page)));
    }
    ok(n + 'no page errors', page.errors.length === 0, page.errors);
    await context.close();
  }
}

async function keepMine(browser) {
  const n = 'Keep mine: ';
  const { context, page } = await open(browser, { bondYears: 2 });
  ok(n + 'the note shows', await shown(page));
  const before = await page.evaluate(() => JSON.stringify(window.__test_getState()));
  await page.click('#bondDefaultsKeep');
  ok(n + 'the note hides, the state is unchanged, the flag is gone', !(await shown(page)) && before === (await page.evaluate(() => JSON.stringify(window.__test_getState()))) && (await flag(page)) === null);
  await reload(page);
  ok(n + 'reload: 2 / 0 / 0 / 0 and no note', JSON.stringify(await four(page)) === '[2,0,0,0]' && !(await shown(page)));
  ok(n + 'no page errors', page.errors.length === 0, page.errors);
  await context.close();
}

async function threeYears(browser) {
  const n = '{ bondYears: 3 }: ';
  const { context, page } = await open(browser, { bondYears: 3 });
  ok(n + 'loads 3 / 0 / 0 / 0', JSON.stringify(await four(page)) === '[3,0,0,0]', await four(page));
  ok(n + 'the note shows', await shown(page));
  const t = await text(page);
  ok(n + 'yours names 3 years', t.includes('Yours: 3 years, kept for life, no down-market rule, no cap.'), t);
  ok(n + 'the change list does not name the years', changes(t) === 'Use the new defaults to change the move to stocks to 5 years, the down-market rule to 10% and the cap to 20%.', t);
  await page.click('#bondDefaultsUse');
  ok(n + 'Use: 3 / 5 / 10 / 20', JSON.stringify(await four(page)) === '[3,5,10,20]', await four(page));
  ok(n + 'no page errors', page.errors.length === 0, page.errors);
  await context.close();
}

async function completeSaves(browser) {
  for (const [label, bond] of [['explicit old values', { bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 }], ['the new values', { bondYears: 4, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 }]]) {
    const n = `complete save at ${label}: `;
    const { context, page } = await open(browser, bond);
    ok(n + 'no note, no flag', !(await shown(page)) && (await flag(page)) === null);
    await reload(page);
    ok(n + 'reload: no note', !(await shown(page)));
    ok(n + 'no page errors', page.errors.length === 0, page.errors);
    await context.close();
  }
}

async function reset(browser) {
  const n = 'Reset: ';
  const { context, page } = await open(browser, { bondYears: 2 });
  ok(n + 'the note shows first', await shown(page));
  await page.click('#resetBtn');
  ok(n + '4 / 5 / 10 / 20 and no note', JSON.stringify(await four(page)) === '[4,5,10,20]' && !(await shown(page)), await four(page));
  ok(n + 'the flag is gone', (await flag(page)) === null);
  await reload(page);
  ok(n + 'reload: no note', !(await shown(page)));
  ok(n + 'no page errors', page.errors.length === 0, page.errors);
  await context.close();
}

async function typedGlide(browser) {
  const n = 'typed glide: ';
  const { context, page } = await open(browser, { bondYears: 2 });
  await page.locator('#bondGlideYears').fill('3');
  await page.locator('#bondGlideYears').dispatchEvent('change');
  const t = await text(page);
  ok(n + 'the note still shows', await shown(page));
  ok(n + 'yours reads the typed glide', t.includes('Yours: 2 years, moved to stocks over 3 years after retirement, no down-market rule, no cap.'), t);
  ok(n + 'the glide is no longer offered', changes(t) === 'Use the new defaults to change the years in bonds to 4, the down-market rule to 10% and the cap to 20%.', t);
  await page.click('#bondDefaultsUse');
  ok(n + 'Use: 4 / 3 / 10 / 20', JSON.stringify(await four(page)) === '[4,3,10,20]', await four(page));
  ok(n + 'no page errors', page.errors.length === 0, page.errors);
  await context.close();
}

async function marketScenario(browser) {
  const n = 'market scenario: ';
  const { context, page } = await open(browser, { bondYears: 2 });
  ok(n + 'the note shows first', await shown(page));
  const on = await page.evaluate((age) => window.__test_runMarketScenario({ kind: 'crash', crashes: [{ age, drop: 40, fallYears: 2, recoverPct: 50, recoverYears: 3, inflation: 3, bondReturn: 2 }] }), HH.ageA + 8);
  ok(n + 'the scenario runs', on === true);
  ok(n + 'on: the note hides, the flag is kept', !(await shown(page)) && (await flag(page)) === '1');
  await page.click('#marketScenarioRevertBtn');
  ok(n + 'off: the note shows again', await shown(page));
  ok(n + 'no page errors', page.errors.length === 0, page.errors);
  await context.close();
}

async function importOld(browser) {
  const n = 'imported old file: ';
  const { context, page } = await open(browser, { bondYears: 4, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 });
  await page.setInputFiles('#importScenarioInput', { name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ name: 'Old file', state: { ...HH } })) });
  await page.locator('#scenarioList [data-load]').first().waitFor({ state: 'attached' });
  ok(n + 'the import shows no note', !(await shown(page)) && (await flag(page)) === null);
  await page.locator('#scenarioList [data-load]').first().evaluate((b) => b.click());
  ok(n + 'opened: 2 / 0 / 0 / 0 and no note', JSON.stringify(await four(page)) === '[2,0,0,0]' && !(await shown(page)) && (await flag(page)) === null, await four(page));
  ok(n + 'no page errors', page.errors.length === 0, page.errors);
  await context.close();
}

async function scenarioMetrics(browser) {
  const n = '__test_scenarioMetrics: ';
  const pending = await open(browser, { bondYears: 2 });
  await pending.page.evaluate(() => window.__test_scenarioMetrics({ ageA: 50 }));
  ok(n + 'a pending note stays', (await shown(pending.page)) && (await flag(pending.page)) === '1');
  await pending.context.close();
  const none = await open(browser, { bondYears: 4, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 });
  await none.page.evaluate(() => window.__test_scenarioMetrics({ ageA: 50, bondYears: 2 }));
  ok(n + 'no note appears for a bare old patch', !(await shown(none.page)) && (await flag(none.page)) === null);
  ok(n + 'no page errors', pending.page.errors.length === 0 && none.page.errors.length === 0, [pending.page.errors, none.page.errors]);
  await none.context.close();
}

async function zeroYears(browser) {
  const n = '{ bondYears: 0 }: ';
  const { context, page } = await open(browser, { bondYears: 0 });
  ok(n + 'loads 0 / 0 / 0 / 0 with no note and no flag', JSON.stringify(await four(page)) === '[0,0,0,0]' && !(await shown(page)) && (await flag(page)) === null, await four(page));
  await reload(page);
  ok(n + 'reload: still no note and no flag', JSON.stringify(await four(page)) === '[0,0,0,0]' && !(await shown(page)) && (await flag(page)) === null, await four(page));
  // A reserve typed later is not offered anything: the save never had the offer.
  await page.locator('#bondYears').fill('3');
  await page.locator('#bondYears').dispatchEvent('change');
  ok(n + 'typing 3 years: no note', JSON.stringify(await four(page)) === '[3,0,0,0]' && !(await shown(page)) && (await flag(page)) === null, await four(page));
  ok(n + 'no page errors', page.errors.length === 0, page.errors);
  await context.close();
}

// Review I1: the years box passes through 0 while it is retyped (cleared, or 0 then 3); a pending offer survives it.
async function transientZero(browser) {
  for (const zero of ['', '0']) {
    const n = `transient ${JSON.stringify(zero)} in the years box: `;
    const { context, page } = await open(browser, { bondYears: 2 });
    ok(n + 'the note shows first', await shown(page));
    await page.locator('#bondYears').fill(zero);
    await page.evaluate(() => window.__test_flushRender());
    ok(n + 'at 0 years: the note hides, the flag is kept', !(await shown(page)) && (await flag(page)) === '1');
    await page.locator('#bondYears').fill('3');
    await page.evaluate(() => window.__test_flushRender());
    const t = await text(page);
    ok(n + 'at 3 years: the note shows again', await shown(page));
    ok(n + 'it offers the glide, the trigger and the cap', changes(t) === 'Use the new defaults to change the move to stocks to 5 years, the down-market rule to 10% and the cap to 20%.', t);
    await page.locator('#bondYears').dispatchEvent('change');
    if (zero === '') {
      // Pending at 0 years across a reload: still hidden, still kept.
      await page.locator('#bondYears').fill('0');
      await page.locator('#bondYears').dispatchEvent('change');
      await reload(page);
      ok(n + 'reload at 0 years: no note, the flag is kept', !(await shown(page)) && (await flag(page)) === '1', { four: await four(page), shown: await shown(page), flag: await flag(page) });
    }
    ok(n + 'no page errors', page.errors.length === 0, page.errors);
    await context.close();
  }
}

async function movePreview(browser) {
  const n = 'move preview: ';
  const { context, page } = await open(browser, { bondYears: 2 });
  ok(n + 'the note shows first', await shown(page));
  ok(n + 'Try returns true', (await page.evaluate(() => window.__test_tryMove({ label: 'retire 2 years later', patch: { retireAgeA: 57 } }))) === true);
  ok(n + 'previewing: the note hides, the flag is kept', !(await shown(page)) && (await flag(page)) === '1');
  await page.evaluate(() => window.__test_revertMove());
  ok(n + 'reverted: the note shows again', await shown(page));
  ok(n + 'no page errors', page.errors.length === 0, page.errors);
  await context.close();
}

// The applied-plan sentence: tests/unit/us/plan-search.test.js's SINGLE52 (as test_market_scenario_mode.js), where the search finds a plan.
const SINGLE52 = {
  singlePerson: true, children: [], ageA: 52, ageB: 52, retireAgeA: 52, retireAgeB: 52, lifeExpectancyA: 95, lifeExpectancyB: 95,
  acaEnabled: true, acaEnhanced: false, stateTax: 'tx', taxable: 300000, spending: 60000, smoothWithdrawals: false,
  withdrawalMixEnabled: false, rothConvEnabled: true, rothConvStartAge: 52, rothConvEndAge: 72, rothConvBracket: 22,
  ruleOf55A: false, ruleOf55B: false, sepp72tK401A: false, cliffGuardEnabled: true, tradIraA: 0, tradIraB: 0,
  trad401kA: 1500000, trad401kB: 0, rothIraA: 200000, rothIraB: 0, roth401kA: 0, roth401kB: 0, rothIraBasisA: 0, rothIraBasisB: 0,
};
const STALE = 'Using it marks your applied plan as made for other inputs.';
async function appliedPlan(browser) {
  for (const [label, bond, want, offer] of [
    ['typical old save', { bondYears: 2 }, true, ALL_CHANGES],
    // Years, glide and cap set by hand: only the down-market rule is offered, which an end-value plan's fingerprint leaves out.
    ['trigger-only offer', { bondYears: 3, bondGlideYears: 3, bondCapPct: 30 }, false, 'Use the new defaults to change the down-market rule to 10%.'],
  ]) {
    const n = `applied plan, ${label}: `;
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ state: { ...SINGLE52, ...bond }, mode: 'real' })]);
    await page.goto(pathToFileURL(path.resolve(__dirname, 'dist', 'Planner_US.html')).href);
    await ready(page);
    await page.evaluate(() => window.__test_setConversionSizing(false));
    const found = await page.evaluate(() => window.__test_optimizePlan('lifetimeCost'));
    ok(n + 'the search finds a plan', !!(found && found.plan));
    ok(n + 'apply', (await page.evaluate(() => window.__test_applyStoredPlan())) === true);
    ok(n + 'the plan is stored', await page.evaluate(() => !!window.__test_getState().storedPlan));
    const t = await text(page);
    ok(n + 'the note shows', await shown(page));
    ok(n + 'the offer', changes(t) === offer, t);
    ok(n + (want ? 'the sentence is there' : 'no sentence'), t.endsWith(STALE) === want, t);
    ok(n + 'no page errors', page.errors.length === 0, page.errors);
    await context.close();
  }
}

async function phone(browser) {
  const n = '390x844: ';
  const { context, page } = await open(browser, { bondYears: 2 }, { width: 390, height: 844 });
  await page.$eval('#bondDefaultsNote', (el) => { el.closest('details').open = true; });
  ok(n + 'the note shows', await shown(page));
  ok(n + 'no horizontal overflow', !(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)));
  ok(n + 'no page errors', page.errors.length === 0, page.errors);
  await context.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await realShapes(browser);
    await keepMine(browser);
    await threeYears(browser);
    await completeSaves(browser);
    await reset(browser);
    await typedGlide(browser);
    await marketScenario(browser);
    await importOld(browser);
    await scenarioMetrics(browser);
    await zeroYears(browser);
    await transientZero(browser);
    await movePreview(browser);
    await appliedPlan(browser);
    await phone(browser);
  } catch (e) {
    console.error(e);
    fail++;
  } finally {
    await browser.close();
  }
  console.log(`bond defaults note: ${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
})();
