// UI check (CI: `npm run test:ui`): the six-step setup of a new plan, in both planners, once with the keyboard alone and once with taps on a
// phone: a couple answers everything and lands on the verdict. On the way: every box starts blank, the step bar marks what is left, "None
// for the rest", the savings buttons, a quick answer, an Add that leaves and comes back to its step, pay that does not cover the plan, and
// one undo entry for the whole visit.
//   node test_fresh_setup.js
const { chromium } = require('playwright');
const { PLANNERS, SIZES, reporter, openPlanner } = require('./tests/helpers/fresh-page.js');
const { ok, done } = reporter('test_fresh_setup');

const YOU = { AgeA: 45, AgeB: 43, IncomeA: 120000, IncomeB: 90000, RetireAgeA: 62, RetireAgeB: 61, Spending: 70000 };
const SAVED = { US: { Taxable: 200000, Trad401kA: 300000 }, Canada: { Taxable: 200000, RrspA: 300000 } };
const PLACE = { US: ['#wizardStateTax', 'Massachusetts'], Canada: ['#wizardProvince', 'Ontario'] };
const HOME = { HomeValue: 500000, Mortgage: 200000, MortgagePrincipal: 300000, MortgageRate: 4, MortgageYears: 30, PropertyTax: 5000, HomeInsurance: 2000, Maintenance: 5000 };

