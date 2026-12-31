// UI check (CI: `npm run test:ui`): a first visit on a phone, with taps and typed keys. Boxes are big enough that an iPhone does not zoom
// (16 px), Explore waits for the answers and says why, Enter in the missing list lands on the control below what is stuck at the top, the
// Edit inputs tiles count what they still need, a slider nobody has set is not answered by a scroll, and the setup's long steps stay short.
//   node test_fresh_phone.js
const { chromium } = require('playwright');
const { PLANNERS, reporter, openPlanner } = require('./tests/helpers/fresh-page.js');
const { ok, done } = reporter('test_fresh_phone');

const SCREENS = [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 320, height: 568 }];
const RECORD = { open: [], skipped: ['pension', 'matchA', 'matchB'], typical: [] };
const NEEDED = { US: { before: 20, couple: 29 }, Canada: { before: 17, couple: 25 } };
// The most a step's content may be with every box showing: its height when each name stood over its box (2026-12-28). US step 5 has since
// gained the pension boxes and which Social Security amount was entered.
const OLD_STEPS = {
  390: { US: { 2: 1726, 5: 1700 }, Canada: { 5: 1780 } },
  360: { US: { 2: 1814, 5: 1830 }, Canada: { 5: 1841 } },
  320: { US: { 2: 1897 }, Canada: { 5: 1981 } },
};
const TYPES = 'input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]), select';

const phoneContext = (browser, viewport) => browser.newContext({ viewport, hasTouch: true, isMobile: true });
const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const smallBoxes = (page, root) =>
  page.evaluate(([sel, types]) => [...document.querySelector(sel).querySelectorAll(types)].filter((e) => e.getClientRects().length > 0).map((e) => ({ id: e.id || e.name, px: parseFloat(getComputedStyle(e).fontSize) })), [root, TYPES]);
// The controls that answer an item, found on the page by its keys.
const findControls = (page) =>
  page.evaluate(() => {
    const special = { singlePerson: ['householdOneBtn'], tenure: ['ownBtn'] };
    window.__controlsOf = (id) => {
      if (id === 'loans') return [document.querySelector('#loanFields [data-dyn-add]')];
      return window.__test_setupItems().find((i) => i.id === id).keys.flatMap((k) => special[k] ?? [k]).map((k) => document.getElementById(k));
    };
  });
// A finger on the bar's Explore, which Playwright's own tap will not touch while it is dimmed.
const tapExplore = async (page) => {
  const b = await page.locator('#exploreBtn').boundingBox();
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
};
const barText = (page) => page.locator('#planStatusText').textContent();
// A finished plan that uses many boxes, with or without a setup record.
const finishedPlan = (page, record) =>
  page.evaluate((r) => {
    document.getElementById('setupExampleBtn').click();
    const s = window.__test_getState();
    document.getElementById('exampleBackBtn').click();
    document.getElementById('wizardXBtn').click();
    window.__test_replaceState({ ...s, setupRecord: r });
    window.__test_showState();
  }, record);
// Waits until nothing scrolls any more (a smooth scroll starts a frame after the tap).
const settled = (page) =>
  page.evaluate(() => new Promise((resolve) => {
    let last = -1, same = 0;
    const step = () => {
      same = window.scrollY === last ? same + 1 : 0;
      last = window.scrollY;
      if (same > 12) resolve();
      else requestAnimationFrame(step);
    };
    step();
  }));

async function boxSizes(page, at) {
  const seen = [];
  for (const key of await page.evaluate(() => [...document.querySelectorAll('#categoryRail button[data-cat]')].map((b) => b.dataset.cat).filter((k) => k !== 'layout'))) {
    await page.evaluate((k) => {
      window.__test_openSection(k);
      for (const d of document.querySelectorAll(`#categoryFields > details[data-cat="${k}"], #categoryFields > details[data-cat="${k}"] details`)) d.open = true;
    }, key);
    seen.push(...(await smallBoxes(page, '#inputPanel')));
  }
  ok(`${at}: every sidebar section's boxes were looked at`, seen.length > 60 && seen.some((b) => b.id === 'fieldSearch') && seen.some((b) => b.id === 'stateTax' || b.id === 'province'), seen.length);
  ok(`${at}: no sidebar box is under 16 px`, seen.every((b) => b.px >= 16), seen.filter((b) => b.px < 16));
  await page.evaluate(() => window.__test_openSection(null));
}

