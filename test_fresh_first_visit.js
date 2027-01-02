// UI check (CI: `npm run test:ui`): a first visit starts blank and shows no result until every needed answer is in. For each question of the
// setup's table, on a household that uses it, leaving only that one open leaves no result anywhere (the page, window, print, CSV, the status
// bar, both assistant tools), and answering it brings the results. Then: results taken back by an undo with every background job pending,
// what is stored and when, two tabs, Start over, an unreadable save, an old plan that shows nothing new, one name for each renamed box, and the
// CSV's line about a pension left out. And a press on a button of the missing list answers, whatever redraws the page meanwhile.
//   node test_fresh_first_visit.js
const { chromium } = require('playwright');
const fs = require('fs');
const { PLANNERS, SIZES, reporter, openPlanner, tool, resultTexts, leftBehind } = require('./tests/helpers/fresh-page.js');
const { ok, done } = reporter('test_fresh_first_visit');

// Finished plans, over the country's example values: between them they use every question.
// Their loan lists are empty: "None" is not offered over rows that are there.
const HOUSEHOLDS = [
  { name: 'renter', patch: { loans: [], singlePerson: true, tenure: 'rent', rent: 1800, ageA: 40, retireAgeA: 60 } },
  { name: 'owner with a mortgage', patch: { singlePerson: false, loans: [], tenure: 'own', homeValue: 500000, mortgage: 200000, mortgagePrincipal: 300000, mortgageRate: 5, mortgageYears: 25 } },
  { name: 'rent then buy', patch: { loans: [], singlePerson: false, tenure: 'rentThenBuy', rent: 2000, buyAge: 50, ageA: 41 } },
];
const RECORD = (open) => ({ open, skipped: ['pension', 'matchA', 'matchB'], typical: [] });

const shows = (page) =>
  page.evaluate(() => ({
    panel: !document.getElementById('setupPanel').hidden,
    needed: window.__test_setupItems().filter((i) => i.needed).map((i) => i.id),
    projection: window.fireProjection !== null || window.fireProjectionRows !== null,
    bar: document.getElementById('planStatusText').textContent,
    visible: [...document.querySelectorAll('.content > *')].filter((e) => e.getClientRects().length > 0).map((e) => e.id || e.className),
  }));

async function setPlan(page, patch, open) {
  await page.evaluate(([p, record]) => {
    window.__test_replaceState({ ...window.__plain, ...p, setupRecord: record });
    window.__test_showState();
  }, [patch, RECORD(open)]);
}

async function noResult(page, blank, label) {
  const s = await shows(page);
  ok(`${label}: the panel shows, alone`, s.panel && s.visible.every((v) => v === 'setupPanel'), s.visible);
  ok(`${label}: no projection on window`, !s.projection);
  ok(`${label}: the status bar counts`, s.bar === `${s.needed.length} ${s.needed.length === 1 ? 'answer' : 'answers'} to go`, s.bar);
  const left = leftBehind(await resultTexts(page), blank);
  ok(`${label}: no result text stays in the page`, left.length === 0, left);
  const read = await tool(page, 'read_fire_projection');
  ok(`${label}: the assistant gets the missing list`, read.status === 'needs answers' && JSON.stringify(read.missing.map((m) => m.id)) === JSON.stringify(s.needed), read);
}

