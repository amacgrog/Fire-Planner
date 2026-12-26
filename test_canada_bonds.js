// Canada bond reserve settings UI check (CI: `npm run test:ui`): the sizing, cap, move to stocks, down-market, split, buy start and
// owned-bonds controls exist at the defaults that change nothing; each one changes the projection (the down-market setting: the
// historical run) and says so in the tile, the notes, the method panel or the printed report; Undo restores the plan; a plan that
// retires this year hides the buy start; nothing overflows at 390x844 with every readout showing.
// Run: node -r ./tests/helpers/show-all-sections.js test_canada_bonds.js (after npm run build)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const KEY = 'fireCouplePlanner.canadaOffline.v1';
const HH = {
  singlePerson: false, ageA: 55, ageB: 53, retireAgeA: 62, retireAgeB: 60, lifeExpectancyA: 92, lifeExpectancyB: 92, incomeA: 90000, incomeB: 70000,
  spending: 70000, tenure: 'rent', rent: 1500, rrspA: 500000, rrspB: 300000, tfsaA: 90000, tfsaB: 60000, taxable: 200000, cash: 40000, province: 'on',
  cppMonthlyA: 1100, cppMonthlyB: 900, bondYears: 4,
};
async function open(browser, viewport, state = HH) {
  const page = await (await browser.newContext({ viewport })).newPage();
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ state, mode: 'real' })]);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', 'Planner_Canada.html'));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function');
  assert.strictEqual(await page.inputValue('#ageA'), String(state.ageA), 'the saved household loaded');
  return { page, errors };
}
const rows = (page) => page.evaluate(() => (window.__test_flushRender(), JSON.stringify(window.fireProjectionRows)));
const text = (page, id) => page.evaluate((i) => (window.__test_flushRender(), document.getElementById(i).textContent), id);
const shown = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((el) => !el.hidden), sel);
async function set(page, id, v) {
  await page.evaluate(([i, x]) => {
    const el = document.getElementById(i);
    el.value = String(x);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    window.__test_flushRender();
  }, [id, v]);
}
const undo = async (page) => { await page.click('#undoBtn'); await page.evaluate(() => window.__test_flushRender()); };
const report = async (page) => {
  await page.evaluate(() => { window.print = () => {}; });
  await page.click('#printReportBtn');
  return page.evaluate(() => [...document.querySelectorAll('#printReport tr')].map((tr) => tr.textContent).filter((t) => /Bonds sized on|Bond cap|Bonds moved|Down market/.test(t)));
};
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

