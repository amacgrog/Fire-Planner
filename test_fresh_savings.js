// UI check (CI: `npm run test:ui`): contributions as people know them, the rough Social Security and CPP estimates and the age of somebody already
// retired, in both planners. In the setup "Part of it" takes a percent of pay (the US IRA: dollars a year) and says the dollars and the most
// allowed; an old plan keeps its share of the limit; the sidebar's two buttons keep the dollars, change the projection and undo; the
// estimate is offered, never filled in; and a retirement age below the age now reads the same before and after a reload.
// The clock is held in 2027: the limits and the benefit formula are that year's (25,500; IRA 7,500; an estimate of 3,050).
//   node test_fresh_savings.js
const { chromium } = require('playwright');
const { PLANNERS, SIZES, reporter, openPlanner } = require('./tests/helpers/fresh-page.js');
const { ok, done } = reporter('test_fresh_savings');

const OWN = {
  US: { main: 'k401PctA', mode: 'k401ModeA', key: 'k401PayPctA', most: '$25,500', capped: 25500, group: 'retireContribGroupState', name: '401(k)' },
  Canada: { main: 'rrspPctA', mode: 'rrspModeA', key: 'rrspPayPctA', most: '$15,300', capped: 15300, group: null, name: 'RRSP' },
};
const wiz = (key) => '#wizard' + key[0].toUpperCase() + key.slice(1);
const get = (page) => page.evaluate(() => window.__test_getState());
const fill = async (page, id, value) => { await page.fill(id, String(value)); await page.locator(id).blur(); };
// A browser context whose date is held, so the year's figures do not change under the test.
async function contextOf(browser, viewport) {
  const context = await browser.newContext({ viewport });
  await context.clock.setFixedTime(new Date('2027-02-01T12:00:00'));
  return context;
}
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

