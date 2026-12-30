// Moving to another state (US): the list under the state selector drives the projection's tax from the move's age, an unfinished row
// changes nothing, the summary, notes, CSV and report follow, it undoes and survives a reload, and it fits a phone.
// Run: node -r ./tests/helpers/show-all-sections.js test_state_moves.js (npm run test:ui preloads the helper)
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');
const fs = require('fs');

let failures = 0;
const check = (cond, msg, got) => {
  if (cond) return;
  failures++;
  console.log('  FAIL:', msg, got === undefined ? '' : JSON.stringify(got));
};

async function open(browser, viewport) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + plannerPath('Planner_US.html'));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows));
  return { ctx, page, errors };
}
const flush = (page) => page.evaluate(() => window.__test_flushRender());
const openGroup = (page) => page.evaluate(() => { window.__test_openSection('profile'); document.getElementById('stateTax').closest('details').open = true; });
const rows = (page) => page.evaluate(() => window.fireProjectionRows.map((r) => ({ age: r.age, tax: r.tax, total: r.total })));
const moves = (page) => page.evaluate(() => window.__test_getState().stateMoves);
const text = (page, sel) => page.textContent(sel);
const note = (page, i = 0) => text(page, `#stateMoveFields [data-dyn-wrap="moveNote"][data-dyn-i="${i}"]`);
const setAge = async (page, i, v) => {
  await page.fill(`#stateMove${i}Age`, String(v));
  await page.locator(`#stateMove${i}Age`).blur();
  await flush(page);
};
async function csv(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportCsvBtn')]);
  return fs.readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.replaceAll('"', '').split(','));
}
const report = async (page) => {
  await page.evaluate(() => { window.print = () => {}; });
  await page.click('#printReportBtn');
  return page.$eval('#printReport', (e) => e.textContent);
};

async function desktop(browser) {
  const { ctx, page, errors } = await open(browser, { width: 1280, height: 900 });
  await openGroup(page);
  // The cliff plan looks ahead, so a move can change the years before it; off, only the years from the move on can differ.
  await page.evaluate(() => window.__test_editState((s) => { s.stateTax = 'ma'; s.cliffGuardEnabled = false; }));
  await flush(page);
  const before = await rows(page);
  check((await text(page, '#incomeTaxGroupState')) === '', 'no summary without a move');
  check(!(await csv(page))[0].includes('State'), 'no State column without a move');

  // 1. A new row is not a move yet.
  await page.click('[data-dyn-add="stateMoves"]');
  await flush(page);
  check(/Choose a state/.test(await note(page)), 'a new row asks for a state', await note(page));
  check(JSON.stringify(await rows(page)) === JSON.stringify(before), 'a row without a state changes no figure');
  check((await text(page, '#incomeTaxGroupState')) === '', '... and no summary');

  // 2. Florida from 62.
  await page.selectOption('#stateMove0State', 'fl');
  await setAge(page, 0, 62);
  const after = await rows(page);
  const first = after.findIndex((r, i) => r.tax !== before[i].tax);
  check(first >= 0 && after[first].age >= 62, 'the tax changes only from the move on', first >= 0 && after[first].age);
  check(after[first].tax < before[first].tax, '... downwards');
  check((await text(page, '#incomeTaxGroupState')) === 'Massachusetts, then Florida at 62', 'the summary', await text(page, '#incomeTaxGroupState'));
  check(/resident of Florida for the whole year/.test(await note(page)), 'the row says what it does', await note(page));
  const treatment = await text(page, '#stateTaxNote');
  check(/Massachusetts state-tax treatment/.test(treatment) && /From age 62: Florida state-tax treatment/.test(treatment), 'the note covers both states', treatment.slice(0, 120));

  // 3. The CSV and the report.
  const lines = await csv(page),
    col = lines[0].indexOf('State'),
    ageCol = lines[0].indexOf('Partner A age');
  check(col > 0, 'a State column');
  check(lines.slice(1).every((l) => l[col] === (Number(l[ageCol]) >= 62 ? 'Florida' : 'Massachusetts')), '... each year its state');
  check(/Resident stateMassachusetts, then Florida at 62/.test(await report(page)), 'the report names the move');

  // 4. An emptied age is next year, never age 0; an age already reached says so.
  await page.fill('#stateMove0Age', '');
  await page.locator('#stateMove0Age').blur();
  await flush(page);
  const now = await page.evaluate(() => window.__test_getState().ageA);
  check((await moves(page))[0].age === now + 1, 'an empty age is the next one', await moves(page));
  await setAge(page, 0, now);
  check(/already reached/.test(await note(page)), 'an age reached', await note(page));
  await setAge(page, 0, 62);

  // 5. Undo, redo, reload.
  await page.click('#stateMoveFields [data-dyn-remove="0"]');
  await flush(page);
  check((await moves(page)).length === 0 && JSON.stringify(await rows(page)) === JSON.stringify(before), 'removing it restores every figure');
  await page.keyboard.press('Control+z');
  await flush(page);
  check(JSON.stringify(await moves(page)) === '[{"state":"fl","age":62}]', 'undo brings it back', await moves(page));
  check(JSON.stringify(await rows(page)) === JSON.stringify(after), '... with its figures');
  await page.reload();
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows));
  check(JSON.stringify(await moves(page)) === '[{"state":"fl","age":62}]', 'it survives a reload', await moves(page));

  // 6. One person: the note says "you".
  await page.evaluate(() => document.getElementById('singlePerson').click());
  await flush(page);
  check(/whole year you turn 62/.test(await note(page)), 'one person reads "you"', await note(page));
  check(/Moves at age/.test(await text(page, '#stateMoveFields')), '... and an age without a partner');
  check(errors.length === 0, 'no page errors', errors);
  await ctx.close();
}

async function phone(browser) {
  const { ctx, page, errors } = await open(browser, { width: 390, height: 844 });
  await openGroup(page);
  await page.click('[data-dyn-add="stateMoves"]');
  await page.selectOption('#stateMove0State', 'in');
  await flush(page);
  check(await page.locator('#stateMove0Age').isVisible(), 'the row shows on a phone');
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), 'no sideways scroll on a phone');
  check(errors.length === 0, 'no page errors on a phone', errors);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  await desktop(browser);
  await phone(browser);
  await browser.close();
  console.log(failures ? `state moves: ${failures} FAILED` : 'state moves: all checks passed');
  process.exit(failures ? 1 : 0);
})();
