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
// The height of the steps' content with every box showing, when each name stood over its box (2026-12-28).
const OLD_STEPS = {
  390: { US: { 2: 1726, 5: 1544 }, Canada: { 5: 1780 } },
  360: { US: { 2: 1814, 5: 1591 }, Canada: { 5: 1841 } },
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
  const swr = await page.evaluate(() => [...document.querySelectorAll('.swr-input')].filter((e) => e.getClientRects().length > 0).map((e) => ({ px: parseFloat(getComputedStyle(e).fontSize), cut: e.scrollWidth > e.clientWidth + 1 })));
  ok(`${at}: the withdrawal-rate boxes are 16 px and show their number`, swr.length > 0 && swr.every((e) => e.px >= 16 && !e.cut), swr);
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
  for (const [step, old] of Object.entries(OLD_STEPS[viewport.width][P.name])) ok(`${at}: step ${step} is shorter than it was`, heights[step] < old, { now: heights[step], old });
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

(async () => {
  const browser = await chromium.launch();
  await Promise.all(SCREENS.flatMap((viewport) => PLANNERS.map(async (P) => { await finished(browser, P, viewport); await firstVisit(browser, P, viewport); })));
  await Promise.all(PLANNERS.map((P) => sideways(browser, P)));
  await browser.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
