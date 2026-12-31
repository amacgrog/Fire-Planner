// UI check (CI: `npm run test:ui`, not `npm test`) of the topbar Undo control (src/shared/partials/undoMenu.html,
// src/shared/ui/plans/undo.js): the button and its menu of the undo history newest first, the redo list, Ctrl+Z / Ctrl+Y /
// Ctrl+Shift+Z (not inside a typed field), "Other changes" for a write outside applyEdit, labelled field edits, labelled list-row edits, the view restored with Reset's undo, the preview
// modes' stash, a reload, Canada, and the 390 px layout with the menu open.
//   node test_undo_history.js
const { chromium } = require('playwright');
const path = require('path');
const { isDeepStrictEqual } = require('util');
const { pathToFileURL } = require('url');

let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) pass++;
  else {
    fail++;
    console.log('FAIL: ' + desc + (detail !== undefined ? ' -- ' + JSON.stringify(detail).slice(0, 600) : ''));
  }
}

const US = { name: 'US', file: 'Planner_US.html', key: 'fireCouplePlanner.massachusettsOffline.v1' };
const CA = { name: 'Canada', file: 'Planner_Canada.html', key: 'fireCouplePlanner.canadaOffline.v1' };
const SEED = { ageA: 50, ageB: 48, retireAgeA: 55, retireAgeB: 53, lifeExpectancyA: 90, lifeExpectancyB: 90 };
const CUT = "Applied the Trustees' benefit cut";
const FED = 'Applied the federal rate rise';
const OTHER = 'Other changes';
const RR = (a, b) => `Investment return: ${a} → ${b}`;
const RETIRE = (a, b) => `Partner A retirement age: Age ${a} → Age ${b}`;

let errors = 0;
async function open(browser, P, { seed = null, viewport = { width: 1280, height: 900 }, mcp = false, outsideWrites = false } = {}) {
  const context = await browser.newContext({ viewport });
  // A page that makes a deliberate outside write (writeOutside) opts out of the runtime state-write check; it runs after the
  // preload's init script, which the runner registers inside newContext, so it wins (tests/helpers/check-state-writes.js is the preload).
  if (outsideWrites) await context.addInitScript(() => { globalThis.__testCheckStateWrites = false; });
  const page = await context.newPage();
  // A stub model context, so the MCP tools register (as test_ss_late_start.js does).
  if (mcp) await page.addInitScript(() => {
    window.__tools = [];
    document.modelContext = { registerTool: (t) => window.__tools.push(t) };
  });
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  page.on('pageerror', (e) => {
    errors++;
    console.log('pageerror: ' + e.message);
  });
  page.on('dialog', (d) => d.accept());
  await page.goto(pathToFileURL(path.resolve(__dirname, 'dist', P.file)).href);
  await ready(page);
  if (seed) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [P.key, JSON.stringify({ state: seed, mode: 'real' })]);
    await page.reload();
    await ready(page);
  }
  return { context, page };
}
const ready = (page) => page.waitForFunction(() => typeof window.__test_flushRender === 'function' && typeof window.__test_undoHistory === 'function');
const flush = (page) => page.evaluate(() => window.__test_flushRender());
const getState = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__test_getState())));
const rows = (page) => page.evaluate(() => JSON.stringify(window.fireProjectionRows));
const hist = (page) => page.evaluate(() => window.__test_undoHistory());
// A click through the DOM: works for a button inside a closed group or panel (a hidden element would make page.click wait 30 s).
const domClick = (page, sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
const disabled = (page, id) => page.evaluate((i) => document.getElementById(i).disabled, id);
const panelHidden = (page) => page.evaluate(() => document.getElementById('undoPanel').hidden);
const undoRows = (page) => page.evaluate(() => [...document.querySelectorAll('#undoList li button')].map((b) => b.firstChild.textContent));
async function action(page, id) {
  await domClick(page, '#' + id);
  await flush(page);
}
async function openMenu(page) {
  await page.click('#undoMenuBtn');
  await page.waitForSelector('#undoPanel:not([hidden])');
}
// Types a value into a field and presses Tab, as a person does (its group opened first).
async function typeInto(page, id, v) {
  await page.evaluate((i) => {
    const d = document.getElementById(i).closest('details');
    if (d) d.open = true;
  }, id);
  await page.fill('#' + id, String(v));
  await page.press('#' + id, 'Tab');
  await flush(page);
}
// A deliberate outside write (its page opens with `outsideWrites`, which opts it out of the runtime check): a direct write to the
// state, then a render (the active dollar-view button, which changes no view) absorbs it.
async function writeOutside(page) {
  await page.evaluate(() => {
    window.__test_getState().spending += 1000;
    document.querySelector('#realBtn.active, #nominalBtn.active').click();
  });
  await flush(page);
}
async function blur(page) {
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
}
// Opens every <details> around an element (a hidden element would make a Playwright action wait 30 s).
const openAround = (page, sel) => page.evaluate((s) => {
  let d = document.querySelector(s).closest('details');
  while (d) {
    d.open = true;
    d = d.parentElement && d.parentElement.closest('details');
  }
}, sel);
// A list row's box, by list container, row index and field key.
const rowBox = (container, i, key) => `#${container} [data-dyn-i="${i}"][data-dyn-k="${key}"]`;
// Adds a row to a list through its add button; returns the new row's index.
async function addRow(page, list) {
  const n = (await getState(page))[list].length;
  await domClick(page, `[data-dyn-add="${list}"]`);
  await flush(page);
  return n;
}
// A box's field name as the page shows it: the label's own text nodes and its no-wrap span's text (not the help or the info button).
const boxLabel = (page, sel) => page.evaluate((s) => {
  const label = document.querySelector(`label[for="${document.querySelector(s).id}"]`);
  let text = '';
  label.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) text += n.textContent;
    else if (n.classList && n.classList.contains('info-nw')) n.childNodes.forEach((c) => { if (c.nodeType === Node.TEXT_NODE) text += c.textContent; });
  });
  return text.trim();
}, sel);
// Sets a select or checkbox and dispatches `change`, as a person's pick does.
const pick = (page, sel, v) => page.evaluate(([s, val]) => {
  const el = document.querySelector(s);
  if (el.type === 'checkbox') el.checked = val;
  else el.value = val;
  el.dispatchEvent(new Event('change', { bubbles: true }));
}, [sel, v]);
const optText = (page, sel, v) => page.evaluate(([s, val]) => [...document.querySelector(s).options].find((o) => o.value === val).textContent.trim(), [sel, v]);
// A box's value, or null when the box is not on the page (a missing row must fail its check, not time out).
const boxValue = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); return el ? el.value : null; }, sel);
// Clicks Undo when it is enabled (a disabled button would make page.click wait 30 s; the case's checks then fail).
async function clickUndo(page) {
  if (!(await disabled(page, 'undoBtn'))) await page.click('#undoBtn');
}
// Runs the update_fire_assumptions tool as the assistant does, then the pending render.
async function mcp(page, input) {
  await page.evaluate((i) => window.__tools.find((t) => t.name === 'update_fire_assumptions').execute(i), input);
  await flush(page);
}
const rowCount = (page, container) => page.locator(`#${container} .dyn-row`).count();

// A typed row box: one entry with old -> new; Undo restores the value and the box.
async function typedRowCase(browser, P) {
  const { context, page } = await open(browser, P);
  const i = await addRow(page, 'extraExpenses');
  const box = rowBox('extraExpenseFields', i, 'amount');
  await openAround(page, box);
  const shown = await page.inputValue(box), label = await boxLabel(page, box);
  await page.fill(box, '12000');
  await page.press(box, 'Tab');
  await flush(page);
  const h = await hist(page);
  await clickUndo(page);
  await flush(page);
  ok(`${P.name}: a typed row box is one entry`, isDeepStrictEqual(h.undo, [`Expense ${i + 1}, ${label}: $0 → $12,000`, `Added expense ${i + 1}`])
    && (await getState(page)).extraExpenses[i].amount === 0 && (await boxValue(page, box)) === shown, { h, label, shown, now: await boxValue(page, box) });
  await context.close();
}