async function setup(browser, P, viewport) {
  const o = OWN[P.name], at = `${P.name}, setup at ${viewport.width}`;
  const page = await openPlanner(browser, P, { context: await contextOf(browser, viewport), ok, label: at });
  const box = page.locator(`[data-setup-saving="${o.main}"]`);
  const note = () => box.locator('.wizard-saving-note').textContent();
  await page.click('#setupStartBtn');
  await page.click('#wizardOneBtn');
  for (const [id, v] of [['AgeA', 34], ['RetireAgeA', 60], ['IncomeA', 85000]]) await fill(page, '#wizard' + id, v);
  await page.click('#wizardNextBtn');
  // Words in a dollar box: refused, so not one left blank; None for that question clears the note.
  const words = page.locator('[data-wizard-mirror="taxable"] ~ .field-note');
  await page.click('#wizardTaxable');
  await page.keyboard.type('abc');
  await page.keyboard.press('Tab');
  ok(`${at}: words in a dollar box are refused`, (await words.textContent()) === 'This box takes a number.' && (await get(page)).setupRecord.open.includes('taxable'));
  await page.click('#wizardRestNoneBtn');
  ok(`${at}: None in the ones left blank skips them`, (await get(page)).setupRecord.open.includes('taxable') && !(await page.isVisible('#wizardRestNoneBtn')) && (await words.count()) === 1);
  await fill(page, '#wizardTaxable', 0);
  ok(`${at}: an amount clears the note`, (await words.count()) === 0 && !(await get(page)).setupRecord.open.includes('taxable'));
  await page.click('#wizardNextBtn');

  await box.locator('[data-saving="part"]').click();
  ok(`${at}: Part of it asks for a percent of pay, blank`, (await page.isVisible(wiz(o.key))) && !(await page.isVisible(wiz(o.main))) && (await page.inputValue(wiz(o.key))) === '');
  ok(`${at}: nothing is answered by opening it`, (await get(page)).setupRecord.open.includes(o.main));
  // A refused entry is not one left blank: "None in the ones left blank" leaves its question open.
  await fill(page, wiz(o.key), 12000);
  await page.click('#wizardSavingNoneBtn');
  let s = await get(page);
  ok(`${at}: None in the ones left blank skips the refused box`, s.setupRecord.open.includes(o.main) && !s.setupRecord.open.includes(P.name === 'US' ? 'iraPctA' : 'tfsaPctA') && (await box.locator('.field-note').count()) === 1, s.setupRecord.open);
  ok(`${at}: and goes, with only that one left`, !(await page.isVisible('#wizardSavingNoneBtn')));
  await page.click('#wizardCloseBtn');
  await page.click('#setupContinueBtn');
  while (!(await page.isVisible('#wizardStep3'))) await page.click('#wizardNextBtn');
  ok(`${at}: opened again, the old refusal is gone and the button is back`, (await box.locator('.field-note').count()) === 0 && (await page.isVisible('#wizardSavingNoneBtn')));
  await box.locator('[data-saving="part"]').click();
  await fill(page, wiz(o.key), 10);
  s = await get(page);
  ok(`${at}: 10 is 10% of pay`, s[o.mode] === 'pay' && s[o.key] === 10 && !s.setupRecord.open.includes(o.main), [s[o.mode], s[o.key]]);
  ok(`${at}: and says the dollars and the most allowed`, (await note()) === `About $8,500 a year. The most allowed is ${o.most}.`, await note());
  await fill(page, wiz(o.key), 40);
  ok(`${at}: over the limit it says the plan uses the limit`, (await note()) === `That is about $34,000 a year. The most allowed is ${o.most}, so the plan uses that.`, await note());
  ok(`${at}: no sideways scroll`, !(await wide(page)));
  await fill(page, wiz(o.key), '');
  ok(`${at}: an emptied box keeps the last percent and says so`, (await get(page))[o.key] === 40 && (await box.locator('.field-note').count()) === 1);
  if (P.name === 'Canada') {
    // This box stands over a slider, which would quietly turn 12000 into 100.
    const tfsa = page.locator('[data-setup-saving="tfsaPctA"]');
    await tfsa.locator('[data-saving="part"]').click();
    await fill(page, '#wizardTfsaPctA', 12000);
    ok(`${at}: 12000 in the TFSA share is refused`, (await tfsa.locator('.field-note').textContent()) === 'This box goes from 0 to 100% (you typed 12000). Still using 0.' && (await get(page)).tfsaPctA === 0);
    await fill(page, '#wizardTfsaPctA', 50);
    ok(`${at}: 50 is taken and the note goes`, (await get(page)).tfsaPctA === 50 && (await tfsa.locator('.field-note').count()) === 0);
  }
  await box.locator('[data-saving="100"]').click();
  s = await get(page);
  ok(`${at}: The maximum follows the limit`, s[o.mode] === 'limit' && s[o.main] === 100 && /at today's pay$/.test(await note()), [s[o.mode], s[o.main]]);
  await box.locator('[data-saving="part"]').click();
  ok(`${at}: Part of it again is blank, without the old note, and says what still counts`, (await page.inputValue(wiz(o.key))) === '' && (await box.locator('.field-note').count()) === 0 && (await note()) === 'Still the maximum until you fill in this box.', await note());
  await box.locator('[data-saving="0"]').click();
  s = await get(page);
  ok(`${at}: None is 0`, s[o.mode] === 'limit' && s[o.main] === 0);

  if (P.name === 'US') {
    const ira = page.locator('[data-setup-saving="iraPctA"]');
    await ira.locator('[data-saving="part"]').click();
    await fill(page, '#wizardIraYearlyA', 3000);
    s = await get(page);
    ok(`${at}: part of an IRA is dollars a year`, s.iraModeA === 'dollars' && s.iraYearlyA === 3000 && (await ira.locator('.wizard-saving-note').textContent()) === 'About $3,000 a year. The most allowed is $7,500.', await ira.innerText());
    ok(`${at}: Social Security is not filled in`, s.setupRecord.open.includes('ssMonthlyA'));
    await page.click('#wizardNextBtn');
    await page.click('#wizardNextBtn');
    await page.locator('[data-setup-quick="ssA"]').getByRole('button', { name: /rough estimate/i }).click();
    s = await get(page);
    ok(`${at}: the estimate button writes the amount at full retirement age`, s.ssMonthlyA === 3050 && s.ssBenefitBasisA === 'pia' && s.setupRecord.typical.includes('ssMonthlyA') && s.setupRecord.open.includes('ssStartAgeA'), [s.ssMonthlyA, s.ssBenefitBasisA]);
    const said = await page.textContent('#wizardSsEstimateNoteA');
    ok(`${at}: and says what it assumes, with where the real one is above it`, said === "Assumes work from 22 to 60 at about today's pay." && (await page.textContent('label[for="wizardSsMonthlyA"]')).includes('ssa.gov/myaccount'), said);
    ok(`${at}: the line is under the buttons`, await under(page, '[data-setup-quick="ssA"]', '#wizardSsEstimateNoteA'));
    ok(`${at}: no sideways scroll with it`, !(await wide(page)));
  } else {
    await page.click('#wizardNextBtn');
    await page.click('#wizardNextBtn');
    await cppEstimate(page, at);
    await fill(page, '#wizardCppMonthlyA', 1000);
    ok(`${at}: an amount of the person's own has no early-start gains, and keeps the working age beside the button`, (await get(page)).cppEarlyA === null && (await page.isVisible('#wizardCppWorkAgeA')));
    await fill(page, '#wizardOasMonthlyA', 740);
  }
  // The start age is asked where its amount is: one press answers it, and the plan never fills it in by itself.
  const ages = P.name === 'US' ? [['ss', 67, 'full retirement age']] : [['cpp', 65, 'the standard age'], ['oas', 65, 'the earliest age']];
  for (const [name, age, why] of ages) {
    const start = `${name}StartAgeA`, use = page.locator(`[data-setup-age="${name}A"] button`);
    ok(`${at}: ${start} is open, with ${age} to press`, (await get(page)).setupRecord.open.includes(start) && (await page.inputValue(wiz(start))) === '' && (await use.textContent()) === `Use ${age} (${why})`);
    if (name !== 'cpp') {
      if (P.name !== 'US') {
        await fill(page, wiz(start), 99);
        ok(`${at}: ${start} 99 is refused with a note`, (await page.locator(`${wiz(start)} ~ .field-note`).count()) === 1);
      }
      await use.click();
      ok(`${at}: pressed, no refusal is left`, (await page.locator(`${wiz(start)} ~ .field-note, #${start} ~ .field-note`).count()) === 0);
      s = await get(page);
      ok(`${at}: pressed, it answers ${start}, goes, and the box has the focus`, s[start] === age && !s.setupRecord.open.includes(start) && (await page.inputValue(wiz(start))) === String(age) && !(await use.isVisible()) && (await page.evaluate(() => document.activeElement.id)) === wiz(start).slice(1), [s[start], s.setupRecord.open]);
    }
  }
  ok(`${at}: no sideways scroll with the start age`, !(await wide(page)));
  // Reopened, it is offered in the panel's list as well; somebody that old already is not told when to start.
  const [name, age] = ages[0], start = `${name}StartAgeA`, row = page.locator(`#setupPanel [data-item="${name}A"]`).getByRole('button', { name: new RegExp(`^Use ${age}`) });
  const reopen = (ageA) => page.evaluate(([key, a]) => { window.__test_editState((st) => { st.ageA = a; st.retireAgeA = Math.max(a, st.retireAgeA); if (!st.setupRecord.open.includes(key)) st.setupRecord.open.push(key); }); window.__test_showState(); }, [start, ageA]);
  await reopen(age);
  await page.click('#wizardXBtn');
  ok(`${at}: not offered at ${age}`, (await page.locator(`#setupPanel [data-item="${name}A"]`).count()) === 1 && (await row.count()) === 0);
  await reopen(age - 1);
  await row.click();
  s = await get(page);
  ok(`${at}: the panel's button answers it as one undo entry`, s[start] === age && !s.setupRecord.open.includes(start) && /start age/.test((await page.evaluate(() => window.__test_undoHistory?.() ?? { undo: ['start age'] })).undo[0]), s.setupRecord.open);
  await page.context().close();
}

// Whether `below` starts where `above` ends, or lower: neither covers the other.
const under = (page, above, below) => page.evaluate(([a, b]) => document.querySelector(b).getBoundingClientRect().top >= document.querySelector(a).getBoundingClientRect().bottom, [above, below]);

// The rough CPP estimate (Canada V205) in the setup, for somebody of 34 on 85,000 who stops at 60: the amount, what an early start gains, the
// line that says both, the age work began, and higher pay in the past.
async function cppEstimate(page, at) {
  const quick = page.locator('[data-setup-quick="cppA"]').getByRole('button', { name: /rough estimate/i }), note = '#wizardCppEstimateNoteA';
  const shown = async () => Number((await quick.textContent()).replace(/\D/g, ''));
  let s = await get(page);
  ok(`${at}: CPP is not filled in, and the working age waits for it`, s.setupRecord.open.includes("cppMonthlyA") && s.cppEarlyA === null && !(await page.isVisible("#wizardCppWorkAgeA")));
  const first = await shown();
  await quick.click();
  s = await get(page);
  ok(`${at}: the estimate button writes the amount at 65 and the early-start gains`, s.cppMonthlyA === first && first === 2000 && s.cppBenefitBasisA === 'at65' && s.cppEarlyA.length === 5 && s.setupRecord.typical.includes('cppMonthlyA') && s.setupRecord.open.includes('cppStartAgeA'), [s.cppMonthlyA, s.cppEarlyA]);
  ok(`${at}: and says what it assumes`, /^Assumes work from 22 to 60 at about today's pay\. Because work stops early, CPP started at 60 is about 3[0-5]% lower than this, not the usual 36%\.$/.test(await page.textContent(note)), await page.textContent(note));
  ok(`${at}: the line is under the buttons`, await under(page, '[data-setup-quick="cppA"]', note));
  ok(`${at}: no sideways scroll with it`, !(await wide(page)));
  await fill(page, '#wizardCppWorkAgeA', 30);
  ok(`${at}: a later first job changes the offer, not the amount`, (await get(page)).cppMonthlyA === first && (await page.textContent(note)) === 'A rough estimate made from other answers than the button above uses now.');
  await quick.click();
  ok(`${at}: and a press takes it`, (await get(page)).cppMonthlyA < first && /^Assumes work from 30 to 60/.test(await page.textContent(note)), await page.textContent(note));
  const best = '#wizardStep5 [data-best-years="A"]';
  await page.click(`${best} summary`);
  await fill(page, `${best} [data-last="pay"]`, 90000);
  await fill(page, `${best} [data-last="to"]`, 34);
  await page.click(`${best} button`);
  ok(`${at}: better years, then the pay in the plan`, /^Assumes about \$90,000 a year from 30 to 34, then the pay in the plan\. Because (work stops early|later years pay less)/.test(await page.textContent(`${best} .range-note`)), await page.textContent(`${best} .range-note`));
}

// A finished plan from before the setup record (Canada), in the sidebar: the working age stays beside the button, before and after a press;
// later pay is named; and an estimate is never taken for a statement's amount.
async function cppEstimateOldPlan(browser, P) {
  const at = `${P.name}, estimate in an old plan`;
  const plan = { singlePerson: false, ageA: 45, ageB: 45, retireAgeA: 50, retireAgeB: 50, incomeA: 76700, incomeB: 76700, spending: 40000, taxable: 900000, cppMonthlyA: 800, cppMonthlyB: 800, cppBenefitBasisA: 'at65', cppBenefitBasisB: 'at65', province: 'on' };
  const page = await openPlanner(browser, P, { context: await contextOf(browser, SIZES[1]), store: JSON.stringify({ state: plan, mode: 'real' }), ok, label: at });
  await page.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); window.__test_revealField('cppMonthlyB'); });
  const note = () => page.textContent('#cppEstimateNoteB'), flush = () => page.evaluate(() => window.__test_flushRender());
  ok(`${at}: a typed amount says it may be lower, with the working age beside the button`, /^A statement's amount at 65 usually assumes work until then\. Here work stops at 50/.test(await note()) && (await page.isVisible('#cppWorkAgeB')), await note());
  await page.click('#cppEstimateBtnB');
  const first = await get(page);
  ok(`${at}: Partner B's button writes B's`, first.cppMonthlyB > 800 && first.cppEarlyB.length === 5 && first.cppMonthlyA === 800 && first.cppEarlyA === null);
  await fill(page, '#cppWorkAgeB', 30);
  await flush();
  ok(`${at}: the working age stays, and the line is not a statement's`, (await page.isVisible('#cppWorkAgeB')) && !/statement/.test(await note()), await note());
  await page.evaluate(() => { window.__test_editState((s) => { s.incomeSources = [{ name: '', amount: 30000, startAge: 50, endAge: 63, owner: 'B', kind: 'wages', flat: false }]; }); window.__test_showState(); });
  await flush();
  await page.click('#cppEstimateBtnB');
  ok(`${at}: later pay is named`, /^Assumes work from 30 to 50 at about today's pay, then the later pay in the plan\. Because later years pay less, CPP/.test(await note()), await note());
  await fill(page, '#cppMonthlyB', 700);
  ok(`${at}: an amount typed for B clears B's gains`, (await get(page)).cppEarlyB === null);
  await page.context().close();
}

// Somebody who used to earn more (US): two boxes give a rough Social Security estimate, in the setup and the sidebar. They are not in the plan.
async function bestYears(browser, P, size) {
  const at = `${P.name}, no pay at ${size.width}`;
  const page = await openPlanner(browser, P, { viewport: size, ok, label: at });
  await page.click('#setupStartBtn');
  await page.click('#wizardCoupleBtn');
  for (const [id, v] of [['AgeA', 63], ['AgeB', 60], ['IncomeA', 0], ['IncomeB', 50000], ['RetireAgeB', 65], ['Spending', 40000]]) await fill(page, '#wizard' + id, v);
  for (let i = 0; i < 4; i++) await page.click('#wizardNextBtn');
  const inSetup = (p) => page.locator(`#wizardStep5 [data-best-years="${p}"]`), a = inSetup('A'), btn = a.locator('button'), line = a.locator('.range-note');
  ok(`${at}: open for the one without pay, folded for the one with it`, (await a.locator('input').first().isVisible()) && (await inSetup('B').isVisible()) && !(await inSetup('B').locator('input').first().isVisible()) && !(await btn.isVisible()));
  ok(`${at}: worded for each`, (await a.locator('summary').textContent()) === 'Did you earn more in the past?' && (await inSetup('B').locator('summary').textContent()) === 'Did Partner B earn more in the past?');
  ok(`${at}: no second line about the missing pay`, !(await page.isVisible('#wizardSsEstimateNoteA')));
  const before = await get(page);
  await fill(page, '#wizardStep5 [data-best-years="A"] [data-last="pay"]', 70000);
  await fill(page, '#wizardStep5 [data-best-years="A"] [data-last="to"]', 64);
  await page.waitForFunction(() => /after the age now/.test(document.querySelector('#wizardStep5 [data-best-years="A"] .range-note').textContent));
  ok(`${at}: a stop after the age now gives none, and says so`, (await line.textContent()) === "Those years can't end after the age now, 63." && !(await btn.isVisible()));
  await fill(page, '#wizardStep5 [data-best-years="A"] [data-last="to"]', 60);
  ok(`${at}: the button shows the amount`, /^Use this estimate: \$2,[67]\d0$/.test(await btn.textContent()), await btn.textContent());
  ok(`${at}: the boxes change nothing in the plan`, JSON.stringify(await get(page)) === JSON.stringify(before));
  ok(`${at}: no sideways scroll`, !(await wide(page)));
  await btn.click();
  let s = await get(page);
  const amount = Number((await btn.textContent()).replace(/\D/g, ''));
  ok(`${at}: pressing it writes the amount, marked as an estimate`, s.ssMonthlyA === amount && s.ssBenefitBasisA === 'pia' && s.setupRecord.typical.includes('ssMonthlyA') && s.incomeA === 0 && s.retireAgeA === before.retireAgeA, [s.ssMonthlyA, s.ssBenefitBasisA]);
  ok(`${at}: and says what it assumes`, (await line.textContent()) === 'Assumes about $70,000 a year from 22 to 60.', await line.textContent());
  ok(`${at}: the sidebar's boxes hold the same`, (await page.locator('#inputPanel [data-best-years="A"] [data-last="pay"]').inputValue()) === '$70,000');
  // Pay in the plan counts after those years.
  await page.evaluate(() => { document.getElementById('wizardCloseBtn').click(); window.__test_editState((x) => { x.incomeA = 25000; x.retireAgeA = 67; x.setupRecord.open = x.setupRecord.open.filter((k) => k !== 'retireAgeA'); }); window.__test_showState(); window.__test_flushRender(); window.__test_revealField('ssMonthlyA'); });
  const side = page.locator('#inputPanel [data-best-years="A"]');
  await side.evaluate((el) => { el.open = true; });
  await fill(page, '#inputPanel [data-best-years="A"] [data-last="to"]', 50);
  await side.locator('button').click();
  ok(`${at}: then the pay in the plan`, (await side.locator('.range-note').textContent()) === 'Assumes about $70,000 a year from 22 to 50, then the pay in the plan.' && !(await page.isVisible('#ssEstimateNoteA')), await side.locator('.range-note').textContent());
  ok(`${at}: beside the button for today's pay, which gives less`, (await page.isVisible('#ssEstimateBtnA')) && Number((await page.textContent('#ssEstimateBtnA')).replace(/\D/g, '')) < (await get(page)).ssMonthlyA);
  ok(`${at}: no sideways scroll in the sidebar`, !(await wide(page)));
  // An amount of the person's own ends it.
  await fill(page, '#ssMonthlyA', 2100);
  ok(`${at}: gone once the real amount is in`, !(await side.isVisible()));
  await page.context().close();
}

// The same boxes in a finished plan from before the setup record, in the sidebar, and one saved plan after another.
async function bestYearsOldPlan(browser, P) {
  const at = `${P.name}, no pay in an old plan`;
  const plan = { singlePerson: false, ageA: 63, ageB: 60, retireAgeA: 63, retireAgeB: 65, incomeA: 0, incomeB: 90000, spending: 40000, taxable: 900000, ssMonthlyA: 0, ssMonthlyB: 0, stateTax: 'tx' };
  const context = await contextOf(browser, SIZES[1]);
  const page = await openPlanner(browser, P, { context, store: JSON.stringify({ state: plan, mode: 'real' }), ok, label: at });
  await page.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); window.__test_revealField('ssMonthlyA'); });
  const side = page.locator('#inputPanel [data-best-years="A"]'), pay = '#inputPanel [data-best-years="A"] [data-last="pay"]', to = '#inputPanel [data-best-years="A"] [data-last="to"]';
  // A press on a button below, straight from a box whose line changes on leaving it.
  await fill(page, pay, 70000);
  await page.fill(to, '25');
  await page.locator('#ssEstimateBtnB').scrollIntoViewIfNeeded();
  const spot = await page.locator('#ssEstimateBtnB').boundingBox();
  await page.mouse.move(spot.x + 20, spot.y + spot.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(80);
  await page.mouse.up();
  ok(`${at}: leaving a box moves no button from under a press`, (await get(page)).ssMonthlyB > 0, (await get(page)).ssMonthlyB);
  ok(`${at}: and says why there is none`, (await side.locator('.range-note').textContent()).startsWith('Too little work'));
  await fill(page, to, 60);
  await side.locator('button').click();
  const first = (await get(page)).ssMonthlyA;
  ok(`${at}: the button writes the amount`, first > 2000);
  await fill(page, to, 50);
  await page.evaluate(() => window.__test_revealField('spending'));
  await fill(page, '#spending', 42000);
  await page.evaluate(() => { window.__test_flushRender(); window.__test_revealField('ssMonthlyA'); });
  ok(`${at}: the boxes stay while the estimate is put right`, await side.isVisible());
  await side.locator('button').click();
  ok(`${at}: which writes the new one`, (await get(page)).ssMonthlyA < first);
  await page.click('#undoBtn');
  ok(`${at}: undo brings the first back, with the boxes`, (await get(page)).ssMonthlyA === first && (await side.isVisible()));
  // The ordinary button's amount can still be put right by the best years.
  ok(`${at}: still offered beside the other button's amount`, await page.isVisible('#inputPanel [data-best-years="B"]'));
  // Retired with a job on the side: still offered.
  await page.evaluate(() => { window.__test_editState((x) => { x.ssMonthlyA = 0; }); window.__test_showState(); window.__test_flushRender(); window.__test_revealField('ssMonthlyA'); });
  ok(`${at}: shown again at 0`, await side.isVisible());
  await page.evaluate(() => { window.__test_editState((x) => { x.incomeSources = [{ name: '', owner: 'A', kind: 'self', amount: 80000, startAge: 63, endAge: 70, growth: 0 }]; }); window.__test_showState(); window.__test_flushRender(); });
  ok(`${at}: also for somebody retired who still works on the side`, await side.isVisible());
  await page.evaluate(() => { window.__test_editState((x) => { x.incomeSources = []; }); window.__test_showState(); window.__test_flushRender(); });
  // A main pay with a retirement age that is reached: the last pay is filled in from it, the age is asked, and the ordinary button is gone.
  await page.evaluate(() => { document.dispatchEvent(new CustomEvent('plan-loaded')); window.__test_editState((x) => { x.incomeA = 80000; x.ssMonthlyA = 0; }); window.__test_showState(); window.__test_flushRender(); });
  ok(`${at}: retired with the old pay still in the plan`, (await side.isVisible()) && (await page.inputValue(pay)) === '$80,000' && !(await side.locator('button').isVisible()) && !(await page.isVisible('#ssEstimateBtnA')), [await page.inputValue(pay)]);
  await page.evaluate(() => { window.__test_editState((x) => { x.incomeKindA = 'self'; }); window.__test_showState(); window.__test_flushRender(); });
  ok(`${at}: self-employed pay is filled in as the part that counts`, (await page.inputValue(pay)) === '$73,880', [await page.inputValue(pay)]);
  await page.evaluate(() => { window.__test_editState((x) => { x.incomeKindA = 'wages'; }); window.__test_showState(); window.__test_flushRender(); });
  await fill(page, to, 50);
  // The example is somebody else; what was typed is there again on the way back.
  await page.evaluate(() => document.getElementById('exampleBtn').click());
  const there = await page.inputValue(to);
  await page.evaluate(() => document.getElementById('exampleBackBtn').click());
  ok(`${at}: the example has boxes of its own`, there === '' && (await page.inputValue(to)) === '50', [there, await page.inputValue(to)]);
  await page.evaluate(() => { window.__test_flushRender(); window.__test_revealField('ssMonthlyA'); });
  await side.locator('button').click();
  ok(`${at}: counts the work up to the age typed`, (await get(page)).ssMonthlyA > 2000 && (await get(page)).incomeA === 80000 && (await side.locator('.range-note').textContent()) === 'Assumes about $80,000 a year from 22 to 50.', (await get(page)).ssMonthlyA);
  await page.evaluate(() => { window.__test_editState((x) => { x.incomeA = 0; x.ssMonthlyA = 0; }); window.__test_showState(); window.__test_flushRender(); });
  // Another plan, another person.
  await fill(page, pay, 70000);
  await page.evaluate(() => { document.getElementById('saveScenarioBtn').click(); document.querySelector('[data-load]').click(); window.__test_flushRender(); });
  ok(`${at}: a loaded plan starts with empty boxes`, (await page.inputValue(pay)) === '' && (await page.inputValue(to)) === '', [await page.inputValue(pay)]);
  await context.close();
}

