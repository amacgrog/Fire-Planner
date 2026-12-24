// Plan for heirs (US): the box shows the rate field, moves the plan and the projection rows, names the rate on the three cards, the
// group status, the "What I leave behind" answer and the printed report, undoes in one step, and an applied plan's status line across
// on, a new rate and off; then 390x844. Run: node test_heirs.js

const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const URL = 'file://' + path.resolve(__dirname, 'dist', 'Planner_US.html');
// Random household 300117 (tests/helpers/random-households.mjs), whose plan gains 4% at a 12% heirs' rate in tests/heirs_scan.mjs.
const HOUSEHOLD = {"singlePerson":false,"filingStatus":"mfj","ageA":63,"ageB":63,"retireAgeA":66,"retireAgeB":63,"lifeExpectancyA":95,"lifeExpectancyB":95,"stateTax":"ma","acaEnabled":true,"acaEnhanced":false,"medicaidWhenEligible":true,"spending":138000,"taxable":1330000,"basisRatio":50,"cash":45000,"trad401kA":690000,"trad401kB":650000,"tradIraA":140000,"tradIraB":0,"rothIraA":70000,"rothIraB":0,"roth401kA":0,"incomeA":98000,"incomeB":145000,"healthcare":9000,"ssMonthlyA":1350,"ssStartAgeA":62,"ssMonthlyB":1500,"ssStartAgeB":70,"rothConvEnabled":true,"rothConvStartAge":63,"rothConvEndAge":64,"rothConvBracket":22,"ruleOf55A":true,"withdrawalTiming":"end","smoothWithdrawals":false,"guardrailsEnabled":false,"bondYears":0,"tenure":"rent","mortgage":200000,"mortgagePrincipal":300000,"mortgageYears":15,"homeValue":300000,"pensionCoverage":"both","pensionYearlyA":12000,"pensionStartAgeA":60,"incomeSources":[],"oneTimeIncome":[]};
const NOTES = ['rothOptimizerHeirsNote', 'claimingHeirsNote', 'planOptimizerHeirsNote'];

async function open(browser, viewport) {
  const page = await browser.newPage({ viewport });
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  await page.evaluate((patch) => {
    window.__test_replaceState({ ...JSON.parse(JSON.stringify(window.__test_getState())), ...patch, guidanceGoals: ['legacy'] });
    window.__test_syncControls();
    document.getElementById('heirsEnabled').closest('details').open = true;
    document.getElementById('rothOptimizerCard').open = true;
    document.getElementById('themeToggleBtn').click(); // a full render
  }, HOUSEHOLD);
  return { page, errors };
}
const read = (page) =>
  page.evaluate((notes) => {
    window.__test_flushRender();
    window.__test_flushGuidance();
    return {
      fieldHidden: document.getElementById('heirsTaxField').hidden,
      rate: document.getElementById('heirsTaxPct').value,
      status: document.getElementById('withdrawalStrategyGroupState').textContent,
      notes: notes.map((id) => (document.getElementById(id).hidden ? null : document.getElementById(id).textContent)),
      rows: JSON.stringify(window.fireProjectionRows.map((r) => [r.age, Math.round(r.total)])),
      legacy: document.querySelector('[data-goal-answer="legacy"]').textContent,
      endValues: [...document.querySelectorAll('#rothOptimizerRows tr')].map((tr) => Number(tr.children[3].textContent.replace(/[^0-9]/g, ''))),
      optimizer: window.__test_planOptimizerCard().status,
    };
  }, NOTES);
const type = async (page, v) => {
  await page.fill('#heirsTaxPct', v);
  await page.locator('#heirsTaxPct').blur();
};

