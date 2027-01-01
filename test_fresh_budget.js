// UI check (CI: `npm run test:ui`): what a first-time user is told about a plan that does not add up, in both planners. What a year leaves
// over (and the plan invests) or lacks stands under the verdict and on the setup's last step; a yearly cost shows what it is a month, with a
// warning when yearly spending looks like a month's; a tap on a button lands though leaving the box above it moves the button; nobody without
// pay is asked for a retirement age or yearly saving, until pay is given; and a one-person plan never says "Partner A".
// The taps are at coordinates measured before the tap: Playwright's own tap waits for the button to come to rest, which hides the fault.
//   node test_fresh_budget.js
const { chromium } = require('playwright');
const { PLANNERS, SIZES, reporter, openPlanner } = require('./tests/helpers/fresh-page.js');
const { ok, done } = reporter('test_fresh_budget');

const C = {
  US: { saving: ['saving401kA', 'savingIraA'], savingB: ['saving401kB', 'savingIraB'], main: 'k401PctA', person: { k401ModeA: 'pay', k401PayPctA: 10, stateTax: 'tx', ssMonthlyA: 2500, ssStartAgeA: 67 }, over: { k401PayPctA: 10, trad401kA: 300000 } },
  Canada: { saving: ['savingRrspA', 'savingTfsaA'], savingB: ['savingRrspB', 'savingTfsaB'], main: 'rrspPctA', person: { rrspModeA: 'pay', rrspPayPctA: 10, province: 'on', cppMonthlyA: 1200 }, over: {} },
};
const RECORD = { open: [], skipped: [], typical: [] };
const get = (page) => page.evaluate(() => window.__test_getState());
const type = async (page, id, value) => {
  await page.evaluate((sel) => document.querySelector(sel).focus({ preventScroll: true }), id);
  await page.keyboard.press('Control+A');
  await page.keyboard.type(String(value));
};
const enter = async (page, id, value) => { await type(page, id, value); await page.locator(id).blur(); };
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
// Presses where the button is now, with a finger or the mouse, whatever moves meanwhile.
async function pressAt(page, id, touch) {
  const at = await page.evaluate((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2, document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest(sel) !== null];
  }, id);
  if (touch) await page.touchscreen.tap(at[0], at[1]);
  else {
    await page.mouse.move(at[0], at[1]);
    await page.mouse.down();
    await page.mouse.up();
  }
  return at[2];
}
const put = (page, id) => page.evaluate((sel) => document.querySelector(sel).scrollIntoView({ block: 'center' }), id);
const note = (page, id) => page.evaluate((sel) => {
  const el = document.querySelector(sel).parentNode.querySelector(':scope > .match-amount');
  return el && [el.textContent, el.classList.contains('warn')];
}, id);

async function presses(browser, P, touch) {
  const at = `${P.name}, ${touch ? 'a finger' : 'the mouse'}`;
  const boxes = P.name === 'US' ? ['RothIraB', 'RothIraA', 'Roth401kB', 'Cash'] : ['TfsaB', 'Cash'];
  const newContext = () => browser.newContext(touch ? { viewport: SIZES[0], hasTouch: true, isMobile: true } : { viewport: SIZES[1] });
  for (const box of boxes) {
    const page = await openPlanner(browser, P, { context: await newContext(), ok, label: at });
    await page.click('#setupStartBtn');
    await page.click('#wizardCoupleBtn');
    await page.click('#wizardNextBtn');
    await type(page, '#wizard' + box, 20000);
    await put(page, '#wizardRestNoneBtn');
    const there = await pressAt(page, '#wizardRestNoneBtn', touch);
    const s = await get(page),
      left = await page.evaluate(() => window.__test_setupItems().filter((i) => i.needed && document.querySelector('#wizardStep2').querySelector(`[data-wizard-mirror="${i.keys[0]}"]`)).map((i) => i.id));
    ok(`${at}: "None in the ones left blank" takes the first press after ${box}`, there && left.length === 0 && s[box[0].toLowerCase() + box.slice(1)] === 20000, [there, left]);
    await page.context().close();
  }
  // The other buttons: Next after the spending warning appears, None below the home costs, and a press on a button of the saving step.
  const page = await openPlanner(browser, P, { context: await newContext(), ok, label: at });
  await page.click('#setupStartBtn');
  await page.click('#wizardOneBtn');
  await enter(page, '#wizardAgeA', 34);
  await enter(page, '#wizardIncomeA', 85000);
  await type(page, '#wizardSpending', 3500);
  await pressAt(page, '#wizardNextBtn', touch);
  ok(`${at}: Next takes the first press`, (await page.isVisible('#wizardStep2')) && (await get(page)).spending === 3500);
  await page.click('#wizardNextBtn');
  await page.click('#wizardNextBtn');
  await page.selectOption('#wizardTenure', 'own');
  await type(page, '#wizardMaintenance', 200);
  await put(page, '[data-setup-quick="loans"] button');
  await pressAt(page, '[data-setup-quick="loans"] button', touch);
  ok(`${at}: None for the loans takes the first press`, !(await get(page)).setupRecord.open.includes('loans') && (await get(page)).maintenance === 200);
  ok(`${at}: the pressed button has the focus`, await page.evaluate(() => document.activeElement.closest('[data-setup-quick="loans"]') !== null));
  await page.context().close();
}