async function us(browser) {
  // A fresh page: nothing to undo.
  {
    const { context, page } = await open(browser, US);
    ok('US: control disabled on a fresh page', (await disabled(page, 'undoBtn')) && (await disabled(page, 'undoMenuBtn'))
      && (await page.getAttribute('#undoBtn', 'title')) === 'Nothing to undo' && isDeepStrictEqual(await hist(page), { undo: [], redo: [] }), await hist(page));
    await context.close();
  }

  // Three actions after an add; the menu's third row; redo(2) from the menu.
  {
    const { context, page } = await open(browser, US);
    const ADD = `Added expense ${(await addRow(page, 'extraExpenses')) + 1}`;
    const stateAfterAdd = await getState(page), rowsAfterAdd = await rows(page);
    await action(page, 'ssTrusteesCutBtn');
    await action(page, 'fedRateChangeBtn');
    await domClick(page, '#extraExpenseFields [data-dyn-remove="0"]');
    await flush(page);
    const removed = (await page.textContent('#undoToastText')).replace(/\. $/, '');
    const h = await hist(page);
    ok('US: three actions listed newest first', /^Removed /.test(removed) && isDeepStrictEqual(h.undo, [removed, FED, CUT, ADD])
      && (await page.locator('#undoList li').count()) === 4 && (await page.getAttribute('#undoBtn', 'title')) === 'Undo: ' + removed, h);

    await openMenu(page);
    ok('US: the menu lists the labels', isDeepStrictEqual(await undoRows(page), [removed, FED, CUT, ADD]), await undoRows(page));
    await page.click('#undoList li:nth-child(3) button');
    await flush(page);
    ok('US: menu click on the third row restores the state before all three', isDeepStrictEqual(await getState(page), stateAfterAdd)
      && (await rows(page)) === rowsAfterAdd && (await panelHidden(page))
      && isDeepStrictEqual(await hist(page), { undo: [ADD], redo: [CUT, FED, removed] }), await hist(page));

    await openMenu(page);
    await page.click('#redoList li:nth-child(2) button');
    await flush(page);
    const st = await getState(page);
    ok('US: redo(2) from the menu', isDeepStrictEqual(await hist(page), { undo: [FED, CUT, ADD], redo: [removed] })
      && st.ssBenefitCutPct > 0 && st.fedRateChangePct !== 0 && st.extraExpenses.length === stateAfterAdd.extraExpenses.length
      && (await panelHidden(page)), await hist(page));
    await context.close();
  }

  // A dismissed warning whose condition an action clears: the render-time prune records nothing.
  {
    const { context, page } = await open(browser, US);
    await page.evaluate(() => {
      const base = JSON.parse(JSON.stringify(window.__test_getState()));
      window.__test_replaceState({
        ...base, singlePerson: true, ageA: 62, retireAgeA: 67, lifeExpectancyA: 95, incomeA: 80000, ssMonthlyA: 2500,
        ssBenefitBasisA: 'pia', ssStartAgeA: 62, spending: 30000, taxable: 1500000, dismissedUnusualAssumptions: ['ssStartAgeA'],
      });
      window.__test_syncControls();
      document.getElementById('realBtn').click();
    });
    await flush(page);
    const before = await getState(page);
    const h0 = await hist(page);
    await page.evaluate(() => { document.getElementById('claimingCard').open = true; });
    await page.evaluate(() => { window.__test_flushRender(); window.__test_flushClaimSearch(); });
    await domClick(page, '#claimingApplyBtn');
    await flush(page);
    const applied = await getState(page), h1 = await hist(page);
    await page.click('#undoBtn');
    await flush(page);
    const undone = await getState(page), h2 = await hist(page), off = await disabled(page, 'undoBtn');
    await domClick(page, '#undoBtn');
    await flush(page);
    const h3 = await hist(page);
    ok('US: dismissed warning, then an action that clears it, then Undo twice',
      h0.undo.length === 0 && isDeepStrictEqual(applied.dismissedUnusualAssumptions, []) && applied.ssStartAgeA >= 67
      && isDeepStrictEqual(h1.undo, ['Applied claiming ages'])
      && undone.ssStartAgeA === 62 && isDeepStrictEqual(undone, before) && h2.undo.length === 0 && off
      && isDeepStrictEqual(await getState(page), before) && h3.undo.length === 0 && !h3.undo.includes(OTHER),
      { h0, h1, h2, h3, start: applied.ssStartAgeA, dis: applied.dismissedUnusualAssumptions });
    await context.close();
  }

  // Reset, then undo from the menu: the dollar view and the log scale come back.
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    const before = await getState(page);
    await domClick(page, '#nominalBtn');
    await page.evaluate(() => {
      const t = document.getElementById('logScaleToggle');
      t.checked = true;
      t.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush(page);
    await page.click('#resetBtn');
    await flush(page);
    const reset = await getState(page);
    await openMenu(page);
    await page.locator('#undoList button', { hasText: 'Started over with a blank plan' }).click();
    await flush(page);
    ok('US: Reset, then undo from the menu, view restored', reset.ageA !== before.ageA && isDeepStrictEqual(await getState(page), before)
      && (await page.evaluate(() => document.getElementById('nominalBtn').classList.contains('active')))
      && (await page.evaluate(() => document.getElementById('logScaleToggle').checked)));
    await context.close();
  }

  // Load a saved scenario, undo from the menu.
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    await page.evaluate(() => {
      document.getElementById('scenarioName').value = 'Undo check';
      document.getElementById('saveScenarioBtn').click();
    });
    await typeInto(page, 'returnRate', 3.3);
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('[data-load]')].pop();
      b.click();
    });
    await flush(page);
    const loaded = await getState(page);
    await openMenu(page);
    await page.locator('#undoList button', { hasText: 'Loaded "Undo check"' }).click();
    await flush(page);
    ok('US: load a scenario, undo from the menu', loaded.returnRate !== 3.3 && (await getState(page)).returnRate === 3.3
      && (await page.inputValue('#returnRate')) === '3.3', [loaded.returnRate, (await getState(page)).returnRate]);
    await context.close();
  }

  // The keyboard.
  {
    const { context, page } = await open(browser, US);
    await action(page, 'ssTrusteesCutBtn');
    await blur(page);
    await page.keyboard.press('Control+z');
    await flush(page);
    const undone = await getState(page), h1 = await hist(page);
    await action(page, 'ssTrusteesCutBtn'); // a new action clears the redo list
    await page.evaluate(() => {
      const d = document.getElementById('returnRate').closest('details');
      if (d) d.open = true;
    });
    await page.focus('#returnRate');
    await page.keyboard.press('Control+z');
    await flush(page);
    const h2 = await hist(page);
    ok('US: Ctrl+Z on the page undoes; Ctrl+Z inside #returnRate does not', undone.ssBenefitCutPct === 0
      && isDeepStrictEqual(h1, { undo: [], redo: [CUT] }) && isDeepStrictEqual(h2, { undo: [CUT], redo: [] })
      && (await getState(page)).ssBenefitCutPct > 0, { h1, h2 });

    // A slider keeps the focus after a drag: it does not block the shortcut.
    await page.evaluate(() => {
      const d = document.getElementById('retireAgeA').closest('details');
      if (d) d.open = true;
    });
    const slider = page.locator('#retireAgeA');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => document.getElementById('retireAgeA').dispatchEvent(new Event('change', { bubbles: true })));
    await flush(page);
    const moved = await getState(page);
    const h3 = await hist(page);
    await page.keyboard.press('Control+z');
    await flush(page);
    const back = await getState(page), h4 = await hist(page);
    ok('US: Ctrl+Z after a slider drag undoes', isDeepStrictEqual(h3.undo, [RETIRE(moved.retireAgeA - 1, moved.retireAgeA), CUT]) && back.retireAgeA === moved.retireAgeA - 1
      && isDeepStrictEqual(h4, { undo: [CUT], redo: [RETIRE(moved.retireAgeA - 1, moved.retireAgeA)] }), { h3, h4, a: moved.retireAgeA, b: back.retireAgeA });

    await page.keyboard.press('Control+Shift+z');
    await flush(page);
    ok('US: Ctrl+Shift+Z redoes', (await getState(page)).retireAgeA === moved.retireAgeA
      && isDeepStrictEqual(await hist(page), { undo: [RETIRE(moved.retireAgeA - 1, moved.retireAgeA), CUT], redo: [] }), await hist(page));
    await context.close();
  }

  // Typing after an action is not lost.
  {
    const { context, page } = await open(browser, US);
    const old = (await getState(page)).returnRate;
    await action(page, 'ssTrusteesCutBtn');
    await typeInto(page, 'returnRate', old + 1);
    await page.click('#undoBtn');
    await flush(page);
    const st = await getState(page), h = await hist(page);
    ok('US: typing after an action is not lost', st.returnRate === old && (await page.inputValue('#returnRate')) === String(old) && st.ssBenefitCutPct > 0 && h.undo[0] === CUT && h.redo[0] === RR(old, old + 1), { h, r: st.returnRate });
    await context.close();
  }

  // The toast hides when a newer entry is recorded (its Undo would also undo that entry).
  {
    const { context, page } = await open(browser, US);
    await domClick(page, '[data-dyn-add="extraExpenses"]');
    await flush(page);
    await domClick(page, '#extraExpenseFields [data-dyn-remove="0"]');
    await flush(page);
    const shown = await page.evaluate(() => document.getElementById('undoToast').hidden === false);
    const old = (await getState(page)).returnRate;
    await typeInto(page, 'returnRate', old + 1);
    const hidden = await page.evaluate(() => document.getElementById('undoToast').hidden);
    ok('US: the toast hides when typing records a newer entry', shown && hidden && (await hist(page)).undo[0] === RR(old, old + 1), [shown, hidden, await hist(page)]);
    await context.close();
  }

  // The menu row undoes its own entry after typing.
  {
    const { context, page } = await open(browser, US);
    const before = await getState(page);
    await action(page, 'ssTrusteesCutBtn');
    await typeInto(page, 'returnRate', before.returnRate + 1);
    await openMenu(page);
    const labels = await undoRows(page);
    await page.locator('#undoList button', { hasText: CUT }).click();
    await flush(page);
    ok('US: the menu row undoes its own entry after typing', isDeepStrictEqual(labels, [RR(before.returnRate, before.returnRate + 1), CUT]) && isDeepStrictEqual(await getState(page), before), labels);
    await context.close();
  }

  // Typing on a fresh page enables Undo; Ctrl+Z and Ctrl+Y.
  {
    const { context, page } = await open(browser, US);
    const old = (await getState(page)).returnRate;
    await typeInto(page, 'returnRate', old + 1);
    const on = !(await disabled(page, 'undoBtn')) && (await page.getAttribute('#undoBtn', 'title')) === 'Undo: ' + RR(old, old + 1);
    await blur(page);
    await page.keyboard.press('Control+z');
    await flush(page);
    const undone = (await getState(page)).returnRate, field = await page.inputValue('#returnRate');
    await page.keyboard.press('Control+y');
    await flush(page);
    ok('US: typing on a fresh page enables Undo', on && undone === old && field === String(old) && (await getState(page)).returnRate === old + 1,
      [on, undone, field, old]);
    await context.close();
  }

  // A write outside applyEdit is absorbed as "Other changes".
  {
    const { context, page } = await open(browser, US, { outsideWrites: true });
    await writeOutside(page);
    const h = await hist(page);
    ok('US: a write outside applyEdit is recorded as Other changes', isDeepStrictEqual(h.undo, [OTHER]), h);
    await context.close();
  }

  // Adding a row is one entry.
  {
    const { context, page } = await open(browser, US);
    const n = (await getState(page)).extraExpenses.length;
    await openAround(page, '[data-dyn-add="extraExpenses"]');
    const i = await addRow(page, 'extraExpenses');
    const h = await hist(page);
    await clickUndo(page);
    await flush(page);
    ok('US: adding a row is one entry', i === n && h.undo[0] === `Added expense ${n + 1}` && h.undo.length === 1
      && (await getState(page)).extraExpenses.length === n && (await rowCount(page, 'extraExpenseFields')) === n, h);
    await context.close();
  }

  // A typed row box is one entry.
  await typedRowCase(browser, US);

  // A row name: Undo is enabled at the change, with no render.
  {
    const { context, page } = await open(browser, US, { seed: { extraExpenses: [{ name: '', amount: 1000, startAge: 65, endAge: 75, followGrowth: true, growth: 3 }] } });
    const box = rowBox('extraExpenseFields', 0, 'name');
    await openAround(page, box);
    const label = await boxLabel(page, box);
    const h0 = await hist(page);
    await page.fill(box, 'Consulting');
    await page.press(box, 'Tab');
    const on = !(await disabled(page, 'undoBtn')), title = await page.getAttribute('#undoBtn', 'title');
    await clickUndo(page);
    await flush(page);
    const head = String(await page.evaluate(() => document.querySelector('#extraExpenseFields [data-dyn-title="0"]')?.textContent));
    ok('US: a row name enables Undo with no render', h0.undo.length === 0 && on && title === `Undo: Expense 1, ${label}: (none) → Consulting`
      && (await boxValue(page, box)) === '' && (await getState(page)).extraExpenses[0].name === '' && !head.includes('Consulting'), { on, title, head });
    await context.close();
  }

  // A row box typed back to its old value records nothing.
  {
    const { context, page } = await open(browser, US, { outsideWrites: true });
    const i = await addRow(page, 'extraExpenses');
    const ADD = `Added expense ${i + 1}`;
    const box = rowBox('extraExpenseFields', i, 'amount');
    await openAround(page, box);
    await page.focus(box);
    await page.fill(box, '5000');
    await page.fill(box, '0');
    await page.evaluate((s) => document.querySelector(s).blur(), box);
    await flush(page);
    const h0 = await hist(page);
    await writeOutside(page);
    const h1 = await hist(page);
    ok('US: a row box typed back records nothing', isDeepStrictEqual(h0.undo, [ADD]) && isDeepStrictEqual(h1.undo, [OTHER, ADD]), [h0, h1]);
    await context.close();
  }

  // Typing in a row, then removing it: two entries.
  {
    const { context, page } = await open(browser, US);
    const i = await addRow(page, 'extraExpenses');
    const ADD = `Added expense ${i + 1}`;
    const box = rowBox('extraExpenseFields', i, 'amount');
    await openAround(page, box);
    const label = await boxLabel(page, box);
    await page.fill(box, '3000');
    await page.click(`#extraExpenseFields [data-dyn-remove="${i}"]`);
    await flush(page);
    const h = await hist(page);
    await clickUndo(page);
    await flush(page);
    const back = await getState(page), backBox = String(await boxValue(page, box));
    await clickUndo(page);
    await flush(page);
    const st = await getState(page);
    ok('US: typing in a row, then removing it, is two entries', isDeepStrictEqual(h.undo, [`Removed expense ${i + 1}`, `Expense ${i + 1}, ${label}: $0 → $3,000`, ADD])
      && back.extraExpenses.length === i + 1 && back.extraExpenses[i].amount === 3000 && backBox.replace(/[^0-9]/g, '') === '3000'
      && st.extraExpenses[i].amount === 0, { h, backBox });
    await context.close();
  }

  // A row select and a row checkbox: one entry each.
  {
    const { context, page } = await open(browser, US, { seed: { ...SEED, singlePerson: false } });
    const i = await addRow(page, 'incomeSources');
    const kind = rowBox('incomeSourceFields', i, 'kind'), owner = rowBox('incomeSourceFields', i, 'owner'), contrib = rowBox('incomeSourceFields', i, 'contribute');
    await openAround(page, kind);
    await pick(page, kind, 'wages');
    await flush(page);
    const [a, b] = [await optText(page, owner, 'A'), await optText(page, owner, 'B')];
    await pick(page, owner, 'B');
    await flush(page);
    await pick(page, contrib, true);
    await flush(page);
    const h = await hist(page), st = await getState(page);
    ok('US: a row select and a row checkbox are one entry each', h.undo.length === 4 && h.undo[3] === `Added income stream ${i + 1}`
      && h.undo[2].startsWith(`Income stream ${i + 1}, `) && h.undo[1].endsWith(`: ${a} → ${b}`) && h.undo[0].endsWith(': off → on')
      && st.incomeSources[i].kind === 'wages' && st.incomeSources[i].owner === 'B' && st.incomeSources[i].contribute === true, h);
    await context.close();
  }

  // Ctrl+Z on a focused row checkbox undoes and redraws it.
  {
    const { context, page } = await open(browser, US, { seed: { ...SEED, singlePerson: false } });
    const i = await addRow(page, 'incomeSources');
    const kind = rowBox('incomeSourceFields', i, 'kind'), contrib = rowBox('incomeSourceFields', i, 'contribute');
    await openAround(page, kind);
    await pick(page, kind, 'wages');
    await flush(page);
    await page.focus(contrib);
    await page.check(contrib);
    await flush(page);
    const on = (await getState(page)).incomeSources[i].contribute;
    await page.keyboard.press('Control+z');
    await flush(page);
    const focusId = await page.evaluate(() => document.activeElement && document.activeElement.id);
    ok('US: Ctrl+Z on a focused row checkbox redraws it', on === true && (await getState(page)).incomeSources[i]?.contribute === false
      && (await page.evaluate((s) => document.querySelector(s)?.checked, contrib)) === false
      && focusId === (await page.evaluate((s) => document.querySelector(s)?.id, contrib)) && focusId !== '', await hist(page));
    await context.close();
  }

  // Retyping a linked loan is one entry; undo restores the asset's link.
  {
    const { context, page } = await open(browser, US, { seed: {
      ...SEED,
      loans: [{ name: 'Car', principal: 20000, balance: 15000, rate: 5, term: 5, type: 'amortized' }],
      otherAssets: [{ name: 'Van', type: 'vehicle', owned: true, price: 20000, loan: 0 }],
    } });
    const linked = (await getState(page)).otherAssets[0].loan;
    const type = rowBox('loanFields', 0, 'type');
    await openAround(page, type);
    await pick(page, type, 'revolving');
    await flush(page);
    const h = await hist(page), st = await getState(page);
    await clickUndo(page);
    await flush(page);
    const back = await getState(page);
    ok('US: retyping a linked loan is one entry; undo restores the link', linked === 0 && h.undo.length === 1 && h.undo[0].startsWith('Loan 1 · Car, ')
      && st.otherAssets[0].loan === -1 && back.loans[0].type === 'amortized' && back.otherAssets[0].loan === 0, { linked, h, link: st.otherAssets[0].loan });
    await context.close();
  }

  // A typed field is one entry with old -> new.
  {
    const { context, page } = await open(browser, US, { seed: { spending: 60000 } });
    const rowsBefore = await rows(page);
    await typeInto(page, 'spending', 72000);
    const h = await hist(page);
    await page.click('#undoBtn');
    await flush(page);
    ok('US: a typed field is one entry with old → new', isDeepStrictEqual(h.undo, ['Annual household spending: $60,000 → $72,000'])
      && (await getState(page)).spending === 60000 && (await page.inputValue('#spending')) === '$60,000' && (await rows(page)) === rowsBefore, h);
    await context.close();
  }

  // A slider drag is one entry.
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    await page.evaluate(() => {
      const el = document.getElementById('retireAgeA');
      for (const v of [56, 57, 58]) {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush(page);
    const h = await hist(page);
    await page.click('#undoBtn');
    await flush(page);
    ok('US: a slider drag is one entry', isDeepStrictEqual(h.undo, ['Partner A retirement age: Age 55 → Age 58'])
      && (await getState(page)).retireAgeA === 55, h);
    await context.close();
  }

  // Typed back to the old value records nothing (the blur closes the entry).
  {
    const { context, page } = await open(browser, US, { seed: { spending: 60000 }, outsideWrites: true });
    await page.evaluate(() => {
      const d = document.getElementById('spending').closest('details');
      if (d) d.open = true;
    });
    await page.focus('#spending');
    await page.fill('#spending', '61000');
    await page.fill('#spending', '60000');
    await page.evaluate(() => document.getElementById('spending').blur());
    await flush(page);
    const h0 = await hist(page);
    await writeOutside(page);
    const h1 = await hist(page);
    ok('US: typed back to the old value records nothing', isDeepStrictEqual(h0.undo, []) && isDeepStrictEqual(h1.undo, [OTHER]), [h0, h1]);
    await context.close();
  }

  // A clamped edit is one entry; undo restores both fields.
  {
    const { context, page } = await open(browser, US, { seed: { ageA: 50, retireAgeA: 55 } });
    await typeInto(page, 'ageA', 60);
    const h = await hist(page), st = await getState(page);
    await page.click('#undoBtn');
    await flush(page);
    const back = await getState(page);
    ok('US: a clamped edit is one entry; undo restores both fields', isDeepStrictEqual(h.undo, ['Partner A starting age: 50 → 60'])
      && st.retireAgeA === 60 && back.ageA === 50 && back.retireAgeA === 55, [h, st.retireAgeA, back.ageA, back.retireAgeA]);
    await context.close();
  }

  // A field edit whose own value ends where it began is labelled by name alone; undo restores what the clamp raised.
  {
    const { context, page } = await open(browser, US, { seed: { ageA: 50, retireAgeA: 55 } });
    await page.evaluate(() => {
      const el = document.getElementById('ageA');
      const d = el.closest('details');
      if (d) d.open = true;
      for (const v of [60, 50]) {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush(page);
    const h = await hist(page), st = await getState(page);
    await page.click('#undoBtn');
    await flush(page);
    const back = await getState(page);
    ok('US: a field edit that ends at its old value is labelled by name alone', isDeepStrictEqual(h.undo, ['Partner A starting age'])
      && st.ageA === 50 && st.retireAgeA === 60 && back.ageA === 50 && back.retireAgeA === 55, [h, st.retireAgeA, back.retireAgeA]);
    await context.close();
  }

  // An edit that prunes a dismissal is undone with it.
  {
    const { context, page } = await open(browser, US, { seed: { returnRate: 15, dismissedUnusualAssumptions: ['returnRate'] } });
    await typeInto(page, 'returnRate', 7);
    const st = await getState(page), h = await hist(page);
    await page.click('#undoBtn');
    await flush(page);
    const back = await getState(page);
    ok('US: undoing a typed field restores a dismissal the edit pruned', isDeepStrictEqual(st.dismissedUnusualAssumptions, [])
      && isDeepStrictEqual(h.undo, [RR(15, 7)]) && back.returnRate === 15
      && isDeepStrictEqual(back.dismissedUnusualAssumptions, ['returnRate']), [st.dismissedUnusualAssumptions, h, back.returnRate, back.dismissedUnusualAssumptions]);
    await context.close();
  }

  // A checkbox is one entry.
  {
    const { context, page } = await open(browser, US);
    const before = (await getState(page)).ltcEnabled;
    await domClick(page, '#ltcEnabled');
    await flush(page);
    const h = await hist(page);
    await page.click('#undoBtn');
    await flush(page);
    const word = (b) => (b ? 'on' : 'off');
    ok('US: a checkbox is one entry', isDeepStrictEqual(h.undo, [`Model long-term care costs: ${word(before)} → ${word(!before)}`])
      && (await getState(page)).ltcEnabled === before && before === false, [h, before]);
    await context.close();
  }

  // Double-click Undo on one entry.
  {
    const { context, page } = await open(browser, US);
    const before = await getState(page);
    await action(page, 'ssTrusteesCutBtn');
    await page.dblclick('#undoBtn');
    await flush(page);
    ok('US: double-click Undo on one entry', isDeepStrictEqual(await getState(page), before) && (await disabled(page, 'undoBtn')) && (await disabled(page, 'undoMenuBtn')) === false);
    await context.close();
  }

  // The preview modes.
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    await action(page, 'ssTrusteesCutBtn');
    await page.evaluate((age) => window.__test_runMarketScenario({ kind: 'crash', crashes: [{ age, drop: 40, fallYears: 2, recoverPct: 50, recoverYears: 3, inflation: 9, bondReturn: 2 }] }), SEED.ageA + 3);
    await flush(page);
    const offOn = (await disabled(page, 'undoBtn')) && (await disabled(page, 'undoMenuBtn'));
    await domClick(page, '#marketScenarioRevertBtn');
    await flush(page);
    ok('US: market scenario: history stashed and restored', offOn && isDeepStrictEqual(await hist(page), { undo: [CUT], redo: [] })
      && !(await disabled(page, 'undoBtn')), await hist(page));

    await page.evaluate((m) => window.__test_tryMove(m), { label: 'retire 2 years later', patch: { retireAgeA: SEED.retireAgeA + 2, retireAgeB: SEED.retireAgeB + 2 } });
    await flush(page);
    await page.evaluate(() => window.__test_keepMove());
    await flush(page);
    ok('US: move preview: Keep adds one entry', isDeepStrictEqual((await hist(page)).undo, ['Kept: retire 2 years later', CUT]), await hist(page));
    await context.close();
  }

  // The button groups: one entry each, labelled with the buttons' own text.
  {
    const { context, page } = await open(browser, US, { seed: { tenure: 'own' } });
    await domClick(page, '#ownBtn');
    await flush(page);
    const none = await hist(page);
    await domClick(page, '#rentBtn');
    await flush(page);
    const h = await hist(page);
    await page.click('#undoBtn');
    await flush(page);
    ok('US: a button group is one entry', h.undo[0] === 'Housing: Own → Rent' && h.undo.length === none.undo.length + 1
      && (await getState(page)).tenure === 'own' && /active/.test(await page.getAttribute('#ownBtn', 'class')), h);
    ok('US: re-clicking the active button records nothing', none.undo.length === 0 && none.redo.length === 0, none);
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { tenure: 'rentThenBuy' } });
    await domClick(page, '#buyCashBtn');
    await flush(page);
    ok('US: home purchase, a boolean key', (await hist(page)).undo[0] === 'Home purchase: Mortgage → Cash', await hist(page));
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    await domClick(page, '#k401RothBtnA');
    await flush(page);
    ok('US: a per-partner type button', (await hist(page)).undo[0] === 'Partner A 401(k): Traditional → Roth', await hist(page));
    await context.close();
  }

  // The setup wizard: one entry per run, every way out.
  for (const way of ['close', 'x', 'escape', 'overlay']) {
    const { context, page } = await open(browser, US, { seed: SEED });
    const before = await getState(page);
    const n0 = (await hist(page)).undo.length;
    await domClick(page, '#wizardBtn');
    if (way === 'close') await domClick(page, '#wizardNextBtn');
    await page.evaluate(() => {
      for (const [id, v] of [['wizardRetireAgeA', '57'], ['wizardSpending', '81000']]) {
        const el = document.getElementById(id);
        el.value = v;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    if (way === 'x') {
      await page.evaluate(() => document.getElementById('wizardOneBtn').click());
      await domClick(page, '#wizardNextBtn');
      await domClick(page, '#wizardNextBtn');
      await domClick(page, '#wizardNextBtn');
      await domClick(page, '[data-wizard-goal="convert"]');
    }
    if (way === 'close') {
      await domClick(page, '#wizardNextBtn');
      await domClick(page, '[data-wizard-goal="convert"]');
    }
    if (way === 'close') await domClick(page, '#wizardCloseBtn');
    else if (way === 'x') await domClick(page, '#wizardXBtn');
    else if (way === 'escape') {
      await page.focus('#wizardNextBtn');
      await page.keyboard.press('Escape');
    } else await page.mouse.click(3, 3);
    await flush(page);
    const h = await hist(page);
    const after = await getState(page);
    const clicks = way === 'x' ? after.singlePerson === true && after.guidanceGoals.includes('convert')
      : way === 'close' ? after.guidanceGoals.includes('convert') : true;
    await page.click('#undoBtn');
    await flush(page);
    ok(`US: wizard (${way}): one entry, Undo restores`, h.undo[0] === 'Setup' && h.undo.length === n0 + 1
      && after.spending === 81000 && clicks && isDeepStrictEqual(await getState(page), before), { h, spending: after.spending });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    await domClick(page, '#wizardBtn');
    await page.fill('#wizardSpending', '77000');
    await page.keyboard.press('Escape');
    await flush(page);
    const h = await hist(page);
    ok('US: wizard: Escape from a typed box is one entry', h.undo.length === 1 && h.undo[0] === 'Setup'
      && (await page.inputValue('#spending')).replace(/[^0-9]/g, '') === '77000', h);
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    await domClick(page, '#wizardBtn');
    await domClick(page, '#wizardXBtn');
    await flush(page);
    ok('US: wizard: an empty run records nothing', isDeepStrictEqual(await hist(page), { undo: [], redo: [] }), await hist(page));
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    await domClick(page, '#wizardBtn');
    await page.evaluate(() => {
      const el = document.getElementById('wizardSpending');
      el.value = '66000';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await domClick(page, '#wizardXBtn');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await typeInto(page, 'spending', 70000);
    const h = await hist(page);
    ok('US: wizard: Escape with the wizard closed ends nothing', h.undo.length === 2 && h.undo[1] === 'Setup' && h.undo[0] !== 'Setup', h);
    await context.close();
  }

  // The Undo control: focus return, roles, shortcut guards.
  {
    const { context, page } = await open(browser, US);
    await action(page, 'ssTrusteesCutBtn');
    await action(page, 'fedRateChangeBtn');
    await openMenu(page);
    await page.focus('#undoList li:nth-child(1) button');
    await page.keyboard.press('Enter');
    await flush(page);
    const afterEnter = await page.evaluate(() => document.activeElement.id);
    await openMenu(page);
    await page.focus('#undoList li:nth-child(1) button');
    await page.keyboard.press('Escape');
    const afterEsc = await page.evaluate(() => ({ id: document.activeElement.id, hidden: document.getElementById('undoPanel').hidden }));
    await openMenu(page);
    await page.mouse.click(5, 600);
    const afterOutside = await page.evaluate(() => document.activeElement.id);
    ok('menu: focus returns to the menu button', afterEnter === 'undoMenuBtn' && afterEsc.id === 'undoMenuBtn' && afterEsc.hidden
      && afterOutside !== 'undoMenuBtn', { afterEnter, afterEsc, afterOutside });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US);
    await action(page, 'ssTrusteesCutBtn');
    await action(page, 'fedRateChangeBtn');
    await page.click('#undoBtn');
    await flush(page);
    await openMenu(page);
    const r = await page.evaluate(() => ({
      ols: [...document.querySelectorAll('#undoPanel ol')].map((o) => o.getAttribute('role')),
      lis: [...document.querySelectorAll('#undoPanel li')].map((l) => l.getAttribute('role')),
      group: [document.getElementById('redoSection').getAttribute('role'), document.getElementById('redoSection').getAttribute('aria-label')],
      sep: document.querySelector('.undo-sep').getAttribute('aria-hidden'),
    }));
    ok('menu: roles', r.ols.length === 2 && r.ols.every((x) => x === 'none') && r.lis.length === 2 && r.lis.every((x) => x === 'none')
      && isDeepStrictEqual(r.group, ['group', 'Redo']) && r.sep === 'true', r);
    await context.close();
  }
  {
    const { context, page } = await open(browser, US);
    await action(page, 'ssTrusteesCutBtn');
    const st0 = await getState(page), h0 = await hist(page);
    await domClick(page, '#wizardBtn');
    await page.focus('#wizardNextBtn');
    await page.keyboard.press('Control+z');
    await flush(page);
    ok('shortcuts: wizard open blocks Ctrl+Z', isDeepStrictEqual(await hist(page), h0) && isDeepStrictEqual(await getState(page), st0), await hist(page));
    await context.close();
  }
  {
    const { context, page } = await open(browser, US);
    await action(page, 'ssTrusteesCutBtn');
    const st0 = await getState(page), h0 = await hist(page);
    await page.evaluate(() => {
      const d = document.getElementById('sankeyCard');
      d.open = true;
      d.dispatchEvent(new Event('toggle'));
    });
    await page.locator('#sankeySvg rect[data-col]').first().waitFor({ state: 'attached', timeout: 5000 });
    await domClick(page, '#sankeyExpandBtn');
    await page.waitForFunction(() => !document.getElementById('sankeyOverlay').hidden);
    await page.keyboard.press('Control+z');
    await flush(page);
    ok('shortcuts: the cash-flow dialog blocks Ctrl+Z', isDeepStrictEqual(await hist(page), h0) && isDeepStrictEqual(await getState(page), st0), await hist(page));
    await context.close();
  }
  {
    const { context, page } = await open(browser, US);
    await action(page, 'ssTrusteesCutBtn');
    const st0 = await getState(page), h0 = await hist(page);
    await page.evaluate(() => {
      const mk = (extra) => new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true, ...extra });
      const stop = (e) => e.preventDefault();
      document.addEventListener('keydown', stop, true);
      document.body.dispatchEvent(mk({}));
      document.removeEventListener('keydown', stop, true);
      document.body.dispatchEvent(mk({ isComposing: true }));
    });
    await flush(page);
    ok('shortcuts: a handled or composing key is ignored', isDeepStrictEqual(await hist(page), h0) && isDeepStrictEqual(await getState(page), st0), await hist(page));
    await context.close();
  }
  {
    const { context, page } = await open(browser, US);
    await action(page, 'ssTrusteesCutBtn');
    const shown = await page.evaluate(() => document.getElementById('undoToast').hidden === false);
    await domClick(page, '#wizardBtn');
    const st0 = await getState(page), h0 = await hist(page);
    await domClick(page, '#undoToastBtn');
    await flush(page);
    const same = isDeepStrictEqual(await hist(page), h0) && isDeepStrictEqual(await getState(page), st0);
    const hidden = await page.evaluate(() => document.getElementById('undoToast').hidden === true);
    await domClick(page, '#wizardXBtn');
    ok('toast: hidden and ignored while the wizard is open', shown && hidden && same, { shown, hidden, h: await hist(page) });
    await context.close();
  }

  // Keyboard: Tab past the wizard to the topbar Undo, redo and menu: nothing happens until the wizard closes.
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    await domClick(page, '#wizardBtn');
    await page.evaluate(() => {
      const el = document.getElementById('wizardSpending');
      el.value = '66000';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush(page);
    const st0 = await getState(page), h0 = await hist(page);
    await domClick(page, '#undoBtn');
    await domClick(page, '#undoMenuBtn');
    await flush(page);
    const panelHidden = await page.evaluate(() => document.getElementById('undoPanel').hidden);
    const same = isDeepStrictEqual(await hist(page), h0) && isDeepStrictEqual(await getState(page), st0);
    await domClick(page, '#wizardXBtn');
    await flush(page);
    const h = await hist(page);
    ok('wizard open: the topbar Undo and menu do nothing, then one Setup wizard entry', same && panelHidden && st0.spending === 66000
      && isDeepStrictEqual(h.undo, ['Setup']), { h0, h });
    await context.close();
  }

  // After a reload: the history is empty, the plan is kept.
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    await typeInto(page, 'returnRate', 4.4);
    const on = !(await disabled(page, 'undoBtn'));
    await page.evaluate(() => dispatchEvent(new Event('pagehide')));
    await page.reload();
    await ready(page);
    ok('US: after reload: control disabled, plan kept', on && (await disabled(page, 'undoBtn')) && (await page.inputValue('#returnRate')) === '4.4');
    await context.close();
  }

  // The MCP tool: one labelled entry per call.
  {
    const { context, page } = await open(browser, US, { seed: { ...SEED, spending: 60000 }, mcp: true });
    const name = await boxLabel(page, '#spending');
    await mcp(page, { spending: 72000 });
    const h = await hist(page);
    await clickUndo(page);
    await flush(page);
    ok('US: an MCP call is one entry', isDeepStrictEqual(h.undo, [`Assistant changed: ${name}: $60,000 → $72,000`])
      && (await getState(page)).spending === 60000 && (await page.inputValue('#spending')) === '$60,000', { h, name });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: SEED, mcp: true });
    const input = { spending: 72000, returnRate: 6, retireAgeA: 58 };
    const st = await getState(page);
    const differs = st.spending !== 72000 && st.returnRate !== 6 && st.retireAgeA !== 58 && st.ageA <= 58;
    const keys = await page.evaluate((ks) => window.__test_FIELDS.filter((f) => (f.type === 'number' || f.mcp) && ks.includes(f.key)).map((f) => f.key), Object.keys(input));
    const nm = [];
    for (const k of keys) nm.push(await boxLabel(page, '#' + k));
    await mcp(page, input);
    const h = await hist(page);
    ok('US: an MCP call with three keys names them', differs && keys.length === 3 && isDeepStrictEqual(h.undo, ['Assistant changed: ' + nm.join(', ')]), { h, nm, keys, differs });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: SEED, mcp: true });
    const input = { spending: 72000, inflation: 3.1, returnRate: 6, retireAgeA: 58 };
    const st = await getState(page);
    const differs = st.spending !== 72000 && st.inflation !== 3.1 && st.returnRate !== 6 && st.retireAgeA !== 58 && st.ageA <= 58;
    const keys = await page.evaluate((ks) => window.__test_FIELDS.filter((f) => (f.type === 'number' || f.mcp) && ks.includes(f.key)).map((f) => f.key), Object.keys(input));
    const nm = [];
    for (const k of keys) nm.push(await boxLabel(page, '#' + k));
    await mcp(page, input);
    const h = await hist(page);
    ok('US: an MCP call with four keys says "and 1 more"', differs && keys.length === 4
      && isDeepStrictEqual(h.undo, ['Assistant changed: ' + nm.slice(0, 3).join(', ') + ' and 1 more']), { h, nm, keys, differs });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: SEED, mcp: true });
    const name = await boxLabel(page, '#ageA');
    await mcp(page, { ageA: 60 });
    const h = await hist(page), st = await getState(page);
    await clickUndo(page);
    await flush(page);
    const back = await getState(page);
    ok('US: an MCP clamp joins its entry', isDeepStrictEqual(h.undo, [`Assistant changed: ${name}: 50 → 60`]) && st.retireAgeA === 60
      && back.ageA === 50 && back.retireAgeA === 55 && isDeepStrictEqual((await hist(page)).undo, []), { h, st, back });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { ...SEED, spending: 60000, returnRate: 5 }, mcp: true });
    const spendName = await boxLabel(page, '#spending'), rrName = await boxLabel(page, '#returnRate');
    await openAround(page, '#spending');
    await page.fill('#spending', '61000');
    await mcp(page, { returnRate: 6 });
    const h = await hist(page);
    await clickUndo(page);
    await flush(page);
    const st = await getState(page);
    ok('US: an MCP call while typing is its own entry', isDeepStrictEqual(h.undo, [`Assistant changed: ${rrName}: 5 → 6`, `${spendName}: $60,000 → $61,000`])
      && st.returnRate === 5 && st.spending === 61000, { h, st, rrName, spendName });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { ...SEED, spending: 60000 }, mcp: true });
    await mcp(page, { spending: 'x' });
    await mcp(page, { spending: 60000 });
    ok('US: an MCP call that changes nothing records nothing', isDeepStrictEqual((await hist(page)).undo, []) && (await disabled(page, 'undoBtn')), await hist(page));
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: SEED, mcp: true });
    const from = await optText(page, '#planStartMonth', ''), to = await optText(page, '#planStartMonth', '4');
    await mcp(page, { planStartMonth: 4 });
    const h = await hist(page);
    await clickUndo(page);
    await flush(page);
    ok('US: an MCP plan start key is in the label', isDeepStrictEqual(h.undo, [`Assistant changed: Plan start month: ${from} → ${to}`])
      && !('planStartMonth' in (await getState(page))), { h, from, to });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { ...SEED, spending: 60000, returnRate: 5 } });
    const name = await boxLabel(page, '#spending');
    await openAround(page, '#spending');
    await page.fill('#spending', '61000');
    await page.evaluate(() => window.__test_editState((s) => { s.returnRate = 6; }));
    await page.press('#spending', 'Tab');
    await flush(page);
    const h = await hist(page), st = await getState(page);
    await clickUndo(page);
    await flush(page);
    const back = await getState(page);
    ok('US: __test_editState inside an open entry joins it', isDeepStrictEqual(h.undo, [`${name}: $60,000 → $61,000`])
      && st.returnRate === 6 && back.spending === 60000 && back.returnRate === 5, { h, st, back });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { ...SEED, spending: 60000 }, mcp: true });
    const name = await boxLabel(page, '#spending');
    await openAround(page, '#spending');
    await page.fill('#spending', '61000');
    await mcp(page, { spending: 'x' });
    await page.press('#spending', 'Tab');
    await flush(page);
    const h = await hist(page);
    ok('US: an MCP call with nothing accepted leaves a typed entry open', isDeepStrictEqual(h.undo, [`${name}: $60,000 → $61,000`]), h);
    await context.close();
  }
}

