// The premium before 65 estimated by state and age (US): the choice swaps the amount box for a table, drives the projection, follows undo,
// a reload and the wizard, and fits a phone. Canada has none of it.
// Run: node -r ./tests/helpers/show-all-sections.js -r ./tests/helpers/example-start.js test_premium_by_age.js (npm run test:ui preloads both)
const fs = require('fs');
const { chromium } = require('playwright');
const { plannerPath } = require('./tests/helpers/planner-path');

let failures = 0;
const check = (cond, msg, got) => {
  if (cond) return;
  failures++;
  console.log('  FAIL:', msg, got === undefined ? '' : JSON.stringify(got));
};
async function open(browser, file, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2027-06-15T12:00:00Z')); // the 2027 prices
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + plannerPath(file));
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows));
  return { ctx, page, errors };
}
const flush = (page) => page.evaluate(() => window.__test_flushRender());
const edit = async (page, patch) => {
  await page.evaluate((p) => { window.__test_editState((s) => Object.assign(s, p)); window.__test_showState(); }, patch);
  await flush(page);
};
const rows = (page) => page.evaluate(() => window.fireProjectionRows.map((r) => ({ ...r })));
const visible = (page, sel) => page.locator(sel).isVisible();
const cells = (page) => page.$$eval('#premiumByAge tbody tr', (trs) => trs.map((tr) => [...tr.cells].map((td) => td.textContent)));
const mode = (page) => page.evaluate(() => window.__test_getState().healthcareMode);
const pick = async (page, value, sel = '#healthcareMode') => {
  await page.selectOption(sel, value);
  await flush(page);
};
// The CSV as rows of { header: value }; the headers hold commas, so quoted cells are read whole.
const csv = async (page) => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('exportCsvBtn').click())]);
  const lines = fs.readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
    .map((l) => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1] ?? m[2]));
  return lines.slice(1).map((l) => Object.fromEntries(lines[0].map((h, i) => [h, l[i]])));
};
const premiumHeads = (rs) => Object.keys(rs[0]).filter((h) => /health premium until 65/i.test(h));
const PLAN = { singlePerson: true, ageA: 55, retireAgeA: 55, stateTax: 'tx', acaEnabled: false, inflation: 0, medicalInflation: 0 };

async function desktop(browser) {
  console.log('[Planner_US.html, desktop]');
  const { ctx, page, errors } = await open(browser, 'Planner_US.html', { width: 1280, height: 900 });
  await edit(page, PLAN);
  await page.evaluate(() => { window.__test_openSection('benefits'); document.getElementById('preRetireHealthGroup').open = true; });
  const typed = await rows(page);
  check(premiumHeads(await csv(page)).length === 0, 'no CSV column with a typed premium');
  check((await mode(page)) === 'typed' && (await visible(page, '#healthcare')) && !(await visible(page, '#premiumByAge')), 'a plan starts on the typed amount');

  await pick(page, 'state');
  const est = await rows(page);
  check(!(await visible(page, '#healthcare')) && (await visible(page, '#premiumByAge')), 'the table takes the place of the box');
  // 737 x 12 x 2.230 / 1.278 and x 3 / 1.278
  const t = await cells(page);
  check(t.length === 10 && t[0].join() === '55,$15,432' && t[9].join() === '64,$20,761', 'ten years, 55 to 64', t);
  check(Math.round(est[0].healthcare) === 15432 && est[0].healthcare !== typed[0].healthcare, 'the projection pays it', est[0].healthcare);
  check((await page.textContent('#preRetireHealthGroupState')).includes('Premium by state and age'), 'the group says so');

  const alone = await csv(page);
  check(premiumHeads(alone).length === 1 && Math.round(Number(alone[0][premiumHeads(alone)[0]])) === 15432, 'one CSV column for a single person', premiumHeads(alone));
  // 60 and 50 in Texas: 737 x 12 x 2.714 / 1.278 and x 1.786 / 1.278; six years on A is 66 (Medicare) and B 56 (x 2.333)
  await edit(page, { singlePerson: false, ageA: 60, retireAgeA: 60, ageB: 50, retireAgeB: 50 });
  const two = await csv(page), heads = premiumHeads(two), at = (i) => heads.map((h) => Math.round(Number(two[i][h])));
  check(heads.length === 2 && /^Partner A/.test(heads[0]) && /^Partner B/.test(heads[1]), 'a CSV column per partner', heads);
  check(at(0).join() === '18781,12359' && at(6).join() === '0,16145', 'each at their own price, nothing from 65', [at(0), at(6)]);
  await edit(page, PLAN);

  await edit(page, { stateMoves: [{ state: 'ny', age: 60 }] });
  const moved = await cells(page);
  check(moved[4][1] === 'TX' && moved[5].join() === '60,NY,$12,492', 'a move changes the price and adds the state', moved);
  await edit(page, { stateMoves: [] });

  // undo takes back the last choice
  await page.evaluate(() => window.__test_showState());
  await pick(page, 'typed');
  await page.click('#undoToastBtn').catch(() => page.click('#undoBtn'));
  await flush(page);
  check((await mode(page)) === 'state' && (await visible(page, '#premiumByAge')), 'undo brings the estimate back');
  await edit(page, { acaEnabled: true });
  check((await page.textContent('#premiumByAge thead')).endsWith('Before subsidyYou pay'), 'with the subsidy on, a column for what is paid');
  const paid = (await rows(page)).filter((r) => r.premiumFull > 0);
  check(paid.every((r) => r.premiumPaid <= r.premiumFull) && paid.some((r) => r.premiumPaid < r.premiumFull), '... never above the price');
  await edit(page, { acaEnabled: false });
  check(/went from \$661 a month in 2026 to \$737 in 2027/.test(await page.textContent('#premiumByAgeNote')), 'the note names how the state moved');
  check(/insurance before 65/.test(await page.textContent('#fireNumberBasis')), 'the FIRE number shows the insurance apart');

  await pick(page, 'typed');
  check((await visible(page, '#healthcare')) && (await rows(page))[0].healthcare === typed[0].healthcare, 'switching back gives the typed plan');
  await pick(page, 'state');
  await page.reload();
  await page.waitForFunction(() => Array.isArray(window.fireProjectionRows));
  check((await mode(page)) === 'state' && (await cells(page)).length === 10, 'it survives a reload');

  await edit(page, { ageA: 66, retireAgeA: 66 });
  check((await visible(page, '#premiumByAgeNone')) && (await cells(page)).length === 0, 'nobody under 65: a line says so');
  check(errors.length === 0, 'no page error', errors);
  await ctx.close();
}