async function monthly(browser, P, viewport) {
  const at = `${P.name}, a month's figure at ${viewport.width}`;
  const page = await openPlanner(browser, P, { viewport, ok, label: at });
  await page.click('#setupStartBtn');
  await page.click('#wizardOneBtn');
  await enter(page, '#wizardSpending', 3500);
  ok(`${at}: the amount per month, no warning while the pay is unknown`, JSON.stringify(await note(page, '#wizardSpending')) === '["About $292 a month.",false]', await note(page, '#wizardSpending'));
  await enter(page, '#wizardAgeA', 34);
  await enter(page, '#wizardIncomeA', 85000);
  const said = ['About $292 a month. That is very little beside your pay. This box is for a whole year: if $3,500 is what you spend in a month, enter $42,000.', true];
  ok(`${at}: beside the pay it warns, in the setup and the sidebar`, JSON.stringify(await note(page, '#wizardSpending')) === JSON.stringify(said) && JSON.stringify(await note(page, '#spending')) === JSON.stringify(said), await note(page, '#wizardSpending'));
  ok(`${at}: no sideways scroll`, !(await wide(page)));
  await enter(page, '#wizardSpending', 42000);
  ok(`${at}: a year's figure does not`, JSON.stringify(await note(page, '#wizardSpending')) === '["About $3,500 a month.",false]', await note(page, '#wizardSpending'));
  // Somebody who lives on little without pay is left alone.
  await enter(page, '#wizardSpending', 3500);
  await enter(page, '#wizardIncomeA', 0);
  ok(`${at}: nor does a low figure without pay`, (await note(page, '#wizardSpending'))[1] === false);
  for (let i = 0; i < 3; i++) await page.click('#wizardNextBtn');
  await page.selectOption('#wizardTenure', 'own');
  await enter(page, '#wizardHomeInsurance', 200);
  await enter(page, '#wizardMaintenance', 6000);
  const costs = [await note(page, '#wizardHomeInsurance'), await note(page, '#homeInsurance'), await note(page, '#wizardMaintenance'), await note(page, '#maintenance')];
  ok(`${at}: home insurance and upkeep per month`, JSON.stringify(costs) === JSON.stringify([['About $17 a month.', false], ['About $17 a month.', false], ['About $500 a month.', false], ['About $500 a month.', false]]), costs);
  await page.context().close();
}

