// UI check (CI: `npm run test:ui`): a new plan filled in the way people really do it, key by key: typos, emptied boxes, a label clicked
// instead of its slider, "Choose" picked again, a refused age, and what must not be left behind (a note, a step, a figure, a saved plan)
// after an undo, a fresh start or a visit to the example. Both planners.
//   node test_fresh_typing.js
const { chromium } = require('playwright');
const { PLANNERS, reporter, openPlanner, tool } = require('./tests/helpers/fresh-page.js');
const { ok, done } = reporter('test_fresh_typing');

const get = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__test_getState())));
const open = async (page, key) => (await get(page)).setupRecord.open.includes(key);
const section = (page, key) => page.evaluate((k) => window.__test_openSection(k), key);
// The example household as a plan of the person's own, with these keys still to answer.
const ownPlan = (page, record, patch = {}) =>
  page.evaluate(([record, patch]) => {
    document.getElementById('exampleBtn').click();
    const s = window.__test_getState();
    document.getElementById('exampleBackBtn').click();
    document.getElementById('wizardXBtn').click();
    window.__test_replaceState({ ...s, ...patch, setupRecord: record && { open: [], skipped: [], typical: [], ...record } });
    window.__test_showState();
  }, [record, patch]);
const retype = async (page, box, text) => { await page.click(box); await page.keyboard.press('Control+A'); await page.keyboard.type(text); };