async function firstVisit(browser, P, viewport) {
  const at = `${P.name} ${viewport.width}x${viewport.height}`,
    ctx = await phoneContext(browser, viewport),
    page = await openPlanner(browser, P, { context: ctx, ok, label: at });
  await findControls(page);

  // The household question is open: it alone decides how many answers there are, so no tile counts yet.
  await page.tap('#editInputsBtn');
  const counts = () =>
    page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#categoryRail button[data-cat]')].map((b) => {
      const count = document.getElementById(b.getAttribute('aria-describedby'));
      return [b.dataset.cat, count && count.getClientRects().length > 0 ? count.textContent : ''];
    }).filter(([, text]) => text !== '')));
  ok(`${at}: no tile counts before the household is known`, Object.keys(await counts()).length === 0, await counts());
  ok(`${at}: the bar counts ${NEEDED[P.name].before}`, (await barText(page)).startsWith(`${NEEDED[P.name].before} `), await barText(page));
  const bar = await page.evaluate(() => {
    const box = document.getElementById('planStatusBar').getBoundingClientRect(), range = document.createRange();
    range.selectNodeContents(document.getElementById('planStatusText'));
    const text = range.getBoundingClientRect();
    return Math.abs(text.top - box.top - (box.bottom - text.bottom));
  });
  ok(`${at}: the count stands in the middle of its bar`, bar <= 3, bar);
  await page.tap('#gridBackBtn');

  // Explore.
  ok(`${at}: Explore says it waits`, (await page.getAttribute('#exploreBtn', 'aria-disabled')) === 'true' && (await page.evaluate(() => Number(getComputedStyle(document.getElementById('exploreBtn')).opacity))) < 1);
  await tapExplore(page);
  await page.waitForTimeout(50);
  await settled(page);
  const note = await page.evaluate(() => {
    const n = document.getElementById('planNote');
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return { text: n.textContent, inView: r.top >= 0 && r.bottom <= innerHeight };
  });
  ok(`${at}: a tap on Explore says why, in view`, note !== null && /needs \d+ more answers before/.test(note.text) && note.inView, note);

  await boxSizes(page, `${at}, blank`);

  // Everything open, a homeowner couple: the setup's boxes are measured, then its long steps.
  await page.tap('#setupStartBtn');
  await page.locator('#wizardStep1').getByRole('button', { name: 'A couple' }).tap();
  const steps = await page.evaluate(([types]) => {
    const out = { small: [], rows: [], over: [] }, modal = document.getElementById('wizardModal');
    document.getElementById('wizardTenure').value = 'own';
    const all = [...document.querySelectorAll('[data-wizard-step]')], was = all.map((s) => s.hidden);
    const conditional = [...document.querySelectorAll('#wizardModal .field[hidden], #wizardModal .wizard-part[hidden]')];
    for (const f of conditional) f.hidden = false;
    all.forEach((s, i) => {
      all.forEach((other) => (other.hidden = other !== s));
      if (modal.scrollWidth > modal.clientWidth) out.over.push(i + 1);
      for (const e of s.querySelectorAll(types)) if (parseFloat(getComputedStyle(e).fontSize) < 16) out.small.push(e.id);
      for (const name of s.querySelectorAll('.wizard-name')) {
        const field = name.closest('.field'), box = field.querySelector('input'), hint = field.querySelector('label > small');
        const n = name.getBoundingClientRect(), b = box.getBoundingClientRect(), h = hint?.getBoundingClientRect(), f = field.getBoundingClientRect();
        const beside = n.right <= b.left + 1 && n.top < b.bottom && b.top < n.bottom;
        const below = !h || h.height === 0 || (h.top >= Math.max(n.bottom, b.bottom) - 1 && h.width > f.width * 0.95);
        if (!beside || !below) out.rows.push(box.id);
      }
    });
    all.forEach((s, i) => (s.hidden = was[i]));
    for (const f of conditional) f.hidden = true;
    return { ...out, names: document.querySelectorAll('#wizardModal .wizard-name').length };
  }, [TYPES]);
  ok(`${at}: no setup box is under 16 px`, steps.small.length === 0, steps.small);
  ok(`${at}: each name stands beside its box, its hint below at full width`, steps.names >= 25 && steps.rows.length === 0, steps);
  ok(`${at}: no setup step scrolls sideways`, steps.over.length === 0, steps.over);
  await page.tap('#wizardCloseBtn');

  // The tiles count what each section needs: each needed answer once, as many as the bar says.
  ok(`${at}: the bar counts ${NEEDED[P.name].couple}`, (await barText(page)).startsWith(`${NEEDED[P.name].couple} `), await barText(page));
  await page.tap('#editInputsBtn');
  const tiles = await counts(),
    expected = await page.evaluate(() => {
      const out = {};
      for (const row of document.querySelectorAll('#setupRows .setup-row')) {
        const cat = window.__controlsOf(row.dataset.item)[0].closest('#categoryFields > details').dataset.cat;
        out[cat] = (out[cat] ?? 0) + 1;
      }
      return out;
    });
  ok(`${at}: each tile counts its own missing answers`, JSON.stringify(Object.entries(tiles).sort()) === JSON.stringify(Object.entries(expected).map(([k, n]) => [k, `${n} needed`]).sort()), { tiles, expected });
  ok(`${at}: the tiles add up to the bar`, Object.values(tiles).reduce((n, t) => n + parseInt(t, 10), 0) === NEEDED[P.name].couple, tiles);
  ok(`${at}: a tile keeps its section's name`, (await page.getAttribute('#categoryRail button[data-cat="income"]', 'aria-label')) === 'Income');
  ok(`${at}: no sideways scroll on the tiles`, await noSideways(page));
  const cramped = await page.evaluate(() => [...document.querySelectorAll('.tile-count')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height > 20).map((e) => e.id));
  ok(`${at}: each count fits on one line`, cramped.length === 0, cramped);
  await page.tap('#gridBackBtn');

  // Enter on every row: the control has the focus and stands clear of what is stuck above and below it.
  const items = await page.evaluate(() => [...document.querySelectorAll('#setupRows .setup-row')].map((r) => r.dataset.item));
  for (const id of items) {
    await page.locator(`#setupRows [data-item="${id}"]`).getByRole('button', { name: /^Enter/ }).tap();
    await page.waitForTimeout(40);
    await settled(page);
    const s = await page.evaluate((item) => {
      const el = document.activeElement, r = el.getBoundingClientRect();
      let top = 0;
      for (const sel of ['#planStatusBar', '.panel-title', '.field-search-wrap']) top = Math.max(top, document.querySelector(sel).getBoundingClientRect().bottom);
      return { focus: el.id || el.className || el.tagName, answers: window.__controlsOf(item).includes(el), top: Math.round(r.top), header: Math.round(top), bottom: Math.round(r.bottom), bar: Math.round(document.getElementById('sectionNav').getBoundingClientRect().top) };
    }, id);
    ok(`${at}: Enter for ${id} focuses its control`, s.answers, s);
    ok(`${at}: Enter for ${id} lands it clear of the header and the bar`, s.top >= s.header + 5 && s.bottom <= s.bar, s);
    await page.evaluate(() => window.__test_openSection(null));
  }

  // An unset slider: a scroll that starts on it answers nothing; a tap answers with the age under the finger, which shows.
  await page.locator('#setupRows [data-item="retireAgeA"]').getByRole('button', { name: /^Enter/ }).tap();
  await page.waitForTimeout(40);
  await settled(page);
  const isOpen = (key) => page.evaluate((k) => window.__test_getState().setupRecord.open.includes(k), key);
  const slider = await page.locator('#retireAgeA').boundingBox(), cdp = await ctx.newCDPSession(page);
  const x = slider.x + slider.width * 0.8, y = slider.y + slider.height / 2;
  ok(`${at}: the button offers the age it rests on, not advice`, /^Retire at \d+$/.test(await page.locator('.range-field:has(#retireAgeA) > .keep-btn').textContent()));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 12 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await settled(page);
  ok(`${at}: a scroll that starts on the slider answers nothing`, await isOpen('retireAgeA'));
  await page.locator('#retireAgeA').scrollIntoViewIfNeeded();
  const now = await page.locator('#retireAgeA').boundingBox();
  await page.touchscreen.tap(now.x + now.width * 0.8, now.y + now.height / 2);
  await page.waitForFunction(() => !window.__test_getState().setupRecord.open.includes('retireAgeA'), null, { timeout: 3000 }).catch(() => {});
  const set = await page.evaluate(() => ({ age: window.__test_getState().retireAgeA, shown: document.getElementById('retireAgeAOut').textContent }));
  ok(`${at}: a tap answers with the age shown`, !(await isOpen('retireAgeA')) && set.shown.includes(String(Math.floor(set.age))), set);
  ok(`${at}: no sideways scroll in a section`, await noSideways(page));
  await ctx.close();
}