// The hand-wired inputs (PR 3 task 2): plan start, survivor start selects, the withdrawal-rate boxes, the start-year rules.
async function handWired(browser) {
  {
    const { context, page } = await open(browser, US);
    await pick(page, '#planStartMonth', '3');
    await flush(page);
    const h = await hist(page);
    await clickUndo(page);
    await flush(page);
    ok('US: the plan start month is one entry', isDeepStrictEqual(h.undo, ['Plan start month: Not set / January (full year) → March'])
      && (await getState(page)).planStartMonth === undefined, h);
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { planStartMonth: 4 } });
    await openAround(page, '#preStartIncomeA');
    const name = await boxLabel(page, '#preStartIncomeA');
    await typeInto(page, 'preStartIncomeA', 30000);
    const h = await hist(page);
    await clickUndo(page);
    await flush(page);
    ok('US: a before-start income box is one entry', isDeepStrictEqual(h.undo, [`${name}: $0 → $30,000`])
      && (await getState(page)).preStartIncomeA === undefined, { h, name });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { planStartMonth: 4, preStartIncomeA: 30000, pensionWithheldA: false } });
    await pick(page, '#planStartMonth', '');
    await flush(page);
    const h = await hist(page), s1 = await getState(page);
    await clickUndo(page);
    await flush(page);
    const s2 = await getState(page);
    ok('US: clearing the plan start month is one entry; undo restores the pruned keys', isDeepStrictEqual(h.undo, ['Plan start month: April → Not set / January (full year)']) && s1.planStartMonth === undefined
      && s1.preStartIncomeA === undefined && s1.pensionWithheldA === undefined
      && s2.planStartMonth === 4 && s2.preStartIncomeA === 30000 && s2.pensionWithheldA === false, { h, s1, s2 });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { planStartMonth: 4 } });
    await pick(page, '#pensionWithheldA', false);
    await flush(page);
    const h = await hist(page);
    const ids = ['preStartWithheldA', 'preStartWithheldB', 'ssWithheldA', 'ssWithheldB', 'pensionWithheldB'], got = [h.undo[0]];
    for (const id of ids) {
      await pick(page, '#' + id, id.startsWith('ss'));
      await flush(page);
      got.push((await hist(page)).undo[0]);
    }
    const e = got[0], names = got.map((t) => t.replace(/: (on|off) → (on|off)$/, ''));
    ok('US: a withheld box has its own name', h.undo.length === 1 && e.endsWith(': on → off') && e.includes('pension')
      && new Set(names).size === names.length && got.every((t) => t !== OTHER), { h, got });
    await context.close();
  }
  for (const [flag, seed] of [['ssSurvivorStartAge', { singlePerson: true, ssWidowed: true, ageA: 55 }], ['ssSurvivorCoupleStartAge', { ageA: 55, ageB: 53 }]]) {
    const { context, page } = await open(browser, US, { seed });
    await openAround(page, '#' + flag);
    await pick(page, '#' + flag, '62');
    await flush(page);
    const h = await hist(page), txt = await optText(page, '#' + flag, '62');
    await clickUndo(page);
    await flush(page);
    ok(`US: ${flag} is one entry`, h.undo.length === 1 && h.undo[0].endsWith(' → ' + txt) && h.undo[0] !== OTHER && (await getState(page))[flag] === null, { h, txt });
    await context.close();
  }
  {
    const { context, page } = await open(browser, US);
    await page.evaluate(() => { document.getElementById('moreResultsCard').open = true; });
    const box = page.locator('.swr-input').first();
    await box.fill('3.5');
    await box.press('Tab');
    await flush(page);
    const h = await hist(page);
    await clickUndo(page);
    await flush(page);
    const vals = await page.evaluate(() => [...document.querySelectorAll('.swr-input')].map((b) => b.value));
    ok('US: the withdrawal-rate box is one entry', isDeepStrictEqual(h.undo, ['Withdrawal rate: 4% → 3.5%'])
      && (await getState(page)).fiWithdrawalRate === 4 && isDeepStrictEqual(vals, ['4', '4']), { h, vals });
    await context.close();
  }
  for (const [pct, year, def, seed] of [['ssBenefitCutPct', 'ssBenefitCutStartYear', 2033, { ssBenefitCutPct: 22, ssBenefitCutStartYear: 2040 }], ['fedRateChangePct', 'fedRateChangeYear', 2030, { fedRateChangePct: 3, fedRateChangeYear: 2040 }]]) {
    const { context, page } = await open(browser, US, { seed });
    await openAround(page, '#' + year);
    const yname = await boxLabel(page, '#' + year);
    await page.evaluate((id) => {
      const el = document.getElementById(id);
      el.value = '';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, year);
    await flush(page);
    const h = await hist(page), s = await getState(page);
    ok(`US: ${year} committed without typing is one entry`, h.undo.length === 1 && h.undo[0] === `${yname}: 2040 → ${def}` && s[year] === def && s[pct] === seed[pct], { h, yname, y: s[year] });
    await context.close();
  }
}

