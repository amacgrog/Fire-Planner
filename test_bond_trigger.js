// Bond reserve Step 3 UI check (CI: `npm run test:ui`), US only: the "Spend bonds first when stocks are down (%)" field exists and reads 0;
// setting 10 leaves the standard projection (window.fireProjectionRows) untouched, changes the historical backtest's figure on a
// household where it differs (a 4.5% single renter retiring now with a 2-year lifelong reserve), shows the conditional copy (the method
// clause, the history chart note, the printed report's row) only while it is set, Undo restores 0, and nothing overflows at 390x844.
// Run: node test_bond_trigger.js (after npm run build)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const KEY = 'fireCouplePlanner.massachusettsOffline.v1';
const HH = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 95, incomeA: 0, spending: 40000, tenure: 'rent', rent: 1500,
  tradIraA: 0, trad401kA: 700000, rothIraA: 300000, roth401kA: 0, taxable: 200000, cash: 40000, stateTax: 'tx',
  bondYears: 2, bondStart: 'build', bondGlideYears: 0, bridgeBondYears: 0, returnRate: 6, inflation: 3,
};

async function open(browser, viewport) {
  const page = await (await browser.newContext({ viewport })).newPage();
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ state: HH, mode: 'real' })]);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', 'Planner_US.html'));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function' && typeof window.__test_flushVerdictHist === 'function');
  return { page, errors };
}
const rowsJson = (page) => page.evaluate(() => (window.__test_flushRender(), JSON.stringify(window.fireProjectionRows)));
// Types the value like a user: fill (the input event), then change, then the renders.
async function setX(page, v) {
  await page.locator('#bondDrawdownPct').fill(String(v));
  await page.locator('#bondDrawdownPct').dispatchEvent('change');
  await page.evaluate(() => { window.__test_flushRender(); window.__test_flushVerdictHist(); });
}
const histSub = (page) => page.evaluate(() => (window.__test_flushRender(), document.getElementById('histSuccessSub').textContent.split(' historical starting years')[0]));
const clauseHidden = (page) => page.$$eval('.bond-drawdown-clause', (els) => els.length === 2 && els.every((e) => e.hidden));
const reportRows = async (page) => {
  await page.evaluate(() => { window.print = () => {}; });
  await page.click('#printReportBtn');
  return page.evaluate(() => [...document.querySelectorAll('#printReport tr')].map((tr) => tr.textContent).filter((t) => t.includes('Down market')));
};

(async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser, { width: 1280, height: 900 });
    assert.strictEqual(await page.inputValue('#bondDrawdownPct'), '0', 'the field reads 0 by default');
    const rows0 = await rowsJson(page);
    await page.click('#chartGroupHistBtn');
    const hist0 = await histSub(page);
    assert.strictEqual(await clauseHidden(page), true, 'the method clause is hidden at 0');
    assert.strictEqual((await reportRows(page)).length, 0, 'the printed report has no down-market row at 0');
    assert(!/below their peak/.test(await page.textContent('#chartViewNote')), 'the history note names no peak at 0');

    await setX(page, 10);
    assert.strictEqual(await rowsJson(page), rows0, 'the standard projection is unchanged at 10');
    const hist10 = await histSub(page);
    console.log(`history at 0: "${hist0}"; at 10: "${hist10}"`);
    assert.notStrictEqual(hist10, hist0, 'the historical figure differs at 10');
    assert.strictEqual(await page.$$eval('.bond-drawdown-clause', (els) => els.length === 2 && els.every((e) => !e.hidden)), true, 'both method clauses show at 10');
    assert(/more than 10% below their peak/.test(await page.textContent('#chartViewNote')), 'the history note names the 10% peak');
    const rep = await reportRows(page);
    assert.strictEqual(rep.length, 1, 'the printed report shows the down-market row at 10');
    assert(/10%/.test(rep[0]), 'the row names 10%: ' + rep[0]);

    // Undo restores 0 (the change closed its entry, so it is one undo step).
    await page.click('#undoBtn');
    await page.evaluate(() => { window.__test_flushRender(); window.__test_flushVerdictHist(); });
    assert.strictEqual(await page.inputValue('#bondDrawdownPct'), '0', 'Undo restores 0');
    assert.strictEqual(await histSub(page), hist0, 'the history figure is back at 0');
    assert.strictEqual(await clauseHidden(page), true, 'the method clause hides again');
    assert.deepStrictEqual(errors, [], 'no page errors');
    await page.context().close();

    // A phone: no horizontal overflow with the field present.
    const m = await open(browser, { width: 390, height: 844 });
    // The field sits in a closed group at phone width: open the group so the field is laid out, then edit it through its own events.
    await m.page.$eval('#bondDrawdownPct', (el) => { el.closest('details').open = true; });
    await m.page.$eval('#bondDrawdownPct', (el) => { el.value = '10'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
    await m.page.evaluate(() => window.__test_flushRender());
    assert.strictEqual(await m.page.$$eval('.bond-drawdown-clause', (els) => els.length === 2 && els.every((e) => e.hidden)), false, 'the method clause shows on the phone with 10 set');
    assert.strictEqual(await m.page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'no horizontal overflow at 390x844');
    assert.deepStrictEqual(m.errors, [], 'no page errors on the phone');
    console.log('bond trigger UI: ok');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
