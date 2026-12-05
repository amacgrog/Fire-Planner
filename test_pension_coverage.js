// Pension coverage (US and Canada): for a couple the None / A only / B only / Both buttons decide whose pension is paid; a single
// person has no such choice, so the buttons and Partner B's pension fields are hidden and an entered pension is always paid,
// whatever the stored coverage is.
// Run: node test_pension_coverage.js

const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

async function check(browser, file) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', file));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && window.fireProjectionRows.length > 0);
  // Everything goes through the page's own controls (Canada has no state-replacing hook that also syncs the boxes).
  const setSingle = (on) =>
    page.evaluate((on) => {
      const el = document.getElementById('singlePerson');
      if (el.checked !== on) el.click();
      window.__test_flushRender();
    }, on);
  const setField = (id, v) =>
    page.evaluate(([id, v]) => {
      const el = document.getElementById(id);
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      window.__test_flushRender();
    }, [id, v]);
  const BTN = { none: 'pensionNoneBtn', a: 'pensionABtn', b: 'pensionBBtn', both: 'pensionBothBtn' };
  const click = (id) => page.evaluate((id) => document.getElementById(id).click(), id);
  const pensions = () =>
    page.evaluate(() => {
      window.__test_flushRender();
      return window.fireProjectionRows.reduce((sum, r) => sum + (r.pension || 0), 0);
    });
  const coverageHidden = () => page.evaluate(() => document.getElementById('pensionCoverageField').hidden);
  // Whether a field's row takes no space (its own row, or a parent, is hidden).
  const rowHidden = (id) => page.evaluate((id) => document.getElementById(id).closest('.field').hidden, id);
  const pressed = (id) => page.evaluate((id) => document.getElementById(id).getAttribute('aria-checked'), id);

  // A couple: the buttons show and decide.
  await setSingle(false);
  await setField('pensionYearlyA', 30000);
  await setField('pensionStartAgeA', 65);
  await click(BTN.none);
  assert.strictEqual(await coverageHidden(), false, file + ': a couple sees the coverage buttons');
  assert.strictEqual(await pensions(), 0, file + ': None pays a couple no pension');
  await click(BTN.a);
  assert.strictEqual(await pressed(BTN.a), 'true', file + ': A only is selected');
  assert((await pensions()) > 0, file + ": A only pays Partner A's pension");
  await click(BTN.none);
  assert.strictEqual(await pensions(), 0, file + ': back to None pays nothing');

  // A single person: no buttons, and the entered pension is paid under every stored coverage.
  const paid = [];
  for (const coverage of ['none', 'a', 'b', 'both']) {
    await setSingle(false);
    await click(BTN[coverage]);
    await setSingle(true);
    assert.strictEqual(await page.evaluate(() => window.__test_getState().pensionCoverage), coverage);
    assert.strictEqual(await coverageHidden(), true, `${file}: a single person does not see the buttons (${coverage})`);
    for (const id of ['pensionYearlyB', 'pensionStartAgeB']) assert.strictEqual(await rowHidden(id), true, `${file}: ${id} is hidden for a single person`);
    for (const id of ['pensionYearlyA', 'pensionStartAgeA']) assert.strictEqual(await rowHidden(id), false, `${file}: ${id} stays for a single person`);
    paid.push(await pensions());
  }
  assert(paid[0] > 0, file + ": a single person's entered pension is paid");
  assert.deepStrictEqual(paid, [paid[0], paid[0], paid[0], paid[0]], file + ': the stored coverage changes nothing for a single person');
  await setField('pensionYearlyA', 0);
  assert.strictEqual(await pensions(), 0, file + ': no amount, no pension');

  // Unticking single-person mode brings the buttons back.
  await setSingle(false);
  assert.strictEqual(await coverageHidden(), false, file + ': the buttons return for a couple');
  for (const id of ['pensionYearlyA', 'pensionStartAgeA', 'pensionYearlyB', 'pensionStartAgeB']) assert.strictEqual(await rowHidden(id), false, `${file}: ${id} shows for a couple`);

  assert.deepStrictEqual(errors, [], file + ': no page errors');
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await check(browser, 'Planner_US.html');
    await check(browser, 'Planner_Canada.html');
    console.log('test_pension_coverage: all checks passed');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