async function handWiredCanada(browser) {
  {
    const { context, page } = await open(browser, CA, { seed: { planStartMonth: 4 } });
    const ids = ['preStartWithheldA', 'preStartWithheldB', 'cppOasWithheldA', 'cppOasWithheldB', 'pensionWithheldA', 'pensionWithheldB'], got = [];
    for (const id of ids) {
      await pick(page, '#' + id, id.startsWith('cppOas'));
      await flush(page);
      got.push((await hist(page)).undo[0]);
    }
    const names = got.map((t) => t.replace(/: (on|off) → (on|off)$/, ''));
    ok('Canada: the withheld boxes have their own names', new Set(names).size === names.length && got.every((t) => t !== OTHER && /→ (on|off)$/.test(t)), { got });
    await context.close();
  }
  {
    const { context, page } = await open(browser, CA);
    await pick(page, '#planStartMonth', '3');
    await flush(page);
    const h = await hist(page);
    await clickUndo(page);
    await flush(page);
    ok('Canada: the plan start month is one entry', isDeepStrictEqual(h.undo, ['Plan start month: Not set / January (full year) → March'])
      && (await getState(page)).planStartMonth === undefined, h);
    await context.close();
  }
  {
    const { context, page } = await open(browser, CA, { seed: { planStartMonth: 4 } });
    await openAround(page, '#preStartIncomeA');
    const name = await boxLabel(page, '#preStartIncomeA');
    await typeInto(page, 'preStartIncomeA', 30000);
    const h = await hist(page);
    await clickUndo(page);
    await flush(page);
    ok('Canada: a before-start income box is one entry', isDeepStrictEqual(h.undo, [`${name}: $0 → $30,000`])
      && (await getState(page)).preStartIncomeA === undefined, { h, name });
    await context.close();
  }
}

