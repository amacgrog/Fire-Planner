// Medical costs and HSA (US): the group's fields and change list drive the projection and the page, only a plan with the feature gets
// the HSA column, items and CSV columns, the plan survives a reload, and the open group fits a phone. Canada has none of it.
// Run: node -r ./tests/helpers/show-all-sections.js test_hsa.js (npm run test:ui preloads the helper)
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');
const fs = require('fs');

let failures = 0;
const check = (cond, msg, got) => {
  if (cond) return;
  failures++;
  console.log('  FAIL:', msg, got === undefined ? '' : JSON.stringify(got));
};
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;

async function open(browser, file, viewport) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z')); // the limits below are those of 2026
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows));
  return { ctx, page, errors };
}
const openGroup = (page) => page.evaluate(() => { window.__test_openSection('benefits'); document.getElementById('medicalGroup').open = true; });
const flush = (page) => page.evaluate(() => window.__test_flushRender());
const set = async (page, sel, v) => {
  await page.fill(sel, String(v));
  await page.locator(sel).blur();
  await flush(page);
};
const rows = (page) => page.evaluate(() => window.fireProjectionRows.map((r) => ({ ...r })));
const visible = (page, sel) => page.locator(sel).isVisible();
const state = (page, key) => page.evaluate((k) => window.__test_getState()[k], key);
async function csvHeads(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportCsvBtn')]);
  return fs.readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)[0];
}
const report = async (page) => {
  await page.evaluate(() => { window.print = () => {}; });
  await page.click('#printReportBtn');
  return page.$eval('#printReport', (e) => e.textContent);
};
const sankeyLabels = async (page) => {
  await page.evaluate(() => { window.__test_revealCard('sankeyCard'); window.__test_flushRender(); });
  await page.locator('#sankeySvg rect[data-col]').first().waitFor({ state: 'attached' });
  return page.$eval('#sankeySvg', (e) => e.textContent);
};
const HSA_FIELDS = ['#hsaCoverage', '#hsaUse', '#hsaBalanceA', '#hsaContribA', '#hsaEmployerA', '#hsaBalanceB', '#hsaContribB', '#hsaEmployerB'];