// A year's figure in a month's box, and a month's pay in a year's: said under the box, in the setup and the sidebar.
async function wrongPeriod(browser, P, viewport) {
  const at = `${P.name}, the wrong period at ${viewport.width}`, us = P.name === 'US';
  const page = await openPlanner(browser, P, { viewport, ok, label: at });
  const [box, side, yearly, twelfth] = us ? ['#wizardSsMonthlyA', '#ssMonthlyA', 32000, '$2,667'] : ['#wizardCppMonthlyA', '#cppMonthlyA', 18000, '$1,500'];
  await page.click('#setupStartBtn');
  await page.click('#wizardOneBtn');
  await enter(page, '#wizardAgeA', 34);
  await enter(page, '#wizardIncomeA', 7000);
  const pay = ['About $583 a month. This box is for a whole year: if $7,000 is what you earn in a month, enter $84,000.', false];
  ok(`${at}: a month's pay`, JSON.stringify(await note(page, '#wizardIncomeA')) === JSON.stringify(pay) && JSON.stringify(await note(page, '#incomeA')) === JSON.stringify(pay), await note(page, '#wizardIncomeA'));
  ok(`${at}: nothing under a pay not given`, (await note(page, '#incomeB')) === null);
  await enter(page, '#wizardIncomeA', 85000);
  ok(`${at}: a year's pay`, JSON.stringify(await note(page, '#wizardIncomeA')) === '["About $7,083 a month.",false]', await note(page, '#wizardIncomeA'));
  for (let i = 0; i < 6 && !(await page.isVisible(box)); i++) await page.click('#wizardNextBtn');
  ok(`${at}: nothing under a benefit not given`, (await note(page, box)) === null && (await note(page, side)) === null);
  await enter(page, box, yearly);
  const said = await note(page, box);
  ok(`${at}: a year's benefit`, said !== null && said[1] && said[0].endsWith(` This box is for one month: if $${yearly.toLocaleString('en-US')} is for a year, enter ${twelfth}.`) && JSON.stringify(await note(page, side)) === JSON.stringify(said), said);
  ok(`${at}: no sideways scroll`, !(await wide(page)));
  await enter(page, box, 2000);
  ok(`${at}: a month's benefit clears it`, (await note(page, box)) === null && (await note(page, side)) === null);
  await page.context().close();
}