async function canada(browser) {
  await typedRowCase(browser, CA);
  {
    const { context, page } = await open(browser, CA, { seed: { spending: 60000 } });
    await typeInto(page, 'spending', 72000);
    const h = await hist(page);
    await page.click('#undoBtn');
    await flush(page);
    ok('Canada: a typed field is one entry', isDeepStrictEqual(h.undo, ['Annual household spending: $60,000 → $72,000'])
      && (await getState(page)).spending === 60000 && (await page.inputValue('#spending')) === '$60,000', h);
    await context.close();
  }
  {
    const { context, page } = await open(browser, CA, { seed: { pensionCoverage: 'none' } });
    await domClick(page, '#pensionABtn');
    await flush(page);
    const h = await hist(page);
    await page.click('#undoBtn');
    await flush(page);
    ok('Canada: the pension buttons', isDeepStrictEqual(h.undo, ['Pension coverage: None → A only']) && (await getState(page)).pensionCoverage === 'none'
      && (await page.getAttribute('#pensionNoneBtn', 'aria-checked')) === 'true', h);
    await context.close();
  }
  {
    const { context, page } = await open(browser, CA, { seed: { ageA: 50, retireAgeA: 55, lifeExpectancyA: 60 } });
    await typeInto(page, 'ageA', 62);
    const h = await hist(page), st = await getState(page);
    await page.click('#undoBtn');
    await flush(page);
    const back = await getState(page);
    ok('Canada: a clamped edit is one entry', h.undo.length === 1 && st.retireAgeA === 62 && st.lifeExpectancyA === 63
      && back.ageA === 50 && back.retireAgeA === 55 && back.lifeExpectancyA === 60, [h, st.retireAgeA, st.lifeExpectancyA, back]);
    await context.close();
  }
  const { context, page } = await open(browser, CA);
  await domClick(page, '[data-dyn-add="extraExpenses"]');
  await flush(page);
  const added = await getState(page);
  await domClick(page, '#extraExpenseFields [data-dyn-remove="0"]');
  await flush(page);
  const n = (await getState(page)).extraExpenses.length;
  await openMenu(page);
  await page.click('#undoList li:nth-child(1) button');
  await flush(page);
  ok('Canada: remove a list row, undo from the menu', n === added.extraExpenses.length - 1 && isDeepStrictEqual(await getState(page), added)
    && (await page.locator('#extraExpenseFields .dyn-row').count()) === added.extraExpenses.length, await hist(page));
  await context.close();
}