// Gives an item its answer the way a person would, from the panel's row.
async function answer(page, item, values) {
  await page.evaluate(() => window.__test_openSection(null)); // the phone may still show the section of the answer before
  const row = page.locator(`#setupRows [data-item="${item.id}"]`);
  if (item.id === 'household') return row.getByRole('button', { name: values.singlePerson ? 'One person' : 'A couple' }).click();
  const none = row.getByRole('button', { name: /^None/ });
  if ((await none.count()) > 0) return none.click();
  for (const key of item.keys) {
    await page.evaluate(() => window.__test_openSection(null));
    const enter = page.locator(`#setupRows [data-item="${item.id}"]`).getByRole('button', { name: /^Enter/ });
    if ((await enter.count()) === 0) return;
    await enter.click();
    if (key === 'tenure') {
      await page.click({ own: '#ownBtn', rent: '#rentBtn', rentThenBuy: '#buyLaterBtn' }[values.tenure]);
      continue;
    }
    const el = page.locator('#' + key);
    ok(`${item.id}: Enter puts the focus in its box`, await page.waitForFunction((id) => document.activeElement?.id === id, key).then(() => true, () => false));
    const kind = await el.evaluate((e) => (e.tagName === 'SELECT' ? 'select' : e.type));
    if (kind !== 'range') ok(`${item.id}: the box is empty until it is answered`, (await el.inputValue()) === '', await el.inputValue());
    if (kind === 'select') await el.selectOption(String(values[key]));
    else if (kind === 'range') {
      await el.press('Enter');
      await page.waitForFunction((k) => !window.__test_getState().setupRecord.open.includes(k), key).catch(() => {}); // it waits for the key's own change first
    }
    else {
      await el.fill(String(values[key]));
      await el.blur();
    }
  }
}