// A finished plan from before the percent of pay.
async function oldPlan(browser, P) {
  const o = OWN[P.name], at = `${P.name}, an old plan`;
  const plan = { singlePerson: true, ageA: 40, retireAgeA: 60, incomeA: 85000, spending: 40000, matchA: 0, [o.main]: 50, taxable: 100000, ...(P.name === 'US' ? { ssMonthlyA: 2000, catchupPctA: 0, stateTax: 'tx' } : {}) };
  const context = await contextOf(browser, SIZES[1]);
  const page = await openPlanner(browser, P, { context, store: JSON.stringify({ state: plan, mode: 'real' }), ok, label: at });
  await page.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); });
  await page.evaluate((id) => window.__test_revealField(id), o.main);
  const paid = () => page.evaluate(() => { window.__test_flushRender(); return Math.round(window.fireProjectionRows[0].contributions); });
  let s = await get(page);
  ok(`${at}: keeps its share of the limit`, s[o.mode] === 'limit' && s[o.main] === 50 && (await page.isVisible('#' + o.main)) && !(await page.isVisible('#' + o.key)), [s[o.mode], s[o.main]]);
  const before = await paid();
  await page.click(`#${o.mode}OwnBtn`);
  s = await get(page);
  const same = await paid();
  ok(`${at}: switching keeps the dollars about the same`, s[o.mode] === 'pay' && Math.abs(same - before) < 50 && before > 1000, [before, same, s[o.key]]);
  ok(`${at}: and swaps the box`, !(await page.isVisible('#' + o.main)) && (await page.isVisible('#' + o.key)));
  await fill(page, '#' + o.key, 40);
  const capped = await paid();
  ok(`${at}: a percent changes the projection, up to the limit`, capped - before === Math.round(o.capped - o.capped / 2), [before, capped]);
  ok(`${at}: the sidebar says so too`, (await page.locator(`#${o.key}Field .match-amount`).textContent()).endsWith('so the plan uses that.'));
  await page.click('#undoBtn');
  ok(`${at}: undo takes back the percent`, (await get(page))[o.key] === s[o.key], (await get(page))[o.key]);
  await page.click('#undoBtn');
  s = await get(page);
  ok(`${at}: and the switch`, s[o.mode] === 'limit' && s[o.main] === 50 && (await paid()) === before && (await page.isVisible('#' + o.main)));
  // The setup shows the share it was given in, and offers the percent of pay.
  const box = page.locator(`[data-setup-saving="${o.main}"]`);
  await page.click('#wizardBtn');
  await page.click('#wizardNextBtn');
  await page.click('#wizardNextBtn');
  const hint = () => box.locator('.wizard-saving-note').textContent();
  ok(`${at}: the setup shows the share with its dollars and the way to the percent`, (await page.inputValue(wiz(o.main))) === '50' && (await page.isVisible(wiz(o.main))) && !(await page.isVisible(wiz(o.key))) && /^About \$[\d,]+ a year at today's pay\. Press Part of it to enter a percent of pay\.$/.test(await hint()), await hint());
  await box.locator('[data-saving="part"]').click();
  ok(`${at}: which changes nothing until it is filled in`, (await page.isVisible(wiz(o.key))) && (await page.inputValue(wiz(o.key))) === '' && (await hint()) === 'Still 50% of the maximum until you fill in this box.' && (await paid()) === before, await hint());
  await fill(page, wiz(o.key), 10);
  ok(`${at}: then it is a percent of pay`, (await get(page))[o.mode] === 'pay' && (await hint()) === `About $8,500 a year. The most allowed is ${o.most}.`, await hint());
  await page.click('#wizardCloseBtn');

  if (P.name === 'US') {
    await page.evaluate(() => { window.__test_revealField('ssMonthlyA'); });
    ok(`${at}: the estimate is only offered`, (await get(page)).ssMonthlyA === 2000);
    await page.click('#ssEstimateBtnA');
    ok(`${at}: its line is under it, as wide as the panel`, (await under(page, '#ssEstimateBtnA', '#ssEstimateNoteA')) && (await page.locator('#ssEstimateNoteA').evaluate((el) => el.offsetWidth === el.parentNode.clientWidth)));
    s = await get(page);
    ok(`${at}: the button replaces the amount`, s.ssMonthlyA === 3050 && s.ssBenefitBasisA === 'pia', [s.ssMonthlyA, s.ssBenefitBasisA]);
    await page.click('#undoBtn');
    s = await get(page);
    ok(`${at}: one undo brings both back`, s.ssMonthlyA === 2000 && s.ssBenefitBasisA !== 'pia', [s.ssMonthlyA, s.ssBenefitBasisA]);
  }
  await context.close();
}

