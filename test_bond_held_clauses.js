// Bond reserve Step 6 UI check (CI: `npm run test:ui`): the clauses that qualify the shared "kept at that size", "no glide path"
// and "refilled" statements are hidden with the glide and the cap at 0, shown while each is on, and the scenario tip names them;
// the same on the Canada page (V153).
// Run: node test_bond_held_clauses.js (after npm run build)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const KEY = 'fireCouplePlanner.massachusettsOffline.v1';
const HH = { singlePerson: true, ageA: 40, retireAgeA: 60, lifeExpectancyA: 95, incomeA: 100000, spending: 40000, tenure: 'rent', rent: 1500,
  trad401kA: 700000, rothIraA: 300000, taxable: 200000, cash: 40000, stateTax: 'tx', bondYears: 2, bondStart: 'build', bondGlideYears: 0, bondCapPct: 0, bondDrawdownPct: 0 };

const shown = (page, sel) => page.$$eval(sel, (els) => els.map((e) => !e.hidden));
// Types the values like a user: fill (input), then change, then the renders.
const edit = async (page, patch) => {
  for (const [id, v] of Object.entries(patch)) {
    await page.locator('#' + id).fill(String(v));
    await page.locator('#' + id).dispatchEvent('change');
  }
  await page.evaluate(() => window.__test_flushRender());
};

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext()).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ state: HH, mode: 'real' })]);
    await page.goto('file://' + path.resolve(__dirname, 'dist', 'Planner_US.html'));
    await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function');
    await page.evaluate(() => window.__test_flushRender());
    assert.deepStrictEqual(await shown(page, '.bond-held-glide-clause'), [false], 'glide clause hidden at 0');
    assert.deepStrictEqual(await shown(page, '.bond-held-cap-clause'), [false], 'cap clause hidden at 0');
    await edit(page, { bondGlideYears: 5 });
    assert.deepStrictEqual(await shown(page, '.bond-held-glide-clause'), [true], 'glide clause shows with a glide');
    assert.deepStrictEqual(await shown(page, '.bond-held-cap-clause'), [false], 'cap clause still hidden');
    await edit(page, { bondGlideYears: 0, bondCapPct: 20 });
    assert.deepStrictEqual(await shown(page, '.bond-held-glide-clause'), [false], 'glide clause hides again');
    assert.deepStrictEqual(await shown(page, '.bond-held-cap-clause'), [true], 'cap clause shows with a cap');
    await edit(page, { bondYears: 0 });
    assert.deepStrictEqual(await shown(page, '.bond-held-cap-clause'), [false], 'cap clause hidden with no reserve');
    const tip = await page.getAttribute('#marketScenarioCard .ms-label .info-tip', 'data-tip');
    assert(/With a glide set/.test(tip) && /With a cap set/.test(tip), 'the scenario tip names the glide and the cap');
    assert.deepStrictEqual(errors, [], 'no page errors');
    await page.context().close();

    const ca = await (await browser.newContext()).newPage();
    const caErrors = [];
    ca.on('pageerror', (e) => caErrors.push(e.message));
    await ca.goto('file://' + path.resolve(__dirname, 'dist', 'Planner_Canada.html'));
    await ca.waitForFunction(() => Array.isArray(window.fireProjectionRows));
    await ca.waitForFunction(() => typeof window.__test_flushRender === 'function');
    await edit(ca, { bondYears: 2, bondGlideYears: 0, bondCapPct: 0 });
    assert.deepStrictEqual(await shown(ca, '.bond-held-glide-clause'), [false], 'Canada: glide clause hidden at 0');
    assert.deepStrictEqual(await shown(ca, '.bond-held-cap-clause'), [false], 'Canada: cap clause hidden at 0');
    await edit(ca, { bondGlideYears: 5 });
    assert.deepStrictEqual(await shown(ca, '.bond-held-glide-clause'), [true], 'Canada: glide clause shows with a glide');
    assert.deepStrictEqual(await shown(ca, '.bond-held-cap-clause'), [false], 'Canada: cap clause still hidden');
    await edit(ca, { bondGlideYears: 0, bondCapPct: 20 });
    assert.deepStrictEqual(await shown(ca, '.bond-held-glide-clause'), [false], 'Canada: glide clause hides again');
    assert.deepStrictEqual(await shown(ca, '.bond-held-cap-clause'), [true], 'Canada: cap clause shows with a cap');
    const caTip = await ca.getAttribute('#marketScenarioCard .ms-label .info-tip', 'data-tip');
    assert(/With a glide set/.test(caTip) && /With a cap set/.test(caTip), 'Canada: the scenario tip names the glide and the cap');
    assert.deepStrictEqual(caErrors, [], 'no Canada page errors');
    console.log('bond held clauses UI: ok');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
