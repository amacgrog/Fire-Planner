// Months PR 1: the plan start month and the income before it, in both planners (src/shared/ui/inputs/plan-start-inputs.js).
// The keys are set-only: "Not set" and January store nothing, the before-start group and the withheld boxes show only while a
// month is set, an absent box shows its default, a month makes year 0 a stub (row.share and the cash-flow tooltip's months),
// the before-start amount reaches the year's tax and not its wages, export and import keep the keys, and nothing overflows at
// 390 x 844. Run: npm run build, then node test_plan_start_month.js
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');
const assert = require('assert');
const fs = require('fs');

const PLANNERS = [
  { file: 'Planner_US.html', ownBox: 'ssWithheldA' },
  { file: 'Planner_Canada.html', ownBox: 'cppOasWithheldA' },
];

const stateKeys = (page) => page.evaluate(() => window.__test_planStartKeys().filter((k) => k in window.__test_getState()));
const stateOf = (page, k) => page.evaluate((key) => window.__test_getState()[key], k);
const row0 = (page) => page.evaluate(() => ({ ...window.fireProjectionRows[0] }));
const hidden = (page, id) => page.evaluate((i) => document.getElementById(i).closest('[hidden]') !== null, id);
async function chooseMonth(page, value) {
  await page.selectOption('#planStartMonth', value);
  await page.evaluate(() => window.__test_flushRender());
}
// The cash-flow chart's bar i: the tooltip's header after a hover (test_cash_flow_chart.js's bar geometry).
async function barHeader(page, i) {
  const pt = await page.evaluate((idx) => {
    const c = document.getElementById('chart');
    c.scrollIntoView({ block: 'center' });
    const r = c.getBoundingClientRect(),
      n = window.fireProjectionRows.length,
      w = c.width / Math.min(2, window.devicePixelRatio || 1),
      sx = r.width / w;
    return { x: r.left + (66 + (idx + 0.5) * ((w - 84) / n)) * sx, y: r.top + 60 * sx };
  }, i);
  await page.mouse.move(pt.x, pt.y);
  await page.locator('#cashFlowTooltip b').first().waitFor();
  return page.locator('#cashFlowTooltip b').first().textContent();
}

