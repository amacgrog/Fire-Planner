// SS claiming optimizer PR 2 (US): a widowed single person's survivor benefit. The switch shows only in single-person mode; its
// group holds the amount at full retirement age, the start-age select (at full retirement age, or 60-70), the "already collecting"
// box and SSA's optional earlier quote. Checks that the projection rows move with the inputs (not only the controls), the two
// check lines, the earnings-test warning for the survivor start, the autosave keeping the null start, the MCP tool, then the
// 390x844 layout.
// Run: node test_ss_survivor.js

const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const fileFor = (planner) => 'file://' + path.resolve(__dirname, 'dist', planner);

async function open(browser, viewport) {
  const page = await browser.newPage({ viewport });
  await page.clock.install({ time: new Date('2026-06-15T12:00:00Z') });
  // A stub model context, so the MCP tools register (as tests/field_registry.js does).
  await page.addInitScript(() => {
    window.__tools = [];
    document.modelContext = { registerTool: (t) => window.__tools.push(t) };
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(fileFor('Planner_US.html'));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && window.fireProjectionRows.length > 0);
  const set = (id, v) =>
    page.evaluate(
      ({ id, v }) => {
        const e = document.getElementById(id);
        if (e.type === 'checkbox') e.checked = v;
        else e.value = v;
        e.dispatchEvent(new Event('input', { bubbles: true }));
        e.dispatchEvent(new Event('change', { bubbles: true }));
      },
      { id, v },
    );
  return { page, errors, set };
}
// A single retiree of 59 (born 1967: both full retirement ages 67), own benefit 2,500 a month at full retirement age from 70.
const SETUP = [
  ['singlePerson', true], ['ageA', 59], ['retireAgeA', 59], ['lifeExpectancyA', 90], ['incomeA', 0], ['ssMonthlyA', 2500], ['ssStartAgeA', 70], ['inflation', 0],
];

(async () => {
  const browser = await chromium.launch();
  let failed = false;
  try {
    const { page, errors, set } = await open(browser, { width: 1280, height: 900 });
    const shown = (id) => page.evaluate((id) => document.getElementById(id).offsetParent !== null, id);
    await set('singlePerson', false);
    assert(!(await shown('ssWidowedField')), 'couple: the widowed switch is hidden');
    for (const [id, v] of SETUP) await set(id, v);
    await page.selectOption('#ssBenefitBasisA', 'pia');
    // The US rows can change in the deferred pass, so every read of rows flushes the render first.
    const read = (age) =>
      page.evaluate((age) => {
        window.__test_flushRender();
        return {
          ss: window.fireProjectionRows.find((r) => r.age === age).ss,
          note: document.getElementById('ssSurvivorNote').textContent,
          check: document.getElementById('ssSurvivorCheck').textContent,
          summary: document.getElementById('retireIncomeHealthGroupState').textContent,
        };
      }, age);
    const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b));
    const unwidowed67 = (await read(67)).ss;
    assert.strictEqual(unwidowed67, 0, 'not widowed: nothing at 67 (own from 70)');
    assert(await shown('ssWidowedField'), 'single: the widowed switch is shown');
    assert(!(await shown('ssWidowedFields')), 'the group is hidden until the switch is on');

    await set('ssWidowed', true);
    assert(await shown('ssWidowedFields'), 'widowed: the group shows');
    await set('ssSurvivorMonthlyFra', 2000);
    assert.strictEqual(await page.evaluate(() => document.querySelector('#ssSurvivorStartAge option').textContent), 'At full retirement age (67)', 'the first option names the age');
    let r = await read(67);
    assert(near(r.ss, 24000), `survivor at full retirement age: 24,000 at 67 (got ${r.ss})`);
    assert(near((await read(70)).ss, 37200), 'own benefit at 70, the higher: 37,200');
    assert(/survivor at FRA/.test(r.summary), 'the group summary names the survivor start: ' + r.summary);

    await page.selectOption('#ssSurvivorStartAge', '60');
    r = await read(60);
    assert(near(r.ss, 2000 * 12 * 0.715), `survivor at 60: 71.5% (got ${r.ss})`);
    assert.strictEqual(r.note, 'Starts at 60: $1,430 a month, 71.5% of your amount at full retirement age (67)', 'the note: ' + r.note);
    assert.strictEqual(r.check, "At 60 this is $1,430 a month: compare it with SSA's quote.", 'the check: ' + r.check);
    await set('ssSurvivorQuoteMonthly', 1600);
    assert(/widow’s limit: the survivor benefit is at most \$2,000 a month/.test((await read(60)).check), 'a quote above 71.5% shows the limit');
    await set('ssSurvivorQuoteMonthly', 1425);
    assert(/disagree/.test((await read(60)).check), 'a quote too low disagrees');
    // Start at full retirement age under the limit: the amount is the cap.
    await page.selectOption('#ssSurvivorStartAge', '67');
    await set('ssSurvivorQuoteMonthly', 1600);
    assert(/^Starts at 67: \$2,000 a month, 100% of .*, capped by the widow’s limit$/.test((await read(67)).note), 'the capped note: ' + (await read(67)).note);
    await set('ssSurvivorQuoteMonthly', 0);

    // At 63 with a start of 60: claims now unless collecting; collecting reads the start and compares with the check.
    await page.selectOption('#ssSurvivorStartAge', '60');
    await set('ageA', 63);
    await set('retireAgeA', 63);
    r = await read(63);
    assert(/^Claims now, at 63: \$1,674 a month, 83\.7% of/.test(r.note), 'claims now: ' + r.note);
    await set('ssSurvivorCollecting', true);
    r = await read(63);
    assert.strictEqual(r.note, 'Collecting since 60: $1,430 a month, 71.5% of your amount at full retirement age (67)', 'collecting: ' + r.note);
    assert.strictEqual(r.check, 'This pays $1,430 a month now: compare it with your check.', 'collecting check: ' + r.check);
    await set('ssSurvivorCollecting', false);
    await set('ageA', 60);
    await set('retireAgeA', 60);
    assert(/^Paid from 60: \$1,430 a month/.test((await read(60)).note), 'paid from 60: ' + (await read(60)).note);
    // Born 1958 (68 in 2026): survivor full retirement age 66 and 4 months, paid unreduced from 67.
    await set('ageA', 68);
    await set('retireAgeA', 68);
    assert.strictEqual(await page.evaluate(() => document.querySelector('#ssSurvivorStartAge option').textContent), 'At full retirement age (66 and 4 months; paid from 67)', 'the label for a survivor FRA that is not a whole year');
    for (const [id, v] of SETUP) await set(id, v);

    // The earnings-test warning: wages until 66 with the survivor benefit from 60.
    await set('incomeA', 50000);
    await set('retireAgeA', 66);
    await page.evaluate(() => window.__test_flushRender());
    const flagged = await page.evaluate(() => [...document.querySelectorAll('#unusualAssumptionsList li')].some((li) => li.textContent.includes('Survivor benefit starts while working')));
    assert(flagged, 'the survivor start before retirement and full retirement age is flagged');
    await set('incomeA', 0);
    await set('retireAgeA', 59);

    // Back to "at full retirement age": the null start survives the autosave and a reload.
    await page.selectOption('#ssSurvivorStartAge', '');
    assert.strictEqual(await page.evaluate(() => window.__test_getState().ssSurvivorStartAge), null, 'the first option stores null');
    await page.reload();
    await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && window.fireProjectionRows.length > 0);
    assert.deepStrictEqual(
      await page.evaluate(() => [window.__test_getState().ssSurvivorStartAge, window.__test_getState().ssWidowed, document.getElementById('ssSurvivorStartAge').value]),
      [null, true, ''],
      'after a reload: still widowed, start at full retirement age',
    );

    // Off again: the rows are the unwidowed plan's.
    await set('ssWidowed', false);
    assert.strictEqual((await read(67)).ss, unwidowed67, 'not widowed again: the rows go back');
    assert.strictEqual((await read(67)).note, '', 'not widowed: no note');

    // MCP: the switch and the amount are written.
    await page.evaluate(() => window.__tools.find((t) => t.name === 'update_fire_assumptions').execute({ ssWidowed: true, ssSurvivorMonthlyFra: 1800 }));
    assert.deepStrictEqual(await page.evaluate(() => [window.__test_getState().ssWidowed, window.__test_getState().ssSurvivorMonthlyFra]), [true, 1800], 'MCP writes the widowed inputs');
    assert.deepStrictEqual(errors, [], 'no page errors: ' + errors.join('; '));
    await page.close();

    // PR B, Task B2: a couple's survivor start select. Both 62 (born 1964, full retirement age 67), 'pia', married; A 1,750 a
    // month claiming at 67, B 2,000 claiming at 62; A dies at 63, so B is 63 at the death. Figures are invented.
    const c = await open(browser, { width: 1280, height: 900 });
    const COUPLE = [
      ['singlePerson', false], ['ageA', 62], ['ageB', 62], ['retireAgeA', 62], ['retireAgeB', 62], ['lifeExpectancyA', 90], ['lifeExpectancyB', 90],
      ['incomeA', 0], ['incomeB', 0], ['inflation', 0], ['ssMonthlyA', 1750], ['ssMonthlyB', 2000], ['ssStartAgeA', 67], ['ssStartAgeB', 62],
    ];
    for (const [id, v] of COUPLE) await c.set(id, v);
    await c.page.selectOption('#ssBenefitBasisA', 'pia');
    await c.page.selectOption('#ssBenefitBasisB', 'pia');
    const cshown = (id) => c.page.evaluate((id) => document.getElementById(id).offsetParent !== null, id);
    const cread = (age) =>
      c.page.evaluate((age) => {
        window.__test_flushRender();
        return {
          ss: window.fireProjectionRows.find((r) => r.age === age).ss,
          note: document.getElementById('ssSurvivorCoupleNote').textContent,
          summary: document.getElementById('survivorGroupState').textContent,
        };
      }, age);
    await c.page.evaluate(() => (document.getElementById('survivorEnabled').closest('details.group').open = true));
    await c.set('survivorEnabled', false);
    assert(!(await cshown('ssSurvivorCoupleStartAge')), 'survivor modeling off: the select is hidden');
    await c.set('survivorEnabled', true);
    await c.set('survivorPartner', 'A');
    await c.set('survivorDeathAge', 63);
    assert(await cshown('ssSurvivorCoupleStartAge'), 'survivor modeling on: the select is shown');
    assert.strictEqual(await c.page.evaluate(() => document.getElementById('ssSurvivorCoupleStartAge').value), '', 'the default is the first option');
    assert.strictEqual(await c.page.evaluate(() => document.querySelector('#ssSurvivorCoupleStartAge option').textContent), 'As soon as it can start (at the death, or at 60)');
    assert.deepStrictEqual(await c.page.evaluate(() => [...document.querySelectorAll('#ssSurvivorCoupleStartAge option')].map((o) => o.value)), ['', '60', '61', '62', '63', '64', '65', '66', '67']);
    let cr = await cread(64);
    assert.strictEqual(cr.note, 'Starts at 63: $1,465 a month, 83.7% of the full survivor amount.', 'the first option note: ' + cr.note);
    const early = cr.ss;
    await c.page.selectOption('#ssSurvivorCoupleStartAge', '67');
    cr = await cread(66);
    assert.strictEqual(cr.note, 'Starts at 67: $1,750 a month, 100% of the full survivor amount.', 'the 67 note: ' + cr.note);
    assert(/survivor benefit at 67/.test(cr.summary), 'the survivor group summary names the start: ' + cr.summary);
    assert(cr.ss !== (await (async () => { await c.page.selectOption('#ssSurvivorCoupleStartAge', ''); return (await cread(66)).ss; })()), 'a later start changes the survivor\'s Social Security at 66');
    await c.page.selectOption('#ssSurvivorCoupleStartAge', '67');
    assert.strictEqual((await cread(67)).ss, 21000, 'at 67 the survivor benefit pays 21,000 a year (the base, unreduced)');
    assert(near((await cread(66)).ss, 24000 * (2520 / 3600)), 'at 66 only the survivor\'s own benefit is paid');
    // Reload keeps the choice.
    await c.page.reload();
    await c.page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && window.fireProjectionRows.length > 0);
    assert.deepStrictEqual(await c.page.evaluate(() => [window.__test_getState().ssSurvivorCoupleStartAge, document.getElementById('ssSurvivorCoupleStartAge').value]), [67, '67'], 'reload keeps the choice');
    await c.page.evaluate(() => (document.getElementById('survivorEnabled').closest('details.group').open = true));
    await c.page.selectOption('#ssSurvivorCoupleStartAge', '');
    assert.strictEqual(await c.page.evaluate(() => window.__test_getState().ssSurvivorCoupleStartAge), null, 'the first option stores null');
    // The survivor's own benefit higher than the survivor benefit.
    await c.set('ssMonthlyB', 4000);
    assert.strictEqual((await cread(64)).note, "Starts at 63: $1,465 a month, 83.7% of the full survivor amount. (Partner B's own benefit is higher, so it is paid instead.)");
    await c.set('ssMonthlyB', 2000);
    // The widow's limit: A claimed at 62 (factor 0.7), dying at 63, the key 67: min(1,750, max(1,443.75, 1,225)).
    await c.set('ssStartAgeA', 62);
    await c.page.selectOption('#ssSurvivorCoupleStartAge', '67');
    assert.strictEqual((await cread(64)).note, "Starts at 67: $1,444 a month, 100% of the full survivor amount, capped at 82.5% of Partner A's amount because Partner A claimed early.");
    await c.page.selectOption('#ssSurvivorCoupleStartAge', '');
    await c.set('ssStartAgeA', 67);
    // The reasons the rule does not run.
    await c.page.selectOption('#ssBenefitBasisA', 'atClaim');
    assert.strictEqual((await cread(64)).note, "Not used: Partner A's amount is entered as paid at its start age.");
    await c.page.selectOption('#ssSurvivorCoupleStartAge', '67');
    assert(!/survivor benefit at/.test((await cread(64)).summary), 'the rule is not used: the group summary does not name the start');
    await c.page.selectOption('#ssBenefitBasisA', 'pia');
    assert(/survivor benefit at 67/.test((await cread(64)).summary), 'the rule is in force: the group summary names the start');
    await c.page.selectOption('#ssSurvivorCoupleStartAge', '');
    await c.page.selectOption('#ssBenefitBasisA', 'atClaim');
    await c.page.selectOption('#ssBenefitBasisA', 'pia');
    await c.page.evaluate(() => { window.__test_replaceState({ ...window.__test_getState(), filingStatus: 'single' }); window.__test_syncControls(); document.getElementById('realBtn').click(); });
    assert.strictEqual((await cread(64)).note, 'Not used: no survivor benefit without a marriage at the death.');
    await c.page.evaluate(() => { window.__test_replaceState({ ...window.__test_getState(), filingStatus: 'mfj' }); window.__test_syncControls(); document.getElementById('realBtn').click(); });
    await c.set('ssMonthlyA', 0);
    assert.strictEqual((await cread(64)).note, 'Not used: Partner A has no Social Security amount entered.');
    await c.set('ssMonthlyA', 1750);
    await c.set('survivorDeathAge', 75);
    assert.strictEqual((await cread(64)).note, 'Not used: Partner B is past full retirement age at the death, so the survivor benefit is not reduced.');
    await c.set('survivorDeathAge', 63);
    assert.deepStrictEqual(c.errors, [], 'couple: no page errors: ' + c.errors.join('; '));
    await c.page.close();

    // 390x844 with the group open: no horizontal overflow.
    const m = await open(browser, { width: 390, height: 844 });
    for (const [id, v] of SETUP) await m.set(id, v);
    await m.set('ssWidowed', true);
    await m.page.evaluate(() => {
      document.getElementById('workspace').setAttribute('data-mobile-view', 'inputs');
      document.getElementById('ssWidowed').closest('details.group').open = true;
    });
    assert(await m.page.isVisible('#ssSurvivorStartAge'), 'mobile: the select is shown');
    await m.set('singlePerson', false);
    await m.set('survivorEnabled', true);
    await m.page.evaluate(() => (document.getElementById('survivorEnabled').closest('details.group').open = true));
    assert(await m.page.isVisible('#ssSurvivorCoupleStartAge'), 'mobile: the couple select is shown');
    const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.strictEqual(overflow, false, 'mobile: no horizontal overflow');
    assert.deepStrictEqual(m.errors, [], 'mobile: no page errors: ' + m.errors.join('; '));
    console.log('test_ss_survivor: all checks passed');
  } catch (e) {
    failed = true;
    console.error(e);
  } finally {
    await browser.close();
  }
  process.exit(failed ? 1 : 0);
})();