// The housing goal compares only with what somebody entered (first-time user fixes, second round).
const HOME = { homeValue: 400000, propertyTax: 5000, homeInsurance: 1800, maintenance: 4000 };
async function housing(browser, P) {
  const at = `${P.name}, the housing goal`, c = C[P.name];
  const page = await openPlanner(browser, P, { ok, label: at });
  const person = { singlePerson: true, ageA: 35, retireAgeA: 60, incomeA: 85000, spending: 30000, taxable: 200000, cash: 40000, ...c.person };
  const settle = () => page.evaluate(() => { window.__test_flushRender(); window.__test_flushGuidance(); });
  const answer = async () => {
    await settle();
    return page.evaluate(() => {
      const el = document.querySelector('[data-goal-answer="house"]');
      return el && { text: el.querySelector('.goal-answer-text').textContent, link: el.querySelector('.goal-answer-link').textContent };
    });
  };
  const finishWith = async (answers, open) => {
    await finish(page, answers);
    await page.evaluate((o) => { window.__test_replaceState({ ...window.__test_getState(), guidanceGoals: ['house'], setupRecord: { open: o, skipped: [], typical: [] } }); window.__test_showState(); }, open);
  };
  const rentBox = () => page.evaluate(() => {
    const el = document.getElementById('rent'), label = document.querySelector('label[for="rent"]');
    return { shown: el.checkVisibility(), value: el.value, label: label.innerText, tip: label.querySelector('.info-tip').checkVisibility(), focus: document.activeElement === el };
  });
  // A renter who gave no home.
  await finishWith({ ...person, tenure: 'rent', rent: 1500 }, [...Object.keys(HOME), 'mortgage', 'mortgagePrincipal', 'mortgageRate', 'mortgageYears'].filter((k) => k !== 'mortgageYears'));
  let a = await answer();
  ok(`${at}: a renter without a home is asked for one, and told no figure`, a.text.startsWith('To compare with buying, choose Rent') && !/\$/.test(a.text), a);
  await page.click('[data-goal-answer="house"] .goal-answer-link');
  ok(`${at}: its link shows the choice`, await page.evaluate(() => document.getElementById('buyLaterBtn').checkVisibility() && document.activeElement.id === 'buyLaterBtn'));
  ok(`${at}: a renter's box keeps its own words`, /^Current monthly rent/.test((await rentBox()).label), await rentBox());
  // The home entered, one cost still open; then answered with 0.
  await finishWith({ ...person, tenure: 'rent', rent: 1500, ...HOME, propertyTax: 0 }, ['propertyTax']);
  ok(`${at}: one cost still open`, (await answer()).text.startsWith('To compare with buying'));
  await page.evaluate(() => window.__test_editState((s) => { s.setupRecord = { ...s.setupRecord, open: [] }; window.__test_showState(); }));
  a = await answer();
  ok(`${at}: answered with 0, the answer changes though no number did`, /\$400K home at \d+, with \d+% down and a [\d.]+% loan/.test(a.text) && !/To compare/.test(a.text), a);
  // Savings that do not cover the purchase: no figure, whatever the engine makes of it.
  await finishWith({ ...person, tenure: 'rent', rent: 2300, ...HOME, buyAge: 36, taxable: 0, cash: 20000, ...(P.name === 'US' ? {} : { tfsaA: 0, rrspA: 0 }) }, []);
  a = await answer();
  ok(`${at}: a purchase the savings don't cover gets no figure`, a.text === "Your savings wouldn't cover the down payment and closing costs of the $400K home at 36, so buying can't be compared with renting.", a);
  await page.evaluate(() => { window.__test_editState((s) => { s.tenure = 'rentThenBuy'; }); window.__test_showState(); });
  a = await answer();
  ok(`${at}: nor in a plan that buys later`, a.text.startsWith("Your savings wouldn't cover the down payment"), a);
  // An owner without a rent.
  await finishWith({ ...person, tenure: 'own', ...HOME, mortgagePrincipal: 300000, mortgage: 250000 }, ['rent']);
  a = await answer();
  ok(`${at}: an owner is asked for a rent`, a.text.endsWith('To compare with renting, enter what you would pay in rent.') && !/renting at/.test(a.text) && a.link === 'Enter a rent →', a);
  await page.click('[data-goal-answer="house"] .goal-answer-link');
  let box = await rentBox();
  ok(`${at}: the link leads to an empty rent box that says it is only compared`, box.shown && box.focus && box.value === '' && /^Monthly rent/.test(box.label) && /Only compared: your plan doesn't pay it/.test(box.label) && !box.tip, box);
  const before = await page.evaluate(() => [window.__test_planVerdict().room, JSON.stringify(window.fireProjectionRows)]);
  await page.keyboard.type('20');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('guidance-change')));
  box = await rentBox();
  ok(`${at}: a half-typed rent survives a goal's change`, box.value.replace('$', '') === '20' && box.focus, box);
  await page.keyboard.type('00');
  await page.locator('#rent').blur();
  a = await answer();
  ok(`${at}: and is compared with`, /renting at \$2,000 a month/.test(a.text) && !/To compare/.test(a.text) && a.link === 'Housing settings →', a);
  ok(`${at}: the plan itself did not move`, JSON.stringify(await page.evaluate(() => [window.__test_planVerdict().room, JSON.stringify(window.fireProjectionRows)])) === JSON.stringify(before));
  await page.evaluate(() => document.querySelector('[data-goal="house"]').click());
  ok(`${at}: without the goal an owner has no rent box`, !(await rentBox()).shown);
  // An old plan: the example's rent is not named as something the verdict rests on.
  await page.evaluate(() => {
    const { setupRecord, ...s } = window.__test_getState();
    window.__test_replaceState({ ...s, rent: 2500, dismissedEstimates: [], guidanceGoals: ['house'] });
    window.__test_showState();
  });
  a = await answer();
  const examples = await page.textContent('#planVerdictExamples');
  ok(`${at}: an old plan's example rent is neither compared with nor named`, /^(Paying|An extra).*To compare with renting, change the rent, which is still the old example's/.test(a.text) && !/\brent\b/.test(examples), [a, examples]);
  ok(`${at}: and its box is there`, (await rentBox()).shown);
  // As a renter, every value of the old example's home has a check to press.
  await page.evaluate((home) => { window.__test_editState((s) => Object.assign(s, home, { tenure: 'rent', homeValue: 450000, maintenance: 6000, buyAge: 50, propertyTax: 0, homeInsurance: 0 })); window.__test_showState(); }, HOME);
  ok(`${at}: an old plan's example home is not compared with`, (await answer()).text.startsWith('To compare with buying, choose Rent → Buy in Housing. Its home still has values from the old example'));
  await page.click('#buyLaterBtn');
  const checks = await page.evaluate(() => ['homeValue', 'buyAge', 'propertyTax', 'homeInsurance', 'maintenance'].filter((id) => {
    const b = document.getElementById(id).closest('.field, .range-field').querySelector('.estimate-dismiss');
    if (!b) return true;
    b.click();
    return false;
  }));
  ok(`${at}: each has a check to press`, checks.length === 0, checks);
  await page.click('#rentBtn');
  a = await answer();
  ok(`${at}: and then it is`, /\$450K home/.test(a.text) && !/To compare/.test(a.text), a);
  await page.context().close();
}

