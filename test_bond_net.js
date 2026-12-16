// Bond reserve Step 5 UI check (CI: `npm run test:ui`), US only: "Size the bonds on" (gross / net) and "Cap the bonds at (% of savings)"
// exist at their defaults (gross, 0, visible even at a reserve of 0 years); net sizing changes the standard projection rows and the
// readout says "net"; a cap that binds changes the rows and the readout says "Capped"; the printed report shows its rows only when
// set; Undo restores each; the claiming card ends its lines with the net-sizing note under net with a reserve, and not under gross or
// with no reserve (decision 15); nothing overflows at 390x844.
// Run: node test_bond_net.js (after npm run build)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const KEY = 'fireCouplePlanner.massachusettsOffline.v1';
const HH = {
  singlePerson: false, ageA: 60, ageB: 58, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 95, lifeExpectancyB: 95, incomeA: 0, incomeB: 0,
  spending: 80000, tenure: 'rent', rent: 1500, tradIraA: 0, trad401kA: 800000, tradIraB: 0, trad401kB: 400000, rothIraA: 200000, roth401kA: 0,
  taxable: 400000, cash: 40000, stateTax: 'tx', ssMonthlyA: 3000, ssStartAgeA: 62, ssMonthlyB: 1500, ssStartAgeB: 62,
  bondYears: 5, bondStart: 'build', bondGlideYears: 0, bridgeBondYears: 0, returnRate: 6, inflation: 3,
};

async function open(browser, viewport, state = HH) {
  const page = await (await browser.newContext({ viewport })).newPage();
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ state, mode: 'real' })]);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, 'dist', 'Planner_US.html'));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function');
  return { page, errors };
}
const rowsJson = (page) => page.evaluate(() => (window.__test_flushRender(), JSON.stringify(window.fireProjectionRows)));
const readout = (page) => page.evaluate(() => (window.__test_flushRender(), document.getElementById('bondLadderSub').textContent));
async function setCap(page, v) {
  await page.locator('#bondCapPct').fill(String(v));
  await page.locator('#bondCapPct').dispatchEvent('change');
  await page.evaluate(() => window.__test_flushRender());
}
const reportRows = async (page) => {
  await page.evaluate(() => { window.print = () => {}; });
  await page.click('#printReportBtn');
  return page.evaluate(() => [...document.querySelectorAll('#printReport tr')].map((tr) => tr.textContent).filter((t) => /Bonds sized on|Bond cap/.test(t)));
};
const undo = async (page) => { await page.click('#undoBtn'); await page.evaluate(() => window.__test_flushRender()); };

