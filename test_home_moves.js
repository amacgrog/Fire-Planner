// Moving house (both planners; only the US asks what the home cost): the list in Housing drives the projection from the move's age, an
// unfinished row changes nothing, the notes, the summary, the CSV and the report follow, a blank amount stays blank, it undoes and
// survives a reload, and it fits a phone.
// Run: node -r ./tests/helpers/show-all-sections.js test_home_moves.js (npm run test:ui preloads the helper)
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');
const fs = require('fs');

let failures = 0;
const check = (cond, msg, got) => {
  if (cond) return;
  failures++;
  console.log('  FAIL:', msg, got === undefined ? '' : JSON.stringify(got));
};
async function open(browser, viewport, file) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows));
  return { ctx, page, errors };
}
const flush = (page) => page.evaluate(() => window.__test_flushRender());
const openGroup = (page) => page.evaluate(() => { window.__test_openSection('housing'); document.getElementById('homeValue').closest('details').open = true; });
const rows = (page) => page.evaluate(() => window.fireProjectionRows);
const plan = (page) => page.evaluate(() => window.__test_getState());
const note = (page, k, i = 0) => page.$eval(`#homeMoveFields [data-dyn-wrap="${k}"][data-dyn-i="${i}"]`, (e) => (e.hidden ? '' : e.textContent));
const type = async (page, id, v) => {
  await page.fill('#' + id, String(v));
  await page.locator('#' + id).blur();
  await flush(page);
};
const edit = async (page, fn) => { await page.evaluate(fn); await page.evaluate(() => document.getElementById('homeGrowth').dispatchEvent(new Event('input', { bubbles: true }))); await flush(page); };