// Switching before the pay is known asks again; a refused text in a box not in use claims nothing; the search finds the row that is shown.
async function edges(browser, P) {
  const o = OWN[P.name], at = `${P.name}, edges`;
  const page = await openPlanner(browser, P, { context: await contextOf(browser, SIZES[1]), ok, label: at });
  await page.click('#setupStartBtn');
  await page.click('#wizardOneBtn');
  await page.click('#wizardNextBtn');
  await page.click('#wizardNextBtn');
  const box = page.locator(`[data-setup-saving="${o.main}"]`);
  await box.locator('[data-saving="100"]').click();
  await box.locator('[data-saving="part"]').click();
  await fill(page, wiz(o.key), 200);
  const refused = await box.locator('.field-note').textContent();
  ok(`${at}: a refused percent does not claim to be in use`, /you typed 200/.test(refused) && !/Still using/.test(refused) && (await get(page))[o.main] === 100, refused);
  await box.locator('[data-saving="100"]').click();
  await page.click('#wizardCloseBtn');
  await page.evaluate((id) => window.__test_revealField(id), o.main);
  ok(`${at}: answered before the switch`, !(await get(page)).setupRecord.open.includes(o.main));
  await page.click(`#${o.mode}OwnBtn`);
  ok(`${at}: a switch with no pay yet asks again`, (await get(page)).setupRecord.open.includes(o.main) && (await page.inputValue('#' + o.key)) === '', await page.inputValue('#' + o.key));
  await page.click(`#${o.mode}LimitBtn`);
  await page.fill('#fieldSearch', 'percent of pay');
  await page.locator('.field-search-result').first().click();
  ok(`${at}: a search for the hidden box lands on its two buttons`, await page.evaluate((id) => document.activeElement.id === id, o.mode + 'LimitBtn'), await page.evaluate(() => document.activeElement.outerHTML.slice(0, 200)));
  await page.context().close();
}

