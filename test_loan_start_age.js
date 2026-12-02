// PR 6 (both planners): a fixed-term loan with a start age. Checks that a future start hides the Remaining balance box and moves
// window.fireProjectionRows (the borrowed cash in the start year, payments from then on), that clearing the box runs the loan now,
// that a start age already passed with no balance gets its note, that raising Partner A's age past the start shows the box and the
// note, that a card has no start box, then the 390x844 layout.
// Run: node test_loan_start_age.js

const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const fileFor = (planner) => 'file://' + path.resolve(__dirname, 'dist', planner);

// Types into a box (input, then change), as a person does.
const set = (page, id, v) =>
  page.evaluate(
    ({ id, v }) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    },
    { id, v },
  );
const shown = (page, id) => page.evaluate((id) => !document.getElementById(id).closest('[data-dyn-wrap]').hidden, id);
const view = (page) =>
  page.evaluate(() => {
    window.__test_flushRender();
    const note = document.querySelector('#loanFields .dyn-note[data-dyn-k="startNote"]'),
      rows = window.fireProjectionRows;
    return {
      age0: rows[0].age,
      cash: rows.map((r) => r.loanCash),
      pay: rows.map((r) => r.loanPayment),
      noteShown: !!note && !note.hidden,
      note: note ? note.textContent : null,
      key: 'startAge' in window.__test_getState().loans[0],
    };
  });

async function check(browser, planner) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(fileFor(planner));
    await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && window.fireProjectionRows.length > 0);
    await page.evaluate(() => (document.getElementById('otherLoansGroup').open = true));
    await page.click('[data-dyn-add="loans"]');
    assert.strictEqual(await shown(page, 'loan0StartAge'), true, `${planner}: the start box shows for a fixed-term loan`);
    assert.strictEqual(await page.inputValue('#loan0StartAge'), '', `${planner}: a new row's start box is blank`);
    assert.strictEqual(await shown(page, 'loan0Balance'), true, `${planner}: the balance shows for a loan running now`);

    // A future start with no principal or term yet: the note asks for them. Then $20,000 at 6% over 5 years, 3 years from now.
    let v = await view(page);
    const age0 = v.age0;
    await set(page, 'loan0StartAge', String(age0 + 3));
    v = await view(page);
    assert.strictEqual(v.note, 'Enter the amount to borrow and the term: a loan that starts later borrows its original principal.', `${planner}: the missing-principal note`);
    assert.strictEqual(v.noteShown, true, `${planner}: the missing-principal note shows`);
    await set(page, 'loan0Principal', '20000');
    await set(page, 'loan0Rate', '6');
    await set(page, 'loan0Term', '5');
    v = await view(page);
    assert.strictEqual(await shown(page, 'loan0Balance'), false, `${planner}: the balance hides for a future loan`);
    assert.strictEqual(v.noteShown, false, `${planner}: no note for a future loan`);
    assert.deepStrictEqual(v.cash.map((x, y) => (x > 0 ? y : -1)).filter((y) => y >= 0), [3], `${planner}: the cash arrives in year 3 only`);
    assert(v.cash[3] >= 20000, `${planner}: at least the principal in today's dollars (got ${v.cash[3]})`);
    assert.deepStrictEqual(v.pay.slice(0, 3), [0, 0, 0], `${planner}: no payments before the start`);
    assert(v.pay[3] > 0 && v.pay[7] > 0 && v.pay[8] === 0, `${planner}: five years of payments from year 3 (got ${v.pay.slice(0, 9)})`);

    // Cleared: the key goes, the loan runs now from its balance ($0, so nothing), no note.
    await set(page, 'loan0StartAge', '');
    v = await view(page);
    assert.strictEqual(v.key, false, `${planner}: a cleared box deletes the start age`);
    assert.strictEqual(await shown(page, 'loan0Balance'), true, `${planner}: the balance shows again`);
    assert(v.cash.every((x) => x === 0) && v.pay.every((x) => x === 0), `${planner}: no balance, nothing owed`);
    assert.strictEqual(v.noteShown, false, `${planner}: no note without a start age`);

    // A start age that has passed with no balance entered: the note.
    await set(page, 'loan0StartAge', String(age0 - 1));
    v = await view(page);
    assert.strictEqual(v.noteShown, true, `${planner}: the started note shows`);
    assert.strictEqual(v.note, 'This loan has started: enter its remaining balance.', `${planner}: the note text`);

    // A future start again, then Partner A's age raised past it: the box and the note come back.
    await set(page, 'loan0StartAge', String(age0 + 3));
    assert.strictEqual(await shown(page, 'loan0Balance'), false, `${planner}: hidden again`);
    await page.evaluate(() => (document.getElementById('timelineGroup') ? (document.getElementById('timelineGroup').open = true) : null));
    await set(page, 'ageA', String(age0 + 5));
    v = await view(page);
    assert.strictEqual(await shown(page, 'loan0Balance'), true, `${planner}: the balance shows once the start has passed`);
    assert.strictEqual(v.noteShown, true, `${planner}: and the note`);

    // A card has no start box.
    await page.selectOption('#loan0Type', 'revolving');
    assert.strictEqual(await shown(page, 'loan0StartAge'), false, `${planner}: no start box for a card`);
    assert.strictEqual(await shown(page, 'loan0Balance'), true, `${planner}: a card's balance shows`);
    assert.deepStrictEqual(errors, [], `${planner}: no page errors: ` + errors.join('; '));
    await page.close();

    // 390x844 with a future loan row open.
    const m = await context.newPage();
    await m.setViewportSize({ width: 390, height: 844 });
    await m.goto(fileFor(planner));
    await m.waitForFunction(() => Array.isArray(window.fireProjectionRows) && window.fireProjectionRows.length > 0);
    await m.evaluate(() => {
      document.getElementById('workspace').setAttribute('data-mobile-view', 'inputs');
      document.getElementById('otherLoansGroup').open = true;
    });
    if (!(await m.$('#loan0Type'))) await m.click('[data-dyn-add="loans"]');
    await m.selectOption('#loan0Type', 'amortized');
    assert(await m.isVisible('#loan0StartAge'), `${planner} mobile: the start box is shown`);
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.strictEqual(overflow, false, `${planner} mobile 390x844: no horizontal overflow`);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const planner of ['Planner_US.html', 'Planner_Canada.html']) await check(browser, planner);
    console.log('test_loan_start_age: all checks passed');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
