// UI check (CI: `npm run test:ui`, not `npm test`) of the topbar Undo control (src/shared/partials/undoMenu.html,
// src/shared/ui/plans/undo.js): the button and its menu of the undo history newest first, the redo list, Ctrl+Z / Ctrl+Y /
// Ctrl+Shift+Z (not inside a typed field), "Other changes" for a list-row box edit, labelled field edits, the view restored with Reset's undo, the preview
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
async function open(browser, P, { seed = null, viewport = { width: 1280, height: 900 } } = {}) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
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
// A write by a list-row box, which is still outside applyEdit (PR 3): adds a row, then sets one of its boxes and dispatches `input`.
async function writeListRowBox(page) {
  await domClick(page, '[data-dyn-add="extraExpenses"]');
  await flush(page);
  await page.evaluate(() => {
    const box = document.querySelector('#extraExpenseFields .dyn-row input[type="number"], #extraExpenseFields .dyn-row input.money');
    box.value = '1234';
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await flush(page);
}
async function blur(page) {
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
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
    await domClick(page, '[data-dyn-add="extraExpenses"]');
    await flush(page);
    const stateAfterAdd = await getState(page), rowsAfterAdd = await rows(page);
    await action(page, 'ssTrusteesCutBtn');
    await action(page, 'fedRateChangeBtn');
    await domClick(page, '#extraExpenseFields [data-dyn-remove="0"]');
    await flush(page);
    const removed = (await page.textContent('#undoToastText')).replace(/\. $/, '');
    const h = await hist(page);
    ok('US: three actions listed newest first', /^Removed /.test(removed) && isDeepStrictEqual(h.undo, [removed, FED, CUT, OTHER])
      && (await page.locator('#undoList li').count()) === 4 && (await page.getAttribute('#undoBtn', 'title')) === 'Undo: ' + removed, h);

    await openMenu(page);
    ok('US: the menu lists the labels', isDeepStrictEqual(await undoRows(page), [removed, FED, CUT, OTHER]), await undoRows(page));
    await page.click('#undoList li:nth-child(3) button');
    await flush(page);
    ok('US: menu click on the third row restores the state before all three', isDeepStrictEqual(await getState(page), stateAfterAdd)
      && (await rows(page)) === rowsAfterAdd && (await panelHidden(page))
      && isDeepStrictEqual(await hist(page), { undo: [OTHER], redo: [CUT, FED, removed] }), await hist(page));

    await openMenu(page);
    await page.click('#redoList li:nth-child(2) button');
    await flush(page);
    const st = await getState(page);
    ok('US: redo(2) from the menu', isDeepStrictEqual(await hist(page), { undo: [FED, CUT, OTHER], redo: [removed] })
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
    await page.locator('#undoList button', { hasText: 'Reset to example data' }).click();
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

  // A list-row box is still an outside writer (PR 3): its edit is absorbed as "Other changes".
  {
    const { context, page } = await open(browser, US);
    await writeListRowBox(page);
    const h = await hist(page);
    ok('US: a list-row box edit is recorded as Other changes', isDeepStrictEqual(h.undo, [OTHER]), h);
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
    const { context, page } = await open(browser, US, { seed: { spending: 60000 } });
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
    await writeListRowBox(page);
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
      await page.evaluate(() => document.getElementById('wizardSinglePerson').click());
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
    ok(`US: wizard (${way}): one entry, Undo restores`, h.undo[0] === 'Setup wizard' && h.undo.length === n0 + 1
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
    ok('US: wizard: Escape from a typed box is one entry', h.undo.length === 1 && h.undo[0] === 'Setup wizard'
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
    ok('US: wizard: Escape with the wizard closed ends nothing', h.undo.length === 2 && h.undo[1] === 'Setup wizard' && h.undo[0] !== 'Setup wizard', h);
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
      && isDeepStrictEqual(h.undo, ['Setup wizard']), { h0, h });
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
}

async function canada(browser) {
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

async function mobile(browser) {
  const { context, page } = await open(browser, US, { viewport: { width: 390, height: 844 } });
  await action(page, 'ssTrusteesCutBtn');
  await typeInto(page, 'returnRate', 3.3);
  await openMenu(page);
  const labelled = (await undoRows(page)).some((t) => t.startsWith('Investment return'));
  const m = await page.evaluate(() => {
    const r = document.getElementById('undoPanel').getBoundingClientRect();
    return { over: document.documentElement.scrollWidth > document.documentElement.clientWidth, left: r.left, right: r.right, w: innerWidth };
  });
  ok('mobile 390×844: no horizontal overflow with the menu open after a field edit', labelled && !m.over && m.left >= 0 && m.right <= m.w, m);
  // Escape and an outside click close the menu.
  await page.keyboard.press('Escape');
  const esc = await panelHidden(page);
  await openMenu(page);
  await page.mouse.click(5, 600);
  ok('menu closes on Escape and on an outside click', esc && (await panelHidden(page)) && (await page.getAttribute('#undoMenuBtn', 'aria-expanded')) === 'false');
  await context.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await us(browser);
    await canada(browser);
    await names(browser);
    await mobile(browser);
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