(async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser, { width: 1280, height: 900 });
    assert.strictEqual(await page.inputValue('#bondCapPct'), '0', 'the cap reads 0 by default');
    assert.strictEqual(await page.getAttribute('#bondSizeGrossBtn', 'aria-checked'), 'true', 'gross is the default sizing');
    assert.strictEqual(await page.getAttribute('#bondSizeNetBtn', 'aria-checked'), 'false');
    const rows0 = await rowsJson(page), sub0 = await readout(page);
    assert(/projected costs funded/.test(sub0) && !/net|Capped/.test(sub0), 'the gross readout is the old one: ' + sub0);
    assert.strictEqual((await reportRows(page)).length, 0, 'the printed report has neither row by default');

    await page.click('#bondSizeNetBtn');
    const rowsNet = await rowsJson(page), subNet = await readout(page);
    assert.notStrictEqual(rowsNet, rows0, 'net sizing changes the standard rows');
    assert(/projected net costs funded/.test(subNet), 'the net readout says net: ' + subNet);
    assert.strictEqual(await page.getAttribute('#bondSizeNetBtn', 'aria-checked'), 'true');
    assert.strictEqual((await reportRows(page)).length, 1, 'the printed report shows the sizing row under net');
    await undo(page);
    assert.strictEqual(await rowsJson(page), rows0, 'Undo restores gross');
    assert.strictEqual(await page.getAttribute('#bondSizeGrossBtn', 'aria-checked'), 'true');

    await setCap(page, 10);
    const rowsCap = await rowsJson(page), subCap = await readout(page);
    assert.notStrictEqual(rowsCap, rows0, 'a binding cap changes the standard rows');
    assert(/^Capped at 10% of savings/.test(subCap), 'the readout names the cap: ' + subCap);
    const yrs = (t) => Number(/(\d+\.\d)(?: of \d+)? years/.exec(t)[1]);
    assert(yrs(subCap) < yrs(sub0), `the capped years (${subCap}) are below the uncapped (${sub0})`);
    const rep = await reportRows(page);
    assert.strictEqual(rep.length, 1, 'the printed report shows the cap row');
    assert(/10%/.test(rep[0]), 'the row names 10%: ' + rep[0]);
    await undo(page);
    assert.strictEqual(await page.inputValue('#bondCapPct'), '0', 'Undo restores 0');
    assert.strictEqual(await rowsJson(page), rows0, 'Undo restores the rows');

    // Visible at a reserve of 0 years.
    await page.locator('#bondYears').fill('0');
    await page.locator('#bondYears').dispatchEvent('change');
    await page.evaluate(() => window.__test_flushRender());
    assert(await page.isVisible('#bondCapPct') && await page.isVisible('#bondSizeNetBtn'), 'both fields stay visible at 0 years');
    assert.deepStrictEqual(errors, [], 'no page errors');

    // Net ladder of 0: benefits cover the spending in every reserve year.
    const rich = await open(browser, { width: 1280, height: 900 }, { ...HH, spending: 20000, ssMonthlyA: 4000, ssMonthlyB: 2000, ssStartAgeA: 60, ssStartAgeB: 60 });
    await rich.page.click('#bondSizeNetBtn');
    const zero = await readout(rich.page);
    assert(/cover your spending in the reserve's years from retirement: no reserve is bought at retirement/.test(zero), 'the zero-target sentence: ' + zero);
    assert.deepStrictEqual(rich.errors, [], 'no page errors at a net ladder of 0');

    // The same, with a bridge and owned brokerage bonds the bridge holds (below its target): not called stocks, not "the reserve is 0".
    const bridge = await open(browser, { width: 1280, height: 900 }, { ...HH, ageA: 62, ageB: 55, retireAgeA: 62, retireAgeB: 55, spending: 20000, ssMonthlyA: 4000, ssMonthlyB: 0, ssStartAgeA: 62, bridgeBondYears: 2, bondNowTaxablePct: 5 });
    await bridge.page.click('#bondSizeNetBtn');
    await bridge.page.evaluate(() => window.__test_flushRender());
    const owned = await bridge.page.textContent('#bondNowTaxablePctReadout');
    assert(/in bonds/.test(owned) && !/counted as stocks|reserve is 0/.test(owned), 'bridge-held owned bonds are not called stocks: ' + owned);
    assert.deepStrictEqual(bridge.errors, [], 'no page errors with a bridge');

    // The claiming card (decision 15): under net sizing with a reserve its lines end with the note; under gross, or with no reserve,
    // it is absent and the lines are the gross ones.
    const BOND_NOTE = 'Your bond reserve stays sized on expenses less Social Security and pensions in every choice: a later claim holds a larger reserve in the years before its benefits start.';
    const claim = await open(browser, { width: 1280, height: 900 }, { ...HH, singlePerson: true, ageA: 62, retireAgeA: 62, ssMonthlyA: 2000, ssBenefitBasisA: 'pia', ssStartAgeA: 62, bondSizing: 'net' });
    const claimLines = (p) => p.evaluate(() => {
      document.getElementById('claimingCard').open = true;
      window.__test_flushRender();
      window.__test_flushClaimSearch();
      const s = window.__test_claimingCard();
      return { status: s.status, fresh: s.fresh, lines: s.lines };
    });
    const net = await claimLines(claim.page);
    assert(net.status === 'ok' && net.fresh, 'the claiming card searched: ' + JSON.stringify(net));
    assert.strictEqual(net.lines[net.lines.length - 1], BOND_NOTE, 'the note ends the lines under net: ' + JSON.stringify(net.lines));
    await claim.page.click('#bondSizeGrossBtn');
    const gross = await claimLines(claim.page);
    assert(gross.status === 'ok' && gross.fresh, 'the claiming card searched under gross');
    assert(!gross.lines.includes(BOND_NOTE), 'no note under gross: ' + JSON.stringify(gross.lines));
    assert.deepStrictEqual(net.lines.slice(0, -1), gross.lines, 'the other lines are the gross ones');
    await claim.page.click('#bondSizeNetBtn');
    await claim.page.locator('#bondYears').fill('0');
    await claim.page.locator('#bondYears').dispatchEvent('change');
    const none = await claimLines(claim.page);
    assert(none.status === 'ok' && none.fresh && none.lines.length > 0, 'the claiming card searched with no reserve: ' + JSON.stringify(none));
    assert(!none.lines.includes(BOND_NOTE), 'no note under net with no reserve');
    assert.deepStrictEqual(claim.errors, [], 'no page errors on the claiming card');

    const m = await open(browser, { width: 390, height: 844 });
    await m.page.evaluate(() => { document.getElementById('workspace').setAttribute('data-mobile-view', 'inputs'); document.getElementById('bondCapPct').closest('details').open = true; document.getElementById('bondSizeNetBtn').click(); });
    await setCap(m.page, 10);
    const fit = await m.page.evaluate(() => { const vw = document.documentElement.clientWidth; return ['bondSizeNetBtn', 'bondCapPct'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { id, ok: r.width > 0 && r.left >= 0 && r.right <= vw + 0.5 }; }); });
    for (const b of fit) assert(b.ok, b.id + ' fits at 390px');
    assert.strictEqual(await m.page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'no horizontal scroll at 390x844');
    assert.deepStrictEqual(m.errors, [], 'no page errors on mobile');
    console.log('test_bond_net: ok');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