async function finished(browser, P, viewport) {
  const at = `${P.name} ${viewport.width}x${viewport.height}, finished`,
    ctx = await phoneContext(browser, viewport),
    page = await openPlanner(browser, P, { context: ctx, ok, label: at });
  // The last answer gives Explore back, takes the counts off and removes the note about what was missing.
  await tapExplore(page);
  await finishedPlan(page, RECORD);
  // Two answers to go: the note follows the count, goes with a change of screen, and goes with the last answer.
  const noteText = () => page.evaluate(() => document.getElementById('planNote')?.textContent ?? '');
  await page.evaluate((r) => {
    window.__test_replaceState({ ...window.__test_getState(), setupRecord: { ...r, open: ['spending', 'cash'] } });
    window.__test_showState();
  }, RECORD);
  await tapExplore(page);
  ok(`${at}: the note counts two`, /needs 2 more answers before/.test(await noteText()), await noteText());
  await page.tap('#editInputsBtn');
  ok(`${at}: the note goes with a change of screen`, (await noteText()) === '', await noteText());
  await page.tap('#gridBackBtn');
  await tapExplore(page);
  await page.locator('#setupRows [data-item="cash"]').getByRole('button', { name: /None/ }).tap();
  ok(`${at}: the note follows the count`, /needs 1 more answer before/.test(await noteText()), await noteText());
  await page.evaluate(() => {
    const st = window.__test_getState();
    window.__test_replaceState({ ...st, setupRecord: { ...st.setupRecord, open: [] } });
    window.__test_showState();
  });
  ok(`${at}: the note goes with the last answer`, (await noteText()) === '', await noteText());
  const after = () => page.evaluate(() => ({ dim: document.getElementById('exploreBtn').hasAttribute('aria-disabled'), counts: [...document.querySelectorAll('.tile-count')].map((e) => e.textContent).join(''), note: document.getElementById('planNote')?.textContent ?? '' }));
  let s = await after();
  ok(`${at}: Explore works, no counts, no stale note`, !s.dim && s.counts === '' && !/more answers? before/.test(s.note), s);
  await tapExplore(page);
  ok(`${at}: Explore opens`, await page.locator('#exploreTitle').isVisible());
  await page.evaluate(() => window.__test_openSection(null));
  await boxSizes(page, at);
  await page.evaluate(() => { document.getElementById('moreResultsCard').open = true; });
  const swr = await page.evaluate(() => [...document.querySelectorAll('.swr-input')].filter((e) => e.getClientRects().length > 0).map((e) => ({ px: parseFloat(getComputedStyle(e).fontSize), cut: e.scrollWidth > e.clientWidth + 1 })));
  ok(`${at}: the withdrawal-rate boxes are 16 px and show their number`, swr.length > 0 && swr.every((e) => e.px >= 16 && !e.cut), swr);
  await page.evaluate(() => { document.getElementById('moreResultsCard').open = false; });
  ok(`${at}: no sideways scroll`, await noSideways(page));

  // The setup's long steps with every box showing.
  await page.evaluate(() => {
    const st = { ...window.__test_getState() };
    for (const k of ['roth401kA', 'roth401kB', 'rothIraA', 'rothIraB']) if (k in st) st[k] = 20000;
    for (const k of ['k401PctA', 'k401PctB', 'iraPctA', 'iraPctB', 'rrspPctA', 'rrspPctB', 'tfsaPctA', 'tfsaPctB']) if (k in st) st[k] = 30;
    window.__test_replaceState(st);
    window.__test_showState();
    document.getElementById('wizardBtn').click();
  });
  const heights = await page.evaluate(() => {
    const all = [...document.querySelectorAll('[data-wizard-step]')], out = {};
    all.forEach((step, i) => {
      all.forEach((other) => (other.hidden = other !== step));
      out[i + 1] = document.getElementById('wizardModal').scrollHeight;
    });
    return out;
  });
  for (const [step, old] of Object.entries(OLD_STEPS[viewport.width][P.name])) ok(`${at}: step ${step} stays short`, heights[step] < old, { now: heights[step], old });
  if (process.env.HEIGHTS) console.log(at, JSON.stringify(heights));

  // An old plan has no record: nothing new on it.
  await page.evaluate(() => {
    document.getElementById('wizardXBtn').click();
    const st = { ...window.__test_getState() };
    delete st.setupRecord;
    window.__test_replaceState(st);
    window.__test_showState();
  });
  s = await after();
  ok(`${at}: an old plan shows no counts and Explore works`, !s.dim && s.counts === '', s);
  await ctx.close();
}

