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
  ok(`${at}: what is left over is said, with the projection's own figure`, v.over > 5000 && v.budget === `About ${about(v.over)} a year is left over after tax, costs and saving, and the plan invests it. If you would spend it, raise the spending figure.` && v.contrib === null, v);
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
  await page.click('#wizardCoupleBtn');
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
  ok(`${at}: nor in the CSV's columns`, !/Partner A/.test(head) && /"?Age"?,/.test(head), head);
  if (P.name === 'US') ok(`${at}: the filing status is spelled out`, (await page.textContent('#mfjBtn')) === 'Married filing jointly');
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(PLANNERS.map(async (P) => {
    const runs = [() => presses(browser, P, true), () => presses(browser, P, false), ...SIZES.map((v) => () => monthly(browser, P, v)), () => budget(browser, P), () => noPay(browser, P), () => names(browser, P)];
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