async function sidebar(browser, P) {
  const page = await openPlanner(browser, P, { ok });
  const place = P.name === 'US' ? 'stateTax' : 'province',
    named = P.name === 'US' ? 'Massachusetts' : 'Ontario';
  await section(page, 'profile');
  await page.click('#householdCoupleBtn');
  await page.selectOption('#' + place, { label: named });
  ok(`${P.name}: "Choose" goes once a place is picked`, (await page.locator(`#${place} option[value=""]`).count()) === 0);
  await page.evaluate((id) => {
    const el = document.getElementById(id);
    if (!el.querySelector('option[value=""]')) el.prepend(new Option('Choose', ''));
    el.value = '';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, place);
  ok(`${P.name}: an empty choice is never stored`, (await get(page))[place] !== '' && (await page.inputValue('#' + place)) !== '');

  await section(page, 'timeline');
  // The label and its badge are not the slider.
  await page.click('label[for="retireAgeA"] .setup-mark');
  ok(`${P.name}: a click on "Needed" answers nothing`, await open(page, 'retireAgeA'));
  // A typo: 54, one digit back, back to nothing, then 45.
  await page.click('#ageA');
  await page.keyboard.type('54');
  await page.keyboard.press('Backspace');
  ok(`${P.name}: a digit taken back leaves what was typed`, (await page.inputValue('#ageA')) === '5', await page.inputValue('#ageA'));
  await page.keyboard.press('Backspace');
  ok(`${P.name}: an emptied box stays empty`, (await page.inputValue('#ageA')) === '' && (await open(page, 'ageA')));
  await page.keyboard.type('45');
  await page.keyboard.press('Tab');
  ok(`${P.name}: and takes the right age`, (await get(page)).ageA === 45 && !(await open(page, 'ageA')) && (await page.inputValue('#ageA')) === '45');
  // Enter answers at once, with the value on screen; an arrow key that cannot move the slider answers only if nothing moved it meanwhile.
  const keys = await page.evaluate(() => {
    const el = document.getElementById('retireAgeA'), isOpen = () => window.__test_getState().setupRecord.open.includes('retireAgeA');
    const press = (key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    press('ArrowRight');
    window.__test_editState((s) => { s.retireAgeA = 68; });
    return new Promise((done) => setTimeout(() => {
      const late = isOpen();
      window.__test_editState((s) => { s.retireAgeA = 55; });
      window.__test_showState();
      press('Enter');
      const atOnce = !isOpen();
      window.__test_editState((s) => { s.setupRecord = { ...s.setupRecord, open: [...s.setupRecord.open, 'retireAgeA'] }; });
      window.__test_showState();
      done([late, atOnce]);
    }, 50));
  });
  ok(`${P.name}: a key press never answers with a value it did not show`, keys[0] && keys[1], keys);
  // The slider itself, clicked where it rests, is an answer; then an age that is refused on the way.
  await page.click('#retireAgeA');
  ok(`${P.name}: a click on the slider answers it`, !(await open(page, 'retireAgeA')));
  await page.evaluate(() => { const el = document.getElementById('retireAgeA'); el.value = 55; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await retype(page, '#ageA', '650');
  await page.keyboard.press('Tab');
  let s = await get(page);
  ok(`${P.name}: a refused age asks for nothing again`, s.ageA === 45 && s.retireAgeA === 55 && !s.setupRecord.open.includes('retireAgeA'), [s.ageA, s.retireAgeA, s.setupRecord.open]);
  ok(`${P.name}: and leaves no note at the retirement age`, (await page.locator('.field-note[data-for="retireAgeA"]').count()) === 0);
  // A real move asks again and says so; the note goes with the undo.
  await retype(page, '#ageA', '65');
  await page.keyboard.press('Tab');
  ok(`${P.name}: an age past the retirement age asks again, and says so`, (await open(page, 'retireAgeA')) && /asked again/.test(await page.locator('.field-note[data-for="retireAgeA"]').textContent()));
  await page.evaluate(() => document.getElementById('undoBtn').click());
  s = await get(page);
  ok(`${P.name}: undone, the note is gone too`, s.retireAgeA === 55 && (await page.locator('.field-note[data-for="retireAgeA"]').count()) === 0, [s.ageA, s.retireAgeA]);
  await page.context().close();
}

async function setup(browser, P) {
  const page = await openPlanner(browser, P, { ok });
  await ownPlan(page, { open: ['homeValue'] }, { singlePerson: false, ageA: 45, ageB: 43, retireAgeA: 62, retireAgeB: 61 });
  await page.click('#wizardBtn');
  await retype(page, '#wizardRetireAgeA', '');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
  let s = await get(page);
  ok(`${P.name}: an emptied retirement age keeps the one given`, s.retireAgeA === 62 && (await page.inputValue('#wizardRetireAgeA')) === '62', s.retireAgeA);
  await page.click('#wizardSpending');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
  s = await get(page);
  ok(`${P.name}: an emptied dollar box shows the $0 it now counts as`, s.spending === 0 && (await page.inputValue('#wizardSpending')) === '$0', [s.spending, await page.inputValue('#wizardSpending')]);
  await page.click('#wizardNextBtn');
  await page.click('#wizardNextBtn');
  const box = page.locator('[data-setup-saving]').first();
  await box.locator('[data-saving="part"]').click();
  const part = box.locator('.wizard-part:not([hidden]) input'),
    typed = await part.getAttribute('data-wizard-mirror'); // the percent of pay
  await part.fill('20');
  await page.keyboard.press('Tab');
  await part.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
  ok(`${P.name}: an emptied percent keeps the one given`, (await get(page))[typed] === 20 && (await part.inputValue()) === '20', (await get(page))[typed]);
  // An Add leaves a step to come back to, but not into another plan.
  await page.click('#wizardNextBtn');
  await page.click('[data-setup-quick="loans"] button:last-child');
  page.once('dialog', (d) => d.accept());
  await page.click('#resetBtn');
  await page.click('#setupStartBtn');
  await page.click('#wizardOneBtn');
  await page.click('#wizardCloseBtn');
  await page.click('#setupContinueBtn');
  ok(`${P.name}: after a fresh start, Continue setup opens the first gap`, (await page.textContent('#wizardStepNote')).startsWith('Step 1 of 6'), await page.textContent('#wizardStepNote'));
  await page.context().close();
}

// What a person is told: why a box is asked again, what a figure means, and every assumption in words.
async function said(browser, P) {
  const page = await openPlanner(browser, P, { ok });
  await ownPlan(page, { open: ['homeValue', 'mortgagePrincipal'] }, { singlePerson: false, ageA: 45, ageB: 43, retireAgeA: 60, retireAgeB: 61, tenure: 'own', mortgage: 200000 });
  await page.click('#wizardBtn');
  await retype(page, '#wizardAgeA', '63');
  await page.keyboard.press('Tab');
  const note = (id) => page.evaluate((i) => document.querySelector(`.field-note[data-for="${i}"]`)?.textContent ?? '', id);
  ok(`${P.name}: the setup says why a retirement age is asked again`, /^60 is before the age you gave/.test(await note('wizardRetireAgeA')) && (await page.inputValue('#wizardRetireAgeA')) === '', await note('wizardRetireAgeA'));
  await retype(page, '#wizardRetireAgeA', '66');
  await page.keyboard.press('Tab');
  ok(`${P.name}: and the note goes with the answer`, (await note('wizardRetireAgeA')) === '' && (await note('retireAgeA')) === '');
  await page.click('#wizardNextBtn');
  await page.click('#wizardNextBtn');
  if (P.name === 'Canada') {
    const box = page.locator('[data-setup-saving="tfsaPctA"]');
    await box.locator('[data-saving="part"]').click();
    ok('Canada: the TFSA share is a share of pay', /Share of pay/.test(await box.locator('.wizard-part label').textContent()));
  }
  await page.click('#wizardNextBtn');
  await retype(page, '#wizardMortgagePrincipal', '150000');
  await page.keyboard.press('Tab');
  ok(`${P.name}: an original mortgage below what is owed says so in the setup`, /less than the \$200,000 still owed/.test(await note('wizardMortgagePrincipal')), await note('wizardMortgagePrincipal'));
  ok(`${P.name}: and at the side`, /less than the \$200,000 still owed/.test(await note('mortgagePrincipal')));
  await retype(page, '#wizardMortgagePrincipal', '250000');
  await page.keyboard.press('Tab');
  ok(`${P.name}: until it is right`, (await note('wizardMortgagePrincipal')) === '' && (await note('mortgagePrincipal')) === '');
  if (P.name === 'Canada') {
    await page.click('#wizardNextBtn');
    const basis = await page.textContent('[data-wizard-basis="cppBenefitBasisA"]');
    ok('Canada: the CPP box says which age its amount is for', /amount at 65/.test(basis), basis);
  }
  await page.keyboard.press('Escape');
  ok(`${P.name}: Escape lands on the list`, await page.evaluate(() => document.activeElement.id === 'setupPanelTitle'), await page.evaluate(() => document.activeElement.id));
  for (const [what, patch] of [['an owner', { tenure: 'own' }], ['a buyer', { tenure: 'rentThenBuy', buyAge: 70, rent: 2000 }]]) {
    await ownPlan(page, {}, { ...patch, singlePerson: false });
    await page.evaluate(() => { document.getElementById('planVerdictAssumptions').open = true; });
    const lines = await page.locator('#planVerdictAssumptions li').allTextContents();
    const odd = lines.filter((l) => /[a-z][A-Z]\w*:|: (true|false|on|off|undefined|null|atClaim|at65|[\d.]+)?$|\?/.test(l.replace('Medicaid', '')));
    ok(`${P.name}: every assumption for ${what} is said in words`, lines.length > 14 && odd.length === 0, odd.length ? odd : lines);
    // Each link goes to a control that shows.
    const lost = await page.evaluate(() => [...document.querySelectorAll('#planVerdictAssumptions li button')].filter((b) => { b.click(); return document.activeElement === b || document.activeElement === document.body; }).map((b) => b.getAttribute('aria-label')));
    ok(`${P.name}: and each link for ${what} goes to its control`, lost.length === 0, lost);
  }
  await page.click('#wizardBtn');
  await page.keyboard.press('Escape');
  ok(`${P.name}: on a finished plan Escape goes back to Get started`, await page.evaluate(() => document.activeElement.id === 'wizardBtn'), await page.evaluate(() => document.activeElement.id));
  await page.context().close();
}

// Waits up to 8 s for `check`; the check after it reports a wait that ran out.
async function until(check) {
  for (const end = Date.now() + 8000; Date.now() < end && !(await check()); ) await new Promise((r) => setTimeout(r, 50));
}
async function leftBehind(browser, P) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await openPlanner(browser, P, { context, ok });
  await ownPlan(page, {});
  await page.evaluate(() => window.__test_flushRender());
  // The cash flow diagram must not come back into an unfinished plan's page with a resize.
  await page.evaluate(() => { document.getElementById('sankeyCard').open = true; });
  await page.waitForFunction(() => document.getElementById('sankeySvg').childElementCount > 0);
  await page.evaluate(() => window.__test_editState((s) => { s.setupRecord = { ...s.setupRecord, open: ['homeValue', 'propertyTax'] }; window.__test_showState(); }));
  await page.setViewportSize({ width: 1180, height: 900 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  ok(`${P.name}: a resize draws no old cash flow`, (await page.locator('#sankeySvg > *').count()) === 0);
  // The scenario card counts down with the panel.
  const lock = () => page.evaluate(() => document.getElementById('scenarioLockNote').textContent);
  ok(`${P.name}: the scenario card says how many answers are missing`, /2 more answers/.test(await lock()), await lock());
  await page.evaluate(() => window.__test_editState((s) => { s.setupRecord = { ...s.setupRecord, open: ['homeValue'] }; window.__test_showState(); }));
  ok(`${P.name}: and keeps count`, /1 more answer/.test(await lock()), await lock());
  // The assistant reads the result right after the last answer, before the page has drawn it.
  await section(page, 'housing');
  const reply = await page.evaluate(() => {
    const el = document.getElementById('homeValue');
    el.value = '500000';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return window.__tools.find((t) => t.name === 'read_fire_projection').execute({});
  });
  ok(`${P.name}: the assistant gets the results at once`, reply !== null && typeof reply === 'object' && reply.status === undefined, reply);

  // The example's dollar view and its save status stay in the example.
  await page.evaluate(() => { document.getElementById('realBtn').click(); document.getElementById('exampleBtn').click(); document.getElementById('nominalBtn').click(); });
  await page.waitForTimeout(400);
  const stored = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), P.key);
  ok(`${P.name}: the dollar view picked in the example is not saved`, (await stored()).mode === 'real');
  await page.evaluate(() => document.getElementById('exampleBackBtn').click());
  ok(`${P.name}: and goes with it`, (await page.getAttribute('#realBtn', 'aria-checked')) === 'true');

  // Start over takes the saved plan away, whichever tab wrote it last.
  await page.waitForTimeout(400);
  const two = await openPlanner(browser, P, { context, ok, label: `${P.name}, second tab` });
  await page.evaluate(() => window.__test_editState((s) => { s.spending = 61000; window.__test_showState(); }));
  await page.evaluate(() => { const el = document.getElementById('spending'); el.value = '62000'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  // The first tab's save lands before the second tab clears it, however slow the machine (a background tab's timers are slowed too).
  await until(async () => (await stored())?.state.spending === 62000);
  two.once('dialog', (d) => d.accept());
  await two.click('#resetBtn');
  await until(async () => (await stored()) === null);
  ok(`${P.name}: Start over clears what is saved in this browser`, (await stored()) === null);
  await two.evaluate(() => { document.getElementById('exampleBtn').click(); });
  await until(async () => /not saved/.test(await two.textContent('#saveStatus')));
  ok(`${P.name}: an example over a blank plan says nothing is saved`, /not saved/.test(await two.textContent('#saveStatus')), await two.textContent('#saveStatus'));
  await context.close();
}

// The loose ends a first-time user met (2026-12-28): a blank loan taken for an answer, a match typed as a share of the contribution, the
// verdict hidden behind the top bar after Done, and US account names in Canada's table.
async function looseEnds(browser, P) {
  const page = await openPlanner(browser, P, { ok });
  const one = { singlePerson: true, ageA: 40, retireAgeA: 60, incomeA: 85000, tenure: 'rent', rent: 1500, matchA: 0 };
  await ownPlan(page, { open: ['loans'], skipped: ['matchA'] }, { ...one, spending: 42000, loans: [] });
  const loanLine = () => page.evaluate(() => document.querySelector('#loanFields').closest('details.group').querySelector('.group-state').textContent);
  const row = page.locator('#setupPanel [data-item="loans"]');
  await row.getByRole('button', { name: /^Enter/ }).click();
  await page.click('#loanFields [data-dyn-add]');
  ok(`${P.name}: a blank loan answers nothing`, (await open(page, 'loans')) && (await row.count()) === 1 && (await loanLine()) === '1 needed', await loanLine());
  ok(`${P.name}: the list says what it waits for`, /still needs its amounts/.test(await row.textContent()), await row.textContent());
  ok(`${P.name}: "No other loans" goes once a loan is there`, (await page.locator('#loansNoneBtn').count()) === 0);
  const box = (k) => `#loanFields [data-dyn-i="0"][data-dyn-k="${k}"]`;
  ok(`${P.name}: the row says it is not counted yet`, /Enter the remaining balance and the loan term/.test(await page.textContent('#loanFields')));
  // A name has the row's whole width: beside its label the box cut off "e.g. Car loan".
  ok(`${P.name}: a loan's name fits its box`, await page.locator(box('name')).evaluate((el) => { el.value = 'Student loan, Partner A'; const fits = el.scrollWidth <= el.clientWidth; el.value = ''; return fits; }));
  await retype(page, box('balance'), '18000');
  await page.keyboard.press('Tab');
  ok(`${P.name}: a balance with no term is still not an answer`, await open(page, 'loans'));
  await row.getByRole('button', { name: /^Enter/ }).click();
  ok(`${P.name}: Enter goes to the box it waits for`, await page.evaluate(() => document.activeElement.dataset.dynK === 'term'));
  ok(`${P.name}: no "None" that would delete the loan`, (await row.getByRole('button', { name: /^None/ }).count()) === 0);
  await retype(page, box('term'), '5');
  const finished = !(await open(page, 'loans'));
  await page.keyboard.press('Backspace');
  ok(`${P.name}: the last digit finishes the plan, and taken back does not`, finished && (await open(page, 'loans')));
  await page.keyboard.type('5');
  await page.keyboard.press('Tab');
  ok(`${P.name}: a loan with its amounts is one`, !(await open(page, 'loans')) && !(await row.isVisible()), await get(page).then((s) => [s.setupRecord.open, s.loans]));

  // The match in the setup, then Done on the last step, which finishes the plan.
  await page.evaluate(() => { window.__test_editState((s) => { s.setupRecord.open = ['spending']; }); window.__test_showState(); });
  await page.click('#wizardBtn');
  await page.click('#wizardSpending');
  await page.keyboard.type('42000');
  await page.click('#wizardNextBtn');
  await page.click('#wizardNextBtn');
  const note = () => page.evaluate(() => { const el = document.querySelector('#wizardMatchA ~ .match-amount'); return el && { text: el.textContent, warn: el.classList.contains('warn'), side: document.querySelector('#matchA ~ .match-amount').textContent }; });
  ok(`${P.name}: no match, no line`, (await note()) === null);
  await retype(page, '#wizardMatchA', '50');
  await page.keyboard.press('Tab');
  let n = await note();
  ok(`${P.name}: 50 is shown in dollars, with a warning`, n && n.warn && n.text.startsWith('About $42,500 a year') && /enter 3\.$/.test(n.text) && n.side === n.text, n);
  await retype(page, '#wizardMatchA', '3');
  await page.keyboard.press('Tab');
  n = await note();
  ok(`${P.name}: 3 is not warned about`, n && !n.warn && n.text === "About $2,600 a year at today's pay.", n);
  while (await page.isVisible('#wizardNextBtn')) await page.click('#wizardNextBtn');
  await page.click('#wizardCloseBtn');
  // The scroll is smooth: wait until it rests.
  await page.waitForFunction(() => { const y = scrollY, was = window.__y; window.__y = y; return was === y; }, null, { polling: 150 });
  const seen = await page.evaluate(() => ({ word: document.querySelector('#planVerdict .verdict-word').getBoundingClientRect().top, bar: document.querySelector('.topbar').getBoundingClientRect().bottom }));
  ok(`${P.name}: after Done the verdict's word is below the top bar`, seen.word >= seen.bar, seen);
  const heads = await page.evaluate(() => [...document.querySelectorAll('.year-table th')].map((th) => th.textContent));
  const names = P.name === 'US' ? ['Taxable', 'Traditional', 'Roth'] : ['Non-registered', 'RRSP', 'TFSA'];
  ok(`${P.name}: the table names this country's accounts`, names.every((h) => heads.includes(h)) && (P.name === 'US' || !heads.some((h) => /Traditional|Roth/.test(h))), heads);

  // On a plan with results, a loan being entered takes nothing away.
  await section(page, 'spending');
  await page.click('#loanFields [data-dyn-add]');
  ok(`${P.name}: a loan added later keeps the results`, !(await open(page, 'loans')) && (await page.isVisible('#planVerdict')));
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  const run = (what, fn) => fn.catch((e) => ok(`${what} ran to its end`, false, e.stack));
  await Promise.all(PLANNERS.flatMap((P) => [run(`${P.name} sidebar`, sidebar(browser, P)), run(`${P.name} setup`, setup(browser, P)), run(`${P.name} said`, said(browser, P)), run(`${P.name} left behind`, leftBehind(browser, P)), run(`${P.name} loose ends`, looseEnds(browser, P))]));
  await browser.close();
  done();
})();