async function everyItem(browser, P, viewport) {
  const page = await openPlanner(browser, P, { viewport, ok });
  const at = `${P.name} ${viewport.width}`;
  const blank = new Set(await resultTexts(page));
  const first = await shows(page);
  ok(`${at}: a first visit shows the welcome and nothing else`, first.panel && first.visible.join() === 'setupPanel' && !first.projection, first);
  const checked = await page.evaluate(() => { const a = document.getElementById('setupCheckedLink'); return { shown: a.checkVisibility(), href: a.getAttribute('href'), text: a.parentElement.textContent, verdict: document.querySelector('#planVerdictChecked .checked-full').textContent }; });
  ok(`${at}: the welcome says what the planner was checked against`, checked.shown && checked.href === (P.name === 'US' ? 'Help.html#trust' : 'Help.html#trust/canada') && checked.text.startsWith('Checked: ') && checked.text === checked.verdict, checked);
  ok(`${at}: no sideways scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  // The example plan's values with every question answered, as the base of each household.
  await page.evaluate(() => {
    document.getElementById('setupExampleBtn').click();
    window.__plain = window.__test_getState();
    document.getElementById('exampleBackBtn').click();
    document.getElementById('wizardXBtn').click();
  });
  const seen = new Set();
  for (const h of HOUSEHOLDS) {
    await setPlan(page, h.patch, []);
    const ready = await shows(page);
    ok(`${at}, ${h.name}: a plan with every answer shows its results`, !ready.panel && ready.projection, ready);
    const values = await page.evaluate(() => window.__test_getState());
    for (const item of await page.evaluate(() => window.__test_setupItems())) {
      if (seen.has(item.id)) continue;
      await setPlan(page, h.patch, item.keys);
      const s = await shows(page);
      if (!s.needed.includes(item.id)) continue;
      seen.add(item.id);
      const label = `${at}, only ${item.id} open`;
      await noResult(page, blank, label);
      await answer(page, item, values);
      await page.evaluate(() => window.__test_flushRender());
      const after = await shows(page);
      // The answer to "one person or a couple" or "own or rent" can bring questions of its own only when those were open: here none are.
      ok(`${label}: its answer brings the results`, !after.panel && after.projection && after.needed.length === 0, after);
    }
  }
  const all = await page.evaluate(() => window.__test_setupItems().map((i) => i.id));
  ok(`${at}: every question was left open once`, all.every((id) => seen.has(id)), all.filter((id) => !seen.has(id)));
  await page.context().close();
}

// Results showing, every background job pending, then an undo makes the plan unfinished: nothing is written afterwards.
async function takenBack(browser, P) {
  const page = await openPlanner(browser, P, { ok });
  const blank = new Set(await resultTexts(page));
  await page.evaluate(() => {
    document.getElementById('setupExampleBtn').click();
    window.__plain = window.__test_getState();
    document.getElementById('exampleBackBtn').click();
    document.getElementById('wizardXBtn').click();
  });
  await setPlan(page, { singlePerson: false }, ['spending']);
  await page.evaluate(() => {
    window.__test_openSection('spending');
    for (const d of document.querySelectorAll('.content details.result-card, .tool-shelf details.result-card')) d.open = true;
  });
  await page.fill('#spending', '70000');
  await page.locator('#spending').blur();
  await page.evaluate(() => {
    window.__test_flushRender();
    document.getElementById('planOptimizerSearchBtn')?.click();
  });
  ok(`${P.name}: the last answer brings the results`, await page.evaluate(() => window.fireProjection !== null));
  const flushAll = () =>
    page.evaluate(() => {
      for (const f of ['__test_flushRender', '__test_flushVerdictHist', '__test_flushGuidance', '__test_flushClaimSearch', '__test_flushPlanSearch', '__test_flushCppClaiming']) window[f]?.();
    });
  await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('undoBtn').click());
  await noResult(page, blank, `${P.name}, after an undo`);
  // Everything that was pending is run to its end.
  await flushAll();
  await page.waitForTimeout(1500);
  await noResult(page, blank, `${P.name}, with the pending work run out`);
  // The answer again: every result comes back, none lost to a cached "already painted".
  await page.keyboard.press('Control+Shift+Z');
  await flushAll();
  const back = await resultTexts(page);
  await page.evaluate(() => { window.__test_replaceState(window.__test_getState()); window.__test_showState(); });
  await flushAll();
  const whole = await resultTexts(page);
  const lost = whole.filter((t) => /\d/.test(t) && !back.includes(t));
  ok(`${P.name}: a redo brings every result back`, back.length > 100 && lost.length === 0, lost);
  await setPlan(page, { singlePerson: false }, ['spending']);
  // Print and CSV do nothing and say why.
  await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
  let saved = false;
  page.on('download', () => { saved = true; });
  await page.click('#printReportBtn', { force: true });
  ok(`${P.name}: Print says why`, /needs 1 more answer before it can be printed/.test(await page.textContent('#planNote')));
  await page.click('#exportCsvBtn', { force: true });
  ok(`${P.name}: Export says why`, /needs 1 more answer before it can be exported/.test(await page.textContent('#planNote')));
  await page.waitForTimeout(200);
  ok(`${P.name}: nothing was printed or saved`, !saved && !(await page.evaluate(() => window.__printed)));
  ok(`${P.name}: the scenario Save is off and says why`, await page.evaluate(() => document.getElementById('saveScenarioBtn').disabled && /1 more answer/.test(document.getElementById('scenarioLockNote').textContent)));
  const reply = await tool(page, 'update_fire_assumptions', { spending: 65000 });
  ok(`${P.name}: the assistant's last answer returns results`, reply.status === undefined && typeof reply === 'object' && reply !== null && !reply.missing, reply);
  await page.context().close();
}

const stored = (page, P) => page.evaluate((k) => localStorage.getItem(k), P.key);
const settle = (page) => page.waitForTimeout(350); // autosave waits 250 ms

async function saving(browser, P) {
  const context = await browser.newContext({ viewport: SIZES[1] });
  const page = await openPlanner(browser, P, { context, ok });
  // Looking around stores no plan.
  await page.click('#setupStartBtn');
  await page.click('#wizardXBtn');
  await page.evaluate(() => { document.getElementById('nominalBtn').click(); document.getElementById('realBtn').click(); });
  await page.click('#setupExampleBtn');
  await settle(page);
  await page.click('#exampleBackBtn');
  await page.click('#wizardXBtn');
  await settle(page);
  ok(`${P.name}: looking around stores nothing`, (await stored(page, P)) === null);
  await page.reload();
  ok(`${P.name}: nor does a reload`, (await stored(page, P)) === null && (await page.textContent('#setupPanelTitle')).startsWith('Will your money'));
  // The first answer is stored, open questions included.
  await page.evaluate(() => window.__test_openSection('timeline'));
  await page.fill('#ageA', '44');
  await page.locator('#ageA').blur();
  await settle(page);
  const half = await stored(page, P);
  ok(`${P.name}: the first answer is stored`, half !== null && JSON.parse(half).state.ageA === 44 && !JSON.parse(half).state.setupRecord.open.includes('ageA'));
  await page.reload();
  ok(`${P.name}: a reload continues at the list`, /^Your plan needs \d+ more answers$/.test(await page.textContent('#setupPanelTitle')) && (await page.inputValue('#ageA')) === '44');
  // Typed and emptied again in one go is no answer.
  await page.evaluate(() => window.__test_openSection('spending'));
  await page.fill('#spending', '500');
  await page.fill('#spending', '');
  await page.locator('#spending').blur();
  ok(`${P.name}: a box typed in and emptied again is not answered`, await page.evaluate(() => window.__test_getState().setupRecord.open.includes('spending') && document.getElementById('spending').value === ''));
  await page.fill('#spending', '0');
  await page.locator('#spending').blur();
  ok(`${P.name}: 0 is an answer`, await page.evaluate(() => !window.__test_getState().setupRecord.open.includes('spending')));
  // An age typed past an answered retirement age asks for that one again.
  await page.evaluate(() => window.__test_openSection('timeline'));
  await page.locator('#retireAgeA').press('Enter');
  const kept = await page.evaluate(() => window.__test_getState().retireAgeA);
  await page.fill('#ageA', '68');
  await page.locator('#ageA').blur();
  ok(`${P.name}: an age past the retirement age reopens it, with a note`, await page.evaluate((k) => { const s = window.__test_getState(); return s.setupRecord.open.includes('retireAgeA') && s.retireAgeA >= 68 && k < 68 && /asked again/.test(document.querySelector('.field-note[data-for="retireAgeA"]')?.textContent ?? ''); }, kept), [kept, await page.evaluate(() => { const s = window.__test_getState(); return [s.ageA, s.retireAgeA, s.setupRecord.open, document.querySelector('.field-note[data-for="retireAgeA"]')?.textContent]; })]);
  // Two tabs: a blank second one takes nothing away.
  await settle(page);
  const before = await stored(page, P);
  const other = await context.newPage();
  await other.goto('about:blank');
  await page.evaluate((k) => { window.__hold = localStorage.getItem(k); localStorage.removeItem(k); }, P.key);
  await other.goto(page.url());
  await page.evaluate((k) => localStorage.setItem(k, window.__hold), P.key);
  ok(`${P.name}: the second tab is blank`, (await other.textContent('#setupPanelTitle')).startsWith('Will your money'));
  await other.evaluate(() => document.getElementById('nominalBtn').click());
  await settle(other);
  await other.close();
  ok(`${P.name}: a blank second tab leaves the stored plan`, (await stored(page, P)) === before);
  // Start over: asks, clears what is stored, and can be undone.
  let asked = '';
  page.once('dialog', (d) => { asked = d.message(); d.accept(); });
  await page.click('#resetBtn');
  await settle(page);
  ok(`${P.name}: Start over asks first`, asked.startsWith('Start over with a blank plan?'), asked);
  ok(`${P.name}: and leaves a blank plan and nothing stored`, (await stored(page, P)) === null && (await page.textContent('#setupPanelTitle')).startsWith('Will your money'));
  await page.click('#undoBtn');
  await settle(page);
  ok(`${P.name}: Undo brings the plan back, stored too`, JSON.parse(await stored(page, P)).state.ageA === 68);
  await context.close();
}

async function oldAndUnreadable(browser, P) {
  const bad = await openPlanner(browser, P, { ok, store: '{"state": not json' });
  ok(`${P.name}: an unreadable save says so`, /could not be read/.test(await bad.textContent('#planNote')));
  await bad.evaluate(() => document.getElementById('nominalBtn').click());
  await settle(bad);
  ok(`${P.name}: and is left alone`, (await stored(bad, P)) === '{"state": not json');
  await bad.evaluate(() => window.__test_openSection('timeline'));
  await bad.fill('#ageA', '50');
  await bad.locator('#ageA').blur();
  await settle(bad);
  ok(`${P.name}: until something is entered`, JSON.parse(await stored(bad, P)).state.ageA === 50);
  await bad.context().close();
  // A plan from before the setup record: finished, with nothing new on the page.
  const old = await openPlanner(browser, P, { ok, store: JSON.stringify({ state: { ageA: 50, ageB: 48, spending: 61000 }, mode: 'real' }) });
  const seen = await old.evaluate(() => ({
    panel: !document.getElementById('setupPanel').hidden,
    lines: !document.getElementById('planVerdictLeft').hidden || !document.getElementById('planVerdictAssumptions').hidden,
    marks: document.querySelectorAll('.setup-mark, .keep-btn, #householdChoice, #loansNoneBtn, .not-set, .needs-answers').length,
    record: 'setupRecord' in window.__test_getState(),
    projection: window.fireProjection !== null,
  }));
  ok(`${P.name}: an old plan opens finished, with no new line, mark or button`, !seen.panel && !seen.lines && seen.marks === 0 && !seen.record && seen.projection, seen);
  await old.context().close();
}

// The boxes the setup, the missing list and the sidebar all name: one name everywhere, and the sidebar's search still knows the old one.
const NAMES = [
  { id: 'homeValue', name: 'Home value', old: 'Real estate' },
  { id: 'mortgage', name: 'Mortgage still owed', old: 'Remaining principal' },
  { id: 'mortgagePrincipal', name: 'Original mortgage', old: 'Original loan amount' },
  { id: 'mortgageYears', name: 'Mortgage length', old: 'Loan term' },
  { id: 'taxable', name: 'Non-registered account', old: 'Taxable brokerage', only: 'Canada' },
];
async function names(browser, P) {
  const page = await openPlanner(browser, P, { ok });
  await setPlan(page, HOUSEHOLDS[1].patch, NAMES.map((n) => n.id));
  for (const { id, name, old, only } of NAMES) {
    if (only && only !== P.name) continue;
    const row = await page.locator(`#setupRows [data-item="${id}"] .setup-row-name`).evaluate((e) => e.firstChild.textContent);
    const wizard = await page.evaluate((k) => document.querySelector(`#wizardModal label[for="wizard${k[0].toUpperCase()}${k.slice(1)}"] .wizard-name`).textContent, id);
    ok(`${P.name}: ${id} has one name in the list and the setup`, row === name && wizard.replace(/, years$/, '') === name, { row, wizard });
    await page.evaluate(() => window.__test_openSection('housing'));
    for (const query of [name, old]) {
      await page.fill('#fieldSearch', query);
      ok(`${P.name}: the search finds ${id} by "${query}"`, (await page.locator('.field.field-match', { has: page.locator('#' + id) }).count()) === 1 && (await page.locator('.fsr-label').allTextContents()).some((t) => t.startsWith(name)));
    }
    await page.fill('#fieldSearch', '');
  }
  await page.context().close();
}
// Canada's CSV says that GIS may show too high while a pension is left out, as the verdict and the report do.
async function csvNote(browser, P) {
  const page = await openPlanner(browser, P, { ok });
  const firstLine = async (record) => {
    await page.evaluate(([patch, r]) => {
      window.__test_replaceState({ ...window.__test_getState(), ...patch, ...(r ? { setupRecord: r } : { setupRecord: undefined }) });
      window.__test_showState();
    }, [HOUSEHOLDS[1].patch, record]);
    const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('exportCsvBtn').click())]);
    return fs.readFileSync(await file.path(), 'utf8').split('\n')[0];
  };
  const wanted = '"Left out: pensions. GIS and the other benefits that depend on income may show too high."';
  const out = await firstLine(RECORD([]));
  ok(`${P.name}: the CSV with a pension left out`, P.name === 'Canada' ? out === wanted : out.startsWith('"Year"') || !out.includes('Left out'), out);
  const none = await firstLine({ open: [], skipped: ['matchA'], typical: [] }), old = await firstLine(null);
  ok(`${P.name}: no such line once pensions are settled, nor on an old plan`, !/Left out/.test(none) && none === old, { none: none.slice(0, 90), old: old.slice(0, 90) });
  await page.context().close();
}