// The phone held sideways leaves the least room: every box still shows, and a saving slider answered with its button shows its figure.
async function sideways(browser, P) {
  const ctx = await phoneContext(browser, { width: 740, height: 360 }),
    page = await openPlanner(browser, P, { context: ctx, ok, label: P.name });
  await findControls(page);
  await page.evaluate(() => {
    window.__test_replaceState({ ...window.__test_getState(), singlePerson: false, setupRecord: { ...window.__test_getState().setupRecord, open: window.__test_getState().setupRecord.open.filter((k) => k !== 'singlePerson') } });
    window.__test_showState();
  });
  const hidden = [];
  const items = await page.evaluate(() => [...document.querySelectorAll('#setupRows .setup-row')].map((r) => r.dataset.item));
  for (const id of items) {
    await page.locator(`#setupRows [data-item="${id}"]`).getByRole('button', { name: /^Enter/ }).tap();
    await page.waitForTimeout(40);
    await settled(page);
    const r = await page.evaluate(() => {
      const b = document.activeElement.getBoundingClientRect();
      let top = 0;
      for (const sel of ['#planStatusBar', '.panel-title', '.field-search-wrap']) top = Math.max(top, document.querySelector(sel).getBoundingClientRect().bottom);
      return { top: b.top - top, room: (document.getElementById('sectionNav').getClientRects()[0]?.top ?? innerHeight) - b.bottom };
    });
    if (r.top < 0 || r.room < 0) hidden.push({ id, ...r });
    await page.evaluate(() => window.__test_openSection(null));
  }
  ok(`${P.name} 740x360: Enter shows every box`, items.length > 20 && hidden.length === 0, hidden);
  // A saving slider's None shows at once.
  const key = P.name === 'US' ? 'k401PctA' : 'rrspPctA';
  await page.locator(`#setupRows [data-item="${P.name === 'US' ? 'saving401kA' : 'savingRrspA'}"]`).getByRole('button', { name: /^Enter/ }).tap();
  await settled(page);
  await page.locator(`.range-field:has(#${key}) > .keep-btn`).tap();
  const shown = await page.locator(`#${key}Out`).textContent();
  ok(`${P.name}: a saving slider answered with its button shows its figure`, shown !== '' && shown !== 'Not set', shown);
  await ctx.close();
}