// A later home's mortgage rate nobody gave: used, shown and listed as an assumption, and still asked of an owner who owes.
async function laterRate(browser, P) {
  const at = `${P.name}, a later home's rate`;
  const page = await openPlanner(browser, P, { ok, label: at });
  await finish(page, { singlePerson: true, ageA: 35, retireAgeA: 60, incomeA: 85000, spending: 30000, tenure: 'rentThenBuy', rent: 1500, buyAge: 40, ...HOME, ...C[P.name].person });
  await page.evaluate(() => { window.__test_replaceState({ ...window.__test_getState(), setupRecord: { open: ['mortgageRate'], skipped: [], typical: [] } }); window.__test_showState(); window.__test_flushRender(); });
  const see = () => page.evaluate(() => ({ box: document.getElementById('mortgageRate').value, needed: window.__test_setupItems().filter((i) => i.needed).map((i) => i.id), said: document.body.textContent.includes('Mortgage interest rate') }));
  let v = await see();
  ok(`${at}: the box shows the rate the plan uses, and nothing is asked`, Number(v.box) === 5.5 && v.needed.length === 0, v);
  const listed = await page.evaluate(() => [...document.querySelectorAll('#planVerdictAssumptions li')].map((li) => li.textContent).filter((x) => /mortgage interest rate/i.test(x)));
  ok(`${at}: listed with the assumptions`, listed.length === 1 && /5\.5%/.test(listed[0]), listed);
  await page.evaluate(() => { window.__test_editState((s) => { s.tenure = 'own'; s.mortgagePrincipal = 300000; s.mortgage = 250000; }); window.__test_showState(); });
  v = await see();
  ok(`${at}: an owner who owes is still asked, with an empty box`, v.box === '' && v.needed.length === 1, v);
  await page.context().close();
}

// A finished new plan: the fresh plan with the person's answers over it.
const finish = (page, answers) =>
  page.evaluate(([a, r]) => {
    window.__test_replaceState({ ...window.__test_getState(), ...a, setupRecord: r });
    window.__test_showState();
    window.__test_flushRender();
  }, [answers, RECORD]);
const verdict = (page) => page.evaluate(() => {
  window.__test_flushRender();
  const line = (id) => { const el = document.getElementById(id); return el.hidden ? null : el.textContent; };
  const r = window.fireProjectionRows[0];
  return { budget: line('planVerdictBudget'), contrib: line('planVerdictContrib'), over: r.cashTopUp + r.reinvested };
});
const about = (n) => '$' + (n < 10000 ? Math.round(n / 100) * 100 : Math.round(n / 1000) * 1000).toLocaleString('en-US');

