// Months PR 3: a later loan's start month, the rent-then-buy purchase month and the payoff lines, in both planners. The month
// select shows only on a fixed-term row with a future start age; July stores startMonth 7 and halves a 0% loan's start-year
// payments; the payoff line names the last payment's month and moves with extra principal; the buy month select stores buyMonth
// and changes the purchase year's housing; the mortgage hints name months (a 100% down payment: no mortgage balance); export
// and import keep both keys; nothing overflows at 390 x 844. Run: npm run build, then node test_loan_months.js
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');
const assert = require('assert');
const fs = require('fs');

const PLANNERS = [{ file: 'Planner_US.html' }, { file: 'Planner_Canada.html' }];
const MONTH_YEAR = /^Paid off [A-Z][a-z]{2} \d{4} \(age \d+\)$/;

async function run(browser, { file }) {
  const tag = file.replace('.html', '');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  await page.evaluate(() => document.querySelectorAll('details.group').forEach((d) => (d.open = true)));
  const flush = () => page.evaluate(() => window.__test_flushRender());
  const setNum = async (id, v) => {
    await page.fill(id, String(v));
    await flush();
  };
  const click = async (id) => {
    await page.evaluate((i) => document.getElementById(i).click(), id);
    await flush();
  };
  const select = async (id, v) => {
    await page.selectOption(id, v);
    await flush();
  };
  const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__test_getState())));
  const rowAt = (i) => page.evaluate((k) => ({ ...window.fireProjectionRows[k] }), i);
  const monthShown = () => page.evaluate(() => document.getElementById('loan0StartMonth').closest('[data-dyn-wrap]').hidden === false);
  const note = page.locator('#loanFields [data-dyn-k="loanPayoffNote"]');
  const text = (id) => page.evaluate((i) => document.getElementById(i).textContent, id);

  const a0 = Number(await page.inputValue('#ageA'));
  const Y = await page.evaluate(() => new Date().getFullYear());
  await setNum('#inflation', 0);

  // ---- A later fixed-term loan ----
  await page.evaluate(() => document.querySelector('[data-dyn-add="loans"]').click());
  await page.waitForSelector('#loan0StartMonth', { state: 'attached' });
  assert.strictEqual(await monthShown(), false, tag + ': month hidden with a blank start age');
  await setNum('#loan0StartAge', a0);
  assert.strictEqual(await monthShown(), false, tag + ': month hidden with a start age at today\'s age');
  await setNum('#loan0StartAge', a0 + 2);
  assert.strictEqual(await monthShown(), true, tag + ': month shown with a later start age');
  assert.deepStrictEqual(
    (await page.$$eval('#loan0StartMonth option', (os) => os.map((o) => [o.value, o.textContent]))).slice(0, 2),
    [['', 'January'], ['2', 'February']],
    tag + ': month options',
  );
  await setNum('#loan0Principal', 12000);
  await setNum('#loan0Term', 1);
  await setNum('#loan0Rate', 0);
  const jan = (await rowAt(2)).loanPayment;
  assert.strictEqual(jan, 12000, tag + ': January start pays the whole 12,000 in the start year');
  assert(!('startMonth' in (await st()).loans[0]), tag + ': no startMonth key by default');
  assert(await note.isVisible(), tag + ': the payoff line shows');
  assert.strictEqual((await note.textContent()).trim(), `Paid off Dec ${Y + 2} (age ${a0 + 2})`, tag + ': January start: paid off in December');

  await select('#loan0StartMonth', '7');
  assert.strictEqual((await st()).loans[0].startMonth, 7, tag + ': July stores startMonth 7');
  assert.strictEqual((await rowAt(2)).loanPayment, jan / 2, tag + ': July start pays exactly half in the start year');
  assert.strictEqual((await rowAt(3)).loanPayment, jan / 2, tag + ': the rest the next year');
  const july = (await note.textContent()).trim();
  assert.match(july, MONTH_YEAR, tag + ': the payoff line pattern');
  assert.strictEqual(july, `Paid off Jun ${Y + 3} (age ${a0 + 3})`, tag + ': July start: paid off the next June');
  await setNum('#loan0Extra', 500);
  const extra = (await note.textContent()).trim();
  assert.match(extra, MONTH_YEAR, tag + ': the payoff line pattern with extra');
  assert.notStrictEqual(extra, july, tag + ': extra principal moves the payoff');

  await select('#loan0Type', 'revolving');
  assert.strictEqual(await monthShown(), false, tag + ': month hidden on a revolving row');
  assert(await note.isHidden(), tag + ': the payoff line hidden on a revolving row');
  await select('#loan0Type', 'amortized');
  assert.strictEqual(await monthShown(), true, tag + ': month back on a fixed-term row');

  // ---- Rent then buy ----
  await click('buyLaterBtn');
  await setNum('#buyAge', a0 + 3);
  assert.strictEqual(await page.inputValue('#buyMonth'), '', tag + ': buy month blank by default');
  assert.strictEqual((await page.$$eval('#buyMonth option', (os) => os.map((o) => o.textContent))).join(','),
    'January,February,March,April,May,June,July,August,September,October,November,December', tag + ': buy month options');
  await select('#buyMonth', '');
  assert(!('buyMonth' in (await st())), tag + ': the blank option stores no buyMonth');
  const housingJan = (await rowAt(3)).housing;
  assert((await text('buyPayoffHint')).startsWith(`Mortgage starts Jan ${Y + 3} (age ${a0 + 3}); `), tag + ': January start hint');
  await select('#buyMonth', '7');
  assert.strictEqual((await st()).buyMonth, 7, tag + ': July stores buyMonth 7');
  assert.notStrictEqual((await rowAt(3)).housing, housingJan, tag + ': the buy month changes the purchase year\'s housing');
  // 0% over 1 year from July of the buy year: 12 payments, the last in June of the next year.
  await setNum('#mortgageRate', 0);
  await setNum('#buyTerm', 1);
  assert.strictEqual(
    await text('buyPayoffHint'),
    `Mortgage starts Jul ${Y + 3} (age ${a0 + 3}); paid off Jun ${Y + 4} (age ${a0 + 4})`,
    tag + ': the purchase hint',
  );
  await click('buyCashBtn');
  assert.strictEqual(await text('buyPayoffHint'), `Purchased for cash in Jul ${Y + 3} (age ${a0 + 3})`, tag + ': the cash hint');
  await click('buyMortgageBtn');
  // A 100% down payment borrows nothing: no mortgage to start.
  const down = await page.inputValue('#buyDownPct');
  await page.evaluate(() => {
    const e = document.getElementById('buyDownPct');
    e.value = '100';
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await flush();
  assert.strictEqual(await text('buyPayoffHint'), `Purchased in Jul ${Y + 3} (age ${a0 + 3}), no mortgage balance`, tag + ': the 100% down hint');
  await page.evaluate((v) => {
    const e = document.getElementById('buyDownPct');
    e.value = v;
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  }, down);
  await flush();

  // ---- Own: the mortgage hint ----
  await click('ownBtn');
  assert.strictEqual(await text('buyPayoffHint'), '', tag + ': no purchase hint when owning');
  // 24,000 at 0% over 2 years (the rate set above), from January: 1,000 a month, the last in December of next year.
  await setNum('#mortgagePrincipal', 24000);
  await setNum('#mortgage', 24000);
  await setNum('#mortgageYears', 2);
  assert.strictEqual(await text('payoffHint'), `Paid off Dec ${Y + 1} (age ${a0 + 1})`, tag + ': the mortgage hint');
  await setNum('#mortgage', 0);
  assert.strictEqual(await text('payoffHint'), 'No mortgage balance', tag + ': no balance');

  // ---- Export, change, import: both keys come back ----
  await page.evaluate(() => document.getElementById('saveScenarioBtn').click());
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.querySelector('[data-export]').click())]);
  const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  const saved = exported.state ?? exported;
  assert.strictEqual(saved.buyMonth, 7, tag + ': the export carries buyMonth');
  assert.strictEqual(saved.loans[0].startMonth, 7, tag + ': the export carries the loan startMonth');
  await select('#loan0StartMonth', '');
  await click('buyLaterBtn');
  await select('#buyMonth', '');
  assert(!('buyMonth' in (await st())) && !('startMonth' in (await st()).loans[0]), tag + ': both keys cleared');
  const loads = await page.evaluate(() => document.querySelectorAll('[data-load]').length);
  await page.setInputFiles('#importScenarioInput', await download.path());
  await page.waitForFunction((n) => document.querySelectorAll('[data-load]').length === n + 1, loads);
  await page.evaluate(() => [...document.querySelectorAll('[data-load]')].pop().click());
  await flush();
  const back = await st();
  assert.strictEqual(back.buyMonth, 7, tag + ': import keeps buyMonth');
  assert.strictEqual(back.loans[0].startMonth, 7, tag + ': import keeps the loan startMonth');
  assert.strictEqual(await page.inputValue('#loan0StartMonth'), '7', tag + ': the loan select shows July');
  await click('buyLaterBtn');
  assert.strictEqual(await page.inputValue('#buyMonth'), '7', tag + ': the buy select shows July');

  // ---- Mobile ----
  await page.setViewportSize({ width: 390, height: 844 });
  assert.strictEqual(
    await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth),
    false,
    tag + ': no horizontal overflow at 390 x 844',
  );
  assert.deepStrictEqual(errors, [], tag + ': no page errors');
  await ctx.close();
  console.log(tag + ': ok');
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const p of PLANNERS) await run(browser, p);
  } finally {
    await browser.close();
  }
  console.log('test_loan_months: all passed');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