// The setup on a phone: the back gesture steps back in it and never leaves the page, the loans' Add has a way back, and what it asks.
async function setupByTouch(browser, P) {
  const ctx = await phoneContext(browser, SCREENS[0]),
    page = await openPlanner(browser, P, { context: ctx, ok, label: P.name }),
    US = P.name === 'US';
  const step = () => page.evaluate(() => (document.getElementById('wizardOverlay').classList.contains('open') ? Number(document.getElementById('wizardStepNote').textContent.match(/Step (\d)/)[1]) : 0));
  const depth = () => page.evaluate(() => ({ depth: history.state?.depth, setup: history.state?.setup }));
  const back = async () => { await page.goBack(); await page.waitForTimeout(80); };
  const next = async (n = 1) => { for (let i = 0; i < n; i++) await page.tap('#wizardNextBtn'); };
  const type = async (id, value) => { await page.tap('#' + id); await page.keyboard.press('Control+A'); await page.keyboard.type(String(value)); await page.evaluate(() => document.activeElement.blur()); };
  const get = () => page.evaluate(() => window.__test_getState());

  await page.tap('#setupStartBtn');
  await page.tap('#wizardCoupleBtn');
  await next(2);
  ok(`${P.name}: a partner with no pay yet is not forgotten`, /Partner B: enter the yearly pay in step 1/.test(await page.textContent('[data-match-note="B"]')) && (await page.isVisible('[data-match-note="B"]')));
  await back();
  ok(`${P.name}: back goes back one step`, (await step()) === 2, await step());
  await page.goForward();
  await page.waitForTimeout(80);
  ok(`${P.name}: forward goes on again`, (await step()) === 3, await step());
  await back();
  await back();
  ok(`${P.name}: and to the first`, (await step()) === 1, await step());
  for (const p of ['A', 'B']) { await type('wizardAge' + p, 45); await type('wizardRetireAge' + p, 60); }
  await type('wizardIncomeA', 100000);
  await type('wizardIncomeB', 0);
  await next(2);
  ok(`${P.name}: no pay says why no match is asked`, /Partner B: not asked, because the yearly pay in step 1 is \$0/.test(await page.textContent('[data-match-note="B"]')) && !(await page.isVisible('#wizardMatchB')));
  await page.tap('#wizardBackBtn');
  await page.tap('#wizardBackBtn');
  await type('wizardIncomeB', 90000);
  await next(2);
  ok(`${P.name}: with pay the match is asked for both`, (await page.isVisible('#wizardMatchA')) && (await page.isVisible('#wizardMatchB')) && !(await page.isVisible('[data-match-note="B"]')));
  await type('wizardMatchB', 4);
  ok(`${P.name}: and kept`, (await get()).matchB === 4 && !(await get()).setupRecord.skipped.includes('matchB'));

  // The loans' Add: Back to setup, and the gesture, come back to the step.
  await next();
  for (const [name, go] of [['Back to setup', () => page.tap('#panelBackBtn')], ['the back gesture', () => page.goBack()]]) {
    await page.locator('[data-setup-quick="loans"]').getByRole('button', { name: /^Add/ }).tap();
    await page.waitForTimeout(80);
    await settled(page);
    ok(`${P.name}: the loans' section offers the way back`, (await step()) === 0 && /Back to setup/.test(await page.textContent('#panelBackBtn')) && (await page.isVisible('#panelBackBtn')));
    await go();
    await page.waitForTimeout(150);
    ok(`${P.name}: ${name} returns to the step`, (await step()) === 4, await step());
  }

  // Pensions are typed here, and paid.
  await next();
  const pension = async () => { const s = await get(); return [s.pensionCoverage, s.pensionYearlyA, s.pensionYearlyB, s.setupRecord.skipped.includes('pension')].join(); };
  ok(`${P.name}: the pension boxes start blank, no start age`, (await page.inputValue('#wizardPensionYearlyA')) === '' && !(await page.isVisible('#wizardPensionStartAgeA')));
  await type('wizardPensionYearlyB', 0);
  ok(`${P.name}: a 0 for one partner settles nothing for the other`, (await pension()) === 'none,0,0,true', await pension());
  await type('wizardPensionYearlyB', 12000);
  ok(`${P.name}: Partner B's pension is covered`, (await pension()) === 'b,0,12000,false' && (await page.isVisible('#wizardPensionStartAgeB')) && !(await page.isVisible('#wizardPensionStartAgeA')), await pension());
  await type('wizardPensionStartAgeB', 62);
  await type('wizardPensionYearlyA', 8000);
  ok(`${P.name}: and Partner A's with it`, (await pension()) === 'both,8000,12000,false' && (await get()).pensionStartAgeB === 62, await pension());
  await type('wizardPensionYearlyB', 0);
  ok(`${P.name}: a 0 takes one off`, (await pension()) === 'a,8000,0,false', await pension());
  await page.locator('[data-setup-quick="pension"]').getByRole('button', { name: /^None/ }).tap();
  ok(`${P.name}: None takes both off`, (await pension()) === 'none,0,0,false' && !(await page.isVisible('#wizardPensionStartAgeA')), await pension());

  // One person's pension stays paid when the plan becomes a couple's, and the other partner is asked about.
  const household = async (id) => { for (let i = 0; i < 4; i++) await page.tap('#wizardBackBtn'); await page.tap('#' + id); await next(4); };
  await household('wizardOneBtn');
  await type('wizardPensionYearlyA', 9000);
  await household('wizardCoupleBtn');
  ok(`${P.name}: one person's pension is still paid in a couple's plan`, (await pension()) === 'a,9000,0,true' && (await page.inputValue('#wizardPensionYearlyA')) === '$9,000', await pension());
  await type('wizardPensionYearlyB', 0);
  ok(`${P.name}: a 0 for the other partner settles it`, (await pension()) === 'a,9000,0,false', await pension());
  await type('wizardPensionYearlyB', 5000);
  ok(`${P.name}: and an amount covers both`, (await pension()) === 'both,9000,5000,false', await pension());

  if (US) {
    ok('US: no basis is asked before an amount', !(await page.isVisible('#wizardSsBenefitBasisA')));
    for (const p of ['A', 'B']) {
      await type('wizardSsMonthly' + p, 2000);
      ok(`US: which amount it is is asked for ${p}, and says what is in use`, (await page.isVisible('#wizardSsBenefitBasis' + p)) && /At the start age/.test(await page.locator(`#wizardSsBenefitBasis${p} option:checked`).textContent()));
      await page.selectOption('#wizardSsBenefitBasis' + p, 'pia');
      ok(`US: no check line before the start age ${p}`, (await page.textContent(`[data-wizard-basis-note="${p}"]`)) === '');
      await type('wizardSsStartAge' + p, 62);
      ok(`US: the full retirement age amount is adjusted, and the check line says to what ${p}`, (await get())['ssBenefitBasis' + p] === 'pia' && /\$1,400 a month, 70% of your amount at full retirement age/.test(await page.textContent(`[data-wizard-basis-note="${p}"]`)), await page.textContent(`[data-wizard-basis-note="${p}"]`));
    }
  }
  ok(`${P.name}: the setup does not scroll sideways`, await page.evaluate(() => { const m = document.getElementById('wizardModal'); return m.scrollWidth <= m.clientWidth; }));

  // Closing takes the setup's entries with it, so the next gesture is not swallowed.
  await page.tap('#wizardCloseBtn');
  await page.waitForTimeout(200);
  ok(`${P.name}: Save and close leaves no entry behind`, (await step()) === 0 && (await depth()).depth === 0 && (await page.isVisible('#setupPanel')), await depth());
  await page.tap('#setupContinueBtn');
  const at = await step();
  await back();
  ok(`${P.name}: back closes a setup continued at step ${at}`, at > 0 && (await step()) === 0 && (await depth()).depth === 0, await depth());
  await page.tap('#editInputsBtn');
  await back();
  ok(`${P.name}: the tiles' back gesture works as before`, (await page.evaluate(() => document.getElementById('appBody').dataset.phoneScreen)) === 'dashboard');
  await ctx.close();
}