(async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser, { width: 1280, height: 900 });
    for (const [id, v] of [['bondCapPct', '0'], ['bondGlideYears', '0'], ['bondDrawdownPct', '0'], ['bondTradPct', '100'], ['bondBuyYears', '0'], ['bondNowTradPct', '0'], ['bondNowRothPct', '0'], ['bondNowTaxablePct', '0']])
      assert.strictEqual(await page.inputValue('#' + id), v, `${id} starts at ${v}`);
    for (const id of ['bondSizeGrossBtn', 'bondBuyRetireBtn', 'bondBuildBtn']) assert.strictEqual(await page.getAttribute('#' + id, 'aria-checked'), 'true', id + ' is the default');
    const rows0 = await rows(page), sub0 = await text(page, 'bondLadderSub');
    assert(/^4\.\d years of projected costs funded$/.test(sub0), sub0);
    assert.deepStrictEqual(await report(page), [], 'no extra report rows at the defaults');

    // Each control changes the projection, says so, and is undone.
    const check = async (label, act, seen) => {
      await act();
      assert.notStrictEqual(await rows(page), rows0, label + ' changes the projection');
      await seen();
      await undo(page);
      assert.strictEqual(await rows(page), rows0, label + ': Undo restores the plan');
    };
    await check('net sizing', () => page.click('#bondSizeNetBtn'), async () => {
      assert(/projected net costs funded/.test(await text(page, 'bondLadderSub')), await text(page, 'bondLadderSub'));
      assert.deepStrictEqual(await report(page), ['Bonds sized onExpenses less CPP, OAS and pensions']);
    });
    await check('the cap', () => set(page, 'bondCapPct', 10), async () => {
      assert(/^Capped at 10% of savings: \d\.\d of 4 years funded; \$\S+ is built before retirement and the rest moves to stocks at retirement$/.test(await text(page, 'bondLadderSub')), await text(page, 'bondLadderSub'));
      assert.deepStrictEqual(await shown(page, '.bond-held-cap-clause'), [true]);
    });
    await check('the move to stocks', () => set(page, 'bondGlideYears', 5), async () => {
      assert(/moves into stocks over 5 years/.test(await text(page, 'bondGlideMethodNote')));
      assert((await shown(page, '.bond-glide-clause, .bond-held-glide-clause')).every(Boolean));
    });
    await check('the split', () => set(page, 'bondTradPct', 40), async () => {
      assert.strictEqual(await text(page, 'bondTradPctOut'), '40% RRSP');
    });
    await check('buying now', () => page.click('#bondBuyNowBtn'), async () => {
      assert.strictEqual(await text(page, 'bondBuyYearsOut'), "the reserve's length (4 years)");
    });
    await check('buying over 2 years', () => set(page, 'bondBuyYears', 2), async () => {
      assert.strictEqual(await text(page, 'bondBuyYearsOut'), '2 years');
    });
    await check('the bonds owned now', () => set(page, 'bondNowTradPct', 10), async () => {
      assert(/^\$80,000 in bonds \(about \d\.\d years of your reserve\)$/.test(await text(page, 'bondNowTradPctReadout')), await text(page, 'bondNowTradPctReadout'));
    });
    await set(page, 'bondNowRothPct', 100);
    await set(page, 'bondNowTradPct', 100);
    assert(/above your reserve, counted as stocks/.test(await text(page, 'bondNowRothPctReadout')), await text(page, 'bondNowRothPctReadout'));
    await undo(page);
    await undo(page);
    assert.strictEqual(await rows(page), rows0);
    // The down-market setting: the projection's rows do not move, the clause and the report row show, the historical run does move.
    const hist = () => page.evaluate(() => JSON.stringify(window.__test_simulateHistorical((y) => window.__test_HIST[38 + y]).rows));
    const h0 = await hist();
    await set(page, 'bondDrawdownPct', 15);
    assert.strictEqual(await rows(page), rows0, 'the down-market setting does not touch the projection');
    assert.notStrictEqual(await hist(), h0, 'the down-market setting changes the historical runs');
    assert((await shown(page, '.bond-drawdown-clause')).every(Boolean));
    assert.deepStrictEqual(await report(page), ['Down marketStocks more than 15% below their peak (after inflation)']);
    await undo(page);
    // Held: no owned bonds, no buy start.
    await page.click('#bondHeldBtn');
    assert.deepStrictEqual(await shown(page, '#bondNowGroup, #bondBuyGroup'), [false, false]);
    assert.deepStrictEqual(errors, []);

    const now = await open(browser, { width: 1280, height: 900 }, { ...HH, retireAgeA: 55, retireAgeB: 53, incomeA: 0, incomeB: 0 });
    assert.deepStrictEqual(await shown(now.page, '#bondStartNote, #bondBuyGroup, #bondNowGroup'), [true, false, true], 'retiring now: no buy start, the owned bonds and the note show');
    assert.deepStrictEqual(now.errors, []);

    const phone = await open(browser, { width: 390, height: 844 }, { ...HH, bondSizing: 'net', bondCapPct: 5, bondGlideYears: 5, bondDrawdownPct: 10, bondTradPct: 0, bondBuyStart: 'now', bondNowTradPct: 100, bondNowRothPct: 100, bondNowTaxablePct: 100 });
    assert(/^Held \d+% RRSP/.test(await text(phone.page, 'bondSplitNote')), await text(phone.page, 'bondSplitNote'));
    await phone.page.evaluate(() => window.__test_openSection('assets'));
    assert(await phone.page.locator('#bondTradPct').isVisible(), 'the bond settings are on the screen');
    assert.strictEqual(await wide(phone.page), false, 'nothing overflows on a phone');
    assert.deepStrictEqual(phone.errors, []);
    if (process.env.SHOT) { await phone.page.evaluate(() => document.getElementById('bondYears').scrollIntoView()); await phone.page.screenshot({ path: process.env.SHOT }); await page.evaluate(() => document.getElementById('bondYears').scrollIntoView()); await page.screenshot({ path: process.env.SHOT + '.wide.png' }); }
    console.log('Canada bond settings OK');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