async function run(browser, { file, ownBox }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_planStartKeys === 'function');
  await page.evaluate(() => document.querySelectorAll('details.group').forEach((d) => (d.open = true)));
  const tag = file.replace('.html', '');

  // No month: the group and the boxes are hidden, nothing is stored, year 0 is a whole year.
  assert(await hidden(page, 'preStartFields'), tag + ': before-start group hidden at first');
  assert(await hidden(page, 'pensionWithheldA') && (await hidden(page, ownBox)), tag + ': withheld boxes hidden at first');
  assert.deepStrictEqual(await stateKeys(page), [], tag + ': no plan start key at first');
  assert.strictEqual((await row0(page)).share, undefined, tag + ': no share without a month');
  const whole = await row0(page);

  // November: the group shows, the boxes show their defaults with their keys absent, year 0 is two months.
  await chooseMonth(page, '11');
  assert(!(await hidden(page, 'preStartFields')), tag + ': before-start group shown with a month');
  assert.deepStrictEqual(await stateKeys(page), ['planStartMonth'], tag + ': only the month stored');
  assert.strictEqual(await stateOf(page, 'planStartMonth'), 11, tag + ': the month is a number');
  assert(await page.isChecked('#pensionWithheldA'), tag + ': pension withheld box ticked when absent');
  assert(await page.isChecked('#preStartWithheldA'), tag + ': before-start withheld box ticked when absent');
  assert(!(await page.isChecked('#' + ownBox)), tag + ': ' + ownBox + ' unticked when absent');
  assert(await page.isVisible('#pensionWithheldA') && (await page.isVisible('#' + ownBox)), tag + ': withheld boxes shown');
  const stub = await row0(page);
  assert.strictEqual(stub.share, 2 / 12, tag + ': year 0 is two months');
  assert(stub.wages < whole.wages, tag + ': year 0 pays two months of wages');

  // The boxes store only their off-default value.
  await page.uncheck('#pensionWithheldA');
  assert.strictEqual(await stateOf(page, 'pensionWithheldA'), false, tag + ': unticked pension box stored as false');
  await page.check('#pensionWithheldA');
  await page.check('#' + ownBox);
  assert.strictEqual(await stateOf(page, ownBox), true, tag + ': ticked ' + ownBox + ' stored as true');
  await page.uncheck('#' + ownBox);
  await page.selectOption('#preStartKindA', 'other');
  assert.strictEqual(await stateOf(page, 'preStartKindA'), 'other', tag + ': the other kind stored');
  await page.selectOption('#preStartKindA', 'wages');
  assert.deepStrictEqual(await stateKeys(page), ['planStartMonth'], tag + ': defaults store nothing');

  // Income before the start: on the year's return, not in its cash.
  await page.fill('#preStartIncomeA', '50000');
  await page.evaluate(() => window.__test_flushRender());
  assert.strictEqual(await stateOf(page, 'preStartIncomeA'), 50000, tag + ': the amount stored as a number');
  assert.strictEqual(await page.inputValue('#preStartIncomeA'), '$50,000', tag + ': the amount formatted');
  const withPre = await row0(page);
  assert.notStrictEqual(withPre.tax, stub.tax, tag + ': before-start income changes the tax');
  assert.strictEqual(withPre.wages, stub.wages, tag + ': before-start income does not change the wages');

  // The cash-flow tooltip names year 0's months.
  await page.click('#chartGroupCashFlowBtn');
  const next = await barHeader(page, 1),
    year = Number(next.slice(0, 4)) - 1;
  assert(/^\d{4} · /.test(next), tag + ': year 1 header is the year alone: ' + next);
  const first = await barHeader(page, 0);
  assert(first.startsWith(`${year} (Nov–Dec) · `), tag + ': year 0 header names its months: ' + first);
  await page.mouse.move(5, 5);
  // The projection chart's hover names them too: the first point right of the plot's left edge is year 0.
  await page.click('#chartGroupProjectionBtn');
  const box = await page.locator('#chart').boundingBox();
  let hover = null;
  for (let dx = 30; dx < 160 && hover === null; dx += 4) {
    await page.mouse.move(box.x + dx, box.y + box.height / 2);
    if (await page.locator('#chartTooltip').isVisible()) hover = await page.locator('#chartTooltip b').first().textContent();
  }
  assert(hover !== null && hover.startsWith(`${year} (Nov–Dec) · `), tag + ': projection hover names the year 0 months: ' + hover);
  await page.mouse.move(5, 5);

  // Export, clear, import: the keys come back.
  await page.evaluate(() => document.getElementById('saveScenarioBtn').click());
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.querySelector('[data-export]').click())]);
  const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  assert.strictEqual((exported.state ?? exported).preStartIncomeA, 50000, tag + ': the export carries the amount');
  await chooseMonth(page, '');
  assert.deepStrictEqual(await stateKeys(page), [], tag + ': "Not set" drops the month and every dependent key');
  assert(await hidden(page, 'preStartFields'), tag + ': before-start group hidden after "Not set"');
  await page.setInputFiles('#importScenarioInput', await download.path());
  await page.waitForFunction(() => document.querySelectorAll('[data-load]').length === 2);
  await page.evaluate(() => [...document.querySelectorAll('[data-load]')].pop().click());
  await page.evaluate(() => window.__test_flushRender());
  assert.deepStrictEqual(await stateKeys(page), ['planStartMonth', 'preStartIncomeA'], tag + ': import keeps the keys');
  assert.strictEqual(await page.inputValue('#planStartMonth'), '11', tag + ': the select shows the imported month');
  assert.strictEqual(await page.inputValue('#preStartIncomeA'), '$50,000', tag + ': the box shows the imported amount');
  assert.strictEqual((await row0(page)).tax, withPre.tax, tag + ': the imported plan runs the same year 0');

  // The blank option is "Not set / January": no separate January option; choosing it stores nothing and hides the group again.
  const opts = await page.evaluate(() => [...document.getElementById('planStartMonth').options].map((o) => [o.value, o.text]));
  assert.deepStrictEqual(opts[0], ['', 'Not set / January (full year)'], tag + ': the blank option names January');
  assert(!opts.some(([v]) => v === '1'), tag + ': no separate January option');
  await chooseMonth(page, '');
  assert.deepStrictEqual(await stateKeys(page), [], tag + ': "Not set / January" stores nothing');
  assert(await hidden(page, 'preStartFields') && (await hidden(page, ownBox)), tag + ': group and boxes hidden after "Not set / January"');
  assert.strictEqual((await row0(page)).share, undefined, tag + ': "Not set / January" is a whole year');

  // 390 x 844 with the group shown: no sideways scroll.
  await chooseMonth(page, '6');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.querySelectorAll('details.group').forEach((d) => (d.open = true)));
  const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  assert(!over, tag + ': no sideways scroll at 390 x 844');

  assert.deepStrictEqual(errors, [], tag + ': page errors');
  await ctx.close();
  console.log(`[${tag}] plan start month test passed`);
}

// The MCP tool: the keys are in its schema after the fields, a write goes through setPlanStartKey (a numeric-string amount is
// read as its number, the month first whatever the key order), a wrong type is ignored, and January clears every
// key that depends on it (buyMonth, a month of its own, survives).
async function mcp(browser, { file, ownBox }) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__tools = [];
    document.modelContext = { registerTool: (t) => window.__tools.push(t) };
  });
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_planStartKeys === 'function');
  const tag = file.replace('.html', '') + ' MCP';
  const call = (input) => page.evaluate((i) => window.__tools.find((t) => t.name === 'update_fire_assumptions').execute(i), input);
  const props = await page.evaluate(() => Object.keys(window.__tools.find((t) => t.name === 'update_fire_assumptions').inputSchema.properties));
  const keys = await page.evaluate(() => window.__test_planStartKeys());
  assert.deepStrictEqual(props.slice(-keys.length), keys, tag + ': the keys close the schema');
  await call({ preStartIncomeA: '50000', [ownBox]: true, planStartMonth: 11 });
  assert.strictEqual(await stateOf(page, 'preStartIncomeA'), 50000, tag + ': a numeric-string amount stored as a number');
  assert.strictEqual(await stateOf(page, ownBox), true, tag + ': the box stored');
  assert.strictEqual(await page.inputValue('#planStartMonth'), '11', tag + ': the select synced');
  await call({ planStartMonth: 'x', preStartKindA: 'bogus' });
  assert.deepStrictEqual(await stateKeys(page), ['planStartMonth', 'preStartIncomeA', ownBox], tag + ': wrong types ignored');
  await call({ planStartMonth: 1 });
  assert.deepStrictEqual(await stateKeys(page), [], tag + ': January clears the plan start month and the keys that depend on it (buyMonth survives)');
  assert.deepStrictEqual(errors, [], tag + ': page errors');
  await ctx.close();
  console.log(`[${tag}] plan start MCP test passed`);
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const p of PLANNERS) await run(browser, p);
    for (const p of PLANNERS) await mcp(browser, p);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
