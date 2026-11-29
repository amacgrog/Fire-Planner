// UI check (CI: `npm run test:ui`) of the collapsible dashboard banners and the collapsible search bar and category pills, both
// planners: each banner folds to its headline and back, the goal answers keep their button across a repaint, both choices
// survive a reload, collapsing the search resets the category filter to All, mobile keeps its search and does not overflow.
//   node test_collapsible_banners.js
const { chromium } = require('playwright');
const assert = require('assert');
const { plannerPath } = require('./tests/helpers/planner-path');

const BANNERS = ['planVerdict', 'movesCard', 'goalAnswers', 'guidanceCard', 'unusualAssumptionsBanner'];

async function run(browser, file) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const open = async () => {
    await page.goto('file://' + plannerPath(file));
    await page.waitForFunction(() => typeof window.__test_flushRender === 'function');
    await page.evaluate(() => window.__test_flushRender());
  };
  await page.goto('file://' + plannerPath(file));
  await page.evaluate(() => localStorage.clear());
  await open();
  const visible = (sel) => page.locator(sel).first().isVisible();
  const toggle = (id) => page.locator(`#${id} > .banner-toggle`);
  const collapsed = (id) => page.evaluate((id) => document.getElementById(id).classList.contains('banner-collapsed'), id);

  // every banner has one toggle, expanded by default
  for (const id of BANNERS) {
    assert.strictEqual(await toggle(id).count(), 1, `${file}: #${id} has one toggle`);
    assert.strictEqual(await toggle(id).getAttribute('aria-expanded'), 'true', `${file}: #${id} starts expanded`);
  }

  // an unusual value shows the red banner; a goal chip shows the goal answers
  await page.evaluate(() => {
    const el = document.getElementById('returnRate');
    el.value = '20';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('.guidance-chip[aria-pressed="false"]:not([hidden])').click();
  });
  await page.evaluate(() => window.__test_flushRender());
  await page.evaluate(() => window.__test_flushGuidance && window.__test_flushGuidance());
  assert(await visible('#unusualAssumptionsList'), file + ': the unusual list shows');
  assert(await visible('#goalAnswers .goal-answer'), file + ': a goal answer shows');
  assert(await visible('#planVerdictText'), file + ': the verdict text shows');

  // collapse each banner
  for (const id of ['planVerdict', 'goalAnswers', 'guidanceCard', 'unusualAssumptionsBanner']) await toggle(id).click();
  assert(await visible('#planVerdictWord'), file + ': collapsed verdict keeps its word');
  assert(!(await visible('#planVerdictText')), file + ': collapsed verdict hides its text');
  assert(await visible('#guidanceCard .guidance-head'), file + ': collapsed guidance keeps its heading');
  assert(!(await visible('#guidanceList')), file + ': collapsed guidance hides its list');
  assert(!(await visible('#guidanceGoals')), file + ': collapsed guidance hides its goal chips');
  assert(await visible('#unusualAssumptionsBanner > b'), file + ': collapsed unusual banner keeps its title');
  assert(!(await visible('#unusualAssumptionsList')), file + ': collapsed unusual banner hides its list');
  const oneLine = await page.evaluate(() => {
    const a = document.querySelector('#goalAnswers .goal-answer');
    return getComputedStyle(a).whiteSpace === 'nowrap' && a.scrollHeight <= a.clientHeight + 1;
  });
  assert(oneLine, file + ': collapsed goal answers are one line each');
  assert.strictEqual(await toggle('planVerdict').getAttribute('aria-expanded'), 'false', file + ': aria-expanded follows');

  // the goal answers keep their toggle across a repaint (a second chip)
  await page.evaluate(() => document.querySelector('.guidance-chip[aria-pressed="false"]:not([hidden])').click());
  await page.evaluate(() => window.__test_flushRender());
  await page.evaluate(() => window.__test_flushGuidance && window.__test_flushGuidance());
  assert.strictEqual(await toggle('goalAnswers').count(), 1, file + ': the goal answers keep their toggle');
  assert(await collapsed('goalAnswers'), file + ': and stay collapsed');

  // the choice survives a reload; expanding again works
  await open();
  for (const id of ['planVerdict', 'goalAnswers', 'guidanceCard', 'unusualAssumptionsBanner'])
    assert(await collapsed(id), `${file}: #${id} is still collapsed after a reload`);
  assert(!(await collapsed('movesCard')), file + ': the moves card was never collapsed');
  await toggle('planVerdict').click();
  assert(await visible('#planVerdictText'), file + ': expanding the verdict shows its text');

  // search bar and category pills
  await page.locator('#categoryRail button[data-cat="housing"]').click();
  await page.locator('#searchCollapseBtn').click();
  assert(!(await visible('#fieldSearch')), file + ': the search is hidden');
  assert(!(await visible('#categoryRail')), file + ': the pills are hidden');
  assert.strictEqual(
    await page.evaluate(() => [...document.querySelectorAll('#categoryFields > details.group')].every((g) => g.style.display === '')),
    true, file + ': collapsing resets the filter to All');
  assert.strictEqual(await page.locator('#searchCollapseBtn').getAttribute('aria-expanded'), 'false', file + ': search aria-expanded');
  await open();
  assert(!(await visible('#fieldSearch')), file + ': the search stays hidden after a reload');

  // mobile: the desktop choice does not hide the mobile search, and the banners fit
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.getElementById('mobileTabInputs').click());
  assert(await visible('#fieldSearch'), file + ': mobile keeps its search');
  await page.evaluate(() => document.getElementById('mobileTabDashboard').click());
  assert.strictEqual(
    await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth),
    false, file + ': no horizontal overflow at 390px');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('#searchCollapseBtn').click();
  assert(await visible('#fieldSearch'), file + ': expanding shows the search');
  assert(await visible('#categoryRail'), file + ': and the pills');

  assert.deepStrictEqual(errors, [], file + ': no page errors');
  await context.close();
  console.log(`${file}: ok`);
}

(async () => {
  const browser = await chromium.launch();
  try {
    await run(browser, 'Planner_US.html');
    await run(browser, 'Planner_Canada.html');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