async function desktop(browser, file) {
  const us = file === 'Planner_US.html',
    { ctx, page, errors } = await open(browser, { width: 1280, height: 900 }, file);
  await openGroup(page);
  await edit(page, () => window.__test_editState((s) => Object.assign(s, { tenure: 'own', ageA: 50, homeValue: 600000, mortgagePrincipal: 400000, mortgage: 300000, mortgageYears: 30, mortgageRate: 5 })));
  const before = JSON.stringify(await rows(page));
  if (us) check(!(await page.isVisible('#homePaid')), 'no cost box without a move');
  else check((await page.$$('#homePaid')).length === 0, 'Canada asks no cost');

  // 1. A new row is not a move yet, and says what it needs.
  await page.click('[data-dyn-add="homeMoves"]');
  await flush(page);
  check(/price, property tax, insurance and upkeep/.test(await note(page, 'moveProblem')), 'a new row names what is missing', await note(page, 'moveProblem'));
  check(JSON.stringify(await rows(page)) === before, 'an unfinished row changes no figure');
  await type(page, 'homeMove0Age', 60);
  await type(page, 'homeMove0Price', 400000);
  await type(page, 'homeMove0PropertyTax', 4000);
  await type(page, 'homeMove0Insurance', 0);
  check(/new home's upkeep/.test(await note(page, 'moveProblem')), '0 is an answer for a yearly cost', await note(page, 'moveProblem'));
  await type(page, 'homeMove0Maintenance', 3000);

  // 2. Finished: the run follows, and the note gives the figures.
  let r = await rows(page), m = r.find((x) => x.age === 60).homeMove;
  check(m && m.owed > 0 && m.loan > 0, 'the move is in the run', m);
  check(r.find((x) => x.age === 59).homeEquity !== r.find((x) => x.age === 60).homeEquity, 'the home changes');
  check(/^Sells for about \$.* still owed, \$.* is left\. The new home takes \$.* \(20% down and closing costs\)\. \$.* goes into savings\. Its mortgage is paid off at (89|84)\.$/.test(await note(page, 'moveResult')), 'the result', await note(page, 'moveResult'));
  check(us ? /what you paid for your home/.test(await note(page, 'moveWarning')) : (await note(page, 'moveWarning')) === '', 'no cost yet: a warning (US)', await note(page, 'moveWarning'));
  check(/sell and buy at 60/.test(await page.textContent('#housingGroupState')), 'the summary', await page.textContent('#housingGroupState'));
  check(/Paid off when you sell at 60/.test(await page.textContent('#payoffHint')), 'the payoff hint', await page.textContent('#payoffHint'));

  // 3. What it cost: shown now, taxed, and blank again when emptied (never $0).
  if (us) {
    await type(page, 'homePaid', 100000);
    check((await note(page, 'moveWarning')) === '', 'the warning is gone');
    check(/of the gain is taxed that year/.test(await note(page, 'moveResult')), 'the taxed gain', await note(page, 'moveResult'));
    await type(page, 'homePaid', '');
    check((await plan(page)).homePaid === null && (await page.inputValue('#homePaid')) === '', 'an emptied cost is not entered', (await plan(page)).homePaid);
  }
  await type(page, 'homeMove0SellPrice', 700000);
  check((await plan(page)).homeMoves[0].sellPrice === 700000, 'a sale price');
  await type(page, 'homeMove0SellPrice', '');
  check((await plan(page)).homeMoves[0].sellPrice === null, 'an emptied sale price is blank');

  await type(page, 'homeMove0DownPct', 150);
  check((await page.inputValue('#homeMove0DownPct')) === '100', 'a percentage past its limit shows the one in use');
  await type(page, 'homeMove0DownPct', 20);

  // 4. CSV and report.
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportCsvBtn')]);
  const csv = fs.readFileSync(await download.path(), 'utf8');
  check(/Home sold for/.test(csv) && /New home mortgage/.test(csv), 'the CSV has the move');
  await page.evaluate(() => { window.print = () => {}; });
  await page.click('#printReportBtn');
  check(/sell and buy at 60/.test(await page.$eval('#printReport', (e) => e.textContent)), 'the report has the move');

  // 5. Renting: its own boxes, the rent growth shows, the next move has nothing to sell.
  await page.selectOption('#homeMove0Then', 'rent');
  check((await page.isVisible('#homeMove0Rent')) && !(await page.isVisible('#homeMove0Price')), 'rent has its own box');
  await type(page, 'homeMove0Rent', 1500);
  check((await page.isVisible('#rentGrowth')) && !(await page.isVisible('#rent')), 'rent growth shows, today\'s rent does not');
  check((await rows(page)).find((x) => x.age === 61).homeEquity === 0, 'no home after');
  await page.click('[data-dyn-add="homeMoves"]');
  await type(page, 'homeMove1Age', 70);
  check(!(await page.isVisible('#homeMove1SellPrice')) && (await page.isVisible('#homeMove0SellPrice')), 'nothing to sell after renting');

  // 6. Rent hides the list; undo and a reload keep it.
  await page.click('[data-dyn-remove="1"]');
  await page.click('#rentBtn');
  check(!(await page.isVisible('#homeMoveFields')), 'hidden for a renter');
  await page.click('#ownBtn');
  await flush(page);
  await page.click('#homeMoveFields [data-dyn-remove="0"]');
  await flush(page);
  check((await plan(page)).homeMoves.length === 0, 'removed');
  await page.click('#undoBtn');
  await flush(page);
  check((await plan(page)).homeMoves[0]?.rent === 1500, 'undo brings it back');
  await page.waitForTimeout(600); // the autosave
  await page.reload();
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows));
  check((await plan(page)).homeMoves[0]?.rent === 1500, 'it survives a reload');
  check(errors.length === 0, 'no page errors', errors);
  await ctx.close();
}

async function phone(browser, file) {
  const { ctx, page, errors } = await open(browser, { width: 390, height: 844 }, file);
  await openGroup(page);
  await edit(page, () => window.__test_editState((s) => { s.tenure = 'own'; }));
  await page.click('[data-dyn-add="homeMoves"]');
  await flush(page);
  check(await page.isVisible('#homeMove0Price'), 'the boxes show on a phone');
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), 'no sideways scroll at 390 px');
  if (process.env.SHOT) await page.locator('#homeMoveFields').screenshot({ path: process.env.SHOT });
  check(errors.length === 0, 'no page errors on a phone', errors);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const file of ['Planner_US.html', 'Planner_Canada.html']) {
      await desktop(browser, file);
      await phone(browser, file);
    }
  } finally {
    await browser.close();
  }
  console.log(failures ? `test_home_moves: ${failures} failed` : 'test_home_moves: all passed');
  process.exit(failures ? 1 : 0);
})();
