// Months PR 2: the optional start / end month selects on income-stream rows (both planners) and US income-change rows.
// Blank is the whole year and stores no key; a month writes the number and changes the start year's row; blank again deletes
// the key; the end select's December is its blank option; a same-year row ending before it starts shows the warning note;
// nothing overflows at 390 x 844. Run: npm run build, then node test_row_months.js
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');
const assert = require('assert');

const PLANNERS = [{ file: 'Planner_US.html' }, { file: 'Planner_Canada.html' }];

async function run(browser, { file }) {
  const tag = file.replace('.html', '');
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
  await page.evaluate(() => document.querySelectorAll('details.group').forEach((d) => (d.open = true)));
  const flush = () => page.evaluate(() => window.__test_flushRender());
  const rowAt = (i) => page.evaluate((k) => JSON.stringify(window.fireProjectionRows[k]), i);
  const rowState = (list) => page.evaluate((l) => ({ ...window.__test_getState()[l][0] }), list);
  const setNum = async (id, v) => {
    await page.fill(id, String(v));
    await flush();
  };
  const optionLabels = (id) => page.$$eval(id + ' option', (os) => os.map((o) => [o.value, o.textContent]));

  // ---- An income stream, both planners ----
  const a0 = Number(await page.inputValue('#ageA'));
  const year1 = a0 + 1;
  await page.evaluate(() => document.querySelector('[data-dyn-add="incomeSources"]').click());
  await page.waitForSelector('#incSrc0StartMonth');
  await setNum('#incSrc0Amount', 40000);
  await setNum('#incSrc0StartAge', year1);
  await setNum('#incSrc0EndAge', year1 + 3);
  assert.strictEqual(await page.inputValue('#incSrc0StartMonth'), '', tag + ': start month blank by default');
  assert.strictEqual(await page.inputValue('#incSrc0EndMonth'), '', tag + ': end month blank by default');
  assert(!('startMonth' in (await rowState('incomeSources'))), tag + ': no startMonth key by default');
  assert(!('endMonth' in (await rowState('incomeSources'))), tag + ': no endMonth key by default');
  assert.deepStrictEqual((await optionLabels('#incSrc0StartMonth')).slice(0, 2), [['', 'January'], ['2', 'February']], tag + ': start options');
  const endOpts = await optionLabels('#incSrc0EndMonth');
  assert.deepStrictEqual([endOpts[0], endOpts[10], endOpts[11]], [['1', 'January'], ['11', 'November'], ['', 'December']], tag + ': end options');
  const whole = await rowAt(1);

  await page.selectOption('#incSrc0StartMonth', '4');
  await flush();
  assert.strictEqual((await rowState('incomeSources')).startMonth, 4, tag + ': April stores startMonth 4');
  const april = await rowAt(1);
  assert.notStrictEqual(april, whole, tag + ': a start month changes the start year');
  await page.selectOption('#incSrc0StartMonth', '');
  await flush();
  assert(!('startMonth' in (await rowState('incomeSources'))), tag + ': blank start deletes the key');
  assert.strictEqual(await rowAt(1), whole, tag + ': back to the whole year');

  await page.selectOption('#incSrc0EndMonth', '');
  await flush();
  assert(!('endMonth' in (await rowState('incomeSources'))), tag + ': December end stores no key');
  await page.selectOption('#incSrc0EndMonth', '6');
  await flush();
  assert.strictEqual((await rowState('incomeSources')).endMonth, 6, tag + ': June stores endMonth 6');
  await page.selectOption('#incSrc0EndMonth', '');
  await flush();
  assert(!('endMonth' in (await rowState('incomeSources'))), tag + ': December again deletes the key');

  // ---- US income changes ----
  if (file === 'Planner_US.html') {
    await page.evaluate(() => document.querySelector('[data-dyn-add="incomeChanges"]').click());
    await page.waitForSelector('#incChg0StartMonth');
    assert.strictEqual(await page.inputValue('#incChg0StartMonth'), '', tag + ': change start month blank');
    assert.strictEqual(await page.inputValue('#incChg0EndMonth'), '', tag + ': change end month blank');
    await setNum('#incChg0StartAge', year1);
    await setNum('#incChg0EndAge', year1);
    const note = page.locator('#incomeChangeFields [data-dyn-k="monthsNote"]');
    assert(await note.isHidden(), tag + ': no warning with no months');
    await page.selectOption('#incChg0StartMonth', '9');
    await page.selectOption('#incChg0EndMonth', '3');
    await flush();
    assert.deepStrictEqual(
      [(await rowState('incomeChanges')).startMonth, (await rowState('incomeChanges')).endMonth],
      [9, 3],
      tag + ': change months stored',
    );
    assert(await note.isVisible(), tag + ': a same-year row ending before it starts shows the note');
    assert.strictEqual((await note.textContent()).trim(), 'Ends before it starts: no effect.', tag + ': the note text');
    await page.selectOption('#incChg0EndMonth', '11');
    await flush();
    assert(await note.isHidden(), tag + ': the note goes when the end is after the start');
  }

  // ---- Mobile ----
  await page.setViewportSize({ width: 390, height: 844 });
  assert.strictEqual(
    await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth),
    false,
    tag + ': no horizontal overflow at 390 x 844',
  );
  assert.deepStrictEqual(errors, [], tag + ': no page errors');
  await page.context().close();
  console.log(tag + ': ok');
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const p of PLANNERS) await run(browser, p);
  } finally {
    await browser.close();
  }
  console.log('test_row_months: all passed');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
