// Price when I buy (rent then buy, both planners; CI: `npm run test:ui`): the two buttons move the choice and the buy year's
// purchase price, the choice survives an autosave reload, and the 390x844 layout does not overflow.
//   node test_buy_price_basis.js
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');
const assert = require('assert');

const PLANNERS = [
  { key: 'US', file: 'Planner_US.html' },
  { key: 'Canada', file: 'Planner_Canada.html' },
];

// The price paid in the buy year (the row's housing figure), read after the render has settled.
async function buyYearHousing(page) {
  return page.evaluate(() => {
    window.__test_flushRender();
    const buyAge = window.__test_getState().buyAge;
    return window.fireProjectionRows.find((r) => r.age === buyAge).housing;
  });
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const p of PLANNERS) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('file://' + plannerPath(p.file));
      await page.locator('#buyLaterBtn').waitFor({ state: 'attached' });
      // The first-run wizard can cover the controls, so click through the DOM.
      await page.evaluate(() => document.getElementById('buyLaterBtn').click());
      // A button alone is not a personalizing edit (the first-run banner waits for an input), so the first-run gate (src/shared/ui/plans/saved-plan.js, hasPersonalizedData) would skip the autosave without one real field edit.
      await page.fill('#buyAge', '50');
      assert.strictEqual(await page.getAttribute('#buyMarketBtn', 'aria-checked'), 'true', `[${p.key}] starts on follows home prices`);
      assert.strictEqual(await page.getAttribute('#buyBudgetBtn', 'aria-checked'), 'false', `[${p.key}] budget off at the start`);
      const market = await buyYearHousing(page);
      assert.ok(market > 0, `[${p.key}] a purchase is priced in the buy year`);

      await page.evaluate(() => document.getElementById('buyBudgetBtn').click());
      assert.strictEqual(await page.getAttribute('#buyBudgetBtn', 'aria-checked'), 'true', `[${p.key}] budget checked`);
      assert.strictEqual(await page.getAttribute('#buyMarketBtn', 'aria-checked'), 'false', `[${p.key}] market unchecked`);
      assert.strictEqual(await page.evaluate(() => window.__test_getState().buyPriceBasis), 'budget', `[${p.key}] state follows`);
      const budget = await buyYearHousing(page);
      assert.ok(budget < market, `[${p.key}] the budget price (${budget}) is below the market one (${market}): 3% appreciation over 2.5% inflation`);

      // Autosave round trip (the write is debounced 250 ms and flushed on pagehide, which the reload fires).
      await page.reload();
      await page.locator('#buyBudgetBtn').waitFor({ state: 'attached' });
      assert.strictEqual(await page.evaluate(() => window.__test_getState().buyPriceBasis), 'budget', `[${p.key}] the choice survives a reload`);
      assert.strictEqual(await page.getAttribute('#buyBudgetBtn', 'aria-checked'), 'true', `[${p.key}] the button repopulates`);

      // Back to the default.
      await page.evaluate(() => document.getElementById('buyMarketBtn').click());
      assert.strictEqual(await buyYearHousing(page), market, `[${p.key}] market restores the first price`);

      // Mobile width.
      await page.setViewportSize({ width: 390, height: 844 });
      assert.strictEqual(
        await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth),
        false,
        `[${p.key}] no horizontal overflow at 390x844`,
      );
      assert.deepStrictEqual(errors, [], `[${p.key}] no page errors`);
      await ctx.close();
      console.log(`PASS ${p.key}`);
    }
  } catch (e) {
    console.error('FAIL', e.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