// Any render draws the missing list again (the input panel has finished opening or closing, a typed answer is taken): a button being pressed,
// or holding the focus, must still be there when the press ends.
async function pressed(browser, P) {
  const page = await openPlanner(browser, P, { ok });
  await page.evaluate(() => {
    document.getElementById('setupExampleBtn').click();
    window.__plain = window.__test_getState();
    document.getElementById('exampleBackBtn').click();
    document.getElementById('wizardXBtn').click();
  });
  const none = page.locator('#setupRows [data-item="incomeA"]').getByRole('button', { name: /^None/ });
  const incomeOpen = () => page.evaluate(() => window.__test_getState().setupRecord.open.includes('incomeA'));
  // The panel's column has stopped moving: what follows is the only redraw.
  const start = async (open) => {
    await setPlan(page, HOUSEHOLDS[0].patch, open);
    await page.evaluate(() => window.__test_openSection('spending'));
    await page.waitForFunction(() => document.getAnimations().length === 0);
  };
  const press = async () => {
    await none.scrollIntoViewIfNeeded();
    const box = await none.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
  };
  const redraw = () => page.evaluate(() => document.getElementById('workspace').dispatchEvent(new TransitionEvent('transitionend', { propertyName: 'grid-template-columns' })));

  await start(['incomeA']);
  await press();
  await redraw();
  await page.mouse.up();
  ok(`${P.name}: None answers when the page is redrawn during the press`, !(await incomeOpen()));

  await start(['incomeA']);
  await none.focus();
  await redraw();
  await page.keyboard.press('Enter');
  ok(`${P.name}: None keeps the focus through a redraw, and Enter answers`, !(await incomeOpen()));

  // Typed, then None at once: the press leaves the box, which takes the typed answer's row off the list above the button or below it.
  await start(['ageA', 'incomeA', 'spending', 'cash']);
  await page.fill('#spending', '50000');
  await press();
  await page.mouse.up();
  ok(`${P.name}: None pressed straight after typing in a box answers`, !(await incomeOpen()));
  const left = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#setupRows [data-item]')].map((r) => r.dataset.item), focus: document.activeElement.closest('[data-item]')?.dataset.item }));
  ok(`${P.name}: and the list shows what is left, with the focus on the next row`, left.rows.join() === 'ageA,cash' && left.focus === 'cash', left);

  await start(['ageA', 'incomeA', 'cash']);
  await page.evaluate(() => window.__test_openSection('timeline'));
  await page.fill('#ageA', '41');
  await press();
  await page.mouse.up();
  ok(`${P.name}: None answers when the row above it goes during the press`, !(await incomeOpen()));

  // A press that ends off the button answers nothing, and the list catches up with what was typed.
  await start(['incomeA', 'spending']);
  await page.fill('#spending', '50000');
  await press();
  await page.mouse.move(2, 2);
  await page.mouse.up();
  const caughtUp = await page.waitForFunction(() => [...document.querySelectorAll('#setupRows [data-item]')].map((r) => r.dataset.item).join() === 'incomeA').then(() => true, () => false);
  ok(`${P.name}: a press that ends elsewhere answers nothing, and the list is drawn again`, caughtUp && (await incomeOpen()));
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(PLANNERS.map(async (P) => {
    await takenBack(browser, P);
    await saving(browser, P);
    await oldAndUnreadable(browser, P);
    await names(browser, P);
    await csvNote(browser, P);
    await pressed(browser, P);
    for (const size of SIZES) await everyItem(browser, P, size);
  })).catch((e) => ok('the script ran to its end', false, e.stack));
  await browser.close();
  done();
})();