(async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser, { width: 1280, height: 900 });
    const off = await read(page);
    assert.strictEqual(off.fieldHidden, true, 'off: the rate field is hidden');
    assert.deepStrictEqual(off.notes, [null, null, null], 'off: no card names a rate');
    assert(!/Heirs/.test(off.status), 'off: the group status says nothing: ' + off.status);
    assert(!/heirs/.test(off.legacy), 'off: the answer is as before: ' + off.legacy);

    await page.click('#heirsEnabled');
    let r = await read(page);
    assert.strictEqual(r.fieldHidden, false, 'on: the rate field shows');
    assert.strictEqual(r.rate, '24', 'on: 24% to start with');
    assert(/Heirs at 24%/.test(r.status), 'on: the group status: ' + r.status);
    // The bracket card's "No conversions" row is one same plan-less run at any rate: its after-tax value rises as the rate falls.
    const at24 = r.endValues.at(-1);
    await type(page, '12');
    r = await read(page);
    assert(at24 > 0 && r.endValues.at(-1) > at24, `the bracket table is priced at the rate: ${at24} at 24%, ${r.endValues.at(-1)} at 12%`);
    const note = "After tax at your heirs' rate, 12%.";
    assert.deepStrictEqual(r.notes, [note, note, note + ' History searches take about twice as long.'], 'the three cards name the rate');
    assert(/, about \$[\d.]+[KM]? after your heirs' income tax at 12%\./.test(r.legacy), 'the answer adds the after-tax figure: ' + r.legacy);
    assert.notStrictEqual(r.rows, off.rows, 'the projection rows move');
    const at12 = r.rows;
    await type(page, '72.4');
    r = await read(page);
    assert.strictEqual(r.rate, '50', 'a typed 72.4 reads 50, got ' + r.rate);
    await type(page, '12');

    // The printed report names the rate only while the box is on.
    await page.evaluate(() => { window.print = () => {}; });
    const report = async () => {
      await page.click('#printReportBtn');
      return page.evaluate(() => document.getElementById('printReport').textContent);
    };
    assert(/Heirs' tax rate:? ?12% on inherited traditional money/.test(await report()), 'the report names the rate');

    // An applied plan: in use when made for this rate, "computed for different inputs" at another rate, fresh again when back.
    await type(page, '32');
    await page.evaluate(() => { window.__test_optimizePlan('endValue'); });
    if (await page.evaluate(() => !document.getElementById('planOptimizerApplyBtn').hidden)) {
      await page.evaluate(() => window.__test_applyStoredPlan());
      r = await read(page);
      assert.strictEqual(r.optimizer, 'Applied plan in use.', 'applied at 32%: ' + r.optimizer);
      await type(page, '12');
      r = await read(page);
      assert(/computed for different inputs/.test(r.optimizer), 'another rate: ' + r.optimizer);
      await type(page, '32');
      r = await read(page);
      assert.strictEqual(r.optimizer, 'Applied plan in use.', 'back at 32%: ' + r.optimizer);
      await page.evaluate(() => window.__test_clearStoredPlan());
    } else assert.fail('the household has no Optimize plan to apply at 32%');
    await type(page, '12');

    // Off is the plan it was; one Undo brings the box back.
    await page.click('#heirsEnabled');
    r = await read(page);
    assert.strictEqual(r.rows, off.rows, 'off again: the first rows');
    assert.deepStrictEqual(r.notes, [null, null, null], 'off again: the lines go');
    assert(!/Heirs' tax rate/.test(await report()), 'off: the report says nothing');
    await page.locator('#undoBtn').focus();
    await page.keyboard.press('Control+z');
    r = await read(page);
    assert.strictEqual(r.fieldHidden, false, 'undo: the box is back on');
    assert.strictEqual(r.rows, at12, 'undo: the rows at 12% are back');
    assert.deepStrictEqual(errors, [], 'no page errors: ' + errors.join('; '));
    await page.close();

    const m = await open(browser, { width: 390, height: 844 });
    await m.page.evaluate(() => {
      window.__test_editState((s) => { s.heirsEnabled = true; });
      window.__test_syncControls();
      window.__test_openSection('strategy');
    });
    assert(await m.page.isVisible('#heirsTaxPct'), 'phone: the rate field shows');
    const wide = () => m.page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.strictEqual(await wide(), false, 'phone 390x844, the inputs: no sideways scroll');
    for (const id of ['rothOptimizerCard', 'planOptimizerCard']) {
      await m.page.evaluate((c) => window.__test_revealCard(c), id);
      assert.strictEqual(await wide(), false, 'phone 390x844, ' + id + ': no sideways scroll');
    }
    assert.deepStrictEqual(m.errors, [], 'phone: no page errors: ' + m.errors.join('; '));
    await m.page.close();
    console.log('Plan for heirs checks passed.');
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