// Every registered field has a unique undo name.
async function names(browser) {
  for (const P of [US, CA]) {
    const { context, page } = await open(browser, P);
    const n = await page.evaluate(() => window.__test_fieldNames());
    const vals = Object.values(n);
    const dup = vals.filter((v, i) => vals.indexOf(v) !== i);
    ok(P.name + ': field names are unique', vals.length > 50 && dup.length === 0 && n.mortgageYears !== n.buyTerm, { count: vals.length, dup, a: n.mortgageYears, b: n.buyTerm });
    await context.close();
  }
}

// Goal chips and the dismissal clicks: one entry each.
async function goalsAndDismissals(browser) {
  for (const P of [US, CA]) {
    const { context, page } = await open(browser, P, { seed: SEED });
    await page.evaluate(() => window.__test_flushGuidance());
    const sel = '#guidanceGoals [data-goal="spend"]';
    const text = await page.evaluate((s) => document.querySelector(s).textContent, sel);
    const before = (await getState(page)).guidanceGoals;
    await domClick(page, sel);
    await flush(page);
    const on = (await hist(page)).undo;
    await domClick(page, sel);
    await flush(page);
    const off = (await hist(page)).undo;
    await clickUndo(page);
    await clickUndo(page);
    await flush(page);
    ok(P.name + ': a goal chip is one entry', isDeepStrictEqual(on, ['Goal on: ' + text]) && isDeepStrictEqual(off, ['Goal off: ' + text, 'Goal on: ' + text])
      && isDeepStrictEqual((await getState(page)).guidanceGoals, before), [on, off, text]);
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: SEED });
    await page.evaluate((age) => window.__test_runMarketScenario({ kind: 'crash', crashes: [{ age, drop: 40, fallYears: 2, recoverPct: 50, recoverYears: 3, inflation: 9, bondReturn: 2 }] }), SEED.ageA + 3);
    await flush(page);
    await page.evaluate(() => window.__test_flushGuidance());
    const sel = '#guidanceGoals [data-goal="spend"]';
    const chipDisabled = await page.evaluate((s) => document.querySelector(s).disabled, sel);
    const h0 = await hist(page), g0 = (await getState(page)).guidanceGoals;
    await domClick(page, sel);
    await flush(page);
    ok('US: a goal chip is locked during a market scenario', chipDisabled && isDeepStrictEqual(await hist(page), h0) && isDeepStrictEqual((await getState(page)).guidanceGoals, g0), chipDisabled);
    await context.close();
  }
  {
    const { context, page } = await open(browser, US);
    await flush(page);
    const sel = '.estimate-dismiss:not(.unusual-dismiss)';
    const field = await page.evaluate((s) => { const b = document.querySelector(s); return b ? b.dataset.field : null; }, sel);
    const name = field && (await page.evaluate((f) => window.__test_fieldNames()[f] ?? document.querySelector(`label[for="${f}"]`).textContent.trim(), field));
    if (field) await domClick(page, sel);
    await flush(page);
    const h = await hist(page);
    const dismissed = (await getState(page)).dismissedEstimates.includes(field);
    const badgeGone = !(await page.evaluate((f) => !!document.querySelector(`.estimate-dismiss[data-field="${f}"]`), field));
    await clickUndo(page);
    await flush(page);
    const back = !(await getState(page)).dismissedEstimates.includes(field)
      && (await page.evaluate((f) => !!document.querySelector(`.estimate-dismiss[data-field="${f}"]`), field));
    ok('US: confirming an estimate is one entry', !!field && dismissed && badgeGone && isDeepStrictEqual(h.undo, ['Confirmed estimate: ' + name]) && back, [field, name, h, badgeGone]);
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { ...SEED, returnRate: 15 } });
    await flush(page);
    const sel = '#unusualAssumptionsList .unusual-dismiss[data-field="returnRate"]';
    const has = await page.evaluate((s) => !!document.querySelector(s), sel);
    const name = has && (await page.evaluate((s) => document.querySelector(s).closest('li').querySelector('.unusual-jump b').textContent, sel));
    if (has) await domClick(page, sel);
    await flush(page);
    const h = await hist(page), st = await getState(page);
    await clickUndo(page);
    await flush(page);
    const st2 = await getState(page);
    ok('US: dismissing an unusual-assumption warning is one entry', has && isDeepStrictEqual(h.undo, ['Dismissed warning: ' + name])
      && st.dismissedUnusualAssumptions.includes('returnRate') && st.dismissedEstimates.includes('returnRate')
      && !st2.dismissedUnusualAssumptions.includes('returnRate') && !st2.dismissedEstimates.includes('returnRate'), [has, name, h]);
    await context.close();
  }
}