async function desktop(browser) {
  console.log('[Planner_US.html, desktop]');
  const { ctx, page, errors } = await open(browser, 'Planner_US.html', { width: 1280, height: 900 });
  await openGroup(page);

  // 1. Unused: no key on the rows, no column, no item, no summary, the HSA's fields hidden.
  const before = await rows(page);
  check(before.every((r) => !('medicalCare' in r) && !('hsaBalance' in r)), 'an unused feature leaves no key on the rows');
  check(!(await visible(page, 'th[data-col="hsa"]')), 'no HSA column');
  check((await page.textContent('#medicalGroupState')) === '', 'no summary while unused');
  for (const f of HSA_FIELDS) check(!(await visible(page, f)), f + ' is hidden without an HSA');
  check(!/HSA|Medical care/.test(await csvHeads(page)), 'no CSV column');
  const reportBefore = await report(page);
  check(!/HSA|Medical care/.test(reportBefore), 'nothing in the report');

  // 2. Medical care costs money, from the first year on.
  await set(page, '#medicalCare', '4000');
  let rs = await rows(page);
  check(near(rs[0].medicalCare, 4000), 'the first year costs $4,000', rs[0].medicalCare);
  check(near(rs[0].expenses - before[0].expenses, 4000), '... in the spending');
  check(rs[20].total < before[20].total, '... and later net worth is lower');
  check((await page.textContent('#medicalGroupState')) === '✓ $4K/yr', 'the summary', await page.textContent('#medicalGroupState'));

  // 3. The change list: add, edit, remove, undo.
  await page.click('[data-dyn-add="medicalChanges"]');
  await flush(page);
  check((await page.locator('#medicalChangeFields .dyn-row').count()) === 1, 'a change row');
  await set(page, '#medChange0Amount', '10000');
  await set(page, '#medChange0StartAge', '50');
  await set(page, '#medChange0EndAge', '52');
  rs = await rows(page);
  const grown = (r) => r.medicalCare / rs[0].medicalCare;
  const at = (age) => rs.find((r) => r.age === age);
  check(grown(at(50)) > 2.5 && grown(at(52)) > 2.5 && grown(at(49)) < 1.5 && grown(at(53)) < 1.6, 'the change replaces the figure from 50 to 52 only', [49, 50, 52, 53].map((a) => grown(at(a))));
  await page.click('#medicalChangeFields [data-dyn-remove]');
  await flush(page);
  check((await state(page, 'medicalChanges')).length === 0, 'the row is removed');
  await page.click('#undoToastBtn');
  await flush(page);
  check(JSON.stringify((await state(page, 'medicalChanges')).map((r) => [r.amount, r.startAge, r.endAge])) === '[[10000,50,52]]', 'undo brings it back');
  check((await page.locator('#medicalChangeFields .dyn-row').count()) === 1, '... on the page too');

  // 4. The HSA: the box shows its fields, and it pays first.
  const care = await rows(page);
  const funded = () => page.textContent('#fireNumberFunded');
  await page.check('#hsaEnabled');
  await flush(page);
  for (const f of HSA_FIELDS) check(await visible(page, f), f + ' shows with an HSA');
  const fundedBefore = await funded();
  await set(page, '#hsaBalanceA', '60000');
  check((await funded()) !== fundedBefore, "today's savings count the HSA", [fundedBefore, await funded()]);
  await set(page, '#hsaContribA', '3000');
  await set(page, '#hsaEmployerA', '1000');
  rs = await rows(page);
  check(near(rs[0].hsaPaid, rs[0].medicalCare) && rs[0].hsaPaid > 0, 'the HSA pays the medical care', [rs[0].hsaPaid, rs[0].medicalCare]);
  check(near(rs[0].hsaContrib, 3000) && near(rs[0].hsaEmployer, 1000), 'the contributions');
  check(rs[0].tax < care[0].tax, 'the own contribution lowers the tax');
  check(rs[20].total > care[20].total, 'net worth is higher');
  check(await visible(page, 'th[data-col="hsa"]'), 'the HSA column');
  const [heads, cells] = await page.evaluate(() => {
    const t = document.querySelector('.year-table');
    return [[...t.tHead.rows[0].cells].filter((c) => !c.hidden).length, t.tBodies[0].rows[0].cells.length];
  });
  check(heads === cells, 'as many cells as column heads', [heads, cells]);
  const diagram = await sankeyLabels(page);
  for (const t of ['Medical care', 'HSA', 'Into HSA (your contributions)']) check(diagram.includes(t), 'the diagram names ' + t);
  const balance = await page.evaluate(() => window.fireProjectionRows.map((_, i) => {
    const { raw } = window.__test_cashFlowParts(i),
      s = (l) => l.reduce((a, p) => a + p.value, 0);
    return s(raw.in) - s(raw.out);
  }));
  check(balance.every((d) => Math.abs(d) < 0.01), 'the cash-flow chart balances in every year');
  const head = await csvHeads(page);
  for (const t of ['Medical care', 'From HSA', 'HSA contributions (yours, not in wages)', 'HSA contributions (employer)', 'HSA']) check(head.includes(t), 'CSV column ' + t);
  const text = await report(page);
  for (const t of ['Medical care costs$4,000 a year', 'Balance today: Partner A HSA$60,000', 'HSA contributions$3,000 a year', 'From the HSA', '401(k) / IRA / HSA contributions']) check(text.includes(t), 'the report has ' + t);

  // 5. Once retired: nothing is paid while someone works.
  await page.selectOption('#hsaUse', 'retired');
  await flush(page);
  rs = await rows(page);
  check(rs.filter((r) => r.working).every((r) => r.hsaPaid === 0) && rs.some((r) => !r.working && r.hsaPaid > 0), '"Once retired" waits for retirement');

  // 6. Over the limit: the line, and what the plan saves.
  check(!(await visible(page, '#hsaNote')), 'no line under the limit');
  await set(page, '#hsaContribB', '9000');
  check((await page.textContent('#hsaNote')) === 'Over the 2026 limit: $8,750 of the $13,000 a year goes in.', 'the line over the limit', await page.textContent('#hsaNote'));
  rs = await rows(page);
  check(near(rs[0].hsaContrib + rs[0].hsaEmployer, 8750), '... and the plan holds to it');
  await page.selectOption('#hsaCoverage', 'self');
  await flush(page);
  rs = await rows(page);
  check(near(rs[0].hsaContrib + rs[0].hsaEmployer, 4000 + 4400), 'one person: a limit each', rs[0].hsaContrib + rs[0].hsaEmployer);

  await page.evaluate(() => document.getElementById('incomeKindASelfBtn').click());
  await flush(page);
  check(!(await visible(page, '#hsaEmployerA')) && (await visible(page, '#hsaEmployerB')) && (await visible(page, '#hsaContribA')), 'a self-employed partner has no employer box');
  await page.evaluate(() => document.getElementById('incomeKindAWagesBtn').click());
  await flush(page);
  check(await visible(page, '#hsaEmployerA'), '... and gets it back with a job');

  // 7. A reload keeps it all.
  await page.waitForFunction(() => Object.values(localStorage).some((v) => /"hsaContribB":9000/.test(v) && /"hsaCoverage":"self"/.test(v)));
  await page.reload();
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows));
  await openGroup(page);
  const kept = await page.evaluate(() => ['medicalCare', 'medChange0Amount', 'hsaBalanceA', 'hsaContribB', 'hsaCoverage', 'hsaUse'].map((id) => document.getElementById(id).value));
  check(kept.join('|') === '$4,000|$10,000|$60,000|$9,000|self|retired', 'the values after a reload', kept);
  check(await page.isChecked('#hsaEnabled'), 'the box after a reload');
  check(near((await rows(page))[0].hsaBalance, rs[0].hsaBalance), 'the same projection after a reload');

  // 8. Single person: Partner B's fields go; the box off hides the rest and takes the column away.
  await page.evaluate(() => document.getElementById('singlePerson').click());
  await flush(page);
  for (const f of ['#hsaBalanceB', '#hsaContribB', '#hsaEmployerB']) check(!(await visible(page, f)), f + ' is hidden for one person');
  check(await visible(page, '#hsaBalanceA'), "Partner A's stay");
  await page.uncheck('#hsaEnabled');
  await flush(page);
  for (const f of HSA_FIELDS) check(!(await visible(page, f)), f + ' is hidden with the box off');
  check(!(await visible(page, 'th[data-col="hsa"]')), 'the column is gone');
  check((await rows(page)).every((r) => !('hsaBalance' in r)), 'the rows carry no HSA');
  check(errors.length === 0, 'no page errors', errors);
  await ctx.close();
}

async function phone(browser) {
  console.log('[Planner_US.html, 390px]');
  const { ctx, page, errors } = await open(browser, 'Planner_US.html', { width: 390, height: 844 });
  await openGroup(page);
  await page.click('[data-dyn-add="medicalChanges"]');
  await page.check('#hsaEnabled');
  await set(page, '#hsaContribA', '9000');
  check(await visible(page, '#hsaNote'), 'the open group with the line under it');
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), 'no sideways scroll with the group open');
  check(errors.length === 0, 'no page errors', errors);
  await ctx.close();
}

async function canada(browser) {
  console.log('[Planner_Canada.html]');
  const { ctx, page, errors } = await open(browser, 'Planner_Canada.html', { width: 1280, height: 900 });
  check((await page.locator('#medicalGroup, #hsaEnabled').count()) === 0, 'Canada has no HSA group');
  check(!(await visible(page, 'th[data-col="hsa"]')), 'no HSA column');
  check(errors.length === 0, 'no page errors', errors);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await desktop(browser);
    await phone(browser);
    await canada(browser);
  } finally {
    await browser.close();
  }
  console.log(failures ? `${failures} FAILED` : 'all passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
