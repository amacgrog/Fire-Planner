// Fractional retirement age UI check (CI: `npm run test:ui`), both planners: with retireAgeA 60.5 (a retirement year of 5.5; rows
// carry whole years) the "at retirement" figures read the row of the year retirement falls in, row 5 (the old exact lookup missed
// and read year 0, "when retired at age 55"): the retirement assets and net worth tiles and their line, the printed report's two
// rows, and (US) the scenario comparison's metrics. A whole age of 60 reads row 5 too. Run: node test_fractional_retirement.js
// (after npm run build)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const PLANNERS = [
  {
    name: 'US', file: 'Planner_US.html', key: 'fireCouplePlanner.massachusettsOffline.v1',
    accounts: { tradIraA: 0, trad401kA: 800000, rothIraA: 200000, roth401kA: 0, stateTax: 'tx' },
  },
  {
    name: 'Canada', file: 'Planner_Canada.html', key: 'fireCouplePlanner.canadaOffline.v1',
    accounts: { rrspA: 800000, tfsaA: 200000, province: 'on' },
  },
];
// A synthetic single person, 55, retiring in five and a half years.
const base = (p, over) => ({
  singlePerson: true, ageA: 55, retireAgeA: 60.5, lifeExpectancyA: 90, incomeA: 120000, taxable: 400000, cash: 40000,
  spending: 60000, bondYears: 5, bondStart: 'build', ...p.accounts, ...over,
});
// A compact figure ("$1.8M", "$552.2K", "$0") is rounded to its last digit: the check allows half of it.
const compactNear = (t, want, what) => {
  const m = /^\$([\d.]+)([KM]?)$/.exec(t);
  assert(m, what + ': a compact figure: ' + t);
  const unit = m[2] === 'M' ? 1e6 : m[2] === 'K' ? 1e3 : 1, step = unit * Math.pow(10, -(m[1].split('.')[1] || '').length);
  assert(Math.abs(Number(m[1]) * unit - want) <= step / 2 + 1, `${what}: ${t} vs ${Math.round(want)}`);
};
// "$1,234,567" to dollars.
const fullDollars = (t) => Number(t.replace(/[^0-9]/g, ''));

(async () => {
  const browser = await chromium.launch();
  try {
    for (const p of PLANNERS) {
      for (const age of [60.5, 60]) {
        const n = `${p.name} at ${age}: `;
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 } }),
          page = await context.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [p.key, JSON.stringify({ state: base(p, { retireAgeA: age }), mode: 'real' })]);
        await page.goto('file://' + path.resolve(__dirname, 'dist', p.file));
        await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function');
        const t = await page.evaluate(() => {
          window.__test_flushRender();
          const infl = Number(document.getElementById('inflation').value) / 100,
            real = (r, v) => v / (r.cumFactor ?? Math.pow(1 + infl, r.year)),
            r5 = window.fireProjectionRows.find((r) => r.year === 5),
            r4 = window.fireProjectionRows.find((r) => r.year === 4); // the day retirement starts: year 4's end balances at year 5's prices
          return {
            assets: document.getElementById('retireAssets').textContent, nw: document.getElementById('retireNW').textContent,
            sub: document.getElementById('retireAssetsSub').textContent, investable: real(r5, r4.investable), total: real(r5, r4.total),
            metrics: typeof window.__test_scenarioMetrics === 'function' ? window.__test_scenarioMetrics(window.__test_getState()) : null, // US only
          };
        });
        compactNear(t.assets, t.investable, n + 'the retirement assets tile is the balance as year 5 starts');
        compactNear(t.nw, t.total, n + 'the net worth tile is the balance as year 5 starts');
        assert.strictEqual(t.sub, "when you retire at age 60, before that year's costs", n + 'the tile line names row 5 age');
        // the printed report (window.print stubbed): the two "at retirement" rows, to the dollar
        await page.evaluate(() => { window.print = () => {}; });
        await page.click('#printReportBtn');
        const cells = await page.$$eval('#printReport tr', (trs) => Object.fromEntries(trs.map((tr) => [...tr.cells].map((c) => c.textContent)).filter((c) => c.length === 2)));
        assert(Math.abs(fullDollars(cells['Investable assets at retirement']) - t.investable) <= 1, `${n}the report's investable row is the balance as year 5 starts: ${cells['Investable assets at retirement']}`);
        assert(Math.abs(fullDollars(cells['Net worth at retirement']) - t.total) <= 1, `${n}the report's net worth row is the balance as year 5 starts: ${cells['Net worth at retirement']}`);
        // US: the scenario comparison's metrics read the same row (a written-out tolerance of a cent for the round trip)
        assert.strictEqual(t.metrics !== null, p.name === 'US', n + 'the scenario comparison hook is there in the US only');
        if (t.metrics) {
          assert(Math.abs(t.metrics.investableAtRetirement - t.investable) <= 0.01, `${n}the comparison's investable is the balance as year 5 starts: ${t.metrics.investableAtRetirement}`);
          assert(Math.abs(t.metrics.netWorthAtRetirement - t.total) <= 0.01, `${n}the comparison's net worth is the balance as year 5 starts: ${t.metrics.netWorthAtRetirement}`);
        }
        assert.deepStrictEqual(errors, [], n + 'page errors');
        console.log(`${n}ok (investable as year 5 starts ${Math.round(t.investable)})`);
        await context.close();
      }
      // A retirement within the year at a fractional age (55.5, a retirement year of 0.5) is a retire-now plan: the build note shows
      // (Canada tested retirementYear === 0 and hid it); a retirement next year (56) has no note.
      for (const [age, shown] of [[55.5, true], [56, false]]) {
        const n = `${p.name} at ${age}: `;
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 } }),
          page = await context.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [p.key, JSON.stringify({ state: base(p, { retireAgeA: age }), mode: 'real' })]);
        await page.goto('file://' + path.resolve(__dirname, 'dist', p.file));
        await page.waitForFunction(() => Array.isArray(window.fireProjectionRows) && typeof window.__test_flushRender === 'function');
        const note = await page.evaluate(() => {
          window.__test_flushRender();
          const el = document.getElementById('bondStartNote');
          return { hidden: el.hidden, text: el.textContent };
        });
        assert.strictEqual(note.hidden, !shown, `${n}the build note is ${shown ? 'shown' : 'hidden'}`);
        if (shown) assert(note.text.startsWith('You retire this year'), `${n}the note: ${note.text}`);
        assert.deepStrictEqual(errors, [], n + 'page errors');
        console.log(`${n}ok (build note ${shown ? 'shown' : 'hidden'})`);
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log('test_fractional_retirement: ok');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