async function mobile(browser) {
  const { context, page } = await open(browser, US, { viewport: { width: 390, height: 844 }, mcp: true });
  await action(page, 'ssTrusteesCutBtn');
  await typeInto(page, 'returnRate', 3.3);
  await mcp(page, { spending: 71000, inflation: 3.1, retireAgeA: 58, returnRate: 6 });
  const li = await addRow(page, 'extraExpenses');
  const lbox = rowBox('extraExpenseFields', li, 'amount');
  await openAround(page, lbox);
  await page.fill(lbox, '12000');
  await page.press(lbox, 'Tab');
  await flush(page);
  await openMenu(page);
  const labelled = (await undoRows(page)).some((t) => t.startsWith('Investment return')) && (await undoRows(page)).some((t) => t.startsWith(`Expense ${li + 1}, `));
  const m = await page.evaluate(() => {
    const r = document.getElementById('undoPanel').getBoundingClientRect();
    return { over: document.documentElement.scrollWidth > document.documentElement.clientWidth, left: r.left, right: r.right, w: innerWidth };
  });
  ok('mobile 390×844: no horizontal overflow with the menu open after a field, an MCP call and a list-row edit', labelled && (await undoRows(page)).some((t) => t.startsWith('Assistant changed: ')) && !m.over && m.left >= 0 && m.right <= m.w, m);
  // Escape and an outside click close the menu.
  await page.keyboard.press('Escape');
  const esc = await panelHidden(page);
  await openMenu(page);
  await page.mouse.click(5, 600);
  ok('menu closes on Escape and on an outside click', esc && (await panelHidden(page)) && (await page.getAttribute('#undoMenuBtn', 'aria-expanded')) === 'false');
  await context.close();
}

