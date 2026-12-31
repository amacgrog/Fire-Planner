// Typed boxes that refuse empty and out-of-range text, and plan files opened from the example banner; both planners, real keys and files.
const { chromium } = require('playwright');
const assert = require('assert');
const { plannerPath } = require('./tests/helpers/planner-path');

async function run(browser, file) {
  const us = file === 'Planner_US.html';
  const errors = [];
  const open = async (context) => {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => { errors.push('dialog: ' + d.message()); d.dismiss(); });
    await page.goto('file://' + plannerPath(file));
    return page;
  };
  let context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  let page = await open(context);
  const state = (k) => page.evaluate((k) => window.__test_getState()[k], k);
  const note = (id) => page.locator(`.field-note[data-for="${id}"]`);
  const type = async (id, text) => {
    const box = page.locator('#' + id);
    await box.click();
    await box.press('ControlOrMeta+a');
    await box.press('Backspace');
    if (text) await box.pressSequentially(text);
    await box.press('Tab');
  };

  // empty, 0 and months typed as years: the old term stays, and the page says so
  const start = us ? 'ssStartAgeA' : 'cppStartAgeA', low = us ? 62 : 60;
  const term = await state('mortgageYears'), startAge = await state(start);
  for (const [text, said] of [['', "can't be empty"], ['0', '1 to 50 years, not months (you typed 0)'], ['360', '1 to 50 years, not months (you typed 360)']]) {
    await type('mortgageYears', text);
    assert.strictEqual(await state('mortgageYears'), term, `${file}: term "${text}" is not used`);
    assert.strictEqual(await page.locator('#mortgageYears').inputValue(), String(term), `${file}: term "${text}": the box shows the term in use`);
    assert((await note('mortgageYears').textContent()).includes(said), `${file}: term "${text}": ${await note('mortgageYears').textContent()}`);
    assert((await note('mortgageYears').textContent()).endsWith(`Still using ${term}.`), `${file}: term "${text}": says what is used`);
  }
  await type('mortgageYears', '15');
  assert.strictEqual(await state('mortgageYears'), 15, `${file}: a term in range is used`);
  assert.strictEqual(await note('mortgageYears').count(), 0, `${file}: the note goes`);
  for (const text of ['', '55']) {
    await type(start, text);
    assert.strictEqual(await state(start), startAge, `${file}: start age "${text}" is not used`);
    assert(new RegExp(text ? (us ? `starts at ${low}` : `goes from ${low} to`) : "can't be empty").test(await note(start).textContent()), `${file}: start age "${text}" note`);
  }
  // a held key in a dollar box does not freeze the page
  const spending = await state('spending');
  await type('spending', '1000000000000000000');
  assert.strictEqual(await state('spending'), spending, `${file}: a quintillion is not used`);
  assert(/up to \$1 billion/.test(await note('spending').textContent()), `${file}: dollar limit note`);
  await type('spending', '');
  assert.strictEqual(await page.locator('#spending').inputValue(), '$0', `${file}: an emptied dollar box shows the $0 it counts as`);
  // Words are not a $0: the amount stays, the page says so, and there is nothing to undo.
  await type('spending', '61000');
  const undoes = await page.evaluate(() => window.__test_undoHistory().undo.length);
  const words = async (id) => { const box = page.locator('#' + id); await box.click(); await box.press('ControlOrMeta+a'); await box.pressSequentially('abc'); await box.press('Tab'); };
  await words('spending');
  assert.strictEqual(await state('spending'), 61000, `${file}: words in a dollar box are not used`);
  assert.strictEqual(await page.locator('#spending').inputValue(), '$61,000', `${file}: the box goes back to the amount in use`);
  assert.strictEqual(await note('spending').textContent(), 'This box takes a number. Still using $61,000.', `${file}: words note`);
  assert.strictEqual(await page.evaluate(() => window.__test_undoHistory().undo.length), undoes, `${file}: words are not an edit`);
  await page.locator('#spending').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('-');
  await page.keyboard.press('Tab');
  assert.strictEqual(await state('spending'), 61000, `${file}: a lone sign is not a $0`);
  await page.evaluate(() => { window.__test_editState((s) => { s.spending = 62000; }); window.__test_showState(); });
  assert.strictEqual(await note('spending').count(), 0, `${file}: the note goes when the amount changes`);
  await type('spending', '61000');
  // the income before a mid-year start, which has listeners of its own
  await page.evaluate(() => { window.__test_editState((s) => { s.planStartMonth = 7; s.preStartIncomeA = 30000; }); window.__test_showState(); document.querySelectorAll('.panel details').forEach((d) => { d.open = true; }); });
  await words('preStartIncomeB');
  assert.strictEqual(await note('preStartIncomeB').textContent(), 'This box takes a number.', `${file}: words in an amount never given`);
  await page.evaluate(() => { window.__test_editState((s) => { s.preStartIncomeB = 20000; }); window.__test_showState(); });
  assert.strictEqual(await note('preStartIncomeB').count(), 0, `${file}: that note goes once there is one`);
  await words('preStartIncomeA');
  assert.strictEqual(await state('preStartIncomeA'), 30000, `${file}: words in the income before the start`);
  assert(/takes a number/.test(await note('preStartIncomeA').textContent()), `${file}: and its note`);
  await page.evaluate(() => { window.__test_editState((s) => { delete s.planStartMonth; delete s.preStartIncomeA; delete s.preStartIncomeB; }); window.__test_showState(); });
  // a loan row
  await page.evaluate(() => document.querySelectorAll('.panel details').forEach((d) => { d.open = true; }));
  await page.locator('[data-dyn-add="loans"]').click();
  await type('loan0Balance', '20000');
  await words('loan0Balance');
  assert.strictEqual((await state('loans'))[0].balance, 20000, `${file}: words in a loan's balance`);
  assert.strictEqual(await page.locator('#loan0Balance').inputValue(), '$20,000', `${file}: its box shows what is used`);
  assert(/Still using \$20,000/.test(await note('loan0Balance').textContent()), `${file}: and says so`);
  assert(/no payment is counted/.test(await page.locator('.dyn-row', { has: page.locator('#loan0Term') }).textContent()), `${file}: a loan without a term warns`);
  await type('loan0Term', '60');
  assert.strictEqual((await state('loans'))[0].term, 0, `${file}: a 60-year car loan is not used`);
  assert(/not months/.test(await note('loan0Term').textContent()), `${file}: loan term note`);
  // the phone, and the wizard's copy
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.getElementById('wizardBtn').click());
  const age = await state('ageA');
  await type('wizardAgeA', '');
  assert.strictEqual(await state('ageA'), age, `${file}: wizard age`);
  assert.strictEqual(await page.locator('#wizardAgeA').inputValue(), String(age), `${file}: the wizard box shows the age in use`);
  assert(/can't be empty/.test(await note('wizardAgeA').textContent()), `${file}: wizard note`);
  assert(!(await state('dismissedEstimates')).includes('ageA'), `${file}: a refused entry confirms nothing`);
  await words('wizardIncomeA');
  assert((await state('incomeA')) > 0 && /takes a number\. Still using \$/.test(await note('wizardIncomeA').textContent()), `${file}: words in the setup's pay box`);
  // The setup's box over a slider: past its end is refused; somebody past 70 can still say their age.
  const retire = await state('retireAgeA');
  await type('wizardRetireAgeA', '99');
  assert.strictEqual(await state('retireAgeA'), retire, `${file}: a retirement age of 99 is not used`);
  assert.strictEqual(await note('wizardRetireAgeA').textContent(), `This box goes from 18 to 70 (you typed 99). Still using ${retire}.`, `${file}: its note`);
  await type('wizardRetireAgeA', String(retire));
  assert.strictEqual(await note('wizardRetireAgeA').count(), 0, `${file}: typing the age in use again takes the refusal off`);
  await type('wizardRetireAgeA', '99');
  await type('wizardAgeA', '75');
  assert.strictEqual(await note('wizardRetireAgeA').locator('xpath=self::*[@data-refused]').count(), 0, `${file}: the refusal goes when the age moves it`);
  await type('wizardRetireAgeA', '75');
  assert.deepStrictEqual([await state('retireAgeA'), await page.locator('#wizardRetireAgeA').inputValue()], [75, '75'], `${file}: 75 at 75`);
  await type('wizardAgeA', '40');
  assert(!/before the age/.test((await note('wizardRetireAgeA').allTextContents()).join()), `${file}: moved down is not said to be before the age`);
  await type('wizardAgeA', String(age));
  await type('wizardRetireAgeA', String(retire));
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, `${file}: no overflow at 390`);
  await context.close();

  // the import of a first visit, from the welcome of a blank page
  const blank = (options) => browser.newContext(options).then(async (c) => { await c.addInitScript(() => { globalThis.__testExampleStart = false; }); return c; });
  const send = async (content) => {
    await page.locator('#importScenarioInput').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)) });
    await page.locator('#planNote').waitFor();
    return page.locator('#planNote').textContent();
  };
  const welcome = () => page.evaluate(() => !document.getElementById('setupPanel').hidden); // displayed or not: the phone may show the inputs
  for (const [bad, said] of [['not json', /not a plan/], [{ name: 'left-pad' }, /holds no Outlast plan/], [us ? { cppMonthlyA: 5 } : { ssMonthlyA: 5 }, us ? /Canadian planner/ : /US planner/]]) {
    context = await blank({ viewport: { width: 1280, height: 900 } });
    page = await open(context);
    assert(said.test(await send(bad)), `${file}: a bad file says why`);
    assert(await welcome(), `${file}: a bad file keeps the welcome`);
    await page.reload();
    assert(await welcome(), `${file}: and nothing was saved as the visitor's plan`);
    await context.close();
  }
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    context = await blank({ viewport });
    page = await open(context);
    const text = await send({ name: 'Mine <b>', state: { spending: 77777, ageA: 'forty', incomeA: '$90,000' } });
    assert(/^Opened "Mine <b>" from your file\./.test(text) && /starting age: it was "forty", now 48\./.test(text), `${file}: opened: ${text}`);
    assert.deepStrictEqual([await state('spending'), await state('ageA'), await state('incomeA')], [77777, 48, 90000], `${file}: the plan is on screen`);
    assert.strictEqual(await welcome(), false, `${file}: the welcome goes`);
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, `${file}: no overflow with the note`);
    await page.locator('#undoToast button').first().click();
    assert(await welcome(), `${file}: Undo goes back to the blank page`);
    assert.strictEqual(await page.locator('#planNote').count(), 0, `${file}: and the note about the file goes`);
    // now a person's plan (one answer is enough): an import is only added, and offers to open
    await page.evaluate(() => window.__test_openSection('spending'));
    await page.fill('#spending', '60000');
    await page.locator('#spending').blur();
    assert(/The plan on screen is unchanged/.test(await send({ name: 'Two', state: { spending: 50000 } })), `${file}: added only`);
    assert.strictEqual(await state('spending'), 60000, `${file}: not opened by itself`);
    await page.locator('#planNote .link-btn').click();
    assert.strictEqual(await state('spending'), 50000, `${file}: Open it opens it`);
    await context.close();
  }
  // a broken autosave opens, repaired, and says so
  context = await browser.newContext();
  page = await open(context);
  await type('spending', '61000');
  const key = await page.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'));
    return Object.keys(localStorage).find((k) => (localStorage.getItem(k) || '').includes('"spending"'));
  });
  await page.addInitScript((key) => {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved) localStorage.setItem(key, JSON.stringify({ ...saved, state: { ...saved.state, ageA: 'forty' } }));
  }, key);
  await page.reload();
  assert(/could not be read/.test(await page.locator('#planNote').textContent()), `${file}: a broken save says so`);
  assert.notStrictEqual((await page.locator('#planVerdictWord').textContent()).trim(), '', `${file}: and has a verdict`);
  // The links in the panel can be read in both themes (4.5:1 against the panel).
  for (const scheme of ['light', 'dark']) {
    await page.evaluate((t) => { if ((document.documentElement.dataset.theme || 'light') !== t) document.getElementById('themeToggleBtn').click(); }, scheme);
    const worst = await page.evaluate(() => {
      const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
      const lum = (c) => { const [r, g, b] = rgb(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const bg = lum(getComputedStyle(document.querySelector('.panel')).backgroundColor);
      return Math.min(...[...document.querySelectorAll('.panel a')].map((el) => ratio(lum(getComputedStyle(el).color), bg)));
    });
    assert(worst >= 4.5, `${file}: panel links in ${scheme}: contrast ${worst}`);
  }
  await context.close();
  assert.deepStrictEqual(errors, [], file + ': page errors');
  console.log('OK ' + file);
}

(async () => {
  const browser = await chromium.launch();
  try {
    await Promise.all(['Planner_US.html', 'Planner_Canada.html'].map((f) => run(browser, f)));
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
  await browser.close();
})();