async function budget(browser, P) {
  const at = `${P.name}, the yearly budget`, c = C[P.name];
  const page = await openPlanner(browser, P, { ok, label: at });
  const person = { singlePerson: true, ageA: 34, retireAgeA: 60, incomeA: 85000, matchA: 3, spending: 30000, tenure: 'rent', rent: 1400, ...c.person };
  await finish(page, person);
  let v = await verdict(page);
  ok(`${at}: what is left over is said, with the projection's own figure`, v.over > 5000 && v.budget === `While you work, about ${about(v.over)} a year is left over, and the plan invests it.` && v.contrib === null, v);
  await page.click('#wizardBtn');
  for (let i = 0; i < 5; i++) await page.click('#wizardNextBtn');
  const last = await page.textContent('#wizardStep6 [data-setup-warning]');
  ok(`${at}: and on the setup's last step`, last === v.budget && (await page.isVisible('#wizardStep6 [data-setup-warning]')), last);
  await page.click('#wizardCloseBtn');
  await finish(page, { ...person, spending: 60000, ...c.over });
  v = await verdict(page);
  ok(`${at}: costs above the pay are said plainly, once`, /^Your tax, costs and saving come to about \$[\d,]+ a year more than your pay, and .*savings.* If that is not what you planned, check the spending figure\.$/.test(v.budget) && !/pay doesn't cover both/.test(v.contrib ?? ''), v);
  if (P.name === 'US') ok(`${at}: the penalties keep their own line`, /^Early-withdrawal penalties from age 34 to \d+ come to about \$[\d.]+K\. Try lower contributions\.$/.test(v.contrib), v.contrib);
  await finish(page, { ...person, incomeA: 0, retireAgeA: 34, taxable: 900000 });
  v = await verdict(page);
  ok(`${at}: nothing about it for somebody retired`, v.budget === null, v.budget);
  // An unfinished plan keeps nothing of it.
  await finish(page, person);
  await page.evaluate(() => { window.__test_replaceState({ ...window.__test_getState(), setupRecord: { open: ['spending'], skipped: [], typical: [] } }); window.__test_showState(); });
  ok(`${at}: gone with the results`, (await page.textContent('#planVerdictBudget')) === '');
  await page.context().close();
}

async function noPay(browser, P) {
  const at = `${P.name}, no pay`, c = C[P.name];
  const page = await openPlanner(browser, P, { viewport: SIZES[0], ok, label: at });
  const needed = () => page.evaluate(() => window.__test_setupItems().filter((i) => i.needed).map((i) => i.id));
  await page.click('#setupStartBtn');
  ok(`${at}: nothing typed, no reason given`, !(await page.isVisible('[data-retire-note="A"]')) && !(await page.isVisible('[data-retire-note="B"]')));
  await enter(page, '#wizardIncomeB', 50000);
  ok(`${at}: nor with Partner B's pay typed before "a couple"`, !(await page.isVisible('[data-retire-note="B"]')));
  await page.click('#wizardCoupleBtn');
  await enter(page, '#wizardIncomeB', '');
  for (const [id, v] of [['AgeA', 40], ['AgeB', 38], ['IncomeA', 85000], ['RetireAgeA', 60], ['Spending', 40000]]) await enter(page, '#wizard' + id, v);
  let left = await needed();
  ok(`${at}: asked while the pay is not known`, left.includes('retireAgeB') && c.savingB.every((id) => left.includes(id)), left);
  await enter(page, '#wizardIncomeB', 0);
  left = await needed();
  ok(`${at}: a partner without pay is asked neither`, !left.includes('retireAgeB') && c.savingB.every((id) => !left.includes(id)) && c.saving.every((id) => left.includes(id)), left);
  ok(`${at}: and the plan counts no work`, (await get(page)).retireAgeB === 38, (await get(page)).retireAgeB);
  ok(`${at}: the step says why`, (await page.isVisible('[data-retire-note="B"]')) && (await page.textContent('[data-retire-note="B"]')) === 'Not asked, because the yearly pay is $0: the plan counts no paid work from now on.' && !(await page.isVisible('[data-retire-note="A"]')));
  await enter(page, '#wizardAgeB', 36);
  ok(`${at}: an age corrected later takes it along`, (await get(page)).retireAgeB === 36);
  await page.click('#wizardNextBtn');
  await page.click('#wizardNextBtn');
  const main = c.main.slice(0, -1);
  ok(`${at}: the saving step hides that partner's boxes and says why`, !(await page.isVisible(`[data-setup-saving="${main}B"]`)) && (await page.isVisible(`[data-setup-saving="${main}A"]`)) && (await page.textContent('[data-match-note="B"]')) === 'Yearly saving and employer match, Partner B: not asked, because the yearly pay in step 1 is $0.', await page.textContent('[data-match-note="B"]'));
  ok(`${at}: no sideways scroll`, !(await wide(page)));
  await page.click('#wizardBackBtn');
  await page.click('#wizardBackBtn');
  await enter(page, '#wizardIncomeB', 30000);
  left = await needed();
  ok(`${at}: pay given later brings the questions back`, left.includes('retireAgeB') && c.savingB.every((id) => left.includes(id)) && !(await page.isVisible('[data-retire-note="B"]')) && (await page.inputValue('#wizardRetireAgeB')) === '', left);
  // An income change later on is pay too.
  await enter(page, '#wizardIncomeB', 0);
  await page.evaluate(() => { window.__test_editState((s) => { s.incomeChanges = [{ owner: 'B', startAge: 45, endAge: 55, amount: 30000, unemployed: false }]; }); window.__test_flushRender(); });
  ok(`${at}: so does a job that starts later`, (await needed()).includes('retireAgeB') && (await needed()).includes(c.savingB[0]));
  await page.context().close();
}

// A one-person plan never names Partner A: the results, the guidance, the printed report and the CSV.
async function names(browser, P) {
  const at = `${P.name}, one person`;
  const page = await openPlanner(browser, P, { ok, label: at });
  await finish(page, { singlePerson: true, ageA: 50, retireAgeA: 60, incomeA: 85000, spending: 40000, tenure: 'rent', rent: 1400, taxable: 200000, lifeExpectancyA: 105, ...C[P.name].person,
    ...(P.name === 'US' ? { trad401kA: 100000, tradIraA: 5000, rothIraA: 20000, ssStartAgeA: 62 } : { rrspA: 100000, tfsaA: 20000 }) });
  // The old plan's guidance lists every field left at the example's value.
  await page.evaluate((names) => {
    const { setupRecord, ...s } = window.__test_getState();
    window.__test_replaceState({ ...s, dismissedEstimates: [], ...names });
    window.__test_showState();
    window.__test_flushRender();
    window.__test_flushGuidance();
    window.print = () => {};
    document.getElementById('printReportBtn').click();
  }, P.name === 'US' ? { ssMonthlyA: 2200 } : { cppMonthlyA: 900 });
  const found = await page.evaluate(() => {
    const out = [];
    for (const root of [document.querySelector('.content'), document.getElementById('printReport')]) {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const el = walk.currentNode.parentElement;
        if (/Partner A/.test(walk.currentNode.textContent) && (root.id === 'printReport' || el.checkVisibility())) out.push(walk.currentNode.textContent.trim().slice(0, 120));
      }
    }
    return { out, report: document.getElementById('printReport').textContent.length, guidance: document.getElementById('guidanceCard').textContent };
  });
  ok(`${at}: no "Partner A" in the results, the guidance or the report`, found.out.length === 0 && found.report > 1000, [found.out, found.report]);
  ok(`${at}: the guidance says "Your"`, /Your /.test(found.guidance), found.guidance);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportCsvBtn')]);
  const head = require('fs').readFileSync(await download.path(), 'utf8').split('\n').find((l) => l.includes('Calendar year'));
  ok(`${at}: nor in the CSV's columns, which have none for a Partner B`, !/partner/i.test(head) && /"?Age"?,/.test(head), head);
  if (P.name === 'US') ok(`${at}: the filing status is spelled out`, (await page.textContent('#mfjBtn')) === 'Married filing jointly');
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(PLANNERS.map(async (P) => {
    const runs = [() => presses(browser, P, true), () => presses(browser, P, false), ...SIZES.map((v) => () => monthly(browser, P, v)), ...SIZES.map((v) => () => wrongPeriod(browser, P, v)), () => housing(browser, P), () => laterRate(browser, P), () => budget(browser, P), () => noPay(browser, P), () => names(browser, P)];
    for (const run of runs) {
      try {
        await run();
      } catch (e) {
        ok(`${P.name}: ran to the end`, false, e.stack);
      }
    }
  }));
  await browser.close();
  done();
})();