// Task 3: the start-up load, __test_editState and the comparison's temporary state.
async function loadHooksAndComparison(browser) {
  for (const P of [US, CA]) {
    const { context, page } = await open(browser, P, { seed: { spending: 61000 } });
    await flush(page);
    const h = await hist(page);
    ok(`${P.name}: a saved plan loads with an empty history`, isDeepStrictEqual(h, { undo: [], redo: [] }) && (await disabled(page, 'undoBtn')), h);
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { spending: 61000 } });
    await page.evaluate(() => window.__test_editState((s) => { s.spending += 1000; }));
    await domClick(page, '#realBtn.active, #nominalBtn.active');
    await flush(page);
    const h = await hist(page);
    ok('US: __test_editState writes without an entry', isDeepStrictEqual(h.undo, []) && (await getState(page)).spending === 62000, h);
    await context.close();
  }
  {
    const { context, page } = await open(browser, US, { seed: { spending: 61000 } });
    await page.fill('#scenarioName', 'Baseline');
    await page.click('#saveScenarioBtn');
    await page.evaluate(() => {
      const el = document.querySelector('[data-compare]');
      el.checked = true;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush(page);
    const shown = await page.evaluate(() => !document.getElementById('overlayCard').hidden);
    await page.evaluate(() => { window.__keep = window.__test_getState(); });
    const h0 = (await hist(page)).undo;
    await page.fill('#spending', '70000');
    await flush(page);
    const mid = (await hist(page)).undo;
    await page.press('#spending', 'Tab');
    await flush(page);
    const end = (await hist(page)).undo;
    const same = await page.evaluate(() => window.__keep === window.__test_getState());
    ok('US: typing with a comparison shown is one entry', shown && isDeepStrictEqual(mid, h0) && end.length === h0.length + 1
      && /^Annual household spending/.test(end[0]) && isDeepStrictEqual(end.slice(1), h0) && same, { shown, h0, mid, end, same });
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    await us(browser);
    await handWired(browser);
    await canada(browser);
    await handWiredCanada(browser);
    await names(browser);
    await goalsAndDismissals(browser);
    await mobile(browser);
    await loadHooksAndComparison(browser);
  } finally {
    await browser.close();
  }
  ok('no page errors', errors === 0, errors);
  console.log(`test_undo_history: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