// The back and forward gestures around the setup, and what a pension's cover does when the household changes (review findings).
async function setupEdges(browser, P) {
  const visit = async (viewport, patch) => {
    const ctx = await phoneContext(browser, viewport ?? SCREENS[0]),
      page = await openPlanner(browser, P, { context: ctx, ok, label: P.name });
    if (patch) {
      await finishedPlan(page, RECORD);
      await page.evaluate((x) => { window.__test_replaceState({ ...window.__test_getState(), ...x }); window.__test_showState(); }, patch);
      await page.waitForTimeout(150);
    }
    return page;
  };
  const at = (page) => page.evaluate(() => ({
    step: document.getElementById('wizardOverlay').classList.contains('open') ? Number(document.getElementById('wizardStepNote').textContent.match(/Step (\d)/)[1]) : 0,
    screen: document.getElementById('appBody').dataset.phoneScreen, depth: history.state?.depth, setup: history.state?.setup ?? 0,
  }));
  const go = async (page, way) => { await page.evaluate((n) => history.go(n), way === 'forward' ? 1 : -1); await page.waitForTimeout(200); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const next = async (page, n) => { for (let i = 0; i < n; i++) await page.tap('#wizardNextBtn'); };
  const open = async (page) => { await page.evaluate(() => document.getElementById('wizardBtn').click()); await page.waitForTimeout(50); };
  const addLoans = async (page) => {
    await page.locator('[data-setup-quick="loans"]').getByRole('button', { name: /^(Add|Change)/ }).tap();
    await page.waitForTimeout(150);
    await settled(page);
  };
  const HOME = { step: 0, screen: 'dashboard', depth: 0, setup: 0 };
  let s;

  await Promise.all([
    (async () => { // forward
      const page = await visit();
      await page.tap('#setupStartBtn');
      await next(page, 2);
      await page.tap('#wizardXBtn');
      await page.waitForTimeout(150);
      await page.evaluate(() => document.getElementById('setupExampleBtn').click());
      await page.evaluate(() => window.__test_editState((x) => { x.spending = 12345; window.__test_showState(); }));
      await go(page, 'forward');
      s = await at(page);
      ok(`${P.name}: a forward gesture does not end the example`, same(s, HOME) && (await page.isVisible('#exampleBanner')) && (await page.evaluate(() => window.__test_getState().spending)) === 12345, s);
      await page.context().close();
    })(),
    (async () => { // forward onto the loans, Start over, reload
      const page = await visit();
      await page.tap('#setupStartBtn');
      await next(page, 3);
      await addLoans(page);
      await page.tap('#panelBackBtn');
      await page.waitForTimeout(150);
      await go(page, 'forward');
      s = await at(page);
      ok(`${P.name}: a forward gesture from the setup keeps it open`, s.step === 4 && s.setup === 4, s);
      await go(page, 'back');
      ok(`${P.name}: and the next back is one step`, (await at(page)).step === 3, await at(page));
      await next(page, 1);
      await page.tap('#wizardBackBtn');
      await page.tap('#wizardBackBtn');
      await next(page, 2);
      s = await at(page);
      ok(`${P.name}: the Back button leaves no extra entries`, s.step === 4 && s.setup === 4, s);
      await addLoans(page);
      page.once('dialog', (d) => d.accept());
      await page.evaluate(() => document.getElementById('resetBtn').click());
      await page.waitForTimeout(150);
      ok(`${P.name}: Start over takes the way back to the setup away`, /All sections/.test(await page.textContent('#panelBackBtn')));
      await go(page, 'back');
      s = await at(page);
      ok(`${P.name}: and a back gesture does not open it again`, same(s, HOME), s);
      await page.evaluate(() => document.getElementById('wizardBtn').click());
      await next(page, 3);
      await page.reload();
      await page.waitForFunction(() => history.state?.depth === 0, null, { timeout: 3000 }).catch(() => {});
      ok(`${P.name}: a reload part way leaves no entries behind`, same(await at(page), HOME), await at(page));
      await page.evaluate(() => { document.getElementById('wizardBtn').click(); document.getElementById('wizardXBtn').click(); document.getElementById('wizardBtn').click(); document.getElementById('wizardXBtn').click(); });
      await page.waitForTimeout(300);
      ok(`${P.name}: opened and closed twice at once, the page stays`, same(await at(page), HOME), await at(page));
      await page.evaluate(() => { document.getElementById('wizardBtn').click(); document.getElementById('wizardXBtn').click(); document.getElementById('wizardBtn').click(); for (let i = 0; i < 2; i++) document.getElementById('wizardNextBtn').click(); });
      await page.waitForTimeout(300);
      s = await at(page);
      ok(`${P.name}: quick Nexts each get their entry`, s.step === 3 && s.setup === 3, s);
      await page.context().close();
    })(),
    (async () => { // sideways, then upright
      const page = await visit({ width: 844, height: 390 });
      await page.tap('#setupStartBtn');
      await next(page, 3);
      await go(page, 'back');
      ok(`${P.name}: back goes back a step on a phone held sideways`, (await at(page)).step === 3, await at(page));
      await page.setViewportSize({ width: 390, height: 844 });
      await go(page, 'back');
      ok(`${P.name}: and after turning it upright`, (await at(page)).step === 2, await at(page));
      await page.setViewportSize({ width: 844, height: 390 });
      await next(page, 2);
      ok(`${P.name}: the loans' hint names no button that is not there`, !(await page.locator('#wizardLoansName .phone-words').isVisible()));
      await addLoans(page);
      s = await at(page);
      ok(`${P.name}: sideways, the loans take the setup's entries away`, s.step === 0 && s.depth === 0, s);
      await page.context().close();
    })(),
    (async () => { // pensions
      const page = await visit(null, { singlePerson: true, pensionCoverage: 'none', pensionYearlyA: 8000, pensionYearlyB: 0 });
      const plan = () => page.evaluate(() => { const x = window.__test_getState(); return [x.pensionCoverage, x.pensionYearlyA, x.pensionYearlyB, x.setupRecord?.skipped.includes('pension')].join(); });
      const left = () => page.textContent('#planVerdictLeft');
      await open(page);
      await page.tap('#wizardCoupleBtn');
      await page.tap('#wizardXBtn');
      await page.evaluate(() => window.__test_flushRender());
      ok(`${P.name}: only the other partner's pension is said to be left out`, (await plan()) === 'a,8000,0,true' && /Left out for now: Partner B's pension/.test(await left()) && !/pensions/i.test(await left()), [await plan(), await left()]);
      await page.locator('#planVerdictLeft').getByRole('button', { name: "None: Partner B's pension" }).click();
      ok(`${P.name}: None for them keeps the one the plan pays`, (await plan()) === 'a,8000,0,false', await plan());
      for (const old of [false, true]) {
        await page.evaluate((o) => { const x = { ...window.__test_getState(), singlePerson: false, pensionCoverage: 'none', pensionYearlyA: 8000 }; if (o) delete x.setupRecord; window.__test_replaceState(x); window.__test_showState(); }, old);
        await open(page);
        await page.tap('#wizardOneBtn');
        await page.tap('#wizardCoupleBtn');
        ok(`${P.name}: a pension turned off stays off through One person and back${old ? ', old plan' : ''}`, (await plan()).startsWith('none,8000'), await plan());
        await next(page, 4);
        await page.tap('#wizardPensionYearlyA');
        await page.keyboard.press('Control+A');
        await page.keyboard.press('Backspace');
        await page.evaluate(() => document.activeElement.blur());
        ok(`${P.name}: emptying its box keeps the stored amount${old ? ', old plan' : ''}`, (await plan()).startsWith('none,8000'), await plan());
        await page.tap('#wizardXBtn');
        await page.waitForTimeout(150);
      }
      await page.context().close();
    })(),
    (async () => { // what the match and the Social Security lines say while something is not answered
      const page = await visit(null, { singlePerson: false });
      // The setup fills its lines as it opens.
      const set = async (keys, more = {}) => {
        await page.evaluate(([o, m]) => { document.getElementById('wizardXBtn').click(); window.__test_replaceState({ ...window.__test_getState(), ...m, setupRecord: { open: o, skipped: ['matchA'], typical: [] } }); window.__test_showState(); }, [keys, more]);
        await page.waitForTimeout(100);
        await open(page);
      };
      await set(['retireAgeA'], { ageA: 70, retireAgeA: 70, incomeA: 90000 });
      ok(`${P.name}: an unanswered retirement age is not given as the reason`, /enter the age now and the retirement age in step 1/.test(await page.textContent('[data-match-note="A"]')), await page.textContent('[data-match-note="A"]'));
      if (P.name === 'US') {
        const basis = { ssMonthlyA: 1000, ssMonthlyB: 3000, ssStartAgeA: 67, ssStartAgeB: 67, ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia', ageA: 50, ageB: 50 };
        const line = () => page.textContent('[data-wizard-basis-note="A"]');
        await set([], basis);
        ok('US: the check line counts the spousal part once all is known', /as a spouse/.test(await line()), await line());
        for (const key of ['ssStartAgeB', 'ageA', 'ageB']) {
          await set([key], basis);
          ok(`US: no check line while ${key} is not answered`, (await line()) === '', await line());
        }
      }
      await page.context().close();
    })(),
  ]);
}

// Every tile of Explore answers a finger in the example household: it opens something or says why not (the owner's phone test).
async function exampleExplore(browser, P) {
  const page = await openPlanner(browser, P, { context: await phoneContext(browser, SCREENS[0]), ok, label: P.name });
  await page.evaluate(() => document.getElementById('setupExampleBtn').click());
  await page.tap('#exploreBtn');
  // A finger: Playwright's own tap waits for a dimmed tile to be enabled.
  const tap = async (key) => {
    const tile = page.locator(`[data-explore="${key}"]`);
    await tile.scrollIntoViewIfNeeded();
    const b = await tile.boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(150);
  };
  const screen = () => page.evaluate(() => document.getElementById('appBody').dataset.phoneScreen);
  await tap('goals');
  ok(`${P.name}: Goals opens in the example`, await page.isVisible('#goalsDialog'));
  await page.locator('#goalsDialog').getByRole('button', { name: 'When can I retire?' }).tap();
  await page.tap('#goalsCloseBtn');
  ok(`${P.name}: and counts the goal`, /1 chosen/.test(await page.textContent('[data-explore="goals"]')));
  for (const key of await page.$$eval('[data-explore]', (list) => list.map((t) => t.dataset.explore).filter((k) => k !== 'goals'))) {
    const off = (await page.getAttribute(`[data-explore="${key}"]`, 'aria-disabled')) === 'true';
    await tap(key);
    const note = await page.locator('.explore-note').allTextContents();
    ok(`${P.name}: ${key} ${off ? 'says why it opens nothing' : 'opens its card'}`, off ? (await screen()) === 'explore' && note.length === 1 && note[0].length > 20 : (await screen()) === 'card' && (await page.locator('.phone-card-shown').isVisible()), { off, note, screen: await screen() });
    if (!off) await page.tap('#cardBackBtn');
    await page.waitForTimeout(100);
  }
  await tap('rothOptimizerCard');
  await page.locator('.explore-note').getByRole('button', { name: 'Open Strategy' }).tap();
  await page.waitForTimeout(150);
  ok(`${P.name}: and its button opens the section that turns it on`, (await screen()) === 'section' && /Strategy/.test(await page.textContent('#panelSectionTitle')) && /Explore/.test(await page.textContent('#panelBackBtn')), await screen());
  await page.tap('#sectionResultsBtn');
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__test_flushGuidance?.());
  ok(`${P.name}: the goal is answered on the results`, /When can I retire\?/.test(await page.textContent('#goalAnswers')));
  await page.tap('#exampleBackBtn');
  await page.waitForTimeout(150);
  ok(`${P.name}: and it is not picked in the person's own plan`, !/true|retire/.test(await page.evaluate(() => [...document.querySelectorAll('#guidanceGoals .guidance-chip[aria-pressed="true"]')].map((b) => b.textContent).join())));
  await page.context().close();
}

// The cash-flow diagram from the example household, full screen, with the phone turned (the owner's phone test): it stays, and the page
// under it answers once it is closed. With the browser's own full screen and without it (an iPhone).
async function turnDiagram(browser, P, own) {
  const name = `${P.name}, ${own ? 'the browser\'s full screen' : 'no full screen of the browser\'s'}`,
    ctx = await phoneContext(browser, SCREENS[0]);
  if (!own) await ctx.addInitScript(() => { Element.prototype.requestFullscreen = undefined; });
  const page = await openPlanner(browser, P, { context: ctx, ok, label: name });
  await page.evaluate(() => document.getElementById('setupExampleBtn').click());
  const turn = async (width, height) => { await page.setViewportSize({ width, height }); await page.waitForTimeout(400); };
  const open = async () => {
    await page.tap('#exploreBtn');
    await page.tap('[data-explore="sankeyCard"]');
    await page.tap('#sankeyPhoneBtn');
    await page.waitForTimeout(300);
  };
  const look = () => page.evaluate(() => {
    const o = document.getElementById('sankeyOverlay'), r = o.getBoundingClientRect(), hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    return {
      full: r.width === innerWidth && r.height === innerHeight && o.contains(hit), bars: o.querySelectorAll('svg:not([hidden]) rect[data-col]').length > 0,
      open: !o.hidden, screen: document.getElementById('appBody').dataset.phoneScreen, card: document.getElementById('sankeyCard').open,
      free: !document.body.classList.contains('chart-scroll-locked') && !document.fullscreenElement && !!hit && hit !== document.documentElement && !o.contains(hit), depth: history.state?.depth,
    };
  });
  let s;
  await open();
  for (const [how, w, h] of [['upright', 390, 844], ['sideways', 844, 390], ['upright again', 390, 844], ['sideways again', 915, 412], ['and back', 390, 844]]) {
    await turn(w, h);
    s = await look();
    ok(`${name}: the full-screen diagram shows ${how}`, s.full && s.bars, s);
  }
  await page.tap('#sankeyCloseBtn');
  await page.waitForTimeout(200);
  s = await look();
  ok(`${name}: closed upright, its card shows and can be used`, !s.open && s.free && s.screen === 'card' && s.card, s);
  await page.tap('#cardBackBtn');
  await page.waitForTimeout(200);
  ok(`${name}: its way back leads to Explore`, (await look()).screen === 'explore');
  await page.tap('#exploreBackBtn');
  await page.waitForTimeout(200);
  await open();
  await turn(844, 390);
  await page.tap('#sankeyCloseBtn');
  await page.waitForTimeout(700);
  s = await look();
  ok(`${name}: closed sideways, the page can be used and shows the card`, !s.open && s.free && s.screen === 'dashboard' && s.card && s.depth === 0 && (await page.locator('#sankeyPhoneBtn').isVisible()), s);
  await turn(390, 844);
  s = await look();
  ok(`${name}: and turned upright after it`, s.free && s.screen === 'dashboard', s);
  await page.tap('#editInputsBtn');
  ok(`${name}: a tap works there`, (await look()).screen === 'grid');
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(SCREENS.flatMap((viewport) => PLANNERS.map(async (P) => { await finished(browser, P, viewport); await firstVisit(browser, P, viewport); })));
  await Promise.all(PLANNERS.flatMap((P) => [sideways(browser, P), setupByTouch(browser, P), setupEdges(browser, P), turnDiagram(browser, P, true), turnDiagram(browser, P, false), exampleExplore(browser, P)]));
  await browser.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