async function wizard(browser) {
  console.log('[Planner_US.html, the setup]');
  const { ctx, page, errors } = await open(browser, 'Planner_US.html', { width: 1280, height: 900 });
  await edit(page, PLAN);
  await page.click('#wizardBtn');
  for (let i = 0; i < 6 && !(await visible(page, '#wizardHealthcareMode')); i++) await page.click('#wizardNextBtn');
  check((await page.inputValue('#wizardHealthcareMode')) === 'typed' && (await visible(page, '#wizardHealthcare')), 'the setup shows the way in use');
  await pick(page, 'state', '#wizardHealthcareMode');
  check((await mode(page)) === 'state' && !(await visible(page, '#wizardHealthcare')) && (await visible(page, '#wizardHealthcareMode')), 'the amount goes, the choice stays');
  await pick(page, 'typed', '#wizardHealthcareMode');
  check(await visible(page, '#wizardHealthcare'), '... and the amount comes back');
  check(errors.length === 0, 'no page error', errors);
  await ctx.close();
}

async function phone(browser) {
  console.log('[Planner_US.html, phone]');
  const { ctx, page } = await open(browser, 'Planner_US.html', { width: 390, height: 844 });
  await edit(page, { ...PLAN, singlePerson: false, ageB: 52, retireAgeB: 55, healthcareMode: 'state' });
  await page.evaluate(() => { window.__test_openSection('benefits'); document.getElementById('preRetireHealthGroup').open = true; });
  check(await visible(page, '#premiumByAge'), 'the table shows');
  check((await cells(page))[0][0] === '58 / 55', 'both ages, from the year B\'s employer plan ends', await cells(page));
  check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scroll');
  if (process.env.SHOT) await page.locator('#preRetireHealthGroup').screenshot({ path: process.env.SHOT });
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  await desktop(browser);
  await wizard(browser);
  await phone(browser);
  const { ctx, page } = await open(browser, 'Planner_Canada.html', { width: 1280, height: 900 });
  check((await page.locator('#healthcareMode, #premiumByAge').count()) === 0, 'Canada has no estimate');
  await ctx.close();
  await browser.close();
  console.log(failures ? `${failures} FAILED` : 'premium by age: all passed');
  process.exit(failures ? 1 : 0);
})();
