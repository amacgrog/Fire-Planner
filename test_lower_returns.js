// UI check (CI: `npm run test:ui`) of the lower-return rates under the Historical and Monte Carlo success rates, both planners: the
// box and its first figure, the rates of the job against runs made here, a changed plan (no old rate stays), the path count, the
// other views, an unfinished plan, the job on its own timers, and no sideways scroll at 390 px.
//   node test_lower_returns.js
require('./tests/helpers/hold-guidance.js');
const { chromium } = require('playwright');
const path = require('path');

let pass = 0, fail = 0;
function ok(desc, cond, detail) {
  if (cond) pass++;
  else {
    fail++;
    console.log('FAIL: ' + desc + (detail !== undefined ? ' -- ' + JSON.stringify(detail).slice(0, 600) : ''));
  }
}

(async () => {
  const browser = await chromium.launch();
  for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
    const n = file + ': ';
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('file://' + path.resolve(__dirname, 'dist', file));
    await page.waitForFunction(() => typeof window.__test_flushLowerReturns === 'function');
    // A household near the edge, so that the rates differ.
    const plan = (spending) => page.evaluate((sp) => {
      window.__test_editState((s) => Object.assign(s, { singlePerson: true, ageA: 65, retireAgeA: 65, lifeExpectancyA: 90, taxable: 900000, tenure: 'rent', rent: 0, spending: sp }));
      window.__test_showState();
    }, spending);
    const click = (id) => page.evaluate((i) => document.getElementById(i).click(), id);
    const flush = () => page.evaluate(() => window.__test_flushLowerReturns());
    const box = (kind) => page.evaluate((k) => {
      const b = document.getElementById(k + 'LowerReturns');
      return { shown: b.offsetParent !== null, text: b.textContent, rates: [...b.querySelectorAll('b')].map((x) => x.textContent), top: document.getElementById(k + 'SuccessRate').textContent };
    }, kind);
    // The past starting years by hand, from the page's own record.
    const byHand = () => page.evaluate(() => [1, 2, 3].map((cut) => {
      const years = 25, H = window.__test_HIST, starts = H.length - years;
      let lasts = 0;
      for (let i = 0; i < starts; i++) if (!window.__test_simulateHistorical((y) => { const r = [...H[i + y]]; r[1] -= cut; return r; }).depletedAge) lasts++;
      return (lasts === starts ? 100 : Math.min(99, Math.floor((lasts / starts) * 100 + 1e-9))) + '%';
    }));

    await plan(75000);
    await click('chartGroupHistBtn');
    let b = await box('hist');
    ok(n + 'Historical: the box shows the rate itself and waits for the others', b.shown && b.rates.join() === [b.top, '…', '…', '…'].join(), b);
    await flush();
    b = await box('hist');
    ok(n + 'Historical: the three rates are the record with 1, 2 and 3 points less', b.rates[0] === b.top && b.rates.slice(1).join() === (await byHand()).join(), b);
    ok(n + 'the rates differ, so the check means something', new Set(b.rates).size > 1, b);

    // An edit while the job runs (the inputs change in place before any render), then taken back: the job's rates are the old plan's.
    await plan(78000);
    const spend = (sp) => page.evaluate((v) => window.__test_editState((s) => { s.spending = v; }), sp);
    await spend(200000);
    await flush();
    await spend(78000);
    await page.evaluate(() => window.__test_showState());
    await flush();
    const during = await box('hist');
    ok(n + 'an edit during the job does not reach its rates', during.rates.slice(1).join() === (await byHand()).join(), during);

    await plan(90000);
    const changed = await box('hist');
    ok(n + 'another plan: no rate of the old one stays', changed.rates.slice(1).join() === '…,…,…', changed);
    await flush();
    ok(n + 'and its own rates follow', (await box('hist')).rates.slice(1).join() === (await byHand()).join());
    await plan(75000);

    await click('chartGroupMcBtn');
    await click('mcPaths500Btn');
    await flush();
    const mc = await box('mc');
    const nums = mc.rates.map((r) => parseInt(r, 10));
    ok(n + 'Monte Carlo: four rates, falling', mc.shown && mc.rates[0] === mc.top && nums.every((x, i) => i === 0 || x <= nums[i - 1]) && nums[3] < nums[0], mc);
    ok(n + 'Monte Carlo: the Historical box is gone', !(await box('hist')).shown);
    const note = await page.textContent('#chartViewNote');
    ok(n + 'the note no longer promises realistic paths only', !/unrealistic/.test(note) && /can repeat/.test(note) && /lower returns/.test(note), note);
    await click('mcPaths1000Btn');
    ok(n + 'another path count is measured anew', (await box('mc')).rates.slice(1).join() === '…,…,…');

    // On its own timers.
    await page.evaluate(() => (globalThis.__testHoldGuidance = false));
    await click('mcPaths500Btn');
    ok(n + 'back to 500 paths: the finished rates are kept', (await box('mc')).rates.join() === mc.rates.join());
    await click('mcPaths2000Btn');
    await click('chartGroupHistBtn');
    ok(n + 'back to the past: kept too', !(await box('hist')).rates.includes('…'));
    await click('mcPaths1000Btn');
    await click('chartGroupMcBtn');
    await page.waitForFunction(() => /%.*%.*%.*%/.test([...document.querySelectorAll('#mcLowerReturns b')].map((x) => x.textContent).join(' ')), null, { timeout: 60000 });
    ok(n + 'the job finishes by itself', true);

    await page.setViewportSize({ width: 390, height: 844 });
    ok(n + '390 px: no sideways scroll', await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('plan-unfinished')));
    ok(n + 'an unfinished plan shows no rate', !(await box('mc')).shown);
    ok(n + 'no page error', errors.length === 0, errors);
    await page.close();
  }
  await browser.close();
  console.log(`test_lower_returns: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