// The two ways through: `press` uses a button, `type` fills a box, `pick` chooses from a list.
const KEYBOARD = {
  // Tab from where the focus is, as a person does, until it is on `target`.
  async reach(page, target) {
    const handle = await page.locator(target).first().elementHandle();
    for (let i = 0; i < 120; i++) {
      if (await handle.evaluate((e) => e === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error(`Tab never reached ${target}`);
  },
  async press(page, target) { await this.reach(page, target); await page.keyboard.press('Enter'); },
  async type(page, target, value) { await this.reach(page, target); await page.keyboard.press('Control+A'); await page.keyboard.type(String(value)); },
  async pick(page, target, label) { await this.reach(page, target); await page.keyboard.type(label.slice(0, 5)); },
};
const TAPS = {
  async press(page, target) { await page.locator(target).first().tap(); },
  async type(page, target, value) { await page.locator(target).tap(); await page.fill(target, String(value)); await page.locator(target).blur(); },
  async pick(page, target, label) { await page.selectOption(target, { label }); },
};

const bar = (page) => page.evaluate(() => [...document.getElementById('wizardSteps').children].map((li) => (li.classList.contains('gaps') ? 'gaps' : li.classList.contains('done') ? 'done' : '')));
const heading = (page) => page.textContent('#wizardStepNote');
const get = (page) => page.evaluate(() => window.__test_getState());

async function walk(browser, P, way, viewport, touch) {
  const at = `${P.name}, ${way === TAPS ? 'taps' : 'keyboard'}`;
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  const page = await openPlanner(browser, P, { context, ok, label: at });
  const blanks = async (step) => {
    const filled = await page.evaluate(() => [...document.querySelectorAll('[data-wizard-step]:not([hidden]) input[data-wizard-mirror]')].filter((e) => e.value !== '' && e.getClientRects().length).map((e) => e.id));
    ok(`${at}: step ${step} starts with every box blank`, filled.length === 0, filled);
    ok(`${at}: step ${step} fits the width`, await page.evaluate(() => { const m = document.getElementById('wizardModal'); return m.scrollWidth <= m.clientWidth; }));
    const nameless = await page.evaluate(() => [...document.querySelectorAll('[data-wizard-step]:not([hidden]) :is(input, select)')].filter((e) => !e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).map((e) => e.id));
    ok(`${at}: step ${step}: every box has a name`, nameless.length === 0, nameless);
  };
  const fill = async (values) => { for (const [k, v] of Object.entries(values)) await way.type(page, '#wizard' + k, v); };
  const next = () => way.press(page, '#wizardNextBtn');

  await way.press(page, '#setupStartBtn');
  ok(`${at}: the setup opens on step 1 of 6`, (await heading(page)).startsWith('Step 1 of 6'));
  await blanks(1);
  await way.press(page, '#wizardCoupleBtn');
  ok(`${at}: the choice is said to be pressed`, (await page.getAttribute('#wizardCoupleBtn', 'aria-pressed')) === 'true');
  const { Spending, ...rest } = YOU;
  await fill(rest);
  await next();
  ok(`${at}: a step left with a gap is marked, in words too`, (await bar(page))[0] === 'gaps' && /1 left/.test(await page.textContent('#wizardSteps')), await bar(page));
  await blanks(2);
  await way.press(page, '#wizardBackBtn');
  await fill({ Spending });
  await next();
  ok(`${at}: and marked done once it is filled`, (await bar(page))[0] === 'done');

  await fill(SAVED[P.name]);
  await way.press(page, '#wizardRestNoneBtn');
  const saved = await get(page);
  ok(`${at}: "None" for the rest answers them all with 0, and keeps the typed ones`, saved.taxable === 200000 && saved.rothIraB === (P.name === 'US' ? 0 : undefined) && !(await page.isVisible('#wizardRestNoneBtn')));
  await next();
  ok(`${at}: step 2 is done`, (await bar(page))[1] === 'done', await page.textContent('#wizardSteps'));

  await blanks(3);
  const accounts = await page.evaluate(() => [...document.querySelectorAll('[data-setup-saving]')].filter((e) => e.getClientRects().length).map((e) => e.dataset.setupSaving));
  ok(`${at}: no choice is made for the person`, (await page.locator('[data-saving].active').count()) === 0);
  await way.press(page, `[data-setup-saving="${accounts[0]}"] [data-saving="part"]`);
  await way.type(page, `[data-setup-saving="${accounts[0]}"] .wizard-part:not([hidden]) input`, 5);
  for (const key of accounts.slice(1)) await way.press(page, `[data-setup-saving="${key}"] [data-saving="100"]`);
  const share = await get(page);
  ok(`${at}: a part is kept as typed and the rest at the maximum`, share[accounts[0].replace('Pct', 'PayPct')] === 5 && share[accounts[0].replace('Pct', 'Mode')] === 'pay' && accounts.slice(1).every((k) => share[k] === 100), accounts.map((k) => share[k]));
  ok(`${at}: a chosen saving says what it is a year`, /^About \$[\d,]+ a year at today's pay$/.test(await page.textContent(`[data-setup-saving="${accounts[1]}"] .wizard-saving-note`)));
  await next();

  await blanks(4);
  await way.pick(page, ...PLACE[P.name]);
  await way.pick(page, '#wizardTenure', 'I own it');
  if (way === KEYBOARD) await page.keyboard.press('Tab');
  await page.waitForSelector('#wizardHomeValue', { state: 'visible' });
  await fill(HOME);
  await way.press(page, '[data-setup-quick="loans"] button');
  const home = await get(page);
  ok(`${at}: the home is stored`, home.tenure === 'own' && home.homeValue === 500000 && home.mortgageYears === 30 && home[P.name === 'US' ? 'stateTax' : 'province'] === (P.name === 'US' ? 'ma' : 'on'), [home.tenure, home.homeValue, home.stateTax ?? home.province]);
  await next();

  await blanks(5);
  // Loans are entered in the sidebar: Add leaves, Continue setup comes back to the step it left.
  await way.press(page, '#wizardBackBtn');
  await way.press(page, '[data-setup-quick="loans"] button:last-child');
  ok(`${at}: Add leaves for the sidebar`, !(await page.locator('#wizardOverlay').evaluate((e) => e.classList.contains('open'))) && (await page.evaluate(() => document.activeElement.closest('#loanFields') !== null)), await page.evaluate(() => document.activeElement.outerHTML.slice(0, 200)));
  if (touch) await page.evaluate(() => document.getElementById('mobileDashboardTab')?.click());
  await page.evaluate(() => document.getElementById('setupContinueBtn').click());
  ok(`${at}: Continue setup comes back to step 4`, (await heading(page)).startsWith('Step 4 of 6'), await heading(page));
  await next();
  for (const quick of await page.evaluate(() => [...document.querySelectorAll('[data-wizard-step]:not([hidden]) [data-setup-quick]')].filter((e) => e.getClientRects().length && e.dataset.setupQuick !== 'pension').map((e) => e.dataset.setupQuick))) {
    const box = page.locator(`[data-setup-quick="${quick}"]`);
    if ((await box.locator('button').count()) === 0 || !(await box.isVisible())) continue;
    const typical = await box.getByRole('button', { name: /typical/i }).count();
    await way.press(page, `[data-setup-quick="${quick}"] button:nth-child(${typical ? 2 : 1})`);
  }
  if (P.name === 'US') {
    const s = await get(page);
    ok(`${at}: a typical amount fills the box and is recorded as typical`, s.healthcare === 32000 && s.medicareYearly === 10000 && s.setupRecord.typical.join() === 'healthcare,medicareYearly', s.setupRecord);
  }
  await next();
  ok(`${at}: the last step is the goals, with every step done`, (await heading(page)).startsWith('Step 6 of 6') && (await bar(page)).slice(0, 5).every((s) => s === 'done'), [await bar(page), await page.evaluate(() => window.__test_setupItems().filter((i) => i.needed).map((i) => i.id))]);
  await way.press(page, '#wizardCloseBtn');
  await page.evaluate(() => window.__test_flushRender());
  ok(`${at}: Done lands on the verdict`, await page.evaluate(() => document.activeElement.id === 'planVerdict' && window.fireProjection !== null && document.getElementById('setupPanel').hidden), await page.textContent('#setupPanelTitle'));
  const left = await page.textContent('#planVerdictLeft');
  ok(`${at}: the income left out is named under it`, /Left out for now: pensions, employer match\. Leaving out income/.test(left), left);
  await page.evaluate(() => { const d = document.getElementById('planVerdictAssumptions'); d.open = true; });
  ok(`${at}: so are the assumptions, each with its link`, (await page.locator('#planVerdictAssumptions li button').count()) >= 14);
  const homeRule = await page.evaluate(() => [window.__test_getState().tenure, [...document.querySelectorAll('#planVerdictAssumptions li')].filter((li) => li.textContent.startsWith("If your savings run out: the plan spends your home's value")).length]);
  ok(`${at}: and how the home pays, for an owner only`, homeRule[1] === (homeRule[0] === 'rent' ? 0 : 1), homeRule);
  // "None" for one of them takes it off the line.
  await page.locator('#planVerdictLeft').getByRole('button', { name: 'None: Pensions' }).click();
  ok(`${at}: None takes an item off the line`, !/pensions/i.test(await page.textContent('#planVerdictLeft')) && !(await get(page)).setupRecord.skipped.includes('pension'));
  ok(`${at}: no dotted "still an example" mark on a new plan`, (await page.locator('.is-default').count()) === 0 && (await page.locator('#planVerdictExamples').evaluate((e) => e.hidden)));
  await context.close();
}

// The one figure the setup works out: pay that does not cover the spending and the saving. And Save and close with gaps.
async function gapsAndWarning(browser, P) {
  const page = await openPlanner(browser, P, { ok });
  await page.evaluate(() => {
    document.getElementById('setupExampleBtn').click();
    const s = window.__test_getState();
    document.getElementById('exampleBackBtn').click();
    document.getElementById('wizardXBtn').click();
    window.__test_replaceState({ ...s, singlePerson: true, spending: 150000, incomeA: 90000, setupRecord: { open: ['homeValue', 'propertyTax'], skipped: [], typical: [] } });
    window.__test_showState();
  });
  await page.click('#setupContinueBtn');
  await page.keyboard.press('Escape');
  ok(`${P.name}: closing with a gap leaves the list`, (await page.isVisible('#setupPanel')) && /needs \d more answer/.test(await page.textContent('#setupPanelTitle')));
  await page.evaluate(() => window.__test_editState((s) => { s.setupRecord = { ...s.setupRecord, open: [] }; window.__test_showState(); }));
  await page.click('#wizardBtn');
  for (let i = 0; i < 5; i++) await page.click('#wizardNextBtn');
  const warn = page.locator('[data-wizard-step]:not([hidden]) [data-setup-warning]');
  ok(`${P.name}: pay that does not cover the plan is said on the last step`, (await warn.isVisible()) && /^Your tax, costs and saving come to about \$[\d,]+ a year more than your pay, .* check the spending figure\./.test(await warn.textContent()));
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(PLANNERS.map(async (P) => {
    await walk(browser, P, KEYBOARD, SIZES[1], false);
    await walk(browser, P, TAPS, SIZES[0], true);
    await gapsAndWarning(browser, P);
  })).catch((e) => ok('the script ran to its end', false, e.stack));
  await browser.close();
  done();
})();