async function retired(browser, P) {
  const at = `${P.name}, already retired`;
  const page = await openPlanner(browser, P, { context: await contextOf(browser, SIZES[1]), ok, label: at });
  await page.click('#setupStartBtn');
  await page.click('#wizardCoupleBtn');
  for (const [id, v] of [['AgeA', 68], ['RetireAgeA', 62], ['AgeB', 66], ['RetireAgeB', 60]]) await fill(page, '#wizard' + id, v);
  const ages = async () => { const s = await get(page); return [s.ageA, s.retireAgeA, s.ageB, s.retireAgeB].join(); };
  const typed = await ages();
  ok(`${at}: a retirement age in the past counts from now at once`, typed === '68,68,66,66', typed);
  ok(`${at}: and the box says why`, /Already retired: the plan counts from the age now, 66\./.test(await page.locator('#wizardRetireAgeB').locator('..').innerText()));
  await page.reload();
  await page.waitForFunction(() => typeof window.__test_getState === 'function');
  ok(`${at}: a reload changes nothing`, (await ages()) === typed, await ages());
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(PLANNERS.map(async (P) => {
    for (const size of SIZES) await setup(browser, P, size);
    if (P.name === 'US') for (const size of SIZES) await bestYears(browser, P, size);
    if (P.name === 'US') await bestYearsOldPlan(browser, P);
    if (P.name === 'Canada') await cppEstimateOldPlan(browser, P);
    await oldPlan(browser, P);
    await retired(browser, P);
    await edges(browser, P);
  }));
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
